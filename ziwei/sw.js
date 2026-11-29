var P='紫微斗数-',C=P+'v1';
var FILES=['./','index.html','app.js','manifest.webmanifest','apple-touch-icon.png','icon-512.png'];
self.addEventListener('install',function(e){e.waitUntil(caches.open(C).then(function(c){return c.addAll(FILES);}).then(function(){return self.skipWaiting();}));});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k.indexOf(P)===0&&k!==C;}).map(function(k){return caches.delete(k);}));}).then(function(){return self.clients.claim();}));});
self.addEventListener('fetch',function(e){if(e.request.method!=='GET')return;
e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(function(r){
var net=fetch(e.request).then(function(n){if(n&&n.ok){var cp=n.clone();caches.open(C).then(function(c){c.put(e.request,cp);});}return n;}).catch(function(){return r;});
return r||net;}));});
