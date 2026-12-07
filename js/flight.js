// High-speed flight, per hero, seen by everyone (every client runs this for every flier from their motion).
//  'ki'    Goku-style: a glowing ki bow-shock pushed ahead of you, shock rings peeling off it, a ki wake behind,
//          a burst when you take off, and the ground / water torn up underneath when you fly low.
//  'super' Superman: the sound barrier in stages. Transonic vapour collar, MACH 1 boom, MACH 2 boom with a
//          visible Mach cone, then hypersonic: the air ahead turns to glowing plasma and you leave an ionised trail.
//  'air'   other fliers (Wonder Woman, Storm, Iron Man...): the transonic collar and a ground wake.
import * as THREE from '../vendor/three.module.min.js';
import { B } from './blocks.js';
import { playTone } from './audio.js';
import { blockColor } from './physics.js';

const N = 40;                          // wake samples
const STAGE_AT = [0, 38, 66, 96];      // super: Mach 1 boom, Mach 2, hypersonic (Mach 5)
// Game speed (blocks/s) to the Mach number shown: 38 = Mach 1, 66 = Mach 2, 96 = Mach 5, then on up.
const machOf = v => v < 38 ? v / 38 : v < 66 ? 1 + (v - 38) / 28 : v < 96 ? 2 + 3 * (v - 66) / 30 : 5 + (v - 96) / 10;
const V = () => new THREE.Vector3();
const rnd = s => (Math.random() - 0.5) * 2 * s;

// Fresnel glow: bright at the grazing edges, see-through face-on, with streaks racing back over it.
const VERT = `varying vec3 vN; varying vec3 vV; varying vec2 vUv;
void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = -mv.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * mv; }`;
const FRAG = `uniform vec3 uCol; uniform float uOp; uniform float uTime; uniform float uStreak; uniform float uEdge;
varying vec3 vN; varying vec3 vV; varying vec2 vUv;
void main() {
  float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), uEdge);
  float s = 1.0 + uStreak * (0.35 * sin(vUv.x * 56.0 + uTime * 5.0) + 0.3 * sin(vUv.y * 18.0 + uTime * 30.0));
  float a = uOp * (0.12 + 0.88 * f) * s * smoothstep(0.0, 0.45, vUv.y);
  gl_FragColor = vec4(uCol, clamp(a, 0.0, 1.0));
}`;
const glowMat = (additive, edge = 1.6) => new THREE.ShaderMaterial({
  vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  uniforms: { uCol: { value: new THREE.Color(1, 1, 1) }, uOp: { value: 0 }, uTime: { value: 0 }, uStreak: { value: 1 }, uEdge: { value: edge } },
});
// Shared geometry (apex at the origin, opening back along -Z).
const CAP = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, 1.25).rotateX(Math.PI / 2).translate(0, 0, -1);
const CONE = new THREE.ConeGeometry(1, 1, 32, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.5);

export class FlightFx {
  // opts: { local: this is you (camera shake, FOV, HUD), shake(a), fovKick(a), camPos() }
  constructor(scene, fx, after, opts = {}) {
    this.scene = scene; this.fx = fx; this.after = after; this.o = opts;
    this.last = V(); this.has = false; this.vel = V(); this.dir = V().set(0, 0, -1); this.v = 0; this.t = 0;
    this.stage = 0; this.fastT = 0; this.slowT = 9; this.ringT = 0; this.sprayT = 0; this.humT = 0; this.streakT = 0;
    this.ctr = V(); this.tmp = V(); this.tmp2 = V(); this.side = V(); this.up = V(); this.look = V();
    this.bow = new THREE.Mesh(CAP, glowMat(true, 1.4)); this.bowIn = new THREE.Mesh(CAP, glowMat(true, 3));
    this.collar = new THREE.Mesh(CONE, glowMat(false, 1.2)); this.mach = new THREE.Mesh(CONE, glowMat(true, 2.2));
    for (const m of [this.bow, this.bowIn, this.collar, this.mach]) { m.visible = false; m.frustumCulled = false; m.renderOrder = 4; scene.add(m); }
    // Wake: two crossed strips following the flier, thick at you and tapering away.
    this.hist = new Float32Array(N * 4); this.hn = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 4 * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 4 * 3), 3));
    const idx = []; for (const s of [0, N * 2]) for (let i = 0; i < N - 1; i++) { const a = s + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.wake = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.wake.frustumCulled = false; this.wake.renderOrder = 3; this.wake.visible = false; scene.add(this.wake);
    this.col = new THREE.Color(); this.hot = new THREE.Color(1, 0.55, 0.2);
    if (opts.local) { this.hud = document.createElement('div'); this.hud.id = 'machHud'; document.body.appendChild(this.hud); }
  }
  dispose() {
    for (const m of [this.bow, this.bowIn, this.collar, this.mach]) { this.scene.remove(m); m.material.dispose(); }
    this.scene.remove(this.wake); this.wake.geometry.dispose(); this.wake.material.dispose(); if (this.hud) this.hud.remove();
  }
  // How loud an effect is where the camera is (remote fliers far away are quiet).
  vol() { const c = this.o.camPos && this.o.camPos(); if (!c || this.o.local) return 1; return Math.max(0, 1 - c.distanceTo(this.ctr) / 90); }
  tone(f, d, type, v) { const k = this.vol(); if (k > 0.05) playTone(f, d, type, v * k); }
  off() {
    this.bow.visible = this.bowIn.visible = this.collar.visible = this.mach.visible = this.wake.visible = false;
    this.has = false; this.hn = 0; this.stage = 0; this.v = 0;
    if (this.hud) this.hud.style.opacity = 0;
  }

  update(dt, style, color, pos, model, world) {
    if (!style || dt <= 0) { this.off(); return; }
    this.t += dt;
    const ctr = this.ctr.set(pos.x, pos.y + 0.9, pos.z);
    // Velocity from how this flier really moved (works the same for you and for friends).
    if (this.has) {
      this.tmp.subVectors(ctr, this.last).multiplyScalar(1 / dt);
      if (this.tmp.lengthSq() > 250 * 250) this.tmp.set(0, 0, 0); // a teleport, not flight
      this.vel.lerp(this.tmp, Math.min(1, dt * 8));
    }
    this.last.copy(ctr); this.has = true;
    this.v = this.vel.length();
    if (this.v > 2) this.dir.copy(this.vel).multiplyScalar(1 / this.v);
    const v = this.v, d = this.dir, col = this.col.setRGB(color[0], color[1], color[2]);
    // Frame across the flight direction.
    this.side.set(-d.z, 0, d.x); if (this.side.lengthSq() < 1e-4) this.side.set(1, 0, 0); this.side.normalize();
    this.up.crossVectors(this.side, d).normalize();
    this.pushWake(ctr);
    if (style === 'ki') this.ki(dt, col, ctr, v, model, world);
    else if (style === 'super') this.superman(dt, col, ctr, v, model, world);
    else this.air(dt, col, ctr, v, world);
    this.drawWake(style, col, v);
  }

  pushWake(c) {
    const H = this.hist;
    if (this.hn === N) H.copyWithin(0, 4); else this.hn++;
    const i = (this.hn - 1) * 4; H[i] = c.x; H[i + 1] = c.y; H[i + 2] = c.z; H[i + 3] = this.t;
    // Drop samples older than half a second.
    let drop = 0; while (drop < this.hn - 1 && this.t - H[drop * 4 + 3] > 0.5) drop++;
    if (drop) { H.copyWithin(0, drop * 4, this.hn * 4); this.hn -= drop; }
  }
  drawWake(style, col, v) {
    const on = this.hn > 3 && (style === 'ki' ? v > 12 : style === 'super' ? this.stage >= 3 : false);
    this.wake.visible = on; if (!on) return;
    const P = this.wake.geometry.attributes.position.array, C = this.wake.geometry.attributes.color.array, H = this.hist, n = this.hn;
    const k = style === 'ki' ? Math.min(1, (v - 12) / 25) * 0.45 : Math.min(1, (v - STAGE_AT[3]) / 30 + 0.4) * 0.55;
    const w0 = style === 'ki' ? 0.3 : 0.22, s = this.side, u = this.up;
    const skip = Math.max(0, n - (style === 'super' ? 12 : 16)); // short trails: they fade fast
    const r = style === 'super' ? this.hot.r : col.r, g = style === 'super' ? this.hot.g : col.g, b = style === 'super' ? this.hot.b : col.b;
    for (let i = 0; i < N; i++) {
      const j = Math.min(skip + i, n - 1), f = (j - skip) / Math.max(1, n - 1 - skip), w = w0 * (0.15 + 0.85 * f) * (1 + 0.15 * Math.sin(this.t * 40 + i));
      const x = H[j * 4], y = H[j * 4 + 1], z = H[j * 4 + 2], br = f * f * k;
      for (let strip = 0; strip < 2; strip++) {
        const ax = strip ? u : s, o = (strip * N * 2 + i * 2) * 3;
        P[o] = x - ax.x * w; P[o + 1] = y - ax.y * w; P[o + 2] = z - ax.z * w;
        P[o + 3] = x + ax.x * w; P[o + 4] = y + ax.y * w; P[o + 5] = z + ax.z * w;
        for (let e = 0; e < 2; e++) { C[o + e * 3] = (r * 0.8 + 0.2) * br; C[o + e * 3 + 1] = (g * 0.8 + 0.2) * br; C[o + e * 3 + 2] = (b * 0.8 + 0.2) * br; }
      }
    }
    this.wake.geometry.attributes.position.needsUpdate = this.wake.geometry.attributes.color.needsUpdate = true;
  }
  // Point a shell at the flight direction from a spot ahead of the body.
  place(m, ahead, sx, sz) {
    m.position.copy(this.ctr).addScaledVector(this.dir, ahead);
    m.lookAt(this.look.copy(m.position).add(this.dir));
    m.scale.set(sx, sx, sz);
  }

  // ---------- Goku: ki ----------
  ki(dt, col, c, v, model, world) {
    const fx = this.fx, d = this.dir, k = Math.max(0, Math.min(1, (v - 14) / 30));
    // Take-off: from hovering to full speed in a blink throws a ki shockwave.
    if (v < 7) this.slowT += dt; else if (v > 16) { if (this.slowT > 0.6) this.burst(col, c); this.slowT = 0; }
    const bowOn = v > 14;
    this.bow.visible = this.bowIn.visible = bowOn;
    this.collar.visible = this.mach.visible = false;
    if (this.hud) this.hud.style.opacity = 0;
    if (!bowOn) return;
    // The bow-shock: the air in front of you shoved aside by your ki, stretched longer the faster you go.
    const pulse = 1 + 0.06 * Math.sin(this.t * 22);
    this.place(this.bow, 1.15, 1.05 * pulse + 0.35 * k, 1.0 + 1.4 * k);
    this.place(this.bowIn, 1.2, 0.8 * pulse + 0.2 * k, 0.8 + 0.8 * k);
    const mb = this.bow.material.uniforms, mi = this.bowIn.material.uniforms;
    mb.uCol.value.copy(col); mb.uOp.value = 0.35 + 0.45 * k; mb.uTime.value = this.t;
    mi.uCol.value.setRGB(1, 1, 1).lerp(col, 0.3); mi.uOp.value = 0.25 + 0.35 * k; mi.uTime.value = this.t;
    // Shock rings peel off the bow and are left behind in the air.
    this.ringT -= dt;
    if (this.ringT <= 0) {
      this.ringT = 0.22 - 0.12 * k;
      const p = this.tmp.copy(c).addScaledVector(d, 0.9), s = 1 + k;
      fx.shape(fx.ringGeo2, [col.r, col.g, col.b], p, { look: this.tmp2.copy(p).add(d), s0: [0.8 * s, 0.8 * s, 0.8 * s], s1: [2.6 * s, 2.6 * s, 2.6 * s], dur: 0.35, op: 0.55, ease: 2 });
    }
    // Ki streaming off you and the bow.
    for (let i = 0; i < 3 + k * 4; i++) {
      const a = Math.random() * Math.PI * 2, r = 0.5 + Math.random() * (0.6 + k * 0.6), sv = this.side, uv = this.up, ahead = 1.1 - Math.random() * 1.8;
      const x = c.x + d.x * ahead + (sv.x * Math.cos(a) + uv.x * Math.sin(a)) * r, y = c.y + d.y * ahead + (sv.y * Math.cos(a) + uv.y * Math.sin(a)) * r, z = c.z + d.z * ahead + (sv.z * Math.cos(a) + uv.z * Math.sin(a)) * r;
      fx.emit({ x, y, z, vx: -d.x * (6 + v * 0.3) + rnd(1), vy: -d.y * (6 + v * 0.3) + rnd(1), vz: -d.z * (6 + v * 0.3) + rnd(1), life: 0.25 + Math.random() * 0.2, color: Math.random() < 0.35 ? [1, 1, 1] : [col.r, col.g, col.b], grav: 0, drag: 1, glow: true });
    }
    // Light streaks whipping past.
    this.streakT -= dt;
    if (this.streakT <= 0) { this.streakT = 0.05; this.streak(c, [col.r, col.g, col.b], 1.2 + k, 3 + v * 0.12); }
    this.ground(dt, c, v, world, [col.r, col.g, col.b]);
    if (this.o.local) { this.humT -= dt; if (this.humT <= 0) { this.humT = 0.32; playTone(70 + k * 30, 0.45, 'sawtooth', 0.02 + 0.02 * k); } }
  }
  burst(col, c0) {
    const fx = this.fx, d = this.dir.clone(), c = c0.clone(), cc = [col.r, col.g, col.b];
    fx.shell(c.x, c.y, c.z, cc, 3.2, 0.35, 0.5);
    fx.shell(c.x, c.y, c.z, [1, 1, 1], 1.6, 0.18, 0.7);
    for (let i = 0; i < 3; i++) fx.after(i * 0.05, () => fx.shape(fx.ringGeo2, i ? cc : [1, 1, 1], c.clone().addScaledVector(d, -i * 0.8), { look: c.clone().add(d).addScaledVector(d, -i * 0.8), s0: [1, 1, 1], s1: [5 + i * 2, 5 + i * 2, 5 + i * 2], dur: 0.45, op: 0.6, ease: 3 }));
    fx.burst(c.x, c.y, c.z, [cc, [1, 1, 1]], 40, 9, { grav: 0, life: 0.5 });
    this.tone(160, 0.35, 'sawtooth', 0.1); this.tone(520, 0.15, 'square', 0.05); this.tone(45, 0.7, 'sine', 0.12);
    if (this.o.local) { this.o.shake && this.o.shake(0.35); this.o.fovKick && this.o.fovKick(10); }
  }

  // ---------- Superman: the sound barrier, stage by stage ----------
  superman(dt, col, c, v, model, world) {
    const fx = this.fx, d = this.dir;
    // Stage with a little hysteresis so it doesn't flicker at a threshold.
    let st = this.stage;
    while (st < 3 && v > STAGE_AT[st + 1]) st++;
    while (st > 0 && v < STAGE_AT[st] - 8) st--;
    if (st > this.stage) for (let s = this.stage + 1; s <= st; s++) this.boom(s, c);
    this.stage = st;
    // Transonic: the vapour collar condenses around you just below Mach 1, then snaps away at the boom.
    const tr = Math.max(0, 1 - Math.abs(v - 34) / 9) * (st === 0 ? 1 : 0.35);
    this.collar.visible = tr > 0.02;
    if (this.collar.visible) {
      this.place(this.collar, 1.0, 1.25 + 0.15 * Math.sin(this.t * 30), 2.4);
      const u = this.collar.material.uniforms; u.uCol.value.setRGB(0.96, 0.98, 1); u.uOp.value = 0.5 * tr; u.uTime.value = this.t;
    }
    // Mach 2 and up: the shock cone. Its half-angle is the real Mach angle, asin(1 / M): it narrows as you speed up.
    const M = machOf(v);
    this.mach.visible = st >= 2;
    if (this.mach.visible) {
      const L = 4.5, r = L * Math.tan(Math.asin(Math.min(0.99, 1 / Math.max(1.01, M))));
      this.place(this.mach, 1.0, r, L);
      const u = this.mach.material.uniforms; u.uCol.value.setRGB(0.85, 0.92, 1).lerp(this.hot, st >= 3 ? 0.8 : 0); u.uOp.value = st >= 3 ? 0.55 : 0.3; u.uTime.value = this.t;
    }
    // Hypersonic: the air ahead is crushed into glowing plasma.
    const hyper = st >= 3, hk = hyper ? Math.min(1, (v - STAGE_AT[3]) / 25 + 0.4) : 0;
    this.bow.visible = this.bowIn.visible = hyper;
    if (hyper) {
      const fl = 1 + 0.08 * Math.sin(this.t * 37) + 0.05 * Math.random();
      this.place(this.bow, 1.1, 0.95 * fl, 1.6 + hk);
      this.place(this.bowIn, 1.15, 0.65 * fl, 1.0 + hk * 0.6);
      const ub = this.bow.material.uniforms, ui = this.bowIn.material.uniforms;
      ub.uCol.value.copy(this.hot); ub.uOp.value = 0.5 + 0.4 * hk; ub.uTime.value = this.t;
      ui.uCol.value.setRGB(1, 0.9, 0.7); ui.uOp.value = 0.45 + 0.3 * hk; ui.uTime.value = this.t;
      for (let i = 0; i < 4; i++) fx.emit({ x: c.x + d.x * 1.3 + rnd(0.5), y: c.y + d.y * 1.3 + rnd(0.5), z: c.z + d.z * 1.3 + rnd(0.5), vx: -d.x * 30 + rnd(3), vy: -d.y * 30 + rnd(3), vz: -d.z * 30 + rnd(3), life: 0.2 + Math.random() * 0.15, color: Math.random() < 0.5 ? [1, 0.75, 0.35] : [1, 0.95, 0.85], grav: 0, drag: 0.5, glow: true });
    }
    // Vapour contrails off the shoulders once you're through the barrier; wind streaks rushing past.
    if (st >= 1) {
      for (const sgn of [-1, 1]) fx.emit({ x: c.x + this.side.x * sgn * 0.45 + this.up.x * 0.3 - d.x * 1.2, y: c.y + this.side.y * sgn * 0.45 + this.up.y * 0.3 - d.y * 1.2, z: c.z + this.side.z * sgn * 0.45 + this.up.z * 0.3 - d.z * 1.2, vx: -d.x * 3, vy: -d.y * 3, vz: -d.z * 3, life: 0.5 + st * 0.15, color: [0.55, 0.6, 0.66], grav: 0, drag: 2, glow: true });
      this.streakT -= dt;
      if (this.streakT <= 0) { this.streakT = 0.09 / st; this.streak(c, [0.9, 0.95, 1], 1.4 + st * 0.4, 4 + v * 0.1); }
    }
    this.ground(dt, c, v, world, null);
    if (this.o.local) {
      if (st >= 1) { this.humT -= dt; if (this.humT <= 0) { this.humT = 0.3; playTone(30 + st * 8, 0.5, 'sawtooth', 0.025 * st); } }
      if (hyper && this.o.shake) this.o.shake(0.05 * hk);
      if (this.hud) { this.hud.style.opacity = M > 0.6 ? 1 : 0; const t = `MACH ${M.toFixed(1)}${hyper ? ' · HYPERSONIC' : ''}`; if (this.hud.textContent !== t) this.hud.textContent = t; this.hud.classList.toggle('hot', hyper); }
    }
  }
  // Each barrier is louder and bigger than the last.
  boom(s, c0) {
    const fx = this.fx, d = this.dir.clone(), c = c0.clone();
    fx.sonicBoom(c, d, s >= 3 ? [1, 0.6, 0.3] : [1, 1, 1]);
    if (s >= 2) fx.after(0.09, () => fx.sonicBoom(c.clone().addScaledVector(d, -3), d, s >= 3 ? [1, 0.5, 0.2] : [0.85, 0.92, 1]));
    if (s >= 3) {
      fx.shell(c.x, c.y, c.z, [1, 0.6, 0.25], 9, 0.5, 0.35); fx.shell(c.x, c.y, c.z, [1, 0.95, 0.8], 4, 0.2, 0.7);
      fx.flash = Math.max(fx.flash, 0.7);
    }
    // The crack, the double thump, the rumble: deeper each stage.
    this.tone(2400 - s * 300, 0.05, 'square', 0.08); this.tone(900, 0.06, 'sawtooth', 0.08);
    fx.after(0.03, () => { this.tone(70 - s * 8, 0.4 + s * 0.1, 'sawtooth', 0.15 + s * 0.04); this.tone(120, 0.15, 'square', 0.08); });
    fx.after(0.15, () => { this.tone(50 - s * 6, 0.9 + s * 0.3, 'sawtooth', 0.14 + s * 0.03); this.tone(28, 1.3 + s * 0.3, 'sine', 0.14); });
    if (this.o.local) { this.o.shake && this.o.shake(0.4 + s * 0.25); this.o.fovKick && this.o.fovKick(10 + s * 5); }
  }

  // ---------- everyone else ----------
  air(dt, col, c, v, world) {
    this.bow.visible = this.bowIn.visible = this.mach.visible = false;
    const tr = Math.max(0, 1 - Math.abs(v - 32) / 8);
    this.collar.visible = tr > 0.02;
    if (this.collar.visible) { this.place(this.collar, 1.0, 1.2, 2.2); const u = this.collar.material.uniforms; u.uCol.value.setRGB(0.96, 0.98, 1); u.uOp.value = 0.4 * tr; u.uTime.value = this.t; }
    if (this.hud) this.hud.style.opacity = 0;
    this.ground(dt, c, v, world, null);
  }

  // Thin light lines rushing back past the flier.
  streak(c, col, r, len) {
    const a = Math.random() * Math.PI * 2, rr = r * (0.7 + Math.random() * 0.6), d = this.dir, s = this.side, u = this.up;
    const p0 = this.tmp.set(c.x + (s.x * Math.cos(a) + u.x * Math.sin(a)) * rr + d.x * 1.5, c.y + (s.y * Math.cos(a) + u.y * Math.sin(a)) * rr + d.y * 1.5, c.z + (s.z * Math.cos(a) + u.z * Math.sin(a)) * rr + d.z * 1.5);
    const p1 = this.tmp2.copy(p0).addScaledVector(d, -len);
    this.fx.beam(p0, p1, col, 0.015 + Math.random() * 0.02, 0.12, false);
  }
  // Flying low tears up what's under you: a V of dust and debris off the ground, a rooster tail off water.
  ground(dt, c, v, world, kiCol) {
    if (!world || v < 18) return;
    this.sprayT -= dt; if (this.sprayT > 0) return; this.sprayT = 0.035;
    const x = Math.floor(c.x), z = Math.floor(c.z);
    let gy = -1, id = 0;
    for (let k = 0; k < 9; k++) { const y = Math.floor(c.y) - k; id = world.getBlock(x, y, z); if (id) { gy = y; break; } }
    if (gy < 0) return;
    const h = c.y - (gy + 1), k = Math.max(0, 1 - h / 8) * Math.min(1, (v - 18) / 30), fx = this.fx, d = this.dir, s = this.side;
    if (k <= 0.05) return;
    const water = id === B.WATER, bc = water ? [0.85, 0.92, 1] : blockColor(id);
    for (let i = 0; i < 2 + k * 6; i++) {
      const sg = Math.random() < 0.5 ? -1 : 1, out = 4 + Math.random() * 6 * k;
      fx.emit({ x: c.x + rnd(0.6), y: gy + 1.05, z: c.z + rnd(0.6), vx: s.x * sg * out - d.x * v * 0.15, vy: (water ? 5 + Math.random() * 6 : 1.5 + Math.random() * 3) * k, vz: s.z * sg * out - d.z * v * 0.15, life: 0.6 + Math.random() * 0.6, color: Math.random() < 0.3 ? [1, 1, 1] : bc, grav: water ? 9 : 4, drag: 1.5, glow: false });
    }
    if (kiCol && Math.random() < 0.3) fx.ring(c.x, gy + 1.05, c.z, kiCol, 2 + k * 2, 0.35);
  }
}
