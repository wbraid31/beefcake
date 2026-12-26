// Everything the hunter records lives here, on the phone. Each change is written at once, so a dead battery loses nothing.
let dbp;
const STORES = ['hunts', 'pins', 'photos', 'areas', 'settings'];
function db() {
  return dbp ||= new Promise((ok, no) => {
    const r = indexedDB.open('beefcake', 1);
    r.onupgradeneeded = () => STORES.forEach(s => r.result.objectStoreNames.contains(s) || r.result.createObjectStore(s, { keyPath: 'id' }));
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); dbp = null; }; ok(r.result); };
    r.onerror = () => { dbp = null; no(r.error); };
  });
}
async function run(store, mode, fn) {
  const d = await db();
  return new Promise((ok, no) => { const t = d.transaction(store, mode); const r = fn(t.objectStore(store)); t.oncomplete = () => ok(r?.result); t.onabort = t.onerror = () => no(t.error); });
}
export const all = s => run(s, 'readonly', o => o.getAll());
export const get = (s, id) => run(s, 'readonly', o => o.get(id));
export const put = (s, v) => run(s, 'readwrite', o => o.put(v)).then(() => v);
export const del = (s, id) => run(s, 'readwrite', o => o.delete(id));
export const setting = async (id, fallback) => (await get('settings', id))?.value ?? fallback;
export const save = (id, value) => put('settings', { id, value });
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const toText = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
export async function backup() {
  const photos = await Promise.all((await all('photos')).map(async p => ({ id: p.id, data: await toText(p.blob) })));
  return { app: 'beefcake', version: 1, made: new Date().toISOString(), hunts: await all('hunts'), pins: await all('pins'), photos };
}
// Restoring adds to what is on the phone. It never deletes, and keeps the newer copy of any hunt in both places.
export async function restore(b) {
  if (b?.app !== 'beefcake' || !Array.isArray(b.hunts) || !Array.isArray(b.pins)) throw new Error('This is not a Beefcake backup file.');
  let n = 0;
  for (const s of ['hunts', 'pins']) for (const x of b[s]) {
    if (!x || typeof x.id !== 'string') continue;
    const have = await get(s, x.id); if (!have || (x.edited || 0) > (have.edited || 0)) { await put(s, x); n++; }
  }
  for (const p of b.photos || []) if (/^data:image\//.test(p.data)) await put('photos', { id: p.id, blob: await (await fetch(p.data)).blob() });
  return n;
}
