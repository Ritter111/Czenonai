// NewWorldDie — rift dungeons (generated) and house interiors
import { THREE, prop, mulberry, rand } from './core.js';

export const DX = 3000, DZ = 3000; // dungeon space origin (far from overworld)
const T = 4, RT = 5, RS = T * RT; // tile size, tiles per room, room size

function scaledProp(name, w, h) { // fit width w (x) and optionally height
  const p = prop('dungeon', name); const s = p.userData.size; const k = w / Math.max(s.x, 0.001); p.scale.setScalar(k); if (h) p.scale.y = k * (h / (s.y * k)); return p;
}

export class Dungeon {
  constructor(g, tier, region, seed) {
    this.g = g; this.tier = tier; this.region = region; this.R = mulberry(seed); this.group = new THREE.Group(); g.scene.add(this.group);
    this.rooms = []; this.lights = []; this.torches = [];
    this.generate(); this.build();
  }
  generate() {
    const R = this.R, n = 6 + Math.min(4, this.tier), map = new Map(), key = (x, y) => x + ',' + y;
    let cx = 0, cy = 0; const start = { x: 0, y: 0, links: new Set(), kind: 'start' }; map.set(key(0, 0), start); const order = [start];
    while (order.length < n) {
      const base = R() < 0.65 ? order[order.length - 1] : order[Math.floor(R() * order.length)];
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].sort(() => R() - 0.5);
      for (const [dx, dy] of dirs) {
        const nx = base.x + dx, ny = base.y + dy; if (Math.abs(nx) > 3 || ny > 0 || ny < -5) continue; // grow northwards away from camera
        if (map.has(key(nx, ny))) continue;
        const r = { x: nx, y: ny, links: new Set(), kind: 'fight' }; map.set(key(nx, ny), r); order.push(r);
        base.links.add(key(nx, ny)); r.links.add(key(base.x, base.y)); break;
      }
    }
    // BFS distance → boss at farthest, treasure at a leaf
    const dist = new Map([[key(0, 0), 0]]), q = [start];
    while (q.length) { const r = q.shift(); for (const l of r.links) if (!dist.has(l)) { dist.set(l, dist.get(key(r.x, r.y)) + 1); q.push(map.get(l)); } }
    let far = start; for (const r of order) if (dist.get(key(r.x, r.y)) > dist.get(key(far.x, far.y))) far = r;
    far.kind = 'boss';
    const leaves = order.filter(r => r.kind === 'fight' && r.links.size === 1); if (leaves.length) leaves[Math.floor(R() * leaves.length)].kind = 'treasure';
    this.map = map; this.rooms = order; this.key = key;
    for (const r of order) { r.ox = DX + r.x * RS; r.oz = DZ + r.y * RS; r.cx = r.ox + RS / 2; r.cz = r.oz + RS / 2; r.cleared = r.kind === 'start' || r.kind === 'treasure'; r.entered = r.kind === 'start'; }
  }
  build() {
    const R = this.R, G = this.group, map = this.map, key = this.key;
    const floorVariants = ['floor_tile_large', 'floor_tile_large', 'floor_tile_large', 'floor_tile_large_rocks'];
    const tint = { meadow: 0xffffff, moon: 0xb8c8ff, mesa: 0xffc8a8, frost: 0xd8f0ff, swamp: 0xc8d8a0, coast: 0xffffff }[this.region] || 0xffffff;
    const addP = (o, x, y, z, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; if (tint !== 0xffffff) { m.material = m.material.clone(); m.material.color.multiply(new THREE.Color(tint)); } } }); G.add(o); return o; };
    for (const r of this.rooms) {
      for (let i = 0; i < RT; i++) for (let j = 0; j < RT; j++) {
        const f = scaledProp(floorVariants[Math.floor(R() * floorVariants.length)], T); f.position.y = -f.userData.size.y * f.scale.y / f.scale.x * 0; addP(f, r.ox + i * T + T / 2, -0.02, r.oz + j * T + T / 2, Math.floor(R() * 4) * Math.PI / 2);
      }
      const side = (dir) => { // dir: N(-z) S(+z) W(-x) E(+x)
        const [dx, dy] = { N: [0, -1], S: [0, 1], W: [-1, 0], E: [1, 0] }[dir];
        const nk = key(r.x + dx, r.y + dy), exists = map.has(nk), linked = r.links.has(nk);
        if (dir === 'S' && exists) return; if (dir === 'E' && exists) return;
        const horiz = dir === 'N' || dir === 'S';
        for (let t = 0; t < RT; t++) {
          const door = linked && t === 2;
          const piece = door ? 'wall_doorway' : (R() < 0.12 ? 'wall_cracked' : 'wall');
          const w = scaledProp(piece, T);
          if (horiz) { w.scale.y *= 0.42; }
          const x = horiz ? r.ox + t * T + T / 2 : (dir === 'W' ? r.ox : r.ox + RS);
          const z = horiz ? (dir === 'N' ? r.oz : r.oz + RS) : r.oz + t * T + T / 2;
          addP(w, x, 0, z, horiz ? 0 : Math.PI / 2);
          if (door && horiz) { w.visible = false; }
          if (!horiz && !door && (t === 1 || t === 3) && R() < 0.8) { const tc = scaledProp('torch_mounted', 0.7); addP(tc, x + (dir === 'W' ? 0.55 : -0.55), 2.2, z, dir === 'W' ? Math.PI / 2 : -Math.PI / 2); this.torches.push(new THREE.Vector3(x + (dir === 'W' ? 0.9 : -0.9), 3.0, z)); }
          if (!horiz && !door && t === 2 && R() < 0.5) { const b = scaledProp(R() < 0.5 ? 'banner_patternA_red' : 'banner_triple_blue', 1.6); addP(b, x + (dir === 'W' ? 0.5 : -0.5), 0.6, z, dir === 'W' ? Math.PI / 2 : -Math.PI / 2); }
        }
        // corner pillars
        const p = scaledProp('pillar', 1.3); addP(p, horiz ? r.ox : (dir === 'W' ? r.ox : r.ox + RS), 0, horiz ? (dir === 'N' ? r.oz : r.oz + RS) : r.oz, 0);
      };
      ['N', 'S', 'W', 'E'].forEach(side);
      // props in corners
      const corners = [[r.ox + 2.2, r.oz + 2.2], [r.ox + RS - 2.2, r.oz + 2.2], [r.ox + 2.2, r.oz + RS - 2.2], [r.ox + RS - 2.2, r.oz + RS - 2.2]];
      r.solids = [];
      for (const [x, z] of corners) if (R() < 0.7) {
        const nm = ['barrel_large', 'barrel_small_stack', 'box_stacked', 'crates_stacked', 'rubble_large', 'column', 'keg', 'trunk_large_A'][Math.floor(R() * 8)];
        const o = scaledProp(nm, nm === 'column' ? 1.4 : nm === 'rubble_large' ? 3 : 1.6); addP(o, x, 0, z, R() * 6.28); r.solids.push({ x, z, r: nm === 'rubble_large' ? 1.3 : 0.9 });
      }
      if (r.kind === 'treasure' || r.kind === 'boss') { /* chest added on clear */ }
      if (r.kind === 'fight' && R() < 0.6) { const o = scaledProp('table_long_broken', 3); addP(o, r.cx + (R() - 0.5) * 6, 0, r.cz + (R() - 0.5) * 6, R() * 6); }
      if (R() < 0.5) { const o = scaledProp('candle_triple', 0.6); addP(o, r.ox + 1.2, 0, r.cz - 3, 0); }
    }
    // lights: a pool assigned to nearest torches
    this.lights = this.g.sky.pool;
    this.flames = new THREE.Group(); this.group.add(this.flames);
    const fm = new THREE.MeshBasicMaterial({ color: 0xffb24a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const t of this.torches) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), fm); f.position.copy(t).add(new THREE.Vector3(0, -0.25, 0)); f.scale.y = 1.6; this.flames.add(f); }
    // ambience: purple mist particles bounds
    this.bounds = { x0: Math.min(...this.rooms.map(r => r.ox)), x1: Math.max(...this.rooms.map(r => r.ox + RS)), z0: Math.min(...this.rooms.map(r => r.oz)), z1: Math.max(...this.rooms.map(r => r.oz + RS)) };
  }
  roomAt(x, z) { const rx = Math.floor((x - DX) / RS), ry = Math.floor((z - DZ) / RS); return this.map.get(rx + ',' + ry); }
  walkable(x, z, rad = 0.45) {
    const r = this.roomAt(x, z); if (!r) return false;
    const lx = x - r.ox, lz = z - r.oz, m = 0.8 + rad;
    if (lx > m && lx < RS - m && lz > m && lz < RS - m) { for (const s of r.solids) if ((x - s.x) ** 2 + (z - s.z) ** 2 < (s.r + rad) ** 2) return false; return true; }
    // door corridors through walls
    const mid = RS / 2, hw = 1.5 - rad * 0.3;
    const k = this.key;
    if (Math.abs(lx - mid) < hw) { if (lz <= m && r.links.has(k(r.x, r.y - 1))) return true; if (lz >= RS - m && r.links.has(k(r.x, r.y + 1))) return true; }
    if (Math.abs(lz - mid) < hw) { if (lx <= m && r.links.has(k(r.x - 1, r.y))) return true; if (lx >= RS - m && r.links.has(k(r.x + 1, r.y))) return true; }
    return false;
  }
  update(dt, px, pz) {
    // assign light pool to nearest torches + flicker
    const t = performance.now() * 0.001;
    const near = this.torches.map((p, i) => [i, (p.x - px) ** 2 + (p.z - pz) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, this.lights.length);
    this.lights.forEach((l, i) => { const n = near[i]; if (!n) { l.intensity = 0; return; } l.position.copy(this.torches[n[0]]); l.color.setHex(0xff9a4a); l.distance = 16; l.intensity = 14 + Math.sin(t * 9 + i * 2) * 2.5 + Math.sin(t * 23 + i) * 1.2; });
    this.flames.children.forEach((f, i) => { f.scale.y = 1.5 + Math.sin(t * 12 + i * 1.7) * 0.25; f.scale.x = f.scale.z = 1 + Math.sin(t * 17 + i) * 0.1; });
  }
  dispose() { for (const l of this.lights) l.intensity = 0; this.g.scene.remove(this.group); }
}

// ---------- house interior ----------
function plankTex() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#9a6a3c'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) { const y = i * 32; x.fillStyle = i % 2 ? '#a8763f' : '#8f5f34'; x.fillRect(0, y, 256, 30); x.fillStyle = '#6b4424'; x.fillRect(0, y + 30, 256, 2); for (let k = 0; k < 6; k++) { x.fillStyle = 'rgba(60,35,15,.25)'; x.fillRect(Math.random() * 256, y + 6 + Math.random() * 18, 40 + Math.random() * 60, 1.5); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
export class HouseInterior {
  constructor(g, idx, big) {
    this.g = g; this.group = new THREE.Group(); g.scene.add(this.group);
    this.ox = DX + 400 + idx * 60; this.oz = DZ; this.w = big ? 20 : 16; this.d = big ? 16 : 12;
    const G = this.group, W = this.w, D = this.d;
    for (let i = 0; i < W / T; i++) for (let j = 0; j < D / T; j++) { const f = scaledProp(j % 2 ? 'floor_wood_large' : 'floor_wood_large_dark', T); f.position.set(this.ox + i * T + T / 2, -0.02, this.oz + j * T + T / 2); f.traverse(m => { if (m.isMesh) m.receiveShadow = true; }); G.add(f); }
    const tex = plankTex(); const wm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 });
    const wall = (x, z, w, h, d, ry = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wm.clone()); m.material.map = tex.clone(); m.material.map.repeat.set(w / 4, h / 4); m.material.map.needsUpdate = true; m.position.set(x, h / 2, z); m.rotation.y = ry; m.castShadow = true; m.receiveShadow = true; G.add(m); return m; };
    wall(this.ox + W / 2, this.oz - 0.3, W + 1.2, 5.5, 0.6); // back
    wall(this.ox - 0.3, this.oz + D / 2, 0.6, 5.5, D); wall(this.ox + W + 0.3, this.oz + D / 2, 0.6, 5.5, D);
    wall(this.ox + W / 4 - 1, this.oz + D + 0.3, W / 2 - 2, 1.2, 0.6); wall(this.ox + W * 3 / 4 + 1, this.oz + D + 0.3, W / 2 - 2, 1.2, 0.6); // low front walls
    // beams
    for (let i = 1; i < W / 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5.5, 0.4), new THREE.MeshStandardMaterial({ color: 0x5a3a20 })); b.position.set(this.ox + i * 4, 2.75, this.oz + 0.05); G.add(b); }
    // windows with warm light
    const wg = new THREE.MeshBasicMaterial({ color: 0xfff0c0 });
    for (const x of [this.ox + W * 0.25, this.ox + W * 0.75]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.8), wg); w.position.set(x, 3, this.oz + 0.02); G.add(w); const fr = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.8, 0.1), new THREE.MeshStandardMaterial({ color: 0x5a3a20 })); fr.position.set(x, 3, this.oz + 0.05); G.add(fr); }
    // door mat / exit marker
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.4), new THREE.MeshStandardMaterial({ color: 0x8a3a2a })); mat.rotation.x = -Math.PI / 2; mat.position.set(this.ox + W / 2, 0.02, this.oz + D - 0.6); G.add(mat);
    this.door = new THREE.Vector3(this.ox + W / 2, 0, this.oz + D - 0.6);
    this.items = [];
  }
  walkable(x, z, rad = 0.45) {
    const lx = x - this.ox, lz = z - this.oz; if (!(lx > rad && lx < this.w - rad && lz > rad && lz < this.d + 0.2)) return false;
    for (const it of this.items) { if (it.flat) continue; if ((x - it.x) ** 2 + (z - it.z) ** 2 < (it.r + rad) ** 2) return false; }
    return true;
  }
  dispose() { this.g.scene.remove(this.group); }
}
