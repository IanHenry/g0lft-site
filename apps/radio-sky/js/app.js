"use strict";
(() => {
const $ = id => document.getElementById('rs-' + id), MINUTE = 6e4;
// The table is made here because Quarto rewrites any table it finds in the page.
$('tablebox').innerHTML = '<table><thead><tr><th scope="col">What</th><th scope="col">Now</th><th scope="col">Highest</th><th scope="col">Rises or sets</th></tr></thead><tbody id="rs-rows"></tbody></table>';
const LONDON = { lat: 51.5074, lon: -0.1278, h: 20, text: '', example: true };
// place, clock and colours are shared with Satellites overhead, so they are set once
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window: works until closed */ } },
  del(k) { try { localStorage.removeItem(k); } catch { } }
};
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
let place = store.get('satellites.place', null) || LONDON, local = store.get('satellites.local', false), light = store.get('satellites.light', false);
let dish = store.get('radiosky.dish', 1.2), aim = null, chosen = store.get('radiosky.target', 'milky'), ob, spot = null, drift = [], line = [], shift = 0, drawn = 0;

const two = n => String(n).padStart(2, '0');
const clock = t => { const d = new Date(t); return local ? [d.getHours(), d.getMinutes(), d.getSeconds()] : [d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()]; };
const hm = t => clock(Math.round(t / MINUTE) * MINUTE).slice(0, 2).map(two).join(':');
const comp = a => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(a / 45) % 8];
const deg = x => Math.round(x) + '°', bearing = a => `${Math.round(a) % 360}° ${comp(a)}`;

// ---- what is up there. where(ms) gives azimuth and elevation
const star = (ra, dec) => ms => fixedAt(ra, dec, ob, ms), near = who => ms => look(body(who, ms), ob, ms);
const THINGS = [
  { id: 'milky', name: 'Milky Way', full: 'The Milky Way, where it is brightest now', where: () => spot },
  { id: 'sun', name: 'Sun', where: near('sun'), edge: -0.83 },
  { id: 'jupiter', name: 'Jupiter', where: ms => fixedAt(...planetRaDec('jupiter', ms), ob, ms) },
  { id: 'casa', name: 'Cas A', full: 'Cassiopeia A', where: star(350.85, 58.815) },
  { id: 'cyga', name: 'Cyg A', full: 'Cygnus A', where: star(299.86815, 40.73392) },
  { id: 'crab', name: 'Crab', full: 'The Crab Nebula, Taurus A', where: star(83.6331, 22.0145) },
  { id: 'moon', name: 'Moon', where: near('moon'), edge: -0.83 }
];
if (!THINGS.some(t => t.id === chosen)) chosen = 'milky';
const thing = id => THINGS.find(t => t.id === id);

// ---- the dish
const toGalaxy = ms => mat(GAL, trans(skyToHorizon(ob, ms)));                       // horizon to galactic
const strongest = (() => { const memo = {}; return w => memo[w] ??= Math.max(...Array.from({ length: 72 }, (_, i) => beamColumn(unit(i * 5, 0), w))); })();
function brightest(ms) {                                                            // the best hydrogen above 20 degrees
  const M = toGalaxy(ms), w = beamWidth(dish);
  let best = null;
  for (let el = 20; el <= 88; el += 4) for (let az = 0; az < 360; az += Math.max(4, Math.round(4 / Math.cos(el * RAD)))) {
    const c = beamColumn(mul(M, fromAzel(az, el)), w);
    if (!best || c > best.c) best = { az, el, c };
  }
  return best;
}
function work(now) {                                                                // the slow sums, once a minute or on a change
  spot = brightest(now);
  if (!aim) aim = { az: spot.az, el: spot.el };
  const v = fromAzel(aim.az, aim.el), w = beamWidth(dish), top = strongest(w);
  drift = [];
  for (let i = 0; i <= 144; i++) { const t = now + i * 10 * MINUTE; drift.push([t, Math.min(100, 100 * beamColumn(mul(toGalaxy(t), v), w) / top)]); }
  const g = mul(toGalaxy(now), v);
  shift = towards(mul(trans(GAL), g), ob, now);
  line = beamLine(g, w).map((T, i) => [hydrogenMHz(SPEEDS[i], shift), T]).reverse();
  drawn = now;
  glow(now); drawTable(now); drawDish(g, w); chart($('line'), LINE, line); chart($('drift'), DRIFT, drift);
}

// ---- the map
const xy = (az, el) => { const r = 225 * (90 - Math.max(0, el)) / 90; return [r * Math.sin(az * RAD), -r * Math.cos(az * RAD)]; };
let glowUrl = '';
function glow(now) {
  const n = 180, c = document.createElement('canvas'), M = toGalaxy(now); c.width = c.height = n;
  const x = c.getContext('2d'), img = x.createImageData(n, n), A = [10, 24, 51], B = [38, 124, 170], C = [190, 244, 255];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const X = (i + .5) / n * 2 - 1, Y = (j + .5) / n * 2 - 1, r = Math.hypot(X, Y), k = 4 * (j * n + i);
    if (r > 1) continue;
    const [l, b] = lonlat(mul(M, fromAzel(Math.atan2(X, -Y) / RAD, 90 - 90 * r))), s = Math.min(1, (column(l, b) / 1.25e22) ** .6), [p, q, f] = s < .5 ? [A, B, s * 2] : [B, C, s * 2 - 1];
    for (let h = 0; h < 3; h++) img.data[k + h] = p[h] + (q[h] - p[h]) * f;
    img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0); glowUrl = c.toDataURL();
}
const SHOW = { sun: ['#ffd84d', 10], moon: ['#dfe6f2', 9], jupiter: ['#ffcf9a', 7], casa: ['#ff9db0', 6], cyga: ['#ff9db0', 6], crab: ['#ff9db0', 6] };
function drawSky(now) {
  const halo = 'stroke="#0a1833" stroke-width="4" paint-order="stroke"', G = trans(toGalaxy(now));
  let h = `<defs><clipPath id="rs-disc"><circle r="225"/></clipPath></defs><circle r="225" fill="#0a1833"/><image href="${glowUrl}" x="-225" y="-225" width="450" height="450" clip-path="url(#rs-disc)" preserveAspectRatio="none"/><circle r="225" fill="none" stroke="#3fa9e2" stroke-width="2"/>`;
  for (const e of [30, 60]) { const r = 225 * (90 - e) / 90; h += `<circle r="${r}" fill="none" stroke="#fff" stroke-opacity=".2"/><text x="5" y="${-r - 5}" font-size="13" fill="#c9d8ee" ${halo}>${e}°</text>`; }
  for (const [t, a] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]]) h += `<text x="${248 * Math.sin(a * RAD)}" y="${-248 * Math.cos(a * RAD) + 7}" text-anchor="middle" font-size="21" font-weight="700" class="compass">${t}</text>`;
  let d = '', on = false;                                                           // the middle of the Milky Way
  for (let l = 0; l <= 360; l += 3) { const p = azel(mul(G, unit(l, 0))); if (p.el > 0) { d += (on ? 'L' : 'M') + xy(p.az, p.el).map(v => v.toFixed(1)).join(' '); on = true; } else on = false; }
  h += `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="1.5" stroke-dasharray="1 6" stroke-linecap="round"/>`;
  if (aim) {                                                                        // what the dish takes in
    const w = beamWidth(dish) / 2, a = fromAzel(aim.az, aim.el), u = [Math.cos(aim.az * RAD), -Math.sin(aim.az * RAD), 0], v = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]], pts = [];
    for (let i = 0; i < 48; i++) { const q = azel(a.map((x, j) => x * Math.cos(w * RAD) + Math.sin(w * RAD) * (Math.cos(i * TAU / 48) * u[j] + Math.sin(i * TAU / 48) * v[j]))); pts.push(xy(q.az, q.el).map(z => z.toFixed(1)).join(' ')); }
    h += `<g><title>What your dish takes in</title><path d="M${pts.join('L')}Z" fill="#ffb547" fill-opacity=".14" stroke="#ffb547" stroke-width="2.5"/></g>`;
  }
  for (const t of THINGS) {
    const s = SHOW[t.id]; if (!s) continue;
    const p = t.where(now); if (p.el <= 0) continue;
    const [x, y] = xy(p.az, p.el), pick = t.id === chosen, left = x > 100;
    h += `<g class="thing" data-id="${t.id}"><title>${esc(t.full || t.name)}</title><circle cx="${x}" cy="${y}" r="20" fill="transparent"/>${pick ? `<circle cx="${x}" cy="${y}" r="${s[1] + 5}" fill="none" stroke="#fff" stroke-width="2"/>` : ''}<circle cx="${x}" cy="${y}" r="${s[1]}" fill="${s[0]}" stroke="#0a1833" stroke-width="2"/><text x="${x + (left ? -1 : 1) * (s[1] + 8)}" y="${y + 5}" text-anchor="${left ? 'end' : 'start'}" font-size="15" font-weight="${pick ? 700 : 400}" fill="#fff" ${halo}>${t.name}</text></g>`;
  }
  $('sky').innerHTML = h;
}

// ---- the chosen thing, and the table of all of them
const cache = {};
function times(t, now) {
  const c = cache[t.id];
  if (c && c.place === place && now - c.at < 20 * MINUTE && !(c.ev.rise && c.ev.rise < now) && !(c.ev.set && c.ev.set < now)) return c.ev;
  const ev = events(ms => t.where(ms).el, now, t.edge || 0);
  cache[t.id] = { place, at: now, ev };
  return ev;
}
function drawTable(now) {
  $('rows').innerHTML = THINGS.filter(t => t.id !== 'milky').map(t => {
    const p = t.where(now), e = times(t, now);
    return `<tr data-id="${t.id}"${t.id === chosen ? ' class="on"' : ''}><td><button type="button"${t.id === chosen ? ' aria-current="true"' : ''}>${esc(t.full ? t.full.replace(/,.*/, '') : t.name)}</button></td><td${e.up ? ' class="now"' : ''}>${e.up ? 'up, ' + comp(p.az) : 'down'}</td><td>${hm(e.top.t)}, ${deg(e.top.el)}</td><td>${e.always ? 'never sets' : e.never ? 'never rises' : e.up ? 'sets ' + hm(e.set) : 'rises ' + hm(e.rise)}</td></tr>`;
  }).join('');
}
function drawChosen(now) {
  const t = thing(chosen), p = t.where(now), m = t.id === 'milky';
  if (!p) return;
  const e = m ? null : times(t, now), up = m || e.up;
  $('name').textContent = t.full || t.name;
  $('state').textContent = m ? `The strongest hydrogen you could point at now, ${deg(p.el)} up in the ${comp(p.az)}.`
    : e.always ? `Up now and never sets from here. Highest at ${hm(e.top.t)}, ${deg(e.top.el)} up.` : e.never ? 'Never rises from here.'
    : up ? `Up now. Sets at ${hm(e.set)}. Highest ${e.top.t - now < 2 * MINUTE ? 'now' : 'at ' + hm(e.top.t)}, ${deg(e.top.el)} up.` : `Below the horizon. Rises at ${hm(e.rise)}, highest at ${hm(e.top.t)}, ${deg(e.top.el)} up.`;
  $('big').innerHTML = `<div><b>${bearing(p.az)}</b><span>direction, from true north</span></div><div><b>${deg(p.el)}</b><span>${p.el > 0 ? 'up from the horizon' : 'below the horizon'}</span></div>`;
  $('about').hidden = false;
  document.querySelectorAll('#rs [data-about]').forEach(x => { x.hidden = x.dataset.about !== t.id; });
}

// ---- the dish panel
function drawDish(g, w) {
  const [l, b] = lonlat(g), pk = line.reduce((a, x) => x[1] > a[1] ? x : a), top = drift.reduce((a, x) => x[1] > a[1] ? x : a), now = drift[0][1];
  const peaks = drift.filter((x, i) => i && i < drift.length - 1 && x[1] > 35 && x[1] >= drift[i - 1][1] && x[1] > drift[i + 1][1]);
  const joined = []; for (const p of peaks) { const q = joined.at(-1); if (q && p[0] - q[0] < 100 * MINUTE) { if (p[1] > q[1]) joined[joined.length - 1] = p; } else joined.push(p); }
  $('az').value = Math.round(aim.az) % 360; $('el').value = Math.round(aim.el);
  $('dishsays').innerHTML = `<p>It takes in a circle of sky about <b>${Math.round(w)}°</b> across${Math.abs(b) < w / 2 + 4 ? ', on the Milky Way' : ', away from the Milky Way'}. Hydrogen here is <b>${Math.round(now)}%</b> of the strongest it could see.</p>`
    + `<p>The line should be strongest near <b>${pk[0].toFixed(2)} MHz</b>${pk[1] >= 3 ? ` and reach about ${Math.round(pk[1])} K. If your station's own noise is about 150 K, that's a rise of about ${Math.round(100 * .6 * pk[1] / 150)}%.` : ', but it will be very weak.'}</p>`
    + `<p>${joined.length || now > 50 ? `${now > 50 ? 'The Milky Way is in view now. ' : ''}${joined.length ? `Leave the dish still and the Earth will carry the Milky Way ${now > 50 ? 'back ' : ''}through it, strongest at <b>${joined.map(p => hm(p[0])).join('</b> and <b>')}</b>.` : 'Leave the dish still and it will come back at about this time tomorrow.'}` : top[1] > 35 ? `Left still, it will see the most at <b>${hm(top[0])}</b>.` : "Left still at this angle, it won't catch much of the Milky Way. Try another height."}</p>`;
}

// One line with a light fill, a time or frequency along the bottom, and a read-out under the pointer
const LINE = { id: 'line', y: T => Math.round(T) + ' K', x: f => f.toFixed(3) + ' MHz', unit: 'K', ticks: [1419.6, 1420, 1420.4, 1420.8, 1421.2], label: f => f.toFixed(1), range: () => [1419.4, 1421.4], top: pts => Math.max(20, Math.ceil(Math.max(...pts.map(p => p[1])) / 20) * 20), mark: () => [HI_MHZ, 'at rest, 1420.406'] };
const DRIFT = { id: 'drift', y: p => Math.round(p) + '%', x: t => hm(t), unit: '%', range: pts => [pts[0][0], pts.at(-1)[0]], top: () => 100, label: hm, get ticks() { const a = []; for (let t = Math.ceil(drift[0][0] / (4 * 36e5)) * 4 * 36e5; t < drift.at(-1)[0]; t += 4 * 36e5) a.push(t); return a; }, mark: null };
const W = 640, H = 250, L = 64, R = 14, T0 = 16, B0 = 34;
function chart(svg, c, pts) {
  const [x0, x1] = c.range(pts), top = c.top(pts), X = v => L + (v - x0) / (x1 - x0) * (W - L - R), Y = v => H - B0 - v / top * (H - T0 - B0), inside = pts.filter(p => p[0] >= x0 && p[0] <= x1);
  let h = '';
  for (let i = 0; i <= 4; i++) { const v = top * i / 4; h += `<path d="M${L} ${Y(v)}H${W - R}" class="${i ? 'grid' : 'base'}"/><text x="${L - 8}" y="${Y(v) + 5}" text-anchor="end">${c.y(v)}</text>`; }
  for (const t of c.ticks) h += `<text x="${X(t)}" y="${H - 10}" text-anchor="middle">${c.label(t)}</text>`;
  if (c.mark) { const [v, s] = c.mark(); h += `<path d="M${X(v)} ${T0}V${H - B0}" class="mark"/><text x="${X(v) + 6}" y="${T0 + 8}">${s}</text>`; }
  const path = inside.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
  h += `<path d="${path}L${X(inside.at(-1)[0])} ${Y(0)}L${X(inside[0][0])} ${Y(0)}Z" class="area"/><path d="${path}" class="curve"/><g class="hover" hidden><path class="hair"/><circle r="5"/><text class="tip"/></g>`;
  svg.innerHTML = h;
  svg.onpointermove = e => {
    const r = svg.getBoundingClientRect(), at = x0 + ((e.clientX - r.left) / r.width * W - L) / (W - L - R) * (x1 - x0), p = inside.reduce((a, q) => Math.abs(q[0] - at) < Math.abs(a[0] - at) ? q : a), g = svg.querySelector('.hover'), x = X(p[0]), y = Y(p[1]), left = x > W * .62;
    g.removeAttribute('hidden'); g.children[0].setAttribute('d', `M${x} ${T0}V${H - B0}`); g.children[1].setAttribute('cx', x); g.children[1].setAttribute('cy', y);
    g.children[2].textContent = `${c.x(p[0])}, ${c.y(p[1])}`; g.children[2].setAttribute('x', x + (left ? -10 : 10)); g.children[2].setAttribute('y', Math.max(T0 + 26, y - 10)); g.children[2].setAttribute('text-anchor', left ? 'end' : 'start');
  };
  svg.onpointerleave = () => svg.querySelector('.hover').setAttribute('hidden', '');
}

// ---- the page
const pressed = (sel, on) => document.querySelectorAll(sel).forEach(b => b.setAttribute('aria-pressed', on(b)));
function show() {
  document.getElementById('rs').dataset.look = light ? 'light' : 'dark';
  pressed('#rs [data-look-to]', b => (b.dataset.lookTo === 'light') === light); pressed('#rs [data-tz]', b => (b.dataset.tz === 'local') === local); pressed('#rs [data-pick]', b => b.dataset.pick === chosen);
  $('where-now').textContent = place.example ? 'Showing central London. Set your own location for your sky.' : `Showing your location, in square ${locator4(place.lat, place.lon)}.`;
  $('forget').hidden = !!place.example; $('dish').value = String(dish);
}
function tick() {
  const now = Date.now();
  $('clock').textContent = clock(now).map(two).join(':') + (local ? ' local' : ' UTC');
  if (now - drawn > MINUTE) work(now);
  drawSky(now); drawChosen(now);
}
const redo = () => { drawn = 0; show(); tick(); };
function pick(id) { chosen = id; store.set('radiosky.target', id); show(); drawTable(Date.now()); tick(); }
function point(az, el) { aim = { az: ((az % 360) + 360) % 360, el: Math.max(0, Math.min(90, el)) }; redo(); }
document.querySelectorAll('#rs [data-pick]').forEach(b => b.addEventListener('click', () => pick(b.dataset.pick)));
$('rows').addEventListener('click', e => { const r = e.target.closest('tr[data-id]'); if (r) { pick(r.dataset.id); $('rows').querySelector(`tr[data-id="${chosen}"] button`)?.focus({ preventScroll: true }); } });
$('sky').addEventListener('click', e => {
  const g = e.target.closest('.thing'); if (g) return pick(g.dataset.id);
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform($('sky').getScreenCTM().inverse()), r = Math.hypot(p.x, p.y);
  if (r <= 225) point(Math.atan2(p.x, -p.y) / RAD, 90 - 90 * r / 225);
});
for (const k of ['az', 'el']) $(k).addEventListener('change', () => { const a = Number($('az').value), b = Number($('el').value); if (isFinite(a) && isFinite(b)) point(a, b); });
$('dish').addEventListener('change', e => { dish = Number(e.target.value); store.set('radiosky.dish', dish); redo(); });
$('best').addEventListener('click', () => { const b = brightest(Date.now()); point(b.az, b.el); });
$('south').addEventListener('click', () => {                                        // due south, at the height that catches the Milky Way best in the next day
  const now = Date.now(), w = beamWidth(dish); let best = null;
  for (let el = 20; el <= 90; el += 5) for (let i = 0; i < 72; i++) { const c = beamColumn(mul(toGalaxy(now + i * 20 * MINUTE), fromAzel(180, el)), w); if (!best || c > best.c) best = { c, el }; }
  point(180, best.el);
});
document.querySelectorAll('#rs [data-tz]').forEach(b => b.addEventListener('click', () => { local = b.dataset.tz === 'local'; store.set('satellites.local', local); redo(); }));
document.querySelectorAll('#rs [data-look-to]').forEach(b => b.addEventListener('click', () => { light = b.dataset.lookTo === 'light'; store.set('satellites.light', light); show(); }));

function setPlace(p) { place = p; ob = observer(p.lat, p.lon, p.h); if (p.example) store.del('satellites.place'); else store.set('satellites.place', p); aim = null; redo(); }
const say = t => { $('bad').textContent = t; };
$('form').addEventListener('submit', e => {
  e.preventDefault();
  const p = parseLocation($('where').value), h = Number($('hgt').value.trim() || 0);
  if (!p) return say('That is not a latitude and longitude, or a locator. Try something like 51.51, -0.13 or IO91WM.');
  if (!isFinite(h) || h < -450 || h > 9000) return say('Please give the height in metres.');
  if (p.coarse) return say('Please use at least six characters of your locator.');
  say(''); $('place').open = false; setPlace({ lat: p.lat, lon: p.lon, h, text: $('where').value.trim() });
});
$('device').addEventListener('click', () => {
  if (!navigator.geolocation) return say('This browser cannot give a location. Please type it instead.');
  say('Asking your device…');
  navigator.geolocation.getCurrentPosition(g => {
    const { latitude: lat, longitude: lon, altitude } = g.coords, h = Math.round(altitude ?? 20);
    $('where').value = `${lat.toFixed(4)}, ${lon.toFixed(4)}`; $('hgt').value = h; say(''); $('place').open = false; setPlace({ lat, lon, h, text: $('where').value });
  }, () => say('Your device did not give a location. Please type it instead.'), { timeout: 20000, maximumAge: 6e5 });
});
$('forget').addEventListener('click', () => { $('where').value = ''; $('hgt').value = '20'; say('Forgotten, here and on Satellites overhead. Showing central London.'); setPlace(LONDON); });

ob = observer(place.lat, place.lon, place.h);
if (!place.example) { $('where').value = place.text; $('hgt').value = place.h; }
$('place').open = !!place.example;
show(); tick(); setInterval(tick, 1000);
})();
