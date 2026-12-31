// Property lines and owner names, read live from each county's own free map.
// Which counties are covered, and which name fields to read, is in public/data/parcels.json. To add a county, add a line there.
import { tilesFor, contains, bbox } from './geo.js';
export const SHOW = 14; // zoom where lines start to show. Farther out there are too many to be useful.
const Z = 14, STORE = 'beefcake-parcels-v1', SAVED = 'beefcake-parcels-saved-v1', KEEP = 400, FRESH = 60 * 864e5, YES = new Map(), busy = new Map(), bad = new Map(); let maps = {}, shapes = [];
export function setup(list, counties) { maps = list; shapes = counties.map(([name, polys]) => ({ name, geometry: { type: 'MultiPolygon', coordinates: polys }, box: bbox({ type: 'MultiPolygon', coordinates: polys }) })); }
const inBox = (b, [x, y]) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3], meet = (a, b) => a[0] <= b[2] && a[2] >= b[0] && a[1] <= b[3] && a[3] >= b[1];
export const countyAt = at => shapes.find(s => inBox(s.box, at) && contains(s.geometry, at))?.name || null;
export const mapOf = name => maps[name] || null;
// ---------- tidy names and sizes ----------
const KEEPUP = /^(LLC|LLP|LP|PLLC|USA|US|II|III|IV|JR|SR|NA|INC|TR|IDNR|IDOT|NFP|PC|FLP|USDA|FS|ETAL|ETUX|DNR|RR|CO|JT|TRS|ETVIR)$/;
export function tidy(s) {
  s = String(s ?? '').replace(/\s+/g, ' ').replace(/[\s,;&]+$/, '').trim(); if (!s || /^(null|none|n\/?a|unknown|0|-+)$/i.test(s)) return '';
  return /[a-z]/.test(s) ? s : s.split(' ').map(w => KEEPUP.test(w.replace(/[.,]/g, '')) ? w : w.toLowerCase().replace(/(^|[-'(/.])([a-z])/g, (_, a, b) => a + b.toUpperCase()).replace(/^Mc([a-z])/, (_, a) => 'Mc' + a.toUpperCase())).join(' ');
}
export function ownerOf(p, m) {
  if (m.join) return tidy(m.own.map(f => p[f]).filter(Boolean).join(' ')); // first, middle and last kept apart
  const l = []; for (const f of m.own) { const v = tidy(p[f]); if (v && !l.some(x => x.toLowerCase() === v.toLowerCase())) l.push(v); } return l.join(' & ');
}
const ring = (r, k) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] * k) * r[i][1] - (r[i][0] * k) * r[j][1]; return Math.abs(a) / 2 * 110900 ** 2; };
export function acresOf(g) { const k = Math.cos((g.type === 'Polygon' ? g.coordinates[0][0] : g.coordinates[0][0][0])[1] * Math.PI / 180) * 1.0038, one = p => ring(p[0], k) - p.slice(1).reduce((t, h) => t + ring(h, k), 0); return (g.type === 'Polygon' ? one(g.coordinates) : g.coordinates.reduce((t, p) => t + one(p), 0)) / 4046.856; }
export const prettyAcres = a => a < 1 ? 'Under 1 acre' : a < 10 ? `About ${a.toFixed(1)} acres` : `About ${Math.round(a).toLocaleString('en-US')} acres`;
// A point well inside the shape for its name, even when it is shaped like an L.
export function middle(g) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates, p = polys.reduce((a, b) => b[0].length && ring(b[0], 1) > ring(a[0], 1) ? b : a), b = bbox({ type: 'Polygon', coordinates: p }); let best = null;
  for (const f of [.5, .35, .65, .2, .8]) { const y = b[1] + (b[3] - b[1]) * f, xs = []; for (const r of p) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y) xs.push(r[i][0] + (y - r[i][1]) / (r[j][1] - r[i][1]) * (r[j][0] - r[i][0])); xs.sort((m, n) => m - n); for (let i = 0; i + 1 < xs.length; i += 2) { const w = xs[i + 1] - xs[i]; if (!best || w > best[0] * 1.15) best = [w, [(xs[i] + xs[i + 1]) / 2, y]]; } }
  return best ? best[1] : [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
}
// ---------- reading a county map ----------
const edges = t => { const n = 2 ** t.z, la = y => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI; return [t.x / n * 360 - 180, la(t.y + 1), (t.x + 1) / n * 360 - 180, la(t.y)]; };
export function ask(m, t, from = 0) { return `${m.url}/query?${new URLSearchParams({ where: '1=1', geometry: edges(t).map(v => v.toFixed(6)).join(), geometryType: 'esriGeometryEnvelope', inSR: 4326, spatialRel: 'esriSpatialRelIntersects', outFields: [m.id, ...m.own].filter(Boolean).join() || '*', returnGeometry: true, outSR: 4326, geometryPrecision: 6, maxAllowableOffset: .000008, ...(from ? { resultOffset: from } : {}), f: 'geojson' })}`; }
async function read(m, t) {
  const all = []; for (let from = 0, page = 0; page < 6; page++) {
    const c = new AbortController(), timer = setTimeout(() => c.abort(), 20000); let d; try { const r = await fetch(ask(m, t, from), { signal: c.signal }); d = await r.json(); } finally { clearTimeout(timer); }
    if (!Array.isArray(d?.features)) throw new Error(d?.error?.message || 'No answer'); all.push(...d.features); from += d.features.length; if (!d.features.length || !(d.exceededTransferLimit || d.properties?.exceededTransferLimit)) break;
  } return all;
}
// Only the shape and the owner's name are kept. Mailing addresses are never asked for.
const slim = (name, m, l) => l.filter(f => f.geometry && /Polygon$/.test(f.geometry.type)).map(f => { const id = `${name}/${f.id ?? f.properties?.[m.id] ?? middle(f.geometry).map(v => v.toFixed(5)).join()}`; return { id, owner: ownerOf(f.properties || {}, m), acres: +acresOf(f.geometry).toFixed(2), county: name, geometry: f.geometry }; });
async function square(name, t) {
  const m = maps[name], key = `${name}/${t.z}/${t.x}/${t.y}`; if (YES.has(key)) { const v = YES.get(key); YES.delete(key); YES.set(key, v); return v; } if (busy.has(key)) return busy.get(key); if (bad.get(name) > Date.now()) throw new Error('resting');
  const job = (async () => {
    const box = !m.nostore && globalThis.caches && await caches.open(STORE).catch(() => null), url = `https://beefcake.local/parcels/${key}`, hit = await box?.match(url) || (!m.nostore && globalThis.caches && await caches.open(SAVED).then(c => c.match(url)).catch(() => null)), old = hit && await hit.json().catch(() => null); let l;
    if (old && Date.now() - old.at < FRESH) l = old.l; else try { l = slim(name, m, await read(m, t)); box?.put(url, new Response(JSON.stringify({ at: Date.now(), l }))).then(() => box.keys()).then(k => k.length > KEEP && Promise.all(k.slice(0, k.length - KEEP).map(x => box.delete(x)))).catch(() => {}); } catch (e) { if (old) l = old.l; else { bad.set(name, Date.now() + 15000); throw e; } }
    for (const p of l) p.box = bbox(p.geometry); YES.set(key, l); if (YES.size > 90) YES.delete(YES.keys().next().value); return l;
  })(); busy.set(key, job); try { return await job; } finally { busy.delete(key); }
}
// Everything on the screen. onPart is called each time more land arrives, so lines appear as they load.
let turn = 0;
export async function onScreen(view, onPart) {
  const id = ++turn, list = shapes.filter(s => meet(s.box, view)), covered = list.filter(s => maps[s.name]), got = new Map(), failed = new Set(), tell = done => id === turn && onPart({ parcels: [...got.values()], failed: [...failed], done });
  const jobs = tilesFor(view, Z, Z).flatMap(t => covered.filter(s => meet(s.box, edges(t))).map(s => [s.name, t])); if (jobs.length > 60) return tell(true); let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (next < jobs.length && id === turn) { const [name, t] = jobs[next++]; try { for (const p of await square(name, t)) got.set(p.id, p); } catch { failed.add(name); } tell(false); } })); tell(true);
}
// Every piece on the screen with exactly the same owner name in the same county.
export const sameOwner = (list, p) => p.owner ? list.filter(x => x.county === p.county && x.owner === p.owner) : [p];
export const stop = () => { turn++; };
export const parcelAt = (list, at) => list.filter(p => inBox(p.box, at) && contains(p.geometry, at)).sort((a, b) => a.acres - b.acres)[0] || null;
// ---------- property lines inside a saved map ----------
export const MOST = 90; // squares in one saved map, so a county's server is never asked for too much
const squaresIn = box => { const list = shapes.filter(s => maps[s.name] && meet(s.box, box)); return tilesFor(box, Z, Z).flatMap(t => list.filter(s => meet(s.box, edges(t))).map(s => [s.name, t])); }, urlOf = (n, t) => `https://beefcake.local/parcels/${n}/${t.z}/${t.x}/${t.y}`;
// What a saved map can hold: how many squares, and which counties here do not allow it or have no free map.
export function plan(box) { const all = squaresIn(box), jobs = all.filter(([n]) => !maps[n].nostore), gaps = shapes.filter(s => meet(s.box, box) && (!maps[s.name] || maps[s.name].nostore)).map(s => s.name); return { jobs, gaps, tooBig: jobs.length > MOST }; }
export async function keep(box, tick, signal) {
  const { jobs, tooBig } = plan(box); if (tooBig || !globalThis.caches) return { got: 0, missed: 0, tooBig }; const store = await caches.open(SAVED); let next = 0, got = 0, missed = 0;
  await Promise.all(Array.from({ length: 3 }, async () => { while (next < jobs.length && !signal?.aborted) { const [n, t] = jobs[next++]; let l = null; for (let go = 0; go < 2 && !l && !signal?.aborted; go++) { try { l = await square(n, t); } catch { bad.delete(n); await new Promise(r => setTimeout(r, 800)); } } if (l) { await store.put(urlOf(n, t), new Response(JSON.stringify({ at: Date.now(), l }))); got++; } else missed++; tick?.(got + missed, jobs.length); } }));
  return { got, missed, tooBig: false };
}
// Remove a saved map's property lines, but keep squares another saved map still needs.
export async function drop(box, others) { if (!globalThis.caches) return; const need = new Set(others.flatMap(b => squaresIn(b).map(([n, t]) => urlOf(n, t)))), store = await caches.open(SAVED); await Promise.all(squaresIn(box).map(([n, t]) => urlOf(n, t)).filter(u => !need.has(u)).map(u => store.delete(u))); }
