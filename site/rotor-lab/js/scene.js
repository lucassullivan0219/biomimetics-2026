/* Centre view, two modes, both side by side (left = the baseline, right = this design, one camera for both panels):
   - "compare" (default for a bionic design): a close-up of one span window drawn twice with the same camera,
     each with wind-tunnel style smoke lines (js/smoke.js) that show what each feature does to the flow next to the
     blade. The panel labels are drawn into the canvas.
   - "rotor": the whole rotor with white airflow particles whose speed comes from each rotor's own BEMT solution. Flow model (not a
     measured field): smooth actuator-disk axial velocity v(z) = V + u_a(rho) (1 + z / sqrt(z^2 + R^2)) (z > 0
     downstream), so the far wake reaches V + 2 u_a; streamtube radius from continuity; swirl only downstream
     (angular momentum kept). Brightness follows the speed relative to the blade.
   Both views are in the BLADE's rotating frame (the blade stands still, the air streams past it), in slow motion:
   SLOW for the whole rotor, slower as the camera moves in (one factor, shown on the page).
   Performance: no allocation in the per-frame loops; geometry buffers are reused. */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { bladeMesh, coneProfile, HUB } from './blade.js?v=20261212a';
import { createSmoke, smokeLayout } from './smoke.js?v=20261212a';

export const SLOW = 1 / 80;
const R_M = 0.0635; // DA4002 radius, m
const N = 2400, ZMIN = -0.7, ZMAX = 1.8;
const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
let wholeView = false; // more than 2 blades: home() frames the whole rotor so every blade and the nose cone are in view
const HOME_T = new THREE.Vector3(0.56, -0.02, 0), HOME_W = new THREE.Vector3(0, -0.05, 0), HOME_D = new THREE.Vector3(0.9, 0.75, 1.1).normalize();
// whole rotor: camera 60 deg above the disk plane (upstream side), so every blade and the nose cone are seen from above
const EL_W = 60 * Math.PI / 180, HOME_DW = new THREE.Vector3(0.6 * Math.cos(EL_W), Math.sin(EL_W), 0.8 * Math.cos(EL_W)).normalize();

export function createScene(canvas, opt = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setClearColor(0x050507, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(32, 1, 0.005, 50);
  camera.position.copy(HOME_T).addScaledVector(HOME_D, 1.55);
  let controls = null;
  function makeControls(up, target) { // OrbitControls keeps camera.up from construction: rebuild when "up" changes
    if (controls) controls.dispose();
    camera.up.copy(up);
    controls = new OrbitControls(camera, canvas);
    controls.target.copy(target); controls.enableDamping = true; controls.minDistance = 0.03; controls.maxDistance = 6; controls.enablePan = true;
  }
  makeControls(new THREE.Vector3(0, 1, 0), HOME_T);
  canvas.addEventListener('dblclick', () => home());
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 5, 2); scene.add(key);
  const rim = new THREE.DirectionalLight(0xb7acff, 1.4); rim.position.set(-3, 1, -4); scene.add(rim);
  scene.add(new THREE.AmbientLight(0xffffff, 0.12));

  // two rotors at the same place: this design (right panel) and the baseline (left panel)
  const rotor = new THREE.Group(), rotorB = new THREE.Group(); scene.add(rotor, rotorB); rotorB.visible = false;
  const bladeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.3, roughness: 0.45, side: THREE.DoubleSide });
  const baseMat = new THREE.MeshStandardMaterial({ color: 0x5a5a66, metalness: 0.3, roughness: 0.45, side: THREE.DoubleSide });
  const C0 = new THREE.Color(0x5a5a66), CP = new THREE.Color(0x7d6bff), CN = new THREE.Color(0xff6a3d), tmp = new THREE.Color();
  let bladeGeo = null, shade = null; // shade: r/R -> value in [-1, 1] (NaN = no colour)
  const hubMat = new THREE.MeshStandardMaterial({ color: 0x77777f, metalness: 0.1, roughness: 0.8 });
  scene.add(new THREE.Mesh(new THREE.CylinderGeometry(HUB.r, HUB.r, HUB.h, 40), hubMat));
  // kingfisher nose cone (shape concept only, not in BEMT or noise): smooth lathe on top of the hub, upstream side (+y)
  const cone = new THREE.Mesh(new THREE.LatheGeometry(coneProfile(HUB, 40).map(([r, y]) => new THREE.Vector2(r, y)), 48),
    new THREE.MeshStandardMaterial({ color: 0x5a5a66, metalness: 0.3, roughness: 0.45 })); // same look as the blades
  cone.visible = false;
  const ribMat = new THREE.LineBasicMaterial({ color: 0xb7acff, transparent: true, opacity: 0.55 });
  const objs = [], objsB = [];
  let curBlade = null, layout = null, mode = 'rotor', single = true;
  const smokeD = createSmoke(rotor), smokeB = createSmoke(rotorB);
  smokeD.group.visible = smokeB.group.visible = false;
  let alphaD = () => 8, alphaB = () => 8;

  const ringGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 129 }, (_, i) => {
    const a = i / 128 * Math.PI * 2; return new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  }));
  const disk = new THREE.Line(ringGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.08 }));
  scene.add(disk);

  // ---- reference drone (whole-rotor view): the camera turns with the blades, so the blades stand still; a faint,
  // see-through quadcopter (shape only, sizes without source) turns the other way at a compressed rate
  // omega = 0.5 rad/s x sqrt(RPM / 5000), so faster rotors turn visibly faster without a busy picture (user choice 2026-12-10)
  const droneMat = new THREE.MeshBasicMaterial({ color: 0x9a9ab4, transparent: true, opacity: 0.32, depthWrite: false, toneMapped: false });
  const droneEdge = new THREE.LineBasicMaterial({ color: 0xb8b8d0, transparent: true, opacity: 0.6, depthWrite: false });
  function makeDrone() { // this rotor at the origin; X frame, adjacent motors 1.15 D apart (no source: sketch)
    const G = new THREE.Group(), D2 = 2.3, c = D2 / Math.SQRT2, yA = -HUB.h / 2 - 0.12;
    const add = (geo, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, droneMat); m.position.set(x, y, z); m.rotation.y = ry; G.add(m);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), droneEdge); e.position.copy(m.position); e.rotation.y = ry; G.add(e); };
    const ctr = [c, 0], mpos = [[0, 0], [2 * c, 0], [c, c], [c, -c]];
    add(new THREE.BoxGeometry(0.9, 0.22, 0.55), ctr[0], yA - 0.04, ctr[1]);
    for (const [x, z] of mpos) { const dx = x - ctr[0], dz = z - ctr[1], L = Math.hypot(dx, dz);
      add(new THREE.BoxGeometry(L, 0.07, 0.16), ctr[0] + dx / 2, yA, ctr[1] + dz / 2, -Math.atan2(dz, dx));
      add(new THREE.CylinderGeometry(HUB.r * 1.5, HUB.r * 1.5, 0.22, 24), x, yA + 0.08, z); }
    for (const [x, z] of mpos.slice(1)) { const r = new THREE.Line(ringGeo, droneEdge); r.position.set(x, 0, z); G.add(r); }
    // prop guard around this rotor with six struts (no source: sketch), so the frame is in view in the close view too
    const gR = 1.1, gy = yA + 0.06, r0 = HUB.r * 1.5, guard = new THREE.Line(ringGeo, droneEdge);
    guard.scale.setScalar(gR); guard.position.y = gy; G.add(guard);
    add(new THREE.TorusGeometry(gR, 0.022, 6, 96).rotateX(Math.PI / 2), 0, gy, 0);
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) * Math.PI / 3;
      add(new THREE.BoxGeometry(gR - r0, 0.035, 0.05), Math.cos(a) * (gR + r0) / 2, gy, Math.sin(a) * (gR + r0) / 2, -a); }
    G.visible = false; scene.add(G); return G;
  }
  const droneD = makeDrone(), droneB = makeDrone();
  // one clock per panel for the drone and the air (2026-12-10: separate clocks made the air look like a tornado on a
  // merry-go-round): slow motion 1:80 x ROT_K, and x sqrt(5000/RPM) so faster rotors turn faster without a busy picture
  const ROT_K = 0.35, tsc = A => SLOW * slowF * ROT_K * Math.sqrt(5000 / Math.max(A.rpm, 1));
  const omOf = A => A.rpm / 60 * 2 * Math.PI;

  // ---- free airflow particles ("rotor" mode): streak (head + tail) and a dot; one set per rotor (design, baseline) ----
  const lin = (xs, ys, x) => { if (x <= xs[0]) return ys[0]; if (x >= xs[xs.length - 1]) return ys[ys.length - 1];
    let i = 0; while (xs[i + 1] < x) i++; return ys[i] + (x - xs[i]) / (xs[i + 1] - xs[i]) * (ys[i + 1] - ys[i]); };
  function makeAir(N) {
  const A = { flow: { ua: [0.1], ut: [0], rr: [0.5], V: 0, vmax: 1, W: [10] }, rpm: 5000 };
  const seg = new Float32Array(N * 6), col = new Float32Array(N * 6);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.BufferAttribute(seg, 3)); lg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const streaks = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const head = new Float32Array(N * 3), hcol = new Float32Array(N * 3);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(head, 3)); pg.setAttribute('color', new THREE.BufferAttribute(hcol, 3));
  const dots = new THREE.Points(pg, new THREE.PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  streaks.frustumCulled = dots.frustumCulled = false;
  const air = new THREE.Group(); air.add(streaks, dots); scene.add(air); A.group = air;
  const prd = new Float32Array(N), pth = new Float32Array(N), pz = new Float32Array(N);
  function spawn(i, anywhere) {
    const r0 = 0.16, r1 = 0.99, u = Math.random();
    prd[i] = Math.sqrt(r0 * r0 + u * (r1 * r1 - r0 * r0)); pth[i] = Math.random() * Math.PI * 2; // area-weighted
    pz[i] = anywhere ? ZMIN + Math.random() * (ZMAX - ZMIN) : ZMIN + Math.random() * 0.15;
  }
  for (let i = 0; i < N; i++) spawn(i, true);

  let qv = 0, qw = 0, qr = 0; // velocity() results (no allocation)
  function velocity(rd, z) { // m/s, R = 1 length units; qw = swirl of the air (absolute frame)
    const flow = A.flow, ua = Math.max(lin(flow.rr, flow.ua, rd), 0.02), ut = lin(flow.rr, flow.ut, rd), V = flow.V;
    const g = 1 + z / Math.hypot(z, 1);
    qv = V + ua * g;
    qr = Math.min(rd * Math.sqrt((V + ua) / Math.max(qv, 0.05 * (V + ua))), 2.4);
    qw = z > 0 ? ut * g * rd / qr : 0; // no swirl upstream of the disk (momentum theory)
  }
  A.step = function (dt) {
    const k = dt * tsc(A) / R_M, vmax = A.flow.vmax, om = omOf(A);
    const tl = 1.6 / 60 / Math.max(dt, 1e-3); // tail = 1.6 frames at 60 fps whatever the frame time
    for (let i = 0; i < N; i++) {
      velocity(prd[i], pz[i]);
      const ax = qr * Math.cos(pth[i]), ay = -pz[i], az = qr * Math.sin(pth[i]);
      pz[i] += qv * k; pth[i] += (om * qr * R_M - qw) / Math.max(qr, 0.05) * k;
      let reborn = false;
      if (pz[i] > ZMAX) { spawn(i, false); reborn = true; }
      velocity(prd[i], pz[i]);
      const bx = qr * Math.cos(pth[i]), by = -pz[i], bz = qr * Math.sin(pth[i]);
      const up = pz[i] < -0.08 ? 0.3 : 1, sp = Math.hypot(qv, om * qr * R_M - qw) / vmax; // upstream dimmer: blade stays visible
      const w = up * Math.min(1, 0.06 + 0.94 * sp * sp) * (wholeView ? 0.45 : 0.7), t2 = reborn ? 0 : tl, o = 6 * i;
      seg[o] = bx - (bx - ax) * t2; seg[o + 1] = by - (by - ay) * t2; seg[o + 2] = bz - (bz - az) * t2;
      seg[o + 3] = bx; seg[o + 4] = by; seg[o + 5] = bz;
      col[o] = col[o + 1] = col[o + 2] = 0; col[o + 3] = col[o + 4] = col[o + 5] = w * 0.9;
      head[3 * i] = bx; head[3 * i + 1] = by; head[3 * i + 2] = bz; hcol[3 * i] = hcol[3 * i + 1] = hcol[3 * i + 2] = w;
    }
    const nd = wholeView ? Math.round(N * 0.45) : N; lg.setDrawRange(0, 2 * nd); pg.setDrawRange(0, nd); // whole rotor: fewer particles, the blades stay visible
    lg.attributes.position.needsUpdate = lg.attributes.color.needsUpdate = true;
    pg.attributes.position.needsUpdate = pg.attributes.color.needsUpdate = true;
  };
  return A;
  }
  let slowF = 1, cAt = () => 0.15, splitRotor = false; // splitRotor: the design differs from the baseline (rotor view side by side)
  const airD = makeAir(N), airB = makeAir(N);
  let flow = airD.flow;
  function stepAir(dt) { airD.step(dt); if (splitRotor) airB.step(dt); }

  // ---- blades ----
  function meshesFor(blade, group, list, mat, withLines) {
    list.forEach(o => { group.remove(o); o.geometry.dispose(); }); list.length = 0;
    const m = bladeMesh(blade), geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
    geo.setIndex(m.indices); geo.computeVertexNormals();
    if (mat === bladeMat) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(m.positions.length), 3));
    const nB = blade.B || 2; // B blades equally spaced (360/B), all sharing one geometry
    let lgeo = null;
    if (withLines && blade.lines.length) {
      const pts = []; for (const l of blade.lines) for (let i = 0; i < l.length - 1; i++) pts.push(new THREE.Vector3(...l[i]), new THREE.Vector3(...l[i + 1]));
      lgeo = new THREE.BufferGeometry().setFromPoints(pts);
    }
    for (let k = 0; k < nB; k++) {
      const mesh = new THREE.Mesh(geo, mat); mesh.rotation.y = k * 2 * Math.PI / nB;
      group.add(mesh); list.push(mesh);
      if (lgeo) { const lines = new THREE.LineSegments(lgeo, ribMat); lines.rotation.y = mesh.rotation.y; group.add(lines); list.push(lines); }
    }
    return geo;
  }
  // span window of the close-up: the middle of where the features overlap, kept away from root and tip
  function focusR(F) {
    let a = 0.3, b = 0.9;
    for (const f of [F.tub, F.ser, F.rib]) if (f) { a = Math.max(a, f.r0); b = Math.min(b, f.sEnd || f.r1); }
    if (b - a < 0.1) { const f = F.ser || F.rib || F.tub; if (f) { a = Math.max(0.3, f.r0); b = Math.min(0.9, f.sEnd || f.r1); } }
    return Math.min(0.85, Math.max(0.35, (a + b) / 2));
  }
  function setBlade(blade, base, isBase = false) {
    curBlade = blade; const sp = !isBase; if (sp !== splitRotor) { splitRotor = sp; if (mode === 'rotor') home(); }
    const wv = (blade.B || 2) > 2; if (wv !== wholeView) { wholeView = wv; if (mode === 'rotor') home(); }
    bladeGeo = meshesFor(blade, rotor, objs, bladeMat, true); paint();
    cone.visible = blade.spinner === 'kingfisher'; if (cone.parent !== rotor) rotor.add(cone);
    meshesFor(base || blade, rotorB, objsB, baseMat, false);
    const F = blade.feat || {};
    single = isBase; // any change from the baseline (also 3 blades +2° without features) is compared side by side
    // tubercle dyes only when the window overlaps the tubercle span (root tubercles end at r/R 0.35, the window is further out)
    const rf = focusR(F), tubIn = !!(F.tub && rf - 0.06 < F.tub.r1 && rf + 0.06 > F.tub.r0);
    layout = smokeLayout(tubIn ? F : { ...F, tub: null }, rf);
    const serIn = !!(F.ser && layout.rB > F.ser.r0 && layout.rA < (F.ser.sEnd || F.ser.r1));
    insetModes = [...(tubIn ? ['end'] : []), ...(serIn ? ['side'] : [])];
    for (const k in olCache) delete olCache[k];
    smokeD.set(blade, layout, { alpha: alphaD }); smokeB.set(base || blade, layout, { alpha: alphaB });
    warm();
    if (mode === 'compare') cmpView();
    return { // features that actually appear in the smoke window (the legend lists only these)
      tub: layout.em.some(e => e.trough), rib: layout.em.some(e => e.tint === 'rib'), ser: serIn, tubIn: insetModes.includes('end') };
  }
  let lastSet = 0;
  function warm() { // fill the window with smoke at once (about 3 chords travelled); less while a slider is dragged
    const now = performance.now(), n = now - lastSet < 300 ? 12 : 48; lastSet = now;
    for (let i = 0; i < n; i++) { smokeD.step(0.065); if (!single) smokeB.step(0.065); }
    smokeD.draw(); smokeB.draw();
  }
  function paint() {
    if (!bladeGeo) return;
    const P = bladeGeo.attributes.position.array, C = bladeGeo.attributes.color.array;
    for (let i = 0; i < P.length; i += 3) {
      const v = shade && mode === 'rotor' ? shade(P[i]) : NaN;
      if (!isFinite(v)) tmp.copy(C0); else tmp.copy(C0).lerp(v > 0 ? CP : CN, Math.min(1, Math.abs(v)));
      C[i] = tmp.r; C[i + 1] = tmp.g; C[i + 2] = tmp.b;
    }
    bladeGeo.attributes.color.needsUpdate = true;
  }
  function setShade(f) { shade = f; paint(); }

  // sol/rot: this design; solB/rotB: the baseline (for the angle of attack and the particles of the left panel)
  function setFlow(sol, rot, solB, rotB) {
    const rr = sol.els.map(e => e.r / rot.R), ua = sol.els.map(e => e.ua), ut = sol.els.map(e => e.ut);
    const om = sol.rpm / 60 * 2 * Math.PI;
    const vmax = Math.max(0.5, ...ua.map((u, i) => Math.hypot(sol.V + 2 * Math.max(u, 0), om * rr[i] * R_M)));
    flow = airD.flow = { rr, ua, ut, V: sol.V, vmax, W: sol.els.map(e => e.W) }; airD.rpm = sol.rpm;
    cAt = r => lin(rot.rr, rot.cr, r);
    const al = sol.els.map(e => e.alpha); alphaD = r => lin(rr, al, r); smokeD.setAlpha(alphaD);
    if (solB) { const rb = solB.els.map(e => e.r / rotB.R), ab = solB.els.map(e => e.alpha); alphaB = r => lin(rb, ab, r); smokeB.setAlpha(alphaB);
      // the baseline's own particles: its own induced velocity and RPM; one brightness scale for both panels
      const omB = solB.rpm / 60 * 2 * Math.PI, uaB = solB.els.map(e => e.ua);
      const vB = Math.max(0.5, ...uaB.map((u, i) => Math.hypot(solB.V + 2 * Math.max(u, 0), omB * rb[i] * R_M)));
      airB.flow = { rr: rb, ua: uaB, ut: solB.els.map(e => e.ut), V: solB.V, vmax: Math.max(vmax, vB), W: solB.els.map(e => e.W) }; airB.rpm = solB.rpm;
      airD.flow.vmax = airB.flow.vmax;
      return airB.flow.vmax; }
    return vmax;
  }
  let ampNow = 1;
  let labNoise = null, labNoiseB = null; // the model's noise levels in words, one per panel next to its rings (ring size alone was misread)
  // dB: this design minus the original; lv: { base, des } in dB(A) (optional); extra: appended to the right panel label
  function setNoise(dB, extra = '', lv = null) {
    ampNow = isFinite(dB) ? Math.min(1.8, Math.max(0.45, Math.pow(10, dB / 20))) : 1;
    smokeD.setAmp(ampNow); smokeB.setAmp(1); // capped so rings stay in the panel; the labels give the numbers
    drop(labNoise); drop(labNoiseB);
    labNoise = labNoiseB = null;
    if (!isFinite(dB)) return;
    const n = x => x.toFixed(1) + ' dB(A)', ok = lv && isFinite(lv.base) && isFinite(lv.des);
    if (ok) labNoiseB = label(`橘圈＝噪音 ${n(lv.base)}`, '#ffa04a');
    const t = (ok ? `橘圈＝噪音 ${n(lv.des)}\n` : '橘圈＝噪音\n') + (Math.abs(dB) < 0.005 ? '和原槳一樣'
      : `比原槳${dB > 0 ? '吵' : '安靜'} ${Math.abs(dB).toFixed(2)}\u00a0dB（圈${dB > 0 ? '較大' : '較小'}）`) + (extra ? '\n' + extra : '');
    labNoise = label(t, '#ffa04a');
  }

  // ---- labels drawn into the canvas, so a screenshot of the canvas carries them ----
  // Crisp text (2026-12-10): each card is painted at the renderer's pixel ratio, one texel per device pixel, no mipmaps,
  // drawn at its own size (never scaled) on whole pixels; 14 px text, 12 px on narrow panels (< 420 px). Repainted when
  // the pixel ratio or the size class changes.
  const hud = new THREE.Scene(), hudCam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1);
  const FONT = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif', mg = document.createElement('canvas').getContext('2d');
  let hudK = 1, hudDpr = renderer.getPixelRatio();
  function repaint(m) {
    const d = hudDpr, k = hudK, paint = m.userData.paint, [w, h] = paint(mg, k, false);
    const cv = document.createElement('canvas'); cv.width = Math.ceil(w * d); cv.height = Math.ceil(h * d);
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); paint(g, k, true);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = tex.magFilter = THREE.LinearFilter;
    if (m.material.map) m.material.map.dispose(); m.material.map = tex; m.material.needsUpdate = true;
    m.userData.w = cv.width / d; m.userData.h = cv.height / d;
  }
  function card(paint, right = false) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, toneMapped: false }));
    m.userData.paint = paint; m.userData.right = right; repaint(m); hud.add(m); return m;
  }
  function drop(m) { if (!m) return; hud.remove(m); if (m.material.map) m.material.map.dispose(); m.material.dispose(); m.geometry.dispose(); }
  function hudScale(pw) { // size class of the panel and the pixel ratio: repaint every card when either changes
    const k = pw < 300 ? 12 / 14 : 1, d = renderer.getPixelRatio(); // 12 px only on a phone; side-by-side panels keep 14 px
    if (k === hudK && d === hudDpr) return; hudK = k; hudDpr = d; for (const m of hud.children) if (m.userData.paint) repaint(m);
  }
  const rbox = (g, w, h, a) => { g.fillStyle = `rgba(5,5,7,${a})`; g.beginPath(); g.roundRect ? g.roundRect(0, 0, w, h, 4) : g.rect(0, 0, w, h); g.fill(); };
  function label(text, color, fs0 = 14) { // a line break in the text = next line
    const ls = String(text).split('\n');
    return card((g, k, draw) => {
      const fs = Math.round(fs0 * k), lh = Math.round(fs * 1.4), px = 7, py = 4;
      g.font = `600 ${fs}px ${FONT}`;
      const w = Math.ceil(Math.max(...ls.map(t => g.measureText(t).width))) + 2 * px, h = ls.length * lh + 2 * py;
      if (draw) { rbox(g, w, h, 0.82); g.fillStyle = color; g.textBaseline = 'middle'; ls.forEach((t, i) => g.fillText(t, px, py + i * lh + lh / 2 + 0.5)); }
      return [w, h];
    });
  }
  let labTop = label('基準槳（沒有仿生構造）', '#d8d8e2'), labBot = label('這個設計', '#c9bfff');
  const labAx = label('氣流 → （前緣在左、尾緣在右）', '#9a98a8');
  const labDrone = label('淡色無人機是參照物（示意外形）\n畫面跟著槳轉，所以看起來是無人機在轉', '#b9b8cc', 13);
  // colour key drawn into the canvas (what each dye is: where it was released, not what it means)
  let legend = null, legendRow = false;
  function setLegend(items) {
    drop(legend); legend = null;
    if (!items || !items.length) return;
    // full key (one line per colour) on wide panels; a one-row key of short names when the panels sit side by side, so the
    // design's labels and the key do not cover the blade (the full text is in the 顏色說明 dialog)
    const full = (g, draw) => {
      const fs = 13, lh = Math.round(fs * 1.45), pad = 6, sw = 30;
      g.font = `500 ${fs}px ${FONT}`;
      const w = Math.ceil(Math.max(...items.map(([, t]) => g.measureText(t).width))) + sw + 2 * pad + 8, h = items.length * lh + 2 * pad;
      if (draw) { rbox(g, w, h, 0.93); g.textBaseline = 'middle';
        items.forEach(([c, t, ring], i) => { const y = pad + i * lh + lh / 2; g.strokeStyle = c; g.lineWidth = 2.5;
          g.beginPath(); if (ring) g.arc(pad + sw / 2, y, 6, 0, 6.283); else { g.moveTo(pad + 2, y); g.lineTo(pad + sw - 4, y); } g.stroke();
          g.fillStyle = '#e6e4ee'; g.fillText(t, pad + sw + 4, y + 0.5); }); }
      return [w, h];
    };
    const row = (g, draw) => {
      const fs = 13, h = Math.round(fs * 1.6) + 8, pad = 6, sw = 16, short = items.map(([c, t, ring]) => [c, t.split('：')[0], ring]);
      g.font = `500 ${fs}px ${FONT}`;
      const ws = short.map(([, t]) => Math.ceil(g.measureText(t).width) + sw + 12), w = ws.reduce((a, b) => a + b, 0) + 2 * pad;
      if (draw) { rbox(g, w, h, 0.9); g.textBaseline = 'middle'; let x = pad;
        short.forEach(([c, t, ring], i) => { const y = h / 2; g.strokeStyle = c; g.lineWidth = 2.5; g.beginPath();
          if (ring) g.arc(x + sw / 2, y, 5, 0, 6.283); else { g.moveTo(x, y); g.lineTo(x + sw, y); } g.stroke();
          g.fillStyle = '#e6e4ee'; g.fillText(t, x + sw + 4, y + 0.5); x += ws[i]; }); }
      return [w, h];
    };
    legend = card((g, k, draw) => (legendRow ? row : full)(g, draw), true);
  }
  function setLabels(top, bot) {
    drop(labTop); drop(labBot);
    labTop = label(top, '#d8d8e2'); labBot = label(bot, '#c9bfff');
  }
  let hudTop = 0; // px covered by the page's own view controls at the top-right: the top panel's labels sit right, below them
  function drawHud(ms, w, h, top = 0, right = false, stack = false) { // stack: the colour key joins the left column (narrow side-by-side panels)
    hudCam.right = w; hudCam.top = h; hudCam.updateProjectionMatrix();
    for (const m of hud.children) m.visible = false;
    const d = hudDpr, px = v => Math.round(v * d) / d; // whole device pixels: no half-pixel blur
    let y = h - 8 - (top < h - 70 ? top : 0);
    for (const m of ms) { if (!m) continue; m.visible = true; const mw = m.userData.w, mh = m.userData.h; m.scale.set(mw, mh, 1);
      if (m.userData.right && !stack) { m.position.set(px(w - 6 - mw) + mw / 2, px(h - 6 - mh) + mh / 2, 0); continue; }
      m.position.set((right ? px(w - 6 - mw) : 6) + mw / 2, px(y - mh) + mh / 2, 0); y -= mh + 4; }
    renderer.autoClear = false; renderer.clearDepth(); renderer.render(hud, hudCam); renderer.autoClear = true;
  }

  // ---- section insets (2D): what the top view cannot show, rotation about the flow direction and up/down ----
  const inset = new THREE.Scene(), insetCam = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1), IP = 6000;
  const ibg = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x0b0b12, toneMapped: false }));
  ibg.position.set(0.5, 0.5, -0.5); inset.add(ibg);
  const ipos = new Float32Array(IP * 3), icol = new Float32Array(IP * 3), ig = new THREE.BufferGeometry();
  ig.setAttribute('position', new THREE.BufferAttribute(ipos, 3)); ig.setAttribute('color', new THREE.BufferAttribute(icol, 3));
  const ipts = new THREE.Points(ig, new THREE.PointsMaterial({ size: 2.6, sizeAttenuation: false, vertexColors: true, toneMapped: false }));
  ipts.frustumCulled = false; inset.add(ipts);
  const iline = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x8a8a9a, toneMapped: false }));
  inset.add(iline);
  const frame = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[0.001, 0.001], [0.999, 0.001], [0.999, 0.999], [0.001, 0.999]].map(([a, b]) => new THREE.Vector3(a, b, 0))),
    new THREE.LineBasicMaterial({ color: 0x3a3a48, toneMapped: false }));
  inset.add(frame);
  let insetModes = []; // section insets: always on, a band over the bottom third of each smoke panel (2026-12-10)
  const insetLab = { end: label('截面：從尾緣往前看', '#c9c7d6', 13), side: label('側面：沿葉展看', '#c9c7d6', 13) };
  for (const m of Object.values(insetLab)) m.visible = false;
  const olCache = {};
  function drawInset(sm, mode, px0, py0, w, h, key) {
    const n = sm.section(mode, ipos, icol, IP);
    ig.setDrawRange(0, n); ig.attributes.position.needsUpdate = ig.attributes.color.needsUpdate = true;
    const ol = olCache[key + mode] || (olCache[key + mode] = sm.section.outline(mode));
    if (iline.userData.k !== key + mode) {
      iline.geometry.dispose(); iline.geometry = new THREE.BufferGeometry();
      const v = []; for (let i = 0; i < ol.length; i += 2) v.push(ol[i], ol[i + 1], 0);
      iline.geometry.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); iline.userData.k = key + mode;
    }
    // keep the content's 2.1 aspect (no stretched circles): widen the camera on the long side; background and frame fill the box
    const A = w / h / 2.1, ex = A > 1 ? (A - 1) / 2 : 0, ey = A < 1 ? (1 / A - 1) / 2 : 0;
    insetCam.left = -ex; insetCam.right = 1 + ex; insetCam.bottom = -ey; insetCam.top = 1 + ey; insetCam.updateProjectionMatrix();
    ibg.scale.set(1 + 2 * ex, 1 + 2 * ey, 1); frame.scale.set(1 + 2 * ex, 1 + 2 * ey, 1); frame.position.set(-ex, -ey, 0);
    renderer.setViewport(px0, py0, w, h); renderer.setScissor(px0, py0, w, h);
    renderer.autoClear = false; renderer.clearDepth(); renderer.render(inset, insetCam);
    // the inset's title, inside its top-left corner
    const lb = insetLab[mode]; hudCam.right = w; hudCam.top = h; hudCam.updateProjectionMatrix();
    for (const m of hud.children) m.visible = false;
    lb.visible = true; const sc = Math.min(1, (w - 12) / lb.userData.w); lb.scale.set(lb.userData.w * sc, lb.userData.h * sc, 1);
    lb.position.set(6 + lb.userData.w * sc / 2, Math.round((h - 6 - lb.userData.h * sc) * hudDpr) / hudDpr + lb.userData.h * sc / 2, 0);
    renderer.clearDepth(); renderer.render(hud, hudCam); lb.visible = false; renderer.autoClear = true;
  }
  const bandH = ph => (mode === 'compare' && insetModes.length ? Math.round(ph / 3) : 0); // section band: bottom third of a smoke panel
  function insets(sm, x, y, w, bh, key) { // the band at (x, y), w x bh: one box per mode, side by side
    if (!bh) return;
    renderer.setViewport(x, y, w, bh); renderer.setScissor(x, y, w, bh); renderer.setScissorTest(true);
    renderer.setClearColor(0x0b0b10, 1); renderer.clear(); renderer.setClearColor(0x050507, 1);
    const n = insetModes.length, g = 8, iw = Math.floor((w - g * (n + 1)) / n), ih = bh - 2 * g;
    insetModes.forEach((m, k) => drawInset(sm, m, x + g + k * (iw + g), y + g, iw, ih, key));
  }

  // ---- camera ----
  function cmpView() { // above the suction side of the window, tilted toward the root: chord left -> right, span up
    if (!curBlade || !layout) return;
    const rf = layout.rf, fr = curBlade.frame(rf), c = fr.c;
    const n = new THREE.Vector3(...fr.n), s = new THREE.Vector3(1, 0, 0);
    const tg = new THREE.Vector3(...curBlade.place(rf, 0.8, 0));
    const th = 0.8, dir = n.clone().multiplyScalar(Math.cos(th)).addScaledVector(s, -Math.sin(th)).normalize();
    makeControls(s, tg);
    const [w, h0] = panel(single ? 1 : 2), h = h0 - bandH(h0);
    const tv = Math.tan(camera.fov * Math.PI / 360), fitW = 1.2 * c / (tv * w / h), fitH = 0.75 * (layout.rB - layout.rA) / tv;
    camera.position.copy(tg).addScaledVector(dir, Math.max(fitW, fitH));
    controls.update();
  }
  // panel size: n = 2 -> side by side, or stacked (baseline on top) when the canvas is narrower than 520 px (phone)
  function panel(n) { const W = canvas.clientWidth || 800, H = canvas.clientHeight || 500;
    return n < 2 ? [W, H] : W < 520 ? [W, (H - 2) / 2] : [(W - 2) / 2, H]; }
  function home() {
    if (mode === 'compare') return cmpView();
    const t = wholeView ? HOME_W : HOME_T;
    makeControls(new THREE.Vector3(0, 1, 0), t);
    const [w, h] = panel(splitRotor ? 2 : 1), tv = Math.tan(camera.fov * Math.PI / 360);
    let d = Math.max(1.55, 0.95 / (tv * w / h)); // a narrow side-by-side panel: step back until the blade fits the width
    if (wholeView) d = Math.max(1.05 / tv, 1.15 / (tv * w / h)) + 0.15; // fit the disk (radius 1, seen at 60 deg) with a margin
    camera.position.copy(t).addScaledVector(wholeView ? HOME_DW : HOME_D, d); controls.update();
  }
  function setMode(m) {
    mode = m; airD.group.visible = airB.group.visible = disk.visible = m === 'rotor';
    const dark = m === 'compare' ? 0.55 : 1; bladeMat.color.setScalar(dark); baseMat.color.set(0x5a5a66).multiplyScalar(dark); // darker blade: the smoke colours read
    smokeD.group.visible = smokeB.group.visible = m === 'compare'; droneD.visible = droneB.visible = m === 'rotor';
    paint(); home();
  }

  function resize() { const w = canvas.clientWidth, h = canvas.clientHeight; if (w && h) renderer.setSize(w, h, false); }
  new ResizeObserver(resize).observe(canvas);

  function render() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const rot = mode === 'rotor', split = rot ? splitRotor : !single;
    renderer.setScissorTest(true);
    if (split) { // left = baseline, right = this design (phone: top / bottom); same camera, a 2 px divider
      const vert = w < 520, pw = vert ? w : Math.floor((w - 2) / 2), ph = vert ? Math.floor((h - 2) / 2) : h, SHIFT = 0.04;
      const bh = rot ? 0 : bandH(ph), mh = ph - bh; hudScale(pw);
      if (legend && legendRow !== (pw < 520)) { legendRow = pw < 520; repaint(legend); }
      camera.aspect = pw / mh; camera.updateProjectionMatrix();
      for (const left of [true, false]) {
        const x = vert || left ? 0 : w - pw, y = vert && left ? h - ph : 0;
        renderer.setViewport(x, y + bh, pw, mh); renderer.setScissor(x, y + bh, pw, mh);
        rotor.visible = !left; rotorB.visible = left;
        if (rot) { airD.group.visible = !left; airB.group.visible = left; droneD.visible = !left; droneB.visible = left; }
        if (!rot) camera.setViewOffset(pw, mh, -Math.round(pw * SHIFT), 0, pw, mh);
        renderer.render(scene, camera); camera.clearViewOffset();
        drawHud(rot ? [left ? labTop : labBot, labDrone] : left ? [labTop, labNoiseB, labAx] : [labBot, labNoise, legend], pw, mh, 0, false, true);
        if (!rot) insets(left ? smokeB : smokeD, x, y, pw, bh, left ? 'B' : 'D');
      }
      if (vert) { renderer.setViewport(0, ph, w, h - 2 * ph); renderer.setScissor(0, ph, w, h - 2 * ph); }
      else { renderer.setViewport(pw, 0, w - 2 * pw, h); renderer.setScissor(pw, 0, w - 2 * pw, h); }
      renderer.setClearColor(0x2a2a36, 1); renderer.clear(); renderer.setClearColor(0x050507, 1);
      if (rot) { airD.group.visible = airB.group.visible = true; }
    } else {
      const SHIFT = w < 600 ? 0.06 : 0.12, bh = rot ? 0 : bandH(h), mh = h - bh; hudScale(w); // share of the width
      if (legend && legendRow) { legendRow = false; repaint(legend); }
      camera.aspect = w / mh; camera.updateProjectionMatrix();
      rotor.visible = true; rotorB.visible = false; if (rot) { airB.group.visible = false; droneD.visible = true; droneB.visible = false; }
      renderer.setViewport(0, bh, w, mh); renderer.setScissor(0, bh, w, mh);
      if (!rot) camera.setViewOffset(w, mh, -Math.round(w * SHIFT), 0, w, mh);
      renderer.render(scene, camera); camera.clearViewOffset();
      drawHud(rot ? [labDrone] : [labTop, labAx], w, mh, hudTop);
      if (!rot) insets(smokeD, 0, 0, w, bh, 'D');
    }
    renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h);
    rotor.visible = true; rotorB.visible = false;
  }

  function advance(dt) {
    if (mode === 'rotor') { droneD.rotation.y -= omOf(airD) * tsc(airD) * dt; droneB.rotation.y -= omOf(airB) * tsc(airB) * dt; return stepAir(dt); }
    const rf = layout ? layout.rf : 0.65; // chords travelled at the window, slowed like the rest
    const dT = Math.min(0.05, dt * lin(flow.rr, flow.W, rf) / (cAt(rf) * R_M) * SLOW * slowF);
    smokeD.step(dT); if (!single) smokeB.step(dT);
    smokeD.draw(); if (!single) smokeB.draw();
  }
  function updSlow() {
    const dist = camera.position.distanceTo(controls.target), f = Math.min(1, Math.max(0.004, Math.pow(dist / 1.55, 1.6)));
    if (Math.abs(f / slowF - 1) > 0.02) slowF = f;
    const n = Math.round(1 / (mode === 'rotor' ? tsc(airD) : SLOW * slowF)); // the slow-motion factor shown under the view
    if (n !== updSlow.n) { updSlow.n = n; if (opt.onSlow) opt.onSlow(n); }
  }

  let last = performance.now(), visible = true;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(canvas);
  function loop(t) {
    requestAnimationFrame(loop);
    if (!visible || document.hidden) { last = t; return; }
    const dt = Math.min(0.05, (t - last) / 1000); last = t;
    updSlow();
    if (!REDUCE) advance(dt);
    controls.update();
    render();
  }
  resize();
  if (REDUCE) for (let i = 0; i < 40; i++) stepAir(0.05);
  requestAnimationFrame(loop);

  // test hook (?debug in the URL): render now and return the canvas as PNG; set the camera; step time
  if (/[?&]debug/.test(location.search)) window.__scene = {
    THREE, scene, camera, renderer, get controls() { return controls; },
    capture() { controls.update(); render(); return canvas.toDataURL('image/png'); },
    view(target, dir, dist) { controls.target.set(...target); camera.position.copy(controls.target).addScaledVector(new THREE.Vector3(...dir).normalize(), dist); controls.update(); },
    step(dt) { updSlow(); advance(dt); },
    hires(k) { renderer.setPixelRatio(k); resize(); },
    smoke: [smokeD, smokeB], drones: [droneB, droneD], hud,
    info: () => ({ mode, single, rf: layout && layout.rf, nD: smokeD.count(), nB: smokeB.count(), slow: Math.round(1 / (SLOW * slowF)),
                   blades: objs.filter(o => o.isMesh).length, bladesBase: objsB.filter(o => o.isMesh).length, cone: cone.visible, ringAmp: ampNow }),
  };
  return { setBlade, setFlow, setShade, setNoise, setMode, setLabels, setLegend, home, mode: () => mode, setHudTop(px) { hudTop = Math.max(0, px | 0); } };
}
