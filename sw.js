const CACHE_NAME = 'worlds-savior-v1.1.25';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './assets/icon.svg',
  './assets/custom-assets.json',
  './js/main.js',
  './js/data/stats.js',
  './js/data/stages.js',
  './js/data/stagesExpanded.js',
  './js/data/perks.js',
  './js/data/skills.js',
  './js/data/items.js',
  './js/data/cards.js',
  './js/engine/assets.js',
  './js/engine/audio.js',
  './js/engine/input.js',
  './js/engine/save.js',
  './js/world/mapGenerator.js',
  './js/game/gameEngine.js',
  './js/game/renderer.js',
  './js/ui/uiManager.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

// Network-First with Offline Cache Fallback:
// Always gets the latest version when online, and still works 100% offline!
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  event.respondWith(
    fetch(event.request, { cache: 'no-cache' })
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => cached || caches.match('./index.html'))
      )
  );
});
