var C='象棋-v12';
var FILES=['./','index.html','engine.js','app.js','board3d.js','ai.js','sfx.js','sfx/select.mp3','sfx/move.mp3','sfx/capture.mp3','sfx/check.mp3','sfx/mate.mp3','sfx/win.mp3','sfx/lose.mp3','sfx/hint.mp3','sfx/start.mp3','jsworker.js','app2d.js',
'vendor/three.module.min.js','vendor/RoundedBoxGeometry.js','vendor/RoomEnvironment.js','fonts/piece.woff',
'engine/worker.js','engine/pikafish.js','engine/pikafish.wasm','engine/pikafish-nosimd.js','engine/pikafish-nosimd.wasm',
'manifest.webmanifest','apple-touch-icon.png','icon-512.png'];
// engine/pikafish.nnue (~50MB) is NOT handled here: engine/worker.js downloads it with progress and keeps it in its own Cache ("xiangqi-nnue-…").
self.addEventListener('install',function(e){e.waitUntil(caches.open(C).then(function(c){return c.addAll(FILES);}).then(function(){return self.skipWaiting();}));});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k!==C&&k.indexOf('xiangqi-nnue-')!==0;}).map(function(k){return caches.delete(k);}));}).then(function(){return self.clients.claim();}));});
self.addEventListener('fetch',function(e){if(e.request.method!=='GET')return;
var u=new URL(e.request.url);
if(u.origin!==location.origin||/\.nnue$/.test(u.pathname))return;
e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(function(r){
var net=fetch(e.request).then(function(n){if(n&&n.ok&&n.type==='basic'){var cp=n.clone();caches.open(C).then(function(c){c.put(e.request,cp);});}return n;}).catch(function(){return r;});
return r||net;}));});
