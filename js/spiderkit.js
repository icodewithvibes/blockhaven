// Spider heroes, in depth: web-swinging, web-zip, perch and point-launch, wall running, vaults, dives and air tricks.
// The reasoning and every number are in docs/spiderman.md; keep the two in step.
//
// One button flow: hold Web Swing and you swing, let go at the top of the arc on your own (with a boost and a trick)
// and the next web goes out by itself while you still hold. Forward pumps, the camera steers, strafe leans the
// arc, Sneak reels in, Jump kicks off the line. Hit a wall fast and you run up it; vault anything two blocks high.
import * as THREE from '../vendor/three.module.min.js';
import { SOLID } from './blocks.js';
import { playTone } from './audio.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const G = 28; // game gravity (player.js)

export const SWING = {
  maxSpeed: 50,      // m/s, hard cap on the line and off it
  minLen: 5, maxLen: 40,
  pump: 15,          // m/s² along the arc with Forward held (scaled by depth in the arc)
  idlePump: 6,       // m/s² with nothing held, so a swing never dies
  bottomBoost: 6,    // m/s kick as you pass the bottom of the arc
  minSwing: 17,      // m/s: holding Forward on a taut line, you never drop below this (momentum assist)
  steer: 3.2,        // 1/s, how fast the arc turns toward the camera
  push: 26,          // m/s²: buildings close beside you push you back toward the middle of the street
  tuck: 30,         // m/s²: extra pull down in a tuck-dive when you're above swing range
  maxRise: 15,       // m/s: climbing faster than this on a held swing turns the extra into forward speed
  strafe: 10,        // m/s² sideways lean of the arc
  reel: 14,          // m/s reel-in with Sneak
  releaseUp: 6, releaseFwd: 0.15, // a well-timed release: +6 up, +15% along
  chainGap: 0.1,     // s between letting go at the top and the next web while the button is held
  zipSpeed: 40,
};
const TRICKS = ['flip', 'corkscrew', 'backflip', 'twist'];
const _n = V(0, 0, 0), _t = V(0, 0, 0), _d = V(0, 0, 0), _q = V(0, 0, 0);

export function installSpider(proto) {
  // Where the line leaves the hand: the raised shoulder, reaching toward the anchor (side 1 = right hand).
  proto.webHandPos = function (to, side = 1) {
    const p = this.ctx.player(), sx = Math.cos(p.yaw) * 0.32 * side, sz = -Math.sin(p.yaw) * 0.32 * side;
    const sh = V(p.pos.x + sx, p.pos.y + 1.45, p.pos.z + sz);
    return sh.addScaledVector(_d.copy(to).sub(sh).normalize(), 0.72);
  };

  // Pick a web anchor: 28 rays fanned up and ahead of where you're going (bent toward the camera), scored on how
  // good a swing each hit would give. Only real block faces count, and never the top of a floor.
  proto.findAnchor = function (maxD = 64) {
    const c = this.ctx, p = c.player(), w = c.world(), look = c.dir();
    const o = V(p.pos.x, p.pos.y + 1.4, p.pos.z);
    const lf = V(look.x, 0, look.z); if (lf.lengthSq() < 1e-4) lf.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); lf.normalize();
    const hs = Math.hypot(p.vel.x, p.vel.z);
    const fwd = hs > 5 ? V(p.vel.x / hs, 0, p.vel.z / hs).lerp(lf, 0.75) : lf.clone(); // mostly where you look: the camera is your intent
    if (fwd.lengthSq() < 1e-3) fwd.copy(lf); fwd.normalize();
    const right = V(-fwd.z, 0, fwd.x), ideal = Math.min(36, 13 + Math.max(hs, 8) * 0.5); // faster = longer, sweeping lines
    const dir = V(0, 0, 0), pt = V(0, 0, 0);
    let best = null, bs = -1e9;
    for (const el of [0.55, 0.8, 1.05, 1.3]) for (const az of [0, -0.18, 0.18, -0.45, 0.45, -0.8, 0.8]) {
      const ce = Math.cos(el);
      dir.copy(fwd).multiplyScalar(Math.cos(az) * ce).addScaledVector(right, Math.sin(az) * ce); dir.y = Math.sin(el); dir.normalize();
      const h = w.raycast(o, dir, maxD); if (!h || h.ny > 0) continue;
      pt.copy(o).addScaledVector(dir, Math.max(0, h.t - 0.02));
      const rx = pt.x - o.x, ry = pt.y - o.y, rz = pt.z - o.z; if (ry < 3) continue;
      const ahead = rx * fwd.x + rz * fwd.z, lat = rx * right.x + rz * right.z; if (ahead < -1) continue;
      const L = Math.hypot(rx, ry, rz), th = Math.atan2(Math.hypot(ahead, lat), ry); // angle off vertical
      const sc = -Math.abs(L - ideal) * 0.5 - Math.abs(th - 0.55) * 10 + Math.min(ry, 28) * 0.35 - Math.max(0, ry - 28) * 0.6 - Math.abs(lat) * 0.4 + dir.dot(look) * 5;
      if (sc > bs) { bs = sc; best = { point: pt.clone(), normal: V(h.nx, h.ny, h.nz), cell: [h.x, h.y, h.z] }; }
    }
    return best;
  };

  proto.startSwing = function () {
    const c = this.ctx, p = c.player(), w = c.world(), look = c.dir();
    const lf = V(look.x, 0, look.z); if (lf.lengthSq() < 1e-4) lf.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); lf.normalize();
    let a = this.findAnchor(); const sky = !a; this.noAnchor = false;
    if (!a) { // nothing to stick to: a web to the clouds, so swinging always works (a little cheat, like the comics)...
      // ...but only near the ground. High up with nothing above, you drop until a building comes into reach.
      if (!p.onGround && !w.raycast(V(p.pos.x, p.pos.y, p.pos.z), V(0, -1, 0), 14)) { this.chainT = 0.1; this.noAnchor = true; return; }
      const hs = Math.hypot(p.vel.x, p.vel.z), f = hs > 5 ? V(p.vel.x / hs, 0, p.vel.z / hs).lerp(lf, 0.5).normalize() : lf;
      a = { point: p.pos.clone().addScaledVector(f, 16).add(V(0, 14, 0)), normal: V(0, -1, 0), cell: null };
    }
    if (p.onGround) { p.vel.y = Math.max(p.vel.y, 9); p.onGround = false; p.pos.y += 0.05; }
    const chest = V(p.pos.x, p.pos.y + 1.3, p.pos.z);
    // Virtual pivot: the web sticks to the real wall, but the arc swings from a point pulled 70% of the way over
    // your line of travel, so a web to a building on the left doesn't drag you into it (docs/spiderman.md).
    const hv = Math.hypot(p.vel.x, p.vel.z), tf = hv > 5 ? V(p.vel.x / hv, 0, p.vel.z / hv).lerp(lf, 0.75).normalize() : lf;
    const rt = V(-tf.z, 0, tf.x), lat = (a.point.x - chest.x) * rt.x + (a.point.z - chest.z) * rt.z;
    const pivot = a.point.clone().addScaledVector(rt, -lat * 0.7);
    const dist = Math.max(3, chest.distanceTo(pivot));
    // The lowest point of the arc must clear the ground: look straight down under the pivot.
    const g = w.raycast(V(pivot.x, pivot.y - 0.6, pivot.z), V(0, -1, 0), 64), floor = g ? g.y + 1 : -1e9;
    const target = clamp(Math.min(dist, pivot.y - floor - 10), SWING.minLen, SWING.maxLen); // the arc bottoms out ~8 m up: swinging, not skimming
    // Speed into the web becomes swing speed: the part pulling away from the anchor (a fall or a dive) is turned
    // along the arc instead of being eaten by the rope.
    const n = chest.clone().sub(pivot).divideScalar(dist), v = p.vel, rad = v.dot(n);
    if (rad > 0) {
      const vt = v.clone().addScaledVector(n, -rad), fw = lf.clone().addScaledVector(n, -lf.dot(n));
      if (fw.lengthSq() > 1e-4) fw.normalize();
      const nd = vt.clone().addScaledVector(fw, rad * 0.85), mag = Math.min(SWING.maxSpeed, Math.hypot(vt.length(), rad * 0.85));
      if (nd.lengthSq() > 1e-4) v.copy(nd.normalize().multiplyScalar(mag));
    }
    const hs = Math.hypot(v.x, v.z); if (hs < 11) { v.x += lf.x * (11 - hs); v.z += lf.z * (11 - hs); } // a push to get the first arc going
    this.webHand = Math.abs(lat) > 2 ? Math.sign(lat) : -(this.webHand || 1); // the hand on the anchor's side; alternate when it's dead ahead
    const h = this.webHandPos(a.point, this.webHand);
    this.rope = { anchor: a.point, pivot, cell: a.cell, len: dist, target, t: 0, chk: 0, sky, hand: this.webHand, vyPrev: v.y, taut: false, visT: 0, web: c.fx.web(h, a.point, { shoot: 0.08 }) };
    if (!sky) { c.fx.webSplat(a.point, a.normal, 6, 0.5); this.visQ.push(['splat', a.point.x, a.point.y, a.point.z, a.normal.x, a.normal.y, a.normal.z]); }
    this.visQ.push(['web', h.x, h.y, h.z, a.point.x, a.point.y, a.point.z, 0.25, 0.08]);
    p.ballistic = true; p.keepBallistic = true; p.flying = false;
    this.wallRun = null; this.perch = null; this.diving = false; this.chainT = 0; this.swungAir = true;
    playTone(1500 + Math.random() * 300, 0.05, 'triangle', 0.05); playTone(2300, 0.04, 'sine', 0.03);
  };

  proto.ropeTick = function (dt, input = {}, jumpEdge = false) {
    const r = this.rope; if (!r) return;
    const c = this.ctx, p = c.player(), w = c.world();
    r.t += dt;
    // The web is stuck to a real block: break the block and the line snaps.
    if (r.cell && (r.chk -= dt) <= 0) { r.chk = 0.15; if (!SOLID[w.getBlock(r.cell[0], r.cell[1], r.cell[2])]) { this.releaseSwing('snap'); return; } }
    if ((p.onGround && r.t > 0.3) || p.inWater) { this.releaseSwing('ground'); return; }
    if (jumpEdge && r.t > 0.12) { this.releaseSwing('jump'); return; }
    const chest = _q.set(p.pos.x, p.pos.y + 1.3, p.pos.z);
    const n = _n.copy(chest).sub(r.pivot), dist = n.length() || 1; n.divideScalar(dist);
    // Reel: Sneak climbs the line; otherwise the line eases to its working length.
    if (input.sneak) r.len = Math.max(3, r.len - SWING.reel * dt);
    else if (r.len > r.target) r.len = Math.max(r.target, r.len - 10 * dt);
    // Ground coming up under the arc: shorten so you skim over it instead of scraping.
    if (p.vel.y < 0 && w.raycast(V(p.pos.x, p.pos.y + 0.2, p.pos.z), V(0, -1, 0), 3.5)) r.len = Math.max(3, r.len - 18 * dt);
    const v = p.vel;
    r.taut = dist >= r.len - 0.05;
    if (r.taut) {
      // Rigid line: pull back onto the circle (with collisions), then remove any velocity that would stretch it,
      // counting the gravity the player step is about to add, so the arc stays clean frame to frame.
      if (dist > r.len) { const k = dist - r.len; p.moveAxis(w, 'x', -n.x * k); p.moveAxis(w, 'y', -n.y * k); p.moveAxis(w, 'z', -n.z * k); }
      const out = v.dot(n) - G * dt * n.y; if (out > 0) v.addScaledVector(n, -out);
      const vt = _t.copy(v).addScaledVector(n, -v.dot(n)), ts = vt.length(), bottom = Math.max(0, -n.y), fwdIn = Math.max(0, input.fwd || 0);
      if (ts > 0.5) {
        vt.divideScalar(ts);
        // Pump along the arc, strongest through the bottom; nothing held still keeps a swing alive.
        v.addScaledVector(vt, (SWING.idlePump + SWING.pump * fwdIn) * (0.3 + 0.7 * bottom) * dt);
        // Steer: the arc turns toward where you look, speed kept.
        const look = c.dir(), des = _d.copy(look).addScaledVector(n, -look.dot(n));
        if (fwdIn > 0.1 && des.lengthSq() > 1e-3) {
          des.normalize(); const cur = v.dot(vt), k = Math.min(1, SWING.steer * dt);
          v.addScaledVector(vt, -cur).addScaledVector(vt.lerp(des, k).normalize(), cur);
        }
        // Strafe leans the arc sideways.
        if (input.strafe) { const side = _d.copy(n).cross(vt).normalize(); v.addScaledVector(side, -input.strafe * SWING.strafe * dt); }
        // Momentum assist: with Forward held the swing never bogs down below minSwing.
        if (fwdIn > 0.1 && r.t > 0.2 && ts < SWING.minSwing) v.addScaledVector(vt, Math.min(SWING.minSwing - ts, 25 * dt));
        // Through the bottom of the arc: a kick of speed and a rush of wind.
        if (r.vyPrev < 0 && v.y >= 0 && bottom > 0.55 && ts > 9) {
          v.addScaledVector(vt, SWING.bottomBoost * (0.5 + 0.5 * fwdIn)); c.fovKick(5);
          playTone(160, 0.3, 'sine', 0.04); playTone(240, 0.2, 'triangle', 0.02);
        }
      }
    }
    // Forward, not up: rising faster than maxRise, the extra goes into forward speed (keeps a fast run at street height).
    // (On the line that's done by letting go: the off-line assist in swingAssist turns the extra climb forward.)
    if (v.y > SWING.maxRise && r.t > 0.3 && r.taut) { r.vyPrev = v.y; this.releaseSwing('top'); return; }
    if (r.taut && r.vyPrev < 0 && v.y >= 0 && r.bottomT === undefined) r.bottomT = r.t; // passed the bottom of this arc
    r.vyPrev = v.y;
    const sp = v.length(); if (sp > SWING.maxSpeed) v.multiplyScalar(SWING.maxSpeed / sp);
    // Holding on: let go by yourself at the top of the forward arc (past the anchor, still rising, high or slowing).
    const ahead = (chest.x - r.pivot.x) * v.x + (chest.z - r.pivot.z) * v.z > 0, ang = Math.acos(clamp(-n.y, -1, 1));
    if (r.t > 0.35 && r.taut && v.y > 0 && (ahead && (ang > 0.95 || v.y < 3) || chest.y > r.pivot.y - 5 || (r.bottomT !== undefined && r.t - r.bottomT > 0.55))) { this.releaseSwing('top'); return; } // the top of the arc, level with the anchor, or one arc done
    if (r.t > 5) { this.releaseSwing('top'); return; }
    // Camera: wider with speed, rolling a little with the line's lean.
    c.fovKick(clamp((sp - 10) * 0.55, 0, 22));
    const cr = Math.cos(p.yaw), sr = -Math.sin(p.yaw); this.camRollT = clamp((n.x * cr + n.z * sr) * 0.12, -0.1, 0.1);
    p.ballistic = true; p.keepBallistic = true;
    const h = this.webHandPos(r.anchor, r.hand);
    if (r.web) r.web.set(h, r.anchor, r.taut ? 0 : 0.35);
    r.visT -= dt; if (r.visT <= 0) { r.visT = 0.1; this.visQ.push(['web', h.x, h.y, h.z, r.anchor.x, r.anchor.y, r.anchor.z, 0.13, 0]); }
    if (sp > 18 && Math.random() < dt * (20 + sp * 1.5)) { const s = 3 + Math.random() * 5; c.fx.emit({ x: p.pos.x + v.x * 0.12 + (Math.random() - 0.5) * s, y: p.pos.y + 1 + (Math.random() - 0.5) * s, z: p.pos.z + v.z * 0.12 + (Math.random() - 0.5) * s, vx: -v.x * 0.6, vy: -v.y * 0.6, vz: -v.z * 0.6, life: 0.18, color: [1, 1, 1], grav: 0, drag: 0, glow: false }); }
  };

  proto.releaseSwing = function (why = 'let go') {
    const r = this.rope, c = this.ctx, p = c.player(); if (!r) return;
    this.rope = null; if (r.web) r.web.end(0.3);
    p.ballistic = true; p.keepBallistic = false;
    this.chainT = why === 'ground' ? 0.35 : SWING.chainGap;
    if (why === 'snap' || why === 'ground' || why === 'wall' || why === 'zip') return;
    const v = p.vel, sp = v.length();
    const ahead = (p.pos.x - r.pivot.x) * v.x + (p.pos.z - r.pivot.z) * v.z > 0;
    const inWin = v.y > 0.5 && ahead && sp > 8; // the release window: past the pivot, still rising
    if (why === 'jump') { // kick off the line: a web-launch up and on; timed in the window it's a perfect launch
      const hs = Math.hypot(v.x, v.z), look = c.dir(), f = hs > 4 ? V(v.x / hs, 0, v.z / hs) : V(look.x, 0, look.z).normalize();
      if (inWin) { v.multiplyScalar(1.18); v.addScaledVector(f, 4); v.y = Math.max(v.y + 8, 15); this.vis('ring', [p.pos.x, p.pos.y + 1, p.pos.z, [1, 1, 1], 2.5, 0.25]); c.fovKick(16); playTone(1040, 0.12, 'sine', 0.04); }
      else { v.addScaledVector(f, 6); v.y = Math.max(v.y + 6, 12); c.fovKick(12); }
      this.trick(); playTone(520, 0.12, 'sine', 0.05); playTone(880, 0.16, 'sine', 0.04);
    } else if (inWin) { // let go in the window: carried up and on (auto-chains get less lift, so a run holds its height)
      const k = why === 'top' ? 0.35 : 1, high = p.pos.y + 1.3 > r.pivot.y - 3; // already up level with the anchor: no more lift
      v.addScaledVector(_d.copy(v).normalize(), sp * SWING.releaseFwd * (why === 'top' ? 0.6 : 1)); v.y += high ? 0 : SWING.releaseUp * k;
      if (why !== 'top' || Math.random() < 0.3) this.trick(); // chained releases flip now and then; your own always do
      c.fovKick(8); playTone(520, 0.1, 'sine', 0.04); playTone(780, 0.14, 'sine', 0.03);
    } else v.y += 1.5;
    const s2 = v.length(); if (s2 > SWING.maxSpeed) v.multiplyScalar(SWING.maxSpeed / s2);
  };

  proto.trick = function (kind) { this.trickPose = kind || TRICKS[Math.floor(Math.random() * TRICKS.length)]; this.flipT = kind === 'vault' ? 0.4 : 0.6; };

  // Web Zip: at a creature, the old zip-and-kick. At a ledge (open air above the block, within 3 blocks of where
  // you hit), pull up onto it and perch; at a tall wall, pull onto it and run up; at nothing, mid-air, a burst ahead.
  proto.spiderZip = function () {
    const c = this.ctx, p = c.player(), w = c.world(), a = this.aim(60);
    if (a.mob) return this.zipTo([1, 1, 1], 34, 50);
    if (this.rope) this.releaseSwing('zip');
    const look = c.dir();
    if (!a.hit) {
      if (p.onGround) { c.toast('Nothing to latch onto'); return false; }
      const f = V(look.x, Math.max(-0.2, look.y), look.z).normalize(), v = p.vel;
      v.x += f.x * 14; v.z += f.z * 14; v.y = Math.max(v.y, 3 + f.y * 8);
      const s = v.length(); if (s > SWING.maxSpeed) v.multiplyScalar(SWING.maxSpeed / s);
      for (const side of [-1, 1]) { const h = this.webHandPos(p.pos.clone().addScaledVector(f, 15), side), e = h.clone().addScaledVector(f, 13).add(V(side * f.z * 3, 1, -side * f.x * 3)); this.vis('web', [h.x, h.y, h.z, e.x, e.y, e.z, 0.22, 0.06]); }
      p.ballistic = true; p.keepBallistic = false; c.fovKick(10); playTone(700, 0.12, 'sawtooth', 0.04);
      return true;
    }
    const H = a.hit, hitPt = c.eye().addScaledVector(look, Math.max(0, H.t - 0.02)); // the exact spot, not the block centre
    let ty = H.y; while (ty < H.y + 3 && SOLID[w.getBlock(H.x, ty + 1, H.z)]) ty++;
    const ledge = !SOLID[w.getBlock(H.x, ty + 1, H.z)] && !SOLID[w.getBlock(H.x, ty + 2, H.z)];
    const target = ledge ? V(H.x + 0.5, ty + 1, H.z + 0.5) : hitPt.clone().add(V(H.nx * 0.45, H.ny * 0.45 - 1, H.nz * 0.45));
    const h = this.webHandPos(hitPt, 1);
    this.zip = { target, ledge, n: V(H.nx, 0, H.nz), t: 0, anchor: hitPt, web: c.fx.web(h, hitPt, { shoot: 0.06 }) };
    this.vis('web', [h.x, h.y, h.z, hitPt.x, hitPt.y, hitPt.z, 0.4, 0.06]);
    this.vis('splat', [hitPt.x, hitPt.y, hitPt.z, H.nx, H.ny, H.nz, 5, 0.5]);
    p.ballistic = true; p.keepBallistic = true; p.flying = false; p.onGround = false; if (p.vel.y < 2) p.vel.y = 2;
    this.perch = null; this.wallRun = null; this.diving = false; this.flipT = 0; this.swungAir = true;
    playTone(700, 0.15, 'sawtooth', 0.05);
    return true;
  };

  proto.zipTick = function (dt, input) {
    const z = this.zip, c = this.ctx, p = c.player(); z.t += dt;
    const goal = _q.copy(z.target); if (z.ledge) goal.y += 0.7; // come in a little above the lip
    const d = _d.copy(goal).sub(p.pos), L = d.length();
    if (L < 0.9 || z.t > 1.6) return this.zipArrive(input);
    if (z.ledge && p.wallBump && z.t > 0.08) p.vel.y = Math.max(p.vel.y, 12); // caught the lip: haul up over it
    const sp = Math.min(SWING.zipSpeed, 12 + z.t * 160, L * 12);
    const vy = p.vel.y; p.vel.copy(d).multiplyScalar(sp / L); if (z.ledge && p.wallBump) p.vel.y = Math.max(p.vel.y, vy);
    p.vel.y += G * dt; // the player step is about to add gravity
    if (z.web) z.web.set(this.webHandPos(z.anchor, 1), z.anchor, 0);
    c.fovKick(clamp(sp * 0.25, 0, 10));
  };

  proto.zipArrive = function (input) {
    const z = this.zip, c = this.ctx, p = c.player(), w = c.world(); this.zip = null;
    if (z.web) z.web.end(0.15);
    p.keepBallistic = false;
    if (z.ledge) {
      const t = z.target; if (!p.collides(w, t.x, t.y, t.z)) p.pos.copy(t);
      p.vel.set(0, 0, 0); p.ballistic = false; p.onGround = true;
      this.perch = { t: 0 }; this.vis('burst', [t.x, t.y + 0.05, t.z, [[0.8, 0.8, 0.8]], 6, 1.5, { glow: false, grav: 4, life: 0.4 }]);
      playTone(220, 0.06, 'triangle', 0.05);
      if (input.jump) this.pointLaunch(); // holding Jump as you land: straight into a point-launch
    } else {
      p.vel.set(-z.n.x * 1.5, 0, -z.n.z * 1.5);
      if (z.n.lengthSq() > 0.5) this.wallRun = { n: z.n.clone(), up: true, t: 0, v: 14 };
    }
  };

  // Point-launch: spring off a perch, up and out where you look.
  proto.pointLaunch = function () {
    const c = this.ctx, p = c.player(), look = c.dir();
    const f = V(look.x, 0, look.z); if (f.lengthSq() < 1e-4) f.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); f.normalize();
    p.vel.set(f.x * 19, 15 + Math.max(0, look.y) * 6, f.z * 19); p.onGround = false; p.ballistic = true; p.keepBallistic = false; p.pos.y += 0.05;
    this.perch = null; this.swungAir = true; this.trick('flip'); c.fovKick(14); c.shake(0.12);
    this.vis('burst', [p.pos.x, p.pos.y + 0.05, p.pos.z, [[0.8, 0.8, 0.8], [1, 1, 1]], 12, 3, { glow: false, grav: 5, life: 0.5 }]);
    playTone(330, 0.12, 'triangle', 0.05); playTone(660, 0.15, 'sine', 0.04);
  };

  // Ran or swung into a wall: a vault over anything up to two blocks, a run straight up anything taller you hit
  // head-on, or a run along it when you hit it at a glance.
  proto.wallHit = function () {
    const c = this.ctx, p = c.player(), w = c.world(), d = this.prevV, hs = Math.hypot(d.x, d.z);
    let nx = 0, nz = 0;
    if (d.x && p.collides(w, p.pos.x + Math.sign(d.x) * 0.12, p.pos.y + 0.1, p.pos.z, 1.6)) nx = -Math.sign(d.x);
    if (d.z && p.collides(w, p.pos.x, p.pos.y + 0.1, p.pos.z + Math.sign(d.z) * 0.12, 1.6)) nz = -Math.sign(d.z);
    if (nx && nz) { if (Math.abs(d.x) > Math.abs(d.z)) nz = 0; else nx = 0; }
    if (!nx && !nz) return;
    const n = V(nx, 0, nz), into = -(d.x * nx + d.z * nz); if (into < 1) return;
    const al = V(d.x - nx * (d.x * nx + d.z * nz), 0, d.z - nz * (d.x * nx + d.z * nz));
    const bx = Math.floor(p.pos.x - nx * 0.8), bz = Math.floor(p.pos.z - nz * 0.8), by = Math.floor(p.pos.y + 0.1);
    let hgt = 0; while (hgt < 4 && SOLID[w.getBlock(bx, by + hgt, bz)]) hgt++;
    if (hgt === 0) return;
    if (hgt <= 2 && hs > hgt * 2 && !SOLID[w.getBlock(bx, by + hgt + 1, bz)]) { // vault (a step needs a jog, two blocks a run)
      p.vel.y = hgt === 1 ? 8 : 11; p.vel.x = al.x - nx * Math.max(into, 5); p.vel.z = al.z - nz * Math.max(into, 5);
      p.onGround = false; p.ballistic = true; p.keepBallistic = false; this.trick('vault'); playTone(300, 0.06, 'triangle', 0.04);
      return;
    }
    if (hs < 5) return;
    if (into / hs > 0.55 || p.onGround) {
      this.wallRun = { n, up: true, t: 0, v: Math.min(24, 8 + hs * 0.6) };
      p.vel.set(al.x * 0.3 - nx * 2, Math.max(p.vel.y, this.wallRun.v), al.z * 0.3 - nz * 2);
    } else {
      const ad = al.clone().normalize();
      this.wallRun = { n, up: false, t: 0, right: (-ad.z * -nx + ad.x * -nz) > 0 };
      p.vel.y = Math.max(p.vel.y, 4);
    }
    p.ballistic = true; p.keepBallistic = true; p.onGround = false; this.diving = false;
    playTone(260, 0.05, 'triangle', 0.04);
  };

  proto.wallRunTick = function (dt, input, jumpEdge) {
    const wr = this.wallRun, c = this.ctx, p = c.player(), w = c.world(), n = wr.n; wr.t += dt;
    const end = () => { this.wallRun = null; p.keepBallistic = false; this.swungAir = true; if (p.climb) p.ballistic = false; }; // wall crawl takes over if it's on
    if (jumpEdge && wr.t > 0.08) { // kick off the wall
      const keep = wr.up ? 0 : 1;
      p.vel.set(p.vel.x * keep + n.x * 10, 11, p.vel.z * keep + n.z * 10); this.trick(wr.up ? 'backflip' : 'twist');
      c.fovKick(8); playTone(440, 0.1, 'triangle', 0.05); end(); return;
    }
    const touching = p.collides(w, p.pos.x - n.x * 0.15, p.pos.y + 0.1, p.pos.z - n.z * 0.15, 1.6);
    if (!touching) {
      if (wr.up && p.vel.y > -2) { // over the top: a vault onto the roof
        p.vel.y = Math.max(p.vel.y, 6); p.vel.x = -n.x * 6; p.vel.z = -n.z * 6; this.trick('vault');
      }
      end(); return;
    }
    if (p.onGround && wr.t > 0.15) { end(); return; }
    // Stay on the wall: no drifting off it, a light press into it.
    const out = p.vel.x * n.x + p.vel.z * n.z; p.vel.x -= n.x * (out + 1.5); p.vel.z -= n.z * (out + 1.5);
    if (wr.up) {
      const rt = V(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
      p.vel.x += rt.x * (input.strafe || 0) * 6 * dt * 8; p.vel.z += rt.z * (input.strafe || 0) * 6 * dt * 8;
      if ((input.fwd || 0) > 0.2) p.vel.y = Math.max(p.vel.y, wr.v);
      else if (p.vel.y < -2 || p.climb) { end(); return; }
    } else {
      p.vel.y += 20 * dt; // most of gravity cancelled: a run along the face
      if (wr.t > 1.6 || Math.hypot(p.vel.x, p.vel.z) < 4) { end(); return; }
    }
    if (Math.random() < dt * 12) c.fx.emit({ x: p.pos.x - n.x * 0.3, y: p.pos.y + 0.2, z: p.pos.z - n.z * 0.3, vx: n.x * 2, vy: -1, vz: n.z * 2, life: 0.35, color: [0.7, 0.68, 0.64], grav: 6, drag: 1, glow: false });
  };

  // The wall you just bumped: outward normal from probing along last frame's velocity, or null.
  proto.bumpNormal = function () {
    const p = this.ctx.player(), w = this.ctx.world(), d = this.prevV;
    let nx = 0, nz = 0;
    if (d.x && p.collides(w, p.pos.x + Math.sign(d.x) * 0.12, p.pos.y + 0.1, p.pos.z, 1.6)) nx = -Math.sign(d.x);
    if (d.z && p.collides(w, p.pos.x, p.pos.y + 0.1, p.pos.z + Math.sign(d.z) * 0.12, 1.6)) nz = -Math.sign(d.z);
    if (nx && nz) { if (Math.abs(d.x) > Math.abs(d.z)) nz = 0; else nx = 0; }
    return nx || nz ? V(nx, 0, nz) : null;
  };
  // Clipping a building at a glance in the air at speed: push off the facade and keep going.
  proto.pushOff = function () {
    const c = this.ctx, p = c.player(), d = this.prevV, hs = Math.hypot(d.x, d.z);
    if (p.onGround || hs < 12 || !(this.rope || this.swungAir)) return false;
    const n = this.bumpNormal(); if (!n) return false;
    const into = -(d.x * n.x + d.z * n.z); if (into / hs > 0.45) return false; // head-on: that's a wall run
    const ax = d.x + n.x * into, az = d.z + n.z * into, al = Math.hypot(ax, az) || 1, keep = hs * 0.97;
    const push = Math.min(7, 2 + into * 0.5);
    p.vel.x = ax / al * Math.sqrt(Math.max(0, keep * keep - push * push)) + n.x * push; p.vel.z = az / al * Math.sqrt(Math.max(0, keep * keep - push * push)) + n.z * push;
    p.vel.y = Math.max(p.vel.y, 2);
    this.vis('burst', [p.pos.x - n.x * 0.4, p.pos.y + 0.6, p.pos.z - n.z * 0.4, [[0.75, 0.72, 0.68]], 6, 2, { glow: false, grav: 5, life: 0.4 }]);
    playTone(240, 0.05, 'triangle', 0.04);
    return true;
  };
  // Assists while airborne between webs (Forward held, moving fast):
  //  - buildings close beside you push you back toward the middle of the street;
  //  - above swing range with nothing to web, a tuck-dive drops you back down to where a web reaches.
  proto.swingAssist = function (dt, input, held) {
    const c = this.ctx, p = c.player(), w = c.world(), v = p.vel, hs = Math.hypot(v.x, v.z);
    if (hs > 8 && (this.rope || this.swungAir) && !this.wallRun && !this.zip && !p.onGround) {
      const fx = v.x / hs, fz = v.z / hs, o = _q.set(p.pos.x, p.pos.y + 1, p.pos.z);
      for (const s of [1, -1]) {
        const h = w.raycast(o, _d.set(-fz * s, 0, fx * s), 3.5);
        if (h && h.t < 3.5) { const k = SWING.push * (1 - h.t / 3.5); v.x -= -fz * s * k * dt; v.z -= fx * s * k * dt; }
      }
    }
    // Same rule off the line while the button is held (chaining).
    if (held && !this.rope && this.swungAir && v.y > SWING.maxRise && !this.wallRun && !this.zip && this.flipT <= 0.3) { const hs0 = Math.max(hs, 1), ex = v.y - SWING.maxRise, add = Math.sqrt(hs0 * hs0 + ex * ex) / hs0; v.x *= add; v.z *= add; v.y = SWING.maxRise; }
    this.tucking = false;
    // Too high: nothing to web, or more than 28 m up with the button held. Tuck and dive back into swing range.
    const high = held && this.swungAir && v.y < 6 && this.highUp;
    if (held && (this.noAnchor || high) && !this.rope && !p.onGround && !p.inWater && !this.wallRun && !this.zip) {
      this.tucking = true; v.y -= SWING.tuck * dt; c.fovKick(clamp((-v.y - 8) * 0.4, 0, 14));
    }
  };

  // Everything per frame for the spider kits (called from Powers.update).
  proto.spiderTick = function (dt, input = {}) {
    const c = this.ctx, p = c.player();
    if (this.id !== 'spider') { if (this.rope) this.ropeTick(dt, input); return; }
    const jumpEdge = !!input.jump && !this.jumpWas; this.jumpWas = !!input.jump;
    if (!this.prevV) this.prevV = V(0, 0, 0);
    const wasHS = Math.hypot(this.prevV.x, this.prevV.z);
    // Swinging or zipping into a wall at speed turns into a wall run.
    if (p.wallBump && wasHS > 2 && !this.wallRun && !this.zip && !p.inWater) {
      if (!this.pushOff()) { // clipped a corner or a face at a glance: pushed off it, speed kept, still swinging
        if (this.rope && wasHS > 8) this.releaseSwing('wall');
        if (!this.rope) this.wallHit();
      }
    }
    if (this.zip) this.zipTick(dt, input);
    else if (this.wallRun) this.wallRunTick(dt, input, jumpEdge);
    else this.ropeTick(dt, input, jumpEdge);
    // Hold the button and the next web goes out by itself.
    const slot = this.kit.ab.indexOf('webSwing'), held = slot >= 0 && this.held[slot];
    if (this.chainT > 0) this.chainT -= dt;
    // Height check (5 times a second): more than 28 m over the ground between webs?
    if ((this.highT = (this.highT || 0) - dt) <= 0) { this.highT = 0.2; this.highUp = !p.onGround && !c.world().raycast(_q.set(p.pos.x, p.pos.y, p.pos.z), _d.set(0, -1, 0), 28); }
    const tuckFirst = this.highUp && this.swungAir && p.vel.y > -14; // too high: tuck-dive down into range before the next web
    if (held && !this.rope && !this.zip && !this.wallRun && this.chainT <= 0 && !tuckFirst && !p.inWater && !(c.canAct && !c.canAct())) this.startSwing();
    if (!held || p.onGround) this.noAnchor = false;
    this.swingAssist(dt, input, held);
    // Perched: Jump springs off (point-launch); walking or dropping off ends it.
    if (this.perch) {
      this.perch.t += dt;
      if (jumpEdge && this.perch.t > 0.05) this.pointLaunch();
      else if (!p.onGround || (this.perch.t > 0.2 && (Math.abs(input.fwd || 0) > 0.2 || Math.abs(input.strafe || 0) > 0.2))) this.perch = null;
    }
    const air = !p.onGround && !p.inWater && !p.onWall && !this.rope && !this.zip && !this.wallRun;
    if (p.onGround || p.inWater) this.swungAir = false;
    // Off the line: steer where you look, dive to build speed, tap Jump for a trick.
    this.diving = false;
    if (air && p.ballistic) {
      const v = p.vel, hs = Math.hypot(v.x, v.z), look = c.dir();
      if ((input.fwd || 0) > 0.1 && hs > 6) {
        const want = Math.atan2(look.x, look.z), cur = Math.atan2(v.x, v.z), dA = Math.atan2(Math.sin(want - cur), Math.cos(want - cur)), turn = clamp(dA, -1.6 * dt, 1.6 * dt);
        const a2 = cur + turn; v.x = Math.sin(a2) * hs; v.z = Math.cos(a2) * hs;
      }
      if (p.pitch < -0.55 && (input.fwd || 0) > 0.1 && v.y < 0) { this.diving = true; v.y -= 16 * dt; c.fovKick(clamp((-v.y - 10) * 0.4, 0, 14)); }
      if (jumpEdge && this.flipT <= 0) { this.trick(); v.y += 2.5; playTone(600, 0.06, 'sine', 0.03); }
      const sp = v.length(); if (sp > SWING.maxSpeed) v.multiplyScalar(SWING.maxSpeed / sp);
    }
    if (!this.rope) this.camRollT = 0;
    // Camera lag: the third-person camera trails further behind the faster you go, then catches up.
    if (!this.camLag) this.camLag = V(0, 0, 0);
    const lagOn = (this.rope || this.swungAir || this.zip) && !p.onGround, sp = p.vel.length(), lk = lagOn ? Math.min(1.6, sp * 0.035) / Math.max(sp, 1e-3) : 0;
    _d.set(-p.vel.x * lk, -p.vel.y * lk * 0.5, -p.vel.z * lk);
    this.camLag.lerp(_d, Math.min(1, dt * 3));
    this.camRoll = (this.camRoll || 0) + ((this.camRollT || 0) - (this.camRoll || 0)) * Math.min(1, dt * 4);
    this.prevV.set(p.vel.x, 0, p.vel.z);
  };

  proto.spiderPose = function (p) {
    if (this.id !== 'spider') return this.rope ? 'swing' : null;
    if (this.rope) return this.rope.hand < 0 ? 'swing2' : 'swing';
    if (this.zip) return 'webzip';
    if (this.wallRun) return this.wallRun.up ? 'wallup' : this.wallRun.right ? 'wallrun' : 'wallrun2';
    if (this.flipT > 0 && this.trickPose) return this.trickPose;
    if (this.perch && p.onGround) return 'perch';
    if (this.diving || this.tucking) return 'webdive';
    if (this.swungAir && !p.onGround && !p.inWater && !p.onWall) return p.vel.y > -6 ? 'webfly' : 'webfall';
    return null;
  };

  proto.spiderReset = function () {
    if (this.zip && this.zip.web) this.zip.web.end(0.1);
    this.zip = null; this.wallRun = null; this.perch = null; this.diving = false; this.swungAir = false; this.chainT = 0; this.camRoll = this.camRollT = 0; this.trickPose = null; this.noAnchor = false; this.tucking = false; if (this.camLag) this.camLag.set(0, 0, 0);
  };
}
