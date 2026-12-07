// The Grand Line (fan content in the spirit of One Piece): the Straw Hat crew, their two ships, the people they
// fight, and a mission chain with cutscenes. The ground is pirateworld.js, the models opmodels.js and opships.js.
//   Crew:   local Mob instances (vid 'op_luffy' ...). Click to talk (talk trees below, through space.js ALIENS).
//           Once they join they follow you, ride your ship, and fight with their signature moves.
//   Ships:  the Going Merry and the Thousand Sunny. H next to one boards it, H at the wheel takes the helm,
//           H anywhere else on deck goes ashore. At the helm: W/S sails, A/D turns, the mouse looks around.
//   Foes:   Marines, Iron Tide raiders, Captain Brass and Captain Krake. Mob models we simulate ourselves; powers and
//           punches reach them through main.js's powerCtx (m.opFoe).
//   Story:  flags.op.stage, 0..15. The objective, a direction arrow and a light beam show where to go.
import * as THREE from '../vendor/three.module.min.js';
import { Mob, MOB_HOOKS, MOB_INFO } from './mobs.js';
import { ALIENS } from './space.js';
import { B, SOLID } from './blocks.js';
import { IT } from './items.js';
import { opModel } from './opmodels.js';
import { buildMerry, buildSunny, deckHalf } from './opships.js';
import { ISLANDS, SPOTS, MOORINGS, SEA } from './pirateworld.js';

const DIM = 'grand', BASE_Y = SEA + 1 - 1.2;  // the ships' waterline sits 1.2 blocks up their hulls
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const pick = a => a[Math.floor(Math.random() * a.length)];
const rnd = (a, b) => a + Math.random() * (b - a);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- who's who ----------
const CREW = {
  luffy: { vid: 'op_luffy', id: -1201, name: 'Monkey D. Luffy', title: 'Captain of the Straw Hats', col: '#ff5a4a', glow: '#ff4030', move: 'Gum-Gum Pistol', range: 9, cd: 2.6 },
  zoro: { vid: 'op_zoro', id: -1202, name: 'Roronoa Zoro', title: 'Swordsman', col: '#6fdc6a', glow: '#4cff6a', move: 'Three-Sword Style: Oni Giri', range: 2.6, cd: 2.4 },
  nami: { vid: 'op_nami', id: -1203, name: 'Nami', title: 'Navigator', col: '#ff9a40', glow: '#ffb040', move: 'Thunderbolt Tempo', range: 14, cd: 3.4 },
  usopp: { vid: 'op_usopp', id: -1204, name: 'Usopp', title: 'Sniper', col: '#e8d060', glow: '#ffe060', move: 'Lead Star', range: 16, cd: 1.8 },
  sanji: { vid: 'op_sanji', id: -1205, name: 'Sanji', title: 'Cook', col: '#ffd84a', glow: '#ff9020', move: 'Diable Jambe', range: 2.4, cd: 2.2 },
  chopper: { vid: 'op_chopper', id: -1206, name: 'Tony Tony Chopper', title: 'Doctor', col: '#ff9ac8', glow: '#ff80c0', move: 'Heavy Point', range: 2.2, cd: 2.6, scale: 0.62 },
  franky: { vid: 'op_franky', id: -1207, name: 'Franky', title: 'Shipwright', col: '#4ac8ff', glow: '#40c0ff', scale: 1.08 },
};
const FOES = {
  marine: { vid: 'op_marine', name: 'Marine', hp: 28, dmg: 2, speed: 3.2, range: 11, cd: 2.2, gun: true },
  raider: { vid: 'op_raider', name: 'Iron Tide raider', hp: 32, dmg: 2.5, speed: 3.6, range: 2.0, cd: 1.3 },
  brass: { vid: 'op_brass', name: 'Captain Brass', hp: 150, dmg: 4, speed: 3.0, range: 2.8, cd: 2.0, boss: true, scale: 1.2 },
  krake: { vid: 'op_krake', name: 'Captain Krake', hp: 320, dmg: 5, speed: 3.3, range: 3.4, cd: 1.8, boss: true, scale: 1.45 },
};

// ---------- the missions ----------
// at: a place to reach [x, z, radius]; ship: board this ship; talk: talk to this one; fight: beat everyone.
const STAGES = [
  { t: 'Meet the captain', o: 'Talk to the boy in the straw hat at Windmill Harbor', talk: 'luffy' },
  { t: 'All aboard', o: 'Board the Going Merry at the harbor pier (walk up to her and press H)', ship: 'merry' },
  { t: 'Marine Base 77', o: 'Take the helm and sail west to Marine Base 77', at: [-124, 60, 30] },
  { t: 'Storm the base', o: 'Defeat the Marines and Captain Brass', fight: 'fort' },
  { t: 'The pirate hunter', o: 'Untie the swordsman in the fort yard (talk to him)', talk: 'zoro' },
  { t: 'The sea restaurant', o: 'Sail east to the Baratie, the fish-shaped restaurant', at: [SPOTS.baratie[0], SPOTS.baratie[1], 34] },
  { t: 'Dinner rush', o: 'Drive the Iron Tide raiders off the Baratie', fight: 'baratie' },
  { t: 'A cook with a kick', o: 'Talk to the cook, Sanji', talk: 'sanji' },
  { t: 'Old friends', o: 'Sail back to Windmill Harbor and talk to Nami', talk: 'nami' },
  { t: 'The doctor in the snow', o: 'Sail north to the Winter Isle and climb up to the cabin', at: [SPOTS.cabin[0], SPOTS.cabin[1], 12] },
  { t: 'A reindeer doctor', o: 'Talk to Chopper', talk: 'chopper' },
  { t: 'A new ship', o: 'Sail south-west to Shipwright Isle and find Franky', talk: 'franky' },
  { t: 'The Thousand Sunny', o: 'Board the Thousand Sunny at the shipyard pier', ship: 'sunny' },
  { t: 'Skull Rock', o: 'Sail the Sunny east to Skull Rock, the Iron Tide hideout', at: [SPOTS.skullLanding[0], SPOTS.skullLanding[1], 36] },
  { t: 'Captain Krake', o: 'Defeat Captain Krake and the Iron Tide', fight: 'skull' },
  { t: 'King of the Pirates', o: 'Free sailing! Explore the Grand Line with your crew' },
];
const REWARDS = { 1: [[IT.COOKED_MEAT, 6]], 4: [[IT.GOLD_INGOT, 6]], 5: [[IT.IRON_INGOT, 8]], 8: [[IT.COOKED_FISH, 8], [IT.GOLD_INGOT, 4]], 9: [[IT.DIAMOND, 2]],
  11: [[IT.GOLDEN_APPLE, 2]], 12: [[IT.DIAMOND, 3]], 13: [[IT.GOLD_INGOT, 8]], 15: [[IT.DIAMOND, 8], [IT.GOLDEN_APPLE, 4], [IT.GOLD_INGOT, 16]] };
const NAMES = { 1: 'Join the crew', 2: 'Set sail', 4: 'Storm Marine Base 77', 5: 'Free the pirate hunter', 8: 'Save the Baratie', 9: 'Old friends',
  11: 'The reindeer doctor', 12: 'A new ship', 13: 'All aboard the Sunny', 15: 'Sink the Iron Tide' };

export class Pirate {
  constructor(scene, ctx) {
    this.scene = scene; this.ctx = ctx;
    this.ships = {}; this.at = null; this.crew = {}; this.foes = []; this.fx = []; this.tipText = '';
    this.saveT = 0; this.fightT = 0; this.cine = false; this.hintT = 0;
    this.v = new THREE.Vector3(); this.v2 = new THREE.Vector3();
    MOB_HOOKS.model = id => opModel(id);
    MOB_HOOKS.think = (m, dt) => this.think(m, dt);
    MOB_HOOKS.anim = (m, P, dt) => this.anim(m, P, dt);
    for (const [k, c] of Object.entries(CREW)) ALIENS[c.vid] = { name: c.name, title: c.title, tree: (m, T, tctx) => this.tree(k, m, T, tctx) };
    this.makeHud();
  }
  get F() { const f = this.ctx.flags(); return f.op || (f.op = { stage: 0, ships: {} }); }
  get stage() { return this.F.stage || 0; }
  get aboard() { return !!this.at; }
  here() { return this.ctx.dim() === DIM && !!this.ctx.world(); }

  // ================= HUD =================
  makeHud() {
    const st = document.createElement('style');
    st.textContent = `
#opHud { position: fixed; left: 12px; top: 112px; z-index: 6; width: 270px; pointer-events: none; font: 600 13px/1.3 system-ui, sans-serif; color: #fff;
  background: linear-gradient(180deg, rgba(10,40,70,.78), rgba(8,24,44,.72)); border: 2px solid #e8c454; border-radius: 10px; padding: 8px 10px 9px; text-shadow: 0 1px 0 #000; display: none; }
#opHud .opT { font: 900 11px/1 system-ui, sans-serif; letter-spacing: .14em; color: #e8c454; display: flex; justify-content: space-between; }
#opHud .opN { font: 800 16px/1.2 system-ui, sans-serif; margin: 4px 0 2px; }
#opHud .opO { color: #cfe8ff; font-weight: 600; }
#opHud .opD { margin-top: 6px; display: flex; align-items: center; gap: 8px; color: #ffe9a0; }
#opHud .opA { display: inline-block; width: 22px; height: 22px; line-height: 22px; text-align: center; border-radius: 50%; background: #e8c454; color: #2a1a00; font-size: 14px; transition: transform .1s linear; }
#opHud .opBar { margin-top: 6px; height: 8px; border-radius: 4px; background: rgba(0,0,0,.5); overflow: hidden; display: none; }
#opHud .opBar i { display: block; height: 100%; background: linear-gradient(90deg, #ff5040, #ffb040); width: 100%; }
#opHud .opC { margin-top: 5px; font-size: 11px; color: #9fc4e8; }
body.touch #opHud { transform: scale(.8); transform-origin: top left; }
#opTip { position: fixed; left: 50%; bottom: 26%; transform: translateX(-50%); z-index: 7; pointer-events: none; white-space: pre; text-align: center;
  font: 700 15px/1.4 system-ui, sans-serif; color: #fff; text-shadow: 0 2px 0 #000; background: rgba(8,30,56,.62); border: 1px solid #e8c454; border-radius: 8px; padding: 6px 12px; display: none; }
#opBanner { position: fixed; left: 50%; top: 18%; transform: translate(-50%, -20px); z-index: 30; pointer-events: none; text-align: center; opacity: 0; transition: opacity .5s, transform .5s;
  font: 900 clamp(22px, 4vw, 44px)/1.1 system-ui, sans-serif; color: #ffe066; text-shadow: 0 3px 0 #5a3000, 0 0 30px #ff9a20; letter-spacing: .06em; }
#opBanner.show { opacity: 1; transform: translate(-50%, 0); }
#opBanner small { display: block; font: 700 clamp(13px, 1.7vw, 18px)/1.4 system-ui, sans-serif; color: #fff; letter-spacing: .04em; text-shadow: 0 2px 0 #000; }`;
    document.head.appendChild(st);
    const h = this.hud = document.createElement('div'); h.id = 'opHud';
    h.innerHTML = '<div class="opT"><span>☠ STRAW HAT MISSION</span><span class="opS"></span></div><div class="opN"></div><div class="opO"></div><div class="opD"><span class="opA">▲</span><span class="opM"></span></div><div class="opBar"><i></i></div><div class="opC"></div>';
    document.body.appendChild(h);
    this.tipEl = document.createElement('div'); this.tipEl.id = 'opTip'; document.body.appendChild(this.tipEl);
    this.banner = document.createElement('div'); this.banner.id = 'opBanner'; document.body.appendChild(this.banner);
    const g = new THREE.CylinderGeometry(0.7, 0.7, 90, 10, 1, true);
    this.beacon = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffd040, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }));
    this.beacon.visible = false; this.scene.add(this.beacon);
  }
  showBanner(top, sub) {
    const b = this.banner; b.textContent = top; if (sub) { const s = document.createElement('small'); s.textContent = sub; b.appendChild(s); }
    b.classList.add('show'); clearTimeout(this.bannerT); this.bannerT = setTimeout(() => b.classList.remove('show'), 3800);
  }
  target() {
    const s = STAGES[this.stage]; if (!s) return null;
    if (s.at) return { x: s.at[0], z: s.at[1] };
    if (s.ship) { const S = this.ships[s.ship]; return S ? { x: S.x, z: S.z } : null; }
    if (s.talk) { const m = this.crew[s.talk]; if (m && m.deadT < 0 && this.alive(m)) return { x: m.pos.x, z: m.pos.z }; const h = this.home(s.talk); return h ? { x: h[0], z: h[1] } : null; }
    if (s.fight) { const f = this.foes.find(f => f.deadT < 0) || null; if (f) return { x: f.pos.x, z: f.pos.z }; const c = this.fightAt(s.fight); return { x: c[0], z: c[1] }; }
    return null;
  }
  renderHud() {
    const on = this.here() && this.ctx.playing() && !this.ctx.cine(), h = this.hud;
    h.style.display = on ? 'block' : 'none';
    if (!on) { this.beacon.visible = false; return; }
    const st = this.stage, s = STAGES[st], p = this.ctx.player();
    h.querySelector('.opS').textContent = st < 15 ? `${st + 1}/15` : '★';
    h.querySelector('.opN').textContent = s.t; h.querySelector('.opO').textContent = s.o;
    const t = this.target(), d = h.querySelector('.opD');
    if (t && st < 15) {
      const dx = t.x - p.pos.x, dz = t.z - p.pos.z, dist = Math.hypot(dx, dz);
      const rel = wrapA(Math.atan2(dx, dz) - (p.yaw + Math.PI));
      d.style.display = 'flex'; h.querySelector('.opA').style.transform = `rotate(${(-rel * 180 / Math.PI).toFixed(0)}deg)`;
      h.querySelector('.opM').textContent = dist < 6 ? 'right here' : `${Math.round(dist)} blocks`;
      this.beacon.visible = dist > 14; this.beacon.position.set(t.x, SEA + 44, t.z);
    } else { d.style.display = 'none'; this.beacon.visible = false; }
    const boss = this.foes.find(f => f.boss && f.deadT < 0), bar = h.querySelector('.opBar');
    bar.style.display = boss ? 'block' : 'none'; if (boss) bar.firstChild.style.width = `${Math.max(0, boss.hp / boss.maxHp * 100)}%`;
    const left = this.foes.filter(f => f.deadT < 0).length, joined = Object.keys(CREW).filter(k => this.joined(k)).length;
    h.querySelector('.opC').textContent = (s.fight && left ? `${boss ? boss.name + ' · ' : ''}${left} left  ·  ` : '') + `Crew ${joined}/6` + (this.at ? `  ·  aboard the ${this.at.ship.S.short}` : '');
  }

  // ================= world helpers =================
  groundY(x, z) {
    const w = this.ctx.world(); if (!w) return null;
    const bx = Math.floor(x), bz = Math.floor(z);
    for (let y = 70; y > SEA - 2; y--) { const id = w.getBlock(bx, y, bz); if (id === B.WATER) return null; if (SOLID[id] && !SOLID[w.getBlock(bx, y + 1, bz)] && !SOLID[w.getBlock(bx, y + 2, bz)]) return y + 1; }
    return null;
  }
  groundNear(x, z, r = 6) { return this.floorNear(x, z, r); }
  // The lowest place to stand (a yard, not the top of its walls).
  floorNear(x, z, r = 6) {
    const w = this.ctx.world();
    for (let d = 0; d <= r; d++) for (let i = 0; i < Math.max(1, d * 6); i++) {
      const a = i / Math.max(1, d * 6) * Math.PI * 2, bx = Math.floor(x + Math.cos(a) * d), bz = Math.floor(z + Math.sin(a) * d);
      for (let y = SEA - 4; y < 66; y++) { const id = w.getBlock(bx, y, bz); if (SOLID[id] && !SOLID[w.getBlock(bx, y + 1, bz)] && !SOLID[w.getBlock(bx, y + 2, bz)] && w.getBlock(bx, y + 1, bz) !== B.WATER) return { x: bx + 0.5, y: y + 1, z: bz + 0.5 }; if (id === B.WATER && y >= SEA) break; }
    }
    return null;
  }
  land(x, z) { const w = this.ctx.world(), id = w.getBlock(Math.floor(x), SEA, Math.floor(z)), up = w.getBlock(Math.floor(x), SEA + 1, Math.floor(z)); return (SOLID[id] && id !== B.WATER) || (SOLID[up] && up !== B.WATER); }

  // ================= ships =================
  makeShips() {
    for (const [k, build] of [['merry', buildMerry], ['sunny', buildSunny]]) {
      if (this.ships[k]) continue;
      const S = build(), g = new THREE.Group(); g.rotation.order = 'YXZ'; g.add(S.mesh); this.scene.add(g);
      const sv = this.F.ships && this.F.ships[k], M = MOORINGS[k];
      this.ships[k] = { key: k, S, g, x: sv ? sv.x : M.x, z: sv ? sv.z : M.z, h: sv ? sv.h : M.h, v: 0, thr: 0, bob: 0, roll: 0, t: Math.random() * 9 };
    }
  }
  l2w(sh, lx, ly, lz, out = new THREE.Vector3()) {
    const c = Math.cos(sh.h), s = Math.sin(sh.h);
    return out.set(sh.x + lx * c + lz * s, BASE_Y + sh.bob + sh.S.D + ly, sh.z - lx * s + lz * c);
  }
  w2l(sh, x, z) { const dx = x - sh.x, dz = z - sh.z, c = Math.cos(sh.h), s = Math.sin(sh.h); return { x: dx * c - dz * s, z: dx * s + dz * c }; }
  deckOK(sh, x, z) { const w = deckHalf(sh.S, z); return w >= 0 && Math.abs(x) <= w && Math.abs(z) <= sh.S.half - 0.6 && !sh.S.block(x, z); }
  placeShip(sh, dt) {
    sh.t += dt; sh.bob = Math.sin(sh.t * 1.1) * 0.12 + Math.sin(sh.t * 0.47) * 0.06;
    sh.roll += ((Math.sin(sh.t * 0.8) * 0.025) + (sh.turnV || 0) * -0.06 - sh.roll) * Math.min(1, dt * 2);
    sh.g.position.set(sh.x, BASE_Y + sh.bob, sh.z); sh.g.rotation.set(Math.sin(sh.t * 0.6) * 0.012 - sh.v * 0.002, sh.h, sh.roll);
  }
  saveShips() { const o = this.F.ships || (this.F.ships = {}); for (const [k, sh] of Object.entries(this.ships)) o[k] = { x: +sh.x.toFixed(2), z: +sh.z.toFixed(2), h: +sh.h.toFixed(3) }; }
  // Which ship could you board from here?
  boardable() {
    const p = this.ctx.player(); let best = null, bd = 1e9;
    for (const sh of Object.values(this.ships)) {
      if (this.locked(sh.key)) continue;
      const l = this.w2l(sh, p.pos.x, p.pos.z), w = deckHalf(sh.S, Math.max(-sh.S.half, Math.min(sh.S.half, l.z)));
      const dx = Math.max(0, Math.abs(l.x) - Math.max(1, w)), dz = Math.max(0, Math.abs(l.z) - sh.S.half), d = Math.hypot(dx, dz);
      const deckY = BASE_Y + sh.S.D;
      if (d < 4.2 && p.pos.y > SEA - 3 && p.pos.y < deckY + 4 && d < bd) { bd = d; best = sh; }
    }
    return best;
  }
  locked(k) { return k === 'sunny' && this.stage < 12; }
  board(sh, quiet) {
    const p = this.ctx.player(), l = this.w2l(sh, p.pos.x, p.pos.z), S = sh.S;
    // step onto the deck at the nearest walkable spot
    let lz = Math.max(-S.half + 1, Math.min(S.half - 1.5, l.z)), lx = Math.sign(l.x || 1) * Math.max(0, deckHalf(S, lz) - 0.2);
    for (let i = 0; i < 20 && !this.deckOK(sh, lx, lz); i++) { lx *= 0.8; if (i > 8) lz = S.gang.z; }
    if (!this.deckOK(sh, lx, lz)) { lx = S.gang.x * 0.5; lz = S.gang.z; }
    this.at = { ship: sh, lp: new THREE.Vector3(lx, 0, lz), vel: new THREE.Vector3(), vy: 0, onGround: true, piloting: false, last: p.pos.clone(), step: 0 };
    this.l2w(sh, lx, 0, lz, p.pos); this.at.last.copy(p.pos);
    if (!quiet) {
      this.ctx.tone(392, 0.12, 'triangle', 0.05); setTimeout(() => this.ctx.tone(523, 0.14, 'triangle', 0.05), 110);
      this.ctx.toast(`Aboard ${S.name}! Walk to the wheel and press ${this.K()} to take the helm. ${this.K()} anywhere else goes ashore.`);
    }
    const st = STAGES[this.stage];
    if (st && st.ship === sh.key) this.advance();
  }
  leave() {
    const A = this.at; if (!A) return; const sh = A.ship, p = this.ctx.player(), S = sh.S;
    this.at = null; sh.thr = 0;
    // ashore if there's ground near the side you're on, otherwise over the side into the sea
    const side = Math.sign(A.lp.x || 1), out = this.l2w(sh, side * (deckHalf(S, A.lp.z) + 2.2), 0, A.lp.z, this.v);
    const g = this.groundNear(out.x, out.z, 7) || this.groundNear(sh.x, sh.z, S.half + 6);
    if (g) p.pos.set(g.x, g.y + 0.05, g.z); else p.pos.set(out.x, SEA + 1.2, out.z);
    p.vel.set(0, 0, 0); p.maxFallY = null; p.onGround = false;
    this.ctx.toast(g ? 'You hop ashore.' : '*splash* You dive over the side. Swim back and press H by the hull to climb aboard.');
    this.ctx.tone(300, 0.1, 'triangle', 0.05);
    this.saveShips(); this.ctx.save();
  }
  K() { return this.ctx.keyLabel ? this.ctx.keyLabel() : 'H'; }
  key() {
    if (!this.here() || !this.ctx.playing() || this.ctx.talkOpen() || this.ctx.cine()) return false;
    const A = this.at;
    if (A) {
      if (A.piloting) { A.piloting = false; A.ship.thr = 0; A.lp.z = A.ship.S.helm.z + 1; A.leftT = performance.now(); this.ctx.toast(`You let go of the wheel. ${this.K()} again to go ashore.`); return true; }
      const hm = A.ship.S.helm;
      if (Math.hypot(A.lp.x - hm.x, A.lp.z - hm.z) < 1.8 && !(A.leftT && performance.now() - A.leftT < 2500)) { this.takeHelm(); return true; }
      this.leave(); return true;
    }
    const sh = this.boardable(); if (sh) { this.board(sh); return true; }
    if (this.nearLocked()) { this.ctx.toast('The Thousand Sunny isn\'t finished yet. Franky will tell you when she\'s ready.'); return true; }
    return false;
  }
  nearLocked() { const sh = this.ships.sunny, p = this.ctx.player(); return sh && this.locked('sunny') && Math.hypot(p.pos.x - sh.x, p.pos.z - sh.z) < sh.S.half + 4; }
  takeHelm() {
    const A = this.at; A.piloting = true; A.vel.set(0, 0, 0);
    const F = this.F; this.ctx.tone(330, 0.2, 'triangle', 0.05); setTimeout(() => this.ctx.tone(495, 0.25, 'triangle', 0.05), 120);
    if (!F.helmTold) { F.helmTold = true; this.ctx.questSound(true); this.ctx.toast(`You're at the helm!  W/S sails · A/D steers · mouse looks around · ${this.K()} lets go`); }
    else this.ctx.toast(`At the helm of ${A.ship.S.name}.  W/S · A/D · ${this.K()} to let go`);
    const l = this.crew.luffy; if (l && this.alive(l)) this.ctx.say(l, pick(['Full speed ahead!', 'Adventure! That way!', 'Shishishi! Let\'s go!']));
  }

  // Before the player's own physics: sail the ships, walk the deck, carry the crew.
  drive(dt, input) {
    if (!this.here()) { if (this.at) this.at = null; return; }
    this.makeShips();
    const p = this.ctx.player(), A = this.at;
    for (const sh of Object.values(this.ships)) {
      const mine = A && A.ship === sh;
      if (mine && A.piloting) this.sail(sh, dt, input);
      else { sh.v *= Math.exp(-dt * 0.8); if (Math.abs(sh.v) < 0.05) sh.v = 0; sh.turnV = 0; this.move(sh, dt); }
      this.placeShip(sh, dt);
    }
    if (A) {
      if (p.pos.distanceTo(A.last) > 6) { this.at = null; } // teleported or respawned: not aboard any more
      else {
        const sh = A.ship;
        if (A.piloting) { A.lp.set(sh.S.helm.x, 0, sh.S.helm.z); A.vel.set(0, 0, 0); }
        else this.walk(dt, input, A, sh);
        this.l2w(sh, A.lp.x, A.lp.y, A.lp.z, p.pos); A.last.copy(p.pos);
        const c = Math.cos(sh.h), s = Math.sin(sh.h);
        p.vel.set(s * sh.v, 0, c * sh.v); p.onGround = A.onGround; p.flying = false; p.maxFallY = null; p.inWater = false; p.headInWater = false;
        p.speed = A.piloting ? 0 : Math.hypot(A.vel.x, A.vel.z);
        if (p.speed > 0.1) p.moveYaw = Math.atan2(-A.vel.x, -A.vel.z) + sh.h;
        if (A.piloting) { const fk = Math.min(10, Math.abs(sh.v) * 0.6); this.ctx.fovKick && this.ctx.fovKick(fk); }
      }
    } else {
      // Loaded a save while standing on a deck (or stepped onto one from a cliff): you're aboard.
      for (const sh of Object.values(this.ships)) {
        if (this.locked(sh.key)) continue;
        const l = this.w2l(sh, p.pos.x, p.pos.z), dy = p.pos.y - (BASE_Y + sh.bob + sh.S.D);
        if (dy > -0.6 && dy < 1.2 && this.deckOK(sh, l.x, l.z)) { this.board(sh, true); break; }
      }
    }
    this.carryCrew(dt);
    if ((this.saveT += dt) > 2 && Object.values(this.ships).some(s => Math.abs(s.v) > 0.1)) { this.saveT = 0; this.saveShips(); }
  }
  sail(sh, dt, input) {
    const S = sh.S;
    sh.thr = Math.max(-0.3, Math.min(1, sh.thr + input.fwd * dt * 0.7));
    if (!input.fwd && Math.abs(sh.thr) < 0.04) sh.thr = 0;
    const want = sh.thr * S.speed * (input.sprint ? 1.35 : 1);
    sh.v += (want - sh.v) * Math.min(1, dt * 0.7);
    const tr = -input.strafe * (0.35 + Math.min(1, Math.abs(sh.v) / 6) * 0.45);
    sh.turnV = (sh.turnV || 0) + (tr - (sh.turnV || 0)) * Math.min(1, dt * 3);
    sh.h = wrapA(sh.h + sh.turnV * dt);
    this.move(sh, dt);
    this.creakT = (this.creakT || 0) - dt;
    if (this.creakT <= 0 && Math.abs(sh.v) > 1) { this.creakT = 1.2 + Math.random(); this.ctx.tone(90 + Math.random() * 30, 0.25, 'sine', 0.02); }
    if (Math.abs(sh.v) > 6 && Math.random() < dt * 4) { const b = this.l2w(sh, rnd(-2, 2), -sh.S.D + 1, S.half + 1, this.v2); this.ctx.fx.burst(b.x, SEA + 1.1, b.z, [0.9, 0.97, 1], 4, 2, { grav: 6, life: 0.5, glow: false }); }
  }
  move(sh, dt) {
    if (!sh.v) return;
    const c = Math.cos(sh.h), s = Math.sin(sh.h), dir = Math.sign(sh.v), S = sh.S;
    const nx = sh.x + s * sh.v * dt, nz = sh.z + c * sh.v * dt;
    // feel ahead for land, a pier or a dock: the bow (or stern, backing up) and its two corners
    const lz = dir > 0 ? S.half + 2 : -S.half - 1, wz = deckHalf(S, Math.max(-S.half, Math.min(S.half, lz * 0.75))) + 0.5;
    for (const lx of [0, wz, -wz]) {
      const px = nx + lx * c + lz * s, pz = nz - lx * s + lz * c;
      if (this.land(px, pz)) {
        if (Math.abs(sh.v) > 4) { this.ctx.tone(70, 0.3, 'sawtooth', 0.05); this.ctx.shake && this.ctx.shake(0.25); if (this.at && this.at.ship === sh) this.ctx.toast('Bump! Steer around the shore.'); }
        sh.v = -dir * 0.6; sh.thr = 0; return;
      }
    }
    sh.x = nx; sh.z = nz;
  }
  walk(dt, input, A, sh) {
    const p = this.ctx.player(), yl = p.yaw - sh.h;
    const fx = -Math.sin(yl), fz = -Math.cos(yl), rx = Math.cos(yl), rz = -Math.sin(yl);
    let wx = fx * input.fwd + rx * input.strafe, wz = fz * input.fwd + rz * input.strafe; const l = Math.hypot(wx, wz); if (l > 0) { wx /= l; wz /= l; }
    const sp = input.sneak ? 1.4 : input.sprint ? 5.4 : 4.0, k = Math.min(1, dt * 12);
    A.vel.x += (wx * sp - A.vel.x) * k; A.vel.z += (wz * sp - A.vel.z) * k;
    const ox = A.lp.x, oz = A.lp.z;
    A.lp.x += A.vel.x * dt; if (!this.deckOK(sh, A.lp.x, A.lp.z)) { A.lp.x = ox; A.vel.x = 0; }
    A.lp.z += A.vel.z * dt; if (!this.deckOK(sh, A.lp.x, A.lp.z)) { A.lp.z = oz; A.vel.z = 0; }
    A.vy -= 22 * dt; if (input.jump && A.onGround) { A.vy = 6.4; A.onGround = false; }
    A.lp.y += A.vy * dt; if (A.lp.y <= 0) { A.lp.y = 0; A.vy = 0; A.onGround = true; }
    A.step += Math.hypot(A.vel.x, A.vel.z) * dt;
    if (A.step > 1.6 && A.onGround) { A.step = 0; this.ctx.tone(140 + Math.random() * 30, 0.04, 'square', 0.02); }
  }
  camera(camera, camMode) {
    const A = this.at; if (!A || !A.piloting || this.ctx.cine()) return;
    const sh = A.ship, dir = this.v.set(0, 0, 0); camera.getWorldDirection(dir);
    const c = this.l2w(sh, 0, 2, -1, this.v2), dist = sh.S.half * 1.75;
    camera.position.copy(c).addScaledVector(dir, -dist); camera.position.y += 3.5;
    camera.lookAt(c.x + dir.x * 6, c.y + 1 + dir.y * 6, c.z + dir.z * 6);
  }
  prompt() {
    let txt = '';
    if (this.here() && this.ctx.playing() && !this.ctx.talkOpen() && !this.ctx.cine()) {
      const A = this.at, K = this.K();
      if (A) {
        if (A.piloting) txt = `⚓ ${A.ship.S.short}   ${Math.abs(A.ship.v).toFixed(0)} knots   sails ${Math.round(A.ship.thr * 100)}%\nW/S sails · A/D steer · ${K} — let go of the wheel`;
        else { const hm = A.ship.S.helm; txt = Math.hypot(A.lp.x - hm.x, A.lp.z - hm.z) < 1.8 ? `${K} — take the helm` : `${K} — go ashore`; }
      } else { const sh = this.boardable(); if (sh) txt = `${K} — board ${sh.S.name}`; else if (this.nearLocked()) txt = 'The Thousand Sunny (not ready yet)'; }
    }
    if (txt !== this.tipText) { this.tipText = txt; this.tipEl.textContent = txt; this.tipEl.style.display = txt ? 'block' : 'none'; }
  }
  safeSpot() {
    if (!this.at) return null; const sh = this.at.ship, A = this.at;
    const w = this.l2w(sh, A.lp.x, 0.1, A.lp.z, new THREE.Vector3()); this.saveShips();
    return { x: w.x, y: BASE_Y + sh.S.D + 0.1, z: w.z };
  }

  // ================= the crew =================
  joined(k) {
    const s = this.stage;
    return { luffy: s >= 1, zoro: s >= 5, sanji: s >= 8, nami: s >= 9, usopp: s >= 9, chopper: s >= 11, franky: false }[k];
  }
  home(k) {
    if (this.joined(k)) return null;
    return { luffy: SPOTS.luffy, zoro: SPOTS.zoroPost, sanji: SPOTS.sanji, nami: SPOTS.nami, usopp: SPOTS.usopp, chopper: SPOTS.chopper, franky: SPOTS.shipwright }[k];
  }
  alive(m) { return this.ctx.mobs.mobs.get(m.id) === m; }
  spawnCrew(k, x, y, z) {
    const c = CREW[k], old = this.ctx.mobs.mobs.get(c.id); if (old) this.ctx.mobs.remove(old);
    const m = this.ctx.mobs.add(new Mob('alien', x, y, z, { vid: c.vid, id: c.id }));
    m.local = true; m.opKey = k; m.op = c.vid; m.chatCD = Infinity; /* they have their own lines (banter below), not the game's alien chatter */ if (c.scale) m.skinScale = c.scale; m.cd = rnd(0.5, 1.5); m.yaw = Math.random() * 6;
    this.crew[k] = m; return m;
  }
  ensureCrew() {
    const p = this.ctx.player();
    for (const k of Object.keys(CREW)) {
      const m = this.crew[k], ok = m && this.alive(m);
      const hm = this.home(k);
      if (hm) {
        if (ok && m.joinedMode) { this.ctx.mobs.remove(m); this.crew[k] = null; continue; }
        if (ok) continue;
        if (Math.hypot(p.pos.x - hm[0], p.pos.z - hm[1]) > 80) continue;
        const sx = hm[0] + 0.5, sz = hm[1] + (k === 'zoro' ? 1.5 : 0.5), fl = this.floorNear(sx, sz, 2); if (!fl) continue; const y = fl.y;
        const mm = this.spawnCrew(k, sx, y, sz); mm.homeAt = { x: sx, z: sz };
        if (k === 'zoro' && this.stage < 5) { mm.tied = true; mm.yaw = 0; }
      } else if (this.joined(k)) {
        if (ok) { m.joinedMode = true; m.tied = false; continue; }
        // join the player: aboard their ship, or on the ground near them
        if (this.at) { const mm = this.spawnCrew(k, p.pos.x, p.pos.y, p.pos.z); mm.joinedMode = true; this.seat(mm); continue; }
        if (!p.onGround || p.inWater) continue;
        const g = this.groundNear(p.pos.x + rnd(-3, 3), p.pos.z + rnd(-3, 3), 5); if (!g) continue;
        const mm = this.spawnCrew(k, g.x, g.y, g.z); mm.joinedMode = true;
        this.ctx.fx.burst(g.x, g.y + 0.8, g.z, [1, 1, 1], 6, 2, { glow: false, life: 0.4 });
      }
    }
  }
  seat(m) {
    const A = this.at; if (!A) return; const sh = A.ship, keys = Object.keys(CREW).filter(k => this.joined(k));
    const i = Math.max(0, keys.indexOf(m.opKey)), sp = sh.S.spots[i % sh.S.spots.length];
    m.onShip = { sh, x: sp[0], z: sp[1], yaw: sp[2] }; m.vel.set(0, 0, 0);
  }
  carryCrew() {
    const p = this.ctx.player(), A = this.at;
    for (const m of Object.values(this.crew)) {
      if (!m || !this.alive(m) || !m.joinedMode) continue;
      if (A && (!m.onShip || m.onShip.sh !== A.ship)) { this.seat(m); this.ctx.fx.burst(m.pos.x, m.pos.y + 0.8, m.pos.z, [1, 1, 1], 5, 2, { glow: false, life: 0.3 }); }
      if (m.onShip) {
        const o = m.onShip, sh = o.sh;
        if (!A && p.onGround && !p.inWater && Math.hypot(p.pos.x - sh.x, p.pos.z - sh.z) < 40) { // you went ashore: they follow you off
          const g = this.groundNear(p.pos.x + rnd(-2, 2), p.pos.z + rnd(-2, 2), 5);
          if (g) { m.onShip = null; m.pos.set(g.x, g.y, g.z); m.prevPos.copy(m.pos); m.vel.set(0, 0, 0); continue; }
        }
        const w = this.l2w(sh, o.x, 0, o.z, this.v), dx = w.x - m.pos.x, dy = w.y - m.pos.y, dz = w.z - m.pos.z;
        m.pos.copy(w); m.prevPos.x += dx; m.prevPos.y += dy; m.prevPos.z += dz; m.vel.set(0, 0, 0); m.onGround = true;
        if (!m.act) m.yaw = sh.h + o.yaw;
      }
    }
  }
  // Their brains (mobs.js asks us for anyone with an op_ vid).
  think(m, dt) {
    const p = this.ctx.player(), k = m.opKey, c = CREW[k];
    if (!c) return { kine: true };
    m.cd = (m.cd || 0) - dt; if (m.act) { m.act.t += dt; if (m.act.t > m.act.dur) m.act = null; }
    if (m.tied) { const h = m.homeAt; m.pos.set(h.x, m.pos.y, h.z); m.yaw = 0; return { kine: true }; }
    if (m.onShip) { this.fight(m, dt, true); return { kine: true }; }
    if (this.cine) { m.yaw = Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z); return { wantX: 0, wantZ: 0, speed: 0 }; }
    // fight first
    const f = this.fight(m, dt, false); if (f) return f;
    const dx = p.pos.x - m.pos.x, dz = p.pos.z - m.pos.z, d = Math.hypot(dx, dz);
    if (m.joinedMode) {
      if (d > 26 && p.onGround && !p.inWater) { const g = this.groundNear(p.pos.x + rnd(-2, 2), p.pos.z + rnd(-2, 2), 4); if (g) { m.pos.set(g.x, g.y, g.z); m.prevPos.copy(m.pos); } return { wantX: 0, wantZ: 0, speed: 0 }; }
      const want = 2.6 + (Object.keys(CREW).indexOf(k) % 3) * 0.9;
      if (d > want) { const sp = d > 9 ? 6 : 4.2; return { wantX: dx / d, wantZ: dz / d, speed: sp }; }
      if (d < 4) m.yaw += wrapA(Math.atan2(dx, dz) - m.yaw) * Math.min(1, dt * 3);
      return { wantX: 0, wantZ: 0, speed: 0 };
    }
    // at home: mill about, and look at you when you're close
    const h = m.homeAt || (m.homeAt = { x: m.pos.x, z: m.pos.z });
    if (d < 6) { m.yaw += wrapA(Math.atan2(dx, dz) - m.yaw) * Math.min(1, dt * 4); m.stroll = null; return { wantX: 0, wantZ: 0, speed: 0 }; }
    if (!m.stroll || (m.strollT = (m.strollT || 0) - dt) < 0) { m.strollT = rnd(2, 5); m.stroll = Math.random() < 0.5 ? null : { x: h.x + rnd(-3, 3), z: h.z + rnd(-3, 3) }; }
    if (m.stroll) { const sx = m.stroll.x - m.pos.x, sz = m.stroll.z - m.pos.z, sd = Math.hypot(sx, sz); if (sd > 0.6) return { wantX: sx / sd, wantZ: sz / sd, speed: 1.6 }; }
    return { wantX: 0, wantZ: 0, speed: 0 };
  }
  // Crew in a fight: walk up to the nearest enemy and use their move. Returns a move order, or null if nobody's around.
  fight(m, dt, fixed) {
    const k = m.opKey, c = CREW[k]; if (!m.joinedMode || !c.move) return null;
    if (k === 'chopper') { const p = this.ctx.player(); if (p.health !== undefined && p.health < 12 && p.health > 0 && (this.healCD = (this.healCD || 0) - dt) <= 0 && m.pos.distanceTo(p.pos) < 12) { this.healCD = 14; this.chopperHeal(m); } }
    let best = null, bd = 22;
    for (const f of this.foes) if (f.deadT < 0) { const d = f.pos.distanceTo(m.pos); if (d < bd) { bd = d; best = f; } }
    if (!best) return null;
    const dx = best.pos.x - m.pos.x, dz = best.pos.z - m.pos.z, d = Math.hypot(dx, dz);
    if (!m.act) m.yaw = Math.atan2(dx, dz);
    if (d <= c.range + 0.4) { if (m.cd <= 0) this.special(m, best); return fixed ? null : { wantX: 0, wantZ: 0, speed: 0 }; }
    if (fixed) return null;
    return { wantX: dx / d, wantZ: dz / d, speed: 5.2 };
  }
  // ----- signature moves -----
  special(m, f, show) {
    const k = m.opKey, c = CREW[k], fx = this.ctx.fx, tone = this.ctx.tone; m.cd = c.cd * rnd(0.85, 1.2);
    const fp = f ? f.pos : this.v2.set(m.pos.x + Math.sin(m.yaw) * 4, m.pos.y, m.pos.z + Math.cos(m.yaw) * 4).clone(), cy = fp.y + 1;
    if (f) m.yaw = Math.atan2(fp.x - m.pos.x, fp.z - m.pos.z);
    const big = Math.random() < 0.3;
    if (k === 'luffy') {
      const dist = Math.max(1.5, Math.hypot(fp.x - m.pos.x, fp.z - m.pos.z));
      m.act = { kind: big ? 'bazooka' : 'pistol', t: 0, dur: 0.55, reach: dist }; tone(220, 0.08, 'square', 0.04); setTimeout(() => tone(140, 0.12, 'sawtooth', 0.05), 120);
      this.later(0.18, () => { fx.burst(fp.x, cy, fp.z, [1, 0.85, 0.6], 12, 4, { life: 0.35, glow: false }); fx.ring(fp.x, cy, fp.z, [1, 0.9, 0.7], 1.6, 0.25); if (f) this.hit(f, big ? 22 : 14, big ? 12 : 7, [m.pos.x, m.pos.y, m.pos.z], 'crew'); });
      if (f && Math.random() < 0.4) this.ctx.say(m, big ? 'Gum-Gum... BAZOOKA!' : 'Gum-Gum PISTOL!');
    } else if (k === 'zoro') {
      m.act = { kind: big ? 'tornado' : 'slash', t: 0, dur: big ? 0.8 : 0.45 };
      if (f && !m.onShip) { const back = Math.hypot(fp.x - m.pos.x, fp.z - m.pos.z) || 1; const nx = fp.x + (fp.x - m.pos.x) / back * 1.4, nz = fp.z + (fp.z - m.pos.z) / back * 1.4, g = this.groundY(nx, nz); if (g !== null && Math.abs(g - m.pos.y) < 2) { m.pos.set(nx, g, nz); m.prevPos.copy(m.pos); } }
      tone(1400, 0.06, 'sawtooth', 0.03); setTimeout(() => tone(900, 0.1, 'sawtooth', 0.03), 80);
      this.later(0.12, () => {
        const r = big ? 4 : 2.4; fx.ring(fp.x, cy, fp.z, [0.75, 1, 0.8], r, 0.3); fx.burst(fp.x, cy, fp.z, [0.85, 1, 0.9], big ? 22 : 12, 5, { life: 0.3 });
        for (const o of this.foes) if (o.deadT < 0 && o.pos.distanceTo(fp) < r) this.hit(o, big ? 20 : 16, 6, [m.pos.x, m.pos.y, m.pos.z], 'crew');
      });
      if (f && Math.random() < 0.4) this.ctx.say(m, big ? 'Three-Sword Style... TORNADO!' : 'Oni... GIRI!');
    } else if (k === 'sanji') {
      m.act = { kind: 'kick', t: 0, dur: 0.5, fire: big }; tone(500, 0.06, 'square', 0.04);
      this.later(0.15, () => {
        fx.burst(fp.x, cy, fp.z, big ? [1, 0.5, 0.1] : [1, 0.9, 0.6], 16, 4, { life: 0.4 }); fx.ring(fp.x, cy - 0.5, fp.z, big ? [1, 0.45, 0.1] : [1, 1, 0.8], 2.6, 0.3);
        for (const o of this.foes) if (o.deadT < 0 && o.pos.distanceTo(fp) < 2.6) this.hit(o, big ? 19 : 13, 9, [m.pos.x, m.pos.y, m.pos.z], 'crew');
      });
      if (f && Math.random() < 0.4) this.ctx.say(m, big ? 'Diable Jambe: Party Table Kick Course!' : 'Collier!');
    } else if (k === 'nami') {
      m.act = { kind: 'staff', t: 0, dur: 0.7 }; tone(900, 0.2, 'sine', 0.03);
      this.later(0.45, () => {
        fx.bolt(new THREE.Vector3(fp.x + rnd(-1, 1), fp.y + 14, fp.z + rnd(-1, 1)), new THREE.Vector3(fp.x, fp.y + 0.2, fp.z), [0.75, 0.85, 1], 0.35, 0.8, 3, 0.12);
        fx.ring(fp.x, fp.y + 0.3, fp.z, [0.7, 0.85, 1], 2.2, 0.3); tone(80, 0.35, 'sawtooth', 0.06); this.ctx.flash && this.ctx.flash(0.15);
        for (const o of this.foes) if (o.deadT < 0 && o.pos.distanceTo(fp) < 2.4) this.hit(o, 15, 4, [fp.x, fp.y + 3, fp.z], 'crew');
      });
      if (f && Math.random() < 0.4) this.ctx.say(m, 'Thunderbolt... TEMPO!');
    } else if (k === 'usopp') {
      m.act = { kind: 'sling', t: 0, dur: 0.5 }; tone(700, 0.05, 'triangle', 0.04);
      const from = new THREE.Vector3(m.pos.x, m.pos.y + 1.3, m.pos.z), shot = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), new THREE.MeshBasicMaterial({ color: big ? 0xff6020 : 0x444444 }));
      shot.position.copy(from); this.scene.add(shot);
      this.fx.push({ mesh: shot, from, to: new THREE.Vector3(fp.x, cy, fp.z), t: 0, dur: Math.max(0.15, from.distanceTo(fp) / 30), done: () => {
        fx.burst(fp.x, cy, fp.z, big ? [1, 0.5, 0.15] : [0.8, 0.8, 0.8], big ? 18 : 8, 3, { life: 0.35 }); if (big) fx.ring(fp.x, cy, fp.z, [1, 0.5, 0.1], 2, 0.3);
        if (f) this.hit(f, big ? 14 : 9, 4, [m.pos.x, m.pos.y, m.pos.z], 'crew');
        if (big) for (const o of this.foes) if (o !== f && o.deadT < 0 && o.pos.distanceTo(fp) < 2) this.hit(o, 8, 3, [fp.x, fp.y, fp.z], 'crew');
      } });
      if (f && Math.random() < 0.35) this.ctx.say(m, big ? 'Fire Bird Star!' : pick(['Lead Star!', 'Usopp Hammer... I mean, Lead Star!', 'I have 8,000 followers!']));
    } else if (k === 'chopper') {
      m.act = { kind: 'punch', t: 0, dur: 0.45 }; tone(260, 0.08, 'square', 0.04);
      this.later(0.15, () => { fx.burst(fp.x, cy, fp.z, [1, 0.7, 0.85], 10, 3, { life: 0.3, glow: false }); if (f) this.hit(f, 11, 6, [m.pos.x, m.pos.y, m.pos.z], 'crew'); });
      if (f && Math.random() < 0.35) this.ctx.say(m, 'Heavy Point!');
    }
  }
  chopperHeal(m) {
    const p = this.ctx.player(); m.act = { kind: 'staff', t: 0, dur: 0.6 };
    this.ctx.heal(6); this.ctx.fx.burst(p.pos.x, p.pos.y + 1, p.pos.z, [1, 0.45, 0.65], 16, 2, { grav: -1, life: 0.8 }); this.ctx.tone(880, 0.15, 'sine', 0.04); setTimeout(() => this.ctx.tone(1320, 0.2, 'sine', 0.04), 120);
    this.ctx.say(m, pick(['Hold still! Rumble... I mean, bandages!', 'You\'re hurt! Doctor coming through!', 'Here, eat this. It\'s medicine. It\'s bitter. Sorry.']));
  }
  later(sec, fn) { this.fx.push({ wait: sec, fn }); }
  // Poses on top of the normal walking (mobs.js asks us for everyone with an op_ vid).
  anim(m, P, dt) {
    if (P.armR.scale.y !== 1) P.armR.scale.y = P.armL.scale.y = 1;
    if (m.tied) { P.armL.rotation.x = P.armR.rotation.x = 0.5; P.armL.rotation.z = -0.25; P.armR.rotation.z = 0.25; P.head.rotation.x = 0.35 + Math.sin(m.age * 0.7) * 0.05; P.legL.rotation.x = P.legR.rotation.x = 0; return; }
    if (m.foe && m.foe.atkT > 0) { const k = 1 - m.foe.atkT / 0.5; P.armR.rotation.x = -2.6 + k * 2.2; P.armR.rotation.z = 0.2; if (m.foe.gun) { P.armR.rotation.x = P.armL.rotation.x = -1.5; P.armL.rotation.z = -0.5; } }
    if (m.foe && m.foe.slam > 0) { P.armL.rotation.x = P.armR.rotation.x = -2.9 + (1 - m.foe.slam) * 2.4; }
    const a = m.act; if (!a) { if (m.opKey === 'chopper' && m.speedVis < 0.3) P.head.rotation.z = Math.sin(m.age * 2) * 0.06; return; }
    const f = Math.min(1, a.t / a.dur), out = f < 0.6 ? Math.sin(f / 0.6 * Math.PI / 2) : 1 - (f - 0.6) / 0.4;
    if (a.kind === 'pistol' || a.kind === 'bazooka') {
      const reach = Math.max(1, (a.reach - 0.4) / (0.75 * (m.scale || 1)));
      P.armR.rotation.x = -Math.PI / 2; P.armR.scale.y = 1 + (reach - 1) * out;
      if (a.kind === 'bazooka') { P.armL.rotation.x = -Math.PI / 2; P.armL.scale.y = P.armR.scale.y; }
      P.body.rotation.y = 0.25 * out;
    } else if (a.kind === 'slash') { P.armR.rotation.x = -2.4 + f * 3; P.armL.rotation.x = -2.4 + f * 3; P.armR.rotation.z = 0.6 - f; P.body.rotation.y = -0.6 + f * 1.2; }
    else if (a.kind === 'tornado') { m.root.rotation.y += f * Math.PI * 4; P.armL.rotation.z = -1.4; P.armR.rotation.z = 1.4; }
    else if (a.kind === 'kick') { P.legR.rotation.x = -2.2 * out; P.armL.rotation.x = 0.6 * out; P.armR.rotation.x = 0.6 * out; P.body.rotation.x = 0.25 * out; }
    else if (a.kind === 'staff') { P.armR.rotation.x = -2.9 * out; P.head.rotation.x = -0.3 * out; }
    else if (a.kind === 'sling') { P.armL.rotation.x = -Math.PI / 2; P.armR.rotation.x = -Math.PI / 2 + (f < 0.5 ? 0.3 : -0.2); P.armR.rotation.z = -0.3 * (1 - f); }
    else if (a.kind === 'punch') { P.armR.rotation.x = -Math.PI / 2 * out; P.armL.rotation.x = -0.6 * out; }
    else if (a.kind === 'cheer') { P.armL.rotation.x = P.armR.rotation.x = -2.8 + Math.sin(m.age * 10) * 0.25; P.armL.rotation.z = -0.3; P.armR.rotation.z = 0.3; }
  }

  // ================= enemies =================
  fightAt(which) { return which === 'fort' ? [-160, 60] : which === 'baratie' ? SPOTS.baratie : SPOTS.krake; }
  spawnFight(which) {
    this.clearFoes();
    const [cx, cz] = this.fightAt(which), list = [];
    if (which === 'fort') { for (let i = 0; i < 5; i++) list.push(['marine', cx + rnd(-8, 8), cz + rnd(-9, 9)]); list.push(['brass', cx + 4, cz]); }
    else if (which === 'baratie') { for (let i = 0; i < 6; i++) list.push(['raider', cx + rnd(-9, 9), cz + rnd(-3, 3)]); }
    else { list.push(['krake', cx, cz]); for (let i = 0; i < 4; i++) list.push(['raider', cx + rnd(-8, 8), cz + rnd(-8, 8)]); }
    let n = 0; for (const [kind, x, z] of list) { const g = this.floorNear(x, z, 6); if (g) { this.spawnFoe(kind, g.x, g.y, g.z, n++); } }
    if (n < list.length) { this.clearFoes(); return 0; } // not all of it is loaded yet: try again when you're closer
    this.fighting = which; return n;
  }
  spawnFoe(kind, x, y, z, n) {
    const D = FOES[kind], m = new Mob('alien', x, y, z, { vid: D.vid + '#' + n, id: -1300 - n - (this.foeSeq = (this.foeSeq || 0) + 7) });
    m.info = Object.assign({}, MOB_INFO.alien, { npc: false, hostile: true, hp: D.hp, name: D.name, speed: D.speed });
    m.opFoe = true; m.local = true; m.name = D.name; m.hp = m.maxHp = D.hp; m.boss = !!D.boss; if (D.scale) m.skinScale = D.scale;
    m.foe = { kind, D, cd: rnd(0.8, 2), atkT: 0, gun: !!D.gun, slam: 0, home: new THREE.Vector3(x, y, z), wetT: 0 };
    m.yaw = Math.random() * 6; this.scene.add(m.root); this.foes.push(m);
    this.ctx.fx.burst(x, y + 1, z, [0.8, 0.8, 0.8], 8, 2, { glow: false, life: 0.4 });
    return m;
  }
  clearFoes() { for (const f of this.foes) { this.scene.remove(f.root); f.dispose(); } this.foes = []; this.fighting = null; }
  updateFoes(dt, camPos) {
    const p = this.ctx.player(), mobs = this.ctx.mobs, w = this.ctx.world();
    for (const m of [...this.foes]) {
      if (m.deadT >= 0) { m.deadT += dt; m.root.rotation.z = Math.min(1.5, m.deadT * 4); m.root.position.y -= dt * 0.4; if (m.deadT > 1) { this.scene.remove(m.root); m.dispose(); this.foes.splice(this.foes.indexOf(m), 1); } continue; }
      const F = m.foe, D = F.D; F.cd -= dt; F.atkT = Math.max(0, F.atkT - dt); F.slam = Math.max(0, F.slam - dt * 1.6); m.hurtT = Math.max(0, m.hurtT - dt); F.stun = Math.max(0, (F.stun || 0) - dt);
      // pick a target: you (if you're close) or the nearest crew member on land
      let tg = p.pos, td = p.health > 0 ? m.pos.distanceTo(p.pos) : 1e9, isP = true;
      for (const c of Object.values(this.crew)) if (c && c.joinedMode && !c.onShip && this.alive(c)) { const d = m.pos.distanceTo(c.pos); if (d < td - 4) { td = d; tg = c.pos; isP = false; } }
      const dx = tg.x - m.pos.x, dz = tg.z - m.pos.z, d = Math.hypot(dx, dz);
      let wx = 0, wz = 0, sp = 0;
      if (td < 26 && !F.stun && !this.cine) {
        m.yaw = Math.atan2(dx, dz);
        if (d > D.range) { wx = dx / d; wz = dz / d; sp = D.speed; }
        if (F.gun && d < 4) { wx = -dx / d; wz = -dz / d; sp = D.speed * 0.8; } // marines keep their distance
        if (d <= D.range + 0.5 && F.cd <= 0 && Math.abs(tg.y - m.pos.y) < 4) this.foeAttack(m, tg, isP, d);
      } else if (m.pos.distanceTo(F.home) > 6) { const hx = F.home.x - m.pos.x, hz = F.home.z - m.pos.z, hd = Math.hypot(hx, hz); wx = hx / hd; wz = hz / hd; sp = D.speed * 0.6; }
      if (w.isLoaded(m.pos.x, m.pos.z)) m.physics(dt, w, wx, wz, sp);
      if (sp > 0.1 && !F.stun) m.yaw = Math.atan2(wx, wz);
      if (td < 26 && !this.cine) m.yaw = Math.atan2(dx, dz);
      // swept into the sea (or off the map): they're out of the fight
      if (m.inWater || w.getBlock(Math.floor(m.pos.x), Math.floor(m.pos.y + 0.5), Math.floor(m.pos.z)) === B.WATER) F.wetT += dt; else F.wetT = 0;
      if (F.wetT > 5 || m.pos.y < SEA - 8) { if (m.boss) { m.pos.copy(F.home); m.prevPos.copy(m.pos); m.vel.set(0, 0, 0); F.wetT = 0; this.ctx.toast(`${m.name} climbs back out of the sea, dripping and furious.`); } else this.kill(m, true); }
      mobs.animate(m, dt, camPos);
      if (m.boss && !F.summoned && m.hp < m.maxHp * 0.5 && F.kind === 'krake') { F.summoned = true; this.ctx.toast('Krake: "IRON TIDE! To me!"'); for (let i = 0; i < 3; i++) { const g = this.groundNear(m.pos.x + rnd(-6, 6), m.pos.z + rnd(-6, 6), 5); if (g) this.spawnFoe('raider', g.x, g.y, g.z, 20 + i); } }
    }
  }
  foeAttack(m, tg, isP, d) {
    const F = m.foe, D = F.D, fx = this.ctx.fx; F.cd = D.cd * rnd(0.8, 1.3); F.atkT = 0.5;
    const from = m.pos.clone();
    if (F.gun) {
      const a = new THREE.Vector3(m.pos.x + Math.sin(m.yaw) * 0.6, m.pos.y + 1.35, m.pos.z + Math.cos(m.yaw) * 0.6), b = new THREE.Vector3(tg.x + rnd(-0.4, 0.4), tg.y + 1.1, tg.z + rnd(-0.4, 0.4));
      fx.bolt(a, b, [1, 0.9, 0.5], 0.12, 0.05, 0, 0.05); fx.burst(a.x, a.y, a.z, [1, 0.8, 0.4], 4, 1.5, { life: 0.2 }); this.ctx.tone(160, 0.08, 'sawtooth', 0.04);
      if (isP && Math.random() < 0.75) this.ctx.hurt(D.dmg, from, 2);
      return;
    }
    if (F.kind === 'krake' && Math.random() < 0.35 || F.kind === 'brass' && Math.random() < 0.3) { // the big one: a ground slam
      F.slam = 1; this.later(0.45, () => {
        if (m.deadT >= 0) return; const r = F.kind === 'krake' ? 5 : 4;
        fx.ring(m.pos.x, m.pos.y + 0.2, m.pos.z, [0.9, 0.8, 0.6], r, 0.4); fx.burst(m.pos.x, m.pos.y + 0.3, m.pos.z, [0.7, 0.6, 0.5], 20, 5, { glow: false, life: 0.5 });
        this.ctx.tone(60, 0.4, 'sawtooth', 0.07); this.ctx.shake && this.ctx.shake(0.4);
        const p = this.ctx.player(); if (p.pos.distanceTo(m.pos) < r) this.ctx.hurt(D.dmg + 2, from, 8);
      });
      if (Math.random() < 0.5) this.ctx.toast(F.kind === 'krake' ? 'Krake: "Down to the DEEP with you!"' : 'Brass: "Iron... FIST!"');
      return;
    }
    this.later(0.2, () => {
      if (m.deadT >= 0) return;
      fx.burst(tg.x, tg.y + 1, tg.z, [1, 0.9, 0.8], 5, 2, { life: 0.2, glow: false }); this.ctx.tone(200, 0.06, 'square', 0.04);
      const p = this.ctx.player(); if (isP && p.pos.distanceTo(m.pos) < D.range + 1.2) this.ctx.hurt(D.dmg, from, 4);
    });
  }
  // Hits from you (powers, punches) and from the crew.
  hit(m, dmg, knock, from, who) {
    if (!m.opFoe || m.deadT >= 0) return;
    m.hp -= dmg; m.hurtT = 0.25;
    if (from) { const dx = m.pos.x - from[0], dz = m.pos.z - from[2], d = Math.hypot(dx, dz) || 1, k = Math.min(12, (knock || 4)) * (m.boss ? 0.3 : 1); m.vel.x += dx / d * k; m.vel.z += dz / d * k; m.vel.y = Math.max(m.vel.y, k * 0.35); m.foe.stun = m.boss ? 0.1 : 0.35; }
    this.ctx.fx.burst(m.pos.x, m.pos.y + m.h * 0.6, m.pos.z, [1, 0.95, 0.8], 5, 2, { life: 0.25, glow: false });
    if (m.hp <= 0) this.kill(m);
  }
  kill(m, quiet) {
    if (m.deadT >= 0) return; m.deadT = 0; m.hp = 0;
    const fx = this.ctx.fx; fx.burst(m.pos.x, m.pos.y + 1, m.pos.z, [1, 1, 1], 14, 3, { glow: false, life: 0.6 });
    if (!quiet) { this.ctx.drop(IT.GOLD_INGOT, m.boss ? 6 : 1, m.pos.x, m.pos.y + 1, m.pos.z); this.ctx.tone(m.boss ? 110 : 220, 0.3, 'triangle', 0.05); }
    if (m.boss) { fx.ring(m.pos.x, m.pos.y + 1, m.pos.z, [1, 0.85, 0.3], 6, 0.6); this.ctx.shake && this.ctx.shake(0.5); this.showBanner(`${m.name.toUpperCase()} DEFEATED!`); }
  }
  raycast(o, dir, maxD) {
    let best = null, bd = maxD;
    for (const m of this.foes) {
      if (m.deadT >= 0 || m.pos.distanceTo(o) > maxD + 3) continue;
      const hw = 0.4 * (m.skinScale || 1), min = [m.pos.x - hw, m.pos.y, m.pos.z - hw], max = [m.pos.x + hw, m.pos.y + m.h, m.pos.z + hw];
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
  near(x, y, z, r) { return this.foes.filter(m => m.deadT < 0 && Math.hypot(m.pos.x - x, m.pos.y + m.h / 2 - y, m.pos.z - z) < r + 0.5); }

  // ================= missions =================
  advance(to) {
    const F = this.F, from = F.stage || 0, st = to ?? from + 1; if (st <= from) return;
    F.stage = st;
    if (this.ctx.hear && STAGES[st]) this.ctx.hear(`Straw Hat mission update: the player's next objective in the Grand Line is "${STAGES[st].t}": ${STAGES[st].o}.`);
    const rw = REWARDS[st]; if (rw) for (const [id, n] of rw) this.ctx.give(id, n);
    if (NAMES[st]) { this.ctx.questSound(true); this.showBanner('MISSION COMPLETE', NAMES[st] + (rw ? '  ·  reward: ' + rw.map(([id, n]) => `${n} ${this.ctx.nameOf(id)}`).join(', ') : '')); }
    else this.ctx.questSound(false);
    this.ctx.save();
    // the cutscene for reaching this stage
    const fight = STAGES[st] && STAGES[st].fight; if (fight) this.spawnFight(fight); // so the bad guys are there for their introduction
    const after = { 2: 'setSail', 3: 'fort', 6: 'baratie', 14: 'krake' }[st]; if (after) setTimeout(() => this.play(after), 900);
    if (st === 10) setTimeout(() => this.play('chopper'), 400);
  }
  tick(dt) {
    const st = this.stage, s = STAGES[st], p = this.ctx.player(); if (!s) return;
    if (!this.F.arrived && this.ctx.playing() && !this.ctx.cine() && (this.arriveT = (this.arriveT || 0) + dt) > 2 && this.crew.luffy && this.alive(this.crew.luffy)) { this.F.arrived = true; this.play('arrive'); }
    if (!this.told && this.ctx.hear) { this.told = true; this.ctx.hear(`The player is in the Grand Line (a pirate world of sea and islands) on a Straw Hat Pirates adventure with Luffy's crew. Current mission: ${s.t}: ${s.o}. Let them play it; don't take them away unless they ask.`); }
    if (s.at) { // you, or the ship you're on, got there
      const sh = this.at && this.at.ship, d = Math.min(Math.hypot(p.pos.x - s.at[0], p.pos.z - s.at[1]), sh ? Math.hypot(sh.x - s.at[0], sh.z - s.at[1]) - sh.S.half : 1e9);
      if (d < s.at[2]) this.advance();
    }
    if (s.fight) {
      const [cx, cz] = this.fightAt(s.fight), d = Math.hypot(p.pos.x - cx, p.pos.z - cz);
      if (!this.foes.length && d < 70 && !this.ctx.cine()) { if ((this.fightT += dt) > 1) { this.fightT = 0; this.spawnFight(s.fight); } }
      else if (this.foes.length && d > 110) this.clearFoes();
      else if (this.fighting && this.foes.length && this.foes.every(f => f.deadT >= 0)) {
        this.fighting = null;
        if (s.fight === 'fort') { this.advance(); this.later(1.5, () => { const z = this.crew.zoro; if (z && this.alive(z)) this.ctx.say(z, 'Oi. You. Get over here and untie me.'); }); }
        else if (s.fight === 'baratie') { this.advance(); this.later(1, () => { const m = this.crew.sanji; if (m && this.alive(m)) this.ctx.say(m, 'Not bad. Come here, I want a word.'); }); }
        else { this.advance(15); this.later(1.2, () => this.play('ending')); }
      }
    } else if (this.foes.length && this.foes.every(f => f.deadT >= 0)) this.clearFoes();
  }
  update(dt, camPos) {
    if (!this.here()) {
      for (const sh of Object.values(this.ships)) sh.g.visible = false;
      if (this.foes.length) this.clearFoes();
      for (const [k, m] of Object.entries(this.crew)) if (m) { if (this.alive(m)) this.ctx.mobs.remove(m); this.crew[k] = null; }
      this.at = null; this.told = false; this.hud.style.display = 'none'; this.beacon.visible = false; this.prompt(); this.arriveT = 0; return;
    }
    for (const sh of Object.values(this.ships)) sh.g.visible = true;
    this.cine = this.ctx.cine();
    if (this.ctx.playing() || this.cine) { this.ensureCrew(); this.updateFoes(dt, camPos); this.tick(dt); }
    // timers and flying shots
    for (const e of [...this.fx]) {
      if (e.fn) { if ((e.wait -= dt) <= 0) { this.fx.splice(this.fx.indexOf(e), 1); try { e.fn(); } catch (err) { console.warn(err); } } continue; }
      e.t += dt; const f = Math.min(1, e.t / e.dur); e.mesh.position.lerpVectors(e.from, e.to, f); e.mesh.position.y += Math.sin(f * Math.PI) * 0.8;
      if (f >= 1) { this.scene.remove(e.mesh); e.mesh.geometry.dispose(); this.fx.splice(this.fx.indexOf(e), 1); try { e.done(); } catch (err) { console.warn(err); } }
    }
    this.renderHud(); this.prompt();
    // crew banter now and then
    if ((this.banterT = (this.banterT ?? 25) - dt) <= 0 && this.ctx.playing() && !this.cine && !this.ctx.talkOpen()) {
      this.banterT = rnd(22, 40);
      const near = Object.values(this.crew).filter(m => m && this.alive(m) && m.joinedMode && m.pos.distanceTo(this.ctx.player().pos) < 14);
      const m = pick(near), sailing = !!(this.at && Math.abs(this.at.ship.v) > 2);
      const L = { luffy: ["I'm hungry...", 'SANJI! MEAT!', 'Shishishi!', sailing ? "I'm sitting on the figurehead later!" : "This island's cool!"], zoro: ['*snore*', 'Hmph.', sailing ? "Wake me up when there's a fight." : 'Which way is north again?'],
        nami: [sailing ? "Hold this heading. The wind's with us." : "Don't wander off.", 'I smell treasure.', 'Clear skies today. For now.'], usopp: ['Did I ever tell you about the giant goldfish?', "I'm not scared! My legs are just cold!", 'Captain Usopp, reporting for duty!'],
        sanji: ['Lunch is in an hour.', '*lights a cigarette* Nice weather.', 'Anyone hungry? Of course you are.'], chopper: ['Is everyone feeling okay?', 'Hehehe. I like this crew.', sailing ? "I-I'm not seasick!" : 'Look! A strange plant!'] };
      if (m && L[m.opKey]) this.ctx.say(m, pick(L[m.opKey]));
    }
    // a nudge if you've been standing around at the start
    if (this.stage === 0 && this.F.arrived && (this.hintT += dt) > 40) { this.hintT = 0; const l = this.crew.luffy; if (l && this.alive(l)) this.ctx.say(l, pick(['Oi! Over here! Come talk to me!', 'Hey! You wanna be a pirate?', 'I\'m hungry... HEY! You!'])); }
  }

  // ================= talking =================
  tree(k, m, T, tctx) {
    const st = this.stage, c = CREW[k], self = this, say = t => this.ctx.say(m, t);
    const bye = (t) => ({ label: t || 'See you!', go: () => { say(pick(['Later!', 'See ya!', '...'])); return null; } });
    const hint = () => ({ label: 'What should we do now?', go: () => ({ text: st >= 15 ? 'Whatever we want! We beat Krake. The sea\'s ours to explore.' : `Our next job: ${STAGES[st].o}.`, opts: [{ label: 'Got it.', go: () => hub('Anything else?') }] }) });
    const show = () => ({ label: 'Show me your move!', go: () => { setTimeout(() => this.special(m, null, true), 300); return { text: `Watch this! ${c.move}!`, opts: [{ label: 'Whoa.', go: () => hub('Heh. Anything else?') }] }; } });
    const ABOUT = {
      luffy: 'I\'m Luffy! I ate the Gum-Gum Fruit, so I\'m made of rubber! I can\'t swim though. I\'m gonna be King of the Pirates!',
      zoro: 'Roronoa Zoro. I fight with three swords. I\'m going to be the greatest swordsman in the world. ...Which way is the ship?',
      nami: 'I\'m Nami, the navigator. I can read the weather like a book, and I draw maps of every sea. I also like tangerines. And treasure. Mostly treasure.',
      usopp: 'I am the Great Captain Usopp, brave warrior of the sea! I have 8,000 followers! ...Okay, I\'m the sniper. My slingshot never misses. Much.',
      sanji: 'Sanji. Cook. Nobody goes hungry on my ship, friend or foe. I fight with my legs: a cook\'s hands are for cooking.',
      chopper: 'I\'m Tony Tony Chopper! I\'m a reindeer who ate the Human-Human Fruit, and I\'m a doctor! I-it\'s not like being on a crew makes me happy, you jerk!',
      franky: 'I\'m Franky! SUPER shipwright! I build ships that can sail to the end of the world. Ow!',
    };
    const hub = text => ({ text, opts: [
      ...(this.joined(k) ? [hint()] : []),
      { label: 'Tell me about yourself.', go: () => ({ text: ABOUT[k], opts: [{ label: 'Cool.', go: () => hub('Anything else?') }] }) },
      ...(this.joined(k) && c.move ? [show()] : []),
      ...(k === 'sanji' && this.joined(k) ? [{ label: 'I\'m hungry.', go: () => { if ((this.F.snackT || 0) > Date.now()) return { text: 'You just ate! Come back in a bit.', opts: [{ label: 'Fine.', go: () => hub('Anything else?') }] }; this.F.snackT = Date.now() + 120000; this.ctx.give(IT.COOKED_MEAT, 4); this.ctx.give(IT.BREAD, 2); return { text: 'Sit down. Here: meat on the bone, fresh bread. Eat it all.', opts: [{ label: 'Thanks, Sanji!', go: () => null }] }; } }] : []),
      bye(),
    ] });

    // ----- the story beats -----
    if (k === 'luffy' && st === 0) return {
      text: 'Shishishi! Hi! I\'m Luffy, and I\'m gonna be King of the Pirates! You look strong. Join my crew!',
      opts: [
        { label: 'Sure, I\'m in!', go: () => { this.advance(1); return { text: 'YAHOO! Our ship is the Going Merry, at the end of the pier. Go on, climb aboard! First stop: a Marine base. There\'s a swordsman there I want on our crew.', opts: [{ label: 'Aye aye, captain!', go: () => null }] }; } },
        { label: 'King of the Pirates?', go: () => ({ text: 'The freest person on the whole sea! Nobody tells you what to do. You go wherever you want. Join!', opts: [{ label: 'Okay, I\'m in!', go: () => { this.advance(1); return { text: 'YAHOO! The Going Merry is at the pier. Climb aboard!', opts: [{ label: 'Let\'s go!', go: () => null }] }; } }] }) },
        { label: 'No thanks.', go: () => ({ text: 'Nope! I already decided. You\'re in my crew.', opts: [{ label: '...fine. I\'m in.', go: () => { this.advance(1); return { text: 'Shishishi! The Going Merry is at the pier. Let\'s go!', opts: [{ label: 'Let\'s go.', go: () => null }] }; } }] }) },
      ] };
    if (k === 'zoro' && !this.joined('zoro')) {
      if (st < 4) return { text: 'Get lost. Captain Brass said if I survive a month tied up here, he\'ll let my friend go. I keep my word.', opts: [{ label: 'Brass doesn\'t keep his.', go: () => ({ text: '...Then somebody should do something about him. Not me. I\'m busy being tied to a post.', opts: [bye('Hang in there.')] }) }, bye('Okay...')] };
      return { text: 'You beat Brass? Heh. So that rubber idiot wasn\'t lying. Untie me and I\'ll join you. But if you get in the way of my dream, I\'ll cut you down.', opts: [{ label: 'Untie him', go: () => { this.play('zoro'); return null; } }] };
    }
    if (k === 'sanji' && !this.joined('sanji')) {
      if (st < 7) return { text: st === 6 ? 'Raiders in my dining room! Deal with them, I\'ve got soup on!' : 'Welcome to the Baratie! Table for one? ...You\'re a pirate. Fine. Pirates eat too.', opts: [bye('Later!')] };
      return { text: 'You saved the Baratie. The old man says it\'s time I went to sea to find the All Blue, the ocean with every fish in the world. ...Got room for a cook?', opts: [{ label: 'Welcome aboard, Sanji!', go: () => { this.play('sanji'); return null; } }] };
    }
    if ((k === 'nami' || k === 'usopp') && !this.joined(k)) {
      if (st < 8) return { text: k === 'nami' ? 'A new pirate? Don\'t touch my maps. ...Luffy recruited you? Of course he did. Go get the rest of the crew together and come back.' : 'Halt! This harbor is protected by the Great Captain Usopp and his 8,000 men! ...They\'re on a lunch break. Come back when your crew is bigger!', opts: [bye('Okay!')] };
      return { text: k === 'nami' ? 'A swordsman AND a cook? Fine. This crew needs someone who can actually navigate. I\'m in. Usopp, you\'re coming too.' : 'You want ME? The Great Captain Usopp? ...Nami\'s going? Then I\'m going! For bravery! Not because she said so!', opts: [{ label: 'Welcome to the crew!', go: () => { this.play('namiUsopp'); return null; } }] };
    }
    if (k === 'chopper' && !this.joined('chopper')) {
      if (st < 10) return { text: '*hides badly behind the door, the wrong way round* G-go away! I\'m not a monster!', opts: [bye('...okay.')] };
      return { text: 'Y-you really don\'t care that I\'m a reindeer? That my nose is blue? ...You want me to be your DOCTOR?!', opts: [{ label: 'Come be our doctor, Chopper!', go: () => { this.play('chopperJoin'); return null; } }] };
    }
    if (k === 'franky') {
      if (st === 11) return { text: 'So YOU\'re the crew of that little caravel. She\'s a good ship, but her keel\'s cracked: she can\'t take the seas past Skull Rock. Lucky for you... I just finished a SUPER new one.', opts: [{ label: 'Show me!', go: () => { this.play('sunny'); return null; } }] };
      return { text: st < 11 ? 'Yo! Franky\'s Shipyard. Come back when you need a ship. A SUPER ship.' : 'How\'s the Sunny sailing? SUPER, right?', opts: [{ label: 'Tell me about yourself.', go: () => ({ text: ABOUT.franky, opts: [bye('SUPER!')] }) }, bye('See you!')] };
    }
    if (k === 'luffy' && st >= 15) return hub('We did it! The Iron Tide\'s gone! Now... MEAT! And then more adventures!');
    const greet = { luffy: ['Shishishi! What\'s up?', 'I\'m hungry. Got any meat?', 'Let\'s go on an adventure!'], zoro: ['What.', '...I was sleeping.', 'Hmph. Need something?'], nami: ['Need a heading?', 'Don\'t touch my tangerines.', 'Hm? What is it?'], usopp: ['The Great Captain Usopp at your service!', 'Did you hear about the time I fought a giant goldfish?', 'I\'ve got the can\'t-go-on-this-island disease... just kidding. What\'s up?'], sanji: ['Hungry?', 'Need something? Make it quick, I\'m marinating.', '*lights up* What\'s up?'], chopper: ['H-hi! Are you hurt? Let me check!', 'Hello! I\'m not happy you talked to me! ...Hehe.', 'Do you need a doctor?'] }[k] || ['Yo.'];
    return hub(pick(greet));
  }

  // ================= cutscenes =================
  // A scene: the bars, a camera, subtitles. Uses cutscene.js's runner (story scenes use it too).
  play(id) {
    const cs = this.ctx.cutscene; if (!cs || cs.active) { setTimeout(() => { if (this.here()) this.play(id); }, 1500); return; }
    const S = this.scenes()[id]; if (!S) return;
    this.cine = true;
    cs.run(async c => { await S(c); }, {
      begin: () => this.ctx.hold(true),
      end: () => { this.ctx.hold(false); this.cine = false; const after = this.afterScene[id]; if (after) after(); },
    });
  }
  get afterScene() {
    return {
      zoro: () => { this.advance(5); const z = this.crew.zoro; if (z) { z.tied = false; z.joinedMode = true; } },
      sanji: () => this.advance(8),
      namiUsopp: () => this.advance(9),
      chopperJoin: () => this.advance(11),
      sunny: () => { this.advance(12); const mr = this.ships.merry; if (mr && !(this.at && this.at.ship === mr)) { mr.x = MOORINGS.merry.x; mr.z = MOORINGS.merry.z; mr.h = MOORINGS.merry.h; mr.v = 0; this.saveShips(); } },
    };
  }
  scenes() {
    const self = this, p = () => this.ctx.player();
    const crew = k => { const m = this.crew[k]; return m && this.alive(m) ? m : null; };
    const at = (m, dist = 3.6, up = 1.6, side = 0) => () => { if (!m) return p().pos.clone().add(new THREE.Vector3(0, 3, 4)); const y = m.yaw + side; return new THREE.Vector3(m.pos.x + Math.sin(y) * dist, m.pos.y + up, m.pos.z + Math.cos(y) * dist); };
    const look = (m, up = 1.3) => () => m ? new THREE.Vector3(m.pos.x, m.pos.y + up * (m.scale || 1), m.pos.z) : p().pos.clone().add(new THREE.Vector3(0, 1.5, 0));
    const face = m => { if (m) m.yaw = Math.atan2(p().pos.x - m.pos.x, p().pos.z - m.pos.z); };
    const L = async (c, k, text, sec) => { const m = crew(k), C = CREW[k] || { name: k, col: '#ffe066' }; c.line(C.name.split(' ').slice(-1)[0] === 'Chopper' ? 'Chopper' : C.name.split(' ').pop(), text, C.col); if (m) this.ctx.say(m, text); await c.hold(sec || Math.min(5, 1.4 + text.length * 0.045)); };
    const V = (k, text, col, sec) => async c => { c.line(k, text, col || '#ffe066'); await c.hold(sec || Math.min(5, 1.4 + text.length * 0.045)); };
    const ship = k => this.ships[k];
    const shipShot = (k, dist, up, side) => () => { const sh = ship(k), a = sh.h + (side || 0.7); return new THREE.Vector3(sh.x + Math.sin(a) * dist, BASE_Y + up, sh.z + Math.cos(a) * dist); };
    const shipLook = (k, up = 6) => () => { const sh = ship(k); return new THREE.Vector3(sh.x, BASE_Y + up, sh.z); };
    const cheer = ks => { for (const k of ks) { const m = crew(k); if (m) m.act = { kind: 'cheer', t: 0, dur: 2.5 }; } };
    return {
      async arrive(c) {
        const m = crew('luffy'); face(m);
        const P = p().pos;
        c.cut(new THREE.Vector3(P.x - 40, SEA + 22, P.z + 50), new THREE.Vector3(P.x, SEA + 4, P.z));
        c.title('THE GRAND LINE', 'a Straw Hat fan voyage');
        await c.move(new THREE.Vector3(P.x - 14, SEA + 12, P.z + 22), new THREE.Vector3(P.x, SEA + 4, P.z), 4);
        c.title(null);
        await c.move(at(m, 4, 1.7, 0.3), look(m), 2.2);
        c.card('MONKEY D. LUFFY', 'Captain · Future King of the Pirates', '#ff5040');
        await L(c, 'luffy', 'Hey! YOU! Over here!');
        c.card(null);
        await L(c, 'luffy', 'You look strong. Come talk to me, I wanna ask you something!');
      },
      async setSail(c) {
        const sh = ship('merry'), m = crew('luffy');
        c.cut(shipShot('merry', 26, 10, 1.1)(), shipLook('merry', 5)());
        c.card('THE GOING MERRY', 'Our ship · a little caravel with a sheep on the front', '#ffe066');
        await c.move(shipShot('merry', 24, 8, 0.95), shipLook('merry', 6), 3.2);
        c.card(null);
        if (m) await c.move(at(m, 4.2, 2.6, 0.5), look(m), 1.6);
        await L(c, 'luffy', 'The Going Merry! Isn\'t she great? Look at her head! It\'s a sheep!');
        await L(c, 'luffy', 'Take the wheel at the back and sail west. There\'s a Marine base out there with a swordsman tied up in it.');
        c.title('SET SAIL!'); cheer(['luffy']); await c.hold(1.8);
      },
      async fort(c) {
        const g = self.groundNear(-158, 60, 6) || { x: -158, y: SEA + 3, z: 60 };
        c.cut(new THREE.Vector3(-128, SEA + 18, 80), new THREE.Vector3(-160, SEA + 6, 60));
        c.card('MARINE BASE 77', 'Stone walls, cannons and a lot of rules', '#9ad0ff');
        await c.move(new THREE.Vector3(-142, SEA + 10, 72), new THREE.Vector3(g.x, g.y + 2, g.z), 3);
        const boss = self.foes.find(f => f.foe.kind === 'brass'); if (boss) { boss.yaw = Math.atan2(p().pos.x - boss.pos.x, p().pos.z - boss.pos.z); await c.move(at(boss, 5.5, 2.3, 0.35), look(boss, 1.5), 1.6); }
        c.card('CAPTAIN BRASS', 'Marine captain · the Iron Fist', '#c0d8ff');
        await V('Brass', 'Pirates? In MY waters? Men! Seize them! And nobody touches the swordsman, he\'s MINE.', '#c0d8ff')(c);
        c.card(null);
        const z = crew('zoro'); if (z) { await c.move(at(z, 3.4, 1.5, 0.2), look(z), 1.6); await L(c, 'zoro', '...Tch. More noise.'); }
        await L(c, 'luffy', 'Beat the Marines and that Brass guy! Then we get our swordsman!');
      },
      async zoro(c) {
        const z = crew('zoro'); if (z) { z.tied = false; face(z); }
        await c.move(at(z, 3.6, 1.6, 0.3), look(z), 1.4);
        self.ctx.fx.burst(z ? z.pos.x : 0, (z ? z.pos.y : 40) + 1.2, z ? z.pos.z : 0, [0.9, 0.85, 0.6], 14, 2, { glow: false, life: 0.5 });
        c.card('RORONOA ZORO', 'Swordsman · the Pirate Hunter', '#4cff6a');
        await L(c, 'zoro', 'Finally. My swords? ...Good.');
        if (z) z.act = { kind: 'tornado', t: 0, dur: 0.8 };
        await L(c, 'zoro', 'I\'m going to be the greatest swordsman in the world. If you\'re fine with that, I\'m your crewmate.');
        c.card(null);
        await L(c, 'luffy', 'Shishishi! Of course! Next: food! There\'s a sea restaurant out east, the Baratie!');
      },
      async baratie(c) {
        const [bx, bz] = SPOTS.baratie;
        c.cut(new THREE.Vector3(bx + 30, SEA + 16, bz + 24), new THREE.Vector3(bx, SEA + 4, bz));
        c.card('THE BARATIE', 'A floating restaurant · the best food on the sea', '#ffb060');
        await c.move(new THREE.Vector3(bx + 16, SEA + 9, bz + 14), new THREE.Vector3(bx, SEA + 3, bz), 3);
        c.card('THE IRON TIDE', 'Pirates who take what they want', '#ff6040');
        await V('Raider', 'This restaurant belongs to Captain Krake now! Hand over the food!', '#ff8060')(c);
        c.card(null);
        const s = crew('sanji'); if (s) { await c.move(at(s, 3.4, 1.5, 0.3), look(s), 1.6); await L(c, 'sanji', 'Nobody wastes food in MY restaurant. You. Pirate. Help me kick these idiots out.'); }
      },
      async sanji(c) {
        const s = crew('sanji'); face(s);
        await c.move(at(s, 3.4, 1.5, 0.3), look(s), 1.4);
        c.card('SANJI', 'Cook · Black Leg', '#ffb020');
        if (s) s.act = { kind: 'kick', t: 0, dur: 0.6, fire: true };
        await L(c, 'sanji', 'Thank you for everything, old man. ...Alright. Let\'s go.');
        c.card(null);
        await L(c, 'luffy', 'YAHOO! A cook! Back to the harbor: Nami and Usopp should come too!');
      },
      async namiUsopp(c) {
        const n = crew('nami'), u = crew('usopp'); face(n); face(u);
        await c.move(at(n, 3.4, 1.5, 0.3), look(n), 1.4);
        c.card('NAMI', 'Navigator · reads the weather like a book', '#ffb040');
        await L(c, 'nami', 'Fine, I\'m in. But I\'m in charge of the money. And the maps. And the heading.');
        c.card(null);
        if (u) { await c.move(at(u, 3.4, 1.5, -0.3), look(u), 1.2); u.act = { kind: 'sling', t: 0, dur: 0.6 }; }
        c.card('USOPP', 'Sniper · brave warrior of the sea (mostly)', '#ffe060');
        await L(c, 'usopp', 'The Great Captain Usopp joins your crew! Don\'t worry, I\'ll protect all of you!');
        c.card(null);
        await L(c, 'nami', 'We need a doctor before we go any further. There\'s one on the Winter Isle, up north. Snow, mountains, the works.');
      },
      async chopper(c) {
        const ch = crew('chopper'); face(ch);
        const [cx, cz] = SPOTS.cabin;
        c.cut(new THREE.Vector3(cx + 14, (ch ? ch.pos.y : SEA + 20) + 8, cz - 14), look(ch)());
        c.card('THE WINTER ISLE', 'Snow, a cabin, and one pink cherry tree', '#dff0ff');
        await c.move(at(ch, 3, 1.0, 0.4), look(ch, 0.8), 2.6);
        c.card('TONY TONY CHOPPER', 'Doctor · a reindeer who ate the Human-Human Fruit', '#ff80c0');
        await L(c, 'chopper', 'Eek! Humans! ...You\'re not scared of me? I\'m a reindeer. With a BLUE NOSE.');
        c.card(null);
        await L(c, 'luffy', 'A talking reindeer! So cool! Be our doctor!');
      },
      async chopperJoin(c) {
        const ch = crew('chopper'); face(ch);
        await c.move(at(ch, 2.8, 1.0, 0.3), look(ch, 0.8), 1.4);
        if (ch) ch.act = { kind: 'cheer', t: 0, dur: 2.5 };
        await L(c, 'chopper', 'Y-you jerk! Saying nice things doesn\'t make me happy! ...Hehehe. I\'ll pack my medicine!');
        await L(c, 'nami', 'Now we\'re a real crew. But the Merry is creaking. Let\'s get her checked at Shipwright Isle, south-west of the harbor.');
      },
      async sunny(c) {
        const f = crew('franky'); face(f);
        await c.move(at(f, 3.6, 1.7, 0.3), look(f, 1.5), 1.4);
        c.card('FRANKY', 'Shipwright · SUPER', '#40c0ff');
        await L(c, 'franky', 'Behold! Built from Adam wood, the toughest tree in the world!');
        c.card(null);
        c.cut(shipShot('sunny', 44, 18, 1.9)(), shipLook('sunny', 6)());
        await c.move(shipShot('sunny', 32, 10, 1.05), shipLook('sunny', 7), 3.6);
        c.card('THE THOUSAND SUNNY', 'Our new ship · a lion on the bow and a lawn for a deck', '#ffd040');
        await c.hold(2.4); c.card(null);
        await L(c, 'luffy', 'WHOA! A LION! It has a LAWN! Franky, you HAVE to join us someday!');
        const mr = ship('merry');
        if (mr) { c.cut(shipShot('merry', 22, 7, 1.6)(), shipLook('merry', 4)()); await c.move(shipShot('merry', 17, 6, 1.0), shipLook('merry', 5), 3); }
        await L(c, 'usopp', 'Goodbye, Merry... Thank you for carrying us this far. We won\'t forget you.', 4);
        await L(c, 'franky', 'Don\'t cry! I\'ll patch her up and send her back to your harbor. She can still sail the calm seas.');
        await L(c, 'nami', 'Krake\'s hideout is Skull Rock, far to the east. With this ship we can reach it. Board the Sunny!');
      },
      async krake(c) {
        const [kx, kz] = SPOTS.krake, g = self.groundNear(kx, kz, 6) || { x: kx, y: SEA + 3, z: kz };
        c.cut(new THREE.Vector3(kx - 30, SEA + 20, kz - 30), new THREE.Vector3(kx, SEA + 8, kz));
        c.card('SKULL ROCK', 'Hideout of the Iron Tide pirates', '#ff6040');
        await c.move(new THREE.Vector3(kx - 10, g.y + 4, kz - 9), new THREE.Vector3(g.x, g.y + 2, g.z), 3.4);
        const boss = self.foes.find(f => f.foe.kind === 'krake'); if (boss) { boss.yaw = Math.atan2(p().pos.x - boss.pos.x, p().pos.z - boss.pos.z); await c.move(at(boss, 6.5, 2.6, 0.35), look(boss, 1.6), 1.8); }
        c.card('CAPTAIN KRAKE', 'Iron Tide · bounty 300,000,000', '#ff3020');
        await V('Krake', 'So you\'re the ones who chased my boys off the Baratie. I\'ll feed you to the deep, one by one.', '#ff7060')(c);
        c.card(null);
        await L(c, 'luffy', 'You hurt people who just want to eat. I\'m gonna kick your butt!');
        await L(c, 'zoro', 'Let\'s go.');
        c.title('FINAL BATTLE'); await c.hold(1.6);
      },
      async ending(c) {
        const pp = p().pos;
        c.cut(new THREE.Vector3(pp.x + 8, pp.y + 4, pp.z + 8), new THREE.Vector3(pp.x, pp.y + 1, pp.z));
        cheer(Object.keys(CREW));
        await L(c, 'luffy', 'WE WON! The Iron Tide is finished!');
        await L(c, 'sanji', 'Tonight: a feast. Every dish I know.');
        await L(c, 'chopper', 'I\'ll patch everyone up first! ...Then cake!');
        await c.move(new THREE.Vector3(pp.x + 18, pp.y + 12, pp.z + 18), new THREE.Vector3(pp.x, pp.y + 2, pp.z), 3.5);
        c.title('THE STRAW HAT PIRATES', 'Thanks for sailing with us!');
        await c.hold(3.4); c.title(null);
        await L(c, 'luffy', 'The sea is huge. Let\'s keep going!');
      },
    };
  }
}
