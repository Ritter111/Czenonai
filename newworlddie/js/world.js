// NewWorldDie — overworld: fused continent terrain, water, grass, resources, day/night
import { THREE, makeNoise, mulberry, clamp, lerp, smooth, InstProp, ASSETS, prop } from './core.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { REGIONS } from './data.js';

export const HALF = 260, RES = 1; // world spans -260..260, height grid every 1 unit
const GN = HALF * 2 / RES + 1;
const RIDS = Object.keys(REGIONS);

const BCOL = { // [base, variation, accent]
  meadow: [0x9ccf68, 0xb4de7e, 0x8cc25c], moon: [0x2e5e58, 0x3f7a6e, 0x274a52], mesa: [0xc8653a, 0xe08a4e, 0xa94e2c],
  frost: [0xe6eff6, 0xc9dceb, 0xf6fbff], swamp: [0x58692c, 0x6e7f36, 0x435423], coast: [0xe9d59c, 0xf2e2b0, 0xd8c286],
};
const GRASS_TINT = { meadow: 0x94c962, moon: 0x4b8f86, mesa: 0xe8c06a, frost: 0xeef6ff, swamp: 0x768a33, coast: 0xb9c36a };

// spatial hash for nodes / colliders
export class Grid {
  constructor(cell = 8) { this.c = cell; this.m = new Map(); }
  key(x, z) { return Math.floor(x / this.c) + ',' + Math.floor(z / this.c); }
  add(o) { const k = this.key(o.x, o.z); o._k = k; let a = this.m.get(k); if (!a) this.m.set(k, a = []); a.push(o); }
  remove(o) { const a = this.m.get(o._k); if (a) { const i = a.indexOf(o); if (i >= 0) a.splice(i, 1); } }
  query(x, z, r, out = []) {
    const c = this.c, x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c), z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const a = this.m.get(i + ',' + j); if (a) for (const o of a) out.push(o); }
    return out;
  }
}

// resource node definitions
export const NODE = {
  tree:     { tool: 'axe', hp: 5, drop: { wood: [3, 4] }, extra: { stick: 0.5 }, r: 0.8, re: 150, n: 'ต้นไม้' },
  rock:     { tool: 'pick', hp: 5, drop: { stone: [2, 4] }, extra: { pebble: 0.6 }, r: 1.0, re: 160, n: 'หินก้อนใหญ่' },
  ore:      { tool: 'pick', hp: 6, drop: { copper: [2, 3], stone: [1, 1] }, r: 1.0, re: 200, n: 'หินแร่ทองแดง' },
  crystal:  { tool: 'pick', tier: 2, hp: 6, drop: { crystal: [2, 3] }, r: 0.9, re: 220, n: 'ผลึกน้ำแข็ง' },
  bush:     { hp: 1, drop: { berry: [2, 3], fiber: [0, 1] }, r: 0.6, re: 90, n: 'พุ่มเบอร์รี่' },
  tallgrass:{ hp: 1, drop: { fiber: [2, 3] }, r: 0, re: 60, n: 'พงหญ้าสูง' },
  herb:     { hp: 1, drop: { herb: [1, 2] }, r: 0, re: 80, n: 'ดอกไม้สมุนไพร' },
  stick:    { hp: 1, drop: { stick: [1, 2] }, r: 0, re: 70, n: 'กิ่งไม้' },
  pebble:   { hp: 1, drop: { pebble: [1, 2] }, r: 0, re: 70, n: 'ก้อนหินเล็ก' },
  mushroom: { hp: 1, drop: { mushroom: [1, 2] }, r: 0, re: 90, n: 'เห็ดเรืองแสง' },
  moonleaf: { hp: 1, drop: { moonleaf: [1, 2], fiber: [0, 1] }, r: 0.5, re: 110, n: 'พุ่มใบจันทรา' },
  cactus:   { tool: 'axe', hp: 2, drop: { fiber: [2, 4] }, r: 0.6, re: 120, n: 'กระบองเพชร' },
};

function colorGeo(g, col) {
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
  const c = new THREE.Color(col), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
function part(g, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
  return colorGeo(g, col);
}
// procedural small props
export function procGeo(kind, R = Math.random) {
  const P = [];
  if (kind === 'bush') {
    for (let i = 0; i < 5; i++) { const a = i * 1.3; P.push(part(new THREE.IcosahedronGeometry(0.55, 1), i % 2 ? 0x3f8f3a : 0x4fa645, Math.cos(a) * 0.4, 0.5 + (i % 3) * 0.12, Math.sin(a) * 0.4)); }
    for (let i = 0; i < 9; i++) { const a = i * 2.4; P.push(part(new THREE.IcosahedronGeometry(0.11, 0), 0xe0304a, Math.cos(a) * 0.62, 0.45 + (i % 4) * 0.15, Math.sin(a) * 0.62)); }
  } else if (kind === 'tallgrass') {
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; P.push(part(new THREE.ConeGeometry(0.07, 1.1, 3), i % 2 ? 0x8bbf4a : 0x6fa63c, Math.cos(a) * 0.18, 0.55, Math.sin(a) * 0.18, Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35)); }
  } else if (kind === 'herb') {
    for (let i = 0; i < 4; i++) { const a = i * 1.6, d = i ? 0.32 : 0; P.push(part(new THREE.IcosahedronGeometry(0.36, 1), i % 2 ? 0x4c8f34 : 0x5ea43e, Math.cos(a) * d, 0.32 + (i ? 0 : 0.12), Math.sin(a) * d, 0, 0, 0, 1, 0.8, 1)); }
    for (let i = 0; i < 16; i++) { const a = i * 2.4, rr = 0.2 + (i % 4) * 0.12, y = 0.45 + (i % 3) * 0.12; P.push(part(new THREE.IcosahedronGeometry(0.075, 0), i % 5 ? 0xffd23a : 0xfff3b0, Math.cos(a) * rr, y, Math.sin(a) * rr)); }
  } else if (kind === 'stick') {
    P.push(part(new THREE.CylinderGeometry(0.05, 0.06, 1.1, 5), 0x8a5a2b, 0, 0.06, 0, 0, 0, Math.PI / 2));
    P.push(part(new THREE.CylinderGeometry(0.04, 0.05, 0.7, 5), 0x9b6a35, 0.1, 0.07, 0.18, 0, 0.9, Math.PI / 2));
  } else if (kind === 'pebble') {
    P.push(part(new THREE.DodecahedronGeometry(0.22, 0), 0x9aa0a6, 0, 0.1, 0, 0, 0, 0, 1, 0.6, 1));
    P.push(part(new THREE.DodecahedronGeometry(0.15, 0), 0x868c92, 0.28, 0.07, 0.12, 0, 0, 0, 1, 0.6, 1));
  } else if (kind === 'mushroom') {
    for (let i = 0; i < 4; i++) { const a = i * 1.7, r = i ? 0.35 : 0, s = i ? 0.7 : 1; P.push(part(new THREE.CylinderGeometry(0.07 * s, 0.09 * s, 0.5 * s, 6), 0xefe6d2, Math.cos(a) * r, 0.25 * s, Math.sin(a) * r)); P.push(part(new THREE.SphereGeometry(0.28 * s, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2), 0x6fe3d6, Math.cos(a) * r, 0.48 * s, Math.sin(a) * r)); }
  } else if (kind === 'moonleaf') {
    for (let i = 0; i < 6; i++) { const a = i * 1.05; P.push(part(new THREE.ConeGeometry(0.22, 0.9, 4), 0x9cc3ff, Math.cos(a) * 0.3, 0.45, Math.sin(a) * 0.3, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5)); }
    P.push(part(new THREE.IcosahedronGeometry(0.22, 0), 0xe8f2ff, 0, 0.8, 0));
  } else if (kind === 'crystal') {
    for (let i = 0; i < 5; i++) { const a = i * 1.26, r = i ? 0.45 : 0, h = i ? 1.0 : 1.7; P.push(part(new THREE.OctahedronGeometry(0.32, 0), i % 2 ? 0x8fe3ff : 0xc8f3ff, Math.cos(a) * r, h * 0.5, Math.sin(a) * r, Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3, 0.8, h * 1.6, 0.8)); }
  } else if (kind === 'cactus') {
    P.push(part(new THREE.CylinderGeometry(0.3, 0.34, 1.9, 8), 0x4f9a4a, 0, 0.95, 0)); P.push(part(new THREE.SphereGeometry(0.3, 8, 6), 0x5aab52, 0, 1.9, 0));
    P.push(part(new THREE.CylinderGeometry(0.17, 0.17, 0.55, 7), 0x4f9a4a, 0.42, 0.9, 0, 0, 0, Math.PI / 2)); P.push(part(new THREE.CylinderGeometry(0.17, 0.17, 0.6, 7), 0x5aab52, 0.66, 1.2, 0)); P.push(part(new THREE.SphereGeometry(0.17, 7, 5), 0x5aab52, 0.66, 1.5, 0));
    P.push(part(new THREE.CylinderGeometry(0.15, 0.15, 0.45, 7), 0x4f9a4a, -0.38, 1.25, 0, 0, 0, Math.PI / 2)); P.push(part(new THREE.CylinderGeometry(0.15, 0.15, 0.5, 7), 0x5aab52, -0.58, 1.5, 0)); P.push(part(new THREE.SphereGeometry(0.15, 7, 5), 0x5aab52, -0.58, 1.75, 0));
    P.push(part(new THREE.IcosahedronGeometry(0.12, 0), 0xff7aa8, 0, 2.18, 0));
  } else if (kind === 'oreNug') {
    for (let i = 0; i < 6; i++) { const a = i * 1.1; P.push(part(new THREE.OctahedronGeometry(0.16, 0), i % 2 ? 0xe0874a : 0xffb46b, Math.cos(a) * 0.55, 0.35 + (i % 3) * 0.25, Math.sin(a) * 0.55)); }
  }
  return mergeGeometries(P);
}
// Streaming instancer: draws only the instances near the player (cheap on phones)
const _Z = new THREE.Matrix4().makeScale(0, 0, 0), _S = new THREE.Matrix4();
export class StreamInst {
  constructor(scene, geo, mat, o = {}) { this.scene = scene; this.geo = geo; this.mat = mat; this.items = []; this.free = []; this.im = null; this.shadow = o.shadow ?? true; this.cap = 0; this.base = o.base || null; }
  ensure() {
    const need = this.items.length + 32;
    if (this.im && this.cap >= need) return;
    if (this.im) { this.scene.remove(this.im); this.im.dispose(); }
    this.cap = Math.max(64, Math.ceil(need * 1.5));
    const im = this.im = new THREE.InstancedMesh(this.geo, this.mat, this.cap); im.count = 0; im.castShadow = this.shadow; im.receiveShadow = true; im.frustumCulled = false;
    this.scene.add(im);
  }
  mtx(x, y, z, rot, s) { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(s, s, s)); if (this.base) m.multiply(this.base); return m; }
  add(x, y, z, rot = 0, s = 1) {
    const it = { m: this.mtx(x, y, z, rot, s), x, z, vis: true, slot: -1 }; let i;
    if (this.free.length) { i = this.free.pop(); this.items[i] = it; } else { i = this.items.length; this.items.push(it); }
    if (this.im) this.refresh(); return i;
  }
  refresh(px = this.px, pz = this.pz, R = this.R) {
    if (px === undefined) return; this.px = px; this.pz = pz; this.R = R; this.ensure();
    const im = this.im, R2 = R * R; let n = 0;
    for (const it of this.items) { const dx = it.x - px, dz = it.z - pz; if (!it.dead && dx * dx + dz * dz < R2) { it.slot = n; im.setMatrixAt(n, it.vis ? it.m : _Z); n++; } else it.slot = -1; }
    im.count = n; im.instanceMatrix.needsUpdate = true;
  }
  set(i, v) { const it = this.items[i]; it.vis = v; if (this.im && it.slot >= 0) { this.im.setMatrixAt(it.slot, v ? it.m : _Z); this.im.instanceMatrix.needsUpdate = true; } }
  setScaled(i, k) { const it = this.items[i]; if (!this.im || it.slot < 0) return; _S.copy(it.m).multiply(new THREE.Matrix4().makeScale(k, k, k)); this.im.setMatrixAt(it.slot, _S); this.im.instanceMatrix.needsUpdate = true; }
  remove(i) { this.set(i, false); this.items[i].dead = true; this.free.push(i); }
  setVisible(v) { if (this.im) this.im.visible = v; }
}
export const ProcInst = StreamInst;
// a KayKit prop split into streamed parts
export class PropStream {
  constructor(scene, pack, name, h, tint) {
    const g = prop(pack, name, h); g.updateMatrixWorld(true); this.parts = [];
    g.traverse(o => { if (!o.isMesh) return; let mat = o.material; if (tint) { mat = mat.clone(); mat.color = new THREE.Color(tint); } this.parts.push(new StreamInst(scene, o.geometry, mat, { base: o.matrixWorld.clone() })); });
    this.def = { pack, name, h, tint };
  }
  add(x, y, z, r, s) { let i; for (const p of this.parts) i = p.add(x, y, z, r, s); return i; }
  refresh(px, pz, R) { for (const p of this.parts) p.refresh(px, pz, R); }
  set(i, v) { for (const p of this.parts) p.set(i, v); } setScaled(i, k) { for (const p of this.parts) p.setScaled(i, k); }
  remove(i) { for (const p of this.parts) p.remove(i); } setVisible(v) { for (const p of this.parts) p.setVisible(v); }
}

// ---------- painterly procedural vegetation & rocks (Tessera-like soft shapes) ----------
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function blob(r, cx, cy, cz, sx = 1, sy = 1, sz = 1, jit = 0.18, detail = 1) {
  const g = new THREE.IcosahedronGeometry(r, detail); const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + (hash3(Math.round(x * 50), Math.round(y * 50), Math.round(z * 50)) - 0.5) * jit * 2;
    p.setXYZ(i, cx + x * k * sx, cy + y * k * sy, cz + z * k * sz);
    const l = Math.hypot(x * sy * sz, y * sx * sz, z * sx * sy) || 1; n.setXYZ(i, x * sy * sz / l, y * sx * sz / l, z * sx * sy / l); // smooth "fluffy" normals
  }
  return g;
}
function paint(g, fn) { // per-vertex colour from position & normal
  const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { fn(col, p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i)); c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
  if (g.attributes.uv) g.deleteAttribute('uv');
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}
const C = (h) => new THREE.Color(h);
const TREE_STYLE = {
  round: { trunk: [0x6b4a2e, 0x8a6240], dark: 0x2a5e24, light: 0x86c24a, th: [2.0, 2.6], tr: 0.3 },
  tall: { trunk: [0x3e3340, 0x5a4a5a], dark: 0x123446, light: 0x3f8aa0, th: [2.8, 3.4], tr: 0.3 },
  willow: { trunk: [0x4f4030, 0x6a5840], dark: 0x243214, light: 0x627a30, th: [2.0, 2.4], tr: 0.34 },
  pine: { trunk: [0x5a4030, 0x7a5a40], dark: 0x2c5446, light: 0x6f9e82, th: [0.9, 1.1], tr: 0.22 },
  acacia: { trunk: [0x6a4a30, 0x8a6a48], dark: 0x4f6a22, light: 0x9fb84e, th: [2.6, 3.0], tr: 0.2 },
  blossom: { trunk: [0x6b4a3a, 0x8a6250], dark: 0xd86f9a, light: 0xffd3e4, th: [2.0, 2.4], tr: 0.28 },
};
export function treeGeo(style, seed) {
  const R = mulberry(seed), S = TREE_STYLE[style], parts = [];
  const th = S.th[0] + R() * (S.th[1] - S.th[0]), lean = (R() - 0.5) * (style === 'acacia' ? 0.5 : 0.15);
  const tg = new THREE.CylinderGeometry(S.tr * 0.65, S.tr, th, 7, 3); tg.translate(0, th / 2, 0);
  { const p = tg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + lean * y * y / th); } }
  parts.push(paint(tg, (c, x, y) => c.copy(C(S.trunk[0])).lerp(C(S.trunk[1]), y / th * 0.8)));
  const top = new THREE.Vector3(lean * th, th, 0), blobs = [];
  if (style === 'round' || style === 'blossom') { const n = 5 + Math.floor(R() * 3); blobs.push([1.45 + R() * 0.3, 0, 1.2, 0, 1, 0.9, 1]); for (let i = 0; i < n; i++) { const a = i / n * 6.28 + R(), d = 0.9 + R() * 0.5; blobs.push([0.95 + R() * 0.45, Math.cos(a) * d, 0.7 + R() * 1.0, Math.sin(a) * d, 1, 0.85, 1]); } }
  else if (style === 'tall') { for (let t = 0; t < 4; t++) { const y = 0.3 + t * 1.15, r = 1.35 - t * 0.22; for (let i = 0; i < 3; i++) { const a = i * 2.1 + t, d = 0.45; blobs.push([r * (0.8 + R() * 0.3), Math.cos(a) * d, y, Math.sin(a) * d, 1, 0.9, 1]); } } }
  else if (style === 'willow') { for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28, d = 1.1; blobs.push([1.0 + R() * 0.4, Math.cos(a) * d, 0.5 + R() * 0.5, Math.sin(a) * d, 1.15, 0.75, 1.15]); } blobs.push([1.4, 0, 1.0, 0, 1.1, 0.7, 1.1]); }
  else if (style === 'acacia') { for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + R(), d = 1.2 + R() * 0.5; blobs.push([0.9 + R() * 0.3, Math.cos(a) * d, 0.25, Math.sin(a) * d, 1.3, 0.42, 1.3]); } blobs.push([1.2, 0, 0.45, 0, 1.4, 0.45, 1.4]); }
  let yMin = 1e9, yMax = -1e9;
  const cg = [];
  if (style === 'pine') {
    for (let t = 0; t < 4; t++) { const r = 1.7 - t * 0.36, h = 1.9 - t * 0.2, y = 0.6 + t * 1.1; const g = new THREE.ConeGeometry(r, h, 9, 2); g.translate(top.x, top.y + y, 0); cg.push(g); }
  } else for (const [r, x, y, z, sx, sy, sz] of blobs) cg.push(blob(r, top.x + x, top.y + y, top.z + z, sx, sy, sz, 0.12, 2));
  for (const g of cg) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { yMin = Math.min(yMin, p.getY(i)); yMax = Math.max(yMax, p.getY(i)); } }
  const hue = (R() - 0.5) * 0.04;
  for (const g of cg) {
    const tint = C(S.dark).offsetHSL(hue + (R() - 0.5) * 0.03, 0, (R() - 0.5) * 0.06), lt = C(S.light).offsetHSL(hue, 0, 0);
    paint(g, (c, x, y, z, nx, ny) => {
      const t = clamp(0.25 + ny * 0.45 + (y - yMin) / (yMax - yMin + 0.01) * 0.45, 0, 1);
      c.copy(tint).lerp(lt, t * t * (3 - 2 * t));
      if (style === 'pine' && ny > 0.35) c.lerp(C(0xf4f9ff), smooth(0.35, 0.7, ny));
      if (style === 'blossom' && hash3(x * 9, y * 9, z * 9) > 0.86) c.set(0xffffff);
    });
    if (style === 'willow') { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < top.y + 0.6) p.setY(i, p.getY(i) - 0.35); }
    parts.push(g);
  }
  const out = mergeGeometries(parts.map(g => g.index ? g.toNonIndexed() : g));
  return out;
}
const ROCK_STYLE = { meadow: [0x868b8f, 0x7fae4a], mesa: [0xb6633c, 0xdc915a], frost: [0x8496a6, 0xf6faff], swamp: [0x596052, 0x6f8a3a], coast: [0xa49d8e, 0xd8cfb4], moon: [0x5f6a7a, 0x7fb0c8] };
export function rockGeo(style, seed, big = 1) {
  const R = mulberry(seed), parts = [], st = ROCK_STYLE[style] || ROCK_STYLE.meadow;
  const n = 1 + Math.floor(R() * 2);
  for (let i = 0; i < n; i++) {
    const r = (i ? 0.55 : 0.9) * big, x = i ? (R() - 0.5) * 1.3 : 0, z = i ? (R() - 0.5) * 1.1 : 0;
    const g = blob(r, x, r * 0.45, z, 1.25 + R() * 0.2, 0.75 + R() * 0.2, 1.05, 0.22, 1);
    paint(g, (c, px, py, pz, nx, ny) => { c.set(st[0]).offsetHSL(0, 0, (hash3(px * 3, py * 3, pz * 3) - 0.5) * 0.06); if (style === 'mesa') c.lerp(C(0x8f4a2a), (Math.sin(py * 9) * 0.5 + 0.5) * 0.25); c.lerp(C(st[1]), smooth(0.45, 0.8, ny)); c.multiplyScalar(0.8 + 0.25 * (ny * 0.5 + 0.5)); });
    parts.push(g);
  }
  return mergeGeometries(parts);
}
function shrubGeo(dark, light, seed) {
  const R = mulberry(seed), parts = [];
  const n = 3 + Math.floor(R() * 2);
  for (let i = 0; i < n; i++) { const a = i / n * 6.28, d = i ? 0.45 : 0; parts.push(paint(blob(0.45 + R() * 0.2, Math.cos(a) * d, 0.35 + R() * 0.15, Math.sin(a) * d, 1, 0.85, 1, 0.2), (c, x, y, z, nx, ny) => c.set(dark).lerp(C(light), clamp(0.2 + ny * 0.6 + y * 0.3, 0, 1)))); }
  return mergeGeometries(parts);
}
function stumpGeo() {
  const g = new THREE.CylinderGeometry(0.3, 0.38, 0.5, 9); g.translate(0, 0.25, 0);
  return paint(g.toNonIndexed(), (c, x, y, z, nx, ny) => c.set(ny > 0.9 ? 0xd8b07a : 0x6b4a2e));
}
const windMat = (uni, emissive, map) => {
  const m = map ? new THREE.MeshLambertMaterial({ map, color: 0xcfcfcf }) : new THREE.MeshLambertMaterial({ vertexColors: true }); if (emissive) { m.emissive = new THREE.Color(emissive); m.emissiveIntensity = 0.18; }
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = uni.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
vec4 ip=instanceMatrix*vec4(0.,0.,0.,1.); float hgt=max(0.,position.y-1.6);
transformed.x+=sin(uTime*1.3+ip.x*0.21+ip.z*0.17)*0.045*hgt; transformed.z+=cos(uTime*1.1+ip.z*0.19)*0.03*hgt;`);
  };
  return m;
};

export class World {
  constructor(scene, seed = 7, quality = 1) {
    this.scene = scene; this.seed = seed; this.q = quality;
    this.N = makeNoise(seed); this.N2 = makeNoise(seed + 11); this.N3 = makeNoise(seed + 23);
    this.uni = { uTime: { value: 0 }, uPlayer: { value: new THREE.Vector2() }, uNight: { value: 0 } };
    this.nodes = new Grid(8); this.colliders = new Grid(8); this.allNodes = [];
    this.group = new THREE.Group(); scene.add(this.group);
  }
  fbm(n, x, z, o = 4) { let s = 0, a = 1, f = 1, t = 0; for (let i = 0; i < o; i++) { s += a * n(x * f, z * f); t += a; a *= 0.5; f *= 2.03; } return s / t; }
  weights(x, z) {
    const N2 = this.N2, wx = x + N2(x * 0.007, z * 0.007) * 40, wz = z + N2(x * 0.007 + 71, z * 0.007 - 13) * 40;
    const w = {}; let s = 0;
    for (const id of RIDS) { const c = REGIONS[id].c, dx = wx - c[0], dz = wz - c[1]; const sg = id === 'meadow' ? 95 : 75; const v = Math.exp(-(dx * dx + dz * dz) / (2 * sg * sg)); w[id] = v; s += v; }
    for (const id of RIDS) w[id] /= s + 1e-9; return w;
  }
  rawHeight(x, z, w) {
    const N = this.N, f = (sc, o = 4) => this.fbm(N, x * sc, z * sc, o);
    const hM = 1.7 + f(0.012) * 2.2 + f(0.06, 2) * 0.35;
    const hMoon = 2.4 + f(0.016) * 3.2;
    const t = (f(0.009, 3) * 0.5 + 0.5) * 5, fl = Math.floor(t), fr = t - fl; const hMesa = 2.2 + (fl + smooth(0.72, 0.98, fr)) * 2.3 + f(0.08, 2) * 0.25;
    const hFrost = 6.5 + f(0.01) * 3.5 + Math.abs(f(0.03, 3)) * 2.5;
    const hSwamp = 0.4 + f(0.035, 3) * 0.95;
    const hCoast = 0.7 + f(0.02, 3) * 0.8;
    let h = w.meadow * hM + w.moon * hMoon + w.mesa * hMesa + w.frost * hFrost + w.swamp * hSwamp + w.coast * hCoast;
    // island mask
    const a = Math.atan2(z, x), R = 212 + this.N3(Math.cos(a) * 1.6, Math.sin(a) * 1.6) * 26 + this.N3(Math.cos(a) * 5, Math.sin(a) * 5) * 8 - Math.max(0, z) * 0.08;
    const d = Math.hypot(x, z) / R, m = smooth(1.02, 0.86, d);
    // smooth beach shelf near the coast
    h = lerp(-7.5, h, m); if (m < 1 && m > 0) h = lerp(h, Math.min(h, 0.9), smooth(0.25, 0.75, 1 - m) * 0.6);
    return h;
  }
  generate(onProgress) {
    const H = this.hgt = new Float32Array(GN * GN), B = this.bio = new Uint8Array(GN * GN), C = this.col = new Uint8Array(GN * GN * 3);
    const tmp = new THREE.Color(), c2 = new THREE.Color(), cols = {};
    for (const id of RIDS) cols[id] = BCOL[id].map(v => new THREE.Color(v));
    for (let j = 0; j < GN; j++) {
      const z = -HALF + j * RES;
      for (let i = 0; i < GN; i++) {
        const x = -HALF + i * RES, w = this.weights(x, z), h = this.rawHeight(x, z, w), k = j * GN + i;
        H[k] = h; let best = 0, bid = 0;
        tmp.setRGB(0, 0, 0);
        const v = this.N(x * 0.09, z * 0.09) * 0.5 + 0.5, v2 = this.N(x * 0.025 + 9, z * 0.025) * 0.5 + 0.5;
        RIDS.forEach((id, n) => { const ww = w[id]; if (ww > best) { best = ww; bid = n; } c2.copy(cols[id][0]).lerp(cols[id][1], v).lerp(cols[id][2], v2 * 0.5); tmp.r += c2.r * ww; tmp.g += c2.g * ww; tmp.b += c2.b * ww; });
        B[k] = bid;
        const dt = this.dirt(x, z, w); if (dt > 0) tmp.lerp(new THREE.Color(RIDS[bid] === 'moon' ? 0x5a6a68 : 0xb58459), dt * 0.7);
        if (h < 1.1) tmp.lerp(cols.coast[0], smooth(1.1, 0.4, h) * (RIDS[bid] === 'swamp' ? 0.25 : 1));
        if (h < 0) tmp.lerp(new THREE.Color(0xc9b98a), 0.5);
        C[k * 3] = tmp.r * 255; C[k * 3 + 1] = tmp.g * 255; C[k * 3 + 2] = tmp.b * 255;
      }
      if (onProgress && j % 40 === 0) onProgress(j / GN);
    }
    // slope rock tint
    for (let j = 1; j < GN - 1; j++) for (let i = 1; i < GN - 1; i++) {
      const k = j * GN + i, s = Math.hypot(H[k + 1] - H[k - 1], H[k + GN] - H[k - GN]) * 0.5;
      if (s > 0.55) { const t = smooth(0.55, 1.2, s), rc = RIDS[B[k]] === 'mesa' ? [168, 82, 48] : RIDS[B[k]] === 'frost' ? [150, 170, 190] : [120, 112, 98]; for (let q = 0; q < 3; q++) C[k * 3 + q] = lerp(C[k * 3 + q], rc[q], t); }
    }
  }
  dirt(x, z, w) {
    w = w || null; const n = this.N(x * 0.035 + 211, z * 0.035 - 77) * 0.5 + 0.5 + this.N(x * 0.12, z * 0.12) * 0.08;
    let k = smooth(0.71, 0.77, n); if (!k) return 0;
    const rg = w ? (w.meadow + w.moon * 0.6 + w.swamp * 0.4) : ({ meadow: 1, moon: 0.6, swamp: 0.4 }[this.region(x, z)] || 0);
    return k * clamp(rg * 1.4, 0, 1);
  }
  height(x, z) {
    const fx = (x + HALF) / RES, fz = (z + HALF) / RES;
    if (fx < 0 || fz < 0 || fx >= GN - 1 || fz >= GN - 1) return -8;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, H = this.hgt, k = j * GN + i;
    return lerp(lerp(H[k], H[k + 1], u), lerp(H[k + GN], H[k + GN + 1], u), v);
  }
  region(x, z) { const fx = Math.round((x + HALF) / RES), fz = Math.round((z + HALF) / RES); if (fx < 0 || fz < 0 || fx >= GN || fz >= GN) return 'coast'; return RIDS[this.bio[fz * GN + fx]]; }
  slope(x, z) { return Math.hypot(this.height(x + 1, z) - this.height(x - 1, z), this.height(x, z + 1) - this.height(x, z - 1)) * 0.5; }

  buildTerrain() {
    const seg = this.q > 0.7 ? 260 : 200, size = HALF * 2;
    const g = new THREE.PlaneGeometry(size, size, seg, seg); g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i); p.setY(i, this.height(x, z));
      const fx = Math.round((x + HALF) / RES), fz = Math.round((z + HALF) / RES), k = (clamp(fz, 0, GN - 1) * GN + clamp(fx, 0, GN - 1)) * 3;
      col[i * 3] = Math.pow(this.col[k] / 255, 2.2); col[i * 3 + 1] = Math.pow(this.col[k + 1] / 255, 2.2); col[i * 3 + 2] = Math.pow(this.col[k + 2] / 255, 2.2);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const uni = this.uni;
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = uni.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWP; uniform float uTime;
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
float pn=vn(vWP.xz*0.35)*0.6+vn(vWP.xz*1.3)*0.4; diffuseColor.rgb*=0.88+pn*0.24;
float st=vn(vWP.xz*2.7+7.); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.12,step(0.82,st)*0.6);`)
        .replace('#include <opaque_fragment>', `float cl=vn(vWP.xz*0.018+vec2(uTime*0.012,uTime*0.006))*0.65+vn(vWP.xz*0.05+vec2(uTime*0.02,0.))*0.35; outgoingLight*=1.0-smoothstep(0.55,0.8,cl)*0.28;
#include <opaque_fragment>`);
    };
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; this.group.add(m); this.terrain = m;
    // height texture (for water depth + minimap)
    const TN = 512, data = new Uint8Array(TN * TN * 4);
    for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) {
      const x = -HALF + (i + 0.5) / TN * HALF * 2, z = -HALF + (j + 0.5) / TN * HALF * 2, h = this.height(x, z), k = (j * TN + i) * 4;
      data[k] = clamp((h + 8) / 28 * 255, 0, 255); data[k + 3] = 255;
    }
    this.hTex = new THREE.DataTexture(data, TN, TN); this.hTex.magFilter = THREE.LinearFilter; this.hTex.minFilter = THREE.LinearFilter; this.hTex.needsUpdate = true;
  }
  buildWater() {
    const g = new THREE.PlaneGeometry(1600, 1600, 1, 1); g.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uH: { value: null }, uSun: { value: new THREE.Color(1, 1, 1) }, uNight: { value: 0 } }]),
      vertexShader: `varying vec3 vWP;
#include <fog_pars_vertex>
void main(){ vec4 wp=modelMatrix*vec4(position,1.); vWP=wp.xyz; vec4 mvPosition=viewMatrix*wp; gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
      fragmentShader: `uniform float uTime; uniform sampler2D uH; uniform vec3 uSun; uniform float uNight; varying vec3 vWP;
#include <fog_pars_fragment>
float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
void main(){
 vec2 uv=(vWP.xz+${HALF.toFixed(1)})/${(HALF * 2).toFixed(1)};
 float h=-8.;
 if(uv.x>0.&&uv.y>0.&&uv.x<1.&&uv.y<1.) h=texture2D(uH,uv).r*28.-8.;
 float d=max(0.,-h);
 vec3 shallow=vec3(0.36,0.86,0.80), mid=vec3(0.13,0.62,0.70), deep=vec3(0.07,0.33,0.55);
 vec3 c=mix(shallow,mid,smoothstep(0.,1.6,d)); c=mix(c,deep,smoothstep(1.6,7.,d));
 float w=vn(vWP.xz*0.45+vec2(uTime*0.35,uTime*0.2))*0.5+vn(vWP.xz*1.1-vec2(uTime*0.4,-uTime*0.25))*0.5;
 c+=vec3(0.08)*smoothstep(0.55,0.95,w);
 float foam=smoothstep(0.45,0.0,d)*(0.55+0.45*sin(d*24.-uTime*2.2+w*4.));
 foam+=smoothstep(0.08,0.,d);
 c=mix(c,vec3(0.97,0.99,1.),clamp(foam,0.,1.)*0.85);
 float sp=pow(vn(vWP.xz*2.3+uTime*0.6),18.)*2.;
 c+=sp*(1.-uNight)*0.6;
 c*=uSun;
 float a=mix(0.55,0.93,smoothstep(0.,2.5,d)); a=max(a,clamp(foam,0.,1.)*0.9);
 gl_FragColor=vec4(c,a);
 #include <fog_fragment>
}`,
    });
    mat.uniforms.uH.value = this.hTex; this.waterMat = mat;
    const m = new THREE.Mesh(g, mat); m.position.y = 0; m.renderOrder = 2; this.group.add(m); this.water = m;
  }
  buildGrass() {
    const blades = [];
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2 + Math.random() * 0.4, h = 0.3 + Math.random() * 0.26, lean = 0.16;
      const g = new THREE.BufferGeometry(), w = 0.085;
      const ca = Math.cos(a), sa = Math.sin(a);
      const A = [-w * sa, 0, w * ca], B2 = [w * sa, 0, -w * ca], T = [ca * lean, h, sa * lean], lo = [0.6, 0.66, 0.54], hi = [1.12, 1.1, 0.92];
      g.setAttribute('position', new THREE.Float32BufferAttribute([...A, ...B2, ...T, ...B2, ...A, ...T], 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute([...lo, ...lo, ...hi, ...lo, ...lo, ...hi], 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
      g.translate(Math.cos(a) * 0.08, 0, Math.sin(a) * 0.08);
      blades.push(g);
    }
    const geo = ASSETS.veg.grass_lo || mergeGeometries(blades);   // v0.3: Tripo grass tuft (light/dark only — tinted per region below)
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const uni = this.uni;
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = uni.uTime; sh.uniforms.uPlayer = uni.uPlayer;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec2 uPlayer;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
vec4 ip=instanceMatrix*vec4(0.,0.,0.,1.);
float sw=sin(uTime*1.8+ip.x*0.35+ip.z*0.27)*0.5+sin(uTime*3.1+ip.x*0.9)*0.2;
transformed.x+=sw*0.14*position.y; transformed.z+=sw*0.07*position.y;
vec2 dp=ip.xz-uPlayer; float dl=length(dp); float push=smoothstep(1.3,0.2,dl);
transformed.xz+=normalize(dp+0.001)*push*position.y*0.9; transformed.y*=1.-push*0.45;`);
    };
    const n = this.q > 0.7 ? 16000 : 8000;
    const im = new THREE.InstancedMesh(geo, mat, n); im.frustumCulled = false; im.receiveShadow = true;
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.grass = im; this.grassN = n; this.grassSide = this.q > 0.7 ? 70 : 56; this.group.add(im);
    const R = mulberry(5); this.grassOff = []; for (let i = 0; i < n; i++) this.grassOff.push([R(), R(), R() * 6.28, 0.7 + R() * 0.7]);
    this.grassCenter = new THREE.Vector2(1e9, 1e9);
    this.flowerIM = null;
    // decorative flowers (meadow yellow fields)
    const fg = mergeGeometries([part(new THREE.CylinderGeometry(0.015, 0.015, 0.35, 3), 0x4f9a3a, 0, 0.17, 0), part(new THREE.IcosahedronGeometry(0.08, 0), 0xffffff, 0, 0.37, 0, 0, 0, 0, 1, 0.5, 1)]);
    const fm = new THREE.InstancedMesh(fg, new THREE.MeshLambertMaterial({ vertexColors: true }), 2400); fm.frustumCulled = false;
    fm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(2400 * 3), 3); this.flowerIM = fm; this.group.add(fm);
  }
  updateGrass(px, pz, force) {
    const side = this.grassSide;
    if (!force && Math.hypot(px - this.grassCenter.x, pz - this.grassCenter.y) < 7) return;
    const cx = Math.round(px / 4) * 4, cz = Math.round(pz / 4) * 4; this.grassCenter.set(cx, cz);
    if (this.streams) this.refreshStreams(px, pz);
    const im = this.grass, n = this.grassN, m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
    const grid = Math.ceil(Math.sqrt(n)), cell = side / grid, Y = new THREE.Vector3(0, 1, 0);
    const tints = {}; for (const id of RIDS) tints[id] = new THREE.Color(GRASS_TINT[id]);
    for (let k = 0; k < n; k++) {
      const gi = k % grid, gj = Math.floor(k / grid), o = this.grassOff[k];
      // world-anchored positions so grass doesn't swim as the window moves
      const wx = Math.floor((cx - side / 2) / cell) * cell + (gi + o[0]) * cell, wz = Math.floor((cz - side / 2) / cell) * cell + (gj + o[1]) * cell;
      const h = this.height(wx, wz), rg = this.region(wx, wz), sl = this.slope(wx, wz);
      let sc = o[3];
      const dens = this.N(wx * 0.05, wz * 0.05);
      if (h < 0.35 || sl > 1.1 || (rg === 'coast' && h < 1.4) || (rg === 'mesa' && dens < 0.1) || (rg === 'frost' && dens < 0.25) || this.dirt(wx, wz) > 0.5) sc = 0;
      if (rg === 'swamp' || rg === 'moon') sc *= 1.15; if (rg === 'mesa') sc *= 0.75;
      q.setFromAxisAngle(Y, o[2] * 7); s.set(sc, sc * (0.8 + o[1] * 0.6), sc); p.set(wx, h - 0.03, wz);
      m.compose(p, q, s); im.setMatrixAt(k, m);
      const patch = this.N(wx * 0.06 + 7, wz * 0.06) * 0.5 + 0.5; c.copy(tints[rg]).multiplyScalar(0.82 + patch * 0.3 + o[0] * 0.08); c.offsetHSL((patch - 0.5) * 0.03, 0, 0); im.setColorAt(k, c);
    }
    im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
    // flowers
    const fm = this.flowerIM, fc = [new THREE.Color(0xffd23d), new THREE.Color(0xfff3b8), new THREE.Color(0xff8fb1), new THREE.Color(0xb9a2ff)];
    for (let k = 0; k < 2400; k++) {
      const o = this.grassOff[k * 5 % n], wx = cx + (o[0] - 0.5) * side, wz = cz + (o[1] - 0.5) * side;
      const h = this.height(wx, wz), rg = this.region(wx, wz), f = this.N(wx * 0.04 + 30, wz * 0.04);
      let sc = (rg === 'meadow' && f > 0.15 && h > 0.6) ? 1 : (rg === 'moon' && f > 0.4 ? 0.8 : (rg === 'swamp' && f > 0.45 ? 0.8 : 0));
      if (this.isClearZone(wx, wz)) sc = 0;
      m.compose(p.set(wx, h, wz), q.identity(), s.set(sc, sc, sc)); fm.setMatrixAt(k, m);
      fm.setColorAt(k, rg === 'meadow' ? fc[k % 3 === 0 ? 1 : 0] : rg === 'moon' ? fc[3] : fc[2]);
    }
    fm.instanceMatrix.needsUpdate = true; fm.instanceColor.needsUpdate = true;
  }
  isClearZone(x, z) { if (!this.clearZones) return false; for (const c of this.clearZones) if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) return true; return false; }

  scatter(spawn) {
    const R = mulberry(this.seed * 13 + 1), sc = this.group, uni = this.uni;
    const lam = () => new THREE.MeshLambertMaterial({ vertexColors: true });
    const glow = (e, k = 0.55) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.emissive = new THREE.Color(e); m.emissiveIntensity = k; return m; };
    const S = this.streams = [];
    const mk = (geo, mat, o) => { const s = new StreamInst(sc, geo, mat, o); S.push(s); return s; };
    // trees: 3 variants per style
    const tv = (style, n, emissive) => { const m = windMat(uni, emissive); return Array.from({ length: n }, (_, i) => mk(treeGeo(style, 100 + i * 17 + style.length * 3), m)); };
    const vt = ASSETS.veg.tree ? [mk(ASSETS.veg.tree, windMat(uni, 0, ASSETS.veg.tree.userData.map))] : null;
    const vmat = (g, side) => g && g.userData.map ? new THREE.MeshLambertMaterial({ map: g.userData.map, color: 0xcfcfcf, side: side || THREE.FrontSide }) : new THREE.MeshLambertMaterial({ vertexColors: true, side: side || THREE.FrontSide });
    const T = { round: vt || tv('round', 4), blossom: tv('blossom', 2), tall: tv('tall', 3, 0x0a3040), willow: tv('willow', 3), pine: tv('pine', 3), acacia: tv('acacia', 2) };
    const rk = (style, n, big = 1) => Array.from({ length: n }, (_, i) => mk(rockGeo(style, 300 + i * 29 + style.length, big), lam()));
    const RK = { meadow: rk('meadow', 3), mesa: rk('mesa', 3, 1.1), frost: rk('frost', 3), swamp: rk('swamp', 2), coast: rk('coast', 2, 0.8), moon: rk('moon', 2) };
    const SH = { meadow: mk(shrubGeo(0x3f7a2c, 0x9ccf58, 1), lam(), { shadow: false }), meadow2: mk(shrubGeo(0x4a8a30, 0xb4dc68, 2), lam(), { shadow: false }), moon: mk(shrubGeo(0x1f4f5a, 0x7fc6d0, 3), glow(0x0a3040, 0.3), { shadow: false }), swamp: mk(shrubGeo(0x3a4a1f, 0x8fa64a, 4), lam(), { shadow: false }) };
    const P = {
      bush: mk(ASSETS.veg.bush || procGeo('bush'), vmat(ASSETS.veg.bush)), tallgrass: mk(ASSETS.veg.grass_hi || procGeo('tallgrass'), vmat(ASSETS.veg.grass_hi, THREE.DoubleSide), { shadow: false }), herb: mk(procGeo('herb'), lam(), { shadow: false }),
      stick: mk(procGeo('stick'), lam(), { shadow: false }), pebble: mk(procGeo('pebble'), lam(), { shadow: false }), mushroom: mk(procGeo('mushroom'), glow(0x2a8f88)),
      moonleaf: mk(procGeo('moonleaf'), glow(0x3b5fa8)), crystal: mk(procGeo('crystal'), glow(0x3aa7c9)), oreNug: mk(procGeo('oreNug'), glow(0x7a3510), { shadow: false }), cactus: mk(procGeo('cactus'), lam()),
      stump: mk(stumpGeo(), lam()),
    };
    const lily = new PropStream(sc, 'nature', 'waterlily_A', 0.035); S.push(lily);
    this.inst = { ...P, lily };
    const pickV = arr => arr[Math.floor(R() * arr.length)];
    const add = (type, ip, x, z, rot, s, extra) => {
      const y = this.height(x, z) - 0.05; const i = ip.add(x, y, z, rot, s);
      const d = NODE[type]; const n = { t: type, x, z, y, ip, i, hp: d.hp, r: d.r * s, s, dead: false, re: 0, extra };
      if (extra) n.ei = extra.add(x, y, z, rot, s);
      this.nodes.add(n); this.allNodes.push(n); if (n.r > 0) this.colliders.add({ x, z, r: n.r, node: n }); return n;
    };
    const deco = (ip, x, z, s) => ip.add(x, this.height(x, z) - 0.05, z, R() * 6.28, s);
    const step = 3.2;
    for (let z = -HALF + 4; z < HALF - 4; z += step) for (let x = -HALF + 4; x < HALF - 4; x += step) {
      const jx = x + (R() - 0.5) * step * 0.9, jz = z + (R() - 0.5) * step * 0.9, h = this.height(jx, jz);
      if (Math.hypot(jx - spawn.x, jz - spawn.z) < 7 || this.isClearZone(jx, jz)) continue;
      const rg = this.region(jx, jz), sl = this.slope(jx, jz), r = R(), rot = R() * 6.28;
      const forest = this.N(jx * 0.022 + 100, jz * 0.022) * 0.5 + 0.5;
      if (h < 0.15) { if ((rg === 'swamp' && r < 0.10 && h > -0.8) || (rg === 'coast' && r < 0.01 && h > -0.5)) lily.add(jx, 0.03, jz, rot, 0.8 + R()); continue; }
      if (sl > 1.3) continue;
      const pick = (arr) => { let acc = 0; for (const [p, f] of arr) { acc += p; if (r < acc) { f(); return; } } };
      const tree = (vars, s0 = 1) => () => { if (sl < 0.9) add('tree', pickV(vars), jx, jz, rot, s0 * (0.85 + R() * 0.4)); };
      const rock = (vars, s0 = 1) => () => add('rock', pickV(vars), jx, jz, rot, s0 * (0.75 + R() * 0.6));
      if (rg === 'meadow') pick([[0.12 * forest * forest * 2.2, tree(R() < 0.12 ? T.blossom : T.round)], [0.012, rock(RK.meadow)],
        [0.016, () => add('bush', P.bush, jx, jz, rot, 0.9 + R() * 0.3)], [0.035, () => add('tallgrass', P.tallgrass, jx, jz, rot, 0.9 + R() * 0.4)],
        [this.N(jx * 0.04 + 30, jz * 0.04) > 0.2 ? 0.06 : 0.006, () => add('herb', P.herb, jx, jz, rot, 0.9 + R() * 0.4)], [0.02, () => add('stick', P.stick, jx, jz, rot, 1)], [0.02, () => add('pebble', P.pebble, jx, jz, rot, 1)],
        [0.05 * forest + 0.01, () => deco(R() < 0.5 ? SH.meadow : SH.meadow2, jx, jz, 0.8 + R() * 0.7)]]);
      else if (rg === 'moon') pick([[0.2 * forest + 0.04, tree(T.tall)], [0.03, () => add('moonleaf', P.moonleaf, jx, jz, rot, 1 + R() * 0.3)], [0.012, rock(RK.moon)],
        [0.02, () => add('tallgrass', P.tallgrass, jx, jz, rot, 1)], [0.012, () => add('mushroom', P.mushroom, jx, jz, rot, 1)], [0.015, () => add('stick', P.stick, jx, jz, rot, 1)], [0.06, () => deco(SH.moon, jx, jz, 0.8 + R() * 0.8)]]);
      else if (rg === 'mesa') pick([[0.028, rock(RK.mesa, 1.1)], [0.03, () => add('ore', pickV(RK.mesa), jx, jz, rot, 0.9 + R() * 0.3, P.oreNug)],
        [0.022, () => add('cactus', P.cactus, jx, jz, rot, 0.8 + R() * 0.5)], [0.014, tree(T.acacia)], [0.015, () => add('stick', P.stick, jx, jz, rot, 1)], [0.015, () => add('pebble', P.pebble, jx, jz, rot, 1)]]);
      else if (rg === 'frost') pick([[0.09 * forest + 0.02, tree(T.pine, 1.6)], [0.028, () => add('crystal', P.crystal, jx, jz, rot, 0.9 + R() * 0.5)], [0.025, rock(RK.frost)], [0.01, () => add('pebble', P.pebble, jx, jz, rot, 1)]]);
      else if (rg === 'swamp') pick([[0.09 * forest + 0.02, tree(T.willow)], [0.04, () => add('mushroom', P.mushroom, jx, jz, rot, 0.9 + R() * 0.5)], [0.05, () => add('tallgrass', P.tallgrass, jx, jz, rot, 1.1)],
        [0.01, () => add('bush', P.bush, jx, jz, rot, 1)], [0.015, () => add('stick', P.stick, jx, jz, rot, 1)], [0.012, rock(RK.swamp)], [0.05, () => deco(SH.swamp, jx, jz, 0.8 + R() * 0.7)]]);
      else if (rg === 'coast') pick([[0.012, rock(RK.coast, 0.8)], [0.02, () => add('stick', P.stick, jx, jz, rot, 1)], [0.03, () => add('pebble', P.pebble, jx, jz, rot, 1)], [0.01, () => add('tallgrass', P.tallgrass, jx, jz, rot, 1)]]);
    }
    // guarantee starter materials around spawn
    const kinds = ['stick', 'pebble', 'tallgrass', 'stick', 'pebble', 'tallgrass', 'bush'];
    for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + R(), d = 8 + R() * 14, k = kinds[i % 7]; add(k, P[k], spawn.x + Math.cos(a) * d, spawn.z + Math.sin(a) * d, R() * 6, 1); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + 0.3, d = 16 + R() * 8; add('tree', pickV(T.round), spawn.x + Math.cos(a) * d, spawn.z + Math.sin(a) * d, R() * 6, 0.9 + R() * 0.3); }
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 1, d = 13; add('rock', pickV(RK.meadow), spawn.x + Math.cos(a) * d, spawn.z + Math.sin(a) * d, R() * 6, 1); }
    this.refreshStreams(spawn.x, spawn.z);
  }
  refreshStreams(px, pz) { const R = this.q > 0.7 ? 105 : 80; for (const s of this.streams) s.refresh(px, pz, R); }
  nearestNode(x, z, r, filter) {
    let best = null, bd = r * r;
    for (const n of this.nodes.query(x, z, r)) { if (n.dead || (filter && !filter(n))) continue; const d = (n.x - x) ** 2 + (n.z - z) ** 2 - (n.r * n.r); if (d < bd) { bd = d; best = n; } }
    return best;
  }
  killNode(n, now) {
    n.dead = true; n.re = now + NODE[n.t].re; n.ip.set(n.i, false); if (n.ei !== undefined) this.inst.oreNug.set(n.ei, false);
    if (n.t === 'tree') n.stump = this.inst.stump.add(n.x, n.y, n.z, 0, n.s);
  }
  respawn(now, px, pz) {
    for (const n of this.allNodes) {
      if (n.dead && now > n.re && Math.hypot(n.x - px, n.z - pz) > 22) {
        n.dead = false; n.hp = NODE[n.t].hp; n.ip.set(n.i, true); if (n.ei !== undefined) this.inst.oreNug.set(n.ei, true);
        if (n.stump !== undefined) { this.inst.stump.remove(n.stump); n.stump = undefined; }
      }
    }
  }
  // returns collision push for a circle
  collide(x, z, r, ignoreNode) {
    let ox = 0, oz = 0;
    for (const c of this.colliders.query(x, z, r + 4)) {
      if (c.node && (c.node.dead || c.node === ignoreNode)) continue;
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = r + c.r;
      if (d < m && d > 0.0001) { ox += dx / d * (m - d); oz += dz / d * (m - d); }
    }
    return [ox, oz];
  }
}

// ---------- sky / lighting / day-night ----------
export class Sky {
  constructor(scene, quality) {
    this.scene = scene;
    this.hemi = new THREE.HemisphereLight(0xdcefff, 0x7f9a55, 1.35); scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff1d6, 2.2); this.sun.castShadow = true;
    const ss = quality > 0.7 ? 2048 : 1024; this.sun.shadow.mapSize.set(ss, ss);
    const sc = this.sun.shadow.camera; sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 1; sc.far = 160;
    this.sun.shadow.bias = -0.0008; this.sun.shadow.normalBias = 0.04; this.sun.shadow.radius = 3;
    scene.add(this.sun); scene.add(this.sun.target);
    this.lantern = new THREE.PointLight(0xffb469, 0, 14, 1.6); scene.add(this.lantern);
    // shared pool of point lights (fixed count = no shader recompiles, cheap on phones)
    this.pool = []; for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xff9a4a, 0, 16, 1.5); scene.add(l); this.pool.push(l); }
    scene.fog = new THREE.Fog(0x9fd3f0, 70, 170);
    this.bg = new THREE.Color(); scene.background = this.bg;
    this.night = 0;
  }
  // t = 0..1 day fraction (0.25 sunrise, 0.5 noon, 0.75 sunset), regionW = weights at player
  update(t, target, w, inDungeon) {
    const sunA = (t - 0.25) * Math.PI * 2, el = Math.sin(sunA);
    const day = smooth(-0.12, 0.25, el), dusk = smooth(0.35, 0.0, Math.abs(el)) * smooth(-0.25, 0.05, el);
    this.night = 1 - day;
    const dir = new THREE.Vector3(Math.cos(sunA) * 0.6 + 0.25, Math.max(0.35, Math.abs(el)), 0.55).normalize();
    this.sun.position.copy(target).addScaledVector(dir, 70); this.sun.target.position.copy(target);
    const cDay = new THREE.Color(0xfff1d6), cDusk = new THREE.Color(0xff9a5a), cNight = new THREE.Color(0x7d96ff);
    const sc = cNight.clone().lerp(cDay, day).lerp(cDusk, dusk * 0.8);
    this.sun.color.copy(sc); this.sun.intensity = lerp(0.7, 2.0, day);
    const skyDay = new THREE.Color(0x9fd3f0), skyDusk = new THREE.Color(0xf3a07a), skyNight = new THREE.Color(0x101a3a);
    const sky = skyNight.clone().lerp(skyDay, day).lerp(skyDusk, dusk * 0.7);
    // regional mood
    const moon = w ? w.moon : 0, frost = w ? w.frost : 0, swamp = w ? w.swamp : 0, mesa = w ? w.mesa : 0;
    sky.lerp(new THREE.Color(0x2b4466), moon * 0.55).lerp(new THREE.Color(0xdfefff), frost * 0.45).lerp(new THREE.Color(0x8a9a6a), swamp * 0.4).lerp(new THREE.Color(0xf2c29a), mesa * 0.3);
    this.hemi.color.copy(new THREE.Color(0x5a6cb0).lerp(new THREE.Color(0xe2f1ff), day)).lerp(new THREE.Color(0x7aa0ff), moon * 0.4);
    this.hemi.groundColor.copy(new THREE.Color(0x283048).lerp(new THREE.Color(0x86a05a), day));
    this.hemi.intensity = lerp(0.9, 1.4, day) * (1 - moon * 0.12);
    this.sun.intensity *= (1 - moon * 0.3) * (1 - swamp * 0.12);
    this.bg.copy(sky); this.scene.fog.color.copy(sky);
    this.scene.fog.near = lerp(70, 45, Math.max(swamp, moon) * 0.6); this.scene.fog.far = lerp(170, 120, swamp * 0.7);
    this.lantern.position.copy(target).add(new THREE.Vector3(0, 2.4, 0.6)); this.lantern.intensity = (this.night * 1 + moon * 0.6) * 9;
    this.sunMul = lerp(0.35, 1, day);
    return { day, dusk, sky };
  }
}
