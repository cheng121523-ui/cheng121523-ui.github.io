// 3D方块 — renderer, effects, input and UI. Rules live in engine.js, sound in sfx.js.
import * as THREE from './vendor/three.module.min.js';
import { RoundedBoxGeometry } from './vendor/RoundedBoxGeometry.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { Game, SHAPES, BOX, TYPES, W, H, SPRINT_LINES, ULTRA_MS } from './engine.js';
import { Sfx } from './sfx.js';

const $ = id => document.getElementById(id);
if (!CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { r = Math.min(r || 0, w / 2, h / 2); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); };
const Q = new URLSearchParams(location.search);
const DEBUG = Q.has('debug') || Q.has('shot');
const sfx = new Sfx();
const COLORS = { I: 0x2fd8ff, O: 0xffd02e, T: 0xb25cff, S: 0x3fe06a, Z: 0xff4560, J: 0x3b78ff, L: 0xff9230 };
const ROW0 = 21; // world y of engine row 21 (bottom visible row is y=0)
const rowY = r => ROW0 - r;

// ------------------------------------------------------------------ settings
const SKEY = 't3d.settings.v1', BKEY = 't3d.best.v1';
const defaults = { view: '3d', sound: true, music: true, buttons: false, ghost: true, helped: false };
let S = Object.assign({}, defaults); try { Object.assign(S, JSON.parse(localStorage.getItem(SKEY) || '{}')); } catch (e) {}
let best = { marathon: 0, sprint: 0, ultra: 0 }; try { Object.assign(best, JSON.parse(localStorage.getItem(BKEY) || '{}')); } catch (e) {}
const saveS = () => { try { localStorage.setItem(SKEY, JSON.stringify(S)); } catch (e) {} };
const saveB = () => { try { localStorage.setItem(BKEY, JSON.stringify(best)); } catch (e) {} };
if (Q.get('view')) S.view = Q.get('view'); if (Q.has('buttons')) S.buttons = true;
sfx.sfxOn = S.sound; sfx.musicOn = S.music;

// ------------------------------------------------------------------ renderer
const canvas = $('gl');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', premultipliedAlpha: true });
} catch (e) { $('err').style.display = 'grid'; throw e; }
renderer.setClearColor(0x000000, 0); renderer.autoClear = false; renderer.info.autoReset = false;
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
let pr = Math.min(window.devicePixelRatio || 1, 2); if (Q.get('pr')) pr = +Q.get('pr');
renderer.setPixelRatio(pr);
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const scene = new THREE.Scene(); scene.environment = envTex; scene.environmentIntensity = 0.5;
scene.fog = new THREE.Fog(0x070b18, 80, 190);
const camera = new THREE.PerspectiveCamera(36, 1, 1, 300);
const pscene = new THREE.Scene(); pscene.environment = envTex; pscene.environmentIntensity = 0.9;
const pcam = new THREE.PerspectiveCamera(28, 1, 0.5, 100);

// ------------------------------------------------------------------ materials / geometry
function cubeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#e9edf5'; g.fillRect(0, 0, 128, 128);                       // bevel rim
  const rg = g.createRadialGradient(60, 52, 6, 64, 64, 80); rg.addColorStop(0, '#ffffff'); rg.addColorStop(1, '#cfd6e6');
  g.fillStyle = rg; const r = 14, x0 = 20, x1 = 108; g.beginPath(); g.roundRect(x0, x0, x1 - x0, x1 - x0, r); g.fill();
  g.strokeStyle = 'rgba(70,80,110,.55)'; g.lineWidth = 3; g.beginPath(); g.roundRect(x0, x0, x1 - x0, x1 - x0, r); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.beginPath(); g.roundRect(x0 + 3, x0 + 3, x1 - x0 - 6, x1 - x0 - 6, r - 3); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const cubeTex = cubeTexture();
const CUBE = 0.94;
const cubeGeo = new RoundedBoxGeometry(CUBE, CUBE, CUBE, 3, 0.15);
const bgGeo = new RoundedBoxGeometry(CUBE, CUBE, CUBE, 2, 0.15);
function cubeMat(hex, o = {}) {
  const col = new THREE.Color(hex);
  return new THREE.MeshPhysicalMaterial({ color: col, map: cubeTex, roughness: o.rough == null ? 0.26 : o.rough, metalness: 0.06, clearcoat: 1, clearcoatRoughness: 0.1,
    emissive: col.clone().multiplyScalar(o.glow == null ? 0.2 : o.glow), emissiveMap: cubeTex, envMapIntensity: o.env == null ? 1.15 : o.env, reflectivity: 0.6 });
}
const mats = {}, bgMats = {};
for (const t of TYPES) { mats[t] = cubeMat(COLORS[t]); bgMats[t] = new THREE.MeshStandardMaterial({ color: COLORS[t], roughness: 0.4, metalness: 0.1, envMapIntensity: 0.3, emissive: COLORS[t], emissiveIntensity: 0.15 }); }
const greyMat = cubeMat(0x59607a, { glow: 0.02, rough: 0.5 });
const holdUsedMats = {}; for (const t of TYPES) holdUsedMats[t] = cubeMat(0x6a728c, { glow: 0.03, rough: 0.45, env: 0.6 });

function makeCube(mat) { const m = new THREE.Mesh(cubeGeo, mat); m.castShadow = true; m.receiveShadow = true; return m; }
function pieceCenter(t, rot = 0) { // centre of bounding box in box coords
  const cs = SHAPES[t][rot]; let a = 9, b = -9, c = 9, d = -9; for (const [x, y] of cs) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, y); d = Math.max(d, y); }
  return [(a + b) / 2, (c + d) / 2];
}
function pieceGroup(t, matset, shadow = false, geo = cubeGeo) {
  const g = new THREE.Group(); const [cx, cy] = pieceCenter(t);
  for (const [x, y] of SHAPES[t][0]) { const m = new THREE.Mesh(geo, matset[t]); m.position.set(x - cx, -(y - cy), 0); m.castShadow = shadow; g.add(m); }
  g.userData.t = t; return g;
}

// ------------------------------------------------------------------ lights
scene.add(new THREE.HemisphereLight(0x8fa6ff, 0x1a1030, 0.35));
const key = new THREE.DirectionalLight(0xffffff, 2.3); key.position.set(-7, 28, 20); key.target.position.set(4.5, 9.5, 0);
key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03; key.shadow.radius = 4;
Object.assign(key.shadow.camera, { left: -9, right: 9, top: 15, bottom: -15, near: 5, far: 70 });
scene.add(key, key.target);
const rim = new THREE.PointLight(0x4c7dff, 90, 60, 1.6); rim.position.set(4.5, 10, 12); scene.add(rim);
const pl = new THREE.DirectionalLight(0xffffff, 2.0); pl.position.set(-3, 5, 8); pscene.add(pl, new THREE.HemisphereLight(0x9fb4ff, 0x201838, 0.5));

// ------------------------------------------------------------------ well
const wellGroup = new THREE.Group(); scene.add(wellGroup);
const shakeGroup = new THREE.Group(); wellGroup.add(shakeGroup);
function gridTexture() {
  const c = document.createElement('canvas'); c.width = 320; c.height = 640; const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 640); bg.addColorStop(0, '#0e1630'); bg.addColorStop(1, '#070b1a'); g.fillStyle = bg; g.fillRect(0, 0, 320, 640);
  g.strokeStyle = 'rgba(120,160,255,.13)'; g.lineWidth = 1.2;
  for (let i = 0; i <= 10; i++) { g.beginPath(); g.moveTo(i * 32 + .5, 0); g.lineTo(i * 32 + .5, 640); g.stroke(); }
  for (let j = 0; j <= 20; j++) { g.beginPath(); g.moveTo(0, j * 32 + .5); g.lineTo(320, j * 32 + .5); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const wall = new THREE.Mesh(new THREE.PlaneGeometry(10, 20), new THREE.MeshStandardMaterial({ map: gridTexture(), roughness: 0.55, metalness: 0.2, envMapIntensity: 0.4 }));
wall.position.set(4.5, 9.5, -0.62); wall.receiveShadow = true; shakeGroup.add(wall);
const floorMat = new THREE.MeshPhysicalMaterial({ color: 0x141c3a, roughness: 0.22, metalness: 0.7, clearcoat: 1, envMapIntensity: 1.2 });
const floor = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.7, 1.7), floorMat); floor.position.set(4.5, -0.85, 0); floor.receiveShadow = true; shakeGroup.add(floor);
const railMat = new THREE.MeshPhysicalMaterial({ color: 0x1a2650, roughness: 0.2, metalness: 0.75, clearcoat: 1, envMapIntensity: 1.3 });
const stripMat = new THREE.MeshBasicMaterial({ color: 0x4c7dff, toneMapped: false });
const railL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 21.6, 1.5), railMat), railR = railL.clone();
railL.position.set(-0.5 - 0.15, 10.5, 0); railR.position.set(9.5 + 0.15, 10.5, 0); shakeGroup.add(railL, railR);
const stripL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 21.2, 0.06), stripMat), stripR = stripL.clone();
stripL.position.set(-0.5 - 0.0, 10.5, 0.74); stripR.position.set(9.5 + 0.0, 10.5, 0.74); shakeGroup.add(stripL, stripR);
const stripB = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.06, 0.06), stripMat); stripB.position.set(4.5, -0.5, 0.74); shakeGroup.add(stripB);
// soft glow floor reflection
function glowTexture(inner = 'rgba(255,255,255,1)') { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, inner); r.addColorStop(.4, 'rgba(255,255,255,.35)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const glowTex = glowTexture();
const underGlow = new THREE.Mesh(new THREE.PlaneGeometry(16, 5), new THREE.MeshBasicMaterial({ map: glowTex, color: 0x4c7dff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
underGlow.position.set(4.5, -1.2, 0.3); underGlow.rotation.x = -Math.PI / 2.4; shakeGroup.add(underGlow);

// field cubes
const fieldGroup = new THREE.Group(); shakeGroup.add(fieldGroup);
let grid = Array.from({ length: H }, () => Array(W).fill(null)); // meshes
const activeGroup = new THREE.Group(); shakeGroup.add(activeGroup);
const activeCubes = []; for (let i = 0; i < 4; i++) { const m = makeCube(mats.T); activeGroup.add(m); activeCubes.push(m); }
const ghostGroup = new THREE.Group(); shakeGroup.add(ghostGroup);
const ghostFill = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
const ghostEdgeGeo = new THREE.EdgesGeometry(new RoundedBoxGeometry(0.9, 0.9, 0.9, 2, 0.12), 20);
const ghostEdgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, toneMapped: false });
const ghostCubes = []; for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(cubeGeo, ghostFill); m.scale.setScalar(0.9); const e = new THREE.LineSegments(ghostEdgeGeo, ghostEdgeMat); m.add(e); e.scale.setScalar(1.11); ghostGroup.add(m); ghostCubes.push(m); }
activeGroup.visible = ghostGroup.visible = false;
const colTex = (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d'); const v = g.createLinearGradient(0, 0, 0, 256); v.addColorStop(0, 'rgba(255,255,255,0)'); v.addColorStop(1, 'rgba(255,255,255,.55)'); g.fillStyle = v; g.fillRect(0, 0, 64, 256);
  g.globalCompositeOperation = 'destination-in'; const h = g.createLinearGradient(0, 0, 64, 0); h.addColorStop(0, 'rgba(0,0,0,0)'); h.addColorStop(.12, 'rgba(0,0,0,1)'); h.addColorStop(.88, 'rgba(0,0,0,1)'); h.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = h; g.fillRect(0, 0, 64, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const colMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: colTex, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); colMesh.position.z = -0.58; colMesh.visible = false; shakeGroup.add(colMesh);

// ------------------------------------------------------------------ background floating pieces
const bgGroup = new THREE.Group(); scene.add(bgGroup);
const bgPieces = [];
for (let i = 0; i < 18; i++) {
  const t = TYPES[i % 7]; const g = pieceGroup(t, bgMats, false, bgGeo); const s = 1.8 + Math.random() * 2.2; g.scale.setScalar(s);
  const reset = (first) => { g.position.set(-34 + Math.random() * 78, first ? -20 + Math.random() * 78 : 52 + Math.random() * 6, -34 - Math.random() * 40); g.userData.v = 0.5 + Math.random() * 1.1; g.userData.w = [(Math.random() - .5) * 0.7, (Math.random() - .5) * 0.9, (Math.random() - .5) * 0.5]; };
  reset(true); g.userData.reset = reset; g.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); bgGroup.add(g); bgPieces.push(g);
}
let bgBright = 0.45; const bgCol = {}; for (const t of TYPES) bgCol[t] = new THREE.Color(COLORS[t]);

// ------------------------------------------------------------------ effects: shards, sparks, bands, streaks
const SH = 360;
const shardMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), new THREE.MeshBasicMaterial({ toneMapped: false }), SH);
shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); shardMesh.frustumCulled = false; shakeGroup.add(shardMesh);
const shards = Array.from({ length: SH }, () => ({ life: 0 })); let shardI = 0; const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < SH; i++) { shardMesh.setMatrixAt(i, ZERO); shardMesh.setColorAt(i, tmpC.set(0xffffff)); }
function addShard(x, y, z, vx, vy, vz, color, size, life) {
  const s = shards[shardI]; shardI = (shardI + 1) % SH;
  s.x = x; s.y = y; s.z = z; s.vx = vx; s.vy = vy; s.vz = vz; s.rx = Math.random() * 6; s.ry = Math.random() * 6; s.wx = (Math.random() - .5) * 14; s.wy = (Math.random() - .5) * 14; s.life = life; s.max = life; s.size = size; s.idx = shards.indexOf(s);
  shardMesh.setColorAt(s.idx, tmpC.set(color).multiplyScalar(1.4)); shardMesh.instanceColor.needsUpdate = true;
}
const SP = 420;
const sparkGeo = new THREE.BufferGeometry();
const spPos = new Float32Array(SP * 3), spCol = new Float32Array(SP * 3), spSize = new Float32Array(SP), spAlpha = new Float32Array(SP);
sparkGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3)); sparkGeo.setAttribute('color', new THREE.BufferAttribute(spCol, 3)); sparkGeo.setAttribute('size', new THREE.BufferAttribute(spSize, 1)); sparkGeo.setAttribute('alpha', new THREE.BufferAttribute(spAlpha, 1));
const sparkMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uScale: { value: 500 } },
  vertexShader: 'attribute float size;attribute float alpha;attribute vec3 color;varying float vA;varying vec3 vC;uniform float uScale;void main(){vA=alpha;vC=color;vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=size*uScale/-mv.z;gl_Position=projectionMatrix*mv;}',
  fragmentShader: 'varying float vA;varying vec3 vC;void main(){vec2 d=gl_PointCoord-.5;float r=length(d)*2.;float a=smoothstep(1.,0.,r);a*=a;gl_FragColor=vec4(vC*(1.+a),a*vA);}' });
const sparks = new THREE.Points(sparkGeo, sparkMat); sparks.frustumCulled = false; shakeGroup.add(sparks);
const sp = Array.from({ length: SP }, () => ({ life: 0 })); let spI = 0;
function addSpark(x, y, z, vx, vy, vz, color, size, life, drag = 1.5, grav = -6) {
  const s = sp[spI]; spI = (spI + 1) % SP; Object.assign(s, { x, y, z, vx, vy, vz, c: new THREE.Color(color), size, life, max: life, drag, grav });
}
const bandTex = (() => { const c = document.createElement('canvas'); c.width = 256; c.height = 32; const g = c.getContext('2d'); const l = g.createLinearGradient(0, 0, 256, 0); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(.12, 'rgba(255,255,255,.9)'); l.addColorStop(.5, '#fff'); l.addColorStop(.88, 'rgba(255,255,255,.9)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(0, 0, 256, 32);
  const v = g.createLinearGradient(0, 0, 0, 32); v.addColorStop(0, 'rgba(0,0,0,1)'); v.addColorStop(.5, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = v; g.fillRect(0, 0, 256, 32); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const bands = []; for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: bandTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, color: 0xffffff })); m.visible = false; m.userData.life = 0; shakeGroup.add(m); bands.push(m); }
const streakTex = (() => { const c = document.createElement('canvas'); c.width = 8; c.height = 128; const g = c.getContext('2d'); const l = g.createLinearGradient(0, 0, 0, 128); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(255,255,255,.9)'); g.fillStyle = l; g.fillRect(0, 0, 8, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const streaks = []; for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: streakTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); m.visible = false; m.userData.life = 0; shakeGroup.add(m); streaks.push(m); }
const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.94, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })); ringMesh.visible = false; shakeGroup.add(ringMesh);
let ringLife = 0;
const flashPulse = { v: 0 }; // rails / strip pulse

function shatterCell(x, y, color, power = 1) {
  for (let i = 0; i < 5; i++) addShard(x + (Math.random() - .5) * .7, y + (Math.random() - .5) * .7, (Math.random() - .5) * .5, (Math.random() - .5) * 9 * power + (x - 4.5) * 0.35, 2 + Math.random() * 7 * power, 2 + Math.random() * 5, color, 0.55 + Math.random() * 0.6, 0.7 + Math.random() * 0.6);
  for (let i = 0; i < 4; i++) addSpark(x, y, 0.6, (Math.random() - .5) * 10 * power, (Math.random() - .3) * 9 * power, 1 + Math.random() * 4, color, 0.5 + Math.random() * 0.7, 0.5 + Math.random() * 0.5, 2.2, -5);
}
function addBand(row, power) {
  const b = bands.find(m => m.userData.life <= 0) || bands[0]; b.userData = { life: 0.55, max: 0.55, power }; b.position.set(4.5, rowY(row), 0.75); b.visible = true;
}
function addStreak(x, yTop, yBot, color) {
  const m = streaks.find(m => m.userData.life <= 0) || streaks[0]; m.userData = { life: 0.28, max: 0.28 }; m.material.color.set(color).multiplyScalar(1.3);
  m.scale.set(0.86, Math.max(yTop - yBot, 0.2), 1); m.position.set(x, (yTop + yBot) / 2 + 0.2, 0.52); m.visible = true;
}
function ring(y, color) { ringLife = 0.7; ringMesh.material.color.set(color); ringMesh.position.set(4.5, y, 0.7); ringMesh.visible = true; }

// ------------------------------------------------------------------ previews + hero
const heroGroup = new THREE.Group(); pscene.add(heroGroup);
const heroPieces = TYPES.map((t, i) => { const g = pieceGroup(t, mats); const a = i / 7 * Math.PI * 2; g.userData.a = a; g.scale.setScalar(0.78); heroGroup.add(g); return g; });
const previewGroups = {}; const previewGroupsDim = {};
for (const t of TYPES) { const g = pieceGroup(t, mats); g.visible = false; pscene.add(g); previewGroups[t] = g; const d = pieceGroup(t, holdUsedMats); d.visible = false; pscene.add(d); previewGroupsDim[t] = d; }
heroGroup.visible = false;

// ------------------------------------------------------------------ layout
const els = { well: $('wellArea'), hold: $('holdBox'), next: [$('n0'), $('n1'), $('n2'), $('n3'), $('n4')], hero: $('hero') };
let VW = 1, VH = 1, rects = { well: null, hold: null, next: [], hero: null, clear: [] };
const R = el => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
function relayout() {
  VW = window.innerWidth; VH = window.innerHeight; renderer.setSize(VW, VH, false); canvas.style.width = VW + 'px'; canvas.style.height = VH + 'px';
  rects.well = R(els.well); rects.hold = R(els.hold); rects.next = els.next.map(R); rects.hero = R(els.hero);
  rects.clear = [...document.querySelectorAll('[data-clear]')].map(e => R(e)).filter(r => r.w > 2 && r.h > 2);
}
window.addEventListener('resize', () => { relayout(); setTimeout(relayout, 250); }); window.addEventListener('orientationchange', () => setTimeout(relayout, 300));
if (window.visualViewport) window.visualViewport.addEventListener('resize', relayout);

// camera rig
const rig = { pitch: 0.34, yaw: 0, fov: 36, offX: 0, offY: 0, dist: 60, k: 1 };
const view = () => (S.view === '3d' ? { pitch: 0.36, fov: 34, sway: 0.05 } : { pitch: 0.0, fov: 20, sway: 0 });
function updateCamera(dt, t) {
  let tg;
  if (state === 'title') tg = { pitch: 0.18, fov: 40, sway: 0.1, dist: 58, ox: 0, oy: 0 };
  else {
    const v = view(), r = rects.well; const tilt = Math.cos(v.pitch);
    const s = Math.min(r.w / 12.4, r.h / (21.8 * (1.2 - 0.12 * tilt)));
    const dist = VH / (2 * s * Math.tan(v.fov * Math.PI / 360)); tg = { pitch: v.pitch, fov: v.fov, sway: v.sway, dist, ox: VW / 2 - (r.x + r.w / 2), oy: VH / 2 - (r.y + r.h / 2) };
  }
  const k = 1 - Math.exp(-dt * (rig.first ? 100 : 5)); rig.first = false;
  rig.pitch += (tg.pitch - rig.pitch) * k; rig.fov += (tg.fov - rig.fov) * k; rig.dist += (tg.dist - rig.dist) * k; rig.offX += (tg.ox - rig.offX) * k; rig.offY += (tg.oy - rig.offY) * k;
  rig.sway = (rig.sway || 0) + ((tg.sway || 0) - (rig.sway || 0)) * k;
  const yaw = Math.sin(t * 0.33) * rig.sway, pit = rig.pitch + Math.sin(t * 0.21 + 1) * rig.sway * 0.35;
  const c = new THREE.Vector3(4.5, 9.5, 0);
  camera.position.set(c.x + rig.dist * Math.sin(yaw) * Math.cos(pit), c.y + rig.dist * Math.sin(pit), c.z + rig.dist * Math.cos(yaw) * Math.cos(pit));
  camera.up.set(0, 1, 0); camera.lookAt(c);
  camera.fov = rig.fov; camera.aspect = VW / VH; camera.near = Math.max(rig.dist - 40, 1); camera.far = rig.dist + 140;
  camera.setViewOffset(VW, VH, rig.offX, rig.offY, VW, VH); camera.updateProjectionMatrix();
  sparkMat.uniforms.uScale.value = VH * renderer.getPixelRatio() / (2 * Math.tan(rig.fov * Math.PI / 360)) * 0.7;
}

// ------------------------------------------------------------------ game state
let state = 'title'; // title | count | play | pause | over
let game = null, mode = 'marathon', shownSeed = null;
const disp = { x: 0, y: 0, rot: 0, t: null, lastRot: 0 };
let shakeP = { x: 0, y: 0, vx: 0, vy: 0 }; let hueNow = 215;
const delayed = []; // {t, fn}
const clock = { t: 0 };

function setHue(h) {
  hueNow = h; document.documentElement.style.setProperty('--hue', h);
  const c = new THREE.Color().setHSL(h / 360, 0.85, 0.58); stripMat.color.copy(c).multiplyScalar(1.3); rim.color.copy(new THREE.Color().setHSL(h / 360, 0.9, 0.55)); underGlow.material.color.copy(c);
  scene.fog.color.setHSL(h / 360, 0.5, 0.045);
}
const LEVEL_HUES = [215, 195, 265, 330, 150, 25, 285, 175, 350, 235];
const hueFor = l => LEVEL_HUES[(l - 1) % LEVEL_HUES.length];

function clearField() { for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const m = grid[r][c]; if (m) { fieldGroup.remove(m); grid[r][c] = null; } } }
function addFieldCube(r, c, t) {
  const m = makeCube(mats[t]); m.userData = { t, ty: rowY(r), v: 0, delay: 0, grey: false }; m.position.set(c, rowY(r), 0); fieldGroup.add(m); grid[r][c] = m; return m;
}
function syncField() { // safety: rebuild renderer grid if it ever disagrees with the engine
  let bad = false; for (let r = 0; r < H && !bad; r++) for (let c = 0; c < W; c++) { const e = game.field[r][c], m = grid[r][c]; if ((e ? 1 : 0) !== (m ? 1 : 0) || (m && m.userData.t !== e)) { bad = true; break; } }
  if (!bad) return false; clearField(); for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (game.field[r][c]) addFieldCube(r, c, game.field[r][c]); return true;
}
function setActiveShape() {
  const p = game.cur, n = BOX[p.t], o = (n - 1) / 2; const cs = SHAPES[p.t][p.rot];
  for (let i = 0; i < 4; i++) { activeCubes[i].material = mats[p.t]; activeCubes[i].position.set(cs[i][0] - o, -(cs[i][1] - o), 0); ghostCubes[i].position.set(cs[i][0] - o, -(cs[i][1] - o), 0); }
  ghostFill.color.set(COLORS[p.t]); ghostEdgeMat.color.set(COLORS[p.t]).multiplyScalar(1.5); disp.t = p.t;
}
function snapActive() { const p = game.cur, o = (BOX[p.t] - 1) / 2; disp.x = p.x + o; disp.y = rowY(p.y + o); activeGroup.rotation.z = 0; }

function pop(text, cls, topPct = 0.36) {
  const d = document.createElement('div'); d.className = 'pop ' + cls; d.textContent = text; const r = rects.well;
  const n = els.fx.children.length; d.style.top = (r.y - 0 + r.h * topPct - n * 4) + 'px'; els.fx.appendChild(d); setTimeout(() => d.remove(), 1250);
}
els.fx = $('fx');
function flash() { const f = $('flash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
function bannerLevel(l) { const b = $('lvl'); b.querySelector('i').textContent = l; b.classList.remove('go'); void b.offsetWidth; b.classList.add('go'); }
const fmtTime = ms => { const s = ms / 1000, m = Math.floor(s / 60); return m + ':' + (s % 60).toFixed(mode === 'sprint' ? 2 : 0).padStart(mode === 'sprint' ? 5 : 2, '0'); };
const fmtNum = n => n.toLocaleString('en-US');

function handleEvents() {
  const evs = game.drain(); let hardNow = false;
  for (const e of evs) {
    switch (e.t) {
      case 'spawn': activeGroup.visible = true; ghostGroup.visible = S.ghost; setActiveShape(); snapActive(); break;
      case 'move': sfx.play('move'); break;
      case 'rotate': { const p = game.cur; activeGroup.rotation.z = (e.dir > 0 ? 1 : -1) * Math.PI / 2; setActiveShape(); sfx.play('rotate'); if (e.kick) { /* wall-kick: let position slide */ } break; }
      case 'soft': break;
      case 'hold': sfx.play('hold'); break;
      case 'hard': {
        hardNow = true; const cs = SHAPES[e.piece][e.rot]; const cols = {}; for (const [cx, cy] of cs) { const x = e.x + cx; if (cols[x] == null || cy < cols[x]) cols[x] = cy; }
        for (const x in cols) { const topRow = e.y0 + cols[x]; const botRow = e.y1 + cols[x]; addStreak(+x, rowY(topRow), rowY(botRow), COLORS[e.piece]); }
        const d = e.dist; shakeP.vy -= 5 + Math.min(d, 18) * 0.55; sfx.play('hard'); activeGroup.visible = false; ghostGroup.visible = false; colMesh.visible = false; break; }
      case 'lock': {
        if (!hardNow) sfx.play('lock');
        for (const c of e.cells) { if (c.y < 0) continue; const m = addFieldCube(c.y, c.x, c.p); m.position.y = rowY(c.y); m.userData.pulse = 1; m.scale.setScalar(1.12);
          for (let i = 0; i < 3; i++) addSpark(c.x + (Math.random() - .5), rowY(c.y) - 0.45, 0.5, (Math.random() - .5) * 4, 0.5 + Math.random() * 2.5, 1 + Math.random() * 2, COLORS[c.p], 0.35 + Math.random() * 0.3, 0.35 + Math.random() * 0.25, 2.5, -3); }
        activeGroup.visible = false; ghostGroup.visible = false; colMesh.visible = false;
        if (e.spin) { /* T-spin pulse */ flashPulse.v = 1; } break; }
      case 'clear': onClear(e); break;
      case 'spin0': pop(e.spin === 'full' ? 'T旋' : '迷你T旋', 'spin', 0.34); pop('+' + e.points, 'pts', 0.34 + 0.07); sfx.play('spin'); break;
      case 'levelup': onLevelUp(e); break;
      case 'over': onOver(e); break;
    }
  }
  if (evs.length) { if (evs.some(e => e.t === 'lock' || e.t === 'clear' || e.t === 'hold')) syncField(); updateStats(true); }
}
function onClear(e) {
  const n = e.n; const cleared = new Set(e.rows);
  // shatter + bands
  for (const r of e.rows) { addBand(r, n); for (let c = 0; c < W; c++) { const m = grid[r][c]; if (m) { shatterCell(c, rowY(r), COLORS[m.userData.t], 0.8 + n * 0.25); fieldGroup.remove(m); grid[r][c] = null; } } }
  // collapse renderer grid (immediately logical, visual fall delayed)
  const ng = Array.from({ length: H }, () => Array(W).fill(null)); let w = H - 1;
  for (let r = H - 1; r >= 0; r--) { if (cleared.has(r)) continue; ng[w] = grid[r]; for (let c = 0; c < W; c++) { const m = ng[w][c]; if (m) { m.userData.ty = rowY(w); if (w !== r) { m.userData.delay = 0.24; m.userData.v = 0; } } } w--; }
  grid = ng;
  const lbl = ['', '单消', '双消', '三消', '四消!'][n]; const topPct = 0.3;
  if (e.spin) { pop((e.spin === 'full' ? 'T旋 ' : '迷你T旋 ') + lbl.replace('!', ''), 'spin', topPct); sfx.play('spin'); }
  else pop(lbl, n === 4 ? 'big' : 'mid', topPct);
  pop('+' + fmtNum(e.points), 'pts', topPct + 0.08);
  if (e.combo > 0) { pop('连击 ×' + e.combo, 'sm', topPct + 0.14); sfx.play('combo', e.combo); }
  if (e.b2b) { pop('背靠背', 'sm', topPct + 0.19); sfx.play('b2b'); }
  if (e.pc) { pop('全清!', 'big', topPct - 0.1); sfx.play('perfect'); flash(); }
  sfx.play('clear', n);
  const mid = e.rows.reduce((a, b) => a + rowY(b), 0) / n; ring(mid, n === 4 ? 0xffe28a : 0xbfe0ff);
  shakeP.vy -= 2 + n * 2.2; shakeP.vx += (Math.random() - .5) * n * 3; flashPulse.v = 1;
  if (n === 4 || e.pc) flash();
  for (let i = 0; i < n * 14; i++) { const a = Math.random() * 6.28; addSpark(4.5 + Math.cos(a) * 1, mid + Math.sin(a) * 0.5, 0.8, Math.cos(a) * (6 + Math.random() * 10), Math.sin(a) * (3 + Math.random() * 6) + 2, 2 + Math.random() * 3, [0xffffff, 0xffe28a, 0x9fd0ff][i % 3], 0.5 + Math.random() * 0.8, 0.7 + Math.random() * 0.6, 1.4, -4); }
}
function onLevelUp(e) {
  bannerLevel(e.level); sfx.play('levelup'); sfx.setLevel(e.level); setHue(hueFor(e.level)); shakeP.vy -= 3;
  for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28; addSpark(4.5, 9.5, 1, Math.cos(a) * (4 + Math.random() * 9), Math.sin(a) * (4 + Math.random() * 9), 3 + Math.random() * 3, new THREE.Color().setHSL(hueNow / 360, .9, .65), 0.7 + Math.random(), 1.0 + Math.random() * 0.6, 1.2, 0); }
  ring(9.5, new THREE.Color().setHSL(hueNow / 360, .9, .7));
}
function onOver(e) {
  colMesh.visible = false; activeGroup.visible = false; ghostGroup.visible = false; sfx.stopMusic();
  if (e.won) { sfx.play('win'); for (let i = 0; i < 90; i++) addSpark(Math.random() * 10 - .5, 20 + Math.random() * 3, 1, (Math.random() - .5) * 3, -2 - Math.random() * 6, 1 + Math.random() * 3, [0xffe28a, 0xff7ad9, 0x7ad9ff, 0x8aff9a][i % 4], 0.5 + Math.random() * 0.7, 1.8 + Math.random(), 0.3, -2); flash(); }
  else { sfx.play('over'); for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const m = grid[r][c]; if (m) { m.userData.greyAt = 0.04 * (H - r); } } shakeP.vy -= 4; }
  state = 'over'; document.body.classList.add('over'); setTimeout(showOver, e.won ? 900 : 1500);
  updateStats(true);
}

// ------------------------------------------------------------------ HUD
function updateStats(force) {
  if (!game) return;
  const v1 = $('v1'), s = game;
  if (mode === 'sprint') { $('k1').textContent = '用时'; v1.textContent = fmtTime(s.time); $('k3').textContent = '消行'; $('v3').textContent = s.lines + '/' + SPRINT_LINES; $('k4').textContent = '分数'; $('v4').textContent = fmtNum(s.score); }
  else if (mode === 'ultra') { $('k1').textContent = '分数'; v1.textContent = fmtNum(s.score); $('k3').textContent = '消行'; $('v3').textContent = s.lines; $('k4').textContent = '剩余'; $('v4').textContent = fmtTime(Math.max(0, ULTRA_MS - s.time)); }
  else { $('k1').textContent = '分数'; v1.textContent = fmtNum(s.score); $('k3').textContent = '消行'; $('v3').textContent = s.lines; $('k4').textContent = '用时'; $('v4').textContent = fmtTime(s.time); }
  $('v2').textContent = s.level;
}

// ------------------------------------------------------------------ flow
function bestText(m) {
  if (m === 'marathon') return best.marathon ? '最高分<br>' + fmtNum(best.marathon) : '';
  if (m === 'ultra') return best.ultra ? '最高分<br>' + fmtNum(best.ultra) : '';
  return best.sprint ? '最佳<br>' + fmtSprint(best.sprint) : '';
}
const fmtSprint = ms => { const s = ms / 1000, m = Math.floor(s / 60); return m + ':' + (s % 60).toFixed(2).padStart(5, '0'); };
function refreshTitle() { for (const m of ['marathon', 'sprint', 'ultra']) $('bs-' + m).innerHTML = bestText(m); }
function body(cls, on) { document.body.classList.toggle(cls, on); }
function setState(s) { state = s; for (const c of ['title', 'pause', 'over', 'help']) if (c !== s) body(c, false); if (['title', 'pause', 'over'].includes(s)) body(s, true); }

function startGame(m) {
  sfx.unlock(); mode = m; clearField(); shards.forEach((s, i) => { s.life = 0; shardMesh.setMatrixAt(i, ZERO); }); sp.forEach(s => s.life = 0);
  const seed = Q.get('seed') != null ? +Q.get('seed') : undefined;
  game = new Game({ mode, seed, level: +(Q.get('level') || 1) }); window.__t3.game = game; game.drain();
  document.body.classList.remove('title', 'pause', 'over', 'help'); state = 'count'; sfx.stopMusic(); sfx.setLevel(game.level);
  setHue(hueFor(game.level)); relayout(); updateStats(true); wellGroup.visible = true; activeGroup.visible = false; ghostGroup.visible = false; rig.first = false;
  let n = 3; const cn = $('count'); cn.style.display = 'grid';
  const tick = () => { if (state !== 'count' || game !== window.__t3.game) { cn.style.display = 'none'; return; }
    if (n > 0) { cn.innerHTML = '<i>' + n + '</i>'; sfx.play('count', 0); n--; setTimeout(tick, Q.has('fast') ? 60 : 640); }
    else { cn.innerHTML = '<i>开始</i>'; sfx.play('count', 1); setTimeout(() => cn.style.display = 'none', 520); beginPlay(); } };
  tick();
}
function beginPlay() {
  state = 'play'; const first = game.cur; setActiveShape(); snapActive(); activeGroup.visible = true; ghostGroup.visible = S.ghost; game.events.length = 0; lastT = performance.now();
  sfx.startMusic();
}
function pauseGame() { if (state !== 'play') return; state = 'pause'; body('pause', true); sfx.play('pause'); sfx.setDuck(0.25); game.softDrop = false; keys.clear(); $('pauseNote').textContent = ({ marathon: '经典模式', sprint: '40行竞速', ultra: '2分钟冲分' })[mode]; renderChips(); }
function resumeGame() { if (state !== 'pause') return; body('pause', false); state = 'play'; sfx.play('resume'); sfx.setDuck(1); lastT = performance.now(); }
function goHome() { sfx.stopMusic(); state = 'title'; body('pause', false); body('over', false); body('title', true); game = null; window.__t3.game = null; clearField(); wellGroup.visible = false; $('count').style.display = 'none'; setHue(215); refreshTitle(); relayout(); rig.first = false; }
function showOver() {
  if (state !== 'over') return; const g = game; let badge = '', big, sub = '', title;
  if (mode === 'sprint') {
    if (g.won) { title = '完成!'; big = fmtSprint(g.time); sub = '40 行用时'; if (!best.sprint || g.time < best.sprint) { best.sprint = g.time; saveB(); badge = '新纪录!'; } }
    else { title = '游戏结束'; big = g.lines + ' 行'; sub = '还差 ' + (SPRINT_LINES - g.lines) + ' 行'; }
  } else {
    title = mode === 'ultra' ? '时间到!' : '游戏结束'; big = fmtNum(g.score); sub = mode === 'ultra' ? '2 分钟得分' : '本局得分';
    if (g.score > (best[mode] || 0)) { if (g.score > 0) badge = '新纪录!'; best[mode] = g.score; saveB(); }
  }
  $('oTitle').textContent = title; $('oBig').textContent = big; $('oSub').textContent = sub; $('oBadge').innerHTML = badge ? '<span class="badge">' + badge + '</span>' : '';
  const st = g.stats; const cells = [['消行', g.lines], ['等级', g.level], ['用时', mode === 'ultra' ? '2:00' : fmtTime(g.time).replace(/\.\d+$/, '')], ['最高连击', Math.max(0, st.maxCombo)], ['T旋', st.tspins], ['四消', st.tetrises]];
  $('oGrid').innerHTML = cells.map(([k, v]) => `<div><b>${v}</b><span>${k}</span></div>`).join(''); if (mode !== 'sprint') { /* time */ }
  refreshTitle();
}
$('oAgain').onclick = () => { sfx.play('tap'); startGame(mode); };
$('oHome').onclick = () => { sfx.play('tap'); goHome(); };
$('pResume').onclick = resumeGame;
$('pRestart').onclick = () => { sfx.play('tap'); body('pause', false); startGame(mode); };
$('pHome').onclick = () => { sfx.play('tap'); goHome(); };
$('btnPause').onclick = () => (state === 'play' ? pauseGame() : state === 'pause' ? resumeGame() : 0);
$('btnView').onclick = () => { S.view = S.view === '3d' ? 'front' : '3d'; saveS(); sfx.play('tap'); renderChips(); };
let pendingMode = null;
document.querySelectorAll('.mode').forEach(b => b.addEventListener('click', () => { sfx.unlock(); sfx.play('tap'); if (!S.helped) { pendingMode = b.dataset.mode; body('help', true); return; } startGame(b.dataset.mode); }));
$('linkHelp').onclick = () => { sfx.unlock(); pendingMode = null; body('help', true); };
$('hClose').onclick = () => { sfx.unlock(); sfx.play('tap'); body('help', false); if (!S.helped) { S.helped = true; saveS(); } if (pendingMode) { const m = pendingMode; pendingMode = null; startGame(m); } };

function renderChips() {
  const items = [['sound', '音效', S.sound ? '开' : '关', S.sound], ['music', '音乐', S.music ? '开' : '关', S.music], ['view', '视角', S.view === '3d' ? '立体' : '正面', true], ['buttons', '屏幕按键', S.buttons ? '开' : '关', S.buttons], ['ghost', '落点提示', S.ghost ? '开' : '关', S.ghost]];
  const html = items.map(([k, n, v, on]) => `<button class="chip ${on ? '' : 'off'}" data-k="${k}">${n}<b>${v}</b></button>`).join('');
  for (const id of ['chipsT', 'chipsP']) { const c = $(id); c.innerHTML = html; c.querySelectorAll('.chip').forEach(b => b.onclick = () => toggle(b.dataset.k)); }
  body('btns', S.buttons); document.documentElement.dataset.view = S.view;
}
function toggle(k) {
  sfx.unlock();
  if (k === 'view') S.view = S.view === '3d' ? 'front' : '3d'; else S[k] = !S[k];
  if (k === 'sound') { sfx.sfxOn = S.sound; } if (k === 'music') sfx.setMusicOn(S.music); if (k === 'ghost' && game && state !== 'title') ghostGroup.visible = S.ghost && activeGroup.visible;
  saveS(); renderChips(); sfx.play('tap'); if (k === 'buttons') setTimeout(relayout, 30);
}

// ------------------------------------------------------------------ input
const keys = new Map(); // code -> {t0, rep}
const DAS = 150, ARR = 42;
function act(a) {
  if (state !== 'play' || !game || game.over) return;
  sfx.unlock();
  switch (a) {
    case 'L': game.move(-1); break; case 'R': game.move(1); break; case 'CW': game.rotate(1); break; case 'CCW': game.rotate(-1); break;
    case 'HOLD': game.doHold(); break; case 'DROP': game.hardDrop(); break; case 'SOFT': game.softStep(); break;
  }
  handleEvents();
}
const KEYMAP = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'CW', KeyX: 'CW', KeyZ: 'CCW', ControlLeft: 'CCW', Space: 'DROP', KeyC: 'HOLD', ShiftLeft: 'HOLD', ShiftRight: 'HOLD', KeyA: 'L', KeyD: 'R', KeyW: 'CW' };
window.addEventListener('keydown', e => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (e.code === 'KeyP' || e.code === 'Escape') { if (state === 'play') pauseGame(); else if (state === 'pause') resumeGame(); return; }
  if (state === 'title' && (e.code === 'Enter')) { startGame(mode); return; }
  if (state === 'over' && (e.code === 'Enter' || e.code === 'Space')) { startGame(mode); return; }
  if (state === 'pause' && e.code === 'Enter') { resumeGame(); return; }
  if (state !== 'play') return;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') { game.softDrop = true; game.softStep(); handleEvents(); keys.set(e.code, { t0: performance.now(), rep: 0, soft: true }); return; }
  const a = KEYMAP[e.code]; if (!a) return; act(a); if (a === 'L' || a === 'R') keys.set(e.code, { t0: performance.now(), rep: 0, a });
});
window.addEventListener('keyup', e => { if (e.code === 'ArrowDown' || e.code === 'KeyS') { if (game) game.softDrop = false; } keys.delete(e.code); });
window.addEventListener('blur', () => { keys.clear(); if (game) game.softDrop = false; if (state === 'play') pauseGame(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (state === 'play') pauseGame(); sfx.suspend(); } else { sfx.resume(); lastT = performance.now(); } });
function pumpKeys(now) { if (state !== 'play') return; for (const [code, k] of keys) { if (k.soft) continue; const held = now - k.t0; if (held > DAS) { const n = Math.floor((held - DAS) / ARR); while (k.rep < n) { k.rep++; act(k.a); } } } }

// touch gestures on the whole screen during play
const touch = $('touch'); const G = { id: null };
function cellPx() { const r = rects.well; return Math.max(Math.min(r.w / 11, r.h / 21.5), 16); }
touch.addEventListener('pointerdown', e => {
  sfx.unlock(); if (state !== 'play' || G.id != null) return; if (e.target.closest && e.target.closest('button')) return;
  try { touch.setPointerCapture(e.pointerId); } catch (_) {} G.id = e.pointerId; Object.assign(G, { x0: e.clientX, y0: e.clientY, ax: e.clientX, ay: e.clientY, t0: performance.now(), mode: null, moved: false, held: false, hist: [[performance.now(), e.clientY]] });
});
touch.addEventListener('pointermove', e => {
  if (e.pointerId !== G.id || state !== 'play') return; const now = performance.now(); G.hist.push([now, e.clientY]); while (G.hist.length > 2 && now - G.hist[0][0] > 120) G.hist.shift();
  const cp = cellPx(); const dx = e.clientX - G.x0, dy = e.clientY - G.y0;
  if (!G.mode) { if (Math.hypot(dx, dy) < 10) return; G.mode = Math.abs(dx) > Math.abs(dy) * 0.9 ? 'h' : 'v'; G.moved = true; }
  if (G.mode === 'h') { const th = cp * 0.78; while (e.clientX - G.ax >= th) { G.ax += th; act('R'); } while (G.ax - e.clientX >= th) { G.ax -= th; act('L'); }
    // allow pulling down while sliding
    const thy = cp * 1.15; if (e.clientY - G.ay >= thy * 1.6 && Math.abs(dx) < cp * 3) { G.ay = e.clientY; act('SOFT'); } }
  else { const thy = cp * 0.85; let n = 0; while (e.clientY - G.ay >= thy && n++ < 6) { G.ay += thy; act('SOFT'); } if (e.clientY < G.ay) G.ay = Math.max(G.ay - 0, e.clientY) > e.clientY ? e.clientY : G.ay;
    if (!G.held && G.y0 - e.clientY > Math.max(cp * 2, 56) && Math.abs(dx) < (G.y0 - e.clientY)) { G.held = true; act('HOLD'); }
    const th = cp * 1.0; if (Math.abs(e.clientX - G.ax) >= th * 1.4) { /* switch to horizontal drag */ G.mode = 'h'; G.ax = e.clientX; } }
});
function endG(e, cancel) {
  if (e.pointerId !== G.id) return; const now = performance.now(); const dt = now - G.t0, dx = e.clientX - G.x0, dy = e.clientY - G.y0; G.id = null;
  try { touch.releasePointerCapture(e.pointerId); } catch (_) {} if (cancel || state !== 'play') return;
  if (!G.moved && dt < 380 && Math.hypot(dx, dy) < 14) { act('CW'); return; }
  if (G.mode === 'v' && !G.held) { const h = G.hist; const a = h[0], b = h[h.length - 1]; const vy = (b[1] - a[1]) / Math.max(b[0] - a[0], 1);
    window.__t3.lastGesture = { dy, dt, vy }; if (dy > 40 && (vy > 0.8 || (dy / dt > 0.75 && dt < 420))) act('DROP'); }
}
touch.addEventListener('pointerup', e => endG(e, false)); touch.addEventListener('pointercancel', e => endG(e, true));
document.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
document.addEventListener('touchstart', e => { if (e.target === touch || (e.target.closest && e.target.closest('#btnbar'))) e.preventDefault(); }, { passive: false });
['gesturestart', 'gesturechange', 'dblclick', 'contextmenu'].forEach(ev => document.addEventListener(ev, e => e.preventDefault()));
// on-screen buttons
function bindBtn(id, a, rep) {
  const b = $(id); let timer = null, t0 = 0;
  const stop = () => { clearInterval(timer); clearTimeout(timer); timer = null; b.classList.remove('on'); if (a === 'SOFTHOLD' && game) game.softDrop = false; };
  b.addEventListener('pointerdown', e => { e.preventDefault(); sfx.unlock(); b.setPointerCapture(e.pointerId); b.classList.add('on');
    if (a === 'SOFTHOLD') { if (state === 'play') { game.softDrop = true; act('SOFT'); } return; }
    act(a); if (rep) { timer = setTimeout(() => { timer = setInterval(() => act(a), ARR + 8); }, DAS); } });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => b.addEventListener(ev, stop));
}
bindBtn('bL', 'L', true); bindBtn('bR', 'R', true); bindBtn('bD', 'SOFTHOLD'); bindBtn('bCW', 'CW'); bindBtn('bCCW', 'CCW'); bindBtn('bHold', 'HOLD'); bindBtn('bDrop', 'DROP');
['pointerdown'].forEach(ev => document.addEventListener(ev, () => sfx.unlock(), { passive: true }));
document.addEventListener('touchend', () => sfx.unlock(), { passive: true });

// ------------------------------------------------------------------ frame loop
let lastT = performance.now(), frames = 0, emaDt = 16, slowCount = 0;
const perf = { frames: 0, cpu: [], dts: [] };
function frame(nowMs) {
  requestAnimationFrame(frame);
  const now = nowMs || performance.now(); let dt = Math.min((now - lastT) / 1000, 0.05); lastT = now; if (dt <= 0) dt = 0.001; clock.t += dt;
  const c0 = performance.now();
  pumpKeys(now);
  if (state === 'play' && game) { game.update(dt * 1000); handleEvents(); if (state === 'play' && $('v4')) { if ((frames & 3) === 0) updateStats(); } }
  else if (state === 'over' && game) { /* effects keep running */ }
  frames++;
  // timed delays
  for (let i = delayed.length - 1; i >= 0; i--) { delayed[i].t -= dt; if (delayed[i].t <= 0) { delayed.splice(i, 1)[0].fn(); } }
  const a0 = performance.now(); animate(dt); updateCamera(dt, clock.t); const a1 = performance.now(); renderer.info.reset(); renderAll(dt); perf.anim = a1 - a0; perf.rend = performance.now() - a1; perf.calls = renderer.info.render.calls; perf.tris = renderer.info.render.triangles; (perf.animA = perf.animA || []).push(perf.anim); (perf.rendA = perf.rendA || []).push(perf.rend); if (perf.animA.length > 240) { perf.animA.shift(); perf.rendA.shift(); }
  const cpu = performance.now() - c0; perf.frames++; perf.dts.push(dt * 1000); perf.cpu.push(cpu); if (perf.dts.length > 240) { perf.dts.shift(); perf.cpu.shift(); }
  // adaptive quality
  emaDt += (dt * 1000 - emaDt) * 0.05; if (state === 'play') { if (emaDt > 24) slowCount++; else slowCount = Math.max(0, slowCount - 1); if (slowCount > 120 && pr > 1) { pr = Math.max(1, pr - 0.25); renderer.setPixelRatio(pr); relayout(); slowCount = 0; } else if (slowCount > 240 && renderer.shadowMap.enabled) { renderer.shadowMap.enabled = false; key.castShadow = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); slowCount = 0; } }
}
const lerpK = (k, dt) => 1 - Math.exp(-k * dt);
function animate(dt) {
  const paused = state === 'pause';
  if (paused) dt = 0;
  // active piece
  if (game && activeGroup.visible && !game.over) {
    const p = game.cur, o = (BOX[p.t] - 1) / 2; const tx = p.x + o, ty = rowY(p.y + game.fall() + o);
    disp.x += (tx - disp.x) * lerpK(42, dt); if (Math.abs(ty - disp.y) > 3) disp.y = ty; else disp.y += (ty - disp.y) * lerpK(60, dt);
    activeGroup.position.set(disp.x, disp.y, 0); activeGroup.rotation.z *= Math.exp(-dt * 24); if (Math.abs(activeGroup.rotation.z) < 0.002) activeGroup.rotation.z = 0;
    // lock-delay glow: piece brightens as it's about to lock
    const lk = game.grounded() ? Math.min(game.lockTimer / 500, 1) : 0; for (const m of activeCubes) { m.scale.setScalar(1 - lk * 0.04); }
    const gy = game.ghostY(); ghostGroup.position.set(p.x + o, rowY(gy + o), 0);
    ghostGroup.visible = S.ghost && gy > p.y;
    { const cs = SHAPES[p.t][p.rot]; let a = 99, b = -1; for (const [cx] of cs) { a = Math.min(a, p.x + cx); b = Math.max(b, p.x + cx); } const tgx = (a + b) / 2, w = b - a + 1; colMesh.position.x += (tgx - colMesh.position.x) * lerpK(30, dt); colMesh.scale.x += (w - colMesh.scale.x) * lerpK(30, dt);
      const top = rowY(p.y + o), bot = -0.5; colMesh.scale.y = 21 ; colMesh.position.y = 10; colMesh.material.color.set(COLORS[p.t]); colMesh.visible = true; }
  }
  // field cubes
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const m = grid[r][c]; if (!m) continue; const u = m.userData;
    if (u.delay > 0) u.delay -= dt; else if (m.position.y > u.ty + 1e-4) { u.v += 70 * dt; m.position.y -= u.v * dt; if (m.position.y <= u.ty) { m.position.y = u.ty; if (u.v > 6) { m.scale.setScalar(1.0); u.pulse = Math.max(u.pulse || 0, 0.5); } u.v = 0; } } else m.position.y = u.ty;
    if (u.pulse > 0) { u.pulse -= dt * 4; const pv = Math.max(u.pulse, 0); m.scale.setScalar(1 + pv * 0.1); m.material.emissiveIntensity = 1 + pv * 3; if (pv <= 0) m.material.emissiveIntensity = 1; if (pv <= 0) m.scale.setScalar(1); }
    if (u.greyAt != null) { u.greyAt -= dt; if (u.greyAt <= 0 && !u.grey) { m.material = greyMat; u.grey = true; } }
  }
  // shards
  for (let i = 0; i < SH; i++) { const s = shards[i]; if (s.life <= 0) continue; s.life -= dt; if (s.life <= 0) { shardMesh.setMatrixAt(i, ZERO); continue; }
    s.vy -= 26 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.vx *= (1 - dt * 0.6); s.rx += s.wx * dt; s.ry += s.wy * dt; const k = Math.min(1, s.life / s.max * 1.6) * s.size;
    tmpE.set(s.rx, s.ry, 0); tmpQ.setFromEuler(tmpE); tmpV.set(s.x, s.y, s.z); tmpS.setScalar(k); tmpM.compose(tmpV, tmpQ, tmpS); shardMesh.setMatrixAt(i, tmpM); }
  shardMesh.instanceMatrix.needsUpdate = true;
  // sparks
  for (let i = 0; i < SP; i++) { const s = sp[i]; if (s.life <= 0) { spAlpha[i] = 0; spSize[i] = 0; continue; } s.life -= dt; s.vy += s.grav * dt; const dr = Math.exp(-s.drag * dt); s.vx *= dr; s.vy *= dr; s.vz *= dr; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
    const a = Math.max(s.life / s.max, 0); spPos[i * 3] = s.x; spPos[i * 3 + 1] = s.y; spPos[i * 3 + 2] = s.z; spCol[i * 3] = s.c.r; spCol[i * 3 + 1] = s.c.g; spCol[i * 3 + 2] = s.c.b; spSize[i] = s.size * (0.4 + a * 0.6); spAlpha[i] = a; }
  sparkGeo.attributes.position.needsUpdate = sparkGeo.attributes.color.needsUpdate = sparkGeo.attributes.size.needsUpdate = sparkGeo.attributes.alpha.needsUpdate = true;
  // bands/streaks/ring
  for (const b of bands) { const u = b.userData; if (u.life > 0) { u.life -= dt; const a = Math.max(u.life / u.max, 0); const sx = 10.6 + (1 - a) * 3; b.scale.set(sx, 0.8 + (1 - a) * (1 + u.power * 0.5), 1); b.material.opacity = Math.pow(a, 0.8) * 0.95; if (u.life <= 0) b.visible = false; } }
  for (const b of streaks) { const u = b.userData; if (u.life > 0) { u.life -= dt; b.material.opacity = Math.max(u.life / u.max, 0) * 0.8; if (u.life <= 0) b.visible = false; } }
  if (ringLife > 0) { ringLife -= dt; const a = ringLife / 0.7; const s = 1 + (1 - a) * 6; ringMesh.scale.set(s, s, 1); ringMesh.material.opacity = a * a * 0.6; if (ringLife <= 0) ringMesh.visible = false; }
  // rails pulse
  flashPulse.v = Math.max(0, flashPulse.v - dt * 2.2); const fp = flashPulse.v; railMat.emissive.setHSL(hueNow / 360, 0.9, 0.5); railMat.emissiveIntensity = fp * 0.9; stripMat.color.setHSL(hueNow / 360, 0.85, 0.58 + fp * 0.25).multiplyScalar(1.3 + fp);
  // shake spring
  shakeP.vx += (-shakeP.x * 220 - shakeP.vx * 13) * dt; shakeP.vy += (-shakeP.y * 220 - shakeP.vy * 13) * dt; shakeP.x += shakeP.vx * dt; shakeP.y += shakeP.vy * dt;
  const sc = S.view === '3d' ? 1 : 0.7; shakeGroup.position.set(shakeP.x * 0.12 * sc, shakeP.y * 0.12 * sc, 0);
  // background pieces
  const dtb = state === 'pause' ? 0 : dt; const target = state === 'title' ? 0.85 : 0.1; bgBright += (target - bgBright) * lerpK(2, dt);
  for (const g of bgPieces) { g.position.y -= g.userData.v * dtb * (state === 'title' ? 1.2 : 1); g.rotation.x += g.userData.w[0] * dtb; g.rotation.y += g.userData.w[1] * dtb; g.rotation.z += g.userData.w[2] * dtb * 0.6; if (g.position.y < -26) g.userData.reset(false); }
  for (const t of TYPES) { const c = bgCol[t]; bgMats[t].color.copy(c).multiplyScalar(0.1 + bgBright * 0.6); bgMats[t].emissive.copy(c).multiplyScalar(0.03 + bgBright * 0.2); }
}
const pq = new THREE.Euler();
function drawPreview(rect, t, dim, time, slotScale = 1, tiltY = 0.55) {
  if (!t) return; const g = (dim ? previewGroupsDim : previewGroups)[t]; g.visible = true; g.scale.setScalar(slotScale);
  g.rotation.set(0.42, Math.sin(time * 0.9 + (rect.x * 0.01)) * tiltY, 0);
  const w = rect.w, h = rect.h; pcam.aspect = w / h; const need = 4.9 * (t === 'I' ? 1 : 0.86); const fovT = Math.tan(pcam.fov * Math.PI / 360);
  const dist = Math.max(need / (2 * fovT * Math.min(1, w / h)), need / (2 * fovT * Math.min(1, w / h))); pcam.position.set(0, 0, dist); pcam.lookAt(0, 0, 0); pcam.updateProjectionMatrix();
  const y = VH - (rect.y + rect.h); renderer.setViewport(rect.x, y, w, h); renderer.setScissor(rect.x, y, w, h); renderer.render(pscene, pcam); g.visible = false;
}
function renderAll(dt) {
  const t = clock.t; renderer.setScissorTest(false); renderer.setViewport(0, 0, VW, VH); renderer.clear(true, true, true);
  renderer.render(scene, camera);
  renderer.setScissorTest(true);
  for (const r of rects.clear) { const y = VH - (r.y + r.h); renderer.setViewport(r.x, y, r.w, r.h); renderer.setScissor(r.x, y, r.w, r.h); renderer.clear(true, true, true); }
  if (state === 'title') {
    const r = rects.hero; if (r && r.w > 10) { heroGroup.visible = true; heroGroup.rotation.set(0.5, t * 0.35, 0); heroPieces.forEach((g, i) => { const a = g.userData.a; g.position.set(Math.cos(a) * 4.7, Math.sin(a * 2 + t * 1.6) * 0.3, Math.sin(a) * 4.7); g.rotation.set(-0.5, -t * 0.35, 0); });
      pcam.fov = 24; pcam.aspect = r.w / r.h; pcam.position.set(0, 0.5, 19); pcam.lookAt(0, 0.0, 0); pcam.updateProjectionMatrix(); pcam.fov = 28; const y = VH - (r.y + r.h); renderer.setViewport(r.x, y, r.w, r.h); renderer.setScissor(r.x, y, r.w, r.h); renderer.render(pscene, pcam); heroGroup.visible = false; }
  } else if (game) {
    drawPreview(rects.hold, game.hold, game.holdUsed, t, 1);
    for (let i = 0; i < 5; i++) { const r = rects.next[i]; if (r && r.w > 2 && game.queue[i]) drawPreview(r, game.queue[i], false, t, i === 0 ? 1 : 0.9); }
  }
  renderer.setScissorTest(false);
}
window.__t3 = { get game() { return game; }, set game(v) { game = v; }, sfx, S, rects: () => rects, grid: () => grid, perf, renderer, scene, camera, handleEvents, startGame, pauseGame, resumeGame, goHome, act, get state() { return state; }, setState: s => { state = s; }, syncField, onClear, shakeP, clock, pop, flash, relayout, get mode() { return mode; }, best, setPR(v) { pr = v; renderer.setPixelRatio(v); relayout(); } };

// ------------------------------------------------------------------ boot
setHue(215); renderChips(); refreshTitle(); wellGroup.visible = false; relayout(); rig.first = true; setTimeout(relayout, 300); document.fonts && document.fonts.ready.then(relayout);
requestAnimationFrame(frame);
if (Q.has('auto')) setTimeout(() => startGame(Q.get('auto')), 100);
