// 3D方块 — rules engine (pure logic, no DOM). Guideline-style: 7-bag, SRS + wall kicks, hold, ghost,
// lock delay with move-reset limit, T-spin detection, combo / back-to-back scoring.
// Board: 10 columns x 22 rows (rows 0-1 are the hidden spawn buffer, rows 2-21 are visible). y grows downward.
export const W = 10, H = 22, HIDDEN = 2, VIS = 20;
export const TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

const BASE = {
  I: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
  O: [[1,1],[1,1]],
  T: [[0,1,0],[1,1,1],[0,0,0]],
  S: [[0,1,1],[1,1,0],[0,0,0]],
  Z: [[1,1,0],[0,1,1],[0,0,0]],
  J: [[1,0,0],[1,1,1],[0,0,0]],
  L: [[0,0,1],[1,1,1],[0,0,0]],
};
function rotCW(m) { const n = m.length; const r = []; for (let y = 0; y < n; y++) { r.push([]); for (let x = 0; x < n; x++) r[y].push(m[n - 1 - x][y]); } return r; }
// SHAPES[type][rot] = array of [x, y] cells inside the NxN box (y down)
export const SHAPES = {}; export const BOX = {};
for (const t of TYPES) {
  let m = BASE[t]; BOX[t] = m.length; SHAPES[t] = [];
  for (let r = 0; r < 4; r++) {
    const cells = []; for (let y = 0; y < m.length; y++) for (let x = 0; x < m.length; x++) if (m[y][x]) cells.push([x, y]);
    SHAPES[t].push(cells); m = rotCW(m);
  }
}
// SRS kick tables, as published (x right, y UP). Converted to y-down when applied.
const K_JLSTZ = {
  '01': [[0,0],[-1,0],[-1,1],[0,-2],[-1,-2]], '10': [[0,0],[1,0],[1,-1],[0,2],[1,2]],
  '12': [[0,0],[1,0],[1,-1],[0,2],[1,2]],     '21': [[0,0],[-1,0],[-1,1],[0,-2],[-1,-2]],
  '23': [[0,0],[1,0],[1,1],[0,-2],[1,-2]],    '32': [[0,0],[-1,0],[-1,-1],[0,2],[-1,2]],
  '30': [[0,0],[-1,0],[-1,-1],[0,2],[-1,2]],  '03': [[0,0],[1,0],[1,1],[0,-2],[1,-2]],
};
const K_I = {
  '01': [[0,0],[-2,0],[1,0],[-2,-1],[1,2]],  '10': [[0,0],[2,0],[-1,0],[2,1],[-1,-2]],
  '12': [[0,0],[-1,0],[2,0],[-1,2],[2,-1]],  '21': [[0,0],[1,0],[-2,0],[1,-2],[-2,1]],
  '23': [[0,0],[2,0],[-1,0],[2,1],[-1,-2]],  '32': [[0,0],[-2,0],[1,0],[-2,-1],[1,2]],
  '30': [[0,0],[1,0],[-2,0],[1,-2],[-2,1]],  '03': [[0,0],[-1,0],[2,0],[-1,2],[2,-1]],
};
export function kicksFor(t, from, to) {
  if (t === 'O') return [[0, 0]];
  const tbl = t === 'I' ? K_I : K_JLSTZ;
  return tbl['' + from + to].map(([x, y]) => [x, y ? -y : 0]);
}

export function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function gravityMs(level) { // time per row, guideline curve
  const l = Math.min(Math.max(level, 1), 20);
  return Math.max(1000 * Math.pow(0.8 - (l - 1) * 0.007, l - 1), 16.7 / 4);
}
export const LOCK_DELAY = 500, MAX_RESETS = 15, SOFT_FACTOR = 20;
export const SPRINT_LINES = 40, ULTRA_MS = 120000;

export class Game {
  constructor(opts = {}) {
    this.mode = opts.mode || 'marathon';
    this.rng = mulberry32((opts.seed == null ? (Math.random() * 2 ** 31) | 0 : opts.seed) >>> 0);
    this.field = Array.from({ length: H }, () => Array(W).fill(0));
    this.bag = []; this.queue = []; this.hold = null; this.holdUsed = false;
    this.score = 0; this.lines = 0; this.combo = -1; this.b2b = false;
    this.startLevel = this.mode === 'sprint' ? 3 : (opts.level || 1);
    this.level = this.startLevel; this.time = 0;
    this.over = false; this.won = false; this.overReason = '';
    this.softDrop = false; this.gravAcc = 0; this.lockTimer = 0; this.lockResets = 0; this.lowestY = 0;
    this.lastRotate = false; this.lastKick = 0; this.lastSpin = null;
    this.stats = { pieces: 0, tspins: 0, tetrises: 0, maxCombo: 0, perfect: 0 };
    this.events = [];
    this.cur = null;
    while (this.queue.length < 7) this.queue.push(this._next());
    this._spawn(this.queue.shift());
  }
  _next() { if (!this.bag.length) { this.bag = TYPES.slice(); for (let i = 6; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; } } return this.bag.pop(); }
  emit(e) { this.events.push(e); }
  drain() { const e = this.events; this.events = []; return e; }
  cells(p = this.cur, x = p.x, y = p.y, rot = p.rot) { return SHAPES[p.t][rot].map(([cx, cy]) => [x + cx, y + cy]); }
  collides(t, rot, x, y) {
    for (const [cx, cy] of SHAPES[t][rot]) { const fx = x + cx, fy = y + cy; if (fx < 0 || fx >= W || fy >= H) return true; if (fy >= 0 && this.field[fy][fx]) return true; }
    return false;
  }
  _spawn(t) {
    const x = Math.floor((W - BOX[t]) / 2);
    this.cur = { t, rot: 0, x, y: 1 };
    this.gravAcc = 0; this.lockTimer = 0; this.lockResets = 0; this.lastRotate = false; this.lastKick = 0;
    if (this.collides(t, 0, x, 1)) { this.cur.y = 0; this._end('blockout'); return false; }
    if (!this.collides(t, 0, x, 2)) this.cur.y = 2; // spawn then drop one row
    this.lowestY = this.cur.y;
    this.stats.pieces++;
    this.emit({ t: 'spawn', piece: t });
    return true;
  }
  _end(reason) { if (this.over) return; this.over = true; this.overReason = reason; this.won = reason === 'win'; this.emit({ t: 'over', reason, won: this.won }); }
  grounded() { return this.collides(this.cur.t, this.cur.rot, this.cur.x, this.cur.y + 1); }
  _touch() { // successful move/rotate while grounded resets lock delay (limited)
    if (this.grounded()) { if (this.lockResets < MAX_RESETS) { this.lockTimer = 0; this.lockResets++; } }
  }
  move(dx) {
    if (this.over) return false; const c = this.cur;
    if (this.collides(c.t, c.rot, c.x + dx, c.y)) return false;
    c.x += dx; this.lastRotate = false; this._touch(); this.emit({ t: 'move', dx }); return true;
  }
  rotate(dir) { // dir +1 cw, -1 ccw
    if (this.over) return false; const c = this.cur; if (c.t === 'O') return false;
    const to = (c.rot + dir + 4) % 4; const ks = kicksFor(c.t, c.rot, to);
    for (let i = 0; i < ks.length; i++) {
      const nx = c.x + ks[i][0], ny = c.y + ks[i][1];
      if (!this.collides(c.t, to, nx, ny)) {
        c.rot = to; c.x = nx; c.y = ny; this.lastRotate = true; this.lastKick = i;
        if (c.y > this.lowestY) { this.lowestY = c.y; this.lockResets = 0; }
        this._touch(); this.emit({ t: 'rotate', dir, kick: i }); return true;
      }
    }
    return false;
  }
  softStep() { // one row down by player; returns true if moved
    if (this.over) return false; const c = this.cur;
    if (this.collides(c.t, c.rot, c.x, c.y + 1)) return false;
    c.y++; this.lastRotate = false; this.score += 1; this._fell(); this.emit({ t: 'soft' }); return true;
  }
  _fell() { if (this.cur.y > this.lowestY) { this.lowestY = this.cur.y; this.lockResets = 0; this.lockTimer = 0; } }
  ghostY() { const c = this.cur; let y = c.y; while (!this.collides(c.t, c.rot, c.x, y + 1)) y++; return y; }
  hardDrop() {
    if (this.over) return 0; const c = this.cur; const y0 = c.y; const gy = this.ghostY(); const d = gy - y0;
    if (d > 0) this.lastRotate = false;
    c.y = gy; this.score += d * 2; this.emit({ t: 'hard', dist: d, x: c.x, y0, y1: gy, piece: c.t, rot: c.rot });
    this._lock(); return d;
  }
  doHold() {
    if (this.over || this.holdUsed) return false;
    const t = this.cur.t; const nxt = this.hold; this.hold = t; this.holdUsed = true;
    this.emit({ t: 'hold', piece: t, from: nxt });
    if (nxt) { const ok = this._spawn(nxt); this.stats.pieces--; if (!ok) return true; }
    else { this._spawn(this.queue.shift()); this.stats.pieces--; this.queue.push(this._next()); }
    this.holdUsed = true; return true;
  }
  _spinType() {
    const c = this.cur; if (c.t !== 'T' || !this.lastRotate) return null;
    const occ = (x, y) => x < 0 || x >= W || y >= H || (y >= 0 && this.field[y][x] !== 0);
    const A = occ(c.x, c.y), B = occ(c.x + 2, c.y), C = occ(c.x, c.y + 2), D = occ(c.x + 2, c.y + 2);
    if (A + B + C + D < 3) return null;
    const front = [[A, B], [B, D], [C, D], [A, C]][c.rot];
    if (front[0] && front[1]) return 'full';
    return this.lastKick === 4 ? 'full' : 'mini';
  }
  _lock() {
    const c = this.cur; const spin = this._spinType();
    const cells = this.cells(); let allHidden = true;
    for (const [x, y] of cells) { if (y >= 0) this.field[y][x] = c.t; if (y >= HIDDEN) allHidden = false; }
    this.emit({ t: 'lock', cells: cells.map(([x, y]) => ({ x, y, p: c.t })), piece: c.t, spin });
    // clear lines
    const rows = []; for (let y = 0; y < H; y++) if (this.field[y].every(v => v)) rows.push(y);
    const n = rows.length; let pts = 0; let lvlBefore = this.level;
    if (n) {
      const removed = rows.map(y => this.field[y].slice());
      this.field = this.field.filter((_, y) => !rows.includes(y)); while (this.field.length < H) this.field.unshift(Array(W).fill(0));
      const pc = this.field.every(r => r.every(v => !v));
      const tbl = spin === 'full' ? [0, 800, 1200, 1600] : spin === 'mini' ? [0, 200, 400, 400] : [0, 100, 300, 500, 800];
      let base = tbl[Math.min(n, tbl.length - 1)]; const difficult = n === 4 || !!spin;
      const b2bHit = difficult && this.b2b; if (b2bHit) base = Math.floor(base * 1.5);
      this.b2b = difficult ? true : false;
      this.combo++; if (this.combo > this.stats.maxCombo) this.stats.maxCombo = this.combo;
      pts = base * this.level; if (this.combo > 0) pts += 50 * this.combo * this.level;
      if (pc) { pts += [0, 800, 1200, 1800, 2000][Math.min(n, 4)] * this.level; this.stats.perfect++; }
      this.score += pts; this.lines += n; if (spin) this.stats.tspins++; if (n === 4) this.stats.tetrises++;
      if (this.mode !== 'sprint') { const nl = this.startLevel + Math.floor(this.lines / 10); if (nl > this.level) this.level = nl; }
      this.emit({ t: 'clear', rows, n, spin, combo: this.combo, b2b: b2bHit, pc, points: pts, removed });
      if (this.level > lvlBefore) this.emit({ t: 'levelup', level: this.level });
    } else {
      if (spin) { const p = (spin === 'full' ? 400 : 100) * this.level; pts = p; this.score += p; this.stats.tspins++; this.emit({ t: 'spin0', spin, points: p }); }
      this.combo = -1;
    }
    this.holdUsed = false;
    if (this.mode === 'sprint' && this.lines >= SPRINT_LINES) { this._end('win'); return; }
    if (allHidden && !n) { this._end('lockout'); return; }
    this._spawn(this.queue.shift()); this.queue.push(this._next());
  }
  update(dt) { // dt in ms
    if (this.over) return; this.time += dt;
    if (this.mode === 'ultra' && this.time >= ULTRA_MS) { this.time = ULTRA_MS; this._end('win'); return; }
    const c = this.cur; const g = gravityMs(this.level) / (this.softDrop ? SOFT_FACTOR : 1);
    if (this.grounded()) {
      this.gravAcc = 0; this.lockTimer += dt;
      if (this.lockTimer >= LOCK_DELAY || (this.softDrop && this.lockTimer >= 120 && false)) this._lock();
    } else {
      this.gravAcc += dt; let guard = 0;
      while (this.gravAcc >= g && guard++ < 30) {
        if (this.collides(c.t, c.rot, c.x, c.y + 1)) { this.gravAcc = 0; break; }
        c.y++; this.gravAcc -= g; this.lastRotate = false; if (this.softDrop) this.score += 1; this._fell();
      }
      if (this.grounded()) { this.gravAcc = 0; }
    }
  }
  // fraction (0..1) of the way to the next row, used for smooth rendering
  fall() { if (this.over || this.grounded()) return 0; const g = gravityMs(this.level) / (this.softDrop ? SOFT_FACTOR : 1); return Math.min(this.gravAcc / g, 0.999); }
}
