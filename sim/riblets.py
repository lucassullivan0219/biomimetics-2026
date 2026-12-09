"""Shark-skin riblets as a drag change on the 2D polar (simulation list item 6; result card in INDEX.md).

Riblets (streamwise micro-grooves) lower TURBULENT skin friction only. BEMT sees them as dCd < 0 on each blade
station: dCd = -DR(s+) * Cf_turb, where Cf_turb is the turbulent skin-friction drag of the section (both sides),
estimated from NeuralFoil boundary layers. Lift is unchanged. Noise is changed only through the operating point
(riblet_compare.py has a separate, speculative wall-pressure case).

Sources (REF; what was read is stated, numbers not re-derived):
- Walsh & Lindemann 1984 (AIAA 84-0347), as quoted by Garcia-Mayoral & Jimenez, "Breakdown of the viscous regime and
  maximum drag reduction in riblet surfaces" (KATnet II 2009 conference PDF, read in full 2026-11-30): "a maximum drag
  reduction of 7-8% for riblet spacings of approximately 15 wall units"; optimum s+ 10-20, sqrt(A_g+) 10.7 +- 1.0;
  "For s+ >~ 10, the drag reduction departs from this linear trend, and eventually turns into a drag increase"
  (k-roughness). Aircraft riblets: s ~ 30-70 um.  -> DR_MAX "high" = 0.08, S_OPT = 15.
- Bliamis, Panagiotou, Vlahostergios, Misirlis & Yakinthos 2024, "Experimental investigation of blade-shaped riblets
  for drag reduction on UAV applications", J. Phys.: Conf. Ser. (abstract only): riblets "can reduce the turbulent
  skin friction drag by up to 8%"; s/h = 2 raises drag (wetted area).
- Pakatchian, Rocha & Li 2023, "Advances in Riblets Design", Appl. Sci. 13(19) 10893 (first ~40 % read): optimum
  s+ ~ 15; Table 1 lists 5 % (Nieuwstadt et al., zero pressure gradient) and 7 % (adverse) -> DR_MAX "low" = 0.05.
- Sareen, Deters, Henry & Selig 2014, "Drag reduction using riblet film applied to airfoils for wind turbines",
  J. Sol. Energy Eng. 136(2) 021007 (read in full): DU 96-W-180 at Re 1.0-1.85e6, 3M V-riblets s = h = 44-150 um,
  film only on the turbulent region (it starts inside the laminar separation bubble "so as not to promote
  transition"); best -4 to -5 % airfoil drag; wrong size up to +6 % (text) / +10-12 % (conclusions).

Mapping (every step is an assumption, AI possible unless noted):
1. Friction from NeuralFoil BL (32 stations per side, x/c 0.016-0.984): turbulent stations (x > transition x/c)
   use Ludwieg-Tillmann Cf, laminar stations the XFOIL laminar closure (Drela & Giles 1987). Section friction drag
   Cf_sec = sum over both sides of (ue/V)^2 Cf dx. The first 1.6 % of chord is left out (laminar, not riblet-able).
2. "ideal" mode: DR = DR_MAX on every turbulent station (as if s+ were optimal everywhere). Upper bound.
3. "fixed" mode: one riblet spacing s (mm) on the whole blade; local s+ = (s/c) Re (ue/V) sqrt(Cf_fp/2), where
   Cf_fp = 0.0592 Re_x^-0.2 (Re_x = Re (ue/V) x/c) is the turbulent FLAT-PLATE skin friction (correction card
   BIO-20261210-0428; before, s+ used the Ludwieg-Tillmann Cf of the NeuralFoil station, which is ~0 in the separated
   suction-side layer of this rotor and gave s+ 0-15, i.e. an "optimal" groove that the flow never sees). With
   Cf_fp the 300 um grooves sit at s+ ~ 20-54 on r/R >= 0.42 (> 30, drag-increasing, on r/R >= 0.66), and the
   suction side is mostly laminar or separated, so the riblet effect stays ~0 either way. The friction that DR acts
   on (tau below) still uses the station's own Cf. Then
   DR(s+) = DR_MAX x (2 - x), x = s+/S_OPT, floored at -DR_MAX (drag increase for x > 2). The parabola only copies
   the literature shape (linear rise, optimum ~15, loss of benefit and then drag increase); its zero at s+ = 30 is
   our choice.
4. Laminar stations: DR = 0 (no turbulent near-wall cycle to act on; Sareen et al. keep riblets off laminar flow).
   Riblet effects on transition and on laminar separation bubbles (reported both ways: Han et al. NACA 0012 at
   Re 1.7e4 / 3.6e4 -4 % / -16 %, only as quoted by Sareen et al., who say it may be bubble shrinkage; LES on a flat
   plate, Kushwaha et al. arXiv:2505.12818, abstract only: small riblets delay transition, large ones trigger it)
   are NOT modelled.
6. CAD riblets (cad/da4002_prop.py, da4002_prop_riblets / _combo3): s 0.30 mm, depth 0.15 mm, suction side only,
   x/c 0.40-0.85, r/R 0.45-0.95; modelled as "fixed" mode limited to that band (RIB_CAD below). The serration
   thickening and the tubercles do not change the riblet BL table (base SDA1075 used everywhere).
5. "all_friction" check (not physical): DR_MAX applied to laminar friction too. Shows the most riblets could ever do
   if they acted on every bit of skin friction.
"""
from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path
from typing import Callable

import numpy as np

DR_MAX = {"low": 0.05, "high": 0.08}  # turbulent skin-friction reduction at the optimum (sources above)
S_OPT = 15.0  # optimum s+ (Walsh & Lindemann via Garcia-Mayoral & Jimenez; Pakatchian et al.)
NU = 1.5e-5  # m^2/s, as in noise.py
RIB_CAD = {"s_um": 300.0, "h_um": 150.0, "r0": 0.45, "r1": 0.95, "x0": 0.40, "x1": 0.85, "sides": ("upper",)}


def cf_flat_plate(re_x):
    """Turbulent flat-plate local skin friction, Cf = 0.0592 Re_x^-0.2 (Prandtl 1/7-power law), used for s+ only."""
    return 0.0592 * np.maximum(np.asarray(re_x, float), 1e3) ** -0.2


def cf_turb_lt(H, re_th):
    """Ludwieg & Tillmann 1949 turbulent skin friction."""
    return 0.246 * 10 ** (-0.678 * H) * np.maximum(re_th, 10.0) ** -0.268


def cf_lam_xfoil(H, re_th):
    """XFOIL laminar skin-friction closure (Drela & Giles 1987)."""
    H = np.maximum(H, 1.05)
    a = np.where(H < 5.5, -0.07 + 0.0727 * (5.5 - H) ** 3 / (H + 1), -0.07 + 0.015 * (1 - 1 / (H - 4.5)) ** 2)
    return 2 * a / np.maximum(re_th, 1.0)


def bl_table(coords: np.ndarray, cache, n_crit: float = 3.0) -> dict:
    """NeuralFoil BL on (alpha, log10 Re): per side and station ue/V, Cf, turbulent flag; cached as npz."""
    import neuralfoil as nf

    cache = Path(cache)
    if cache.exists():
        return dict(np.load(cache))
    alpha = np.arange(-6.0, 20.01, 1.0)
    lre = np.log10(np.geomspace(5e3, 2e5, 14))
    A, L = np.meshgrid(alpha, lre, indexing="ij")
    o = nf.get_aero_from_coordinates(coordinates=coords, alpha=A.ravel(), Re=10 ** L.ravel(), n_crit=n_crit,
                                     model_size="large")
    x = np.asarray(nf.bl_x_points)
    re = 10 ** L.ravel()
    d = {"alpha": alpha, "lre": lre, "x": x, "cd": np.asarray(o["CD"]).reshape(A.shape)}
    for side, xt in (("upper", "Top_Xtr"), ("lower", "Bot_Xtr")):
        th = np.stack([np.asarray(o[f"{side}_bl_theta_{i}"]) for i in range(32)], axis=1)
        H = np.stack([np.asarray(o[f"{side}_bl_H_{i}"]) for i in range(32)], axis=1)
        ue = np.abs(np.stack([np.asarray(o[f"{side}_bl_ue/vinf_{i}"]) for i in range(32)], axis=1))
        xtr = np.asarray(o[xt])
        re_th = ue * th * re[:, None]
        turb = x[None, :] > xtr[:, None]
        cf = np.where(turb, cf_turb_lt(H, re_th), cf_lam_xfoil(H, re_th))
        cf = np.maximum(cf, 0.0)  # separated laminar stations: no negative friction drag counted
        shp = A.shape + (32,)
        d[f"{side}_ue"], d[f"{side}_cf"], d[f"{side}_turb"] = ue.reshape(shp), cf.reshape(shp), turb.reshape(shp)
        d[f"{side}_xtr"] = xtr.reshape(A.shape)
    cache.parent.mkdir(parents=True, exist_ok=True)
    np.savez(cache, **d)
    return d


def dr_of_splus(splus, dr_max: float, s_opt: float = S_OPT):
    x = np.asarray(splus) / s_opt
    return np.maximum(dr_max * x * (2 - x), -dr_max)


class RibletSection:
    """Section friction and riblet drag change at (alpha, Re), bilinear in (alpha, log10 Re) on the BL table."""

    def __init__(self, table: dict):
        self.t = table
        self.dx = np.full(32, 1 / 32)

    def _w(self, alpha_deg: float, re: float):
        a, lr = self.t["alpha"], self.t["lre"]
        ai = float(np.clip(alpha_deg, a[0], a[-1]))
        li = float(np.clip(np.log10(max(re, 1.0)), lr[0], lr[-1]))
        i = min(int(np.searchsorted(a, ai) - 1), len(a) - 2)
        j = min(int(np.searchsorted(lr, li) - 1), len(lr) - 2)
        i, j = max(i, 0), max(j, 0)
        fa = (ai - a[i]) / (a[i + 1] - a[i])
        fl = (li - lr[j]) / (lr[j + 1] - lr[j])
        return [(i, j, (1 - fa) * (1 - fl)), (i + 1, j, fa * (1 - fl)), (i, j + 1, (1 - fa) * fl), (i + 1, j + 1, fa * fl)]

    def evaluate(self, alpha_deg: float, re: float, mode: str, dr_max: float, s_over_c: float = 0.0,
                 x0: float = 0.0, x1: float = 1.0, sides: tuple = ("upper", "lower")) -> dict:
        """Returns friction drag (turbulent, laminar), dCd (negative = less drag) and mean s+ on turbulent stations.
        Each corner of the table is evaluated with the station-wise rule and the results are interpolated.
        x0..x1 and sides limit where riblets act (CAD grooves: upper side, x/c 0.40-0.85); cf_turb and cf_lam
        always cover the whole section."""
        xs = self.t["x"]
        band = (xs >= x0) & (xs <= x1)
        out = {"cf_turb": 0.0, "cf_lam": 0.0, "dcd": 0.0, "splus_w": 0.0, "turb_w": 0.0}
        for i, j, w in self._w(alpha_deg, re):
            for side in ("upper", "lower"):
                ue, cf, turb = (self.t[f"{side}_{k}"][i, j] for k in ("ue", "cf", "turb"))
                tau = ue**2 * cf * self.dx
                ft, fl = float(np.sum(tau[turb])), float(np.sum(tau[~turb]))
                out["cf_turb"] += w * ft
                out["cf_lam"] += w * fl
                if side not in sides:
                    continue
                turb = turb & band
                ft, fl = float(np.sum(tau[turb])), float(np.sum(tau[~turb & band]))
                if mode == "ideal":
                    out["dcd"] -= w * dr_max * ft
                elif mode == "all_friction":
                    out["dcd"] -= w * dr_max * (ft + fl)
                elif mode == "fixed":
                    # s+ uses the actual Re (not the table node) so the wall unit matches the station's speed
                    splus = s_over_c * re * ue * np.sqrt(cf_flat_plate(re * ue * xs) / 2)
                    dr = np.where(turb, dr_of_splus(splus, dr_max), 0.0)
                    out["dcd"] -= w * float(np.sum(dr * tau))
                    if turb.any():
                        out["splus_w"] += w * float(np.sum(splus[turb] * tau[turb]))
                        out["turb_w"] += w * ft
                elif mode != "none":
                    raise ValueError(mode)
        out["splus_mean"] = out["splus_w"] / out["turb_w"] if out["turb_w"] > 0 else float("nan")
        return out

    def wall_units(self, alpha_deg: float, re: float, chord_m: float, side: str = "upper") -> dict:
        """Viscous length nu/u_tau (um) on the turbulent stations of one side, at the nearest table node."""
        (i, j, _), *_ = sorted(self._w(alpha_deg, re), key=lambda q: -q[2])
        ue, cf, turb = (self.t[f"{side}_{k}"][i, j] for k in ("ue", "cf", "turb"))
        W = re * NU / chord_m
        ut = ue * W * np.sqrt(cf_flat_plate(re * ue * self.t["x"]) / 2)
        lv = NU / np.maximum(ut, 1e-9) * 1e6
        return {"x": self.t["x"][turb].tolist(), "l_visc_um": lv[turb].tolist(),
                "xtr": float(self.t[f"{side}_xtr"][i, j])}


@dataclass
class RibletPolar:
    """Polar wrapper: Cd + dCd from riblets (Cl unchanged). One instance per blade station (s/c differs)."""

    base: Callable[[float, float], tuple[float, float]]
    sec: RibletSection
    mode: str
    dr_max: float
    s_over_c: float = 0.0
    x0: float = 0.0
    x1: float = 1.0
    sides: tuple = ("upper", "lower")

    def __call__(self, alpha_deg: float, re: float) -> tuple[float, float]:
        cl, cd = self.base(alpha_deg, re)
        d = self.sec.evaluate(alpha_deg, re, self.mode, self.dr_max, self.s_over_c, self.x0, self.x1, self.sides)["dcd"]
        return cl, max(cd + d, 1e-4)
