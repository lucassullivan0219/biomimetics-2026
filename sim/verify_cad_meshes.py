"""Check the exported meshes of the free-combination rotor models (cad/da4002_prop.py build_custom_prop, 2026-12-09).

For each model, on the 3MF in cad/exports/ (print file) and the GLB in site/bionic-rotor/models/ (web viewer):
  - no NaN / inf coordinates;
  - closed and waterproof: after merging vertices with identical coordinates (the GLB splits vertices at face seams
    for its normals) and dropping triangles that this collapses (at most MAX_COLLAPSED: an edge shorter than the
    file's coordinate precision, 6 significant digits in the 3MF), every edge is shared by exactly 2 triangles, every
    directed edge appears once (consistent outward orientation), one connected shell, volume > 0. The 3MF is also
    checked on its own vertex indices, without any merging;
  - outer diameter 2 max(sqrt(x^2 + y^2)) = 125.7 mm +- 0.5 (2 x 0.99 R, R = 63.5 mm);
  - volume (divergence theorem) against a hand estimate built from the existing baseline mesh
    (cad/exports/da4002_5x3.75.3mf) plus analytic feature volumes:
      hub          pi (7^2 - 2.5^2) 9 mm^3 (16 mm hub for 4 blades);
      TE 0.4 mm    added area per station c^2 int add(x) dx (same smoothstep rule as cad thickened()), linear
                   fade to the neighbouring plain stations;
      teeth        removed area c^2 int_{1 - A q}^1 t(x) dx averaged over the triangle wave q in [0, 1];
      riblets      removed area (RIB_H / 2) c int w(x) dx (mean groove depth; the part behind the tooth cut ignored);
      tubercles    0 (sine about the baseline chord), pitch offset 0;
      spinner      pi int (r_o^2 - r_i^2) dz of the blunted ogive and its cavity (same formulas as the CAD).
    A model passes when |mesh - estimate| < 5 % of the estimate.
Prints "CLOSED / WATERPROOF OK" per model (and per file) or the failed checks, and exits 1 on any failure.

Run:  uv run python sim/verify_cad_meshes.py
Needs sim/data/uiuc/da4002_5x3.75_geom.txt (sim/fetch_uiuc.py) and the exported files. numpy + scipy only.
"""
from __future__ import annotations

import json
import math
import re
import struct
import sys
import zipfile
from pathlib import Path

import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

ROOT = Path(__file__).resolve().parent.parent
EXPORTS = ROOT / "cad" / "exports"
GLBS = ROOT / "site" / "bionic-rotor" / "models"
GEOM = ROOT / "sim" / "data" / "uiuc" / "da4002_5x3.75_geom.txt"
AIRFOIL = ROOT / "sim" / "data" / "sda1075.dat"

R = 63.5
TIP_END = 0.99
D_TARGET, D_TOL = 2 * TIP_END * R, 0.5
HUB_D, HUB_D_4B, HUB_H, BORE_D = 14.0, 16.0, 9.0, 5.0
RIB_S, RIB_H, RIB_X0, RIB_X1, RIB_RAMP = 0.30, 0.15, 0.40, 0.85, 0.05
SER_C_REF = 0.1804
SER = {"L18": (0.10, 0.20), "STE1": (3 / 13.8, 4 / 13.8)}  # depth / local chord, pitch / c(0.75R)
SPINNER_H, SPINNER_TIP_R, SPINNER_WALL = 14.0, 1.2, 1.5
VOL_TOL = 0.05
MAX_COLLAPSED = 10  # triangles a coordinate merge may collapse (sub-micron edges)

REF = "da4002_5x3.75"
# model id -> design (the same arguments build_custom_prop() gets in cad/da4002_prop.py)
MODELS = {
    "da4002_5x3.75_baseline_te04": dict(B=2, te=0.4, te_span=(0.35, 0.95), te_set="STE1", nb=(0.30, 0.99),
                                        ser=None, rib=None, spinner=False),
    "da4002_5x3.75_serrations_STE1_te04": dict(B=2, te=0.4, te_span=(0.95 - 20 / 114.3, 0.95), te_set="STE1",
                                               nb=(0.75, 0.99), ser=("STE1", 0.95 - 20 / 114.3, 0.95), rib=None,
                                               spinner=False),
    "bio_silent_rotor_v2_3B_p2_STE1_kingfisher": dict(B=3, te=0.4, te_span=(0.35, 0.95), te_set="STE1",
                                                      nb=(0.35, 0.99), ser=("STE1", 0.35, 0.95), rib=(0.45, 0.95),
                                                      spinner=True),
}


# ---------------------------------------------------------------- mesh loading
def load_3mf(path: Path) -> tuple[np.ndarray, np.ndarray]:
    with zipfile.ZipFile(path) as z:
        name = next(n for n in z.namelist() if n.endswith(".model"))
        xml = z.read(name).decode("utf-8")
    if xml.count("<object ") != 1 or "<components" in xml:
        raise ValueError(f"{path.name}: expected one mesh object")
    item = re.search(r'<item [^>]*transform="([^"]+)"', xml)
    v = np.array(re.findall(r'<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"', xml), dtype=float)
    f = np.array(re.findall(r'<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"', xml), dtype=np.int64)
    if item:
        m = np.array(item.group(1).split(), dtype=float).reshape(4, 3)
        v = v @ m[:3] + m[3]
    return v, f


def load_glb(path: Path) -> tuple[np.ndarray, np.ndarray]:
    """Positions in the mesh's own frame (mm, +Z up); the root node only turns it to glTF's Y-up metres."""
    b = path.read_bytes()
    n_json = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n_json])
    bin0 = 20 + n_json + 8
    vs, fs, off = [], [], 0

    def acc(i):
        a = j["accessors"][i]
        bv = j["bufferViews"][a["bufferView"]]
        dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}[a["componentType"]]
        k = {"VEC3": 3, "SCALAR": 1}[a["type"]]
        start = bin0 + bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(b, dt, a["count"] * k, start).reshape(-1, k) if k > 1 else \
            np.frombuffer(b, dt, a["count"], start)

    for mesh in j["meshes"]:
        for p in mesh["primitives"]:
            v = acc(p["attributes"]["POSITION"]).astype(float)
            f = acc(p["indices"]).astype(np.int64).reshape(-1, 3)
            vs.append(v)
            fs.append(f + off)
            off += len(v)
    return np.vstack(vs), np.vstack(fs)


# ---------------------------------------------------------------- mesh checks
def check(v: np.ndarray, f: np.ndarray, merge: bool = True) -> dict:
    out = {"nan": int((~np.isfinite(v)).any(axis=1).sum())}
    t0 = v[f]
    out["zero_area"] = int((np.linalg.norm(np.cross(t0[:, 1] - t0[:, 0], t0[:, 2] - t0[:, 0]), axis=1) < 1e-12).sum())
    if merge:
        _, inv = np.unique(v, axis=0, return_inverse=True)  # identical coordinates only
        inv = inv.ravel()
    else:
        inv = np.arange(len(v))
    f = inv[f]
    degenerate = (f[:, 0] == f[:, 1]) | (f[:, 1] == f[:, 2]) | (f[:, 0] == f[:, 2])
    out["collapsed"] = int(degenerate.sum())
    f = f[~degenerate]
    nv = int(inv.max()) + 1
    d = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])  # directed edges
    und = np.sort(d, axis=1)
    _, cnt = np.unique(und, axis=0, return_counts=True)
    _, dcnt = np.unique(d, axis=0, return_counts=True)
    out["open_edges"] = int((cnt == 1).sum())
    out["nonmanifold_edges"] = int((cnt > 2).sum())
    out["flipped_edges"] = int((dcnt > 1).sum())  # same direction twice = inconsistent orientation
    g = coo_matrix((np.ones(len(d)), (d[:, 0], d[:, 1])), shape=(nv, nv))
    out["shells"] = int(connected_components(g, directed=False)[0])
    used = np.unique(f)
    out["V"], out["E"], out["F"] = int(len(used)), int(len(cnt)), int(len(f))
    out["euler"] = out["V"] - out["E"] + out["F"]
    vw = np.zeros((nv, 3))
    vw[inv] = v  # one representative coordinate per welded vertex
    t = vw[f]
    out["volume"] = float(np.einsum("ij,ij->i", t[:, 0], np.cross(t[:, 1], t[:, 2])).sum() / 6)
    out["diameter"] = float(2 * np.sqrt((v[:, 0] ** 2 + v[:, 1] ** 2)).max())
    out["z"] = (float(v[:, 2].min()), float(v[:, 2].max()))
    return out


def closed(c: dict) -> list[str]:
    bad = []
    for k in ("nan", "open_edges", "nonmanifold_edges", "flipped_edges"):
        if c[k]:
            bad.append(f"{k} = {c[k]}")
    if c["collapsed"] > MAX_COLLAPSED:
        bad.append(f"collapsed triangles = {c['collapsed']} (> {MAX_COLLAPSED})")
    if c["shells"] != 1:
        bad.append(f"shells = {c['shells']}")
    if c["volume"] <= 0:
        bad.append("volume <= 0 (inward normals)")
    if abs(c["diameter"] - D_TARGET) > D_TOL:
        bad.append(f"diameter {c['diameter']:.2f} mm not {D_TARGET:.2f} +- {D_TOL}")
    return bad


# ---------------------------------------------------------------- analytic estimates
def read_cols(path: Path, n: int) -> np.ndarray:
    rows = [l.split() for l in path.read_text().splitlines()[1:]]
    return np.array([[float(x) for x in r] for r in rows if len(r) == n])


GEO = read_cols(GEOM, 3)
FOIL = read_cols(AIRFOIL, 2)
_i = int(np.argmin(FOIL[:, 0]))
_UP, _LO = FOIL[: _i + 1][::-1], FOIL[_i:]
XS = np.linspace(0.0, 1.0, 4001)
T_REL = np.interp(XS, _UP[:, 0], _UP[:, 1]) - np.interp(XS, _LO[:, 0], _LO[:, 1])  # thickness / chord
T_TE = float(T_REL[-1])


def chord_mm(r: float) -> float:
    return float(np.interp(r, GEO[:, 0], GEO[:, 1])) * R


def add_rel(a_c: float, c: float, t_mm: float) -> np.ndarray:
    dt = max(t_mm / c - T_TE, 0.0)
    u = np.clip((XS - (1 - 2 * a_c)) / a_c, 0.0, 1.0)
    return dt * u * u * (3 - 2 * u)


def integ(y: np.ndarray) -> float:
    return float(np.sum(0.5 * (y[1:] + y[:-1]) * np.diff(XS)))


def span_integral(fun, r0: float, r1: float, n: int = 400) -> float:
    rs = np.linspace(r0, r1, n + 1)
    ys = np.array([fun(r) for r in rs])
    return float(np.sum(0.5 * (ys[1:] + ys[:-1]) * np.diff(rs)) * R)  # mm^3


def te_added(d: dict) -> float:
    a_c = SER[d["te_set"]][0]

    def area(r):
        c = chord_mm(r)
        return c * c * integ(add_rel(a_c, c, d["te"]))

    (r0, r1), (n0, n1) = d["te_span"], d["nb"]
    v = span_integral(area, r0, r1)
    v += 0.5 * area(r0) * (r0 - n0) * R + 0.5 * area(r1) * (n1 - r1) * R  # linear fade to the plain neighbours
    return v


def teeth_removed(d: dict) -> float:
    name, s0, s1 = d["ser"]
    a_c, lam_c = SER[name]
    half = lam_c * SER_C_REF / 2
    s_end = s0 + 2 * int((s1 - s0) / half / 2) * half
    qs = np.linspace(0, 1, 41)

    def area(r):
        c = chord_mm(r)
        t = T_REL + add_rel(a_c, c, d["te"])
        cum = np.concatenate([[0], np.cumsum(0.5 * (t[1:] + t[:-1]) * np.diff(XS))])
        tail = cum[-1] - np.interp(1 - a_c * qs, XS, cum)
        return c * c * float(np.mean(tail))

    return span_integral(area, s0, s_end)


def riblets_removed(d: dict) -> float:
    r0, r1 = d["rib"]
    half = RIB_S / 2 / R
    r_end = r0 + 2 * int((r1 - r0) / half / 2) * half
    a = np.clip((XS - (RIB_X0 - RIB_RAMP)) / RIB_RAMP, 0, 1)
    b = np.clip(((RIB_X1 + RIB_RAMP) - XS) / RIB_RAMP, 0, 1)
    u = np.minimum(a, b)
    w = integ(u * u * (3 - 2 * u))
    return span_integral(lambda r: RIB_H / 2 * chord_mm(r) * w, r0, r_end)


def spinner_volume(rb: float) -> tuple[float, float]:
    """Volume of the hollow blunted-ogive spinner and its thinnest wall in the meridian plane (mm^3, mm)."""
    rn, h, wall = SPINNER_TIP_R, SPINNER_H, SPINNER_WALL

    def apex(length):
        rho = (rb * rb + length * length) / (2 * rb)
        zc = math.sqrt((rho - rn) ** 2 - (rho - rb) ** 2)
        return rho, zc, zc + rn

    lo, hi = h, h + 3 * rn + 5
    for _ in range(80):
        mid = 0.5 * (lo + hi)
        lo, hi = (mid, hi) if apex(mid)[2] < h else (lo, mid)
    rho, zc, _ = apex(0.5 * (lo + hi))
    zt = rho * zc / math.hypot(rho - rb, zc)
    z = np.linspace(0, h, 20001)
    ro = np.where(z <= zt, np.sqrt(np.maximum(rho ** 2 - z ** 2, 0)) - (rho - rb),
                  np.sqrt(np.maximum(rn ** 2 - (z - zc) ** 2, 0)))
    ri_c = rho - wall
    # roof as in the CAD: highest z with wall >= SPINNER_WALL, capped so the roof radius is >= 0.3 mm
    z_roof = math.sqrt(ri_c ** 2 - (rho - rb + 0.3) ** 2)
    ri = np.where(z <= z_roof, np.sqrt(np.maximum(ri_c ** 2 - z ** 2, 0)) - (rho - rb), 0.0)
    vol = float(np.pi * np.sum(0.5 * ((ro ** 2 - ri ** 2)[1:] + (ro ** 2 - ri ** 2)[:-1]) * np.diff(z)))
    outer = np.column_stack([ro, z])[::20]
    inner = np.column_stack([ri, z])[(z <= z_roof)][::20]
    roof = np.column_stack([np.linspace(0, ri[z <= z_roof][-1], 30), np.full(30, z_roof)])
    cav = np.vstack([inner, roof])
    dmin = float(np.sqrt(((cav[:, None, :] - outer[None, :, :]) ** 2).sum(-1)).min())
    return vol, dmin


def hub_volume(b: int) -> float:
    d = HUB_D_4B if b == 4 else HUB_D
    return math.pi * ((d / 2) ** 2 - (BORE_D / 2) ** 2) * HUB_H


# ---------------------------------------------------------------- main
def main() -> int:
    ok_all = True
    v0, f0 = load_3mf(EXPORTS / f"{REF}.3mf")
    c0 = check(v0, f0)
    blade0 = (c0["volume"] - hub_volume(2)) / 2  # one baseline blade outside the hub
    print(f"reference {REF}.3mf: volume {c0['volume']:.1f} mm^3, open edges {c0['open_edges']}, "
          f"one blade outside the hub {blade0:.1f} mm^3")
    for mid, d in MODELS.items():
        print(f"\n=== {mid}")
        parts = {"hub": hub_volume(d["B"])}
        parts["blades (baseline)"] = d["B"] * blade0
        parts["TE 0.4 mm"] = d["B"] * te_added(d)
        if d["ser"]:
            parts["teeth"] = -d["B"] * teeth_removed(d)
        if d["rib"]:
            parts["riblets"] = -d["B"] * riblets_removed(d)
        if d["spinner"]:
            vs, wmin = spinner_volume((HUB_D_4B if d["B"] == 4 else HUB_D) / 2)
            parts["spinner"] = vs
            print(f"spinner (analytic): volume {vs:.1f} mm^3, thinnest wall {wmin:.3f} mm "
                  f"({'OK' if wmin >= SPINNER_WALL - 1e-2 else 'TOO THIN'} >= {SPINNER_WALL})")
            if wmin < SPINNER_WALL - 1e-2:
                ok_all = False
        est = sum(parts.values())
        print("estimate: " + ", ".join(f"{k} {v:+.1f}" for k, v in parts.items()) + f" = {est:.1f} mm^3")
        model_ok = True
        for kind, path, loader in (("3MF", EXPORTS / f"{mid}.3mf", load_3mf), ("GLB", GLBS / f"{mid}.glb", load_glb)):
            if not path.exists():
                print(f"[{kind}] MISSING {path.relative_to(ROOT)}")
                model_ok = False
                continue
            v, f = loader(path)
            c = check(v, f)
            bad = closed(c)
            if kind == "3MF":
                r = check(v, f, merge=False)
                print(f"[3MF] on its own vertex indices: open edges {r['open_edges']}, non-manifold edges "
                      f"{r['nonmanifold_edges']}, flipped edges {r['flipped_edges']}, shells {r['shells']}, "
                      f"zero-area triangles {r['zero_area']}")
                bad += [f"(indices) {b}" for b in closed(r) if not b.startswith("diameter")]
            dv = (c["volume"] - est) / est
            if abs(dv) > VOL_TOL:
                bad.append(f"volume {dv:+.1%} off the estimate (limit {VOL_TOL:.0%})")
            print(f"[{kind}] {path.name} ({path.stat().st_size / 1e6:.1f} MB): {c['F']} triangles, {c['V']} vertices; "
                  f"NaN {c['nan']}, collapsed by merge {c['collapsed']}, open edges {c['open_edges']}, "
                  f"non-manifold edges {c['nonmanifold_edges']}, flipped edges {c['flipped_edges']}, "
                  f"shells {c['shells']}, Euler V-E+F {c['euler']} (genus {(2 - c['euler']) // 2})")
            print(f"[{kind}] diameter {c['diameter']:.3f} mm (target {D_TARGET:.2f} +- {D_TOL}), "
                  f"z {c['z'][0]:.2f}..{c['z'][1]:.2f} mm, volume {c['volume']:.1f} mm^3 ({dv:+.2%} vs estimate)")
            print(f"[{kind}] " + ("CLOSED / WATERPROOF OK" if not bad else "FAIL: " + "; ".join(bad)))
            model_ok &= not bad
        print(f"{mid}: " + ("CLOSED / WATERPROOF OK" if model_ok else "FAILED"))
        ok_all &= model_ok
    print("\nALL MODELS: " + ("CLOSED / WATERPROOF OK" if ok_all else "FAILED"))
    return 0 if ok_all else 1


if __name__ == "__main__":
    sys.exit(main())
