// 3D方块 — original synthesized sound effects and an original looping track (WebAudio, no samples).
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const mid = n => { const m = /^([A-G])(\d)$/.exec(n); return m ? 12 * (+m[2] + 1) + NOTE[m[1]] : null; };
const hz = m => 440 * Math.pow(2, (m - 69) / 12);

const MELODY = [
  'E5 . . G5 . A5 . . C6 . A5 . G5 . E5 .',
  'F5 . . A5 . C6 . . A5 . F5 . E5 . D5 .',
  'E5 . G5 . C6 . . G5 . E5 . . G5 . . .',
  'D5 . . G5 . B5 . . A5 . G5 . D5 . . .',
  'A5 . . C6 . E6 . . D6 . C6 . A5 . . .',
  'C6 . . A5 . F5 . . A5 . C6 . D6 . C6 .',
  'B5 . D6 . G6 . . D6 . B5 . G5 . A5 B5 .',
  'A5 . G5 . D5 . . . G5 . . . . . . .',
].map(b => b.split(' ').map(t => t === '.' ? null : mid(t)));
const CHORDS = [['A2', 'A3', 'C4', 'E4'], ['F2', 'F3', 'A3', 'C4'], ['C3', 'C4', 'E4', 'G4'], ['G2', 'G3', 'B3', 'D4'],
  ['A2', 'A3', 'C4', 'E4'], ['F2', 'F3', 'A3', 'C4'], ['G2', 'G3', 'B3', 'D4'], ['G2', 'G3', 'B3', 'D4']].map(c => c.map(mid));
const BASSPAT = [0, null, 12, null, 0, null, 12, 0, null, 0, 12, null, 0, null, 7, null];

export class Sfx {
  constructor() { this.ctx = null; this.sfxOn = true; this.musicOn = true; this.log = []; this.step = 0; this.timer = null; this.level = 1; this.musicWanted = false; this.nextT = 0; this.duck = 1; }
  unlock() {
    try {
      if (this.ctx && this.ctx.state === 'running' && this._silent) return;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
        const c = this.ctx = new AC({ latencyHint: 'interactive' });
        this.master = c.createGain(); this.master.gain.value = 0.9;
        const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
        this.master.connect(comp); comp.connect(c.destination);
        this.sfxBus = c.createGain(); this.sfxBus.gain.value = 1.9; this.sfxBus.connect(this.master);
        this.musicBus = c.createGain(); this.musicBus.gain.value = 0.42; this.musicBus.connect(this.master);
        // short synthetic reverb
        const len = c.sampleRate * 1.4, ir = c.createBuffer(2, len, c.sampleRate);
        for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
        this.verb = c.createConvolver(); this.verb.buffer = ir; this.verbIn = c.createGain(); this.verbIn.gain.value = 0.35; this.verbIn.connect(this.verb); this.verb.connect(this.master);
        this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const nd = this.noiseBuf.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state !== 'running') this.ctx.resume();
      const b = this.ctx.createBuffer(1, 1, 22050), s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.ctx.destination); s.start(0); this._silent = this.ctx.state === 'running';
    } catch (e) {}
  }
  get ready() { return !!this.ctx && this.ctx.state === 'running'; }
  _tone(f, t, d, o = {}) {
    const c = this.ctx, osc = c.createOscillator(), g = c.createGain(); osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(o.to, 1), t + d);
    const v = o.vol == null ? 0.2 : o.vol, a = o.a == null ? 0.004 : o.a;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    let out = osc; if (o.lp) { const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.setValueAtTime(o.lp, t); if (o.lpTo) f2.frequency.exponentialRampToValueAtTime(o.lpTo, t + d); osc.connect(f2); out = f2; }
    out.connect(g); g.connect(o.bus || this.sfxBus); if (o.verb) { const s = c.createGain(); s.gain.value = o.verb; g.connect(s); s.connect(this.verbIn); }
    osc.start(t); osc.stop(t + d + 0.05);
  }
  _noise(t, d, o = {}) {
    const c = this.ctx, src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true; const g = c.createGain(), f = c.createBiquadFilter();
    f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.f || 2000, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + d); f.Q.value = o.q || 1;
    const v = o.vol == null ? 0.15 : o.vol; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + (o.a || 0.003)); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    src.connect(f); f.connect(g); g.connect(o.bus || this.sfxBus); if (o.verb) { const s = c.createGain(); s.gain.value = o.verb; g.connect(s); s.connect(this.verbIn); }
    src.start(t, Math.random() * 0.5); src.stop(t + d + 0.05);
  }
  bell(m, t, vol = 0.14, d = 0.5) { const f = hz(m); this._tone(f, t, d, { type: 'triangle', vol, verb: 0.5 }); this._tone(f * 2.003, t, d * 0.6, { type: 'sine', vol: vol * 0.45, verb: 0.5 }); this._tone(f * 3.99, t, d * 0.25, { type: 'sine', vol: vol * 0.2 }); }
  play(name, a = 0) {
    this.log.push(name); if (this.log.length > 60) this.log.shift();
    if (!this.sfxOn || !this.ready) return; const c = this.ctx, t = c.currentTime + 0.005;
    switch (name) {
      case 'move': this._tone(560, t, 0.035, { type: 'triangle', vol: 0.2, to: 420 }); break;
      case 'rotate': this._tone(520, t, 0.08, { type: 'sine', vol: 0.26, to: 980 }); this._tone(1040, t + 0.015, 0.05, { type: 'triangle', vol: 0.08 }); break;
      case 'soft': this._tone(300, t, 0.025, { type: 'triangle', vol: 0.1 }); break;
      case 'lock': this._tone(170, t, 0.12, { type: 'sine', vol: 0.3, to: 70 }); this._noise(t, 0.04, { f: 1800, vol: 0.09 }); break;
      case 'hard': this._tone(240, t, 0.2, { type: 'sine', vol: 0.5, to: 42 }); this._noise(t, 0.1, { type: 'lowpass', f: 2400, to: 300, vol: 0.28 }); this._tone(900, t, 0.03, { type: 'square', vol: 0.05, to: 300 }); break;
      case 'hold': this._noise(t, 0.16, { f: 500, to: 3200, q: 2, vol: 0.3 }); this._tone(700, t, 0.1, { type: 'sine', vol: 0.2, to: 420 }); break;
      case 'clear': { // a = lines 1..4
        const sc = [69, 72, 76, 79, 81, 84, 88]; const n = Math.min(a, 4); this._noise(t, 0.25, { type: 'highpass', f: 3000, to: 9000, vol: 0.06 });
        for (let i = 0; i < n + 2; i++) this.bell(sc[i] + (n === 4 ? 0 : -2), t + i * 0.055, 0.15, 0.55);
        if (n === 4) { this._tone(110, t, 0.5, { type: 'sine', vol: 0.45, to: 38 }); this._noise(t, 0.4, { type: 'lowpass', f: 3000, to: 200, vol: 0.3 }); for (let i = 0; i < 3; i++) this.bell(sc[4 + i], t + 0.3 + i * 0.07, 0.12, 0.8); }
        break; }
      case 'spin': { for (let i = 0; i < 6; i++) this.bell(72 + [0, 4, 7, 12, 16, 19][i], t + i * 0.04, 0.1, 0.5); this._tone(300, t, 0.3, { type: 'sawtooth', vol: 0.06, to: 1500, lp: 2500 }); break; }
      case 'combo': { const m = 72 + Math.min(a, 12); this.bell(m, t, 0.1, 0.35); this.bell(m + 7, t + 0.06, 0.09, 0.35); break; }
      case 'b2b': this.bell(88, t, 0.09, 0.6); this.bell(91, t + 0.05, 0.08, 0.6); break;
      case 'perfect': for (let i = 0; i < 8; i++) this.bell(72 + [0, 4, 7, 12, 16, 19, 24, 28][i], t + i * 0.07, 0.13, 0.9); break;
      case 'levelup': { [60, 64, 67, 72, 76, 79].forEach((m, i) => { this._tone(hz(m), t + i * 0.07, 0.35, { type: 'square', vol: 0.06, lp: 3000, verb: 0.4 }); this._tone(hz(m + 12), t + i * 0.07, 0.3, { type: 'triangle', vol: 0.07, verb: 0.5 }); }); break; }
      case 'over': { [67, 64, 60, 55, 48].forEach((m, i) => this._tone(hz(m), t + i * 0.17, 0.5, { type: 'sawtooth', vol: 0.11, lp: 1400, lpTo: 200, verb: 0.3 })); this._tone(80, t + 0.7, 1.0, { type: 'sine', vol: 0.3, to: 30 }); break; }
      case 'win': { [60, 64, 67, 72, 67, 72, 76, 84].forEach((m, i) => this.bell(m, t + i * 0.11, 0.16, 0.9)); break; }
      case 'count': this._tone(a ? 988 : 660, t, a ? 0.35 : 0.14, { type: 'sine', vol: 0.4, verb: 0.3 }); if (a) this._tone(1976, t, 0.3, { type: 'triangle', vol: 0.05 }); break;
      case 'pause': this._tone(520, t, 0.08, { type: 'triangle', vol: 0.22 }); this._tone(390, t + 0.07, 0.1, { type: 'triangle', vol: 0.22 }); break;
      case 'resume': this._tone(390, t, 0.08, { type: 'triangle', vol: 0.22 }); this._tone(520, t + 0.07, 0.1, { type: 'triangle', vol: 0.22 }); break;
      case 'tap': this._tone(700, t, 0.05, { type: 'triangle', vol: 0.2, to: 900 }); break;
    }
  }
  // ---- music ----
  startMusic() { this.musicWanted = true; this._musicKick(); }
  stopMusic() { this.musicWanted = false; if (this.timer) { clearInterval(this.timer); this.timer = null; } if (this.ctx) { this.musicBus.gain.cancelScheduledValues(this.ctx.currentTime); this.musicBus.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08); } }
  setLevel(l) { this.level = l; }
  setMusicOn(v) { this.musicOn = v; if (!v) { if (this.timer) { clearInterval(this.timer); this.timer = null; } if (this.ctx) this.musicBus.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05); } else if (this.musicWanted) this._musicKick(); }
  setDuck(d) { this.duck = d; if (this.ctx && this.musicOn && this.musicWanted) this.musicBus.gain.setTargetAtTime(0.42 * d, this.ctx.currentTime, 0.08); }
  _musicKick() {
    if (!this.ctx || !this.musicOn || !this.musicWanted || this.timer) return;
    this.musicBus.gain.cancelScheduledValues(this.ctx.currentTime); this.musicBus.gain.setTargetAtTime(0.42 * this.duck, this.ctx.currentTime, 0.1);
    this.nextT = this.ctx.currentTime + 0.08; this.timer = setInterval(() => this._pump(), 30);
  }
  _pump() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    while (this.nextT < c.currentTime + 0.14) {
      const bpm = Math.min(126 + (this.level - 1) * 2.4, 156), sd = 60 / bpm / 4; this._music(this.step, this.nextT, sd); this.step = (this.step + 1) % 128; this.nextT += sd;
    }
  }
  _music(step, t, sd) {
    const bar = step >> 4, s = step & 15, ch = CHORDS[bar], mb = this.musicBus;
    // drums
    if (s % 4 === 0) { this._tone(150, t, 0.13, { type: 'sine', vol: 0.5, to: 45, bus: mb }); }
    if (s === 4 || s === 12) { this._noise(t, 0.13, { f: 1800, q: 0.7, vol: 0.18, bus: mb }); this._tone(220, t, 0.08, { type: 'triangle', vol: 0.1, to: 140, bus: mb }); }
    if (s % 2 === 0) this._noise(t, 0.035, { type: 'highpass', f: 7500, vol: s % 4 === 2 ? 0.1 : 0.05, bus: mb });
    if (s === 14) this._noise(t, 0.16, { type: 'highpass', f: 6500, vol: 0.06, bus: mb });
    // bass
    const bo = BASSPAT[s]; if (bo != null) this._tone(hz(ch[0] + bo), t, sd * 1.8, { type: 'sawtooth', vol: 0.15, lp: 650, lpTo: 220, bus: mb });
    // arpeggio
    if (s % 2 === 1 || s % 4 === 0) { const m = ch[1 + ((s >> 1) % 3)] + (s % 8 >= 4 ? 12 : 0); this._tone(hz(m), t, sd * 1.4, { type: 'triangle', vol: 0.055, bus: mb, verb: 0.2 }); }
    // pad on bar start
    if (s === 0) for (const m of ch.slice(1)) this._tone(hz(m), t, sd * 15, { type: 'sine', vol: 0.03, a: 0.08, bus: mb });
    // lead (two passes: second pass an octave-doubled sparkle)
    const lm = MELODY[bar][s]; if (lm != null) { this._tone(hz(lm), t, sd * 2.6, { type: 'square', vol: 0.05, lp: 2600, bus: mb, verb: 0.35 }); this._tone(hz(lm) * 1.004, t, sd * 2.6, { type: 'triangle', vol: 0.05, bus: mb }); }
  }
  suspend() { this._silent = false; if (this.ctx && this.ctx.state === 'running') this.ctx.suspend(); }
  resume() { if (this.ctx && this.ctx.state !== 'running') this.ctx.resume(); }
}
