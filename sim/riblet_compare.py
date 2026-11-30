"""Shark-skin riblets on the DA4002 5x3.75: thrust, power and noise (simulation list item 6).

Cases (riblets.py has the mapping and sources):
  ideal-5 / ideal-8      DR 5 % / 8 % on all turbulent skin friction (s+ assumed optimal everywhere; upper bound)
  fixed-8/<s>um          one riblet spacing s on the whole blade, DR(s+) with DR_MAX 8 %: s = design value
                         (s+ = 15 at 0.75 R, 5000 RPM hover, suction side) and printable sizes
  allfric-8              8 % on ALL skin friction, laminar too (not physical; the most riblets could ever give)
Each case runs with the current BEMT model (n_crit 3 + dCd 0.0325 + Snel) and the uncorrected one (n_crit 3).
For each: hover at 5000 RPM (thrust and power change; criterion thrust loss < 5 %), then equal thrust (RPM
re-trimmed to the baseline thrust) with power and noise from the main noise model (Amiet TE + Rozenberg + NeuralFoil
BL, noise_study.py --te amiet). Noise case "wps": the turbulent wall-pressure spectrum is also scaled by
(1 - DR)^2 (as tau_w^2 in the Rozenberg scaling) -- speculative, an upper bound for a riblet TE-noise effect.

CAD cases (geometry of cad/da4002_prop.py, riblets s 0.30 mm on the suction side, x/c 0.40-0.85, r/R 0.45-0.95):
  rib-cad       baseline + CAD riblets (fixed mode, DR_MAX 8 %)
  combo2        tubercles to r/R 0.35 + L18 serrations with 0.4 mm TE (noise_study variant combo/L18-0.4mm/0.35)
  combo3        combo2 + CAD riblets: the three ideas on one rotor;  combo3-ideal: riblets at 8 % on all turbulent
                friction in the band (upper bound)

Run:  uv run python sim/riblet_compare.py      (~3-5 min on 4 cores)
Writes sim/out/riblets_compare.json and riblets_compare.png.
"""
from __future__ import annotations

import json
from concurrent.futures import ProcessPoolExecutor
from datetime import date
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

import bemt
import noise
import noise_study as ns
import riblets as rb
import validate_da4002 as v

HERE = Path(__file__).parent
OUT = HERE / "out"
RPM0 = ns.RPM0
CRUISE = (6045.0, 0.57)  # UIUC tunnel RPM and advance ratio near the measured efficiency peak (forward-flight check)
PRINT_S_UM = [100, 200, 400]  # SLA-class (~0.1 mm) and FDM-class (0.2 / 0.4 mm nozzle) groove spacings
SEC = None


def section():
    global SEC
    if SEC is None:
        SEC = rb.RibletSection(rb.bl_table(ns.coords(), OUT / f"riblet_bl_sda1075_ncrit{ns.NCRIT:g}.npz", ns.NCRIT))
    return SEC


def design_spacing() -> dict:
    """s for s+ = S_OPT on the suction-side turbulent stations at 0.75 R, 5000 RPM hover (current model)."""
    rot, _ = ns.build("baseline", "current")
    s = bemt.solve(rot, 0.0, RPM0)
    rr = np.array([e["r"] / v.R for e in s["elements"]])
    i = int(np.argmin(abs(rr - 0.75)))
    e = s["elements"][i]
    c = rot.c_over_R[i] * v.R
    re = e["W"] * c / rb.NU
    wu = section().wall_units(e["alpha_deg"], re, c, "upper")
    lv = np.array(wu["l_visc_um"])
    span = []
    for k in range(len(rr)):
        ek = s["elements"][k]
        ck = rot.c_over_R[k] * v.R
        w = section().wall_units(ek["alpha_deg"], ek["W"] * ck / rb.NU, ck, "upper")
        span.append({"r_over_R": float(rr[k]), "chord_mm": ck * 1e3, "re": ek["W"] * ck / rb.NU,
                     "alpha": ek["alpha_deg"], "xtr_upper": w["xtr"],
                     "l_visc_um_median": float(np.median(w["l_visc_um"])) if w["l_visc_um"] else None})
    n = CRUISE[0] / 60
    sc = bemt.solve(rot, CRUISE[1] * n * 2 * v.R, CRUISE[0])
    ec = sc["elements"][i]
    rec = ec["W"] * c / rb.NU
    wc = section().wall_units(ec["alpha_deg"], rec, c, "upper")
    cruise = {"rpm": CRUISE[0], "J": CRUISE[1], "re": rec, "alpha": ec["alpha_deg"], "xtr_upper": wc["xtr"],
              "s_um": float(rb.S_OPT * np.median(wc["l_visc_um"])) if wc["l_visc_um"] else None}
    return {"cruise": cruise, "r_over_R": float(rr[i]), "chord_mm": c * 1e3, "re": re, "alpha": e["alpha_deg"], "W": e["W"],
            "xtr_upper": wu["xtr"], "x": wu["x"], "l_visc_um": wu["l_visc_um"],
            "s_um": float(rb.S_OPT * np.median(lv)), "s_um_range": [float(rb.S_OPT * lv.min()), float(rb.S_OPT * lv.max())],
            "span": span}


CAD_CASES = {"rib-cad": ("baseline", "fixed"), "combo2": ("combo/L18-0.4mm/0.35", None),
             "combo3": ("combo/L18-0.4mm/0.35", "fixed"), "combo3-ideal": ("combo/L18-0.4mm/0.35", "ideal")}


def cases(s_design_um: float) -> dict:
    out = {"baseline": ("none", 0.0, 0.0), "ideal-5": ("ideal", rb.DR_MAX["low"], 0.0),
           "ideal-8": ("ideal", rb.DR_MAX["high"], 0.0), "allfric-8": ("all_friction", rb.DR_MAX["high"], 0.0)}
    out[f"fixed-8/{s_design_um:.0f}um"] = ("fixed", rb.DR_MAX["high"], s_design_um)
    for s in PRINT_S_UM:
        out[f"fixed-8/{s}um"] = ("fixed", rb.DR_MAX["high"], float(s))
    for k, (var, mode) in CAD_CASES.items():
        out[k] = (mode or "none", rb.DR_MAX["high"], rb.RIB_CAD["s_um"], var)
    return out


def build(case_def, model):
    mode, dr, s_um = case_def[:3]
    if len(case_def) > 3:  # CAD geometry: (mode, dr, s_um, variant) with riblets only on the CAD band
        rot, st = ns.build(case_def[3], model)
        c = rb.RIB_CAD
        if mode != "none":
            rot.polar = [rb.RibletPolar(p, section(), mode, dr, s_um * 1e-6 / (cr * v.R), c["x0"], c["x1"], c["sides"])
                         if c["r0"] <= r <= c["r1"] else p for p, cr, r in zip(rot.polar, rot.c_over_R, rot.r_over_R)]
        return rot, st
    rot, st = ns.build("baseline", model)
    if mode != "none":
        rot.polar = [rb.RibletPolar(p, section(), mode, dr, s_um * 1e-6 / (c * v.R))
                     for p, c in zip(rot.polar, rot.c_over_R)]
    return rot, st


def init(te="amiet"):
    ns.init_worker(te)
    section()


def with_wps_scale(k: float):
    """Context: scale every Amiet wall-pressure spectrum by k (restored afterwards)."""
    orig = noise.amiet_te_sources

    class _C:
        def __enter__(self):
            def f(*a, **kw):
                src = orig(*a, **kw)
                src["phi"] = src["phi"] * k
                return src
            noise.amiet_te_sources = f

        def __exit__(self, *exc):
            noise.amiet_te_sources = orig
    return _C()


def spanwise(sol, rot):
    out = {"r_over_R": [], "dcd": [], "cd": [], "cf_turb": [], "splus": []}
    for i, e in enumerate(sol["elements"]):
        p = rot.polar[i] if isinstance(rot.polar, list) else rot.polar
        re = e["W"] * rot.c_over_R[i] * v.R / rb.NU
        if isinstance(p, rb.RibletPolar):
            d = section().evaluate(e["alpha_deg"], re, p.mode, p.dr_max, p.s_over_c, p.x0, p.x1, p.sides)
        else:
            d = section().evaluate(e["alpha_deg"], re, "none", 0.0)
            d["dcd"] = 0.0
        out["r_over_R"].append(e["r"] / v.R)
        out["dcd"].append(d["dcd"])
        out["cd"].append(e["cd"])
        out["cf_turb"].append(d["cf_turb"])
        out["splus"].append(d["splus_mean"])
    return out


def run(job):
    name, case_def, model, target_T = job
    rot, st = build(case_def, model)
    s0 = ns.solve(rot, RPM0)
    rpm, s1 = ns.trim(rot, target_T)
    res = {"case": name, "model": model, "def": list(case_def),
           "rpm0": {"T": s0["T"], "P": s0["P"], "noise": ns.slim(ns.noises(s0, rot, st))},
           "trim": {"rpm": rpm, "T": s1["T"], "P": s1["P"], "noise": ns.slim(ns.noises(s1, rot, st))},
           "span": spanwise(s0, rot)}
    n = CRUISE[0] / 60
    sc = bemt.solve(rot, CRUISE[1] * n * 2 * v.R, CRUISE[0])
    res["cruise"] = {"T": sc["T"], "P": sc["P"], "eta": sc["eta"], "span": spanwise(sc, rot)}
    if case_def[0] in ("ideal", "all_friction") and model == "current" and len(case_def) == 3:
        with with_wps_scale((1 - case_def[1]) ** 2):
            res["trim"]["noise_wps"] = ns.slim(ns.noises(s1, rot, st))
    return res


def plot(data, path):
    fig, ax = plt.subplots(1, 3, figsize=(15, 4.3))
    b = data["rows"]["current/baseline"]
    for name, r in data["rows"].items():
        if not name.startswith("current/") or name.endswith("baseline"):
            continue
        sp = r["span"]
        ax[0].plot(sp["r_over_R"], np.array(sp["dcd"]) / np.array(b["span"]["cd"]) * 100, label=name.split("/", 1)[1])
    ax[0].set(title="Riblet dCd / Cd per station (current model, 5000 RPM)", xlabel="r/R", ylabel="%")
    ax[0].legend(fontsize=7)
    sp = b["span"]
    ax[1].plot(sp["r_over_R"], np.array(sp["cf_turb"]) / np.array(sp["cd"]) * 100, "k-")
    ax[1].set(title="Turbulent skin friction share of section Cd (NeuralFoil)", xlabel="r/R", ylabel="% of Cd (incl. dCd 0.0325)")
    names = [k for k in data["summary"] if k.startswith("current/")]
    x = np.arange(len(names))
    ax[2].bar(x - 0.2, [data["summary"][k]["thrust_pct_rpm0"] for k in names], 0.4, label="thrust @5000 RPM %")
    ax[2].bar(x + 0.2, [data["summary"][k]["power_pct_equal_thrust"] for k in names], 0.4, label="power @equal thrust %")
    ax[2].set_xticks(x, [k.split("/", 1)[1] for k in names], rotation=30, fontsize=7)
    ax[2].axhline(0, color="k", lw=0.5)
    ax[2].set(title="Whole rotor (current model)")
    ax[2].legend(fontsize=7)
    fig.tight_layout()
    fig.savefig(path, dpi=120)


def main():
    init()
    des = design_spacing()
    cs = cases(des["s_um"])
    targets = {}
    for m in ns.MODELS:
        rot, _ = ns.build("baseline", m)
        targets[m] = bemt.solve(rot, 0.0, RPM0)["T"]
    jobs = [(n, d, m, targets[m]) for n, d in cs.items() for m in ns.MODELS]
    with ProcessPoolExecutor(max_workers=4, initializer=init) as ex:
        rows = {f"{r['model']}/{r['case']}": r for r in ex.map(run, jobs)}
    summary = {}
    for k, r in rows.items():
        model, case = k.split("/", 1)
        if case == "baseline":
            continue
        b = rows[f"{model}/baseline"]
        s = {
            "thrust_pct_rpm0": (r["rpm0"]["T"] / b["rpm0"]["T"] - 1) * 100,
            "power_pct_rpm0": (r["rpm0"]["P"] / b["rpm0"]["P"] - 1) * 100,
            "rpm_equal_thrust": r["trim"]["rpm"],
            "power_pct_equal_thrust": (r["trim"]["P"] / b["trim"]["P"] - 1) * 100,
            **{f"dA_{o}": r["trim"]["noise"][o]["oaspl_a"] - b["trim"]["noise"][o]["oaspl_a"] for o in ns.OBS},
            "cruise_thrust_pct": (r["cruise"]["T"] / b["cruise"]["T"] - 1) * 100,
            "cruise_power_pct": (r["cruise"]["P"] / b["cruise"]["P"] - 1) * 100,
            "cruise_eta_pts": (r["cruise"]["eta"] - b["cruise"]["eta"]) * 100,
        }
        if "noise_wps" in r["trim"]:
            s["dA_45below_wps"] = r["trim"]["noise_wps"][ns.MAIN_OBS]["oaspl_a"] - b["trim"]["noise"][ns.MAIN_OBS]["oaspl_a"]
        summary[k] = s
    for model in ns.MODELS:
        c2 = rows[f"{model}/combo2"]
        for k3 in ("combo3", "combo3-ideal"):
            r3 = rows[f"{model}/{k3}"]
            summary[f"{model}/{k3}"]["vs_combo2"] = {
                "thrust_pct_rpm0": (r3["rpm0"]["T"] / c2["rpm0"]["T"] - 1) * 100,
                "power_pct_equal_thrust": (r3["trim"]["P"] / c2["trim"]["P"] - 1) * 100,
                "dA_45below": r3["trim"]["noise"][ns.MAIN_OBS]["oaspl_a"] - c2["trim"]["noise"][ns.MAIN_OBS]["oaspl_a"]}
    data = {"run_date": date.today().isoformat(), "n_crit": ns.NCRIT, "dcd": ns.DCD, "rpm0": RPM0, "te_model": "amiet",
            "dr_max": rb.DR_MAX, "s_opt": rb.S_OPT, "rib_cad": rb.RIB_CAD, "design": des, "cases": {k: list(v_) for k, v_ in cs.items()},
            "targets_T": targets, "summary": summary, "rows": rows}
    OUT.mkdir(exist_ok=True)
    (OUT / "riblets_compare.json").write_text(json.dumps(data, indent=1))
    plot(data, OUT / "riblets_compare.png")
    print("design point:", {k: (round(x, 3) if isinstance(x, float) else None) for k, x in des.items()
                            if k in ("r_over_R", "chord_mm", "re", "alpha", "W", "xtr_upper", "s_um")}, "s range", des["s_um_range"], "cruise", des["cruise"])
    for k, s in summary.items():
        print(f"{k:24s} T@5000 {s['thrust_pct_rpm0']:+6.2f}%  P@5000 {s['power_pct_rpm0']:+6.2f}%  rpm= {s['rpm_equal_thrust']:6.0f}  "
              f"P@eqT {s['power_pct_equal_thrust']:+6.2f}%  dB(A) 45 {s['dA_45below']:+5.2f} plane {s['dA_plane']:+5.2f}"
              + f"  cruise T {s['cruise_thrust_pct']:+5.2f}% P {s['cruise_power_pct']:+5.2f}% eta {s['cruise_eta_pts']:+5.2f}pt"
              + (f"  vs combo2 T {s['vs_combo2']['thrust_pct_rpm0']:+5.3f}% P@eqT {s['vs_combo2']['power_pct_equal_thrust']:+5.3f}% dB {s['vs_combo2']['dA_45below']:+5.3f}" if "vs_combo2" in s else "")
              + (f"  wps {s['dA_45below_wps']:+5.2f}" if "dA_45below_wps" in s else ""))


if __name__ == "__main__":
    main()
