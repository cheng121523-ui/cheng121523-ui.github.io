'use strict';
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Xiangqi = factory();
})(typeof self !== 'undefined' ? self : this, function () {

var RED = 1, BLACK = 2, EMPTY = 0;
var K = 1, A = 2, B = 3, N = 4, R = 5, C = 6, P = 7;
var TYPE_NAMES = ['', 'K', 'A', 'B', 'N', 'R', 'C', 'P'];
var RED_CHARS = ['', '帅', '仕', '相', '马', '车', '炮', '兵'];
var BLACK_CHARS = ['', '将', '士', '象', '马', '车', '炮', '卒'];
var FEN_LETTER = ['', 'k', 'a', 'b', 'n', 'r', 'c', 'p'];
var MATE = 20000;
var START_FEN = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w';

function piece(side, typ) { return (side << 3) | typ; }
function sideOf(p) { return p >> 3; }
function typeOf(p) { return p & 7; }
function charOf(p) {
  if (!p) return '';
  return sideOf(p) === RED ? RED_CHARS[typeOf(p)] : BLACK_CHARS[typeOf(p)];
}
function idx(x, y) { return y * 9 + x; }
function sqX(s) { return s % 9; }
function sqY(s) { return (s / 9) | 0; }
function inBoard(x, y) { return x >= 0 && x < 9 && y >= 0 && y < 10; }
function inPalace(x, y, side) {
  if (x < 3 || x > 5) return false;
  return side === RED ? (y >= 0 && y <= 2) : (y >= 7 && y <= 9);
}
function opp(side) { return side === RED ? BLACK : RED; }
function packMove(from, to) { return from | (to << 7); }
function mvFrom(m) { return m & 127; }
function mvTo(m) { return (m >> 7) & 127; }

function fenType(ch) {
  var c = ch.toLowerCase();
  if (c === 'k') return K;
  if (c === 'a') return A;
  if (c === 'b' || c === 'e') return B;
  if (c === 'n' || c === 'h') return N;
  if (c === 'r') return R;
  if (c === 'c') return C;
  if (c === 'p') return P;
  return 0;
}

var HDELTAS = [
  [1, 2, 0, 1], [-1, 2, 0, 1], [1, -2, 0, -1], [-1, -2, 0, -1],
  [2, 1, 1, 0], [2, -1, 1, 0], [-2, 1, -1, 0], [-2, -1, -1, 0]
];
var EDELTAS = [
  [2, 2, 1, 1], [2, -2, 1, -1], [-2, 2, -1, 1], [-2, -2, -1, -1]
];
var ADELTAS = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
var KDELTAS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
var DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

var ZPIECE = new Uint32Array(32 * 90);
var ZSIDE = 0;
(function initZobrist() {
  var rnd = mulberry32(0xC0FFEE);
  for (var i = 0; i < 32 * 90; i++) ZPIECE[i] = (rnd() * 0x100000000) >>> 0;
  ZSIDE = (rnd() * 0x100000000) >>> 0;
})();
function Z(p, sq) { return ZPIECE[p * 90 + sq]; }

function countBetween(board, fx, fy, tx, ty) {
  var sx = Math.sign(tx - fx), sy = Math.sign(ty - fy);
  var x = fx + sx, y = fy + sy, n = 0;
  while (x !== tx || y !== ty) {
    if (board[idx(x, y)]) n++;
    x += sx; y += sy;
  }
  return n;
}

function attacksFrom(board, from, to) {
  if (from === to) return false;
  var p = board[from];
  if (!p) return false;
  var typ = typeOf(p), s = sideOf(p);
  var fx = sqX(from), fy = sqY(from);
  var tx = sqX(to), ty = sqY(to);
  var dx = tx - fx, dy = ty - fy;
  var i, hx, hy, eye;
  switch (typ) {
    case K:
      if (Math.abs(dx) + Math.abs(dy) === 1) return true;
      if (dx === 0 && typeOf(board[to]) === K && countBetween(board, fx, fy, tx, ty) === 0) return true;
      return false;
    case A:
      return Math.abs(dx) === 1 && Math.abs(dy) === 1 && inPalace(tx, ty, s);
    case B:
      if (Math.abs(dx) !== 2 || Math.abs(dy) !== 2) return false;
      if (s === RED && ty > 4) return false;
      if (s === BLACK && ty < 5) return false;
      eye = idx(fx + dx / 2, fy + dy / 2);
      return board[eye] === 0;
    case N:
      for (i = 0; i < 8; i++) {
        if (HDELTAS[i][0] === dx && HDELTAS[i][1] === dy) {
          hx = fx + HDELTAS[i][2]; hy = fy + HDELTAS[i][3];
          return inBoard(hx, hy) && board[idx(hx, hy)] === 0;
        }
      }
      return false;
    case R:
      if (dx !== 0 && dy !== 0) return false;
      return countBetween(board, fx, fy, tx, ty) === 0;
    case C:
      if (dx !== 0 && dy !== 0) return false;
      return countBetween(board, fx, fy, tx, ty) === 1;
    case P:
      if (s === RED) {
        if (dx === 0 && dy === 1) return true;
        if (fy >= 5 && Math.abs(dx) === 1 && dy === 0) return true;
      } else {
        if (dx === 0 && dy === -1) return true;
        if (fy <= 4 && Math.abs(dx) === 1 && dy === 0) return true;
      }
      return false;
  }
  return false;
}

function isAttacked(board, sq, bySide, rk, bk) {
  var i, p;
  for (i = 0; i < 90; i++) {
    p = board[i];
    if (p && sideOf(p) === bySide && attacksFrom(board, i, sq)) return true;
  }
  return false;
}

// Pieces of `side` that hang: attacked and undefended, or attacked by a cheaper piece (pins ignored).
function threatened(board, side) {
  var VAL = [0, 100, 2, 2, 4, 9, 4.5, 1], out = [], sq, i, p, q, minAtt, defended, v;
  for (sq = 0; sq < 90; sq++) {
    p = board[sq];
    if (!p || sideOf(p) !== side || typeOf(p) === K) continue;
    minAtt = 999; defended = false;
    for (i = 0; i < 90; i++) {
      q = board[i];
      if (!q || i === sq) continue;
      if (sideOf(q) !== side) { if (attacksFrom(board, i, sq)) minAtt = Math.min(minAtt, VAL[typeOf(q)]); }
      else if (!defended && attacksFrom(board, i, sq)) defended = true;
    }
    if (minAtt === 999) continue;
    v = VAL[typeOf(p)];
    if (typeOf(p) === P && ((side === RED && sqY(sq) >= 5) || (side === BLACK && sqY(sq) <= 4))) v = 2;
    if ((!defended && minAtt < 100) || minAtt < v) out.push(sq);
  }
  return out;
}

function computeHash(board, side) {
  var h = 0, i, p;
  for (i = 0; i < 90; i++) {
    p = board[i];
    if (p) h ^= Z(p, i);
  }
  if (side === BLACK) h ^= ZSIDE;
  return h >>> 0;
}

function Position(fen) {
  this.board = new Uint8Array(90);
  this.side = RED;
  this.rk = -1;
  this.bk = -1;
  this.hash = 0;
  this.ply = 0;
  this.hist = [];
  this._moves = null;
  if (fen) this.loadFen(fen);
  else this.loadFen(START_FEN);
}

Position.prototype.clone = function () {
  var p = new Position(this.fen());
  p.ply = this.ply;
  return p;
};

Position.prototype.clear = function () {
  this.board.fill(0);
  this.rk = this.bk = -1;
  this.hist.length = 0;
  this.ply = 0;
  this._moves = null;
};

Position.prototype.place = function (sq, p) {
  this.board[sq] = p;
  if (p && typeOf(p) === K) {
    if (sideOf(p) === RED) this.rk = sq;
    else this.bk = sq;
  }
};

Position.prototype.loadFen = function (fen) {
  this.clear();
  var parts = String(fen).trim().split(/\s+/);
  var rows = parts[0].split('/');
  if (rows.length !== 10) throw new Error('无效 FEN：行数不是 10');
  for (var r = 0; r < 10; r++) {
    var y = 9 - r;
    var x = 0;
    var row = rows[r];
    for (var i = 0; i < row.length; i++) {
      var ch = row[i];
      if (ch >= '1' && ch <= '9') {
        x += ch.charCodeAt(0) - 48;
      } else {
        var typ = fenType(ch);
        if (!typ || x >= 9) throw new Error('无效 FEN');
        var s = (ch === ch.toUpperCase()) ? RED : BLACK;
        this.place(idx(x, y), piece(s, typ));
        x++;
      }
    }
    if (x !== 9) throw new Error('无效 FEN：第 ' + (r + 1) + ' 行列数不对');
  }
  if (this.rk < 0 || this.bk < 0) throw new Error('无效 FEN：缺少将帅');
  var stm = parts[1] || 'w';
  this.side = (stm === 'b' || stm === 'B') ? BLACK : RED;
  this.hash = computeHash(this.board, this.side);
  this._moves = null;
  return this;
};

Position.prototype.fen = function () {
  var rows = [];
  for (var r = 0; r < 10; r++) {
    var y = 9 - r, empty = 0, s = '';
    for (var x = 0; x < 9; x++) {
      var p = this.board[idx(x, y)];
      if (!p) { empty++; continue; }
      if (empty) { s += empty; empty = 0; }
      var ch = FEN_LETTER[typeOf(p)];
      s += (sideOf(p) === RED) ? ch.toUpperCase() : ch;
    }
    if (empty) s += empty;
    rows.push(s);
  }
  return rows.join('/') + ' ' + (this.side === RED ? 'w' : 'b');
};

Position.prototype.inCheck = function (side) {
  if (side == null) side = this.side;
  var k = side === RED ? this.rk : this.bk;
  return isAttacked(this.board, k, opp(side), this.rk, this.bk);
};

Position.prototype.kingSq = function (side) {
  return side === RED ? this.rk : this.bk;
};

function addMove(moves, board, from, to, side) {
  if (to < 0 || to > 89) return;
  var q = board[to];
  if (q && sideOf(q) === side) return;
  moves.push(packMove(from, to));
}

Position.prototype.genPseudo = function (side) {
  if (side == null) side = this.side;
  var board = this.board;
  var moves = [];
  var i, p, typ, s, fx, fy, from, k, nx, ny, to, hx, hy, eye, d, jumped, q;
  for (from = 0; from < 90; from++) {
    p = board[from];
    if (!p || sideOf(p) !== side) continue;
    typ = typeOf(p);
    fx = sqX(from); fy = sqY(from);
    switch (typ) {
      case K:
        for (k = 0; k < 4; k++) {
          nx = fx + KDELTAS[k][0]; ny = fy + KDELTAS[k][1];
          if (inPalace(nx, ny, side)) addMove(moves, board, from, idx(nx, ny), side);
        }
        break;
      case A:
        for (k = 0; k < 4; k++) {
          nx = fx + ADELTAS[k][0]; ny = fy + ADELTAS[k][1];
          if (inPalace(nx, ny, side)) addMove(moves, board, from, idx(nx, ny), side);
        }
        break;
      case B:
        for (k = 0; k < 4; k++) {
          nx = fx + EDELTAS[k][0]; ny = fy + EDELTAS[k][1];
          if (!inBoard(nx, ny)) continue;
          if (side === RED && ny > 4) continue;
          if (side === BLACK && ny < 5) continue;
          eye = idx(fx + EDELTAS[k][2], fy + EDELTAS[k][3]);
          if (board[eye]) continue;
          addMove(moves, board, from, idx(nx, ny), side);
        }
        break;
      case N:
        for (k = 0; k < 8; k++) {
          hx = fx + HDELTAS[k][2]; hy = fy + HDELTAS[k][3];
          if (!inBoard(hx, hy) || board[idx(hx, hy)]) continue;
          nx = fx + HDELTAS[k][0]; ny = fy + HDELTAS[k][1];
          if (!inBoard(nx, ny)) continue;
          addMove(moves, board, from, idx(nx, ny), side);
        }
        break;
      case R:
        for (d = 0; d < 4; d++) {
          nx = fx + DIRS[d][0]; ny = fy + DIRS[d][1];
          while (inBoard(nx, ny)) {
            to = idx(nx, ny);
            q = board[to];
            if (!q) addMove(moves, board, from, to, side);
            else { addMove(moves, board, from, to, side); break; }
            nx += DIRS[d][0]; ny += DIRS[d][1];
          }
        }
        break;
      case C:
        for (d = 0; d < 4; d++) {
          nx = fx + DIRS[d][0]; ny = fy + DIRS[d][1];
          jumped = false;
          while (inBoard(nx, ny)) {
            to = idx(nx, ny);
            q = board[to];
            if (!jumped) {
              if (!q) addMove(moves, board, from, to, side);
              else jumped = true;
            } else {
              if (q) { addMove(moves, board, from, to, side); break; }
            }
            nx += DIRS[d][0]; ny += DIRS[d][1];
          }
        }
        break;
      case P:
        ny = fy + (side === RED ? 1 : -1);
        if (inBoard(fx, ny)) addMove(moves, board, from, idx(fx, ny), side);
        if ((side === RED && fy >= 5) || (side === BLACK && fy <= 4)) {
          if (inBoard(fx - 1, fy)) addMove(moves, board, from, idx(fx - 1, fy), side);
          if (inBoard(fx + 1, fy)) addMove(moves, board, from, idx(fx + 1, fy), side);
        }
        break;
    }
  }
  return moves;
};

Position.prototype.make = function (m) {
  var from = mvFrom(m), to = mvTo(m);
  var board = this.board;
  var p = board[from];
  var cap = board[to];
  this.hist.push({ m: m, cap: cap, hash: this.hash, rk: this.rk, bk: this.bk });
  this.hash ^= Z(p, from);
  if (cap) this.hash ^= Z(cap, to);
  board[from] = 0;
  board[to] = p;
  this.hash ^= Z(p, to);
  if (typeOf(p) === K) {
    if (sideOf(p) === RED) this.rk = to;
    else this.bk = to;
  }
  this.hash ^= ZSIDE;
  this.hash >>>= 0;
  this.side = opp(this.side);
  this.ply++;
  this._moves = null;
};

Position.prototype.unmake = function () {
  var h = this.hist.pop();
  var from = mvFrom(h.m), to = mvTo(h.m);
  var board = this.board;
  var p = board[to];
  board[to] = h.cap;
  board[from] = p;
  this.hash = h.hash;
  this.rk = h.rk;
  this.bk = h.bk;
  this.side = opp(this.side);
  this.ply--;
  this._moves = null;
};

Position.prototype.legalMoves = function (side) {
  if (side == null) side = this.side;
  if (side === this.side && this._moves) return this._moves.slice();
  var raw = this.genPseudo(side);
  var legal = [];
  var me = side;
  for (var i = 0; i < raw.length; i++) {
    this.make(raw[i]);
    var k = me === RED ? this.rk : this.bk;
    var bad = isAttacked(this.board, k, opp(me));
    this.unmake();
    if (!bad) legal.push(raw[i]);
  }
  if (side === this.side) this._moves = legal.slice();
  return legal;
};

Position.prototype.isLegal = function (m) {
  var list = this.legalMoves();
  for (var i = 0; i < list.length; i++) if (list[i] === m) return true;
  return false;
};

Position.prototype.legalFrom = function (sq) {
  return this.legalMoves().filter(function (m) { return mvFrom(m) === sq; });
};

Position.prototype.status = function () {
  var moves = this.legalMoves();
  var check = this.inCheck(this.side);
  if (moves.length === 0) {
    return {
      over: true,
      check: check,
      winner: opp(this.side),
      reason: check ? 'mate' : 'stale',
      moves: moves
    };
  }
  return { over: false, check: check, winner: 0, reason: '', moves: moves };
};

var CN_FILE = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

function fileNum(x, side) {
  return side === RED ? (9 - x) : (x + 1);
}

function isOblique(typ) {
  return typ === N || typ === B || typ === A;
}

Position.prototype.notation = function (m) {
  var from = mvFrom(m), to = mvTo(m);
  var p = this.board[from];
  if (!p) return iccs(m);
  var s = sideOf(p), typ = typeOf(p);
  var fx = sqX(from), fy = sqY(from);
  var tx = sqX(to), ty = sqY(to);
  var name = charOf(p);
  var same = [];
  for (var i = 0; i < 90; i++) {
    var q = this.board[i];
    if (q && q === p && i !== from) same.push(i);
  }
  var prefix = name;
  var sameFile = same.filter(function (sq) { return sqX(sq) === fx; });
  if (sameFile.length) {
    var ahead, k, sy;
    if (s === RED) {
      ahead = sameFile.some(function (sq) { return sqY(sq) > fy; });
    } else {
      ahead = sameFile.some(function (sq) { return sqY(sq) < fy; });
    }
    prefix = (ahead ? '后' : '前') + name;
  } else {
    prefix = name + CN_FILE[fileNum(fx, s)];
  }
  var verb, dest;
  if (fy === ty) {
    verb = '平';
    dest = CN_FILE[fileNum(tx, s)];
  } else {
    var forward = (s === RED && ty > fy) || (s === BLACK && ty < fy);
    verb = forward ? '进' : '退';
    if (isOblique(typ)) dest = CN_FILE[fileNum(tx, s)];
    else dest = CN_FILE[Math.abs(ty - fy)];
  }
  return prefix + verb + dest;
};

function iccs(m) {
  var f = mvFrom(m), t = mvTo(m);
  return String.fromCharCode(97 + sqX(f)) + sqY(f) + String.fromCharCode(97 + sqX(t)) + sqY(t);
}

function parseIccs(s) {
  var m = /^([a-i])([0-9])([a-i])([0-9])$/i.exec(String(s).trim());
  if (!m) return 0;
  var from = idx(m[1].toLowerCase().charCodeAt(0) - 97, +m[2]);
  var to = idx(m[3].toLowerCase().charCodeAt(0) - 97, +m[4]);
  return packMove(from, to);
}

Position.prototype.iccs = function (m) { return iccs(m); };

Position.prototype.toArray = function () {
  var out = [];
  for (var i = 0; i < 90; i++) {
    var p = this.board[i];
    out.push(p ? { side: sideOf(p), typ: typeOf(p), ch: charOf(p) } : null);
  }
  return out;
};

/* ---------- evaluation & AI ---------- */

var VAL = [0, 0, 200, 200, 450, 900, 500, 100]; // index by type, K handled separately

var PST_P = [
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  10, 0, 15, 0, 20, 0, 15, 0, 10,
  20, 0, 25, 0, 35, 0, 25, 0, 20,
  30, 40, 45, 50, 55, 50, 45, 40, 30,
  45, 55, 60, 70, 75, 70, 60, 55, 45,
  50, 60, 70, 80, 90, 80, 70, 60, 50,
  50, 60, 70, 80, 90, 80, 70, 60, 50,
  40, 50, 55, 60, 60, 60, 55, 50, 40
];
var PST_N = [
  -40, -20, -10, -5, 0, -5, -10, -20, -40,
  -20, 0, 10, 15, 20, 15, 10, 0, -20,
  -10, 10, 20, 25, 30, 25, 20, 10, -10,
  -10, 15, 25, 35, 40, 35, 25, 15, -10,
  -5, 15, 25, 35, 40, 35, 25, 15, -5,
  -10, 10, 20, 30, 35, 30, 20, 10, -10,
  -20, 5, 10, 20, 25, 20, 10, 5, -20,
  -30, -10, 0, 5, 10, 5, 0, -10, -30,
  -40, -20, -10, 0, 0, 0, -10, -20, -40,
  -50, -30, -20, -10, -10, -10, -20, -30, -50
];
var PST_C = [
  0, 5, 10, 15, 20, 15, 10, 5, 0,
  5, 10, 15, 20, 25, 20, 15, 10, 5,
  8, 12, 18, 25, 30, 25, 18, 12, 8,
  10, 15, 20, 25, 30, 25, 20, 15, 10,
  10, 15, 20, 25, 28, 25, 20, 15, 10,
  8, 12, 18, 22, 25, 22, 18, 12, 8,
  5, 10, 15, 20, 22, 20, 15, 10, 5,
  0, 8, 10, 15, 18, 15, 10, 8, 0,
  0, 5, 8, 10, 12, 10, 8, 5, 0,
  0, 0, 5, 8, 10, 8, 5, 0, 0
];
var PST_R = [
  10, 15, 15, 20, 25, 20, 15, 15, 10,
  15, 20, 20, 25, 30, 25, 20, 20, 15,
  10, 15, 15, 20, 25, 20, 15, 15, 10,
  8, 12, 12, 18, 22, 18, 12, 12, 8,
  5, 10, 10, 15, 18, 15, 10, 10, 5,
  5, 8, 8, 12, 15, 12, 8, 8, 5,
  4, 8, 8, 10, 12, 10, 8, 8, 4,
  0, 5, 5, 8, 10, 8, 5, 5, 0,
  -5, 0, 0, 5, 8, 5, 0, 0, -5,
  -5, 0, 0, 5, 8, 5, 0, 0, -5
];
var PST_K = [
  0, 0, 0, 2, 5, 2, 0, 0, 0,
  0, 0, 0, -5, -5, -5, 0, 0, 0,
  0, 0, 0, -10, -15, -10, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0
];

function pstVal(typ, sq, side) {
  var x = sqX(sq), y = sqY(sq);
  if (side === BLACK) y = 9 - y;
  var i = y * 9 + x;
  if (typ === P) return PST_P[i];
  if (typ === N) return PST_N[i];
  if (typ === C) return PST_C[i];
  if (typ === R) return PST_R[i];
  if (typ === K) return PST_K[i];
  return 0;
}

function evaluate(pos) {
  var board = pos.board;
  var s = 0, i, p, typ, side, advR = 0, advB = 0, eleR = 0, eleB = 0;
  for (i = 0; i < 90; i++) {
    p = board[i];
    if (!p) continue;
    typ = typeOf(p);
    side = sideOf(p);
    var v = (typ === K ? 0 : VAL[typ]) + pstVal(typ, i, side);
    if (typ === A) { if (side === RED) advR++; else advB++; }
    if (typ === B) { if (side === RED) eleR++; else eleB++; }
    s += side === RED ? v : -v;
  }
  s += (advR + eleR) * 12 - (advB + eleB) * 12;
  // slight bonus if not in check
  if (pos.inCheck(RED)) s -= 40;
  if (pos.inCheck(BLACK)) s += 40;
  return pos.side === RED ? s : -s;
}

var TT = new Map();
var ttGen = 0;
var nodes = 0;
var timedOut = false;
var killers = [0, 0];

function ttClear() { TT.clear(); ttGen++; }

function mvvlva(pos, m) {
  var cap = pos.board[mvTo(m)];
  if (!cap) return 0;
  var atk = pos.board[mvFrom(m)];
  return typeOf(cap) * 100 - typeOf(atk);
}

function orderMoves(pos, moves, ttMove) {
  var scored = moves.map(function (m) {
    var sc = 0;
    if (m === ttMove) sc = 100000;
    else if (m === killers[0]) sc = 90000;
    else if (m === killers[1]) sc = 80000;
    else sc = mvvlva(pos, m);
    return { m: m, sc: sc };
  });
  scored.sort(function (a, b) { return b.sc - a.sc; });
  return scored;
}

function qsearch(pos, alpha, beta, qdepth, deadline) {
  nodes++;
  if (Date.now() >= deadline) { timedOut = true; return evaluate(pos); }
  var check = pos.inCheck(pos.side);
  if (check || qdepth <= 0) {
    var all = pos.legalMoves();
    if (all.length === 0) {
      return check ? (-MATE + pos.ply) : (-MATE + 80 + pos.ply);
    }
    if (!check) {
      var stand0 = evaluate(pos);
      if (stand0 >= beta) return stand0;
      if (stand0 > alpha) alpha = stand0;
      if (qdepth <= 0) return stand0;
      var caps0 = all.filter(function (m) { return pos.board[mvTo(m)]; });
      if (!caps0.length) return stand0;
      var or0 = orderMoves(pos, caps0, 0);
      for (var i0 = 0; i0 < or0.length; i0++) {
        pos.make(or0[i0].m);
        var s0 = -qsearch(pos, -beta, -alpha, qdepth - 1, deadline);
        pos.unmake();
        if (timedOut) return s0;
        if (s0 >= beta) return s0;
        if (s0 > alpha) alpha = s0;
      }
      return alpha;
    }
    var orc = orderMoves(pos, all, 0);
    var bestC = -MATE;
    for (var ic = 0; ic < orc.length; ic++) {
      pos.make(orc[ic].m);
      var sc = -qsearch(pos, -beta, -alpha, qdepth - 1, deadline);
      pos.unmake();
      if (timedOut) return sc;
      if (sc > bestC) bestC = sc;
      if (sc >= beta) return sc;
      if (sc > alpha) alpha = sc;
    }
    return bestC;
  }
  var stand = evaluate(pos);
  if (stand >= beta) return stand;
  if (stand > alpha) alpha = stand;
  var caps = pos.legalMoves().filter(function (m) { return pos.board[mvTo(m)]; });
  if (!caps.length) return stand;
  var or1 = orderMoves(pos, caps, 0);
  for (var i = 0; i < or1.length; i++) {
    pos.make(or1[i].m);
    var s = -qsearch(pos, -beta, -alpha, qdepth - 1, deadline);
    pos.unmake();
    if (timedOut) return s;
    if (s >= beta) return s;
    if (s > alpha) alpha = s;
  }
  return alpha;
}

function search(pos, depth, alpha, beta, deadline) {
  nodes++;
  if (timedOut || Date.now() >= deadline) { timedOut = true; return evaluate(pos); }

  var key = pos.hash;
  var hit = TT.get(key);
  if (hit && hit.d >= depth) {
    if (hit.f === 0) return hit.s;
    if (hit.f === 1 && hit.s <= alpha) return hit.s;
    if (hit.f === 2 && hit.s >= beta) return hit.s;
  }

  var moves = pos.legalMoves();
  if (moves.length === 0) {
    return pos.inCheck(pos.side) ? (-MATE + pos.ply) : (-MATE + 80 + pos.ply);
  }
  if (depth <= 0) return qsearch(pos, alpha, beta, 4, deadline);

  // simple repetition: if this position occurred before in hist, slight penalty / draw-ish
  var reps = 0;
  for (var h = 0; h < pos.hist.length; h++) {
    if (pos.hist[h].hash === pos.hash) reps++;
  }
  if (reps >= 2) return 0;

  var ordered = orderMoves(pos, moves, hit ? hit.m : 0);
  var best = -MATE * 2, bestM = ordered[0].m, flag = 1; // alpha
  for (var i = 0; i < ordered.length; i++) {
    var m = ordered[i].m;
    pos.make(m);
    var ext = (pos.inCheck(pos.side) ? 1 : 0);
    var sc = -search(pos, depth - 1 + (depth > 2 ? ext : 0), -beta, -alpha, deadline);
    pos.unmake();
    if (timedOut) return best > -MATE ? best : evaluate(pos);
    if (sc > best) { best = sc; bestM = m; }
    if (sc >= beta) {
      killers[1] = killers[0];
      killers[0] = m;
      TT.set(key, { d: depth, s: sc, f: 2, m: m });
      return sc;
    }
    if (sc > alpha) { alpha = sc; flag = 0; }
  }
  TT.set(key, { d: depth, s: best, f: flag, m: bestM });
  return best;
}

var LEVELS = {
  1: { name: '简单', depth: 1, time: 200, jitter: 90, q: false },
  2: { name: '中等', depth: 2, time: 500, jitter: 18, q: true },
  3: { name: '困难', depth: 4, time: 1600, jitter: 0, q: true },
  // v3: the browser uses Pikafish for 中等/困难; these are for the built-in JS engine
  easy: { name: '简单', depth: 3, time: 1200, jitter: 25, q: true, full: true },
  // 竞技版 v2 五档：新手 = 只看一步，常在“差不多”的走法里随机挑（也会漏掉对手的将军威胁）
  novice: { name: '新手', depth: 1, time: 150, jitter: 140, q: false, full: true },
  fallback: { name: '离线', depth: 6, time: 2500, jitter: 0, q: true }
};

function searchRoot(pos, maxDepth, deadline, fullWindow) {
  var moves = pos.legalMoves();
  if (!moves.length) return { move: 0, score: pos.inCheck() ? -MATE : -MATE + 80, moves: [] };
  var bestMove = moves[0], bestScore = -MATE * 2;
  var scored = [], lastScored = [];
  killers = [0, 0];
  for (var d = 1; d <= maxDepth; d++) {
    var iterBest = bestMove, iterScore = -MATE * 2;
    var list = orderMoves(pos, moves, bestMove);
    var alpha = -MATE * 2, beta = MATE * 2;
    scored = [];
    for (var i = 0; i < list.length; i++) {
      var m = list[i].m;
      pos.make(m);
      // fullWindow: exact score for every root move (needed when picking randomly among near-best moves)
      var sc = -search(pos, d - 1, -beta, fullWindow ? MATE * 2 : -alpha, deadline);
      pos.unmake();
      if (timedOut && d > 1) break;
      scored.push({ m: m, s: sc });
      if (sc > iterScore) { iterScore = sc; iterBest = m; }
      if (sc > alpha) alpha = sc;
    }
    if (timedOut && d > 1) { if (fullWindow) scored = lastScored; break; }
    lastScored = scored;
    bestMove = iterBest;
    bestScore = iterScore;
    if (Math.abs(bestScore) > MATE - 500) break;
  }
  scored.sort(function (a, b) { return b.s - a.s; });
  return { move: bestMove, score: bestScore, moves: scored };
}

function chooseMove(pos, level) {
  level = level || 2;
  var cfg = LEVELS[level] || LEVELS[2];
  ttClear();
  nodes = 0;
  timedOut = false;
  var start = Date.now();
  var deadline = start + cfg.time;
  var maxD = cfg.depth;
  var res = searchRoot(pos, maxD, deadline, !!cfg.full);
  var elapsed = Date.now() - start;
  if (cfg.jitter && res.moves && res.moves.length) {
    var top = res.moves[0].s;
    var cand = res.moves.filter(function (x) { return top - x.s <= cfg.jitter; });
    if (cand.length) res.move = cand[(Math.random() * cand.length) | 0].m;
  }
  res.nodes = nodes;
  res.ms = elapsed;
  res.level = level;
  return res;
}

function perft(pos, depth) {
  if (depth === 0) return 1;
  var ms = pos.legalMoves();
  if (depth === 1) return ms.length;
  var n = 0;
  for (var i = 0; i < ms.length; i++) {
    pos.make(ms[i]);
    n += perft(pos, depth - 1);
    pos.unmake();
  }
  return n;
}

function perftDivide(pos, depth) {
  var ms = pos.legalMoves();
  var rows = [];
  var total = 0;
  for (var i = 0; i < ms.length; i++) {
    var m = ms[i];
    pos.make(m);
    var n = depth === 1 ? 1 : perft(pos, depth - 1);
    pos.unmake();
    rows.push({ move: iccs(m), n: n, text: pos.notation(m) });
    total += n;
  }
  return { total: total, rows: rows };
}


// After a capture, can the opponent legally recapture on that square?
// legalMoves on the post-move position already honours pins, 炮 screens, 马 legs,
// 将 recapture and the flying general.
function isRootedCapture(pos, m) {
  if (!pos.board[mvTo(m)]) return false;
  var to = mvTo(m);
  pos.make(m);
  var list = pos.legalMoves(), hit = false, i;
  for (i = 0; i < list.length; i++) if (mvTo(list[i]) === to) { hit = true; break; }
  pos.unmake();
  return hit;
}
function classifyTargets(pos, from) {
  var dots = [], capsFree = [], capsRooted = [], moves, i, m, to;
  if (from == null || from < 0) return { dots: dots, capsFree: capsFree, capsRooted: capsRooted };
  moves = pos.legalFrom(from);
  for (i = 0; i < moves.length; i++) {
    m = moves[i]; to = mvTo(m);
    if (!pos.board[to]) dots.push(to);
    else if (isRootedCapture(pos, m)) capsRooted.push(to);
    else capsFree.push(to);
  }
  return { dots: dots, capsFree: capsFree, capsRooted: capsRooted };
}

return {
  RED: RED, BLACK: BLACK, EMPTY: EMPTY,
  K: K, A: A, B: B, N: N, R: R, C: C, P: P,
  MATE: MATE, START_FEN: START_FEN,
  piece: piece, sideOf: sideOf, typeOf: typeOf, charOf: charOf,
  idx: idx, sqX: sqX, sqY: sqY, inBoard: inBoard, inPalace: inPalace,
  opp: opp, packMove: packMove, mvFrom: mvFrom, mvTo: mvTo,
  iccs: iccs, parseIccs: parseIccs,
  Position: Position, threatened: threatened,
  evaluate: evaluate,
  chooseMove: chooseMove,
  perft: perft,
  perftDivide: perftDivide,
  LEVELS: LEVELS,
  attacksFrom: attacksFrom,
  isRootedCapture: isRootedCapture,
  classifyTargets: classifyTargets
};
});
