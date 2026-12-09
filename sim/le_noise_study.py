"""Sensitivity study: leading-edge turbulence-interaction noise vs inflow turbulence (Tu, Lambda).

Question: at which inflow turbulence intensity Tu and integral length scale Lambda would leading-edge (LE)
turbulence-interaction noise matter for this rotor, and would tubercles then lower the total noise?
Hover inflow turbulence of a small drone rotor has no measured source here, so every number is a sensitivity
result, not a prediction (AGREED with the user 2026-12-10: sensitivity analysis only, V2 main numbers unchanged).

Model: noise.py LE option (Amiet 1975 + von Karman, u' = Tu x local W; tubercle reduction after Chaitanya et al. 2017),
on top of the main model (Amiet TE + Rozenberg, Gutin tones), current BEMT model, 45 deg below at 1 m, A-weighted.
Every design is trimmed to the 2-blade baseline (thin TE) hover thrust at 5000 RPM, as in product_v2_study.py.
LE band power scales with Tu^2 exactly, so the LE spectrum is computed once per Lambda at Tu 1 % and rescaled.
Tubercle geometry on the blade: amplitude A = A_c x local chord, wavelength = lam_c x local chord (the mapping the
tubercle polars use; AI possible that the printed blade scales them this way).

Writes sim/out/le_noise_study.json and .png (~2 min on 4 cores).
Run: uv run python sim/le_noise_study.py
"""
from __future__ import annotations

import json
import os
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))

import noise  # noqa: E402
import noise_study as ns  # noqa: E402
import product_v2_study as pv  # noqa: E402
import tubercles as tub  # noqa: E402

OUT = HERE / "out"
MODEL = "current"
OBS_DEG = ns.OBS[ns.MAIN_OBS]
TU = [0.005, 0.01, 0.02, 0.03, 0.05]
LAM_MM = [1.0, 2.0, 5.0, 10.0, 20.0]
TU0 = 0.01


def dsg(B, dB, tub_set=None, r0=0.15, r1=0.35, v2=False):
    if v2:
        return pv.design(B, dB, "v2", "thin")
    d = pv.design(B, dB, "base", "thin")
    if tub_set:
        d["tub"] = {"set": tub_set, "r0": r0, "r1": r1}
    return d


VARIANTS = {
    "2B_base": dsg(2, 0),
    "2B_tub_root_A2L7.5": dsg(2, 0, "A2L7.5", 0.15, 0.35),
    "2B_tub_full_A2L7.5": dsg(2, 0, "A2L7.5", 0.15, 1.0),
    "2B_tub_full_A4L15": dsg(2, 0, "A4L15", 0.15, 1.0),
    "3B_p2_base": dsg(3, 2),
    "3B_p2_v2": dsg(3, 2, v2=True),
}


def le_stations(d, rot, st):
    T = d.get("tub")
    if not T:
        return st
    s = tub.SETTINGS[T["set"]]
    for i, (r, cr) in enumerate(zip(rot.r_over_R, rot.c_over_R)):
        if T["r0"] <= r <= T["r1"]:
            c = cr * rot.radius * st[i].chord_factor
            st[i].le_h, st[i].le_lam = s["A_c"] * c, s["lam_c"] * c
    return st


def run(job):
    name, d, target = job
    rot, st = pv.build(d, MODEL)
    st = le_stations(d, rot, st)
    rpm, s = pv.trim(rot, target)
    obs = noise.observer(1.0, OBS_DEG)
    kw = dict(ns.BASE_KW)
    base = noise.rotor_noise(s, rot, st, obs, noise.NoiseOptions(**kw), ns.a0fn)
    le = {}
    for lm in LAM_MM:
        z = noise.rotor_noise(s, rot, st, obs, noise.NoiseOptions(**kw, le_tu=TU0, le_scale=lm / 1000), ns.a0fn)
        le[f"{lm:g}"] = z["spl"]["le"]
    W = [e["W"] for e in s["elements"]]
    return {"variant": name, "design": d, "rpm": rpm, "T": s["T"], "P": s["P"], "total": base["total"],
            "oaspl_a": base["oaspl_a"], "le_spl_tu1pct": le, "W_min": min(W), "W_max": max(W),
            "le_h_mm": [x.le_h * 1000 for x in st], "le_lam_mm": [x.le_lam * 1000 for x in st],
            "r_over_R": rot.r_over_R.tolist()}


def combine(r, tu, lm):
    f = noise.FREQ
    aw = noise.a_weight(f)
    tot = 10 ** (np.asarray(r["total"]) / 10)
    le = 10 ** (np.asarray(r["le_spl_tu1pct"][f"{lm:g}"]) / 10) * (tu / TU0) ** 2
    return float(noise.dbsum(10 * np.log10(tot + le) + aw)), float(noise.dbsum(10 * np.log10(le) + aw))


def main():
    pv.init("amiet")
    rb, _ = pv.build(pv.design(2, 0, "base", "thin"), MODEL)
    target = ns.solve(rb, pv.RPM0)["T"]
    jobs = [(k, d, target) for k, d in VARIANTS.items()]
    with ProcessPoolExecutor(max_workers=min(4, os.cpu_count() or 1), initializer=pv.init, initargs=("amiet",)) as ex:
        rows = {r["variant"]: r for r in ex.map(run, jobs)}
    grid = {}
    for k, r in rows.items():
        grid[k] = {}
        for lm in LAM_MM:
            for tu in [0.0] + TU:
                if tu == 0:
                    grid[k][f"{lm:g}/0"] = {"dba": r["oaspl_a"], "le_dba": None}
                    continue
                a, l = combine(r, tu, lm)
                grid[k][f"{lm:g}/{tu*100:g}"] = {"dba": a, "le_dba": l}
    ref = grid["2B_base"]
    delta = {k: {g: grid[k][g]["dba"] - ref[g]["dba"] for g in grid[k]} for k in grid}
    # tubercle effect alone: tubercle variant minus its own geometry without tubercles (same B, pitch)
    pair = {"2B_tub_root_A2L7.5": "2B_base", "2B_tub_full_A2L7.5": "2B_base", "2B_tub_full_A4L15": "2B_base",
            "3B_p2_v2": "3B_p2_base"}
    tub_eff = {k: {g: grid[k][g]["dba"] - grid[b][g]["dba"] for g in grid[k]} for k, b in pair.items()}
    out = {"note": "sensitivity only; hover inflow turbulence of the real rotor is unknown", "target_T": target,
           "model": MODEL, "observer_deg_below": OBS_DEG, "tu": TU, "lambda_mm": LAM_MM, "freq": noise.FREQ.tolist(),
           "rows": rows, "grid": grid, "delta_vs_2B_base": delta, "tubercle_effect": tub_eff}
    OUT.mkdir(exist_ok=True)
    (OUT / "le_noise_study.json").write_text(json.dumps(out, indent=1), encoding="utf-8")
    plot(out, OUT / "le_noise_study.png")
    for k in rows:
        print(f"{k:22s} rpm {rows[k]['rpm']:6.0f}  clean {rows[k]['oaspl_a']:5.1f} dB(A)  "
              + "  ".join(f"L{lm:g}/Tu5 {delta[k][f'{lm:g}/5']:+5.2f}" for lm in LAM_MM))
    for k in tub_eff:
        print("tubercle effect", k, " ".join(f"{g}:{tub_eff[k][g]:+.2f}" for g in tub_eff[k]))


def plot(out, path):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    fig, ax = plt.subplots(1, 2, figsize=(12, 4.5))
    g = out["grid"]
    for k in out["rows"]:
        for lm, ls in ((2.0, "-"), (10.0, "--")):
            y = [g[k][f"{lm:g}/{t*100:g}"]["dba"] for t in [0.0] + out["tu"]]
            ax[0].plot([0] + [t * 100 for t in out["tu"]], y, ls, label=f"{k} L{lm:g}mm")
    ax[0].set_xlabel("Tu (%)"); ax[0].set_ylabel("OASPL dB(A), 45 deg below, 1 m"); ax[0].legend(fontsize=6)
    for k, v in out["tubercle_effect"].items():
        for lm, ls in ((2.0, "-"), (10.0, "--")):
            ax[1].plot([t * 100 for t in out["tu"]], [v[f"{lm:g}/{t*100:g}"] for t in out["tu"]], ls, label=f"{k} L{lm:g}mm")
    ax[1].axhline(0, color="k", lw=0.5)
    ax[1].set_xlabel("Tu (%)"); ax[1].set_ylabel("tubercle effect dB(A) (with - without)"); ax[1].legend(fontsize=6)
    fig.suptitle("LE turbulence-interaction noise sensitivity (equal thrust)")
    fig.tight_layout(); fig.savefig(path, dpi=120)


if __name__ == "__main__":
    main()
