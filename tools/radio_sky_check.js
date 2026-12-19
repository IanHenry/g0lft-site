// Checks the sky positions and hydrogen sums behind apps/radio-sky.
//
//   node tools/radio_sky_check.js
const fs = require('fs'), path = require('path'), at = f => fs.readFileSync(path.join(__dirname, '..', 'apps', f), 'utf8');
const sky = () => new Function([at('satellites/js/core.js'), at('radio-sky/js/hydrogen.js'), at('radio-sky/js/sky.js')].join('\n')
  + ';return {observer,body,look,lonlat,unit,mul,trans,GAL,precession,fixedAt,planetRaDec,events,earthVelocity,towards,hydrogenMHz,modelLine,beamLine,beamColumn,beamWidth,column,SPEEDS,skyToHorizon,azel,fromAzel,HI_MHZ}')();
module.exports = { sky };
if (require.main === module) {
  const S = sky(), R = Math.PI / 180, gw = S.observer(51.4779, -0.0015, 46);
  let bad = 0;
  const ok = (n, c, d = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, d); };
  const apart = (a, b) => Math.hypot(a[1] - b[1], (((a[0] - b[0] + 540) % 360) - 180) * Math.cos(b[1] * R));

  // Jupiter from Greenwich Observatory, JPL Horizons, 19 Dec 2026: J2000 RA and Dec, then azimuth and elevation without air
  const JUP = [['2026-12-18T12:00Z', 149.12634, 13.47133, 299.945038, -5.763568], ['2026-12-18T21:00Z', 149.12075, 13.47520, 68.507723, 0.192771], ['2027-03-05T06:30Z', 141.64979, 16.18201, 301.963382, -3.832598],
    ['2027-06-21T18:00Z', 145.78914, 14.67732, 228.411486, 44.347777], ['2027-09-14T02:15Z', 162.16601, 8.57166, 46.741683, -19.150674], ['2028-01-30T15:45Z', 177.41597, 2.64466, 9.703308, -35.621515]];
  const hor = JUP.map(([d, ra, dec, az, el]) => { const a = S.fixedAt(ra, dec, gw, Date.parse(d)); return apart([a.az, a.el], [az, el]); });
  ok('a fixed place in the sky, as azimuth and elevation', Math.max(...hor) < 0.03, `worst ${Math.max(...hor).toFixed(3)} degrees of ${hor.length}`);
  const jup = JUP.map(([d, ra, dec]) => apart(S.planetRaDec('jupiter', Date.parse(d)), [ra, dec]));
  ok('Jupiter against JPL Horizons', Math.max(...jup) < 0.15, `worst ${Math.max(...jup).toFixed(3)} degrees`);

  // The Earth's velocity round the Sun, km/s, J2000 equator, JPL Horizons
  const EARTH = [['2026-12-18T12:00Z', -30.20417765, 1.69914033, 0.73599439], ['2027-03-05T06:30Z', -8.66805299, -26.39215001, -11.44154147], ['2027-06-21T18:00Z', 29.29343808, -0.21687717, -0.09531735], ['2027-09-14T02:15Z', 4.33484907, 26.85886146, 11.64158609]];
  const ev = EARTH.map(([d, ...v]) => Math.hypot(...S.earthVelocity(Date.parse(d)).map((x, i) => x - v[i])));
  ok("the Earth's velocity against JPL Horizons", Math.max(...ev) < 0.05, `worst ${Math.max(...ev).toFixed(3)} km/s`);

  // Galactic coordinates: the centre, the north pole, Cygnus A (catalogue l 76.19, b 5.76) and Cassiopeia A (111.73, -2.13)
  const gal = (ra, dec) => S.lonlat(S.mul(S.GAL, S.unit(ra, dec)));
  ok('galactic coordinates', apart(gal(266.4051, -28.93617), [0, 0]) < 0.01 && gal(192.8595, 27.12825)[1] > 89.99 && apart(gal(299.8682, 40.7339), [76.19, 5.76]) < 0.02 && apart(gal(350.85, 58.815), [111.73, -2.13]) < 0.02);

  // Circumpolar from Greenwich or not
  const now = Date.now(), el = (ra, dec) => t => S.fixedAt(ra, dec, gw, t).el, cas = S.events(el(350.85, 58.815), now), crab = S.events(el(83.6331, 22.0145), now), sgr = S.events(el(266.4168, -29.0078), now);
  ok('Cassiopeia A never sets, the Crab does, the galactic centre barely rises', cas.always && !crab.always && crab.rise && crab.set && sgr.top.el > 8 && sgr.top.el < 11, `highest ${cas.top.el.toFixed(1)}, ${crab.top.el.toFixed(1)}, ${sgr.top.el.toFixed(1)} degrees`);
  ok('highest point is 90 - latitude + declination', Math.abs(crab.top.el - (90 - 51.4779 + 22.03)) < 0.1);

  // Hydrogen: the map is the right way round (the Large Magellanic Cloud is at 280, -33 and nothing like it is at 80, -33)
  ok('the hydrogen map is the right way round', S.column(279.5, -33.5) > 2 * S.column(80.5, -33.5) && S.column(90, 0) > 20 * S.column(90, 75), `${S.column(279.5, -33.5).toExponential(1)} against ${S.column(80.5, -33.5).toExponential(1)}`);
  // Signs: gas ahead in the direction we are rushing towards must arrive high
  const t = Date.parse('2026-12-18T12:00Z'), v = S.earthVelocity(t), n = Math.hypot(...v), ahead = v.map(x => x / n), m = S.towards(ahead, gw, t);
  ok('moving towards it raises the frequency', m > 10 && S.hydrogenMHz(0, m) > S.HI_MHZ && S.hydrogenMHz(50, 0) < S.HI_MHZ, `${m.toFixed(1)} km/s`);
  const far = []; for (let d = 0; d < 365; d += 5) far.push(S.towards(S.unit(270, 30), gw, t + d * 864e5));
  ok('the total over a year stays within the known limits', Math.max(...far) < 52 && Math.min(...far) > -14, `${Math.min(...far).toFixed(1)} to ${Math.max(...far).toFixed(1)} km/s`);
  process.exitCode = bad ? 1 : 0;
}
