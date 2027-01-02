import * as maplibregl from 'maplibre-gl'; import 'maplibre-gl/dist/maplibre-gl.css';
import { tile, LAYERS, Z1, noNet } from './tiles.js'; import { MAPPED } from './rules.js'; import * as T3 from './terrain.js'; import { middle } from './parcels.js'; import { contains, edgeDistance, bbox, padBox, boxHas } from './geo.js';
maplibregl.setWorkerUrl(new URL('./lib/maplibre-gl-worker.mjs', document.baseURI).href);
maplibregl.addProtocol('bf', async (q, ctl) => { const [, l, z, x, y] = q.url.match(/bf:\/\/(\w+)\/(\d+)\/(\d+)\/(\d+)/); return { data: l === 'steep' ? await T3.steepSquare(+z, +x, +y) : await tile(l, { z: +z, x: +x, y: +y }, ctl.signal) }; });
T3.setup(maplibregl); T3.saddlesWhere(at => huntable(at));
const pt = (n, x, y, more) => ({ type: 'Feature', properties: { n, ...more }, geometry: { type: 'Point', coordinates: [x, y] } });
const fc = f => ({ type: 'FeatureCollection', features: f });
export const STATUS = { none: '#ff9f1a', open: '#35d07f', permit: '#ffd43b', unverified: '#b6baf2', closed: '#e0555f' }, SEL = '#00e5ff';
export const ROAD = { road: '#ffffff', open: '#b9f56b', shut: '#ff5a4f', ask: '#ffd43b' }, PARK = { park: '#1766d6', check: '#8a3ffc', boat: '#0b7f8c', trail: '#4b6b1f' };
const NONE = ['==', ['get', 'site'], '-'], WATER = { 'text-color': '#bfe6ff', 'text-halo-color': '#0b2433', 'text-halo-width': 1.6 };
export let map, units = [], hunt = [], codes = [];
const OFF = a => ['==', ['slice', ['coalesce', ['get', 'c'], ''], codes.indexOf(a), codes.indexOf(a) + 1], 'n'];
const src = l => ({ type: 'raster', tiles: [`bf://${l}/{z}/{x}/{y}`], tileSize: 256, maxzoom: Z1, attribution: 'USGS The National Map' });
export const short = n => n.replace(/ ?State (Fish and Wildlife|Recreation|Natural|Habitat|Wildlife Management) Area/i, '').replace(/ (State (Park|Forest|Historic Site)|National Wildlife Refuge|National Forest|Pheasant Habitat Area|Federal Lands|Nature Preserve|Land and Water Reserve|State Waterfowl Management Area)\b.*$/i, '').replace(/- ?$/, '').trim();
const sitePts = (sites, status, sel) => fc(sites.filter(s => s.center).map(s => ({ type: 'Feature', properties: { id: s.id, name: short(s.name), status: status?.[s.id] || 'none', drawn: hunt.some(u => u.properties.site === s.id) ? 1 : 0, sel: s.id === sel ? 1 : 0 }, geometry: { type: 'Point', coordinates: s.center } })));
export function start({ data, area, places, sites, center, zoom, onTap, onHold }) {
  const boxed = d => d.features.map(f => ({ ...f, box: bbox(f.geometry) })); units = boxed(data); hunt = boxed(area); codes = data.codes;
  const empty = { type: 'geojson', data: fc([]) };
  map = new maplibregl.Map({ container: 'map', center, zoom, minZoom: 5, maxZoom: 19, maxBounds: [[-94, 35.5], [-85, 43.5]], attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false,
    style: { version: 8, sources: { sat: src('sat'), topo: src('topo'), ...T3.sources(), units: { type: 'geojson', data, tolerance: .2 }, hunt: { type: 'geojson', data: area, tolerance: .2 }, sites: { type: 'geojson', data: sitePts(sites) },
        counties: { type: 'geojson', data: places.countyLines, tolerance: .3 }, names: { type: 'geojson', data: fc([...places.county.map(([n, x, y]) => pt(n, x, y, { k: 'county' })), ...places.towns.map(([n, , x, y, p]) => pt(n, x, y, { k: 'town', p })), ...places.water.map(([n, x, y, a]) => pt(n, x, y, { k: 'water', p: a }))]) }, rivers: { type: 'geojson', data: fc(places.rivers), tolerance: .5 }, spot: empty, tool: empty, path: empty, scent: empty, sight: empty, walk: empty, zones: empty, zoneNames: empty, parcels: empty, owners: empty, parcel: empty, roads: empty, parks: empty },
      layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#9aa79b' } },
        { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-fade-duration': 0 } }, ...T3.under, { id: 'topo', type: 'raster', source: 'topo', layout: { visibility: 'none' }, paint: { 'raster-fade-duration': 0, 'raster-opacity': .5 } }, ...T3.over,
        { id: 'fill', type: 'fill', source: 'hunt', paint: { 'fill-color': STATUS.none, 'fill-opacity': .13 } },
        { id: 'off', type: 'fill', source: 'units', filter: NONE, paint: { 'fill-color': '#20242b', 'fill-opacity': .3 } },
        { id: 'no', type: 'fill', source: 'units', filter: ['==', ['get', 'hunt'], 'N'], paint: { 'fill-color': '#d6213f', 'fill-opacity': .36 } },
        { id: 'inner', type: 'line', source: 'units', minzoom: 11, paint: { 'line-color': '#fff', 'line-opacity': .75, 'line-width': 1.2, 'line-dasharray': [4, 3] } },
        { id: 'road-edge', type: 'line', source: 'roads', minzoom: 12, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#101512', 'line-opacity': .6, 'line-width': ['interpolate', ['linear'], ['zoom'], 12, ['match', ['get', 'k'], 'main', 4.4, 'rough', 2, 2.8], 15, ['match', ['get', 'k'], 'main', 8, 'rough', 3.6, 5.8], 18, ['match', ['get', 'k'], 'main', 13, 'rough', 6.5, 10.5]] } },
        { id: 'roads', type: 'line', source: 'roads', minzoom: 12, filter: ['!', ['in', ['get', 'k'], ['literal', ['rough', 'shut', 'ask']]]], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['match', ['get', 'k'], 'open', ROAD.open, ROAD.road], 'line-width': ['interpolate', ['linear'], ['zoom'], 12, ['match', ['get', 'k'], 'main', 2.4, 'rough', .9, 1.2], 15, ['match', ['get', 'k'], 'main', 5, 'rough', 2, 3.2], 18, ['match', ['get', 'k'], 'main', 9, 'rough', 4, 7]] } },
        { id: 'roads-dash', type: 'line', source: 'roads', minzoom: 12, filter: ['in', ['get', 'k'], ['literal', ['rough', 'shut', 'ask']]], layout: { 'line-join': 'round' }, paint: { 'line-color': ['match', ['get', 'k'], 'shut', ROAD.shut, 'ask', ROAD.ask, ROAD.road], 'line-width': ['interpolate', ['linear'], ['zoom'], 12, ['match', ['get', 'k'], 'main', 2.4, 'rough', .9, 1.2], 15, ['match', ['get', 'k'], 'main', 5, 'rough', 2, 3.2], 18, ['match', ['get', 'k'], 'main', 9, 'rough', 4, 7]], 'line-dasharray': [2.2, 1.6] } },
        { id: 'parcel-edge', type: 'line', source: 'parcels', minzoom: 14, paint: { 'line-color': '#1d0b33', 'line-opacity': .55, 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 2.2, 17, 4.6] } },
        { id: 'parcels', type: 'line', source: 'parcels', minzoom: 14, paint: { 'line-color': '#e3c8ff', 'line-width': ['interpolate', ['linear'], ['zoom'], 14, 1, 17, 2.2] } },
        { id: 'parcel-fill', type: 'fill', source: 'parcel', paint: { 'fill-color': '#c79bff', 'fill-opacity': .25 } },
        { id: 'parcel', type: 'line', source: 'parcel', layout: { 'line-join': 'round' }, paint: { 'line-color': '#c98bff', 'line-width': 4.5 } },
        { id: 'case', type: 'line', source: 'hunt', paint: { 'line-color': '#1a1200', 'line-opacity': .65, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, 1.5, 15, 5.5] } },
        { id: 'line', type: 'line', source: 'hunt', paint: { 'line-color': STATUS.none, 'line-width': ['interpolate', ['linear'], ['zoom'], 8, .8, 15, 3] } },
        { id: 'sight', type: 'fill', source: 'sight', paint: { 'fill-color': '#39ff6a', 'fill-opacity': .42, 'fill-antialias': false } },
        { id: 'scent', type: 'fill', source: 'scent', paint: { 'fill-color': '#fff', 'fill-opacity': .38, 'fill-outline-color': '#fff' } },
        { id: 'zone-fill', type: 'fill', source: 'zones', paint: { 'fill-color': ['coalesce', ['get', 'c'], '#4da3ff'], 'fill-opacity': .24 } },
        { id: 'zone-edge', type: 'line', source: 'zones', layout: { 'line-join': 'round' }, paint: { 'line-color': '#0a2540', 'line-width': 6 } },
        { id: 'zone', type: 'line', source: 'zones', layout: { 'line-join': 'round' }, paint: { 'line-color': ['coalesce', ['get', 'c'], '#7fc0ff'], 'line-width': 3 } },
        { id: 'path', type: 'line', source: 'path', paint: { 'line-color': '#62d0ff', 'line-width': 4 } },
        { id: 'walk-edge', type: 'line', source: 'walk', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#101512', 'line-width': 9 } },
        { id: 'walk', type: 'line', source: 'walk', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': 5.5 } },
        { id: 'tool', type: 'line', source: 'tool', paint: { 'line-color': '#fff', 'line-width': 3, 'line-dasharray': [2, 1.4] } },
        { id: 'tool-pt', type: 'circle', source: 'tool', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 6, 'circle-color': '#fff', 'circle-stroke-width': 2, 'circle-stroke-color': '#111' } },
        { id: 'counties', type: 'line', source: 'counties', paint: { 'line-color': '#fff', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 6, .45, 12, .7], 'line-width': ['interpolate', ['linear'], ['zoom'], 6, .7, 12, 1.8], 'line-dasharray': [6, 3, 1.5, 3] } },
        { id: 'sel-fill', type: 'fill', source: 'hunt', filter: NONE, paint: { 'fill-color': SEL, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 10, .18, 14, .05] } },
        { id: 'sel-case', type: 'line', source: 'hunt', filter: NONE, layout: { 'line-join': 'round' }, paint: { 'line-color': '#04222b', 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 3.5, 15, 9] } },
        { id: 'sel', type: 'line', source: 'hunt', filter: NONE, layout: { 'line-join': 'round' }, paint: { 'line-color': SEL, 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 2, 15, 5.5] } },
        { id: 'spot', type: 'circle', source: 'spot', paint: { 'circle-radius': 8, 'circle-color': SEL, 'circle-stroke-width': 3, 'circle-stroke-color': '#04222b' } },
        { id: 'sites', type: 'circle', source: 'sites', filter: ['any', ['==', ['get', 'drawn'], 0], ['<', ['zoom'], 9.5]], paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, ['+', 5, ['*', 4, ['get', 'sel']]], 11, ['+', 8, ['*', 4, ['get', 'sel']]]], 'circle-color': ['case', ['==', ['get', 'sel'], 1], SEL, ['match', ['get', 'status'], 'open', STATUS.open, 'permit', STATUS.permit, 'unverified', STATUS.unverified, 'closed', STATUS.closed, STATUS.none]], 'circle-stroke-width': 2, 'circle-stroke-color': '#10201a' } },
        { id: 'parks', type: 'circle', source: 'parks', minzoom: 10.5, paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 10.5, 5, 13, 9.5, 16, 12], 'circle-color': ['match', ['get', 'k'], 'check', PARK.check, 'boat', PARK.boat, 'trail', PARK.trail, PARK.park], 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' } },
        { id: 'park-letters', type: 'symbol', source: 'parks', minzoom: 12, layout: { 'text-field': ['get', 'c'], 'text-font': ['Beefcake Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 12, 11, 16, 15], 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': '#fff', 'text-halo-color': '#fff', 'text-halo-width': .5 } },
        ...T3.labels, { id: 'zone-names', type: 'symbol', source: 'zoneNames', minzoom: 13.5, layout: { 'text-field': ['get', 'n'], 'text-font': ['Beefcake Regular'], 'text-size': 13, 'text-anchor': 'top', 'text-offset': [0, 2.6], 'text-max-width': 9 }, paint: { 'text-color': '#d9ecff', 'text-halo-color': '#0a2540', 'text-halo-width': 2 } }, { id: 'road-names', type: 'symbol', source: 'roads', minzoom: 13.5, filter: ['!=', ['get', 'n'], ''], layout: { 'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-font': ['Beefcake Regular'], 'text-size': 13, 'symbol-spacing': 340, 'text-padding': 4 }, paint: { 'text-color': '#fff', 'text-halo-color': '#101512', 'text-halo-width': 1.8 } }, { id: 'owner-names', type: 'symbol', source: 'owners', minzoom: 14.6, layout: { 'text-field': ['get', 'n'], 'text-font': ['Beefcake Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 14.6, 11.5, 17, 14], 'text-max-width': 8, 'text-padding': 3, 'symbol-sort-key': ['-', ['get', 'a']] }, paint: { 'text-color': '#f2e4ff', 'text-halo-color': '#1d0b33', 'text-halo-width': 1.7 } },
        { id: 'river-names', type: 'symbol', source: 'rivers', minzoom: 8, layout: { 'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-font': ['Beefcake Regular'], 'text-size': 13, 'text-letter-spacing': .08, 'symbol-spacing': 420 }, paint: WATER },
        { id: 'water-names', type: 'symbol', source: 'names', filter: ['all', ['==', ['get', 'k'], 'water'], ['>=', ['get', 'p'], ['step', ['zoom'], 20, 9, 5, 10, 1.5, 11, .4, 12, .1, 13, .02, 14, 0]]], layout: { 'text-field': ['get', 'n'], 'text-font': ['Beefcake Regular'], 'text-size': 13.5, 'text-max-width': 7, 'symbol-sort-key': ['-', ['get', 'p']] }, paint: WATER },
        { id: 'town-names', type: 'symbol', source: 'names', filter: ['all', ['==', ['get', 'k'], 'town'], ['>=', ['get', 'p'], ['step', ['zoom'], 90000, 7, 30000, 8, 9000, 9, 3500, 10, 1000, 11, 0]]], layout: { 'text-field': ['get', 'n'], 'text-font': ['Beefcake Regular'], 'text-size': ['interpolate', ['linear'], ['get', 'p'], 500, 13, 10000, 15.5, 100000, 19], 'symbol-sort-key': ['-', ['get', 'p']], 'text-padding': 6 }, paint: { 'text-color': '#fff', 'text-halo-color': '#101512', 'text-halo-width': 1.8 } },
        { id: 'county-names', type: 'symbol', source: 'names', minzoom: 7.6, maxzoom: 12, filter: ['==', ['get', 'k'], 'county'], layout: { 'text-field': ['concat', ['upcase', ['get', 'n']], ' CO.'], 'text-font': ['Beefcake Regular'], 'text-size': 12, 'text-letter-spacing': .16, 'text-padding': 8 }, paint: { 'text-color': '#f3ead2', 'text-opacity': .85, 'text-halo-color': '#101512', 'text-halo-width': 1.4 } },
        { id: 'site-names', type: 'symbol', source: 'sites', minzoom: 8.4, layout: { 'text-field': ['get', 'name'], 'text-font': ['Beefcake Regular'], 'text-size': ['case', ['==', ['get', 'sel'], 1], 16, 14], 'text-anchor': 'top', 'text-offset': [0, .8], 'text-max-width': 8, 'symbol-sort-key': ['-', 0, ['get', 'sel']] }, paint: { 'text-color': ['case', ['==', ['get', 'sel'], 1], SEL, '#ffd27a'], 'text-halo-color': '#101512', 'text-halo-width': 1.9 } }] } });
  map.on('error', e => { if (!noNet() || /fetch|not available|abort|network|load failed/i.test(e.error?.message || '')) console.error(e.error); }); // missing map squares are normal with no signal
  styled = new Promise(r => map.once('style.load', r));
  map.once('idle', () => document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'));
  map.touchZoomRotate.disableRotation(); map.touchPitch.disable();
  map.on('click', e => { const p = e.point, near = map.queryRenderedFeatures([[p.x - 14, p.y - 14], [p.x + 14, p.y + 14]], { layers: ['sites'] })[0]; const hit = l => map.queryRenderedFeatures([[p.x - 13, p.y - 13], [p.x + 13, p.y + 13]], { layers: l })[0], park = hit(['parks']), road = park || map.getZoom() < 13 ? null : hit(['roads', 'roads-dash']); onTap([e.lngLat.lng, e.lngLat.lat], near?.properties.id, { park: park?.properties.i, road: road?.properties.f }); });
  let timer, from; const stop = () => clearTimeout(timer);
  map.on('touchstart', e => { stop(); if (e.points.length > 1) return; from = e.point; timer = setTimeout(() => onHold([e.lngLat.lng, e.lngLat.lat]), 550); });
  map.on('touchmove', e => { if (from && Math.hypot(e.point.x - from.x, e.point.y - from.y) > 8) stop(); }); ['touchend', 'touchcancel', 'movestart'].forEach(k => map.on(k, stop));
  map.on('contextmenu', e => onHold([e.lngLat.lng, e.lngLat.lat]));
  return map;
}
// Wait for the map's own setup only. Waiting for pictures would hang the app with no signal.
let styled; export const ready = () => styled;
export const draw = (id, geoms) => map.getSource(id)?.setData(fc(geoms.map(geometry => ({ type: 'Feature', properties: {}, geometry }))));
// Roads and places to park. `own` are Forest Service and refuge roads, colored by whether they are open to cars that day.
export function drawRoads(list, own, status) { map.getSource('roads')?.setData(fc([...list.map(x => ({ n: x.n, k: x.k, l: x.l })), ...own.map((x, f) => ({ n: x.n, k: { yes: 'open', no: 'shut', ask: 'ask' }[status(x)], l: x.l, f }))].map(x => ({ type: 'Feature', properties: { n: x.n, k: x.k, ...(x.f != null ? { f: x.f } : {}) }, geometry: { type: 'MultiLineString', coordinates: x.l } })))); }
export const drawParks = (list, letter) => map.getSource('parks')?.setData(fc(list.map((p, i) => pt(p.n, ...p.at, { k: p.k, c: letter(p.k), i }))));
// Private land: thin violet lines, with the owner's name in the middle once there is room for it.
export function drawParcels(list) {
  map.getSource('parcels')?.setData(fc(list.map(p => ({ type: 'Feature', properties: {}, geometry: p.geometry })))); map.getSource('owners')?.setData(fc(list.filter(p => p.owner && p.acres >= .4).map(p => { p.mid ||= middle(p.geometry); return pt(p.owner, ...p.mid, { a: p.acres }); })));
}
// Areas you drew yourself.
export function drawZones(l) { map.getSource('zones')?.setData(fc(l.map(p => ({ type: 'Feature', properties: p.c ? { c: p.c } : {}, geometry: { type: 'Polygon', coordinates: [p.ring] } })))); map.getSource('zoneNames')?.setData(fc(l.filter(p => p.name).map(p => pt(p.name, ...p.at)))); }
// The walking line, colored by how steep each part is.
export const drawWalk = parts => map.getSource('walk')?.setData(fc(parts.map(p => ({ type: 'Feature', properties: { c: p.c }, geometry: { type: 'LineString', coordinates: p.line } }))));
export { feetAt, profile, groundAt, sightFrom, open3d, close3d, raise, spin, standAt, leaveEye, look, standing, sun, fly, land, riding, warm, PACE, markSaddles } from './terrain.js';
export function base(which, three, more) {
  for (const l of ['sat', 'topo']) map.setLayoutProperty(l, 'visibility', l === which ? 'visible' : 'none'); T3.show(map, which === 'topo', three, more);
  map.setPaintProperty('counties', 'line-color', which === 'topo' ? '#5b2b7a' : '#fff');
}
// Color areas by the hunt filter, and light up the chosen area.
let nowStatus = null, nowSel = null;
export function paintSites(sites, status = nowStatus, sel = nowSel) {
  nowStatus = status; nowSel = sel; map.getSource('sites').setData(sitePts(sites, status, sel));
  const ids = k => Object.keys(status || {}).filter(i => status[i] === k), rules = ['open', 'permit', 'unverified', 'closed'].flatMap(k => ids(k).length ? [ids(k), STATUS[k]] : []), color = rules.length ? ['match', ['get', 'site'], ...rules, STATUS.none] : STATUS.none;
  map.setPaintProperty('line', 'line-color', color); map.setPaintProperty('fill', 'fill-color', color);
  for (const l of ['sel', 'sel-fill', 'sel-case']) map.setFilter(l, sel ? ['==', ['get', 'site'], sel] : NONE);
}
// Gray out the units where the chosen hunt is not allowed.
export const showActivity = a => map.setFilter('off', a && codes.includes(MAPPED[a] || a) ? OFF(MAPPED[a] || a) : NONE);
export function codeFor(unit, a) {
  const p = unit?.properties; if (!p) return '?'; if (p.hunt === 'N') return 'n'; if (!p.c) return '?';
  const c = p.c[codes.indexOf(MAPPED[a] || a)] || '?'; if (c !== '?') return c;
  if (p.also?.includes(a)) return 'o'; return p.only ? 'n' : 'u'; // "only" marks special hunt areas, where just the listed hunts are allowed
}
// Public land where hunting is allowed. Refuges inside a site and private land in between do not count.
export const huntable = pt => { const at = l => l.filter(u => boxHas(u.box, pt) && contains(u.geometry, pt)), l = at(units); return !l.some(u => u.properties.hunt === 'N') && (l.length > 0 || at(hunt).length > 0); };
// Which unit is this point in, and how far is the closest edge of huntable land?
export function locate(pt) {
  const at = l => l.filter(u => boxHas(u.box, pt) && contains(u.geometry, pt)), inside = at(units), area = at(hunt)[0];
  const unit = inside.find(u => u.properties.hunt === 'N') || inside[0] || area;
  let near = Infinity; for (const u of hunt) if (boxHas(padBox(u.box, 400), pt)) near = Math.min(near, edgeDistance(u.geometry, pt));
  return { unit, near };
}
// Is a point on a site's land, or within about 250 yards of it?
export const onSite = (id, pt) => (hunt.some(u => u.properties.site === id) ? hunt : units).some(u => u.properties.site === id && boxHas(padBox(u.box, 230), pt) && (contains(u.geometry, pt) || edgeDistance(u.geometry, pt) < 230));
export const siteBox = s => { const b = (hunt.some(u => u.properties.site === s.id) ? hunt : units).filter(u => u.properties.site === s.id).map(u => u.box); return b.length ? [Math.min(...b.map(x => x[0])), Math.min(...b.map(x => x[1])), Math.max(...b.map(x => x[2])), Math.max(...b.map(x => x[3]))] : null; };
export const marker = (el, at, anchor = 'center') => new maplibregl.Marker({ element: el, anchor }).setLngLat(at).addTo(map);
