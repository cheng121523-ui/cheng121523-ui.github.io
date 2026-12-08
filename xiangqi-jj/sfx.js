// Game sounds. Original SFX (tools/make_sfx.py) shipped as small mp3s.
// v14: built to survive iOS/Safari. Web Audio is the main path; a pool of gesture-primed HTMLAudio elements is the
// fallback when the context is suspended / interrupted (page backgrounded, phone locked, call, Siri) and no tap is
// available to resume it (the AI answers on its own). Sounds are never silently dropped: they go to the fallback
// right away and, if that fails too, wait a moment for the context to come back.
const NAMES = ['select', 'move', 'capture', 'check', 'mate', 'win', 'lose', 'hint', 'start', 'tick', 'tick2', 'vs', 'draw'];
const VOL = { select: 0.9, move: 1, capture: 1, check: 1, mate: 0.95, win: 0.9, lose: 0.9, hint: 0.7, start: 0.8, tick: 0.55, tick2: 0.7, vs: 0.85, draw: 0.85 };
const POOL = { select: 2, move: 3, capture: 3, check: 2, mate: 1, win: 1, lose: 1, hint: 1, start: 1, tick: 2, tick2: 2, vs: 1, draw: 1 };
const STALE_MS = 1600;      // a queued sound older than this is dropped (a late 落子 click would be confusing)

export class SFX {
  constructor(base = 'sfx/') {
    this.base = base;
    this.enabled = true;
    this.ctx = null; this.master = null; this.analyser = null;
    this.raw = {}; this.buf = {}; this.els = {};
    this.unlocked = false;
    this.log = [];            // test hook: what was played and how
    this.stats = { calls: 0, webaudio: 0, html: 0, queued: 0, dropped: 0, resumes: 0, rebuilds: 0 };
    this.mode = 'none';
    this.pending = [];
    this._resumeAt = 0; this._badGestures = 0;
    this._makeCtx();
    this._prefetch();
    // every real gesture (re)unlocks audio: iOS only lets a context start / leave 'interrupted' from inside one
    const un = () => this.unlock();
    ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'mousedown', 'click', 'keydown'].forEach(ev => window.addEventListener(ev, un, { capture: true, passive: true }));
    // coming back to the page (unlock the phone, switch back to the PWA): try to bring the context back at once
    const back = () => { if (document.visibilityState !== 'hidden') this._tryResume(); };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('pageshow', back);
    window.addEventListener('focus', back);
    window.addEventListener('online', back);
  }
  _makeCtx() {
    const AC = window.AudioContext || window.webkitAudioContext;
    try {
      if (!AC) return;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain(); this.master.gain.value = 1;
      this.analyser = this.ctx.createAnalyser(); this.analyser.fftSize = 1024;
      this.master.connect(this.analyser); this.analyser.connect(this.ctx.destination);
      this.mode = 'webaudio';
      // leaving 'running' (interrupted by a call, lock screen, ...) or coming back: react at once
      this.ctx.onstatechange = () => { if (this.ctx.state === 'running') this._flush(); };
    } catch (e) { this.ctx = null; this.master = null; this.analyser = null; }
  }
  _prefetch() {
    NAMES.forEach(n => {
      const url = this.base + n + '.mp3';
      const get = (tries) => fetch(url).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(ab => {
        this.raw[n] = ab; this._decode(n);
      }).catch(() => { if (tries > 0) setTimeout(() => get(tries - 1), 1500); });
      get(3);
      // fallback elements: a small pool per sound so overlapping sounds do not cut each other
      try {
        this.els[n] = [];
        for (let i = 0; i < (POOL[n] || 1); i++) { const a = new Audio(); a.preload = 'auto'; a.src = url; a.setAttribute('playsinline', ''); this.els[n].push(a); }
      } catch (e) {}
    });
  }
  _decode(n) {
    if (!this.ctx || !this.raw[n] || this.buf[n]) return;
    const ab = this.raw[n].slice(0);
    const ok = b => { if (b) this.buf[n] = b; };
    try {
      const p = this.ctx.decodeAudioData(ab, ok, () => {});
      if (p && p.then) p.then(ok).catch(() => {});
    } catch (e) {}
  }
  _running() { return !!this.ctx && this.ctx.state === 'running'; }
  _tryResume() {
    if (!this.ctx || this.ctx.state === 'running') return;
    try {
      this.stats.resumes++;
      this._resumeAt = performance.now();
      const p = this.ctx.resume();
      if (p && p.then) p.then(() => this._flush()).catch(() => {});
    } catch (e) {}
  }
  unlock() {
    try {
      // iOS 16.4+: play even with the ring/silent switch on (sound is a core part of the game)
      if (navigator.audioSession && this.enabled && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback';
    } catch (e) {}
    if (this.ctx) {
      if (this.ctx.state !== 'running') {
        // a context that stays dead after a gesture-initiated resume (some iOS builds after an interruption) is replaced
        if (this._resumeAt && performance.now() - this._resumeAt > 900 && this._gestureTried) this._badGestures++;
        if (this._badGestures >= 1) { this._rebuild(); this._badGestures = 0; }
        this._gestureTried = true;
        this._tryResume();
      } else { this._gestureTried = false; this._badGestures = 0; }
      try {
        // a silent buffer played inside the gesture marks the context as started on iOS
        const b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource();
        s.buffer = b; s.connect(this.ctx.destination); s.start(0);
      } catch (e) {}
      NAMES.forEach(n => this._decode(n));
    }
    this._primeEls();
    this.unlocked = true;
  }
  _rebuild() {
    // new context inside the gesture; decoded AudioBuffers are context-independent so they are kept
    try { if (this.ctx) { this.ctx.onstatechange = null; try { this.ctx.close(); } catch (e) {} } } catch (e) {}
    this.stats.rebuilds++;
    this._makeCtx();
    if (this.ctx) NAMES.forEach(n => { if (!this.buf[n]) this._decode(n); });
  }
  // prime every fallback element inside a gesture: an element that has played once from a tap may later be played without one
  _primeEls() {
    Object.values(this.els).forEach(list => list.forEach(a => {
      if (a.__primed || a.__priming) return;
      try {
        a.__priming = true; a.muted = true;
        const p = a.play();
        const fin = (ok) => { try { a.pause(); a.currentTime = 0; } catch (e) {} a.muted = false; a.__priming = false; if (ok) a.__primed = true; };
        if (p && p.then) p.then(() => fin(true)).catch(() => fin(false)); else fin(true);
      } catch (e) { a.__priming = false; a.muted = false; }
    }));
  }
  _webaudio(name, vol) {
    if (!(this._running() && this.buf[name])) return false;
    try {
      const s = this.ctx.createBufferSource(); s.buffer = this.buf[name];
      const g = this.ctx.createGain(); g.gain.value = vol;
      s.connect(g); g.connect(this.master); s.start(0);
      this.log.push({ name, via: 'webaudio', t: Math.round(performance.now()) });
      this.stats.webaudio++;
      return true;
    } catch (e) { return false; }
  }
  _html(name, vol, entry) {
    const list = this.els[name];
    if (!list || !list.length) return false;
    // prefer an idle element that has been unlocked by a gesture
    let a = list.find(x => x.__primed && !x.__priming && (x.paused || x.ended)) || list.find(x => !x.__priming && (x.paused || x.ended)) || list[0];
    try {
      a.volume = vol; a.currentTime = 0;
      const p = a.play();
      this.log.push({ name, via: 'html', t: Math.round(performance.now()) });
      this.stats.html++;
      if (entry) entry.html = true;
      if (p && p.catch) p.catch(() => { if (entry) { entry.html = false; } });
      return true;
    } catch (e) { return false; }
  }
  _flush() {
    const now = performance.now();
    const q = this.pending; this.pending = [];
    q.forEach(e => {
      if (e.done) return;
      if (now - e.t > STALE_MS) { this.stats.dropped++; return; }
      if (e.html) return;                       // the fallback element already sounded it
      if (!this._webaudio(e.name, e.vol)) this.pending.push(e);
      else e.done = true;
    });
  }
  play(name, delay = 0) {
    if (!this.enabled) return;
    if (delay > 0) { setTimeout(() => this.play(name, 0), delay); return; }
    this.stats.calls++;
    const vol = VOL[name] || 1;
    if (this._webaudio(name, vol)) return;
    // context not running (suspended / interrupted / still locked) or buffer not decoded yet:
    // ask it to come back, sound through a primed element now, and keep the request for a moment in case both fail
    this._tryResume();
    const entry = { name, vol, t: performance.now(), html: false, done: false };
    this._html(name, vol, entry);
    this.pending.push(entry); this.stats.queued++;
    // html rejection arrives asynchronously: give the queue a chance after it, and expire it
    setTimeout(() => this._flush(), 120);
    setTimeout(() => this._flush(), 450);
    setTimeout(() => { const n = this.pending.length; this.pending = this.pending.filter(e => performance.now() - e.t <= STALE_MS); this.stats.dropped += n - this.pending.length; }, STALE_MS + 50);
  }
  wake() { this._tryResume(); }
  setEnabled(on) {
    this.enabled = !!on;
    try { if (navigator.audioSession) navigator.audioSession.type = on ? 'playback' : 'auto'; } catch (e) {}
  }
  // test hook: current output level (0..1) from the analyser
  level() {
    if (!this.analyser) return 0;
    const d = new Float32Array(this.analyser.fftSize); this.analyser.getFloatTimeDomainData(d);
    let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); return m;
  }
  diag() { return { state: this.ctx && this.ctx.state, mode: this.mode, bufs: Object.keys(this.buf).length, primed: Object.values(this.els).flat().filter(a => a.__primed).length, pending: this.pending.length, stats: Object.assign({}, this.stats) }; }
}
