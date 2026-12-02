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


if __name__ == "__main__":
    da4002_blade()
    da4002_prop()
    da4002_prop_tubercles()
    da4002_blade_serrations()
    da4002_prop_serrations()
    da4002_prop_combo()
    da4002_prop_riblets()
    da4002_prop_combo3()
