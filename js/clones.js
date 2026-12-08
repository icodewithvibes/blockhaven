// Real copies of your hero: Naruto's Shadow Clones, Loki's illusions, Reverse-Flash's time remnants.
// Each is a full player model wearing your skin that pops out of smoke, runs at a foe, fights it with its own
// moves and vanishes in a puff when its time is up (or one hit takes it out, like a real shadow clone).
import * as THREE from '../vendor/three.module.min.js';
import { PlayerModel } from './skin.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const MAX = 10;

export class Clones {
  constructor() { this.list = []; }
  get count() { return this.list.length; }
  // o: { pos, yaw, target, life, speed, poses: ['jab','hook'], every, hit(mob, clone), decoy, idle, poof: [cols], onEnd }
  spawn(c, o) {
    const src = c.model; if (!src || !src.tex || !c.scene) return null;
    while (this.list.length >= MAX) this.kill(c, this.list[0]);
    const m = new PlayerModel(src.tex.image, src.slim);
    const pos = o.pos.clone();
    m.root.position.copy(pos); m.root.scale.copy(src.root.scale);
    c.scene.add(m.root);
    const k = { m, pos, yaw: o.yaw ?? 0, target: o.target || null, life: o.life || 4, age: 0, hitT: 0.15, n: 0, o, vel: V3(0, 0, 0) };
    this.list.push(k);
    this.poof(c, pos, o.poof);
    return k;
  }
  poof(c, P, cols) {
    c.fx.puffs(P.x, P.y + 1, P.z, cols || [[0.92, 0.92, 0.95], [0.75, 0.75, 0.8]], 10, 1.4, { size: 1, life: 0.9 });
    c.fx.burst(P.x, P.y + 1, P.z, [[1, 1, 1]], 8, 2, { grav: 0, drag: 3, life: 0.3, glow: false });
  }
  kill(c, k) {
    const i = this.list.indexOf(k); if (i < 0) return;
    this.list.splice(i, 1);
    this.poof(c, k.pos, k.o.poof);
    c.scene.remove(k.m.root); k.m.dispose();
    if (k.o.onEnd) k.o.onEnd(k);
  }
  clear(c) { for (const k of [...this.list]) this.kill(c, k); }
  // A clone soaks up one blow aimed near it, like a shadow clone (and Loki's illusions).
  absorb(c, x, y, z) {
    for (const k of this.list) if (k.pos.distanceTo(V3(x, y, z)) < 1.6) { this.kill(c, k); return true; }
    return false;
  }
  update(dt, c) {
    for (const k of [...this.list]) {
      k.age += dt;
      const o = k.o, alive = m => m && !(m.deadT >= 0) && !m.dead;
      if (k.age >= k.life) { this.kill(c, k); continue; }
      if (!o.decoy && !alive(k.target)) { // find the next foe, or stand ready
        const near = c.mobsNear(k.pos.x, k.pos.y + 1, k.pos.z, 16).filter(m => alive(m) && !(m.info && m.info.npc) && !m.tame);
        k.target = near.sort((a, b) => a.pos.distanceTo(k.pos) - b.pos.distanceTo(k.pos))[0] || null;
      }
      let pose = o.idle || null, speed = 0;
      const t = k.target;
      if (t && !o.decoy) {
        const to = V3(t.pos.x - k.pos.x, 0, t.pos.z - k.pos.z), L = to.length(), reach = (t.w || 1) / 2 + 1.1;
        k.yaw = Math.atan2(-to.x, -to.z);
        if (L > reach) {
          const sp = Math.min(o.speed || 9, (L - reach) / dt);
          k.pos.addScaledVector(to.normalize(), sp * dt); speed = sp;
          k.pos.y += (t.pos.y - k.pos.y) * Math.min(1, dt * 6);
          pose = (o.speed || 9) > 16 ? 'rush' : 'run';
        } else {
          k.hitT -= dt;
          const P = o.poses || ['jab', 'hook'];
          pose = P[k.n % P.length];
          if (k.hitT <= 0) { k.hitT = o.every || 0.35; k.n++; if (o.hit) o.hit(t, k); }
        }
      }
      k.m.root.position.copy(k.pos);
      k.m.animate(dt, { yaw: k.yaw, pitch: 0, speed, moveYaw: k.yaw, sneak: false, swinging: false, pose });
    }
  }
}
