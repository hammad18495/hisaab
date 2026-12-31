/* Hisaab service worker: app shell offline, never caches Google API calls */
var CACHE = 'hisaab-202612311625';
var SHELL = ['./', 'index.html', 'lang.js?v=202612311625', 'lang-ur.js?v=202612311625', 'fonts/urdu.woff2', 'app.css?v=202612311625', 'icons.js?v=202612311625', 'countries.js?v=202612311625', 'db.js?v=202612311625', 'insights.js?v=202612311625', 'cheer.js?v=202612311625', 'ask.js?v=202612311625', 'contact.js?v=202612311625', 'phone.js?v=202612311625', 'search.js?v=202612311625', 'app.js?v=202612311625', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'img/welcome-home.jpg', 'img/welcome-add.jpg', 'img/welcome-month.jpg', 'img/welcome-share.jpg'].concat(['home', 'add', 'month', 'share'].map(function (n) { return 'img/welcome-' + n + '-ur.jpg'; }));
/* ---- the reminder: the page leaves a note of the last entry it saw; nothing here reads the sheet or goes online ---- */
var BOX = 'hisaab-remind', NOTE = '/hisaab-remind-note', SHOWN = '/hisaab-remind-shown', QUIET = 5 * 864e5;
var LINES = [
  ['No spending, or not telling me?', 'Nothing added for a few days. Just checking in.'],
  ['Is your wallet on holiday?', 'If a few expenses slipped by, now’s a good time to add them.'],
  ['It’s quiet in here', 'No entries lately. Got a minute to add what you spent?'],
  ['Did you spend something?', 'Your sheet hasn’t heard from you in a while. Tap to catch up.']
];
var LINES_UR = [
  ['خرچ نہیں ہوا، یا بتایا نہیں؟', 'کچھ دنوں سے کوئی خرچ درج نہیں ہوا۔ بس یاد دلا رہے ہیں۔'],
  ['آپ کا بٹوا چھٹی پر ہے؟', 'اگر کوئی خرچ رہ گیا ہے تو ابھی درج کر لیں۔'],
  ['یہاں بڑی خاموشی ہے', 'کافی دنوں سے کچھ درج نہیں ہوا۔ ایک منٹ نکال کر خرچ لکھ لیں؟'],
  ['کچھ خرچ کیا؟', 'آپ کی شیٹ کو کافی دن سے کچھ نہیں ملا۔ کھولنے کے لیے دبائیں۔']
];
function readNote(c, k) { return c.match(k).then(function (r) { return r ? r.json() : null; }); }
function remind() {
  return caches.has(BOX).then(function (has) { return has ? caches.open(BOX) : null; }).then(function (c) {
    if (!c) return;
    return Promise.all([readNote(c, NOTE), readNote(c, SHOWN), self.clients.matchAll({ type: 'window' })]).then(function (x) {
      var note = x[0], was = x[1] || { at: 0, i: -1 }, now = Date.now(), hr = new Date().getHours(), ur = note && note.lang === 'ur';
      if (!note || !note.on || !note.last || now - Math.max(note.last, was.at) < QUIET) return;
      if (x[2].some(function (w) { return w.visibilityState === 'visible'; })) return;
      var i = Math.floor(Math.random() * (LINES.length - (was.i >= 0 ? 1 : 0))); if (was.i >= 0 && i >= was.i) i++; // never the same line twice in a row
      return self.registration.showNotification((ur ? LINES_UR : LINES)[i][0], { body: (ur ? LINES_UR : LINES)[i][1], lang: ur ? 'ur' : 'en', dir: ur ? 'rtl' : 'ltr', tag: 'hisaab-remind', icon: 'icons/icon-192.png', badge: 'icons/badge-96.png', silent: hr < 8 || hr >= 22 })
        .then(function () { return c.put(SHOWN, new Response(JSON.stringify({ at: now, i: i }))); });
    });
  });
}
self.addEventListener('periodicsync', function (e) { if (e.tag === 'hisaab-remind') e.waitUntil(remind()); });
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(function (ws) { var w = ws.filter(function (x) { return x.url.indexOf(self.registration.scope) === 0; })[0]; return w ? w.focus() : self.clients.openWindow('./'); }));
});
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); })); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE && k !== BOX; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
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
