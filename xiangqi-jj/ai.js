// AI controller: Pikafish (NNUE, WebAssembly, single thread in a Worker) for 中等/困难,
// built-in JS engine (worker) for 简单 and as fallback. Every move is re-checked by engine.js.
const SIMD_PROBE = new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]);

// 竞技版 v2: five levels, weakest → strongest.
//  js    = built-in engine in a worker (js = its LEVELS key)
//  pf    = Pikafish; multipv>1 → pick at random among moves within `window` centipawns of the best
//  blunder: probability of playing a random legal move instead (softens the low levels)
export const LEVEL_CFG = {
  1: { name: '新手', engine: 'js', js: 'novice', blunder: 0.2 },
  2: { name: '入门', engine: 'js', js: 'easy', blunder: 0.05 },
  3: { name: '业余', engine: 'pf', go: 'depth 4', multipv: 4, window: 80, blunder: 0.03 },
  4: { name: '高手', engine: 'pf', go: 'depth 8', multipv: 2, window: 15 },
  5: { name: '大师', engine: 'pf', go: 'movetime 1800', multipv: 1, window: 0 }
};

function wasmOk() {
  try { return typeof WebAssembly === 'object' && WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0])); } catch (e) { return false; }
}
function simdOk() { try { return WebAssembly.validate(SIMD_PROBE); } catch (e) { return false; } }

export class AI {
  constructor(base) {
    this.base = base || './';
    this.pfState = 'idle';   // idle | loading | ready | failed
    this.progress = 0;       // 0..1
    this.cached = false;
    this.error = '';
    this.listeners = [];
    this.pending = [];       // queue of pf searches
    this.jsw = null; this.jsSeq = 0; this.jsWait = new Map();
    this.lastInfo = null;
  }
  on(fn) { this.listeners.push(fn); }
  _emit() { this.listeners.forEach(f => { try { f(this); } catch (e) {} }); }

  ensurePikafish() {
    if (this.pfState !== 'idle') return;
    if (!wasmOk() || typeof Worker === 'undefined') { this.pfState = 'failed'; this.error = '此浏览器不支持 WebAssembly'; this._emit(); return; }
    this.pfState = 'loading'; this._emit();
    const w = new Worker(this.base + 'engine/worker.js');
    this.pf = w;
    w.onmessage = (e) => this._pfMsg(e.data);
    w.onerror = (e) => { this._pfFail(e.message || 'worker error'); };
    w.postMessage({ type: 'init', simd: simdOk(), netUrl: new URL(this.base + '../xiangqi/engine/pikafish.nnue', location.href).href   /* shared with /xiangqi/ (same 50MB net, same cache) */ });
  }
  _pfFail(msg) {
    this.pfState = 'failed'; this.error = msg || '';
    const q = this.pending; this.pending = [];
    q.forEach(p => p.reject(new Error(msg)));
    this._emit();
  }
  _pfMsg(m) {
    if (m.type === 'progress') { this.progress = m.total ? m.loaded / m.total : 0; this.cached = !!m.cached; this._emit(); return; }
    if (m.type === 'ready') { this.pfState = 'ready'; this.progress = 1; this._emit(); this._kick(); return; }
    if (m.type === 'error') {
      if (this.pfState !== 'ready') { this._pfFail(m.error); return; }
      // engine died mid-game (should not happen with legal positions): restart on next request
      try { this.pf.terminate(); } catch (e) {}
      this.pfState = 'idle';
      const q = this.pending; this.pending = [];
      q.forEach(p => p.reject(new Error(m.error)));
      this._emit();
      return;
    }
    if (m.type === 'line') {
      const cur = this.pending[0];
      if (!cur || !cur.started) return;
      const line = m.line;
      if (line.startsWith('info ') && line.indexOf(' pv ') > 0) {
        const mpv = +(/ multipv (\d+)/.exec(line) || [0, 1])[1];
        const depth = +(/ depth (\d+)/.exec(line) || [0, 0])[1];
        let score = 0;
        const cp = / score cp (-?\d+)/.exec(line), mt = / score mate (-?\d+)/.exec(line);
        if (cp) score = +cp[1]; else if (mt) score = (+mt[1] > 0 ? 30000 - +mt[1] : -30000 - +mt[1]);
        const pv = line.split(' pv ')[1].trim().split(/\s+/);
        if (/ (upperbound|lowerbound)/.test(line)) return;
        cur.lines[mpv] = { depth, score, move: pv[0], pv, mate: mt ? +mt[1] : 0 };
        cur.depth = Math.max(cur.depth || 0, depth);
        const nps = / nps (\d+)/.exec(line); if (nps) cur.nps = +nps[1];
      } else if (line.startsWith('bestmove')) {
        const best = line.split(/\s+/)[1];
        this.pending.shift();
        cur.resolve({ best, lines: cur.lines, depth: cur.depth, nps: cur.nps });
        this._kick();
      }
    }
  }
  _kick() {
    if (this.pfState !== 'ready') return;
    const cur = this.pending[0];
    if (!cur || cur.started) return;
    cur.started = true;
    const pos = 'position fen ' + cur.fen + ' - - 0 1' + (cur.moves.length ? ' moves ' + cur.moves.join(' ') : '');
    this.pf.postMessage({ type: 'cmd', cmd: 'setoption name MultiPV value ' + cur.multipv });
    this.pf.postMessage({ type: 'cmd', cmd: pos });
    this.pf.postMessage({ type: 'cmd', cmd: 'go ' + cur.go });
  }
  pikafish(fen, moves, go, multipv) {
    this.ensurePikafish();
    return new Promise((resolve, reject) => {
      if (this.pfState === 'failed') return reject(new Error(this.error));
      const job = { fen, moves, go, multipv: multipv || 1, lines: {}, resolve, reject, started: false };
      this.pending.push(job);
      // safety net: never let the UI wait forever
      job.timer = setTimeout(() => {
        const i = this.pending.indexOf(job);
        if (i < 0) return;
        if (this.pfState === 'loading' && !job.started) return;   // still downloading: keep waiting
        this.pending.splice(i, 1); reject(new Error('timeout'));
      }, 25000);
      this._kick();
    });
  }
  js(fen, moves, level) {
    if (!this.jsw) {
      this.jsw = new Worker(this.base + 'jsworker.js');
      this.jsw.onmessage = (e) => { const f = this.jsWait.get(e.data.id); if (f) { this.jsWait.delete(e.data.id); f(e.data); } };
    }
    const id = ++this.jsSeq;
    return new Promise(res => { this.jsWait.set(id, res); this.jsw.postMessage({ id, fen, moves, level }); });
  }

  // 提示: best move for the side to move. Pikafish if it is already loaded, otherwise the built-in engine (in a worker).
  async hint(rootFen, moves, legalSet) {
    const fenBoard = rootFen.split(' ').slice(0, 2).join(' ');
    if (this.pfState === 'ready') {
      try { const r = await this.pikafish(fenBoard, moves, 'movetime 900', 1); if (legalSet.has(r.best)) return r.best; } catch (e) {}
    }
    const r = await this.js(rootFen, moves, 'fallback');
    return r && r.move;
  }

  // returns {move: iccs, engine, ms, depth}
  async think(rootFen, moves, level, legalSet) {
    const cfg = LEVEL_CFG[level] || LEVEL_CFG[2];
    const t0 = performance.now();
    const fenBoard = rootFen.split(' ').slice(0, 2).join(' ');
    if (cfg.blunder && legalSet.size > 1 && Math.random() < cfg.blunder) {
      const arr = Array.from(legalSet);
      this.lastInfo = { engine: 'random', ms: 0 };
      return { move: arr[(Math.random() * arr.length) | 0], engine: 'random', ms: 0 };
    }
    if (cfg.engine === 'pf' && this.pfState !== 'failed') {
      try {
        const r = await this.pikafish(fenBoard, moves, cfg.go, cfg.multipv);
        let move = r.best;
        if (cfg.multipv > 1) {
          const ls = Object.values(r.lines).filter(l => legalSet.has(l.move));
          const top = ls.reduce((a, l) => Math.max(a, l.score), -1e9);
          const cand = ls.filter(l => l.score >= top - cfg.window && !(top > 20000 && l.score < 20000));
          if (cand.length) move = cand[(Math.random() * cand.length) | 0].move;
        }
        this.lastInfo = { engine: 'pikafish', depth: r.depth, nps: r.nps, ms: Math.round(performance.now() - t0), best: r.best, score: r.lines[1] && r.lines[1].score };
        if (legalSet.has(move)) return { move, engine: 'pikafish', ms: this.lastInfo.ms, depth: r.depth };
        if (legalSet.has(r.best)) return { move: r.best, engine: 'pikafish', ms: this.lastInfo.ms, depth: r.depth };
      } catch (e) { /* fall through to JS engine */ }
    }
    const lvl = cfg.engine === 'js' ? (cfg.js || 'easy') : 'fallback';
    const r = await this.js(rootFen, moves, lvl);
    this.lastInfo = { engine: 'js', ms: Math.round(performance.now() - t0) };
    return { move: r.move, engine: 'js', ms: this.lastInfo.ms };
  }
}
