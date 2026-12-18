"use strict";
(() => {
const $ = id => document.getElementById('sat-' + id), DAY = 864e5, HOUR = 36e5;
// The two tables are made here because Quarto rewrites any table it finds in the page.
$('freqbox').innerHTML = '<table id="sat-freq"></table>';
$('passes').innerHTML = '<table><thead><tr><th scope="col">Satellite</th><th scope="col" id="sat-th-aos">Rises</th><th scope="col">In</th><th scope="col" class="r">Highest</th><th scope="col" class="path">Path</th><th scope="col" class="r">Lasts</th></tr></thead><tbody id="sat-rows"><tr><td colspan="6">Loading…</td></tr></tbody></table>';
const LONDON = { lat: 51.5074, lon: -0.1278, h: 20, text: '', example: true };
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('satellites.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('satellites.' + k, JSON.stringify(v)); } catch { /* private window: works until closed */ } },
  del(k) { try { localStorage.removeItem('satellites.' + k); } catch { } }
};
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const FILTERS = { voice: 'v', two: 'ul', lora: 'l', weather: 'w', micro: 'u', eye: '', all: '' };
let place = store.get('place', null) || LONDON, filter = store.get('filter', 'voice'), minEl = store.get('minel', 10), local = store.get('local', false), world = store.get('world', false), light = store.get('light', false), lately = store.get('lately', false), heard = {}, heardAt = 0;
if (!(filter in FILTERS)) filter = 'voice';
let ob, sats = [], list = [], chosen = null, pinned = false, run = 0, busy = false, fetched = 0, lastList = 0, lastDraw = 0;

const two = n => String(n).padStart(2, '0');
const parts = t => { const d = new Date(t); return local ? [d.getHours(), d.getMinutes(), d.getSeconds()] : [d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()]; };
const hm = t => parts(Math.round(t / 6e4) * 6e4).slice(0, 2).map(two).join(':');
const span = ms => { const s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h} h ${two(m)} m` : m ? `${m} m ${two(s % 60)} s` : `${s} s`; };
const rough = ms => { const m = Math.max(0, Math.floor(ms / 6e4)); return m >= 60 ? `${Math.floor(m / 60)} h ${two(m % 60)} m` : m ? `${m} min` : 'under 1 min'; };
const comp = a => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(a / 45) % 8];
const km = n => Math.round(n).toLocaleString('en-GB') + ' km';
const MHZ = hz => (hz / 1e6).toFixed(hz > 1e9 ? 3 : 4);
const band = (lo, hi, f) => hi && hi > lo ? `${MHZ(lo * f)} to ${MHZ(hi * f)}` : MHZ(lo * f);

const KNOWN = { 25544: 'ISS', 43017: 'AO-91', 43678: 'PO-101', 44881: 'TO-108', 50466: 'HO-113', 36122: 'HO-68', 28895: 'CO-58', 43700: 'QO-100', 57191: 'RS46S', 48274: 'Tiangong', 20580: 'Hubble', 43823: 'GK-2A', 41866: 'GOES-16', 51850: 'GOES-18', 60133: 'GOES-19' };
// spent rocket stages, by the rocket's everyday name
const ROCKETS = { 'SL-3': 'Vostok', 'SL-4': 'Soyuz', 'SL-6': 'Molniya', 'SL-8': 'Kosmos', 'SL-12': 'Proton', 'SL-14': 'Tsyklon', 'SL-16': 'Zenit', 'CZ-2C': 'Long March 2C', 'CZ-4B': 'Long March 4B', 'CZ-8A': 'Long March 8A' };
function shortName(n, id, amsat) {
  if (amsat) return amsat;
  const r = n.match(/^(.*?)\+? R\/B/);
  if (r && !KNOWN[id]) return (ROCKETS[r[1]] || r[1].toLowerCase().replace(/\b[a-z]/g, c => c.toUpperCase())) + ' rocket';
  n = n.replace(/^METEOR[- ]M/, 'Meteor M').replace(/^FENGYUN/i, 'Fengyun').replace(/^METOP/, 'MetOp');
  const m = n.match(/\(([A-Z]{2}-?\d+[A-Z]*\d*)\)/);
  return KNOWN[id] || (m ? m[1] : n.split(' & ')[0].replace(/ \(.*\)$/, ''));
}
const fits = (t, f) => !!t[FILTERS[f]];
// AMSAT's reports: heard, only a beacon or telemetry heard, listened for and not heard, or nobody has said
const REPORTED = new Set(['voice', 'two', 'lora', 'micro', 'all']);         // AMSAT does not cover the other lists
const fresh = () => Date.now() - heardAt < DAY;
function status(s) {
  const r = fresh() && heard[s.id];
  if (!r) return '';
  const all = Object.values(r), sum = k => all.reduce((a, m) => a + m[k], 0);
  return sum('h') ? 'heard' : sum('t') ? 'beacon' : sum('n') ? 'silent' : '';
}
const SAID = { heard: 'heard lately', beacon: 'only a beacon or data heard lately', silent: 'listened for lately, not heard' };
const mark = s => { const k = status(s); return k ? `<i class="st ${k}" role="img" aria-label="${SAID[k]}" title="${SAID[k]}"></i>` : '<i class="st"></i>'; };
const inList = s => filter === 'eye' ? s.eye : filter === 'all' ? !!s.tx.length || !s.eye : s.tx.some(t => fits(t, filter));
const wanted = s => inList(s) && (!lately || !REPORTED.has(filter) || status(s) === 'heard');

async function load() {
  try {
    const [o, t, st] = await Promise.all(['orbits', 'transmitters', 'status'].map(async f => {
      const r = await fetch(`data/${f}.json`, { cache: 'no-cache' });
      if (!r.ok) { if (f === 'status') return null; throw new Error(r.status); }
      return r.json();
    }));
    const at = Date.parse(o.fetched), was = heardAt;
    if (st) { heard = st.sats; heardAt = Date.parse(st.fetched); }
    if (at === fetched) { if (heardAt !== was) findPasses(); return; }
    fetched = at;
    sats = o.gp.map(g => ({ id: g.NORAD_CAT_ID, name: shortName(g.OBJECT_NAME, g.NORAD_CAT_ID, t.amsat[g.NORAD_CAT_ID]), year: g.YEAR, about: t.about[g.NORAD_CAT_ID], full: g.OBJECT_NAME, k: sgp4init(g) || stationary(g), tx: t.tx[g.NORAD_CAT_ID] || [], eye: o.eye.includes(g.NORAD_CAT_ID) })).filter(s => s.k);
    $('msg').textContent = '';
    findPasses();
  } catch {
    $('msg').textContent = fetched ? '' : 'The orbit data did not load. Check your connection, then reload the page.';
  }
}

async function findPasses() {
  if (!sats.length) return;
  const me = ++run, now = Date.now(), out = [];
  busy = true;
  for (const s of sats.filter(wanted)) {
    if (s.k.fixed) { const a = look(s.k, ob, now); if (a.el >= 5) out.push({ s, fixed: true, aos: 0, tca: 0, los: Infinity, max: a.el, azA: a.az, azM: a.az, azL: a.az }); }
    else for (const p of passes(s.k, ob, now, now + DAY, Math.max(minEl, filter === 'eye' ? 10 : 0))) {
      const v = filter === 'eye' ? visiblePart(s.k, ob, p) : p;
      if (v && v.max >= minEl && v.los - v.aos > 20000 && (filter !== 'eye' || look(s.k, ob, v.tca).range < reach(s.full))) out.push({ s, ...v, eye: filter === 'eye' });
    }
    await new Promise(r => setTimeout(r));
    if (me !== run) return;
  }
  busy = false; lastList = now;
  list = out.sort((a, b) => a.aos - b.aos);
  const keep = pinned && chosen && list.find(p => p.s.id === chosen.s.id);
  pinned = !!keep;
  chosen = keep || next(now);
  drawRows(); tick();
}
const next = now => list.find(p => !p.fixed && p.los > now) || list[0] || null;

function drawRows() {
  const now = Date.now(), live = list.filter(p => p.los > now);
  $('th-aos').textContent = filter === 'eye' ? 'From' : 'Rises';
  lastDraw = now;
  $('rows').innerHTML = live.length ? live.map(p => {
    const up = p.aos < now;
    return `<tr data-i="${list.indexOf(p)}" class="${p === chosen ? 'on' : ''}${up ? ' up' : ''}"><td title="${esc(p.s.full)}"><button type="button"${p === chosen ? ' aria-current="true"' : ''}>${REPORTED.has(filter) ? mark(p.s) : ''}${esc(p.s.name)}</button></td>` + (p.fixed
      ? `<td colspan="2" class="now">always up</td><td class="r">${p.max.toFixed(0)}°</td><td class="path">${comp(p.azA)}</td><td class="r"></td></tr>`
      : `<td>${hm(p.aos)}</td>${up ? `<td class="now">${p.eye ? 'now' : 'up now'}</td>` : `<td>${rough(p.aos - now)}</td>`}<td class="r">${p.max.toFixed(0)}°</td><td class="path">${comp(p.azA)} → ${comp(p.azM)} → ${comp(p.azL)}</td><td class="r">${p.los - p.aos < 6e4 ? 'under 1' : Math.round((p.los - p.aos) / 6e4)} min</td></tr>`);
  }).join('') : `<tr><td colspan="6">${filter === 'eye' ? 'Nothing to see' : lately && REPORTED.has(filter) ? 'Nothing that people have reported hearing reaches ' + minEl + '°' : 'Nothing here reaches ' + minEl + '°'} in the next 24 hours. Try ${lately && REPORTED.has(filter) ? 'switching off Heard lately' : 'a lower angle, or another button'}.</td></tr>`;
}

// Sun and Moon: markers on both maps, and a line of text under them that also says when they rise or set
const BODIES = [['sun', 'Sun', '#ffd84d'], ['moon', 'Moon', '#dfe6f2']], cross = {};
const marker = (who, x, y, r, fill) => who === 'sun'
  ? `<circle cx="${x}" cy="${y}" r="${r * 1.75}" fill="${fill}" fill-opacity=".28"/><circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`
  : `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/><circle cx="${x - r * .3}" cy="${y - r * .2}" r="${r * .24}" fill="#9fb0c9"/><circle cx="${x + r * .35}" cy="${y + r * .3}" r="${r * .17}" fill="#9fb0c9"/>`;
function drawBodies(now) {
  $('bodies').innerHTML = BODIES.map(([who, name]) => {
    const a = look(body(who, now), ob, now);
    let c = cross[who];
    if (!c || c.place !== place || (c.next ? c.next.t <= now : now - c.at > HOUR)) c = cross[who] = { place, at: now, next: nextCrossing(who, ob, now) };
    const up = c.next ? !c.next.up : a.el > 0, n = c.next ? `${up ? 'sets' : 'rises'} at ${hm(c.next.t)} in the ${comp(c.next.az)}` : `${up ? 'up' : 'down'} all day`;
    return `<span><b>${name}</b> ${up ? `${Math.round(a.az) % 360}° ${comp(a.az)}, ${Math.max(0, a.el).toFixed(0)}° up, ${n}` : `below the horizon, ${n}`}</span>`;
  }).join('');
}

// a satellite's dot: amber if chosen, green if you could hear it now (or, in By eye, see it now)
const dot = (s, up, on, now) => on ? '#ffb547' : up && (filter !== 'eye' || look(s.k, ob, now).range < reach(s.full) && seen(s.k, ob, now)) ? '#2fd6a3' : '#b9c9e2';

// Labels that would land on top of one already drawn are left out; the dot stays, and its name shows on pointing at it.
function labeller(size) {
  const used = [];
  return (x, y, text, left) => {
    const w = text.length * size * .6, x0 = left ? x - w : x;
    if (used.some(u => x0 < u[0] + u[2] && x0 + w > u[0] && Math.abs(y - u[1]) < size * 1.1)) return false;
    return !!used.push([x0, y, w]);
  };
}

const xy = (az, el) => { const r = 225 * (90 - Math.max(0, el)) / 90; return [r * Math.sin(az * RAD), -r * Math.cos(az * RAD)]; };
function drawSky(now) {
  let h = '<circle r="225" fill="#0a1833" stroke="#3fa9e2" stroke-width="2"/>';
  for (const e of [30, 60]) { const r = 225 * (90 - e) / 90; h += `<circle r="${r}" fill="none" stroke="#2f5088"/><text x="5" y="${-r - 5}" font-size="13" fill="#9db4d6">${e}°</text>`; }
  h += '<path d="M-225 0H225M0-225V225" stroke="#203a66"/>';
  for (const [t, a] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]]) h += `<text x="${248 * Math.sin(a * RAD)}" y="${-248 * Math.cos(a * RAD) + 7}" text-anchor="middle" font-size="21" font-weight="700" class="compass">${t}</text>`;
  const halo = 'stroke="#0a1833" stroke-width="4" paint-order="stroke"';
  if (chosen && !chosen.fixed && !chosen.none && chosen.los > now) {
    const pts = [];
    for (let i = 0; i <= 60; i++) { const a = look(chosen.s.k, ob, chosen.aos + (chosen.los - chosen.aos) * i / 60); if (a) pts.push(xy(a.az, a.el).map(v => v.toFixed(1)).join(' ')); }
    h += `<path d="M${pts.join('L')}" fill="none" stroke="#ffb547" stroke-width="2.5" stroke-dasharray="2 6" stroke-linecap="round"/>`;
    for (const [t, a] of [[chosen.aos, chosen.azA], [chosen.los, chosen.azL]]) if (t > now) h += `<text x="${194 * Math.sin(a * RAD)}" y="${-194 * Math.cos(a * RAD) + 5}" text-anchor="middle" font-size="15" fill="#ffb547" ${halo}>${hm(t)}</text>`;
  }
  for (const [who, name, fill] of BODIES) {
    const a = look(body(who, now), ob, now);
    if (a.el <= 0) continue;
    const [x, y] = xy(a.az, a.el), left = x > 100;
    h += `<g><title>${name}</title>${marker(who, x, y, 9, fill)}<text x="${x + (left ? -18 : 18)}" y="${y + 5}" text-anchor="${left ? 'end' : 'start'}" font-size="15" fill="${fill}" ${halo}>${name}</text></g>`;
  }
  const free = labeller(15), order = sats.filter(wanted).sort((p, q) => (chosen?.s === q) - (chosen?.s === p));
  for (const s of order) {
    const a = look(s.k, ob, now);
    if (!a || a.el <= 0) continue;
    const [x, y] = xy(a.az, a.el), on = chosen && chosen.s === s, left = x > 100, label = free(x + (left ? -13 : 13), y, s.name, left);
    h += `<g class="sat" data-id="${s.id}"><title>${esc(s.name)}</title><circle cx="${x}" cy="${y}" r="20" fill="transparent"/><circle cx="${x}" cy="${y}" r="${on ? 9 : 6}" fill="${dot(s, true, on, now)}"/>${label ? `<text x="${x + (left ? -13 : 13)}" y="${y + 5}" text-anchor="${left ? 'end' : 'start'}" font-size="15" font-weight="${on ? 700 : 400}" fill="#fff" ${halo}>${esc(s.name)}</text>` : ''}</g>`;
  }
  $('sky').innerHTML = h;
}

// The world, longitude across and latitude down. A line that crosses the date line runs out to the
// edge of the map and starts again from the other edge at the same height.
const pathOf = pts => {
  let d = '', px = 0, py = 0;
  pts.forEach(([x, y], i) => {
    if (i && Math.abs(x - px) > 180) {
      const edge = px > 0 ? 180 : -180, f = (edge - px) / (x + 2 * edge - px), e = (py + (y - py) * f).toFixed(1);
      d += `L${edge} ${e}M${-edge} ${e}`;
    }
    d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
    px = x; py = y;
  });
  return d;
};
function footprint(p) {
  const r = Math.acos(6371 / (6371 + p.alt)), la = p.lat * RAD, lo = p.lon * RAD, pts = [];
  for (let i = 0; i <= 72; i++) {
    const b = i * 5 * RAD, y = Math.asin(Math.sin(la) * Math.cos(r) + Math.cos(la) * Math.sin(r) * Math.cos(b));
    let x = (lo + Math.atan2(Math.sin(b) * Math.sin(r) * Math.cos(la), Math.cos(r) - Math.sin(la) * Math.sin(y))) / RAD;
    if (i) x += 360 * Math.round((pts[i - 1][0] - x) / 360);
    pts.push([x, -y / RAD]);
  }
  const line = q => 'M' + q.map(v => v.map(n => n.toFixed(1)).join(' ')).join('L'), edge = line(pts), end = pts[72][0], start = pts[0][0];
  if (Math.abs(end - start) > 180) { const pole = p.lat > 0 ? -90 : 90; pts.push([end, pole], [start, pole]); }   // it covers a pole
  return { area: line(pts) + 'Z', edge };
}
function drawWorld(now) {
  const svg = $('world'), px = 360 / (svg.clientWidth || 600), halo = `stroke="#0a1833" stroke-width="${4 * px}" paint-order="stroke"`;
  let h = `<rect x="-180" y="-90" width="360" height="180" fill="#0a1833"/><path d="${LAND}" fill="#28508a"/><path d="M-180 0H180" stroke="#3a5f97" stroke-width="${px}"/>`;
  if (chosen) {
    const a = look(chosen.s.k, ob, now);
    if (a) {
      const f = footprint(subpoint(a.x, a.y, a.z));
      for (const dx of [-360, 0, 360]) h += `<path transform="translate(${dx})" d="${f.area}" fill="#ffb547" fill-opacity=".2"/><path transform="translate(${dx})" d="${f.edge}" fill="none" stroke="#ffb547" stroke-width="${1.5 * px}"/>`;
      if (!chosen.s.k.fixed) {
        // half an orbit behind, faint, and half ahead, bright, so the line runs through the satellite without a break
        // and its two loose ends are on the far side of the world
        const period = TAU / chosen.s.k.no * 6e4, half = sign => {
          const pts = [];
          for (let i = 0; i <= 180; i++) { const b = look(chosen.s.k, ob, now + sign * period * i / 360); if (b) { const q = subpoint(b.x, b.y, b.z); pts.push([q.lon, -q.lat]); } }
          return pathOf(pts);
        };
        for (const [sign, o] of [[-1, .45], [1, 1]]) h += `<path d="${half(sign)}" fill="none" stroke="#ffb547" stroke-opacity="${o}" stroke-width="${2 * px}" stroke-dasharray="${2 * px} ${5 * px}" stroke-linecap="round"/>`;
      }
    }
  }
  const x0 = place.lon, y0 = -place.lat, c = 7 * px;
  h += `<path d="M${x0 - c} ${y0}h${2 * c}M${x0} ${y0 - c}v${2 * c}" stroke="#fff" stroke-width="${2.5 * px}"/>`;
  for (const [who, name, fill] of BODIES) {
    const b = body(who, now), q = subpoint(b.x, b.y, b.z), left = q.lon > 110;
    h += `<g><title>${name} overhead here</title>${marker(who, q.lon, -q.lat, 6.5 * px, fill)}<text x="${q.lon + (left ? -13 : 13) * px}" y="${-q.lat + 5 * px}" text-anchor="${left ? 'end' : 'start'}" font-size="${14 * px}" fill="${fill}" ${halo}>${name}</text></g>`;
  }
  const dots = [], free = labeller(14 * px), order = sats.filter(wanted).sort((p, q) => (chosen?.s === q) - (chosen?.s === p));
  for (const s of order) {
    const a = look(s.k, ob, now); if (!a) continue;
    const q = subpoint(a.x, a.y, a.z), on = !!chosen && chosen.s === s, up = a.el > 0, left = q.lon > 110, y = -q.lat, colour = dot(s, up, on, now);
    const label = (on || colour === '#2fd6a3') && free(q.lon + (left ? -11 : 11) * px, y, s.name, left);
    dots.push([on ? 2 : up ? 1 : 0, `<g class="sat" data-id="${s.id}"><title>${esc(s.name)}</title><circle cx="${q.lon}" cy="${y}" r="${14 * px}" fill="transparent"/><circle cx="${q.lon}" cy="${y}" r="${(on ? 7 : 4.5) * px}" fill="${colour}"/>${label ? `<text x="${q.lon + (left ? -11 : 11) * px}" y="${y + 5 * px}" text-anchor="${left ? 'end' : 'start'}" font-size="${14 * px}" font-weight="${on ? 700 : 400}" fill="#fff" ${halo}>${esc(s.name)}</text>` : ''}</g>`]);
  }
  svg.innerHTML = h + dots.sort((a, b) => a[0] - b[0]).map(d => d[1]).join('');
}

// What it is: launch and country from SatNOGS, a few written by hand in about.js, and a link
const ROCKET = / rocket$/;
let aboutFor = '';
function drawAbout(now) {
  const s = chosen?.s, key = s ? `${s.id} ${heardAt} ${local} ${Math.floor(now / 6e4)}` : '';
  if (key === aboutFor) return;
  aboutFor = key;
  if (!s) { $('about').innerHTML = $('said').innerHTML = ''; return; }
  const a = s.about, w = ABOUT[s.id], bits = [];
  const when = a?.l ? new Date(a.l + '-15T00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }) : s.year || '';
  if (when) bits.push('Launched ' + when);
  if (a?.c) { try { const n = new Intl.DisplayNames(['en-GB'], { type: 'region' }); bits.push(a.c.split(',').map(c => n.of(c.trim())).join(' and ')); } catch { /* a code it does not know */ } }
  const r = fresh() && heard[s.id];
  const said = r ? Object.entries(r).map(([m, x]) => {
    const at = x.at ? Date.parse(x.at) : 0, n = (k, w) => `${k} ${w}${k === 1 ? '' : 's'}`;
    const day = at && new Date(at).toDateString() === new Date(now).toDateString() ? '' : at ? ', ' + new Date(at).toLocaleDateString('en-GB', { weekday: 'long', timeZone: local ? undefined : 'UTC' }) : '';
    return `<li>${m ? `<b>${esc(m)}</b>: ` : ''}${[x.h && 'heard, ' + n(x.h, 'report'), x.t && 'beacon or data only, ' + n(x.t, 'report'), x.n && 'not heard, ' + n(x.n, 'report')].filter(Boolean).join('; ')}${at ? `. Last heard ${hm(at)}${day}` : ''}</li>`;
  }).join('') : '';
  const link = w?.u ? [w.u, 'More about ' + s.name] : a?.s ? [`https://db.satnogs.org/satellite/${encodeURIComponent(a.s)}/`, `${s.name} on SatNOGS`] : null;
  $('about').innerHTML = (bits.length ? `<p class="facts">${esc(bits.join(' · '))}</p>` : '')
    + (w ? `<p>${esc(w.t)}</p>` : ROCKET.test(s.name) ? `<p>The spent upper stage of a ${esc(s.name)}, left in orbit after its launch.</p>` : '')
    + (link ? `<p><a href="${esc(link[0])}">${esc(link[1])}</a></p>` : '');
  $('said').innerHTML = said ? `<h2>Reports to AMSAT, last two days</h2><ul>${said}</ul>` : s.tx.some(t => t.ul) && fresh() ? '<p class="fine">Nobody has reported on this one to AMSAT in the last two days.</p>' : '';
}

function drawSat(now) {
  drawAbout(now);
  if (!chosen) { $('name').textContent = sats.length && !busy ? 'Nothing to show' : 'Loading…'; $('state').textContent = ''; $('big').innerHTML = $('freq').innerHTML = ''; return; }
  const s = chosen.s, a = look(s.k, ob, now);
  $('name').textContent = s.name;
  if (!a) { $('state').textContent = 'No position. This one has probably come down.'; $('big').innerHTML = $('freq').innerHTML = ''; return; }
  const up = a.el > 0, p = subpoint(a.x, a.y, a.z), c = chosen;
  $('state').textContent = c.eye ? (c.aos <= now ? `You can see it now, for another ${span(c.los - now)}.` : `Look for it in ${span(c.aos - now)}, at ${hm(c.aos)} in the ${comp(c.azA)}. Highest at ${hm(c.tca)}, ${c.max.toFixed(0)}° up.`) + (c.why ? ` It fades out in the ${comp(c.azL)} as it enters the Earth's shadow.` : '')
    : c.none ? 'No pass over you in the next 24 hours.' : c.fixed ? 'Always in the same place. Point a dish here and leave it.'
    : up && c.los > now && c.aos <= now ? `Up now. Sets in ${span(c.los - now)}, at ${hm(c.los)} in the ${comp(c.azL)}.`
    : c.aos > now ? `Rises in ${span(c.aos - now)}, at ${hm(c.aos)} in the ${comp(c.azA)}. Highest at ${hm(c.tca)}, ${c.max.toFixed(0)}° up.`
    : up ? 'Up now, on a low pass.' : 'Below your horizon.';
  $('big').innerHTML = [
    [Math.round(a.az) % 360 + '° ' + comp(a.az), 'direction, from true north'], [a.el.toFixed(0) + '°', up ? 'up from the horizon' : 'below the horizon'],
    [km(a.range), c.fixed ? 'away' : a.rr < 0 ? 'away, coming closer' : 'away, moving off'], [km(p.alt), `high, over ${Math.abs(p.lat).toFixed(0)}°${p.lat < 0 ? 'S' : 'N'} ${Math.abs(p.lon).toFixed(0)}°${p.lon < 0 ? 'W' : 'E'}`]
  ].map(([b, t]) => `<div><b>${b}</b><span>${t}</span></div>`).join('');
  const d = up ? a.rr / C_KMS : 0, tx = s.tx.slice().sort((x, y) => fits(y, filter) - fits(x, filter));
  $('freqhead').textContent = filter === 'eye' && !tx.length ? 'Nothing to tune' : c.fixed ? 'Frequencies' : up ? 'Frequencies, with Doppler shift now' : 'Frequencies';
  $('freq').innerHTML = tx.length ? '<thead><tr><th scope="col">Use</th><th scope="col">Listen, MHz</th><th scope="col">Send, MHz</th></tr></thead><tbody>' + tx.map(t => {
    const extra = [c.fixed ? '' : t.m, t.i ? 'inverting' : '', t.y ? 'entry last changed ' + t.y.split('-').reverse().join('/') : ''].filter(Boolean).join(', ');
    return `<tr><td class="use">${esc(t.n)}${extra ? `<small>${esc(extra)}</small>` : ''}</td><td><b>${band(t.dl, t.dh, 1 - d)}</b></td><td>${t.ul ? '<b>' + band(t.ul, t.uh, 1 + d) + '</b>' : 'none'}</td></tr>`;
  }).join('') + '</tbody>' : `<tbody><tr><td>${s.eye ? 'This one is just for looking at.' : 'No frequencies are listed for this one.'}</td></tr></tbody>`;
}

function tick() {
  const now = Date.now();
  $('clock').textContent = parts(now).map(two).join(':') + (local ? ' local' : ' UTC');
  if (chosen && chosen.los <= now) { chosen = (pinned && list.find(p => p.s === chosen.s && p.los > now)) || next(now); lastDraw = 0; }
  (world ? drawWorld : drawSky)(now); drawBodies(now); drawSat(now);
  if (!busy && list.length && now - lastDraw > 15000 && !$('rows').contains(document.activeElement)) drawRows();
  if (fetched) {
    const old = now - fetched, d = Math.floor(old / DAY);
    $('age').textContent = `Orbits updated ${d ? `${d} day${d > 1 ? 's' : ''}` : rough(old)} ago.`;
    $('old').hidden = old < 4 * DAY;
    $('heardage').textContent = heardAt ? (fresh() ? `Reports updated ${rough(now - heardAt)} ago.` : 'The reports are over a day old, so they are hidden.') : '';
  }
  if (!busy && lastList && now - lastList > HOUR / 2) findPasses();
}

function choose(p) { chosen = p; pinned = true; drawRows(); tick(); }
$('rows').addEventListener('click', e => { const r = e.target.closest('tr[data-i]'); if (r) { const i = +r.dataset.i; choose(list[i]); if (matchMedia('(max-width: 767px)').matches) $('view').scrollIntoView({ block: 'start' }); else $('rows').querySelector(`tr[data-i="${i}"] button`)?.focus({ preventScroll: true }); } });
$('view').addEventListener('click', e => {
  const g = e.target.closest('.sat'); if (!g) return;
  const s = sats.find(x => x.id === +g.dataset.id), now = Date.now(), p = list.find(x => x.s === s && x.los > now) || (s.k.fixed ? null : passes(s.k, ob, now, now + DAY, 0)[0]) || { none: true, aos: Infinity, los: Infinity };
  choose(p.s ? p : { s, ...p });
});

const pressed = (sel, on) => document.querySelectorAll(sel).forEach(b => b.setAttribute('aria-pressed', on(b)));
function show() {
  pressed('#sat [data-f]', b => b.dataset.f === filter);
  pressed('#sat [data-tz]', b => (b.dataset.tz === 'local') === local);
  document.getElementById('sat').dataset.look = light ? 'light' : 'dark';
  pressed('#sat [data-set-look]', b => (b.dataset.setLook === 'light') === light);
  pressed('#sat [data-v]', b => (b.dataset.v === 'world') === world);
  $('sky').toggleAttribute('hidden', world); $('world').toggleAttribute('hidden', !world); $('key').hidden = !world;
  document.querySelectorAll('#sat [data-note]').forEach(p => { p.hidden = p.dataset.note !== filter; });
  $('where-now').textContent = place.example ? 'Showing central London. Set your own location for your sky.' : `Showing your location, in square ${locator4(place.lat, place.lon)}.`;
  $('forget').hidden = !!place.example;
  $('lately').setAttribute('aria-pressed', lately); $('lately').hidden = $('marks').hidden = !REPORTED.has(filter);
}
document.querySelectorAll('#sat [data-f]').forEach(b => b.addEventListener('click', () => { filter = b.dataset.f; store.set('filter', filter); pinned = false; show(); findPasses(); }));
document.querySelectorAll('#sat [data-set-look]').forEach(b => b.addEventListener('click', () => { light = b.dataset.setLook === 'light'; store.set('light', light); show(); }));
document.querySelectorAll('#sat [data-v]').forEach(b => b.addEventListener('click', () => { world = b.dataset.v === 'world'; store.set('world', world); show(); tick(); }));
document.querySelectorAll('#sat [data-tz]').forEach(b => b.addEventListener('click', () => { local = b.dataset.tz === 'local'; store.set('local', local); show(); drawRows(); tick(); }));
$('lately').addEventListener('click', () => { lately = !lately; store.set('lately', lately); pinned = false; show(); findPasses(); });
$('minel').value = String(minEl);
$('minel').addEventListener('change', e => { minEl = +e.target.value; store.set('minel', minEl); findPasses(); });

function setPlace(p) {
  place = p; ob = observer(p.lat, p.lon, p.h);
  if (p.example) store.del('place'); else store.set('place', p);
  list = []; chosen = null; pinned = false; show(); tick(); findPasses();
}
const say = t => { $('bad').textContent = t; };
$('form').addEventListener('submit', e => {
  e.preventDefault();
  const p = parseLocation($('where').value), h = Number($('hgt').value.trim() || 0);
  if (!p) return say('That is not a latitude and longitude, or a locator. Try something like 51.51, -0.13 or IO91WM.');
  if (p.coarse) return say('Please use at least six characters of your locator.');
  if (!isFinite(h) || h < -450 || h > 9000) return say('Please give the height in metres.');
  say(''); $('place').open = false;
  setPlace({ lat: p.lat, lon: p.lon, h, text: $('where').value.trim() });
});
$('device').addEventListener('click', () => {
  if (!navigator.geolocation) return say('This browser cannot give a location. Please type it instead.');
  say('Asking your device…');
  navigator.geolocation.getCurrentPosition(g => {
    const { latitude: lat, longitude: lon, altitude } = g.coords, h = Math.round(altitude ?? 20);
    $('where').value = `${lat.toFixed(4)}, ${lon.toFixed(4)}`; $('hgt').value = h;
    say(''); $('place').open = false;
    setPlace({ lat, lon, h, text: $('where').value });
  }, () => say('Your device did not give a location. Please type it instead.'), { timeout: 20000, maximumAge: 6e5 });
});
$('forget').addEventListener('click', () => { $('where').value = ''; $('hgt').value = '20'; say('Forgotten. Showing central London.'); setPlace(LONDON); });

ob = observer(place.lat, place.lon, place.h);
if (!place.example) { $('where').value = place.text; $('hgt').value = place.h; }
$('place').open = !!place.example;
show(); tick(); load();
setInterval(tick, 1000); setInterval(load, HOUR);
})();
