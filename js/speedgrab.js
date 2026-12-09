// Speedster grab and throw (docs/speedsters.md section 10).
//
// In Flash Time a speedster can grab a foe (use / right-click on it), carry it anywhere at full speed, running up
// into the sky on air included, and throw it (use again) along where you look. The throw is real ballistics on the
// world's clock: while time is slowed the foe barely drifts off your hand, hanging where you let go; when time
// comes back it flies at full speed along the line you threw it, tumbling limp, and whatever it hits it hits hard.
// Damage on impact grows with the speed it hits at, and it bounces off with what's left.
import * as THREE from '../vendor/three.module.min.js';
import { playTone } from './audio.js';
import { SPEEDSTERS } from './speedforce.js';

const THROW = 46;        // m/s added along your aim (plus your own velocity)
const GRAV = 22;         // m/s² on a thrown foe
const HOLD_D = 0.9;      // metres in front of your hand
const IMPACT_MIN = 9;    // m/s: slower than this a landing is just a landing
const MAX_FLIGHT = 6;    // seconds of world time before a throw is done regardless

const SF_ID = { speedster: 'flash' };
const col = o => { const S = SPEEDSTERS[SF_ID[o.hero] || o.hero]; return (S && S.bolt) || o.color || [1, 0.8, 0.2]; };
const V = () => new THREE.Vector3();

export function installSpeedGrab(proto) {
  // The use button. Returns true when it did something (so the click isn't also a block placement).
  proto.flashGrabUse = function (mob) {
    if (!this.isOn('speedForce')) return false;
    if (this.grabbed) { this.flashThrow(); return true; }
    const inFT = this.ft && !this.ft.released && this.ft.target < 1;
    if (!inFT) return false;
    const c = this.ctx, p = c.player();
    let m = mob;
    if (!m) { // a click near a foe still grabs it: the nearest one in front of you within 3.5 m
      const d = c.dir(), q = p.pos; let best = 1e9;
      for (const o of c.mobsNear(q.x, q.y + 1, q.z, 3.5)) {
        const dx = o.pos.x - q.x, dz = o.pos.z - q.z, l = Math.hypot(dx, dz) || 1;
        if ((dx * d.x + dz * d.z) / l < 0.3) continue;
        if (l < best) { best = l; m = o; }
      }
    }
    if (!m || m.isPlayer || m.isBoss || (m.info && m.info.npc) || (m.deadT !== undefined && m.deadT >= 0)) return false;
    this.thrown = (this.thrown || []).filter(t => t.m !== m);
    this.grabbed = { m, t: 0 };
    const h = c.handPos(), cc = col(this);
    c.fx.bolt(h.clone(), m.pos.clone().setY(m.pos.y + (m.h || 1.6) * 0.5), cc, 0.08, 0.15, 1);
    playTone(900, 0.08, 'triangle', 0.05); playTone(300, 0.12, 'sine', 0.05);
    c.toast('Grabbed! Carry it anywhere, then use again to throw where you look.');
    return true;
  };

  proto.flashThrow = function () {
    const c = this.ctx, p = c.player(), H = this.grabbed; this.grabbed = null;
    if (!H || !H.m) return;
    const m = H.m, d = c.dir();
    const v = V().copy(d).multiplyScalar(THROW).addScaledVector(p.vel, 0.8);
    if (v.y > -2 && d.y > -0.2) v.y += 3; // a little loft so a flat throw carries
    (this.thrown = this.thrown || []).push({ m, v, t: 0, spin: Math.random() < 0.5 ? -1 : 1 });
    m.tumbleT = Math.max(m.tumbleT || 0, 1); m.tumS = Math.random() < 0.5 ? -1 : 1; m.onGround = false;
    const q = m.pos, cc = col(this);
    c.fx.ring(q.x, q.y + (m.h || 1.6) * 0.5, q.z, cc, 1.2, 0.3);
    c.fx.burst(q.x, q.y + (m.h || 1.6) * 0.5, q.z, [cc, [1, 1, 1]], 12, 4, { grav: 0, drag: 0.5, life: 3 });
    c.shake(0.15); playTone(160, 0.25, 'sawtooth', 0.08); playTone(1200, 0.1, 'triangle', 0.04);
    if (this.castPose !== undefined) { this.castPose = 'superpunch'; this.castT = 0.35; }
  };

  // Every frame (real time). Held foes ride your hand; thrown ones fly on the world's (maybe slowed) clock.
  proto.grabTick = function (dt) {
    const c = this.ctx;
    if (this.grabbed) {
      const H = this.grabbed, m = H.m;
      if (!m || (m.deadT !== undefined && m.deadT >= 0) || !this.isOn('speedForce')) { if (m && !m.dead) this.flashThrowDrop(m); this.grabbed = null; }
      else {
        H.t += dt;
        const h = c.handPos(), d = c.dir(), hh = (m.h || 1.6) * 0.5;
        m.pos.set(h.x + d.x * HOLD_D, h.y + d.y * HOLD_D - hh, h.z + d.z * HOLD_D);
        if (m.vel) m.vel.set(0, 0, 0); m.onGround = false; m.tumbleT = Math.max(m.tumbleT || 0, 0.3);
        H.st = (H.st || 0) - dt; if (H.st <= 0) { H.st = 0.3; c.statusMob(m, 'stun', 0.6); }
      }
    }
    const T = this.thrown; if (!T || !T.length) return;
    const ws = Math.max(0.01, (c.fx && c.fx.worldScale) ?? 1), wdt = dt * ws;
    const world = c.world ? (typeof c.world === 'function' ? c.world() : c.world) : null;
    for (let i = T.length - 1; i >= 0; i--) {
      const F = T[i], m = F.m;
      if (!m || (m.deadT !== undefined && m.deadT >= 0)) { T.splice(i, 1); continue; }
      F.t += wdt;
      F.v.y -= GRAV * wdt;
      const sp = F.v.length(), steps = Math.max(1, Math.ceil(sp * wdt / 0.3));
      let hit = false;
      for (let s = 0; s < steps && !hit; s++) {
        for (const ax of ['x', 'y', 'z']) {
          const old = m.pos[ax]; m.pos[ax] += F.v[ax] * wdt / steps;
          if (world && m.collides && m.collides(world, m.pos.x, m.pos.y, m.pos.z)) { m.pos[ax] = old; hit = ax; break; }
        }
      }
      // A foe flying through other foes bowls them over.
      if (sp > IMPACT_MIN && ws > 0.5) for (const o of c.mobsNear(m.pos.x, m.pos.y + 0.8, m.pos.z, 1.3)) {
        if (o === m || o.isPlayer || F.bowled && F.bowled.has(o)) continue;
        (F.bowled = F.bowled || new Set()).add(o);
        c.hitMob(o, Math.round(sp * 0.35), Math.min(30, sp * 0.5), [m.pos.x - F.v.x, m.pos.y, m.pos.z - F.v.z]);
      }
      if (m.vel) m.vel.set(0, 0, 0); m.onGround = false;
      m.tumbleT = Math.max(m.tumbleT || 0, 0.5); // limp tumble the whole flight
      if (hit) { this.impact(F, hit, sp); T.splice(i, 1); continue; }
      if (F.t > MAX_FLIGHT) { if (m.vel) m.vel.copy(F.v); T.splice(i, 1); }
    }
  };

  proto.impact = function (F, axis, sp) {
    const c = this.ctx, m = F.m, q = m.pos, y = q.y + (m.h || 1.6) * 0.5;
    if (sp >= IMPACT_MIN) {
      const dmg = Math.round(4 + sp * 0.55);
      // Damage straight from where it came from, so the knock pushes it back off the wall.
      c.hitMob(m, dmg, Math.min(10, sp * 0.15), [q.x + F.v.x * 0.1, q.y, q.z + F.v.z * 0.1]);
      c.fx.burst(q.x, y, q.z, [[0.75, 0.7, 0.62], [1, 1, 1], col(this)], 18 + Math.min(30, sp | 0), 6, { grav: 8, drag: 1.5, life: 0.8 });
      c.fx.ring(q.x, axis === 'y' ? q.y + 0.1 : y, q.z, [1, 1, 1], 1 + sp * 0.05, 0.35);
      c.shake(Math.min(0.5, sp * 0.008)); playTone(70, 0.4, 'sawtooth', 0.12); playTone(45, 0.5, 'sine', 0.12);
    }
    // Bounce off with what's left: the struck axis reverses at 30%, the rest keeps 45%.
    if (m.vel) { m.vel.copy(F.v).multiplyScalar(0.45); m.vel[axis] = -F.v[axis] * 0.3; if (axis === 'y' && F.v.y < 0) m.vel.y = Math.min(8, sp * 0.15); }
    m.tumbleT = Math.max(m.tumbleT || 0, 0.9); m.tumS = F.spin;
  };

  proto.flashThrowDrop = function (m) { if (m.vel) m.vel.set(0, 0, 0); m.tumbleT = 0.5; };
}
