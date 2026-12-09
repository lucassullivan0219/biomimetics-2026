"""Validate the Amiet TE model (te_model="amiet", card BIO-20261130-1854) on the Li 2018 proxy rotor against Li 2018 Fig. 8 (card BIO-20261130-1444).

Proxy: DA4002 shape scaled to R 0.103 m, c(0.75R) 16.3 mm, L18 teeth (2h = 0.1c, lambda = 0.2c) on r/R 0.30-0.95,
hover, observer 1 m, 45 deg below the disk plane. St = f c / U(0.75R), c = 16.3 mm.
Model cases: BPM (old, BPM boundary layers), BPM TBL-TE on NeuralFoil boundary layers ("bpm_nf"), Amiet + Rozenberg with
the shape-factor cap H <= 2.6 ("amiet_rozenberg" = main candidate), Amiet + Rozenberg without the cap ("amiet_legacy",
the model before the 2026-12-11 correction), Amiet + Goody (capped). Output: serration noise reduction (baseline - serrated, dB,
positive = quieter) per 1/3-octave band, interpolated at St 1/2/3/4/6, vs the eye-read Fig. 8 values.
Also a NACA 0012 check of Amiet + Goody against BPM TBL-TE (Re 1.45e6, tripped, 0 deg) for the absolute level.

Model gate (correction card BIO-20261210-0428): "amiet_rozenberg" (H cap 2.6) is the main model if its rms error at
5000-7000 RPM is <= 1.0 dB AND the speed exponent n of the TE source (p^2 ~ W^n, unweighted, 2-blade thin base,
fixed geometry, 3000 -> 6000 RPM) is in [4.5, 5.8]; otherwise "bpm_nf" is the main model. Both are written to
the JSON ("gate").

Run:  uv run python sim/noise_amiet_valid.py     (~4 min)
Writes sim/out/noise_amiet_valid.json.
"""
from __future__ import annotations

import json
from concurrent.futures import ProcessPoolExecutor
from datetime import date
from pathlib import Path

import numpy as np

import noise
import noise_study as ns

HERE = Path(__file__).parent
OUT = HERE / "out"
R, C75 = 0.103, 16.3
RPMS = [3000, 4000, 5000, 6000, 7000]
ST = [1, 2, 3, 4, 6]
LI_FIG8 = {3000: [5, 7, 6.5, 6, 6.5], 4000: [2.5, 4, 5, 4.5, 5.5], 5000: [1, 2, 2, 3, None], 6000: [0.5, 1.2, 1, 1, None],
           7000: [1, 1.5, 1, None, None]}  # REF Li et al. 2018 Fig. 8, eye-read +-1 dB (BIO-20261130-1444)
F_MAX_LI = 12800.0  # Li's spectra end at 12.8 kHz


def te_fn():
    return noise.neuralfoil_te_table(ns.coords(), OUT / f"te_bl_sda1075_ncrit{ns.NCRIT:g}.npz", ns.NCRIT)


def bl_fn():
    return noise.neuralfoil_bl(ns.coords(), OUT / f"bl_sda1075_ncrit{ns.NCRIT:g}.npz", ns.NCRIT)


CASES = ("bpm", "bpm_nf", "amiet_rozenberg", "amiet_legacy", "amiet_goody")


def options():
    o = noise.NoiseOptions
    am = dict(te_model="amiet", bl="neuralfoil", bl_fn=bl_fn(), te_fn=te_fn())
    return {"bpm": o(), "bpm_nf": o(te_model="bpm", bl="neuralfoil", bl_fn=bl_fn()),
            "amiet_rozenberg": o(wps="rozenberg", h_cap=noise.H_CAP, **am),
            "amiet_legacy": o(wps="rozenberg", h_cap=0.0, **am),
            "amiet_goody": o(wps="goody", h_cap=noise.H_CAP, **am)}


TE_KEYS = {"amiet": ("tbl_amiet",), "bpm": ("tbl_p", "tbl_s", "tbl_a")}


def speed_exponent(case):
    """n in p^2 ~ W^n of the TE source (unweighted OASPL) on the 2-blade thin base, fixed geometry, 3000 -> 6000 RPM,
    plus a log fit over 2500-7000 RPM."""
    import product_v2_study as pv
    pv.init("amiet")
    opt = options()[case]
    rot, st = pv.build(pv.design(*pv.VARIANTS["2B_base_thin"]), "current")
    keys = TE_KEYS["amiet" if opt.te_model == "amiet" else "bpm"]
    obs = noise.observer(1.0, 45.0)
    lv = {}
    for rpm in (2500, 3000, 5000, 6000, 7000):
        z = noise.rotor_noise(ns.solve(rot, rpm), rot, st, obs, opt, ns.a0fn)
        lv[rpm] = float(noise.dbsum(np.concatenate([np.asarray(z["spl"][k]) for k in keys])))
    n = (lv[6000] - lv[3000]) / (10 * np.log10(2))
    fit = float(np.polyfit(10 * np.log10(np.array(list(lv), float)), list(lv.values()), 1)[0])
    return {"case": case, "levels_db": {str(k): v for k, v in lv.items()}, "n_3000_6000": float(n), "n_fit": fit}


def proxy_scale():
    import validate_da4002 as v
    c75_base = np.interp(0.75, *v.load_table(v.DATA / "da4002_5x3.75_geom.txt")[:, :2].T)
    return C75 / 1000 / (c75_base * R)


def run(job):
    rpm, case = job
    opt = options()[case]
    sc = proxy_scale()
    obs = noise.observer(1.0, 45.0)
    res = {}
    for var in ("baseline", "L18/thin"):
        rot, st = ns.build(var, "current", radius=R, chord_scale=sc)
        sol = ns.solve(rot, rpm)
        res[var] = noise.rotor_noise(sol, rot, st, obs, opt, ns.a0fn)
    U75 = rpm * 2 * np.pi / 60 * 0.75 * R
    f = noise.FREQ
    tot_b, tot_s = np.array(res["baseline"]["total"]), np.array(res["L18/thin"]["total"])
    red = tot_b - tot_s
    st_f = f * C75 / 1000 / U75
    red_st = [float(np.interp(np.log(s), np.log(st_f), red)) if s * U75 / (C75 / 1000) <= F_MAX_LI else None for s in ST]
    meas = LI_FIG8[rpm]
    err = [None if (m is None or r is None) else r - m for m, r in zip(meas, red_st)]
    b = res["baseline"]
    mid = len(b["te_info"]) * 3 // 4 if b["te_info"] else None
    return {"rpm": rpm, "case": case, "U75": U75, "re75": U75 * C75 / 1000 / noise.NU, "st_bands": st_f.tolist(),
            "reduction_band": red.tolist(), "reduction_at_st": red_st, "measured": meas, "error": err,
            "base_sources_a": b["source_oaspl_a"], "base_total": b["total"],
            "d_oaspl_a": res["L18/thin"]["oaspl_a"] - b["oaspl_a"],
            "te_info_075R": b["te_info"][mid] if mid is not None else None}


def naca0012_check():
    c, U, L = 0.3048, 71.3, 0.4572
    re = U * c / noise.NU
    dp, dss, dsp = noise.bl_thickness_bpm(c, re, 0.0, tripped=True)
    sp, ss, sa, _ = noise.tblte(noise.FREQ, 0.0, c, U, L, dp, dss, dsp)
    M = U / noise.C0
    bpm = noise.dbsum(np.vstack([sp, ss]), axis=0) + 10 * np.log10(noise.d_high(np.pi / 2, np.pi / 2, M))
    H = 1.4  # assumed turbulent flat-plate-like shape factor at the TE (our assumption)
    te = {s: {"theta": dsp / H / c, "H": H, "ue": 1.0, "due_dx": 0.0, "xtr": 0.0} for s in ("upper", "lower")}
    src = noise.amiet_te_sources(noise.FREQ, U, c, te, "goody")
    am = 10 * np.log10(noise.amiet_band_p2(src, U, c, L, 0.0, 0.0, 1.0) / noise.P_REF**2)
    return {"freq": noise.FREQ.tolist(), "bpm": bpm.tolist(), "amiet_goody": am.tolist(), "diff": (am - bpm).tolist(),
            "oaspl_bpm": float(noise.dbsum(bpm)), "oaspl_amiet": float(noise.dbsum(am))}


def main():
    ns.init_worker()
    te_fn(), bl_fn()
    jobs = [(r, c) for c in CASES for r in RPMS]
    with ProcessPoolExecutor(max_workers=4, initializer=ns.init_worker) as ex:
        rows = list(ex.map(run, jobs))
        nexp = {c: v for c, v in zip(CASES, ex.map(speed_exponent, CASES))}
    chk = naca0012_check()
    summ = {}
    for c in CASES:
        e_hi = [x for r in rows if r["case"] == c and r["rpm"] >= 5000 for x in r["error"] if x is not None]
        e_lo = [x for r in rows if r["case"] == c and r["rpm"] < 5000 for x in r["error"] if x is not None]
        summ[c] = {"mean_err_5000_7000": float(np.mean(e_hi)), "rms_err_5000_7000": float(np.sqrt(np.mean(np.square(e_hi)))),
                   "mean_err_3000_4000": float(np.mean(e_lo)), "rms_err_3000_4000": float(np.sqrt(np.mean(np.square(e_lo))))}
    for c in CASES:
        summ[c]["speed_exponent"] = nexp[c]
    a = summ["amiet_rozenberg"]
    ok = a["rms_err_5000_7000"] <= 1.0 and 4.5 <= nexp["amiet_rozenberg"]["n_3000_6000"] <= 5.8
    gate = {"rule": "amiet_rozenberg (H cap 2.6) main if rms(5000-7000) <= 1.0 dB and n(3000->6000) in [4.5, 5.8]",
            "amiet_hcap26": {"rms_5000_7000": a["rms_err_5000_7000"], "n": nexp["amiet_rozenberg"]["n_3000_6000"]},
            "bpm_nf": {"rms_5000_7000": summ["bpm_nf"]["rms_err_5000_7000"], "n": nexp["bpm_nf"]["n_3000_6000"]},
            "amiet_legacy": {"rms_5000_7000": summ["amiet_legacy"]["rms_err_5000_7000"], "n": nexp["amiet_legacy"]["n_3000_6000"]},
            "main": "amiet_hcap26" if ok else "bpm_nf", "second": "bpm_nf" if ok else "amiet_hcap26"}
    data = {"run_date": date.today().isoformat(), "st": ST, "rows": rows, "summary": summ, "naca0012_check": chk,
            "gate": gate}
    OUT.mkdir(exist_ok=True)
    (OUT / "noise_amiet_valid.json").write_text(json.dumps(data, indent=1, default=float))
    print("NACA0012 Amiet+Goody - BPM per band:", np.round(chk["diff"], 1).tolist(),
          "OASPL", round(chk["oaspl_amiet"], 1), round(chk["oaspl_bpm"], 1))
    for r in rows:
        print(f"{r['case']:16s} {r['rpm']} Re75 {r['re75']:.0f} red@St {[None if x is None else round(x, 1) for x in r['reduction_at_st']]} "
              f"meas {r['measured']} dA {r['d_oaspl_a']:+.2f} src {({k: round(v, 1) for k, v in r['base_sources_a'].items()})}")
    for c, s in summ.items():
        print(c, {k: round(v, 2) for k, v in s.items() if not isinstance(v, dict)},
              "n(3000->6000)", round(s["speed_exponent"]["n_3000_6000"], 2), "n fit", round(s["speed_exponent"]["n_fit"], 2))
    print("GATE:", json.dumps(gate))
    print("TE BL at 0.75R (5000 RPM, amiet_rozenberg):", next(r for r in rows if r["case"] == "amiet_rozenberg" and r["rpm"] == 5000)["te_info_075R"])


if __name__ == "__main__":
    main()
