// Power showcase for the character-select stage: each hero takes turns using their abilities
// (pose + effect), with the ability's key and name shown as a caption.
// An act: { p: pose, ab: ability slot (0-3, or -1 for the passive), every: seconds between effects,
//   delay: wait before the first one, fire(fx, s, n), start(fx, s) -> state, tick(fx, s, st, dt), stop(st), scale(k) }.
// s holds this frame's body points in world space: eye, eyeL, eyeR, mouth, fwd, side, up, rh, lh, chest, feet, col.
import * as THREE from '../vendor/three.module.min.js';

const R = (a = 1) => (Math.random() - 0.5) * 2 * a;
const rv = a => new THREE.Vector3(R(a), R(a), R(a));
const ahead = (from, s, d, up = 0) => from.clone().addScaledVector(s.fwd, d).addScaledVector(s.up, up);
const FIRE = [[1, 0.55, 0.1], [1, 0.3, 0.05], [1, 0.8, 0.25]];
const ICE = [0.7, 0.92, 1], RED = [1, 0.15, 0.08], GOLD = [1, 0.82, 0.3], WHITE = [1, 1, 1], GREEN = [0.25, 1, 0.35];
const glow = (fx, p, v, color, life = 0.6, o = {}) => fx.emit({ x: p.x, y: p.y, z: p.z, vx: v.x, vy: v.y, vz: v.z, life: life * (0.7 + Math.random() * 0.6), color, grav: o.grav ?? 0, drag: o.drag ?? 1, glow: true });
const smoke = (fx, p, color, n, sp = 1.5) => { for (let i = 0; i < n; i++) fx.emit({ x: p.x + R(0.3), y: p.y + R(0.4), z: p.z + R(0.3), vx: R(sp), vy: Math.random() * sp, vz: R(sp), life: 0.9 + Math.random() * 0.6, color, grav: -0.5, drag: 2.5 }); };
const boom = (fx, p, color, r = 2.5) => { fx.shell(p.x, p.y, p.z, color, r, 0.5, 0.3); fx.ring(p.x, p.y, p.z, color, r * 1.3, 0.6); fx.burst(p.x, p.y, p.z, color, 24, 4, { glow: true, life: 0.6, grav: 0 }); };
const land = (fx, s, color, dirt = [0.45, 0.38, 0.3]) => { const f = s.feet; fx.ring(f.x, f.y + 0.05, f.z, color, 2.6, 0.6); fx.shell(f.x, f.y, f.z, color, 1.8, 0.4, 0.25); fx.burst(f.x, f.y + 0.1, f.z, dirt, 26, 3.5, { up: 2, grav: 9, life: 0.8 }); };
// A glowing thing flying out from the hand (fireball, batarang, disc...), leaving a trail.
const toss = (fx, s, from, color, o = {}) => {
  // Speeds are scaled down so the throw stays inside the stage view.
  const p = from.clone(), v = s.fwd.clone().multiplyScalar((o.speed ?? 9) * 0.42).addScaledVector(s.up, (o.up ?? 0.5) * 0.42); let t = 0;
  fx.anim(dt => {
    t += dt; p.addScaledVector(v, dt); v.y -= (o.grav ?? 0) * 0.42 * dt;
    const c = Array.isArray(color[0]) ? color[(Math.random() * color.length) | 0] : color;
    for (let i = 0; i < (o.n ?? 3); i++) glow(fx, p.clone().add(rv(o.size ?? 0.08)), rv(0.4), c, o.life ?? 0.35);
    if (t > (o.dur ?? 0.55)) { if (o.pop) fx.burst(p.x, p.y, p.z, o.pop, 16, 3, { glow: true, life: 0.4, grav: 0 }); return false; }
  });
};
const beam2 = (fx, s, a, b, color, w = 0.05) => fx.beam(a, b, color, w * 1.3, 0.11, false);
// A rope-like line (web, lasso, chain) that follows the hand for the whole act.
const rope = (color, sag, anchor) => ({
  start: (fx, s) => ({ w: fx.web(s.rh, anchor(s, 0), { color, sag, shoot: 0.18 }), t: 0 }),
  tick: (fx, s, st, dt) => { st.t += dt; st.w.set(s.rh, anchor(s, st.t)); },
  stop: st => st.w.end(0.25),
});

export const SHOW = {
  none: [{ p: 'run', ab: -1 }, { p: 'flip', ab: -1 }],
  speedster: [
    { p: 'run', ab: 0, every: 0.05, fire: (fx, s) => {
      const a = s.chest.clone().add(rv(0.45)); fx.bolt(a, a.clone().add(rv(0.5)), s.col, 0.12, 0.3, 0, 0.025);
      glow(fx, s.chest.clone().add(rv(0.4)), s.fwd.clone().multiplyScalar(-7), s.col, 0.3);
    } },
    { p: 'throw', ab: 3, every: 0.9, delay: 0.25, fire: (fx, s) => fx.bolt(s.rh, ahead(s.rh, s, 2.3, 0.3), s.col, 0.3, 0.5, 1) },
  ],
  spider: [
    { p: 'swing', ab: 0, ...rope(0xf4f4f4, 0, (s, t) => s.rh.clone().addScaledVector(s.up, 4).addScaledVector(s.fwd, 1.2 + Math.sin(t * 2))) },
    { p: 'throw', ab: 1, every: 0.8, delay: 0.2, fire: (fx, s) => { const b = ahead(s.rh, s, 2.3); fx.web(s.rh, b, { shoot: 0.15, dur: 0.5 }); fx.after(0.15, () => fx.burst(b.x, b.y, b.z, WHITE, 14, 2.5, { life: 0.5 })); } },
    { p: 'land_spider', ab: 2 },
  ],
  kryptonian: [
    { p: 'stare', ab: 1, every: 0.05, delay: 0.3, fire: (fx, s, n) => {
      const t = ahead(s.eye, s, 2.3, -0.6); for (const e of [s.eyeL, s.eyeR]) beam2(fx, s, e, t, RED, 0.035);
      if (n % 4 === 0) fx.burst(t.x, t.y, t.z, [[1, 0.5, 0.1], [1, 0.9, 0.4]], 6, 2.5, { glow: true, life: 0.3 });
    } },
    { p: 'hover', ab: 0, every: 0.04, fire: (fx, s) => glow(fx, s.feet.clone().add(rv(0.15)), new THREE.Vector3(R(0.3), -2.5, R(0.3)), s.col, 0.5) },
    { p: 'stare', ab: 2, every: 0.02, delay: 0.3, fire: (fx, s) => glow(fx, s.mouth.clone().add(rv(0.04)), s.fwd.clone().multiplyScalar(5).add(rv(0.8)), ICE, 0.7) },
  ],
  amazon: [
    { p: 'bracers', ab: 2, every: 0.35, fire: (fx, s) => { const p = s.lh.clone().lerp(s.rh, 0.5).addScaledVector(s.fwd, 0.25); fx.burst(p.x, p.y, p.z, [GOLD, WHITE], 12, 3.5, { glow: true, life: 0.35, grav: 0 }); fx.shell(p.x, p.y, p.z, GOLD, 0.5, 0.2, 0.4); } },
    { p: 'throw', ab: 1, ...rope(0xffcc33, 0.25, (s, t) => ahead(s.chest, s, 2.3, Math.sin(t * 3) * 0.3)) },
    { p: 'land_hero', ab: 3, every: 99, delay: 0.15, fire: (fx, s) => land(fx, s, GOLD) },
  ],
  armor: [
    { p: 'hover_jet', ab: 0, every: 0.025, fire: (fx, s) => { for (const p of [s.feet, s.rh, s.lh]) glow(fx, p.clone().add(rv(0.05)), new THREE.Vector3(R(0.4), -4, R(0.4)), FIRE[(Math.random() * 3) | 0], 0.3); } },
    { p: 'palm', ab: 1, every: 0.6, delay: 0.25, fire: (fx, s) => { beam2(fx, s, s.rh, ahead(s.rh, s, 2.3), [0.6, 0.9, 1], 0.08); fx.shell(s.rh.x, s.rh.y, s.rh.z, [0.6, 0.9, 1], 0.4, 0.2, 0.6); } },
    { p: 'unibeam', ab: 2, every: 0.05, delay: 0.35, fire: (fx, s) => beam2(fx, s, ahead(s.chest, s, 0.15), ahead(s.chest, s, 2.3), [0.7, 0.95, 1], 0.09) },
    { p: 'missiles', ab: 3, every: 0.22, delay: 0.3, fire: (fx, s) => toss(fx, s, s.chest.clone().addScaledVector(s.up, 0.3).addScaledVector(s.side, R(0.3)), FIRE, { speed: 6, up: 4, grav: 6, dur: 0.9, n: 2, size: 0.04, pop: [1, 0.6, 0.2] }) },
  ],
  hulk: [
    { p: 'land_smash', ab: 0, every: 99, delay: 0.12, fire: (fx, s) => land(fx, s, s.col, [0.4, 0.4, 0.38]) },
    { p: 'clap', ab: 1, every: 1.0, delay: 0.35, fire: (fx, s) => { const p = s.lh.clone().lerp(s.rh, 0.5); fx.shell(p.x, p.y, p.z, WHITE, 3, 0.45, 0.3); fx.ring(p.x, p.y, p.z, s.col, 3, 0.5); fx.burst(p.x, p.y, p.z, WHITE, 18, 5, { glow: true, life: 0.4, grav: 0 }); } },
    { p: 'lift', ab: 3, every: 0.5, fire: (fx, s) => { const p = s.lh.clone().lerp(s.rh, 0.5); fx.burst(p.x, p.y, p.z, [0.5, 0.45, 0.4], 4, 1.5, { life: 0.6 }); } },
  ],
  panther: [
    { p: 'slash', ab: 2, every: 0.2, fire: (fx, s) => { for (const h of [s.rh, s.lh]) for (let i = 0; i < 4; i++) glow(fx, h.clone().add(rv(0.15)), s.fwd.clone().multiplyScalar(3).add(rv(1.5)), [0.75, 0.4, 1], 0.3); } },
    { p: 'nova', ab: 1, every: 1.2, delay: 0.35, fire: (fx, s) => boom(fx, s.chest, [0.7, 0.35, 1], 2.2) },
    { p: 'pounce', ab: 0 },
  ],
  captain: [
    { p: 'block', ab: 1, every: 0.4, fire: (fx, s) => { const p = ahead(s.lh.clone().lerp(s.chest, 0.4), s, 0.4); fx.burst(p.x, p.y, p.z, [[1, 0.8, 0.4], WHITE], 10, 3.5, { glow: true, life: 0.3, grav: 2 }); } },
    { p: 'throw', ab: 0, every: 1.1, delay: 0.25, fire: (fx, s) => toss(fx, s, s.rh, [[0.9, 0.2, 0.2], WHITE, [0.2, 0.35, 0.9]], { speed: 10, up: 0, dur: 0.6, size: 0.18, n: 4 }) },
    { p: 'land_hero', ab: 3, every: 99, delay: 0.15, fire: (fx, s) => land(fx, s, [0.5, 0.7, 1]) },
  ],
  thunder: [
    { p: 'hover_hammer', ab: 2, every: 0.03, fire: (fx, s) => { const a = performance.now() / 120; glow(fx, s.rh.clone().add(new THREE.Vector3(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4)), rv(0.5), s.col, 0.4); } },
    { p: 'raise', ab: 1, every: 0.28, delay: 0.3, fire: (fx, s) => { fx.bolt(s.rh.clone().add(new THREE.Vector3(R(1.5), 6, R(1.5))), s.rh, s.col, 0.25, 0.7, 2); fx.burst(s.rh.x, s.rh.y, s.rh.z, WHITE, 8, 3, { glow: true, life: 0.3, grav: 0 }); } },
    { p: 'land_hero', ab: 3, every: 99, delay: 0.15, fire: (fx, s) => { land(fx, s, s.col); for (let i = 0; i < 3; i++) fx.bolt(s.feet.clone().add(new THREE.Vector3(R(1.2), 6, R(1.2))), s.feet.clone().add(new THREE.Vector3(R(1.2), 0, R(1.2))), s.col, 0.35, 0.8, 1); } },
  ],
  storm: [
    { p: 'hover_wind', ab: 0, every: 0.025, fire: (fx, s) => { const a = Math.random() * 6.28, r = 0.7; const p = s.chest.clone().add(new THREE.Vector3(Math.cos(a) * r, R(0.9), Math.sin(a) * r)); glow(fx, p, new THREE.Vector3(-Math.sin(a) * 3, 0.5, Math.cos(a) * 3), [0.85, 0.9, 1], 0.5); } },
    { p: 'cast', ab: 1, every: 0.35, delay: 0.25, fire: (fx, s) => fx.bolt(s.rh, ahead(s.rh, s, 2.3, -0.5).add(rv(0.6)), s.col, 0.25, 0.6, 1) },
    { p: 'raise', ab: 3, every: 0.22, delay: 0.3, fire: (fx, s) => { const g = s.feet.clone().add(new THREE.Vector3(R(1.4), 0, R(1.4))); fx.bolt(g.clone().add(new THREE.Vector3(R(1), 6, R(1))), g, s.col, 0.25, 0.8, 1); fx.ring(g.x, g.y + 0.05, g.z, s.col, 0.8, 0.3); } },
  ],
  pyro: [
    { p: 'hover_flame', ab: 0, every: 0.015, fire: (fx, s) => glow(fx, s.chest.clone().add(new THREE.Vector3(R(0.3), R(0.8), R(0.3))), new THREE.Vector3(R(0.4), 1.5, R(0.4)), FIRE[(Math.random() * 3) | 0], 0.5) },
    { p: 'throw', ab: 1, every: 0.8, delay: 0.25, fire: (fx, s) => toss(fx, s, s.rh, FIRE, { speed: 8, dur: 0.6, size: 0.15, n: 5, pop: [1, 0.5, 0.1] }) },
    { p: 'nova', ab: 2, every: 1.3, delay: 0.35, fire: (fx, s) => boom(fx, s.chest, [1, 0.5, 0.1], 2.8) },
  ],
  hellfire: [
    { p: 'sweep', ab: 0, ...rope(0xff7a1a, 0.15, (s, t) => s.chest.clone().add(new THREE.Vector3(Math.cos(t * 5) * 1.8, 0.2 + Math.sin(t * 3) * 0.4, Math.sin(t * 5) * 1.8))) },
    { p: 'stare', ab: 3, every: 0.05, delay: 0.3, fire: (fx, s) => { const t = ahead(s.eye, s, 2.3, -0.4); for (const e of [s.eyeL, s.eyeR]) beam2(fx, s, e, t, [1, 0.35, 0.05], 0.04); } },
  ],
  cryo: [
    { p: 'surf', ab: 0, every: 0.03, fire: (fx, s) => glow(fx, s.feet.clone().add(rv(0.2)), s.fwd.clone().multiplyScalar(-3).add(rv(0.5)), ICE, 0.6) },
    { p: 'palm', ab: 1, every: 0.05, delay: 0.3, fire: (fx, s, n) => { beam2(fx, s, s.rh, ahead(s.rh, s, 2.3), ICE, 0.06); if (n % 2) glow(fx, s.rh.clone(), s.fwd.clone().multiplyScalar(4).add(rv(0.6)), WHITE, 0.5); } },
    { p: 'conjure', ab: 3, every: 1.2, delay: 0.35, fire: (fx, s) => { boom(fx, s.chest, ICE, 2.6); fx.burst(s.chest.x, s.chest.y, s.chest.z, WHITE, 20, 4, { life: 0.8, grav: 3 }); } },
  ],
  teleporter: [
    { p: 'flip', ab: 0, every: 1.0, delay: 0.1, fire: (fx, s) => { smoke(fx, s.chest, [0.18, 0.12, 0.25], 22); fx.shell(s.chest.x, s.chest.y, s.chest.z, [0.6, 0.25, 1], 1.2, 0.3, 0.5); } },
    { p: 'land_spider', ab: 3, every: 99, delay: 0.1, fire: (fx, s) => smoke(fx, s.feet.clone().addScaledVector(s.up, 0.5), [0.4, 0.4, 0.42], 40, 2.5) },
  ],
  gadgets: [
    { p: 'throw', ab: 1, every: 0.9, delay: 0.25, fire: (fx, s) => toss(fx, s, s.rh, [[0.25, 0.25, 0.3], [0.6, 0.6, 0.7]], { speed: 11, dur: 0.5, size: 0.06, n: 3 }) },
    { p: 'land_crouch', ab: 2, every: 99, delay: 0.1, fire: (fx, s) => smoke(fx, s.feet.clone().addScaledVector(s.up, 0.4), [0.45, 0.45, 0.48], 45, 2.8) },
    { p: 'glide', ab: -1 },
  ],
  cosmic: [
    { p: 'hover_glow', ab: 0, every: 0.03, fire: (fx, s) => glow(fx, s.chest.clone().add(rv(0.5)), rv(0.6), GOLD, 0.6) },
    { p: 'beam', ab: 1, every: 0.05, delay: 0.3, fire: (fx, s) => { for (const h of [s.rh, s.lh]) beam2(fx, s, h, ahead(h, s, 2.3), GOLD, 0.07); } },
    { p: 'nova', ab: 3, every: 1.2, delay: 0.35, fire: (fx, s) => boom(fx, s.chest, GOLD, 3) },
  ],
  mystic: [
    { p: 'ward', ab: 3, every: 0.02, fire: (fx, s) => {
      // Two rings of runes, the outer one turning.
      const c = ahead(s.lh.clone().lerp(s.rh, 0.5), s, 0.35);
      for (let i = 0; i < 3; i++) {
        const a = performance.now() / 300 + Math.random() * 6.28, r = Math.random() < 0.6 ? 0.55 : 0.75;
        glow(fx, c.clone().addScaledVector(s.side, Math.cos(a) * r).addScaledVector(s.up, Math.sin(a) * r), new THREE.Vector3(), [1, 0.6, 0.15], 0.4);
      }
    } },
    { p: 'cast', ab: 1, every: 0.45, delay: 0.25, fire: (fx, s) => toss(fx, s, s.rh, [[1, 0.6, 0.15], [1, 0.85, 0.4]], { speed: 10, dur: 0.5, size: 0.05, pop: [1, 0.6, 0.15] }) },
    { p: 'conjure', ab: 2, every: 0.015, fire: (fx, s) => {
      const c = ahead(s.chest, s, 1.8), a = Math.random() * 6.28;
      glow(fx, c.addScaledVector(s.side, Math.cos(a) * 0.9).addScaledVector(s.up, Math.sin(a) * 1.1), rv(0.3), [1, 0.55, 0.1], 0.3);
    } },
  ],
  claws: [
    { p: 'slash', ab: 1, every: 0.2, fire: (fx, s) => { for (const h of [s.rh, s.lh]) for (let i = 0; i < 3; i++) glow(fx, h.clone().add(rv(0.1)), s.fwd.clone().multiplyScalar(4).add(rv(1.2)), [0.95, 0.97, 1], 0.25); } },
    { p: 'spin', ab: 3, every: 0.03, fire: (fx, s) => { const a = Math.random() * 6.28; glow(fx, s.chest.clone().add(new THREE.Vector3(Math.cos(a), R(0.3), Math.sin(a))), new THREE.Vector3(-Math.sin(a) * 4, 0, Math.cos(a) * 4), [0.9, 0.95, 1], 0.25); } },
    { p: 'land_crouch', ab: 0 },
  ],
  lantern: [
    { p: 'hover_ring', ab: 0, every: 0.04, fire: (fx, s) => glow(fx, s.rh.clone().add(rv(0.1)), rv(0.8), GREEN, 0.5) },
    { p: 'construct', ab: 1, every: 1.0, delay: 0.3, fire: (fx, s) => { const p = ahead(s.chest, s, 1.6); fx.shape(fx.sphereGeo, GREEN, p, { s0: [0.2, 0.2, 0.2], s1: [0.9, 0.9, 0.9], dur: 0.7, op: 0.5, ease: 4 }); fx.burst(p.x, p.y, p.z, GREEN, 16, 3, { glow: true, life: 0.5, grav: 0 }); } },
    { p: 'beam', ab: 3, every: 0.05, delay: 0.3, fire: (fx, s) => beam2(fx, s, s.rh, ahead(s.rh, s, 2.3), GREEN, 0.09) },
  ],
  sizeshift: [
    { p: 'flip', ab: 0, scale: k => 1 - 0.65 * Math.sin(Math.min(1, k * 1.2) * Math.PI), every: 0.04, fire: (fx, s) => glow(fx, s.chest.clone().add(rv(0.4)), rv(0.5), [1, 0.25, 0.2], 0.4) },
    { p: 'throw', ab: 3, every: 0.9, delay: 0.25, fire: (fx, s) => toss(fx, s, s.rh, [[1, 0.2, 0.2], [0.3, 0.6, 1]], { speed: 9, dur: 0.6, size: 0.06, pop: [1, 0.3, 0.3] }) },
    { p: 'raise', ab: 1, scale: k => 1 + 0.28 * Math.sin(Math.min(1, k * 1.2) * Math.PI) },
  ],
  ocean: [
    { p: 'raise', ab: 1, every: 0.02, fire: (fx, s) => { const a = Math.random() * 6.28, r = 0.6 + Math.random() * 0.6; fx.emit({ x: s.feet.x + Math.cos(a) * r, y: s.feet.y, z: s.feet.z + Math.sin(a) * r, vx: Math.cos(a) * 0.6, vy: 4 + Math.random() * 3, vz: Math.sin(a) * 0.6, life: 1, color: [0.25, 0.55, 1], grav: 9, drag: 0.5, glow: true }); } },
    { p: 'throw', ab: 0, every: 0.9, delay: 0.25, fire: (fx, s) => toss(fx, s, s.rh, [GOLD, [0.5, 0.8, 1]], { speed: 12, dur: 0.5, size: 0.05, pop: [0.4, 0.7, 1] }) },
    { p: 'land_hero', ab: 3, every: 99, delay: 0.15, fire: (fx, s) => { land(fx, s, [0.3, 0.6, 1], [0.35, 0.6, 1]); } },
  ],
};
