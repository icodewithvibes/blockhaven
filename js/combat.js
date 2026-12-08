// Combat feel: lock-on (Tab / middle click), dodge (double-tap A / S / D) with invincibility frames,
// perfect dodges that slow the world down and set up a counter, hit-stop on heavy blows,
// a homing rush (double-tap W while locked on) that closes the gap and lands a strike,
// ragdoll tumbles when you're launched by a big hit, and health bars over whatever you're fighting.
// Works on the ground, in the air and in space (no ground there: the moves push you directly).
import * as THREE from '../vendor/three.module.min.js';
import { playTone } from './audio.js';

const DODGE_T = 0.32, IFRAME_T = 0.3, PERFECT_T = 0.2, DODGE_CD = 0.42;
const ATK_T = { jab: 0.3, hook: 0.34, upper: 0.44, kick: 0.48, hammer: 0.5, superpunch: 0.4, sknee: 0.36, spinkick: 0.45, flipkick: 0.46, axe: 0.5, palms: 0.34 }, LUNGE_T = 0.13;
// How each kind of hero fights. g: ground combo [1, 2, finisher, other finisher]; a: in the air [1, 2, finisher].
const STYLE = {
  brawler: { g: ['jab', 'hook', 'hammer', 'upper'], a: ['superpunch', 'hook', 'hammer'] },        // big hitters: haymakers and double-fist smashes
  flier: { g: ['jab', 'hook', 'upper', 'kick'], a: ['superpunch', 'sknee', 'hammer'] },          // flying bricks: fist-first through the air
  martial: { g: ['jab', 'kick', 'spinkick', 'upper'], a: ['flipkick', 'spinkick', 'axe'] },      // trained fighters: kicks and spinning blows
  acrobat: { g: ['jab', 'flipkick', 'kick', 'upper'], a: ['flipkick', 'spinkick', 'axe'] },      // agile: flips and somersault kicks
  caster: { g: ['palms', 'hook', 'palms', 'upper'], a: ['palms', 'sknee', 'palms'] },                // energy users: open-palm blasts
  base: { g: ['jab', 'hook', 'upper', 'kick'], a: ['superpunch', 'spinkick', 'axe'] },
};
const KIT_STYLE = { hulk: 'brawler', onepunch: 'brawler', sizeshift: 'brawler', ofa: 'brawler', kryptonian: 'flier', armor: 'flier', thunder: 'flier', saiyan: 'flier',
  captain: 'martial', panther: 'martial', amazon: 'martial', ninja: 'martial', slayer: 'martial', claws: 'martial', soulreaper: 'martial', ocean: 'martial',
  spider: 'acrobat', speedster: 'acrobat', rubber: 'acrobat', teleporter: 'acrobat', gadgets: 'acrobat',
  mystic: 'caster', storm: 'caster', pyro: 'caster', cryo: 'caster', lantern: 'caster', cosmic: 'caster', surfer: 'caster', limitless: 'caster', hellfire: 'caster' };
const RUSH_RANGE = 34, RUSH_SPEED = 58, RUSH_MAX_T = 0.75, RUSH_CD = 0.7, RUSH_STOP = 1.9;
const LAUNCH_KNOCK = 13;               // a blow this hard sends you tumbling
const STAGGER_KNOCK = 6;               // this hard knocks you back a step; anything less is a flinch
const POISE = 22, POISE_REGEN = 10;    // a flurry of smaller blows adding up to this also sends you flying
const BARS = 6;                        // floating health bars over things you've hit
const wrap = x => Math.atan2(Math.sin(x), Math.cos(x));

export class Combat {
  // ctx: { player(), playing(), camMode(), eye(out), world(), mobsNear(x,y,z,r), camera, model, afterImages, color(),
  //        fx, shake(a), fovKick(a), toast(t), overlay(name, on), strike(target, mul), space() }
  constructor(ctx) {
    this.ctx = ctx; this.target = null; this.losT = 0;
    this.dodgeT = 0; this.dodgeAge = 9; this.cd = 0; this.airUsed = false; this.dir = new THREE.Vector3(); this.speed0 = 17; this.kind = 'roll';
    this.slowT = 0; this.stopT = 0; this.counterT = 0; this.perfectCd = 0; this.ghostT = 0; this.roll = 0; this.lastStop = 0; this.shoulder = 0;
    this.rushT = 0; this.rushTgt = null; this.rushCd = 0; this.rushHitT = 0; this.rushBest = 1e9; this.rushStall = 0; this.rushDir = new THREE.Vector3();
    this.rag = null; // { phase: 'air' | 'down' | 'up', t, sg, tech }
    this.poise = 0; this.reactT = 0; this.reactAge = 0; this.reactKind = null; this.reactSg = 1; this.pushV = new THREE.Vector3(); this.pv2 = new THREE.Vector3();
    this.aim = new THREE.Vector3(); this.aimOk = false; // lock-on aim point, smoothed so a bobbing target doesn't shake the view
    this.turn = null; this.soft = null; this.softT = 0;
    this.atkT = 0; this.atkKind = null; this.lungeT = 0; this.lungeV = new THREE.Vector3(); this.lv = new THREE.Vector3(); // aim-assist turn in progress; last thing you hit (assist sticks to it)
    this.bars = []; this.hits = new Map(); // target -> { t: seconds since hit, lag: shown fraction }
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
      #lockOn .lh, .hpf .lh { position: relative; width: 96px; height: 8px; margin: 3px auto 0; background: rgba(0,0,0,.6); border: 1px solid rgba(0,0,0,.85); border-radius: 2px; overflow: hidden; box-shadow: 0 0 4px #0008; }
      #lockOn .lh i, .hpf .lh i { position: absolute; left: 0; top: 0; bottom: 0; display: block; }
      .lh .lag { background: #fff3c4; } .lh .hp { background: linear-gradient(#7dff8a, #2fb24a); transition: width .12s; }
      .lh.mid .hp { background: linear-gradient(#ffe27a, #e0a21c); } .lh.low .hp { background: linear-gradient(#ff7a6b, #d9302c); animation: hplow .5s ease-in-out infinite alternate; }
      .lh.boss { width: 150px; height: 10px; }
      .lh u { position: absolute; top: 0; bottom: 0; width: 1px; background: rgba(0,0,0,.45); }
      #lockOn .hn, .hpf .hn { font: 700 10px system-ui, sans-serif; color: #fff; text-shadow: 0 1px 2px #000; margin-top: 1px; }
      .hpf { position: fixed; left: 0; top: 0; z-index: 5; pointer-events: none; transform: translate(-50%, -100%); text-align: center; display: none; transition: opacity .3s; }
      .hpf .lh { width: 64px; height: 6px; }
      @keyframes hplow { to { filter: brightness(1.6); } }
      @keyframes lkspin { to { transform: rotate(360deg); } }
      @keyframes lkpop { from { transform: scale(2.2); opacity: 0; } }
      #dodgeHint { position: fixed; left: 50%; top: 38%; transform: translate(-50%, -50%); z-index: 7; pointer-events: none; font: 800 30px system-ui, sans-serif;
        color: #e9ddff; letter-spacing: 2px; text-shadow: 0 0 12px #8a5cff, 0 2px 3px #000; opacity: 0; transition: opacity .25s; }`;
    document.head.appendChild(st);
    this.el = document.createElement('div'); this.el.id = 'lockOn';
    this.el.innerHTML = '<div class="lk"><i></i><i></i><i></i><i></i><b></b></div><div class="ln"></div>' + Combat.barHtml() + '<div class="hn"></div>';
    this.elName = this.el.querySelector('.ln'); this.elBar = this.bar(this.el);
    for (let i = 0; i < BARS; i++) { const d = document.createElement('div'); d.className = 'hpf'; d.innerHTML = Combat.barHtml(); document.body.appendChild(d); this.bars.push({ el: d, b: this.bar(d), m: null }); }
    this.hint = document.createElement('div'); this.hint.id = 'dodgeHint';
    document.body.append(this.el, this.hint);
  }

  // ---------- health bars ----------
  static barHtml() { return '<div class="lh"><i class="lag"></i><i class="hp"></i><u style="left:25%"></u><u style="left:50%"></u><u style="left:75%"></u></div>'; }
  bar(root) { return { box: root.querySelector('.lh'), hp: root.querySelector('.hp'), lag: root.querySelector('.lag'), num: root.querySelector('.hn'), w: -1, lw: -1, cls: '', txt: '' }; }
  // [hp, max] for anything you can fight: animals, bosses, other players (their shared PvP health).
  health(m) {
    if (m.isPlayer) { const a = m.r && m.r.ar; return a ? [Math.max(0, +a.hp || 0), 20] : null; }
    const max = m.maxHp || (m.info && m.info.hp) || 0;
    return max && m.hp !== undefined ? [Math.max(0, m.hp), max] : null;
  }
  // Fill (snaps down), a pale "lag" chunk that drains after a beat, colour by how hurt it is.
  paint(b, st, h, dt, big) {
    const f = Math.max(0, Math.min(1, h[0] / h[1]));
    if (st.lag === undefined || f > st.lag) st.lag = f;
    st.hold = f < st.f0 ? 0.45 : Math.max(0, (st.hold || 0) - dt); st.f0 = f;
    if (st.hold <= 0) st.lag += (f - st.lag) * Math.min(1, dt * 4);
    const w = Math.round(f * 1000) / 10, lw = Math.round(st.lag * 1000) / 10;
    if (w !== b.w) { b.w = w; b.hp.style.width = w + '%'; }
    if (lw !== b.lw) { b.lw = lw; b.lag.style.width = lw + '%'; }
    const cls = 'lh' + (f <= 0.25 ? ' low' : f <= 0.5 ? ' mid' : '') + (big ? ' boss' : '');
    if (cls !== b.cls) { b.cls = cls; b.box.className = cls; }
    if (b.num) { const t = Math.ceil(h[0]) + ' / ' + h[1]; if (t !== b.txt) { b.txt = t; b.num.textContent = t; } }
  }
  // Anything you hit gets a floating bar for a few seconds.
  noteHit(m) { if (m && !m.isPlayer) this.hits.set(m, Object.assign(this.hits.get(m) || {}, { t: 0 })); }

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
    this.target = m; this.losT = 0; this.tip();
    this.el.classList.remove('pop'); void this.el.offsetWidth; this.el.classList.add('pop');
    this.elName.textContent = this.nameOf(m);
    playTone(880, 0.06, 'square', 0.04); setTimeout(() => playTone(1320, 0.08, 'square', 0.035), 60);
  }
  unlock() { if (!this.target) return; this.target = null; this.aimOk = false; this.el.style.display = 'none'; playTone(520, 0.07, 'triangle', 0.035); }

  // ---------- dodge ----------
  // fwd/strafe: the direction pressed (camera-relative). Nothing pressed = a quick backstep.
  dodge(fwd, strafe) {
    const c = this.ctx, p = c.player();
    if (!c.playing() || this.cd > 0 || this.dodgeT > 0 || this.rushT > 0 || this.rag || p.inWater || p.onWall || p.sizeMul > 1.5) return false;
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
  dodging() { return this.dodgeT > 0 || this.rushT > 0; }
  pose() {
    if (this.rag) return (this.rag.phase === 'air' ? 'ragdoll' : this.rag.phase === 'down' ? (this.rag.ko ? 'ko' : 'downed') : this.rag.tech ? 'tech' : 'getup') + (this.rag.sg < 0 ? '2' : '');
    if (this.reactT > 0 && this.dodgeT <= 0 && this.rushT <= 0) return this.reactKind + (this.reactSg < 0 ? '2' : '');
    if (this.rushT > 0) return 'rush';
    if (this.rushHitT > 0) return 'rushhit';
    if (this.atkT > 0 && this.dodgeT <= 0) return this.atkKind;
    if (this.dodgeT <= 0) return null; return this.kind;
  }
  // Recover: tap jump or dash while tumbling or lying there to flip back onto your feet. True = it was used.
  tech() {
    const r = this.rag, c = this.ctx, p = c.player();
    if (!r || r.ko || r.phase === 'up' || r.t < (r.phase === 'air' ? 0.16 : 0.06)) return false; // knocked out cold: no getting up
    r.phase = 'up'; r.t = 0; r.tech = true;
    if (!p.onGround) { p.vel.x *= 0.3; p.vel.z *= 0.3; p.vel.y = Math.max(p.vel.y * 0.3, 4.5); }
    p.ballistic = false;
    if (c.fx) { const q = p.pos; c.fx.ring(q.x, q.y + 0.9, q.z, [1, 1, 1], 1.6, 0.22); }
    playTone(520, 0.08, 'triangle', 0.05); playTone(780, 0.1, 'sine', 0.04);
    return true;
  }
  // While tumbling or lying there you can't steer.
  helpless() { return !!this.rag && this.rag.phase !== 'up'; }

  // ---------- aim assist, combos, instant dash ----------
  // What a punch should hit when the crosshair is near a target but not right on it: the locked target if
  // it's in reach, otherwise the best enemy or player in a cone in front of you. Villagers are never picked.
  assist(reach = 5.2) {
    const e = this.ctx.eye(this.e), look = this.look(this.lk), t = this.target;
    if (t && this.alive(t) && this.centre(t, this.c).distanceTo(e) < reach + 0.8) return t;
    // Keep punching what you were just fighting, even if the crosshair drifted off it.
    const s = this.soft; if (s && this.softT > 0 && this.alive(s) && this.centre(s, this.c).distanceTo(e) < reach + 0.4) return s;
    let best = null, bs = 1e9;
    for (const m of this.ctx.mobsNear(e.x, e.y, e.z, reach + 1)) {
      if (!this.alive(m) || (m.info && m.info.npc) || m === this.ctx.riding?.()) continue;
      const c = this.centre(m, this.c), dx = c.x - e.x, dy = c.y - e.y, dz = c.z - e.z, L = Math.hypot(dx, dy, dz) || 1;
      if (L > reach + 0.6) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * look.x + dy * look.y + dz * look.z) / L)));
      if (ang > (L < 2 ? 1.0 : 0.6)) continue;
      const s = ang * 2 + L / reach - (m.isPlayer || m.isBoss || (m.info && m.info.hostile) ? 0.3 : 0);
      if (s < bs) { bs = s; best = m; }
    }
    return best;
  }
  // What a power should aim at: your lock-on, the enemy you're already fighting (if it's roughly ahead), or
  // the best target near the crosshair (a wider cone up close). Must be in range and in sight.
  pick(range = 60, cone = 0.26) {
    const e = this.ctx.eye(this.e), look = this.look(this.lk);
    const angOf = m => { const c = this.centre(m, this.c), dx = c.x - e.x, dy = c.y - e.y, dz = c.z - e.z, L = Math.hypot(dx, dy, dz) || 1; return [Math.acos(Math.max(-1, Math.min(1, (dx * look.x + dy * look.y + dz * look.z) / L))), L]; };
    const t = this.target; if (t && this.alive(t) && angOf(t)[1] < range && this.visible(t)) return t;
    const s = this.soft; if (s && this.softT > 0 && this.alive(s)) { const [a, L] = angOf(s); if (a < 0.6 && L < range && this.visible(s)) return s; }
    let best = null, bs = 1e9;
    for (const m of this.ctx.mobsNear(e.x, e.y, e.z, range)) {
      if (!this.alive(m) || (m.info && m.info.npc) || m === this.ctx.riding?.()) continue;
      const [a, L] = angOf(m); if (L > range || a > cone + (L < 10 ? 0.3 * (1 - L / 10) : 0)) continue;
      const sc = a * 2 + L / range - (m.isPlayer || m.isBoss || (m.info && m.info.hostile) ? 0.15 : 0);
      if (sc < bs && this.visible(m)) { bs = sc; best = m; }
    }
    return best;
  }
  // ---------- melee moves ----------
  // Each punch of the combo is its own move: 1 jab, 2 left hook, 3 finisher (uppercut, then spinning kick next
  // time). The body steps into it: toward the target, closing the gap to arm's length, or a half step forward.
  attack(step, m) {
    const c = this.ctx, p = c.player(); if (!p) return;
    const S = STYLE[KIT_STYLE[c.kit ? c.kit() : ''] || 'base'], air = !p.onGround && !p.inWater;
    const K = air ? S.a[step - 1] : step === 3 ? S.g[(this.finAlt = !this.finAlt) ? 2 : 3] : S.g[step - 1];
    this.atkKind = K; this.atkT = ATK_T[K]; this.atkAir = air; this.reactT = 0;
    if (p.inWater || this.rag || this.dodgeT > 0 || this.rushT > 0 || p.onWall) return;
    // In the air every blow carries you at the target, up or down, and you hang there while you fight.
    if (air && m && this.alive(m)) {
      const q = this.centre(m, this.c), dy = q.y - (p.pos.y + 1.1), x = m.pos.x - p.pos.x, z = m.pos.z - p.pos.z, L = Math.hypot(x, z) || 1;
      const go = Math.max(0, Math.min(K === 'superpunch' ? 4.5 : 3.2, L - 1.2));
      this.lungeT = LUNGE_T * 1.3; this.lungeV.set(x / L, 0, z / L).multiplyScalar(go * 2 / (LUNGE_T * 1.3));
      p.vel.y = Math.max(-9, Math.min(9, dy * 6));
      if (c.fx && go > 1) { const q0 = p.pos; c.fx.ring(q0.x, q0.y + 1, q0.z, c.color(), 1.2, 0.2); }
      return;
    }
    if (air) { const fx0 = -Math.sin(p.yaw), fz0 = -Math.cos(p.yaw); this.lungeT = LUNGE_T; this.lungeV.set(fx0, 0, fz0).multiplyScalar(1.2 * 2 / LUNGE_T); p.vel.y = Math.max(p.vel.y, 1.5); return; }
    let dx = -Math.sin(p.yaw), dz = -Math.cos(p.yaw), go = 0.45;
    if (m && this.alive(m)) { const x = m.pos.x - p.pos.x, z = m.pos.z - p.pos.z, L = Math.hypot(x, z) || 1; dx = x / L; dz = z / L; go = Math.max(0, Math.min(2.6, L - 1.3)); }
    if (step === 3) go += 0.35;
    if (go > 0.05) { this.lungeT = LUNGE_T; this.lungeV.set(dx, 0, dz).multiplyScalar(go * 2 / LUNGE_T); }
    if (K === 'upper' && p.onGround) p.vel.y = Math.max(p.vel.y, 4);
    if ((K === 'flipkick' || K === 'spinkick') && p.onGround) p.vel.y = Math.max(p.vel.y, K === 'flipkick' ? 5.5 : 3);
  }
  // Swing at an assisted target: the view snaps most of the way onto it so the hit reads.
  // Assisted punch: the view glides onto the target over ~0.15 s (no snap); first person turns less.
  face(m) { this.turn = { m, t: 0.15, k: this.ctx.camMode() === 0 ? 0.5 : 0.75 }; this.soft = m; this.softT = 3; }
  turnTick(dt, p) {
    const T = this.turn; T.t -= dt; if (T.t <= 0 || !this.alive(T.m)) { this.turn = null; return; }
    const e = this.ctx.eye(this.e), c = this.centre(T.m, this.c), dx = c.x - e.x, dy = c.y - e.y, dz = c.z - e.z, r = 1 - Math.exp(-dt * 22 * T.k);
    p.yaw += wrap(Math.atan2(-dx, -dz) - p.yaw) * r;
    p.pitch += (Math.max(-1.2, Math.min(1.2, Math.atan2(dy, Math.hypot(dx, dz)))) - p.pitch) * r * 0.6;
  }
  // Punch combo: hits within 0.8 s chain 1 -> 2 -> 3; the third is a finisher.
  combo() { const now = performance.now(); this.comboN = now - (this.comboAt || 0) < 800 ? (this.comboN || 0) % 3 + 1 : 1; this.comboAt = now; return this.comboN; }
  // Impact effects for a punch that landed (step 3 = finisher: shockwave, bigger shake, launch).
  // The first fight shows the controls once.
  tip() { try { if (localStorage.getItem('bh_fightTip')) return; localStorage.setItem('bh_fightTip', '1'); } catch (e) { return; } this.ctx.toast('Fighting: keep clicking for a 3-hit combo · Tab locks on · tap Shift or Alt (or the DASH button) to dash · double-tap A/S/D to dodge · tap Space while knocked down to recover'); }
  impact(m, step) {
    const c = this.ctx, fx = c.fx; this.soft = m; this.softT = 3; if (step === 1) this.tip(); if (!fx) return;
    const e = c.eye(this.e), q = this.centre(m, this.c), d = this.d.subVectors(q, e).normalize(), hit = q.clone().addScaledVector(d, -0.45);
    const col = c.color();
    fx.burst(hit.x, hit.y, hit.z, [[1, 1, 1], [1, 0.92, 0.6], col], 8 + step * 6, 3 + step * 2, { grav: 2, life: 0.25 });
    fx.shape(fx.ringGeo2, step === 3 ? col : [1, 1, 1], hit, { look: hit.clone().add(d), s0: [0.2, 0.2, 0.2], s1: [1.1 + step * 0.5, 1.1 + step * 0.5, 1.1 + step * 0.5], dur: 0.16 + step * 0.04, op: 0.85 });
    if (step === 3) {
      fx.shell(q.x, q.y, q.z, [1, 1, 1], 2.6, 0.22, 0.4);
      fx.shape(fx.ringGeo2, [1, 0.95, 0.8], q, { look: q.clone().add(d), s0: [0.6, 0.6, 0.6], s1: [4.2, 4.2, 4.2], dur: 0.35, op: 0.6, ease: 3 });
      for (let i = 0; i < 6; i++) { const a = Math.random() * 6.283, s = 0.6 + Math.random() * 0.5; const s0 = hit.clone().add({ x: Math.cos(a) * s, y: Math.sin(a) * s * 0.7, z: 0 }); fx.beam(s0, s0.clone().addScaledVector(d, 2.5 + Math.random() * 2), [1, 0.95, 0.8], 0.02, 0.12, false); }
      c.shake(0.22); c.fovKick(4);
      this.hint.textContent = 'x3 FINISHER'; this.hint.style.opacity = 1; clearTimeout(this.hintTO); this.hintTO = setTimeout(() => (this.hint.style.opacity = 0), 600);
      playTone(60, 0.35, 'sawtooth', 0.12); playTone(240, 0.1, 'square', 0.06);
    } else { c.shake(0.05 + step * 0.03); playTone(150 + step * 60, 0.08, 'square', 0.06); playTone(90, 0.12, 'triangle', 0.06); }
  }
  // Instant dash (tap Shift): locked on, it's the rush; otherwise a quick dash the way you're moving.
  dash(fwd, strafe) {
    if (this.rag) return this.tech();
    if (this.target && this.alive(this.target)) return this.rush();
    // Not locked on: dashing forward (or standing still) flies you to the enemy you're looking at.
    if (!(fwd < 0) && !strafe) { const t = this.dashTarget(); if (t && this.rushCd <= 0 && this.rush(t)) return true; }
    const ok = this.dodge(fwd || (strafe ? 0 : 1), strafe);
    if (ok) {
      const p = this.ctx.player(); this.speed0 *= 1.7; // a dash covers more ground than a dodge
      if (this.kind === 'roll') this.kind = p.onGround ? 'dash' : 'airdash';
      if (this.ctx.fx) { const q = p.pos; this.ctx.fx.ring(q.x, q.y + 0.1, q.z, this.ctx.color(), 1.8, 0.25); }
    }
    return ok;
  }

  // ---------- rush: dash straight at your target and hit it ----------
  // The enemy straight ahead of where you are looking, near enough to rush.
  dashTarget() {
    const e = this.ctx.eye(this.e), look = this.look(this.lk);
    for (const m of this.candidates()) {
      const ctr = this.centre(m, this.c), dx = ctr.x - e.x, dy = ctr.y - e.y, dz = ctr.z - e.z, L = Math.hypot(dx, dy, dz) || 1;
      if (L > RUSH_RANGE) continue;
      if ((dx * look.x + dy * look.y + dz * look.z) / L > (L < 6 ? 0.5 : 0.82)) return m;
    }
    return null;
  }
  rush(pick) {
    const c = this.ctx, p = c.player();
    if (!c.playing() || this.rushCd > 0 || this.rushT > 0 || this.rag || p.inWater) return false;
    const t = pick || this.target || this.candidates()[0];
    if (!t || !this.alive(t)) { c.toast('Lock on (Tab) to rush a target'); return false; }
    const e = this.centre(t, this.c), L = Math.hypot(e.x - p.pos.x, e.y - p.pos.y - 0.9, e.z - p.pos.z);
    if (L > RUSH_RANGE) { c.toast('Too far to rush'); return false; }
    if (!this.target) this.lock(t);
    this.rushTgt = t; this.rushT = RUSH_MAX_T; this.rushBest = L; this.rushStall = 0; this.dodgeT = 0; p.dodgeT = 0;
    c.fovKick(14); c.shake(0.15);
    playTone(220, 0.18, 'sawtooth', 0.05); playTone(880, 0.12, 'sine', 0.04); setTimeout(() => playTone(1600, 0.08, 'sine', 0.03), 50);
    if (c.fx) { const q = p.pos; c.fx.ring(q.x, q.y + 0.1, q.z, c.color(), 2.2, 0.3); c.fx.burst(q.x, q.y + 0.9, q.z, [[1, 1, 1], c.color()], 14, 4, { grav: 0, life: 0.3 }); }
    return true;
  }
  rushTick(dt, p) {
    const c = this.ctx, t = this.rushTgt;
    this.rushT -= dt;
    if (!t || !this.alive(t)) { this.endRush(p, false); return; }
    const ctr = this.centre(t, this.c), d = this.rushDir.set(ctr.x - p.pos.x, ctr.y - p.pos.y - 0.9, ctr.z - p.pos.z), L = d.length();
    d.multiplyScalar(1 / Math.max(L, 1e-3));
    if (L < RUSH_STOP + 0.4) { this.endRush(p, true); return; }
    // Hit a wall or got stuck: stop short instead of grinding against it.
    if (L < this.rushBest - 0.3) { this.rushBest = L; this.rushStall = 0; } else if ((this.rushStall += dt) > 0.14) { this.endRush(p, false); return; }
    if (this.rushT <= 0) { this.endRush(p, L < 4.5); return; }
    const sp = Math.min(RUSH_SPEED, (L - RUSH_STOP) / dt * 0.9);
    p.yaw += wrap(Math.atan2(-d.x, -d.z) - p.yaw) * (1 - Math.exp(-dt * 18));
    if (c.space()) { p.pos.addScaledVector(d, sp * dt); p.vel.copy(d).multiplyScalar(sp * 0.25); }
    else { p.dodgeT = 0.05; p.dodgeV = this.v.set(d.x * sp, 0, d.z * sp); p.vel.y = d.y * sp + (p.flying ? 0 : 0.6); }
    this.ghostT -= dt;
    if (this.ghostT <= 0 && c.camMode() !== 0 && c.afterImages) { this.ghostT = 0.035; c.afterImages.spawn(c.model, c.color()); }
    if (c.fx) for (let i = 0; i < 2; i++) c.fx.emit({ x: p.pos.x + (Math.random() - 0.5) * 1.6 + d.x * 2, y: p.pos.y + 0.2 + Math.random() * 1.6, z: p.pos.z + (Math.random() - 0.5) * 1.6 + d.z * 2, vx: -d.x * 34, vy: -d.y * 34, vz: -d.z * 34, life: 0.12, color: [0.92, 0.95, 1], grav: 0, drag: 0, glow: true });
  }
  endRush(p, hit) {
    const c = this.ctx, t = this.rushTgt;
    this.rushT = 0; this.rushTgt = null; this.rushCd = RUSH_CD; p.dodgeT = 0;
    p.vel.multiplyScalar(0.15);
    if (!hit || !t) return;
    this.rushHitT = 0.36;
    c.strike(t, 1.5);
    this.hitstop(0.09); c.shake(0.35); c.fovKick(6);
    const q = this.centre(t, this.c);
    if (c.fx) {
      c.fx.shell(q.x, q.y, q.z, [1, 1, 1], 2.4, 0.2, 0.45);
      c.fx.shape(c.fx.ringGeo2, c.color(), q, { look: q.clone().sub(this.rushDir), s0: [0.5, 0.5, 0.5], s1: [3.6, 3.6, 3.6], dur: 0.3, op: 0.7 });
      c.fx.burst(q.x, q.y, q.z, [[1, 1, 1], [1, 0.9, 0.6]], 22, 7, { grav: 3, life: 0.35 });
    }
    playTone(70, 0.3, 'sawtooth', 0.12); playTone(160, 0.12, 'square', 0.07);
  }

  // ---------- getting hit ----------
  // Light blows make you flinch, medium ones knock you back a step on your feet; only a heavy blow, or a
  // flurry that breaks your poise, sends you flying. Handles the push itself.
  hit(from, knock) {
    const c = this.ctx, p = c.player(); if (!from || !(knock > 0) || !c.playing()) return;
    const x = p.pos.x - from.x, z = p.pos.z - from.z, l = Math.hypot(x, z) || 1, dx = x / l, dz = z / l;
    if (this.rag) { if (this.rag.phase === 'air') { p.vel.x += dx * knock * 0.2; p.vel.z += dz * knock * 0.2; } return; } // no juggling into the sky
    this.poise += knock;
    if ((knock >= LAUNCH_KNOCK || this.poise >= POISE) && p.sizeMul <= 1.5) {
      this.poise = 0; this.reactT = 0; this.launch(from, knock);
      const h = Math.min(13, knock * 0.55); p.vel.x += dx * h; p.vel.z += dz * h;
      p.vel.y = Math.max(p.vel.y, Math.min(7, 2.5 + knock * 0.22)); p.ballistic = true; return;
    }
    const big = knock >= STAGGER_KNOCK;
    this.reactKind = big ? 'stagger' : 'flinch'; this.reactT = big ? 0.42 : 0.24; this.reactAge = 0;
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); this.reactSg = -(dx * fx + dz * fz) >= 0 ? 1 : -1; // 1 = hit from the front
    this.pushV.set(dx, 0, dz).multiplyScalar(big ? 4 + knock * 0.55 : 2 + knock * 0.35);
    if (!p.onGround && !p.flying) p.vel.y = Math.max(p.vel.y, big ? 2.5 : 1);
    if (this.lungeT > 0) this.lungeT = 0;
    if (big) { c.shake(0.12); if (p.onGround && c.fx) for (let i = 0; i < 6; i++) c.fx.emit({ x: p.pos.x, y: p.pos.y + 0.05, z: p.pos.z, vx: -dx * 2 + (Math.random() - 0.5) * 2, vy: 0.5 + Math.random(), vz: -dz * 2 + (Math.random() - 0.5) * 2, life: 0.4, color: [0.62, 0.58, 0.52], grav: 2, drag: 3, glow: false }); }
  }

  // ---------- ragdoll: a big enough hit sends you tumbling ----------
  // from: where the blow came from; knock: how hard.
  launch(from, knock) {
    const c = this.ctx, p = c.player();
    if (!c.playing() || this.rag || p.sizeMul > 1.5) return;
    if (this.rushT > 0) this.endRush(p, false);
    this.dodgeT = 0; p.dodgeT = 0;
    // Hit from the front: flip over backwards; from behind: pitch forward.
    let sg = 1;
    if (from) { const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); sg = (from.x - p.pos.x) * fx + (from.z - p.pos.z) * fz >= 0 ? 1 : -1; }
    this.rag = { phase: 'air', t: 0, sg };
    if (c.space()) { const dx = p.pos.x - (from ? from.x : p.pos.x), dz = p.pos.z - (from ? from.z : p.pos.z), l = Math.hypot(dx, dz) || 1; p.vel.x += dx / l * knock * 1.2; p.vel.z += dz / l * knock * 1.2; p.vel.y += knock * 0.3; }
    playTone(140, 0.25, 'sawtooth', 0.07);
  }
  ragTick(dt, p) {
    const r = this.rag, c = this.ctx; r.t += dt;
    if (r.phase === 'air') {
      // In the air (or floating in space) you tumble; touching down drops you flat.
      if (c.space()) p.vel.multiplyScalar(Math.exp(-dt * 0.8));
      if (r.t > 0.15 && p.onGround) { r.phase = 'down'; r.t = 0; c.shake(0.25); playTone(90, 0.18, 'square', 0.06); if (c.fx) c.fx.burst(p.pos.x, p.pos.y + 0.1, p.pos.z, [0.6, 0.56, 0.5], 14, 3, { glow: false, grav: 6, life: 0.6 }); }
      else if (r.t > (p.flying || c.space() ? 0.7 : 1.3) && !r.ko) { r.phase = 'up'; r.t = 0; r.tech = true; } // too long in the air: right yourself
      else if (r.ko && r.t > 3) { r.phase = 'down'; r.t = 0; } // knocked out and still floating (space, flying): go limp anyway
    } else if (r.phase === 'down') { if (r.t > 0.4 && !r.ko) { r.phase = 'up'; r.t = 0; } }
    else if (r.t > (r.tech ? 0.3 : 0.38)) this.rag = null;
  }
  // Knocked out (health hit zero): the blow throws you limp, you hit the ground and stay down. No tech, no getting up.
  knockout(from, knock = 10) {
    const c = this.ctx, p = c.player();
    if (this.rushT > 0) this.endRush(p, false);
    this.dodgeT = 0; p.dodgeT = 0; this.reactT = 0; p.flying = false;
    let sg = 1, dx = 0, dz = 0;
    if (from) { const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw); sg = (from.x - p.pos.x) * fx + (from.z - p.pos.z) * fz >= 0 ? 1 : -1; dx = p.pos.x - from.x; dz = p.pos.z - from.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    this.rag = { phase: 'air', t: 0, sg, ko: true };
    const h = from ? Math.min(11, 4 + knock * 0.5) : 0;
    p.vel.x = dx * h; p.vel.z = dz * h; p.vel.y = Math.max(p.vel.y, from ? 6.5 : 2.5); p.ballistic = true;
    c.shake(0.6); this.hitstop(0.14);
    playTone(70, 0.5, 'sawtooth', 0.1); playTone(140, 0.25, 'square', 0.06);
  }
  wake() { this.rag = null; } // respawned
  // Called with every hit you take. True = it missed (you were mid-dodge).
  absorb(n, from) {
    if (this.rushT > 0) return this.rushT > RUSH_MAX_T - 0.25; // the burst out of a rush shrugs off the first hit
    if (this.rag && this.rag.phase === 'up') return true;     // getting up: can't be juggled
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
  // Never stacks into a long pause: at most 0.14 s at a time, and a budget of ~0.2 s of freeze per second
  // (a big AOE hitting twenty things freezes once, not twenty times).
  hitstop(t) {
    const now = performance.now(); if (now - this.lastStop < 180 && t < 0.1) return;
    this.stopBudget = Math.min(0.2, (this.stopBudget ?? 0.2) + (now - (this.budgetAt || now)) / 1000 * 0.2); this.budgetAt = now;
    t = Math.min(t, 0.14, this.stopT + this.stopBudget); if (t <= this.stopT + 0.01) return;
    this.lastStop = now; this.stopBudget -= t - this.stopT; this.stopT = t;
  }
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
    this.stopT = Math.max(0, this.stopT - dt); this.rushCd = Math.max(0, this.rushCd - dt); this.rushHitT = Math.max(0, this.rushHitT - dt);
    if (this.rag) this.ragTick(dt, p);
    this.softT = Math.max(0, this.softT - dt);
    if (this.turn) this.turnTick(dt, p);
    if (this.rushT > 0) this.rushTick(dt, p);
    for (const [m, h] of this.hits) if ((h.t += dt) > 4 || !this.alive(m)) this.hits.delete(m);
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) c.overlay('witch', false); }
    if (p.onGround || p.flying) this.airUsed = false;
    if (this.atkT > 0) { this.atkT -= dt; if (this.atkAir && !p.flying && !p.onGround && !c.space()) p.vel.y = Math.max(p.vel.y, -2); } // hang in the air mid-combo
    this.poise = Math.max(0, this.poise - POISE_REGEN * dt);
    // Flinch / stagger: a shove that eases off while you stay on your feet.
    if (this.reactT > 0) {
      this.reactT -= dt; this.reactAge += dt;
      if (this.dodgeT <= 0 && this.rushT <= 0 && this.lungeT <= 0) {
        const k = Math.max(0, 1 - this.reactAge / (this.reactKind === 'stagger' ? 0.42 : 0.24));
        p.dodgeV = this.pv2.copy(this.pushV).multiplyScalar(k * k); p.dodgeT = this.reactT > 0 ? this.reactT : 0;
        if (c.space()) p.pos.addScaledVector(p.dodgeV, dt);
      }
    }
    // Attack lunge: a quick step that eases off (speed falls linearly to zero, covering the planned distance).
    if (this.lungeT > 0 && this.dodgeT <= 0 && this.rushT <= 0) {
      this.lungeT -= dt; const k = Math.max(0, this.lungeT / LUNGE_T);
      p.dodgeV = this.lv.copy(this.lungeV).multiplyScalar(k); p.dodgeT = this.lungeT > 0 ? this.lungeT : 0;
      if (c.space()) p.pos.addScaledVector(this.lv, dt);
    }
    // Dodge: fast out, easing off; afterimages trail it in third person.
    if (this.dodgeT > 0) {
      this.dodgeT -= dt; this.dodgeAge += dt;
      const k = Math.min(1, this.dodgeAge / DODGE_T), sp = this.speed0 * (1 - k) * (1 - k) + 6 * (1 - k);
      p.dodgeT = this.dodgeT; p.dodgeV.set(this.dir.x * sp, 0, this.dir.z * sp);
      if (c.space()) p.pos.addScaledVector(p.dodgeV, dt);
      if (this.dodgeT <= 0) { this.cd = DODGE_CD; p.dodgeT = 0; }
      this.ghostT -= dt;
      if (this.ghostT <= 0 && c.camMode() !== 0 && c.afterImages) { this.ghostT = 0.05; c.afterImages.spawn(c.model, c.color()); }
    } else this.dodgeAge += dt;
    // A little camera roll into side dodges (first person feels it too).
    const rollT = this.rag && this.rag.phase === 'air' && c.camMode() === 0 ? Math.sin(this.rag.t * 5) * 0.07 * this.rag.sg * Math.max(0, 1 - this.rag.t) : this.dodgeT > 0 ? (this.kind === 'sidestep' ? -0.06 : this.kind === 'sidestep2' ? 0.06 : 0) * Math.sin(Math.min(1, this.dodgeAge / DODGE_T) * Math.PI) : 0;
    this.roll += (rollT - this.roll) * Math.min(1, dt * 18);
    // Locked on in third person, the camera eases over your right shoulder so you never block the target.
    this.shoulder += ((this.target ? 1 : 0) - this.shoulder) * Math.min(1, dt * 5);
    // Lock-on: keep the target valid and ease the view onto it.
    const t = this.target;
    if (t && !this.helpless()) {
      // Aim at a smoothed point (bobbing, network jitter and hit flinches don't shake the view).
      const raw = this.centre(t, this.c);
      if (!this.aimOk || this.aim.distanceTo(raw) > 4) this.aim.copy(raw); else this.aim.lerp(raw, 1 - Math.exp(-dt * 9));
      this.aimOk = true;
      const e = c.eye(this.e), ctr = this.aim, dx = ctr.x - e.x, dy = ctr.y - e.y, dz = ctr.z - e.z, L = Math.hypot(dx, dy, dz);
      if (!this.alive(t) || L > 42 || !c.playing()) { const next = this.alive(t) ? null : this.candidates()[0]; this.unlock(); if (next && L < 30) this.lock(next); return; }
      this.losT = L < 6 || this.visible(t) ? 0 : this.losT + dt; if (this.losT > 2.5) { this.unlock(); return; }
      // Ease onto it; gentler up close (where small moves swing the angle a lot), and it gives way while you
      // move the mouse yourself so the two never fight. A small dead zone stops micro-corrections.
      const yawT = Math.atan2(-dx, -dz), pitchT = Math.max(-1.2, Math.min(1.2, Math.atan2(dy, Math.hypot(dx, dz))));
      const mouse = performance.now() - (c.mouseAt ? c.mouseAt() : 0) < 250, rate = (mouse ? 2.5 : 8) * Math.min(1, 0.35 + L / 6);
      const r = 1 - Math.exp(-dt * rate), ey = wrap(yawT - p.yaw), ep = pitchT - p.pitch;
      if (Math.abs(ey) > 0.025) p.yaw += (ey - Math.sign(ey) * 0.025) * r;
      if (Math.abs(ep) > 0.03) p.pitch += (ep - Math.sign(ep) * 0.03) * r * 0.7;
    }
  }
  // After the camera is placed: the marker over the target.
  draw(dt = 0.016) {
    const t = this.target, cam = this.ctx.camera;
    // Floating bars over things you've recently hit (not the locked one: it has its own).
    let i = 0;
    for (const [m, st] of this.hits) {
      if (i >= BARS) break; if (m === t) continue;
      const h = this.health(m); if (!h) continue;
      const v = this.pv.set(m.pos.x, m.pos.y + (m.h || 1.6) + 0.35, m.pos.z).project(cam);
      if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) continue;
      const b = this.bars[i++]; b.el.style.display = 'block'; b.el.style.opacity = st.t > 3.4 ? 0 : 1;
      b.el.style.left = ((v.x * 0.5 + 0.5) * innerWidth) + 'px'; b.el.style.top = ((-v.y * 0.5 + 0.5) * innerHeight) + 'px';
      if (b.m !== m) { b.m = m; b.w = b.lw = -1; }
      this.paint(b.b, st, h, dt, false);
    }
    for (; i < BARS; i++) if (this.bars[i].el.style.display !== 'none') { this.bars[i].el.style.display = 'none'; this.bars[i].m = null; }
    if (!t) return;
    const v = this.centre(t, this.pv).project(cam);
    if (v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) { this.el.style.display = 'none'; return; }
    this.el.style.display = 'block';
    this.el.style.left = ((v.x * 0.5 + 0.5) * innerWidth) + 'px'; this.el.style.top = ((-v.y * 0.5 + 0.5) * innerHeight) + 'px';
    const h = this.health(t);
    this.elBar.box.style.display = h ? '' : 'none'; this.elBar.num.style.display = h ? '' : 'none';
    if (h) { if (this.lockSt?.m !== t) this.lockSt = { m: t }; this.paint(this.elBar, this.lockSt, h, dt, !!t.isBoss); }
  }
}
