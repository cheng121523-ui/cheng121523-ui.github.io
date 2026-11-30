// 中国象棋 v3 — 3D board (Three.js) + Pikafish AI. Rules/status/notation: engine.js (window.Xiangqi).
import { Board3D, webglAvailable } from './board3d.js';
import { AI, LEVEL_CFG } from './ai.js';

const X = window.Xiangqi;
const LS = 'xiangqi_game_v1';
const $ = (id) => document.getElementById(id);

const state = {
  pos: new X.Position(), rootFen: X.START_FEN,
  mode: 'pvp', level: 2, humanSide: X.RED, flipTurn: false, sound: false,
  selected: -1, lastFrom: -1, lastTo: -1, notes: [],
  thinking: false, resigned: 0, started: false, tilt: 'persp', token: 0
};
let confirmCb = null;
const ai = new AI('./');
let board = null;
let animating = false;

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
  if (state.selected < 0) return [];
  return state.pos.legalFrom(state.selected).map(X.mvTo);
}

function render(opts = {}) {
  const st = gameOver();
  if (board) {
    if (!opts.noSync) board.sync(state.pos.board);
    board.setNearSide(nearSide(), !opts.instant);
    const tg = (!st.over && !state.thinking) ? legalTargets() : [];
    board.setMarkers({
      dots: tg.filter(s => !state.pos.board[s]),
      caps: tg.filter(s => state.pos.board[s]),
      lastFrom: state.lastFrom, lastTo: state.lastTo,
      check: (st.check || (st.over && st.reason === 'mate')) ? state.pos.kingSq(state.pos.side) : -1
    });
    board.setLift(state.selected);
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

function updateChrome(st) {
  const status = $('status'), overlay = $('overlay'), banner = $('banner');
  status.className = 'status';
  overlay.hidden = true;
  if (!st.over) banner.innerHTML = '';
  if (state.thinking) {
    status.innerHTML = '<span class="think">' + aiStatusText() + '</span>';
  } else if (st.over) {
    status.className = 'status over';
    const w = st.winner === X.RED ? '红方胜' : '黑方胜';
    const why = st.reason === 'mate' ? '将死' : st.reason === 'stale' ? '困毙' : '对方认输';
    status.textContent = w + '（' + why + '）';
    banner.innerHTML = w + '<small>' + why + '</small>';
    overlay.hidden = false;
  } else if (st.check) {
    status.className = 'status check';
    const giver = state.pos.side === X.RED ? '黑方' : '红方';
    const mover = state.pos.side === X.RED ? '红方' : '黑方';
    status.textContent = giver + '将军！' + mover + '走棋';
  } else {
    status.textContent = (state.pos.side === X.RED ? '红方' : '黑方') + '走棋';
  }
  $('tabPvp').classList.toggle('on', state.mode === 'pvp');
  $('tabAi').classList.toggle('on', state.mode === 'ai');
  $('optsAi').hidden = state.mode !== 'ai';
  $('optsPvp').hidden = state.mode === 'ai';
  document.querySelectorAll('#optsAi [data-level]').forEach(b => b.classList.toggle('on', +b.getAttribute('data-level') === state.level));
  $('sideRed').classList.toggle('on', state.humanSide === X.RED);
  $('sideBlack').classList.toggle('on', state.humanSide === X.BLACK);
  $('flipTurn').checked = state.flipTurn;
  $('btnSound').textContent = state.sound ? '音效开' : '音效关';
  $('btnView').textContent = state.tilt === 'top' ? '切换立体' : '切换俯视';
  $('btnUndo').disabled = state.thinking || state.pos.hist.length === 0;
  $('btnResign').disabled = state.thinking || st.over;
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
  $('engineNote').textContent = note;
  renderCaptured();
  renderMoves();
}

function renderCaptured() {
  const redLost = [], blackLost = [];
  state.pos.hist.forEach(h => { if (!h.cap) return; (X.sideOf(h.cap) === X.RED ? redLost : blackLost).push(h.cap); });
  const near = nearSide();
  const top = near === X.BLACK ? blackLost : redLost;
  const bot = near === X.BLACK ? redLost : blackLost;
  const html = arr => arr.map(p => '<span class="' + (X.sideOf(p) === X.RED ? 'r' : 'b') + '">' + X.charOf(p) + '</span>').join('');
  $('capTop').innerHTML = html(top);
  $('capBot').innerHTML = html(bot);
}

function renderMoves() {
  const parts = [];
  for (let i = 0; i < state.notes.length; i += 2) {
    let line = ((i / 2) | 0) + 1 + '. ' + state.notes[i];
    if (state.notes[i + 1]) line += '　' + state.notes[i + 1];
    parts.push(line);
  }
  const el = $('moves');
  el.textContent = parts.join('  ');
  el.scrollTop = el.scrollHeight;
}

function playSound(kind) {
  if (!state.sound) return;
  try {
    const ac = playSound._ac || (playSound._ac = new (window.AudioContext || window.webkitAudioContext)());
    // wooden "tok": short filtered noise burst
    const len = 0.09, buf = ac.createBuffer(1, Math.floor(ac.sampleRate * len), ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
    const src = ac.createBufferSource(); src.buffer = buf;
    const f = ac.createBiquadFilter(); f.type = 'bandpass';
    f.frequency.value = kind === 'capture' ? 900 : kind === 'check' ? 1400 : 1100; f.Q.value = 3;
    const g = ac.createGain(); g.gain.value = kind === 'capture' ? 0.9 : 0.6;
    src.connect(f); f.connect(g); g.connect(ac.destination); src.start();
    if (kind === 'check' || kind === 'over') {
      const o = ac.createOscillator(), og = ac.createGain();
      o.frequency.value = kind === 'check' ? 660 : 440; og.gain.value = 0.05;
      o.connect(og); og.connect(ac.destination); o.start();
      og.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.35); o.stop(ac.currentTime + 0.36);
    }
  } catch (e) {}
}

async function applyMove(m, opts = {}) {
  if (!m || !state.pos.isLegal(m)) return false;
  const note = state.pos.notation(m);
  const from = X.mvFrom(m), to = X.mvTo(m);
  const cap = state.pos.board[to];
  state.selected = -1;
  state.pos.make(m);
  state.notes.push(note);
  state.lastFrom = from; state.lastTo = to; state.started = true;
  save();
  if (board && !opts.instant) {
    animating = true;
    board.setLift(-1);
    board.setMarkers({ dots: [], caps: [], lastFrom: -1, lastTo: -1, check: -1 });
    updateChrome(gameOver());
    const p = board.animateMove(from, to);
    setTimeout(() => { if (cap) playSound('capture'); }, 260);
    await p;
    animating = false;
  }
  const st = gameOver();
  if (st.over) playSound('over'); else if (st.check) playSound('check'); else if (!cap) playSound('move');
  render({ noSync: false });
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
  render();
  const moves = state.pos.hist.map(h => X.iccs(h.m));
  const legal = new Set(state.pos.legalMoves().map(X.iccs));
  const minDelay = new Promise(r => setTimeout(r, 350));
  let res = null;
  try { res = await ai.think(state.rootFen, moves, state.level, legal); } catch (e) { res = null; }
  await minDelay;
  if (token !== state.token) return;   // game changed meanwhile
  state.thinking = false;
  window.__xqLastAi = Object.assign({}, ai.lastInfo || {}, { move: res && res.move });
  const m = res && res.move ? X.parseIccs(res.move) : 0;
  if (m && state.pos.isLegal(m)) applyMove(m); else render();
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
    playSound('select');
    render({ noSync: true });
    return;
  }
  if (state.selected >= 0) { state.selected = -1; render({ noSync: true }); }
}

function dirtyGame() { return state.pos.hist.length > 0 && !gameOver().over; }
function ask(text, cb) { $('modalText').textContent = text; $('modal').classList.remove('hidden'); confirmCb = cb; }
function closeModal() { $('modal').classList.add('hidden'); confirmCb = null; }

function resetGame() {
  state.token++;
  state.pos = new X.Position(); state.rootFen = X.START_FEN;
  state.selected = -1; state.lastFrom = state.lastTo = -1; state.notes = [];
  state.thinking = false; state.resigned = 0; state.started = false;
}
function newGame(force) {
  if (!force && dirtyGame()) { ask('当前对局还没结束，确定要开始新局吗？', () => newGame(true)); return; }
  resetGame(); save(); render(); maybeAi();
}

function undo() {
  if (state.thinking || animating) return;
  let n = 1;
  if (state.mode === 'ai' && state.pos.hist.length >= 2) n = 2;
  if (state.mode === 'ai' && state.pos.side === state.humanSide && state.pos.hist.length === 1) n = 1;
  if (state.resigned && state.pos.hist.length === 0) { state.resigned = 0; save(); render(); return; }
  state.resigned = 0;
  for (let i = 0; i < n; i++) { if (!state.pos.hist.length) break; state.pos.unmake(); state.notes.pop(); }
  if (state.pos.hist.length) { const last = state.pos.hist[state.pos.hist.length - 1]; state.lastFrom = X.mvFrom(last.m); state.lastTo = X.mvTo(last.m); }
  else state.lastFrom = state.lastTo = -1;
  state.selected = -1;
  save(); render(); maybeAi();
}

function resign() {
  if (gameOver().over || state.thinking) return;
  ask('确定认输吗？', () => { state.resigned = state.mode === 'ai' ? state.humanSide : state.pos.side; save(); render(); });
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

function save() {
  try {
    localStorage.setItem(LS, JSON.stringify({
      moves: state.pos.hist.map(h => X.iccs(h.m)), mode: state.mode, level: state.level, humanSide: state.humanSide,
      flipTurn: state.flipTurn, sound: state.sound, resigned: state.resigned, notes: state.notes, tilt: state.tilt
    }));
  } catch (e) {}
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(LS) || 'null');
    if (!d || !Array.isArray(d.moves)) return false;
    state.mode = d.mode === 'ai' ? 'ai' : 'pvp';
    state.level = [1, 2, 3].indexOf(d.level) >= 0 ? d.level : 2;
    state.humanSide = d.humanSide === X.BLACK ? X.BLACK : X.RED;
    state.flipTurn = !!d.flipTurn; state.sound = !!d.sound; state.resigned = d.resigned || 0;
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
    return true;
  } catch (e) { return false; }
}

// ---------- boot ----------
function bindUi() {
  $('btnNew').addEventListener('click', () => newGame(false));
  $('btnUndo').addEventListener('click', undo);
  $('btnResign').addEventListener('click', resign);
  $('tabPvp').addEventListener('click', () => changeMode('pvp'));
  $('tabAi').addEventListener('click', () => changeMode('ai'));
  document.querySelectorAll('#optsAi [data-level]').forEach(b => b.addEventListener('click', () => {
    state.level = +b.getAttribute('data-level'); warmAi(); save(); render({ noSync: true });
  }));
  $('sideRed').addEventListener('click', () => changeSide(X.RED));
  $('sideBlack').addEventListener('click', () => changeSide(X.BLACK));
  $('flipTurn').addEventListener('change', () => { state.flipTurn = $('flipTurn').checked; save(); render({ noSync: true }); });
  $('btnSound').addEventListener('click', () => { state.sound = !state.sound; save(); render({ noSync: true }); });
  $('btnView').addEventListener('click', () => { state.tilt = state.tilt === 'top' ? 'persp' : 'top'; if (board) board.setTilt(state.tilt); save(); render({ noSync: true }); });
  $('modalNo').addEventListener('click', closeModal);
  $('modalYes').addEventListener('click', () => { const cb = confirmCb; closeModal(); if (cb) cb(); });
  ai.on(() => { if (state.thinking || state.mode === 'ai') updateChrome(gameOver()); });
}

async function boot() {
  load();
  try { const f = new FontFace('XQKai', 'url(fonts/xq.woff)'); document.fonts.add(f); await Promise.race([f.load(), new Promise(r => setTimeout(r, 2500))]); } catch (e) {}
  if (!webglAvailable()) { fallback2d(); return; }
  bindUi();
  const tInit = performance.now();
  try {
    board = new Board3D($('boardWrap'), { onFit: fitWrap, onPick: selectOrMove, tilt: state.tilt, preserve: /[?&]shot=1/.test(location.search) });
  } catch (e) { console.error(e); fallback2d(); return; }
  window.__xqInitMs = Math.round(performance.now() - tInit);
  $('loading').hidden = true;
  board.setNearSide(nearSide(), false);
  render({ instant: true });
  warmAi();
  maybeAi();
  window.__xq = {
    state, board, ai, render, newGame: () => newGame(true), selectSq: selectOrMove, gameOver, maybeAi,
    playIccs: (s) => applyMove(X.parseIccs(s)),
    playIccsInstant: (s) => applyMove(X.parseIccs(s), { instant: true }),
    loadFen: (fen) => { resetGame(); state.pos = new X.Position(fen); state.rootFen = state.pos.fen(); render({ instant: true }); },
    setMode: (m) => { state.mode = m; render(); }, setLevel: (n) => { state.level = n; warmAi(); render({ noSync: true }); },
    setHumanSide: (s) => { state.humanSide = s; render(); },
    screenOf: (sq) => board.screenOf(sq), busy: () => animating || state.thinking || board.busy()
  };
}

// Portrait phones: shrink the board area to what the 3D view needs, so the board isn't lost in empty table.
function fitWrap(px) {
  // phones: give the 3D board exactly the height it needs for the current width (no empty table)
  const wrap = $('boardWrap');
  const desktop = window.matchMedia('(min-width:820px) and (min-aspect-ratio:1/1)').matches;
  let want = '';
  if (!desktop && px) want = '0 0 ' + Math.round(Math.max(220, Math.min(px, window.innerHeight * 0.66))) + 'px';
  if (wrap.style.flex === want) return;
  const cur = parseFloat((wrap.style.flex || '').split(' ')[2]) || 0;
  const nxt = parseFloat(want.split(' ')[2]) || 0;
  if (!want || !cur || Math.abs(cur - nxt) > 6) { wrap.style.flex = want; wrap.style.maxHeight = ''; }
}

function fallback2d() {
  // No WebGL: load the previous 2D board (built-in engine only).
  $('loading').hidden = true;
  const c = document.createElement('canvas'); c.id = 'board'; $('boardWrap').appendChild(c);
  const s = document.createElement('script'); s.src = 'app2d.js'; document.body.appendChild(s);
}

boot();
