/* Rotor lab: one state object; any input calls schedule() -> recompute() -> centre view and results. */
import { createScene } from './scene.js?v=20261209d';
import { createCards } from './cards.js?v=20261209d';
import { buildBlade } from './blade.js?v=20261209d';
import { GLOSSARY } from './glossary.js?v=20261209d';
import { spanChart, specChart } from './charts.js';

const B = window.LabBEMT, D = window.LabDesign, NZ = window.LabNoise;
const $ = id => document.getElementById(id);
const meta = $('meta');

let lab;
try { lab = await fetch('data/lab.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }); }
catch (e) { meta.textContent = '模擬資料載入失敗：' + e.message; throw e; }
const model = new B.Model(lab), nmodel = new NZ.Model(lab, B.Table);
const F = lab.features;

const DESIGNS = [
  { id: 'baseline', hash: 'baseline', name: '基準 DA4002', sub: 'UIUC 實測幾何、SDA1075 翼型，所有比較的對照組' },
  { id: 'tub', hash: 'tubercles', name: '鯨魚瘤突', sub: '前緣正弦波（Hansen 2010），全展長' },
  { id: 'ser', hash: 'serrations', name: '貓頭鷹鋸齒', sub: '尾緣鋸齒（Li 2018、Candeloro 2026）；L18 有 CAD，STE1／STE2 只按同一規則畫出、沒有 CAD' },
  { id: 'rib', hash: 'riblets', name: '鯊魚溝槽', sub: '吸力面順流向溝槽 r/R 0.45–0.95、x/c 0.40–0.85' },
  { id: 'combo', hash: 'combo', name: '組合（瘤突＋鋸齒）', sub: '槳根瘤突＋外段鋸齒，依半徑分段' },
  { id: 'combo3', hash: 'triple', name: '三合一', sub: '' }, // sub: sub3()
];
const SER_TE = { L18: ['thin', '0.4mm', '1.0mm', '1.5mm'], STE1: ['thin', '1.0mm'], STE2: ['thin'] };
const TE_LABEL = { thin: '薄', '0.4mm': '0.4 mm', '1.0mm': '1.0 mm', '1.5mm': '1.5 mm' };
const PRESETS = { current: { dcd: lab.defaults.dcd, snel: true, nCrit: 3, tipLoss: true, stations: 40 },
                  raw: { dcd: 0, snel: false, nCrit: 3, tipLoss: true, stations: 40 } };
const SEG_G = { tub: 'tubset', ser: 'ser', te: 'ser', rib: 'ribs', comboSer: 'combo', rt: 'combo', t3: 'combo3' };
const TUB_LABEL = { 'A2L7.5': 'A2 λ7.5', A4L15: 'A4 λ15', 'A4L7.5': 'A4 λ7.5' };
// triple: 'cad' = the printed CAD version (combo3), 'fuse' = every feature over its whole useful span, 'custom' = the sliders
const T3 = { cad: () => D.clone(D.preset(lab, 'combo3')), fuse: () => D.clone(lab.custom_ref['custom:fuse_all'].design) };
const RMIN = 0.15, RMAX = 0.99, RGAP = 0.02;
const DESIGN_G = { baseline: 'da4002', tub: 'tub', ser: 'ser', rib: 'rib', combo: 'combo', combo3: 'combo3' };

// ---------- term explanations: a "?" button on hover, a dialog on click ----------
function glossify(root = document) {
  root.querySelectorAll('[data-g]').forEach(el => {
    if (el.querySelector(':scope > .gq') || !GLOSSARY[el.dataset.g]) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'gq'; b.textContent = '?'; b.setAttribute('aria-label', '說明');
    el.appendChild(b);
  });
}
const gd = document.getElementById('gd');
function openGloss(key) {
  const g = GLOSSARY[key]; if (!g) return;
  document.getElementById('gd-t').innerHTML = g.t;
  document.getElementById('gd-b').innerHTML = g.b;
  document.getElementById('gd-s').innerHTML = (g.ev ? `<button type="button" class="evb" data-ev="${g.ev}">看論文截圖（證據）</button>` : '') +
    (g.s.length ? '依據<ul>' + g.s.map(x => `<li>${x}</li>`).join('') + '</ul>' : '');
  showGd();
}
function showGd() { if (gd.showModal) { if (!gd.open) gd.showModal(); } else gd.setAttribute('open', ''); gd.scrollTop = 0; }

// ---------- evidence: annotated paper screenshots (refs/refs.json, made by sim/export_lab_refs.py) ----------
// Open-licence (CC BY) crops are in refs/; the others only exist in the private copy of this page (refs-private/).
// A crop that is not there becomes a grey box with the figure number, the licence and the DOI.
let refs = null;
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
async function openEvidence(secs) {
  if (!refs) { try { refs = await fetch('refs/refs.json').then(r => r.json()); } catch (e) { return; } }
  const P = refs.papers, link = k => P[k].doi ? `https://doi.org/${P[k].doi}` : P[k].url || '';
  const box = (f, p) => `<div class="nosrc"><b>${esc(f.loc)}</b><span>${esc(p.short)}</span><span>${esc(p.lic)}：只放私人頁面</span>${link(f.paper) ? `<a href="${link(f.paper)}" target="_blank" rel="noopener">${p.doi ? 'DOI ' + esc(p.doi) : '原文'}</a>` : ''}</div>`;
  const fig = f => { const p = P[f.paper];
    return `<figure>${`<a class="im" href="${f.pub ? 'refs/' : 'refs-private/'}${f.f}" target="_blank" rel="noopener"><img loading="lazy" src="${f.pub ? 'refs/' : 'refs-private/'}${f.f}" alt="${esc(p.short + ' ' + f.loc)}"></a>`}<template>${box(f, p)}</template>` +
      `<figcaption>${esc(p.short)} ${esc(f.loc)} · ${esc(p.lic)}${f.pub ? '（標記為本專案所加）' : ''}</figcaption></figure>`; };
  let h = `<p>${esc(refs.note)}</p>`;
  for (const sec of secs) {
    h += `<h3>${esc(refs.sections[sec])}</h3>`;
    for (const r of refs.rows.filter(x => x.sec === sec))
      h += `<div class="ev"><p><b>${r.id}</b> ${esc(r.text)}${r.status ? ` <em>${esc(r.status)}</em>` : ''}</p>${r.note ? `<p class="evn">${esc(r.note)}</p>` : ''}` +
           (r.files.length ? `<div class="evg">${r.files.map(fig).join('')}</div>` : '') + '</div>';
  }
  const used = [...new Set(refs.rows.filter(x => secs.includes(x.sec)).flatMap(x => x.files.map(f => f.paper)))];
  document.getElementById('gd-t').textContent = '論文截圖：' + secs.map(k => refs.sections[k]).join('、');
  document.getElementById('gd-b').innerHTML = h;
  document.getElementById('gd-s').innerHTML = '論文<ul>' + used.map(k => `<li>${esc(P[k].cite)}${link(k) ? ` · <a href="${link(k)}" target="_blank" rel="noopener">${P[k].doi ? 'DOI ' + esc(P[k].doi) : '原文'}</a>` : ''} · ${esc(P[k].lic)}</li>`).join('') + '</ul>';
  showGd();
}
gd.addEventListener('error', e => { // missing private crop -> grey box
  const im = e.target; if (im.tagName !== 'IMG') return;
  const fg = im.closest('figure'), t = fg && fg.querySelector('template'); if (!t) return;
  im.closest('a').replaceWith(t.content.cloneNode(true));
}, true);
document.addEventListener('click', e => { const b = e.target.closest('.evb'); if (!b) return; e.preventDefault(); openEvidence(b.dataset.ev.split('')); });
document.addEventListener('click', e => {
  const b = e.target.closest('.gq'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  openGloss(b.parentElement.dataset.g);
}, true);
document.getElementById('gd-x').addEventListener('click', () => gd.close());
gd.addEventListener('click', e => { if (e.target === gd) gd.close(); });
glossify();

const OBS_LABEL = { plane: '槳盤面', '45below': '45°', axis: '正下方' };

const S = { design: 'baseline', preset: 'current', nCrit: 3, dcd: lab.defaults.dcd, snel: true, tipLoss: true, stations: 40,
  noise: 'amiet', obs: '45below', mode: 'rpm', rpm: 5000, V: 0, dB: 0,
  tub: 'A2L7.5', ser: 'L18', te: 'thin', rib: '300', comboSer: 'L18-0.4mm', rt: '0.35', tab: '0', shade: 'dT', view: 'cmp',
  t3: 'fuse', d3: T3.fuse(), last3: {} };


function vid(design = S.design) {
  switch (design) {
    case 'tub': return `tub/${S.tub}`;
    case 'ser': return `ser/${S.ser}/${SER_TE[S.ser].includes(S.te) ? S.te : 'thin'}`;
    case 'rib': return `rib/${S.rib}`;
    case 'combo': return `combo/${S.comboSer}/${S.rt}`;
    case 'combo3': return S.t3 === 'cad' ? 'combo3' : S.d3; // a design object (js/design.js) when adjusted
    default: return design;
  }
}
const designOf = v => (typeof v === 'string' ? D.preset(lab, v) : v);
const specsOf = v => (typeof v === 'string' ? v : D.stationSpec(lab, v, lab.rotor.r_over_R));
const f2 = x => (+x).toFixed(2);
function sub3() {
  if (S.t3 === 'cad') return '固定 CAD 版：瘤突到 r/R 0.35＋L18 鋸齒（尾緣 0.4 mm）＋溝槽 s 0.30 mm；三種效果在 BEMT 裡直接相乘／相加';
  const d = S.d3, p = [];
  if (d.tub) p.push(`瘤突 ${TUB_LABEL[d.tub.set]} r/R ${f2(Math.max(d.tub.r0, RMIN))}–${f2(d.tub.r1)}`);
  if (d.ser) p.push(`${d.ser.set} 鋸齒 ${TE_LABEL[d.ser.te]} r/R ${f2(d.ser.r0)}–${f2(d.ser.r1)}`);
  if (d.rib) p.push(`溝槽 ${d.rib.s} µm r/R ${f2(d.rib.r0)}–${f2(d.rib.r1)}`);
  return (S.t3 === 'fuse' ? '全疊加：' : '自訂：') + (p.join('、') || '三種構造都關掉了（等於基準槳）') + '；重疊處效果相乘／相加（假設）';
}
function hashOf(id) {
  const d = DESIGNS.find(x => x.id === id);
  return id === 'combo3' && S.t3 !== 'cad' ? d.hash + '=' + D.encode(S.d3) : d.hash;
}
function fromHash(h) { // '#triple=<design>' sets the adjustable triple; returns the design id or null
  const m = /^triple=(.+)$/.exec(h);
  if (m) {
    const d = D.decode(lab, decodeURIComponent(m[1])); if (!d) return null;
    for (const k of ['tub', 'ser', 'rib']) if (d[k]) { d[k].r0 = Math.max(RMIN, Math.min(d[k].r0, RMAX - RGAP)); d[k].r1 = Math.min(RMAX, Math.max(d[k].r1, d[k].r0 + RGAP)); }
    S.d3 = d; S.t3 = D.encode(d) === D.encode(T3.fuse()) ? 'fuse' : 'custom';
    return 'combo3';
  }
  const d = DESIGNS.find(x => x.hash === h);
  if (d && d.id === 'combo3') { S.t3 = 'cad'; S.d3 = T3.cad(); }
  return d ? d.id : null;
}

// ---------- views ----------
let slowTxt = '慢動作 1:80';
const scene = createScene($('scene'), { onSlow: n => { slowTxt = '慢動作 1:' + n; $('h-slow').textContent = slowTxt; } });
const cards = createCards($('cards'), lab, DESIGNS, id => pick(id));
DESIGNS.forEach(d => cards.setVariant(d.id, vid(d.id)));
const span = spanChart($('f-span')), spec = specChart($('f-spec'));

function pick(id) {
  S.design = id; cards.select(id);
  const d = DESIGNS.find(x => x.id === id);
  $('h-name').textContent = d.name; $('h-tag').dataset.g = DESIGN_G[d.id];
  heroSub(); renderDyn(); setBlade(); schedule();
}
function heroSub() {
  const d = DESIGNS.find(x => x.id === S.design);
  $('h-sub').textContent = d.id === 'combo3' ? sub3() : d.sub;
  const h = hashOf(S.design);
  if (location.hash.slice(1) !== h) history.replaceState(null, '', '#' + h);
}
let curFeat = {};
let baseBlade = null;
function setBlade() {
  const b = buildBlade(lab, vid()); curFeat = b.feat || {};
  if (!baseBlade) baseBlade = buildBlade(lab, 'baseline');
  scene.setBlade(b, baseBlade); cards.setVariant(S.design, vid());
  const d = DESIGNS.find(x => x.id === S.design);
  scene.setLabels('上：基準槳（沒有仿生構造）', '下：' + d.name + (S.design === 'combo3' ? '（' + ({ cad: 'CAD 版', fuse: '全疊加', custom: '自訂' })[S.t3] + '）' : ''));
  const keys = ['tub', 'ser', 'rib'].filter(k => curFeat[k]);
  scene.setLegend([...CANVAS_KEY.all, ...keys.flatMap(k => CANVAS_KEY[k]), ...CANVAS_KEY.ring]);
  viewUI();
}
// smoke-line legend: only the elements the current design has (see js/smoke.js and the "vortex" glossary entry)
const VX_ALL = [['#d2d8eb', '白：從前緣前方連續放出的煙（上下兩格同一位置、同一時間放）'], ['#ff9e33', '橘圈：尾緣發出的聲波，圈越大越亮＝噪音模型算出越吵（dB 差）']];
const VX_ITEMS = {
  tub: [['#ff4d38', '紅：凹處正後方放的煙。下格從 x/c 0.2 起抬高、散成一團團＝那一條分離；凸處後方的白煙仍貼著葉面'],
        ['linear-gradient(90deg,#ff73c7 50%,#4dd9ff 50%)', '粉／青：凹處兩側放的煙。下格被一對反向旋轉的渦捲成麻花，左右兩邊互為鏡像']],
  ser: [['#59ff80', '綠：穿過齒縫、跑到葉片下方的煙'], ['#d2d8eb', '尾跡：直尾緣後整排同步大幅上下捲（相干渦）；鋸齒後捲得小、各齒不同步']],
  rib: [['#ffe34d', '黃：貼著葉面放的煙。光滑面上左右飄、被往上拋；溝槽上方排直']],
};
const CANVAS_KEY = { // the colour key drawn into the canvas: where each dye was released (not what it means)
  all: [['#d2d8eb', '白：前緣前方放的煙']],
  tub: [['#ff4d38', '紅：凹處正後方放的煙'], ['#ff73c7', '粉：凹處左側放的煙'], ['#4dd9ff', '青：凹處右側放的煙']],
  ser: [['#59ff80', '綠：從齒縫穿到葉片下面的煙']],
  rib: [['#ffe34d', '黃：貼著葉面放的煙']],
  ring: [['#ff9e33', '橘圈：尾緣發出的聲波（越大＝越吵）', true]],
};
function viewUI() {
  const cmp = S.view === 'cmp', keys = ['tub', 'ser', 'rib'].filter(k => curFeat[k]);
  scene.setMode(cmp ? 'compare' : 'rotor');
  $('h-vxl').hidden = !cmp;
  $('h-flowl').hidden = cmp; $('h-shade').hidden = cmp || S.shade === 'off' || !keys.length;
  $('h-hint').innerHTML = cmp
    ? '近看一小段葉片（從吸力面上方看）：上＝基準、下＝這個設計，同一個鏡頭、同一處放煙<br>拖曳旋轉、滾輪縮放、雙擊回原位　<span id="h-slow"></span>　煙線為依論文的示意，不是流場模擬'
    : '視角跟著旋翼轉：葉片不動，粒子是流過葉片的空氣<br>拖曳旋轉、右鍵平移、滾輪縮放、雙擊回原位　<span id="h-slow"></span>　灰色槳轂：尺寸無來源';
  $('h-slow').textContent = slowTxt;
  placeVxl();
  $('h-vxl-u').innerHTML = [...VX_ALL.slice(0, 1), ...keys.flatMap(k => VX_ITEMS[k]), VX_ALL[1]].map(([c, t, sq]) => `<li><i class="${sq || ''}" style="background:${c}"></i><span>${t}</span></li>`).join('');
  $('h-ev').hidden = !keys.length;
}
function placeVxl() { const sub = $('h-sub'); $('h-vxl').style.top = (sub.offsetTop + sub.offsetHeight + 8) + 'px'; } // below the (wrapping) subtitle
new ResizeObserver(placeVxl).observe($('hero'));
$('h-vxt').addEventListener('click', e => { // the list is folded by default: the canvas carries its own colour key, so the view stays clear
  const u = $('h-vxl-u'), open = u.hidden; u.hidden = !open; e.currentTarget.setAttribute('aria-expanded', open);
  e.currentTarget.textContent = open ? '收起顏色說明 ▴' : '每種顏色的意思 ▾';
});
$('h-ev').addEventListener('click', () => openEvidence(['tub', 'ser', 'rib'].filter(k => curFeat[k]).map(k => ({ tub: 'T', ser: 'S', rib: 'R' })[k])));

// ---------- controls ----------
function seg(label, key, opts) {
  const vals = opts.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${String(S[key]) === v}">${t}</button>`).join('');
  const g = SEG_G[key] ? ` data-g="${SEG_G[key]}"` : '';
  return `<div class="ctl"><span><i${g}>${label}</i></span><div class="seg" data-k="${key}">${vals}</div></div>`;
}
function renderDyn() {
  let h = '';
  if (S.design === 'tub') h = seg('瘤突設定（A/c，λ/c）', 'tub', [['A2L7.5', 'A2 λ7.5'], ['A4L15', 'A4 λ15'], ['A4L7.5', 'A4 λ7.5']]);
  else if (S.design === 'ser') {
    if (!SER_TE[S.ser].includes(S.te)) S.te = 'thin';
    h = seg('鋸齒型式', 'ser', [['L18', 'L18'], ['STE1', 'STE1'], ['STE2', 'STE2']]) +
        seg('尾緣厚度（列印）', 'te', SER_TE[S.ser].map(t => [t, TE_LABEL[t]]));
  } else if (S.design === 'rib') h = seg('溝槽間距 s', 'rib', ['100', '200', '300', '400'].map(s => [s, s + ' µm']));
  else if (S.design === 'combo') h = seg('外段鋸齒', 'comboSer', [['L18-0.4mm', 'L18 ‧ 0.4 mm'], ['STE1-thin', 'STE1 ‧ 薄']]) +
        seg('瘤突終止 r/R', 'rt', ['0.25', '0.35', '0.45', '0.55'].map(r => [r, r]));
  else if (S.design === 'combo3') h = seg('三合一版本', 't3', [['cad', 'CAD 版'], ['fuse', '全疊加'], ['custom', '自訂']]) + feat3();
  else h = '<p class="note" style="margin:0">基準槳沒有仿生參數。點上方卡片換設計。</p>';
  $('dyn').innerHTML = h;
  glossify($('dyn'));
}
// adjustable triple: per feature an on/off toggle, its setting and an r/R range (two sliders); any change makes it 'custom'
function feat3() {
  const d = S.d3, rr = (f, x) => `<div class="rr"><span class="fill" style="${fillOf(x)}"></span><input type="range" min="${RMIN}" max="${RMAX}" step="0.01" value="${Math.max(x.r0, RMIN)}" data-f="${f}" data-e="r0" aria-label="起點 r/R"><input type="range" min="${RMIN}" max="${RMAX}" step="0.01" value="${x.r1}" data-f="${f}" data-e="r1" aria-label="終點 r/R"></div>`;
  const tk = (key, cur, opts) => `<div class="seg" data-tk="${key}">${opts.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${String(cur) === v}">${t}</button>`).join('')}</div>`;
  const head = (f, name, g) => `<span class="fh"><button type="button" class="tg" data-f="${f}" aria-pressed="${!!d[f]}">${d[f] ? '開' : '關'}</button><i data-g="${g}">${name}</i><b id="o3-${f}">${d[f] ? 'r/R ' + f2(Math.max(d[f].r0, RMIN)) + '–' + f2(d[f].r1) : ''}</b></span>`;
  let h = `<div class="f3${d.tub ? '' : ' off'}">${head('tub', '鯨魚瘤突', 'tubset')}`;
  if (d.tub) h += tk('tub.set', d.tub.set, Object.keys(TUB_LABEL).map(k => [k, TUB_LABEL[k]])) + rr('tub', d.tub);
  h += `</div><div class="f3${d.ser ? '' : ' off'}">${head('ser', '貓頭鷹鋸齒', 'ser')}`;
  if (d.ser) h += `<div class="two">${tk('ser.set', d.ser.set, ['L18', 'STE1', 'STE2'].map(k => [k, k]))}${tk('ser.te', d.ser.te, SER_TE[d.ser.set].map(t => [t, TE_LABEL[t]]))}</div>` + rr('ser', d.ser);
  h += `</div><div class="f3${d.rib ? '' : ' off'}">${head('rib', '鯊魚溝槽', 'ribs')}`;
  if (d.rib) h += tk('rib.s', d.rib.s, F.riblet_s.map(s => [String(s), s + ' µm'])) + rr('rib', d.rib);
  return h + '</div><p class="note n3" data-g="fusion">重疊處：效果相乘／相加，沒有算交互作用</p>';
}
function fillOf(o) { const p = x => ((Math.max(x, RMIN) - RMIN) / (RMAX - RMIN) * 100).toFixed(1); return `left:${p(o.r0)}%;right:${(100 - p(o.r1)).toFixed(1)}%`; }
const DEF3 = { tub: { set: 'A2L7.5', r0: 0.15, r1: 0.35 }, ser: { set: 'L18', te: '0.4mm', r0: 0.35, r1: 0.95 }, rib: { s: 300, r0: 0.45, r1: 0.95 } };
function toCustom() { // custom designs compute the serration factors on the setting's own (literature) span, like LabDesign.decode
  S.t3 = 'custom';
  const s = S.d3.ser; if (s) { if (!SER_TE[s.set].includes(s.te)) s.te = SER_TE[s.set][0]; s.k0 = F.serrations[s.set].r0; s.k1 = F.serrations[s.set].r1; }
  if (S.d3.tub) S.d3.tub.r0 = Math.max(S.d3.tub.r0, RMIN);
}
function changed3(geom = true) { heroSub(); if (geom) setBlade(); schedule(); }
document.addEventListener('click', e => {
  const t = e.target.closest('#dyn .tg'), b = e.target.closest('#dyn .seg[data-tk] button');
  if (t) { const f = t.dataset.f; if (S.d3[f]) { S.last3[f] = S.d3[f]; S.d3[f] = null; } else S.d3[f] = D.clone(S.last3[f] || DEF3[f]); }
  else if (b) { const [f, k] = b.closest('.seg').dataset.tk.split('.'); S.d3[f][k] = k === 's' ? +b.dataset.v : b.dataset.v; }
  else return;
  toCustom(); renderDyn(); changed3();
});
let raf3 = 0;
document.addEventListener('input', e => {
  const x = e.target.closest('#dyn .rr input'); if (!x) return;
  const f = x.dataset.f, o = S.d3[f], v = +x.value;
  if (x.dataset.e === 'r0') { o.r0 = Math.min(v, RMAX - RGAP); if (o.r1 < o.r0 + RGAP) o.r1 = +(o.r0 + RGAP).toFixed(2); }
  else { o.r1 = Math.max(v, RMIN + RGAP); if (o.r0 > o.r1 - RGAP) o.r0 = +(o.r1 - RGAP).toFixed(2); }
  const [i0, i1] = x.parentElement.querySelectorAll('input'); i0.value = o.r0; i1.value = o.r1;
  x.parentElement.querySelector('.fill').setAttribute('style', fillOf(o));
  $('o3-' + f).textContent = 'r/R ' + f2(o.r0) + '–' + f2(o.r1);
  if (S.t3 !== 'custom') { toCustom(); syncSeg(); }
  heroSub(); schedule();
  if (!raf3) raf3 = requestAnimationFrame(() => { raf3 = 0; setBlade(); }); // geometry at most once per frame while dragging
});
function syncSeg(root = document) {
  root.querySelectorAll('.seg[data-k]').forEach(g => g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(String(S[g.dataset.k] === true ? '1' : S[g.dataset.k] === false ? '0' : S[g.dataset.k]) === b.dataset.v))));
}
document.addEventListener('click', e => {
  const b = e.target.closest('.seg[data-k] button'); if (!b) return;
  const k = b.closest('.seg').dataset.k, v = b.dataset.v;
  if (k === 'preset') { S.preset = v; if (PRESETS[v]) Object.assign(S, PRESETS[v]); syncInputs(); }
  else if (k === 't3') { S.t3 = v; if (T3[v]) S.d3 = T3[v](); else toCustom(); renderDyn(); changed3(); }
  else if (k === 'tab') { S.tab = v; ['b-kpi', 'b-span', 'b-spec'].forEach((id, i) => $(id).classList.toggle('show', String(i) === v)); }
  else {
    S[k] = ['snel', 'tipLoss'].includes(k) ? v === '1' : k === 'nCrit' ? +v : v;
    if (k === 'view') viewUI();
    if (['nCrit', 'snel', 'tipLoss'].includes(k)) S.preset = 'custom';
    if (['tub', 'ser', 'te', 'rib', 'comboSer', 'rt'].includes(k)) { if (k === 'ser') renderDyn(); setBlade(); }
  }
  syncSeg(); schedule();
});
const sliders = { dcd: ['dcd', v => v.toFixed(4)], st: ['stations', v => v], rpm: ['rpm', v => v + ' RPM'], vel: ['V', v => v + ' m/s'], db: ['dB', v => (v > 0 ? '+' : '') + v + '°'] };
const OUT = { dcd: 'o-dcd', st: 'o-st', rpm: 'o-rpm', vel: 'o-v', db: 'o-db' };
for (const [id, [key, fmt]] of Object.entries(sliders)) {
  $(id).addEventListener('input', e => { S[key] = +e.target.value; $(OUT[id]).textContent = fmt(S[key]); if (['dcd', 'stations'].includes(key)) { S.preset = 'custom'; syncSeg(); } schedule(); });
}
function syncInputs() {
  for (const [id, [key, fmt]] of Object.entries(sliders)) { $(id).value = S[key]; $(OUT[id]).textContent = fmt(S[key]); }
}
document.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => {
  const k = 'open-' + b.dataset.open; const on = !document.body.classList.contains(k);
  document.body.classList.remove('open-l', 'open-r'); if (on) document.body.classList.add(k);
}));
$('scrim').addEventListener('click', () => document.body.classList.remove('open-l', 'open-r'));
addEventListener('keydown', e => {
  if (e.target.closest('input') || e.metaKey || e.ctrlKey || e.altKey) return;
  const n = +e.key; if (n >= 1 && n <= DESIGNS.length) pick(DESIGNS[n - 1].id);
  if (e.key === 'Escape') document.body.classList.remove('open-l', 'open-r');
});
addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h === hashOf(S.design)) return; const id = fromHash(h); if (id) pick(id); });

// ---------- compute ----------
let pending = false;
function schedule() { if (!pending) { pending = true; setTimeout(() => { pending = false; recompute(); }, 0); } }
const pct = x => (x >= 0 ? '+' : '−') + Math.abs(x * 100).toFixed(1) + '%';
const sdb = x => (x >= 0 ? '+' : '−') + Math.abs(x).toFixed(2) + ' dB';

function recompute() {
  const t0 = performance.now();
  const o = { nCrit: S.nCrit, dcd: S.dcd, snel: S.snel, tipLoss: S.tipLoss, dBeta: S.dB, stations: S.stations };
  const id = vid(), dV = designOf(id), dBase = designOf('baseline');
  const isBase = id === 'baseline' || (!dV.tub && !dV.ser && !dV.rib);
  const rotB = model.build('baseline', o), rotV = model.build(specsOf(id), o);
  const sB = B.solve(rotB, S.V, S.rpm);
  const sV0 = isBase ? sB : B.solve(rotV, S.V, S.rpm);
  const sVT = isBase ? sB : B.trim(rotV, S.V, sB.T);
  const sV = S.mode === 'thrust' && sVT ? sVT : sV0;
  const ms = performance.now() - t0;

  // noise: js/noise.js on the same BEMT solutions (Amiet or BPM, 1/3-octave bands, A-weighted)
  const t1 = performance.now(), obs = NZ.observer(lab.noise.distance_m, lab.noise.observers[S.obs]);
  const nz = (sol, rot, d) => { if (!sol) return null; try { const r = nmodel.rotorNoise(sol, rot, D.stations(lab, d, rot), obs, S.noise); return isFinite(r.dba) ? r : null; } catch (e) { return null; } };
  const nB = nz(sB, rotB, dBase), nV0 = isBase ? nB : nz(sV0, rotV, dV), nVT = isBase ? nB : sVT === sV0 ? nV0 : nz(sVT, rotV, dV);
  const nV = S.mode === 'thrust' && sVT ? nVT : nV0, msN = performance.now() - t1;

  // results table: baseline | this design | change (thrust mode: this design trimmed to the baseline thrust)
  const dName = DESIGNS.find(x => x.id === S.design).name;
  const eff = S.V > 0 ? ['效率 η', sV.eta, sB.eta, 3] : ['FM', sV.FM, sB.FM, 3];
  const fx = (v, d) => (isFinite(v) ? v.toFixed(d) : '—');
  const cls = (x, good) => (!isFinite(x) || Math.abs(x) < 1e-9 ? 'z' : (x > 0) === good ? 'up' : 'dn');
  const row = (k, u, b, v, dec, dTxt, dCls, g) => `<tr><td><span data-g="${g}">${k} <small>${u}</small></span></td><td class="b">${fx(b, dec)}</td><td class="v">${isBase ? '' : fx(v, dec)}</td><td class="${isBase ? 'z' : dCls}">${isBase ? '' : dTxt}</td></tr>`;
  const rel = (v, b) => v / b - 1;
  const nd = nV && nB ? nV.dba - nB.dba : NaN;
  $('kpi').innerHTML = `<tr><th></th><th>基準</th><th title="${dName}">${isBase ? '' : dName}</th><th>${isBase ? '' : '差'}</th></tr>` +
    row('推力', 'N', sB.T, sV.T, 3, pct(rel(sV.T, sB.T)), cls(rel(sV.T, sB.T), true), 'thrust') +
    row('功率', 'W', sB.P, sV.P, 2, pct(rel(sV.P, sB.P)), cls(rel(sV.P, sB.P), false), 'power') +
    row(eff[0], '', eff[2], eff[1], eff[3], isFinite(eff[1] / eff[2]) ? pct(rel(eff[1], eff[2])) : '—', cls(rel(eff[1], eff[2]), true), S.V > 0 ? 'eta' : 'fm') +
    row('噪音', 'dB(A)', nB ? nB.dba : NaN, nV ? nV.dba : NaN, 1, isFinite(nd) ? sdb(nd) : '—', cls(nd, false), 'dba') +
    row('轉速', 'RPM', sB.rpm, sV.rpm, 0, Math.abs(sV.rpm - sB.rpm) < 0.5 ? '同' : pct(rel(sV.rpm, sB.rpm)), 'z', 'mode');
  glossify($('kpi'));
  $('k-cond').textContent = `${S.mode === 'thrust' ? '同推力（調轉速）' : '同轉速'} · 麥克風 ${OBS_LABEL[S.obs]} · ${S.noise === 'amiet' ? 'Amiet' : 'BPM'}`;
  let vh = '';
  if (isBase) vh = '<span>選一個仿生設計才會和基準比較</span><b class="na">—</b>';
  else {
    const dT = sV0.T / sB.T - 1, okT = dT > -0.05;
    vh += `<span>標準 1　同轉速推力少不到 5%：${pct(dT)}</span><b class="${okT ? 'ok' : 'bad'}">${okT ? '過' : '未過'}</b>`;
    if (nVT && nB) { const dN = nVT.dba - nB.dba, okN = dN <= -2; vh += `<span>標準 2　同推力噪音降 2 dB 以上：${sdb(dN)}</span><b class="${okN ? 'ok' : 'bad'}">${okN ? '過' : '未過'}</b>`; }
    else vh += `<span>標準 2　同推力噪音降 2 dB 以上</span><b class="na">${sVT ? '噪音無解' : '找不到同推力轉速'}</b>`;
  }
  $('verdict').innerHTML = vh;

  // charts
  const rr = s => s.els.map(e => e.r / rotB.R);
  span({ xlabel: 'r/R', series: [{ x: rr(sB), y: sB.els.map(e => e.dT), color: 'rgba(236,234,243,.45)', dash: '4 3', width: 1.4 },
                                  { x: rr(sV), y: sV.els.map(e => e.dT), color: '#b7acff' }] });
  spec(nV ? { freq: nV.freq, a: nV.splA, b: isBase ? null : nB && nB.splA } : { msg: '這組條件的噪音算不出來（BEMT 沒有收斂）' });
  $('spec-note').textContent = S.nCrit !== 3 ? '灰 = 基準 · 邊界層表固定 n_crit 3' : '灰 = 基準';

  // blade colour: this design minus the baseline per section (same comparison as the table), as a share of the baseline's peak
  if (S.shade === 'off' || isBase) {
    scene.setShade(null);
    $('h-shade').hidden = true;
  } else {
    const q = S.shade, lin = (xs, ys, x) => { x = Math.min(Math.max(x, xs[0]), xs[xs.length - 1]); let i = 0; while (i < xs.length - 2 && xs[i + 1] < x) i++; const f = (x - xs[i]) / (xs[i + 1] - xs[i]); return ys[i] + f * (ys[i + 1] - ys[i]); };
    const rB = rr(sB), yB = sB.els.map(e => e[q]), rV = sV.els.map(e => e.r / rotV.R), yV = sV.els.map(e => e[q]);
    const peak = Math.max(...yB.map(Math.abs)), diff = r => (lin(rV, yV, r) - lin(rB, yB, r)) / peak;
    const m = Math.max(...rB.map(r => Math.abs(diff(r))));
    const sc = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1].find(x => x >= m) || 1;
    scene.setShade(r => diff(r) / sc);
    $('h-shade').hidden = S.view === 'cmp';
    $('h-shade-t').textContent = `葉面 ${q === 'dT' ? '推力' : '扭矩'}差 −${sc * 100}%`;
    $('h-shade-r').textContent = `+${sc * 100}%（佔基準峰值）`;
  }
  const vmax = scene.setFlow(sV, rotV, sB, rotB);
  scene.setNoise(nV && nB && !isBase ? nV.dba - nB.dba : 0);
  $('h-vmax').textContent = `0–${vmax.toFixed(1)} m/s`;
  meta.textContent = `BEMT ${ms.toFixed(0)} ms ＋ 噪音 ${msN.toFixed(0)} ms · ${S.preset === 'current' ? '目前模型（n_crit 3、ΔCd 0.0325、Snel）' : S.preset === 'raw' ? '原始模型' : '自訂模型'} · 資料 ${lab.generated}`;
}

// ---------- start ----------
syncInputs(); syncSeg();
pick(fromHash(location.hash.slice(1)) || DESIGNS[0].id);
