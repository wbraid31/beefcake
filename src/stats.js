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

// ---------- one animal at a time ----------
const KIN = { Deer: ['Buck', 'Doe', 'Fawn'] }, PARENT = Object.fromEntries(Object.entries(KIN).flatMap(([p, l]) => l.map(a => [a, p])));
const AFTER = { duck: ['Duck'], goose: ['Goose'], waterfowl_youth: ['Duck', 'Goose'], snipe: ['Snipe'], dove: ['Dove'], squirrel: ['Squirrel'], rabbit: ['Rabbit'], pheasant: ['Pheasant', 'Quail'], woodcock: ['Woodcock'], crow: ['Crow'], coyote: ['Coyote'], furbearer: ['Raccoon', 'Fox', 'Opossum'], trapping: ['Raccoon', 'Fox', 'Coyote', 'Opossum', 'Bobcat'] };
export const after = h => /^deer/.test(h.activity) ? ['Deer'] : /^turkey/.test(h.activity) ? ['Turkey'] : AFTER[h.activity] || [];
export const isA = (animal, a) => a === animal || !!KIN[animal]?.includes(a);
export const wasFor = (h, animal) => after(h).some(a => a === animal || a === PARENT[animal]);
// Hunts as seen by one animal. Rates use the hunts that were for that animal. If none were, every hunt counts.
export function only(hunts, animal) {
  if (!animal) return { list: hunts, all: true, elsewhere: 0 }; const done = hunts.filter(h => h.end), aimed = done.filter(h => wasFor(h, animal)), use = aimed.length ? aimed : done;
  const cut = h => ({ ...h, seen: (h.seen || []).filter(x => isA(animal, x.a)), harvests: (h.harvests || []).filter(v => isA(animal, v.animal)) }), rest = done.filter(h => !use.includes(h)).map(cut);
  return { list: use.map(cut), aimed: aimed.length, others: rest.filter(h => h.seen.length || h.harvests.length), elsewhere: rest.reduce((n, h) => n + seenIn(h), 0), taken: rest.reduce((n, h) => n + takenIn(h), 0) };
}
// Every animal that has been seen, taken or hunted, most seen first. Buck, doe and fawn are also added up as deer.
export function animalsOf(hunts) {
  const done = hunts.filter(h => h.end), names = new Set(); for (const h of done) { for (const x of h.seen || []) if (x.a) names.add(x.a); for (const v of h.harvests || []) if (v.animal) names.add(v.animal); for (const a of after(h)) if (h.activity !== 'furbearer' && h.activity !== 'trapping' && !/youth$|pheasant/.test(h.activity) || a === 'Deer' || a === 'Turkey') names.add(a); } for (const a of [...names]) if (PARENT[a]) names.add(PARENT[a]);
  const l = [...names].map(key => { const o = only(done, key), t = totals(o.list).all; return { key, part: PARENT[key], seen: t.seen + o.elsewhere, harvest: t.harvest + o.taken, hours: t.hours, rate: t.rate, aimed: o.aimed }; }).sort((a, b) => b.seen - a.seen || b.harvest - a.harvest);
  return l.filter(x => !x.part).flatMap(x => [x, ...l.filter(y => y.part === x.key)]); // buck, doe and fawn sit right under deer
}
export const seenWords = h => { const m = new Map(); for (const x of h.seen || []) m.set(x.a, (m.get(x.a) || 0) + (x.n || 1)); return [...m].sort((a, b) => b[1] - a[1]).map(([a, n]) => `${n} ${a.toLowerCase()}`).join(', '); };
// ---------- counts typed straight into a hunt ----------
export const countOf = (h, a) => (h.seen || []).reduce((n, x) => n + (x.a === a ? x.n || 1 : 0), 0), untimed = (h, x) => !x.timed && !!(h.typed || x.plain);
// Set how many were seen. Sightings with a time or direction are left alone unless the new number is smaller than they add up to.
export function setCount(h, a, want, id) {
  want = Math.max(0, Math.min(9999, Math.round(want) || 0)); let d = want - countOf(h, a); const loose = x => x.a === a && untimed(h, x) && !x.dir;
  if (d > 0) { const x = h.seen.find(loose); if (x) x.n = (x.n || 1) + d; else h.seen.push({ id: id(), a, n: d, dir: '', t: h.start, at: null, plain: true }); }
  for (const pick of [loose, x => x.a === a]) for (let i = h.seen.length - 1; i >= 0 && d < 0; i--) { const x = h.seen[i]; if (!pick(x)) continue; const take = Math.min(x.n || 1, -d); x.n = (x.n || 1) - take; d += take; if (!x.n) h.seen.splice(i, 1); }
}
// One animal's numbers for each spot or public area. Each one is worked out on its own, the same way its own page does it.
export function perArea(hunts, animal, key) {
  const m = new Map(); for (const h of hunts) { const k = key(h); if (h.end && k) m.has(k) ? m.get(k).push(h) : m.set(k, [h]); }
  return new Map([...m].map(([k, l]) => [k, { ...totals(only(l, animal).list).all, key: k }]));
}
