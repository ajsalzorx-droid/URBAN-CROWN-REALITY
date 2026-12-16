// ROOMLY service worker. Pages, server actions, /api and admin data are never cached:
// only build files (their names change with their content) and the offline page are.
const CACHE = 'roomly-v2'; // raise the number when offline.html or the icons change
const OFFLINE = '/offline.html';
const PRECACHE = [OFFLINE, '/icons/icon-192.png'];
const MAX_FILES = 150;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(names => Promise.all(names.filter(name => name !== CACHE).map(name => caches.delete(name))))
    .then(() => self.clients.claim()));
});

async function buildFile(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  // "npm run dev" reuses file names and sends no-cache. Saving those files would hide code changes.
  if (response.ok && response.headers.get('cache-control')?.includes('immutable')) {
    await cache.put(request, response.clone());
    const old = (await cache.keys()).filter(key => new URL(key.url).pathname.startsWith('/_next/static/'));
    await Promise.all(old.slice(0, Math.max(0, old.length - MAX_FILES)).map(key => cache.delete(key)));
  }
  return response;
}

self.addEventListener('fetch', event => {
  const { request } = event, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (request.mode === 'navigate') event.respondWith(fetch(request).catch(() => caches.match(OFFLINE)));
  else if (url.pathname.startsWith('/_next/static/')) event.respondWith(buildFile(request));
  else if (PRECACHE.includes(url.pathname)) event.respondWith(fetch(request).catch(() => caches.match(request)));
});
