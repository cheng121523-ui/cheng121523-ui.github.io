// Game sounds. Original SFX (tools/make_sfx.py) shipped as small mp3s.
// Web Audio when possible (low latency, overlapping); HTMLAudio fallback when Web Audio is missing or stays locked.
const NAMES = ['select', 'move', 'capture', 'check', 'mate', 'win', 'lose', 'hint', 'start'];
const VOL = { select: 0.9, move: 1, capture: 1, check: 1, mate: 0.95, win: 0.9, lose: 0.9, hint: 0.7, start: 0.8 };

export class SFX {
  constructor(base = 'sfx/') {
    this.base = base;
    this.enabled = true;
    this.ctx = null; this.master = null; this.analyser = null;
    this.raw = {}; this.buf = {}; this.els = {};
    this.unlocked = false;
    this.log = [];            // test hook: what was played and how
    this.mode = 'none';
    const AC = window.AudioContext || window.webkitAudioContext;
    try {
      if (AC) {
        this.ctx = new AC({ latencyHint: 'interactive' });
        this.master = this.ctx.createGain(); this.master.gain.value = 1;
        this.analyser = this.ctx.createAnalyser(); this.analyser.fftSize = 1024;
        this.master.connect(this.analyser); this.analyser.connect(this.ctx.destination);
        this.mode = 'webaudio';
      }
    } catch (e) { this.ctx = null; }
    this._prefetch();
    // the first real gesture unlocks audio (iOS / autoplay policies)
    const un = () => this.unlock();
    ['pointerdown', 'touchend', 'mousedown', 'keydown'].forEach(ev => window.addEventListener(ev, un, { capture: true, passive: true }));
  }
  _prefetch() {
    NAMES.forEach(n => {
      const url = this.base + n + '.mp3';
      fetch(url).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(ab => {
        this.raw[n] = ab;
        this._decode(n);
      }).catch(() => {});
      // fallback element (also preloads through the HTTP cache / service worker)
      try { const a = new Audio(); a.preload = 'auto'; a.src = url; this.els[n] = a; } catch (e) {}
    });
  }
  _decode(n) {
    if (!this.ctx || !this.raw[n] || this.buf[n]) return;
    const ab = this.raw[n].slice(0);
    const ok = b => { this.buf[n] = b; };
    try {
      const p = this.ctx.decodeAudioData(ab, ok, () => {});
      if (p && p.then) p.then(ok).catch(() => {});
    } catch (e) {}
  }
  unlock() {
    if (this.unlocked && (!this.ctx || this.ctx.state === 'running')) return;
    this.unlocked = true;
    try {
      // iOS 16.4+: play even with the ring/silent switch on (sound is a core part of the game)
      if (navigator.audioSession && this.enabled) navigator.audioSession.type = 'playback';
    } catch (e) {}
    if (this.ctx) {
      try {
        if (this.ctx.state !== 'running') this.ctx.resume();
        const b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource();
        s.buffer = b; s.connect(this.ctx.destination); s.start(0);
      } catch (e) {}
      NAMES.forEach(n => this._decode(n));
    }
    // prime fallback elements inside the gesture so they may play later
    if (!this.ctx) Object.values(this.els).forEach(a => { try { a.muted = true; const p = a.play(); if (p) p.then(() => { a.pause(); a.currentTime = 0; a.muted = false; }).catch(() => { a.muted = false; }); } catch (e) {} });
  }
  play(name, delay = 0) {
    if (!this.enabled) return;
    if (delay > 0) { setTimeout(() => this.play(name, 0), delay); return; }
    const vol = VOL[name] || 1;
    if (this.ctx && this.buf[name] && this.ctx.state === 'running') {
      try {
        const s = this.ctx.createBufferSource(); s.buffer = this.buf[name];
        const g = this.ctx.createGain(); g.gain.value = vol;
        s.connect(g); g.connect(this.master); s.start(0);
        this.log.push({ name, via: 'webaudio', t: Math.round(performance.now()) });
        return;
      } catch (e) {}
    }
    if (this.ctx && this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) {} }
    const el = this.els[name];
    if (el) {
      try {
        const a = el.paused ? el : el.cloneNode(true);
        a.volume = vol; a.currentTime = 0;
        const p = a.play(); if (p && p.catch) p.catch(() => {});
        this.log.push({ name, via: 'html', t: Math.round(performance.now()) });
      } catch (e) {}
    }
  }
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
}
