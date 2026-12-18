/**
 * 讀書貓 service worker · v7.2
 * Cache static website files only. Never cache authenticated Supabase API data.
 * Both the v6 private page and v7 member page work as offline shells.
 */
'use strict';

const CACHE = 'reading-cat-shell-7.2-1';
const ASSETS = [
  './',
  './index.html',
  './beta.html',           // Old bookmark redirects to index.html.
  './legacy.html',         // Owner-only original 599-question mode.
  './assets/css/app.css',
  './assets/css/legacy.css',
  './assets/js/app.js',
  './assets/js/legacy.js',
  './assets/js/legacy-auth.js',
  './manifest.webmanifest',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE)
    .then(cache => cache.addAll(ASSETS))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(names => Promise.all(names
      .filter(name => name.startsWith('reading-cat-shell-') && name !== CACHE)
      .map(name => caches.delete(name))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  const scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;

  if (event.request.mode === 'navigate') {
    const offlineFile = url.pathname.endsWith('/legacy.html') ? './legacy.html' : './index.html';
    event.respondWith(fetch(event.request)
      .then(response => response.ok ? response : Promise.reject(Error('Unavailable')))
      .catch(() => caches.match(offlineFile)));
    return;
  }

  const staticAsset = ASSETS.some(path => new URL(path, scope).href === url.href);
  if (staticAsset) {
    event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request)));
  }
});
