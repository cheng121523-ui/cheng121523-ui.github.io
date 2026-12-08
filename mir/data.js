'use strict';
/* 龙城霸业 — data tables (all names/stats original) */
var TW = 48, TH = 32, MAXLV = 45;
var CLS = { war: { n: '战士', c: '#e8b552', key: 'dc' }, mage: { n: '法师', c: '#6fb4ff', key: 'mc' }, tao: { n: '道士', c: '#7fe08a', key: 'sc' } };
function expNeed(l) { return Math.floor(60 + 22 * Math.pow(l, 2.35)); }
function monExp(L) { return Math.max(4, Math.round(expNeed(L) / (5.5 + L * 1.15))); }

function baseStats(cls, L) {
  var s = { dc: [0, 0], mc: [0, 0], sc: [0, 0], ac: [0, 0], mac: [0, 0], hp: 0, mp: 0, acc: 5, agi: 5, luck: 0 };
  if (cls === 'war') { s.hp = Math.round(19 + L * 7 + L * L * 0.55); s.mp = Math.round(8 + L * 2.2); s.dc = [1 + (L / 8 | 0), 2 + (L / 4 | 0)]; s.ac = [L / 9 | 0, L / 5 | 0]; s.mac = [0, L / 12 | 0]; s.acc = 6 + (L / 10 | 0); s.agi = 5 + (L / 12 | 0); }
  else if (cls === 'mage') { s.hp = Math.round(16 + L * 3.6 + L * L * 0.15); s.mp = Math.round(20 + L * 5 + L * L * 0.5); s.dc = [0, 1 + (L / 12 | 0)]; s.mc = [1 + (L / 8 | 0), 2 + (L / 4 | 0)]; s.ac = [0, L / 10 | 0]; s.mac = [L / 12 | 0, L / 7 | 0]; s.acc = 5; s.agi = 6 + (L / 10 | 0); }
  else { s.hp = Math.round(17 + L * 4.6 + L * L * 0.29); s.mp = Math.round(15 + L * 3.5 + L * L * 0.3); s.dc = [0, 2 + (L / 8 | 0)]; s.sc = [1 + (L / 8 | 0), 2 + (L / 4 | 0)]; s.ac = [L / 12 | 0, L / 7 | 0]; s.mac = [L / 10 | 0, L / 6 | 0]; s.acc = 6; s.agi = 8 + (L / 8 | 0); }
  return s;
}

/* ---------------- skills ---------------- */
var SKILLS = {
  jianshu: { n: '基本剑术', cls: 'war', lv: 7, passive: 1, d: '被动：提高准确与攻击力。' },
  gongsha: { n: '强攻剑术', cls: 'war', lv: 19, passive: 1, d: '被动：每隔几次攻击打出一记强力重击。' },
  cisha: { n: '穿刺剑术', cls: 'war', lv: 25, toggle: 1, d: '开关：攻击可刺穿身后第二格的敌人，无视其防御。' },
  banyue: { n: '半月斩', cls: 'war', lv: 28, toggle: 1, mp: 3, d: '开关：弧形横斩，伤及身前与两侧的所有敌人。' },
  chongzhuang: { n: '蛮力冲撞', cls: 'war', lv: 30, mp: 10, cd: 6, d: '向前冲撞，把挡路的怪物撞开并击晕。' },
  liehuo: { n: '烈焰剑法', cls: 'war', lv: 35, mp: 12, cd: 9, d: '烈焰附剑，下一次攻击造成数倍伤害。' },
  huoqiu: { n: '火球术', cls: 'mage', lv: 7, mp: 4, tgt: 1, range: 8, d: '射出一枚火球攻击目标。' },
  kangju: { n: '抗拒火环', cls: 'mage', lv: 12, mp: 8, cd: 2, d: '爆出火环，把身边的怪物推开。' },
  youhuo: { n: '魅惑之光', cls: 'mage', lv: 13, mp: 8, tgt: 1, range: 6, d: '使低等级的怪物成为你的随从。' },
  diyuhuo: { n: '炼狱火', cls: 'mage', lv: 16, mp: 10, tgt: 1, range: 6, d: '向前方喷出一道火焰。' },
  leidian: { n: '雷电术', cls: 'mage', lv: 17, mp: 9, tgt: 1, range: 9, d: '从天降下雷电，重创单个目标。' },
  shunyi: { n: '瞬移术', cls: 'mage', lv: 19, mp: 15, cd: 3, d: '随机传送到本地图另一处。' },
  baolie: { n: '爆炎术', cls: 'mage', lv: 22, mp: 14, tgt: 1, range: 8, d: '在目标处引发爆炸，波及周围。' },
  huoqiang: { n: '火墙术', cls: 'mage', lv: 24, mp: 20, tgt: 1, range: 7, cd: 1, d: '在目标处燃起一片持续灼烧的火墙。' },
  jiguang: { n: '疾光术', cls: 'mage', lv: 26, mp: 16, tgt: 1, range: 8, d: '放出一道贯穿直线的强光电流。' },
  leiguang: { n: '炼狱雷光', cls: 'mage', lv: 30, mp: 22, d: '召下雷暴，轰击身边所有敌人。' },
  mofadun: { n: '魔法盾', cls: 'mage', lv: 31, mp: 30, cd: 2, d: '以魔力护体，大幅减少受到的伤害。' },
  bingpaoxiao: { n: '冰霜咆哮', cls: 'mage', lv: 35, mp: 30, tgt: 1, range: 8, d: '寒冰风暴冻伤目标周围大片敌人并减速。' },
  zhiyu: { n: '治愈术', cls: 'tao', lv: 7, mp: 5, d: '恢复自己或随从的生命。' },
  jingshen: { n: '精神力战法', cls: 'tao', lv: 9, passive: 1, d: '被动：提高准确与道术伤害。' },
  shidu: { n: '施毒术', cls: 'tao', lv: 14, mp: 5, tgt: 1, range: 7, item: 'powder', d: '用毒粉使目标中毒（绿毒持续掉血，红毒降低防御）。' },
  huofu: { n: '灵魂火符', cls: 'tao', lv: 18, mp: 4, tgt: 1, range: 8, item: 'fu', d: '掷出燃烧的符咒攻击目标，消耗护身符。' },
  kulou: { n: '召唤骷髅', cls: 'tao', lv: 19, mp: 15, item: 'fu', d: '召唤一名骷髅随从作战。' },
  yinshen: { n: '隐身术', cls: 'tao', lv: 20, mp: 10, item: 'fu', d: '一段时间内怪物看不见你。' },
  qunyin: { n: '集体隐身术', cls: 'tao', lv: 21, mp: 18, item: 'fu', d: '自己与随从一同隐身，持续更久。' },
  youlingdun: { n: '幽灵盾', cls: 'tao', lv: 22, mp: 20, item: 'fu', cd: 1, d: '提升自己和随从的魔法防御。' },
  shensheng: { n: '神圣战甲术', cls: 'tao', lv: 25, mp: 20, item: 'fu', cd: 1, d: '提升自己和随从的物理防御。' },
  kunmo: { n: '困魔咒', cls: 'tao', lv: 28, mp: 20, tgt: 1, range: 7, item: 'fu', cd: 4, d: '困住目标周围的怪物，使其无法移动。' },
  qunzhi: { n: '群体治疗术', cls: 'tao', lv: 33, mp: 25, d: '治疗自己与身边所有随从。' },
  shenshou: { n: '召唤灵兽', cls: 'tao', lv: 35, mp: 30, item: 'fu', d: '召唤强大的灵兽随从（会替换骷髅）。' }
};
var SKILL_ICON = { war: '#c9862e', mage: '#3e7fd6', tao: '#3a9f52' };
function skillTrainNeed(id, lv) { var b = SKILLS[id].lv; return [Math.round(30 + b * 3), Math.round(80 + b * 7), Math.round(160 + b * 12)][lv] || 1e9; }

/* ---------------- items ---------------- */
var ITEMS = {};
function I(id, o) { o.id = id; ITEMS[id] = o; return o; }
I('hp1', { n: '小红药', type: 'pot', hp: 60, price: 15 });
I('hp2', { n: '中红药', type: 'pot', hp: 140, price: 40 });
I('hp3', { n: '大红药', type: 'pot', hp: 320, price: 100 });
I('mp1', { n: '小蓝药', type: 'pot', mp: 70, price: 18 });
I('mp2', { n: '中蓝药', type: 'pot', mp: 170, price: 48 });
I('mp3', { n: '大蓝药', type: 'pot', mp: 380, price: 115 });
I('sun', { n: '日华水', type: 'pot', hp: 200, mp: 120, instant: 1, price: 130 });
I('sun2', { n: '强效日华水', type: 'pot', hp: 500, mp: 300, instant: 1, price: 320 });
I('huicheng', { n: '回城卷', type: 'scroll', price: 60 });
I('suiji', { n: '随机卷', type: 'scroll', price: 40 });
I('fu', { n: '护身符', type: 'fu', price: 3, bulk: 50 });
I('dug', { n: '绿毒粉', type: 'powder', price: 4, bulk: 50 });
I('dur', { n: '红毒粉', type: 'powder', price: 4, bulk: 50 });
for (var sk in SKILLS) I('book_' + sk, { n: '技能书·' + SKILLS[sk].n, type: 'book', skill: sk, cls: SKILLS[sk].cls, lv: SKILLS[sk].lv, price: Math.round(60 + Math.pow(SKILLS[sk].lv, 2.15) * 4) });
['chongzhuang', 'liehuo', 'mofadun', 'bingpaoxiao', 'leiguang', 'qunzhi', 'shenshou'].forEach(function (s) { ITEMS['book_' + s].rare = 1; ITEMS['book_' + s].price *= 3; });

function E(id, n, slot, cls, lv, st, price, ex) { var o = { n: n, type: 'equip', slot: slot, cls: cls, lv: lv, st: st, price: price }; for (var k in ex || {}) o[k] = ex[k]; return I(id, o); }
/* weapons: wt = draw type */
E('mujian', '木剑', 'weapon', null, 1, { dc: [2, 5] }, 60, { wt: 'sword', shop: 1, c: '#b08850' });
E('qingtongjian', '青铜剑', 'weapon', null, 5, { dc: [3, 7], acc: 1 }, 220, { wt: 'sword', shop: 1, c: '#c4914a' });
E('tiejian', '铁剑', 'weapon', null, 10, { dc: [5, 10] }, 600, { wt: 'sword', shop: 1, c: '#c9ccd0' });
E('duanjian', '短刃', 'weapon', null, 12, { dc: [3, 12], acc: 1 }, 800, { wt: 'dagger', shop: 1, c: '#d8dde2' });
E('qingtongfu', '青铜斧', 'weapon', 'war', 13, { dc: [0, 16] }, 1000, { wt: 'axe', shop: 1, c: '#c4914a' });
E('xuanmuzhang', '玄木杖', 'weapon', 'mage', 10, { dc: [1, 5], mc: [1, 3] }, 900, { wt: 'staff', shop: 1, c: '#7a5532', orb: '#5ab0ff' });
E('yinlinjian', '银鳞剑', 'weapon', 'tao', 13, { dc: [2, 8], sc: [1, 3] }, 1100, { wt: 'sword', shop: 1, c: '#e6eef6' });
E('bafangfu', '八方斧', 'weapon', 'war', 19, { dc: [2, 19] }, 2600, { wt: 'axe', shop: 1, c: '#a9b0b8' });
E('canghaizhang', '沧海杖', 'weapon', 'mage', 19, { dc: [2, 9], mc: [1, 5] }, 2600, { wt: 'staff', shop: 1, c: '#2d5f8a', orb: '#7ff0ff' });
E('taijigun', '太极棍', 'weapon', 'tao', 22, { dc: [4, 12], sc: [2, 5] }, 3600, { wt: 'staff', shop: 2, c: '#3b2a1a', orb: '#f0f0f0' });
E('luoshadao', '罗刹刀', 'weapon', 'war', 22, { dc: [3, 24] }, 3800, { wt: 'blade', shop: 2, c: '#c8c0d0' });
E('ningbingren', '凝冰刃', 'weapon', 'war', 25, { dc: [9, 24], acc: 1 }, 6200, { wt: 'sword', shop: 2, c: '#a8e4ff', glow: '#8fdcff' });
E('xianyuezhang', '弦月杖', 'weapon', 'mage', 25, { dc: [5, 12], mc: [2, 7] }, 6000, { wt: 'staff', shop: 2, c: '#c9d6e8', orb: '#ffe680' });
E('fumoren', '伏魔刃', 'weapon', 'tao', 25, { dc: [6, 13], sc: [2, 7] }, 6000, { wt: 'sword', shop: 2, c: '#e8d8a0', glow: '#ffe9a0' });
E('lianyufu', '炼狱斧', 'weapon', 'war', 26, { dc: [0, 30] }, 9000, { wt: 'axe', c: '#d06a3a', glow: '#ff7a30' });
E('xieyinren', '嗜血刃', 'weapon', null, 30, { dc: [4, 26], mc: [1, 5], acc: 1 }, 11000, { wt: 'blade', c: '#c0303a', glow: '#ff3040' });
E('duanzui', '断罪之杖', 'weapon', 'war', 31, { dc: [0, 38] }, 15000, { wt: 'mace', c: '#8a8f99', glow: '#ff9d3a', rare: 1 });
E('guyufazhang', '骨玉法杖', 'weapon', 'mage', 31, { dc: [2, 10], mc: [3, 10] }, 15000, { wt: 'staff', c: '#e8e0c8', orb: '#c070ff', glow: '#c070ff', rare: 1 });
E('longlinjian', '龙鳞剑', 'weapon', 'tao', 31, { dc: [6, 16], sc: [3, 9] }, 15000, { wt: 'sword', c: '#7fe0b0', glow: '#80ffc0', rare: 1 });
E('zhanlongdao', '斩龙刀', 'weapon', 'war', 40, { dc: [6, 50], acc: 2 }, 50000, { wt: 'bigsword', c: '#ffd86a', glow: '#ffbf30', epic: 1 });
E('shihunzhang', '噬魂杖', 'weapon', 'mage', 40, { dc: [5, 15], mc: [5, 14] }, 50000, { wt: 'staff', c: '#5a2a7a', orb: '#ff5af0', glow: '#ff6af0', epic: 1 });
E('xuantianjian', '玄天剑', 'weapon', 'tao', 40, { dc: [8, 20], sc: [5, 13] }, 50000, { wt: 'sword', c: '#ffe8a0', glow: '#fff0a0', epic: 1 });
/* armour: look = [main, trim], robe = long skirt */
E('bubuyi', '粗布衣', 'armor', null, 1, { ac: [0, 2] }, 80, { shop: 1, look: ['#8a7a5c', '#5c4c36'] });
E('qingjia', '轻甲', 'armor', null, 11, { ac: [2, 3], mac: [1, 2] }, 900, { shop: 1, look: ['#8c6a3c', '#c9a15a'] });
E('zhongjia', '中甲', 'armor', null, 16, { ac: [3, 5], mac: [1, 2] }, 2400, { shop: 1, look: ['#6f7480', '#c0c6d0'] });
E('zhongkai', '重铠', 'armor', 'war', 22, { ac: [4, 7], mac: [2, 3] }, 5200, { shop: 2, look: ['#5a6070', '#e0c060'] });
E('mofapao', '魔法长袍', 'armor', 'mage', 22, { ac: [3, 5], mac: [2, 3], mc: [0, 2] }, 5200, { shop: 2, robe: 1, look: ['#36468c', '#d0b060'] });
E('linghunpao', '灵魂道袍', 'armor', 'tao', 22, { ac: [3, 6], mac: [2, 3], sc: [0, 2] }, 5200, { shop: 2, robe: 1, look: ['#2f6a48', '#e0e0d0'] });
E('zhanshenjia', '战神甲', 'armor', 'war', 30, { ac: [5, 9], mac: [2, 4], dc: [1, 2] }, 16000, { look: ['#7a1f1f', '#f0c040'], cape: '#8a1010', rare: 1 });
E('youmingpao', '幽冥法袍', 'armor', 'mage', 30, { ac: [4, 7], mac: [3, 4], mc: [1, 3] }, 16000, { robe: 1, look: ['#3a1a5a', '#c080ff'], cape: '#22103a', rare: 1 });
E('lingshudaopao', '灵枢道袍', 'armor', 'tao', 30, { ac: [4, 8], mac: [3, 4], sc: [1, 3] }, 16000, { robe: 1, look: ['#1d4d5a', '#e8f0f0'], cape: '#123038', rare: 1 });
E('tiangangjia', '天罡神甲', 'armor', 'war', 40, { ac: [6, 12], mac: [3, 5], dc: [2, 4] }, 60000, { look: ['#2a2a30', '#ffcc33'], cape: '#c01818', epic: 1 });
E('fazunpifeng', '法尊披风', 'armor', 'mage', 40, { ac: [5, 9], mac: [4, 6], mc: [2, 5] }, 60000, { robe: 1, look: ['#101a40', '#ffd86a'], cape: '#2040c0', epic: 1 });
E('tianshipao', '天师道袍', 'armor', 'tao', 40, { ac: [5, 10], mac: [4, 6], sc: [2, 5] }, 60000, { robe: 1, look: ['#f0f0f0', '#e0b030'], cape: '#30a060', epic: 1 });
/* helmets */
E('qingtongkui', '青铜盔', 'helmet', null, 8, { ac: [1, 1] }, 500, { shop: 1, hc: '#c4914a' });
E('mofakui', '魔法头盔', 'helmet', null, 14, { ac: [0, 1], mac: [0, 1] }, 1200, { shop: 1, hc: '#5a6aa0' });
E('kuloukui', '骷髅头盔', 'helmet', null, 20, { ac: [1, 2], mac: [0, 1] }, 2800, { shop: 2, hc: '#e8e0c8' });
E('heitiekui', '黑铁盔', 'helmet', null, 26, { ac: [2, 3], mac: [1, 1] }, 6000, { shop: 2, hc: '#40444c' });
/* jewellery tiers + sets */
var JTIERS = [
  { k: 't1', mat: '铜', lv: 4, p: 1, shop: 1 }, { k: 't2', mat: '银', lv: 11, p: 2, shop: 1 }, { k: 't3', mat: '金', lv: 18, p: 3, shop: 2 },
  { k: 't4', mat: '玄铁', lv: 24, p: 4, shop: 2 }, { k: 'ms', set: '蛮神', lv: 28, p: 5.2 }, { k: 'gm', set: '古玛', lv: 33, p: 6.6 }, { k: 'xy', set: '血月', lv: 40, p: 8.4 }];
var SETS = {
  ms: { n: '蛮神', need: 4, b: { hp: 40, main: [0, 2], acc: 1 } },
  gm: { n: '古玛', need: 4, b: { hp: 90, main: [1, 3], acc: 2 } },
  xy: { n: '血月', need: 4, b: { hp: 160, main: [2, 5], ac: [1, 2], mac: [1, 2] } }
};
(function () {
  var cw = { war: ['虎牙', '战'], mage: ['灵晶', '法'], tao: ['玄符', '道'] };
  JTIERS.forEach(function (t) {
    var p = t.p, r = Math.round;
    ['war', 'mage', 'tao'].forEach(function (c) {
      var key = CLS[c].key, def = c === 'war' ? 'ac' : 'mac';
      var nk = {}; nk[key] = [0, r(p * 1.2)]; if (p >= 3) nk.acc = c === 'war' ? 1 : 0; if (c !== 'war') nk.mac = [0, r(p * 0.25)];
      var bk = {}; bk[key] = [0, r(p * 0.7)]; bk[def] = [0, Math.max(1, r(p * 0.4))];
      var rk = {}; rk[key] = [r(p * 0.25), r(p * 1.1)];
      var nm = t.set ? [t.set + cw[c][1] + '链', t.set + cw[c][1] + '镯', t.set + cw[c][1] + '戒'] : [t.mat + cw[c][0] + '项链', t.mat + cw[c][0] + '手镯', t.mat + cw[c][0] + '戒指'];
      var price = r(120 * Math.pow(p, 2.3));
      var ex = { set: t.set ? t.k : null, shop: t.shop || 0, rare: t.k === 'gm' ? 1 : 0, epic: t.k === 'xy' ? 1 : 0, jc: t.set ? { ms: '#d86a2a', gm: '#40c0ff', xy: '#ff3050' }[t.k] : { t1: '#c4914a', t2: '#d8dde2', t3: '#ffd040', t4: '#7a8090' }[t.k] };
      E(t.k + '_neck_' + c, nm[0], 'neck', c, t.lv, nk, price, ex);
      E(t.k + '_brac_' + c, nm[1], 'brac', c, t.lv, bk, r(price * 0.8), ex);
      E(t.k + '_ring_' + c, nm[2], 'ring', c, t.lv, rk, r(price * 0.9), ex);
    });
    if (t.set) E(t.k + '_helm', t.set + '头盔', 'helmet', null, t.lv, { ac: [1, r(p * 0.6)], mac: [0, r(p * 0.45)] }, r(150 * Math.pow(p, 2.2)), { set: t.k, rare: t.k === 'gm' ? 1 : 0, epic: t.k === 'xy' ? 1 : 0, hc: { ms: '#a04a20', gm: '#4a6a8a', xy: '#7a1020' }[t.k] });
  });
})();
var SLOTS = [['weapon', '武器'], ['armor', '衣服'], ['helmet', '头盔'], ['neck', '项链'], ['brac1', '手镯'], ['brac2', '手镯'], ['ring1', '戒指'], ['ring2', '戒指']];
var STATN = { dc: '攻击', mc: '魔法', sc: '道术', ac: '防御', mac: '魔防', hp: '生命', mp: '魔法值', acc: '准确', agi: '敏捷', luck: '幸运' };

/* ---------------- monsters ----------------
 k: draw kind. p: palette. o: draw options. r: ranged attack fx. ag: aggressive */
var MONS = {
  shanzhi: { n: '山雉', k: 'bird', L: 1, p: ['#b8743a', '#6e3d1c', '#d9442b'], ag: 0, hpM: .7, dcM: .5 },
  linlu: { n: '林鹿', k: 'deer', L: 2, p: ['#a86b3c', '#ead2aa', '#3a2416'], ag: 0, hpM: .9, dcM: .6 },
  caoren: { n: '草人怪', k: 'hum', L: 4, p: ['#c8a85a', '#7a5a26', '#3a2a10'], o: { straw: 1, weapon: 'fork' } },
  lizhuamao: { n: '利爪猫', k: 'quad', L: 5, p: ['#8a8070', '#3a332a', '#ffcc33'], o: { cat: 1, s: .8 } },
  huilang: { n: '灰狼', k: 'quad', L: 7, p: ['#6f7378', '#2a2c30', '#ff4040'], o: { wolf: 1 }, spd: .42 },
  shourenbing: { n: '兽人兵', k: 'hum', L: 9, p: ['#6f8a3c', '#5a4030', '#2a1a10'], o: { orc: 1, weapon: 'axe' } },
  shourengong: { n: '兽人弓手', k: 'hum', L: 10, p: ['#6a8a4a', '#4a5a30', '#2a1a10'], o: { orc: 1, weapon: 'bow' }, r: 'arrow' },
  duzhu: { n: '毒蛛', k: 'spider', L: 11, p: ['#3a2a40', '#80c040', '#ff3030'], poison: 1 },
  xueguai: { n: '林中雪怪', k: 'hum', L: 12, p: ['#e8eef2', '#b0c0cc', '#30a0ff'], o: { yeti: 1, s: 1.25 }, hpM: 1.5 },
  shourentong: { n: '兽人统领', k: 'hum', L: 16, p: ['#5a7a2c', '#802020', '#ffcc00'], o: { orc: 1, weapon: 'axe', s: 1.5, crown: 1 }, boss: 1 },
  kuloubing: { n: '骷髅兵', k: 'hum', L: 13, p: ['#e8e2cc', '#8a8270', '#ff3020'], o: { skel: 1, weapon: 'sword' } },
  kulougong: { n: '骷髅弓手', k: 'hum', L: 14, p: ['#ddd6c0', '#6a6250', '#ff3020'], o: { skel: 1, weapon: 'bow' }, r: 'arrow' },
  kuloujiang: { n: '骷髅战将', k: 'hum', L: 17, p: ['#efe6d0', '#5a3a2a', '#ff2010'], o: { skel: 1, weapon: 'axe', helm: '#4a3a30', s: 1.15 }, hpM: 1.3 },
  baigu: { n: '白骨尊者', k: 'hum', L: 22, p: ['#fff6e0', '#4a2a60', '#ff40ff'], o: { skel: 1, weapon: 'staff', robe: 1, s: 1.6, crown: 1 }, boss: 1, summon: 'kuloubing', r: 'bolt' },
  fushi: { n: '腐尸', k: 'hum', L: 16, p: ['#7a9a6a', '#4a3a30', '#c0ff40'], o: { zombie: 1 }, spd: .7 },
  shigui: { n: '尸鬼', k: 'hum', L: 18, p: ['#5a6a7a', '#2a2a3a', '#ff4040'], o: { zombie: 1, claws: 1 }, spd: .6 },
  padishi: { n: '爬地尸', k: 'quad', L: 19, p: ['#6a7a5a', '#3a4030', '#d0ff50'], o: { crawler: 1 }, poison: 1 },
  fushiwang: { n: '腐尸王', k: 'hum', L: 25, p: ['#5a8a4a', '#3a2020', '#c0ff40'], o: { zombie: 1, s: 1.7, crown: 1 }, boss: 1, summon: 'fushi', poison: 1 },
  qianchong: { n: '钳虫', k: 'scorp', L: 19, p: ['#8a4a2a', '#c07040', '#ffee40'] },
  baizu: { n: '百足虫', k: 'centi', L: 21, p: ['#5a2a1a', '#d08030', '#ffcc30'], poison: 1 },
  dufeng: { n: '毒蜂', k: 'bee', L: 20, p: ['#e0b020', '#2a2010', '#ffffff'], spd: .35 },
  heijiachong: { n: '黑甲虫', k: 'spider', L: 23, p: ['#1e2430', '#4a6a8a', '#40e0ff'], o: { beetle: 1 }, hpM: 1.3 },
  dilongshen: { n: '地龙神', k: 'worm', L: 30, p: ['#7a3a2a', '#e0a050', '#ffee40'], boss: 1, poison: 1, r: 'spit', still: 1 },
  manweishi: { n: '蛮神卫士', k: 'hum', L: 24, p: ['#9a5a3a', '#6a2a1a', '#ffd040'], o: { tribal: 1, weapon: 'spear' } },
  huoyanmanwei: { n: '火焰蛮卫', k: 'hum', L: 26, p: ['#b0603a', '#702010', '#ff8020'], o: { tribal: 1, weapon: 'staff' }, r: 'fire' },
  manzhanjiang: { n: '蛮神战将', k: 'hum', L: 28, p: ['#8a4a2a', '#401810', '#ffcc00'], o: { tribal: 1, weapon: 'axe', s: 1.2, helm: '#a07020' }, hpM: 1.4 },
  manshenjiaozhu: { n: '蛮神教主', k: 'hum', L: 35, p: ['#a0502a', '#501010', '#ffd040'], o: { tribal: 1, weapon: 'axe', s: 1.9, crown: 1, helm: '#c09030' }, boss: 1, summon: 'manweishi', aoe: 'fire' },
  shixiang: { n: '石像卫士', k: 'hum', L: 30, p: ['#8a8a80', '#5a5a52', '#40e0ff'], o: { statue: 1, weapon: 'sword' }, hpM: 1.2 },
  gumadiaoxiang: { n: '古玛雕像', k: 'hum', L: 32, p: ['#a0606a', '#5a3040', '#ffe040'], o: { statue: 1, weapon: 'axe', s: 1.1 }, hpM: 1.3 },
  leidiangma: { n: '雷电古玛', k: 'hum', L: 33, p: ['#6a7aa0', '#303a5a', '#a0e0ff'], o: { statue: 1, weapon: 'staff' }, r: 'bolt' },
  gumagong: { n: '古玛弓手', k: 'hum', L: 32, p: ['#7a8a70', '#3a4a30', '#ffe040'], o: { statue: 1, weapon: 'bow' }, r: 'arrow' },
  gumajiaozhu: { n: '古玛教主', k: 'hum', L: 42, p: ['#5a6a9a', '#2a2a50', '#80e0ff'], o: { statue: 1, weapon: 'staff', s: 2.0, crown: 1 }, boss: 1, summon: 'shixiang', aoe: 'bolt' },
  niutoumo: { n: '牛头魔', k: 'hum', L: 34, p: ['#6a3a2a', '#3a1a10', '#ffd040'], o: { bull: 1, weapon: 'mace' } },
  niumozhanshi: { n: '牛魔战士', k: 'hum', L: 36, p: ['#5a2a1a', '#2a1a1a', '#ff6020'], o: { bull: 1, weapon: 'axe', s: 1.15, helm: '#505058' }, hpM: 1.3 },
  niumofashi: { n: '牛魔法师', k: 'hum', L: 37, p: ['#4a3a5a', '#2a1a3a', '#ff60ff'], o: { bull: 1, weapon: 'staff', robe: 1 }, r: 'fire' },
  fenjiaoniuwang: { n: '焚角牛王', k: 'hum', L: 45, p: ['#4a1a10', '#1a0a0a', '#ff5010'], o: { bull: 1, weapon: 'axe', s: 2.1, crown: 1, helm: '#303038' }, boss: 1, summon: 'niutoumo', aoe: 'fire' },
  fengyaoxie: { n: '封妖蝎', k: 'scorp', L: 38, p: ['#3a2a5a', '#8060c0', '#ff40a0'], o: { s: 1.3 }, poison: 1 },
  xiemozhuwei: { n: '邪魔猪卫', k: 'quad', L: 39, p: ['#5a3a4a', '#2a1a20', '#ff3030'], o: { boar: 1, s: 1.2 }, hpM: 1.3 },
  hongguangyaoling: { n: '虹光妖灵', k: 'wisp', L: 40, p: ['#a080ff', '#40ffe0', '#ffffff'], r: 'bolt', spd: .4 },
  fengyaomowang: { n: '封妖魔王', k: 'hum', L: 47, p: ['#3a1a4a', '#100818', '#ff40ff'], o: { demon: 1, wings: 1, weapon: 'blade', s: 2.1, crown: 1 }, boss: 1, summon: 'hongguangyaoling', aoe: 'bolt' },
  xueyuezhu: { n: '血月蛛', k: 'spider', L: 42, p: ['#5a0a10', '#ff3040', '#ffee40'], o: { s: 1.15 }, poison: 1 },
  shuangtouxuemo: { n: '双头血魔', k: 'hum', L: 44, p: ['#8a1a1a', '#3a0808', '#ffe040'], o: { demon: 1, twohead: 1, weapon: 'mace', s: 1.3 }, hpM: 1.4 },
  xueyuejingang: { n: '血月金刚', k: 'hum', L: 45, p: ['#b08a2a', '#5a2a08', '#ff3020'], o: { demon: 1, weapon: 'axe', s: 1.35, helm: '#806020' }, hpM: 1.5 },
  xueyuee: { n: '血月恶魔', k: 'moon', L: 55, p: ['#7a0a14', '#ff3048', '#ffe080'], boss: 1, final: 1, summon: 'xueyuezhu', aoe: 'blood', still: 1, r: 'blood' },
  /* pets */
  pet_kulou: { n: '骷髅', k: 'hum', L: 1, p: ['#f0ead6', '#6a5a40', '#40c0ff'], o: { skel: 1, weapon: 'sword' } },
  pet_shenshou: { n: '灵兽', k: 'quad', L: 1, p: ['#f0e0b0', '#c06020', '#40e0ff'], o: { beast: 1, s: 1.35 }, r: 'fire' }
};

/* ---------------- maps / zones ---------------- */
var ZONES = [
  { id: 'z1', n: '青石郊野', gen: 'field', th: 'grass', fl: 1, lv: [1, 8], town: 'town1', size: 70, mons: [['shanzhi', 14], ['linlu', 12], ['caoren', 12], ['lizhuamao', 10], ['huilang', 7]] },
  { id: 'z2', n: '幽木林', gen: 'field', th: 'forest', fl: 1, lv: [8, 15], town: 'town1', size: 70, mons: [['shourenbing', 16], ['shourengong', 10], ['duzhu', 10], ['xueguai', 8]], boss: 'shourentong' },
  { id: 'z3', n: '白骨窟', gen: 'cave', th: 'bone', fl: 2, lv: [12, 20], town: 'town1', size: 56, mons: [['kuloubing', 18], ['kulougong', 10], ['kuloujiang', 8]], boss: 'baigu' },
  { id: 'z4', n: '尸鬼洞', gen: 'cave', th: 'crypt', fl: 2, lv: [15, 22], town: 'town1', size: 56, mons: [['fushi', 18], ['shigui', 12], ['padishi', 8]], boss: 'fushiwang' },
  { id: 'z5', n: '百足窟', gen: 'cave', th: 'insect', fl: 2, lv: [18, 26], town: 'town1', size: 58, mons: [['qianchong', 14], ['baizu', 12], ['dufeng', 10], ['heijiachong', 8]], boss: 'dilongshen' },
  { id: 'z6', n: '蛮神庙', gen: 'temple', th: 'ochre', fl: 3, lv: [22, 31], town: 'town2', size: 60, mons: [['manweishi', 18], ['huoyanmanwei', 10], ['manzhanjiang', 9]], boss: 'manshenjiaozhu' },
  { id: 'z7', n: '古玛神殿', gen: 'temple', th: 'stone', fl: 3, lv: [28, 37], town: 'town2', size: 60, mons: [['shixiang', 16], ['gumadiaoxiang', 10], ['leidiangma', 9], ['gumagong', 9]], boss: 'gumajiaozhu' },
  { id: 'z8', n: '牛魔寺', gen: 'temple', th: 'lava', fl: 2, lv: [32, 40], town: 'town2', size: 60, mons: [['niutoumo', 18], ['niumozhanshi', 10], ['niumofashi', 9]], boss: 'fenjiaoniuwang' },
  { id: 'z9', n: '封妖谷', gen: 'field', th: 'valley', fl: 2, lv: [36, 43], town: 'town2', size: 64, mons: [['fengyaoxie', 14], ['xiemozhuwei', 12], ['hongguangyaoling', 10]], boss: 'fengyaomowang' },
  { id: 'z10', n: '血月峡谷', gen: 'cave', th: 'blood', fl: 3, lv: [40, 45], town: 'town2', size: 62, mons: [['xueyuezhu', 16], ['shuangtouxuemo', 11], ['xueyuejingang', 9]], boss: 'xueyuee' }
];
var MAPS = {
  town1: { n: '青石镇', gen: 'town', th: 'town', w: 50, h: 50, safe: 1 },
  town2: { n: '赤沙城', gen: 'town', th: 'sand', w: 50, h: 50, safe: 1 }
};
ZONES.forEach(function (z, zi) {
  for (var f = 1; f <= z.fl; f++) {
    MAPS[z.id + '_' + f] = { n: z.n + (z.fl > 1 ? ' ' + ['一', '二', '三'][f - 1] + '层' : ''), gen: z.gen, th: z.th, w: z.size, h: z.size, zone: z, floor: f, zi: zi, last: f === z.fl, seed: (zi + 1) * 101 + f * 7,
      lv: [z.lv[0] + Math.round((z.lv[1] - z.lv[0]) * (f - 1) / Math.max(1, z.fl)), z.lv[1]], dark: z.gen !== 'field' ? 1 : (z.th === 'valley' ? .5 : 0) };
  }
});
var NPCS = {
  town1: [
    { id: 'drug', n: '药铺·孙掌柜', shop: 'drug1', look: ['#5a7a5a', '#e0d0a0'], sign: '药铺' },
    { id: 'weap', n: '兵器铺·铁老三', shop: 'weap1', look: ['#5a4a3a', '#c09060'], sign: '兵器' },
    { id: 'arm', n: '衣甲铺·柳娘子', shop: 'arm1', look: ['#8a3a5a', '#e0c080'], sign: '衣甲', f: 1 },
    { id: 'jew', n: '首饰铺·金三娘', shop: 'jew1', look: ['#7a5a20', '#ffd060'], sign: '首饰', f: 1 },
    { id: 'book', n: '书院·白先生', shop: 'book1', look: ['#3a4a7a', '#d0d0e0'], sign: '书院' },
    { id: 'store', n: '仓库·老周', store: 1, look: ['#4a4a4a', '#a0a0a0'], sign: '仓库' },
    { id: 'tele', n: '传送使者', tele: 1, look: ['#2a2a5a', '#80c0ff'], sign: '传送' }
  ],
  town2: [
    { id: 'drug', n: '药铺·沙大夫', shop: 'drug2', look: ['#5a7a5a', '#e0d0a0'], sign: '药铺' },
    { id: 'weap', n: '兵器铺·赤沙铁匠', shop: 'weap2', look: ['#5a4a3a', '#c09060'], sign: '兵器' },
    { id: 'arm', n: '衣甲铺·胡裁缝', shop: 'arm2', look: ['#8a3a5a', '#e0c080'], sign: '衣甲' },
    { id: 'jew', n: '首饰铺·玉娘', shop: 'jew2', look: ['#7a5a20', '#ffd060'], sign: '首饰', f: 1 },
    { id: 'book', n: '书院·沙先生', shop: 'book2', look: ['#3a4a7a', '#d0d0e0'], sign: '书院' },
    { id: 'store', n: '仓库·沙老板', store: 1, look: ['#4a4a4a', '#a0a0a0'], sign: '仓库' },
    { id: 'tele', n: '传送使者', tele: 1, look: ['#2a2a5a', '#80c0ff'], sign: '传送' }
  ]
};
var SHOPS = (function () {
  var s = {};
  s.drug1 = ['hp1', 'hp2', 'mp1', 'mp2', 'sun', 'huicheng', 'suiji', 'fu', 'dug', 'dur'];
  s.drug2 = ['hp1', 'hp2', 'hp3', 'mp1', 'mp2', 'mp3', 'sun', 'sun2', 'huicheng', 'suiji', 'fu', 'dug', 'dur'];
  s.weap1 = []; s.weap2 = []; s.arm1 = []; s.arm2 = []; s.jew1 = []; s.jew2 = []; s.book1 = []; s.book2 = [];
  for (var id in ITEMS) {
    var it = ITEMS[id];
    if (it.type === 'equip' && it.shop) {
      var g = it.slot === 'weapon' ? 'weap' : (it.slot === 'armor' || it.slot === 'helmet') ? 'arm' : 'jew';
      if (it.shop === 1) s[g + '1'].push(id);
      s[g + '2'].push(id);
    }
    if (it.type === 'book' && !it.rare) { if (it.lv <= 22) s.book1.push(id); s.book2.push(id); }
  }
  return s;
})();
var TELE = [['town1', 0], ['town2', 200], ['z1_1', 50], ['z2_1', 100], ['z3_1', 200], ['z4_1', 250], ['z5_1', 300], ['z6_1', 500], ['z7_1', 600], ['z8_1', 700], ['z9_1', 800], ['z10_1', 1000]];
