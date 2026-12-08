'use strict';
var $ = function (id) { return document.getElementById(id); };
function h(tag, attrs, html) { var e = document.createElement(tag); for (var k in attrs || {}) { if (k === 'cls') e.className = attrs[k]; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]); else e.setAttribute(k, attrs[k]); } if (html !== undefined) e.innerHTML = html; return e; }
function tap(el, fn) { el.addEventListener('click', function (ev) { ev.stopPropagation(); SND.play('click'); fn(ev); }); return el; }
function sellPrice(inst) { var it = ITEMS[inst.id], pl = 0; for (var k in inst.plus || {}) pl += inst.plus[k]; return Math.max(1, Math.round(it.price * (it.type === 'equip' ? .2 : .3) * (1 + pl * .3))) * (inst.n || 1); }
var UI = {
  barH: 58, logDirty: true, bagDirty: true, hudDirty: true, skDirty: true, hotDirty: true, cur: null, touch: false,
  init: function () {
    this.touch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
    document.body.classList.add(this.touch ? 'touch' : 'desk');
    var hud = $('hud');
    hud.innerHTML = '<div id="buffs"></div><div id="tgt" class="hide"><div id="tgtn"></div><div class="hp"><div id="tgthp"></div></div></div>' +
      '<div id="mini"><canvas id="minicv"></canvas><div id="mname"></div></div><div id="log"></div><div id="toast"></div>' +
      '<div id="joy"><div id="jbase"></div><div id="jknob"></div></div>' +
      '<div id="acts"><div class="ab" id="atk">攻击</div></div>' +
      '<div id="bar"><div id="expbar"><div id="expfill"></div><div id="exptxt"></div></div><div id="lvbox"></div><div id="hotbar"></div><div id="belt"></div><div id="menu"></div></div>' +
      '<canvas id="orb" width="160" height="160"></canvas>';
    // skill buttons on two arcs around the attack button
    var acts = $('acts'); this.skb = [];
    var P = [[97, 24], [72, 75], [20, 97], [155, 41], [124, 107], [65, 149]];
    for (var i = 0; i < 6; i++) { var b = h('div', { cls: 'ab sk' }); b.style.right = P[i][0] + 'px'; b.style.bottom = P[i][1] + 'px'; acts.appendChild(b); this.skb.push(b); (function (i) { UI.press(b, function () { UI.hotUse(i); }); })(i); }
    var ab = h('div', { cls: 'ab', id: 'autob' }, '挂机'); ab.style.right = '218px'; ab.style.bottom = '0px'; acts.appendChild(ab); tap(ab, function () { UI.toggleAuto(); });
    var pb = h('div', { cls: 'ab', id: 'pickb' }, '拾取'); pb.style.right = '218px'; pb.style.bottom = '54px'; acts.appendChild(pb); tap(pb, function () { UI.pickNear(); });
    this.press($('atk'), function () { UI.attackBtn(); }, function () { G.atkHold = false; });
    // hotbar (desktop)
    var hb = $('hotbar'); this.hs = [];
    for (i = 0; i < 8; i++) { var s = h('div', { cls: 'slot' }); hb.appendChild(s); this.hs.push(s); (function (i) { tap(s, function () { UI.hotUse(i); }); })(i); }
    var bt = $('belt'); this.bs = [];
    for (i = 0; i < 2; i++) { var s2 = h('div', { cls: 'slot' }); bt.appendChild(s2); this.bs.push(s2); (function (i) { tap(s2, function () { useBelt(i); }); })(i); }
    var menu = $('menu');
    [['角色', 'char'], ['包裹', 'bag'], ['技能', 'skills'], ['地图', 'map'], ['设置', 'set']].forEach(function (m) { var b = h('button', { cls: 'mb' + (m[1] === 'map' ? ' mapb' : '') }, m[0]); tap(b, function () { UI.shopCtx = null; UI.storeCtx = null; UI.open(m[1]); }); menu.appendChild(b); });
    tap($('mini'), function () { UI.open('map'); });
    this.orb = $('orb').getContext('2d');
    this.joyInit();
  },
  press: function (el, down, up) {
    var start = function (ev) { ev.preventDefault(); ev.stopPropagation(); SND.unlock(); el.classList.add('pressed'); down(); };
    var end = function (ev) { el.classList.remove('pressed'); if (up) up(); };
    el.addEventListener('touchstart', start, { passive: false }); el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
    el.addEventListener('mousedown', function (ev) { if (UI.touch) return; start(ev); }); el.addEventListener('mouseup', end);
  },
  joyInit: function () {
    var z = $('joy'), base = $('jbase'), knob = $('jknob'), id = null, ox = 0, oy = 0;
    z.addEventListener('touchstart', function (ev) { ev.preventDefault(); SND.unlock(); if (id !== null) return; var t = ev.changedTouches[0], r = z.getBoundingClientRect(); id = t.identifier; ox = t.clientX - r.left; oy = t.clientY - r.top; base.style.display = knob.style.display = 'block'; base.style.left = (ox - 60) + 'px'; base.style.top = (oy - 60) + 'px'; knob.style.left = (ox - 27) + 'px'; knob.style.top = (oy - 27) + 'px'; G.joy = { dir: 4, mag: 0 }; }, { passive: false });
    z.addEventListener('touchmove', function (ev) { ev.preventDefault(); for (var i = 0; i < ev.changedTouches.length; i++) { var t = ev.changedTouches[i]; if (t.identifier !== id) continue; var r = z.getBoundingClientRect(), dx = t.clientX - r.left - ox, dy = t.clientY - r.top - oy, d = Math.hypot(dx, dy), m = Math.min(d, 50); var kx = d ? dx / d * m : 0, ky = d ? dy / d * m : 0; knob.style.left = (ox + kx - 27) + 'px'; knob.style.top = (oy + ky - 27) + 'px'; var a = Math.atan2(dy, dx); var oct = Math.round(a / (Math.PI / 4)); var dir = [2, 3, 4, 5, 6, 7, 0, 1][(oct + 8) % 8]; G.joy = { dir: dir, mag: m / 50 }; } }, { passive: false });
    var end = function (ev) { for (var i = 0; i < ev.changedTouches.length; i++) if (ev.changedTouches[i].identifier === id) { id = null; base.style.display = knob.style.display = 'none'; G.joy = null; } };
    z.addEventListener('touchend', end); z.addEventListener('touchcancel', end);
  },
  toggleAuto: function () { if (G.map.def.safe && !G.auto) { UI.toast('城内无法挂机，出城后再开启'); return; } G.auto = !G.auto; G.player.intent = null; this.hotDirty = true; addLog(G.auto ? '开启挂机：自动寻怪、攻击、拾取' : '关闭挂机', '#a0ffa0'); },
  pickNear: function () { var p = G.player, best = null, bd = 7; G.map.items.forEach(function (g) { var d = Math.max(Math.abs(g.x - p.x), Math.abs(g.y - p.y)); if (d < bd) { bd = d; best = g; } }); if (!best) { UI.toast('附近没有物品'); return; } if (best.x === p.x && best.y === p.y) pickupAt(p.x, p.y); else p.intent = { type: 'move', x: best.x, y: best.y }; },
  attackBtn: function () {
    var p = G.player; if (p.dead) return; if (G.map.def.safe) { var npc = UI.nearNpc(3); if (npc) { UI.npc(npc); return; } UI.toast('城内不能攻击'); return; }
    var t = G.target && !G.target.dead && isEnemy(p, G.target) && cheb(p, G.target) <= 10 ? G.target : nearestEnemy(p, 10);
    if (!t) { UI.toast('附近没有怪物'); return; } G.target = t; p.intent = { type: 'attack', tgt: t };
  },
  nearNpc: function (r) { var p = G.player, best = null, bd = r + 1; (G.map.npcs || []).forEach(function (n) { var d = cheb(n, p); if (d < bd) { bd = d; best = n; } }); return best; },
  hotUse: function (i) { var id = G.player.c.hot[i]; if (!id) { UI.open('skills'); return; } if (id === 'chongzhuang') { if (G.player.busy()) G.player.queued = { dash: 1 }; else chongzhuang(); return; } useSkill(id); },
  toast: function (s, dur, cls) { var t = $('toast'); t.textContent = s; t.className = cls || ''; t.style.opacity = 1; clearTimeout(this.tt); this.tt = setTimeout(function () { t.style.opacity = 0; }, (dur || 1.4) * 1000); },
  onMap: function () { this.miniDirty = true; this.hotDirty = true; $('mname').textContent = G.map.def.n; var mc = $('minicv'); mc.width = 120; mc.height = 120; },
  update: function () {
    var p = G.player, c = p.c;
    // orb
    var o = this.orb, W = 160;
    var hr = clamp(p.hp / p.mhp, 0, 1), mr = clamp(p.mp / p.mmp, 0, 1);
    if (this._hr !== hr || this._mr !== mr || this.hudDirty) {
      this._hr = hr; this._mr = mr; o.clearRect(0, 0, W, W);
      o.save(); o.beginPath(); o.arc(80, 80, 70, 0, 7); o.clip(); o.fillStyle = '#100606'; o.fillRect(0, 0, W, W);
      var g = o.createLinearGradient(0, 10, 0, 150); g.addColorStop(0, '#ff6050'); g.addColorStop(1, '#6a0808'); o.fillStyle = g; o.fillRect(10, 150 - 140 * hr, 70, 140 * hr);
      var g2 = o.createLinearGradient(0, 10, 0, 150); g2.addColorStop(0, '#60a0ff'); g2.addColorStop(1, '#081a6a'); o.fillStyle = g2; o.fillRect(80, 150 - 140 * mr, 70, 140 * mr);
      o.fillStyle = 'rgba(0,0,0,.5)'; o.fillRect(79, 0, 2, W);
      var gl = o.createRadialGradient(60, 50, 4, 80, 80, 70); gl.addColorStop(0, 'rgba(255,255,255,.35)'); gl.addColorStop(.4, 'rgba(255,255,255,.05)'); gl.addColorStop(1, 'rgba(0,0,0,.5)'); o.fillStyle = gl; o.fillRect(0, 0, W, W); o.restore();
      o.strokeStyle = '#c8a060'; o.lineWidth = 6; o.beginPath(); o.arc(80, 80, 72, 0, 7); o.stroke(); o.strokeStyle = '#4a3018'; o.lineWidth = 2; o.beginPath(); o.arc(80, 80, 76, 0, 7); o.stroke();
    }
    var need = expNeed(c.lv), er = c.lv >= MAXLV ? 1 : c.exp / need;
    if (this._er !== er || this.hudDirty) { this._er = er; $('expfill').style.width = (er * 100).toFixed(1) + '%'; $('exptxt').textContent = c.lv >= MAXLV ? '已满级' : '经验 ' + c.exp + '/' + need + ' (' + (er * 100).toFixed(1) + '%)'; }
    var lvs = '<span class="lv">Lv.' + c.lv + '</span> ' + CLS[c.cls].n + ' <span class="gold">金' + c.gold + '</span><br><span class="hpt">' + Math.round(p.hp) + '/' + p.mhp + '</span> <span class="mpt">' + Math.round(p.mp) + '/' + p.mmp + '</span>';
    if (this._lvs !== lvs) { this._lvs = lvs; $('lvbox').innerHTML = lvs; }
    this.hudDirty = false;
    // hotbar + skill buttons
    for (var i = 0; i < 8; i++) this.slotSkill(this.hs[i], c.hot[i], 'F' + (i + 1), i);
    for (i = 0; i < 6; i++) this.slotSkill(this.skb[i], c.hot[i], '', i, 1);
    for (i = 0; i < 2; i++) { var bid = c.belt[i], s = this.bs[i], key = bid + ':' + bagCount(bid); if (s._k !== key) { s._k = key; s.innerHTML = '<span class="k">' + (i + 1) + '</span>'; if (bid) { s.appendChild(GFX.icon(ITEMS[bid], 34)); s.appendChild(h('span', { cls: 'n' }, bagCount(bid))); } } }
    if (this.hotDirty) { this.hotDirty = false; $('autob').classList.toggle('on', G.auto); }
    $('autob').classList.toggle('on', G.auto);
    // target
    var t = G.target, te = $('tgt');
    if (t && !t.dead) { te.classList.remove('hide'); var nm = t.name + ' Lv.' + t.L; if (te._n !== nm) { te._n = nm; $('tgtn').innerHTML = '<span style="color:' + (t.boss ? '#ff6050' : t.elite ? '#ffc040' : '#fff') + '">' + nm + '</span>'; } $('tgthp').style.width = (t.hp / t.mhp * 100) + '%'; } else te.classList.add('hide');
    // buffs
    var bs = []; var bn = { shield: '魔法盾', invis: '隐身', shensheng: '神圣', youling: '幽灵盾', poison: '中毒' }; for (var k in p.buffs) if (bn[k]) bs.push('<span>' + bn[k] + (p.buffs[k].until ? ' ' + Math.ceil(p.buffs[k].until - G.t) : '') + '</span>'); if (p.liehuo) bs.push('<span style="color:#ff9040;border-color:#ff6020">烈焰</span>'); if (G.auto) bs.push('<span style="color:#80ff80;border-color:#40a040">挂机中</span>');
    var bh = bs.join(''); if (this._bh !== bh) { this._bh = bh; $('buffs').innerHTML = bh; }
    // log
    if (this.logDirty) { this.logDirty = false; var L = G.log.slice(-6); $('log').innerHTML = L.map(function (l) { return '<div style="color:' + l.c + '">' + l.s + '</div>'; }).join(''); }
    // minimap (every few frames)
    this.mmT = (this.mmT || 0) + 1; if (this.mmT % 6 === 0) this.drawMini($('minicv'), 120, 30);
    if (this.cur && this.live[this.cur]) this.live[this.cur]();
  },
  slotSkill: function (el, id, key, i, big) {
    var c = G.player.c, S = id ? SKILLS[id] : null, on = S && S.toggle && c.sk[id] && c.sk[id].on, cd = id ? Math.max(0, (G.player.cd[id] || 0) - G.t) : 0, cdTot = S ? (S.cd || .6) : 1;
    var k = (id || '') + (on ? 1 : 0) + '|' + (cd > 0 ? Math.ceil(cd * 4) : 0) + '|' + (S && S.item ? bagCount(S.item === 'fu' ? 'fu' : 'dug') + bagCount(S.item === 'powder' ? 'dur' : '') : '');
    if (el._k === k) return; el._k = k;
    el.classList.toggle('on', !!on);
    if (!id) { el.innerHTML = big ? '<span style="opacity:.35;font-size:20px">+</span>' : '<span class="k">' + key + '</span>'; return; }
    var col = SKILL_ICON[S.cls];
    el.innerHTML = '<div class="skic" style="background:radial-gradient(circle at 40% 35%,' + shade(col, .25) + ',' + shade(col, -.5) + ')">' + S.n.slice(0, 2) + '</div>' + (key ? '<span class="k">' + key + '</span>' : '') + (S.item ? '<span class="n">' + (S.item === 'fu' ? bagCount('fu') : bagCount('dug') + bagCount('dur')) + '</span>' : '') + (cd > 0 ? '<div class="cdv" style="height:' + Math.min(100, cd / cdTot * 100) + '%"></div>' : '');
  },
  drawMini: function (cv, S, R) {
    var x = cv.getContext('2d'), map = G.map, p = G.player, mc = map.mini, s = 2;
    cv.width = S; cv.height = S; x.fillStyle = '#000'; x.fillRect(0, 0, S, S);
    var scale = S / (R * 2) / s * s, sx = (p.x - R) * s, sy = (p.y - R) * s;
    x.imageSmoothingEnabled = false; x.drawImage(mc, sx, sy, R * 2 * s, R * 2 * s, 0, 0, S, S);
    var k = S / (R * 2);
    map.portals.forEach(function (pt) { if (pt.hidden) return; x.fillStyle = '#60a0ff'; x.fillRect((pt.x - p.x + R) * k - 2, (pt.y - p.y + R) * k - 2, 4, 4); });
    map.mons.forEach(function (m) { if (m.dead) return; x.fillStyle = m.kind === 'pet' ? '#40c0ff' : m.boss ? '#ff00ff' : '#ff3030'; var sz = m.boss ? 4 : 2; x.fillRect((m.x - p.x + R) * k - sz / 2, (m.y - p.y + R) * k - sz / 2, sz, sz); });
    (map.npcs || []).forEach(function (n) { x.fillStyle = '#80ff60'; x.fillRect((n.x - p.x + R) * k - 1.5, (n.y - p.y + R) * k - 1.5, 3, 3); });
    x.fillStyle = '#fff'; x.fillRect(S / 2 - 2, S / 2 - 2, 4, 4);
    if (cv.id === 'minicv') { var mn = map.def.n + ' ' + p.x + ',' + p.y; if (this._mn !== mn) { this._mn = mn; $('mname').textContent = mn; } }
  },
  /* ---------- panels ---------- */
  live: {},
  close: function () { $('panel').classList.add('hide'); this.cur = null; this.tipClose(); this.shopCtx = null; G.paused = false; },
  win: function (title, body, w) {
    var P = $('panel'); P.innerHTML = ''; P.classList.remove('hide');
    var pw = h('div', { cls: 'pw' }); if (w) pw.style.width = w; pw.appendChild(h('div', { cls: 'ph' }, title)); var x = h('button', { cls: 'px' }, '✕'); tap(x, function () { UI.close(); }); pw.appendChild(x);
    var pb = h('div', { cls: 'pb' }); if (typeof body === 'string') pb.innerHTML = body; else pb.appendChild(body); pw.appendChild(pb); P.appendChild(pw);
    P.onclick = function (ev) { if (ev.target === P) UI.close(); }; return pb;
  },
  open: function (name, arg) { this.tipClose(); this.cur = name; this['p_' + name](arg); },
  p_bag: function () {
    var self = this, c = G.player.c, wrap = h('div');
    var top = h('div', { cls: 'row', style: 'justify-content:space-between;margin-bottom:6px;font-size:13px' }, '<span style="color:#ffd860">金币 ' + c.gold + '</span><span class="small">' + (this.shopCtx ? '点物品可出售' : this.storeCtx ? '点物品存入仓库' : '点物品查看/使用') + '</span>');
    wrap.appendChild(top); var g = h('div', { cls: 'grid' }); wrap.appendChild(g);
    for (var i = 0; i < BAGN; i++) { (function (i) { var inst = c.bag[i], cell = h('div', { cls: 'cell' }); if (inst) { self.fillCell(cell, inst); } tap(cell, function () { if (inst) self.tipItem(inst, { from: 'bag', idx: i }, cell); }); g.appendChild(cell); })(i); }
    this.win(this.storeCtx ? '包裹' : '包裹', wrap);
  },
  fillCell: function (cell, inst) { var it = ITEMS[inst.id]; cell.appendChild(GFX.icon(it, 36)); if (inst.n > 1) cell.appendChild(h('span', { cls: 'n' }, inst.n)); var col = itemColor(inst); if (col === '#50a8ff' || col === '#d070ff') cell.classList.add('pl'); if (col === '#ff9050') cell.classList.add('rr'); if (col === '#ffb020') cell.classList.add('ep'); },
  p_char: function () {
    var self = this, p = G.player, c = p.c, s = p.st, wrap = h('div', { cls: 'row' });
    var eq = h('div', { cls: 'eqwrap' }), lay = { weapon: [1, 1], armor: [3, 1], helmet: [1, 3], neck: [2, 3], brac1: [3, 3], brac2: [4, 3], ring1: [2, 1], ring2: [4, 1] };
    var pv = mkCanvas(240, 300); pv.style.cssText = 'grid-column:2;grid-row:1/5;width:120px;height:150px'; eq.appendChild(pv);
    var px = pv.getContext('2d'); px.translate(120, 250); px.scale(3.4, 3.4); var o = humOpts(p); o.dir = 4; o.moving = false; o.atk = -1; o.cast = -1; GFX.hum(px, o);
    SLOTS.forEach(function (sl) { var cell = h('div', { cls: 'cell' }), L = lay[sl[0]]; cell.style.gridRow = L[0]; cell.style.gridColumn = L[1]; var inst = c.eq[sl[0]]; if (inst) self.fillCell(cell, inst); else cell.appendChild(h('span', { cls: 'small' }, sl[1])); tap(cell, function () { if (inst) self.tipItem(inst, { from: 'eq', slot: sl[0] }, cell); }); eq.appendChild(cell); });
    wrap.appendChild(eq);
    var r = function (a) { return a[0] + '-' + a[1]; };
    var st = '<div class="stats"><div style="font-size:15px;color:#ffe8b8">' + c.name + '　<span style="color:' + CLS[c.cls].c + '">' + CLS[c.cls].n + '</span>　Lv.' + c.lv + '</div>' +
      '<b>生命</b>' + Math.round(p.hp) + '/' + p.mhp + '<br><b>魔法</b>' + Math.round(p.mp) + '/' + p.mmp + '<br><b>攻击</b>' + r(s.dc) + '<br><b>魔法</b>' + r(s.mc) + '<br><b>道术</b>' + r(s.sc) + '<br><b>防御</b>' + r(s.ac) + '<br><b>魔防</b>' + r(s.mac) + '<br><b>准确</b>' + s.acc + '　<b>敏捷</b>' + s.agi + (s.luck ? '<br><b>幸运</b>' + s.luck : '') +
      '<br><b>经验</b>' + (c.lv >= MAXLV ? '满级' : c.exp + '/' + expNeed(c.lv)) + (p.sets.length ? '<br><span style="color:#ff9a50">套装：' + p.sets.map(function (k) { return SETS[k].n; }).join('、') + '（已激活）</span>' : '') + '<br><span class="small">游戏时间 ' + Math.floor(c.play / 3600) + '小时' + Math.floor(c.play % 3600 / 60) + '分</span></div>';
    wrap.appendChild(h('div', {}, st));
    this.win('角色', wrap);
  },
  p_skills: function () {
    var self = this, c = G.player.c, wrap = h('div', { cls: 'skl' });
    wrap.appendChild(h('div', { cls: 'small' }, '技能书在城中书院购买，部分高级技能书只能从怪物身上获得。技能越用越熟练（0-3级）。点技能可放到快捷键。'));
    var list = Object.keys(SKILLS).filter(function (k) { return SKILLS[k].cls === c.cls; }).sort(function (a, b) { return SKILLS[a].lv - SKILLS[b].lv; });
    list.forEach(function (id) {
      var S = SKILLS[id], s = c.sk[id], row = h('div', { cls: 'skr' }), col = SKILL_ICON[S.cls];
      row.appendChild(h('div', { cls: 'ic skic', style: 'background:radial-gradient(circle at 40% 35%,' + shade(col, .25) + ',' + shade(col, -.5) + ');' + (s ? '' : 'filter:grayscale(1) brightness(.6)') }, S.n.slice(0, 2)));
      var need = s && s.lv < 3 ? skillTrainNeed(id, s.lv) : 0;
      row.appendChild(h('div', { cls: 'd' }, '<b>' + S.n + '</b> ' + (s ? '<span style="color:#80d0ff">' + s.lv + '级</span>' + (S.toggle ? (s.on ? ' <span style="color:#80ff80">[开]</span>' : ' <span style="color:#a08060">[关]</span>') : '') : '<span style="color:' + (c.lv >= S.lv ? '#ffd060' : '#a08060') + '">需要' + S.lv + '级' + (ITEMS['book_' + id].rare ? '·稀有书' : '') + '</span>') + (S.mp ? ' 耗魔' + S.mp : '') + '<br>' + S.d + (s && s.lv < 3 ? '<div class="prog"><div style="width:' + Math.min(100, s.pts / need * 100) + '%"></div></div>' : '')));
      if (s && !S.passive) { var hk = c.hot.indexOf(id); var b = h('button', { cls: 'btn' }, hk >= 0 ? 'F' + (hk + 1) : '设快捷'); tap(b, function () { self.pickHot(id); }); row.appendChild(b); if (S.toggle) { var tb = h('button', { cls: 'btn' }, s.on ? '关闭' : '开启'); tap(tb, function () { s.on = !s.on; UI.hotDirty = true; self.open('skills'); }); row.appendChild(tb); } }
      wrap.appendChild(row);
    });
    this.win('技能', wrap);
  },
  pickHot: function (id) {
    var self = this, c = G.player.c, wrap = h('div'); wrap.appendChild(h('div', { style: 'margin-bottom:8px' }, '把【' + SKILLS[id].n + '】放到哪个位置？' + (this.touch ? '（手机上前 6 个显示在攻击键旁）' : '')));
    var row = h('div', { cls: 'row' }); for (var i = 0; i < 8; i++) { (function (i) { var cur = c.hot[i]; var b = h('button', { cls: 'btn' }, 'F' + (i + 1) + (cur ? '<br><span class="small">' + SKILLS[cur].n + '</span>' : '<br><span class="small">空</span>')); tap(b, function () { var old = c.hot.indexOf(id); if (old >= 0) c.hot[old] = c.hot[i]; c.hot[i] = id; UI.hotDirty = true; self.open('skills'); }); row.appendChild(b); })(i); }
    var clr = h('button', { cls: 'btn red' }, '移除'); tap(clr, function () { var old = c.hot.indexOf(id); if (old >= 0) c.hot[old] = null; self.open('skills'); }); row.appendChild(clr);
    wrap.appendChild(row); this.win('设置快捷键', wrap);
  },
  p_map: function () {
    var map = G.map, wrap = h('div', { style: 'text-align:center' }), cv = mkCanvas(map.w * 4, map.h * 4); cv.style.cssText = 'width:min(80vw,64vh);height:auto;image-rendering:pixelated;border:1px solid #5a4424';
    var x = cv.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(map.mini, 0, 0, cv.width, cv.height);
    map.portals.forEach(function (pt) { if (pt.hidden) return; x.fillStyle = '#60a0ff'; x.fillRect(pt.x * 4 - 3, pt.y * 4 - 3, 10, 10); x.font = '12px sans-serif'; x.fillStyle = '#fff'; x.fillText(pt.label, pt.x * 4 + 8, pt.y * 4 + 4); });
    (map.npcs || []).forEach(function (n) { x.fillStyle = '#80ff60'; x.fillRect(n.x * 4, n.y * 4, 5, 5); x.font = '11px sans-serif'; x.fillText(n.sign || '', n.x * 4 + 6, n.y * 4 + 5); });
    if (map.bossPos) { x.fillStyle = '#ff40ff'; x.beginPath(); x.arc(map.bossPos.x * 4, map.bossPos.y * 4, 6, 0, 7); x.fill(); }
    x.fillStyle = '#fff'; x.beginPath(); x.arc(G.player.x * 4 + 2, G.player.y * 4 + 2, 5, 0, 7); x.fill(); x.strokeStyle = '#000'; x.stroke();
    wrap.appendChild(cv); wrap.appendChild(h('div', { cls: 'small', style: 'margin-top:6px' }, '白点：你　蓝：传送点　绿：NPC' + (map.bossPos ? '　紫：首领巢穴' : '') + (map.def.lv ? '　建议等级 ' + map.def.lv[0] + '-' + map.def.lv[1] : '')));
    this.win(map.def.n, wrap);
  },
  p_set: function () {
    var c = G.player.c, s = c.set, self = this, wrap = h('div', { style: 'min-width:280px' });
    var tg = function (label, key, fn) { var b = h('button', { cls: 'btn' }, label + '：' + (s[key] !== 0 ? '开' : '关')); tap(b, function () { s[key] = s[key] !== 0 ? 0 : 1; fn && fn(); self.open('set'); }); wrap.appendChild(b); };
    tg('音效', 'sound', function () { SND.setOn(s.sound !== 0); }); tg('背景音乐', 'music', function () { SND.musicOn = s.music !== 0; if (SND.musG) SND.musG.gain.value = SND.musicOn ? .32 : 0; });
    tg('自动吃药', 'autoPot'); tg('挂机自动拾取', 'pick');
    var hp = h('div', { style: 'margin:8px 0' }, '生命低于 '); [30, 45, 60, 75].forEach(function (v) { var b = h('button', { cls: 'btn' + (s.hpPct === v ? '' : ' dis') }, v + '%'); tap(b, function () { s.hpPct = v; self.open('set'); }); hp.appendChild(b); }); hp.appendChild(document.createTextNode(' 时吃红药')); wrap.appendChild(hp);
    var mp = h('div', { style: 'margin:8px 0' }, '魔法低于 '); [15, 25, 40].forEach(function (v) { var b = h('button', { cls: 'btn' + (s.mpPct === v ? '' : ' dis') }, v + '%'); tap(b, function () { s.mpPct = v; self.open('set'); }); mp.appendChild(b); }); mp.appendChild(document.createTextNode(' 时吃蓝药')); wrap.appendChild(mp);
    var bl = h('div', { style: 'margin:8px 0' }, '药品快捷栏：'); [0, 1].forEach(function (i) { var b = h('button', { cls: 'btn' }, (i + 1) + '：' + (c.belt[i] ? ITEMS[c.belt[i]].n : '空')); tap(b, function () { var opts = ['hp1', 'hp2', 'hp3', 'mp1', 'mp2', 'mp3', 'sun', 'sun2', 'huicheng', 'suiji']; var cur = opts.indexOf(c.belt[i]); c.belt[i] = opts[(cur + 1) % opts.length]; self.open('set'); }); bl.appendChild(b); }); wrap.appendChild(bl);
    var sv = h('button', { cls: 'btn' }, '保存游戏'); tap(sv, function () { saveGame(); UI.toast('已保存'); }); wrap.appendChild(sv);
    var q = h('button', { cls: 'btn red' }, '保存并返回选人'); tap(q, function () { saveGame(); location.reload(); }); wrap.appendChild(q);
    wrap.appendChild(h('div', { cls: 'small', style: 'margin-top:10px;line-height:16px' }, (this.touch ? '操作：左半屏拖动=移动；点地面=走过去；点怪=攻击；点NPC=对话。' : '操作：左键点地面移动/点怪攻击/点NPC对话；按住左键持续走；WASD/方向键移动；空格攻击；F1-F8 技能；1/2 药品；Z 或 Tab 挂机；B 包裹 C 角色 K 技能 M 地图；Shift+点击原地攻击。') + '<br>本游戏为原创单机作品，画面与音效均由程序实时生成。存档保存在本机浏览器中。'));
    wrap.appendChild(h('div', { cls: 'small', style: 'margin-top:8px;line-height:16px;color:#a89878' }, '《龙城霸业》原创单机作品：所有画面、音效与音乐均由程序实时生成，未使用任何第三方游戏素材。存档保存在本机浏览器中。'));
    this.win('设置', wrap);
  },
  /* ---------- tooltips ---------- */
  tipClose: function () { var t = $('tip'); if (t) t.remove(); },
  tipItem: function (inst, ctx, anchor) {
    this.tipClose(); var it = ITEMS[inst.id], c = G.player.c, tip = h('div', { id: 'tip' }), self = this, lines = [];
    lines.push('<div class="tn" style="color:' + itemColor(inst) + '">' + it.n + (inst.n > 1 ? ' ×' + inst.n : '') + '</div>');
    if (it.type === 'equip') {
      lines.push('<span class="dim">' + { weapon: '武器', armor: '衣服', helmet: '头盔', neck: '项链', brac: '手镯', ring: '戒指' }[it.slot] + (it.cls ? ' · ' + CLS[it.cls].n + '专用' : '') + '</span>');
      var st = itemStats(inst); for (var k in st) { var v = st[k], pl = inst.plus && inst.plus[k]; lines.push((pl ? '<span class="plus">' : '') + STATN[k] + ' ' + (Array.isArray(v) ? v[0] + '-' + v[1] : '+' + v) + (pl ? ' (+' + pl + ')</span>' : '')); }
      lines.push('<span class="' + (c.lv < it.lv || (it.cls && it.cls !== c.cls) ? 'bad' : 'dim') + '">需要等级 ' + it.lv + '</span>');
      if (it.set) lines.push('<span class="set">【' + SETS[it.set].n + '套装】集齐 4 件：生命+' + SETS[it.set].b.hp + '，主属性+' + SETS[it.set].b.main.join('-') + '</span>');
    } else if (it.type === 'pot') lines.push((it.hp ? '恢复生命 ' + it.hp + ' ' : '') + (it.mp ? '恢复魔法 ' + it.mp : '') + (it.instant ? '（立即）' : '（持续）'));
    else if (it.type === 'book') { var S = SKILLS[it.skill]; lines.push('<span class="' + (S.cls !== c.cls || c.lv < S.lv ? 'bad' : 'dim') + '">' + CLS[S.cls].n + ' · 需要等级 ' + S.lv + '</span>'); lines.push(S.d); }
    else if (it.id === 'huicheng') lines.push('立即回到城中'); else if (it.id === 'suiji') lines.push('随机传送到本地图某处'); else if (it.type === 'fu') lines.push('道士施法消耗'); else if (it.type === 'powder') lines.push('施毒术消耗');
    if (ctx.price) lines.push('<span style="color:#ffd860">价格 ' + ctx.price + ' 金币</span>'); else if (ctx.from === 'bag' && this.shopCtx) lines.push('<span style="color:#ffd860">出售价 ' + sellPrice(inst) + '</span>');
    tip.innerHTML = lines.join('<br>');
    var btns = h('div', { style: 'margin-top:6px;display:flex;flex-wrap:wrap' });
    var B = function (label, fn, red) { var b = h('button', { cls: 'btn' + (red ? ' red' : '') }, label); tap(b, function () { fn(); }); btns.appendChild(b); };
    if (ctx.from === 'bag') {
      if (this.shopCtx) B('出售', function () { c.gold += sellPrice(inst); c.bag[ctx.idx] = null; SND.play('buy'); addLog('出售 ' + it.n + ' 获得 ' + sellPrice(inst) + ' 金币', '#ffd860'); self.open('shop', self.shopCtx); });
      else if (this.storeCtx) B('存入仓库', function () { if (c.store.filter(Boolean).length >= 48) { UI.toast('仓库已满'); return; } c.store.push(inst); c.bag[ctx.idx] = null; self.open('store'); });
      else {
        if (it.type === 'equip') B('装备', function () { self.equip(ctx.idx); });
        if (it.type === 'pot' || it.type === 'scroll') { B('使用', function () { self.close(); usePotion(it.id); }); if (it.type === 'pot') B('放入药品栏', function () { c.belt[c.belt[0] === it.id ? 1 : (it.mp && !it.hp ? 1 : 0)] = it.id; UI.toast('已放入药品栏'); self.tipClose(); }); }
        if (it.type === 'book') B('学习', function () { var err = learn(it.skill); if (err) { UI.toast(err); return; } c.bag[ctx.idx] = null; self.open('skills'); });
        B('丢弃', function () { G.map.items.push({ x: G.player.x, y: G.player.y, inst: inst, t: G.t }); c.bag[ctx.idx] = null; self.open('bag'); }, 1);
      }
    } else if (ctx.from === 'eq') { B('卸下', function () { if (bagFree() < 0) { UI.toast('包裹已满'); return; } c.bag[bagFree()] = inst; delete c.eq[ctx.slot]; recalc(G.player); SND.play('equip'); self.open('char'); }); }
    else if (ctx.from === 'store') B('取回', function () { if (bagFree() < 0) { UI.toast('包裹已满'); return; } bagAdd(inst); c.store.splice(ctx.idx, 1); self.open('store'); });
    else if (ctx.from === 'shop') { var mx = stackMax(it); B('购买', function () { self.buy(it.id, 1); }); if (mx > 1) { B('买 10', function () { self.buy(it.id, 10); }); if (it.bulk) B('买 50', function () { self.buy(it.id, 50); }); } }
    B('关闭', function () { self.tipClose(); });
    tip.appendChild(btns); document.body.appendChild(tip);
    var r = anchor.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
    var lx = r.right + 6; if (lx + tw > innerWidth - 4) lx = r.left - tw - 6; if (lx < 4) lx = Math.max(4, (innerWidth - tw) / 2);
    var ly = Math.min(Math.max(4, r.top - 20), innerHeight - th - 4); tip.style.left = lx + 'px'; tip.style.top = ly + 'px';
  },
  equip: function (idx) {
    var c = G.player.c, inst = c.bag[idx], it = ITEMS[inst.id];
    if (it.cls && it.cls !== c.cls) { UI.toast('职业不符'); return; } if (c.lv < it.lv) { UI.toast('等级不足（需要 ' + it.lv + ' 级）'); return; }
    var slot = it.slot; if (slot === 'brac') slot = !c.eq.brac1 ? 'brac1' : !c.eq.brac2 ? 'brac2' : 'brac1'; if (slot === 'ring') slot = !c.eq.ring1 ? 'ring1' : !c.eq.ring2 ? 'ring2' : 'ring1';
    var old = c.eq[slot]; c.eq[slot] = inst; c.bag[idx] = old || null; recalc(G.player); SND.play('equip'); addLog('装备了 ' + it.n, itemColor(inst)); this.open('bag');
  },
  buy: function (id, n) {
    var c = G.player.c, it = ITEMS[id], cost = it.price * n; if (c.gold < cost) { UI.toast('金币不足'); return; }
    var inst = mkInst(id); if (it.type === 'equip') inst = { id: id }; if (stackMax(it) > 1) inst.n = n;
    if (!bagAdd(inst)) return; c.gold -= cost; SND.play('buy'); addLog('购买 ' + it.n + (n > 1 ? ' ×' + n : '') + '，花费 ' + cost + ' 金币', '#ffd860'); UI.toast('购买成功  -' + cost + ' 金币'); this.tipClose(); UI.hudDirty = true;
    this.open('shop', this.shopCtx);
  },
  /* ---------- NPCs ---------- */
  npc: function (n) {
    var self = this; G.player.intent = null; faceTo(n, G.player);
    var wrap = h('div', { cls: 'dlg' }), greet = { drug: '客官受伤了吧？小店的药材都是上好货色。', weap: '好兵器配英雄，要什么随便挑！', arm: '护身的衣甲、头盔，这里都有。', jew: '项链、手镯、戒指，戴上便多几分本事。', book: '读书明理，武艺法术皆在书中。', store: '东西放我这儿，丢不了。', tele: '想去哪里？给些路费，我送你一程。' }[n.nid];
    wrap.appendChild(h('div', { style: 'margin-bottom:8px' }, greet));
    var row = h('div', { cls: 'row' });
    if (n.shop) { var b = h('button', { cls: 'btn' }, '购买'); tap(b, function () { self.open('shop', { id: n.shop, tab: 'buy' }); }); row.appendChild(b); var s = h('button', { cls: 'btn' }, '出售'); tap(s, function () { self.open('shop', { id: n.shop, tab: 'sell' }); }); row.appendChild(s); }
    if (n.store) { var st = h('button', { cls: 'btn' }, '打开仓库'); tap(st, function () { self.open('store'); }); row.appendChild(st); }
    if (n.tele) { TELE.forEach(function (t) { if (t[0] === G.map.id) return; var d = MAPS[t[0]]; var b2 = h('button', { cls: 'btn' }, d.n + (d.lv ? '<br><span class="small">' + d.lv[0] + '-' + d.lv[1] + '级</span>' : '') + '<br><span style="color:#ffd860;font-size:11px">' + t[1] + ' 金</span>'); tap(b2, function () { var c = G.player.c; if (c.gold < t[1]) { UI.toast('金币不足'); return; } c.gold -= t[1]; self.close(); SND.play('tele'); enterMap(t[0], MAPS[t[0]].safe ? 25 : undefined, MAPS[t[0]].safe ? 28 : undefined); }); row.appendChild(b2); }); }
    wrap.appendChild(row); this.win(n.n, wrap); this.cur = 'npc';
  },
  p_shop: function (ctx) {
    var self = this; this.shopCtx = ctx; var c = G.player.c, wrap = h('div', { cls: 'shopl' });
    var tabs = h('div', { cls: 'tabs' }); [['buy', '购买'], ['sell', '出售']].forEach(function (t) { var b = h('div', { cls: 'tab' + (ctx.tab === t[0] ? ' on' : '') }, t[1]); tap(b, function () { ctx.tab = t[0]; self.open('shop', ctx); }); tabs.appendChild(b); });
    tabs.appendChild(h('div', { style: 'margin-left:auto;color:#ffd860;font-size:13px;align-self:center' }, '金币 ' + c.gold)); wrap.appendChild(tabs);
    if (ctx.tab === 'buy') {
      SHOPS[ctx.id].slice().sort(function (a, b) { return (ITEMS[a].lv || 0) - (ITEMS[b].lv || 0) || ITEMS[a].price - ITEMS[b].price; }).forEach(function (id) {
        var it = ITEMS[id], row = h('div', { cls: 'si' }); row.appendChild(GFX.icon(it, 32)); var bad = (it.cls && it.cls !== c.cls) || (it.lv && it.lv > c.lv);
        row.appendChild(h('div', { cls: 'nm' }, '<span style="color:' + (bad ? '#a08868' : '#ffe8b8') + '">' + it.n + '</span>' + (it.lv > 1 ? ' <span class="small">' + it.lv + '级' + (it.cls ? ' ' + CLS[it.cls].n : '') + '</span>' : '')));
        row.appendChild(h('div', { cls: 'pr' }, it.price + ' 金')); tap(row, function () { self.tipItem({ id: id }, { from: 'shop', price: it.price }, row); }); wrap.appendChild(row);
      });
    } else {
      wrap.appendChild(h('div', { cls: 'small' }, '点包裹里的物品出售（按原价三成收购）')); var g = h('div', { cls: 'grid' }); wrap.appendChild(g);
      for (var i = 0; i < BAGN; i++) { (function (i) { var inst = c.bag[i], cell = h('div', { cls: 'cell' }); if (inst) self.fillCell(cell, inst); tap(cell, function () { if (inst) self.tipItem(inst, { from: 'bag', idx: i }, cell); }); g.appendChild(cell); })(i); }
      var junk = h('button', { cls: 'btn' }, '一键出售白色装备'); tap(junk, function () { var tot = 0; c.bag.forEach(function (b, i) { if (b && ITEMS[b.id].type === 'equip' && itemColor(b) === '#ffffff') { tot += sellPrice(b); c.bag[i] = null; } }); c.gold += tot; if (tot) { SND.play('buy'); addLog('出售普通装备获得 ' + tot + ' 金币', '#ffd860'); } self.open('shop', ctx); }); wrap.appendChild(junk);
    }
    var title = { drug: '药铺', weap: '兵器铺', arm: '衣甲铺', jew: '首饰铺', book: '书院' }[ctx.id.replace(/\d/, '')];
    this.win(title, wrap); this.cur = 'shop';
  },
  p_store: function () {
    var self = this, c = G.player.c, wrap = h('div'); this.storeCtx = 1;
    wrap.appendChild(h('div', { cls: 'small', style: 'margin-bottom:4px' }, '仓库（' + c.store.length + '/48）点物品取回')); var g = h('div', { cls: 'grid' }); wrap.appendChild(g);
    c.store.forEach(function (inst, i) { var cell = h('div', { cls: 'cell' }); self.fillCell(cell, inst); tap(cell, function () { self.tipItem(inst, { from: 'store', idx: i }, cell); }); g.appendChild(cell); });
    wrap.appendChild(h('div', { cls: 'small', style: 'margin:8px 0 4px' }, '包裹　点物品存入')); var g2 = h('div', { cls: 'grid' }); wrap.appendChild(g2);
    for (var i = 0; i < BAGN; i++) { (function (i) { var inst = c.bag[i], cell = h('div', { cls: 'cell' }); if (inst) self.fillCell(cell, inst); tap(cell, function () { if (inst) self.tipItem(inst, { from: 'bag', idx: i }, cell); }); g2.appendChild(cell); })(i); }
    this.win('仓库', wrap); this.cur = 'store';
    var oc = this.close; this.close = function () { UI.storeCtx = null; UI.close = oc; oc.call(UI); };
  },
  death: function (lose, lg) {
    var self = this, wrap = h('div', { cls: 'dlg', style: 'text-align:center' }, '<div style="font-size:22px;color:#ff5050;margin-bottom:6px">你阵亡了</div>损失经验 ' + lose + '，掉落金币 ' + lg + '<br><br>');
    var b = h('button', { cls: 'btn' }, '回城复活'); tap(b, function () { self.close(); revive(); }); wrap.appendChild(b);
    setTimeout(function () { self.win('阵亡', wrap); self.cur = 'death'; $('panel').onclick = null; $('panel').querySelector('.px').remove(); }, 900);
  }
};
UI.live.bag = function () { if (UI.bagDirty) { UI.bagDirty = false; } };
