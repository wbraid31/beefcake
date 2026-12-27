// Everything drawn from ground height: contour lines, hill colors and shading, and the 3D view.
// To change how the topo map looks, change the numbers in LOOK. Heights are in feet, zoom 10 is a county, zoom 14 is a hunting area.
import mlcontour from 'maplibre-contour'; import { tile, LAYERS } from './tiles.js'; import { along, destination } from './geo.js'; import { steepPixels, saddlesNear, slopeOf, sunAt, inSight, SIGHT } from './scout.js';
const FT = 3.28084;
export const LOOK = {
  // zoom: [feet between thin lines, feet between thick lines]
  every: { 9: [200, 1000], 10: [100, 500], 11: [40, 200], 12: [20, 100], 13: [20, 100], 14: [10, 50] },
  thin: '#8a4b16', thick: '#5e2a05', label: '#4a1f00', paper: '#fff6e0',
  // height in feet, color: river bottoms are green, ridges are warm brown
  colors: [[250, '#8fc49a'], [360, '#b4d8a0'], [430, '#d9e6a6'], [510, '#f3e6a4'], [600, '#f2cf86'], [700, '#e5ae6b'], [820, '#cf8b56'], [1000, '#b06f4c']],
};
const dem = new mlcontour.DemSource({ url: 'dem/{z}/{x}/{y}', encoding: 'terrarium', maxzoom: LAYERS.dem.max, cacheSize: 80, worker: false, timeoutMs: 30000 });
// Heights come through the same saved-map store as every other map square, so contours work with no signal.
dem.manager.getTile = async (url, ctl) => { const [z, x, y] = url.split('/').slice(1).map(Number); return { data: new Blob([await tile('dem', { z, x, y }, ctl.signal)], { type: 'image/png' }) }; };
export const setup = maplibregl => dem.setupMaplibre(maplibregl);
// Steepness colors, made on the phone one square at a time.
export async function steepSquare(z, x, y) { const t = await dem.getDemTile(z, x, y), c = document.createElement('canvas'); c.width = t.width; c.height = t.height; c.getContext('2d').putImageData(new ImageData(steepPixels(t, z, y), t.width, t.height), 0, 0); return createImageBitmap(c); }
const height = { type: 'raster-dem', tiles: ['bf://dem/{z}/{x}/{y}'], tileSize: 256, maxzoom: LAYERS.dem.max, encoding: 'terrarium', attribution: 'Terrain: USGS 3DEP, Mapzen' };
export const sources = () => ({ height, ground: height, // MapLibre draws 3D ground more cleanly from its own copy
  contours: { type: 'vector', tiles: [dem.contourProtocolUrl({ multiplier: FT, thresholds: LOOK.every, elevationKey: 'ele', levelKey: 'level', contourLayer: 'contours', overzoom: 1 })], minzoom: 9, maxzoom: 15 },
  steep: { type: 'raster', tiles: ['bf://steep/{z}/{x}/{y}'], tileSize: 256, minzoom: 10, maxzoom: LAYERS.dem.max }, saddles: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } } });
const none = { visibility: 'none' }, z = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
// Colors go under the map picture, shading and lines go over it.
export const under = [{ id: 'relief', type: 'color-relief', source: 'height', layout: none, paint: { 'color-relief-color': ['interpolate', ['linear'], ['elevation'], ...LOOK.colors.flatMap(([ft, c]) => [ft / FT, c])] } }];
export const over = [
  { id: 'shade', type: 'hillshade', source: 'height', layout: none, paint: { 'hillshade-method': 'igor', 'hillshade-exaggeration': .8, 'hillshade-shadow-color': '#3b2a1a', 'hillshade-highlight-color': '#fffbe8', 'hillshade-illumination-anchor': 'map' } },
  { id: 'steep', type: 'raster', source: 'steep', minzoom: 10, layout: none, paint: { 'raster-opacity': .55, 'raster-fade-duration': 0 } },
  { id: 'contour', type: 'line', source: 'contours', 'source-layer': 'contours', filter: ['==', ['get', 'level'], 0], layout: { 'line-join': 'round', ...none }, paint: { 'line-color': LOOK.thin, 'line-opacity': .85, 'line-width': z(9, .4, 12, .6, 14, .85, 17, 1.7) } },
  { id: 'contour-thick', type: 'line', source: 'contours', 'source-layer': 'contours', filter: ['>', ['get', 'level'], 0], layout: { 'line-join': 'round', ...none }, paint: { 'line-color': LOOK.thick, 'line-width': z(9, .9, 12, 1.6, 14, 2.1, 17, 3.6) } },
];
export const labels = [{ id: 'contour-names', type: 'symbol', source: 'contours', 'source-layer': 'contours', minzoom: 11, filter: ['>', ['get', 'level'], 0], layout: { 'symbol-placement': 'line', 'symbol-spacing': 260, 'text-field': ['concat', ['to-string', ['get', 'ele']], ' ft'], 'text-font': ['Beefcake Regular'], 'text-size': 13, 'text-padding': 4, ...none }, paint: { 'text-color': LOOK.label, 'text-halo-color': LOOK.paper, 'text-halo-width': 2 } },
  { id: 'saddle-dots', type: 'circle', source: 'saddles', minzoom: 11, layout: none, paint: { 'circle-radius': 8, 'circle-color': '#b517ff', 'circle-stroke-width': 3, 'circle-stroke-color': '#fff' } },
  { id: 'saddle-names', type: 'symbol', source: 'saddles', minzoom: 11, layout: { 'text-field': 'Saddle', 'text-font': ['Beefcake Regular'], 'text-size': 14, 'text-anchor': 'top', 'text-offset': [0, .8], ...none }, paint: { 'text-color': '#fff', 'text-halo-color': '#4d0a6e', 'text-halo-width': 2 } }];
const LINES = ['relief', 'contour', 'contour-thick', 'contour-names'];
const vis = (map, l, on) => map.setLayoutProperty(l, 'visibility', on ? 'visible' : 'none');
// The satellite picture gets shading in 3D only, so the hills read as hills.
export function show(map, topo, three, { steep, saddles } = {}) {
  map.setPaintProperty('fill', 'fill-opacity', three ? .03 : topo ? .08 : .13); // less orange tint, so the ground shows
  for (const l of LINES) vis(map, l, topo); vis(map, 'shade', topo || three); map.setPaintProperty('shade', 'hillshade-exaggeration', topo ? .8 : .75);
  vis(map, 'steep', !!steep); for (const l of ['saddle-dots', 'saddle-names']) vis(map, l, !!saddles); if (saddles) markSaddles(map); else marked = null;
}
let marked = null, marking = 0;
// Look for saddles around the middle of the screen, and again after moving a mile or so.
export async function markSaddles(map) {
  const c = map.getCenter(); if (map.getZoom() < 11 || (marked && marked.distanceTo(c) < 1800)) return; const n = ++marking; marked = c;
  try { const l = await saddlesNear([c.lng, c.lat], (z, x, y) => dem.getDemTile(z, x, y)); if (n === marking) map.getSource('saddles').setData({ type: 'FeatureCollection', features: l.map(s => ({ type: 'Feature', properties: { score: s.score }, geometry: { type: 'Point', coordinates: s.at } })) }); } catch { if (n === marking) marked = null; }
}
// ---------- 3D ----------
export const PITCH = 62, EYE_FT = 90; // EYE_FT: how high the Stand here view is. Lower than about 60 and the ground nearby turns to a blur.
const PAD = { top: 0, left: 0, right: 0, bottom: 0 };
export function raise(map, times) { map.setTerrain({ source: 'ground', exaggeration: times }); }
export function open3d(map, { center, zoom, times, low }) {
  map.setMaxPitch(78); raise(map, times); map.setSky({ 'sky-color': '#7fb2dc', 'horizon-color': '#e8f1f5', 'fog-color': '#dfe8ea', 'sky-horizon-blend': .6, 'horizon-fog-blend': .6, 'fog-ground-blend': .85 });
  map.dragRotate.enable(); map.touchZoomRotate.enableRotation(); map.touchPitch.enable(); map.easeTo({ center, zoom, pitch: PITCH, bearing: 0, padding: { ...PAD, bottom: low }, duration: 1200 });
}
export function close3d(map) {
  leaveEye(map); sun(map, null); map.dragRotate.disable(); map.touchZoomRotate.disableRotation(); map.touchPitch.disable(); map.stop(); map.jumpTo({ pitch: 0, bearing: 0, padding: PAD }); map.setTerrain(null); map.setMaxPitch(60);
}
// Slow turn around the middle of the screen. Any touch stops it.
export const spin = map => map.easeTo({ bearing: map.getBearing() + 350, duration: 80000, easing: t => t });
// ---------- standing at a spot, looking out ----------
let eye = null; const gestures = ['dragPan', 'scrollZoom', 'boxZoom', 'dragRotate', 'keyboard', 'doubleClickZoom', 'touchZoomRotate', 'touchPitch'];
const aim = map => { map.jumpTo({ ...map.calculateCameraOptionsFromCameraLngLatAltRotation(eye.at, eye.alt, eye.turn, eye.tip), padding: PAD }); };
export async function standAt(map, at, turn = map.getBearing()) {
  const ft = await heightAt(at); map.stop(); eye = { at, alt: (ft + EYE_FT) / FT, turn, tip: 80 }; gestures.forEach(g => map[g].disable()); map.setMaxZoom(23); map.setMaxPitch(88); raise(map, 1); aim(map);
  const c = map.getCanvasContainer(); let from = null; eye.off = new AbortController(); const o = { signal: eye.off.signal };
  c.addEventListener('pointerdown', e => { from = from ? null : [e.clientX, e.clientY]; }, o); addEventListener('pointerup', () => { from = null; }, o); addEventListener('pointercancel', () => { from = null; }, o);
  addEventListener('pointermove', e => { if (!from) return; look(map, -(e.clientX - from[0]) * .2, (e.clientY - from[1]) * .12); from = [e.clientX, e.clientY]; }, o);
}
let due = 0; // redraw once a frame, however fast the finger moves
export function look(map, turn, tip = 0) { eye.turn = (eye.turn + turn + 360) % 360; eye.tip = Math.max(60, Math.min(87, eye.tip + tip)); due ||= requestAnimationFrame(() => { due = 0; if (eye) aim(map); }); }
export const standing = () => !!eye;
export function leaveEye(map) { if (!eye) return null; const was = eye; was.off.abort(); eye = null; gestures.forEach(g => map[g].enable()); map.setMaxPitch(78); map.setMaxZoom(19); return was; }
// ---------- sun ----------
// Shade the hills the way the sun would at a time of day. Pass null for the usual shading.
export function sun(map, t) {
  const c = map.getCenter(), s = t == null ? null : sunAt(t, [c.lng, c.lat]), P = (k, v) => map.setPaintProperty('shade', k, v);
  P('hillshade-method', s ? 'combined' : 'igor'); P('hillshade-illumination-direction', s ? Math.round(s.from) : 335); P('hillshade-illumination-altitude', s ? Math.max(2, Math.round(s.up)) : 45); P('hillshade-shadow-color', s ? '#10142e' : '#3b2a1a'); P('hillshade-highlight-color', s ? (s.up < 12 ? '#ffd08a' : '#fff3cf') : '#fffbe8'); if (s) P('hillshade-exaggeration', 1); return s;
}
// ---------- flying a line ----------
let flight = 0; export const landing = () => { flight = 0; };
export async function fly(map, line, onDone) {
  const p = along(line, 240), id = flight = Date.now(); let k = 0, last = null, turn = null; const long = Math.max(8000, Math.min(60000, p.length * 220));
  const step = now => { if (flight !== id) return onDone(); k += Math.max(0, now - (last ?? now)) / long * (p.length - 1); last = now; if (k >= p.length - 1) { flight = 0; return onDone(); } const i = Math.floor(k), f = k - i, at = [0, 1].map(q => p[i][q] + (p[i + 1][q] - p[i][q]) * f), a = p[Math.min(p.length - 1, i + 12)], want = Math.atan2((a[0] - at[0]) * Math.cos(at[1] * Math.PI / 180), a[1] - at[1]) * 180 / Math.PI; turn = turn == null ? want : turn + ((want - turn + 540) % 360 - 180) * .03; map.jumpTo({ center: at, bearing: turn, pitch: 70, zoom: 15.6 }); requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
// Height of the ground in feet, read straight from the height squares and smoothed between them.
export async function heightAt([lo, la]) {
  const Z = LAYERS.dem.max, S = 256, N = 2 ** Z * S, X = (lo + 180) / 360 * N - .5, Y = (1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2 * N - .5, x = Math.floor(X), y = Math.floor(Y), fx = X - x, fy = Y - y;
  const px = async (i, j) => { const t = await dem.getDemTile(Z, Math.floor(i / S), Math.floor(j / S)); return t.data[(j % S) * t.width + i % S]; }, [a, b, c, d] = await Promise.all([px(x, y), px(x + 1, y), px(x, y + 1), px(x + 1, y + 1)]);
  return ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy) * FT;
}
export const feetAt = async at => Math.round(await heightAt(at));
export const profile = line => Promise.all(along(line).map(heightAt));
// Shapes covering the ground a hunter in a stand could see. Trees are not counted.
export async function sightFrom(at) {
  const { step, rays: N, reach } = SIGHT, n = Math.floor(reach / step), turn = i => i * 360 / N, g = await heightAt(at) / FT, rays = await Promise.all(Array.from({ length: N }, (_, i) => Promise.all(Array.from({ length: n }, async (_, k) => await heightAt(destination(at, turn(i), (k + 1) * step)) / FT)))), out = []; let seen = 0, all = 0;
  inSight(g, rays).forEach((r, i) => { for (let k = 0; k < n; k++) { all += k + 1; if (!r[k]) continue; let e = k; while (e + 1 < n && r[e + 1]) all += ++e + 1; for (let q = k; q <= e; q++) seen += q + 1; const a = turn(i) - 180 / N, b = turn(i) + 180 / N, p = (d, t) => destination(at, t, d); out.push({ type: 'Polygon', coordinates: [[p((k + .5) * step, a), p((e + 1.5) * step, a), p((e + 1.5) * step, b), p((k + .5) * step, b), p((k + .5) * step, a)]] }); k = e; } });
  return { shapes: out, share: seen / all };
}
// Everything about one spot: height, steepness and the way it faces.
export async function groundAt([lo, la]) {
  const m = 12, dx = m / (111320 * Math.cos(la * Math.PI / 180)), dy = m / 110574, [c, w, e, n, s] = await Promise.all([[lo, la], [lo - dx, la], [lo + dx, la], [lo, la + dy], [lo, la - dy]].map(heightAt));
  return { ft: Math.round(c), ...slopeOf(w / FT, e / FT, n / FT, s / FT, m) };
}
