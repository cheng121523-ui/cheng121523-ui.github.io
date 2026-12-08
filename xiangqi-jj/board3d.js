// 3D xiangqi board renderer (Three.js). Game rules live in engine.js; this only draws and picks.
import * as THREE from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

const CELL = 1;
const MARGIN = 1.08;               // board edge beyond outer lines (room for the file numbers)
const BW = 8 + MARGIN * 2;         // board width  (x)
const BD = 9 + MARGIN * 2;         // board depth  (z)
const BT = 0.5;                   // board thickness (top surface height above table)
const TOP = BT;                    // board top y
const PR = 0.465;                  // piece radius (stones nearly touch, like a classic board)
const PH = 0.3;                    // piece height (a touch thicker, tournament stones)
const FW_ = 0.2;                   // frame width
const KAI = '"XQKai","Kaiti SC","STKaiti","KaiTi","Noto Serif CJK SC","Songti SC",serif';

const RED_INK = '#b01810';
const BLACK_INK = '#1c140e';
const RING_INK = '#6a3a16';
// 竞技版: the classic tournament set — red 帥仕相傌俥炮兵, black 將士象馬車砲卒
const CHARS = { 1: ['', '帥', '仕', '相', '傌', '俥', '炮', '兵'], 2: ['', '將', '士', '象', '馬', '車', '砲', '卒'] };

function sideOf(p) { return p >> 3; }
function typeOf(p) { return p & 7; }
export function sqToWorld(sq) {
  const x = sq % 9, y = (sq / 9) | 0;
  return new THREE.Vector3(x - 4, TOP, (9 - y) - 4.5);
}

// ---------- procedural textures ----------
function hash2(ix, iy, seed) {
  let h = (ix * 374761393 + iy * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h & 0xffff) / 65535;
}
function vnoise(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
function fbm(x, y, seed, oct) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += amp * vnoise(x * f, y * f, seed + i * 17); amp *= 0.5; f *= 2.03; }
  return s;
}
// Long-grain wood. Grain runs along x.
function woodCanvas(w, h, o) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const d = img.data;
  const L = o.light, D = o.dark;
  const sx = o.sx || 0.004, sy = o.sy || 0.035, rings = o.rings || 18, turb = o.turb || 5, seed = o.seed || 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const n = fbm(x * sx, y * sy * 0.25, seed, 3);
      const v = (y / h) * rings + n * turb;
      const f = v - Math.floor(v);
      let t = Math.pow(Math.abs(Math.sin(f * Math.PI)), 0.35);    // broad bands
      t = 1 - t;
      const fiber = vnoise(x * 0.9 / (o.fiberX || 1), y * 0.06, seed + 99);
      const fine = vnoise(x * 0.02, y * 1.3, seed + 7);
      let k = 0.18 + t * 0.55 + (fiber - 0.5) * 0.18 + (fine - 0.5) * 0.12 + (n - 0.5) * 0.3;
      k = Math.max(0, Math.min(1, k));
      const i = (y * w + x) * 4;
      d[i] = L[0] + (D[0] - L[0]) * k;
      d[i + 1] = L[1] + (D[1] - L[1]) * k;
      d[i + 2] = L[2] + (D[2] - L[2]) * k;
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
function texFrom(canvas, renderer, srgb = true) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  t.needsUpdate = true;
  return t;
}

// Per-font tuning for the piece caps. size: glyph em relative to cap radius; bold: extra stroke (x R).
export const PIECE_FONTS = {
  twkai: { name: '全字库正楷体 TW-Kai', size: 1.18, bold: 0.085 },
  wk:    { name: '霞鹜文楷 LXGW WenKai Medium', size: 1.16, bold: 0.065 },
  noto:  { name: 'Noto Serif CJK SC Bold', size: 1.06, bold: 0.03 },
  msz:   { name: 'Ma Shan Zheng', size: 1.22, bold: 0.04 },
};
let PF = PIECE_FONTS.twkai;
export function setPieceFont(id) { PF = PIECE_FONTS[id] || PIECE_FONTS.twkai; }

// draw a mask (white shape on transparent) tinted with a colour
function tinted(mask, color) {
  const c = document.createElement('canvas'); c.width = mask.width; c.height = mask.height;
  const g = c.getContext('2d');
  g.drawImage(mask, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  return c;
}
// engraved + inked: dark cut edge up-left, light catch down-right, worn ink fill on top
function engrave(g, mask, ink, d, wear = 0.12, seed = 1) {
  g.drawImage(tinted(mask, 'rgba(255,244,214,0.6)'), d, d * 1.2);
  g.drawImage(tinted(mask, 'rgba(40,16,4,0.55)'), -d * 0.6, -d * 0.7);
  const inkC = tinted(mask, ink);
  const ig = inkC.getContext('2d');
  // inner shading: darker toward the top-left wall of the cut
  ig.globalCompositeOperation = 'source-atop';
  const lg = ig.createLinearGradient(0, 0, inkC.width, inkC.height);
  lg.addColorStop(0, 'rgba(0,0,0,0.22)'); lg.addColorStop(1, 'rgba(255,255,255,0.06)');
  ig.fillStyle = lg; ig.fillRect(0, 0, inkC.width, inkC.height);
  // stamped ink wear: tiny pale specks
  ig.globalCompositeOperation = 'destination-out';
  const W = inkC.width;
  for (let i = 0; i < W * W * 0.0016; i++) {
    const x = hash2(i, 3, seed) * W, y = hash2(i, 7, seed) * W, r = 0.4 + hash2(i, 11, seed) * W * 0.004;
    ig.fillStyle = `rgba(0,0,0,${wear * (0.3 + hash2(i, 13, seed))})`; ig.beginPath(); ig.arc(x, y, r, 0, 6.283); ig.fill();
  }
  g.drawImage(inkC, 0, 0);
}

// ---------- board themes (all procedural: nothing is a copied bitmap) ----------
const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function pixelCanvas(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'), img = g.createImageData(w, h), d = img.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = fn(x, y), i = (y * w + x) * 4;
    d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2]; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); return c;
}
// polished stone: soft cloud + a few thin veins
function stoneCanvas(w, h, o) {
  const sc = o.scale || 0.006, seed = o.seed || 3;
  return pixelCanvas(w, h, (x, y) => {
    const n = fbm(x * sc, y * sc, seed, 4);
    const w1 = fbm(x * sc * 1.1 + n * 2.2, y * sc * 1.1, seed + 9, 3);
    const vein = Math.pow(1 - Math.abs(2 * w1 - 1), o.veinPow || 9) * (o.vein == null ? 1 : o.vein);
    const w2 = fbm(x * sc * 2.4 - n * 1.4, y * sc * 2.4 + 5, seed + 21, 2);
    const vein2 = Math.pow(1 - Math.abs(2 * w2 - 1), 14) * 0.45 * (o.vein == null ? 1 : o.vein);
    const grain = (vnoise(x * 0.8, y * 0.8, seed + 5) - 0.5) * 0.05;
    let c = mix3(o.dark, o.light, Math.max(0, Math.min(1, 0.25 + n * 0.8 + grain)));
    c = mix3(c, o.veinC, Math.min(1, vein * 0.75 + vein2 * 0.6));
    return c;
  });
}
// woven felt: dense fine fibres + gentle mottling
function feltCanvas(w, h, o) {
  const seed = o.seed || 4;
  return pixelCanvas(w, h, (x, y) => {
    const m = fbm(x * 0.004, y * 0.004, seed, 3);
    const f1 = vnoise(x * 0.9, y * 0.9, seed + 1), f2 = vnoise(x * 0.35 + 3, y * 1.1, seed + 2), f3 = vnoise(x * 1.2, y * 0.3, seed + 3);
    const k = Math.max(0, Math.min(1, 0.42 + (m - 0.5) * 0.7 + (f1 - 0.5) * 0.28 + (f2 - 0.5) * 0.14 + (f3 - 0.5) * 0.1));
    return mix3(o.dark, o.light, k);
  });
}
// 宣纸: warm paper, long fibres, a faint ink wash band along the river and soft stains
function paperCanvas(w, h, o) {
  const seed = o.seed || 6;
  return pixelCanvas(w, h, (x, y) => {
    const m = fbm(x * 0.0035, y * 0.0035, seed, 4);
    const fibA = vnoise(x * 0.015, y * 0.9, seed + 2), fibB = vnoise(x * 0.8, y * 0.012, seed + 3);
    const speck = vnoise(x * 0.5, y * 0.5, seed + 4) > 0.93 ? 0.05 : 0;
    let k = 0.58 + (m - 0.5) * 0.55 + (fibA - 0.5) * 0.14 + (fibB - 0.5) * 0.1 - speck;
    // ink-wash hills drifting along both banks of the river
    const ny = y / h, band = Math.exp(-Math.pow((ny - 0.5) / 0.055, 2));
    const hills = fbm(x * 0.006, ny * 3.4, seed + 11, 3);
    k -= band * (hills - 0.28) * 0.5 * (hills > 0.28 ? 1 : 0);
    k = Math.max(0, Math.min(1, k));
    return mix3(o.dark, o.light, k);
  });
}
// planked board: n boards side by side, grain running along each plank (vertical), thin dark seams
function plankCanvas(w, h, o) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const n = o.planks || 7, pw = w / n;
  for (let i = 0; i < n; i++) {
    const k = (hash2(i, 5, o.seed || 1) - 0.5) * (o.vary || 0.16);
    const L = o.light.map(v => Math.max(0, Math.min(255, v * (1 + k)))), D = o.dark.map(v => Math.max(0, Math.min(255, v * (1 + k))));
    const wc = woodCanvas(Math.ceil(h / 2), Math.ceil(pw / 2) + 2, { light: L, dark: D, rings: o.rings || 5, turb: 1.6, seed: (o.seed || 1) * 13 + i * 7, sx: 0.012, sy: 0.12 });
    g.save(); g.translate(i * pw, 0); g.rotate(Math.PI / 2); g.drawImage(wc, 0, -pw - 2, h, pw + 4); g.restore();
  }
  g.fillStyle = o.seam || 'rgba(60,30,10,0.55)';
  for (let i = 1; i < n; i++) { g.fillRect(Math.round(i * pw) - 1, 0, 2, h); }
  g.fillStyle = 'rgba(255,240,210,0.18)';
  for (let i = 1; i < n; i++) { g.fillRect(Math.round(i * pw) + 1, 0, 1, h); }
  // a few butt joints
  g.fillStyle = o.seam || 'rgba(60,30,10,0.55)';
  for (let i = 0; i < n; i++) { const y = (0.2 + hash2(i, 9, o.seed || 1) * 0.6) * h; if (hash2(i, 3, 2) > 0.45) g.fillRect(Math.round(i * pw), Math.round(y), Math.round(pw), 2); }
  return c;
}
// stone courtyard: one flagstone per cell (joints sit under the grid lines), slight tone change and bevel per stone
function tileCanvas(w, h, o) {
  const base = stoneCanvas(w, h, o);
  const g = base.getContext('2d');
  const u = w / BW, ox = MARGIN * u, oy = MARGIN * u, e = Math.max(2, u * 0.045);
  for (let y = -2; y <= 10; y++) for (let x = -2; x <= 9; x++) {
    const X0 = ox + x * u, Y0 = oy + y * u;
    const t = hash2(x + 5, y + 5, o.seed || 1);
    g.fillStyle = t > 0.5 ? `rgba(255,255,240,${(t - 0.5) * 0.18})` : `rgba(20,30,20,${(0.5 - t) * 0.22})`;
    g.fillRect(X0, Y0, u, u);
    g.fillStyle = 'rgba(255,255,245,0.16)'; g.fillRect(X0 + e, Y0 + e, u - 2 * e, e); g.fillRect(X0 + e, Y0 + e, e, u - 2 * e);
    g.fillStyle = 'rgba(10,20,8,0.18)'; g.fillRect(X0 + e, Y0 + u - 2 * e, u - 2 * e, e); g.fillRect(X0 + u - 2 * e, Y0 + e, e, u - 2 * e);
  }
  g.strokeStyle = o.joint || 'rgba(78,104,58,0.8)'; g.lineWidth = e * 1.6; g.beginPath();
  for (let y = -2; y <= 11; y++) { g.moveTo(0, oy + y * u); g.lineTo(w, oy + y * u); }
  for (let x = -2; x <= 10; x++) { g.moveTo(ox + x * u, 0); g.lineTo(ox + x * u, h); }
  g.stroke();
  return base;
}
// cross-cut timber: concentric growth rings with fine fibres (original procedural)
function ringsCanvas(w, h, o) {
  const cx = w * (o.cx == null ? 0.3 : o.cx), cy = h * (o.cy == null ? 0.35 : o.cy), seed = o.seed || 3;
  return pixelCanvas(w, h, (x, y) => {
    const dx = x - cx, dy = y - cy, r = Math.sqrt(dx * dx + dy * dy * 1.15);
    const n = fbm(x * 0.004, y * 0.004, seed, 3);
    const v = r * (o.freq || 0.035) + n * 1.6;
    const f = v - Math.floor(v);
    let t = Math.pow(Math.abs(Math.sin(f * Math.PI)), 0.5);
    const fib = (vnoise(x * 0.7, y * 0.7, seed + 4) - 0.5) * 0.14;
    const k = Math.max(0, Math.min(1, 0.25 + t * 0.55 + fib + (n - 0.5) * 0.25));
    return mix3(o.light, o.dark, k);
  });
}
// stacked bricks: running bond (each course offset by half a brick), mortar joints, per-brick tone
function brickCanvas(w, h, o) {
  const bw = o.bw || 150, bh = o.bh || 56, seed = o.seed || 8;
  return pixelCanvas(w, h, (x, y) => {
    const row = Math.floor(y / bh), off = (row % 2) * bw / 2;
    const col = Math.floor((x + off) / bw);
    const lx = (x + off) - col * bw, ly = y - row * bh;
    const j = o.joint || 3;
    const t = hash2(col + 3, row + 7, seed);
    const n = fbm(x * 0.02, y * 0.02, seed + 1, 3);
    let c = mix3(o.light, o.dark, Math.max(0, Math.min(1, 0.3 + t * 0.45 + (n - 0.5) * 0.4)));
    if (lx < j || ly < j) c = mix3(c, o.mortar, 0.85);
    else if (lx < j + 2 || ly < j + 2) c = mix3(c, [255, 230, 200], 0.12);
    return c;
  });
}
const WOOD = (light, dark, o) => (w, h, seed) => woodCanvas(w, h, Object.assign({ light, dark, rings: 12, turb: 2, seed, sx: 0.01, sy: 0.1 }, o || {}));
const TABLE = (kind, a, b, seed) => () => {
  if (kind === 'wood') return woodCanvas(512, 512, { light: a, dark: b, rings: 15, turb: 1.8, seed, sx: 0.008, sy: 0.08 });
  if (kind === 'felt') return feltCanvas(512, 512, { light: a, dark: b, seed });
  return stoneCanvas(512, 512, { light: a, dark: b, veinC: a, vein: 0.25, seed, scale: 0.012 });
};
export const THEMES = {
  jjwood: {
    name: '经典木纹', swatch: ['#d8ae74', '#5a3418'],
    surface: (w, h) => plankCanvas(w, h, { light: [218, 170, 104], dark: [186, 134, 72], planks: 9, seed: 5, vary: 0.09, seam: 'rgba(92,50,20,0.45)' }),
    vig: ['rgba(255,226,170,0.06)', 'rgba(110,64,24,0.24)'],
    ink: 'rgba(62,32,12,0.97)', catch: 'rgba(255,236,200,0.3)', river: 'rgba(78,44,18,0.92)', riverCatch: 'rgba(255,236,200,0.3)',
    frame: WOOD([136, 82, 40], [88, 48, 20], { fiberX: 0.6, rings: 10, turb: 2.2, sy: 0.12 }), side: WOOD([136, 82, 40], [88, 48, 20], { fiberX: 0.6, rings: 10, turb: 2.2, sy: 0.12 }),
    table: () => plankCanvas(512, 512, { light: [92, 52, 28], dark: [60, 32, 16], planks: 8, seed: 9, vary: 0.12, seam: 'rgba(16,6,2,0.75)' }), tableRepeat: 30, bg: 0x1c0f07, pool: [20, 9, 3], plinth: 0x2a160a, groove: 0x241006,
    ruler: '#6a4222', rulerCatch: 'rgba(255,246,222,0.6)', bump: 1.0, rough: 0.55, dot: 0x1f8a3c
  },
  jjstone: {
    name: '青石庭院', swatch: ['#a9ad9c', '#3d5a2c'],
    surface: (w, h) => tileCanvas(w, h, { light: [184, 186, 172], dark: [140, 144, 130], veinC: [160, 164, 150], vein: 0.25, seed: 57, scale: 0.006 }),
    vig: ['rgba(240,246,226,0.05)', 'rgba(40,54,30,0.26)'],
    ink: 'rgba(40,42,34,0.95)', catch: 'rgba(245,250,236,0.3)', river: 'rgba(44,48,38,0.92)', riverCatch: 'rgba(245,250,236,0.3)',
    frame: WOOD([118, 92, 62], [70, 52, 34], { fiberX: 0.6 }), side: WOOD([118, 92, 62], [70, 52, 34], { fiberX: 0.6, rings: 10, sy: 0.12 }),
    table: TABLE('felt', [74, 108, 50], [40, 66, 28], 41), tableRepeat: 16, bg: 0x0d1508, pool: [6, 12, 4], plinth: 0x1e2414, groove: 0x161a0e,
    ruler: '#3a3e30', rulerCatch: 'rgba(245,250,236,0.55)', bump: 0.7, rough: 0.8, dot: 0x1f8a3c
  },
  jjnavy: {
    name: '墨蓝夜色', swatch: ['#3e4c6c', '#141a2a'],
    surface: (w, h) => stoneCanvas(w, h, { light: [70, 86, 116], dark: [46, 58, 86], veinC: [86, 104, 136], vein: 0.22, seed: 63, scale: 0.004 }),
    vig: ['rgba(160,190,240,0.05)', 'rgba(6,10,24,0.38)'],
    ink: 'rgba(222,214,186,0.95)', catch: 'rgba(0,0,0,0.4)', river: 'rgba(226,216,186,0.9)', riverCatch: 'rgba(0,0,0,0.35)',
    frame: WOOD([150, 120, 70], [96, 70, 36], { fiberX: 0.6 }), side: WOOD([60, 66, 86], [30, 34, 48], { fiberX: 0.6, rings: 10, sy: 0.12 }),
    table: TABLE('stone', [40, 46, 62], [16, 20, 30], 29), tableRepeat: 14, bg: 0x070a12, pool: [2, 3, 8], plinth: 0x121624, groove: 0x0a0d18,
    ruler: '#d8ccaa', rulerCatch: 'rgba(0,0,0,0.45)', bump: 0.5, rough: 0.6, dot: 0x58e07a
  },
  jjred: {
    name: '红木', swatch: ['#7a3424', '#2a100a'],
    surface: (w, h) => plankCanvas(w, h, { light: [150, 70, 46], dark: [108, 44, 28], planks: 9, seed: 17, vary: 0.08, seam: 'rgba(30,8,2,0.55)' }),
    vig: ['rgba(255,170,120,0.05)', 'rgba(30,6,2,0.32)'],
    ink: 'rgba(240,206,130,0.96)', catch: 'rgba(0,0,0,0.42)', river: 'rgba(244,212,138,0.94)', riverCatch: 'rgba(0,0,0,0.38)',
    frame: WOOD([70, 30, 20], [34, 12, 8], { fiberX: 0.6 }), side: WOOD([70, 30, 20], [34, 12, 8], { fiberX: 0.6, rings: 10, sy: 0.12 }),
    table: TABLE('wood', [52, 26, 18], [22, 10, 6], 17), tableRepeat: 20, bg: 0x0c0504, pool: [4, 1, 1], plinth: 0x160806, groove: 0x0e0403,
    ruler: '#e0bc78', rulerCatch: 'rgba(0,0,0,0.5)', bump: 0.8, rough: 0.45, dot: 0x58e07a
  },
  // ---- v2 additions ----
  jjbamboo: {
    name: '翠竹', swatch: ['#b9b46a', '#4a5a28'],
    surface: (w, h) => plankCanvas(w, h, { light: [172, 166, 90], dark: [128, 128, 62], planks: 12, seed: 23, vary: 0.08, seam: 'rgba(60,70,20,0.5)' }),
    vig: ['rgba(240,250,190,0.05)', 'rgba(50,60,16,0.26)'],
    ink: 'rgba(40,50,16,0.96)', catch: 'rgba(250,255,220,0.3)', river: 'rgba(44,54,18,0.92)', riverCatch: 'rgba(250,255,220,0.3)',
    frame: WOOD([120, 110, 60], [70, 64, 30], { fiberX: 0.6 }), side: WOOD([120, 110, 60], [70, 64, 30], { fiberX: 0.6, rings: 10, sy: 0.12 }),
    ruler: '#3e4a1c', rulerCatch: 'rgba(250,255,220,0.55)', bump: 0.8, rough: 0.6, dot: 0x1f8a3c
  },
  jjsandal: {
    name: '金丝楠', swatch: ['#d29a48', '#6a3e12'],
    surface: (w, h) => woodCanvas(w, h, { light: [216, 160, 84], dark: [176, 118, 52], rings: 16, turb: 2.4, seed: 31, sx: 0.006, sy: 0.05 }),
    vig: ['rgba(255,220,150,0.06)', 'rgba(100,56,14,0.26)'],
    ink: 'rgba(70,36,10,0.97)', catch: 'rgba(255,236,200,0.3)', river: 'rgba(80,42,12,0.92)', riverCatch: 'rgba(255,236,200,0.3)',
    frame: WOOD([120, 72, 30], [70, 38, 14], { fiberX: 0.6 }), side: WOOD([120, 72, 30], [70, 38, 14], { fiberX: 0.6, rings: 10, sy: 0.12 }),
    ruler: '#6a3e14', rulerCatch: 'rgba(255,246,222,0.6)', bump: 0.8, rough: 0.45, dot: 0x1f8a3c
  },
  jjjade: {
    name: '碧玉', swatch: ['#6fae8e', '#1e4a3a'],
    surface: (w, h) => stoneCanvas(w, h, { light: [116, 172, 142], dark: [74, 128, 104], veinC: [190, 226, 204], vein: 0.35, seed: 45, scale: 0.004 }),
    vig: ['rgba(210,250,230,0.05)', 'rgba(10,40,28,0.3)'],
    ink: 'rgba(14,40,30,0.96)', catch: 'rgba(230,255,240,0.3)', river: 'rgba(16,44,32,0.92)', riverCatch: 'rgba(230,255,240,0.3)',
    frame: WOOD([60, 90, 70], [30, 52, 40], { fiberX: 0.6 }), side: WOOD([60, 90, 70], [30, 52, 40], { fiberX: 0.6, rings: 10, sy: 0.12 }),
    ruler: '#123a2a', rulerCatch: 'rgba(230,255,240,0.55)', bump: 0.4, rough: 0.35, dot: 0x1f8a3c
  },
  jjrings: {
    name: '年轮木', swatch: ['#c89a5c', '#5a3818'],
    surface: (w, h) => ringsCanvas(w, h, { light: [208, 164, 104], dark: [160, 112, 60], seed: 12, freq: 0.03 }),
    vig: ['rgba(255,226,170,0.06)', 'rgba(90,52,18,0.26)'],
    ink: 'rgba(58,30,10,0.97)', catch: 'rgba(255,236,200,0.3)', river: 'rgba(70,38,12,0.92)', riverCatch: 'rgba(255,236,200,0.3)',
    frame: WOOD([110, 70, 36], [64, 38, 18], { fiberX: 0.6 }), side: WOOD([110, 70, 36], [64, 38, 18], { fiberX: 0.6, rings: 10, sy: 0.12 }),
    ruler: '#5a3616', rulerCatch: 'rgba(255,246,222,0.6)', bump: 0.8, rough: 0.55, dot: 0x1f8a3c
  },
  jjink: {
    name: '宣纸水墨', swatch: ['#d8c49a', '#6a5a3a'],
    surface: (w, h) => paperCanvas(w, h, { light: [206, 182, 136], dark: [164, 138, 96], seed: 6 }),
    vig: ['rgba(255,246,220,0.05)', 'rgba(90,70,40,0.22)'],
    ink: 'rgba(34,30,26,0.95)', catch: 'rgba(255,250,236,0.3)', river: 'rgba(40,36,30,0.9)', riverCatch: 'rgba(255,250,236,0.3)',
    frame: WOOD([96, 70, 44], [56, 38, 22], { fiberX: 0.6 }), side: WOOD([96, 70, 44], [56, 38, 22], { fiberX: 0.6, rings: 10, sy: 0.12 }),
    ruler: '#3a322a', rulerCatch: 'rgba(255,250,236,0.55)', bump: 0.4, rough: 0.9, dot: 0x1f8a3c
  },

};
export const THEME_ORDER = ['jjwood', 'jjsandal', 'jjrings', 'jjbamboo', 'jjstone', 'jjjade', 'jjink', 'jjnavy', 'jjred'];
// ---- v2: backgrounds (the table around the board + the backdrop colour), chosen independently of the board ----
// Player text above/below the board is cream, so every background stays mid-dark or dark.
export const BACKGROUNDS = {
  darkwood: { name: '深木桌', table: () => plankCanvas(512, 512, { light: [92, 52, 28], dark: [60, 32, 16], planks: 8, seed: 9, vary: 0.12, seam: 'rgba(16,6,2,0.75)' }), tableRepeat: 30, bg: 0x1c0f07, pool: [20, 9, 3], plinth: 0x2a160a, groove: 0x241006 },
  greenfelt: { name: '墨绿绒布', table: TABLE('felt', [74, 108, 50], [40, 66, 28], 41), tableRepeat: 16, bg: 0x0d1508, pool: [6, 12, 4], plinth: 0x1e2414, groove: 0x161a0e },
  navy: { name: '墨蓝石面', table: TABLE('stone', [40, 46, 62], [16, 20, 30], 29), tableRepeat: 14, bg: 0x070a12, pool: [2, 3, 8], plinth: 0x121624, groove: 0x0a0d18 },
  redwood: { name: '红木桌', table: TABLE('wood', [52, 26, 18], [22, 10, 6], 17), tableRepeat: 20, bg: 0x0c0504, pool: [4, 1, 1], plinth: 0x160806, groove: 0x0e0403 },
  teal: { name: '黛青', table: TABLE('felt', [34, 84, 78], [16, 50, 46], 53), tableRepeat: 16, bg: 0x071a18, pool: [3, 10, 9], plinth: 0x0e2824, groove: 0x0a1c1a },
  purple: { name: '紫檀绒', table: TABLE('felt', [84, 50, 92], [46, 24, 54], 61), tableRepeat: 16, bg: 0x160a1a, pool: [9, 4, 11], plinth: 0x24122a, groove: 0x1a0c1e },
  slate: { name: '青灰石板', table: TABLE('stone', [92, 98, 104], [56, 62, 68], 71), tableRepeat: 14, bg: 0x1a1e22, pool: [8, 9, 10], plinth: 0x262c30, groove: 0x1c2124 },
  brick: { name: '青砖', table: () => brickCanvas(512, 512, { light: [78, 86, 84], dark: [50, 58, 56], mortar: [30, 36, 34], bw: 170, bh: 68, seed: 8 }), tableRepeat: 9, bg: 0x141a18, pool: [6, 8, 7], plinth: 0x222a28, groove: 0x181e1c }
};
export const BG_ORDER = ['darkwood', 'greenfelt', 'teal', 'navy', 'slate', 'brick', 'purple', 'redwood'];
export function bgThumb(id, w = 96, h = 64) {
  const b = BACKGROUNDS[id] || BACKGROUNDS.darkwood;
  const base = b.table();
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.drawImage(base, 0, 0, base.width / 2, base.height / 2, 0, 0, w, h);
  const q = b.pool.join(',');
  const rg = g.createRadialGradient(w / 2, h * 0.55, 4, w / 2, h * 0.55, w * 0.75);
  rg.addColorStop(0, `rgba(${q},0)`); rg.addColorStop(0.35, `rgba(${q},0.35)`); rg.addColorStop(1, `rgba(${q},0.9)`);
  g.fillStyle = rg; g.fillRect(0, 0, w, h);
  // a little board slab sitting on the table
  g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(w * 0.26 + 2, h * 0.22 + 3, w * 0.48, h * 0.56);
  g.fillStyle = '#cfa266'; g.fillRect(w * 0.26, h * 0.22, w * 0.48, h * 0.56);
  g.strokeStyle = 'rgba(62,32,12,0.9)'; g.lineWidth = 1; g.strokeRect(w * 0.31, h * 0.3, w * 0.38, h * 0.4);
  g.beginPath(); g.moveTo(w * 0.31, h * 0.5); g.lineTo(w * 0.69, h * 0.5); g.stroke();
  return c;
}
// small preview of a theme (a few grid lines on its surface) for the settings row
export function themeThumb(id, w = 96, h = 64) {
  const t = THEMES[id] || THEMES.jjwood;
  const base = t.surface(w * 2, h * 2);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.drawImage(base, 0, 0, w, h);
  const vg = g.createRadialGradient(w / 2, h / 2, w * 0.2, w / 2, h / 2, w * 0.75); vg.addColorStop(0, t.vig[0]); vg.addColorStop(1, t.vig[1]);
  g.fillStyle = vg; g.fillRect(0, 0, w, h);
  g.strokeStyle = t.ink; g.lineWidth = 1.2; g.beginPath();
  for (let i = 0; i < 4; i++) { const y = 10 + i * 14; g.moveTo(10, y); g.lineTo(w - 10, y); }
  for (let i = 0; i < 6; i++) { const x = 10 + i * ((w - 20) / 5); g.moveTo(x, 10); g.lineTo(x, h - 10); }
  g.stroke(); g.strokeRect(6.5, 6.5, w - 13, h - 13);
  // a stone, so contrast with the pieces is visible at a glance
  g.fillStyle = '#f2e2c0'; g.strokeStyle = '#8a6a40'; g.lineWidth = 1.5; g.beginPath(); g.arc(w * 0.62, h * 0.5, 9, 0, 6.283); g.fill(); g.stroke();
  g.fillStyle = '#b01810'; g.font = '700 11px "XQKai","Kaiti SC","STKaiti",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('帥', w * 0.62, h * 0.5 + 1);
  return c;
}

// Board top: richer honey/amber wood, darker brown lines, a clearer 楚河 漢界.
function boardTextures(renderer, size, th) {
  const W = size, H = Math.round(size * BD / BW);
  const u = W / BW;                         // px per cell
  const ox = MARGIN * u, oy = MARGIN * u;   // origin of line grid
  const grain = th.surface(1024, Math.round(1024 * BD / BW));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.drawImage(grain, 0, 0, W, H);
  const vg = g.createRadialGradient(W / 2, H * 0.48, W * 0.25, W / 2, H / 2, W * 0.8);
  vg.addColorStop(0, th.vig[0]); vg.addColorStop(1, th.vig[1]);
  g.fillStyle = vg; g.fillRect(0, 0, W, H);

  const bump = document.createElement('canvas'); bump.width = W >> 1; bump.height = H >> 1;
  const b = bump.getContext('2d');
  b.fillStyle = '#fff'; b.fillRect(0, 0, bump.width, bump.height);

  const P = (x, y) => [ox + x * u, oy + (9 - y) * u];
  const lw = Math.max(2, u * 0.033);
  function lines(ctx) {
    for (let y = 0; y <= 9; y++) { const a = P(0, y), e = P(8, y); ctx.moveTo(a[0], a[1]); ctx.lineTo(e[0], e[1]); }
    for (let x = 0; x <= 8; x++) {
      if (x === 0 || x === 8) { const a = P(x, 0), e = P(x, 9); ctx.moveTo(a[0], a[1]); ctx.lineTo(e[0], e[1]); }
      else { let a = P(x, 0), e = P(x, 4); ctx.moveTo(a[0], a[1]); ctx.lineTo(e[0], e[1]); a = P(x, 5); e = P(x, 9); ctx.moveTo(a[0], a[1]); ctx.lineTo(e[0], e[1]); }
    }
    [[3, 0, 5, 2], [5, 0, 3, 2], [3, 7, 5, 9], [5, 7, 3, 9]].forEach(q => { const a = P(q[0], q[1]), e = P(q[2], q[3]); ctx.moveTo(a[0], a[1]); ctx.lineTo(e[0], e[1]); });
    const marks = [[1, 2], [7, 2], [1, 7], [7, 7], [0, 3], [2, 3], [4, 3], [6, 3], [8, 3], [0, 6], [2, 6], [4, 6], [6, 6], [8, 6]];
    const gap = u * 0.07, len = u * 0.17;
    marks.forEach(([x, y]) => {
      const [cx, cy] = P(x, y);
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([dx, dy]) => {
        if ((x === 0 && dx < 0) || (x === 8 && dx > 0)) return;
        const px = cx + dx * gap, py = cy + dy * gap;
        ctx.moveTo(px + dx * len, py); ctx.lineTo(px, py); ctx.lineTo(px, py + dy * len);
      });
    });
  }
  const m = document.createElement('canvas'); m.width = W; m.height = H;
  const mg = m.getContext('2d');
  mg.lineCap = 'square'; mg.lineJoin = 'miter'; mg.strokeStyle = '#fff';
  mg.beginPath(); lines(mg); mg.lineWidth = lw; mg.stroke();
  const a0 = P(0, 9), e0 = P(8, 0), pad = u * 0.1;
  mg.lineWidth = lw * 2.6; mg.strokeRect(a0[0] - pad, a0[1] - pad, e0[0] - a0[0] + pad * 2, e0[1] - a0[1] + pad * 2);
  mg.lineWidth = lw * 1.15; mg.strokeRect(a0[0], a0[1], e0[0] - a0[0], e0[1] - a0[1]);
  // faint carved catch-light, then the brown line ink
  g.drawImage(tinted(m, th.catch), Math.max(1, u * 0.008), Math.max(1, u * 0.009));
  if (th.inkBlur) { g.save(); g.shadowColor = 'rgba(24,20,18,0.5)'; g.shadowBlur = Math.max(2, u * 0.035); g.drawImage(tinted(m, th.ink), 0, 0); g.restore(); }
  g.drawImage(tinted(m, th.ink), 0, 0);
  // river: 楚河  漢界 in a darker brown so it reads on the honey board
  const t = document.createElement('canvas'); t.width = W; t.height = H;
  const tg = t.getContext('2d');
  const ry = oy + 4.5 * u;
  tg.textAlign = 'center'; tg.textBaseline = 'middle'; tg.fillStyle = '#fff';
  const fs = u * 0.68;
  tg.font = `${fs}px ${KAI}`;
  const rx = [['楚', 1.45], ['河', 2.55], ['汉', 5.45], ['界', 6.55]];
  rx.forEach(([ch, x]) => { tg.save(); tg.translate(ox + x * u, ry); tg.scale(1, 1.1); tg.fillText(ch, 0, u * 0.03); tg.restore(); });
  g.drawImage(tinted(t, th.riverCatch), Math.max(1, u * 0.006), Math.max(1, u * 0.007));
  if (th.inkBlur) { g.save(); g.shadowColor = 'rgba(24,20,18,0.45)'; g.shadowBlur = Math.max(2, u * 0.04); g.drawImage(tinted(t, th.river), 0, 0); g.restore(); }
  g.drawImage(tinted(t, th.river), 0, 0);
  b.drawImage(tinted(m, '#555'), 0, 0, bump.width, bump.height);
  b.drawImage(tinted(t, '#999'), 0, 0, bump.width, bump.height);
  return { map: texFrom(c, renderer), bump: texFrom(bump, renderer, false) };
}

function tableTexture(renderer, th) {
  const t = texFrom(th.table(), renderer);
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
  t.repeat.set(th.tableRepeat, th.tableRepeat);
  return t;
}
function rosewoodTexture(renderer, w, h, seed) {
  // walnut-brown frame wood (classic board edge)
  return texFrom(woodCanvas(w, h, { light: [150, 92, 46], dark: [98, 54, 24], rings: 10, turb: 2.2, seed, sx: 0.01, sy: 0.12, fiberX: 0.6 }), renderer);
}

// piece top (classic): light wood face, one dark carved ring, red / black carved character.
let pieceGrain = null;
function pieceTopTexture(renderer, side, typ, S, stretch = 1) {
  if (!pieceGrain) pieceGrain = woodCanvas(512, 512, { light: [246, 230, 196], dark: [226, 204, 160], rings: 6, turb: 2.0, seed: 23, sx: 0.006, sy: 0.03 });
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const R = S / 2;
  g.save();
  g.translate(R, R); g.rotate((typ * 0.9 + side * 2.1)); g.translate(-R, -R);
  g.drawImage(pieceGrain, (typ * 37 + side * 53) % 128, (typ * 61) % 128, 384, 384, -2, -2, S + 4, S + 4);
  g.restore();
  const rg = g.createRadialGradient(R * 0.8, R * 0.7, R * 0.05, R, R, R);
  rg.addColorStop(0, 'rgba(255,253,244,0.22)'); rg.addColorStop(0.75, 'rgba(255,246,226,0)'); rg.addColorStop(0.94, 'rgba(150,110,60,0.14)'); rg.addColorStop(1, 'rgba(120,84,40,0.36)');
  g.fillStyle = rg; g.fillRect(0, 0, S, S);
  const ink = side === 1 ? RED_INK : BLACK_INK;
  // ring mask
  const rm = document.createElement('canvas'); rm.width = rm.height = S;
  const rmg = rm.getContext('2d');
  const r2 = R * 0.83;
  rmg.strokeStyle = '#fff'; rmg.lineWidth = R * 0.045; rmg.beginPath(); rmg.arc(R, R, r2, 0, 6.2832); rmg.stroke();
  // glyph mask
  const m = document.createElement('canvas'); m.width = m.height = S;
  const mg = m.getContext('2d');
  mg.strokeStyle = '#fff'; mg.fillStyle = '#fff';
  const ch = CHARS[side][typ];
  mg.textAlign = 'center'; mg.textBaseline = 'middle';
  let fsz = R * PF.size;
  mg.font = `${fsz}px ${KAI}`;
  const mt = mg.measureText(ch);
  const gw = (mt.actualBoundingBoxLeft + mt.actualBoundingBoxRight) || fsz, gh = ((mt.actualBoundingBoxAscent + mt.actualBoundingBoxDescent) || fsz) * stretch;
  const inner = r2 - R * 0.07;
  const k = Math.min(1.7, (inner * 2.6) / Math.hypot(gw, gh), (inner * 1.92) / gh, (inner * 1.66) / gw);
  fsz *= k; mg.font = `${fsz}px ${KAI}`;
  const mt2 = mg.measureText(ch);
  const yOff = ((mt2.actualBoundingBoxAscent || 0) - (mt2.actualBoundingBoxDescent || 0)) / 2;
  mg.save(); mg.translate(R, R); mg.scale(1, stretch);
  mg.lineJoin = 'round'; mg.lineWidth = R * PF.bold * 0.8; mg.strokeStyle = '#fff';
  mg.fillText(ch, 0, yOff); if (PF.bold > 0) mg.strokeText(ch, 0, yOff);
  mg.restore();
  engrave(g, rm, side === 1 ? 'rgba(176,24,16,0.85)' : 'rgba(40,30,22,0.85)', R * 0.012, 0.03, 3);
  engrave(g, m, ink, R * 0.014, 0.05, typ * 7 + side);
  const bc = document.createElement('canvas'); bc.width = bc.height = S / 2;
  const b = bc.getContext('2d');
  b.fillStyle = '#fff'; b.fillRect(0, 0, S / 2, S / 2);
  b.filter = 'blur(0.6px)';
  b.drawImage(tinted(m, '#000'), 0, 0, S / 2, S / 2);
  b.drawImage(tinted(rm, '#000'), 0, 0, S / 2, S / 2);
  return { map: texFrom(c, renderer), bump: texFrom(bc, renderer, false) };
}

function radialTexture(renderer, inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  rg.addColorStop(0, inner); rg.addColorStop(0.55, inner); rg.addColorStop(1, outer);
  g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
function easeInOut2(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
function easeOutBack(t) { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }

export class Board3D {
  constructor(container, opts = {}) {
    this.container = container;
    this.onPick = opts.onPick || (() => {});
    this.onFit = opts.onFit || null;
    this.slackUse = opts.slack;
    this.onLayout = opts.onLayout || null;
    const mobile = Math.min(screen.width, screen.height) < 700;
    this.mobile = mobile;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.preserve });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 2.5 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.84;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.className = 'gl';
    container.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    const th0 = THEMES[opts.theme] || THEMES.jjwood;
    this.themeId = THEMES[opts.theme] ? opts.theme : 'jjwood';
    this.bgId = BACKGROUNDS[opts.bg] ? opts.bg : 'darkwood';
    const bg0 = BACKGROUNDS[this.bgId];
    scene.background = new THREE.Color(bg0.bg);
    scene.fog = new THREE.Fog(bg0.bg, 20, 38);
    this.scene = scene;
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.5;

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.5, 80);
    this.view = { az: 0, azTarget: 0, tilt: opts.tilt || 'persp' };

    // lights: photographic warm key (upper-left, in front), soft sky fill, cool-warm rim from behind
    const hemi = new THREE.HemisphereLight(0xffefd4, 0x3a1c0c, 0.48);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffe0b0, 1.48);
    key.position.set(-9, 12, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
    const sc = key.shadow.camera; sc.left = -7.5; sc.right = 7.5; sc.top = 8; sc.bottom = -8; sc.near = 4; sc.far = 32;
    key.shadow.bias = -0.0005; key.shadow.normalBias = 0.025;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xffd0a0, 0.5);
    rim.position.set(5, 5, -10);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(0xffe0c0, 0.26);
    fill.position.set(8, 6, 8);
    scene.add(fill);

    // table + a soft pool of light around the board (edges fall off into shadow)
    const tableMat = new THREE.MeshStandardMaterial({ map: tableTexture(renderer, bg0), roughness: 0.55, metalness: 0 });
    this.tableMat = tableMat;
    const table = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), tableMat);
    table.rotation.x = -Math.PI / 2; table.position.y = -0.12; table.receiveShadow = true;
    scene.add(table);
    const pc = document.createElement('canvas'); pc.width = pc.height = 256;
    const drawPool = (rgb) => { const q = rgb.join(','), g = pc.getContext('2d'), rg = g.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.clearRect(0, 0, 256, 256);
      rg.addColorStop(0, `rgba(${q},0)`); rg.addColorStop(0.075, `rgba(${q},0)`); rg.addColorStop(0.16, `rgba(${q},0.55)`); rg.addColorStop(0.3, `rgba(${q},0.85)`); rg.addColorStop(1, `rgba(${q},0.92)`);
      g.fillStyle = rg; g.fillRect(0, 0, 256, 256); };
    drawPool(bg0.pool);
    const poolTex = new THREE.CanvasTexture(pc); poolTex.colorSpace = THREE.SRGBColorSpace;
    this._drawPool = drawPool; this.poolTex = poolTex;
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, fog: false }));
    pool.position.y = -0.115; scene.add(pool);

    // board slab (rosewood sides) + dark plinth
    const bt = boardTextures(renderer, mobile ? 2048 : 2560, th0);
    this._texSize = mobile ? 2048 : 2560;
    const sideTex = texFrom(th0.side(512, 128, 3), renderer);
    const slabMat = new THREE.MeshPhysicalMaterial({ map: sideTex, roughness: 0.5, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.3 });
    const slab = new THREE.Mesh(new RoundedBoxGeometry(BW, BT - 0.06, BD, 5, 0.08), slabMat);
    slab.position.y = 0.06 + (BT - 0.06) / 2;
    slab.castShadow = true; slab.receiveShadow = true;
    scene.add(slab);
    const plinth = new THREE.Mesh(new RoundedBoxGeometry(BW - 0.3, 0.2, BD - 0.3, 3, 0.05), new THREE.MeshStandardMaterial({ color: bg0.plinth, roughness: 0.6 }));
    this.plinthMat = plinth.material;
    plinth.position.y = -0.12 + 0.1; plinth.castShadow = true;
    scene.add(plinth);
    const topMat = new THREE.MeshStandardMaterial({ map: bt.map, color: 0xffffff, bumpMap: bt.bump, bumpScale: th0.bump, roughness: th0.rough, metalness: 0 });
    this.topMat = topMat; this.slabMat = slabMat;
    const top = new THREE.Mesh(new THREE.PlaneGeometry(BW - 0.12, BD - 0.12), topMat);
    top.rotation.x = -Math.PI / 2; top.position.y = TOP + 0.001; top.receiveShadow = true;
    scene.add(top);
    this.boardTop = top;
    // raised, polished rosewood frame with an inner groove
    const frameTex = texFrom(th0.frame(1024, 64, 9), renderer);
    frameTex.wrapS = frameTex.wrapT = THREE.RepeatWrapping;
    const frameMat = new THREE.MeshPhysicalMaterial({ map: frameTex, roughness: 0.45, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.3 });
    const grooveMat = new THREE.MeshStandardMaterial({ color: bg0.groove, roughness: 0.8 });
    this.frameMat = frameMat; this.grooveMat = grooveMat;
    const FW = 0.2, FH = 0.05;
    const bars = [[0, -(BD / 2 - FW / 2), BW, FW], [0, BD / 2 - FW / 2, BW, FW], [-(BW / 2 - FW / 2), 0, FW, BD - 2 * FW], [BW / 2 - FW / 2, 0, FW, BD - 2 * FW]];
    bars.forEach(([x, z, w, d]) => {
      const f = new THREE.Mesh(new RoundedBoxGeometry(w, FH * 2, d, 3, 0.05), frameMat);
      f.position.set(x, TOP, z); f.castShadow = true; f.receiveShadow = true; scene.add(f);
    });
    // groove: thin dark channel just inside the frame
    const GW = 0.025;
    [[0, -(BD / 2 - FW - GW / 2), BW - 2 * FW, GW], [0, BD / 2 - FW - GW / 2, BW - 2 * FW, GW], [-(BW / 2 - FW - GW / 2), 0, GW, BD - 2 * FW], [BW / 2 - FW - GW / 2, 0, GW, BD - 2 * FW]].forEach(([x, z, w, d]) => {
      const gm = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), grooveMat);
      gm.position.set(x, TOP + 0.003, z); gm.receiveShadow = true; scene.add(gm);
    });

    // shared piece geometry: lathe body (side + bevels), separate textured cap
    const prof = [];
    const r = PR, h = PH, bev = 0.055;
    prof.push(new THREE.Vector2(0, 0));
    prof.push(new THREE.Vector2(r - 0.035, 0));
    for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + (i / 6) * Math.PI / 2; prof.push(new THREE.Vector2(r - 0.035 + Math.cos(a) * 0.035, 0.035 + Math.sin(a) * 0.035)); }
    prof.push(new THREE.Vector2(r, h - bev));
    for (let i = 1; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; prof.push(new THREE.Vector2(r - bev + Math.cos(a) * bev, h - bev + Math.sin(a) * bev)); }
    prof.push(new THREE.Vector2(r - bev - 0.005, h));
    this.capR = r - bev - 0.004;
    this.bodyGeo = new THREE.LatheGeometry(prof, 56);
    { const pos = this.bodyGeo.attributes.position, uv = this.bodyGeo.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setY(i, pos.getY(i) / h);   // v follows height, so the side texture maps evenly
      uv.needsUpdate = true; }
    this.capGeo = new THREE.CircleGeometry(this.capR, 56);
    this.capGeo.rotateX(-Math.PI / 2);
    const bodyWood = woodCanvas(512, 64, { light: [232, 206, 160], dark: [196, 160, 108], rings: 4, turb: 2, seed: 41, sx: 0.02, sy: 0.4 });
    { const g = bodyWood.getContext('2d'), lg = g.createLinearGradient(0, 0, 0, 64);
      // canvas top = lathe top (bevel): light catch, a thin dark chamfer line, darker toward the base
      lg.addColorStop(0, 'rgba(255,240,210,0.25)'); lg.addColorStop(0.12, 'rgba(255,240,210,0)'); lg.addColorStop(0.2, 'rgba(90,45,10,0.35)'); lg.addColorStop(0.26, 'rgba(90,45,10,0)');
      lg.addColorStop(0.75, 'rgba(110,56,14,0.10)'); lg.addColorStop(1, 'rgba(90,44,10,0.35)');
      g.fillStyle = lg; g.fillRect(0, 0, 512, 64); }
    const bodyTex = texFrom(bodyWood, renderer);
    this.bodyMat = new THREE.MeshPhysicalMaterial({ map: bodyTex, color: 0xffffff, roughness: 0.45, metalness: 0, clearcoat: 0.3, clearcoatRoughness: 0.3 });
    this.capMats = {};
    this.texSize = mobile ? 256 : 512;
    if ((window.devicePixelRatio || 1) >= 2) this.texSize = 512;

    // contact shadow decal
    this.aoTex = radialTexture(renderer, 'rgba(18,7,0,0.78)', 'rgba(18,7,0,0)');
    this.aoGeo = new THREE.PlaneGeometry(PR * 2.55, PR * 2.55); this.aoGeo.rotateX(-Math.PI / 2);
    this.aoMat = new THREE.MeshBasicMaterial({ map: this.aoTex, transparent: true, depthWrite: false });

    // markers
    this.markGroup = new THREE.Group(); scene.add(this.markGroup);
    this.dotGeo = new THREE.CircleGeometry(0.13, 32); this.dotGeo.rotateX(-Math.PI / 2);
    this.dotMat = new THREE.MeshBasicMaterial({ color: th0.dot, transparent: true, opacity: 0.82, depthWrite: false });
    // faint copy drawn through stones so a destination hidden behind a tall stone still shows
    this.dotGhost = new THREE.MeshBasicMaterial({ color: 0x2fd35a, transparent: true, opacity: 0.38, depthWrite: false, depthTest: false });
    this.dotRim = new THREE.MeshBasicMaterial({ color: 0xf6ffe8, transparent: true, opacity: 0.55, depthWrite: false });
    this.ringGeo = new THREE.RingGeometry(PR + 0.02, PR + 0.13, 48);
    this.lastGeo = new THREE.RingGeometry(PR + 0.02, PR + 0.12, 48); this.lastGeo.rotateX(-Math.PI / 2); this.ringGeo.rotateX(-Math.PI / 2);
    this.capRingMat = new THREE.MeshBasicMaterial({ color: 0xff5a18, transparent: true, opacity: 0.95, depthWrite: false });
    this.freeRingMat = new THREE.MeshBasicMaterial({ color: 0x1ee86a, transparent: true, opacity: 0.96, depthWrite: false });
    this.rootedRingMat = new THREE.MeshBasicMaterial({ color: 0xff5a18, transparent: true, opacity: 0.96, depthWrite: false });
    this.freeGlowTex = radialTexture(renderer, 'rgba(30,255,110,0.72)', 'rgba(30,255,110,0)');
    this.rootedGlowTex = radialTexture(renderer, 'rgba(255,90,20,0.48)', 'rgba(255,90,20,0)');
    this.capGlowGeo = new THREE.PlaneGeometry(PR * 2.85, PR * 2.85); this.capGlowGeo.rotateX(-Math.PI / 2);
    this.freeGlowMat = new THREE.MeshBasicMaterial({ map: this.freeGlowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.rootedGlowMat = new THREE.MeshBasicMaterial({ map: this.rootedGlowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    this.lastRingMat = new THREE.MeshBasicMaterial({ color: 0xffb020, transparent: true, opacity: 0.95, depthWrite: false });
    this.fromGeo = new THREE.RingGeometry(0.2, 0.28, 40); this.fromGeo.rotateX(-Math.PI / 2);
    // 竞技版 last-move marks: red corner brackets around the piece that just moved, a dotted ring where it came from
    { const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
      g.strokeStyle = '#ff3a26'; g.lineWidth = S * 0.05; g.lineCap = 'round'; g.shadowColor = 'rgba(255,60,30,0.9)'; g.shadowBlur = S * 0.03;
      const a = S * 0.08, L = S * 0.22;
      [[a, a, 1, 1], [S - a, a, -1, 1], [a, S - a, 1, -1], [S - a, S - a, -1, -1]].forEach(([x, y, dx, dy]) => { g.beginPath(); g.moveTo(x + dx * L, y); g.lineTo(x, y); g.lineTo(x, y + dy * L); g.stroke(); });
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      this.bracketMat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false });
      this.bracketGeo = new THREE.PlaneGeometry(1.08, 1.08).rotateX(-Math.PI / 2);
      const c2 = document.createElement('canvas'); c2.width = c2.height = 128; const h = c2.getContext('2d');
      h.fillStyle = 'rgba(255,58,38,0.95)';
      for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI * 2; h.beginPath(); h.arc(64 + Math.cos(an) * 40, 64 + Math.sin(an) * 40, 6.5, 0, 6.283); h.fill(); }
      h.beginPath(); h.arc(64, 64, 9, 0, 6.283); h.fill();
      const t2 = new THREE.CanvasTexture(c2); t2.colorSpace = THREE.SRGBColorSpace;
      this.fromDotMat = new THREE.MeshBasicMaterial({ map: t2, transparent: true, depthWrite: false });
      this.fromDotGeo = new THREE.PlaneGeometry(0.62, 0.62).rotateX(-Math.PI / 2); }
    this.glowTex = radialTexture(renderer, 'rgba(255,40,20,0.85)', 'rgba(255,40,20,0)');
    this.selTex = radialTexture(renderer, 'rgba(255,200,80,0.8)', 'rgba(255,200,80,0)');
    this.glowGeo = new THREE.PlaneGeometry(PR * 3.2, PR * 3.2); this.glowGeo.rotateX(-Math.PI / 2);
    this.checkGlow = new THREE.Mesh(this.glowGeo, new THREE.MeshBasicMaterial({ map: this.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.checkGlow.visible = false; scene.add(this.checkGlow);
    this.selGlow = new THREE.Mesh(this.glowGeo, new THREE.MeshBasicMaterial({ map: this.selTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.selGlow.visible = false; scene.add(this.selGlow);
    // effects / hint arrow / file numbers / threat dots
    this.fxGroup = new THREE.Group(); scene.add(this.fxGroup);
    this.hintGroup = new THREE.Group(); scene.add(this.hintGroup);
    this.rulerGroup = new THREE.Group(); scene.add(this.rulerGroup);
    this.threatMat = new THREE.MeshBasicMaterial({ color: 0xff2414, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    this.threatRimMat = new THREE.MeshBasicMaterial({ color: 0xfff2e0, depthWrite: false });
    this.threatGeo = new THREE.CircleGeometry(0.11, 24).rotateX(-Math.PI / 2);
    this.threatRimGeo = new THREE.CircleGeometry(0.15, 24).rotateX(-Math.PI / 2);
    this.chipGeo = new THREE.BoxGeometry(0.26, 0.1, 0.18);
    this.chipMat = new THREE.MeshStandardMaterial({ color: 0xffd27a, roughness: 0.5, emissive: 0x7a4000 });
    this.chipMat2 = new THREE.MeshStandardMaterial({ color: 0xc8301f, roughness: 0.6, emissive: 0x400800 });
    this.shake = null;
    this.fx = true;
    this._buildRuler();

    this.pieces = new Map();   // sq -> {group, p}
    this.tweens = [];
    this.slow = 1;   // test hook: >1 slows animations for frame captures
    this.dirty = true;
    this.raycaster = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -TOP);

    this._bindPointer();
    this._prewarm();
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(container);
    this.resize();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  // compile every material the capture/hint effects use up front, so the first capture doesn't hitch
  _prewarm() {
    const tmp = new THREE.Group(); tmp.position.set(0, -50, 0);
    const p = this.makePiece(8 + 5);
    p.traverse(o => { if (o.material) { const m = o.material.clone(); m.transparent = true; o.material = m; } });
    tmp.add(p, this.makePiece(16 + 5));
    tmp.add(new THREE.Mesh(this.chipGeo, this.chipMat), new THREE.Mesh(this.chipGeo, this.chipMat2));
    tmp.add(new THREE.Mesh(new THREE.RingGeometry(0.4, 0.62, 8), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    const c = document.createElement('canvas'); c.width = c.height = 4;
    tmp.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    tmp.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false })));
    this.scene.add(tmp);
    try { this.renderer.compile(this.scene, this.camera); } catch (e) {}
    this.scene.remove(tmp);
  }

  capStretch() { return this.view.tilt === "top" ? 1 : 1.15; }
  capMat(p) {
    const key = p + ':' + this.capStretch();
    if (!this.capMats[key]) {
      const t = pieceTopTexture(this.renderer, sideOf(p), typeOf(p), this.texSize, this.capStretch());
      this.capMats[key] = new THREE.MeshPhysicalMaterial({ map: t.map, bumpMap: t.bump, bumpScale: 1.8, roughness: 0.45, metalness: 0, clearcoat: 0.2, clearcoatRoughness: 0.3 });
    }
    return this.capMats[key];
  }

  makePiece(p) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(this.bodyGeo, this.bodyMat);
    body.castShadow = true; body.receiveShadow = true;
    const cap = new THREE.Mesh(this.capGeo, this.capMat(p));
    cap.position.y = PH + 0.0005; cap.receiveShadow = true;
    // random slight rotation so the grain differs, but keep text upright for its owner
    g.add(body); g.add(cap);
    const ao = new THREE.Mesh(this.aoGeo, this.aoMat); ao.position.y = 0.004; ao.renderOrder = 1;
    g.add(ao);
    g.userData = { p, ao, body, cap, lift: 0 };
    return g;
  }

  orientPiece(g) {
    // characters face their owner's side? Real sets: every piece reads upright for its owner.
    // We make them readable for whoever is at the near side of the camera.
    g.rotation.y = this.view.azTarget;
  }

  // Sync meshes to a board array without animation.
  sync(board) {
    for (const [sq, obj] of this.pieces) {
      if (board[sq] !== obj.userData.p) { this.scene.remove(obj); this.pieces.delete(sq); }
    }
    for (let sq = 0; sq < 90; sq++) {
      const p = board[sq];
      if (!p || this.pieces.has(sq)) continue;
      const g = this.makePiece(p);
      g.position.copy(sqToWorld(sq));
      this.orientPiece(g);
      this.scene.add(g); this.pieces.set(sq, g);
    }
    for (const g of this.pieces.values()) { g.position.y = TOP; g.userData.lift = 0; }
    this.dirty = true;
  }

  // Animate a move already decided by the rules engine; captured piece is knocked off the board.
  // o: { onHit(): attacker touches the victim, onLand(): piece lands, fx: capture effects }
  // Capture styles per piece: 车 dashes in low and fast, 炮 leaps high over the screen, 马 hops.
  animateMove(from, to, dur = 340, o = {}) {
    const g = this.pieces.get(from);
    if (!g) return Promise.resolve();
    const victim = this.pieces.get(to);
    this.pieces.delete(from);
    this.pieces.set(to, g);
    const a = g.position.clone(); a.y = TOP + (g.userData.lift || 0);
    const b = sqToWorld(to);
    const dist = a.distanceTo(b);
    const typ = typeOf(g.userData.p);
    const fx = o.fx !== false && this.fx;
    let hgt = 0.1 + Math.min(0.16, dist * 0.03), d = 180 + dist * 14, easeF = easeInOut2, hitAt = 0.72;
    if (victim && fx) {
      if (typ === 5) { hgt = 0.12; d = 260 + dist * 22; easeF = (k) => k * k * (2.2 - 1.2 * k); hitAt = 0.82; }      // 车: dash
      else if (typ === 6) { hgt = 1.5 + Math.min(0.8, dist * 0.1); d = 520 + dist * 20; hitAt = 0.86; }              // 炮: leap
      else if (typ === 4) { hgt = 0.75; d = 380; }                                                                     // 马: hop
    }
    g.userData.lift = 0;
    let landed = false;
    return new Promise(res => {
      this.tweens.push({ t0: this._now(), dur: d, step: (k) => {
        const e = easeF(k);
        // 落子 sound: fire ~12 ms before contact so audio output latency lands it on the touch
        if (!landed && !victim && k * d >= d - 12) { landed = true; if (o.onLand) o.onLand(); }
        g.position.lerpVectors(a, b, e);
        g.position.y = TOP + (a.y - TOP) * (1 - e) + Math.sin(Math.PI * e) * hgt;
        // 车 leans into the dash, 炮 spins a little in the air
        if (victim && fx && typ === 5) g.rotation.x = Math.sin(Math.PI * k) * 0.25 * Math.sign(b.z - a.z || 1);
        g.userData.ao.material = this.aoMat;
        g.userData.ao.position.y = 0.004 - (g.position.y - TOP);
        g.userData.ao.scale.setScalar(1 + (g.position.y - TOP) * 0.8);
        if (victim && k > hitAt && !victim.userData.hit) {
          victim.userData.hit = true; this._lastHitT = this._now(); this._knock(victim, b, a);
          if (o.onHit) o.onHit();
          if (fx) { this._burst(b); this.shakeCam(typ === 6 ? 0.09 : 0.06, 260); }
        }
      }, done: () => {
        g.position.copy(b); g.rotation.x = 0; g.userData.ao.position.y = 0.004; g.userData.ao.scale.setScalar(1);
        if (!landed) { landed = true; if (o.onLand) o.onLand(); }
        // tiny physical settle: a quick squash and a 1-2 mm rebound
        const heavy = !!victim;
        this.tweens.push({ t0: this._now(), dur: heavy ? 200 : 150, step: (k) => {
          const sq = Math.sin(Math.PI * Math.min(1, k * 1.6)) * (heavy ? 0.07 : 0.045) * (1 - k);
          g.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
          g.position.y = TOP + Math.max(0, Math.sin(Math.PI * Math.max(0, k - 0.45) / 0.55)) * (heavy ? 0.035 : 0.02);
        }, done: () => { g.scale.set(1, 1, 1); g.position.y = TOP; } });
        res();
      } });
      this.dirty = true;
    });
  }

  // capture burst: wood chips + a shock ring
  _burst(at) {
    const chips = [];
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(this.chipGeo, i % 3 ? this.chipMat : this.chipMat2);
      m.scale.setScalar(0.7 + Math.random() * 0.6);
      const ang = (i / 18) * Math.PI * 2 + Math.random() * 0.3, sp = 1.4 + Math.random() * 1.3;
      m.position.set(at.x, TOP + PH * 0.6, at.z);
      // spray biased toward the viewer so the chips cross the board on screen (never hide behind the far plate)
      const tz = Math.cos(this.view.az), tx = Math.sin(this.view.az);
      m.userData.v = new THREE.Vector3(Math.cos(ang) * sp + tx * 1.6, 3.6 + Math.random() * 1.6, Math.sin(ang) * sp + tz * 1.6);
      m.userData.r = new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9);
      this.fxGroup.add(m); chips.push(m);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.62, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending }));
    ring.position.set(at.x, TOP + 0.01, at.z); this.fxGroup.add(ring);
    if (!this.flashTex) {
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
      const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.35, 'rgba(255,180,60,.8)'); gr.addColorStop(1, 'rgba(255,90,0,0)');
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64); this.flashTex = new THREE.CanvasTexture(c);
    }
    const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    flash.position.set(at.x, TOP + PH + 0.3, at.z); flash.scale.setScalar(0.5); this.fxGroup.add(flash);
    let last = 0;
    this.tweens.push({ t0: this._now(), dur: 900, step: (k) => {
      const dt = Math.max(0, k - last) * 0.9; last = k;
      chips.forEach(m => {
        m.userData.v.y -= 7.5 * dt;
        m.position.addScaledVector(m.userData.v, dt);
        if (m.position.y < TOP + 0.02) { m.position.y = TOP + 0.02; m.userData.v.multiplyScalar(0.4); m.userData.v.y = Math.abs(m.userData.v.y) * 0.3; }
        m.rotation.x += m.userData.r.x * dt; m.rotation.y += m.userData.r.y * dt;
        if (k > 0.7) m.scale.multiplyScalar(0.9);
      });
      ring.scale.setScalar(1 + k * 2.2); ring.material.opacity = 0.9 * (1 - k);
      flash.scale.setScalar(0.5 + 2.6 * Math.min(1, k * 3)); flash.material.opacity = Math.max(0, 1 - k * 1.6);
    }, done: () => { chips.forEach(m => this.fxGroup.remove(m)); this.fxGroup.remove(ring); this.fxGroup.remove(flash); flash.material.dispose(); ring.geometry.dispose(); ring.material.dispose(); } });
  }

  // expanding rings on a square (将军 shock wave)
  pulseAt(sq, color = 0xff3020, n = 2) {
    if (!this.fx) return;
    const v = sqToWorld(sq);
    for (let i = 0; i < n; i++) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.52, 48).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      ring.position.set(v.x, TOP + 0.012, v.z); this.fxGroup.add(ring);
      const t0 = this._now() + i * 220;
      this.tweens.push({ t0, dur: 800, step: (k) => { ring.scale.setScalar(1 + k * 3); ring.material.opacity = k <= 0 ? 0 : 0.95 * (1 - k); },
        done: () => { this.fxGroup.remove(ring); ring.geometry.dispose(); ring.material.dispose(); } });
    }
    this.dirty = true;
  }

  shakeCam(amp = 0.06, ms = 260) { if (this.fx) { this.shake = { amp, t0: this._now(), ms }; this.dirty = true; } }

  // 提示: a thick gold arrow arcing over the stones (reads in 立体 even for 1-square moves),
  // a pulsing ring on the target and a bobbing pin above it. Drawn on top of everything.
  setHint(from, to) {
    const key = from + ':' + to + ':' + this.view.tilt + ':' + this.view.azTarget;
    if (this._hintKey === key && this.hintMat) return;
    this.clearHint();
    if (from < 0 || to < 0) return;
    this._hintKey = key;
    const a = sqToWorld(from), b = sqToWorld(to);
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    const y0 = TOP + PH + 0.12;
    const top = this.view.tilt === 'top';
    const lift = top ? 0.05 : (L < 1.6 ? 0.75 : 0.5 + 0.03 * Math.min(L, 5));
    const p0 = new THREE.Vector3(a.x, y0, a.z), p2 = new THREE.Vector3(b.x, y0 + 0.05, b.z);
    const p1 = new THREE.Vector3((a.x + b.x) / 2, y0 + lift, (a.z + b.z) / 2);
    const dir = new THREE.Vector3().subVectors(p2, p0).normalize();
    // stop the shaft before the head
    const headLen = 0.62, headR = 0.38, tubeR = 0.13;
    const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
    const pts = curve.getSpacedPoints(40);
    let cut = pts.length - 1, acc = 0;
    while (cut > 1 && acc < headLen * 0.85) { acc += pts[cut].distanceTo(pts[cut - 1]); cut--; }
    const shaftCurve = new THREE.CatmullRomCurve3(pts.slice(0, cut + 1));
    const tip = pts[pts.length - 1], base = pts[cut];
    const tdir = new THREE.Vector3().subVectors(tip, base).normalize();
    const mk = (color, grow, order) => {
      const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1, depthTest: false, depthWrite: false });
      const shaft = new THREE.Mesh(new THREE.TubeGeometry(shaftCurve, 32, tubeR + grow, 10, false), m);
      // flat arrow head, turned toward the camera every frame (see _loop)
      const g = grow * 2.2, sh = new THREE.Shape();
      sh.moveTo(0, headLen + g); sh.lineTo(-(headR + g), -g * 0.6); sh.lineTo(headR + g, -g * 0.6); sh.closePath();
      const head = new THREE.Mesh(new THREE.ShapeGeometry(sh), m);
      head.material.side = THREE.DoubleSide;
      head.position.copy(base);
      this.hintHeads.push(head);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(tubeR + grow, 12, 8), m); cap.position.copy(p0);
      [shaft, head, cap].forEach(o => { o.renderOrder = order; this.hintGroup.add(o); });
      return m;
    };
    this.hintHeads = []; this.hintTip = { base: base.clone(), dir: tdir.clone() };
    mk(0x3a1400, 0.045, 40);            // dark outline
    const gold = mk(0xffc928, 0, 41);
    // pulsing target ring (on top of everything) + pin above the target
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x3cff6e, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.66, 48).rotateX(-Math.PI / 2), ringMat);
    ring.position.set(b.x, TOP + PH + 0.02, b.z); ring.renderOrder = 39; this.hintGroup.add(ring);
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.66, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffc928, transparent: true, opacity: 0.9, depthWrite: false }));
    ring2.position.set(a.x, TOP + 0.01, a.z); this.hintGroup.add(ring2);
    const pinMat = new THREE.MeshBasicMaterial({ color: 0x3cff6e, depthTest: false, depthWrite: false, transparent: true });
    const pinO = new THREE.MeshBasicMaterial({ color: 0x0a3a14, depthTest: false, depthWrite: false, transparent: true });
    const pin = new THREE.Group();
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.66, 16), pinO); c1.rotation.x = Math.PI; c1.renderOrder = 42; c1.scale.setScalar(1.18);
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.66, 16), pinMat); c2.rotation.x = Math.PI; c2.renderOrder = 43;
    pin.add(c1); pin.add(c2); pin.position.set(b.x, TOP + PH + (top ? 0.4 : 1.0), b.z);
    if (!top) this.hintGroup.add(pin);
    this.hintMat = gold; this.hintRing = ring; this.hintRingMat = ringMat; this.hintPin = top ? null : pin; this.hintPinY = pin.position.y;
    this.hintT0 = this._now();
    this.dirty = true;
  }
  clearHint() {
    this._hintKey = null;
    if (!this.hintGroup.children.length) return;
    this.hintGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    this.hintGroup.clear(); this.hintMat = null; this.hintHeads = null; this.hintRing = null; this.hintPin = null; this.dirty = true;
  }

  // 刻度线: file numbers along both edges (red: 九…一 from red's left, black: 1…9 from red's left)
  _buildRuler() {
    const RED_N = ['九', '八', '七', '六', '五', '四', '三', '二', '一'];
    const th = THEMES[this.themeId] || THEMES.jjwood;
    const mk = (txt, color) => {
      const c = document.createElement('canvas'); c.width = c.height = 96;
      const g = c.getContext('2d');
      g.font = (/[0-9]/.test(txt) ? '700 70px Georgia,serif' : '700 72px ' + KAI);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
      g.shadowColor = th.rulerCatch; g.shadowBlur = 0; g.shadowOffsetX = 2; g.shadowOffsetY = 2;
      g.save(); g.translate(48, 50); g.scale(1, 1.22); g.fillText(txt, 0, 2); g.restore();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.28).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.92, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      return m;
    };
    for (let x = 0; x < 9; x++) {
      const r = mk(RED_N[x], th.ruler); r.position.set(x - 4, TOP + 0.003, BD / 2 - FW_ - 0.16); this.rulerGroup.add(r);
      const b = mk(String(x + 1), th.ruler); b.position.set(x - 4, TOP + 0.003, -(BD / 2 - FW_ - 0.16)); this.rulerGroup.add(b);
    }
  }
  // switch the board surface, frame, table and backdrop; safe at any time (pieces and markers are untouched)
  setTheme(id) {
    const th = THEMES[id]; if (!th || id === this.themeId) return;
    this.themeId = id;
    const R = this.renderer, old = [this.topMat.map, this.topMat.bumpMap, this.slabMat.map, this.frameMat.map];
    const bt = boardTextures(R, this._texSize, th);
    this.topMat.map = bt.map; this.topMat.bumpMap = bt.bump; this.topMat.bumpScale = th.bump; this.topMat.roughness = th.rough;
    this.slabMat.map = texFrom(th.side(512, 128, 3), R);
    const ft = texFrom(th.frame(1024, 64, 9), R); ft.wrapS = ft.wrapT = THREE.RepeatWrapping; this.frameMat.map = ft;
    [this.topMat, this.slabMat, this.frameMat].forEach(m => { m.needsUpdate = true; });
    this.dotMat.color.setHex(th.dot);
    old.forEach(t => { try { t && t.dispose(); } catch (e) {} });
    // file numbers
    const vis = this.rulerGroup.visible;
    this.rulerGroup.children.slice().forEach(m => { this.rulerGroup.remove(m); try { m.material.map.dispose(); m.material.dispose(); m.geometry.dispose(); } catch (e) {} });
    this._buildRuler(); this.rulerGroup.visible = vis;
    this.dirty = true;
  }
  setRuler(on) { this.rulerGroup.visible = !!on; this.dirty = true; }
  // v2: change only the table / backdrop (independent of the board theme)
  setBackground(id) {
    const b = BACKGROUNDS[id]; if (!b || id === this.bgId) return;
    this.bgId = id;
    const oldT = this.tableMat.map;
    this.tableMat.map = tableTexture(this.renderer, b); this.tableMat.needsUpdate = true;
    this.plinthMat.color.setHex(b.plinth); this.grooveMat.color.setHex(b.groove);
    this.scene.background.setHex(b.bg); this.scene.fog.color.setHex(b.bg);
    this._drawPool(b.pool); this.poolTex.needsUpdate = true;
    try { oldT && oldT.dispose(); } catch (e) {}
    this.dirty = true;
  }

  _knock(victim, at, fromPos) {
    const dir = new THREE.Vector3().subVectors(at, fromPos); dir.y = 0;
    if (dir.lengthSq() < 1e-6) dir.set(1, 0, 0);
    dir.normalize();
    const start = victim.position.clone();
    let dest = start.clone().addScaledVector(dir, 1.5); dest.y = TOP;
    // stay over the board: off the far/near edge -> knock it sideways toward the centre instead
    if (Math.abs(dest.z) > 4.7 || Math.abs(dest.x) > 4.4) {
      dir.set(-start.x, 0, -start.z).normalize();   // toward the middle of the board
      dest = start.clone().addScaledVector(dir, 1.5); dest.y = TOP;
    }
    const mats = [];
    victim.traverse(o => { if (o.material) { o.material = o.material.clone(); o.material.transparent = true; mats.push(o.material); } });
    victim.userData.ao.visible = false;
    const axis = new THREE.Vector3(dir.z, 0, -dir.x);
    const q0 = victim.quaternion.clone();
    this.tweens.push({ t0: this._now(), dur: 760, step: (k) => {
      const e = easeOut(k);
      victim.position.lerpVectors(start, dest, e);
      victim.position.y = TOP + Math.sin(Math.PI * Math.min(1, k * 1.1)) * 0.8;
      victim.quaternion.copy(q0).premultiply(new THREE.Quaternion().setFromAxisAngle(axis, e * 3.4));
      victim.scale.setScalar(1 - 0.2 * e);
      const op = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      mats.forEach(m => m.opacity = op);
    }, done: () => { this.scene.remove(victim); } });
  }

  setLift(sq) {
    for (const [s, g] of this.pieces) {
      const want = s === sq ? 0.2 : 0;
      if (g.userData.lift !== want) {
        const from = g.userData.lift || 0;
        g.userData.lift = want;
        this.tweens.push({ t0: this._now(), dur: want ? 160 : 130, step: (k) => {
          const y = from + (want - from) * (want ? easeOutBack(k) : easeOut(k));
          g.position.y = TOP + y;
          g.userData.ao.position.y = 0.004 - y;
          g.userData.ao.scale.setScalar(1 + y * 0.9);
          g.userData.ao.material.opacity = 1;
        }, done: () => {} });
      }
    }
    if (sq >= 0) { this.selGlow.position.copy(sqToWorld(sq)); this.selGlow.position.y = TOP + 0.003; this.selGlow.visible = true; }
    else this.selGlow.visible = false;
    this.dirty = true;
  }

  // markers: {dots:[sq], caps:[sq], lastFrom, lastTo, check: sq|-1}
  setMarkers(m) {
    const grp = this.markGroup;
    const capsFree = m.capsFree || [];
    const capsRooted = m.capsRooted || (m.caps || []);
    this.dotSet = new Set(m.dots || []); this.capSet = new Set(capsFree.concat(capsRooted));
    while (grp.children.length) grp.remove(grp.children[0]);
    (m.dots || []).forEach(sq => {
      const v = sqToWorld(sq);
      const rim = new THREE.Mesh(this.dotGeo, this.dotRim); rim.scale.setScalar(1.35); rim.position.set(v.x, TOP + 0.004, v.z); grp.add(rim);
      const d = new THREE.Mesh(this.dotGeo, this.dotMat); d.position.set(v.x, TOP + 0.006, v.z); grp.add(d);
      const gh = new THREE.Mesh(this.dotGeo, this.dotGhost); gh.position.set(v.x, TOP + 0.007, v.z); gh.renderOrder = 20; grp.add(gh);
    });
    const ringAt = (sq, ringMat, glowMat) => {
      const v = sqToWorld(sq);
      const glow = new THREE.Mesh(this.capGlowGeo, glowMat); glow.position.set(v.x, TOP + 0.004, v.z); grp.add(glow);
      const r = new THREE.Mesh(this.ringGeo, ringMat); r.position.set(v.x, TOP + 0.008, v.z); grp.add(r);
    };
    capsFree.forEach(sq => ringAt(sq, this.freeRingMat, this.freeGlowMat));
    capsRooted.forEach(sq => ringAt(sq, this.rootedRingMat, this.rootedGlowMat));
    if (m.lastTo >= 0) {
      const v = sqToWorld(m.lastTo);
      const r = new THREE.Mesh(this.bracketGeo, this.bracketMat); r.position.set(v.x, TOP + 0.005, v.z); grp.add(r);
    }
    if (m.lastFrom >= 0) {
      const v = sqToWorld(m.lastFrom);
      const r = new THREE.Mesh(this.fromDotGeo, this.fromDotMat); r.position.set(v.x, TOP + 0.005, v.z); grp.add(r);
    }
    const sg = Math.cos(this.view.azTarget) >= 0 ? 1 : -1;
    (m.threats || []).forEach(sq => {
      const v = sqToWorld(sq);
      const rim = new THREE.Mesh(this.threatRimGeo, this.threatRimMat); rim.position.set(v.x + 0.3 * sg, TOP + PH + 0.01, v.z - 0.3 * sg); rim.renderOrder = 5; grp.add(rim);
      const d = new THREE.Mesh(this.threatGeo, this.threatMat); d.position.set(v.x + 0.3 * sg, TOP + PH + 0.014, v.z - 0.3 * sg); d.renderOrder = 6; grp.add(d);
    });
    if (m.check >= 0) { const v = sqToWorld(m.check); this.checkGlow.position.set(v.x, TOP + 0.004, v.z); this.checkGlow.visible = true; }
    else this.checkGlow.visible = false;
    this.dirty = true;
  }

  // near side: 1 = red near (default), 2 = black near
  setNearSide(side, animate = true) {
    const target = side === 2 ? Math.PI : 0;
    if (target === this.view.azTarget) return;
    this.view.azTarget = target;
    const from = this.view.az;
    const rots = [...this.pieces.values()].map(g => [g, g.rotation.y]);
    if (!animate) { this.view.az = target; rots.forEach(([g]) => g.rotation.y = target); this._place(); this.dirty = true; return; }
    this.tweens.push({ t0: this._now(), dur: 750, step: (k) => {
      const e = ease(k);
      this.view.az = from + (target - from) * e;
      rots.forEach(([g, r0]) => g.rotation.y = r0 + (target - r0) * e);
      this._place();
    }, done: () => {} });
    this.dirty = true;
  }

  setTilt(t) {
    this.view.tilt = t;
    for (const g of this.pieces.values()) g.userData.cap.material = this.capMat(g.userData.p);
    this.resize();
  }

  resize() {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = w + 'px';
    this.renderer.domElement.style.height = h + 'px';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this._place();
    this.dirty = true;
  }

  // Camera: polar angle from vertical; fit board into view.
  _place() {
    const cam = this.camera;
    // phone-style layout (board area may be wider than tall after the app trims it)
    const portrait = window.innerHeight > window.innerWidth;
    const top = this.view.tilt === 'top';
    // 立体: ~57-60 degrees from vertical, like sitting at the table. 俯视: straight down.
    const ov = window.__cam || {};
    const polar = top ? 0.02 : (ov.polar || (portrait ? 0.45 : 0.62));
    if (portrait) {
      // fix the horizontal field of view so the framing depends only on the width
      const hfov = (top ? 40 : (ov.hfov || 28)) * Math.PI / 180;
      cam.fov = 2 * Math.atan(Math.tan(hfov / 2) / cam.aspect) * 180 / Math.PI;
    } else cam.fov = top ? 34 : (ov.fov || 30);
    const slackUse = ov.slack != null ? ov.slack : (this.slackUse != null ? this.slackUse : 0.55);
    cam.updateProjectionMatrix();
    const az = this.view.az;
    const sgn = Math.cos(az) >= 0 ? 1 : -1;     // near side z sign
    const pts = [];
    // all intersections + full near/far pieces must be on screen; the board rim may be cropped at the sides
    const hx = 4 + PR + 0.08, hzF = 4.5 + PR + 0.1, hzN = 4.5 + PR + 0.1;
    [[-hx, -hzF * sgn], [hx, -hzF * sgn], [-hx, hzN * sgn], [hx, hzN * sgn]].forEach(([x, z]) => { pts.push(new THREE.Vector3(x, TOP + PH + 0.3, z)); pts.push(new THREE.Vector3(x, TOP, z)); });
    // the file numbers (刻度线) along both edges must stay in view
    pts.push(new THREE.Vector3(0, TOP, (BD / 2 - 0.02)), new THREE.Vector3(0, TOP, -(BD / 2 - 0.02)));
    // the near board edge (its thickness) should be visible too
    pts.push(new THREE.Vector3(0, 0.0, (BD / 2 + 0.05) * sgn));
    const target = new THREE.Vector3(0, TOP, 0);
    const H = Math.max(1, this.container.clientHeight);
    const desktop = window.matchMedia('(min-width:820px) and (min-aspect-ratio:1/1)').matches;
    const reservePx = this.reserveY != null ? this.reserveY : 56;   // 竞技版: player blocks hug the board on every screen size
    void desktop;
    const yPad = Math.max(0.015, reservePx / H);          // fraction of the view reserved at each edge
    const yMax = 1 - 2 * yPad, yMin = -1 + 2 * yPad;      // NDC band the board must stay inside
    const mx = 0.985, my = Math.max(0.02, (yMax - yMin) / 2);
    const midY = (yMax + yMin) / 2;
    const fits = (dist, shift) => {
      const t = target.clone(); t.z += shift * Math.cos(az); t.x += shift * Math.sin(az);
      cam.position.set(t.x + Math.sin(az) * Math.sin(polar) * dist, t.y + Math.cos(polar) * dist, t.z + Math.cos(az) * Math.sin(polar) * dist);
      if (top) cam.up.set(-Math.sin(az), 0, -Math.cos(az)); else cam.up.set(0, 1, 0);
      cam.lookAt(t);
      cam.updateMatrixWorld();
      let minY = 9, maxY = -9, minX = 9, maxX = -9, okx = true;
      for (const p of pts) {
        const v = p.clone().project(cam);
        if (Math.abs(v.x) > mx || v.z > 1) okx = false;
        minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
        minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
      }
      return { ok: okx && maxY <= yMax + 1e-5 && minY >= yMin - 1e-5, minY, maxY, minX, maxX };
    };
    // find closest distance that fits, re-centering vertically in the reserved band
    const center = (dist) => {
      let s0 = -6, s1 = 6;
      for (let i = 0; i < 26; i++) { const m = (s0 + s1) / 2; const q = fits(dist, m); if ((q.maxY + q.minY) / 2 > midY) s1 = m; else s0 = m; }
      return (s0 + s1) / 2;
    };
    let lo = 3, hi = 80;
    for (let i = 0; i < 26; i++) { const mid = (lo + hi) / 2; if (fits(mid, center(mid)).ok) hi = mid; else lo = mid; }
    let shift = center(hi);
    // when there is vertical slack, sit the board low in the allowed band (table recedes above it)
    const r = fits(hi, shift);
    const slack = (yMax - yMin) - (r.maxY - r.minY);
    if (!top && slack > 0.02) {
      const want = yMin + 0.02;   // board bottom just above the reserved plate band
      let s0 = shift - 6, s1 = shift + 6;
      const dir = fits(hi, shift + 0.5).minY > fits(hi, shift).minY ? 1 : -1;   // which way moves the board up
      for (let i = 0; i < 26; i++) { const m = (s0 + s1) / 2; const q = fits(hi, m); if ((q.minY > want) === (dir > 0)) s1 = m; else s0 = m; }
      shift = (s0 + s1) / 2;
      // only use part of the slack so the board isn't glued to the bottom edge
      shift = this._lerp(center(hi), shift, slackUse);
    }
    const fin = fits(hi, shift);
    this._dist = hi;
    // report the height this view needs for the current width (app trims the board area to it).
    // Width-bound fit only, so the answer doesn't depend on the current height (no resize ping-pong).
    if (this.onFit && portrait) {
      let l2 = 3, h2 = 80, q = null;
      for (let i = 0; i < 26; i++) { const mid = (l2 + h2) / 2; const t = fits(mid, center(mid)); if (Math.abs(t.minX) <= mx && Math.abs(t.maxX) <= mx && t.maxY < 5) { h2 = mid; q = t; } else l2 = mid; }
      q = fits(h2, center(h2));
      const W = this.container.clientWidth, Hc = W / cam.aspect;
      const need = (q.maxY - q.minY) / 2 * Hc / my + 6;
      this.onFit(Math.ceil(need));
      this._lastNeed = need;
    } else if (this.onFit) this.onFit(0);
    // tell the app where the board sits on screen (player plates hug it)
    if (this.onLayout) {
      const H = this.container.clientHeight, W = this.container.clientWidth;
      let t = 1e9, b = -1e9, l = 1e9, r = -1e9;
      for (const [x, y, z] of [[-BW / 2, TOP, -BD / 2], [BW / 2, TOP, -BD / 2], [-BW / 2, TOP, BD / 2], [BW / 2, TOP, BD / 2], [-BW / 2, 0, BD / 2], [BW / 2, 0, BD / 2]]) {
        const v = new THREE.Vector3(x, y, z).project(cam);
        const px = (v.x + 1) / 2 * W, py = (1 - v.y) / 2 * H;
        t = Math.min(t, py); b = Math.max(b, py); l = Math.min(l, px); r = Math.max(r, px);
      }
      this.layout = { top: t, bottom: b, left: l, right: r, W, H };
      this.onLayout(this.layout);
    }
    this.scene.fog.near = hi + 3; this.scene.fog.far = hi + 22;
  }
  _lerp(a, b, t) { return a + (b - a) * t; }

  _bindPointer() {
    const el = this.renderer.domElement;
    let down = null;
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    el.addEventListener('pointerup', (e) => {
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      down = null;
      if (dx * dx + dy * dy > 18 * 18) return;
      const sq = this.pick(e.clientX, e.clientY);
      if (sq >= 0) this.onPick(sq);
    });
  }

  pick(cx, cy) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    // board-plane square under the finger
    let planeSq = -1, planeD = 9;
    const pt = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.plane, pt)) {
      const x = Math.round(pt.x + 4), row = Math.round(pt.z + 4.5), y = 9 - row;
      planeD = Math.hypot(pt.x - (x - 4), pt.z - (row - 4.5));
      if (x >= 0 && x <= 8 && y >= 0 && y <= 9 && planeD <= 0.62) planeSq = y * 9 + x;
    }
    const objs = [];
    for (const g of this.pieces.values()) { objs.push(g.userData.body, g.userData.cap); }
    const hits = this.raycaster.intersectObjects(objs, false);
    if (hits.length) {
      let hitSq = -1;
      for (const [sq, g] of this.pieces) if (g.userData.body === hits[0].object || g.userData.cap === hits[0].object) { hitSq = sq; break; }
      // a tall stone in front can overlap the empty move dot just behind it: when the finger is right on
      // a highlighted destination dot, that wins over the stone's top
      if (planeSq >= 0 && planeSq !== hitSq && planeD < 0.3 && this.dotSet && this.dotSet.has(planeSq) && !(this.capSet && this.capSet.has(hitSq))) return planeSq;
      if (hitSq >= 0) return hitSq;
    }
    return planeSq;
  }

  // screen position (css px, relative to canvas) of an intersection — used by tests
  screenOf(sq) {
    const v = sqToWorld(sq);
    const g = this.pieces.get(sq);
    v.y = g ? TOP + PH : TOP;      // a stone's top face, or the bare intersection
    v.project(this.camera);
    const rect = this.renderer.domElement.getBoundingClientRect();
    return { x: rect.left + (v.x + 1) / 2 * rect.width, y: rect.top + (1 - v.y) / 2 * rect.height };
  }

  // test hook: while paused, move the virtual clock forward in 16 ms steps
  advance(ms) {
    this.pause();
    for (let t = 0; t < ms; t += 16) { this._pausedTotal -= Math.min(16, ms - t); this._tick(this._now()); }
    this.dirty = true;
  }
  _tick(now) {
    if (this.tweens.length) {
      const list = this.tweens; this.tweens = [];
      const keep = [];
      for (const tw of list) {
        const k = Math.min(1, (now - tw.t0) / (tw.dur * this.slow));
        tw.step(Math.max(0, k));
        if (k >= 1) tw.done(); else keep.push(tw);
      }
      this.tweens = keep.concat(this.tweens);
      this.dirty = true;
    }
  }
  _loop() {
    requestAnimationFrame(this._loop);
    const now = this._now();
    if (this.tweens.length) {
      const list = this.tweens; this.tweens = [];
      const keep = [];
      for (const tw of list) {
        const k = Math.min(1, (now - tw.t0) / (tw.dur * this.slow));
        tw.step(Math.max(0, k));
        if (k >= 1) tw.done(); else keep.push(tw);
      }
      this.tweens = keep.concat(this.tweens);
      this.dirty = true;
    }
    if (this.checkGlow.visible) {
      this.checkGlow.material.opacity = 0.65 + 0.35 * Math.sin(now / 180);
      this.dirty = true;
    }
    if (this.hintMat) {
      const t = (now - this.hintT0) / 1000;
      this.hintMat.opacity = 0.85 + 0.15 * Math.sin(t * 6);
      if (this.hintRing) { const k = (t * 1.2) % 1; this.hintRing.scale.setScalar(0.8 + 0.5 * k); this.hintRingMat.opacity = 1 - 0.4 * k; }
      if (this.hintPin) this.hintPin.position.y = this.hintPinY + 0.18 * Math.abs(Math.sin(t * 4));
      if (this.hintHeads && this.hintHeads.length) {
        const cam = this.hintGroup.worldToLocal(this.camera.position.clone());
        const T = this.hintTip.dir, v = cam.sub(this.hintTip.base).normalize();
        const n = v.sub(T.clone().multiplyScalar(v.dot(T))); if (n.lengthSq() < 1e-6) n.set(0, 1, 0); n.normalize();
        const X = new THREE.Vector3().crossVectors(T, n);
        const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, T, n));
        this.hintHeads.forEach(h => h.quaternion.copy(q));
      }
      this.dirty = true;
    }
    if (!this.dirty && !this.shake) return;
    this.dirty = false;
    for (const l of this.rulerGroup.children) l.rotation.y = this.view.az;
    let off = null;
    if (this.shake) {
      const k = (now - this.shake.t0) / this.shake.ms;
      if (k >= 1) this.shake = null;
      else {
        const a = this.shake.amp * (1 - k);
        off = new THREE.Vector3((Math.random() - 0.5) * 2 * a, (Math.random() - 0.5) * a, (Math.random() - 0.5) * 2 * a);
        this.camera.position.add(off);
      }
    }
    this.renderer.render(this.scene, this.camera);
    if (off) this.camera.position.sub(off);
  }

  busy() { return this.tweens.length > 0; }
  _now() { return (this._pausedAt != null ? this._pausedAt : performance.now()) - (this._pausedTotal || 0); }
  pause() { if (this._pausedAt == null) { this._pausedAt = performance.now(); this._pausedTotal = this._pausedTotal || 0; } }
  resume() { if (this._pausedAt != null) { this._pausedTotal = (this._pausedTotal || 0) + performance.now() - this._pausedAt; this._pausedAt = null; this.dirty = true; } }
}

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch (e) { return false; }
}
