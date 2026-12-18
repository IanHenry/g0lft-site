// SGP4 for near-earth orbits (period under 225 minutes), WGS-72 constants, after Vallado et al. 2006.
// Takes a CelesTrak GP record in JSON. Deep-space orbits need SDP4, which is not here: init returns null.
const TAU = 2 * Math.PI, RAD = Math.PI / 180;
const RE72 = 6378.135, XKE = 60 / Math.sqrt(RE72 ** 3 / 398600.8), J2 = 0.001082616, J3 = -0.00000253881, J4 = -0.00000165597;
const J3OJ2 = J3 / J2, VKPS = RE72 * XKE / 60, C_KMS = 299792.458;

function sgp4init(gp) {
  const e = +gp.ECCENTRICITY, inc = gp.INCLINATION * RAD, node = gp.RA_OF_ASC_NODE * RAD, argp = gp.ARG_OF_PERICENTER * RAD;
  const mo = gp.MEAN_ANOMALY * RAD, bstar = +gp.BSTAR, nk = gp.MEAN_MOTION * TAU / 1440;
  const epoch = Date.parse(gp.EPOCH.replace(/(\.\d{3})\d*/, '$1') + (/Z$/.test(gp.EPOCH) ? '' : 'Z'));
  if (!(nk > 0) || TAU / nk >= 225 || !isFinite(epoch)) return null;
  const e2 = e * e, om = 1 - e2, rte = Math.sqrt(om), c = Math.cos(inc), s = Math.sin(inc), c2 = c * c, c4 = c2 * c2;
  const ak = (XKE / nk) ** (2 / 3), dd = 0.75 * J2 * (3 * c2 - 1) / (rte * om);
  let del = dd / (ak * ak);
  const adel = ak * (1 - del * del - del * (1 / 3 + 134 * del * del / 81));
  del = dd / (adel * adel);
  const no = nk / (1 + del), ao = (XKE / no) ** (2 / 3), po = ao * om, con42 = 1 - 5 * c2, con41 = -con42 - 2 * c2, rp = ao * (1 - e);
  const simple = rp < 220 / RE72 + 1, perige = (rp - 1) * RE72;
  let sf = 78 / RE72 + 1, qz = (42 / RE72) ** 4;
  if (perige < 156) { sf = perige < 98 ? 20 : perige - 78; qz = ((120 - sf) / RE72) ** 4; sf = sf / RE72 + 1; }
  const pinv = 1 / (po * po), tsi = 1 / (ao - sf), eta = ao * e * tsi, et2 = eta * eta, ee = e * eta, psi = Math.abs(1 - et2);
  const coef = qz * tsi ** 4, coef1 = coef / psi ** 3.5;
  const cc2 = coef1 * no * (ao * (1 + 1.5 * et2 + ee * (4 + et2)) + 0.375 * J2 * tsi / psi * con41 * (8 + 3 * et2 * (8 + et2)));
  const cc1 = bstar * cc2, cc3 = e > 1e-4 ? -2 * coef * tsi * J3OJ2 * no * s / e : 0, x1 = 1 - c2;
  const cc4 = 2 * no * coef1 * ao * om * (eta * (2 + 0.5 * et2) + e * (0.5 + 2 * et2) - J2 * tsi / (ao * psi) *
    (-3 * con41 * (1 - 2 * ee + et2 * (1.5 - 0.5 * ee)) + 0.75 * x1 * (2 * et2 - ee * (1 + et2)) * Math.cos(2 * argp)));
  const cc5 = 2 * coef1 * ao * om * (1 + 2.75 * (et2 + ee) + ee * et2);
  const t1 = 1.5 * J2 * pinv * no, t2 = 0.5 * t1 * J2 * pinv, t3 = -0.46875 * J4 * pinv * pinv * no;
  const mdot = no + 0.5 * t1 * rte * con41 + 0.0625 * t2 * rte * (13 - 78 * c2 + 137 * c4);
  const argpdot = -0.5 * t1 * con42 + 0.0625 * t2 * (7 - 114 * c2 + 395 * c4) + t3 * (3 - 36 * c2 + 49 * c4);
  const xh = -t1 * c, nodedot = xh + (0.5 * t2 * (4 - 19 * c2) + 2 * t3 * (3 - 7 * c2)) * c;
  const k = {
    e, inc, node, argp, mo, bstar, epoch, no, c, s, con41, x1, x7: 7 * c2 - 1, simple, eta, cc1, cc4, cc5, mdot, argpdot, nodedot,
    omgcof: bstar * cc3 * Math.cos(argp), xmcof: e > 1e-4 ? -(2 / 3) * coef * bstar / ee : 0, nodecf: 3.5 * om * xh * cc1, t2cof: 1.5 * cc1,
    xlcof: -0.25 * J3OJ2 * s * (3 + 5 * c) / (Math.abs(1 + c) > 1.5e-12 ? 1 + c : 1.5e-12), aycof: -0.5 * J3OJ2 * s,
    delmo: (1 + eta * Math.cos(mo)) ** 3, sinmao: Math.sin(mo), d2: 0, d3: 0, d4: 0, t3cof: 0, t4cof: 0, t5cof: 0
  };
  if (!simple) {
    const q = cc1 * cc1;
    k.d2 = 4 * ao * tsi * q;
    const t = k.d2 * tsi * cc1 / 3;
    k.d3 = (17 * ao + sf) * t;
    k.d4 = 0.5 * t * ao * tsi * (221 * ao + 31 * sf) * cc1;
    k.t3cof = k.d2 + 2 * q;
    k.t4cof = 0.25 * (3 * k.d3 + cc1 * (12 * k.d2 + 10 * q));
    k.t5cof = 0.2 * (3 * k.d4 + 12 * cc1 * k.d3 + 6 * k.d2 * k.d2 + 15 * q * (2 * k.d2 + q));
  }
  return k;
}

// t: minutes from epoch. Position (km) and velocity (km/s) in TEME, or null where the orbit has decayed.
function sgp4(k, t) {
  const xmdf = k.mo + k.mdot * t, argpdf = k.argp + k.argpdot * t, tt = t * t;
  let argpm = argpdf, mm = xmdf, ta = 1 - k.cc1 * t, te = k.bstar * k.cc4 * t, tl = k.t2cof * tt;
  const nodem = k.node + k.nodedot * t + k.nodecf * tt;
  if (!k.simple) {
    const d = k.omgcof * t + k.xmcof * ((1 + k.eta * Math.cos(xmdf)) ** 3 - k.delmo);
    mm = xmdf + d; argpm = argpdf - d;
    ta -= k.d2 * tt + k.d3 * tt * t + k.d4 * tt * tt;
    te += k.bstar * k.cc5 * (Math.sin(mm) - k.sinmao);
    tl += k.t3cof * tt * t + tt * tt * (k.t4cof + t * k.t5cof);
  }
  const am = (XKE / k.no) ** (2 / 3) * ta * ta, nm = XKE / am ** 1.5;
  let em = k.e - te;
  if (em >= 1 || em < -0.001 || !(am > 0.95)) return null;
  if (em < 1e-6) em = 1e-6;
  mm += k.no * tl;
  const ax = em * Math.cos(argpm), tp = 1 / (am * (1 - em * em)), ay = em * Math.sin(argpm) + tp * k.aycof;
  const u = (mm + argpm + tp * k.xlcof * ax) % TAU;
  let E = u, sE = 0, cE = 0;
  for (let i = 0; i < 10; i++) {
    sE = Math.sin(E); cE = Math.cos(E);
    let d = (u - ay * cE + ax * sE - E) / (1 - cE * ax - sE * ay);
    if (Math.abs(d) > 0.95) d = Math.sign(d) * 0.95;
    E += d;
    if (Math.abs(d) < 1e-12) break;
  }
  sE = Math.sin(E); cE = Math.cos(E);
  const ec = ax * cE + ay * sE, es = ax * sE - ay * cE, el2 = ax * ax + ay * ay, pl = am * (1 - el2);
  if (pl < 0) return null;
  const rl = am * (1 - ec), rd = Math.sqrt(am) * es / rl, rv = Math.sqrt(pl) / rl, be = Math.sqrt(1 - el2), q = es / (1 + be);
  const su0 = am / rl * (sE - ay - ax * q), cu0 = am / rl * (cE - ax + ay * q);
  const s2 = 2 * su0 * cu0, c2 = 1 - 2 * su0 * su0, a1 = 0.5 * J2 / pl, a2 = a1 / pl;
  const r = rl * (1 - 1.5 * a2 * be * k.con41) + 0.5 * a1 * k.x1 * c2;
  if (r < 1) return null;
  const su = Math.atan2(su0, cu0) - 0.25 * a2 * k.x7 * s2, xn = nodem + 1.5 * a2 * k.c * s2, xi = k.inc + 1.5 * a2 * k.c * k.s * c2;
  const mv = rd - nm * a1 * k.x1 * s2 / XKE, rvd = rv + nm * a1 * (k.x1 * c2 + 1.5 * k.con41) / XKE;
  const ss = Math.sin(su), cs = Math.cos(su), sn = Math.sin(xn), cn = Math.cos(xn), si = Math.sin(xi), ci = Math.cos(xi);
  const xx = -sn * ci, xy = cn * ci, U = [xx * ss + cn * cs, xy * ss + sn * cs, si * ss], V = [xx * cs - cn * ss, xy * cs - sn * ss, si * cs];
  return { r: U.map(a => a * r * RE72), v: U.map((a, i) => (mv * a + rvd * V[i]) * VKPS) };
}

function gmst(ms) {
  const T = (ms / 86400000 + 2440587.5 - 2451545) / 36525;
  const sec = -6.2e-6 * T ** 3 + 0.093104 * T * T + (876600 * 3600 + 8640184.812866) * T + 67310.54841;
  return ((sec * RAD / 240) % TAU + TAU) % TAU;
}

const A84 = 6378.137, F84 = 1 / 298.257223563, E84 = F84 * (2 - F84), WE = 7.292115146706979e-5;
function observer(lat, lon, hM) {
  const p = lat * RAD, l = lon * RAD, h = (hM || 0) / 1000, N = A84 / Math.sqrt(1 - E84 * Math.sin(p) ** 2);
  return { p, l, x: (N + h) * Math.cos(p) * Math.cos(l), y: (N + h) * Math.cos(p) * Math.sin(l), z: (N * (1 - E84) + h) * Math.sin(p) };
}

// A satellite that keeps station over the equator (QO-100) as a fixed point at its longitude, or null.
function stationary(gp) {
  if (Math.abs(gp.MEAN_MOTION - 1.0027) > 0.005 || gp.ECCENTRICITY > 0.002 || gp.INCLINATION > 1) return null;
  const lon = (gp.RA_OF_ASC_NODE + gp.ARG_OF_PERICENTER + gp.MEAN_ANOMALY) * RAD - gmst(Date.parse(gp.EPOCH.slice(0, 23) + 'Z'));
  return { fixed: true, x: 42164 * Math.cos(lon), y: 42164 * Math.sin(lon), z: 0 };
}

// Azimuth and elevation (degrees), range (km), range rate (km/s, positive receding) at time ms.
function look(k, ob, ms) {
  let x, y, Z, vx = 0, vy = 0, VZ = 0;
  if (k.fixed) ({ x, y, z: Z } = k);
  else {
    const s = sgp4(k, (ms - k.epoch) / 60000);
    if (!s) return null;
    const g = gmst(ms), cg = Math.cos(g), sg = Math.sin(g), [X, Y] = s.r, [VX, VY] = s.v;
    Z = s.r[2]; VZ = s.v[2];
    x = cg * X + sg * Y; y = -sg * X + cg * Y; vx = cg * VX + sg * VY + WE * y; vy = -sg * VX + cg * VY - WE * x;
  }
  const dx = x - ob.x, dy = y - ob.y, dz = Z - ob.z, R = Math.hypot(dx, dy, dz);
  const sp = Math.sin(ob.p), cp = Math.cos(ob.p), sl = Math.sin(ob.l), cl = Math.cos(ob.l);
  const E = -sl * dx + cl * dy, N = -sp * cl * dx - sp * sl * dy + cp * dz, U = cp * cl * dx + cp * sl * dy + sp * dz;
  return { az: (Math.atan2(E, N) / RAD + 360) % 360, el: Math.asin(U / R) / RAD, range: R, rr: (dx * vx + dy * vy + dz * VZ) / R, x, y, z: Z };
}

function subpoint(x, y, z) {
  const q = Math.hypot(x, y);
  let p = Math.atan2(z, q * (1 - E84)), N = A84;
  for (let i = 0; i < 6; i++) { N = A84 / Math.sqrt(1 - E84 * Math.sin(p) ** 2); p = Math.atan2(z + E84 * N * Math.sin(p), q); }
  return { lat: p / RAD, lon: Math.atan2(y, x) / RAD, alt: q / Math.cos(p) - N };
}

// Passes above the horizon between t0 and t1 whose highest point reaches minEl.
function passes(k, ob, t0, t1, minEl) {
  const el = t => { const a = look(k, ob, t); return a ? a.el : -90; };
  const cross = (a, b) => { const up = el(b) > 0; for (let i = 0; i < 16; i++) { const m = (a + b) / 2; (el(m) > 0) === up ? b = m : a = m; } return (a + b) / 2; };
  const out = [], step = 30000;
  let prev = t0, pe = el(t0), aos = null;
  if (pe > 0) { let a = t0; while (el(a - step) > 0 && t0 - a < 4 * 3600e3) a -= step; aos = cross(a - step, a); }
  for (let t = t0 + step; t <= t1 + 4 * 3600e3; t += step) {
    const e = el(t);
    if (aos === null && e > 0) { if (t > t1) break; aos = cross(prev, t); }
    else if (aos !== null && e <= 0) {
      const los = cross(prev, t);
      let best = aos, be = -90;
      for (let i = 0; i <= 40; i++) { const x = aos + (los - aos) * i / 40, v = el(x); if (v > be) { be = v; best = x; } }
      let a = Math.max(aos, best - (los - aos) / 40), b = Math.min(los, best + (los - aos) / 40);
      for (let i = 0; i < 24; i++) { const p = a + (b - a) / 3, q = b - (b - a) / 3; el(p) < el(q) ? a = p : b = q; }
      const tca = (a + b) / 2, m = look(k, ob, tca);
      if (m && m.el >= minEl) out.push({ aos, los, tca, max: m.el, azA: look(k, ob, aos).az, azM: m.az, azL: look(k, ob, los).az });
      aos = null;
      if (t > t1) break;
    }
    prev = t; pe = e;
  }
  return out;
}

// "52.2053, 0.1218", "52.2053N 0.1218E" or a 4 to 10 character Maidenhead locator (its centre).
function parseLocation(text) {
  const s = text.trim().toUpperCase();
  if (/^[A-R]{2}\d{2}([A-X]{2}(\d{2}([A-X]{2})?)?)?$/.test(s)) {
    let lon = -180, lat = -90, w = 20, h = 10;
    for (let i = 0; i < s.length; i += 2) {
      if (i) { const d = /\d/.test(s[i]) ? 10 : 24; w /= d; h /= d; }
      const v = ch => /\d/.test(ch) ? +ch : ch.charCodeAt(0) - 65;
      lon += v(s[i]) * w; lat += v(s[i + 1]) * h;
    }
    return { lat: lat + h / 2, lon: lon + w / 2, coarse: s.length < 6 };
  }
  const m = s.match(/^([+-]?\d+(?:\.\d+)?)\s*°?\s*([NS])?[\s,;]+([+-]?\d+(?:\.\d+)?)\s*°?\s*([EW])?$/);
  if (!m) return null;
  const lat = +m[1] * (m[2] === 'S' ? -1 : 1), lon = +m[3] * (m[4] === 'W' ? -1 : 1);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? { lat, lon, coarse: false } : null;
}
function locator4(lat, lon) {
  const a = Math.min(lon + 180, 359.999), b = Math.min(lat + 90, 179.999), L = n => String.fromCharCode(65 + n);
  return L(Math.floor(a / 20)) + L(Math.floor(b / 10)) + Math.floor(a % 20 / 2) + Math.floor(b % 10);
}

// The Sun or the Moon as a point in the turning earth frame, km, so look() and subpoint() take it like a satellite.
// Short series after Montenbruck & Pfleger, "Astronomy on the Personal Computer": within 0.05 degrees of JPL Horizons in tools/satellite_check.js.
function body(which, ms) {
  const T = (ms / 864e5 + 2440587.5 - 2451545) / 36525, S = d => Math.sin(d * RAD), C = d => Math.cos(d * RAD), AS = 1 / 3600;
  const ls = 357.5256 + 35999.049 * T;
  let lon, lat = 0, r;
  if (which === 'sun') {
    lon = 282.94 + 1.7198 * T + ls + (6892 * S(ls) + 72 * S(2 * ls)) * AS;
    r = (149.619 - 2.499 * C(ls) - 0.021 * C(2 * ls)) * 1e6;
  } else {
    const L0 = 218.31617 + 481267.88088 * T, l = 134.96292 + 477198.86753 * T, F = 93.27283 + 483202.01873 * T, D = 297.85027 + 445267.11135 * T;
    const dl = (22640 * S(l) + 769 * S(2 * l) - 4586 * S(l - 2 * D) + 2370 * S(2 * D) - 668 * S(ls) - 412 * S(2 * F) - 212 * S(2 * l - 2 * D)
      - 206 * S(l + ls - 2 * D) + 192 * S(l + 2 * D) - 165 * S(ls - 2 * D) + 148 * S(l - ls) - 125 * S(D) - 110 * S(l + ls) - 55 * S(2 * F - 2 * D)) * AS;
    lon = L0 + dl;
    lat = (18520 * S(F + dl + (412 * S(2 * F) + 541 * S(ls)) * AS) - 526 * S(F - 2 * D) + 44 * S(l + F - 2 * D) - 31 * S(F - l - 2 * D)
      - 25 * S(F - 2 * l) - 23 * S(ls + F - 2 * D) + 21 * S(F - l) + 11 * S(F - ls - 2 * D)) * AS;
    r = 385000 - 20905 * C(l) - 3699 * C(2 * D - l) - 2956 * C(2 * D) - 570 * C(2 * l) + 246 * C(2 * l - 2 * D) - 205 * C(ls - 2 * D)
      - 171 * C(l + 2 * D) - 152 * C(l + ls - 2 * D);
  }
  const ob = 23.43929 - 0.013 * T, g = gmst(ms), x = C(lat) * C(lon), y = C(lat) * S(lon), z = S(lat);
  const ye = y * C(ob) - z * S(ob), ze = y * S(ob) + z * C(ob);
  return { fixed: true, x: r * (x * Math.cos(g) + ye * Math.sin(g)), y: r * (ye * Math.cos(g) - x * Math.sin(g)), z: r * ze };
}

// When its upper edge next crosses the horizon, refraction included, within a day and a bit; null if it does not.
function nextCrossing(which, ob, t0) {
  const up = t => look(body(which, t), ob, t).el > -0.83, now = up(t0), step = 6e5;
  for (let a = t0, b = t0 + step; a < t0 + 26 * 36e5; a = b, b += step) {
    if (up(b) === now) continue;
    for (let i = 0; i < 16; i++) { const m = (a + b) / 2; up(m) === now ? a = m : b = m; }
    return { t: b, up: !now, az: look(body(which, b), ob, b).az };
  }
  return null;
}

// Seen by eye: the satellite in sunlight, the Sun at least 6 degrees down, the satellite at least 10 degrees up.
function lit(a, ms) {                                  // a: a look() result
  const s = body('sun', ms), n = Math.hypot(s.x, s.y, s.z), d = (a.x * s.x + a.y * s.y + a.z * s.z) / n;
  return d > 0 || Math.sqrt(Math.max(0, a.x * a.x + a.y * a.y + a.z * a.z - d * d)) > 6385;   // the Earth and the lowest, murkiest air
}
const darkSky = (ob, ms) => look(body('sun', ms), ob, ms).el < -6;
function seen(k, ob, ms) { const a = look(k, ob, ms); return !!a && a.el >= 10 && lit(a, ms) && darkSky(ob, ms); }

// How far off, km, it is still bright enough to pick out. Set by comparing an evening's list with Heavens-Above's for
// magnitude 4.5 and brighter: the space stations and the big Zenit stages carry much further than the rest.
const reach = name => /^(ISS|CSS|SL-16)\b/.test(name) ? 2500 : 1200;

// The longest stretch of a pass when it can be seen, shaped like a pass, or null.
// why: what ends it, 'shadow' if it goes into the Earth's shadow while still well up.
function visiblePart(k, ob, p) {
  const step = 5000;
  let best = null, start = null;
  for (let t = p.aos; t <= p.los + step; t += step) {
    const on = t <= p.los && seen(k, ob, t);
    if (on && start === null) start = t;
    if (!on && start !== null) { if (!best || t - start > best[1] - best[0]) best = [start, t - step]; start = null; }
  }
  if (!best) return null;
  let [a, b] = best;
  for (let i = 0, lo = a - step, hi = a; i < 12; i++) { const m = (lo + hi) / 2; seen(k, ob, m) ? hi = m : lo = m; a = hi; }
  for (let i = 0, lo = b, hi = b + step; i < 12; i++) { const m = (lo + hi) / 2; seen(k, ob, m) ? lo = m : hi = m; b = lo; }
  const tca = Math.min(b, Math.max(a, p.tca)), A = look(k, ob, a), M = look(k, ob, tca), B = look(k, ob, b), after = look(k, ob, b + 2000);
  return { aos: a, los: b, tca, max: M.el, azA: A.az, azM: M.az, azL: B.az, why: B.el > 10.5 && !lit(after, b + 2000) ? 'shadow' : '' };
}
