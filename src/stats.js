// Season totals. "Season year" runs July 1 to June 30, so a November and a January hunt count together.
export const seasonYear = d => { const t = new Date(d), y = t.getFullYear(); return t.getMonth() >= 6 ? y : y - 1; };
export const hoursOf = h => Math.max(0, ((h.end || Date.now()) - h.start) / 36e5);
export const seenIn = h => (h.seen || []).reduce((n, s) => n + (s.n || 1), 0);
// A harvest entry is one animal unless a count was typed in, like four ducks.
export const takenIn = h => (h.harvests || []).reduce((n, v) => n + (v.found === 'No' ? 0 : Math.max(1, v.count || 1)), 0);
export const NOWHERE = 'other'; // hunts that were not on a mapped site
function group(hunts, key) {
  const m = new Map();
  for (const h of hunts) { const k = key(h); if (k == null || k === '') continue; const g = m.get(k) || { key: k, hunts: 0, hours: 0, seen: 0, harvest: 0 }; g.hunts++; g.hours += hoursOf(h); g.seen += seenIn(h); g.harvest += takenIn(h); m.set(k, g); }
  return [...m.values()].map(g => ({ ...g, rate: g.hours >= 0.25 ? g.seen / g.hours : null }));
}
export const byBest = (a, b) => (b.rate ?? -1) - (a.rate ?? -1);
// spotOf gives the key a hunt's spot is counted under, nameOf its name.
export function totals(hunts, spotOf = h => h.stand || null, nameOf = h => h.stand) {
  const done = hunts.filter(h => h.end);
  const part = h => { const x = new Date(h.start).getHours(); return x < 10 ? 'Morning' : x < 14 ? 'Midday' : 'Evening'; };
  const temp = h => h.weather?.temp == null ? null : h.weather.temp < 32 ? 'Below 32°' : h.weather.temp < 50 ? '32° to 49°' : 'Over 50°';
  const all = group(done, () => 'all')[0] || { hunts: 0, hours: 0, seen: 0, harvest: 0, rate: null };
  const by = key => group(done, key).sort(byBest), animals = new Map(); for (const h of done) for (const x of h.seen || []) if (x.a) animals.set(x.a, (animals.get(x.a) || 0) + (x.n || 1));
  return {
    list: done, all, years: group(done, h => seasonYear(h.start)).sort((a, b) => b.key - a.key), stands: by(h => nameOf(h) && h.weather?.wind ? `${nameOf(h)} · ${h.weather.wind} wind` : nameOf(h) || null), times: by(part), temps: by(temp),
    places: by(h => h.site || NOWHERE), spots: by(spotOf), units: by(h => h.unit || null), winds: by(h => h.weather?.wind || null), months: by(h => new Date(h.start).toLocaleDateString('en-US', { month: 'long' })), acts: by(h => h.activity || null), animals: [...animals].sort((a, b) => b[1] - a[1]),
  };
}
