// Sunrise, sunset and moon, worked out on the phone so they need no signal. (NOAA solar equations.)
const rad = Math.PI / 180, DAY = 864e5, J2000 = Date.UTC(2000, 0, 1, 12);
export const TZ = 'America/Chicago';
export function sunTimes(ymd, [lon, lat]) {
  const [y, m, d] = ymd.split('-').map(Number);
  const event = rise => {
    let t = Date.UTC(y, m - 1, d, 12) - lon * 240000; // local solar noon, first guess
    for (let i = 0; i < 4; i++) {
      const T = (t - J2000) / DAY / 36525;
      const L = (280.46646 + T * 36000.76983) % 360, M = (357.52911 + 35999.05029 * T) * rad;
      const C = (1.914602 - 0.004817 * T) * Math.sin(M) + 0.019993 * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M);
      const O = (125.04 - 1934.136 * T) * rad, lam = (L + C - 0.00569 - 0.00478 * Math.sin(O)) * rad;
      const eps = (23.439291 - 0.0130042 * T + 0.00256 * Math.cos(O)) * rad, dec = Math.asin(Math.sin(eps) * Math.sin(lam));
      const v = Math.tan(eps / 2) ** 2, e = 0.016708634 - 0.000042037 * T, l = L * rad;
      const eq = 4 / rad * (v * Math.sin(2 * l) - 2 * e * Math.sin(M) + 4 * e * v * Math.sin(M) * Math.cos(2 * l) - .5 * v * v * Math.sin(4 * l) - 1.25 * e * e * Math.sin(2 * M));
      const H = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(dec)) - Math.tan(lat * rad) * Math.tan(dec)) / rad;
      t = Date.UTC(y, m - 1, d) + (720 - 4 * (lon + (rise ? H : -H)) - eq) * 60000;
    }
    return new Date(t);
  };
  return { rise: event(true), set: event(false) };
}
export function moon(date = new Date()) {
  const p = ((date - Date.UTC(2000, 0, 6, 18, 14)) / DAY / 29.530588853 % 1 + 1) % 1;
  const names = ['New moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
  return { phase: p, lit: Math.round((1 - Math.cos(2 * Math.PI * p)) / 2 * 100), name: names[Math.round(p * 8) % 8] };
}
export const clock = d => new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(d);
export const ymdOf = d => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
