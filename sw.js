/* Hisaab service worker: app shell offline, never caches Google API calls */
var CACHE = 'hisaab-202612291000';
var SHELL = ['./', 'index.html', 'app.css?v=202612291000', 'icons.js?v=202612291000', 'countries.js?v=202612291000', 'db.js?v=202612291000', 'insights.js?v=202612291000', 'ask.js?v=202612291000', 'contact.js?v=202612291000', 'app.js?v=202612291000', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'img/welcome-home.jpg', 'img/welcome-add.jpg', 'img/welcome-month.jpg', 'img/welcome-share.jpg'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') {
    if (!/\/(index\.html)?$/.test(u.pathname)) return; // privacy.html and sent.html must never replace the saved app page
    e.respondWith(fetch(e.request).then(function (r) { var c = r.clone(); caches.open(CACHE).then(function (ca) { ca.put('index.html', c); }); return r; })
      .catch(function () { return caches.match('index.html'); }));
    return;
  }
  e.respondWith(caches.match(e.request).then(function (hit) { return hit || fetch(e.request); }));
});
