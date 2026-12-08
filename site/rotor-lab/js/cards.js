/* Top strip: each design as a blackwall point cloud (crimson-magenta points, additive glow, a little jitter and grain),
   turning slowly. Style after lucassullivan0219.github.io/codrone/js/blackwall.js (Lucas's own effect); 2D canvas. */
import { buildBlade, bladePoints } from './blade.js?v=20261209a';

const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
const COLS = [[214, 40, 52], [232, 48, 112], [255, 120, 150]]; // crimson, magenta (hue 330-345), hot core

export function createCards(host, lab, designs, onPick) {
  const items = designs.map((d, i) => {
    const btn = document.createElement('button');
    btn.className = 'card'; btn.type = 'button'; btn.dataset.id = d.id; btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-label', d.name);
    btn.innerHTML = `<canvas></canvas><span></span><kbd>${i + 1}</kbd>`;
    btn.querySelector('span').textContent = d.name;
    btn.addEventListener('click', () => onPick(d.id));
    host.appendChild(btn);
    return { d, btn, cv: btn.querySelector('canvas'), pts: [], phase: i * 0.9 };
  });
  function setVariant(id, vid) {
    const it = items.find(x => x.d.id === id);
    if (it) it.pts = bladePoints(buildBlade(lab, vid));
  }
  function select(id) { items.forEach(it => it.btn.setAttribute('aria-pressed', String(it.d.id === id))); }

  function draw(it, t) {
    const cv = it.cv, w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    const a = it.phase + t * 0.17, ca = Math.cos(a), sa = Math.sin(a);
    const tilt = 0.62, ct = Math.cos(tilt), st = Math.sin(tilt);
    const f = Math.min(w * 0.47, h * 1.05), cx = w / 2, cy = h * 0.47;
    const q = Math.floor(t * 12);
    for (let i = 0; i < it.pts.length; i++) {
      const [x, y, z, kind] = it.pts[i];
      const X = x * ca + z * sa, Z = -x * sa + z * ca;     // spin about +y, same sense as the centre rotor (LE first)
      const Y = y * ct - Z * st, D = y * st + Z * ct;      // tilt toward the viewer
      const s = 3 / (3 + D);
      const jx = (rnd(i * 7 + q) - 0.5) * 0.6, jy = (rnd(i * 3 + q) - 0.5) * 0.6;
      const px = cx - X * f * s + jx,  // screen right = -x for this view direction (not mirrored)
      py = cy - Y * f * s * 1.0 + jy;
      if (kind === 0) { g.fillStyle = 'rgba(160,156,180,0.25)'; g.fillRect(px, py, 1, 1); continue; }
      const depth = Math.max(0, Math.min(1, 0.55 - D * 0.45));
      const c = kind > 1 ? COLS[2] : rnd(i) > 0.85 ? COLS[1] : COLS[0];
      const al = (0.18 + 0.5 * depth) * (kind > 1 ? 1 : 0.8);
      g.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${al.toFixed(3)})`;
      const sz = 1 + depth * 1.1;
      g.fillRect(px, py, sz, sz);
    }
    g.globalCompositeOperation = 'source-over';
  }
  function rnd(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  let last = 0, vis = true;
  new IntersectionObserver(es => { vis = es[0].isIntersecting; }).observe(host);
  function loop(t) {
    requestAnimationFrame(loop);
    if (!vis || document.hidden || t - last < 40) return;
    last = t;
    items.forEach(it => draw(it, REDUCE ? 0 : t / 1000));
  }
  requestAnimationFrame(loop);
  return { setVariant, select };
}
