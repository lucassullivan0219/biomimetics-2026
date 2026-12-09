/* Rotor lab: one state object; any input calls schedule() -> recompute() -> centre view and results. */
import { createScene } from './scene.js?v=20261211a';
import { createCards } from './cards.js?v=20261211a';
import { buildBlade } from './blade.js?v=20261211a';
import { GLOSSARY } from './glossary.js?v=20261211a';
import { spanChart, specChart } from './charts.js?v=20261211a';

const B = window.LabBEMT, D = window.LabDesign, NZ = window.LabNoise, LA = window.LabAudio;
const $ = id => document.getElementById(id);
const meta = $('meta');

let lab;
try { lab = await fetch('data/lab.json?v=20261211a').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }); }
catch (e) { meta.textContent = '模擬資料載入失敗：' + e.message; throw e; }
const model = new B.Model(lab), nmodel = new NZ.Model(lab, B.Table);
const F = lab.features;

const DESIGNS = [
  { id: 'baseline', hash: 'baseline', name: '原槳 DA4002', short: '原槳', sub: '基準：所有比較的對照組（UIUC 實測幾何、SDA1075 翼型、2 葉、薄尾緣）' },
  { id: 'tub', hash: 'tubercles', name: '鯨魚瘤突', short: '瘤突', sub: '前緣正弦波（Hansen 2010），全展長' },
  { id: 'ser', hash: 'serrations', name: '貓頭鷹鋸齒', short: '鋸齒', sub: '尾緣鋸齒（Li 2018、Candeloro 2026）；L18 有 CAD，STE1／STE2 只按同一規則畫出、沒有 CAD' },
  { id: 'rib', hash: 'riblets', name: '鯊魚溝槽', short: '溝槽', sub: '吸力面順流向溝槽 r/R 0.45–0.95、x/c 0.40–0.85' },
  { id: 'combo', hash: 'combo', name: '組合（瘤突＋鋸齒）', short: '組合', card: '組合\n（瘤突＋鋸齒）', sub: '槳根瘤突＋外段鋸齒，依半徑分段' },
  { id: 'combo3', hash: 'triple', name: '三合一', short: '三合一', sub: '' }, // sub: sub3()
  { id: 'v2', hash: 'v2', name: '最終產品 V2（3 葉靜音）', short: 'V2', card: '最終產品 V2\n（3 葉靜音）', sub: '' }, // sub: subV2(); hash 'v2' (thin TE) or 'v2-print' (0.4 mm)
];
const SER_TE = F.ser_te || { L18: ['thin', '0.4mm', '1.0mm', '1.5mm'], STE1: ['thin', '0.4mm', '1.0mm'], STE2: ['thin'] };
const V2TE = { thin: '薄尾緣（量產）', '0.4mm': '0.4 mm（SLA 列印）' };
const SPIN_LABEL = { flat: '平頂', kingfisher: '翠鳥鼻錐' };
const TE_LABEL = { thin: '薄', '0.4mm': '0.4 mm', '1.0mm': '1.0 mm', '1.5mm': '1.5 mm' };
const PRESETS = { current: { dcd: lab.defaults.dcd, snel: true, nCrit: 3, tipLoss: true, stations: 40 },
                  raw: { dcd: 0, snel: false, nCrit: 3, tipLoss: true, stations: 40 } };
const SEG_G = { tub: 'tubset', ser: 'ser', te: 'ser', rib: 'ribs', comboSer: 'combo', rt: 'combo', t3: 'combo3', v2te: 'product' };
const TUB_LABEL = { 'A2L7.5': 'A2 λ7.5', A4L15: 'A4 λ15', 'A4L7.5': 'A4 λ7.5' };
// triple: 'cad' = the printed CAD version (combo3), 'fuse' = every feature over its whole useful span, 'custom' = the sliders
const T3 = { cad: () => D.clone(D.preset(lab, 'combo3')), fuse: () => D.clone(lab.custom_ref['custom:fuse_all'].design) };
const RMIN = 0.15, RMAX = 0.99, RGAP = 0.02;
const DESIGN_G = { baseline: 'da4002', tub: 'tub', ser: 'ser', rib: 'rib', combo: 'combo', combo3: 'combo3', v2: 'product' };

// ---------- term explanations: a "?" button on hover, a dialog on click ----------
const TIPS = { // one-line hover text for each explained term (the "?" opens the full explanation)
  bemt: 'BEMT：把葉片切成很多小段，每段用翼型資料算升力和阻力，再加總成推力和功率', preset: 'BEMT 的設定組合：目前模型是對過風洞實測的版本',
  ncrit: 'n_crit：葉面氣流多容易從平順變成紊亂；數字越小越容易', dcd: 'ΔCd：每一段的阻力再加上這個常數，讓模擬功率對上風洞實測',
  snel: 'Snel：旋轉的葉片根部比靜止翼型晚失速，這是那個修正', prandtl: 'Prandtl：葉尖和葉根附近推力會變小，這是那個修正',
  stations: '葉片切成幾段來算', tu: '進氣本身有多亂：u′＝空氣裡紊流擾動速度的均方根（m/s），每段葉片都一樣；預設「無」＝乾淨進氣；開了會多算前緣紊流噪音（敏感度分析，真實值沒有實測）', noise: 'Amiet：尾緣噪音的理論模型（本頁主要模型，形狀因子上限 2.6）；BPM：NASA 半經驗公式、用同一套邊界層（第二條模型，對照用）',
  obs: '麥克風離槳 1 m，放在哪個方向', mode: '同轉速：兩支槳轉一樣快再比；同推力：調設計的轉速，讓推力和原槳一樣再比',
  rpm: '每分鐘轉幾圈', vel: '往上飛的速度；0＝懸停', db: '額外槳距偏移：使用者另外加的角度，原槳和設計都加；設計本身的槳距已內建',
  thrust: '推力：槳把機體往上推的力', power: '功率：轉動這支槳要花的電力', fm: 'FM：懸停效率，越接近 1 越省電', eta: 'η：前進飛行時的效率',
  dba: 'dB(A)：照人耳敏感度加權的音量；小 3 dB 約等於聲音能量減半', third: '1/3 八度頻帶：把頻率分成一格一格；負的 dB(A) 只是那一格很安靜',
  dtdr: 'dT/dr：每一段半徑貢獻多少推力（全部葉片合計）；r/R＝離轉軸的距離÷半徑', criteria: '成功標準：推力不能掉太多、同推力時要比原槳安靜',
  bpf: 'BPF：葉片每秒經過同一點幾次，就是旋轉聲的基本音高', samete: '標準 2′：和「同樣加厚尾緣、但沒有仿生構造」的原槳比噪音',
  featnet: '仿生淨效果：和「同葉數、同槳距、同尾緣厚度、但沒有任何仿生構造」的槳比，只看仿生構造本身', bluntrange: '鈍尾緣三情境：加厚尾緣上的鋸齒對鈍尾緣噪音的影響沒有實測，分別假設 −10／0／+2.5 dB',
  dbd: '設計槳距：這個設計本身，每一段葉片都多轉的角度', blades: '葉片數', spinner: '槳轂整流罩：槳中心的外罩，只是外形、不進計算',
  flow: '粒子是相對葉片的氣流，顏色越亮越快', shade: '葉面顏色：這一段推力（或扭矩）比原槳多還是少',
  vortex: '煙線對照：依論文畫的示意，不是流場模擬', product: '最終產品 V2：3 葉、內建槳距 +2°、三種仿生構造',
};
function glossify(root = document) {
  root.querySelectorAll('[data-g]').forEach(el => {
    if (!el.title && TIPS[el.dataset.g]) el.title = TIPS[el.dataset.g];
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
  t3: 'fuse', d3: T3.fuse(), last3: {}, v2te: 'thin', snd: 'off', tu: '0', lam: '5' };
// optional inflow turbulence for the leading-edge noise (js/noise.js); null = clean inflow (default, main numbers)
const INF = () => (+S.tu > 0 ? { u: +S.tu, lam: +S.lam / 1000 } : null); // S.tu = ambient u' in m/s


function vid(design = S.design) {
  switch (design) {
    case 'tub': return `tub/${S.tub}`;
    case 'ser': return `ser/${S.ser}/${SER_TE[S.ser].includes(S.te) ? S.te : 'thin'}`;
    case 'rib': return `rib/${S.rib}`;
    case 'combo': return `combo/${S.comboSer}/${S.rt}`;
    case 'combo3': return S.t3 === 'cad' ? 'combo3' : S.d3; // a design object (js/design.js) when adjusted
    case 'v2': return S.v2te === '0.4mm' ? 'product_v2' : 'product_v2_thin';
    default: return design;
  }
}
const designOf = v => (typeof v === 'string' ? D.preset(lab, v) : v);
const specsOf = v => (typeof v === 'string' ? v : D.stationSpec(lab, v, lab.rotor.r_over_R));
const f2 = x => (+x).toFixed(2);
function sub3() {
  if (S.t3 === 'cad') return '固定 CAD 版：瘤突到 r/R 0.35＋L18 鋸齒（尾緣 0.4 mm）＋溝槽 s 0.30 mm；三種效果在 BEMT 裡直接相乘／相加';
  const d = S.d3, p = [];
  if (D.blades(d) !== 2 || D.pitch(d) || D.spinner(d) !== 'flat') p.push(`${D.blades(d)} 葉、槳距 ${D.pitch(d) > 0 ? '+' : ''}${D.pitch(d)}°${D.spinner(d) === 'kingfisher' ? '、翠鳥鼻錐（外形概念）' : ''}`);
  if (d.tub) p.push(`瘤突 ${TUB_LABEL[d.tub.set]} r/R ${f2(Math.max(d.tub.r0, RMIN))}–${f2(d.tub.r1)}`);
  if (d.ser) p.push(`${d.ser.set} 鋸齒 ${TE_LABEL[d.ser.te]} r/R ${f2(d.ser.r0)}–${f2(d.ser.r1)}`);
  if (d.rib) p.push(`溝槽 ${d.rib.s} µm r/R ${f2(d.rib.r0)}–${f2(d.rib.r1)}`);
  return (S.t3 === 'fuse' ? '全疊加：' : '自訂：') + (p.join('、') || '三種構造都關掉了（等於原槳）') + '；重疊處效果相乘／相加（假設）';
}
function subV2() { // plain words only; codes (A2 λ7.5, STE1) stay in the help dialogs
  return `3 葉、槳距 +2°、葉根段鯨魚瘤突、外段貓頭鷹鋸齒、上表面鯊魚溝槽、翠鳥鼻錐（外形示意）；${S.v2te === '0.4mm' ? '列印版：尾緣加厚到 0.4 mm' : '量產版：薄尾緣'}。`;
}
function hashOf(id) {
  const d = DESIGNS.find(x => x.id === id);
  if (id === 'v2') return S.v2te === '0.4mm' ? 'v2-print' : 'v2';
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
  if (h === 'v2' || h === 'v2-print') { S.v2te = h === 'v2' ? 'thin' : '0.4mm'; return 'v2'; }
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

let subTxt = '', caveat = '';
let autoThrust = false; // V2 is meant for the equal-thrust comparison: picking it switches the mode once
function pick(id) {
  S.design = id; cards.select(id);
  autoThrust = id === 'v2' && S.mode === 'rpm';
  if (autoThrust) { S.mode = 'thrust'; syncSeg(); }
  const d = DESIGNS.find(x => x.id === id);
  $('h-name').textContent = d.name; $('h-tag').dataset.g = DESIGN_G[d.id];
  heroSub(); renderDyn(); setBlade(); schedule();
}
function heroSub() {
  const d = DESIGNS.find(x => x.id === S.design);
  subTxt = d.id === 'combo3' ? sub3() : d.id === 'v2' ? subV2() + (autoThrust ? '已設為同推力比較。' : '') : d.sub;
  $('h-sub').innerHTML = (caveat ? `<b>${caveat}</b>` : '') + esc(subTxt); // headline and caveat: recompute() -> headline()
  placeVxl();
  const h = hashOf(S.design);
  if (location.hash.slice(1) !== h) history.replaceState(null, '', '#' + h);
}
let curFeat = {}, curPresent = {}, curB = 2, curSpin = 'flat';
let baseBlade = null;
function setBlade() {
  const b = buildBlade(lab, vid()); curFeat = b.feat || {}; curB = b.B || 2; curSpin = b.spinner || 'flat';
  if (!baseBlade) baseBlade = buildBlade(lab, 'baseline');
  curPresent = scene.setBlade(b, baseBlade) || {}; cards.setVariant(S.design, vid());
  const d = DESIGNS.find(x => x.id === S.design);
  const dd = designOf(vid()), thick = dd && dd.ser && F.te_mm[dd.ser.te] != null;
  scene.setLabels(thick ? `上：原槳\n2 葉、薄尾緣（不是 ${TE_LABEL[dd.ser.te]}）` : '上：原槳\n2 葉、薄尾緣、無仿生構造',
    S.design === 'v2' ? `下：V2（3 葉）\n${S.v2te === '0.4mm' ? '0.4 mm 加厚尾緣' : '薄尾緣'}` : S.design === 'combo3' ? '下：三合一\n' + ({ cad: 'CAD 版', fuse: '全疊加', custom: '自訂' })[S.t3]
      : '下：' + (d.short || d.name) + (thick ? `\n${TE_LABEL[dd.ser.te]} 加厚尾緣` : ''));
  const keys = ['tub', 'ser', 'rib'].filter(k => curPresent[k]); // only colours that appear in the smoke window
  scene.setLegend([...CANVAS_KEY.all, ...keys.flatMap(k => CANVAS_KEY[k]), ...CANVAS_KEY.ring]);
  viewUI();
}
// smoke-line legend: only the elements the current design has (see js/smoke.js and the "vortex" glossary entry)
// the page's colour list has exactly the items of the canvas key (CANVAS_KEY), each with one plain sentence on what to look at
const VX_MORE = {
  '#d2d8eb': '上下兩格同一位置、同一時間放。', '#ff4d38': '下格從前緣後約 1/5 弦長起抬高、散成一團團：這一條氣流離開了葉面。',
  '#ff73c7': '下格被一個旋渦捲成麻花。', '#4dd9ff': '下格被另一個反方向的旋渦捲起，和粉色左右對稱。',
  '#59ff80': '只在有鋸齒的地方出現。', '#ffe34d': '光滑面上左右飄、被往上拋；溝槽上方排得比較直。', '#ff9e33': '兩格的噪音數字寫在各自的左上角。',
};
const VX_SER_WHITE = '看尾緣後方：直尾緣後整排白煙一起大幅上下擺；有鋸齒時擺得小、各齒不同步。';
const CANVAS_KEY = { // the colour key drawn into the canvas: where each dye was released (not what it means)
  all: [['#d2d8eb', '白：前緣前方放的煙']],
  tub: [['#ff4d38', '紅：瘤突之間的凹處，正後方放的煙'], ['#ff73c7', '粉：同一個凹處的左側放的煙'], ['#4dd9ff', '青：同一個凹處的右側放的煙']],
  ser: [['#59ff80', '綠：從齒縫穿到葉片下面的煙']],
  rib: [['#ffe34d', '黃：貼著葉面放的煙']],
  ring: [['#ff9e33', '橘圈：尾緣發出的聲波（越大＝越吵）', true]],
};
function viewUI() {
  const cmp = S.view === 'cmp', keys = ['tub', 'ser', 'rib'].filter(k => curPresent[k]);
  scene.setMode(cmp ? 'compare' : 'rotor');
  $('h-vxl').hidden = !cmp; $('h-shd').hidden = cmp; if (!cmp) $('h-vxl-u').hidden = true;
  $('h-flowl').hidden = cmp; $('h-shade').hidden = cmp || S.shade === 'off' || !keys.length;
  $('h-hint').innerHTML = cmp
    ? '近看一小段葉片（從上表面看）：上格＝原槳、下格＝這個設計，同一個鏡頭、同一處放煙；煙線是依論文畫的示意，不是流場模擬<br>拖曳旋轉、滾輪縮放、雙擊回原位　<span id="h-slow"></span>'
    : '視角跟著旋翼轉：葉片不動，粒子是流過葉片的空氣；' + (curSpin === 'kingfisher' ? '中央灰色圓頂＝槳轂連同翠鳥鼻錐（從斜上方看；外形示意，不影響數字）' : '中央灰色圓柱＝槳轂（示意外形）') + '<br>拖曳旋轉、右鍵平移、滾輪縮放、雙擊回原位　<span id="h-slow"></span>';
  $('h-slow').textContent = slowTxt;
  placeVxl();
  $('h-vxl-u').innerHTML = [...CANVAS_KEY.all, ...keys.flatMap(k => CANVAS_KEY[k]), ...CANVAS_KEY.ring].map(([c, t, ring]) =>
    `<li><i class="${ring ? 'rg' : ''}" style="${ring ? 'border-color' : 'background'}:${c}"></i><span>${t}。${VX_MORE[c] || ''}${c === '#d2d8eb' && keys.includes('ser') ? VX_SER_WHITE : ''}</span></li>`).join('');
  $('h-ev').hidden = !keys.length && curB === 2;
}
function placeVxl() { // the colour list opens just below the header strip; the canvas itself carries no page text any more
  $('h-vxl-u').style.top = ($('scene').offsetTop + 6) + 'px';
  scene.setHudTop(0);
}
new ResizeObserver(placeVxl).observe($('hero'));
$('h-vxt').addEventListener('click', e => { // the list is folded by default: the canvas carries its own colour key, so the view stays clear
  const u = $('h-vxl-u'), open = u.hidden; u.hidden = !open; e.currentTarget.setAttribute('aria-expanded', open);
  e.currentTarget.textContent = open ? '顏色說明 ▴' : '顏色說明 ▾';
});
$('h-ins').addEventListener('click', e => { // section insets: off by default so the smoke panels stay clear
  const on = e.currentTarget.getAttribute('aria-pressed') !== 'true'; e.currentTarget.setAttribute('aria-pressed', String(on)); scene.setInsets(on);
});
$('h-ev').addEventListener('click', () => openEvidence([...(curB !== 2 ? ['B'] : []), ...['tub', 'ser', 'rib'].filter(k => curFeat[k]).map(k => ({ tub: 'T', ser: 'S', rib: 'R' })[k])]));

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
  else if (S.design === 'combo3') h = seg('三合一版本', 't3', [['cad', 'CAD 版'], ['fuse', '全疊加'], ['custom', '自訂']]) + rotor3() + feat3();
  else if (S.design === 'v2') h = seg('尾緣厚度', 'v2te', Object.entries(V2TE)) +
    `<ul class="spec"><li><i data-g="blades">葉片數</i><b>3</b></li><li><i data-g="dbd">設計槳距</i><b>+2°</b></li><li><i data-g="spinner">槳轂整流罩</i><b>翠鳥鼻錐</b></li>` +
    `<li><i data-g="tub">鯨魚瘤突</i><b>葉根段</b></li><li><i data-g="ser">貓頭鷹鋸齒</i><b>外段</b></li><li><i data-g="rib">鯊魚溝槽</i><b>上表面外段</b></li></ul>` +
    '<button type="button" class="tg cp" id="v2copy" title="把 V2 的葉片數、槳距、鼻錐和三種仿生構造的範圍帶到「三合一」卡片的自訂模式，之後每一項都能自己改；V2 本身不會被改到">用這組設定進入自訂模式，自己調整</button>' +
    '<p class="note n3" data-g="product">設計固定，不為達標而調。同推力時轉速約 4200–4300 RPM，低於噪音模型驗證過的 5000–7000 RPM，模型在低轉速可能低估噪音，實際降幅可能較小。在「全組合排行」902 組中，薄尾緣排第 85／601 組薄尾緣設計，仿生淨效果排第 17：降噪約一半來自 3 葉和 +2° 槳距，一半來自仿生構造（主要是尾緣鋸齒）。</p>';
  else h = '<p class="note" style="margin:0">原槳（基準）沒有仿生參數。點上方卡片換設計。</p>';
  $('dyn').innerHTML = h;
  glossify($('dyn'));
}
// rotor-level settings of the triple (blades, design pitch, spinner); any change makes it 'custom'
function rotor3() {
  const d = S.d3, b = D.blades(d), p = D.pitch(d), sp = D.spinner(d), [p0, p1] = F.dB_range || D.DB_RANGE;
  const tk = (key, cur, opts) => `<div class="seg" data-tk="${key}">${opts.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${t}</button>`).join('')}</div>`;
  return `<div class="f3 rot"><div class="ctl"><span><i data-g="blades">葉片數 B</i><b>${b} 葉</b></span>${tk('d.B', b, (F.blades || D.BLADES).map(n => [n, String(n)]))}</div>` +
    `<label class="ctl"><span><i data-g="dbd">設計槳距 dB</i><b id="o3-pitch">${p > 0 ? '+' : ''}${p}°</b></span><input type="range" id="pitch3" min="${p0}" max="${p1}" step="0.5" value="${p}"></label>` +
    `<div class="ctl"><span><i data-g="spinner">槳轂整流罩</i></span>${tk('d.spinner', sp, (F.spinners || D.SPINNERS).map(k => [k, SPIN_LABEL[k] || k]))}</div></div>`;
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
  S.t3 = 'custom'; // B, dB and spinner stay on S.d3 (normalised here so the hash and the BEMT agree)
  S.d3.B = D.blades(S.d3); S.d3.dB = D.pitch(S.d3); S.d3.spinner = D.spinner(S.d3);
  const s = S.d3.ser; if (s) { if (!SER_TE[s.set].includes(s.te)) s.te = SER_TE[s.set][0]; s.k0 = F.serrations[s.set].r0; s.k1 = F.serrations[s.set].r1; }
  if (S.d3.tub) S.d3.tub.r0 = Math.max(S.d3.tub.r0, RMIN);
}
function changed3(geom = true) { heroSub(); if (geom) setBlade(); schedule(); }
document.addEventListener('click', e => {
  const t = e.target.closest('#dyn .tg[data-f]'), b = e.target.closest('#dyn .seg[data-tk] button');
  if (t) { const f = t.dataset.f; if (S.d3[f]) { S.last3[f] = S.d3[f]; S.d3[f] = null; } else S.d3[f] = D.clone(S.last3[f] || DEF3[f]); }
  else if (b) { const [f, k] = b.closest('.seg').dataset.tk.split('.');
    if (f === 'd') S.d3[k] = k === 'B' ? +b.dataset.v : b.dataset.v; // blades / spinner live on the design itself
    else S.d3[f][k] = k === 's' ? +b.dataset.v : b.dataset.v; }
  else return;
  toCustom(); renderDyn(); changed3();
});
let raf3 = 0;
document.addEventListener('input', e => {
  if (e.target.id !== 'pitch3') return;
  S.d3.dB = +e.target.value; $('o3-pitch').textContent = (S.d3.dB > 0 ? '+' : '') + S.d3.dB + '°';
  if (S.t3 !== 'custom') { toCustom(); syncSeg(); }
  heroSub(); schedule();
  if (!raf3) raf3 = requestAnimationFrame(() => { raf3 = 0; setBlade(); });
});
document.addEventListener('click', e => { // V2 -> adjustable triple with the same blades, pitch, spinner and features
  if (!e.target.closest('#v2copy')) return;
  S.d3 = D.clone(D.preset(lab, vid('v2'))); toCustom(); pick('combo3');
});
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
    if (k === 'mode' && autoThrust) { autoThrust = false; heroSub(); }
    if (['nCrit', 'snel', 'tipLoss'].includes(k)) S.preset = 'custom';
    if (['tub', 'ser', 'te', 'rib', 'comboSer', 'rt', 'v2te'].includes(k)) { if (k === 'ser') renderDyn(); setBlade(); if (k === 'v2te') heroSub(); }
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

/* Design-specific baselines (js/design.js refDesign = sim/product_v2_study.py ref_design): "same-TE" (2 blades,
   pitch 0, the design's thickened TE on its serrated span, no teeth) and "feature base" (same blades and pitch,
   same TE, no bionic feature). sameTE returns null when the design has no thickened TE. */
function sameTE(d) { const r = D.refDesign(lab, d, false); return r.thick ? r : null; }
function featBase(d) { return D.refDesign(lab, d, true); }
const BLUNT = lab.noise.opts.blunt_scenarios || [-10, 0, 2.5]; // dB on the bluntness of serrated stations (0.4 mm TE)

// ---------- listening demo (js/audio.js): baseline / this design, synthesised from the simulated spectra ----------
const engine = LA ? new LA.Engine() : null;
const SND_NEXT = { off: 'base', base: 'design', design: 'off' };
let sndDelta = NaN;
function sndLabel() {
  const b = $('snd'); if (!b) return;
  b.setAttribute('aria-pressed', String(S.snd !== 'off'));
  const nm = (DESIGNS.find(x => x.id === S.design) || {}).short || '設計';
  b.textContent = S.snd === 'off' ? '🔊 合成聲音' : S.snd === 'base' ? '🔊 原槳' : `🔊 ${nm}` + (isFinite(sndDelta) && S.design !== 'baseline' ? ' ' + (sndDelta >= 0 ? '+' : '−') + Math.abs(sndDelta).toFixed(1) + ' dB' : '');
}
$('snd').addEventListener('click', () => {
  if (!engine) { $('snd').textContent = '🔊 此瀏覽器不支援'; return; }
  S.snd = SND_NEXT[S.snd]; sndLabel();
  try { engine.setMode(S.snd).catch(e => console.warn('audio', e)); } catch (e) { console.warn('audio', e); }
});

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
  const nz = (sol, rot, d) => { if (!sol) return null; try { const r = nmodel.rotorNoise(sol, rot, D.stations(lab, d, rot), obs, S.noise, INF()); return isFinite(r.dba) ? r : null; } catch (e) { return null; } };
  const nB = nz(sB, rotB, dBase), nV0 = isBase ? nB : nz(sV0, rotV, dV), nVT = isBase ? nB : sVT === sV0 ? nV0 : nz(sVT, rotV, dV);
  const nV = S.mode === 'thrust' && sVT ? nVT : nV0, msN = performance.now() - t1;

  // results table: baseline | this design | change (thrust mode: this design trimmed to the baseline thrust)
  const dDef = DESIGNS.find(x => x.id === S.design), dName = dDef.name, dShort = dDef.short || dName;
  const trimmed = S.mode === 'thrust' && sVT && !isBase;
  const eff = S.V > 0 ? ['效率 η', sV.eta, sB.eta, 3] : ['FM', sV.FM, sB.FM, 3];
  const fx = (v, d) => (isFinite(v) ? v.toFixed(d) : '—');
  const cls = (x, good) => (!isFinite(x) || Math.abs(x) < 1e-9 ? 'z' : (x > 0) === good ? 'up' : 'dn');
  const row = (k, u, b, v, dec, dTxt, dCls, g) => `<tr><td><span data-g="${g}">${k} <small>${u}</small></span></td><td class="b">${fx(b, dec)}</td><td class="v">${isBase ? '' : fx(v, dec)}</td><td class="${isBase ? 'z' : dCls}">${isBase ? '' : dTxt}</td></tr>`;
  const rel = (v, b) => v / b - 1;
  const nd = nV && nB ? nV.dba - nB.dba : NaN;
  const cond = `${S.mode === 'thrust' ? '同推力（調轉速）' : '同轉速'} · 麥克風 ${OBS_LABEL[S.obs]} · ${S.noise === 'amiet' ? 'Amiet' : 'BPM'}${+S.tu > 0 ? ` · 進氣紊流 u′ ${S.tu} m/s、Λ ${S.lam} mm` : ''}`;
  $('kpi').innerHTML = `<tr><th title="${cond}">${S.mode === 'thrust' ? '同推力' : '同轉速'}</th><th>原槳</th><th title="${dName}">${isBase ? '' : dShort}</th><th>${isBase ? '' : '差'}</th></tr>` +
    (trimmed ? `<tr><td><span data-g="thrust">推力 <small>N</small></span></td><td class="b">${fx(sB.T, 3)}</td><td class="z" colspan="2" title="同推力比較：把 ${dShort} 的轉速調到推力和原槳一樣">相同（已調轉速）</td></tr>`
             : row('推力', 'N', sB.T, sV.T, 3, pct(rel(sV.T, sB.T)), cls(rel(sV.T, sB.T), true), 'thrust')) +
    row('功率', 'W', sB.P, sV.P, 3, pct(rel(sV.P, sB.P)), cls(rel(sV.P, sB.P), false), 'power') +
    row(eff[0], '', eff[2], eff[1], eff[3], isFinite(eff[1] / eff[2]) ? pct(rel(eff[1], eff[2])) : '—', cls(rel(eff[1], eff[2]), true), S.V > 0 ? 'eta' : 'fm') +
    row('噪音', 'dB(A)', nB ? nB.dba : NaN, nV ? nV.dba : NaN, 2, isFinite(nd) ? (nd > 0 ? '+' : '−') + Math.abs(nd).toFixed(Math.abs(nd) >= 10 ? 1 : 2) : '—', cls(nd, false), 'dba') +
    row('轉速', 'RPM', sB.rpm, sV.rpm, 0, Math.abs(sV.rpm - sB.rpm) < 0.5 ? '同' : pct(rel(sV.rpm, sB.rpm)), 'z', 'mode') +
    row('BPF', 'Hz', rotB.B * sB.rpm / 60, rotV.B * sV.rpm / 60, 0, Math.abs(rotV.B * sV.rpm - rotB.B * sB.rpm) < 30 ? '同' : pct(rotV.B * sV.rpm / (rotB.B * sB.rpm) - 1), 'z', 'bpf');
  glossify($('kpi'));
  // thickened TE + Amiet: also compare with the 2-blade baseline that has the same TE thickness (no teeth), at equal thrust
  const t2 = performance.now(), te = !isBase ? sameTE(dV) : null;
  // equal-thrust noise of a reference design (same thrust as the baseline), or NaN
  const refDba = ref => { try { const rT = model.build(ref.specs, o), sT = B.trim(rT, S.V, sB.T); const nT = sT && nmodel.rotorNoise(sT, rT, ref.stations(rT), obs, S.noise, INF()); return nT && isFinite(nT.dba) ? nT.dba : NaN; } catch (e) { return NaN; } };
  // the design at equal thrust with the bluntness scenarios on its serrated stations (thickened TE with teeth only)
  const bluntDba = (d, sol, rot) => BLUNT.map(b => { try { return nmodel.rotorNoise(sol, rot, D.stations(lab, d, rot), obs, S.noise, INF(), { bluntSerrDb: b }).dba; } catch (e) { return NaN; } });
  let dTE = NaN, dFeat = NaN, bl = null;
  const tTE = te && nVT ? refDba(te) : NaN;
  if (te && nVT) dTE = nVT.dba - tTE;
  if (!isBase && nVT && (dV.tub || dV.ser || dV.rib)) { const f = featBase(dV), nf = refDba(f); dFeat = nVT.dba - nf; }
  if (te && dV.ser && nVT && sVT) { const z = bluntDba(dV, sVT, rotV); bl = { v2B: z.map(x => x - nB.dba), vTE: z.map(x => x - tTE) }; }
  let pv = null;
  if (S.design === 'v2' && S.v2te === 'thin' && nB) try {
    const dP = designOf('product_v2'), rP = model.build('product_v2', o), sP = B.trim(rP, S.V, sB.T), nP = nz(sP, rP, dP), tP = sameTE(dP);
    const nT = refDba(tP), z = bluntDba(dP, sP, rP);
    if (nP && isFinite(nT)) pv = { te: tP.te, d0: nP.dba - nB.dba, dTE: nP.dba - nT, r0: z.map(x => x - nB.dba) };
  } catch (e) { pv = null; }
  const msT = performance.now() - t2;
  // verdict: label left (may be cut with an ellipsis, full text on hover), value and pass/fail right (never cut)
  let vh = '';
  const TIP = { '標準 1：推力 ≥ 原槳 95%': '同轉速時，推力比原槳少不到 5%', '標準 2：同推力降 ≥ 2 dB': '調轉速到和原槳同推力，噪音降 2 dB(A) 以上',
    '標準 2：對薄尾緣原槳': '同推力噪音降 2 dB(A) 以上，對照組是原本薄尾緣的原槳', '標準 2′：對同厚度原槳': te ? `同推力噪音降 2 dB(A) 以上，對照組是同樣 ${TE_LABEL[te.te]} 加厚尾緣、2 葉、沒有鋸齒的原槳` : '' };
  const line = (label, val, ok, g, tip) => (g ? `<span class="vg" title="${tip || TIP[label] || label}" data-g="${g}"><em>${label}</em></span>` : `<span${tip ? ' class="w2"' : ''} title="${tip || TIP[label] || label}">${label.replace('|', '<br>')}</span>`) + `<b class="${ok == null ? 'na' : ok ? 'ok' : 'bad'}">${val}${ok == null ? '' : ok ? '　過' : '　未過'}</b>`;
  if (isBase) vh = '<span>選一個仿生設計才會和原槳比較</span><b class="na">—</b>';
  else {
    const dT = sV0.T / sB.T - 1;
    vh += line(`標準 1：同轉速 ${S.rpm} RPM|推力 ≥ 原槳 95%`, '→ ' + ((1 + dT) * 100).toFixed(0) + '%', dT > -0.05, null, // at the same RPM, as the ratio of the threshold
      `標準 1 在同轉速（兩者都是 ${S.rpm} RPM）比推力：推力比原槳少不到 5% 就過。噪音（標準 2）則是把設計的轉速調到和原槳同推力再比，所以兩項的轉速不同。`);
    if (nVT && nB) { const dN = nVT.dba - nB.dba; vh += line(te ? '標準 2：對薄尾緣原槳' : '標準 2：同推力降 ≥ 2 dB', sdb(dN), dN <= -2); }
    else vh += line('標準 2：同推力降 ≥ 2 dB', sVT ? '噪音無解' : '無同推力轉速', null);
    if (te) vh += line(`標準 2′：對同厚度原槳`, isFinite(dTE) ? sdb(dTE) : '無解', isFinite(dTE) ? dTE <= -2 : null, 'samete');
    if (isFinite(dFeat)) vh += line('仿生淨效果', sdb(dFeat), null, 'featnet');
    if (bl && bl.v2B.every(isFinite)) vh += line('鈍尾緣三情境', `${sdb(Math.min(...bl.v2B))} ～ ${sdb(Math.max(...bl.v2B))}`, null, 'bluntrange',
      `加厚 ${TE_LABEL[te.te]} 尾緣上的鋸齒，對「鈍尾緣」噪音的影響沒有實測：分別假設 −10、0、+2.5 dB，算出對薄尾緣原槳的同推力噪音差。必須靠列印後實測定錨。`);
  }
  $('verdict').innerHTML = vh; glossify($('verdict'));
  $('verdict').title = te ? `加厚尾緣（${TE_LABEL[te.te]}）的尾緣是平的、不是尖的，本身就比薄尾緣吵；同厚度原槳用同一個加厚翼型、沒有鋸齒，只看仿生構造和葉片數的差別。` : '';

  // charts
  const rr = s => s.els.map(e => e.r / rotB.R);
  span({ xlabel: 'r/R', series: [{ x: rr(sV), y: sV.els.map(e => e.dT), color: '#b7acff', width: 2.4 },
                                  { x: rr(sB), y: sB.els.map(e => e.dT), color: '#ffffff', dash: '5 4', width: 1.6 }] }); // baseline drawn last: stays visible
  if (nV) { // fixed range (top at least 30 dB(A), 70 dB tall): toggling the TE or the design does not rescale the axis
    const top = Math.max(30, Math.ceil(Math.max(...nV.splA, ...(nB ? nB.splA : [])) / 10) * 10);
    spec({ freq: nV.freq, a: nV.splA, b: isBase ? null : nB && nB.splA, top, bot: top - 70 });
  } else spec({ msg: '這組條件的噪音算不出來（BEMT 沒有收斂）' });
  $('spec-note').textContent = S.nCrit !== 3 ? '灰＝原槳 · 邊界層 n_crit 3' : '灰＝原槳';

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
    $('h-shade-t').textContent = `葉面：${q === 'dT' ? '推力' : '扭矩'}比原槳少`;
    $('h-shade-r').textContent = `多（最深色＝差了原槳最大值的 ${sc * 100}%）`;
  }
  const vmax = scene.setFlow(sV, rotV, sB, rotB);
  scene.setNoise(nV && nB && !isBase ? nV.dba - nB.dba : 0, isFinite(dTE) && S.mode === 'thrust' ? `對同厚度原槳 ${sdb(dTE)}` : '',
    nB && !isBase ? { base: nB.dba, des: nV ? nV.dba : NaN } : null);
  // 7: equal-thrust mode: the slider stays the original's RPM; the design's trimmed RPM is shown next to it
  $('o-rpm').textContent = trimmed ? `${S.rpm} RPM（同推力時 ${dShort} ${Math.round(sVT.rpm)} RPM）` : `${S.rpm} RPM`;
  const pd = D.pitch(dV) || 0;
  $('o-db').textContent = (S.dB > 0 ? '+' : '') + S.dB + '°' + (pd ? `（${dShort} 已內建 ${pd > 0 ? '+' : ''}${pd}°）` : '');
  $('r-bl').textContent = isBase || rotV.B === 2 ? '2' : `${rotV.B}（原槳 2）`;
  $('o-rpm').title = trimmed ? `滑桿是原槳的轉速；同推力模式下，${dShort} 的轉速被調到和原槳推力相同` : '';
  if (engine) { // unweighted band SPL + Gutin tones of the same solutions as the table
    const spOf = n => n && { freq: n.freq, spl: n.spl, tones: n.tones };
    engine.setSpectra(spOf(nB), spOf(isBase ? nB : nV));
    sndDelta = nd; sndLabel();
  }
  $('h-vmax').textContent = `0–${vmax.toFixed(1)} m/s`;
  meta.textContent = `資料 ${lab.generated}`;
  meta.title = `BEMT ${ms.toFixed(0)} ms ＋ 噪音 ${(msN + msT).toFixed(0)} ms · ${S.preset === 'current' ? '目前模型（n_crit 3、ΔCd 0.0325、Snel）' : S.preset === 'raw' ? '原始模型' : '自訂模型'}`;
  headline(isBase, nVT && nB ? nVT.dba - nB.dba : NaN, dTE, te, sVT, pv, bl);
}

/* centre header: the conclusion in plain words (always the equal-thrust result, as criterion 2), then a caveat when
   the equal-thrust RPM is below the range the noise model was validated on (Li 2018: 5000-7000 RPM), then the description */
function headline(isBase, dN, dTE, te, sVT, pv, bl) {
  const d = DESIGNS.find(x => x.id === S.design), q = x => `${x > 0 ? '吵' : '安靜'} ${Math.abs(x).toFixed(2)}\u00a0dB`; // no-break space: "dB" never wraps alone
  let h = d.name;
  if (!isBase && isFinite(dN)) {
    if (S.design === 'v2' && te && bl && bl.v2B.every(isFinite)) h = `V2 列印版（${TE_LABEL[te.te]} 加厚尾緣）比薄尾緣原槳 ${sdb(Math.min(...bl.v2B))} ～ ${sdb(Math.max(...bl.v2B))}（鈍尾緣三情境，須實測定錨）`;
    else if (S.design === 'v2' && te && isFinite(dTE)) h = `V2 列印版（${TE_LABEL[te.te]} 加厚尾緣）比薄尾緣原槳${q(dN)}，比同樣 ${TE_LABEL[te.te]} 的原槳${q(dTE)}`;
    else if (S.design === 'v2') h = `3 葉靜音槳 V2：同推力下模擬${q(dN)}(A)`;
    else if (te && isFinite(dTE)) h = `${d.name}：同推力下比薄尾緣原槳${q(dN)}，比同樣 ${TE_LABEL[te.te]} 的原槳${q(dTE)}`;
    else h = `${d.name}：同推力下模擬${q(dN)}(A)`;
  }
  $('h-name').textContent = h;
  caveat = !isBase && sVT && sVT.rpm < 4950 && S.noise === 'amiet' ? '模擬；轉速低於模型驗證範圍，低轉速時模型可能低估噪音。' : !isBase ? '模擬結果。' : '';
  // V2 thin: the version that can be printed has a 0.4 mm TE; say in one line how it compares (same equal-thrust model)
  if (+S.tu > 0) caveat = '含前緣紊流噪音（進氣紊流 u′ ' + S.tu + ' m/s、Λ ' + S.lam + ' mm；敏感度分析，真實進氣紊流沒有實測）。' + (caveat ? '<br>' + caveat : '');
  if (pv && pv.r0.every(isFinite)) caveat += `<br>列印版（${TE_LABEL[pv.te]} 尾緣）對原槳 ${sdb(Math.min(...pv.r0))} ～ ${sdb(Math.max(...pv.r0))}（鈍尾緣三情境；未實測，須列印後量測定錨）。`;
  $('h-sub').innerHTML = (caveat ? `<b>${caveat}</b>` : '') + esc(subTxt);
}

// ---------- start ----------
syncInputs(); syncSeg();
pick(fromHash(location.hash.slice(1)) || 'v2'); // first open (no hash): the product V2, thin TE, equal thrust
