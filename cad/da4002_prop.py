"""DA4002 5x3.75 two-blade propeller (baseline, tubercle and serrated-TE variants), as build123d CAD models.

Geometry sources:
- Blade chord and twist: UIUC Propeller Database Vol. 2, `da4002_5x3.75_geom.txt` (measured, as tested),
  fetched by `sim/fetch_uiuc.py` into `sim/data/uiuc/`.
- Airfoil: SDA1075 over the whole blade, `sim/data/sda1075.dat` (AIAA 2014-2151, Table 4).

Frame: millimetres, +Z = thrust axis (up), blades along +X / -X, rotation counter-clockwise seen from +Z,
so each section's leading edge faces the direction of travel (+Y for the +X blade) and is pitched up by beta.

Assumptions (not in the sources; see card on the 3D model):
- Sections are stacked on their quarter chord along a straight radial line (no sweep, no rake).
- Hub: a plain cylinder; diameter, height and bore below are guesses, not UIUC data.
- The blade ends at r/R = TIP_END with a flat cap, because the measured chord goes to ~1.4 mm at r/R = 1.

Tubercle variant (models da4002_prop_tubercles / da4002_blade_tubercles; result card on tubercles):
- Leading edge moves fore and aft as a sine along the span; the trailing edge stays where the baseline has it,
  so the local chord is c (1 + (A/c)/2 sin(2 pi (r - r0) / lambda)) and the section (with its thickness) is
  scaled to that chord. A/c is taken as peak-to-peak (the source's Fig. 1 does not settle half vs full).
- lambda is constant along the span: (lambda/c) times the reference chord 0.178 R (the mid-blade chord), as the
  source tested a constant-chord wing. A follows the local chord, so the bumps fade toward the tip.
- Default A/c 0.03, lambda/c 0.11 = setting "A2 lambda 7.5" of Hansen, Kelso & Dally 2010 (AFMC paper 329).
- Ruled loft through 8 sections per wavelength (chord and twist linearly interpolated between UIUC rows).

Serrated-TE variant (models da4002_prop_serrations / da4002_blade_serrations; cards on owl serrations):
- Setting "L18" of Li et al. 2018 (Acoustics 2018 paper 22): teeth cut into the chord, depth A = 0.10 c (local chord),
  pitch lambda = 0.20 c(0.75R) = 2.29 mm constant along the span, over r/R 0.30-0.95 (span extent: AI possible).
- Sharp sawtooth made by a ruled loft that alternates a full section (tooth tip) and a section truncated at
  x/c = 1 - A/c (valley), every lambda/2. The source's CNC teeth had rounded tips; ours are sharp (resin print).
- Printable thickness: the SDA1075 TE is only 0.13 mm at the 11.5 mm mid chord, so on the serrated span the aft part
  is thickened so the tooth tips are SER_T_MIN thick (0.4 mm, SLA; AI possible). Added thickness rises with a
  smoothstep from x/c = 1 - 2A/c to the tooth root and stays constant to the TE, half on each surface (camber kept).
  Same rule as sim/serrations.py thickened_coords(); its polar cost is computed there (NeuralFoil, "thickTE").

Combined variant (model da4002_prop_combo; noise-study card): tubercles A2 lambda 7.5 on r/R 0.15..COMBO_RT and L18
serrations (TE 0.4 mm) from max(COMBO_RT, 0.30) to 0.95; the tubercle amplitude ramps to 0 over the last wavelength.

Shark-skin riblet variant (models da4002_prop_riblets / da4002_blade_riblets; riblet cards):
- Streamwise (chordwise) V-grooves on the suction side, spacing RIB_S 0.30 mm and depth RIB_H 0.15 mm (h/s 0.5).
  s+ ~ 15 needs s ~ 0.27 mm in forward flight at 0.75R (sim/riblet_compare.py); 0.30 mm and 0.15 mm depth are
  rounded up to Formlabs' 0.15 mm minimum engraved detail (Form 4 Design Guide). AI possible.
- Grooves on r/R RIB_R0..RIB_R1 (0.45-0.95) and x/c RIB_X0..RIB_X1 (0.40-0.85, ramped in/out over 0.05 c), where the
  local section is >= 0.35 mm thick so >= 0.2 mm wall stays under a groove (SDA1075 is 0.36 mm thick at x/c 0.9
  on the 11.5 mm chord). Made like the serrations: a ruled loft alternating a plain section (riblet crest) and a
  section whose upper surface is lowered by RIB_H (groove bottom), every RIB_S / 2.
- Triple combination (da4002_prop_combo3): combo blade (tubercles to COMBO_RT, L18 serrations with 0.4 mm TE) plus
  the riblets. Stations are the union of the serration and riblet break points; the serration cut x/c and the
  riblet depth are both triangle waves in r, so the ruled loft reproduces each pattern exactly.

Free combination (build_custom_prop / custom_blade; product idea "V2", sim/product_v2_study.py, 2026-12-09):
- B = 2, 3 or 4 equal blades at 360/B; pitch offset dbeta added to the twist of every station (rigid rotation of each
  section about its quarter-chord radial line); tubercles (A2 lambda 7.5, any r/R range, amplitude ramped to 0 over
  the last wavelength), serrations "L18" or "STE1" (any r/R range), suction-side riblets (any r/R range), TE thickness.
- STE1 in CAD: depth 0.217 local chord and pitch 0.290 c(0.75R) = 3.32 mm (sim/serrations.py SETTINGS["STE1"], i.e.
  Candeloro et al. 2026 Table 4 scaled by the inferred 13.8 mm chord; AI possible), literature span r/R 0.775-0.95.
- TE thickness te_mm > 0.13 (the SDA1075 as drawn): the section is thickened with the serration's ramp (as
  thickened() / sim/serrations.thickened_coords) on te_span, by default the serrated span, or r/R 0.35-0.95 with the
  STE1 ramp when the blade has no teeth (= "base_0.4mm" of sim/product_v2_study.py, the same printed airfoil as V2).
- 4 blades: hub diameter HUB_D_4B (16 mm) so the roots do not crowd (AI possible; 3 blades fit the 14 mm hub).
- Kingfisher spinner (kingfisher_spinner): shape concept only, NOT in the BEMT or noise model (AI possible: inspired
  by the kingfisher beak as used for the Shinkansen 500 nose; no source checked for this hub size). Spherically
  blunted tangent ogive revolved about the axis: base diameter = hub diameter (tangent to the hub wall), apex height
  SPINNER_H, tip radius SPINNER_TIP_R, hollow with a wall >= SPINNER_WALL; the cavity opens into the shaft bore so
  resin can drain (SLA) and the shaft can pass.

Run:  cad server start;  cad run cad/da4002_prop.py
Check: cad model dfm "$ID" --process printing --technology fdm
"""
import math
from pathlib import Path

import build123d as bd
from cad import model

ROOT = Path(__file__).resolve().parent.parent
AIRFOIL = ROOT / "sim" / "data" / "sda1075.dat"
GEOM = ROOT / "sim" / "data" / "uiuc" / "da4002_5x3.75_geom.txt"

R = 63.5  # mm, 5 in diameter
B = 2
STACK = model.param("stack_x_over_c", 0.25, min=0.0, max=0.5)
HUB_D = model.param("hub_diameter", 14.0, min=8, max=20, unit="mm")
HUB_H = model.param("hub_height", 9.0, min=5, max=15, unit="mm")
BORE_D = model.param("bore_diameter", 5.0, min=2, max=8, unit="mm")
ROOT_IN = model.param("root_r_over_r", 0.10, min=0.05, max=0.15)  # blade starts inside the hub
TIP_END = model.param("tip_r_over_r", 0.99, min=0.95, max=1.0)
TUB_A_C = model.param("tubercle_amplitude_over_c", 0.03, min=0.0, max=0.15)  # peak-to-peak
TUB_LAM_C = model.param("tubercle_wavelength_over_c", 0.11, min=0.05, max=1.0)
TUB_R0 = model.param("tubercle_start_r_over_r", 0.15, min=0.10, max=0.5)
SER_A_C = model.param("serration_depth_over_c", 0.10, min=0.0, max=0.5)  # tooth depth / local chord
SER_LAM_C = model.param("serration_pitch_over_c", 0.20, min=0.05, max=1.0)  # pitch / c(0.75R)
SER_R0 = model.param("serration_start_r_over_r", 0.30, min=0.15, max=0.9)
SER_R1 = model.param("serration_end_r_over_r", 0.95, min=0.3, max=0.98)
SER_T_MIN = model.param("serration_min_thickness", 0.4, min=0.1, max=1.0, unit="mm")
COMBO_RT = model.param("combo_tubercle_end_r_over_r", 0.35, min=0.2, max=0.9)  # tubercles inboard, serrations outboard
RIB_S = model.param("riblet_spacing", 0.30, min=0.1, max=2.0, unit="mm")
RIB_H = model.param("riblet_depth", 0.15, min=0.05, max=1.0, unit="mm")
RIB_R0 = model.param("riblet_r0_over_r", 0.45, min=0.15, max=0.95)
RIB_R1 = model.param("riblet_r1_over_r", 0.95, min=0.3, max=0.99)
RIB_X0, RIB_X1, RIB_RAMP = 0.40, 0.85, 0.05  # chordwise extent of the grooves (x/c) and ramp length
SER_C_REF = 0.1804  # c/R at 0.75 R (UIUC geometry)
TUB_C_REF = 0.178  # c/R used to turn lambda/c into mm (mid-blade chord)
TUB_PER_WAVE = 8


def read_airfoil(path: Path) -> list[tuple[float, float]]:
    pts = []
    for line in path.read_text().splitlines()[1:]:
        p = line.split()
        if len(p) == 2:
            pts.append((float(p[0]), float(p[1])))
    return pts


def read_geom(path: Path) -> list[tuple[float, float, float]]:
    rows = []
    for line in path.read_text().splitlines()[1:]:
        p = line.split()
        if len(p) == 3:
            rows.append((float(p[0]), float(p[1]), float(p[2])))
    return rows


def interp(x: float, xs: list[float], ys: list[float]) -> float:
    if x <= xs[0]:
        return ys[0]
    for i in range(1, len(xs)):
        if x <= xs[i]:
            t = (x - xs[i - 1]) / (xs[i] - xs[i - 1])
            return ys[i - 1] + t * (ys[i] - ys[i - 1])
    return ys[-1]


def section(r_mm: float, chord_mm: float, beta_deg: float, foil) -> bd.Wire:
    """Airfoil at radius r: chord along -Y (LE at +Y), thickness along +Z, then pitched up by beta about X."""
    cb, sb = math.cos(math.radians(beta_deg)), math.sin(math.radians(beta_deg))
    pts = []
    for xc, yc in foil:
        y = -(xc - STACK) * chord_mm
        z = yc * chord_mm
        # rotation about +X by beta: +Y goes toward +Z, so the LE (at +Y) pitches up
        pts.append(bd.Vector(r_mm, y * cb - z * sb, y * sb + z * cb))
    spline = bd.Spline(*pts)
    te = bd.Line(pts[-1], pts[0])  # blunt trailing edge as in the coordinates
    return bd.Wire([spline, te])


def tubercle_section(r_mm: float, chord_mm: float, beta_deg: float, foil, dchord_mm: float) -> bd.Wire:
    """Like section(), but the chord grows by dchord_mm at the leading edge while the trailing edge stays put."""
    cb, sb = math.cos(math.radians(beta_deg)), math.sin(math.radians(beta_deg))
    c2 = chord_mm + dchord_mm
    y_te = -(1 - STACK) * chord_mm
    pts = []
    for xc, yc in foil:
        y = y_te + (1 - xc) * c2
        z = yc * c2
        pts.append(bd.Vector(r_mm, y * cb - z * sb, y * sb + z * cb))
    return bd.Wire([bd.Spline(*pts), bd.Line(pts[-1], pts[0])])


def tubercle_blade() -> bd.Solid:
    foil = read_airfoil(AIRFOIL)
    g = read_geom(GEOM)
    rr, cc, bb = [x[0] for x in g], [x[1] for x in g], [x[2] for x in g]
    lam = TUB_LAM_C * TUB_C_REF * R  # mm
    wires = [section(ROOT_IN * R, cc[0] * R, bb[0], foil)]
    r0 = max(TUB_R0, rr[0])
    if r0 > ROOT_IN:
        wires.append(section(r0 * R, cc[0] * R, bb[0], foil))
    n = int(math.ceil((TIP_END - r0) * R / lam * TUB_PER_WAVE))
    for k in range(1, n + 1):
        r = r0 + (TIP_END - r0) * k / n
        c = interp(r, rr, cc) * R
        dc = 0.5 * TUB_A_C * c * math.sin(2 * math.pi * (r - r0) * R / lam)
        wires.append(tubercle_section(r * R, c, interp(r, rr, bb), foil, dc))
    return bd.Solid.make_loft(wires, ruled=True)


def thickened(foil, chord_mm: float, a_c: float, t_min_mm: float):
    """Selig coordinates with the aft part thickened so the TE is t_min_mm thick (see sim/serrations.thickened_coords)."""
    i = min(range(len(foil)), key=lambda k: foil[k][0])
    up = sorted(foil[: i + 1])
    lo = sorted(foil[i:])
    t_te = interp(1.0, [p[0] for p in up], [p[1] for p in up]) - interp(1.0, [p[0] for p in lo], [p[1] for p in lo])
    dt = max(t_min_mm / chord_mm - t_te, 0.0)
    x_s, x_r = 1 - 2 * a_c, 1 - a_c

    def add(x):
        u = min(max((x - x_s) / (x_r - x_s), 0.0), 1.0)
        return dt * u * u * (3 - 2 * u)

    return [(x, y + add(x) / 2) if k <= i else (x, y - add(x) / 2) for k, (x, y) in enumerate(foil)]


def truncated(foil, x_cut: float):
    """Cut the section at x/c = x_cut (blunt edge there): the valley between two teeth."""
    i = min(range(len(foil)), key=lambda k: foil[k][0])
    up, lo = foil[: i + 1], foil[i:]
    ux = sorted(up)
    lx = sorted(lo)
    yu = interp(x_cut, [p[0] for p in ux], [p[1] for p in ux])
    yl = interp(x_cut, [p[0] for p in lx], [p[1] for p in lx])
    return [(x_cut, yu)] + [p for p in up if p[0] < x_cut] + [p for p in lo[1:] if p[0] < x_cut] + [(x_cut, yl)]


def serration_blade() -> bd.Solid:
    foil = read_airfoil(AIRFOIL)
    g = read_geom(GEOM)
    rr, cc, bb = [x[0] for x in g], [x[1] for x in g], [x[2] for x in g]
    half = SER_LAM_C * SER_C_REF * R / 2  # mm between a tooth tip and the next valley
    wires = [section(r * R, c * R, b, foil) for r, c, b in blade_stations() if r < SER_R0]
    n = 2 * int(round((SER_R1 - SER_R0) * R / half / 2))  # even: start and end on a tooth tip
    for k in range(n + 1):
        r = SER_R0 + k * half / R
        c = interp(r, rr, cc) * R
        f = thickened(foil, c, SER_A_C, SER_T_MIN)
        if k % 2:
            f = truncated(f, 1 - SER_A_C)
        wires.append(section(r * R, c, interp(r, rr, bb), f))
    r_end = SER_R0 + n * half / R
    wires += [section(r * R, c * R, b, foil) for r, c, b in blade_stations() if r > r_end + 0.005]
    return bd.Solid.make_loft(wires, ruled=True)


def combo_blade() -> bd.Solid:
    """Tubercles (A2 lambda 7.5) on r/R TUB_R0..COMBO_RT, L18 serrations (TE SER_T_MIN) on max(COMBO_RT, SER_R0)..SER_R1.
    The tubercle amplitude ramps to zero over the last wavelength before COMBO_RT, so the two parts meet on a plain
    section (an assumption; the noise study treats the stations as either fully tubercled or fully serrated)."""
    foil = read_airfoil(AIRFOIL)
    g = read_geom(GEOM)
    rr, cc, bb = [x[0] for x in g], [x[1] for x in g], [x[2] for x in g]
    lam = TUB_LAM_C * TUB_C_REF * R
    r0 = max(TUB_R0, rr[0])
    wires = [section(ROOT_IN * R, cc[0] * R, bb[0], foil)]
    if r0 > ROOT_IN:
        wires.append(section(r0 * R, cc[0] * R, bb[0], foil))
    n = int(math.ceil((COMBO_RT - r0) * R / lam * TUB_PER_WAVE))
    for k in range(1, n):  # the section at COMBO_RT itself comes from the serrated part (or the plain stations)
        r = r0 + (COMBO_RT - r0) * k / n
        c = interp(r, rr, cc) * R
        ramp = min(1.0, (COMBO_RT - r) * R / lam)
        dc = 0.5 * TUB_A_C * c * ramp * math.sin(2 * math.pi * (r - r0) * R / lam)
        wires.append(tubercle_section(r * R, c, interp(r, rr, bb), foil, dc))
    s0 = max(COMBO_RT, SER_R0)
    wires += [section(r * R, c * R, b, foil) for r, c, b in blade_stations() if COMBO_RT + 0.005 < r < s0 - 0.005]
    half = SER_LAM_C * SER_C_REF * R / 2
    m = 2 * int((SER_R1 - s0) * R / half / 2)
    for k in range(m + 1):
        r = s0 + k * half / R
        c = interp(r, rr, cc) * R
        f = thickened(foil, c, SER_A_C, SER_T_MIN)
        if k % 2:
            f = truncated(f, 1 - SER_A_C)
        wires.append(section(r * R, c, interp(r, rr, bb), f))
    r_end = s0 + m * half / R
    wires += [section(r * R, c * R, b, foil) for r, c, b in blade_stations() if r > r_end + 0.005]
    return bd.Solid.make_loft(wires, ruled=True)


def lowered(foil, chord_mm: float, depth_mm: float):
    """Upper surface lowered by depth_mm on x/c RIB_X0..RIB_X1 (smoothstep ramps): a riblet groove bottom."""
    i = min(range(len(foil)), key=lambda k: foil[k][0])
    d = depth_mm / chord_mm

    def w(x):
        a = min(max((x - (RIB_X0 - RIB_RAMP)) / RIB_RAMP, 0.0), 1.0)
        b = min(max(((RIB_X1 + RIB_RAMP) - x) / RIB_RAMP, 0.0), 1.0)
        u = min(a, b)
        return u * u * (3 - 2 * u)

    return [(x, y - d * w(x)) if k <= i else (x, y) for k, (x, y) in enumerate(foil)]


def tri(r: float, r0: float, half: float) -> float:
    """Triangle wave 0 (at r0 + 2k half) .. 1 (at r0 + (2k+1) half)."""
    q = ((r - r0) / half) % 2.0
    return q if q <= 1.0 else 2.0 - q


def patterned_blade(tub: bool, ser: bool, rib: bool) -> bd.Solid:
    """Any mix of tubercles (r/R <= COMBO_RT if combined, else whole blade handled by tubercle_blade), L18 serrations
    and riblets, as one ruled loft. Used for the riblet-only and the triple-combination blades."""
    foil = read_airfoil(AIRFOIL)
    g = read_geom(GEOM)
    rr, cc, bb = [x[0] for x in g], [x[1] for x in g], [x[2] for x in g]
    wires = [section(ROOT_IN * R, cc[0] * R, bb[0], foil)]
    r_start = ROOT_IN
    if tub:
        lam = TUB_LAM_C * TUB_C_REF * R
        r0 = max(TUB_R0, rr[0])
        if r0 > ROOT_IN:
            wires.append(section(r0 * R, cc[0] * R, bb[0], foil))
        n = int(math.ceil((COMBO_RT - r0) * R / lam * TUB_PER_WAVE))
        for k in range(1, n):
            r = r0 + (COMBO_RT - r0) * k / n
            c = interp(r, rr, cc) * R
            ramp = min(1.0, (COMBO_RT - r) * R / lam)
            dc = 0.5 * TUB_A_C * c * ramp * math.sin(2 * math.pi * (r - r0) * R / lam)
            wires.append(tubercle_section(r * R, c, interp(r, rr, bb), foil, dc))
        r_start = COMBO_RT
    # break points of the patterned span
    pts = set()
    s_half = SER_LAM_C * SER_C_REF * R / 2 / R  # in r/R
    s0 = max(COMBO_RT if tub else SER_R0, SER_R0)
    if ser:
        m = 2 * int((SER_R1 - s0) / s_half / 2)
        s_end = s0 + m * s_half
        pts |= {round(s0 + k * s_half, 6) for k in range(m + 1)}
    r_half = RIB_S / 2 / R
    if rib:
        m = 2 * int((RIB_R1 - RIB_R0) / r_half / 2)
        r_end = RIB_R0 + m * r_half
        pts |= {round(RIB_R0 + k * r_half, 6) for k in range(m + 1)}
    pts = sorted(pts)
    p0, p1 = pts[0], pts[-1]
    wires += [section(r * R, c * R, b, foil) for r, c, b in blade_stations() if r_start + 0.005 < r < p0 - 0.005]
    for r in pts:
        c = interp(r, rr, cc) * R
        f = foil
        in_ser = ser and s0 - 1e-9 <= r <= s_end + 1e-9
        if in_ser:
            f = thickened(f, c, SER_A_C, SER_T_MIN)
        if rib and RIB_R0 - 1e-9 <= r <= r_end + 1e-9:
            f = lowered(f, c, RIB_H * tri(r, RIB_R0, r_half))
        if in_ser:
            x_cut = 1 - SER_A_C * tri(r, s0, s_half)
            if x_cut < 1 - 1e-6:
                f = truncated(f, x_cut)
        elif ser and r > s_end:
            pass
        wires.append(section(r * R, c, interp(r, rr, bb), f))
    wires += [section(r * R, c * R, b, foil) for r, c, b in blade_stations() if r > p1 + 0.005]
    return bd.Solid.make_loft(wires, ruled=True)


def blade_stations() -> list[tuple[float, float, float]]:
    g = read_geom(GEOM)
    rr = [row[0] for row in g]
    cc = [row[1] for row in g]
    bb = [row[2] for row in g]
    stations = [(ROOT_IN, cc[0], bb[0])]  # buried in the hub, same section as the first measured one
    stations += [row for row in g if row[0] < TIP_END]
    stations.append((TIP_END, interp(TIP_END, rr, cc), interp(TIP_END, rr, bb)))
    return stations


def blade() -> bd.Solid:
    foil = read_airfoil(AIRFOIL)
    wires = [section(r * R, c * R, b, foil) for r, c, b in blade_stations()]
    return bd.Solid.make_loft(wires, ruled=False)


@model
def da4002_prop():
    b1 = blade()
    b2 = bd.Rotation(0, 0, 180) * b1
    hub = bd.Cylinder(HUB_D / 2, HUB_H) - bd.Cylinder(BORE_D / 2, HUB_H)
    prop = hub + b1 + b2
    prop.label = "da4002_5x3.75"
    prop.color = "#d9822b"
    return prop


@model
def da4002_blade():
    b = blade()
    b.label = "blade"
    b.color = "#d9822b"
    return b


@model
def da4002_prop_tubercles():
    b1 = tubercle_blade()
    b2 = bd.Rotation(0, 0, 180) * b1
    hub = bd.Cylinder(HUB_D / 2, HUB_H) - bd.Cylinder(BORE_D / 2, HUB_H)
    prop = hub + b1 + b2
    prop.label = f"da4002_tubercles_A{TUB_A_C:g}_L{TUB_LAM_C:g}"
    prop.color = "#2b7bd9"
    return prop


@model
def da4002_blade_serrations():
    b = serration_blade()
    b.label = "blade_serrations"
    b.color = "#3a9d5d"
    return b


@model
def da4002_prop_serrations():
    b1 = serration_blade()
    b2 = bd.Rotation(0, 0, 180) * b1
    hub = bd.Cylinder(HUB_D / 2, HUB_H) - bd.Cylinder(BORE_D / 2, HUB_H)
    prop = hub + b1 + b2
    prop.label = f"da4002_serrations_A{SER_A_C:g}_L{SER_LAM_C:g}"
    prop.color = "#3a9d5d"
    return prop


@model
def da4002_prop_combo():
    b1 = combo_blade()
    b2 = bd.Rotation(0, 0, 180) * b1
    hub = bd.Cylinder(HUB_D / 2, HUB_H) - bd.Cylinder(BORE_D / 2, HUB_H)
    prop = hub + b1 + b2
    prop.label = f"da4002_combo_tub_to_{COMBO_RT:g}_L18"
    prop.color = "#8a5cc7"
    return prop


@model
def da4002_blade_riblets():
    b = patterned_blade(tub=False, ser=False, rib=True)
    b.label = "blade_riblets"
    b.color = "#4d6b7a"
    return b


@model
def da4002_prop_riblets():
    b1 = patterned_blade(tub=False, ser=False, rib=True)
    b2 = bd.Rotation(0, 0, 180) * b1
    hub = bd.Cylinder(HUB_D / 2, HUB_H) - bd.Cylinder(BORE_D / 2, HUB_H)
    prop = hub + b1 + b2
    prop.label = f"da4002_riblets_s{RIB_S:g}_h{RIB_H:g}"
    prop.color = "#4d6b7a"
    return prop


@model
def da4002_prop_combo3():
    b1 = patterned_blade(tub=True, ser=True, rib=True)
    b2 = bd.Rotation(0, 0, 180) * b1
    hub = bd.Cylinder(HUB_D / 2, HUB_H) - bd.Cylinder(BORE_D / 2, HUB_H)
    prop = hub + b1 + b2
    prop.label = f"da4002_combo3_tub_to_{COMBO_RT:g}_L18_riblets"
    prop.color = "#b5473a"
    return prop


# ---------------------------------------------------------------------------------------------------------------
# Free combination of features, more blades, pitch offset, kingfisher spinner (added 2026-12-09, product idea V2)
# ---------------------------------------------------------------------------------------------------------------
# serration settings for CAD: (depth / local chord, pitch / c(0.75R), literature r0, r1); sim/serrations.py SETTINGS
CAD_SERRATIONS = {
    "L18": (0.10, 0.20, 0.30, 0.95),
    "STE1": (3 / 13.8, 4 / 13.8, 0.95 - 20 / 114.3, 0.95),
}
TE_NATIVE_MM = 0.13  # SDA1075 TE at the 11.5 mm mid chord, as drawn ("thin")
TE_SPAN_NO_TEETH = (0.35, 0.95)  # thickened span of a blade without teeth (sim/product_v2_study.py THICK_SPAN)
HUB_D_4B = 16.0  # mm, hub for 4 blades
SPINNER_H, SPINNER_TIP_R, SPINNER_WALL = 14.0, 1.2, 1.5  # mm


def _ogive(rb: float, height: float, rn: float):
    """Spherically blunted tangent ogive with base radius rb whose apex is at `height`.
    Returns (rho, z_c, z_c_sphere, tangent point (r, z)) in the (r, z) meridian plane, base at z = 0."""
    def apex(length):
        rho = (rb * rb + length * length) / (2 * rb)
        zc = math.sqrt((rho - rn) ** 2 - (rho - rb) ** 2)
        return rho, zc, zc + rn

    lo, hi = height, height + 3 * rn + 5
    for _ in range(80):
        mid = 0.5 * (lo + hi)
        if apex(mid)[2] < height:
            lo = mid
        else:
            hi = mid
    rho, zc, _ = apex(0.5 * (lo + hi))
    d = math.hypot(rho - rb, zc)  # ogive centre (rb - rho, 0) to sphere centre (0, zc)
    t = (rb - rho + rho * (rho - rb) / d, rho * zc / d)
    return rho, zc, t


def _ogive_r(z: float, rb: float, rho: float, zc: float, rn: float, zt: float) -> float:
    """Outer radius of the blunted ogive at height z (0 above the apex)."""
    if z <= zt:
        return math.sqrt(max(rho * rho - z * z, 0.0)) - (rho - rb)
    return math.sqrt(max(rn * rn - (z - zc) ** 2, 0.0))


def kingfisher_spinner(base_d: float | None = None, height: float = SPINNER_H, tip_r: float = SPINNER_TIP_R,
                       wall: float = SPINNER_WALL) -> bd.Solid:
    """Kingfisher-beak-inspired nose cone (shape concept only, AI possible; not in the BEMT or noise model).

    Spherically blunted tangent ogive revolved about +Z, base (z = 0) diameter base_d (default HUB_D) and tangent to a
    cylinder of that diameter, apex at z = height, tip radius tip_r. Hollow: the cavity is the ogive arc offset inward
    by `wall` (concentric arc), closed by a flat roof at the highest z that keeps every wall >= `wall`; it is open at
    the base, so on the hub it joins the shaft bore. Profile is monotonic: r falls from base_d / 2 to 0."""
    rb = (HUB_D if base_d is None else base_d) / 2
    rho, zc, (rt, zt) = _ogive(rb, height, tip_r)
    oc = (rb - rho, 0.0)  # ogive arc centre (r, z)

    def arc_mid(c, rad, p, q):
        a0, a1 = math.atan2(p[1] - c[1], p[0] - c[0]), math.atan2(q[1] - c[1], q[0] - c[0])
        am = 0.5 * (a0 + a1)
        return (c[0] + rad * math.cos(am), c[1] + rad * math.sin(am))

    def v(p):
        return bd.Vector(p[0], 0, p[1])

    apex = (0.0, height)
    outer = bd.Wire([
        bd.Line(v((0, 0)), v((rb, 0))),
        bd.ThreePointArc(v((rb, 0)), v(arc_mid(oc, rho, (rb, 0), (rt, zt))), v((rt, zt))),
        bd.ThreePointArc(v((rt, zt)), v(arc_mid((0, zc), tip_r, (rt, zt), apex)), v(apex)),
        bd.Line(v(apex), v((0, 0))),
    ])
    body = bd.Solid.revolve(bd.Face(outer), 360, bd.Axis.Z)

    # cavity: inner arc radius rho - wall; roof height found so the 2D (meridian) wall stays >= wall
    ri = rho - wall
    prof = [(_ogive_r(height * k / 400, rb, rho, zc, tip_r, zt), height * k / 400) for k in range(401)]

    def wall_ok(zr):
        rr_ = math.sqrt(max(ri * ri - zr * zr, 0.0)) - (rho - rb)
        pts = [(rr_ * k / 20, zr) for k in range(21)]  # roof
        pts += [(math.sqrt(max(ri * ri - z * z, 0.0)) - (rho - rb), z) for z in (zr * k / 80 for k in range(81))]
        return min(math.hypot(p[0] - q[0], p[1] - q[1]) for p in pts for q in prof) >= wall - 1e-3

    lo, hi = 0.0, math.sqrt(ri * ri - (rho - rb) ** 2)
    for _ in range(30):
        mid = 0.5 * (lo + hi)
        lo, hi = (mid, hi) if wall_ok(mid) else (lo, mid)
    z_roof = min(lo, math.sqrt(ri * ri - (rho - rb + 0.3) ** 2))  # roof radius >= 0.3 mm (no zero-length edge)
    r_roof = math.sqrt(ri * ri - z_roof * z_roof) - (rho - rb)
    inner = bd.Wire([
        bd.Line(v((0, -0.01)), v((rb - wall, -0.01))),
        bd.Line(v((rb - wall, -0.01)), v((rb - wall, 0))),
        bd.ThreePointArc(v((rb - wall, 0)), v(arc_mid(oc, ri, (rb - wall, 0), (r_roof, z_roof))), v((r_roof, z_roof))),
        bd.Line(v((r_roof, z_roof)), v((0, z_roof))),
        bd.Line(v((0, z_roof)), v((0, -0.01))),
    ])
    cavity = bd.Solid.revolve(bd.Face(inner), 360, bd.Axis.Z)
    shell = body - cavity
    return shell.solids()[0] if hasattr(shell, "solids") else shell


def custom_blade(dbeta_deg: float = 0.0, tub: tuple[float, float] | None = None, ser: str | None = None,
                 ser_r0: float | None = None, ser_r1: float | None = None, te_mm: float = TE_NATIVE_MM,
                 rib: tuple[float, float] | None = None, te_span: tuple[float, float] | None = None) -> bd.Solid:
    """One blade with any mix of features (same section rules as patterned_blade, ranges free, twist + dbeta_deg).

    tub: tubercle r/R range or None; ser: "L18" / "STE1" / None, on ser_r0..ser_r1 (default: the setting's literature
    span); rib: riblet r/R range or None; te_mm: TE thickness (> 0.13 thickens on te_span, see the module docstring)."""
    foil = read_airfoil(AIRFOIL)
    g = read_geom(GEOM)
    rr, cc, bb = [x[0] for x in g], [x[1] for x in g], [x[2] for x in g]
    thick = te_mm > TE_NATIVE_MM + 1e-9
    pts: set[float] = set()
    spans = []
    if tub:
        t0, t1 = max(tub[0], ROOT_IN), tub[1]
        lam = TUB_LAM_C * TUB_C_REF * R
        n = int(math.ceil((t1 - t0) * R / lam * TUB_PER_WAVE))
        pts |= {round(t0 + (t1 - t0) * k / n, 6) for k in range(n + 1)}
        spans.append((t0, t1))
    if ser:
        a_c, lam_c, d0, d1 = CAD_SERRATIONS[ser]
        s0 = d0 if ser_r0 is None else ser_r0
        s1 = d1 if ser_r1 is None else ser_r1
        s_half = lam_c * SER_C_REF * R / 2 / R
        m = 2 * int((s1 - s0) / s_half / 2)  # whole teeth, start and end on a tooth tip
        s_end = s0 + m * s_half
        pts |= {round(s0 + k * s_half, 6) for k in range(m + 1)}
        spans.append((s0, s_end))
        te_a_c = a_c
        span_te = te_span or (s0, s1)
    else:
        te_a_c = CAD_SERRATIONS["STE1"][0]
        span_te = te_span or TE_SPAN_NO_TEETH
    if rib:
        r_half = RIB_S / 2 / R
        m = 2 * int((rib[1] - rib[0]) / r_half / 2)
        rib_end = rib[0] + m * r_half
        pts |= {round(rib[0] + k * r_half, 6) for k in range(m + 1)}
        spans.append((rib[0], rib_end))
    if thick:
        pts |= {round(span_te[0], 6), round(min(span_te[1], TIP_END), 6)}
    # plain UIUC stations outside every patterned span (inside, the pattern's own stations carry chord and twist)
    for r, _, _ in blade_stations():
        if all(not (lo - 0.005 <= r <= hi + 0.005) for lo, hi in spans):
            pts.add(round(r, 6))
    radii = []
    for r in sorted(pts):
        if not radii or r - radii[-1] > 2e-4:
            radii.append(r)

    wires = []
    for r in radii:
        c = (cc[0] if r <= rr[0] else interp(r, rr, cc)) * R
        beta = (bb[0] if r <= rr[0] else interp(r, rr, bb)) + dbeta_deg
        f = foil
        in_ser = bool(ser) and s0 - 1e-9 <= r <= s_end + 1e-9
        if thick and span_te[0] - 1e-9 <= r <= span_te[1] + 1e-9:
            f = thickened(f, c, te_a_c, te_mm)
        if rib and rib[0] - 1e-9 <= r <= rib_end + 1e-9:
            f = lowered(f, c, RIB_H * tri(r, rib[0], r_half))
        if in_ser:
            x_cut = 1 - a_c * tri(r, s0, s_half)
            if x_cut < 1 - 1e-6:
                f = truncated(f, x_cut)
                # drop airfoil points within 0.005 c of the cut: a point 1e-4 c from it made a sliver face (V2 mesh)
                f = [f[0]] + [q for q in f[1:-1] if q[0] < x_cut - 0.005] + [f[-1]]
        if tub and t0 + 1e-9 < r < t1 - 1e-9:
            ramp = min(1.0, (t1 - r) * R / lam)
            dc = 0.5 * TUB_A_C * c * ramp * math.sin(2 * math.pi * (r - t0) * R / lam)
            wires.append(tubercle_section(r * R, c, beta, f, dc))
        else:
            wires.append(section(r * R, c, beta, f))
    return bd.Solid.make_loft(wires, ruled=bool(tub or ser or rib))


def build_custom_prop(n_blades: int = 2, dbeta_deg: float = 0.0, tub: tuple[float, float] | None = None,
                      ser_setting: str | None = None, ser_r0: float | None = None, ser_r1: float | None = None,
                      te_mm: float = TE_NATIVE_MM, rib: tuple[float, float] | None = None, spinner: str = "flat",
                      te_span: tuple[float, float] | None = None):
    """Whole rotor: n_blades (2, 3, 4) copies of custom_blade() at 360/B, hub (16 mm for 4 blades) with the shaft
    bore, and spinner "flat" (plain hub top) or "kingfisher" (kingfisher_spinner() on the hub top)."""
    if n_blades not in (2, 3, 4):
        raise ValueError("n_blades must be 2, 3 or 4")
    if spinner not in ("flat", "kingfisher"):
        raise ValueError("spinner must be 'flat' or 'kingfisher'")
    b1 = custom_blade(dbeta_deg, tub, ser_setting, ser_r0, ser_r1, te_mm, rib, te_span)
    hub_d = HUB_D_4B if n_blades == 4 else HUB_D
    prop = bd.Cylinder(hub_d / 2, HUB_H) - bd.Cylinder(BORE_D / 2, HUB_H)
    for k in range(n_blades):
        prop = prop + (bd.Rotation(0, 0, 360 * k / n_blades) * b1 if k else b1)
    if spinner == "kingfisher":
        prop = prop + bd.Pos(0, 0, HUB_H / 2) * kingfisher_spinner(hub_d)
    return prop


@model(name="da4002_5x3.75_baseline_te04")
def da4002_prop_baseline_te04():
    prop = build_custom_prop(2, 0.0, te_mm=0.4)
    prop.label = "da4002_5x3.75_baseline_te04"
    prop.color = "#d9822b"
    return prop


@model(name="da4002_5x3.75_serrations_STE1_te04")
def da4002_prop_serrations_ste1_te04():
    prop = build_custom_prop(2, 0.0, ser_setting="STE1", te_mm=0.4)
    prop.label = "da4002_5x3.75_serrations_STE1_te04"
    prop.color = "#3a9d5d"
    return prop


@model(name="bio_silent_rotor_v2_3B_p2_STE1_kingfisher")
def bio_silent_rotor_v2():
    prop = build_custom_prop(3, 2.0, tub=(0.15, 0.35), ser_setting="STE1", ser_r0=0.35, ser_r1=0.95, te_mm=0.4,
                             rib=(0.45, 0.95), spinner="kingfisher")
    prop.label = "bio_silent_rotor_v2_3B_p2_STE1_kingfisher"
    prop.color = "#1f6f8b"
    return prop


if __name__ == "__main__":
    da4002_blade()
    da4002_prop()
    da4002_prop_tubercles()
    da4002_blade_serrations()
    da4002_prop_serrations()
    da4002_prop_combo()
    da4002_prop_riblets()
    da4002_prop_combo3()
