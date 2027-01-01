// Hunting spots: the pin or drawn area each hunt belongs to. Public areas are huge, so results are kept for each spot.
import { distance, contains, bbox, boxHas } from './geo.js';
export const NEAR = 55, SAT = 5 * 6e4; // NEAR: meters from a stand that still counts as that stand. SAT: how long you must stay put to count as sitting.
export const TYPES = ['zone', 'stand', 'blind', 'crops', 'other'], isSpot = p => TYPES.includes(p.type);
export const shapeOf = p => ({ type: 'Polygon', coordinates: [p.ring] });
const spanOf = p => { const b = bbox(shapeOf(p)); return (b[2] - b[0]) * (b[3] - b[1]); };
// The spot a point belongs to: the closest stand if one is right there, otherwise the smallest drawn area around it.
export function spotAt(pins, at) {
  const l = pins.filter(isSpot), pt = l.filter(p => !p.ring).map(p => [distance(p.at, at), p]).filter(x => x[0] <= NEAR).sort((a, b) => a[0] - b[0])[0]; if (pt) return pt[1];
  return l.filter(p => p.ring && boxHas(bbox(shapeOf(p)), at) && contains(shapeOf(p), at)).sort((a, b) => spanOf(a) - spanOf(b))[0] || null;
}
// Which spot a hunt counts toward. Older hunts only have a stand name typed in, so a pin with that name is used if there is one.
const plain = s => String(s || '').trim().toLowerCase();
export function pinOf(h, pins) { return (h.spot && pins.find(p => p.id === h.spot)) || (h.stand && pins.find(p => isSpot(p) && plain(p.name) === plain(h.stand))) || null; }
export function keyOf(h, pins) { const p = pinOf(h, pins); return p ? 'p:' + p.id : plain(h.stand) ? `n:${h.site || ''}|${plain(h.stand)}` : null; }
export const nameOf = (h, pins) => pinOf(h, pins)?.name || h.stand || '';
export function freshName(pins, type, words) { const w = words[type] || 'Spot', used = new Set(pins.map(p => plain(p.name))); let n = 1; while (used.has(plain(`${w} ${n}`))) n++; return `${w} ${n}`; }
// Corners tapped out of order would cross over each other. Put them in order around the middle when that happens.
const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])), cross = (a, b, c, d) => side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
export function tidyRing(pts) {
  const n = pts.length; let bad = false; for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) if (!(i === 0 && j === n - 1) && cross(pts[i], pts[i + 1], pts[j], pts[(j + 1) % n])) bad = true;
  let l = pts; if (bad) { const m = [0, 1].map(k => pts.reduce((t, p) => t + p[k], 0) / n); l = [...pts].sort((a, b) => Math.atan2(a[1] - m[1], a[0] - m[0]) - Math.atan2(b[1] - m[1], b[0] - m[0])); } return [...l, l[0]];
}
// You often tap Start hunt at the truck. This adds up how long you stay in each place, so a hunt is kept where you really sat.
export function dwell(h, at, t) {
  const l = h.dwell ||= []; let i = l.findIndex(x => distance(x.at, at) < 45); if (i < 0) { l.push({ at, ms: 0 }); i = l.length - 1; }
  if (h.lastFix?.i === i) l[i].ms += Math.max(0, t - h.lastFix.t); h.lastFix = { i, t };
}
export const satAt = h => { const x = [...(h.dwell || [])].sort((a, b) => b.ms - a.ms)[0]; return x && x.ms >= SAT ? x.at : null; };
// Turn a day and two clock times into a start and end. An end earlier than the start means the hunt ran past midnight.
export function times(day, from, to, now = Date.now()) {
  if (!day || !from || !to) return { error: 'Fill in the day and both times.' }; const a = +new Date(`${day}T${from}`); let b = +new Date(`${day}T${to}`); if (!a || !b) return { error: 'Check the day and times.' };
  if (from === to) return { error: 'The start and end are the same.' }; const over = b < a; if (over) { const d = new Date(b); d.setDate(d.getDate() + 1); b = +d; }
  if (a > now) return { error: 'That start is in the future.' }; if (b > now + 6e4) return { error: over ? 'The end has to come after the start.' : 'That end is in the future.' }; return { start: a, end: b, over };
}
// A clock time during a hunt, such as when a deer walked by.
export function clockIn(h, hm) { const d = new Date(h.start), [a, b] = hm.split(':').map(Number); d.setHours(a, b, 0, 0); if (+d < h.start - 36e5 && h.end && new Date(h.end).getDate() !== new Date(h.start).getDate()) d.setDate(d.getDate() + 1); return +d; }
export const ymd = t => { const d = new Date(t); return new Date(t - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }, hm = t => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
// Hours can be typed as 3, 2.5 or 2:45.
export function hoursIn(v) { v = String(v).trim().replace(',', '.'); const m = /^(\d{1,2}):([0-5]\d)$/.exec(v), n = m ? +m[1] + m[2] / 60 : /^\d*\.?\d+$|^\d+\.$/.test(v) ? +v : NaN; return n > 0 && n <= 24 ? n : null; }
