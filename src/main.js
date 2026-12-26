import './style.css';
import * as store from './store.js'; import * as M from './map.js'; import * as G from './geo.js';
import { sunTimes, clock, ymdOf, moon } from './sun.js'; import { weather, age } from './weather.js';
import { evaluate, search, LABEL } from './rules.js'; import { totals, hoursOf, seenIn, seasonYear } from './stats.js';
import * as T from './tiles.js'; import { $, esc, link, toast, sheet, closeSheet, chips, bind, field, num, pick, note } from './ui.js';

const HOME = [-89.4, 38.75], WARN_YARDS = 100;
const st = { tab: 'map', pos: null, follow: true, hunt: null, pins: [], wx: null, find: { activity: 'deer_archery', weapon: '', day: '', sort: 'near' }, set: { base: 'sat', hills: false, sound: false, path: false, look: 'auto', wind: '' }, tool: null, scentAt: null };
const doing = () => st.hunt?.activity || st.find.activity;
let sites = [], seasons, me, zone = '', audio;
const today = () => ymdOf(new Date()), here = () => st.pos?.at || null, siteOf = id => sites.find(s => s.id === id);
const PIN = { stand: ['Stand', 'S'], blind: ['Blind', 'B'], camera: ['Camera', 'C'], sign: ['Sign', '!'], parking: ['Parking', 'P'], depth: ['Water depth', 'W'], crops: ['Crops', 'G'], other: ['Other', '•'] };
const ANIMALS = ['Buck', 'Doe', 'Fawn', 'Turkey', 'Duck', 'Goose', 'Squirrel', 'Rabbit', 'Coyote', 'Raccoon', 'Fox', 'Bobcat', 'Dove', 'Quail', 'Pheasant', 'Other'];
const day = d => new Date(d + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const wxText = w => w ? `${w.wind} ${w.speed} mph, ${w.temp}°` : '';
const saveSet = () => store.save('set', st.set), saveHunt = h => { h.edited = Date.now(); return store.put('hunts', h).catch(() => toast('Could not save. Your phone may be out of space.')); };
const windNow = () => st.set.wind ? G.fromCompass(st.set.wind) : st.wx?.from ?? null;

// ---------- look ----------
function look() {
  let dim = st.set.look === 'dim';
  if (st.set.look === 'auto') { const s = sunTimes(today(), here() || HOME), n = Date.now(); dim = n < s.rise || n > s.set; }
  document.documentElement.dataset.look = dim ? 'dim' : 'bright'; $('meta[name=theme-color]').content = dim ? '#0d100e' : '#1d2b24';
}
// ---------- map screen ----------
const ICON = { me: '<path d="M12 3v3m0 12v3M3 12h3m12 0h3"/><circle cx="12" cy="12" r="5.5"/>', layers: '<path d="m12 3 9 5-9 5-9-5 9-5zM3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5"/>', wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 13h16a3 3 0 1 1-3 3M3 17h7"/>', rule: '<path d="m3 16 13-13 5 5L8 21zM8 11l2 2m1-5 2 2m1-5 2 2"/>' };
function tools() { $('#tools').innerHTML = [['me', 'Go to my location', st.follow && st.pos], ['layers', 'Map layers and saved maps'], ['wind', 'Wind and scent', !!st.scentAt], ['rule', 'Measure distance', st.tool === 'measure']].map(([k, t, on]) => `<button class="round ${on ? 'on' : ''}" data-tool="${k}" aria-label="${t}"><svg class="ico" viewBox="0 0 24 24">${ICON[k]}</svg></button>`).join(''); }
function banner() {
  const top = $('#top'); if (st.tab !== 'map') { top.innerHTML = ''; return; }
  if (st.tool === 'measure') { top.innerHTML = `<div class="where"><b>${measured()}</b><span>Tap the map to add points. Tap the ruler to finish.</span></div>`; return; }
  let html; const at = here(), s = sunTimes(today(), at || HOME), light = Date.now() < s.set ? `Sunrise ${clock(s.rise)}, sunset ${clock(s.set)}` : `Sunset was ${clock(s.set)}`;
  if (!at) html = `<button class="where" data-act="locate"><b>Beefcake</b><span>${st.gps === 'denied' ? 'Location is off. Tap to see how to turn it on.' : 'Finding your location…'}</span></button>`;
  else {
    const { unit, near } = M.locate(at), site = unit && siteOf(unit.properties.site), yd = near / G.YARD, no = unit?.properties.hunt === 'N', close = near < WARN_YARDS * G.YARD;
    const act = doing(), off = unit && !no && M.codeFor(unit, act) === 'n', what = seasons.activities[act].name.toLowerCase();
    const name = site ? site.name : 'Not on mapped public land', cls = no || (!unit && st.wasIn) ? 'out' : close || off ? 'warn' : '', u = unit?.properties;
    const line = no ? `No hunting${u.unit ? ` in ${u.unit}` : ' in this area'}` : close ? `${Math.round(yd)} yards from the edge of hunting land` : off ? `${u.unit || 'This unit'}: no ${what}` : u?.unit ? `${u.unit}. ${light}` : light; st.unitHere = unit;
    html = `<button class="where ${cls}" ${site ? `data-site="${site.id}" data-spot` : ''}><b>${esc(name)}</b><span>${esc(line)}</span></button>`;
    const z = cls + (unit ? unit.properties.site + unit.properties.unit : ''); if (cls && z !== zone) alarm(cls); zone = z; if (unit) st.wasIn = true; else if (near === Infinity) st.wasIn = false;
  }
  if (st.wx) html += `<button class="where" data-tool="wind" style="padding:6px 13px"><span>Wind ${esc(wxText(st.wx))}${Date.now() - st.wx.got > 36e5 * 2 ? `, forecast from ${age(st.wx.got)}` : ''}</span></button>`;
  top.innerHTML = html;
}
function alarm(kind) { if (!st.set.sound || !audio) return; audio.resume?.(); [0, .28, .56].slice(0, kind === 'out' ? 3 : 2).forEach(t => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = kind === 'out' ? 880 : 620; g.gain.value = .25; o.connect(g).connect(audio.destination); o.start(audio.currentTime + t); o.stop(audio.currentTime + t + .18); }); }
function dock() {
  const d = $('#dock'); d.hidden = st.tab !== 'map'; if (d.hidden) { d.innerHTML = ''; return; }
  if (!st.hunt) { d.innerHTML = '<button class="go" data-act="start">Start hunt</button><button class="round" style="width:60px;height:60px;border-radius:16px" data-act="pin" aria-label="Drop a pin at my location"><svg class="ico" viewBox="0 0 24 24"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.300"/></svg></button>'; return; }
  const h = st.hunt, n = a => h.seen.filter(s => s.a === a).reduce((x, s) => x + s.n, 0), q = quickList();
  d.innerHTML = `<div class="live"><header><b id="clock">${span(h)}</b><span>${seenIn(h)} seen${h.harvests.length ? `, ${h.harvests.length} taken` : ''}</span></header><div class="quick">${q.map(a => `<button data-see="${a}">${a}<i>${n(a)}</i></button>`).join('')}<button data-act="more">Other<i>+</i></button></div><div class="row"><button class="btn" data-act="harvest">Harvest</button><button class="btn" data-act="details">Details</button><button class="btn dark" data-act="end">End hunt</button></div></div>`;
}
const span = h => { const m = Math.floor(hoursOf(h) * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
const quickList = () => { const g = seasons.activities[st.hunt?.activity || st.find.activity]?.group; return { Waterfowl: ['Duck', 'Goose', 'Coyote'], Turkey: ['Turkey', 'Buck', 'Doe'], 'Small game': ['Squirrel', 'Rabbit', 'Dove'], Furbearers: ['Coyote', 'Raccoon', 'Fox'] }[g] || ['Buck', 'Doe', 'Turkey']; };

function scent() { const w = windNow(); if (!st.scentAt || w == null) { M.draw('scent', []); return; } M.draw('scent', [{ type: 'Polygon', coordinates: [G.scentCone(st.scentAt, w)] }]); }
const measured = () => { const p = st.points || []; let d = 0; for (let i = 1; i < p.length; i++) d += G.distance(p[i - 1], p[i]); return p.length > 1 ? G.prettyDistance(d) : 'Measure distance'; };
function drawTool() { const p = st.points || [], g = p.map(c => ({ type: 'Point', coordinates: c })); if (p.length > 1) g.push({ type: 'LineString', coordinates: p }); if (st.rings) for (const y of [20, 30, 40]) g.push({ type: 'LineString', coordinates: G.circle(st.rings, y * G.YARD) }); M.draw('tool', g); }
let pinMarks = [];
function drawPins() { pinMarks.forEach(m => m.remove()); pinMarks = st.pins.map(p => { const b = document.createElement('button'); b.className = 'pin'; b.style.border = '3px solid #fff'; b.setAttribute('aria-label', p.name || PIN[p.type][0]); b.innerHTML = `<span>${PIN[p.type][1]}</span>`; const w = document.createElement('div'); w.append(b); b.onclick = e => { e.stopPropagation(); pinSheet(p); }; return M.marker(w, p.at, 'bottom'); }); }
function drawPath() { M.draw('path', st.hunt?.path?.length > 1 ? [{ type: 'LineString', coordinates: st.hunt.path }] : []); }

function gps() {
  if (!navigator.geolocation) { st.gps = 'denied'; return banner(); }
  if (st.watch != null) navigator.geolocation.clearWatch(st.watch);
  st.watch = navigator.geolocation.watchPosition(p => {
    const first = !st.pos; st.gps = 'ok'; st.pos = { at: [p.coords.longitude, p.coords.latitude], acc: p.coords.accuracy, t: Date.now() };
    if (!me) { const e = document.createElement('div'); e.className = 'me'; me = M.marker(e, st.pos.at); } else me.setLngLat(st.pos.at);
    if (first) { M.map.jumpTo({ center: st.pos.at, zoom: 14 }); refreshWx(); look(); if (st.tab === 'find') find(); } else if (st.follow && st.tab === 'map') M.map.easeTo({ center: st.pos.at, duration: 400 });
    if (st.hunt && st.set.path && st.pos.acc < 40) { const q = st.hunt.path ||= []; if (!q.length || G.distance(q[q.length - 1], st.pos.at) > 8) { q.push(st.pos.at.map(v => +v.toFixed(6))); saveHunt(st.hunt); drawPath(); } }
    banner(); if (first) tools();
  }, e => { if (e.code === 1) { st.gps = 'denied'; if (!st.pos) banner(); } }, { enableHighAccuracy: true, maximumAge: 4000, timeout: 30000 });
}
async function refreshWx(fresh) { const w = await weather(here() || M.map.getCenter().toArray(), { fresh }).catch(() => null); st.wx = w; if (st.hunt && !st.hunt.weather && w) { st.hunt.weather = { temp: w.temp, wind: w.wind, speed: w.speed, sky: w.sky }; saveHunt(st.hunt); } banner(); scent(); return w; }
let lock; async function awake(on) { try { if (on && !lock && document.visibilityState === 'visible') { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } if (!on) { await lock?.release(); lock = null; } } catch { /* not supported on this phone */ } }

// ---------- hunts ----------
async function startHunt(pin) {
  if (st.hunt) return; const at = pin?.at || here(), loc = at && M.locate(at);
  const h = { id: store.uid(), start: Date.now(), end: null, at, activity: st.find.activity, site: loc?.unit?.properties.site || null, unit: loc?.unit?.properties.unit || null, stand: pin?.name || '', seen: [], harvests: [], path: [], moon: moon().name, photos: [] };
  M.showActivity(h.activity); if (st.wx) h.weather = { temp: st.wx.temp, wind: st.wx.wind, speed: st.wx.speed, sky: st.wx.sky };
  st.hunt = h; await saveHunt(h); await store.save('active', h.id); dock(); toast('Hunt started. Good luck!'); refreshWx(); if (st.set.awake) awake(true);
}
async function endHunt() { const h = st.hunt; if (!h) return; h.end = Date.now(); await saveHunt(h); await store.save('active', null); st.hunt = null; awake(false); dock(); M.draw('path', []); huntSheet(h, true); }
async function see(a, n = 1, dir = '') { const h = st.hunt, s = { id: store.uid(), a, n, dir, t: Date.now(), at: here() }; h.seen.push(s); await saveHunt(h); dock(); toast(`${n} ${a.toLowerCase()} logged`, async () => { h.seen = h.seen.filter(x => x !== s); await saveHunt(h); dock(); }); }
function moreSheet() {
  const x = { a: 'Buck', n: 1, dir: '' }, s = sheet('Log an animal', `${chips('a', ANIMALS.map(a => [a, a]), 'Buck', true)}<label>How many</label><div class="row" style="align-items:center"><button class="btn" data-n="-1" aria-label="One less">−</button><b id="cnt" style="font-size:30px;min-width:64px;text-align:center">1</b><button class="btn" data-n="1" aria-label="One more">+</button><button class="btn" data-n="5">+5</button></div><label>Moving toward (optional)</label>${chips('dir', ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].map(d => [d, d]), '')}<div class="row"><button class="btn main" data-ok>Log it</button></div>`);
  bind(s, x, () => {}); s.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { x.n = Math.max(1, x.n + +b.dataset.n); $('#cnt').textContent = x.n; }); s.querySelector('[data-ok]').onclick = () => { closeSheet(); see(x.a, x.n, x.dir); };
}
const group = h => /^(Buck|Doe|Fawn)$/.test(h.animal) ? 'deer' : /^(Duck|Goose)$/.test(h.animal) ? 'duck' : 'other';
function harvestSheet(h, v, back) {
  const isNew = !v; v ||= { id: store.uid(), animal: quickList()[0], t: Date.now(), at: here() }; if (isNew) h.harvests.push(v); const keep = () => { saveHunt(h); dock(); }; keep();
  const body = () => `${chips('animal', ANIMALS.map(a => [a, a]), v.animal, true)}<div class="two">${pick('weapon', 'Weapon', ['Shotgun', 'Bow', 'Crossbow', 'Muzzleloader', 'Rimfire', 'Trap'], v.weapon)}${num('yards', 'Shot distance (yards)', v.yards)}</div>
  ${group(v) === 'deer' ? `<h3>Deer details</h3><div class="two">${num('points', 'Points', v.points)}${num('score', 'Score', v.score)}${num('weight', 'Weight (lb)', v.weight)}${field('age', 'Age', v.age)}</div>` : ''}
  ${group(v) === 'duck' ? `<h3>Bird details</h3><div class="two">${field('kind', 'Species', v.kind)}${num('count', 'How many', v.count)}${field('band', 'Band number', v.band)}${field('sex', 'Drake or hen', v.sex)}</div>` : ''}
  <h3>Shot and recovery</h3><div class="two">${field('hit', 'Shot placement', v.hit)}${num('track', 'Tracked (yards)', v.track)}</div>${pick('found', 'Recovered', ['Yes', 'No', 'Still looking'], v.found)}${field('tag', 'State harvest confirmation number', v.tag)}${note('notes', 'Notes', v.notes)}
  <p class="soft">Deer and turkey harvests must also be reported to the state. This log does not report for you.</p><div class="row"><button class="btn bad" data-rm>Remove</button><button class="btn main" data-close>Done</button></div>`;
  const open = () => { const s = sheet('Harvest', body(), { close: back }); bind(s, v, k => { keep(); if (k === 'animal') open(); }); s.querySelector('[data-rm]').onclick = async () => { h.harvests = h.harvests.filter(x => x !== v); await keep(); closeSheet(); }; }; open();
}
async function huntSheet(h, justEnded) {
  const wf = seasons.activities[h.activity]?.group === 'Waterfowl', acts = Object.entries(seasons.activities).map(([k, a]) => [k, a.name]), w = h.weather, photos = (await Promise.all((h.photos || []).map(id => store.get('photos', id)))).filter(Boolean), urls = photos.map(p => URL.createObjectURL(p.blob));
  const s = sheet(justEnded ? 'Hunt saved' : siteOf(h.site)?.name || 'Hunt', `<div class="nums"><div><b>${span(h)}</b>hours</div><div><b>${seenIn(h)}</b>seen</div></div>
  <p>${new Date(h.start).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}${h.end ? ` to ${clock(new Date(h.end))}` : ''}</p>${w ? `<p class="soft">${esc(`${w.wind} ${w.speed} mph, ${w.temp}°, ${w.sky}`)}. ${esc(h.moon)}.</p>` : `<p class="soft">Weather was not available. You can add it below.</p>`}
  ${h.harvests.map((v, i) => `<button class="item" data-hv="${i}"><b>${esc(v.animal)}</b><span class="soft">${esc([v.weapon, v.yards && v.yards + ' yards', v.points && v.points + ' points'].filter(Boolean).join(', ') || 'Tap to add details')}</span></button>`).join('')}<div class="row"><button class="btn" data-add>Add harvest</button><label class="btn" style="margin:0;text-align:center">Add photo<input type="file" accept="image/*" multiple hidden data-photo></label></div>
  ${urls.length ? `<div class="chips">${urls.map(u => `<img class="photo" src="${u}" alt="Hunt photo">`).join('')}</div>` : ''}
  <h3>Details, all optional</h3><label for="f-activity">Hunting</label><select id="f-activity" data-f="activity">${acts.map(([k, n]) => `<option value="${k}" ${k === h.activity ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
  <div class="two">${field('stand', 'Stand or spot', h.stand, 'list="stands"')}${field('who', 'Hunted with', h.who, 'list="who"')}</div><datalist id="stands">${st.pins.filter(p => p.name).map(p => `<option value="${esc(p.name)}">`).join('')}</datalist>
  ${wf ? `<div class="two">${field('blind', 'Blind or stake', h.blind)}${field('decoys', 'Decoys', h.decoys)}${field('depth', 'Water depth', h.depth)}${field('crop', 'Crop or cover', h.crop)}</div>` : ''}
  <div class="two">${pick('wWind', 'Wind from', ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], w?.wind)}${num('wTemp', 'Temperature (°F)', w?.temp)}</div>${note('notes', 'Notes', h.notes)}
  ${h.seen.length ? `<h3>Seen</h3><ul class="rules">${h.seen.map(x => `<li>${clock(new Date(x.t))}: ${x.n} ${esc(x.a.toLowerCase())}${x.dir ? `, heading ${esc(x.dir)}` : ''}</li>`).join('')}</ul>` : ''}
  <div class="row">${h.end ? '<button class="btn bad" data-rm>Delete hunt</button>' : ''}<button class="btn main" data-close>Done</button></div>`, { sub: justEnded ? 'Add details now or any time later.' : '', close: () => { urls.forEach(URL.revokeObjectURL); if (st.tab === 'log') log(); dock(); } });
  bind(s, h, k => { if (k === 'wWind' || k === 'wTemp') { h.weather = { speed: 0, sky: 'Entered by hand', ...h.weather, wind: h.wWind || h.weather?.wind || '', temp: h.wTemp ?? h.weather?.temp ?? null }; delete h.wWind; delete h.wTemp; } saveHunt(h); if (k === 'activity') { M.showActivity(doing()); banner(); if (!justEnded) huntSheet(h); } });
  s.querySelectorAll('[data-hv]').forEach(b => b.onclick = () => harvestSheet(h, h.harvests[+b.dataset.hv], () => huntSheet(h))); s.querySelector('[data-add]').onclick = () => harvestSheet(h, null, () => huntSheet(h));
  s.querySelector('[data-photo]').onchange = async e => { for (const f of e.target.files) { const id = store.uid(); await store.put('photos', { id, blob: await shrink(f) }); (h.photos ||= []).push(id); } await saveHunt(h); huntSheet(h); };
  const rm = s.querySelector('[data-rm]'); if (rm) rm.onclick = async () => { await store.del('hunts', h.id); closeSheet(); if (st.tab === 'log') log(); toast('Hunt deleted', async () => { await store.put('hunts', h); if (st.tab === 'log') log(); }); };
}
async function shrink(f) { try { const b = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(b.width, b.height)), c = document.createElement('canvas'); c.width = b.width * k; c.height = b.height * k; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return await new Promise((ok, no) => c.toBlob(x => x ? ok(x) : no(), 'image/jpeg', .85)); } catch { return f; } }

// ---------- pins ----------
function pinSheet(p, isNew) {
  const w = windNow(), from = here() && !isNew ? G.prettyDistance(G.distance(here(), p.at)) + ' away, ' + G.compass(G.bearing(here(), p.at)) : '';
  const s = sheet(isNew ? 'New pin' : p.name || PIN[p.type][0], `${chips('type', Object.entries(PIN).map(([k, v]) => [k, v[0]]), p.type, true)}${field('name', 'Name (optional)', p.name)}${p.type === 'depth' ? field('value', 'Depth', p.value, 'placeholder="18 inches"') : ''}${p.type === 'crops' ? field('value', 'Crop', p.value, 'placeholder="Flooded corn"') : ''}${note('notes', 'Notes', p.notes)}
  ${isNew ? '' : `<div class="row"><button class="btn" data-scent>${w == null ? 'Set wind' : 'Show scent'}</button><button class="btn" data-ring>Range rings</button>${st.hunt ? '' : '<button class="btn" data-hunt>Hunt here</button>'}</div>`}<div class="row"><button class="btn bad" data-rm>Delete pin</button><button class="btn main" data-close>Done</button></div>`, { sub: from });
  bind(s, p, async k => { p.edited = Date.now(); await store.put('pins', p); drawPins(); if (k === 'type') pinSheet(p, isNew); });
  s.querySelector('[data-rm]').onclick = async () => { st.pins = st.pins.filter(x => x !== p); await store.del('pins', p.id); drawPins(); closeSheet(); toast('Pin deleted', async () => { st.pins.push(p); await store.put('pins', p); drawPins(); }); };
  if (isNew) return; s.querySelector('[data-scent]').onclick = () => { closeSheet(); st.scentAt = p.at; if (w == null) windSheet(); scent(); tools(); }; s.querySelector('[data-ring]').onclick = () => { closeSheet(); st.rings = p.at; drawTool(); M.map.easeTo({ center: p.at, zoom: 18 }); toast('Rings at 20, 30 and 40 yards. Tap the ruler to clear.'); };
  const hb = s.querySelector('[data-hunt]'); if (hb) hb.onclick = () => { closeSheet(); startHunt(p); };
}
async function addPin(at) { if (!at) return toast('Waiting for your location. You can also press and hold the map.'); const p = { id: store.uid(), at, type: 'stand', name: '', notes: '', edited: Date.now() }; st.pins.push(p); await store.put('pins', p); drawPins(); pinSheet(p, true); }
function windSheet() {
  const w = st.wx, x = { wind: st.set.wind }, s = sheet('Wind and scent', `<p>${w ? `Forecast wind is from the ${esc(w.wind)} at ${w.speed} mph, ${esc(w.sky.toLowerCase())}, ${w.temp}°. Updated ${age(w.got)}.` : 'No forecast is saved for this area. Set the wind yourself below.'}</p><label>Wind is coming from</label>${chips('wind', [['', w ? 'Use forecast' : 'Not set'], ...['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].map(d => [d, d])], x.wind, true)}<div class="row"><button class="btn" data-off>Hide scent</button><button class="btn main" data-on>Show my scent</button></div><p class="soft">The white cone shows where scent should drift on open ground. Hills, trees and warming air change it.</p>`);
  bind(s, x, () => { st.set.wind = x.wind; saveSet(); scent(); }); s.querySelector('[data-off]').onclick = () => { st.scentAt = null; scent(); tools(); closeSheet(); }; s.querySelector('[data-on]').onclick = () => { if (windNow() == null) return toast('Pick a wind direction first.'); st.scentAt = st.scentAt && G.distance(st.scentAt, here() || st.scentAt) < 5 ? st.scentAt : here() || M.map.getCenter().toArray(); scent(); tools(); closeSheet(); M.map.easeTo({ center: st.scentAt, zoom: Math.max(16, M.map.getZoom()) }); };
}
// ---------- layers, saved maps, settings ----------
async function layerSheet() {
  const areas = await store.all('areas'), x = { base: st.set.base }, s = sheet('Map', `${chips('base', [['sat', 'Satellite'], ['topo', 'Topo']], x.base)}<label class="switch">Terrain shading<input type="checkbox" data-s="hills" ${st.set.hills ? 'checked' : ''}></label><label class="switch">Sound near a boundary<input type="checkbox" data-s="sound" ${st.set.sound ? 'checked' : ''}></label><label class="switch">Record my walking path<input type="checkbox" data-s="path" ${st.set.path ? 'checked' : ''}></label><label class="switch">Keep screen on during hunts<input type="checkbox" data-s="awake" ${st.set.awake ? 'checked' : ''}></label>
  <h3>Look</h3>${chips('look', [['auto', 'Follow daylight'], ['bright', 'Bright'], ['dim', 'Dim']], st.set.look)}<h3>Maps saved for no signal</h3><p><b>${st.offline === 'ready' ? 'The app is ready to open with no signal.' : st.offline === 'failed' ? 'The app is not ready for no signal. Open it again with a signal.' : 'Still getting the app ready for no signal. Keep it open.'}</b></p>${areas.length ? areas.map(a => `<div class="item"><b>${esc(a.name)}</b><span class="soft">${a.mb} MB, ${a.ok ? 'ready to use offline' : 'not finished'}</span><div class="row"><button class="btn" data-go="${a.id}">${a.ok ? 'Show' : 'Finish saving'}</button><button class="btn bad" data-drop="${a.id}">Remove</button></div></div>`).join('') : '<p class="soft">None yet. Rules, boundaries, pins and hunts already work offline. Save the map pictures here before you go.</p>'}<div class="row"><button class="btn main" data-here>Save the map on my screen</button></div>
  <p class="soft">Orange outlines hunting land. Dark areas do not allow the hunt you picked. Red is no hunting. Posted signs always win.</p>`);
  bind(s, x, () => {}); s.querySelector('[data-chips=base]').addEventListener('click', () => { st.set.base = x.base; saveSet(); M.base(st.set.base, st.set.hills); }); s.querySelector('[data-chips=look]').addEventListener('click', () => { st.set.look = x.look || st.set.look; saveSet(); look(); });
  s.querySelectorAll('[data-s]').forEach(el => el.onchange = () => { st.set[el.dataset.s] = el.checked; saveSet(); if (el.dataset.s === 'hills') M.base(st.set.base, st.set.hills); if (el.dataset.s === 'sound' && el.checked) { audio ||= new (window.AudioContext || window.webkitAudioContext)(); alarm('warn'); } if (el.dataset.s === 'awake') awake(el.checked && !!st.hunt); });
  s.querySelector('[data-here]').onclick = () => { const b = M.map.getBounds(); saveSheet('Map area ' + new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]); };
  s.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { const a = areas.find(q => q.id === b.dataset.go); if (!a.ok) return saveSheet(a.name, a.box, a); closeSheet(); st.follow = false; tools(); M.map.fitBounds([[a.box[0], a.box[1]], [a.box[2], a.box[3]]], { padding: 40 }); });
  s.querySelectorAll('[data-drop]').forEach(b => b.onclick = async () => { b.disabled = true; b.textContent = 'Removing…'; const a = areas.find(q => q.id === b.dataset.drop), rest = areas.filter(q => q !== a); await T.dropArea(T.plan(a.box, a.layers).urls, rest.flatMap(r => T.plan(r.box, r.layers).urls)); await store.del('areas', a.id); layerSheet(); });
}
function saveSheet(name, box, old) {
  let layers = old?.layers || ['sat', 'topo', 'hills'], p = T.plan(box, layers), ctl;
  const big = p.count > 60000; const s = sheet('Save for no signal', `<p><b>${esc(name)}</b></p><p>About ${p.mb} MB. Stay on Wi-Fi with Beefcake open until it says ready.</p>${big ? '<p>This area is too large to save at once. Zoom in and save a smaller part.</p>' : '<div data-prog hidden><progress max="100" value="0"></progress><p class="soft" data-msg>Starting…</p></div><div class="row"><button class="btn main" data-ok>Save map</button></div>'}`, { close: () => ctl?.abort() });
  const ok = s.querySelector('[data-ok]'); if (ok) ok.onclick = async () => {
    ok.disabled = true; ctl = new AbortController(); s.querySelector('[data-prog]').hidden = false; const msg = t => { const m = s.querySelector('[data-msg]'); if (m) m.textContent = t; };
    const area = old || { id: store.uid(), name, box, layers, mb: p.mb, ok: false, made: Date.now() }; await store.put('areas', area); await navigator.storage?.persist?.(); await awake(true);
    try {
      const r = await T.saveArea(p.urls, (d, t) => { if (d % 20 && d !== t) return; const b = s.querySelector('progress'); if (b) b.value = d / t * 100; msg(`${Math.round(d / t * 100)}% saved`); }, ctl.signal);
      if (ctl.signal.aborted) return; const missing = await T.verify(p.urls); area.ok = missing.length === 0; if (r.bytes) area.mb = Math.max(area.mb && old ? area.mb : 0, Math.round(r.bytes / 1048576)) || area.mb; area.checked = Date.now(); await store.put('areas', area);
      if (area.ok) { msg('Ready. Every map square was checked and will open with no signal.'); ok.textContent = 'Ready to use offline'; } else { msg(`${missing.length} map squares did not save. Check your connection and try again.`); ok.disabled = false; ok.textContent = 'Try again'; }
    } catch (e) { msg(e.name === 'QuotaExceededError' ? 'Your phone is out of space for this map.' : 'Saving stopped. Check your connection and try again.'); ok.disabled = false; ok.textContent = 'Try again'; } finally { if (!st.hunt || !st.set.awake) awake(false); }
  };
}
// ---------- sites ----------
const tag = r => `<span class="tag ${r.status}">${LABEL[r.status]}</span>`;
function spot(unit) {
  if (!unit) return ''; const p = unit.properties, list = l => Object.keys(seasons.activities).filter(a => l.includes(M.codeFor(unit, a))).map(a => seasons.activities[a].name), say = (t, l) => { const x = list(l); return x.length ? `<p><b>${t}:</b> ${esc(x.join('; '))}</p>` : ''; };
  return `<h3>This spot${p.unit ? `: ${esc(p.unit)}` : ''}</h3>${p.hunt === 'N' ? '<p><span class="tag closed">No hunting</span></p>' : p.c ? say('Allowed', 'o') + say('County permit', 'c') + say('Site permit', 'p') + say('Youth or disabled hunters only', 's') + say('Not allowed', 'n') : ''}${(p.note || []).map(n => `<p>${esc(n)}</p>`).join('')}<p class="soft">Allowed means in season. Source: ${esc(p.src || 'official map')}.</p>`;
}
function siteSheet(id, activity = doing(), d = st.find.day || today(), unit = null) {
  const s = siteOf(id); if (!s) return; const E = a => evaluate({ site: s, activity: a, day: d, seasons }), r = E(activity), box = M.siteBox(s), acts = Object.entries(seasons.activities);
  const rule = (a, x) => `${x.why.map(w => `<p>${esc(w)}</p>`).join('')}${x.hours ? `<p><b>Legal hours: ${esc(x.hours.text)}</b></p>` : ''}${x.rule?.notes?.length ? `<ul class="rules">${x.rule.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}`;
  const el = sheet(s.name, `<p>${tag(r)} <b>${esc(seasons.activities[activity].name)}</b>, ${day(d)}</p>${rule(activity, r)}${spot(unit)}
  <div class="row"><button class="btn dark" data-show>Show on map</button><button class="btn" data-save>Save offline</button></div><div class="row">${s.phone ? `<a class="btn" style="text-align:center;text-decoration:none" href="tel:${esc(s.phone.replace(/[^\d]/g, ''))}">Call site</a>` : ''}${s.center ? `<a class="btn" style="text-align:center;text-decoration:none" target="_blank" rel="noopener" href="https://maps.apple.com/?daddr=${s.center[1]},${s.center[0]}">Directions</a>` : ''}</div>
  <h3>Everything else on ${day(d)}</h3>${acts.filter(([a]) => a !== activity).map(([a, v]) => { const x = E(a); return `<details><summary>${esc(v.name)}${tag(x)}</summary>${rule(a, x)}</details>`; }).join('')}
  ${s.special ? `<h3>Special hunts</h3><ul class="rules">${s.special.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}${s.general.length ? `<h3>Rules for the whole site</h3><ul class="rules">${s.general.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}${s.habitat ? `<h3>Habitat</h3><p>${esc(s.habitat)}</p>` : ''}
  <h3>Check the source</h3><p><a href="${link(s.url)}" target="_blank" rel="noopener">Official site page</a></p>${s.pdf.map((p, i) => `<p><a href="${link(p)}" target="_blank" rel="noopener">Official map or form ${i + 1}</a></p>`).join('')}<p class="soft">Rules checked ${day(s.checked)}, ${s.checked.slice(0, 4)}. ${box ? '' : 'This site shows as a dot because its boundary is not in the app yet. '}Posted signs and site staff overrule this app.</p>`, { sub: esc([s.county && `${s.county}${/count/i.test(s.county) ? '' : ' County'}`, s.acres && `${s.acres} huntable acres`].filter(Boolean).join(', ')) });
  el.querySelector('[data-show]').onclick = () => { if (!box && !s.center) return toast('This site has no location on file yet.'); closeSheet(); go('map'); st.follow = false; tools(); box ? M.map.fitBounds([[box[0], box[1]], [box[2], box[3]]], { padding: 50, duration: 0 }) : M.map.jumpTo({ center: s.center, zoom: 13 }); };
  el.querySelector('[data-save]').onclick = () => { const b = box || (s.center && G.padBox([...s.center, ...s.center], 5000)); b ? saveSheet(s.name, G.padBox(b, 500)) : toast('This site has no location on file yet.'); };
}
function find() {
  M.showActivity(st.find.activity);
  const f = st.find, d = f.day || today(), A = seasons.activities, g = A[f.activity].group, groups = [...new Set(Object.values(A).map(a => a.group))], from = here();
  if (f.weapon && !A[f.activity].weapons.includes(f.weapon)) f.weapon = '';
  const res = search({ sites, activity: f.activity, weapon: f.weapon || null, day: d, seasons, from, sort: f.sort, distance: G.distance }), row = x => `<button class="item" data-site="${x.site.id}"><b>${esc(x.site.name)}</b><span class="soft">${x.miles != null ? `${Math.round(x.miles)} mile${Math.round(x.miles) === 1 ? '' : 's'}` : esc(x.site.county || '')}</span>${tag(x.r)}</button>`;
  const n = k => res.open.filter(x => x.r.status === k).length, other = [n('permit') && `${n('permit')} by permit or drawing`, n('unverified') && `${n('unverified')} unverified`].filter(Boolean).join(', ');
  $('#page').innerHTML = `<h1>Find a hunt</h1>${chips('group', groups.map(x => [x, x]), g)}${chips('activity', Object.entries(A).filter(([, a]) => a.group === g).map(([k, a]) => [k, a.name.replace(/^(Deer|Turkey), /, '').replace(/^./, c => c.toUpperCase())]), f.activity)}<div class="two"><div><label for="day">Day</label><input id="day" type="date" value="${d}"></div><div><label for="weapon">Weapon</label><select id="weapon"><option value="">Any</option>${A[f.activity].weapons.map(w => `<option value="${w}" ${w === f.weapon ? 'selected' : ''}>${esc(seasons.weapons[w])}</option>`).join('')}</select></div></div>
  <div class="head" style="align-items:center"><h2>${n('open') ? `${n('open')} open` : 'Nothing open'}</h2><button class="chip" data-sort>${f.sort === 'near' ? 'Closest first' : 'No permit first'}</button></div>${other ? `<p class="soft">Also listed: ${other}.</p>` : ''}${from ? '' : '<p class="soft">Turn on location to see the closest places first.</p>'}${!res.open.length ? `<p>${esc(res.closed[0]?.r.why[0] || '')}</p>` : ''}${res.open.slice(0, st.showAll ? 999 : 40).map(row).join('')}${res.open.length > 40 && !st.showAll ? '<div class="row"><button class="btn" data-all>Show all</button></div>' : ''}
  <details><summary>Closed that day<span class="soft">${res.closed.length}</span></summary>${res.closed.slice(0, 250).map(row).join('')}</details><p class="soft">Season dates: ${esc(seasons.year)} state season card. You still need the right license, stamps and permits.</p>`;
  const P = $('#page'), again = () => { store.save('find', { ...f, day: '' }); st.showAll = false; find(); M.paintSites(sites, Object.fromEntries([...res.open, ...res.closed].map(x => [x.site.id, x.r.status]))); };
  P.querySelector('[data-chips=group]').onclick = e => { const b = e.target.closest('.chip'); if (b) { f.activity = Object.entries(A).find(([, a]) => a.group === b.dataset.v)[0]; again(); } }; P.querySelector('[data-chips=activity]').onclick = e => { const b = e.target.closest('.chip'); if (b) { f.activity = b.dataset.v; again(); } };
  $('#day').onchange = e => { f.day = e.target.value; again(); }; $('#weapon').onchange = e => { f.weapon = e.target.value; again(); }; P.querySelector('[data-sort]').onclick = () => { f.sort = f.sort === 'near' ? 'nopermit' : 'near'; again(); }; const all = P.querySelector('[data-all]'); if (all) all.onclick = () => { st.showAll = true; find(); };
  P.querySelectorAll('.chip.on').forEach(c => { c.parentElement.scrollLeft = c.offsetLeft - 60; }); M.paintSites(sites, Object.fromEntries([...res.open, ...res.closed].map(x => [x.site.id, x.r.status])));
}
// ---------- my hunts ----------
async function log() {
  const hunts = (await store.all('hunts')).sort((a, b) => b.start - a.start), t = totals(hunts), last = await store.setting('backup'), max = r => Math.max(...r.map(x => x.rate || 0), .01);
  const bars = (title, r) => r.length ? `<h3>${title}</h3>${r.slice(0, 6).map(x => `<div class="bar"><span>${esc(x.key)}</span><b>${x.rate == null ? 'Under 15 min' : x.rate.toFixed(1) + ' per hour'}</b><i style="width:${(x.rate || 0) / max(r) * 100}%"></i><span class="soft">${x.hunts} hunt${x.hunts === 1 ? '' : 's'}, ${x.hours.toFixed(1)} hours</span></div>`).join('')}` : '';
  $('#page').innerHTML = `<h1>My hunts</h1>${t.all.hunts ? `<div class="nums"><div><b>${t.all.hours.toFixed(1)}</b>hours hunted</div><div><b>${t.all.rate == null ? '0' : t.all.rate.toFixed(1)}</b>seen per hour</div><div><b>${t.all.hunts}</b>hunts</div><div><b>${t.all.harvest}</b>harvested</div></div>` : '<p>No hunts yet. Tap Start hunt on the map and Beefcake keeps the time, place and weather for you.</p>'}
  ${hunts.map(h => `<button class="item" data-hunt="${h.id}"><b>${esc(siteOf(h.site)?.name || h.stand || seasons.activities[h.activity]?.name || 'Hunt')}</b><span class="soft">${new Date(h.start).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}, ${span(h)} hours, ${seenIn(h)} seen${h.harvests.length ? `, ${h.harvests.map(v => v.animal.toLowerCase()).join(', ')} taken` : ''}${h.end ? '' : ', in progress'}</span></button>`).join('')}
  ${t.all.hunts > 1 ? `<h2>What works best</h2>${t.all.hunts < 15 ? '<p class="soft">Treat these as hints until you have more hunts logged.</p>' : ''}${bars('Stand and wind', t.stands)}${bars('Time of day', t.times)}${bars('Temperature', t.temps)}<h3>Year against year</h3>${t.years.map(y => `<div class="bar"><span>${y.key}-${String(y.key + 1).slice(2)}</span><b>${y.rate == null ? '' : y.rate.toFixed(1) + ' per hour'}</b><span class="soft">${y.hunts} hunts, ${y.hours.toFixed(1)} hours, ${y.harvest} harvested</span></div>`).join('')}` : ''}
  <h2>Backup</h2><p class="soft">Hunts and pins live only on this phone. ${last ? `Last backup: ${new Date(last).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}.` : 'You have not made a backup yet.'}</p><div class="row"><button class="btn dark" data-backup>Save a backup</button><label class="btn" style="margin:0;text-align:center">Restore<input type="file" accept=".json,application/json" hidden data-restore></label></div>`;
  const P = $('#page'); P.querySelectorAll('[data-hunt]').forEach(b => b.onclick = () => huntSheet(hunts.find(h => h.id === b.dataset.hunt)));
  P.querySelector('[data-backup]').onclick = async () => { const f = new File([JSON.stringify(await store.backup())], `beefcake-backup-${today()}.json`, { type: 'application/json' }); try { if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } await store.save('backup', Date.now()); log(); } catch (e) { if (e.name !== 'AbortError') toast('The backup did not save. Try again.'); } };
  P.querySelector('[data-restore]').onchange = async e => { try { const n = await store.restore(JSON.parse(await e.target.files[0].text())); st.pins = await store.all('pins'); drawPins(); toast(`Restored ${n} items.`); log(); } catch (x) { toast(x instanceof SyntaxError ? 'This is not a Beefcake backup file.' : x.message); } };
}
// ---------- moving around ----------
function go(tab) { st.tab = tab; document.querySelectorAll('#nav button').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }); const p = $('#page'); p.hidden = tab === 'map'; $('#tools').hidden = tab !== 'map'; p.scrollTop = 0; if (tab === 'find') find(); if (tab === 'log') log(); banner(); dock(); }
document.addEventListener('click', e => {
  audio?.resume?.(); const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.tab) return closeSheet(), go(d.tab); if (d.site) return siteSheet(d.site, undefined, undefined, 'spot' in d ? st.unitHere : null); if (d.see) return see(d.see);
  if (d.tool === 'me' || d.act === 'locate') { if (st.gps === 'denied') return sheet('Turn on location', '<p>Beefcake needs your location to show where you are.</p><p><b>iPhone:</b> open Settings, Privacy and Security, Location Services, Safari Websites, then choose While Using the App.</p><p><b>Android:</b> open Settings, Location, App permissions, Chrome, then Allow.</p><p>Then close Beefcake and open it again.</p>'); st.follow = true; if (st.pos) M.map.easeTo({ center: here(), zoom: Math.max(15, M.map.getZoom()) }); else gps(); tools(); }
  if (d.tool === 'layers') layerSheet(); if (d.tool === 'wind') windSheet();
  if (d.tool === 'rule') { if (st.rings) { st.rings = null; } else st.tool = st.tool ? null : 'measure'; st.points = []; drawTool(); tools(); banner(); }
  if (d.act === 'start') startHunt(); if (d.act === 'pin') addPin(here()); if (d.act === 'more') moreSheet(); if (d.act === 'harvest') harvestSheet(st.hunt); if (d.act === 'details') huntSheet(st.hunt); if (d.act === 'end') endHunt();
});
async function boot() {
  const grab = async f => { const r = await fetch('./data/' + f); if (!r.ok) throw new Error(f); return r.json(); }; let data, area;
  [sites, seasons, data, area] = await Promise.all([grab('sites.json'), grab('seasons.json'), grab('units.json'), grab('hunt.json')]);
  Object.assign(st.set, await store.setting('set', {})); Object.assign(st.find, await store.setting('find', {})); st.pins = await store.all('pins'); const act = await store.setting('active'); if (act) st.hunt = await store.get('hunts', act) || null;
  const view = await store.setting('view', { c: HOME, z: 7 }); look(); M.start({ data, area, activity: doing(), sites, center: view.c, zoom: view.z, onTap: (at, id) => { if (st.tool === 'measure') { (st.points ||= []).push(at); drawTool(); return banner(); } const u = M.locate(at).unit; if (id || (u && M.map.getZoom() > 9)) siteSheet(id || u.properties.site, undefined, undefined, id ? null : u); }, onHold: at => { if (st.tool !== 'measure') addPin(at); } });
  go('map'); tools(); await M.ready(); M.base(st.set.base, st.set.hills); drawPins(); drawPath();
  M.map.on('dragstart', () => { if (st.follow) { st.follow = false; tools(); } }); M.map.on('moveend', () => store.save('view', { c: M.map.getCenter().toArray(), z: M.map.getZoom() }));
  gps(); refreshWx(); if (st.hunt && st.set.awake) awake(true);
  setInterval(() => { const c = $('#clock'); if (c && st.hunt) c.textContent = span(st.hunt); }, 5000); setInterval(() => { look(); banner(); }, 60000); setInterval(refreshWx, 15 * 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { look(); gps(); refreshWx(); if (st.hunt && st.set.awake) awake(true); } }); addEventListener('online', () => refreshWx());
  if ('serviceWorker' in navigator && import.meta.env.PROD) { const first = !navigator.serviceWorker.controller; navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => { st.offline = 'ready'; if (first) toast('Beefcake is ready to open with no signal.'); }).catch(() => { st.offline = 'failed'; if (navigator.onLine) toast('Offline mode is not set up yet. Open Beefcake again with a signal.'); }); } document.body.dataset.ready = '1';
}
boot().catch(e => { console.error(e); const gl = /webgl/i.test(e.message + e.name); $('#top').innerHTML = `<div class="where out"><b>Beefcake could not open</b><span>${gl ? 'This browser cannot draw the map. Try Safari on iPhone or Chrome on Android.' : 'Connect to the internet and open it again.'}</span></div>`; });
