// Checks the orbit calculation behind apps/satellites against the published SGP4 test cases
// (Vallado et al., "Revisiting Spacetrack Report #3", 2006) and, if there is data, against itself.
//
//   node tools/satellite_check.js
const fs = require('fs'), path = require('path'), APP = path.join(__dirname, '..', 'apps', 'satellites');
const core = () => new Function(fs.readFileSync(path.join(APP, 'js', 'core.js'), 'utf8') + ';return {sgp4init,sgp4,stationary,look,observer,subpoint,passes,parseLocation,locator4}')();
module.exports = { core };
if (require.main === module) {
  const C = core(), day = (y, d) => new Date(Date.UTC(y, 0, 1) + (d - 1) * 864e5).toISOString();
  let bad = 0;
  const ok = (n, c, d = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, d); };
  const CASES = [
    [{ EPOCH: day(2000, 179.78495062), BSTAR: 0.28098e-4, INCLINATION: 34.2682, RA_OF_ASC_NODE: 348.7242, ECCENTRICITY: 0.1859667, ARG_OF_PERICENTER: 331.7664, MEAN_ANOMALY: 19.3264, MEAN_MOTION: 10.82419157 },
      [[0, 7022.46529266, -1400.08296755, 0.03995155], [360, -7154.03120202, -3783.17682504, -3536.19412294]]],
    [{ EPOCH: day(2006, 176.82412014), BSTAR: 0.12808e-3, INCLINATION: 58.0579, RA_OF_ASC_NODE: 54.0425, ECCENTRICITY: 0.0030035, ARG_OF_PERICENTER: 139.1568, MEAN_ANOMALY: 221.1854, MEAN_MOTION: 15.56387291 },
      [[0, 3988.31022699, 5498.96657235, 0.90055879], [120, -3935.69800083, 409.10980837, 5471.33577327]]]];
  for (const [gp, rows] of CASES) { const k = C.sgp4init(gp); for (const [t, ...p] of rows) { const d = Math.hypot(...C.sgp4(k, t).r.map((x, i) => x - p[i])); ok(`published case, ${t} minutes`, d < 1e-4, `${(d * 1000).toFixed(3)} m out`); } }
  const L = C.parseLocation;
  ok('locations', Math.abs(L('io91wm').lat - 51.5208) < .001 && L('51.5N 0.12W').lon === -0.12 && L('51.5, -0.12').lon === -0.12 && L('IO91').coarse && !L('nonsense') && !L('95, 0'));
  const { gp } = JSON.parse(fs.readFileSync(path.join(APP, 'data', 'orbits.json'), 'utf8')), ob = C.observer(51.5074, -0.1278, 20), now = Date.now();
  let n = 0, odd = 0, none = [];
  for (const g of gp) {
    const k = C.sgp4init(g); if (!k) { if (!C.stationary(g)) none.push(g.OBJECT_NAME); continue; }
    const e = t => C.look(k, ob, t).el, a = C.look(k, ob, now - 500), b = C.look(k, ob, now + 500);
    if (a && Math.abs(b.range - a.range - C.look(k, ob, now).rr) > 1e-3) odd++;
    for (const p of C.passes(k, ob, now, now + 864e5, 0)) { n++; if (Math.abs(e(p.aos)) > .05 || Math.abs(e(p.los)) > .05 || p.max < e(p.tca - 5000) || p.max < e(p.tca + 5000)) odd++; }
  }
  ok('passes start and end on the horizon, peak at their maximum; range rate is the slope of range', odd === 0 && n > 100, `${n} passes`);
  ok('few satellites left out', none.length <= 3, none.join(', '));
  const q = gp.find(g => g.NORAD_CAT_ID === 43700);
  if (q) { const a = C.look(C.stationary(q), ob, now); ok('QO-100 from London', Math.abs(a.az - 148.2) < 1.5 && Math.abs(a.el - 26) < 1.5, `azimuth ${a.az.toFixed(1)}, elevation ${a.el.toFixed(1)}`); }
  process.exitCode = bad ? 1 : 0;
}
