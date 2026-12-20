'use strict';
const CACHE = 'neon-overdrive-v4';
const FILES = [
  './', './index.html', './game.js?v=4', './manifest.webmanifest',
  './icon-180.png', './icon-192.png', './icon-512.png',
  './neon_drive.mp3', './voltage.mp3', './overdrive.mp3'
];
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('neon-overdrive-') && key !== CACHE).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith((async () => {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response && response.ok) {
        const copy = response.clone();
        const cache = await caches.open(CACHE);
        cache.put(request, copy).catch(() => {});
      }
      return response;
    } catch (error) {
      const fallback = await caches.match('./index.html');
      if (fallback && request.mode === 'navigate') return fallback;
      throw error;
    }
  })());
});
