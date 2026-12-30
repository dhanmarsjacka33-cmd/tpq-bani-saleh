// Service Worker — TPQ Bani Saleh Cicadas
// Cache version incremented so installed clients discard the older shell.
const CACHE_NAME = 'tpq-bani-saleh-v23';
const APP_SHELL = ['./', './index.html', './styles.css?v=23', './manifest.json'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_SHELL).catch(err => {
        console.warn('[SW] Sebagian app shell gagal di-cache:', err);
      }))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);

  // Never cache Google Apps Script requests or any non-GET request.
  if (url.hostname === 'script.google.com' || url.hostname === 'script.googleusercontent.com') return;
  if (request.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;

  // HTML navigations use network-first so a deployment is not hidden behind
  // a stale app shell. Cached HTML is only the offline fallback.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put('./index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('./index.html').then(cached => cached || caches.match('./')))
    );
    return;
  }

  // Same-origin static assets are cache-first with background refresh.
  event.respondWith(
    caches.match(request).then(cached => {
      const network = fetch(request).then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      });
      return cached || network;
    })
  );
});
