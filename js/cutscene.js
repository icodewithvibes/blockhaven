// Cutscenes: letterbox bars, a scripted camera and big name cards for character introductions.
// The first one: Rick and Morty meeting you the first time you come to Junkhalo. Space / Esc / click skips.
import * as THREE from '../vendor/three.module.min.js';
import { sfx } from './audio.js';

const SEEN = 'blockhaven_cine_';
const ease = t => t * t * (3 - 2 * t);
const sleep = ms => new Promise(r => setTimeout(r, ms));

export class Cutscene {
  constructor(ctx) {
    this.ctx = ctx; this.active = false; this.pos = new THREE.Vector3(); this.look = new THREE.Vector3();
    this.shot = null; this.waitT = 0;
    const el = this.el = document.createElement('div'); el.id = 'cine';
    el.innerHTML = '<div class="cineBar top"></div><div class="cineBar bot"></div><div class="cineCard"><div class="cineName"></div><div class="cineSub"></div></div><div class="cineTitle"></div><div class="cineLine"><b></b><span></span></div><div class="cineSkip">Skip ▸ (Esc)</div>';
    document.body.appendChild(el);
    const st = document.createElement('style');
    st.textContent = `
#cine { position: fixed; inset: 0; pointer-events: none; z-index: 40; display: none; }
#cine.on { display: block; }
#hud.cine > :not(#bubbles) { visibility: hidden !important; }
body:has(#cine.on) #clickToPlay { display: none !important; }
#cine .cineBar { position: absolute; left: 0; right: 0; height: 0; background: #000; transition: height 0.6s ease; }
#cine .cineBar.top { top: 0; } #cine .cineBar.bot { bottom: 0; }
#cine.bars .cineBar { height: 11vh; }
#cine .cineCard { position: absolute; left: 6vw; bottom: 25vh; opacity: 0; transform: translateX(-30px); transition: opacity 0.5s, transform 0.5s; }
#cine .cineCard.show { opacity: 1; transform: none; }
#cine .cineName { font: 900 clamp(28px, 5.5vw, 64px)/1 system-ui, sans-serif; letter-spacing: 0.04em; color: #fff; text-shadow: 0 3px 0 #000, 0 0 24px var(--glow, #6fff3a); }
#cine .cineSub { margin-top: 6px; font: 600 clamp(13px, 1.8vw, 20px)/1.3 system-ui, sans-serif; color: var(--glow, #b8ff8a); text-shadow: 0 2px 0 #000; }
#cine .cineTitle { position: absolute; top: 28vh; left: 0; right: 0; text-align: center; font: 900 clamp(34px, 8vw, 96px)/1 system-ui, sans-serif; letter-spacing: 0.18em; color: #c8ff7a; text-shadow: 0 4px 0 #1b3d0a, 0 0 40px #6fff3a; opacity: 0; transition: opacity 0.8s; }
#cine .cineTitle.show { opacity: 1; }
#cine .cineLine { position: absolute; left: 50%; bottom: 13vh; transform: translateX(-50%); max-width: min(760px, 86vw); text-align: center; opacity: 0; transition: opacity 0.25s; font: 600 clamp(15px, 2vw, 21px)/1.35 system-ui, sans-serif; color: #fff; text-shadow: 0 2px 0 #000, 0 0 8px #000; background: rgba(0,0,0,0.45); padding: 8px 16px; border-radius: 8px; }
#cine .cineLine.show { opacity: 1; } #cine .cineLine b { display: block; font-size: 0.72em; letter-spacing: 0.12em; color: var(--who, #ffe066); }
#cine .cineTitle small { display: block; margin-top: 10px; font-size: 0.32em; letter-spacing: 0.1em; color: #fff; text-shadow: 0 2px 0 #000; }
#cine .cineSkip { position: absolute; right: 2vw; bottom: 3vh; font: 600 13px system-ui, sans-serif; color: rgba(255,255,255,0.7); pointer-events: auto; cursor: pointer; padding: 6px 10px; border: 1px solid rgba(255,255,255,0.3); border-radius: 6px; background: rgba(0,0,0,0.35); }`;
    document.head.appendChild(st);
    const sk = this.q('.cineSkip');
    sk.addEventListener('click', () => { if (this.active) this.skipped = true; }); sk.addEventListener('touchend', e => { e.preventDefault(); if (this.active) this.skipped = true; });
    addEventListener('keydown', e => {
      if (!this.active || e.repeat || performance.now() - this.t0 < 1500) return;
      if (e.code === 'Escape') { this.skipped = true; return; }
      if (e.code === 'Space') { e.preventDefault(); if (performance.now() - (this.spaceAt || 0) < 1500) this.skipped = true; else { this.spaceAt = performance.now(); sk.textContent = 'Press Space again to skip'; setTimeout(() => { sk.textContent = 'Skip ▸ (Esc)'; }, 1500); } }
    }, true);
  }
  q(s) { return this.el.querySelector(s); }
  card(name, sub, glow) {
    const c = this.q('.cineCard'); c.classList.remove('show');
    if (!name) return; this.q('.cineName').textContent = name; this.q('.cineSub').textContent = sub || ''; c.style.setProperty('--glow', glow || '#6fff3a');
    void c.offsetWidth; c.classList.add('show'); sfx('cs_cut');
  }
  title(t, sub) { const e = this.q('.cineTitle'); if (!t) { e.classList.remove('show'); return; } sfx('cs_title'); e.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; e.appendChild(s); } e.classList.add('show'); }
  // A subtitle: who's talking and what they say.
  line(who, text, color) {
    const e = this.q('.cineLine'); if (!text) { e.classList.remove('show'); return; }
    e.querySelector('b').textContent = who || ''; e.querySelector('span').textContent = text; e.style.setProperty('--who', color || '#ffe066');
    e.classList.remove('show'); void e.offsetWidth; e.classList.add('show');
  }
  // Cut straight to a shot (no camera move).
  cut(pos, look) { this.shot = null; this.pos.copy(pos); this.look.copy(look); }
  // A stand-in Rick or Morty for a story scene (the real ones are hidden until it ends).
  spawn(vid, x, z) { const c = this.ctx, m = c.actor(vid, x, c.groundY(x, z) + 1.05, z); m.vel.set(0, 0, 0); m.cmd = null; m.stroll = null; this.actors.push(m); c.hideReal(true); return m; }
  // Story scenes (story.js): letterbox, camera and subtitles around any script. Skippable; hooks.end gets skipped.
  async run(script, hooks = {}) {
    if (this.active) return false; const c = this.ctx;
    this.active = true; this.skipped = false; this.t0 = performance.now(); this.actors = []; this.shot = null; this.shake = 0;
    (hooks.begin || c.begin)();
    const cam = c.camera(); this.pos.copy(cam.position); this.look.copy(cam.position).add(new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion));
    this.el.classList.add('on'); void this.el.offsetWidth; this.el.classList.add('bars');
    sfx('cs_start'); try { await script(this); } catch (e) { if (e.message !== 'skip') console.warn(e); }
    this.card(null); this.title(null); this.line(null); this.el.classList.remove('bars'); sfx('cs_end');
    for (const m of this.facing || []) if (m.cmd && m.cmd.kind === 'face') m.cmd = null;
    this.facing = null;
    try { hooks.cleanup && hooks.cleanup(); } catch (e) { console.warn(e); }
    for (const a of this.actors) c.dropActor(a); if (this.actors.length) c.hideReal(false); this.actors = [];
    await sleep(400); this.el.classList.remove('on'); this.shot = null; this.active = false;
    hooks.end && hooks.end(this.skipped);
    return true;
  }
  // Move the camera from where it is to (pos, look) over dur seconds; both can be functions to follow someone.
  move(pos, look, dur) {
    this.shot = { p0: this.pos.clone(), l0: this.look.clone(), pos, look, dur: Math.max(0.01, dur), t: 0 };
    return this.hold(dur);
  }
  async hold(sec) { const end = performance.now() + sec * 1000; while (performance.now() < end) { if (this.skipped) throw new Error('skip'); await sleep(40); } }
  update(dt) {
    if (!this.active) { this.maybeStart(); return; }
    // keep the cast looking at the player (their own idle wandering would turn them away)
    const me = this.ctx.player(); for (const m of this.facing || []) if (!m.cmd || m.cmd.kind === 'face') { m.cmd = { kind: 'face', x: me.pos.x, z: me.pos.z, t: 0 }; m.stroll = null; }
    const s = this.shot; if (!s) return;
    s.t += dt; const f = ease(Math.min(1, s.t / s.dur));
    const P = typeof s.pos === 'function' ? s.pos() : s.pos, L = typeof s.look === 'function' ? s.look() : s.look;
    if (P) this.pos.lerpVectors(s.p0, P, f); if (L) this.look.lerpVectors(s.l0, L, f);
  }
  camera(cam) {
    if (!this.active) return; cam.position.copy(this.pos); cam.lookAt(this.look);
    if (this.shake > 0) { this.shake -= 1 / 60; const k = this.shake * 0.5; cam.position.x += (Math.random() - 0.5) * k; cam.position.y += (Math.random() - 0.5) * k; }
  }

  // ---- triggers ----
  maybeStart() {
    const c = this.ctx;
    if (c.dim() !== 'rick' || !c.playing() || localStorage.getItem(SEEN + 'rm_' + c.worldKey())) { this.waitT = 0; return; }
    if ((this.waitT += 1 / 60) < 1.5) return;                       // let the landing settle
    if (!(c.groundY(0, 4) > 20)) return;                            // the garage yard has loaded
    this.play('rm');
  }
  async play(which) {
    if (this.active) return; const c = this.ctx;
    localStorage.setItem(SEEN + which + '_' + c.worldKey(), '1');
    this.active = true; this.skipped = false; this.t0 = performance.now(); c.begin();
    // the cast: stand-ins we fully control, and the real two hidden till it's over
    const g = (x, z) => c.groundY(x, z) + 1.05;
    this.cast = { R: c.actor('rick', -2, g(-2, -8), -8), M: c.actor('morty', 2, g(2, -8), -8) }; c.hideReal(true);
    const cam = c.camera(); this.pos.copy(cam.position); this.look.copy(cam.position).add(new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion));
    this.el.classList.add('on'); void this.el.offsetWidth; this.el.classList.add('bars');
    try { if (which === 'rm') await this.rickAndMorty(); }
    catch (e) { if (e.message !== 'skip') console.warn(e); }
    this.card(null); this.title(null); this.el.classList.remove('bars');
    for (const m of this.facing || []) if (m.cmd && m.cmd.kind === 'face') m.cmd = null;
    this.facing = null;
    // hand back to the real Rick and Morty: they take their stand-ins' places (if we run them), then the copies go
    if (this.cast) { const { R, M } = this.cast;
      if (c.runs()) for (const [k, a] of [['rick', R], ['morty', M]]) { const m = c.findMob(k); if (m) { m.pos.copy(a.pos); m.yaw = a.yaw; m.cmd = null; } }
      c.dropActor(R); c.dropActor(M); c.hideReal(false); this.cast = null; }
    await sleep(500); this.el.classList.remove('on'); this.shot = null; this.active = false;
    c.end(which, this.skipped);
  }

  // ---- Rick & Morty's introduction ----
  async rickAndMorty() {
    const c = this.ctx, { R, M } = this.cast, me = c.player();
    const g = (x, z) => c.groundY(x, z) + 1.05, V = (x, y, z) => new THREE.Vector3(x, y, z);
    const head = m => () => m.pos.clone().add(V(0, 1.55 * (m.scale || 1), 0));
    const toMe = m => { const d = V(me.pos.x - m.pos.x, 0, me.pos.z - m.pos.z); if (d.lengthSq() < 0.01) d.set(0, 0, 1); return d.normalize(); };
    // A close-up from in front of someone (the side the player is on), a little off to one side.
    const front = (m, side, dist = 3.3) => () => { const d = toMe(m); return m.pos.clone().addScaledVector(d, dist).add(V(-d.z * side, 1.8, d.x * side)); };
    const mine = true, gy = c.groundY(0, 0);
    // their marks: both start out of sight inside the garage; they come out through portals in the yard
    const RX = -1.5, RZ = 4, MX = 3.5, MZ = 5;
    if (mine) for (const [m, x, z] of [[R, -2, -8], [M, 2, -8]]) { m.pos.set(x, g(x, z), z); m.vel.set(0, 0, 0); m.cmd = null; m.stroll = null; }
    // 1. a slow orbit over the junkyard, title up
    this.title('JUNKHALO'); c.tone(98, 1.6, 'sawtooth', 0.025); setTimeout(() => c.tone(147, 1.2, 'sawtooth', 0.02), 500);
    const orbit = (a0, a1, r, h, dur) => { const t0 = performance.now(); return this.move(() => { const a = a0 + (a1 - a0) * Math.min(1, (performance.now() - t0) / (dur * 1000)); return V(Math.sin(a) * r, gy + h, Math.cos(a) * r); }, V(0, gy + 3, -2), dur); };
    this.pos.set(Math.sin(0.9) * 34, gy + 20, Math.cos(0.9) * 34); this.look.set(0, gy + 3, -2);
    await orbit(0.9, 0.2, 26, 12, 3.6);
    this.title(null);
    // 2. a portal rips open in the yard and Rick strolls out of it
    const RP = V(RX, g(RX, RZ), RZ);
    await this.move(V(RX + 4, RP.y + 2.4, RZ + 6), V(RX, RP.y + 1.3, RZ), 0.9);
    c.portalFx(RP.x, RP.y, RP.z); c.fxAt(RP.x, RP.y + 1, RP.z, 'sparks'); this.shake = 0.35; c.tone(70, 0.6, 'sawtooth', 0.04);
    await this.hold(0.6);
    if (mine) { R.pos.copy(RP); R.yaw = Math.atan2(me.pos.x - RX, me.pos.z - RZ); this.facing = [R]; }
    await this.move(front(R, 1.3), head(R), 1.1);
    c.say(R, '*burp* Oh great. A visitor. On MY planet.'); c.react(R, 'shrug');
    this.card('RICK SANCHEZ', 'Smartest man in the universe. Mostly sober.', '#7fd4ff');
    await this.hold(3.2);
    this.card(null);
    // 3. a second portal: Morty tumbles out, panicking, and runs over
    const MP = V(MX + 4, g(MX + 4, MZ + 3), MZ + 3);
    await this.move(V(MP.x - 3, MP.y + 2.2, MP.z + 4.5), V(MP.x, MP.y + 1.2, MP.z), 0.9);
    c.portalFx(MP.x, MP.y, MP.z); c.tone(330, 0.2, 'square', 0.03);
    c.say(M, 'R-Rick! Wait for me!');
    await this.hold(0.5);
    if (mine) { M.pos.copy(MP); M.cmd = { kind: 'walk', x: MX, z: MZ, run: true }; }
    await this.move(front(M, -1.2, 3), head(M), 1.4);
    if (mine) { M.cmd = null; this.facing = [R, M]; }
    c.say(M, 'Aw jeez, h-hi! Welcome to Rick\'s garage!'); c.react(M, 'wave');
    this.card('MORTY SMITH', 'His grandson. Nervous. Brave when it counts.', '#ffe066');
    await this.hold(3.2);
    this.card(null);
    // 4. the two of them, orbiting round: the pitch
    const mid = () => R.pos.clone().lerp(M.pos, 0.5).add(V(0, 1.3, 0));
    const t0 = performance.now();
    const swing = () => { const d = toMe(R), a = Math.atan2(d.x, d.z) + Math.sin((performance.now() - t0) / 2600) * 0.6; return mid().add(V(Math.sin(a) * 5.5, 0.9, Math.cos(a) * 5.5)); };
    await this.move(swing, mid, 1.3);
    c.say(R, 'Need a ride? Portals, builds, beatdowns. Just talk to us, kid.'); c.react(R, 'point');
    await this.hold(2.6);
    c.say(M, 'H-he can build anything! And I mean ANYTHING.'); c.react(M, 'laugh');
    await this.hold(2.4);
    // 5. Rick tosses you a portal gun
    await this.move(front(R, 0.6, 2.6), head(R), 0.8);
    c.say(R, 'Here. Spare portal gun. Try not to portal into a sun.'); c.react(R, 'point');
    c.fxAt(R.pos.x, R.pos.y + 1.3, R.pos.z, 'portal'); c.giftGun();
    await this.hold(2.4);
    // 6. back to you
    const eye = c.eye();
    await this.move(eye, eye.clone().add(c.lookDir()), 0.9);
  }
}
