// Fighting-game hit feel. Every blow that lands is sorted into light, medium, heavy or launcher, and each gets:
//  - hit-stop (the world freezes for a few frames, longer for bigger hits) and camera punch,
//  - a white hit flash on the victim, then the victim shakes in place while frozen,
//  - a reaction of its own: light = a flinch (snaps back, squashes), medium = a stagger back,
//    heavy = knocked flat on the ground for a moment before it gets up, launcher = flies up and hangs in the
//    air so you can juggle it,
//  - a hit spark at the point of contact (a bright star, sparks spraying away from you, a shock ring), slash
//    streaks and comic words (POW! WHAM! KRAK!) on the big ones,
//  - layered impact sounds, and a combo counter that builds while you keep the hits coming.
import * as THREE from '../vendor/three.module.min.js';
import { playTone, playSound } from './audio.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = s => (Math.random() - 0.5) * 2 * s;
const HEAVY_WORDS = ['POW!', 'WHAM!', 'KRAK!', 'THWAK!', 'BLAM!', 'SMASH!', 'KA-POW!', 'WHUMP!'];
const MID_WORDS = ['BIFF!', 'SOK!', 'BAM!', 'THUD!', 'WHAP!'];
const RANKS = [[5, 'NICE!'], [10, 'GREAT!'], [20, 'AMAZING!'], [35, 'UNSTOPPABLE!'], [60, 'LEGENDARY!']];

export class Impact {
  // ctx: { fx, camera, hitstop(t), shake(a), fovKick(a), color() }
  constructor(ctx) {
    this.ctx = ctx; this.live = new Map(); this.wordT = 0; this.combo = 0; this.comboT = 0; this.best = 0; this.rank = '';
    const el = this.el = document.createElement('div');
    el.style.cssText = 'position:fixed;right:4%;top:28%;z-index:30;pointer-events:none;text-align:right;font:900 italic 44px/1 system-ui,sans-serif;color:#fff;letter-spacing:1px;text-shadow:3px 3px 0 #000,-2px -2px 0 #000,2px -2px 0 #000,-2px 2px 0 #000;opacity:0;transition:opacity .25s;transform-origin:right center';
    el.innerHTML = '<div id="ixN"></div><div id="ixR" style="font-size:22px;margin-top:4px;color:#ffd23a"></div>';
    document.body.appendChild(el); this.nEl = el.querySelector('#ixN'); this.rEl = el.querySelector('#ixR');
  }
  // One blow landing on m. from: [x, y, z] of the attacker (or the blast's centre).
  hit(m, dmg, knock, from) {
    if (!m || !m.pos || !(dmg > 0)) return;
    const c = this.ctx, fx = c.fx, h = m.h || 1.6, ctr = V3(m.pos.x, m.pos.y + h * 0.6, m.pos.z);
    const F = from ? V3(from[0], from[1] + 1.1, from[2]) : c.camera.position.clone();
    const dir = ctr.clone().sub(F); dir.y *= 0.3; if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1); dir.normalize();
    const contact = ctr.clone().addScaledVector(dir, -Math.min(0.5, (m.w || 1) * 0.45));
    const tier = dmg >= 12 || knock >= 16 ? 3 : dmg >= 6 || knock >= 10 ? 2 : 1;
    const col = c.color ? c.color() : [1, 1, 1], W = [1, 1, 1];

    // Freeze frames and camera.
    c.hitstop([0, 0.035, 0.06, 0.1][tier]);
    c.shake([0, 0.07, 0.15, 0.32][tier]); if (tier === 3) c.fovKick(5);

    // Hit spark: a star flash facing the camera, sparks spraying away from you, a shock ring.
    const toCam = c.camera.position.clone().sub(contact).normalize();
    fx.sigil(contact.x, contact.y, contact.z, 'sigil_star', tier === 3 ? W : [1, 0.95, 0.75], [0, 0.9, 1.5, 2.6][tier], { n: [toCam.x, toCam.y, toCam.z], spin: 0, dur: [0, 0.1, 0.13, 0.18][tier], grow: 1.6 });
    fx.sigil(contact.x, contact.y, contact.z, 'glow', col, [0, 1.2, 2, 3.4][tier], { n: [toCam.x, toCam.y, toCam.z], spin: 0, dur: 0.12, grow: 1.3, op: 0.8 });
    const n = [0, 8, 14, 26][tier], sp = [0, 5, 8, 12][tier];
    for (let i = 0; i < n; i++) { const v = dir.clone().multiplyScalar(sp * (0.4 + Math.random())).add(V3(rnd(sp * 0.5), rnd(sp * 0.5) + 1, rnd(sp * 0.5))); fx.emit({ x: contact.x, y: contact.y, z: contact.z, vx: v.x, vy: v.y, vz: v.z, life: 0.18 + Math.random() * 0.2, color: i % 3 ? W : col, grav: 9, drag: 3, glow: true }); }
    if (tier >= 2) fx.ring(contact.x, contact.y, contact.z, tier === 3 ? W : col, tier === 3 ? 2.6 : 1.5, 0.2);
    if (tier === 3) { const side = V3(-dir.z, 0, dir.x); fx.slash(contact, dir, side.clone().add(V3(0, rnd(0.8), 0)), W, 2.8, 0.16); fx.puffs(m.pos.x, m.pos.y + 0.3, m.pos.z, [[0.62, 0.58, 0.5], [0.5, 0.46, 0.4]], 6, 3, { size: 1, life: 0.9 }); }

    // Comic words on the big ones (not every hit, or the screen fills up).
    if (this.wordT <= 0 && (tier === 3 || (tier === 2 && Math.random() < 0.3))) {
      this.wordT = tier === 3 ? 0.35 : 0.6;
      const L = tier === 3 ? HEAVY_WORDS : MID_WORDS, w = L[(Math.random() * L.length) | 0];
      fx.word(contact.x + rnd(0.4), contact.y + 0.9, contact.z + rnd(0.4), w, tier === 3 ? [1, 0.85, 0.15] : [1, 1, 1], tier === 3 ? 1.3 : 0.9);
    }

    // Sound: a slap on top, a body thump under it, a boom under the heavy ones.
    playSound('stone', 'hit');
    playTone([0, 260, 170, 95][tier] + rnd(20), 0.07, 'square', [0, 0.05, 0.07, 0.09][tier]);
    playTone([0, 120, 80, 48][tier], [0, 0.08, 0.14, 0.3][tier], 'triangle', [0, 0.06, 0.09, 0.14][tier]);
    if (tier === 3) playTone(38, 0.5, 'sawtooth', 0.12);

    // The victim's reaction (bosses and other players have their own; they just get the flash and shake).
    const L = this.live.get(m) || {};
    L.flash = 0.07; L.jit = [0, 0.1, 0.14, 0.2][tier]; L.amp = [0, 0.05, 0.08, 0.13][tier];
    if (!m.isBoss && !m.isPlayer && m.root) {
      L.check = 0.12; // a power that throws it skyward does so just after the hit lands: then it's a juggle
      if (tier === 3 && m.deadT < 0) { L.down = 1.1 + Math.random() * 0.3; L.side = Math.random() < 0.5 ? -1 : 1; L.kind = 'down'; }
      else { L.flinch = tier === 2 ? 0.32 : 0.2; L.fk = tier === 2 ? 0.55 : 0.3; L.dir = dir; L.kind = tier === 2 ? 'stagger' : 'flinch'; m.squash = Math.max(m.squash || 0, tier === 2 ? 0.9 : 0.6); }
    }
    this.live.set(m, L);

    // Combo counter.
    this.combo++; this.comboT = 1.8;
    this.nEl.textContent = this.combo > 1 ? this.combo + ' HITS' : '';
    let r = ''; for (const [k, t] of RANKS) if (this.combo >= k) r = t;
    if (r !== this.rank) { this.rank = r; this.rEl.textContent = r; if (r) playTone(880, 0.12, 'triangle', 0.05); }
    if (this.combo > 1) { this.el.style.opacity = 1; this.el.animate([{ transform: 'scale(1.35) rotate(-4deg)' }, { transform: 'scale(1)' }], { duration: 140, easing: 'ease-out' }); }
  }
  // After mobs have placed themselves this frame: shake, flash and pose the ones that were just hit.
  update(dt) {
    this.wordT -= dt;
    if (this.comboT > 0) { this.comboT -= dt; if (this.comboT <= 0) { this.combo = 0; this.rank = ''; this.rEl.textContent = ''; this.el.style.opacity = 0; } }
    for (const [m, L] of this.live) {
      if (!m.root || (m.deadT >= 0 && !L.down)) { this.live.delete(m); continue; }
      let busy = false;
      if (L.flash > 0) { L.flash -= dt; busy = true; if (m.mat && m.mat.emissive) m.mat.emissive.setRGB(1, 1, 1); }
      if (L.jit > 0) { L.jit -= dt; busy = true; const a = L.amp * Math.min(1, L.jit * 12); m.root.position.x += rnd(a); m.root.position.z += rnd(a); m.root.position.y += rnd(a * 0.5); }
      if (L.flinch > 0) { // snap back from the blow, then recover
        L.flinch -= dt; busy = true; const k = Math.sin(Math.min(1, L.flinch / (L.kind === 'stagger' ? 0.32 : 0.2)) * Math.PI * 0.5);
        const yaw = m.root.rotation.y, lx = Math.sin(yaw), lz = Math.cos(yaw), back = (L.dir.x * lx + L.dir.z * lz) >= 0 ? -1 : 1;
        m.root.rotation.x += back * L.fk * k * 0.6; m.root.rotation.z += (L.dir.x * lz - L.dir.z * lx) * L.fk * k * 0.4;
      }
      if (L.check > 0) { L.check -= dt; busy = true; if (m.vel && m.vel.y > 8.5) { L.check = 0; L.float = 0.9; L.down = 0; L.flinch = 0; L.kind = 'launch'; } }
      if (L.float > 0) { L.float -= dt; busy = true; if (m.vel && m.vel.y < 0) m.vel.y *= Math.pow(0.02, dt); } // hang in the air for the juggle
      if (L.down > 0) { // knocked flat: lie on the ground, then get up
        L.down -= dt; busy = true;
        const lie = Math.min(1, (1.4 - L.down) * 6), up = Math.min(1, L.down * 4), k = Math.min(lie, up);
        m.root.rotation.z = L.side * 1.45 * k; m.root.position.y -= (m.h || 1.6) * 0.12 * k;
        if (m.vel && m.onGround) { m.vel.x *= 0.8; m.vel.z *= 0.8; }
        if (m.status) m.status.stun = Math.max(m.status.stun || 0, 0.2);
        if (L.down <= 0) { m.root.rotation.z = 0; m.squash = 0.8; }
      }
      if (!busy) this.live.delete(m);
    }
  }
}
