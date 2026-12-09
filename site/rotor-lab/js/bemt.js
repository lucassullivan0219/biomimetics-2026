/* Rotor-lab BEMT: a JavaScript port of sim/bemt.py (single-unknown phi form, Prandtl tip and hub loss,
   Snel stall delay on Cl in the QBlade form with the factor capped at 1, constant drag offset dCd).
   Polars come from data/lab.json (exported by sim/export_lab_data.py); each station uses
       cl = k_l * Cl_table,  cd = k_d * (Cd_table + dCd) + s_rib * dCd_riblet
   (station specs from data/lab.json variants or js/design.js stationSpec). Noise: js/noise.js.
   Works in the browser (window.LabBEMT) and in Node (module.exports) for sim/test_lab_bemt.mjs. */
(function (root) {
  'use strict';
  var PI = Math.PI;

  function idx(arr, x) { // index i with arr[i] <= x <= arr[i+1], arr ascending, x already clipped
    var lo = 0, hi = arr.length - 2;
    while (lo < hi) { var m = (lo + hi + 1) >> 1; if (arr[m] <= x) lo = m; else hi = m - 1; }
    return lo;
  }
  function clip(x, a, b) { return x < a ? a : x > b ? b : x; }

  function Table(A, L, t) { // Cl, Cd on (alpha_deg, log10 Re), bilinear, clipped at the grid edges
    this.A = A; this.L = L; this.cl = t.cl; this.cd = t.cd;
  }
  Table.prototype.at = function (a, re) {
    var A = this.A, L = this.L;
    a = clip(a, A[0], A[A.length - 1]);
    var lr = clip(Math.log10(Math.max(re, 1)), L[0], L[L.length - 1]);
    var i = idx(A, a), j = idx(L, lr);
    var fa = (a - A[i]) / (A[i + 1] - A[i]), fl = (lr - L[j]) / (L[j + 1] - L[j]);
    var c = this.cl, d = this.cd;
    var cl = (1 - fa) * ((1 - fl) * c[i][j] + fl * c[i][j + 1]) + fa * ((1 - fl) * c[i + 1][j] + fl * c[i + 1][j + 1]);
    var cd = (1 - fa) * ((1 - fl) * d[i][j] + fl * d[i][j + 1]) + fa * ((1 - fl) * d[i + 1][j] + fl * d[i + 1][j + 1]);
    return [cl, Math.max(cd, 1e-4)];
  };

  function Grid2(A, L, g) { this.A = A; this.L = L; this.g = g; }
  Grid2.prototype.at = function (a, re) {
    var A = this.A, L = this.L, g = this.g;
    a = clip(a, A[0], A[A.length - 1]);
    var lr = clip(Math.log10(Math.max(re, 1)), L[0], L[L.length - 1]);
    var i = idx(A, a), j = idx(L, lr);
    var fa = (a - A[i]) / (A[i + 1] - A[i]), fl = (lr - L[j]) / (L[j + 1] - L[j]);
    return (1 - fa) * ((1 - fl) * g[i][j] + fl * g[i][j + 1]) + fa * ((1 - fl) * g[i + 1][j] + fl * g[i + 1][j + 1]);
  };

  /* lab: parsed lab.json. Returns a model with build(variantId | station specs, opts) and solve(rotor, V, rpm). */
  function Model(lab) {
    this.lab = lab;
    this.tables = {};
    this.ribs = {};
    var G = lab.grid;
    for (var k in lab.tables) this.tables[k] = new Table(G.alpha, G.log_re, lab.tables[k]);
    var R = lab.riblet;
    for (var r in R.tables) this.ribs[r] = new Grid2(R.alpha, R.log_re, R.tables[r]);
  }

  /* vid: variant id in lab.variants, or station specs (LabDesign.stationSpec; may carry .B and .dB).
     opts: {nCrit: 3|9, dcd, snel, tipLoss, dBeta (deg, user pitch offset), stations: n or 0 (= the exported 40),
            design: {B, dB} (optional; else the variant's design or the specs' .B / .dB), B (overrides all)}.
     Blades B (default lab.rotor.blades = 2) set the Prandtl loss and solidity; twist = beta + dBeta + design dB. */
  Model.prototype.build = function (vid, o) {
    var lab = this.lab, ro = lab.rotor, specs = Array.isArray(vid) ? vid : (lab.variants[vid] || {}).stations;
    if (!specs) throw new Error('unknown variant ' + vid);
    o = o || {};
    var des = o.design || (Array.isArray(vid) ? { B: vid.B, dB: vid.dB } : lab.variants[vid].design) || {};
    var nB = +(o.B || des.B || ro.blades);
    if ([2, 3, 4].indexOf(nB) < 0) throw new Error('blades must be 2, 3 or 4: ' + nB);
    var nc = o.nCrit || 3, self = this;
    var st = specs.map(function (s) {
      var t = self.tables[s[0] + '@' + nc];
      if (!t) throw new Error('missing table ' + s[0] + '@' + nc);
      if (s[3] && !self.ribs[s[3]]) throw new Error('missing riblet table ' + s[3]);
      return { t: t, kl: s[1], kd: s[2], rib: s[3] ? self.ribs[s[3]] : null, rs: s[4] == null ? 1 : s[4], a0: {} };
    });
    var rr = ro.r_over_R.slice(), cc = ro.c_over_R.slice(), bb = ro.beta_deg.slice();
    if (o.stations && o.stations !== rr.length) { // resample on the same cosine spacing, nearest station spec
      var n = o.stations, nr = [], nc2 = [], nb = [], ns = [];
      for (var i = 0; i < n; i++) {
        var s = i / (n - 1), x = 0.15 + (0.995 - 0.15) * Math.sin(s * PI / 2);
        nr.push(x); nc2.push(interp(rr, cc, x)); nb.push(interp(rr, bb, x));
        var j = 0, best = 9;
        for (var q = 0; q < rr.length; q++) { var dd = Math.abs(rr[q] - x); if (dd < best) { best = dd; j = q; } }
        ns.push({ t: st[j].t, kl: st[j].kl, kd: st[j].kd, rib: st[j].rib, rs: st[j].rs, a0: {} });
      }
      rr = nr; cc = nc2; bb = nb; st = ns;
    }
    var dB = (o.dBeta || 0) + (+des.dB || 0);
    return { R: ro.radius, B: nB, dB: dB, hub: ro.hub_r_over_R, rr: rr, cr: cc,
             beta: bb.map(function (b) { return b + dB; }), st: st,
             dcd: o.dcd == null ? lab.defaults.dcd : o.dcd, snel: o.snel !== false,
             cap: lab.defaults.snel_cap, tipLoss: o.tipLoss !== false, rho: ro.rho, nu: ro.nu };
  };

  function interp(xs, ys, x) {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
    var i = idx(xs, x), f = (x - xs[i]) / (xs[i + 1] - xs[i]);
    return ys[i] + f * (ys[i + 1] - ys[i]);
  }

  function polar(rot, s, a, re) {
    var p = s.t.at(a, re), cd = s.kd * (p[1] + rot.dcd);
    if (s.rib) cd = Math.max(cd + s.rs * s.rib.at(a, re), 1e-4);
    return [s.kl * p[0], cd];
  }

  function alpha0(rot, s, re) { // first upward Cl crossing in -12..8 deg, 0.1 deg steps (bemt.alpha0_deg)
    var key = Math.round(Math.log10(Math.max(re, 1)) * 100) / 100;
    var c = s.a0[key];
    if (c !== undefined) return c;
    var prevA = -12, prev = polar(rot, s, prevA, re)[0], out = 0;
    for (var k = 1; k <= 200; k++) {
      var a = -12 + 0.1 * k, cl = polar(rot, s, a, re)[0];
      if (prev < 0 && cl >= 0) { out = prevA - prev * (a - prevA) / (cl - prev); break; }
      prevA = a; prev = cl;
    }
    s.a0[key] = out;
    return out;
  }

  function snelCl(cl2d, a, a0, cr, lamFac, cap) {
    if (a <= 0 || a >= 60) return cl2d;
    var g = a < 30 ? 1 : 0.5 * (1 + Math.cos((6 * a - 180) * PI / 180));
    var f = 3.1 * lamFac * g * cr * cr;
    if (cap != null) f = Math.min(f, cap);
    var clInv = 2 * PI * (a - a0) * PI / 180;
    return cl2d + f * (clInv - cl2d);
  }

  function prandtl(B, r, R, rh, sphi, on) {
    if (!on) return 1;
    sphi = Math.max(Math.abs(sphi), 1e-6);
    var ft = B / 2 * (R - r) / (r * sphi), fh = B / 2 * (r - rh) / (r * sphi);
    var F = (2 / PI) * Math.acos(Math.exp(-Math.max(ft, 0))) * (2 / PI) * Math.acos(Math.exp(-Math.max(fh, 0)));
    return Math.max(F, 1e-4);
  }

  function element(rot, i, V, om) {
    var R = rot.R, B = rot.B, r = rot.rr[i] * R, c = rot.cr[i] * R, beta = rot.beta[i] * PI / 180;
    var rh = rot.hub * R, sigma = B * c / (2 * PI * r), W0 = Math.hypot(V, om * r), re = W0 * c / rot.nu;
    var s = rot.st[i], a0 = 0, lamFac = 0;
    if (rot.snel) { a0 = alpha0(rot, s, re); lamFac = om * r > 0 ? (om * r) * (om * r) / ((om * r) * (om * r) + V * V) : 0; }
    function parts(phi) {
      var sp = Math.sin(phi), cp = Math.cos(phi), F = prandtl(B, r, R, rh, sp, rot.tipLoss);
      var a = (beta - phi) * 180 / PI, p = polar(rot, s, a, re), cl = p[0], cd = p[1];
      if (rot.snel) cl = snelCl(cl, a, a0, c / r, lamFac, rot.cap);
      var cn = cl * cp - cd * sp, ct = cl * sp + cd * cp;
      return { sp: sp, cp: cp, F: F, a: a, cl: cl, cd: cd, cn: cn, ct: ct,
               k: sigma * cn / (4 * F * sp), kp: sigma * ct / (4 * F * sp) };
    }
    function resid(phi) { var q = parts(phi); return om * r / (q.cp + q.kp) * (q.sp - q.k) - V; }
    var N = 400, lo = 1e-4, hi = PI / 2 - 1e-4, h = (hi - lo) / (N - 1);
    var x0 = lo, f0 = resid(x0), phi = null, ok = false;
    for (var k = 1; k < N; k++) {
      var x1 = lo + h * k, f1 = resid(x1);
      if (Math.sign(f0) * Math.sign(f1) < 0) { // bisection to ~1e-12 rad
        var a = x0, b = x1, fa = f0;
        for (var it = 0; it < 48; it++) { var m = 0.5 * (a + b), fm = resid(m); if (Math.sign(fm) === Math.sign(fa)) { a = m; fa = fm; } else b = m; }
        phi = 0.5 * (a + b); ok = true; break;
      }
      x0 = x1; f0 = f1;
    }
    if (!ok) phi = om * r > 0 ? Math.atan2(V, om * r) : PI / 4;
    var q = parts(phi), W = om * r / (q.cp + q.kp), dyn = 0.5 * rot.rho * W * W * c;
    return { r: r, phi: phi, alpha: q.a, W: W, re: re, F: q.F, cl: q.cl, cd: q.cd,
             dT: B * dyn * q.cn, dQ: B * dyn * q.ct * r, ua: W * Math.sin(phi) - V, ut: om * r - W * Math.cos(phi), ok: ok };
  }

  function trapz(y, x) { var s = 0; for (var i = 1; i < x.length; i++) s += 0.5 * (y[i] + y[i - 1]) * (x[i] - x[i - 1]); return s; }

  function solve(rot, V, rpm) {
    var om = rpm * 2 * PI / 60, n = rpm / 60, D = 2 * rot.R, els = [];
    for (var i = 0; i < rot.rr.length; i++) els.push(element(rot, i, V, om));
    var r = els.map(function (e) { return e.r; });
    var T = trapz(els.map(function (e) { return e.dT; }), r), Q = trapz(els.map(function (e) { return e.dQ; }), r);
    var P = Q * om, CT = T / (rot.rho * n * n * Math.pow(D, 4)), CP = P / (rot.rho * n * n * n * Math.pow(D, 5));
    var J = V / (n * D), A = PI * rot.R * rot.R;
    var FM = T > 0 && P > 0 ? Math.pow(T, 1.5) / (P * Math.sqrt(2 * rot.rho * A)) : NaN;
    return { T: T, Q: Q, P: P, omega: om, CT: CT, CP: CP, J: J, FM: FM, eta: V > 0 && CP > 0 ? J * CT / CP : NaN, rpm: rpm, V: V,
             els: els, ok: els.every(function (e) { return e.ok; }) };
  }

  function trim(rot, V, target, lo, hi) { // RPM giving thrust = target (bisection on the bracket, ~0.5 RPM)
    lo = lo || 2500; hi = hi || 9000;
    var flo = solve(rot, V, lo).T - target, fhi = solve(rot, V, hi).T - target;
    if (flo * fhi > 0) return null;
    for (var it = 0; it < 16 && hi - lo > 0.5; it++) {
      var m = 0.5 * (lo + hi), fm = solve(rot, V, m).T - target;
      if (fm * flo > 0) { lo = m; flo = fm; } else { hi = m; }
    }
    return solve(rot, V, 0.5 * (lo + hi));
  }

  var api = { Model: Model, solve: solve, trim: trim, Table: Table };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LabBEMT = api;
})(typeof window !== 'undefined' ? window : this);
