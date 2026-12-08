'use strict';
/* procedural map generation */
var DIRS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
function dirOf(dx, dy) { dx = Math.sign(dx); dy = Math.sign(dy); for (var i = 0; i < 8; i++) if (DIRS[i][0] === dx && DIRS[i][1] === dy) return i; return 4; }
function vnoise(seed) {
  var R = rngS(seed), g = []; for (var i = 0; i < 64 * 64; i++) g.push(R());
  function v(x, y) { return g[((y & 63) * 64 + (x & 63))]; }
  return function (x, y) { var xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi; xf = xf * xf * (3 - 2 * xf); yf = yf * yf * (3 - 2 * yf); var a = v(xi, yi), b = v(xi + 1, yi), c = v(xi, yi + 1), d = v(xi + 1, yi + 1); return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf; };
}
function Map2(id) {
  var def = MAPS[id]; this.id = id; this.def = def; this.w = def.w; this.h = def.h; this.th = def.th;
  var n = this.w * this.h; this.t = new Uint8Array(n); this.occ = new Int32Array(n); this.objAt = {}; this.deco = []; this.houses = []; this.portals = []; this.lights = []; this.npcSpots = [];
  this.items = []; this.mons = []; this.fire = []; this.fv = new Uint8Array(n);
  var R = rngS(def.seed || (id === 'town1' ? 77 : 78));
  this['gen_' + def.gen](R);
  this.finish(R);
}
Map2.prototype.idx = function (x, y) { return y * this.w + x; };
Map2.prototype.inb = function (x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; };
Map2.prototype.walk = function (x, y) { return this.inb(x, y) && this.t[y * this.w + x] === 0; };
Map2.prototype.free = function (x, y) { return this.walk(x, y) && !this.occ[y * this.w + x]; };
Map2.prototype.addObj = function (x, y, type, block, v) { if (!this.inb(x, y)) return; var o = { x: x, y: y, type: type, v: v === undefined ? (x * 7 + y * 13) % 6 : v }; this.objAt[y * this.w + x] = o; if (block) this.t[y * this.w + x] = 2; return o; };
Map2.prototype.clearAround = function (x, y, r) { for (var j = -r; j <= r; j++) for (var i = -r; i <= r; i++) { var X = x + i, Y = y + j; if (!this.inb(X, Y) || X < 1 || Y < 1 || X >= this.w - 1 || Y >= this.h - 1) continue; var k = Y * this.w + X; this.t[k] = 0; delete this.objAt[k]; } };
Map2.prototype.bfs = function (sx, sy) { var d = new Int32Array(this.w * this.h).fill(-1), q = [sy * this.w + sx]; d[q[0]] = 0; for (var h = 0; h < q.length; h++) { var k = q[h], x = k % this.w, y = k / this.w | 0; for (var i = 0; i < 8; i += 2) { var X = x + DIRS[i][0], Y = y + DIRS[i][1]; if (!this.walk(X, Y)) continue; var kk = Y * this.w + X; if (d[kk] < 0) { d[kk] = d[k] + 1; q.push(kk); } } } return d; };
Map2.prototype.gen_field = function (R) {
  var w = this.w, h = this.h, N = vnoise(this.def.seed || 5), N2 = vnoise((this.def.seed || 5) + 9);
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var edge = Math.min(x, y, w - 1 - x, h - 1 - y), n = N(x / 6, y / 6);
    if (edge < 2 || (edge < 4 && R() < .6)) { this.addObj(x, y, 'tree', 1); continue; }
    if (n > .68 || (n > .6 && R() < .5)) this.addObj(x, y, 'tree', 1);
    else if (R() < .02) this.addObj(x, y, 'rock', 1);
    else if (R() < .015) this.addObj(x, y, 'tree', 1);
    else if (N2(x / 4, y / 4) > .55 && R() < .35) this.deco.push({ x: x, y: y, type: 'grass' });
    else if (R() < .006 && this.th !== 'grass') this.deco.push({ x: x, y: y, type: 'bones' });
  }
  this.start = { x: w >> 1, y: h - 6 }; this.clearAround(this.start.x, this.start.y, 3);
};
Map2.prototype.gen_cave = function (R) {
  var w = this.w, h = this.h, t = this.t, a = new Uint8Array(w * h), it, x, y;
  var bestT = null, bestN = 0, bestSet = null, k;
  for (var tries = 0; tries < 8; tries++) {
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) a[y * w + x] = (x < 2 || y < 2 || x >= w - 2 || y >= h - 2 || R() < .41) ? 1 : 0;
    for (it = 0; it < 5; it++) { var b = new Uint8Array(w * h); for (y = 0; y < h; y++) for (x = 0; x < w; x++) { var c = 0; for (var j = -1; j <= 1; j++) for (var i = -1; i <= 1; i++) { var X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h || a[Y * w + X]) c++; } b[y * w + x] = (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) ? 1 : (c >= 5 || (it < 2 && c <= 1)) ? 1 : 0; } a = b; }
    var seen = new Uint8Array(w * h), big = null;
    for (k = 0; k < w * h; k++) if (!a[k] && !seen[k]) { var q = [k]; seen[k] = 1; for (var hd = 0; hd < q.length; hd++) { var kk = q[hd], xx = kk % w, yy = kk / w | 0; for (var d = 0; d < 8; d += 2) { var X2 = xx + DIRS[d][0], Y2 = yy + DIRS[d][1], k2 = Y2 * w + X2; if (X2 >= 0 && Y2 >= 0 && X2 < w && Y2 < h && !a[k2] && !seen[k2]) { seen[k2] = 1; q.push(k2); } } } if (!big || q.length > big.length) big = q; }
    if (big && big.length > bestN) { bestN = big.length; bestT = a; bestSet = big; }
    if (bestN > w * h * .38) break;
  }
  t.fill(1); bestSet.forEach(function (k3) { t[k3] = 0; });
  for (k = 0; k < w * h; k++) if (t[k] === 1) { /* wall tile */ }
  // start: walkable tile nearest bottom centre
  var bd = 1e9; for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (!t[y * w + x]) { var dd = Math.abs(x - w / 2) + Math.abs(y - (h - 6)) * 1.3; if (dd < bd) { bd = dd; this.start = { x: x, y: y }; } }
  for (k = 0; k < w * h; k++) {
    if (t[k]) continue; x = k % w; y = k / w | 0; var nearWall = t[k - w] === 1;
    var r = R();
    if (r < .012) this.deco.push({ x: x, y: y, type: 'bones' });
    else if (r < .02 && nearWall) { this.addObj(x, y, 'crystal', 1); }
    else if (r < .026 && nearWall) { this.addObj(x, y, 'brazier', 1); }
    else if (r < .03 && this.th === 'blood') this.deco.push({ x: x, y: y, type: 'lavapool' });
  }
};
Map2.prototype.gen_temple = function (R) {
  var w = this.w, h = this.h, t = this.t, rooms = [], k, x, y, i;
  t.fill(1);
  for (i = 0; i < 200 && rooms.length < 13; i++) {
    var rw = 7 + (R() * 7 | 0), rh = 6 + (R() * 6 | 0), rx = 2 + (R() * (w - rw - 4) | 0), ry = 2 + (R() * (h - rh - 4) | 0), ok = true;
    for (var j = 0; j < rooms.length; j++) { var o = rooms[j]; if (rx < o.x + o.w + 2 && rx + rw + 2 > o.x && ry < o.y + o.h + 2 && ry + rh + 2 > o.y) { ok = false; break; } }
    if (ok) rooms.push({ x: rx, y: ry, w: rw, h: rh, cx: rx + (rw >> 1), cy: ry + (rh >> 1) });
  }
  var self = this;
  function carve(x0, y0, x1, y1) { for (var yy = Math.min(y0, y1); yy <= Math.max(y0, y1); yy++) for (var xx = Math.min(x0, x1); xx <= Math.max(x0, x1); xx++) if (xx > 0 && yy > 0 && xx < w - 1 && yy < h - 1) t[yy * w + xx] = 0; }
  rooms.forEach(function (r) { carve(r.x, r.y, r.x + r.w - 1, r.y + r.h - 1); });
  var con = [rooms[0]];
  for (i = 1; i < rooms.length; i++) {
    var r = rooms[i], best = null, bd = 1e9; con.forEach(function (c) { var d = Math.abs(c.cx - r.cx) + Math.abs(c.cy - r.cy); if (d < bd) { bd = d; best = c; } });
    if (R() < .5) { carve(best.cx, best.cy - 1, r.cx, best.cy + 1); carve(r.cx - 1, best.cy, r.cx + 1, r.cy); } else { carve(best.cx - 1, best.cy, best.cx + 1, r.cy); carve(best.cx, r.cy - 1, r.cx, r.cy + 1); }
    con.push(r);
  }
  // extra loop
  if (rooms.length > 4) { var a = rooms[1], b = rooms[rooms.length - 1]; carve(a.cx - 1, a.cy, a.cx + 1, b.cy); carve(a.cx, b.cy - 1, b.cx, b.cy + 1); }
  var sr = rooms[0]; rooms.forEach(function (r) { if (r.cy > sr.cy) sr = r; });
  this.start = { x: sr.cx, y: sr.cy }; this.rooms = rooms;
  rooms.forEach(function (r) {
    if (r.w >= 10 && r.h >= 8) for (var py = r.y + 2; py < r.y + r.h - 2; py += 4) for (var px = r.x + 2; px < r.x + r.w - 2; px += 4) { if (Math.abs(px - r.cx) > 1 && Math.abs(py - r.cy) > 1) self.addObj(px, py, 'pillar', 1); }
    if (t[(r.y - 1) * w + r.x] === 1) self.addObj(r.x, r.y, 'brazier', 1); if (t[(r.y - 1) * w + r.x + r.w - 1] === 1) self.addObj(r.x + r.w - 1, r.y, 'brazier', 1);
    if (R() < .5) { var sx = r.cx, sy = r.y; if (t[(sy - 1) * w + sx] === 1 && !self.objAt[sy * w + sx]) self.addObj(sx, sy, 'statue', 1); }
    if (self.th === 'lava' && R() < .7) self.deco.push({ x: r.x + 1 + (R() * (r.w - 2) | 0), y: r.y + 1 + (R() * (r.h - 2) | 0), type: 'lavapool' });
    for (var q = 0; q < 3; q++) if (R() < .5) self.deco.push({ x: r.x + (R() * r.w | 0), y: r.y + (R() * r.h | 0), type: 'bones' });
  });
};
Map2.prototype.gen_town = function (R) {
  var w = this.w, h = this.h, t = this.t, x, y, self = this, sand = this.th === 'sand';
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
    if (x < 3 || y < 3 || x > w - 4 || y > h - 4) { this.addObj(x, y, sand ? 'rock' : 'tree', 1); continue; }
    if (x === 4 || y === 4 || x === w - 5 || y === h - 5) t[y * w + x] = 1;
  }
  var gx = w >> 1; for (x = gx - 2; x <= gx + 1; x++) { t[(h - 5) * w + x] = 0; for (y = h - 4; y < h - 1; y++) { t[y * w + x] = 0; delete this.objAt[y * w + x]; } }
  // houses: 4 wide x 3 deep, NPC in front of the door
  var spots = [[8, 8], [16, 8], [30, 8], [38, 8], [8, 20], [38, 20], [8, 31]];
  spots.forEach(function (s, i) { var hw = 5, hh = 3; for (var yy = s[1]; yy < s[1] + hh; yy++) for (var xx = s[0]; xx < s[0] + hw; xx++) t[yy * w + xx] = 2; self.houses.push({ x: s[0], y: s[1], w: hw, h: hh, v: i }); self.npcSpots.push({ x: s[0] + 2, y: s[1] + hh }); });
  this.addObj(25, 22, 'well', 1); this.addObj(24, 22, 'well', 1, -1); this.objAt[22 * w + 24].hidden = 1;
  [[18, 26], [32, 26], [20, 34], [30, 34]].forEach(function (p, i) { self.addObj(p[0], p[1], 'stall', 1, i); });
  [[22, 18], [28, 18], [22, 28], [28, 28], [14, 16], [36, 16], [gx - 3, h - 7], [gx + 2, h - 7]].forEach(function (p) { self.addObj(p[0], p[1], 'lamp', 1); });
  for (var i = 0; i < 18; i++) { x = 6 + (R() * (w - 12) | 0); y = 14 + (R() * (h - 20) | 0); if (!t[y * w + x] && Math.abs(x - 25) > 4 && !(y > 18 && y < 32 && x > 12 && x < 38)) this.addObj(x, y, sand ? 'tree' : 'tree', 1); }
  for (i = 0; i < 60; i++) { x = 5 + (R() * (w - 10) | 0); y = 5 + (R() * (h - 10) | 0); if (!t[y * w + x]) this.deco.push({ x: x, y: y, type: 'grass' }); }
  this.start = { x: 25, y: 26 };
  this.portals.push({ x: gx - 1, y: h - 2, to: this.id === 'town1' ? 'z1_1' : 'z6_1', label: this.id === 'town1' ? MAPS.z1_1.n : MAPS.z6_1.n });
  this.portals.push({ x: gx, y: h - 2, to: this.id === 'town1' ? 'z1_1' : 'z6_1', label: '', hidden: 1 });
};
Map2.prototype.finish = function (R) {
  var w = this.w, h = this.h, def = this.def, self = this;
  var d = this.bfs(this.start.x, this.start.y), k, x, y;
  // unreachable floor -> blocked
  for (k = 0; k < w * h; k++) if (this.t[k] === 0 && d[k] < 0) this.t[k] = def.gen === 'field' ? 2 : 1;
  for (k = 0; k < w * h; k++) if (this.t[k] === 2 && def.gen === 'field' && !this.objAt[k]) this.addObj(k % w, k / w | 0, 'tree', 1);
  if (def.zone) {
    var far = 0, fk = 0, mid = 0, mk = 0, maxd = 0;
    for (k = 0; k < w * h; k++) if (d[k] > maxd) maxd = d[k];
    for (k = 0; k < w * h; k++) { if (d[k] > far) { far = d[k]; fk = k; } }
    // place "next floor" portal at a far point, boss lair at the farthest
    var nearStart = this.freeNear(this.start.x, this.start.y + 0, 2, 4);
    if (def.floor === 1) this.portals.push({ x: nearStart.x, y: nearStart.y, to: def.zone.town, label: '回' + MAPS[def.zone.town].n });
    else this.portals.push({ x: nearStart.x, y: nearStart.y, to: def.zone.id + '_' + (def.floor - 1), label: '上一层', up: 1 });
    this.far = { x: fk % w, y: fk / w | 0 };
    if (!def.last) { this.portals.push({ x: this.far.x, y: this.far.y, to: def.zone.id + '_' + (def.floor + 1), label: '下一层' }); }
    else if (!def.zone.boss && ZONES[def.zi + 1]) { var nz = ZONES[def.zi + 1]; this.portals.push({ x: this.far.x, y: this.far.y, to: nz.id + '_1', label: '往' + nz.n }); }
    else { this.bossPos = this.far; var fp = this.freeNear(this.far.x, this.far.y, 3, 6); this.portals.push({ x: fp.x, y: fp.y, to: def.zone.town, label: '回' + MAPS[def.zone.town].n }); }
    this.dist = d;
  }
  // lights
  for (k in this.objAt) { var o = this.objAt[k]; if (o.type === 'brazier') this.lights.push({ x: o.x, y: o.y, r: 150, c: '255,150,60' }); if (o.type === 'lamp') this.lights.push({ x: o.x, y: o.y, r: 120, c: '255,180,90' }); if (o.type === 'crystal') this.lights.push({ x: o.x, y: o.y, r: 90, c: '120,190,255' }); }
  this.deco.forEach(function (o) { if (o.type === 'lavapool') self.lights.push({ x: o.x, y: o.y, r: 110, c: '255,90,30' }); });
  this.portals.forEach(function (p) { var kk = p.y * w + p.x; self.t[kk] = 0; delete self.objAt[kk]; self.lights.push({ x: p.x, y: p.y, r: 110, c: '120,160,255' }); });
  // object rows for depth sorting
  this.objRows = []; for (y = 0; y < h; y++) this.objRows.push([]);
  for (k in this.objAt) { var ob = this.objAt[k]; if (!ob.hidden) this.objRows[ob.y].push(ob); }
  this.houses.forEach(function (hs) { self.objRows[hs.y + hs.h - 1].push({ x: hs.x, y: hs.y + hs.h - 1, type: 'house', h: hs }); });
  this.objRows.forEach(function (r) { r.sort(function (a, b) { return a.x - b.x; }); });
  this.decoAt = {}; this.deco.forEach(function (o) { self.decoAt[o.y * w + o.x] = o; });
  this.floorVar = new Uint8Array(w * h); var N = vnoise((def.seed || 3) + 50);
  for (y = 0; y < h; y++) for (x = 0; x < w; x++) { var nv = N(x / 5, y / 5); this.floorVar[y * w + x] = (nv < .38 ? 0 : nv < .62 ? 1 : 2) * 4 + ((x * 31 + y * 17 + (x * y) % 7) & 3); }
  this.buildMini();
};
Map2.prototype.freeNear = function (x, y, rmin, rmax) {
  for (var r = rmin; r <= rmax + 6; r++) for (var j = -r; j <= r; j++) for (var i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; var X = x + i, Y = y + j; if (this.walk(X, Y) && !this.occ[Y * this.w + X] && !this.portalAt(X, Y)) return { x: X, y: Y }; }
  return { x: x, y: y };
};
Map2.prototype.portalAt = function (x, y) { for (var i = 0; i < this.portals.length; i++) if (this.portals[i].x === x && this.portals[i].y === y) return this.portals[i]; return null; };
Map2.prototype.randFree = function (R, avoid, minD) {
  for (var i = 0; i < 400; i++) { var x = 1 + (R() * (this.w - 2) | 0), y = 1 + (R() * (this.h - 2) | 0); if (!this.free(x, y) || this.portalAt(x, y)) continue; if (avoid && Math.max(Math.abs(avoid.x - x), Math.abs(avoid.y - y)) < (minD || 8)) continue; if (this.def.safe && (this.t[y * this.w + x])) continue; return { x: x, y: y }; }
  return null;
};
Map2.prototype.buildMini = function () {
  var s = 2, c = mkCanvas(this.w * s, this.h * s), x = c.getContext('2d'), T = THEMES[this.th];
  x.fillStyle = '#0a0a0a'; x.fillRect(0, 0, c.width, c.height);
  for (var yy = 0; yy < this.h; yy++) for (var xx = 0; xx < this.w; xx++) { var v = this.t[yy * this.w + xx]; x.fillStyle = v === 0 ? T.fl[0] : v === 1 ? '#151515' : '#20301c'; if (v === 2 && this.def.gen !== 'field' && this.def.gen !== 'town') x.fillStyle = shade(T.fl[0], -.4); x.fillRect(xx * s, yy * s, s, s); }
  var self = this; this.houses.forEach(function (h) { x.fillStyle = '#7a4a2a'; x.fillRect(h.x * s, h.y * s, h.w * s, h.h * s); });
  this.mini = c;
};
/* A* pathfinding on 8-neighbour grid (no corner cutting through walls) */
var _heap = [];
function findPath(map, sx, sy, tx, ty, maxN, ignoreOcc, adjOk) {
  var w = map.w, start = sy * w + sx, goal = ty * w + tx; if (start === goal) return [];
  var g = new Map(), came = new Map(), open = [], n = 0; maxN = maxN || 3000;
  function hh(k) { var x = k % w, y = k / w | 0, dx = Math.abs(x - tx), dy = Math.abs(y - ty); return Math.max(dx, dy) + .4 * Math.min(dx, dy); }
  function push(k, f) { open.push([f, k]); var i = open.length - 1; while (i > 0) { var p = (i - 1) >> 1; if (open[p][0] <= open[i][0]) break; var tmp = open[p]; open[p] = open[i]; open[i] = tmp; i = p; } }
  function pop() { var top = open[0], last = open.pop(); if (open.length) { open[0] = last; var i = 0; for (;;) { var l = i * 2 + 1, r = l + 1, m = i; if (l < open.length && open[l][0] < open[m][0]) m = l; if (r < open.length && open[r][0] < open[m][0]) m = r; if (m === i) break; var tmp = open[m]; open[m] = open[i]; open[i] = tmp; i = m; } } return top; }
  g.set(start, 0); push(start, hh(start)); var best = start, bestH = hh(start);
  while (open.length && n++ < maxN) {
    var cur = pop()[1]; if (cur === goal) break;
    var cx = cur % w, cy = cur / w | 0;
    if (adjOk && Math.max(Math.abs(cx - tx), Math.abs(cy - ty)) <= 1) { goal = cur; break; }
    for (var d = 0; d < 8; d++) {
      var X = cx + DIRS[d][0], Y = cy + DIRS[d][1]; if (!map.walk(X, Y)) continue; var k = Y * w + X;
      if (d & 1 && (!map.walk(cx + DIRS[d][0], cy) || !map.walk(cx, cy + DIRS[d][1]))) continue;
      if (!ignoreOcc && map.occ[k] && k !== goal) continue; if (k !== goal && map.portals.length && map.portalAt(X, Y)) continue;
      var ng = g.get(cur) + (d & 1 ? 1.01 : 1);
      if (!g.has(k) || ng < g.get(k)) { g.set(k, ng); came.set(k, cur); var h2 = hh(k); push(k, ng + h2); if (h2 < bestH) { bestH = h2; best = k; } }
    }
  }
  var end = came.has(goal) ? goal : best; if (end === start) return null;
  var path = []; while (end !== start) { path.push({ x: end % w, y: end / w | 0 }); end = came.get(end); if (end === undefined) return null; }
  return path.reverse();
}
