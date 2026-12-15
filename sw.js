/* ============================================================
   LAST PIXEL — service worker
   Cache-first for game assets, network-first for page navigation.
   Bump CACHE_VERSION whenever game files change.
   ============================================================ */
const CACHE_VERSION = 'last-pixel-v3';
const CACHE_NAME = CACHE_VERSION;

/*
  Core files needed for the first offline launch.
  Audio is synthesized in js/audio.js, so this game ships no .mp3/.wav files.
  If you later add audio, .glb models, textures, or other assets, either add
  their exact paths here or let the runtime rule below cache them on first use.
*/
const CORE_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './js/storage.js',
  './js/audio.js',
  './js/game.js',
  './js/ui.js',
  './icons/icon-192.png',
  './icons/icon-512.png'

  // Examples for future assets:
  // './assets/audio/theme.mp3',
  // './assets/models/pixel.glb',
  // './assets/textures/grid.png'
];

/* File types that are safe to cache automatically on first request. */
const CACHEABLE = /\.(?:js|mjs|css|html?|json|webmanifest|png|jpe?g|gif|webp|svg|ico|avif|woff2?|ttf|otf|mp3|ogg|oga|wav|m4a|aac|flac|glb|gltf|bin|ktx|ktx2|basis|hdr|exr|dds|tga)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(CORE_ASSETS.map(async (url) => {
      try {
        const response = await fetch(url, { cache: 'no-store' });
        if (response.ok || response.type === 'opaque') {
          await cache.put(url, response.clone());
        }
      } catch (error) {
        /* A missing optional asset must not break installation. */
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigation: prefer fresh content, fall back to the cached game shell.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put('./index.html', response.clone());
        }
        return response;
      } catch (error) {
        return (await caches.match('./index.html')) ||
               (await caches.match('./')) ||
               new Response('Offline — LAST PIXEL has not been cached yet.', {
                 status: 503,
                 headers: { 'Content-Type': 'text/plain' }
               });
      }
    })());
    return;
  }

  // Directory-style requests (e.g. fetch('./')) resolve to the game shell.
  if (url.pathname.endsWith('/')) {
    event.respondWith((async () => {
      const cached = (await caches.match('./index.html')) || (await caches.match('./'));
      if (cached) return cached;
      try {
        return await fetch(request);
      } catch (error) {
        return cached || Response.error();
      }
    })());
    return;
  }

  // Static assets: cache-first, then fetch and store on first use.
  if (CACHEABLE.test(url.pathname)) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok || response.type === 'opaque') {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        return cached || Response.error();
      }
    })());
  }
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
