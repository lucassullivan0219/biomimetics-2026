/* Ranking of every design combination (data/sweep.json, written by sim/sweep_lab_combos.mjs with the same JS models
   as this page): each design trimmed to the baseline's thrust at 5000 RPM, noise 45 deg below at 1 m.
   Opens from the header button #rk-btn; a row's 「看這組」 loads it in the triple card (custom) at equal thrust. */
(function () {
  'use strict';
  var btn = document.getElementById('rk-btn'), dlg = document.getElementById('rk');
  if (!btn || !dlg) return;
  var data = null, S = { b: 'all', te: 'all', sort: 'd_thin', n: 30 };
  var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var sg = function (x, d) { return x == null || !isFinite(x) ? '—' : (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(d); };
  var TE = { thin: '薄', '0.4mm': '0.4 mm' };
  var SORT = { d_thin: ['對薄尾緣原槳', 1], d_same: ['對同厚度原槳', 1], d_feat: ['仿生淨效果', 1], P: ['功率', 1] };

  function seg(k, opts) {
    return '<span class="rk-seg" data-k="' + k + '">' + opts.map(function (o) {
      return '<button type="button" data-v="' + o[0] + '" aria-pressed="' + (S[k] === o[0]) + '">' + o[1] + '</button>';
    }).join('') + '</span>';
  }
  function render() {
    var c = data.cols, I = {}; c.forEach(function (n, i) { I[n] = i; });
    var rows = data.rows.filter(function (r) {
      return (S.b === 'all' || r[I.B] === +S.b) && (S.te === 'all' || r[I.te] === S.te);
    });
    var key = I[S.sort];
    rows.sort(function (a, b) { return a[key] - b[key]; });
    var v2 = rows.map(function (r, i) { return [r, i]; }).filter(function (x) { return x[0][I.preset]; });
    var top = rows.slice(0, S.n).map(function (r, i) { return [r, i]; });
    v2.forEach(function (x) { if (x[1] >= S.n) top.push(x); });
    var tr = function (x) {
      var r = x[0], hashOf = function (r) { return r[I.preset] ? (r[I.preset] === 'product_v2_thin' ? 'v2' : 'v2-print') : 'triple=' + encodeURIComponent(r[I.hash]); }, warn = r[I.rpm] < 5000 ? ' class="w" title="同推力轉速低於噪音模型驗證過的 5000–7000 RPM，實際降幅可能較小"' : '';
      var feat = [r[I.tub] !== '—' ? '瘤突 ' + r[I.tub] : '', r[I.ser] !== '—' ? '鋸齒 ' + r[I.ser] : '', r[I.rib] !== '—' ? '溝槽' : ''].filter(Boolean).join('＋') || '無仿生構造';
      return '<tr' + (r[I.preset] ? ' class="v2"' : '') + '><td>' + (x[1] + 1) + '</td><td>' + r[I.B] + '</td><td>' + (r[I.dB] ? '+' + r[I.dB] + '°' : '0°') + '</td><td class="f">' +
        (r[I.preset] ? '<b>V2</b> ' : '') + esc(feat) + '</td><td>' + TE[r[I.te]] + '</td><td' + warn + '>' + r[I.rpm] + (warn ? ' ⚠' : '') + '</td><td>' + sg(r[I.P], 1) + '%</td><td class="k">' +
        sg(r[I.d_thin], 2) + (r[I.b_lo] != null ? '<br><small>' + sg(r[I.b_lo], 1) + '～' + sg(r[I.b_hi], 1) + '</small>' : '') + '</td><td>' + (r[I.te] === 'thin' ? '同左' : sg(r[I.d_same], 2)) + '</td><td>' + sg(r[I.d_feat], 2) + '</td><td>' + sg(r[I.bpm_thin], 2) + '</td><td>' + sg(r[I.u_thin], 2) + '</td><td><a href="#' + esc(hashOf(r)) + '" data-h="' + esc(hashOf(r)) + '">看這組</a></td></tr>';
    };
    document.getElementById('rk-b').innerHTML =
      '<div class="rk-ctl">' + seg('b', [['all', '全部葉數'], ['2', '2 葉'], ['3', '3 葉'], ['4', '4 葉']]) + seg('te', [['all', '全部尾緣'], ['thin', '薄尾緣（量產）'], ['0.4mm', '0.4 mm（列印）']]) +
      seg('sort', [['d_thin', '依對薄尾緣原槳排序'], ['d_same', '依對同厚度原槳排序'], ['d_feat', '依仿生淨效果排序'], ['P', '依功率排序']]) + '</div>' +
      '<p class="rk-n">共 ' + rows.length + ' 組，列出前 ' + Math.min(S.n, rows.length) + ' 名' + (v2.some(function (x) { return x[1] >= S.n; }) ? '，另加 V2 的名次' : '') + '。數字是 dB(A)，負數＝比原槳安靜；0.4 mm 有鋸齒的列，下方小字是鈍尾緣三情境（−10／0／+2.5 dB）的範圍，未實測。只看相對差值，絕對音量不可信。</p>' +
      '<div class="rk-w"><table class="rk-t"><thead><tr><th>名次</th><th>葉數</th><th>槳距</th><th>仿生構造</th><th>尾緣</th><th title="和 2 葉原槳在 5000 RPM 推力相同時的轉速">同推力轉速</th><th>功率</th><th>對薄尾緣原槳</th><th title="和尾緣一樣厚、但沒有仿生構造的 2 葉原槳比">對同厚度原槳</th><th title="和同葉數、同槳距、同尾緣厚度、沒有仿生構造的槳比：只看仿生構造本身">仿生淨效果</th><th title="第二條噪音模型（BPM、同一套邊界層），對薄尾緣原槳">BPM 對照</th><th title="BEMT 不做阻力修正（ΔCd 0）的版本，對薄尾緣原槳">原始模型</th><th></th></tr></thead><tbody>' +
      top.map(tr).join('') + '</tbody></table></div>';
  }
  function load() {
    if (data) { render(); return; }
    document.getElementById('rk-b').textContent = '載入中…';
    fetch('data/sweep.json?v=20261211a').then(function (r) { return r.json(); }).then(function (j) { data = j; render(); })
      .catch(function () { document.getElementById('rk-b').textContent = '排行資料載入失敗。'; });
  }
  btn.addEventListener('click', function () { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', ''); load(); });
  document.getElementById('rk-x').addEventListener('click', function () { dlg.close ? dlg.close() : dlg.removeAttribute('open'); });
  dlg.addEventListener('click', function (e) {
    var b = e.target.closest('.rk-seg button');
    if (b) { S[b.parentNode.getAttribute('data-k')] = b.getAttribute('data-v'); render(); return; }
    var a = e.target.closest('a[data-h]');
    if (a) {
      e.preventDefault();
      var m = document.querySelector('.seg[data-k="mode"] button[data-v="thrust"]');
      if (m && m.getAttribute('aria-pressed') !== 'true') m.click();
      location.hash = a.getAttribute('data-h');
      dlg.close ? dlg.close() : dlg.removeAttribute('open');
    }
    if (e.target === dlg) dlg.close();
  });
})();
