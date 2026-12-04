// NewWorldDie — main game: boot, loop, input, gathering, crafting, building, rifts, UI
import { THREE, loadAll, ASSETS, prop, FX, Particles, SFX, iconSVG, setItemRef, clamp, lerp, rand, mulberry } from './core.js';
import { World, Sky, NODE, HALF } from './world.js';
import { Player, Mob, Projectiles, MOBS } from './actors.js';
import { Dungeon, HouseInterior } from './dungeon.js';
import { ITEMS, PLACE, RECIPES, RCAT, WEP_TIER, RACES, CLASSES, REGIONS, QUESTS, SEASONS, DAY_LEN } from './data.js';
setItemRef(ITEMS);

const $ = id => document.getElementById(id);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const TOUCH = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
const Q = TOUCH || Math.min(innerWidth, innerHeight) < 600 ? 0.6 : 1;
const SAVE_KEY = 'newworlddie_save_v1';
const TERR_R = 24;
const RUNTIME_KEYS = new Set(['obj', 'col', 'fire', 'light', 'data', 'y', '_k']);
const itemName = id => id.startsWith('place:') ? PLACE[id.slice(6)].n : id.startsWith('upgrade:') ? 'อาวุธขั้น' + WEP_TIER[+id.slice(8)].n : (ITEMS[id] ? ITEMS[id].n : id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function newState() {
  return { v: 1, name: 'ผู้พเนจร', race: 'fox', cls: 'knight', feat: '#e8893a', hat: false, hood: false, lvRace: 1, expRace: 0, lvCls: 1, expCls: 0,
    hp: 120, sta: 100, hunger: 80, inv: {}, wep: 1, time: 0.3, day: 1, q: 0, cooked: 0, rifts: 0, kills: 0, regions: [], builds: [], bid: 1, hIdx: 0, spawn: null, pos: null };
}

class Game {
  constructor() {
    this.S = newState(); this.mobs = []; this.clock = new THREE.Clock(); this.hs = 0; this.sh = 0; this.zoom = 1; this.mode = 'boot';
    this.inDungeon = false; this.inHouse = null; this.inp = { mx: 0, mz: 0, attack: false, dodge: false, sprint: false, skill: [false, false, false], f: false };
    this.keys = {}; this.dmgPool = []; this.dmgActive = []; this.buildObjs = []; this.interacts = []; this.rifts = []; this.toastQ = [];
    this.timers = { hud: 0, mm: 0, quest: 0, spawn: 0, save: 0, respawn: 0, prod: 0 };
  }
  async boot() {
    const R = this.renderer = new THREE.WebGLRenderer({ antialias: Q > 0.7, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(devicePixelRatio, Q > 0.7 ? 2 : 1.5)); R.setSize(innerWidth, innerHeight);
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.outputColorSpace = THREE.SRGBColorSpace;
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.12;
    $('app').appendChild(R.domElement);
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 400);
    addEventListener('resize', () => { this.cam.aspect = innerWidth / innerHeight; this.cam.updateProjectionMatrix(); R.setSize(innerWidth, innerHeight); });
    const bar = $('loadBar'), txt = $('loadTxt');
    await loadAll(p => { bar.style.width = (p * 60) + '%'; txt.textContent = 'กำลังโหลดโมเดลและเอฟเฟกต์… ' + Math.round(p * 100) + '%'; });
    txt.textContent = 'กำลังหลอมรวมเศษโลก…'; await new Promise(r => setTimeout(r, 30));
    const W = this.world = new World(this.scene, 7, Q);
    W.generate(p => { bar.style.width = (60 + p * 25) + '%'; });
    txt.textContent = 'กำลังปลูกป่าและวางแหล่งทรัพยากร…'; bar.style.width = '88%'; await new Promise(r => setTimeout(r, 30));
    this.spawn = this.findLand(0, 34, 0.5);
    this.pickRifts();
    W.clearZones = [{ x: this.spawn.x, z: this.spawn.z, r: 5 }, ...this.riftSpots.map(r => ({ x: r.x, z: r.z, r: 7 }))];
    W.buildTerrain(); W.buildWater(); W.buildGrass(); W.scatter(this.spawn);
    this.sky = new Sky(this.scene, Q); this.fx = new FX(this.scene); this.parts = new Particles(this.scene); this.flies = new Particles(this.scene, 160);
    this.proj = new Projectiles(this); this.mobRoot = new THREE.Group(); this.scene.add(this.mobRoot);
    this.makeRifts();
    this.mmBase = this.renderMapBase(256);
    bar.style.width = '100%';
    this.bindInput(); this.bindUI();
    // shader warm-up
    W.updateGrass(this.spawn.x, this.spawn.z, true);
    this.cam.position.set(this.spawn.x + 20, 22, this.spawn.z + 30); this.cam.lookAt(this.spawn.x, 0, this.spawn.z);
    R.compile(this.scene, this.cam);
    $('load').classList.add('hide'); this.showTitle();
    R.setAnimationLoop(() => this.frame());
  }
  findLand(x, z, maxSlope) {
    const W = this.world;
    for (let r = 0; r < 60; r += 2) for (let a = 0; a < 6.28; a += 0.4) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (W.height(px, pz) > 1.0 && W.slope(px, pz) < maxSlope) return { x: px, z: pz }; }
    return { x, z };
  }
  // ---------- title / creator ----------
  showTitle() {
    this.mode = 'title'; $('title').classList.remove('hide');
    let has = false; try { has = !!localStorage.getItem(SAVE_KEY); } catch (e) { }
    $('bCont').disabled = !has;
  }
  openCreator() {
    $('title').classList.add('hide'); $('creator').classList.remove('hide'); this.mode = 'creator';
    const S = this.S = newState(); S.pos = { ...this.spawn };
    const raceEl = $('cRace'), clsEl = $('cCls'), colEl = $('cCol');
    const cols = ['#e8893a', '#f4f0e8', '#3a3a44', '#c9a46a', '#d9534f', '#7fb6ff', '#a36bff', '#5bbf6a'];
    const render = () => {
      raceEl.innerHTML = Object.entries(RACES).map(([k, r]) => `<button class="chip${S.race === k ? ' on' : ''}" data-r="${k}">${r.n}</button>`).join('');
      const rc = RACES[S.race]; $('cRaceD').innerHTML = `<b>${rc.n}</b> — ${rc.d}<ul>${rc.bonus.map(b => `<li>${b}</li>`).join('')}</ul>`;
      clsEl.innerHTML = Object.entries(CLASSES).map(([k, c]) => `<button class="card${S.cls === k ? ' on' : ''}" data-c="${k}"><b>${c.n}</b><span>${c.range === 'melee' ? 'ระยะประชิด' : 'ระยะไกล'} · HP ${c.hp} · ATK ${c.atk}</span></button>`).join('');
      const cc = CLASSES[S.cls]; $('cClsD').innerHTML = `${cc.d}<ul>${cc.skills.map(s => `<li><b>${s.k}</b> ${s.n} — ${s.d}</li>`).join('')}</ul>`;
      colEl.innerHTML = cols.map(c => `<button style="background:${c}" class="${S.feat === c ? 'on' : ''}" data-col="${c}" aria-label="สี ${c}"></button>`).join('');
      $('hoodL').style.display = S.cls === 'rogue' ? '' : 'none'; $('cHat').checked = S.hat; $('cHood').checked = S.hood;
    };
    const rebuild = () => { S.hp = 999; if (this.player) this.scene.remove(this.player.actor.root); this.player = new Player(this, S); S.hp = this.player.maxHP(); this.player.face = 0.5; this.player.actor.play('Idle'); };
    raceEl.onclick = e => { const b = e.target.closest('[data-r]'); if (b) { S.race = b.dataset.r; SFX.init(); SFX.play('ui'); render(); rebuild(); this.player.actor.play('Cheer', { once: true }); } };
    clsEl.onclick = e => { const b = e.target.closest('[data-c]'); if (b) { S.cls = b.dataset.c; SFX.init(); SFX.play('ui'); render(); rebuild(); const c = CLASSES[S.cls]; this.player.actor.play(c.combo[0], { once: true }); } };
    colEl.onclick = e => { const b = e.target.closest('[data-col]'); if (b) { S.feat = b.dataset.col; render(); rebuild(); } };
    $('cHat').onchange = e => { S.hat = e.target.checked; rebuild(); };
    $('cHood').onchange = e => { S.hood = e.target.checked; rebuild(); };
    render(); rebuild();
  }
  startGame(loaded) {
    SFX.init();
    $('creator').classList.add('hide'); $('title').classList.add('hide');
    const S = this.S;
    if (!loaded) { S.name = ($('cName').value || 'ผู้พเนจร').trim().slice(0, 14); S.spawn = { ...this.spawn }; S.pos = { ...this.spawn }; S.hp = this.player.maxHP(); }
    if (!this.player || loaded) { if (this.player) this.scene.remove(this.player.actor.root); this.player = new Player(this, S); }
    if (loaded) { for (const b of S.builds) this.spawnBuild(b, false); this.recalcTerr(); }
    this.mode = 'play'; $('hud').classList.remove('hide');
    if (TOUCH) $('touch').classList.remove('hide'); else $('skbar').classList.remove('hide');
    this.renderSkills(); this.renderHot(); this.updateQuestUI();
    this.player.pos.set(S.pos.x, 0, S.pos.z); this.camTarget = this.player.pos.clone();
    if (!loaded) setTimeout(() => this.banner('NewWorldDie', 'ตื่นขึ้นท่ามกลางเศษเสี้ยวของโลกที่ล่มสลาย…'), 400);
    else this.toast('โหลดเซฟแล้ว — ยินดีต้อนรับกลับ ' + S.name, 'good');
    this.world.updateGrass(S.pos.x, S.pos.z, true);
  }
  // ---------- save ----------
  save(silent) {
    if (this.mode !== 'play') return; const S = this.S;
    if (!this.inDungeon && !this.inHouse) S.pos = { x: this.player.pos.x, z: this.player.pos.z };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S, (k, v) => RUNTIME_KEYS.has(k) ? undefined : v)); if (!silent) this.toast('บันทึกเกมแล้ว', 'good'); } catch (e) { if (!silent) this.toast('บันทึกไม่ได้ในเบราว์เซอร์นี้', 'warn'); }
  }
  load() {
    try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (!s) return false; this.S = Object.assign(newState(), s); return true; } catch (e) { return false; }
  }
  // ---------- rifts ----------
  pickRifts() {
    const W = this.world, R = mulberry(99); this.riftSpots = [];
    const want = [['meadow', this.spawn.x + 30, this.spawn.z - 26], ['swamp'], ['moon'], ['mesa'], ['frost'], ['coast']];
    for (const [rg, fx, fz] of want) {
      const c = REGIONS[rg].c; let best = null;
      for (let i = 0; i < 80; i++) {
        const x = (fx ?? c[0]) + (R() - 0.5) * (fx ? 14 : 60), z = (fz ?? c[1]) + (R() - 0.5) * (fx ? 14 : 60);
        if (W.height(x, z) > 1.0 && W.slope(x, z) < 0.45 && W.region(x, z) === rg) { best = { x, z, region: rg, tier: REGIONS[rg].tier }; break; }
      }
      if (best) this.riftSpots.push(best);
    }
  }
  makeRifts() {
    for (const r of this.riftSpots) {
      const g = new THREE.Group(), y = this.world.height(r.x, r.z);
      g.position.set(r.x, y, r.z);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.16, 10, 40), new THREE.MeshBasicMaterial({ color: 0xc58cff }));
      ring.position.y = 2.1; g.add(ring);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1.6, 40), new THREE.MeshBasicMaterial({ map: ASSETS.fx.swirl, color: 0xb070ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      disc.position.y = 2.1; g.add(disc);
      const core = new THREE.Mesh(new THREE.CircleGeometry(1.45, 40), new THREE.MeshBasicMaterial({ color: 0x1a0830, transparent: true, opacity: 0.85, side: THREE.DoubleSide })); core.position.y = 2.1; core.position.z = -0.01; g.add(core);
      for (let i = 0; i < 6; i++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.25 + Math.random() * 0.2, 0), new THREE.MeshLambertMaterial({ color: 0x8a6ab0, emissive: 0x6a2ab0, emissiveIntensity: 0.6 })); s.userData.a = i / 6 * Math.PI * 2; g.add(s); }
      const glow = new THREE.Mesh(new THREE.CircleGeometry(3.2, 32), new THREE.MeshBasicMaterial({ color: 0x9a4aff, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.rotation.x = -Math.PI / 2; glow.position.y = 0.06; g.add(glow);
      this.world.group.add(g); r.obj = g; r.ring = ring; r.disc = disc; this.rifts.push(r);
    }
  }
  // ---------- frame ----------
  frame() {
    let dt = Math.min(0.05, this.clock.getDelta()); const t = performance.now() * 0.001;
    if (this.hs > 0) { this.hs -= dt; dt *= 0.08; }
    const W = this.world, S = this.S;
    W.uni.uTime.value = t; W.waterMat.uniforms.uTime.value = t;
    if (this.mode === 'title') {
      const a = t * 0.04, c = this.spawn; this.cam.position.set(c.x + Math.cos(a) * 46, 26, c.z + Math.sin(a) * 46); this.cam.lookAt(c.x, 2, c.z);
      this.sky.update(0.38, V(c.x, 0, c.z), W.weights(c.x, c.z)); W.updateGrass(c.x, c.z);
      W.waterMat.uniforms.uSun.value.setScalar(1);
    } else if (this.mode === 'creator') {
      const p = this.player; p.actor.mixer.update(dt); p.actor.root.position.copy(p.pos); p.pos.y = W.height(p.pos.x, p.pos.z); p.actor.root.rotation.y = p.face + Math.sin(t * 0.5) * 0.25;
      if (!p.actor.cur || !p.actor.cur.isRunning()) p.actor.play('Idle');
      const narrow = innerWidth < 720;
      this.cam.position.set(p.pos.x + (narrow ? 0 : -1.6), p.pos.y + (narrow ? 3.4 : 2.2), p.pos.z + (narrow ? 7.5 : 5.6)); this.cam.lookAt(p.pos.x + (narrow ? 0 : -2.2), p.pos.y + (narrow ? 0.3 : 1.1), p.pos.z);
      this.sky.update(0.4, p.pos, W.weights(p.pos.x, p.pos.z)); W.updateGrass(p.pos.x, p.pos.z);
    } else if (this.mode === 'play') this.tick(dt, t);
    this.fx.update(dt, this.cam); this.parts.update(dt); this.flies.update(dt);
    this.updateDmg(dt);
    this.renderer.render(this.scene, this.cam);
  }
  tick(dt, t) {
    const S = this.S, P = this.player, W = this.world;
    // time of day
    if (!this.inDungeon) { S.time += dt / DAY_LEN; if (S.time >= 1) { S.time -= 1; S.day++; this.toast('วันใหม่ — วันที่ ' + S.day, 'good'); } }
    // input
    const inp = this.inp; this.readMove();
    const blocked = !$('panel').classList.contains('hide') || this.place;
    const fin = { mx: blocked ? 0 : inp.mx, mz: blocked ? 0 : inp.mz, attack: !blocked && inp.attack, dodge: !blocked && inp.dodge, sprint: inp.sprint, skill: blocked ? [0, 0, 0] : inp.skill };
    if (this.place) { fin.mx = inp.mx; fin.mz = inp.mz; }
    P.update(dt, fin);
    inp.dodge = false; inp.skill = [false, false, false]; if (!this.mouseHeld && !this.touchAtk) inp.attack = false;
    if (inp.f) { inp.f = false; if (!blocked) this.interact(); }
    // mobs, projectiles
    for (const m of this.mobs) m.update(dt);
    this.mobs = this.mobs.filter(m => !m.gone);
    this.proj.update(dt);
    // world systems
    const w = this.inDungeon || this.inHouse ? null : W.weights(P.pos.x, P.pos.z);
    if (!this.inDungeon && !this.inHouse) {
      W.updateGrass(P.pos.x, P.pos.z); W.uni.uPlayer.value.set(P.pos.x, P.pos.z);
      const sk = this.sky.update(S.time, P.pos, w); W.waterMat.uniforms.uSun.value.setScalar(this.sky.sunMul); W.waterMat.uniforms.uNight.value = this.sky.night;
      for (const r of this.rifts) { r.disc.rotation.z -= dt * 1.6; r.ring.rotation.z += dt * 0.4; r.obj.children.forEach(c => { if (c.userData.a !== undefined) { c.userData.a += dt * 0.8; c.position.set(Math.cos(c.userData.a) * 2.6, 2.1 + Math.sin(c.userData.a * 2) * 0.6, Math.sin(c.userData.a) * 2.6 * 0.4); c.rotation.y += dt * 2; } }); }
      this.timers.spawn -= dt; if (this.timers.spawn <= 0) { this.timers.spawn = 2.5; this.spawner(); }
      this.timers.respawn -= dt; if (this.timers.respawn <= 0) { this.timers.respawn = 5; W.respawn(t, P.pos.x, P.pos.z); }
      // fireflies at night or in moon forest
      const ff = Math.max(this.sky.night * 0.8, w.moon, w.swamp * 0.6);
      if (Math.random() < ff * 0.5) this.flies.burst(V(P.pos.x + rand(-16, 16), P.pos.y + rand(0.5, 3), P.pos.z + rand(-14, 10)), 1, { color: w.moon > 0.4 ? 0x9fd0ff : 0xd8ff7a, speed: 0.4, up: 0.2, life: 4, size: 0.22, grav: 0, float: true });
      this.assignLights(t);
      for (const b of this.buildObjs) if (b.fire) { b.fire.scale.y = 1 + Math.sin(t * 13 + b.x) * 0.2; if (Math.random() < 0.25) this.parts.burst(V(b.x, b.y + 0.8, b.z), 1, { color: [0xffb24a, 0xff7a2a], speed: 0.3, up: 2.5, life: 0.7, size: 0.18, grav: -1 }); }
      this.timers.prod -= dt; if (this.timers.prod <= 0) { this.timers.prod = 1; this.produce(1); }
    } else if (this.inDungeon) {
      this.sky.update(0.5, P.pos, null);
      this.dungeonTick(dt);
    } else this.sky.update(0.5, P.pos, null);
    if (this.inDungeon || this.inHouse) this.indoorLight();
    // camera
    this.camTarget.lerp(P.pos, Math.min(1, dt * 6));
    const z = this.zoom * (this.inHouse ? 0.62 : this.inDungeon ? 0.9 : 1);
    const off = V(0, 16 * z, 9.5 * z);
    const sh = this.sh > 0 ? this.sh : 0; this.sh = Math.max(0, this.sh - dt * 1.8);
    this.cam.position.copy(this.camTarget).add(off).add(V(rand(-sh, sh), rand(-sh, sh), rand(-sh, sh)));
    this.cam.lookAt(this.camTarget.x, this.camTarget.y + 0.8, this.camTarget.z);
    // placement ghost
    if (this.place) this.updatePlace();
    // interactions
    this.updatePrompt();
    // timers
    this.timers.hud -= dt; if (this.timers.hud <= 0) { this.timers.hud = 0.1; this.updateHUD(); }
    this.timers.mm -= dt; if (this.timers.mm <= 0) { this.timers.mm = 0.25; this.drawMini(); }
    this.timers.quest -= dt; if (this.timers.quest <= 0) { this.timers.quest = 0.5; this.checkQuest(); this.checkRegion(); }
    this.timers.save -= dt; if (this.timers.save <= 0) { this.timers.save = 25; this.save(true); }
  }
  assignLights(t) {
    const P = this.player.pos, src = [];
    for (const b of this.buildObjs) if (b.fire) src.push([b.x, b.y + 1.2, b.z, 0xff9a40, (4 + Math.sin(t * 11 + b.x) * 0.8) * (0.4 + this.sky.night), 16]);
    for (const r of this.rifts) src.push([r.x, r.obj.position.y + 2.2, r.z, 0xb070ff, 8, 14]);
    src.sort((a, b) => ((a[0] - P.x) ** 2 + (a[2] - P.z) ** 2) - ((b[0] - P.x) ** 2 + (b[2] - P.z) ** 2));
    this.sky.pool.forEach((l, i) => { const s = src[i]; if (!s || (s[0] - P.x) ** 2 + (s[2] - P.z) ** 2 > 45 * 45) { l.intensity = 0; return; } l.position.set(s[0], s[1], s[2]); l.color.setHex(s[3]); l.intensity = s[4]; l.distance = s[5]; });
  }
  indoorLight() {
    const s = this.sky; s.hemi.color.set(this.inHouse ? 0xffe2c0 : 0x5a4a8a); s.hemi.groundColor.set(this.inHouse ? 0x6a4a2a : 0x1a1020); s.hemi.intensity = this.inHouse ? 1.2 : 0.75;
    s.sun.intensity = this.inHouse ? 0.6 : 0.25; s.sun.color.set(this.inHouse ? 0xffe0b0 : 0x8a7aff);
    const bg = this.inHouse ? 0x1a1410 : 0x0a0714; s.bg.set(bg); this.scene.fog.color.set(bg); this.scene.fog.near = 30; this.scene.fog.far = this.inHouse ? 90 : 60;
    s.lantern.intensity = this.inHouse ? 3 : 10;
    if (this.inHouse) { const h = this.inHouse, p = s.pool; p[0].position.set(h.ox + h.w / 2, 4.5, h.oz + h.d / 2); p[0].color.setHex(0xffd29a); p[0].intensity = 26; p[0].distance = 28; p[1].intensity = p[2].intensity = 0; }
  }
  // ---------- helpers used by actors ----------
  groundHeight(x, z) { return (this.inDungeon || this.inHouse) ? 0 : this.world.height(x, z); }
  walkResolve(x0, z0, x1, z1, r, mob) {
    if (this.inDungeon || this.inHouse) {
      const A = this.inDungeon || this.inHouse;
      if (A.walkable(x1, z1, r)) return [x1, z1]; if (A.walkable(x1, z0, r)) return [x1, z0]; if (A.walkable(x0, z1, r)) return [x0, z1]; return [x0, z0];
    }
    const W = this.world, lim = HALF - 3; x1 = clamp(x1, -lim, lim); z1 = clamp(z1, -lim, lim);
    const h = W.height(x1, z1); if (h < -5.2 || (mob && h < -0.5)) return [x0, z0];
    const [ox, oz] = W.collide(x1, z1, r); return [x1 + ox, z1 + oz];
  }
  solidAt(x, z) { if (this.inDungeon) return !this.inDungeon.walkable(x, z, 0.05); if (this.inHouse) return !this.inHouse.walkable(x, z, 0.05); return false; }
  nearestMob(p, r, face, arc) {
    let best = null, bd = r;
    for (const m of this.mobs) { if (m.dead) continue; const dx = m.pos.x - p.x, dz = m.pos.z - p.z, d = Math.hypot(dx, dz) - m.r; if (d > bd) continue; if (face !== undefined) { const a = Math.abs(((Math.atan2(dx, dz) - face + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (a > arc) continue; } bd = d; best = m; }
    return best;
  }
  hitArea(o) {
    let n = 0;
    for (const m of this.mobs) {
      if (m.dead) continue; const dx = m.pos.x - o.x, dz = m.pos.z - o.z, d = Math.hypot(dx, dz);
      if (d > o.r + m.r) continue;
      if (o.arc && d > 1.0) { const a = Math.abs(((Math.atan2(dx, dz) - o.dir + Math.PI * 3) % (Math.PI * 2)) - Math.PI); if (a > o.arc / 2 + 0.25) continue; }
      m.hurt(o.dmg, V(o.x, 0, o.z), o.kb ?? 2, o.stun); n++;
    }
    if (n) this.shake(0.08 + Math.min(0.15, n * 0.03));
    return n;
  }
  shoot(o) { this.proj.add(o); }
  shake(a) { this.sh = Math.max(this.sh, a); }
  hitStop(t) { this.hs = Math.max(this.hs, t); }
  spawnMob(kind, x, z, lvl, o = {}) { const m = new Mob(this, kind, x, z, lvl, o); this.mobs.push(m); return m; }
  // ---------- spawner (overworld) ----------
  spawner() {
    const P = this.player, W = this.world, night = this.sky.night > 0.6;
    for (const m of this.mobs) if (!m.dead && Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z) > 75) { this.mobRoot.remove(m.obj); m.gone = true; }
    const alive = this.mobs.filter(m => !m.dead && !m.gone).length, cap = night ? 15 : 11;
    if (alive >= cap) return;
    for (let k = 0; k < 2; k++) {
      const a = Math.random() * 6.28, d = rand(26, 44), x = P.pos.x + Math.cos(a) * d, z = P.pos.z + Math.sin(a) * d;
      if (W.height(x, z) < 0.6 || W.slope(x, z) > 0.8 || this.inTerritory(x, z)) continue;
      const rg = W.region(x, z), tier = REGIONS[rg].tier;
      let kind;
      if (night && Math.random() < 0.65) kind = ['skel', 'skel', 'skelR', 'skelM', 'skelW'][Math.floor(Math.random() * (tier >= 3 ? 5 : 3))];
      else kind = rg === 'frost' ? (Math.random() < 0.7 ? 'slime' : 'skelW') : (Math.random() < 0.6 ? 'slime' : (rg === 'moon' ? 'slime' : 'boar'));
      this.spawnMob(kind, x, z, tier, { region: rg, awaken: kind.startsWith('skel') });
    }
  }
  onMobKilled(m) {
    const S = this.S; S.kills++;
    this.addExp('cls', m.d.exp * (1 + (m.lvl - 1) * 0.5)); this.addExp('race', m.d.exp * 0.25);
    for (const [id, [a, b, p]] of Object.entries(m.d.drop)) if (Math.random() < p) { const n = Math.round(rand(a, b)); if (n > 0) this.give(id, n, m.pos); }
    if (this.inDungeon) this.roomCheck();
    if (m.d.boss) this.bossDown(m);
  }
  // ---------- inventory / exp ----------
  give(id, n, at) {
    const S = this.S; S.inv[id] = (S.inv[id] || 0) + n;
    this.toast(`+${n} ${itemName(id)}`, '', id);
    if (at) this.dmgText(at.clone ? at.clone().add(V(0, 2, 0)) : V(at.x, (at.y || 0) + 2, at.z), `+${n} ${itemName(id)}`, 'i');
    SFX.play('pick'); this.renderHot();
  }
  has(req) { for (const [k, v] of Object.entries(req)) if ((this.S.inv[k] || 0) < v) return false; return true; }
  take(req) { for (const [k, v] of Object.entries(req)) { this.S.inv[k] -= v; if (this.S.inv[k] <= 0) delete this.S.inv[k]; } this.renderHot(); }
  expNeed(lv) { return Math.round(30 * Math.pow(lv, 1.6)); }
  addExp(kind, v) {
    const S = this.S; v *= (RACES[S.race].exp || 1);
    const lk = kind === 'race' ? 'lvRace' : 'lvCls', ek = kind === 'race' ? 'expRace' : 'expCls';
    S[ek] += v;
    while (S[ek] >= this.expNeed(S[lk]) && S[lk] < 50) {
      S[ek] -= this.expNeed(S[lk]); S[lk]++;
      this.banner(kind === 'race' ? `เลเวลเผ่า ${RACES[S.race].n} ${S[lk]}` : `เลเวลอาชีพ ${CLASSES[S.cls].n} ${S[lk]}`, 'HP และพลังโจมตีเพิ่มขึ้น');
      SFX.play('level'); S.hp = this.player.maxHP(); this.fx.spawn('star', this.player.pos.clone().add(V(0, 1.2, 0)), { size: 5, life: 1, follow: this.player.actor.root, off: V(0, 1.2, 0), color: 0xffe08a });
      this.fx.spawn('swirl', this.player.pos.clone(), { mode: 'ground', size: 4, life: 1.2, spin: 4, follow: this.player.actor.root, off: V(0, 0.1, 0), color: 0xffd060 });
      this.player.play('Cheer', { once: true, restart: true }); this.player.lock = 0.6;
    }
  }
  // ---------- gathering ----------
  gather(node) {
    const S = this.S, P = this.player, d = NODE[node.t];
    if (d.tool) {
      const best = d.tool === 'axe' ? (S.inv.axe2 ? 'axe2' : S.inv.axe ? 'axe' : null) : (S.inv.pick2 ? 'pick2' : S.inv.pick ? 'pick' : null);
      if (!best) { if (!this.warnT || performance.now() > this.warnT) { this.toast(d.tool === 'axe' ? 'ต้องมีขวานก่อน — เก็บกิ่งไม้ ก้อนหินเล็ก เส้นใย แล้วกด C คราฟต์ขวานหิน' : 'ต้องมีอีเต้อก่อน — คราฟต์อีเต้อหินที่เมนูคราฟต์ (C)', 'warn'); this.warnT = performance.now() + 2500; } return false; }
      if (d.tier && ITEMS[best].tier < d.tier) { if (!this.warnT || performance.now() > this.warnT) { this.toast('ผลึกแข็งเกินไป — ต้องใช้อีเต้อทองแดง', 'warn'); this.warnT = performance.now() + 2500; } return false; }
      P.faceTo(node.x, node.z); P.showTool(best); P.play('1H_Melee_Attack_Chop', { once: true, restart: true, ts: 1.35 }); P.lock = 0.62; P.state = 'gather';
      setTimeout(() => {
        if (node.dead) return; const pow = ITEMS[best].tier; node.hp -= pow;
        const tp = V(node.x, node.y + (node.t === 'tree' ? 1.4 : 0.6), node.z);
        if (node.t === 'tree' || node.t === 'cactus') { SFX.play('chop'); this.parts.burst(tp, 8, { color: node.t === 'cactus' ? [0x5aa04a, 0x8ad06a] : [0xd8a868, 0x8a5a2b, 0x5aa04a], speed: 4, up: 4, size: 0.22 }); }
        else { SFX.play('mine'); this.parts.burst(tp, 9, { color: node.t === 'ore' ? [0xffa060, 0x8a7a6a] : node.t === 'crystal' ? [0xbff0ff, 0xffffff] : [0xa0a6ac, 0x707478], speed: 5, up: 4, size: 0.2 }); this.fx.spawn('hit', tp, { size: 1.2 }); }
        node.ip.setScaled(node.i, 0.9); setTimeout(() => { if (!node.dead) node.ip.setScaled(node.i, 1.04); setTimeout(() => { if (!node.dead) node.ip.set(node.i, true); }, 70); }, 70);
        this.shake(0.05);
        if (node.hp <= 0) this.harvest(node, true);
      }, 300);
    } else {
      P.faceTo(node.x, node.z); P.showTool(null); P.play('PickUp', { once: true, restart: true, ts: 1.8 }); P.lock = 0.5; P.state = 'gather';
      setTimeout(() => { if (!node.dead) this.harvest(node, false); }, 300);
    }
    return true;
  }
  harvest(node, big) {
    const S = this.S, d = NODE[node.t];
    this.world.killNode(node, performance.now() * 0.001);
    const dbl = Math.random() < (RACES[S.race].dbl || 0);
    for (const [id, [a, b]] of Object.entries(d.drop)) { let n = Math.round(rand(a, b)); if (dbl) n *= 2; if (n > 0) this.give(id, n, V(node.x, node.y, node.z)); }
    if (d.extra) for (const [id, p] of Object.entries(d.extra)) if (Math.random() < p) this.give(id, 1);
    if (dbl) this.dmgText(V(node.x, node.y + 3, node.z), 'เก็บได้ 2 เท่า!', 'c');
    this.addExp('race', big ? 6 : 2);
    if (node.t === 'tree') this.treeFall(node);
    else if (big) this.parts.burst(V(node.x, node.y + 0.5, node.z), 16, { color: [0x9aa0a6, 0x6a6e72], speed: 5, up: 5, size: 0.3 });
    else this.parts.burst(V(node.x, node.y + 0.4, node.z), 6, { color: [0xffffff, 0xd8f0a0], speed: 2, up: 3, size: 0.15 });
    this.checkQuest();
  }
  treeFall(node) {
    const ip = node.ip, P = this.player; const g = new THREE.Mesh(ip.geo, this.fallMat || (this.fallMat = new THREE.MeshLambertMaterial({ vertexColors: true }))); g.scale.setScalar(node.s); g.castShadow = true;
    const pivot = new THREE.Group(); pivot.position.set(node.x, node.y, node.z); pivot.add(g); this.scene.add(pivot);
    const away = Math.atan2(node.x - P.pos.x, node.z - P.pos.z); pivot.rotation.y = away;
    let t = 0; const step = () => {
      t += 0.016; const k = Math.min(1, t / 0.9); pivot.rotation.x = (k * k) * 1.45;
      if (k >= 1 && !pivot.userData.d) { pivot.userData.d = 1; SFX.play('boom'); this.shake(0.12); this.parts.burst(V(node.x + Math.sin(away) * 4, node.y + 0.3, node.z + Math.cos(away) * 4), 22, { color: [0xc9b98a, 0x7aa04a], speed: 6, up: 3, size: 0.4, grav: 6 }); }
      if (t > 1.6) { g.position.y -= 0.03; }
      if (t < 2.4) requestAnimationFrame(step); else this.scene.remove(pivot);
    }; step();
  }
  // ---------- interactions ----------
  collectInteracts() {
    const P = this.player, L = []; const S = this.S, near = (x, z, r) => Math.hypot(x - P.pos.x, z - P.pos.z) < r;
    if (this.inDungeon) {
      for (const o of this.dObjs) if (!o.used && near(o.x, o.z, o.r)) L.push(o);
    } else if (this.inHouse) {
      const h = this.inHouse; if (near(h.door.x, h.door.z, 2.2)) L.push({ label: 'ออกจากบ้าน', fn: () => this.exitHouse() });
      for (const it of h.items) if (PLACE[it.t].kind === 'bed' && near(it.x, it.z, 2.2)) L.push({ label: 'นอนหลับ (ตั้งจุดเกิด)', fn: () => this.sleep(it.x, it.z) });
    } else {
      for (const r of this.rifts) if (near(r.x, r.z, 3.4)) L.push({ label: `เข้าสู่รอยแยกมิติ (ระดับ ${r.tier})`, fn: () => this.enterRift(r) });
      for (const b of this.buildObjs) {
        const pd = PLACE[b.t]; if (!near(b.x, b.z, pd.r + 1.8)) continue;
        if (pd.kind === 'house') L.push({ label: 'เข้าบ้าน', fn: () => this.enterHouse(b) });
        else if (pd.kind === 'bed') L.push({ label: 'นอนหลับ (ตั้งจุดเกิด)', fn: () => this.sleep(b.x, b.z) });
        else if (b.t === 'campfire') L.push({ label: 'ทำอาหารที่กองไฟ', fn: () => this.openPanel('craft', 'food') });
        else if (b.t === 'workbench') L.push({ label: 'ใช้โต๊ะช่าง', fn: () => this.openPanel('craft', 'mat') });
        else if (pd.kind === 'prod') { const st = b.data.store || {}; const n = Object.values(st).reduce((a, v) => a + Math.floor(v), 0); L.push({ label: n ? `เก็บผลผลิต (${n})` : `${pd.n} — กำลังผลิต…`, fn: () => this.collectProd(b) }); }
      }
    }
    return L;
  }
  updatePrompt() {
    const P = this.player, L = this.collectInteracts(); this.curInter = L[0] || null;
    let txt = null, hp = null;
    if (this.curInter) txt = this.curInter.label;
    else if (!this.inDungeon && !this.inHouse) {
      const n = this.world.nearestNode(P.pos.x, P.pos.z, 2.6);
      if (n) { const d = NODE[n.t]; const tool = d.tool === 'axe' ? 'ตัด' : d.tool === 'pick' ? 'ขุด' : 'เก็บ'; txt = `${tool}${d.n}`; this.curNode = n; if (d.hp > 1) hp = n.hp / d.hp; } else this.curNode = null;
    }
    const el = $('hPrompt');
    if (txt && !this.place) { el.classList.remove('hide'); if (this._pt !== txt + hp) { this._pt = txt + hp; $('hPromptT').innerHTML = esc(txt) + (hp != null ? ` <span class="hpb"><i style="width:${hp * 100}%"></i></span>` : ''); } } else el.classList.add('hide');
    // target bar
    const boss = this.mobs.find(m => m.d.boss && !m.dead);
    const tg = boss || (this.lastHit && !this.lastHit.dead && performance.now() - this.lastHitT < 4000 ? this.lastHit : null);
    const te = $('hTgt');
    if (tg) { te.classList.remove('hide'); te.classList.toggle('boss', !!tg.d.boss); $('hTgtN').textContent = tg.d.boss ? tg.d.n : tg.name; $('hTgtB').style.width = Math.max(0, tg.hp / tg.maxhp * 100) + '%'; } else te.classList.add('hide');
  }
  interact() {
    if (this.busy) return;
    if (this.place) { this.confirmPlace(); return; }
    if (this.curInter) { this.curInter.fn(); return; }
    if (this.curNode) this.gather(this.curNode);
  }
  // ---------- buildings ----------
  spawnBuild(b, anim) {
    const pd = PLACE[b.t]; let obj;
    if (pd.model === 'proc:campfire') {
      obj = new THREE.Group();
      for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28, s = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), new THREE.MeshLambertMaterial({ color: 0x8d949b })); s.position.set(Math.cos(a) * 0.62, 0.12, Math.sin(a) * 0.62); s.castShadow = true; obj.add(s); }
      for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.0, 6), new THREE.MeshLambertMaterial({ color: 0x6a4020 })); l.rotation.z = Math.PI / 2 - 0.5; l.rotation.y = i * 2.1; l.position.y = 0.3; obj.add(l); }
      const fire = new THREE.Group(); [[0xff7a2a, 0.36, 1.0], [0xffc24a, 0.24, 0.75], [0xfff0a0, 0.12, 0.45]].forEach(([c, r, h]) => { const f = new THREE.Mesh(new THREE.ConeGeometry(r, h, 8), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })); f.position.y = 0.3 + h / 2; fire.add(f); }); obj.add(fire);
      b.fire = fire;
    } else if (pd.model === 'proc:workbench') {
      obj = new THREE.Group(); const t = prop('build', 'table_medium', 1.0); obj.add(t);
      const an = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.25, 0.3), new THREE.MeshStandardMaterial({ color: 0x5a5e66, metalness: 0.5, roughness: 0.4 })); an.position.set(0.3, 1.12, 0); obj.add(an);
      const lum = prop('build', 'resource_lumber', 0.5); lum.position.set(-0.4, 1.0, 0); lum.scale.multiplyScalar(0.8); obj.add(lum);
      obj.traverse(o => { if (o.isMesh) { o.castShadow = true; } });
    } else obj = prop('build', pd.model, pd.h);
    if (pd.flat) obj.position.y += 0.02;
    const inside = b.house != null;
    const y = inside ? 0 : this.world.height(b.x, b.z);
    obj.position.set(b.x, y + (pd.flat ? 0.02 : 0), b.z); obj.rotation.y = b.rot || 0;
    obj.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    b.obj = obj; b.y = y; b.data = b; b.store = b.store || {};
    if (inside) return obj;
    this.world.group.add(obj); this.buildObjs.push(b);
    if (pd.kind !== 'deco' || pd.r > 0.5) { b.col = { x: b.x, z: b.z, r: pd.r * (pd.kind === 'house' ? 0.85 : 0.8) }; if (b.t !== 'campfire') this.world.colliders.add(b.col); }
    if (anim) { obj.scale.y *= 0.05; const tgt = obj.scale.y / 0.05; let k = 0; const grow = () => { k += 0.05; obj.scale.y = tgt * Math.min(1, 0.05 + k * k); if (k < 1) requestAnimationFrame(grow); }; grow(); }
    return obj;
  }
  recalcTerr() {
    const flags = this.buildObjs.filter(b => b.t === 'flag'); this.flags = flags;
    let pts = 0; this.terrHasWell = false;
    for (const b of this.S.builds) {
      const pd = PLACE[b.t]; const inT = b.house != null || flags.some(f => Math.hypot(f.x - b.x, f.z - b.z) < TERR_R);
      if (!inT) continue;
      pts += pd.pts ?? (pd.kind === 'house' ? (b.t === 'house2' ? 10 : 6) : pd.kind === 'prod' ? 3 : pd.kind === 'flag' ? 2 : 1);
      if (b.t === 'well') this.terrHasWell = true;
      if (b.items) for (const it of b.items) pts += PLACE[it.t].pts ?? 1;
    }
    this.terrPts = pts; const th = [0, 8, 20, 40, 70]; let lv = 0; for (let i = 0; i < th.length; i++) if (pts >= th[i] && flags.length) lv = i + 1; this.terrLv = lv;
  }
  inTerritory(x, z) { return (this.flags || []).some(f => Math.hypot(f.x - x, f.z - z) < TERR_R); }
  produce(dt) {
    for (const b of this.buildObjs) { const pd = PLACE[b.t]; if (pd.kind !== 'prod') continue; b.store = b.store || {}; for (const [k, v] of Object.entries(pd.prod)) b.store[k] = Math.min(20, (b.store[k] || 0) + v * dt / pd.every); }
  }
  collectProd(b) {
    let any = false; for (const [k, v] of Object.entries(b.store || {})) { const n = Math.floor(v); if (n > 0) { this.give(k, n, V(b.x, b.y + 2, b.z)); b.store[k] -= n; any = true; } }
    if (!any) this.toast(PLACE[b.t].d);
  }
  startPlace(type) {
    if (this.inDungeon) { this.toast('สร้างสิ่งก่อสร้างในรอยแยกไม่ได้', 'warn'); return; }
    const pd = PLACE[type];
    if (this.inHouse && !pd.inside && !['barrel', 'crate'].includes(type)) { this.toast('สิ่งนี้ต้องสร้างกลางแจ้ง', 'warn'); return; }
    this.closePanel();
    const ghost = this.spawnBuild({ t: type, x: 0, z: 0, rot: 0, house: 0 }, false);
    ghost.traverse(o => { if (o.isMesh) { o.material = new THREE.MeshBasicMaterial({ color: 0x6aff8a, transparent: true, opacity: 0.45, depthWrite: false }); o.castShadow = false; } if (o.isLight) o.intensity = 0; });
    this.scene.add(ghost);
    const ring = new THREE.Mesh(new THREE.RingGeometry(TERR_R - 0.25, TERR_R, 96), new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; this.scene.add(ring);
    this.place = { type, ghost, rot: this.player.face, ring };
    $('buildbar').classList.remove('hide'); $('bbName').textContent = pd.n;
  }
  updatePlace() {
    const pl = this.place, P = this.player, pd = PLACE[pl.type];
    const d = pd.r + 1.6; let x = P.pos.x + Math.sin(P.face) * d, z = P.pos.z + Math.cos(P.face) * d; x = Math.round(x * 2) / 2; z = Math.round(z * 2) / 2;
    const y = this.groundHeight(x, z); pl.ghost.position.set(x, y + (pd.flat ? 0.02 : 0), z); pl.ghost.rotation.y = pl.rot; pl.x = x; pl.z = z;
    let msg = '';
    if (this.inHouse) { if (!this.inHouse.walkable(x, z, pd.r * 0.6)) msg = 'วางชนผนังหรือของอื่น'; }
    else {
      const W = this.world;
      if (W.height(x, z) < 0.3) msg = 'วางบนน้ำไม่ได้';
      else if (W.slope(x, z) > 0.7) msg = 'พื้นชันเกินไป';
      else if (pd.terr && !this.inTerritory(x, z)) msg = 'ต้องอยู่ในอาณาเขต (ปักธงก่อน)';
      else if (this.rifts.some(r => Math.hypot(r.x - x, r.z - z) < 6)) msg = 'ใกล้รอยแยกเกินไป';
      else { for (const c of W.colliders.query(x, z, pd.r + 4)) { if (c.node && c.node.dead) continue; if (Math.hypot(c.x - x, c.z - z) < c.r + pd.r * 0.85) { msg = 'มีสิ่งกีดขวาง'; break; } } }
      if (!msg && Math.hypot(P.pos.x - x, P.pos.z - z) < pd.r * 0.7) msg = 'ถอยออกมาอีกนิด';
    }
    pl.ok = !msg; pl.ghost.traverse(o => { if (o.isMesh) o.material.color.set(msg ? 0xff6a5a : 0x6aff8a); });
    const f = (this.flags || []).reduce((a, b) => !a || Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a, null);
    pl.ring.visible = !this.inHouse && (!!f || pl.type === 'flag'); if (pl.type === 'flag') pl.ring.position.set(x, y + 0.15, z); else if (f) pl.ring.position.set(f.x, f.y + 0.15, f.z);
    const bm = $('bbMsg'); bm.textContent = msg ? '— ' + msg : (TOUCH ? '— เดินเพื่อเลือกตำแหน่ง' : '— เดินเพื่อเลือกตำแหน่ง · คลิก/Enter วาง'); bm.className = msg ? 'bad' : '';
  }
  confirmPlace() {
    const pl = this.place; if (!pl) return; if (!pl.ok) { SFX.play('hurt'); return; }
    const key = 'place:' + pl.type; if (!(this.S.inv[key] > 0)) { this.cancelPlace(); return; }
    this.S.inv[key]--; if (!this.S.inv[key]) delete this.S.inv[key];
    const b = { id: this.S.bid++, t: pl.type, x: pl.x, z: pl.z, rot: pl.rot };
    if (this.inHouse) { const hb = this.inHouse.build; hb.items = hb.items || []; const it = { t: pl.type, x: pl.x - this.inHouse.ox, z: pl.z - this.inHouse.oz, rot: pl.rot }; hb.items.push(it); this.addHouseItem(it); }
    else { if (PLACE[pl.type].kind === 'house') b.hIdx = this.S.hIdx++; this.S.builds.push(b); this.spawnBuild(b, true); }
    this.parts.burst(V(pl.x, this.groundHeight(pl.x, pl.z) + 0.3, pl.z), 24, { color: [0xd8c8a0, 0xa89070], speed: 5, up: 3, size: 0.4, grav: 5 });
    SFX.play('place'); this.addExp('race', 15); this.recalcTerr(); this.renderHot();
    this.toast('สร้าง ' + PLACE[pl.type].n + ' แล้ว', 'good');
    if (pl.type === 'flag') this.banner('ประกาศอาณาเขต!', 'สิ่งก่อสร้างในรัศมี 24 เมตรจะเพิ่มระดับดินแดนของคุณ');
    this.cancelPlace(); this.checkQuest(); this.save(true);
  }
  cancelPlace() { const pl = this.place; if (!pl) return; this.scene.remove(pl.ghost); this.scene.remove(pl.ring); this.place = null; $('buildbar').classList.add('hide'); }
  // ---------- house interior ----------
  enterHouse(b) {
    if (this.inHouse || this.busy) return;
    this.fadeDo(() => {
      this.leaveOverworld();
      const h = new HouseInterior(this, b.hIdx || 0, b.t === 'house2'); h.build = b; this.inHouse = h; this.houseFrom = { x: b.x + Math.sin(b.rot || 0) * 0, z: b.z };
      for (const it of b.items || []) this.addHouseItem(it);
      this.player.pos.set(h.door.x, 0, h.door.z - 1.5); this.player.face = Math.PI; this.camTarget.copy(this.player.pos);
      this.banner('บ้านของ ' + this.S.name, 'กด C เพื่อคราฟต์เฟอร์นิเจอร์ แล้ววางตกแต่ง');
    });
  }
  addHouseItem(it) {
    const h = this.inHouse, pd = PLACE[it.t]; const obj = this.spawnBuild({ t: it.t, x: h.ox + it.x, z: h.oz + it.z, rot: it.rot, house: 1 }, false);
    h.group.add(obj); h.items.push({ t: it.t, x: h.ox + it.x, z: h.oz + it.z, r: pd.r * 0.7, flat: pd.flat });
  }
  exitHouse() {
    if (!this.inHouse || this.busy) return; const b = this.inHouse.build;
    this.fadeDo(() => { if (!this.inHouse) return; this.inHouse.dispose(); this.inHouse = null; this.enterOverworld(); const a = (b.rot || 0); this.player.pos.set(b.x + Math.sin(a) * (PLACE[b.t].r + 1.5), 0, b.z + Math.cos(a) * (PLACE[b.t].r + 1.5)); this.camTarget.copy(this.player.pos); });
  }
  sleep(x, z) {
    const S = this.S; S.spawn = { x: this.inHouse ? this.inHouse.build.x : x, z: this.inHouse ? this.inHouse.build.z + PLACE[this.inHouse.build.t].r + 1.5 : z + 2 };
    if (S.time > 0.72 || S.time < 0.22) {
      this.fadeDo(() => { if (S.time > 0.5) S.day++; S.time = 0.26; S.hp = this.player.maxHP(); S.sta = 100; S.hunger = Math.max(0, S.hunger - 15); this.banner('อรุณสวัสดิ์ — วันที่ ' + S.day, 'นอนหลับเต็มอิ่ม HP ฟื้นฟูเต็ม และตั้งจุดเกิดใหม่แล้ว'); this.save(true); }, 900);
    } else this.toast('ตั้งจุดเกิดที่นี่แล้ว (นอนข้ามคืนได้ช่วงเย็น/กลางคืน)', 'good');
  }
  // ---------- rifts & dungeons ----------
  leaveOverworld() { this.world.group.visible = false; for (const m of this.mobs) this.mobRoot.remove(m.obj); this.mobs = []; this.proj.clear(); this.fx.clear(); }
  enterOverworld() { this.world.group.visible = true; this.world.updateGrass(this.player.pos.x, this.player.pos.z, true); }
  enterRift(r) {
    if (this.inDungeon || this.busy) return; SFX.play('portal');
    this.fadeDo(() => {
      this.leaveOverworld(); this.riftFrom = r;
      const D = this.inDungeon = new Dungeon(this, r.tier, r.region, Math.floor(Math.random() * 1e9));
      const s = D.rooms[0]; this.player.pos.set(s.cx, 0, s.cz + 4); this.player.face = Math.PI; this.camTarget.copy(this.player.pos);
      this.dObjs = [];
      const exitP = this.makePortal(V(s.cx, 0, s.cz + 6.5)); D.group.add(exitP); this.dObjs.push({ x: s.cx, z: s.cz + 6.5, r: 2.8, label: 'ออกจากรอยแยก', fn: () => this.exitRift(false) });
      const tr = D.rooms.find(q => q.kind === 'treasure'); if (tr) this.addChest(tr.cx, tr.cz, false);
      this.banner('รอยแยกมิติ — ' + REGIONS[r.region].n, 'เศษเสี้ยวโลกที่ตายแล้วซ้อนทับกับโลกนี้ชั่วคราว ระดับ ' + r.tier);
    });
  }
  makePortal(pos) {
    const g = new THREE.Group(); g.position.copy(pos);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.13, 10, 36), new THREE.MeshBasicMaterial({ color: 0x8fe3ff })); ring.position.y = 1.8; g.add(ring);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.3, 36), new THREE.MeshBasicMaterial({ map: ASSETS.fx.swirl, color: 0x6ad0ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); disc.position.y = 1.8; g.add(disc);
    g.userData.disc = disc; this.portals = this.portals || []; this.portals.push(disc);
    return g;
  }
  addChest(x, z, gold) {
    const c = prop('dungeon', gold ? 'chest_gold' : 'chest', gold ? 1.3 : 1.0); c.position.set(x, 0, z); c.rotation.y = 0; c.traverse(o => { if (o.isMesh) o.castShadow = true; }); this.inDungeon.group.add(c);
    const o = { x, z, r: 2.4, label: gold ? 'เปิดหีบสมบัติผู้พิทักษ์' : 'เปิดหีบสมบัติ', fn: () => { o.used = true; this.openChest(c, gold, x, z); } }; this.dObjs.push(o);
    this.fx.spawn('star', V(x, 1.4, z), { size: 2.4, life: 2.5, color: 0xffd76a });
  }
  openChest(c, gold, x, z) {
    const tier = this.inDungeon.tier; SFX.play('craft'); this.player.play('Interact', { once: true, restart: true }); this.player.lock = 0.5;
    c.rotation.x = -0.15; this.parts.burst(V(x, 1, z), 30, { color: [0xffd76a, 0xffffff, 0xb78cff], speed: 5, up: 7, size: 0.3 });
    const pool = { meadow: ['copper', 'gel', 'herb'], swamp: ['mushroom', 'gel', 'herb'], moon: ['moonleaf', 'crystal', 'gel'], mesa: ['copper', 'copper', 'plank'], frost: ['crystal', 'crystal', 'moonleaf'], coast: ['copper', 'gel', 'berry'] }[this.inDungeon.region] || ['copper'];
    for (const id of pool) this.give(id, Math.round(rand(1, 2 + tier)), V(x, 1, z));
    if (gold) { this.give('fragment', 2 + tier, V(x, 1, z)); this.give('potion', 1); }
    else if (Math.random() < 0.5) this.give('fragment', 1, V(x, 1, z));
  }
  dungeonTick(dt) {
    const D = this.inDungeon, P = this.player; D.update(dt, P.pos.x, P.pos.z);
    for (const d of this.portals || []) d.rotation.z -= dt * 1.8;
    const r = D.roomAt(P.pos.x, P.pos.z);
    if (r && !r.entered) {
      const lx = P.pos.x - r.ox, lz = P.pos.z - r.oz;
      if (lx > 2 && lx < 18 && lz > 2 && lz < 18) {
        r.entered = true; const tier = D.tier;
        if (r.kind === 'fight') {
          const n = 2 + Math.min(3, tier) + (Math.random() < 0.5 ? 1 : 0), pool = tier >= 3 ? ['skel', 'skelR', 'skelM', 'skelW'] : tier >= 2 ? ['skel', 'skelR', 'skelM', 'slime'] : ['skel', 'slime', 'slime', 'skelR'];
          for (let i = 0; i < n; i++) { const k = pool[Math.floor(Math.random() * pool.length)]; this.spawnMob(k, r.ox + rand(4, 16), r.oz + rand(3, 12), tier, { awaken: k.startsWith('skel'), region: 'rift' }); }
          this.toast('ศัตรูตื่นขึ้นจากความตาย!', 'warn'); this.shake(0.15);
        } else if (r.kind === 'boss') {
          this.spawnMob('boss', r.cx, r.cz - 3, tier, { awaken: true, region: 'rift' }); this.spawnMob('skel', r.cx - 5, r.cz, tier, { awaken: true, region: 'rift' }); this.spawnMob('skelM', r.cx + 5, r.cz, tier, { awaken: true, region: 'rift' });
          this.banner(MOBS.boss.n, 'ผู้พิทักษ์แห่งรอยแยกตื่นขึ้นแล้ว — ระวังวงสีแดงบนพื้น!', 'warn'); SFX.play('boom'); this.shake(0.4);
        }
      }
    }
  }
  roomCheck() {
    const D = this.inDungeon; for (const r of D.rooms) { if (!r.entered || r.cleared) continue; const alive = this.mobs.some(m => !m.dead && D.roomAt(m.pos.x, m.pos.z) === r); if (!alive && r.kind === 'fight') { r.cleared = true; this.toast('ห้องนี้ปลอดภัยแล้ว', 'good'); if (Math.random() < 0.35) this.addChest(r.cx, r.cz, false); } }
  }
  bossDown(m) {
    const D = this.inDungeon; if (!D) return; const r = D.roomAt(m.pos.x, m.pos.z); r.cleared = true;
    for (const o of this.mobs) if (!o.dead) o.hurt(9999, null);
    this.banner('พิชิตผู้พิทักษ์แห่งรอยแยก!', 'หีบสมบัติและประตูกลับปรากฏขึ้นแล้ว'); SFX.play('level');
    this.S.rifts++; this.addExp('cls', 120 * D.tier); this.addExp('race', 40 * D.tier);
    setTimeout(() => { if (!this.inDungeon) return; this.addChest(r.cx, r.cz - 2, true); const p = this.makePortal(V(r.cx, 0, r.cz + 5)); D.group.add(p); this.dObjs.push({ x: r.cx, z: r.cz + 5, r: 2.8, label: 'กลับสู่ทวีป', fn: () => this.exitRift(true) }); }, 1500);
    this.checkQuest();
  }
  exitRift(won) {
    if (!this.inDungeon || this.busy) return; SFX.play('portal');
    this.fadeDo(() => { if (!this.inDungeon) return; this.inDungeon.dispose(); this.inDungeon = null; this.portals = []; for (const m of this.mobs) this.mobRoot.remove(m.obj); this.mobs = []; this.proj.clear(); this.enterOverworld(); const r = this.riftFrom; this.player.pos.set(r.x, 0, r.z + 4); this.camTarget.copy(this.player.pos); if (won) this.toast('รอยแยกสงบลงชั่วคราว — เข้าใหม่ได้เสมอ (ด่านจะสุ่มใหม่)'); });
  }
  fadeDo(fn, hold = 450) { if (this.busy) return; this.busy = true; const f = $('fade'); f.classList.add('on'); setTimeout(() => { try { fn(); } finally { setTimeout(() => { f.classList.remove('on'); this.busy = false; }, hold * 0.4); } }, hold); }
  onPlayerDeath() { setTimeout(() => $('death').classList.remove('hide'), 1200); }
  revive() {
    $('death').classList.add('hide');
    this.fadeDo(() => {
      if (this.inDungeon) { this.inDungeon.dispose(); this.inDungeon = null; this.portals = []; this.enterOverworld(); }
      if (this.inHouse) { this.inHouse.dispose(); this.inHouse = null; this.enterOverworld(); }
      for (const m of this.mobs) this.mobRoot.remove(m.obj); this.mobs = []; this.proj.clear();
      const sp = this.S.spawn || this.spawn; this.player.revive(sp.x, sp.z); this.camTarget.copy(this.player.pos);
    });
  }
  // ---------- quests / regions ----------
  questProgress(q) {
    const S = this.S, rows = [], g = q.goal;
    const cnt = t => this.S.builds.filter(b => b.t === t).length + this.S.builds.reduce((a, b) => a + (b.items || []).filter(i => i.t === t).length, 0);
    if (g.have) for (const [k, v] of Object.entries(g.have)) rows.push([itemName(k), Math.min(v, S.inv[k] || 0), v]);
    if (g.built) for (const [k, v] of Object.entries(g.built)) rows.push(['สร้าง ' + PLACE[k].n, Math.min(v, cnt(k)), v]);
    if (g.cooked) rows.push(['ทำอาหาร', Math.min(g.cooked, S.cooked), g.cooked]);
    if (g.rift) rows.push(['พิชิตรอยแยก', Math.min(g.rift, S.rifts), g.rift]);
    if (g.regions) rows.push(['ภูมิภาคที่ค้นพบ', Math.min(g.regions, S.regions.length), g.regions]);
    if (g.terr) rows.push(['ระดับดินแดน', Math.min(g.terr, this.terrLv || 0), g.terr]);
    if (g.wep) rows.push(['ขั้นอาวุธ', Math.min(g.wep, S.wep), g.wep]);
    return rows;
  }
  checkQuest() {
    const S = this.S, q = QUESTS[S.q]; if (!q) { this.updateQuestUI(); return; }
    const rows = this.questProgress(q);
    if (rows.every(r => r[1] >= r[2])) {
      S.q++; this.banner('ภารกิจสำเร็จ: ' + q.n, 'ได้รับรางวัล'); SFX.play('level');
      if (q.rw.exp) { this.addExp('race', q.rw.exp * 0.6); this.addExp('cls', q.rw.exp * 0.4); }
      if (q.rw.items) for (const [k, v] of Object.entries(q.rw.items)) this.give(k, v);
      this.player.play('Cheer', { once: true, restart: true }); this.player.lock = 0.6; this.save(true);
    }
    this.updateQuestUI();
  }
  updateQuestUI() {
    const q = QUESTS[this.S.q], el = $('hQuest');
    if (!q) { el.innerHTML = '<b>ภารกิจหลักสำเร็จทั้งหมด</b><p>อิสระในการสำรวจ สร้าง และพิชิตรอยแยก</p>'; return; }
    const rows = this.questProgress(q); const h = `<b>${esc(q.n)}</b><p>${esc(q.d)}</p><ul>${rows.map(r => `<li class="${r[1] >= r[2] ? 'ok' : ''}"><span>${esc(r[0])}</span><span>${r[1]}/${r[2]}</span></li>`).join('')}</ul>`;
    if (h !== this._qh) { el.innerHTML = h; this._qh = h; }
  }
  checkRegion() {
    if (this.inDungeon || this.inHouse) return; const P = this.player, rg = this.world.region(P.pos.x, P.pos.z), S = this.S;
    if (!S.regions.includes(rg) && this.world.height(P.pos.x, P.pos.z) > 0.2) { S.regions.push(rg); this.banner('ค้นพบ: ' + REGIONS[rg].n, REGIONS[rg].sub); this.addExp('race', 25); SFX.play('portal'); this.checkQuest(); }
    this.curRegion = rg;
  }
  // ---------- UI: HUD ----------
  updateHUD() {
    const S = this.S, P = this.player, mh = P.maxHP();
    $('hName').textContent = S.name; $('hCls').textContent = RACES[S.race].n + ' · ' + CLASSES[S.cls].n;
    $('hLv').innerHTML = `เผ่า ${S.lvRace}<br>อาชีพ ${S.lvCls}`;
    $('hPort').style.setProperty('--e', (S.expCls / this.expNeed(S.lvCls) * 100) + '%');
    $('hHp').style.width = (S.hp / mh * 100) + '%'; $('hHpT').textContent = Math.ceil(S.hp) + '/' + mh;
    $('hHu').style.width = S.hunger + '%'; $('hHuT').textContent = S.hunger <= 0 ? 'หิวมาก!' : 'อิ่ม ' + Math.round(S.hunger);
    $('hSt').style.width = S.sta + '%';
    const bf = []; if (P.buffs.guard > 0) bf.push('โล่ ' + P.buffs.guard.toFixed(0)); if (P.buffs.rage > 0) bf.push('โทสะ ' + P.buffs.rage.toFixed(0)); if (P.buffs.regen > 0) bf.push('ฟื้นฟู ' + P.buffs.regen.toFixed(0)); if (this.inTerritory(P.pos.x, P.pos.z) && !this.inDungeon) bf.push('ในอาณาเขต'); if (P.swim) bf.push('ว่ายน้ำ');
    const bh = bf.map(b => `<span>${b}</span>`).join(''); if (bh !== this._bh) { $('hBuff').innerHTML = bh; this._bh = bh; }
    const hh = Math.floor(S.time * 24), mm = Math.floor((S.time * 24 - hh) * 60);
    $('hReg').textContent = this.inDungeon ? 'รอยแยกมิติ' : this.inHouse ? 'บ้านของคุณ' : REGIONS[this.curRegion || 'meadow'].n;
    $('hTime').textContent = `${SEASONS[Math.floor((S.day - 1) / 7) % 4]} · วันที่ ${S.day} · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    // skill cooldowns
    for (let i = 0; i < 3; i++) { const sk = this.cls.skills[i], c = P.cds[i]; for (const el of this.skEls[i]) { el.style.setProperty('--p', (c / sk.cd * 100) + '%'); el.textContent = c > 0 ? Math.ceil(c) : ''; } }
  }
  get cls() { return CLASSES[this.S.cls]; }
  renderSkills() {
    const c = this.cls; this.skEls = [[], [], []];
    $('skbar').innerHTML = c.skills.map((s, i) => `<button class="sk" data-sk="${i}" title="${esc(s.n + ' — ' + s.d)}"><kbd>${s.k}</kbd>${esc(s.n)}<span class="cd" data-cd="${i}"></span></button>`).join('');
    $('skbar').querySelectorAll('[data-cd]').forEach(e => this.skEls[+e.dataset.cd].push(e));
    ['aQ', 'aE', 'aR'].forEach((id, i) => { const b = $(id); b.querySelector('.nm').textContent = c.skills[i].n.slice(0, 6); this.skEls[i].push(b.querySelector('.cd')); });
  }
  hotItems() { const inv = this.S.inv; return Object.keys(inv).filter(k => (ITEMS[k] && ITEMS[k].food) || k.startsWith('place:')).sort((a, b) => (a.startsWith('place:') - b.startsWith('place:')) || a.localeCompare(b)).slice(0, TOUCH ? 6 : 8); }
  renderHot() {
    const it = this.hotItems(); const n = TOUCH ? 6 : 8;
    let h = ''; for (let i = 0; i < n; i++) { const k = it[i]; h += `<button class="slot" data-h="${k || ''}" aria-label="${k ? esc(itemName(k)) : 'ช่องว่าง'}">${TOUCH ? '' : `<kbd>${i + 1}</kbd>`}${k ? iconSVG(k, 30) + `<small>${this.S.inv[k]}</small>` : ''}</button>`; }
    if (h !== this._hh) { $('hHot').innerHTML = h; this._hh = h; }
  }
  useItem(k) {
    if (!k || !(this.S.inv[k] > 0)) return;
    if (k.startsWith('place:')) { this.startPlace(k.slice(6)); return; }
    const f = ITEMS[k].food; if (!f) return; const S = this.S, P = this.player;
    S.inv[k]--; if (!S.inv[k]) delete S.inv[k];
    if (f.hunger) S.hunger = Math.min(100, S.hunger + f.hunger); if (f.hp) { S.hp = clamp(S.hp + f.hp, 1, P.maxHP()); this.dmgText(P.pos.clone().add(V(0, 2.3, 0)), (f.hp > 0 ? '+' : '') + f.hp + ' HP', f.hp > 0 ? 'h' : 'p'); } if (f.sta) S.sta = 100; if (f.regen) P.buffs.regen = f.regen;
    SFX.play('eat'); P.play('Use_Item', { once: true, restart: true, ts: 1.4 }); P.lock = 0.4; this.toast('ใช้ ' + ITEMS[k].n); this.renderHot();
  }
  toast(msg, cls = '', icon) {
    const el = document.createElement('div'); el.className = 'toast ' + cls; el.innerHTML = (icon ? iconSVG(icon, 22) : '') + `<span>${esc(msg)}</span>`;
    const box = $('toasts'); box.appendChild(el); while (box.children.length > 6) box.firstChild.remove();
    setTimeout(() => { el.style.transition = 'opacity .4s'; el.style.opacity = '0'; setTimeout(() => el.remove(), 400); }, 2800);
  }
  banner(t, s, cls = '') { const b = $('banner'); $('banT').textContent = t; $('banS').textContent = s || ''; b.className = 'on ' + cls; clearTimeout(this._bt); this._bt = setTimeout(() => b.className = '', 3200); }
  dmgText(pos, v, cls) {
    let el = this.dmgPool.pop(); if (!el) { el = document.createElement('div'); $('dmg').appendChild(el); }
    el.className = 'dn ' + cls; el.textContent = v; el.style.display = '';
    this.dmgActive.push({ el, pos: pos.clone(), t: 0, vx: rand(-0.6, 0.6) });
  }
  updateDmg(dt) {
    const v = new THREE.Vector3();
    for (let i = this.dmgActive.length - 1; i >= 0; i--) {
      const d = this.dmgActive[i]; d.t += dt; d.pos.y += dt * 1.6; d.pos.x += d.vx * dt;
      if (d.t > 1.1) { d.el.style.display = 'none'; this.dmgPool.push(d.el); this.dmgActive.splice(i, 1); continue; }
      v.copy(d.pos).project(this.cam); const x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight;
      const s = d.t < 0.12 ? 1.4 - d.t * 3 : 1; d.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${s})`; d.el.style.left = '0'; d.el.style.top = '0'; d.el.style.opacity = d.t > 0.8 ? (1.1 - d.t) / 0.3 : 1;
    }
  }
  // ---------- minimap ----------
  renderMapBase(N) {
    const c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), img = x.createImageData(N, N), W = this.world;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const wx = -HALF + (i + 0.5) / N * HALF * 2, wz = -HALF + (j + 0.5) / N * HALF * 2, h = W.height(wx, wz), k = (j * N + i) * 4;
      if (h < 0) { const d = clamp(-h / 7, 0, 1); img.data[k] = lerp(110, 30, d); img.data[k + 1] = lerp(200, 90, d); img.data[k + 2] = lerp(210, 150, d); }
      else { const fx = Math.round((wx + HALF)), fz = Math.round((wz + HALF)), q = (fz * (HALF * 2 + 1) + fx) * 3; const sh = 0.85 + clamp(h / 12, 0, 0.3); img.data[k] = W.col[q] * sh; img.data[k + 1] = W.col[q + 1] * sh; img.data[k + 2] = W.col[q + 2] * sh; }
      img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0); return c;
  }
  drawMini() {
    const c = $('mini'), x = c.getContext('2d'), S = 264, P = this.player; x.clearRect(0, 0, S, S);
    x.save(); x.beginPath(); x.arc(S / 2, S / 2, S / 2, 0, 6.29); x.clip();
    if (this.inDungeon) {
      x.fillStyle = '#120c1e'; x.fillRect(0, 0, S, S); const D = this.inDungeon, sc = 2.2;
      for (const r of D.rooms) { if (!r.entered && Math.hypot(r.cx - P.pos.x, r.cz - P.pos.z) > 30) continue; x.fillStyle = r.kind === 'boss' ? '#5a2030' : r.kind === 'treasure' ? '#5a4a20' : '#3a3050'; x.fillRect(S / 2 + (r.ox - P.pos.x) * sc + 2, S / 2 + (r.oz - P.pos.z) * sc + 2, 20 * sc - 4, 20 * sc - 4); }
      for (const m of this.mobs) if (!m.dead) { x.fillStyle = m.d.boss ? '#ff4040' : '#ff8a7a'; x.beginPath(); x.arc(S / 2 + (m.pos.x - P.pos.x) * sc, S / 2 + (m.pos.z - P.pos.z) * sc, m.d.boss ? 6 : 3.5, 0, 6.29); x.fill(); }
    } else if (this.inHouse) { x.fillStyle = '#3a2a1a'; x.fillRect(0, 0, S, S); x.fillStyle = '#fff4dc'; x.font = '500 22px Mitr'; x.textAlign = 'center'; x.fillText('ในบ้าน', S / 2, S / 2 - 18); }
    else {
      const view = 70, N = this.mmBase.width, k = N / (HALF * 2), sx = (P.pos.x + HALF - view) * k, sz = (P.pos.z + HALF - view) * k;
      x.imageSmoothingEnabled = true; x.drawImage(this.mmBase, sx, sz, view * 2 * k, view * 2 * k, 0, 0, S, S);
      const m2 = (wx, wz) => [S / 2 + (wx - P.pos.x) / view * S / 2, S / 2 + (wz - P.pos.z) / view * S / 2];
      for (const f of this.flags || []) { const [a, b] = m2(f.x, f.z); x.strokeStyle = 'rgba(255,210,100,.8)'; x.lineWidth = 2; x.beginPath(); x.arc(a, b, TERR_R / view * S / 2, 0, 6.29); x.stroke(); }
      for (const b of this.buildObjs) { const [a, d] = m2(b.x, b.z); x.fillStyle = '#ffd36a'; x.fillRect(a - 3, d - 3, 6, 6); }
      for (const r of this.rifts) { let [a, b] = m2(r.x, r.z); const dd = Math.hypot(a - S / 2, b - S / 2); if (dd > S / 2 - 10) { a = S / 2 + (a - S / 2) / dd * (S / 2 - 10); b = S / 2 + (b - S / 2) / dd * (S / 2 - 10); } x.fillStyle = '#c070ff'; x.save(); x.translate(a, b); x.rotate(0.785); x.fillRect(-6, -6, 12, 12); x.restore(); }
      for (const m of this.mobs) if (!m.dead) { const [a, b] = m2(m.pos.x, m.pos.z); x.fillStyle = m.d.passive ? '#ffe0a0' : '#ff5a4a'; x.beginPath(); x.arc(a, b, 3.5, 0, 6.29); x.fill(); }
      x.fillStyle = 'rgba(10,20,40,' + this.sky.night * 0.45 + ')'; x.fillRect(0, 0, S, S);
    }
    x.restore();
    x.save(); x.translate(S / 2, S / 2); x.rotate(-P.face + Math.PI); x.fillStyle = '#fff'; x.strokeStyle = '#1a2030'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, -12); x.lineTo(8, 9); x.lineTo(0, 4); x.lineTo(-8, 9); x.closePath(); x.stroke(); x.fill(); x.restore();
  }
  // ---------- panels ----------
  openPanel(kind, sub) {
    if (this.mode !== 'play') return; this.panel = { kind, sub }; $('panel').classList.remove('hide'); SFX.play('ui'); this.renderPanel();
  }
  closePanel() { $('panel').classList.add('hide'); this.panel = null; }
  stationsNear() {
    const P = this.player, s = new Set(); if (this.inDungeon) return s;
    for (const b of this.buildObjs) if (Math.hypot(b.x - P.pos.x, b.z - P.pos.z) < 7 && (b.t === 'campfire' || b.t === 'workbench')) s.add(b.t);
    if (this.inHouse) { for (const b of this.buildObjs) if (b.t === 'workbench' && this.inHouse.build && Math.hypot(b.x - this.inHouse.build.x, b.z - this.inHouse.build.z) < TERR_R) s.add('workbench'); }
    return s;
  }
  renderPanel() {
    const p = this.panel; if (!p) return; const S = this.S, body = $('pBody'), tabs = $('pTabs');
    const T = { craft: 'คราฟต์', inv: 'กระเป๋า', map: 'แผนที่ทวีป', char: 'ตัวละคร', help: 'วิธีเล่น' };
    $('pTitle').textContent = T[p.kind];
    tabs.innerHTML = Object.entries(T).map(([k, n]) => `<button class="tab${p.kind === k ? ' on' : ''}" data-tab="${k}">${n}</button>`).join('');
    if (p.kind === 'craft') {
      const cat = p.sub || 'tool', st = this.stationsNear();
      const catT = Object.entries(RCAT).map(([k, n]) => `<button class="tab${cat === k ? ' on' : ''}" data-cat="${k}">${n}</button>`).join('');
      const stTxt = st.size ? 'สถานีใกล้คุณ: ' + [...st].map(s => PLACE[s].n).join(', ') : 'ไม่มีสถานีใกล้ ๆ (บางสูตรต้องอยู่ใกล้กองไฟหรือโต๊ะช่าง)';
      body.innerHTML = `<div class="tabs" style="margin-bottom:8px">${catT}</div><p style="margin:0 0 8px;font-size:13px;color:#7a5c3c">${stTxt}</p><div class="grid">${RECIPES.filter(r => r.cat === cat).map(r => {
        const owned = ITEMS[r.out] && ITEMS[r.out].tool && S.inv[r.out]; const upTier = r.out.startsWith('upgrade:') ? +r.out.slice(8) : 0;
        const lockSt = r.st && !st.has(r.st), ok = this.has(r.req) && !lockSt && !owned && !(upTier && S.wep >= upTier);
        const name = (r.n > 1 ? r.n + '× ' : '') + itemName(r.out);
        const desc = r.d || (r.out.startsWith('place:') ? PLACE[r.out.slice(6)].d : ITEMS[r.out] ? ITEMS[r.out].d : '');
        return `<button class="rc${ok ? ' ok' : ''}${lockSt ? ' lock' : ''}" data-rc="${r.id}"><span class="ico">${iconSVG(r.out, 34)}</span><span><b>${esc(name)}${owned || (upTier && S.wep >= upTier) ? ' ✓' : ''}</b><span class="req">${Object.entries(r.req).map(([k, v]) => `<span class="${(S.inv[k] || 0) < v ? 'no' : ''}">${iconSVG(k, 16)}${S.inv[k] || 0}/${v}</span>`).join('')}</span>${r.st ? `<span class="st">ต้องใช้: ${PLACE[r.st].n}</span>` : ''}<span class="st" style="color:#6a5a4a">${esc(desc)}</span></span></button>`;
      }).join('')}</div>`;
    } else if (p.kind === 'inv') {
      const keys = Object.keys(S.inv).filter(k => S.inv[k] > 0);
      const sel = p.sel && S.inv[p.sel] ? p.sel : keys[0];
      body.innerHTML = keys.length ? `<div class="inv">${keys.map(k => `<button class="it${k === sel ? ' sel' : ''}" data-it="${k}" aria-label="${esc(itemName(k))}">${iconSVG(k, 36)}<small>${S.inv[k]}</small></button>`).join('')}</div>` + (sel ? `<div class="info">${iconSVG(sel, 40)}<div style="flex:1;min-width:180px"><b>${esc(itemName(sel))}</b> ×${S.inv[sel]}<br><span style="font-size:13px">${esc(sel.startsWith('place:') ? PLACE[sel.slice(6)].d : ITEMS[sel] ? ITEMS[sel].d : '')}</span></div>${(ITEMS[sel] && ITEMS[sel].food) ? `<button class="btn dark" data-use="${sel}">กิน / ใช้</button>` : ''}${sel.startsWith('place:') ? `<button class="btn dark" data-use="${sel}">วางสิ่งก่อสร้าง</button>` : ''}</div>` : '') : '<p>กระเป๋ายังว่างเปล่า — ลองเก็บกิ่งไม้และก้อนหินเล็กบนพื้นดูสิ</p>';
    } else if (p.kind === 'char') {
      const P = this.player, c = this.cls, r = RACES[S.race];
      body.innerHTML = `<div class="cols">
        <div class="box"><h4>${esc(S.name)}</h4><div class="kv"><span>เผ่า</span><b>${r.n}</b><span>อาชีพ</span><b>${c.n}</b><span>HP สูงสุด</span><b>${P.maxHP()}</b><span>พลังโจมตี</span><b>${P.atk().toFixed(1)}</b><span>ความเร็ว</span><b>${P.speed().toFixed(1)}</b><span>อาวุธ</span><b>ขั้น${WEP_TIER[S.wep].n}</b><span>ศัตรูที่ปราบ</span><b>${S.kills}</b><span>รอยแยกที่พิชิต</span><b>${S.rifts}</b><span>ภูมิภาคที่ค้นพบ</span><b>${S.regions.length}/6</b></div></div>
        <div class="box"><h4>การเติบโต (ผสมเลเวลเผ่า + อาชีพ)</h4>เลเวลเผ่า ${r.n} <b>${S.lvRace}</b> <small>(เก็บของ คราฟต์ สร้าง สำรวจ)</small><div class="lvb"><i style="width:${S.expRace / this.expNeed(S.lvRace) * 100}%"></i></div>เลเวลอาชีพ ${c.n} <b>${S.lvCls}</b> <small>(ต่อสู้)</small><div class="lvb"><i style="width:${S.expCls / this.expNeed(S.lvCls) * 100}%"></i></div><b>โบนัสเผ่า</b><ul style="margin:4px 0;padding-left:18px;font-size:13px">${r.bonus.map(b => `<li>${b}</li>`).join('')}</ul></div>
        <div class="box"><h4>สกิลอาชีพ</h4>${c.skills.map(s => `<p style="margin:4px 0;font-size:13px"><b>${s.k} · ${s.n}</b> (คูลดาวน์ ${s.cd} วิ)<br>${s.d}</p>`).join('')}</div>
        <div class="box"><h4>ดินแดนของคุณ</h4><div class="kv"><span>ระดับดินแดน</span><b>${this.terrLv || 0} / 5</b><span>คะแนนดินแดน</span><b>${(this.terrPts || 0).toFixed(1)}</b><span>สิ่งก่อสร้าง</span><b>${S.builds.length}</b></div><p style="font-size:12px;margin:6px 0 0">ปักธงแล้วสร้างบ้าน โรงผลิต และตกแต่งบ้านเพื่อเพิ่มระดับ (8 / 20 / 40 / 70 คะแนน)</p>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn dark" data-act="save">บันทึกเกม</button><button class="btn" style="background:#efe2c2;color:#3d2b1a" data-act="snd">เสียง: ${SFX.vol > 0 ? 'เปิด' : 'ปิด'}</button><button class="btn" style="background:#f3d0c8;color:#7a2a1a" data-act="reset">ลบเซฟและเริ่มใหม่</button></div></div></div>`;
    } else if (p.kind === 'map') {
      body.innerHTML = `<canvas id="bigmap" width="640" height="640"></canvas><div class="grid" style="margin-top:10px">${Object.entries(REGIONS).map(([k, r]) => `<div class="rc" style="min-height:0"><span class="ico" style="background:${r.col}"></span><span><b>${S.regions.includes(k) ? r.n : '??? (ยังไม่ค้นพบ)'}</b><span class="st">ระดับความยาก ${r.tier}${S.regions.includes(k) ? ' · ' + r.sub : ''}</span></span></div>`).join('')}</div>`;
      this.drawBigMap();
    } else if (p.kind === 'help') {
      body.innerHTML = `<div class="help cols">
      <div><h4>เป้าหมาย</h4><p>คุณคือ "ผู้ตื่นจากซากโลก" บนทวีปที่เกิดจากเศษเสี้ยวของโลกที่ตายแล้วมาหลอมรวมกัน เก็บวัตถุดิบ คราฟต์เครื่องมือ สร้างบ้านและขยายดินแดน แล้วพิชิตรอยแยกมิติเพื่อรับเศษโลกเก่า</p>
      <h4>ลูปการเล่น</h4><ul><li>เก็บ <b>กิ่งไม้ / ก้อนหินเล็ก / พงหญ้า</b> ด้วยมือเปล่า</li><li>คราฟต์ <b>ขวานหิน</b> → ตัดต้นไม้ · <b>อีเต้อ</b> → ขุดหินและแร่</li><li>สร้าง <b>กองไฟ</b> ทำอาหาร · ความหิวลดลงตามเวลา ถ้าหิวจนหมดจะเสีย HP</li><li>ปัก <b>ธงอาณาเขต</b> → สร้าง <b>โต๊ะช่าง</b> → แปรรูปไม้/อิฐ → สร้าง <b>บ้าน</b> แล้วเข้าไปตกแต่ง</li><li>รอยแยกสีม่วงบนแผนที่ = ดันเจี้ยนสุ่มใหม่ทุกครั้ง มีบอสและหีบสมบัติ</li><li>กลางคืนโครงกระดูกจะออกมาเดินนอกอาณาเขต</li></ul></div>
      <div><h4>ปุ่มบนคอมพิวเตอร์</h4><ul><li><kbd>WASD</kbd> เดิน · <kbd>Shift</kbd> วิ่ง · <kbd>Space</kbd> หลบ</li><li><kbd>คลิกซ้าย</kbd> หรือ <kbd>J</kbd> โจมตี / เก็บของ (ใช้เครื่องมืออัตโนมัติ)</li><li><kbd>F</kbd> โต้ตอบ (เข้าบ้าน นอน ทำอาหาร เข้ารอยแยก)</li><li><kbd>Q</kbd> <kbd>E</kbd> <kbd>R</kbd> สกิลอาชีพ · <kbd>1-8</kbd> ใช้ของในแถบด่วน</li><li><kbd>C</kbd> คราฟต์ · <kbd>I</kbd> กระเป๋า · <kbd>M</kbd> แผนที่ · <kbd>K</kbd> ตัวละคร · ล้อเมาส์ ซูม</li><li>โหมดวางของ: เดินเลือกตำแหน่ง · <kbd>R</kbd> หมุน · <kbd>คลิก</kbd>/<kbd>Enter</kbd> วาง · <kbd>Esc</kbd> ยกเลิก</li></ul>
      <h4>บนมือถือ</h4><ul><li>ลากนิ้วด้านซ้ายของจอ = จอยเดิน</li><li>ปุ่มใหญ่ขวาล่าง = โจมตี/เก็บ · Q E R = สกิล · หลบ · โต้ตอบ · วิ่ง</li><li>ใช้ 2 นิ้วบีบจอเพื่อซูม</li></ul>
      <h4>เคล็ดลับ</h4><ul><li>วงสีแดงบนพื้น = ศัตรูกำลังจะโจมตีหนัก กดหลบ!</li><li>เผ่า ฟ็อกซ์คิน มีโอกาสเก็บของได้ 2 เท่า</li><li>เกมบันทึกอัตโนมัติทุก 25 วินาทีในเบราว์เซอร์นี้</li></ul></div></div>`;
    }
  }
  drawBigMap() {
    const c = $('bigmap'); if (!c) return; const x = c.getContext('2d'), N = 640, k = N / (HALF * 2), S = this.S, P = this.player;
    x.drawImage(this.mmBase, 0, 0, N, N);
    const m = (wx, wz) => [(wx + HALF) * k, (wz + HALF) * k];
    x.font = '500 15px Mitr'; x.textAlign = 'center';
    for (const [id, r] of Object.entries(REGIONS)) { const [a, b] = m(r.c[0], r.c[1]); const known = S.regions.includes(id); x.fillStyle = 'rgba(20,26,38,.6)'; const t = known ? r.n : '???'; const w = x.measureText(t).width + 14; x.fillRect(a - w / 2, b - 12, w, 22); x.fillStyle = '#fff4dc'; x.fillText(t, a, b + 4); }
    for (const f of this.flags || []) { const [a, b] = m(f.x, f.z); x.strokeStyle = '#ffd36a'; x.lineWidth = 2; x.beginPath(); x.arc(a, b, TERR_R * k, 0, 6.29); x.stroke(); }
    for (const r of this.rifts) { const [a, b] = m(r.x, r.z); x.fillStyle = '#c070ff'; x.strokeStyle = '#fff'; x.save(); x.translate(a, b); x.rotate(0.785); x.fillRect(-6, -6, 12, 12); x.strokeRect(-6, -6, 12, 12); x.restore(); }
    const pp = this.inDungeon ? this.riftFrom : this.inHouse ? this.inHouse.build : P.pos; const [a, b] = m(pp.x, pp.z);
    x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 2; x.beginPath(); x.arc(a, b, 7, 0, 6.29); x.fill(); x.stroke();
    if (S.spawn) { const [s1, s2] = m(S.spawn.x, S.spawn.z); x.fillStyle = '#7fd37f'; x.beginPath(); x.arc(s1, s2, 4, 0, 6.29); x.fill(); }
  }
  craft(id) {
    const r = RECIPES.find(q => q.id === id), S = this.S; if (!r) return;
    const st = this.stationsNear();
    if (ITEMS[r.out] && ITEMS[r.out].tool && S.inv[r.out]) { this.toast('มีเครื่องมือนี้แล้ว'); return; }
    if (r.out.startsWith('upgrade:') && S.wep >= +r.out.slice(8)) { this.toast('อาวุธอยู่ในขั้นนี้แล้ว'); return; }
    if (r.st && !st.has(r.st)) { this.toast('ต้องอยู่ใกล้' + PLACE[r.st].n, 'warn'); return; }
    if (!this.has(r.req)) { this.toast('วัตถุดิบไม่พอ', 'warn'); SFX.play('hurt'); return; }
    this.take(r.req); SFX.play('craft'); this.addExp('race', 5 + Object.values(r.req).reduce((a, b) => a + b, 0) * 0.6);
    if (r.out.startsWith('upgrade:')) { S.wep = +r.out.slice(8); this.player.applyTier(); this.banner('อาวุธขั้น' + WEP_TIER[S.wep].n, 'พลังโจมตี ×' + WEP_TIER[S.wep].mul); this.fx.spawn('erupt', this.player.pos.clone().add(V(0, 1.4, 0)), { size: 4, color: WEP_TIER[S.wep].tint }); this.renderPanel(); this.checkQuest(); return; }
    if (r.cat === 'food') S.cooked++;
    S.inv[r.out] = (S.inv[r.out] || 0) + (r.n || 1);
    this.toast('คราฟต์ ' + itemName(r.out) + (r.n > 1 ? ' ×' + r.n : ''), 'good', r.out); this.renderHot();
    if (r.out.startsWith('place:')) { this.startPlace(r.out.slice(6)); this.checkQuest(); return; }
    this.player.play('Interact', { once: true, restart: true, ts: 1.5 }); this.player.lock = 0.4;
    this.renderPanel(); this.checkQuest();
  }
  // ---------- input ----------
  bindInput() {
    const K = this.keys, inp = this.inp;
    const CODE = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', KeyJ: 'j', KeyF: 'f', KeyQ: 'q', KeyE: 'e', KeyR: 'r', KeyC: 'c', KeyI: 'i', KeyM: 'm', KeyK: 'k', Space: ' ', Enter: 'enter', NumpadEnter: 'enter', Escape: 'escape', Tab: 'tab', ShiftLeft: 'shift', ShiftRight: 'shift', ArrowUp: 'arrowup', ArrowDown: 'arrowdown', ArrowLeft: 'arrowleft', ArrowRight: 'arrowright' };
    const keyOf = e => CODE[e.code] || (/^(Digit|Numpad)[1-8]$/.test(e.code) ? e.code.slice(-1) : e.key.toLowerCase());
    addEventListener('blur', () => { for (const k in K) K[k] = false; this.mouseHeld = false; });
    addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return; const k = keyOf(e); if (e.repeat && !'wasd'.includes(k) && !k.startsWith('arrow') && k !== 'shift' && k !== 'j') return; K[k] = true; if (this.mode !== 'play') return;
      if (k === ' ') { inp.dodge = true; e.preventDefault(); }
      if (k === 'j') inp.attack = true;
      if (k === 'f') inp.f = true;
      if (k === 'enter' && this.place) this.confirmPlace();
      if (this.place && k === 'r') { this.place.rot += Math.PI / 4; return; }
      if (k === 'q') inp.skill[0] = true; if (k === 'e') inp.skill[1] = true; if (k === 'r') inp.skill[2] = true;
      if (k === 'c') this.togglePanel('craft'); if (k === 'i' || k === 'tab') { e.preventDefault(); this.togglePanel('inv'); } if (k === 'm') this.togglePanel('map'); if (k === 'k') this.togglePanel('char');
      if (k === 'escape') { if (this.place) this.cancelPlace(); else this.closePanel(); }
      if (/^[1-8]$/.test(k)) this.useItem(this.hotItems()[+k - 1]);
    });
    addEventListener('keyup', e => { K[keyOf(e)] = false; });
    const cv = this.renderer.domElement;
    cv.addEventListener('mousedown', e => { if (this.mode !== 'play' || e.button !== 0 || TOUCH) return; SFX.init(); if (this.place) { this.confirmPlace(); return; } this.mouseHeld = true; inp.attack = true; });
    addEventListener('mouseup', () => { this.mouseHeld = false; });
    cv.addEventListener('wheel', e => { this.zoom = clamp(this.zoom + Math.sign(e.deltaY) * 0.08, 0.55, 1.5); }, { passive: true });
    // touch joystick
    const zone = $('joyZone'), joy = $('joy'), knob = $('joyK'); let jid = null, jx = 0, jy = 0;
    this.touchMove = { x: 0, y: 0 };
    zone.addEventListener('pointerdown', e => { SFX.init();
      zone.style.pointerEvents = 'none'; const under = document.elementFromPoint(e.clientX, e.clientY); zone.style.pointerEvents = '';
      const hit = under && under.closest('.slot,.tb,.prompt,#mini'); if (hit) { hit.click(); return; }
      jid = e.pointerId; jx = e.clientX; jy = e.clientY; joy.style.left = jx + 'px'; joy.style.top = jy + 'px'; joy.classList.remove('hide'); zone.setPointerCapture(jid); });
    zone.addEventListener('pointermove', e => { if (e.pointerId !== jid) return; let dx = e.clientX - jx, dy = e.clientY - jy; const l = Math.hypot(dx, dy), m = 50; if (l > m) { dx = dx / l * m; dy = dy / l * m; } knob.style.transform = `translate(${dx}px,${dy}px)`; this.touchMove.x = dx / m; this.touchMove.y = dy / m; });
    const end = e => { if (e.pointerId !== jid) return; jid = null; joy.classList.add('hide'); knob.style.transform = ''; this.touchMove.x = this.touchMove.y = 0; };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    const hold = (id, on, off) => { const b = $(id); b.addEventListener('pointerdown', e => { e.preventDefault(); SFX.init(); on(); }); if (off) { b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off); } };
    hold('aAtk', () => { if (this.place) { this.confirmPlace(); return; } this.touchAtk = true; inp.attack = true; }, () => { this.touchAtk = false; });
    hold('aQ', () => inp.skill[0] = true); hold('aE', () => inp.skill[1] = true); hold('aR', () => inp.skill[2] = true);
    hold('aDodge', () => inp.dodge = true); hold('aF', () => inp.f = true);
    hold('aSprint', () => { this.sprintT = !this.sprintT; $('aSprint').style.background = this.sprintT ? 'rgba(255,198,92,.6)' : ''; });
    // pinch zoom
    const pts = new Map(); let pd = 0;
    cv.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') pts.set(e.pointerId, e); });
    cv.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, e); if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); if (pd) this.zoom = clamp(this.zoom * pd / d, 0.55, 1.5); pd = d; } });
    const pe = e => { pts.delete(e.pointerId); pd = 0; }; cv.addEventListener('pointerup', pe); cv.addEventListener('pointercancel', pe);
  }
  readMove() {
    const K = this.keys; let x = 0, z = 0;
    if (K.w || K.arrowup) z -= 1; if (K.s || K.arrowdown) z += 1; if (K.a || K.arrowleft) x -= 1; if (K.d || K.arrowright) x += 1;
    const l = Math.hypot(x, z); if (l) { x /= l; z /= l; }
    if (this.touchMove && (this.touchMove.x || this.touchMove.y)) { x = this.touchMove.x; z = this.touchMove.y; }
    this.inp.mx = x; this.inp.mz = z; this.inp.sprint = !!K.shift || !!this.sprintT;
  }
  togglePanel(k) { if (this.panel && this.panel.kind === k) this.closePanel(); else this.openPanel(k); }
  bindUI() {
    $('bNew').onclick = () => { SFX.init(); SFX.play('ui'); this.openCreator(); };
    $('bCont').onclick = () => { SFX.init(); if (this.load()) { if (this.player) { this.scene.remove(this.player.actor.root); this.player = null; } this.startGame(true); } };
    $('bHelp0').onclick = () => { this.mode = 'play'; this.openPanel('help'); this.mode = 'title'; };
    $('cGo').onclick = () => this.startGame(false);
    $('tCraft').onclick = () => this.togglePanel('craft'); $('tInv').onclick = () => this.togglePanel('inv'); $('tMap').onclick = () => this.togglePanel('map'); $('tChar').onclick = () => this.togglePanel('char'); $('tHelp').onclick = () => this.togglePanel('help');
    $('pX').onclick = () => this.closePanel();
    $('panel').addEventListener('pointerdown', e => { if (e.target.id === 'panel') this.closePanel(); });
    $('pTabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) { this.panel = { kind: b.dataset.tab }; this.renderPanel(); } };
    $('pBody').onclick = e => {
      const c = e.target.closest('[data-cat]'); if (c) { this.panel.sub = c.dataset.cat; this.renderPanel(); return; }
      const r = e.target.closest('[data-rc]'); if (r) { this.craft(r.dataset.rc); return; }
      const it = e.target.closest('[data-it]'); if (it) { this.panel.sel = it.dataset.it; this.renderPanel(); return; }
      const u = e.target.closest('[data-use]'); if (u) { this.useItem(u.dataset.use); if (this.panel) this.renderPanel(); return; }
      const a = e.target.closest('[data-act]'); if (a) {
        if (a.dataset.act === 'save') this.save(); if (a.dataset.act === 'snd') { SFX.vol = SFX.vol > 0 ? 0 : 0.5; if (SFX.master) SFX.master.gain.value = SFX.vol; this.renderPanel(); }
        if (a.dataset.act === 'reset') { if (a.dataset.confirm) { try { localStorage.removeItem(SAVE_KEY); } catch (e) { } location.reload(); } else { a.dataset.confirm = 1; a.textContent = 'กดอีกครั้งเพื่อยืนยันการลบ'; } }
      }
    };
    $('hHot').onclick = e => { const b = e.target.closest('[data-h]'); if (b && b.dataset.h) this.useItem(b.dataset.h); };
    $('skbar').onclick = e => { const b = e.target.closest('[data-sk]'); if (b) this.inp.skill[+b.dataset.sk] = true; };
    $('bRevive').onclick = () => this.revive();
    $('bbOk').onclick = () => this.confirmPlace(); $('bbNo').onclick = () => this.cancelPlace(); $('bbRot').onclick = () => { if (this.place) this.place.rot += Math.PI / 4; };
    $('mini').onclick = () => this.togglePanel('map');
    addEventListener('beforeunload', () => this.save(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(true); });
  }
}

const game = new Game(); window.__game = game;
game.boot().catch(e => { console.error(e); $('loadTxt').textContent = 'เกิดข้อผิดพลาดในการโหลด: ' + e.message; });
