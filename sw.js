// Makes the installed app open offline: answers from the saved copy, and refreshes that copy in the background.
const CACHE = 'mapamundi', FILES = ['./', 'manifest.json', 'flags.webp', 'countries.js', 'facts.js', 'world.js', 'perth.js', 'suburb-facts.js', 'roads.js', 'states.js', 'towns.js', 'baires.js', 'map.js', 'app.js', 'vendor/d3-array.min.js', 'vendor/d3-geo.min.js', 'vendor/topojson-client.min.js', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !(u.origin === location.origin || /^fonts\.g(oogleapis|static)\.com$/.test(u.hostname))) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const old = await c.match(e.request, {ignoreSearch: u.origin === location.origin});
    const now = fetch(e.request).then(r => {if (r.ok || r.type === 'opaque') c.put(e.request, r.clone()); return r});
    if (old) {e.waitUntil(now.catch(() => {})); return old}
    return now;
  }));
});
