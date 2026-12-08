/* Pikafish single-threaded UCI worker (no SharedArrayBuffer needed).
 * msgs in : {type:'init', simd:bool, netUrl}, {type:'cmd', cmd}
 * msgs out: {type:'progress', loaded,total, cached}, {type:'ready'}, {type:'line', line}, {type:'error', error}
 * 'go' runs synchronously inside this worker, so the UI thread never blocks. */
'use strict';
var NET_CACHE = 'xiangqi-nnue-071aefc0';
var command = null;

function post(o) { self.postMessage(o); }

async function getNet(url) {
  var cache = null;
  try { cache = await caches.open(NET_CACHE); } catch (e) { cache = null; }
  if (cache) {
    try {
      var hit = await cache.match(url);
      if (hit) {
        var buf = new Uint8Array(await hit.arrayBuffer());
        if (buf.byteLength > 1000000) { post({ type: 'progress', loaded: buf.byteLength, total: buf.byteLength, cached: true }); return buf; }
      }
    } catch (e) {}
  }
  var res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error('棋力文件下载失败 ' + res.status);
  var total = Number(res.headers.get('content-length')) || 50308806;
  var bytes;
  if (res.body && res.body.getReader) {
    var reader = res.body.getReader(), chunks = [], loaded = 0, lastPost = 0;
    for (;;) {
      var r = await reader.read();
      if (r.done) break;
      chunks.push(r.value); loaded += r.value.byteLength;
      var now = Date.now();
      if (now - lastPost > 120) { lastPost = now; post({ type: 'progress', loaded: loaded, total: Math.max(total, loaded) }); }
    }
    bytes = new Uint8Array(loaded);
    var off = 0;
    for (var i = 0; i < chunks.length; i++) { bytes.set(chunks[i], off); off += chunks[i].byteLength; }
    chunks = null;
  } else {
    bytes = new Uint8Array(await res.arrayBuffer());
  }
  post({ type: 'progress', loaded: bytes.byteLength, total: bytes.byteLength });
  if (cache) {
    try { await cache.put(url, new Response(bytes, { headers: { 'Content-Type': 'application/octet-stream' } })); } catch (e) {}
    // remove any older net caches
    try { var ks = await caches.keys(); for (var k of ks) if (k.indexOf('xiangqi-nnue-') === 0 && k !== NET_CACHE) caches.delete(k); } catch (e) {}
  }
  return bytes;
}

self.onmessage = async function (ev) {
  var m = ev.data || {};
  if (m.type === 'init') {
    try {
      var base = m.simd ? 'pikafish' : 'pikafish-nosimd';
      var netP = getNet(m.netUrl);
      importScripts(base + '.js');
      var mod = await self.Pikafish({
        locateFile: function (f) { return f.endsWith('.wasm') ? base + '.wasm' : f; },
        print: function (l) { post({ type: 'line', line: String(l) }); },
        printErr: function (l) { post({ type: 'stderr', line: String(l) }); }
      });
      var net = await netP;
      mod.FS.writeFile('/pikafish.nnue', net);
      net = null;
      mod.cwrap('pikafish_initialize', null, [])();
      command = mod.cwrap('pikafish_command', null, ['string']);
      command('uci');
      command('setoption name Hash value 32');
      command('isready');
      try { mod.FS.unlink('/pikafish.nnue'); } catch (e) {}
      // warm-up search so the first real move isn't slowed by one-time allocations
      command('position startpos'); command('go depth 6'); command('ucinewgame'); command('isready');
      post({ type: 'ready' });
    } catch (e) {
      post({ type: 'error', error: (e && e.message) || String(e) });
    }
    return;
  }
  if (m.type === 'cmd') {
    if (!command) { post({ type: 'error', error: 'engine not ready' }); return; }
    try { command(m.cmd); } catch (e) { post({ type: 'error', error: (e && e.message) || String(e) }); }
    if (m.id != null) post({ type: 'done', id: m.id });
  }
};
