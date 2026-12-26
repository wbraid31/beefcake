// The legal engine. Given a site, an animal, a weapon and a day, it answers with ONE of four labels.
// It never upgrades a doubt: anything missing or unclear comes back "unverified".
import { sunTimes, clock } from './sun.js';
export const LABEL = { open: 'Open', permit: 'Permit or drawing', closed: 'Closed', unverified: 'Unverified' };
const MIDDLE = [-89.3, 39.2]; // used for daylight only, when a site has no coordinates
const inRange = (d, [a, b]) => d >= a && d <= b;

export function seasonFor(season, zones, day) {
  // season.ranges: {ALL:[[from,to]]} or one list per zone
  const zone = season.zoneType ? zones?.[season.zoneType] : 'ALL';
  if (season.zoneType && !zone) { // zone not confirmed: closed only when every zone is closed that day
    const every = Object.values(season.ranges).flat(), next = every.filter(r => r[0] > day).sort()[0];
    return every.some(r => inRange(day, r)) ? { state: 'unknown', zone: null, ranges: [] } : { state: next ? 'out' : 'past', zone: null, ranges: every, next };
  }
  const ranges = season.ranges[zone] || [];
  const hit = ranges.find(r => inRange(day, r));
  const last = ranges.length ? ranges[ranges.length - 1][1] : null;
  const next = ranges.find(r => r[0] > day);
  return { state: hit ? 'in' : last && day > (season.knownThrough || last) ? 'past' : 'out', zone, ranges, hit, next };
}

export function legalHours(season, siteRule, day, at) {
  if (!season.hours) return null;
  const { rise, set } = sunTimes(day, at), min = 60000;
  if (season.hours === 'any') return { text: 'Day and night (check the season rules)' };
  const [a, b] = season.hours;
  const start = new Date(rise.getTime() + (a.sunrise || 0) * min);
  // Site closing times such as "1 p.m." win over the statewide closing time.
  const close = siteRule?.closeAt || b.at;
  if (close) return { start, text: `${clock(start)} to ${close}` };
  const end = new Date(set.getTime() + (b.sunset || 0) * min);
  return { start, end, text: `${clock(start)} to ${clock(end)}` };
}

export function evaluate({ site, activity, weapon, day, seasons }) {
  const season = seasons.activities[activity], rule = site.rules?.[activity], why = [];
  const done = (status, extra = {}) => ({ status, label: LABEL[status], why, rule, season, hours: status === 'closed' ? null : legalHours(season, rule, day, site.center || MIDDLE), ...extra });
  if (!season) { why.push('No statewide season on file.'); return done('unverified'); }
  if (weapon && !season.weapons.includes(weapon)) { why.push(`${seasons.weapons[weapon]} is not a listed method for this season.`); return done('closed'); }
  const s = seasonFor(season, site.zones, day);
  if (rule?.available === false) { why.push('The official site page says this is not available here.'); return done('closed', { s }); }
  if (s.state === 'past') { why.push('The dates on file have ended. Next season is not posted here yet.'); return done('closed', { s }); }
  if (s.state === 'out') { why.push(s.next ? `Season is closed. Next opening: ${s.next[0]}.` : 'Season is closed.'); return done('closed', { s }); }
  const shut = (rule?.closed || []).find(c => inRange(day, [c.from, c.to]));
  if (shut) { why.push(shut.why); return done('closed', { s }); }
  if (rule?.only && !rule.only.some(c => inRange(day, [c.from, c.to]))) { why.push(rule.only[0].why); return done('closed', { s }); }
  if (s.state === 'unknown') { why.push('The season zone for this site is not confirmed.'); return done('unverified', { s }); }
  if (season.unverified) { why.push(season.unverified); return done('unverified', { s }); }
  if (!rule || rule.available == null) { why.push('No clear rule was found on the official page.'); return done('unverified', { s }); }
  if (rule.check) { why.push(rule.check); return done('unverified', { s }); }
  if (rule.permit) { why.push('Needs a site permit, lottery or drawing.'); return done('permit', { s }); }
  if (season.permit) why.push(season.permit);
  if (rule.notes?.length) why.push('Open, with the site rules below.');
  return done('open', { s });
}

export const ORDER = { open: 0, permit: 1, unverified: 2, closed: 3 };
export function search({ sites, activity, weapon, day, seasons, from, sort = 'near', distance }) {
  const rows = sites.map(site => ({ site, r: evaluate({ site, activity, weapon, day, seasons }), miles: from && site.center ? distance(from, site.center) / 1609.344 : null }));
  const near = (a, b) => (a.miles ?? 1e9) - (b.miles ?? 1e9) || a.site.name.localeCompare(b.site.name);
  const rank = { near, nopermit: (a, b) => ORDER[a.r.status] - ORDER[b.r.status] || near(a, b), harvest: (a, b) => (b.site.harvest?.[activity] ?? -1) - (a.site.harvest?.[activity] ?? -1) || near(a, b) };
  const open = rows.filter(x => x.r.status !== 'closed').sort(rank[sort]);
  return { open, closed: rows.filter(x => x.r.status === 'closed').sort(near) };
}
