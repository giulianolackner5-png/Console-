const CACHE_NAME = 'at-console-v2.1';
const ASSETS_TO_CACHE = [
    './',
    './index.html',
    './style.css',
    './config.js',
    './manifest.json',
    './logo.png',
    './settings.png',
    './system/bios.js',
    './system/os.js',
    './system/sdk.js',
    './games/neon_pulse.js',
    './games/orbit_dash.js',
    './apps/youtube.js'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS_TO_CACHE))
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
            );
        })
    );
    self.clients.claim();
});

self.addEventListener('fetch', (event) => {
    const url = new URL(event.request.url);

    // Exclusion stricte de version.json et des appels API externes (Piped/YouTube) du cache
    if (url.pathname.endsWith('version.json') || url.origin !== self.location.origin) {
        event.respondWith(fetch(event.request, { cache: 'no-store' }));
        return;
    }

    // Stratégie 100 % Network First pour tous les fichiers locaux de la console
    event.respondWith(
        fetch(event.request, { cache: 'no-cache' })
            .then((networkResponse) => {
                if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
                    const responseClone = networkResponse.clone();
                    caches.open(CACHE_NAME).then((cache) => {
                        cache.put(event.request, responseClone);
                    });
                }
                return networkResponse;
            })
            .catch(() => {
                return caches.match(event.request);
            })
    );
});
