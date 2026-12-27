// Everything drawn from ground height: contour lines, hill colors and shading, and the 3D view.
// To change how the topo map looks, change the numbers in LOOK. Heights are in feet, zoom 10 is a county, zoom 14 is a hunting area.
import mlcontour from 'maplibre-contour'; import { tile, LAYERS } from './tiles.js';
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
const height = { type: 'raster-dem', tiles: ['bf://dem/{z}/{x}/{y}'], tileSize: 256, maxzoom: LAYERS.dem.max, encoding: 'terrarium', attribution: 'Terrain: USGS 3DEP, Mapzen' };
export const sources = () => ({ height, ground: height, // MapLibre draws 3D ground more cleanly from its own copy
  contours: { type: 'vector', tiles: [dem.contourProtocolUrl({ multiplier: FT, thresholds: LOOK.every, elevationKey: 'ele', levelKey: 'level', contourLayer: 'contours', overzoom: 1 })], minzoom: 9, maxzoom: 15 } });
const none = { visibility: 'none' }, z = (...stops) => ['interpolate', ['linear'], ['zoom'], ...stops];
// Colors go under the map picture, shading and lines go over it.
export const under = [{ id: 'relief', type: 'color-relief', source: 'height', layout: none, paint: { 'color-relief-color': ['interpolate', ['linear'], ['elevation'], ...LOOK.colors.flatMap(([ft, c]) => [ft / FT, c])] } }];
export const over = [
  { id: 'shade', type: 'hillshade', source: 'height', layout: none, paint: { 'hillshade-method': 'igor', 'hillshade-exaggeration': .8, 'hillshade-shadow-color': '#3b2a1a', 'hillshade-highlight-color': '#fffbe8', 'hillshade-illumination-anchor': 'map' } },
  { id: 'contour', type: 'line', source: 'contours', 'source-layer': 'contours', filter: ['==', ['get', 'level'], 0], layout: { 'line-join': 'round', ...none }, paint: { 'line-color': LOOK.thin, 'line-opacity': .85, 'line-width': z(9, .4, 12, .6, 14, .85, 17, 1.7) } },
  { id: 'contour-thick', type: 'line', source: 'contours', 'source-layer': 'contours', filter: ['>', ['get', 'level'], 0], layout: { 'line-join': 'round', ...none }, paint: { 'line-color': LOOK.thick, 'line-width': z(9, .9, 12, 1.6, 14, 2.1, 17, 3.6) } },
];
export const labels = [{ id: 'contour-names', type: 'symbol', source: 'contours', 'source-layer': 'contours', minzoom: 11, filter: ['>', ['get', 'level'], 0], layout: { 'symbol-placement': 'line', 'symbol-spacing': 260, 'text-field': ['concat', ['to-string', ['get', 'ele']], ' ft'], 'text-font': ['Beefcake Regular'], 'text-size': 13, 'text-padding': 4, ...none }, paint: { 'text-color': LOOK.label, 'text-halo-color': LOOK.paper, 'text-halo-width': 2 } }];
const LINES = ['relief', 'contour', 'contour-thick', 'contour-names'];
// The satellite picture gets light shading in 3D only, so the hills read as hills.
export function show(map, topo, three) {
  map.setPaintProperty('fill', 'fill-opacity', three ? .03 : topo ? .08 : .13); // less orange tint, so the ground shows
  for (const l of LINES) map.setLayoutProperty(l, 'visibility', topo ? 'visible' : 'none');
  map.setLayoutProperty('shade', 'visibility', topo || three ? 'visible' : 'none'); map.setPaintProperty('shade', 'hillshade-exaggeration', topo ? .8 : .75);
}
// ---------- 3D ----------
export const PITCH = 62;
export function raise(map, times) { map.setTerrain({ source: 'ground', exaggeration: times }); }
export function open3d(map, { center, zoom, times }) {
  map.setMaxPitch(75); raise(map, times); map.setSky({ 'sky-color': '#7fb2dc', 'horizon-color': '#e8f1f5', 'fog-color': '#dfe8ea', 'sky-horizon-blend': .6, 'horizon-fog-blend': .6, 'fog-ground-blend': .85 });
  map.dragRotate.enable(); map.touchZoomRotate.enableRotation(); map.touchPitch.enable(); map.easeTo({ center, zoom, pitch: PITCH, bearing: 0, padding: { bottom: 150, top: 0, left: 0, right: 0 }, duration: 1200 });
}
export function close3d(map) {
  map.dragRotate.disable(); map.touchZoomRotate.disableRotation(); map.touchPitch.disable(); map.stop(); map.jumpTo({ pitch: 0, bearing: 0, padding: { bottom: 0, top: 0, left: 0, right: 0 } }); map.setTerrain(null); map.setMaxPitch(60);
}
// Height of the ground in feet at one point, read straight from the height squares.
export async function feetAt([lo, la]) {
  const Z = LAYERS.dem.max, N = 2 ** Z, X = (lo + 180) / 360 * N, Y = (1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2 * N, t = await dem.getDemTile(Z, Math.floor(X), Math.floor(Y)), x = Math.floor((X % 1) * t.width), y = Math.floor((Y % 1) * t.height);
  return Math.round(t.data[y * t.width + x] * FT);
}
