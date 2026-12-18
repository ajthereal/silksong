// Shared bits of interface: escaping, pictures, tick boxes, thread bars, sheets, toasts.
import { TYPES, isDone, doneWord, isTickable, areaName, setDone, get } from './store.js';
import { enqueue } from './sync.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const enc = encodeURIComponent;
export const glyph = (name, cls = 'ico') => `<svg class="${cls}" aria-hidden="true"><use href="#g-${esc(name)}"/></svg>`;
export const typeGlyph = (type) => glyph((TYPES[type] && TYPES[type].glyph) || 'area');
export const itemHref = (it) => (it.type === 'area' ? `#/area/${enc(it.id)}` : `#/item/${enc(it.type)}/${enc(it.id)}`);
export const plural = (n, one, many) => `${n} ${n === 1 ? one : (many || one + 's')}`;

// ---------- pictures ----------
export function imgUrl(it, width = 160) {
  if (!it) return '';
  if (it.img) return it.img;
  if (it.imgFile) return `https://hollowknight.wiki/w/Special:FilePath/${enc(it.imgFile.replace(/ /g, '_'))}?width=${width}`;
  return '';
}

const initialOf = (name) => (String(name || '?').trim().match(/[A-Za-z0-9]/) || ['?'])[0].toUpperCase();

// Original placeholder: a gold-framed diamond with the entry's initial.
export function placeholder(name, cls = '') {
  return `<span class="ph ${cls}" aria-hidden="true"><svg viewBox="0 0 64 64">
    <rect x="3.5" y="3.5" width="57" height="57" class="ph-frame"/>
    <path d="M32 8 56 32 32 56 8 32z" class="ph-dia"/>
    <path d="M32 13 51 32 32 51 13 32z" class="ph-dia2"/>
    <text x="32" y="33" class="ph-letter" text-anchor="middle" dominant-baseline="central">${esc(initialOf(name))}</text>
  </svg></span>`;
}

export function thumb(it, cls = 'thumb', width = 160) {
  const url = imgUrl(it, width);
  const alt = esc(it?.name || '');
  if (!url) return `<span class="${cls}">${placeholder(it?.name)}</span>`;
  return `<span class="${cls}"><img src="${esc(url)}" alt="${alt}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-ph="${esc(initialOf(it?.name))}"></span>`;
}

// Swap broken pictures for the drawn placeholder (error events don't bubble, so capture).
export function installImageFallback() {
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.dataset.ph) return;
    const span = document.createElement('span');
    span.innerHTML = placeholder(img.dataset.ph);
    img.replaceWith(span.firstElementChild);
  }, true);
}

// ---------- ticks ----------
export function tickBox(it, { big = false } = {}) {
  if (!it || !isTickable(it.type)) return '';
  const on = isDone(it.key);
  const word = doneWord(it.type);
  return `<button type="button" class="tick${big ? ' tick-big' : ''}${on ? ' is-on' : ''}" data-tick="${esc(it.key)}"
    role="checkbox" aria-checked="${on}" aria-label="${esc(word)}: ${esc(it.name)}">
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path class="tick-frame" d="M20 3 37 20 20 37 3 20z"/>
      <path class="tick-fill" d="M20 7 33 20 20 33 7 20z"/>
      <path class="tick-mark" d="M13.5 20.5 18 25l9-10.5"/>
    </svg>
  </button>`;
}

export function doneToggle(it) {
  if (!it || !isTickable(it.type)) return '';
  const on = isDone(it.key);
  const word = doneWord(it.type);
  return `<button type="button" class="done-toggle${on ? ' is-on' : ''}" data-tick="${esc(it.key)}" role="checkbox" aria-checked="${on}">
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path class="tick-frame" d="M20 3 37 20 20 37 3 20z"/>
      <path class="tick-fill" d="M20 7 33 20 20 33 7 20z"/>
      <path class="tick-mark" d="M13.5 20.5 18 25l9-10.5"/>
    </svg>
    <span class="done-on">${esc(word)}</span><span class="done-off">Mark as ${esc(word.toLowerCase())}</span>
  </button>`;
}

// One tap handler for every tick box anywhere in the app.
export function installTicks(onTicked) {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tick]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    const key = btn.dataset.tick;
    const [type, ...rest] = key.split(':');
    const it = get(type, rest.join(':'));
    if (!it) return;
    const done = !isDone(key);
    setDone(key, done);
    enqueue(it, done);
    // Update every tick box for this item that is on screen.
    document.querySelectorAll(`[data-tick="${CSS.escape(key)}"]`).forEach((b) => {
      b.classList.toggle('is-on', done);
      b.setAttribute('aria-checked', String(done));
      b.closest('[data-row]')?.classList.toggle('row-done', done);
    });
    if (done) {
      btn.classList.remove('just-ticked');
      void btn.offsetWidth; // restart the animation
      btn.classList.add('just-ticked');
      try { navigator.vibrate && navigator.vibrate(10); } catch { /* not supported */ }
    }
    onTicked && onTicked(it, done);
  });
}

// ---------- rows ----------
export function row(it, { showArea = true, sub = '' } = {}) {
  const on = isDone(it.key);
  const meta = sub || (showArea && it.type !== 'area' ? areaName(it.area) : '');
  return `<li class="row${on ? ' row-done' : ''}" data-row>
    <a class="row-link" href="${itemHref(it)}">
      ${thumb(it)}
      <span class="row-text">
        <span class="row-name">${esc(it.name)}</span>
        ${meta ? `<span class="row-meta">${esc(meta)}</span>` : ''}
      </span>
    </a>
    ${tickBox(it)}
  </li>`;
}

export function badge(type) {
  const t = TYPES[type] || { label: type };
  return `<span class="badge">${typeGlyph(type)}<span>${esc(t.label)}</span></span>`;
}

// Red thread progress bar.
export function thread(done, total, { label = true } = {}) {
  const p = total ? Math.min(1, done / total) : 0;
  return `<div class="thread-wrap">
    <div class="thread" style="--p:${p.toFixed(4)}" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}">
      <span class="thread-track"></span><span class="thread-fill"></span><span class="thread-needle"></span>
    </div>
    ${label ? `<span class="thread-count">${done} / ${total}</span>` : ''}
  </div>`;
}

// Gold ornamental divider.
export const divider = () => `<div class="rule" aria-hidden="true"><svg viewBox="0 0 200 12" preserveAspectRatio="none"><path d="M0 6h88M112 6h88"/><path d="M100 1 105 6 100 11 95 6z"/><path d="M90 6h4M106 6h4"/></svg></div>`;

export const empty = (text) => `<p class="empty">${esc(text)}</p>`;

// ---------- bottom sheet ----------
let lastFocus = null;
export function openSheet(html, { onClose, label = 'Details' } = {}) {
  closeSheet(true);
  lastFocus = document.activeElement;
  const host = document.getElementById('sheetHost');
  host.innerHTML = `<div class="scrim" data-close></div>
    <section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label)}">
      <div class="sheet-grip" data-grip><span></span></div>
      <button type="button" class="icon-btn sheet-close" data-close aria-label="Close">${glyph('close')}</button>
      <div class="sheet-body">${html}</div>
    </section>`;
  const sheet = host.querySelector('.sheet');
  requestAnimationFrame(() => host.classList.add('open'));
  host.onclick = (e) => { if (e.target.closest('[data-close]')) closeSheet(); };
  host._onClose = onClose;
  // Drag the grip down to close.
  const grip = host.querySelector('[data-grip]');
  let y0 = null;
  grip.addEventListener('pointerdown', (e) => { y0 = e.clientY; grip.setPointerCapture(e.pointerId); sheet.style.transition = 'none'; });
  grip.addEventListener('pointermove', (e) => { if (y0 == null) return; const dy = Math.max(0, e.clientY - y0); sheet.style.transform = `translateY(${dy}px)`; });
  const end = (e) => {
    if (y0 == null) return;
    const dy = e.clientY - y0; y0 = null;
    sheet.style.transition = ''; sheet.style.transform = '';
    if (dy > 80) closeSheet();
  };
  grip.addEventListener('pointerup', end);
  grip.addEventListener('pointercancel', end);
  setTimeout(() => sheet.querySelector('.sheet-close')?.focus({ preventScroll: true }), 50);
  return sheet;
}

export function closeSheet(instant = false) {
  const host = document.getElementById('sheetHost');
  if (!host || !host.firstChild) return;
  const cb = host._onClose; host._onClose = null;
  host.classList.remove('open');
  const closing = host.querySelector('.sheet');
  // Only clear if a newer sheet hasn't opened in the meantime.
  const clear = () => { if (host.querySelector('.sheet') === closing) host.innerHTML = ''; };
  if (instant || matchMedia('(prefers-reduced-motion: reduce)').matches) clear(); else setTimeout(clear, 260);
  cb && cb();
  if (!instant && lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
}
export const sheetOpen = () => !!document.getElementById('sheetHost')?.firstChild;

// ---------- toast ----------
let toastTimer = null;
export function toast(text) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}
