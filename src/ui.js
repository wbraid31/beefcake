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
  // Typing is saved as you go, so closing the app mid-note loses nothing.
  root.querySelectorAll('input[data-f]:not([type=checkbox]):not([type=number]),textarea[data-f]').forEach(el => { let t; el.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { obj[el.dataset.f] = el.value.trim(); onSave(el.dataset.f); }, 300); }); el.addEventListener('change', () => clearTimeout(t)); });
  root.querySelectorAll('[data-chips]').forEach(g => g.addEventListener('click', e => { const b = e.target.closest('.chip'); if (!b) return; g.querySelectorAll('.chip').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); obj[g.dataset.chips] = b.dataset.v; onSave(g.dataset.chips); }));
}
export const field = (f, label, v, attr = '') => `<div><label for="f-${f}">${label}</label><input id="f-${f}" data-f="${f}" value="${esc(v)}" ${attr}></div>`;
export const num = (f, label, v) => field(f, label, v, 'type="number" inputmode="decimal" step="any"');
export const pick = (f, label, list, v) => `<div><label for="f-${f}">${label}</label><select id="f-${f}" data-f="${f}">${['', ...list].map(o => `<option ${o === (v || '') ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
export const note = (f, label, v) => `<label for="f-${f}">${label}</label><textarea id="f-${f}" data-f="${f}">${esc(v)}</textarea>`;

// ---------- the sliding panel ----------
// Three resting heights: low (map mostly clear), half, and full. Drag the top edge, or tap the handle.
const P = () => $('#panel'); let panelClose, snap = 'half';
const navTop = () => innerHeight - $('#nav').offsetHeight;
export const panelHeights = () => { const H = navTop(), top = P().querySelector('.drag')?.offsetHeight || 96; return { low: Math.min(top + 6, H * .34), half: Math.round(H * .52), full: Math.round(H - 76) }; };
export const panelHeight = () => P().hidden ? 0 : panelHeights()[snap];
export function setSnap(s) { snap = s; const p = P(); p.style.height = panelHeights()[s] + 'px'; p.dataset.snap = s; const g = p.querySelector('.grab'); if (g) g.setAttribute('aria-label', s === 'full' ? 'Make panel smaller' : 'Make panel bigger'); }
export function panel(title, body, { sub = '', lead = '', to, close, keep } = {}) {
  const p = P(), was = keep ? p.querySelector('.body')?.scrollTop : 0, open = !p.hidden; panelClose = close;
  p.innerHTML = `<div class="drag"><button class="grab" type="button"><i></i></button><div class="head"><div><h2>${esc(title)}</h2>${sub}</div><button class="x" data-pclose aria-label="Close">✕</button></div>${lead}</div><div class="body">${body}</div>`;
  p.hidden = false; document.body.classList.add('paneled'); setSnap(to || (open ? snap : 'half')); if (was) p.querySelector('.body').scrollTop = was; return p;
}
export function closePanel(silent) { const p = P(); if (p.hidden) return; p.hidden = true; p.innerHTML = ''; document.body.classList.remove('paneled'); const f = panelClose; panelClose = null; if (!silent) f?.(); }
{
  let y0 = null, h0, moved, last, speed; const p = P();
  p.addEventListener('pointerdown', e => { if (!e.target.closest('.drag') || e.target.closest('[data-pclose]') || e.button) return; y0 = last = e.clientY; h0 = p.offsetHeight; moved = false; speed = 0; });
  addEventListener('pointermove', e => { if (y0 == null) return; const d = e.clientY - y0; if (!moved && Math.abs(d) < 6) return; if (!moved) { moved = true; p.classList.add('dragging'); } speed = speed * .6 + (e.clientY - last) * .4; last = e.clientY; const H = panelHeights(); p.style.height = Math.max(H.low, Math.min(H.full, h0 - d)) + 'px'; });
  const end = () => { if (y0 == null) return; y0 = null; p.classList.remove('dragging'); if (!moved) return; const H = panelHeights(), h = p.offsetHeight - speed * 9; setSnap(Object.keys(H).reduce((a, b) => Math.abs(H[b] - h) < Math.abs(H[a] - h) ? b : a)); setTimeout(() => { moved = false; }, 0); };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  p.addEventListener('click', e => { if (moved) { e.stopPropagation(); e.preventDefault(); return; } if (e.target.closest('[data-pclose]')) return closePanel(); if (e.target.closest('.grab')) setSnap(snap === 'low' ? 'half' : snap === 'half' ? 'full' : 'low'); }, true);
  addEventListener('resize', () => { if (!p.hidden) setSnap(snap); }); addEventListener('keydown', e => { if (e.key === 'Escape' && $('#sheet').hidden) closePanel(); });
}
