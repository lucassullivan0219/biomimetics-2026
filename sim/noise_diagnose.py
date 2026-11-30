"""Why the noise model misses Li 2018's measured serration benefit (card on the mismatch).

Diagnostics on the Li 2018 proxy rotor (DA4002 shape scaled to R 0.103 m, c(0.75R) 16.3 mm) at 3000/5000/7000 RPM
and on the DA4002 at 5000 RPM, current BEMT model:
  D1  BPM regime per station: alpha*, Re, separated branch or not; NeuralFoil's view of the same section
      (upper-surface transition x/c, shape factor H and dstar at the TE) -> is the flow really separated?
  D2  noise change from L18 serrations with BPM's separated branch forced off (attached TBL-TE everywhere)
      and with NeuralFoil boundary layers, vs the base model.
  D3  serration factor alone (Lyu-type): frequency at which it reaches -1/-3/-5/-7 dB for Li's teeth at 0.75R;
      Strouhal numbers of those frequencies; where Li's St ~ 2 falls.
  D4  BPM laminar vortex shedding (LBL-VS) at these Reynolds numbers: Rc / Rc0 and the level term G2.
Run:  uv run python sim/noise_diagnose.py      (~2 min)
Writes sim/out/noise_diagnose.json.
"""
from __future__ import annotations

import json
from datetime import date
from pathlib import Path

import numpy as np

import bemt
import noise
import noise_study as ns
import validate_da4002 as v

HERE = Path(__file__).parent
OUT = HERE / "out"


def proxy_scale(R, c75_mm):
    c75_base = np.interp(0.75, *v.load_table(v.DATA / "da4002_5x3.75_geom.txt")[:, :2].T)
    return c75_mm / 1000 / (c75_base * R)


def regime(sol, rot, st, nf_bl):
    import neuralfoil as nf

    rows = []
    co = ns.coords()
    for i, e in enumerate(sol["elements"]):
        c = rot.c_over_R[i] * rot.radius * st[i].chord_factor
        re = e["W"] * c / noise.NU
        a0 = bemt.alpha0_deg(ns.P_BASE, re)
        a = max(e["alpha_deg"] - a0, 0.0)
        M = e["W"] / noise.C0
        gam0 = 23.430 * M + 4.651
        o = nf.get_aero_from_coordinates(coordinates=co, alpha=np.array([e["alpha_deg"]]), Re=np.array([re]), n_crit=ns.NCRIT,
                                         model_size="large")
        rows.append({"r_over_R": float(rot.r_over_R[i]), "alpha": e["alpha_deg"], "alpha_star": a, "re": re, "M": M,
                     "gamma0": gam0, "bpm_separated": bool(a >= gam0 or a > noise.STALL),
                     "nf_top_xtr": float(o["Top_Xtr"][0]), "nf_H_upper_te": float(o["upper_bl_H_31"][0]),
                     "nf_dstar_s_over_c": float(o["upper_bl_theta_31"][0] * o["upper_bl_H_31"][0]),
                     "bpm_dstar_s_over_c": noise.bl_thickness_bpm(1.0, re, a)[1], "nf_conf": float(o["analysis_confidence"][0])})
    return rows


def dnoise(rot_b, st_b, rot_s, st_s, rpm, opt, obs_deg=45.0):
    sb, ss = ns.solve(rot_b, rpm), ns.solve(rot_s, rpm)
    obs = noise.observer(1.0, obs_deg)
    nb = noise.rotor_noise(sb, rot_b, st_b, obs, opt, ns.a0fn)
    nsr = noise.rotor_noise(ss, rot_s, st_s, obs, opt, ns.a0fn)
    d = np.array(nsr["broadband"]) - np.array(nb["broadband"])
    return {"d_oaspl": nsr["oaspl"] - nb["oaspl"], "d_oaspl_a": nsr["oaspl_a"] - nb["oaspl_a"],
            "max_band_reduction": float(-d.min()), "f_max": float(noise.FREQ[int(np.argmin(d))]), "d_band": d.round(2).tolist(),
            "base_broadband": np.round(nb["broadband"], 1).tolist(), "base_sources_a": nb["source_oaspl_a"]}


def lblvs_terms(re, alpha_star):
    rc0 = 10 ** (0.215 * alpha_star + 4.978) if alpha_star <= 3 else 10 ** (0.120 * alpha_star + 5.263)
    d = re / rc0
    ld = np.log10(d)
    g2 = 77.852 * ld + 15.328 if d <= 0.3237 else (65.188 * ld + 9.125 if d <= 0.5689 else -114.052 * ld**2 if d <= 1.7579 else
                                                   (-65.188 * ld + 9.125 if d <= 3.0889 else -77.852 * ld + 15.328))
    return rc0, d, g2


def main():
    ns.init_worker()
    nf_bl = noise.neuralfoil_bl(ns.coords(), OUT / f"bl_sda1075_ncrit{ns.NCRIT:g}.npz", ns.NCRIT)
    opts = {"base": noise.NoiseOptions(), "attached (no separated branch)": noise.NoiseOptions(allow_sep=False),
            "NeuralFoil BL": noise.NoiseOptions(bl="neuralfoil", bl_fn=nf_bl),
            "NeuralFoil BL + attached": noise.NoiseOptions(bl="neuralfoil", bl_fn=nf_bl, allow_sep=False)}
    out = {"run_date": date.today().isoformat(), "li": [], "da4002": {}}
    R, c75 = 0.103, 16.3
    sc = proxy_scale(R, c75)
    for rpm in (3000, 5000, 7000):
        rb, sb = ns.build("baseline", "current", radius=R, chord_scale=sc)
        rs, ss_ = ns.build("L18/thin", "current", radius=R, chord_scale=sc)
        sol = ns.solve(rb, rpm)
        row = {"rpm": rpm, "regime": regime(sol, rb, sb, nf_bl), "cases": {}}
        for k, o in opts.items():
            row["cases"][k] = dnoise(rb, sb, rs, ss_, rpm, o)
        U75 = rpm * 2 * np.pi / 60 * 0.75 * R
        row["U75"] = U75
        out["li"].append(row)
        print(f"Li proxy {rpm} RPM, U(0.75R) {U75:.1f} m/s, Re(0.75R) {U75 * c75 / 1000 / noise.NU:.0f}")
        sep = [x["bpm_separated"] for x in row["regime"]]
        print(f"  BPM separated stations {sum(sep)}/{len(sep)}; alpha* range {min(x['alpha_star'] for x in row['regime']):.1f}-"
              f"{max(x['alpha_star'] for x in row['regime']):.1f}, gamma0 ~{row['regime'][-5]['gamma0']:.1f}")
        for x in row["regime"][::6]:
            print(f"   r/R {x['r_over_R']:.2f} a {x['alpha']:.1f} a* {x['alpha_star']:.1f} Re {x['re']:.0f} sepBPM {x['bpm_separated']} "
                  f"NF xtr {x['nf_top_xtr']:.2f} H_te {x['nf_H_upper_te']:.2f} d*/c NF {x['nf_dstar_s_over_c']:.3f} BPM {x['bpm_dstar_s_over_c']:.3f}")
        for k, d in row["cases"].items():
            print(f"  {k:32s} dOASPL {d['d_oaspl']:+.2f} dB(A) {d['d_oaspl_a']:+.2f} max band -{d['max_band_reduction']:.2f} @ {d['f_max']:.0f}")
    # D3: serration factor alone at 0.75R
    f = np.geomspace(500, 100000, 400)
    d3 = []
    for rpm in (3000, 5000, 7000):
        U = rpm * 2 * np.pi / 60 * 0.75 * R
        h, lam = 0.10 * c75 / 1000 / 2, 0.20 * c75 / 1000
        r = 10 * np.log10(noise.serration_ratio(f, U, h, lam))
        hit = {lvl: (float(f[np.argmax(r <= -lvl)]) if (r <= -lvl).any() else None) for lvl in (1, 3, 5, 7)}
        st = {lvl: (None if x is None else {"f_c_over_U": x * c75 / 1000 / U, "f_2h_over_U": x * 2 * h / U}) for lvl, x in hit.items()}
        d3.append({"rpm": rpm, "U75": U, "f_for_reduction": hit, "strouhal": st, "limit_db": float(10 * np.log10(1 + (2.1 * 4 * h / lam) ** 2))})
        print(f"D3 {rpm} RPM: U {U:.1f}; f for -1/-3/-5/-7 dB: {hit}; limit -{d3[-1]['limit_db']:.1f} dB")
        print(f"   St=2 means f = {2 * U / (c75 / 1000):.0f} Hz (St on chord) or {2 * U / (2 * h):.0f} Hz (St on 2h)")
    out["d3"] = d3
    # D4: LBL-VS terms
    d4 = []
    for x in out["li"][0]["regime"][::4] + out["li"][2]["regime"][::4]:
        rc0, d, g2 = lblvs_terms(x["re"], x["alpha_star"])
        d4.append({"re": x["re"], "alpha_star": x["alpha_star"], "rc0": rc0, "rc_over_rc0": d, "G2": g2})
    out["d4"] = d4
    print("D4 LBL-VS: Rc/Rc0 range", min(z["rc_over_rc0"] for z in d4), max(z["rc_over_rc0"] for z in d4),
          "G2 range", min(z["G2"] for z in d4), max(z["G2"] for z in d4))
    # DA4002 equal-thrust with forced attached flow
    targets = {"current": ns.bemt.solve(ns.build("baseline", "current")[0], 0.0, ns.RPM0)["T"]}
    for k, o in opts.items():
        res = {}
        for var in ("baseline", "L18/thin", "L18/0.4mm", "STE1/thin"):
            rot, st = ns.build(var, "current")
            rpm, sol = ns.trim(rot, targets["current"])
            n = noise.rotor_noise(sol, rot, st, noise.observer(1.0, 45.0), o, ns.a0fn)
            res[var] = n["oaspl_a"]
        out["da4002"][k] = {var: res[var] - res["baseline"] for var in res} | {"baseline_oaspl_a": res["baseline"]}
        print(f"DA4002 equal thrust [{k}]: baseline {res['baseline']:.1f} dB(A); " +
              " ".join(f"{var} {res[var] - res['baseline']:+.2f}" for var in res if var != "baseline"))
    (OUT / "noise_diagnose.json").write_text(json.dumps(out, indent=1, default=float))


if __name__ == "__main__":
    main()
