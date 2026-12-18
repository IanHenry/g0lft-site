// Fetches the orbits and frequencies behind apps/satellites and writes them as two small files.
//
//   node tools/satellite_data.js apps/satellites/data               fetch what is due
//   node tools/satellite_data.js apps/satellites/data --keep DIR    use the live site's copy in DIR if it is newer
//
// CelesTrak asks for one download per update and for sites to share a cached copy, so visitors read this
// copy and never call CelesTrak themselves. AMSAT asks the same for its reports of what has been heard. Orbits are
// fetched if the copy is over 11 hours old, frequencies if over 6 days, AMSAT's reports every time. Any bad answer about the main list stops the run with the old files untouched.
// The few satellites outside CelesTrak's amateur list are asked for one at a time, because the big "active"
// list is refused to any address that has had it since the last update, and GitHub's addresses are shared.
// At the first refusal it stops asking and keeps the orbits it already had for the rest.
const fs = require('fs'), path = require('path');
const { core } = require('./satellite_check.js');
const dir = process.argv[2];
const read = f => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return null; } };
const write = (f, o) => { const t = path.join(dir, f + '.tmp'); fs.writeFileSync(t, JSON.stringify(o) + '\n'); fs.renameSync(t, path.join(dir, f)); };
const hours = o => o ? (Date.now() - Date.parse(o.fetched)) / 36e5 : Infinity;
async function get(url, headers = {}) {
  const r = await fetch(url, { headers, signal: AbortSignal.timeout(90000), redirect: 'error' });
  if (r.status !== 200) throw Object.assign(new Error(`${new URL(url).host} answered ${r.status}`), { status: r.status });
  return r.text();
}

// Raise this when the choice of satellites or fields changes, so the old frequency list is replaced at once.
const RULES = 4;
const KEEP = ['MEAN_MOTION', 'ECCENTRICITY', 'INCLINATION', 'RA_OF_ASC_NODE', 'ARG_OF_PERICENTER', 'MEAN_ANOMALY', 'BSTAR'];
async function elements(query) {
  const [head, ...rows] = (await get(`https://celestrak.org/NORAD/elements/gp.php?${query}&FORMAT=csv`)).trim().split(/\r?\n/).map(l => l.split(','));
  return rows.map(r => {
    const o = Object.fromEntries(head.map((h, i) => [h, r[i]])), g = { NORAD_CAT_ID: +o.NORAD_CAT_ID, YEAR: +o.OBJECT_ID.slice(0, 4), OBJECT_NAME: /^object /i.test(o.OBJECT_NAME) ? o.OBJECT_ID : o.OBJECT_NAME, EPOCH: o.EPOCH };
    for (const k of KEEP) g[k] = Number(o[k]);
    return g;
  });
}
async function others(ids, listed) {
  const last = read('orbits.json'), old = new Map((last?.gp || []).map(g => [g.NORAD_CAT_ID, g])), out = [];
  // a 404 means no orbit is published, usually because it has come down: not asked again until the next frequency list
  const none = new Set(last && Date.parse(last.fetched) > Date.parse(listed) ? last.none : []);
  let refused = '';
  for (const id of ids) {
    let g = null;
    if (none.has(id)) continue;
    if (!refused) {
      try { g = (await elements(`CATNR=${id}`)).find(x => x.NORAD_CAT_ID === id && sound(x)); } catch (e) { if (e.status === 404) none.add(id); else refused = e.message; }
      await new Promise(r => setTimeout(r, 250));
    }
    if (none.has(id)) continue;
    g ??= old.get(id);
    if (g && Date.now() - Date.parse(g.EPOCH + 'Z') < 14 * 864e5) out.push(g);
  }
  if (refused) console.log(`::warning::${refused} part way through the extra satellites, so older orbits were kept for the rest`);
  return { out, none: [...none] };
}
const sound = g => g.NORAD_CAT_ID && g.OBJECT_NAME && isFinite(Date.parse(g.EPOCH + 'Z')) && KEEP.every(k => isFinite(g[k]));

const HAM = [[28e6, 29.7e6], [144e6, 146e6], [430e6, 440e6], [2400e6, 2450e6], [5830e6, 5850e6], [10450e6, 10500e6]];
const ham = f => HAM.some(([a, b]) => f >= a && f <= b), VOICE = /^(FM|FMN|USB|LSB|SSB)$/;
// Pictures from weather satellites, on 137 MHz or near 1.7 GHz. Meteor-M 2 (40069) failed in 2022 but is still listed.
const WEATHER = /^(meteor|metop|goes|fengyun|elektro|geo-kompsat|himawari|meteosat)/i, PICTURES = /LRPT|HRPT|LRIT|HRIT|XRIT|VISSR|GRB/i;
const weather = (t, name) => WEATHER.test(name) && t.norad_cat_id !== 40069 && PICTURES.test(`${t.mode} ${t.description}`) && !/IQ recording/i.test(t.description) && t.downlink_low !== 137912500
  && (t.downlink_low >= 137e6 && t.downlink_low < 138e6 || t.downlink_low >= 1670e6 && t.downlink_low < 1710e6);
// Left out everywhere: satellites that are, or may be, military
const MILITARY = /^(COSMOS|USA|YAOGAN|HELIOS|SHIJIAN|COSMO-SKYMED|DMSP|NOSS)\b/i;
// SatNOGS numbers from 98000 to 99999 are stand-ins. Where it knows the real one it gives it as norad_follow_id;
// where it does not, there is no orbit to look up.
const catalogued = id => id < 98000 || id > 99999;

// What people have heard, from AMSAT, who ask clients to say who they are. Counts only: no callsigns or locators kept.
const AMSAT = 'https://status.amsat.org/api/v1/', WHO = { 'User-Agent': 'SatellitesOverhead/1.0 (+https://g0lft.org/apps/satellites/)' };
const plain = s => s.toUpperCase().replace(/[^A-Z0-9]/g, ''), base = s => s.replace(/[ _]?\[.*/, ''), HOURS = 48;
async function amsatList() {
  try { return JSON.parse(await get(AMSAT + 'catalog.php', WHO)).data.map(x => ({ name: x.name, id: x.norad_cat_id })); }
  catch (e) { console.log(`::warning::${e.message} for AMSAT's list, so its satellites were not refreshed`); return null; }
}
async function reports(list, alias) {
  if (!list) return;
  try {
    const rows = JSON.parse(await get(`${AMSAT}summary.php?hours=${HOURS}`, WHO)).data, ids = new Map(list.map(x => [x.name, x.id])), sats = {};
    if (!Array.isArray(rows)) throw new Error('AMSAT answered with something else');
    for (const r of rows) {
      const id = ids.get(r.name) || alias[plain(base(r.name))];
      if (!id) continue;
      const modes = sats[id] ??= {}, m = modes[(r.name.match(/\[(.*)\]/)?.[1] || '').replace(/_/g, ' ')] ??= { h: 0, t: 0, n: 0 };
      const k = { Heard: 'h', 'Crew Active': 'h', 'Telemetry Only': 't', 'Not Heard': 'n' }[r.report];
      if (!k) continue;
      m[k] += r.report_count;
      if (k !== 'n' && !(m.at > r.latest_observation_time)) m.at = r.latest_observation_time;
    }
    write('status.json', { source: 'AMSAT, https://status.amsat.org', licence: 'CC BY 4.0, https://creativecommons.org/licenses/by/4.0/', fetched: new Date().toISOString(), hours: HOURS, sats });
    console.log(`AMSAT reports: ${Object.keys(sats).length} satellites in ${HOURS} hours`);
  } catch (e) { console.log(`::warning::${e.message} for AMSAT's reports, so the last ones were kept`); }
}

async function frequencies(amateur, list) {
  const old = read('transmitters.json');
  if (hours(old) < 24 * 6 && old.rules === RULES) { console.log('frequencies: copy is under 6 days old, kept'); return old; }
  const all = JSON.parse(await get('https://db.satnogs.org/api/transmitters/?status=active&format=json'));
  const sats = JSON.parse(await get('https://db.satnogs.org/api/satellites/?format=json'));
  if (!Array.isArray(all) || all.length < 500 || !Array.isArray(sats) || sats.length < 500) throw new Error('SatNOGS lists look wrong');
  const named = new Map(sats.map(s => [s.norad_cat_id, s.name])), ids = new Set(amateur.map(g => g.NORAD_CAT_ID)), tx = {}, names = {}, about = {}, alias = {}, amsat = {};
  // AMSAT's names without a number are looked up among SatNOGS's names
  const called = new Map();
  for (const s of sats) {
    const id = catalogued(s.norad_cat_id) ? s.norad_cat_id : s.norad_follow_id;
    if (id) for (const n of [s.name, ...(s.names || '').split(/[\r\n,;|]+/)]) if (plain(n) && !called.has(plain(n))) called.set(plain(n), id);
  }
  for (const x of list || []) {
    const id = x.id || called.get(plain(base(x.name)));
    if (id) { ids.add(id); alias[plain(base(x.name))] = id; amsat[id] ??= base(x.name).replace(/_/g, ' '); }
  }
  if (!list && old) { Object.assign(alias, old.alias); Object.assign(amsat, old.amsat); Object.values(alias).forEach(id => ids.add(id)); }
  for (const t of all) {
    const own = t.norad_cat_id, id = catalogued(own) ? own : t.norad_follow_id || own, name = named.get(own) || named.get(id) || '', lora = /lora/i.test(t.mode || '') && t.downlink_low >= 430e6 && t.downlink_low <= 440e6 && catalogued(id);
    const wx = catalogued(id) && weather(t, name), micro = catalogued(id) && ham(t.downlink_low) && t.downlink_low >= 2400e6;
    // left out: other bands, entries for Region 2 only, one observer's remeasured duplicates, military satellites
    if (!(ids.has(id) || lora || wx || micro) || !t.alive || !(ham(t.downlink_low) || wx) || /\bR2\b|PE0SAT/.test(t.description) || MILITARY.test(name)) continue;
    const ul = ham(t.uplink_low) ? t.uplink_low : 0, r = { n: t.description.replace(/transpoder/gi, 'transponder'), m: t.mode || '', dl: t.downlink_low };
    if (t.downlink_high > t.downlink_low) r.dh = t.downlink_high;
    if (ul) { r.ul = ul; if (t.uplink_high > ul) r.uh = t.uplink_high; if (VOICE.test(r.m)) r.v = 1; }
    if (t.invert && r.dh) r.i = 1;
    if (lora) r.l = 1;
    if (wx) r.w = 1;
    if (micro) r.u = 1;
    if (lora || wx || micro && own !== 43700) r.y = t.updated.slice(0, 7);
    if (name && !/^object /i.test(name)) names[id] = name;
    const list = tx[id] ??= [];
    if (!list.some(x => x.dl === r.dl && x.ul === r.ul && x.n === r.n || wx && Math.abs(x.dl - r.dl) < 2e4)) list.push(r);
  }
  if (Object.keys(tx).length < 30) throw new Error('too few satellites with frequencies');
  for (const k in tx) tx[k].sort((a, b) => (b.v || 0) - (a.v || 0) || !!b.ul - !!a.ul || a.dl - b.dl);
  for (const s of sats) {
    const id = tx[s.norad_cat_id] ? s.norad_cat_id : s.norad_follow_id;
    if (tx[id] && !about[id]) about[id] = { s: s.sat_id, l: (s.launched || '').slice(0, 7), c: s.countries || '' };
  }
  const out = { rules: RULES, source: 'SatNOGS DB contributors, https://db.satnogs.org', licence: 'CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/', changes: 'Amateur bands and weather pictures only, with fields shortened', fetched: new Date().toISOString(), names, about, alias, amsat, tx };
  console.log(`frequencies: ${Object.keys(tx).length} satellites: ${[['l', 'LoRa'], ['w', 'weather'], ['u', 'microwave']].map(([f, n]) => Object.values(tx).filter(l => l.some(t => t[f])).length + ' ' + n).join(', ')}`);
  return out;
}

async function main() {
  const list = await amsatList();
  try { await orbits(list); } finally { await reports(list, read('transmitters.json')?.alias || {}); }
}
async function orbits(list) {
  const last = read('orbits.json');
  if (hours(last) < 11) return console.log('orbits: copy is under 11 hours old, kept');
  const amateur = await elements('GROUP=amateur');
  // the ones bright enough to see; if refused, the last list is used again
  let bright;
  try { bright = (await elements('GROUP=visual')).filter(g => sound(g) && !MILITARY.test(g.OBJECT_NAME)); } catch (e) {
    console.log(`::warning::${e.message} for the bright list, so the last one was kept`);
    bright = (last?.gp || []).filter(g => last.eye?.includes(g.NORAD_CAT_ID));
  }
  const tx = await frequencies(amateur, list);
  const had = new Set(amateur.map(g => g.NORAD_CAT_ID)), known = amateur.concat(bright.filter(g => !had.has(g.NORAD_CAT_ID)));
  const have = new Set(known.map(g => g.NORAD_CAT_ID)), want = Object.keys(tx.tx).map(Number).filter(id => !have.has(id));
  if (want.length > 130) throw new Error(`${want.length} extra satellites is more than expected`);
  const extra = await others(want, tx.fetched), gp = known.concat(extra.out);
  for (const g of gp) if (!have.has(g.NORAD_CAT_ID) && tx.names[g.NORAD_CAT_ID]) g.OBJECT_NAME = tx.names[g.NORAD_CAT_ID];
  const C = core(), now = Date.now(), iss = gp.find(g => g.NORAD_CAT_ID === 25544), bad = gp.filter(g => !sound(g));
  if (amateur.length < 40 || bad.length || !iss) throw new Error(`orbit list looks wrong: ${gp.length} satellites, ${bad.length} bad rows, ISS ${iss ? 'present' : 'missing'}`);
  const a = C.look(C.sgp4init(iss), C.observer(51.5, 0, 0), now), alt = a && C.subpoint(a.x, a.y, a.z).alt;
  if (!(alt > 300 && alt < 500) || now - Date.parse(iss.EPOCH + 'Z') > 7 * 864e5) throw new Error(`ISS orbit looks wrong: height ${alt} km, dated ${iss.EPOCH}`);
  write('transmitters.json', tx);
  write('orbits.json', { source: 'CelesTrak, https://celestrak.org', fetched: new Date(now).toISOString(), none: extra.none, eye: bright.map(g => g.NORAD_CAT_ID), gp });
  console.log(`orbits: ${gp.length} satellites, ${amateur.length} amateur, ${bright.length} bright, ${extra.out.length} asked for singly`);
}
// On a publish, main carries an older copy than the live site, unless the rules have moved on.
function keep(live) {
  const at = f => { try { return JSON.parse(fs.readFileSync(path.join(live, f), 'utf8')); } catch { return null; } };
  const t = at('transmitters.json'), o = at('orbits.json');
  if (!t || !o || t.rules !== RULES || hours(o) > hours(read('orbits.json'))) return console.log('using the copy on main');
  write('transmitters.json', t); write('orbits.json', o);
  console.log(`using the live copy, fetched ${o.fetched}`);
}
function keepReports(live) {
  try { const s = JSON.parse(fs.readFileSync(path.join(live, 'status.json'), 'utf8')); if (hours(s) < hours(read('status.json'))) write('status.json', s); } catch { /* none on the live site yet */ }
}
if (process.argv[3] === '--keep') { keep(process.argv[4]); keepReports(process.argv[4]); }
else main().catch(e => { console.error('STOPPED: ' + e.message); process.exitCode = 1; });
