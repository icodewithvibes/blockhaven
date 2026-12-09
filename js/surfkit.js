// The Silver Surfer, done like the comics:
// - SurfStreak: the long white-silver line his board leaves hanging in the sky, glinting like polished metal as
//   it fades.
// - Power Cosmic: a silver lance that pierces everything in line and arcs on to the foes around them.
// - Board Strike: on the board, a ram that leaves a cutting wake and ends in a sonic boom. On foot, he hurls
//   the board like a boomerang and it comes back to him.
// - Cosmic Storm: he rises, the sky answers, and everything it strikes is turned to silver, then shatters.
import * as THREE from '../vendor/three.module.min.js';
import { playTone } from './audio.js';
import { makeBoard } from './surfer.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
const SILVER = [0.85, 0.93, 1], WHITE = [1, 1, 1];

// ---------- The board's streak ----------
// Two crossed strips (so it reads from any angle), each with a white-hot core and soft silver edges. Points are
// dropped every few tenths of a block and live for a couple of seconds; a glint runs down the line.
const N = 160, LIFE = 2.2, STEP = 0.3;
export class SurfStreak {
  constructor(scene) {
    this.scene = scene; this.pts = []; this.t = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6 * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 6 * 4), 4));
    const idx = [];
    for (let i = 0; i < N - 1; i++) for (let s = 0; s < 2; s++) for (let j = 0; j < 2; j++) {
      const a = i * 6 + s * 3 + j, b = a + 6; idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.visible = false;
    scene.add(this.mesh);
  }
  // pos: the rider's feet. on: riding the board. speed: blocks per second.
  update(dt, pos, on, speed) {
    this.t += dt;
    const P = this.pts;
    for (const p of P) p.age += dt;
    while (P.length && P[0].age > LIFE) P.shift();
    if (on && speed > 4) {
      const last = P[P.length - 1];
      const x = pos.x, y = pos.y + 0.08, z = pos.z;
      const gap = last ? Math.hypot(x - last.x, y - last.y, z - last.z) : 99;
      if (!last || last.cut || gap > STEP) {
        // A big jump (teleport, a new world) starts a fresh line instead of drawing one across the sky.
        if (last && gap > 40) last.cut = true;
        P.push({ x, y, z, age: 0, w: Math.min(1, 0.45 + speed / 80), start: !last || last.cut });
        if (P.length > N) P.shift();
      }
    } else if (P.length) P[P.length - 1].cut = true;
    this.mesh.visible = P.length > 1;
    if (!this.mesh.visible) return;
    const pa = this.mesh.geometry.attributes.position.array, ca = this.mesh.geometry.attributes.color.array;
    const n = P.length;
    for (let i = 0; i < N; i++) {
      const k = Math.min(i, n - 1), p = P[k], q = P[Math.min(n - 1, k + 1)], o = P[Math.max(0, k - 1)];
      let dx = q.x - o.x, dy = q.y - o.y, dz = q.z - o.z; const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
      // Two sides perpendicular to the line: one level with the ground, one standing up.
      let hx = -dz, hz = dx; const hl = Math.hypot(hx, hz); if (hl < 1e-3) { hx = 1; hz = 0; } else { hx /= hl; hz /= hl; }
      let ux = dy * hz, uy = dz * hx - dx * hz, uz = -dy * hx; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
      const life = 1 - p.age / LIFE, head = Math.min(1, (n - 1 - k) / 6);
      // Thin at the board, swelling a little, then thinning away as it fades.
      const w = (0.08 + 0.3 * p.w * Math.pow(life, 0.7)) * (0.35 + 0.65 * head) * (k >= n - 1 || p.cut || p.start ? 0 : 1);
      const a = Math.pow(Math.max(0, life), 1.4) * (i < n ? 1 : 0) * (p.cut || p.start ? 0 : 1);
      // The glint: a band of extra-bright light sliding back along the streak.
      const gl = Math.max(0, Math.sin(k * 0.35 - this.t * 9)) ** 8;
      const sides = [[hx, 0, hz], [ux, uy, uz]];
      for (let s = 0; s < 2; s++) {
        const [sx, sy, sz] = sides[s], b = (i * 6 + s * 3);
        const set = (j, m, cr, cg, cb, al) => {
          pa[(b + j) * 3] = p.x + sx * w * m; pa[(b + j) * 3 + 1] = p.y + sy * w * m; pa[(b + j) * 3 + 2] = p.z + sz * w * m;
          ca[(b + j) * 4] = cr; ca[(b + j) * 4 + 1] = cg; ca[(b + j) * 4 + 2] = cb; ca[(b + j) * 4 + 3] = al;
        };
        set(0, -1, 0.72, 0.82, 0.95, a * 0.25);
        set(1, 0, 0.93 + 0.07 * gl, 0.96 + 0.04 * gl, 1, Math.min(1, a * (0.85 + gl * 0.6)));
        set(2, 1, 0.72, 0.82, 0.95, a * 0.25);
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.color.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

// ---------- The thrown board ----------
// Out along d for `range` blocks, spinning flat, then home. follow() gives where home is now (the thrower), so it
// curves back to you even if you've moved; other players see it come back to where it was thrown from.
// onPos(pos, phase) is called every frame (the thrower uses it to hit things).
export function flyBoard(fx, scene, o, d, range, dur, follow, onPos) {
  const g = makeBoard(); g.scale.setScalar(1.15); scene.add(g);
  const start = o.clone(), dir = d.clone().normalize(), out = start.clone().addScaledVector(dir, range);
  const yaw = Math.atan2(dir.x, dir.z);
  let t = 0, lastSpark = 0;
  const cur = new THREE.Vector3();
  fx.anim(dt => {
    t += dt; const k = Math.min(1, t / dur);
    const home = follow ? follow() : start;
    if (k < 0.5) { const e = 1 - Math.pow(1 - k * 2, 2); cur.lerpVectors(start, out, e); }
    else { const e = Math.pow((k - 0.5) * 2, 2); cur.lerpVectors(out, home, e); }
    // A slight sideways arc, like a thrown disc.
    const side = Math.sin(k * Math.PI) * range * 0.12;
    cur.x += Math.cos(yaw) * side; cur.z -= Math.sin(yaw) * side;
    g.position.copy(cur);
    g.rotation.set(0.25 * Math.sin(t * 3), t * 22, 0);
    if (t - lastSpark > 0.016) {
      lastSpark = t;
      for (let i = 0; i < 3; i++) fx.emit({ x: cur.x + rnd(0.5), y: cur.y + rnd(0.15), z: cur.z + rnd(0.5), vx: rnd(0.5), vy: rnd(0.5), vz: rnd(0.5), life: 0.45, color: i ? SILVER : WHITE, grav: 0, drag: 2, glow: true });
    }
    if (onPos) onPos(cur, k);
    if (k >= 1) {
      scene.remove(g); fx.ring(cur.x, cur.y, cur.z, WHITE, 1.4, 0.25);
      playTone(1600, 0.12, 'sine', 0.05); playTone(800, 0.2, 'sine', 0.04);
      return false;
    }
  });
}

// ---------- The abilities ----------
export function installSurfer(proto, { breakSphere, SOFT }) {
  const plants = id => SOFT(id);

  // A silver lance that runs through everything in its line, then leaps from the first foe it hit to the ones
  // near it. On the board he throws it with both hands.
  proto.cosmicBlast = function () {
    const c = this.ctx, p = c.player(), a = this.aim(130), o = c.eye(), riding = this.isOn('surfBoard') && p.flying;
    const end = a.hit ? a.point : o.clone().addScaledVector(c.dir(), a.dist);
    const hands = riding ? [c.handPos(), c.handPos().addScaledVector(V3(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), 0.7)] : [c.handPos()];
    for (const h of hands) {
      this.vis('beam', [h.x, h.y, h.z, end.x, end.y, end.z, WHITE, 0.07, 0.14]);
      this.vis('beam', [h.x, h.y, h.z, end.x, end.y, end.z, SILVER, 0.18, 0.2]);
      this.vis('ring', [h.x, h.y, h.z, WHITE, 0.8, 0.16]);
    }
    // Everyone along the line takes it.
    const d = end.clone().sub(o), L = d.length(); d.normalize();
    const hit = new Set();
    for (let s = 1; s < L; s += 1.2) {
      const q = o.clone().addScaledVector(d, s);
      for (const m of c.mobsNear(q.x, q.y - 0.8, q.z, 1.6)) if (!hit.has(m) && !(m.info && m.info.npc)) { hit.add(m); c.hitMob(m, riding ? 17 : 14, 11, [o.x, o.y, o.z]); }
    }
    // The Power Cosmic wound round the lance: two counter-turning spirals of light streaming out along it.
    { const h0 = hands[0], D = end.clone().sub(h0), LL = D.length(), dn = D.clone().normalize(), u = Math.abs(dn.y) > 0.9 ? V3(1, 0, 0) : V3(0, 1, 0);
      const e1 = u.clone().cross(dn).normalize(), e2 = dn.clone().cross(e1);
      for (let s = 0.5; s < Math.min(LL, 60); s += 0.45) for (let w = 0; w < 2; w++) {
        const an = s * 1.6 + w * Math.PI, rr = 0.28 + 0.1 * Math.sin(s * 0.7), q = h0.clone().addScaledVector(dn, s).addScaledVector(e1, Math.cos(an) * rr).addScaledVector(e2, Math.sin(an) * rr);
        c.fx.emit({ x: q.x, y: q.y, z: q.z, vx: dn.x * 6 + e1.x * Math.cos(an) * 1.5, vy: dn.y * 6 + Math.sin(an) * 1.5, vz: dn.z * 6 + e1.z * Math.cos(an) * 1.5, life: 0.22 + Math.random() * 0.18, color: w ? WHITE : SILVER, grav: 0, drag: 2, glow: true });
      }
      for (const h of hands) for (let i = 0; i < 10; i++) c.fx.emit({ x: h.x, y: h.y, z: h.z, vx: rnd(4), vy: rnd(4), vz: rnd(4), life: 0.2, color: WHITE, grav: 0, drag: 5, glow: true }); }
    this.vis('burst', [end.x, end.y, end.z, [WHITE, SILVER], 18, 4, { grav: 0, drag: 2, life: 0.4 }]);
    if (a.hit) breakSphere(c, end.x, end.y, end.z, 0.9, plants);
    // The arc: from the first foe hit to up to three more close by.
    const first = [...hit][0];
    if (first) {
      let from = first; const chained = new Set(hit);
      for (let n = 0; n < 5; n++) {
        const near = c.mobsNear(from.pos.x, from.pos.y + 1, from.pos.z, 9).filter(m => !chained.has(m) && !(m.info && m.info.npc) && m.deadT < 0);
        if (!near.length) break;
        const m = near[0], A = V3(from.pos.x, from.pos.y + (from.h || 1.6) * 0.6, from.pos.z), Bp = V3(m.pos.x, m.pos.y + (m.h || 1.6) * 0.6, m.pos.z);
        chained.add(m);
        c.fx.after(0.06 * (n + 1), () => {
          this.vis('bolt', [A.x, A.y, A.z, Bp.x, Bp.y, Bp.z, WHITE, 0.25, 0.5, 1, 0.06]);
          if (m.deadT < 0) { c.hitMob(m, 9, 6, [A.x, A.y, A.z]); c.statusMob(m, 'stun', 0.6); }
          this.vis('burst', [Bp.x, Bp.y, Bp.z, [WHITE, SILVER], 12, 3, { grav: 0, life: 0.3 }]);
          playTone(2200 - n * 250, 0.07, 'sine', 0.04);
        });
        from = m;
      }
    }
    playTone(1900, 0.09, 'sine', 0.05); playTone(950, 0.16, 'triangle', 0.04); playTone(3800, 0.05, 'sine', 0.02);
    c.shake(0.08); this.castT = 0.3;
  };

  // On the board: the ram. On foot: throw the board.
  proto.boardRam = function () {
    const c = this.ctx, p = c.player();
    if (this.isOn('surfBoard') && p.flying) return this.surfRam();
    const o = c.handPos(), d = c.dir(), hit = new Set(), back = new Set();
    let br = 0;
    const onPos = (q, k) => {
      const set = k < 0.5 ? hit : back; // it can hit each foe once going out and once coming back
      for (const m of c.mobsNear(q.x, q.y - 0.5, q.z, 1.8)) if (!set.has(m) && !(m.info && m.info.npc)) {
        set.add(m); c.hitMob(m, 10, 12, [q.x, q.y, q.z]); c.statusMob(m, 'stun', 1);
        c.fx.burst(q.x, q.y, q.z, [WHITE, SILVER], 16, 4, { grav: 0, life: 0.35 }); playTone(1300, 0.08, 'sawtooth', 0.05); c.shake(0.15);
      }
      if ((br += 1) % 4 === 0) breakSphere(c, q.x, q.y, q.z, 1.1, plants);
    };
    flyBoard(c.fx, c.scene, o, d, 24, 1.3, () => c.handPos(), onPos);
    this.visQ.push(['sboard', o.x, o.y, o.z, d.x, d.y, d.z, 24, 1.3]);
    playTone(500, 0.5, 'sawtooth', 0.03); playTone(1500, 0.3, 'sine', 0.04);
    this.castPose = 'throw'; this.castT = 0.35;
  };

  // The ram: harder and faster, everyone in the way bounced off, a wake that keeps cutting for a moment
  // after he's gone, and a sonic boom where he stops.
  proto.surfRam = function () {
    const c = this.ctx, p = c.player(), d = c.dir();
    this.ramDir = d.clone().normalize(); this.ramT = 0.5; this.ramRing = 0; this.ramHit = new Set(); this.ramBreak = 0; this.ramPath = [];
    c.fovKick(18); c.shake(0.3); this.vis('ring', [p.pos.x, p.pos.y + 0.5, p.pos.z, SILVER, 3, 0.3]); this.vis('ring', [p.pos.x, p.pos.y + 0.5, p.pos.z, WHITE, 1.6, 0.2]);
    playTone(220, 0.45, 'sawtooth', 0.07); playTone(1320, 0.3, 'sine', 0.04);
  };
  proto.ramTick = function (dt) {
    const c = this.ctx, p = c.player(), d = this.ramDir; this.ramT -= dt;
    p.vel.copy(d).multiplyScalar(100);
    if ((this.ramRing -= dt) <= 0) { this.ramRing = 0.06; this.vis('ring', [p.pos.x - d.x, p.pos.y + 0.8 - d.y, p.pos.z - d.z, SILVER, 1.6, 0.18]); }
    if (this.ramPath) this.ramPath.push(p.pos.clone());
    for (const m of c.mobsNear(p.pos.x, p.pos.y + 0.8, p.pos.z, 2.6)) if (!this.ramHit.has(m)) {
      this.ramHit.add(m); c.hitMob(m, 20, 30, [p.pos.x - d.x, p.pos.y, p.pos.z - d.z]); c.statusMob(m, 'stun', 1.5);
      this.vis('burst', [m.pos.x, m.pos.y + 1, m.pos.z, [WHITE, SILVER], 24, 6, { grav: 0, life: 0.4 }]); c.shake(0.35);
    }
    this.ramBreak -= dt; if (this.ramBreak <= 0) { this.ramBreak = 0.07; breakSphere(c, p.pos.x + d.x * 1.5, p.pos.y + 0.8 + d.y * 1.5, p.pos.z + d.z * 1.5, 1.5, plants); }
    for (let i = 0; i < 3; i++) c.fx.emit({ x: p.pos.x + rnd(0.6), y: p.pos.y + Math.random() * 1.6, z: p.pos.z + rnd(0.6), vx: -d.x * 30, vy: -d.y * 30, vz: -d.z * 30, life: 0.25, color: SILVER, grav: 0, drag: 0, glow: true });
    if (this.ramT <= 0) {
      p.vel.multiplyScalar(0.35);
      const q = p.pos;
      this.vis('boom', [q.x, q.y + 0.8, q.z, d.x, d.y, d.z]);
      this.vis('shell', [q.x, q.y + 0.8, q.z, WHITE, 5, 0.35, 0.3]);
      this.aoe(q.x, q.y + 0.8, q.z, 6, 12, 20, 'stun', 1.2);
      c.shake(0.5); c.fovKick(10);
      // The wake: the line he cut stays sharp for a second and a half.
      const path = this.ramPath || [], cut = new Set(this.ramHit); this.ramPath = null;
      let t = 0;
      c.fx.anim(dt2 => {
        t += dt2;
        for (let i = 0; i < path.length; i += 2) {
          const w = path[i];
          if (Math.random() < 0.15) c.fx.emit({ x: w.x + rnd(0.3), y: w.y + 0.1 + rnd(0.2), z: w.z + rnd(0.3), vx: 0, vy: 0.3, vz: 0, life: 0.3, color: WHITE, grav: 0, drag: 1, glow: true });
          for (const m of c.mobsNear(w.x, w.y + 0.5, w.z, 1.5)) if (!cut.has(m) && !(m.info && m.info.npc)) { cut.add(m); c.hitMob(m, 6, 6, [w.x, w.y, w.z]); playTone(1700, 0.06, 'sine', 0.04); }
        }
        return t < 1.5;
      });
    }
  };

  // He rises with a fist raised; the Power Cosmic gathers, then lances down on every foe around him. Each one it
  // strikes is turned to living silver, frozen in place, and a moment later shatters.
  proto.cosmicStorm = function () {
    const c = this.ctx, p = c.player(), q = p.pos.clone();
    if (p.onGround || !p.flying) { p.vel.y = Math.max(p.vel.y, 9); p.onGround = false; }
    // Gathering: rings drawing in and a column of light.
    for (let i = 0; i < 4; i++) c.fx.after(i * 0.08, () => this.vis('ring', [q.x, q.y + 0.3 + i * 0.9, q.z, i % 2 ? WHITE : SILVER, 12 - i * 2.5, 0.35]));
    this.vis('shell', [q.x, q.y + 1, q.z, SILVER, 5, 0.5, 0.45]);
    this.vis('beam', [q.x, q.y + 2, q.z, q.x, q.y + 60, q.z, WHITE, 0.35, 0.7]);
    playTone(90, 1.2, 'sine', 0.12); playTone(1800, 0.6, 'sine', 0.04); playTone(2700, 0.9, 'sine', 0.02);
    const ms = c.mobsNear(q.x, q.y + 1, q.z, 32).filter(m => !(m.info && m.info.npc)).slice(0, 16);
    ms.forEach((m, i) => c.fx.after(0.45 + i * 0.08, () => {
      if (m.deadT >= 0) return;
      const t = V3(m.pos.x, m.pos.y + (m.h || 1.6) * 0.5, m.pos.z);
      this.vis('bolt', [t.x + rnd(2), t.y + 34, t.z + rnd(2), t.x, t.y, t.z, WHITE, 0.3, 0.8, 2, 0.12]);
      this.vis('beam', [t.x, t.y + 30, t.z, t.x, t.y, t.z, SILVER, 0.22, 0.35]);
      this.vis('burst', [t.x, t.y, t.z, [WHITE, SILVER], 36, 7, { grav: 0, life: 0.5 }]); this.vis('ring', [t.x, m.pos.y + 0.1, t.z, SILVER, 3, 0.35]);
      c.hitMob(m, 20, 4, [t.x, t.y + 2, t.z]);
      for (let j = 0; j < 14; j++) { const an = j / 14 * Math.PI * 2; c.fx.emit({ x: t.x, y: m.pos.y + 0.1, z: t.z, vx: Math.cos(an) * 7, vy: 0.4, vz: Math.sin(an) * 7, life: 0.4, color: j % 2 ? WHITE : SILVER, grav: 0, drag: 3, glow: true }); } c.statusMob(m, 'stun', 2.2); playTone(600 + i * 70, 0.12, 'sine', 0.05);
      // Living silver: a shimmering shell holds it still while sparks crawl over it...
      let st = 0;
      c.fx.anim(dt => {
        st += dt; if (m.deadT >= 0 && st < 1.4) st = 1.4;
        const y0 = m.pos.y, hh = m.h || 1.6;
        if (st < 1.4) {
          m.vel && m.vel.set(0, Math.min(0, m.vel.y), 0);
          for (let j = 0; j < 3; j++) c.fx.emit({ x: m.pos.x + rnd((m.w || 0.6) * 0.7), y: y0 + Math.random() * hh, z: m.pos.z + rnd((m.w || 0.6) * 0.7), vx: 0, vy: 0.2, vz: 0, life: 0.25, color: j ? SILVER : WHITE, grav: 0, drag: 2, glow: true });
          return true;
        }
        // ...then it shatters into silver shards.
        const x = m.pos.x, y = y0 + hh * 0.5, z = m.pos.z;
        this.vis('burst', [x, y, z, [WHITE, SILVER, [0.6, 0.68, 0.8]], 60, 9, { grav: 9, drag: 0.5, life: 0.9, glow: false }]);
        this.vis('ring', [x, y, z, WHITE, 3.5, 0.3]);
        if (m.deadT < 0) c.hitMob(m, 14, 14, [x, y - 1, z]);
        this.aoe(x, y, z, 3, 5, 8);
        playTone(2600, 0.1, 'square', 0.03); playTone(1300, 0.25, 'triangle', 0.05);
        return false;
      });
    }));
    if (!ms.length) for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, x = q.x + Math.cos(a) * 8, z = q.z + Math.sin(a) * 8; c.fx.after(0.45 + i * 0.06, () => this.vis('bolt', [x, q.y + 34, z, x, q.y, z, WHITE, 0.3, 0.8, 2, 0.12])); }
    c.fx.after(0.45, () => { c.fx.flash = 0.35; c.shake(0.6); c.fovKick(8); this.vis('ring', [q.x, q.y + 0.2, q.z, WHITE, 16, 0.6]); });
    this.castT = 0.9;
  };
}
