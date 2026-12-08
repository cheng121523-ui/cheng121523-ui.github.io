var C='象棋JJ-v3';
var FILES=['./','index.html','engine.js','app.js','board3d.js','ai.js','sfx.js','sfx/select.mp3','sfx/move.mp3','sfx/capture.mp3','sfx/check.mp3','sfx/mate.mp3','sfx/win.mp3','sfx/lose.mp3','sfx/hint.mp3','sfx/start.mp3','sfx/tick.mp3','sfx/tick2.mp3','sfx/vs.mp3','sfx/draw.mp3','jsworker.js','app2d.js',
'vendor/three.module.min.js','vendor/RoundedBoxGeometry.js','vendor/RoomEnvironment.js','fonts/piece.woff',
'engine/worker.js','engine/pikafish.js','engine/pikafish.wasm','engine/pikafish-nosimd.js','engine/pikafish-nosimd.wasm',
'manifest.webmanifest','apple-touch-icon.png','icon-192.png','icon-512.png','icon-512-maskable.png','favicon.ico','favicon-32.png'];
// ../xiangqi/engine/pikafish.nnue (~50MB, shared with /xiangqi/) is NOT handled here: engine/worker.js downloads it with progress and keeps it in its own Cache ("xiangqi-nnue-…").
// Install: fetch every file straight from the network (cache:'reload') so a stale HTTP-cache copy of the previous version, or a partial 206
// entry left by <audio> preloading, can never end up in the new cache (c.addAll() rejects on a 206 and the whole install used to fail).
function addOne(c,f){
return fetch(new Request(f,{cache:'reload'})).then(function(r){
if(r.status===200)return c.put(f,r);
return fetch(new Request(f+(f.indexOf('?')<0?'?':'&')+'sw='+Date.now(),{cache:'reload'})).then(function(r2){if(r2.status===200)return c.put(f,r2);throw new Error(f+' '+r2.status);});});}
self.addEventListener('install',function(e){e.waitUntil(caches.open(C).then(function(c){return Promise.all(FILES.map(function(f){return addOne(c,f).catch(function(err){if(/\.mp3$/.test(f))return;throw err;});}));}).then(function(){return self.skipWaiting();}));});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(ks){return Promise.all(ks.filter(function(k){return k!==C&&k.indexOf('象棋JJ-')===0;})   /* only our own old versions: the origin is shared with /xiangqi/ and the other apps */.map(function(k){return caches.delete(k);}));}).then(function(){return self.clients.claim();}));});
self.addEventListener('fetch',function(e){if(e.request.method!=='GET')return;
var u=new URL(e.request.url);
if(u.origin!==location.origin||/\.nnue$/.test(u.pathname))return;
if(e.request.headers.has('range')&&/\.mp3$/.test(u.pathname)){e.respondWith(rangeMp3(e.request));return;}
e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(function(r){
var net=fetch(e.request).then(function(n){if(n&&n.status===200&&n.type==='basic'){var cp=n.clone();caches.open(C).then(function(c){c.put(e.request,cp);});}return n;}).catch(function(){return r;});
return r||net;}));});

// Safari/iOS <audio> asks for byte ranges and refuses a plain 200 from a service worker: answer with a proper 206 (also keeps HTMLAudio fallback working in the installed PWA)
function rangeMp3(req){
return caches.match(req,{ignoreSearch:true}).then(function(r){return r||fetch(new Request(req.url));}).then(function(r){
if(!r||!r.ok)return r;
return r.clone().arrayBuffer().then(function(ab){
var m=/bytes=(\d*)-(\d*)/.exec(req.headers.get('range')||''),size=ab.byteLength,start=0,end=size-1;
if(m){if(m[1]!==''){start=parseInt(m[1],10);if(m[2]!=='')end=Math.min(size-1,parseInt(m[2],10));}else if(m[2]!==''){start=Math.max(0,size-parseInt(m[2],10));}}
if(start>=size||start>end)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
return new Response(ab.slice(start,end+1),{status:206,statusText:'Partial Content',headers:{'Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Content-Length':String(end-start+1),'Content-Range':'bytes '+start+'-'+end+'/'+size}});});
}).catch(function(){return fetch(req);});}
