// Map pictures. The phone looks in saved areas first, then in recently seen maps, then online.
import { tilesFor, padBox } from './geo.js';
const ILLINOIS = [-91.6, 36.9, -87.4, 42.6];
const USGS = 'https://basemap.nationalmap.gov/arcgis/rest/services';
export const LAYERS = {
  sat: { name: 'Satellite', url: t => `${USGS}/USGSImageryOnly/MapServer/tile/${t.z}/${t.y}/${t.x}`, kb: 23 },
  topo: { name: 'Topo', url: t => `${USGS}/USGSTopo/MapServer/tile/${t.z}/${t.y}/${t.x}`, kb: 15 },
  // Ground height. Each color in the picture stands for a height in meters. Contour lines, hill shading and 3D are all drawn from this.
  dem: { name: 'Terrain', url: t => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${t.z}/${t.x}/${t.y}.png`, kb: 85, max: 14 },
  hills: { name: 'Old shading, only here so it can be cleared from phones that saved it', url: t => `${USGS}/USGSShadedReliefOnly/MapServer/tile/${t.z}/${t.y}/${t.x}`, kb: 5 },
};
// What a saved map holds today. Areas saved before this changed are offered an update.
export const SAVES = ['sat', 'dem', 'topo'], current = a => SAVES.every(l => a.layers.includes(l));
export const Z0 = 9, Z1 = 16;
const SAVED = 'beefcake-saved-v1', RECENT = 'beefcake-recent-v1', RECENT_MAX = 2500;
let seen = 0, practice = false, onMiss = null;
// Practice mode shows only what is truly saved, so a map can be checked at home. onMiss is told when a place is not on the phone.
export const practise = on => { practice = on; }, tellMiss = f => { onMiss = f; };
export const noNet = () => practice || (typeof navigator !== 'undefined' && navigator.onLine === false);
// A weak signal can leave a download hanging forever, so every one gets a time limit.
async function grab(url, signal, ms = 20000) { const c = new AbortController(), stop = () => c.abort(), t = setTimeout(stop, ms); signal?.addEventListener('abort', stop); try { const r = await fetch(url, { signal: c.signal, cache: 'no-store' }); return { ok: r.ok, status: r.status, body: r.ok ? await r.blob() : null }; } finally { clearTimeout(t); signal?.removeEventListener('abort', stop); } }
export async function tile(layer, t, signal) {
  const url = LAYERS[layer].url(t);
  const hit = await (await caches.open(SAVED)).match(url) || (!practice && await (await caches.open(RECENT)).match(url));
  if (hit) return hit.arrayBuffer();
  if (noNet()) { if (t.z > 11 && layer !== 'dem') onMiss?.(t); throw new Error('Failed to load: this map square is not saved on the phone'); }
  const r = await fetch(url, { signal }); if (!r.ok) throw new Error('Map square not available');
  const c = await caches.open(RECENT); c.put(url, r.clone()).catch(() => {});
  if (++seen % 200 === 0) c.keys().then(k => k.length > RECENT_MAX && Promise.all(k.slice(0, k.length - RECENT_MAX).map(x => c.delete(x))));
  return r.arrayBuffer();
}
// Terrain reaches a little past the box, because hills at the edge are drawn using the squares next door.
// Satellite comes first and far-out squares before close-up ones, so a save that gets cut short still leaves a usable map.
export function plan(box, layers, z1 = Z1) {
  const order = SAVES.filter(l => layers.includes(l)).concat(layers.filter(l => !SAVES.includes(l))), wide = layers.includes('sat') ? tilesFor(ILLINOIS, 4, Z0 - 1).map(LAYERS.sat.url) : [];
  const per = order.map(l => ({ l, t: tilesFor(l === 'dem' ? padBox(box, 2500) : box, Z0, Math.min(z1, LAYERS[l].max || Z1)) })), count = per.reduce((n, x) => n + x.t.length, 0);
  return { count, mb: Math.max(1, Math.round(per.reduce((n, x) => n + x.t.length * LAYERS[x.l].kb, 0) / 1024)), urls: [...wide, ...per.flatMap(x => x.t.map(LAYERS[x.l].url))] };
}
// A big area is saved with less close-up detail instead of being turned away.
export const MOST = 9000;
export function fit(box, layers = SAVES) { const size = z => { let n = 0; for (const l of layers) { const top = Math.min(z, LAYERS[l].max || Z1), N = 2 ** top, Y = la => (1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2 * N; n += ((box[2] - box[0]) / 360 * N + 1) * (Y(box[1]) - Y(box[3]) + 1) * 4 / 3; } return n; }; for (let z1 = Z1; z1 >= 13; z1--) if (size(z1) <= MOST) return { ...plan(box, layers, z1), z1 }; return null; }
// One pass over the squares. Ones already on the phone are skipped, so running it again picks up where it left off.
export async function saveArea(urls, onStep, signal) {
  const c = await caches.open(SAVED), have = new Set((await c.keys()).map(r => r.url)), all = [...new Set(urls)], queue = all.filter(u => !have.has(u)), total = all.length, failed = [], none = []; let next = 0, bytes = 0, bad = 0, done = total - queue.length; onStep?.(done, total);
  const worker = async () => {
    while (next < queue.length && !signal?.aborted && bad < 10) {
      const u = queue[next++]; let r = null;
      for (let i = 0; i < 3 && !signal?.aborted; i++) { try { r = await grab(u, signal); if (r.ok || r.status === 404) break; } catch { r = null; } if (bad >= 10) break; await new Promise(z => setTimeout(z, 400 * (i + 1))); }
      if (signal?.aborted) return;
      if (r?.ok) { await c.put(u, new Response(r.body, { headers: { 'content-type': r.body.type || 'image/jpeg' } })); bytes += r.body.size; bad = 0; onStep?.(++done, total); }
      else if (r?.status === 404) { none.push(u); bad = 0; onStep?.(++done, total); } // the map server has no picture there, so there is nothing to save
      else { failed.push(u); bad++; }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker)); failed.push(...queue.slice(next)); return { total, done, bytes, failed, none };
}
// Proof that an area will open with no signal: every square is looked up on the phone itself.
export async function verify(urls) { const have = new Set((await (await caches.open(SAVED)).keys()).map(r => r.url)); return urls.filter(u => !have.has(u)); }
export async function dropArea(urls, keepUrls) { const c = await caches.open(SAVED), keep = new Set(keepUrls); for (const u of urls) if (!keep.has(u)) await c.delete(u); }
