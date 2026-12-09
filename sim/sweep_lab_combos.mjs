// Full-combination sweep of the rotor-lab design axes with the browser models (js/bemt.js, js/design.js,
// js/noise.js), which sim/test_lab_bemt.mjs checks against the Python BEMT and noise code.
// Axes: blades B 2/3/4 x pitch offset dB 0..4 deg x tubercles (none, A2L7.5 root 0.15-0.35, three settings on the
// full span) x serrations (none, L18, STE1, STE2 on their literature spans) x TE (thin, 0.4 mm; STE2 thin only)
// x riblets (none, s 300 um on 0.45-0.95), plus the two V2 product presets.
// Each design is trimmed to the thrust of the 2-blade baseline at 5000 RPM (hover) and compared, at the 45 deg
// below observer 1 m away (Amiet TE noise + Gutin tones, A-weighted), with
//   d_thin: the thin-TE 2-blade baseline, d_same: the 2-blade baseline with the same thickened TE (no teeth).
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
function sameTE(d) { // as app.js sameTE: 2-blade baseline with the design's thick TE on its serration span, no teeth
  const s = d.ser, t = s && F.te_mm[s.te];
  if (t == null) return null;
  const name = 'thick/' + s.set + '/' + String(+t);
  const specs = RR.map(r => (r >= s.r0 && r <= s.r1 ? [name, 1, 1, null, 1] : ['base', 1, 1, null, 1]));
  specs.B = 2; specs.dB = 0;
  return { specs, stations: rot => D.stations(lab, { ser: s }, rot).map(x => (x.serrH > 0 ? { ...x, serrH: 0, serrLam: 0, cf: 1 } : x)) };
}
const noiseOf = (sol, rot, st) => nmodel.rotorNoise(sol, rot, st, OBS, 'amiet');

const out = { run: new Date().toISOString().slice(0, 10), rpm0: RPM0, observer: '45below 1 m', te_model: 'amiet', models: {}, rows: [] };
const t0 = Date.now(), sameCache = {};
for (const [m, o] of Object.entries(MODELS)) {
  const rB = model.build('baseline', o), sB = B.solve(rB, 0, RPM0), nB = noiseOf(sB, rB, D.stations(lab, lab.variants.baseline.design, rB));
  out.models[m] = { T: sB.T, P: sB.P, dba: nB.dba };
  designs.forEach((x, i) => {
    const row = out.rows[i] || (out.rows[i] = { B: x.d.B, dB: x.d.dB, tub: x.tub, ser: x.ser, te: x.te, rib: x.rib, preset: x.preset || null, hash: D.encode(x.d) });
    try {
      const rot = model.build(specsOf(x.d), o), st = D.stations(lab, x.d, rot);
      const s0 = B.solve(rot, 0, RPM0), sT = B.trim(rot, 0, sB.T);
      if (!sT) throw new Error('no trim');
      const n = noiseOf(sT, rot, st);
      let dSame = n.dba - nB.dba;
      const te = sameTE(x.d);
      if (te) {
        const k = m + '|' + x.d.ser.set + '|' + x.d.ser.te + '|' + x.d.ser.r0;
        if (sameCache[k] == null) { const rT = model.build(te.specs, o), sTT = B.trim(rT, 0, sB.T); sameCache[k] = noiseOf(sTT, rT, te.stations(rT)).dba; }
        dSame = n.dba - sameCache[k];
      }
      row[m] = { rpm: +sT.rpm.toFixed(0), T5000: +(s0.T / sB.T * 100).toFixed(1), P: +((sT.P / sB.P - 1) * 100).toFixed(2),
                 dba: +n.dba.toFixed(2), d_thin: +(n.dba - nB.dba).toFixed(2), d_same: +dSame.toFixed(2) };
    } catch (e) { row[m] = { error: String(e.message || e) }; }
    if (i % 100 === 0) console.log(`${m} ${i}/${designs.length} ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  });
}
const ok = out.rows.filter(r => r.current && r.current.d_thin != null);
console.log(`rows ${out.rows.length}, solved ${ok.length}, errors ${out.rows.length - ok.length}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
writeFileSync(p('out/lab_sweep.json'), JSON.stringify(out, null, 1));
// compact table for the page: [B, dB, tub, ser, te, rib, preset, hash, cur rpm, cur T5000, cur P, cur d_thin, cur d_same, unc d_thin, unc d_same]
const cols = ['B', 'dB', 'tub', 'ser', 'te', 'rib', 'preset', 'hash', 'rpm', 'T5000', 'P', 'd_thin', 'd_same', 'u_thin', 'u_same'];
const rows = ok.map(r => [r.B, r.dB, r.tub, r.ser, r.te, r.rib, r.preset, r.hash, r.current.rpm, r.current.T5000, r.current.P,
  r.current.d_thin, r.current.d_same, r.uncorrected ? r.uncorrected.d_thin : null, r.uncorrected ? r.uncorrected.d_same : null]);
writeFileSync(p('../site/rotor-lab/data/sweep.json'), JSON.stringify({ run: out.run, rpm0: RPM0, observer: out.observer, base: out.models, cols, rows }));
