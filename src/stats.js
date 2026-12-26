// Season totals. "Season year" runs July 1 to June 30, so a November and a January hunt count together.
export const seasonYear = d => { const t = new Date(d), y = t.getFullYear(); return t.getMonth() >= 6 ? y : y - 1; };
export const hoursOf = h => Math.max(0, ((h.end || Date.now()) - h.start) / 36e5);
export const seenIn = h => (h.seen || []).reduce((n, s) => n + (s.n || 1), 0);
function group(hunts, key) {
  const m = new Map();
  for (const h of hunts) { const k = key(h); if (k == null || k === '') continue; const g = m.get(k) || { key: k, hunts: 0, hours: 0, seen: 0, harvest: 0 }; g.hunts++; g.hours += hoursOf(h); g.seen += seenIn(h); g.harvest += (h.harvests || []).length; m.set(k, g); }
  return [...m.values()].map(g => ({ ...g, rate: g.hours >= 0.25 ? g.seen / g.hours : null }));
}
export const byBest = (a, b) => (b.rate ?? -1) - (a.rate ?? -1);
export function totals(hunts) {
  const done = hunts.filter(h => h.end);
  const part = h => { const x = new Date(h.start).getHours(); return x < 10 ? 'Morning' : x < 14 ? 'Midday' : 'Evening'; };
  const temp = h => h.weather?.temp == null ? null : h.weather.temp < 32 ? 'Below 32°' : h.weather.temp < 50 ? '32° to 49°' : 'Over 50°';
  const all = group(done, () => 'all')[0] || { hunts: 0, hours: 0, seen: 0, harvest: 0, rate: null };
  return { all, years: group(done, h => seasonYear(h.start)).sort((a, b) => b.key - a.key), stands: group(done, h => h.stand && h.weather?.wind ? `${h.stand} · ${h.weather.wind} wind` : h.stand || null).sort(byBest), times: group(done, part).sort(byBest), temps: group(done, temp).sort(byBest) };
}
