import * as maplibregl from 'maplibre-gl'; import 'maplibre-gl/dist/maplibre-gl.css';
import { tile, LAYERS, Z1 } from './tiles.js'; import { contains, edgeDistance, bbox, padBox, boxHas } from './geo.js';
maplibregl.setWorkerUrl(new URL('./lib/maplibre-gl-worker.mjs', document.baseURI).href);
maplibregl.addProtocol('bf', async (q, ctl) => { const [, l, z, x, y] = q.url.match(/bf:\/\/(\w+)\/(\d+)\/(\d+)\/(\d+)/); return { data: await tile(l, { z: +z, x: +x, y: +y }, ctl.signal) }; });
const fc = f => ({ type: 'FeatureCollection', features: f });
export let map, units = [], hunt = [], codes = [];
const OFF = a => ['==', ['slice', ['coalesce', ['get', 'c'], ''], codes.indexOf(a), codes.indexOf(a) + 1], 'n'];
const src = l => ({ type: 'raster', tiles: [`bf://${l}/{z}/{x}/{y}`], tileSize: 256, maxzoom: Z1, attribution: 'USGS The National Map' });
export function start({ data, area, activity, sites, center, zoom, onTap, onHold }) {
  const boxed = d => d.features.map(f => ({ ...f, box: bbox(f.geometry) })); units = boxed(data); hunt = boxed(area); codes = data.codes;
  const empty = { type: 'geojson', data: fc([]) };
  map = new maplibregl.Map({ container: 'map', center, zoom, minZoom: 5, maxZoom: 19, maxBounds: [[-94, 35.5], [-85, 43.5]], attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false,
    style: { version: 8, sources: { sat: src('sat'), topo: src('topo'), hills: src('hills'), units: { type: 'geojson', data, tolerance: .2 }, hunt: { type: 'geojson', data: area, tolerance: .2 }, sites: { type: 'geojson', data: fc(sites.filter(s => s.center).map(s => ({ type: 'Feature', properties: { id: s.id, status: 'none' }, geometry: { type: 'Point', coordinates: s.center } }))) }, tool: empty, path: empty, scent: empty },
      layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#9aa79b' } },
        { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-fade-duration': 0 } }, { id: 'topo', type: 'raster', source: 'topo', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 0 } },
        { id: 'hills', type: 'raster', source: 'hills', layout: { visibility: 'none' }, paint: { 'raster-opacity': .5, 'raster-fade-duration': 0 } },
        { id: 'fill', type: 'fill', source: 'hunt', paint: { 'fill-color': '#ffb000', 'fill-opacity': .13 } },
        { id: 'off', type: 'fill', source: 'units', filter: OFF(activity), paint: { 'fill-color': '#20242b', 'fill-opacity': .42 } },
        { id: 'no', type: 'fill', source: 'units', filter: ['==', ['get', 'hunt'], 'N'], paint: { 'fill-color': '#d6213f', 'fill-opacity': .36 } },
        { id: 'inner', type: 'line', source: 'units', minzoom: 11, paint: { 'line-color': '#fff', 'line-opacity': .75, 'line-width': 1.2, 'line-dasharray': [4, 3] } },
        { id: 'case', type: 'line', source: 'hunt', paint: { 'line-color': '#1a1200', 'line-opacity': .65, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.5, 15, 5.5] } },
        { id: 'line', type: 'line', source: 'hunt', paint: { 'line-color': '#ffb000', 'line-width': ['interpolate', ['linear'], ['zoom'], 8, .8, 15, 3] } },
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
// Gray out the units where the chosen hunt is not allowed.
export const showActivity = a => map.setFilter('off', OFF(a));
export const codeFor = (unit, a) => unit?.properties.c?.[codes.indexOf(a)] || '?';
// Which unit is this point in, and how far is the closest edge of huntable land?
export function locate(pt) {
  const at = l => l.filter(u => boxHas(u.box, pt) && contains(u.geometry, pt)), inside = at(units), area = at(hunt)[0];
  const unit = inside.find(u => u.properties.hunt === 'N') || inside[0] || area;
  let near = Infinity; for (const u of hunt) if (boxHas(padBox(u.box, 400), pt)) near = Math.min(near, edgeDistance(u.geometry, pt));
  return { unit, near };
}
export const siteBox = s => { const b = (hunt.some(u => u.properties.site === s.id) ? hunt : units).filter(u => u.properties.site === s.id).map(u => u.box); return b.length ? [Math.min(...b.map(x => x[0])), Math.min(...b.map(x => x[1])), Math.max(...b.map(x => x[2])), Math.max(...b.map(x => x[3]))] : null; };
export const marker = (el, at, anchor = 'center') => new maplibregl.Marker({ element: el, anchor }).setLngLat(at).addTo(map);
