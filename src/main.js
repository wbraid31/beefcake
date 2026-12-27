import './style.css';
import * as store from './store.js'; import * as M from './map.js'; import * as G from './geo.js';
import { sunTimes, clock, ymdOf, moon } from './sun.js'; import { weather, age } from './weather.js';
import { evaluateSpot, search, LABEL } from './rules.js'; import { ART } from './animals.js'; import { totals, hoursOf, seenIn, takenIn, NOWHERE } from './stats.js';
import * as T from './tiles.js'; import { $, esc, link, toast, sheet, closeSheet, panel, closePanel, panelHeight, setSnap, chips, bind, field, num, pick, note } from './ui.js';

const HOME = [-89.4, 38.75], WARN_YARDS = 100;
const st = { tab: 'map', pos: null, follow: true, hunt: null, pins: [], wx: null, find: { activity: 'deer_archery', weapon: '', day: '', sort: 'near', on: false }, sel: null, spot: null, three: null, set: { base: 'sat', tall: 2, sound: false, path: false, look: 'auto', wind: '' }, tool: null, scentAt: null };
// The hunt you are on, or the one you filtered for. Nothing until you pick one.
const doing = () => st.hunt?.activity || (st.find.on ? st.find.activity : null);
const art = (k, cls = 'art') => `<svg class="${cls}" viewBox="0 0 32 32" aria-hidden="true">${ART[k] || ''}</svg>`, artOf = a => art(seasons.activities[a]?.art);
let sites = [], places, seasons, me, zone = '', audio;
const today = () => ymdOf(new Date()), here = () => st.pos?.at || null, siteOf = id => sites.find(s => s.id === id);
const PIN = { stand: ['Stand', 'S'], blind: ['Blind', 'B'], camera: ['Camera', 'C'], sign: ['Sign', '!'], parking: ['Parking', 'P'], depth: ['Water depth', 'W'], crops: ['Crops', 'G'], other: ['Other', '•'] };
const ANIMALS = ['Buck', 'Doe', 'Fawn', 'Turkey', 'Duck', 'Goose', 'Squirrel', 'Rabbit', 'Coyote', 'Raccoon', 'Fox', 'Bobcat', 'Dove', 'Quail', 'Pheasant', 'Other'];
const ANIMAL_ART = { Buck: 'deer', Doe: 'deer', Fawn: 'deer', Turkey: 'turkey', Duck: 'duck', Goose: 'goose', Squirrel: 'squirrel', Rabbit: 'rabbit', Coyote: 'coyote', Raccoon: 'raccoon', Dove: 'dove', Pheasant: 'pheasant' };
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
function tools() {
  const topo = st.set.base === 'topo', b = (k, t, on, inner) => `<button class="round ${on ? 'on' : ''}" data-tool="${k}" aria-label="${t}">${inner || `<svg class="ico" viewBox="0 0 24 24">${ICON[k]}</svg>`}</button>`;
  $('#tools').innerHTML = b('me', 'Go to my location', st.follow && st.pos) + b('topo', topo ? 'Switch to satellite map' : 'Switch to topo map', topo, `<b>${topo ? 'Sat' : 'Topo'}</b>`) + b('three', 'Explore in 3D', false, '<b>3D</b>') + b('layers', 'Map settings and saved maps') + b('wind', 'Wind and scent', !!st.scentAt) + b('rule', 'Measure distance', st.tool === 'measure');
}
function chip() {
  const f = st.find, A = seasons.activities[f.activity], c = $('#chip'); $('#filter').classList.toggle('on', f.on); if (st.tab !== 'map' || !f.on) { c.innerHTML = ''; return; }
  c.innerHTML = `<button class="fchip" data-act="filter">${artOf(f.activity)}<span>${esc(A.name)}<small>${day(f.day || today())}</small></span></button><button class="fx" data-act="unfilter" aria-label="Clear hunt filter">✕</button>`;
}
// Where you are standing. Trouble goes to the top in color. Otherwise it sits quietly above Start hunt.
function banner() {
  const top = $('#alert'), put = (cls, inner, attrs = '') => `<button class="where ${cls}" ${attrs}>${inner}</button>`; let quiet = ''; top.innerHTML = '';
  if (st.tab !== 'map') return; chip();
  if (st.tool === 'measure') { top.innerHTML = `<div class="where"><b>${measured()}</b><span>Tap the map to add points. Tap the ruler to finish.</span></div>`; return; }
  const at = here(), s = sunTimes(today(), at || HOME), light = Date.now() < s.set ? `Sunrise ${clock(s.rise)}, sunset ${clock(s.set)}` : `Sunset was ${clock(s.set)}`;
  if (!at) quiet = put('', st.gps === 'denied' ? '<b>Location is off</b><span>Tap to turn it on</span>' : '<b>Finding you…</b>', 'data-act="locate"');
  else {
    const { unit, near } = M.locate(at), u = unit?.properties, site = u && siteOf(u.site), yd = near / G.YARD, no = u?.hunt === 'N', close = near < WARN_YARDS * G.YARD, act = doing(), off = unit && !no && act && M.codeFor(unit, act) === 'n';
    const cls = no || (!unit && st.wasIn) ? 'out' : close || off ? 'warn' : '', name = site ? site.name : 'Not on mapped public land';
    const line = no ? `No hunting${u.unit ? ` in ${u.unit}` : ' in this area'}` : close ? `${Math.round(yd)} yards from the edge of hunting land` : off ? `${u.unit || 'This unit'}: no ${seasons.activities[act].name.toLowerCase()}` : u?.unit || light;
    const html = put(cls, `<b>${esc(name)}</b><span>${esc(line)}</span>`, site ? `data-site="${site.id}" data-spot` : ''); st.unitHere = unit; if (cls) top.innerHTML = html; else quiet = html;
    const z = cls + (unit ? u.site + u.unit : ''); if (cls && z !== zone) alarm(cls); zone = z; if (unit) st.wasIn = true; else if (near === Infinity) st.wasIn = false;
  }
  if (st.wx) quiet += `<button class="where wx" data-tool="wind"><b>${esc(st.wx.wind)} ${st.wx.speed} mph</b><span>${st.wx.temp}°${Date.now() - st.wx.got > 72e5 ? `, ${age(st.wx.got)}` : ''}</span></button>`;
  const h = $('#here'); if (h) h.innerHTML = quiet;
}
function alarm(kind) { if (!st.set.sound || !audio) return; audio.resume?.(); [0, .28, .56].slice(0, kind === 'out' ? 3 : 2).forEach(t => { const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = kind === 'out' ? 880 : 620; g.gain.value = .25; o.connect(g).connect(audio.destination); o.start(audio.currentTime + t); o.stop(audio.currentTime + t + .18); }); }
function dock() {
  const d = $('#dock'); d.hidden = st.tab !== 'map'; if (d.hidden) { d.innerHTML = ''; return; } if (st.three) return bar3d(); document.body.classList.remove('three'); document.body.classList.toggle('hunting', !!st.hunt);
  if (!st.hunt) { d.innerHTML = '<div id="here"></div><div class="acts"><button class="go" data-act="start">Start hunt</button><button class="round" style="width:60px;height:60px;border-radius:16px" data-act="pin" aria-label="Drop a pin at my location"><svg class="ico" viewBox="0 0 24 24"><path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.300"/></svg></button></div>'; return banner(); }
  const h = st.hunt, n = a => h.seen.filter(s => s.a === a).reduce((x, s) => x + s.n, 0), q = quickList();
  d.innerHTML = `<div id="here"></div><div class="live"><header><b id="clock">${span(h)}</b><span>${seenIn(h)} seen${takenIn(h) ? `, ${takenIn(h)} taken` : ''}</span></header><div class="quick">${q.map(a => `<button data-see="${a}">${art(ANIMAL_ART[a])}${a}<i>${n(a)}</i></button>`).join('')}<button data-act="more">Other<i>+</i></button></div><div class="row"><button class="btn" data-act="harvest">Harvest</button><button class="btn" data-act="details">Details</button><button class="btn dark" data-act="end">End hunt</button></div></div>`; banner();
}
// ---------- 3D ----------
const facing = () => ({ N: 'north', NE: 'northeast', E: 'east', SE: 'southeast', S: 'south', SW: 'southwest', W: 'west', NW: 'northwest' })[['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((M.map.getBearing() + 360) % 360) / 45) % 8]];
const turned = () => { const e = $('#facing'); if (e) e.textContent = `Facing ${facing()}`; };
function open3d(at, zoom, name = '') {
  closeSheet(); if (st.sel && !name) dropSite(); closePanel(true); st.follow = false; const c = M.map.getCenter().toArray(), z = M.map.getZoom();
  st.three = { name: name || siteOf(M.locate(at || c).unit?.properties.site)?.name || '3D view', back: { center: at || c, zoom: at ? zoom : z } };
  M.base(st.set.base, true); M.open3d(M.map, { center: at || c, zoom: Math.min(16, Math.max(12.5, zoom || z)), times: st.set.tall }); M.map.on('rotate', turned); tools(); banner(); dock();
}
function close3d() { if (!st.three) return; M.map.off('rotate', turned); st.three = null; M.close3d(M.map); M.base(st.set.base, false); if (!$('#panel').hidden) closePanel(true); if (st.sel) dropSite(); M.draw('spot', []); tools(); dock(); }
function bar3d() {
  document.body.classList.add('three'); const topo = st.set.base === 'topo', T = st.three;
  $('#dock').innerHTML = `<div class="live bar3"><header><div><b>${esc(T.name)}</b><span id="facing"></span></div><button class="btn dark" data-act="flat">Flat map</button></header><p class="soft" id="high" aria-live="polite">${T.high || 'Twist with two fingers to turn. Slide two fingers up or down to tilt. Tap the ground for its height.'}</p>
  <div class="row"><button class="btn" data-turn="-45" aria-label="Turn left"><svg class="ico" viewBox="0 0 24 24"><path d="M4 9h10a6 6 0 0 1 0 12h-3M8 4.500 3.500 9 8 13.500"/></svg></button><button class="btn" data-turn="45" aria-label="Turn right"><svg class="ico" viewBox="0 0 24 24"><path d="M20 9H10a6 6 0 0 0 0 12h3M16 4.500 20.500 9 16 13.500"/></svg></button><button class="btn" data-tool="topo">${topo ? 'Satellite' : 'Topo'}</button><button class="btn" data-tall aria-label="Hill height, now ${st.set.tall === 1 ? 'true height' : st.set.tall + ' times taller'}. Tap to change">${st.set.tall === 1 ? 'True' : st.set.tall + '×'}<small>hills</small></button></div></div>`; turned();
}
async function height3d(at) { M.draw('spot', [{ type: 'Point', coordinates: at }]); const u = M.locate(at).unit?.properties; st.three.name = siteOf(u?.site)?.name || st.three.name; const ft = await M.feetAt(at).catch(() => null); if (!st.three) return; st.three.high = `<b>${ft == null ? 'Height not available here with no signal' : `${ft.toLocaleString()} feet above sea level`}</b>${u ? `<br>${esc(u.hunt === 'N' ? `No hunting${u.unit ? `: ${u.unit}` : ''}` : u.unit || 'Hunting area')}` : '<br>Not on mapped public land'}`; bar3d(); }
const span = h => { const m = Math.floor(hoursOf(h) * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
const quickList = () => { const g = seasons.activities[doing() || st.find.activity]?.group; return { Waterfowl: ['Duck', 'Goose', 'Coyote'], Turkey: ['Turkey', 'Buck', 'Doe'], 'Small game': ['Squirrel', 'Rabbit', 'Dove'], Furbearers: ['Coyote', 'Raccoon', 'Fox'] }[g] || ['Buck', 'Doe', 'Turkey']; };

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
    if (st.hunt && !st.hunt.at) { const u = M.locate(st.pos.at).unit?.properties; Object.assign(st.hunt, { at: st.pos.at, site: st.hunt.site || u?.site || null, unit: st.hunt.unit || u?.unit || null }); saveHunt(st.hunt); } if (first) { if (!st.sel) M.map.jumpTo({ center: st.pos.at, zoom: 14 }); refreshWx(); look(); } else if (st.follow && st.tab === 'map') M.map.easeTo({ center: st.pos.at, duration: 400 });
    if (st.hunt && st.set.path && st.pos.acc < 40) { const q = st.hunt.path ||= []; if (!q.length || G.distance(q[q.length - 1], st.pos.at) > 8) { q.push(st.pos.at.map(v => +v.toFixed(6))); saveHunt(st.hunt); drawPath(); } }
    banner(); if (first) tools();
  }, e => { if (e.code === 1) { st.gps = 'denied'; if (!st.pos) banner(); } }, { enableHighAccuracy: true, maximumAge: 4000, timeout: 30000 });
}
async function refreshWx(fresh) { const w = await weather(here() || M.map.getCenter().toArray(), { fresh }).catch(() => null); st.wx = w; if (st.hunt && !st.hunt.weather && w) { st.hunt.weather = { temp: w.temp, wind: w.wind, speed: w.speed, sky: w.sky }; saveHunt(st.hunt); } banner(); scent(); return w; }
let lock; async function awake(on) { try { if (on && !lock && document.visibilityState === 'visible') { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } if (!on) { await lock?.release(); lock = null; } } catch { /* not supported on this phone */ } }

// ---------- hunts ----------
async function startHunt(pin) {
  if (st.hunt) return; const at = pin?.at || here(), loc = at && M.locate(at);
  const h = { id: store.uid(), start: Date.now(), end: null, at, activity: doing() || st.find.activity, site: loc?.unit?.properties.site || null, unit: loc?.unit?.properties.unit || null, stand: pin?.name || '', seen: [], harvests: [], path: [], moon: moon().name, photos: [] };
  if (st.wx) h.weather = { temp: st.wx.temp, wind: st.wx.wind, speed: st.wx.speed, sky: st.wx.sky };
  st.hunt = h; M.showActivity(doing()); await saveHunt(h); await store.save('active', h.id); dock(); toast('Hunt started. Good luck!'); refreshWx(); if (st.set.awake) awake(true);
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
async function huntSheet(h, justEnded, back) {
  const wf = seasons.activities[h.activity]?.group === 'Waterfowl', acts = Object.entries(seasons.activities).map(([k, a]) => [k, a.name]), w = h.weather, photos = (await Promise.all((h.photos || []).map(id => store.get('photos', id)))).filter(Boolean), urls = photos.map(p => URL.createObjectURL(p.blob));
  const s = sheet(justEnded ? 'Hunt saved' : siteOf(h.site)?.name || 'Hunt', `<div class="nums"><div><b>${span(h)}</b>hours</div><div><b>${seenIn(h)}</b>seen</div></div>
  <p>${new Date(h.start).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}${h.end ? ` to ${clock(new Date(h.end))}` : ''}</p>${w ? `<p class="soft">${esc(`${w.wind} ${w.speed} mph, ${w.temp}°, ${w.sky}`)}. ${esc(h.moon)}.</p>` : `<p class="soft">Weather was not available. You can add it below.</p>`}
  ${h.harvests.map((v, i) => `<button class="item" data-hv="${i}"><b>${esc(v.animal)}</b><span class="soft">${esc([v.weapon, v.yards && v.yards + ' yards', v.points && v.points + ' points'].filter(Boolean).join(', ') || 'Tap to add details')}</span></button>`).join('')}<div class="row"><button class="btn" data-add>Add harvest</button><label class="btn" style="margin:0;text-align:center">Add photo<input type="file" accept="image/*" multiple hidden data-photo></label></div>
  ${urls.length ? `<div class="chips">${urls.map(u => `<img class="photo" src="${u}" alt="Hunt photo">`).join('')}</div>` : ''}
  <h3>Details, all optional</h3><label for="f-activity">Hunting</label><select id="f-activity" data-f="activity">${acts.map(([k, n]) => `<option value="${k}" ${k === h.activity ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
  <label for="f-site">Location</label><select id="f-site" data-f="site"><option value="">Not on mapped public land</option>${[...sites].sort((a, b) => a.name.localeCompare(b.name)).map(x => `<option value="${x.id}" ${x.id === h.site ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
  <div class="two">${field('stand', 'Stand or spot', h.stand, 'list="stands"')}${field('who', 'Hunted with', h.who, 'list="who"')}</div><datalist id="stands">${st.pins.filter(p => p.name).map(p => `<option value="${esc(p.name)}">`).join('')}</datalist>
  ${wf ? `<div class="two">${field('blind', 'Blind or stake', h.blind)}${field('decoys', 'Decoys', h.decoys)}${field('depth', 'Water depth', h.depth)}${field('crop', 'Crop or cover', h.crop)}</div>` : ''}
  <div class="two">${pick('wWind', 'Wind from', ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], w?.wind)}${num('wTemp', 'Temperature (°F)', w?.temp)}</div>${note('notes', 'Notes', h.notes)}
  ${h.seen.length ? `<h3>Seen</h3><ul class="rules">${h.seen.map(x => `<li>${clock(new Date(x.t))}: ${x.n} ${esc(x.a.toLowerCase())}${x.dir ? `, heading ${esc(x.dir)}` : ''}</li>`).join('')}</ul>` : ''}
  <div class="row">${h.end ? '<button class="btn bad" data-rm>Delete hunt</button>' : ''}<button class="btn main" data-close>Done</button></div>`, { sub: justEnded ? 'Add details now or any time later.' : '', close: () => { urls.forEach(URL.revokeObjectURL); if (st.tab === 'log') log(); dock(); if (back) back(); } });
  bind(s, h, k => { if (k === 'wWind' || k === 'wTemp') { h.weather = { speed: 0, sky: 'Entered by hand', ...h.weather, wind: h.wWind || h.weather?.wind || '', temp: h.wTemp ?? h.weather?.temp ?? null }; delete h.wWind; delete h.wTemp; } if (k === 'site') { h.site ||= null; h.unit = null; } saveHunt(h); if (k === 'activity') { M.showActivity(doing()); banner(); if (!justEnded) huntSheet(h, false, back); } });
  s.querySelectorAll('[data-hv]').forEach(b => b.onclick = () => harvestSheet(h, h.harvests[+b.dataset.hv], () => huntSheet(h, false, back))); s.querySelector('[data-add]').onclick = () => harvestSheet(h, null, () => huntSheet(h, false, back));
  s.querySelector('[data-photo]').onchange = async e => { for (const f of e.target.files) { const id = store.uid(); await store.put('photos', { id, blob: await shrink(f) }); (h.photos ||= []).push(id); } await saveHunt(h); huntSheet(h, false, back); };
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
  const areas = await store.all('areas'), x = { base: st.set.base }, s = sheet('Map', `${chips('base', [['sat', 'Satellite'], ['topo', 'Topo']], x.base)}<label class="switch">Sound near a boundary<input type="checkbox" data-s="sound" ${st.set.sound ? 'checked' : ''}></label><label class="switch">Record my walking path<input type="checkbox" data-s="path" ${st.set.path ? 'checked' : ''}></label><label class="switch">Keep screen on during hunts<input type="checkbox" data-s="awake" ${st.set.awake ? 'checked' : ''}></label>
  <h3>Look</h3>${chips('look', [['auto', 'Follow daylight'], ['bright', 'Bright'], ['dim', 'Dim']], st.set.look)}<h3>Maps saved for no signal</h3><p><b>${st.offline === 'ready' ? 'The app is ready to open with no signal.' : st.offline === 'failed' ? 'The app is not ready for no signal. Open it again with a signal.' : 'Still getting the app ready for no signal. Keep it open.'}</b></p>${areas.length ? areas.map(a => `<div class="item"><b>${esc(a.name)}</b><span class="soft">${a.mb} MB, ${!a.ok ? 'not finished' : T.current(a) ? 'ready to use offline' : 'ready to use offline, but without the new terrain lines and 3D'}</span><div class="row"><button class="btn" data-go="${a.id}">${!a.ok ? 'Finish saving' : 'Show'}</button>${a.ok && !T.current(a) ? `<button class="btn dark" data-up="${a.id}">Add terrain</button>` : ''}<button class="btn bad" data-drop="${a.id}">Remove</button></div></div>`).join('') : '<p class="soft">None yet. Rules, boundaries, pins and hunts already work offline. Save the map pictures here before you go.</p>'}<div class="row"><button class="btn main" data-here>Save the map on my screen</button></div>
  <p class="soft">Orange outlines hunting land, and dots mark areas when you zoom out. The area you tap turns bright blue. When you use Find a hunt, colors change: green is open, yellow needs a permit, lavender means check first, red is closed. Shaded red ground never allows hunting. Posted signs always win.</p><p class="soft">On the topo map, thin lines are 10 feet apart up close and wider apart as you zoom out. Thick lines carry the height. Lines close together mean steep ground.</p><p class="soft">Maps: USGS The National Map. Terrain: USGS 3DEP and Mapzen Terrain Tiles. Boundaries: Illinois DNR, US Fish and Wildlife Service, US Forest Service. Towns: GeoNames (CC BY 4.0). Animal symbols: Microsoft Fluent Emoji (MIT). Forecast: National Weather Service.</p>`);
  bind(s, x, () => {}); s.querySelector('[data-chips=base]').addEventListener('click', () => { st.set.base = x.base; saveSet(); M.base(st.set.base, !!st.three); tools(); }); s.querySelector('[data-chips=look]').addEventListener('click', () => { st.set.look = x.look || st.set.look; saveSet(); look(); });
  s.querySelectorAll('[data-s]').forEach(el => el.onchange = () => { st.set[el.dataset.s] = el.checked; saveSet(); if (el.dataset.s === 'sound' && el.checked) { audio ||= new (window.AudioContext || window.webkitAudioContext)(); alarm('warn'); } if (el.dataset.s === 'awake') awake(el.checked && !!st.hunt); });
  s.querySelector('[data-here]').onclick = () => { const b = M.map.getBounds(); saveSheet('Map area ' + new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()]); };
  s.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { const a = areas.find(q => q.id === b.dataset.go); if (!a.ok) return saveSheet(a.name, a.box, a); closeSheet(); st.follow = false; tools(); M.map.fitBounds([[a.box[0], a.box[1]], [a.box[2], a.box[3]]], { padding: 40 }); });
  s.querySelectorAll('[data-up]').forEach(b => b.onclick = () => { const a = areas.find(q => q.id === b.dataset.up); saveSheet(a.name, a.box, a); });
  s.querySelectorAll('[data-drop]').forEach(b => b.onclick = async () => { b.disabled = true; b.textContent = 'Removing…'; const a = areas.find(q => q.id === b.dataset.drop), rest = areas.filter(q => q !== a); await T.dropArea(T.plan(a.box, [...a.layers, ...T.SAVES]).urls, rest.flatMap(r => T.plan(r.box, r.layers).urls)); await store.del('areas', a.id); layerSheet(); });
}
function saveSheet(name, box, old) {
  let layers = T.SAVES, p = T.plan(box, layers), ctl;
  const big = p.count > 60000; const s = sheet('Save for no signal', `<p><b>${esc(name)}</b></p><p>About ${p.mb} MB. Stay on Wi-Fi with Beefcake open until it says ready.</p>${big ? '<p>This area is too large to save at once. Zoom in and save a smaller part.</p>' : '<div data-prog hidden><progress max="100" value="0"></progress><p class="soft" data-msg>Starting…</p></div><div class="row"><button class="btn main" data-ok>Save map</button></div>'}`, { close: () => ctl?.abort() });
  const ok = s.querySelector('[data-ok]'); if (ok) ok.onclick = async () => {
    ok.disabled = true; ctl = new AbortController(); s.querySelector('[data-prog]').hidden = false; const msg = t => { const m = s.querySelector('[data-msg]'); if (m) m.textContent = t; };
    const was = old?.layers || [], area = old || { id: store.uid(), name, box, mb: p.mb, ok: false, made: Date.now() }; area.layers = [...new Set([...was, ...layers])]; await store.put('areas', area); await navigator.storage?.persist?.(); await awake(true);
    try {
      const r = await T.saveArea(p.urls, (d, t) => { if (d % 20 && d !== t) return; const b = s.querySelector('progress'); if (b) b.value = d / t * 100; msg(`${Math.round(d / t * 100)}% saved`); }, ctl.signal);
      if (ctl.signal.aborted) return; const missing = await T.verify(p.urls); area.ok = missing.length === 0; if (r.bytes) area.mb = Math.max(area.mb && old ? area.mb : 0, Math.round(r.bytes / 1048576)) || area.mb; area.checked = Date.now(); if (area.ok) { if (was.includes('hills')) await T.dropArea(T.plan(box, ['hills']).urls, []); area.layers = layers; } await store.put('areas', area);
      if (area.ok) { msg('Ready. Every map square was checked and will open with no signal.'); ok.textContent = 'Ready to use offline'; } else { msg(`${missing.length} map squares did not save. Check your connection and try again.`); ok.disabled = false; ok.textContent = 'Try again'; }
    } catch (e) { msg(e.name === 'QuotaExceededError' ? 'Your phone is out of space for this map.' : 'Saving stopped. Check your connection and try again.'); ok.disabled = false; ok.textContent = 'Try again'; } finally { if (!st.hunt || !st.set.awake) awake(false); }
  };
}
// ---------- sites ----------
const hoursLine = h => h ? `<span class="hrs">${esc(h.text)}${h.why ? `<i>${esc(h.why)}</i>` : ''}</span>` : '';
const GROUPS = [['open', 'Open now'], ['permit', 'Permit or drawing needed'], ['unverified', 'Check before you go'], ['closed', 'Closed']];
function pickSite(id, spot) { st.sel = id; st.spot = spot || null; M.paintSites(sites, undefined, id); M.draw('spot', spot ? [{ type: 'Point', coordinates: spot }] : []); }
function dropSite() { st.sel = null; st.spot = null; st.unit = null; M.paintSites(sites, undefined, null); M.draw('spot', []); if (st.fromList && st.find.on) { st.fromList = false; find(); } }
// Keep the tapped point in view above the panel.
function reveal(at) { const y = M.map.project(at).y, room = M.map.getContainer().clientHeight - panelHeight(); if (y > room - 50 || y < 90) M.map.panBy([0, y - (room / 2 + 40)], { duration: 300 }); }
function showWhole(s) { const b = M.siteBox(s); st.follow = false; tools(); if (b) M.map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: { top: 150, left: 36, right: 80, bottom: panelHeight() + 24 }, duration: 0, maxZoom: 15 }); else if (s.center) { M.map.jumpTo({ center: s.center, zoom: 12.5 }); reveal(s.center); } }
function siteSheet(id, { unit = null, at = null, keep = false, fit = false, to } = {}) {
  const s = siteOf(id); if (!s) return; if (!keep) { st.unit = unit; pickSite(id, at); } else unit = st.unit; const f = st.find, d = f.day || today(), A = seasons.activities, want = doing(), p = unit?.properties, no = p?.hunt === 'N', box = M.siteBox(s);
  const E = a => evaluateSpot({ site: s, activity: a, day: d, seasons }, unit ? M.codeFor(unit, a) : null), all = Object.keys(A).map(a => ({ a, r: E(a) })).sort((x, y) => (y.a === want) - (x.a === want)), of = k => all.filter(x => x.r.status === k);
  const rule = x => `${x.why.map(w => `<p>${esc(w)}</p>`).join('')}${x.rule?.notes?.length ? `<ul class="rules">${x.rule.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}`, more = x => x.r.why.length || x.r.rule?.notes?.length;
  const row = x => `<details class="hunt ${x.r.status} ${x.a === want ? 'want' : ''}"><summary>${artOf(x.a)}<span class="nm"><b>${esc(A[x.a].name)}</b>${hoursLine(x.r.hours)}</span>${more(x) ? '<svg class="chev" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>' : ''}</summary>${rule(x.r)}</details>`;
  const groups = GROUPS.map(([k, t]) => { const l = of(k); return !l.length ? '' : k === 'closed' ? `<details class="shut"><summary><h3 class="g closed">Closed <em>${l.length}</em></h3><svg class="chev" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg></summary>${l.map(row).join('')}</details>` : `<h3 class="g ${k}">${t} <em>${l.length}</em></h3>${l.map(row).join('')}`; }).join('');
  const own = s.owner ? `<p class="own">${esc(s.owner[0])} land, ${esc(s.owner[1])}</p>` : '', count = of('open').length;
  const spot = unit ? `<div class="spot ${no ? 'no' : ''}"><b>${no ? 'No hunting at this spot' : `This spot: ${esc(p.unit || 'main hunting area')}`}</b>${no ? (p.unit ? `<span>${esc(p.unit)}</span>` : '') : `<span>${count ? `${count} hunt${count === 1 ? '' : 's'} open here ${d === today() ? 'today' : 'on ' + day(d)}` : `Nothing open here ${d === today() ? 'today' : 'on ' + day(d)}`}</span>`}${(p.note || []).map(n => `<span>${esc(n)}</span>`).join('')}</div>` : `<div class="spot whole"><span><b>Whole site.</b> Tap a spot on the map for its own rules.</span></div>`;
  const el = panel(s.name, `<div data-mine></div><div class="when"><label for="pday">Day</label><input type="date" id="pday" value="${d}"></div>${no ? '<p>Move to another part of the site to see what is open.</p>' : groups}
  <div class="row"><button class="btn dark" data-three>Explore in 3D</button><button class="btn" data-show>Whole area</button></div><div class="row"><button class="btn" data-save>Save offline</button></div><div class="row">${s.phone ? `<a class="btn" href="tel:${esc(s.phone.replace(/[^\d]/g, ''))}">Call site</a>` : ''}${s.center ? `<a class="btn" target="_blank" rel="noopener noreferrer" href="https://maps.apple.com/?daddr=${s.center[1]},${s.center[0]}">Directions</a>` : ''}</div>
  ${s.special ? `<h3>Special hunts</h3><ul class="rules">${s.special.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}${s.general.length ? `<h3>Rules for the whole site</h3><ul class="rules">${s.general.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}<h3>About this area</h3><p>${esc([s.county && `${s.county}${/count/i.test(s.county) ? '' : ' County'}`, s.acres && `${s.acres} huntable acres`].filter(Boolean).join(', '))}</p>${s.habitat ? `<p>${esc(s.habitat)}</p>` : ''}
  <h3>Check the source</h3><p><a href="${link(s.url)}" target="_blank" rel="noopener noreferrer">Official site page</a></p>${s.pdf.filter(u => !/\/\/(www\.)?fs\.usda\.gov/.test(u)).map((u, i) => `<p><a href="${link(u)}" target="_blank" rel="noopener noreferrer">Official map or form ${i + 1}</a></p>`).join('')}<p class="soft">Rules checked ${day(s.checked)}, ${s.checked.slice(0, 4)}.${p?.src ? ` Boundary: ${esc(p.src)}.` : box ? '' : ' This site shows as a dot because its boundary is not in the app yet.'} Posted signs and site staff overrule this app.</p>`,
  { sub: own, lead: spot, close: dropSite, keep, to });
  store.all('hunts').then(l => { const a = totals(l.filter(h => h.site === id)).all, m = el.querySelector('[data-mine]'); if (!a.hunts || !m || st.sel !== id) return; m.innerHTML = `<button class="item mine"><b>Your hunts here</b><span class="soft">${many(a.hunts, 'hunt')}, ${a.hours.toFixed(1)} hours, ${num1(a.rate)} seen per hour${a.harvest ? `, ${a.harvest} harvested` : ''}</span></button>`; m.firstChild.onclick = () => placeSheet(id); });
  el.querySelector('#pday').onchange = e => { f.day = e.target.value === today() ? '' : e.target.value; refilter(); siteSheet(id, { keep: true }); };
  el.querySelector('[data-show]').onclick = () => { if (!box && !s.center) return toast('This site has no location on file yet.'); setSnap('low'); showWhole(s); };
  el.querySelector('[data-three]').onclick = () => { const c = st.spot || (box && s.center ? s.center : box ? [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2] : s.center); if (!c) return toast('This site has no location on file yet.'); const wide = box ? G.distance([box[0], box[1]], [box[2], box[3]]) : 6000, zm = st.spot ? 14 : Math.min(15, Math.max(12.8, 14.6 - Math.log2(wide / 5000))); open3d(c, zm, s.name); };
  el.querySelector('[data-save]').onclick = () => { const b = box || (s.center && G.padBox([...s.center, ...s.center], 5000)); b ? saveSheet(s.name, G.padBox(b, 500)) : toast('This site has no location on file yet.'); };
  if (at && !keep) { st.follow = false; tools(); }
  if (fit) showWhole(s); else if (at) reveal(at);
}
// ---------- hunt filter, on the map ----------
let found = null;
function refilter() {
  const f = st.find; if (f.weapon && !seasons.activities[f.activity].weapons.includes(f.weapon)) f.weapon = '';
  found = f.on ? search({ sites, activity: f.activity, weapon: f.weapon || null, day: f.day || today(), seasons, from: here(), sort: f.sort, distance: G.distance }) : null;
  M.paintSites(sites, found ? Object.fromEntries([...found.open, ...found.closed].map(x => [x.site.id, x.r.status])) : {}); M.showActivity(doing()); store.save('find', { ...f, day: '' }); banner();
}
function clearFilter() { st.find.on = false; st.fromList = false; if (!st.sel) closePanel(true); refilter(); chip(); }
function find(keep) {
  const f = st.find, A = seasons.activities, d = f.day || today(); f.on = true; refilter(); const g = A[f.activity].group, res = found, from = here(), n = k => res.open.filter(x => x.r.status === k).length, row = x => `<button class="item" data-list="${x.site.id}"><b>${esc(x.site.name)}</b><span class="own">${esc(x.site.owner?.[0] || '')}${x.miles != null ? `, ${Math.round(x.miles)} mile${Math.round(x.miles) === 1 ? '' : 's'}` : ''}</span><span class="tag ${x.r.status}">${LABEL[x.r.status]}</span></button>`;
  const key = `<div class="key"><span><i class="open"></i>${n('open')} open</span><span><i class="permit"></i>${n('permit')} permit</span><span><i class="unverified"></i>${n('unverified')} check</span><span><i class="closed"></i>${res.closed.length} closed</span></div>`;
  const el = panel('Find a hunt', `<div class="arts" data-pick="group">${Object.entries(seasons.groups).map(([k, a]) => `<button class="${k === g ? 'on' : ''}" aria-pressed="${k === g}" data-v="${k}">${art(a)}${k}</button>`).join('')}</div>
  <div class="chips wrap" data-pick="activity">${Object.entries(A).filter(([, a]) => a.group === g).map(([k, a]) => `<button class="chip ${k === f.activity ? 'on' : ''}" aria-pressed="${k === f.activity}" data-v="${k}">${esc(a.name.replace(/^(Deer|Turkey), /, '').replace(/^./, c => c.toUpperCase()))}</button>`).join('')}</div>
  <div class="two"><div><label for="day">Day</label><input id="day" type="date" value="${d}"></div><div><label for="weapon">Weapon</label><select id="weapon"><option value="">Any</option>${A[f.activity].weapons.map(w => `<option value="${w}" ${w === f.weapon ? 'selected' : ''}>${esc(seasons.weapons[w])}</option>`).join('')}</select></div></div>
  <div class="head mid"><h3>${n('open') ? `${n('open')} open` : 'Nothing open'} for ${esc(A[f.activity].name.toLowerCase())}</h3><button class="chip" data-sort>${f.sort === 'near' ? 'Closest first' : 'No permit first'}</button></div>${from ? '' : '<p class="soft">Turn on location to see the closest places first.</p>'}${!res.open.length ? `<p>${esc(res.closed[0]?.r.why[0] || '')}</p>` : ''}${res.open.slice(0, st.showAll ? 999 : 30).map(row).join('')}${res.open.length > 30 && !st.showAll ? '<div class="row"><button class="btn" data-all>Show all</button></div>' : ''}
  <details class="shut"><summary><h3 class="g closed">Closed that day <em>${res.closed.length}</em></h3></summary>${res.closed.map(row).join('')}</details><p class="soft">You still need the right license, stamps and permits.</p>`,
  { lead: key, keep }), again = () => { st.showAll = false; find(true); };
  el.querySelector('[data-pick=group]').onclick = e => { const b = e.target.closest('button'); if (b) { f.activity = Object.entries(A).find(([, a]) => a.group === b.dataset.v)[0]; again(); } }; el.querySelector('[data-pick=activity]').onclick = e => { const b = e.target.closest('button'); if (b) { f.activity = b.dataset.v; again(); } };
  $('#day').onchange = e => { f.day = e.target.value === today() ? '' : e.target.value; again(); }; $('#weapon').onchange = e => { f.weapon = e.target.value; again(); }; el.querySelector('[data-sort]').onclick = () => { f.sort = f.sort === 'near' ? 'nopermit' : 'near'; again(); }; const allB = el.querySelector('[data-all]'); if (allB) allB.onclick = () => { st.showAll = true; find(true); };
  el.querySelectorAll('[data-list]').forEach(b => b.onclick = () => { st.fromList = true; closePanel(true); siteSheet(b.dataset.list, { fit: true, to: 'half' }); });
}
// ---------- search ----------
const plain = t => t.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '').replace(/\bmount\b/g, 'mt').replace(/\bsaint\b/g, 'st').trim(); let index;
function lookFor(text) {
  index ||= [...sites.map(s => ({ k: 'site', n: s.name, id: s.id, sub: `${s.owner?.[0] || 'Public'} land${s.county ? `, ${s.county}${/count/i.test(s.county) ? '' : ' County'}` : ''}`, at: s.center, w: s.mapped ? 3.5 : 3 })), ...places.towns.map(([n, st8, x, y, p]) => ({ k: 'town', n, sub: `Town, ${{ IL: 'Illinois', MO: 'Missouri', KY: 'Kentucky', IN: 'Indiana', IA: 'Iowa', WI: 'Wisconsin', TN: 'Tennessee' }[st8]}`, at: [x, y], w: 1 + Math.min(1, p / 1e5) + (st8 === 'IL' ? .5 : 0) })), ...places.water.map(([n, x, y, a]) => ({ k: 'water', n, sub: 'Lake or pond', at: [x, y], w: 1 + Math.min(1, a / 10) })), ...places.rivers.map(r => ({ k: 'water', n: r.properties.n, sub: 'River or creek', at: r.geometry.coordinates[0][Math.floor(r.geometry.coordinates[0].length / 2)], w: 1.4 })), ...places.county.map(([n, x, y]) => ({ k: 'county', n: n + ' County', sub: 'Illinois', at: [x, y], w: 1.2 }))].map(x => ({ ...x, p: plain(x.n) }));
  const pins = st.pins.filter(p => p.name).map(p => ({ k: 'pin', n: p.name, sub: 'Your pin', at: p.at, w: 4, p: plain(p.name) })), q = plain(text), words = q.split(/ +/), from = here() || HOME;
  if (!q) return sites.filter(s => s.center).map(s => index.find(x => x.id === s.id)).sort((a, b) => G.distance(from, a.at) - G.distance(from, b.at)).slice(0, 6);
  return [...pins, ...index].map(x => { const t = x.p.split(' '); if (!words.every(w => t.some(y => y.startsWith(w)))) return null; return { ...x, s: x.w + (x.p === q ? 6 : x.p.startsWith(q) ? 3 : 0) - (x.at ? Math.min(2, G.distance(from, x.at) / 4e5) : 1) }; }).filter(Boolean).sort((a, b) => b.s - a.s).slice(0, 12);
}
function results() {
  const text = $('#q').value, l = lookFor(text), r = $('#results'); $('#qx').hidden = !text && r.hidden && document.activeElement !== $('#q'); r.hidden = false; document.body.classList.add('searching');
  r.innerHTML = `${text ? '' : '<p class="soft">Hunting areas near you</p>'}${l.map((x, i) => `<button class="item" data-r="${i}"><b>${esc(x.n)}</b><span class="own">${esc(x.sub)}</span></button>`).join('') || '<p>No match. Try fewer letters.</p>'}`;
  r.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const x = l[+b.dataset.r]; endSearch(); if (x.k === 'site') { st.fromList = false; closePanel(true); return siteSheet(x.id, { fit: true, to: 'half' }); } closePanel(); st.follow = false; tools(); M.map.jumpTo({ center: x.at, zoom: x.k === 'county' ? 9.5 : x.k === 'pin' ? 16 : x.k === 'water' ? 12.5 : 12 }); });
}
function endSearch() { $('#results').hidden = true; $('#q').value = ''; $('#qx').hidden = true; $('#q').blur(); document.body.classList.remove('searching'); }
$('#q').addEventListener('focus', results); $('#q').addEventListener('input', results); $('#qx').addEventListener('click', endSearch); $('#search').addEventListener('submit', e => { e.preventDefault(); $('#results [data-r]')?.click(); });
// ---------- my hunts ----------
const num1 = v => v == null ? '–' : v.toFixed(1), many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`, placeName = k => k === NOWHERE ? 'Other ground' : siteOf(k)?.name || 'Other ground';
const nums = a => `<div class="nums"><div><b>${a.hours.toFixed(1)}</b>hours hunted</div><div><b>${num1(a.rate)}</b>seen per hour</div><div><b>${a.hunts}</b>hunt${a.hunts === 1 ? '' : 's'}</div><div><b>${a.harvest}</b>harvested</div></div>`;
const bars = (title, r) => { const top = Math.max(...r.map(x => x.rate || 0), .01); return r.length ? `<h3>${title}</h3>${r.slice(0, 6).map(x => `<div class="bar"><span>${esc(x.key)}</span><b>${x.rate == null ? 'Under 15 min' : num1(x.rate) + ' per hour'}</b><i style="width:${(x.rate || 0) / top * 100}%"></i><span class="soft">${many(x.hunts, 'hunt')}, ${x.hours.toFixed(1)} hours${x.harvest ? `, ${x.harvest} harvested` : ''}</span></div>`).join('')}` : ''; };
const huntRow = (h, place) => `<button class="item" data-hunt="${h.id}"><b>${esc(place ? siteOf(h.site)?.name || h.stand || seasons.activities[h.activity]?.name || 'Hunt' : h.stand || h.unit || seasons.activities[h.activity]?.name || 'Hunt')}</b><span class="soft">${new Date(h.start).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}, ${span(h)} hours, ${seenIn(h)} seen${h.harvests.length ? `, ${h.harvests.map(v => v.animal.toLowerCase()).join(', ')} taken` : ''}${h.end ? '' : ', in progress'}</span></button>`;
const RANK = { rate: ['Most seen', x => x.rate ?? -1, x => x.rate == null ? 'Under 15 min' : `${num1(x.rate)} per hour`], harvest: ['Most harvested', x => x.harvest, x => `${x.harvest} harvested`], hunts: ['Most hunted', x => x.hunts, x => many(x.hunts, 'hunt')] };
// Every place you have hunted, best first. One lucky sit should not beat a proven place, so ranking waits for a few hunts.
const ENOUGH = 3;
function placesList(places) {
  const how = RANK[st.set.rank] ? st.set.rank : 'rate', [, val, text] = RANK[how], l = [...places].sort((a, b) => val(b) - val(a) || b.hours - a.hours), top = Math.max(...l.map(val), .01), few = how === 'rate' ? l.filter(x => x.hunts < ENOUGH) : [], sure = l.filter(x => !few.includes(x));
  const row = x => `<button class="bar place" data-place="${esc(x.key)}"><span><strong>${esc(placeName(x.key))}</strong></span><b>${text(x)}</b><i style="width:${Math.max(0, val(x)) / top * 100}%"></i><span class="soft">${[many(x.hunts, 'hunt'), `${x.hours.toFixed(1)} hours`, how !== 'rate' && `${num1(x.rate)} seen per hour`, how !== 'harvest' && x.harvest && `${x.harvest} harvested`].filter(Boolean).join(', ')}</span></button>`;
  return `<h2>Your locations</h2>${l.length > 1 ? chips('rank', Object.entries(RANK).map(([k, v]) => [k, v[0]]), how, true) : ''}${sure.map(row).join('')}${few.length ? `<p class="soft">${sure.length ? 'Too few hunts to rank yet' : `Locations are ranked once they have ${ENOUGH} hunts`}</p>${few.map(row).join('')}` : ''}`;
}
async function placeSheet(id) {
  const mine = (await store.all('hunts')).filter(h => (h.site || NOWHERE) === id).sort((a, b) => b.start - a.start), t = totals(mine), back = () => placeSheet(id); if (!mine.length) return closeSheet();
  const s = sheet(placeName(id), `${nums(t.all)}${t.all.hunts < ENOUGH ? '<p class="soft">Treat these as hints until you have a few more hunts here.</p>' : ''}
  ${t.animals.length ? `<h3>What you see here</h3><p>${t.animals.map(([a, n]) => `${n} ${esc(a.toLowerCase())}`).join(', ')}</p>` : ''}${bars('Stands and spots', t.spots)}${bars('Time of day', t.times)}${bars('Wind from', t.winds)}${bars('Temperature', t.temps)}${bars('Month', t.months)}${bars('Kind of hunt', t.acts.map(x => ({ ...x, key: seasons.activities[x.key]?.name || x.key })))}
  <h3>Every hunt here</h3>${mine.map(h => huntRow(h)).join('')}<div class="row">${siteOf(id) ? '<button class="btn" data-map>Show on map</button>' : ''}<button class="btn main" data-close>Done</button></div>`);
  s.querySelectorAll('[data-hunt]').forEach(b => b.onclick = () => huntSheet(mine.find(h => h.id === b.dataset.hunt), false, back)); const m = s.querySelector('[data-map]'); if (m) m.onclick = () => { closeSheet(); go('map'); siteSheet(id, { fit: true, to: 'half' }); };
}
async function log() {
  const hunts = (await store.all('hunts')).sort((a, b) => b.start - a.start), t = totals(hunts), last = await store.setting('backup');
  $('#page').innerHTML = `<h1>My hunts</h1>${t.all.hunts ? nums(t.all) + placesList(t.places) : '<p>No hunts yet. Tap Start hunt on the map and Beefcake keeps the time, place and weather for you.</p>'}
  ${hunts.length ? `<h2>Every hunt</h2>${hunts.slice(0, st.allHunts ? 9999 : 8).map(h => huntRow(h, true)).join('')}${hunts.length > 8 && !st.allHunts ? `<div class="row"><button class="btn" data-every>Show all ${hunts.length}</button></div>` : ''}` : ''}
  ${t.all.hunts > 1 ? `<h2>What works best</h2>${t.all.hunts < 15 ? '<p class="soft">Treat these as hints until you have more hunts logged.</p>' : ''}${bars('Stand and wind', t.stands)}${bars('Time of day', t.times)}${bars('Temperature', t.temps)}${bars('Year against year', t.years.map(y => ({ ...y, key: `${y.key}-${String(y.key + 1).slice(2)}` })))}` : ''}
  <h2>Backup</h2><p class="soft">Hunts and pins live only on this phone. ${last ? `Last backup: ${new Date(last).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}.` : 'You have not made a backup yet.'}</p><div class="row"><button class="btn dark" data-backup>Save a backup</button><label class="btn" style="margin:0;text-align:center">Restore<input type="file" accept=".json,application/json" hidden data-restore></label></div>`;
  const P = $('#page'); P.querySelectorAll('[data-hunt]').forEach(b => b.onclick = () => huntSheet(hunts.find(h => h.id === b.dataset.hunt)));
  P.querySelectorAll('[data-place]').forEach(b => b.onclick = () => placeSheet(b.dataset.place)); P.querySelector('[data-chips=rank]')?.addEventListener('click', e => { const c = e.target.closest('.chip'); if (!c) return; st.set.rank = c.dataset.v; saveSet(); const y = P.scrollTop; log().then(() => { P.scrollTop = y; }); });
  const every = P.querySelector('[data-every]'); if (every) every.onclick = () => { st.allHunts = true; const y = P.scrollTop; log().then(() => { P.scrollTop = y; }); };
  P.querySelector('[data-backup]').onclick = async () => { const f = new File([JSON.stringify(await store.backup())], `beefcake-backup-${today()}.json`, { type: 'application/json' }); try { if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } await store.save('backup', Date.now()); log(); } catch (e) { if (e.name !== 'AbortError') toast('The backup did not save. Try again.'); } };
  P.querySelector('[data-restore]').onchange = async e => { try { const n = await store.restore(JSON.parse(await e.target.files[0].text())); st.pins = await store.all('pins'); drawPins(); toast(`Restored ${n} items.`); log(); } catch (x) { toast(x instanceof SyntaxError ? 'This is not a Beefcake backup file.' : x.message); } };
}
// ---------- moving around ----------
function go(tab) { if (tab !== 'map') close3d(); st.tab = tab; document.querySelectorAll('#nav button').forEach(b => { const on = b.dataset.tab === tab; b.classList.toggle('on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }); const p = $('#page'); p.hidden = tab === 'map'; for (const x of ['#tools', '#head', '#top']) $(x).hidden = tab !== 'map'; endSearch(); if (tab !== 'map') closePanel(true), st.sel && dropSite(); p.scrollTop = 0; if (tab === 'log') log(); banner(); dock(); }
document.addEventListener('click', e => {
  audio?.resume?.(); const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.tab) return closeSheet(), go(d.tab); if (d.site) return siteSheet(d.site, 'spot' in d ? { unit: st.unitHere, at: here() } : {}); if (d.see) return see(d.see);
  if (d.tool === 'me' || d.act === 'locate') { if (st.gps === 'denied') return sheet('Turn on location', '<p>Beefcake needs your location to show where you are.</p><p><b>iPhone:</b> open Settings, Privacy and Security, Location Services, Safari Websites, then choose While Using the App.</p><p><b>Android:</b> open Settings, Location, App permissions, Chrome, then Allow.</p><p>Then close Beefcake and open it again.</p>'); st.follow = true; if (st.pos) M.map.easeTo({ center: here(), zoom: Math.max(15, M.map.getZoom()) }); else gps(); tools(); }
  if (d.tool === 'three') open3d(); if (d.act === 'flat') close3d(); if (d.turn) M.map.easeTo({ bearing: M.map.getBearing() + +d.turn, duration: 600 }); if ('tall' in d) { st.set.tall = st.set.tall % 3 + 1; saveSet(); M.raise(M.map, st.set.tall); bar3d(); }
  if (d.act === 'filter') { closePanel(true); if (st.sel) { st.fromList = false; dropSite(); } find(); } if (d.act === 'unfilter') clearFilter();
  if (d.tool === 'topo') { st.set.base = st.set.base === 'topo' ? 'sat' : 'topo'; saveSet(); M.base(st.set.base, !!st.three); tools(); if (st.three) bar3d(); }
  if (d.tool === 'layers') layerSheet(); if (d.tool === 'wind') windSheet();
  if (d.tool === 'rule') { if (st.rings) { st.rings = null; } else st.tool = st.tool ? null : 'measure'; st.points = []; drawTool(); tools(); banner(); }
  if (d.act === 'start') startHunt(); if (d.act === 'pin') addPin(here()); if (d.act === 'more') moreSheet(); if (d.act === 'harvest') harvestSheet(st.hunt); if (d.act === 'details') huntSheet(st.hunt); if (d.act === 'end') endHunt();
});
async function boot() {
  const grab = async f => { const r = await fetch('./data/' + f); if (!r.ok) throw new Error(f); return r.json(); }; let data, area;
  [sites, seasons, data, area, places] = await Promise.all(['sites', 'seasons', 'units', 'hunt', 'places'].map(f => grab(f + '.json')));
  Object.assign(st.set, await store.setting('set', {})); Object.assign(st.find, await store.setting('find', {})); st.pins = await store.all('pins'); const act = await store.setting('active'); if (act) st.hunt = await store.get('hunts', act) || null;
  const view = await store.setting('view', { c: HOME, z: 7 }); look(); M.start({ data, area, places, sites, center: view.c, zoom: view.z, onTap: (at, id) => { if (st.three) return height3d(at); if (st.tool === 'measure') { (st.points ||= []).push(at); drawTool(); return banner(); } if (!$('#results').hidden) return endSearch(); const u = M.locate(at).unit; if (u && M.map.getZoom() > 8.5) { st.fromList = false; return siteSheet(u.properties.site, { unit: u, at }); } if (id) { st.fromList = false; return siteSheet(id, { fit: M.map.getZoom() < 9 }); } if (st.sel) closePanel(); }, onHold: at => { if (st.tool !== 'measure') addPin(at); } });
  globalThis.beefcakeMap = M.map; // only the tests use this
  go('map'); tools(); await M.ready(); M.base(st.set.base, !!st.three); drawPins(); drawPath(); refilter();
  M.map.on('dragstart', () => { if (st.follow) { st.follow = false; tools(); } }); M.map.on('moveend', () => store.save('view', { c: M.map.getCenter().toArray(), z: M.map.getZoom() }));
  gps(); refreshWx(); if (st.hunt && st.set.awake) awake(true);
  setInterval(() => { const c = $('#clock'); if (c && st.hunt) c.textContent = span(st.hunt); }, 5000); setInterval(() => { look(); banner(); }, 60000); setInterval(refreshWx, 15 * 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { look(); gps(); refreshWx(); if (st.hunt && st.set.awake) awake(true); } }); addEventListener('online', () => refreshWx());
  if ('serviceWorker' in navigator && import.meta.env.PROD) { const first = !navigator.serviceWorker.controller; navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.ready).then(() => { st.offline = 'ready'; if (first) toast('Beefcake is ready to open with no signal.'); }).catch(() => { st.offline = 'failed'; if (navigator.onLine) toast('Offline mode is not set up yet. Open Beefcake again with a signal.'); }); } document.body.dataset.ready = '1';
}
boot().catch(e => { console.error(e); const gl = /webgl/i.test(e.message + e.name); $('#top').innerHTML = `<div class="where out"><b>Beefcake could not open</b><span>${gl ? 'This browser cannot draw the map. Try Safari on iPhone or Chrome on Android.' : 'Connect to the internet and open it again.'}</span></div>`; });
