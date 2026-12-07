// 中国象棋 v5 — 3D board (Three.js) + Pikafish AI + original game sounds/effects.
// Rules/status/notation: engine.js (window.Xiangqi).
import { Board3D, webglAvailable, PIECE_FONTS, setPieceFont, THEMES, THEME_ORDER, themeThumb } from './board3d.js';
import { AI, LEVEL_CFG } from './ai.js';
import { SFX } from './sfx.js';

const X = window.Xiangqi;
const LS = 'xiangqi_game_v1';
const LS_SET = 'xiangqi_settings_v2';
const LS_THEME = 'xiangqi_theme_v1';
let themeId = 'honey';
try { const t = localStorage.getItem(LS_THEME); if (t && THEMES[t]) themeId = t; } catch (e) {}
const $ = (id) => document.getElementById(id);

const state = {
  pos: new X.Position(), rootFen: X.START_FEN,
  mode: 'pvp', level: 2, humanSide: X.RED, flipTurn: false,
  selected: -1, lastFrom: -1, lastTo: -1, notes: [],
  thinking: false, aiMoving: false, resigned: 0, started: false, tilt: 'persp', token: 0,
  hint: null, hinting: false, shownOver: false,
  clock: { 1: 0, 2: 0 }, clockSide: 0, clockT0: 0
};
// 对局设置 (persisted separately; sound is ON by default)
const settings = { sound: true, hints: true, fx: true, ruler: true, threats: true };
let confirmCb = null;
const ai = new AI('./');
const sfx = new SFX('sfx/');
let board = null;
let animating = false;
let toastTimer = 0;

function gameOver() {
  if (state.resigned) return { over: true, reason: 'resign', winner: X.opp(state.resigned), check: false };
  return state.pos.status();
}

function nearSide() {
  if (state.mode === 'ai') return state.humanSide;
  if (state.flipTurn) {
    const st = gameOver();
    if (st.over && st.winner) return st.winner;
    return state.pos.side;
  }
  return X.RED;
}

function legalTargets() {
  if (state.selected < 0) return { dots: [], capsFree: [], capsRooted: [] };
  return X.classifyTargets(state.pos, state.selected);
}

function threatSquares(st) {
  if (!settings.threats || st.over || state.thinking) return [];
  // the side about to move (in 人机 only for the human)
  const side = state.pos.side;
  if (state.mode === 'ai' && side !== state.humanSide) return [];
  return X.threatened(state.pos.board, side);
}

function render(opts = {}) {
  const st = gameOver();
  if (board) {
    if (!opts.noSync) board.sync(state.pos.board);
    board.setNearSide(nearSide(), !opts.instant);
    // target markers only on the human's turn (never during AI think/move)
    const humanTurn = !st.over && !state.thinking && !state.aiMoving && !(state.mode === 'ai' && state.pos.side !== state.humanSide);
    const tg = humanTurn ? legalTargets() : { dots: [], capsFree: [], capsRooted: [] };
    const show = settings.hints;
    board.setMarkers({
      dots: show ? tg.dots : [],
      capsFree: show ? tg.capsFree : [],
      capsRooted: show ? tg.capsRooted : [],
      lastFrom: state.lastFrom, lastTo: state.lastTo,
      threats: threatSquares(st).filter(s => s !== state.selected),
      check: (st.check || (st.over && st.reason === 'mate')) ? state.pos.kingSq(state.pos.side) : -1
    });
    // dots are what picking prefers; keep them even when hidden so taps still land
    if (!show) { board.dotSet = new Set(tg.dots); board.capSet = new Set(tg.capsFree.concat(tg.capsRooted)); }
    board.setLift(state.selected);
    if (state.hint) board.setHint(state.hint.from, state.hint.to); else board.clearHint();
  }
  updateChrome(st);
}

function aiStatusText() {
  if (ai.pfState === 'loading') {
    const pct = Math.round(ai.progress * 100);
    return '电脑加载中' + (pct > 0 && pct < 100 ? ' ' + pct + '%' : '…');
  }
  return '电脑思考中…';
}

function sideName(s) { return s === X.RED ? '红方' : '黑方'; }

function updateChrome(st) {
  const status = $('status');
  status.className = 'status';
  if (state.thinking || state.aiMoving) {
    status.innerHTML = '<span class="think">' + (state.aiMoving ? '电脑走棋…' : aiStatusText()) + '</span>';
  } else if (st.over) {
    status.className = 'status over';
    const w = st.winner === X.RED ? '红方胜' : '黑方胜';
    const why = st.reason === 'mate' ? '将死' : st.reason === 'stale' ? '困毙' : '对方认输';
    status.textContent = w + '（' + why + '）';
  } else if (st.check) {
    status.className = 'status check';
    status.textContent = sideName(X.opp(state.pos.side)) + '将军！' + sideName(state.pos.side) + '走棋';
  } else {
    status.textContent = sideName(state.pos.side) + '走棋';
  }
  // player cards: top = far side, bottom = near side
  const near = nearSide(), far = X.opp(near);
  const lvl = LEVEL_CFG[state.level].name;
  const card = (el, av, nm, sub, side, tray) => {
    const isAi = state.mode === 'ai' && side !== state.humanSide;
    av.className = 'avatar ' + (side === X.RED ? 'r' : 'b');
    av.textContent = side === X.RED ? '帅' : '将';
    nm.innerHTML = (state.mode === 'ai' ? (isAi ? '电脑' : '我') : sideName(side)) +
      '<em>' + (state.mode === 'ai' ? (isAi ? sideName(side) + ' · ' + lvl : sideName(side)) : (side === X.RED ? '先手' : '后手')) + '</em>';
    const busyAi = state.thinking || state.aiMoving;
    const myTurn = !st.over && (state.aiMoving ? isAi : state.pos.side === side);
    el.classList.toggle('turn', myTurn);
    el.classList.toggle('thinking', isAi && busyAi);
    // captured: pieces this side has taken
    const taken = state.pos.hist.filter(h => h.cap && X.sideOf(h.cap) !== side).map(h => h.cap);
    tray.innerHTML = taken.length ? taken.map(p => '<span class="cap ' + (X.sideOf(p) === X.RED ? 'r' : 'b') + '">' + X.charOf(p) + '</span>').join('') : '';
    let html = '';
    if (isAi && busyAi) html = '<span class="t">' + (ai.pfState === 'loading' && state.thinking ? aiStatusText() : (state.aiMoving ? '落子中' : '思考中') + '<i>.</i><i>.</i><i>.</i>') + '</span>' + html;
    else if (!html && myTurn && !(state.mode === 'ai' && isAi)) html = '<span class="t" style="color:#d8c4a4">轮到' + (state.mode === 'ai' ? '你' : sideName(side)) + '走棋</span>';
    // this side's latest move
    const n = state.notes.length, mine = (n && X.opp(state.pos.side) === side) ? state.notes[n - 1] : '';
    if (mine && !(isAi && busyAi)) html += '<span class="plast">' + (html ? '　' : '') + '上一步 ' + mine + '</span>';
    sub.innerHTML = html;
  };
  card($('plTop'), $('avTop'), $('nmTop'), $('subTop'), far, $('trayTop'));
  card($('plBot'), $('avBot'), $('nmBot'), $('subBot'), near, $('trayBot'));
  tickClock();

  // settings sheet
  $('tabPvp').classList.toggle('on', state.mode === 'pvp');
  $('tabAi').classList.toggle('on', state.mode === 'ai');
  $('optsAi').hidden = state.mode !== 'ai';
  $('optsPvp').hidden = state.mode === 'ai';
  document.querySelectorAll('#segLevel [data-level]').forEach(b => b.classList.toggle('on', +b.getAttribute('data-level') === state.level));
  $('sideRed').classList.toggle('on', state.humanSide === X.RED);
  $('sideBlack').classList.toggle('on', state.humanSide === X.BLACK);
  document.querySelectorAll('#segTilt [data-tilt]').forEach(b => b.classList.toggle('on', b.getAttribute('data-tilt') === state.tilt));
  $('flipTurn').checked = state.flipTurn;
  $('optSound').checked = settings.sound; $('optHints').checked = settings.hints; $('optFx').checked = settings.fx;
  $('optRuler').checked = settings.ruler; $('optThreat').checked = settings.threats;
  $('btnView').textContent = state.tilt === 'top' ? '切换立体' : '切换俯视';
  // action bar
  const humanTurn = !st.over && !state.thinking && !state.aiMoving && !(state.mode === 'ai' && state.pos.side !== state.humanSide);
  $('btnUndo').disabled = state.thinking || state.aiMoving || state.pos.hist.length === 0;
  $('btnHint').disabled = !humanTurn || state.hinting;
  const again = st.over;
  $('btnResign').classList.toggle('danger', !again); $('btnResign').classList.toggle('again', again);
  $('lblResign').textContent = again ? '再来一局' : '认输';
  $('icFlag').style.display = again ? 'none' : ''; $('icAgain').style.display = again ? '' : 'none';
  $('btnResign').disabled = state.thinking && !again;
  // engine note
  let note = '';
  if (state.mode === 'ai') {
    const cfg = LEVEL_CFG[state.level];
    if (cfg.engine === 'pf') {
      if (ai.pfState === 'loading') note = '正在下载棋力引擎 ' + Math.round(ai.progress * 100) + '%（约 50MB，只需一次）';
      else if (ai.pfState === 'failed') note = '强力引擎无法运行，已改用内置引擎';
      else if (ai.pfState === 'ready') note = state.level === 3 ? '皮卡鱼引擎 · 全力' : '皮卡鱼引擎 · 限力';
    } else note = '内置引擎 · 入门';
  }
  $('engineNote').textContent = note; $('engineNote2').textContent = note;
  renderMoves();
}

// 用时: elapsed thinking time per side (count-up, no time limit)
function fmt(ms) { const t = Math.floor(ms / 1000); return String(Math.floor(t / 60)).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); }
function tickClock() {
  const st = gameOver(), now = performance.now();
  const running = !st.over ? state.pos.side : 0;
  if (state.clockSide) state.clock[state.clockSide] += now - state.clockT0;
  state.clockSide = running; state.clockT0 = now;
  const near = nearSide();
  $('clkBot').innerHTML = '用时<b>' + fmt(state.clock[near]) + '</b>';
  $('clkTop').innerHTML = '用时<b>' + fmt(state.clock[X.opp(near)]) + '</b>';
}
setInterval(() => { if (board) tickClock(); }, 1000);

function renderMoves() {
  let html = '';
  for (let i = 0; i < state.notes.length; i += 2) {
    html += '<div class="mv"><b>' + ((i / 2) + 1) + '.</b><span>' + state.notes[i] + '</span><span>' + (state.notes[i + 1] || '') + '</span></div>';
  }
  if (!html) html = '<div style="color:#8f7a5a">尚未开始</div>';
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
  el.innerHTML = '<div class="flash"></div><div class="word"><span>将</span><span>军</span></div>';
  $('boardWrap').appendChild(el); setTimeout(() => { if (!window.__xqFxHold) el.remove(); }, 1300);
  if (board) board.shakeCam(0.05, 300);
}
function fxCapture(sq) {
  if (!settings.fx || !board) return;
  const p = board.screenOf(sq), wrap = $('boardWrap'), r = wrap.getBoundingClientRect();
  const el = document.createElement('div'); el.className = 'fx-cap'; el.textContent = '吃';
  // keep the pop on the board: never over the player plates or off the edges.
  // The pop rises ~100px; near the top plate it drops down instead.
  let x = p.x - r.left, y = p.y - r.top;
  let lo = 0, hi = r.height;
  [$('plTop'), $('plBot')].forEach(pl => {
    if (!pl || pl.parentNode !== wrap) return;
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
    el.innerHTML = '<div class="slash s1"></div><div class="slash s2"></div><div class="ink"></div><div class="seal"><span>绝</span><span>杀</span></div><div class="sub">' + sub + '</div>';
    $('boardWrap').appendChild(el);
    if (board) setTimeout(() => board.shakeCam(0.12, 420), 560);
    setTimeout(() => { el.remove(); res(); }, 2500);
  });
}

function humanResult(st) {
  // 'win' | 'lose' | 'neutral' (pvp)
  if (state.mode !== 'ai') return 'neutral';
  return st.winner === state.humanSide ? 'win' : 'lose';
}

async function onGameOver(st) {
  if (state.shownOver) return;
  state.shownOver = true;
  const hr = humanResult(st);
  const winnerName = st.winner === X.RED ? '红方' : '黑方';
  if (st.reason === 'mate') {
    sfx.play('mate', 120);
    await fxMate(winnerName + '胜');
    sfx.play(hr === 'lose' ? 'lose' : 'win');
  } else {
    sfx.play(hr === 'lose' ? 'lose' : 'win', 150);
    if (st.reason === 'stale' && settings.fx) await new Promise(r => setTimeout(r, 500));
  }
  showResult(st);
}
function showResult(st) {
  const hr = humanResult(st);
  const t = $('resTitle');
  t.textContent = hr === 'win' ? '胜利' : hr === 'lose' ? '失败' : (st.winner === X.RED ? '红方胜' : '黑方胜');
  t.className = 'title ' + (hr === 'lose' ? 'lose' : 'win');
  $('resWhy').textContent = st.reason === 'mate' ? '绝杀！' + (st.winner === X.RED ? '红方' : '黑方') + '将死对方'
    : st.reason === 'stale' ? '困毙：对方无棋可走' : (hr === 'win' ? '电脑认输' : (st.winner === X.RED ? '黑方' : '红方') + '认输');
  $('result').classList.remove('hidden');
}

// ---------- moves ----------
async function applyMove(m, opts = {}) {
  if (!m || !state.pos.isLegal(m)) return false;
  const note = state.pos.notation(m);
  const from = X.mvFrom(m), to = X.mvTo(m);
  const cap = state.pos.board[to];
  state.selected = -1; state.hint = null;
  state.pos.make(m);
  state.notes.push(note);
  state.lastFrom = from; state.lastTo = to; state.started = true;
  save();
  const st = gameOver();
  if (board && !opts.instant) {
    animating = true;
    board.clearHint();
    board.setMarkers({ dots: [], caps: [], lastFrom: -1, lastTo: -1, check: -1 });
    updateChrome(gameOver());
    if (opts.preLift) { board.setLift(from); await new Promise(r => setTimeout(r, opts.preLift)); }   // 对方提子
    let sounded = false;
    sfx.wake();                                   // the AI answers without a tap: bring a sleeping audio context back before the piece lands
    await board.animateMove(from, to, 340, {
      fx: settings.fx,
      onHit: () => { sounded = true; sfx.play('capture'); fxCapture(to); },
      onLand: () => { if (!cap) { sounded = true; sfx.play('move'); } }
    });
    animating = false;
    if (!sounded) sfx.play(cap ? 'capture' : 'move');   // safety net: every move makes exactly one 落子 / 吃子 sound
  } else if (!opts.instant) sfx.play(cap ? 'capture' : 'move');
  state.aiMoving = false;
  render({ noSync: false });
  if (!opts.instant) {
    if (st.over) onGameOver(st);
    else if (st.check) { sfx.play('check', 60); fxCheck(state.pos.kingSq(state.pos.side)); }
  }
  maybeAi();
  return true;
}

function humanCanMove() {
  if (state.thinking || animating) return false;
  if (gameOver().over) return false;
  if (state.mode === 'ai' && state.pos.side !== state.humanSide) return false;
  return true;
}

async function maybeAi() {
  if (state.mode !== 'ai' || state.thinking) return;
  if (gameOver().over || state.pos.side === state.humanSide) return;
  state.thinking = true;
  const token = ++state.token;
  render({ noSync: true });
  const moves = state.pos.hist.map(h => X.iccs(h.m));
  const legal = new Set(state.pos.legalMoves().map(X.iccs));
  const minDelay = new Promise(r => setTimeout(r, window.__xqThinkMinMs || 450));   // test hook can hold the thinking state longer
  let res = null;
  try { res = await ai.think(state.rootFen, moves, state.level, legal); } catch (e) { res = null; }
  await minDelay;
  if (token !== state.token) return;   // game changed meanwhile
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
    const list = pos.legalFrom(state.selected);
    for (const m of list) if (X.mvTo(m) === sq) { applyMove(m); return; }
  }
  const p = pos.board[sq];
  if (p && X.sideOf(p) === pos.side) {
    state.selected = state.selected === sq ? -1 : sq;
    sfx.play('select');
    render({ noSync: true });
    return;
  }
  if (state.selected >= 0) { state.selected = -1; render({ noSync: true }); }
}

// ---------- 提示 ----------
async function hint() {
  if (!humanCanMove() || state.hinting) return;
  state.hinting = true; render({ noSync: true });
  toast('正在计算提示…', 0);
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
    toast('提示：' + state.hint.note, 2600);
    sfx.play('hint');
  } else toast('暂时没有提示', 1400);
  render({ noSync: true });
}

function dirtyGame() { return state.pos.hist.length > 0 && !gameOver().over; }
function ask(text, cb) { $('modalText').textContent = text; $('modal').classList.remove('hidden'); confirmCb = cb; }
function closeModal() { $('modal').classList.add('hidden'); confirmCb = null; }

function resetGame() {
  state.token++;
  state.pos = new X.Position(); state.rootFen = X.START_FEN;
  state.selected = -1; state.lastFrom = state.lastTo = -1; state.notes = [];
  state.thinking = false; state.aiMoving = false; state.resigned = 0; state.started = false; state.hint = null; state.hinting = false; state.shownOver = false;
  state.clock = { 1: 0, 2: 0 }; state.clockSide = 0;
  $('result').classList.add('hidden'); hideToast();
}
function newGame(force) {
  if (!force && dirtyGame()) { ask('当前对局还没结束，确定要开始新局吗？', () => newGame(true)); return; }
  resetGame(); save(); render(); sfx.play('start'); maybeAi();
}

function undo() {
  if (state.thinking || state.aiMoving || animating) return;
  let n = 1;
  if (state.mode === 'ai' && state.pos.hist.length >= 2) n = 2;
  if (state.mode === 'ai' && state.pos.side === state.humanSide && state.pos.hist.length === 1) n = 1;
  if (state.resigned && state.pos.hist.length === 0) { state.resigned = 0; save(); render(); return; }
  state.resigned = 0; state.shownOver = false; state.hint = null;
  $('result').classList.add('hidden');
  for (let i = 0; i < n; i++) { if (!state.pos.hist.length) break; state.pos.unmake(); state.notes.pop(); }
  if (state.pos.hist.length) { const last = state.pos.hist[state.pos.hist.length - 1]; state.lastFrom = X.mvFrom(last.m); state.lastTo = X.mvTo(last.m); }
  else state.lastFrom = state.lastTo = -1;
  state.selected = -1;
  save(); render(); maybeAi();
}

function resignOrAgain() {
  if (gameOver().over) { newGame(true); return; }
  if (state.thinking) return;
  ask('确定认输吗？', () => {
    state.resigned = state.mode === 'ai' ? state.humanSide : state.pos.side;
    state.token++; state.thinking = false; state.hint = null;
    save(); render(); onGameOver(gameOver());
  });
}
function changeMode(mode) {
  if (mode === state.mode) return;
  const go = () => { state.mode = mode; if (mode === 'ai') warmAi(); newGame(true); };
  if (dirtyGame()) ask('切换模式会开始新局，确定吗？', go); else go();
}
function changeSide(side) {
  if (side === state.humanSide) return;
  const go = () => { state.humanSide = side; newGame(true); };
  if (dirtyGame()) ask('更换执棋颜色会开始新局，确定吗？', go); else go();
}
function warmAi() {
  if (state.mode === 'ai' && LEVEL_CFG[state.level].engine === 'pf') ai.ensurePikafish();
}
function setTilt(t) {
  if (t === state.tilt) return;
  state.tilt = t; if (board) board.setTilt(state.tilt); save(); render({ noSync: true });
}
function setTheme(id) {
  if (!THEMES[id]) return;
  themeId = id;
  try { localStorage.setItem(LS_THEME, id); } catch (e) {}
  if (board) board.setTheme(id);
  document.querySelectorAll('#segTheme .th').forEach(b => b.classList.toggle('on', b.getAttribute('data-theme') === id));
}
function buildThemeRow() {
  const host = $('segTheme'); if (!host) return;
  host.innerHTML = '';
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

function save() {
  try {
    localStorage.setItem(LS, JSON.stringify({
      moves: state.pos.hist.map(h => X.iccs(h.m)), mode: state.mode, level: state.level, humanSide: state.humanSide,
      flipTurn: state.flipTurn, resigned: state.resigned, notes: state.notes, tilt: state.tilt
    }));
  } catch (e) {}
}
function load() {
  try {
    const s = JSON.parse(localStorage.getItem(LS_SET) || 'null');
    if (s) for (const k of Object.keys(settings)) if (typeof s[k] === 'boolean') settings[k] = s[k];
  } catch (e) {}
  try {
    const d = JSON.parse(localStorage.getItem(LS) || 'null');
    if (!d || !Array.isArray(d.moves)) return false;
    state.mode = d.mode === 'ai' ? 'ai' : 'pvp';
    state.level = [1, 2, 3].indexOf(d.level) >= 0 ? d.level : 2;
    state.humanSide = d.humanSide === X.BLACK ? X.BLACK : X.RED;
    state.flipTurn = !!d.flipTurn; state.resigned = d.resigned || 0;
    state.tilt = d.tilt === 'top' ? 'top' : 'persp';
    state.pos = new X.Position(); state.notes = [];
    for (let i = 0; i < d.moves.length; i++) {
      const m = X.parseIccs(d.moves[i]);
      if (!state.pos.isLegal(m)) break;
      const note = (d.notes && d.notes[i]) || state.pos.notation(m);
      state.pos.make(m); state.notes.push(note);
      state.lastFrom = X.mvFrom(m); state.lastTo = X.mvTo(m);
    }
    state.started = state.pos.hist.length > 0;
    state.shownOver = gameOver().over;
    return true;
  } catch (e) { return false; }
}

// ---------- boot ----------
function bindUi() {
  $('btnUndo').addEventListener('click', undo);
  $('btnHint').addEventListener('click', hint);
  $('btnResign').addEventListener('click', resignOrAgain);
  $('btnSettings').addEventListener('click', () => { $('settings').hidden = false; render({ noSync: true }); });
  $('btnCloseSettings').addEventListener('click', () => { $('settings').hidden = true; });
  $('settings').addEventListener('click', (e) => { if (e.target === $('settings')) $('settings').hidden = true; });
  $('btnNew').addEventListener('click', () => { $('settings').hidden = true; newGame(false); });
  $('tabPvp').addEventListener('click', () => changeMode('pvp'));
  $('tabAi').addEventListener('click', () => changeMode('ai'));
  document.querySelectorAll('#segLevel [data-level]').forEach(b => b.addEventListener('click', () => {
    state.level = +b.getAttribute('data-level'); warmAi(); save(); render({ noSync: true });
  }));
  $('sideRed').addEventListener('click', () => changeSide(X.RED));
  $('sideBlack').addEventListener('click', () => changeSide(X.BLACK));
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
  ai.on(() => { if (state.thinking || state.mode === 'ai') updateChrome(gameOver()); });
}

async function boot() {
  load();
  sfx.setEnabled(settings.sound);
  // piece / board typeface. ?pf=twkai|wk|noto|msz picks one of the comparison fonts (fonts/cmp/)
  const pfm = location.search.match(/[?&]pf=(\w+)/), pf = pfm && PIECE_FONTS[pfm[1]] ? pfm[1] : 'twkai';
  setPieceFont(pf);
  try { const f = new FontFace('XQKai', pfm ? `url(fonts/cmp/${pf}.woff)` : 'url(fonts/piece.woff)'); document.fonts.add(f); await Promise.race([f.load(), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
  if (!webglAvailable()) { fallback2d(); return; }
  bindUi();
  buildThemeRow();
  const tInit = performance.now();
  try {
    board = new Board3D($('boardWrap'), { onPick: selectOrMove, onLayout: placeCards, tilt: state.tilt, theme: themeId, slack: 0, preserve: /[?&]shot=1/.test(location.search) });
  } catch (e) { console.error(e); fallback2d(); return; }
  window.__xqInitMs = Math.round(performance.now() - tInit);
  $('loading').hidden = true;
  applySettings();
  board.setNearSide(nearSide(), false);
  render({ instant: true });
  warmAi();
  maybeAi();
  window.__xq = {
    state, settings, board, ai, sfx, render, newGame: () => newGame(true), selectSq: selectOrMove, gameOver, maybeAi, hint,
    playIccs: (s) => applyMove(X.parseIccs(s)), setTheme, get themeId() { return themeId; },
    playIccsInstant: (s) => applyMove(X.parseIccs(s), { instant: true }),
    loadFen: (fen) => { resetGame(); state.pos = new X.Position(fen); state.rootFen = state.pos.fen(); render({ instant: true }); },
    setMode: (m) => { state.mode = m; render(); }, setLevel: (n) => { state.level = n; warmAi(); render({ noSync: true }); },
    setHumanSide: (s) => { state.humanSide = s; render(); },
    setOpt: (k, v) => { settings[k] = v; applySettings(); render({ noSync: true }); },
    screenOf: (sq) => board.screenOf(sq), busy: () => animating || state.thinking || board.busy()
  };
}

// Player plates: on phones they sit on the table right above / below the 3D board; on desktop they go to the side panel.
function placeCards(lay) {
  const desktop = window.matchMedia('(min-width:820px) and (min-aspect-ratio:1/1)').matches;
  const top = $('plTop'), bot = $('plBot'), wrap = $('boardWrap'), side = $('side');
  if (desktop) {
    if (top.parentNode !== side) { side.insertBefore(top, side.firstChild); side.appendChild(bot); }
    top.style.top = top.style.bottom = bot.style.top = bot.style.bottom = '';
    if (board && board.reserveY) { board.reserveY = 0; board._place(); }
    return;
  }
  if (top.parentNode !== wrap) { wrap.insertBefore(top, $('fx')); wrap.insertBefore(bot, $('fx')); }
  // reserve enough vertical room so plates (including a captured-stones row) never cover the board
  const gap = 6;
  const need = Math.max(top.offsetHeight || 44, bot.offsetHeight || 44) + gap + 2;
  if (board && board.reserveY !== need) {
    board.reserveY = need;
    board._place();
    lay = board.layout;
  }
  lay = lay || (board && board.layout);
  if (!lay) return;
  const th = top.offsetHeight || 44, bh = bot.offsetHeight || 44;
  const t = Math.max(4, lay.top - th - gap);
  const b = Math.min(lay.H - bh - 4, lay.bottom + gap);
  // top plate is anchored by its bottom edge so a captured-stones row appearing later grows it upward, away from the board
  top.style.top = 'auto'; top.style.bottom = Math.round((wrap.clientHeight || lay.H) - t - th) + 'px';
  bot.style.bottom = 'auto'; bot.style.top = Math.round(b) + 'px';
}

function fallback2d() {
  // No WebGL: load the previous 2D board (built-in engine only). It expects a few legacy elements.
  $('loading').hidden = true;
  ['banner', 'btnSound', 'capBot', 'capTop', 'overlay'].forEach(id => { if (!$(id)) { const d = document.createElement(id === 'btnSound' ? 'button' : 'div'); d.id = id; d.hidden = true; document.body.appendChild(d); } });
  const c = document.createElement('canvas'); c.id = 'board'; $('boardWrap').appendChild(c);
  const s = document.createElement('script'); s.src = 'app2d.js'; document.body.appendChild(s);
}

boot();
