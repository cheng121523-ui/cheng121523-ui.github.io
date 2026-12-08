'use strict';
/* original synthesized sound — WebAudio only, no samples */
var SND = {
  ctx: null, on: true, musicOn: true, master: null, sfxG: null, musG: null, noiseBuf: null, unlocked: false, mus: null, last: {},
  init: function () {
    if (this.ctx) return;
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    var c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = .7; this.master.connect(c.destination);
    var comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(this.master);
    this.sfxG = c.createGain(); this.sfxG.gain.value = 1.6; this.sfxG.connect(comp);
    this.musG = c.createGain(); this.musG.gain.value = .32; this.musG.connect(comp);
    var n = c.sampleRate, b = c.createBuffer(1, n, n), d = b.getChannelData(0); for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; this.noiseBuf = b;
    // reverb-ish delay for music
    var dl = c.createDelay(1); dl.delayTime.value = .33; var fb = c.createGain(); fb.gain.value = .35; var lp = c.createBiquadFilter(); lp.frequency.value = 1800;
    this.musIn = c.createGain(); this.musIn.connect(this.musG); this.musIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(this.musG);
  },
  unlock: function () {
    this.init(); var c = this.ctx; if (!c) return;
    if (c.state !== 'running') c.resume();
    if (!this.unlocked) { var b = c.createBuffer(1, 1, 22050), s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0); this.unlocked = true; }
  },
  setOn: function (v) { this.on = v; if (this.master) this.master.gain.value = v ? .7 : 0; },
  ok: function (name, gap) { if (!this.on || !this.ctx || this.ctx.state !== 'running') return false; var t = performance.now(); if (gap && this.last[name] && t - this.last[name] < gap) return false; this.last[name] = t; return true; },
  env: function (g, t, a, d, peak) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); },
  tone: function (type, f0, f1, dur, vol, at, dest) {
    var c = this.ctx, t = c.currentTime + (at || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    this.env(g, t, .005, dur, vol); o.connect(g); g.connect(dest || this.sfxG); o.start(t); o.stop(t + dur + .05);
  },
  noise: function (dur, vol, ftype, f0, f1, q, at) {
    var c = this.ctx, t = c.currentTime + (at || 0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; s.playbackRate.value = 1; f.type = ftype || 'bandpass'; f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur); f.Q.value = q || 1;
    this.env(g, t, .004, dur, vol * 3); s.connect(f); f.connect(g); g.connect(this.sfxG); s.start(t, Math.random() * .5); s.stop(t + dur + .05);
  },
  play: function (n) {
    if (!this.ok(n, n === 'hit' || n === 'swing' ? 40 : n === 'step' ? 0 : 25)) return;
    var r = Math.random;
    switch (n) {
      case 'swing': this.noise(.16, .5, 'bandpass', 900 + r() * 300, 2600, 1.4); break;
      case 'hit': this.noise(.09, .9, 'lowpass', 1400, 300, .7); this.tone('triangle', 160 + r() * 40, 60, .12, .6); break;
      case 'crit': this.noise(.14, 1, 'lowpass', 2400, 300, .7); this.tone('sawtooth', 220, 55, .2, .45); this.tone('square', 900, 300, .08, .12); break;
      case 'miss': this.noise(.08, .25, 'highpass', 3000, 5000, .7); break;
      case 'hurt': this.tone('triangle', 220, 120, .15, .45); this.noise(.08, .4, 'lowpass', 900, 300, 1); break;
      case 'mdie': this.tone('sawtooth', 180, 50, .45, .3); this.noise(.35, .35, 'lowpass', 600, 120, 1); break;
      case 'fire': this.noise(.45, .55, 'bandpass', 500, 1600, .8); this.tone('sawtooth', 90, 180, .3, .18); break;
      case 'boom': this.noise(.6, 1, 'lowpass', 1200, 80, .6); this.tone('sine', 90, 35, .5, .8); break;
      case 'thunder': this.noise(.08, .9, 'highpass', 2000, 6000, .5); this.noise(.7, .9, 'lowpass', 900, 70, .6, .05); this.tone('square', 1500, 200, .1, .15); break;
      case 'ice': for (var i = 0; i < 5; i++) this.tone('sine', 1800 + r() * 1800, 900, .3, .1, i * .04); this.noise(.5, .5, 'highpass', 3000, 1500, .8); break;
      case 'heal': [523, 659, 784, 1046].forEach(function (f, i) { SND.tone('sine', f, 0, .5, .18, i * .07); }); break;
      case 'buff': [392, 523, 659].forEach(function (f, i) { SND.tone('triangle', f, f * 1.01, .6, .16, i * .09); }); this.noise(.6, .15, 'highpass', 4000, 8000, .5); break;
      case 'fu': this.noise(.25, .4, 'bandpass', 1800, 700, 2); this.tone('triangle', 700, 1400, .2, .15); break;
      case 'poison': this.noise(.4, .35, 'bandpass', 400, 900, 3); this.tone('sine', 300, 200, .4, .12); break;
      case 'summon': this.tone('sawtooth', 70, 140, .8, .3); this.noise(.8, .35, 'lowpass', 300, 1800, 1); [392, 466, 587].forEach(function (f, i) { SND.tone('sine', f, 0, .6, .12, .3 + i * .1); }); break;
      case 'tele': this.tone('sine', 300, 1800, .4, .25); this.noise(.4, .2, 'bandpass', 800, 4000, 3); break;
      case 'shield': this.tone('sine', 200, 600, .5, .3); this.tone('triangle', 800, 1200, .6, .1, .1); break;
      case 'push': this.noise(.35, .8, 'lowpass', 2000, 200, .6); this.tone('sine', 120, 40, .3, .6); break;
      case 'arrow': this.noise(.12, .3, 'bandpass', 3000, 1500, 4); break;
      case 'gold': [2093, 2637, 3136].forEach(function (f, i) { SND.tone('sine', f * (0.97 + r() * .06), 0, .12, .16, i * .045); SND.tone('triangle', f * 1.5, 0, .05, .05, i * .045); }); break;
      case 'pick': this.tone('sine', 900, 1300, .08, .2); this.tone('sine', 1300, 0, .1, .12, .06); break;
      case 'click': this.tone('triangle', 1100, 900, .04, .12); break;
      case 'buy': this.tone('sine', 1500, 0, .08, .18); this.tone('sine', 2000, 0, .12, .16, .07); break;
      case 'equip': this.noise(.12, .4, 'bandpass', 2500, 1200, 3); this.tone('triangle', 600, 400, .1, .15); break;
      case 'potion': this.tone('sine', 400, 900, .18, .2); this.noise(.15, .15, 'bandpass', 1200, 2500, 4); break;
      case 'levelup':
        [523, 659, 784, 1046, 1318].forEach(function (f, i) { SND.tone('triangle', f, 0, .7, .2, i * .09); SND.tone('sine', f * 2, 0, .5, .06, i * .09); });
        this.noise(1.2, .2, 'highpass', 5000, 9000, .5, .1); this.tone('sine', 130, 0, 1.2, .3); break;
      case 'die': [392, 330, 262, 196].forEach(function (f, i) { SND.tone('triangle', f, f * .98, .6, .22, i * .25); }); break;
      case 'boss': this.tone('sawtooth', 55, 50, 1.6, .35); this.tone('sawtooth', 82, 78, 1.6, .2); this.noise(1.5, .3, 'lowpass', 200, 600, 1); break;
      case 'dash': this.noise(.3, .7, 'lowpass', 600, 2400, .8); this.tone('sine', 80, 40, .3, .5); break;
      case 'liehuo': this.noise(.5, .8, 'bandpass', 300, 2500, .7); this.tone('sawtooth', 120, 60, .45, .35); this.noise(.3, .9, 'lowpass', 1500, 200, .7, .12); break;
    }
  },
  /* procedural music: slow minor-pentatonic plucks over drones; town vs dungeon mood */
  startMusic: function (mood) {
    if (!this.ctx) return; if (this.mus && this.mus.mood === mood) return; this.stopMusic();
    var self = this, c = this.ctx, st = { mood: mood, next: c.currentTime + .2, step: 0, nodes: [] };
    var root = mood === 'town' ? 146.8 : mood === 'boss' ? 110 : 98, scale = mood === 'town' ? [0, 2, 4, 7, 9, 12, 14] : [0, 3, 5, 7, 10, 12, 15];
    // drone
    [1, 1.5, 2.003].forEach(function (m, i) { var o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); o.type = i === 1 ? 'triangle' : 'sawtooth'; o.frequency.value = root / 2 * m; f.type = 'lowpass'; f.frequency.value = mood === 'town' ? 500 : 340; g.gain.value = i === 0 ? .1 : .05; o.connect(f); f.connect(g); g.connect(self.musIn); o.start(); st.nodes.push(o); });
    var lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = .08; lg.gain.value = .03; lfo.connect(lg); lfo.start(); st.nodes.push(lfo);
    var pat = [0, 2, 3, 2, 4, 3, 1, 0, 0, 3, 4, 5, 4, 3, 2, 1];
    var R = rngS(mood === 'town' ? 7 : mood === 'boss' ? 99 : 13);
    var bars = []; for (var i = 0; i < 64; i++) bars.push(R() < (mood === 'boss' ? .7 : .55) ? scale[(pat[i % 16] + (i >> 4) * (R() < .5 ? 1 : 0)) % scale.length] : null);
    st.timer = setInterval(function () {
      if (!self.musicOn || !self.on) { st.next = c.currentTime + .2; return; }
      var spb = mood === 'boss' ? .22 : mood === 'town' ? .36 : .42;
      while (st.next < c.currentTime + .4) {
        var n = bars[st.step % 64], t = st.next;
        if (n !== null) {
          var f = root * Math.pow(2, n / 12) * (st.step % 32 > 23 ? 2 : 1), o = c.createOscillator(), g = c.createGain(), fl = c.createBiquadFilter();
          o.type = mood === 'town' ? 'triangle' : 'sawtooth'; o.frequency.value = f; fl.type = 'lowpass'; fl.frequency.setValueAtTime(mood === 'town' ? 2600 : 1600, t); fl.frequency.exponentialRampToValueAtTime(300, t + .8);
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(mood === 'town' ? .16 : .12, t + .01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
          o.connect(fl); fl.connect(g); g.connect(self.musIn); o.start(t); o.stop(t + 1.3);
        }
        if (st.step % 8 === 0 && mood !== 'town') { var k = c.createOscillator(), kg = c.createGain(); k.frequency.setValueAtTime(70, t); k.frequency.exponentialRampToValueAtTime(35, t + .3); kg.gain.setValueAtTime(.35, t); kg.gain.exponentialRampToValueAtTime(.0001, t + .4); k.connect(kg); kg.connect(self.musIn); k.start(t); k.stop(t + .45); }
        if (st.step % 4 === 2 && mood === 'boss') { var s = c.createBufferSource(), sf = c.createBiquadFilter(), sg = c.createGain(); s.buffer = self.noiseBuf; sf.type = 'highpass'; sf.frequency.value = 6000; sg.gain.setValueAtTime(.08, t); sg.gain.exponentialRampToValueAtTime(.0001, t + .08); s.connect(sf); sf.connect(sg); sg.connect(self.musIn); s.start(t, Math.random()); s.stop(t + .1); }
        st.next += spb; st.step++;
      }
    }, 100);
    this.mus = st;
  },
  stopMusic: function () { if (!this.mus) return; clearInterval(this.mus.timer); this.mus.nodes.forEach(function (n) { try { n.stop(); } catch (e) {} }); this.mus = null; }
};
