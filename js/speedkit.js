// Speedsters, in more depth: Flash Time, stacked hits and wall running.
//
// Flash Time (the Time Slow ability): the world eases down to a crawl, about a twelfth of its speed, while you
// keep moving at full speed. Everything in the world runs on the slowed clock (main.js passes G.timeScale to mobs,
// animals, bosses, NPCs, particles, debris, the sky), so each thing keeps its exact motion and simply plays out
// slower; when time comes back it eases up and carries on from where it was, at the speed it had.
// Like the show, your blows don't land straight away: every hit on a foe while time is slowed is stored (its
// damage, and the direction and force of the push), the spot crackles, and the moment time resumes they all land
// at once. The foe takes the sum and flies off along the sum of every push, so ten punches from the left and one
// from the front send it mostly right.
// Speed Force also lets you run straight up walls.
import * as THREE from '../vendor/three.module.min.js';
import { playTone } from './audio.js';
import { speedsterStyle } from './speedforce.js';

// This hero's Speed Force look (the same colours as the run trail); heroes outside the list use their own colour.
const look = o => { const k = o.hero && o.hero !== 'speedster' ? 'speed:' + o.hero : 'speed', S = speedsterStyle(k); return S && (k === 'speed' || k.slice(6) in SPD) ? S : null; };
const SPD = { flash: 1, kidflash: 1, reverseflash: 1, zoom: 1, savitar: 1, godspeed: 1, quicksilver: 1 };
const boltCol = o => { const S = look(o); return S ? S.bolt : o.color; };
const lightning = o => { const S = look(o); return !S || S.streams > 0; }; // Quicksilver: a blur, no lightning
import { SPEEDSTERS } from './speedforce.js';

const SLOW = 0.08;      // the world's speed in Flash Time
const EASE_IN = 7, EASE_OUT = 5; // how quickly time sinks and comes back
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = s => (Math.random() - 0.5) * 2 * s;

// The hero's Speed Force colour (docs/speedsters.md), falling back to the power colour; Quicksilver has no lightning.
const SF_ID = { speedster: 'flash' };
const sfStyle = o => SPEEDSTERS[SF_ID[o.hero] || o.hero];
const boltCol = o => { const S = sfStyle(o); return (S && S.bolt) || o.color; };
const hasBolts = o => { const S = sfStyle(o); return !S || S.streams > 0; };

export function installSpeedster(proto) {
  // Called from the timeSlow toggle.
  proto.flashTimeOn = function () {
    const c = this.ctx, p = c.player(), q = p.pos, col = boltCol(this);
    if (this.ft && this.ft.hits.size) this.flashRelease();
    this.ft = { target: SLOW, cur: this.ft ? this.ft.cur : 1, hits: new Map(), t: 0, sparkT: 0, beatT: 0, released: false };
    this.wrapHits();
    c.overlay('timeslow', true);
    this.vis('shell', [q.x, q.y + 1, q.z, col, 25, 0.8, 0.2]);
    this.vis('ring', [q.x, q.y + 0.1, q.z, col, 6, 0.5]);
    if (hasBolts(this)) for (let i = 0; i < 4; i++) this.vis('bolt', [q.x, q.y + 1, q.z, q.x + rnd(2.5), q.y + Math.random() * 2, q.z + rnd(2.5), col, 0.15, 0.35, 1]);
    playTone(220, 0.9, 'sine', 0.1); playTone(110, 1.4, 'sine', 0.08); playTone(1800, 0.25, 'sawtooth', 0.02);
    c.toast('Flash Time: the world crawls. Your hits land when time comes back.');
  };
  proto.flashTimeOff = function () {
    if (!this.ft) return;
    this.ft.target = 1; // time eases back; the stored hits land as it does (flashTick)
    this.ctx.overlay('timeslow', false);
    playTone(440, 0.35, 'sine', 0.07); playTone(880, 0.2, 'triangle', 0.03);
  };

  // Every hit goes through ctx.hitMob; while Flash Time holds, ours are stored instead of landing.
  proto.wrapHits = function () {
    const c = this.ctx;
    if (c.__ftWrapped) { c.__ftOwner = this; return; }
    const orig = c.hitMob; c.__ftWrapped = true; c.__ftOwner = this; c.__ftOrig = orig;
    c.hitMob = (m, dmg, knock, from) => {
      const o = c.__ftOwner, ft = o && o.ft;
      if (ft && !ft.released && m && !m.isPlayer && dmg > 0) return o.stackHit(m, dmg, knock, from);
      return orig(m, dmg, knock, from);
    };
  };

  proto.stackHit = function (m, dmg, knock, from) {
    const c = this.ctx, ft = this.ft, p = c.player();
    let e = ft.hits.get(m);
    if (!e) { e = { m, dmg: 0, v: new THREE.Vector3(), n: 0 }; ft.hits.set(m, e); }
    const mx = m.pos.x, my = m.pos.y + (m.h || 1.6) * 0.55, mz = m.pos.z;
    const f = from ? (Array.isArray(from) ? from : [from.x, from.y, from.z]) : [p.pos.x, p.pos.y, p.pos.z];
    const d = new THREE.Vector3(mx - f[0], 0, mz - f[2]); if (d.lengthSq() < 1e-4) d.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    d.normalize(); d.y = Math.max(-0.3, Math.min(0.8, (my - (f[1] + 1.2)) * 0.3 + 0.15)); // a blow from below lifts
    e.v.addScaledVector(d, knock || 4); e.dmg += dmg; e.n++;
    // The blow is frozen where it landed: a crackle and sparks that hang in the slowed air.
    const col = boltCol(this), hx = mx - d.x * 0.45, hz = mz - d.z * 0.45;
    c.fx.burst(hx, my, hz, [col, [1, 1, 1]], 10, 3, { grav: 0, drag: 0.5, life: 6 });
    c.fx.ring(hx, my, hz, col, 0.6 + Math.min(1.2, e.n * 0.08), 0.25);
    if (hasBolts(this)) c.fx.bolt(V(p.pos.x, p.pos.y + 1.2, p.pos.z), V(hx, my, hz), col, 0.08, 0.15, 1);
    playTone(150 + Math.min(e.n, 30) * 18, 0.06, 'triangle', 0.035);
    if (e.n === 1 || e.n % 5 === 0) c.toast(`${e.n} hit${e.n > 1 ? 's' : ''} stored`);
    return true;
  };

  // Time is back: every foe takes all its stored blows at once.
  proto.flashRelease = function () {
    const c = this.ctx, ft = this.ft; if (!ft) return;
    ft.released = true;
    const orig = c.__ftOrig || c.hitMob; let i = 0, total = 0;
    for (const e of ft.hits.values()) {
      const m = e.m; if (!m || (m.deadT !== undefined && m.deadT >= 0) || m.hp <= 0 && !m.isBoss) continue;
      const K = e.v.length(), dir = K > 0.01 ? e.v.clone().divideScalar(K) : new THREE.Vector3(0, 0, 1);
      const knock = Math.min(48, 6 + K * 0.5), dmg = e.dmg * (1 + Math.min(0.5, e.n * 0.03)); // the blows add up, a little more than their sum
      const mx = m.pos.x, my = m.pos.y + (m.h || 1.6) * 0.55, mz = m.pos.z, from = [mx - dir.x * 1.5, m.pos.y, mz - dir.z * 1.5];
      const col = boltCol(this), bolts = hasBolts(this), n = e.n, delay = i++ * 0.04; total += n;
      const go = () => {
        orig(m, dmg, knock, from);
        if (m.vel && dir.y > 0.2) m.vel.y = Math.max(m.vel.y, 4 + dir.y * knock * 0.35); // an uppercut flurry launches
        c.fx.burst(mx, my, mz, [col, [1, 1, 1], [1, 0.95, 0.6]], 20 + Math.min(60, n * 4), 6 + Math.min(10, n * 0.4), { grav: 2, drag: 1.5, life: 0.7 });
        c.fx.ring(mx, my, mz, col, 2 + Math.min(4, n * 0.2), 0.4);
        c.fx.ring(mx, m.pos.y + 0.1, mz, [1, 1, 1], 1.5 + Math.min(3, n * 0.15), 0.35);
        if (bolts) if (lightning(this)) for (let k = 0; k < Math.min(4, 1 + n / 5); k++) c.fx.bolt(V(mx, my, mz), V(mx + dir.x * 3 + rnd(1.5), my + rnd(1), mz + dir.z * 3 + rnd(1.5)), col, 0.12, 0.3, 1);
        c.shake(Math.min(0.7, 0.15 + n * 0.03));
        playTone(Math.max(50, 120 - n * 3), 0.35, 'sawtooth', 0.12); playTone(70, 0.5, 'sine', 0.12);
      };
      if (delay) c.fx.after(delay, go); else go();
    }
    if (total > 1) c.toast(`${total} hits land at once!`);
    ft.hits.clear();
  };

  // Every frame, for any hero (so a stack still lands if you switch hero mid-slow).
  proto.speedTick = function (dt) {
    const c = this.ctx, p = c.player(), ft = this.ft;
    if (ft) {
      ft.t += dt;
      const k = Math.min(1, dt * (ft.target < 1 ? EASE_IN : EASE_OUT));
      ft.cur += (ft.target - ft.cur) * k;
      if (ft.target >= 1 && !ft.released && ft.cur > 0.35) this.flashRelease();
      if (ft.target >= 1 && ft.cur > 0.995) { c.timeScale(1); this.ft = null; }
      else c.timeScale(ft.cur);
      if (this.ft && ft.target < 1) {
        // Lightning crackles off you, after-images trail you, and a slow heartbeat thumps.
        const q = p.pos, col = boltCol(this);
        if ((ft.sparkT -= dt) <= 0 && hasBolts(this)) { ft.sparkT = 0.12 + Math.random() * 0.12; this.vis('bolt', [q.x + rnd(0.3), q.y + 0.4 + Math.random() * 1.4, q.z + rnd(0.3), q.x + rnd(1.2), q.y + Math.random() * 1.8, q.z + rnd(1.2), col, 0.06, 0.12, 1]); }
        if (p.speed > 2 && Math.random() < dt * 14) c.ghost();
        if ((ft.beatT -= dt) <= 0) { ft.beatT = 1.1; playTone(55, 0.18, 'sine', 0.09); c.fx.after(0.22, () => playTone(48, 0.2, 'sine', 0.07)); }
      }
    }
    // Wall running: at speed, run into a wall and you go straight up it, crackling.
    const sf = this.isOn('speedForce');
    if (sf && !this.kit.ab.includes('wallCrawl')) p.climb = !!(this.input && this.input.fwd > 0); // only while running at it, so you don't stick to walls
    p.climbV = sf ? Math.max(9, Math.min(22, (p.speed || 0) * 0.8 + 6)) : 0;
    if (sf && p.onWall && this.input && this.input.fwd > 0) {
      if (Math.random() < dt * 10) { const q = p.pos; if (hasBolts(this)) this.vis('bolt', [q.x, q.y + 0.2, q.z, q.x + rnd(0.8), q.y - 1.5, q.z + rnd(0.8), boltCol(this), 0.06, 0.2, 1]); }
      if (Math.random() < dt * 8) c.ghost();
      if (Math.random() < dt * 4) playTone(600 + Math.random() * 300, 0.05, 'square', 0.015);
    }
  };
}
