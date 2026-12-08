/* Schematic vortex layer ("示意、非模擬"): what the bionic features do to the flow near the blade, drawn from the
   literature, not computed. Every element follows a row of the Source Table approved 2026-12-08
   (full-text papers with annotated page screenshots; rows and crops listed in refs/refs.json):
   - Tubercles (T1-T6, Hansen et al. 2016 JFM 788, PIV at Re 2230, alpha 5 and 10 deg):
       one counter-rotating pair per wavelength, cores 0.3 lambda either side of each trough (Table 3);
       rotation gives upwash on the trough plane (p.25, Fig. 27-28); circulation grows to the trailing edge and the
       cores rise from about 0.15 lambda (x/c 0.4) to 0.3-0.5 lambda (TE) above the surface (Table 3 + Eq. 3.1);
       core width 0.25 lambda growing to 0.3-0.4 lambda (read from Fig. 5); brightness grows along the chord
       (circulation, Fig. 9) and with local angle of attack (Fig. 9; Rostamzadeh 2012); separation zone starting
       behind the trough near x/c 0.2 and widening toward the bifurcation lines behind the peaks (Fig. 21, alpha 10,
       p.20; drawn to 0.45 lambda). Vortex size also grows with amplitude A (cited, p.4): not modelled.
   - Serrations (S1-S4, Avallone et al. 2016 PoF 28, 2018 JFM 848):
       one streamwise vortex along each tooth edge, cores on the suction side, the pair on a tooth counter-rotating
       (2016 Fig. 6, p.11); mean flow seeps from the suction side down through the gaps (2016 p.11, Fig. 7);
       near-wall flow outward near the root, inward around half length (2018 Fig. 14-15); vortex cores closer to
       the surface toward the tip (2016 p.11); coherent vortices in the gap convect at about 0.7 U, edge vortices
       slower (2018 p.20; "slower" has no number: drawn 0.5 U); surface pressure fluctuation halving from root to
       tip over the tooth (2018 Fig. 17), noise mainly from the root (Fig. 10). The vortex DIAMETER has no source:
       those vortices are drawn grey. Rotation sense: the near-wall flow under each edge core points outward,
       matching the outward motion these vortices cause near the root (2016 p.11) - our inference, not stated.
       Speeds are fractions of the local BEMT relative speed W (see "Fusion" below).
   - Riblets (R1, R4, R5, Choi, Moin & Kim 1993 JFM 255; Endrikat et al. 2021 JFM 913):
       near-wall streamwise vortices stay above the crests of small riblets (Choi Fig. 26, p.34);
       diameter about 30 and centre about 20 wall units (Choi p.34 citing Kim 1987; p.26), drawn as diameter 2 s
       and centre 1.3 s above the crest for s+ about 15 (our inference); high wall shear at the crests (Choi Fig. 6);
       no spanwise Kelvin-Helmholtz rollers for 90 deg grooves (Endrikat 2021). Valid only in a turbulent
       boundary layer (Choi p.15).
   Fusion with the airflow (2026-12-08): the layer draws no particles of its own. It holds "tubes" (core path, radius,
   spin); js/scene.js hands some of its airflow particles to a tube near the leading edge, moves them along it on the
   SAME clock as every other particle (speed = a fraction of the local BEMT relative speed W(r) times the shared
   slow-motion factor), then releases them into the wake, where their colour fades back to white.
   Convection speeds: edge vortices 0.5 W, seepage 0.7 W (2018 p.20, "slower" for the edge vortices has no number);
   tubercle vortices W, riblet vortices and near-wall paths 0.5 W, and the number of turns along a tube (tubercles
   1.5, serrations and riblets 2) have no source: display choices (AI). Both blades carry the layer. */
import * as THREE from 'three';

const R_M = 0.0635; // DA4002 radius, m
const COL = {
  tubA: new THREE.Color(0x5fd0ff), tubB: new THREE.Color(0xff8fc8), sep: 0xff6a5a,
  ser: new THREE.Color(0xd2d2dc), seep: new THREE.Color(0x8fd6a8), wall: new THREE.Color(0xffe08a),
  noise: new THREE.Color(0xff9a3d), rib: new THREE.Color(0xb7acff), crest: 0xffd2a0,
};
const lerp = (a, b, f) => a + (b - a) * f;
function table(xs, ys, x) {
  if (x <= xs[0]) return ys[0];
  if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
  let i = 0; while (xs[i + 1] < x) i++;
  return lerp(ys[i], ys[i + 1], (x - xs[i]) / (xs[i + 1] - xs[i]));
}

export function createVortexLayer(parent) {
  const group = new THREE.Group(); parent.add(group);
  let stat = new THREE.Group(), mirror = new THREE.Group(); group.add(stat, mirror); // mirror: the -x blade
  const glowMat = new THREE.PointsMaterial({ size: 4, sizeAttenuation: false, vertexColors: true, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false });

  let tubes = [], wsum = 0, alphaAt = () => 6, Wat = () => 10, on = true, t = 0;

  /* tube: core points (M x 3), radius per point, normal n2 per point (n1 = span +x), spin sign, colour,
     vf = convection speed as a fraction of the local W, turns along the tube, rW = span station for W and alpha,
     K = seeding weight */
  function addTube(core, rad, n2, o) {
    let L = 0; for (let i = 3; i < core.length; i += 3) L += Math.hypot(core[i] - core[i - 3], core[i + 1] - core[i - 2], core[i + 2] - core[i - 1]);
    const tb = { core, rad, n2, M: rad.length, L: Math.max(L, 1e-6), turns: 0, ...o };
    tubes.push(tb); wsum += o.K;
  }
  function lineObj(points, color, opacity) {
    const g = new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(...p)));
    return new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
  }

  function set(blade) {
    tubes = []; wsum = 0;
    for (const g of [stat, mirror]) { group.remove(g); g.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
    stat = new THREE.Group(); mirror = new THREE.Group(); group.add(stat, mirror);
    const F = blade.feat || {}, place = blade.place, frame = blade.frame;
    if (!place) return;
    const glow = [], glowC = [];

    // ---- tubercles: a counter-rotating pair per wavelength, centred on each trough ----
    if (F.tub) {
      const { lam, r0, r1, amp } = F.tub, X = [0.03, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
      const H = x => lam * table([0.03, 0.4, 0.6, 0.8, 1.0], [0.03, 0.16, 0.26, 0.30, 0.38], x); // core height
      const RC = x => lam * table([0.03, 0.4, 1.0], [0.03, 0.12, 0.18], x);                      // core radius
      for (let k = 0; ; k++) {
        const rt = r0 + lam * (0.75 + k); // sin(2 pi (r - r0)/lambda) = -1: trough
        if (rt > r1) break;
        if (amp(rt) < 0.3) continue; // faded-out ends of a tubercle range
        for (const side of [1, -1]) {
          const r = rt + side * 0.3 * lam, n = frame(r).n;
          const core = [], rad = [], n2 = [];
          for (const x of X) { core.push(...place(r, x, H(x))); rad.push(RC(x)); n2.push(...n); }
          // outboard core turns so that the fluid on its trough side moves up (upwash on the trough plane)
          addTube(core, rad, n2, { spin: side > 0 ? -1 : 1, color: side > 0 ? COL.tubA : COL.tubB, vf: 1, turns: 1.5, K: 16 * amp(rt), r: rt, rW: rt, kind: 'tub' });
          stat.add(lineObj(X.map(x => place(r, x, H(x))), side > 0 ? 0x5fd0ff : 0xff8fc8, 0.28));
        }
        // separation zone behind the trough from x/c about 0.2, widening toward the lines behind the peaks
        const sx = [0.2, 0.28, 0.36, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95, 1.0], tri = [];
        sx.forEach(x => { const w = lam * 0.43 * Math.min(1, Math.sqrt((x - 0.2) / 0.45)) + 0.02 * lam; tri.push(place(rt - w, x, 0.0006), place(rt + w, x, 0.0006)); });
        const g = new THREE.BufferGeometry(), v = new Float32Array(tri.length * 3); tri.forEach((p, i) => v.set(p, i * 3));
        const idx = []; for (let i = 0; i < sx.length - 1; i++) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setIndex(idx);
        stat.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: COL.sep, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })));
      }
    }

    // ---- serrations: edge vortices (grey: diameter has no source), seepage, near-wall flow, root noise ----
    if (F.ser) {
      const { r0, sHalf, sEnd, A_c } = F.ser, lift = 0.002 + (F.ser.te ? F.ser.te / 63.5 / 2 : 0);
      for (let rt = r0; rt <= sEnd + 1e-9; rt += 2 * sHalf) { // tooth tips (x/c 1); roots at rt +- sHalf (x/c 1 - A)
        const xr = 1 - A_c;
        for (const side of [-1, 1]) {
          const rr = rt + side * sHalf;
          if (rr < r0 - 1e-9 || rr > sEnd + 1e-9) continue;
          const core = [], rad = [], n2 = [], M = 10;
          for (let i = 0; i <= M; i++) {
            const f = i / M, r = lerp(rr, rt, f), x = lerp(xr, 1, f);
            const rc = 0.12 * sHalf * (1.4 - 0.8 * f); // cores nearer the surface toward the tip (2016 p.11)
            core.push(...place(r, x, lift + rc * 1.3)); rad.push(rc); n2.push(...frame(r).n);
          }
          // spin so that the near-wall flow under the core points outward (away from the tooth centre)
          stat.add(lineObj(Array.from({ length: M + 1 }, (_, i) => core.slice(3 * i, 3 * i + 3)), 0xd2d2dc, 0.35));
          addTube(core, rad, n2, { spin: side, color: COL.ser, vf: 0.5, turns: 2, K: 14, r: null, rW: rt, kind: 'ser' });
        }
        // surface pressure fluctuation over the tooth: uniform across, 1 at the root to 0.5 at the tip
        for (let i = 0; i <= 10; i++) {
          const f = i / 10, x = lerp(1 - A_c, 1, f), w = sHalf * (1 - f);
          for (let j = -3; j <= 3; j++) { const r = rt + w * j / 3; if (r < r0 - 1e-9 || r > sEnd + 1e-9) continue; glow.push(place(r, x, lift * 0.5, 'm')); glowC.push(1 - 0.5 * f); }
        }
        // seepage through the gap next to this tooth (gap centred on the outboard root)
        const rg = rt + sHalf;
        if (rg <= sEnd + 1e-9) for (const d of [-0.35, 0, 0.35]) {
          const r = rg + d * sHalf * 0.5, a = place(r, 1 - A_c * 0.7, lift + 0.004), b = place(r, 1 + A_c * 0.25, lift + 0.004, 'l');
          addTube([...a, ...b], [0, 0], [1, 0, 0, 1, 0, 0], { spin: 0, color: COL.seep, vf: 0.7, K: 3, r: null, rW: r, kind: 'seep' });
        }
        // near-wall streamlines on the tooth: outward near the root, inward around half length
        const hw = x => sHalf * (1 - (x - xr) / A_c);
        for (const sd of [-1, 1]) {
          const xa = xr + 0.05 * A_c, xb = xr + 0.25 * A_c, xc = xr + 0.45 * A_c, xd = xr + 0.65 * A_c;
          const o1 = place(rt + sd * 0.1 * hw(xa), xa, lift), o2 = place(rt + sd * 0.75 * hw(xb), xb, lift);
          const i1 = place(rt + sd * 0.85 * hw(xc), xc, lift), i2 = place(rt + sd * 0.2 * hw(xd), xd, lift);
          addTube([...o1, ...o2], [0, 0], [1, 0, 0, 1, 0, 0], { spin: 0, color: COL.wall, vf: 0.5, K: 2, r: null, rW: rt, kind: 'wall' });
          addTube([...i1, ...i2], [0, 0], [1, 0, 0, 1, 0, 0], { spin: 0, color: COL.wall, vf: 0.5, K: 2, r: null, rW: rt, kind: 'wall' });
        }
      }
    }

    // ---- riblets: near-wall streamwise vortices resting above the crests; high shear on the crests ----
    if (F.rib) {
      const { s, r0, r1, x0 } = F.rib, nG = Math.floor((r1 - r0) / s + 1e-9);
      const X1 = r => (F.ser && r >= F.ser.r0 && r <= F.ser.sEnd ? Math.min(F.rib.x1, 1 - F.ser.A_c) : F.rib.x1); // stop at the tooth root
      for (let k = 0; k <= nG; k += 4) { // crest lines (every 4th, to keep the view readable)
        const r = r0 + k * s, x1 = X1(r); if (x1 <= x0) continue;
        stat.add(lineObj([0, 0.25, 0.5, 0.75, 1].map(f => place(r, lerp(x0, x1, f), 0.0012)), COL.crest, 0.35));
      }
      for (let k = 3; k < nG; k += 9) {
        const r = r0 + k * s, x1 = X1(r); if (x1 - x0 < 0.1) continue;
        const xa = lerp(x0, x1, ((k * 0.37) % 1) * 0.6), xb = Math.min(x1, xa + 0.22);
        const core = [], rad = [], n2 = [];
        for (let i = 0; i <= 6; i++) { const x = lerp(xa, xb, i / 6); core.push(...place(r, x, 0.0012 + 1.3 * s)); rad.push(s); n2.push(...frame(r).n); }
        addTube(core, rad, n2, { spin: k % 2 ? 1 : -1, color: COL.rib, vf: 0.5, turns: 2, K: 18, r: null, rW: r, kind: 'rib' });
      }
    }

    if (glow.length) {
      const g = new THREE.BufferGeometry(), v = new Float32Array(glow.length * 3), c = new Float32Array(glow.length * 3);
      glow.forEach((p, i) => { v.set(p, i * 3); c.set([COL.noise.r * glowC[i], COL.noise.g * glowC[i], COL.noise.b * glowC[i]], i * 3); });
      g.setAttribute('position', new THREE.BufferAttribute(v, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      stat.add(new THREE.Points(g, glowMat));
    }
    stat.children.forEach(o => { const m = o.clone(); mirror.add(m); });
    mirror.rotation.y = Math.PI;
  }

  /* airflow particle hand-off (js/scene.js): seed(p) attaches p to a tube at its upstream end (either blade),
     advance(p, dt, slow) moves it; returns false when it leaves the tube. pos/col are written into out. */
  function seed(p) {
    if (!tubes.length) return false;
    let u = Math.random() * wsum, i = 0;
    while (i < tubes.length - 1 && (u -= tubes[i].K) > 0) i++;
    p.tb = tubes[i]; p.s = 0; p.ph = Math.random() * 6.283; p.sg = Math.random() < 0.5 ? 1 : -1;
    return true;
  }
  function advance(p, dt, slow) {
    const tb = p.tb, conv = tb.vf * Wat(tb.rW) * slow / R_M / tb.L; // path fraction per second, same clock as the airflow
    const br = tb.r == null ? 1 : Math.min(1.2, Math.max(0.25, alphaAt(tb.r) / 8)); // tubercles: stronger at higher alpha
    p.s += conv * dt;
    p.ph += tb.spin * tb.turns * 6.283 * conv * dt * br;
    return p.s < 1;
  }
  function pos(p, out) {
    const tb = p.tb, s = Math.min(p.s, 1), u = s * (tb.M - 1), j = Math.min(tb.M - 2, Math.floor(u)), f = u - j, a = 3 * j, b = a + 3;
    const rc = lerp(tb.rad[j], tb.rad[j + 1], f), cs = Math.cos(p.ph) * rc, sn = Math.sin(p.ph) * rc;
    const x = lerp(tb.core[a], tb.core[b], f) + cs + sn * lerp(tb.n2[a], tb.n2[b], f);
    const y = lerp(tb.core[a + 1], tb.core[b + 1], f) + sn * lerp(tb.n2[a + 1], tb.n2[b + 1], f);
    const z = lerp(tb.core[a + 2], tb.core[b + 2], f) + sn * lerp(tb.n2[a + 2], tb.n2[b + 2], f);
    out[0] = p.sg * x; out[1] = y; out[2] = p.sg * z;
    // brightness: tubercle vortices brighter toward the TE (circulation grows to the TE); others fade in and out
    const br = tb.r == null ? 1 : Math.min(1.2, Math.max(0.25, alphaAt(tb.r) / 8));
    const fade = tb.kind === 'tub' ? Math.min(1, s / 0.08) * (0.45 + 0.55 * s) * br : Math.min(1, s / 0.15) * 0.9;
    out[3] = tb.color.r * fade; out[4] = tb.color.g * fade; out[5] = tb.color.b * fade;
    return out;
  }

  function step(dt) {
    group.visible = on;
    if (!on) return;
    t += dt;
    glowMat.opacity = 0.65 + 0.35 * Math.sin(t * 3);
  }

  return {
    set, step, seed, advance, pos,
    hasTubes: () => on && tubes.length > 0,
    setAlpha(rr, al) { alphaAt = r => table(rr, al, r); },
    setW(fn) { Wat = fn; },
    setOn(v) { on = v; group.visible = v; },
    kinds: () => new Set(tubes.map(tb => tb.kind)),
  };
}
