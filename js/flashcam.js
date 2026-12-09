// Central City (flash.js): the camera director for conversations and cutscene dialogue.
// Each line gets a shot chosen for who is speaking and how they feel: an over-the-shoulder from the listener, a
// close-up, a medium, a low angle for a threat or a hero, a high angle for someone small or frightened, a two-shot
// in profile to set up a conversation, or the listener's point of view. Shots keep one side of the line between
// the two people (the 180 degree rule), glide when the move is short and cut when it's long, push in slowly while
// the line plays, sway a little like a handheld camera, and avoid walls (a blocked shot falls back to another).
import * as THREE from '../vendor/three.module.min.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smoother = t => t * t * t * (t * (t * 6 - 15) + 10);
const FALLBACK = ['close', 'medium', 'ots', 'two', 'high', 'pov'];

// p: { head: Vector3, fwd: [fx, fz] (the way the body faces), face: [fx, fz] (the way the head faces), scale }
function shot(kind, S, L, side) {
  const up = V3(0, 1, 0), h = S.head, s = S.scale || 1;
  // the way the face points: at the listener if there is one (heads turn to whoever they talk to), else the body's way
  const fw = S.face || S.fwd; // where the face actually points (the body's way plus the head's turn)
  const rot = (a, r) => { const c = Math.cos(a), n = Math.sin(a), [fx, fz] = fw; return V3((fx * c - fz * n) * r, 0, (fx * n + fz * c) * r); };
  const d = L ? V3(h.x - L.head.x, 0, h.z - L.head.z) : V3(S.fwd[0], 0, S.fwd[1]).negate(); const dist = Math.max(0.5, d.length()); d.normalize();
  const perp = V3(-d.z, 0, d.x).multiplyScalar(side);
  switch (kind) {
    case 'ots': return L ? { pos: L.head.clone().addScaledVector(d, -1.35).addScaledVector(perp, 0.62).addScaledVector(up, 0.12), look: h.clone().addScaledVector(up, -0.05), fov: 48 } : null;
    case 'close': return { pos: h.clone().add(rot(0.38 * side, 1.55 * s)).addScaledVector(up, -0.06), look: h.clone().addScaledVector(up, -0.1 * s), fov: 38 };
    case 'medium': return { pos: h.clone().add(rot(0.5 * side, 2.5 * s)).addScaledVector(up, -0.3 * s), look: h.clone().addScaledVector(up, -0.32 * s), fov: 46 };
    case 'low': return { pos: h.clone().add(rot(0.42 * side, 2.9 * s)).addScaledVector(up, -1.05 * s), look: h.clone().addScaledVector(up, -0.2 * s), fov: 50 };
    case 'high': return { pos: h.clone().add(rot(0.3 * side, 1.9 * s)).addScaledVector(up, 1.25), look: h.clone().addScaledVector(up, -0.25 * s), fov: 46 };
    case 'two': { if (!L) return null; const m = h.clone().add(L.head).multiplyScalar(0.5); return { pos: m.clone().addScaledVector(perp, dist * 0.85 + 2.2).addScaledVector(up, -0.1), look: m.addScaledVector(up, -0.15), fov: 44 }; }
    case 'pov': return L ? { pos: L.head.clone().addScaledVector(d, 0.12), look: h.clone(), fov: 60, pov: true } : null;
  }
  return null;
}
// Is the straight line from a to b free of blocks (world.isSolid) and of other people's heads and bodies (obs)?
function clear(world, a, b, obs) {
  const d = b.clone().sub(a), len = d.length(), n = Math.ceil(len / 0.25);
  if (world) for (let i = 1; i < n - 1; i++) { const p = a.clone().addScaledVector(d, i / n); if (world.isSolid(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))) return false; }
  if (obs) { d.normalize(); for (const o of obs) { const t = o.clone().sub(a).dot(d); if (t < 0.2 || t > len - 0.6) continue; if (a.clone().addScaledVector(d, t).distanceTo(o) < 0.55) return false; } }
  return true;
}

export class Director {
  constructor() { this.reset(); }
  reset() { this.kind = null; this.t = 0; this.from = null; this.out = null; this.n = 0; this.who = null; this.side = Math.random() < 0.5 ? 1 : -1; this.blend = 0.6; }
  // A new line: pick its shot. mood from flashface.moodOf; villain: the speaker is a threat.
  line(whoKey, mood, villain, small) {
    const changed = whoKey !== this.who, first = this.n === 0; this.who = whoKey; this.n++;
    let k;
    if (first) k = 'two';
    else if (villain && (mood === 'angry' || mood === 'smug' || mood === 'determined')) k = this.n % 3 ? 'low' : 'close';
    else if (mood === 'sad' || mood === 'scared' || mood === 'worried') k = small || this.n % 2 ? 'high' : 'close';
    else if (mood === 'surprised') k = 'close';
    else if (mood === 'determined') k = 'low';
    else if (!changed) k = this.kind === 'close' ? 'medium' : 'close';   // the same speaker again: change the size
    else k = ['ots', 'ots', 'medium', 'close', 'ots', 'pov'][this.n % 6];
    this.next = k; return k;
  }
  // Where the camera should be this frame. cur: { pos, look, fov } the camera now (for blends).
  // obs: other people (head and chest points) who must not block the view
  frame(dt, S, L, world, cur, obs) {
    if (this.next) { // the new line's shot: the first that isn't blocked
      const order = [this.next, ...FALLBACK.filter(k => k !== this.next)];
      let pick = null;
      for (const k of order) { const s = shot(k, S, L, this.side); if (s && clear(world, s.pos, s.look, obs)) { pick = k; break; } }
      this.next = null;
      if (!pick) pick = 'close'; // nothing is clear: still look at whoever's talking
      if (pick && pick !== this.kind) {
        const tgt = shot(pick, S, L, this.side);
        this.from = this.out ? { pos: this.out.pos.clone(), look: this.out.look.clone(), fov: this.out.fov } : cur ? { pos: cur.pos.clone(), look: cur.look.clone(), fov: cur.fov } : null;
        // a long move is a cut (as in film); a short one glides
        this.blend = this.from && this.from.pos.distanceTo(tgt.pos) > 3.2 ? 0 : this.from ? 0.65 : 0;
        this.kind = pick; this.t = 0;
      } else if (pick) this.t = Math.min(this.t, 2); // the same shot again: keep it, restart the slow push a little
    }
    if (!this.kind) return null;
    this.t += dt;
    const s = shot(this.kind, S, L, this.side) || shot('close', S, L, this.side);
    // the slow push in, and a breath of handheld sway
    const push = 1 - 0.07 * Math.min(1, this.t / 6), t = this.t;
    const pos = s.look.clone().add(s.pos.clone().sub(s.look).multiplyScalar(push));
    pos.x += Math.sin(t * 0.9) * 0.012 + Math.sin(t * 2.3) * 0.005; pos.y += Math.sin(t * 1.3) * 0.01; pos.z += Math.cos(t * 0.7) * 0.012;
    let o = { pos, look: s.look.clone(), fov: s.fov, pov: s.pov };
    if (this.from && this.blend > 0 && this.t < this.blend) {
      const f = smoother(this.t / this.blend);
      o = { pos: this.from.pos.clone().lerp(o.pos, f), look: this.from.look.clone().lerp(o.look, f), fov: this.from.fov + (o.fov - this.from.fov) * f, pov: o.pov && f > 0.5 };
    }
    this.out = o; return o;
  }
}
