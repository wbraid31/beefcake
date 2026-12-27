// Pure map maths. No screen code here, so it can be tested on its own.
const R = 6371008.8, rad = Math.PI / 180;
export const YARD = 0.9144;

export function distance([lo1, la1], [lo2, la2]) {
  const a = Math.sin((la2 - la1) * rad / 2) ** 2 + Math.cos(la1 * rad) * Math.cos(la2 * rad) * Math.sin((lo2 - lo1) * rad / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}
export function bearing([lo1, la1], [lo2, la2]) {
  const y = Math.sin((lo2 - lo1) * rad) * Math.cos(la2 * rad);
  const x = Math.cos(la1 * rad) * Math.sin(la2 * rad) - Math.sin(la1 * rad) * Math.cos(la2 * rad) * Math.cos((lo2 - lo1) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}
export function destination([lo, la], brg, m) {
  const d = m / R, b = brg * rad, p = la * rad;
  const p2 = Math.asin(Math.sin(p) * Math.cos(d) + Math.cos(p) * Math.sin(d) * Math.cos(b));
  const l2 = lo * rad + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p), Math.cos(d) - Math.sin(p) * Math.sin(p2));
  return [l2 / rad, p2 / rad];
}
export function polygonsOf(g) { return !g ? [] : g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []; }

function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// Holes count as outside: private land inside public land is not public land.
export function contains(g, pt) {
  return polygonsOf(g).some(p => inRing(pt, p[0]) && !p.slice(1).some(h => inRing(pt, h)));
}
// Metres from a point to the closest edge of a shape, holes included.
export function edgeDistance(g, [lo, la]) {
  const kx = R * rad * Math.cos(la * rad), ky = R * rad;
  let best = Infinity;
  for (const poly of polygonsOf(g)) for (const ring of poly) for (let i = 1; i < ring.length; i++) {
    const ax = (ring[i - 1][0] - lo) * kx, ay = (ring[i - 1][1] - la) * ky, bx = (ring[i][0] - lo) * kx, by = (ring[i][1] - la) * ky;
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
    const d = (ax + t * dx) ** 2 + (ay + t * dy) ** 2;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}
export function bbox(g) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const poly of polygonsOf(g)) for (const [x, y] of poly[0]) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
  return b;
}
export function padBox([w, s, e, n], m) {
  const dy = m / (R * rad), dx = dy / Math.cos((s + n) / 2 * rad);
  return [w - dx, s - dy, e + dx, n + dy];
}
export const boxHas = (b, [x, y]) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];

export function circle(c, m, steps = 72) { const r = []; for (let i = 0; i <= steps; i++) r.push(destination(c, i * 360 / steps, m)); return r; }
// Scent drifts the way the wind blows: weather "wind from" plus 180.
export function scentCone(c, windFrom, m = 300, half = 20) {
  const to = (windFrom + 180) % 360, r = [c];
  for (let a = -half; a <= half; a += 4) r.push(destination(c, to + a, m));
  r.push(c); return r;
}
// Every map square covering a box, from zoom z0 to z1.
export function tilesFor([w, s, e, n], z0, z1) {
  const out = [];
  for (let z = z0; z <= z1; z++) {
    const N = 2 ** z, X = lo => Math.min(N - 1, Math.max(0, Math.floor((lo + 180) / 360 * N)));
    const Y = la => Math.min(N - 1, Math.max(0, Math.floor((1 - Math.asinh(Math.tan(la * rad)) / Math.PI) / 2 * N)));
    for (let x = X(w); x <= X(e); x++) for (let y = Y(n); y <= Y(s); y++) out.push({ z, x, y });
  }
  return out;
}
const PTS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
export const compass = d => PTS[Math.round((d % 360 + 360) % 360 / 22.5) % 16];
export const fromCompass = s => { const i = PTS.indexOf(String(s).toUpperCase()); return i < 0 ? null : i * 22.5; };
export function prettyDistance(m) {
  if (m < 1000 * YARD) return `${Math.round(m / YARD)} yd`;
  const mi = m / 1609.344; return `${mi < 10 ? mi.toFixed(1) : Math.round(mi)} mi`;
}

// Points spread evenly along a line, for reading the ground under it.
export function along(line, count = 100) {
  const d = [0]; for (let i = 1; i < line.length; i++) d.push(d[i - 1] + distance(line[i - 1], line[i])); const total = d[d.length - 1]; if (!total) return [line[0]];
  const n = Math.min(count, Math.max(2, Math.ceil(total / 10))); let k = 1;
  return Array.from({ length: n + 1 }, (_, i) => { const at = total * i / n; while (k < d.length - 1 && d[k] < at) k++; const f = (at - d[k - 1]) / (d[k] - d[k - 1] || 1); return [0, 1].map(q => line[k - 1][q] + (line[k][q] - line[k - 1][q]) * f); });
}
// Total climb and drop in feet. Wiggles under 5 feet are noise in the height data, not hills.
export function climb(h) { let up = 0, down = 0, last = h[0]; for (const v of h) if (Math.abs(v - last) >= 5) { v > last ? up += v - last : down += last - v; last = v; } return { up: Math.round(up), down: Math.round(down), h }; }
// How hard a walk is. To make ratings stricter or looser, change these numbers.
export const WALK = {
  grades: [[5, '#3ddc84'], [10, '#ffd43b'], [17, '#ff8f1f'], [90, '#e5343f']], // slope in degrees up to, color on the line
  steep: [9, 16, 25], // steepest 50 yards in degrees: under the first is easy, under the second moderate, under the third hard
  effort: [30, 70, 130], // climb and distance together, same order
  words: ['Easy', 'Moderate', 'Hard', 'Very hard'],
  offTrail: .6, // walking through woods is about 6 tenths as fast as on a trail
};
export const gradeColor = deg => WALK.grades.find(([max]) => Math.abs(deg) < max)[1];
// pts are evenly spaced points, h their heights in feet. Speed follows Tobler's hiking function.
export function walk(pts, h) {
  const s = h.map((v, i) => { const a = h.slice(Math.max(0, i - 1), i + 2); return a.reduce((x, y) => x + y, 0) / a.length; }), d = pts.slice(1).map((p, i) => distance(pts[i], p)), far = d.reduce((a, b) => a + b, 0), g = d.map((m, i) => m ? (s[i + 1] - s[i]) / 3.28084 / m : 0);
  const mins = dir => d.reduce((t, m, i) => t + m / (6000 * Math.exp(-3.5 * Math.abs(dir * g[i] + .05)) * WALK.offTrail) * 60, 0), n = Math.max(1, Math.round(46 / (far / d.length || 1)));
  let steep = 0, at = 0; for (let i = 0; i + 1 <= d.length; i++) { const e = Math.min(d.length, i + n), m = d.slice(i, e).reduce((a, b) => a + b, 0); if (m < 20 && d.length > 3) continue; const v = Math.atan((s[e] - s[i]) / 3.28084 / m) * 180 / Math.PI || 0; if (Math.abs(v) > Math.abs(steep)) { steep = v; at = i; } }
  const c = climb(h), rank = (v, l) => { const i = l.findIndex(x => v < x); return i < 0 ? l.length : i; }, score = up => Math.sqrt(up * 2 * far / 1609.344), rate = up => Math.max(rank(Math.abs(steep), WALK.steep), rank(score(up), WALK.effort));
  return { ...c, far, steep, at, deg: g.map(v => Math.atan(v) * 180 / Math.PI), mins: mins(1), back: mins(-1), level: rate(c.up), backLevel: rate(c.down), word: WALK.words[rate(c.up)], backWord: WALK.words[rate(c.down)] };
}
