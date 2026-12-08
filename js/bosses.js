// Boss fights: the Golem King (mountain henge), the Hive Queen (jungle temple) and DOOM (his citadel, and
// for the real thing, his Domain beyond the rift). The host runs the AI; everyone else gets snapshots.
// Attacks are telegraphed (a wind-up you can see, and that spider-sense can feel) before they land, and
// every boss gets angrier as it weakens: new attacks, faster moves, a roar to tell you it's coming.
import * as THREE from '../vendor/three.module.min.js';
import { B, SOLID, TYPE, LIQUID, BLOCKS } from './blocks.js';
import { playTone, playSound, sfx } from './audio.js';
import { MAIN, ARENA, FLOOR } from './domain.js';
import { PlayerModel, loadImage, processSkin } from './skin.js';
import { makeWyrmBody, disposeWyrm, wyrmThink, wyrmIntro, wyrmAnimate, wyrmDying, wyrmRay, wyrmNear, VOID, VOID2, WYRM_COL } from './wyrm.js';

// The humanoid bosses wear real skins from the Skindex (files in skins/): DOOM is "Doctor Doom (2026)", the Golem
// King "Stone Golem", the Hive Queen's upper body "Lilly the Spider Queen", Doombots "Doombot Mk III". Until a skin
// has loaded (or if it fails) the boss keeps a plain box model.
const SKIN_FILES = { doom: 'doctor-doom-24239962.png', golem: 'stone-golem-23545604.png', queen: 'lilly-the-spider-queen-23009747.png', doombot: 'doombot-mk-iii-11224338.png' };
const skinCache = {};
for (const [k, f] of Object.entries(SKIN_FILES)) loadImage('skins/' + f).then(im => { skinCache[k] = processSkin(im); }).catch(() => {});
const HUMANOID = [['head', 'head', [0, 0, 0]], ['body', 'body', [0, 12, 0]], ['armL', 'leftArm', [0, 0, 0]], ['armR', 'rightArm', [0, 0, 0]], ['legL', 'leftLeg', [0, 0, 0]], ['legR', 'rightLeg', [0, 0, 0]]];
const QUEEN_TORSO = [['qhead', 'head', [0, 0, 0]], ['torso', 'body', [0, 12, 0]], ['qarmL', 'leftArm', [0, 0, 0]], ['qarmR', 'rightArm', [0, 0, 0]]];
function dress(b) {
  const sk = skinCache[b.type];
  if (b.skinned || !sk) return;
  b.skinned = true;
  const pm = new PlayerModel(sk.canvas, sk.slim), S = pm.parts, P = b.P, map = b.type === 'queen' ? QUEEN_TORSO : HUMANOID, used = new Set();
  for (const [mine, theirs, off] of map) {
    const part = P[mine], sp = S[theirs]; if (!part || !sp) continue;
    for (const c of [...part.children]) if (c.isMesh) part.remove(c); // drop the box meshes (child parts like capes and crystals stay)
    sp.position.set(...off); sp.userData.rest = sp.position.clone(); part.add(sp); used.add(theirs);
  }
  for (const [k, sp] of Object.entries(S)) if (!used.has(k)) sp.traverse(o => o.geometry && o.geometry.dispose());
  b.skinMats = [pm.mats.base, pm.mats.over];
}

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const GREEN = [0.25, 1, 0.4];

export const BOSS_INFO = {
  golem: { name: 'The Golem King', hp: 180, w: 2.2, h: 3.6, speed: 2.4, boss: true, drop: 111 },
  queen: { name: 'The Hive Queen', hp: 140, w: 2.6, h: 3.0, speed: 4.6, boss: true, drop: 112 },
  doom: { name: 'DOOM', hp: 450, w: 1.0, h: 2.7, speed: 3.5, boss: true, fly: true, drop: 113 },
  spiderling: { name: 'Spiderling', hp: 6, w: 0.9, h: 0.55, speed: 5.5 },
  doombot: { name: 'Doombot', hp: 14, w: 0.8, h: 2.2, speed: 3, fly: true },
  pylon: { name: 'Doom Pylon', hp: 22, w: 1.5, h: 2.6, speed: 0, fly: true, still: true },
  wyrm: { name: 'NYXHAL, THE VOID WYRM', hp: 900, w: 3.2, h: 2.6, speed: 14, boss: true, fly: true, ghost: true, drop: 230 },
};
// World bosses (worldbosses.js) append their own types to BOSS_INFO and run through these hooks.
export const BOSS_HOOKS = {};
const TYPES = { indexOf: t => Object.keys(BOSS_INFO).indexOf(t), at: i => Object.keys(BOSS_INFO)[i] };
const ANIM = { slam: 1, boulder: 2, charge: 3, spit: 4, pounce: 5, brood: 6, bolts: 7, beam: 8, rain: 9, teleport: 10, bots: 7, quake: 11, stomp3: 12, leap: 13, burrow: 14, acid: 15, screech: 16, orbs: 17, vortex: 18, meteor: 19, roar: 20 };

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
    if (d.b && d.b.length) g.add(new THREE.Mesh(geo(d.b), mat));
    if (d.glow && d.glow.length) g.add(new THREE.Mesh(geo(d.glow), glow));
    g.userData.rest = g.position.clone(); P[n] = g;
  }
  for (const [n, d] of Object.entries(parts)) (d.parent ? P[d.parent] : inner).add(P[n]);
  return { root, inner, P, mat, glow };
}
function models(type) {
  switch (type) {
    case 'golem': {
      // A giant stone man (the skin dresses him) with molten crystals breaking out of his shoulders.
      const S = '#77726a', S2 = '#5e5a54', O = '#ff8a2a';
      return build({
        body: { p: [0, 12, 0], b: [[-4, 0, -2, 8, 12, 4, S]] },
        head: { p: [0, 24, 0], b: [[-4, 0, -4, 8, 8, 8, S2]] },
        jaw: { p: [0, 0, 0], parent: 'head' },
        armL: { p: [5, 22, 0], b: [[-1, -10, -2, 4, 12, 4, S]] },
        crysL: { p: [1, 2, 0], parent: 'armL', glow: [[-1.5, 0, -1.5, 3, 2.5, 3, O], [-0.5, 2.2, -0.5, 1.5, 2, 1.5, O], [0.6, 1.5, 0.8, 1, 1.6, 1, O]] },
        armR: { p: [-5, 22, 0], b: [[-3, -10, -2, 4, 12, 4, S]] },
        crysR: { p: [-1, 2, 0], parent: 'armR', glow: [[-1.5, 0, -1.5, 3, 3, 3, O], [-1, 2.6, -1, 1.5, 1.6, 1.5, O]] },
        legL: { p: [1.9, 12, 0], b: [[-2, -12, -2, 4, 12, 4, S2]] },
        legR: { p: [-1.9, 12, 0], b: [[-2, -12, -2, 4, 12, 4, S2]] },
      }, 1 / 16 * 1.8);
    }
    case 'queen': case 'spiderling': {
      const Q = type === 'queen', D = Q ? '#2a1d34' : '#2e2a28', D2 = Q ? '#4a2a5e' : '#443c36', R = '#ff2a3a', Pm = '#c050ff';
      const parts = {
        body: { p: [0, 12, 0], b: [[-6, -4, -2, 12, 9, 10, D2], ...(Q ? [[-5, 5, 0, 2, 3, 2, D], [3, 5, 0, 2, 3, 2, D], [-1, 5, 1, 2, 4, 2, D]] : [])],
          glow: [[-4, 1, 8, 1.4, 1.4, 0.4, R], [2.6, 1, 8, 1.4, 1.4, 0.4, R], [-2, 2.6, 8, 1, 1, 0.4, R], [1, 2.6, 8, 1, 1, 0.4, R], [-3.2, 3.6, 8, 0.8, 0.8, 0.4, R], [2.4, 3.6, 8, 0.8, 0.8, 0.4, R]] },
        mandL: { p: [2, -2.5, 8], parent: 'body', b: [[-0.6, -0.6, 0, 1.4, 1.4, 4, '#1a0f22'], [-1.2, -0.6, 3.2, 1.2, 1.2, 1.4, '#d8d0c0']] },
        mandR: { p: [-2, -2.5, 8], parent: 'body', b: [[-0.8, -0.6, 0, 1.4, 1.4, 4, '#1a0f22'], [0, -0.6, 3.2, 1.2, 1.2, 1.4, '#d8d0c0']] },
        abdomen: { p: [0, 14, -2], b: [[-9, -6, -20, 18, 15, 19, D], [-3, 8.8, -14, 6, 0.4, 8, '#7a1020'], [-7, -6.5, -18, 14, 1, 15, D2]],
          glow: Q ? [[-1, 9.1, -6, 2, 0.3, 2, Pm], [-4, 9.1, -10, 2, 0.3, 2, Pm], [2, 9.1, -10, 2, 0.3, 2, Pm], [-1, 9.1, -17, 2, 0.3, 2, Pm], [-9.2, 2, -12, 0.3, 2, 4, Pm], [8.9, 2, -12, 0.3, 2, 4, Pm]] : [] },
        ...(Q ? { // the Hive Queen herself rises from the spider body (the skin dresses her)
          torso: { p: [0, 4, 3.5], parent: 'body' },
          qhead: { p: [0, 12, 0], parent: 'torso' },
          qarmL: { p: [5, 10, 0], parent: 'torso' },
          qarmR: { p: [-5, 10, 0], parent: 'torso' },
        } : {}),
        sting: { p: [0, 0, -20], parent: 'abdomen', b: [[-1.5, -1.5, -4, 3, 3, 4, D2], [-1, -1, -7, 2, 2, 3, '#7a1020']], glow: [[-0.5, -0.5, -8.2, 1, 1, 1.4, '#ff3a6a']] },
      };
      for (let i = 0; i < 4; i++) for (const s of [1, -1]) {
        const n = 'leg' + (s > 0 ? 'L' : 'R') + i, z = 6 - i * 4;
        parts[n] = { p: [s * 6, 12, z], b: [[s > 0 ? 0 : -14, -1, -1, 14, 2, 2, D2], [s > 0 ? 3 : -5, -1.3, -1.3, 2, 2.6, 2.6, D]] };
        parts[n + 'b'] = { p: [s * 14, 0, 0], parent: n, b: [[-1, -13, -1, 2, 13, 2, D], [-0.6, -15, -0.6, 1.2, 2.5, 1.2, '#1a0f22']] };
      }
      return build(parts, 1 / 16 * (Q ? 1.5 : 0.5));
    }
    case 'doom': case 'doombot': {
      const DM = type === 'doom', A = DM ? '#9aa3a8' : '#8a9096', G = DM ? '#1f6a2a' : '#2a3a2a', G2 = '#174f20', E = '#3dff6a', Au = '#c8a040', I = '#5a6268';
      return build({
        body: { p: [0, 12, 0], b: [[-4, 0, -2, 8, 12, 4, A], [-4.4, 0, -2.4, 8.8, 7, 4.8, G], [-4.5, 6, -2.5, 9, 1, 5, Au], ...(DM ? [[-1.2, 6.2, 2.4, 2.4, 1.6, 0.6, Au], [-3.6, 8, 2.05, 7.2, 3.4, 0.4, I], [3, 4, 2.4, 1.6, 2.4, 1, '#6a4a2a']] : [])],
          glow: DM ? [[-0.6, 6.6, 3, 1.2, 0.8, 0.3, E]] : [[-1, 8, 2.05, 2, 2, 0.3, E]] },
        cape: { p: [0, 23, -2.4], b: DM ? [[-5, -11, -1, 10, 11, 1, G2], [-6, -1, -1.5, 12, 2, 3, G], [-6.5, -1.5, -1.2, 2.2, 2.4, 2.6, Au], [4.3, -1.5, -1.2, 2.2, 2.4, 2.6, Au]] : [] },
        capeLow: { p: [0, -11, 0], parent: 'cape', b: DM ? [[-5.5, -11, -1, 11, 11, 1, G2], [-5.5, -11.4, -1.1, 11, 0.6, 1.2, '#0f3a16']] : [] },
        head: { p: [0, 24, 0], b: [[-4, 0, -4, 8, 8, 8, A], [-4.6, 0, -4.6, 9.2, 9, 1.2, G], [-4.6, 0, -4.6, 1, 9, 9.2, G], [3.6, 0, -4.6, 1, 9, 9.2, G], [-4.6, 8, -4.6, 9.2, 1.2, 9.2, G], [-3, 1, 4, 6, 1, 0.3, I],
          ...(DM ? [[-5, 2, -5, 10, 8.4, 1, G2], [-4.2, 8.6, -4.2, 8.4, 1.4, 8.4, G], [-0.4, 2, 4.05, 0.8, 4, 0.3, I], [-3.2, 6, 4.05, 6.4, 0.6, 0.3, I]] : [])],
          glow: [[-3, 4, 4.05, 2, 1, 0.3, E], [1, 4, 4.05, 2, 1, 0.3, E]] },
        armL: { p: [5, 22, 0], b: [[0, -12, -2, 4, 12, 4, A], [-0.3, -12.5, -2.3, 4.6, 4, 4.6, I], ...(DM ? [[-0.8, -2.5, -2.8, 5.6, 3.6, 5.6, G], [-0.5, -0.5, -2.5, 5, 1, 5, Au]] : [])], glow: [[0.5, -12.8, -1.5, 3, 0.6, 3, E], ...(DM ? [[4.35, -11, -1, 0.3, 2, 2, E]] : [])] },
        armR: { p: [-5, 22, 0], b: [[-4, -12, -2, 4, 12, 4, A], [-4.3, -12.5, -2.3, 4.6, 4, 4.6, I], ...(DM ? [[-4.8, -2.5, -2.8, 5.6, 3.6, 5.6, G], [-4.5, -0.5, -2.5, 5, 1, 5, Au]] : [])], glow: DM ? [[-3.5, -12.8, -1.5, 3, 0.6, 3, E], [-4.65, -11, -1, 0.3, 2, 2, E]] : [] },
        legL: { p: [2, 12, 0], b: [[-2, -12, -2, 4, 12, 4, A], [-2.3, -12, -2.6, 4.6, 3, 5, I]] },
        legR: { p: [-2, 12, 0], b: [[-2, -12, -2, 4, 12, 4, A], [-2.3, -12, -2.6, 4.6, 3, 5, I]] },
      }, 1 / 16 * (DM ? 1.35 : 1.1));
    }
    case 'pylon': {
      const E = '#3dff6a', E2 = '#a8ffbe', St = '#2a2f33', Au = '#c8a040';
      return build({
        core: { p: [0, 16, 0], glow: [[-2.5, -6, -2.5, 5, 12, 5, E], [-1.5, -8, -1.5, 3, 16, 3, E2]] },
        ring: { p: [0, 16, 0], b: [[-6, -0.6, -6, 12, 1.2, 1.2, St], [-6, -0.6, 4.8, 12, 1.2, 1.2, St], [-6, -0.6, -6, 1.2, 1.2, 12, St], [4.8, -0.6, -6, 1.2, 1.2, 12, St], [-0.6, -0.8, -6.4, 1.2, 1.6, 1.2, Au], [-0.6, -0.8, 5.2, 1.2, 1.6, 1.2, Au]] },
        ring2: { p: [0, 16, 0], b: [[-4.5, -0.4, -4.5, 9, 0.8, 0.8, St], [-4.5, -0.4, 3.7, 9, 0.8, 0.8, St], [-4.5, -0.4, -4.5, 0.8, 0.8, 9, St], [3.7, -0.4, -4.5, 0.8, 0.8, 9, St]] },
      }, 1 / 16 * 1.6);
    }
    case 'wyrm': {
      // NYXHAL's head: a horned bone skull-mask over void-black plates, rune-lit eyes, a jaw full of fangs.
      const C = WYRM_COL, T = '#fffaf0';
      return build({
        skull: { p: [0, 9, 0], b: [[-8, -3, -10, 16, 9, 14, C.plate], [-7, -2, 4, 14, 7, 10, C.bone], [-3, 5, -6, 6, 2, 17, C.bone2], [-8.5, 4, 1, 6, 2.6, 6, C.bone], [2.5, 4, 1, 6, 2.6, 6, C.bone],
          [-9.5, 5, -10, 3, 3, 10, C.bone], [-10.5, 7, -18, 2.4, 2.4, 9, C.bone2], [-11, 9, -21, 1.8, 4.5, 2.4, C.bone], [6.5, 5, -10, 3, 3, 10, C.bone], [8.1, 7, -18, 2.4, 2.4, 9, C.bone2], [9.2, 9, -21, 1.8, 4.5, 2.4, C.bone],
          [-10, -1, -5, 2, 2, 7, C.bone2], [8, -1, -5, 2, 2, 7, C.bone2], [-1.5, 6, -12, 3, 3, 6, C.bone2],
          [-5.5, -3.6, 11.5, 1.3, 1.8, 1.3, T], [4.2, -3.6, 11.5, 1.3, 1.8, 1.3, T], [-2.5, -3.2, 12.8, 1, 1.3, 1, T], [1.5, -3.2, 12.8, 1, 1.3, 1, T]],
          glow: [[-6, 2.2, 13.9, 3.2, 1.5, 0.4, C.rune2], [2.8, 2.2, 13.9, 3.2, 1.5, 0.4, C.rune2], [-0.8, 7.05, -9, 1.6, 0.3, 13, C.rune], [-3.2, 0.2, 13.9, 1.2, 0.8, 0.3, C.rune], [2, 0.2, 13.9, 1.2, 0.8, 0.3, C.rune],
            [-8.1, 0, -8, 0.3, 1.2, 10, C.rune], [7.8, 0, -8, 0.3, 1.2, 10, C.rune]] },
        jaw: { p: [0, -3, -2], parent: 'skull', b: [[-6.5, -3, 0, 13, 3, 15, C.bone2], [-5, 0, 12.5, 1.2, 1.6, 1.2, T], [3.8, 0, 12.5, 1.2, 1.6, 1.2, T], [-5.2, 0, 8, 1, 1.3, 1, T], [4.2, 0, 8, 1, 1.3, 1, T], [-1.5, -4, 2, 3, 1.2, 8, C.plate]],
          glow: [[-4.5, 0.05, 1, 9, 0.3, 11, C.rune]] },
      }, 1 / 16 * 2);
    }
  }
}

let NEXT = 1;
class Boss {
  constructor(type, x, y, z, id) {
    this.id = id ?? ('b' + NEXT++); this.type = type; this.info = BOSS_INFO[type]; this.boss = !!this.info.boss; this.isBoss = true;
    Object.assign(this, this.info.hero ? BOSS_HOOKS.model(type, this) : models(type));
    this.pos = V3(x, y, z); this.vel = V3(); this.target = this.pos.clone(); this.yaw = 0;
    this.hp = this.info.hp; this.maxHp = this.info.hp; this.deadT = -1; this.hurtT = 0;
    this.state = 'intro'; this.t = this.boss ? 2.5 : 0.2; this.atk = null; this.atkT = 0; this.cd = 2; this.age = 0; this.anim = 0;
    this.status = {}; this.onGround = false; this.phase = 1; this.netAnim = 0; this.airT = 0; this.flags = 0;
    this.w = this.info.w; this.h = this.info.h;
    this.root.position.copy(this.pos);
    if (SKIN_FILES[type]) dress(this);
  }
  get windup() { return this.atk && this.atkT > 0 ? this.atk : null; }
  get rage() { return this.boss && this.hp < this.maxHp * 0.5; }
}

export class BossManager {
  constructor(scene, ctx) { this.scene = scene; this.ctx = ctx; this.list = new Map(); this.authority = true; this.netT = 0; this.altarCD = new Map(); this.shieldTipT = 0; }
  get fx() { return this.ctx.fx(); }
  clear() { for (const b of [...this.list.values()]) this.remove(b); }
  remove(b) {
    if (b.info.hero && BOSS_HOOKS.remove) BOSS_HOOKS.remove(this, b);
    this.scene.remove(b.root); b.mat.dispose(); b.glow.dispose();
    if (b.beam) { this.scene.remove(b.beam); b.beam.geometry.dispose(); b.beam.material.dispose(); }
    if (b.shield) { b.shield.geometry.dispose(); b.shield.material.dispose(); }
    if (b.segs) disposeWyrm(b, this.scene);
    if (b.skinMats) { b.root.traverse(o => { if (o.isMesh && b.skinMats.includes(o.material)) o.geometry.dispose(); }); for (const m of b.skinMats) m.dispose(); b.skinMats[0].map.dispose(); }
    this.list.delete(b.id);
  }
  all() { return [...this.list.values()]; }
  active() { let best = null, bd = 1e9; const me = this.ctx.localPos(); if (!me) return null; for (const b of this.list.values()) if (b.boss && b.deadT < 0 && !b.calm) { const d = b.pos.distanceTo(me); if (d < 80 && d < bd) { bd = d; best = b; } } if (best && best.type === 'doom') { best.pylons = this.count('pylon'); best.shielded = best.pylons > 0; } return best; }
  vis(kind, args) { this.ctx.vis([kind, ...args]); }
  say(text) { this.ctx.say(text); }

  spawn(type, x, y, z, id) {
    const b = new Boss(type, x, y, z, id); this.list.set(b.id, b); this.scene.add(b.root);
    if (type === 'pylon') {
      b.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0x5dff86, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
      b.beam.visible = false; this.scene.add(b.beam);
    }
    if (type === 'wyrm') makeWyrmBody(b, this.scene);
    if (type === 'doom') {
      b.shield = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 1), new THREE.MeshBasicMaterial({ color: 0x3dff6a, transparent: true, opacity: 0.16, wireframe: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      b.shield.position.y = 1.5; b.shield.visible = false; b.root.add(b.shield);
    }
    return b;
  }

  // Called by main when a player uses an altar. Returns a message for the player.
  summon(kind, x, y, z) {
    const key = x + ',' + y + ',' + z;
    for (const b of this.list.values()) if (b.boss && b.deadT < 0 && b.type === kind) return 'is already awake!';
    if ((this.altarCD.get(key) || 0) > performance.now()) return 'The altar is still cold.';
    this.altarCD.set(key, performance.now() + 15000);
    const b = this.spawn(kind, x + 0.5, y + (kind === 'doom' ? 3 : 1), z + 0.5);
    b.state = 'intro'; b.t = 2.6; b.netAnim = ANIM.roar;
    this.vis('shell', [x + 0.5, y + 1.5, z + 0.5, kind === 'doom' ? GREEN : kind === 'queen' ? [0.7, 0.2, 1] : [1, 0.55, 0.15], 10, 1.2, 0.4]);
    this.vis('strike', [x + 0.5, y + 1, z + 0.5, kind === 'doom' ? GREEN : [1, 0.6, 0.2]]);
    this.ctx.shake(0.8);
    const lines = { golem: 'The ground shakes... THE GOLEM KING RISES!', queen: 'Thousands of legs skitter in the dark... THE HIVE QUEEN!', doom: 'DOOM: "You dare enter my citadel? Then face DOOM!"' };
    this.say(lines[kind]);
    return null;
  }
  // The final fight, in DOOM's Domain: he descends from his throne, fed by six pylons.
  summonDomain(x, y, z, pylons) {
    for (const b of this.list.values()) if (b.type === 'pylon') this.remove(b);
    const b = this.spawn('doom', x, y, z);
    b.domain = true; b.hp = b.maxHp = 600; b.state = 'intro'; b.t = 3.6; b.netAnim = ANIM.roar; b.yaw = 0;
    for (const [px, py, pz] of pylons) { const p = this.spawn('pylon', px, py, pz); p.state = 'fight'; p.t = 0; }
    this.vis('shell', [x, y + 1.4, z, GREEN, 14, 1.4, 0.4]); this.vis('strike', [x, y, z, GREEN]);
    for (const [px, py, pz] of pylons) this.vis('strike', [px, py, pz, GREEN]);
    this.ctx.shake(1.0); sfx('domain', { at: [x, y, z] }); sfx('roar', { at: [x, y + 1, z], delay: 0.6 });
    this.say('DOOM: "You came all this way to die in MY domain? So be it. Kneel before DOOM!"');
    setTimeout(() => this.say('His pylons blaze. While they stand, DOOM is shielded. Smash the floating crystals!'), 3800);
  }

  // NYXHAL: once DOOM is gone, using his throne again wakes what sleeps beneath it. It rises out of the void.
  summonWyrm(cx, cz) {
    if ([...this.list.values()].some(b => b.type === 'wyrm' && b.deadT < 0)) return 'is already awake!';
    const x = cx + 0.5, z = cz + 0.5, y = FLOOR - 26, sx = x + ARENA + 16;
    const b = this.spawn('wyrm', sx, y, z);
    b.home = V3(x, FLOOR, z); b.state = 'intro'; b.t = 4.4; b.netAnim = ANIM.roar; b.yaw = 0; b.mode = 'circle'; b.cd = 3;
    b.trail.length = 0; for (let k = 120; k >= 0; k--) b.trail.push(V3(sx, y + 1.1 - k * 0.25, z - k * 0.04));
    this.ctx.shake(1.2); sfx('boss_spawn', { at: [x, FLOOR, z], pitch: 0.7 });
    this.vis('shell', [sx, FLOOR, z, VOID, 18, 1.6, 0.4]);
    this.say('The void beneath the throne splits open... something VAST is rising.');
    setTimeout(() => this.say('NYXHAL, THE VOID WYRM, has awoken!'), 3200);
    setTimeout(() => this.say('Hit it whenever it swoops low. When it coils around the arena, its armour is open!'), 7500);
    return null;
  }

  update(dt) {
    const world = this.ctx.world(); if (!world) return;
    const players = this.ctx.players();
    if (BOSS_HOOKS.tick) BOSS_HOOKS.tick(this, dt, world, players);
    for (const b of [...this.list.values()]) {
      b.age += dt; b.hurtT = Math.max(0, b.hurtT - dt);
      for (const k in b.status) { b.status[k] -= dt; if (b.status[k] <= 0) delete b.status[k]; }
      if (b.deadT >= 0) { b.deadT += dt; this.dying(b, dt); if (b.deadT > (b.type === 'wyrm' ? 4.2 : b.type === 'doom' && b.domain ? 3.2 : b.info.hero ? 3.4 : 2.2)) this.remove(b); continue; }
      if (this.authority) {
        if (b.status.burn && Math.random() < dt) this.hurt(b, 1, null, 0);
        this.think(b, dt, world, players);
        if (!b.info.still && !b.info.ghost) this.physics(b, dt, world);
        let far = true; for (const p of players) if (p.pos.distanceTo(b.pos) < 110) far = false;
        if (far && !b.info.hero) { this.remove(b); continue; }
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
    if (b.info.fly || b.flying) { v.multiplyScalar(Math.max(0, 1 - dt * 2)); }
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
    b.airT = b.onGround ? 0 : b.airT + dt;
    if (blocked && b.onGround && !frozen && b.state !== 'burrow') v.y = b.type === 'queen' || b.type === 'spiderling' ? 11 : 9;
    if (blocked && b.type === 'golem' && b.state === 'charge') { // the Golem King smashes through walls
      const d = V3(Math.sin(b.yaw), 0, Math.cos(b.yaw));
      for (let y = 0; y < 4; y++) for (let s = -1; s <= 1; s++) { const x = Math.floor(p.x + d.x * 1.8 + d.z * s), z = Math.floor(p.z + d.z * 1.8 - d.x * s), yy = Math.floor(p.y) + y; const id = world.getBlock(x, yy, z); if (id && id !== B.BEDROCK && BLOCKS[id].hardness !== Infinity && TYPE[id] !== LIQUID) this.ctx.setBlock(x, yy, z, 0); }
    }
    if (b.domain) { // DOOM never leaves his arena
      const dx = p.x - (MAIN.x + 0.5), dz = p.z - (MAIN.z + 0.5), r = Math.hypot(dx, dz);
      if (r > ARENA + 6) { p.x -= dx / r * (r - ARENA - 6); p.z -= dz / r * (r - ARENA - 6); }
      if (p.y < FLOOR + 1) { p.y = FLOOR + 1; if (v.y < 0) v.y = 0; }
    }
    if (p.y < -20) b.hp = 0;
  }
  groundY(world, x, y, z) { const h = world.raycast(V3(x, y + 6, z), V3(0, -1, 0), 24); return h ? h.y + 1 : y; }

  // ---------- AI ----------
  think(b, dt, world, players) {
    if (b.type === 'pylon') return; // they just float there and feed DOOM
    if (b.info.hero) return BOSS_HOOKS.think(this, b, dt, world, players);
    let near = null, nd = 1e9;
    for (const p of players) { const d = p.pos.distanceTo(b.pos); if (d < nd) { nd = d; near = p; } }
    if (b.type === 'wyrm') {
      if (b.state === 'intro') { b.t -= dt; wyrmIntro(this, b, dt); if (b.t <= 0) { b.state = 'fight'; b.netAnim = 0; } return; }
      if (near) wyrmThink(this, b, dt, near, players, world);
      return;
    }
    const frozen = b.status.freeze || b.status.web || b.status.stun;
    if (b.state === 'intro') {
      b.t -= dt;
      if (b.type === 'doom') { if (Math.random() < dt * 14) this.fx.emit({ x: b.pos.x + rnd(1.2), y: b.pos.y + Math.random() * 3, z: b.pos.z + rnd(1.2), vx: 0, vy: 2, vz: 0, life: 0.6, color: GREEN, grav: 0, drag: 0, glow: true }); }
      else if (Math.random() < dt * 10) this.vis('burst', [b.pos.x, b.pos.y, b.pos.z, [[0.5, 0.45, 0.4], [0.35, 0.3, 0.25]], 6, 4, { glow: false, grav: 10 }]);
      if (b.t <= 0) { b.state = 'fight'; b.netAnim = 0; }
      return;
    }
    if (!near || frozen) return;
    const tp = near.pos, dx = tp.x - b.pos.x, dz = tp.z - b.pos.z, hd = Math.hypot(dx, dz);
    const face = (k = 4) => { b.yaw += wrap(Math.atan2(dx, dz) - b.yaw) * Math.min(1, dt * k); };
    const walk = spd => { face(); b.vel.x += (Math.sin(b.yaw) * spd - b.vel.x) * Math.min(1, dt * 6); b.vel.z += (Math.cos(b.yaw) * spd - b.vel.z) * Math.min(1, dt * 6); };
    const stop = () => { if (b.state === 'leap' || b.state === 'burrow') return; b.vel.x *= 0.85; b.vel.z *= 0.85; };
    if (b.info.fly) { const ty = tp.y + (b.type === 'doom' ? (b.state === 'slamUp' ? 9 : b.atk === 'meteor' || b.atk === 'rain' ? 7 : 4.5) : 2.5) + Math.sin(b.age * 1.3) * 0.6; b.vel.y += (ty - b.pos.y) * dt * 3; }
    // Phases: every boss turns nasty below half health; DOOM has three.
    const ph = b.type === 'doom' ? (b.hp > b.maxHp * 0.66 ? 1 : b.hp > b.maxHp * 0.33 ? 2 : 3) : b.boss ? (b.hp > b.maxHp * 0.5 ? 1 : 2) : 1;
    if (ph > b.phase) { b.phase = ph; this.phaseUp(b, players); return; }
    // DOOM's pylons: while any stands he slowly heals.
    if (b.type === 'doom' && b.domain) { const n = this.count('pylon'); if (n && b.hp < b.maxHp) b.hp = Math.min(b.maxHp, b.hp + dt * 0.5 * n); }
    // Current attack: wind-up, then strike.
    if (b.atk) {
      b.atkT -= dt; stop(); if (b.state !== 'burrow' && b.state !== 'leap') face(6);
      if (b.atkT <= 0 && !b.atkDone) { b.atkDone = true; this.strike(b, b.atk, near, players, world); b.atkEnd = b.atkEndDur || 0.6; }
      if (b.atkDone) { b.atkEnd -= dt; if (b.atkEnd <= 0 && b.state !== 'burrow' && b.state !== 'leap') { b.atk = null; b.cd = b.type === 'doom' ? [0, 2.0, 1.5, 1.0][b.phase] : b.boss ? (b.rage ? 1.0 : 1.6) : 1.2; } }
      if (b.state === 'charge') { b.vel.x = Math.sin(b.yaw) * (b.rage ? 16 : 13); b.vel.z = Math.cos(b.yaw) * (b.rage ? 16 : 13); this.contact(b, players, 7, 18); b.chargeT -= dt; if (b.chargeT <= 0) b.state = 'fight'; if (Math.random() < dt * 20) this.vis('burst', [b.pos.x, b.pos.y + 0.2, b.pos.z, [[0.5, 0.45, 0.4], [0.35, 0.3, 0.25]], 3, 3, { glow: false, grav: 8 }]); }
      if (b.state === 'leap') { if (b.onGround && b.airT === 0 && b.leapAge > 0.25) this.land(b, players, world); b.leapAge += dt; if (b.leapAge > 3) this.land(b, players, world); }
      if (b.state === 'burrow') this.burrowing(b, dt, near, players, world);
      return;
    }
    b.cd -= dt;
    const R = Math.random();
    switch (b.type) {
      case 'golem': {
        if (b.cd <= 0) {
          if (hd < 5) this.begin(b, b.rage && R < 0.5 ? 'stomp3' : 'slam', 1.0);
          else if (b.rage && hd > 8 && hd < 24 && R < 0.35) this.begin(b, 'leap', 0.8);
          else if (hd < 20 && R < 0.35) this.begin(b, 'quake', 0.9);
          else if (hd < 26 && R < 0.7) this.begin(b, 'boulder', 0.9);
          else if (hd < 22) this.begin(b, 'charge', 0.8);
        }
        if (hd > 3.5) walk(b.info.speed * (b.rage ? 1.35 : 1)); else stop();
        break;
      }
      case 'queen': {
        if (b.cd <= 0) {
          if (b.rage && R < 0.18) this.begin(b, 'screech', 0.8);
          else if (R < 0.3 && hd < 22) this.begin(b, R < 0.15 ? 'acid' : 'spit', 0.6);
          else if (R < 0.48 && hd > 5 && hd < 20) this.begin(b, 'burrow', 0.6);
          else if (R < 0.72 && hd < 14) this.begin(b, 'pounce', 0.7);
          else this.begin(b, 'brood', 1.0);
        }
        if (hd > 2.5) walk(b.info.speed * (b.rage ? 1.3 : 1)); else { stop(); this.contact(b, players, 3, 6, 1); }
        break;
      }
      case 'spiderling':
        if (hd > 1.2) walk(b.info.speed); else { stop(); if (b.cd <= 0) { b.cd = 1; this.hurtPlayer(near, 1.5, b.pos); } }
        break;
      case 'doombot':
        if (hd > 10) walk(b.info.speed); else stop(); face();
        if (b.cd <= 0 && hd < 30) { b.cd = 2.5 + Math.random(); this.bolt(b, near, 2.5, 22); }
        break;
      case 'doom': {
        // He circles you at range, drifting sideways, and backs off when you get close.
        if (hd > 12) walk(b.info.speed);
        else if (hd < 6) { face(); b.vel.x -= Math.sin(b.yaw) * dt * 8; b.vel.z -= Math.cos(b.yaw) * dt * 8; }
        else { face(); const s = Math.sin(b.age * 0.4) > 0 ? 1 : -1; b.vel.x += Math.cos(b.yaw) * s * dt * 3; b.vel.z -= Math.sin(b.yaw) * s * dt * 3; }
        if (b.cd <= 0) {
          const p3 = b.phase;
          if (p3 >= 3 && R < 0.18) this.begin(b, b.domain ? 'meteor' : 'rain', 1.2);
          else if (p3 >= 3 && R < 0.3) this.begin(b, 'rain', 1.2);
          else if (p3 >= 2 && R < 0.42) this.begin(b, 'beam', 1.1);
          else if (p3 >= 2 && R < 0.52) this.begin(b, 'vortex', 1.0);
          else if (p3 >= 2 && R < 0.6) this.begin(b, 'slam', 1.0);
          else if (R < 0.68) this.begin(b, 'teleport', 0.5);
          else if (R < 0.8) this.begin(b, 'orbs', 0.8);
          else if (R < 0.93 || this.count('doombot') >= 3) this.begin(b, 'bolts', 0.7);
          else this.begin(b, 'bots', 0.9);
        }
        break;
      }
    }
  }
  // A boss crossing into a new phase roars, blasts you back, and gets new tricks.
  phaseUp(b, players) {
    const q = b.pos;
    b.atk = 'roar'; b.atkT = 0; b.atkDone = true; b.atkEnd = 1.4; b.netAnim = ANIM.roar; b.state = 'fight';
    const col = b.type === 'doom' ? GREEN : b.type === 'wyrm' ? VOID : b.type === 'queen' ? [0.75, 0.3, 1] : [1, 0.45, 0.15];
    this.vis('shell', [q.x, q.y + b.h / 2, q.z, col, 12, 0.9, 0.5]); this.vis('ring', [q.x, q.y + 0.2, q.z, col, 12, 0.7]);
    this.ctx.shake(0.8); sfx('roar', { at: q, pitch: b.type === 'queen' ? 2.4 : b.type === 'wyrm' ? 0.7 : b.type === 'doom' ? 0.9 : 1.15 });
    for (const p of players) { const d = p.pos.distanceTo(q); if (d < 9) this.hurtPlayer(p, 2, q, 14); }
    const L = {
      golem: 'The Golem King roars! Molten cracks split his stone... he is ENRAGED!',
      queen: 'The Hive Queen shrieks! Her brood boils out of the walls... she is FRENZIED!',
      wyrm: 'NYXHAL screams! Its runes blaze white-hot... the void itself rages with it!',
      doom2: b.domain ? 'DOOM: "Enough games! Feel the full might of my domain!"' : 'DOOM: "Enough! Now you face my true power!"',
      doom3: b.domain ? 'DOOM: "The void itself obeys DOOM! The sky will fall on you!"' : 'DOOM: "The storm itself obeys DOOM!"',
    };
    this.say(L[b.type === 'doom' ? 'doom' + b.phase : b.type]);
    if (b.type === 'queen') for (let i = 0; i < 2; i++) { if (this.count('spiderling') >= 8) break; const s = this.spawn('spiderling', q.x + rnd(1.5), q.y + 0.5, q.z + rnd(1.5)); s.state = 'fight'; s.vel.set(rnd(6), 7, rnd(6)); }
    if (b.type === 'doom') { b.status = {}; const dir = q.clone(); this.vis('burst', [dir.x, dir.y + 1.4, dir.z, [GREEN, [1, 1, 1]], 60, 9, { grav: 0, life: 0.8 }]); }
  }
  count(type) { let n = 0; for (const b of this.list.values()) if (b.type === type && b.deadT < 0) n++; return n; }
  begin(b, atk, wind) {
    if (b.rage && b.type !== 'doom') wind *= 0.8;
    b.atk = atk; b.atkT = wind; b.atkDone = false; b.atkEndDur = 0.6; b.netAnim = ANIM[atk] || 0;
    // Telegraphs.
    const q = b.pos;
    if (atk === 'slam') this.vis('ring', [q.x, q.y + 0.2, q.z, [1, 0.3, 0.2], b.type === 'doom' ? 9 : 6.5, wind]);
    if (atk === 'stomp3') this.vis('ring', [q.x, q.y + 0.2, q.z, [1, 0.3, 0.2], 5.5, wind]);
    if (atk === 'beam') this.vis('burst', [q.x, q.y + 1.8, q.z, GREEN, 30, 1.5, { grav: 0, drag: 0, life: wind }]);
    if (atk === 'charge') sfx('boss_charge', { at: q });
    if (atk === 'beam') sfx('boss_beam', { at: q });
    if (atk === 'rain') this.say('DOOM raises his gauntlet to the sky...');
    if (atk === 'meteor') this.say('DOOM: "Look UP, little hero."');
    if (atk === 'slam' && b.type === 'doom') { b.state = 'slamUp'; }
    if (atk === 'quake') { const a = b.yaw; for (let i = 1; i <= 8; i++) { const x = q.x + Math.sin(a) * (1.5 + i * 1.7), z = q.z + Math.cos(a) * (1.5 + i * 1.7); this.vis('ring', [x, q.y + 0.15, z, [1, 0.45, 0.15], 1.4, wind]); } }
    if (atk === 'leap') { this.say('The Golem King crouches... he\'s going to JUMP!'); this.vis('burst', [q.x, q.y + 0.3, q.z, [[0.5, 0.45, 0.4], [0.35, 0.3, 0.25]], 14, 4, { glow: false, grav: 9 }]); }
    if (atk === 'burrow') this.vis('burst', [q.x, q.y + 0.3, q.z, [[0.45, 0.35, 0.25], [0.3, 0.22, 0.15]], 20, 4, { glow: false, grav: 9 }]);
    if (atk === 'screech') this.vis('ring', [q.x, q.y + 0.6, q.z, [0.75, 0.3, 1], 9, wind]);
    if (atk === 'orbs') for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; this.vis('burst', [q.x + Math.cos(a) * 1.8, q.y + 1.5, q.z + Math.sin(a) * 1.8, GREEN, 4, 0.5, { grav: 0, life: wind }]); }
    if (atk === 'vortex') { this.vis('ring', [q.x, q.y + 0.6, q.z, [0.1, 0.6, 0.25], 16, wind]); this.say('DOOM: "Come closer..."'); }
    sfx(b.type === 'queen' ? 'zap' : 'boss_charge', { at: q, vol: 0.55, pitch: b.type === 'queen' ? 1.4 : 1 });
  }
  slamAt(b, q, r, dmg, col, players) {
    this.vis('slam', [q.x, q.y, q.z, r / 5]); this.vis('ring', [q.x, q.y + 0.2, q.z, col, r + 3, 0.6]);
    this.ctx.shake(0.9); sfx('boss_slam', { at: q }); playSound('stone', 'dig', q);
    for (const p of players) { const d = p.pos.distanceTo(q); if (d < r) this.hurtPlayer(p, dmg * (1 - d / r / 2), q, 14); }
  }
  strike(b, atk, near, players, world) {
    const q = b.pos, tp = near.pos;
    switch (atk) {
      case 'slam': {
        if (b.type === 'doom') { b.state = 'fight'; b.vel.y = -30; }
        this.slamAt(b, q.clone(), b.type === 'doom' ? 9 : 6.5, 7, b.type === 'doom' ? GREEN : [1, 0.6, 0.3], players);
        break;
      }
      case 'stomp3': {
        b.atkEndDur = 1.6;
        for (let i = 0; i < 3; i++) setTimeout(() => { if (b.deadT < 0) { b.stompN = i; this.slamAt(b, b.pos.clone(), 5.5, 4.5, [1, 0.5, 0.2], this.ctx.players()); } }, i * 500);
        break;
      }
      case 'quake': {
        // A crack runs along the ground toward you and rock spikes burst out of it, one after another.
        b.atkEndDur = 1.1;
        const a = b.yaw, ox = q.x, oy = q.y, oz = q.z;
        for (let i = 1; i <= 8; i++) setTimeout(() => {
          if (b.deadT >= 0) return;
          const x = ox + Math.sin(a) * (1.5 + i * 1.7), z = oz + Math.cos(a) * (1.5 + i * 1.7), y = this.groundY(world, x, oy, z);
          this.vis('slam', [x, y, z, 0.45]); this.vis('burst', [x, y + 0.5, z, [[0.55, 0.5, 0.45], [1, 0.5, 0.15]], 14, 7, { glow: false, grav: 16, life: 0.7 }]);
          sfx('slam', { at: [x, y, z], k: 0.55 });
          for (const p of this.ctx.players()) if (Math.hypot(p.pos.x - x, p.pos.z - z) < 1.8 && Math.abs(p.pos.y - y) < 3) this.hurtPlayer(p, 5, V3(x, y - 2, z), 11);
        }, i * 90);
        this.ctx.shake(0.4); break;
      }
      case 'leap': {
        const d = V3(tp.x - q.x, tp.y - q.y, tp.z - q.z), T = 1.1;
        b.vel.set(d.x / T, 14 * T + d.y / T, d.z / T); b.state = 'leap'; b.leapAge = 0; b.atkEndDur = 9;
        sfx('pw_whoosh', { at: q, pitch: 0.5 }); sfx('roar', { at: q, len: 0.5, pitch: 1.2 }); break;
      }
      case 'boulder': {
        const n = b.rage ? 3 : 1;
        for (let k = 0; k < n; k++) {
          const o = V3(q.x, q.y + b.h + 0.6, q.z), t = V3(tp.x + (k ? rnd(4) : 0), tp.y + 0.8, tp.z + (k ? rnd(4) : 0)), d = t.clone().sub(o); const dist = Math.hypot(d.x, d.z);
          const time = Math.max(0.6, dist / 22), v = V3(d.x / time, d.y / time + 7 * time, d.z / time);
          this.proj(b, 'rock', o, v, 14, [0.6, 0.55, 0.5], 6, 3, 2);
        }
        playTone(80, 0.3, 'sawtooth', 0.12); break;
      }
      case 'charge': b.state = 'charge'; b.chargeT = 1.3; b.atkEndDur = 1.3; this.say('The Golem King charges!'); break;
      case 'spit': for (let i = -1; i <= 1; i++) { const o = V3(q.x, q.y + 1.2, q.z), d = V3(tp.x - o.x + i * 1.5, tp.y + 1 - o.y, tp.z - o.z).normalize(); this.proj(b, 'web', o, d.multiplyScalar(26), 3, [1, 1, 1], 2, 0, 0, true); } playTone(1500, 0.1, 'triangle', 0.06); break;
      case 'acid': {
        // Lobbed globs of acid that leave a hissing puddle behind.
        for (let i = 0; i < 3; i++) {
          const o = V3(q.x, q.y + 1.6, q.z), t = V3(tp.x + rnd(i ? 3 : 0.5), tp.y, tp.z + rnd(i ? 3 : 0.5)), d = t.clone().sub(o), dist = Math.hypot(d.x, d.z);
          const time = Math.max(0.5, dist / 16), v = V3(d.x / time, d.y / time + 7 * time, d.z / time);
          this.proj(b, 'orb', o, v, 14, [0.55, 1, 0.15], 2, 1.6, 0, false, null, P => this.puddle(P));
        }
        playTone(400, 0.2, 'square', 0.06); break;
      }
      case 'pounce': { const d = V3(tp.x - q.x, 0, tp.z - q.z), l = d.length() || 1; b.vel.set(d.x / l * 15, 12, d.z / l * 15); b.pounceHit = new Set(); b.state = 'pounce'; b.atkEndDur = 1; setTimeout(() => { if (b.state === 'pounce') b.state = 'fight'; }, 1000); playTone(700, 0.2, 'square', 0.08); break; }
      case 'burrow': {
        // She digs in, a trail of dirt hunts you down from below, then she bursts up under your feet.
        b.state = 'burrow'; b.burrowT = 2.4; b.atkEndDur = 9; b.flags |= 1;
        this.vis('slam', [q.x, q.y, q.z, 0.6]); playSound('dirt', 'dig'); playTone(200, 0.4, 'sawtooth', 0.06);
        break;
      }
      case 'screech': {
        b.atkEndDur = 0.9;
        this.vis('shell', [q.x, q.y + 1, q.z, [0.75, 0.3, 1], 10, 0.5, 0.5]); this.ctx.shake(0.6);
        sfx('roar', { at: q, pitch: 2.8, len: 0.6 }); playTone(2400, 0.5, 'square', 0.02);
        for (const p of players) { const d = p.pos.distanceTo(q); if (d < 10) { this.hurtPlayer(p, 2, q, 16); } }
        for (let i = 0; i < 2; i++) { if (this.count('spiderling') >= 8) break; const s = this.spawn('spiderling', q.x + rnd(1.5), q.y + 0.5, q.z + rnd(1.5)); s.state = 'fight'; s.vel.set(rnd(6), 7, rnd(6)); }
        break;
      }
      case 'brood': for (let i = 0; i < (b.rage ? 4 : 3); i++) { if (this.count('spiderling') >= 8) break; const s = this.spawn('spiderling', q.x + rnd(1.5), q.y + 0.5, q.z + rnd(1.5)); s.state = 'fight'; s.vel.set(rnd(5), 6, rnd(5)); } this.vis('burst', [q.x, q.y + 1, q.z, [[0.25, 0.2, 0.3], [0.5, 0.2, 0.6]], 30, 4, { glow: false, grav: 6 }]); playTone(2000, 0.3, 'square', 0.03); break;
      case 'bolts': for (let i = 0; i < 3 + b.phase; i++) setTimeout(() => { if (b.deadT < 0) this.bolt(b, players[Math.floor(Math.random() * players.length)] || near, 4, 18, true); }, i * 160); this.vis('ring', [q.x, q.y + 1.6, q.z, GREEN, 2, 0.3]); break;
      case 'orbs': {
        // Eight orbs bloom out of a ring around him, then curve in on you.
        b.atkEndDur = 0.8;
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2, o = V3(q.x + Math.cos(a) * 1.8, q.y + 1.5, q.z + Math.sin(a) * 1.8), v = V3(Math.cos(a), 0.25, Math.sin(a)).multiplyScalar(11);
          const p = players[i % players.length] || near;
          this.proj(b, 'orb', o, v, 0, GREEN, 2.5, 1.4, 0, false, p);
        }
        sfx('pw_dark', { at: q }); sfx('pw_magic', { at: q, pitch: 0.7 }); break;
      }
      case 'vortex': {
        // Pulls everyone in toward him for a moment, then detonates.
        b.atkEndDur = 2.1;
        for (let i = 0; i < 8; i++) setTimeout(() => {
          if (b.deadT >= 0) return; const c = b.pos;
          this.vis('ring', [c.x, c.y + 0.6, c.z, [0.1, 0.7, 0.3], 14 - i * 1.5, 0.25]);
          for (const p of this.ctx.players()) { const d = p.pos.distanceTo(c); if (d < 18 && d > 2.5) { const away = p.pos.clone().sub(c).normalize(); this.hurtPlayer(p, 0, p.pos.clone().add(away), 4.5); } }
          playTone(200 + i * 40, 0.15, 'sine', 0.05);
        }, i * 190);
        setTimeout(() => {
          if (b.deadT >= 0) return; const c = b.pos.clone();
          this.vis('shell', [c.x, c.y + 1.2, c.z, GREEN, 6, 0.4, 0.6]); this.vis('explode', [c.x, c.y + 1.2, c.z, GREEN]); this.ctx.shake(0.8);
          for (const p of this.ctx.players()) { const d = p.pos.distanceTo(c); if (d < 5.5) this.hurtPlayer(p, 7, c, 16); }
        }, 1650);
        break;
      }
      case 'meteor': {
        // Green meteors fall out of the void onto wherever you're standing.
        b.atkEndDur = 2.4;
        for (let i = 0; i < 8; i++) {
          const p = players[i % players.length] || near; const x = p.pos.x + (i ? rnd(8) : 0), z = p.pos.z + (i ? rnd(8) : 0);
          const y = this.groundY(world, x, p.pos.y, z);
          setTimeout(() => { if (b.deadT >= 0) return; this.vis('ring', [x, y + 0.1, z, GREEN, 2.6, 1.0]); this.proj(b, 'rock', V3(x + rnd(3), y + 28, z + rnd(3)), V3(rnd(1.5), -26, rnd(1.5)), 10, [0.3, 0.9, 0.4], 6, 2.8, 0); }, i * 230);
        }
        playTone(40, 1.5, 'sawtooth', 0.12); break;
      }
      case 'bots': for (let i = 0; i < 2; i++) { const s = this.spawn('doombot', q.x + rnd(3), q.y + 1, q.z + rnd(3)); s.state = 'fight'; this.vis('strike', [s.pos.x, s.pos.y, s.pos.z, GREEN]); } this.say('DOOM: "Doombots! Destroy them!"'); break;
      case 'beam': {
        // Sweeping gauntlet beam: several ticks.
        b.atkEndDur = 1.4;
        for (let i = 0; i < 7; i++) setTimeout(() => {
          if (b.deadT >= 0) return;
          const o = V3(b.pos.x, b.pos.y + 1.9, b.pos.z), sweep = (i - 3) * 0.12, a = b.yaw + sweep, d = V3(Math.sin(a), (tp.y + 1 - o.y) / Math.max(4, b.pos.distanceTo(tp)), Math.cos(a)).normalize();
          const hit = world.raycast(o, d, 40), end = hit ? V3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5) : o.clone().addScaledVector(d, 40);
          this.vis('beam', [o.x, o.y, o.z, end.x, end.y, end.z, GREEN, 0.3, 0.2]); this.vis('beam', [o.x, o.y, o.z, end.x, end.y, end.z, [1, 1, 1], 0.1, 0.2]);
          this.vis('burst', [end.x, end.y, end.z, GREEN, 10, 4, { grav: 1, life: 0.4 }]);
          for (const p of players) { const c = p.pos.clone().add(V3(0, 1, 0)), t = Math.max(0, Math.min(40, c.clone().sub(o).dot(d))); if (o.clone().addScaledVector(d, t).distanceTo(c) < 1.4 && (!hit || t < hit.t + 1)) this.hurtPlayer(p, 3, o, 6); }
          if (!b.domain && hit && hit.id !== B.BEDROCK && BLOCKS[hit.id].hardness !== Infinity && Math.random() < 0.5) this.ctx.setBlock(hit.x, hit.y, hit.z, 0);
          playTone(150 + i * 10, 0.12, 'sawtooth', 0.06);
        }, i * 140);
        break;
      }
      case 'rain': {
        b.atkEndDur = 2.2;
        for (let i = 0; i < 12; i++) {
          const p = players[i % players.length] || near; const x = p.pos.x + rnd(7), z = p.pos.z + rnd(7);
          const y = this.groundY(world, x, p.pos.y, z);
          setTimeout(() => this.vis('ring', [x, y + 0.1, z, GREEN, 1.8, 0.7]), i * 120);
          setTimeout(() => { if (b.deadT >= 0) return; this.vis('strike', [x, y, z, GREEN]); for (const pp of this.ctx.players()) if (Math.hypot(pp.pos.x - x, pp.pos.z - z) < 2.4) this.hurtPlayer(pp, 6, V3(x, y, z), 8); }, i * 120 + 700);
        }
        break;
      }
      case 'teleport': {
        const a = Math.random() * Math.PI * 2; let to = V3(tp.x + Math.cos(a) * 10, tp.y + 4, tp.z + Math.sin(a) * 10);
        if (b.domain) { const dx = to.x - MAIN.x, dz = to.z - MAIN.z, r = Math.hypot(dx, dz); if (r > ARENA - 2) { to.x = MAIN.x + dx / r * (ARENA - 2); to.z = MAIN.z + dz / r * (ARENA - 2); } to.y = Math.max(to.y, FLOOR + 3); }
        this.vis('shell', [q.x, q.y + 1.3, q.z, GREEN, 3, 0.4, 0.6]); this.vis('burst', [q.x, q.y + 1.3, q.z, GREEN, 40, 4, { grav: 0 }]);
        b.pos.copy(to); b.target.copy(to);
        this.vis('shell', [to.x, to.y + 1.3, to.z, GREEN, 3, 0.4, 0.6]); playTone(300, 0.3, 'sine', 0.08);
        if (b.phase >= 2) setTimeout(() => { if (b.deadT < 0) this.bolt(b, near, 4, 20, true); }, 250); // and fires as he reappears
        break;
      }
    }
    if (b.state === 'pounce') this.contact(b, players, 6, 10);
  }
  // The Golem King comes down out of his leap.
  land(b, players, world) {
    b.state = 'fight'; b.atkEnd = 0.7; b.atkEndDur = 0.7;
    this.slamAt(b, b.pos.clone(), 7.5, 8, [1, 0.5, 0.2], players);
    this.vis('burst', [b.pos.x, b.pos.y + 0.3, b.pos.z, [[0.55, 0.5, 0.45], [1, 0.5, 0.15]], 40, 9, { glow: false, grav: 14, life: 0.9 }]);
    this.ctx.shake(1.1);
  }
  // The Hive Queen tunnelling toward her target.
  burrowing(b, dt, near, players, world) {
    b.burrowT -= dt;
    const dx = near.pos.x - b.pos.x, dz = near.pos.z - b.pos.z, l = Math.hypot(dx, dz) || 1, sp = b.rage ? 11 : 9;
    if (l > 0.6) { b.vel.x = dx / l * sp; b.vel.z = dz / l * sp; } else { b.vel.x *= 0.5; b.vel.z *= 0.5; }
    b.yaw = Math.atan2(dx, dz);
    if (Math.random() < dt * 16) this.vis('burst', [b.pos.x + rnd(0.6), b.pos.y + 0.1, b.pos.z + rnd(0.6), [[0.45, 0.35, 0.25], [0.3, 0.22, 0.15]], 3, 3, { glow: false, grav: 12, life: 0.5 }]);
    if (Math.random() < dt * 5) playSound('dirt', 'dig');
    if (b.burrowT <= 0 || l < 0.9) {
      b.state = 'fight'; b.flags &= ~1; b.atkEnd = 0.8; b.atkEndDur = 0.8; b.vel.set(0, 12, 0);
      const q = b.pos;
      this.vis('slam', [q.x, q.y, q.z, 1.0]); this.vis('burst', [q.x, q.y + 0.5, q.z, [[0.45, 0.35, 0.25], [0.5, 0.2, 0.6]], 40, 8, { glow: false, grav: 14, life: 0.9 }]);
      this.ctx.shake(0.7); playTone(160, 0.4, 'sawtooth', 0.12);
      for (const p of players) if (Math.hypot(p.pos.x - q.x, p.pos.z - q.z) < 2.8 && Math.abs(p.pos.y - q.y) < 3) this.hurtPlayer(p, 7, V3(q.x, q.y - 2, q.z), 14);
    }
  }
  // A hissing acid puddle that hurts anyone standing in it for a few seconds.
  puddle(P) {
    const w = this.ctx.world(), y = w ? this.groundY(w, P.x, P.y, P.z) : P.y;
    for (let i = 0; i < 8; i++) setTimeout(() => {
      this.vis('ring', [P.x, y + 0.08, P.z, [0.55, 1, 0.15], 2.0, 0.5]);
      this.vis('burst', [P.x + rnd(1), y + 0.1, P.z + rnd(1), [0.55, 1, 0.15], 4, 1.5, { grav: -2, life: 0.5 }]);
      for (const p of this.ctx.players()) if (Math.hypot(p.pos.x - P.x, p.pos.z - P.z) < 2 && Math.abs(p.pos.y - y) < 1.5) this.hurtPlayer(p, 1, null, 0);
    }, i * 450);
    playTone(900, 0.4, 'triangle', 0.03);
  }
  contact(b, players, dmg, knock, cd) {
    b.contactCD = (b.contactCD || 0) - 0.016;
    if (b.contactCD > 0) return;
    for (const p of players) if (p.pos.distanceTo(b.pos.clone().add(V3(0, b.h / 3, 0))) < b.w * 0.75 + 0.9) { this.hurtPlayer(p, dmg, b.pos, knock); b.contactCD = cd || 0.8; }
  }
  // A homing-ish green bolt / projectile that hurts players.
  bolt(b, p, dmg, speed, homing) {
    const o = V3(b.pos.x, b.pos.y + b.h * 0.75, b.pos.z), t = V3(p.pos.x, p.pos.y + 1, p.pos.z), d = t.sub(o).normalize();
    this.proj(b, 'orb', o, d.multiplyScalar(speed), 0, GREEN, dmg, 1.5, 0, false, homing ? p : null);
    playTone(500, 0.1, 'sawtooth', 0.04);
  }
  proj(b, shape, o, v, grav, col, dmg, aoe, blocks, web, homing, onLand) {
    const players = () => this.ctx.players();
    this.vis('proj', [shape, o.x, o.y, o.z, v.x, v.y, v.z, col, grav, v.length(), 0, 4]);
    // Host-only damage copy (invisible): checks distance to players each frame.
    this.fx.projectile({ pos: o.clone(), vel: v.clone(), grav, mesh: null, life: 4,
      trail: (fx, pr, dt) => {
        if (homing && homing.pos) { pr.age = (pr.age || 0) + dt; if (pr.age > 0.35) { const want = V3(homing.pos.x, homing.pos.y + 1, homing.pos.z).sub(pr.pos).normalize().multiplyScalar(pr.vel.length()); pr.vel.lerp(want, Math.min(1, dt * 1.6)); } }
        for (const p of players()) if (p.pos.clone().add(V3(0, 0.9, 0)).distanceTo(pr.pos) < 1.1) { pr.life = 0; pr.hitPlayer = p; }
      },
      onHit: (hit, pr) => {
        const P = pr.pos;
        if (shape === 'rock') { this.vis('slam', [P.x, P.y, P.z, 0.6]); this.ctx.shake(0.3); }
        for (const p of players()) { const d = p.pos.clone().add(V3(0, 0.9, 0)).distanceTo(P); if (d < Math.max(1.3, aoe)) { this.hurtPlayer(p, dmg, P, 6); if (web) this.ctx.webPlayer(p); } }
        if (blocks && hit) { const w = this.ctx.world(); for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) { if (Math.random() < 0.35) continue; const x = Math.floor(P.x) + dx, y = Math.floor(P.y) + dy, z = Math.floor(P.z) + dz, id = w.getBlock(x, y, z); if (id && id !== B.BEDROCK && BLOCKS[id].hardness !== Infinity && TYPE[id] !== LIQUID) this.ctx.setBlock(x, y, z, 0); } }
        if (web && hit && !pr.hitPlayer) { const w = this.ctx.world(); const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz; if (!w.getBlock(x, y, z)) this.ctx.setBlock(x, y, z, B.WEB); }
        if (onLand) onLand(P.clone());
      } });
  }
  hurtPlayer(p, n, from, knock = 6) { this.ctx.hurtPlayer(p, n, from, knock); }

  // ---------- damage ----------
  hurt(b, dmg, from, knock = 4) {
    if (b.deadT >= 0 || b.state === 'intro' || b.state === 'burrow') return;
    if (b.info.hero) { dmg = BOSS_HOOKS.hurt(this, b, dmg, from); if (!(dmg > 0)) return; }
    if (b.type === 'doom' && b.domain && this.count('pylon') > 0) {
      dmg *= 0.12; // his pylons shield him
      const q = b.pos; this.vis('shell', [q.x, q.y + 1.5, q.z, GREEN, 1.9, 0.25, 0.5]); playTone(1200, 0.06, 'square', 0.04);
      if ((this.shieldTipT -= 1) <= 0) { this.shieldTipT = 12; this.say('DOOM: "Ha! My pylons shield me. You cannot hurt DOOM!"'); }
    }
    if (b.type === 'wyrm' && b.mode === 'perched') dmg *= 1.6; // coiled on the ground, its armour is open
    b.hp -= dmg; b.hurtT = 0.25;
    if (from && knock && !b.info.still) { const dx = b.pos.x - from.x, dz = b.pos.z - from.z, l = Math.hypot(dx, dz) || 1, k = b.boss ? 0.15 : 0.8; b.vel.x += dx / l * knock * k; b.vel.z += dz / l * knock * k; }
    if (Math.random() < 0.3) playTone(b.type === 'queen' ? 700 : b.type === 'pylon' ? 1600 : 110, 0.12, b.type === 'pylon' ? 'triangle' : 'sawtooth', 0.06);
    if (b.hp <= 0) this.kill(b);
  }
  setStatus(b, s, t) { if (b.info.still) return; b.status[s] = Math.max(b.status[s] || 0, t * (b.boss ? 0.35 : 1)); }
  kill(b) {
    b.deadT = 0; b.atk = null;
    if (b.info.hero) { BOSS_HOOKS.kill(this, b); return; }
    const q = b.pos;
    if (b.type === 'pylon') {
      this.vis('explode', [q.x, q.y + 1, q.z, GREEN]); this.vis('shell', [q.x, q.y + 1, q.z, [0.8, 1, 0.85], 5, 0.6, 0.6]);
      this.ctx.shake(0.6); playTone(1800, 0.3, 'triangle', 0.05); sfx('explosion', { at: q, k: 0.8 });
      const left = this.count('pylon'), doom = [...this.list.values()].find(o => o.type === 'doom' && o.deadT < 0);
      if (!doom) return;
      if (left > 0) this.say(`A pylon shatters! ${left} left.`);
      else {
        this.say('DOOM: "NO! My pylons! You will PAY for that!"');
        setTimeout(() => this.say('His shield is down. Hit him with everything!'), 1800);
        if (doom) { doom.status.stun = 3; this.vis('shell', [doom.pos.x, doom.pos.y + 1.5, doom.pos.z, [1, 1, 1], 4, 0.6, 0.6]); }
      }
      if (doom) this.vis('beam', [q.x, q.y + 1, q.z, doom.pos.x, doom.pos.y + 1.5, doom.pos.z, [1, 1, 1], 0.25, 0.4]);
      return;
    }
    if (b.type === 'wyrm') {
      const c = b.home || q, drop = (id, n) => this.ctx.drop(id, n, c.x, c.y + 1.5, c.z);
      this.vis('shell', [q.x, q.y + 1.5, q.z, [1, 1, 1], 18, 1.4, 0.5]); this.vis('explode', [q.x, q.y + 1.5, q.z, VOID]);
      this.ctx.shake(1.5); sfx('roar', { at: q, pitch: 0.6, len: 2 }); sfx('explosion', { at: q, delay: 0.8 });
      this.say('NYXHAL lets out a final, world-shaking scream... and comes apart into the void!');
      drop(230, 1); drop(B.DIAMOND_ORE, 14); drop(B.GOLD_BLOCK, 8);
      for (let i = 0; i < 6; i++) setTimeout(() => this.vis('strike', [c.x + rnd(9), c.y, c.z + rnd(9), VOID]), 400 + i * 380);
      this.ctx.bossDefeated('wyrm');
      return;
    }
    if (b.boss) {
      this.vis('shell', [q.x, q.y + 1.5, q.z, [1, 1, 1], 14, 1.2, 0.5]); this.vis('explode', [q.x, q.y + 1.5, q.z, b.type === 'doom' ? GREEN : [1, 0.6, 0.2]]);
      this.ctx.shake(1.2);
      this.say({ golem: 'The Golem King crumbles to rubble!', queen: 'The Hive Queen is slain!', doom: b.domain ? 'DOOM: "Impossible... DOOM... cannot... FALL!"' : 'DOOM: "This... is not... the end... DOOM is ETERNAL!"' }[b.type]);
      const drop = (id, n) => this.ctx.drop(id, n, q.x, q.y + 1, q.z);
      drop(b.info.drop, 1); drop(B.DIAMOND_ORE, b.type === 'doom' ? (b.domain ? 10 : 6) : 3); drop(B.GOLD_BLOCK, b.type === 'doom' ? (b.domain ? 5 : 3) : 1);
      if (b.domain) for (let i = 0; i < 4; i++) setTimeout(() => { this.vis('strike', [q.x + rnd(6), q.y - 3, q.z + rnd(6), GREEN]); this.ctx.shake(0.5); }, 300 + i * 450);
      // Minions go down with their master.
      for (const o of this.list.values()) if (!o.boss && o.deadT < 0 && ((b.type === 'queen' && o.type === 'spiderling') || (b.type === 'doom' && (o.type === 'doombot' || o.type === 'pylon')))) this.kill(o);
      this.ctx.bossDefeated(b.type);
    } else this.vis('burst', [q.x, q.y + 0.5, q.z, b.type === 'doombot' ? [[0.6, 0.65, 0.7], GREEN] : [[0.3, 0.2, 0.35], [0.5, 0.1, 0.1]], 20, 4, { glow: false, grav: 9 }]);
  }
  dying(b, dt) {
    if (b.info.hero) { BOSS_HOOKS.dying(this, b, dt); return; }
    if (b.type === 'wyrm') { wyrmDying(this, b, dt); return; }
    if (b.type === 'pylon') { b.root.scale.setScalar(Math.max(0.01, 1 - b.deadT * 3)); if (b.beam) b.beam.visible = false; return; }
    if (b.type === 'doom') {
      // DOOM doesn't topple: he hangs in the air, convulsing, cracking with light, then bursts.
      b.root.visible = true; b.root.position.copy(b.pos); b.inner.position.set(rnd(0.06), Math.min(1.5, b.deadT * 0.5), rnd(0.06));
      b.P.armL.rotation.set(-2.6 + rnd(0.3), 0, 0.4); b.P.armR.rotation.set(-2.6 + rnd(0.3), 0, -0.4); b.P.head.rotation.x = -0.6;
      if (b.shield) b.shield.visible = false;
      if (Math.random() < dt * 30) this.fx.emit({ x: b.pos.x + rnd(0.6), y: b.pos.y + 0.5 + Math.random() * 3, z: b.pos.z + rnd(0.6), vx: rnd(5), vy: rnd(5), vz: rnd(5), life: 0.6, color: Math.random() < 0.5 ? GREEN : [1, 1, 1], grav: 0, drag: 1, glow: true, size: 0.2 });
      b.mat.emissive.setRGB(0.2 + Math.random() * 0.3, 0.6 + Math.random() * 0.4, 0.3); if (b.skinMats) for (const m of b.skinMats) m.emissive.copy(b.mat.emissive);
      const end = b.domain ? 3.0 : 2.0;
      if (b.deadT > end && !b.burst) { b.burst = true; this.fx.burst(b.pos.x, b.pos.y + 1.5, b.pos.z, [GREEN, [1, 1, 1]], 80, 12, { grav: 0, life: 1 }); b.root.visible = false; }
      return;
    }
    b.root.visible = true;
    b.root.rotation.z = Math.min(1, b.deadT * 1.5) * (b.type === 'queen' || b.type === 'spiderling' ? Math.PI : Math.PI / 2);
    b.inner.position.y = -Math.min(1, b.deadT) * 0.4;
    if (b.boss && Math.random() < dt * 12) this.fx.burst(b.pos.x + rnd(1), b.pos.y + Math.random() * b.h, b.pos.z + rnd(1), [[1, 0.9, 0.6], [0.5, 0.45, 0.4]], 6, 4, { grav: 6, life: 0.6 });
  }

  // ---------- animation ----------
  animate(b, dt) {
    if (b.info.hero) { BOSS_HOOKS.animate(this, b, dt); return; }
    const P = b.P; b.root.position.copy(b.pos); b.root.rotation.set(0, b.yaw, 0); b.inner.position.set(0, 0, 0);
    const spd = Math.hypot(b.vel.x, b.vel.z); b.anim += dt * (2 + spd * 1.2);
    for (const p of Object.values(P)) { p.rotation.set(0, 0, 0); p.position.copy(p.userData.rest); p.scale.setScalar(1); }
    const s = b.anim, t = b.age, a = Math.min(1, spd / 3), code = this.authority ? (b.atk || b.state === 'intro' ? b.netAnim : 0) : b.netAnim;
    if (b.netAnim !== b.lastAnim) { b.animT = 0; b.lastAnim = b.netAnim; } else b.animT = (b.animT || 0) + dt;
    const wind = this.authority ? (b.atk && !b.atkDone ? 1 : 0) : (b.netAnim && b.animT < 0.6 ? 1 : 0);
    const frozen = b.status.freeze ? [0.2, 0.45, 0.8] : b.status.web ? [0.5, 0.5, 0.5] : b.status.burn ? [0.6, 0.25, 0] : null;
    // Head tracking: bosses keep their eyes on you.
    const me = this.ctx.localPos();
    const look = me && P.head ? clamp(wrap(Math.atan2(me.x - b.pos.x, me.z - b.pos.z) - b.yaw), -0.8, 0.8) : 0;
    const burrowed = (b.flags & 1) || b.state === 'burrow';
    b.root.visible = !burrowed;
    let emi = [0, 0, 0];
    if (b.type === 'golem') {
      // Heavy, deliberate steps: the body dips with each footfall and the arms swing like boulders.
      P.legL.rotation.x = Math.sin(s) * 0.55 * a; P.legR.rotation.x = -Math.sin(s) * 0.55 * a;
      P.armL.rotation.x = -Math.sin(s) * 0.45 * a; P.armR.rotation.x = Math.sin(s) * 0.45 * a;
      P.body.rotation.z = Math.sin(s) * 0.05 * a; P.body.rotation.y = Math.sin(s) * 0.06 * a;
      b.inner.position.y = -Math.abs(Math.sin(s)) * 0.1 * a + Math.sin(t * 1.4) * 0.015;
      P.body.scale.set(1, 1 + Math.sin(t * 1.4) * 0.012, 1);
      P.armL.rotation.z = -0.06 - Math.sin(t * 1.4) * 0.03; P.armR.rotation.z = 0.06 + Math.sin(t * 1.4) * 0.03;
      P.head.rotation.y = look * 0.8; P.head.rotation.x = 0.05;
      P.jaw.rotation.x = 0.05 + Math.max(0, Math.sin(t * 0.7)) * 0.05;
      if (code === 1) { const up = wind ? -2.6 : 0.5; P.armL.rotation.x = P.armR.rotation.x = up; P.body.rotation.x = wind ? -0.18 : 0.3; P.jaw.rotation.x = 0.4; }
      if (code === 12) { const k = (b.stompN || 0) & 1; P.legL.rotation.x = wind ? -0.9 : k ? -0.7 : 0.1; P.legR.rotation.x = wind ? 0 : k ? 0.1 : -0.7; P.armL.rotation.x = P.armR.rotation.x = -0.8; P.jaw.rotation.x = 0.35; }
      if (code === 2) { P.armR.rotation.x = wind ? -2.8 : -0.6; P.body.rotation.y = wind ? 0.35 : -0.25; P.armL.rotation.x = wind ? 0.4 : -0.3; }
      if (code === 3) { P.body.rotation.x = 0.35; P.head.rotation.x = 0.35; P.armL.rotation.x = P.armR.rotation.x = 0.7; P.jaw.rotation.x = 0.4; }
      if (code === 11) { P.armL.rotation.x = P.armR.rotation.x = wind ? -2.5 : 0.9; P.body.rotation.x = wind ? -0.25 : 0.5; P.head.rotation.x = wind ? -0.3 : 0.4; P.jaw.rotation.x = 0.45; if (!wind) b.inner.position.y = -0.25; }
      if (code === 13) {
        if (wind) { b.inner.position.y = -0.35; P.legL.rotation.x = P.legR.rotation.x = -0.7; P.body.rotation.x = 0.4; P.armL.rotation.x = P.armR.rotation.x = 0.9; }
        else { P.legL.rotation.x = P.legR.rotation.x = -0.9; P.armL.rotation.x = P.armR.rotation.x = -2.9; P.body.rotation.x = -0.2; P.jaw.rotation.x = 0.5; }
      }
      if (code === 20) { P.head.rotation.x = -0.5; P.jaw.rotation.x = 0.6; P.armL.rotation.set(-0.6, 0, -0.9); P.armR.rotation.set(-0.6, 0, 0.9); P.body.rotation.x = -0.2; b.inner.position.x = rnd(0.03); }
      // Enraged: the molten cracks pulse.
      if (b.rage || b.phase >= 2) { const k = 0.5 + Math.sin(t * 6) * 0.5; b.glow.color.setRGB(1, 0.75 + k * 0.25, 0.75 + k * 0.25); emi = [0.12 + k * 0.1, 0.03, 0]; }
      else { const k = 0.85 + Math.sin(t * 1.5) * 0.15; b.glow.color.setRGB(k, k, k); }
    } else if (b.type === 'queen' || b.type === 'spiderling') {
      const fast = b.type === 'spiderling' ? 1.6 : 1;
      for (let i = 0; i < 4; i++) for (const sd of ['L', 'R']) {
        const leg = P['leg' + sd + i], lb = P['leg' + sd + i + 'b'], ph = s * 2 * fast + i * 1.6 + (sd === 'L' ? 0 : Math.PI), sg = sd === 'L' ? 1 : -1;
        leg.rotation.y = Math.sin(ph) * 0.35 * a + (i - 1.5) * 0.25 * -sg; leg.rotation.z = sg * (0.3 + Math.max(0, Math.cos(ph)) * 0.3 * a + Math.sin(t * 2 + i) * 0.02);
        lb.rotation.z = -sg * (Math.max(0, Math.cos(ph)) * 0.25 * a);
      }
      b.inner.position.y = Math.abs(Math.sin(s * 2 * fast)) * 0.04 * a;
      P.abdomen.rotation.x = Math.sin(t * 2) * 0.05; P.abdomen.rotation.y = Math.sin(t * 1.3) * 0.06;
      P.abdomen.scale.set(1 + Math.sin(t * 3) * 0.02, 1 + Math.sin(t * 3) * 0.03, 1);
      P.sting.rotation.x = -0.2 + Math.sin(t * 2.5) * 0.15;
      const click = Math.sin(t * (b.rage ? 14 : 8)) * 0.18;
      P.mandL.rotation.y = 0.15 + click; P.mandR.rotation.y = -0.15 - click;
      P.body.rotation.y = look * 0.3;
      if (P.torso) { // the queen's upper body: breathing, watching you, hands that cast her brood and screech
        P.torso.rotation.x = -0.1 + Math.sin(t * 1.2) * 0.04; P.qhead.rotation.y = look * 0.6; P.qhead.rotation.x = 0.05;
        P.qarmL.rotation.set(-0.25 + Math.sin(t * 1.5) * 0.1, 0, 0.15); P.qarmR.rotation.set(-0.25 - Math.sin(t * 1.5) * 0.1, 0, -0.15);
        if (code === 4 || code === 15) { P.qarmL.rotation.x = wind ? -2.4 : -1.5; P.torso.rotation.x = wind ? -0.3 : 0.15; }
        if (code === 6 || code === 16 || code === 20) { P.qarmL.rotation.set(-2.7, 0, 0.45); P.qarmR.rotation.set(-2.7, 0, -0.45); P.qhead.rotation.x = -0.45; P.torso.rotation.x = 0.25; }
        if (code === 5) { P.qarmL.rotation.x = P.qarmR.rotation.x = -1.6; P.torso.rotation.x = 0.35; }
        if (code === 14) { P.torso.rotation.x = 0.7; P.qarmL.rotation.x = P.qarmR.rotation.x = -2.9; }
      }
      if (code === 4 || code === 6) { P.body.rotation.x = wind ? -0.4 : 0.2; if (code === 6) { P.abdomen.rotation.x = 0.35; P.abdomen.scale.setScalar(1 + Math.sin(t * 12) * 0.05); } }
      if (code === 5) { P.body.rotation.x = wind ? 0.3 : -0.3; if (wind) b.inner.position.y = -0.15; }
      if (code === 14) { P.body.rotation.x = 0.55; P.abdomen.rotation.x = -0.35; b.inner.position.y = -0.3; P.mandL.rotation.y = 0.5; P.mandR.rotation.y = -0.5; }
      if (code === 15) { P.abdomen.rotation.x = wind ? -0.6 : -0.15; P.sting.rotation.x = wind ? -0.9 : 0.4; P.body.rotation.x = -0.1; }
      if (code === 16 || code === 20) {
        P.body.rotation.x = -0.65; P.abdomen.rotation.x = 0.25; P.mandL.rotation.y = 0.65; P.mandR.rotation.y = -0.65;
        P.legL0.rotation.z = 1.1 + Math.sin(t * 20) * 0.15; P.legR0.rotation.z = -1.1 - Math.sin(t * 20) * 0.15; P.legL1.rotation.z = 0.8; P.legR1.rotation.z = -0.8;
        b.inner.position.y = 0.12;
      }
      if (b.type === 'queen') { const k = b.rage ? 0.6 + Math.sin(t * 8) * 0.4 : 0.8 + Math.sin(t * 2) * 0.2; b.glow.color.setRGB(1, k, 1); if (b.rage) emi = [0.08, 0, 0.1]; }
    } else if (b.type === 'wyrm') {
      wyrmAnimate(this, b, dt);
      if (b.phase >= 2) emi = [0.08, 0.02, 0.14];
    } else if (b.type === 'pylon') {
      P.core.rotation.y = t * 1.6; P.core.position.y = P.core.userData.rest.y + Math.sin(t * 2 + b.pos.x) * 0.9;
      P.ring.rotation.y = -t * 0.9; P.ring.rotation.x = Math.sin(t * 0.7) * 0.35; P.ring2.rotation.y = t * 1.4; P.ring2.rotation.z = Math.cos(t * 0.8) * 0.4;
      const k = 0.75 + Math.sin(t * 5 + b.pos.z) * 0.25; b.glow.color.setRGB(k, k, k);
      // The power beam to DOOM.
      const doom = [...this.list.values()].find(o => o.type === 'doom' && o.deadT < 0);
      if (b.beam) {
        b.beam.visible = !!doom;
        if (doom) {
          const from = V3(b.pos.x, b.pos.y + 1.6, b.pos.z), to = V3(doom.pos.x, doom.pos.y + 1.5, doom.pos.z), d = to.clone().sub(from), L = d.length();
          b.beam.position.copy(from).addScaledVector(d, 0.5); b.beam.scale.set(1 + Math.sin(t * 20) * 0.3, L, 1 + Math.sin(t * 20) * 0.3);
          b.beam.quaternion.setFromUnitVectors(V3(0, 1, 0), d.normalize()); b.beam.material.opacity = 0.35 + Math.random() * 0.3;
        }
      }
      if (Math.random() < dt * 6) this.fx.emit({ x: b.pos.x + rnd(0.5), y: b.pos.y + 1 + rnd(0.5), z: b.pos.z + rnd(0.5), vx: rnd(0.5), vy: 1, vz: rnd(0.5), life: 0.7, color: GREEN, grav: 0, drag: 0.5, glow: true, size: 0.12 });
    } else {
      // DOOM / Doombots: a slow hovering bob, a tilt into the direction he's flying, a two-part cape that billows.
      const DM = b.type === 'doom';
      b.inner.position.y = Math.sin(t * 1.6) * 0.08;
      const fwd = b.vel.x * Math.sin(b.yaw) + b.vel.z * Math.cos(b.yaw), side = b.vel.x * Math.cos(b.yaw) - b.vel.z * Math.sin(b.yaw);
      b.root.rotation.x = clamp(fwd * 0.05, -0.25, 0.3); b.root.rotation.z = clamp(-side * 0.04, -0.2, 0.2);
      P.legL.rotation.x = 0.15 + Math.sin(t * 1.3) * 0.04; P.legR.rotation.x = 0.05 + Math.sin(t * 1.3 + 1) * 0.05;
      P.cape.rotation.x = 0.18 + Math.sin(t * 3) * 0.06 + clamp(fwd * 0.08, 0, 0.6); P.capeLow.rotation.x = 0.1 + Math.sin(t * 3 - 0.9) * 0.12 + clamp(fwd * 0.06, 0, 0.5);
      P.cape.rotation.z = Math.sin(t * 1.7) * 0.04;
      P.armL.rotation.x = Math.sin(t * 1.1) * 0.08; P.armR.rotation.x = -Math.sin(t * 1.1) * 0.08; P.armL.rotation.z = 0.08; P.armR.rotation.z = -0.08;
      P.head.rotation.y = look * 0.7;
      let glowK = 0.75 + Math.sin(t * 2) * 0.1;
      if (code === 7 || code === 8) { P.armL.rotation.x = -1.55; P.armL.rotation.z = -0.15; P.body.rotation.y = 0.2; P.head.rotation.x = -0.1; glowK = 1; }
      if (code === 9 || code === 19) { P.armL.rotation.x = -2.9; P.armR.rotation.x = -2.9; P.armL.rotation.z = 0.25; P.armR.rotation.z = -0.25; P.head.rotation.x = -0.45; glowK = 0.8 + Math.sin(t * 15) * 0.2; b.inner.position.y = 0.2; }
      if (code === 1) { P.armL.rotation.x = P.armR.rotation.x = wind ? -3 : 0.3; P.body.rotation.x = wind ? -0.15 : 0.3; P.legL.rotation.x = P.legR.rotation.x = wind ? -0.3 : 0.4; }
      if (code === 17) { P.armL.rotation.z = wind ? 1.3 : 0.4; P.armR.rotation.z = wind ? -1.3 : -0.4; P.armL.rotation.x = P.armR.rotation.x = wind ? -0.2 : -1.4; P.cape.rotation.x = 0.5; glowK = 1; }
      if (code === 18) { P.armL.rotation.x = P.armR.rotation.x = -1.4; P.armL.rotation.z = 0.35 + Math.sin(t * 9) * 0.1; P.armR.rotation.z = -0.35 - Math.sin(t * 9) * 0.1; P.body.rotation.y = Math.sin(t * 6) * 0.1; P.head.rotation.x = 0.2; glowK = 1; }
      if (code === 10) { b.inner.position.y = -0.2; P.armL.rotation.x = P.armR.rotation.x = -0.6; P.cape.rotation.x = 0.7; glowK = 1; }
      if (code === 20) { P.armL.rotation.set(-1.2, 0, 1.0); P.armR.rotation.set(-1.2, 0, -1.0); P.head.rotation.x = -0.35; P.cape.rotation.x = 0.55 + Math.sin(t * 9) * 0.1; P.capeLow.rotation.x = 0.4; glowK = 1; b.inner.position.y = 0.15 + Math.sin(t * 20) * 0.02; }
      b.glow.color.setRGB(glowK, glowK, glowK);
      if (DM) {
        if (Math.random() < dt * 8) this.fx.emit({ x: b.pos.x + rnd(0.3), y: b.pos.y + 0.1, z: b.pos.z + rnd(0.3), vx: 0, vy: -1.2, vz: 0, life: 0.4, color: GREEN, grav: 0, drag: 0, glow: true });
        if (b.phase >= 3 && Math.random() < dt * 10) this.fx.emit({ x: b.pos.x + rnd(0.6), y: b.pos.y + 1 + Math.random() * 1.6, z: b.pos.z + rnd(0.6), vx: rnd(1), vy: 1.5, vz: rnd(1), life: 0.5, color: [0.6, 1, 0.6], grav: 0, drag: 0.5, glow: true, size: 0.1 });
        const sh = (this.authority ? b.domain && this.count('pylon') > 0 : (b.flags & 2)) && b.state !== 'intro';
        if (b.shield) { b.shield.visible = !!sh; if (sh) { b.shield.rotation.y = t * 0.6; b.shield.rotation.x = t * 0.3; b.shield.material.opacity = 0.12 + Math.sin(t * 4) * 0.05 + (b.hurtT > 0 ? 0.25 : 0); } }
        if (b.phase >= 2) emi = [0, 0.06 + (b.phase - 2) * 0.06, 0.02];
      }
    }
    b.mat.emissive.setRGB(b.hurtT > 0 ? 0.7 : frozen ? frozen[0] : emi[0], b.hurtT > 0 ? 0.1 : frozen ? frozen[1] : emi[1], b.hurtT > 0 ? 0.1 : frozen ? frozen[2] : emi[2]);
    if (SKIN_FILES[b.type] && !b.skinned) dress(b);
    if (b.skinMats) for (const m of b.skinMats) m.emissive.copy(b.mat.emissive);
  }

  // ---------- picking ----------
  raycast(o, dir, maxD) {
    let best = null, bd = maxD;
    for (const m of this.list.values()) {
      if (m.deadT >= 0 || m.state === 'burrow') continue;
      const hw = m.w / 2 + 0.1, min = [m.pos.x - hw, m.pos.y, m.pos.z - hw], max = [m.pos.x + hw, m.pos.y + m.h, m.pos.z + hw];
      let t0 = 0, t1 = bd; const oo = [o.x, o.y, o.z], dd = [dir.x, dir.y, dir.z]; let ok = true;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(dd[i]) < 1e-8) { if (oo[i] < min[i] || oo[i] > max[i]) { ok = false; break; } continue; }
        let a = (min[i] - oo[i]) / dd[i], c = (max[i] - oo[i]) / dd[i]; if (a > c) [a, c] = [c, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 < bd) { bd = t0; best = m; }
      if (m.segs) { const t = wyrmRay(m, o, dir, bd); if (t != null && t < bd) { bd = t; best = m; } }
    }
    return best ? { mob: best, dist: bd } : null;
  }
  near(x, y, z, r) { const out = []; for (const m of this.list.values()) if (m.deadT < 0 && m.state !== 'burrow' && (Math.hypot(m.pos.x - x, m.pos.y + m.h / 2 - y, m.pos.z - z) < r + m.w / 2 || (m.segs && wyrmNear(m, x, y, z, r)))) out.push(m); return out; }

  // ---------- network ----------
  snapshot() {
    const pyl = this.count('pylon');
    return [...this.list.values()].map(b => [b.id, TYPES.indexOf(b.type), +b.pos.x.toFixed(2), +b.pos.y.toFixed(2), +b.pos.z.toFixed(2), +b.yaw.toFixed(2), Math.max(0, Math.round(b.hp)), b.info.hero || b.atk || b.state === 'intro' ? b.netAnim : 0, b.deadT >= 0 ? 1 : 0,
      (b.status.freeze ? 1 : 0) | (b.status.web ? 2 : 0) | (b.status.burn ? 4 : 0) | (b.hurtT > 0 ? 8 : 0) | (b.state === 'burrow' ? 16 : 0) | (b.type === 'doom' && b.domain && pyl ? 32 : 0) | (b.calm ? 64 : 0), b.phase, b.maxHp]);
  }
  applySnapshot(list) {
    const seen = new Set();
    for (const [id, ti, x, y, z, yaw, hp, anim, dead, fl, phase, maxHp] of list) {
      seen.add(id);
      let b = this.list.get(id);
      if (!b) { if (!TYPES.at(ti)) continue; b = this.spawn(TYPES.at(ti), x, y, z, id); b.state = 'fight'; }
      b.target.set(x, y, z); b.yaw = yaw; b.hp = hp; b.netAnim = anim; if (phase) b.phase = phase; if (maxHp) b.maxHp = maxHp;
      b.status = {}; if (fl & 1) b.status.freeze = 1; if (fl & 2) b.status.web = 1; if (fl & 4) b.status.burn = 1; if (fl & 8) b.hurtT = 0.2;
      b.flags = (fl & 16 ? 1 : 0) | (fl & 32 ? 2 : 0); b.calm = !!(fl & 64);
      if (dead && b.deadT < 0) b.deadT = 0;
    }
    for (const b of [...this.list.values()]) if (!seen.has(b.id) && b.deadT < 0) this.remove(b);
  }
}
