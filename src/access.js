// Getting there: public roads and places to park near hunting land.
// Parking lots, check stations and boat ramps: read from the Illinois DNR hunter map, then kept on the phone.
// Everyday roads: US Census road map, read square by square. Roads it marks as private are left out.
// Forest Service and refuge roads and parking: packed in public/data/access.json (made by scripts/access.py).
import { distance, padBox } from './geo.js';
export const SHOW = 12, NEAR = 3200; // SHOW: zoom where roads start. NEAR: how close to hunting land a road map square must be, in meters
const Z = 12, STORE = 'beefcake-roads-v1', SAVED = 'beefcake-roads-saved-v1', KEEP = 260, FRESH = 180 * 864e5, LOTS = 30 * 864e5, MOST = 60;
const DNR = 'https://geoservices3.dnr.illinois.gov/arcgis/rest/services/Wildlife/HFSM_Lines_Pts/MapServer/5/query?', CENSUS = 'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Transportation/MapServer';
const edges = t => { const n = 2 ** t.z, la = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI; return [t.x / n * 360 - 180, la(t.y + 1), (t.x + 1) / n * 360 - 180, la(t.y)]; };
const meet = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
const around = l => l.flat().reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [180, 90, -180, -90]);
let land = [], fed = { roads: [], parks: [] }, lots = [];
export function setup(units, federal) { land = units.map(u => padBox(u.box, NEAR)); fed = { parks: federal.parks, roads: federal.roads.map(r => ({ ...r, box: around(r.l) })) }; }
const get = async (u, ms = 25000) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { const d = await (await fetch(u, { signal: c.signal })).json(); if (!Array.isArray(d?.features)) throw new Error(d?.error?.message || 'No answer'); return d; } finally { clearTimeout(t); } };
// ---------- places to park ----------
export const KIND = { park: ['Parking lot', 'P'], check: ['Hunter check station', 'C'], boat: ['Boat ramp', 'B'], trail: ['Trailhead', 'T'] };
const KINDS = { 'Parking Lot': 'park', 'Hunter Check Station': 'check', 'Boat Access': 'boat' };
const words = s => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return /^(null|none)?$/i.test(s) ? '' : s; };
export function lotOf(f) {
  const p = f.properties || {}, k = KINDS[words(p.STRUCTURE)], c = f.geometry?.coordinates; if (!k || !c) return null; const no = words(p.STRUCTURE1), part = words(p.STRUCTUR_2);
  return { k, n: [KIND[k][0] + (no && no !== 'P' && k !== 'boat' ? (/^[\dA-Z/-]{1,6}$/i.test(no) ? ` ${no}` : `: ${no}`) : ''), part].filter(Boolean).join(', '), w: words(p.SITE_NAME), at: c.slice(0, 2) };
}
// The state list first from the phone, then freshened once a month when there is a signal.
export async function loadLots(onReady) {
  const box = globalThis.caches && await caches.open(SAVED).catch(() => null), url = 'https://beefcake.local/lots', hit = await box?.match(url), old = hit && await hit.json().catch(() => null); if (old) { lots = old.l; onReady?.(); }
  if (old && Date.now() - old.at < LOTS) return true;
  try { const d = await get(DNR + new URLSearchParams({ where: "STRUCTURE IN ('Parking Lot','Hunter Check Station','Boat Access')", outFields: 'SITE_NAME,STRUCTURE,STRUCTURE1,STRUCTUR_2', outSR: 4326, geometryPrecision: 5, returnGeometry: true, f: 'geojson' })), l = d.features.map(lotOf).filter(Boolean); if (!l.length) throw new Error('Empty'); lots = l; await box?.put(url, new Response(JSON.stringify({ at: Date.now(), l }))); onReady?.(); return true; } catch { return !!old; }
}
export const haveLots = () => lots.length > 0;
export const parks = () => [...fed.parks, ...lots];
// Places to park in or right beside a site, closest to `from` first.
export function parksFor(box, from) { if (!box) return []; const b = padBox(box, 250); return parks().filter(p => p.k !== 'boat' && p.at[0] >= b[0] && p.at[0] <= b[2] && p.at[1] >= b[1] && p.at[1] <= b[3]).map(p => ({ ...p, far: distance(from, p.at) })).sort((x, y) => x.far - y.far); }
// ---------- roads ----------
// Census codes: highways and local roads are plain. 1500 is a rough track. Private roads (1740), footpaths, stairs and bike paths are dropped.
const PLAIN = new Set(['S1100', 'S1200', 'S1400', 'S1630', 'S1640', 'S1730', 'S1780']);
export function roadOf(f) { const c = f.properties?.MTFCC, g = f.geometry; if (!g || !/LineString$/.test(g.type) || !(PLAIN.has(c) || c === 'S1500')) return null; return { n: words(f.properties.NAME), k: c === 'S1500' ? 'rough' : c === 'S1400' || c > 'S1500' ? 'road' : 'main', l: g.type === 'LineString' ? [g.coordinates] : g.coordinates }; }
export const ask = (t, layer) => `${CENSUS}/${layer}/query?${new URLSearchParams({ where: '1=1', geometry: edges(t).map(v => v.toFixed(5)).join(), geometryType: 'esriGeometryEnvelope', inSR: 4326, spatialRel: 'esriSpatialRelIntersects', outFields: 'NAME,MTFCC', returnGeometry: true, outSR: 4326, geometryPrecision: 5, maxAllowableOffset: .00004, f: 'geojson' })}`;
const YES = new Map(), busy = new Map(); let rest = 0; const urlOf = t => `https://beefcake.local/roads/${t.z}/${t.x}/${t.y}`;
async function square(t) {
  const key = `${t.x}/${t.y}`; if (YES.has(key)) return YES.get(key); if (busy.has(key)) return busy.get(key);
  const job = (async () => {
    const [box, kept] = globalThis.caches ? await Promise.all([STORE, SAVED].map(n => caches.open(n).catch(() => null))) : [], hit = await box?.match(urlOf(t)) || await kept?.match(urlOf(t)), old = hit && await hit.json().catch(() => null); let l;
    if (old && Date.now() - old.at < FRESH) l = old.l; else try { if (rest > Date.now()) throw new Error('resting'); l = (await Promise.all([2, 6, 8].map(n => get(ask(t, n))))).flatMap(d => d.features.map(roadOf).filter(Boolean)); box?.put(urlOf(t), new Response(JSON.stringify({ at: Date.now(), l }))).then(() => box.keys()).then(k => Promise.all(k.slice(0, Math.max(0, k.length - KEEP)).map(x => box.delete(x)))).catch(() => {}); } catch (e) { if (old) l = old.l; else { rest = Math.max(rest, Date.now() + 10000); throw e; } }
    YES.set(key, l); if (YES.size > 50) YES.delete(YES.keys().next().value); return l;
  })(); busy.set(key, job); try { return await job; } finally { busy.delete(key); }
}
const tiles = b => { const n = 2 ** Z, X = lo => Math.floor((lo + 180) / 360 * n), Y = la => Math.floor((1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2 * n), out = []; for (let x = X(b[0]); x <= X(b[2]); x++) for (let y = Y(b[3]); y <= Y(b[1]); y++) out.push({ z: Z, x, y }); return out; };
// Only squares near hunting land are worth asking for.
export const squaresIn = b => tiles(b).filter(t => { const e = edges(t); return land.some(u => meet(u, e)); });
let turn = 0; export const stop = () => { turn++; };
export async function onScreen(view, onPart) {
  const id = ++turn, all = [], own = fed.roads.filter(r => meet(r.box, view)); let missed = 0; onPart(all, own, false, 0);
  await Promise.all(squaresIn(view).slice(0, 24).map(async t => { try { all.push(...await square(t)); } catch { missed++; } if (id === turn) onPart(all, own, false, missed); })); if (id === turn) onPart(all, own, true, missed);
}
// Is a road open to cars on this day? 'yes', 'no', or 'ask' when the agency does not say.
export function openOn(dates, day) { if (dates === 'all') return 'yes'; const m = /^(\d\d)\/(\d\d)-(\d\d)\/(\d\d)$/.exec(dates || ''); if (!m) return 'ask'; const d = day.slice(5, 7) + day.slice(8, 10), a = m[1] + m[2], b = m[3] + m[4]; return (a <= b ? d >= a && d <= b : d >= a || d <= b) ? 'yes' : 'no'; }
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const datesSay = d => { const m = /^(\d\d)\/(\d\d)-(\d\d)\/(\d\d)$/.exec(d || ''); return d === 'all' ? 'Open to cars all year' : m ? `Open to cars ${MON[m[1] - 1]} ${+m[2]} to ${MON[m[3] - 1]} ${+m[4]}` : 'Opening dates are not listed. Check signs and gates.'; };
// ---------- inside a saved map ----------
export async function keep(box, tick, signal) {
  const l = squaresIn(box); if (l.length > MOST || !globalThis.caches) return { got: 0, missed: 0, tooBig: l.length > MOST }; const store = await caches.open(SAVED); let next = 0, got = 0, missed = 0;
  await Promise.all([0, 1].map(async () => { while (next < l.length && !signal?.aborted) { const t = l[next++]; let v = null; for (let go = 0; go < 2 && !v && !signal?.aborted; go++) { try { v = await square(t); } catch { rest = 0; await new Promise(r => setTimeout(r, 800)); } } if (v) { await store.put(urlOf(t), new Response(JSON.stringify({ at: Date.now(), l: v }))); got++; } else missed++; tick?.(got + missed, l.length); } })); return { got, missed, tooBig: false };
}
export async function drop(box, others) { if (!globalThis.caches) return; const need = new Set(others.flatMap(b => squaresIn(b).map(urlOf))), store = await caches.open(SAVED); await Promise.all(squaresIn(box).map(urlOf).filter(u => !need.has(u)).map(u => store.delete(u))); }
