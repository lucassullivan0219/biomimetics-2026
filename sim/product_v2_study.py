"""Product idea "V2": more blades and more pitch so that the rotor turns slower at equal thrust (plan of 2026-12-09).

Question: the 2-blade DA4002 5x3.75 never reached "same thrust, -2 dB(A) at 1 m 45 deg below" with the Amiet TE
model (best: STE1 thin, -1.36 dB; noise_study_amiet.json). Does a 3- or 4-blade rotor with +2 deg pitch and the
group's features get there? Physics hope: more blades -> lower RPM at equal thrust -> lower tip speed; TE noise
scales roughly with U^5, which can outweigh the 1.5x (2x) longer total trailing edge.

V2 definition (kept fixed, never tuned to the target):
  3 blades, twist + 2 deg at every station (pitch offset dB), leading-edge tubercles A2L7.5 on r/R 0.15-0.35,
  owl STE1 serrations on r/R 0.35-0.95, suction-side riblets s 300 um on r/R 0.45-0.95, kingfisher spinner
  (shape only, NOT in BEMT or noise). TE "thin" = production thin TE; "0.4mm" = SLA print, TE thickened to 0.4 mm
  (serrations.thickened_coords, STE1 profile) on the serrated span.

Variants (B = blades, pN = pitch offset N deg):
  2B: base_thin, base_0.4mm, STE1_thin, STE1_0.4mm, L18_0.4mm, combo3_0.4mm
  3B: p0_base_thin, p0_STE1_thin, p0_STE1_0.4mm, p2_base_thin, p2_base_0.4mm, p2_STE1_thin, p2_STE1_0.4mm,
      p2_v2_thin, p2_v2_0.4mm
  4B: p2_base_0.4mm, p2_v2_thin, p2_v2_0.4mm
  "base_0.4mm" = no teeth, TE thickened to 0.4 mm with the STE1 profile on r/R 0.35-0.95 (the V2 thickened span),
  i.e. the same printed airfoil as V2_0.4mm without any bionic feature. "STE1_*" = STE1 on its literature span
  r/R 0.775-0.95 (noise_study variant STE1/<te>). "combo3_0.4mm" = riblet_compare combo3 (tubercles to 0.35,
  L18 0.4 mm from 0.35, CAD riblets). Sensitivity "kspan": V2 with the serration factors spread over 0.35-0.95.

For each variant and both BEMT models ("current" = n_crit 3 + dCd 0.0325 + Snel; "uncorrected" = n_crit 3):
  thrust at 5000 RPM, RPM trimmed to T_target = 2B base (thin TE) hover thrust at 5000 RPM (same model), then T, Q,
  P, FM, tip Mach, noise (noise.py Amiet TE + Rozenberg + NeuralFoil BL = main model, noise_study base_kw("amiet"))
  at 1 m: in the plane, 45 deg below (main), on the axis; 1/3-octave spectrum and Gutin tone harmonics.
  dB(A) change vs (a) 2B_base_thin and (b) the 2B base with the same TE thickness.
If V2 misses -2 dB in either comparison, a scan over pitch offset {0, 2, 4} deg and B {3, 4} with the V2 features
is added (the V2 definition does not change).

Assumptions (tags as on the cards):
- The serration factors (k_L, k_D, "measured" mapping) and the tubercle polar mapping are the 2-blade 2D mappings
  reused unchanged on 3 and 4 blades; the thrust/torque shares behind k_L, k_D come from the 2-blade baseline.
  (AI possible: solidity changes the inflow, not the section mapping, but no B-dependent data exist.)
- V2's STE1 span 0.35-0.95 is longer than the literature span 0.775-0.95: the per-station factors are those of the
  literature span (same teeth -> same section effect), as js/design.js decode does for custom designs. This puts
  more thrust loss on the rotor than the source measured. "kspan" rows spread the source's whole-rotor change over
  0.35-0.95 instead. (AI possible)
- Tubercles, serrations and riblets on one station: effects multiply/add (no combination data; AI possible).
  Riblet dCd on serrated stations scaled by the share of the CAD band in front of the tooth root (as
  export_lab_data.design_spec; AI possible).
- Prandtl tip and hub loss with the actual B; same blade geometry (chord, twist + dB) on every blade; no blade-blade
  interaction beyond momentum theory; same hub cut-out.
- Noise: incoherent sum over B blades (noise.rotor_noise), Gutin harmonics at m*B*rpm/60; Amiet TE BL tables are
  those of the base SDA1075 (the thickened TE changes the bluntness term only), as in noise_study.
- Spinner (kingfisher) not modelled: shape concept only (AI possible: hub flow is outside BEMT).
- Pitch offset dB is added to every station's twist (rigid rotation of each section).

Run:  uv run python sim/product_v2_study.py      (~3-6 min on 8 processes)
Writes sim/out/product_v2.json and sim/out/product_v2.png; caches the STE1 0.4 mm polars (n_crit 3 and 9).
"""
from __future__ import annotations

import json
import os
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
import noise_study as ns
import riblet_compare as rc
import riblets as rb
import serrations as srr
import tubercles as tub
import validate_da4002 as v

HERE = Path(__file__).parent
OUT = HERE / "out"
RPM0 = ns.RPM0
MODELS = ns.MODELS
OBS = ns.OBS
MAIN = ns.MAIN_OBS
TARGET_DB = -2.0
V2_FEAT = {"tub": {"set": "A2L7.5", "r0": 0.15, "r1": 0.35},
           "ser": {"set": "STE1", "r0": 0.35, "r1": 0.95, "k0": srr.SETTINGS["STE1"]["r0"], "k1": srr.SETTINGS["STE1"]["r1"]},
           "rib": {"s": 300.0, "r0": 0.45, "r1": 0.95}}
THICK_SPAN = (0.35, 0.95)  # TE thickened without teeth for "base_0.4mm" (the V2 serrated span)
TE = {"thin": None, "0.4mm": 0.4}


def design(B: int, dB: float, feat: str, te: str) -> dict:
    """Design object {B, dB, spinner, tub, ser, rib, thick} (same keys as site/rotor-lab/js/design.js plus 'thick')."""
    d = {"B": B, "dB": dB, "spinner": "flat", "tub": None, "ser": None, "rib": None, "thick": None, "te": te}
    if feat == "base":
        if TE[te] is not None:
            d["thick"] = {"set": "STE1", "t_mm": TE[te], "r0": THICK_SPAN[0], "r1": THICK_SPAN[1]}
    elif feat in ("STE1", "L18"):
        s = srr.SETTINGS[feat]
        d["ser"] = {"set": feat, "te": te, "r0": s["r0"], "r1": s["r1"], "k0": s["r0"], "k1": s["r1"]}
    elif feat in ("v2", "v2kspan"):
        d["tub"] = dict(V2_FEAT["tub"])
        d["ser"] = dict(V2_FEAT["ser"], te=te)
        if feat == "v2kspan":
            d["ser"]["k0"], d["ser"]["k1"] = d["ser"]["r0"], d["ser"]["r1"]
        d["rib"] = dict(V2_FEAT["rib"])
        d["spinner"] = "kingfisher"
    elif feat == "combo3":
        s = srr.SETTINGS["L18"]
        d["tub"] = {"set": ns.TUB, "r0": 0.0, "r1": 0.35}
        d["ser"] = {"set": "L18", "te": te, "r0": 0.35, "r1": s["r1"], "k0": 0.35, "k1": s["r1"]}
        d["rib"] = {"s": rb.RIB_CAD["s_um"], "r0": rb.RIB_CAD["r0"], "r1": rb.RIB_CAD["r1"]}
    else:
        raise ValueError(feat)
    return d


VARIANTS = {
    "2B_base_thin": (2, 0, "base", "thin"), "2B_base_0.4mm": (2, 0, "base", "0.4mm"),
    "2B_STE1_thin": (2, 0, "STE1", "thin"), "2B_STE1_0.4mm": (2, 0, "STE1", "0.4mm"),
    "2B_L18_0.4mm": (2, 0, "L18", "0.4mm"), "2B_combo3_0.4mm": (2, 0, "combo3", "0.4mm"),
    "3B_p0_base_thin": (3, 0, "base", "thin"), "3B_p0_STE1_thin": (3, 0, "STE1", "thin"),
    "3B_p0_STE1_0.4mm": (3, 0, "STE1", "0.4mm"), "3B_p2_base_thin": (3, 2, "base", "thin"),
    "3B_p2_base_0.4mm": (3, 2, "base", "0.4mm"), "3B_p2_STE1_thin": (3, 2, "STE1", "thin"),
    "3B_p2_STE1_0.4mm": (3, 2, "STE1", "0.4mm"), "3B_p2_v2_thin": (3, 2, "v2", "thin"),
    "3B_p2_v2_0.4mm": (3, 2, "v2", "0.4mm"),
    "4B_p2_base_0.4mm": (4, 2, "base", "0.4mm"), "4B_p2_v2_thin": (4, 2, "v2", "thin"),
    "4B_p2_v2_0.4mm": (4, 2, "v2", "0.4mm"),
    # sensitivity: serration factors spread over the V2 span
    "3B_p2_v2kspan_thin": (3, 2, "v2kspan", "thin"), "3B_p2_v2kspan_0.4mm": (3, 2, "v2kspan", "0.4mm"),
}
V2 = {"thin": "3B_p2_v2_thin", "0.4mm": "3B_p2_v2_0.4mm"}
BASE = {"thin": "2B_base_thin", "0.4mm": "2B_base_0.4mm"}


def scan_variants() -> dict:
    out = {}
    for B in (3, 4):
        for dB in (0, 2, 4):
            for te in TE:
                out[f"scan_{B}B_p{dB}_v2_{te}"] = (B, dB, "v2", te)
    return out


# ---------------- rotor builder ----------------
SEC = None


class RibScaled:
    """Riblet dCd (riblets.RibletSection, 'fixed' mode, DR 8 %, CAD chord band) times a scale, added to Cd."""

    def __init__(self, base, s_over_c: float, scale: float):
        self.base, self.s_c, self.scale = base, s_over_c, scale

    def __call__(self, a, re):
        cl, cd = self.base(a, re)
        c = rb.RIB_CAD
        d = SEC.evaluate(a, re, "fixed", rb.DR_MAX["high"], self.s_c, c["x0"], c["x1"], c["sides"])["dcd"]
        return cl, max(cd + self.scale * d, 1e-4)


def serr_k(setting: str, k0: float, k1: float) -> tuple[float, float]:
    _, rr0, dT0, dQ0 = ns.SHARES
    s = srr.SETTINGS[setting]
    f_t, f_p = srr.span_shares(rr0, dT0, dQ0, k0, k1)
    return 1 + s["dT"] / f_t, 1 + s["dP"] / f_p


def rib_scale(ser: dict | None) -> float:
    if not ser:
        return 1.0
    c = rb.RIB_CAD
    x1 = min(c["x1"], 1 - srr.SETTINGS[ser["set"]]["A_c"])
    return max(0.0, (x1 - c["x0"]) / (c["x1"] - c["x0"]))


_POL: dict = {}
_KEEP: list = []  # every polar object stays alive: bemt's alpha0 / alpha_clmax caches are keyed by id(polar)


def _thick(setting: str, t_mm: float):
    k = ("thick", setting, t_mm)
    if k not in _POL:
        _POL[k] = ns.thick_polar(setting, t_mm)
    return _POL[k]


def _tub(src_key, src, setting):
    k = ("tub", src_key, setting)
    if k not in _POL:
        _POL[k] = tub.TuberclePolar(src, setting)
    return _POL[k]


def build(d: dict, model: str):
    """Rotor (B blades, twist + dB, one polar per station) and acoustic stations for a design object.
    Station rule = export_lab_data.design_spec / design_stations (lab formula cd = k_d (Cd + dCd) + s dCd_rib),
    plus 'thick' (TE thickened without teeth)."""
    m = MODELS[model]
    wrap = (lambda q: bemt.DragOffset(q, m["dcd"])) if m["dcd"] else (lambda q: q)
    p = ns.base_polar()
    rot = v.make_rotor(wrap(p))
    rot.snel = m["snel"]
    rot.n_blades = int(d["B"])
    rot.beta_deg = rot.beta_deg + float(d["dB"])
    R = rot.radius
    T, S, Rb, Th = d.get("tub"), d.get("ser"), d.get("rib"), d.get("thick")
    kl, kd = serr_k(S["set"], S["k0"], S["k1"]) if S else (1.0, 1.0)
    t0, psi0 = noise.te_geometry(ns.coords())
    pols, st = [], []
    for i, (r, cr) in enumerate(zip(rot.r_over_R, rot.c_over_R)):
        c = cr * R
        has_t = bool(T) and T["r0"] <= r <= T["r1"]
        has_s = bool(S) and S["r0"] <= r <= S["r1"]
        has_th = bool(Th) and Th["r0"] <= r <= Th["r1"] and not has_s
        t_mm = TE[S["te"]] if has_s else (Th["t_mm"] if has_th else None)
        if t_mm is not None:
            sset = S["set"] if has_s else Th["set"]
            key, q = (sset, t_mm), _thick(sset, t_mm)
        else:
            key, q = "base", p
        if has_t:
            q = _tub(key, q, T["set"])
        q = wrap(q)
        if has_s:
            q = srr.ScaledPolar(q, kl, kd)
        if Rb and Rb["r0"] <= r <= Rb["r1"]:
            q = RibScaled(q, Rb["s"] * 1e-6 / c, rib_scale(S if has_s else None))
        pols.append(q)
        if has_s:
            s = srr.SETTINGS[S["set"]]
            if t_mm is not None:
                _, pp = noise.te_geometry(ns.thick_coords(S["set"], t_mm))
                h = t_mm / 1000
            else:
                pp, h = psi0, t0 * c
            st.append(noise.Station(h_te=h, psi=pp, serr_h=s["A_c"] * c / 2,
                                    serr_lam=s["lam_c"] * srr.C_REF_MM / 1000 * (R / v.R),
                                    chord_factor=1 - s["A_c"] / 2))
        elif has_th:
            _, pp = noise.te_geometry(ns.thick_coords(Th["set"], t_mm))
            st.append(noise.Station(h_te=t_mm / 1000, psi=pp))
        else:
            st.append(noise.Station(h_te=t0 * c, psi=psi0))
    rot.polar = pols
    _KEEP.append(pols)
    return rot, st


# ---------------- jobs ----------------

def init(te="amiet"):
    global SEC
    ns.init_worker(te)
    SEC = rc.section()


def trim(rot, target):
    lo, hi = 1200.0, 12000.0
    rpm = brentq(lambda n: bemt.solve(rot, 0.0, n)["T"] - target, lo, hi, xtol=0.02)
    return rpm, ns.solve(rot, rpm)


def run(job):
    name, spec, model, target = job
    d = design(*spec)
    rot, st = build(d, model)
    s0 = bemt.solve(rot, 0.0, RPM0)
    rpm, s = trim(rot, target)
    nz = ns.noises(s, rot, st)
    A = np.pi * rot.radius**2
    fm = s["T"] ** 1.5 / (s["P"] * np.sqrt(2 * bemt.RHO * A))
    return {"variant": name, "model": model, "design": d, "spec": list(spec),
            "rpm0": {"T": s0["T"], "P": s0["P"]},
            "trim": {"rpm": rpm, "T": s["T"], "Q": s["Q"], "P": s["P"], "FM": fm,
                     "tip_mach": s["omega"] * rot.radius / noise.C0, "all_converged": s["all_converged"],
                     "alpha": [e["alpha_deg"] for e in s["elements"]],
                     "noise": {k: {"oaspl": z["oaspl"], "oaspl_a": z["oaspl_a"], "oaspl_broadband_a": z["oaspl_broadband_a"],
                                   "oaspl_tonal_a": z["oaspl_tonal_a"], "total": z["total"], "broadband": z["broadband"],
                                   "tonal": z["spl"]["tonal"], "bpf_tones": z["bpf_tones"]} for k, z in nz.items()}},
            "r_over_R": rot.r_over_R.tolist()}


def check(rows: dict, targets: dict) -> list:
    """RC-1 invariants; raises AssertionError on the first violation, returns the list of checks done."""
    done = []
    for k, r in rows.items():
        t = r["trim"]
        tgt = targets[r["model"]]
        assert abs(t["T"] - tgt) / tgt < 0.005, (k, t["T"], tgt)
        assert 0 < t["FM"] < 1, (k, t["FM"])
        for o, z in t["noise"].items():
            assert all(np.isfinite(z["total"])), (k, o, "band SPL not finite")
            assert np.isfinite(z["oaspl_a"]), (k, o)
            bpf1 = z["bpf_tones"][0]["f"]
            assert abs(bpf1 - r["design"]["B"] * t["rpm"] / 60) < 1e-6, (k, bpf1)
    done += ["|T-T_target|/T_target < 0.005", "0 < FM < 1", "all band SPL finite", "|bpf1 - B rpm/60| < 1e-6"]
    # equal thrust: more blades -> lower RPM, same features, pitch and TE
    groups: dict = {}
    for k, r in rows.items():
        B, dB, feat, te = r["spec"]
        groups.setdefault((r["model"], dB, feat, te), {})[B] = (k, r["trim"]["rpm"])
    pairs = 0
    for g, byB in groups.items():
        Bs = sorted(byB)
        for b1, b2 in zip(Bs, Bs[1:]):
            assert byB[b2][1] < byB[b1][1], (g, byB)
            pairs += 1
    done.append(f"rpm(B+1) < rpm(B) at equal thrust, {pairs} matching pairs")
    return done


def summarize(rows: dict) -> dict:
    out = {}
    for k, r in rows.items():
        model, name = k.split("/", 1)
        te = r["design"]["te"]
        b_thin = rows[f"{model}/{BASE['thin']}"]["trim"]
        b_same = rows[f"{model}/{BASE[te]}"]["trim"]
        t = r["trim"]
        out[k] = {"rpm": t["rpm"], "T": t["T"], "Q": t["Q"], "P": t["P"], "FM": t["FM"], "tip_mach": t["tip_mach"],
                  "thrust_pct_rpm0_vs_2B_thin": (r["rpm0"]["T"] / rows[f"{model}/{BASE['thin']}"]["rpm0"]["T"] - 1) * 100,
                  "power_pct_vs_2B_thin": (t["P"] / b_thin["P"] - 1) * 100,
                  "power_pct_vs_same_te": (t["P"] / b_same["P"] - 1) * 100,
                  **{f"dBA_{o}": t["noise"][o]["oaspl_a"] for o in OBS},
                  **{f"d_vs_2B_thin_{o}": t["noise"][o]["oaspl_a"] - b_thin["noise"][o]["oaspl_a"] for o in OBS},
                  **{f"d_vs_same_te_{o}": t["noise"][o]["oaspl_a"] - b_same["noise"][o]["oaspl_a"] for o in OBS}}
    return out


def plot(data, path):
    S = data["summary"]
    fig, ax = plt.subplots(2, 2, figsize=(14, 10))
    names = [k for k in VARIANTS if not k.startswith("2B_base_thin")]
    y = np.arange(len(names))
    for j, (model, off) in enumerate((("current", -0.2), ("uncorrected", 0.2))):
        ax[0, 0].barh(y + off, [S[f"{model}/{n}"][f"d_vs_2B_thin_{MAIN}"] for n in names], 0.4, label=model)
        ax[0, 1].barh(y + off, [S[f"{model}/{n}"][f"d_vs_same_te_{MAIN}"] for n in names], 0.4, label=model)
    for a, t in ((ax[0, 0], "vs 2B base thin TE"), (ax[0, 1], "vs 2B base, same TE thickness")):
        a.axvline(TARGET_DB, color="r", ls="--", label="target -2 dB(A)")
        a.axvline(0, color="k", lw=0.5)
        a.set(yticks=y, yticklabels=names, xlabel="dB(A), equal thrust, 1 m 45 deg below", title=f"Noise change {t}")
        a.legend(fontsize=8)
    f = noise.FREQ
    cur = {k.split("/", 1)[1]: r for k, r in data["rows"].items() if k.startswith("current/")}
    for n in ("2B_base_thin", "2B_base_0.4mm", "3B_p2_v2_thin", "3B_p2_v2_0.4mm", "4B_p2_v2_0.4mm"):
        ax[1, 0].semilogx(f, cur[n]["trim"]["noise"][MAIN]["total"], label=f"{n} ({cur[n]['trim']['rpm']:.0f} RPM)")
    ax[1, 0].set(xlabel="Hz", ylabel="SPL dB (1/3 octave)", title="Spectra at equal thrust, current model, 1 m 45 deg below")
    ax[1, 0].legend(fontsize=8)
    allv = list(VARIANTS)
    yy = np.arange(len(allv))
    ax[1, 1].barh(yy, [S[f"current/{n}"]["rpm"] for n in allv], color="C2")
    for i, n in enumerate(allv):
        ax[1, 1].text(S[f"current/{n}"]["rpm"] + 30, i, f"FM {S[f'current/{n}']['FM']:.2f}", va="center", fontsize=7)
    ax[1, 1].set(yticks=yy, yticklabels=allv, xlabel="RPM at equal thrust (current model)", title="Trimmed RPM and figure of merit")
    for a in ax.flat:
        a.grid(alpha=0.3)
    fig.suptitle(f"Product V2 study: B blades, pitch offset, bionic features; Amiet TE noise [SIM {data['run_date']}]")
    fig.tight_layout()
    fig.savefig(path, dpi=110)


def main():
    init()
    for nc in (3.0, 9.0):  # cache the STE1 0.4 mm polars (n_crit 9 for the rotor lab)
        bemt.neuralfoil_polar(ns.thick_coords("STE1", 0.4), OUT / f"polar_sda1075_thickTE0.4mm_STE1_ncrit{nc:g}.npz", n_crit=nc)
    targets = {}
    for m in MODELS:
        rot, _ = build(design(*VARIANTS["2B_base_thin"]), m)
        targets[m] = bemt.solve(rot, 0.0, RPM0)["T"]
        rot2, _ = ns.build("baseline", m)  # same rotor as noise_study's baseline (one shared polar there, one per
        assert abs(bemt.solve(rot2, 0.0, RPM0)["T"] / targets[m] - 1) < 1e-4  # station here: alpha0 cache bins, ~1e-5)
    workers = min(8, max(1, (os.cpu_count() or 2) - 1))
    jobs = [(n, s, m, targets[m]) for n, s in VARIANTS.items() for m in MODELS]
    with ProcessPoolExecutor(max_workers=workers, initializer=init) as ex:
        rows = {f"{r['model']}/{r['variant']}": r for r in ex.map(run, jobs)}
        summary = summarize(rows)
        verdict = {}
        for model in MODELS:
            verdict[model] = {te: {"variant": V2[te], "d_vs_2B_thin": summary[f"{model}/{V2[te]}"][f"d_vs_2B_thin_{MAIN}"],
                                   "d_vs_same_te": summary[f"{model}/{V2[te]}"][f"d_vs_same_te_{MAIN}"]} for te in TE}
            for te in TE:
                vv = verdict[model][te]
                vv["meets"] = vv["d_vs_2B_thin" if te == "thin" else "d_vs_same_te"] <= TARGET_DB
        missed = not all(verdict[m][te]["meets"] for m in MODELS for te in TE)
        scan = {}
        if missed:
            sj = [(n, s, m, targets[m]) for n, s in scan_variants().items() for m in MODELS]
            scan = {f"{r['model']}/{r['variant']}": r for r in ex.map(run, sj)}
    allrows = rows | scan
    checks = check(allrows, targets)
    ssum = summarize(scan) if scan else {}
    if scan:  # scan rows compared with the main table's bases
        for k, r in scan.items():
            model = k.split("/", 1)[0]
            te = r["design"]["te"]
            for o in OBS:
                ssum[k][f"d_vs_2B_thin_{o}"] = r["trim"]["noise"][o]["oaspl_a"] - rows[f"{model}/{BASE['thin']}"]["trim"]["noise"][o]["oaspl_a"]
                ssum[k][f"d_vs_same_te_{o}"] = r["trim"]["noise"][o]["oaspl_a"] - rows[f"{model}/{BASE[te]}"]["trim"]["noise"][o]["oaspl_a"]
    best = {}
    for model in MODELS:
        for te in TE:
            ks = [k for k in ssum if k.startswith(model + "/") and k.endswith("_" + te)]
            if ks:
                ref = "d_vs_2B_thin_" + MAIN if te == "thin" else "d_vs_same_te_" + MAIN
                kb = min(ks, key=lambda k: ssum[k][ref])
                best[f"{model}/{te}"] = {"variant": kb, "d": ssum[kb][ref], "rpm": ssum[kb]["rpm"], "FM": ssum[kb]["FM"]}
    data = {"run_date": date.today().isoformat(), "n_crit": ns.NCRIT, "dcd": ns.DCD, "rpm0": RPM0, "te_model": "amiet",
            "observers": OBS, "main_observer": MAIN, "freq": noise.FREQ.tolist(), "a_weight": noise.a_weight(noise.FREQ).tolist(),
            "targets_T": targets, "target_dB": TARGET_DB, "v2_definition": {te: design(*VARIANTS[V2[te]]) for te in TE},
            "variants": {k: list(s) for k, s in VARIANTS.items()}, "summary": summary, "verdict": verdict,
            "scan_triggered": missed, "scan_summary": ssum, "scan_best": best, "rc1_checks": checks,
            "rows": rows, "scan_rows": scan}
    OUT.mkdir(exist_ok=True)
    (OUT / "product_v2.json").write_text(json.dumps(data, indent=1, allow_nan=False))
    plot(data, OUT / "product_v2.png")
    print("targets T", {k: round(x, 4) for k, x in targets.items()})
    for k, s in summary.items():
        print(f"{k:34s} rpm {s['rpm']:6.0f} FM {s['FM']:.3f} Mtip {s['tip_mach']:.3f} P {s['P']:.2f} W  "
              f"dBA45 {s['dBA_45below']:6.2f}  vs2Bthin {s['d_vs_2B_thin_45below']:+5.2f}  vsSameTE {s['d_vs_same_te_45below']:+5.2f}  "
              f"plane {s['d_vs_2B_thin_plane']:+5.2f} axis {s['d_vs_2B_thin_axis']:+5.2f}")
    print("verdict", json.dumps(verdict, indent=1))
    for k, s in ssum.items():
        print(f"scan {k:34s} rpm {s['rpm']:6.0f} FM {s['FM']:.3f} vs2Bthin {s['d_vs_2B_thin_45below']:+5.2f} vsSameTE {s['d_vs_same_te_45below']:+5.2f}")
    print("scan best", best)
    print("RC-1 OK:", checks)


if __name__ == "__main__":
    main()
