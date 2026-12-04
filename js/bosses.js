// Boss fights: the Golem King (mountain henge), the Hive Queen (jungle temple) and Doom (his citadel).
// The host runs the AI; everyone else gets snapshots. Attacks are telegraphed (a wind-up you can see,
// and that spider-sense can feel) before they land.
import * as THREE from '../vendor/three.module.min.js';
import { B, SOLID, TYPE, LIQUID, BLOCKS } from './blocks.js';
import { playTone, playSound } from './audio.js';
import { launchProj } from './powers.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export const BOSS_INFO = {
  golem: { name: 'The Golem King', hp: 160, w: 2.2, h: 3.6, speed: 2.4, boss: true, drop: 111 },
  queen: { name: 'The Hive Queen', hp: 130, w: 2.6, h: 1.6, speed: 4.6, boss: true, drop: 112 },
  doom: { name: 'DOOM', hp: 450, w: 1.0, h: 2.7, speed: 3.5, boss: true, fly: true, drop: 113 },
  spiderling: { name: 'Spiderling', hp: 6, w: 0.9, h: 0.55, speed: 5.5 },
  doombot: { name: 'Doombot', hp: 14, w: 0.8, h: 2.2, speed: 3, fly: true },
};
const TYPES = Object.keys(BOSS_INFO);

// ---------- Box models ----------
const FACES = [
  [[1, 0, 0], [[1, 1, 1], [1, 0, 1], [1, 0, 0], [1, 1, 0]]], [[-1, 0, 0], [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]]],
  [[0, 1, 0], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]], [[0, -1, 0], [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]]],
  [[0, 0, 1], [[0, 1, 1], [0, 0, 1], [1, 0, 1], [1, 1, 1]]], [[0, 0, -1], [[1, 1, 0], [1, 0, 0], [0, 0, 0], [0, 1, 0]]],
];
const _c = new THREE.Color();
function geo(boxes) {
  const pos = [], nor = [], col = [], idx = [];
  for (const [x, y, z, w, h, d, c] of boxes) {
    _c.set(c);
    for (const [n, cs] of FACES) { const b = pos.length / 3; for (const [cx, cy, cz] of cs) { pos.push(x + cx * w, y + cy * h, z + cz * d); nor.push(...n); col.push(_c.r, _c.g, _c.b); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}
// parts: name -> {p:[pivot xyz], b:[boxes rel. to pivot], glow:[boxes], parent}
function build(parts, scale) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true });
  const root = new THREE.Group(), inner = new THREE.Group(); inner.scale.setScalar(scale); root.add(inner);
  const P = {};
  for (const [n, d] of Object.entries(parts)) {
    const g = new THREE.Group(); g.position.set(...d.p);
    if (d.b) g.add(new THREE.Mesh(geo(d.b), mat));
    if (d.glow) g.add(new THREE.Mesh(geo(d.glow), glow));
    g.userData.rest = g.position.clone(); P[n] = g;
  }
  for (const [n, d] of Object.entries(parts)) (d.parent ? P[d.parent] : inner).add(P[n]);
  return { root, inner, P, mat, glow };
}
function models(type) {
  const S = '#77726a', S2 = '#5e5a54', M = '#4d6a2e', O = '#ff8a2a';
  switch (type) {
    case 'golem': return build({
      body: { p: [0, 22, 0], b: [[-11, 0, -7, 22, 22, 14, S], [-9, 20, -5, 18, 4, 10, S2], [-11, 14, -7.2, 6, 5, 1, M], [5, 4, -7.2, 5, 4, 1, M], [-11.2, 6, -3, 1, 8, 6, M]], glow: [[-2, 8, 7, 4, 7, 0.4, O], [-6, 13, 7, 3, 1.5, 0.4, O], [3, 4, 7, 2.5, 1, 0.4, O]] },
      head: { p: [0, 44, 1], b: [[-6, 0, -5, 12, 10, 10, S2], [-7, 8, -6, 14, 3, 12, M]], glow: [[-4, 4, 5, 2.5, 1.6, 0.4, O], [1.5, 4, 5, 2.5, 1.6, 0.4, O]] },
      armL: { p: [13, 40, 0], b: [[0, -26, -4, 8, 28, 8, S], [0, -30, -5, 9, 6, 10, S2]] },
      armR: { p: [-13, 40, 0], b: [[-8, -26, -4, 8, 28, 8, S], [-9, -30, -5, 9, 6, 10, S2]] },
      legL: { p: [5, 22, 0], b: [[-4, -22, -4.5, 9, 22, 9, S2]] },
      legR: { p: [-5, 22, 0], b: [[-5, -22, -4.5, 9, 22, 9, S2]] },
    }, 1 / 16 * 1.25);
    case 'queen': case 'spiderling': {
      const D = type === 'queen' ? '#2a1d34' : '#2e2a28', D2 = type === 'queen' ? '#4a2a5e' : '#443c36', R = '#ff2a3a';
      const parts = {
        body: { p: [0, 12, 0], b: [[-6, -4, -2, 12, 9, 10, D2]], glow: [[-4, 1, 8, 1.4, 1.4, 0.4, R], [2.6, 1, 8, 1.4, 1.4, 0.4, R], [-2, 2.6, 8, 1, 1, 0.4, R], [1, 2.6, 8, 1, 1, 0.4, R], [-1.2, -1, 8, 2.4, 1, 0.4, '#d8d0c0']] },
        abdomen: { p: [0, 14, -2], b: [[-9, -6, -20, 18, 15, 19, D], [-3, 8.8, -14, 6, 0.4, 8, '#7a1020']] },
      };
      for (let i = 0; i < 4; i++) for (const s of [1, -1]) {
        const n = 'leg' + (s > 0 ? 'L' : 'R') + i, z = 6 - i * 4;
        parts[n] = { p: [s * 6, 12, z], b: [[s > 0 ? 0 : -14, -1, -1, 14, 2, 2, D2]] };
        parts[n + 'b'] = { p: [s * 14, 0, 0], parent: n, b: [[s > 0 ? -1 : -1, -13, -1, 2, 13, 2, D]] };
      }
      return build(parts, 1 / 16 * (type === 'queen' ? 1.5 : 0.5));
    }
    case 'doom': case 'doombot': {
      const A = type === 'doom' ? '#9aa3a8' : '#8a9096', G = type === 'doom' ? '#1f6a2a' : '#2a3a2a', G2 = '#174f20', E = '#3dff6a';
      return build({
        body: { p: [0, 12, 0], b: [[-4, 0, -2, 8, 12, 4, A], [-4.4, 0, -2.4, 8.8, 7, 4.8, G], [-4.5, 6, -2.5, 9, 1, 5, '#c8a040']] },
        cape: { p: [0, 23, -2.4], b: type === 'doom' ? [[-5, -22, -1, 10, 22, 1, G2], [-6, -1, -1.5, 12, 2, 3, G]] : [] },
        head: { p: [0, 24, 0], b: [[-4, 0, -4, 8, 8, 8, A], [-4.6, 0, -4.6, 9.2, 9, 1.2, G], [-4.6, 0, -4.6, 1, 9, 9.2, G], [3.6, 0, -4.6, 1, 9, 9.2, G], [-4.6, 8, -4.6, 9.2, 1.2, 9.2, G], [-3, 1, 4, 6, 1, 0.3, '#5a6268']], glow: [[-3, 4, 4.05, 2, 1, 0.3, E], [1, 4, 4.05, 2, 1, 0.3, E]] },
        armL: { p: [5, 22, 0], b: [[0, -12, -2, 4, 12, 4, A], [-0.3, -12.5, -2.3, 4.6, 4, 4.6, '#6a7278']], glow: [[0.5, -12.8, -1.5, 3, 0.6, 3, E]] },
        armR: { p: [-5, 22, 0], b: [[-4, -12, -2, 4, 12, 4, A], [-4.3, -12.5, -2.3, 4.6, 4, 4.6, '#6a7278']] },
        legL: { p: [2, 12, 0], b: [[-2, -12, -2, 4, 12, 4, A]] },
        legR: { p: [-2, 12, 0], b: [[-2, -12, -2, 4, 12, 4, A]] },
      }, 1 / 16 * (type === 'doom' ? 1.35 : 1.1));
    }
  }
}

let NEXT = 1;
class Boss {
  constructor(type, x, y, z, id) {
    this.id = id ?? ('b' + NEXT++); this.type = type; this.info = BOSS_INFO[type]; this.boss = !!this.info.boss; this.isBoss = true;
    Object.assign(this, models(type));
    this.pos = V3(x, y, z); this.vel = V3(); this.target = this.pos.clone(); this.yaw = 0;
    this.hp = this.info.hp; this.maxHp = this.info.hp; this.deadT = -1; this.hurtT = 0;
    this.state = 'intro'; this.t = this.boss ? 2.5 : 0.2; this.atk = null; this.atkT = 0; this.cd = 2; this.age = 0; this.anim = 0;
    this.status = {}; this.onGround = false; this.phase = 1; this.netAnim = 0;
    this.w = this.info.w; this.h = this.info.h;
    this.root.position.copy(this.pos);
  }
  get windup() { return this.atk && this.atkT > 0 ? this.atk : null; }
}

export class BossManager {
  constructor(scene, ctx) { this.scene = scene; this.ctx = ctx; this.list = new Map(); this.authority = true; this.netT = 0; this.altarCD = new Map(); }
  get fx() { return this.ctx.fx(); }
  clear() { for (const b of [...this.list.values()]) this.remove(b); }
  remove(b) { this.scene.remove(b.root); b.mat.dispose(); b.glow.dispose(); this.list.delete(b.id); }
  all() { return [...this.list.values()]; }
  active() { let best = null, bd = 1e9; const me = this.ctx.localPos(); if (!me) return null; for (const b of this.list.values()) if (b.boss && b.deadT < 0) { const d = b.pos.distanceTo(me); if (d < 80 && d < bd) { bd = d; best = b; } } return best; }
  vis(kind, args) { this.ctx.vis([kind, ...args]); }
  say(text) { this.ctx.say(text); }

  spawn(type, x, y, z, id) { const b = new Boss(type, x, y, z, id); this.list.set(b.id, b); this.scene.add(b.root); return b; }

  // Called by main when a player uses an altar. Returns a message for the player.
  summon(kind, x, y, z) {
    const key = x + ',' + y + ',' + z;
    for (const b of this.list.values()) if (b.boss && b.deadT < 0 && b.type === kind) return 'is already awake!';
    if ((this.altarCD.get(key) || 0) > performance.now()) return 'The altar is still cold.';
    this.altarCD.set(key, performance.now() + 15000);
    const b = this.spawn(kind, x + 0.5, y + (kind === 'doom' ? 3 : 1), z + 0.5);
    b.state = 'intro'; b.t = 2.6;
    this.vis('shell', [x + 0.5, y + 1.5, z + 0.5, kind === 'doom' ? [0.25, 1, 0.4] : kind === 'queen' ? [0.7, 0.2, 1] : [1, 0.55, 0.15], 10, 1.2, 0.4]);
    this.vis('strike', [x + 0.5, y + 1, z + 0.5, kind === 'doom' ? [0.25, 1, 0.4] : [1, 0.6, 0.2]]);
    this.ctx.shake(0.8);
    const lines = { golem: 'The ground shakes... THE GOLEM KING RISES!', queen: 'Thousands of legs skitter in the dark... THE HIVE QUEEN!', doom: 'DOOM: "You dare enter my citadel? Then face DOOM!"' };
    this.say(lines[kind]);
    return null;
  }

  update(dt) {
    const world = this.ctx.world(); if (!world) return;
    const players = this.ctx.players();
    for (const b of [...this.list.values()]) {
      b.age += dt; b.hurtT = Math.max(0, b.hurtT - dt);
      for (const k in b.status) { b.status[k] -= dt; if (b.status[k] <= 0) delete b.status[k]; }
      if (b.deadT >= 0) { b.deadT += dt; this.dying(b, dt); if (b.deadT > 2.2) this.remove(b); continue; }
      if (this.authority) {
        if (b.status.burn && Math.random() < dt) this.hurt(b, 1, null, 0);
        this.think(b, dt, world, players);
        this.physics(b, dt, world);
        let far = true; for (const p of players) if (p.pos.distanceTo(b.pos) < 110) far = false;
        if (far) { this.remove(b); continue; }
      } else { b.pos.lerp(b.target, Math.min(1, dt * 10)); }
      this.animate(b, dt);
    }
    if (this.authority) { this.netT -= dt; if (this.netT <= 0 && this.list.size) { this.netT = 0.1; this.ctx.net({ t: 'boss', l: this.snapshot() }); } }
  }

  // ---------- physics ----------
  collides(b, world, x, y, z) {
    const hw = b.w / 2;
    for (let yy = Math.floor(y); yy <= Math.floor(y + b.h - 0.01); yy++) for (let zz = Math.floor(z - hw); zz <= Math.floor(z + hw - 0.01); zz++) for (let xx = Math.floor(x - hw); xx <= Math.floor(x + hw - 0.01); xx++) if (SOLID[world.getBlock(xx, yy, zz)]) return true;
    return false;
  }
  physics(b, dt, world) {
    const p = b.pos, v = b.vel, frozen = b.status.freeze || b.status.web || b.status.stun;
    if (frozen) { v.x *= 0.8; v.z *= 0.8; }
    if (b.info.fly) { v.multiplyScalar(Math.max(0, 1 - dt * 2)); }
    else v.y -= 28 * dt;
    let blocked = false;
    const move = (ax, amt) => { const o = p[ax]; p[ax] += amt; if (this.collides(b, world, p.x, p.y, p.z)) { p[ax] = o; return true; } return false; };
    const steps = Math.max(1, Math.ceil(v.length() * dt / 0.3));
    b.onGround = false;
    for (let i = 0; i < steps; i++) {
      if (move('x', v.x * dt / steps)) { v.x = 0; blocked = true; }
      if (move('z', v.z * dt / steps)) { v.z = 0; blocked = true; }
      if (move('y', v.y * dt / steps)) { if (v.y < 0) b.onGround = true; v.y = 0; }
    }
    if (blocked && b.onGround && !frozen) v.y = b.type === 'queen' || b.type === 'spiderling' ? 11 : 9;
    if (blocked && b.type === 'golem' && b.state === 'charge') { // the Golem King smashes through walls
      const d = V3(Math.sin(b.yaw), 0, Math.cos(b.yaw));
      for (let y = 0; y < 4; y++) for (let s = -1; s <= 1; s++) { const x = Math.floor(p.x + d.x * 1.8 + d.z * s), z = Math.floor(p.z + d.z * 1.8 - d.x * s), yy = Math.floor(p.y) + y; const id = world.getBlock(x, yy, z); if (id && id !== B.BEDROCK && BLOCKS[id].hardness !== Infinity && TYPE[id] !== LIQUID) this.ctx.setBlock(x, yy, z, 0); }
    }
    if (p.y < -20) b.hp = 0;
  }

  // ---------- AI ----------
  think(b, dt, world, players) {
    let near = null, nd = 1e9;
    for (const p of players) { const d = p.pos.distanceTo(b.pos); if (d < nd) { nd = d; near = p; } }
    const frozen = b.status.freeze || b.status.web || b.status.stun;
    if (b.state === 'intro') { b.t -= dt; if (Math.random() < dt * 10) this.vis('burst', [b.pos.x, b.pos.y, b.pos.z, [[0.5, 0.45, 0.4], [0.35, 0.3, 0.25]], 6, 4, { glow: false, grav: 10 }]); if (b.t <= 0) b.state = 'fight'; return; }
    if (!near || frozen) return;
    const tp = near.pos, dx = tp.x - b.pos.x, dz = tp.z - b.pos.z, hd = Math.hypot(dx, dz);
    const face = (k = 4) => { b.yaw += wrap(Math.atan2(dx, dz) - b.yaw) * Math.min(1, dt * k); };
    const walk = spd => { face(); b.vel.x += (Math.sin(b.yaw) * spd - b.vel.x) * Math.min(1, dt * 6); b.vel.z += (Math.cos(b.yaw) * spd - b.vel.z) * Math.min(1, dt * 6); };
    const stop = () => { b.vel.x *= 0.85; b.vel.z *= 0.85; };
    if (b.info.fly) { const ty = tp.y + (b.type === 'doom' ? (b.state === 'slamUp' ? 9 : 4.5) : 2.5) + Math.sin(b.age * 1.3) * 0.6; b.vel.y += (ty - b.pos.y) * dt * 3; }
    // Phase changes for Doom.
    if (b.type === 'doom') { const ph = b.hp > b.maxHp * 0.66 ? 1 : b.hp > b.maxHp * 0.33 ? 2 : 3; if (ph !== b.phase) { b.phase = ph; this.say(ph === 2 ? 'DOOM: "Enough! Now you face my true power!"' : 'DOOM: "The storm itself obeys DOOM!"'); this.vis('shell', [b.pos.x, b.pos.y + 1.4, b.pos.z, [0.25, 1, 0.4], 12, 0.8, 0.5]); this.ctx.shake(0.6); } }
    // Current attack: wind-up, then strike.
    if (b.atk) {
      b.atkT -= dt; stop(); face(6);
      if (b.atkT <= 0 && !b.atkDone) { b.atkDone = true; this.strike(b, b.atk, near, players, world); b.atkEnd = b.atkEndDur || 0.6; }
      if (b.atkDone) { b.atkEnd -= dt; if (b.atkEnd <= 0) { b.atk = null; b.cd = b.type === 'doom' ? [0, 2.2, 1.6, 1.1][b.phase] : b.boss ? 1.6 : 1.2; } }
      if (b.state === 'charge') { b.vel.x = Math.sin(b.yaw) * 13; b.vel.z = Math.cos(b.yaw) * 13; this.contact(b, players, 7, 18); b.chargeT -= dt; if (b.chargeT <= 0) b.state = 'fight'; }
      return;
    }
    b.cd -= dt;
    switch (b.type) {
      case 'golem':
        if (b.cd <= 0) { if (hd < 5) this.begin(b, 'slam', 1.0); else if (hd < 26 && Math.random() < 0.55) this.begin(b, 'boulder', 0.9); else if (hd < 22) this.begin(b, 'charge', 0.8); }
        if (hd > 3.5) walk(b.info.speed); else stop();
        break;
      case 'queen':
        if (b.cd <= 0) { const r = Math.random(); if (r < 0.35 && hd < 22) this.begin(b, 'spit', 0.6); else if (r < 0.65 && hd < 14) this.begin(b, 'pounce', 0.7); else this.begin(b, 'brood', 1.0); }
        if (hd > 2.5) walk(b.info.speed); else { stop(); this.contact(b, players, 3, 6, 1); }
        break;
      case 'spiderling':
        if (hd > 1.2) walk(b.info.speed); else { stop(); if (b.cd <= 0) { b.cd = 1; this.hurtPlayer(near, 1.5, b.pos); } }
        break;
      case 'doombot':
        if (hd > 10) walk(b.info.speed); else stop(); face();
        if (b.cd <= 0 && hd < 30) { b.cd = 2.5 + Math.random(); this.bolt(b, near, 2.5, 22); }
        break;
      case 'doom': {
        if (hd > 12) walk(b.info.speed); else if (hd < 6) { face(); b.vel.x -= Math.sin(b.yaw) * dt * 8; b.vel.z -= Math.cos(b.yaw) * dt * 8; } else stop();
        if (b.cd <= 0) {
          const r = Math.random(), ph = b.phase;
          if (ph >= 3 && r < 0.3) this.begin(b, 'rain', 1.2);
          else if (ph >= 2 && r < 0.5) this.begin(b, 'beam', 1.1);
          else if (ph >= 2 && r < 0.65) this.begin(b, 'slam', 1.0);
          else if (ph >= 2 && r < 0.75) this.begin(b, 'teleport', 0.5);
          else if (r < 0.88 || this.count('doombot') >= 3) this.begin(b, 'bolts', 0.7);
          else this.begin(b, 'bots', 0.9);
        }
        break;
      }
    }
  }
  count(type) { let n = 0; for (const b of this.list.values()) if (b.type === type && b.deadT < 0) n++; return n; }
  begin(b, atk, wind) {
    b.atk = atk; b.atkT = wind; b.atkDone = false; b.atkEndDur = 0.6; b.netAnim = { slam: 1, boulder: 2, charge: 3, spit: 4, pounce: 5, brood: 6, bolts: 7, beam: 8, rain: 9, teleport: 10, bots: 7 }[atk] || 0;
    // Telegraphs.
    const q = b.pos;
    if (atk === 'slam') this.vis('ring', [q.x, q.y + 0.2, q.z, [1, 0.3, 0.2], b.type === 'doom' ? 9 : 6.5, wind]);
    if (atk === 'beam') this.vis('burst', [q.x, q.y + 1.8, q.z, [0.25, 1, 0.4], 30, 1.5, { grav: 0, drag: 0, life: wind }]);
    if (atk === 'charge') playTone(60, 0.6, 'sawtooth', 0.12);
    if (atk === 'rain') this.say('DOOM raises his gauntlet to the sky...');
    if (atk === 'slam' && b.type === 'doom') { b.state = 'slamUp'; }
    playTone(b.type === 'queen' ? 900 : 90, 0.25, b.type === 'queen' ? 'square' : 'sawtooth', 0.06);
  }
  strike(b, atk, near, players, world) {
    const q = b.pos, tp = near.pos;
    switch (atk) {
      case 'slam': {
        const r = b.type === 'doom' ? 9 : 6.5;
        if (b.type === 'doom') { b.state = 'fight'; b.vel.y = -30; }
        this.vis('slam', [q.x, q.y, q.z, 1.3]); this.vis('ring', [q.x, q.y + 0.2, q.z, b.type === 'doom' ? [0.25, 1, 0.4] : [1, 0.6, 0.3], r + 3, 0.6]);
        this.ctx.shake(0.9); playTone(45, 0.8, 'sawtooth', 0.22); playSound('stone', 'dig');
        for (const p of players) { const d = p.pos.distanceTo(q); if (d < r) this.hurtPlayer(p, 7 * (1 - d / r / 2), q, 14); }
        break;
      }
      case 'boulder': {
        const o = V3(q.x, q.y + b.h + 0.6, q.z), t = V3(tp.x, tp.y + 0.8, tp.z), d = t.clone().sub(o); const dist = Math.hypot(d.x, d.z);
        const time = Math.max(0.6, dist / 22), v = V3(d.x / time, d.y / time + 7 * time, d.z / time);
        this.proj(b, 'rock', o, v, 14, [0.6, 0.55, 0.5], 6, 3, 2);
        playTone(80, 0.3, 'sawtooth', 0.12); break;
      }
      case 'charge': b.state = 'charge'; b.chargeT = 1.3; b.atkEndDur = 1.3; this.say('The Golem King charges!'); break;
      case 'spit': for (let i = -1; i <= 1; i++) { const o = V3(q.x, q.y + 1.2, q.z), d = V3(tp.x - o.x + i * 1.5, tp.y + 1 - o.y, tp.z - o.z).normalize(); this.proj(b, 'web', o, d.multiplyScalar(26), 3, [1, 1, 1], 2, 0, 0, true); } playTone(1500, 0.1, 'triangle', 0.06); break;
      case 'pounce': { const d = V3(tp.x - q.x, 0, tp.z - q.z), l = d.length() || 1; b.vel.set(d.x / l * 15, 12, d.z / l * 15); b.pounceHit = new Set(); b.state = 'pounce'; b.atkEndDur = 1; setTimeout(() => (b.state = 'fight'), 1000); playTone(700, 0.2, 'square', 0.08); break; }
      case 'brood': for (let i = 0; i < 3; i++) { if (this.count('spiderling') >= 6) break; const s = this.spawn('spiderling', q.x + rnd(1.5), q.y + 0.5, q.z + rnd(1.5)); s.state = 'fight'; s.vel.set(rnd(5), 6, rnd(5)); } this.vis('burst', [q.x, q.y + 1, q.z, [[0.25, 0.2, 0.3], [0.5, 0.2, 0.6]], 30, 4, { glow: false, grav: 6 }]); playTone(2000, 0.3, 'square', 0.03); break;
      case 'bolts': for (let i = 0; i < 3 + b.phase; i++) setTimeout(() => { if (b.deadT < 0) this.bolt(b, players[Math.floor(Math.random() * players.length)] || near, 4, 18, true); }, i * 160); this.vis('ring', [q.x, q.y + 1.6, q.z, [0.25, 1, 0.4], 2, 0.3]); break;
      case 'bots': for (let i = 0; i < 2; i++) { const s = this.spawn('doombot', q.x + rnd(3), q.y + 1, q.z + rnd(3)); s.state = 'fight'; this.vis('strike', [s.pos.x, s.pos.y, s.pos.z, [0.25, 1, 0.4]]); } this.say('DOOM: "Doombots! Destroy them!"'); break;
      case 'beam': {
        // Sweeping gauntlet beam: several ticks.
        b.atkEndDur = 1.4;
        for (let i = 0; i < 7; i++) setTimeout(() => {
          if (b.deadT >= 0) return;
          const o = V3(b.pos.x, b.pos.y + 1.9, b.pos.z), sweep = (i - 3) * 0.12, a = b.yaw + sweep, d = V3(Math.sin(a), (tp.y + 1 - o.y) / Math.max(4, b.pos.distanceTo(tp)), Math.cos(a)).normalize();
          const hit = world.raycast(o, d, 40), end = hit ? V3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5) : o.clone().addScaledVector(d, 40);
          this.vis('beam', [o.x, o.y, o.z, end.x, end.y, end.z, [0.25, 1, 0.4], 0.3, 0.2]); this.vis('beam', [o.x, o.y, o.z, end.x, end.y, end.z, [1, 1, 1], 0.1, 0.2]);
          this.vis('burst', [end.x, end.y, end.z, [0.25, 1, 0.4], 10, 4, { grav: 1, life: 0.4 }]);
          for (const p of players) { const c = p.pos.clone().add(V3(0, 1, 0)), t = Math.max(0, Math.min(40, c.clone().sub(o).dot(d))); if (o.clone().addScaledVector(d, t).distanceTo(c) < 1.4 && (!hit || t < hit.t + 1)) this.hurtPlayer(p, 3, o, 6); }
          if (hit && hit.id !== B.BEDROCK && BLOCKS[hit.id].hardness !== Infinity && Math.random() < 0.5) this.ctx.setBlock(hit.x, hit.y, hit.z, 0);
          playTone(150 + i * 10, 0.12, 'sawtooth', 0.06);
        }, i * 140);
        break;
      }
      case 'rain': {
        b.atkEndDur = 2.2;
        for (let i = 0; i < 12; i++) {
          const p = players[i % players.length] || near; const x = p.pos.x + rnd(7), z = p.pos.z + rnd(7);
          let y = p.pos.y; const h = world.raycast(V3(x, y + 15, z), V3(0, -1, 0), 40); if (h) y = h.y + 1;
          setTimeout(() => this.vis('ring', [x, y + 0.1, z, [0.25, 1, 0.4], 1.8, 0.7]), i * 120);
          setTimeout(() => { if (b.deadT >= 0) return; this.vis('strike', [x, y, z, [0.25, 1, 0.4]]); for (const pp of players) if (Math.hypot(pp.pos.x - x, pp.pos.z - z) < 2.4) this.hurtPlayer(pp, 6, V3(x, y, z), 8); }, i * 120 + 700);
        }
        break;
      }
      case 'teleport': {
        const a = Math.random() * Math.PI * 2, to = V3(tp.x + Math.cos(a) * 10, tp.y + 4, tp.z + Math.sin(a) * 10);
        this.vis('shell', [q.x, q.y + 1.3, q.z, [0.25, 1, 0.4], 3, 0.4, 0.6]); this.vis('burst', [q.x, q.y + 1.3, q.z, [0.25, 1, 0.4], 40, 4, { grav: 0 }]);
        b.pos.copy(to); b.target.copy(to);
        this.vis('shell', [to.x, to.y + 1.3, to.z, [0.25, 1, 0.4], 3, 0.4, 0.6]); playTone(300, 0.3, 'sine', 0.08); break;
      }
    }
    if (b.state === 'pounce') this.contact(b, players, 6, 10);
  }
  contact(b, players, dmg, knock, cd) {
    b.contactCD = (b.contactCD || 0) - 0.016;
    if (b.contactCD > 0) return;
    for (const p of players) if (p.pos.distanceTo(b.pos.clone().add(V3(0, b.h / 3, 0))) < b.w * 0.75 + 0.9) { this.hurtPlayer(p, dmg, b.pos, knock); b.contactCD = cd || 0.8; }
  }
  // A homing-ish green bolt / projectile that hurts players.
  bolt(b, p, dmg, speed, homing) {
    const o = V3(b.pos.x, b.pos.y + b.h * 0.75, b.pos.z), t = V3(p.pos.x, p.pos.y + 1, p.pos.z), d = t.sub(o).normalize();
    this.proj(b, 'orb', o, d.multiplyScalar(speed), 0, [0.25, 1, 0.4], dmg, 1.5, 0, false, homing ? p : null);
    playTone(500, 0.1, 'sawtooth', 0.04);
  }
  proj(b, shape, o, v, grav, col, dmg, aoe, blocks, web, homing) {
    const players = () => this.ctx.players();
    this.vis('proj', [shape, o.x, o.y, o.z, v.x, v.y, v.z, col, grav, v.length(), 0, 4]);
    // Host-only damage copy (invisible): checks distance to players each frame.
    this.fx.projectile({ pos: o.clone(), vel: v.clone(), grav, mesh: null, life: 4,
      trail: (fx, pr, dt) => {
        if (homing && homing.pos) { const want = V3(homing.pos.x, homing.pos.y + 1, homing.pos.z).sub(pr.pos).normalize().multiplyScalar(pr.vel.length()); pr.vel.lerp(want, Math.min(1, dt * 1.6)); }
        for (const p of players()) if (p.pos.clone().add(V3(0, 0.9, 0)).distanceTo(pr.pos) < 1.1) { pr.life = 0; pr.hitPlayer = p; }
      },
      onHit: (hit, pr) => {
        const P = pr.pos;
        if (shape === 'rock') { this.vis('slam', [P.x, P.y, P.z, 0.6]); this.ctx.shake(0.3); }
        for (const p of players()) { const d = p.pos.clone().add(V3(0, 0.9, 0)).distanceTo(P); if (d < Math.max(1.3, aoe)) { this.hurtPlayer(p, dmg, P, 6); if (web) this.ctx.webPlayer(p); } }
        if (blocks && hit) { const w = this.ctx.world(); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { if (Math.random() < 0.35) continue; const x = Math.floor(P.x) + dx, y = Math.floor(P.y) + dy, z = Math.floor(P.z) + dz, id = w.getBlock(x, y, z); if (id && id !== B.BEDROCK && BLOCKS[id].hardness !== Infinity && TYPE[id] !== LIQUID) this.ctx.setBlock(x, y, z, 0); } }
        if (web && hit && !pr.hitPlayer) { const w = this.ctx.world(); const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz; if (!w.getBlock(x, y, z)) this.ctx.setBlock(x, y, z, B.WEB); }
      } });
  }
  hurtPlayer(p, n, from, knock = 6) { this.ctx.hurtPlayer(p, n, from, knock); }

  // ---------- damage ----------
  hurt(b, dmg, from, knock = 4) {
    if (b.deadT >= 0 || b.state === 'intro') return;
    b.hp -= dmg; b.hurtT = 0.25;
    if (from && knock) { const dx = b.pos.x - from.x, dz = b.pos.z - from.z, l = Math.hypot(dx, dz) || 1, k = b.boss ? 0.15 : 0.8; b.vel.x += dx / l * knock * k; b.vel.z += dz / l * knock * k; }
    if (Math.random() < 0.3) playTone(b.type === 'queen' ? 700 : 110, 0.12, 'sawtooth', 0.06);
    if (b.hp <= 0) this.kill(b);
  }
  setStatus(b, s, t) { b.status[s] = Math.max(b.status[s] || 0, t * (b.boss ? 0.35 : 1)); }
  kill(b) {
    b.deadT = 0; b.atk = null;
    const q = b.pos;
    if (b.boss) {
      this.vis('shell', [q.x, q.y + 1.5, q.z, [1, 1, 1], 14, 1.2, 0.5]); this.vis('explode', [q.x, q.y + 1.5, q.z, b.type === 'doom' ? [0.25, 1, 0.4] : [1, 0.6, 0.2]]);
      this.ctx.shake(1.2);
      this.say({ golem: 'The Golem King crumbles to rubble!', queen: 'The Hive Queen is slain!', doom: 'DOOM: "This... is not... the end... DOOM is ETERNAL!"' }[b.type]);
      const drop = (id, n) => this.ctx.drop(id, n, q.x, q.y + 1, q.z);
      drop(b.info.drop, 1); drop(B.DIAMOND_ORE, b.type === 'doom' ? 6 : 3); drop(B.GOLD_BLOCK, b.type === 'doom' ? 3 : 1);
      // Minions go down with their master.
      for (const o of this.list.values()) if (!o.boss && o.deadT < 0 && ((b.type === 'queen' && o.type === 'spiderling') || (b.type === 'doom' && o.type === 'doombot'))) this.kill(o);
      this.ctx.bossDefeated(b.type);
    } else this.vis('burst', [q.x, q.y + 0.5, q.z, b.type === 'doombot' ? [[0.6, 0.65, 0.7], [0.25, 1, 0.4]] : [[0.3, 0.2, 0.35], [0.5, 0.1, 0.1]], 20, 4, { glow: false, grav: 9 }]);
  }
  dying(b, dt) {
    b.root.rotation.z = Math.min(1, b.deadT * 1.5) * (b.type === 'queen' || b.type === 'spiderling' ? Math.PI : Math.PI / 2);
    b.inner.position.y = -Math.min(1, b.deadT) * 0.4;
    if (b.boss && Math.random() < dt * 12) this.fx.burst(b.pos.x + rnd(1), b.pos.y + Math.random() * b.h, b.pos.z + rnd(1), [[1, 0.9, 0.6], [0.5, 0.45, 0.4]], 6, 4, { grav: 6, life: 0.6 });
  }

  // ---------- animation ----------
  animate(b, dt) {
    const P = b.P; b.root.position.copy(b.pos); b.root.rotation.set(0, b.yaw, 0);
    const spd = Math.hypot(b.vel.x, b.vel.z); b.anim += dt * (2 + spd * 1.2);
    for (const p of Object.values(P)) { p.rotation.set(0, 0, 0); p.position.copy(p.userData.rest); }
    const s = b.anim, a = Math.min(1, spd / 3), wind = b.atk && !b.atkDone ? 1 : 0, code = this.authority ? (b.atk ? b.netAnim : 0) : b.netAnim;
    const frozen = b.status.freeze ? [0.2, 0.45, 0.8] : b.status.web ? [0.5, 0.5, 0.5] : b.status.burn ? [0.6, 0.25, 0] : null;
    if (b.type === 'golem') {
      P.legL.rotation.x = Math.sin(s) * 0.5 * a; P.legR.rotation.x = -Math.sin(s) * 0.5 * a;
      P.armL.rotation.x = -Math.sin(s) * 0.4 * a; P.armR.rotation.x = Math.sin(s) * 0.4 * a;
      P.body.rotation.z = Math.sin(s) * 0.05 * a;
      if (code === 1) { const up = wind ? -2.6 : 0.4; P.armL.rotation.x = P.armR.rotation.x = up; }
      if (code === 2) { P.armR.rotation.x = wind ? -2.8 : -0.6; }
      if (code === 3) { P.body.rotation.x = 0.3; P.head.rotation.x = 0.3; }
    } else if (b.type === 'queen' || b.type === 'spiderling') {
      for (let i = 0; i < 4; i++) for (const sd of ['L', 'R']) { const leg = P['leg' + sd + i], ph = s * 2 + i * 1.6 + (sd === 'L' ? 0 : Math.PI); leg.rotation.y = Math.sin(ph) * 0.35 * a + (i - 1.5) * 0.25 * (sd === 'L' ? -1 : 1); leg.rotation.z = (sd === 'L' ? 1 : -1) * (0.3 + Math.max(0, Math.cos(ph)) * 0.3 * a); }
      P.abdomen.rotation.x = Math.sin(b.age * 2) * 0.05;
      if (code === 4 || code === 6) P.body.rotation.x = wind ? -0.4 : 0.2;
      if (code === 5) P.body.rotation.x = wind ? 0.3 : -0.3;
    } else {
      // Doom / Doombots hover with a slow bob and a billowing cape.
      P.legL.rotation.x = 0.15; P.legR.rotation.x = 0.05 + Math.sin(b.age * 1.3) * 0.05;
      if (P.cape) P.cape.rotation.x = 0.2 + Math.sin(b.age * 3) * 0.08 + Math.min(0.5, spd * 0.1);
      P.armL.rotation.x = Math.sin(b.age * 1.1) * 0.08; P.armR.rotation.x = -Math.sin(b.age * 1.1) * 0.08;
      if (code === 7 || code === 8) { P.armL.rotation.x = -1.5; P.head.rotation.x = -0.1; }
      if (code === 9) { P.armL.rotation.x = -2.9; P.armR.rotation.x = -2.9; }
      if (code === 1) { P.armL.rotation.x = P.armR.rotation.x = wind ? -3 : 0.2; }
      if (b.type === 'doom' && Math.random() < dt * 8) this.fx.emit({ x: b.pos.x + rnd(0.3), y: b.pos.y + 0.1, z: b.pos.z + rnd(0.3), vx: 0, vy: -1.2, vz: 0, life: 0.4, color: [0.25, 1, 0.4], grav: 0, drag: 0, glow: true });
    }
    b.mat.emissive.setRGB(b.hurtT > 0 ? 0.7 : frozen ? frozen[0] : 0, b.hurtT > 0 ? 0.1 : frozen ? frozen[1] : 0, b.hurtT > 0 ? 0.1 : frozen ? frozen[2] : 0);
  }

  // ---------- picking ----------
  raycast(o, dir, maxD) {
    let best = null, bd = maxD;
    for (const m of this.list.values()) {
      if (m.deadT >= 0) continue;
      const hw = m.w / 2 + 0.1, min = [m.pos.x - hw, m.pos.y, m.pos.z - hw], max = [m.pos.x + hw, m.pos.y + m.h, m.pos.z + hw];
      let t0 = 0, t1 = bd; const oo = [o.x, o.y, o.z], dd = [dir.x, dir.y, dir.z]; let ok = true;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(dd[i]) < 1e-8) { if (oo[i] < min[i] || oo[i] > max[i]) { ok = false; break; } continue; }
        let a = (min[i] - oo[i]) / dd[i], c = (max[i] - oo[i]) / dd[i]; if (a > c) [a, c] = [c, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 < bd) { bd = t0; best = m; }
    }
    return best ? { mob: best, dist: bd } : null;
  }
  near(x, y, z, r) { const out = []; for (const m of this.list.values()) if (m.deadT < 0 && Math.hypot(m.pos.x - x, m.pos.y + m.h / 2 - y, m.pos.z - z) < r + m.w / 2) out.push(m); return out; }

  // ---------- network ----------
  snapshot() { return [...this.list.values()].map(b => [b.id, TYPES.indexOf(b.type), +b.pos.x.toFixed(2), +b.pos.y.toFixed(2), +b.pos.z.toFixed(2), +b.yaw.toFixed(2), Math.max(0, Math.round(b.hp)), b.atk ? b.netAnim : 0, b.deadT >= 0 ? 1 : 0, (b.status.freeze ? 1 : 0) | (b.status.web ? 2 : 0) | (b.status.burn ? 4 : 0) | (b.hurtT > 0 ? 8 : 0)]); }
  applySnapshot(list) {
    const seen = new Set();
    for (const [id, ti, x, y, z, yaw, hp, anim, dead, fl] of list) {
      seen.add(id);
      let b = this.list.get(id);
      if (!b) { b = this.spawn(TYPES[ti], x, y, z, id); b.state = 'fight'; }
      b.target.set(x, y, z); b.yaw = yaw; b.hp = hp; b.netAnim = anim;
      b.status = {}; if (fl & 1) b.status.freeze = 1; if (fl & 2) b.status.web = 1; if (fl & 4) b.status.burn = 1; if (fl & 8) b.hurtT = 0.2;
      if (dead && b.deadT < 0) b.deadT = 0;
    }
    for (const b of [...this.list.values()]) if (!seen.has(b.id) && b.deadT < 0) this.remove(b);
  }
}
