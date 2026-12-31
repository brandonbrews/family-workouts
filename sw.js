// Service worker: lets the app open and run offline.
// Bump VERSION whenever you change any file below so phones pick up the new copy.
const VERSION = 'v25';
const CACHE = 'family-workouts-' + VERSION;
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'icon.svg',
  'demos.js', 'coach.js', 'edit.js', 'weights.js', 'swaps.js', 'variety.js', 'facts.js', 'awake.js', 'coach.css',
  'alebrijes/brandon.svg', 'alebrijes/deb.svg', 'alebrijes/asa.svg', 'alebrijes/bowden.svg', 'alebrijes/elara.svg'];
// routines.json is not here: the page gets it from the Worker behind the PIN and keeps it in localStorage.

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('family-workouts-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Same-origin GETs: try the network first so site edits show up,
// fall back to the cache when offline. Requests to the Worker (routines, sync) pass through.
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
