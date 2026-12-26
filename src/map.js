import * as maplibregl from 'maplibre-gl'; import 'maplibre-gl/dist/maplibre-gl.css';
import { tile, LAYERS, Z1 } from './tiles.js'; import { contains, edgeDistance, bbox, padBox, boxHas } from './geo.js';
maplibregl.setWorkerUrl(new URL('./lib/maplibre-gl-worker.mjs', document.baseURI).href);
maplibregl.addProtocol('bf', async (q, ctl) => { const [, l, z, x, y] = q.url.match(/bf:\/\/(\w+)\/(\d+)\/(\d+)\/(\d+)/); return { data: await tile(l, { z: +z, x: +x, y: +y }, ctl.signal) }; });
const fc = f => ({ type: 'FeatureCollection', features: f });
export let map, units = [];
const src = l => ({ type: 'raster', tiles: [`bf://${l}/{z}/{x}/{y}`], tileSize: 256, maxzoom: Z1, attribution: 'USGS The National Map' });
const edge = { good: '#ffb000', check: '#ffb000' };
export function start({ data, sites, center, zoom, onTap, onHold }) {
  units = data.features.map(f => ({ ...f, box: bbox(f.geometry) }));
  const empty = { type: 'geojson', data: fc([]) };
  map = new maplibregl.Map({ container: 'map', center, zoom, minZoom: 5, maxZoom: 19, maxBounds: [[-94, 35.5], [-85, 43.5]], attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false,
    style: { version: 8, sources: { sat: src('sat'), topo: src('topo'), hills: src('hills'), units: { type: 'geojson', data }, sites: { type: 'geojson', data: fc(sites.filter(s => s.center).map(s => ({ type: 'Feature', properties: { id: s.id, status: 'none' }, geometry: { type: 'Point', coordinates: s.center } }))) }, tool: empty, path: empty, scent: empty },
      layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#9aa79b' } },
        { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-fade-duration': 0 } }, { id: 'topo', type: 'raster', source: 'topo', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 0 } },
        { id: 'hills', type: 'raster', source: 'hills', layout: { visibility: 'none' }, paint: { 'raster-opacity': .5, 'raster-fade-duration': 0 } },
        { id: 'fill', type: 'fill', source: 'units', paint: { 'fill-color': ['match', ['get', 'hunt'], 'N', '#d6213f', 'Y', '#ffb000', '#ffb000'], 'fill-opacity': ['match', ['get', 'hunt'], 'N', .34, .13] } },
        { id: 'case', type: 'line', source: 'units', paint: { 'line-color': '#1a1200', 'line-opacity': .65, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.5, 15, 5.5] } },
        { id: 'line', type: 'line', source: 'units', filter: ['==', ['get', 'quality'], 'good'], paint: { 'line-color': ['match', ['get', 'hunt'], 'N', '#ff5a72', edge.good], 'line-width': ['interpolate', ['linear'], ['zoom'], 8, .8, 15, 3] } },
        { id: 'line-check', type: 'line', source: 'units', filter: ['!=', ['get', 'quality'], 'good'], paint: { 'line-color': edge.check, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, .8, 15, 3], 'line-dasharray': [3, 2] } },
        { id: 'scent', type: 'fill', source: 'scent', paint: { 'fill-color': '#fff', 'fill-opacity': .38, 'fill-outline-color': '#fff' } },
        { id: 'path', type: 'line', source: 'path', paint: { 'line-color': '#62d0ff', 'line-width': 4 } },
        { id: 'tool', type: 'line', source: 'tool', paint: { 'line-color': '#fff', 'line-width': 3, 'line-dasharray': [2, 1.4] } },
        { id: 'tool-pt', type: 'circle', source: 'tool', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 6, 'circle-color': '#fff', 'circle-stroke-width': 2, 'circle-stroke-color': '#111' } },
        { id: 'sites', type: 'circle', source: 'sites', maxzoom: 13, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 5, 11, 9], 'circle-color': ['match', ['get', 'status'], 'open', '#2fa85a', 'permit', '#f0a020', 'unverified', '#8b8fae', 'closed', '#8c2f33', '#fff'], 'circle-stroke-width': 2, 'circle-stroke-color': '#10201a' } }] } });
  map.on('error', e => { if (!/fetch|not available|abort|network|load failed/i.test(e.error?.message || '')) console.error(e.error); }); // missing map squares are normal with no signal
  styled = new Promise(r => map.once('style.load', r));
  map.touchZoomRotate.disableRotation(); map.touchPitch.disable();
  map.on('click', e => { const p = e.point, near = map.queryRenderedFeatures([[p.x - 14, p.y - 14], [p.x + 14, p.y + 14]], { layers: ['sites'] })[0]; onTap([e.lngLat.lng, e.lngLat.lat], near?.properties.id); });
  let timer, from; const stop = () => clearTimeout(timer);
  map.on('touchstart', e => { stop(); if (e.points.length > 1) return; from = e.point; timer = setTimeout(() => onHold([e.lngLat.lng, e.lngLat.lat]), 550); });
  map.on('touchmove', e => { if (from && Math.hypot(e.point.x - from.x, e.point.y - from.y) > 8) stop(); }); ['touchend', 'touchcancel', 'movestart'].forEach(k => map.on(k, stop));
  map.on('contextmenu', e => onHold([e.lngLat.lng, e.lngLat.lat]));
  return map;
}
// Wait for the map's own setup only. Waiting for pictures would hang the app with no signal.
let styled; export const ready = () => styled;
export const draw = (id, geoms) => map.getSource(id)?.setData(fc(geoms.map(geometry => ({ type: 'Feature', properties: {}, geometry }))));
export function base(which, hills) { for (const l of ['sat', 'topo']) map.setLayoutProperty(l, 'visibility', l === which ? 'visible' : 'none'); map.setLayoutProperty('hills', 'visibility', hills ? 'visible' : 'none'); }
export function paintSites(sites, status) { map.getSource('sites').setData(fc(sites.filter(s => s.center).map(s => ({ type: 'Feature', properties: { id: s.id, status: status?.[s.id] || 'none' }, geometry: { type: 'Point', coordinates: s.center } })))); }
// Which land is this point on, and how far is the closest line?
export function locate(pt) {
  const inside = units.filter(u => boxHas(u.box, pt) && contains(u.geometry, pt));
  const unit = inside.find(u => u.properties.hunt === 'N') || inside[0];
  let near = Infinity; for (const u of units) if (boxHas(padBox(u.box, 400), pt)) near = Math.min(near, edgeDistance(u.geometry, pt));
  return { unit, near };
}
export const siteBox = s => { const b = units.filter(u => u.properties.site === s.id).map(u => u.box); return b.length ? [Math.min(...b.map(x => x[0])), Math.min(...b.map(x => x[1])), Math.max(...b.map(x => x[2])), Math.max(...b.map(x => x[3]))] : null; };
export const marker = (el, at, anchor = 'center') => new maplibregl.Marker({ element: el, anchor }).setLngLat(at).addTo(map);
