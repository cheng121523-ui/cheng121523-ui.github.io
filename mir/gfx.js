'use strict';
/* procedural graphics — every pixel drawn in code */
var THEMES = {
  town: { bg: '#15120e', fl: ['#6a6250', '#625a49', '#5a5242'], pat: 'cobble', wall: ['#6a5e50', '#40362c', '#2a231c'], tree: 'oak' },
  sand: { bg: '#1a140c', fl: ['#9c855a', '#927b51', '#88724a'], pat: 'sand', wall: ['#9a7548', '#62472a', '#3a2814'], tree: 'palm' },
  grass: { bg: '#0f160c', fl: ['#44602c', '#3e5828', '#4a6632'], pat: 'grass', tree: 'oak' },
  forest: { bg: '#0a120a', fl: ['#30482a', '#2c4226', '#35502e'], pat: 'grass', tree: 'pine' },
  valley: { bg: '#100c16', fl: ['#3c3048', '#352a40', '#42364e'], pat: 'grass', tree: 'dead' },
  bone: { bg: '#0a0806', fl: ['#4c4438', '#463f34', '#524a3e'], pat: 'dirt', wall: ['#3a342c', '#2a251f', '#14110e'] },
  crypt: { bg: '#060807', fl: ['#3c423e', '#383e3a', '#424844'], pat: 'dirt', wall: ['#262a27', '#1c1f1c', '#0e100e'] },
  insect: { bg: '#0a0704', fl: ['#4c3a28', '#463424', '#54402c'], pat: 'dirt', wall: ['#33241a', '#2a1c12', '#150d07'] },
  ochre: { bg: '#0c0704', fl: ['#7a4c2c', '#704628', '#82522e'], pat: 'tile', wall: ['#8e5e34', '#5c381c', '#341e0e'] },
  stone: { bg: '#07070a', fl: ['#5a5a62', '#52525a', '#62626a'], pat: 'tile', wall: ['#74747e', '#44444e', '#26262e'] },
  lava: { bg: '#0a0403', fl: ['#3e2a24', '#38251f', '#44302a'], pat: 'tile', wall: ['#4e3232', '#2c1616', '#170808'] },
  blood: { bg: '#0a0303', fl: ['#4c1c1c', '#441818', '#521f1f'], pat: 'dirt', wall: ['#2e0c0c', '#240808', '#120303'] }
};
var WH = 42; // wall height px
function mkCanvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function rngS(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function shade(hex, f) { var n = parseInt(hex.slice(1), 16), r = n >> 16, g = n >> 8 & 255, b = n & 255; if (f < 0) { r *= 1 + f; g *= 1 + f; b *= 1 + f; } else { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; } return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')'; }

var GFX = {
  cache: {},
  floorTiles: function (th) {
    var key = 'fl_' + th; if (this.cache[key]) return this.cache[key];
    var T = THEMES[th], out = [], R = rngS(th.length * 977 + th.charCodeAt(0));
    for (var b = 0; b < 3; b++) for (var v = 0; v < 4; v++) {
      var c = mkCanvas(TW, TH), x = c.getContext('2d');
      x.fillStyle = T.fl[(v + b) % 3]; x.fillRect(0, 0, TW, TH);
      var i;
      for (i = 0; i < 26; i++) { x.fillStyle = 'rgba(' + (R() < .5 ? '0,0,0,' : '255,255,255,') + (R() * .07).toFixed(3) + ')'; var s = 2 + R() * 9; x.fillRect(R() * TW - 2, R() * TH - 2, s, s * .6); }
      if (T.pat === 'grass') {
        for (i = 0; i < 16; i++) { var gx = R() * TW, gy = R() * TH; x.strokeStyle = 'rgba(' + (R() < .5 ? '120,170,70,' : '20,40,10,') + (.25 + R() * .3) + ')'; x.lineWidth = 1; x.beginPath(); x.moveTo(gx, gy); x.lineTo(gx + R() * 3 - 1.5, gy - 3 - R() * 3); x.stroke(); }
        if (R() < .25) { x.fillStyle = ['#e8d050', '#e06070', '#a0c0ff', '#ffffff'][R() * 4 | 0]; x.fillRect(R() * 40 + 4, R() * 24 + 4, 2, 2); }
      } else if (T.pat === 'dirt' || T.pat === 'sand') {
        for (i = 0; i < 7; i++) { x.fillStyle = 'rgba(0,0,0,' + (.15 + R() * .2) + ')'; var px = R() * TW, py = R() * TH, ps = 1 + R() * 2.5; x.beginPath(); x.ellipse(px, py, ps, ps * .6, 0, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(px - ps * .5, py - ps * .5, ps * .6, 1); }
        if (T.pat === 'sand') { x.strokeStyle = 'rgba(80,60,30,.25)'; x.beginPath(); x.moveTo(0, 10 + R() * 10); x.quadraticCurveTo(24, R() * 30, 48, 10 + R() * 10); x.stroke(); }
      } else if (T.pat === 'tile') {
        x.strokeStyle = 'rgba(0,0,0,.42)'; x.lineWidth = 1.2; x.strokeRect(.6, .6, TW - 1.2, TH - 1.2);
        x.strokeStyle = 'rgba(255,255,255,.08)'; x.beginPath(); x.moveTo(2, TH - 2); x.lineTo(2, 2); x.lineTo(TW - 2, 2); x.stroke();
        if (R() < .3) { x.strokeStyle = 'rgba(0,0,0,.3)'; x.beginPath(); var cx = R() * TW, cy = R() * TH; x.moveTo(cx, cy); x.lineTo(cx + 6 - R() * 12, cy + 5); x.lineTo(cx + 9 - R() * 18, cy + 9); x.stroke(); }
      } else if (T.pat === 'cobble') {
        for (var r = 0; r < 3; r++) for (var q = 0; q < 4; q++) {
          var ox = q * 12 + (r % 2) * 6 - 3, oy = r * 11; x.fillStyle = 'rgba(0,0,0,.28)'; x.beginPath(); x.ellipse(ox + 6, oy + 6, 5.6, 4.6, 0, 0, 7); x.fill();
          x.fillStyle = shade(T.fl[(q + r + v) % 3], (R() - .5) * .18); x.beginPath(); x.ellipse(ox + 6, oy + 5.2, 5, 4, 0, 0, 7); x.fill();
        }
      }
      if (b === 0) { x.fillStyle = 'rgba(0,0,0,.16)'; x.fillRect(0, 0, TW, TH); } if (b === 2) { x.fillStyle = 'rgba(255,240,200,.05)'; x.fillRect(0, 0, TW, TH); }
      out.push(c);
    }
    this.cache[key] = out; return out;
  },
  wallTiles: function (th) {
    var key = 'wl_' + th; if (this.cache[key]) return this.cache[key];
    var T = THEMES[th], W = T.wall || ['#555', '#333', '#222'], out = [], R = rngS(th.length * 31 + 5), temple = T.pat === 'tile' || th === 'town' || th === 'sand';
    for (var v = 0; v < 4; v++) {
      var c = mkCanvas(TW, TH + WH), x = c.getContext('2d'), i;
      // front face
      var g = x.createLinearGradient(0, TH, 0, TH + WH); g.addColorStop(0, W[1]); g.addColorStop(1, W[2]);
      x.fillStyle = g; x.fillRect(0, TH - 1, TW, WH + 1);
      if (temple) {
        x.strokeStyle = 'rgba(0,0,0,.45)'; x.lineWidth = 1;
        for (var row = 0; row < 4; row++) { var yy = TH + row * 10.5; x.beginPath(); x.moveTo(0, yy); x.lineTo(TW, yy); x.stroke(); for (var cc = 0; cc < 3; cc++) { var xx = cc * 16 + (row % 2) * 8; x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx, yy + 10.5); x.stroke(); } }
        x.fillStyle = 'rgba(255,255,255,.06)'; for (row = 0; row < 4; row++) x.fillRect(0, TH + row * 10.5 + 1, TW, 1);
      } else {
        for (i = 0; i < 14; i++) { x.fillStyle = 'rgba(' + (R() < .5 ? '0,0,0,' : '255,255,255,') + (R() * .12) + ')'; x.beginPath(); x.ellipse(R() * TW, TH + R() * WH, 3 + R() * 8, 2 + R() * 4, 0, 0, 7); x.fill(); }
        x.strokeStyle = 'rgba(0,0,0,.35)'; x.beginPath(); for (i = 0; i < 3; i++) { var sy = TH + 6 + R() * (WH - 10); x.moveTo(0, sy); x.bezierCurveTo(16, sy + R() * 6 - 3, 32, sy + R() * 6 - 3, TW, sy + R() * 4 - 2); } x.stroke();
      }
      // top face
      x.fillStyle = W[0]; x.fillRect(0, 0, TW, TH);
      if (!temple) { for (i = 0; i < 7; i++) { var bx = R() * TW, by = R() * TH, br = 5 + R() * 9; var rg = x.createRadialGradient(bx - br * .3, by - br * .4, 1, bx, by, br); rg.addColorStop(0, shade(W[0], .35)); rg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = rg; x.beginPath(); x.ellipse(bx, by, br, br * .7, 0, 0, 7); x.fill(); } }
      for (i = 0; i < 12; i++) { x.fillStyle = 'rgba(' + (R() < .5 ? '0,0,0,' : '255,255,255,') + (R() * .1) + ')'; x.fillRect(R() * TW, R() * TH, 3 + R() * 8, 2 + R() * 5); }
      if (temple) { x.strokeStyle = 'rgba(0,0,0,.35)'; x.strokeRect(.5, .5, TW - 1, TH - 1); }
      x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(0, TH - 2, TW, 2);
      out.push(c);
    }
    this.cache[key] = out; return out;
  },
  obj: function (type, th, v) {
    var key = 'o_' + type + '_' + th + '_' + v; if (this.cache[key]) return this.cache[key];
    var R = rngS(v * 131 + type.length * 7 + th.length), c, x, i;
    if (type === 'tree') {
      var kind = THEMES[th].tree || 'oak';
      c = mkCanvas(96, 128); x = c.getContext('2d');
      x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.ellipse(48, 118, 30, 9, 0, 0, 7); x.fill();
      x.fillStyle = kind === 'dead' ? '#3a2a30' : '#4a3020'; x.beginPath(); x.moveTo(43, 120); x.lineTo(46, 70); x.lineTo(51, 70); x.lineTo(54, 120); x.fill();
      if (kind === 'pine') {
        for (i = 0; i < 4; i++) { var yy = 100 - i * 20, ww = 36 - i * 7; x.fillStyle = shade('#1f4a28', -.25 + i * .08); x.beginPath(); x.moveTo(48 - ww, yy); x.lineTo(48, yy - 34); x.lineTo(48 + ww, yy); x.closePath(); x.fill(); x.fillStyle = 'rgba(160,220,140,.12)'; x.beginPath(); x.moveTo(48, yy - 34); x.lineTo(48 + ww, yy); x.lineTo(48 + ww * .4, yy); x.fill(); }
      } else if (kind === 'dead') {
        x.strokeStyle = '#3a2a30'; x.lineCap = 'round';
        for (i = 0; i < 7; i++) { x.lineWidth = 4 - i * .4; x.beginPath(); var a = -Math.PI / 2 + (R() - .5) * 2.2; x.moveTo(48, 70 - R() * 20); x.lineTo(48 + Math.cos(a) * 34, 60 + Math.sin(a) * 34); x.stroke(); }
        for (i = 0; i < 10; i++) { x.fillStyle = 'rgba(190,120,255,' + (.25 + R() * .3) + ')'; x.beginPath(); x.arc(20 + R() * 56, 20 + R() * 50, 2 + R() * 4, 0, 7); x.fill(); }
      } else if (kind === 'palm') {
        x.strokeStyle = '#6a4a28'; x.lineWidth = 6; x.beginPath(); x.moveTo(48, 118); x.quadraticCurveTo(40, 80, 50, 40); x.stroke();
        for (i = 0; i < 7; i++) { var a2 = i / 7 * Math.PI * 2; x.strokeStyle = shade('#4a7a2a', (R() - .5) * .3); x.lineWidth = 5; x.beginPath(); x.moveTo(50, 40); x.quadraticCurveTo(50 + Math.cos(a2) * 22, 30 + Math.sin(a2) * 8, 50 + Math.cos(a2) * 38, 48 + Math.sin(a2) * 14); x.stroke(); }
      } else {
        var base = th === 'forest' ? '#24502a' : '#2f6a2c';
        for (i = 0; i < 9; i++) { var bx = 48 + (R() - .5) * 46, by = 52 + (R() - .5) * 46, br = 16 + R() * 10; var gg = x.createRadialGradient(bx - 5, by - 7, 2, bx, by, br); gg.addColorStop(0, shade(base, .25)); gg.addColorStop(1, shade(base, -.35)); x.fillStyle = gg; x.beginPath(); x.arc(bx, by, br, 0, 7); x.fill(); }
        for (i = 0; i < 30; i++) { x.fillStyle = 'rgba(200,255,150,' + (R() * .12) + ')'; x.fillRect(20 + R() * 56, 25 + R() * 50, 3, 2); }
      }
      c.ox = 48; c.oy = 118;
    } else if (type === 'rock') {
      c = mkCanvas(56, 48); x = c.getContext('2d'); var rc = th === 'valley' ? '#5a4a6a' : th === 'blood' ? '#6a2a2a' : th === 'sand' ? '#8a6a44' : '#6a665e';
      x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.ellipse(28, 40, 22, 7, 0, 0, 7); x.fill();
      x.fillStyle = shade(rc, -.2); x.beginPath(); x.moveTo(8, 40); x.lineTo(12, 22); x.lineTo(24, 10 + R() * 6); x.lineTo(40, 14); x.lineTo(50, 30); x.lineTo(46, 41); x.closePath(); x.fill();
      x.fillStyle = shade(rc, .1); x.beginPath(); x.moveTo(12, 22); x.lineTo(24, 12); x.lineTo(40, 14); x.lineTo(30, 26); x.closePath(); x.fill();
      c.ox = 28; c.oy = 40;
    } else if (type === 'pillar') {
      var W = THEMES[th].wall || ['#777', '#555', '#333'];
      c = mkCanvas(40, 110); x = c.getContext('2d');
      x.fillStyle = 'rgba(0,0,0,.4)'; x.beginPath(); x.ellipse(20, 102, 17, 6, 0, 0, 7); x.fill();
      var pg = x.createLinearGradient(6, 0, 34, 0); pg.addColorStop(0, W[2]); pg.addColorStop(.35, W[0]); pg.addColorStop(1, W[2]);
      x.fillStyle = pg; x.fillRect(8, 14, 24, 86); x.fillStyle = W[1]; x.fillRect(4, 94, 32, 8); x.fillRect(4, 8, 32, 8);
      x.fillStyle = 'rgba(0,0,0,.25)'; for (i = 0; i < 3; i++) x.fillRect(12 + i * 7, 18, 2, 76);
      c.ox = 20; c.oy = 100;
    } else if (type === 'statue') {
      c = mkCanvas(56, 100); x = c.getContext('2d'); var sc = th === 'ochre' ? '#9a6a3a' : '#7a7a80';
      x.fillStyle = 'rgba(0,0,0,.4)'; x.beginPath(); x.ellipse(28, 92, 22, 7, 0, 0, 7); x.fill();
      x.fillStyle = shade(sc, -.3); x.fillRect(10, 76, 36, 16);
      x.fillStyle = sc; x.beginPath(); x.moveTo(16, 76); x.lineTo(14, 40); x.lineTo(28, 30); x.lineTo(42, 40); x.lineTo(40, 76); x.fill();
      x.beginPath(); x.arc(28, 24, 9, 0, 7); x.fill(); x.fillStyle = shade(sc, -.4); x.fillRect(22, 22, 4, 2); x.fillRect(30, 22, 4, 2);
      x.fillStyle = shade(sc, .2); x.fillRect(40, 30, 4, 46);
      c.ox = 28; c.oy = 90;
    } else if (type === 'brazier') {
      c = mkCanvas(30, 50); x = c.getContext('2d');
      x.fillStyle = 'rgba(0,0,0,.4)'; x.beginPath(); x.ellipse(15, 46, 10, 4, 0, 0, 7); x.fill();
      x.fillStyle = '#3a3a40'; x.fillRect(13, 24, 4, 22); x.fillStyle = '#5a5050'; x.beginPath(); x.moveTo(5, 18); x.lineTo(25, 18); x.lineTo(20, 27); x.lineTo(10, 27); x.fill();
      c.ox = 15; c.oy = 45; c.fire = [15, 16];
    } else if (type === 'bones') {
      c = mkCanvas(40, 24); x = c.getContext('2d'); x.strokeStyle = th === 'blood' ? '#c8a090' : '#d8d0b8'; x.lineWidth = 2.2; x.lineCap = 'round';
      for (i = 0; i < 3; i++) { x.beginPath(); var bx2 = 8 + R() * 24, by2 = 6 + R() * 12, a3 = R() * 3; x.moveTo(bx2, by2); x.lineTo(bx2 + Math.cos(a3) * 10, by2 + Math.sin(a3) * 5); x.stroke(); }
      if (R() < .5) { x.fillStyle = x.strokeStyle; x.beginPath(); x.arc(20 + R() * 8, 12, 4, 0, 7); x.fill(); x.fillStyle = '#222'; x.fillRect(18 + 2, 11, 2, 2); }
      c.ox = 20; c.oy = 14;
    } else if (type === 'crystal') {
      c = mkCanvas(40, 56); x = c.getContext('2d'); var cc2 = th === 'blood' ? '#ff4060' : th === 'insect' ? '#ffc040' : '#60c0ff';
      for (i = 0; i < 4; i++) { var cx = 12 + R() * 16, ch = 16 + R() * 26; x.fillStyle = shade(cc2, -.3 + R() * .5); x.globalAlpha = .85; x.beginPath(); x.moveTo(cx - 4, 50); x.lineTo(cx, 50 - ch); x.lineTo(cx + 5, 50); x.fill(); }
      x.globalAlpha = 1; c.ox = 20; c.oy = 50; c.glow = cc2;
    } else if (type === 'grass') {
      c = mkCanvas(30, 20); x = c.getContext('2d');
      for (i = 0; i < 9; i++) { x.strokeStyle = th === 'valley' ? 'rgba(150,110,190,.7)' : 'rgba(' + (60 + R() * 60 | 0) + ',' + (110 + R() * 70 | 0) + ',40,.8)'; x.lineWidth = 1.2; x.beginPath(); var gx = 5 + R() * 20; x.moveTo(gx, 18); x.quadraticCurveTo(gx + R() * 6 - 3, 10, gx + R() * 8 - 4, 3 + R() * 6); x.stroke(); }
      c.ox = 15; c.oy = 16;
    } else if (type === 'well') {
      c = mkCanvas(70, 70); x = c.getContext('2d');
      x.fillStyle = 'rgba(0,0,0,.4)'; x.beginPath(); x.ellipse(35, 58, 30, 10, 0, 0, 7); x.fill();
      x.fillStyle = '#6a6458'; x.beginPath(); x.ellipse(35, 50, 26, 10, 0, 0, 7); x.fill(); x.fillRect(9, 38, 52, 12); x.fillStyle = '#7a7466'; x.beginPath(); x.ellipse(35, 38, 26, 10, 0, 0, 7); x.fill();
      x.fillStyle = '#1a3040'; x.beginPath(); x.ellipse(35, 38, 19, 7, 0, 0, 7); x.fill();
      x.fillStyle = '#5a3a20'; x.fillRect(12, 6, 4, 34); x.fillRect(54, 6, 4, 34); x.fillStyle = '#7a2a1a'; x.beginPath(); x.moveTo(4, 10); x.lineTo(35, -2); x.lineTo(66, 10); x.lineTo(60, 14); x.lineTo(10, 14); x.fill();
      c.ox = 35; c.oy = 52;
    } else if (type === 'stall') {
      c = mkCanvas(80, 80); x = c.getContext('2d');
      x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(8, 62, 64, 10);
      x.fillStyle = '#5a3a20'; x.fillRect(10, 20, 4, 48); x.fillRect(66, 20, 4, 48); x.fillStyle = '#7a5030'; x.fillRect(8, 48, 64, 16);
      var cl = ['#a02a2a', '#2a5aa0', '#a08020', '#2a8a4a'][v % 4];
      for (i = 0; i < 6; i++) { x.fillStyle = i % 2 ? '#e8e0d0' : cl; x.beginPath(); x.moveTo(4 + i * 12, 22); x.lineTo(8 + i * 12, 6); x.lineTo(20 + i * 12, 6); x.lineTo(16 + i * 12, 22); x.fill(); }
      for (i = 0; i < 5; i++) { x.fillStyle = ['#d04030', '#e0c040', '#60b040', '#c08040'][(i + v) % 4]; x.beginPath(); x.arc(16 + i * 12, 46, 4, 0, 7); x.fill(); }
      c.ox = 40; c.oy = 66;
    } else if (type === 'lamp') {
      c = mkCanvas(24, 80); x = c.getContext('2d'); x.fillStyle = '#2a2a2a'; x.fillRect(11, 14, 3, 64); x.fillStyle = '#c03020'; x.beginPath(); x.ellipse(12, 12, 7, 9, 0, 0, 7); x.fill(); x.fillStyle = '#ffd080'; x.fillRect(10, 8, 4, 8);
      c.ox = 12; c.oy = 76; c.glow = '#ffb050';
    } else if (type === 'lavapool') {
      c = mkCanvas(64, 34); x = c.getContext('2d'); var lg = x.createRadialGradient(32, 17, 2, 32, 17, 30); lg.addColorStop(0, '#ffe060'); lg.addColorStop(.5, '#ff5010'); lg.addColorStop(1, 'rgba(80,10,0,0)');
      x.fillStyle = lg; x.beginPath(); x.ellipse(32, 17, 30, 15, 0, 0, 7); x.fill(); c.ox = 32; c.oy = 17; c.glow = '#ff6020';
    }
    this.cache[key] = c; return c;
  },
  house: function (w, h, th, v, sign) {
    var key = 'h_' + w + '_' + h + '_' + th + '_' + v; if (this.cache[key]) return this.cache[key];
    var pw = w * TW, ph = h * TH, rh = 70, c = mkCanvas(pw + 20, ph + rh + 40), x = c.getContext('2d'), R = rngS(v * 17 + 3), i;
    var wallc = th === 'sand' ? ['#b08a58', '#8a6a40'] : ['#8a7a64', '#6a5a46'], roofc = th === 'sand' ? ['#8a4a28', '#5a2a14'] : [['#3a4a6a', '#24304a'], ['#6a2a24', '#401812'], ['#3a5a3a', '#203820']][v % 3];
    var bx = 10, by = rh + 40; // body top-left (front wall)
    x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(bx + 6, by + ph - 6, pw, 12);
    // front wall
    x.fillStyle = wallc[0]; x.fillRect(bx, by + ph - 52, pw, 52);
    x.fillStyle = 'rgba(0,0,0,.18)'; for (i = 0; i < pw; i += 16) x.fillRect(bx + i, by + ph - 52, 1, 52);
    x.fillStyle = '#4a3020'; x.fillRect(bx, by + ph - 54, pw, 4); x.fillRect(bx, by + ph - 4, pw, 4);
    // door + windows
    var dx = bx + pw / 2 - 12; x.fillStyle = '#3a2214'; x.fillRect(dx, by + ph - 40, 24, 38); x.fillStyle = '#5a3a20'; x.fillRect(dx + 2, by + ph - 38, 9, 36); x.fillRect(dx + 13, by + ph - 38, 9, 36);
    x.fillStyle = '#ffd88a'; x.globalAlpha = .75; x.fillRect(bx + 12, by + ph - 40, 16, 14); x.fillRect(bx + pw - 28, by + ph - 40, 16, 14); x.globalAlpha = 1;
    x.strokeStyle = '#3a2214'; x.lineWidth = 2; x.strokeRect(bx + 12, by + ph - 40, 16, 14); x.strokeRect(bx + pw - 28, by + ph - 40, 16, 14);
    // roof (covers the back rows)
    var top = 6, eave = by + ph - 50;
    var rg = x.createLinearGradient(0, top, 0, eave); rg.addColorStop(0, roofc[0]); rg.addColorStop(1, roofc[1]);
    x.fillStyle = rg; x.beginPath(); x.moveTo(bx - 8, eave); x.lineTo(bx + 14, top + 18); x.lineTo(bx + pw - 14, top + 18); x.lineTo(bx + pw + 8, eave); x.closePath(); x.fill();
    x.strokeStyle = 'rgba(0,0,0,.3)'; x.lineWidth = 1; for (i = 0; i < 9; i++) { var yy = top + 18 + (eave - top - 18) * i / 9; x.beginPath(); x.moveTo(bx - 8 + 22 * (1 - i / 9), yy); x.lineTo(bx + pw + 8 - 22 * (1 - i / 9), yy); x.stroke(); }
    x.fillStyle = shade(roofc[1], -.3); x.fillRect(bx + 10, top + 12, pw - 20, 8);
    x.fillStyle = roofc[1]; x.beginPath(); x.moveTo(bx - 14, eave + 4); x.quadraticCurveTo(bx - 10, eave - 4, bx - 2, eave - 2); x.lineTo(bx + pw + 2, eave - 2); x.quadraticCurveTo(bx + pw + 10, eave - 4, bx + pw + 14, eave + 4); x.lineTo(bx + pw + 8, eave + 2); x.lineTo(bx - 8, eave + 2); x.fill();
    c.ox = bx; c.oy = by + ph; // bottom-left of footprint
    this.cache[key] = c; return c;
  },
  /* ---------- humanoid ---------- */
  hum: function (x, o) {
    var s = o.s || 1, dir = o.dir, face = (dir >= 3 && dir <= 5) ? 0 : (dir === 2 || dir === 6) ? 2 : 1; // 0 front,1 back,2 side
    var flip = dir >= 5; var t = o.t || 0, mo = o.mo || {};
    x.save(); x.scale(flip ? -s : s, s);
    var ph = o.walk || 0, sw = o.moving ? Math.sin(ph * Math.PI * 2) : 0, bob = o.moving ? Math.abs(Math.sin(ph * Math.PI * 2)) * 1.5 : Math.sin(t * 2.2) * .4;
    var look = o.look || ['#7a6a50', '#5a4a36'], skin = o.skin || '#e8c09a';
    if (mo.skel) skin = o.p[0]; if (mo.zombie) skin = o.p[0]; if (mo.orc) skin = o.p[0]; if (mo.statue) skin = o.p[0]; if (mo.yeti) skin = o.p[0]; if (mo.bull || mo.demon || mo.tribal) skin = o.p[0];
    var arm = o.p ? o.p[1] : look[0];
    // attack/cast arm angle (radians; 0 = hanging down, + = toward facing)
    var aA = .25 + sw * .5, aB = .25 - sw * .5;
    if (o.atk >= 0) { var k = o.atk; aA = k < .35 ? -2.4 * (k / .35) : k < .6 ? -2.4 + 3.4 * ((k - .35) / .25) : 1.0 - .75 * ((k - .6) / .4); }
    if (o.cast >= 0) { var kc = Math.sin(Math.min(1, o.cast) * Math.PI); aA = .25 - 1.9 * kc; aB = .25 - 1.6 * kc; }
    var lift = o.dead ? 0 : -bob;
    // shadow
    x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.ellipse(0, 0, 13, 4.5, 0, 0, 7); x.fill();
    x.translate(0, lift);
    if (mo.wings) this.wings(x, o.p[1], t, 1);
    if (o.cape && face !== 1) this.cape(x, o.cape, face, sw, 0);
    var wp = o.weapon;
    var handR = function (behind) { GFX.armW(x, face === 2 ? 3 : 9, -29, aA, arm, skin, wp, o, behind); };
    if (face === 1) handR(true);
    if (face === 2) GFX.armW(x, -3, -29, aB, shade(arm, -.25), skin, null, o);
    // legs
    var lc = mo.skel ? skin : shade(look[1], -.2);
    if (!o.robe) {
      x.fillStyle = lc;
      if (face === 2) { x.save(); x.translate(0, -15); x.rotate(sw * .5); x.fillRect(-3, 0, 6, 15); x.restore(); x.save(); x.translate(0, -15); x.rotate(-sw * .5); x.fillStyle = shade(lc, -.2); x.fillRect(-3, 0, 6, 15); x.restore(); }
      else { x.fillRect(-6, -15 + Math.max(0, sw) * 2, 5, 15 - Math.max(0, sw) * 2); x.fillRect(1, -15 + Math.max(0, -sw) * 2, 5, 15 - Math.max(0, -sw) * 2); }
      x.fillStyle = '#2a1e14'; if (face !== 2) { x.fillRect(-7, -3, 6, 3); x.fillRect(1, -3, 6, 3); } else x.fillRect(-3 + sw * 4, -3, 9, 3);
    }
    // torso
    var g = x.createLinearGradient(-10, 0, 10, 0); g.addColorStop(0, shade(look[0], -.25)); g.addColorStop(.5, look[0]); g.addColorStop(1, shade(look[0], -.4));
    x.fillStyle = g;
    var fem = o.gender === 1, wst = fem ? 6 : 7.5;
    x.beginPath();
    if (o.robe) { x.moveTo(-9, -31); x.lineTo(9, -31); x.lineTo(11 + sw, -1); x.lineTo(-11 + sw, -1); }
    else { x.moveTo(-9, -31); x.lineTo(9, -31); x.lineTo(wst, -16); x.lineTo(wst + 1, -12); x.lineTo(-wst - 1, -12); x.lineTo(-wst, -16); }
    x.closePath(); x.fill();
    if (mo.skel) { x.strokeStyle = shade(skin, -.45); x.lineWidth = 1.2; for (var r = 0; r < 4; r++) { x.beginPath(); x.moveTo(-7, -28 + r * 4); x.lineTo(7, -28 + r * 4); x.stroke(); } }
    else {
      x.fillStyle = look[1]; x.fillRect(-wst - 1, -16, wst * 2 + 2, 3);
      if (face === 0) { x.fillRect(-1, -31, 2, 15); if (!o.robe) { x.beginPath(); x.moveTo(-9, -31); x.lineTo(-12, -27); x.lineTo(-6, -27); x.fill(); x.beginPath(); x.moveTo(9, -31); x.lineTo(12, -27); x.lineTo(6, -27); x.fill(); } }
      if (o.robe) { x.fillStyle = look[1]; x.fillRect(-11 + sw, -4, 22, 3); }
    }
    if (mo.straw) { x.strokeStyle = '#e0c070'; x.lineWidth = 1; for (var q = 0; q < 8; q++) { x.beginPath(); x.moveTo(-8 + q * 2, -14); x.lineTo(-10 + q * 2.6, -2); x.stroke(); } }
    // head
    var hx = face === 2 ? 2 : (dir === 3 || dir === 5 ? 1.5 : 0), hy = -38;
    if (mo.twohead) { this.head(x, hx - 6, hy + 1, skin, o, face, mo, 1); this.head(x, hx + 6, hy, skin, o, face, mo, 0); }
    else this.head(x, hx, hy, skin, o, face, mo, 0);
    if (face !== 1) { if (face === 0) GFX.armW(x, -11, -29, aB, shade(arm, -.15), skin, null, o); handR(false); }
    if (o.cape && face === 1) this.cape(x, o.cape, face, sw, 1);
    if (face === 1) GFX.armW(x, -11, -29, aB, shade(arm, -.15), skin, null, o);
    x.restore();
  },
  head: function (x, hx, hy, skin, o, face, mo, second) {
    var hair = o.hair || '#2a1a10';
    if (mo.bull) { x.fillStyle = '#e8dcc0'; x.beginPath(); x.moveTo(hx - 6, hy - 4); x.quadraticCurveTo(hx - 16, hy - 8, hx - 14, hy - 16); x.quadraticCurveTo(hx - 11, hy - 8, hx - 4, hy - 7); x.fill(); x.beginPath(); x.moveTo(hx + 6, hy - 4); x.quadraticCurveTo(hx + 16, hy - 8, hx + 14, hy - 16); x.quadraticCurveTo(hx + 11, hy - 8, hx + 4, hy - 7); x.fill(); }
    if (mo.demon) { x.fillStyle = '#1a1010'; x.beginPath(); x.moveTo(hx - 5, hy - 5); x.lineTo(hx - 9, hy - 16); x.lineTo(hx - 2, hy - 7); x.fill(); x.beginPath(); x.moveTo(hx + 5, hy - 5); x.lineTo(hx + 9, hy - 16); x.lineTo(hx + 2, hy - 7); x.fill(); }
    var hr = mo.yeti || mo.bull ? 8 : 6.8;
    x.fillStyle = skin; x.beginPath(); x.arc(hx, hy, hr, 0, 7); x.fill();
    if (mo.bull) { x.fillStyle = shade(skin, .15); x.beginPath(); x.ellipse(hx + (face === 2 ? 4 : 0), hy + 4, 5, 3.5, 0, 0, 7); x.fill(); }
    if (face !== 1) {
      var eye = (mo.skel || mo.zombie || mo.statue || mo.demon || mo.orc || mo.bull || mo.yeti || mo.tribal) ? o.p[2] : '#1a1a1a';
      x.fillStyle = mo.skel ? '#1a1410' : eye;
      if (face === 2) { x.fillRect(hx + 2.5, hy - 2, 2.5, 2.2); }
      else { x.fillRect(hx - 3.5, hy - 2, 2.4, 2.2); x.fillRect(hx + 1.2, hy - 2, 2.4, 2.2); }
      if (mo.skel) { x.fillStyle = o.p[2]; x.fillRect(hx - 3, hy - 1.5, 1.3, 1.3); x.fillRect(hx + 1.7, hy - 1.5, 1.3, 1.3); x.fillStyle = '#1a1410'; x.fillRect(hx - 3, hy + 3, 6, 1.2); }
      if (mo.orc) { x.fillStyle = '#fff'; x.fillRect(hx - 3, hy + 3, 1.5, 2.5); x.fillRect(hx + 1.5, hy + 3, 1.5, 2.5); }
    }
    if (mo.yeti) { x.fillStyle = shade(skin, -.1); x.beginPath(); x.arc(hx, hy - 3, hr, Math.PI, 0); x.fill(); }
    if (!mo.skel && !mo.zombie && !mo.statue && !mo.orc && !mo.bull && !mo.yeti && !mo.demon && !mo.tribal && !o.helm) {
      x.fillStyle = hair; x.beginPath(); x.arc(hx, hy - 1.5, hr + .6, Math.PI * 1.02, Math.PI * 1.98); x.fill();
      if (face === 1) { x.beginPath(); x.arc(hx, hy, hr + .3, 0, 7); x.fill(); }
      if (o.gender === 1) { x.fillRect(hx - hr - .5, hy - 2, 3, face === 1 ? 14 : 11); x.fillRect(hx + hr - 2.5, hy - 2, 3, face === 1 ? 14 : 11); if (face === 1) x.fillRect(hx - hr, hy, hr * 2, 12); }
      else if (face === 2) { x.fillRect(hx - hr, hy - 3, 4, 7); }
    }
    if (mo.tribal) { x.fillStyle = o.p[2]; x.fillRect(hx - 6, hy - 9, 12, 3); for (var i = 0; i < 3; i++) { x.beginPath(); x.moveTo(hx - 5 + i * 5, hy - 8); x.lineTo(hx - 3 + i * 5, hy - 17); x.lineTo(hx - 1 + i * 5, hy - 8); x.fill(); } }
    var helm = o.helm || mo.helm;
    if (helm) { x.fillStyle = helm; x.beginPath(); x.arc(hx, hy - 1, hr + 1.2, Math.PI * .95, Math.PI * 2.05); x.fill(); x.fillStyle = shade(helm, .3); x.fillRect(hx - hr - 1, hy - 1.5, (hr + 1) * 2, 2); if (face !== 1) { x.fillStyle = shade(helm, -.3); x.fillRect(hx - .8, hy - 1, 1.6, 4); } }
    if (mo.crown && !second) { x.fillStyle = '#ffd040'; x.beginPath(); x.moveTo(hx - 6, hy - 6); x.lineTo(hx - 6, hy - 12); x.lineTo(hx - 3, hy - 9); x.lineTo(hx, hy - 14); x.lineTo(hx + 3, hy - 9); x.lineTo(hx + 6, hy - 12); x.lineTo(hx + 6, hy - 6); x.fill(); }
  },
  cape: function (x, col, face, sw, front) {
    x.fillStyle = front ? col : shade(col, -.35);
    x.beginPath(); x.moveTo(-9, -31); x.lineTo(9, -31); x.lineTo(13 - sw * 2, -2); x.quadraticCurveTo(0, 2, -13 - sw * 2, -2); x.closePath(); x.fill();
    if (front) { x.fillStyle = 'rgba(0,0,0,.2)'; x.fillRect(-1, -30, 2, 28); }
  },
  wings: function (x, col, t, s) {
    var f = Math.sin(t * 4) * .2; x.fillStyle = col; x.globalAlpha *= .9;
    for (var d = -1; d <= 1; d += 2) { x.beginPath(); x.moveTo(0, -28); x.quadraticCurveTo(d * 30, -60 - f * 20, d * 40, -40); x.lineTo(d * 30, -34); x.lineTo(d * 34, -22); x.lineTo(d * 20, -24); x.closePath(); x.fill(); }
    x.globalAlpha /= .9;
  },
  armW: function (x, sx, sy, ang, col, skin, wp, o, behind) {
    x.save(); x.translate(sx, sy); x.rotate(-ang * (o.dir >= 5 ? 1 : 1));
    x.fillStyle = col; x.fillRect(-2.6, 0, 5.2, 10); x.fillStyle = (o.mo && o.mo.skel) ? skin : shade(col, -.1); x.fillRect(-2.3, 9, 4.6, 6);
    x.fillStyle = skin; x.beginPath(); x.arc(0, 16, 2.6, 0, 7); x.fill();
    if (o.mo && o.mo.claws) { x.strokeStyle = '#eee'; x.lineWidth = 1; for (var i = -1; i <= 1; i++) { x.beginPath(); x.moveTo(i * 1.5, 17); x.lineTo(i * 2.5, 22); x.stroke(); } }
    if (wp) { x.translate(0, 16); GFX.weapon(x, wp, o); }
    x.restore();
  },
  weapon: function (x, w, o) {
    var c = w.c || '#ccc', t = o.t || 0;
    x.save();
    if (w.glow) { x.shadowColor = w.glow; x.shadowBlur = 8 + Math.sin(t * 5) * 3; }
    if (w.wt === 'bow') { x.strokeStyle = '#6a4a28'; x.lineWidth = 2; x.beginPath(); x.arc(4, 0, 12, -1.3, 1.3); x.stroke(); x.strokeStyle = '#ddd'; x.lineWidth = .6; x.beginPath(); x.moveTo(7, -11.5); x.lineTo(7, 11.5); x.stroke(); x.restore(); return; }
    if (w.wt === 'staff' || w.wt === 'spear' || w.wt === 'fork') {
      x.fillStyle = w.wt === 'staff' ? (c) : '#6a4a28'; x.fillRect(-1.3, -14, 2.6, 36);
      if (w.wt === 'staff') { x.fillStyle = w.orb || '#8af'; x.beginPath(); x.arc(0, 24, 4, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.7)'; x.fillRect(-1.5, 22, 1.5, 1.5); }
      else if (w.wt === 'spear') { x.fillStyle = '#ccd'; x.beginPath(); x.moveTo(-3, 22); x.lineTo(0, 32); x.lineTo(3, 22); x.fill(); }
      else { x.strokeStyle = '#aaa'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(-4, 28); x.lineTo(-4, 22); x.lineTo(4, 22); x.lineTo(4, 28); x.moveTo(0, 22); x.lineTo(0, 29); x.stroke(); }
      x.restore(); return;
    }
    // hilt
    x.fillStyle = '#3a2a1a'; x.fillRect(-1.5, -4, 3, 6);
    if (w.wt === 'axe' || w.wt === 'mace') {
      x.fillStyle = '#5a3a20'; x.fillRect(-1.4, -2, 2.8, 26);
      x.fillStyle = c;
      if (w.wt === 'axe') { x.beginPath(); x.moveTo(1, 15); x.quadraticCurveTo(13, 16, 12, 28); x.quadraticCurveTo(8, 22, 1, 25); x.fill(); x.beginPath(); x.moveTo(-1, 17); x.lineTo(-6, 20); x.lineTo(-1, 23); x.fill(); }
      else { x.beginPath(); x.arc(0, 25, 5.5, 0, 7); x.fill(); x.fillStyle = shade(c, -.3); for (var i = 0; i < 6; i++) { var a = i / 6 * 7; x.beginPath(); x.moveTo(Math.cos(a) * 5 , 25 + Math.sin(a) * 5); x.lineTo(Math.cos(a) * 8.5, 25 + Math.sin(a) * 8.5); x.lineTo(Math.cos(a + .4) * 5, 25 + Math.sin(a + .4) * 5); x.fill(); } }
    } else {
      var L = w.wt === 'dagger' ? 13 : w.wt === 'bigsword' ? 34 : 26, Wd = w.wt === 'bigsword' ? 5 : w.wt === 'blade' ? 4 : 2.6;
      x.fillStyle = '#c0a040'; x.fillRect(-5, 2, 10, 2.4);
      var g = x.createLinearGradient(-Wd, 0, Wd, 0); g.addColorStop(0, shade(c, -.3)); g.addColorStop(.5, shade(c, .5)); g.addColorStop(1, shade(c, -.2));
      x.fillStyle = g; x.beginPath(); x.moveTo(-Wd / 2, 4);
      if (w.wt === 'blade') { x.lineTo(-Wd / 2, 4 + L * .8); x.quadraticCurveTo(0, 4 + L + 2, Wd, 4 + L * .7); x.lineTo(Wd / 2 + 1, 4); }
      else { x.lineTo(-Wd / 2, 4 + L - 4); x.lineTo(0, 4 + L); x.lineTo(Wd / 2, 4 + L - 4); x.lineTo(Wd / 2, 4); }
      x.closePath(); x.fill();
    }
    x.restore();
  },
  /* ---------- non-humanoid monsters ---------- */
  quad: function (x, o) {
    var p = o.p, mo = o.mo || {}, s = (mo.s || 1) * (o.s || 1), dir = o.dir, flip = dir >= 5, t = o.t || 0;
    var face = (dir >= 3 && dir <= 5) ? 0 : (dir === 2 || dir === 6) ? 2 : 1;
    x.save(); x.scale(flip ? -s : s, s);
    var sw = o.moving ? Math.sin((o.walk || 0) * Math.PI * 2) : 0, lunge = o.atk >= 0 ? Math.sin(o.atk * Math.PI) * 6 : 0;
    x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.ellipse(0, 0, 18, 5.5, 0, 0, 7); x.fill();
    var bodyL = mo.cat ? 12 : 15, H = mo.crawler ? 8 : mo.boar ? 14 : 16, hx, hy;
    if (face === 2) { hx = bodyL + 2 + lunge; hy = -H - 6 + (mo.crawler ? 4 : 0); } else { hx = 0; hy = face === 0 ? -H - 4 + lunge * .3 : -H - 12; }
    // legs
    x.fillStyle = shade(p[0], -.35);
    var legs = face === 2 ? [[-bodyL + 3, sw], [-bodyL + 7, -sw], [bodyL - 5, -sw], [bodyL - 1, sw]] : [[-9, sw], [-4, -sw], [4, sw], [9, -sw]];
    legs.forEach(function (l) { x.save(); x.translate(l[0], -H + 4); x.rotate(l[1] * .5); x.fillRect(-2, 0, 4, H - 4); x.restore(); });
    // body
    var g = x.createLinearGradient(0, -H - 10, 0, -H + 8); g.addColorStop(0, shade(p[0], .15)); g.addColorStop(1, shade(p[0], -.3));
    x.fillStyle = g; x.beginPath();
    if (face === 2) x.ellipse(lunge * .3, -H, bodyL + 3, mo.boar ? 10 : 7.5, 0, 0, 7); else x.ellipse(0, -H, 11, mo.boar ? 11 : 9, 0, 0, 7);
    x.fill();
    if (mo.beast) { x.fillStyle = p[1]; x.beginPath(); x.ellipse(lunge * .3, -H - 6, bodyL, 3, 0, 0, 7); x.fill(); }
    if (mo.boar) { x.fillStyle = '#505058'; x.fillRect(-10 + lunge * .3, -H - 9, 20, 5); }
    // tail
    if (face !== 0) { x.strokeStyle = p[0]; x.lineWidth = mo.wolf || mo.beast ? 4 : 2; x.beginPath(); var tx = face === 2 ? -bodyL - 2 : 0, ty = face === 2 ? -H - 2 : -H - 6; x.moveTo(tx, ty); x.quadraticCurveTo(tx - 8, ty - 6 + Math.sin(t * 6) * 3, tx - 10, ty - 12); x.stroke(); }
    // head
    if (face !== 1 || true) {
      x.fillStyle = p[0]; x.beginPath(); x.ellipse(hx, hy, mo.boar ? 8 : 7, mo.boar ? 7 : 6, 0, 0, 7); x.fill();
      if (face === 2) { x.beginPath(); x.ellipse(hx + 6, hy + 2, mo.wolf || mo.beast ? 6 : 4, 3.5, 0, 0, 7); x.fill(); }
      // ears
      x.fillStyle = shade(p[0], -.2);
      if (!mo.crawler) { x.beginPath(); x.moveTo(hx - 5, hy - 3); x.lineTo(hx - 4, hy - 11); x.lineTo(hx - 1, hy - 5); x.fill(); x.beginPath(); x.moveTo(hx + 5, hy - 3); x.lineTo(hx + 4, hy - 11); x.lineTo(hx + 1, hy - 5); x.fill(); }
      if (face !== 1) {
        x.fillStyle = p[2]; if (face === 2) x.fillRect(hx + 2, hy - 2, 2.5, 2); else { x.fillRect(hx - 4, hy - 2, 2.4, 2); x.fillRect(hx + 1.6, hy - 2, 2.4, 2); }
        if (mo.boar || mo.wolf) { x.fillStyle = '#fff'; x.fillRect(hx + (face === 2 ? 7 : -3), hy + 3, 1.5, 3); if (face !== 2) x.fillRect(hx + 2, hy + 3, 1.5, 3); }
      }
      if (mo.beast) { x.fillStyle = p[2]; x.beginPath(); x.moveTo(hx - 3, hy - 6); x.lineTo(hx, hy - 14); x.lineTo(hx + 3, hy - 6); x.fill(); }
    }
    x.restore();
  },
  deer: function (x, o) {
    this.quad(x, { p: o.p, mo: { s: 1 }, dir: o.dir, t: o.t, moving: o.moving, walk: o.walk, atk: o.atk });
    var flip = o.dir >= 5, face = (o.dir >= 3 && o.dir <= 5) ? 0 : (o.dir === 2 || o.dir === 6) ? 2 : 1;
    x.save(); x.scale(flip ? -1 : 1, 1); var hx = face === 2 ? 17 : 0, hy = face === 2 ? -22 : face === 0 ? -20 : -28;
    x.strokeStyle = o.p[2]; x.lineWidth = 1.6; x.beginPath(); x.moveTo(hx - 3, hy - 6); x.lineTo(hx - 7, hy - 16); x.lineTo(hx - 10, hy - 18); x.moveTo(hx - 6, hy - 13); x.lineTo(hx - 2, hy - 18); x.moveTo(hx + 3, hy - 6); x.lineTo(hx + 7, hy - 16); x.lineTo(hx + 10, hy - 18); x.moveTo(hx + 6, hy - 13); x.lineTo(hx + 2, hy - 18); x.stroke();
    x.fillStyle = o.p[1]; x.beginPath(); x.arc(face === 2 ? -6 : 0, -18, 2.5, 0, 7); x.fill(); x.restore();
  },
  bird: function (x, o) {
    var p = o.p, flip = o.dir >= 5, t = o.t || 0, peck = o.atk >= 0 ? Math.sin(o.atk * Math.PI) * 5 : 0, hop = o.moving ? Math.abs(Math.sin((o.walk || 0) * Math.PI * 2)) * 3 : 0;
    x.save(); x.scale(flip ? -1 : 1, 1);
    x.fillStyle = 'rgba(0,0,0,.3)'; x.beginPath(); x.ellipse(0, 0, 9, 3, 0, 0, 7); x.fill();
    x.translate(0, -hop);
    x.strokeStyle = '#c08030'; x.lineWidth = 1.3; x.beginPath(); x.moveTo(-2, -6); x.lineTo(-3, 0); x.moveTo(2, -6); x.lineTo(3, 0); x.stroke();
    x.fillStyle = p[1]; x.beginPath(); x.moveTo(-6, -11); x.lineTo(-16, -20); x.lineTo(-13, -10); x.fill();
    x.fillStyle = p[0]; x.beginPath(); x.ellipse(0, -10, 8, 6, 0, 0, 7); x.fill();
    x.fillStyle = shade(p[0], -.25); x.beginPath(); x.ellipse(-1, -10, 5, 3.5, .3, 0, 7); x.fill();
    x.fillStyle = p[0]; x.beginPath(); x.arc(7 + peck, -16 + peck * .6, 4, 0, 7); x.fill();
    x.fillStyle = p[2]; x.beginPath(); x.arc(7 + peck, -20 + peck * .6, 2, 0, 7); x.fill();
    x.fillStyle = '#e0b020'; x.beginPath(); x.moveTo(10 + peck, -17 + peck * .6); x.lineTo(14 + peck, -15 + peck * .6); x.lineTo(10 + peck, -14 + peck * .6); x.fill();
    x.fillStyle = '#111'; x.fillRect(7.5 + peck, -17 + peck * .6, 1.5, 1.5);
    x.restore();
  },
  spider: function (x, o) {
    var p = o.p, mo = o.mo || {}, s = mo.s || 1, t = o.t || 0, mv = o.moving ? (o.walk || 0) * Math.PI * 4 : 0, lunge = o.atk >= 0 ? Math.sin(o.atk * Math.PI) : 0;
    x.save(); x.scale(s, s);
    x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.ellipse(0, 0, 18, 6, 0, 0, 7); x.fill();
    x.strokeStyle = shade(p[0], -.2); x.lineWidth = 2;
    for (var i = 0; i < 4; i++) for (var d = -1; d <= 1; d += 2) {
      var w = Math.sin(mv + i * 1.3 + d) * 2; x.beginPath(); x.moveTo(d * 4, -9); x.lineTo(d * (11 + i * 1.5), -16 + i * 3 + w); x.lineTo(d * (15 + i * 2), -1 + i * .5); x.stroke();
    }
    var dy = [0, 0, 0, 3, 5, 3, 0, 0][o.dir] - [4, 2, 0, 0, 0, 0, 0, 2][o.dir], dx = [0, 3, 5, 3, 0, -3, -5, -3][o.dir];
    x.fillStyle = mo.beetle ? '#20283a' : p[0];
    x.beginPath(); x.ellipse(-dx * .6, -11 - dy * .4, mo.beetle ? 11 : 10, mo.beetle ? 9 : 8, 0, 0, 7); x.fill();
    if (mo.beetle) { x.strokeStyle = p[1]; x.lineWidth = 1; x.beginPath(); x.moveTo(-dx * .6, -19 - dy * .4); x.lineTo(-dx * .6, -3 - dy * .4); x.stroke(); x.fillStyle = 'rgba(120,200,255,.25)'; x.beginPath(); x.ellipse(-dx * .6 - 3, -14, 4, 3, 0, 0, 7); x.fill(); }
    else { x.fillStyle = p[1]; x.beginPath(); x.moveTo(-dx * .6 - 3, -14); x.lineTo(-dx * .6, -8); x.lineTo(-dx * .6 + 3, -14); x.fill(); }
    x.fillStyle = shade(p[0], .1); x.beginPath(); x.arc(dx * (1 + lunge * .6), -11 + dy * .5, 5.5, 0, 7); x.fill();
    if (o.dir >= 2 && o.dir <= 6) { x.fillStyle = p[2]; for (var e = 0; e < 4; e++) x.fillRect(dx * (1 + lunge * .6) - 3 + e * 1.8, -12 + dy * .5, 1.2, 1.2); }
    x.restore();
  },
  scorp: function (x, o) {
    var p = o.p, mo = o.mo || {}, s = mo.s || 1, flip = o.dir >= 5, mv = o.moving ? (o.walk || 0) * Math.PI * 4 : 0, k = o.atk >= 0 ? Math.sin(o.atk * Math.PI) : 0;
    x.save(); x.scale(flip ? -s : s, s);
    x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.ellipse(0, 0, 20, 6, 0, 0, 7); x.fill();
    x.strokeStyle = shade(p[0], -.3); x.lineWidth = 1.8;
    for (var i = 0; i < 3; i++) for (var d = -1; d <= 1; d += 2) { x.beginPath(); x.moveTo(-2 + i * 5, -6); x.lineTo(-4 + i * 6 + Math.sin(mv + i) * 2, d > 0 ? 1 : -1); x.stroke(); }
    x.fillStyle = p[0]; x.beginPath(); x.ellipse(0, -7, 11, 6, 0, 0, 7); x.fill();
    x.fillStyle = p[1]; for (i = 0; i < 4; i++) { x.fillRect(-8 + i * 4, -11, 2, 5); }
    // tail
    x.strokeStyle = p[0]; x.lineWidth = 4; x.beginPath(); x.moveTo(-10, -8); x.quadraticCurveTo(-22, -16, -18, -28 - k * 4); x.quadraticCurveTo(-12 + k * 8, -34 - k * 2, -6 + k * 12, -28 + k * 6); x.stroke();
    x.fillStyle = p[2]; x.beginPath(); x.arc(-6 + k * 12, -27 + k * 6, 2.5, 0, 7); x.fill();
    // claws
    x.fillStyle = p[1]; for (d = -1; d <= 1; d += 2) { x.beginPath(); x.ellipse(15 + k * 4, -7 + d * 4, 5, 3, d * .4, 0, 7); x.fill(); }
    x.restore();
  },
  centi: function (x, o) {
    var p = o.p, flip = o.dir >= 5, t = o.t || 0, mv = (o.moving ? (o.walk || 0) * 6 : 0) + t * 2, k = o.atk >= 0 ? Math.sin(o.atk * Math.PI) : 0;
    x.save(); x.scale(flip ? -1 : 1, 1);
    x.fillStyle = 'rgba(0,0,0,.35)'; x.beginPath(); x.ellipse(0, 0, 24, 6, 0, 0, 7); x.fill();
    for (var i = 6; i >= 0; i--) {
      var sx = -18 + i * 6 + k * 4, sy = -8 + Math.sin(mv + i * .9) * 2 - (i === 6 ? k * 8 : 0);
      x.strokeStyle = p[1]; x.lineWidth = 1.2; x.beginPath(); x.moveTo(sx, sy); x.lineTo(sx - 2, sy + 8); x.moveTo(sx, sy); x.lineTo(sx + 1, sy - 8 + Math.sin(mv + i) * 2); x.stroke();
      x.fillStyle = i % 2 ? p[0] : shade(p[0], .15); x.beginPath(); x.ellipse(sx, sy, i === 6 ? 6 : 5, 4.5, 0, 0, 7); x.fill();
    }
    x.fillStyle = p[2]; x.fillRect(18 + k * 4 + 2, -10 - k * 8, 2, 2); x.restore();
  },
  bee: function (x, o) {
    var p = o.p, flip = o.dir >= 5, t = o.t || 0, k = o.atk >= 0 ? Math.sin(o.atk * Math.PI) : 0, fy = -22 + Math.sin(t * 5) * 3;
    x.save(); x.scale(flip ? -1 : 1, 1);
    x.fillStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.ellipse(0, 0, 8, 3, 0, 0, 7); x.fill();
    x.translate(k * 6, fy + k * 8);
    x.fillStyle = 'rgba(220,240,255,.6)'; var wf = Math.sin(t * 50) * 4; x.beginPath(); x.ellipse(-2, -7, 7, 3 + wf * .4, -.5, 0, 7); x.fill(); x.beginPath(); x.ellipse(2, -7, 7, 3 - wf * .4, .5, 0, 7); x.fill();
    x.fillStyle = p[0]; x.beginPath(); x.ellipse(-3, 0, 8, 5, 0, 0, 7); x.fill();
    x.fillStyle = p[1]; x.fillRect(-7, -4, 2, 8); x.fillRect(-3, -5, 2, 10);
    x.beginPath(); x.moveTo(-11, 0); x.lineTo(-15, 2); x.lineTo(-11, 2); x.fill();
    x.fillStyle = p[1]; x.beginPath(); x.arc(6, -1, 4, 0, 7); x.fill(); x.fillStyle = '#f33'; x.fillRect(7, -2, 2, 2);
    x.restore();
  },
  wisp: function (x, o) {
    var p = o.p, t = o.t || 0, k = o.cast >= 0 || o.atk >= 0 ? 1 : 0;
    x.fillStyle = 'rgba(0,0,0,.2)'; x.beginPath(); x.ellipse(0, 0, 10, 3, 0, 0, 7); x.fill();
    var y = -26 + Math.sin(t * 3) * 4;
    var g = x.createRadialGradient(0, y, 1, 0, y, 18 + k * 4); g.addColorStop(0, '#fff'); g.addColorStop(.3, p[0]); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.beginPath(); x.arc(0, y, 18 + k * 4, 0, 7); x.fill();
    for (var i = 0; i < 4; i++) { var a = t * 2 + i * 1.57; x.fillStyle = p[1]; x.globalAlpha = .7; x.beginPath(); x.arc(Math.cos(a) * 12, y + Math.sin(a) * 5, 2, 0, 7); x.fill(); }
    x.globalAlpha = 1; x.fillStyle = '#203'; x.fillRect(-4, y - 2, 2, 3); x.fillRect(2, y - 2, 2, 3);
  },
  worm: function (x, o) { // big boss worm rising from ground
    var p = o.p, t = o.t || 0, k = o.atk >= 0 || o.cast >= 0 ? Math.sin(Math.max(o.atk, o.cast) * Math.PI) : 0;
    x.fillStyle = 'rgba(0,0,0,.5)'; x.beginPath(); x.ellipse(0, 0, 34, 11, 0, 0, 7); x.fill();
    x.fillStyle = '#2a1a10'; x.beginPath(); x.ellipse(0, -2, 26, 8, 0, 0, 7); x.fill();
    for (var i = 0; i < 9; i++) {
      var yy = -i * 9 - k * i * 1.2, xx = Math.sin(t * 1.5 + i * .5) * (i * 1.2) + k * i * 1.5;
      x.fillStyle = i % 2 ? p[0] : shade(p[0], .12); x.beginPath(); x.ellipse(xx, yy, 17 - i * .6, 9, 0, 0, 7); x.fill();
      x.fillStyle = p[1]; x.fillRect(xx - 3, yy - 8, 6, 2);
    }
    var hx = Math.sin(t * 1.5 + 4.5) * 10 + k * 14, hy = -86 - k * 10;
    x.fillStyle = shade(p[0], .2); x.beginPath(); x.ellipse(hx, hy, 15, 12, 0, 0, 7); x.fill();
    x.fillStyle = '#300'; x.beginPath(); x.ellipse(hx, hy + 5, 9, 4 + k * 4, 0, 0, 7); x.fill();
    x.fillStyle = '#fff'; for (i = 0; i < 6; i++) { x.beginPath(); x.moveTo(hx - 8 + i * 3, hy + 2); x.lineTo(hx - 7 + i * 3, hy + 6); x.lineTo(hx - 6 + i * 3, hy + 2); x.fill(); }
    x.fillStyle = p[2]; x.beginPath(); x.arc(hx - 6, hy - 4, 2.5, 0, 7); x.arc(hx + 6, hy - 4, 2.5, 0, 7); x.fill();
  },
  moon: function (x, o) { // final boss: blood-moon horror, stationary
    var p = o.p, t = o.t || 0, k = o.atk >= 0 || o.cast >= 0 ? Math.sin(Math.max(o.atk, o.cast) * Math.PI) : 0, pulse = 1 + Math.sin(t * 2) * .04 + k * .06;
    x.fillStyle = 'rgba(0,0,0,.55)'; x.beginPath(); x.ellipse(0, 0, 70, 22, 0, 0, 7); x.fill();
    for (var i = 0; i < 8; i++) {
      var a = i / 8 * Math.PI * 2 + t * .3; x.strokeStyle = shade(p[0], -.2); x.lineWidth = 9 - (i % 3); x.lineCap = 'round';
      x.beginPath(); x.moveTo(Math.cos(a) * 20, -40 + Math.sin(a) * 10); x.quadraticCurveTo(Math.cos(a) * 60, -30 + Math.sin(a + t) * 20, Math.cos(a) * 74 + Math.sin(t * 2 + i) * 8, -4 + Math.sin(a) * 14); x.stroke();
    }
    x.save(); x.translate(0, -60); x.scale(pulse, pulse);
    var g = x.createRadialGradient(-12, -16, 5, 0, 0, 52); g.addColorStop(0, shade(p[1], .2)); g.addColorStop(.6, p[0]); g.addColorStop(1, '#200');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 50, 0, 7); x.fill();
    x.strokeStyle = 'rgba(40,0,0,.6)'; x.lineWidth = 2; for (i = 0; i < 7; i++) { x.beginPath(); var a2 = i * .9; x.moveTo(Math.cos(a2) * 46, Math.sin(a2) * 46); x.quadraticCurveTo(Math.cos(a2 + .4) * 30, Math.sin(a2 + .4) * 30, Math.cos(a2 + .2) * 22, Math.sin(a2 + .2) * 22); x.stroke(); }
    // eye
    x.fillStyle = '#ffe8c0'; x.beginPath(); x.ellipse(0, 2, 24, 15 * (1 - k * .3), 0, 0, 7); x.fill();
    var eg = x.createRadialGradient(0, 2, 1, 0, 2, 12); eg.addColorStop(0, '#000'); eg.addColorStop(.35, '#300'); eg.addColorStop(.4, p[2]); eg.addColorStop(1, '#a01010');
    x.fillStyle = eg; x.beginPath(); x.arc(Math.sin(t * .7) * 6, 2, 12, 0, 7); x.fill();
    x.fillStyle = '#000'; x.beginPath(); x.ellipse(Math.sin(t * .7) * 6, 2, 3, 9, 0, 0, 7); x.fill();
    x.restore();
  },
  /* ---------- item icons ---------- */
  icon: function (it, sz) {
    sz = sz || 36; var key = 'ic_' + it.id + '_' + sz; if (this.cache[key]) return this.cache[key];
    var c = mkCanvas(sz, sz), x = c.getContext('2d'); x.scale(sz / 36, sz / 36); x.lineCap = 'round';
    var t = it.type;
    if (t === 'gold') { for (var i = 0; i < 7; i++) { x.fillStyle = i % 2 ? '#ffd84a' : '#e0a820'; x.beginPath(); x.ellipse(10 + (i * 5) % 16, 26 - (i / 3 | 0) * 4, 6, 3, 0, 0, 7); x.fill(); x.strokeStyle = '#8a5a10'; x.lineWidth = .8; x.stroke(); } }
    else if (t === 'pot') {
      var col = it.hp && it.mp ? '#ffcc40' : it.hp ? '#e02828' : '#2860e8', big = it.price > 90 ? 1.15 : it.price > 35 ? 1.05 : .95;
      x.translate(18, 20); x.scale(big, big);
      x.fillStyle = '#c8d8e0'; x.globalAlpha = .55; x.beginPath(); x.arc(0, 4, 10, 0, 7); x.fill(); x.fillRect(-4, -12, 8, 8); x.globalAlpha = 1;
      x.fillStyle = col; x.beginPath(); x.arc(0, 5, 8.5, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.55)'; x.beginPath(); x.ellipse(-3, 1, 2.5, 4, .4, 0, 7); x.fill();
      x.fillStyle = '#8a5a30'; x.fillRect(-4, -15, 8, 5);
    } else if (t === 'scroll') {
      x.fillStyle = '#e8dcb8'; x.fillRect(8, 8, 20, 20); x.fillStyle = '#b89a60'; x.fillRect(6, 6, 24, 4); x.fillRect(6, 26, 24, 4);
      x.fillStyle = it.id === 'huicheng' ? '#c02020' : '#2060c0'; x.font = 'bold 13px serif'; x.textAlign = 'center'; x.fillText(it.id === 'huicheng' ? '回' : '随', 18, 23);
    } else if (t === 'fu') { x.fillStyle = '#f0d040'; x.fillRect(11, 4, 14, 28); x.strokeStyle = '#c02020'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(18, 7); x.lineTo(18, 29); x.moveTo(13, 12); x.lineTo(23, 12); x.moveTo(13, 20); x.quadraticCurveTo(18, 16, 23, 22); x.stroke(); }
    else if (t === 'powder') { x.fillStyle = it.id === 'dug' ? '#40b040' : '#c03030'; x.beginPath(); x.moveTo(8, 30); x.quadraticCurveTo(6, 14, 14, 12); x.lineTo(22, 12); x.quadraticCurveTo(30, 14, 28, 30); x.fill(); x.fillStyle = '#e8dcb8'; x.fillRect(13, 6, 10, 7); x.strokeStyle = '#8a6a30'; x.beginPath(); x.moveTo(12, 13); x.lineTo(24, 13); x.stroke(); }
    else if (t === 'book') { x.fillStyle = SKILL_ICON[it.cls]; x.fillRect(7, 5, 22, 27); x.fillStyle = '#f0e8d0'; x.fillRect(27, 7, 3, 24); x.fillStyle = '#ffd860'; x.fillRect(10, 9, 16, 2); x.fillRect(10, 26, 16, 2); x.font = 'bold 12px serif'; x.textAlign = 'center'; x.fillText(SKILLS[it.skill].n[0], 18, 23); }
    else if (it.slot === 'weapon') { x.translate(8, 30); x.rotate(-2.35); GFX.weapon(x, it, { t: 0 }); }
    else if (it.slot === 'armor') {
      var lk = it.look; x.fillStyle = lk[0]; x.beginPath(); x.moveTo(10, 6); x.lineTo(26, 6); x.lineTo(32, 13); x.lineTo(27, 15); x.lineTo(26, it.robe ? 33 : 28); x.lineTo(10, it.robe ? 33 : 28); x.lineTo(9, 15); x.lineTo(4, 13); x.closePath(); x.fill();
      x.fillStyle = lk[1]; x.fillRect(17, 6, 2, 22); x.fillRect(10, 18, 16, 2); if (it.cape) { x.fillStyle = it.cape; x.fillRect(10, 4, 16, 3); }
    } else if (it.slot === 'helmet') { x.fillStyle = it.hc; x.beginPath(); x.arc(18, 22, 12, Math.PI, 0); x.fill(); x.fillRect(6, 21, 24, 5); x.fillStyle = shade(it.hc, .35); x.fillRect(6, 21, 24, 2); x.fillStyle = shade(it.hc, -.3); x.fillRect(17, 9, 2, 16); if (it.set) { x.fillStyle = '#ffd040'; x.beginPath(); x.moveTo(18, 4); x.lineTo(21, 10); x.lineTo(15, 10); x.fill(); } }
    else if (it.slot === 'neck') { x.strokeStyle = '#d8c070'; x.lineWidth = 1.6; x.beginPath(); x.arc(18, 12, 10, .2, Math.PI - .2); x.stroke(); x.fillStyle = it.jc; x.beginPath(); x.moveTo(18, 20); x.lineTo(23, 26); x.lineTo(18, 33); x.lineTo(13, 26); x.fill(); x.fillStyle = 'rgba(255,255,255,.6)'; x.fillRect(16, 24, 2, 3); }
    else if (it.slot === 'brac') { x.strokeStyle = it.jc; x.lineWidth = 5; x.beginPath(); x.ellipse(18, 18, 11, 8, 0, 0, 7); x.stroke(); x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = 1.5; x.beginPath(); x.ellipse(18, 17, 11, 7, 0, 3.6, 5.8); x.stroke(); }
    else if (it.slot === 'ring') { x.strokeStyle = '#d8c070'; x.lineWidth = 3; x.beginPath(); x.arc(18, 22, 8, 0, 7); x.stroke(); x.fillStyle = it.jc; x.beginPath(); x.arc(18, 12, 5, 0, 7); x.fill(); x.fillStyle = 'rgba(255,255,255,.6)'; x.fillRect(16, 10, 2, 2); }
    this.cache[key] = c; return c;
  }
};
