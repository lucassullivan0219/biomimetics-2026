"""Export the data the rotor-lab page needs (site/rotor-lab/data/lab.json).

The page runs BEMT in the browser (site/rotor-lab/js/bemt.js), so this script exports:
- geometry: the 40 stations of validate_da4002.make_rotor (UIUC DA4002 5x3.75), radius, blades, hub;
- polar tables (Cl, Cd on alpha x log10 Re, raw, without the drag offset) for n_crit 3 and 9:
  base SDA1075, the three tubercle settings (tubercles.TuberclePolar on the base table),
  and the thickened-TE polars the serration variants use;
- riblet drag-change tables (riblets.RibletSection, CAD band, "fixed" mode, DR 8 %) per station and spacing,
  on a coarse grid;
- one station spec per design variant: [table, k_l, k_d, riblet table], so that
      cl = k_l * Cl_table,  cd = k_d * (Cd_table + dCd) + dCd_riblet
  reproduces noise_study.build / riblet_compare.build (serration factors use the "measured" mapping);
- tubercle polars on the thickened-TE serration polars ("tubthick/..."), so tubercles and serrations can share a
  station (same-radius fusion: effects multiply, no interaction data; AI possible);
- riblet tables for every station (any riblet span), and on a serrated station the riblet dCd is scaled by the
  share of the CAD band x/c 0.40-0.85 left in front of the tooth root (AI possible);
- the inputs of the browser noise model (site/rotor-lab/js/noise.js, a port of sim/noise.py): NeuralFoil TE
  boundary-layer tables, TE geometry of every airfoil, baseline thrust/torque distribution for the serration factors;
- design objects: every page variant as {tub, ser, rib} with r ranges (presets), plus custom fused designs;
  designs may also carry B (blades, 2/3/4; default 2), dB (pitch offset added to every station's twist, deg;
  default 0) and spinner ("flat" | "kingfisher"; shape only, not in BEMT or noise);
- product presets "product_v2" (3 blades, +2 deg, tubercles A2L7.5 r/R 0.15-0.35, STE1 0.4 mm TE r/R 0.35-0.95,
  riblets 300 um r/R 0.45-0.95, kingfisher spinner) and "product_v2_thin" (same, thin TE); see
  sim/product_v2_study.py for the study and its assumptions;
- reference BEMT solutions and reference noise (Amiet and BPM, three observers, 3000/5000/7000 RPM; Python on the
  page's own station specs, with the design's B and dB) for sim/test_lab_bemt.mjs.
Serrated spans end on the last whole tooth (serrations.cad_end, as the CAD cuts them; js/design.js serEnd is the
same rule): V2 0.35-0.95 -> 0.9252. Tubercle stations carry le_h = 0.5 A_c c (half peak-to-peak). Correction card
BIO-20261210-0428.

Run: uv run python sim/export_lab_data.py   (about 5-10 min on 4 cores)
"""
from __future__ import annotations

import json
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

HERE = Path(__file__).parent
sys.path.insert(0, str(HERE))

import bemt  # noqa: E402
import noise  # noqa: E402
import noise_study as ns  # noqa: E402
import riblet_compare as rc  # noqa: E402
import riblets as rb  # noqa: E402
import serrations as srr  # noqa: E402
import tubercles as tub  # noqa: E402
import validate_da4002 as v  # noqa: E402

DEST = HERE.parent / "site" / "rotor-lab" / "data" / "lab.json"
OUT = HERE / "out"
NCRITS = [3.0, 9.0]
DCD = ns.DCD
RPMS = list(range(3000, 8001, 500))
REF_RPMS = [3000.0, 5000.0, 7000.0]
OBS = ns.OBS
TE_MM = ns.TE_CASES  # thin / 0.4mm / 1.0mm / 1.5mm
RIB_S = [100.0, 200.0, 300.0, 400.0]  # um, groove spacing options (riblet_compare: SLA/FDM classes + CAD 300)
RIB_A = np.arange(-15.0, 25.01, 2.5)
RIB_LRE = np.linspace(np.log10(3e3), np.log10(2e5), 8)

# design variants shown on the page: id -> (kind, args)
SER_TE = {"L18": ["thin", "0.4mm", "1.0mm", "1.5mm"], "STE1": ["thin", "0.4mm", "1.0mm"], "STE2": ["thin"]}
VARIANTS: dict[str, tuple] = {"baseline": ("baseline",)}
for s in tub.SETTINGS:
    VARIANTS[f"tub/{s}"] = ("tub", s)
for s, tes in SER_TE.items():
    for te in tes:
        VARIANTS[f"ser/{s}/{te}"] = ("ser", s, te)
for s in RIB_S:
    VARIANTS[f"rib/{s:g}"] = ("rib", s)
for ser in ("L18-0.4mm", "STE1-thin"):
    for rt in ns.R_T:
        VARIANTS[f"combo/{ser}/{rt:g}"] = ("combo", ser, rt)
VARIANTS["combo3"] = ("combo3",)

# product presets (sim/product_v2_study.py V2): design objects with blades B, pitch offset dB and spinner shape
V2_FEAT = {"tub": {"set": "A2L7.5", "r0": 0.15, "r1": 0.35},
           "ser": {"set": "STE1", "r0": 0.35, "r1": srr.cad_end("STE1", 0.35, 0.95), "k0": srr.SETTINGS["STE1"]["r0"],
                   "k1": srr.SETTINGS["STE1"]["r1"]},
           "rib": {"s": 300.0, "r0": 0.45, "r1": 0.95}}
PRODUCTS = {
    "product_v2": {"B": 3, "dB": 2.0, "spinner": "kingfisher", "tub": dict(V2_FEAT["tub"]),
                   "ser": dict(V2_FEAT["ser"], te="0.4mm"), "rib": dict(V2_FEAT["rib"])},
    "product_v2_thin": {"B": 3, "dB": 2.0, "spinner": "kingfisher", "tub": dict(V2_FEAT["tub"]),
                        "ser": dict(V2_FEAT["ser"], te="thin"), "rib": dict(V2_FEAT["rib"])},
}

TUB_R1_FULL = 1.0  # tubercle preset covers every BEMT station (geometry stops at the tip section, 0.99)


def preset_design(vid: str) -> dict:
    """A page variant as a design object: {tub: {set, r0, r1}, ser: {set, te, r0, r1, k0, k1}, rib: {s, r0, r1}}.
    BEMT: a station with r0 <= r/R <= r1 carries that feature; k0..k1 is the span the serration factors are
    computed on (serr_k). Same station specs as spec() (checked in main)."""
    kind, *args = VARIANTS[vid]
    d = {"tub": None, "ser": None, "rib": None}
    c = rb.RIB_CAD
    if kind == "tub":
        d["tub"] = {"set": args[0], "r0": 0.15, "r1": TUB_R1_FULL}
    elif kind == "ser":
        s = srr.SETTINGS[args[0]]
        d["ser"] = {"set": args[0], "te": args[1], "r0": s["r0"], "r1": s["r1"], "k0": s["r0"], "k1": s["r1"]}
    elif kind == "rib":
        d["rib"] = {"s": float(args[0]), "r0": c["r0"], "r1": c["r1"]}
    elif kind in ("combo", "combo3"):
        ser, rt = (args[0], float(args[1])) if kind == "combo" else ("L18-0.4mm", 0.35)
        sn, te = ser.split("-")
        s = srr.SETTINGS[sn]
        r0 = max(rt, s["r0"])
        d["tub"] = {"set": ns.TUB, "r0": 0.0, "r1": rt}
        d["ser"] = {"set": sn, "te": te, "r0": r0, "r1": s["r1"], "k0": r0, "k1": s["r1"]}
        if kind == "combo3":
            d["rib"] = {"s": c["s_um"], "r0": c["r0"], "r1": c["r1"]}
    return d


# custom fused designs for the reference solutions (features overlap at the same radius)
CUSTOM = {
    "fuse_all": {"tub": {"set": "A2L7.5", "r0": 0.15, "r1": 0.99},
                 "ser": {"set": "L18", "te": "0.4mm", "r0": 0.30, "r1": 0.95, "k0": 0.30, "k1": 0.95},
                 "rib": {"s": 300.0, "r0": 0.45, "r1": 0.95}},
    "fuse_ste1": {"tub": {"set": "A4L15", "r0": 0.30, "r1": 0.90},
                  "ser": {"set": "STE1", "te": "1.0mm", "r0": 0.70, "r1": 0.95, "k0": 0.775, "k1": 0.95},
                  "rib": {"s": 200.0, "r0": 0.20, "r1": 0.95}},
    "ste2_tub": {"tub": {"set": "A4L7.5", "r0": 0.40, "r1": 0.70},
                 "ser": {"set": "STE2", "te": "thin", "r0": 0.45, "r1": 0.95, "k0": 0.425, "k1": 0.95},
                 "rib": None},
    "rib_full": {"tub": None, "ser": None, "rib": {"s": 100.0, "r0": 0.15, "r1": 0.99}},
    # more blades, pitch offsets, STE1 with the 0.4 mm printed TE
    "b4_v2": {"B": 4, "dB": 2.0, "spinner": "kingfisher", "tub": dict(V2_FEAT["tub"]),
              "ser": dict(V2_FEAT["ser"], te="0.4mm"), "rib": dict(V2_FEAT["rib"])},
    "b3_ste1_04": {"B": 3, "dB": 0.0, "spinner": "flat", "tub": None,
                   "ser": {"set": "STE1", "te": "0.4mm", "r0": 0.775, "r1": 0.95, "k0": 0.775, "k1": 0.95}, "rib": None},
    "b4_mix_m1": {"B": 4, "dB": -1.0, "spinner": "flat", "tub": {"set": "A4L15", "r0": 0.30, "r1": 0.70},
                  "ser": {"set": "STE1", "te": "0.4mm", "r0": 0.60, "r1": 0.95, "k0": 0.775, "k1": 0.95},
                  "rib": {"s": 200.0, "r0": 0.45, "r1": 0.95}},
    "b2_ste1_04_p4": {"B": 2, "dB": 4.0, "spinner": "flat", "tub": None,
                      "ser": {"set": "STE1", "te": "0.4mm", "r0": 0.35, "r1": 0.95, "k0": 0.775, "k1": 0.95}, "rib": None},
}


def r5(a):
    return np.round(np.asarray(a, dtype=float), 5).tolist()


def base_polar(nc: float):
    return bemt.neuralfoil_polar(ns.coords(), OUT / f"polar_sda1075_ncrit{nc:g}.npz", n_crit=nc)


def thick_polar(setting: str, t_mm: float, nc: float):
    return bemt.neuralfoil_polar(ns.thick_coords(setting, t_mm),
                                 OUT / f"polar_sda1075_thickTE{t_mm:g}mm_{setting}_ncrit{nc:g}.npz", n_crit=nc)


def tabulate(fn, A, L) -> dict:
    cl = np.empty((len(A), len(L)))
    cd = np.empty_like(cl)
    for i, a in enumerate(A):
        for j, lr in enumerate(L):
            cl[i, j], cd[i, j] = fn(float(a), float(10 ** lr))
    return {"cl": r5(cl), "cd": r5(cd)}


def thick_needed():
    out = {("L18", 0.4), ("L18", 1.0), ("L18", 1.5), ("STE1", 0.4), ("STE1", 1.0)}  # every thickened TE the page offers
    for kind, *args in VARIANTS.values():
        if kind == "ser" and TE_MM[args[1]] is not None:
            out.add((args[0], TE_MM[args[1]]))
        if kind in ("combo", "combo3"):
            ser = args[0] if kind == "combo" else "L18-0.4mm"
            s, te = ser.split("-")
            if TE_MM[te] is not None:
                out.add((s, TE_MM[te]))
    return sorted(out)


def table_key(name: str, nc: float) -> str:
    return f"{name}@{nc:g}"


def tables() -> tuple[dict, dict]:
    p3 = base_polar(3.0)
    A, L = p3.alpha_deg, p3.log_re
    out = {}
    for nc in NCRITS:
        p = base_polar(nc)
        assert np.allclose(p.alpha_deg, A) and np.allclose(p.log_re, L)
        out[table_key("base", nc)] = {"cl": r5(p.cl), "cd": r5(p.cd)}
        for s in tub.SETTINGS:
            out[table_key(f"tub/{s}", nc)] = tabulate(tub.TuberclePolar(p, s), A, L)
        for s, t in thick_needed():
            q = thick_polar(s, t, nc)
            out[table_key(f"thick/{s}/{t:g}", nc)] = {"cl": r5(q.cl), "cd": r5(q.cd)}
            assert np.allclose(q.alpha_deg, A) and np.allclose(q.log_re, L)
            for ts in tub.SETTINGS:  # tubercles and serrations on the same station (fusion)
                out[table_key(f"tubthick/{ts}/{s}/{t:g}", nc)] = tabulate(tub.TuberclePolar(q, ts), A, L)
    return {"alpha": r5(A), "log_re": r5(L)}, out


def serr_k(setting: str, r0: float, r1: float) -> tuple[float, float]:
    sh, rr0, dT0, dQ0 = ns.SHARES
    s = srr.SETTINGS[setting]
    f_t, f_p = srr.span_shares(rr0, dT0, dQ0, r0, r1)
    return 1 + s["dT"] / f_t, 1 + s["dP"] / f_p


def spec(variant: str, rr: np.ndarray) -> list:
    """Per station: [table name (no n_crit), k_l, k_d, riblet key or None]."""
    kind, *args = VARIANTS[variant]
    st = [["base", 1.0, 1.0, None] for _ in rr]

    def serrate(setting, te, r0, r1):
        kl, kd = serr_k(setting, r0, r1)
        t = TE_MM[te]
        name = "base" if t is None else f"thick/{setting}/{t:g}"
        r_end = srr.cad_end(setting, r0, r1)
        for i, r in enumerate(rr):
            if r0 <= r <= r_end:
                st[i] = [name, kl, kd, None]

    def ribs(s_um):
        c = rb.RIB_CAD
        for i, r in enumerate(rr):
            if c["r0"] <= r <= c["r1"]:
                st[i][3] = f"{s_um:g}/{i}"

    def combo(ser, rt):
        s, te = ser.split("-")
        for i, r in enumerate(rr):
            if r <= rt:
                st[i] = [f"tub/{ns.TUB}", 1.0, 1.0, None]
        serrate(s, te, max(rt, srr.SETTINGS[s]["r0"]), srr.SETTINGS[s]["r1"])

    if kind == "tub":
        st = [[f"tub/{args[0]}", 1.0, 1.0, None] for _ in rr]
    elif kind == "ser":
        s = srr.SETTINGS[args[0]]
        serrate(args[0], args[1], s["r0"], s["r1"])
    elif kind == "rib":
        ribs(args[0])
    elif kind == "combo":
        combo(args[0], args[1])
    elif kind == "combo3":
        combo("L18-0.4mm", 0.35)
        ribs(rb.RIB_CAD["s_um"])
    return st


def rib_scale(ser: dict | None) -> float:
    """Share of the CAD riblet band (x/c 0.40-0.85) in front of the tooth root on a serrated station (AI possible)."""
    if not ser:
        return 1.0
    c = rb.RIB_CAD
    x1 = min(c["x1"], 1 - srr.SETTINGS[ser["set"]]["A_c"])
    return max(0.0, (x1 - c["x0"]) / (c["x1"] - c["x0"]))


def ser_in(S: dict | None, r: float) -> bool:
    """r/R on the serrated span: r0 <= r <= last whole tooth (serrations.cad_end; js/design.js inS)."""
    return bool(S) and S["r0"] <= r <= srr.cad_end(S["set"], S["r0"], S["r1"])


def design_spec(d: dict, rr: np.ndarray) -> list:
    """Per station: [table (no n_crit), k_l, k_d, riblet key or None, riblet scale]. js/design.js stationSpec is
    the same rule. Fusion: tubercle polar on the (thickened) serration airfoil, times the serration factors, plus
    the riblet dCd: the effects are assumed independent (no data on the combination; AI possible)."""
    T, S_, Rb = d.get("tub"), d.get("ser"), d.get("rib")
    kl = kd = 1.0
    if S_:
        kl, kd = serr_k(S_["set"], S_["k0"], S_["k1"])
    out = []
    for i, r in enumerate(rr):
        has_t = bool(T) and T["r0"] <= r <= T["r1"]
        has_s = ser_in(S_, r)
        t_mm = TE_MM[S_["te"]] if has_s else None
        if has_s and t_mm is not None:
            name = f"tubthick/{T['set']}/{S_['set']}/{t_mm:g}" if has_t else f"thick/{S_['set']}/{t_mm:g}"
        else:
            name = f"tub/{T['set']}" if has_t else "base"
        row = [name, kl if has_s else 1.0, kd if has_s else 1.0, None, 1.0]
        if Rb and Rb["r0"] <= r <= Rb["r1"]:
            row[3] = f"{Rb['s']:g}/{i}"
            row[4] = round(rib_scale(S_ if has_s else None), 6)
        out.append(row)
    return out


def design_stations(d: dict, rot) -> list:
    """Acoustic stations (noise.Station) of a design, as noise_study.build makes them (tubercles and riblets do not
    change the TE: they act through the BEMT loading only)."""
    t0, psi0 = noise.te_geometry(ns.coords())
    R = rot.radius
    S_, T = d.get("ser"), d.get("tub")
    out = []
    for r, cr in zip(rot.r_over_R, rot.c_over_R):
        c = cr * R
        if ser_in(S_, r):
            s = srr.SETTINGS[S_["set"]]
            t_mm = TE_MM[S_["te"]]
            if t_mm is not None:
                _, pp = noise.te_geometry(ns.thick_coords(S_["set"], t_mm))
                h = t_mm / 1000
            else:
                pp, h = psi0, t0 * c
            out.append(noise.Station(h_te=h, psi=pp, serr_h=s["A_c"] * c / 2,
                                     serr_lam=s["lam_c"] * srr.C_REF_MM / 1000 * (R / v.R),
                                     chord_factor=1 - s["A_c"] / 2))
        else:
            out.append(noise.Station(h_te=t0 * c, psi=psi0))
        if T and T["r0"] <= r <= T["r1"]:  # LE amplitude: half peak-to-peak (js/design.js stations leH)
            ts, cf = tub.SETTINGS[T["set"]], out[-1].chord_factor
            out[-1].le_h, out[-1].le_lam = 0.5 * ts["A_c"] * c * cf, ts["lam_c"] * c * cf
    return out


def riblet_tables(rot) -> dict:
    sec = rc.section()
    c = rb.RIB_CAD
    out = {}
    for s_um in RIB_S:
        for i, (r, cr) in enumerate(zip(rot.r_over_R, rot.c_over_R)):  # every station: any riblet span
            s_c = s_um * 1e-6 / (cr * v.R)
            g = np.empty((len(RIB_A), len(RIB_LRE)))
            for a_i, a in enumerate(RIB_A):
                for l_i, lr in enumerate(RIB_LRE):
                    g[a_i, l_i] = sec.evaluate(float(a), float(10 ** lr), "fixed", rb.DR_MAX["high"], s_c,
                                               c["x0"], c["x1"], c["sides"])["dcd"]
            out[f"{s_um:g}/{i}"] = np.round(g, 7).tolist()
    return out


class SpecPolar:
    """The page's formula in Python, on the exported tables (used for the reference solutions)."""

    def __init__(self, tab: bemt.Polar, kl: float, kd: float, dcd: float, rib, rsc: float = 1.0):
        self.tab, self.kl, self.kd, self.dcd, self.rib, self.rsc = tab, kl, kd, dcd, rib, rsc

    def __call__(self, a, re):
        cl, cd = self.tab(a, re)
        cd = self.kd * (cd + self.dcd)
        if self.rib is not None:
            ai = float(np.clip(a, RIB_A[0], RIB_A[-1]))
            li = float(np.clip(np.log10(max(re, 1.0)), RIB_LRE[0], RIB_LRE[-1]))
            cd = max(cd + self.rsc * float(self.rib((ai, li))), 1e-4)
        return self.kl * cl, cd


_KEEP: list = []


def spec_rotor(sp: list, grid: dict, tabs: dict, ribt: dict, nc: float, dcd: float, snel: bool,
               B: int = 2, dB: float = 0.0):
    from scipy.interpolate import RegularGridInterpolator
    A, L = np.array(grid["alpha"]), np.array(grid["log_re"])
    cache = {}
    pols = []
    for name, kl, kd, rk, *rest in sp:
        key = table_key(name, nc)
        if key not in cache:
            t = tabs[key]
            cache[key] = bemt.Polar(A, L, np.array(t["cl"]), np.array(t["cd"]), np.ones((len(A), len(L))))
        rib = RegularGridInterpolator((RIB_A, RIB_LRE), np.array(ribt[rk])) if rk else None
        pols.append(SpecPolar(cache[key], kl, kd, dcd, rib, rest[0] if rest else 1.0))
    rot = v.make_rotor(pols[0])
    rot.polar = pols
    _KEEP.append(pols)  # bemt caches alpha0 / alpha_clmax by id(polar): a freed polar's id can be reused (stale cache)
    rot.snel = snel
    rot.n_blades = int(B)
    rot.beta_deg = rot.beta_deg + float(dB)
    return rot


def bd(d: dict) -> tuple[int, float]:
    """Blades and pitch offset of a design object (defaults 2 and 0)."""
    return int(d.get("B") or 2), float(d.get("dB") or 0.0)


REF_CASES = {"current@3": (3.0, DCD, True), "uncorrected@3": (3.0, 0.0, False), "current@9": (9.0, DCD, True)}
REF_DATA: dict = {}


def init_ref(specs, grid, tabs, ribt):
    REF_DATA.update(specs=specs, grid=grid, tabs=tabs, ribt=ribt)


def ref_job(vid: str) -> dict:
    d = REF_DATA
    out = {}
    B, dB = bd(d["designs"][vid])
    for cname, (nc, dcd, snel) in REF_CASES.items():
        rot = spec_rotor(d["specs"][vid], d["grid"], d["tabs"], d["ribt"], nc, dcd, snel, B, dB)
        for rpm in REF_RPMS:
            s = bemt.solve(rot, 0.0, rpm)
            row = {"T": s["T"], "P": s["P"]}
            if rpm == 5000.0 and cname == "current@3":
                row["dT_dr"] = r5([e["dT_dr"] for e in s["elements"]])
            out[f"{vid}|{cname}|{rpm:g}"] = row
    return out


# ---------------- noise table (parallel) ----------------
NOPT: dict = {}


def init_noise():
    rc.init("amiet")
    NOPT["amiet"] = noise.NoiseOptions(**ns.base_kw("amiet"))
    NOPT["bpm"] = noise.NoiseOptions(**ns.base_kw("bpm_nf"))  # second track: BPM TBL-TE on NeuralFoil BL


def build_variant(vid: str):
    """The Python rotor and acoustic stations for one variant, built the way the comparison scripts do."""
    kind, *args = VARIANTS[vid]
    if kind == "baseline":
        return ns.build("baseline", "current")
    if kind == "tub":
        rot, st = ns.build("baseline", "current")
        p = tub.TuberclePolar(ns.base_polar(), args[0])
        rot.polar = [bemt.DragOffset(p, DCD)] * len(rot.r_over_R)
        return rot, st
    if kind == "ser":
        return ns.build(f"{args[0]}/{args[1]}", "current")
    if kind == "rib":
        return rc.build(("fixed", rb.DR_MAX["high"], float(args[0]), "baseline"), "current")
    if kind == "combo":
        return ns.build(f"combo/{args[0]}/{args[1]:g}", "current")
    if kind == "combo3":
        return rc.build(("fixed", rb.DR_MAX["high"], rb.RIB_CAD["s_um"], "combo/L18-0.4mm/0.35"), "current")
    raise ValueError(vid)


def noise_ref_job(did: str) -> dict:
    """Reference noise for one design: BEMT on the page's own station spec (current model, n_crit 3),
    acoustic stations from design_stations; Amiet and BPM, three observers, REF_RPMS."""
    d = REF_DATA
    rot = spec_rotor(d["specs"][did], d["grid"], d["tabs"], d["ribt"], 3.0, DCD, True, *bd(d["designs"][did]))
    st = design_stations(d["designs"][did], rot)
    out = {}
    for rpm in REF_RPMS:
        sol = ns.solve(rot, float(rpm))
        for m in ("amiet", "bpm"):
            for k, b in OBS.items():
                nz = noise.rotor_noise(sol, rot, st, noise.observer(1.0, b), NOPT[m], ns.a0fn)
                out[f"{did}|{m}|{k}|{rpm:g}"] = {"dba": round(nz["oaspl_a"], 3), "spl": np.round(nz["total"], 2).tolist(),
                                                  "T": sol["T"], "P": sol["P"]}
    return out


def init_both(specs, grid, tabs, ribt, designs):
    init_ref(specs, grid, tabs, ribt)
    REF_DATA["designs"] = designs
    init_noise()


def noise_inputs() -> dict:
    """Tables the browser noise model needs (same caches as noise_study.base_kw)."""
    blf = np.load(OUT / "bl_sda1075_ncrit3.npz")
    tef = dict(np.load(OUT / "te_bl_sda1075_ncrit3.npz"))
    alpha = np.arange(-6.0, 25.01, 1.0)
    lre = np.log10(np.geomspace(3e3, 2e5, 12))
    t0, psi0 = noise.te_geometry(ns.coords())
    geo = {"base": [t0, psi0]}
    for s_, t in thick_needed():
        geo[f"{s_}/{t:g}"] = list(noise.te_geometry(ns.thick_coords(s_, t)))
    _, rr0, dT0, dQ0 = ns.SHARES
    return {
        "alpha": r5(alpha), "log_re": r5(lre),
        "bl": {"ds_s": np.round(blf["ds_s"], 7).tolist(), "ds_p": np.round(blf["ds_p"], 7).tolist()},
        "te": {k: np.round(v, 7).tolist() for k, v in tef.items()},
        "te_geom": {k: [round(float(x), 7) for x in vv] for k, vv in geo.items()},
        "shares": {"r_over_R": r5(rr0), "dT_dr": np.round(dT0, 7).tolist(), "dQ_dr": np.round(dQ0, 8).tolist()},
        "opts": {"uc_frac": 0.7, "b_c": 2.1, "n_az": 24, "harmonics": 10, "n_sub": 5, "xtr_laminar": noise.XTR_LAMINAR,
                 "beta_max": noise.BETA_MAX, "c0": noise.C0, "nu": noise.NU, "rho": noise.RHO, "stall": noise.STALL,
                 "h_cap": noise.H_CAP, "le_red_max": noise.LE_RED_MAX, "blunt_scenarios": list(noise.BLUNT_SCENARIOS),
                 "ser_c_ref": srr.SER_C_REF},
    }


def main() -> None:
    quick = "--quick" in sys.argv
    t0 = time.time()
    ns.init_worker("amiet")
    rot = v.make_rotor(base_polar(3.0))
    rr = rot.r_over_R
    grid, tabs = tables()
    print(f"tables {len(tabs)} in {time.time() - t0:.0f} s", flush=True)
    ribt = riblet_tables(rot)
    print(f"riblet tables {len(ribt)} in {time.time() - t0:.0f} s", flush=True)
    specs = {vid: spec(vid, rr) for vid in VARIANTS}
    designs = {vid: preset_design(vid) for vid in VARIANTS}
    for vid in VARIANTS:  # the design objects must give the exported station specs exactly
        ds = design_spec(designs[vid], rr)
        old = specs[vid]
        assert all(a[0] == b[0] and a[3] == b[3] and abs(a[1] - b[1]) < 1e-12 and abs(a[2] - b[2]) < 1e-12
                   for a, b in zip(ds, old)), vid
        specs[vid] = ds
    for k, dd in CUSTOM.items():
        designs[f"custom:{k}"] = dd
        specs[f"custom:{k}"] = design_spec(dd, rr)
    for k, dd in PRODUCTS.items():
        designs[k] = dd
        specs[k] = design_spec(dd, rr)

    # the exported spec must reproduce the comparison scripts' rotors (current model, n_crit 3)
    check = {}
    init_noise()
    for vid in VARIANTS:
        rot_py, _ = build_variant(vid)
        a = bemt.solve(rot_py, 0.0, 5000.0)
        b = bemt.solve(spec_rotor(specs[vid], grid, tabs, ribt, 3.0, DCD, True), 0.0, 5000.0)
        check[vid] = {"T_py": a["T"], "T_spec": b["T"], "P_py": a["P"], "P_spec": b["P"]}
        print(f"  {vid:24s} T {a['T']:.4f} / {b['T']:.4f}  P {a['P']:.3f} / {b['P']:.3f}", flush=True)
    import product_v2_study as pv  # the study's own builder (direct polars) vs the page's tables
    pv.SEC = rc.section()
    for pid, dd in PRODUCTS.items():
        rot_py, _ = pv.build(dict(dd, thick=None), "current")
        a = bemt.solve(rot_py, 0.0, 5000.0)
        b = bemt.solve(spec_rotor(specs[pid], grid, tabs, ribt, 3.0, DCD, True, *bd(dd)), 0.0, 5000.0)
        check[pid] = {"T_py": a["T"], "T_spec": b["T"], "P_py": a["P"], "P_spec": b["P"]}
        print(f"  {pid:24s} T {a['T']:.4f} / {b['T']:.4f}  P {a['P']:.3f} / {b['P']:.3f}", flush=True)
    worst = max(max(abs(c["T_spec"] / c["T_py"] - 1), abs(c["P_spec"] / c["P_py"] - 1)) for c in check.values())
    print(f"spec vs comparison-script rotors: worst {worst * 100:.2f} %", flush=True)

    workers = max(1, (os.cpu_count() or 2) - 1)
    ids = list(specs)
    refs, nrefs = {}, {}
    with ProcessPoolExecutor(max_workers=workers, initializer=init_both,
                             initargs=(specs, grid, tabs, ribt, designs)) as ex:
        for part in ex.map(ref_job, ids):
            refs.update(part)
        print(f"reference solutions {len(refs)} in {time.time() - t0:.0f} s", flush=True)
        for part in ex.map(noise_ref_job, ids):
            nrefs.update(part)
            k = next(iter(part))
            print(f"  noise {k.split('|')[0]:28s} [{time.time() - t0:.0f} s]", flush=True)
    print(f"noise references {len(nrefs)} in {time.time() - t0:.0f} s", flush=True)

    g = v.load_table(v.DATA / "da4002_5x3.75_geom.txt")
    data = {
        "generated": time.strftime("%Y-%m-%d"),
        "source": "sim/export_lab_data.py; models: sim/bemt.py, sim/noise.py (Amiet main, BPM)",
        "rotor": {"radius": v.R, "blades": v.B, "hub_r_over_R": 0.10, "rho": bemt.RHO, "nu": bemt.NU,
                  "r_over_R": r5(rr), "c_over_R": r5(rot.c_over_R), "beta_deg": r5(rot.beta_deg),
                  "geom_measured": {"r_over_R": r5(g[:, 0]), "c_over_R": r5(g[:, 1]), "beta_deg": r5(g[:, 2])},
                  "airfoil": r5(ns.coords())},
        "defaults": {"dcd": DCD, "snel": True, "snel_cap": 1.0, "n_crit": 3, "rpm": 5000, "target_rpm": ns.RPM0},
        "grid": grid,
        "tables": tabs,
        "riblet": {"alpha": r5(RIB_A), "log_re": r5(RIB_LRE), "tables": ribt, "cad": rb.RIB_CAD},
        "variants": {**{vid: {"kind": VARIANTS[vid][0], "args": list(VARIANTS[vid][1:]), "stations": specs[vid],
                              "design": designs[vid]} for vid in VARIANTS},
                     **{pid: {"kind": "product", "args": [], "stations": specs[pid], "design": designs[pid]}
                        for pid in PRODUCTS}},
        "custom_ref": {k: {"design": designs[k], "stations": specs[k]} for k in designs if k.startswith("custom:")},
        "features": {"tubercles": {k: {kk: s[kk] for kk in ("A_c", "lam_c")} for k, s in tub.SETTINGS.items()},
                     "tubercle_combo": ns.TUB,
                     "serrations": {k: {kk: s[kk] for kk in ("A_c", "lam_c", "r0", "r1")} for k, s in srr.SETTINGS.items()},
                     "te_mm": TE_MM, "c_ref_mm": srr.C_REF_MM,
                     "serration_dTdP": {k: [s_["dT"], s_["dP"]] for k, s_ in srr.SETTINGS.items()},
                     "tubercle_settings": list(tub.SETTINGS), "riblet_s": RIB_S,
                     "ser_te": SER_TE, "blades": [2, 3, 4], "dB_range": [-2.0, 4.0],
                     "spinners": ["flat", "kingfisher"], "products": list(PRODUCTS)},
        "noise": {"freq": noise.FREQ.tolist(), "a_weight": np.round(noise.a_weight(noise.FREQ), 4).tolist(),
                  "observers": OBS, "distance_m": 1.0, **noise_inputs()},
        "check": check,
        "ref": refs,
        "noise_ref": nrefs,
    }
    DEST.parent.mkdir(parents=True, exist_ok=True)
    DEST.write_text(json.dumps(data, separators=(",", ":"), allow_nan=False), encoding="utf-8")
    print(f"wrote {DEST} ({DEST.stat().st_size / 1e6:.2f} MB) in {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
