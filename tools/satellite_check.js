// Checks the orbit calculation behind apps/satellites against the published SGP4 test cases
// (Vallado et al., "Revisiting Spacetrack Report #3", 2006) and, if there is data, against itself.
//
//   node tools/satellite_check.js
const fs = require('fs'), path = require('path'), APP = path.join(__dirname, '..', 'apps', 'satellites');
const core = () => new Function(fs.readFileSync(path.join(APP, 'js', 'core.js'), 'utf8') + ';return {sgp4init,sgp4,stationary,look,observer,subpoint,passes,parseLocation,locator4,body,nextCrossing}')();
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
  // Sun and Moon from Greenwich Observatory, from JPL Horizons (airless azimuth and elevation), fetched 18 Dec 2026
  const SKY = {
    sun: [['2026-12-18T12:00Z', 180.810178, 15.122901], ['2026-12-18T21:00Z', 292.686078, -46.102637], ['2027-03-05T06:30Z', 97.409986, -1.932407], ['2027-06-21T18:00Z', 284.775797, 18.403401], ['2027-09-14T02:15Z', 39.965149, -27.525860], ['2028-01-30T15:45Z', 229.994422, 6.899566]],
    moon: [['2026-12-18T12:00Z', 75.504262, -1.947297], ['2026-12-18T21:00Z', 220.111424, 41.966271], ['2027-03-05T06:30Z', 131.526053, 5.473297], ['2027-06-21T18:00Z', 77.842934, -37.354310], ['2027-09-14T02:15Z', 235.690507, 11.876244], ['2028-01-30T15:45Z', 196.805555, 37.935920]]
  };
  const gw = C.observer(51.4779, -0.0015, 46), q = Math.PI / 180;
  for (const [who, rows] of Object.entries(SKY)) {
    const off = Math.max(...rows.map(([d, az, el]) => { const a = C.look(C.body(who, Date.parse(d)), gw, Date.parse(d)); return Math.hypot(a.el - el, (a.az - az) * Math.cos(el * q)); }));
    ok(`${who} against JPL Horizons`, off < 0.05, `worst ${off.toFixed(3)} degrees of ${rows.length}`);
  }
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
  const qo = gp.find(g => g.NORAD_CAT_ID === 43700);
  if (qo) { const a = C.look(C.stationary(qo), ob, now); ok('QO-100 from London', Math.abs(a.az - 148.2) < 1.5 && Math.abs(a.el - 26) < 1.5, `azimuth ${a.az.toFixed(1)}, elevation ${a.el.toFixed(1)}`); }
  process.exitCode = bad ? 1 : 0;
}
