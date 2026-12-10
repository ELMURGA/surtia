// Red primero; si no hay conexión, la última copia (con su fecha visible).
const CACHE = 'gasolina-v12';
const BASE = ['/', '/styles.css', '/main.js', '/core.js', '/compactar.js', '/sheets.js', '/trip.js', '/lugares.js', '/ev.js', '/icons.js', '/icon.svg', '/vendor/leaflet.js', '/vendor/leaflet.css'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname === '/api/historico') return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copia))); }
        return r;
      })
      .catch(async () => (await caches.match(e.request)) || Response.error()),
  );
});
