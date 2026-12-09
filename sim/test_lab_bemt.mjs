// Checks the rotor-lab JavaScript models against the Python reference data that sim/export_lab_data.py stores in
// site/rotor-lab/data/lab.json:
//   1. js/design.js stationSpec gives the exported station spec of every preset and custom (fused) design;
//   2. js/bemt.js thrust and power vs Python BEMT ("ref"), presets and custom designs, three model settings;
//   3. js/noise.js dB(A) and 1/3-octave spectra vs sim/noise.py ("noise_ref"), Amiet and BPM, three observers;
//   4. design axes B (blades), dB (pitch offset), spinner: hash round trip, old hashes, BPF = B rpm / 60;
//   5. optional leading-edge turbulence noise vs sim/out/le_noise_study.json (2B baseline, V2 thin), off = unchanged.
// Designs with 3 or 4 blades, a pitch offset or STE1 with the 0.4 mm TE (products, custom b*) form a
// group that is reported separately; all cases use BEMT 0.2 %, noise 0.1 dB(A) (bands 0.5 dB).
// Run: node sim/test_lab_bemt.mjs
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const here = new URL('.', import.meta.url);
const js = f => require(new URL('../site/rotor-lab/js/' + f, here).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const B = js('bemt.js'), D = js('design.js'), N = js('noise.js');
const lab = JSON.parse(readFileSync(new URL('../site/rotor-lab/data/lab.json', here), 'utf8'));
const model = new B.Model(lab), nmodel = new N.Model(lab, B.Table);
const CASES = { 'current@3': { nCrit: 3, dcd: lab.defaults.dcd, snel: true },
                'uncorrected@3': { nCrit: 3, dcd: 0, snel: false },
                'current@9': { nCrit: 9, dcd: lab.defaults.dcd, snel: true } };
const designOf = id => (lab.variants[id] || lab.custom_ref[id]).design;
const specOf = id => (lab.variants[id] || lab.custom_ref[id]).stations;
let fails = 0;
const isNew = id => { const d = designOf(id); return (d.B || 2) !== 2 || (d.dB || 0) !== 0 || (d.ser && d.ser.set === 'STE1' && d.ser.te === '0.4mm'); };

// 1. station specs (factors to 1e-5: the exported thrust/torque shares are rounded to 7 digits)
let nS = 0;
for (const id of [...Object.keys(lab.variants), ...Object.keys(lab.custom_ref)]) {
  const js_ = D.stationSpec(lab, designOf(id), lab.rotor.r_over_R), py = specOf(id);
  js_.forEach((a, i) => {
    const b = py[i]; nS++;
    if (a[0] !== b[0] || a[3] !== b[3] || Math.abs(a[1] - b[1]) > 1e-5 || Math.abs(a[2] - b[2]) > 1e-5 || Math.abs(a[4] - b[4]) > 1e-5) {
      fails++; if (fails < 10) console.log(`FAIL spec ${id} station ${i}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
    }
  });
}
console.log(`station specs: ${nS} stations checked`);

// 2. BEMT
const TOL = 0.002, TOL_NEW = 0.002;
let worst = 0, n = 0, worstNew = 0, nNew = 0;
let t0 = performance.now();
for (const [key, ref] of Object.entries(lab.ref)) {
  const [id, c, rpm] = key.split('|');
  const rot = model.build(D.stationSpec(lab, designOf(id), lab.rotor.r_over_R), CASES[c]);
  const s = B.solve(rot, 0, +rpm);
  const eT = Math.abs(s.T / ref.T - 1), eP = Math.abs(s.P / ref.P - 1);
  worst = Math.max(worst, eT, eP); n++;
  const tol = isNew(id) ? TOL_NEW : TOL;
  if (isNew(id)) { worstNew = Math.max(worstNew, eT, eP); nNew++; if (rot.B !== (designOf(id).B || 2)) { fails++; console.log(`FAIL blades ${id}`); } }
  if (eT > tol || eP > tol) { fails++; console.log(`FAIL ${key}: T ${s.T.toFixed(4)} vs ${ref.T.toFixed(4)}, P ${s.P.toFixed(3)} vs ${ref.P.toFixed(3)}`); }
}
console.log(`BEMT: ${n} cases, worst error ${(worst * 100).toFixed(3)} %, ${((performance.now() - t0) / n).toFixed(1)} ms per solve`);
console.log(`BEMT B=3/4, pitch offset, STE1 0.4 mm: ${nNew} cases, worst error ${(worstNew * 100).toFixed(3)} % (limit ${TOL_NEW * 100} %)`);

// 3. noise
const DBA_TOL = 0.1, DBA_TOL_NEW = 0.1, BAND_TOL = 0.5;
let wD = 0, wB = 0, nN = 0, wDn = 0, nNn = 0;
t0 = performance.now();
const sols = {};
for (const [key, ref] of Object.entries(lab.noise_ref)) {
  const [id, m, obs, rpm] = key.split('|');
  const k = id + '|' + rpm;
  if (!sols[k]) {
    const rot = model.build(D.stationSpec(lab, designOf(id), lab.rotor.r_over_R), CASES['current@3']);
    sols[k] = { rot, s: B.solve(rot, 0, +rpm), st: D.stations(lab, designOf(id), rot) };
  }
  const { rot, s, st } = sols[k];
  const z = nmodel.rotorNoise(s, rot, st, N.observer(1, lab.noise.observers[obs]), m);
  const eD = Math.abs(z.dba - ref.dba);
  const eB = Math.max(...z.spl.map((v, i) => (ref.spl[i] > 0 ? Math.abs(v - ref.spl[i]) : 0))); // bands above 0 dB
  wD = Math.max(wD, eD); wB = Math.max(wB, eB); nN++;
  if (isNew(id)) { wDn = Math.max(wDn, eD); nNn++; }
  if (Math.abs(z.bpf - rot.B * +rpm / 60) > 1e-6 || Math.abs(z.tones[0].f - z.bpf) > 1e-6) { fails++; console.log(`FAIL bpf ${key}: ${z.bpf}`); }
  if (eD > (isNew(id) ? DBA_TOL_NEW : DBA_TOL) || eB > BAND_TOL) { fails++; if (fails < 30) console.log(`FAIL noise ${key}: ${z.dba.toFixed(2)} vs ${ref.dba.toFixed(2)} dB(A), worst band ${eB.toFixed(2)} dB`); }
}
console.log(`noise: ${nN} cases, worst ${wD.toFixed(3)} dB(A), worst band ${wB.toFixed(3)} dB, ${((performance.now() - t0) / nN).toFixed(0)} ms per case`);
console.log(`noise B=3/4, pitch offset, STE1 0.4 mm: ${nNn} cases, worst ${wDn.toFixed(3)} dB(A) (limit ${DBA_TOL_NEW})`);

// 4. design axes
const chk = (ok, msg) => { if (!ok) { fails++; console.log('FAIL ' + msg); } };
const old = 't:A2L7.5:0.15:0.35|s:L18:0.4mm:0.35:0.95|r:300:0.45:0.95';
const dOld = D.decode(lab, old);
chk(dOld && dOld.B === 2 && dOld.dB === 0 && dOld.spinner === 'flat' && D.encode(dOld) === old, 'old hash decodes to B 2, dB 0, flat and re-encodes unchanged');
for (const pid of lab.features.products) {
  const d = designOf(pid), h = D.encode(d), back = D.decode(lab, h);
  chk(h.startsWith('b:3|db:2|sp:kingfisher|'), `product hash ${pid}: ${h}`);
  chk(back.B === d.B && back.dB === d.dB && back.spinner === d.spinner && D.encode(back) === h, `hash round trip ${pid}`);
  const rot = model.build(pid, CASES['current@3']), r0 = model.build('baseline', CASES['current@3']);
  chk(rot.B === 3 && Math.abs(rot.beta[10] - r0.beta[10] - 2) < 1e-12, `${pid} builds with B 3 and +2 deg`);
  const rotS = model.build(D.stationSpec(lab, back, lab.rotor.r_over_R), { ...CASES['current@3'], dBeta: 1 });
  chk(rotS.B === 3 && Math.abs(rotS.beta[10] - r0.beta[10] - 3) < 1e-12, `${pid} custom spec: B 3, user dBeta adds to design dB`);
}
chk(D.decode(lab, 'b:4|db:9|' + old).dB === 4 && D.decode(lab, 'b:5|' + old).B === 2, 'B and dB clamp to the allowed values');
const a = nmodel.audio(B.solve(model.build('product_v2', CASES['current@3']), 0, 4000), model.build('product_v2', CASES['current@3']),
  D.stations(lab, designOf('product_v2'), model.build('product_v2', CASES['current@3'])), N.observer(1, 45), 'amiet');
chk(a.freq.length === 24 && a.broadband.length === 24 && a.tones.length === 10 && Math.abs(a.bpf - 200) < 1e-9 &&
    a.broadband.every(Number.isFinite) && a.spl.every(Number.isFinite), 'audio export (24 bands, 10 tones, BPF 3 x 4000 / 60)');
console.log('design axes: hash, presets, clamps, audio export checked');
// 5. leading-edge turbulence noise (sensitivity option): JS vs sim/le_noise_study.py at the same RPM
{
  const le = JSON.parse(readFileSync(new URL('out/le_noise_study.json', here), 'utf8'));
  const aw = N.AW, dba = a => 10 * Math.log10(a.reduce((s, v, i) => s + Math.pow(10, (v + aw[i]) / 10), 0));
  let wLe = 0, wBand = 0;
  for (const [vid, pid] of [['2B_base', 'baseline'], ['3B_p2_v2', 'product_v2_thin']]) {
    const row = le.rows[vid], rot = model.build(pid, CASES['current@3']), st = D.stations(lab, designOf(pid), rot);
    const s = B.solve(rot, 0, row.rpm), obs = N.observer(1, le.observer_deg_below);
    const off = nmodel.rotorNoise(s, rot, st, obs, 'amiet'), off0 = nmodel.rotorNoise(s, rot, st, obs, 'amiet', { u: 0, lam: 0.005 });
    chk(off.dba === off0.dba && off.le === null, `${vid}: u' 0 leaves the noise unchanged`);
    for (const lm of le.lambda_mm) {
      const z1 = nmodel.rotorNoise(s, rot, st, obs, 'amiet', { u: le.rows[vid].u0, lam: lm / 1000 });
      const z2 = nmodel.rotorNoise(s, rot, st, obs, 'amiet', { u: 2 * le.rows[vid].u0, lam: lm / 1000 });
      const py = row.le_spl_u0[String(lm)];
      const e = Math.abs(z1.leDba - dba(py)); wLe = Math.max(wLe, e);
      wBand = Math.max(wBand, ...z1.le.map((v, i) => (py[i] > 0 ? Math.abs(v - py[i]) : 0)));
      chk(Math.abs(z2.leDba - z1.leDba - 20 * Math.log10(2)) < 1e-6, `${vid} L${lm}: LE level scales with u'^2`);
      if (e > 0.3) chk(false, `LE noise ${vid} L${lm} mm: JS ${z1.leDba.toFixed(2)} vs python ${dba(py).toFixed(2)} dB(A)`);
    }
  }
  console.log(`LE turbulence noise: worst ${wLe.toFixed(3)} dB(A) (limit 0.3), worst band ${wBand.toFixed(2)} dB, off = unchanged`);
}
console.log(fails ? `FAIL (${fails})` : 'OK');
process.exit(fails ? 1 : 0);
