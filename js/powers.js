// Super-powers. Pick one in the Skin menu; effect colours come from your skin.
import * as THREE from '../vendor/three.module.min.js';
import { B, BLOCKS, TYPE, LIQUID } from './blocks.js';
import { playTone, playSound } from './audio.js';

export const POWERS = {
  none: { name: 'No power', desc: '' },
  speed: { name: 'Speedster', desc: 'F: toggle speed mode. Hold R / double-tap W for full speed. Runs up walls of 1 block and across water, with a lightning trail and after-images.' },
  flight: { name: 'Flight', desc: 'F: take off / land. Hold R to boost (sonic boom). Space/Shift go up/down.' },
  strength: { name: 'Super Strength', desc: 'Punches break any block instantly and launch animals. F: giant leap, then a ground-slam crater when you land.' },
  pyro: { name: 'Pyro', desc: 'F: hurl fireballs that explode on impact. Hands burn while charged.' },
  cryo: { name: 'Cryo', desc: 'Hold F: freeze beam. Freezes water into ice and builds ice walls.' },
  blink: { name: 'Blink', desc: 'F: teleport to where you look (up to 40 blocks).' },
  storm: { name: 'Storm', desc: 'F: call down lightning where you look. Static crackles around you.' },
};
const DEFAULT_COLOR = { speed: [1, 0.8, 0.15], flight: [0.5, 0.8, 1], strength: [1, 0.85, 0.4], pyro: [1, 0.45, 0.1], cryo: [0.55, 0.9, 1], blink: [0.75, 0.35, 1], storm: [0.6, 0.75, 1], none: [1, 1, 1] };

// Pick the most vivid colour from the skin's torso/arms/legs (e.g. red suit -> red lightning).
export function skinColor(canvas) {
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const d = g.getImageData(0, 0, 64, 64).data;
  const buckets = new Array(12).fill(0).map(() => ({ w: 0, r: 0, g: 0, b: 0 }));
  const regions = [[16, 20, 40, 32], [40, 20, 56, 32], [0, 20, 16, 32], [16, 36, 40, 48]];
  for (const [x0, y0, x1, y1] of regions) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * 64 + x) * 4; if (d[i + 3] < 128) continue;
    const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), sat = mx ? (mx - mn) / mx : 0;
    if (sat < 0.35 || mx < 0.25) continue;
    let h = 0; const c = mx - mn;
    if (mx === r) h = ((gg - b) / c + 6) % 6; else if (mx === gg) h = (b - r) / c + 2; else h = (r - gg) / c + 4;
    const k = buckets[Math.floor(h * 2) % 12]; const w = sat * mx;
    k.w += w; k.r += r * w; k.g += gg * w; k.b += b * w;
  }
  const best = buckets.reduce((a, b) => (b.w > a.w ? b : a));
  if (best.w < 3) return null;
  let col = [best.r / best.w, best.g / best.w, best.b / best.w];
  const mx = Math.max(...col); col = col.map(v => Math.min(1, v / mx * 1.0)); // full brightness
  return col;
}
export function powerColor(power, skinCol) { return skinCol || DEFAULT_COLOR[power] || [1, 1, 1]; }

// ---------- Continuous speedster/flight trail (used for local and remote players) ----------
const RIBBON = 36;
export class PowerTrail {
  constructor(scene, fx, after) {
    this.scene = scene; this.fx = fx; this.after = after;
    this.hist = []; this.boltT = 0; this.ghostT = 0; this.arcT = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RIBBON * 2 * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(RIBBON * 2 * 3), 3));
    const idx = []; for (let i = 0; i < RIBBON - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    this.ribbon = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.ribbon.frustumCulled = false; this.ribbon.renderOrder = 3; this.ribbon.visible = false;
    scene.add(this.ribbon);
  }
  dispose() { this.scene.remove(this.ribbon); this.ribbon.geometry.dispose(); this.ribbon.material.dispose(); }

  // kind: 'speed' | 'flight' | null
  update(dt, kind, pos, speed, color, model, height = 1.8) {
    const fast = kind && speed > (kind === 'speed' ? 7 : 12);
    const now = performance.now() / 1000;
    if (fast) this.hist.push({ x: pos.x, y: pos.y, z: pos.z, t: now });
    while (this.hist.length && (now - this.hist[0].t > 0.45 || this.hist.length > RIBBON)) this.hist.shift();
    const H = this.hist;
    this.ribbon.visible = H.length > 2;
    if (this.ribbon.visible) {
      const P = this.ribbon.geometry.attributes.position.array, C = this.ribbon.geometry.attributes.color.array;
      const lo = kind === 'flight' ? 0.7 : 0.25, hi = kind === 'flight' ? 1.3 : 1.55;
      for (let i = 0; i < RIBBON; i++) {
        const h = H[Math.min(i, H.length - 1)];
        const f = Math.min(i, H.length - 1) / (H.length - 1);
        const fl = Math.sin(now * 40 + i) * 0.04;
        P[i * 6] = h.x; P[i * 6 + 1] = h.y + lo + fl; P[i * 6 + 2] = h.z;
        P[i * 6 + 3] = h.x; P[i * 6 + 4] = h.y + hi - fl; P[i * 6 + 5] = h.z;
        const k = f * f * 0.8;
        for (let j = 0; j < 2; j++) { C[i * 6 + j * 3] = color[0] * k; C[i * 6 + j * 3 + 1] = color[1] * k; C[i * 6 + j * 3 + 2] = color[2] * k; }
      }
      this.ribbon.geometry.attributes.position.needsUpdate = this.ribbon.geometry.attributes.color.needsUpdate = true;
    }
    if (!fast) return;
    const fx = this.fx;
    // Lightning bolts chaining through the trail: coloured outer bolt + white-hot core.
    this.boltT -= dt;
    if (this.boltT <= 0 && H.length > 4) {
      this.boltT = kind === 'speed' ? 0.045 : 0.12;
      // Most bolts chase the runner: they start a few metres back and strike his body,
      // pushed out sideways so they read from behind as well as from the side.
      const last = H.length - 1, near = Math.random() < 0.7;
      const i1 = near ? last : Math.floor(Math.random() * (H.length - 4)) + 3;
      const i0 = Math.max(0, i1 - 2 - Math.floor(Math.random() * (near ? 5 : 4)));
      const yoff = () => 0.3 + Math.random() * (height - 0.4);
      const dx = H[last].x - H[0].x, dz = H[last].z - H[0].z, dl = Math.hypot(dx, dz) || 1;
      const sx = -dz / dl, sz = dx / dl, side = (Math.random() < 0.5 ? -1 : 1);
      const s0 = side * (0.4 + Math.random() * 0.7), s1 = side * (0.1 + Math.random() * 0.3);
      const a = new THREE.Vector3(H[i0].x + sx * s0, H[i0].y + yoff(), H[i0].z + sz * s0);
      const b = new THREE.Vector3(H[i1].x + sx * s1, H[i1].y + yoff(), H[i1].z + sz * s1);
      fx.bolt(a, b, color, 0.2, 0.7, 1);
    }
    // Crackling arcs over the body.
    this.arcT -= dt;
    if (this.arcT <= 0) {
      this.arcT = 0.06;
      const c = new THREE.Vector3(pos.x, pos.y + 0.3 + Math.random() * (height - 0.3), pos.z);
      const d = c.clone().add(new THREE.Vector3((Math.random() - 0.5) * 1.4, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.4));
      fx.bolt(c, d, color, 0.08, 0.35, 0, 0.045);
    }
    // Sparks kicked up from the feet + glowing embers.
    for (let i = 0; i < 2; i++) fx.emit({ x: pos.x + (Math.random() - 0.5) * 0.5, y: pos.y + 0.1 + Math.random() * 0.2, z: pos.z + (Math.random() - 0.5) * 0.5, vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 2.5, vz: (Math.random() - 0.5) * 2, life: 0.35, color: Math.random() < 0.3 ? [1, 1, 1] : color, grav: 9, drag: 1, glow: true });
    // After-images.
    this.ghostT -= dt;
    if (this.ghostT <= 0 && model) { this.ghostT = kind === 'speed' ? 0.035 : 0.08; this.after.spawn(model, color); }
  }
}

// ---------- Local power controller ----------
export class Powers {
  constructor(ctx) {
    this.ctx = ctx; this.id = 'none'; this.active = false; this.cd = 0; this.castT = 0; this.beamHeld = false;
    this.leaping = false; this.boosting = false; this.beamT = 0; this.handT = 0; this.stormT = 0;
  }
  setPower(id) { this.id = POWERS[id] ? id : 'none'; this.active = false; this.leaping = false; this.applyToPlayer(); }
  get color() { return this.ctx.color(); }

  // Physics modifiers on the Player object.
  applyToPlayer() {
    const p = this.ctx.player();
    p.runSpeed = null; p.flySpeed = null; p.waterWalk = false; p.canFly = false; p.autoStep = false; p.noFall = false;
    if (this.id === 'speed' && this.active) { p.runSpeed = [9, 30]; p.waterWalk = true; p.autoStep = true; p.noFall = true; }
    if (this.id === 'flight') { p.canFly = true; p.flySpeed = [14, 32]; p.noFall = true; }
    if (this.id === 'strength') p.noFall = true;
  }

  press() {
    const c = this.ctx, p = c.player();
    if (this.cd > 0 && this.id !== 'speed' && this.id !== 'flight') return;
    switch (this.id) {
      case 'speed':
        this.active = !this.active; this.applyToPlayer();
        c.fx.burst(p.pos.x, p.pos.y + 1, p.pos.z, this.color, 30, 5, { grav: 0 });
        c.fx.ring(p.pos.x, p.pos.y + 0.1, p.pos.z, this.color, 3, 0.4);
        playTone(this.active ? 300 : 700, 0.25, 'sawtooth', 0.08); playTone(this.active ? 900 : 200, 0.2, 'square', 0.04);
        c.toast(this.active ? 'Speed mode ON' : 'Speed mode off');
        c.send({ k: 'zap', a: [p.pos.x, p.pos.y, p.pos.z] });
        break;
      case 'flight':
        p.flying = !p.flying; p.vel.y = p.flying ? 6 : p.vel.y;
        if (p.flying) { c.fx.ring(p.pos.x, p.pos.y + 0.1, p.pos.z, this.color, 3.5, 0.5); c.fx.burst(p.pos.x, p.pos.y, p.pos.z, [0.9, 0.9, 0.9], 24, 4, { glow: false, grav: 1, life: 0.6 }); playSound('sand', 'dig'); }
        c.send({ k: 'takeoff', a: [p.pos.x, p.pos.y, p.pos.z] });
        break;
      case 'strength':
        if (!p.onGround) return;
        const dir = c.dir();
        p.vel.set(dir.x * 9, 15, dir.z * 9); p.onGround = false; this.leaping = true; this.cd = 1.2; this.castT = 0.6;
        c.fx.ring(p.pos.x, p.pos.y + 0.1, p.pos.z, [0.9, 0.85, 0.7], 2.5, 0.4);
        c.fx.burst(p.pos.x, p.pos.y + 0.1, p.pos.z, [0.6, 0.5, 0.4], 20, 4, { glow: false, grav: 10 });
        playTone(90, 0.3, 'sawtooth', 0.12);
        break;
      case 'pyro': this.fireball(); this.cd = 0.45; this.castT = 0.35; break;
      case 'cryo': this.beamHeld = true; break;
      case 'blink': this.blink(); this.cd = 0.6; this.castT = 0.3; break;
      case 'storm': this.lightning(); this.cd = 1.1; this.castT = 0.5; break;
    }
  }
  release() { this.beamHeld = false; }

  update(dt, input) {
    const c = this.ctx, p = c.player();
    this.cd = Math.max(0, this.cd - dt); this.castT = Math.max(0, this.castT - dt);
    if (this.id === 'flight') {
      const boost = p.flying && input.sprint && input.fwd > 0;
      if (boost && !this.boosting) { const q = p.pos; c.fx.ring(q.x, q.y + 0.9, q.z, [1, 1, 1], 5, 0.5); playTone(60, 0.5, 'sawtooth', 0.15); c.shake(0.3); c.send({ k: 'boom', a: [q.x, q.y, q.z] }); }
      this.boosting = boost;
      if (p.flying && p.speed > 12 && Math.random() < dt * 30) {
        const d = c.dir();
        c.fx.emit({ x: p.pos.x + (Math.random() - 0.5) * 3 + d.x * 4, y: p.pos.y + Math.random() * 2.5, z: p.pos.z + (Math.random() - 0.5) * 3 + d.z * 4, vx: -d.x * 25, vy: -d.y * 25, vz: -d.z * 25, life: 0.25, color: [0.8, 0.9, 1], grav: 0, drag: 0, glow: true });
      }
    }
    if (this.id === 'strength' && this.leaping && p.onGround) { this.leaping = false; this.slam(); }
    if (this.id === 'cryo' && this.beamHeld) { this.beamT -= dt; this.castT = 0.2; if (this.beamT <= 0) { this.beamT = 0.08; this.iceBeam(); } }
    if (this.id === 'pyro' && this.cd <= 0) {
      this.handT -= dt;
      if (this.handT <= 0) { this.handT = 0.05; const h = c.handPos(); c.fx.emit({ x: h.x, y: h.y, z: h.z, vx: (Math.random() - 0.5) * 0.6, vy: 1.4, vz: (Math.random() - 0.5) * 0.6, life: 0.4, color: Math.random() < 0.5 ? [1, 0.5, 0.1] : [1, 0.85, 0.3], grav: -1, drag: 1, glow: true }); }
    }
    if (this.id === 'storm') {
      this.stormT -= dt;
      if (this.stormT <= 0) { this.stormT = 0.25 + Math.random() * 0.4; const q = p.pos; const a = new THREE.Vector3(q.x + (Math.random() - 0.5), q.y + 0.4 + Math.random() * 1.4, q.z + (Math.random() - 0.5)); c.fx.bolt(a, a.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.8)), this.color, 0.07, 0.2, 0); }
    }
  }

  // Pose name for the player model.
  pose(p) {
    if (this.castT > 0) return this.id === 'cryo' ? 'beam' : this.leaping ? 'slam' : 'cast';
    if (this.leaping) return 'slam';
    if (this.id === 'speed' && this.active && p.onGround && p.speed > 7) return 'run';
    if (p.flying && this.id === 'flight') return p.speed > 6 ? 'fly' : 'hover';
    return null;
  }
  trailKind(p) { return this.id === 'speed' && this.active ? 'speed' : this.id === 'flight' && p.flying ? 'flight' : null; }

  // ----- abilities -----
  fireball(remote) {
    const c = this.ctx, o = remote ? remote.o : c.handPos(), d = remote ? remote.d : c.dir();
    const col = remote ? remote.col : this.color;
    if (!remote) c.send({ k: 'fireball', a: [o.x, o.y, o.z, d.x, d.y, d.z], col });
    fireballFx(c, o, d, col, !remote);
    playTone(220, 0.25, 'sawtooth', 0.08);
  }
  slam() {
    const c = this.ctx, p = c.player();
    const x = p.pos.x, y = p.pos.y, z = p.pos.z;
    slamFx(c.fx, x, y, z); c.shake(0.8); c.send({ k: 'slam', a: [x, y, z] });
    playTone(55, 0.6, 'sawtooth', 0.2); playSound('stone', 'dig');
    const r = 2.6;
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) for (let dy = -2; dy <= 0; dy++) {
      const bx = Math.floor(x) + dx, by = Math.floor(y) - 1 + dy, bz = Math.floor(z) + dz;
      if (dx * dx + dz * dz + dy * dy * 3 > r * r) continue;
      const id = c.world().getBlock(bx, by, bz);
      if (id && id !== B.BEDROCK && TYPE[id] !== LIQUID) c.setBlock(bx, by, bz, 0);
    }
    c.hurtMobsNear(x, y, z, 5, 6, 9);
  }
  blink() {
    const c = this.ctx, p = c.player(), o = c.eye(), d = c.dir();
    const hit = c.world().raycast(o, d, 40);
    let tx, ty, tz;
    if (hit) { tx = hit.x + 0.5 + hit.nx * 0.8; ty = hit.y + (hit.ny > 0 ? 1 : 0) + Math.min(0, hit.ny); tz = hit.z + 0.5 + hit.nz * 0.8; if (hit.ny === 0) ty = hit.y; }
    else { tx = o.x + d.x * 40; ty = o.y + d.y * 40 - 1.6; tz = o.z + d.z * 40; }
    // find space
    for (let k = 0; k < 4 && c.player().collides(c.world(), tx, ty, tz); k++) ty += 1;
    const from = p.pos.clone();
    blinkFx(c.fx, from, new THREE.Vector3(tx, ty, tz), this.color);
    c.send({ k: 'blink', a: [from.x, from.y, from.z, tx, ty, tz], col: this.color });
    c.ghost();
    p.pos.set(tx, ty, tz); p.vel.set(0, 0, 0); p.maxFallY = null;
    playTone(1200, 0.18, 'sine', 0.1); playTone(400, 0.25, 'triangle', 0.06);
  }
  lightning() {
    const c = this.ctx, o = c.eye(), d = c.dir();
    const hit = c.world().raycast(o, d, 60);
    const t = hit ? new THREE.Vector3(hit.x + 0.5, hit.y + 1, hit.z + 0.5) : o.clone().addScaledVector(d, 60);
    lightningFx(c, t, this.color); c.send({ k: 'bolt', a: [t.x, t.y, t.z], col: this.color });
    c.shake(0.5);
    if (hit) {
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 0; dy++) {
        if (Math.abs(dx) + Math.abs(dz) + Math.abs(dy) > 1) continue;
        const id = c.world().getBlock(hit.x + dx, hit.y + dy, hit.z + dz);
        if (id && id !== B.BEDROCK && TYPE[id] !== LIQUID) c.setBlock(hit.x + dx, hit.y + dy, hit.z + dz, id === B.SAND ? B.GLASS : 0);
      }
    }
    c.hurtMobsNear(t.x, t.y, t.z, 3.5, 8, 6);
  }
  iceBeam() {
    const c = this.ctx, o = c.handPos(), d = c.dir();
    const hit = c.world().raycast(c.eye(), d, 30, true);
    const end = hit ? new THREE.Vector3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5) : c.eye().addScaledVector(d, 30);
    iceBeamFx(c.fx, o, end, this.color);
    c.send({ k: 'ice', a: [o.x, o.y, o.z, end.x, end.y, end.z], col: this.color });
    if (Math.random() < 0.5) playTone(1800 + Math.random() * 600, 0.05, 'sine', 0.03);
    if (!hit) return;
    const w = c.world();
    if (hit.id === B.WATER) {
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (w.getBlock(hit.x + dx, hit.y, hit.z + dz) === B.WATER && w.getBlock(hit.x + dx, hit.y + 1, hit.z + dz) !== B.WATER) c.setBlock(hit.x + dx, hit.y, hit.z + dz, B.ICE);
    } else {
      const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz;
      const cur = w.getBlock(x, y, z);
      if ((cur === 0 || cur === B.WATER) && !c.player().collides(w, c.player().pos.x, c.player().pos.y, c.player().pos.z) && !boxHitsPlayer(c.player(), x, y, z)) c.setBlock(x, y, z, B.ICE);
    }
    c.hurtMobsNear(end.x, end.y, end.z, 1.5, 1, 1);
  }
}
function boxHitsPlayer(p, x, y, z) { return x + 1 > p.pos.x - 0.3 && x < p.pos.x + 0.3 && y + 1 > p.pos.y && y < p.pos.y + 1.8 && z + 1 > p.pos.z - 0.3 && z < p.pos.z + 0.3; }

// ---------- Shared one-shot effects (also played for remote players) ----------
export function fireballFx(c, o, d, col, owner) {
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.75, 0.3) }));
  c.fx.projectile({
    pos: new THREE.Vector3(o.x, o.y, o.z), vel: new THREE.Vector3(d.x, d.y, d.z).multiplyScalar(26), grav: 2, mesh, life: 3,
    hitMob: owner ? c.mobRay : null,
    trail: (fx, p) => {
      for (let i = 0; i < 3; i++) fx.emit({ x: p.pos.x, y: p.pos.y, z: p.pos.z, vx: (Math.random() - 0.5) * 1.5, vy: (Math.random() - 0.5) * 1.5 + 0.5, vz: (Math.random() - 0.5) * 1.5, life: 0.35, color: [[1, 0.9, 0.4], [1, 0.45, 0.1], col][i], grav: -2, drag: 2, glow: true });
      if (Math.random() < 0.3) fx.emit({ x: p.pos.x, y: p.pos.y, z: p.pos.z, vx: 0, vy: 0.6, vz: 0, life: 0.7, color: [0.25, 0.25, 0.25], grav: -1, drag: 1, glow: false });
    },
    onHit: (hit, p) => {
      explosionFx(c.fx, p.pos.x, p.pos.y, p.pos.z, col); c.shake(0.35 / Math.max(1, c.eye().distanceTo(p.pos) / 8));
      playTone(70, 0.5, 'sawtooth', 0.15); playSound('stone', 'dig');
      if (owner) {
        const w = c.world(), cx = Math.floor(p.pos.x), cy = Math.floor(p.pos.y), cz = Math.floor(p.pos.z);
        for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) for (let dz = -2; dz <= 2; dz++) {
          if (dx * dx + dy * dy + dz * dz > 4.5 + Math.random() * 2) continue;
          const id = w.getBlock(cx + dx, cy + dy, cz + dz);
          if (id && id !== B.BEDROCK && TYPE[id] !== LIQUID) c.setBlock(cx + dx, cy + dy, cz + dz, 0);
        }
        c.hurtMobsNear(p.pos.x, p.pos.y, p.pos.z, 3.5, 7, 8);
      }
    },
  });
}
export function explosionFx(fx, x, y, z, col) {
  fx.burst(x, y, z, [[1, 0.95, 0.5], [1, 0.5, 0.1], col || [1, 0.3, 0]], 70, 7, { grav: -1, drag: 3, life: 0.7 });
  fx.burst(x, y, z, [[0.3, 0.3, 0.3], [0.45, 0.42, 0.4]], 30, 3, { glow: false, grav: -2, drag: 2, life: 1.3 });
  fx.ring(x, y, z, [1, 0.6, 0.2], 5, 0.45);
  fx.flash = Math.max(fx.flash, 0.35);
}
export function slamFx(fx, x, y, z) {
  fx.ring(x, y + 0.1, z, [1, 0.9, 0.6], 7, 0.6);
  fx.ring(x, y + 0.3, z, [1, 1, 1], 4, 0.35);
  fx.burst(x, y + 0.2, z, [[0.55, 0.45, 0.35], [0.4, 0.35, 0.3]], 60, 8, { glow: false, grav: 14, drag: 1, life: 1.1, up: 3 });
  fx.burst(x, y + 0.2, z, [1, 0.9, 0.6], 25, 6, { grav: 0, drag: 3, life: 0.4 });
}
export function blinkFx(fx, a, b, col) {
  for (const q of [a, b]) {
    fx.burst(q.x, q.y + 1, q.z, [col, [1, 1, 1]], 40, 4, { grav: 0, drag: 4, life: 0.6 });
    fx.ring(q.x, q.y + 0.1, q.z, col, 2, 0.35);
  }
  const steps = Math.min(30, Math.ceil(a.distanceTo(b)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    fx.emit({ x: a.x + (b.x - a.x) * t, y: a.y + 1 + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, vx: (Math.random() - 0.5), vy: (Math.random() - 0.5), vz: (Math.random() - 0.5), life: 0.5, color: col, grav: 0, drag: 2, glow: true });
  }
}
export function lightningFx(c, t, col) {
  const top = t.clone().add(new THREE.Vector3((Math.random() - 0.5) * 6, 45, (Math.random() - 0.5) * 6));
  c.fx.bolt(top, t, col, 0.35, 2.2, 3);
  c.fx.bolt(top, t, [1, 1, 1], 0.25, 1.2, 1);
  c.fx.bolt(top, t, col, 0.3, 2.6, 2);
  c.fx.burst(t.x, t.y, t.z, [[1, 1, 1], col], 50, 6, { grav: 3, drag: 2, life: 0.6 });
  c.fx.ring(t.x, t.y, t.z, col, 4, 0.4);
  c.fx.flash = 1;
  playTone(45, 0.9, 'sawtooth', 0.2); playSound('glass', 'dig');
}
export function iceBeamFx(fx, a, b, col) {
  fx.beam(a, b, col, 0.09, 0.09); fx.beam(a, b, [1, 1, 1], 0.035, 0.09);
  for (let i = 0; i < 3; i++) fx.emit({ x: b.x, y: b.y, z: b.z, vx: (Math.random() - 0.5) * 3, vy: Math.random() * 2, vz: (Math.random() - 0.5) * 3, life: 0.5, color: [0.85, 0.95, 1], grav: 4, drag: 1, glow: true });
}
