// NewWorldDie — core: noise, assets, model helpers, sprite FX, audio, icons
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
export { THREE, SkeletonUtils };

// ---------- seeded random + simplex noise ----------
export function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const G2 = (3 - Math.sqrt(3)) / 6, F2 = 0.5 * (Math.sqrt(3) - 1);
const grad = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
export function makeNoise(seed) {
  const r = mulberry(seed), p = new Uint8Array(512), perm = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1));[perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  return function (x, y) {
    const s = (x + y) * F2, i = Math.floor(x + s), j = Math.floor(y + s), t = (i + j) * G2;
    const x0 = x - (i - t), y0 = y - (j - t), i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255; let n = 0;
    let t0 = 0.5 - x0 * x0 - y0 * y0; if (t0 > 0) { const g = grad[p[ii + p[jj]] & 7]; t0 *= t0; n += t0 * t0 * (g[0] * x0 + g[1] * y0); }
    let t1 = 0.5 - x1 * x1 - y1 * y1; if (t1 > 0) { const g = grad[p[ii + i1 + p[jj + j1]] & 7]; t1 *= t1; n += t1 * t1 * (g[0] * x1 + g[1] * y1); }
    let t2 = 0.5 - x2 * x2 - y2 * y2; if (t2 > 0) { const g = grad[p[ii + 1 + p[jj + 1]] & 7]; t2 *= t2; n += t2 * t2 * (g[0] * x2 + g[1] * y2); }
    return 70 * n;
  };
}
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rand = (a, b) => a + Math.random() * (b - a);
export const angleLerp = (a, b, t) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * t; };

// ---------- assets ----------
const loader = new GLTFLoader();
export const ASSETS = { chars: {}, mobs: {}, anims: {}, packs: {}, fx: {}, veg: {} };
// characters made for this game (Tripo models fitted to the shared skeleton); they carry scene.userData.nwd = { height, hipsY, kayHipsY }
export const CUSTOM_CHARS = ['FoxGirl'];
export async function loadAll(onProgress) {
  const files = [
    ['anims', 'assets/anims.glb'], ['nature', 'assets/nature.glb'], ['build', 'assets/build.glb'], ['dungeon', 'assets/dungeon.glb'],
    ...['Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded'].map(c => ['char:' + c, 'assets/char_' + c + '.glb']),
    ...CUSTOM_CHARS.map(c => ['char:' + c, 'assets/char_' + c + '.glb']),
    ...['Skeleton_Minion', 'Skeleton_Warrior', 'Skeleton_Mage', 'Skeleton_Rogue'].map(c => ['mob:' + c, 'assets/mob_' + c + '.glb']),
  ];
  // vegetation made with Tripo (tools/veg_conv.py): decimated meshes with the paint baked into vertex colours
  const vegP = fetch('assets/veg.json').then(r => r.ok ? r.json() : null).then(v => { if (v) for (const k in v) ASSETS.veg[k] = vegGeo(v[k]); }).catch(e => console.warn('veg', e));
  const fxn = ['hit', 'sl_gold', 'sl_fire', 'sl_water', 'sl_wind', 'sl_dark', 'sl_lightning', 'erupt', 'fireball', 'swordring', 'star', 'swirl', 'tornado', 'wave', 'orbs', 'boltfan', 'firerain'];
  let done = 0; const total = files.length + fxn.length;
  const tick = () => onProgress && onProgress(++done / total);
  const texL = new THREE.TextureLoader();
  await Promise.all([
    ...files.map(([k, url]) => fetch(url.replace(/\.glb$/, '.json')).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); }).then(j => {
      const s = atob(j.glb), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
      return loader.parseAsync(b.buffer, '');
    }).then(g => {
      if (k === 'anims') { for (const a of g.animations) { for (const t of a.tracks) t.name = t.name.replace(/_\d+\./, '.'); ASSETS.anims[a.name] = a; } }
      else if (k.startsWith('char:')) { ASSETS.chars[k.slice(5)] = g.scene; g.scene.traverse(o => { if (o.userData && o.userData.nwd) g.scene.userData.nwd = o.userData.nwd; if (g.scene.userData.nwd && o.isMesh) { o.material.roughness = 0.95; o.material.metalness = 0; } }); }
      else if (k.startsWith('mob:')) ASSETS.mobs[k.slice(4)] = g.scene;
      else { const m = {}; for (const c of g.scene.children) m[c.name] = c; ASSETS.packs[k] = m; }
      g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      tick();
    })),
    vegP,
    ...fxn.map(n => texL.loadAsync('assets/fx/' + n + '.webp').then(t => { t.colorSpace = THREE.SRGBColorSpace; ASSETS.fx[n] = t; tick(); })),
  ]);
}

// clone a pack prop, normalized to target height, with origin at bottom centre
const normCache = {};
export function prop(pack, name, h) {
  const src = ASSETS.packs[pack][name]; if (!src) { console.warn('missing prop', name); return new THREE.Group(); }
  const key = pack + ':' + name;
  if (!normCache[key]) { src.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(src, true); normCache[key] = b; }
  const b = normCache[key], size = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3());
  const inner = src.clone(true); inner.position.set(-c.x, -b.min.y, -c.z);
  const g = new THREE.Group(); g.add(inner); const s = h ? h / Math.max(size.y, 0.001) : 1; g.scale.setScalar(s);
  g.userData.size = size.clone().multiplyScalar(s);
  return g;
}
export function propSize(pack, name) { const src = ASSETS.packs[pack][name]; src.updateMatrixWorld(true); return new THREE.Box3().setFromObject(src).getSize(new THREE.Vector3()); }

// Instanced version of a prop: one InstancedMesh per sub-mesh
export class InstProp {
  constructor(scene, pack, name, h, cap, tint) {
    const g = prop(pack, name, h); g.updateMatrixWorld(true); this.def = { pack, name, h, tint };
    this.parts = []; this.cap = cap; this.count = 0; this.free = [];
    g.traverse(o => {
      if (!o.isMesh) return;
      let mat = o.material;
      if (tint) { mat = mat.clone(); mat.color = new THREE.Color(tint); }
      const im = new THREE.InstancedMesh(o.geometry, mat, cap); im.count = 0; im.castShadow = true; im.receiveShadow = true;
      im.frustumCulled = false;
      this.parts.push({ im, base: o.matrixWorld.clone() });
      scene.add(im);
    });
    this.size = g.userData.size; this._m = new THREE.Matrix4(); this._z = new THREE.Matrix4().makeScale(0, 0, 0);
    this.mats = [];
  }
  add(x, y, z, rot = 0, s = 1) {
    const i = this.free.length ? this.free.pop() : this.count++;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot), new THREE.Vector3(s, s, s));
    this.mats[i] = m; this.set(i, true); return i;
  }
  set(i, vis) {
    for (const p of this.parts) { if (vis) this._m.multiplyMatrices(this.mats[i], p.base); else this._m.copy(this._z); p.im.setMatrixAt(i, this._m); p.im.count = Math.max(p.im.count, this.count); p.im.instanceMatrix.needsUpdate = true; }
  }
  setScaled(i, k) { const m = this.mats[i].clone(); m.multiply(new THREE.Matrix4().makeScale(k, k, k)); for (const p of this.parts) { this._m.multiplyMatrices(m, p.base); p.im.setMatrixAt(i, this._m); p.im.instanceMatrix.needsUpdate = true; } }
  setVisible(v) { for (const p of this.parts) p.im.visible = v; }
}

// character clone with animation mixer
// a custom body has its own proportions: play only the rotations of each clip, and move the hips by its own leg length
const fitClips = new Map();
function fitClip(clip, k) {
  const key = clip.name + '|' + k.toFixed(3); let c = fitClips.get(key);
  if (!c) { const tr = []; for (const t of clip.tracks) { if (t.name.endsWith('.quaternion')) tr.push(t); else if (t.name === 'hips.position') { const n = t.clone(); for (let i = 0; i < n.values.length; i++) n.values[i] *= k; tr.push(n); } } c = new THREE.AnimationClip(clip.name, clip.duration, tr); fitClips.set(key, c); }
  return c;
}
export function vegGeo(d) {
  const b = (s, C) => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return new C(u.buffer); };
  const P = b(d.pos, Int16Array), N = b(d.nrm, Int16Array), C = d.col ? b(d.col, Uint8Array) : new Uint8Array(0), I = b(d.idx, Uint16Array), pos = new Float32Array(P.length), nrm = new Float32Array(N.length), col = new Float32Array(C.length);
  for (let i = 0; i < P.length; i++) { pos[i] = P[i] / d.k; nrm[i] = N[i] / 32000; } for (let i = 0; i < C.length; i++) col[i] = C[i] / 255;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
  if (d.col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (d.uv) { const U = b(d.uv, Uint16Array), uv = new Float32Array(U.length); for (let i = 0; i < U.length; i++) uv[i] = U[i] / 65535; g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  if (d.tex) { const img = new Image(), t = new THREE.Texture(img); img.onload = () => { t.needsUpdate = true; }; img.src = d.tex; t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; g.userData.map = t; }   // v0.4: painted texture kept (4K from Tripo, shipped at 2K/1K)
  g.computeBoundingBox(); return g;
}
export function makeActor(src) {
  const root = SkeletonUtils.clone(src); const nwd = src.userData.nwd, hipK = nwd ? nwd.hipsY / nwd.kayHipsY : 1;
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; o.material = o.material.clone(); o.frustumCulled = false; } });
  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  const act = {
    root, mixer, cur: null, curName: '',
    play(name, o = {}) {
      let clip = ASSETS.anims[name]; if (!clip) return; if (nwd) clip = fitClip(clip, hipK);
      let a = actions[name]; if (!a) { a = actions[name] = mixer.clipAction(clip); }
      if (this.curName === name && !o.restart) { a.timeScale = o.ts ?? 1; return a; }
      a.reset(); a.timeScale = o.ts ?? 1; a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat); a.clampWhenFinished = !!o.once;
      if (this.cur && this.cur !== a) a.crossFadeFrom(this.cur, o.fade ?? 0.15, false);
      a.play(); this.cur = a; this.curName = name; return a;
    },
    dur(name) { return ASSETS.anims[name] ? ASSETS.anims[name].duration : 1; },
    flash(col = 0xffffff, t = 0.08) {
      root.traverse(o => { if (o.isMesh && o.material.emissive) { o.material.emissive.setHex(col); o.material.emissiveIntensity = 0.9; } });
      clearTimeout(this._ft); this._ft = setTimeout(() => root.traverse(o => { if (o.isMesh && o.material.emissive) o.material.emissive.setHex(0); }), t * 1000);
    },
  };
  return act;
}
export function findNode(root, name) { let r = null; root.traverse(o => { if (!r && o.name === name) r = o; }); return r; }

// ---------- sprite-sheet FX (borrowed sheets from Valoria Saga) ----------
const FXDEF = {
  hit: [3, 3, 9, 46], sl_gold: [4, 5, 20, 30], sl_fire: [4, 3, 12, 34], sl_water: [4, 3, 12, 34], sl_wind: [4, 5, 18, 30], sl_dark: [5, 5, 24, 30], sl_lightning: [3, 4, 12, 34],
  erupt: [7, 7, 47, 30], fireball: [6, 6, 34, 34], swordring: [5, 5, 25, 40], tornado: [7, 7, 44, 36], wave: [4, 4, 13, 46], orbs: [7, 6, 41, 30], boltfan: [6, 5, 27, 36], firerain: [8, 7, 50, 40],
  star: [1, 1, 1, 0], swirl: [1, 1, 1, 0],
};
export class FX {
  constructor(scene) { this.scene = scene; this.list = []; }
  // mode: 'bill' (camera-facing), 'ground' (flat), 'up' (vertical plane facing yaw)
  spawn(name, pos, o = {}) {
    const def = FXDEF[name], tex = ASSETS.fx[name]; if (!tex) return null;
    const t = tex.clone(); t.needsUpdate = true; t.repeat.set(1 / def[0], 1 / def[1]);
    const img = tex.image, fw = img.width / def[0], fh = img.height / def[1], aspect = fw / fh;
    const mat = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, blending: o.normal ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide, color: o.color ?? 0xffffff, opacity: o.opacity ?? 1, fog: false });
    const s = o.size ?? 2;
    const geo = new THREE.PlaneGeometry(s * aspect, s);
    const m = new THREE.Mesh(geo, mat); m.position.copy(pos); m.renderOrder = 10;
    const mode = o.mode ?? 'bill';
    if (mode === 'ground') { m.rotation.x = -Math.PI / 2; m.rotation.z = o.rot ?? 0; m.position.y += 0.06; }
    else if (mode === 'up') { m.rotation.y = o.rot ?? 0; if (o.tilt) m.rotation.x = o.tilt; }
    this.scene.add(m);
    const f = { m, def, t, age: 0, mode, life: o.life ?? (def[2] * def[3] / 1000) / (o.speed ?? 1), speed: o.speed ?? 1, follow: o.follow, off: o.off, spin: o.spin ?? 0, fade: o.fade, grow: o.grow ?? 0, vel: o.vel };
    this.setFrame(f, 0); this.list.push(f); return f;
  }
  setFrame(f, i) { const [c, r] = f.def; const col = i % c, row = Math.floor(i / c); f.t.offset.set(col / c, 1 - (row + 1) / r); }
  update(dt, cam) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i]; f.age += dt;
      const k = f.age / f.life;
      if (k >= 1) { this.scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); f.t.dispose(); this.list.splice(i, 1); continue; }
      if (f.def[2] > 1) this.setFrame(f, Math.min(f.def[2] - 1, Math.floor(k * f.def[2])));
      else f.m.material.opacity = (f.fade ?? 1) * Math.sin(k * Math.PI);
      if (f.follow) { f.m.position.copy(f.follow.position); if (f.off) f.m.position.add(f.off); }
      if (f.vel) f.m.position.addScaledVector(f.vel, dt);
      if (f.mode === 'bill') f.m.quaternion.copy(cam.quaternion);
      if (f.spin) { if (f.mode === 'ground') f.m.rotation.z += f.spin * dt; else f.m.rotation.z += f.spin * dt; }
      if (f.grow) f.m.scale.setScalar(1 + f.grow * k);
    }
  }
  clear() { for (const f of this.list) this.scene.remove(f.m); this.list = []; }
}

// simple particle bursts (debris, leaves, sparks)
export class Particles {
  constructor(scene, max = 600) {
    this.max = max; this.n = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.size = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3)); g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, vertexColors: true,
      vertexShader: 'attribute float size; varying vec3 vC; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=size*(300./-mv.z); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying vec3 vC; void main(){ vec2 d=gl_PointCoord-.5; float a=smoothstep(.5,.15,length(d)); if(a<.02) discard; gl_FragColor=vec4(vC,a); }',
    });
    this.pts = new THREE.Points(g, mat); this.pts.frustumCulled = false; scene.add(this.pts);
    this.p = [];
  }
  burst(pos, n, o = {}) {
    for (let i = 0; i < n; i++) {
      if (this.p.length >= this.max) this.p.shift();
      const a = Math.random() * Math.PI * 2, sp = (o.speed ?? 4) * (0.4 + Math.random() * 0.8);
      const c = new THREE.Color(Array.isArray(o.color) ? o.color[i % o.color.length] : (o.color ?? 0xffffff));
      this.p.push({ x: pos.x, y: pos.y, z: pos.z, vx: Math.cos(a) * sp, vy: (o.up ?? 4) * (0.5 + Math.random()), vz: Math.sin(a) * sp, life: (o.life ?? 0.8) * (0.6 + Math.random() * 0.6), age: 0, s: o.size ?? 0.25, c, g: o.grav ?? 12, float: o.float });
    }
  }
  update(dt) {
    let k = 0;
    for (let i = this.p.length - 1; i >= 0; i--) { const q = this.p[i]; q.age += dt; if (q.age > q.life) { this.p.splice(i, 1); continue; } }
    for (const q of this.p) {
      q.vy -= q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.float) { q.vx *= 0.96; q.vz *= 0.96; }
      const f = 1 - q.age / q.life;
      this.pos[k * 3] = q.x; this.pos[k * 3 + 1] = q.y; this.pos[k * 3 + 2] = q.z; this.col[k * 3] = q.c.r; this.col[k * 3 + 1] = q.c.g; this.col[k * 3 + 2] = q.c.b; this.size[k] = q.s * Math.min(1, f * 2); k++;
    }
    this.pts.geometry.setDrawRange(0, k);
    for (const a of ['position', 'color', 'size']) this.pts.geometry.attributes[a].needsUpdate = true;
  }
}

// ---------- audio (procedural) ----------
export const SFX = {
  ctx: null, vol: 0.5,
  init() { if (this.ctx) return; try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); this.master = this.ctx.createGain(); this.master.gain.value = this.vol; this.master.connect(this.ctx.destination); } catch (e) { } },
  noise(dur, f0, f1, g = 0.4, type = 'lowpass') {
    const c = this.ctx; if (!c) return; const n = c.sampleRate * dur, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = c.createBufferSource(); s.buffer = b; const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(f0, c.currentTime); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), c.currentTime + dur);
    const gn = c.createGain(); gn.gain.value = g; s.connect(f); f.connect(gn); gn.connect(this.master); s.start();
  },
  tone(freq, dur, type = 'sine', g = 0.2, slide = 0, delay = 0) {
    const c = this.ctx; if (!c) return; const o = c.createOscillator(), gn = c.createGain(), t = c.currentTime + delay;
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(g, t + 0.01); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gn); gn.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  },
  play(k) {
    if (!this.ctx) return;
    switch (k) {
      case 'swing': this.noise(0.18, 2400, 500, 0.25, 'bandpass'); break;
      case 'hit': this.noise(0.12, 900, 120, 0.6); this.tone(120, 0.12, 'square', 0.12, 0.5); break;
      case 'chop': this.noise(0.1, 1800, 300, 0.5); this.tone(190, 0.09, 'triangle', 0.2, 0.6); break;
      case 'mine': this.tone(1300, 0.12, 'square', 0.08, 0.7); this.noise(0.08, 4000, 1500, 0.25, 'highpass'); break;
      case 'pick': this.tone(880, 0.08, 'sine', 0.15, 1.5); this.tone(1320, 0.1, 'sine', 0.12, 1.2, 0.06); break;
      case 'craft': [523, 659, 784].forEach((f, i) => this.tone(f, 0.25, 'triangle', 0.15, 1, i * 0.07)); break;
      case 'level': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.18, 1, i * 0.1)); break;
      case 'hurt': this.tone(260, 0.2, 'sawtooth', 0.12, 0.5); break;
      case 'magic': this.tone(600, 0.35, 'sine', 0.15, 2.2); this.noise(0.3, 3000, 800, 0.15, 'bandpass'); break;
      case 'boom': this.noise(0.5, 600, 50, 0.7); this.tone(70, 0.4, 'sine', 0.3, 0.4); break;
      case 'eat': this.noise(0.08, 1200, 600, 0.3); this.noise(0.08, 1200, 600, 0.3); break;
      case 'portal': this.tone(220, 1.2, 'sine', 0.15, 3); this.tone(330, 1.2, 'triangle', 0.08, 2.5); break;
      case 'place': this.noise(0.15, 500, 100, 0.5); this.tone(160, 0.15, 'triangle', 0.2, 0.8); break;
      case 'step': this.noise(0.05, 700, 300, 0.05); break;
      case 'splash': this.noise(0.25, 2500, 300, 0.2); break;
      case 'ui': this.tone(700, 0.05, 'sine', 0.06); break;
    }
  },
};

// ---------- item icons (small SVGs) ----------
const SH = {
  stick: c => `<path d="M8 26 L26 7" stroke="${c}" stroke-width="4" stroke-linecap="round"/><path d="M17 16 L22 20" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`,
  pebble: c => `<ellipse cx="16" cy="19" rx="10" ry="7" fill="${c}"/><ellipse cx="13" cy="16" rx="4" ry="2" fill="#fff" opacity=".35"/>`,
  log: c => `<rect x="5" y="11" width="20" height="11" rx="3" fill="${c}"/><ellipse cx="25" cy="16.5" rx="4" ry="5.5" fill="#e0b57a" stroke="${c}" stroke-width="1.5"/><circle cx="25" cy="16.5" r="1.6" fill="${c}"/>`,
  rock: c => `<path d="M5 24 L9 11 L18 7 L27 13 L28 24 Z" fill="${c}"/><path d="M9 11 L18 7 L20 14 Z" fill="#fff" opacity=".3"/>`,
  fiber: c => `<path d="M10 28 Q8 14 6 5 M16 28 Q16 12 16 4 M22 28 Q24 14 27 6" stroke="${c}" stroke-width="2.6" fill="none" stroke-linecap="round"/><rect x="8" y="19" width="16" height="3" rx="1.5" fill="#c9a96b"/>`,
  berry: c => `<circle cx="12" cy="19" r="6" fill="${c}"/><circle cx="20" cy="20" r="6" fill="${c}"/><circle cx="16" cy="13" r="6" fill="${c}"/><path d="M16 7 l3 -3" stroke="#3f8a3a" stroke-width="2.5"/><circle cx="14" cy="11" r="1.6" fill="#fff" opacity=".6"/>`,
  meat: c => `<path d="M6 18 Q6 8 17 8 Q27 9 26 18 Q24 26 15 25 Q6 25 6 18Z" fill="${c}"/><path d="M20 21 L28 28" stroke="#f3ead8" stroke-width="3.5" stroke-linecap="round"/><ellipse cx="14" cy="15" rx="4" ry="2.5" fill="#fff" opacity=".35"/>`,
  steak: c => `<path d="M6 18 Q6 8 17 8 Q27 9 26 18 Q24 26 15 25 Q6 25 6 18Z" fill="${c}"/><path d="M10 13 L20 21 M14 11 L23 18" stroke="#5a2a10" stroke-width="2"/>`,
  jar: c => `<rect x="9" y="10" width="14" height="17" rx="3" fill="${c}"/><rect x="8" y="6" width="16" height="5" rx="1.5" fill="#d9b27c"/><rect x="11" y="14" width="3" height="9" rx="1.5" fill="#fff" opacity=".35"/>`,
  bowl: c => `<path d="M5 15 H27 Q26 26 16 26 Q6 26 5 15Z" fill="#8a5a2b"/><ellipse cx="16" cy="15" rx="11" ry="3.5" fill="${c}"/><path d="M12 10 q2 -3 0 -6 M18 10 q2 -3 0 -6" stroke="#fff" stroke-width="1.5" fill="none" opacity=".6"/>`,
  bread: c => `<path d="M5 20 Q5 9 16 9 Q27 9 27 20 Q27 24 16 24 Q5 24 5 20Z" fill="${c}"/><path d="M11 13 l2 4 M16 12 l2 4 M21 13 l2 4" stroke="#a86a2c" stroke-width="2"/>`,
  flower: c => `${[0, 72, 144, 216, 288].map(a => `<ellipse cx="16" cy="9" rx="3.6" ry="6" fill="${c}" transform="rotate(${a} 16 15)"/>`).join('')}<circle cx="16" cy="15" r="3.5" fill="#e0782c"/>`,
  potion: c => `<path d="M13 4 H19 V11 Q26 14 26 21 Q26 28 16 28 Q6 28 6 21 Q6 14 13 11Z" fill="${c}"/><rect x="12" y="3" width="8" height="3" rx="1" fill="#c9a96b"/><ellipse cx="12" cy="19" rx="2" ry="4" fill="#fff" opacity=".4"/>`,
  gel: c => `<path d="M6 24 Q4 12 16 7 Q28 12 26 24 Z" fill="${c}"/><circle cx="12" cy="17" r="2" fill="#173"/><circle cx="20" cy="17" r="2" fill="#173"/><ellipse cx="11" cy="12" rx="3" ry="2" fill="#fff" opacity=".5"/>`,
  hide: c => `<path d="M7 7 Q16 11 25 7 Q23 16 26 26 Q16 22 6 26 Q9 16 7 7Z" fill="${c}"/><path d="M12 13 Q16 15 20 13" stroke="#7a4b22" stroke-width="1.5" fill="none"/>`,
  mushroom: c => `<path d="M5 16 Q16 2 27 16Z" fill="${c}"/><rect x="13" y="16" width="6" height="11" rx="2" fill="#efe6d2"/><circle cx="12" cy="12" r="1.8" fill="#fff" opacity=".7"/><circle cx="19" cy="10" r="1.4" fill="#fff" opacity=".7"/>`,
  leaf: c => `<path d="M6 26 Q6 8 26 6 Q25 24 6 26Z" fill="${c}"/><path d="M7 25 L22 10" stroke="#fff" stroke-width="1.4" opacity=".6"/>`,
  ore: c => `<path d="M5 24 L9 11 L18 7 L27 13 L28 24 Z" fill="#7a6a62"/><path d="M11 15 l4 -2 l2 4 l-4 2z M19 19 l4 -1 l1 3 l-4 1z M14 21 l3 0 l0 3 l-3 0z" fill="${c}"/>`,
  crystal: c => `<path d="M16 3 L22 13 L16 29 L10 13Z" fill="${c}"/><path d="M8 12 L12 18 L9 27 L5 18Z M24 12 L28 18 L24 26 L21 18Z" fill="${c}" opacity=".75"/><path d="M16 3 L16 29 L10 13Z" fill="#fff" opacity=".3"/>`,
  bone: c => `<path d="M9 23 L23 9" stroke="${c}" stroke-width="4.5" stroke-linecap="round"/><circle cx="7" cy="22" r="3" fill="${c}"/><circle cx="10" cy="25" r="3" fill="${c}"/><circle cx="22" cy="7" r="3" fill="${c}"/><circle cx="25" cy="10" r="3" fill="${c}"/>`,
  shard: c => `<path d="M9 5 L24 9 L27 22 L14 28 L5 18Z" fill="${c}"/><path d="M9 5 L16 16 L5 18Z" fill="#fff" opacity=".35"/><path d="M16 16 L27 22 L14 28Z" fill="#000" opacity=".2"/><circle cx="16" cy="16" r="2" fill="#fff"/>`,
  plank: c => `<rect x="4" y="9" width="24" height="6" rx="1" fill="${c}"/><rect x="4" y="17" width="24" height="6" rx="1" fill="${c}" opacity=".85"/><path d="M8 12 H18 M10 20 H24" stroke="#8a5a2b" stroke-width="1"/>`,
  brick: c => `<rect x="4" y="8" width="11" height="7" fill="${c}"/><rect x="17" y="8" width="11" height="7" fill="${c}"/><rect x="9" y="17" width="14" height="7" fill="${c}" opacity=".85"/>`,
  cloth: c => `<path d="M5 9 H27 V23 Q22 27 16 23 Q10 27 5 23Z" fill="${c}"/><path d="M5 14 H27 M5 18 H27" stroke="#b9a37a" stroke-width="1"/>`,
  axe: c => `<path d="M10 28 L22 6" stroke="#8a5a2b" stroke-width="3.5" stroke-linecap="round"/><path d="M18 6 Q28 6 28 15 L20 12Z" fill="${c}"/>`,
  pick: c => `<path d="M16 28 L16 8" stroke="#8a5a2b" stroke-width="3.5" stroke-linecap="round"/><path d="M4 11 Q16 2 28 11 Q16 7 4 11Z" fill="${c}"/>`,
  place: c => `<path d="M6 16 L16 7 L26 16 V27 H6Z" fill="${c}"/><rect x="13" y="19" width="6" height="8" fill="#5a3a1a"/><path d="M4 17 L16 6 L28 17" stroke="#7a3b22" stroke-width="2.5" fill="none"/>`,
  up: c => `<path d="M16 4 L26 16 H20 V28 H12 V16 H6Z" fill="${c}"/>`,
};
export function iconSVG(id, size = 32) {
  let ic, c;
  if (id.startsWith('place:')) { ic = 'place'; c = '#d79b5a'; }
  else if (id.startsWith('upgrade:')) { ic = 'up'; c = ['#fff', '#fff', '#d9824a', '#8fe3ff', '#b78cff'][+id.slice(8)]; }
  else { const it = ITEM_REF[id]; ic = it ? it.ic : 'pebble'; c = it ? it.c : '#999'; }
  return `<svg viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">${(SH[ic] || SH.pebble)(c)}</svg>`;
}
let ITEM_REF = {};
export function setItemRef(r) { ITEM_REF = r; }
