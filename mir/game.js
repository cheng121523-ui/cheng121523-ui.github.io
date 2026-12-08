'use strict';
/* core game: entities, combat, skills, AI, loot, saving */
var G = { t: 0, ents: [], fx: [], texts: [], parts: [], log: [], maps: {}, nextId: 1, auto: false, joy: null, paused: false, debug: /[?&]debug=1/.test(location.search) };
var RND = Math.random;
function ri(a, b) { return a + Math.floor(RND() * (b - a + 1)); }
function roll(r, luck) { if (!r) return 0; if (luck > 0 && RND() < luck * 0.09) return r[1]; return ri(r[0], Math.max(r[0], r[1])); }
function cheb(a, b) { return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function addLog(s, c) { G.log.push({ s: s, c: c || '#e8e0c8', t: G.t }); if (G.log.length > 60) G.log.shift(); if (window.UI) UI.logDirty = true; }

/* ---------------- entities ---------------- */
function Ent(o) { for (var k in o) this[k] = o[k]; this.id = G.nextId++; this.fx = this.x; this.fy = this.y; this.mt = 1; this.md = .3; this.dir = this.dir || 4; this.act = null; this.wph = 0; this.buffs = {}; this.cd = {}; this.hitT = 0; this.born = G.t; }
Ent.prototype.rx = function () { return this.mt >= 1 ? this.x : this.fx + (this.x - this.fx) * this.mt; };
Ent.prototype.ry = function () { return this.mt >= 1 ? this.y : this.fy + (this.y - this.fy) * this.mt; };
Ent.prototype.px = function () { return this.rx() * TW + TW / 2; };
Ent.prototype.py = function () { return this.ry() * TH + TH / 2; };
Ent.prototype.busy = function () { return this.mt < 1 || this.act; };
function place(e, map, x, y) { if (e.onMap) map.occ[e.y * map.w + e.x] === e.id && (map.occ[e.y * map.w + e.x] = 0); var p = map.free(x, y) ? { x: x, y: y } : map.freeNear(x, y, 1, 8); e.x = e.fx = p.x; e.y = e.fy = p.y; e.mt = 1; map.occ[p.y * map.w + p.x] = e.id; e.onMap = true; }
function unplace(e, map) { if (map.occ[e.y * map.w + e.x] === e.id) map.occ[e.y * map.w + e.x] = 0; e.onMap = false; }
function canStep(map, e, d) { var X = e.x + DIRS[d][0], Y = e.y + DIRS[d][1]; if (!map.free(X, Y)) return false; if (d & 1 && (!map.walk(e.x + DIRS[d][0], e.y) || !map.walk(e.x, e.y + DIRS[d][1]))) return false; return true; }
function step(e, d, dur) { var map = G.map; if (!canStep(map, e, d)) return false; if (e.kind !== 'p' || G.auto) { if (map.portalAt(e.x + DIRS[d][0], e.y + DIRS[d][1])) return false; } map.occ[e.y * map.w + e.x] = 0; e.fx = e.x; e.fy = e.y; e.x += DIRS[d][0]; e.y += DIRS[d][1]; map.occ[e.y * map.w + e.x] = e.id; e.mt = 0; e.md = dur; e.dir = d; return true; }
function stepToward(e, tx, ty, dur) {
  var dx = tx - e.x, dy = ty - e.y; if (!dx && !dy) return false; var d0 = dirOf(dx, dy);
  var order = [0, 1, -1, 2, -2]; for (var i = 0; i < order.length; i++) { var d = (d0 + order[i] + 8) % 8; var nx = e.x + DIRS[d][0], ny = e.y + DIRS[d][1]; if (Math.max(Math.abs(tx - nx), Math.abs(ty - ny)) > Math.max(Math.abs(dx), Math.abs(dy)) && i > 2) continue; if (step(e, d, dur)) return true; }
  return false;
}
function faceTo(e, t) { if (t.x !== e.x || t.y !== e.y) e.dir = dirOf(t.x - e.x, t.y - e.y); }
function isEnemy(a, b) { if (!a || !b || b.dead || a.dead) return false; var ap = a.kind === 'p' || a.kind === 'pet', bp = b.kind === 'p' || b.kind === 'pet'; if (b.kind === 'npc' || a.kind === 'npc') return false; return ap !== bp; }

/* ---------------- player ---------------- */
function newChar(name, cls, gender) {
  var c = { v: 1, name: name, cls: cls, g: gender, lv: 1, exp: 0, gold: 200, map: 'town1', x: 25, y: 28, bag: [], store: [], eq: {}, sk: {}, hot: [null, null, null, null, null, null, null, null], belt: ['hp1', 'mp1'], set: { autoPot: 1, hpPct: 45, mpPct: 25, pick: 1, sound: 1, music: 1 }, boss: {}, play: 0, created: Date.now(), pets: [] };
  c.eq.weapon = { id: 'mujian' }; c.eq.armor = { id: 'bubuyi' };
  c.bag.push({ id: 'hp1', n: 10 }, { id: 'mp1', n: 6 }, { id: 'huicheng', n: 2 });
  if (cls === 'tao') c.bag.push({ id: 'fu', n: 30 });
  return c;
}
function makePlayer(c) {
  var p = new Ent({ kind: 'p', x: c.x, y: c.y, name: c.name, cls: c.cls, c: c });
  p.L = c.lv; recalc(p); p.hp = c.hp || p.mhp; p.mp = c.mp || p.mmp; p.atkN = 0; return p;
}
function itemStats(inst) { var it = ITEMS[inst.id], s = {}; for (var k in it.st) s[k] = Array.isArray(it.st[k]) ? it.st[k].slice() : it.st[k]; for (k in inst.plus || {}) { if (Array.isArray(s[k]) || ['dc', 'mc', 'sc', 'ac', 'mac'].indexOf(k) >= 0) { s[k] = s[k] || [0, 0]; s[k][1] += inst.plus[k]; } else s[k] = (s[k] || 0) + inst.plus[k]; } return s; }
function recalc(p) {
  var c = p.c, s = baseStats(c.cls, c.lv), setN = {};
  for (var slot in c.eq) { var inst = c.eq[slot]; if (!inst) continue; var st = itemStats(inst), it = ITEMS[inst.id]; if (it.set) setN[it.set] = (setN[it.set] || 0) + 1; for (var k in st) { if (Array.isArray(st[k])) { s[k][0] += st[k][0]; s[k][1] += st[k][1]; } else s[k] = (s[k] || 0) + st[k]; } }
  p.sets = [];
  for (var sk in setN) if (setN[sk] >= SETS[sk].need) { var b = SETS[sk].b, key = CLS[c.cls].key; p.sets.push(sk); s.hp += b.hp; s[key][0] += b.main[0]; s[key][1] += b.main[1]; s.acc += b.acc || 0; if (b.ac) { s.ac[0] += b.ac[0]; s.ac[1] += b.ac[1]; s.mac[0] += b.mac[0]; s.mac[1] += b.mac[1]; } }
  var j = c.sk.jianshu; if (j) { s.acc += 2 + j.lv * 2; s.dc[1] += j.lv; }
  var js = c.sk.jingshen; if (js) { s.acc += 2 + js.lv * 2; s.sc[0] += js.lv; }
  applyBuffStats(p, s);
  p.st = s; p.mhp = s.hp; p.mmp = s.mp; p.L = c.lv;
  if (p.hp > p.mhp) p.hp = p.mhp; if (p.mp > p.mmp) p.mp = p.mmp;
}
function applyBuffStats(e, s) { var b = e.buffs; if (b.shensheng) { s.ac[0] += b.shensheng.v; s.ac[1] += b.shensheng.v; } if (b.youling) { s.mac[0] += b.youling.v; s.mac[1] += b.youling.v; } if (b.redpoison) { s.ac[1] = Math.max(0, s.ac[1] - b.redpoison.v); s.ac[0] = Math.max(0, s.ac[0] - b.redpoison.v); s.mac[1] = Math.max(0, s.mac[1] - b.redpoison.v); } }

/* ---------------- monsters ---------------- */
function makeMon(tid, L, map, x, y, opt) {
  opt = opt || {}; var T = MONS[tid], el = !!opt.elite, boss = T.boss && !opt.minion, fin = T.final;
  var lowF = L < 9 ? .75 + L * .025 : 1; var hpM = (T.hpM || 1) * (el ? 2.6 : 1) * (boss ? (fin ? 30 : 14) : 1), dcM = (T.dcM || 1) * lowF * (el ? 1.35 : 1) * (boss ? 1.45 : 1);
  var e = new Ent({ kind: 'm', tid: tid, T: T, L: L, name: (el ? '精英·' : '') + T.n, elite: el, boss: boss, x: x, y: y });
  e.mhp = e.hp = Math.round((10 + L * 5 + L * L * 0.34) * hpM);
  e.st = { dc: [Math.round((1 + L * .55) * dcM), Math.round((3 + L * 1.05) * dcM)], ac: [L * .16 | 0, L * .34 | 0], mac: [L * .14 | 0, L * .3 | 0], acc: 4 + L * .3, agi: 3 + L * .22, mc: [Math.round((1 + L * .5) * dcM), Math.round((3 + L * .95) * dcM)] };
  e.exp = Math.round(monExp(L) * (el ? 3 : 1) * (boss ? (fin ? 60 : 18) : 1));
  e.spd = T.spd || (boss ? .7 : .55); e.acd = T.k === 'bee' ? 1.0 : boss ? 1.3 : 1.55; e.range = T.r ? (T.still ? 9 : 6) : 1;
  e.home = { x: x, y: y }; e.dormant = T.o && T.o.statue && !boss && RND() < .7;
  if (T.still) e.range = 9;
  place(e, map, x, y); map.mons.push(e); return e;
}
function spawnMap(map) {
  var def = map.def; if (!def.zone) return;
  var R = Math.random, f = def.floor, z = def.zone;
  map.spawnList = [];
  z.mons.forEach(function (m) { var n = Math.round(m[1] * (map.w * map.h) / (60 * 60) * (def.gen === 'field' ? .85 : 1)); for (var i = 0; i < n; i++) map.spawnList.push(m[0]); });
  map.spawnList.forEach(function (tid) { spawnOne(map, tid); });
  if (def.last && z.boss) spawnBoss(map);
}
function spawnOne(map, tid) {
  var T = MONS[tid], f = map.def.floor, L = T.L + (f - 1) * 2, p = map.randFree(Math.random, G.player && G.map === map ? G.player : map.start, 9);
  if (!p) return; var e = makeMon(tid, L, map, p.x, p.y, { elite: Math.random() < .05 && L > 3 }); e.spawnTid = tid; return e;
}
function spawnBoss(map) {
  var z = map.def.zone, t = (G.save.boss || {})[map.id] || 0; if (Date.now() < t) return; if (map.mons.some(function (m) { return m.boss && !m.dead; })) return;
  var T = MONS[z.boss], p = map.bossPos; var e = makeMon(z.boss, T.L, map, p.x, p.y); e.isZoneBoss = 1; e.nextSkill = G.t + 6; e.nextSummon = G.t + 10;
  if (G.map === map) { addLog('【' + T.n + '】出现在' + map.def.n + '深处！', '#ff6050'); SND.play('boss'); }
}

/* ---------------- maps ---------------- */
function getMap(id) { if (!G.maps[id]) { var m = new Map2(id); G.maps[id] = m; spawnMap(m);
  if (NPCS[id]) { m.npcs = NPCS[id].map(function (n, i) { var sp = m.npcSpots[i]; var e = new Ent({ kind: 'npc', x: sp.x, y: sp.y, n: n.n, nid: n.id, shop: n.shop, store: n.store, tele: n.tele, look: n.look, sign: n.sign, f: n.f, dir: 4, hp: 1, mhp: 1, buffs: {} }); m.occ[sp.y * m.w + sp.x] = e.id; e.onMap = true; return e; }); }
} return G.maps[id]; }
function enterMap(id, x, y, how) {
  var p = G.player, old = G.map;
  if (old) { unplace(p, old); G.pets.forEach(function (pt) { unplace(pt, old); old.mons.splice(old.mons.indexOf(pt), 1); }); }
  var m = getMap(id); G.map = m; G.fx = []; G.parts = []; G.texts = []; G.target = null; p.intent = null; p.path = null;
  if (x === undefined) { x = m.start.x; y = m.start.y; }
  place(p, m, x, y);
  G.pets.forEach(function (pt) { pt.target = null; place(pt, m, p.x, p.y); m.mons.push(pt); });
  if (m.def.last && m.def.zone && m.def.zone.boss) spawnBoss(m);
  p.c.map = id; G.cam = null;
  addLog('进入了 ' + m.def.n + (m.def.lv ? '（建议等级 ' + m.def.lv[0] + '-' + m.def.lv[1] + '）' : ''), '#9ad0ff');
  SND.startMusic(m.def.safe ? 'town' : m.def.last && m.def.zone ? 'boss' : 'dungeon');
  if (window.UI) { UI.onMap(); }
  saveGame();
}
function townOf(map) { return map.def.zone ? map.def.zone.town : map.id; }

/* ---------------- combat ---------------- */
function hitChance(a, d) { return clamp(.8 + ((a.st.acc || 5) - (d.st.agi || 3)) * .035, .35, .97); }
function physDmg(a, d, opt) {
  opt = opt || {}; if (!opt.sure && RND() > hitChance(a, d)) return -1;
  var dmg = roll(a.st.dc, a.st.luck) * (opt.mult || 1) + (opt.add || 0);
  if (!opt.pierce) dmg -= roll(d.st.ac); return Math.max(1, Math.round(dmg));
}
function magDmg(a, d, key, mult, add) { var dmg = roll(a.st[key]) * mult + add; dmg -= roll(d.st.mac); return Math.max(1, Math.round(dmg)); }
function damage(t, dmg, src, opt) {
  if (!t || t.dead) return; opt = opt || {};
  if (dmg < 0) { floatText(t, '闪避', '#c0c0c0', 13); SND.play('miss'); return; }
  if (t.buffs.shield) { dmg = Math.max(1, Math.round(dmg * (1 - t.buffs.shield.v))); }
  t.hp -= dmg; t.hitT = G.t;
  var isP = t.kind === 'p', col = isP ? '#ff5050' : opt.crit ? '#ffd040' : t.kind === 'pet' ? '#ff9070' : '#ffffff';
  floatText(t, (opt.crit ? '' : '') + dmg, col, opt.crit ? 20 : isP ? 15 : 15, opt.crit);
  if (t.kind === 'm') { if (src && (!t.target || t.target.dead || RND() < .3)) t.target = src; t.dormant = false; if (src && src.kind === 'p') G.target = G.target && !G.target.dead ? G.target : t; }
  if (isP && t.buffs.invis && src) { delete t.buffs.invis; }
  if (isP) SND.play('hurt'); else SND.play(opt.crit ? 'crit' : 'hit');
  if (t.hp <= 0) { t.hp = 0; kill(t, src); }
}
function floatText(e, s, col, size, big) { G.texts.push({ x: e.px() + (RND() * 10 - 5), y: e.py() - 46 * (e.T && e.T.o && e.T.o.s || 1), s: String(s), c: col, size: size || 15, t: 0, dur: big ? 1.3 : 1.0, big: big }); }
function kill(t, src) {
  t.dead = true; t.deadT = G.t; t.act = null; unplace(t, G.map);
  if (t.kind === 'p') { onPlayerDeath(); return; }
  SND.play('mdie');
  if (t.kind === 'pet') { G.pets.splice(G.pets.indexOf(t), 1); addLog('你的' + t.name + '阵亡了', '#ff9070'); return; }
  var killer = src && (src.kind === 'p' || src.kind === 'pet');
  if (killer || t.hitByP) { gainExp(t.exp); dropLoot(t); }
  if (G.target === t) G.target = null;
  var map = G.map;
  if (t.boss) { var bk = G.save.bk = G.save.bk || {}; bk[t.tid] = (bk[t.tid] || 0) + 1; }
  if (t.isZoneBoss) { G.save.boss[map.id] = Date.now() + (t.T.final ? 600 : 300) * 1000; addLog('【' + t.name + '】被你击败了！（' + (t.T.final ? 10 : 5) + '分钟后重生）', '#ffd040'); if (t.T.final) { G.save.final = (G.save.final || 0) + 1; UI.toast('你击败了血月恶魔！血月峡谷重归平静', 4); } saveGame(); }
  else if (t.spawnTid && !t.minion) { map.respawnQ = map.respawnQ || []; map.respawnQ.push({ tid: t.spawnTid, at: G.t + 18 + RND() * 20 }); }
}
function gainExp(n) {
  var p = G.player, c = p.c; if (c.lv >= MAXLV) return;
  c.exp += n; addLog('经验值 +' + n, '#a0e8a0'); floatTextP('+' + n + ' 经验', '#9fe870');
  var up = false; while (c.lv < MAXLV && c.exp >= expNeed(c.lv)) { c.exp -= expNeed(c.lv); c.lv++; up = true; }
  if (c.lv >= MAXLV) c.exp = 0;
  if (up) { recalc(p); p.hp = p.mhp; p.mp = p.mmp; levelFx(p); SND.play('levelup'); addLog('恭喜！你升到了 ' + c.lv + ' 级', '#ffd040'); UI.toast('等级提升  Lv.' + c.lv, 2.5, 'lv'); checkNewSkills(); saveGame(); }
}
function floatTextP(s, c) { var p = G.player; G.texts.push({ x: p.px(), y: p.py() - 64, s: s, c: c, size: 13, t: 0, dur: 1.2 }); }
function checkNewSkills() { var c = G.player.c; for (var id in SKILLS) { var S = SKILLS[id]; if (S.cls === c.cls && S.lv === c.lv && !c.sk[id]) addLog('你已可以学习【' + S.n + '】，去书院购买技能书', '#80d0ff'); } }
function onPlayerDeath() {
  var p = G.player, c = p.c; SND.play('die'); G.auto = false; p.intent = null;
  var lose = Math.min(c.exp, Math.round(expNeed(c.lv) * .04)), lg = Math.round(c.gold * .05); c.exp -= lose; c.gold -= lg;
  addLog('你被击败了……损失经验 ' + lose + '，掉落金币 ' + lg, '#ff5050');
  UI.death(lose, lg);
}
function revive() {
  var p = G.player; p.dead = false; recalc(p); p.hp = p.mhp; p.mp = p.mmp; p.buffs = {}; recalc(p);
  enterMap(townOf(G.map));
}

/* ---------------- loot ---------------- */
function rollEquip(lvMin, lvMax, rareBoost) {
  var mine = RND() < .5 ? G.player.c.cls : null;
  var pool = []; for (var id in ITEMS) { var it = ITEMS[id]; if (it.type !== 'equip' || it.lv > lvMax || it.lv < lvMin) continue; if (mine && it.cls && it.cls !== mine) continue; var w = it.epic ? .12 * (rareBoost || 1) : it.rare ? .35 * (rareBoost || 1) : it.set ? .5 : 1; pool.push([id, w]); }
  if (!pool.length) return null; var tot = 0; pool.forEach(function (p) { tot += p[1]; }); var r = RND() * tot; for (var i = 0; i < pool.length; i++) { r -= pool[i][1]; if (r <= 0) return mkInst(pool[i][0]); } return mkInst(pool[0][0]);
}
function mkInst(id) {
  var it = ITEMS[id], inst = { id: id }; if (it.type !== 'equip') { inst.n = 1; return inst; }
  var r = RND(), n = r < .012 ? 3 : r < .05 ? 2 : r < .16 ? 1 : 0;
  if (n) { var keys = it.slot === 'weapon' ? ['dc', 'mc', 'sc', 'luck', 'acc'] : it.slot === 'armor' || it.slot === 'helmet' ? ['ac', 'mac'] : [it.cls ? CLS[it.cls].key : 'dc', it.slot === 'brac' ? (it.cls === 'war' ? 'ac' : 'mac') : 'acc'];
    if (it.slot === 'weapon') keys = it.cls === 'mage' ? ['mc', 'dc', 'luck'] : it.cls === 'tao' ? ['sc', 'dc', 'luck'] : ['dc', 'dc', 'luck', 'acc'];
    inst.plus = {}; for (var i = 0; i < n; i++) { var k = keys[RND() * keys.length | 0]; inst.plus[k] = (inst.plus[k] || 0) + 1; } }
  return inst;
}
function dropLoot(m) {
  var map = G.map, L = m.L, drops = [], z = map.def.zone, zi = map.def.zi || 0;
  var gp = m.boss ? 1 : .5; if (RND() < gp) drops.push({ gold: Math.round((L + ri(1, L * 2 + 6)) * (m.boss ? 15 : m.elite ? 3 : 1)) });
  var nEq = m.boss ? ri(3, 5) + (m.T.final ? 3 : 0) : m.elite ? (RND() < .6 ? 1 : 0) + (RND() < .2 ? 1 : 0) : (RND() < .085 ? 1 : 0);
  for (var i = 0; i < nEq; i++) { var e = m.boss ? rollEquip(L - 8, L + 2, m.T.final ? 6 : 3) : rollEquip(Math.max(1, L - 12), L + 3, m.elite ? 2 : 1); if (e) drops.push(e); }
  if (RND() < (m.boss ? 1 : .16)) { var lv = L; drops.push(mkInst(lv < 14 ? (RND() < .6 ? 'hp1' : 'mp1') : lv < 26 ? (RND() < .55 ? 'hp2' : 'mp2') : (RND() < .5 ? 'hp3' : RND() < .5 ? 'mp3' : 'sun'))); }
  if (RND() < .03) drops.push(mkInst(RND() < .5 ? 'huicheng' : 'suiji'));
  if (RND() < .05) { var fi = mkInst(RND() < .6 ? 'fu' : RND() < .5 ? 'dug' : 'dur'); fi.n = ri(5, 15); drops.push(fi); }
  // skill books: normal books rarely from monsters of similar level; rare books from mid-late zones and bosses
  if (RND() < (m.boss ? .55 : m.elite ? .04 : .006)) { var bk = []; for (var id in ITEMS) { var it = ITEMS[id]; if (it.type === 'book' && it.lv <= L + 3 && it.lv >= L - 14 && (!it.rare || zi >= 5 || m.boss)) bk.push(id); } if (bk.length) drops.push(mkInst(bk[RND() * bk.length | 0])); }
  if (zi >= 5 && RND() < (m.boss ? .5 : .0025)) { var rb = []; for (var id2 in ITEMS) { var it2 = ITEMS[id2]; if (it2.type === 'book' && it2.rare && it2.lv <= L + 6) rb.push(id2); } if (rb.length) drops.push(mkInst(rb[RND() * rb.length | 0])); }
  var spots = [{ x: m.x, y: m.y }]; for (var r = 1; r <= 3 && spots.length < drops.length + 2; r++) for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) { if (Math.max(Math.abs(dx), Math.abs(dy)) === r && map.walk(m.x + dx, m.y + dy)) spots.push({ x: m.x + dx, y: m.y + dy }); }
  drops.forEach(function (d, i) { var s = spots[i % spots.length]; map.items.push({ x: s.x, y: s.y, gold: d.gold, inst: d.gold ? null : d, t: G.t, own: G.t + 0 }); });
  if (drops.some(function (d) { return d.id && (ITEMS[d.id].rare || ITEMS[d.id].epic || ITEMS[d.id].set || (d.plus && Object.keys(d.plus).length)); })) SND.play('gold');
}
function itemName(inst) { var it = ITEMS[inst.id]; return it.n; }
function itemColor(inst) { var it = ITEMS[inst.id]; if (it.epic) return '#ffb020'; var pl = 0; for (var k in inst.plus || {}) pl += inst.plus[k]; if (pl >= 3) return '#d070ff'; if (it.rare || it.set) return '#ff9050'; if (pl > 0) return '#50a8ff'; if (it.type === 'book') return '#90e0ff'; return '#ffffff'; }
function stackMax(it) { return it.type === 'pot' || it.type === 'scroll' ? 99 : it.type === 'fu' || it.type === 'powder' ? 500 : it.type === 'book' ? 1 : 1; }
var BAGN = 40;
function bagAdd(inst, silent) {
  var c = G.player.c, it = ITEMS[inst.id], n = inst.n || 1, mx = stackMax(it);
  if (mx > 1) { for (var i = 0; i < c.bag.length && n > 0; i++) { var b = c.bag[i]; if (b && b.id === inst.id && b.n < mx) { var a = Math.min(n, mx - b.n); b.n += a; n -= a; } } }
  while (n > 0) { var idx = bagFree(); if (idx < 0) { if (!silent) UI.toast('包裹已满'); inst.n = n; return false; } var put = { id: inst.id }; if (inst.plus) put.plus = inst.plus; if (mx > 1) { put.n = Math.min(n, mx); n -= put.n; } else n = 0; c.bag[idx] = put; }
  UI.bagDirty = true; return true;
}
function bagFree() { var c = G.player.c; for (var i = 0; i < BAGN; i++) if (!c.bag[i]) return i; return -1; }
function bagCount(id) { var n = 0; G.player.c.bag.forEach(function (b) { if (b && b.id === id) n += b.n || 1; }); return n; }
function bagTake(id, n) { var c = G.player.c; for (var i = c.bag.length - 1; i >= 0 && n > 0; i--) { var b = c.bag[i]; if (b && b.id === id) { var a = Math.min(n, b.n || 1); b.n = (b.n || 1) - a; n -= a; if (b.n <= 0) c.bag[i] = null; } } UI.bagDirty = true; return n <= 0; }
function pickupAt(x, y, quiet) {
  var map = G.map, got = false;
  for (var i = map.items.length - 1; i >= 0; i--) {
    var g = map.items[i]; if (g.x !== x || g.y !== y) continue;
    if (g.gold) { G.player.c.gold += g.gold; addLog('拾取了 金币 ' + g.gold, '#ffd860'); SND.play('gold'); map.items.splice(i, 1); got = true; }
    else if (bagAdd(g.inst, quiet)) { addLog('拾取了 ' + itemName(g.inst) + (g.inst.n > 1 ? ' ×' + g.inst.n : ''), itemColor(g.inst)); SND.play('pick'); map.items.splice(i, 1); got = true; }
  }
  if (got) UI.hudDirty = true; return got;
}

/* ---------------- skills ---------------- */
function skLv(id) { var s = G.player.c.sk[id]; return s ? s.lv : -1; }
function train(id, amt) {
  var c = G.player.c, s = c.sk[id]; if (!s || s.lv >= 3) return; s.pts += amt || 1;
  var need = skillTrainNeed(id, s.lv); if (s.pts >= need && c.lv >= SKILLS[id].lv + s.lv * 2 + 1) { s.pts = 0; s.lv++; addLog('【' + SKILLS[id].n + '】修炼到 ' + s.lv + ' 级', '#80e0ff'); floatTextP(SKILLS[id].n + ' ' + s.lv + '级', '#80e0ff'); if (SKILLS[id].passive) recalc(G.player); UI.skDirty = true; }
}
function learn(id) { var c = G.player.c, S = SKILLS[id]; if (c.sk[id]) return '你已经学会了'; if (S.cls !== c.cls) return '职业不符'; if (c.lv < S.lv) return '等级不足（需要 ' + S.lv + ' 级）'; c.sk[id] = { lv: 0, pts: 0 }; if (!S.passive) { var i = c.hot.indexOf(null); if (i >= 0) c.hot[i] = id; } if (S.toggle) c.sk[id].on = 1; recalc(G.player); addLog('学会了技能【' + S.n + '】', '#80e0ff'); SND.play('buff'); UI.skDirty = true; UI.hotDirty = true; return null; }
function nearestEnemy(e, maxD, filt) { var best = null, bd = 1e9; G.map.mons.forEach(function (m) { if (!isEnemy(e, m) || m.dormant && e.kind !== 'p') return; if (filt && !filt(m)) return; var d = cheb(e, m); if (d <= maxD && d < bd) { bd = d; best = m; } }); return best; }
function monsAround(cx, cy, r, src) { return G.map.mons.filter(function (m) { return isEnemy(src, m) && Math.max(Math.abs(m.x - cx), Math.abs(m.y - cy)) <= r; }); }
function useSkill(id, tgt) {
  var p = G.player, c = p.c, S = SKILLS[id], s = c.sk[id]; if (!s || p.dead) return false;
  if (S.passive) return false;
  if (S.toggle) { s.on = !s.on; addLog((s.on ? '开启' : '关闭') + '【' + S.n + '】', '#80e0ff'); UI.hotDirty = true; SND.play('click'); return true; }
  if (p.act || p.mt < 1) { p.queued = { id: id, tgt: tgt }; return true; }
  if ((p.cd[id] || 0) > G.t) { UI.toast(S.n + ' 冷却中'); return false; }
  var mp = S.mp || 0; if (p.mp < mp) { UI.toast('魔法值不足'); return false; }
  if (S.item === 'fu' && bagCount('fu') < 1) { UI.toast('需要护身符'); return false; }
  if (S.item === 'powder' && bagCount('dug') + bagCount('dur') < 1) { UI.toast('需要毒粉'); return false; }
  if (G.map.def.safe && S.tgt && id !== 'zhiyu') { UI.toast('城内不能攻击'); return false; }
  if (S.tgt) {
    if (!tgt || tgt.dead || (!isEnemy(p, tgt) && id !== 'zhiyu')) tgt = G.target && !G.target.dead ? G.target : nearestEnemy(p, S.range || 8);
    if (!tgt) { UI.toast('没有目标'); return false; }
    if (cheb(p, tgt) > (S.range || 8)) { p.intent = { type: 'skill', id: id, tgt: tgt }; return true; }
    G.target = tgt; faceTo(p, tgt);
  }
  if (id === 'liehuo' && c.sk.liehuo) { p.mp -= mp; p.liehuo = true; p.cd[id] = G.t + (S.cd || 0); SND.play('liehuo'); addLog('烈焰附于剑身！', '#ff9040'); fxRing(p, '#ff6020', 40, .5); train(id, 2); return true; }
  p.mp -= mp; p.cd[id] = G.t + (S.cd || 0) + .1;
  p.act = { type: 'cast', t: 0, dur: .55, hitAt: .45, done: false, fn: function () { castEffect(id, s.lv, tgt); } };
  return true;
}
function castEffect(id, lv, tgt) {
  var p = G.player, c = p.c, L = c.lv, k;
  if (tgt && tgt.dead && SKILLS[id].tgt && id !== 'zhiyu') { tgt = nearestEnemy(p, 8); if (!tgt) return; }
  var mag = function (mult, add) { return function (m) { return magDmg(p, m, 'mc', mult, add + L * .4); }; };
  switch (id) {
    case 'huoqiu': SND.play('fire'); projectile(p, tgt, 'fire', function () { damage(tgt, magDmg(p, tgt, 'mc', 1.5 + lv * .2, 6 + lv * 3 + L * .4), p); }); break;
    case 'leidian': SND.play('thunder'); fxBolt(tgt); damage(tgt, magDmg(p, tgt, 'mc', 2.1 + lv * .25, 10 + lv * 4 + L * .5), p); break;
    case 'diyuhuo': SND.play('fire'); var d = dirOf(tgt.x - p.x, tgt.y - p.y), hit = {};
      for (k = 1; k <= 5; k++) { (function (k) { var X = p.x + DIRS[d][0] * k, Y = p.y + DIRS[d][1] * k; if (!G.map.walk(X, Y)) return; fxFlame(X, Y, k * .06); G.map.mons.forEach(function (m) { if (isEnemy(p, m) && m.x === X && m.y === Y && !hit[m.id]) { hit[m.id] = 1; damage(m, magDmg(p, m, 'mc', 1.4 + lv * .2, 8 + lv * 3 + L * .4), p); } }); })(k); }
      break;
    case 'kangju': SND.play('push'); fxRing(p, '#ff8030', 70, .45); monsAround(p.x, p.y, 1, p).forEach(function (m) { if (m.boss || m.L > L + 2) return; var dd = dirOf(m.x - p.x, m.y - p.y); for (var i = 0; i < 2 + lv; i++) if (!knock(m, dd)) break; m.stunT = G.t + 1 + lv * .3; damage(m, 1 + lv, p); }); break;
    case 'youhuo': SND.play('summon');
      if (tgt.boss || tgt.L > L - 3 + lv || G.pets.length >= 1 + (lv >= 2 ? 1 : 0) || RND() > .45 + lv * .15) { floatText(tgt, '魅惑失败', '#ff80ff', 13); break; }
      tgt.kind = 'pet'; tgt.target = null; tgt.name = tgt.T.n; tgt.hp = tgt.mhp; tgt.elite = false; G.pets.push(tgt); if (G.target === tgt) G.target = null; addLog(tgt.name + ' 成为了你的随从', '#ff80ff'); fxRing(tgt, '#ff80ff', 40, .6); break;
    case 'shunyi': var q = G.map.randFree(Math.random, p, 6); if (q) { SND.play('tele'); fxRing(p, '#80a0ff', 40, .5); unplace(p, G.map); place(p, G.map, q.x, q.y); p.path = null; p.intent = null; G.cam = null; G.pets.forEach(function (pt) { unplace(pt, G.map); place(pt, G.map, q.x, q.y); }); } break;
    case 'baolie': SND.play('boom'); projectile(p, tgt, 'fire', function () { fxBoom(tgt.x, tgt.y, '#ff7020', 1); monsAround(tgt.x, tgt.y, 1, p).forEach(function (m) { damage(m, magDmg(p, m, 'mc', 1.6 + lv * .2, 9 + lv * 3 + L * .4), p); }); }); break;
    case 'huoqiang': SND.play('fire'); var cells = lv >= 2 ? [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] : [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
      cells.forEach(function (o) { var X = tgt.x + o[0], Y = tgt.y + o[1]; if (G.map.walk(X, Y)) G.map.fire.push({ x: X, y: Y, until: G.t + 7 + lv * 2, next: G.t + .2, dmg: function (m) { return magDmg(p, m, 'mc', .6 + lv * .1, 3 + lv * 2 + L * .2); } }); }); break;
    case 'jiguang': SND.play('thunder'); var dx = tgt.x - p.x, dy = tgt.y - p.y, n = Math.max(Math.abs(dx), Math.abs(dy)), hit2 = {};
      for (k = 1; k <= 8; k++) { var X2 = Math.round(p.x + dx / n * k), Y2 = Math.round(p.y + dy / n * k); if (!G.map.inb(X2, Y2) || G.map.t[Y2 * G.map.w + X2] === 1) break; G.map.mons.forEach(function (m) { if (isEnemy(p, m) && m.x === X2 && m.y === Y2 && !hit2[m.id]) { hit2[m.id] = 1; damage(m, magDmg(p, m, 'mc', 1.8 + lv * .25, 10 + lv * 3 + L * .5), p); } }); }
      fxBeam(p, p.x + dx / n * 8, p.y + dy / n * 8, '#c0e8ff'); break;
    case 'leiguang': SND.play('thunder'); monsAround(p.x, p.y, 2, p).forEach(function (m, i) { setTimeoutG(i * .05, function () { if (!m.dead) { fxBolt(m); damage(m, magDmg(p, m, 'mc', 1.6 + lv * .25, 8 + lv * 3 + L * .5), p); } }); }); fxRing(p, '#a0d0ff', 110, .5); break;
    case 'mofadun': SND.play('shield'); p.buffs.shield = { until: G.t + 40 + lv * 20, v: .3 + lv * .07 }; addLog('魔法盾开启', '#80c0ff'); break;
    case 'bingpaoxiao': SND.play('ice'); fxIce(tgt.x, tgt.y); monsAround(tgt.x, tgt.y, lv >= 3 ? 2 : 1, p).forEach(function (m) { damage(m, magDmg(p, m, 'mc', 2.2 + lv * .3, 12 + lv * 4 + L * .5), p); m.slowT = G.t + 3; }); break;
    case 'zhiyu': SND.play('heal'); var ht = tgt && (tgt.kind === 'pet' || tgt.kind === 'p') ? tgt : lowestAlly(); var amt = Math.round(roll(p.st.sc) * 1.6 + 14 + lv * 10 + L * .8); heal(ht, amt); break;
    case 'qunzhi': SND.play('heal'); [p].concat(G.pets).forEach(function (a) { if (cheb(a, p) <= 6) heal(a, Math.round(roll(p.st.sc) * 1.4 + 18 + lv * 10 + L)); }); fxRing(p, '#80ff90', 90, .6); break;
    case 'shidu': SND.play('poison'); var green = !tgt.buffs.poison || bagCount('dur') < 1; if (green && bagCount('dug') < 1) green = false; bagTake(green ? 'dug' : 'dur', 1);
      if (green) tgt.buffs.poison = { until: G.t + 12 + lv * 5, next: G.t + 1, dmg: Math.max(1, Math.round(1 + roll(p.st.sc) * .35 + L * .18)), src: p }; else tgt.buffs.redpoison = { until: G.t + 15 + lv * 5, v: 2 + lv * 2 };
      tgt.target = tgt.target || p; tgt.dormant = false; fxCloud(tgt, green ? '#60e060' : '#ff5050'); break;
    case 'huofu': SND.play('fu'); bagTake('fu', 1); projectile(p, tgt, 'fu', function () { damage(tgt, magDmg(p, tgt, 'sc', 1.5 + lv * .2, 7 + lv * 3 + L * .4), p); }); break;
    case 'kulou': case 'shenshou': SND.play('summon'); bagTake('fu', id === 'shenshou' ? 5 : 1);
      G.pets.slice().forEach(function (pt) { if (pt.summon) { pt.hp = 0; kill(pt, null); } });
      summonPet(id === 'shenshou' ? 'pet_shenshou' : 'pet_kulou', id === 'shenshou' ? Math.round(L * .95 + lv * 2) : Math.round(L * .6 + 4 + lv * 3)); break;
    case 'yinshen': SND.play('buff'); bagTake('fu', 1); p.buffs.invis = { until: G.t + 15 + lv * 8 }; dropAggro(); break;
    case 'qunyin': SND.play('buff'); bagTake('fu', 1); p.buffs.invis = { until: G.t + 25 + lv * 10 }; G.pets.forEach(function (pt) { pt.buffs.invis = { until: G.t + 25 + lv * 10 }; }); dropAggro(); break;
    case 'youlingdun': case 'shensheng': SND.play('buff'); bagTake('fu', 1); var key = id === 'youlingdun' ? 'youling' : 'shensheng';
      [p].concat(G.pets).forEach(function (a) { a.buffs[key] = { until: G.t + 45 + lv * 20, v: Math.round(2 + lv * 1.5 + L / 10) }; if (a === p) recalc(p); fxRing(a, key === 'youling' ? '#80a0ff' : '#ffd060', 36, .5); }); break;
    case 'kunmo': SND.play('summon'); bagTake('fu', 1); fxRing(tgt, '#e0c040', 70, .7); monsAround(tgt.x, tgt.y, 1, p).forEach(function (m) { if (!m.boss) m.freezeT = G.t + 8 + lv * 3; }); break;
  }
  train(id, 1 + (RND() < .5 ? 1 : 0)); if (id === 'huofu' || id === 'leidian' || id === 'huoqiu') {}
}
function heal(a, n) { if (!a || a.dead) return; a.hp = Math.min(a.mhp, a.hp + n); G.texts.push({ x: a.px(), y: a.py() - 50, s: '+' + n, c: '#60ff80', size: 15, t: 0, dur: 1 }); fxSpark(a, '#80ff90'); }
function lowestAlly() { var best = G.player, bp = G.player.hp / G.player.mhp; G.pets.forEach(function (pt) { var r = pt.hp / pt.mhp; if (r < bp && cheb(pt, G.player) <= 8) { bp = r; best = pt; } }); return best; }
function dropAggro() { G.map.mons.forEach(function (m) { if (m.kind === 'm' && m.target && (m.target.kind === 'p' || m.target.buffs.invis)) m.target = null; }); }
function knock(m, d) { var map = G.map, X = m.x + DIRS[d][0], Y = m.y + DIRS[d][1]; if (!map.free(X, Y)) return false; map.occ[m.y * map.w + m.x] = 0; m.fx = m.x; m.fy = m.y; m.x = X; m.y = Y; m.mt = 0; m.md = .12; map.occ[Y * map.w + X] = m.id; return true; }
function summonPet(tid, L) {
  var p = G.player, m = makeMon(tid, Math.max(1, L), G.map, p.x, p.y); m.kind = 'pet'; m.summon = 1; m.name = MONS[tid].n; m.exp = 0; m.mhp = m.hp = Math.round(m.mhp * (tid === 'pet_shenshou' ? 2.2 : 1.6)); m.spd = .32; G.pets.push(m); fxRing(m, '#c0a0ff', 50, .7); addLog('召唤了 ' + m.name + '（' + m.L + '级）', '#c0a0ff');
}
var _timers = []; function setTimeoutG(d, fn) { _timers.push({ at: G.t + d, fn: fn }); }

/* ---------------- player actions ---------------- */
function meleeAttack(p, t) {
  var c = p.c; faceTo(p, t); SND.play('swing');
  var dur = .58;
  p.act = { type: 'atk', t: 0, dur: dur, hitAt: .45, fn: function () {
    if (t.dead || cheb(p, t) > 1) return;
    var mult = 1, crit = false, add = 0;
    if (c.sk.gongsha) { p.atkN = (p.atkN || 0) + 1; if (p.atkN >= 6 - c.sk.gongsha.lv) { p.atkN = 0; mult = 1.6 + c.sk.gongsha.lv * .15; crit = true; train('gongsha', 2); } }
    if (p.liehuo) { p.liehuo = false; mult *= 2.3 + skLv('liehuo') * .35; add += 10; crit = true; fxBoom(t.x, t.y, '#ff6010', .8); SND.play('fire'); train('liehuo', 2); }
    var dmg = physDmg(p, t, { mult: mult, add: add }); damage(t, dmg, p, { crit: crit && dmg > 0 }); t.hitByP = 1;
    if (c.sk.jianshu) train('jianshu', 1);
    if (c.sk.jingshen && c.cls === 'tao') train('jingshen', 1);
    var d = p.dir;
    if (c.sk.banyue && c.sk.banyue.on && p.mp >= 3) { p.mp -= 3; fxCrescent(p); [d - 2, d - 1, d + 1, d + 2].forEach(function (dd) { dd = (dd + 8) % 8; var m = monAt(p.x + DIRS[dd][0], p.y + DIRS[dd][1]); if (m && isEnemy(p, m)) { damage(m, physDmg(p, m, { mult: .8 + skLv('banyue') * .1 }), p); m.hitByP = 1; } }); train('banyue', 1); }
    if (c.sk.cisha && c.sk.cisha.on) { var m2 = monAt(p.x + DIRS[d][0] * 2, p.y + DIRS[d][1] * 2); fxThrust(p); if (m2 && isEnemy(p, m2)) { damage(m2, physDmg(p, m2, { pierce: 1, sure: 1, mult: .9 + skLv('cisha') * .1 }), p); m2.hitByP = 1; } train('cisha', 1); }
  } };
}
function monAt(x, y) { var id = G.map.inb(x, y) ? G.map.occ[y * G.map.w + x] : 0; if (!id) return null; for (var i = 0; i < G.map.mons.length; i++) if (G.map.mons[i].id === id) return G.map.mons[i]; return null; }
function chongzhuang() {
  var p = G.player, S = SKILLS.chongzhuang; if (!p.c.sk.chongzhuang || p.busy()) return; if ((p.cd.chongzhuang || 0) > G.t) { UI.toast('冷却中'); return; } if (p.mp < S.mp) { UI.toast('魔法值不足'); return; }
  p.mp -= S.mp; p.cd.chongzhuang = G.t + S.cd; SND.play('dash'); var d = p.dir, moved = 0, map = G.map;
  for (var i = 0; i < 3; i++) {
    var X = p.x + DIRS[d][0], Y = p.y + DIRS[d][1]; if (!map.walk(X, Y)) break;
    var m = monAt(X, Y);
    if (m) { if (m.boss || m.L > p.c.lv + 2 || !knock(m, d)) { if (isEnemy(p, m)) { m.stunT = G.t + 1.5; damage(m, physDmg(p, m, { sure: 1 }), p); } break; } if (isEnemy(p, m)) { m.stunT = G.t + 2 + skLv('chongzhuang') * .5; damage(m, ri(3, 8 + p.c.lv / 3 | 0), p); m.hitByP = 1; } }
    if (!map.free(X, Y)) break; map.occ[p.y * map.w + p.x] = 0; p.x = X; p.y = Y; map.occ[Y * map.w + X] = p.id; moved++;
  }
  if (moved) { p.fx = p.x - DIRS[d][0] * moved; p.fy = p.y - DIRS[d][1] * moved; p.mt = 0; p.md = .18; fxDust(p); }
  train('chongzhuang', 2);
}
function usePotion(id) {
  var p = G.player, it = ITEMS[id]; if (!it || p.dead) return false; if (bagCount(id) < 1) return false;
  if (it.type === 'pot') {
    if ((p.potCd || 0) > G.t && !it.instant) return false; bagTake(id, 1); SND.play('potion');
    if (it.instant) { if (it.hp) heal(p, it.hp); if (it.mp) p.mp = Math.min(p.mmp, p.mp + it.mp); }
    else { p.hot = { hp: it.hp || 0, mp: it.mp || 0, left: 1.6, dur: 1.6 }; p.potCd = G.t + .6; }
    UI.hudDirty = true; return true;
  }
  if (id === 'huicheng') { if (p.busy()) return false; bagTake(id, 1); SND.play('tele'); enterMap(townOf(G.map)); return true; }
  if (id === 'suiji') { if (G.map.def.safe) { UI.toast('城内无法使用'); return false; } var q = G.map.randFree(Math.random, p, 6); if (!q) return false; bagTake(id, 1); SND.play('tele'); unplace(p, G.map); place(p, G.map, q.x, q.y); G.pets.forEach(function (pt) { unplace(pt, G.map); place(pt, G.map, q.x, q.y); }); p.path = null; p.intent = null; G.cam = null; return true; }
  return false;
}
function useBelt(i) { var id = G.player.c.belt[i]; if (!id) return; if (!usePotion(id)) { if (bagCount(id) < 1) UI.toast(ITEMS[id].n + ' 用完了'); } }

/* ---------------- update ---------------- */
function updatePlayer(dt) {
  var p = G.player, c = p.c, map = G.map; if (p.dead) return;
  // regen
  p.regT = (p.regT || 0) + dt; if (p.regT >= 2) { p.regT = 0; var inCombat = G.t - p.hitT < 4; p.hp = Math.min(p.mhp, p.hp + Math.max(1, Math.round(p.mhp * (inCombat ? .005 : .015)))); p.mp = Math.min(p.mmp, p.mp + Math.max(1, Math.round(p.mmp * (inCombat ? .008 : .02)))); if (map.def.safe) { p.hp = Math.min(p.mhp, p.hp + Math.round(p.mhp * .05)); p.mp = Math.min(p.mmp, p.mp + Math.round(p.mmp * .05)); } }
  if (p.hot) { var k = Math.min(dt, p.hot.left) / p.hot.dur; p.hp = Math.min(p.mhp, p.hp + p.hot.hp * k); p.mp = Math.min(p.mmp, p.mp + p.hot.mp * k); p.hot.left -= dt; if (p.hot.left <= 0) { p.hp = Math.round(p.hp); p.mp = Math.round(p.mp); p.hot = null; } }
  // auto potions
  if (c.set.autoPot) {
    if (p.hp < p.mhp * c.set.hpPct / 100 && !p.hot) { var hpPots = ['hp3', 'hp2', 'hp1']; if (p.hp < p.mhp * .25) hpPots = ['sun2', 'sun'].concat(hpPots); for (var i = 0; i < hpPots.length; i++) if (bagCount(hpPots[i]) && usePotion(hpPots[i])) break; }
    if (p.mp < p.mmp * c.set.mpPct / 100 && !p.hot) { var mps = ['mp3', 'mp2', 'mp1']; for (i = 0; i < mps.length; i++) if (bagCount(mps[i]) && usePotion(mps[i])) break; }
  }
  // movement / actions
  if (p.mt < 1) { p.mt = Math.min(1, p.mt + dt / p.md); p.wph += dt / p.md * .5; if (p.mt >= 1) onArrive(p); }
  if (p.act) { p.act.t += dt / p.act.dur; if (!p.act.done && p.act.t >= p.act.hitAt) { p.act.done = true; p.act.fn && p.act.fn(); } if (p.act.t >= 1) p.act = null; }
  if (p.busy()) return;
  if (p.queued) { var q = p.queued; p.queued = null; if (q.dash) chongzhuang(); else if (q.id) useSkill(q.id, q.tgt); if (p.busy()) return; }
  var spd = .24;
  // joystick
  if (G.joy && G.joy.mag > .25) {
    p.intent = null; p.path = null; var d = G.joy.dir;
    if (G.joy.atk) { return; }
    if (!step(p, d, spd)) { if (!step(p, (d + 1) % 8, spd)) step(p, (d + 7) % 8, spd); }
    if (p.mt < 1) return; p.dir = d; return;
  }
  if (G.keyDir !== undefined && G.keyDir !== null) { p.intent = null; p.path = null; if (!step(p, G.keyDir, spd)) { if (!step(p, (G.keyDir + 1) % 8, spd)) step(p, (G.keyDir + 7) % 8, spd); } return; }
  var it = p.intent;
  if (!it && G.auto) it = autoThink(p);
  if (!it) return;
  if (it.type === 'move') {
    if (!p.path || p.pathGoal !== it.x + ',' + it.y) { p.path = findPath(map, p.x, p.y, it.x, it.y, 4000, false, it.adj); p.pathGoal = it.x + ',' + it.y; if (!p.path) { p.intent = null; if (it.item) it.item.skipT = G.t + 20; if (it.auto) p.roamT = 0; return; } }
    if (!p.path.length) { p.intent = null; p.path = null; if (it.npc) UI.npc(it.npc); return; }
    var n = p.path[0]; var dd = dirOf(n.x - p.x, n.y - p.y);
    if (Math.abs(n.x - p.x) > 1 || Math.abs(n.y - p.y) > 1 || !step(p, dd, spd)) { p.path = null; p.blockN = (p.blockN || 0) + 1; if (p.blockN > 6) { p.intent = null; p.blockN = 0; if (it.item) it.item.skipT = G.t + 20; if (it.auto) p.roamT = 0; } return; }
    p.blockN = 0; p.path.shift(); return;
  }
  if (it.type === 'attack' || it.type === 'skill') {
    var t = it.tgt; if (!t || t.dead || !t.onMap && t.kind !== 'p') { p.intent = null; return; }
    if (map.def.safe) { p.intent = null; UI.toast('城内不能攻击'); return; }
    var range = it.type === 'skill' ? (SKILLS[it.id].range || 1) : 1;
    if (cheb(p, t) <= range) { if (it.type === 'skill') { p.intent = null; useSkill(it.id, t); } else { meleeAttack(p, t); if (!G.auto && !it.hold) p.intent = it; } return; }
    var path = findPath(map, p.x, p.y, t.x, t.y, 1500, false, true);
    if (path && path.length) { var nn = path[0]; if (!step(p, dirOf(nn.x - p.x, nn.y - p.y), spd)) stepToward(p, t.x, t.y, spd); } else if (!stepToward(p, t.x, t.y, spd)) { p.intent = null; if (G.auto) { p.badT = t; p.badTT = G.t + 4; } }
  }
}
function onArrive(p) {
  var map = G.map;
  if (p.c.set.pick || G.auto) pickupAt(p.x, p.y, true); else pickupAt(p.x, p.y, true);
  var pt = map.portalAt(p.x, p.y);
  if (pt && !p.dead) {
    var dest = getMap(pt.to), arr = null;
    if (pt.up) { var dn = dest.portals.filter(function (q) { return q.to === map.id; })[0]; if (dn) arr = dest.freeNear(dn.x, dn.y, 1, 3); }
    else if (MAPS[pt.to].safe) { arr = { x: 25, y: 41 }; }
    setTimeoutG(.05, function () { SND.play('tele'); enterMap(pt.to, arr && arr.x, arr && arr.y); });
  }
}
/* auto hunt brain */
function autoThink(p) {
  var c = p.c, map = G.map;
  if (map.def.safe) { G.auto = false; UI.toast('城内无法挂机'); UI.hotDirty = true; return null; }
  // support casts
  if (c.cls === 'tao') {
    var fu = bagCount('fu') > 0;
    if (fu && !G.pets.some(function (pt) { return pt.summon; })) { if (c.sk.shenshou && p.mp >= 30) { useSkill('shenshou'); return null; } if (c.sk.kulou && p.mp >= 15) { useSkill('kulou'); return null; } }
    if (c.sk.zhiyu && p.mp >= 5 && p.hp < p.mhp * .6) { useSkill('zhiyu', p); return null; }
    var hurtPet = G.pets.filter(function (pt) { return pt.hp < pt.mhp * .5 && cheb(pt, p) <= 7; })[0]; if (hurtPet && c.sk.zhiyu && p.mp >= 5) { useSkill('zhiyu', hurtPet); return null; }
    if (fu && c.sk.shensheng && !p.buffs.shensheng && p.mp > 40) { useSkill('shensheng'); return null; }
    if (fu && c.sk.youlingdun && !p.buffs.youling && p.mp > 40) { useSkill('youlingdun'); return null; }
  }
  if (c.cls === 'mage' && c.sk.mofadun && !p.buffs.shield && p.mp >= 30) { useSkill('mofadun'); return null; }
  if (p.badT && G.t > (p.badTT || 0)) p.badT = null;
  // target
  var t = G.target && !G.target.dead && isEnemy(p, G.target) && cheb(p, G.target) < 16 && G.target !== p.badT ? G.target : null;
  var adj = map.mons.filter(function (m) { return isEnemy(p, m) && !m.dormant && cheb(m, p) === 1; });
  if (adj.length && (!t || cheb(t, p) > 1)) t = adj.sort(function (a, b) { return a.hp - b.hp; })[0];
  var threat = map.mons.filter(function (m) { return m.kind === 'm' && !m.dead && m !== p.badT && m.target && (m.target === p || m.target.kind === 'pet') && cheb(m, p) <= 8; }).sort(function (a, b) { return cheb(a, p) - cheb(b, p); });
  if (!t && threat.length) t = threat[0];
  if (!t) {
    // loot first
    if (c.set.pick !== 0) { var best = null, bd = 9; map.items.forEach(function (g) { if ((g.skipT || 0) > G.t) return; var d = Math.max(Math.abs(g.x - p.x), Math.abs(g.y - p.y)); if (d < bd && (g.gold || bagFree() >= 0 || stackMax(ITEMS[g.inst.id]) > 1)) { bd = d; best = g; } }); if (best) return { type: 'move', x: best.x, y: best.y, auto: 1, item: best }; }
    t = nearestEnemy(p, 18, function (m) { return m !== p.badT && !(m.kind === 'm' && m.T.still && m.boss && c.lv < m.L - 15); });
  }
  if (t) {
    G.target = t; var d = cheb(p, t), near = monsAround(p.x, p.y, 1, p).length;
    if (c.cls === 'mage') {
      var sk = null;
      if (c.sk.kangju && near >= 2 && p.hp < p.mhp * .5 && (p.cd.kangju || 0) < G.t) sk = 'kangju';
      else if (c.sk.leiguang && near >= 3 && p.mp >= 22) sk = 'leiguang';
      else if (c.sk.bingpaoxiao && p.mp >= 30 && monsAround(t.x, t.y, 1, p).length >= 2) sk = 'bingpaoxiao';
      else if (c.sk.baolie && p.mp >= 14 && monsAround(t.x, t.y, 1, p).length >= 3) sk = 'baolie';
      else if (c.sk.leidian && p.mp >= 9) sk = 'leidian';
      else if (c.sk.huoqiu && p.mp >= 4) sk = 'huoqiu';
      if (sk) { if (SKILLS[sk].tgt) { if (d <= SKILLS[sk].range) { useSkill(sk, t); return null; } return { type: 'skill', id: sk, tgt: t }; } useSkill(sk); return null; }
    }
    if (c.cls === 'tao') {
      if (c.sk.shidu && (t.boss || t.elite || t.mhp > p.mhp) && !t.buffs.poison && bagCount('dug') && p.mp >= 5 && d <= 7) { useSkill('shidu', t); return null; }
      if (c.sk.huofu && bagCount('fu') && p.mp >= 4) { if (d <= 8) { useSkill('huofu', t); return null; } return { type: 'skill', id: 'huofu', tgt: t }; }
    }
    if (c.cls === 'war') { if (c.sk.liehuo && (p.cd.liehuo || 0) < G.t && !p.liehuo && p.mp >= 12 && d <= 2) { useSkill('liehuo'); return null; } }
    return { type: 'attack', tgt: t, auto: 1 };
  }
  // roam
  if (!p.roam || cheb(p, p.roam) < 2 || G.t > p.roamT) { p.roam = map.randFree(Math.random, p, 10) || map.start; p.roamT = G.t + 12; }
  return { type: 'move', x: p.roam.x, y: p.roam.y, auto: 1 };
}
function updateMon(m, dt) {
  var map = G.map, p = G.player;
  if (m.dead) return;
  if (m.mt < 1) { m.mt = Math.min(1, m.mt + dt / m.md); m.wph += dt / m.md * .5; }
  // dots & buffs
  var b = m.buffs;
  if (b.poison) { if (G.t >= b.poison.next) { b.poison.next = G.t + 1; damage(m, b.poison.dmg, b.poison.src); m.hitByP = m.kind === 'm' ? 1 : 0; if (m.dead) return; } if (G.t > b.poison.until) delete b.poison; }
  if (b.redpoison && G.t > b.redpoison.until) delete b.redpoison;
  for (var bk in b) if (b[bk].until && G.t > b[bk].until && bk !== 'poison') delete b[bk];
  if (m.act) { m.act.t += dt / m.act.dur; if (!m.act.done && m.act.t >= m.act.hitAt) { m.act.done = true; m.act.fn && m.act.fn(); } if (m.act.t >= 1) m.act = null; }
  if (m.busy() || (m.stunT || 0) > G.t || (m.freezeT || 0) > G.t) return;
  if (m.kind === 'pet') return petAI(m, dt);
  if (cheb(m, p) > 22 && !m.target) return; // sleep far away
  var T = m.T;
  if (m.dormant) { if (cheb(m, p) <= 2 && !p.dead) { m.dormant = false; floatText(m, '苏醒', '#a0e0ff', 12); } else return; }
  var tg = m.target;
  if (tg && (tg.dead || !tg.onMap || cheb(m, tg) > 16 || tg.buffs.invis)) tg = m.target = null;
  if (!tg && (T.ag !== 0) && !p.dead && !p.buffs.invis && cheb(m, p) <= (m.boss ? 8 : 6) && !map.def.safe) tg = m.target = p;
  if (!tg && T.ag !== 0) { var pet = G.pets.filter(function (q) { return !q.buffs.invis && cheb(q, m) <= 5; })[0]; if (pet) tg = m.target = pet; }
  if (m.boss) bossAI(m);
  if (m.busy()) return;
  if (!tg) { if (!T.still && RND() < dt * .25) { var d = RND() * 8 | 0; if (cheb({ x: m.x + DIRS[d][0], y: m.y + DIRS[d][1] }, m.home) < 7) step(m, d, m.spd * 1.6); } return; }
  var dist = cheb(m, tg);
  if ((m.nextAtk || 0) > G.t) { if (dist > 1 && !T.r && !T.still) moveToward(m, tg); return; }
  if (T.r && dist <= m.range && dist >= 1) { monRanged(m, tg); return; }
  if (dist <= 1) { monMelee(m, tg); return; }
  if (!T.still) moveToward(m, tg);
}
function moveToward(m, tg) {
  var spd = m.spd * ((m.slowT || 0) > G.t ? 1.8 : 1);
  if (stepToward(m, tg.x, tg.y, spd)) return;
  if ((m.pathT || 0) < G.t) { m.pathT = G.t + 1.2; var path = findPath(G.map, m.x, m.y, tg.x, tg.y, 600, false, true); if (path && path.length) { var n = path[0]; step(m, dirOf(n.x - m.x, n.y - m.y), spd); } }
}
function monMelee(m, tg) {
  faceTo(m, tg); m.nextAtk = G.t + m.acd;
  m.act = { type: 'atk', t: 0, dur: .6, hitAt: .5, fn: function () {
    if (tg.dead || cheb(m, tg) > 1) return; var dmg = physDmg(m, tg); damage(tg, dmg, m);
    if (m.T.poison && dmg > 0 && RND() < .2 && !tg.buffs.poison) { tg.buffs.poison = { until: G.t + 6, next: G.t + 1, dmg: Math.max(1, m.L / 6 | 0), src: m }; if (tg.kind === 'p') addLog('你中毒了', '#80ff80'); }
  } };
}
function monRanged(m, tg) {
  faceTo(m, tg); m.nextAtk = G.t + m.acd * 1.1; var kind = m.T.r;
  m.act = { type: m.T.o && m.T.o.weapon === 'bow' ? 'atk' : 'cast', t: 0, dur: .6, hitAt: .5, fn: function () {
    if (tg.dead) return;
    var dmgF = function () { return kind === 'arrow' ? physDmg(m, tg, { mult: .9 }) : magDmg(m, tg, 'mc', 1, 0); };
    if (kind === 'bolt') { fxBolt(tg, '#b0d0ff'); SND.play('thunder'); damage(tg, dmgF(), m); }
    else { if (kind === 'arrow') SND.play('arrow'); else SND.play('fire'); projectile(m, tg, kind === 'arrow' ? 'arrow' : kind === 'spit' ? 'spit' : kind === 'blood' ? 'blood' : 'fire', function () { damage(tg, dmgF(), m); }); }
  } };
}
function bossAI(m) {
  var p = G.player, T = m.T;
  if (!m.target) return;
  if (T.summon && G.t > (m.nextSummon || 0)) { m.nextSummon = G.t + (T.final ? 9 : 14); var alive = G.map.mons.filter(function (x) { return x.minionOf === m.id && !x.dead; }).length; if (alive < (T.final ? 6 : 4)) { for (var i = 0; i < (T.final ? 3 : 2); i++) { var q = G.map.freeNear(m.x, m.y, 1, 3); var mm = makeMon(T.summon, MONS[T.summon].L + (m.T.final ? 0 : 2), G.map, q.x, q.y, { minion: 1 }); mm.minion = 1; mm.minionOf = m.id; mm.target = m.target; mm.exp = Math.round(mm.exp * .5); } fxRing(m, '#ff40ff', 80, .7); SND.play('summon'); floatText(m, '召唤！', '#ff80ff', 16); } }
  if ((T.aoe || T.final) && G.t > (m.nextSkill || 0) && cheb(m, m.target) <= 6) {
    m.nextSkill = G.t + (T.final ? 6 : 8); var tg = m.target;
    m.act = { type: 'cast', t: 0, dur: 1.0, hitAt: .7, fn: function () {
      var cx = tg.x, cy = tg.y, kind = T.aoe;
      if (kind === 'fire') { SND.play('boom'); fxBoom(cx, cy, '#ff6020', 1.6); }
      else if (kind === 'bolt') { SND.play('thunder'); for (var j = 0; j < 5; j++) fxBolt({ px: function () { return (cx + ri(-1, 1)) * TW + TW / 2; }, py: function () { return (cy + ri(-1, 1)) * TH + TH / 2; } }, '#c0e0ff'); }
      else { SND.play('boom'); fxBlood(cx, cy); }
      [G.player].concat(G.pets).forEach(function (a) { if (!a.dead && Math.max(Math.abs(a.x - cx), Math.abs(a.y - cy)) <= 2) damage(a, magDmg(m, a, 'mc', 1.25, m.L * .4), m); });
    } };
    floatText(m, T.final ? '血月降临' : '怒吼', '#ff4040', 18, true);
  }
}
function petAI(m, dt) {
  var p = G.player, d = cheb(m, p);
  if (d > 12) { unplace(m, G.map); place(m, G.map, p.x, p.y); m.target = null; return; }
  var tg = m.target; if (tg && (tg.dead || !isEnemy(m, tg) || cheb(tg, p) > 10)) tg = m.target = null;
  if (!tg) { var pt = G.target && !G.target.dead && isEnemy(m, G.target) && cheb(G.target, p) <= 9 ? G.target : null; if (!pt) pt = G.map.mons.filter(function (x) { return x.kind === 'm' && !x.dead && x.target && (x.target === p || x.target === m) && cheb(x, m) <= 8; })[0]; if (!pt && G.auto) pt = nearestEnemy(m, 5); if (pt && !p.buffs.invis) tg = m.target = pt; }
  if (tg) {
    var dist = cheb(m, tg);
    if ((m.nextAtk || 0) > G.t) { if (dist > 1) moveToward(m, tg); return; }
    if (m.T.r && dist <= 4) { faceTo(m, tg); m.nextAtk = G.t + m.acd; m.act = { type: 'cast', t: 0, dur: .5, hitAt: .4, fn: function () { if (tg.dead) return; SND.play('fire'); projectile(m, tg, 'fire', function () { damage(tg, magDmg(m, tg, 'mc', 1.2, 4), m); tg.hitByP = 1; }); } }; return; }
    if (dist <= 1) { faceTo(m, tg); m.nextAtk = G.t + m.acd * .8; m.act = { type: 'atk', t: 0, dur: .55, hitAt: .5, fn: function () { if (!tg.dead && cheb(m, tg) <= 1) { damage(tg, physDmg(m, tg, { mult: 1.1 }), m); tg.hitByP = 1; } } }; return; }
    moveToward(m, tg); return;
  }
  if (d > 2) moveToward(m, p);
}
function updateWorld(dt) {
  G.t += dt; var map = G.map, i;
  for (i = _timers.length - 1; i >= 0; i--) if (G.t >= _timers[i].at) { var tm = _timers.splice(i, 1)[0]; tm.fn(); }
  var p = G.player;
  // player buffs
  var pb = p.buffs, ch = false; for (var k in pb) { if (k === 'poison') { if (G.t >= pb.poison.next) { pb.poison.next = G.t + 1; damage(p, pb.poison.dmg, pb.poison.src); } if (G.t > pb.poison.until) { delete pb.poison; } continue; } if (pb[k].until && G.t > pb[k].until) { delete pb[k]; ch = true; addLog({ shield: '魔法盾', invis: '隐身', shensheng: '神圣战甲术', youling: '幽灵盾' }[k] + ' 效果结束', '#a0a0a0'); } }
  if (ch) recalc(p);
  updatePlayer(dt);
  for (i = 0; i < map.mons.length; i++) updateMon(map.mons[i], dt);
  // pets' own timers
  G.pets.forEach(function (pt) { for (var k2 in pt.buffs) if (pt.buffs[k2].until && G.t > pt.buffs[k2].until) delete pt.buffs[k2]; pt.regT = (pt.regT || 0) + dt; if (pt.regT > 3) { pt.regT = 0; pt.hp = Math.min(pt.mhp, pt.hp + Math.ceil(pt.mhp * .02)); } });
  // corpses
  for (i = map.mons.length - 1; i >= 0; i--) { var m = map.mons[i]; if (m.dead && G.t - m.deadT > 2.5) map.mons.splice(i, 1); }
  // respawn
  if (map.respawnQ) for (i = map.respawnQ.length - 1; i >= 0; i--) if (G.t >= map.respawnQ[i].at) { var r = map.respawnQ.splice(i, 1)[0]; spawnOne(map, r.tid); }
  if (map.def.last && map.def.zone && map.def.zone.boss && (map.bossChk || 0) < G.t) { map.bossChk = G.t + 5; spawnBoss(map); }
  // firewalls
  for (i = map.fire.length - 1; i >= 0; i--) { var f = map.fire[i]; if (G.t > f.until) { map.fire.splice(i, 1); continue; } if (G.t >= f.next) { f.next = G.t + .9; var mm = monAt(f.x, f.y); if (mm && isEnemy(p, mm)) { damage(mm, f.dmg(mm), p); mm.hitByP = 1; } } }
  // ground item decay
  for (i = map.items.length - 1; i >= 0; i--) if (G.t - map.items[i].t > 180) map.items.splice(i, 1);
  // fx
  for (i = G.fx.length - 1; i >= 0; i--) if (G.fx[i].upd(dt) === false) G.fx.splice(i, 1);
  for (i = G.parts.length - 1; i >= 0; i--) { var q = G.parts[i]; q.life -= dt; if (q.life <= 0) { G.parts.splice(i, 1); continue; } q.x += q.vx * dt; q.y += q.vy * dt; q.vy += (q.g || 0) * dt; }
  for (i = G.texts.length - 1; i >= 0; i--) { var tx = G.texts[i]; tx.t += dt; if (tx.t > tx.dur) G.texts.splice(i, 1); }
  if (G.target && (G.target.dead || !G.target.onMap)) G.target = null;
  p.c.play += dt;
  G.saveT = (G.saveT || 0) + dt; if (G.saveT > 20) { G.saveT = 0; saveGame(); }
}

/* ---------------- fx ---------------- */
function part(x, y, vx, vy, life, col, size, g, add) { if (G.parts.length > 600) return; G.parts.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, c: col, s: size, g: g, add: add }); }
function projectile(src, tgt, kind, onHit) {
  var x = src.px(), y = src.py() - 26, spd = kind === 'arrow' ? 620 : 420;
  G.fx.push({ top: 1, upd: function (dt) { if (tgt.dead && !this.lx) { return false; } var tx = tgt.dead ? this.lx : tgt.px(), ty = tgt.dead ? this.ly : tgt.py() - 22; this.lx = tx; this.ly = ty; var dx = tx - x, dy = ty - y, d = Math.hypot(dx, dy); this.a = Math.atan2(dy, dx); if (d < spd * dt + 4) { if (!tgt.dead) onHit(); if (kind === 'fire' || kind === 'fu' || kind === 'blood') for (var i = 0; i < 10; i++) part(tx, ty, (RND() - .5) * 120, (RND() - .5) * 120, .35, kind === 'fu' ? '#ffe060' : kind === 'blood' ? '#ff2040' : '#ff8020', 3, 0, 1); return false; } x += dx / d * spd * dt; y += dy / d * spd * dt; if (kind !== 'arrow') part(x, y, (RND() - .5) * 20, (RND() - .5) * 20, .3, kind === 'fu' ? '#ffd040' : kind === 'spit' ? '#a0ff40' : kind === 'blood' ? '#ff3050' : '#ff7020', kind === 'fu' ? 2.5 : 3.5, 0, 1); },
    draw: function (c) { c.save(); c.translate(x, y); c.rotate(this.a || 0);
      if (kind === 'arrow') { c.strokeStyle = '#d8c8a0'; c.lineWidth = 2; c.beginPath(); c.moveTo(-12, 0); c.lineTo(6, 0); c.stroke(); c.fillStyle = '#ccc'; c.beginPath(); c.moveTo(9, 0); c.lineTo(4, -3); c.lineTo(4, 3); c.fill(); }
      else if (kind === 'fu') { c.rotate(G.t * 12); c.fillStyle = '#ffe060'; c.fillRect(-4, -6, 8, 12); c.strokeStyle = '#c02020'; c.lineWidth = 1; c.strokeRect(-3, -4, 6, 8); }
      else { var col = kind === 'spit' ? '160,255,60' : kind === 'blood' ? '255,40,70' : '255,140,40'; var g = c.createRadialGradient(0, 0, 1, 0, 0, 12); g.addColorStop(0, 'rgba(255,255,220,1)'); g.addColorStop(.4, 'rgba(' + col + ',.9)'); g.addColorStop(1, 'rgba(' + col + ',0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 12, 0, 7); c.fill(); }
      c.restore(); } });
}
function fxBolt(t, col) {
  var x = t.px(), y = t.py() - 20, life = .35, segs = [], yy = y - 260, xx = x + (RND() - .5) * 40; segs.push([xx, yy]); while (yy < y) { yy += 18 + RND() * 16; xx += (RND() - .5) * 30; segs.push([xx, Math.min(yy, y)]); } segs[segs.length - 1] = [x, y];
  col = col || '#d8ecff'; G.flash = { c: 'rgba(200,220,255,.18)', t: .12 };
  G.fx.push({ top: 1, t: 0, upd: function (dt) { this.t += dt; return this.t < life; }, draw: function (c) { var a = 1 - this.t / life; c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = col; c.shadowColor = '#80b0ff'; c.shadowBlur = 14; c.globalAlpha = a; c.lineWidth = 3; c.beginPath(); segs.forEach(function (s, i) { i ? c.lineTo(s[0], s[1]) : c.moveTo(s[0], s[1]); }); c.stroke(); c.lineWidth = 1; c.strokeStyle = '#fff'; c.stroke(); c.restore(); } });
  for (var i = 0; i < 12; i++) part(x, y, (RND() - .5) * 160, -RND() * 120, .4, '#c0e0ff', 2.5, 300, 1);
}
function fxRing(e, col, r, life) { var x = e.px(), y = e.py(); G.fx.push({ t: 0, upd: function (dt) { this.t += dt; return this.t < life; }, draw: function (c) { var k = this.t / life; c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1 - k; c.strokeStyle = col; c.lineWidth = 4 * (1 - k) + 1; c.beginPath(); c.ellipse(x, y, r * k + 8, (r * k + 8) * .55, 0, 0, 7); c.stroke(); c.restore(); } }); }
function fxBoom(tx, ty, col, s) { var x = tx * TW + TW / 2, y = ty * TH + TH / 2; G.shake = Math.max(G.shake || 0, 6 * s); for (var i = 0; i < 40 * s; i++) { var a = RND() * 7, v = 60 + RND() * 200 * s; part(x, y - 10, Math.cos(a) * v, Math.sin(a) * v * .6 - 40, .5 + RND() * .4, i % 3 ? col : '#ffe080', 3 + RND() * 3, 120, 1); } fxRingXY(x, y, col, 60 * s, .45); }
function fxRingXY(x, y, col, r, life) { G.fx.push({ t: 0, upd: function (dt) { this.t += dt; return this.t < life; }, draw: function (c) { var k = this.t / life; c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1 - k; var g = c.createRadialGradient(x, y, 0, x, y, r * k + 10); g.addColorStop(0, 'rgba(255,255,200,.0)'); g.addColorStop(.7, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(x, y, r * k + 10, (r * k + 10) * .6, 0, 0, 7); c.fill(); c.restore(); } }); }
function fxFlame(X, Y, delay) { var x = X * TW + TW / 2, y = Y * TH + TH / 2; setTimeoutG(delay, function () { for (var i = 0; i < 12; i++) part(x + (RND() - .5) * 30, y, (RND() - .5) * 30, -60 - RND() * 90, .5 + RND() * .3, i % 2 ? '#ff6010' : '#ffc040', 4 + RND() * 3, -40, 1); }); }
function fxIce(X, Y) { var x = X * TW + TW / 2, y = Y * TH + TH / 2; G.flash = { c: 'rgba(160,220,255,.2)', t: .15 }; for (var i = 0; i < 60; i++) { var a = RND() * 7, v = 40 + RND() * 160; part(x + Math.cos(a) * 20, y - 150 - RND() * 100, Math.cos(a) * v * .3, 300 + RND() * 200, .5 + RND() * .3, i % 2 ? '#c0f0ff' : '#ffffff', 2 + RND() * 3, 0, 1); } setTimeoutG(.35, function () { fxRingXY(x, y, 'rgba(140,210,255,.8)', 100, .6); for (var i = 0; i < 30; i++) { var a = RND() * 7, v = 60 + RND() * 160; part(x, y, Math.cos(a) * v, Math.sin(a) * v * .55, .6, '#d0f4ff', 3, 0, 1); } }); }
function fxBeam(p, ex, ey, col) { var x0 = p.px(), y0 = p.py() - 24, x1 = ex * TW + TW / 2, y1 = ey * TH + TH / 2 - 20; G.fx.push({ top: 1, t: 0, upd: function (dt) { this.t += dt; return this.t < .35; }, draw: function (c) { var a = 1 - this.t / .35; c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = a; c.strokeStyle = col; c.shadowColor = '#60a0ff'; c.shadowBlur = 16; c.lineWidth = 8 * a + 2; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke(); c.restore(); } }); }
function fxCloud(e, col) { var x = e.px(), y = e.py() - 20; for (var i = 0; i < 20; i++) part(x + (RND() - .5) * 20, y + (RND() - .5) * 10, (RND() - .5) * 40, -20 - RND() * 30, .8, col, 4 + RND() * 4, 0, 0); }
function fxSpark(e, col) { var x = e.px(), y = e.py(); for (var i = 0; i < 16; i++) part(x + (RND() - .5) * 26, y - RND() * 30, 0, -40 - RND() * 50, .8, col, 2.5, 0, 1); }
function fxDust(e) { var x = e.px(), y = e.py(); for (var i = 0; i < 16; i++) part(x + (RND() - .5) * 30, y, (RND() - .5) * 80, -20 - RND() * 30, .5, 'rgba(180,160,120,.8)', 4, 60, 0); }
function fxCrescent(p) { var x = p.px(), y = p.py() - 18, a0 = Math.atan2(DIRS[p.dir][1] * .6, DIRS[p.dir][0]); G.fx.push({ top: 1, t: 0, upd: function (dt) { this.t += dt; return this.t < .28; }, draw: function (c) { var k = this.t / .28; c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1 - k; c.strokeStyle = '#e8f4ff'; c.shadowColor = '#80c0ff'; c.shadowBlur = 10; c.lineWidth = 6 * (1 - k) + 1; c.beginPath(); c.ellipse(x, y, 44 + k * 10, 26 + k * 6, 0, a0 - 1.9 + k * .6, a0 + 1.9 - k * .6); c.stroke(); c.restore(); } }); }
function fxThrust(p) { var x = p.px(), y = p.py() - 20, dx = DIRS[p.dir][0], dy = DIRS[p.dir][1] * .66; G.fx.push({ top: 1, t: 0, upd: function (dt) { this.t += dt; return this.t < .22; }, draw: function (c) { var k = this.t / .22; c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 1 - k; c.strokeStyle = '#fff6c0'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + dx * 20, y + dy * 20); c.lineTo(x + dx * (60 + 40 * k), y + dy * (60 + 40 * k)); c.stroke(); c.restore(); } }); }
function fxBlood(X, Y) { var x = X * TW + TW / 2, y = Y * TH + TH / 2; G.flash = { c: 'rgba(255,0,30,.22)', t: .3 }; G.shake = 10; for (var i = 0; i < 50; i++) part(x + (RND() - .5) * 140, y - 200 - RND() * 80, 0, 400 + RND() * 150, .5 + RND() * .2, i % 2 ? '#ff2040' : '#a00010', 3, 0, 1); setTimeoutG(.4, function () { fxRingXY(x, y, 'rgba(255,30,60,.8)', 110, .6); }); }
function levelFx(p) { var x = p.px(), y = p.py(); G.flash = { c: 'rgba(255,230,140,.25)', t: .35 }; G.fx.push({ top: 1, t: 0, upd: function (dt) { this.t += dt; x = p.px(); y = p.py(); return this.t < 1.6; }, draw: function (c) { var k = this.t / 1.6, a = k < .2 ? k / .2 : 1 - (k - .2) / .8; c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = a; var g = c.createLinearGradient(x - 26, 0, x + 26, 0); g.addColorStop(0, 'rgba(255,200,60,0)'); g.addColorStop(.5, 'rgba(255,240,170,.9)'); g.addColorStop(1, 'rgba(255,200,60,0)'); c.fillStyle = g; c.fillRect(x - 26, y - 220, 52, 222); c.strokeStyle = 'rgba(255,220,120,' + a + ')'; c.lineWidth = 3; for (var i = 0; i < 3; i++) { var r = ((k * 2 + i / 3) % 1) * 60 + 10; c.beginPath(); c.ellipse(x, y, r, r * .5, 0, 0, 7); c.stroke(); } c.restore(); } }); for (var i = 0; i < 50; i++) part(x + (RND() - .5) * 40, y - RND() * 30, (RND() - .5) * 30, -80 - RND() * 160, 1.2, i % 2 ? '#ffe080' : '#fff', 2.5, 0, 1); }

/* ---------------- save / load ---------------- */
var SAVE_KEY = 'lcby_slots_v1';
function loadSlots() { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || [null, null, null]; } catch (e) { return [null, null, null]; } }
function saveGame() {
  if (!G.player || G.slot === undefined) return; var p = G.player, c = p.c;
  c.x = p.x; c.y = p.y; c.hp = Math.round(p.hp); c.mp = Math.round(p.mp); c.map = G.map.id;
  if (G.map.def.zone && p.dead) { c.map = townOf(G.map); c.x = 25; c.y = 28; }
  c.pets = G.pets.filter(function (pt) { return pt.summon; }).map(function (pt) { return { tid: pt.tid, L: pt.L, hp: pt.hp }; });
  c.boss = G.save.boss; c.saved = Date.now();
  var s = loadSlots(); s[G.slot] = c; try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) {}
}
function startGame(slot, c) {
  G.slot = slot; G.save = c; c.boss = c.boss || {}; c.set = c.set || {}; G.maps = {}; G.pets = []; G.t = 0; G.log = []; G.auto = false;
  SND.setOn(c.set.sound !== 0); SND.musicOn = c.set.music !== 0;
  var p = G.player = makePlayer(c);
  var mapId = MAPS[c.map] ? c.map : 'town1';
  enterMap(mapId, c.x, c.y);
  (c.pets || []).forEach(function (pp) { summonPet(pp.tid, pp.L); var pt = G.pets[G.pets.length - 1]; pt.hp = Math.min(pt.mhp, pp.hp || pt.mhp); });
  addLog('欢迎来到【龙城霸业】，' + c.name + '！', '#ffd040');
  if (c.lv === 1 && !c.exp) addLog('出城门向南即是青石郊野。手机：左下摇杆移动，右下攻击；可开启“挂机”自动打怪。', '#c0e0ff');
}
