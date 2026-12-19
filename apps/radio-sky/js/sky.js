// Sky positions and hydrogen for apps/radio-sky. Needs apps/satellites/js/core.js first, for gmst, observer, look, body,
// RAD and TAU. Checked against JPL Horizons by tools/radio_sky_check.js.
const DAY_MS = 864e5, C_LIGHT = 299792.458, HI_MHZ = 1420.405752, KPC_CM = 3.0857e21;
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const mul = (M, v) => M.map(r => dot3(r, v));                       // matrix times vector
const trans = M => M[0].map((_, i) => M.map(r => r[i]));
const mat = (A, B) => { const T = trans(B); return A.map(r => T.map(c => dot3(r, c))); };
const unit = (lon, lat) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)];
const lonlat = v => [(Math.atan2(v[1], v[0]) / RAD + 360) % 360, Math.asin(Math.max(-1, Math.min(1, v[2] / Math.hypot(...v)))) / RAD];
const centuries = ms => (ms / DAY_MS + 2440587.5 - 2451545) / 36525;

// J2000 equator to galactic, by definition
const GAL = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.4448296300, 0.7469822445], [-0.8676661490, -0.1980763734, 0.4559837762]];

// J2000 equator to the equator of date (IAU 1976 precession)
function precession(ms) {
  const T = centuries(ms), s = RAD / 3600, z1 = (2306.2181 * T + 0.30188 * T * T) * s, z2 = (2306.2181 * T + 1.09468 * T * T) * s, th = (2004.3109 * T - 0.42665 * T * T) * s;
  const ca = Math.cos(z1), sa = Math.sin(z1), cz = Math.cos(z2), sz = Math.sin(z2), ct = Math.cos(th), st = Math.sin(th);
  return [[ca * cz * ct - sa * sz, -sa * cz * ct - ca * sz, -cz * st], [ca * sz * ct + sa * cz, -sa * sz * ct + ca * cz, -sz * st], [ca * st, -sa * st, ct]];
}

// Equator of date to the observer's horizon: rows are east, north, up
function horizon(ob, ms) {
  const t = gmst(ms) + ob.l, sp = Math.sin(ob.p), cp = Math.cos(ob.p), s = Math.sin(t), c = Math.cos(t);
  return [[-s, c, 0], [-sp * c, -sp * s, cp], [cp * c, cp * s, sp]];
}
const skyToHorizon = (ob, ms) => mat(horizon(ob, ms), precession(ms));            // J2000 to east, north, up
const azel = v => ({ az: (Math.atan2(v[0], v[1]) / RAD + 360) % 360, el: Math.asin(Math.max(-1, Math.min(1, v[2] / Math.hypot(...v)))) / RAD });
const fromAzel = (az, el) => [Math.cos(el * RAD) * Math.sin(az * RAD), Math.cos(el * RAD) * Math.cos(az * RAD), Math.sin(el * RAD)];
const fixedAt = (ra, dec, ob, ms) => azel(mul(skyToHorizon(ob, ms), unit(ra, dec)));

// Planets: mean elements for 1800 to 2050 (Standish, JPL), J2000 ecliptic. a, e, I, L, long. of perihelion, node, and rates a century
const PLANET = {
  earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  jupiter: [[5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]]
};
const EPS = 23.43928 * RAD;
function heliocentric(name, ms) {                                    // AU, J2000 equator
  const T = centuries(ms), [a, e, I, L, w, O] = PLANET[name][0].map((x, i) => x + PLANET[name][1][i] * T);
  const M = (((L - w) % 360) + 540) % 360 - 180;
  let E = M * RAD + e * Math.sin(M * RAD);
  for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M * RAD) / (1 - e * Math.cos(E));
  const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E), p = (w - O) * RAD, o = O * RAD, i = I * RAD;
  const cp = Math.cos(p), sp = Math.sin(p), co = Math.cos(o), so = Math.sin(o), ci = Math.cos(i), si = Math.sin(i);
  const X = (cp * co - sp * so * ci) * x + (-sp * co - cp * so * ci) * y, Y = (cp * so + sp * co * ci) * x + (-sp * so + cp * co * ci) * y, Z = sp * si * x + cp * si * y;
  return [X, Y * Math.cos(EPS) - Z * Math.sin(EPS), Y * Math.sin(EPS) + Z * Math.cos(EPS)];
}
function planetRaDec(name, ms) {
  const e = heliocentric('earth', ms);
  let p = heliocentric(name, ms).map((x, i) => x - e[i]);
  p = heliocentric(name, ms - Math.hypot(...p) * 499.005 * 1000).map((x, i) => x - e[i]);     // where it was when the signal left
  return lonlat(p);
}

// When something rises, sets and is highest in the next day. at: ms -> elevation in degrees
function events(at, t0, edge = 0) {
  const step = 6e5, out = { up: at(t0) > edge, rise: null, set: null };
  let a = at(t0), top = { t: t0, el: a }, low = a;
  for (let t = t0; t < t0 + DAY_MS; t += step) {
    const b = at(t + step);
    if (b > top.el) top = { t: t + step, el: b };
    low = Math.min(low, b);
    const k = a <= edge && b > edge ? 'rise' : a > edge && b <= edge ? 'set' : '';
    if (k && !out[k]) { let lo = t, hi = t + step; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; (at(m) > edge) === (a > edge) ? lo = m : hi = m; } out[k] = hi; }
    a = b;
  }
  for (let i = 0, lo = top.t - step, hi = top.t + step; i < 24; i++) { const p = lo + (hi - lo) / 3, q = hi - (hi - lo) / 3; at(p) < at(q) ? lo = p : hi = q; top = { t: (lo + hi) / 2, el: at((lo + hi) / 2) }; }
  if (top.t < t0) top = { t: t0, el: at(t0) };
  return { ...out, top, always: low > edge, never: top.el <= edge };
}

// ---- Hydrogen ------------------------------------------------------------------------------------------------------

// How fast the observer moves towards a J2000 direction, km/s: the Earth round the Sun and its spin, then the Sun's own
// 20 km/s towards RA 18h, Dec +30 (1900), which together define the standard of rest that galactic speeds are quoted in.
const SUNS_WAY = (() => { const p = precession(Date.UTC(1900, 0, 1, 12)); return mul(trans(p), unit(270, 30)).map(x => 20 * x); })();
function earthVelocity(ms) {                                         // km/s, J2000 equator, round the Sun
  const a = heliocentric('earth', ms - 36e5), b = heliocentric('earth', ms + 36e5);
  return a.map((x, i) => (b[i] - x) * 149597870.7 / 7200);
}
function towards(dir, ob, ms) {
  const spin = mul(trans(skyToHorizon(ob, ms)), [0.4651 * Math.cos(ob.p), 0, 0]), e = earthVelocity(ms);
  return dot3(e.map((x, i) => x + spin[i] + SUNS_WAY[i]), dir);
}
// Received frequency, MHz, of hydrogen moving at v km/s (away is positive) in that standard of rest
const hydrogenMHz = (v, mine) => HI_MHZ * (1 - (v - mine) / C_LIGHT);

// A plain model of the galaxy: flat rotation at 220 km/s, the Sun 8.5 kpc out, gas thinning outwards and flaring as in
// Kalberla and Dedes 2008. It gives the shape of the line; the strength comes from the measured map.
const V_STEP = 4, V_MAX = 260, SPEEDS = Array.from({ length: 2 * V_MAX / V_STEP + 1 }, (_, i) => -V_MAX + i * V_STEP);
function modelLine(l, b) {                                           // brightness in kelvin at each of SPEEDS
  const R0 = 8.5, V0 = 220, SPIN_K = 140, sig = 9, N = new Float64Array(SPEEDS.length);
  const cb = Math.cos(b * RAD), sb = Math.sin(b * RAD), cl = Math.cos(l * RAD), sl = Math.sin(l * RAD);
  for (let d = 0.05, dd = 0.1; d < 30; d += dd) {
    const R = Math.sqrt(R0 * R0 + (d * cb) ** 2 - 2 * R0 * d * cb * cl), z = Math.abs(d * sb);
    if (R > 30) break;
    const h = 0.15 * Math.exp((Math.max(R, 3) - R0) / 9.8) / 1.177, n = (R < 3.5 ? 0.15 : R < 7 ? 0.9 : 0.9 * Math.exp(-(R - R0) / 3.15)) * Math.exp(-z * z / (2 * h * h));
    if (n < 1e-5) continue;
    const v = (V0 * Math.min(1, R / 2) * R0 / Math.max(R, 0.1) - V0) * sl * cb, col = n * dd * KPC_CM;
    const lo = Math.max(0, Math.floor((v - 4 * sig + V_MAX) / V_STEP)), hi = Math.min(SPEEDS.length - 1, Math.ceil((v + 4 * sig + V_MAX) / V_STEP));
    for (let i = lo; i <= hi; i++) N[i] += col * Math.exp(-((SPEEDS[i] - v) ** 2) / (2 * sig * sig)) / (sig * 2.5066);
  }
  return Array.from(N, x => SPIN_K * (1 - Math.exp(-x / (1.823e18 * SPIN_K))));
}

// The measured map: HYDROGEN.grid is base64, one byte for each 3 degree square, as log10 of atoms per square cm
const HMAP = typeof HYDROGEN === 'undefined' ? null : (() => {
  const raw = atob(HYDROGEN.grid), out = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = 10 ** (HYDROGEN.low + raw.charCodeAt(i) * HYDROGEN.step);
  return out;
})();
function column(l, b) {                                              // atoms per square cm, smoothed between squares
  const W = HYDROGEN.width, H = HYDROGEN.height, x = l / 3 - 0.5, y = Math.max(0, Math.min(H - 1.001, (b + 90) / 3 - 0.5));
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, at = (i, j) => HMAP[j * W + ((i % W) + W) % W];
  return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
}

// Directions over a dish's beam with weights, about a galactic direction. width: full width at half power, degrees
function beamPoints(g, width) {
  const ref = Math.abs(g[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  let u = cross(ref, g); const n = Math.hypot(...u); u = u.map(x => x / n);
  const w = cross(g, u), out = [[g, 1]];
  for (const [f, k] of [[0.35, 6], [0.75, 10]]) for (let i = 0; i < k; i++) {
    const r = f * width * RAD, a = TAU * i / k, p = g.map((x, j) => x * Math.cos(r) + Math.sin(r) * (Math.cos(a) * u[j] + Math.sin(a) * w[j]));
    out.push([p, (f === 0.35 ? 1.25 : 1.6) * Math.exp(-2.7726 * f * f)]);
  }
  const sum = out.reduce((s, x) => s + x[1], 0);
  return out.map(([p, k]) => [p, k / sum]);
}
const beamColumn = (g, width) => beamPoints(g, width).reduce((s, [p, k]) => s + k * column(...lonlat(p)), 0);
// What a dish would receive: kelvin at each of SPEEDS, the model's shape with the map's strength at each point of the beam
function beamLine(g, width) {
  const out = new Float64Array(SPEEDS.length);
  for (const [p, k] of beamPoints(g, width)) {
    const [l, b] = lonlat(p), T = modelLine(l, b), sum = T.reduce((s, x) => s + x, 0) * V_STEP * 1.823e18, f = sum ? column(l, b) / sum : 0;
    for (let i = 0; i < out.length; i++) out[i] += k * f * T[i];
  }
  return Array.from(out);
}
const beamWidth = metres => 70 * 0.2110611 / metres;                 // degrees, for an ordinary dish
