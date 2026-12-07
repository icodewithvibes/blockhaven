// Space travel: zero-g flight with momentum, and the trips between space and the ground.
// Flight: W thrusts where you look, S brakes, A/D slide, jump/sneak rise and sink, sprint boosts. Thrust fights a
// steady drag, so speed settles smoothly at a cruise speed instead of snapping; let go and you coast.
// Landing: fly into a planet and you drop through its atmosphere (the screen fills with its sky colour, sparks
// stream past), then come out of the haze high over the landing pad and float down. Taking off is the reverse:
// climb and the sky fades to black, then you're in space moving away from the planet as the haze clears.
import * as THREE from '../vendor/three.module.min.js';
import { PLANETS, SPACE_Y, DIM_NAMES, planetSky, inRing, RING } from './space.js';

const ss = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const CRUISE = 70, BOOST = 300, DESCEND_T = 1.7, ARRIVE_FADE = 1.8, OUT_FADE = 1.5;

export class Voyage {
  constructor(ctx) {
    this.ctx = ctx; this.seq = null; this.boost = 0; this.boostLatch = false; this.spd = 0;
    this.dir = new THREE.Vector3(); this.right = new THREE.Vector3(); this.thrust = new THREE.Vector3(); this.v = new THREE.Vector3();
    // The haze: covers the screen (even the loading screen) while you pass through an atmosphere.
    const ov = this.ov = document.createElement('div'); ov.id = 'voyageHaze';
    ov.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:25;opacity:0;display:flex;align-items:center;justify-content:center;';
    this.label = document.createElement('div');
    this.label.style.cssText = 'color:#fff;font-size:22px;text-shadow:2px 2px 0 #000;letter-spacing:1px;opacity:0;transition:opacity .4s;';
    ov.appendChild(this.label);
    this.speedEl = document.createElement('div');
    this.speedEl.style.cssText = 'position:fixed;left:50%;bottom:86px;transform:translateX(-50%);z-index:7;pointer-events:none;color:#cfe0ff;font-size:14px;text-shadow:1px 1px 0 #000;display:none;';
    document.body.append(ov, this.speedEl);
    const st = document.createElement('style');
    st.textContent = Object.entries(PLANETS).map(([k, P]) => `#spaceHud div.${k} { border-color: ${P.hud}; color: ${P.hud}; }`).join(' ') + ' #spaceHud div.moon { color: #fff; }';
    document.head.appendChild(st);
    this.col = new THREE.Color(); this.op = 0;
  }
  // r,g,b 0..1 + opacity. The edges are thicker than the middle, like looking through cloud.
  haze(c, op, text) {
    this.op = op;
    if (text !== undefined && text !== this.hText) { this.hText = text; if (text) this.label.textContent = text; this.label.style.opacity = text ? 1 : 0; }
    const key = c.getHexString() + (op * 250 | 0); if (key === this.hKey) return; this.hKey = key; // only touch the DOM when it changes
    const r = Math.round(c.r * 255), g = Math.round(c.g * 255), b = Math.round(c.b * 255);
    this.ov.style.opacity = op > 0.002 ? 1 : 0;
    this.ov.style.background = `radial-gradient(ellipse at center, rgba(${r},${g},${b},${Math.min(1, op * 0.92)}) 0%, rgba(${r},${g},${b},${Math.min(1, op * 1.15)}) 70%)`;
  }
  skyColor(dim) { if (dim === 'earth') return this.col.setRGB(0.55, 0.75, 1); return this.col.copy(planetSky(dim, 0).col); }

  // ---------- flight ----------
  fly(dt, input) {
    const ctx = this.ctx, G = ctx.G(), p = G.player;
    if (this.seq && this.seq.kind === 'down') return this.descend(dt);
    ctx.lookDir(this.dir);
    // Boost: hold sprint, or double-tap W (that sets p.sprint; we keep it until W is let go).
    if (p.sprint) { this.boostLatch = true; p.sprint = false; }
    if (!input.fwd || input.fwd < 0) this.boostLatch = false;
    const wantBoost = input.fwd > 0 && (input.sprint || this.boostLatch) ? 1 : 0;
    this.boost += (wantBoost - this.boost) * (1 - Math.exp(-dt * 2.2));
    // Slow down near planets so you can't shoot through them.
    let near = 1;
    for (const P of Object.values(PLANETS)) { const d = p.pos.distanceTo(P.c) - P.r; near = Math.min(near, 0.35 + 0.65 * ss(20, 280, d)); }
    // Some heroes are made for the void: the Silver Surfer goes several times faster out here.
    const top = (CRUISE + (BOOST - CRUISE) * this.boost) * near * (ctx.speedMul ? ctx.speedMul() : 1);
    this.right.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
    const th = this.thrust.set(0, 0, 0).addScaledVector(this.dir, Math.max(0, input.fwd)).addScaledVector(this.right, input.strafe * 0.7);
    th.y += ((input.jump ? 1 : 0) - (input.sneak ? 1 : 0)) * 0.7;
    if (th.lengthSq() > 1) th.normalize();
    const thrusting = th.lengthSq() > 0.01, braking = input.fwd < 0;
    const v = p.vel, accel = top * 1.1;
    if (thrusting) {
      v.addScaledVector(th, accel * dt);
      // Drift that isn't along your thrust bleeds away, so turning feels like steering, not ice skating.
      const along = v.dot(th) / th.lengthSq(), side = this.v.copy(v).addScaledVector(th, -along);
      v.addScaledVector(side, -(1 - Math.exp(-dt * 1.6)));
    }
    // Drag: with thrust it settles at the top speed (accel / k); coasting it fades slowly; braking stops you.
    const k = braking ? 2.6 : thrusting ? accel / Math.max(1, top) : 0.25;
    v.multiplyScalar(Math.exp(-k * dt));
    if (v.length() > top * 1.02 && thrusting) v.multiplyScalar(Math.exp(-2 * dt)); // left a boost or came near a planet: ease down
    p.pos.addScaledVector(v, dt);
    p.flying = true; p.onGround = false; p.maxFallY = null;
    const sp = v.length(); this.spd += (sp - this.spd) * (1 - Math.exp(-dt * 6));
    p.speed = Math.min(5, this.spd);
    // You fly like a rocket out here: nose where you're looking. (Body direction from the drift made you fly
    // sideways and flip side to side at speed, since the drift always lags behind your aim.)
    p.moveYaw = p.yaw; p.spaceFlyAt = performance.now();
    G.fovKick = Math.max(G.fovKick, Math.min(16, this.spd / 20));
    this.speedEl.textContent = `${Math.round(this.spd)} m/s${this.boost > 0.5 ? ' · BOOST' : ''}`;
  }
  hud(on) { this.speedEl.style.display = on ? 'block' : 'none'; }

  // ---------- the trip in: steer down onto the planet while the screen fills with its sky ----------
  descend(dt) {
    const ctx = this.ctx, G = ctx.G(), p = G.player, s = this.seq, P = PLANETS[s.k];
    s.t += dt; const f = Math.min(1, s.t / s.dur);
    if (!ctx.aboard()) {
      const tc = s.tc || P.c, tr = s.tc ? 0 : P.r; // (into the ring: the spot of the ring under you)
      const toC = this.v.copy(tc).sub(p.pos), d = toC.length() - tr; toC.normalize();
      const want = Math.max(6, Math.min(40, d * 1.4));
      p.vel.lerp(toC.clone().multiplyScalar(want), 1 - Math.exp(-dt * 3));
      p.pos.addScaledVector(p.vel, dt);
      const out = p.pos.distanceTo(tc); if (out < tr + 3) p.pos.sub(tc).setLength(tr + 3).add(tc);
      // Tip your view down toward the ground.
      const yaw = Math.atan2(-toC.x, -toC.z), pitch = Math.max(-1.2, Math.asin(Math.max(-1, Math.min(1, toC.y))) * 0.8);
      const r = 1 - Math.exp(-dt * 2); p.yaw += wrapA(yaw - p.yaw) * r; p.pitch += (pitch - p.pitch) * r;
      G.fovKick = Math.max(G.fovKick, 6 + f * 14);
      // Sparks of hot air streaming up past you.
      const c = P.atmo;
      for (let i = 0; i < 4; i++) {
        const a = Math.random() * Math.PI * 2, rr = 1.5 + Math.random() * 3;
        ctx.fx.emit({ x: p.pos.x + Math.cos(a) * rr - toC.x * 4, y: p.pos.y + 1 + Math.sin(a) * rr - toC.y * 4, z: p.pos.z + Math.sin(a) * rr * 0.5 - toC.z * 4, vx: -toC.x * 40, vy: -toC.y * 40, vz: -toC.z * 40, life: 0.25, color: [Math.min(1, c[0] + 0.4), Math.min(1, c[1] + 0.3), Math.min(1, c[2] + 0.2)], grav: 0, drag: 0, glow: true, size: 0.12 });
      }
      if (Math.random() < dt * 12) ctx.tone(60 + Math.random() * 50, 0.1, 'sawtooth', 0.02 + f * 0.03);
    }
    this.haze(this.skyColor(s.k), ease(f), f > 0.35 ? `Entering ${P.name}'s atmosphere…` : '');
    if (f < 1) return;
    // Fully hazed: swap worlds behind it.
    if (s.k === 'earth') { this.seq = { kind: 'arrive', k: 'earth', t: 0 }; ctx.returnEarth(); return; }
    const pos = new THREE.Vector3(0.5, 60, 13.5);
    if (!ctx.switchDim(s.k, pos, { msg: `Landing on ${P.name}…` })) { this.seq = null; this.haze(this.col, 0, ''); return; }
    const w = ctx.G().world, gy = w.heightAt(0, 13);
    p.pos.y = Math.min(76, gy + 26); p.vel.set(0, -6, 0); p.flying = false; p.pitch = -0.35; p.maxFallY = null; // (yaw stays: you face the way you flew in)
    this.seq = { kind: 'arrive', k: s.k, t: 0 };
    this.label.textContent = `Landing on ${P.name}…`;
  }

  // ---------- every frame (from main.js checkSpace) ----------
  check(dt) {
    const ctx = this.ctx, G = ctx.G();
    this.hud(G.dim === 'space' && G.state === 'playing');
    if (G.transT > 0) G.transT -= dt;
    if (G.state !== 'playing') return;
    const p = G.player, F = ctx.flags();
    if (this.seq) {
      const k = this.seq.kind;
      if (k === 'arrive') { this.arrive(dt); return; }
      if (k === 'down') { if (ctx.aboard()) this.descend(dt); return; } // otherwise fly() runs the descent
      this.outFade(dt);
    }
    if (ctx.talkOpen()) return;
    if (G.dim === 'earth') {
      if (p.pos.y > 104 && !F.sawDark) { F.sawDark = true; ctx.toast('The sky is getting darker... keep going?'); }
      if (!this.seq) this.haze(this.col.setRGB(0.01, 0.01, 0.03), ss(SPACE_Y - 30, SPACE_Y, p.pos.y), '');
      if (G.transT <= 0 && p.pos.y > SPACE_Y) this.leave('earth');
    } else if (G.dim === 'space') {
      if (G.transT > 0 || this.seq) return;
      // Nimbara's ring: fly into it anywhere to land on it.
      const rp = inRing(p.pos); if (rp) { this.seq = { kind: 'down', k: 'halo', t: 0, dur: ctx.aboard() ? 0.7 : DESCEND_T, tc: rp }; return; }
      for (const [k, P] of Object.entries(PLANETS)) {
        const d = p.pos.distanceTo(P.c) - P.r;
        if (d > 55) continue;
        if (!P.land) { const n = p.pos.clone().sub(P.c).normalize(); p.pos.copy(P.c).addScaledVector(n, P.r + 60); p.vel.copy(n).multiplyScalar(40); break; }
        this.seq = { kind: 'down', k, t: 0, dur: ctx.aboard() ? 0.7 : DESCEND_T }; // aboard a UFO the ship flies itself: just haze over
        break;
      }
    } else if (PLANETS[G.dim]) {
      if (!this.seq) this.haze(this.col.setRGB(0.01, 0.01, 0.03), ss(SPACE_Y - 25, SPACE_Y, p.pos.y), '');
      if (G.transT <= 0 && p.pos.y > SPACE_Y) this.leave(G.dim);
    }
  }
  arrive(dt) {
    const ctx = this.ctx, G = ctx.G(), p = G.player, s = this.seq, P = PLANETS[s.k];
    s.t += dt;
    if (s.k !== 'earth') { p.maxFallY = null; if (p.vel.y < -9) p.vel.y = -9; } // a gentle drop (Earth has its own fiery re-entry)
    const f = ease(Math.min(1, s.t / ARRIVE_FADE));
    this.haze(this.skyColor(s.k), 1 - f, s.t < 0.9 ? undefined : '');
    if (s.k !== 'earth' && p.vel.y < -1 && Math.random() < dt * 20) ctx.fx.emit({ x: p.pos.x + (Math.random() - 0.5) * 1.5, y: p.pos.y + 2, z: p.pos.z + (Math.random() - 0.5) * 1.5, vx: 0, vy: 4, vz: 0, life: 0.5, color: P.atmo, grav: 0, drag: 1, glow: true, size: 0.1 });
    const down = p.onGround || p.inWater || p.flying;
    if ((down && s.t > 0.5) || s.t > 14) {
      this.seq = null; this.haze(this.col, 0, '');
      if (s.k === 'earth') return;
      const F = ctx.flags(); ctx.toast(P.hello || `You landed on ${P.name}.`); ctx.questSound(true);
      const q = ctx.quests()['story:Reach Lumen'] || ctx.quests()['story:Reach the Moon'];
      if (s.k === 'moon' && q && q.state === 'active') { q.state = 'done'; setTimeout(() => { ctx.toast('Quest complete: Reach Lumen!'); ctx.questSound(true); }, 2800); }
      F['landed_' + s.k] = 1;
    }
  }
  outFade(dt) {
    const s = this.seq; s.t += dt;
    const f = Math.min(1, s.t / OUT_FADE); this.haze(this.col.setRGB(0.01, 0.01, 0.03), s.from * (1 - ease(f)), '');
    if (f >= 1) { this.seq = null; this.haze(this.col, 0, ''); }
  }
  // Leaving a world: you come out right above it, still facing the way you were and still moving the way you
  // were. The flat world you walk on is the top of the ball in space (space's up is the world's up), so the planet
  // is straight below you and the sky looks the same as it did from the ground, only now you can fly to it.
  leave(from) {
    const ctx = this.ctx, G = ctx.G(), p = G.player, F = ctx.flags(), from0 = this.op;
    const yaw = p.yaw, pitch = p.pitch, vx = p.vel.x, vz = p.vel.z, h = Math.hypot(vx, vz), hk = h > 60 ? 60 / h : 1;
    const up = Math.max(from === 'earth' ? 14 : 22, Math.min(80, p.vel.y * 1.2));
    let pos;
    if (from === 'earth') pos = new THREE.Vector3(0, 0, 0); // (Earth's top: the middle of the system)
    else {
      const P = PLANETS[from]; pos = P.c.clone();
      if (P.ring) pos.addScaledVector(RING.n, RING.n.y > 0 ? 62 : -62); // the ring: just above its flat face
      else pos.y += P.r + 62;
    }
    if (!ctx.switchDim('space', pos)) return;
    p.yaw = yaw; p.pitch = pitch; p.vel.set(vx * hk, up, vz * hk);
    if (from === 'earth') {
      if (!F.space) { F.space = true; setTimeout(() => ctx.toast('You made it to SPACE.  W to fly · S to brake · sprint or double-tap W to boost'), 400); setTimeout(() => ctx.toast(`${DIM_NAMES.moon}, Earth's moon, is out there. Follow the marker!`), 4200); }
      else ctx.toast('Space! Earth is right below you.');
      ctx.questSound(true);
    } else ctx.toast(`Leaving ${PLANETS[from].name}. It's right below you. Earth is the big blue one.`);
    this.seq = { kind: 'out', t: 0, from: Math.max(0.6, from0) };
  }
}
function ease(t) { return t * t * (3 - 2 * t); }
