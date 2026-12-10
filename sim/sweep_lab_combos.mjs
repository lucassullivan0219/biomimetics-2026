// Full-combination sweep of the rotor-lab design axes with the browser models (js/bemt.js, js/design.js,
// js/noise.js), which sim/test_lab_bemt.mjs checks against the Python BEMT and noise code.
// Axes: blades B 2/3/4 x pitch offset dB 0..4 deg x tubercles (none, A2L7.5 root 0.15-0.35, three settings on the
// full span) x serrations (none, L18, STE1, STE2 on their literature spans) x TE (thin, 0.4 mm; STE2 thin only)
// x riblets (none, s 300 um on 0.45-0.95), plus the two V2 product presets.
// Each design is trimmed to the thrust of the 2-blade baseline at 5000 RPM (hover) and compared, at the 45 deg
// below observer 1 m away (Amiet TE noise with the H <= 2.6 cap + Gutin tones, A-weighted), with
//   d_thin: the thin-TE 2-blade baseline, d_same: the 2-blade baseline with the same thickened TE (no teeth),
//   d_feat: the same blades, pitch and TE without any bionic feature (net effect of the features alone),
//   (js/design.js refDesign = sim/product_v2_study.py ref_design; serrations end on the last whole CAD tooth),
//   bpm_thin / bpm_feat: the same with the second noise track (BPM TBL-TE on NeuralFoil BL; current model only),
//   b_lo / b_hi: d_thin with the bluntness of serrated stations at -10 / +2.5 dB (thickened TE with teeth only),
//   t005..t03 / tf005..tf03: d_thin / d_feat with inflow turbulence u' 0.05 / 0.1 / 0.2 / 0.3 m/s (Lambda 5 mm), i.e.
//   Amiet TE + Amiet LE noise on design, baseline and feature base alike (the rotor lab's u' setting; current model only).
// Both BEMT models: current (n_crit 3, dCd 0.0325, Snel) and uncorrected (n_crit 3 only).
// Writes sim/out/lab_sweep.json (all rows) and site/rotor-lab/data/sweep.json (compact, for the ranking table).
// Run: node sim/sweep_lab_combos.mjs   (~10-20 min on one core)
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const here = new URL('.', import.meta.url);
const p = f => new URL(f, here).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const B = require(p('../site/rotor-lab/js/bemt.js')), D = require(p('../site/rotor-lab/js/design.js')), N = require(p('../site/rotor-lab/js/noise.js'));
const lab = JSON.parse(readFileSync(p('../site/rotor-lab/data/lab.json'), 'utf8'));
const model = new B.Model(lab), nmodel = new N.Model(lab, B.Table), F = lab.features, RR = lab.rotor.r_over_R;
const RPM0 = 5000, OBS = N.observer(1, lab.noise.observers['45below']);
const MODELS = { current: { nCrit: 3, dcd: lab.defaults.dcd, snel: true }, uncorrected: { nCrit: 3, dcd: 0, snel: false } };

const TUB = [null, { set: 'A2L7.5', r0: 0.15, r1: 0.35, tag: 'A2L7.5 根部' },
  ...F.tubercle_settings.map(s => ({ set: s, r0: 0.15, r1: 1, tag: s + ' 全展長' }))];
const SER = [null, ...['L18', 'STE1', 'STE2'].map(s => ({ set: s, r0: F.serrations[s].r0, r1: F.serrations[s].r1, k0: F.serrations[s].r0, k1: F.serrations[s].r1 }))];
const RIB = [null, { s: 300, r0: 0.45, r1: 0.95 }];
const designs = [];
for (const Bn of F.blades) for (const dB of [0, 1, 2, 3, 4]) for (const tub of TUB) for (const ser of SER)
  for (const te of ser ? ['thin', '0.4mm'].filter(t => F.ser_te[ser.set].includes(t)) : ['thin']) for (const rib of RIB) {
    const d = { B: Bn, dB, spinner: 'flat', tub: tub && { set: tub.set, r0: tub.r0, r1: tub.r1 }, ser: ser && { ...ser, te }, rib };
    designs.push({ d, tub: tub ? tub.tag : '—', ser: ser ? ser.set : '—', te, rib: rib ? 's300' : '—' });
  }
for (const id of F.products) designs.push({ d: lab.variants[id].design, preset: id, tub: 'A2L7.5 根部', ser: 'STE1（V2 位置）', te: lab.variants[id].design.ser.te, rib: 's300' });

function specsOf(d) { const s = D.stationSpec(lab, d, RR); s.B = d.B || 2; s.dB = d.dB || 0; return s; }
const noiseOf = (sol, rot, st, nm = 'amiet', extra, inflow = null) => nmodel.rotorNoise(sol, rot, st, OBS, nm, inflow, extra);
const TU = [0.05, 0.1, 0.2, 0.3], LAM = 0.005, TK = u => String(u).replace('0.', '0'); // column keys t005, t01, t02, t03
const BLUNT = lab.noise.opts.blunt_scenarios;
const refCache = {};
function refDba(ref, o, m, T, nm, inflow = null) { // equal-thrust dB(A) of a design-specific baseline, cached by its spec
  const k = [m, nm, inflow ? inflow.u : 0, ref.specs.B, ref.specs.dB, ref.specs.map(x => x[0]).join(',')].join('|');
  if (refCache[k] == null) { const rT = model.build(ref.specs, o), sT = B.trim(rT, 0, T); refCache[k] = noiseOf(sT, rT, ref.stations(rT), nm, undefined, inflow).dba; }
  return refCache[k];
}

const out = { run: new Date().toISOString().slice(0, 10), rpm0: RPM0, observer: '45below 1 m', te_model: 'amiet', models: {}, rows: [] };
const t0 = Date.now();
for (const [m, o] of Object.entries(MODELS)) {
  const rB = model.build('baseline', o), sB = B.solve(rB, 0, RPM0), stB = D.stations(lab, lab.variants.baseline.design, rB);
  const nB = noiseOf(sB, rB, stB), nBb = noiseOf(sB, rB, stB, 'bpm');
  out.models[m] = { T: sB.T, P: sB.P, dba: nB.dba, dba_bpm: nBb.dba };
  const nBt = Object.fromEntries(TU.map(u => [u, noiseOf(sB, rB, stB, 'amiet', undefined, { u, lam: LAM }).dba]));
  if (m === 'current') out.models[m].dba_tu = nBt;
  designs.forEach((x, i) => {
    const row = out.rows[i] || (out.rows[i] = { B: x.d.B, dB: x.d.dB, tub: x.tub, ser: x.ser, te: x.te, rib: x.rib, preset: x.preset || null, hash: D.encode(x.d) });
    try {
      const rot = model.build(specsOf(x.d), o), st = D.stations(lab, x.d, rot);
      const s0 = B.solve(rot, 0, RPM0), sT = B.trim(rot, 0, sB.T);
      if (!sT) throw new Error('no trim');
      const n = noiseOf(sT, rot, st);
      const same = D.refDesign(lab, x.d, false), feat = D.refDesign(lab, x.d, true);
      const dSame = n.dba - refDba(same, o, m, sB.T, 'amiet'), dFeat = n.dba - refDba(feat, o, m, sB.T, 'amiet');
      row[m] = { rpm: +sT.rpm.toFixed(0), T5000: +(s0.T / sB.T * 100).toFixed(1), P: +((sT.P / sB.P - 1) * 100).toFixed(2),
                 dba: +n.dba.toFixed(2), d_thin: +(n.dba - nB.dba).toFixed(2), d_same: +dSame.toFixed(2), d_feat: +dFeat.toFixed(2) };
      if (m === 'current') {
        const nb = noiseOf(sT, rot, st, 'bpm');
        row[m].bpm_thin = +(nb.dba - nBb.dba).toFixed(2);
        row[m].bpm_feat = +(nb.dba - refDba(feat, o, m, sB.T, 'bpm')).toFixed(2);
        for (const u of TU) { const inf = { u, lam: LAM }, nt = noiseOf(sT, rot, st, 'amiet', undefined, inf).dba;
          row[m]['t' + TK(u)] = +(nt - nBt[u]).toFixed(2); row[m]['tf' + TK(u)] = +(nt - refDba(feat, o, m, sB.T, 'amiet', inf)).toFixed(2); }
        if (same.thick && x.d.ser) {
          const z = BLUNT.map(b => noiseOf(sT, rot, st, 'amiet', { bluntSerrDb: b }).dba - nB.dba);
          row[m].b_lo = +Math.min(...z).toFixed(2); row[m].b_hi = +Math.max(...z).toFixed(2);
        }
      }
    } catch (e) { row[m] = { error: String(e.message || e) }; }
    if (i % 100 === 0) console.log(`${m} ${i}/${designs.length} ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  });
}
const ok = out.rows.filter(r => r.current && r.current.d_thin != null);
console.log(`rows ${out.rows.length}, solved ${ok.length}, errors ${out.rows.length - ok.length}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
writeFileSync(p('out/lab_sweep.json'), JSON.stringify(out, null, 1));
// compact table for the page
const cols = ['B', 'dB', 'tub', 'ser', 'te', 'rib', 'preset', 'hash', 'rpm', 'T5000', 'P', 'd_thin', 'd_same', 'd_feat', 'u_thin', 'u_same',
  'u_P', 'u_rpm', 'bpm_thin', 'bpm_feat', 'b_lo', 'b_hi', ...TU.map(u => 't' + TK(u)), ...TU.map(u => 'tf' + TK(u))];
const U = r => r.uncorrected || {};
const rows = ok.map(r => [r.B, r.dB, r.tub, r.ser, r.te, r.rib, r.preset, r.hash, r.current.rpm, r.current.T5000, r.current.P,
  r.current.d_thin, r.current.d_same, r.current.d_feat, U(r).d_thin ?? null, U(r).d_same ?? null, U(r).P ?? null, U(r).rpm ?? null,
  r.current.bpm_thin ?? null, r.current.bpm_feat ?? null, r.current.b_lo ?? null, r.current.b_hi ?? null,
  ...TU.map(u => r.current['t' + TK(u)] ?? null), ...TU.map(u => r.current['tf' + TK(u)] ?? null)]);
writeFileSync(p('../site/rotor-lab/data/sweep.json'), JSON.stringify({ run: out.run, rpm0: RPM0, observer: out.observer, base: out.models,
  noise_models: { main: 'Amiet + Rozenberg, H cap 2.6', second: 'BPM on NeuralFoil BL' }, blunt_scenarios: BLUNT, turbulence: { u: TU, lam_m: LAM }, cols, rows }));
// V2 rank and the reference designs, for the record
const rank = (key, te) => { const rs = ok.filter(r => te === 'all' || r.te === te).sort((a, b) => a.current[key] - b.current[key]);
  return Object.fromEntries(rs.map((r, i) => [r.preset, i + 1]).filter(x => x[0])); };
console.log('V2 rank by d_thin (all):', JSON.stringify(rank('d_thin', 'all')), ' within TE:', JSON.stringify({ thin: rank('d_thin', 'thin'), '0.4mm': rank('d_thin', '0.4mm') }),
  ' by d_feat (all):', JSON.stringify(rank('d_feat', 'all')), ' of', ok.length);
for (const r of ok.filter(r => r.preset || (r.tub === '—' && r.ser === '—' && r.rib === '—' && (r.dB === 2 || r.dB === 4) && r.B >= 3)))
  console.log(`${r.preset || ''} B${r.B} p${r.dB} ${r.te}: rpm ${r.current.rpm} P ${r.current.P}% d_thin ${r.current.d_thin} d_same ${r.current.d_same} d_feat ${r.current.d_feat} bpm ${r.current.bpm_thin}/${r.current.bpm_feat} blunt ${r.current.b_lo ?? ''}..${r.current.b_hi ?? ''} | unc d_thin ${U(r).d_thin} P ${U(r).P}`);
