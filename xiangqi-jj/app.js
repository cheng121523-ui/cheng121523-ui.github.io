// 象棋 · 竞技版 — tournament-style shell (lobby → 对局 → 结算) around the same 3D board, rules engine and Pikafish AI
// as /xiangqi/. Everything drawn/synthesised here is original (no third-party game assets).
import { Board3D, webglAvailable, PIECE_FONTS, setPieceFont, THEMES, THEME_ORDER, themeThumb, BACKGROUNDS, BG_ORDER, bgThumb } from './board3d.js';
import { AI, LEVEL_CFG } from './ai.js';
import { SFX } from './sfx.js';

const X = window.Xiangqi;
const LS = 'xqjj_game_v1', LS_SET = 'xqjj_settings_v1', LS_THEME = 'xqjj_theme_v1', LS_STATS = 'xqjj_stats_v1', LS_PREF = 'xqjj_pref_v1', LS_BG = 'xqjj_bg_v1', LS_LV = 'xqjj_lvscale_v2';
// v2: AI levels went from 3 (入门/业余/大师) to 5 (新手/入门/业余/高手/大师). Saved v1 levels map 1→2, 2→3, 3→5.
const LV_MIGRATE = { 1: 2, 2: 3, 3: 5 };
let lvScaleNew = false;
try { lvScaleNew = localStorage.getItem(LS_LV) === '2'; } catch (e) {}
const migLevel = (v) => { v = +v; if (!lvScaleNew) v = LV_MIGRATE[v] || 3; return [1, 2, 3, 4, 5].indexOf(v) >= 0 ? v : 3; };
let themeId = 'jjwood';
try { const t = localStorage.getItem(LS_THEME); if (t && THEMES[t]) themeId = t; } catch (e) {}
let bgId = 'darkwood';
try { const t = localStorage.getItem(LS_BG); if (t && BACKGROUNDS[t]) bgId = t; } catch (e) {}
const $ = (id) => document.getElementById(id);
const LV = { 1: '新手', 2: '入门', 3: '业余', 4: '高手', 5: '大师' };
const LEVELS_ALL = [1, 2, 3, 4, 5];
const TC = { 5: { main: 300e3, step: 30e3, byo: 30e3 }, 10: { main: 600e3, step: 60e3, byo: 30e3 }, 15: { main: 900e3, step: 90e3, byo: 30e3 } };
const PCH = { 1: ['', '帥', '仕', '相', '傌', '俥', '炮', '兵'], 2: ['', '將', '士', '象', '馬', '車', '砲', '卒'] };
const pch = (p) => PCH[X.sideOf(p)][X.typeOf(p)];

const state = {
  pos: new X.Position(), rootFen: X.START_FEN,
  mode: 'ai', level: 3, humanSide: X.RED, flipTurn: false, tc: 10,
  selected: -1, lastFrom: -1, lastTo: -1, notes: [],
  thinking: false, aiMoving: false, resigned: 0, timeout: 0, drawn: false, started: false, tilt: 'persp', token: 0,
  hint: null, hinting: false, shownOver: false, recorded: false, drawAskPly: -99,
  used: { 1: 0, 2: 0 }, left: { 1: 0, 2: 0 }, byo: { 1: false, 2: false }, step: 0,
  splash: false
};
const settings = { sound: true, hints: true, fx: true, ruler: true, threats: true };
let stats = { w: 0, l: 0, d: 0, name: '棋友', lv: {} };
try { const s = JSON.parse(localStorage.getItem(LS_STATS) || 'null'); if (s) stats = Object.assign(stats, s); } catch (e) {}
stats.lv = stats.lv || {};
if (!lvScaleNew) {
  // v1 had no per-level record: count the old totals as games against 业余 (weight 1.5, close to the old 1-point-per-win)
  const known = LEVELS_ALL.reduce((a, k) => { const r = stats.lv[k] || {}; return a + (r.w || 0) + (r.l || 0) + (r.d || 0); }, 0);
  if (!known && (stats.w || stats.l || stats.d)) stats.lv[3] = { w: stats.w || 0, l: stats.l || 0, d: stats.d || 0 };
}
const pref = { level: 3, side: 1, tc: 10 };
try { const p = JSON.parse(localStorage.getItem(LS_PREF) || 'null'); if (p) { Object.assign(pref, p); pref.level = migLevel(pref.level); } } catch (e) {}
let setupMode = 'ai';
let confirmCb = null;
const ai = new AI('./');
const sfx = new SFX('sfx/');
let board = null;
let animating = false;
let toastTimer = 0;

// v2 rank: a win counts more the stronger the computer was (新手 0.5 … 大师 3 points)
const LV_PTS = { 1: 0.5, 2: 1, 3: 1.5, 4: 2, 5: 3 };
function rankPoints() { let p = 0; for (const k of LEVELS_ALL) { const r = stats.lv && stats.lv[k]; if (r) p += (r.w || 0) * LV_PTS[k]; } return p; }
function rankName() {
  const p = rankPoints();
  return p >= 60 ? '特级大师' : p >= 36 ? '象棋大师' : p >= 20 ? '业余一级' : p >= 10 ? '业余二级' : p >= 3 ? '业余三级' : '新秀';
}
function lvStatsText() {
  return LEVELS_ALL.map(k => { const r = (stats.lv && stats.lv[k]) || { w: 0, l: 0, d: 0 }; return '<span class="lvs"><b>' + LV[k] + '</b>' + (r.w || 0) + '胜' + (r.l || 0) + '负' + (r.d || 0) + '和</span>'; }).join('');
}

function gameOver() {
  if (state.resigned) return { over: true, reason: 'resign', winner: X.opp(state.resigned), check: false };
  if (state.timeout) return { over: true, reason: 'time', winner: X.opp(state.timeout), check: false };
  if (state.drawn) return { over: true, reason: 'draw', winner: 0, check: false };
  const st = state.pos.status();
  if (st.over) return st;
  const rep = repetition();
  if (rep) return { over: true, reason: rep.loser ? 'perpetual' : 'repeat', winner: rep.loser ? X.opp(rep.loser) : 0, check: st.check };
  return st;
}
// 重复局面: the same position a third time. If one side checked on every move of the cycle and the other did not → 长将判负; otherwise 判和.
let repCache = { n: -1, key: '', v: null };
function repetition() {
  const pos = state.pos, H = pos.hist, n = H.length;
  const key = state.rootFen + '|' + n + '|' + pos.hash;
  if (repCache.key === key) return repCache.v;
  let v = null, seen = 0, first = -1;
  for (let i = n - 1; i >= 0; i--) if (H[i].hash === pos.hash) { seen++; if (seen === 2) { first = i; break; } }
  if (first >= 0) {
    // replay to learn which moves gave check
    const p = new X.Position(state.rootFen), chk = [];
    for (let i = 0; i < n; i++) { const mover = p.side; p.make(H[i].m); chk.push({ mover, check: p.inCheck(p.side) }); }
    const all = { 1: true, 2: true }, any = { 1: false, 2: false };
    for (let i = first; i < n; i++) { const c = chk[i]; any[c.mover] = true; if (!c.check) all[c.mover] = false; }
    const r = any[1] && all[1], b = any[2] && all[2];
    v = { loser: r && !b ? X.RED : b && !r ? X.BLACK : 0 };
  }
  repCache = { n, key, v };
  return v;
}
function nearSide() {
  if (state.mode === 'ai') return state.humanSide;
  if (state.flipTurn) { const st = gameOver(); if (st.over && st.winner) return st.winner; return state.pos.side; }
  return X.RED;
}
function legalTargets() {
  if (state.selected < 0) return { dots: [], capsFree: [], capsRooted: [] };
  return X.classifyTargets(state.pos, state.selected);
}
function threatSquares(st) {
  if (!settings.threats || st.over || state.thinking) return [];
  const side = state.pos.side;
  if (state.mode === 'ai' && side !== state.humanSide) return [];
  return X.threatened(state.pos.board, side);
}

function render(opts = {}) {
  const st = gameOver();
  if (board) {
    if (!opts.noSync) board.sync(state.pos.board);
    board.setNearSide(nearSide(), !opts.instant);
    const humanTurn = !st.over && !state.thinking && !state.aiMoving && !(state.mode === 'ai' && state.pos.side !== state.humanSide);
    const tg = humanTurn ? legalTargets() : { dots: [], capsFree: [], capsRooted: [] };
    const show = settings.hints;
    board.setMarkers({
      dots: show ? tg.dots : [], capsFree: show ? tg.capsFree : [], capsRooted: show ? tg.capsRooted : [],
      lastFrom: state.lastFrom, lastTo: state.lastTo,
      threats: threatSquares(st).filter(s => s !== state.selected),
      check: (st.check || (st.over && st.reason === 'mate')) ? state.pos.kingSq(state.pos.side) : -1
    });
    if (!show) { board.dotSet = new Set(tg.dots); board.capSet = new Set(tg.capsFree.concat(tg.capsRooted)); }
    board.setLift(state.selected);
    if (state.hint) board.setHint(state.hint.from, state.hint.to); else board.clearHint();
  }
  updateChrome(st);
}

function aiStatusText() {
  if (ai.pfState === 'loading') { const pct = Math.round(ai.progress * 100); return '电脑加载中' + (pct > 0 && pct < 100 ? ' ' + pct + '%' : '…'); }
  return '电脑思考中…';
}
function sideName(s) { return s === X.RED ? '红方' : '黑方'; }
function whoName(side) {
  if (state.mode !== 'ai') return sideName(side);
  return side === state.humanSide ? stats.name : '电脑';
}

function updateChrome(st) {
  const status = $('status');
  status.className = 'gstat tsh';
  if (state.thinking || state.aiMoving) status.innerHTML = '<span class="think">' + (state.aiMoving ? '电脑走棋…' : aiStatusText()) + '</span>';
  else if (st.over) status.textContent = st.winner ? (st.winner === X.RED ? '红方胜' : '黑方胜') : '和棋';
  else if (st.check) { status.className = 'gstat tsh check'; status.textContent = '将军！' + (state.mode === 'ai' && state.pos.side === state.humanSide ? '快应将' : sideName(state.pos.side) + '应将'); }
  else status.textContent = state.mode === 'ai' ? (state.pos.side === state.humanSide ? '轮到你走棋' : '电脑走棋') : sideName(state.pos.side) + '走棋';

  const s2 = $('status2'); s2.textContent = status.textContent; s2.className = 'gstat2' + (status.classList.contains('check') ? ' check' : '');
  const near = nearSide(), far = X.opp(near);
  const card = (key, side) => {
    const el = $('pl' + key), isAi = state.mode === 'ai' && side !== state.humanSide;
    const av = $('av' + key);
    av.className = 'av ' + (side === X.RED ? 'r' : 'b');
    av.querySelector('.face').textContent = side === X.RED ? '帥' : '將';
    $('nm' + key).textContent = whoName(side);
    const tag = state.mode === 'ai' ? (isAi ? LV[state.level] : rankName()) : (side === X.RED ? '先手' : '后手');
    $('tg' + key).innerHTML = '<span class="sd ' + (side === X.RED ? 'r' : 'b') + '">' + (side === X.RED ? '红' : '黑') + '</span>' + tag;
    const busyAi = state.thinking || state.aiMoving;
    const myTurn = !st.over && (state.aiMoving ? isAi : state.pos.side === side);
    el.classList.toggle('turn', myTurn);
    el.classList.toggle('thinking', isAi && busyAi);
    const taken = state.pos.hist.filter(h => h.cap && X.sideOf(h.cap) !== side).map(h => h.cap);
    $('tray' + key).innerHTML = taken.map(p => '<span class="cap ' + (X.sideOf(p) === X.RED ? 'r' : 'b') + '">' + pch(p) + '</span>').join('');
  };
  card('Top', far); card('Bot', near);
  paintClocks();

  // settings sheet
  document.querySelectorAll('#segTilt [data-tilt]').forEach(b => b.classList.toggle('on', b.getAttribute('data-tilt') === state.tilt));
  $('flipTurn').checked = state.flipTurn; $('rowFlip').hidden = state.mode === 'ai';
  $('optSound').checked = settings.sound; $('optHints').checked = settings.hints; $('optFx').checked = settings.fx;
  $('optRuler').checked = settings.ruler; $('optThreat').checked = settings.threats;
  $('lblView').textContent = state.tilt === 'top' ? '立体' : '俯视';
  const humanTurn = !st.over && !state.thinking && !state.aiMoving && !(state.mode === 'ai' && state.pos.side !== state.humanSide);
  $('btnUndo').disabled = state.thinking || state.aiMoving || state.pos.hist.length === 0;
  $('btnHint').disabled = !humanTurn || state.hinting;
  $('btnDraw').disabled = !humanTurn || state.pos.hist.length < 2;
  $('lblResign').textContent = st.over ? '再来一局' : '认输';
  $('btnResign').disabled = state.thinking && !st.over;
  let note = '';
  if (state.mode === 'ai') {
    const cfg = LEVEL_CFG[state.level];
    if (cfg.engine === 'pf') {
      if (ai.pfState === 'loading') note = '正在下载棋力引擎 ' + Math.round(ai.progress * 100) + '%（约 50MB，只需一次）';
      else if (ai.pfState === 'failed') note = '强力引擎无法运行，已改用内置引擎';
      else if (ai.pfState === 'ready') note = '电脑 · ' + LV[state.level] + '（皮卡鱼引擎）';
    } else note = '电脑 · ' + LV[state.level] + '（内置引擎）';
  }
  $('engineNote').textContent = note; $('engineNote2').textContent = note;
  renderMoves();
}

// ---------- clocks: 局时 + 步时 (+ 读秒), or 不限时 (count-up 用时) ----------
function fmt(ms) { const t = Math.max(0, Math.ceil(ms / 1000)); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); }
function fmtUp(ms) { const t = Math.floor(ms / 1000); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); }
function tcCfg() { return TC[state.tc] || null; }
function resetStep(side) { const c = tcCfg(); if (c) state.step = state.byo[side] ? c.byo : c.step; }
function clockRunning() {
  if (!board || state.splash || !$('lobby').hidden || document.hidden) return false;
  if (!$('settings').hidden || !$('result').classList.contains('hidden') || !$('modal').classList.contains('hidden')) return false;
  return !gameOver().over;
}
let lastTick = performance.now(), lastSec = -1;
function tickClock() {
  const now = performance.now(), dt = Math.min(1000, now - lastTick); lastTick = now;
  if (!clockRunning()) { lastSec = -1; return; }
  const side = state.pos.side, c = tcCfg();
  state.used[side] += dt;
  if (c) {
    if (!state.byo[side]) { state.left[side] -= dt; if (state.left[side] <= 0) { state.left[side] = 0; state.byo[side] = true; state.step = Math.min(state.step, c.byo); } }
    state.step -= dt;
    const sec = Math.ceil(state.step / 1000);
    const humanClock = state.mode !== 'ai' || side === state.humanSide;
    if (humanClock && sec !== lastSec && sec <= 10 && sec >= 1) sfx.play(sec <= 5 ? 'tick2' : 'tick');
    lastSec = sec;
    if (state.step <= 0) { timeUp(side); return; }
  }
  paintClocks();
}
function timeUp(side) {
  state.step = 0; state.timeout = side; state.token++; state.thinking = false; state.selected = -1; state.hint = null;
  save(); render(); onGameOver(gameOver());
}
function paintClocks() {
  const near = nearSide(), c = tcCfg(), st = gameOver();
  [['Bot', near], ['Top', X.opp(near)]].forEach(([k, side]) => {
    const el = $('pl' + k), turn = !st.over && state.pos.side === side;
    let clk, stp = '', counting = false, low = false;
    if (c) {
      clk = state.byo[side] ? '<small>读秒</small>' + Math.ceil((turn ? state.step : c.byo) / 1000) + '秒' : '<small>局时</small>' + fmt(state.left[side]);
      const stepMs = turn ? state.step : (state.byo[side] ? c.byo : c.step);
      stp = '步时 ' + Math.ceil(stepMs / 1000) + '秒';
      counting = turn;
      low = turn && state.step <= 10000;
      const full = state.byo[side] ? c.byo : c.step;
      const fg = $('av' + k).querySelector('.fg');
      fg.setAttribute('stroke-dashoffset', String(150.8 * (1 - Math.max(0, Math.min(1, (turn ? state.step : full) / full)))));
      $('av' + k).querySelector('.num').textContent = String(Math.max(0, Math.ceil(state.step / 1000)));
    } else {
      clk = '<small>用时</small>' + fmtUp(state.used[side]);
      stp = '不限时';
      $('av' + k).querySelector('.fg').setAttribute('stroke-dashoffset', '0');
    }
    $('clk' + k).innerHTML = clk; $('stp' + k).textContent = stp;
    el.classList.toggle('counting', counting); el.classList.toggle('low', low);
  });
}
setInterval(tickClock, 200);
document.addEventListener('visibilitychange', () => { lastTick = performance.now(); });

function renderMoves() {
  let html = '';
  for (let i = 0; i < state.notes.length; i += 2) html += '<div class="mv"><b>' + ((i / 2) + 1) + '.</b><span>' + state.notes[i] + '</span><span>' + (state.notes[i + 1] || '') + '</span></div>';
  if (!html) html = '<div style="opacity:.6">尚未开始</div>';
  for (const id of ['moves', 'moves2']) { const el = $(id); if (el.innerHTML !== html) { el.innerHTML = html; el.scrollTop = el.scrollHeight; } }
}
function toast(text, ms = 1600) {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; $('boardWrap').appendChild(t); }
  t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); if (ms) toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}
function hideToast() { const t = document.querySelector('.toast'); if (t) t.hidden = true; }

// ---------- effects ----------
function fxCheck(kingSq) {
  if (board) board.pulseAt(kingSq, 0xff3020, 2);
  if (!settings.fx) return;
  const el = document.createElement('div'); el.className = 'fx fx-check';
  el.innerHTML = '<div class="flash"></div><div class="burst"></div><div class="seal"><span>将</span><span>军</span></div>';
  $('boardWrap').appendChild(el); setTimeout(() => { if (!window.__xqFxHold) el.remove(); }, 1300);
  if (board) board.shakeCam(0.05, 300);
}
function fxCapture(sq) {
  if (!settings.fx || !board) return;
  const p = board.screenOf(sq), wrap = $('boardWrap'), r = wrap.getBoundingClientRect();
  const el = document.createElement('div'); el.className = 'fx-cap'; el.textContent = '吃';
  let x = p.x - r.left, y = p.y - r.top;
  let lo = 0, hi = r.height;
  [$('plTop'), $('plBot')].forEach(pl => {
    const q = pl.getBoundingClientRect();
    if (q.bottom - r.top < y) lo = Math.max(lo, q.bottom - r.top); else hi = Math.min(hi, q.top - r.top);
  });
  const H = 48, RISE = 104;
  if (y - RISE - H < lo) { el.classList.add('dn'); y = Math.min(Math.max(y, lo + H - 20), hi - RISE - H); }
  else y = Math.min(y, hi - H + 20);
  x = Math.min(Math.max(x, H + 4), r.width - H - 4);
  el.style.left = x + 'px'; el.style.top = y + 'px';
  const host = document.createElement('div'); host.className = 'fx'; host.appendChild(el);
  wrap.appendChild(host); setTimeout(() => { if (!window.__xqFxHold) host.remove(); }, 1000);
}
function fxMate(sub) {
  return new Promise(res => {
    if (!settings.fx) { res(); return; }
    const el = document.createElement('div'); el.className = 'fx fx-mate';
    el.innerHTML = '<div class="rays"></div><div class="slash s1"></div><div class="slash s2"></div><div class="word"><span>绝</span><span>杀</span></div><div class="sub">' + sub + '</div>';
    $('boardWrap').appendChild(el);
    if (board) setTimeout(() => board.shakeCam(0.12, 420), 560);
    setTimeout(() => { if (!window.__xqFxHold) el.remove(); res(); }, 2700);
  });
}

function humanResult(st) {
  if (!st.winner) return 'draw';
  if (state.mode !== 'ai') return 'neutral';
  return st.winner === state.humanSide ? 'win' : 'lose';
}
async function onGameOver(st) {
  if (state.shownOver) return;
  state.shownOver = true;
  const hr = humanResult(st);
  if (state.mode === 'ai' && !state.recorded) {
    state.recorded = true;
    if (hr === 'win') stats.w++; else if (hr === 'lose') stats.l++; else stats.d++;
    stats.lv = stats.lv || {};
    const r = stats.lv[state.level] = stats.lv[state.level] || { w: 0, l: 0, d: 0 };
    if (hr === 'win') r.w++; else if (hr === 'lose') r.l++; else r.d++;
    saveStats(); save();
  }
  const winnerName = st.winner === X.RED ? '红方' : '黑方';
  if (st.reason === 'mate') {
    sfx.play('mate', 120);
    await fxMate(winnerName + '胜');
    sfx.play(hr === 'lose' ? 'lose' : 'win');
  } else if (st.reason === 'draw' || st.reason === 'repeat') {
    sfx.play('draw', 100);
  } else {
    sfx.play(hr === 'lose' ? 'lose' : 'win', 150);
    if (settings.fx) await new Promise(r => setTimeout(r, 500));
  }
  showResult(st);
}
function showResult(st) {
  const hr = humanResult(st);
  const box = $('result');
  box.classList.remove('win', 'lose', 'draw');
  box.classList.add(hr === 'lose' ? 'lose' : hr === 'draw' ? 'draw' : 'win');
  $('resTitle').textContent = hr === 'win' ? '胜利' : hr === 'lose' ? '失败' : hr === 'draw' ? '和棋' : (st.winner === X.RED ? '红胜' : '黑胜');
  const loserName = st.winner === X.RED ? '黑方' : '红方';
  const why = {
    mate: '绝杀！' + (st.winner === X.RED ? '红方' : '黑方') + '将死对方',
    stale: '困毙：' + loserName + '无棋可走',
    resign: state.mode === 'ai' ? (hr === 'win' ? '电脑认输' : '你认输了') : loserName + '认输',
    time: state.mode === 'ai' ? (hr === 'win' ? '电脑超时判负' : '超时判负') : loserName + '超时判负',
    draw: '双方同意和棋',
    repeat: '重复局面，判和',
    perpetual: '长将判负：' + loserName + '一直将军'
  }[st.reason] || '';
  $('resWhy').textContent = why;
  const me = state.mode === 'ai' ? state.humanSide : X.RED;
  $('rsMoves').textContent = String(Math.ceil(state.pos.hist.length / 2));
  $('rsTime').textContent = fmtUp(state.mode === 'ai' ? state.used[me] : state.used[1] + state.used[2]);
  $('rsTime').nextElementSibling.textContent = state.mode === 'ai' ? '我的用时' : '总用时';
  $('rsCap').textContent = String(state.pos.hist.filter(h => h.cap && X.sideOf(h.cap) !== me).length);
  $('rsCap').nextElementSibling.textContent = state.mode === 'ai' ? '吃子' : '红方吃子';
  $('resRec').innerHTML = state.mode === 'ai'
    ? '战绩 <b>' + stats.w + '</b>胜 ' + stats.l + '负 ' + stats.d + '和 · 段位 ' + rankName() + '<div class="lvlrec">本局电脑：' + LV[state.level] + '</div><div class="lvlgrid">' + lvStatsText() + '</div>'
    : '双人对弈不计战绩';
  box.classList.remove('hidden');
  updateLobby();
}

// ---------- moves ----------
async function applyMove(m, opts = {}) {
  if (!m || !state.pos.isLegal(m)) return false;
  const mover = state.pos.side;
  const note = state.pos.notation(m);
  const from = X.mvFrom(m), to = X.mvTo(m);
  const cap = state.pos.board[to];
  state.selected = -1; state.hint = null;
  state.pos.make(m);
  state.notes.push(note);
  state.lastFrom = from; state.lastTo = to; state.started = true;
  resetStep(state.pos.side);
  save();
  const st = gameOver();
  if (board && !opts.instant) {
    animating = true;
    board.clearHint();
    board.setMarkers({ dots: [], caps: [], lastFrom: -1, lastTo: -1, check: -1 });
    updateChrome(gameOver());
    if (opts.preLift) { board.setLift(from); await new Promise(r => setTimeout(r, opts.preLift)); }
    let sounded = false;
    sfx.wake();
    await board.animateMove(from, to, 340, {
      fx: settings.fx,
      onHit: () => { sounded = true; sfx.play('capture'); fxCapture(to); },
      onLand: () => { if (!cap) { sounded = true; sfx.play('move'); } }
    });
    animating = false;
    if (!sounded) sfx.play(cap ? 'capture' : 'move');
  } else if (!opts.instant) sfx.play(cap ? 'capture' : 'move');
  state.aiMoving = false;
  render({ noSync: false });
  if (!opts.instant) {
    if (st.over) onGameOver(st);
    else if (st.check) { sfx.play('check', 60); fxCheck(state.pos.kingSq(state.pos.side)); }
  }
  void mover;
  maybeAi();
  return true;
}
function humanCanMove() {
  if (state.thinking || animating || state.splash) return false;
  if (gameOver().over) return false;
  if (state.mode === 'ai' && state.pos.side !== state.humanSide) return false;
  return true;
}
async function maybeAi() {
  if (state.mode !== 'ai' || state.thinking || state.splash || !$('lobby').hidden) return;
  if (gameOver().over || state.pos.side === state.humanSide) return;
  state.thinking = true;
  const token = ++state.token;
  render({ noSync: true });
  const moves = state.pos.hist.map(h => X.iccs(h.m));
  const legal = new Set(state.pos.legalMoves().map(X.iccs));
  const minDelay = new Promise(r => setTimeout(r, window.__xqThinkMinMs || 500));
  let res = null;
  try { res = await ai.think(state.rootFen, moves, state.level, legal); } catch (e) { res = null; }
  await minDelay;
  if (token !== state.token) return;
  state.thinking = false;
  window.__xqLastAi = Object.assign({}, ai.lastInfo || {}, { move: res && res.move });
  const m = res && res.move ? X.parseIccs(res.move) : 0;
  if (m && state.pos.isLegal(m)) {
    state.aiMoving = true;
    applyMove(m, { preLift: window.__xqPreLiftMs || 320 }).finally(() => { state.aiMoving = false; updateChrome(gameOver()); });
  } else render();
}
function selectOrMove(sq) {
  if (!humanCanMove()) return;
  const pos = state.pos;
  if (state.selected >= 0) {
    for (const m of pos.legalFrom(state.selected)) if (X.mvTo(m) === sq) { applyMove(m); return; }
  }
  const p = pos.board[sq];
  if (p && X.sideOf(p) === pos.side) { state.selected = state.selected === sq ? -1 : sq; sfx.play('select'); render({ noSync: true }); return; }
  if (state.selected >= 0) { state.selected = -1; render({ noSync: true }); }
}

// ---------- 支招 / 求和 / 悔棋 / 认输 ----------
async function hint() {
  if (!humanCanMove() || state.hinting) return;
  state.hinting = true; render({ noSync: true });
  toast('正在思考妙招…', 0);
  const token = state.token, plies = state.pos.hist.length;
  const moves = state.pos.hist.map(h => X.iccs(h.m));
  const legal = new Set(state.pos.legalMoves().map(X.iccs));
  let mv = null;
  try { mv = await ai.hint(state.rootFen, moves, legal); } catch (e) { mv = null; }
  state.hinting = false;
  if (token !== state.token || plies !== state.pos.hist.length) { hideToast(); render({ noSync: true }); return; }
  const m = mv ? X.parseIccs(mv) : 0;
  if (m && state.pos.isLegal(m)) {
    state.hint = { from: X.mvFrom(m), to: X.mvTo(m), note: state.pos.notation(m) };
    toast('支招：' + state.hint.note, 2600); sfx.play('hint');
  } else toast('暂时没有好招', 1400);
  render({ noSync: true });
}
function aiEvalForAi() {
  // centipawns from the computer's point of view (positive = computer better)
  const aiSide = X.opp(state.humanSide);
  const li = ai.lastInfo;
  if (li && li.engine === 'pikafish' && typeof li.score === 'number') return li.score;   // its own last search (it was to move)
  const e = X.evaluate(state.pos);
  return state.pos.side === aiSide ? e : -e;
}
function offerDraw() {
  const st = gameOver();
  if (st.over || !humanCanMove()) return;
  const ply = state.pos.hist.length;
  if (ply - state.drawAskPly < 6) { toast('刚提过求和，过几步再提吧', 1600); return; }
  state.drawAskPly = ply;
  if (state.mode === 'ai') {
    toast('已向电脑提出求和…', 900);
    setTimeout(() => {
      if (gameOver().over || state.pos.hist.length !== ply) return;
      const ev = aiEvalForAi();
      const okEv = state.level <= 1 ? 200 : state.level === 2 ? 120 : state.level === 3 ? 60 : 40;
      if (ply >= 16 && ev <= okEv) { state.drawn = true; state.token++; save(); render(); onGameOver(gameOver()); }
      else toast(ply < 16 ? '对局才刚开始，电脑拒绝和棋' : '电脑拒绝了你的求和', 1800);
    }, 900);
  } else {
    ask((sideName(state.pos.side)) + '提出求和，' + sideName(X.opp(state.pos.side)) + '同意吗？', () => { state.drawn = true; save(); render(); onGameOver(gameOver()); }, '求和', '同意', '拒绝');
  }
}
function dirtyGame() { return state.pos.hist.length > 0 && !gameOver().over; }
function ask(text, cb, hd = '提示', yes = '确定', no = '取消') {
  $('modalHd').textContent = hd; $('modalText').textContent = text; $('modalYes').textContent = yes; $('modalNo').textContent = no;
  $('modal').classList.remove('hidden'); confirmCb = cb;
}
function closeModal() { $('modal').classList.add('hidden'); confirmCb = null; }

function resetClocks() {
  const c = tcCfg();
  state.used = { 1: 0, 2: 0 }; state.byo = { 1: false, 2: false };
  state.left = { 1: c ? c.main : 0, 2: c ? c.main : 0 }; state.step = c ? c.step : 0;
}
function resetGame() {
  state.token++;
  state.pos = new X.Position(); state.rootFen = X.START_FEN;
  state.selected = -1; state.lastFrom = state.lastTo = -1; state.notes = [];
  state.thinking = false; state.aiMoving = false; state.resigned = 0; state.timeout = 0; state.drawn = false; state.started = false;
  state.hint = null; state.hinting = false; state.shownOver = false; state.recorded = false; state.drawAskPly = -99;
  resetClocks();
  $('result').classList.add('hidden'); hideToast();
}
function newGame(force, splash = true) {
  if (!force && dirtyGame()) { ask('当前对局还没结束，确定要重新开局吗？', () => newGame(true, splash)); return; }
  resetGame(); save(); render();
  if (splash) showVs(); else { sfx.play('start'); maybeAi(); }
}
// 重玩: restart with the same settings (mode, level, side, time control). Asks first while a game is in progress.
function restart() {
  closeModal();
  $('result').classList.add('hidden');
  if (dirtyGame()) { ask('当前对局还没结束，确定要重新开始吗？', () => newGame(true, true), '重玩', '重新开始', '继续对局'); return; }
  newGame(true, true);
}
function undo() {
  if (state.thinking || state.aiMoving || animating) return;
  let n = 1;
  if (state.mode === 'ai' && state.pos.hist.length >= 2) n = 2;
  if (state.mode === 'ai' && state.pos.side === state.humanSide && state.pos.hist.length === 1) n = 1;
  const wasOver = gameOver().over;
  if (wasOver && (state.resigned || state.timeout || state.drawn)) {
    // 悔棋 after 认输 / 超时 / 和棋 only lifts that result
    state.resigned = 0; state.timeout = 0; state.drawn = false; state.shownOver = false; resetStep(state.pos.side);
    $('result').classList.add('hidden'); save(); render(); maybeAi(); return;
  }
  state.shownOver = false; state.hint = null;
  $('result').classList.add('hidden');
  for (let i = 0; i < n; i++) { if (!state.pos.hist.length) break; state.pos.unmake(); state.notes.pop(); }
  if (state.pos.hist.length) { const last = state.pos.hist[state.pos.hist.length - 1]; state.lastFrom = X.mvFrom(last.m); state.lastTo = X.mvTo(last.m); }
  else state.lastFrom = state.lastTo = -1;
  state.selected = -1; resetStep(state.pos.side);
  save(); render(); maybeAi();
}
function resignOrAgain() {
  if (gameOver().over) { newGame(true); return; }
  if (state.thinking) return;
  ask(state.mode === 'ai' ? '确定要认输吗？' : sideName(state.pos.side) + '确定认输吗？', () => {
    state.resigned = state.mode === 'ai' ? state.humanSide : state.pos.side;
    state.token++; state.thinking = false; state.hint = null;
    save(); render(); onGameOver(gameOver());
  }, '认输');
}
function warmAi() { if (state.mode === 'ai' && LEVEL_CFG[state.level].engine === 'pf') ai.ensurePikafish(); }
function setTilt(t) { if (t === state.tilt) return; state.tilt = t; if (board) board.setTilt(state.tilt); save(); render({ noSync: true }); }
function setTheme(id) {
  if (!THEMES[id]) return;
  themeId = id;
  try { localStorage.setItem(LS_THEME, id); } catch (e) {}
  if (board) board.setTheme(id);
  document.querySelectorAll('#segTheme .th').forEach(b => b.classList.toggle('on', b.getAttribute('data-theme') === id));
}
function setBackground(id) {
  if (!BACKGROUNDS[id]) return;
  bgId = id;
  try { localStorage.setItem(LS_BG, id); } catch (e) {}
  if (board) board.setBackground(id);
  const hex = '#' + BACKGROUNDS[id].bg.toString(16).padStart(6, '0');
  document.documentElement.style.background = hex; document.body.style.background = hex;
  const app = document.querySelector('.app'); if (app) app.style.background = hex;
  document.querySelectorAll('#segBg .th').forEach(b => b.classList.toggle('on', b.getAttribute('data-bg') === id));
}
function buildBgRow() {
  const host = $('segBg'); if (!host) return; host.innerHTML = '';
  BG_ORDER.forEach(id => {
    const b = document.createElement('button'); b.className = 'th' + (id === bgId ? ' on' : ''); b.setAttribute('data-bg', id); b.type = 'button';
    try { b.appendChild(bgThumb(id)); } catch (e) {}
    const l = document.createElement('span'); l.textContent = BACKGROUNDS[id].name; b.appendChild(l);
    b.addEventListener('click', () => { sfx.play('select'); setBackground(id); });
    host.appendChild(b);
  });
  setBackground(bgId);
}
function buildThemeRow() {
  const host = $('segTheme'); host.innerHTML = '';
  THEME_ORDER.forEach(id => {
    const b = document.createElement('button'); b.className = 'th' + (id === themeId ? ' on' : ''); b.setAttribute('data-theme', id); b.type = 'button';
    try { b.appendChild(themeThumb(id)); } catch (e) {}
    const l = document.createElement('span'); l.textContent = THEMES[id].name; b.appendChild(l);
    b.addEventListener('click', () => setTheme(id));
    host.appendChild(b);
  });
}
function applySettings() {
  sfx.setEnabled(settings.sound);
  if (board) { board.fx = settings.fx; board.setRuler(settings.ruler); }
  try { localStorage.setItem(LS_SET, JSON.stringify(settings)); } catch (e) {}
}
function saveStats() { try { localStorage.setItem(LS_STATS, JSON.stringify(stats)); } catch (e) {} }
function save() {
  try {
    localStorage.setItem(LS, JSON.stringify({
      moves: state.pos.hist.map(h => X.iccs(h.m)), mode: state.mode, level: state.level, lvScale: 2, humanSide: state.humanSide, tc: state.tc,
      flipTurn: state.flipTurn, resigned: state.resigned, timeout: state.timeout, drawn: state.drawn, recorded: state.recorded, notes: state.notes, tilt: state.tilt,
      used: state.used, left: state.left, byo: state.byo, step: state.step
    }));
    localStorage.setItem(LS_LV, '2');
  } catch (e) {}
}
function load() {
  try { const s = JSON.parse(localStorage.getItem(LS_SET) || 'null'); if (s) for (const k of Object.keys(settings)) if (typeof s[k] === 'boolean') settings[k] = s[k]; } catch (e) {}
  try {
    const d = JSON.parse(localStorage.getItem(LS) || 'null');
    if (!d || !Array.isArray(d.moves)) { resetClocks(); return false; }
    state.mode = d.mode === 'pvp' ? 'pvp' : 'ai';
    state.level = migLevel(d.level);
    state.humanSide = d.humanSide === X.BLACK ? X.BLACK : X.RED;
    state.tc = [0, 5, 10, 15].indexOf(d.tc) >= 0 ? d.tc : 10;
    state.flipTurn = !!d.flipTurn; state.resigned = d.resigned || 0; state.timeout = d.timeout || 0; state.drawn = !!d.drawn; state.recorded = !!d.recorded;
    state.tilt = d.tilt === 'top' ? 'top' : 'persp';
    state.pos = new X.Position(); state.notes = [];
    for (let i = 0; i < d.moves.length; i++) {
      const m = X.parseIccs(d.moves[i]);
      if (!state.pos.isLegal(m)) break;
      const note = (d.notes && d.notes[i]) || state.pos.notation(m);
      state.pos.make(m); state.notes.push(note);
      state.lastFrom = X.mvFrom(m); state.lastTo = X.mvTo(m);
    }
    resetClocks();
    if (d.used) state.used = { 1: +d.used[1] || 0, 2: +d.used[2] || 0 };
    if (d.left && tcCfg()) state.left = { 1: +d.left[1] || 0, 2: +d.left[2] || 0 };
    if (d.byo) state.byo = { 1: !!d.byo[1], 2: !!d.byo[2] };
    if (typeof d.step === 'number' && tcCfg()) state.step = Math.max(d.step, 5000);
    state.started = state.pos.hist.length > 0;
    state.shownOver = gameOver().over;
    return true;
  } catch (e) { resetClocks(); return false; }
}

// ---------- lobby / setup / VS ----------
function updateLobby() {
  $('lbName').textContent = stats.name; $('lbRank').textContent = rankName();
  const tot = stats.w + stats.l + stats.d;
  $('lbRec').textContent = '战绩 ' + stats.w + '胜 ' + stats.l + '负 ' + stats.d + '和' + (tot ? ' · 胜率 ' + Math.round(stats.w * 100 / tot) + '%' : '');
  const resumable = state.pos.hist.length > 0 && !gameOver().over;
  $('cardCont').hidden = !resumable;
  if (resumable) $('contInfo').textContent = (state.mode === 'ai' ? '人机对战 · ' + LV[state.level] : '双人对弈') + ' · 第' + Math.ceil(state.pos.hist.length / 2) + '回合' + (state.tc ? ' · ' + state.tc + '分钟' : ' · 不限时');
}
function showLobby() {
  $('result').classList.add('hidden'); $('settings').hidden = true;
  state.selected = -1; render({ noSync: true });
  updateLobby(); $('lobby').hidden = false; drawInk();
}
function openSetup(mode) {
  setupMode = mode;
  $('setupTitle').textContent = mode === 'ai' ? '人机对战' : '双人对弈';
  $('setupAi').hidden = mode !== 'ai';
  paintSetup();
  $('setup').hidden = false;
}
function paintSetup() {
  document.querySelectorAll('#pqLevel .plq').forEach(b => b.classList.toggle('on', +b.dataset.level === pref.level));
  document.querySelectorAll('#pqSide .plq').forEach(b => b.classList.toggle('on', +b.dataset.side === pref.side));
  document.querySelectorAll('#pqTime .plq').forEach(b => b.classList.toggle('on', +b.dataset.tc === pref.tc));
}
function startFromSetup() {
  try { localStorage.setItem(LS_PREF, JSON.stringify(pref)); } catch (e) {}
  sfx.unlock();
  state.mode = setupMode; state.tc = pref.tc;
  if (setupMode === 'ai') { state.level = pref.level; state.humanSide = pref.side === 0 ? (Math.random() < 0.5 ? X.RED : X.BLACK) : pref.side; warmAi(); }
  $('setup').hidden = true; $('lobby').hidden = true;
  newGame(true, true);
}
function showVs() {
  const vs = $('vs');
  const me = state.mode === 'ai' ? state.humanSide : X.RED, op = X.opp(me);
  const who = (side) => {
    const isAi = state.mode === 'ai' && side !== state.humanSide;
    const nm = state.mode === 'ai' ? (isAi ? '电脑' : stats.name) : sideName(side);
    const sub = (side === X.RED ? '执红先行' : '执黑后走') + ' · ' + (state.mode === 'ai' ? (isAi ? LV[state.level] : rankName()) : (side === X.RED ? '先手' : '后手'));
    return '<div class="who"><div class="big ' + (side === X.RED ? 'r' : 'b') + '">' + (side === X.RED ? '帥' : '將') + '</div><div class="nm">' + nm + '</div><div class="sub">' + sub + '</div></div>';
  };
  vs.innerHTML = '<div class="half l">' + who(me) + '</div><div class="half r">' + who(op) + '</div><div class="vsw">VS</div><div class="go">对局开始</div>';
  vs.hidden = false; state.splash = true;
  sfx.play('vs', 80);
  setTimeout(() => { vs.hidden = true; vs.innerHTML = ''; state.splash = false; lastTick = performance.now(); sfx.play('start'); render({ noSync: true }); maybeAi(); }, window.__xqVsMs || 2100);
}
// 国风 backdrop for the lobby: layered ink mountains, mist, a pale sun, gold ribbons (all procedural)
function drawInk() {
  const c = $('inkBg'); if (!c || $('lobby').hidden) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight;
  if (!W || !H) return;
  c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // sun
  const sx = W * 0.8, sy = H * 0.33, sr = Math.min(W, H) * 0.075;
  const sg = g.createRadialGradient(sx, sy, 0, sx, sy, sr * 2.4); sg.addColorStop(0, 'rgba(255,236,214,0.9)'); sg.addColorStop(0.42, 'rgba(240,160,130,0.55)'); sg.addColorStop(1, 'rgba(240,160,130,0)');
  g.fillStyle = sg; g.beginPath(); g.arc(sx, sy, sr * 2.4, 0, 6.283); g.fill();
  g.fillStyle = 'rgba(214,92,70,0.55)'; g.beginPath(); g.arc(sx, sy, sr * 0.62, 0, 6.283); g.fill();
  // mountains: 4 layers, far = pale, near = deep teal
  const layers = [[0.44, 'rgba(120,170,156,0.35)', 0.16], [0.56, 'rgba(78,136,120,0.45)', 0.2], [0.72, 'rgba(40,96,84,0.55)', 0.17], [0.88, 'rgba(18,62,54,0.7)', 0.13]];
  layers.forEach(([base, col, amp], li) => {
    const ph = [rnd() * 6, rnd() * 6, rnd() * 6];
    g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) {
      const t = x / W;
      const y = H * base - H * amp * (0.55 * Math.pow(Math.abs(Math.sin(t * 3.1 + ph[0])), 2.2) + 0.3 * Math.abs(Math.sin(t * 7.3 + ph[1])) + 0.15 * Math.sin(t * 17 + ph[2]));
      g.lineTo(x, y);
    }
    g.lineTo(W, H); g.closePath();
    const lg = g.createLinearGradient(0, H * (base - amp), 0, H); lg.addColorStop(0, col); lg.addColorStop(1, 'rgba(220,236,228,0.05)');
    g.fillStyle = lg; g.fill();
    // mist band
    const mg = g.createLinearGradient(0, H * base - H * 0.05, 0, H * base + H * 0.06);
    mg.addColorStop(0, 'rgba(230,242,236,0)'); mg.addColorStop(0.5, 'rgba(230,242,236,' + (0.35 - li * 0.05) + ')'); mg.addColorStop(1, 'rgba(230,242,236,0)');
    g.fillStyle = mg; g.fillRect(0, H * base - H * 0.05, W, H * 0.11);
  });
  // gold ribbons
  const rib = (y0, amp, w, a) => {
    const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, 'rgba(226,178,74,0)'); gr.addColorStop(0.3, `rgba(240,200,110,${a})`); gr.addColorStop(0.7, `rgba(214,160,60,${a})`); gr.addColorStop(1, 'rgba(226,178,74,0)');
    g.strokeStyle = gr; g.lineWidth = w; g.lineCap = 'round'; g.beginPath();
    for (let x = -10; x <= W + 10; x += 6) { const y = y0 + Math.sin(x / W * 5.2 + y0) * amp; if (x < 0) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke();
  };
  rib(H * 0.12, H * 0.03, 3, 0.7); rib(H * 0.15, H * 0.025, 1.2, 0.6); rib(H * 0.93, H * 0.02, 2.5, 0.6);
  // a few cranes / birds
  g.strokeStyle = 'rgba(20,50,44,0.6)'; g.lineWidth = 1.6; g.lineCap = 'round';
  [[0.14, 0.36, 1], [0.22, 0.33, 0.8], [0.28, 0.38, 0.6]].forEach(([bx, by, s]) => {
    const x = W * bx, y = H * by, k = 9 * s;
    g.beginPath(); g.moveTo(x - k, y - k * 0.3); g.quadraticCurveTo(x - k * 0.4, y - k * 0.6, x, y); g.quadraticCurveTo(x + k * 0.4, y - k * 0.6, x + k, y - k * 0.3); g.stroke();
  });
}
window.addEventListener('resize', () => drawInk());

// ---------- boot ----------
function bindUi() {
  $('btnUndo').addEventListener('click', undo);
  $('btnRestart').addEventListener('click', restart);
  $('btnHint').addEventListener('click', hint);
  $('btnDraw').addEventListener('click', offerDraw);
  $('btnResign').addEventListener('click', resignOrAgain);
  $('btnLobby').addEventListener('click', showLobby);
  $('btnSettings').addEventListener('click', () => { $('settings').hidden = false; render({ noSync: true }); });
  $('lbSettings').addEventListener('click', () => { $('settings').hidden = false; render({ noSync: true }); });
  $('btnCloseSettings').addEventListener('click', () => { $('settings').hidden = true; lastTick = performance.now(); });
  $('settings').addEventListener('click', (e) => { if (e.target === $('settings')) $('settings').hidden = true; });
  $('btnNew').addEventListener('click', () => { $('settings').hidden = true; if (!$('lobby').hidden) return; newGame(false); });
  document.querySelectorAll('#segTilt [data-tilt]').forEach(b => b.addEventListener('click', () => setTilt(b.getAttribute('data-tilt'))));
  $('flipTurn').addEventListener('change', () => { state.flipTurn = $('flipTurn').checked; save(); render({ noSync: true }); });
  const tog = (id, key) => $(id).addEventListener('change', () => {
    settings[key] = $(id).checked; applySettings(); render({ noSync: true });
    if (key === 'sound' && settings.sound) { sfx.unlock(); sfx.play('select'); }
  });
  tog('optSound', 'sound'); tog('optHints', 'hints'); tog('optFx', 'fx'); tog('optRuler', 'ruler'); tog('optThreat', 'threats');
  $('btnView').addEventListener('click', () => setTilt(state.tilt === 'top' ? 'persp' : 'top'));
  $('modalNo').addEventListener('click', closeModal);
  $('modalYes').addEventListener('click', () => { const cb = confirmCb; closeModal(); if (cb) cb(); });
  $('resAgain').addEventListener('click', () => { $('result').classList.add('hidden'); newGame(true); });
  $('resView').addEventListener('click', () => { $('result').classList.add('hidden'); });
  $('resLobby').addEventListener('click', showLobby);
  // lobby
  $('cardAi').addEventListener('click', () => { sfx.unlock(); sfx.play('select'); openSetup('ai'); });
  $('cardPvp').addEventListener('click', () => { sfx.unlock(); sfx.play('select'); openSetup('pvp'); });
  $('cardCont').addEventListener('click', () => { sfx.unlock(); sfx.play('start'); $('lobby').hidden = true; lastTick = performance.now(); warmAi(); render({ noSync: true }); maybeAi(); });
  $('setup').addEventListener('click', (e) => { if (e.target === $('setup')) $('setup').hidden = true; });
  document.querySelectorAll('#pqLevel .plq').forEach(b => b.addEventListener('click', () => { pref.level = +b.dataset.level; sfx.play('select'); paintSetup(); }));
  document.querySelectorAll('#pqSide .plq').forEach(b => b.addEventListener('click', () => { pref.side = +b.dataset.side; sfx.play('select'); paintSetup(); }));
  document.querySelectorAll('#pqTime .plq').forEach(b => b.addEventListener('click', () => { pref.tc = +b.dataset.tc; sfx.play('select'); paintSetup(); }));
  $('btnGo').addEventListener('click', startFromSetup);
  $('lbName').addEventListener('click', () => {
    const n = (window.prompt('修改昵称（最多8个字）', stats.name) || '').trim().slice(0, 8);
    if (n) { stats.name = n; saveStats(); updateLobby(); render({ noSync: true }); }
  });
  ai.on(() => { if (state.thinking || state.mode === 'ai') updateChrome(gameOver()); });
}

async function boot() {
  load();
  // migration done: from now on saved levels are on the 5-level scale
  try { localStorage.setItem(LS_LV, '2'); localStorage.setItem(LS_PREF, JSON.stringify(pref)); } catch (e) {}
  save(); saveStats();   // persist the migrated level / per-level record
  lvScaleNew = true;
  sfx.setEnabled(settings.sound);
  setPieceFont('twkai');
  try { const f = new FontFace('XQKai', 'url(fonts/piece.woff)'); document.fonts.add(f); await Promise.race([f.load(), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
  bindUi();
  updateLobby(); drawInk();
  if (!webglAvailable()) { fallback2d(); return; }
  buildThemeRow();
  buildBgRow();
  const tInit = performance.now();
  try {
    board = new Board3D($('boardWrap'), { onPick: selectOrMove, onLayout: placeCards, tilt: state.tilt, theme: themeId, bg: bgId, slack: 0.35, preserve: /[?&]shot=1/.test(location.search) });
  } catch (e) { console.error(e); fallback2d(); return; }
  window.__xqInitMs = Math.round(performance.now() - tInit);
  $('loading').hidden = true;
  applySettings();
  board.setNearSide(nearSide(), false);
  render({ instant: true });
  warmAi();
  window.__xq = {
    state, settings, stats, board, ai, sfx, render, newGame: () => newGame(true, false), selectSq: selectOrMove, gameOver, maybeAi, hint, offerDraw, undo,
    playIccs: (s) => applyMove(X.parseIccs(s)), setTheme, get themeId() { return themeId; },
    playIccsInstant: (s) => applyMove(X.parseIccs(s), { instant: true }),
    loadFen: (fen) => { resetGame(); state.pos = new X.Position(fen); state.rootFen = state.pos.fen(); render({ instant: true }); },
    setMode: (m) => { state.mode = m; render(); }, setLevel: (n) => { state.level = n; warmAi(); render({ noSync: true }); },
    setHumanSide: (s) => { state.humanSide = s; render(); },
    setOpt: (k, v) => { settings[k] = v; applySettings(); render({ noSync: true }); },
    showLobby, openSetup, startFromSetup, pref, showResult: () => showResult(gameOver()),
    screenOf: (sq) => board.screenOf(sq), restart, setBackground, get bgId() { return bgId; }, busy: () => animating || state.thinking || board.busy()
  };
}

// Player blocks sit on the table right above / below the 3D board (no plates, never over the board).
function placeCards(lay) {
  const top = $('plTop'), bot = $('plBot'), wrap = $('boardWrap');
  const gap = 4, strip = 44;   // strip: room for the ‹ / ☰ buttons above the top block
  const th = top.offsetHeight || 60, bh = bot.offsetHeight || 60;
  const need = Math.max(th + strip, bh) + gap + 2;
  if (board && board.reserveY !== need) { board.reserveY = need; board._place(); lay = board.layout; }
  lay = lay || (board && board.layout);
  if (!lay) return;
  const t = Math.max(strip - 4, lay.top - th - gap);
  const b = Math.min(lay.H - bh - 4, lay.bottom + gap);
  top.style.top = 'auto'; top.style.bottom = Math.round((wrap.clientHeight || lay.H) - t - th) + 'px';
  bot.style.bottom = 'auto'; bot.style.top = Math.round(b) + 'px';
}
function fallback2d() {
  $('loading').hidden = true;
  ['banner', 'btnSound', 'capBot', 'capTop', 'overlay'].forEach(id => { if (!$(id)) { const d = document.createElement(id === 'btnSound' ? 'button' : 'div'); d.id = id; d.hidden = true; document.body.appendChild(d); } });
  const c = document.createElement('canvas'); c.id = 'board'; $('boardWrap').appendChild(c);
  const s = document.createElement('script'); s.src = 'app2d.js'; document.body.appendChild(s);
}
boot();
