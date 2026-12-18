// Offline support. Bump VERSION when the app shell changes.
const VERSION = 'v1.0.2';
const SHELL = `ss-shell-${VERSION}`;
const DATA = `ss-data-${VERSION}`;
const IMG = 'ss-img-v1';
const FONT = 'ss-font-v1';
const IMG_MAX = 200;

const SHELL_FILES = [
  './', './index.html', './styles.css', './config.js', './manifest.webmanifest',
  './js/app.js', './js/store.js', './js/sync.js', './js/search.js', './js/map.js', './js/ui.js', './js/version.js',
  './js/views/home.js', './js/views/search.js', './js/views/map.js', './js/views/bosses.js', './js/views/hundred.js',
  './js/views/walk.js', './js/views/detail.js', './js/views/area.js', './js/views/settings.js', './js/views/picker.js',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png',
];
const DATA_FILES = ['./data/bosses.json', './data/collectibles.json', './data/world.json', './data/walkthrough.json'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const shell = await caches.open(SHELL);
    await shell.addAll(SHELL_FILES.map((u) => new Request(u, { cache: 'reload' })));
    const data = await caches.open(DATA);
    await Promise.all(DATA_FILES.map((u) => data.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keep = new Set([SHELL, DATA, IMG, FONT]);
    for (const k of await caches.keys()) if (!keep.has(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

const isSync = (url) => /(^|\.)script\.google(usercontent)?\.com$/.test(url.hostname) || url.searchParams.has('action');

async function trimImages() {
  const c = await caches.open(IMG);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - IMG_MAX; i++) await c.delete(keys[i]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (isSync(url)) return; // never cache the sync link

  const same = url.origin === self.location.origin;

  // Guide data: network first, fall back to the saved copy.
  if (same && url.pathname.includes('/data/') && url.pathname.endsWith('.json')) {
    e.respondWith((async () => {
      const c = await caches.open(DATA);
      try {
        const res = await fetch(req, { cache: 'no-cache' });
        if (res.ok) c.put(url.pathname.replace(/^.*\/data\//, './data/'), res.clone()).catch(() => {});
        return res;
      } catch {
        const hit = await c.match(url.pathname.replace(/^.*\/data\//, './data/')) || await c.match(req, { ignoreSearch: true });
        return hit || new Response('[]', { status: 503, headers: { 'Content-Type': 'application/json' } });
      }
    })());
    return;
  }

  // App shell: cache first.
  if (same) {
    e.respondWith((async () => {
      const hit = await caches.match(req, { ignoreSearch: true });
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res.ok) (await caches.open(SHELL)).put(req, res.clone()).catch(() => {});
        return res;
      } catch {
        if (req.mode === 'navigate') return (await caches.match('./index.html')) || Response.error();
        return Response.error();
      }
    })());
    return;
  }

  // Fonts: cache first.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith((async () => {
      const c = await caches.open(FONT);
      const hit = await c.match(req);
      if (hit) return hit;
      try { const res = await fetch(req); c.put(req, res.clone()).catch(() => {}); return res; }
      catch { return Response.error(); }
    })());
    return;
  }

  // Pictures from the wiki and other sites: cache first, opaque is fine.
  if (req.destination === 'image') {
    e.respondWith((async () => {
      const c = await caches.open(IMG);
      const hit = await c.match(req);
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res.ok || res.type === 'opaque') { await c.put(req, res.clone()); trimImages(); }
        return res;
      } catch { return Response.error(); }
    })());
  }
});
