/**
 * 讀書貓 service worker · v7.6.3
 * Cache static website files only. Never cache authenticated Supabase API data.
 * Both the v6 private page and v7 member page work as offline shells.
 */
'use strict';

const CACHE = 'reading-cat-shell-7.6.3-1';
const ASSETS = [
  './',
  './index.html',
  './beta.html',           // Old bookmark redirects to index.html.
  './legacy.html',         // Owner-only original 599-question mode.
  './assets/css/app.css',
  './assets/css/legacy.css',
  './src/app.js',
  './src/config.js',
  './src/core/practice.js',
  './src/core/router.js',
  './src/core/store.js',
  './src/core/supabase.js',
  './src/core/sync.js',
  './src/domain/answers.js',
  './src/domain/imports.js',
  './src/domain/paging.js',
  './src/domain/questions.js',
  './src/domain/schedule.js',
  './src/domain/session.js',
  './src/main.js',
  './src/ui/components.js',
  './src/ui/dom.js',
  './src/ui/shell.js',
  './src/ui/speech.js',
  './src/views/assessment.js',
  './src/views/bank-library.js',
  './src/views/bank-manage.js',
  './src/views/banks.js',
  './src/views/practice-home.js',
  './src/views/progress.js',
  './src/views/question-editor.js',
  './src/views/quiz-steps.js',
  './src/views/quiz.js',
  './src/views/review.js',
  './src/views/settings.js',
  './src/views/widgets.js',
  './assets/js/legacy.js',
  './assets/js/legacy-auth.js',
  './manifest.webmanifest',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE)
    .then(cache => cache.addAll(ASSETS.map(path => new Request(path, { cache: 'reload' }))))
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
    // Use the same installed release for HTML and JS; do not mix network HTML with cached JS.
    const page = url.pathname === scope.pathname || url.pathname === scope.pathname + 'index.html'
      ? './index.html' : url.pathname === scope.pathname + 'legacy.html'
      ? './legacy.html' : url.pathname === scope.pathname + 'beta.html'
      ? './beta.html' : null;
    if (page) event.respondWith(caches.open(CACHE)
      .then(cache => cache.match(page))
      .then(cached => cached || fetch(event.request)));
    return;
  }

  const staticAsset = ASSETS.some(path => new URL(path, scope).href === url.href);
  if (staticAsset) {
    event.respondWith(caches.open(CACHE).then(cache => cache.match(event.request)).then(cached => cached || fetch(event.request)));
  }
});
