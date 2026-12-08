'use strict';
/* boot, title screen, input, main loop */
var TITLE = { on: true };
function titleBg() {
  var cv = $('tcv'), x = cv.getContext('2d'), embers = [];
  function rs() { cv.width = innerWidth * Math.min(2, devicePixelRatio || 1); cv.height = innerHeight * Math.min(2, devicePixelRatio || 1); }
  rs(); addEventListener('resize', rs);
  var t0 = performance.now();
  (function loop() {
    if (!TITLE.on) return; var W = cv.width, H = cv.height, t = (performance.now() - t0) / 1000;
    var g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#120604'); g.addColorStop(.6, '#2a0c06'); g.addColorStop(1, '#060202'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    // moon
    var mg = x.createRadialGradient(W * .72, H * .24, 0, W * .72, H * .24, H * .32); mg.addColorStop(0, 'rgba(255,90,40,.55)'); mg.addColorStop(.25, 'rgba(200,40,20,.25)'); mg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = mg; x.fillRect(0, 0, W, H);
    x.fillStyle = '#ff7040'; x.globalAlpha = .9; x.beginPath(); x.arc(W * .72, H * .24, H * .07, 0, 7); x.fill(); x.globalAlpha = 1;
    // mountains / castle silhouette
    x.fillStyle = '#0a0302'; x.beginPath(); x.moveTo(0, H * .78); for (var i = 0; i <= 20; i++) { x.lineTo(W * i / 20, H * (.66 + Math.sin(i * 1.7) * .05 + Math.sin(i * .6) * .04)); } x.lineTo(W, H); x.lineTo(0, H); x.fill();
    var cx = W * .22, cy = H * .7, s = H / 400; x.fillStyle = '#050101';
    [[-60, 70, 40], [-20, 110, 30], [20, 90, 34], [60, 60, 40]].forEach(function (tw) { x.fillRect(cx + tw[0] * s - tw[2] * s / 2, cy - tw[1] * s, tw[2] * s, tw[1] * s + 40 * s); x.beginPath(); x.moveTo(cx + tw[0] * s - tw[2] * s * .7, cy - tw[1] * s); x.lineTo(cx + tw[0] * s, cy - tw[1] * s - 30 * s); x.lineTo(cx + tw[0] * s + tw[2] * s * .7, cy - tw[1] * s); x.fill(); });
    if (embers.length < 90) embers.push({ x: Math.random() * W, y: H + 10, v: 20 + Math.random() * 60, s: 1 + Math.random() * 2.5, p: Math.random() * 7 });
    x.globalCompositeOperation = 'lighter';
    embers.forEach(function (e) { e.y -= e.v / 60 * (H / 600); e.x += Math.sin(t + e.p) * .6; x.fillStyle = 'rgba(255,' + (120 + Math.random() * 80 | 0) + ',40,' + Math.max(0, e.y / H) + ')'; x.fillRect(e.x, e.y, e.s * 2, e.s * 2); });
    x.globalCompositeOperation = 'source-over'; embers = embers.filter(function (e) { return e.y > -10; });
    requestAnimationFrame(loop);
  })();
}
function showSlots() {
  var box = $('tbox'), slots = loadSlots();
  box.innerHTML = '<div id="logo">龙城霸业</div><div id="sub">战 · 法 · 道　单机版</div>';
  var row = h('div', { cls: 'slots' });
  slots.forEach(function (s, i) {
    var el;
    if (s) {
      el = h('div', { cls: 'sl' }, '<div class="nm">' + s.name + '</div><div><span style="color:' + CLS[s.cls].c + '">' + CLS[s.cls].n + '</span>　' + (s.g ? '女' : '男') + '　<span style="color:#ffd860">Lv.' + s.lv + '</span></div><div class="small">' + (MAPS[s.map] ? MAPS[s.map].n : '') + '　' + Math.floor((s.play || 0) / 60) + ' 分钟</div>');
      var bt = h('div', { cls: 'row' }); var go = h('button', { cls: 'btn' }, '进入游戏'); tap(go, function () { begin(i, s); }); bt.appendChild(go);
      var del = h('button', { cls: 'btn red' }, '删除'); tap(del, function () { if (del.dataset.c) { var ss = loadSlots(); ss[i] = null; localStorage.setItem(SAVE_KEY, JSON.stringify(ss)); showSlots(); } else { del.dataset.c = 1; del.textContent = '确定删除？'; } }); bt.appendChild(del); el.appendChild(bt);
      tap(el, function () { begin(i, s); });
    } else { el = h('div', { cls: 'sl empty' }, '＋ 创建角色'); tap(el, function () { showCreate(i); }); }
    row.appendChild(el);
  });
  box.appendChild(row);
  box.appendChild(h('div', { cls: 'small', style: 'text-align:center;max-width:520px' }, '原创单机作品，画面、音乐与音效均由程序实时生成。存档保存在本机。建议横屏游玩。'));
}
var NAMES1 = ['逍遥', '傲天', '无痕', '寒霜', '烈焰', '孤影', '青锋', '紫电', '流云', '战魂', '天狼', '玄冥', '月影', '风行', '霸刀', '灵犀'], NAMES2 = ['子', '客', '君', '侠', '少', '郎', '儿', '尘', '翼', '辰'];
function showCreate(slot) {
  var box = $('tbox'), sel = { cls: 'war', g: 0 }, desc = { war: '近身搏杀，血厚攻高。<br>烈焰剑法 · 半月斩', mage: '远程法术，伤害惊人。<br>雷电 · 冰霜咆哮 · 魔法盾', tao: '召唤灵兽，治疗施毒。<br>灵魂火符 · 召唤灵兽' };
  box.innerHTML = '<div id="logo" style="font-size:min(10vw,48px)">创建角色</div>';
  var cls = h('div', { cls: 'cls' }), cards = {}, prev = {};
  ['war', 'mage', 'tao'].forEach(function (k) { var cc = h('div', { cls: 'cc' }), cv = mkCanvas(220, 220); cc.appendChild(cv); cc.appendChild(h('div', { cls: 't', style: 'color:' + CLS[k].c }, CLS[k].n)); cc.appendChild(h('div', { cls: 'd' }, desc[k])); tap(cc, function () { sel.cls = k; upd(); }); cls.appendChild(cc); cards[k] = cc; prev[k] = cv; });
  box.appendChild(cls);
  var gr = h('div', { cls: 'row' }), gb = [h('button', { cls: 'btn' }, '男'), h('button', { cls: 'btn' }, '女')]; gb.forEach(function (b, i) { tap(b, function () { sel.g = i; upd(); }); gr.appendChild(b); }); box.appendChild(gr);
  var inp = h('input', { cls: 'nm', maxlength: 8, placeholder: '角色名' }); inp.value = NAMES1[Math.random() * NAMES1.length | 0] + NAMES2[Math.random() * NAMES2.length | 0]; box.appendChild(inp);
  var row = h('div', { cls: 'row' }), back = h('button', { cls: 'btn' }, '返回'), ok = h('button', { cls: 'btn', style: 'font-size:17px;padding:8px 26px;border-color:#ffd040' }, '开始游戏');
  tap(back, showSlots); tap(ok, function () { var nm = inp.value.trim() || '无名侠客'; var c = newChar(nm.slice(0, 8), sel.cls, sel.g); var ss = loadSlots(); ss[slot] = c; localStorage.setItem(SAVE_KEY, JSON.stringify(ss)); begin(slot, c); });
  row.appendChild(back); row.appendChild(ok); box.appendChild(row);
  var weap = { war: 'qingtongjian', mage: 'xuanmuzhang', tao: 'yinlinjian' }, arm = { war: 'zhongkai', mage: 'mofapao', tao: 'linghunpao' };
  var t0 = performance.now();
  function draw() { if (!TITLE.on || !cards.war.isConnected) return; var t = (performance.now() - t0) / 1000; ['war', 'mage', 'tao'].forEach(function (k) { var x = prev[k].getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, 220, 220); var g = x.createRadialGradient(110, 170, 5, 110, 150, 110); g.addColorStop(0, sel.cls === k ? 'rgba(255,160,60,.35)' : 'rgba(255,160,60,.1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 220, 220); x.translate(110, 196); x.scale(3, 3); var A = ITEMS[arm[k]], W = ITEMS[weap[k]]; var ph = (t * .8) % 2; GFX.hum(x, { dir: 3, t: t, look: A.look, robe: A.robe, weapon: W, gender: sel.g, hair: sel.g ? '#3a1a12' : '#1a120c', skin: '#f0c8a0', moving: false, atk: sel.cls === k && k !== 'mage' && ph < 1 ? ph : -1, cast: sel.cls === k && k === 'mage' && ph < 1 ? ph : -1 }); }); requestAnimationFrame(draw); }
  function upd() { for (var k in cards) cards[k].classList.toggle('on', sel.cls === k); gb.forEach(function (b, i) { b.style.borderColor = sel.g === i ? '#ffd040' : ''; b.style.color = sel.g === i ? '#ffe070' : ''; }); }
  upd(); draw();
}
function begin(slot, c) {
  SND.unlock(); TITLE.on = false; $('title').classList.add('hide'); $('hud').classList.remove('hide');
  startGame(slot, c); UI.hudDirty = true; checkRot();
  if (!G.loopOn) { G.loopOn = true; G.last = performance.now(); requestAnimationFrame(frame); }
}
function frame(now) {
  var dt = Math.min(.05, (now - G.last) / 1000); G.last = now;
  var t0 = performance.now();
  if (G.mouseHold && !G.player.busy() && !G.player.dead) mouseMove(G.mouseHold.x, G.mouseHold.y, true);
  if (!G.paused && G.player) updateWorld(dt);
  if (G.player) { render(dt); UI.update(); }
  var ms = performance.now() - t0; RD.frameMs.push(ms); if (RD.frameMs.length > 120) RD.frameMs.shift();
  requestAnimationFrame(frame);
}
/* --------- pointer input on the world --------- */
function pickEnt(wx, wy) {
  var best = null, bd = 1e9, ents = G.map.mons.concat(G.map.npcs || []);
  ents.forEach(function (e) { if (e.dead) return; var s = (e.T && e.T.o && e.T.o.s) || 1, dx = wx - e.px(), dy = wy - e.py(), hh = entHeight(e); if (Math.abs(dx) < 20 * s + 6 && dy < 10 && dy > -hh - 6) { var d = Math.abs(dx) + Math.abs(dy + hh / 2) * .5; if (d < bd) { bd = d; best = e; } } });
  return best;
}
function worldClick(sx, sy, shift) {
  var p = G.player; if (p.dead) return; var w = worldFromScreen(sx, sy), e = pickEnt(w.x, w.y);
  if (e && e.kind === 'npc') { if (cheb(e, p) <= 2) UI.npc(e); else p.intent = { type: 'move', x: e.x, y: e.y, adj: true, npc: e }; return; }
  if (e && isEnemy(p, e)) { G.target = e; if (G.map.def.safe) return; p.intent = { type: 'attack', tgt: e }; return; }
  var tx = Math.floor(w.x / TW), ty = Math.floor(w.y / TH);
  if (shift) { var d = dirOf(tx - p.x, ty - p.y); p.dir = d; var m = monAt(p.x + DIRS[d][0], p.y + DIRS[d][1]); if (m && isEnemy(p, m)) meleeAttack(p, m); else { SND.play('swing'); p.act = { type: 'atk', t: 0, dur: .58, hitAt: .45, fn: null }; } return; }
  if (!G.map.inb(tx, ty)) return; p.intent = { type: 'move', x: tx, y: ty, adj: !G.map.walk(tx, ty) };
  G.clickFx = { x: tx, y: ty, t: G.t };
  G.fx.push({ t: 0, upd: function (dt) { this.t += dt; return this.t < .4; }, draw: function (c) { var k = this.t / .4; c.strokeStyle = 'rgba(255,230,140,' + (1 - k) + ')'; c.lineWidth = 2; c.beginPath(); c.ellipse(tx * TW + TW / 2, ty * TH + TH / 2, 6 + k * 14, (6 + k * 14) * .5, 0, 0, 7); c.stroke(); } });
}
function mouseMove(sx, sy) { var p = G.player, w = worldFromScreen(sx, sy), tx = Math.floor(w.x / TW), ty = Math.floor(w.y / TH); if (tx === p.x && ty === p.y) return; var d = dirOf(tx - p.x, ty - p.y); if (Math.max(Math.abs(tx - p.x), Math.abs(ty - p.y)) <= 1 || !p.intent || p.intent.type === 'move') { p.intent = null; if (!step(p, d, .24)) { if (!step(p, (d + 1) % 8, .24)) step(p, (d + 7) % 8, .24); } } }
function inputInit() {
  var cv = RD.cv;
  cv.addEventListener('touchstart', function (ev) { ev.preventDefault(); SND.unlock(); UI.tipClose(); var t = ev.changedTouches[0]; worldClick(t.clientX, t.clientY); }, { passive: false });
  cv.addEventListener('mousedown', function (ev) { if (UI.touch && ev.sourceCapabilities && ev.sourceCapabilities.firesTouchEvents) return; SND.unlock(); UI.tipClose(); worldClick(ev.clientX, ev.clientY, ev.shiftKey); var w = worldFromScreen(ev.clientX, ev.clientY), e = pickEnt(w.x, w.y); if (!e && !ev.shiftKey) G.mouseHold = { x: ev.clientX, y: ev.clientY, t: performance.now() }; });
  cv.addEventListener('mousemove', function (ev) { if (G.mouseHold) { G.mouseHold.x = ev.clientX; G.mouseHold.y = ev.clientY; } });
  addEventListener('mouseup', function () { if (G.mouseHold && performance.now() - G.mouseHold.t < 250) { G.mouseHold = null; return; } if (G.mouseHold) { G.mouseHold = null; G.player.intent = null; } });
  cv.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
  var keys = {};
  addEventListener('keydown', function (ev) {
    if (TITLE.on || !G.player) return; if (ev.target.tagName === 'INPUT') return; SND.unlock();
    var k = ev.key; keys[k.toLowerCase()] = true;
    if (/^F[1-8]$/.test(k)) { ev.preventDefault(); UI.hotUse(+k.slice(1) - 1); }
    else if (k === '1' || k === '2') useBelt(+k - 1);
    else if (k === ' ') { ev.preventDefault(); UI.attackBtn(); }
    else if (k === 'Tab' || k === 'z' || k === 'Z') { ev.preventDefault(); UI.toggleAuto(); }
    else if (k === 'b' || k === 'B' || k === 'i' || k === 'I') UI.cur === 'bag' ? UI.close() : UI.open('bag');
    else if (k === 'c' || k === 'C') UI.cur === 'char' ? UI.close() : UI.open('char');
    else if (k === 'k' || k === 'K') UI.cur === 'skills' ? UI.close() : UI.open('skills');
    else if (k === 'm' || k === 'M') UI.cur === 'map' ? UI.close() : UI.open('map');
    else if (k === 'Escape') UI.close();
    else if (k === 'e' || k === 'E') UI.pickNear();
    updKeyDir();
  });
  addEventListener('keyup', function (ev) { keys[ev.key.toLowerCase()] = false; updKeyDir(); });
  function updKeyDir() { var dx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0), dy = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0); G.keyDir = dx || dy ? dirOf(dx, dy) : null; }
  addEventListener('resize', function () { resize(); checkRot(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) { saveGame(); } else if (SND.ctx && SND.ctx.state !== 'running') SND.ctx.resume(); });
  addEventListener('pagehide', saveGame);
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
}
function checkRot() {
  var r = $('rot'); if (!r) return;
  if (UI.touch && innerHeight > innerWidth && !G.rotOk && !TITLE.on) { if (r.classList.contains('hide')) { clearTimeout(checkRot.t); checkRot.t = setTimeout(function () { G.rotOk = true; checkRot(); }, 6000); } r.classList.remove('hide'); } else r.classList.add('hide');
}
window.addEventListener('load', function () {
  RD.cv = $('cv'); RD.c = RD.cv.getContext('2d'); resize(); UI.init(); inputInit(); titleBg(); showSlots();
  tap($('rot'), function () { G.rotOk = true; checkRot(); });
  document.addEventListener('touchstart', function () { SND.unlock(); }, { passive: true });
  document.addEventListener('click', function () { SND.unlock(); });
  if ('serviceWorker' in navigator && !G.debug) navigator.serviceWorker.register('sw.js').catch(function () {});
  if (G.debug) window.MIR = { G: G, RD: RD, step: function (sec) { var n = Math.round(sec * 30); for (var i = 0; i < n; i++) { updateWorld(1 / 30); if (G.mouseHold) {} } }, begin: begin, newChar: newChar, enterMap: enterMap, learn: learn, gainExp: gainExp, mkInst: mkInst, bagAdd: bagAdd, recalc: recalc, useSkill: useSkill, UI: UI, makeMon: makeMon };
});
