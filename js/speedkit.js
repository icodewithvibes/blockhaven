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
import { SPEEDSTERS } from './speedforce.js';
import { HERO_AB } from './heroes.js';

const SLOW = 0.03;      // the world's speed in Flash Time: all but frozen
const BLINK = 0.05;     // the world's speed during a blink (a barrage or flurry faster than a foe can see)
const EASE_IN = 7, EASE_OUT = 5; // how quickly time sinks and comes back
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = s => (Math.random() - 0.5) * 2 * s;

// The hero's Speed Force colour (docs/speedsters.md), falling back to the power colour; Quicksilver has no lightning.
const SF_ID = { speedster: 'flash' };
const sfStyle = o => SPEEDSTERS[SF_ID[o.hero] || o.hero];
const boltCol = o => { const S = sfStyle(o); return (S && S.bolt) || o.color; };
const hasBolts = o => { const S = sfStyle(o); return !S || S.streams > 0; };

export function installSpeedster(proto) {
  installSpeedMoves(proto);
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
  // A blink: a moment of Flash Time inside one move. The world all but stops, every blow is stored, and when it
  // lets go they all land together. Does nothing if Flash Time is already on (the hits just stack into that).
  proto.blink = function (dur) {
    if (this.ft && !this.ft.released && this.ft.target < 1) return;
    this.ft = { target: BLINK, cur: this.ft ? this.ft.cur : 1, hits: new Map(), t: 0, sparkT: 0, beatT: 9, released: false, blink: true };
    this.wrapHits();
    const ft = this.ft; this.ctx.fx.after(dur, () => { if (this.ft === ft) ft.target = 1; });
    playTone(1400, 0.12, 'sine', 0.03);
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
    if (!ft.blink && (e.n === 1 || e.n % 5 === 0)) c.toast(`${e.n} hit${e.n > 1 ? 's' : ''} stored`);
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
        if (bolts) for (let k = 0; k < Math.min(4, 1 + n / 5); k++) c.fx.bolt(V(mx, my, mz), V(mx + dir.x * 3 + rnd(1.5), my + rnd(1), mz + dir.z * 3 + rnd(1.5)), col, 0.12, 0.3, 1);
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
    // Other players are caught in it too: their world and their own body crawl (see netFlashTick).
    if (this.ft || this.ftSent) {
      this.ftNetT = (this.ftNetT || 0) - dt;
      const s = this.ft ? this.ft.cur : 1;
      if (this.ftNetT <= 0 || (!this.ft && this.ftSent)) { this.ftNetT = 0.15; if (c.send) c.send({ k: 'ftime', a: [+s.toFixed(3)] }); this.ftSent = !!this.ft; }
    }
    // Wall running: at speed, run into a wall and you go straight up it, crackling.
    const sf = this.isOn('speedForce');
    if (sf && !this.kit.ab.includes('wallCrawl')) p.climb = !!(this.input && this.input.fwd > 0); // only while running at it, so you don't stick to walls
    p.climbV = sf ? Math.max(9, Math.min(34, (p.speed || 0) * 0.7 + 6)) : 0; // up to 34 m/s at a full 52 m/s sprint
    if (sf && p.onWall && this.input && this.input.fwd > 0) {
      if (Math.random() < dt * 10) { const q = p.pos; if (hasBolts(this)) this.vis('bolt', [q.x, q.y + 0.2, q.z, q.x + rnd(0.8), q.y - 1.5, q.z + rnd(0.8), boltCol(this), 0.06, 0.2, 1]); }
      if (Math.random() < dt * 8) c.ghost();
      if (Math.random() < dt * 4) playTone(600 + Math.random() * 300, 0.05, 'square', 0.015);
    }
  };
}

// ---------- Speedster moves, polished ----------
// Defined before installHeroes, so these replace the plain data-driven versions in heroes.js (they still use its
// building blocks: genCombo, genDash, genBarrage, genLift, genZap, genFx).
export function installSpeedMoves(proto) {
  const def = n => HERO_AB[n].g, colOf = (o, n) => (sfStyle(o) && boltCol(o)) || def(n).col || o.color;
  // Kid Flash: a blink, then a flurry of sixteen punches from every side and a final uppercut; they all land at once.
  proto.speedPunches = function () {
    const g = def('speedPunches'), col = colOf(this, 'speedPunches'), c = this.ctx;
    this.blink(0.75);
    this.genCombo({ ...g, n: 16, gap: 0.03, dmg: 1.6, range: 3.8, bolts: hasBolts(this), last: { dmg: 6, up: 10 } }, col);
    for (let i = 0; i < 8; i++) c.fx.after(i * 0.06, () => c.ghost());
    this.genFx(g, col); return true;
  };
  // Quicksilver and the Flash: zip from foe to foe in a blink; nobody feels a thing until it's over.
  proto.blurBarrage = function () {
    const g = def('blurBarrage'), col = colOf(this, 'blurBarrage');
    const n = Math.min(g.n || 8, this.foes(this.ctx.player().pos.x, this.ctx.player().pos.y, this.ctx.player().pos.z, 20).length);
    if (!n) { this.ctx.toast('No foes close enough'); return false; }
    this.blink(n * 0.1 + 0.35);
    const ok = this.genBarrage(g, col); this.genFx(g, col); return ok;
  };
  proto.timeRemnants = function () {
    const g = def('timeRemnants'), col = colOf(this, 'timeRemnants'), p = this.ctx.player();
    if (!this.foes(p.pos.x, p.pos.y, p.pos.z, 20).length) { this.ctx.toast('No foes close enough'); return false; }
    this.blink(1.1);
    const ok = this.genBarrage(g, col); this.genFx(g, col); return ok;
  };
  // A blur-dash with a sonic boom: a cone of shock rings and vapour at the start, a crack of thunder.
  proto.sonicRush = function () {
    const g = def('sonicRush'), col = colOf(this, 'sonicRush'), c = this.ctx, p = c.player(), d = c.dir(), q = p.pos;
    for (let i = 0; i < 4; i++) c.fx.after(i * 0.04, () => { const P = p.pos.clone().addScaledVector(d, -i * 0.8); this.vis('ring', [P.x, P.y + 1, P.z, [0.9, 0.95, 1], 1.2 + i * 0.6, 0.3]); });
    this.vis('burst', [q.x, q.y + 1, q.z, [[0.92, 0.95, 1], [0.7, 0.75, 0.85]], 40, 7, { glow: false, grav: 0, drag: 3, life: 0.5 }]);
    playTone(70, 0.4, 'sawtooth', 0.14); playTone(2400, 0.08, 'square', 0.03); c.shake(0.3);
    this.genDash({ ...g, speed: 52, t: 0.4 }, col);
    for (let i = 0; i < 6; i++) c.fx.after(i * 0.05, () => c.ghost());
    this.genFx(g, col); return true;
  };
  // The tornado: you run circles round the spot, leaving a ring of after-images and a spiral of lightning.
  proto.tornadoSpin = function () {
    const g = def('tornadoSpin'), col = colOf(this, 'tornadoSpin'), c = this.ctx, p = c.player(), at = p.pos.clone();
    const ok = this.genLift(g, col); if (ok === false) return false;
    for (let i = 0; i < 16; i++) c.fx.after(i * 0.05, () => {
      const a = i * 0.8, r = 2.5 + (i % 4) * 0.4, y = at.y + 0.3 + i * 0.3;
      if (hasBolts(this)) this.vis('bolt', [at.x + Math.cos(a) * r, y, at.z + Math.sin(a) * r, at.x + Math.cos(a + 1.2) * r, y + 0.4, at.z + Math.sin(a + 1.2) * r, col, 0.15, 0.3, 0]);
      if (i % 2 === 0) c.ghost();
    });
    this.vis('ring', [at.x, at.y + 0.1, at.z, col, g.r || 8, 0.6]);
    this.genFx(g, col); return true;
  };
  // Reverse-Flash's vibrating hand: the arm blurs and buzzes red, a blink, and it goes straight through.
  proto.vibratingHand = function () {
    const g = def('vibratingHand'), col = colOf(this, 'vibratingHand'), c = this.ctx, h = c.handPos();
    for (let i = 0; i < 6; i++) c.fx.after(i * 0.03, () => { const H = c.handPos(); this.vis('burst', [H.x, H.y, H.z, [col, [1, 0.6, 0.5]], 6, 1.5, { grav: 0, drag: 4, life: 0.2 }]); });
    playTone(45, 0.5, 'sawtooth', 0.12); playTone(90, 0.4, 'square', 0.05);
    this.blink(0.45);
    this.genDash(g, col); this.genFx(g, col); return true;
  };
  // Negative lightning: a crackling wind-up in the hand before it's hurled.
  proto.negativeBolt = function () {
    const g = def('negativeBolt'), col = colOf(this, 'negativeBolt'), c = this.ctx, h = c.handPos();
    for (let i = 0; i < 4; i++) this.vis('bolt', [h.x, h.y, h.z, h.x + rnd(0.7), h.y + rnd(0.7), h.z + rnd(0.7), col, 0.12, 0.25, 0, 0.04]);
    const ok = this.genZap({ ...g, chain: 3 }, col); if (ok === false) return false;
    c.fx.flash = Math.max(c.fx.flash, 0.3); this.genFx(g, col); return ok;
  };
}

// Someone else's Flash Time reaching you over the network: your world and your own body crawl with it (unless
// you're a speedster with the Speed Force on, who can keep up). Returns the speed your own body runs at.
export function netFlash(G, s) {
  s = Math.max(0.01, Math.min(1, +s || 1));
  if (s >= 0.995) { if (G.netSlow) G.netSlow.t = 0; return; }
  G.netSlow = { s, t: 0.6 };
}
export function netFlashTick(G, dt, powers) {
  const n = G.netSlow; if (!n) return 1;
  n.t -= dt;
  if (n.t <= 0) { n.s += (1 - n.s) * Math.min(1, dt * 5); if (n.s > 0.995) { G.netSlow = null; if (!powers.ft) G.timeScale = 1; return 1; } }
  G.timeScale = powers.ft ? Math.min(G.timeScale || 1, n.s) : n.s;
  return powers.ft || powers.isOn('speedForce') ? 1 : n.s;
}
