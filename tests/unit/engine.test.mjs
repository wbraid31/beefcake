import test from 'node:test'; import assert from 'node:assert/strict';
import * as g from '../../src/geo.js'; import { sunTimes, clock, ymdOf } from '../../src/sun.js';
import { evaluate, search } from '../../src/rules.js'; import { totals, seasonYear } from '../../src/stats.js';
const sq = { type: 'Polygon', coordinates: [[[-89, 37], [-88.9, 37], [-88.9, 37.1], [-89, 37.1], [-89, 37]], [[-88.96, 37.04], [-88.94, 37.04], [-88.94, 37.06], [-88.96, 37.06], [-88.96, 37.04]]] };
test('private land inside public land counts as outside', () => { assert.ok(g.contains(sq, [-88.98, 37.02])); assert.ok(!g.contains(sq, [-88.95, 37.05])); assert.ok(!g.contains(sq, [-89.1, 37.05])); });
test('distance to the closest boundary is right to a yard', () => { const p = g.destination([-89, 37.02], 90, 91.44); assert.ok(Math.abs(g.edgeDistance(sq, p) - 91.44) < .9); });
test('a north wind pushes scent south', () => { const c = g.scentCone([-89, 37], 0); assert.ok(c.slice(1, -1).every(p => p[1] < 37)); });
test('compass words round correctly', () => { assert.equal(g.compass(359), 'N'); assert.equal(g.compass(225), 'SW'); assert.equal(g.fromCompass('sw'), 225); });
test('saved area covers its corners at every zoom', () => { const t = g.tilesFor([-89.1, 37.6, -88.9, 37.8], 10, 12); assert.deepEqual([...new Set(t.map(x => x.z))], [10, 11, 12]); assert.equal(new Set(t.map(x => `${x.z}/${x.x}/${x.y}`)).size, t.length); });
test('Springfield sun times on the solstices are within 2 minutes', () => {
  // US Naval Observatory pattern check: Springfield IL is near 7:15 AM / 4:36 PM on Dec 21 and 5:31 AM / 8:31 PM on Jun 21
  const near = (d, h, m) => { const [t, ap] = clock(d).replace(/\s/g, ' ').split(' '); let [H, M] = t.split(':').map(Number); if (ap === 'PM' && H < 12) H += 12; assert.ok(Math.abs(H * 60 + M - (h * 60 + m)) <= 2, clock(d)); };
  const w = sunTimes('2026-12-21', [-89.65, 39.8]), s = sunTimes('2026-06-21', [-89.65, 39.8]); near(w.rise, 7, 15); near(w.set, 16, 36); near(s.rise, 5, 31); near(s.set, 20, 31);
});
const seasons = { weapons: { gun: 'Shotgun', bow: 'Bow' }, activities: { arch: { weapons: ['bow'], hours: [{ sunrise: -30 }, { sunset: 30 }], ranges: { ALL: [['2026-10-01', '2026-11-19'], ['2026-11-23', '2026-12-02']] } }, duck: { weapons: ['gun'], zoneType: 'duck', hours: [{ sunrise: -30 }, {}], ranges: { South: [['2026-11-14', '2026-12-06']] } } } };
const S = (rule, zones = { duck: 'South' }) => ({ name: 'A', center: [-89, 37.7], zones, rules: { arch: rule, duck: rule } });
const E = (site, activity, day, weapon) => evaluate({ site, activity, day, weapon, seasons }).status;
test('opening day, closing day and the split between seasons', () => { const s = S({ available: true }); for (const [d, x] of [['2026-09-30', 'closed'], ['2026-10-01', 'open'], ['2026-11-19', 'open'], ['2026-11-20', 'closed'], ['2026-11-22', 'closed'], ['2026-11-23', 'open'], ['2026-12-02', 'open'], ['2026-12-03', 'closed']]) assert.equal(E(s, 'arch', d), x, d); });
test('missing or unclear rules are never shown as open', () => { assert.equal(E(S(undefined), 'arch', '2026-10-05'), 'unverified'); assert.equal(E(S({ available: null }), 'arch', '2026-10-05'), 'unverified'); assert.equal(E(S({ available: true, check: 'x' }), 'arch', '2026-10-05'), 'unverified'); assert.equal(E(S({ available: true }, {}), 'duck', '2026-11-20'), 'unverified'); });
test('site closures beat the statewide season, and the wrong weapon is closed', () => { const s = S({ available: true, closed: [{ from: '2026-10-10', to: '2026-10-12', why: 'x' }] }); assert.equal(E(s, 'arch', '2026-10-11'), 'closed'); assert.equal(E(s, 'arch', '2026-10-13'), 'open'); assert.equal(E(s, 'arch', '2026-10-13', 'gun'), 'closed'); assert.equal(E(S({ available: true, permit: true }), 'arch', '2026-10-13'), 'permit'); });
test('a 1 p.m. site rule replaces sunset', () => { const r = evaluate({ site: S({ available: true, closeAt: '1:00 PM' }), activity: 'duck', day: '2026-11-20', seasons }); assert.match(r.hours.text, /to 1:00 PM$/); });
test('closest open place is listed first', () => { const a = { ...S({ available: true }), name: 'Far', center: [-89, 39] }, b = { ...S({ available: true }), name: 'Near', center: [-89, 37.8] }; const r = search({ sites: [a, b], activity: 'arch', day: '2026-10-05', seasons, from: [-89, 37.7], distance: g.distance }); assert.deepEqual(r.open.map(x => x.site.name), ['Near', 'Far']); });
test('totals group November and January together', () => { const h = (d, n) => ({ start: +new Date(d), end: +new Date(d) + 36e5 * 2, seen: [{ n }], stand: 'Oak', weather: { wind: 'NW', temp: 30 } }); const t = totals([h('2026-11-10T07:00', 4), h('2027-01-10T07:00', 2)]); assert.equal(t.years.length, 1); assert.equal(t.all.hours, 4); assert.equal(t.all.rate, 1.5); assert.equal(seasonYear('2027-07-02'), 2027); });
test('dates follow Illinois time', () => assert.equal(ymdOf(new Date('2026-12-26T03:00:00Z')), '2026-12-25'));

test('a site with no coordinates still gets an answer', () => { const s = { ...S({ available: true }), center: null }; assert.equal(E(s, 'arch', '2026-10-05'), 'open'); });
test('an unconfirmed zone still says closed when every zone is closed', () => { assert.equal(E(S({ available: true }, {}), 'duck', '2026-10-01'), 'closed'); });
