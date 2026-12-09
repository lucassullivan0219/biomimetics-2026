/* Rotor-lab noise: a JavaScript port of sim/noise.py rotor_noise (read its docstring for every source and
   simplification), run on the browser's BEMT solution so that any design (js/design.js) gets a spectrum.
   - BPM airfoil self-noise per blade element (Brooks, Pope & Marcolini 1989, NASA RP-1218; constants as in
     OpenFAST's RP-1218 implementation): TBL-TE, LBL-VS, TE bluntness, tip; directivity Dh / Dl;
   - Amiet TE model (main): Amiet 1976 / Roger & Moreau 2005 main term with Rozenberg 2012 wall pressure and the
     NeuralFoil TE boundary layer (tables in data/lab.json, base SDA1075, n_crit 3), shape factor capped at
     opts.h_cap (2.6): without the cap the separated suction side (H 3-11) drove the wall-shear scale to zero and
     made more separation look quieter;
   - 'bpm' = second track: BPM TBL-TE on the same NeuralFoil boundary layers (python ns.base_kw("bpm_nf"));
   - serration PSD ratio (Lyu, Azarpeyvand & Sinayoko 2016 form) on serrated stations;
   - Gutin steady-loading tones from thrust and torque;
   - optional leading-edge turbulence-interaction noise (sensitivity only, off by default): Amiet 1975 with a
     von Karman spectrum, u' = fixed ambient turbulence velocity inflow.u (m/s), integral scale Lambda; sinusoidal-LE
     (tubercle) reduction after Chaitanya et al. 2017 (10 log10(f h / U) + 10 dB, h = half peak-to-peak, minus a
     coherence penalty for lambda < 4 Lambda_t, capped at opts.le_red_max = 12 dB);
   - extra.bluntSerrDb: offset (dB) on the bluntness source of serrated stations (scenarios -10 / 0 / +2.5 dB for a
     thickened serrated TE; not anchored by any measurement).
   Blade count: rot.B (LabBEMT.Model.build: 2, 3 or 4) everywhere: broadband sum over B blades, Gutin harmonics at
   m B rpm / 60 with J_mB; the twist rot.beta (pitch offset included) sets the blade-frame directivity.
   For an audio synth: rotorNoise also returns the unweighted / A-weighted broadband and total band levels and the
   Gutin tone list; LabNoise.audio(...) packs them (see there).
   Checked against Python (sim/noise.py) by sim/test_lab_bemt.mjs. Works in the browser (window.LabNoise) and Node. */
(function (root) {
  'use strict';
  var PI = Math.PI, P_REF = 2e-5;
  var FREQ = [100, 125, 160, 200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150, 4000,
              5000, 6300, 8000, 10000, 12500, 16000, 20000];
  var NB = FREQ.length;
  var C0 = 343, NU = 1.48e-5, RHO = 1.225, STALL = 12.5, XTR_LAM = 0.98, BETA_MAX = 20;

  function lg(x) { return Math.log10(Math.max(x, 1e-30)); }
  function aWeight(f) {
    var f2 = f * f;
    var ra = (Math.pow(12194, 2) * f2 * f2) / ((f2 + 20.6 * 20.6) * Math.sqrt((f2 + 107.7 * 107.7) * (f2 + 737.9 * 737.9)) * (f2 + 12194 * 12194));
    return 20 * Math.log10(ra) + 2.0;
  }
  var AW = FREQ.map(aWeight);
  function dbsum(a) { var s = 0; for (var i = 0; i < a.length; i++) s += Math.pow(10, a[i] / 10); return 10 * Math.log10(s); }
  function clip(x, a, b) { return x < a ? a : x > b ? b : x; }

  // ---------- BPM ----------
  function blBpm(c, rc, alpha) { // untripped, RP-1218: [delta_p, dstar_s, dstar_p]
    var l = Math.log10(rc);
    var d0 = Math.pow(10, 1.6569 - 0.9045 * l + 0.0596 * l * l) * c;
    var ds0 = Math.pow(10, 3.0187 - 1.5397 * l + 0.1059 * l * l) * c;
    var a = Math.abs(alpha);
    var dp = Math.pow(10, -0.04175 * a + 0.00106 * a * a) * d0;
    var dsp = Math.pow(10, -0.0432 * a + 0.00113 * a * a) * ds0;
    var dss = (a <= 7.5 ? Math.pow(10, 0.0679 * a) : a <= STALL ? 0.0162 * Math.pow(10, 0.3066 * a) : 52.42 * Math.pow(10, 0.0258 * a)) * ds0;
    return [dp, dss, dsp];
  }
  function amin(a) { var x = Math.abs(a);
    return x <= 0.204 ? Math.sqrt(Math.max(67.552 - 886.788 * x * x, 0)) - 8.219 : x <= 0.244 ? -32.665 * x + 3.981 : -142.795 * x * x * x + 103.656 * x * x - 57.757 * x + 6.006; }
  function amax(a) { var x = Math.abs(a);
    return x <= 0.13 ? Math.sqrt(Math.max(67.552 - 886.788 * x * x, 0)) - 8.219 : x <= 0.321 ? -15.901 * x + 1.098 : -4.669 * x * x * x + 3.491 * x * x - 16.699 * x + 1.149; }
  function bmin(b) { var x = Math.abs(b);
    return x <= 0.13 ? Math.sqrt(Math.max(16.888 - 886.788 * x * x, 0)) - 4.109 : x <= 0.145 ? -83.607 * x + 8.138 : -817.81 * x * x * x + 355.21 * x * x - 135.024 * x + 10.619; }
  function bmax(b) { var x = Math.abs(b);
    return x <= 0.1 ? Math.sqrt(Math.max(16.888 - 886.788 * x * x, 0)) - 4.109 : x <= 0.187 ? -31.313 * x + 1.854 : -80.541 * x * x * x + 44.174 * x * x - 39.381 * x + 2.344; }
  function a0f(rc) { return rc < 9.52e4 ? 0.57 : rc < 8.57e5 ? -9.57e-13 * Math.pow(rc - 8.57e5, 2) + 1.13 : 1.13; }

  function tblte(alpha, c, U, L, dp, dss, dsp) { // -> {p, s, a, sep}
    var M = U / C0, rc = U * c / NU;
    var st1 = 0.02 * Math.pow(M, -0.6);
    var st2 = alpha <= 1.333 ? st1 : alpha <= STALL ? st1 * Math.pow(10, 0.0054 * Math.pow(alpha - 1.333, 2)) : 4.72 * st1;
    var st1p = (st1 + st2) / 2;
    var A0 = a0f(rc), A02 = a0f(3 * rc);
    var ara0 = (20 + amin(A0)) / (amin(A0) - amax(A0)), ara02 = (20 + amin(A02)) / (amin(A02) - amax(A02));
    var b0 = rc < 9.52e4 ? 0.30 : rc < 8.57e5 ? -4.48e-13 * Math.pow(rc - 8.57e5, 2) + 0.56 : 0.56;
    var brb0 = (20 + bmin(b0)) / (bmin(b0) - bmax(b0));
    var k1 = rc < 2.47e5 ? -4.31 * Math.log10(rc) + 156.3 : rc <= 8e5 ? -9.0 * Math.log10(rc) + 181.6 : 128.5;
    var rdp = dsp * U / NU, dk1 = rdp <= 5000 ? -alpha * (5.29 - 1.43 * Math.log10(rdp)) : 0;
    var gam = 27.094 * M + 3.31, bet = 72.650 * M + 10.74, gam0 = 23.430 * M + 4.651, bet0 = -34.190 * M - 13.820, k2;
    if (alpha <= gam0 - gam) k2 = -1000;
    else if (alpha <= gam0 + gam) k2 = Math.sqrt(Math.max(bet * bet - Math.pow(bet / gam, 2) * Math.pow(alpha - gam0, 2), 0)) + bet0;
    else k2 = -12;
    k2 += k1;
    var sep = alpha >= gam0 || alpha > STALL;
    var scp = 10 * lg(dsp * Math.pow(M, 5) * L), scs = 10 * lg(dss * Math.pow(M, 5) * L);
    var p = [], s = [], a = [];
    for (var i = 0; i < NB; i++) {
      var f = FREQ[i], stp = f * dsp / U, sts = f * dss / U, A, B;
      if (!sep) {
        A = lg(stp / st1); p.push(Math.max(amin(A) + ara0 * (amax(A) - amin(A)) + k1 - 3 + scp + dk1, -100));
        A = lg(sts / st1p); s.push(Math.max(amin(A) + ara0 * (amax(A) - amin(A)) + k1 - 3 + scs, -100));
        B = lg(sts / st2); a.push(Math.max(bmin(B) + brb0 * (bmax(B) - bmin(B)) + k2 + scs, -100));
      } else {
        p.push(-100); s.push(-100);
        B = lg(sts / st2); a.push(Math.max(amin(B) + ara02 * (amax(B) - amin(B)) + k2 + scs, -100));
      }
    }
    return { p: p, s: s, a: a, sep: sep };
  }

  function lblvs(alpha, c, U, L, dp) {
    var M = U / C0, rc = U * c / NU;
    var st1p = rc <= 1.3e5 ? 0.18 : rc <= 4e5 ? 0.001756 * Math.pow(rc, 0.3931) : 0.28;
    var stpk = Math.pow(10, -0.04 * alpha) * st1p;
    var rc0 = alpha <= 3 ? Math.pow(10, 0.215 * alpha + 4.978) : Math.pow(10, 0.120 * alpha + 5.263);
    var d = rc / rc0, ld = Math.log10(d), g2;
    if (d <= 0.3237) g2 = 77.852 * ld + 15.328;
    else if (d <= 0.5689) g2 = 65.188 * ld + 9.125;
    else if (d <= 1.7579) g2 = -114.052 * ld * ld;
    else if (d <= 3.0889) g2 = -65.188 * ld + 9.125;
    else g2 = -77.852 * ld + 15.328;
    var g3 = 171.04 - 3.03 * alpha, sc = 10 * lg(dp * Math.pow(M, 5) * L), out = [];
    for (var i = 0; i < NB; i++) {
      var e = FREQ[i] * dp / U / stpk, le = lg(e), g1;
      if (e <= 0.5974) g1 = 39.8 * le - 11.12;
      else if (e <= 0.8545) g1 = 98.409 * le + 2.0;
      else if (e <= 1.17) g1 = -5.076 + Math.sqrt(Math.max(2.484 - 506.25 * le * le, 0));
      else if (e <= 1.674) g1 = -98.409 * le + 2.0;
      else g1 = -39.8 * le - 11.12;
      out.push(g1 + g2 + g3 + sc);
    }
    return out;
  }

  function g5(hd, eta) {
    var mu = hd < 0.25 ? 0.1211 : hd <= 0.62 ? -0.2175 * hd + 0.1755 : hd < 1.15 ? -0.0308 * hd + 0.0596 : 0.0242, m;
    if (hd <= 0.02) m = 0; else if (hd < 0.5) m = 68.724 * hd - 1.35; else if (hd <= 0.62) m = 308.475 * hd - 121.23;
    else if (hd <= 1.15) m = 224.811 * hd - 69.354; else if (hd < 1.2) m = 1583.28 * hd - 1631.592; else m = 268.344;
    m = Math.max(m, 0);
    var eta0 = -Math.sqrt((m * m * Math.pow(mu, 4)) / (6.25 + m * m * mu * mu));
    var k = 2.5 * Math.sqrt(Math.max(1 - Math.pow(eta0 / mu, 2), 0)) - 2.5 - m * eta0;
    if (eta <= eta0) return m * eta + k;
    if (eta <= 0) return 2.5 * Math.sqrt(Math.max(1 - Math.pow(eta / mu, 2), 0)) - 2.5;
    if (eta <= 0.03615995) return Math.sqrt(Math.max(1.5625 - 1194.99 * eta * eta, 0)) - 1.25;
    return -155.543 * eta + 4.375;
  }
  function blunt(c, U, L, h, psi, dss, dsp) {
    var M = U / C0, dav = (dss + dsp) / 2, hd = h / dav, dh = 1 / hd;
    var stpk = hd >= 0.2 ? (0.212 - 0.0045 * psi) / (1 + 0.235 * dh - 0.0132 * dh * dh) : 0.1 * hd + 0.095 - 0.00243 * psi;
    var g4 = hd <= 5 ? 17.5 * Math.log10(hd) + 157.5 - 1.114 * psi : 169.7 - 1.114 * psi;
    var hdp = 6.724 * hd * hd - 4.019 * hd + 1.107, sc = 10 * lg(Math.pow(M, 5.5) * h * L), out = [];
    for (var i = 0; i < NB; i++) {
      var eta = lg(FREQ[i] * h / U / stpk);
      var a14 = g5(hd, eta), a0 = g5(hdp, eta);
      out.push(g4 + Math.min(a0 + 0.0714 * psi * (a14 - a0), 0) + sc);
    }
    return out;
  }
  function tip(alphaTip, c, U) {
    var M = U / C0, a = Math.abs(alphaTip), l = 0.008 * a * c, out = [];
    for (var i = 0; i < NB; i++) {
      if (l <= 0) { out.push(-100); continue; }
      var mm = (1 + 0.036 * a) * M, um = mm * C0;
      out.push(126 - 30.5 * Math.pow(lg(FREQ[i] * l / um) + 0.3, 2) + 10 * lg(M * M * mm * mm * mm * l * l));
    }
    return out;
  }
  function dHigh(th, ph, M) { var mc = 0.8 * M;
    return 2 * Math.pow(Math.sin(th / 2), 2) * Math.pow(Math.sin(ph), 2) / ((1 + M * Math.cos(th)) * Math.pow(1 + (M - mc) * Math.cos(th), 2)); }
  function dLow(th, ph, M) { return Math.pow(Math.sin(th) * Math.sin(ph), 2) / Math.pow(1 + M * Math.cos(th), 4); }

  function serrRatio(U, h, lam, ucf, bc) {
    var out = [], uc = ucf * U;
    for (var i = 0; i < NB; i++) {
      var w = 2 * PI * FREQ[i], k1h = w / uc * h, ly = bc * uc / w, sum = 0;
      for (var m = -60; m <= 60; m++) {
        var x1 = k1h - m * PI / 2, x2 = k1h + m * PI / 2;
        var a = x1 === 0 ? 1 : Math.sin(x1) / x1, b = x2 === 0 ? 1 : Math.sin(x2) / x2;
        var cm = Math.cos(m * PI / 2), sm = Math.sin(m * PI / 2);
        var am2 = 0.25 * ((a + b) * (a + b) * cm * cm + (a - b) * (a - b) * sm * sm);
        sum += am2 / (1 + Math.pow(2 * PI * m * ly / lam, 2));
      }
      out.push(sum);
    }
    return out;
  }

  // ---------- Amiet ----------
  // Fresnel integrals C(z), S(z) (definition with pi t^2 / 2): power series for small z, asymptotic for large z
  function fresnel(z) {
    if (z < 3.5) {
      var c = 0, s = 0, t = z, z4 = Math.pow(PI / 2 * z * z, 2), n;
      // C = sum (-1)^n (pi/2)^(2n) z^(4n+1) / ((2n)! (4n+1)),  S = sum (-1)^n (pi/2)^(2n+1) z^(4n+3) / ((2n+1)! (4n+3))
      var tc = z, ts = PI / 2 * z * z * z;
      for (n = 0; n < 60; n++) {
        c += tc / (4 * n + 1); s += ts / (4 * n + 3);
        tc *= -z4 / ((2 * n + 1) * (2 * n + 2)); ts *= -z4 / ((2 * n + 2) * (2 * n + 3));
        if (Math.abs(tc) < 1e-17 && Math.abs(ts) < 1e-17) break;
      }
      return [c, s];
    }
    var x = PI * z * z, u = 1 / (x * x), f = 0, gg = 0, tf = 1, tg = 1, k;
    // f(z) ~ 1/(pi z) sum (-1)^k (4k-1)!! / x^(2k);  g(z) ~ 1/(pi^2 z^3) sum (-1)^k (4k+1)!! / x^(2k)
    for (k = 0; k < 12; k++) {
      f += tf; gg += tg;
      var nf = -tf * (4 * k + 1) * (4 * k + 3) * u, ng = -tg * (4 * k + 3) * (4 * k + 5) * u;
      if (Math.abs(nf) > Math.abs(tf) || Math.abs(ng) > Math.abs(tg)) break;
      tf = nf; tg = ng;
    }
    f /= PI * z; gg /= PI * PI * z * z * z;
    var cs = Math.cos(x / 2), sn = Math.sin(x / 2);
    return [0.5 + f * sn - gg * cs, 0.5 - f * cs - gg * sn];
  }
  function estar(x) { var r = fresnel(Math.sqrt(2 * Math.max(x, 0) / PI)); return [r[0], -r[1]]; } // C - i S
  // complex helpers [re, im]
  function cmul(a, b) { return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]]; }
  function cdiv(a, b) { var d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; }
  function cexp(t) { return [Math.cos(t), Math.sin(t)]; } // e^{i t}

  function radiation(w, U, Uc, c, x1, x3, S0) { // |I|^2
    var M = U / C0, b2 = 1 - M * M, b = c / 2, Kb = w * b / U, K1b = Kb * U / Uc, mub = Kb * M / b2, kapb = mub;
    var B = K1b + M * mub + kapb, C = K1b - mub * (x1 / S0 - M), BC = Math.max(B - C, 1e-12);
    var oi = [1, 1];
    var t1 = cmul(cmul(oi, cexp(-2 * C)), estar(2 * BC)); t1 = [t1[0] * Math.sqrt(B / BC), t1[1] * Math.sqrt(B / BC)];
    var t2 = cmul(oi, estar(2 * B));
    var br = [t1[0] - t2[0] + 1, t1[1] - t2[1]];
    var pre = cdiv(cexp(2 * C), [0, C]); pre = [-pre[0], -pre[1]];
    var I = cmul(pre, br);
    return I[0] * I[0] + I[1] * I[1];
  }
  function wpsRozenberg(w, Ue, tau, delta, dstar, theta, dpdx, ut) {
    var rt = (delta / Ue) / (NU / (ut * ut)), beta = Math.max(theta / tau * dpdx, -0.49), D = delta / dstar;
    var pi_ = 0.8 * Math.pow(beta + 0.5, 0.75), a1 = 3.7 + 1.5 * beta;
    var f1 = 4.76 * Math.pow(1.4 / D, 0.75) * (0.375 * a1 - 1), a2 = Math.min(3.0, 19 / Math.sqrt(rt)) + 7;
    var x = w * dstar / Ue;
    var num = 2.82 * D * D * Math.pow(6.13 * Math.pow(D, -0.75) + f1, a1) * (4.2 * pi_ / D + 1) * x * x;
    var den = Math.pow(4.76 * Math.pow(x, 0.75) + f1, a1) + Math.pow(8.8 * Math.pow(rt, -0.57) * x, a2);
    return tau * tau * dstar / Ue * num / den;
  }
  function amietSources(U, c, te, o) { // per band x sub-band: w, dw, phi (both sides), ly
    var ns = o.n_sub, n = NB * ns, w = new Float64Array(n), dw = new Float64Array(n), phi = new Float64Array(n);
    for (var i = 0; i < NB; i++) {
      var lo = FREQ[i] * Math.pow(2, -1 / 6), hi = FREQ[i] * Math.pow(2, 1 / 6);
      for (var j = 0; j < ns; j++) { var t = (j + 0.5) / ns; w[i * ns + j] = 2 * PI * lo * Math.pow(hi / lo, t); dw[i * ns + j] = 2 * PI * (hi - lo) / ns; }
    }
    ['upper', 'lower'].forEach(function (side) {
      var d = te[side];
      if (d.xtr >= XTR_LAM) return;
      var th = d.theta * c, H = Math.max(d.H, 1.05), ue = Math.max(d.ue, 0.05), Ue = ue * U;
      if (o.h_cap > 0 && H > o.h_cap) H = o.h_cap; // python amiet_te_sources h_cap
      var reth = Ue * th / NU, cf = 0.246 * Math.pow(10, -0.678 * H) * Math.pow(Math.max(reth, 10), -0.268);
      var tau = 0.5 * RHO * Ue * Ue * cf, ut = Math.sqrt(tau / RHO), dstar = th * H;
      var delta = th * (3.15 + 1.72 / (H - 1)) + dstar, dpdx = -RHO * Ue * d.due_dx * U / c;
      var beta = clip(th / tau * dpdx, -0.49, BETA_MAX);
      for (var k = 0; k < n; k++) phi[k] += wpsRozenberg(w[k], Ue, tau, delta, dstar, th, beta * tau / th, ut);
    });
    var uc = o.uc_frac * U;
    return { w: w, dw: dw, phi: phi, uc: uc, ns: ns };
  }
  function amietBand(src, U, c, L, x1, x2, x3, bc) {
    var M = U / C0, b2 = 1 - M * M, S0 = Math.sqrt(x1 * x1 + b2 * (x2 * x2 + x3 * x3)), out = new Float64Array(NB), ns = src.ns;
    for (var i = 0; i < NB; i++) {
      var s = 0;
      for (var j = 0; j < ns; j++) {
        var k = i * ns + j, w = src.w[k], ly = bc * src.uc / w;
        var I2 = radiation(w, U, src.uc, c, x1, x3, S0);
        var spp = Math.pow(w * (c / 2) * x3 / (2 * PI * C0 * S0 * S0), 2) * (L / 2) * I2 * ly * src.phi[k];
        s += spp * src.dw[k];
      }
      out[i] = s;
    }
    return out;
  }

  // ---------- tables (data/lab.json noise.*) ----------
  /* leading-edge turbulence-interaction noise (python: amiet_le_sources / amiet_le_band_p2 / le_reduction_db) */
  var KE_C = 0.7468342002221866; // sqrt(pi) Gamma(5/6) / Gamma(1/3)
  function leGrid(ns) {
    var n = NB * ns, w = new Float64Array(n), dw = new Float64Array(n);
    for (var b = 0; b < NB; b++) {
      var lo = FREQ[b] * Math.pow(2, -1 / 6), hi = FREQ[b] * Math.pow(2, 1 / 6);
      for (var k = 0; k < ns; k++) { var t = (k + 0.5) / ns; w[b * ns + k] = 2 * PI * lo * Math.pow(hi / lo, t); dw[b * ns + k] = 2 * PI * (hi - lo) / ns; }
    }
    return { w: w, dw: dw, ns: ns };
  }
  function leBand(g, U, urms, lam, c, L, x1, x2, x3) { // band p^2 (Pa^2), one element, one blade
    var M = U / C0, b2 = 1 - M * M, S0 = Math.sqrt(x1 * x1 + b2 * (x2 * x2 + x3 * x3)), ke = KE_C / lam, out = new Float64Array(NB);
    for (var i = 0; i < g.w.length; i++) {
      var w = g.w[i], k1 = w / U, k2 = w * x2 / (C0 * S0), kk = (k1 * k1 + k2 * k2) / (ke * ke);
      var phi = 4 * urms * urms / (9 * PI * ke * ke) * kk / Math.pow(1 + kk, 7 / 3);
      var Kb = w * (c / 2) / U, mub = Kb * M / b2, l2;
      if (mub > PI / 4) {
        var th1 = Math.max(mub * (1 - x1 / S0), 1e-12), e = estar(2 * th1);
        l2 = 2 / (PI * PI * (Kb + b2 * mub) * th1) * (e[0] * e[0] + e[1] * e[1]);
      } else l2 = 1 / (b2 * (1 + 2 * PI * Kb / b2));
      var a = RHO * w * (c / 2) * x3 / (C0 * S0 * S0);
      out[(i / g.ns) | 0] += 2 * a * a * PI * U * (L / 2) * l2 * phi * g.dw[i];
    }
    return out;
  }
  function leReduction(U, h, lamS, lam, cap) { // tubercle reduction, 0 <= dB <= cap per band
    var out = new Float64Array(NB);
    if (!(h > 0) || !(lamS > 0)) return out;
    var x = lamS / (lam / 2), coth = function (z) { return 1 / Math.tanh(z); };
    var pen = x < 4 ? 10 * Math.log10(coth(x / 2) / coth(2)) : 0;
    for (var b = 0; b < NB; b++) out[b] = clip(10 * Math.log10(Math.max(FREQ[b] * h / U, 1e-12)) + 10 - pen, 0, cap);
    return out;
  }

  function Bilin(A, L, grid) { this.A = A; this.L = L; this.g = grid; }
  Bilin.prototype.at = function (a, re) {
    var A = this.A, L = this.L, g = this.g;
    a = clip(a, A[0], A[A.length - 1]);
    var lr = clip(Math.log10(re), L[0], L[L.length - 1]), i = 0, j = 0;
    while (i < A.length - 2 && A[i + 1] < a) i++;
    while (j < L.length - 2 && L[j + 1] < lr) j++;
    var fa = (a - A[i]) / (A[i + 1] - A[i]), fl = (lr - L[j]) / (L[j + 1] - L[j]);
    return (1 - fa) * ((1 - fl) * g[i][j] + fl * g[i][j + 1]) + fa * ((1 - fl) * g[i + 1][j] + fl * g[i + 1][j + 1]);
  };

  function Model(lab, Table) {
    var N = lab.noise, A = N.alpha, L = N.log_re, self = this;
    this.N = N;
    this.dss = new Bilin(A, L, N.bl.ds_s); this.dsp = new Bilin(A, L, N.bl.ds_p);
    this.te = {};
    ['upper', 'lower'].forEach(function (s) { ['theta', 'H', 'ue', 'due_dx', 'xtr'].forEach(function (k) {
      self.te[s + '_' + k] = new Bilin(A, L, N.te[s + '_' + k]); }); });
    this.base = new Table(lab.grid.alpha, lab.grid.log_re, lab.tables['base@3']); // zero-lift angle (P_BASE, n_crit 3)
    this.a0c = {};
  }
  Model.prototype.alpha0 = function (re) { // bemt.alpha0_deg on the base polar
    var key = Math.round(Math.log10(Math.max(re, 1)) * 100) / 100;
    if (this.a0c[key] !== undefined) return this.a0c[key];
    var out = 0, pa = -12, pc = this.base.at(pa, re)[0];
    for (var k = 1; k <= 200; k++) {
      var a = -12 + 0.1 * k, cl = this.base.at(a, re)[0];
      if (pc < 0 && cl >= 0) { out = pa - pc * (a - pa) / (cl - pc); break; }
      pa = a; pc = cl;
    }
    return (this.a0c[key] = out);
  };
  Model.prototype.teAt = function (a, re) {
    var t = this.te, o = {};
    ['upper', 'lower'].forEach(function (s) { o[s] = { theta: t[s + '_theta'].at(a, re), H: t[s + '_H'].at(a, re), ue: t[s + '_ue'].at(a, re),
      due_dx: t[s + '_due_dx'].at(a, re), xtr: t[s + '_xtr'].at(a, re) }; });
    return o;
  };

  function besselJ(n, x) { // power series, fine for the small arguments here (x < ~10)
    var s = 0, t = Math.pow(x / 2, n);
    for (var k = 1; k <= n; k++) t /= k;
    for (var j = 0; j < 80; j++) { s += t; t *= -(x * x / 4) / ((j + 1) * (j + 1 + n)); if (Math.abs(t) < 1e-18 * Math.abs(s)) break; }
    return s;
  }
  function gutin(T, Q, om, R, B, obs, H) {
    var d = Math.hypot(obs[0], obs[1], obs[2]), th = Math.acos(obs[2] / d), re = 0.8 * R, out = [];
    for (var m = 1; m <= H; m++) {
      var mb = m * B, amp = mb * om / (2 * Math.SQRT2 * PI * C0 * d) * Math.abs(-T * Math.cos(th) + Q * C0 / (om * re * re));
      out.push([mb * om / (2 * PI), amp * Math.abs(besselJ(mb, mb * om * re * Math.sin(th) / C0))]);
    }
    return out;
  }
  function observer(dist, belowDeg) { var b = belowDeg * PI / 180; return [dist * Math.cos(b), 0, -dist * Math.sin(b)]; }

  /* sol: LabBEMT.solve result; rot: its rotor; st: LabDesign.stations; obs: [x, y, z] m; model: 'amiet' | 'bpm'.
     Returns {freq, spl (total per 1/3-octave band, dB re 20 uPa, unweighted), splA (A-weighted), dba (OASPL dB(A)),
              broadband, broadbandA (per band, without tones), tones: [{f (Hz), spl (dB), splA (dB(A))}] Gutin
              harmonics m = 1..10, bpf (Hz) = B rpm / 60, B}. */
  Model.prototype.rotorNoise = function (sol, rot, st, obs, model, inflow, extra) {
    var le = inflow && inflow.u > 0 ? inflow : null, leG = le ? leGrid(this.N.opts.n_sub || 5) : null, pLE = new Float64Array(NB);
    var bOff = extra && extra.bluntSerrDb ? extra.bluntSerrDb : 0, leCap = this.N.opts.le_red_max != null ? this.N.opts.le_red_max : 12;
    var o = this.N.opts, R = rot.R, B = rot.B, els = sol.els, n = els.length, amiet = model === 'amiet';
    var r = els.map(function (e) { return e.r; });
    var edges = [rot.hub ? rot.hub * R : r[0]];
    for (var i = 1; i < n; i++) edges.push((r[i] + r[i - 1]) / 2);
    edges.push(R);
    var p2 = new Float64Array(NB), naz = o.n_az;
    for (i = 0; i < n; i++) {
      var e = els[i], s = st[i], c = rot.cr[i] * R * s.cf, U = e.W, re = U * c / NU, L = edges[i + 1] - edges[i];
      var a = e.alpha - this.alpha0(re), ab = Math.max(a, 0), dp, dss, dsp;
      if (amiet || model === 'bpm') { // NeuralFoil BL on both tracks (python bl="neuralfoil")
        dss = this.dss.at(e.alpha, re); dsp = this.dsp.at(e.alpha, re);
        var bb = blBpm(1, re, Math.max(e.alpha, 0)); // python: bl_thickness_bpm(1.0, re, max(a_geo, 0))
        dp = dsp * bb[0] / bb[2] * c; dss *= c; dsp *= c;
      } else { var q = blBpm(c, re, ab); dp = q[0]; dss = q[1]; dsp = q[2]; }
      var tb = null, src = null;
      if (amiet) src = amietSources(U, c, this.teAt(e.alpha, re), o);
      else tb = tblte(ab, c, U, L, dp, dss, dsp);
      var lv = lblvs(ab, c, U, L, dp), bl = blunt(c, U, L, s.h, s.psi, dss, dsp);
      if (bOff && s.serrH > 0) bl = bl.map(function (x) { return x + bOff; });
      var ratio = s.serrH > 0 ? serrRatio(U, s.serrH, s.serrLam, o.uc_frac, o.b_c) : null;
      var tp = i === n - 1 ? tip(ab, c, U) : null;
      var leR = le ? leReduction(U, s.leH || 0, s.leLam || 0, le.lam, leCap) : null;
      var M = U / C0, beta = rot.beta[i] * PI / 180, cb = Math.cos(beta), sb = Math.sin(beta);
      var acc = new Float64Array(NB);
      for (var k = 0; k < naz; k++) {
        var ps = 2 * PI * k / naz, es = [Math.cos(ps), Math.sin(ps), 0], et = [-Math.sin(ps), Math.cos(ps), 0];
        var xc = [-cb * et[0], -cb * et[1], -sb], zn = [-sb * et[0], -sb * et[1], cb];
        var d = [obs[0] - r[i] * es[0], obs[1] - r[i] * es[1], obs[2]], dist = Math.hypot(d[0], d[1], d[2]);
        var dx = d[0] * xc[0] + d[1] * xc[1] + d[2] * xc[2], dy = d[0] * es[0] + d[1] * es[1], dz = d[0] * zn[0] + d[1] * zn[1] + d[2] * zn[2];
        var th = Math.acos(clip(dx / Math.max(Math.hypot(dx, dz), 1e-12), -1, 1));
        var ph = Math.acos(clip(dy / Math.max(Math.hypot(dy, dz), 1e-12), -1, 1));
        var gh = 10 * lg(dHigh(th, ph, M) / (dist * dist)), gl = 10 * lg(dLow(th, ph, M) / (dist * dist));
        var am = amiet ? amietBand(src, U, c, L, dx, dy, dz, o.b_c) : null;
        if (le) { var lb = leBand(leG, U, le.u, le.lam, c, L, dx, dy, dz); for (var jl = 0; jl < NB; jl++) pLE[jl] += B * lb[jl] / (P_REF * P_REF) * Math.pow(10, -leR[jl] / 10) / naz; }
        for (var j = 0; j < NB; j++) {
          var rt = ratio ? ratio[j] : 1, v = 0;
          if (amiet) v += am[j] / (P_REF * P_REF) * rt;
          else { var gte = tb.sep ? gl : gh; v += (Math.pow(10, (tb.p[j] + gte) / 10) + Math.pow(10, (tb.s[j] + gte) / 10) + Math.pow(10, (tb.a[j] + gte) / 10)) * rt; }
          if (amiet) v += 3 * Math.pow(10, (-100 + gh) / 10) * rt; // python's -100 dB placeholders (negligible)
          v += Math.pow(10, (lv[j] + gh) / 10) + Math.pow(10, (bl[j] + gh) / 10);
          if (tp) v += Math.pow(10, (tp[j] + gh) / 10);
          acc[j] += v;
        }
      }
      for (var j2 = 0; j2 < NB; j2++) p2[j2] += B * acc[j2] / naz;
    }
    var tones = gutin(sol.T, sol.Q, sol.omega, R, B, obs, o.harmonics), tonal = new Float64Array(NB);
    var ed = FREQ.map(function (f) { return f * Math.pow(2, -1 / 6); }); ed.push(FREQ[NB - 1] * Math.pow(2, 1 / 6));
    tones.forEach(function (t) {
      var j = 0; while (j < ed.length && ed[j] < t[0]) j++; j -= 1; // numpy searchsorted (left) - 1
      if (j >= 0 && j < NB) tonal[j] += t[1] * t[1] / (P_REF * P_REF);
    });
    var spl = [], splA = [], bb = [], bbA = [], leS = le ? [] : null;
    for (var b = 0; b < NB; b++) {
      if (le) { leS.push(10 * lg(pLE[b])); p2[b] += pLE[b]; }
      spl.push(10 * lg(p2[b] + tonal[b])); splA.push(spl[b] + AW[b]);
      bb.push(10 * lg(p2[b])); bbA.push(bb[b] + AW[b]);
    }
    var tl = tones.map(function (t) { var L = 20 * lg(t[1] / P_REF); return { f: t[0], spl: L, splA: L + aWeight(t[0]) }; });
    return { freq: FREQ, spl: spl, splA: splA, dba: dbsum(splA), broadband: bb, broadbandA: bbA, tones: tl,
             bpf: B * sol.omega / (2 * PI), B: B, le: leS, leDba: le ? dbsum(leS.map(function (v, k) { return v + AW[k]; })) : null };
  };

  /* Everything an audio synth needs for the current design, in one object:
     {freq: band centres (Hz, 24 bands 100 Hz-20 kHz, 1/3 octave), aWeight: A-weighting per band (dB),
      broadband / broadbandA: band SPL without tones (dB, dB(A)), spl / splA: total band SPL,
      tones: [{f, spl, splA}] Gutin harmonics (dB re 20 uPa at the observer), bpf (Hz), rpm, B, dba}. */
  Model.prototype.audio = function (sol, rot, st, obs, model, inflow) {
    var z = this.rotorNoise(sol, rot, st, obs, model, inflow);
    return { freq: FREQ.slice(), aWeight: AW.slice(), broadband: z.broadband, broadbandA: z.broadbandA, spl: z.spl, splA: z.splA,
             tones: z.tones, bpf: z.bpf, rpm: sol.rpm, B: z.B, dba: z.dba };
  };

  var api = { Model: Model, observer: observer, FREQ: FREQ, AW: AW, aWeight: aWeight, fresnel: fresnel, besselJ: besselJ,
              leReduction: leReduction };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LabNoise = api;
})(typeof window !== 'undefined' ? window : this);
