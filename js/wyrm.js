// NYXHAL, THE VOID WYRM: the thing that sleeps beneath DOOM's throne. Wake it (use the throne again once DOOM
// is beaten) and it rises out of the void: a serpent-dragon twenty-odd blocks long, a horned bone skull, plates
// of void-black armour veined with violet and cyan light, and four ragged glowing wings.
// It circles the arena and strafes you with void-fire, dives straight through you, spits fans of void orbs,
// and every so often spirals down to coil around the arena's heart, where its armour is open and it lashes
// its crystal tail. Below half health it calls void lightning down as well.
// The head is a normal boss model (bosses.js builds it); this file owns its body, flight, attacks and death.
import * as THREE from '../vendor/three.module.min.js';
import { playTone } from './audio.js';
import { MAIN, FLOOR } from './domain.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const VOID = [0.72, 0.4, 1], VOID2 = [0.45, 0.95, 1];
export const WYRM_COL = { plate: '#2a1b3d', plate2: '#3d2a57', bone: '#e8e0d0', bone2: '#bdb3a0', rune: '#b56cff', rune2: '#6ef0ff', wing: '#33194d' };
const NSEG = 16, SPACING = 1.45;

// ---------- the body ----------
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
const segW = i => 2.3 * (1 - (i / NSEG) * 0.72);
function wing(side, L, mat, glow) {
  const C = WYRM_COL, g = new THREE.Group(), s = side;
  const spar = [], mem = [], vein = [];
  for (let k = 0; k < 3; k++) { const x0 = k * L / 3; spar.push([s > 0 ? x0 : -x0 - L / 3, -0.05 + k * 0.08, -0.25, L / 3, 0.32, 0.45, k ? C.bone2 : C.bone]); }
  // A ragged trailing edge: the membrane panels get shorter toward the tip.
  for (let k = 0; k < 5; k++) { const x0 = k * L / 5, depth = 3.1 - k * 0.45 + (k % 2) * 0.3; mem.push([s > 0 ? x0 : -x0 - L / 5, 0.02, -0.25 - depth, L / 5, 0.08, depth, C.wing]); }
  for (let k = 1; k <= 3; k++) { const x = k * L / 4; vein.push([s > 0 ? x : -x - 0.1, 0.11, -0.25 - (3.0 - k * 0.55), 0.1, 0.05, 3.0 - k * 0.55, k & 1 ? C.rune : C.rune2]); }
  vein.push([s > 0 ? L - 0.3 : -L, 0.05, -0.4, 0.3, 0.3, 0.6, C.rune2]); // claw at the wing's tip
  g.add(new THREE.Mesh(geo([...spar, ...mem]), mat)); g.add(new THREE.Mesh(geo(vein), glow));
  return g;
}
export function makeWyrmBody(b, scene) {
  const C = WYRM_COL; b.segs = []; b.trail = [];
  for (let i = 0; i < NSEG; i++) {
    const w = segW(i), h = w * 0.85, g = new THREE.Group();
    const plates = [[-w / 2, -h / 2, -0.85, w, h, 1.7, i & 1 ? C.plate : C.plate2], [-w * 0.42, -h / 2 - 0.1, -0.75, w * 0.84, 0.14, 1.5, C.bone2]];
    plates.push([-w * 0.12, h / 2, -0.55, w * 0.24, w * (i < 3 ? 0.55 : 0.38), 0.7, C.bone]); // dorsal spine
    if (i % 3 === 1) plates.push([-w * 0.55, -h * 0.1, -0.35, w * 1.1, h * 0.25, 0.6, C.bone2]); // side spurs
    const glows = [[-w / 2 - 0.03, -h * 0.12, -0.2, w + 0.06, h * 0.22, 0.4, i & 1 ? C.rune : C.rune2], [-w * 0.1, h / 2 - 0.02, 0.2, w * 0.2, 0.06, 0.5, C.rune]];
    if (i === NSEG - 1) { glows.push([-0.18, -0.5, -3.2, 0.36, 1.0, 2.6, C.rune2], [-0.5, -0.2, -2.0, 1.0, 0.4, 1.2, C.rune]); plates.push([-0.3, -0.3, -1.4, 0.6, 0.6, 0.8, C.bone]); } // crystal tail blade
    g.add(new THREE.Mesh(geo(plates), b.mat)); g.add(new THREE.Mesh(geo(glows), b.glow));
    if (i === 1 || i === 4) { // four wings: a big pair at the shoulders, a smaller pair behind
      const L = i === 1 ? 7.5 : 5.2; g.userData.wings = [wing(1, L, b.mat, b.glow), wing(-1, L, b.mat, b.glow)];
      g.userData.wings[0].position.set(w / 2 - 0.1, h * 0.3, 0.2); g.userData.wings[1].position.set(-w / 2 + 0.1, h * 0.3, 0.2);
      for (const wg of g.userData.wings) g.add(wg);
    }
    g.userData.w = w; scene.add(g); b.segs.push(g);
  }
  // Lay the body out straight behind the head to start.
  const back = V3(-Math.sin(b.yaw), 0, -Math.cos(b.yaw));
  for (let k = NSEG * 7; k >= 0; k--) b.trail.push(b.pos.clone().add(V3(0, 1.1, 0)).addScaledVector(back, k * 0.25));
}
export function disposeWyrm(b, scene) {
  for (const g of b.segs || []) { scene.remove(g); g.traverse(o => o.geometry && o.geometry.dispose()); }
  b.segs = [];
}

// ---------- flight and attacks (host only) ----------
const centre = b => b.home || V3(MAIN.x + 0.5, FLOOR, MAIN.z + 0.5);
function steer(b, target, spd, k, dt) {
  const want = target.clone().sub(b.pos); const l = want.length() || 1; want.multiplyScalar(spd / l);
  b.vel.lerp(want, Math.min(1, dt * k));
  b.pos.addScaledVector(b.vel, dt);
  if (Math.hypot(b.vel.x, b.vel.z) > 0.5) b.yaw = Math.atan2(b.vel.x, b.vel.z);
  return l;
}
export function wyrmThink(M, b, dt, near, players, world) {
  const C = centre(b), tp = near.pos, rage = b.hp < b.maxHp * 0.5;
  if (rage && b.phase < 2) { b.phase = 2; M.phaseUp(b, players); b.mode = 'circle'; b.diveTo = null; b.fired = b.stormed = false; }
  if (b.atk === 'roar') { b.atkEnd -= dt; if (b.atkEnd <= 0) { b.atk = null; b.netAnim = 0; } }
  b.contactCD = Math.max(0, (b.contactCD || 0) - dt);
  // Burning void-fire left on the ground by its breath.
  b.zones = (b.zones || []).filter(z => (z.t -= dt) > 0);
  for (const z of b.zones) {
    if ((z.tick -= dt) > 0) continue; z.tick = 0.45;
    M.vis('burst', [z.x + rnd(1), z.y + 0.2, z.z + rnd(1), [VOID, VOID2], 5, 2, { grav: -3, life: 0.6 }]);
    for (const p of players) if (Math.hypot(p.pos.x - z.x, p.pos.z - z.z) < 2.2 && Math.abs(p.pos.y - z.y) < 2) M.hurtPlayer(p, 2, null, 0);
  }
  const ground = (x, z, y) => M.groundY(world, x, y, z);
  b.mt = (b.mt || 0) + dt;
  const go = (mode, anim, atk) => { b.mode = mode; b.mt = 0; b.netAnim = anim || 0; b.atk = atk || null; };
  switch (b.mode || 'circle') {
    case 'circle': {
      b.ang = (b.ang || 0) + dt * (rage ? 0.48 : 0.36);
      const R = 30, t = V3(C.x + Math.cos(b.ang) * R, C.y + 16 + Math.sin(b.ang * 2) * 4, C.z + Math.sin(b.ang) * R);
      steer(b, t, rage ? 16 : 13, 1.6, dt);
      b.cd = (b.cd ?? 3) - dt;
      if (b.cd <= 0 && b.atk !== 'roar') {
        const r = Math.random();
        if (rage && r < 0.16) { go('storm', 25, 'storm'); M.say('NYXHAL screams and the void answers with lightning!'); }
        else if (r < 0.34) { go('dive', 22, 'dive'); M.say('NYXHAL folds its wings and DIVES!'); playTone(70, 0.8, 'sawtooth', 0.12); }
        else if (r < 0.58) { go('breath', 21, 'breath'); b.breathFrom = null; }
        else if (r < 0.82 || (b.perchCD || 0) > 0) go('barrage', 23, 'barrage');
        else { go('spiral', 0, 'spiral'); b.spiralA = Math.atan2(b.pos.z - C.z, b.pos.x - C.x); b.spiralR = Math.max(10, Math.hypot(b.pos.x - C.x, b.pos.z - C.z)); b.spiralY = b.pos.y; M.say('NYXHAL spirals down to coil around the heart of the arena...'); }
      }
      b.perchCD = Math.max(0, (b.perchCD || 0) - dt);
      break;
    }
    case 'dive': {
      if (b.mt < 0.9) { steer(b, b.pos.clone().add(V3(0, 3, 0)).addScaledVector(tp.clone().sub(b.pos).setY(0).normalize(), -2), 6, 3, dt); b.yaw = Math.atan2(tp.x - b.pos.x, tp.z - b.pos.z); if (Math.random() < dt * 20) M.vis('burst', [b.pos.x, b.pos.y + 1.2, b.pos.z, [VOID, VOID2], 3, 2, { grav: 0, life: 0.5 }]); break; }
      if (!b.diveTo) { b.diveTo = V3(tp.x, tp.y + 1, tp.z); b.diveDir = b.diveTo.clone().sub(b.pos).normalize(); }
      b.vel.copy(b.diveDir).multiplyScalar(rage ? 30 : 26); b.pos.addScaledVector(b.vel, dt); b.yaw = Math.atan2(b.vel.x, b.vel.z);
      wyrmContact(M, b, players, 8, 18);
      if (b.mt > 0.9 + 1.6 || b.pos.y < C.y - 2) { b.diveTo = null; b.cd = rage ? 1.6 : 2.4; go('climb'); }
      break;
    }
    case 'climb': steer(b, V3(b.pos.x + Math.sin(b.yaw) * 10, C.y + 18, b.pos.z + Math.cos(b.yaw) * 10), 15, 2.5, dt); if (b.mt > 1.6) go('circle'); break;
    case 'breath': {
      // Swoop low along a line over you, breathing void-fire that keeps burning on the ground.
      if (!b.breathFrom) { const a = Math.atan2(tp.z - b.pos.z, tp.x - b.pos.x); b.breathFrom = V3(tp.x - Math.cos(a) * 16, tp.y + 6, tp.z - Math.sin(a) * 16); b.breathTo = V3(tp.x + Math.cos(a) * 14, tp.y + 6, tp.z + Math.sin(a) * 14); b.leg = 0; }
      if (b.leg === 0) { if (steer(b, b.breathFrom, 16, 2.2, dt) < 3 || b.mt > 5) { b.leg = 1; b.mt = 0; M.say('NYXHAL breathes void-fire!'); playTone(55, 1.4, 'sawtooth', 0.12); } break; }
      steer(b, b.breathTo, 12, 2.5, dt);
      b.breathT = (b.breathT || 0) - dt;
      if (b.breathT <= 0) {
        b.breathT = 0.12;
        const f = V3(Math.sin(b.yaw), 0, Math.cos(b.yaw)), mouth = b.pos.clone().add(V3(0, 1, 0)).addScaledVector(f, 2.6);
        const at = b.pos.clone().addScaledVector(f, 5); const gy = ground(at.x, at.z, b.pos.y);
        M.vis('beam', [mouth.x, mouth.y, mouth.z, at.x, gy + 0.3, at.z, VOID, 0.45, 0.18]);
        M.vis('burst', [at.x, gy + 0.4, at.z, [VOID, VOID2, [1, 1, 1]], 10, 5, { grav: -2, life: 0.6 }]);
        b.zones.push({ x: at.x, y: gy, z: at.z, t: 3.2, tick: 0 });
        for (const p of players) if (Math.hypot(p.pos.x - at.x, p.pos.z - at.z) < 2.4 && Math.abs(p.pos.y - gy) < 3) M.hurtPlayer(p, 3, V3(at.x, gy, at.z), 6);
      }
      if (b.mt > 2.4) { b.cd = rage ? 1.6 : 2.6; go('climb'); }
      break;
    }
    case 'barrage': {
      // Hover, rear back, spit a fan of void orbs.
      steer(b, V3(b.pos.x, Math.max(b.pos.y, tp.y + 7), b.pos.z), 3, 3, dt); b.yaw = Math.atan2(tp.x - b.pos.x, tp.z - b.pos.z);
      if (b.mt > 0.8 && !b.fired) {
        b.fired = true;
        const f = V3(Math.sin(b.yaw), 0, Math.cos(b.yaw)), mouth = b.pos.clone().add(V3(0, 1, 0)).addScaledVector(f, 2.8), n = rage ? 7 : 5;
        for (let i = 0; i < n; i++) {
          const a = b.yaw + (i - (n - 1) / 2) * 0.17, d = V3(Math.sin(a), 0, Math.cos(a)); d.y = (tp.y + 1 - mouth.y) / Math.max(4, mouth.distanceTo(tp));
          M.proj(b, 'orb', mouth.clone(), d.normalize().multiplyScalar(17), 0, VOID, 5, 2.6, 0, false, rage && i === (n - 1) / 2 ? near : null);
        }
        M.vis('burst', [mouth.x, mouth.y, mouth.z, [VOID, VOID2], 20, 6, { grav: 0, life: 0.4 }]); playTone(300, 0.4, 'sawtooth', 0.1); playTone(150, 0.5, 'square', 0.05);
      }
      if (b.mt > 1.6) { b.fired = false; b.cd = rage ? 1.4 : 2.2; go('circle'); }
      break;
    }
    case 'spiral': {
      // A tightening, descending spiral, so its body ends up coiled around the arena's heart.
      const k = clamp(b.mt / 4, 0, 1);
      b.spiralA += dt * (0.9 + k * 1.3);
      const R = b.spiralR + (5.5 - b.spiralR) * k, y = b.spiralY + (C.y + 1.4 - b.spiralY) * k;
      steer(b, V3(C.x + Math.cos(b.spiralA) * R, y, C.z + Math.sin(b.spiralA) * R), 15, 4, dt);
      if (b.mt > 4.2) { go('perched', 24, 'perch'); b.pos.y = C.y + 1.4; b.vel.set(0, 0, 0); b.sweepT = 1.2; b.coneT = 2.4; M.ctx.shake(0.7); M.vis('slam', [b.pos.x, C.y + 1, b.pos.z, 1.2]); M.say('NYXHAL is coiled and exposed. Strike now!'); }
      break;
    }
    case 'perched': {
      b.vel.set(0, 0, 0); b.yaw += Math.atan2(Math.sin(Math.atan2(tp.x - b.pos.x, tp.z - b.pos.z) - b.yaw), Math.cos(Math.atan2(tp.x - b.pos.x, tp.z - b.pos.z) - b.yaw)) * Math.min(1, dt * 2);
      b.sweepT -= dt; b.coneT -= dt;
      if (b.sweepT <= 0) { // its tail lashes around the coil
        b.sweepT = rage ? 1.8 : 2.4; const q = V3(C.x, C.y + 0.6, C.z);
        M.vis('ring', [q.x, q.y, q.z, VOID2, 9, 0.5]); M.vis('ring', [q.x, q.y + 0.6, q.z, VOID, 7, 0.4]); playTone(90, 0.4, 'sawtooth', 0.12); M.ctx.shake(0.4);
        for (const p of players) { const d = Math.hypot(p.pos.x - q.x, p.pos.z - q.z); if (d < 8.5 && d > 2 && Math.abs(p.pos.y - q.y) < 3) M.hurtPlayer(p, 5, q, 16); }
      }
      if (b.coneT <= 0) { // a cone of void-fire straight ahead
        b.coneT = rage ? 2.4 : 3.2; b.netAnim = 21; setTimeout(() => { if (b.mode === 'perched') b.netAnim = 24; }, 900);
        const f = V3(Math.sin(b.yaw), 0, Math.cos(b.yaw)), mouth = b.pos.clone().add(V3(0, 1.4, 0)).addScaledVector(f, 2.5);
        for (let i = 0; i < 6; i++) setTimeout(() => {
          if (b.deadT >= 0) return;
          for (let s = -1; s <= 1; s++) {
            const a = b.yaw + s * 0.32, d = V3(Math.sin(a), 0, Math.cos(a)), at = mouth.clone().addScaledVector(d, 3 + i * 1.6); const gy = ground(at.x, at.z, b.pos.y + 2);
            M.vis('burst', [at.x, gy + 0.5, at.z, [VOID, VOID2], 6, 4, { grav: -1, life: 0.5 }]);
            for (const p of M.ctx.players()) if (Math.hypot(p.pos.x - at.x, p.pos.z - at.z) < 1.9 && Math.abs(p.pos.y - gy) < 2.5) M.hurtPlayer(p, 3, mouth, 7);
          }
        }, i * 80);
        playTone(60, 0.9, 'sawtooth', 0.1);
      }
      if (b.mt > (rage ? 6 : 8)) { go('climb'); b.vel.set(0, 10, 0); b.perchCD = 18; b.cd = 2; M.say('NYXHAL uncoils and takes to the air.'); }
      break;
    }
    case 'storm': {
      steer(b, V3(C.x, C.y + 22, C.z), 10, 2, dt);
      if (!b.stormed && b.mt > 1) {
        b.stormed = true;
        for (let i = 0; i < 12; i++) {
          const p = players[i % players.length] || near, x = p.pos.x + (i ? rnd(9) : 0), z = p.pos.z + (i ? rnd(9) : 0), y = ground(x, z, p.pos.y);
          setTimeout(() => M.vis('ring', [x, y + 0.1, z, VOID, 2, 0.7]), i * 110);
          setTimeout(() => { if (b.deadT >= 0) return; M.vis('strike', [x, y, z, VOID]); for (const pp of M.ctx.players()) if (Math.hypot(pp.pos.x - x, pp.pos.z - z) < 2.4) M.hurtPlayer(pp, 5, V3(x, y, z), 9); }, i * 110 + 700);
        }
      }
      if (b.mt > 3.2) { b.stormed = false; b.cd = 2; go('circle'); }
      break;
    }
  }
  if (b.mode !== 'dive') wyrmContact(M, b, players, 3, 10);
}
// Anything the head or body flies through gets hurt.
export function wyrmContact(M, b, players, dmg, knock) {
  if (b.contactCD > 0) return;
  for (const p of players) {
    const c = p.pos.clone().add(V3(0, 0.9, 0));
    let hit = c.distanceTo(b.pos.clone().add(V3(0, 1.1, 0))) < 2.4;
    if (!hit) for (const g of b.segs) if (g.visible && c.distanceTo(g.position) < g.userData.w * 0.55 + 0.7) { hit = true; break; }
    if (hit) { M.hurtPlayer(p, dmg, b.pos, knock); b.contactCD = 0.7; }
  }
}

// ---------- rising out of the void ----------
export function wyrmIntro(M, b, dt) {
  b.pos.y += dt * 7.5; b.pos.z += dt * 1.5; b.yaw = 0;
  if (Math.random() < dt * 30) M.fx.emit({ x: b.pos.x + rnd(3), y: b.pos.y - Math.random() * 6, z: b.pos.z + rnd(3), vx: rnd(1), vy: 4, vz: rnd(1), life: 0.9, color: Math.random() < 0.5 ? VOID : VOID2, grav: 0, drag: 0.5, glow: true, size: 0.2 });
}

// ---------- animation (everyone) ----------
export function wyrmAnimate(M, b, dt) {
  const P = b.P, t = b.age, code = b.netAnim, C = centre(b);
  // Pitch the head with its climb or dive (works for snapshot followers too).
  const prev = b.prevPos || b.pos.clone(), dv = b.pos.clone().sub(prev); b.prevPos = b.pos.clone();
  const hs = Math.hypot(dv.x, dv.z), pitch = dt > 0 && (hs > 1e-4 || Math.abs(dv.y) > 1e-4) ? clamp(-Math.atan2(dv.y, hs), -0.9, 0.9) : 0;
  b.pitch = (b.pitch || 0) + (pitch - (b.pitch || 0)) * Math.min(1, dt * 5);
  b.root.rotation.order = 'YXZ'; b.root.rotation.set(code === 24 ? -0.25 : b.pitch, b.yaw, Math.sin(t * 0.9) * 0.06);
  // Jaw, horns and the rune-light.
  const open = code === 21 ? 0.75 + Math.sin(t * 30) * 0.05 : code === 20 || code === 25 ? 0.9 : code === 23 ? 0.55 : code === 22 ? 0.35 : 0.08 + Math.max(0, Math.sin(t * 0.8)) * 0.08;
  P.jaw.rotation.x = open; P.skull.rotation.x = -open * 0.25;
  const k = 0.75 + Math.sin(t * 3) * 0.2 + (code ? 0.15 : 0); b.glow.color.setRGB(Math.min(1, k), Math.min(1, k), Math.min(1, k));
  if (code === 21 || code === 20) for (let i = 0; i < 2; i++) M.fx.emit({ x: b.pos.x + Math.sin(b.yaw) * 2.6 + rnd(0.3), y: b.pos.y + 0.9, z: b.pos.z + Math.cos(b.yaw) * 2.6 + rnd(0.3), vx: Math.sin(b.yaw) * 8 + rnd(2), vy: rnd(2) - 2, vz: Math.cos(b.yaw) * 8 + rnd(2), life: 0.5, color: Math.random() < 0.5 ? VOID : VOID2, grav: 0, drag: 1, glow: true, size: 0.25 });
  // The body follows the path the head took.
  const anchor = b.pos.clone().add(V3(0, 1.1, 0)).addScaledVector(V3(Math.sin(b.yaw), 0, Math.cos(b.yaw)), -1.4);
  const tr = b.trail, last = tr[tr.length - 1];
  if (!last || last.distanceTo(anchor) > 0.25) { tr.push(anchor.clone()); if (tr.length > NSEG * 12) tr.splice(0, tr.length - NSEG * 12); }
  let idx = tr.length - 1, acc = 0, prevP = anchor.clone();
  const perched = code === 24 && b.deadT < 0;
  for (let i = 0; i < b.segs.length; i++) {
    const g = b.segs[i], want = (i + 1) * SPACING;
    while (idx > 0 && acc + prevP.distanceTo(tr[idx - 1]) < want) { acc += prevP.distanceTo(tr[idx - 1]); prevP = tr[idx - 1]; idx--; }
    let p;
    if (idx > 0) { const n = tr[idx - 1], d = prevP.distanceTo(n) || 1; p = prevP.clone().lerp(n, clamp((want - acc) / d, 0, 1)); } else p = prevP.clone();
    if (perched) p.y = Math.max(p.y, C.y + g.userData.w * 0.45 + 0.1); // lying on the arena floor
    // A slow serpentine ripple travels down the body.
    p.y += Math.sin(t * 3 - i * 0.6) * 0.12 * (perched ? 0.3 : 1);
    const ahead = i === 0 ? anchor : b.segs[i - 1].position;
    g.position.copy(p); g.lookAt(ahead);
    if (g.userData.wings) {
      const beat = perched ? 0.25 + Math.sin(t * 1.2) * 0.1 : code === 22 ? -0.5 : Math.sin(t * (b.vel.y > 2 || (dv.y > 0.05) ? 6 : 3.2) + i) * 0.65;
      g.userData.wings[0].rotation.z = beat + (perched ? 0.7 : 0); g.userData.wings[1].rotation.z = -beat - (perched ? 0.7 : 0);
    }
  }
}

// ---------- death: the body bursts apart from the tail up, the skull falls ----------
export function wyrmDying(M, b, dt) {
  const n = b.segs.length, gone = Math.floor(clamp(b.deadT / 2.4, 0, 1) * n);
  for (let i = n - 1; i >= n - gone; i--) {
    const g = b.segs[i]; if (!g.visible) continue;
    g.visible = false; const q = g.position;
    M.fx.burst(q.x, q.y, q.z, [VOID, VOID2, [0.25, 0.15, 0.35]], 24, 7, { grav: 4, life: 0.8 }); M.ctx.shake(0.25); playTone(120 + i * 15, 0.2, 'sawtooth', 0.06);
  }
  b.vel.y -= 14 * dt; b.pos.addScaledVector(b.vel, dt); b.root.position.copy(b.pos);
  b.root.rotation.z = Math.min(1.2, b.deadT); b.P.jaw.rotation.x = 0.9;
  if (b.deadT > 3 && !b.burst) { b.burst = true; M.fx.burst(b.pos.x, b.pos.y + 1, b.pos.z, [VOID, VOID2, [1, 1, 1]], 90, 12, { grav: 0, life: 1.1 }); b.root.visible = false; }
}
// Ray test against the body (the head is tested like any boss).
export function wyrmRay(b, o, dir, maxD) {
  let best = null;
  for (const g of b.segs || []) {
    if (!g.visible) continue;
    const r = g.userData.w * 0.55 + 0.2, oc = g.position.clone().sub(o), tc = oc.dot(dir); if (tc < 0 || tc > maxD) continue;
    const d2 = oc.lengthSq() - tc * tc; if (d2 > r * r) continue;
    const t = tc - Math.sqrt(r * r - d2); if (!best || t < best) best = Math.max(0, t);
  }
  return best;
}
export function wyrmNear(b, x, y, z, r) { for (const g of b.segs || []) if (g.visible && Math.hypot(g.position.x - x, g.position.y - y, g.position.z - z) < r + g.userData.w * 0.55) return true; return false; }
