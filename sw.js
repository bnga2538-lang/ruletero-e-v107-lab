const CACHE = 'ruletero-e-v107-lab-rev02';
const FILES = ['./', './index.html', './app.js?revision=serie-e-107-lab-rev02',
  './lab.mjs', './motor106.mjs', './manifest-e-plus.webmanifest', './e-plus-192.png', './e-plus-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES.map(url => new Request(url, {cache: 'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('ruletero-e-v107-lab-') && key !== CACHE)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return;
  event.respondWith(caches.open(CACHE).then(async cache => {
    if (event.request.mode === 'navigate') {
      try {
        const response = await fetch(event.request, {cache: 'no-store'});
        if (response.ok) return response;
      } catch {
        // Use the installed page while offline.
      }
      const installed = await cache.match('./index.html');
      return installed || Response.error();
    }
    const cached = await cache.match(event.request);
    if (cached) return cached;
    return fetch(event.request);
  }));
});
