// Router + app shell.
import * as store from './store.js';
import { startSync, onStatus, statusText, flush, enqueue } from './sync.js';
import { installTicks, installImageFallback, closeSheet, sheetOpen, esc } from './ui.js';
import home from './views/home.js';
import searchView from './views/search.js';
import mapView from './views/map.js';
import bosses from './views/bosses.js';
import hundred from './views/hundred.js';
import walk from './views/walk.js';
import detail from './views/detail.js';
import areaView from './views/area.js';
import settings from './views/settings.js';


const viewEl = document.getElementById('view');
const titleEl = document.getElementById('topTitle');
const backBtn = document.getElementById('backBtn');
const tabbar = document.getElementById('tabbar');

let current = null; // { update, destroy }
const stack = [];
const scrolls = new Map();

export function parseHash(hash = location.hash) {
  const h = (hash || '').replace(/^#/, '') || '/';
  const [pathPart, queryPart = ''] = h.split('?');
  const parts = pathPart.split('/').filter(Boolean).map((p) => { try { return decodeURIComponent(p); } catch { return p; } });
  const query = Object.fromEntries(new URLSearchParams(queryPart));
  return { parts, query, raw: '#' + h };
}

function pick({ parts }) {
  const [a, b, c] = parts;
  if (!a) return { view: home, tab: 'home' };
  if (a === 'search') return { view: searchView, tab: '' };
  if (a === 'map') return { view: mapView, tab: 'map' };
  if (a === 'list' && b === 'bosses') return { view: bosses, tab: 'bosses' };
  if (a === 'list' && b === '100') return { view: hundred, tab: '100' };
  if (a === 'walk') return { view: walk, tab: 'walk' };
  if (a === 'item' && b && c) return { view: detail, tab: '', args: { type: b, id: c } };
  if (a === 'area' && b) return { view: areaView, tab: '', args: { id: b } };
  if (a === 'settings') return { view: settings, tab: '' };
  return { view: null, tab: '' };
}

function render() {
  const route = parseHash();
  // Back or forward? Restore the scroll spot when going back.
  const prevRaw = stack[stack.length - 1];
  if (prevRaw) scrolls.set(prevRaw, window.scrollY);
  let goingBack = false;
  if (stack.length > 1 && stack[stack.length - 2] === route.raw) { stack.pop(); goingBack = true; }
  else if (prevRaw !== route.raw) stack.push(route.raw);
  if (stack.length > 60) stack.shift();

  if (sheetOpen()) closeSheet(true);
  if (current && current.destroy) current.destroy();
  current = null;

  const { view, tab, args } = pick(route);
  document.body.dataset.route = route.parts[0] || 'home';
  tabbar.querySelectorAll('a').forEach((a) => a.classList.toggle('is-active', a.dataset.tab === tab));
  backBtn.hidden = !route.parts.length;

  if (!view) {
    titleEl.textContent = 'Lost page';
    viewEl.innerHTML = `<div class="page"><div class="note frame"><p>I can't find that page. It may have moved.</p><p><a class="btn" href="#/">Go to the home page</a></p></div></div>`;
    window.scrollTo(0, 0);
    return;
  }
  try {
    const out = view({ ...route, ...(args || {}) });
    titleEl.textContent = out.title || 'Silksong Guide';
    document.title = out.title && out.title !== 'Silksong Guide' ? `${out.title} | Silksong Guide` : 'Silksong Guide';
    // A fresh container per page, so listeners from the last page go away with it.
    const page = document.createElement('div');
    page.className = 'view-page';
    page.innerHTML = out.html;
    viewEl.replaceChildren(page);
    current = out.mount ? (out.mount(page) || {}) : {};
    if (!current.update && out.update) current.update = out.update;
  } catch (err) {
    console.error(err);
    viewEl.innerHTML = `<div class="page"><div class="note frame"><p>Something went wrong on this page: ${esc(err.message)}.</p><p><a class="btn" href="#/">Go to the home page</a></p></div></div>`;
  }
  const y = goingBack ? (scrolls.get(route.raw) || 0) : 0;
  window.scrollTo(0, y);
  refreshSyncStatus();
}

export function refreshSyncStatus() {
  const s = statusText();
  document.querySelectorAll('[data-sync-status]').forEach((el) => {
    el.textContent = s.text;
    el.closest('[data-sync-tone]')?.setAttribute('data-sync-tone', s.tone);
  });
}

function goBack() {
  if (stack.length > 1) history.back();
  else location.hash = '#/';
}

async function boot() {
  installImageFallback();
  installTicks();
  backBtn.addEventListener('click', goBack);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheetOpen()) closeSheet(); });

  await store.loadData();
  const seeded = store.seedFirstRun();
  if (seeded.length) {
    // Queue the pre-ticked bosses so the sheet learns about them too.
    for (const b of seeded) enqueue(b, true);
  }

  store.onChange(() => { if (current && current.update) current.update(); });
  onStatus(refreshSyncStatus);
  window.addEventListener('hashchange', render);
  render();

  startSync()?.then?.((r) => { if (r === 'restored') render(); }).catch((e) => console.warn(e));
  setInterval(refreshSyncStatus, 30000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { refreshSyncStatus(); flush(); } });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('Offline mode is not available:', e.message));
  }
}

boot();
