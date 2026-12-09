/* Top strip: each design as a blackwall point cloud (crimson-magenta points, additive glow, a little jitter and grain),
   turning slowly. Style after lucassullivan0219.github.io/codrone/js/blackwall.js (same author's effect); 2D canvas. */
import { buildBlade, bladePoints } from './blade.js?v=20261211a';

const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches, DEBUG = /[?&]debug/.test(location.search);
const COLS = [[214, 40, 52], [232, 48, 112], [255, 120, 150]]; // crimson, magenta (hue 330-345), hot core

export function createCards(host, lab, designs, onPick) {
  const items = designs.map((d, i) => {
    const btn = document.createElement('button');
    btn.className = 'card'; btn.type = 'button'; btn.dataset.id = d.id; btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-label', d.name);
    btn.innerHTML = `<canvas></canvas><span></span><kbd>${i + 1}</kbd>`;
    btn.querySelector('span').textContent = d.card || d.name; // d.card: optional short label with a line break
    btn.addEventListener('click', () => onPick(d.id));
    host.appendChild(btn);
    return { d, btn, cv: btn.querySelector('canvas'), pts: [], phase: i * 0.9 };
  });
  // at most MAXP points per card (every n-th point; highlighted points kept first), drawn in colour/depth buckets:
  // one fill per bucket instead of one fillStyle string per point (was about 36 ms a frame for the six cards)
  const MAXP = 1600, NB = 6;
  function setVariant(id, vid) {
    const it = items.find(x => x.d.id === id);
    if (!it) return;
    const all = bladePoints(buildBlade(lab, vid)), hot = all.filter(p => p[3] > 1), rest = all.filter(p => p[3] <= 1);
    // thin out by a hash, not every n-th point: the point lists alternate between blades, so a fixed stride could keep one blade only
    const keepHot = hot.length > MAXP / 3 ? hot.filter((_, i) => rnd(i * 13 + 5) < (MAXP / 3) / hot.length) : hot;
    const fr = Math.min(1, (MAXP - keepHot.length) / Math.max(1, rest.length));
    it.pts = rest.filter((_, i) => fr >= 1 || rnd(i * 17 + 3) < fr).concat(keepHot);
    it.ci = new Uint8Array(it.pts.length).map((_, i) => it.pts[i][3] === 0 ? 3 : it.pts[i][3] > 1 ? 2 : rnd(i) > 0.85 ? 1 : 0);
    it.sx = new Float32Array(it.pts.length); it.sy = new Float32Array(it.pts.length); it.bk = new Uint8Array(it.pts.length);
  }
  function select(id) {
    items.forEach(it => it.btn.setAttribute('aria-pressed', String(it.d.id === id)));
    const b = items.find(it => it.d.id === id); // phone: the strip scrolls sideways; keep the chosen card in view
    if (b && host.scrollWidth > host.clientWidth) { const l = b.btn.offsetLeft - host.offsetLeft, w = b.btn.offsetWidth;
      if (l < host.scrollLeft || l + w > host.scrollLeft + host.clientWidth) host.scrollLeft = l - (host.clientWidth - w) / 2; }
  }
  const STY = []; // [colour][depth bucket] -> fillStyle, computed once
  for (let c = 0; c < 3; c++) { STY.push([]); for (let k = 0; k < NB; k++) { const dep = (k + 0.5) / NB, al = (0.18 + 0.5 * dep) * (c === 2 ? 1 : 0.8);
    STY[c].push(`rgba(${COLS[c][0]},${COLS[c][1]},${COLS[c][2]},${al.toFixed(3)})`); } }

  function draw(it, t) {
    const cv = it.cv, w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h || !it.pts.length) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    const a = it.phase + t * 0.17, ca = Math.cos(a), sa = Math.sin(a);
    const tilt = 0.62, ct = Math.cos(tilt), st = Math.sin(tilt);
    const f = Math.min(w * 0.47, h * 1.05), cx = w / 2, cy = h * 0.47;
    const q = Math.floor(t * 12), P = it.pts, sx = it.sx, sy = it.sy, bk = it.bk;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], x = p[0], y = p[1], z = p[2];
      const X = x * ca + z * sa, Z = -x * sa + z * ca;     // spin about +y, same sense as the centre rotor (LE first)
      const Y = y * ct - Z * st, D = y * st + Z * ct;      // tilt toward the viewer
      const s = 3 / (3 + D);
      sx[i] = cx - X * f * s + (rnd(i * 7 + q) - 0.5) * 0.6;  // screen right = -x for this view direction (not mirrored)
      sy[i] = cy - Y * f * s + (rnd(i * 3 + q) - 0.5) * 0.6;
      bk[i] = Math.min(NB - 1, Math.floor(Math.max(0, Math.min(1, 0.55 - D * 0.45)) * NB));
    }
    const ci = it.ci;
    g.fillStyle = 'rgba(160,156,180,0.25)'; g.beginPath();
    for (let i = 0; i < P.length; i++) if (ci[i] === 3) g.rect(sx[i], sy[i], 1, 1);
    g.fill();
    for (let c = 0; c < 3; c++) for (let k = 0; k < NB; k++) {
      const sz = 1 + (k + 0.5) / NB * 1.1; let any = false;
      g.beginPath();
      for (let i = 0; i < P.length; i++) if (ci[i] === c && bk[i] === k) { g.rect(sx[i], sy[i], sz, sz); any = true; }
      if (any) { g.fillStyle = STY[c][k]; g.fill(); }
    }
    g.globalCompositeOperation = 'source-over';
  }
  function rnd(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  let last = 0, vis = true;
  new IntersectionObserver(es => { vis = es[0].isIntersecting; }).observe(host);
  function loop(t) {
    requestAnimationFrame(loop);
    if (!vis || document.hidden || t - last < 50) return; // 20 fps is enough for a slow turn
    last = t;
    const t0 = performance.now();
    items.forEach(it => draw(it, REDUCE ? 0 : t / 1000));
    if (DEBUG) window.__cardsMs = performance.now() - t0;
  }
  requestAnimationFrame(loop);
  return { setVariant, select };
}
