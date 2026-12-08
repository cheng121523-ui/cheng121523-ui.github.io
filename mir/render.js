'use strict';
var RD = { cv: null, c: null, dpr: 1, zoom: 1, vw: 0, vh: 0, lc: null, lx: null, ox: 0, oy: 0, frameMs: [] };
function resize() {
  var cv = RD.cv, w = window.innerWidth, h = window.innerHeight; RD.dpr = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(w * RD.dpr); cv.height = Math.round(h * RD.dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px'; RD.vw = w; RD.vh = h;
  RD.zoom = clamp(Math.min(w / (TW * 16), (h - 50) / (TH * 10.5)), .78, 1.55);
  if (!RD.lc) { RD.lc = mkCanvas(2, 2); RD.lx = RD.lc.getContext('2d'); }
  RD.lc.width = Math.ceil(w / 3); RD.lc.height = Math.ceil(h / 3);
}
function worldFromScreen(sx, sy) { return { x: (sx - RD.ox) / RD.zoom, y: (sy - RD.oy) / RD.zoom }; }
function humOpts(e) {
  var o = { dir: e.dir, t: G.t + e.id, moving: e.mt < 1, walk: e.wph, atk: e.act && e.act.type === 'atk' ? e.act.t : -1, cast: e.act && e.act.type === 'cast' ? e.act.t : -1 };
  if (e.kind === 'p') {
    var c = e.c, ar = c.eq.armor ? ITEMS[c.eq.armor.id] : null, wp = c.eq.weapon ? ITEMS[c.eq.weapon.id] : null, hm = c.eq.helmet ? ITEMS[c.eq.helmet.id] : null;
    o.look = ar ? ar.look : ['#6a5a48', '#4a3e30']; o.robe = ar && ar.robe; o.cape = ar && ar.cape; o.helm = hm ? hm.hc : null; o.weapon = wp; o.gender = c.g;
    o.hair = c.g ? '#3a1a12' : '#1a120c'; o.skin = '#f0c8a0';
    if (!ar || !ar.robe) { if (c.cls === 'mage' && !ar) o.look = ['#4a4a7a', '#8a8ac0']; }
    if (e.liehuo) o.weapon = Object.assign({}, wp || {}, { glow: '#ff5010' });
  } else if (e.kind === 'npc') { o.look = e.look; o.robe = 1; o.gender = e.f ? 1 : 0; o.hair = '#3a2a1a'; o.skin = '#e8c09a'; o.helm = null; o.weapon = null; }
  else { var T = e.T, mo = T.o || {}; o.p = T.p; o.mo = mo; o.look = [T.p[1], T.p[2]]; o.robe = mo.robe; o.s = mo.s || 1; o.helm = null;
    if (mo.weapon) o.weapon = { wt: mo.weapon, c: mo.weapon === 'staff' ? '#5a3a20' : '#b8b8c0', orb: T.p[2] };
    if (mo.straw) o.look = [T.p[0], T.p[1]]; if (mo.skel) o.look = [T.p[0], T.p[1]]; }
  return o;
}
function drawEnt(c, e) {
  var x = e.px(), y = e.py(), a = 1;
  if (e.dead) { a = Math.max(0, 1 - (G.t - e.deadT) / 2.5); }
  if (e.buffs && e.buffs.invis) a *= .4;
  if (a <= 0) return;
  c.save(); c.translate(Math.round(x), Math.round(y)); c.globalAlpha = a;
  if (e.dead) { c.rotate(Math.min(1, (G.t - e.deadT) * 3) * .25); c.scale(1, 1 - Math.min(.5, (G.t - e.deadT) * 1.5)); }
  if (e.boss && !e.dead) { var g = c.createRadialGradient(0, 0, 4, 0, 0, 60); g.addColorStop(0, 'rgba(255,40,40,.35)'); g.addColorStop(1, 'rgba(255,0,0,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, 60, 26, 0, 0, 7); c.fill(); }
  if (e.elite && !e.dead) { c.strokeStyle = 'rgba(255,200,60,.6)'; c.lineWidth = 2; c.beginPath(); c.ellipse(0, 0, 18, 6, 0, 0, 7); c.stroke(); }
  if (e.kind === 'pet') { c.strokeStyle = 'rgba(120,200,255,.5)'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(0, 0, 15, 5, 0, 0, 7); c.stroke(); }
  if (e.kind === 'p' || e.kind === 'npc') GFX.hum(c, humOpts(e));
  else {
    var T = e.T, o = humOpts(e);
    if (e.dormant) { o.moving = false; o.t = 0; }
    switch (T.k) { case 'hum': GFX.hum(c, o); break; case 'quad': GFX.quad(c, o); break; case 'deer': GFX.deer(c, o); break; case 'bird': GFX.bird(c, o); break; case 'spider': GFX.spider(c, o); break; case 'scorp': GFX.scorp(c, o); break; case 'centi': GFX.centi(c, o); break; case 'bee': GFX.bee(c, o); break; case 'wisp': GFX.wisp(c, o); break; case 'worm': GFX.worm(c, o); break; case 'moon': GFX.moon(c, o); break; }
    if (e.dormant) { c.globalAlpha = .35 * a; c.fillStyle = '#888'; c.beginPath(); c.ellipse(0, -22 * (o.s || 1), 14 * (o.s || 1), 24 * (o.s || 1), 0, 0, 7); c.fill(); }
  }
  if (e.buffs && e.buffs.shield) { c.globalAlpha = .35 + Math.sin(G.t * 4) * .1; c.strokeStyle = '#80c8ff'; c.fillStyle = 'rgba(100,170,255,.12)'; c.lineWidth = 2; c.beginPath(); c.ellipse(0, -22, 22, 30, 0, 0, 7); c.fill(); c.stroke(); }
  if (e.buffs && e.buffs.poison) { c.globalAlpha = .5; c.fillStyle = '#40ff40'; c.beginPath(); c.arc(-10 + Math.sin(G.t * 3) * 4, -30, 2, 0, 7); c.arc(8, -22 + Math.sin(G.t * 4) * 4, 1.6, 0, 7); c.fill(); }
  if ((e.freezeT || 0) > G.t) { c.globalAlpha = .6; c.strokeStyle = '#ffe060'; c.lineWidth = 1.5; for (var i = 0; i < 3; i++) { c.beginPath(); c.ellipse(0, -10 - i * 10, 16, 5, 0, 0, 7); c.stroke(); } }
  if ((e.stunT || 0) > G.t) { c.globalAlpha = 1; c.fillStyle = '#ffe060'; for (i = 0; i < 3; i++) { var aa = G.t * 5 + i * 2.1; c.fillRect(Math.cos(aa) * 10 - 1.5, -50 + Math.sin(aa) * 3, 3, 3); } }
  c.restore();
}
function entHeight(e) { if (e.kind !== 'm' && e.kind !== 'pet') return 52; var T = e.T, s = (T.o && T.o.s) || 1; return T.k === 'moon' ? 120 : T.k === 'worm' ? 110 : T.k === 'hum' ? 52 * s : T.k === 'bee' || T.k === 'wisp' ? 50 : 36 * s; }
function render(dt) {
  var c = RD.c, map = G.map, p = G.player, z = RD.zoom, T = THEMES[map.th];
  c.setTransform(RD.dpr, 0, 0, RD.dpr, 0, 0); c.fillStyle = T.bg; c.fillRect(0, 0, RD.vw, RD.vh);
  var tx = p.px(), ty = p.py() - 16;
  if (!G.cam) G.cam = { x: tx, y: ty }; G.cam.x += (tx - G.cam.x) * Math.min(1, dt * 10); G.cam.y += (ty - G.cam.y) * Math.min(1, dt * 10);
  var sh = 0; if (G.shake > 0) { sh = G.shake; G.shake = Math.max(0, G.shake - dt * 30); }
  var viewH = RD.vh - (UI.barH || 0) * .5;
  RD.ox = Math.round(RD.vw / 2 - G.cam.x * z + (RND() - .5) * sh); RD.oy = Math.round(viewH / 2 - G.cam.y * z + (RND() - .5) * sh);
  c.setTransform(RD.dpr * z, 0, 0, RD.dpr * z, RD.ox * RD.dpr, RD.oy * RD.dpr);
  var x0 = Math.max(0, Math.floor(-RD.ox / z / TW) - 1), x1 = Math.min(map.w - 1, Math.ceil((RD.vw - RD.ox) / z / TW) + 1);
  var y0 = Math.max(0, Math.floor(-RD.oy / z / TH) - 1), y1 = Math.min(map.h - 1, Math.ceil((RD.vh - RD.oy) / z / TH) + 1), y2 = Math.min(map.h - 1, y1 + 4);
  var fl = GFX.floorTiles(map.th), wl = GFX.wallTiles(map.th), w = map.w, x, y, k;
  for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) { k = y * w + x; if (map.t[k] !== 1) c.drawImage(fl[map.floorVar[k]], x * TW, y * TH); }
  // ground deco
  for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) { var d = map.decoAt[y * w + x]; if (d) { var im = GFX.obj(d.type, map.th, (x + y) % 4); if (d.type === 'lavapool') { c.globalAlpha = .75 + Math.sin(G.t * 2 + x) * .2; } c.drawImage(im, x * TW + TW / 2 - im.ox, y * TH + TH / 2 - im.oy); c.globalAlpha = 1; } }
  // portals
  map.portals.forEach(function (pt) { if (pt.hidden || pt.x < x0 - 1 || pt.x > x1 + 1 || pt.y < y0 - 1 || pt.y > y2) return; var px = pt.x * TW + TW / 2, py = pt.y * TH + TH / 2; c.save(); c.translate(px, py); c.scale(1, .5); for (var i = 0; i < 3; i++) { c.rotate(G.t * (1.5 + i * .5)); var g = c.createRadialGradient(0, 0, 2, 0, 0, 30 - i * 6); g.addColorStop(0, 'rgba(220,240,255,.9)'); g.addColorStop(.5, 'rgba(90,140,255,.5)'); g.addColorStop(1, 'rgba(40,60,200,0)'); c.fillStyle = g; c.beginPath(); for (var j = 0; j < 4; j++) { var a = j * Math.PI / 2; c.moveTo(0, 0); c.quadraticCurveTo(Math.cos(a) * 30, Math.sin(a) * 30, Math.cos(a + .9) * 34, Math.sin(a + .9) * 34); } c.lineTo(0, 0); c.arc(0, 0, 24 - i * 5, 0, 7); c.fill(); } c.restore(); if (Math.random() < .3) part(px + (RND() - .5) * 30, py, 0, -40 - RND() * 40, .9, '#a0c8ff', 2, 0, 1); });
  // fire walls
  map.fire.forEach(function (f) { var fx = f.x * TW + TW / 2, fy = f.y * TH + TH / 2; var g = c.createRadialGradient(fx, fy, 2, fx, fy, 30); g.addColorStop(0, 'rgba(255,200,80,.7)'); g.addColorStop(1, 'rgba(255,60,0,0)'); c.fillStyle = g; c.fillRect(fx - 30, fy - 18, 60, 36); if (RND() < .5) part(fx + (RND() - .5) * 36, fy + (RND() - .5) * 14, 0, -70 - RND() * 50, .6, RND() < .5 ? '#ff6010' : '#ffc040', 4 + RND() * 3, -30, 1); });
  // ground items
  c.font = '11px sans-serif'; c.textAlign = 'center';
  map.items.forEach(function (g) { if (g.x < x0 || g.x > x1 || g.y < y0 || g.y > y1) return; var ix = g.x * TW + TW / 2, iy = g.y * TH + TH / 2; var ic = GFX.icon(g.gold ? { id: 'gold', type: 'gold' } : ITEMS[g.inst.id], 30); var col = g.gold ? '#ffd860' : itemColor(g.inst); if (col !== '#ffffff' && !g.gold) { c.globalAlpha = .5 + Math.sin(G.t * 4) * .2; c.fillStyle = col; c.beginPath(); c.ellipse(ix, iy, 16, 7, 0, 0, 7); c.fill(); c.globalAlpha = 1; } c.drawImage(ic, ix - 15, iy - 20, 30, 30); });
  // target ring
  if (G.target && !G.target.dead) { var tg = G.target; c.strokeStyle = 'rgba(255,60,40,.85)'; c.lineWidth = 2; c.beginPath(); c.ellipse(tg.px(), tg.py(), 20 * (tg.boss ? 2 : 1), 7 * (tg.boss ? 2 : 1), 0, 0, 7); c.stroke(); }
  // entity buckets
  var rows = {}, ents = map.mons.concat([p]); if (map.npcs) ents = ents.concat(map.npcs);
  ents.forEach(function (e) { var ry = Math.round(e.ry()); if (ry < y0 - 1 || ry > y2 + 2) return; (rows[ry] = rows[ry] || []).push(e); });
  for (y = y0; y <= y2; y++) {
    for (x = x0; x <= x1; x++) { k = y * w + x; if (map.t[k] === 1) c.drawImage(wl[(x * 7 + y * 3) & 3], x * TW, y * TH - WH); }
    var orow = map.objRows[y];
    for (var i = 0; i < orow.length; i++) { var o = orow[i]; if (o.type === 'house') { var hs = o.h; if (hs.x + hs.w < x0 || hs.x > x1 + 1) continue; var hi = GFX.house(hs.w, hs.h, map.th, hs.v); c.drawImage(hi, hs.x * TW - hi.ox, (hs.y + hs.h) * TH - hi.oy); continue; } if (o.x < x0 - 2 || o.x > x1 + 2) continue; var oi = GFX.obj(o.type, map.th, o.v % 4); c.drawImage(oi, o.x * TW + TW / 2 - oi.ox, o.y * TH + TH / 2 + 4 - oi.oy); if (oi.fire) { var fx = o.x * TW + TW / 2, fy = o.y * TH + TH / 2 + 4 - oi.oy + oi.fire[1]; if (RND() < .6) part(fx + (RND() - .5) * 8, fy, (RND() - .5) * 10, -40 - RND() * 30, .5, RND() < .5 ? '#ff8020' : '#ffd060', 3 + RND() * 2, -20, 1); } }
    var er = rows[y]; if (er) { er.sort(function (a, b) { return a.ry() - b.ry() || a.rx() - b.rx(); }); er.forEach(function (e) { drawEnt(c, e); }); }
  }
  // particles + fx
  c.save(); c.globalCompositeOperation = 'lighter';
  G.parts.forEach(function (q) { if (!q.add) return; c.globalAlpha = q.life / q.max; c.fillStyle = q.c; c.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s); });
  c.restore();
  G.parts.forEach(function (q) { if (q.add) return; c.globalAlpha = q.life / q.max * .8; c.fillStyle = q.c; c.beginPath(); c.arc(q.x, q.y, q.s, 0, 7); c.fill(); }); c.globalAlpha = 1;
  G.fx.forEach(function (f) { f.draw(c); });
  // darkness
  var dk = map.def.dark || 0;
  if (dk) {
    var lx = RD.lx, lw = RD.lc.width, lh = RD.lc.height, s3 = 1 / 3;
    lx.globalCompositeOperation = 'source-over'; lx.fillStyle = 'rgba(0,0,8,' + (dk * .78) + ')'; lx.clearRect(0, 0, lw, lh); lx.fillRect(0, 0, lw, lh);
    lx.globalCompositeOperation = 'destination-out';
    var light = function (wx, wy, r) { var sx = (wx * z + RD.ox) * s3, sy = (wy * z + RD.oy) * s3, rr = r * z * s3; if (sx < -rr || sy < -rr || sx > lw + rr || sy > lh + rr) return; var g = lx.createRadialGradient(sx, sy, 0, sx, sy, rr); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(.55, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); lx.fillStyle = g; lx.fillRect(sx - rr, sy - rr, rr * 2, rr * 2); };
    light(p.px(), p.py() - 20, 300);
    map.lights.forEach(function (L) { light(L.x * TW + TW / 2, L.y * TH, L.r * 1.3); });
    G.fx.forEach(function (f) { if (f.top && f.lx) light(f.lx, f.ly, 80); });
    map.fire.forEach(function (f) { light(f.x * TW + TW / 2, f.y * TH, 90); });
    c.setTransform(1, 0, 0, 1, 0, 0); c.imageSmoothingEnabled = true; c.drawImage(RD.lc, 0, 0, lw, lh, 0, 0, RD.vw * RD.dpr, RD.vh * RD.dpr);
    c.setTransform(RD.dpr * z, 0, 0, RD.dpr * z, RD.ox * RD.dpr, RD.oy * RD.dpr);
    // warm glows
    c.save(); c.globalCompositeOperation = 'lighter';
    map.lights.forEach(function (L) { var gx = L.x * TW + TW / 2, gy = L.y * TH; if (gx < (x0 - 3) * TW || gx > (x1 + 3) * TW || gy < (y0 - 3) * TH || gy > (y2 + 3) * TH) return; var g = c.createRadialGradient(gx, gy, 0, gx, gy, L.r * .7); g.addColorStop(0, 'rgba(' + L.c + ',.22)'); g.addColorStop(1, 'rgba(' + L.c + ',0)'); c.fillStyle = g; c.fillRect(gx - L.r, gy - L.r, L.r * 2, L.r * 2); });
    c.restore();
  }
  // names / hp bars
  c.textAlign = 'center'; c.lineJoin = 'round';
  ents.forEach(function (e) {
    if (e.dead) return; var ex = e.px(), ey = e.py(), hgt = entHeight(e);
    if (ex < (x0 - 1) * TW || ex > (x1 + 1) * TW) return;
    var showName = e.kind === 'p' || e.kind === 'npc' || e.boss || e.elite || e === G.target || e.kind === 'pet';
    var showHp = e.kind !== 'npc' && (e === G.target || e.kind === 'p' || e.kind === 'pet' || e.boss || G.t - e.hitT < 4);
    var top = ey - hgt - 6;
    if (showHp) { var bw = e.boss ? 60 : 34; c.fillStyle = 'rgba(0,0,0,.7)'; c.fillRect(ex - bw / 2 - 1, top - 1, bw + 2, 5); c.fillStyle = e.kind === 'p' ? '#e02020' : e.kind === 'pet' ? '#40c0ff' : '#e83030'; c.fillRect(ex - bw / 2, top, bw * Math.max(0, e.hp / e.mhp), 3); if (e.kind === 'p') { c.fillStyle = 'rgba(0,0,0,.7)'; c.fillRect(ex - bw / 2 - 1, top + 4, bw + 2, 4); c.fillStyle = '#3070ff'; c.fillRect(ex - bw / 2, top + 5, bw * Math.max(0, e.mp / e.mmp), 2); } top -= 4; }
    if (showName) {
      var nm = e.kind === 'p' ? e.name : e.kind === 'npc' ? e.n : e.name + (e.kind === 'pet' ? '' : '');
      var col = e.kind === 'p' ? '#ffffff' : e.kind === 'npc' ? '#9cff6a' : e.kind === 'pet' ? '#9fd8ff' : e.boss ? '#ff5040' : e.elite ? '#ffc040' : '#ffffff';
      c.font = (e.boss ? 'bold 14px ' : '12px ') + '"PingFang SC","Microsoft YaHei",sans-serif'; c.strokeStyle = 'rgba(0,0,0,.85)'; c.lineWidth = 3; c.strokeText(nm, ex, top - 3); c.fillStyle = col; c.fillText(nm, ex, top - 3);
      if (e.kind === 'npc' && e.sign) { c.font = 'bold 12px "PingFang SC",sans-serif'; var sw2 = 30; c.fillStyle = 'rgba(60,20,10,.85)'; c.fillRect(ex - sw2 / 2, top - 34, sw2, 17); c.strokeStyle = '#d8a850'; c.lineWidth = 1; c.strokeRect(ex - sw2 / 2 + .5, top - 33.5, sw2 - 1, 16); c.fillStyle = '#ffe0a0'; c.fillText(e.sign, ex, top - 21); }
    }
  });
  // portal labels + ground item names
  c.font = '11px "PingFang SC",sans-serif';
  map.portals.forEach(function (pt) { if (pt.hidden || !pt.label || pt.x < x0 || pt.x > x1 || pt.y < y0 || pt.y > y1) return; var px = pt.x * TW + TW / 2, py = pt.y * TH - 8; c.strokeStyle = '#000'; c.lineWidth = 3; c.strokeText(pt.label, px, py); c.fillStyle = '#a8d0ff'; c.fillText(pt.label, px, py); });
  map.items.forEach(function (g) { if (g.x < x0 || g.x > x1 || g.y < y0 || g.y > y1) return; var col = g.gold ? '#ffd860' : itemColor(g.inst); var nm = g.gold ? '金币' : itemName(g.inst); var ix = g.x * TW + TW / 2, iy = g.y * TH + TH / 2 - 22; c.strokeStyle = '#000'; c.lineWidth = 3; c.strokeText(nm, ix, iy); c.fillStyle = col; c.fillText(nm, ix, iy); });
  // floating text
  G.texts.forEach(function (t) { var k = t.t / t.dur, yy = t.y - k * 34 - (t.big ? Math.sin(Math.min(1, k * 4) * Math.PI) * 8 : 0); c.globalAlpha = k < .7 ? 1 : 1 - (k - .7) / .3; c.font = 'bold ' + (t.size * (t.big && k < .15 ? 1.4 - k * 2.6 : 1)) + 'px Impact,"Arial Black",sans-serif'; c.strokeStyle = 'rgba(0,0,0,.9)'; c.lineWidth = 3.5; c.strokeText(t.s, t.x, yy); c.fillStyle = t.c; c.fillText(t.s, t.x, yy); });
  c.globalAlpha = 1;
  // screen flash
  c.setTransform(RD.dpr, 0, 0, RD.dpr, 0, 0);
  if (G.flash && G.flash.t > 0) { c.fillStyle = G.flash.c; c.fillRect(0, 0, RD.vw, RD.vh); G.flash.t -= dt; }
  if (p.hp < p.mhp * .25 && !p.dead) { var vg = c.createRadialGradient(RD.vw / 2, RD.vh / 2, RD.vh * .3, RD.vw / 2, RD.vh / 2, RD.vw * .7); vg.addColorStop(0, 'rgba(255,0,0,0)'); vg.addColorStop(1, 'rgba(200,0,0,' + (.25 + Math.sin(G.t * 6) * .1) + ')'); c.fillStyle = vg; c.fillRect(0, 0, RD.vw, RD.vh); }
}
