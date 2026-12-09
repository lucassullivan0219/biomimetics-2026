/* Rotor-lab design objects: which bionic features a blade has and where (r/R ranges), shared by the BEMT
   (station specs), the noise model (acoustic stations) and the geometry (blade.js).
     design = { tub: {set, r0, r1} | null,              tubercle setting (A2L7.5, A4L15, A4L7.5) on r0 <= r/R <= r1
                ser: {set, te, r0, r1, k0, k1} | null,  serration (L18, STE1, STE2), TE thickness, range; the serration
                                                        factors k_l, k_d are computed on k0..k1 (sim/serrations.py)
                rib: {s, r0, r1} | null,                riblet spacing (um) on the suction side, x/c 0.40-0.85
                B: 2 | 3 | 4,                           blades (optional, default 2): Prandtl loss, solidity, BPF
                dB: deg,                                pitch offset added to every station's twist (optional, default 0)
                spinner: 'flat' | 'kingfisher' }        hub shape (optional, default 'flat'); shape only, NOT in BEMT or noise
   Same rules as design_spec / design_stations in sim/export_lab_data.py (checked by sim/test_lab_bemt.mjs).
   Features may overlap at the same radius (fusion): tubercle polar on the (thickened) serration airfoil, times the
   serration factors, plus the riblet dCd. The effects are assumed independent: no measurement of the combination
   on one section was found (AI possible). On a serrated station the riblet dCd is scaled by the share of the CAD
   band left in front of the tooth root (AI possible).
   Works in the browser (window.LabDesign) and in Node (module.exports). */
(function (root) {
  'use strict';

  function trapz(y, x) { var s = 0; for (var i = 1; i < x.length; i++) s += 0.5 * (y[i] + y[i - 1]) * (x[i] - x[i - 1]); return s; }
  function interp(xs, ys, x) {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
    var i = 0; while (xs[i + 1] < x) i++;
    return ys[i] + (x - xs[i]) / (xs[i + 1] - xs[i]) * (ys[i + 1] - ys[i]);
  }
  var g = function (x) { return String(+x); }; // Python's f"{x:g}" for the values used here (0.4, 1, 1.5, 300)

  /* serrations.span_shares + export_lab_data.serr_k: thrust/torque share of k0..k1 on the baseline, factors */
  function serrK(lab, set, k0, k1) {
    var sh = lab.noise.shares, rr = sh.r_over_R, dT = sh.dT_dr, dQ = sh.dQ_dr;
    var x = [k0], t, q;
    for (var i = 0; i < rr.length; i++) if (rr[i] >= k0 && rr[i] <= k1) x.push(rr[i]);
    x.push(k1);
    t = x.map(function (r) { return interp(rr, dT, r); });
    q = x.map(function (r) { return interp(rr, dQ, r); });
    var ft = trapz(t, x) / trapz(dT, rr), fp = trapz(q, x) / trapz(dQ, rr);
    var d = lab.features.serration_dTdP[set];
    return [1 + d[0] / ft, 1 + d[1] / fp];
  }

  function ribScale(lab, ser) {
    if (!ser) return 1;
    var c = lab.riblet.cad, x1 = Math.min(c.x1, 1 - lab.features.serrations[ser.set].A_c);
    return Math.max(0, (x1 - c.x0) / (c.x1 - c.x0));
  }

  function inR(f, r) { return !!f && f.r0 <= r && r <= f.r1; }
  /* serrated span ends on the last whole tooth, as the CAD cuts the teeth (sim/serrations.py cad_end):
     s_half = lam_c * c_ref / 2, m = 2 floor((r1 - r0) / s_half / 2); V2 0.35-0.95 -> 0.9252 */
  function serEnd(lab, S) {
    if (!S) return -1;
    var sh = lab.features.serrations[S.set].lam_c * (lab.noise.opts.ser_c_ref || 0.1804) / 2;
    var m = 2 * Math.floor((S.r1 - S.r0) / sh / 2 + 1e-9);
    return Math.round((S.r0 + m * sh) * 1e4) / 1e4;
  }
  function inS(lab, S, r) { return !!S && S.r0 <= r && r <= serEnd(lab, S); }

  var BLADES = [2, 3, 4], DB_MIN = -2, DB_MAX = 4, SPINNERS = ['flat', 'kingfisher'];
  function blades(d) { return d && BLADES.indexOf(+d.B) >= 0 ? +d.B : 2; }
  function pitch(d) { return d && isFinite(+d.dB) ? Math.min(DB_MAX, Math.max(DB_MIN, +d.dB)) : 0; }
  function spinner(d) { return d && SPINNERS.indexOf(d.spinner) >= 0 ? d.spinner : 'flat'; }

  /* per station [table, k_l, k_d, riblet key | null, riblet scale] on the stations rr (r/R).
     The returned array also carries .B and .dB (blades, pitch offset), so LabBEMT.Model.build(stationSpec(...), o)
     uses the design's blade count and pitch without extra options. */
  function stationSpec(lab, d, rr) {
    var T = d.tub, S = d.ser, Rb = d.rib, k = [1, 1];
    if (S) k = serrK(lab, S.set, S.k0, S.k1);
    var rows = rr.map(function (r, i) {
      var hasT = inR(T, r), hasS = inS(lab, S, r), t = hasS ? lab.features.te_mm[S.te] : null, name;
      if (hasS && t != null) name = hasT ? 'tubthick/' + T.set + '/' + S.set + '/' + g(t) : 'thick/' + S.set + '/' + g(t);
      else name = hasT ? 'tub/' + T.set : 'base';
      var row = [name, hasS ? k[0] : 1, hasS ? k[1] : 1, null, 1];
      if (inR(Rb, r)) { row[3] = g(Rb.s) + '/' + i; row[4] = ribScale(lab, hasS ? S : null); }
      return row;
    });
    rows.B = blades(d); rows.dB = pitch(d);
    return rows;
  }

  /* acoustic stations (noise.Station): TE thickness h (m), TE angle psi (deg), serration half length and wavelength (m),
     tubercle half amplitude leH (0.5 A_c c: Hansen's A is peak-to-peak) and wavelength leLam (lam_c c), used only by
     the optional leading-edge turbulence noise */
  function stations(lab, d, rot) {
    var T = d.tub, F = T ? lab.features.tubercles[T.set] : null;
    return stationsTE(lab, d, rot).map(function (s, i) {
      var r = rot.rr[i], c = rot.cr[i] * rot.R * s.cf, on = F && r >= T.r0 && r <= T.r1;
      s.leH = on ? 0.5 * F.A_c * c : 0; s.leLam = on ? F.lam_c * c : 0;
      return s;
    });
  }
  function stationsTE(lab, d, rot) {
    var geo = lab.noise.te_geom, t0 = geo.base[0], psi0 = geo.base[1], R = rot.R, S = d.ser;
    return rot.rr.map(function (r, i) {
      var c = rot.cr[i] * R;
      if (!inS(lab, S, r)) return { h: t0 * c, psi: psi0, serrH: 0, serrLam: 0, cf: 1 };
      var s = lab.features.serrations[S.set], t = lab.features.te_mm[S.te];
      var thick = t != null;
      return { h: thick ? t / 1000 : t0 * c, psi: thick ? geo[S.set + '/' + g(t)][1] : psi0,
               serrH: s.A_c * c / 2, serrLam: s.lam_c * lab.features.c_ref_mm / 1000 * (R / 0.0635), cf: 1 - s.A_c / 2 };
    });
  }

  /* design-specific baselines (sim/product_v2_study.py ref_design): keepBP false = "same-TE" baseline (2 blades,
     pitch 0), true = "feature base" (same blades and pitch); both carry the design's thickened TE profile on its
     serrated span (whole teeth) with no teeth (k = 1, no serration noise factor) and no tubercles or riblets.
     A thin-TE design gets the plain baseline airfoil. design - feature base = net effect of the bionic features. */
  function refDesign(lab, d, keepBP) {
    var s = d && d.ser, t = s ? lab.features.te_mm[s.te] : null, thick = t != null;
    var name = thick ? 'thick/' + s.set + '/' + g(t) : null, end = thick ? serEnd(lab, s) : -1;
    var specs = lab.rotor.r_over_R.map(function (r) {
      return thick && r >= s.r0 && r <= end ? [name, 1, 1, null, 1] : ['base', 1, 1, null, 1];
    });
    specs.B = keepBP ? blades(d) : 2; specs.dB = keepBP ? pitch(d) : 0;
    return { specs: specs, thick: thick, te: thick ? s.te : 'thin', set: thick ? s.set : null,
             stations: function (rot) {
               return stations(lab, thick ? { ser: s } : {}, rot).map(function (x) {
                 return x.serrH > 0 ? { h: x.h, psi: x.psi, serrH: 0, serrLam: 0, cf: 1, leH: 0, leLam: 0 } : x;
               });
             } };
  }

  function preset(lab, vid) { return lab.variants[vid].design; }
  function clone(d) { return JSON.parse(JSON.stringify(d)); }

  /* URL hash part: [b:3|db:2|sp:kingfisher|]t:A2L7.5:0.15:0.35|s:L18:0.4mm:0.35:0.95|r:300:0.45:0.95
     ("-" = feature off). b / db / sp are written only when they differ from 2 / 0 / flat, so 2-blade designs keep
     their old hash; old hashes decode to B 2, dB 0, spinner flat. */
  function encode(d) {
    var f = function (x) { return (+x).toFixed(2).replace(/0$/, ''); }, head = [];
    if (blades(d) !== 2) head.push('b:' + blades(d));
    if (pitch(d) !== 0) head.push('db:' + g(Math.round(pitch(d) * 100) / 100));
    if (spinner(d) !== 'flat') head.push('sp:' + spinner(d));
    return head.concat([d.tub ? 't:' + d.tub.set + ':' + f(d.tub.r0) + ':' + f(d.tub.r1) : 't-',
            d.ser ? 's:' + d.ser.set + ':' + d.ser.te + ':' + f(d.ser.r0) + ':' + f(d.ser.r1) : 's-',
            d.rib ? 'r:' + g(d.rib.s) + ':' + f(d.rib.r0) + ':' + f(d.rib.r1) : 'r-']).join('|');
  }
  function decode(lab, str) { // custom designs use the serration's own (literature) span for k_l, k_d
    var d = { tub: null, ser: null, rib: null, B: 2, dB: 0, spinner: 'flat' }, F = lab.features;
    try {
      str.split('|').forEach(function (p) {
        var a = p.split(':');
        if (a[0] === 'b') d.B = blades({ B: +a[1] });
        if (a[0] === 'db') d.dB = pitch({ dB: +a[1] });
        if (a[0] === 'sp') d.spinner = spinner({ spinner: a[1] });
        if (a[0] === 't' && F.tubercles[a[1]]) d.tub = { set: a[1], r0: +a[2], r1: +a[3] };
        if (a[0] === 's' && F.serrations[a[1]] && a[2] in F.te_mm) { var s = F.serrations[a[1]];
          d.ser = { set: a[1], te: a[2], r0: +a[3], r1: +a[4], k0: s.r0, k1: s.r1 }; }
        if (a[0] === 'r' && F.riblet_s.indexOf(+a[1]) >= 0) d.rib = { s: +a[1], r0: +a[2], r1: +a[3] };
      });
    } catch (e) { return null; }
    return d;
  }

  var api = { stationSpec: stationSpec, stations: stations, serrK: serrK, ribScale: ribScale, preset: preset, serEnd: serEnd,
              refDesign: refDesign,
              clone: clone, encode: encode, decode: decode, blades: blades, pitch: pitch, spinner: spinner,
              BLADES: BLADES, DB_RANGE: [DB_MIN, DB_MAX], SPINNERS: SPINNERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LabDesign = api;
})(typeof window !== 'undefined' ? window : this);
