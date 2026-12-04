// NewWorldDie — player, creatures, projectiles, combat
import { THREE, ASSETS, makeActor, findNode, clamp, lerp, rand, angleLerp, SFX } from './core.js';
import { CLASSES, RACES, WEP_TIER } from './data.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const RACE_BODY = { fox: 'FoxGirl' };   // race -> custom body model (see CUSTOM_CHARS in core.js)
const UP = V(0, 1, 0);

// ---------- race features (procedural, attached to head/hips bones) ----------
function raceParts(race, color) {
  const col = new THREE.Color(color), mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.8 }), white = new THREE.MeshStandardMaterial({ color: 0xfff6ea, roughness: 0.8 });
  const head = new THREE.Group(), hips = new THREE.Group();
  if (race === 'fox') {
    for (const s of [-1, 1]) {
      const e = new THREE.Group(); const o = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.52, 4), mat); const i = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 4), white); i.position.set(0, -0.04, 0.07);
      e.add(o, i); e.position.set(s * 0.33, 1.0, -0.02); e.rotation.set(0, 0, -s * 0.38); head.add(e);
    }
    const t = new THREE.Group(); const seg = [[0.17, 0.2], [0.24, 0.45], [0.27, 0.72], [0.22, 0.98], [0.13, 1.18]];
    seg.forEach(([r, y], k) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), k === 4 ? white : mat); m.position.set(0, y * 0.9, 0); t.add(m); });
    t.position.set(0, 0.05, -0.35); t.rotation.x = -0.85; hips.add(t); hips.userData.tail = t;
  } else if (race === 'elf') {
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.55, 4), new THREE.MeshStandardMaterial({ color: 0xf2c9a8, roughness: 0.8 })); e.position.set(s * 0.6, 0.55, -0.05); e.rotation.set(0, 0, -s * 1.15); head.add(e); }
  } else if (race === 'drake') {
    for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.55, 6), mat); h.position.set(s * 0.32, 0.98, -0.18); h.rotation.set(-0.6, 0, -s * 0.35); head.add(h); }
    const t = new THREE.Group(); for (let k = 0; k < 5; k++) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.2 - k * 0.035, 0.38, 6), mat); m.position.set(0, k * 0.28, 0); t.add(m); }
    t.position.set(0, 0.0, -0.32); t.rotation.x = -1.15; hips.add(t); hips.userData.tail = t;
  }
  return { head, hips };
}
// procedural tools
function toolMesh(kind, tier) {
  const g = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.9 }), metal = new THREE.MeshStandardMaterial({ color: tier > 1 ? 0xd9824a : 0x9aa0a6, roughness: 0.5, metalness: 0.3 });
  const h = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6), wood); h.position.y = 0.35; g.add(h);
  if (kind === 'axe') { const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.32, 0.36), metal); b.position.set(0, 0.75, 0.16); g.add(b); }
  else { const b = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.85), metal); b.position.set(0, 0.8, 0); b.rotation.x = 0.08; g.add(b); }
  return g;
}

export class Player {
  constructor(game, S) {
    this.g = game; this.S = S; this.pos = V(S.pos.x, 0, S.pos.z); this.face = 0; this.vel = V();
    this.state = 'idle'; this.lock = 0; this.combo = 0; this.comboT = 0; this.inv = 0; this.dodgeT = 0; this.cds = [0, 0, 0];
    this.buffs = { guard: 0, rage: 0, regen: 0 }; this.stepT = 0; this.dead = false; this.swim = false;
    this.build();
  }
  get cls() { return CLASSES[this.S.cls]; }
  get race() { return RACES[this.S.race]; }
  build() {
    if (this.actor) this.g.scene.remove(this.actor.root);
    const c = this.cls, custom = RACE_BODY[this.S.race] && ASSETS.chars[RACE_BODY[this.S.race]] ? RACE_BODY[this.S.race] : null, model = custom || ((this.S.cls === 'rogue' && this.S.hood) ? c.alt : c.model);
    const a = this.actor = makeActor(ASSETS.chars[model]); a.root.scale.setScalar(0.72);
    const show = new Set(c.show);
    const weaponNames = ['1H_Sword_Offhand', 'Badge_Shield', 'Rectangle_Shield', 'Round_Shield', 'Spike_Shield', '1H_Sword', '2H_Sword', '1H_Axe_Offhand', 'Barbarian_Round_Shield', '1H_Axe', '2H_Axe', 'Mug', 'Spellbook', 'Spellbook_open', '1H_Wand', '2H_Staff', 'Knife_Offhand', '1H_Crossbow', '2H_Crossbow', 'Knife', 'Throwable'];
    this.weapons = [];
    if (custom) {                                                       // a race body brings no gear of its own: borrow the class's weapons from the class model and hang them in the same hand slots
      const donor = ASSETS.chars[c.model];
      for (const wn of c.show) { const w = findNode(donor, wn); if (!w) continue; const slot = findNode(a.root, w.parent && w.parent.name) || findNode(a.root, 'handslot.r'); if (!slot) continue; const cp = w.clone(true); cp.traverse(o => { if (o.isMesh) { o.material = o.material.clone(); o.castShadow = true; } }); slot.add(cp); }
    }
    a.root.traverse(o => { if (weaponNames.includes(o.name)) { o.visible = show.has(o.name); if (show.has(o.name)) this.weapons.push(o); } });
    const hasFeat = this.S.race !== 'human';
    for (const h of c.hats) { const n = findNode(a.root, h); if (n) n.visible = this.S.hat && !(hasFeat && this.S.race !== 'elf'); }
    // race features
    const head = findNode(a.root, 'head'), hips = findNode(a.root, 'hips');
    const rp = custom ? { head: new THREE.Group(), hips: new THREE.Group() } : raceParts(this.S.race, this.S.feat);   // a race body already has its ears and tail
    if (head) head.add(rp.head); if (hips) hips.add(rp.hips); this.tail = rp.hips.userData.tail;
    // tools
    const hand = findNode(a.root, 'handslot.r');
    this.tools = { axe: toolMesh('axe', 1), pick: toolMesh('pick', 1), axe2: toolMesh('axe', 2), pick2: toolMesh('pick', 2) };
    for (const k in this.tools) { this.tools[k].visible = false; this.tools[k].scale.setScalar(1.3); if (hand) hand.add(this.tools[k]); }
    this.applyTier();
    this.g.scene.add(a.root); a.play('Idle');
    this.actor.root.position.copy(this.pos);
  }
  applyTier() {
    const t = WEP_TIER[this.S.wep];
    for (const w of this.weapons) w.traverse(o => { if (o.isMesh) { if (!o.userData.baseCol) o.userData.baseCol = o.material.color.clone(); o.material.color.copy(o.userData.baseCol); if (t.tint) { o.material.color.lerp(new THREE.Color(t.tint), 0.55); o.material.emissive = new THREE.Color(t.tint); o.material.emissiveIntensity = 0.35; } } });
  }
  showTool(k) { for (const n in this.tools) this.tools[n].visible = n === k; for (const w of this.weapons) w.visible = !k; }
  maxHP() { const S = this.S; return Math.round((this.cls.hp + (S.lvCls - 1) * 12 + (S.lvRace - 1) * 6) * (this.race.hp || 1)); }
  atk() { const S = this.S; return (this.cls.atk + (S.lvCls - 1) * 2.4) * (this.race.atk || 1) * WEP_TIER[S.wep].mul * (this.buffs.rage > 0 ? 1.5 : 1); }
  speed() { return this.cls.spd * (this.race.spd || 1) * (this.buffs.rage > 0 ? 1.3 : 1) * (this.S.hunger <= 0 ? 0.75 : 1); }
  play(n, o) { return this.actor.play(n, o); }

  update(dt, inp) {
    const g = this.g, S = this.S, w = g.world;
    if (this.dead) { this.actor.mixer.update(dt); return; }
    for (const k in this.buffs) this.buffs[k] = Math.max(0, this.buffs[k] - dt);
    for (let i = 0; i < 3; i++) this.cds[i] = Math.max(0, this.cds[i] - dt);
    this.inv = Math.max(0, this.inv - dt); this.lock = Math.max(0, this.lock - dt); this.comboT = Math.max(0, this.comboT - dt);
    // movement
    let mx = inp.mx, mz = inp.mz; const ml = Math.hypot(mx, mz);
    const canMove = this.lock <= 0 || this.state === 'attack' && this.lock < 0.12;
    let sp = this.speed();
    const groundH = g.groundHeight(this.pos.x, this.pos.z);
    this.swim = !g.inDungeon && !g.inHouse && groundH < -0.65;
    if (this.swim) sp *= 0.6;
    if (this.dodgeT > 0) {
      this.dodgeT -= dt; const d = V(Math.sin(this.face), 0, Math.cos(this.face)); this.vel.copy(d).multiplyScalar(14 * (this.dodgeT / 0.38 + 0.2));
    } else if (canMove && ml > 0.08) {
      const run = inp.sprint && S.sta > 1 && !this.swim; if (run) { sp *= 1.45; S.sta -= 16 * dt; }
      const k = Math.min(1, ml); this.vel.set(mx / ml * sp * k, 0, mz / ml * sp * k);
      this.face = angleLerp(this.face, Math.atan2(mx, mz), Math.min(1, dt * 14));
      if (this.lock <= 0) { this.state = 'move'; this.play(this.swim ? 'Running_A' : (k < 0.55 ? 'Walking_A' : 'Running_A'), { ts: this.swim ? 0.55 : (k < 0.55 ? 1 : (run ? 1.25 : 1)) }); }
      this.stepT -= dt * sp; if (this.stepT <= 0) { this.stepT = 2.2; if (this.swim) { g.parts.burst(V(this.pos.x, 0.05, this.pos.z), 4, { color: 0xe8fbff, speed: 1.5, up: 2, life: 0.5, size: 0.3 }); } else { SFX.play('step'); if (Math.random() < 0.5) g.parts.burst(V(this.pos.x, groundH + 0.1, this.pos.z), 2, { color: 0xc9b98a, speed: 1, up: 1, life: 0.4, size: 0.18, grav: 2 }); } }
    } else {
      this.vel.multiplyScalar(this.lock > 0 ? 0.8 : 0);
      if (this.lock <= 0 && this.state !== 'idle') { this.state = 'idle'; this.play(this.swim ? 'Running_A' : 'Idle', { ts: this.swim ? 0.25 : 1 }); }
    }
    // integrate + collide
    const nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    const r = g.walkResolve(this.pos.x, this.pos.z, nx, nz, 0.45);
    this.pos.x = r[0]; this.pos.z = r[1];
    const gh = g.groundHeight(this.pos.x, this.pos.z);
    this.pos.y = this.swim ? -0.95 : gh;
    // stamina / hunger / regen
    const stareg = (this.race.stareg || 1) * (this.state === 'idle' ? 22 : 14);
    if (!(inp.sprint && ml > 0.1)) S.sta = Math.min(100, S.sta + stareg * dt);
    if (this.swim) S.sta = Math.max(0, S.sta - 3 * dt);
    if (!g.inDungeon) S.hunger = Math.max(0, S.hunger - dt * 0.11);
    const mh = this.maxHP();
    let reg = S.hunger > 30 ? 0.6 : 0; if (this.buffs.regen > 0) reg += 4; if (g.inTerritory(this.pos.x, this.pos.z)) reg += g.terrHasWell ? 2.5 : 1;
    if (S.hunger <= 0) reg -= 1.2;
    S.hp = clamp(S.hp + reg * dt, 0, mh);
    if (S.hp <= 0) this.die();
    // visuals
    const root = this.actor.root; root.position.set(this.pos.x, this.pos.y, this.pos.z); root.rotation.y = this.face;
    if (this.tail) this.tail.rotation.z = Math.sin(performance.now() * 0.004) * 0.25 * (this.state === 'move' ? 1.6 : 1);
    this.actor.mixer.update(dt);
    // actions
    if (inp.dodge && this.dodgeT <= 0 && S.sta >= 20 && !this.swim) this.dodge();
    if (inp.attack && this.lock <= 0) this.primary();
    for (let i = 0; i < 3; i++) if (inp.skill[i] && this.lock <= 0) this.skill(i);
  }
  dodge() { this.S.sta -= 20; this.dodgeT = 0.38; this.inv = 0.42; this.lock = 0.38; this.state = 'dodge'; this.play('Dodge_Forward', { once: true, ts: 1.5, restart: true }); SFX.play('swing'); this.showTool(null); }
  // primary: gather if near node, else attack
  primary() {
    const g = this.g;
    if (!g.inDungeon && !g.inHouse) {
      const enemy = g.nearestMob(this.pos, 3.2);
      const node = g.world.nearestNode(this.pos.x, this.pos.z, 2.6);
      if (node && (!enemy || node.r >= 0)) { if (!enemy || Math.hypot(node.x - this.pos.x, node.z - this.pos.z) < Math.hypot(enemy.pos.x - this.pos.x, enemy.pos.z - this.pos.z)) { if (g.gather(node)) return; } }
    }
    this.attack();
  }
  faceTo(x, z) { this.face = Math.atan2(x - this.pos.x, z - this.pos.z); }
  autoAim(range) { const m = this.g.nearestMob(this.pos, range, this.face, 1.2); if (m) this.faceTo(m.pos.x, m.pos.z); return m; }
  attack() {
    const c = this.cls, g = this.g; this.showTool(null);
    const anim = c.combo[this.comboT > 0 ? this.combo % c.combo.length : 0]; this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = 0.9;
    const dur = this.actor.dur(anim), ts = c.range === 'melee' ? (this.S.cls === 'barbarian' ? 1.25 : 1.45) : 1.6;
    this.play(anim, { once: true, ts, restart: true, fade: 0.08 }); this.state = 'attack'; this.lock = dur / ts * 0.62;
    if (c.range === 'melee') {
      this.autoAim(4.5);
      setTimeout(() => {
        if (this.dead) return; SFX.play('swing');
        const dir = V(Math.sin(this.face), 0, Math.cos(this.face)), pos = this.pos.clone().addScaledVector(dir, 1.3).add(V(0, 1.1, 0));
        const big = this.S.cls === 'barbarian';
        g.fx.spawn(c.slash, pos.setY(this.pos.y + 0.9), { mode: 'ground', rot: this.face + Math.PI + (this.combo % 2 ? 0.25 : -0.25), size: big ? 4.2 : 3.4 });
        g.hitArea({ x: this.pos.x, z: this.pos.z, r: big ? 3.1 : 2.6, dir: this.face, arc: big ? 2.4 : 1.9, dmg: this.atk() * (this.combo % 3 === 0 ? 1.3 : 1), kb: big ? 4 : 2.5 });
      }, dur / ts * 1000 * 0.38);
    } else {
      this.autoAim(16);
      setTimeout(() => {
        if (this.dead) return;
        const dir = V(Math.sin(this.face), 0, Math.cos(this.face));
        if (this.S.cls === 'mage') { SFX.play('magic'); g.shoot({ from: 'p', pos: this.pos.clone().addScaledVector(dir, 0.8).add(V(0, 1.3, 0)), dir, speed: 20, dmg: this.atk(), kind: 'orb', r: 0.7 }); }
        else { SFX.play('swing'); g.shoot({ from: 'p', pos: this.pos.clone().addScaledVector(dir, 0.7).add(V(0, 1.2, 0)), dir, speed: 30, dmg: this.atk(), kind: 'bolt', r: 0.6 }); }
      }, dur / ts * 1000 * 0.35);
    }
  }
  skill(i) {
    if (this.cds[i] > 0 || this.swim) return;
    const sk = this.cls.skills[i], g = this.g, a = this.atk() * (this.race.skill || 1), dir = V(Math.sin(this.face), 0, Math.cos(this.face));
    this.cds[i] = sk.cd; this.showTool(null); this.state = 'skill';
    const P = this.pos;
    switch (sk.id) {
      case 'dashslash': this.autoAim(8); { const d = V(Math.sin(this.face), 0, Math.cos(this.face)); this.play('1H_Melee_Attack_Stab', { once: true, ts: 1.6, restart: true }); this.lock = 0.45; this.inv = 0.45; this.dodgeT = 0.3;
        setTimeout(() => { g.fx.spawn('sl_gold', P.clone().addScaledVector(d, 1.6).add(V(0, 1, 0)), { mode: 'ground', rot: this.face + Math.PI, size: 5 }); g.hitArea({ x: P.x, z: P.z, r: 3.6, dir: this.face, arc: 2.2, dmg: a * 2.6, kb: 6 }); g.shake(0.25); SFX.play('hit'); }, 200); } break;
      case 'guard': this.play('Block', { once: true, restart: true }); this.lock = 0.5; this.buffs.guard = 4; g.fx.spawn('swirl', P.clone().add(V(0, 1, 0)), { mode: 'ground', size: 4, life: 4, spin: 3, follow: this.actor.root, off: V(0, 0.15, 0), color: 0xffd76a }); SFX.play('magic'); break;
      case 'swordring': this.play('Cheer', { once: true, restart: true, ts: 1.4 }); this.lock = 0.9; this.inv = 0.9;
        g.fx.spawn('swordring', P.clone().add(V(0, 1.2, 0)), { mode: 'bill', size: 8, speed: 0.9 });
        for (let k = 0; k < 3; k++) setTimeout(() => { g.hitArea({ x: P.x, z: P.z, r: 6, dmg: a * 1.7, kb: 3 }); g.shake(0.2); SFX.play('hit'); }, 250 + k * 280); break;
      case 'spin': this.play('2H_Melee_Attack_Spin', { once: true, restart: true, ts: 1.2 }); this.lock = 0.9;
        g.fx.spawn('tornado', P.clone().add(V(0, 1.3, 0)), { size: 5, follow: this.actor.root, off: V(0, 1.3, 0), color: 0xffb070 });
        for (let k = 0; k < 3; k++) setTimeout(() => { g.hitArea({ x: this.pos.x, z: this.pos.z, r: 3.6, dmg: a * 1.2, kb: 3 }); SFX.play('swing'); }, 150 + k * 230); break;
      case 'slam': this.play('2H_Melee_Attack_Chop', { once: true, restart: true, ts: 1.1 }); this.lock = 0.8;
        setTimeout(() => { const p = P.clone().addScaledVector(dir, 2); g.fx.spawn('erupt', p.clone().add(V(0, 1.4, 0)), { size: 5 }); g.fx.spawn('wave', p.clone(), { mode: 'ground', size: 7 }); g.hitArea({ x: p.x, z: p.z, r: 4.2, dmg: a * 3, kb: 7, stun: 1.5 }); g.shake(0.45); SFX.play('boom'); g.parts.burst(p.clone().add(V(0, 0.3, 0)), 26, { color: [0x8a6a4a, 0x6b5238], speed: 7, up: 7, size: 0.35 }); }, 420); break;
      case 'rage': this.play('Cheer', { once: true, restart: true }); this.lock = 0.7; this.buffs.rage = 8; this.S.hp = Math.min(this.maxHP(), this.S.hp + this.maxHP() * 0.2);
        g.fx.spawn('erupt', P.clone().add(V(0, 1.4, 0)), { size: 4, color: 0xff6040 }); SFX.play('level'); break;
      case 'fireball': this.autoAim(18); this.play('Spellcast_Shoot', { once: true, restart: true, ts: 1.4 }); this.lock = 0.5;
        setTimeout(() => { const d = V(Math.sin(this.face), 0, Math.cos(this.face)); SFX.play('magic'); g.shoot({ from: 'p', pos: P.clone().addScaledVector(d, 1).add(V(0, 1.3, 0)), dir: d, speed: 17, dmg: a * 2.8, kind: 'fireball', r: 0.9, aoe: 3.6 }); }, 250); break;
      case 'boltfan': this.autoAim(10); this.play('Spellcast_Long', { once: true, restart: true, ts: 1.6 }); this.lock = 0.6;
        setTimeout(() => { const p = P.clone().addScaledVector(V(Math.sin(this.face), 0, Math.cos(this.face)), 4); g.fx.spawn('boltfan', p.clone().add(V(0, 1.2, 0)), { mode: 'ground', rot: this.face + Math.PI, size: 7 }); g.fx.spawn('sl_lightning', p.clone().add(V(0, 1.2, 0)), { size: 4 }); g.hitArea({ x: P.x, z: P.z, r: 8, dir: this.face, arc: 1.3, dmg: a * 2.2, kb: 3, stun: 0.6 }); g.shake(0.2); SFX.play('boom'); }, 300); break;
      case 'firerain': { const m = this.autoAim(16); const c = m ? m.pos.clone() : P.clone().addScaledVector(dir, 6); this.play('Spellcast_Raise', { once: true, restart: true }); this.lock = 0.9;
        for (let k = 0; k < 6; k++) setTimeout(() => { const p = c.clone().add(V(rand(-2.5, 2.5), 0, rand(-2.5, 2.5))); p.y = g.groundHeight(p.x, p.z); g.fx.spawn('firerain', p.clone().add(V(0, 2.2, 0)), { size: 4.4, speed: 1.6 }); setTimeout(() => { g.hitArea({ x: p.x, z: p.z, r: 3, dmg: a * 1.5, kb: 2 }); g.shake(0.15); SFX.play('boom'); g.parts.burst(p.clone().add(V(0, 0.4, 0)), 12, { color: [0xff9a3a, 0xffd15a], speed: 5, up: 5 }); }, 380); }, 200 + k * 260); } break;
      case 'shadowstep': this.autoAim(8); this.play('Dualwield_Melee_Attack_Stab', { once: true, restart: true, ts: 1.6 }); this.lock = 0.35; this.inv = 0.5; this.dodgeT = 0.33;
        g.fx.spawn('sl_dark', P.clone().add(V(0, 1, 0)), { mode: 'ground', rot: this.face + Math.PI, size: 4.5 });
        setTimeout(() => { g.hitArea({ x: this.pos.x, z: this.pos.z, r: 3.2, dmg: a * 2, kb: 2 }); g.fx.spawn('sl_dark', this.pos.clone().add(V(0, 1, 0)), { size: 3.5 }); SFX.play('hit'); }, 300); break;
      case 'fan': this.autoAim(14); this.play('1H_Ranged_Shoot', { once: true, restart: true, ts: 1.5 }); this.lock = 0.45;
        setTimeout(() => { for (let k = -3; k <= 3; k++) { const an = this.face + k * 0.13; g.shoot({ from: 'p', pos: P.clone().add(V(0, 1.2, 0)), dir: V(Math.sin(an), 0, Math.cos(an)), speed: 28, dmg: a * 0.9, kind: 'bolt', r: 0.6 }); } SFX.play('swing'); }, 200); break;
      case 'swordrain': { const m = this.autoAim(14); const c = m ? m.pos.clone() : P.clone().addScaledVector(dir, 5); c.y = g.groundHeight(c.x, c.z); this.play('Throw', { once: true, restart: true }); this.lock = 0.7;
        g.fx.spawn('swordrain', c.clone().add(V(0, 2.5, 0)), { size: 6.5 });
        for (let k = 0; k < 4; k++) setTimeout(() => { g.hitArea({ x: c.x, z: c.z, r: 4.2, dmg: a * 1.15, kb: 1 }); SFX.play('hit'); g.shake(0.12); }, 450 + k * 200); } break;
    }
  }
  hurt(dmg, from) {
    if (this.inv > 0 || this.dead) return false;
    let d = dmg * (this.race.def || 1); if (this.buffs.guard > 0) { d *= 0.3; if (from && from.hurt) from.hurt(dmg * 0.6, this.pos, 1); }
    d = Math.max(1, Math.round(d)); this.S.hp -= d; this.inv = 0.45;
    this.g.dmgText(this.pos.clone().add(V(0, 2.2, 0)), d, 'p'); this.actor.flash(0xff3030, 0.1); SFX.play('hurt'); this.g.shake(0.18);
    if (this.lock <= 0.1 && this.state !== 'attack') { this.play(Math.random() < 0.5 ? 'Hit_A' : 'Hit_B', { once: true, restart: true, ts: 1.4 }); this.lock = 0.25; this.state = 'hit'; }
    if (this.S.hp <= 0) this.die();
    return true;
  }
  die() { if (this.dead) return; this.dead = true; this.S.hp = 0; this.play('Death_A', { once: true, restart: true }); this.g.onPlayerDeath(); }
  revive(x, z) { this.dead = false; this.S.hp = this.maxHP(); this.S.sta = 100; this.S.hunger = Math.max(this.S.hunger, 50); this.pos.set(x, 0, z); this.lock = 0; this.state = ''; this.play('Idle', { restart: true }); }
}

// ---------- creatures ----------
const SLIME_COL = { meadow: 0x6fd36a, moon: 0x9c7bff, mesa: 0xff9a4a, frost: 0x8fdcff, swamp: 0x9bbd3a, coast: 0x5fd0e0, rift: 0xc070ff };
function slimeMesh(col) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.7, 20, 14), new THREE.MeshStandardMaterial({ color: col, roughness: 0.25, transparent: true, opacity: 0.88, emissive: col, emissiveIntensity: 0.12 }));
  body.scale.set(1, 0.82, 1); body.position.y = 0.55; body.castShadow = true; g.add(body);
  const eyeM = new THREE.MeshBasicMaterial({ color: 0x1b1b2a }), hi = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), eyeM); e.position.set(s * 0.22, 0.68, 0.6); e.scale.set(1, 1.3, 0.6); g.add(e); const h = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), hi); h.position.set(s * 0.22 + 0.03, 0.73, 0.65); g.add(h); }
  const shine = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 })); shine.position.set(-0.3, 0.95, 0.3); shine.scale.set(1, 0.6, 1); g.add(shine);
  g.userData.body = body; return g;
}
function boarMesh() {
  const g = new THREE.Group(), fur = new THREE.MeshStandardMaterial({ color: 0x7a4a2a, roughness: 0.95 }), dark = new THREE.MeshStandardMaterial({ color: 0x4a2a18, roughness: 0.95 }), pink = new THREE.MeshStandardMaterial({ color: 0xd99a8a }), tusk = new THREE.MeshStandardMaterial({ color: 0xfff6e0 });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.55, 0.9, 4, 10), fur); body.rotation.x = Math.PI / 2; body.position.y = 0.85; body.castShadow = true; g.add(body);
  const mane = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.25, 1.1), dark); mane.position.set(0, 1.38, 0); g.add(mane);
  const head = new THREE.Group(); head.position.set(0, 0.95, 0.85); g.add(head);
  const hd = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.62, 0.6), fur); hd.castShadow = true; head.add(hd);
  const sn = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.25, 10), pink); sn.rotation.x = Math.PI / 2; sn.position.set(0, -0.08, 0.38); head.add(sn);
  for (const s of [-1, 1]) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 5), tusk); t.position.set(s * 0.24, -0.12, 0.38); t.rotation.set(-0.6, 0, s * 0.3); head.add(t);
    const e = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.25, 4), dark); e.position.set(s * 0.28, 0.38, -0.05); e.rotation.z = -s * 0.4; head.add(e);
    const ey = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ color: 0x111111 })); ey.position.set(s * 0.22, 0.1, 0.3); head.add(ey);
  }
  const legs = [];
  for (const [x, z] of [[-0.32, 0.5], [0.32, 0.5], [-0.32, -0.5], [0.32, -0.5]]) { const p = new THREE.Group(); p.position.set(x, 0.6, z); const l = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.6, 0.22), dark); l.position.y = -0.3; p.add(l); g.add(p); legs.push(p); }
  g.userData.legs = legs; g.userData.head = head; return g;
}

export const MOBS = {
  slime: { n: 'สไลม์', hp: 28, atk: 7, spd: 2.6, aggro: 9, range: 1.4, r: 0.7, exp: 8, drop: { gel: [1, 2, 0.9] }, cd: 1.4 },
  boar: { n: 'หมูป่า', hp: 46, atk: 10, spd: 6.5, aggro: 0, range: 1.8, r: 0.9, exp: 14, drop: { meat: [1, 2, 1], hide: [1, 1, 0.7] }, cd: 1.6, passive: true },
  skel: { n: 'โครงกระดูกทหาร', model: 'Skeleton_Minion', hp: 60, atk: 12, spd: 3.6, aggro: 14, range: 1.9, r: 0.55, exp: 22, drop: { bone: [1, 2, 0.9], fragment: [1, 1, 0.04] }, cd: 1.7, anim: '1H_Melee_Attack_Chop' },
  skelR: { n: 'โครงกระดูกนักฆ่า', model: 'Skeleton_Rogue', hp: 42, atk: 10, spd: 5.0, aggro: 15, range: 1.7, r: 0.5, exp: 22, drop: { bone: [1, 2, 0.9] }, cd: 1.1, anim: 'Dualwield_Melee_Attack_Stab' },
  skelW: { n: 'อัศวินกระดูก', model: 'Skeleton_Warrior', hp: 110, atk: 18, spd: 3.0, aggro: 14, range: 2.3, r: 0.65, exp: 40, drop: { bone: [2, 3, 1], fragment: [1, 1, 0.08] }, cd: 2.2, anim: '2H_Melee_Attack_Chop', heavy: true },
  skelM: { n: 'นักเวทกระดูก', model: 'Skeleton_Mage', hp: 48, atk: 13, spd: 2.8, aggro: 16, range: 11, r: 0.5, exp: 30, drop: { bone: [1, 2, 0.9], gel: [1, 1, 0.3] }, cd: 2.4, anim: 'Spellcast_Shoot', ranged: true },
  boss: { n: 'ราชันกระดูกแห่งรอยแยก', model: 'Skeleton_Warrior', hp: 900, atk: 26, spd: 3.2, aggro: 30, range: 3.4, r: 1.2, exp: 300, drop: { fragment: [2, 4, 1], bone: [5, 8, 1] }, cd: 2.0, anim: '2H_Melee_Attack_Chop', heavy: true, boss: true, scale: 1.75 },
};

export class Mob {
  constructor(g, kind, x, z, lvl = 1, o = {}) {
    this.g = g; this.kind = kind; this.d = MOBS[kind]; this.lvl = lvl; this.region = o.region || 'meadow';
    const mul = 1 + (lvl - 1) * 0.45;
    this.maxhp = Math.round(this.d.hp * mul * (o.hpMul || 1)); this.hp = this.maxhp; this.dmg = this.d.atk * (1 + (lvl - 1) * 0.35);
    this.pos = V(x, g.groundHeight(x, z), z); this.home = this.pos.clone(); this.face = Math.random() * 6.28; this.vel = V();
    this.state = 'idle'; this.t = rand(0.5, 2); this.cd = 1; this.stun = 0; this.dead = false; this.aggro = !this.d.passive && !o.sleep; this.hit = 0; this.phase = 0;
    this.r = this.d.r * (this.d.scale || 1);
    if (this.d.model) {
      this.actor = makeActor(ASSETS.mobs[this.d.model]); this.obj = this.actor.root; this.obj.scale.setScalar(0.72 * (this.d.scale || 1));
      if (o.awaken) { this.actor.play('Skeletons_Awaken_Standing', { once: true }); this.state = 'spawn'; this.t = 1.6; } else this.actor.play('Idle');
      if (lvl >= 3) this.obj.traverse(m => { if (m.isMesh && /Eyes/.test(m.name)) { m.material.emissive = new THREE.Color(lvl >= 4 ? 0x9a5cff : 0xff4a2a); m.material.emissiveIntensity = 1.2; } });
    } else if (kind === 'slime') { this.obj = slimeMesh(SLIME_COL[this.region] || 0x6fd36a); this.obj.scale.setScalar(0.85 + lvl * 0.12); this.hop = Math.random() * 6; }
    else { this.obj = boarMesh(); this.obj.scale.setScalar(0.9 + lvl * 0.06); this.walk = 0; }
    this.obj.position.copy(this.pos); g.mobRoot.add(this.obj);
    this.name = this.d.n + ' Lv.' + (lvl * 5 - 4 + Math.floor(Math.random() * 3));
  }
  flash() { if (this.actor) this.actor.flash(0xffffff, 0.08); else this.obj.traverse(m => { if (m.isMesh && m.material.emissive) { const e = m.material.emissiveIntensity; m.material.emissiveIntensity = 1.2; setTimeout(() => m.material.emissiveIntensity = e, 80); } }); }
  hurt(dmg, from, kb = 2, stun = 0) {
    if (this.dead || this.state === 'spawn') return;
    const crit = Math.random() < 0.12; const d = Math.round(dmg * rand(0.9, 1.1) * (crit ? 1.8 : 1));
    this.hp -= d; this.aggro = true; this.flash(); this.g.lastHit = this; this.g.lastHitT = performance.now(); this.g.dmgText(this.pos.clone().add(V(0, 1.9 * (this.d.scale || 1), 0)), d, crit ? 'c' : 'e');
    this.g.fx.spawn('hit', this.pos.clone().add(V(rand(-0.3, 0.3), 1.1 * (this.d.scale || 1), rand(-0.3, 0.3))), { size: crit ? 2.6 : 1.8, speed: 1.4, color: crit ? 0xffd060 : 0xffffff });
    this.g.parts.burst(this.pos.clone().add(V(0, 1, 0)), 6, { color: this.actor ? [0xf3ead8, 0xcfc6b0] : (this.kind === 'slime' ? [SLIME_COL[this.region] || 0x6fd36a] : [0x9b2a2a, 0x7a4a2a]), speed: 4, up: 4, size: 0.22 });
    if (from && !this.d.boss) { const dx = this.pos.x - from.x, dz = this.pos.z - from.z, l = Math.hypot(dx, dz) || 1; this.vel.x += dx / l * kb * 2.2; this.vel.z += dz / l * kb * 2.2; }
    if (stun) this.stun = Math.max(this.stun, stun);
    this.hit = 0.15; this.g.hitStop(crit ? 0.07 : 0.035);
    SFX.play('hit');
    if (this.actor && this.state !== 'wind' && !this.d.boss) { this.actor.play('Hit_A', { once: true, restart: true, ts: 1.5 }); this.state = 'stagger'; this.t = 0.3; }
    if (this.hp <= 0) this.die();
  }
  clearTele() { if (this.tele) { this.g.scene.remove(this.tele); this.tele.geometry.dispose(); this.tele = null; } }
  die() {
    this.clearTele(); this.dead = true; this.state = 'dead'; this.t = 2.2; this.g.onMobKilled(this);
    if (this.actor) this.actor.play(this.d.model ? 'Death_C_Skeletons' : 'Death_A', { once: true, restart: true });
    this.g.parts.burst(this.pos.clone().add(V(0, 0.8, 0)), 16, { color: this.kind === 'slime' ? [SLIME_COL[this.region] || 0x6fd36a, 0xffffff] : [0xf3ead8, 0xb78cff], speed: 5, up: 5, size: 0.3 });
  }
  update(dt) {
    const g = this.g, P = g.player, S = g.S;
    if (this.actor) this.actor.mixer.update(dt);
    if (this.state === 'dead') {
      this.t -= dt; if (this.t < 0.8) { this.obj.position.y -= dt * 0.8; } if (!this.actor) this.obj.scale.multiplyScalar(1 - dt * 3);
      if (this.t <= 0) { g.mobRoot.remove(this.obj); this.gone = true; } return;
    }
    this.cd -= dt; this.hit -= dt; this.stun -= dt; this.t -= dt;
    const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
    if (!this.aggro && this.d.aggro && dist < this.d.aggro && !P.dead) this.aggro = true;
    if (P.dead || dist > 45) this.aggro = !!this.d.passive ? false : this.aggro && dist < 45;
    let want = V();
    const sp = this.d.spd;
    if (this.stun > 0) { if (this.state === 'wind') this.clearTele(); this.state = 'stun'; }
    else if (this.state === 'spawn') { if (this.t <= 0) { this.state = 'idle'; this.actor.play('Idle'); } }
    else if (this.state === 'stagger') { if (this.t <= 0) this.state = 'chase'; }
    else if (this.state === 'wind') {
      // telegraphed attack wind-up
      if (this.tele) this.tele.material.opacity = 0.25 + 0.35 * (1 - this.t / this.windT);
      if (this.t <= 0) this.strike();
    } else if (this.state === 'recover') { if (this.t <= 0) this.state = 'chase'; }
    else if (this.aggro && !P.dead) {
      this.face = angleLerp(this.face, Math.atan2(dx, dz), Math.min(1, dt * 8));
      const range = this.d.range * (this.d.scale ? 1 : 1);
      if (dist > range * 0.9) { want.set(dx / dist, 0, dz / dist).multiplyScalar(sp); if (this.d.ranged && dist < range * 0.6) want.multiplyScalar(-0.6); }
      if (dist < range && this.cd <= 0) this.windup();
      this.state = this.state === 'chase' ? 'chase' : 'chase';
    } else {
      // wander
      if (this.t <= 0) { this.t = rand(2, 5); this.wander = Math.random() < 0.6 ? Math.random() * 6.28 : null; }
      if (this.wander != null) { want.set(Math.sin(this.wander), 0, Math.cos(this.wander)).multiplyScalar(sp * 0.35); this.face = angleLerp(this.face, this.wander, dt * 4); if (Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z) > 12) this.wander = Math.atan2(this.home.x - this.pos.x, this.home.z - this.pos.z); }
    }
    // physics
    this.vel.x = lerp(this.vel.x, want.x, Math.min(1, dt * 6)); this.vel.z = lerp(this.vel.z, want.z, Math.min(1, dt * 6));
    if (this.kind === 'slime') { this.hop += dt * (want.lengthSq() > 0.1 ? 7 : 3); const k = Math.abs(Math.sin(this.hop)); if (k < 0.25 && want.lengthSq() > 0.1) { this.vel.multiplyScalar(0.3); } }
    const r = g.walkResolve(this.pos.x, this.pos.z, this.pos.x + this.vel.x * dt, this.pos.z + this.vel.z * dt, this.r, true);
    this.pos.x = r[0]; this.pos.z = r[1];
    const gh = g.groundHeight(this.pos.x, this.pos.z); this.pos.y = Math.max(gh, g.inDungeon ? gh : -0.6);
    // separation from other mobs
    for (const o of g.mobs) { if (o === this || o.dead) continue; const ex = this.pos.x - o.pos.x, ez = this.pos.z - o.pos.z, el = Math.hypot(ex, ez), m = this.r + o.r; if (el < m && el > 0.001) { this.pos.x += ex / el * (m - el) * 0.5; this.pos.z += ez / el * (m - el) * 0.5; } }
    // visuals
    this.obj.position.copy(this.pos); this.obj.rotation.y = this.face;
    const moving = Math.hypot(this.vel.x, this.vel.z) > 0.4;
    if (this.actor) {
      if (['chase', 'idle', 'stun'].includes(this.state) || (this.state === 'chase')) {
        if (this.state === 'stun') this.actor.play('Idle', { ts: 0.3 }); else this.actor.play(moving ? (this.d.spd > 4 || this.aggro ? 'Running_A' : 'Walking_A') : (this.aggro ? 'Idle_Combat' : 'Idle'));
      }
    } else if (this.kind === 'slime') {
      const k = Math.abs(Math.sin(this.hop)); const b = this.obj.userData.body;
      b.position.y = 0.55 + k * (moving ? 0.9 : 0.15); b.scale.set(1 + (1 - k) * 0.18, 0.82 - (1 - k) * 0.16 + k * 0.1, 1 + (1 - k) * 0.18);
    } else {
      this.walk += dt * Math.hypot(this.vel.x, this.vel.z) * 2.2; const L = this.obj.userData.legs;
      L.forEach((l, i) => l.rotation.x = Math.sin(this.walk + (i % 2 ? Math.PI : 0) + (i > 1 ? Math.PI : 0)) * 0.6);
      this.obj.userData.head.rotation.x = this.state === 'wind' ? 0.35 : 0;
    }
    if (this.d.boss) this.bossLogic(dt);
  }
  windup() {
    const d = this.d; this.state = 'wind'; this.windT = this.t = d.heavy ? 0.85 : (this.kind === 'boar' ? 0.55 : 0.45); this.cd = d.cd;
    if (this.actor) this.actor.play(d.anim, { once: true, restart: true, ts: d.heavy ? 0.9 : 1.1 });
    // ground telegraph
    if (d.heavy || this.kind === 'boar' || d.boss) {
      const rad = d.boss ? 4.4 : d.heavy ? 2.6 : 2.2;
      const m = new THREE.Mesh(new THREE.RingGeometry(rad * 0.15, rad, 40, 1, -0.9, 1.8), new THREE.MeshBasicMaterial({ color: 0xff3a2a, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }));
      if (d.boss && this.phase % 2) m.geometry = new THREE.RingGeometry(rad * 0.2, rad * 1.25, 48);
      m.rotation.x = -Math.PI / 2; m.rotation.z = this.face - Math.PI / 2; m.position.copy(this.pos).add(V(0, 0.08, 0)); this.g.scene.add(m); this.tele = m; this.teleRad = rad;
    }
    if (this.kind === 'slime') { this.vel.multiplyScalar(0); }
  }
  strike() {
    const g = this.g, P = g.player, d = this.d;
    this.clearTele();
    this.state = 'recover'; this.t = d.heavy ? 0.6 : 0.4;
    const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, dist = Math.hypot(dx, dz);
    if (d.ranged) {
      const dir = V(dx, 0, dz).normalize(); g.shoot({ from: 'e', pos: this.pos.clone().add(V(0, 1.3, 0)), dir, speed: 11, dmg: this.dmg, kind: 'efire', r: 0.6, src: this }); SFX.play('magic'); return;
    }
    if (this.kind === 'slime') { this.vel.set(dx / dist * 9, 0, dz / dist * 9); }
    if (this.kind === 'boar') { this.vel.set(Math.sin(this.face) * 16, 0, Math.cos(this.face) * 16); }
    const rad = this.teleRad || d.range + 0.3;
    const ang = Math.abs(((Math.atan2(dx, dz) - this.face + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const ring = d.boss && this.phase % 2;
    if (dist < rad + 0.4 && (ang < 1.0 || ring || dist < 1.2)) P.hurt(this.dmg, this);
    if (d.heavy) { g.shake(d.boss ? 0.4 : 0.2); g.parts.burst(this.pos.clone().add(V(Math.sin(this.face) * 1.6, 0.2, Math.cos(this.face) * 1.6)), 14, { color: [0x8a7a6a, 0xd8c8a8], speed: 5, up: 5 }); if (d.boss) { g.fx.spawn('wave', this.pos.clone(), { mode: 'ground', size: ring ? 11 : 8, color: 0xff7050 }); SFX.play('boom'); } }
    this.phase++;
  }
  bossLogic(dt) {
    const g = this.g;
    if (!this.summoned && this.hp < this.maxhp * 0.5) {
      this.summoned = true; g.banner('ราชันกระดูกเรียกสมุนจากความตาย!', 'warn');
      for (let k = 0; k < 4; k++) { const a = k * 1.57; g.spawnMob(['skel', 'skelR', 'skelM', 'skel'][k], this.pos.x + Math.cos(a) * 5, this.pos.z + Math.sin(a) * 5, this.lvl, { awaken: true, region: 'rift' }); }
      this.d = { ...this.d, spd: 4.2, cd: 1.5 };
    }
  }
}

// projectiles
export class Projectiles {
  constructor(g) { this.g = g; this.list = []; }
  add(o) {
    const g = this.g; let mesh;
    if (o.kind === 'bolt') { mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 4), new THREE.MeshBasicMaterial({ color: 0xfff2c0 })); mesh.rotation.x = Math.PI / 2; const gr = new THREE.Group(); gr.add(mesh); mesh = gr; }
    else { const col = o.kind === 'efire' ? 0xff5a2a : o.kind === 'fireball' ? 0xff8a30 : 0xb68cff; mesh = new THREE.Mesh(new THREE.SphereGeometry(o.kind === 'fireball' ? 0.45 : 0.28, 12, 8), new THREE.MeshBasicMaterial({ color: col })); const halo = new THREE.Mesh(new THREE.SphereGeometry(o.kind === 'fireball' ? 0.8 : 0.5, 12, 8), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); mesh.add(halo); }
    mesh.position.copy(o.pos); mesh.rotation.y = Math.atan2(o.dir.x, o.dir.z); g.scene.add(mesh);
    this.list.push({ ...o, mesh, life: o.life ?? 1.6, vel: o.dir.clone().multiplyScalar(o.speed) });
  }
  update(dt) {
    const g = this.g;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i]; p.life -= dt; p.mesh.position.addScaledVector(p.vel, dt);
      if (p.kind !== 'bolt' && Math.random() < 0.6) g.parts.burst(p.mesh.position, 1, { color: p.kind === 'orb' ? 0xd0b0ff : 0xffb060, speed: 0.6, up: 0.6, life: 0.35, size: 0.3, grav: 0 });
      let hit = false; const pos = p.mesh.position;
      if (p.from === 'p') { for (const m of g.mobs) { if (m.dead) continue; if (Math.hypot(m.pos.x - pos.x, m.pos.z - pos.z) < m.r + p.r) { hit = true; if (!p.aoe) m.hurt(p.dmg, pos, 1.5); break; } } }
      else { const P = g.player; if (Math.hypot(P.pos.x - pos.x, P.pos.z - pos.z) < 0.6 + p.r && Math.abs(pos.y - P.pos.y - 1) < 1.5) { hit = true; P.hurt(p.dmg, p.src); } }
      if (g.solidAt(pos.x, pos.z)) hit = true;
      if (hit || p.life <= 0) {
        if (p.aoe) { g.fx.spawn('fireball', pos.clone(), { size: 5 }); g.hitArea({ x: pos.x, z: pos.z, r: p.aoe, dmg: p.dmg, kb: 4 }); g.shake(0.25); SFX.play('boom'); }
        else if (hit) g.fx.spawn('hit', pos.clone(), { size: 1.4, color: p.kind === 'efire' ? 0xff7040 : 0xffffff });
        g.scene.remove(p.mesh); this.list.splice(i, 1);
      }
    }
  }
  clear() { for (const p of this.list) this.g.scene.remove(p.mesh); this.list = []; }
}
