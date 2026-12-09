/* Procedural DA4002 blade for the rotor-lab page, a port of the rules in cad/da4002_prop.py.
   Sources (Source Table of the plan, approved 2026-12-08):
   - chord and twist: UIUC DA4002 5x3.75 geometry (lab.rotor.geom_measured); airfoil SDA1075 (lab.rotor.airfoil);
   - sections stacked on the quarter chord, no sweep or rake; blade from r/R 0.10 (inside the hub) to 0.99 (CAD assumptions);
   - tubercles: LE moves as a sine, TE fixed, chord c(1 + (A/c)/2 sin(2 pi (r - r0)/lambda)), lambda = (lambda/c) 0.178 R;
   - serrations: sharp sawtooth cut into the chord, depth A/c, pitch (lambda/c) c_ref, aft part thickened so the
     tooth tips are t_min thick (smoothstep from x/c 1 - 2A/c to 1 - A/c), as in sim/serrations.py thickened_coords;
   - riblets: suction-side chordwise grooves (x/c 0.40-0.85, CAD span r/R 0.45-0.95, spacing s); 0.15 mm deep, too small
     for the mesh, so they are returned as lines on the surface; on a serrated station they stop at the tooth root;
   - fusion (any design from js/design.js): the three features may share a radius; a section then has the tubercle
     leading edge, the serration cut (and thickened TE) and the riblet lines together. Tubercles fade in over one
     wavelength at an inner end and out at an outer end that is not the blade root or tip.
   - blades B (2/3/4, equally spaced 360/B), design pitch dB added to every station's twist, spinner 'flat' (grey hub
     cylinder, size without source) or 'kingfisher' (nose cone concept, shape only: not in BEMT or noise), from js/design.js.
   Frame (three.js): +y = thrust axis, first blade along +x (the others at k 360/B about +y), rotation +angle about +y (CCW seen from above),
   LE of the +x blade faces -z (direction of travel). Units: R = 1. */

const STACK = 0.25, ROOT_IN = 0.10, TIP_END = 0.99, TUB_C_REF = 0.178, SER_C_REF = 0.1804, TUB_R0 = 0.15;

function interp(xs, ys, x) {
  if (x <= xs[0]) return ys[0];
  if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
  let i = 0;
  while (xs[i + 1] < x) i++;
  const f = (x - xs[i]) / (xs[i + 1] - xs[i]);
  return ys[i] + f * (ys[i + 1] - ys[i]);
}
const tri = (r, r0, half) => { const q = (((r - r0) / half) % 2 + 2) % 2; return q <= 1 ? q : 2 - q; };
const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

/* foil: Selig points (upper TE->LE, lower LE->TE). Returns {upper: [[x,y]...] LE->TE, lower: same}. */
function splitFoil(foil) {
  let le = 0;
  for (let i = 1; i < foil.length; i++) if (foil[i][0] < foil[le][0]) le = i;
  return { upper: foil.slice(0, le + 1).reverse(), lower: foil.slice(le) };
}
function yAt(side, x) { return interp(side.map(p => p[0]), side.map(p => p[1]), x); }

/* One section as a ring of 2D points (x/c, y/c), same count for every station.
   add(x): extra half-thickness at x (thickened TE); xCut: points aft of it collapse onto the cut line. */
function sectionRing(foil, leIndex, xCut, add, yu, yl) {
  return foil.map(([x0, y0], i) => {
    const up = i <= leIndex;
    if (x0 > xCut) return [xCut, up ? yu(xCut) + add(xCut) : yl(xCut) - add(xCut)];
    return [x0, up ? y0 + add(x0) : y0 - add(x0)];
  });
}

/* vid: a lab.variants id or a design object {tub, ser, rib} (js/design.js). */
export function buildBlade(lab, vid) {
  const ro = lab.rotor, g = ro.geom_measured, foil = ro.airfoil, F = lab.features;
  const d = typeof vid === 'string' ? lab.variants[vid].design : vid;
  const kind = typeof vid === 'string' ? lab.variants[vid].kind : 'custom';
  const nB = [2, 3, 4].includes(+d.B) ? +d.B : 2, pitch = isFinite(+d.dB) ? Math.min(4, Math.max(-2, +d.dB)) : 0;
  const spinner = d.spinner === 'kingfisher' ? 'kingfisher' : 'flat';
  const rr = g.r_over_R, cc = g.c_over_R, bb = g.beta_deg.map(b => b + pitch); // twist + design pitch
  const { upper, lower } = splitFoil(foil);
  let leIndex = 0;
  for (let i = 1; i < foil.length; i++) if (foil[i][0] < foil[leIndex][0]) leIndex = i;
  const yu = x => yAt(upper, x), yl = x => yAt(lower, x);

  // features of this design (ranges in r/R; geometry clipped to the blade's ROOT_IN/TUB_R0 .. TIP_END)
  let tub = null, ser = null, rib = null;
  if (d.tub) {
    const r0 = Math.max(d.tub.r0, TUB_R0), r1 = Math.min(d.tub.r1, TIP_END);
    if (r1 > r0) tub = { ...F.tubercles[d.tub.set], set: d.tub.set, r0, r1, rampIn: d.tub.r0 > TUB_R0 + 1e-6, rampOut: d.tub.r1 < TIP_END - 1e-6 };
  }
  if (d.ser && d.ser.r1 > d.ser.r0) ser = { ...F.serrations[d.ser.set], set: d.ser.set, r0: d.ser.r0, r1: d.ser.r1, te: F.te_mm[d.ser.te] };
  if (d.rib && d.rib.r1 > d.rib.r0) rib = { s: d.rib.s / 1000 / 63.5, s_um: d.rib.s, r0: d.rib.r0, r1: d.rib.r1 };

  // span stations
  const set = new Set([ROOT_IN, TIP_END, ...rr.filter(r => r > ROOT_IN && r < TIP_END)]);
  if (tub) {
    const lam = tub.lam_c * TUB_C_REF, n = Math.ceil((tub.r1 - tub.r0) / lam * 8);
    for (let k = 0; k <= n; k++) set.add(+(tub.r0 + (tub.r1 - tub.r0) * k / n).toFixed(6));
  }
  let sHalf = 0, sEnd = 0;
  if (ser) {
    sHalf = ser.lam_c * SER_C_REF / 2;
    const m = 2 * Math.floor((ser.r1 - ser.r0) / sHalf / 2);
    sEnd = ser.r0 + m * sHalf;
    for (let k = 0; k <= m; k++) set.add(+(ser.r0 + k * sHalf).toFixed(6));
    for (const e of [ser.r0 - 1e-3, sEnd + 1e-3]) set.add(e);
  }
  const span = [...set].filter(r => r >= ROOT_IN && r <= TIP_END).sort((a, b) => a - b);

  const tubAmp = r => { // tubercle amplitude factor (0..1) at r, with the ramps
    if (!tub || r < tub.r0 || r > tub.r1) return 0;
    const lam = tub.lam_c * TUB_C_REF;
    return Math.min(1, tub.rampIn ? (r - tub.r0) / lam : 1, tub.rampOut ? (tub.r1 - r) / lam : 1);
  };
  const rings = [];
  for (const r of span) {
    let c = interp(rr, cc, Math.max(r, rr[0])), beta = interp(rr, bb, Math.max(r, rr[0]));
    let dc = 0, xCut = 1, add = () => 0;
    if (tub && r >= tub.r0 && r <= tub.r1) dc = 0.5 * tub.A_c * c * tubAmp(r) * Math.sin(2 * Math.PI * (r - tub.r0) / (tub.lam_c * TUB_C_REF));
    const inSer = ser && r >= ser.r0 - 1e-9 && r <= sEnd + 1e-9;
    if (inSer) {
      xCut = 1 - ser.A_c * tri(r, ser.r0, sHalf);
      if (ser.te != null) {
        const need = ser.te / (c * 63.5) - (yu(1) - yl(1)); // added TE thickness, in units of the chord
        if (need > 0) { const xa = 1 - 2 * ser.A_c, xb = 1 - ser.A_c; add = x => need / 2 * smooth((x - xa) / (xb - xa)); }
      }
    }
    const pts = sectionRing(foil, leIndex, xCut, add, yu, yl);
    // place: chord along -z from LE... LE at -z (travel direction), quarter-chord stacked on the x axis
    const c2 = c + dc, cb = Math.cos(beta * Math.PI / 180), sb = Math.sin(beta * Math.PI / 180);
    const zTE = (1 - STACK) * c; // TE stays put for tubercles
    const ring = pts.map(([x, y]) => {
      const zc = zTE - (1 - x) * c2;            // chordwise, LE toward -z
      const yc = y * c2;                         // thickness, +y = suction side (up)
      // pitch: LE (at -z) up by beta: rotate about +x
      return [r, yc * cb - zc * sb, zc * cb + yc * sb];
    });
    rings.push({ r, c: c2, beta, ring });
  }

  const dcAt = r => (tub && r >= tub.r0 && r <= tub.r1 ? 0.5 * tub.A_c * interp(rr, cc, Math.max(r, rr[0])) * tubAmp(r) * Math.sin(2 * Math.PI * (r - tub.r0) / (tub.lam_c * TUB_C_REF)) : 0);
  // riblet lines on the suction side (x/c 0.40-0.85), one per groove
  const lines = [];
  if (rib) {
    const r0 = rib.r0, r1 = rib.r1, x0 = lab.riblet.cad.x0;
    // groove bottoms at r0 + (k + 1/2) s, as in cad/da4002_prop.py (crest/groove sections every s/2)
    const nG = Math.floor((r1 - r0) / rib.s + 1e-9);
    for (let kG = 0; kG < nG; kG++) {
      const r = r0 + (kG + 0.5) * rib.s;
      const c = interp(rr, cc, Math.max(r, rr[0])), beta = interp(rr, bb, Math.max(r, rr[0])) * Math.PI / 180, cb = Math.cos(beta), sb = Math.sin(beta);
      const onSer = ser && r >= ser.r0 && r <= sEnd, x1 = onSer ? Math.min(lab.riblet.cad.x1, 1 - ser.A_c) : lab.riblet.cad.x1;
      if (x1 <= x0) continue;
      const c2 = c + dcAt(r), seg = [];
      for (let k = 0; k <= 6; k++) {
        const x = x0 + (x1 - x0) * k / 6, zc = (1 - STACK) * c - (1 - x) * c2, yc = (yu(x) + 0.010) * c2; // lifted clear of the 0.4 mm TE thickening (about 0.006 c at x/c 0.85)
        seg.push([r, yc * cb - zc * sb, zc * cb + yc * sb]);
      }
      lines.push(seg);
    }
  }
  // placement helper for overlays (vortex layer): point at span r, chord fraction x (0 = LE, 1 = TE; > 1 = wake),
  // offset h (R units) above the upper surface ('u'), below the lower surface ('l') or from the mean line ('m')
  function place(r, x, h = 0, side = 'u') {
    const c = interp(rr, cc, Math.max(r, rr[0])), beta = interp(rr, bb, Math.max(r, rr[0])) * Math.PI / 180;
    const c2 = c + dcAt(r), cb = Math.cos(beta), sb = Math.sin(beta), xs = Math.min(Math.max(x, 0), 1);
    const zc = (1 - STACK) * c - (1 - x) * c2;
    const y0 = side === 'l' ? yl(xs) : side === 'm' ? (yu(xs) + yl(xs)) / 2 : yu(xs);
    const yc = y0 * c2 + (side === 'l' ? -h : h);
    return [r, yc * cb - zc * sb, zc * cb + yc * sb];
  }
  // local frame at span r: chord direction (LE -> TE) and surface normal (suction side up)
  function frame(r) {
    const beta = interp(rr, bb, Math.max(r, rr[0])) * Math.PI / 180, cb = Math.cos(beta), sb = Math.sin(beta);
    return { t: [0, -sb, cb], n: [0, cb, sb], c: interp(rr, cc, Math.max(r, rr[0])) };
  }
  const feat = { tub: tub && { ...tub, lam: tub.lam_c * TUB_C_REF, amp: tubAmp }, ser: ser && { ...ser, sHalf, sEnd },
    rib: rib && { ...lab.riblet.cad, ...rib } };
  // allocation-free helpers for the smoke lines (js/smoke.js): section constants at r, surface lookup tables
  const NT = 128, YU = new Float32Array(NT + 1), YL = new Float32Array(NT + 1);
  for (let i = 0; i <= NT; i++) { YU[i] = yu(i / NT); YL[i] = yl(i / NT); }
  const lut = (T, x) => { const u = Math.min(Math.max(x, 0), 1) * NT, i = Math.min(NT - 1, Math.floor(u)); return T[i] + (u - i) * (T[i + 1] - T[i]); };
  function sect(r) {
    const c = interp(rr, cc, Math.max(r, rr[0])), beta = interp(rr, bb, Math.max(r, rr[0])) * Math.PI / 180;
    return { c, c2: c + dcAt(r), cb: Math.cos(beta), sb: Math.sin(beta), zq: (1 - STACK) * c };
  }
  const xCut = r => (ser && r >= ser.r0 - 1e-9 && r <= sEnd + 1e-9 ? 1 - ser.A_c * tri(r, ser.r0, sHalf) : 1);
  return { rings, lines, ringSize: foil.length, kind, B: nB, dB: pitch, spinner, feat, place, frame, sect, xCut, yuL: x => lut(YU, x), ylL: x => lut(YL, x) };
}

/* Triangle mesh of one blade (positions, indices), ruled between rings, flat caps at root and tip. */
export function bladeMesh(blade) {
  const { rings, ringSize: M } = blade, pos = [], idx = [];
  for (const { ring } of rings) for (const p of ring) pos.push(p[0], p[1], p[2]);
  for (let s = 0; s < rings.length - 1; s++) {
    const a = s * M, b = (s + 1) * M;
    for (let i = 0; i < M; i++) {
      const j = (i + 1) % M;
      idx.push(a + i, b + i, a + j, a + j, b + i, b + j);
    }
  }
  const cap = (s, flip) => {
    const base = pos.length / 3, ring = rings[s].ring;
    let cx = 0, cy = 0, cz = 0;
    ring.forEach(p => { cx += p[0]; cy += p[1]; cz += p[2]; });
    pos.push(cx / M, cy / M, cz / M);
    for (let i = 0; i < M; i++) { const j = (i + 1) % M; flip ? idx.push(base, s * M + j, s * M + i) : idx.push(base, s * M + i, s * M + j); }
  };
  cap(0, false); cap(rings.length - 1, true);
  return { positions: new Float32Array(pos), indices: idx };
}

/* Point cloud for the blackwall cards: ring points of all B blades (every station), hub ring points flagged 0,
   the kingfisher nose cone (if any) as rings of grey points. */
export const HUB = { r: 7 / 63.5, h: 9 / 63.5 }, CONE_H = 14 / 63.5;
export function bladePoints(blade, hub = HUB) {
  const pts = [], B = blade.B || 2, rot = [];
  for (let k = 0; k < B; k++) { const a = k * 2 * Math.PI / B; rot.push([Math.cos(a), Math.sin(a)]); } // three.js rotation.y
  const put = (p, w, dy = 0) => { for (const [c, s] of rot) pts.push([p[0] * c + p[2] * s, p[1] + dy, -p[0] * s + p[2] * c, w]); };
  for (const { ring } of blade.rings) for (let i = 0; i < ring.length; i += 2) put(ring[i], 1);
  for (const seg of blade.lines) for (const p of seg) put(p, 1.4, 0.002);
  for (let k = 0; k < 48; k++) for (const y of [-hub.h / 2, 0, hub.h / 2]) {
    const a = k / 48 * 2 * Math.PI;
    pts.push([hub.r * Math.cos(a), y, hub.r * Math.sin(a), 0]);
  }
  if (blade.spinner === 'kingfisher') for (const [rq, y] of coneProfile(hub).filter((_, i) => i % 3 === 1)) {
    const n = Math.max(6, Math.round(48 * rq / hub.r));
    for (let k = 0; k < n; k++) { const a = k / n * 2 * Math.PI; pts.push([rq * Math.cos(a), y, rq * Math.sin(a), 0]); }
  }
  return pts;
}

/* Kingfisher nose cone (concept only): lathe profile [[radius, y]] from the hub top (radius = hub) to a rounded tip,
   CONE_H tall: slender ogive r = r_hub (1 - t)^0.75 that ends in a small sphere-like cap. */
export function coneProfile(hub = HUB, n = 28) {
  const y0 = hub.h / 2, out = [], tc = 0.9, rc = hub.r * Math.pow(1 - tc, 0.75);
  for (let i = 0; i <= n; i++) { const t = tc * i / n; out.push([hub.r * Math.pow(1 - t, 0.75), y0 + t * CONE_H]); }
  const yc = y0 + tc * CONE_H, cap = CONE_H * (1 - tc);
  for (let i = 1; i <= 8; i++) { const a = i / 8 * Math.PI / 2; out.push([rc * Math.cos(a), yc + cap * Math.sin(a)]); }
  out[out.length - 1][0] = 0;
  return out;
}
