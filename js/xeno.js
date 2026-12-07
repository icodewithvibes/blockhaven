// Wild aliens: every world beyond Earth has its own species, each with its own look, habits and way of
// attacking. They live only here (not in the MobManager): main.js routes hits on them through powerCtx
// (m.xeno), the way it does for UFO crews. Meshes are plain coloured boxes, built once per creature.
import * as THREE from '../vendor/three.module.min.js';
import { B } from './blocks.js';
import { IT } from './items.js';
import { PLANETS, POOL_Y, emberPool } from './space.js';

// n: how many live around you; drops: [id, count, chance].
export const SPECIES = {
  moon: { name: 'Dusthopper', n: 7, hp: 10, w: 0.9, h: 1.1, about: 'One-eyed hoppers that bound about in huge low-gravity arcs. Get too close (or hit one) and it body-slams you.', drops: [[IT.MOON_CHEESE, 1, 0.5], [B.CRYSTAL, 1, 0.25]] },
  rubra: { name: 'Rustback', n: 6, hp: 16, w: 1.1, h: 0.8, about: 'Six-legged crawlers that hide under the sand with only the tail tip showing, then burst out and sting. The venom keeps hurting for a few seconds.', drops: [[IT.IRON_INGOT, 1, 0.6], [B.GOLD_ORE, 1, 0.15]] },
  amora: { name: 'Bloomjelly', n: 8, hp: 8, w: 0.9, h: 1.3, about: 'Gentle floating flowers that drift after you, humming. Hit one and it bursts with pollen that blasts you away, and the rest flee.', drops: [[B.FLOWER_RED, 2, 0.8], [IT.SPACE_SNACK, 1, 0.3]] },
  rick: { name: 'Scrapmite', n: 7, hp: 6, w: 0.6, h: 0.7, about: 'Little junk robots that zip about in gangs, circle you, and zap you with sparks from a few blocks away.', drops: [[IT.IRON_INGOT, 1, 0.5], [IT.ROCKET_FUEL, 1, 0.25]] },
  glacia: { name: 'Glimmerhorn', n: 5, hp: 18, w: 0.8, h: 2.8, about: 'Tall crystal stalkers on three stilt legs. They keep their distance and fire ice shards that slow you down. Rush them.', drops: [[B.PACKED_ICE, 2, 0.8], [IT.DIAMOND, 1, 0.2]] },
  verdant: { name: 'Lurkcap', n: 7, hp: 14, w: 1.1, h: 1.5, about: 'Look exactly like a big mushroom until you walk past. Then they stand up on stubby legs and spit clouds of stinging spores.', drops: [[B.MUSHROOM_RED, 2, 0.8], [B.GLOW, 1, 0.3]] },
  ember: { name: 'Magmaw', n: 6, hp: 20, w: 1.0, h: 0.9, about: 'Salamanders that swim in the magma pools, rear up and lob fireballs. Bite back hard up close.', drops: [[IT.COAL, 2, 0.8], [IT.GOLD_INGOT, 1, 0.3]] },
  velorum: { name: 'Skyray', n: 6, hp: 12, w: 2.2, h: 0.5, about: 'Manta-winged gliders that circle high over the islands and dive at you. Step aside at the last moment.', drops: [[B.CRYSTAL, 1, 0.5], [IT.STRING, 2, 0.5]] },
};

const GEO = new THREE.BoxGeometry(1, 1, 1), MATS = new Map();
function mat(c, e = 0, op = 1) {
  const k = c + '|' + e + '|' + op;
  if (!MATS.has(k)) MATS.set(k, new THREE.MeshLambertMaterial({ color: c, emissive: e ? c : 0x000000, emissiveIntensity: e, transparent: op < 1, opacity: op, depthWrite: op >= 1 }));
  return MATS.get(k);
}
function box(par, w, h, d, c, x, y, z, o = {}) {
  const m = new THREE.Mesh(GEO, mat(c, o.e || 0, o.op || 1)); m.scale.set(w, h, d); m.position.set(x, y, z);
  if (o.rx) m.rotation.x = o.rx; if (o.ry) m.rotation.y = o.ry; if (o.rz) m.rotation.z = o.rz;
  par.add(m); return m;
}
function piv(par, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); return g; }
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const ease = t => t * t * (3 - 2 * t);

// ---------- the models (all face +z) ----------
const BUILD = {
  moon(g, P) { // Dusthopper: a grey dumpling with one huge eye, big hind feet, stubby arms and a glowing feeler
    P.body = piv(g, 0, 0.55, 0);
    box(P.body, 0.86, 0.72, 0.8, 0x9a9aa4, 0, 0, 0); box(P.body, 0.7, 0.16, 0.66, 0xb8b8c2, 0, 0.42, 0);
    box(P.body, 0.5, 0.46, 0.08, 0xf4f4f0, 0, 0.06, 0.41); P.pupil = box(P.body, 0.2, 0.2, 0.05, 0x101018, 0, 0.06, 0.46);
    box(P.body, 0.54, 0.08, 0.1, 0x6a6a74, 0, 0.32, 0.41);
    const f = piv(P.body, 0, 0.42, -0.1); box(f, 0.05, 0.4, 0.05, 0x6a6a74, 0, 0.2, 0, { rx: -0.3 }); box(f, 0.12, 0.12, 0.12, 0x9affe0, 0, 0.42, -0.12, { e: 0.9 }); P.feeler = f;
    P.legL = piv(g, -0.3, 0.3, -0.05); box(P.legL, 0.24, 0.32, 0.5, 0x84848e, 0, -0.14, 0.08);
    P.legR = piv(g, 0.3, 0.3, -0.05); box(P.legR, 0.24, 0.32, 0.5, 0x84848e, 0, -0.14, 0.08);
    for (const s of [-1, 1]) box(P.body, 0.1, 0.24, 0.1, 0x84848e, s * 0.36, -0.18, 0.34);
  },
  rubra(g, P) { // Rustback: three plated segments, six legs, a curled segmented tail with a glowing stinger
    P.body = piv(g, 0, 0.38, 0);
    box(P.body, 0.7, 0.32, 0.5, 0x8a3a1a, 0, 0, 0.42); box(P.body, 0.8, 0.36, 0.5, 0x9a4420, 0, 0.02, -0.04); box(P.body, 0.66, 0.3, 0.44, 0x8a3a1a, 0, 0, -0.48);
    for (const z of [0.42, -0.04, -0.48]) box(P.body, 0.5, 0.06, 0.4, 0xc06030, 0, 0.19, z);
    for (const s of [-1, 1]) { box(P.body, 0.12, 0.12, 0.06, 0xffd040, s * 0.18, 0.08, 0.68, { e: 0.8 }); box(P.body, 0.12, 0.08, 0.36, 0x6a2a10, s * 0.3, -0.06, 0.78, { ry: s * 0.4 }); }
    P.legs = [];
    for (const z of [0.36, -0.04, -0.44]) for (const s of [-1, 1]) { const l = piv(P.body, s * 0.38, -0.04, z); box(l, 0.42, 0.08, 0.08, 0x5a2410, s * 0.2, 0, 0, { rz: s * -0.5 }); l.side = s; P.legs.push(l); }
    P.tail = []; let par = piv(P.body, 0, 0.12, -0.7);
    for (let i = 0; i < 4; i++) { box(par, 0.22 - i * 0.03, 0.2, 0.32, i % 2 ? 0x9a4420 : 0x8a3a1a, 0, 0.12, -0.1); par.rotation.x = -0.55; P.tail.push(par); par = piv(par, 0, 0.18, -0.22); }
    P.sting = box(par, 0.12, 0.3, 0.12, 0xffb020, 0, 0.12, 0.08, { e: 1, rx: 0.6 });
  },
  amora(g, P) { // Bloomjelly: a see-through petal bell over a glowing heart, petals that open and close, swaying tendrils
    P.body = piv(g, 0, 0.95, 0);
    box(P.body, 0.62, 0.42, 0.62, 0xffa8dc, 0, 0.05, 0, { op: 0.6 }); P.core = box(P.body, 0.26, 0.26, 0.26, 0xff4aa8, 0, 0.0, 0, { e: 1 });
    P.petals = [];
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, p = piv(P.body, Math.sin(a) * 0.26, 0.2, Math.cos(a) * 0.26); p.rotation.y = a; box(p, 0.34, 0.06, 0.4, i % 2 ? 0xff7ac8 : 0xffd0ea, 0, 0, 0.2); p.rotation.x = -0.5; P.petals.push(p); }
    P.tend = [];
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.3, t = piv(P.body, Math.sin(a) * 0.2, -0.18, Math.cos(a) * 0.2); box(t, 0.05, 0.6 + (i % 3) * 0.15, 0.05, 0xffc0e8, 0, -0.3, 0, { e: 0.3, op: 0.8 }); P.tend.push(t); }
  },
  rick(g, P) { // Scrapmite: a dented box on one fat wheel, mismatched panels, a red lens, claw arms and a sparking antenna
    P.wheel = piv(g, 0, 0.18, 0); box(P.wheel, 0.18, 0.36, 0.36, 0x2a2a2e, 0, 0, 0); box(P.wheel, 0.2, 0.12, 0.12, 0x8a8a90, 0, 0, 0);
    P.body = piv(g, 0, 0.52, 0);
    box(P.body, 0.5, 0.36, 0.44, 0x7a7a80, 0, 0, 0); box(P.body, 0.26, 0.2, 0.05, 0xa8582a, -0.1, 0.04, -0.23); box(P.body, 0.18, 0.3, 0.05, 0x5a6a5a, 0.24, 0, 0.1, { ry: Math.PI / 2 });
    box(P.body, 0.22, 0.22, 0.06, 0x2a2a2e, 0, 0.04, 0.23); P.lens = box(P.body, 0.12, 0.12, 0.05, 0xff3020, 0, 0.04, 0.27, { e: 1 });
    P.arms = [];
    for (const s of [-1, 1]) { const a = piv(P.body, s * 0.3, -0.02, 0.06); box(a, 0.06, 0.06, 0.3, 0x5a5a60, 0, 0, 0.14); box(a, 0.12, 0.05, 0.08, 0x8a8a90, s * -0.03, 0, 0.3); a.side = s; P.arms.push(a); }
    const an = piv(P.body, 0.12, 0.18, -0.08); box(an, 0.03, 0.32, 0.03, 0x9a9aa0, 0, 0.16, 0); P.spark = box(an, 0.1, 0.1, 0.1, 0x80d8ff, 0, 0.34, 0, { e: 1 }); P.ant = an;
  },
  glacia(g, P) { // Glimmerhorn: a crystal body high up on three thin stilt legs, a head with one long glowing horn, orbiting shards
    P.body = piv(g, 0, 2.0, 0);
    box(P.body, 0.52, 0.62, 0.52, 0xbfe8ff, 0, 0, 0, { op: 0.75, ry: Math.PI / 4 }); box(P.body, 0.22, 0.4, 0.22, 0x5ac8ff, 0, 0, 0, { e: 0.8 });
    P.head = piv(P.body, 0, 0.44, 0.1); box(P.head, 0.36, 0.26, 0.42, 0xd8f4ff, 0, 0, 0); box(P.head, 0.3, 0.06, 0.05, 0x2a5aa0, 0, 0.02, 0.22);
    P.horn = box(P.head, 0.1, 0.1, 0.7, 0x9ae8ff, 0, 0.1, 0.5, { e: 0.6, rx: -0.35 });
    P.legs = [];
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2, l = piv(P.body, Math.sin(a) * 0.2, -0.25, Math.cos(a) * 0.2); l.rotation.y = a; box(l, 0.08, 1.9, 0.08, 0x8ab8d8, 0, -0.9, 0.22, { rx: 0.22 }); P.legs.push(l); }
    P.shards = piv(P.body, 0, 0, 0);
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; box(P.shards, 0.08, 0.22, 0.08, 0xcff4ff, Math.sin(a) * 0.62, 0.1 * (i % 2), Math.cos(a) * 0.62, { e: 0.5 }); }
  },
  verdant(g, P) { // Lurkcap: a big spotted mushroom... with eyes under the cap and stubby legs it keeps folded away
    P.legs = [];
    for (const s of [-1, 1]) { const l = piv(g, s * 0.2, 0.35, 0); box(l, 0.18, 0.4, 0.18, 0xd8c8a0, 0, -0.18, 0); box(l, 0.24, 0.08, 0.3, 0xb8a880, 0, -0.38, 0.04); l.side = s; P.legs.push(l); }
    P.body = piv(g, 0, 0.3, 0);
    box(P.body, 0.42, 0.7, 0.42, 0xeee0c0, 0, 0.35, 0);
    P.cap = piv(P.body, 0, 0.78, 0);
    box(P.cap, 1.1, 0.34, 1.1, 0xd83a2a, 0, 0.1, 0); box(P.cap, 0.8, 0.16, 0.8, 0xd83a2a, 0, 0.32, 0); box(P.cap, 1.0, 0.06, 1.0, 0xffe8b0, 0, -0.08, 0, { e: 0.35 });
    for (const [x, z] of [[0.3, 0.2], [-0.25, -0.3], [-0.1, 0.35], [0.35, -0.2]]) box(P.cap, 0.16, 0.06, 0.16, 0xfff8f0, x, 0.28, z);
    P.eyes = piv(P.body, 0, 0.6, 0.22);
    for (const s of [-1, 1]) { box(P.eyes, 0.14, 0.14, 0.04, 0xffffa0, s * 0.11, 0, 0, { e: 1 }); box(P.eyes, 0.06, 0.06, 0.02, 0x101010, s * 0.11, 0, 0.03); }
  },
  ember(g, P) { // Magmaw: a long dark salamander with glowing cracks, four splayed legs, a wide hinged jaw and a fat tail
    P.body = piv(g, 0, 0.32, 0);
    box(P.body, 0.6, 0.32, 0.6, 0x3a1a12, 0, 0, 0.3); box(P.body, 0.66, 0.36, 0.6, 0x45201a, 0, 0.02, -0.25);
    for (const [x, z] of [[0.15, 0.4], [-0.2, 0.1], [0.1, -0.3], [-0.12, -0.45]]) box(P.body, 0.2, 0.04, 0.12, 0xff7a1a, x, 0.2, z, { e: 1 });
    P.head = piv(P.body, 0, 0.04, 0.6);
    box(P.head, 0.56, 0.2, 0.44, 0x45201a, 0, 0.06, 0.2); for (const s of [-1, 1]) box(P.head, 0.1, 0.1, 0.06, 0xffd040, s * 0.18, 0.14, 0.38, { e: 1 });
    P.jaw = piv(P.head, 0, -0.04, 0.0); box(P.jaw, 0.5, 0.1, 0.42, 0x2a100a, 0, -0.04, 0.2); box(P.jaw, 0.4, 0.04, 0.3, 0xff5a10, 0, 0.02, 0.22, { e: 1 });
    P.legs = [];
    for (const z of [0.36, -0.3]) for (const s of [-1, 1]) { const l = piv(P.body, s * 0.34, -0.06, z); box(l, 0.36, 0.1, 0.12, 0x2a100a, s * 0.16, -0.06, 0, { rz: s * 0.4 }); l.side = s; P.legs.push(l); }
    P.tail = []; let par = piv(P.body, 0, 0, -0.55);
    for (let i = 0; i < 3; i++) { box(par, 0.34 - i * 0.08, 0.24 - i * 0.05, 0.4, i === 2 ? 0xff7a1a : 0x3a1a12, 0, 0, -0.2, { e: i === 2 ? 0.8 : 0 }); P.tail.push(par); par = piv(par, 0, 0, -0.38); }
  },
  velorum(g, P) { // Skyray: a flat glider with wide flapping wings, two curled head lobes, glowing spots and a long whip tail
    P.body = piv(g, 0, 0.2, 0);
    box(P.body, 0.7, 0.16, 1.0, 0x4a3a8a, 0, 0, 0); box(P.body, 0.5, 0.06, 0.8, 0x8a7ad8, 0, 0.1, 0);
    for (const s of [-1, 1]) box(P.body, 0.1, 0.1, 0.3, 0x3a2a6a, s * 0.24, 0, 0.6, { ry: s * -0.3 });
    P.wings = [];
    for (const s of [-1, 1]) {
      const w = piv(P.body, s * 0.34, 0, 0); box(w, 0.8, 0.08, 0.8, 0x5a4aa8, s * 0.4, 0, -0.05); box(w, 0.5, 0.06, 0.5, 0x4a3a8a, s * 0.95, 0, -0.2);
      box(w, 0.14, 0.04, 0.14, 0x9affff, s * 0.5, -0.06, 0.05, { e: 1 }); w.side = s; P.wings.push(w);
    }
    P.tail = piv(P.body, 0, 0, -0.5); box(P.tail, 0.05, 0.05, 1.3, 0x3a2a6a, 0, 0, -0.65); box(P.tail, 0.1, 0.1, 0.1, 0x9affff, 0, 0, -1.3, { e: 1 });
  },
};

export class Xenos {
  constructor(scene, ctx) {
    this.scene = scene; this.ctx = ctx; this.list = []; this.shots = []; this.clouds = []; this.dim = null; this.spawnT = 0;
    this.venom = null; this.slowT = 0; this.lastPos = new THREE.Vector3(); this.tmp = new THREE.Vector3(); this.tmp2 = new THREE.Vector3();
  }
  clear() {
    for (const m of this.list) this.scene.remove(m.group);
    for (const s of this.shots) this.scene.remove(s.mesh);
    this.list = []; this.shots = []; this.clouds = []; this.venom = null; this.slowT = 0;
  }
  get species() { return SPECIES[this.dim]; }

  // ---------- spawning ----------
  ground(x, z, y0) {
    const w = this.ctx.world(), bx = Math.floor(x), bz = Math.floor(z), top = Math.min(78, Math.floor(y0) + 3);
    for (let y = top; y > Math.max(1, top - 16); y--) if (w.isSolid(bx, y, bz) && !w.isSolid(bx, y + 1, bz)) return y + 1;
    return w.heightAt(bx, bz) + 1;
  }
  spawnOne(p) {
    const dim = this.dim, S = SPECIES[dim], w = this.ctx.world();
    for (let k = 0; k < 8; k++) {
      const a = Math.random() * Math.PI * 2, d = rnd(20, 56), x = p.pos.x + Math.cos(a) * d, z = p.pos.z + Math.sin(a) * d;
      if (Math.hypot(x, z) < 16 || !w.isLoaded(x, z)) continue;
      if (dim === 'ember' && !emberPool(w, Math.floor(x), Math.floor(z))) continue;
      let y = w.heightAt(Math.floor(x), Math.floor(z)) + 1;
      if (dim === 'velorum') { if (y < 30) y = 36; y += rnd(9, 15); }
      else if (dim === 'ember') y = POOL_Y + 0.8;
      else if (dim === 'amora' && y <= 33) continue; // not out at sea
      const g = new THREE.Group(), parts = {}; BUILD[dim](g, parts);
      if (dim === 'rick') g.scale.setScalar(rnd(0.85, 1.15));
      const m = { xeno: true, dim, name: S.name, type: 'xeno', info: { hp: S.hp, hostile: true, name: S.name, w: S.w, h: S.h }, hp: S.hp, maxHp: S.hp, h: S.h,
        pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), knock: new THREE.Vector3(), yaw: Math.random() * 6.28, deadT: -1, state: 'idle', t: rnd(0.5, 2), atk: rnd(1, 3),
        group: g, P: parts, anim: Math.random() * 10, squash: 0, angry: 0, home: new THREE.Vector3(x, y, z), onGround: true };
      if (dim === 'rubra') m.state = 'buried';
      if (dim === 'verdant') m.state = 'disguised';
      if (dim === 'velorum') { m.ang = Math.random() * 6.28; m.circR = rnd(7, 13); }
      this.scene.add(g); this.list.push(m);
      // Scrapmites come in gangs.
      if (dim === 'rick' && !p._gang && this.list.length < S.n) { p._gang = true; this.spawnOne(p); this.spawnOne(p); p._gang = false; }
      return;
    }
  }

  // ---------- main tick ----------
  update(dt) {
    const ctx = this.ctx, dim = ctx.dim();
    if (dim !== this.dim) { this.clear(); this.dim = dim; }
    const S = SPECIES[dim]; if (!S) return;
    const p = ctx.player(), playing = ctx.playing();
    this.grav = 28 * (PLANETS[dim].g || 1);
    if (playing) {
      this.spawnT -= dt;
      let alive = 0; for (const m of this.list) if (m.deadT < 0) alive++;
      if (alive < S.n && this.spawnT <= 0) { this.spawnT = 0.6; this.spawnOne(p); }
      this.afflict(dt, p);
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i], dx = p.pos.x - m.pos.x, dz = p.pos.z - m.pos.z, dist = Math.hypot(dx, dz);
      if (m.deadT >= 0) {
        m.deadT += dt; const k = Math.max(0, 1 - m.deadT / 0.6); m.group.scale.setScalar(Math.max(0.01, k)); m.group.rotation.z = (1 - k) * 1.4;
        if (m.deadT > 0.6) { this.scene.remove(m.group); this.list.splice(i, 1); }
        continue;
      }
      if (dist > 96) { this.scene.remove(m.group); this.list.splice(i, 1); continue; }
      m.anim += dt; m.t -= dt; m.atk -= dt; m.angry = Math.max(0, m.angry - dt); m.squash *= Math.pow(0.004, dt);
      if (playing) this['ai_' + dim](m, dt, p, dist, dx, dz);
      // knockback from your hits
      if (m.knock.lengthSq() > 0.01) { m.pos.x += m.knock.x * dt; m.pos.z += m.knock.z * dt; m.knock.multiplyScalar(Math.pow(0.02, dt)); }
      this['anim_' + dim](m, dt, p);
      m.group.position.copy(m.pos); m.group.rotation.y = m.yaw;
      const sq = m.squash; m.group.scale.set(1 + sq * 0.25, 1 - sq * 0.3, 1 + sq * 0.25);
    }
    this.updateShots(dt, p, playing);
    this.updateClouds(dt, p, playing);
  }
  // Venom ticks and the ice slow-down.
  afflict(dt, p) {
    if (this.venom) { this.venom.t -= dt; if (this.venom.t <= 0) { this.venom.t = 1; this.venom.n--; this.ctx.hurt(1, null, 0); this.ctx.fx.burst(p.pos.x, p.pos.y + 1, p.pos.z, [0.7, 1, 0.2], 6, 1.5, { grav: -1, life: 0.5 }); if (this.venom.n <= 0) this.venom = null; } }
    if (this.slowT > 0) {
      this.slowT -= dt;
      const mx = p.pos.x - this.lastPos.x, mz = p.pos.z - this.lastPos.z;
      if (Math.abs(mx) < 2 && Math.abs(mz) < 2) { p.pos.x -= mx * 0.55; p.pos.z -= mz * 0.55; } // wading through frost
      if (Math.random() < dt * 10) this.ctx.fx.emit({ x: p.pos.x + rnd(-0.4, 0.4), y: p.pos.y + rnd(0, 1.6), z: p.pos.z + rnd(-0.4, 0.4), vx: 0, vy: -0.5, vz: 0, life: 0.6, color: [0.75, 0.95, 1], grav: 0, drag: 1, glow: true, size: 0.08 });
    }
    this.lastPos.copy(p.pos);
  }

  // ---------- shared movement ----------
  face(m, x, z, dt, rate = 6) { m.yaw += wrapA(Math.atan2(x - m.pos.x, z - m.pos.z) - m.yaw) * Math.min(1, dt * rate); }
  walk(m, dt, speed, dirYaw = m.yaw) {
    const nx = m.pos.x + Math.sin(dirYaw) * speed * dt, nz = m.pos.z + Math.cos(dirYaw) * speed * dt, gy = this.ground(nx, nz, m.pos.y);
    if (gy - m.pos.y > 1.15) { m.t = 0; m.yaw += rnd(1.5, 3); return false; } // a wall: turn away
    m.pos.x = nx; m.pos.z = nz;
    if (gy > m.pos.y) m.pos.y = gy; // step up
    return true;
  }
  fall(m, dt) {
    const gy = this.ground(m.pos.x, m.pos.z, m.pos.y);
    m.vel.y -= this.grav * dt; m.pos.y += m.vel.y * dt; m.pos.x += m.vel.x * dt; m.pos.z += m.vel.z * dt;
    const was = m.onGround; m.onGround = false;
    if (m.pos.y <= gy) { m.pos.y = gy; m.vel.set(0, 0, 0); m.onGround = true; if (!was) m.squash = 1; }
    return m.onGround && !was; // just landed
  }
  wander(m, dt, speed) {
    if (m.t <= 0) { m.t = rnd(1.5, 4); m.wYaW = Math.random() < 0.35 ? null : m.yaw + rnd(-1.6, 1.6); if (m.pos.distanceTo(m.home) > 24) m.wYaW = Math.atan2(m.home.x - m.pos.x, m.home.z - m.pos.z); }
    if (m.wYaW == null) return false;
    m.yaw += wrapA(m.wYaW - m.yaw) * Math.min(1, dt * 3); this.walk(m, dt, speed); return true;
  }
  hurtP(n, m, knock) { this.ctx.hurt(n, m.pos, knock); }

  // ---------- Dusthopper: hops around in long arcs; body-slams anyone who crowds it ----------
  ai_moon(m, dt, p, dist, dx, dz) {
    const landed = this.fall(m, dt);
    if (m.state === 'slam' && landed) {
      this.ctx.fx.ring(m.pos.x, m.pos.y + 0.1, m.pos.z, [0.8, 0.8, 0.85], 2.6, 0.4);
      this.ctx.fx.burst(m.pos.x, m.pos.y + 0.2, m.pos.z, [0.7, 0.7, 0.72], 14, 3, { grav: 1, life: 0.8, glow: false });
      if (Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z) < 1.9 && Math.abs(p.pos.y - m.pos.y) < 2) this.hurtP(3, m, 9);
      this.ctx.tone(90, 0.2, 'square', 0.05); m.state = 'idle'; m.t = rnd(0.8, 1.6); m.atk = rnd(2.5, 4);
    }
    if (!m.onGround) return;
    if ((dist < 5 || (m.angry && dist < 14)) && m.atk <= 0) { // leap at you
      const T = 1.1; m.state = 'slam'; m.vel.set(dx / T, this.grav * T / 2, dz / T); m.onGround = false; m.yaw = Math.atan2(dx, dz);
      this.ctx.tone(420, 0.12, 'sine', 0.04); return;
    }
    if (m.t <= 0) { m.t = rnd(1.2, 3); const a = m.pos.distanceTo(m.home) > 20 ? Math.atan2(m.home.x - m.pos.x, m.home.z - m.pos.z) : m.yaw + rnd(-1.5, 1.5); m.yaw = a; m.vel.set(Math.sin(a) * 3, rnd(6, 8), Math.cos(a) * 3); m.onGround = false; }
  }
  anim_moon(m, dt, p) {
    const air = !m.onGround, P = m.P;
    P.legL.rotation.x = P.legR.rotation.x = air ? -0.9 : 0; P.body.position.y = 0.55 + (air ? 0.1 : Math.sin(m.anim * 3) * 0.02);
    P.feeler.rotation.z = Math.sin(m.anim * 4) * 0.3;
    const look = Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw; P.pupil.position.x = Math.max(-0.12, Math.min(0.12, Math.sin(look) * 0.2));
  }

  // ---------- Rustback: buried ambusher with a venomous tail ----------
  ai_rubra(m, dt, p, dist, dx, dz) {
    const gy = this.ground(m.pos.x, m.pos.z, m.pos.y + 1);
    if (m.state === 'buried') { m.pos.y = gy - 0.75; if (dist < 6 || m.angry) { m.state = 'erupt'; m.t = 0.5; this.ctx.tone(140, 0.3, 'sawtooth', 0.05); } return; }
    if (m.state === 'erupt') {
      m.pos.y = gy - 0.75 * (m.t / 0.5); this.face(m, p.pos.x, p.pos.z, dt, 10);
      if (Math.random() < dt * 40) this.ctx.fx.emit({ x: m.pos.x + rnd(-0.6, 0.6), y: gy + 0.1, z: m.pos.z + rnd(-0.6, 0.6), vx: rnd(-2, 2), vy: rnd(3, 6), vz: rnd(-2, 2), life: 0.7, color: [0.85, 0.35, 0.15], grav: 10, drag: 1, glow: false, size: 0.12 });
      if (m.t <= 0) { m.state = 'chase'; m.t = 8; }
      return;
    }
    m.pos.y += (gy - m.pos.y) * Math.min(1, dt * 12);
    if (m.state === 'sting') {
      if (m.t <= 0) {
        if (dist < 2.1) { this.hurtP(2, m, 5); this.venom = { n: 3, t: 1 }; this.ctx.toast('Stung! Rustback venom.'); this.ctx.fx.burst(p.pos.x, p.pos.y + 1, p.pos.z, [0.7, 1, 0.2], 10, 2.5, { life: 0.4 }); }
        this.ctx.tone(260, 0.08, 'square', 0.04); m.state = 'chase'; m.atk = 1.4;
      }
      return;
    }
    if (dist < 12) m.t = Math.max(m.t, 4);
    this.face(m, p.pos.x, p.pos.z, dt, 5);
    if (dist > 1.5) this.walk(m, dt, 3.2);
    if (dist < 1.8 && m.atk <= 0) { m.state = 'sting'; m.t = 0.35; }
    if (m.t <= 0 && dist > 10) { m.state = 'buried'; this.ctx.fx.burst(m.pos.x, gy, m.pos.z, [0.85, 0.35, 0.15], 10, 2, { grav: 8, glow: false }); }
  }
  anim_rubra(m, dt) {
    const P = m.P, moving = m.state === 'chase', sting = m.state === 'sting' ? 1 - Math.max(0, m.t) / 0.35 : 0;
    P.legs.forEach((l, i) => { l.rotation.y = moving ? Math.sin(m.anim * 14 + i * 1.7) * 0.35 : 0; });
    P.tail.forEach((t, i) => { t.rotation.x = -0.55 - (i === 0 ? sting * 0.6 : 0) + Math.sin(m.anim * (m.state === 'buried' ? 5 : 2) + i) * 0.08; });
    P.sting.scale.set(0.12, 0.3 + sting * 0.15, 0.12);
  }

  // ---------- Bloomjelly: drifts after you humming; hit it and it blasts out pollen ----------
  ai_amora(m, dt, p, dist, dx, dz) {
    const gy = this.ground(m.pos.x, m.pos.z, m.pos.y), want = gy + 2.2 + Math.sin(m.anim * 1.3) * 0.4;
    m.pos.y += (want - m.pos.y) * Math.min(1, dt * 2);
    let sp = 0;
    if (m.state === 'flee') { m.yaw = Math.atan2(-dx, -dz); sp = 4; if (m.t <= 0) m.state = 'idle'; }
    else if (dist < 11 && dist > 3.2) { this.face(m, p.pos.x, p.pos.z, dt, 2); sp = 1.6; if (Math.random() < dt * 0.4) this.ctx.tone(rnd(500, 800), 0.25, 'sine', 0.015); }
    else if (m.t <= 0) { m.t = rnd(2, 5); m.yaw += rnd(-1.5, 1.5); }
    else sp = dist < 3.2 ? 0 : 0.8;
    if (sp) { m.pos.x += Math.sin(m.yaw) * sp * dt; m.pos.z += Math.cos(m.yaw) * sp * dt; }
  }
  anim_amora(m) {
    const P = m.P, pulse = Math.sin(m.anim * 2.2);
    P.petals.forEach(pt => { pt.rotation.x = -0.5 + pulse * 0.3; });
    P.tend.forEach((t, i) => { t.rotation.x = Math.sin(m.anim * 1.7 + i) * 0.25; t.rotation.z = Math.cos(m.anim * 1.3 + i) * 0.2; });
    P.core.scale.setScalar(0.26 * (1 + pulse * 0.15));
  }
  pollen(m) {
    const p = this.ctx.player(), d = p.pos.distanceTo(m.pos);
    this.ctx.fx.burst(m.pos.x, m.pos.y + 1, m.pos.z, [[1, 0.9, 0.3], [1, 0.6, 0.85]], 26, 5, { grav: 0.5, life: 0.9 });
    this.ctx.fx.ring(m.pos.x, m.pos.y + 1, m.pos.z, [1, 0.8, 0.5], 4, 0.4); this.ctx.tone(900, 0.15, 'triangle', 0.05);
    if (d < 4.5) this.hurtP(1, m, 14);
    for (const o of this.list) if (o.dim === 'amora' && o.deadT < 0 && o.pos.distanceTo(m.pos) < 9) { o.state = 'flee'; o.t = 6; }
  }

  // ---------- Scrapmite: zips about in gangs, circles you and zaps ----------
  ai_rick(m, dt, p, dist, dx, dz) {
    this.fall(m, dt);
    if (m.state === 'zap') {
      if (m.t <= 0) {
        const from = m.group.localToWorld(this.tmp.set(0.12, 1.05, -0.08)), to = this.tmp2.set(p.pos.x + rnd(-0.3, 0.3), p.pos.y + 1.1, p.pos.z + rnd(-0.3, 0.3));
        const hit = Math.random() < 0.75; if (!hit) to.x += rnd(-1.5, 1.5);
        this.ctx.fx.beam(from.clone(), to.clone(), [0.5, 0.85, 1], 0.05, 0.12); this.ctx.fx.burst(to.x, to.y, to.z, [0.6, 0.9, 1], 6, 2, { grav: 2, life: 0.25 });
        this.ctx.tone(1400, 0.05, 'square', 0.03); if (hit && dist < 7) this.hurtP(1, m, 2);
        m.state = 'circle'; m.atk = rnd(1.8, 2.8);
      }
      return;
    }
    if (dist < 14 || m.angry) {
      // Circle at about 4.5 blocks, dashing in short bursts.
      m.dir = m.dir || (Math.random() < 0.5 ? 1 : -1);
      const a = Math.atan2(-dx, -dz) + m.dir * 0.5, tx = p.pos.x + Math.sin(a) * 4.5, tz = p.pos.z + Math.cos(a) * 4.5;
      this.face(m, tx, tz, dt, 8);
      if (Math.sin(m.anim * 3) > -0.3) this.walk(m, dt, 4.8);
      if (m.atk <= 0 && dist < 7) { m.state = 'zap'; m.t = 0.35; this.face(m, p.pos.x, p.pos.z, 1, 1); this.ctx.tone(2200, 0.04, 'square', 0.02); }
      return;
    }
    if (m.t <= 0) { m.t = rnd(0.6, 2); m.wYaW = m.yaw + rnd(-2, 2); m.dash = Math.random() < 0.6; }
    if (m.dash) { m.yaw += wrapA(m.wYaW - m.yaw) * Math.min(1, dt * 6); this.walk(m, dt, 4.5); }
  }
  anim_rick(m) {
    const P = m.P; P.wheel.rotation.x += 0.3; P.body.rotation.z = Math.sin(m.anim * 9) * 0.05;
    P.arms.forEach(a => { a.rotation.x = Math.sin(m.anim * 6 + a.side) * 0.3; });
    const charge = m.state === 'zap'; P.spark.scale.setScalar(charge ? 0.1 + Math.random() * 0.12 : 0.1); P.ant.rotation.z = Math.sin(m.anim * 7) * 0.15;
  }

  // ---------- Glimmerhorn: keeps its distance and snipes with slowing ice shards ----------
  ai_glacia(m, dt, p, dist, dx, dz) {
    const gy = this.ground(m.pos.x, m.pos.z, m.pos.y); m.pos.y += (gy - m.pos.y) * Math.min(1, dt * 8);
    if (dist < 26 || m.angry) {
      this.face(m, p.pos.x, p.pos.z, dt, 4);
      if (dist < 9) this.walk(m, dt, 2.6, Math.atan2(-dx, -dz)); else if (dist > 18) this.walk(m, dt, 2);
      if (m.state === 'charge') {
        if (m.t <= 0) {
          const from = m.P.horn.getWorldPosition(new THREE.Vector3()), to = new THREE.Vector3(p.pos.x, p.pos.y + 1.1, p.pos.z);
          const v = to.sub(from).normalize().multiplyScalar(24);
          this.shoot('ice', from, v, 0); this.ctx.tone(1800, 0.1, 'triangle', 0.035); m.state = 'idle'; m.atk = rnd(2.2, 3.2);
        }
      } else if (m.atk <= 0) { m.state = 'charge'; m.t = 0.6; this.ctx.tone(1200, 0.5, 'sine', 0.02); }
      return;
    }
    m.state = 'idle'; this.wander(m, dt, 1.4);
  }
  anim_glacia(m) {
    const P = m.P, ch = m.state === 'charge' ? 1 - Math.max(0, m.t) / 0.6 : 0;
    P.shards.rotation.y += 0.02 + ch * 0.2; P.body.position.y = 2.0 + Math.sin(m.anim * 2) * 0.05;
    P.legs.forEach((l, i) => { l.rotation.x = Math.sin(m.anim * 4 + i * 2.1) * 0.12; });
    P.horn.scale.set(0.1 + ch * 0.08, 0.1 + ch * 0.08, 0.7); P.head.rotation.x = -ch * 0.2;
  }

  // ---------- Lurkcap: a mushroom that isn't; spits clouds of spores ----------
  ai_verdant(m, dt, p, dist, dx, dz) {
    const gy = this.ground(m.pos.x, m.pos.z, m.pos.y); m.pos.y += (gy - m.pos.y) * Math.min(1, dt * 10);
    if (m.state === 'disguised') { if (dist < 4.5 || m.angry) { m.state = 'reveal'; m.t = 0.6; this.ctx.tone(300, 0.15, 'square', 0.04); setTimeout(() => this.ctx.tone(520, 0.1, 'square', 0.04), 120); } return; }
    if (m.state === 'reveal') { this.face(m, p.pos.x, p.pos.z, dt, 8); if (m.t <= 0) { m.state = 'hunt'; m.t = 15; m.atk = 0.4; } return; }
    this.face(m, p.pos.x, p.pos.z, dt, 4);
    if (dist < 14) m.t = Math.max(m.t, 5);
    if (dist > 6) this.walk(m, dt, 1.7); else if (dist < 3.5) this.walk(m, dt, 1.4, Math.atan2(-dx, -dz));
    if (m.atk <= 0 && dist < 13) {
      const from = new THREE.Vector3(m.pos.x, m.pos.y + 1.2, m.pos.z), T = 0.9, g = 14;
      const v = new THREE.Vector3((p.pos.x - from.x) / T, (p.pos.y + 0.5 - from.y) / T + g * T / 2, (p.pos.z - from.z) / T);
      this.shoot('spore', from, v, g); this.ctx.tone(180, 0.15, 'sawtooth', 0.04); m.squash = 0.8; m.atk = rnd(2.2, 3);
    }
    if (m.t <= 0 && dist > 12) { m.state = 'disguised'; m.angry = 0; }
  }
  anim_verdant(m) {
    const P = m.P, up = m.state === 'disguised' ? 0 : m.state === 'reveal' ? 1 - Math.max(0, m.t) / 0.6 : 1;
    P.legs.forEach(l => { l.scale.y = Math.max(0.01, up); l.rotation.x = m.state === 'hunt' ? Math.sin(m.anim * 8 + l.side * 1.6) * 0.5 : 0; });
    P.body.position.y = 0.3 * up - (1 - up) * 0.08; P.eyes.scale.setScalar(Math.max(0.01, up)); P.cap.rotation.z = m.state === 'hunt' ? Math.sin(m.anim * 8) * 0.06 : 0;
  }

  // ---------- Magmaw: swims in magma, rears up and lobs fireballs; bites up close ----------
  ai_ember(m, dt, p, dist, dx, dz) {
    const w = this.ctx.world(), inPool = emberPool(w, Math.floor(m.pos.x), Math.floor(m.pos.z));
    if (inPool) m.pos.y += (POOL_Y + 0.8 - m.pos.y) * Math.min(1, dt * 6); else { const gy = this.ground(m.pos.x, m.pos.z, m.pos.y); m.pos.y += (gy - m.pos.y) * Math.min(1, dt * 8); }
    const swim = (sp, yaw) => {
      const nx = m.pos.x + Math.sin(yaw) * sp * dt, nz = m.pos.z + Math.cos(yaw) * sp * dt;
      if (emberPool(w, Math.floor(nx), Math.floor(nz)) || !inPool) { m.pos.x = nx; m.pos.z = nz; } else { m.yaw += rnd(1, 2.5); m.t = 0; }
    };
    if (m.state === 'rear') {
      this.face(m, p.pos.x, p.pos.z, dt, 6);
      if (m.t <= 0) {
        const from = new THREE.Vector3(m.pos.x + Math.sin(m.yaw) * 0.8, m.pos.y + 1, m.pos.z + Math.cos(m.yaw) * 0.8), T = Math.min(1.6, 0.6 + dist / 18), g = 16;
        const v = new THREE.Vector3((p.pos.x - from.x) / T, (p.pos.y + 0.6 - from.y) / T + g * T / 2, (p.pos.z - from.z) / T);
        this.shoot('fire', from, v, g); this.ctx.tone(110, 0.3, 'sawtooth', 0.05); m.state = 'swim'; m.atk = rnd(2.6, 3.6);
      }
      return;
    }
    if (dist < 2.4 && m.atk <= 0) { this.face(m, p.pos.x, p.pos.z, 1, 1); this.hurtP(3, m, 7); this.ctx.tone(80, 0.15, 'square', 0.06); m.squash = 1; m.atk = 1.8; m.bite = 0.3; return; }
    if (dist < 24 || m.angry) {
      if (m.atk <= 0 && dist > 3) { m.state = 'rear'; m.t = 0.7; return; }
      this.face(m, p.pos.x, p.pos.z, dt, 2); if (dist > 6) swim(inPool ? 2.2 : 1.1, m.yaw);
      return;
    }
    if (m.t <= 0) { m.t = rnd(1.5, 4); m.yaw += rnd(-1.2, 1.2); }
    swim(inPool ? 1.4 : 0.8, m.yaw);
    if (inPool && Math.random() < dt * 3) this.ctx.fx.emit({ x: m.pos.x + rnd(-0.4, 0.4), y: POOL_Y + 1.1, z: m.pos.z + rnd(-0.4, 0.4), vx: 0, vy: rnd(1, 2.5), vz: 0, life: 0.8, color: [1, rnd(0.4, 0.7), 0.1], grav: 0, drag: 1, glow: true, size: 0.1 });
  }
  anim_ember(m, dt) {
    const P = m.P, rear = m.state === 'rear' ? 1 - Math.max(0, m.t) / 0.7 : 0; m.bite = Math.max(0, (m.bite || 0) - dt);
    P.body.rotation.x = -rear * 0.6; P.head.rotation.x = -rear * 0.3; P.jaw.rotation.x = rear * 0.7 + (m.bite > 0 ? 0.8 : 0);
    P.tail.forEach((t, i) => { t.rotation.y = Math.sin(m.anim * 4 - i) * 0.35; });
    P.legs.forEach((l, i) => { l.rotation.y = Math.sin(m.anim * 8 + i * 1.6) * 0.3; });
  }

  // ---------- Skyray: circles high up, then dives ----------
  ai_velorum(m, dt, p, dist, dx, dz) {
    if (m.state === 'dive') {
      const to = this.tmp.set(p.pos.x - m.pos.x, p.pos.y + 1 - m.pos.y, p.pos.z - m.pos.z), d = to.length();
      m.vel.lerp(to.normalize().multiplyScalar(17), Math.min(1, dt * 2.5)); m.pos.addScaledVector(m.vel, dt);
      m.yaw = Math.atan2(m.vel.x, m.vel.z);
      if (d < 1.4) { this.hurtP(3, m, 10); this.ctx.tone(220, 0.12, 'square', 0.05); m.state = 'climb'; m.t = 2.5; }
      else if (m.t <= 0 || m.pos.y < p.pos.y - 1) { m.state = 'climb'; m.t = 2.5; }
      return;
    }
    const gy = this.ground(m.home.x, m.home.z, 70), alt = Math.max(gy, 30) + 11;
    if (m.state === 'climb') { m.vel.y += (6 - m.vel.y) * dt * 2; m.pos.addScaledVector(m.vel, dt); m.vel.x *= 0.98; m.vel.z *= 0.98; m.yaw = Math.atan2(m.vel.x, m.vel.z); if (m.t <= 0 || m.pos.y > alt) { m.state = 'idle'; m.atk = rnd(4, 6.5); m.home.set(m.pos.x, alt, m.pos.z); } return; }
    // circle round the anchor point
    m.ang += dt * 6 / m.circR;
    const tx = m.home.x + Math.cos(m.ang) * m.circR, tz = m.home.z + Math.sin(m.ang) * m.circR;
    m.vel.set(tx - m.pos.x, alt - m.pos.y, tz - m.pos.z).multiplyScalar(1.5); m.pos.addScaledVector(m.vel, dt); m.yaw = Math.atan2(m.vel.x, m.vel.z);
    if (dist < 22) m.home.lerp(this.tmp.set(p.pos.x, alt, p.pos.z), dt * 0.25);
    if (dist < 18 && m.atk <= 0 && p.pos.y < m.pos.y) { m.state = 'dive'; m.t = 2.6; this.ctx.tone(700, 0.3, 'sine', 0.03); }
  }
  anim_velorum(m) {
    const P = m.P, f = m.state === 'dive' ? 0.15 : Math.sin(m.anim * 3.2) * 0.45;
    P.wings.forEach(w => { w.rotation.z = w.side * f; }); P.tail.rotation.y = Math.sin(m.anim * 2) * 0.3;
    P.body.rotation.x = m.state === 'dive' ? 0.5 : m.state === 'climb' ? -0.4 : 0; P.body.rotation.z = -Math.sin(m.ang || 0) * 0.15;
  }

  // ---------- projectiles and spore clouds ----------
  shoot(kind, from, vel, grav) {
    const col = kind === 'ice' ? 0xbff0ff : kind === 'fire' ? 0xff6a10 : 0x9ad84a, s = kind === 'ice' ? 0.22 : 0.4;
    const mesh = new THREE.Mesh(GEO, mat(col, 1, kind === 'spore' ? 0.85 : 1)); mesh.scale.set(s, s, kind === 'ice' ? 0.6 : s); mesh.position.copy(from);
    this.scene.add(mesh); this.shots.push({ kind, pos: from.clone(), vel: vel.clone(), grav, mesh, life: 4 });
  }
  updateShots(dt, p, playing) {
    const ctx = this.ctx, w = ctx.world();
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.life -= dt; s.vel.y -= s.grav * dt; s.pos.addScaledVector(s.vel, dt);
      s.mesh.position.copy(s.pos); s.mesh.lookAt(this.tmp.copy(s.pos).add(s.vel)); s.mesh.rotation.z += dt * 8;
      const c = s.kind === 'ice' ? [0.7, 0.95, 1] : s.kind === 'fire' ? [1, rnd(0.3, 0.7), 0.1] : [0.6, 0.9, 0.3];
      if (Math.random() < dt * 30) ctx.fx.emit({ x: s.pos.x, y: s.pos.y, z: s.pos.z, vx: rnd(-0.4, 0.4), vy: rnd(-0.4, 0.4), vz: rnd(-0.4, 0.4), life: 0.4, color: c, grav: 0, drag: 2, glow: true, size: 0.1 });
      const dp = Math.hypot(p.pos.x - s.pos.x, p.pos.y + 0.9 - s.pos.y, p.pos.z - s.pos.z);
      const hitP = playing && dp < (s.kind === 'ice' ? 0.9 : 1.1), hitW = w.isSolid(Math.floor(s.pos.x), Math.floor(s.pos.y), Math.floor(s.pos.z));
      if (hitP || hitW || s.life <= 0) {
        if (s.kind === 'ice') { ctx.fx.burst(s.pos.x, s.pos.y, s.pos.z, [0.8, 0.95, 1], 10, 2.5, { grav: 6, life: 0.4 }); ctx.tone(2400, 0.05, 'triangle', 0.03); if (hitP) { ctx.hurt(2, s.pos, 3); this.slowT = 2.2; } }
        else if (s.kind === 'fire') {
          ctx.fx.burst(s.pos.x, s.pos.y, s.pos.z, [[1, 0.5, 0.1], [1, 0.85, 0.3]], 22, 5, { grav: 2, life: 0.6 }); ctx.fx.ring(s.pos.x, s.pos.y, s.pos.z, [1, 0.5, 0.1], 2.4, 0.35); ctx.tone(60, 0.3, 'sawtooth', 0.06);
          if (playing && dp < 2.4) ctx.hurt(3, s.pos, 8);
        } else this.clouds.push({ x: s.pos.x, y: s.pos.y, z: s.pos.z, t: 4, tick: 0.2 });
        this.scene.remove(s.mesh); this.shots.splice(i, 1);
      }
    }
  }
  updateClouds(dt, p, playing) {
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const c = this.clouds[i]; c.t -= dt; c.tick -= dt;
      for (let k = 0; k < 2; k++) this.ctx.fx.emit({ x: c.x + rnd(-2, 2), y: c.y + rnd(-0.3, 1.2), z: c.z + rnd(-2, 2), vx: rnd(-0.3, 0.3), vy: rnd(0.1, 0.5), vz: rnd(-0.3, 0.3), life: 1, color: Math.random() < 0.5 ? [0.55, 0.85, 0.3] : [0.75, 0.95, 0.45], grav: 0, drag: 1, glow: false, size: 0.22 });
      if (playing && c.tick <= 0 && Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < 2.4 && Math.abs(p.pos.y - c.y) < 2.5) { c.tick = 0.8; this.ctx.hurt(1, null, 0); }
      if (c.t <= 0) this.clouds.splice(i, 1);
    }
  }

  // ---------- being hit (routed from main.js powerCtx) ----------
  raycast(o, dir, maxD) {
    let best = null, bd = maxD;
    for (const m of this.list) {
      if (m.deadT >= 0 || m.pos.distanceTo(o) > maxD + 3) continue;
      const hw = m.info.w / 2, buried = m.state === 'buried', y0 = buried ? m.pos.y + 0.5 : m.pos.y, y1 = m.pos.y + (buried ? 1.6 : m.h);
      const min = [m.pos.x - hw, y0, m.pos.z - hw], max = [m.pos.x + hw, y1, m.pos.z + hw];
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
  near(x, y, z, r) { return this.list.filter(m => m.deadT < 0 && Math.hypot(m.pos.x - x, m.pos.y + m.h / 2 - y, m.pos.z - z) < r + 0.5); }
  hit(m, dmg, from, knock = 6) {
    if (m.deadT >= 0) return;
    const ctx = this.ctx; m.hp -= dmg; m.squash = 1; m.angry = 12;
    ctx.fx.burst(m.pos.x, m.pos.y + m.h * 0.6, m.pos.z, [1, 0.5, 0.5], 6, 2, { grav: 3, life: 0.3 });
    ctx.tone(m.dim === 'rick' ? 600 : 300 + Math.random() * 200, 0.08, m.dim === 'rick' ? 'square' : 'triangle', 0.04);
    if (from) { const fx = Array.isArray(from) ? from[0] : from.x, fz = Array.isArray(from) ? from[2] : from.z, dx = m.pos.x - fx, dz = m.pos.z - fz, l = Math.hypot(dx, dz) || 1; m.knock.set(dx / l * Math.min(10, knock), 0, dz / l * Math.min(10, knock)); }
    if (m.dim === 'amora') this.pollen(m);
    if (m.dim === 'rubra' && m.state === 'buried') { m.state = 'erupt'; m.t = 0.3; }
    if (m.dim === 'verdant' && m.state === 'disguised') { m.state = 'reveal'; m.t = 0.3; }
    if (m.dim === 'moon') m.atk = Math.min(m.atk, 0.4);
    if (m.hp > 0) return;
    m.deadT = 0;
    ctx.fx.burst(m.pos.x, m.pos.y + m.h * 0.5, m.pos.z, [[1, 1, 1], PLANETS[m.dim].atmo], 18, 3.5, { grav: 4, life: 0.7 });
    ctx.tone(200, 0.25, 'sine', 0.05); setTimeout(() => ctx.tone(130, 0.3, 'sine', 0.04), 150);
    for (const [id, n, ch] of SPECIES[m.dim].drops || []) if (Math.random() < ch) ctx.drop(id, n, m.pos.x, m.pos.y + 0.5, m.pos.z);
    const F = ctx.flags && ctx.flags(); if (F) { const k = 'xeno_' + m.dim; if (!F[k]) { F[k] = 1; ctx.toast(`You beat a ${m.name}!`); } }
  }
}
