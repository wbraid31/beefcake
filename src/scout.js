// Reading the ground for hunting: steepness, saddles and sun. All worked out on the phone from the same height squares.
// To change what counts as steep, or how strict saddles are, change the numbers here.
export const STEEP = [[8, null, 'Easy walking'], [15, '#ffe14d', 'Moderate'], [25, '#ff9a1f', 'Steep'], [90, '#d7263d', 'Very steep']]; // degrees up to, color, name
export const steepName = deg => STEEP.find(([max]) => deg < max)[2];
export const SADDLE = { reach: 130, rise: 5, dip: 5, apart: 260, most: 14 }; // meters
const EARTH = 40075016.686, lonOf = (X, n) => X / n * 360 - 180, latOf = (Y, n) => Math.atan(Math.sinh(Math.PI * (1 - 2 * Y / n))) * 180 / Math.PI;
// Slope in degrees and the way it faces, from the heights around one cell. m is the cell size in meters.
export function slopeOf(w, e, n, s, m) { const dx = (e - w) / (2 * m), dy = (n - s) / (2 * m); return { deg: Math.atan(Math.hypot(dx, dy)) * 180 / Math.PI, faces: (Math.atan2(-dx, -dy) * 180 / Math.PI + 360) % 360 }; }
// Colors for one map square of heights.
export function steepPixels({ width: W, height: H, data }, z, y) {
  const n = 2 ** z, out = new Uint8ClampedArray(W * H * 4), cols = STEEP.map(([max, c]) => [Math.tan(max * Math.PI / 180) ** 2, c && [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))]);
  for (let j = 0; j < H; j++) {
    const m = EARTH / n / W * Math.cos(latOf(y + (j + .5) / H, n) * Math.PI / 180), a = Math.max(0, j - 1), b = Math.min(H - 1, j + 1);
    for (let i = 0; i < W; i++) { const l = Math.max(0, i - 1), r = Math.min(W - 1, i + 1), dx = (data[j * W + r] - data[j * W + l]) / ((r - l) * m), dy = (data[a * W + i] - data[b * W + i]) / ((b - a) * m), g = dx * dx + dy * dy, c = (cols.find(q => g < q[0]) || cols[cols.length - 1])[1]; if (c) { const k = (j * W + i) * 4; out[k] = c[0]; out[k + 1] = c[1]; out[k + 2] = c[2]; out[k + 3] = 255; } }
  }
  return out;
}
// A saddle is a low spot on a ridge: ground rises on two opposite sides and falls away on the other two. Deer often cross there.
// ok(x, y) can turn a spot down, for example when it is not on public land. That happens before the best ones are picked.
export function findSaddles(grid, W, H, cell, ok = () => true) {
  const R = Math.max(2, Math.round(SADDLE.reach / cell)), k = Math.max(1, Math.round(20 / cell)), ring = Array.from({ length: 24 }, (_, i) => [Math.round(Math.cos(i / 24 * 2 * Math.PI) * R), Math.round(Math.sin(i / 24 * 2 * Math.PI) * R)]);
  const h = new Float32Array(W * H); for (let y = k; y < H - k; y++) for (let x = k; x < W - k; x++) { let t = 0; for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) t += grid[(y + j) * W + x + i]; h[y * W + x] = t / (2 * k + 1) ** 2; }
  const found = [], M = R + k + 1, d = new Float32Array(24);
  for (let y = M; y < H - M; y++) for (let x = M; x < W - M; x++) {
    const c = h[y * W + x], gx = h[y * W + x + 2] - h[y * W + x - 2], gy = h[(y + 2) * W + x] - h[(y - 2) * W + x]; if (Math.hypot(gx, gy) / (4 * cell) > .09) continue; // the crossing itself is nearly level
    let turns = 0; for (let i = 0; i < 24; i++) d[i] = h[(y + ring[i][1]) * W + x + ring[i][0]] - c; for (let i = 0; i < 24; i++) if (d[i] > 0 !== d[(i + 1) % 24] > 0) turns++; if (turns !== 4) continue;
    const arcs = []; let s = 0; while (d[s] > 0 === d[(s + 23) % 24] > 0) s++; for (let i = 0, best = 0; i < 24; i++) { const v = d[(s + i) % 24]; best = Math.abs(v) > Math.abs(best) ? v : best; if (d[(s + i + 1) % 24] > 0 !== v > 0 || i === 23) { arcs.push(best); best = 0; } }
    const up = Math.min(...arcs.filter(v => v > 0)), down = -Math.max(...arcs.filter(v => v <= 0)); if (up >= SADDLE.rise && down >= SADDLE.dip) found.push({ x, y, score: Math.min(up, down) - Math.hypot(gx, gy) });
  }
  found.sort((a, b) => b.score - a.score); const keep = []; for (const f of found) if (!keep.some(q => Math.hypot(q.x - f.x, q.y - f.y) * cell < SADDLE.apart) && ok(f.x, f.y)) { keep.push(f); if (keep.length >= SADDLE.most) break; } return keep;
}
// Saddles within about two miles of a point. getTile(z, x, y) gives a square of heights in meters.
export async function saddlesNear([lo, la], getTile, ok = () => true) {
  const z = 13, n = 2 ** z, S = 256, X = (lo + 180) / 360 * n, Y = (1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2 * n, tx = Math.floor(X - .5), ty = Math.floor(Y - .5), W = S * 2, g = new Float32Array(W * W);
  const t = await Promise.all([[0, 0], [1, 0], [0, 1], [1, 1]].map(([i, j]) => getTile(z, tx + i, ty + j))); t.forEach((q, k) => { for (let j = 0; j < S; j++) g.set(q.data.subarray(j * S, (j + 1) * S), ((k >> 1) * S + j) * W + (k & 1) * S); });
  const at = (x, y) => [lonOf(tx + (x + .5) / S, n), latOf(ty + (y + .5) / S, n)]; return findSaddles(g, W, W, EARTH / n / S * Math.cos(la * Math.PI / 180), (x, y) => ok(at(x, y))).map(f => ({ at: at(f.x, f.y), score: f.score }));
}
// Ground in plain sight of a hunter. rays[i] holds heights in meters every `step` meters along one direction. Returns true or false for each.
export const SIGHT = { eye: 20 / 3.28084, deer: 3 / 3.28084, reach: 360, step: 12, rays: 120 }; // a 20 foot stand, a deer's back, about 400 yards
export function inSight(ground, rays) { const e = ground + SIGHT.eye; return rays.map(r => { let steepest = -Infinity; return r.map((h, i) => { const d = (i + 1) * SIGHT.step, see = (h + SIGHT.deer - e) / d >= steepest; steepest = Math.max(steepest, (h - e) / d); return see; }); }); }
// Where the sun is: compass direction and height above the horizon, in degrees.
export function sunAt(t, [lo, la]) {
  const r = Math.PI / 180, d = (t - Date.UTC(2000, 0, 1, 12)) / 864e5, g = (357.529 + .98560028 * d) * r, q = 280.459 + .98564736 * d, L = (q + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * r, e = (23.439 - 3.6e-7 * d) * r;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L)), H = ((18.697374558 + 24.06570982441908 * d) * 15 + lo) * r - ra, p = la * r;
  return { up: Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(H)) / r, from: (Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(p) - Math.sin(p) * Math.cos(H)) / r + 360) % 360 };
}
