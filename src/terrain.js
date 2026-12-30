// Everything drawn from ground height: contour lines, hill colors and shading, and the 3D view.
// To change how the topo map looks, change the numbers in LOOK. Heights are in feet, zoom 10 is a county, zoom 14 is a hunting area.
import mlcontour from 'maplibre-contour'; import { tile, LAYERS } from './tiles.js'; import { along, destination, distance } from './geo.js'; import { steepPixels, saddlesNear, slopeOf, sunAt, inSight, SIGHT } from './scout.js';
const FT = 3.28084;
export const LOOK = {
  // zoom: [feet between thin lines, feet between thick lines]
  every: { 9: [200, 1000], 10: [100, 500], 11: [40, 200], 12: [20, 100], 13: [20, 100], 14: [10, 50] },
  // on the satellite picture lines are light with a dark edge, because the ground is dark
  sat: { light: { thin: '#ffeeb0', thick: '#ffe48c', fade: .34, wide: .75, edge: .35 }, bold: { thin: '#fff0b8', thick: '#ffd23f', fade: .7, wide: 1.05, edge: .55 }, label: '#fff3c4', edge: '#241500' },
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
  { id: 'contour-edge', type: 'line', source: 'contours', 'source-layer': 'contours', filter: ['>', ['get', 'level'], 0], layout: { 'line-join': 'round', ...none }, paint: { 'line-color': LOOK.sat.edge, 'line-opacity': .55, 'line-width': z(9, 1.8, 12, 3, 14, 4.2, 17, 6.5) } },
  { id: 'contour', type: 'line', source: 'contours', 'source-layer': 'contours', filter: ['==', ['get', 'level'], 0], layout: { 'line-join': 'round', ...none }, paint: { 'line-color': LOOK.thin, 'line-opacity': .85, 'line-width': z(9, .4, 12, .6, 14, .85, 17, 1.7) } },
  { id: 'contour-thick', type: 'line', source: 'contours', 'source-layer': 'contours', filter: ['>', ['get', 'level'], 0], layout: { 'line-join': 'round', ...none }, paint: { 'line-color': LOOK.thick, 'line-width': z(9, .9, 12, 1.6, 14, 2.1, 17, 3.6) } },
];
export const labels = [{ id: 'contour-names', type: 'symbol', source: 'contours', 'source-layer': 'contours', minzoom: 11, filter: ['>', ['get', 'level'], 0], layout: { 'symbol-placement': 'line', 'symbol-spacing': 260, 'text-field': ['concat', ['to-string', ['get', 'ele']], ' ft'], 'text-font': ['Beefcake Regular'], 'text-size': 13, 'text-padding': 4, ...none }, paint: { 'text-color': LOOK.label, 'text-halo-color': LOOK.paper, 'text-halo-width': 2 } },
  { id: 'saddle-dots', type: 'circle', source: 'saddles', minzoom: 11, layout: none, paint: { 'circle-radius': 8, 'circle-color': '#b517ff', 'circle-stroke-width': 3, 'circle-stroke-color': '#fff' } },
  { id: 'saddle-names', type: 'symbol', source: 'saddles', minzoom: 11, layout: { 'text-field': 'Saddle', 'text-font': ['Beefcake Regular'], 'text-size': 14, 'text-anchor': 'top', 'text-offset': [0, .8], ...none }, paint: { 'text-color': '#fff', 'text-halo-color': '#4d0a6e', 'text-halo-width': 2 } }];
const WIDE = { contour: [.4, .6, .85, 1.7], 'contour-thick': [.9, 1.6, 2.1, 3.6] };
const vis = (map, l, on) => map.setLayoutProperty(l, 'visibility', on ? 'visible' : 'none');
// The satellite picture gets shading in 3D only, so the hills read as hills.
export function show(map, topo, three, { steep, saddles, lines = 'bold' } = {}) {
  map.setPaintProperty('fill', 'fill-opacity', three ? .03 : topo ? .08 : .13); // less orange tint, so the ground shows
  const over = !topo && LOOK.sat[lines], P = (l, k, v) => map.setPaintProperty(l, k, v); vis(map, 'relief', topo); vis(map, 'contour-edge', over); for (const l of ['contour', 'contour-thick', 'contour-names']) vis(map, l, topo || over);
  P('contour', 'line-color', over ? over.thin : LOOK.thin); P('contour', 'line-opacity', over ? over.fade : .85); P('contour-thick', 'line-color', over ? over.thick : LOOK.thick); if (over) P('contour-edge', 'line-opacity', over.edge); P('contour-names', 'text-color', over ? LOOK.sat.label : LOOK.label); P('contour-names', 'text-halo-color', over ? LOOK.sat.edge : LOOK.paper);
  for (const [l, w] of Object.entries(WIDE)) { const k = over ? over.wide : 1; P(l, 'line-width', z(9, w[0] * k, 12, w[1] * k, 14, w[2] * k, 17, w[3] * k)); }
  P('bg', 'background-color', three && !topo ? '#56634a' : '#9aa79b'); vis(map, 'shade', topo || three); map.setPaintProperty('shade', 'hillshade-exaggeration', topo ? .8 : .75);
  vis(map, 'steep', !!steep); for (const l of ['saddle-dots', 'saddle-names']) vis(map, l, !!saddles); if (saddles) markSaddles(map); else marked = null;
}
let marked = null, marking = 0, allowed = () => true; export const saddlesWhere = f => { allowed = f; };
// Look for saddles around the middle of the screen, and again after moving a mile or so.
export async function markSaddles(map) {
  const c = map.getCenter(); if (map.getZoom() < 11 || (marked && marked.distanceTo(c) < 1800)) return; const n = ++marking; marked = c;
  try { const l = await saddlesNear([c.lng, c.lat], (z, x, y) => dem.getDemTile(z, x, y), allowed); if (n === marking) map.getSource('saddles').setData({ type: 'FeatureCollection', features: l.map(s => ({ type: 'Feature', properties: { score: s.score }, geometry: { type: 'Point', coordinates: s.at } })) }); } catch { if (n === marking) marked = null; }
}
// ---------- 3D ----------
export const PITCH = 62, EYE_FT = 90; // EYE_FT: how high the Stand here view is. Lower than about 60 and the ground nearby turns to a blur.
const PAD = { top: 0, left: 0, right: 0, bottom: 0 };
export function raise(map, times) { map.setTerrain({ source: 'ground', exaggeration: times }); }
export function open3d(map, { center, zoom, times, low }) {
  map.setCenterClampedToGround(true); map.setMaxPitch(78); raise(map, times); map.setSky({ 'sky-color': '#7fb2dc', 'horizon-color': '#e8f1f5', 'fog-color': '#dfe8ea', 'sky-horizon-blend': .6, 'horizon-fog-blend': .6, 'fog-ground-blend': .85 });
  map.dragRotate.enable(); map.touchZoomRotate.enableRotation(); map.touchPitch.enable(); map.easeTo({ center, zoom, pitch: PITCH, bearing: 0, padding: { ...PAD, bottom: low }, duration: 700 });
}
export function close3d(map) {
  land(); leaveEye(map); sun(map, null); map.dragRotate.disable(); map.touchZoomRotate.disableRotation(); map.touchPitch.disable(); map.stop(); map.setCenterClampedToGround(true); map.jumpTo({ pitch: 0, bearing: 0, padding: PAD, elevation: 0 }); map.setTerrain(null); map.setMaxPitch(60);
}
// ---------- standing at a spot, looking out ----------
let eye = null; const gestures = ['dragPan', 'scrollZoom', 'boxZoom', 'dragRotate', 'keyboard', 'doubleClickZoom', 'touchZoomRotate', 'touchPitch'];
const aim = map => { map.jumpTo({ ...map.calculateCameraOptionsFromCameraLngLatAltRotation(eye.at, eye.alt, eye.turn, eye.tip), padding: PAD }); };
export async function standAt(map, at, turn = map.getBearing()) {
  const ft = await heightAt(at); map.stop(); map.setCenterClampedToGround(true); eye = { at, alt: (ft + EYE_FT) / FT, turn, tip: 80 }; gestures.forEach(g => map[g].disable()); map.setMaxZoom(23); map.setMaxPitch(88); raise(map, 1); aim(map);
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
// ---------- flying ----------
// One engine moves the camera for all of these: circling, flying a line, and the thumb pads.
export const PACE = { Slow: .5, Normal: 1, Fast: 2.2 }, FLY = { turn: 16, line: 95, stick: 85 }; // degrees a second, meters a second along a line, degrees a second at full stick
let ride = null; const M_PER_PX = (map) => 78271.517 * Math.cos(map.getCenter().lat * Math.PI / 180) / 2 ** map.getZoom();
export const land = () => { ride = null; }, riding = () => ride;
function go(map, r) {
  land(); map.stop(); map.setCenterClampedToGround(r.kind !== 'stick'); ride = r; r.last = null;
  const step = now => { if (ride !== r) return; const dt = Math.min(.1, (now - (r.last ?? now)) / 1000); r.last = now; if (!r.paused && dt > 0) r.move(dt); if (ride === r) requestAnimationFrame(step); }; requestAnimationFrame(step); return r;
}
export const spin = (map, pace) => go(map, { kind: 'spin', pace, move(dt) { map.jumpTo({ bearing: map.getBearing() + FLY.turn * this.pace * dt }); } });
export function fly(map, line, pace, { tick, done }) {
  const p = along(line, 600), long = line.slice(1).reduce((t, c, i) => t + distance(line[i], c), 0), n = p.length - 1, speed = Math.min(FLY.line, long / 5), from = { c: map.getCenter().toArray(), z: map.getZoom(), p: map.getPitch(), b: map.getBearing() }, mix = (a, b, k) => a + (b - a) * k, ahead = Math.max(2, Math.round(120 / (long / n))), Z = long < 500 ? 15.6 : 15;
  let turn = from.b, ease = 0; const at = k => { const i = Math.min(n - 1, Math.floor(k)), f = k - i; return [0, 1].map(q => mix(p[i][q], p[i + 1][q], f)); };
  return go(map, { kind: 'fly', pace, k: 0, seek(v) { this.k = v * n; this.paused || (this.last = null); this.put(0); }, share() { return this.k / n; },
    put(dt) { const c = at(this.k), a = p[Math.min(n, Math.floor(this.k) + ahead)], e = this.k + 1 < n && (a[0] !== c[0] || a[1] !== c[1]), want = e ? Math.atan2((a[0] - c[0]) * Math.cos(c[1] * Math.PI / 180), a[1] - c[1]) * 180 / Math.PI : turn; turn += ((want - turn + 540) % 360 - 180) * (dt ? 1 - Math.exp(-dt * 2.4 * Math.max(1, this.pace)) : 1); ease = Math.min(1, dt ? ease + dt / .7 : 1); const s = ease * ease * (3 - 2 * ease); map.jumpTo({ center: [mix(from.c[0], c[0], s), mix(from.c[1], c[1], s)], zoom: mix(from.z, Z, s), pitch: mix(from.p, 58, s), bearing: turn }); tick(this.k / n); },
    move(dt) { this.k = Math.min(n, this.k + speed * this.pace * dt / (long / n)); this.put(dt); if (this.k >= n) { this.paused = true; done(); } } });
}
// Load the map squares along a line before flying it, so the ground is there when the camera arrives.
export async function warm(line, layer) {
  const want = new Map(); for (const [lo, la] of along(line, 60)) for (const [l, z] of [[layer, 13], [layer, 14], [layer, 15], ['dem', 13], ['dem', 14]]) { const N = 2 ** z, x = Math.floor((lo + 180) / 360 * N), y = Math.floor((1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2 * N); for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) want.set(`${l}${z}/${x + i}/${y + j}`, [l, { z, x: x + i, y: y + j }]); }
  const q = [...want.values()].slice(0, 500); await Promise.all(Array.from({ length: 6 }, async () => { while (q.length) { const [l, t] = q.shift(); await tile(l, t).catch(() => {}); } }));
}
// ---------- free flight: the two thumb pads ----------
// The camera itself moves here, like a drone. (Turning the map the usual way swings the camera around the middle of the screen.)
const RAD = Math.PI / 180, LENS = 1.5, LOOKS = [25, 76]; // LENS: camera distance in screen heights. LOOKS: how far down and up you can look, in degrees
const mppAt = (lat, zoom) => 40075016.686 * Math.cos(lat * RAD) / (512 * 2 ** zoom);
// Where the camera really is: behind the middle of the screen and up in the air.
export function cameraOf(map) {
  const c = map.getCenter().toArray(), tip = map.getPitch(), turn = map.getBearing(), far = LENS * map.getContainer().clientHeight * mppAt(c[1], map.getZoom());
  return { at: destination(c, turn + 180, far * Math.sin(tip * RAD)), alt: map.getCameraTargetElevation() + far * Math.cos(tip * RAD), turn, tip, far, ground: map.getCameraTargetElevation() };
}
// Point the map from that camera. The middle of the screen goes where the line of sight meets the ground. Its height is
// worked out from the camera, never the other way around, so land that is still loading cannot drop or lift you.
function place(map, cam) {
  const s = Math.sin(cam.tip * RAD), c = Math.cos(cam.tip * RAD), gap = d => { const p = destination(cam.at, cam.turn, d * s), g = map.queryTerrainElevation(p); return [cam.alt - d * c - (g || cam.ground), p]; };
  let lo = 0, hi = Math.max(cam.far, 50), n = 0; while (gap(hi)[0] > 0 && n++ < 24) { lo = hi; hi *= 1.25; } for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; gap(m)[0] > 0 ? lo = m : hi = m; }
  cam.far = hi; const at = gap(hi)[1]; cam.ground = map.queryTerrainElevation(at) || cam.ground;
  map.jumpTo({ center: at, zoom: Math.log2(40075016.686 * Math.cos(at[1] * RAD) * LENS * map.getContainer().clientHeight / (512 * hi)), bearing: cam.turn, pitch: cam.tip, elevation: cam.alt - hi * c });
}
// go: [right, forward] and see: [right, up], each from -1 to 1. Either one can be left out.
export function steer(map, { go: move, see }, pace = 1) {
  if (ride?.kind !== 'stick') {
    if (!move?.some(Boolean) && !see?.some(Boolean)) return; const cam = cameraOf(map), rise = Math.max(40, cam.alt - cam.ground), v = [0, 0, 0, 0]; let under = null, high = null, asking = false;
    // The height of the ground below you comes from the height squares, because the map does not load what is behind the view.
    const sound = () => { if (asking) return; asking = true; heightAt(cam.at).then(ft => { under = ft / FT * (map.getTerrain()?.exaggeration || 1); high ??= Math.max(40, cam.alt - under); }).catch(() => {}).finally(() => { asking = false; }); }; sound();
    go(map, { kind: 'stick', want: [0, 0, 0, 0], move(dt) {
      const k = 1 - Math.exp(-dt / .11); this.want.forEach((w, i) => { v[i] += (w - v[i]) * k; }); if (!this.want.some(Boolean) && v.every(x => Math.abs(x) < .01)) return land();
      cam.turn = (cam.turn + v[2] * FLY.stick * dt + 360) % 360; cam.tip = Math.max(LOOKS[0], Math.min(LOOKS[1], cam.tip + v[3] * 38 * dt)); const l = Math.hypot(v[0], v[1]);
      if (l > .001) { cam.at = destination(cam.at, cam.turn + Math.atan2(v[0], v[1]) / RAD, l * rise * 1.15 * this.pace * dt); sound(); if (high != null) cam.alt = Math.max(cam.alt + (under + high - cam.alt) * (1 - Math.exp(-dt / 1.4)), under + 30); }
      place(map, cam);
    } });
  }
  ride.pace = pace; const curve = x => x * Math.abs(x) ** .4; if (move) { ride.want[0] = curve(move[0]); ride.want[1] = curve(move[1]); } if (see) { ride.want[2] = see[0] * Math.abs(see[0]); ride.want[3] = see[1] * Math.abs(see[1]); }
}
// Height of the ground in feet, read straight from the height squares and smoothed between them.
export async function heightAt([lo, la]) {
  const Z = LAYERS.dem.max, S = 256, N = 2 ** Z * S, X = (lo + 180) / 360 * N - .5, Y = (1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2 * N - .5, x = Math.floor(X), y = Math.floor(Y), fx = X - x, fy = Y - y;
  const px = async (i, j) => { const t = await dem.getDemTile(Z, Math.floor(i / S), Math.floor(j / S)); return t.data[(j % S) * t.width + i % S]; }, [a, b, c, d] = await Promise.all([px(x, y), px(x + 1, y), px(x, y + 1), px(x + 1, y + 1)]);
  return ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy) * FT;
}
export const feetAt = async at => Math.round(await heightAt(at));
export const profile = async line => { const p = along(line, 300); return { pts: p, h: await Promise.all(p.map(heightAt)) }; };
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
