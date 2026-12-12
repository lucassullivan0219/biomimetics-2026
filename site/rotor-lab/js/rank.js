/* Right column: ranking of every design combination (data/sweep.json, written by sim/sweep_lab_combos.mjs with the same
   JS models as this page): each design trimmed to the baseline's thrust at 5000 RPM, noise 45 deg below at 1 m.
   Always open. Checkbox filters (blades, pitch, TE, each feature, validated RPM range) and scenario switches (comparison,
   noise model, inflow turbulence u' at Lambda 5 mm, bluntness scenario, BEMT model). The noise model, u' and BEMT model
   follow the left column (app.js calls setCurrent after every recompute); switching them here clicks the left column's
   buttons, so both stay the same. A row click loads that design (onPick(hash)). */
(function () {
  'use strict';
  var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var sg = function (x, d) { return x == null || !isFinite(x) ? '—' : (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(d); };
  var TE = { thin: '薄尾緣', '0.4mm': '0.4 mm 尾緣' };
  var TU = ['0', '0.05', '0.1', '0.2', '0.3'], TK = { '0.05': '005', '0.1': '01', '0.2': '02', '0.3': '03' };
  var CMP = [['d_thin', '對薄尾緣原槳'], ['d_same', '對同厚度原槳'], ['d_feat', '仿生淨效果'], ['P', '同推力功率']];
  var BL = [['lo', '樂觀'], ['0', '0 dB'], ['hi', '保守']];
  var data = null, I = {}, host = null, onPick = null, gloss = function () {}, cur = null, lastCur = null, OFF = false;
  function rpmOf(r) { return r[I[S.bemt === 'raw' ? 'u_rpm' : 'rpm']]; } // equal-thrust RPM of the BEMT model shown
  var S = { cmp: 'd_thin', noise: 'amiet', tu: '0', blunt: '0', bemt: 'current', lam: '5', bemtLeft: 'current' };
  var FIL = { B: { 2: 1, 3: 1, 4: 1 }, dB: { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1 }, te: { thin: 1, '0.4mm': 1 },
              tub: { no: 1, root: 1, full: 1 }, ser: { no: 1, L18: 1, STE1: 1, STE2: 1 }, rib: { no: 1, yes: 1 }, val: 0 };

  function cat(r) { // filter categories of a row
    var t = r[I.tub], s = r[I.ser];
    return { tub: t === '—' ? 'no' : /根部/.test(t) ? 'root' : 'full', ser: s === '—' ? 'no' : /STE1/.test(s) ? 'STE1' : s,
             rib: r[I.rib] === '—' ? 'no' : 'yes' };
  }
  // two lines: blades, pitch and TE in the first; one chip per feature (setting and r/R span) in the second, chips never wrap
  function nameOf(r) {
    var h = r[I.hash], f2 = function (x) { return (+x).toFixed(2); }, ch = function (t, c) { return '<span class="ch' + (c ? ' ' + c : '') + '">' + t + '</span>'; };
    var t = /t:A(\d+)L([\d.]+):([\d.]+):([\d.]+)/.exec(h), sv = /s:([^:|]+):[^:]+:([\d.]+):([\d.]+)/.exec(h), rb = /r:(\d+):([\d.]+):([\d.]+)/.exec(h);
    var chips = (t ? ch('瘤突 A' + t[1] + ' λ' + t[2] + ' ' + f2(t[3]) + '–' + f2(t[4])) : '') + (sv ? ch(sv[1] + ' 鋸齒 ' + f2(sv[2]) + '–' + f2(sv[3])) : '') +
      (rb ? ch('溝槽 ' + rb[1] + ' µm ' + f2(rb[2]) + '–' + f2(rb[3])) : '');
    var l1 = FIN[h] ? '<b>' + FIN[h] + '</b> · ' + r[I.B] + ' 葉 +' + r[I.dB] + '° · ' + TE[r[I.te]]
      : '<b>' + r[I.B] + ' 葉 ' + (r[I.dB] ? '+' + r[I.dB] : '0') + '°</b> · ' + TE[r[I.te]];
    return '<span class="n1">' + l1 + '</span><span class="n2">' + (chips || ch('無仿生構造', 'no')) + '</span>';
  }
  // which column answers the chosen scenario; null + reason when the sweep has no such column
  function column() {
    if (S.cmp === 'P') return S.bemt === 'raw' ? { k: 'u_P' } : { k: 'P' };
    if (S.noise === 'bpm') {
      if (S.tu !== '0' || S.bemt === 'raw') return { why: 'BPM 只算了乾淨進氣、目前 BEMT 模型' };
      if (S.cmp === 'd_same') return { why: 'BPM 沒有算「對同厚度原槳」' };
      return { k: S.cmp === 'd_thin' ? 'bpm_thin' : 'bpm_feat' };
    }
    if (S.tu !== '0') {
      if (S.bemt === 'raw') return { why: '進氣紊流情境只用目前 BEMT 模型算' };
      if (S.cmp === 'd_same') return { why: '進氣紊流情境沒有算「對同厚度原槳」' };
      return { k: (S.cmp === 'd_thin' ? 't' : 'tf') + TK[S.tu] };
    }
    if (S.bemt === 'raw') return S.cmp === 'd_feat' ? { why: '原始 BEMT 模型沒有算「仿生淨效果」' } : { k: S.cmp === 'd_thin' ? 'u_thin' : 'u_same' };
    return { k: S.cmp, blunt: S.cmp === 'd_thin' && S.blunt !== '0' };
  }
  function val(r, col) {
    if (col.blunt && r[I.b_lo] != null) return r[S.blunt === 'lo' ? I.b_lo : I.b_hi];
    var v = r[I[col.k]];
    return col.k === 'd_same' && r[I.te] === 'thin' ? r[I.d_thin] : v; // thin TE: the same-TE baseline is the thin one
  }
  function seg(k, opts) {
    return '<span class="rk-seg" data-k="' + k + '">' + opts.map(function (o) {
      return '<button type="button" data-v="' + o[0] + '" aria-pressed="' + (S[k] === o[0]) + '">' + o[1] + '</button>';
    }).join('') + '</span>';
  }
  var G = { cmp: 'rkcmp', noise: 'rkscen', tu: 'tu', blunt: 'bluntrange', B: 'blades', dB: 'dbd', te: 'te', tub: 'tub', ser: 'ser', rib: 'rib' };
  function boxes(k, label, opts) {
    return '<div class="row"><b data-g="' + G[k] + '">' + label + '</b>' + opts.map(function (o) {
      return '<label><input type="checkbox" data-f="' + k + '" data-v="' + o[0] + '"' + (FIL[k][o[0]] ? ' checked' : '') + '>' + o[1] + '</label>';
    }).join('') + '</div>';
  }
  function controls() {
    return '<div class="rkf">' +
      '<div class="row"><b data-g="rkcmp">比較</b>' + seg('cmp', CMP) + '</div>' +
      '<div class="row"><b data-g="rkscen">情境</b>' + seg('noise', [['amiet', 'Amiet'], ['bpm', 'BPM']]) + seg('bemt', [['current', '目前 BEMT'], ['raw', '原始 BEMT']]) + '</div>' +
      '<div class="row"><b data-g="tu">紊流 u′</b>' + seg('tu', TU.map(function (u) { return [u, u === '0' ? '無' : u]; })) + '</div>' +
      '<div class="row"><b data-g="bluntrange">鈍尾緣</b>' + seg('blunt', BL) + '</div>' +
      boxes('B', '葉數', [['2', '2'], ['3', '3'], ['4', '4']]) +
      boxes('dB', '槳距', [['0', '0°'], ['1', '+1'], ['2', '+2'], ['3', '+3'], ['4', '+4']]) +
      boxes('te', '尾緣', [['thin', '薄'], ['0.4mm', '0.4 mm']]) +
      boxes('tub', '瘤突', [['no', '無'], ['root', '根部 A2 λ7.5'], ['full', '全展長（3 種）']]) +
      boxes('ser', '鋸齒', [['no', '無'], ['L18', 'L18'], ['STE1', 'STE1'], ['STE2', 'STE2']]) +
      boxes('rib', '溝槽', [['no', '無'], ['yes', '有']]) +
      '<div class="row"><label><input type="checkbox" data-f="val"' + (FIL.val ? ' checked' : '') + '>只看同推力轉速 ≥ 5000 RPM（噪音模型驗證範圍）</label><i class="qk" data-g="valid"></i></div></div>' +
      '<p class="rk-n" id="rk-n"></p><div class="rk-w" id="rk-w"></div>';
  }
  function keyOf(r) { return r[I.hash]; }
  // the two final designs (same hashes as NAMED in js/app.js)
  var FIN = { 'b:4|db:4|t:A2L7.5:0.15:0.35|s:STE1:thin:0.78:0.95|r:300:0.45:0.95': '最終設計・三構造版', 'b:4|db:4|t-|s:STE1:thin:0.78:0.95|r-': '最終設計・貓頭鷹版' };
  function render(scroll) {
    if (!data) return;
    var col = column(), w = host.querySelector('#rk-w'), n = host.querySelector('#rk-n');
    var notes = [];
    if (S.tu !== '0' && S.lam !== '5') notes.push('<b>排行用 Λ 5 mm</b>（左欄是 Λ ' + esc(S.lam) + ' mm）');
    if (OFF) notes.push('<b>排行固定在 5000 RPM、懸停、45°、同推力</b>（左欄的操作條件不同，數字會和中間結果不一樣）');
    if (S.bemtLeft === 'custom') notes.push('<b>左欄 BEMT 是自訂</b>，排行只有目前／原始兩種模型');
    var scen = (S.noise === 'bpm' ? 'BPM' : 'Amiet') + (S.tu !== '0' ? '、u′ ' + S.tu + ' m/s（Λ 5 mm）' : '、乾淨進氣') + (S.bemt === 'raw' ? '、原始 BEMT' : '') + (col.blunt ? '、鈍尾緣' + (S.blunt === 'lo' ? '樂觀' : '保守') : '');
    if (S.blunt !== '0' && !col.blunt) notes.push('鈍尾緣情境只用在「對薄尾緣原槳、Amiet、乾淨進氣、目前 BEMT」');
    if (col.blunt) notes.push('鈍尾緣情境只改排行；中間結果用 0 dB 情境，三個情境的範圍在判定區');
    if (!col.k) { n.innerHTML = notes.concat('這個情境沒有預先算好的資料：' + col.why + '。').join('；'); w.innerHTML = ''; return; }
    var rows = data.rows.filter(function (r) {
      var c = cat(r);
      return FIL.B[r[I.B]] && FIL.dB[r[I.dB]] && FIL.te[r[I.te]] && FIL.tub[c.tub] && FIL.ser[c.ser] && FIL.rib[c.rib] && (!FIL.val || rpmOf(r) >= 5000);
    }).map(function (r) { return [r, val(r, col)]; }).filter(function (x) { return x[1] != null && isFinite(x[1]); });
    rows.sort(function (a, b) { return a[1] - b[1]; });
    var pos = -1; rows.forEach(function (x, i) { if (keyOf(x[0]) === cur) pos = i; });
    var head = CMP.filter(function (c) { return c[0] === S.cmp; })[0][1];
    var neg = { d_thin: '負數＝比薄尾緣 2 葉原槳安靜', d_same: '負數＝比同樣尾緣厚度的 2 葉原槳安靜', d_feat: '負數＝比同葉數、同槳距、同尾緣、沒有仿生構造的槳安靜', P: '負數＝比原槳省電' }[S.cmp];
    n.innerHTML = notes.concat('情境：' + scen + '。' + rows.length + ' 組' + (pos >= 0 ? '，<b>本設計第 ' + (pos + 1) + ' 名</b>' : '，目前設計不在預先算好的組合裡（範圍或設定不同），或被篩掉了') +
      '。' + neg + '；⚠＝轉速低於驗證範圍。全部是模擬、只看相對差值。').join('；');
    w.innerHTML = '<table class="rk-t"><thead><tr><th>#</th><th class="f"><span data-g="rkname">設計</span></th><th title="' + head + '">' + {d_thin: '對薄尾緣', d_same: '對同厚度', d_feat: '仿生淨', P: '功率'}[S.cmp] + '</th>' + (S.cmp === 'P' ? '' : '<th>功率</th>') + '<th title="同推力轉速">RPM</th></tr></thead><tbody>' +
      rows.map(function (x, i) {
        var r = x[0], h = 'd=' + encodeURIComponent(r[I.hash]);
        var rp = rpmOf(r), warn = rp != null && rp < 5000, k = keyOf(r);
        return '<tr data-h="' + esc(h) + '" class="' + (FIN[r[I.hash]] ? 'fin ' : '') + (k === cur ? 'cur' : '') + '"><td>' + (i + 1) + '</td><td class="f">' + nameOf(r) + '</td><td class="k">' + sg(x[1], S.cmp === 'P' ? 1 : 2) + (S.cmp === 'P' ? '%' : '') +
          '</td>' + (S.cmp === 'P' ? '' : '<td>' + sg(r[I[S.bemt === 'raw' ? 'u_P' : 'P']], 1) + '%</td>') + '<td' + (warn ? ' class="w" title="同推力轉速低於噪音模型驗證過的 5000–7000 RPM，實際降幅可能較小"' : '') + '>' + (rp == null ? '—' : rp) + (warn ? '⚠' : '') + '</td></tr>';
      }).join('') + '</tbody></table>';
    gloss(w);
    if (scroll) { var t = w.querySelector('tr.cur'); if (t) w.scrollTop = Math.max(0, t.offsetTop - w.clientHeight / 2); }
  }
  function leftClick(k, v) { var b = document.querySelector('aside.l .seg[data-k="' + k + '"] button[data-v="' + v + '"]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); }
  function init(el, gl, pick) {
    host = el; gloss = gl || gloss; onPick = pick;
    fetch('data/sweep.json?v=20261212a').then(function (r) { return r.json(); }).then(function (j) {
      data = j; j.cols.forEach(function (c, i) { I[c] = i; }); j.rows = j.rows.filter(function (r) { return !r[I.preset]; }); /* retired V2 presets */ host.innerHTML = controls(); gloss(host); render(true);
    }).catch(function () { host.textContent = '排行資料載入失敗。'; });
    host.addEventListener('click', function (e) {
      var b = e.target.closest('.rk-seg button');
      if (b) {
        var k = b.parentNode.getAttribute('data-k'), v = b.getAttribute('data-v');
        S[k] = v; host.querySelectorAll('.rk-seg[data-k="' + k + '"] button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        if (k === 'noise') leftClick('noise', v);
        if (k === 'tu') leftClick('tu', v);
        if (k === 'bemt') leftClick('preset', v);
        render(true); return;
      }
      if (e.target.closest('.gq')) return;
      var tr = e.target.closest('tr[data-h]');
      if (tr && onPick) onPick(tr.getAttribute('data-h'));
    });
    host.addEventListener('change', function (e) {
      var x = e.target.closest('input[data-f]'); if (!x) return;
      var f = x.getAttribute('data-f');
      if (f === 'val') FIL.val = x.checked ? 1 : 0; else FIL[f][x.getAttribute('data-v')] = x.checked ? 1 : 0;
      render(true);
    });
    return api;
  }
  // after every recompute: the current design's key and the left column's scenario
  function setCurrent(key, ctx) {
    var ch = key !== lastCur; cur = lastCur = key;
    var s0 = S.noise + S.tu + S.bemt + S.lam + S.bemtLeft + OFF;
    OFF = ctx.rpm != null && (+ctx.rpm !== 5000 || +ctx.V !== 0 || +ctx.dB !== 0 || ctx.obs !== '45below' || ctx.mode !== 'thrust');
    S.noise = ctx.noise; S.tu = TU.indexOf(String(ctx.tu)) >= 0 ? String(ctx.tu) : S.tu; S.lam = String(ctx.lam);
    S.bemtLeft = ctx.bemt; if (ctx.bemt === 'current' || ctx.bemt === 'raw') S.bemt = ctx.bemt;
    var sc = s0 !== S.noise + S.tu + S.bemt + S.lam + S.bemtLeft + OFF;
    if (!data) return;
    if (sc) host.querySelectorAll('.rk-seg').forEach(function (g) { var k = g.getAttribute('data-k');
      g.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(S[k] === x.getAttribute('data-v'))); }); });
    if (ch || sc) render(true);
  }
  var api = { init: init, setCurrent: setCurrent };
  window.LabRank = api;
})();
