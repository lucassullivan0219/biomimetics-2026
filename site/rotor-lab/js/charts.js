/* Bottom charts as SVG, drawn at the real pixel size of their box (redrawn on resize). */
const NS = 'http://www.w3.org/2000/svg';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function nice(max) { const p = Math.pow(10, Math.floor(Math.log10(max || 1))), m = max / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; }

function chart(svg, draw) {
  let last = null;
  const go = () => { if (last) draw(svg, svg.clientWidth, svg.clientHeight, last); };
  new ResizeObserver(go).observe(svg);
  return d => { last = d; go(); };
}

/* series: [{x:[], y:[], color, dash, width}] ; opts: {xmin,xmax,xlabel,ticks} */
export const spanChart = svg => chart(svg, (s, W, H, { series, xlabel }) => {
  if (W < 40 || H < 30) return;
  const L = 34, Rm = 8, T = 6, Bm = 18, w = W - L - Rm, h = H - T - Bm;
  const ymax = nice(Math.max(1e-6, ...series.flatMap(q => q.y)) * 1.08);
  const X = x => L + (x - 0.1) / 0.9 * w, Y = y => T + h - Math.max(0, y) / ymax * h;
  let out = '';
  for (let k = 0; k <= 4; k++) { const v = ymax * k / 4, y = Y(v); out += `<line x1="${L}" x2="${W - Rm}" y1="${y}" y2="${y}" stroke="rgba(236,234,243,.06)"/><text x="${L - 5}" y="${y + 3}" text-anchor="end">${+v.toFixed(2)}</text>`; }
  for (const x of [0.2, 0.4, 0.6, 0.8, 1]) out += `<text x="${X(x)}" y="${H - 4}" text-anchor="middle">${x}</text>`;
  out += `<text x="${W - Rm}" y="${H - 4}" text-anchor="end" dy="-11">${esc(xlabel)}</text>`;
  for (const q of series) {
    const d = q.x.map((x, i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(q.y[i]).toFixed(1)}`).join('');
    out += `<path d="${d}" fill="none" stroke="${q.color}" stroke-width="${q.width || 1.8}" ${q.dash ? `stroke-dasharray="${q.dash}"` : ''}/>`;
  }
  s.innerHTML = out;
});

/* bands: freq[], a: values (variant), b: values (baseline) in dB(A); empty when the table does not cover the case */
export const specChart = svg => chart(svg, (s, W, H, { freq, a, b, msg, top: top0, bot: bot0 }) => {
  if (W < 40 || H < 30) return;
  const L = 30, Rm = 6, T = 6, Bm = 18, w = W - L - Rm, h = H - T - Bm;
  if (!a) { s.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle">${esc(msg || '')}</text>`; return; }
  const all = a.concat(b || []), top = top0 != null ? top0 : Math.ceil(Math.max(...all) / 10) * 10, bot = bot0 != null ? bot0 : Math.max(top - 60, Math.floor(Math.min(...all) / 10) * 10); // fixed range when given
  const Y = v => T + h - (Math.max(v, bot) - bot) / (top - bot) * h, n = freq.length, bw = w / n;
  let out = '';
  for (let v = bot; v <= top; v += 10) { const y = Y(v); out += `<line x1="${L}" x2="${W - Rm}" y1="${y}" y2="${y}" stroke="rgba(236,234,243,.06)"/><text x="${L - 4}" y="${y + 3}" text-anchor="end">${v}</text>`; }
  freq.forEach((f, i) => {
    const x = L + i * bw;
    if (b) out += `<rect x="${(x + bw * 0.1).toFixed(1)}" y="${Y(b[i]).toFixed(1)}" width="${(bw * 0.8).toFixed(1)}" height="${(T + h - Y(b[i])).toFixed(1)}" fill="rgba(236,234,243,.13)"/>`;
    out += `<rect x="${(x + bw * 0.25).toFixed(1)}" y="${Y(a[i]).toFixed(1)}" width="${(bw * 0.5).toFixed(1)}" height="${(T + h - Y(a[i])).toFixed(1)}" fill="#b7acff"/>`;
    if ([125, 500, 2000, 8000].includes(f) || (W > 520 && [250, 1000, 4000].includes(f))) out += `<text x="${(x + bw / 2).toFixed(1)}" y="${H - 4}" text-anchor="middle">${f >= 1000 ? f / 1000 + 'k' : f}</text>`;
  });
  out += `<text x="${W - Rm}" y="${H - 4}" text-anchor="end" dy="-11">Hz</text>`;
  s.innerHTML = out;
});
