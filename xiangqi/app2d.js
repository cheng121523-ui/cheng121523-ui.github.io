'use strict';
(function () {
  var X = window.Xiangqi;
  var LS = 'xiangqi_game_v1';
  var canvas = document.getElementById('board');
  var wrap = document.getElementById('boardWrap');
  var ctx = canvas.getContext('2d');

  var state = {
    pos: new X.Position(),
    mode: 'pvp',       // pvp | ai
    level: 2,
    humanSide: X.RED,
    flipTurn: false,
    sound: false,
    selected: -1,
    lastFrom: -1,
    lastTo: -1,
    notes: [],
    thinking: false,
    resigned: 0,
    started: false
  };

  var confirmCb = null;

  function $(id) { return document.getElementById(id); }

  function gameOver() {
    if (state.resigned) {
      return { over: true, reason: 'resign', winner: X.opp(state.resigned), check: false };
    }
    return state.pos.status();
  }

  function isFlipped() {
    if (state.mode === 'ai') return state.humanSide === X.BLACK;
    if (state.flipTurn) {
      var st = gameOver();
      var side = st.over ? X.opp(st.winner || state.pos.side) : state.pos.side;
      // when over, keep the last mover's orientation? keep current side or winner at bottom
      if (st.over && st.winner) return st.winner === X.BLACK;
      return state.pos.side === X.BLACK;
    }
    return false;
  }

  function toScreen(x, y, pad, gap) {
    if (isFlipped()) { x = 8 - x; y = 9 - y; }
    return { px: pad + x * gap, py: pad + (9 - y) * gap };
  }

  function fromScreen(px, py, pad, gap) {
    var x = Math.round((px - pad) / gap);
    var y = 9 - Math.round((py - pad) / gap);
    if (isFlipped()) { x = 8 - x; y = 9 - y; }
    if (!X.inBoard(x, y)) return -1;
    return X.idx(x, y);
  }

  function fillWood(ctx, w, h) {
    var grd = ctx.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#e4bc84');
    grd.addColorStop(0.45, '#d4a56a');
    grd.addColorStop(1, '#c89658');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, w, h);
    var rnd = function (i) {
      var x = Math.sin(i * 127.1) * 43758.5453;
      return x - Math.floor(x);
    };
    for (var i = 0; i < 28; i++) {
      ctx.strokeStyle = 'rgba(110,60,20,' + (0.035 + rnd(i) * 0.05) + ')';
      ctx.lineWidth = 1 + rnd(i + 3) * 1.6;
      ctx.beginPath();
      var y = (i + 0.4) * (h / 28);
      ctx.moveTo(0, y);
      for (var x = 0; x <= w; x += 12) {
        ctx.lineTo(x, y + Math.sin(x * 0.035 + i) * 2.2);
      }
      ctx.stroke();
    }
  }

  function layout() {
    var rect = wrap.getBoundingClientRect();
    var availW = Math.max(200, rect.width);
    var availH = Math.max(220, rect.height);
    var cell = Math.floor(Math.min(availW / 9, availH / 10) * 100) / 100;
    var cssW = cell * 9;
    var cssH = cell * 10;
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { cell: cell, cssW: cssW, cssH: cssH, pad: cell / 2, gap: cell };
  }

  function drawMark(ctx, x, y, r, edgeL, edgeR, edgeT, edgeB) {
    // traditional + ticks around intersection, skip outer edges
    var t = r * 0.28;
    var g = r * 0.12;
    ctx.beginPath();
    if (!edgeL && !edgeT) { ctx.moveTo(x - g - t, y - g); ctx.lineTo(x - g, y - g); ctx.lineTo(x - g, y - g - t); }
    if (!edgeR && !edgeT) { ctx.moveTo(x + g + t, y - g); ctx.lineTo(x + g, y - g); ctx.lineTo(x + g, y - g - t); }
    if (!edgeL && !edgeB) { ctx.moveTo(x - g - t, y + g); ctx.lineTo(x - g, y + g); ctx.lineTo(x - g, y + g + t); }
    if (!edgeR && !edgeB) { ctx.moveTo(x + g + t, y + g); ctx.lineTo(x + g, y + g); ctx.lineTo(x + g, y + g + t); }
    ctx.stroke();
  }

  function drawBoard(L) {
    var w = L.cssW, h = L.cssH, pad = L.pad, gap = L.gap;
    ctx.clearRect(0, 0, w, h);
    fillWood(ctx, w, h);
    // inner panel slightly darker around the line box
    ctx.strokeStyle = '#5c3310';
    ctx.lineWidth = Math.max(2, gap * 0.06);
    ctx.strokeRect(pad, pad, gap * 8, gap * 9);

    ctx.strokeStyle = '#5a3315';
    ctx.lineWidth = Math.max(1, gap * 0.03);
    var i, a, b;
    // horizontal lines
    for (i = 0; i < 10; i++) {
      a = toScreen(0, i, pad, gap);
      b = toScreen(8, i, pad, gap);
      ctx.beginPath(); ctx.moveTo(a.px, a.py); ctx.lineTo(b.px, b.py); ctx.stroke();
    }
    // vertical lines, broken at the river (between y=4 and y=5) except the two edges
    for (i = 0; i < 9; i++) {
      if (i === 0 || i === 8) {
        a = toScreen(i, 0, pad, gap);
        b = toScreen(i, 9, pad, gap);
        ctx.beginPath(); ctx.moveTo(a.px, a.py); ctx.lineTo(b.px, b.py); ctx.stroke();
      } else {
        a = toScreen(i, 0, pad, gap);
        b = toScreen(i, 4, pad, gap);
        ctx.beginPath(); ctx.moveTo(a.px, a.py); ctx.lineTo(b.px, b.py); ctx.stroke();
        a = toScreen(i, 5, pad, gap);
        b = toScreen(i, 9, pad, gap);
        ctx.beginPath(); ctx.moveTo(a.px, a.py); ctx.lineTo(b.px, b.py); ctx.stroke();
      }
    }
    // palaces
    function pal(x1, y1, x2, y2) {
      a = toScreen(x1, y1, pad, gap); b = toScreen(x2, y2, pad, gap);
      ctx.beginPath(); ctx.moveTo(a.px, a.py); ctx.lineTo(b.px, b.py); ctx.stroke();
    }
    pal(3, 0, 5, 2); pal(5, 0, 3, 2);
    pal(3, 7, 5, 9); pal(5, 7, 3, 9);

    // cannon / soldier marks
    var marks = [
      [1, 2], [7, 2], [1, 7], [7, 7],
      [0, 3], [2, 3], [4, 3], [6, 3], [8, 3],
      [0, 6], [2, 6], [4, 6], [6, 6], [8, 6]
    ];
    ctx.lineWidth = Math.max(1, gap * 0.03);
    for (i = 0; i < marks.length; i++) {
      var m = toScreen(marks[i][0], marks[i][1], pad, gap);
      drawMark(ctx, m.px, m.py, gap, marks[i][0] === 0, marks[i][0] === 8, false, false);
    }

    // 楚河 汉界 — always upright on screen
    ctx.save();
    ctx.fillStyle = 'rgba(90,40,12,0.72)';
    var fontSize = Math.max(14, gap * 0.48);
    ctx.font = 'bold ' + fontSize + 'px "Noto Serif CJK SC","Songti SC","STSong","PingFang SC",serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var midL = toScreen(1, 4, pad, gap);
    var midR = toScreen(1, 5, pad, gap);
    var cy = (midL.py + midR.py) / 2;
    var leftX = (toScreen(1, 4, pad, gap).px + toScreen(2, 4, pad, gap).px) / 2;
    var rightX = (toScreen(6, 4, pad, gap).px + toScreen(7, 4, pad, gap).px) / 2;
    // After flip, files 1-2 and 6-7 swap visually; compute from screen positions of the river rectangle
    var rL = Math.min(toScreen(0, 4, pad, gap).px, toScreen(8, 4, pad, gap).px);
    var rR = Math.max(toScreen(0, 4, pad, gap).px, toScreen(8, 4, pad, gap).px);
    ctx.fillText('楚 河', rL + (rR - rL) * 0.28, cy);
    ctx.fillText('汉 界', rL + (rR - rL) * 0.72, cy);
    ctx.restore();
  }

  function glow(px, py, r, color) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  function drawPiece(px, py, p, r, selected) {
    var red = X.sideOf(p) === X.RED;
    ctx.save();
    ctx.beginPath();
    ctx.arc(px, py + r * 0.08, r, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(60,30,10,0.28)';
    ctx.fill();
    var grd = ctx.createRadialGradient(px - r * 0.25, py - r * 0.3, r * 0.1, px, py, r);
    grd.addColorStop(0, '#fff3d6');
    grd.addColorStop(0.55, '#f0d5a0');
    grd.addColorStop(1, '#d7b070');
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fillStyle = grd;
    ctx.fill();
    ctx.lineWidth = Math.max(1.5, r * 0.09);
    ctx.strokeStyle = red ? '#9a1c14' : '#3a2a18';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px, py, r * 0.78, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(1, r * 0.06);
    ctx.strokeStyle = red ? '#c42922' : '#4a3824';
    ctx.stroke();
    if (selected) {
      ctx.beginPath();
      ctx.arc(px, py, r + 2, 0, Math.PI * 2);
      ctx.strokeStyle = '#f0c040';
      ctx.lineWidth = Math.max(2, r * 0.14);
      ctx.stroke();
    }
    ctx.fillStyle = red ? '#c01414' : '#1a120c';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var ch = X.charOf(p);
    var fs = r * (ch.length > 1 ? 0.95 : 1.18);
    ctx.font = 'bold ' + fs + 'px "Noto Serif CJK SC","Songti SC","STSong","PingFang SC","Noto Sans CJK SC",serif';
    ctx.fillText(ch, px, py + r * 0.04);
    ctx.restore();
  }

  function legalDots() {
    if (state.selected < 0) return [];
    return state.pos.legalFrom(state.selected);
  }

  function draw() {
    var L = layout();
    drawBoard(L);
    var pad = L.pad, gap = L.gap, r = gap * 0.42;
    var st = gameOver();
    var pos = state.pos;

    // last move
    if (state.lastFrom >= 0) {
      var a = toScreen(X.sqX(state.lastFrom), X.sqY(state.lastFrom), pad, gap);
      var b = toScreen(X.sqX(state.lastTo), X.sqY(state.lastTo), pad, gap);
      glow(a.px, a.py, r * 1.08, 'rgba(220,140,30,0.32)');
      glow(b.px, b.py, r * 1.08, 'rgba(220,140,30,0.45)');
    }
    // check
    if (st.check) {
      var k = pos.kingSq(pos.side);
      var s = toScreen(X.sqX(k), X.sqY(k), pad, gap);
      glow(s.px, s.py, r * 1.2, 'rgba(220,30,20,0.38)');
    }
    // pieces
    for (var i = 0; i < 90; i++) {
      var p = pos.board[i];
      if (!p) continue;
      var sc = toScreen(X.sqX(i), X.sqY(i), pad, gap);
      drawPiece(sc.px, sc.py, p, r, i === state.selected);
    }
    // legal moves
    if (!st.over && !state.thinking) {
      var dots = legalDots();
      for (var j = 0; j < dots.length; j++) {
        var to = X.mvTo(dots[j]);
        var d = toScreen(X.sqX(to), X.sqY(to), pad, gap);
        if (pos.board[to]) {
          ctx.beginPath();
          ctx.arc(d.px, d.py, r * 0.95, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(180,20,20,0.85)';
          ctx.lineWidth = Math.max(2, r * 0.12);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(d.px, d.py, Math.max(4, r * 0.22), 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(40,90,30,0.72)';
          ctx.fill();
        }
      }
    }
    updateChrome(st);
  }

  function updateChrome(st) {
    var status = $('status');
    var overlay = $('overlay');
    var banner = $('banner');
    status.className = 'status';
    overlay.hidden = true;
    if (!st || !st.over) banner.innerHTML = '';
    if (state.thinking) {
      status.innerHTML = '<span class="think">电脑思考中…</span>';
    } else if (st.over) {
      status.className = 'status over';
      var w = st.winner === X.RED ? '红方胜' : '黑方胜';
      var why = st.reason === 'mate' ? '将死' : st.reason === 'stale' ? '困毙' : '对方认输';
      status.textContent = w + '（' + why + '）';
      banner.innerHTML = w + '<small>' + why + '</small>';
      overlay.hidden = false;
    } else if (st.check) {
      status.className = 'status check';
      var giver = state.pos.side === X.RED ? '黑方' : '红方';
      var mover = state.pos.side === X.RED ? '红方' : '黑方';
      status.textContent = giver + '将军！' + mover + '走棋';
    } else {
      status.textContent = (state.pos.side === X.RED ? '红方' : '黑方') + '走棋';
    }

    $('tabPvp').classList.toggle('on', state.mode === 'pvp');
    $('tabAi').classList.toggle('on', state.mode === 'ai');
    $('optsAi').hidden = state.mode !== 'ai';
    $('optsPvp').hidden = state.mode === 'ai';
    document.querySelectorAll('#optsAi [data-level]').forEach(function (b) {
      b.classList.toggle('on', +b.getAttribute('data-level') === state.level);
    });
    $('sideRed').classList.toggle('on', state.humanSide === X.RED);
    $('sideBlack').classList.toggle('on', state.humanSide === X.BLACK);
    $('flipTurn').checked = state.flipTurn;
    $('btnSound').textContent = state.sound ? '音效开' : '音效关';
    $('btnUndo').disabled = state.thinking || state.pos.hist.length === 0;
    $('btnResign').disabled = state.thinking || st.over;

    renderCaptured();
    renderMoves();
  }

  function renderCaptured() {
    var redLost = [], blackLost = [];
    state.pos.hist.forEach(function (h) {
      if (!h.cap) return;
      if (X.sideOf(h.cap) === X.RED) redLost.push(h.cap);
      else blackLost.push(h.cap);
    });
    var flipped = isFlipped();
    // top = far side's lost pieces (captured by the player at the bottom)
    var top = flipped ? blackLost : redLost;
    var bot = flipped ? redLost : blackLost;
    function html(arr) {
      return arr.map(function (p) {
        var cls = X.sideOf(p) === X.RED ? 'r' : 'b';
        return '<span class="' + cls + '">' + X.charOf(p) + '</span>';
      }).join('');
    }
    $('capTop').innerHTML = html(top);
    $('capBot').innerHTML = html(bot);
  }

  function renderMoves() {
    var parts = [];
    for (var i = 0; i < state.notes.length; i += 2) {
      var n = ((i / 2) | 0) + 1;
      var line = n + '. ' + state.notes[i];
      if (state.notes[i + 1]) line += '　' + state.notes[i + 1];
      parts.push(line);
    }
    $('moves').textContent = parts.join('  ');
    $('moves').scrollTop = $('moves').scrollHeight;
  }

  function playSound(kind) {
    if (!state.sound) return;
    try {
      var ac = playSound._ac || (playSound._ac = new (window.AudioContext || window.webkitAudioContext)());
      var o = ac.createOscillator();
      var g = ac.createGain();
      o.connect(g); g.connect(ac.destination);
      if (kind === 'check') { o.frequency.value = 520; o.type = 'triangle'; }
      else if (kind === 'capture') { o.frequency.value = 280; o.type = 'square'; }
      else if (kind === 'over') { o.frequency.value = 360; o.type = 'sine'; }
      else { o.frequency.value = 420; o.type = 'sine'; }
      g.gain.value = 0.04;
      o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.12);
      o.stop(ac.currentTime + 0.13);
    } catch (e) {}
  }

  function afterMove(m, note) {
    state.notes.push(note);
    state.lastFrom = X.mvFrom(m);
    state.lastTo = X.mvTo(m);
    state.selected = -1;
    state.started = true;
    var st = gameOver();
    if (st.over) playSound('over');
    else if (st.check) playSound('check');
    else if (state.pos.hist.length && state.pos.hist[state.pos.hist.length - 1].cap) playSound('capture');
    else playSound('move');
    save();
    draw();
    maybeAi();
  }

  function applyMove(m) {
    if (!m || !state.pos.isLegal(m)) return false;
    var note = state.pos.notation(m);
    state.pos.make(m);
    afterMove(m, note);
    return true;
  }

  function humanCanMove() {
    if (state.thinking) return false;
    if (gameOver().over) return false;
    if (state.mode === 'ai' && state.pos.side !== state.humanSide) return false;
    return true;
  }

  function maybeAi() {
    if (state.mode !== 'ai') return;
    if (state.thinking) return;
    var st = gameOver();
    if (st.over) return;
    if (state.pos.side === state.humanSide) return;
    state.thinking = true;
    draw();
    setTimeout(function () {
      var res = X.chooseMove(state.pos, state.level);
      state.thinking = false;
      if (res && res.move && state.pos.isLegal(res.move)) {
        applyMove(res.move);
      } else {
        draw();
      }
    }, 40);
  }

  function selectOrMove(sq) {
    if (!humanCanMove()) return;
    var pos = state.pos;
    if (state.selected >= 0) {
      var list = pos.legalFrom(state.selected);
      for (var i = 0; i < list.length; i++) {
        if (X.mvTo(list[i]) === sq) {
          applyMove(list[i]);
          return;
        }
      }
    }
    var p = pos.board[sq];
    if (p && X.sideOf(p) === pos.side) {
      if (state.selected === sq) state.selected = -1;
      else state.selected = sq;
      draw();
      return;
    }
    if (state.selected >= 0) {
      state.selected = -1;
      draw();
    }
  }

  function onCanvasPointer(ev) {
    ev.preventDefault();
    var rect = canvas.getBoundingClientRect();
    var Lgap = rect.width / 9;
    var pad = Lgap / 2;
    var x = ev.clientX - rect.left;
    var y = ev.clientY - rect.top;
    var sq = fromScreen(x, y, pad, Lgap);
    if (sq >= 0) selectOrMove(sq);
  }

  function dirtyGame() {
    return state.pos.hist.length > 0 && !gameOver().over;
  }

  function ask(text, cb) {
    $('modalText').textContent = text;
    $('modal').classList.remove('hidden');
    confirmCb = cb;
  }
  function closeModal() {
    $('modal').classList.add('hidden');
    confirmCb = null;
  }

  function newGame(force) {
    if (!force && dirtyGame()) {
      ask('当前对局还没结束，确定要开始新局吗？', function () { newGame(true); });
      return;
    }
    state.pos = new X.Position();
    state.selected = -1;
    state.lastFrom = state.lastTo = -1;
    state.notes = [];
    state.thinking = false;
    state.resigned = 0;
    state.started = false;
    save();
    draw();
    maybeAi();
  }

  function undo() {
    if (state.thinking) return;
    var n = 1;
    if (state.mode === 'ai') {
      // undo both the AI reply and the human move when possible
      if (state.pos.hist.length >= 2) n = 2;
    }
    // if game ended by resign, just clear resign if no moves? 
    if (state.resigned && state.pos.hist.length === 0) {
      state.resigned = 0;
      save(); draw(); return;
    }
    state.resigned = 0;
    for (var i = 0; i < n; i++) {
      if (!state.pos.hist.length) break;
      state.pos.unmake();
      state.notes.pop();
    }
    if (state.pos.hist.length) {
      var last = state.pos.hist[state.pos.hist.length - 1];
      state.lastFrom = X.mvFrom(last.m);
      state.lastTo = X.mvTo(last.m);
    } else {
      state.lastFrom = state.lastTo = -1;
    }
    state.selected = -1;
    save();
    draw();
    // if it's still AI's turn (e.g. only one move was red's opening), let AI move
    maybeAi();
  }

  function resign() {
    if (gameOver().over || state.thinking) return;
    ask('确定认输吗？', function () {
      var side = (state.mode === 'ai') ? state.humanSide : state.pos.side;
      state.resigned = side;
      save();
      draw();
    });
  }

  function changeMode(mode) {
    if (mode === state.mode) return;
    var go = function () {
      state.mode = mode;
      newGame(true);
    };
    if (dirtyGame()) ask('切换模式会开始新局，确定吗？', go);
    else go();
  }

  function changeSide(side) {
    if (side === state.humanSide) return;
    var go = function () {
      state.humanSide = side;
      newGame(true);
    };
    if (dirtyGame()) ask('更换执棋颜色会开始新局，确定吗？', go);
    else go();
  }

  function save() {
    try {
      var moves = state.pos.hist.map(function (h) { return X.iccs(h.m); });
      localStorage.setItem(LS, JSON.stringify({
        moves: moves,
        mode: state.mode,
        level: state.level,
        humanSide: state.humanSide,
        flipTurn: state.flipTurn,
        sound: state.sound,
        resigned: state.resigned,
        notes: state.notes
      }));
    } catch (e) {}
  }

  function load() {
    try {
      var raw = localStorage.getItem(LS);
      if (!raw) return false;
      var d = JSON.parse(raw);
      if (!d || !Array.isArray(d.moves)) return false;
      state.mode = d.mode === 'ai' ? 'ai' : 'pvp';
      state.level = [1, 2, 3].indexOf(d.level) >= 0 ? d.level : 2;
      state.humanSide = d.humanSide === X.BLACK ? X.BLACK : X.RED;
      state.flipTurn = !!d.flipTurn;
      state.sound = !!d.sound;
      state.resigned = d.resigned || 0;
      state.pos = new X.Position();
      state.notes = [];
      for (var i = 0; i < d.moves.length; i++) {
        var m = X.parseIccs(d.moves[i]);
        if (!state.pos.isLegal(m)) break;
        var note = (d.notes && d.notes[i]) || state.pos.notation(m);
        state.pos.make(m);
        state.notes.push(note);
        state.lastFrom = X.mvFrom(m);
        state.lastTo = X.mvTo(m);
      }
      state.started = state.pos.hist.length > 0;
      return true;
    } catch (e) { return false; }
  }

  // events
  canvas.addEventListener('pointerdown', onCanvasPointer);
  window.addEventListener('resize', function () { draw(); });
  if (window.visualViewport) {
    visualViewport.addEventListener('resize', function () { draw(); });
  }
  if (window.ResizeObserver) {
    new ResizeObserver(function () { draw(); }).observe(wrap);
  }
  $('btnNew').addEventListener('click', function () { newGame(false); });
  $('btnUndo').addEventListener('click', undo);
  $('btnResign').addEventListener('click', resign);
  $('tabPvp').addEventListener('click', function () { changeMode('pvp'); });
  $('tabAi').addEventListener('click', function () { changeMode('ai'); });
  document.querySelectorAll('#optsAi [data-level]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.level = +b.getAttribute('data-level');
      save(); draw();
    });
  });
  $('sideRed').addEventListener('click', function () { changeSide(X.RED); });
  $('sideBlack').addEventListener('click', function () { changeSide(X.BLACK); });
  $('flipTurn').addEventListener('change', function () {
    state.flipTurn = $('flipTurn').checked;
    save(); draw();
  });
  $('btnSound').addEventListener('click', function () {
    state.sound = !state.sound;
    save(); draw();
  });
  $('modalNo').addEventListener('click', closeModal);
  $('modalYes').addEventListener('click', function () {
    var cb = confirmCb;
    closeModal();
    if (cb) cb();
  });

  window.__xq = {
    state: state,
    draw: draw,
    newGame: newGame,
    applyMove: applyMove,
    playIccs: function (s) { return applyMove(X.parseIccs(s)); },
    selectSq: selectOrMove,
    loadFen: function (fen) {
      state.pos = new X.Position(fen);
      state.notes = [];
      state.selected = -1;
      state.lastFrom = state.lastTo = -1;
      state.resigned = 0;
      state.thinking = false;
      draw();
    },
    gameOver: gameOver,
    maybeAi: maybeAi,
    setMode: function (m) { state.mode = m; draw(); },
    setLevel: function (n) { state.level = n; },
    setHumanSide: function (s) { state.humanSide = s; draw(); }
  };

  load();
  draw();
  maybeAi();
})();
