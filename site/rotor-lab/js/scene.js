/* Centre view: the spinning blade (teardown-style studio light) and white airflow particles whose speed comes from
   the BEMT solution. Flow model (not a measured field): smooth actuator-disk axial velocity
       v(z) = V + u_a(rho) (1 + z / sqrt(z^2 + R^2))   (z > 0 downstream; u_a = induced velocity at the disk, per radius)
   so the far wake reaches V + 2 u_a; the streamtube radius follows continuity r(z) = r_d sqrt((V + u_a)/v(z)),
   and swirl u_t(z) = u_t,d (1 + z / sqrt(z^2 + R^2)) r_d / r(z) (angular momentum kept, none upstream).
   The view is in the BLADE's rotating frame (the camera turns with the rotor, as asked 2026-12-08): the blade stands
   still and the air streams past it at Omega r - u_t in the tangential direction, plus the axial speed above.
   Brightness follows the speed relative to the blade. Everything runs in slow motion: SLOW for the whole rotor,
   slower as the camera moves in (one factor for every particle, shown on the page), so the small vortex structures
   can be followed in a close-up.
   Fusion with the vortex layer (js/vortex.js): part of the swarm is seeded at the leading edge of either blade,
   handed to a vortex tube, carried along it on the same clock, then released into the wake as an ordinary
   particle whose colour fades back to white. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { bladeMesh } from './blade.js?v=20261209a';
import { createVortexLayer } from './vortex.js?v=20261209a';

export const SLOW = 1 / 80;
const R_M = 0.0635; // DA4002 radius, m
const N = 1800, NS = 2400, NT = N + NS, ZMIN = -0.7, ZMAX = 1.8, REL = 3.5; // NS: seeded at the blades; REL: s in the wake before re-seeding
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createScene(canvas, opt = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x050507, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  // close-up on the +x blade from the suction side, trailing edge toward the viewer
  // (direction as the 3D viewer on the bionic-rotor page: (0.9, 0.75, 1.1) from the part's centre)
  const camera = new THREE.PerspectiveCamera(32, 1, 0.01, 50);
  const TARGET = new THREE.Vector3(0.56, -0.02, 0), DIR = new THREE.Vector3(0.9, 0.75, 1.1).normalize();
  camera.position.copy(TARGET).addScaledVector(DIR, 1.55);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(TARGET);
  controls.enableDamping = true; controls.minDistance = 0.05; controls.maxDistance = 6; controls.enablePan = true;
  canvas.addEventListener('dblclick', () => { camera.position.copy(TARGET).addScaledVector(DIR, 1.55); controls.target.copy(TARGET); });
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 5, 2); scene.add(key);
  const rim = new THREE.DirectionalLight(0xb7acff, 1.4); rim.position.set(-3, 1, -4); scene.add(rim);
  scene.add(new THREE.AmbientLight(0xffffff, 0.12));

  // rotor
  const rotor = new THREE.Group(); scene.add(rotor);
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.3, roughness: 0.45, side: THREE.DoubleSide });
  // blade surface colour: grey, or a diverging scale for "this design minus baseline" per blade section (r/R)
  const C0 = new THREE.Color(0x5a5a66), CP = new THREE.Color(0x7d6bff), CN = new THREE.Color(0xff6a3d), tmp = new THREE.Color();
  let bladeGeo = null, shade = null; // shade: r/R -> value in [-1, 1] (NaN = no colour)
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x77777f, metalness: 0.1, roughness: 0.8 });
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(7 / 63.5, 7 / 63.5, 9 / 63.5, 40), hubMat); rotor.add(hub);
  let bladeObjs = [];
  const vortex = createVortexLayer(rotor); // schematic, literature-based (vortex.js)
  let vxOn = true, curBlade = null;
  const ribMat = new THREE.LineBasicMaterial({ color: 0xb7acff, transparent: true, opacity: 0.55 });

  // disk outline
  const ringGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 129 }, (_, i) => {
    const a = i / 128 * Math.PI * 2; return new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  }));
  scene.add(new THREE.Line(ringGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.08 })));

  // particles: streaks as line segments (head + tail), brightness = speed / vmax
  const seg = new Float32Array(NT * 6), col = new Float32Array(NT * 6);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(seg, 3));
  lg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const streaks = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(streaks);
  const head = new Float32Array(NT * 3), hcol = new Float32Array(NT * 3);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(head, 3));
  pg.setAttribute('color', new THREE.BufferAttribute(hcol, 3));
  const dots = new THREE.Points(pg, new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  streaks.frustumCulled = dots.frustumCulled = false;
  scene.add(dots);

  const P = Array.from({ length: NT }, (_, i) => (i < N ? spawn({}, true) : { seed: true, tb: null, rel: 0, z: 9 }));
  function spawn(p, anywhere) {
    const r0 = 0.16, r1 = 0.99, u = Math.random();
    p.rd = Math.sqrt(r0 * r0 + u * (r1 * r1 - r0 * r0)); // area-weighted disk radius
    p.th = Math.random() * Math.PI * 2;
    p.z = anywhere ? ZMIN + Math.random() * (ZMAX - ZMIN) : ZMIN + Math.random() * 0.15;
    return p;
  }

  let flow = { ua: [0.1], ut: [0], rr: [0.5], V: 0, vmax: 1 }, rpm = 5000;
  function lookup(arr, rd) { // linear in r/R on the BEMT stations
    const rr = flow.rr; if (rd <= rr[0]) return arr[0]; if (rd >= rr[rr.length - 1]) return arr[arr.length - 1];
    let i = 0; while (rr[i + 1] < rd) i++;
    const f = (rd - rr[i]) / (rr[i + 1] - rr[i]); return arr[i] + f * (arr[i + 1] - arr[i]);
  }
  function velocity(p) { // m/s, R = 1 length units; w = swirl of the air (absolute frame)
    const ua = Math.max(lookup(flow.ua, p.rd), 0.02), ut = lookup(flow.ut, p.rd), V = flow.V;
    const g = 1 + p.z / Math.hypot(p.z, 1);
    const v = V + ua * g;
    const r = Math.min(p.rd * Math.sqrt((V + ua) / Math.max(v, 0.05 * (V + ua))), 2.4);
    const w = p.z > 0 ? ut * g * p.rd / r : 0; // no swirl upstream of the disk (momentum theory)
    return { v, w, r };
  }

  const A = new Float32Array(6), Bq = new Float32Array(6);
  let slowF = 1;
  function freePos(p, out) { const q = velocity(p); out[0] = q.r * Math.cos(p.th); out[1] = -p.z; out[2] = q.r * Math.sin(p.th); return q; }
  function stepParticles(dt) {
    const k = dt * SLOW * slowF / R_M; // metres per second -> R per frame, slowed (shared by every particle)
    const vmax = flow.vmax, om = rpm / 60 * 2 * Math.PI; // rad/s (real)
    const dimFree = vxOn && vortex.hasTubes() ? 0.35 : 0.7;
    const tl = 1.6 / 60 / Math.max(dt, 1e-3); // tail = 7 frames at 60 fps, independent of the real frame time
    for (let i = 0; i < NT; i++) {
      const p = P[i];
      let reborn = false, r = 0, g = 0, b = 0;
      if (p.seed && !p.tb && p.rel <= 0) { // seeded particle waiting: start at a blade's leading edge (or stay hidden)
        if (!(vxOn && vortex.seed(p))) { seg.fill(0, i * 6, i * 6 + 6); col.fill(0, i * 6, i * 6 + 6); hcol.fill(0, i * 3, i * 3 + 3); head.fill(0, i * 3, i * 3 + 3); continue; }
        reborn = true;
      }
      if (p.tb) { // on a vortex tube
        vortex.pos(p, A);
        const still = vortex.advance(p, dt, SLOW * slowF);
        vortex.pos(p, Bq);
        if (!still) { // release into the wake as an ordinary particle, keeping its colour for a while
          p.tint = [Bq[3], Bq[4], Bq[5]]; p.tb = null; p.rel = REL;
          p.rd = Math.hypot(Bq[0], Bq[2]); p.th = Math.atan2(Bq[2], Bq[0]); p.z = -Bq[1];
        }
        r = Bq[3]; g = Bq[4]; b = Bq[5];
      } else { // free flow (actuator-disk field)
        let q = freePos(p, A);
        p.z += q.v * k; p.th += (om * q.r * R_M - q.w) / (Math.max(q.r, 0.05) * R_M) * R_M * k;
        if (p.seed) { p.rel -= dt; if (p.rel <= 0 || p.z > ZMAX) { p.rel = 0; p.z = 9; seg.fill(0, i * 6, i * 6 + 6); col.fill(0, i * 6, i * 6 + 6); hcol.fill(0, i * 3, i * 3 + 3); continue; } }
        else if (p.z > ZMAX) { spawn(p, false); reborn = true; }
        q = freePos(p, Bq);
        // upstream air (between the camera and the blade's suction side) is drawn dimmer so the blade stays visible
        const up = p.z < -0.08 ? 0.3 : 1;
        const sp = Math.hypot(q.v, om * q.r * R_M - q.w) / vmax, w = up * Math.min(1, 0.06 + 0.94 * sp * sp) * dimFree;
        if (p.seed) { // released: tint fades to white, then the particle fades out before it is re-seeded
          const f = Math.min(1, (REL - p.rel) / 1.5), fo = Math.min(1, p.rel / 0.8);
          r = (p.tint[0] * (1 - f) + w * f) * fo; g = (p.tint[1] * (1 - f) + w * f) * fo; b = (p.tint[2] * (1 - f) + w * f) * fo;
        } else { r = g = b = w; }
      }
      const t2 = reborn ? 0 : tl;
      seg.set([Bq[0] - (Bq[0] - A[0]) * t2, Bq[1] - (Bq[1] - A[1]) * t2, Bq[2] - (Bq[2] - A[2]) * t2, Bq[0], Bq[1], Bq[2]], i * 6);
      col.set([0, 0, 0, r * 0.9, g * 0.9, b * 0.9], i * 6);
      head.set([Bq[0], Bq[1], Bq[2]], i * 3); hcol.set([r, g, b], i * 3);
    }
    lg.attributes.position.needsUpdate = lg.attributes.color.needsUpdate = true;
    pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = true;
  }

  function setBlade(blade) {
    bladeObjs.forEach(o => { rotor.remove(o); o.geometry.dispose(); });
    bladeObjs = [];
    curBlade = blade; vortex.set(blade);
    const m = bladeMesh(blade);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
    geo.setIndex(m.indices); geo.computeVertexNormals();
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(m.positions.length), 3));
    bladeGeo = geo; paint();
    for (const s of [1, -1]) {
      const mesh = new THREE.Mesh(geo, bladeMat);
      if (s < 0) mesh.rotation.y = Math.PI;
      rotor.add(mesh); bladeObjs.push(mesh);
      if (blade.lines.length) {
        const pts = []; for (const l of blade.lines) for (let i = 0; i < l.length - 1; i++) pts.push(new THREE.Vector3(...l[i]), new THREE.Vector3(...l[i + 1]));
        const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), ribMat);
        if (s < 0) lines.rotation.y = Math.PI;
        rotor.add(lines); bladeObjs.push(lines);
      }
    }
  }

  function paint() {
    if (!bladeGeo) return;
    const P = bladeGeo.attributes.position.array, C = bladeGeo.attributes.color.array;
    for (let i = 0; i < P.length; i += 3) {
      const v = shade ? shade(P[i]) : NaN;
      if (!isFinite(v)) tmp.copy(C0); else tmp.copy(C0).lerp(v > 0 ? CP : CN, Math.min(1, Math.abs(v)));
      C[i] = tmp.r; C[i + 1] = tmp.g; C[i + 2] = tmp.b;
    }
    bladeGeo.attributes.color.needsUpdate = true;
  }
  function setShade(f) { shade = f; paint(); }

  function setFlow(sol, rot) {
    const rr = sol.els.map(e => e.r / rot.R), ua = sol.els.map(e => e.ua), ut = sol.els.map(e => e.ut);
    const om = sol.rpm / 60 * 2 * Math.PI;
    const vmax = Math.max(0.5, ...ua.map((u, i) => Math.hypot(sol.V + 2 * Math.max(u, 0), om * rr[i] * R_M)));
    flow = { rr, ua, ut, V: sol.V, vmax };
    vortex.setAlpha(rr, sol.els.map(e => e.alpha));
    const W = sol.els.map(e => e.W);
    vortex.setW(r => { let i = 0; if (r <= rr[0]) return W[0]; if (r >= rr[rr.length - 1]) return W[W.length - 1];
      while (rr[i + 1] < r) i++; return W[i] + (r - rr[i]) / (rr[i + 1] - rr[i]) * (W[i + 1] - W[i]); });
    rpm = sol.rpm;
    return vmax;
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);

  let last = performance.now(), visible = true;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(canvas);
  function loop(t) {
    requestAnimationFrame(loop);
    if (!visible || document.hidden) { last = t; return; }
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    const dist = camera.position.distanceTo(controls.target), f = Math.min(1, Math.max(0.006, Math.pow(dist / 1.55, 1.6)));
    if (Math.abs(f / slowF - 1) > 0.02) { slowF = f; if (opt.onSlow) opt.onSlow(Math.round(1 / (SLOW * slowF))); }
    if (!REDUCE) { stepParticles(dt); vortex.step(dt); } // the rotor stays still: the camera turns with it
    controls.update();
    renderer.render(scene, camera);
  }
  resize();
  if (REDUCE) { for (let i = 0; i < 40; i++) stepParticles(0.05); vortex.step(0.5); }
  requestAnimationFrame(loop);
  // vortex layer on/off; close-up on the region where the current design's features sit
  function setVortex(on) { vxOn = on; vortex.setOn(on); if (!on) P.forEach(p => { if (p.seed) { p.tb = null; p.rel = 0; } }); if (REDUCE) vortex.step(0); }
  function focus() {
    if (!curBlade || !curBlade.place) return;
    const F = curBlade.feat || {};
    const at = F.rib ? [0.7, 0.62] : F.ser ? [Math.min(0.62, F.ser.sEnd), 0.9] : F.tub ? [Math.min(0.3, F.tub.r1 - 0.03), 0.55] : [0.6, 0.5];
    const p = new THREE.Vector3(...curBlade.place(at[0], at[1], 0));
    controls.target.copy(p); camera.position.copy(p).addScaledVector(DIR, F.rib ? 0.09 : F.ser ? 0.24 : 0.16);
  }
  return { setBlade, setFlow, setShade, setVortex, focus };
}
