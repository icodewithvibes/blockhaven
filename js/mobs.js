// Animals: blocky original designs with procedural animation (walk cycles, grazing,
// pecking, hopping, ear/tail motion, breathing, hurt, death), AI, breeding, eggs, riding.
import * as THREE from '../vendor/three.module.min.js';
import { B, SOLID, BLOCKS, IS_LEAVES } from './blocks.js';
import { ITEMS, EGG, isItem } from './items.js';
import { playTone, playSound } from './audio.js';

const PXM = 1 / 16;
export const MOB_TYPES = ['hen', 'boar', 'yak', 'sheep', 'bunny'];
const GRASSES = new Set([B.GRASS, B.DRY_GRASS, B.LUSH_GRASS, B.SWAMP_GRASS]);
// How close a person can get before each animal starts to back off.
const WARY = { hen: 3, boar: 2.5, yak: 3.5, sheep: 4, bunny: 6 };
const WOOL_COLORS = [['#efefea', B.WOOL_WHITE], ['#2a2a2e', B.WOOL_BLACK], ['#e8c440', B.WOOL_YELLOW], ['#b8463c', B.WOOL_RED]];

// ---------- Model definitions (px units, facing +Z, origin at feet) ----------
const EYE = '#151515';
function defs(type, wool) {
  switch (type) {
    case 'hen': return {
      body: { p: [0, 5, 0], b: [[-3, 0, -4, 6, 5, 8, '#f2f0ea'], [-2, 2, -6, 4, 4, 2, '#e6e2d8']] },
      head: { p: [0, 8, 3], b: [[-2, 0, -1, 4, 5, 3, '#f6f4ee'], [-1, 2, 2, 2, 1, 2, '#f0a020'], [-0.5, 0.8, 2, 1, 1.2, 1, '#d0302a'], [-0.5, 5, -0.5, 1, 1.5, 2.5, '#d8302a'], [-2.1, 3, 0.4, 0.3, 1, 1, EYE], [1.8, 3, 0.4, 0.3, 1, 1, EYE]] },
      wingL: { p: [3, 9.5, 0], b: [[0, -4, -3, 1, 4, 6, '#e4e0d6']] },
      wingR: { p: [-3, 9.5, 0], b: [[-1, -4, -3, 1, 4, 6, '#e4e0d6']] },
      legL: { p: [1.2, 5, 0.5], b: [[-0.5, -5, -0.5, 1, 5, 1, '#e8a030'], [-1.2, -5, -1, 2.4, 0.6, 2.6, '#e8a030']] },
      legR: { p: [-1.2, 5, 0.5], b: [[-0.5, -5, -0.5, 1, 5, 1, '#e8a030'], [-1.2, -5, -1, 2.4, 0.6, 2.6, '#e8a030']] },
    };
    case 'boar': {
      const leg = { b: [[-1.5, -5, -1.5, 3, 5, 3, '#6e4630'], [-1.6, -5.1, -1.6, 3.2, 1.2, 3.2, '#2e1d10']] };
      return {
        body: { p: [0, 9, 0], b: [[-5, -4, -7, 10, 8, 14, '#8a5a3a'], [-1, 4, -6, 2, 1.2, 12, '#4a2e1a'], [-4.5, -4.2, -5, 9, 1, 10, '#a87858']] },
        head: { p: [0, 10, 7], b: [[-4, -4, 0, 8, 7, 6, '#946040'], [-2, -3, 6, 4, 3, 2, '#d89a88'], [-1.3, -2, 7.9, 0.8, 0.8, 0.3, '#3a2016'], [0.5, -2, 7.9, 0.8, 0.8, 0.3, '#3a2016'], [-3, -3.5, 5, 1, 2.4, 1, '#f4f0e0'], [2, -3.5, 5, 1, 2.4, 1, '#f4f0e0'], [-4.1, 0, 3.5, 0.3, 1, 1, EYE], [3.8, 0, 3.5, 0.3, 1, 1, EYE]] },
        earL: { p: [3, 13, 8], parent: 'head', rel: true, b: [[-1, 0, -0.5, 2, 2.5, 1, '#6a4028']] },
        earR: { p: [-3, 13, 8], parent: 'head', rel: true, b: [[-1, 0, -0.5, 2, 2.5, 1, '#6a4028']] },
        legFL: { p: [3, 5, 4.5], ...leg }, legFR: { p: [-3, 5, 4.5], ...leg }, legBL: { p: [3, 5, -4.5], ...leg }, legBR: { p: [-3, 5, -4.5], ...leg },
        tail: { p: [0, 11, -7], b: [[-0.5, -2.5, -1, 1, 2.5, 1, '#6a4028'], [-0.5, -3, -1.8, 1, 1, 1, '#6a4028']] },
      };
    }
    case 'yak': {
      const leg = { b: [[-2, -8, -2, 4, 8, 4, '#3a2c24'], [-2.1, -8.1, -2.1, 4.2, 1.5, 4.2, '#1e1712']] };
      return {
        body: { p: [0, 13, 0], b: [[-6, -5, -9, 12, 11, 18, '#4a3a30'], [-4, 6, -1, 8, 3, 8, '#3e3028'], [-6.5, -7, -8, 13, 3, 16, '#33271f']] },
        head: { p: [0, 15, 9], b: [[-4, -5, 0, 8, 8, 6, '#3e3028'], [-3, -5, 5, 6, 4, 2, '#2a201a'], [-7, 1, 1, 3, 2, 2, '#e6dcc4'], [-8, 2, 1, 1, 4, 2, '#e6dcc4'], [4, 1, 1, 3, 2, 2, '#e6dcc4'], [7, 2, 1, 1, 4, 2, '#e6dcc4'], [-4.1, 0, 3.5, 0.3, 1, 1, '#d8d0c0'], [3.8, 0, 3.5, 0.3, 1, 1, '#d8d0c0']] },
        legFL: { p: [4, 8, 6], ...leg }, legFR: { p: [-4, 8, 6], ...leg }, legBL: { p: [4, 8, -6], ...leg }, legBR: { p: [-4, 8, -6], ...leg },
        tail: { p: [0, 16, -9], b: [[-1, -7, -1, 2, 7, 1, '#2a201a']] },
      };
    }
    case 'sheep': {
      const leg = { b: [[-1.5, -7, -1.5, 3, 7, 3, '#3a3634']] };
      return {
        body: { p: [0, 11, 0], b: [[-4, -3, -6, 8, 7, 12, '#d8c0b0']] },
        wool: { p: [0, 11, 0], b: [[-5, -4, -7, 10, 9, 14, wool], [-3, 5, -5, 6, 1, 9, wool]] },
        head: { p: [0, 13, 6], b: [[-3, -4, 0, 6, 6, 6, '#3a3634'], [-3.5, 1, 0, 7, 2.6, 5, wool], [-3.1, -1, 3, 0.3, 1, 1.2, '#eeeeee'], [2.8, -1, 3, 0.3, 1, 1.2, '#eeeeee'], [-1, -4, 5.9, 2, 1, 0.3, '#d8a0a0']] },
        earL: { p: [3, 13, 8], parent: 'head', rel: true, b: [[0, -0.5, -1, 2.5, 1, 2, '#3a3634']] },
        earR: { p: [-3, 13, 8], parent: 'head', rel: true, b: [[-2.5, -0.5, -1, 2.5, 1, 2, '#3a3634']] },
        legFL: { p: [2.5, 7, 4.5], ...leg }, legFR: { p: [-2.5, 7, 4.5], ...leg }, legBL: { p: [2.5, 7, -4.5], ...leg }, legBR: { p: [-2.5, 7, -4.5], ...leg },
        tail: { p: [0, 12, -7], b: [[-1, -3, -1.5, 2, 3, 1.5, wool]] },
      };
    }
    case 'bunny': return {
      body: { p: [0, 3, 0], b: [[-3, 0, -4, 6, 5, 8, '#b89474'], [-2, 0.2, -2, 4, 1, 5, '#d8c4ac']] },
      head: { p: [0, 6.5, 4], b: [[-2.5, -1, 0, 5, 5, 4, '#c09c7c'], [-0.5, 1, 3.9, 1, 1, 0.6, '#e090a0'], [-2.6, 2, 1.5, 0.3, 1.2, 1.2, EYE], [2.3, 2, 1.5, 0.3, 1.2, 1.2, EYE], [-1.5, -1, 3, 3, 1, 1.2, '#e8dccc']] },
      earL: { p: [1.2, 10.5, 5.5], parent: 'head', rel: true, b: [[-0.75, 0, -0.5, 1.5, 5, 1, '#c09c7c'], [-0.4, 0.5, 0.45, 0.8, 4, 0.2, '#e8b0b8']] },
      earR: { p: [-1.2, 10.5, 5.5], parent: 'head', rel: true, b: [[-0.75, 0, -0.5, 1.5, 5, 1, '#c09c7c'], [-0.4, 0.5, 0.45, 0.8, 4, 0.2, '#e8b0b8']] },
      tail: { p: [0, 5, -4], b: [[-1.5, -1.5, -2, 3, 3, 2, '#ffffff']] },
      legBL: { p: [2.2, 2, -2.5], b: [[-1, -2, -2, 2, 2, 5, '#a88464']] },
      legBR: { p: [-2.2, 2, -2.5], b: [[-1, -2, -2, 2, 2, 5, '#a88464']] },
      legFL: { p: [1.5, 3, 2.5], b: [[-0.75, -3, -0.75, 1.5, 3, 1.5, '#a88464']] },
      legFR: { p: [-1.5, 3, 2.5], b: [[-0.75, -3, -0.75, 1.5, 3, 1.5, '#a88464']] },
    };
  }
}

export const MOB_INFO = {
  hen: { hp: 4, speed: 1.5, w: 0.45, h: 0.75, sound: [880, 0.09, 'square'] },
  boar: { hp: 10, speed: 2.0, w: 0.85, h: 0.9, ride: true, seat: 1.0, sound: [110, 0.25, 'sawtooth'] },
  yak: { hp: 14, speed: 1.6, w: 1.1, h: 1.45, ride: true, seat: 1.6, sound: [75, 0.5, 'sawtooth'] },
  sheep: { hp: 8, speed: 1.7, w: 0.85, h: 1.25, sound: [320, 0.35, 'square'] },
  bunny: { hp: 3, speed: 3.4, w: 0.45, h: 0.55, hop: true, sound: [1400, 0.05, 'sine'] },
};

const FACES = [
  [[1, 0, 0], [[1, 1, 1], [1, 0, 1], [1, 0, 0], [1, 1, 0]]], [[-1, 0, 0], [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]]],
  [[0, 1, 0], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]], [[0, -1, 0], [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]]],
  [[0, 0, 1], [[0, 1, 1], [0, 0, 1], [1, 0, 1], [1, 1, 1]]], [[0, 0, -1], [[1, 1, 0], [1, 0, 0], [0, 0, 0], [0, 1, 0]]],
];
const _col = new THREE.Color();
function partGeometry(boxes) {
  const pos = [], nor = [], col = [], idx = [];
  for (const [x, y, z, w, h, d, c] of boxes) {
    _col.set(c);
    for (const [n, corners] of FACES) {
      const b = pos.length / 3;
      for (const [cx, cy, cz] of corners) { pos.push(x + cx * w, y + cy * h, z + cz * d); nor.push(...n); col.push(_col.r, _col.g, _col.b); }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

const geoCache = new Map();
function buildModel(type, woolIdx) {
  const wool = WOOL_COLORS[woolIdx || 0][0];
  const d = defs(type, wool);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const root = new THREE.Group(), inner = new THREE.Group();
  inner.scale.setScalar(PXM); root.add(inner);
  const parts = {};
  for (const [name, def] of Object.entries(d)) {
    const key = type + name + (name === 'wool' || name === 'head' || name === 'tail' ? woolIdx : '');
    let geo = geoCache.get(key);
    if (!geo) { geo = partGeometry(def.b); geoCache.set(key, geo); }
    const pivot = new THREE.Group();
    pivot.add(new THREE.Mesh(geo, mat));
    parts[name] = pivot;
    pivot.userData.def = def;
  }
  for (const [name, def] of Object.entries(d)) {
    const pv = parts[name];
    if (def.parent) {
      const pp = d[def.parent].p;
      pv.position.set(def.p[0] - pp[0], def.p[1] - pp[1], def.p[2] - pp[2]);
      parts[def.parent].add(pv);
    } else { pv.position.set(...def.p); inner.add(pv); }
    pv.userData.rest = pv.position.clone();
  }
  return { root, inner, parts, mat };
}

// ---------- Mob ----------
let NEXT_ID = 1, HERD_ID = 1;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export class Mob {
  constructor(type, x, y, z, o = {}) {
    this.id = o.id ?? NEXT_ID++;
    if (this.id >= NEXT_ID) NEXT_ID = this.id + 1;
    this.type = type; this.info = MOB_INFO[type];
    this.woolIdx = o.woolIdx ?? (type === 'sheep' ? (Math.random() < 0.8 ? 0 : 1 + Math.floor(Math.random() * 3)) : 0);
    const m = buildModel(type, this.woolIdx);
    Object.assign(this, { root: m.root, inner: m.inner, parts: m.parts, mat: m.mat });
    this.pos = new THREE.Vector3(x, y, z); this.vel = new THREE.Vector3(); this.target = this.pos.clone();
    this.yaw = o.yaw ?? Math.random() * Math.PI * 2; this.headYaw = 0; this.headPitch = 0;
    this.hp = this.info.hp; this.baby = !!o.baby; this.growT = o.growT ?? (this.baby ? 180 : 0);
    this.sheared = !!o.sheared; this.state = 'idle'; this.timer = 1 + Math.random() * 3; this.goal = null;
    this.love = 0; this.loveCD = 0; this.eggT = 60 + Math.random() * 90; this.hurtT = 0; this.deadT = -1;
    this.onGround = false; this.rider = null; this.fleeFrom = null; this.lookAt = null; this.soundT = 5 + Math.random() * 15;
    // animation state
    this.phase = Math.random() * 10; this.amt = 0; this.age = Math.random() * 100; this.speedVis = 0;
    this.hop = 0; this.squash = 0; this.earT = 0; this.earL = 0; this.earR = 0; this.tailT = 0; this.wingFlap = 0; this.peckT = 0; this.spawnPop = o.pop ? 0 : 1;
    this.netState = 0; this.prevPos = this.pos.clone(); this.herd = o.herd || 0; this.status = {}; this.tame = false; this.zig = 0; this.sleepAmt = 0;
    this.applyLook();
  }
  get scale() { return this.baby ? 0.55 : 1; }
  get w() { return this.info.w * this.scale; }
  get h() { return this.info.h * this.scale; }
  applyLook() {
    if (this.parts.wool) this.parts.wool.visible = !this.sheared;
    if (this.parts.head) this.parts.head.scale.setScalar(this.baby ? 1.45 : 1);
  }
  dispose() { this.root.traverse(o => { if (o.isMesh) { /* geometry is cached/shared */ } }); this.mat.dispose(); }

  // ---------- physics ----------
  collides(world, x, y, z) {
    const hw = this.w / 2, h = this.h;
    for (let yy = Math.floor(y); yy <= Math.floor(y + h - 1e-3); yy++)
      for (let zz = Math.floor(z - hw); zz <= Math.floor(z + hw - 1e-3); zz++)
        for (let xx = Math.floor(x - hw); xx <= Math.floor(x + hw - 1e-3); xx++)
          if (world.isSolid(xx, yy, zz)) return true;
    return false;
  }
  physics(dt, world, wantX, wantZ, speed) {
    const p = this.pos, v = this.vel;
    const inWater = world.getBlock(Math.floor(p.x), Math.floor(p.y + 0.3), Math.floor(p.z)) === B.WATER;
    const k = Math.min(1, dt * (this.onGround ? 10 : inWater ? 4 : 2));
    v.x += (wantX * speed - v.x) * k; v.z += (wantZ * speed - v.z) * k;
    if (inWater) { v.y += 14 * dt; v.y = Math.min(v.y, 1.6); v.y *= 0.95; }
    else v.y -= 26 * dt;
    let blocked = false;
    const tryMove = (axis, amt) => {
      const old = p[axis]; p[axis] += amt;
      if (this.collides(world, p.x, p.y, p.z)) { p[axis] = old; return true; }
      return false;
    };
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) * dt / 0.3));
    this.onGround = false;
    for (let i = 0; i < steps; i++) {
      if (tryMove('x', v.x * dt / steps)) { blocked = true; v.x = 0; }
      if (tryMove('z', v.z * dt / steps)) { blocked = true; v.z = 0; }
      if (tryMove('y', v.y * dt / steps)) { if (v.y < 0) { this.onGround = true; p.y = Math.floor(p.y + 0.01); if (this.collides(world, p.x, p.y, p.z)) p.y += 1; } v.y = 0; }
    }
    if (!this.onGround && v.y === 0 && this.collides(world, p.x, p.y - 0.05, p.z)) this.onGround = true;
    if (blocked && this.onGround && (wantX || wantZ)) v.y = this.info.hop ? 7.5 : 7.2; // step up
    if (p.y < -30) this.deadT = 0.9;
    return blocked;
  }
  // Is it safe to walk toward (x,z)? Avoid water and big drops.
  safeAt(world, x, z) {
    const bx = Math.floor(x), bz = Math.floor(z);
    let y = Math.floor(this.pos.y);
    for (let d = 0; d < 4; d++) {
      const id = world.getBlock(bx, y - 1 - d, bz);
      if (id === B.WATER) return false;
      if (SOLID[id]) return true;
    }
    return false;
  }
}

// ---------- Manager ----------
export class MobManager {
  constructor(scene, ctx) {
    this.scene = scene; this.ctx = ctx; this.mobs = new Map(); this.drops = new Map(); this.hatching = [];
    this.spawnT = 2; this.netT = 0; this.authority = true; this.cap = 18; this.dropId = 1;
    this.eggGeo = new THREE.IcosahedronGeometry(0.22, 1).scale(1, 1.28, 1);
  }
  clear() { for (const m of this.mobs.values()) this.remove(m); for (const d of [...this.drops.values()]) this.removeDrop(d.id); for (const h of this.hatching) this.scene.remove(h.mesh); this.hatching = []; }

  add(m) { this.mobs.set(m.id, m); this.scene.add(m.root); return m; }
  remove(m) { this.scene.remove(m.root); m.dispose(); this.mobs.delete(m.id); }
  spawn(type, x, y, z, o = {}) { if (type === 'random') type = MOB_TYPES[Math.floor(Math.random() * MOB_TYPES.length)]; return this.add(new Mob(type, x, y, z, o)); }

  // ----- natural spawning (authority only) -----
  naturalSpawn(dt) {
    this.spawnT -= dt; if (this.spawnT > 0) return;
    const world = this.ctx.world(); const pl = this.ctx.players().map(q => q.pos || q);
    if (!world || !pl.length) return;
    let near = 0;
    for (const m of this.mobs.values()) if (!m.boss) for (const p of pl) if (m.pos.distanceTo(p) < 70) { near++; break; }
    // Fill an empty area quickly, then top up slowly.
    this.spawnT = near < this.cap / 2 ? 0.4 : 3;
    if (near >= this.cap) return;
    const p = pl[Math.floor(Math.random() * pl.length)];
    const a = Math.random() * Math.PI * 2, r = 14 + Math.random() * 34;
    const x = Math.floor(p.x + Math.cos(a) * r), z = Math.floor(p.z + Math.sin(a) * r);
    if (!world.isLoaded(x, z)) return;
    let y = 79; while (y > 1 && !world.getBlock(x, y, z)) y--;
    const top = world.getBlock(x, y, z);
    if (!GRASSES.has(top) && top !== B.SNOW && top !== B.SNOW_BLOCK) return;
    const pool = top === B.SNOW || top === B.SNOW_BLOCK ? ['yak', 'bunny', 'yak'] : top === B.DRY_GRASS ? ['yak', 'boar', 'bunny'] : top === B.LUSH_GRASS ? ['boar', 'hen', 'bunny'] : top === B.SWAMP_GRASS ? ['boar', 'hen'] : ['hen', 'boar', 'sheep', 'bunny', 'hen', 'sheep', 'yak', 'sheep'];
    const type = pool[Math.floor(Math.random() * pool.length)];
    const n = type === 'bunny' ? 1 + Math.floor(Math.random() * 2) : type === 'sheep' ? 3 + Math.floor(Math.random() * 3) : 2 + Math.floor(Math.random() * 3);
    const herd = type === 'bunny' ? 0 : HERD_ID++;
    for (let i = 0; i < n; i++) {
      const sx = x + 0.5 + (Math.random() - 0.5) * 3, sz = z + 0.5 + (Math.random() - 0.5) * 3;
      this.spawn(type, sx, y + 1.2, sz, { baby: Math.random() < 0.2, herd });
    }
  }

  // ----- AI -----
  // Behaviour modelled on the real animals: herds stay together and panic together, prey keeps a wary
  // distance from people, bunnies freeze before bolting in zigzags, hens scratch and dust-bathe,
  // boars root in the soil, and everyone beds down at night.
  think(m, dt, world, players) {
    const info = m.info;
    m.timer -= dt; m.loveCD = Math.max(0, m.loveCD - dt);
    if (m.love > 0) m.love -= dt;
    if (m.baby) { m.growT -= dt; if (m.growT <= 0) { m.baby = false; m.applyLook(); } }
    let near = null, nd = 1e9;
    for (const p of players) { const d = p.pos.distanceTo(m.pos); if (d < nd) { nd = d; near = p; } }
    m.lookAt = null;
    let wantX = 0, wantZ = 0, speed = info.speed * (m.baby ? 1.15 : 1);
    const goTo = (tx, tz, spd) => {
      const dx = tx - m.pos.x, dz = tz - m.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.6) return true;
      const ty = Math.atan2(dx, dz);
      m.yaw += wrap(ty - m.yaw) * Math.min(1, dt * (m.state === 'flee' ? 9 : 5));
      const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
      if (!m.safeAt(world, m.pos.x + fx * (m.w / 2 + 0.6), m.pos.z + fz * (m.w / 2 + 0.6)) && m.state !== 'flee') return true;
      wantX = fx; wantZ = fz; speed = spd;
      return false;
    };
    const ground = world.getBlock(Math.floor(m.pos.x), Math.floor(m.pos.y - 0.5), Math.floor(m.pos.z));
    const grassy = GRASSES.has(ground);
    const night = this.ctx.night ? this.ctx.night() : false;
    const food = near && IS_LEAVES(near.holding);
    // Herd centre (same type and herd id nearby).
    let hx = 0, hz = 0, hn = 0;
    if (m.herd) for (const o of this.mobs.values()) if (o !== m && o.herd === m.herd && o.deadT < 0) { hx += o.pos.x; hz += o.pos.z; hn++; }
    if (hn) { hx /= hn; hz /= hn; }
    const herdFar = hn && Math.hypot(hx - m.pos.x, hz - m.pos.z) > (m.type === 'sheep' ? 4.5 : 7);
    // People make prey nervous: a sprinting or close player who isn't offering food.
    const sprinting = near && near.speed > 5;
    const wary = WARY[m.type] * (sprinting ? 1.8 : 1);
    if (near && !food && nd < wary && m.state !== 'flee' && m.state !== 'love' && m.state !== 'follow' && m.state !== 'freeze' && !m.baby && !m.tame) {
      if (m.type === 'bunny') { m.state = 'freeze'; m.timer = 0.8 + Math.random() * 1.2; m.fleeFrom = near.pos.clone(); }
      else if (m.state === 'sleep') { if (nd < 2.5) { m.state = 'wary'; m.timer = 2; m.fleeFrom = near.pos.clone(); } }
      else { m.state = 'wary'; m.timer = 1.5 + Math.random(); m.fleeFrom = near.pos.clone(); }
    }
    if (food && nd < 8 && m.state !== 'flee' && m.state !== 'love') { m.state = 'follow'; m.tame = true; }
    switch (m.state) {
      case 'idle':
        if (near && nd < 7) m.lookAt = near;
        if (m.timer <= 0) {
          const r = Math.random();
          if (m.love > 0) { m.state = 'love'; m.timer = 10; }
          else if (night && r < 0.6) { m.state = 'sleep'; m.timer = 20 + Math.random() * 30; }
          else if (herdFar) { m.goal = [hx + (Math.random() - 0.5) * 3, hz + (Math.random() - 0.5) * 3]; m.state = 'wander'; m.timer = 8; }
          else if (r < 0.35) {
            const a = Math.random() * Math.PI * 2, d = 3 + Math.random() * 7;
            // Wander, but drift with the herd.
            let gx = m.pos.x + Math.cos(a) * d, gz = m.pos.z + Math.sin(a) * d;
            if (hn) { gx = gx * 0.6 + hx * 0.4; gz = gz * 0.6 + hz * 0.4; }
            m.goal = [gx, gz]; m.state = 'wander'; m.timer = 8;
          }
          else if (r < 0.7 && grassy && m.type !== 'hen' && m.type !== 'boar') { m.state = 'graze'; m.timer = 2.5 + Math.random() * 4; }
          else if (r < 0.75 && m.type === 'boar') { m.state = 'root'; m.timer = 3 + Math.random() * 3; }
          else if (r < 0.72 && m.type === 'hen') { m.state = (ground === B.SAND || ground === B.DIRT || Math.random() < 0.25) ? 'dust' : 'scratch'; m.timer = 2 + Math.random() * 3; }
          else { m.state = 'idle'; m.timer = 1.5 + Math.random() * 4; if (m.type === 'hen') m.peckT = 1.2; }
        }
        break;
      case 'wander':
        if (goTo(m.goal[0], m.goal[1], speed * (herdFar ? 1.3 : 1)) || m.timer <= 0) { m.state = 'idle'; m.timer = 1 + Math.random() * 3; }
        break;
      case 'graze': case 'scratch': case 'dust':
        if (m.state === 'scratch' && Math.random() < dt * 1.5) m.peckT = 0.6;
        if (m.timer <= 0) {
          m.state = 'idle'; m.timer = 1 + Math.random() * 2;
          if (m.type === 'sheep' && m.sheared && Math.random() < 0.5) {
            const bx = Math.floor(m.pos.x), by = Math.floor(m.pos.y - 0.5), bz = Math.floor(m.pos.z);
            if (GRASSES.has(world.getBlock(bx, by, bz))) this.ctx.setBlock(bx, by, bz, B.DIRT);
            m.sheared = false; m.applyLook();
          }
        }
        break;
      case 'root': // boars snuffle and dig at the ground as they move slowly
        if (m.timer > 1.5 && Math.random() < dt * 0.6) { const a = m.yaw + (Math.random() - 0.5); m.goal = [m.pos.x + Math.sin(a) * 1.5, m.pos.z + Math.cos(a) * 1.5]; }
        if (m.goal) goTo(m.goal[0], m.goal[1], speed * 0.35);
        if (m.timer <= 0) {
          m.state = 'idle'; m.timer = 1 + Math.random() * 2;
          const bx = Math.floor(m.pos.x + Math.sin(m.yaw) * 0.8), by = Math.floor(m.pos.y - 0.5), bz = Math.floor(m.pos.z + Math.cos(m.yaw) * 0.8);
          if (GRASSES.has(world.getBlock(bx, by, bz)) && Math.random() < 0.3) this.ctx.setBlock(bx, by, bz, B.DIRT);
        }
        break;
      case 'sleep':
        if (!night && m.timer > 3) m.timer = 1 + Math.random() * 3;
        if (m.timer <= 0) { m.state = 'idle'; m.timer = 1; }
        break;
      case 'freeze': // bunny: stock-still, ears up... then bolt
        m.lookAt = { pos: m.fleeFrom };
        if (m.timer <= 0) { m.state = 'flee'; m.timer = 2.5; m.zig = Math.random() * 6; }
        else if (near && nd < 2.2) { m.state = 'flee'; m.timer = 2.5; }
        break;
      case 'wary': { // calmly put some distance between us, glancing back
        const f = m.fleeFrom || m.pos;
        const ax = m.pos.x - f.x, az = m.pos.z - f.z, l = Math.hypot(ax, az) || 1;
        m.lookAt = near;
        if (l < wary + 2) goTo(m.pos.x + ax / l * 4, m.pos.z + az / l * 4, info.speed * (sprinting ? 1.6 : 0.9));
        if (m.timer <= 0) { m.state = 'idle'; m.timer = 0.5; if (near) m.fleeFrom = near.pos.clone(); if (near && nd < wary) { m.state = 'wary'; m.timer = 1; } }
        break;
      }
      case 'flee': {
        const f = m.fleeFrom || m.pos;
        let ax = m.pos.x - f.x, az = m.pos.z - f.z; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l;
        if (m.type === 'bunny' || m.type === 'hen') { // zigzag escape
          m.zig = (m.zig || 0) + dt * 5; const s = Math.sign(Math.sin(m.zig)) * 0.8;
          const px = -az, pz = ax; ax += px * s; az += pz * s;
        } else if (hn) { ax = ax * 0.7 + (hx - m.pos.x) * 0.05; az = az * 0.7 + (hz - m.pos.z) * 0.05; } // stampede together
        goTo(m.pos.x + ax * 5, m.pos.z + az * 5, info.speed * 2.3);
        if (m.timer <= 0) { m.state = 'wary'; m.timer = 2; }
        break;
      }
      case 'follow':
        if (!near || nd > 10 || !IS_LEAVES(near.holding)) { m.state = 'idle'; m.timer = 1; break; }
        m.lookAt = near;
        if (nd > 2.2) goTo(near.pos.x, near.pos.z, info.speed * 1.2);
        break;
      case 'love': {
        let mate = null, md = 1e9;
        for (const o of this.mobs.values()) if (o !== m && o.type === m.type && o.love > 0 && !o.baby && o.deadT < 0) { const d = o.pos.distanceTo(m.pos); if (d < md) { md = d; mate = o; } }
        if (m.love <= 0) { m.state = 'idle'; break; }
        if (mate && md < 10) {
          m.lookAt = { pos: mate.pos };
          if (md > 1.4) goTo(mate.pos.x, mate.pos.z, info.speed);
          else if (m.id < mate.id) {
            m.love = mate.love = 0; m.loveCD = mate.loveCD = 60; m.state = mate.state = 'idle';
            const x = (m.pos.x + mate.pos.x) / 2, y = Math.max(m.pos.y, mate.pos.y) + 0.2, z = (m.pos.z + mate.pos.z) / 2;
            if (m.type === 'hen') this.dropItem(EGG, 1, x, y + 0.3, z, true, { hatchType: 'hen' });
            else this.hatchAt(x, y, z, m.type, false);
          }
        } else if (m.timer <= 0) m.timer = 3;
        break;
      }
      default: m.state = 'idle';
    }
    // Babies stick close to an adult of their kind.
    if (m.baby && (m.state === 'idle' || m.state === 'wander') && hn && Math.hypot(hx - m.pos.x, hz - m.pos.z) > 3) goTo(hx, hz, speed * 1.1);
    if (m.type === 'hen' && !m.baby) { m.eggT -= dt; if (m.eggT <= 0) { m.eggT = 90 + Math.random() * 120; this.dropItem(EGG, 1, m.pos.x, m.pos.y + 0.25, m.pos.z, true); m.squash = 1; playTone(600, 0.08, 'square', 0.04); } }
    m.soundT -= dt;
    if (m.soundT <= 0 && m.state !== 'sleep') { m.soundT = 8 + Math.random() * 16; if (nd < 16) this.mobSound(m); }
    return { wantX, wantZ, speed };
  }

  mobSound(m) { const [f, d, t] = m.info.sound; playTone(f * (m.baby ? 1.6 : 1) * (0.9 + Math.random() * 0.2), d, t, 0.05); }

  update(dt, camPos) {
    const world = this.ctx.world(); if (!world) return;
    const players = this.ctx.players();
    if (this.authority) this.naturalSpawn(dt);
    for (const m of [...this.mobs.values()]) {
      if (m.deadT >= 0) { m.deadT += dt; if (m.deadT > 0.9) { this.ctx.fx().burst(m.pos.x, m.pos.y + m.h / 2, m.pos.z, [0.9, 0.9, 0.9], 14, 2, { glow: false, grav: -1, life: 0.6 }); this.remove(m); continue; } }
      else if (this.authority) {
        if (m.rider) {/* driven by rider */ }
        else if (world.isLoaded(m.pos.x, m.pos.z)) {
          for (const k in m.status) { m.status[k] -= dt; if (m.status[k] <= 0) delete m.status[k]; }
          if (m.status.burn && Math.random() < dt) this.hurt(m, 1, null, 0);
          const held = m.status.freeze || m.status.web || m.status.stun;
          const ai = held ? { wantX: 0, wantZ: 0, speed: 0 } : this.think(m, dt, world, players);
          m.physics(dt, world, ai.wantX, ai.wantZ, ai.speed);
        }
        // despawn far away
        let far = true; for (const p of players) if (p.pos.distanceTo(m.pos) < 110) far = false;
        if (far) { this.remove(m); continue; }
      } else if (!m.rider || !m.riderLocal) {
        m.pos.lerp(m.target, Math.min(1, dt * 10));
      }
      m.hurtT = Math.max(0, m.hurtT - dt);
      this.animate(m, dt, camPos);
    }
    // hatching eggs
    for (let i = this.hatching.length - 1; i >= 0; i--) {
      const h = this.hatching[i]; h.t += dt;
      const fx = this.ctx.fx();
      const k = h.t / 1.8;
      const wob = Math.sin(h.t * (10 + h.t * 14)) * Math.min(0.6, h.t * 0.4);
      h.mesh.rotation.z = wob; h.mesh.position.y = h.y + 0.28 + Math.abs(Math.sin(h.t * 9)) * 0.04 * k;
      h.mesh.scale.setScalar(Math.min(1, h.t * 5) * (1 + (k > 0.85 ? (k - 0.85) * 1.6 : 0)));
      if (h.t > h.nextTick) { h.nextTick += 0.45 - k * 0.25; playTone(1200 + Math.random() * 400, 0.03, 'square', 0.04); fx.burst(h.x, h.y + 0.4, h.z, [1, 1, 0.8], 3, 1.2, { glow: true, grav: 0, life: 0.4 }); }
      if (h.t >= 1.8) {
        const col = new THREE.Color(h.c0), col2 = new THREE.Color(h.c1);
        fx.burst(h.x, h.y + 0.35, h.z, [[col.r, col.g, col.b], [col2.r, col2.g, col2.b]], 22, 3.5, { glow: false, grav: 12, life: 0.9 });
        fx.burst(h.x, h.y + 0.35, h.z, [1, 0.95, 0.6], 16, 2.5, { glow: true, grav: -1, life: 0.7 });
        fx.ring(h.x, h.y + 0.05, h.z, [1, 0.9, 0.5], 1.6, 0.45);
        playTone(500, 0.12, 'triangle', 0.08); playSound('glass', 'dig');
        this.scene.remove(h.mesh); h.mesh.material.dispose();
        this.hatching.splice(i, 1);
        if (this.authority) { const m = this.spawn(h.type, h.x, h.y + 0.1, h.z, { baby: h.baby, pop: true }); m.yaw = Math.random() * 6.28; m.squash = 1; }
      }
    }
    // drops
    for (const d of [...this.drops.values()]) this.updateDrop(d, dt, world);
  }

  // ----- animation -----
  animate(m, dt, camPos) {
    const P = m.parts, info = m.info;
    const moved = Math.hypot(m.pos.x - m.prevPos.x, m.pos.z - m.prevPos.z);
    const airborne = Math.abs(m.pos.y - m.prevPos.y) > 0.004;
    m.prevPos.copy(m.pos);
    const spd = moved / Math.max(dt, 1e-4);
    m.speedVis += (spd - m.speedVis) * Math.min(1, dt * 8);
    if (!this.authority && spd > 0.3) { const ty = Math.atan2(m.target.x - m.pos.x, m.target.z - m.pos.z); m.yaw += wrap(ty - m.yaw) * Math.min(1, dt * 8); }
    m.root.position.copy(m.pos);
    m.root.visible = !camPos || camPos.distanceTo(m.pos) < 72;
    if (!m.root.visible) return;
    m.root.rotation.set(0, m.yaw, 0);
    m.age += dt;
    const target = Math.min(1, m.speedVis / info.speed);
    m.amt += (target - m.amt) * Math.min(1, dt * 6);
    m.phase += dt * (4 + m.speedVis * 3.2) * (m.amt > 0.05 ? 1 : 0);
    const s = m.phase, a = m.amt;
    for (const p of Object.values(P)) { p.rotation.set(0, 0, 0); p.position.copy(p.userData.rest); }
    m.inner.position.y = 0;
    // spawn pop + squash
    m.spawnPop = Math.min(1, m.spawnPop + dt * 2.5);
    const pop = m.spawnPop < 1 ? 1 + Math.sin(m.spawnPop * Math.PI * 2.5) * (1 - m.spawnPop) * 0.5 : 1;
    m.squash = Math.max(0, m.squash - dt * 3);
    const breathe = 1 + Math.sin(m.age * 2.2) * 0.012;
    const sq = m.squash * 0.18;
    m.inner.scale.set(PXM * m.scale * pop * (1 + sq), PXM * m.scale * pop * breathe * (1 - sq), PXM * m.scale * pop * (1 + sq));
    // head look
    let hy = 0, hp = 0;
    if (m.lookAt && m.lookAt.pos) {
      const dx = m.lookAt.pos.x - m.pos.x, dz = m.lookAt.pos.z - m.pos.z;
      hy = Math.max(-1, Math.min(1, wrap(Math.atan2(dx, dz) - m.yaw)));
      hp = Math.max(-0.5, Math.min(0.5, -((m.lookAt.pos.y + 1.4) - (m.pos.y + m.h)) / Math.max(1, Math.hypot(dx, dz))));
    } else if (m.state === 'idle') { hy = Math.sin(m.age * 0.7 + m.id) * 0.5; hp = Math.sin(m.age * 0.4 + m.id * 2) * 0.15; }
    const grazing = m.state === 'graze' || m.netState === 2;
    if (grazing) { hp = 0.95 + Math.sin(m.age * 14) * 0.06; hy = Math.sin(m.age * 1.3) * 0.15; }
    m.headYaw += (hy - m.headYaw) * Math.min(1, dt * 5); m.headPitch += (hp - m.headPitch) * Math.min(1, dt * 6);
    if (P.head) { P.head.rotation.y = m.headYaw; P.head.rotation.x = m.headPitch; }
    if (m.state === 'freeze') m.headYaw *= 0.9;
    // ear twitches
    m.earT -= dt; if (m.earT <= 0) { m.earT = 1.5 + Math.random() * 4; (Math.random() < 0.5 ? (m.earL = 1) : (m.earR = 1)); }
    m.earL = Math.max(0, m.earL - dt * 4); m.earR = Math.max(0, m.earR - dt * 4);
    const tw = x => Math.sin(x * Math.PI * 3) * x;

    if (m.type === 'hen') {
      P.legL.rotation.x = Math.sin(s * 1.6) * 0.9 * a; P.legR.rotation.x = -Math.sin(s * 1.6) * 0.9 * a;
      P.body.rotation.z = Math.sin(s * 1.6) * 0.08 * a;                       // waddle
      P.head.position.z += Math.sin(s * 3.2) * 0.9 * a;                       // head bob
      m.peckT = Math.max(0, m.peckT - dt);
      if (m.peckT > 0) P.head.rotation.x = Math.max(0, Math.sin(m.peckT * 12)) * 1.1;
      const flap = airborne || m.state === 'flee' || m.hurtT > 0;
      m.wingFlap += ((flap ? 1 : 0) - m.wingFlap) * Math.min(1, dt * 8);
      const wf = Math.sin(m.age * 28) * 0.9 * m.wingFlap + 0.05;
      P.wingL.rotation.z = -wf; P.wingR.rotation.z = wf;
    } else if (m.type === 'bunny') {
      // Hop: cycle tied to phase while moving; squash on landing.
      const moving = a > 0.15;
      const hopPhase = (s * 0.5) % 1;
      const lift = moving ? Math.sin(hopPhase * Math.PI) : 0;
      m.inner.position.y = lift * 0.45 * m.scale;
      P.body.rotation.x = moving ? (hopPhase < 0.5 ? -0.35 : 0.25) * lift : 0;
      P.legBL.rotation.x = P.legBR.rotation.x = moving ? (hopPhase < 0.5 ? 1.0 : -0.2) * lift : 0;
      P.legFL.rotation.x = P.legFR.rotation.x = moving ? (hopPhase < 0.5 ? -0.8 : 0.6) * lift : 0;
      if (moving && hopPhase > 0.92 && !m._landed) { m.squash = 0.6; m._landed = true; } if (hopPhase < 0.5) m._landed = false;
      P.earL.rotation.x = P.earR.rotation.x = moving ? 0.5 * lift + 0.2 : -0.05;
      P.earL.rotation.z = -0.12 - tw(m.earL) * 0.4; P.earR.rotation.z = 0.12 + tw(m.earR) * 0.4;
      P.head.position.y += Math.sin(m.age * 18) * 0.08 * (moving || m.state === 'freeze' || m.state === 'sleep' ? 0 : 1);  // nose wiggle
      P.tail.rotation.x = Math.sin(m.age * 6) * 0.1;
    } else {
      // Quadruped diagonal gait.
      const legAmp = (m.type === 'yak' ? 0.6 : 0.75) * a;
      P.legFL.rotation.x = Math.sin(s) * legAmp; P.legBR.rotation.x = Math.sin(s) * legAmp;
      P.legFR.rotation.x = -Math.sin(s) * legAmp; P.legBL.rotation.x = -Math.sin(s) * legAmp;
      P.body.position.y += Math.abs(Math.sin(s)) * 0.45 * a;
      P.body.rotation.z = Math.sin(s) * 0.03 * a;
      if (P.wool) { P.wool.position.y = P.body.position.y; P.wool.rotation.z = P.body.rotation.z; }
      P.head.position.y += Math.abs(Math.sin(s)) * 0.35 * a;
      m.tailT += dt * (m.state === 'love' ? 14 : 3);
      if (P.tail) { P.tail.rotation.z = Math.sin(m.tailT) * (m.type === 'yak' ? 0.25 : 0.4); P.tail.rotation.x = m.type === 'boar' ? 0.3 : 0.1; }
      if (P.earL) { P.earL.rotation.z = tw(m.earL) * 0.6; P.earR.rotation.z = -tw(m.earR) * 0.6; }
      if (m.rider) { P.legFL.rotation.x *= 1.3; P.legBR.rotation.x *= 1.3; P.legFR.rotation.x *= 1.3; P.legBL.rotation.x *= 1.3; }
    }
    // Behaviour poses: sleeping, rooting, freezing, scratching, dust-bathing.
    const st = m.state;
    m.sleepAmt += ((st === 'sleep' ? 1 : 0) - m.sleepAmt) * Math.min(1, dt * 2);
    if (m.sleepAmt > 0.01) {
      const k = m.sleepAmt;
      m.inner.position.y = -({ yak: 0.5, boar: 0.32, sheep: 0.4, hen: 0.22, bunny: 0.1 }[m.type]) * k * m.scale;
      for (const n of ['legFL', 'legFR', 'legL', 'legR']) if (P[n]) P[n].rotation.x = 1.45 * k;
      for (const n of ['legBL', 'legBR']) if (P[n]) P[n].rotation.x = (m.type === 'bunny' ? 0 : -1.45) * k;
      if (P.head) { P.head.rotation.x = 0.55 * k + Math.sin(m.age * 1.1) * 0.03; P.head.rotation.y = 0.5 * k * (m.id % 2 ? 1 : -1); }
      if (P.earL && m.type === 'bunny') { P.earL.rotation.x = P.earR.rotation.x = -1.2 * k; }
      if (P.wingL) { P.wingL.rotation.z = -0.15 * k; P.wingR.rotation.z = 0.15 * k; }
      m.inner.scale.y *= 1 + Math.sin(m.age * 1.3) * 0.025 * k; // slow sleepy breaths
      if (Math.random() < dt * 0.25) this.ctx.fx().emit({ x: m.pos.x, y: m.pos.y + m.h + 0.1, z: m.pos.z, vx: 0.1, vy: 0.35, vz: 0, life: 1.6, color: [0.85, 0.9, 1], grav: 0, drag: 0, glow: false, size: 0.08 });
    }
    if (st === 'root' && P.head) { P.head.rotation.x = 0.85 + Math.sin(m.age * 15) * 0.12; P.head.rotation.y = Math.sin(m.age * 2.3) * 0.35; if (Math.random() < dt * 4) this.ctx.fx().burst(m.pos.x + Math.sin(m.yaw) * 0.8, m.pos.y + 0.1, m.pos.z + Math.cos(m.yaw) * 0.8, [0.45, 0.32, 0.2], 2, 1.2, { glow: false, grav: 9, life: 0.4 }); }
    if (st === 'freeze') { if (P.earL) { P.earL.rotation.x = P.earR.rotation.x = -0.12; P.earL.rotation.z = -0.05; P.earR.rotation.z = 0.05; } m.inner.position.y = 0.03; if (P.body) P.body.rotation.x = -0.25; }
    if (st === 'scratch' && P.legL) { const k = Math.max(0, Math.sin(m.age * 11)); P.legL.rotation.x = -k * 1.1; P.legR.rotation.x = -Math.max(0, Math.sin(m.age * 11 + Math.PI)) * 1.1; if (k > 0.95 && Math.random() < 0.3) this.ctx.fx().burst(m.pos.x - Math.sin(m.yaw) * 0.3, m.pos.y + 0.05, m.pos.z - Math.cos(m.yaw) * 0.3, [0.5, 0.38, 0.25], 2, 1, { glow: false, grav: 9, life: 0.35 }); }
    if (st === 'dust' && P.body) {
      m.inner.position.y = -0.2 * m.scale; P.legL.rotation.x = P.legR.rotation.x = 1.4;
      P.body.rotation.z = Math.sin(m.age * 26) * 0.18; P.wingL.rotation.z = -0.5 - Math.sin(m.age * 30) * 0.4; P.wingR.rotation.z = 0.5 + Math.sin(m.age * 30) * 0.4;
      if (Math.random() < dt * 8) this.ctx.fx().burst(m.pos.x, m.pos.y + 0.1, m.pos.z, [0.72, 0.6, 0.42], 2, 1.4, { glow: false, grav: 3, life: 0.6 });
    }
    // Love hearts
    if ((m.love > 0 || m.netState === 4) && Math.random() < dt * 3) this.ctx.fx().emit({ x: m.pos.x + (Math.random() - 0.5) * 0.6, y: m.pos.y + m.h + 0.2, z: m.pos.z + (Math.random() - 0.5) * 0.6, vx: 0, vy: 0.8, vz: 0, life: 1, color: [1, 0.3, 0.5], grav: 0, drag: 0, glow: true });
    // Hurt flash & death tip-over
    const st2 = m.status || {};
    if (m.hurtT > 0) m.mat.emissive.setRGB(0.6, 0, 0);
    else if (st2.freeze) m.mat.emissive.setRGB(0.15, 0.4, 0.75);
    else if (st2.web) m.mat.emissive.setRGB(0.45, 0.45, 0.45);
    else if (st2.burn) m.mat.emissive.setRGB(0.5, 0.2, 0);
    else m.mat.emissive.setRGB(0, 0, 0);
    if (st2.burn && Math.random() < dt * 20) this.ctx.fx().emit({ x: m.pos.x + (Math.random() - 0.5) * m.w, y: m.pos.y + Math.random() * m.h, z: m.pos.z + (Math.random() - 0.5) * m.w, vx: 0, vy: 1.5, vz: 0, life: 0.4, color: Math.random() < 0.5 ? [1, 0.5, 0.1] : [1, 0.85, 0.3], grav: -1, drag: 1, glow: true });
    if (st2.stun && Math.random() < dt * 6) this.ctx.fx().emit({ x: m.pos.x + Math.cos(m.age * 6) * 0.4, y: m.pos.y + m.h + 0.2, z: m.pos.z + Math.sin(m.age * 6) * 0.4, vx: 0, vy: 0, vz: 0, life: 0.3, color: [1, 1, 0.4], grav: 0, drag: 0, glow: true });
    if (m.deadT >= 0) { m.root.rotation.z = Math.min(1, m.deadT * 2.5) * Math.PI / 2; m.mat.emissive.setRGB(0.5, 0, 0); }
  }

  // ----- interactions (authority) -----
  hurt(m, dmg, from, knock = 4) {
    if (m.deadT >= 0) return;
    m.hp -= dmg; m.hurtT = 0.35;
    if (from) { const dx = m.pos.x - from.x, dz = m.pos.z - from.z, l = Math.hypot(dx, dz) || 1; m.vel.x += dx / l * knock; m.vel.z += dz / l * knock; m.vel.y = Math.min(8, 4 + knock * 0.4); }
    m.state = 'flee'; m.timer = 4; m.fleeFrom = from ? from.clone() : null; m.tame = false;
    // Panic spreads through the herd.
    for (const o of this.mobs.values()) if (o !== m && o.deadT < 0 && (o.herd && o.herd === m.herd || o.type === m.type) && o.pos.distanceTo(m.pos) < 12) { o.state = 'flee'; o.timer = 3 + Math.random() * 2; o.fleeFrom = m.fleeFrom || m.pos.clone(); }
    this.mobSound(m);
    if (m.rider) { this.ctx.dismount(m); }
    if (m.hp <= 0) {
      m.deadT = 0;
      if (m.type === 'hen' && Math.random() < 0.6) this.dropItem(EGG, 1, m.pos.x, m.pos.y + 0.3, m.pos.z, true);
      if (m.type === 'sheep' && !m.sheared) this.dropItem(WOOL_COLORS[m.woolIdx][1], 1, m.pos.x, m.pos.y + 0.5, m.pos.z, true);
    }
  }
  setStatus(m, s, t) { if (m.deadT >= 0) return; m.status[s] = Math.max(m.status[s] || 0, t); if (s === 'freeze' || s === 'web') { m.vel.x = m.vel.z = 0; } }
  pull(m, to) { const d = to.clone().sub(m.pos); const l = d.length() || 1; m.vel.set(d.x / l * Math.min(18, l * 2.2), 6, d.z / l * Math.min(18, l * 2.2)); }
  feed(m) {
    if (m.deadT >= 0) return false;
    if (m.baby) { m.growT -= 40; this.ctx.fx().burst(m.pos.x, m.pos.y + m.h, m.pos.z, [0.4, 1, 0.4], 8, 1.5, { grav: 0 }); return true; }
    if (m.loveCD > 0 || m.love > 0) return false;
    m.love = 30; m.state = 'love'; m.timer = 10;
    return true;
  }
  shear(m) {
    if (m.type !== 'sheep' || m.sheared || m.baby || m.deadT >= 0) return false;
    m.sheared = true; m.applyLook();
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) this.dropItem(WOOL_COLORS[m.woolIdx][1], 1, m.pos.x, m.pos.y + 0.8, m.pos.z, true);
    playSound('cloth', 'dig');
    return true;
  }

  // ----- eggs -----
  hatchAt(x, y, z, type, baby = true, colors) {
    if (type === 'random') type = MOB_TYPES[Math.floor(Math.random() * MOB_TYPES.length)];
    const it = colors || (ITEMS[Object.keys(ITEMS).find(k => ITEMS[k].mob === type)] || ITEMS[EGG]).colors;
    const mat = new THREE.MeshLambertMaterial({ color: it[0], emissive: new THREE.Color(it[1]).multiplyScalar(0.25) });
    const mesh = new THREE.Mesh(this.eggGeo, mat);
    mesh.position.set(x, y + 0.28, z); mesh.scale.setScalar(0.01);
    this.scene.add(mesh);
    this.hatching.push({ mesh, x, y, z, type, baby, t: 0, nextTick: 0.2, c0: it[0], c1: it[1] });
    this.ctx.fx().ring(x, y + 0.05, z, [0.9, 0.8, 1], 1.2, 0.4);
    if (this.authority) this.ctx.netFx({ k: 'hatch', a: [x, y, z, type, baby ? 1 : 0] });
  }

  // ----- item drops -----
  dropItem(item, count, x, y, z, broadcast, extra) {
    const id = (this.ctx.myIdTag() + '-' + this.dropId++);
    const v = [(Math.random() - 0.5) * 2, 3, (Math.random() - 0.5) * 2];
    this.createDrop(id, item, count, x, y, z, v, extra);
    if (broadcast) this.ctx.netDrop({ id, item, count, x, y, z, v, extra });
    return id;
  }
  createDrop(id, item, count, x, y, z, v, extra) {
    let mesh;
    if (isItem(item)) mesh = new THREE.Mesh(this.eggGeo, new THREE.MeshLambertMaterial({ color: ITEMS[item].colors[0] }));
    else { mesh = this.ctx.blockMesh(item); mesh.scale.setScalar(0.25); }
    if (isItem(item)) mesh.scale.setScalar(0.7);
    mesh.position.set(x, y, z); this.scene.add(mesh);
    this.drops.set(id, { id, item, count, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(...v), mesh, age: 0, extra: extra || null, grounded: false });
  }
  removeDrop(id) { const d = this.drops.get(id); if (!d) return; this.scene.remove(d.mesh); if (isItem(d.item)) d.mesh.material.dispose(); else d.mesh.geometry.dispose(); this.drops.delete(id); }
  updateDrop(d, dt, world) {
    d.age += dt;
    if (!d.grounded) {
      d.vel.y -= 18 * dt; d.pos.addScaledVector(d.vel, dt);
      if (world.isSolid(Math.floor(d.pos.x), Math.floor(d.pos.y - 0.15), Math.floor(d.pos.z))) { d.pos.y = Math.floor(d.pos.y - 0.15) + 1.15; d.vel.set(0, 0, 0); d.grounded = true; }
    }
    d.mesh.position.set(d.pos.x, d.pos.y + Math.sin(d.age * 3) * 0.06, d.pos.z);
    d.mesh.rotation.y += dt * 1.8;
    // Hatching eggs laid by breeding hens.
    if (d.extra && d.extra.hatchType && d.age > 4 && this.authority) { this.hatchAt(d.pos.x, d.pos.y - 0.15, d.pos.z, d.extra.hatchType, true); this.removeDrop(d.id); this.ctx.netPickup(d.id); return; }
    if (d.age > 300) { this.removeDrop(d.id); return; }
    const me = this.ctx.localPos();
    if (d.age > 0.6 && me && Math.abs(me.x - d.pos.x) < 1.3 && Math.abs(me.z - d.pos.z) < 1.3 && d.pos.y > me.y - 0.6 && d.pos.y < me.y + 2) {
      if (this.ctx.give(d.item, d.count)) { this.removeDrop(d.id); this.ctx.netPickup(d.id); playTone(900 + Math.random() * 300, 0.05, 'sine', 0.06); }
    }
  }

  // Ray vs mob boxes.
  raycast(o, dir, maxD) {
    let best = null, bd = maxD;
    for (const m of this.mobs.values()) {
      if (m.deadT >= 0) continue;
      const hw = m.w / 2 + 0.05;
      const min = [m.pos.x - hw, m.pos.y, m.pos.z - hw], max = [m.pos.x + hw, m.pos.y + m.h, m.pos.z + hw];
      let t0 = 0, t1 = bd; const oo = [o.x, o.y, o.z], dd = [dir.x, dir.y, dir.z]; let ok = true;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(dd[i]) < 1e-8) { if (oo[i] < min[i] || oo[i] > max[i]) { ok = false; break; } continue; }
        let a = (min[i] - oo[i]) / dd[i], b = (max[i] - oo[i]) / dd[i]; if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 < bd) { bd = t0; best = m; }
    }
    return best ? { mob: best, dist: bd } : null;
  }

  // ----- network snapshot -----
  stateCode(m) { return m.deadT >= 0 ? 5 : m.state === 'graze' ? 2 : m.state === 'flee' ? 3 : m.love > 0 ? 4 : m.state === 'sleep' ? 6 : m.state === 'root' || m.state === 'scratch' ? 7 : m.state === 'freeze' ? 8 : m.state === 'dust' ? 9 : 0; }
  snapshot() {
    const out = [];
    for (const m of this.mobs.values()) out.push([m.id, MOB_TYPES.indexOf(m.type), +m.pos.x.toFixed(2), +m.pos.y.toFixed(2), +m.pos.z.toFixed(2), +m.yaw.toFixed(2), this.stateCode(m), (m.baby ? 1 : 0) | (m.sheared ? 2 : 0) | (m.hurtT > 0 ? 4 : 0) | (m.status.freeze ? 8 : 0) | (m.status.web ? 16 : 0) | (m.status.burn ? 32 : 0) | (m.status.stun ? 64 : 0), m.woolIdx, m.rider || 0]);
    return out;
  }
  applySnapshot(list, myId) {
    const seen = new Set();
    for (const [id, ti, x, y, z, yaw, st, fl, wool, rider] of list) {
      seen.add(id);
      let m = this.mobs.get(id);
      if (!m) { m = this.add(new Mob(MOB_TYPES[ti], x, y, z, { id, woolIdx: wool, baby: !!(fl & 1), sheared: !!(fl & 2), yaw })); }
      if (m.riderLocal) continue;
      m.target.set(x, y, z);
      if (Math.abs(wrap(yaw - m.yaw)) > 0.01 && m.speedVis < 0.3) m.yaw += wrap(yaw - m.yaw) * 0.5;
      m.netState = st; m.state = ['idle', 'idle', 'graze', 'flee', 'idle', 'idle', 'sleep', m.type === 'boar' ? 'root' : 'scratch', 'freeze', 'dust'][st] || 'idle';
      if (st === 5 && m.deadT < 0) m.deadT = 0;
      if ((fl & 4) && m.hurtT <= 0) m.hurtT = 0.3;
      m.status = {}; if (fl & 8) m.status.freeze = 1; if (fl & 16) m.status.web = 1; if (fl & 32) m.status.burn = 1; if (fl & 64) m.status.stun = 1;
      const baby = !!(fl & 1), sh = !!(fl & 2);
      if (baby !== m.baby || sh !== m.sheared) { m.baby = baby; m.sheared = sh; m.applyLook(); }
      m.rider = rider || null;
    }
    for (const m of [...this.mobs.values()]) if (!seen.has(m.id) && m.deadT < 0 && !m.riderLocal) this.remove(m);
  }

  serialize() { return [...this.mobs.values()].filter(m => m.deadT < 0).map(m => ({ t: m.type, x: m.pos.x, y: m.pos.y, z: m.pos.z, b: m.baby, s: m.sheared, w: m.woolIdx, g: m.growT })); }
  load(arr) { for (const o of arr || []) this.spawn(o.t, o.x, o.y, o.z, { baby: o.b, sheared: o.s, woolIdx: o.w, growT: o.g }); }
}
