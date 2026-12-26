// Small shared screen helpers.
export const $ = s => document.querySelector(s);
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const link = u => /^https:\/\//.test(u || '') ? esc(u) : '#';
let undoFn, toastT;
export function toast(msg, undo) { undoFn = undo; $('#toast').innerHTML = `<div>${esc(msg)}${undo ? ' <button data-undo style="background:none;border:0;color:#ffb48f;font-weight:750;padding:8px;pointer-events:auto">Undo</button>' : ''}</div>`; clearTimeout(toastT); toastT = setTimeout(() => { $('#toast').innerHTML = ''; }, undo ? 6000 : 3200); }
$('#toast').addEventListener('click', e => { if (e.target.closest('[data-undo]')) { $('#toast').innerHTML = ''; undoFn?.(); } });
let onClose, back;
export function sheet(title, body, { sub = '', close } = {}) {
  const s = $('#sheet'); if (s.hidden) back = document.activeElement; onClose = close; s.innerHTML = `<div class="head"><div><h2 tabindex="-1">${esc(title)}</h2>${sub ? `<p class="soft">${sub}</p>` : ''}</div><button class="x" data-close aria-label="Close">✕</button></div>${body}`; s.hidden = false; $('#scrim').hidden = false; s.scrollTop = 0; s.querySelector('h2').focus({ preventScroll: true }); return s;
}
export function closeSheet() { if ($('#sheet').hidden) return; $('#sheet').hidden = true; $('#scrim').hidden = true; $('#sheet').innerHTML = ''; const f = onClose; onClose = null; back?.focus?.({ preventScroll: true }); f?.(); }
$('#scrim').addEventListener('click', closeSheet); $('#sheet').addEventListener('click', e => { if (e.target.closest('[data-close]')) closeSheet(); });
addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
export const chips = (name, list, on, wrap) => `<div class="chips ${wrap ? 'wrap' : ''}" data-chips="${name}">${list.map(([v, t]) => `<button type="button" class="chip ${v === on ? 'on' : ''}" aria-pressed="${v === on}" data-v="${esc(v)}">${esc(t)}</button>`).join('')}</div>`;
// Every field saves as it changes. There is no Save button to forget.
export function bind(root, obj, onSave) {
  root.querySelectorAll('[data-f]').forEach(el => el.addEventListener('change', () => { const v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? null : +el.value) : el.value.trim(); obj[el.dataset.f] = v; onSave(el.dataset.f); }));
  root.querySelectorAll('[data-chips]').forEach(g => g.addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; g.querySelectorAll('.chip').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); obj[g.dataset.chips] = b.dataset.v; onSave(g.dataset.chips); }));
}
export const field = (f, label, v, attr = '') => `<div><label for="f-${f}">${label}</label><input id="f-${f}" data-f="${f}" value="${esc(v)}" ${attr}></div>`;
export const num = (f, label, v) => field(f, label, v, 'type="number" inputmode="decimal" step="any"');
export const pick = (f, label, list, v) => `<div><label for="f-${f}">${label}</label><select id="f-${f}" data-f="${f}">${['', ...list].map(o => `<option ${o === (v || '') ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
export const note = (f, label, v) => `<label for="f-${f}">${label}</label><textarea id="f-${f}" data-f="${f}">${esc(v)}</textarea>`;
