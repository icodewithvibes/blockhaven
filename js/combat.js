// Combat feel: lock-on (Tab / middle click), dodge (double-tap A / S / D, or Alt) with invincibility frames,
// perfect dodges that slow the world down and set up a counter, and hit-stop on heavy blows.
import * as THREE from '../vendor/three.module.min.js';
import { playTone } from './audio.js';

const DODGE_T = 0.32, IFRAME_T = 0.3, PERFECT_T = 0.2, DODGE_CD = 0.42;
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x));

export class Combat {
  // ctx: { player(), playing(), camMode(), eye(out), world(), mobsNear(x,y,z,r), camera, model, afterImages, color(),
  //        fx, shake(a), fovKick(a), toast(t), overlay(name, on) }
  constructor(ctx) {
    this.ctx = ctx; this.target = null; this.losT = 0;
    this.dodgeT = 0; this.dodgeAge = 9; this.cd = 0; this.airUsed = false; this.dir = new THREE.Vector3(); this.speed0 = 17; this.kind = 'roll';
    this.slowT = 0; this.stopT = 0; this.counterT = 0; this.perfectCd = 0; this.ghostT = 0; this.roll = 0; this.lastStop = 0; this.shoulder = 0;
    this.v = new THREE.Vector3(); this.pv = new THREE.Vector3(); this.lk = new THREE.Vector3(); this.c = new THREE.Vector3(); this.e = new THREE.Vector3(); this.d = new THREE.Vector3();
    // The lock-on marker: spinning brackets on the target, with its name and health.
    const st = document.createElement('style');
    st.textContent = `
      #lockOn { position: fixed; left: 0; top: 0; z-index: 6; pointer-events: none; transform: translate(-50%, -50%); display: none; text-align: center; }
      #lockOn .lk { width: 46px; height: 46px; margin: 0 auto; position: relative; animation: lkspin 2.4s linear infinite; }
      #lockOn .lk i { position: absolute; width: 13px; height: 13px; border: 3px solid #ff4d4d; filter: drop-shadow(0 0 3px #000); }
      #lockOn .lk i:nth-child(1) { left: 0; top: 0; border-right: 0; border-bottom: 0; } #lockOn .lk i:nth-child(2) { right: 0; top: 0; border-left: 0; border-bottom: 0; }
      #lockOn .lk i:nth-child(3) { left: 0; bottom: 0; border-right: 0; border-top: 0; } #lockOn .lk i:nth-child(4) { right: 0; bottom: 0; border-left: 0; border-top: 0; }
      #lockOn .lk b { position: absolute; left: 50%; top: 50%; width: 6px; height: 6px; margin: -3px; background: #ff4d4d; transform: rotate(45deg); box-shadow: 0 0 6px #ff4d4d; }
      #lockOn.pop .lk { animation: lkpop .25s ease-out, lkspin 2.4s linear infinite; }
      #lockOn .ln { margin-top: 4px; font: 600 12px system-ui, sans-serif; color: #fff; text-shadow: 0 1px 2px #000, 0 0 3px #000; white-space: nowrap; }
      #lockOn .lh { width: 70px; height: 5px; margin: 3px auto 0; background: rgba(0,0,0,.6); border: 1px solid rgba(0,0,0,.8); }
      #lockOn .lh i { display: block; height: 100%; background: linear-gradient(#ff7a6b, #d9302c); transition: width .15s; }
      @keyframes lkspin { to { transform: rotate(360deg); } }
      @keyframes lkpop { from { transform: scale(2.2); opacity: 0; } }
      #dodgeHint { position: fixed; left: 50%; top: 38%; transform: translate(-50%, -50%); z-index: 7; pointer-events: none; font: 800 30px system-ui, sans-serif;
        color: #e9ddff; letter-spacing: 2px; text-shadow: 0 0 12px #8a5cff, 0 2px 3px #000; opacity: 0; transition: opacity .25s; }`;
    document.head.appendChild(st);
    this.el = document.createElement('div'); this.el.id = 'lockOn';
    this.el.innerHTML = '<div class="lk"><i></i><i></i><i></i><i></i><b></b></div><div class="ln"></div><div class="lh"><i></i></div>';
    this.elName = this.el.querySelector('.ln'); this.elHp = this.el.querySelector('.lh i'); this.elHpBox = this.el.querySelector('.lh');
    this.hint = document.createElement('div'); this.hint.id = 'dodgeHint';
    document.body.append(this.el, this.hint);
  }

  // ---------- lock-on ----------
  alive(m) { return m && (m.deadT === undefined || m.deadT < 0) && !(m.hp !== undefined && m.hp <= 0) && !m.dead; }
  centre(m, out) { return out.set(m.pos.x, m.pos.y + (m.h || 1.6) * 0.55, m.pos.z); }
  nameOf(m) { return m.name || (m.info && m.info.name) || (m.type ? m.type.replace(/^\w/, c => c.toUpperCase()).replace(/_/g, ' ') : 'Target'); }
  // Can you see it? Its middle or the top of it, so a target half behind a ledge still counts.
  visible(m) {
    const w = this.ctx.world(); if (!w) return true;
    const e = this.ctx.eye(this.e);
    for (const f of [0.55, 0.92]) {
      const c = this.c.set(m.pos.x, m.pos.y + (m.h || 1.6) * f, m.pos.z), d = this.d.subVectors(c, e), L = d.length();
      if (L < 0.5) return true; d.multiplyScalar(1 / L);
      const h = w.raycast(e, d, L); if (!h || h.t > L - 0.7) return true;
    }
    return false;
  }
  // Best targets first: close to where you're looking, then near you. Villagers are never picked.
  candidates() {
    const p = this.ctx.player(), e = this.ctx.eye(this.e), look = this.look(this.lk);
    const out = [];
    for (const m of this.ctx.mobsNear(e.x, e.y, e.z, 30)) {
      if (!this.alive(m) || (m.info && m.info.npc) || m === this.ctx.riding?.()) continue;
      const c = this.centre(m, this.c), dx = c.x - e.x, dy = c.y - e.y, dz = c.z - e.z, L = Math.hypot(dx, dy, dz) || 1;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * look.x + dy * look.y + dz * look.z) / L)));
      if (ang > 1.25 && L > 8) continue;
      if (L > 6 && !this.visible(m)) continue;
      const hostile = m.isBoss || m.isPlayer || (m.info && m.info.hostile) || m.ufoCrew ? 0 : 0.35;
      out.push({ m, s: ang * 1.6 + L / 30 + hostile });
    }
    out.sort((a, b) => a.s - b.s);
    void p;
    return out.map(o => o.m);
  }
  look(out) { const p = this.ctx.player(), cp = Math.cos(p.pitch); return out.set(-Math.sin(p.yaw) * cp, Math.sin(p.pitch), -Math.cos(p.yaw) * cp); }
  // Tab: lock on, then cycle; with nothing else to pick it lets go.
  cycle() {
    const list = this.candidates();
    if (!this.target) { if (list.length) this.lock(list[0]); else this.ctx.toast('Nothing to lock on to'); return; }
    const i = list.indexOf(this.target), next = list.filter(m => m !== this.target)[i < 0 ? 0 : i % Math.max(1, list.length - 1)];
    if (next) this.lock(next); else this.unlock();
  }
  toggle() { if (this.target) this.unlock(); else this.cycle(); }
  lock(m) {
    this.target = m; this.losT = 0;
    this.el.classList.remove('pop'); void this.el.offsetWidth; this.el.classList.add('pop');
    this.elName.textContent = this.nameOf(m);
    playTone(880, 0.06, 'square', 0.04); setTimeout(() => playTone(1320, 0.08, 'square', 0.035), 60);
  }
  unlock() { if (!this.target) return; this.target = null; this.el.style.display = 'none'; playTone(520, 0.07, 'triangle', 0.035); }

  // ---------- dodge ----------
  // fwd/strafe: the direction pressed (camera-relative). Nothing pressed = a quick backstep.
  dodge(fwd, strafe) {
    const c = this.ctx, p = c.player();
    if (!c.playing() || this.cd > 0 || this.dodgeT > 0 || p.inWater || p.onWall || p.sizeMul > 1.5) return false;
    if (!p.onGround && !p.flying) { if (this.airUsed) return false; this.airUsed = true; }
    if (!fwd && !strafe) fwd = -1;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw);
    this.dir.set(fx * fwd + rx * strafe, 0, fz * fwd + rz * strafe).normalize();
    this.kind = Math.abs(fwd) >= Math.abs(strafe) ? (fwd > 0 ? 'roll' : 'backflip') : strafe > 0 ? 'sidestep' : 'sidestep2';
    if (!p.onGround && !p.flying) this.kind = 'airdash';
    this.speed0 = 26 * (p.runSpeed ? 1.3 : 1);
    this.dodgeT = DODGE_T; this.dodgeAge = 0; this.ghostT = 0;
    p.dodgeT = DODGE_T; p.dodgeV = this.v.set(this.dir.x * this.speed0, 0, this.dir.z * this.speed0);
    if (p.onGround && this.kind !== 'roll') p.vel.y = Math.max(p.vel.y, this.kind === 'backflip' ? 6.5 : 3.2);
    if (this.kind === 'airdash') p.vel.y = Math.max(p.vel.y, 2);
    p.sprint = false;
    c.fovKick(this.kind === 'roll' ? 6 : 4);
    playTone(380, 0.12, 'sine', 0.05); playTone(190, 0.16, 'triangle', 0.035);
    if (p.onGround && c.fx) for (let i = 0; i < 10; i++) c.fx.emit({ x: p.pos.x + (Math.random() - 0.5) * 0.6, y: p.pos.y + 0.1, z: p.pos.z + (Math.random() - 0.5) * 0.6, vx: -this.dir.x * 2 + (Math.random() - 0.5) * 2, vy: 0.6 + Math.random(), vz: -this.dir.z * 2 + (Math.random() - 0.5) * 2, life: 0.5 + Math.random() * 0.3, color: [0.62, 0.58, 0.52], grav: 2, drag: 3, glow: false });
    return true;
  }
  dodging() { return this.dodgeT > 0; }
  pose() { if (this.dodgeT <= 0) return null; return this.kind; }
  // Called with every hit you take. True = it missed (you were mid-dodge).
  absorb(n, from) {
    if (this.dodgeAge >= IFRAME_T) return false;
    if (n > 0 && this.dodgeAge < PERFECT_T && this.perfectCd <= 0) this.perfect(from);
    return true;
  }
  // Dodged right as it landed: the world slows to a crawl for a moment and your next hit counters.
  perfect() {
    const c = this.ctx;
    this.perfectCd = 2.5; this.slowT = 1.6; this.counterT = 2.2;
    c.overlay('witch', true); c.fovKick(10);
    this.hint.textContent = 'PERFECT DODGE'; this.hint.style.opacity = 1; clearTimeout(this.hintTO); this.hintTO = setTimeout(() => (this.hint.style.opacity = 0), 900);
    playTone(1200, 0.25, 'sine', 0.06); playTone(600, 0.6, 'sine', 0.05); playTone(150, 0.9, 'sine', 0.06);
    if (c.camMode() !== 0 && c.afterImages) for (let i = 0; i < 3; i++) c.afterImages.spawn(c.model, [0.65, 0.45, 1]);
  }
  // Melee damage multiplier: a counter after a perfect dodge hits twice as hard.
  counter() {
    if (this.counterT <= 0) return 1;
    this.counterT = 0; this.hitstop(0.14); this.ctx.shake(0.5);
    this.hint.textContent = 'COUNTER!'; this.hint.style.opacity = 1; clearTimeout(this.hintTO); this.hintTO = setTimeout(() => (this.hint.style.opacity = 0), 700);
    playTone(90, 0.3, 'sawtooth', 0.12); playTone(1500, 0.1, 'square', 0.05);
    return 2;
  }
  // A heavy blow freezes the world for a few frames so it lands with weight.
  hitstop(t) { const now = performance.now(); if (now - this.lastStop < 180 && t < 0.1) return; this.lastStop = now; this.stopT = Math.max(this.stopT, t); }
  // Time scale for everything except you: hit-stop, then perfect-dodge slow motion easing back.
  get scale() {
    if (this.stopT > 0) return 0.04;
    if (this.slowT > 0) return this.slowT > 0.4 ? 0.3 : 0.3 + (1 - this.slowT / 0.4) * 0.7;
    return 1;
  }

  // Before the player moves: drive the dodge, steer the camera onto the target.
  update(dt) {
    const c = this.ctx, p = c.player();
    this.cd = Math.max(0, this.cd - dt); this.perfectCd = Math.max(0, this.perfectCd - dt); this.counterT = Math.max(0, this.counterT - dt);
    this.stopT = Math.max(0, this.stopT - dt);
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) c.overlay('witch', false); }
    if (p.onGround || p.flying) this.airUsed = false;
    // Dodge: fast out, easing off; afterimages trail it in third person.
    if (this.dodgeT > 0) {
      this.dodgeT -= dt; this.dodgeAge += dt;
      const k = Math.min(1, this.dodgeAge / DODGE_T), sp = this.speed0 * (1 - k) * (1 - k) + 6 * (1 - k);
      p.dodgeT = this.dodgeT; p.dodgeV.set(this.dir.x * sp, 0, this.dir.z * sp);
      if (this.dodgeT <= 0) { this.cd = DODGE_CD; p.dodgeT = 0; }
      this.ghostT -= dt;
      if (this.ghostT <= 0 && c.camMode() !== 0 && c.afterImages) { this.ghostT = 0.05; c.afterImages.spawn(c.model, c.color()); }
    } else this.dodgeAge += dt;
    // A little camera roll into side dodges (first person feels it too).
    const rollT = this.dodgeT > 0 ? (this.kind === 'sidestep' ? -0.06 : this.kind === 'sidestep2' ? 0.06 : 0) * Math.sin(Math.min(1, this.dodgeAge / DODGE_T) * Math.PI) : 0;
    this.roll += (rollT - this.roll) * Math.min(1, dt * 18);
    // Locked on in third person, the camera eases over your right shoulder so you never block the target.
    this.shoulder += ((this.target ? 1 : 0) - this.shoulder) * Math.min(1, dt * 5);
    // Lock-on: keep the target valid and ease the view onto it.
    const t = this.target;
    if (t) {
      const e = c.eye(this.e), ctr = this.centre(t, this.c), dx = ctr.x - e.x, dy = ctr.y - e.y, dz = ctr.z - e.z, L = Math.hypot(dx, dy, dz);
      if (!this.alive(t) || L > 42 || !c.playing()) { const next = this.alive(t) ? null : this.candidates()[0]; this.unlock(); if (next && L < 30) this.lock(next); return; }
      this.losT = L < 6 || this.visible(t) ? 0 : this.losT + dt; if (this.losT > 2.5) { this.unlock(); return; }
      const yawT = Math.atan2(-dx, -dz), pitchT = Math.atan2(dy, Math.hypot(dx, dz)), r = 1 - Math.exp(-dt * 10);
      p.yaw += wrap(yawT - p.yaw) * r;
      p.pitch += (Math.max(-1.45, Math.min(1.45, pitchT)) - p.pitch) * r;
    }
  }
  // After the camera is placed: the marker over the target.
  draw() {
    const t = this.target; if (!t) return;
    const v = this.centre(t, this.pv).project(this.ctx.camera);
    if (v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) { this.el.style.display = 'none'; return; }
    this.el.style.display = 'block';
    this.el.style.left = ((v.x * 0.5 + 0.5) * innerWidth) + 'px'; this.el.style.top = ((-v.y * 0.5 + 0.5) * innerHeight) + 'px';
    const max = t.maxHp || (t.info && t.info.hp) || 0, hp = t.hp;
    if (max && hp !== undefined) { this.elHpBox.style.display = ''; const w = Math.max(0, Math.min(100, hp / max * 100)).toFixed(0) + '%'; if (this.elHp.style.width !== w) this.elHp.style.width = w; }
    else this.elHpBox.style.display = 'none';
  }
}
