// Map pictures. The phone looks in saved areas first, then in recently seen maps, then online.
import { tilesFor, padBox } from './geo.js';
const USGS = 'https://basemap.nationalmap.gov/arcgis/rest/services';
export const LAYERS = {
  sat: { name: 'Satellite', url: t => `${USGS}/USGSImageryOnly/MapServer/tile/${t.z}/${t.y}/${t.x}`, kb: 23 },
  topo: { name: 'Topo', url: t => `${USGS}/USGSTopo/MapServer/tile/${t.z}/${t.y}/${t.x}`, kb: 15 },
  // Ground height. Each color in the picture stands for a height in meters. Contour lines, hill shading and 3D are all drawn from this.
  dem: { name: 'Terrain', url: t => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${t.z}/${t.x}/${t.y}.png`, kb: 85, max: 14 },
  hills: { name: 'Old shading, only here so it can be cleared from phones that saved it', url: t => `${USGS}/USGSShadedReliefOnly/MapServer/tile/${t.z}/${t.y}/${t.x}`, kb: 5 },
};
// What a saved map holds today. Areas saved before this changed are offered an update.
export const SAVES = ['sat', 'topo', 'dem'], current = a => SAVES.every(l => a.layers.includes(l));
export const Z0 = 9, Z1 = 16;
const SAVED = 'beefcake-saved-v1', RECENT = 'beefcake-recent-v1', RECENT_MAX = 2500;
let seen = 0;
export async function tile(layer, t, signal) {
  const url = LAYERS[layer].url(t);
  const hit = await (await caches.open(SAVED)).match(url) || await (await caches.open(RECENT)).match(url);
  if (hit) return hit.arrayBuffer();
  const r = await fetch(url, { signal }); if (!r.ok) throw new Error('Map square not available');
  const c = await caches.open(RECENT); c.put(url, r.clone()).catch(() => {});
  if (++seen % 200 === 0) c.keys().then(k => k.length > RECENT_MAX && Promise.all(k.slice(0, k.length - RECENT_MAX).map(x => c.delete(x))));
  return r.arrayBuffer();
}
// Terrain reaches a little past the box, because hills at the edge are drawn using the squares next door.
export const plan = (box, layers) => { const per = layers.map(l => ({ l, t: tilesFor(l === 'dem' ? padBox(box, 2500) : box, Z0, LAYERS[l].max || Z1) })); return { count: per.reduce((n, x) => n + x.t.length, 0), mb: Math.max(1, Math.round(per.reduce((n, x) => n + x.t.length * LAYERS[x.l].kb, 0) / 1024)), urls: per.flatMap(x => x.t.map(LAYERS[x.l].url)) }; };
export async function saveArea(urls, onStep, signal) {
  const c = await caches.open(SAVED), queue = [...new Set(urls)], total = queue.length; let done = 0, bytes = 0, bad = 0; const failed = [];
  const worker = async () => {
    for (let u; (u = queue.pop());) {
      if (signal?.aborted) return;
      if (bad >= 12) { failed.push(u); onStep?.(++done, total); continue; } // the signal is gone: stop trying and say so
      try {
        if (!await c.match(u)) {
          let r; for (let i = 0; i < 3; i++) { try { r = await fetch(u, { signal }); if (r.ok || r.status === 404) break; } catch (e) { if (signal?.aborted) return; } await new Promise(z => setTimeout(z, 400 * (i + 1))); }
          if (!r?.ok) throw new Error('missing'); const b = await r.blob(); bytes += b.size; bad = 0; await c.put(u, new Response(b, { headers: { 'content-type': b.type || 'image/jpeg' } }));
        }
      } catch (e) { if (e.name === 'QuotaExceededError') { signal?.abort?.(); throw e; } failed.push(u); bad++; }
      onStep?.(++done, total);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return { total, done, bytes, failed };
}
// Proof that an area will open with no signal: every square is looked up on the phone itself.
export async function verify(urls) { const have = new Set((await (await caches.open(SAVED)).keys()).map(r => r.url)); return urls.filter(u => !have.has(u)); }
export async function dropArea(urls, keepUrls) { const c = await caches.open(SAVED), keep = new Set(keepUrls); for (const u of urls) if (!keep.has(u)) await c.delete(u); }
