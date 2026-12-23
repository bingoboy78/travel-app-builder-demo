// App files and trips: network first, so an update arrives on the next open; the cache answers when the network does not.
// Change VERSION when a file is added to or removed from SHELL.
const VERSION = 'trips-app-v4', TILES = 'trips-tiles-v1', MAX_TILES = 2000, PATIENCE = 3500;
const SHELL = ['./', 'manifest.webmanifest', 'css/app.css', 'img/icon.svg', 'img/icon-512.png',
  ...['main', 'checks', 'dom', 'edit', 'i18n', 'live', 'request', 'store', 'trip', 'wizard'].map((f) => `js/${f}.js`),
  ...['day', 'editor', 'home', 'map', 'more', 'parts', 'places', 'request', 'trips'].map((f) => `js/screens/${f}.js`),
  'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css', 'vendor/rubik/rubik.css',
  ...['cyrillic', 'hebrew', 'latin', 'latin-ext'].map((f) => `vendor/rubik/rubik-${f}-wght-normal.woff2`)];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

// Other sites may share this address, so only our own old caches go
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('trips-') && k !== VERSION && k !== TILES).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function networkFirst(request) {
  const cache = await caches.open(VERSION);
  const network = fetch(request).then(async (response) => {
    if (response.ok) await cache.put(request, response.clone());
    return response;
  });
  const saved = await cache.match(request, { ignoreSearch: true });
  if (!saved) return network;
  const patience = new Promise((resolve) => { setTimeout(resolve, PATIENCE, saved); });
  return Promise.race([network, patience]).then((r) => (r.ok ? r : saved), () => saved);
}

// Map tiles already seen stay available offline
async function tile(request) {
  const cache = await caches.open(TILES);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  await cache.put(request, response.clone());
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_TILES)).map((k) => cache.delete(k)));
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event, url = new URL(request.url);
  if (request.method !== 'GET') return;
  if (url.hostname === 'tile.openstreetmap.org') event.respondWith(tile(request));
  else if (url.origin === location.origin) event.respondWith(networkFirst(request));
});
