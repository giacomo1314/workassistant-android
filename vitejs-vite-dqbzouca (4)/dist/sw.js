const CACHE_NAME = 'workassistant-v2';

const PRECACHE_FILES = [
  '/',
  '/manifest.webmanifest',
  '/icons.svg',
  '/icons/pwa-64.png',
  '/icons/pwa-192.png',
  '/icons/pwa-512.png',
  '/icons/pwa-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Non intercettiamo richieste verso altri siti,
  // compresi i server da cui viene scaricato il modello AI.
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request);
          const cache = await caches.open(CACHE_NAME);
          cache.put('/', response.clone());
          return response;
        } catch {
          const cached = await caches.match('/') || await caches.match(request);
          return cached || Response.error();
        }
      })()
    );
    return;
  }

  // Risorse statiche con hash nel nome (js, css): cache-first.
  const isBuildAsset = url.pathname.startsWith('/assets/');

  event.respondWith(
    (async () => {
      const cached = await caches.match(request);
      if (cached) return cached;

      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          if (isBuildAsset) {
            cache.put(request, response.clone());
          }
        }
        return response;
      } catch {
        return Response.error();
      }
    })()
  );
});
