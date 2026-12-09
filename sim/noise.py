"""Rotor noise from a BEMT solution: BPM airfoil self-noise per blade element, a serration correction, Gutin tones.

Broadband (per blade element, 1/3-octave bands, summed over elements, blades and rotor azimuth):
  Brooks, Pope & Marcolini 1989, "Airfoil self-noise and prediction", NASA RP-1218,
  https://ntrs.nasa.gov/citations/19890016302 (REF). The report's Section 3 boundary-layer equations were read
  (OCR text, pp. 8-14); the Section 5 prediction equations could NOT be read from the PDF in this session, so the
  constants below are taken from the open-source Apache-2.0 implementation of RP-1218 in OpenFAST's AeroAcoustics
  module (modules/aerodyn/src/AeroAcoustics.f90, fetched 2026-11-30, which cites the RP-1218 equation numbers),
  and the Section 3 constants were checked against the OCR text. Sources included:
  - TBL-TE (pressure side, suction side, angle-of-attack part; Eqs. 25-49 as cited in OpenFAST),
  - LBL-VS laminar vortex shedding (Eqs. 53-60),
  - TE bluntness vortex shedding (Eqs. 70-82, plain RP-1218 form; OpenFAST's extra G5 normalisation is NOT used),
  - tip vortex noise, rounded tip (Eqs. 61-65; alpha' = alpha at the tip station, an assumption).
  Directivity: RP-1218 Appendix B, Eqs. B1 (Dh) and B2 (Dl), convection Mach 0.8 M.

Serrations (TBL-TE only, on the serrated span): ratio of serrated to straight-edge far-field PSD
  R(f) = sum_m |a_m|^2 / (1 + (2 pi m l_y / lambda)^2),
  a_m = (e^{i m pi/2}/2) sinc(k1 h - m pi/2) + (e^{-i m pi/2}/2) sinc(k1 h + m pi/2),  k1 = omega / U_c,
  l_y = b_c U_c / omega (Corcos-type spanwise correlation length).
  a_m and l_y are Lyu, Azarpeyvand & Sinayoko 2016 (JFM 793, arXiv:1508.02276, Eq. 2.58 and Sec. 2.4, first half
  of the paper read; h = HALF the root-to-tip length, sigma = 4h/lambda). Keeping only the k2 dependence of the
  Corcos wall-pressure spectrum and dropping the k2 dependence of Amiet's response function L is our
  simplification (AI possible). Its high-frequency limit is 10 log10(1 + (b_c sigma)^2), the form of Lyu's
  "k1 h_e -> 2.1 sigma" result. b_c = 2.1 (Lyu), U_c = 0.7 U (common value; Lyu's value not read: AI possible).
  The correction can only lower noise; measured high-frequency increases (misaligned teeth) are not modelled.

Tonal (thrust and torque, steady loading only): Gutin 1936 far-field harmonic formula in SI form,
  p_rms,m = m B Omega / (2 sqrt2 pi c0 d) * | -T cos(theta) + Q c0 / (Omega Re^2) | * J_mB(m B Omega Re sin(theta) / c0),
  Re = 0.8 R, theta from the forward rotor axis (thrust direction). Unsteady loading (inflow turbulence, ground,
  motor) and thickness noise are NOT modelled, so tones are a lower bound (AI likely).

Alternative TBL-TE model (NoiseOptions(te_model="amiet"), card BIO-20261130-1854):
  Amiet 1976 trailing-edge theory, main scattering term of Roger & Moreau 2005 (JSV 286), far-field form as written in
  Rottmayer et al. 2023 (arXiv:2301.13047, Eqs. 10, 12; read 2026-11-30):
    S_pp = (w b x3 / (2 pi c0 S0^2))^2 (L/2) |I|^2 l_y Phi_pp, band p^2 = S_pp dw, S0^2 = x1^2 + beta^2 (x2^2 + x3^2).
  The radiation integral I (B, C, K, mu, kappa, E*) is written from memory of Roger & Moreau 2005 (original NOT read,
  k2 = 0, no back-scattering correction): AI likely. l_y = b_c U_c / w (Corcos), b_c 2.1, U_c 0.7 U (as above).
  Wall-pressure spectra Phi_pp from Rozenberg et al. 2012 (default, includes the pressure gradient) or Goody 2004, both
  as restated in Hu 2017 (AIAA 2017-3203, Eqs. 1-2, read via the DLR eLib PDF) and Rottmayer 2023 Eq. 11 (Rozenberg);
  Hu's tau_w scaling is used, not Rozenberg's tau_max. Clauser beta clipped to [-0.49, 20] (our choice).
  Shape-factor cap (NoiseOptions.h_cap, default H_CAP = 2.6; correction card BIO-20261210-0428): the NeuralFoil
  suction side of this 5-inch rotor (Re 2.7e3-2.3e4) has H 3-11 at the TE, i.e. a separated boundary layer. With the
  local tau_w from Ludwieg-Tillmann, Cf ~ 10^(-0.678 H) -> 0 there and the Rozenberg spectrum, which scales with
  tau_w^2, collapses (-50 dB from alpha 4 to 12 deg), so more separation looked quieter and the speed exponent of the
  TE source came out ~11.5 instead of ~5. Rozenberg's model is calibrated on attached adverse-pressure-gradient
  layers and uses tau_max, not tau_w (Pargal, Yuan & Moreau, arXiv:2310.07172, Sec. 5). H is therefore capped at
  h_cap in the whole TE calculation (theta kept, so dstar and delta use the capped H). h_cap = 0 restores the old
  behaviour (legacy comparison only). rotor_noise reports h_cap_frac and beta_clip_frac (share of turbulent TE sides
  where the cap or the beta clip was active). The model choice (Amiet + H cap as the main model, BPM TBL-TE on
  NeuralFoil boundary layers as the second track) followed a gate on Li 2018 Fig. 8 and the speed exponent
  (noise_amiet_valid.py).
  Boundary layer at the TE (x/c 0.984) from NeuralFoil (theta, H, ue/V, transition x/c; d(ue)/dx from a linear fit of
  the last four BL stations), Cf from Ludwieg & Tillmann 1949, delta from Green's correlation as in XFOIL. A side with
  transition at x/c >= 0.98 is laminar at the TE and gives no TBL-TE noise (our rule; LBL-VS still from BPM).
  Check (noise_amiet_valid.py): NACA 0012, Re 1.45e6, tripped, 0 deg: Amiet + Goody OASPL 72.8 dB vs BPM 73.4 dB, bands
  within -6/+10 dB (Amiet flatter at high frequency). A port of OpenFAST's TNO-Blake model was tried first and gave
  levels ~30 dB below BPM on the same case, so it was dropped (bug in our port or in the inputs, not traced).

Leading-edge turbulence-interaction noise (optional, NoiseOptions(le_tu > 0); sensitivity analysis only, card
  BIO-20261210-0052). Off by default, so every result above is unchanged.
  Amiet 1975 (J. Sound Vib. 41, 407) far field of an airfoil in homogeneous isotropic turbulence, in the form
    S_pp(x, w) = (rho w b x3 / (c0 S0^2))^2 pi U d |L|^2 Phi_ww(w/U, k2),  k2 = w x2 / (c0 S0),  d = half span,
  one-sided band p^2 = 2 * int S_pp dw. |L|^2: Amiet's high-frequency form (1/pi^2) 2 / ((K1b + beta^2 mu_b) Th1)
  |E*(2 Th1)|^2, Th1 = mu_b (1 - x1/S0), for mu_b = K1b M / beta^2 > pi/4; below it a Sears-type
  1 / (beta^2 (1 + 2 pi K1b / beta^2)) (written from memory of the standard form: AI likely; Amiet 1975 not read).
  Phi_ww: von Karman, as written in Lyu & Azarpeyvand 2017 (JFM 826, arXiv:1706.04509, Eqs. 3.1-3.2, read
  2026-12-10): Phi = 4 u'^2 / (9 pi ke^2) (k1^2 + k2^2)/ke^2 / (1 + (k1^2 + k2^2)/ke^2)^(7/3),
  ke = sqrt(pi) Gamma(5/6) / (Lambda Gamma(1/3)). u' = le_u, a fixed ambient turbulence velocity in m/s, the same
  at every element (hover: the turbulence is a property of the air, not of the blade speed; OpenFAST's user-TI
  branch also uses a fixed u' = TI x mean wind speed, AeroAcoustics.f90). Before 2026-12-11 u' = Tu x W was used,
  which made u' grow with the local blade speed (correction card BIO-20261210-0428). Lambda = le_scale (m).
  Check against Narayanan et al. 2015 (Phys. Fluids 27, 025109) Fig. 4 Amiet curve (flat plate c 0.15 m, span 0.45 m,
  U 60 m/s, Tu 2.5 %, Lambda 6 mm, 1.2 m overhead): same peak and dip frequencies, our level 3-4 dB lower (not traced).
  Sinusoidal leading edge (tubercles) on a station (Station.le_h = HALF peak-to-peak amplitude h, i.e. Chaitanya's h
  in LE = h sin(2 pi x / lambda); callers pass 0.5 * A_c * c because Hansen's A is peak-to-peak; le_lam =
  wavelength): reduction
  dPWL(f) = 10 log10(St_h) + 10 dB, St_h = f h / U, the upper limit at the optimum wavelength lambda = 4 Lambda_t
  (Chaitanya et al. 2017, JFM 818, Sec. 4.1, read 2026-12-10), minus a coherence penalty 10 log10(coth(x/2)/coth(2))
  for x = lambda / Lambda_t < 4, the infinite-span sum of Chaitanya's Eq. 4.6; Lambda_t = Lambda / 2 (isotropic,
  as in their Sec. 3.5). Never below 0 dB (no increase modelled). The penalty mapping and its use on a rotating
  blade are our simplifications (AI possible). The reduction is capped at LE_RED_MAX = 12 dB (the largest broadband
  reductions measured for single-wavelength tubercles are ~10-12 dB; the 10 log10(St_h) + 10 law is an upper bound).

Bluntness on serrated stations (NoiseOptions.blunt_serr_db): the serration factor is applied to TBL-TE only. Whether
  serrations also change the 0.4 mm TE bluntness tone is not known for this size, so results for a thickened serrated
  TE are given for three scenarios: blunt_serr_db = -10 (teeth break up the shedding), 0 (no effect, default), +2.5
  (slightly louder). Not anchored by any measurement (AI possible).

Simplifications: hover or axial flight only; no Doppler shift between rotating source and observer; elements
compact; incoherent sum; free field; air at 15 C (c0 343 m/s).
"""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
from scipy.special import jv

C0 = 343.0
NU = 1.48e-5
P_REF = 2e-5
STALL = 12.5  # deg, alpha* beyond which BPM uses the separated-flow branch (RP-1218: 12.5 deg)
H_CAP = 2.6  # shape-factor cap for the Amiet/Rozenberg TE source (see the docstring)
LE_RED_MAX = 12.0  # dB, cap of the tubercle LE-noise reduction
BLUNT_SCENARIOS = (-10.0, 0.0, 2.5)  # dB on the bluntness source of serrated stations (G2 range)
FREQ = np.array([100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000,
                 5000, 6300, 8000, 10000, 12500, 16000, 20000], dtype=float)  # 1/3-octave centres, Hz


def _lg(x):
    return np.log10(np.maximum(x, 1e-30))


def a_weight(f: np.ndarray) -> np.ndarray:
    """IEC 61672 A-weighting in dB."""
    f2 = np.asarray(f, float) ** 2
    ra = (12194**2 * f2**2) / ((f2 + 20.6**2) * np.sqrt((f2 + 107.7**2) * (f2 + 737.9**2)) * (f2 + 12194**2))
    return 20 * np.log10(ra) + 2.0


def dbsum(spl, axis=None):
    return 10 * np.log10(np.sum(10 ** (np.asarray(spl) / 10), axis=axis))


# ---------- BPM pieces ----------

def bl_thickness_bpm(c: float, rc: float, alpha: float, tripped: bool = False) -> tuple[float, float, float]:
    """RP-1218 Eqs. 2-3, 5-6, 8-9, 12, 15: (delta_p, dstar_s, dstar_p) in m."""
    lr = np.log10(rc)
    if tripped:
        d0 = 10 ** (1.892 - 0.9045 * lr + 0.0596 * lr**2) * c
        ds0 = (0.0601 * rc**-0.114 if rc <= 3e5 else 10 ** (3.411 - 1.5397 * lr + 0.1059 * lr**2)) * c
    else:
        d0 = 10 ** (1.6569 - 0.9045 * lr + 0.0596 * lr**2) * c
        ds0 = 10 ** (3.0187 - 1.5397 * lr + 0.1059 * lr**2) * c
    a = abs(alpha)
    dp = 10 ** (-0.04175 * a + 0.00106 * a**2) * d0
    dsp = 10 ** (-0.0432 * a + 0.00113 * a**2) * ds0
    if tripped:
        dss = (10 ** (0.0679 * a) if a <= 5 else 0.381 * 10 ** (0.1516 * a) if a <= STALL else 14.296 * 10 ** (0.0258 * a)) * ds0
    else:
        dss = (10 ** (0.0679 * a) if a <= 7.5 else 0.0162 * 10 ** (0.3066 * a) if a <= STALL else 52.42 * 10 ** (0.0258 * a)) * ds0
    return dp, dss, dsp


def _amin(a):
    x = np.abs(a)
    return np.where(x <= 0.204, np.sqrt(np.maximum(67.552 - 886.788 * x**2, 0)) - 8.219,
                    np.where(x <= 0.244, -32.665 * x + 3.981, -142.795 * x**3 + 103.656 * x**2 - 57.757 * x + 6.006))


def _amax(a):
    x = np.abs(a)
    return np.where(x <= 0.13, np.sqrt(np.maximum(67.552 - 886.788 * x**2, 0)) - 8.219,
                    np.where(x <= 0.321, -15.901 * x + 1.098, -4.669 * x**3 + 3.491 * x**2 - 16.699 * x + 1.149))


def _bmin(b):
    x = np.abs(b)
    return np.where(x <= 0.13, np.sqrt(np.maximum(16.888 - 886.788 * x**2, 0)) - 4.109,
                    np.where(x <= 0.145, -83.607 * x + 8.138, -817.81 * x**3 + 355.21 * x**2 - 135.024 * x + 10.619))


def _bmax(b):
    x = np.abs(b)
    return np.where(x <= 0.1, np.sqrt(np.maximum(16.888 - 886.788 * x**2, 0)) - 4.109,
                    np.where(x <= 0.187, -31.313 * x + 1.854, -80.541 * x**3 + 44.174 * x**2 - 39.381 * x + 2.344))


def _a0(rc):
    return 0.57 if rc < 9.52e4 else (-9.57e-13 * (rc - 8.57e5) ** 2 + 1.13 if rc < 8.57e5 else 1.13)


def tblte(f, alpha, c, U, L, dp, dss, dsp, allow_sep: bool = True):
    """Directivity-free TBL-TE spectra (dB at r = 1 m with D = 1). Returns (spl_p, spl_s, spl_a, separated)."""
    M = U / C0
    rc = U * c / NU
    st1 = 0.02 * M**-0.6
    st2 = st1 if alpha <= 1.333 else (st1 * 10 ** (0.0054 * (alpha - 1.333) ** 2) if alpha <= STALL else 4.72 * st1)
    st1p = (st1 + st2) / 2
    a0, a02 = _a0(rc), _a0(3 * rc)
    ara0 = (20 + _amin(a0)) / (_amin(a0) - _amax(a0))
    ara02 = (20 + _amin(a02)) / (_amin(a02) - _amax(a02))
    b0 = 0.30 if rc < 9.52e4 else (-4.48e-13 * (rc - 8.57e5) ** 2 + 0.56 if rc < 8.57e5 else 0.56)
    brb0 = (20 + _bmin(b0)) / (_bmin(b0) - _bmax(b0))
    k1 = -4.31 * np.log10(rc) + 156.3 if rc < 2.47e5 else (-9.0 * np.log10(rc) + 181.6 if rc <= 8e5 else 128.5)
    rdp = dsp * U / NU
    dk1 = -alpha * (5.29 - 1.43 * np.log10(rdp)) if rdp <= 5000 else 0.0
    gam, bet = 27.094 * M + 3.31, 72.650 * M + 10.74
    gam0, bet0 = 23.430 * M + 4.651, -34.190 * M - 13.820
    if alpha <= gam0 - gam:
        k2 = -1000.0
    elif alpha <= gam0 + gam:
        k2 = np.sqrt(max(bet**2 - (bet / gam) ** 2 * (alpha - gam0) ** 2, 0)) + bet0
    else:
        k2 = -12.0
    k2 += k1
    sep = (alpha >= gam0 or alpha > STALL) and allow_sep
    stp = f * dsp / U
    sts = f * dss / U
    sc_p = 10 * _lg(dsp * M**5 * L)
    sc_s = 10 * _lg(dss * M**5 * L)
    if not sep:
        A = _lg(stp / st1)
        spl_p = _amin(A) + ara0 * (_amax(A) - _amin(A)) + k1 - 3 + sc_p + dk1
        A = _lg(sts / st1p)
        spl_s = _amin(A) + ara0 * (_amax(A) - _amin(A)) + k1 - 3 + sc_s
        B = _lg(sts / st2)
        spl_a = _bmin(B) + brb0 * (_bmax(B) - _bmin(B)) + k2 + sc_s
    else:
        spl_p = np.full_like(f, -100.0)
        spl_s = np.full_like(f, -100.0)
        B = _lg(sts / st2)
        spl_a = _amin(B) + ara02 * (_amax(B) - _amin(B)) + k2 + sc_s
    return np.maximum(spl_p, -100), np.maximum(spl_s, -100), np.maximum(spl_a, -100), sep


def lblvs(f, alpha, c, U, L, dp):
    M = U / C0
    rc = U * c / NU
    st1p = 0.18 if rc <= 1.3e5 else (0.001756 * rc**0.3931 if rc <= 4e5 else 0.28)
    stpk = 10 ** (-0.04 * alpha) * st1p
    rc0 = 10 ** (0.215 * alpha + 4.978) if alpha <= 3 else 10 ** (0.120 * alpha + 5.263)
    d = rc / rc0
    ld = np.log10(d)
    if d <= 0.3237:
        g2 = 77.852 * ld + 15.328
    elif d <= 0.5689:
        g2 = 65.188 * ld + 9.125
    elif d <= 1.7579:
        g2 = -114.052 * ld**2
    elif d <= 3.0889:
        g2 = -65.188 * ld + 9.125
    else:
        g2 = -77.852 * ld + 15.328
    g3 = 171.04 - 3.03 * alpha
    e = f * dp / U / stpk
    le = _lg(e)
    g1 = np.where(e <= 0.5974, 39.8 * le - 11.12,
         np.where(e <= 0.8545, 98.409 * le + 2.0,
         np.where(e <= 1.17, -5.076 + np.sqrt(np.maximum(2.484 - 506.25 * le**2, 0)),
         np.where(e <= 1.674, -98.409 * le + 2.0, -39.8 * le - 11.12))))
    return g1 + g2 + g3 + 10 * _lg(dp * M**5 * L)


def _g5(hd, eta):
    mu = 0.1211 if hd < 0.25 else (-0.2175 * hd + 0.1755 if hd <= 0.62 else (-0.0308 * hd + 0.0596 if hd < 1.15 else 0.0242))
    if hd <= 0.02:
        m = 0.0
    elif hd < 0.5:
        m = 68.724 * hd - 1.35
    elif hd <= 0.62:
        m = 308.475 * hd - 121.23
    elif hd <= 1.15:
        m = 224.811 * hd - 69.354
    elif hd < 1.2:
        m = 1583.28 * hd - 1631.592
    else:
        m = 268.344
    m = max(m, 0.0)
    eta0 = -np.sqrt((m * m * mu**4) / (6.25 + m * m * mu * mu))
    k = 2.5 * np.sqrt(max(1 - (eta0 / mu) ** 2, 0)) - 2.5 - m * eta0
    return np.where(eta <= eta0, m * eta + k,
           np.where(eta <= 0, 2.5 * np.sqrt(np.maximum(1 - (eta / mu) ** 2, 0)) - 2.5,
           np.where(eta <= 0.03615995, np.sqrt(np.maximum(1.5625 - 1194.99 * eta**2, 0)) - 1.25, -155.543 * eta + 4.375)))


def blunt(f, c, U, L, h, psi, dss, dsp):
    M = U / C0
    dav = (dss + dsp) / 2
    hd = h / dav
    dh = 1 / hd
    stpk = (0.212 - 0.0045 * psi) / (1 + 0.235 * dh - 0.0132 * dh**2) if hd >= 0.2 else 0.1 * hd + 0.095 - 0.00243 * psi
    g4 = 17.5 * np.log10(hd) + 157.5 - 1.114 * psi if hd <= 5 else 169.7 - 1.114 * psi
    eta = _lg(f * h / U / stpk)
    g514 = _g5(hd, eta)
    hdp = 6.724 * hd**2 - 4.019 * hd + 1.107
    g50 = _g5(hdp, eta)
    g5 = np.minimum(g50 + 0.0714 * psi * (g514 - g50), 0.0)
    return g4 + g5 + 10 * _lg(M**5.5 * h * L)


def tip(f, alpha_tip, c, U):
    M = U / C0
    a = abs(alpha_tip)
    l = 0.008 * a * c  # rounded tip, Eq. 63
    if l <= 0:
        return np.full_like(f, -100.0)
    mm = (1 + 0.036 * a) * M
    um = mm * C0
    return 126 - 30.5 * (_lg(f * l / um) + 0.3) ** 2 + 10 * _lg(M**2 * mm**3 * l**2)


def d_high(theta, phi, M):
    mc = 0.8 * M
    return 2 * np.sin(theta / 2) ** 2 * np.sin(phi) ** 2 / ((1 + M * np.cos(theta)) * (1 + (M - mc) * np.cos(theta)) ** 2)


def d_low(theta, phi, M):
    return (np.sin(theta) * np.sin(phi)) ** 2 / (1 + M * np.cos(theta)) ** 4


def serration_ratio(f, U, h, lam, uc_frac=0.7, b_c=2.1, m_max=60):
    """PSD ratio serrated / straight (<= 1). h = half root-to-tip length, lam = wavelength (m)."""
    if h <= 0:
        return np.ones_like(f)
    uc = uc_frac * U
    w = 2 * np.pi * np.asarray(f, float)
    k1h = w / uc * h
    ly = b_c * uc / w
    m = np.arange(-m_max, m_max + 1)[:, None]
    x1 = k1h[None, :] - m * np.pi / 2
    x2 = k1h[None, :] + m * np.pi / 2
    am = 0.5 * np.exp(1j * m * np.pi / 2) * np.sinc(x1 / np.pi) + 0.5 * np.exp(-1j * m * np.pi / 2) * np.sinc(x2 / np.pi)
    wgt = 1 / (1 + (2 * np.pi * m * ly[None, :] / lam) ** 2)
    return np.sum(np.abs(am) ** 2 * wgt, axis=0)


# ---------- rotor assembly ----------

@dataclass
class Station:
    """Acoustic data per blade station that the BEMT solution does not carry."""

    h_te: float  # TE thickness, m
    psi: float  # TE solid angle, deg
    serr_h: float = 0.0  # serration half root-to-tip length, m (0 = straight edge)
    serr_lam: float = 0.0  # serration wavelength, m
    lblvs: bool = True  # keep laminar vortex shedding on this station
    chord_factor: float = 1.0  # mean chord / original chord (teeth cut into the chord)
    le_h: float = 0.0  # leading-edge tubercle amplitude A (half peak-to-peak), m (0 = straight LE)
    le_lam: float = 0.0  # leading-edge tubercle wavelength, m


@dataclass
class NoiseOptions:
    bl: str = "bpm"  # "bpm" untripped, "bpm_tripped", "neuralfoil" (needs bl_fn)
    alpha_ref: str = "a0"  # "a0": alpha* = alpha - alpha0 (cambered SDA1075); "geo": alpha* = alpha
    uc_frac: float = 0.7
    b_c: float = 2.1
    n_az: int = 24
    harmonics: int = 10
    tip: bool = True
    allow_sep: bool = True  # False: never use BPM's separated-flow branch (diagnostic, BIO card on the mismatch)
    bl_fn: object = field(default=None, repr=False)  # (alpha_deg, re) -> (delta_p/c, dstar_s/c, dstar_p/c)
    te_model: str = "bpm"  # "bpm": BPM TBL-TE; "amiet": Amiet TE theory + wall-pressure model + NeuralFoil TE BL
    wps: str = "rozenberg"  # wall-pressure model for te_model="amiet": "rozenberg" (with pressure gradient) or "goody"
    te_fn: object = field(default=None, repr=False)  # neuralfoil_te_table(...) result, needed for te_model="amiet"
    le_u: float = 0.0  # ambient turbulence velocity u' (m/s) for LE turbulence-interaction noise (0 = off)
    le_scale: float = 0.005  # inflow integral length scale Lambda, m
    h_cap: float = H_CAP  # shape-factor cap in the Amiet TE source (0 = legacy, no cap)
    blunt_serr_db: float = 0.0  # offset on the bluntness source of serrated stations (G2 scenarios)


def observer(dist: float, below_deg: float) -> np.ndarray:
    """Observer position, rotor at origin, axis +z (thrust up), observer below_deg under the disk plane."""
    b = np.radians(below_deg)
    return np.array([dist * np.cos(b), 0.0, -dist * np.sin(b)])


def rotor_noise(sol: dict, rotor, stations: list[Station], obs: np.ndarray, opt: NoiseOptions,
                alpha0=None) -> dict:
    """1/3-octave SPL at the observer from a bemt.solve result. alpha0: function (i, re) -> zero-lift angle."""
    f = FREQ
    R, B = rotor.radius, rotor.n_blades
    els = sol["elements"]
    r = np.array([e["r"] for e in els])
    edges = np.concatenate([[rotor.hub_r_over_R * R if rotor.hub_r_over_R else r[0]], (r[1:] + r[:-1]) / 2, [R]])
    dr = np.diff(edges)
    psi_az = np.linspace(0, 2 * np.pi, opt.n_az, endpoint=False)
    keys = ("tbl_p", "tbl_s", "tbl_a", "tbl_amiet", "lblvs", "blunt", "tip") + (("le",) if opt.le_u > 0 else ())
    p2 = {k: np.zeros_like(f) for k in keys}
    te_info = []
    for i, e in enumerate(els):
        st = stations[i]
        c = rotor.c_over_R[i] * R * st.chord_factor
        U = e["W"]
        re = U * c / NU
        a = e["alpha_deg"] - (alpha0(i, re) if (opt.alpha_ref == "a0" and alpha0) else 0.0)
        a_bpm = max(a, 0.0)  # BPM is for alpha* >= 0 (symmetric NACA 0012 data)
        if opt.bl == "neuralfoil" and opt.bl_fn is not None:
            dp, dss, dsp = (x * c for x in opt.bl_fn(e["alpha_deg"], re))
        else:
            dp, dss, dsp = bl_thickness_bpm(c, re, a_bpm, tripped=(opt.bl == "bpm_tripped"))
        amiet = opt.te_model == "amiet"
        if amiet:
            src = amiet_te_sources(f, U, c, opt.te_fn(e["alpha_deg"], re), opt.wps, opt.uc_frac, opt.b_c,
                                   h_cap=opt.h_cap)
            te_info.append(src["info"])
            sp = ss = sa = np.full_like(f, -100.0)
            sep = False
        else:
            sp, ss, sa, sep = tblte(f, a_bpm, c, U, dr[i], dp, dss, dsp, opt.allow_sep)
        lv = lblvs(f, a_bpm, c, U, dr[i], dp) if st.lblvs else np.full_like(f, -100.0)
        bl = blunt(f, c, U, dr[i], st.h_te, st.psi, dss, dsp)
        if st.serr_h > 0 and opt.blunt_serr_db:
            bl = bl + opt.blunt_serr_db
        ratio = serration_ratio(f, U, st.serr_h, st.serr_lam, opt.uc_frac, opt.b_c) if st.serr_h > 0 else 1.0
        if opt.le_u > 0:
            le_src = amiet_le_sources(f, U, opt.le_u, opt.le_scale)
            le_red = 10 ** (-le_reduction_db(f, U, st.le_h, st.le_lam, opt.le_scale) / 10)
        M = U / C0
        beta = np.radians(rotor.beta_deg[i])
        acc = {k: np.zeros_like(f) for k in p2}
        for ps in psi_az:
            es = np.array([np.cos(ps), np.sin(ps), 0.0])
            et = np.array([-np.sin(ps), np.cos(ps), 0.0])
            ez = np.array([0.0, 0.0, 1.0])
            xc = -np.cos(beta) * et - np.sin(beta) * ez
            zn = -np.sin(beta) * et + np.cos(beta) * ez
            d = obs - r[i] * es
            dist = np.linalg.norm(d)
            dx, dy, dz = d @ xc, d @ es, d @ zn
            th = np.arccos(np.clip(dx / max(np.hypot(dx, dz), 1e-12), -1, 1))
            ph = np.arccos(np.clip(dy / max(np.hypot(dy, dz), 1e-12), -1, 1))
            g_h = 10 * _lg(d_high(th, ph, M) / dist**2)
            g_l = 10 * _lg(d_low(th, ph, M) / dist**2)
            g_te = g_l if sep else g_h
            acc["tbl_p"] += 10 ** ((sp + g_te) / 10) * ratio
            acc["tbl_s"] += 10 ** ((ss + g_te) / 10) * ratio
            acc["tbl_a"] += 10 ** ((sa + g_te) / 10) * ratio
            if amiet:
                acc["tbl_amiet"] += amiet_band_p2(src, U, c, dr[i], dx, dy, dz) / P_REF**2 * ratio
            if opt.le_u > 0:
                acc["le"] += amiet_le_band_p2(le_src, U, c, dr[i], dx, dy, dz) / P_REF**2 * le_red
            acc["lblvs"] += 10 ** ((lv + g_h) / 10)
            acc["blunt"] += 10 ** ((bl + g_h) / 10)
            if opt.tip and i == len(els) - 1:
                acc["tip"] += 10 ** ((tip(f, a_bpm, c, U) + g_h) / 10)
        for k in p2:
            p2[k] += B * acc[k] / opt.n_az
    spl = {k: 10 * _lg(v) for k, v in p2.items()}
    broadband = 10 * _lg(sum(p2.values()))
    # Gutin tones
    omega = sol.get("omega")
    tones = gutin(sol["T"], sol["Q"], omega, R, B, obs, opt.harmonics)
    tonal_band = np.zeros_like(f)
    edges_f = np.concatenate([f / 2 ** (1 / 6), [f[-1] * 2 ** (1 / 6)]])
    for fm, prms in tones:
        j = np.searchsorted(edges_f, fm) - 1
        if 0 <= j < len(f):
            tonal_band[j] += prms**2 / P_REF**2
    spl["tonal"] = 10 * _lg(tonal_band)
    total = 10 * _lg(10 ** (broadband / 10) + tonal_band)
    aw = a_weight(f)
    sides = [s for ti in te_info for s in ti.values() if not s.get("laminar", True)]
    diag = {"h_cap_frac": float(np.mean([s.get("h_capped", False) for s in sides])) if sides else 0.0,
            "beta_clip_frac": float(np.mean([s.get("beta_clipped", False) for s in sides])) if sides else 0.0,
            "n_turb_sides": len(sides)}
    return {
        "freq": f.tolist(), "spl": {k: v.tolist() for k, v in spl.items()}, "broadband": broadband.tolist(),
        "total": total.tolist(),
        "oaspl": float(dbsum(total)), "oaspl_a": float(dbsum(total + aw)),
        "oaspl_broadband_a": float(dbsum(broadband + aw)), "oaspl_tonal_a": float(dbsum(spl["tonal"] + aw)),
        "bpf_tones": [{"f": fm, "spl": float(20 * np.log10(max(p, 1e-30) / P_REF))} for fm, p in tones],
        "source_oaspl_a": {k: float(dbsum(np.asarray(v) + aw)) for k, v in spl.items()},
        "te_info": te_info, "diag": diag,
    }


def gutin(T: float, Q: float, omega: float, R: float, B: int, obs: np.ndarray, harmonics: int = 10):
    """Gutin steady-loading harmonics: list of (frequency Hz, p_rms Pa)."""
    d = float(np.linalg.norm(obs))
    theta = np.arccos(obs[2] / d)  # from the forward (+z, thrust) axis
    re_ = 0.8 * R
    out = []
    for m in range(1, harmonics + 1):
        mb = m * B
        amp = mb * omega / (2 * np.sqrt(2) * np.pi * C0 * d) * abs(-T * np.cos(theta) + Q * C0 / (omega * re_**2))
        out.append((mb * omega / (2 * np.pi), float(amp * abs(jv(mb, mb * omega * re_ * np.sin(theta) / C0)))))
    return out


def te_geometry(coords: np.ndarray) -> tuple[float, float]:
    """(TE thickness / c, TE solid angle in deg) of Selig-format unit-chord coordinates; angle from the last 5 % chord."""
    i = int(np.argmin(coords[:, 0]))
    up, lo = coords[: i + 1][::-1], coords[i:]
    yu = lambda x: np.interp(x, up[:, 0], up[:, 1])
    yl = lambda x: np.interp(x, lo[:, 0], lo[:, 1])
    t = yu(1.0) - yl(1.0)
    su = (yu(1.0) - yu(0.95)) / 0.05
    sl = (yl(1.0) - yl(0.95)) / 0.05
    psi = np.degrees(np.arctan(-su) + np.arctan(sl))
    return float(t), float(max(psi, 0.0))


def neuralfoil_bl(coords: np.ndarray, cache, n_crit: float = 3.0):
    """Boundary-layer thickness at the TE from NeuralFoil (last of its 32 BL stations): returns a function
    (alpha_deg, re) -> (delta_p/c, dstar_s/c, dstar_p/c). dstar = theta * H. NeuralFoil gives no 99 % thickness, so
    delta_p = dstar_p times the BPM untripped ratio delta_p/dstar_p at the same Re and alpha (an assumption)."""
    from pathlib import Path
    from scipy.interpolate import RegularGridInterpolator

    cache = Path(cache)
    alpha = np.arange(-6.0, 25.01, 1.0)
    lre = np.log10(np.geomspace(3e3, 2e5, 12))
    if cache.exists():
        d = np.load(cache)
        ds_s, ds_p = d["ds_s"], d["ds_p"]
    else:
        import neuralfoil as nf

        A, L = np.meshgrid(alpha, lre, indexing="ij")
        o = nf.get_aero_from_coordinates(coordinates=coords, alpha=A.ravel(), Re=10 ** L.ravel(), n_crit=n_crit,
                                         model_size="large")
        ds_s = (np.asarray(o["upper_bl_theta_31"]) * np.asarray(o["upper_bl_H_31"])).reshape(A.shape)
        ds_p = (np.asarray(o["lower_bl_theta_31"]) * np.asarray(o["lower_bl_H_31"])).reshape(A.shape)
        cache.parent.mkdir(parents=True, exist_ok=True)
        np.savez(cache, ds_s=ds_s, ds_p=ds_p)
    kw = dict(bounds_error=False, fill_value=None)
    i_s = RegularGridInterpolator((alpha, lre), ds_s, **kw)
    i_p = RegularGridInterpolator((alpha, lre), ds_p, **kw)

    def fn(a: float, re: float):
        q = np.array([[np.clip(a, alpha[0], alpha[-1]), np.clip(np.log10(re), lre[0], lre[-1])]])
        dss, dsp = float(i_s(q)[0]), float(i_p(q)[0])
        dp_b, _, dsp_b = bl_thickness_bpm(1.0, re, max(a, 0.0))
        return dsp * dp_b / dsp_b, dss, dsp

    return fn


# ---------- Amiet trailing-edge noise with NeuralFoil boundary layers (te_model="amiet") ----------

def neuralfoil_te_table(coords: np.ndarray, cache, n_crit: float = 3.0):
    """NeuralFoil boundary layer at the TE on both sides, tabulated over (alpha, log10 Re).

    Returns a function (alpha_deg, re) -> dict(side -> dict(theta, H, ue, due_dx, xtr)), all per unit chord and
    per unit freestream: theta/c, shape factor H, ue/V at the last BL station (x/c 0.984), d(ue/V)/d(x/c) from a
    linear fit over the last four stations (x/c 0.891-0.984), transition x/c. Upper = suction side, lower = pressure side.
    """
    from pathlib import Path
    from scipy.interpolate import RegularGridInterpolator
    import neuralfoil as nf

    cache = Path(cache)
    alpha = np.arange(-6.0, 25.01, 1.0)
    lre = np.log10(np.geomspace(3e3, 2e5, 12))
    keys = ("theta", "H", "ue", "due_dx", "xtr")
    if cache.exists():
        d = dict(np.load(cache))
    else:
        A, L = np.meshgrid(alpha, lre, indexing="ij")
        o = nf.get_aero_from_coordinates(coordinates=coords, alpha=A.ravel(), Re=10 ** L.ravel(), n_crit=n_crit,
                                         model_size="large")
        xs = np.asarray(nf.bl_x_points)[28:32]
        d = {}
        for side, xt in (("upper", "Top_Xtr"), ("lower", "Bot_Xtr")):
            ue = np.abs(np.stack([np.asarray(o[f"{side}_bl_ue/vinf_{i}"]) for i in range(28, 32)], axis=1))
            slope = np.polyfit(xs, ue.T, 1)[0]
            d[f"{side}_theta"] = np.asarray(o[f"{side}_bl_theta_31"]).reshape(A.shape)
            d[f"{side}_H"] = np.asarray(o[f"{side}_bl_H_31"]).reshape(A.shape)
            d[f"{side}_ue"] = ue[:, -1].reshape(A.shape)
            d[f"{side}_due_dx"] = slope.reshape(A.shape)
            d[f"{side}_xtr"] = np.asarray(o[xt]).reshape(A.shape)
        cache.parent.mkdir(parents=True, exist_ok=True)
        np.savez(cache, **d)
    kw = dict(bounds_error=False, fill_value=None)
    interp = {k: RegularGridInterpolator((alpha, lre), v, **kw) for k, v in d.items()}

    def fn(a: float, re: float):
        q = np.array([[np.clip(a, alpha[0], alpha[-1]), np.clip(np.log10(re), lre[0], lre[-1])]])
        return {s: {k: float(interp[f"{s}_{k}"](q)[0]) for k in keys} for s in ("upper", "lower")}

    return fn


RHO = 1.225
XTR_LAMINAR = 0.98  # transition x/c at or after this -> laminar at the TE: no turbulent wall pressure on that side (our rule)

def fresnel_estar(x):
    """E*(x) = int_0^x exp(-i t) / sqrt(2 pi t) dt = C2(x) - i S2(x), via scipy's Fresnel integrals."""
    from scipy.special import fresnel

    s, c = fresnel(np.sqrt(2 * np.maximum(x, 0) / np.pi))
    return c - 1j * s


def amiet_te_radiation(w, U, Uc, c, x1, x3, S0):
    """|I|^2, Roger & Moreau 2005 main trailing-edge scattering term (k2 = 0), observer (x1 chordwise from the TE,
    x3 normal), S0 = sqrt(x1^2 + beta^2 (x2^2 + x3^2))."""
    M = U / C0
    b2 = 1 - M**2
    b = c / 2
    Kb = w * b / U
    K1b = Kb * U / Uc
    mub = Kb * M / b2
    kapb = mub
    B = K1b + M * mub + kapb
    C = K1b - mub * (x1 / S0 - M)
    I = -np.exp(2j * C) / (1j * C) * ((1 + 1j) * np.exp(-2j * C) * np.sqrt(B / (B - C)) * fresnel_estar(2 * (B - C))
                                     - (1 + 1j) * fresnel_estar(2 * B) + 1)
    return np.abs(I) ** 2


def wps_goody(w, Ue, tau_w, delta, u_tau):
    """Goody 2004 (AIAA J 42(9)), as restated in Hu 2017 AIAA 2017-3203 Eq. 1: Phi(w) [Pa^2 s/rad]."""
    rt = (delta / Ue) / (NU / u_tau**2)
    x = w * delta / Ue
    return tau_w**2 * delta / Ue * 3.0 * x**2 / ((x**0.75 + 0.5) ** 3.7 + (1.1 * rt**-0.57 * x) ** 7)


def wps_rozenberg(w, Ue, tau_w, delta, dstar, theta, dpdx, u_tau):
    """Rozenberg, Robert & Moreau 2012 (AIAA J 50(10)), as restated in Hu 2017 Eq. 2 (tau_w scaling, as Hu uses):
    numerator bracket [4.2 Pi / Delta + 1] placed as in the original model form (Hu's PDF text was garbled)."""
    rt = (delta / Ue) / (NU / u_tau**2)
    beta = max(theta / tau_w * dpdx, -0.49)
    D = delta / dstar
    pi_ = 0.8 * (beta + 0.5) ** 0.75
    a1 = 3.7 + 1.5 * beta
    f1 = 4.76 * (1.4 / D) ** 0.75 * (0.375 * a1 - 1)
    a2 = min(3.0, 19 / np.sqrt(rt)) + 7
    x = w * dstar / Ue
    num = 2.82 * D**2 * (6.13 * D**-0.75 + f1) ** a1 * (4.2 * pi_ / D + 1) * x**2
    den = (4.76 * x**0.75 + f1) ** a1 + (8.8 * rt**-0.57 * x) ** a2
    return tau_w**2 * dstar / Ue * num / den


BETA_MAX = 20.0  # clip of Clauser beta for Rozenberg (our choice; its calibration data are far below this)


def amiet_te_sources(f, U, c, te: dict, wps: str = "rozenberg", uc_frac: float = 0.7, b_c: float = 2.1, n_sub: int = 5,
                     h_cap: float = H_CAP):
    """Per-side wall-pressure spectra and spanwise correlation length on a sub-grid of each 1/3-octave band.
    te: NeuralFoil TE data from neuralfoil_te_table(...)(alpha, re). Returns dict with sub-frequencies w (n_band, n_sub),
    band weights dw, summed Phi_pp (both sides, Pa^2 s/rad) and l_y."""
    fb = np.asarray(f, float)
    edges_lo, edges_hi = fb * 2 ** (-1 / 6), fb * 2 ** (1 / 6)
    t = (np.arange(n_sub) + 0.5) / n_sub
    fs = edges_lo[:, None] * (edges_hi / edges_lo)[:, None] ** t[None, :]
    w = 2 * np.pi * fs
    dw = 2 * np.pi * (edges_hi - edges_lo)[:, None] / n_sub * np.ones_like(t)[None, :]
    phi = np.zeros_like(w)
    info = {}
    for side, d in te.items():
        th, H, ue = d["theta"] * c, max(d["H"], 1.05), max(d["ue"], 0.05)
        capped = bool(h_cap > 0 and H > h_cap)
        H_raw = H
        if capped:
            H = h_cap
        info[side] = {"xtr": d["xtr"], "H": H, "H_raw": H_raw, "h_capped": capped, "dstar_over_c": d["theta"] * H}
        if d["xtr"] >= XTR_LAMINAR:
            info[side]["laminar"] = True
            continue
        Ue = ue * U
        re_th = Ue * th / NU
        cf = 0.246 * 10 ** (-0.678 * H) * max(re_th, 10.0) ** -0.268  # Ludwieg & Tillmann 1949
        tau = 0.5 * RHO * Ue**2 * cf
        ut = np.sqrt(tau / RHO)
        dstar = th * H
        delta = th * (3.15 + 1.72 / (H - 1)) + dstar  # Green et al. 1977, as in XFOIL
        dpdx = -RHO * Ue * d["due_dx"] * U / c
        beta_raw = th / tau * dpdx
        beta = float(np.clip(beta_raw, -0.49, BETA_MAX))
        info[side]["beta_clipped"] = bool(beta_raw > BETA_MAX or beta_raw < -0.49)
        if wps == "goody":
            p = wps_goody(w, Ue, tau, delta, ut)
        else:
            p = wps_rozenberg(w, Ue, tau, delta, dstar, th, beta * tau / th, ut)
        phi += p
        info[side].update({"Cf": cf, "delta_over_c": delta / c, "beta_c": beta, "laminar": False})
    uc = uc_frac * U
    return {"w": w, "dw": dw, "phi": phi, "ly": b_c * uc / w, "uc": uc, "info": info}


def amiet_band_p2(src: dict, U: float, c: float, L: float, x1: float, x2: float, x3: float) -> np.ndarray:
    """Band mean-square pressure (Pa^2) per 1/3-octave band at an observer in the airfoil frame (x1 chordwise
    downstream, x2 spanwise, x3 normal; origin at the TE), from Amiet's TE theory in the form of Roger & Moreau 2005
    as written in Rottmayer et al. 2023 (arXiv:2301.13047) Eq. 10 and 12:
      S_pp = (w b x3 / (2 pi c0 S0^2))^2 (L/2) |I|^2 l_y Phi_pp,  band p^2 = 2 pi S_pp * (band width in Hz) = S_pp * dw."""
    M = U / C0
    b2 = 1 - M**2
    S0 = np.sqrt(x1**2 + b2 * (x2**2 + x3**2))
    w = src["w"]
    I2 = amiet_te_radiation(w, U, src["uc"], c, x1, x3, S0)
    spp = (w * (c / 2) * x3 / (2 * np.pi * C0 * S0**2)) ** 2 * (L / 2) * I2 * src["ly"] * src["phi"]
    return np.sum(spp * src["dw"], axis=1)


# ---------- leading-edge turbulence-interaction noise (sensitivity option, see the module docstring) ----------

def von_karman_ke(lam: float) -> float:
    from scipy.special import gamma

    return np.sqrt(np.pi) * gamma(5 / 6) / (lam * gamma(1 / 3))


def amiet_le_sources(f, U: float, urms: float, lam: float, n_sub: int = 5) -> dict:
    """Sub-band grid for the LE model: w (n_band, n_sub), dw, u', ke."""
    fb = np.asarray(f, float)
    lo, hi = fb * 2 ** (-1 / 6), fb * 2 ** (1 / 6)
    t = (np.arange(n_sub) + 0.5) / n_sub
    fs = lo[:, None] * (hi / lo)[:, None] ** t[None, :]
    dw = 2 * np.pi * (hi - lo)[:, None] / n_sub * np.ones_like(t)[None, :]
    return {"w": 2 * np.pi * fs, "dw": dw, "urms": urms, "ke": von_karman_ke(lam)}


def amiet_le_l2(w, U: float, c: float, x1: float, S0: float):
    """|L|^2 of Amiet 1975 (k2 = 0 response): high-frequency form for mu_b > pi/4, Sears-type form below."""
    M = U / C0
    b2 = 1 - M**2
    Kb = w * (c / 2) / U
    mub = Kb * M / b2
    th1 = np.maximum(mub * (1 - x1 / S0), 1e-12)
    hf = 2 / (np.pi**2 * (Kb + b2 * mub) * th1) * np.abs(fresnel_estar(2 * th1)) ** 2
    lf = 1 / (b2 * (1 + 2 * np.pi * Kb / b2))
    return np.where(mub > np.pi / 4, hf, lf)


def amiet_le_band_p2(src: dict, U: float, c: float, L: float, x1: float, x2: float, x3: float) -> np.ndarray:
    """Band mean-square pressure (Pa^2) per 1/3-octave band from Amiet's LE theory; L = element span (d = L/2)."""
    M = U / C0
    S0 = np.sqrt(x1**2 + (1 - M**2) * (x2**2 + x3**2))
    w, ke, u = src["w"], src["ke"], src["urms"]
    k1, k2 = w / U, w * x2 / (C0 * S0)
    kk = (k1**2 + k2**2) / ke**2
    phi = 4 * u**2 / (9 * np.pi * ke**2) * kk / (1 + kk) ** (7 / 3)
    spp = (RHO * w * (c / 2) * x3 / (C0 * S0**2)) ** 2 * np.pi * U * (L / 2) * amiet_le_l2(w, U, c, x1, S0) * phi
    return 2 * np.sum(spp * src["dw"], axis=1)


def le_reduction_db(f, U: float, h: float, lam_s: float, lam: float) -> np.ndarray:
    """Tubercle (sinusoidal LE) reduction of LE turbulence-interaction noise, dB >= 0 (Chaitanya et al. 2017)."""
    f = np.asarray(f, float)
    if h <= 0 or lam_s <= 0:
        return np.zeros_like(f)
    x = lam_s / (lam / 2)
    pen = 10 * np.log10((1 / np.tanh(x / 2)) / (1 / np.tanh(2.0))) if x < 4 else 0.0
    return np.clip(10 * np.log10(np.maximum(f * h / U, 1e-12)) + 10 - pen, 0.0, LE_RED_MAX)
