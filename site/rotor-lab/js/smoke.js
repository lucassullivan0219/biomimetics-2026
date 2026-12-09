/* Smoke lines ("示意、非模擬"): wind-tunnel style streaklines released continuously just ahead of the blade, so the
   effect of each bionic feature on the flow near the blade can be read from the lines themselves. One instance draws
   one blade (the page shows the baseline blade and the design blade one above the other, same camera).
   Kinematic display model, not a flow solution. Each element follows a row of the Source Table (refs/refs.json):
   - base: lines follow the surface at a fixed clearance, faster over the front of the suction side, approach the blade
     at the local BEMT angle of attack and leave it below the chord line (display choices);
   - straight trailing edge: coherent vortices uniformly distributed along the span (Avallone et al. 2018 p.20):
     the wake lines of every span station roll in step, and sound rings leave the whole trailing edge;
   - tubercles (Hansen et al. 2016, rows T1-T6, T9): per wavelength one line behind the peak (white), one behind the
     trough (red) and one each side of the trough (pink, cyan); a counter-rotating pair per wavelength, cores 0.3 lambda
     either side of each trough, upwash on the trough plane, circulation growing to the trailing edge, cores rising from
     about 0.03 to 0.38 lambda; the pink and cyan lines are wound round their own core in mirror image. Behind the trough
     the flow separates much earlier than behind the peak (p.25): the red line slows, lifts and breaks into puffs from
     x/c 0.2, while the peak line stays on the surface;
   - serrations (Avallone et al. 2016, 2018, rows S1b, S4, S7, S8): the interaction of the two sides at the edge is
     weaker (smaller roll, teeth out of step), the flow slows near the root, suction-side flow seeps down through the
     gaps (green), small streamwise vortices along the tooth edges (a slight twist only), sound rings leave the tooth roots;
   - riblets (Choi, Moin & Kim 1993, rows R1, R7): near-wall lines (yellow) over a smooth wall wander sideways and are
     thrown up and pulled down as they travel (turbulent boundary layer, assumed from the riblet band on); over the
     grooves they stay in the grooves and these fluctuations are reduced. Our blade's boundary layer is mostly laminar (row R6).
   - The same dye is released at the same places in both panels, so every difference comes from the feature.
   - sound rings: size follows 10^(dB difference / 20) from js/noise.js (both panels share the scale); drawn in the blade plane, solid orange.
   Speeds and amplitudes not given above are display choices (AI). Time runs in chord lengths travelled. */
import * as THREE from 'three';

const X0 = -0.3, X1 = 1.9;           // release point (chords ahead of the LE) and end of the wake
const WL = 0.5, WP = 0.55;           // wake roll: wavelength (chords) and period (chords travelled); phase speed ~0.9 = the wake speed
const COL = {
  smoke: [0.82, 0.85, 0.92], cyan: [0.3, 0.85, 1.0], pink: [1.0, 0.45, 0.78], red: [1.0, 0.3, 0.22],
  seep: [0.35, 1.0, 0.5], edge: [1.0, 0.95, 0.75], rib: [1.0, 0.89, 0.3], ring: [1.0, 0.5, 0.08],
};
const tri = (r, r0, half) => { const q = (((r - r0) / half) % 2 + 2) % 2; return q <= 1 ? q : 2 - q; };
const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const tab = (xs, ys, x) => { if (x <= xs[0]) return ys[0]; if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
  let i = 0; while (xs[i + 1] < x) i++; return ys[i] + (ys[i + 1] - ys[i]) * (x - xs[i]) / (xs[i + 1] - xs[i]); };
const HX = [0.03, 0.4, 0.6, 0.8, 1.0], HY = [0.03, 0.16, 0.26, 0.30, 0.38]; // tubercle core height / lambda (Hansen 2016)

/* layout(feat, rf, half): rakes shared by the baseline and the design panel (same places, so they compare).
   Few, colour-coded lines so each one can be followed: with tubercles, per wavelength one line behind the peak and one
   behind the trough (white) and one through each core of the pair (cyan, pink); otherwise evenly spaced white lines.
   With riblets, a near-wall rake (violet) that starts where the riblets start. */
export function smokeLayout(feat, rf, half = feat.tub ? 0.045 : 0.06) {
  const lam = feat.tub ? feat.tub.lam : 0.0196, em = [];
  const rA = rf - half, rB = rf + half, H = 0.1 * 0.0196;
  if (feat.tub) {
    const L = feat.tub.lam, k0 = Math.ceil((rA - feat.tub.r0) / L), k1 = Math.floor((rB - feat.tub.r0) / L);
    for (let k = k0; k <= k1; k++) {
      const rp = feat.tub.r0 + L * (k + 0.25), rt = feat.tub.r0 + L * (k + 0.75);
      em.push({ r: rp, h: H, kind: 'le', tint: 'smoke', peak: true },
              { r: rt - 0.1 * L, h: 0.05 * L, kind: 'le', tint: 'pink', rt, side: -1 }, { r: rt + 0.1 * L, h: 0.05 * L, kind: 'le', tint: 'cyan', rt, side: 1 },
              { r: rt, h: H, kind: 'le', tint: 'red', trough: true }); // red last: drawn on top
    }
  } else for (let k = 0; k < 9; k++) em.push({ r: rA + (k + 0.5) * (rB - rA) / 9, h: H, kind: 'le', tint: 'smoke' });
  if (feat.rib) { // emitter height 1.3 s is only a drawing choice (Source Table R5: no s+ conversion holds on this blade)
    const s = feat.rib.s;
    for (let k = 0; k < 6; k++) { const g = Math.round((rA + (k + 0.5) * (rB - rA) / 6 - feat.rib.r0) / s - 0.5), r = feat.rib.r0 + (g + 0.5) * s;
      if (r >= feat.rib.r0 && r <= feat.rib.r1) em.push({ r, h: 1.3 * s, kind: 'rib', tint: 'rib', x: feat.rib.x0 - 0.12 }); }
  }
  em.forEach((e, i) => { e.ph = hash(i + 7); });
  const ribp = feat.rib ? { s: feat.rib.s, x0: feat.rib.x0, x1: feat.rib.x1 } : null; // near-wall rake (both panels)
  return { em, lam, rA, rB, rf, ribp };
}

export function createSmoke(parent, maxP = 24000, maxRings = 28) {
  const RP = 48; // points per sound ring
  const P = maxP, LS = maxP; // dots; streak segments
  const pos = new Float32Array(P * 3), col = new Float32Array(P * 3);
  const lpos = new Float32Array(LS * 6), lcol = new Float32Array(LS * 6);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(lpos, 3)); lg.setAttribute('color', new THREE.BufferAttribute(lcol, 3));
  const add = { transparent: false, depthWrite: false, vertexColors: true, toneMapped: false }; // normal blending keeps the colour codes readable where lines cross
  const dots = new THREE.Points(pg, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, ...add }));
  const lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ ...add, opacity: 0.9 }));
  dots.frustumCulled = lines.frustumCulled = false;
  // rings: solid orange with alpha (RGBA), normal blending and drawn on top, so they stay orange over the white smoke; 3 loops = a thicker line
  const RL = 3, rpos = new Float32Array(maxRings * RL * RP * 6), rcol = new Float32Array(maxRings * RL * RP * 8), rgeo = new THREE.BufferGeometry();
  rgeo.setAttribute('position', new THREE.BufferAttribute(rpos, 3)); rgeo.setAttribute('color', new THREE.BufferAttribute(rcol, 4));
  const ringLines = new THREE.LineSegments(rgeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
  ringLines.frustumCulled = false; ringLines.renderOrder = 10;
  const group = new THREE.Group(); group.add(lines, dots, ringLines); parent.add(group);
  const hD = new Float32Array(maxP), yD = new Float32Array(maxP), rD = new Float32Array(maxP); // drawn h, local y / c, span (for the section insets)

  // particle state
  const px = new Float32Array(maxP), ph = new Float32Array(maxP), pdr = new Float32Array(maxP), seed = new Float32Array(maxP);
  const seq = new Int32Array(maxP), alive = new Uint8Array(maxP), brk = new Uint8Array(maxP), owner = new Int32Array(maxP);
  let E = [], blade = null, F = {}, RB = null, T = 0, nP = 0, lam = 0.0196, amp = 1, rings = [];
  const out = new Float32Array(3), cTmp = [0, 0, 0];
  let lastYc = 0, lay = null;

  function set(b, layout, { alpha = () => 8 } = {}) {
    blade = b; lay = layout; F = (b && b.feat) || {}; RB = layout.ribp; lam = layout.lam; alive.fill(0); rings = [];
    const dxe = 0.012;
    E = []; nP = 0;
    for (const e of layout.em) {
      const x0 = (e.x != null ? e.x : X0) - (e.ph || 0) * 0.02, dx = e.kind === 'rib' ? 0.009 : dxe, K = Math.ceil((X1 - x0) / dx * (F.tub ? 2.4 : 1.4)) + 2; // slow (separated) lines hold more particles
      if (nP + K > maxP) break;
      const s = b.sect(e.r), a = Math.min(Math.max(alpha(e.r), 0), 22) * Math.PI / 180;
      E.push({ ...e, x0, K, start: nP, head: 0, seq: 0, last: -1, ...s, ta: Math.tan(a), dxe: dx });
      nP += K;
    }
    for (let i = 0; i < nP; i++) seed[i] = hash(i * 1.37 + 0.5);
  }

  // ---- local field: everything in chords travelled (dX) and blade-local (x, h, dr) ----
  const inTub = r => F.tub && r >= F.tub.r0 && r <= F.tub.r1 && F.tub.amp(r) > 0.3;
  const inSer = r => F.ser && r >= F.ser.r0 && r <= F.ser.sEnd;
  const inRib = (r, x) => F.rib && r >= F.rib.r0 && r <= F.rib.r1 && x >= F.rib.x0 - 0.02 && x <= (inSer(r) ? Math.min(F.rib.x1, 1 - F.ser.A_c) : F.rib.x1);
  function speed(e, r, x, h) {
    let u = x < 0 ? 0.9 : x > 1 ? 0.85 + 0.15 * Math.min(1, x - 1) : h >= 0 ? 1 + 0.35 * Math.exp(-(((x - 0.12) / 0.2) ** 2)) : 0.85;
    if (e.kind === 'rib' && x > RB.x0 - 0.02) u *= 0.8;  // near-wall low-speed streaks
    return u;
  }

  function step(dT) { // dT: chords travelled this frame (shared clock)
    if (!blade) return;
    T += dT;
    for (let k = 0; k < E.length; k++) {
      const e = E[k];
      // release a new particle once the last one has moved dxe
      // (several per frame when the frame is long, spaced dxe apart, so the line looks the same at any frame rate)
      for (let m = 0; m < 12 && (e.last < 0 || !alive[e.last] || px[e.last] >= e.x0 + e.dxe); m++) {
        const xn = e.last >= 0 && alive[e.last] ? px[e.last] - e.dxe : e.x0;
        const i = e.start + (e.head++ % e.K);
        px[i] = xn; ph[i] = e.h; pdr[i] = 0; alive[i] = 1; seq[i] = ++e.seq; owner[i] = k; e.last = i;
      }
      for (let i = e.start; i < e.start + e.K; i++) {
        if (!alive[i]) continue;
        let x = px[i], h = ph[i], dr = pdr[i];
        const r = e.r + dr;
        let u = speed(e, r, x, h);
        // tubercles: rotation about the nearer core of the pair (suction side only)
        if (inTub(r) && (h > 0 || e.side) && x > 0.03) {
          const L = F.tub.lam, uu = (r - F.tub.r0) / L, rt = F.tub.r0 + L * (Math.round(uu - 0.75) + 0.75), d0 = r - rt;
          const s = d0 >= 0 ? 1 : -1, H = L * (x <= 1 ? tab(HX, HY, x) : 0.38 + 0.08 * (x - 1));
          const a = d0 - s * 0.3 * L, b = h - H, d = Math.hypot(a, b), rc = L * tab([0.03, 0.4, 1], [0.05, 0.12, 0.18], Math.min(x, 1));
          if (e.peak) { /* attached: follows the surface */ } else if (e.trough) { if (x > 0.15) h += (0.3 * L - h) * Math.min(1, 1.5 * u * dT); } // symmetry plane: upwash, no turning
          else if (e.side && x < 1.05) { // a line released next to the trough is wound round its own core (fixed per line)
            const sd = e.side, aa = r - e.rt - sd * 0.3 * L, dd = Math.hypot(aa, b);
            const al = Math.min(1.5, Math.max(0.5, (e.al || 10) / 10));
            const Om = 30 * F.tub.amp(e.r) * al * Math.min(1, 0.3 + x) * (dd < rc ? 1 : (rc / dd) ** 2) * (x > 0.85 ? Math.max(0, 1.05 - x) / 0.2 : 1);
            const th = -sd * Om * u * dT, c = Math.cos(th), sn = Math.sin(th);
            const a2 = aa * c - b * sn, b2 = aa * sn + b * c;
            dr += a2 - aa; h = b2 + H;
            if (x < 1) h = Math.max(h, 0.02 * L); // the wall is solid
          }
          // separation behind the trough (from x/c 0.2, widening toward the lines behind the peaks)
          const w = L * (0.16 * Math.min(1, Math.sqrt(Math.max(0, x - 0.2) / 0.45)) + 0.04);
          if (e.trough && x > 0.2 && x < 1.1) u *= 0.6; // separated strip: slower (only the line in it, so the others keep their spacing)
        }
        // serrations: seepage down through the gaps, slower flow near the root
        if (inSer(r) && x > 0.8 && x < 1.15) {
          const xc = blade.xCut(r), xr = 1 - F.ser.A_c;
          if (x > xr - 0.03 && x < xr + 0.3 * F.ser.A_c) u *= 0.7;
        }
        // riblets keep near-wall lines in their groove
        if (e.kind === 'rib' && inRib(r, x)) { const s = F.rib.s, k2 = Math.round((r - F.rib.r0) / s - 0.5); dr += ((F.rib.r0 + (k2 + 0.5) * s) - r) * 0.15; }
        x += u * dT;
        if (x > X1) { alive[i] = 0; continue; }
        px[i] = x; ph[i] = h; pdr[i] = dr;
      }
    }
    // sound rings: one per shedding cycle per source
    const period = WP;
    if (Math.floor(T / period) !== Math.floor((T - dT) / period)) emitRings();
    for (const g of rings) g.age += dT;
    rings = rings.filter(g => g.age < 1.6);
  }

  function emitRings() {
    if (!blade || !E.length) return;
    const rA = E[0].r, rB = E[E.length - 1].r, srcs = [];
    if (F.ser && rB > F.ser.r0 && rA < F.ser.sEnd) { // tooth roots
      const mid = (rA + rB) / 2, k = Math.round((mid - F.ser.r0 - F.ser.sHalf) / (2 * F.ser.sHalf));
      for (const d of [0, -1, 1]) { const r = F.ser.r0 + F.ser.sHalf + 2 * F.ser.sHalf * (k + d); if (r >= rA && r <= rB && r <= F.ser.sEnd) srcs.push([r, 1 - F.ser.A_c]); }
    }
    for (const f of [0.5, 0.2, 0.8]) { const r = rA + f * (rB - rA); if (!inSer(r)) srcs.push([r, 1]); }
    for (const [r, x] of srcs.slice(0, 3)) if (rings.length < maxRings) rings.push({ r, x, age: 0, sc: blade.sect(r) });
  }

  // draw-time offsets: wake roll (coherent along the span for a straight edge), separation raggedness,
  // edge vortices, near-wall streak motion
  function offsets(e, i, x, h, r, o) {
    let dh = 0, ddr = 0;
    const c = e.c2;
    if (x > 0.97) { // wake roll-up
      const ser = inSer(e.r), A = (ser ? 0.03 : 0.085) * c * Math.min(1, (x - 0.97) / 0.5);
      const ph0 = ser ? 6.283 * hash(Math.floor((e.r - F.ser.r0) / (2 * F.ser.sHalf)) + 3) : 0; // phase per tooth, fixed per line
      const side = e.h >= 0 ? 0 : Math.PI; // by release side (a line that seeps through a gap keeps its phase)
      o.wake = A * Math.sin(6.283 * ((x - 1) / WL - T / WP) + side + ph0); // added along the rotor axis in world(), not along the
      dh += o.wake;                                                         // pitched blade normal, so the wave does not fold over on screen
      ddr += (ser ? 0.25 : 0) * A * Math.cos(6.283 * ((x - 1) / WL - T / WP) + ph0);
    }
    if (e.trough && inTub(e.r) && x > 0.2 && x < 1.25) { // separated behind the trough: the line lifts and breaks into puffs
      const L = F.tub.lam, g = Math.min(1, (x - 0.2) / 0.25), sd = seed[i];
      dh += g * L * (0.25 + 0.35 * sd + 0.12 * Math.sin(6.283 * (x / 0.2 - T / 0.6) + 6.283 * (e.ph || 0)));
      ddr += g * L * 0.32 * (seed[(i * 7 + 3) % seed.length] - 0.5) * (1 + Math.sin(6.283 * (T / 0.8 + sd)) * 0.3);
      o.sep = g;
    }
    if (inSer(e.r) && e.kind === 'le') { // seepage: a line released over a gap goes down through it (decided by its release
      const xc = blade.xCut(e.r);        // station, so a line wound by the tubercle vortices does not flicker between tooth and gap)
      if (xc < 0.98 && x > xc) dh -= Math.min(1, (x - xc) / 0.06) * (e.h + 0.03 * e.c2);
    }
    if (e.kind === 'rib' && x > RB.x0 - 0.02) { // near-wall streaks: wander and bursts over a smooth wall
      const s = RB.s, g = Math.min(1, (x - RB.x0 + 0.02) / 0.15);
      let on = 0;
      if (F.rib && r >= F.rib.r0 && r <= F.rib.r1) { const x1 = inSer(r) ? Math.min(F.rib.x1, 1 - F.ser.A_c) : F.rib.x1;
        on = Math.min(1, Math.max(0, (x - F.rib.x0 + 0.04) / 0.08), Math.max(0, (x1 + 0.12 - x) / 0.16)); }
      const kE = e.r * 977;
      const wander = 2.2 * s * Math.sin(6.283 * ((x - 0.6 * T) / 0.28) + kE) * g;
      const burst = 4 * s * Math.max(0, Math.sin(6.283 * ((x - 0.6 * T) / 0.5) + 1.7 * kE)) ** 3 * g;
      ddr += wander * (1 - 0.88 * on); dh += burst * (1 - 0.8 * on) - (1 - on) * 0.6 * s * g;
    }
    return [dh, ddr];
  }

  function world(e, x, h, r, o) {
    const xs = x < 0 ? 0 : x > 1 ? 1 : x, c2 = e.c2;
    const zc = e.zq - (1 - x) * c2;
    let yc = h >= 0 ? blade.yuL(xs) * c2 + h : blade.ylL(xs) * c2 + h;
    const sp = 0.07; // smooth turn into the leading edge and out of the trailing edge
    yc -= e.ta * c2 * sp * Math.log(1 + Math.exp(-x / sp));
    lastYc = yc / c2; // the side inset shows the wake without its downward drift, so its roll stays in the box
    yc -= 0.6 * e.ta * c2 * sp * Math.log(1 + Math.exp((x - 1) / sp));
    o[0] = r; o[1] = yc * e.cb - zc * e.sb; o[2] = zc * e.cb + yc * e.sb;
  }

  function draw(bright = 1) {
    let n = 0, nl = 0;
    const st = {};
    for (let k = 0; k < E.length; k++) {
      const e = E[k];
      for (let j = 0; j < e.K; j++) {
        const i = e.start + j;
        if (!alive[i]) { pos[3 * i] = pos[3 * i + 1] = pos[3 * i + 2] = 0; col[3 * i] = col[3 * i + 1] = col[3 * i + 2] = 0; continue; }
        const x = px[i], h = ph[i], r0 = e.r + pdr[i];
        st.sep = 0; st.edge = 0; st.wake = 0;
        const [dh, ddr] = offsets(e, i, x, h, r0, st);
        world(e, x, h + dh - st.wake, r0 + ddr, out); out[1] += st.wake;
        hD[i] = h + dh; yD[i] = lastYc + st.wake / e.c2; rD[i] = r0 + ddr;
        pos[3 * i] = out[0]; pos[3 * i + 1] = out[1]; pos[3 * i + 2] = out[2];
        // colour
        let c = COL[e.tint] || COL.smoke;
        cTmp[0] = c[0]; cTmp[1] = c[1]; cTmp[2] = c[2];
        brk[i] = st.sep > 0.5 ? 1 : 0;
        if (inSer(e.r) && x < 1.25 && h + dh < 0 && blade.xCut(e.r) < 0.98 && x > blade.xCut(e.r)) for (let q = 0; q < 3; q++) cTmp[q] = COL.seep[q];
        const fade = Math.min(1, (x - e.x0) / 0.12) * Math.min(1, (X1 - x) / 0.4) * bright;
        col[3 * i] = cTmp[0] * fade; col[3 * i + 1] = cTmp[1] * fade; col[3 * i + 2] = cTmp[2] * fade;
      }
      // streak segments between consecutive releases of this emitter
      for (let j = 0; j < e.K; j++) {
        const i = e.start + j; if (!alive[i]) continue;
        const jp = e.start + ((j - 1 + e.K) % e.K); // released just before i (further downstream)
        if (!alive[jp] || seq[jp] !== seq[i] - 1 || brk[i] || brk[jp]) continue;
        lpos.set(pos.subarray(3 * i, 3 * i + 3), 6 * nl); lpos.set(pos.subarray(3 * jp, 3 * jp + 3), 6 * nl + 3);
        for (let q = 0; q < 3; q++) { lcol[6 * nl + q] = col[3 * i + q]; lcol[6 * nl + 3 + q] = col[3 * jp + q]; }
        nl++;
      }
      n = e.start + e.K;
    }
    // sound rings (line loops) in the chord-normal plane around their source
    let nr = 0;
    for (const g of rings) {
      const R = (0.04 + 0.22 * g.age) * g.sc.c * Math.max(0.3, Math.min(2.5, amp));
      const a = Math.min(1, 1.6 * Math.max(0, 1 - g.age / 1.6)) * bright; // same opacity in both panels: the size carries the dB difference
      // circle in the blade plane (chord x span) around the source, so it reads as a ring from the top view
      for (let l = 0; l < RL; l++) {
        const Rl = R * (1 + 0.025 * l) + 0.0015 * l;
        let qx = 0, qy = 0, qz = 0;
        for (let k = 0; k <= RP; k++) {
          const t = k / RP * 6.283, dz = Math.cos(t) * Rl, dx = Math.sin(t) * Rl;
          const zc = g.sc.zq - (1 - g.x) * g.sc.c2 + dz;
          const X = g.r + dx, Y = -zc * g.sc.sb, Z = zc * g.sc.cb;
          if (k) { const o = 6 * nr, oc = 8 * nr++; rpos[o] = qx; rpos[o + 1] = qy; rpos[o + 2] = qz; rpos[o + 3] = X; rpos[o + 4] = Y; rpos[o + 5] = Z;
            for (let q = 0; q < 3; q++) rcol[oc + q] = rcol[oc + 4 + q] = COL.ring[q]; rcol[oc + 3] = rcol[oc + 7] = a; }
          qx = X; qy = Y; qz = Z;
        }
      }
    }
    pg.setDrawRange(0, n); lg.setDrawRange(0, nl * 2); rgeo.setDrawRange(0, nr * 2);
    rgeo.attributes.position.needsUpdate = rgeo.attributes.color.needsUpdate = true;
    pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = true;
    lg.attributes.position.needsUpdate = lg.attributes.color.needsUpdate = true;
  }

  /* section(mode, P, C, max): the drawn particles as 2D points for an inset, in [0,1] x [0,1].
     'end': looking upstream from behind the trailing edge at the part of the chord x/c 0.35-1.0: span across, height up,
            centred on the trough nearest the window centre, 2.5 wavelengths wide (a helix seen end-on is a circle).
     'side': looking along the span: chord across (release point to the end of the wake), height up.
     Returns the number of points; the outline (wall / section) goes to section.outline. */
  function section(mode, Pp, Cc, max) {
    if (!blade || !lay) return 0;
    let n = 0;
    const L = lam, c0 = F.tub ? F.tub.r0 + L * (Math.round((lay.rf - F.tub.r0) / L - 0.75) + 0.75) : lay.rf;
    for (const e of E) {
      if (e.kind !== 'le') continue;
      for (let i = e.start; i < e.start + e.K && n < max; i++) {
        if (!alive[i]) continue;
        const x = px[i]; let u, v;
        if (mode === 'end') { if (x < 0.35 || x > 1) continue; u = 0.5 + (rD[i] - c0) / (2.5 * L); v = 0.1 + hD[i] / (0.75 * L); if (u < 0 || u > 1 || v > 1 || hD[i] < 0) continue; } // suction side only (seepage below the wall is shown in the side inset)
        else { u = (x - X0) / (X1 - X0); v = 0.55 + yD[i] * 2.6; if (v < 0.01 || v > 0.99) continue; }
        Pp[3 * n] = u; Pp[3 * n + 1] = v; Pp[3 * n + 2] = 0;
        const k = Math.max(0.35, Math.max(col[3 * i], col[3 * i + 1], col[3 * i + 2]));
        Cc[3 * n] = col[3 * i] / k; Cc[3 * n + 1] = col[3 * i + 1] / k; Cc[3 * n + 2] = col[3 * i + 2] / k; n++;
      }
    }
    return n;
  }
  section.outline = mode => { // [u0, v0, u1, v1, ...] line segments
    const o = [];
    if (mode === 'end') {
      o.push(0, 0.1, 1, 0.1);
      if (F.tub) for (const d of [-1, 0, 1]) { const u = 0.5 + d / 2.5; o.push(u - 0.025, 0.02, u, 0.085, u, 0.085, u + 0.025, 0.02); } // ▲ = trough
    } else {
      const xc = 1, N = 40;
      for (const side of [1, -1]) for (let k = 0; k < N; k++) {
        const xa = k / N * xc, xb = (k + 1) / N * xc, ya = side > 0 ? blade.yuL(xa) : blade.ylL(xa), yb = side > 0 ? blade.yuL(xb) : blade.ylL(xb);
        o.push((xa - X0) / (X1 - X0), 0.55 + ya * 2.6, (xb - X0) / (X1 - X0), 0.55 + yb * 2.6);
      }
    }
    return o;
  };

  return {
    group, set, step, draw,
    setAmp(a) { amp = a; },
    setAlpha(fn) { for (const e of E) { const a = Math.min(Math.max(fn(e.r), 0), 22); e.al = a; e.ta = Math.tan(a * Math.PI / 180); } },
    count: () => nP,
    dbg: () => ({ E, F, RB, px, ph, pdr, alive }),
    section,
  };
}
