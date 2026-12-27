// National Weather Service forecast. The last good forecast is kept, with its age, for use without signal.
import { fromCompass, distance } from './geo.js'; import { save, setting } from './store.js';
const API = 'https://api.weather.gov'; let busy;
export async function weather(at, { fresh = false } = {}) {
  const old = await setting('weather'); const near = old && distance(old.at, at) < 25000;
  if (near && !fresh && Date.now() - old.got < 30 * 60000) return pick(old);
  if (navigator.onLine === false) return near ? pick(old) : null;
  try {
    busy ||= (async () => {
      const t = AbortSignal.timeout(9000), p = await (await fetch(`${API}/points/${at[1].toFixed(4)},${at[0].toFixed(4)}`, { signal: t })).json();
      const h = await (await fetch(p.properties.forecastHourly, { signal: t })).json();
      const hours = h.properties.periods.slice(0, 72).map(x => ({ t: +new Date(x.startTime), temp: x.temperature, speed: parseInt(x.windSpeed) || 0, wind: x.windDirection, sky: x.shortForecast, rain: x.probabilityOfPrecipitation?.value ?? null }));
      const w = { at, got: Date.now(), hours }; await save('weather', w); return w;
    })().finally(() => { busy = null; });
    return pick(await busy);
  } catch { return near ? pick(old) : null; }
}
function pick(w) { const now = Date.now(); const h = w.hours.filter(x => x.t <= now + 60000).pop() || w.hours[0]; if (!h || now - h.t > 2 * 36e5) return null; return { ...h, got: w.got, from: h.speed ? fromCompass(h.wind) : null, wind: h.speed && h.wind ? h.wind : 'Calm' }; }
export const age = t => { const m = Math.round((Date.now() - t) / 60000); return m < 2 ? 'just now' : m < 90 ? `${m} min ago` : `${Math.round(m / 60)} hr ago`; };
