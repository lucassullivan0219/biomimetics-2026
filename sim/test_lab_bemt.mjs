// Checks the rotor-lab JavaScript models against the Python reference data that sim/export_lab_data.py stores in
// site/rotor-lab/data/lab.json:
//   1. js/design.js stationSpec gives the exported station spec of every preset and custom (fused) design;
//   2. js/bemt.js thrust and power vs Python BEMT ("ref"), presets and custom designs, three model settings;
//   3. js/noise.js dB(A) and 1/3-octave spectra vs sim/noise.py ("noise_ref"), Amiet and BPM, three observers.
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
const TOL = 0.01;
let worst = 0, n = 0;
let t0 = performance.now();
for (const [key, ref] of Object.entries(lab.ref)) {
  const [id, c, rpm] = key.split('|');
  const rot = model.build(D.stationSpec(lab, designOf(id), lab.rotor.r_over_R), CASES[c]);
  const s = B.solve(rot, 0, +rpm);
  const eT = Math.abs(s.T / ref.T - 1), eP = Math.abs(s.P / ref.P - 1);
  worst = Math.max(worst, eT, eP); n++;
  if (eT > TOL || eP > TOL) { fails++; console.log(`FAIL ${key}: T ${s.T.toFixed(4)} vs ${ref.T.toFixed(4)}, P ${s.P.toFixed(3)} vs ${ref.P.toFixed(3)}`); }
}
console.log(`BEMT: ${n} cases, worst error ${(worst * 100).toFixed(3)} %, ${((performance.now() - t0) / n).toFixed(1)} ms per solve`);

// 3. noise
const DBA_TOL = 0.2, BAND_TOL = 0.5;
let wD = 0, wB = 0, nN = 0;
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
  if (eD > DBA_TOL || eB > BAND_TOL) { fails++; if (fails < 30) console.log(`FAIL noise ${key}: ${z.dba.toFixed(2)} vs ${ref.dba.toFixed(2)} dB(A), worst band ${eB.toFixed(2)} dB`); }
}
console.log(`noise: ${nN} cases, worst ${wD.toFixed(3)} dB(A), worst band ${wB.toFixed(3)} dB, ${((performance.now() - t0) / nN).toFixed(0)} ms per case`);
console.log(fails ? `FAIL (${fails})` : 'OK');
process.exit(fails ? 1 : 0);
