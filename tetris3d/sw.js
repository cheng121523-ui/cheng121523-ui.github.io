var C='tetris3d-v2';
var FILES=['./','index.html','main.js','engine.js','sfx.js','vendor/three.module.min.js','vendor/RoundedBoxGeometry.js','vendor/RoomEnvironment.js','manifest.webmanifest','apple-touch-icon.png','icon-192.png','icon-512.png','icon-512-maskable.png','favicon.ico','favicon-32.png'];
function addOne(c,f){return fetch(new Request(f,{cache:'reload'})).then(function(r){if(r.status===200)return c.put(f,r);throw new Error(f+' '+r.status);});}
self.addEventListener('install',function(e){e.waitUntil(caches.open(C).then(function(c){return Promise.all(FILES.map(function(f){return addOne(c,f);}));}).then(function(){return self.skipWaiting();}));});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k.indexOf('tetris3d-')===0&&k!==C;}).map(function(k){return caches.delete(k);}));}).then(function(){return self.clients.claim();}));});
// cache-first for the app shell; anything else falls through to the network. Only full 200 responses are cached.
self.addEventListener('fetch',function(e){
 var req=e.request; if(req.method!=='GET')return; var u=new URL(req.url); if(u.origin!==location.origin)return;
 e.respondWith(caches.open(C).then(function(c){return c.match(req,{ignoreSearch:true}).then(function(hit){
  if(hit)return hit;
  return fetch(req).then(function(r){if(r.status===200&&req.mode!=='navigate')c.put(req,r.clone());return r;}).catch(function(){return req.mode==='navigate'?c.match('index.html'):Response.error();});});}));
});
