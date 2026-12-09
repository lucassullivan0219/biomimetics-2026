"""Physics regression tests for the noise model (locks the fixes of the 2026-12-10 audit; correction card BIO-20261210-0428).

1. Separation guard: one element at r/R ~0.76, Re ~2e4, alpha 4 -> 12 deg: the main-model (Amiet + Rozenberg, H cap)
   TE source may drop by at most 10 dB (the uncapped model collapsed by ~50 dB, i.e. "more separation = quieter").
2. Speed exponent: 2-blade thin base, fixed geometry, 3000 -> 6000 RPM: TE source p^2 ~ W^n with n in [4.5, 5.8].
3. Same-TE baseline: Python (product_v2_study.ref_design rule, on the rotor-lab tables) and JS (js/design.js
   refDesign) give the same dB(A) change of the 2-blade STE1 0.4 mm design vs its same-TE baseline (<= 0.02 dB), and
   the same station specs.
4. CAD alignment: the serrations end where the CAD teeth end (V2 0.9252, STE1 literature span 0.9319), the same in
   cad/da4002_prop.py (recomputed from its constants), sim/serrations.py, sim/product_v2_study.py and js/design.js.
5. LE turbulence noise: u' = 0 is exactly the clean result; doubling u' adds exactly 6.02 dB to the LE source;
   le_h = 0.5 A_c c in Python and JS; the tubercle reduction is capped at 12 dB and Python = JS (< 0.001 dB).

Needs site/rotor-lab/data/lab.json (export_lab_data.py) and node. Run: uv run python sim/test_noise_physics.py
Prints OK when every check passes (exit code 1 otherwise).
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy.optimize import brentq

HERE = Path(__file__).parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))

import bemt  # noqa: E402
import export_lab_data as ex  # noqa: E402
import noise  # noqa: E402
import noise_study as ns  # noqa: E402
import product_v2_study as pv  # noqa: E402
import serrations as srr  # noqa: E402
import tubercles as tub  # noqa: E402

FAILS: list[str] = []


def check(ok: bool, msg: str):
    print(("ok   " if ok else "FAIL ") + msg)
    if not ok:
        FAILS.append(msg)


def node(script: str) -> dict:
    """Run a node script (CommonJS) from the repo root; it must print one JSON line."""
    out = subprocess.run(["node", "-e", script], cwd=ROOT, capture_output=True, text=True, timeout=600)
    if out.returncode:
        raise RuntimeError(out.stderr)
    return json.loads(out.stdout.strip().splitlines()[-1])


JS_HEAD = """
const B = require('./site/rotor-lab/js/bemt.js'), D = require('./site/rotor-lab/js/design.js'), N = require('./site/rotor-lab/js/noise.js');
const lab = JSON.parse(require('fs').readFileSync('./site/rotor-lab/data/lab.json', 'utf8'));
const model = new B.Model(lab), nm = new N.Model(lab, B.Table), O = { nCrit: 3, dcd: lab.defaults.dcd, snel: true };
"""


def te_level(alpha: float, re: float, c: float, h_cap: float) -> float:
    """Unweighted level (dB) of the Amiet TE source of one element, observer 1 m normal to the chord."""
    U = re * noise.NU / c
    te = pv.ns.BASE_KW["te_fn"](alpha, re)
    src = noise.amiet_te_sources(noise.FREQ, U, c, te, "rozenberg", h_cap=h_cap)
    p2 = noise.amiet_band_p2(src, U, c, 0.002, 0.0, 0.0, 1.0)
    return float(10 * np.log10(np.sum(p2) / noise.P_REF**2 + 1e-300))


def test_separation():
    rot, _ = pv.build(pv.design(*pv.VARIANTS["2B_base_thin"]), "current")
    i = int(np.argmin(np.abs(rot.r_over_R - 0.76)))
    c = rot.c_over_R[i] * rot.radius
    re = 2e4
    lv = {a: te_level(a, re, c, noise.H_CAP) for a in (4.0, 8.0, 12.0)}
    leg = {a: te_level(a, re, c, 0.0) for a in (4.0, 12.0)}
    drop = lv[4.0] - lv[12.0]
    check(drop <= 10.0, f"1 separation guard: alpha 4 -> 12 deg at r/R {rot.r_over_R[i]:.2f}, Re 2e4: main TE source "
                        f"changes {-drop:+.1f} dB (limit -10); legacy uncapped {leg[12.0] - leg[4.0]:+.1f} dB")


def test_speed_exponent():
    import noise_amiet_valid as nav
    r = nav.speed_exponent("amiet_rozenberg")
    n = r["n_3000_6000"]
    check(4.5 <= n <= 5.8, f"2 speed exponent of the main TE source n = {n:.2f} (3000 -> 6000 RPM, limit 4.5-5.8)")


def lab_tables():
    lab = json.loads((ROOT / "site/rotor-lab/data/lab.json").read_text(encoding="utf-8"))
    return lab, lab["grid"], lab["tables"], lab["riblet"]["tables"]


def py_ref_spec(d: dict, keep_bp: bool, rr) -> tuple[list, dict]:
    """product_v2_study.ref_design as rotor-lab station specs (thickened TE on the serrated span, k = 1)."""
    rd = pv.ref_design(d, keep_bp)
    th = rd["thick"]
    sp = [[f"thick/{th['set']}/{th['t_mm']:g}" if th and th["r0"] <= r <= th["r1"] else "base", 1.0, 1.0, None, 1.0]
          for r in rr]
    return sp, rd


def py_ref_stations(rd: dict, rot) -> list:
    t0, psi0 = noise.te_geometry(ns.coords())
    th, out = rd["thick"], []
    for r, cr in zip(rot.r_over_R, rot.c_over_R):
        if th and th["r0"] <= r <= th["r1"]:
            _, pp = noise.te_geometry(ns.thick_coords(th["set"], th["t_mm"]))
            out.append(noise.Station(h_te=th["t_mm"] / 1000, psi=pp))
        else:
            out.append(noise.Station(h_te=t0 * cr * rot.radius, psi=psi0))
    return out


def test_same_te():
    lab, grid, tabs, ribt = lab_tables()
    rr = np.array(lab["rotor"]["r_over_R"])
    d = pv.design(*pv.VARIANTS["2B_STE1_0.4mm"])
    dl = {k: d[k] for k in ("B", "dB", "spinner", "tub", "ser", "rib")}
    opt = noise.NoiseOptions(**ns.BASE_KW)
    obs = noise.observer(1.0, 45.0)
    mk = lambda sp, B=2, dB=0.0: ex.spec_rotor(sp, grid, tabs, ribt, 3.0, ex.DCD, True, B, dB)
    rot_b = mk(ex.design_spec({"tub": None, "ser": None, "rib": None}, rr))
    target = bemt.solve(rot_b, 0.0, 5000.0)["T"]
    trim = lambda rot: brentq(lambda n: bemt.solve(rot, 0.0, n)["T"] - target, 1500, 12000, xtol=0.01)
    sp_d = ex.design_spec(dl, rr)
    rot_d = mk(sp_d)
    sp_r, rd = py_ref_spec(d, False, rr)
    rot_r = mk(sp_r)
    n_d, n_r = trim(rot_d), trim(rot_r)
    z_d = noise.rotor_noise(ns.solve(rot_d, n_d), rot_d, ex.design_stations(dl, rot_d), obs, opt, ns.a0fn)["oaspl_a"]
    z_r = noise.rotor_noise(ns.solve(rot_r, n_r), rot_r, py_ref_stations(rd, rot_r), obs, opt, ns.a0fn)["oaspl_a"]
    js = node(JS_HEAD + f"""
const d = {json.dumps(dl)}, ref = D.refDesign(lab, d, false), obs = N.observer(1, 45);
const rd = model.build(D.stationSpec(lab, d, lab.rotor.r_over_R), O), rr = model.build(ref.specs, O);
const zd = nm.rotorNoise(B.solve(rd, 0, {n_d}), rd, D.stations(lab, d, rd), obs, 'amiet');
const zr = nm.rotorNoise(B.solve(rr, 0, {n_r}), rr, ref.stations(rr), obs, 'amiet');
console.log(JSON.stringify({{ d: zd.dba - zr.dba, specs: ref.specs.map(x => x[0]), B: ref.specs.B, dB: ref.specs.dB }}));
""")
    dpy = z_d - z_r
    check(abs(js["d"] - dpy) <= 0.02, f"3 same-TE: 2B STE1 0.4 mm vs its same-TE baseline: Python {dpy:+.3f}, "
                                      f"JS {js['d']:+.3f} dB(A) (limit 0.02)")
    check(js["specs"] == [x[0] for x in sp_r] and js["B"] == 2 and js["dB"] == 0,
          "3 same-TE: JS refDesign station specs = Python ref_design (thickened span, 2 blades, pitch 0)")


def test_cad_end():
    src = (ROOT / "cad/da4002_prop.py").read_text(encoding="utf-8")
    c_ref = float(re.search(r"^SER_C_REF = ([0-9.]+)", src, re.M).group(1))
    m = re.search(r'"STE1": \(3 / 13\.8, 4 / 13\.8, 0\.95 - 20 / 114\.3, 0\.95\)', src)
    check(bool(m) and abs(c_ref - srr.SER_C_REF) < 1e-12, "4 CAD: STE1 tooth (3/13.8, 4/13.8) and SER_C_REF read from cad/da4002_prop.py")
    s_half = 4 / 13.8 * c_ref / 2

    def cad(s0, s1):  # the CAD builder's own formula (build_custom_prop)
        mm = 2 * int((s1 - s0) / s_half / 2)
        return round(s0 + mm * s_half, 4)

    lit0 = 0.95 - 20 / 114.3
    exp = {"V2": cad(0.35, 0.95), "STE1": cad(lit0, 0.95)}
    py = {"V2": srr.cad_end("STE1", 0.35, 0.95), "STE1": srr.cad_end("STE1", lit0, 0.95)}
    pvv = {"V2": pv.V2_SER_END, "STE1": pv.design(*pv.VARIANTS["2B_STE1_thin"])["ser"]["r1"]}
    js = node(JS_HEAD + f"""
console.log(JSON.stringify({{ V2: D.serEnd(lab, lab.variants.product_v2.design.ser),
  STE1: D.serEnd(lab, {{ set: 'STE1', r0: {lit0}, r1: 0.95 }}), V2thin: D.serEnd(lab, lab.variants.product_v2_thin.design.ser) }}));
""")
    check(exp["V2"] == 0.9252, f"4 CAD: V2 teeth end at r/R {exp['V2']} (expected 0.9252)")
    for k in exp:
        check(py[k] == exp[k] and abs(pvv[k] - exp[k]) < 1e-9 and abs(js[k] - exp[k]) < 1e-9,
              f"4 CAD: {k} serration end CAD {exp[k]} = serrations {py[k]} = product_v2_study {pvv[k]} = JS {js[k]}")
    check(abs(js["V2thin"] - exp["V2"]) < 1e-9, "4 CAD: V2 thin preset in the lab ends at the same tooth")


def test_le():
    rot, st = pv.build(pv.design(*pv.VARIANTS["3B_p2_v2_thin"]), "current")
    s = ns.solve(rot, 4500.0)
    obs = noise.observer(1.0, 45.0)
    kw = dict(ns.BASE_KW)
    z0 = noise.rotor_noise(s, rot, st, obs, noise.NoiseOptions(**kw), ns.a0fn)
    z00 = noise.rotor_noise(s, rot, st, obs, noise.NoiseOptions(**kw, le_u=0.0), ns.a0fn)
    check(z0["oaspl_a"] == z00["oaspl_a"] and "le" not in z00["spl"], "5 LE: u' = 0 gives exactly the clean result")
    z1 = noise.rotor_noise(s, rot, st, obs, noise.NoiseOptions(**kw, le_u=0.1, le_scale=0.005), ns.a0fn)
    z2 = noise.rotor_noise(s, rot, st, obs, noise.NoiseOptions(**kw, le_u=0.2, le_scale=0.005), ns.a0fn)
    dle = z2["source_oaspl_a"]["le"] - z1["source_oaspl_a"]["le"]
    check(abs(dle - 20 * np.log10(2)) < 1e-6, f"5 LE: doubling u' adds {dle:.4f} dB to the LE source (exact 6.0206)")
    ts = tub.SETTINGS["A2L7.5"]
    i = next(k for k, r in enumerate(rot.r_over_R) if 0.15 <= r <= 0.35)
    c = rot.c_over_R[i] * rot.radius * st[i].chord_factor
    check(abs(st[i].le_h - 0.5 * ts["A_c"] * c) < 1e-12, f"5 LE: Python le_h = 0.5 A_c c ({st[i].le_h * 1000:.4f} mm)")
    f = noise.FREQ
    cases = [(5.0, 0.3e-3, 2.3e-3, 0.005), (20.0, 0.17e-3, 1.3e-3, 0.002), (8.0, 2e-3, 20e-3, 0.005), (3.0, 5e-3, 40e-3, 0.02)]
    py = [noise.le_reduction_db(f, *cs).tolist() for cs in cases]
    js = node(JS_HEAD + f"""
const cs = {json.dumps(cases)};
const rot = model.build('product_v2_thin', O), st = D.stations(lab, lab.variants.product_v2_thin.design, rot);
const i = lab.rotor.r_over_R.findIndex(r => r >= 0.15 && r <= 0.35), F = lab.features.tubercles['A2L7.5'];
console.log(JSON.stringify({{ red: cs.map(c => Array.from(N.leReduction(c[0], c[1], c[2], c[3], lab.noise.opts.le_red_max))),
  leH: st[i].leH, c: rot.cr[i] * rot.R * st[i].cf, A_c: F.A_c }}));
""")
    err = max(abs(a - b) for p, j in zip(py, js["red"]) for a, b in zip(p, j))
    mx = max(max(p) for p in py)
    check(err < 1e-3 and mx <= noise.LE_RED_MAX + 1e-12 and mx >= noise.LE_RED_MAX - 1e-9,
          f"5 LE: tubercle reduction Python = JS (max diff {err:.2e} dB), capped at {mx:.2f} dB")
    check(abs(js["leH"] - 0.5 * js["A_c"] * js["c"]) < 1e-12 and abs(js["leH"] - st[i].le_h) < 1e-9,
          f"5 LE: JS leH = 0.5 A_c c = Python le_h ({js['leH'] * 1000:.4f} / {st[i].le_h * 1000:.4f} mm)")


def main():
    pv.init("amiet")
    for t in (test_separation, test_speed_exponent, test_same_te, test_cad_end, test_le):
        try:
            t()
        except Exception as e:  # a crash is a failure, not a skip
            check(False, f"{t.__name__} raised {type(e).__name__}: {e}")
    print("OK" if not FAILS else f"FAIL ({len(FAILS)})")
    sys.exit(1 if FAILS else 0)


if __name__ == "__main__":
    main()
