"""Noise prediction, equal-thrust comparison, combined rotor, TE-thickness cases and sensitivity (plan of 2026-11-30).

For each rotor variant and each BEMT model ("current" = n_crit 3 + dCd 0.0325 + Snel; "uncorrected" = n_crit 3):
  1. equal RPM (5000 RPM hover): thrust and power change (criterion: thrust loss < 5 %);
  2. equal thrust: RPM re-trimmed so thrust = baseline thrust at 5000 RPM (same model), then power and noise;
  3. noise (noise.py: BPM self-noise + serration correction + Gutin tones) at 1 m, 0 / 45 / 90 deg below the disk.
Variants: baseline; L18 with TE 0.13 mm (as the airfoil, ideal), 0.4 / 1.0 / 1.5 mm thickened; STE1 thin and 1.0 mm;
STE2 thin; combined: tubercles A2L7.5 on r/R <= r_t plus L18 0.4 mm (from max(r_t, 0.30)) or STE1 thin (0.775-0.95)
outboard, r_t in 0.25 / 0.35 / 0.45 / 0.55.
Sensitivity (one at a time, current model, equal thrust, 45 deg): BL source, alpha* reference, U_c, Corcos constant,
serration correction on separated TBL part, LBL-VS on serrated span, serration polar mapping, observer angle, BEMT model.
Validation (noise only, proxy rotors: DA4002 geometry scaled to the source's radius and chord): Li 2018, Candeloro 2026.

Run:  uv run python sim/noise_study.py               (~5-10 min on 4 cores) BPM TBL-TE (original model)
      uv run python sim/noise_study.py --te amiet    Amiet TE + Rozenberg wall pressure + NeuralFoil TE boundary
                                                     layers (validated in noise_amiet_valid.py; BIO-20261130-1854)
Writes sim/out/noise_study.json|png (BPM) or noise_study_amiet.json|png (Amiet).
"""
from __future__ import annotations

import dataclasses
import json
from concurrent.futures import ProcessPoolExecutor
from datetime import date
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from scipy.optimize import brentq

import bemt
import noise
import serrations as srr
import tubercles as tub
import validate_da4002 as v

HERE = Path(__file__).parent
OUT = HERE / "out"
NCRIT = 3.0
DCD = 0.0325
RPM0 = 5000.0
MODELS = {"current": {"dcd": DCD, "snel": True}, "uncorrected": {"dcd": 0.0, "snel": False}}
OBS = {"plane": 0.0, "45below": 45.0, "axis": 90.0}
MAIN_OBS = "45below"
TE_CASES = {"thin": None, "0.4mm": 0.4, "1.0mm": 1.0, "1.5mm": 1.5}
R_T = [0.25, 0.35, 0.45, 0.55]
TUB = "A2L7.5"

VARIANTS = (["baseline"] + [f"L18/{t}" for t in TE_CASES] + ["STE1/thin", "STE1/1.0mm", "STE2/thin"]
            + [f"combo/{s}/{rt:g}" for s in ("L18-0.4mm", "STE1-thin") for rt in R_T])


def coords():
    return bemt.read_airfoil(HERE / "data" / "sda1075.dat")


def base_polar():
    return bemt.neuralfoil_polar(coords(), OUT / f"polar_sda1075_ncrit{NCRIT:g}.npz", n_crit=NCRIT)


def thick_coords(setting: str, t_mm: float):
    return srr.thickened_coords(coords(), srr.C_REF_MM, srr.SETTINGS[setting]["A_c"], t_mm)


def thick_polar(setting: str, t_mm: float):
    return bemt.neuralfoil_polar(thick_coords(setting, t_mm),
                                 OUT / f"polar_sda1075_thickTE{t_mm:g}mm_{setting}_ncrit{NCRIT:g}.npz", n_crit=NCRIT)


def shares():
    p = base_polar()
    rot = v.make_rotor(bemt.DragOffset(p, DCD))
    rot.snel = True
    s = bemt.solve(rot, 0.0, RPM0)
    rr = np.array([e["r"] / v.R for e in s["elements"]])
    dT = np.array([e["dT_dr"] for e in s["elements"]])
    dQ = np.array([e["dQ_dr"] for e in s["elements"]])
    out = {k: srr.span_shares(rr, dT, dQ, s_["r0"], s_["r1"]) for k, s_ in srr.SETTINGS.items()}
    return out, rr, dT, dQ


def build(variant: str, model: str, mapping: str = "measured", radius: float | None = None,
          chord_scale: float = 1.0):
    """Rotor with one polar per station, plus the acoustic Station list."""
    p = base_polar()
    m = MODELS[model]
    wrap = (lambda q: bemt.DragOffset(q, m["dcd"])) if m["dcd"] else (lambda q: q)
    rot = v.make_rotor(wrap(p))
    rot.snel = m["snel"]
    if radius:
        rot.radius = radius
    rot.c_over_R = rot.c_over_R * chord_scale
    sh, rr0, dT0, dQ0 = SHARES
    t0, psi0 = noise.te_geometry(coords())
    R = rot.radius
    polars = [rot.polar] * len(rot.r_over_R)
    stations = [noise.Station(h_te=t0 * c * R, psi=psi0) for c in rot.c_over_R]
    if variant == "baseline":
        rot.polar = polars
        return rot, stations

    def serrate(setting, te, r0, r1):
        s = srr.SETTINGS[setting]
        if mapping == "area":
            k_l = k_d = 1 - s["A_c"] / 2
        else:
            f_t, f_p = srr.span_shares(rr0, dT0, dQ0, r0, r1)
            k_l, k_d = 1 + s["dT"] / f_t, 1 + s["dP"] / f_p
        t_mm = TE_CASES[te]
        if t_mm is not None:
            src = wrap(thick_polar(setting, t_mm))
            tt, pp = noise.te_geometry(thick_coords(setting, t_mm))
        else:
            src, tt, pp = wrap(p), t0, psi0
        for i, r in enumerate(rot.r_over_R):
            if r0 <= r <= r1:
                c = rot.c_over_R[i] * R
                polars[i] = srr.ScaledPolar(src, k_l, k_d)
                h_te = (t_mm / 1000 if t_mm is not None else tt * c)
                stations[i] = noise.Station(h_te=h_te, psi=pp, serr_h=s["A_c"] * c / 2,
                                            serr_lam=s["lam_c"] * srr.C_REF_MM / 1000 * (R / v.R) * chord_scale,
                                            chord_factor=1 - s["A_c"] / 2)

    parts = variant.split("/")
    if parts[0] in srr.SETTINGS:
        s = srr.SETTINGS[parts[0]]
        serrate(parts[0], parts[1], s["r0"], s["r1"])
    else:  # combo/<serration>-<te>/<r_t>
        ser, te = parts[1].split("-")
        rt = float(parts[2])
        tp = tub.TuberclePolar(p, TUB)
        tw = bemt.DragOffset(tp, m["dcd"]) if m["dcd"] else tp
        for i, r in enumerate(rot.r_over_R):
            if r <= rt:
                polars[i] = tw
        r0 = max(rt, srr.SETTINGS[ser]["r0"])
        serrate(ser, te, r0, srr.SETTINGS[ser]["r1"])
    rot.polar = polars
    return rot, stations


P_BASE = None
SHARES = None


def a0fn(i, re):
    return bemt.alpha0_deg(P_BASE, re)


def solve(rot, rpm):
    s = bemt.solve(rot, 0.0, rpm)
    s["omega"] = rpm * 2 * np.pi / 60
    return s


def trim(rot, target_T, lo=2500.0, hi=9000.0):
    rpm = brentq(lambda n: bemt.solve(rot, 0.0, n)["T"] - target_T, lo, hi, xtol=0.5)
    return rpm, solve(rot, rpm)


def noises(sol, rot, st, opt=None):
    opt = opt or noise.NoiseOptions(**BASE_KW)
    return {k: noise.rotor_noise(sol, rot, st, noise.observer(1.0, b), opt, a0fn) for k, b in OBS.items()}


def slim(nz: dict) -> dict:
    return {k: {kk: nz[k][kk] for kk in ("oaspl", "oaspl_a", "oaspl_broadband_a", "oaspl_tonal_a", "total",
                                          "source_oaspl_a", "bpf_tones")} for k in nz}


TE = "bpm"
BASE_KW: dict = {}


def base_kw(te: str) -> dict:
    """NoiseOptions keywords: "amiet" = main model (Amiet + Rozenberg, H cap noise.H_CAP, NeuralFoil BL);
    "bpm_nf" = second track (BPM TBL-TE on NeuralFoil BL); anything else = plain BPM (old)."""
    if te == "bpm_nf":
        return {"te_model": "bpm", "bl": "neuralfoil",
                "bl_fn": noise.neuralfoil_bl(coords(), OUT / f"bl_sda1075_ncrit{NCRIT:g}.npz", NCRIT)}
    if te != "amiet":
        return {}
    return {"te_model": "amiet", "wps": "rozenberg", "bl": "neuralfoil", "h_cap": noise.H_CAP,
            "bl_fn": noise.neuralfoil_bl(coords(), OUT / f"bl_sda1075_ncrit{NCRIT:g}.npz", NCRIT),
            "te_fn": noise.neuralfoil_te_table(coords(), OUT / f"te_bl_sda1075_ncrit{NCRIT:g}.npz", NCRIT)}


def init_worker(te: str = "bpm"):
    global P_BASE, SHARES, TE, BASE_KW
    TE, BASE_KW = te, base_kw(te)
    P_BASE = base_polar()
    SHARES = shares()


def run_variant(job):
    variant, model, target_T = job
    rot, st = build(variant, model)
    s0 = solve(rot, RPM0)
    rpm, s1 = trim(rot, target_T)
    return {"variant": variant, "model": model,
            "rpm0": {"T": s0["T"], "P": s0["P"], "noise": slim(noises(s0, rot, st))},
            "trim": {"rpm": rpm, "T": s1["T"], "P": s1["P"], "noise": slim(noises(s1, rot, st)),
                     "alpha": [e["alpha_deg"] for e in s1["elements"]], "W": [e["W"] for e in s1["elements"]]},
            "r_over_R": rot.r_over_R.tolist()}


SENS_VARIANTS = ["L18/thin", "L18/0.4mm", "L18/1.0mm", "STE1/thin", "combo/L18-0.4mm/0.35"]


def sens_cases():
    nf = noise.neuralfoil_bl(coords(), OUT / f"bl_sda1075_ncrit{NCRIT:g}.npz", NCRIT)
    if TE == "amiet":
        o = lambda **k: noise.NoiseOptions(**(BASE_KW | k))
        return {
            "base": (o(), {}),
            "wps=goody (no pressure gradient)": (o(wps="goody"), {}),
            "alpha*=geometric": (o(alpha_ref="geo"), {}),
            "Uc=0.6U": (o(uc_frac=0.6), {}),
            "Uc=0.8U": (o(uc_frac=0.8), {}),
            "Corcos b=1.4": (o(b_c=1.4), {}),
            "LBL-VS removed on serrated span": (o(), {"no_lblvs": True}),
            "mapping=area": (o(), {"mapping": "area"}),
            "observer in plane": (o(), {"obs": "plane"}),
            "observer on axis": (o(), {"obs": "axis"}),
            "BEMT uncorrected": (o(), {"model": "uncorrected"}),
        }
    o = noise.NoiseOptions
    return {
        "base": (o(), {}),
        "bl=bpm_tripped": (o(bl="bpm_tripped"), {}),
        "bl=neuralfoil": (o(bl="neuralfoil", bl_fn=nf), {}),
        "alpha*=geometric": (o(alpha_ref="geo"), {}),
        "Uc=0.6U": (o(uc_frac=0.6), {}),
        "Uc=0.8U": (o(uc_frac=0.8), {}),
        "Corcos b=1.4": (o(b_c=1.4), {}),
        "no serration effect on separated part": (o(), {"sep_ratio": False}),
        "LBL-VS removed on serrated span": (o(), {"no_lblvs": True}),
        "mapping=area": (o(), {"mapping": "area"}),
        "observer in plane": (o(), {"obs": "plane"}),
        "observer on axis": (o(), {"obs": "axis"}),
        "BEMT uncorrected": (o(), {"model": "uncorrected"}),
    }


def run_sens(job):
    variant, case, targets = job
    opt, extra = sens_cases()[case]
    model = extra.get("model", "current")
    mapping = extra.get("mapping", "measured")
    obs = noise.observer(1.0, OBS[extra.get("obs", MAIN_OBS)])
    out = {}
    for var in ("baseline", variant):
        rot, st = build(var, model, mapping)
        if extra.get("no_lblvs"):
            st = [dataclasses.replace(s, lblvs=False) if s.serr_h > 0 else s for s in st]
        rpm, sol = trim(rot, targets[model])
        if extra.get("sep_ratio") is False:
            nz = rotor_noise_sep_off(sol, rot, st, obs, opt)
        else:
            nz = noise.rotor_noise(sol, rot, st, obs, opt, a0fn)
        out[var] = {"rpm": rpm, "P": sol["P"], "oaspl_a": nz["oaspl_a"], "oaspl": nz["oaspl"]}
    return {"variant": variant, "case": case,
            "dA": out[variant]["oaspl_a"] - out["baseline"]["oaspl_a"],
            "dZ": out[variant]["oaspl"] - out["baseline"]["oaspl"],
            "dP_pct": (out[variant]["P"] / out["baseline"]["P"] - 1) * 100, "raw": out}


def rotor_noise_sep_off(sol, rot, st, obs, opt):
    """Same as noise.rotor_noise, but the serration ratio is not applied where BPM's TBL-TE is in its separated branch:
    split each serrated station into (attached -> serrated, separated -> straight edge)."""
    st2 = []
    for i, s in enumerate(st):
        e = sol["elements"][i]
        c = rot.c_over_R[i] * rot.radius * s.chord_factor
        re = e["W"] * c / noise.NU
        a = max(e["alpha_deg"] - (a0fn(i, re) if opt.alpha_ref == "a0" else 0.0), 0.0)
        M = e["W"] / noise.C0
        sep = a >= 23.430 * M + 4.651 or a > noise.STALL
        st2.append(dataclasses.replace(s, serr_h=0.0) if (s.serr_h > 0 and sep) else s)
    return noise.rotor_noise(sol, rot, st2, obs, opt, a0fn)


# ---------- validation with proxy rotors ----------

VALID = {
    # Li 2018: R 0.103 m, c(0.75R) 16.3 mm, hover 3000-8000 RPM; L18 teeth over r/R 0.30-0.95 (as on our blade)
    "Li2018": {"R": 0.103, "c75_mm": 16.3, "setting": "L18", "rpms": [3000, 5000, 7000]},
    # Candeloro 2026: APC 9x4.7E, R 0.1143 m, c ~13.8 mm (inferred), hover 5000 RPM
    "Candeloro2026": {"R": 0.1143, "c75_mm": 13.8, "setting": None, "rpms": [5000]},
}


def run_valid(job):
    name, setting, rpm = job
    cfg = VALID[name]
    c75_base = np.interp(0.75, *v.load_table(v.DATA / "da4002_5x3.75_geom.txt")[:, :2].T)
    scale = cfg["c75_mm"] / 1000 / (c75_base * cfg["R"])
    res = {}
    for var in ("baseline", f"{setting}/thin"):
        rot, st = build(var, "current", radius=cfg["R"], chord_scale=scale)
        sol = solve(rot, rpm)
        nz = noises(sol, rot, st)
        res[var] = {"T": sol["T"], "P": sol["P"],
                    "noise": {k: {"oaspl": x["oaspl"], "oaspl_a": x["oaspl_a"], "total": x["total"],
                                  "broadband": x["broadband"]} for k, x in nz.items()}}
    b, s = res["baseline"], res[f"{setting}/thin"]
    d_band = {k: (np.array(s["noise"][k]["broadband"]) - np.array(b["noise"][k]["broadband"])).tolist() for k in OBS}
    return {"source": name, "setting": setting, "rpm": rpm, "res": res, "d_broadband_band": d_band,
            "d_oaspl": {k: s["noise"][k]["oaspl"] - b["noise"][k]["oaspl"] for k in OBS},
            "d_oaspl_a": {k: s["noise"][k]["oaspl_a"] - b["noise"][k]["oaspl_a"] for k in OBS},
            "max_band_reduction": {k: float(-min(d_band[k])) for k in OBS},
            "f_max_reduction": {k: float(noise.FREQ[int(np.argmin(d_band[k]))]) for k in OBS},
            "dT_pct": (s["T"] / b["T"] - 1) * 100}


def plot(data, path):
    fig, ax = plt.subplots(2, 2, figsize=(13, 9))
    rows = data["variants"]
    cur = [r for r in rows if r["model"] == "current"]
    names = [r["variant"] for r in cur if r["variant"] != "baseline"]
    base = next(r for r in cur if r["variant"] == "baseline")
    dA = [r["trim"]["noise"][MAIN_OBS]["oaspl_a"] - base["trim"]["noise"][MAIN_OBS]["oaspl_a"] for r in cur if r["variant"] != "baseline"]
    err = data["error_bars"]
    lo = [err.get(n, {}).get("lo", d) for n, d in zip(names, dA)]
    hi = [err.get(n, {}).get("hi", d) for n, d in zip(names, dA)]
    y = np.arange(len(names))
    ax[0, 0].barh(y, dA, color="C0")
    ax[0, 0].errorbar(dA, y, xerr=[np.array(dA) - np.array(lo), np.array(hi) - np.array(dA)], fmt="none", ecolor="k", capsize=3)
    ax[0, 0].axvline(-2, color="r", ls="--", label="target -2 dB")
    ax[0, 0].set(yticks=y, yticklabels=names, xlabel="dB(A) vs baseline, equal thrust, 1 m 45 deg below",
                 title="Equal-thrust noise change (current model; bars = sensitivity range)")
    ax[0, 0].legend()
    dT = [(r["rpm0"]["T"] / base["rpm0"]["T"] - 1) * 100 for r in cur if r["variant"] != "baseline"]
    dP = [(r["trim"]["P"] / base["trim"]["P"] - 1) * 100 for r in cur if r["variant"] != "baseline"]
    ax[0, 1].barh(y - 0.2, dT, 0.4, label="thrust at 5000 RPM %")
    ax[0, 1].barh(y + 0.2, dP, 0.4, label="power at equal thrust %")
    ax[0, 1].axvline(-5, color="r", ls="--")
    ax[0, 1].set(yticks=y, yticklabels=names, title="Thrust loss and equal-thrust power")
    ax[0, 1].legend()
    f = noise.FREQ
    for r in cur:
        if r["variant"] in ("baseline", "L18/thin", "L18/0.4mm", "L18/1.0mm", "STE1/thin"):
            ax[1, 0].semilogx(f, r["trim"]["noise"][MAIN_OBS]["total"], label=r["variant"])
    ax[1, 0].set(xlabel="Hz", ylabel="SPL dB (1/3 octave)", title="Spectra at equal thrust, 1 m 45 deg below")
    ax[1, 0].legend(fontsize=8)
    for vv in data["validation"]:
        ax[1, 1].semilogx(f, vv["d_broadband_band"]["45below"], label=f"{vv['source']} {vv['setting']} {vv['rpm']} RPM")
    ax[1, 1].set(xlabel="Hz", ylabel="dB", title="Validation proxies: broadband change, equal RPM")
    ax[1, 1].legend(fontsize=8)
    for a in ax.flat:
        a.grid(alpha=0.3)
    fig.suptitle(f"{'Amiet+Rozenberg' if data.get('te_model') == 'amiet' else 'BPM'} + serration + Gutin noise on DA4002 variants [SIM {data['run_date']}]")
    fig.tight_layout()
    fig.savefig(path, dpi=110)


def main():
    import sys

    te = "amiet" if "--te" in sys.argv and sys.argv[sys.argv.index("--te") + 1] == "amiet" else "bpm"
    init_worker(te)
    for s in ("L18", "STE1"):
        for t in TE_CASES.values():
            if t is not None:
                thick_polar(s, t)
    noise.neuralfoil_bl(coords(), OUT / f"bl_sda1075_ncrit{NCRIT:g}.npz", NCRIT)
    targets = {}
    for m in MODELS:
        rot, _ = build("baseline", m)
        targets[m] = bemt.solve(rot, 0.0, RPM0)["T"]
    jobs = [(var, m, targets[m]) for var in VARIANTS for m in MODELS]
    sjobs = [(var, c, targets) for var in SENS_VARIANTS for c in sens_cases() if c != "base"]
    vjobs = [("Li2018", "L18", n) for n in VALID["Li2018"]["rpms"]] + [("Candeloro2026", s, 5000) for s in ("STE1", "STE2")]
    with ProcessPoolExecutor(max_workers=4, initializer=init_worker, initargs=(te,)) as ex:
        rows = list(ex.map(run_variant, jobs))
        sens = list(ex.map(run_sens, sjobs))
        valid = list(ex.map(run_valid, vjobs))
    cur = {r["variant"]: r for r in rows if r["model"] == "current"}
    unc = {r["variant"]: r for r in rows if r["model"] == "uncorrected"}
    summary = {}
    for model, d in (("current", cur), ("uncorrected", unc)):
        b = d["baseline"]
        for var, r in d.items():
            if var == "baseline":
                continue
            summary[f"{model}/{var}"] = {
                "thrust_pct_rpm0": (r["rpm0"]["T"] / b["rpm0"]["T"] - 1) * 100,
                "rpm_equal_thrust": r["trim"]["rpm"],
                "power_pct_equal_thrust": (r["trim"]["P"] / b["trim"]["P"] - 1) * 100,
                **{f"dA_{k}": r["trim"]["noise"][k]["oaspl_a"] - b["trim"]["noise"][k]["oaspl_a"] for k in OBS},
                **{f"dZ_{k}": r["trim"]["noise"][k]["oaspl"] - b["trim"]["noise"][k]["oaspl"] for k in OBS},
                "dA_45below_equal_rpm": r["rpm0"]["noise"][MAIN_OBS]["oaspl_a"] - b["rpm0"]["noise"][MAIN_OBS]["oaspl_a"],
                "pass_thrust": (r["rpm0"]["T"] / b["rpm0"]["T"] - 1) * 100 > -5,
                "pass_noise": r["trim"]["noise"][MAIN_OBS]["oaspl_a"] - b["trim"]["noise"][MAIN_OBS]["oaspl_a"] <= -2,
            }
    err = {}
    for var in SENS_VARIANTS:
        base_d = summary[f"current/{var}"]["dA_45below"]
        ds = [s["dA"] for s in sens if s["variant"] == var]
        dev = np.array(ds) - base_d
        err[var] = {"base": base_d, "lo": float(min([base_d, *ds])), "hi": float(max([base_d, *ds])),
                    "rss": float(np.sqrt(np.sum(dev**2)))}
    data = {"run_date": date.today().isoformat(), "n_crit": NCRIT, "dcd": DCD, "rpm0": RPM0, "targets_T": targets,
            "observers": OBS, "main_observer": MAIN_OBS, "freq": noise.FREQ.tolist(), "summary": summary,
            "error_bars": err, "sensitivity": sens, "validation": valid, "variants": rows}
    OUT.mkdir(exist_ok=True)
    data["te_model"] = te
    sfx = "_amiet" if te == "amiet" else ""
    (OUT / f"noise_study{sfx}.json").write_text(json.dumps(data, indent=1))
    plot(data, OUT / f"noise_study{sfx}.png")
    b = cur["baseline"]
    print("baseline current: T", round(b["rpm0"]["T"], 4), {k: round(b["rpm0"]["noise"][k]["oaspl_a"], 1) for k in OBS})
    for k, s in summary.items():
        print(f"{k:28s} T@5000 {s['thrust_pct_rpm0']:+5.1f}%  rpm= {s['rpm_equal_thrust']:6.0f}  P= {s['power_pct_equal_thrust']:+5.1f}%  "
              f"dB(A) plane {s['dA_plane']:+5.2f} 45 {s['dA_45below']:+5.2f} axis {s['dA_axis']:+5.2f}  dB(Z)45 {s['dZ_45below']:+5.2f}")
    for k, e in err.items():
        print("err", k, {kk: round(x, 2) for kk, x in e.items()})
    for s in sens:
        print("sens", s["variant"], s["case"], round(s["dA"], 2))
    for vv in valid:
        print("valid", vv["source"], vv["setting"], vv["rpm"], "dT%", round(vv["dT_pct"], 1), "dOASPL", {k: round(x, 2) for k, x in vv["d_oaspl"].items()},
              "dA", {k: round(x, 2) for k, x in vv["d_oaspl_a"].items()}, "max band red", vv["max_band_reduction"], vv["f_max_reduction"])


if __name__ == "__main__":
    main()
