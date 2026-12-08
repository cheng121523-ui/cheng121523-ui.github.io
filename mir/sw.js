var C = 'mir-v1';
var FILES = ['./', 'index.html', 'style.css', 'data.js', 'gfx.js', 'audio.js', 'world.js', 'game.js', 'render.js', 'ui.js', 'main.js', 'manifest.webmanifest', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'icon-512-maskable.png', 'favicon-32.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(C).then(function (c) { return Promise.all(FILES.map(function (f) { return fetch(new Request(f, { cache: 'reload' })).then(function (r) { if (r.status === 200) return c.put(f, r); }); })); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== C && k.indexOf('mir-') === 0; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return; var u = new URL(e.request.url); if (u.origin !== location.origin || u.pathname.indexOf('/mir/') < 0 && location.pathname.indexOf('/mir/') >= 0) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (r) {
    var net = fetch(e.request).then(function (n) { if (n && n.status === 200 && n.type === 'basic') { var cp = n.clone(); caches.open(C).then(function (c) { c.put(e.request, cp); }); } return n; }).catch(function () { return r; });
    return r || net;
  }));
});
