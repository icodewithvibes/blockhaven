// The Spider-Man world (fan content in the spirit of the comics and films; every line, layout and painting is original).
// The ground is spiderworld.js; the cast's skins spiderskins.js. See docs/spider-world.md.
//   Story:  flags.sp.stage, 0..13: Peter before powers, the bite, learning to swing, the loss that teaches him, the
//           suit, then the Goblin, Doctor Octopus, the Vulture and Venom. Objective, arrow and a light beam on the HUD.
//   Cast:   PlayerModels wearing painted skins (Actor). Local to this computer, like the pirate world's crew.
//   Foes:   local Mob instances (physics, hit boxes) with a PlayerModel on them, m.spFoe. Powers and punches reach
//           them because hookPowers() wraps main.js's powerCtx.
//   City:   crimes in progress, rooftop backpacks, photo spots (chapter 8).
import * as THREE from '../vendor/three.module.min.js';
import { Mob, MOB_INFO } from './mobs.js';
import { PlayerModel, loadImage, processSkin } from './skin.js';
import { B, SOLID } from './blocks.js';
import { IT } from './items.js';
import { G as GY, SPOTS, BUGLE_TOP, OSCORP_TOP, lotInfo, queens } from './spiderworld.js';
import { castSkin } from './spiderskins.js';

const DIM = 'spider';
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ST = GY + 1; // where you stand on the street

// ---------- who's who ----------
const WHO = {
  peter: { name: 'Peter', col: '#8ab8ff' }, may: { name: 'Aunt May', col: '#ffb0d0' }, ben: { name: 'Uncle Ben', col: '#f0d090' },
  mj: { name: 'MJ', col: '#ff8a60' }, harry: { name: 'Harry', col: '#d0a0ff' }, jonah: { name: 'J. Jonah Jameson', col: '#ff6050' },
  otto: { name: 'Dr. Octavius', col: '#ffb060' }, ock: { name: 'Doctor Octopus', col: '#ffb060' }, goblin: { name: 'Green Goblin', col: '#8aff5a' },
  vulture: { name: 'The Vulture', col: '#a8e090' }, venom: { name: 'Venom', col: '#d0d0e0' }, bruno: { name: '"Big Brick" Bruno', col: '#ff7070' },
  thief: { name: 'The man in the beanie', col: '#c0c0c0' }, driver: { name: 'Bus driver', col: '#9ac0ff' }, guide: { name: 'Tour guide', col: '#9affd0' },
  announcer: { name: 'Announcer', col: '#ffe066' }, promoter: { name: 'Promoter', col: '#e0c080' }, cop: { name: 'Officer', col: '#9ab0ff' },
  victim: { name: 'Bystander', col: '#ffffff' },
};

// ---------- the chapters ----------
// at: [x, z, radius] (y: you must be at least this high). fight: spawn this fight when you get there and beat it.
const STAGES = [
  { t: 'Just Peter', o: 'Walk to Midtown High. It\'s one block north-east of home, past the corner.', at: [224, -22, 6] },
  { t: 'Field trip', o: 'Wait at the bus stop out front for the class trip to Oscorp', at: [SPOTS.busStop[0], SPOTS.busStop[1], 3.5] },
  { t: 'The exhibit', o: 'Go in and look at the spider exhibit (the glass cases in the middle of the lab)', at: [-32, 61, 2.6] },
  { t: 'Something\'s different', o: 'Climb the wall of your house up onto the roof (walk into a wall to stick to it)', at: [192, 32, 9], y: GY + 11 },
  { t: 'First swing', o: 'Swing over the river into the city and land on the roof of the Daily Bugle (the globe sign)', at: [32, -32, 10], y: BUGLE_TOP },
  { t: 'Easy money', o: 'Go to wrestling night at the warehouse and win the match', at: [96, 32, 7], fight: 'ring' },
  { t: 'The hardest lesson', o: 'Find the man who ran. He\'s hiding by the river docks', at: [118, 120, 16], fight: 'docks' },
  { t: 'A new hero', o: 'Stop 3 crimes in progress around the city', crimes: 3 },
  { t: 'Front page', o: 'Take photos from the 5 camera spots high over the city', photos: 5 },
  { t: 'Green Goblin', o: 'Get to the helipad on top of Oscorp Tower', at: [-32, 64, 10], y: OSCORP_TOP - 1, fight: 'goblin' },
  { t: 'Doctor Octopus', o: 'Get to the university lab before the experiment starts', at: [64, 64, 8], fight: 'ock' },
  { t: 'The Vulture', o: 'Stop the Vulture at the building site', at: [96, -64, 30], fight: 'vulture' },
  { t: 'Venom', o: 'Face Venom at the old church', at: [-32, -96, 22], fight: 'venom' },
  { t: 'Friendly neighbourhood', o: 'The city is yours: stop crimes, find all 20 backpacks, swing!' },
];
const LAST = STAGES.length - 1;
const REWARDS = { 4: [[IT.IRON_INGOT, 6]], 5: [[IT.GOLD_INGOT, 4]], 6: [[IT.GOLD_INGOT, 4]], 8: [[IT.DIAMOND, 3]], 9: [[IT.GOLD_INGOT, 8]],
  10: [[IT.DIAMOND, 4]], 11: [[IT.GOLDEN_APPLE, 3]], 12: [[IT.DIAMOND, 5]], 13: [[IT.DIAMOND, 8], [IT.GOLDEN_APPLE, 4]] };
const NAMES = { 4: 'Spider powers', 5: 'First swing', 7: 'The hardest lesson', 8: 'A new hero', 9: 'Front page', 10: 'Grounded the Goblin',
  11: 'Disarmed Doctor Octopus', 12: 'Clipped the Vulture\'s wings', 13: 'Venom defeated' };

// ---------- foes ----------
const FOES = {
  thug: { name: 'Thug', skin: ['thug1', 'thug2', 'thug3'], hp: 22, dmg: 1.5, speed: 3.6, range: 1.9, cd: 1.3 },
  bat: { name: 'Thug with a bat', skin: ['thug3'], hp: 26, dmg: 2.5, speed: 3.4, range: 2.3, cd: 1.6 },
  gun: { name: 'Thug with a gun', skin: ['thug1'], hp: 18, dmg: 1.5, speed: 3.0, range: 12, cd: 2.0, gun: true },
  thief: { name: 'The man in the beanie', skin: ['thief'], hp: 40, dmg: 2, speed: 4.2, range: 2, cd: 1.2 },
  bruno: { name: '"Big Brick" Bruno', skin: ['bruno'], hp: 90, dmg: 3, speed: 3.4, range: 2.4, cd: 1.6, boss: true, scale: 1.25 },
  goblin: { name: 'Green Goblin', skin: ['goblin'], hp: 280, dmg: 4, speed: 9, range: 3, cd: 2.2, boss: true, fly: true },
  ock: { name: 'Doctor Octopus', skin: ['otto'], hp: 340, dmg: 5, speed: 3.2, range: 7, cd: 1.8, boss: true, scale: 1.05 },
  vulture: { name: 'The Vulture', skin: ['vulture'], hp: 280, dmg: 5, speed: 10, range: 3, cd: 2.0, boss: true, fly: true },
  venom: { name: 'Venom', file: 'venom-24423797.png', hp: 420, dmg: 5, speed: 5.4, range: 2.6, cd: 1.3, boss: true, scale: 1.35 },
};
const VENOM_SKIN = {}; // loaded once
const SUIT_FILE = 'spider-man.png';

// ---------- a person in a scene (or on the street) ----------
class Actor {
  constructor(scene, key, x, y, z, o = {}) {
    this.key = key; this.scene = scene; this.pos = V3(x, y, z); this.yaw = o.yaw || 0; this.speed = 0; this.pose = null; this.path = null;
    this.pm = new PlayerModel(castSkin(o.skin || key), false, o.tag || null);
    this.root = new THREE.Group(); this.root.add(this.pm.root); if (o.scale) this.pm.root.scale.setScalar(o.scale);
    scene.add(this.root); this.h = 1.8 * (o.scale || 1);
  }
  walkTo(x, z, sp = 1.6) { this.path = { x, z, sp }; }
  face(x, z) { this.yaw = Math.atan2(x - this.pos.x, z - this.pos.z); }
  update(dt, ground) {
    this.speed = 0;
    if (this.path) {
      const dx = this.path.x - this.pos.x, dz = this.path.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.15) this.path = null;
      else { const s = Math.min(d, this.path.sp * dt); this.pos.x += dx / d * s; this.pos.z += dz / d * s; this.yaw = Math.atan2(dx, dz); this.speed = this.path.sp; }
      if (ground) { const y = ground(this.pos.x, this.pos.y, this.pos.z); if (y != null) this.pos.y += (y - this.pos.y) * Math.min(1, dt * 12); }
    }
    this.root.position.copy(this.pos);
    this.pm.animate(dt, { yaw: this.yaw + Math.PI, pitch: 0, speed: this.speed, moveYaw: this.yaw + Math.PI, pose: this.pose || '' });
  }
  dispose() { this.scene.remove(this.root); this.pm.dispose(); }
}

export class Spider {
  constructor(scene, ctx) {
    this.scene = scene; this.ctx = ctx;
    this.cast = {}; this.walkers = []; this.foes = []; this.shots = []; this.marks = []; this.later_ = []; this.bubbles = [];
    this.fightT = 0; this.cine = false; this.pin = null; this.forced = false; this.skinOn = false; this.crime = null; this.crimeT = 20;
    this.makeHud(); this.makePickups();
    loadImage('skins/' + FOES.venom.file).then(im => { VENOM_SKIN.sk = processSkin(im); }).catch(() => {});
    loadImage('skins/' + SUIT_FILE).then(im => { this.suitSkin = processSkin(im); }).catch(() => {});
  }
  get F() { const f = this.ctx.flags(); return f.sp || (f.sp = { stage: 0, seen: {}, bp: [], ph: [], crimes: 0 }); }
  get stage() { return this.F.stage || 0; }
  here() { return this.ctx.dim() === DIM; }
  later(sec, fn) { this.later_.push({ t: sec, fn }); }
  go() { this.ctx.switchDim(DIM, V3(2.5, ST + 2, 11.5)); }

  // ================= HUD =================
  makeHud() {
    const st = document.createElement('style');
    st.textContent = `
#spHud { position: fixed; left: 12px; top: 112px; z-index: 6; width: 272px; pointer-events: none; font: 600 13px/1.3 system-ui, sans-serif; color: #fff;
  background: linear-gradient(180deg, rgba(120,16,24,.82), rgba(20,30,80,.78)); border: 2px solid #ff4a4a; border-radius: 10px; padding: 8px 10px 9px; text-shadow: 0 1px 0 #000; display: none; }
#spHud .spT { font: 900 11px/1 system-ui, sans-serif; letter-spacing: .14em; color: #ffd0d0; display: flex; justify-content: space-between; }
#spHud .spN { font: 800 16px/1.2 system-ui, sans-serif; margin: 4px 0 2px; }
#spHud .spO { color: #dbe6ff; }
#spHud .spD { margin-top: 6px; display: flex; align-items: center; gap: 8px; color: #fff0a0; }
#spHud .spA { display: inline-block; width: 22px; height: 22px; line-height: 22px; text-align: center; border-radius: 50%; background: #ff4a4a; color: #fff; font-size: 14px; }
#spHud .spBar { margin-top: 6px; height: 8px; border-radius: 4px; background: rgba(0,0,0,.5); overflow: hidden; display: none; }
#spHud .spBar i { display: block; height: 100%; background: linear-gradient(90deg, #ff3a3a, #ffb040); width: 100%; }
#spHud .spC { margin-top: 5px; font-size: 11px; color: #b8c8ff; }
body.touch #spHud { transform: scale(.8); transform-origin: top left; }
#spBanner { position: fixed; left: 50%; top: 18%; transform: translate(-50%, -20px); z-index: 30; pointer-events: none; text-align: center; opacity: 0; transition: opacity .5s, transform .5s;
  font: 900 clamp(22px, 4vw, 44px)/1.1 system-ui, sans-serif; color: #fff; text-shadow: 0 3px 0 #7a0010, 0 0 30px #ff3040; letter-spacing: .06em; }
#spBanner.show { opacity: 1; transform: translate(-50%, 0); }
#spBanner small { display: block; font: 700 clamp(13px, 1.7vw, 18px)/1.4 system-ui, sans-serif; color: #cfe0ff; letter-spacing: .04em; text-shadow: 0 2px 0 #000; }
.spBub { position: fixed; z-index: 5; pointer-events: none; transform: translate(-50%, -100%); max-width: 240px; padding: 5px 9px; border-radius: 9px; background: rgba(255,255,255,.94); color: #111;
  font: 600 13px/1.3 system-ui, sans-serif; box-shadow: 0 2px 0 rgba(0,0,0,.35); }
.spBub b { display: block; font-size: 10px; letter-spacing: .08em; color: #a01020; }`;
    document.head.appendChild(st);
    const h = this.hud = document.createElement('div'); h.id = 'spHud';
    h.innerHTML = '<div class="spT"><span>🕷 SPIDER-MAN</span><span class="spS"></span></div><div class="spN"></div><div class="spO"></div><div class="spD"><span class="spA">▲</span><span class="spM"></span></div><div class="spBar"><i></i></div><div class="spC"></div>';
    document.body.appendChild(h);
    this.banner = document.createElement('div'); this.banner.id = 'spBanner'; document.body.appendChild(this.banner);
    const g = new THREE.CylinderGeometry(0.7, 0.7, 120, 10, 1, true);
    this.beacon = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff4040, transparent: true, opacity: 0.26, depthWrite: false, side: THREE.DoubleSide }));
    this.beacon.visible = false; this.scene.add(this.beacon);
    this.beacon2 = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x4080ff, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
    this.beacon2.visible = false; this.scene.add(this.beacon2);
  }
  showBanner(top, sub) {
    const b = this.banner; b.textContent = top; if (sub) { const s = document.createElement('small'); s.textContent = sub; b.appendChild(s); }
    b.classList.add('show'); clearTimeout(this.bannerT); this.bannerT = setTimeout(() => b.classList.remove('show'), 3800);
  }
  target() {
    const s = STAGES[this.stage]; if (!s) return null;
    if (s.photos) { const n = PHOTOS.findIndex((_, i) => !this.F.ph.includes(i)); return n >= 0 ? { x: PHOTOS[n][0], z: PHOTOS[n][2], y: PHOTOS[n][1] } : null; }
    if (s.crimes) return this.crime ? { x: this.crime.x, z: this.crime.z } : null;
    if (s.fight && this.fighting) { const f = this.foes.find(f => f.deadT < 0); if (f) return { x: f.pos.x, z: f.pos.z }; }
    if (s.at) return { x: s.at[0], z: s.at[1], y: s.y };
    return null;
  }
  renderHud() {
    const on = this.here() && this.ctx.playing() && !this.ctx.cine(), h = this.hud;
    h.style.display = on ? 'block' : 'none';
    if (!on) { this.beacon.visible = this.beacon2.visible = false; return; }
    const st = this.stage, s = STAGES[st], p = this.ctx.player();
    h.querySelector('.spS').textContent = st < LAST ? `${st + 1}/${LAST}` : '★';
    h.querySelector('.spN').textContent = s.t;
    let o = s.o;
    if (s.crimes) o += `  (${Math.min(s.crimes, this.F.crimes - (this.F.crimes0 || 0))}/${s.crimes})`;
    if (s.photos) o += `  (${this.F.ph.length}/5)`;
    h.querySelector('.spO').textContent = o;
    const t = this.target(), d = h.querySelector('.spD');
    if (t) {
      const dx = t.x - p.pos.x, dz = t.z - p.pos.z, dist = Math.hypot(dx, dz);
      const rel = wrapA(Math.atan2(dx, dz) - (p.yaw + Math.PI));
      d.style.display = 'flex'; h.querySelector('.spA').style.transform = `rotate(${(-rel * 180 / Math.PI).toFixed(0)}deg)`;
      h.querySelector('.spM').textContent = dist < 5 ? (t.y && p.pos.y < t.y - 1 ? `up! (${Math.round(t.y - p.pos.y)} higher)` : 'right here') : `${Math.round(dist)} blocks` + (t.y && p.pos.y < t.y - 3 ? ', up high' : '');
      this.beacon.visible = dist > 12; this.beacon.position.set(t.x, (t.y || ST) + 50, t.z);
    } else { d.style.display = 'none'; this.beacon.visible = false; }
    // a crime in progress (blue beam) while the story points somewhere else
    const cr = this.crime; this.beacon2.visible = !!cr && !(s.crimes) && Math.hypot(cr.x - p.pos.x, cr.z - p.pos.z) > 12;
    if (cr) this.beacon2.position.set(cr.x, ST + 50, cr.z);
    const boss = this.foes.find(f => f.boss && f.deadT < 0), bar = h.querySelector('.spBar');
    bar.style.display = boss ? 'block' : 'none'; if (boss) bar.firstChild.style.width = `${Math.max(0, boss.hp / boss.maxHp * 100)}%`;
    const left = this.foes.filter(f => f.deadT < 0).length;
    const parts = [];
    if (left) parts.push(`${boss ? boss.name + ' · ' : ''}${left} left`);
    if (cr && !s.crimes) parts.push(`🚨 crime ${Math.round(Math.hypot(cr.x - p.pos.x, cr.z - p.pos.z))} blocks`);
    if (st >= 4) parts.push(`🎒 ${this.F.bp.length}/20`);
    h.querySelector('.spC').textContent = parts.join('  ·  ');
  }

  // ================= world helpers =================
  // The floor under (x, z) at or below y (a standing spot with two blocks of air), or null.
  floorBelow(x, y, z) {
    const w = this.ctx.world(); if (!w) return null; const bx = Math.floor(x), bz = Math.floor(z);
    for (let yy = Math.floor(y + 0.6); yy > 1; yy--) if (SOLID[w.getBlock(bx, yy - 1, bz)] && !SOLID[w.getBlock(bx, yy, bz)] && !SOLID[w.getBlock(bx, yy + 1, bz)]) return yy;
    return null;
  }
  async waitLoaded(x, z, max = 5) { const t0 = performance.now(); while (!(this.loaded(x, z) && this.loaded(x + 16, z) && this.loaded(x - 16, z)) && performance.now() - t0 < max * 1000) await new Promise(r => setTimeout(r, 100)); await new Promise(r => setTimeout(r, 700)); }
  loaded(x, z) { const w = this.ctx.world(); return w && w.isLoaded(x, z); }
  // Move the player and keep them there until the ground under them has loaded.
  tp(x, y, z, yaw) {
    const p = this.ctx.player(); p.pos.set(x, y, z); p.vel.set(0, 0, 0); if (yaw != null) p.yaw = yaw; p.flying = false;
    this.pin = { x, y, z, t: 0 };
  }

  // ================= the cast =================
  actor(key, x, y, z, o) { this.dropActor(key); const a = new Actor(this.scene, key, x, y, z, o); this.cast[key] = a; return a; }
  dropActor(key) { const a = this.cast[key]; if (a) { a.dispose(); delete this.cast[key]; } }
  clearCast() { for (const k of Object.keys(this.cast)) this.dropActor(k); for (const w of this.walkers) w.dispose(); this.walkers = []; }
  // Who stands where, for the chapter you're on (outside cutscenes).
  ensureCast() {
    const st = this.stage, want = {};
    if (st <= 5) { want.may = [190.5, ST, 39.5, 'may']; want.ben = [194.5, ST, 39.5, 'ben']; } else want.may = [190.5, ST, 39.5, 'may'];
    if (st <= 1) { want.mj = [221.5, ST, -21.5, 'mj']; want.harry = [227.5, ST, -21.5, 'harry']; }
    want.jonah = [32.5, ST, -36.5, 'jonah']; // behind his desk, past the glass wall
    if (st <= 9) want.otto = [61.5, ST, 70.5, 'otto'];
    for (const k of Object.keys(this.cast)) if (!want[k] && !k.startsWith('x_')) this.dropActor(k);
    for (const [k, [x, y, z, sk]] of Object.entries(want)) if (!this.cast[k] && this.loaded(x, z)) { const a = this.actor(k, x, y, z, { skin: sk, tag: WHO[k].name }); a.face(x, z + 3); }
    // the people at home face the street
  }
  // A few people walking the sidewalks near you.
  updateWalkers(dt) {
    const p = this.ctx.player();
    for (const w of [...this.walkers]) if (Math.hypot(w.pos.x - p.pos.x, w.pos.z - p.pos.z) > 70) { w.dispose(); this.walkers.splice(this.walkers.indexOf(w), 1); }
    if (this.walkers.length < 7 && Math.random() < dt * 2) {
      // a sidewalk lane: a line at u = +-10.5 (running along z) or v = +-10.5 (along x), somewhere 20-50 blocks away
      const a = Math.random() * Math.PI * 2, r = rnd(18, 50), x = p.pos.x + Math.cos(a) * r, z = p.pos.z + Math.sin(a) * r;
      const i = Math.round(x / 32), j = Math.round(z / 32), alongZ = Math.random() < 0.5, side = Math.random() < 0.5 ? -1 : 1;
      const lx = alongZ ? i * 32 + side * 10.5 : x, lz = alongZ ? z : j * 32 + side * 10.5;
      if (!this.loaded(lx, lz) || (lx > 108 && lx < 176) || Math.abs(lz) > 260 || lx < -260 || lx > 300 || (lx > -112 && lx < -48 && lz > -80 && lz < 48)) return;
      const y = this.floorBelow(lx, ST + 1, lz); if (y !== ST) return;
      const wk = new Actor(this.scene, 'walker', lx, y, lz, { skin: pick(['civ1', 'civ2', 'civ3', 'cleaner', 'driver', 'cop']) });
      const dir = Math.random() < 0.5 ? -1 : 1; wk.lane = { alongZ, dir, end: (alongZ ? lz : lx) + dir * 80 };
      wk.walkTo(alongZ ? lx : wk.lane.end, alongZ ? wk.lane.end : lz, rnd(1.3, 2));
      this.walkers.push(wk);
    }
    const g = (x, y, z) => this.floorBelow(x, y + 1, z);
    for (const w of this.walkers) {
      // they stop and look when you land next to them
      const d = Math.hypot(w.pos.x - p.pos.x, w.pos.z - p.pos.z);
      if (d < 2.6 && !w.stopT) { w.stopT = 2.5; w.saved = w.path; w.path = null; w.face(p.pos.x, p.pos.z); if (this.stage >= 7 && Math.random() < 0.5) this.bubble(w, pick(['Hey, it\'s Spider-Man!', 'Love the suit!', 'Thanks for everything, Spidey!', 'Can I get a selfie?', 'Whoa! Where\'d you come from?'])); }
      if (w.stopT) { w.stopT -= dt; if (w.stopT <= 0 && d > 3) { w.stopT = 0; w.path = w.saved; } }
      w.update(dt, g);
      if (!w.path && !w.stopT) w.walkTo(w.lane.alongZ ? w.pos.x : w.lane.end, w.lane.alongZ ? w.lane.end : w.pos.z, 1.6);
    }
  }
  // A speech bubble over an actor or a foe.
  bubble(a, text, who) {
    let b = this.bubbles.find(x => x.a === a);
    if (!b) { b = { a, el: document.createElement('div') }; b.el.className = 'spBub'; document.body.appendChild(b.el); this.bubbles.push(b); }
    b.el.innerHTML = ''; if (who) { const w = document.createElement('b'); w.textContent = who; b.el.appendChild(w); }
    b.el.appendChild(document.createTextNode(text)); b.t = 2.5 + text.length * 0.05;
  }
  updateBubbles(dt, camera) {
    const v = new THREE.Vector3();
    for (const b of [...this.bubbles]) {
      b.t -= dt; const a = b.a, gone = (a.deadT !== undefined && a.deadT >= 0) || (a.pm && !a.root.parent);
      if (b.t <= 0 || gone || !this.here()) { b.el.remove(); this.bubbles.splice(this.bubbles.indexOf(b), 1); continue; }
      v.set(a.pos.x, a.pos.y + (a.h || 1.8) + 0.5, a.pos.z).project(camera);
      const vis = v.z < 1 && camera.position.distanceTo(a.pos) < 26 && !this.ctx.cine();
      b.el.style.display = vis ? '' : 'none';
      if (vis) { b.el.style.left = ((v.x * 0.5 + 0.5) * innerWidth) + 'px'; b.el.style.top = ((-v.y * 0.5 + 0.5) * innerHeight) + 'px'; b.el.style.opacity = Math.min(1, b.t * 2); }
    }
  }

  // ================= foes =================
  spawnFoe(kind, x, y, z) {
    const D = FOES[kind], n = (this.seq = (this.seq || 0) + 1);
    const m = new Mob('alien', x, y, z, { vid: 'sp_' + kind + '#' + n, id: -1600 - n });
    const sc = D.scale || 1;
    m.info = Object.assign({}, MOB_INFO.alien, { npc: false, hostile: true, hp: D.hp, name: D.name, speed: D.speed, w: 0.6, h: 1.8 });
    m.skinScale = sc; m.spFoe = true; m.local = true; m.name = D.name; m.hp = m.maxHp = D.hp; m.boss = !!D.boss;
    if (m.inner) m.inner.visible = false;
    const cv = D.file ? (VENOM_SKIN.sk ? VENOM_SKIN.sk.canvas : castSkin('thief')) : castSkin(pick(D.skin));
    const pm = m.pm = new PlayerModel(cv, false, D.boss ? '☠ ' + D.name : null); pm.root.scale.setScalar(sc); m.root.add(pm.root);
    m.venomSkin = !!(D.file && VENOM_SKIN.sk);
    m.foe = { kind, D, cd: rnd(0.8, 1.8), wind: 0, act: null, stun: 0, home: V3(x, y, z), t: 0, phase: 1, alt: y };
    m.yaw = Math.random() * 6; this.scene.add(m.root); this.foes.push(m);
    if (kind === 'goblin') this.gliderFor(m);
    if (kind === 'vulture') this.wingsFor(m);
    if (kind === 'ock') this.armsFor(m);
    this.ctx.fx.burst(x, y + 1, z, [0.8, 0.8, 0.8], 8, 2, { glow: false, life: 0.4 });
    return m;
  }
  removeFoe(m) {
    this.scene.remove(m.root); if (m.pm) m.pm.dispose(); if (m.arms) { this.scene.remove(m.arms.g); m.arms.g.traverse(o => o.geometry && o.geometry.dispose()); }
    m.dispose(); const i = this.foes.indexOf(m); if (i >= 0) this.foes.splice(i, 1);
  }
  clearFoes() { for (const f of [...this.foes]) this.removeFoe(f); this.fighting = null; for (const s of this.shots) this.scene.remove(s.mesh); this.shots = []; for (const k of this.marks) this.scene.remove(k.mesh); this.marks = []; }
  gliderFor(m) {
    const g = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ color: 0x2f5a2a }), dark = new THREE.MeshLambertMaterial({ color: 0x1e2a1a });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 1.4), mat); g.add(deck);
    for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.06, 0.8), dark); w.position.set(s * 0.8, 0.05, -0.1); w.rotation.z = s * 0.25; w.rotation.y = s * 0.3; g.add(w); }
    const eyeM = new THREE.MeshBasicMaterial({ color: 0xffe030 });
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.06), eyeM); e.position.set(s * 0.18, 0.06, 0.72); g.add(e); }
    const jet = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.2), new THREE.MeshBasicMaterial({ color: 0xffa040 })); jet.position.set(0, -0.05, -0.75); g.add(jet);
    g.position.y = -0.06; m.pm.root.add(g); m.glider = g;
  }
  wingsFor(m) {
    const body = m.pm.parts.body; if (!body) return; m.wings = [];
    const feather = new THREE.MeshLambertMaterial({ color: 0x3a6a3a }), tip = new THREE.MeshLambertMaterial({ color: 0xd8d4c0 });
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group(); pivot.position.set(s * 3, -3, -2.5); body.add(pivot);
      for (let i = 0; i < 6; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(5, 1, 0.5), i === 5 ? tip : feather); f.position.set(s * (3 + i * 4.2), -i * 1.4, 0); f.rotation.z = s * -0.18 * i; pivot.add(f);
        const f2 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 6 - i * 0.6, 0.4), i % 2 ? tip : feather); f2.position.set(s * (3 + i * 4.2), -i * 1.4 - 3.4, 0); pivot.add(f2); }
      m.wings.push({ pivot, s });
    }
  }
  armsFor(m) {
    const g = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ color: 0x8a9098 }), claw = new THREE.MeshLambertMaterial({ color: 0x5a6068 }), lamp = new THREE.MeshBasicMaterial({ color: 0xff6030 });
    const arms = [];
    for (let k = 0; k < 4; k++) {
      const segs = []; for (let i = 0; i < 10; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), mat); g.add(s); segs.push(s); }
      const head = new THREE.Group(); for (let c = 0; c < 3; c++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.34), claw); t.position.set(Math.cos(c * 2.1) * 0.12, Math.sin(c * 2.1) * 0.12, 0.16); head.add(t); }
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), lamp); head.add(l); g.add(head);
      arms.push({ segs, head, tip: V3(0, 0, 0), want: V3(0, 0, 0), side: k % 2 ? 1 : -1, up: k < 2 ? 1 : 0 });
    }
    this.scene.add(g); m.arms = { g, arms };
  }
  // Ock's arms: four chains from his back to where each claw wants to be (smoothly).
  updateArms(m, dt) {
    const A = m.arms; if (!A) return; const t = performance.now() / 1000, F = m.foe;
    const fw = V3(Math.sin(m.yaw), 0, Math.cos(m.yaw)), rt = V3(fw.z, 0, -fw.x);
    A.arms.forEach((a, k) => {
      const base = m.pos.clone().add(V3(0, 1.25 * m.scale, 0)).addScaledVector(fw, -0.3).addScaledVector(rt, a.side * 0.2);
      if (F.slam && F.slam.k === k) a.want.copy(F.slam.p);
      else { // idle: up and out like a spider's legs, swaying; the low ones walk him (plant on the ground)
        const sway = Math.sin(t * 1.6 + k * 1.7) * 0.4;
        a.want.copy(base).addScaledVector(rt, a.side * (1.8 + sway * 0.3)).addScaledVector(fw, (a.up ? 0.6 : -0.2) + sway).add(V3(0, a.up ? 1.3 + sway * 0.4 : -1.2, 0));
      }
      if (a.tip.lengthSq() === 0) a.tip.copy(a.want);
      a.tip.lerp(a.want, Math.min(1, dt * (F.slam && F.slam.k === k ? 14 : 5)));
      const ctrl = base.clone().lerp(a.tip, 0.5).add(V3(0, 1.4, 0)).addScaledVector(rt, a.side * 0.5);
      a.segs.forEach((s, i) => { const u = (i + 1) / (a.segs.length + 1), q = base.clone().multiplyScalar((1 - u) * (1 - u)).addScaledVector(ctrl, 2 * u * (1 - u)).addScaledVector(a.tip, u * u); s.position.copy(q); s.scale.setScalar(1.3 - u * 0.5); });
      a.head.position.copy(a.tip); a.head.lookAt(a.tip.clone().add(a.tip.clone().sub(ctrl)));
    });
  }
  spawnFight(which) {
    this.clearFoes();
    const list = [];
    if (which === 'ring') list.push(['bruno', 96, ST + 1, 33]);
    else if (which === 'docks') { list.push(['thief', 118, ST, 122]); list.push(['thug', 116, ST, 117]); list.push(['bat', 120, ST, 125]); }
    else if (which === 'goblin') list.push(['goblin', -32, OSCORP_TOP + 6, 72]);
    else if (which === 'ock') { list.push(['ock', 64, ST, 70]); }
    else if (which === 'vulture') list.push(['vulture', 104, GY + 30, -60]);
    else if (which === 'venom') list.push(['venom', -32, ST, -78]);
    for (const [k, x, y, z] of list) {
      if (!this.loaded(x, z)) { this.clearFoes(); return 0; }
      const fy = FOES[k].fly ? y : (this.floorBelow(x, y + 2, z) ?? y);
      this.spawnFoe(k, x + 0.5, fy, z + 0.5);
    }
    this.fighting = which; return list.length;
  }
  // a red ring on the ground: something is about to land here
  warn(x, y, z, r, sec) {
    const mesh = new THREE.Mesh(new THREE.RingGeometry(r * 0.82, r, 28), new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
    mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, y + 0.06, z); this.scene.add(mesh); this.marks.push({ mesh, t: sec, dur: sec });
  }
  // A thrown thing: arcs from a to b in sec seconds, then onLand.
  lob(a, b, sec, kind, onLand) {
    const mesh = kind === 'pumpkin' ? new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 6), new THREE.MeshLambertMaterial({ color: 0xff8a20, emissive: 0x803000 }))
      : kind === 'feather' ? new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.7), new THREE.MeshLambertMaterial({ color: 0xd8d4c0 }))
        : kind === 'bat' ? new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.25), new THREE.MeshLambertMaterial({ color: 0x404040, emissive: 0x401010 }))
          : new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), new THREE.MeshLambertMaterial({ color: 0x8a8070 }));
    mesh.position.copy(a); this.scene.add(mesh);
    this.shots.push({ mesh, a: a.clone(), b: b.clone(), t: 0, dur: sec, arc: kind === 'feather' || kind === 'bat' ? 0.3 : 3, onLand, kind });
  }
  explode(p, r, dmg, col) {
    const fx = this.ctx.fx; fx.burst(p.x, p.y + 0.5, p.z, col || [1, 0.6, 0.2], 30, 6, { life: 0.6 }); fx.ring(p.x, p.y + 0.2, p.z, col || [1, 0.5, 0.2], r, 0.4);
    this.ctx.tone(70, 0.4, 'sawtooth', 0.08); this.ctx.shake(0.35);
    const me = this.ctx.player(); if (me.pos.distanceTo(p) < r + 0.5) this.ctx.hurt(dmg, p.clone(), 8);
  }
  updateFoes(dt, camPos) {
    const p = this.ctx.player(), w = this.ctx.world();
    for (const m of [...this.foes]) {
      if (m.deadT >= 0) {
        m.deadT += dt; m.root.position.copy(m.pos);
        if (m.fly && m.pos.y > (this.floorBelow(m.pos.x, m.pos.y, m.pos.z) ?? 0)) m.pos.y -= dt * 8;
        m.pm.animate(dt, { yaw: m.yaw + Math.PI, pitch: 0, speed: 0, moveYaw: m.yaw + Math.PI, pose: m.deadT < 1.2 ? 'downed' : 'ko' });
        if (m.arms) this.updateArms(m, dt);
        if (m.deadT > (m.boss ? 3 : 1.4)) this.removeFoe(m);
        continue;
      }
      const F = m.foe, D = F.D; F.t += dt; F.cd -= dt; F.stun = Math.max(0, F.stun - dt); m.hurtT = Math.max(0, (m.hurtT || 0) - dt);
      if (!m.venomSkin && D.file && VENOM_SKIN.sk) { m.venomSkin = true; m.pm.setSkin(VENOM_SKIN.sk.canvas, VENOM_SKIN.sk.slim); }
      const dx = p.pos.x - m.pos.x, dz = p.pos.z - m.pos.z, d = Math.hypot(dx, dz), dy = p.pos.y - m.pos.y;
      const alive = p.health > 0, near = alive && d < 40 && !this.cine;
      F.phase = m.hp < m.maxHp * 0.5 ? 2 : 1;
      let pose = '', wx = 0, wz = 0, sp = 0;
      if (D.fly) { this.flyer(m, dt, p, d, near); pose = m.glider ? 'surf_ride' : (F.dive ? 'fly_dive' : 'hover_wings'); if (F.stun > 0) pose = 'fall'; }
      else {
        if (near && !F.stun && !F.wind) {
          m.yaw = Math.atan2(dx, dz);
          if (d > D.range * 0.85) { wx = dx / d; wz = dz / d; sp = D.speed * (F.phase === 2 && m.boss ? 1.25 : 1); }
          if (D.gun && d < 4) { wx = -dx / d; wz = -dz / d; sp = D.speed * 0.8; }
          if (F.cd <= 0 && d <= D.range + 0.4 && Math.abs(dy) < 4) this.foeAttack(m, p, d);
          else if (F.cd <= 0 && m.boss && d < 18) this.foeSpecial(m, p, d);
        } else if (!near && m.pos.distanceTo(F.home) > 4) { const hx = F.home.x - m.pos.x, hz = F.home.z - m.pos.z, hd = Math.hypot(hx, hz); wx = hx / hd; wz = hz / hd; sp = D.speed * 0.6; }
        if (F.leap) { // Venom's pounce: a ballistic arc
          const L = F.leap; L.t += dt; const u = Math.min(1, L.t / L.dur);
          m.pos.lerpVectors(L.a, L.b, u); m.pos.y += Math.sin(u * Math.PI) * 4; m.vel.set(0, 0, 0); pose = 'pounce';
          if (u >= 1) { F.leap = null; this.explode(m.pos, 2.6, D.dmg + 2, [0.3, 0.3, 0.4]); }
        } else if (this.loaded(m.pos.x, m.pos.z)) m.physics(dt, w, wx, wz, F.stun ? 0 : sp);
        if (F.stun) pose = F.webbed ? 'stagger' : 'stagger';
      }
      if (F.wind > 0) { F.wind -= dt; pose = F.pose || 'jab'; if (F.wind <= 0) { F.wind = 0; try { F.fire && F.fire(); } catch (e) { console.warn(e); } F.fire = null; } }
      if (F.atkT > 0) { F.atkT -= dt; pose = F.pose || pose; }
      if (F.slam) { F.slam.t -= dt; if (F.slam.t <= 0) F.slam = null; }
      if (m.pos.y < 0) { m.pos.copy(F.home); m.vel.set(0, 0, 0); }
      m.root.position.copy(m.pos);
      const spd = D.fly ? 0 : Math.hypot(m.vel.x, m.vel.z);
      m.pm.animate(dt, { yaw: (near ? Math.atan2(dx, dz) : m.yaw) + Math.PI, pitch: 0, speed: spd, moveYaw: m.yaw + Math.PI, pose, sneak: D.file && !pose && spd > 0.5 });
      if (m.hurtT > 0) m.pm.root.position.x = Math.sin(F.t * 60) * 0.04; else m.pm.root.position.x = 0;
      if (m.wings) { const fl = F.dive ? 0.2 : Math.sin(F.t * 9) * 0.5; for (const wg of m.wings) wg.pivot.rotation.z = wg.s * (fl - 0.1); }
      if (m.arms) this.updateArms(m, dt);
      if (m.boss && !F.said2 && F.phase === 2) { F.said2 = true; this.phase2(m); }
    }
  }
  // Goblin and the Vulture: circle you in the air, then make a pass, a dive or a throw. Stunned (webbed) they drop.
  flyer(m, dt, p, d, near) {
    const F = m.foe, D = F.D, w = this.ctx.world();
    if (F.stun > 0) { // webbed: drop to the ground and struggle
      const fy = this.floorBelow(m.pos.x, m.pos.y, m.pos.z);
      if (fy != null && m.pos.y > fy) m.pos.y = Math.max(fy, m.pos.y - dt * 14);
      return;
    }
    if (!near) { m.pos.lerp(F.home, Math.min(1, dt * 0.5)); return; }
    F.ang = (F.ang ?? Math.random() * 6) + dt * (F.phase === 2 ? 0.9 : 0.6);
    const rad = m.glider ? 9 : 11, hgt = m.glider ? 4.5 : 7;
    let want = V3(p.pos.x + Math.cos(F.ang) * rad, p.pos.y + hgt + Math.sin(F.t * 1.3), p.pos.z + Math.sin(F.ang) * rad);
    if (F.dive) { // a straight pass through where you were
      const Dv = F.dive; Dv.t += dt; if (Dv.t < 0) { Dv.a.copy(m.pos); m.yaw = Math.atan2(Dv.b.x - m.pos.x, Dv.b.z - m.pos.z); return; }
      const u = Math.min(1, Dv.t / Dv.dur);
      m.pos.lerpVectors(Dv.a, Dv.b, u * u * (3 - 2 * u));
      if (!Dv.hit && m.pos.distanceTo(p.pos.clone().add(V3(0, 1, 0))) < 2.2) { Dv.hit = true; this.ctx.hurt(D.dmg + 1, m.pos.clone(), 10); this.ctx.tone(180, 0.2, 'sawtooth', 0.06); }
      if (u >= 1) F.dive = null;
      m.yaw = Math.atan2(Dv.b.x - Dv.a.x, Dv.b.z - Dv.a.z);
    } else {
      const k = Math.min(1, dt * 1.8); m.pos.lerp(want, k); m.yaw = Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z);
      if (F.cd <= 0) this.foeSpecial(m, p, d);
    }
    if (m.glider && Math.random() < dt * 20) this.ctx.fx.emit({ x: m.pos.x - Math.sin(m.yaw) * 0.8, y: m.pos.y, z: m.pos.z - Math.cos(m.yaw) * 0.8, vx: rnd(-0.4, 0.4), vy: -1, vz: rnd(-0.4, 0.4), life: 0.4, color: [1, 0.6, 0.2], grav: 0, drag: 1, glow: true });
    // never inside a wall
    if (w && SOLID[w.getBlock(Math.floor(m.pos.x), Math.floor(m.pos.y + 0.9), Math.floor(m.pos.z))]) m.pos.y += 1;
  }
  foeAttack(m, p, d) {
    const F = m.foe, D = F.D; F.cd = D.cd * rnd(0.85, 1.25) * (F.phase === 2 && m.boss ? 0.75 : 1);
    if (D.gun) {
      F.wind = 0.5; F.pose = 'hover_gun';
      F.fire = () => { if (m.deadT >= 0) return; const a = V3(m.pos.x + Math.sin(m.yaw) * 0.6, m.pos.y + 1.35, m.pos.z + Math.cos(m.yaw) * 0.6), b = p.pos.clone().add(V3(rnd(-0.4, 0.4), 1.1, rnd(-0.4, 0.4)));
        this.ctx.fx.bolt(a, b, [1, 0.9, 0.5], 0.12, 0.05, 0, 0.05); this.ctx.tone(160, 0.08, 'sawtooth', 0.04); if (Math.random() < 0.7) this.ctx.hurt(D.dmg, m.pos.clone(), 2); };
      return;
    }
    const heavy = D.boss && Math.random() < 0.4;
    F.wind = heavy ? 0.65 : 0.35; F.pose = heavy ? (F.kind === 'venom' ? 'smash' : 'slam') : pick(['jab', 'hook', 'upper']);
    if (heavy) this.warn(m.pos.x + Math.sin(m.yaw) * 1.5, m.pos.y, m.pos.z + Math.cos(m.yaw) * 1.5, 2, F.wind);
    F.fire = () => {
      if (m.deadT >= 0) return; F.atkT = 0.3;
      const pp = this.ctx.player();
      if (pp.pos.distanceTo(m.pos) < D.range + (heavy ? 1.6 : 1)) { this.ctx.hurt(D.dmg * (heavy ? 1.6 : 1), m.pos.clone(), heavy ? 10 : 4); this.ctx.tone(heavy ? 90 : 200, 0.1, 'square', 0.05); }
      if (heavy) { this.ctx.fx.ring(m.pos.x, m.pos.y + 0.2, m.pos.z, [1, 0.85, 0.6], 2.4, 0.4); this.ctx.shake(0.25); }
    };
  }
  // the bosses' signature moves
  foeSpecial(m, p, d) {
    const F = m.foe, D = F.D, me = p.pos.clone(), fx = this.ctx.fx;
    F.cd = D.cd * rnd(0.9, 1.3) * (F.phase === 2 ? 0.7 : 1);
    const gy = this.floorBelow(me.x, me.y + 0.5, me.z) ?? me.y;
    if (F.kind === 'goblin') {
      const r = Math.random();
      if (r < 0.45) { // pumpkin bombs
        const n = F.phase === 2 ? 3 : 1;
        for (let i = 0; i < n; i++) { const t = V3(me.x + (i ? rnd(-3, 3) : 0), gy, me.z + (i ? rnd(-3, 3) : 0)); this.warn(t.x, t.y, t.z, 2.6, 1.1); this.lob(m.pos.clone(), t, 1.1, 'pumpkin', q => this.explode(q, 2.6, D.dmg + 1, [1, 0.55, 0.15])); }
        this.ctx.tone(500, 0.15, 'triangle', 0.05); if (Math.random() < 0.5) this.say(m, pick(['Catch!', 'A little gift for you!', 'Pumpkin season!', 'Boom goes the bug!']));
      } else if (r < 0.75) { F.dive = { a: m.pos.clone(), b: me.clone().add(V3(0, 1, 0)).addScaledVector(me.clone().sub(m.pos).setY(0).normalize(), 8), t: 0, dur: 1.1 }; this.say(m, pick(['Hahahaha!', 'Too slow!', 'Here I come!'])); }
      else { for (let i = 0; i < 3; i++) this.lob(m.pos.clone(), me.clone().add(V3(rnd(-1, 1), 1, rnd(-1, 1))), 0.8 + i * 0.12, 'bat', q => { if (this.ctx.player().pos.distanceTo(q) < 1.6) this.ctx.hurt(2, q.clone(), 3); fx.burst(q.x, q.y, q.z, [0.8, 0.8, 0.8], 5, 2, { life: 0.2 }); }); this.ctx.tone(1400, 0.1, 'square', 0.03); }
    } else if (F.kind === 'vulture') {
      if (Math.random() < 0.55) { // the dive: a shriek, a shadow, then down he comes
        const t = V3(me.x, gy, me.z); this.warn(t.x, t.y, t.z, 2.2, 0.9); this.ctx.tone(1800, 0.4, 'sawtooth', 0.04); this.ctx.toast('Spider-sense: the Vulture is diving! Move!');
        F.dive = { a: m.pos.clone(), b: t.clone().add(V3(0, 0.6, 0)).addScaledVector(t.clone().sub(m.pos).setY(0).normalize(), 6), t: -0.9, dur: 1.2 }; // waits 0.9 s over the ring first
      } else { for (let i = 0; i < (F.phase === 2 ? 7 : 5); i++) this.lob(m.pos.clone(), me.clone().add(V3(rnd(-2, 2), 1, rnd(-2, 2))), 0.7, 'feather', q => { if (this.ctx.player().pos.distanceTo(q) < 1.4) this.ctx.hurt(1.5, q.clone(), 2); }); this.say(m, pick(['Feathers fly, kid!', 'The sky is MY turf!'])); }
    } else if (F.kind === 'ock') {
      const r = Math.random();
      if (r < 0.55 || d < 3) { // an arm slams down where you stand
        const k = Math.floor(Math.random() * 4), t = V3(me.x, gy, me.z); this.warn(t.x, t.y, t.z, 2.2, 0.8);
        F.slam = { k, p: t.clone().add(V3(0, 3, 0)), t: 1.4 }; this.ctx.tone(300, 0.2, 'square', 0.03);
        this.later(0.8, () => { if (m.deadT >= 0) return; if (F.slam) F.slam.p.copy(t); this.later(0.12, () => { fx.ring(t.x, t.y + 0.2, t.z, [0.9, 0.8, 0.6], 2.4, 0.4); fx.burst(t.x, t.y + 0.3, t.z, [0.6, 0.6, 0.6], 16, 4, { glow: false, life: 0.5 }); this.ctx.shake(0.3); this.ctx.tone(60, 0.3, 'sawtooth', 0.07); if (this.ctx.player().pos.distanceTo(t) < 2.6) this.ctx.hurt(D.dmg, t.clone(), 9); }); });
        if (Math.random() < 0.4) this.say(m, pick(['The arms do not miss!', 'Stand still, little insect!', 'Such a fragile thing.']));
      } else { // rip up a chunk of street and throw it
        const t = V3(me.x, gy, me.z); this.warn(t.x, t.y, t.z, 2.4, 1.2);
        this.lob(m.pos.clone().add(V3(0, 3, 0)), t, 1.2, 'rock', q => this.explode(q, 2.4, D.dmg, [0.6, 0.55, 0.5]));
        this.say(m, pick(['Science is heavy, Spider-Man!', 'Catch this!']));
      }
    } else if (F.kind === 'venom') {
      if (d > 4 && Math.random() < 0.6) { const t = V3(me.x, gy, me.z); this.warn(t.x, t.y, t.z, 2.6, 0.7); F.leap = { a: m.pos.clone(), b: t, t: 0, dur: 0.8 }; this.say(m, pick(['WE SEE YOU!', 'Nowhere to swing, Parker!', 'Come here, little bug!'])); }
      else { // a tendril lash: a black line, it yanks you in
        const a = m.pos.clone().add(V3(0, 1.4, 0)), b = me.clone().add(V3(0, 1, 0));
        fx.bolt(a, b, [0.1, 0.1, 0.14], 0.25, 0.3, 1, 0.12); this.ctx.tone(120, 0.2, 'sawtooth', 0.05);
        if (d < 14) { this.ctx.hurt(3, m.pos.clone(), 0); const pl = this.ctx.player(), dir = a.sub(b).setY(0).normalize(); pl.vel.x += dir.x * 12; pl.vel.z += dir.z * 12; pl.vel.y = Math.max(pl.vel.y, 4); }
      }
    } else if (F.kind === 'bruno' && d < 5) { F.wind = 0.8; F.pose = 'grapple'; this.say(m, pick(['BODY SLAM!', 'Come to Bruno!'])); F.fire = () => { if (this.ctx.player().pos.distanceTo(m.pos) < 3.4) { this.ctx.hurt(4, m.pos.clone(), 12); this.ctx.shake(0.4); } }; }
  }
  phase2(m) {
    const k = m.foe.kind;
    const L = { goblin: 'Enough games! Now I get SERIOUS! Hahahaha!', ock: 'You will NOT stop my work! Arms... all of you!', vulture: 'You think you\'re the only one who can fly?!', venom: 'WE ARE GOING TO ENJOY THIS!', bruno: 'Okay, NOW Bruno is angry!' }[k];
    if (L) { this.say(m, L); this.ctx.toast(`${m.name}: "${L}"`); }
    if (k === 'venom') { m.pm.root.scale.setScalar(1.55); m.skinScale = 1.55; this.ctx.toast('Tip: the church bell! Climb the bell tower and get next to the bell to ring it. Venom hates the noise.'); }
  }
  say(m, text) { this.bubble(m, text, m.name); }
  // hits from you (powers, punches, webs)
  hit(m, dmg, knock, from) {
    if (!m.spFoe || m.deadT >= 0) return;
    const F = m.foe; let k = 1;
    if (F.kind === 'venom' && F.rung > 0) k = 2.2; // the bell left him reeling
    m.hp -= dmg * k; m.hurtT = 0.25;
    if (from && !m.foe.D.fly && !F.leap) { const dx = m.pos.x - from[0], dz = m.pos.z - from[2], d = Math.hypot(dx, dz) || 1, kk = Math.min(12, (knock || 4)) * (m.boss ? 0.25 : 1); m.vel.x += dx / d * kk; m.vel.z += dz / d * kk; m.vel.y = Math.max(m.vel.y, kk * 0.3); if (!m.boss) F.stun = Math.max(F.stun, 0.3); }
    if (F.D.fly && from) { const dx = m.pos.x - from[0], dz = m.pos.z - from[2], d = Math.hypot(dx, dz) || 1; m.pos.x += dx / d * 0.6; m.pos.z += dz / d * 0.6; }
    this.ctx.fx.burst(m.pos.x, m.pos.y + m.h * 0.6, m.pos.z, [1, 0.95, 0.8], 5, 2, { life: 0.25, glow: false });
    if (m.hp <= 0) this.kill(m);
  }
  status(m, st, t) {
    if (!m.spFoe || m.deadT >= 0) return;
    if (st === 'web' || st === 'stun' || st === 'freeze') { const F = m.foe; F.stun = Math.max(F.stun, (t || 1.5) * (m.boss ? 0.6 : 1)); F.webbed = st === 'web'; F.dive = null; F.leap = null;
      if (F.D.fly && st === 'web' && !F.toldWeb) { F.toldWeb = true; this.ctx.toast(`Webbed! ${m.name} drops out of the sky. Get in there!`); } }
  }
  pull(m, to) { if (!m.spFoe || m.deadT >= 0 || m.boss) return; const d = V3(to.x - m.pos.x, 0, to.z - m.pos.z), l = d.length() || 1; m.vel.x += d.x / l * 10; m.vel.z += d.z / l * 10; m.vel.y = 5; }
  kill(m) {
    if (m.deadT >= 0) return; m.deadT = 0; m.hp = 0; m.fly = !!m.foe.D.fly;
    const fx = this.ctx.fx; fx.burst(m.pos.x, m.pos.y + 1, m.pos.z, [1, 1, 1], 14, 3, { glow: false, life: 0.6 });
    this.ctx.tone(m.boss ? 110 : 220, 0.3, 'triangle', 0.05);
    if (!m.boss && Math.random() < 0.3) this.ctx.drop(IT.IRON_INGOT, 1, m.pos.x, m.pos.y + 1, m.pos.z);
    if (m.boss) { fx.ring(m.pos.x, m.pos.y + 1, m.pos.z, [1, 0.3, 0.3], 6, 0.6); this.ctx.shake(0.5); this.showBanner(`${m.name.toUpperCase()} DEFEATED!`); }
    // left behind, a bit of web on them: you tied them up for the police
    if (!m.boss) fx.burst(m.pos.x, m.pos.y + 0.5, m.pos.z, [1, 1, 1], 10, 1.5, { life: 0.8, glow: false });
  }
  raycast(o, dir, maxD) {
    let best = null, bd = maxD;
    for (const m of this.foes) {
      if (m.deadT >= 0 || m.pos.distanceTo(o) > maxD + 3) continue;
      const hw = 0.45 * (m.skinScale || 1), min = [m.pos.x - hw, m.pos.y, m.pos.z - hw], max = [m.pos.x + hw, m.pos.y + m.h, m.pos.z + hw];
      let t0 = 0, t1 = bd, ok = true; const oo = [o.x, o.y, o.z], dd = [dir.x, dir.y, dir.z];
      for (let i = 0; i < 3; i++) {
        if (Math.abs(dd[i]) < 1e-8) { if (oo[i] < min[i] || oo[i] > max[i]) { ok = false; break; } continue; }
        let a = (min[i] - oo[i]) / dd[i], b = (max[i] - oo[i]) / dd[i]; if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 < bd) { bd = t0; best = m; }
    }
    return best ? { mob: best, dist: bd } : null;
  }
  near(x, y, z, r) { return this.foes.filter(m => m.deadT < 0 && Math.hypot(m.pos.x - x, m.pos.y + m.h / 2 - y, m.pos.z - z) < r + 0.6); }
  // Reach our foes from every power and punch: wrap main.js's power context (its other users call through it).
  hookPowers(pc) {
    const o = { mobRay: pc.mobRay, mobsNear: pc.mobsNear, hitMobRaw: pc.hitMobRaw, statusMob: pc.statusMob, pullMob: pc.pullMob };
    pc.mobRay = (a, d, max) => { const r = o.mobRay(a, d, max); if (!this.foes.length) return r; const s = this.raycast(a, d, max); return s && (!r || s.dist < r.dist) ? s : r; };
    pc.mobsNear = (x, y, z, r) => { const out = o.mobsNear(x, y, z, r); return this.foes.length ? out.concat(this.near(x, y, z, r)) : out; };
    pc.hitMobRaw = (m, dmg, knock, from) => m && m.spFoe ? this.hit(m, dmg, knock, from) : o.hitMobRaw(m, dmg, knock, from);
    pc.statusMob = (m, st, t) => m && m.spFoe ? this.status(m, st, t) : o.statusMob(m, st, t);
    pc.pullMob = (m, to) => m && m.spFoe ? this.pull(m, to) : o.pullMob(m, to);
  }
  updateShots(dt) {
    for (const s of [...this.shots]) {
      s.t += dt; const u = Math.min(1, s.t / s.dur);
      s.mesh.position.lerpVectors(s.a, s.b, u); s.mesh.position.y += Math.sin(u * Math.PI) * s.arc;
      s.mesh.rotation.x += dt * 8; s.mesh.rotation.y += dt * 5;
      if (s.kind === 'pumpkin' && Math.random() < 0.5) this.ctx.fx.emit({ x: s.mesh.position.x, y: s.mesh.position.y, z: s.mesh.position.z, vx: 0, vy: 0.5, vz: 0, life: 0.3, color: [1, 0.7, 0.2], grav: 0, drag: 1, glow: true });
      if (u >= 1) { this.scene.remove(s.mesh); s.mesh.geometry.dispose(); this.shots.splice(this.shots.indexOf(s), 1); try { s.onLand && s.onLand(s.b.clone()); } catch (e) { console.warn(e); } }
    }
    for (const k of [...this.marks]) { k.t -= dt; k.mesh.material.opacity = 0.35 + 0.4 * Math.abs(Math.sin(k.t * 12)); if (k.t <= 0) { this.scene.remove(k.mesh); k.mesh.geometry.dispose(); this.marks.splice(this.marks.indexOf(k), 1); } }
  }

  // ================= crimes in progress =================
  startCrime() {
    const p = this.ctx.player();
    for (let tries = 0; tries < 12; tries++) {
      const a = Math.random() * Math.PI * 2, r = rnd(60, 140), x = p.pos.x + Math.cos(a) * r, z = p.pos.z + Math.sin(a) * r;
      const i = Math.round(x / 32), j = Math.round(z / 32), cx = i * 32 + 10.5, cz = j * 32 + 0.5;
      if (cx < -250 || cx > 100 || Math.abs(cz) > 240 || (cx > -114 && cx < -46 && cz > -82 && cz < 50)) continue;
      const L = lotInfo(this.ctx.world().seed, i, j); if (!L || L.special) continue;
      this.crime = { x: cx, z: cz, i, j, spawned: false, kind: pick(['mugging', 'store', 'car']), t: 0 };
      this.ctx.toast(pick(['🚨 Police scanner: a robbery in progress downtown! (follow the blue beam)', '🚨 Someone\'s screaming for help a few blocks away! (blue beam)', '🚨 Police scanner: armed thugs on the street! (blue beam)']));
      return;
    }
  }
  updateCrime(dt) {
    if (this.stage < 7) return;
    const p = this.ctx.player(), C = this.crime;
    if (!C) { if (!this.fighting && (this.crimeT -= dt) <= 0) { this.crimeT = rnd(30, 50); this.startCrime(); } return; }
    const d = Math.hypot(C.x - p.pos.x, C.z - p.pos.z);
    if (d > 260) { this.endCrime(false); return; }
    if (!C.spawned && d < 60 && this.loaded(C.x, C.z) && !this.fighting) {
      C.spawned = true; C.foes = [];
      const n = 2 + Math.floor(Math.random() * 3);
      for (let k = 0; k < n; k++) { const kind = k === 0 && Math.random() < 0.4 ? 'gun' : k === 1 && Math.random() < 0.5 ? 'bat' : 'thug'; const x = C.x + rnd(-2, 2), z = C.z + rnd(-4, 4), y = this.floorBelow(x, ST + 2, z) ?? ST; C.foes.push(this.spawnFoe(kind, x, y, z)); }
      const v = C.victim = new Actor(this.scene, 'x_victim', C.x - 0.5, this.floorBelow(C.x - 0.5, ST + 2, C.z + 1.5) ?? ST, C.z + 1.5, { skin: pick(['civ1', 'civ2', 'civ3']) }); v.pose = 'flinch';
      this.bubble(v, pick(['Help! Somebody help!', 'Please, just leave me alone!', 'Someone call Spider-Man!']));
      this.say(C.foes[0], pick(['Wallet. Now.', 'Nobody\'s coming, pal.', 'Hurry up and empty the register!']));
    }
    if (C.spawned) {
      if (C.victim) C.victim.update(dt);
      if (C.foes.every(f => f.deadT >= 0)) this.endCrime(true);
    }
  }
  endCrime(won) {
    const C = this.crime; if (!C) return;
    if (C.foes) for (const f of C.foes) if (f.deadT < 0) this.removeFoe(f);
    if (won) {
      this.F.crimes = (this.F.crimes || 0) + 1; this.ctx.give(pick([IT.IRON_INGOT, IT.GOLD_INGOT, IT.BREAD]), 2); this.ctx.questSound(false);
      if (C.victim) { this.bubble(C.victim, pick(['Thank you, Spider-Man!', 'You saved me! Thank you!', 'I knew you\'d come!'])); C.victim.pose = null; const v = C.victim; this.later(5, () => v.dispose()); }
      this.showBanner('CRIME STOPPED', `${this.F.crimes} so far · the police will pick them up`);
      const s = STAGES[this.stage]; if (s && s.crimes && this.F.crimes - (this.F.crimes0 || 0) >= s.crimes) this.later(2, () => this.advance());
    } else if (C.victim) C.victim.dispose();
    this.crime = null; this.crimeT = rnd(25, 40); this.ctx.save();
  }

  // ================= backpacks and photo spots =================
  makePickups() {
    this.packs = []; this.photoMeshes = [];
    const packGeo = new THREE.BoxGeometry(0.55, 0.65, 0.35), packMat = new THREE.MeshLambertMaterial({ color: 0xc02030, emissive: 0x300008 }), strap = new THREE.MeshLambertMaterial({ color: 0x2040a0 });
    const web = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let i = 0; i < 20; i++) {
      const g = new THREE.Group(), b = new THREE.Mesh(packGeo, packMat); g.add(b);
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.12, 0.37), strap); s.position.y = 0.1; g.add(s);
      for (let k = 0; k < 3; k++) { const wl = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.02, 0.02), web); wl.rotation.z = (k - 1) * 0.7; wl.rotation.y = k; g.add(wl); }
      g.visible = false; this.scene.add(g); this.packs.push({ g, pos: null });
    }
    for (let i = 0; i < PHOTOS.length; i++) {
      const g = new THREE.Group(), cam = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.3), new THREE.MeshLambertMaterial({ color: 0x202020, emissive: 0x101010 }));
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 10), new THREE.MeshBasicMaterial({ color: 0x80c0ff })); lens.rotation.x = Math.PI / 2; lens.position.z = 0.2; g.add(cam); g.add(lens);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.05, 6, 24), new THREE.MeshBasicMaterial({ color: 0xffe060 })); g.add(ring);
      g.position.set(PHOTOS[i][0] + 0.5, PHOTOS[i][1] + 1, PHOTOS[i][2] + 0.5); g.visible = false; this.scene.add(g); this.photoMeshes.push(g);
    }
  }
  // The 20 backpacks sit on generic rooftops picked from the world seed.
  placePacks() {
    const seed = this.ctx.world().seed; if (this.packSeed === seed) return; this.packSeed = seed;
    const lots = [];
    for (let i = -7; i <= 3; i++) for (let j = -7; j <= 7; j++) { const L = lotInfo(seed, i, j); if (L && !L.special && !L.park && !L.queens && L.kind) lots.push({ i, j, L, h: ((Math.imul(i * 92821 + j * 68917, seed | 1) >>> 0) % 1000) / 1000 }); }
    lots.sort((a, b) => a.h - b.h);
    lots.slice(0, 20).forEach(({ i, j, L }, n) => {
      const x = i * 32 + (L.tu > 0 ? -3 : 3) + 0.5, z = j * 32 + (L.tv > 0 ? -3 : 3) + 0.5;
      this.packs[n].pos = V3(x, L.top + 1, z); this.packs[n].g.position.set(x, L.top + 1.4, z);
    });
  }
  updatePickups(dt) {
    const p = this.ctx.player(), t = performance.now() / 1000, st = this.stage;
    if (st >= 4) this.placePacks();
    this.packs.forEach((k, n) => {
      const on = st >= 4 && k.pos && !this.F.bp.includes(n) && this.here(); k.g.visible = on && p.pos.distanceTo(k.pos) < 90;
      if (!on) return; k.g.rotation.y = t * 1.2; k.g.position.y = k.pos.y + 0.4 + Math.sin(t * 2 + n) * 0.08;
      if (p.pos.distanceTo(k.pos) < 1.7) {
        this.F.bp.push(n); this.ctx.questSound(false); this.ctx.fx.burst(k.pos.x, k.pos.y + 0.5, k.pos.z, [1, 0.3, 0.3], 14, 3, { life: 0.5 });
        const c = this.F.bp.length; this.ctx.give(c % 5 === 0 ? IT.DIAMOND : pick([IT.IRON_INGOT, IT.GOLD_INGOT]), c % 5 === 0 ? 2 : 2);
        this.showBanner(`BACKPACK ${c}/20`, c === 20 ? 'All of them! Peter really did lose a lot of backpacks.' : pick(['An old notebook, a sandwich (old) and some web cartridges.', 'Peter\'s gym clothes. Ew.', 'A science fair ribbon and a lunch money envelope.', 'Comic books and a broken camera lens.']));
        this.ctx.save();
      }
    });
    const photoStage = STAGES[st] && STAGES[st].photos;
    this.photoMeshes.forEach((g, i) => {
      const on = photoStage && !this.F.ph.includes(i) && this.here(); g.visible = !!on; if (!on) return;
      g.rotation.y = t * 1.5; const q = V3(PHOTOS[i][0] + 0.5, PHOTOS[i][1], PHOTOS[i][2] + 0.5);
      if (p.pos.distanceTo(q) < 2.4) {
        this.F.ph.push(i); this.ctx.flash(0.8); this.ctx.tone(1800, 0.05, 'square', 0.04); this.ctx.tone(900, 0.1, 'square', 0.03);
        this.showBanner('SNAP!', `${PHOTOS[i][3]}  ·  ${this.F.ph.length}/5`); this.ctx.save();
        if (this.F.ph.length >= 5) this.later(1.5, () => this.advance());
      }
    });
  }

  // ================= the story =================
  advance(to) {
    const F = this.F, from = F.stage || 0, st = to ?? from + 1; if (st <= from || st > LAST) return;
    F.stage = st;
    const rw = REWARDS[st]; if (rw) for (const [id, n] of rw) this.ctx.give(id, n);
    if (NAMES[st]) { this.ctx.questSound(true); this.showBanner('CHAPTER COMPLETE', NAMES[st] + (rw ? '  ·  reward: ' + rw.map(([id, n]) => `${n} ${this.ctx.nameOf(id)}`).join(', ') : '')); }
    else this.ctx.questSound(false);
    if (STAGES[st].crimes) { F.crimes0 = F.crimes || 0; this.crimeT = 3; }
    this.ctx.save();
    const scene = { 1: 'school', 4: 'swing', 5: 'flyer', 6: 'loss', 7: 'suit', 8: 'bugle', 9: 'goblinNews', 12: 'symbiote', 13: 'ending' }[st];
    if (scene) this.later(0.9, () => this.play(scene));
  }
  tick(dt) {
    const st = this.stage, s = STAGES[st], p = this.ctx.player(); if (!s) return;
    if (!this.F.arrived && this.ctx.playing() && !this.ctx.cine() && (this.arriveT = (this.arriveT || 0) + dt) > 1.5 && this.loaded(2, 11)) { this.F.arrived = true; this.play('arrive'); return; }
    if (this.ctx.cine()) return;
    if (s.at && !s.fight) {
      const d = Math.hypot(p.pos.x - s.at[0], p.pos.z - s.at[1]);
      if (d < s.at[2] && (!s.y || p.pos.y >= s.y - 0.2)) this.reached(st);
    }
    if (s.fight) {
      const [cx, cz, r] = s.at, d = Math.hypot(p.pos.x - cx, p.pos.z - cz);
      const there = d < r && (!s.y || p.pos.y >= s.y - 0.2);
      if (!this.fighting && there) { if (this.spawnFight(s.fight)) { this.crime && this.endCrime(false); this.play('fight_' + s.fight); } }
      else if (this.fighting && d > 140) { this.clearFoes(); }
      else if (this.fighting && this.foes.length && this.foes.every(f => f.deadT >= 0)) { const k = this.fighting; this.fighting = null; this.later(1.6, () => this.won(k)); }
      // the church bell: get next to it and it rings out; Venom can't stand it
      if (s.fight === 'venom' && this.fighting) {
        const bell = V3(-32, GY + 21, -88), v = this.foes.find(f => f.foe.kind === 'venom' && f.deadT < 0);
        this.bellT = Math.max(0, (this.bellT || 0) - dt);
        if (v) v.foe.rung = Math.max(0, (v.foe.rung || 0) - dt);
        if (v && this.bellT <= 0 && p.pos.distanceTo(bell) < 3.2) {
          this.bellT = 14; v.foe.rung = 6; v.foe.stun = 5; this.ctx.shake(0.6);
          for (let i = 0; i < 4; i++) setTimeout(() => { this.ctx.tone(440, 1.4, 'sine', 0.12); this.ctx.tone(660, 1.2, 'sine', 0.06); this.ctx.fx.ring(bell.x, bell.y, bell.z, [1, 0.9, 0.5], 8, 0.8); }, i * 500);
          this.say(v, 'AAARGH! THE NOISE! MAKE IT STOP!'); this.ctx.toast('BONG! Venom is reeling: hit him now, every blow counts double!');
        }
      }
    }
  }
  reached(st) {
    if (this.busy) return;
    if (st === 0) this.advance(1);
    else if (st === 1) this.play('bus');
    else if (st === 2) this.play('bite');
    else if (st === 3) this.advance(4);
    else if (st === 4) this.advance(5);
  }
  won(which) {
    if (which === 'ring') this.play('robbery');
    else if (which === 'docks') this.play('caught');
    else if (which === 'goblin') this.play('goblinDown');
    else if (which === 'ock') this.play('ockDown');
    else if (which === 'vulture') this.play('vultureDown');
    else if (which === 'venom') this.advance(13);
  }
  // Powers and clothes: no powers before the bite, Peter's own clothes until the suit.
  enforce() {
    const st = this.stage;
    if (st < 3 && this.ctx.kit() !== 'none') { this.ctx.setPowerTemp('none'); this.forced = true; }
    if (st < 7 && !this.skinOn) { this.ctx.tempSkin(castSkin('peter')); this.skinOn = true; }
    if (st >= 7 && this.skinOn) { this.ctx.restoreSkin(); this.skinOn = false; }
  }
  leave() {
    if (this.forced) { this.ctx.restorePower(); this.forced = false; }
    if (this.skinOn) { this.ctx.restoreSkin(); this.skinOn = false; }
    this.clearFoes(); this.clearCast(); if (this.crime) { if (this.crime.victim) this.crime.victim.dispose(); this.crime = null; }
    for (const b of this.bubbles) b.el.remove(); this.bubbles = [];
    this.hud.style.display = 'none'; this.beacon.visible = this.beacon2.visible = false; this.arriveT = 0;
    for (const k of this.packs) k.g.visible = false; for (const g of this.photoMeshes) g.visible = false;
  }
  update(dt, camera) {
    if (!this.here()) { if (this.wasHere) { this.wasHere = false; this.leave(); } return; }
    this.wasHere = true;
    this.cine = this.ctx.cine();
    this.enforce();
    // hold the player in place after a teleport until the ground has loaded
    if (this.pin) { const P = this.pin, p = this.ctx.player(); P.t += dt; if (!this.loaded(P.x, P.z) || P.t < 0.4) { p.pos.set(P.x, P.y, P.z); p.vel.set(0, 0, 0); } if (P.t > 0.4 && this.loaded(P.x, P.z) || P.t > 8) this.pin = null; }
    for (const e of [...this.later_]) if ((e.t -= dt) <= 0) { this.later_.splice(this.later_.indexOf(e), 1); try { e.fn(); } catch (err) { console.warn(err); } }
    if (this.ctx.playing() || this.cine) {
      if (!this.cine) this.ensureCast();
      for (const a of Object.values(this.cast)) a.update(dt, (x, y, z) => this.floorBelow(x, y + 1, z));
      this.updateWalkers(dt); this.updateFoes(dt, camera.position); this.updateShots(dt);
      if (!this.cine) { this.tick(dt); this.updateCrime(dt); }
      this.updatePickups(dt);
      // the people you know say hello when you pass
      if (!this.cine) for (const [k, a] of Object.entries(this.cast)) { const p = this.ctx.player(), d = a.pos.distanceTo(p.pos); if (d < 4 && !a.greetT) { a.greetT = 20; a.face(p.pos.x, p.pos.z); const L = HELLO[k]; if (L) this.bubble(a, L(this.stage), WHO[k] && WHO[k].name); } if (a.greetT) a.greetT = Math.max(0, a.greetT - dt); }
    }
    this.renderHud(); this.updateBubbles(dt, camera);
  }

  // ================= cutscenes =================
  play(id, opt = {}) {
    const cs = this.ctx.cutscene; if (!cs) return;
    if (cs.active) { this.later(1.5, () => this.here() && this.play(id, opt)); return; }
    const S = this.scenes()[id]; if (!S) { const a = this.afterScene[id]; if (a) a(); return; }
    const seen = this.F.seen || (this.F.seen = {});
    if (seen[id] && !opt.force) { const a = this.afterScene[id]; if (a) a(true); return; } // once per save: just do what it would have done
    seen[id] = 1; this.ctx.save(); this.busy = true;
    cs.run(async c => { await S(c); }, {
      begin: () => { this.ctx.hold(true); },
      cleanup: () => { for (const k of Object.keys(this.cast)) if (k.startsWith('x_')) this.dropActor(k); },
      end: () => { this.ctx.hold(false); this.busy = false; const a = this.afterScene[id]; if (a) a(); },
    });
  }
  get afterScene() {
    return {
      arrive: () => { this.tp(192.5, ST, 42.5, Math.PI); },
      bus: () => { this.tp(-31.5, ST, 52.5, Math.PI); this.advance(2); },
      bite: () => { this.tp(195.5, GY + 6, 30.5, 0); this.ctx.giveKit('spider'); this.forced = false; this.advance(3); this.ctx.toast('You have spider powers! Walk into a wall to climb it. Your power buttons are on the hotbar.'); },
      robbery: () => this.advance(6),
      caught: () => this.advance(7),
      suit: () => { this.ctx.heroSkin(SUIT_FILE); },
      goblinDown: () => this.advance(10),
      ockDown: () => this.advance(11),
      vultureDown: () => this.advance(12),
    };
  }
  scenes() {
    const self = this, ctx = this.ctx, p = () => ctx.player();
    const A = k => this.cast[k] || null;
    const W = k => WHO[k] || { name: k, col: '#fff' };
    // a line of dialogue: subtitle + bubble, held long enough to read
    const L = async (c, k, text, sec) => { c.line(W(k).name, text, W(k).col); await c.hold(sec || Math.min(5.5, 1.6 + text.length * 0.045)); };
    // camera helpers: in front of someone (toward a point), looking at their face
    const front = (a, dist = 3.4, up = 1.6, side = 0.35) => () => { const q = a.pos || a; const y = (a.yaw ?? 0) + side; return V3(q.x + Math.sin(y) * dist, q.y + up, q.z + Math.cos(y) * dist); };
    const face = (a, up = 1.5) => () => { const q = a.pos || a; return V3(q.x, q.y + up, q.z); };
    const meFront = (dist = 3, up = 1.6, side = 0.4) => () => { const pl = p(), y = pl.yaw + side; return V3(pl.pos.x - Math.sin(y) * dist, pl.pos.y + up, pl.pos.z - Math.cos(y) * dist); }; // the player looks along (-sin yaw, -cos yaw)
    const me = (up = 1.5) => () => V3(p().pos.x, p().pos.y + up, p().pos.z);
    const x_ = (k, skin, x, y, z, yaw) => { const a = this.actor('x_' + k, x, y, z, { skin }); a.yaw = yaw || 0; return a; };
    const faceEach = (a, b) => { a.face(b.pos.x, b.pos.z); b.face(a.pos.x, a.pos.z); };
    return {
      // ---- 0: an establishing crane over the skyline, then Queens: May and Ben on the porch ----
      async arrive(c) {
        // the crane stays near where the player landed (only the chunks round the player are loaded)
        c.cut(V3(58, 66, 74), V3(-10, 40, 20));
        c.title('SPIDER-MAN', 'a Blockhaven fan story');
        await c.move(V3(34, 44, 44), V3(-32, 52, 64), 5);
        c.title(null);
        c.card('NEW YORK', 'Towers, bridges, eight million people', '#ff5050');
        await c.move(V3(16, 24, 30), V3(-32, 70, 64), 3);
        // then over to Queens: move the player there and wait for the street to load before cutting
        self.tp(192.5, ST, 42.5, Math.PI);
        await self.waitLoaded(192, 32);
        c.cut(V3(172, 34, 76), V3(192, 14, 34));
        c.card('QUEENS', 'Forest Hills · the Parker house', '#7ab0ff');
        await c.move(V3(180, 24, 62), V3(192, 12, 34), 2.6);
        const may = A('may') || self.actor('may', 190.5, ST, 39.5, { skin: 'may', tag: 'Aunt May' }), ben = A('ben') || self.actor('ben', 194.5, ST, 39.5, { skin: 'ben', tag: 'Uncle Ben' });
        may.face(192.5, 42.5); ben.face(192.5, 42.5);
        await c.move(V3(199, 13, 48), V3(192.5, 10.5, 40.5), 3.2);
        c.card(null);
        await L(c, 'may', 'Peter! You forgot your lunch again. And your jacket. And, I suspect, your homework.');
        await c.move(front(ben, 3.2, 1.6, -0.3), face(ben), 1.8);
        await L(c, 'ben', 'Leave the boy alone, May. He was up half the night building a radio out of a toaster.');
        await L(c, 'ben', 'Pete, the school\'s trip to Oscorp is today, right? You\'ll see real science. Not toaster science.');
        await c.move(V3(193.6, 11.2, 46.6), V3(192.5, 10.4, 42.5), 1.6);
        await L(c, 'peter', 'Real science. Genetic research. They have spiders, Uncle Ben. Engineered spiders!');
        await c.move(front(ben, 2.6, 1.6, -0.15), face(ben, 1.55), 2.6);
        await L(c, 'ben', 'Just remember: you\'re a smart kid. Smart is a gift. What you do with it, that part\'s on you.', 5.5);
        c.card('JUST PETER', 'Chapter 1 · walk to Midtown High', '#7ab0ff');
        await c.hold(2.2);
      },
      // ---- 1: the school steps ----
      async school(c) {
        const mj = A('mj'), harry = A('harry');
        c.cut(V3(234, 26, -6), V3(224, 13, -30));
        c.card('MIDTOWN HIGH', 'Science club · lunch · trying not to be noticed', '#ffb060');
        await c.move(V3(229, 13, -14), V3(224, 10, -22), 3);
        c.card(null);
        if (mj) { mj.face(p().pos.x, p().pos.z); await c.move(front(mj, 3, 1.6, 0.3), face(mj), 1.6); }
        await L(c, 'mj', 'Hey, Parker. You look like you slept in a lab coat.');
        if (harry) { harry.face(p().pos.x, p().pos.z); await c.move(front(harry, 3, 1.6, -0.3), face(harry), 1.6); }
        await L(c, 'harry', 'He probably did. Don\'t get excited at Oscorp, Pete. It\'s just my dad\'s office. With more glass.');
        await L(c, 'mj', 'Bus stop\'s right there. Come on, before Flash takes all the back seats again.');
      },
      // ---- 1 -> 2: the bus over the bridge, Oscorp ----
      async bus(c) {
        const bus = self.busMesh(224, -19);
        c.cut(V3(236, 14, -8), V3(224, 10, -19));
        await c.move(V3(232, 12, -10), V3(224, 10, -19), 2.2);
        self.tp(150.5, ST, -38.5); await self.waitLoaded(144, -48);
        c.cut(V3(150, 26, -30), V3(144, 12, -48));
        c.card('THE BRIDGE', 'Fifteen minutes to Manhattan', '#9ac0ff');
        bus.position.set(176, ST, -48); bus.rotation.y = -Math.PI / 2; bus.userData.go = { a: V3(176, ST, -46), b: V3(112, ST, -46), t: 0, dur: 5 };
        await c.move(V3(138, 20, -30), V3(130, 11, -47), 4.5);
        c.card(null); self.scene.remove(bus);
        self.tp(-31.5, ST, 52.5, Math.PI); await self.waitLoaded(-32, 60);
        c.cut(V3(-12, 12, 30), V3(-32, 30, 64));
        c.card('OSCORP TOWER', 'Genetics · robotics · secrets', '#7aff9a');
        await c.move(V3(-22, 10, 34), V3(-32, 72, 64), 4.5);
        c.card(null);
        const g = x_('guide', 'civ3', -29.5, ST, 58.5, Math.PI);
        await c.move(V3(-29.5, 11, 55.5), face(g), 1.6);
        c.line(W('guide').name, 'Welcome to Oscorp! Today: the future of genetics. Please don\'t touch the glass. The spiders bruise easily. So do the lawyers.', W('guide').col); await c.hold(5);
      },
      // ---- 2 -> 3: the bite ----
      async bite(c) {
        c.cut(V3(-30, 12, 57.5), V3(-32, 10.6, 62));
        await c.move(V3(-31.2, 10.9, 59.6), V3(-32, 10.6, 62.4), 3);
        await L(c, 'peter', 'One of them\'s out of its case... Hey. Where are you going, little guy?');
        // macro: a red-and-blue speck drops on a thread onto Peter's hand
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.05, 0.09), new THREE.MeshBasicMaterial({ color: 0xd02030 })), th = new THREE.Mesh(new THREE.BoxGeometry(0.01, 1, 0.01), new THREE.MeshBasicMaterial({ color: 0xffffff }));
        const hand = p().pos.clone().add(V3(0.35, 1.05, 0.1)); sp.position.copy(hand).add(V3(0, 1, 0)); th.position.copy(sp.position).add(V3(0, 0.5, 0)); self.scene.add(sp); self.scene.add(th);
        c.cut(hand.clone().add(V3(0.9, 0.5, 0.9)), hand.clone().add(V3(0, 0.6, 0)));
        for (let i = 0; i <= 20; i++) { sp.position.y = hand.y + 1 - i / 20; th.scale.y = 1 + i / 20; th.position.y = sp.position.y + 0.5 + i / 40; await c.hold(0.08); }
        await c.move(hand.clone().add(V3(0.5, 0.25, 0.5)), hand.clone(), 1.2);
        ctx.tone(1800, 0.06, 'square', 0.05); ctx.flash(1); ctx.shake(0.3);
        await L(c, 'peter', 'OW! It bit me!', 1.6);
        self.scene.remove(sp); self.scene.remove(th);
        c.title('...', ''); ctx.flash(1); await c.hold(1.4); c.title(null);
        // that night: Peter's room, the fever, then the morning
        self.tp(195.5, GY + 6, 30.5, 0);
        c.cut(V3(194.2, GY + 8.2, 29), V3(196, GY + 6.5, 28.5));
        c.card('THAT NIGHT', 'Peter\'s room, Queens', '#7ab0ff');
        await c.move(V3(193.6, GY + 7.6, 30.6), V3(196.5, GY + 6.4, 28.5), 3.4);
        c.card(null);
        await L(c, 'peter', 'Everything is... so loud. I can hear the fridge downstairs. I can hear a moth.');
        await L(c, 'peter', 'And my glasses... I don\'t need them? And why is my hand stuck to the desk?!');
        await c.move(V3(195.5, GY + 9, 26.6), V3(195.5, GY + 7, 31), 3);
        c.card('SOMETHING\'S DIFFERENT', 'Chapter 4 · climb the house', '#ff5050');
        await c.hold(2);
      },
      // ---- 4: first swing (an establishing drift over the river) ----
      async swing(c) {
        c.cut(V3(186, 28, 10), V3(150, 26, -40));
        c.title('FIRST SWING', 'aim at a building, hold your web, let go at the bottom');
        await c.move(V3(170, 34, -10), V3(60, 34, -40), 5);
        c.title(null);
        await L(c, 'peter', 'Okay. Okay okay okay. If the spider can make a web, maybe I can too. That globe sign on the Bugle, across the river. Let\'s go.');
      },
      // ---- 5: a flyer blows past ----
      async flyer(c) {
        const P = p().pos.clone();
        c.cut(P.clone().add(V3(3, 2, 3)), P.clone().add(V3(0, 1, 0)));
        c.card('WRESTLING NIGHT', 'Last one standing against "Big Brick" Bruno wins $3,000', '#ffe066');
        await L(c, 'peter', '"Three minutes in the ring." With what I can do now? That\'s a new camera. And something nice for May and Ben.');
        c.card(null);
        await L(c, 'peter', 'The warehouse by the river. I\'ll need a mask. A red one. Nobody can know it\'s me.');
      },
      // ---- the ring ----
      async fight_ring(c) {
        const b = self.foes.find(f => f.foe.kind === 'bruno');
        c.cut(V3(90, 16, 40), V3(96, 10, 32));
        c.card('THE WAREHOUSE', 'Friday night · standing room only', '#ffe066');
        await c.move(V3(92, 12, 38), V3(96, 10.5, 32), 2.6);
        c.line(W('announcer').name, 'LADIES AND GENTLEMEN! Our challenger tonight, a skinny kid in a homemade mask! Against... "BIG BRICK" BRUNOOO!', W('announcer').col); await c.hold(4.2);
        if (b) { await c.move(V3(b.pos.x + 2, b.pos.y + 1.2, b.pos.z + 2.6), V3(b.pos.x, b.pos.y + 2, b.pos.z), 1.8); }
        c.card('"BIG BRICK" BRUNO', 'Undefeated · not a nice man', '#ff6060');
        await L(c, 'bruno', 'Three minutes? Kid, you won\'t last three seconds. Bruno is gonna fold you like laundry.');
        c.card(null);
      },
      // ---- 5 -> 6: the robbery, and Peter steps aside ----
      async robbery(c) {
        const pro = x_('promoter', 'civ3', 103.5, ST, 26.5, -Math.PI / 2);
        self.tp(101.5, ST, 26.5, -Math.PI / 2);
        c.cut(V3(99, 11.5, 24.5), V3(103.5, 10.5, 26.5));
        await L(c, 'promoter', 'Three grand? I said three minutes for three grand. You did it in two. So you get... a hundred. Get out of my office.', 5);
        await L(c, 'peter', 'That\'s not what the flyer said!');
        // a man runs past with the cash box, out the back door
        const th = x_('thief', 'thief', 100.5, ST, 30.5, Math.PI); th.walkTo(105.5, 26.5, 6);
        c.cut(V3(98, 11.2, 30), V3(102, 10.5, 28));
        await c.hold(0.9); th.walkTo(108, 25, 6);
        await L(c, 'promoter', 'HEY! That\'s my money! Stop him! Kid, STOP HIM!', 2.4);
        await c.move(meFront(2.4, 1.6, 0.5), me(1.55), 1.4);
        await L(c, 'peter', '...Sorry, sir. I missed the part where that\'s my problem.', 3.2);
        c.cut(V3(110, 13, 22), V3(105, 10, 26)); await c.hold(1.2);
      },
      // ---- 6: the loss (gentle: nothing shown, just the porch and May) ----
      async loss(c) {
        self.tp(192.5, ST, 43.5, Math.PI);
        self.dropActor('ben');
        const may = A('may') || self.actor('may', 190.5, ST, 39.5, { skin: 'may', tag: 'Aunt May' }); may.pos.set(191.5, ST, 40.5); may.face(192.5, 43.5);
        const cop = x_('cop', 'cop', 195.5, ST, 43.5, -Math.PI / 2);
        c.cut(V3(204, 18, 60), V3(192, 11, 40));
        c.card('QUEENS', 'Later that night', '#9ab0ff');
        for (let i = 0; i < 3; i++) setTimeout(() => ctx.fx.burst(197, 10, 47, i % 2 ? [1, 0.1, 0.1] : [0.2, 0.3, 1], 10, 1, { life: 0.8 }), i * 900);
        await c.move(V3(197, 13, 51), V3(192, 10.5, 41), 4.5);
        c.card(null);
        await L(c, 'cop', 'Son, I\'m sorry. Your uncle went out looking for you. A man running from a robbery... there was nothing anyone could do.', 6);
        await c.move(front(may, 2.8, 1.6, 0.3), face(may, 1.5), 3);
        await L(c, 'may', 'Peter... Ben\'s gone.', 3.2);
        await c.hold(1.6);
        await c.move(meFront(2.2, 1.65, 0.2), me(1.55), 3.4);
        c.line('', '(Peter remembers the morning on the porch.)', '#cccccc'); await c.hold(2.6);
        await L(c, 'ben', 'Smart is a gift, Pete. Strong is a gift. When you can do more than other people, you owe it to them to do it right.', 6);
        await L(c, 'peter', 'The man in the beanie. The one I let run past me.', 3.4);
        await L(c, 'peter', 'He\'s down by the docks. I\'m going to find him.', 3);
        cop.dispose(); delete self.cast['x_cop'];
      },
      // ---- the docks ----
      async fight_docks(c) {
        const t = self.foes.find(f => f.foe.kind === 'thief');
        c.cut(V3(110, 16, 108), V3(118, 10, 122));
        await c.move(V3(112, 12, 114), V3(118, 10.5, 121), 2.4);
        if (t) await c.move(V3(t.pos.x - 2.5, t.pos.y + 1.6, t.pos.z - 2.5), face(t, 1.5), 1.4);
        c.card('THE DOCKS', 'Fog off the river, nowhere left to run', '#9ab0ff');
        c.line(W('thief').name, 'You again?! The kid from the ring? Get him, boys!', W('thief').col); await c.hold(3.2);
        c.card(null);
      },
      // ---- 6 -> 7: caught, and the lesson ----
      async caught(c) {
        const P = p().pos.clone();
        c.cut(P.clone().add(V3(4, 2.5, 3)), P.clone().add(V3(0, 1, 0)));
        await L(c, 'peter', 'I could have stopped you. One step. That\'s all it would have taken.', 4);
        await c.move(P.clone().add(V3(10, 9, 10)), P.clone().add(V3(0, 1, 0)), 4);
        c.line('', '(Sirens. Peter leaves the man webbed to a lamp post for the police, and climbs away.)', '#cccccc'); await c.hold(4);
        await L(c, 'peter', 'Never again. If I can help, I help. That\'s the deal now.', 4);
      },
      // ---- 7: the suit ----
      async suit(c) {
        self.tp(195.5, GY + 6, 30.5, 0);
        c.cut(V3(193.8, GY + 8, 31.4), V3(196.5, GY + 6.6, 28.5));
        c.card('A FEW NIGHTS LATER', 'Peter\'s desk · a sewing kit · a lot of red fabric', '#ff5050');
        await c.move(V3(194.6, GY + 7.6, 30.4), V3(196.7, GY + 6.6, 28.8), 3);
        c.card(null);
        await L(c, 'peter', 'Web shooters: pressure-sensitive, my own formula. Mask: one-way lenses. Suit: ...it fits. Mostly.');
        // the suit goes on, and we're on the roof at dusk
        await ctx.heroSkin(SUIT_FILE);
        self.tp(192.5, GY + 17, 32.5, Math.PI / 2);
        c.cut(V3(204, 30, 40), V3(192.5, GY + 17, 32.5));
        await c.move(V3(197, GY + 18.5, 36), V3(192.5, GY + 18, 32.5), 3);
        c.title('SPIDER-MAN', 'your friendly neighbourhood');
        await c.hold(2.6); c.title(null);
        await L(c, 'peter', 'Okay, city. Let\'s see who needs a hand.');
        c.card('A NEW HERO', 'Chapter 8 · stop 3 crimes in progress', '#ff5050'); await c.hold(2);
      },
      // ---- 8: the Bugle wants photos ----
      async bugle(c) {
        const j = A('jonah');
        c.cut(V3(48, 60, 0), V3(32, 50, -32));
        c.card('THE DAILY BUGLE', 'New York\'s loudest newspaper', '#ff6050');
        await c.move(V3(40, 30, -10), V3(32, 50, -32), 3.4);
        c.card(null);
        if (j) { c.cut(V3(33.5, ST + 1.8, -31.5), face(j, 1.6)()); await c.hold(0.4); }
        await L(c, 'jonah', 'That web-headed MENACE is on every street corner and I don\'t have ONE decent picture of him!', 4.5);
        await L(c, 'jonah', 'Rooftops! Bridges! Cranes! I want pictures from up HIGH! Somebody get me pictures!', 4);
        await L(c, 'peter', 'Pictures of me, from up high. I can do that. I can do that and pay May\'s bills.', 4);
      },
      async goblinNews(c) {
        self.tp(-11.5, ST, 86.5, Math.PI * 0.75); await self.waitLoaded(-32, 64);
        c.cut(V3(-12, 62, 88), V3(-32, 74, 64));
        c.card('OSCORP TOWER', 'Tonight', '#7aff9a');
        await c.move(V3(-20, 80, 78), V3(-32, 76, 64), 4);
        c.line('???', 'Hahahaha! Oscorp\'s board said no. So the board goes... BOOM. Come up and play, Spider-Man!', '#8aff5a'); await c.hold(4.8);
        c.card(null);
      },
      async fight_goblin(c) {
        const g = self.foes.find(f => f.foe.kind === 'goblin');
        c.cut(V3(-20, OSCORP_TOP + 6, 50), V3(-32, OSCORP_TOP + 2, 64));
        await c.move(V3(-26, OSCORP_TOP + 4, 54), V3(-32, OSCORP_TOP + 3, 66), 2.4);
        if (g) await c.move(() => V3(g.pos.x + 3, g.pos.y + 1, g.pos.z - 4), face(g, 1.5), 2);
        c.card('GREEN GOBLIN', 'A glider, a bag of bombs, and a laugh you can\'t forget', '#8aff5a');
        await L(c, 'goblin', 'Spider-Man! We\'re the same, you and I. Up here, above them all. Join me, and this city kneels!', 5);
        await L(c, 'peter', 'Hard pass. Also, your laugh needs work.', 3);
        c.card(null);
        c.line('', 'Tip: web him (web shot) and he drops out of the sky. Then hit him!', '#ffe066'); await c.hold(3);
      },
      async goblinDown(c) {
        const P = p().pos.clone();
        c.cut(V3(-10, OSCORP_TOP + 10, 86), V3(-32, OSCORP_TOP, 64));
        c.line('', '(The glider spins away over the edge, trailing smoke into the night. No body is found.)', '#cccccc'); await c.hold(4.5);
        c.cut(P.clone().add(V3(3, 2, 3)), P.clone().add(V3(0, 1.4, 0)));
        await L(c, 'peter', 'That voice... I\'ve heard it before. At Harry\'s house. ...No. It can\'t be.', 4.5);
        c.card('DOCTOR OCTOPUS', 'Next: the university lab', '#ffb060'); await c.hold(2);
      },
      async fight_ock(c) {
        const o = self.foes.find(f => f.foe.kind === 'ock');
        c.cut(V3(70, 22, 50), V3(64, 14, 64));
        c.card('EMPIRE STATE UNIVERSITY', 'The fusion chamber', '#ffb060');
        await c.move(V3(66, 14, 56), V3(64, 13, 64), 3);
        c.card(null);
        if (o) await c.move(() => V3(o.pos.x + 2, o.pos.y + 2, o.pos.z - 4), face(o, 1.7), 1.6);
        await L(c, 'otto', 'Behold: a sun in the palm of my hand! And my arms keep it steady. My brilliant, tireless arms...', 4.5);
        ctx.flash(0.8); ctx.shake(0.4); ctx.tone(80, 1, 'sawtooth', 0.08);
        await L(c, 'otto', 'No... the inhibitor chip! They\'re... speaking to me... YES. I hear you. Nobody will stop the work!', 4.5);
        c.card('DOCTOR OCTOPUS', 'Four arms, one brilliant mind, zero patience', '#ffb060');
        await c.hold(2.2); c.card(null);
      },
      async ockDown(c) {
        const P = p().pos.clone();
        c.cut(P.clone().add(V3(4, 3, 4)), V3(64, 12, 64));
        await L(c, 'otto', 'The arms are quiet... What have I done? The reactor... it\'s still burning. Help me shut it down.', 4.5);
        await L(c, 'peter', 'We do it together, Doctor. Then you get some help. The kind with doctors.', 4);
        c.line('', '(The fusion core flickers out. The city\'s lights stay on.)', '#cccccc'); await c.hold(3);
      },
      async fight_vulture(c) {
        const v = self.foes.find(f => f.foe.kind === 'vulture');
        c.cut(V3(130, 40, -30), V3(90, 50, -70));
        c.card('THE BUILDING SITE', 'A crane against the sky', '#a8e090');
        await c.move(V3(120, 44, -40), V3(96, 58, -70), 3);
        c.card(null);
        if (v) await c.move(() => V3(v.pos.x + 4, v.pos.y + 1, v.pos.z + 4), face(v, 1.4), 2);
        c.card('THE VULTURE', 'An old engineer with stolen wings and a grudge', '#a8e090');
        await L(c, 'vulture', 'They took my company, my patents, everything. So now I take it back. From the top.', 4.5);
        await L(c, 'peter', 'Stealing wings and calling it a comeback? Bold.', 3);
        c.card(null);
        c.line('', 'Tip: when he dives, a red ring shows where he lands. Move! Webs bring him down.', '#ffe066'); await c.hold(3);
      },
      async vultureDown(c) {
        const P = p().pos.clone();
        c.cut(P.clone().add(V3(5, 3, -4)), P.clone().add(V3(0, 1, 0)));
        c.line('', '(The wings fold. The Vulture is webbed to the crane\'s hook, waiting for the police.)', '#cccccc'); await c.hold(4);
        await L(c, 'peter', 'Three down. Easy week. ...Why did I say that out loud.', 3.6);
      },
      // ---- 12: the symbiote ----
      async symbiote(c) {
        const P = p().pos.clone();
        c.cut(P.clone().add(V3(3, 2, 3)), P.clone().add(V3(0, 1.2, 0)));
        ctx.flash(0.5);
        c.line('', '(Something black and wet crawls up Peter\'s arm. The suit goes dark. He feels stronger. Angrier.)', '#cccccc'); await c.hold(4.8);
        await L(c, 'peter', 'This isn\'t me. It\'s feeding on it, the anger. I have to get it off.', 4);
        c.cut(V3(-20, 36, -60), V3(-32, 30, -88));
        c.card('THE OLD CHURCH', 'The bells are loud. It hates loud.', '#c0c0d0');
        await c.move(V3(-26, 30, -70), V3(-32, 30, -88), 3.6);
        c.line('', '(Up in the bell tower, the noise tears the thing away. It falls... onto a man below who hates Spider-Man.)', '#cccccc'); await c.hold(5);
        c.card(null);
      },
      async fight_venom(c) {
        const v = self.foes.find(f => f.foe.kind === 'venom');
        c.cut(V3(-18, 30, -60), V3(-32, 20, -84));
        await c.move(V3(-26, 16, -66), V3(-32, 12, -76), 2.6);
        if (v) await c.move(() => V3(v.pos.x + 2.5, v.pos.y + 1.6, v.pos.z + 4), face(v, 1.9), 1.8);
        c.card('VENOM', 'The suit and the man who hates you', '#d0d0e0');
        await L(c, 'venom', 'Remember us, Parker? We remember YOU. Everything you are. Every secret. Every name.', 5);
        await L(c, 'peter', 'Okay, that\'s officially the creepiest thing anyone\'s said to me. And I\'ve met the Goblin.', 4);
        c.card(null);
      },
      async ending(c) {
        const P = p().pos.clone();
        c.cut(V3(-28, 24, -82), V3(-32, 12, -84));
        c.line('', '(The bell rings out once more. The symbiote shrieks and lets go. Venom is just a man again, webbed up for the police.)', '#cccccc'); await c.hold(5);
        c.cut(V3(-4, 58, -40), V3(-32, 30, -88));
        await c.move(V3(14, 46, -14), V3(-20, 40, -60), 6);
        c.title('SPIDER-MAN', 'thanks for swinging with us');
        await c.hold(3); c.title(null);
        await L(c, 'peter', 'The city never stops. So I don\'t either. See you on the rooftops.', 4.5);
        c.card('FRIENDLY NEIGHBOURHOOD', 'Free roam · crimes · backpacks · the whole city', '#ff5050'); await c.hold(2.4);
        void P;
      },
    };
  }
  // the school bus for the field trip scene (a yellow box with windows)
  busMesh(x, z) {
    const g = new THREE.Group(), y = new THREE.MeshLambertMaterial({ color: 0xf0c020 }), d = new THREE.MeshLambertMaterial({ color: 0x203040 }), k = new THREE.MeshLambertMaterial({ color: 0x1a1a1a });
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.4, 8), y); b.position.y = 1.5; g.add(b);
    const w = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.7, 6.4), d); w.position.set(0, 2.1, -0.4); g.add(w);
    for (const [a, c] of [[-1, -2.6], [1, -2.6], [-1, 2.6], [1, 2.6]]) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.4, 10), k); t.rotation.z = Math.PI / 2; t.position.set(a * 1.1, 0.5, c); g.add(t); }
    g.position.set(x, ST, z); this.scene.add(g);
    const tick = () => { const G_ = g.userData.go; if (!g.parent) return; if (G_) { G_.t += 1 / 60; const u = Math.min(1, G_.t / G_.dur); g.position.lerpVectors(G_.a, G_.b, u); } setTimeout(tick, 16); };
    tick(); return g;
  }
}

// The five photo spots for the Bugle: [x, y, z, caption] (y is where you stand).
const PHOTOS = [
  [32, BUGLE_TOP + 1, -27, 'The Bugle\'s globe, from on top of it'],
  [134, GY + 45, -48, 'The bridge, from the top of its tower'],
  [-32, GY + 29, -88, 'The old church spire'],
  [115, GY + 53, -69, 'The crane over the building site'],
  [0, GY + 8, 0, 'Neon Square, from the clock column'],
];
// What the people you know say when you walk up to them.
const HELLO = {
  may: st => st < 6 ? pick(['Don\'t be late for the bus, dear.', 'Wheat cakes when you get home!', 'Ben\'s fixing the car again. Bring him a towel.']) : pick(['There you are. I made wheat cakes.', 'You look tired, Peter. Are you sleeping?', 'Ben would be proud of you. Whatever it is you do at night.']),
  ben: () => pick(['Hey, Pete. How\'s the science going?', 'Your aunt worries. Call her if you\'re late.', 'Want to help me with the car later?']),
  mj: () => pick(['Hey, Tiger.', 'You\'re gonna miss the bus, Parker.']),
  harry: () => pick(['My dad says Oscorp is "the future." Whatever that means.', 'Sit with me on the bus, Pete.']),
  jonah: st => st >= 7 ? pick(['PARKER! Where are my PICTURES?!', 'Spider-Man: menace or THREAT? Both! Print it!', 'Get out of my office. No, wait, come back. Pictures!']) : 'Who let a high schooler in here?!',
  otto: st => pick(['Ah, a student! Science is a responsibility, young man. Never forget it.', 'The fusion work will change everything. If the arms behave.', 'Careful near the core. It\'s... temperamental.']),
};
