// Rick's portal gun: shoot a swirling green portal onto any wall or floor and step through it.
// Pick where it goes with R (a menu of every world), or sneak + use to flick to the next one. The little screen
// on the back of the gun shows the destination, and a ring shows where the portal will open before you shoot.
// The gun itself is a Blender model (models/portalgun.blend, exported to models/portalgun.json).
import * as THREE from '../vendor/three.module.min.js';
import { DIM_NAMES } from './space.js';
import { rmMove } from './mobs.js';

// How Rick and Morty come through a portal: each entrance is keyframed in Blender (models/rm_moves.blend, the
// in_* moves). Whatever is still behind the portal is clipped away, so an arm or a head can poke through alone.
const ARRIVALS = {
  rick: [['in_stroll', 3], ['in_arm', 2], ['in_backout', 2], ['in_drop', 2], ['in_tumble', 1]],
  morty: [['in_peek', 2], ['in_arm', 1], ['in_faceplant', 2], ['in_run', 2], ['in_tumble', 1], ['in_splat', 2]],
};
const sampleCh = (c, t, fps) => { if (!c) return null; const f = Math.max(0, t) * fps, i = Math.floor(f); if (i >= c.length - 1) return c[c.length - 1]; return c[i] + (c[i + 1] - c[i]) * (f - i); };

const DESTS = ['pair', 'earth', 'c137', 'cronen', 'rick', 'moon', 'rubra', 'amora', 'glacia', 'verdant', 'ember', 'velorum', 'kessa', 'tumble', 'halo', 'grand'];
// What the gun's little screen reads for each place.
const CODE = { pair: 'LINK', earth: 'EARTH', c137: 'C-137', cronen: 'CRNBG', rick: 'J-HALO', moon: 'LUMEN', rubra: 'CNDRL', amora: 'AMORE', glacia: 'FROST', verdant: 'MOSS', ember: 'EMBER', velorum: 'NMBRA', kessa: 'KESSA', tumble: 'TMBLE', halo: 'RING', grand: 'GRAND' };
const ABOUT = { pair: 'Two portals right here, linked to each other', earth: 'Back home, where you left', c137: 'Rick and Morty\'s real home street', cronen: 'The same street... gone very wrong', rick: 'Rick\'s garage', moon: 'Earth\'s moon', rubra: 'The red planet', amora: 'Pink island planet', glacia: 'Ice planet', verdant: 'Giant mushroom planet', ember: 'Volcano planet', velorum: 'Floating sky islands', kessa: 'Amber moon', tumble: 'Tiny lumpy moon', halo: 'Nimbara\'s ring', grand: 'Open sea, islands and the Straw Hat Pirates' };
const W = 2.2, H = 2.5;           // portal size (blocks): nearly round, like the show's
const LIFE = { pair: 150, world: 60, blink: 2.4 };
// Animation curves keyframed in Blender (models/portal_anim.blend → portal_anim.json, sampled at 60 fps):
// open (elastic swell and wobble), close (inhale, snap shut), swirl speed, and stepping out of / into a portal.
let ANIM = null;
fetch(new URL('../models/portal_anim.json', import.meta.url)).then(r => r.json()).then(j => { ANIM = j; }).catch(() => { });
const FALLBACK = { open: t => Math.min(1, t / 0.45), close: t => Math.max(0, 1 - t / 0.42), swirl: () => 1, out_fwd: t => -1.1 + Math.min(1, Math.max(0, (t - 0.3) / 0.6)) * 2.6, out_hop: () => 0, out_scale: () => 1, out_lean: () => 0, in_fwd: t => 1 - Math.min(1, t / 0.55) * 2, in_scale: () => 1 };
function curve(name, t) { // smooth: linear between the 60 fps samples, held at the last one
  const c = ANIM && ANIM[name]; if (!c) return FALLBACK[name](t);
  const f = Math.max(0, t) * ANIM.fps, i = Math.floor(f); if (i >= c.length - 1) return c[c.length - 1];
  return c[i] + (c[i + 1] - c[i]) * (f - i);
}
const curveEnd = name => ANIM && ANIM[name] ? (ANIM[name].length - 1) / ANIM.fps : { close: 0.42, in_fwd: 0.55 }[name] || 1;

const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// The show's portal: a round, wobbling disc of liquid green. A thick bright lime rim, spiral arms of deep green
// winding into the middle, lighter swirls between them, a pale glowing heart, and the whole thing turning.
const FRAG = `
uniform float uT, uOpen, uSeed; varying vec2 vUv;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { return n2(p) * 0.55 + n2(p * 2.1 + 3.1) * 0.3 + n2(p * 4.3 + 7.7) * 0.15; }
void main() {
  vec2 p = vUv * 2.0 - 1.0; float a = atan(p.y, p.x), r = length(p);
  float edge = (0.9 + 0.028 * sin(a * 7.0 + uT * 3.1 + uSeed) + 0.02 * sin(a * 13.0 - uT * 4.7) + 0.035 * (fbm(vec2(a * 2.0, uT * 1.3)) - 0.5)) * uOpen;
  if (r > edge + 0.1) discard;
  float q = r / max(edge, 0.001);
  float tw = a * 2.0 + log(q + 0.08) * 4.5 + uT * 2.2;          // log spiral, two arms, turning
  float warp = fbm(vec2(q * 5.0 - uT * 0.7, a * 1.5 + uT * 0.4));
  float arm = 0.5 + 0.5 * sin(tw + warp * 3.0);
  float fine = 0.5 + 0.5 * sin(tw * 3.0 - q * 8.0 + warp * 4.0 - uT * 1.3);
  vec3 deep = vec3(0.04, 0.32, 0.04), mid = vec3(0.25, 0.75, 0.08), lime = vec3(0.62, 1.0, 0.18), core = vec3(0.92, 1.0, 0.62);
  vec3 col = mix(deep, mid, smoothstep(0.25, 0.85, arm));
  col = mix(col, lime, pow(fine, 4.0) * 0.55 * smoothstep(0.1, 0.7, q));
  col = mix(col, core, smoothstep(0.42, 0.0, q) * 0.85);       // glowing heart
  float rimIn = smoothstep(0.72, 0.9, q), rimOut = 1.0 - smoothstep(1.0, 1.1, q);
  col = mix(col, lime * 1.25, rimIn * 0.9);                    // thick bright rim
  col += vec3(0.3, 0.55, 0.08) * rimIn * rimOut * (0.7 + 0.3 * sin(a * 20.0 + uT * 6.0));
  float alpha = q < 1.0 ? 0.98 : rimOut * 0.8;
  gl_FragColor = vec4(col * 1.12, alpha);
}`;

// The Blender model, loaded once and shared by every gun in hand.
let MODEL = null; const waiting = [];
fetch(new URL('../models/portalgun.json', import.meta.url)).then(r => r.json()).then(j => {
  MODEL = j.parts.map(p => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3));
    if (p.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
    g.setIndex(p.idx); return { name: p.name, kind: p.kind, color: new THREE.Color(...p.color), geo: g };
  });
  for (const f of waiting.splice(0)) f();
}).catch(() => { });

export class PortalGun {
  constructor(scene, ctx) {
    this.scene = scene; this.ctx = ctx; this.portals = new Map(); this.shots = []; this.cd = 0; this.t = 0; this.nextSlot = 'A';
    this.mode = Math.max(0, DESTS.indexOf(localStorage.getItem('blockhaven_pgun_mode') || 'pair'));
    this.geo = new THREE.PlaneGeometry(1, 1);
    this.shotGeo = new THREE.SphereGeometry(0.16, 10, 8);
    this.shotMat = new THREE.MeshBasicMaterial({ color: 0x9dff3c, toneMapped: false });
    // the screen on the gun
    this.scr = document.createElement('canvas'); this.scr.width = 256; this.scr.height = 160;
    this.scrTex = new THREE.CanvasTexture(this.scr); this.scrTex.colorSpace = THREE.SRGBColorSpace; this.drawScreen();
    // where the portal will land
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.43, 0.5, 48), new THREE.MeshBasicMaterial({ color: 0x9dff3c, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    this.ring.renderOrder = 6; this.ring.visible = false; scene.add(this.ring);
    this.buildUI();
  }
  get dest() { return DESTS[this.mode]; }
  destName(d = this.dest) { return d === 'pair' ? 'Linked portals (here)' : d === 'rick' ? 'Junkhalo (Rick\'s garage)' : DIM_NAMES[d] || d; }
  setDest(d) {
    const i = DESTS.indexOf(d); if (i < 0) return; this.mode = i; localStorage.setItem('blockhaven_pgun_mode', d);
    this.drawScreen(); this.hudText(); this.ctx.tone(300 + i * 40, 0.08, 'square', 0.04);
  }
  drawScreen() {
    const g = this.scr.getContext('2d'), w = this.scr.width, h = this.scr.height;
    g.fillStyle = '#061a06'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(120,255,80,0.08)'; for (let y = 0; y < h; y += 6) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } // scanlines
    g.shadowColor = '#7dff3a'; g.shadowBlur = 14; g.fillStyle = '#9dff5a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 74px monospace'; g.fillText(CODE[this.dest] || '???', w / 2, h * 0.47);
    g.shadowBlur = 0; g.font = 'bold 20px monospace'; g.fillStyle = '#5fcf3a'; g.fillText(this.dest === 'pair' ? 'LINKED' : 'DIMENSION', w / 2, h * 0.84);
    this.scrTex.needsUpdate = true;
  }

  // ---- the gun in your hand ----
  handMesh() {
    const g = new THREE.Group(); g.userData.portalGun = true;
    const build = () => {
      for (const c of [...g.children]) g.remove(c);
      if (!MODEL) return this.fallback(g);
      for (const p of MODEL) {
        let m;
        if (p.kind === 'glow') m = this.glowMat || (this.glowMat = new THREE.MeshBasicMaterial({ color: 0x8dff3a, toneMapped: false }));
        else if (p.kind === 'glass') m = new THREE.MeshLambertMaterial({ color: p.color, transparent: true, opacity: 0.35, depthWrite: false });
        else if (p.kind === 'screen') m = new THREE.MeshBasicMaterial({ map: this.scrTex, toneMapped: false });
        else m = new THREE.MeshLambertMaterial({ color: p.color });
        const mesh = new THREE.Mesh(p.geo, m); if (p.kind === 'glass') mesh.renderOrder = 2; g.add(mesh);
      }
    };
    build(); if (!MODEL) waiting.push(build);
    g.scale.setScalar(0.8); g.position.z = 0.02; g.rotation.y = 0.05;
    return g;
  }
  fallback(g) { // simple boxes until the model has loaded
    const M = c => new THREE.MeshLambertMaterial({ color: c }), glow = this.glowMat || (this.glowMat = new THREE.MeshBasicMaterial({ color: 0x8dff3a, toneMapped: false }));
    const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); };
    box(0.1, 0.095, 0.27, M(0xdfe4e6), 0, 0, 0); box(0.07, 0.16, 0.085, M(0xdfe4e6), 0, -0.11, 0.075); box(0.06, 0.06, 0.2, glow, 0, 0.083, 0.01); box(0.06, 0.06, 0.04, glow, 0, 0, -0.21);
  }

  // ---- choosing where it goes: R opens the menu ----
  buildUI() {
    const st = document.createElement('style');
    st.textContent = `
#pgunHud { position: fixed; left: 50%; top: calc(50% + 34px); transform: translateX(-50%); font: 700 13px system-ui, sans-serif; color: #b8ff7a; text-shadow: 0 1px 2px #000, 0 0 8px #3a8f10; pointer-events: none; display: none; z-index: 15; white-space: nowrap; }
#pgunHud b { color: #e8ffcf; }
#pgunMenu { position: fixed; inset: 0; display: none; align-items: center; justify-content: center; background: rgba(0,12,0,0.55); z-index: 60; font-family: system-ui, sans-serif; }
#pgunMenu.on { display: flex; }
#pgunMenu .box { background: linear-gradient(#0d2a0b, #061505); border: 2px solid #6fff3a; border-radius: 14px; padding: 16px 18px 12px; box-shadow: 0 0 40px rgba(110,255,58,0.35); max-width: min(760px, 94vw); }
#pgunMenu h3 { margin: 0 0 4px; color: #b8ff7a; font-size: 20px; letter-spacing: 0.06em; }
#pgunMenu .hint { color: #7fbf5a; font-size: 12px; margin-bottom: 12px; }
#pgunMenu .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 8px; max-height: 62vh; overflow-y: auto; }
#pgunMenu button { text-align: left; background: #0a1f08; color: #dfffc8; border: 1px solid #2f6a1f; border-radius: 9px; padding: 8px 10px; cursor: pointer; font: inherit; }
#pgunMenu button:hover, #pgunMenu button.sel { border-color: #9dff5a; background: #15400f; box-shadow: 0 0 12px rgba(157,255,90,0.35); }
#pgunMenu button .c { display: block; font: 800 17px monospace; color: #9dff5a; }
#pgunMenu button .n { display: block; font-size: 13px; font-weight: 700; }
#pgunMenu button .a { display: block; font-size: 11px; color: #8fbf75; margin-top: 2px; }`;
    document.head.appendChild(st);
    this.hud = document.createElement('div'); this.hud.id = 'pgunHud'; document.body.appendChild(this.hud);
    const m = this.menu = document.createElement('div'); m.id = 'pgunMenu';
    this.fillMenu();
    document.body.appendChild(m);
    m.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { this.setDest(b.dataset.d); this.closeMenu(); } else if (e.target === m) this.closeMenu(); });
    addEventListener('keydown', e => {
      if (this.menuOn) {
        e.stopPropagation(); e.preventDefault();
        const cols = Math.max(1, Math.round(this.menu.querySelector('.grid').clientWidth / 173));
        const mv = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols, KeyD: 1, KeyA: -1, KeyS: cols, KeyW: -cols }[e.code];
        if (mv) { this.pick = Math.max(0, Math.min(DESTS.length - 1, this.pick + mv)); this.markPick(); }
        else if (e.code === 'Enter' || e.code === 'Space') { this.setDest(DESTS[this.pick]); this.closeMenu(); }
        else if (e.code === 'Escape' || e.code === 'KeyR') this.closeMenu();
        return;
      }
      if (e.code === 'KeyR' && !e.repeat && this.ctx.holding() && !/^(INPUT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) { e.preventDefault(); this.openMenu(); }
    }, true);
  }
  fillMenu() {
    const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    this.menu.innerHTML = `<div class="box"><h3>PORTAL GUN · WHERE TO?</h3><div class="hint">Click a place (or use the arrow keys and Enter). R or Esc closes.</div><div class="grid">${DESTS.map((d, i) => `<button data-d="${esc(d)}"><span class="c">${esc(CODE[d] || d.slice(1, 7).toUpperCase())}</span><span class="n">${esc(this.destName(d))}</span><span class="a">${esc(ABOUT[d] || '')}</span></button>`).join('')}</div></div>`;
  }
  // A dimension Rick and Morty just made up: it goes on the gun's list too.
  addDest(id, about) { if (!DESTS.includes(id)) DESTS.push(id); ABOUT[id] = String(about || '').slice(0, 60); CODE[id] = id.slice(1, 7).toUpperCase(); const saved = localStorage.getItem('blockhaven_pgun_mode'); if (saved === id) this.mode = DESTS.indexOf(id); if (this.menuOn) { this.fillMenu(); this.markPick(); } }
  openMenu() {
    this.fillMenu(); this.menuOn = true; this.pick = this.mode; this.markPick(); this.menu.classList.add('on');
    if (document.pointerLockElement) document.exitPointerLock();
    this.ctx.tone(520, 0.08, 'sine', 0.04);
  }
  closeMenu() { this.menuOn = false; this.menu.classList.remove('on'); this.ctx.relock && this.ctx.relock(); }
  markPick() { this.menu.querySelectorAll('button').forEach((b, i) => b.classList.toggle('sel', i === this.pick)); const s = this.menu.querySelectorAll('button')[this.pick]; if (s) s.scrollIntoView({ block: 'nearest' }); }
  hudText() { this.hud.innerHTML = `Portal → <b>${this.destName()}</b> · R to change`; }

  // ---- aiming: show where the portal will open ----
  aim() {
    const ctx = this.ctx, on = ctx.holding() && !this.menuOn;
    this.hud.style.display = on ? 'block' : 'none'; if (on && !this.hud.innerHTML) this.hudText();
    if (!on) { this.ring.visible = false; return; }
    const o = ctx.eye(new THREE.Vector3()), d = ctx.look(new THREE.Vector3()), hit = ctx.raycast(o, d, 70);
    const pl = hit && this.place(hit);
    if (!pl) { this.ring.visible = false; return; }
    this.ring.visible = true; this.ring.position.copy(pl.c).addScaledVector(pl.n, 0.03);
    this.ring.lookAt(pl.c.clone().add(pl.n)); this.ring.scale.set(W, pl.upright ? H : W * 1.15, 1);
    this.ring.material.opacity = 0.4 + 0.2 * Math.sin(this.t * 6);
  }

  // ---- shooting ----
  fire(sneak) {
    const ctx = this.ctx;
    if (sneak) { this.setDest(DESTS[(this.mode + 1) % DESTS.length]); ctx.toast('Portal gun: ' + this.destName() + '  (R for the full list)'); return; }
    if (this.cd > 0) return; this.cd = 0.5;
    const o = ctx.eye(new THREE.Vector3()), d = ctx.look(new THREE.Vector3()), hit = ctx.raycast(o, d, 70);
    ctx.tone(880, 0.06, 'sine', 0.05); setTimeout(() => ctx.tone(520, 0.12, 'triangle', 0.05), 50);
    const start = ctx.hand ? ctx.hand() : o.clone().addScaledVector(d, 0.6);
    const end = hit ? new THREE.Vector3(hit.x + 0.5 + hit.nx * 0.5, hit.y + 0.5 + hit.ny * 0.5, hit.z + 0.5 + hit.nz * 0.5) : o.clone().addScaledVector(d, 40);
    const mesh = new THREE.Mesh(this.shotGeo, this.shotMat); mesh.position.copy(start); this.scene.add(mesh);
    this.shots.push({ mesh, from: start.clone(), to: end, t: 0, dur: Math.max(0.08, start.distanceTo(end) / 70), hit });
  }
  // Where a portal opens for a block hit: on walls it hangs on the wall, standing on the ground below;
  // shot at the floor it stands up facing you; on a ceiling it lies flat.
  place(hit) {
    const ctx = this.ctx, p = ctx.player();
    if (hit.ny === 1) {
      const f = new THREE.Vector3(p.pos.x - (hit.x + 0.5), 0, p.pos.z - (hit.z + 0.5)); if (f.lengthSq() < 0.01) f.set(0, 0, 1); f.normalize();
      return { c: new THREE.Vector3(hit.x + 0.5, hit.y + 1 + H / 2 - 0.15, hit.z + 0.5), n: f, upright: true };
    }
    if (hit.ny === -1) return { c: new THREE.Vector3(hit.x + 0.5, hit.y - 0.03, hit.z + 0.5), n: new THREE.Vector3(0, -1, 0), upright: false };
    return { c: new THREE.Vector3(hit.x + 0.5 + hit.nx * 0.53, Math.max(hit.y + 0.5, ctx.groundAt(hit.x + hit.nx, hit.z + hit.nz) + H / 2 - 0.15), hit.z + 0.5 + hit.nz * 0.53), n: new THREE.Vector3(hit.nx, hit.ny, hit.nz), upright: true };
  }
  land(hit) {
    const ctx = this.ctx, { c, n: normal, upright } = this.place(hit);
    const world = this.dest !== 'pair', slot = world ? 'W' : this.nextSlot;
    if (!world) this.nextSlot = slot === 'A' ? 'B' : 'A';
    const o = { k: 'me:' + slot, owner: 'me', slot, dest: world ? this.dest : 'pair', c, n: normal, upright, wd: ctx.dim() };
    this.open(o);
    ctx.send({ t: 'pgun', op: 'open', slot, dest: o.dest, c: c.toArray().map(v => +v.toFixed(2)), n: normal.toArray().map(v => +v.toFixed(3)), up: upright ? 1 : 0 });
  }

  // ---- portals ----
  open(o) {
    const old = this.portals.get(o.k); if (old) this.remove(old);
    const mat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uOpen: { value: 0 }, uSeed: { value: Math.random() * 10 } }, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(this.geo, mat); mesh.scale.set(W, o.upright ? H : W * 1.25, 1); mesh.renderOrder = 5;
    mesh.position.copy(o.c); mesh.lookAt(o.c.clone().add(o.n));
    this.scene.add(mesh);
    const P = { ...o, mesh, mat, age: 0, life: o.life || (o.dest === 'pair' ? LIFE.pair : o.dest === 'blink' ? LIFE.blink : LIFE.world), closing: 0 };
    this.portals.set(o.k, P);
    if (o.dest !== 'blink' || o.loud) this.ctx.tone(140, 0.35, 'sawtooth', 0.03), setTimeout(() => this.ctx.tone(420, 0.25, 'sine', 0.04), 60);
    return P;
  }
  remove(P) { this.scene.remove(P.mesh); P.mat.dispose(); this.portals.delete(P.k); }
  close(P) { if (!P.closing) P.closing = 0.001; }
  // A quick portal for Rick and Morty popping in and out (no travel through it).
  blink(x, y, z) {
    const cam = this.ctx.camPos(), n = new THREE.Vector3(cam.x - x, 0, cam.z - z); if (n.lengthSq() < 0.01) n.set(0, 0, 1); n.normalize();
    this.open({ k: 'blink:' + Math.random(), owner: 'fx', dest: 'blink', c: new THREE.Vector3(x, y + H / 2 - 0.1, z), n, upright: true, wd: this.ctx.dim(), life: LIFE.blink });
  }

  // A splash of green goo off the rim as a portal tears open.
  burst(P) {
    const hh = (P.upright ? H : W * 1.25) / 2;
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2, u = new THREE.Vector3(Math.cos(a) * W / 2, Math.sin(a) * hh, 0).applyQuaternion(P.mesh.quaternion), o = u.clone().add(P.c);
      const out = u.clone().multiplyScalar(2.2).addScaledVector(P.n, 1.2 + Math.random());
      this.ctx.fx.emit({ x: o.x, y: o.y, z: o.z, vx: out.x, vy: out.y + 1, vz: out.z, life: 0.5 + Math.random() * 0.35, color: [0.5, 1, 0.25], grav: 5, drag: 1.5, glow: true, size: 0.12 });
    }
  }
  // Rick or Morty steps OUT of a portal: it tears open at (x, y, z) facing `toward` (or the camera), they come
  // through it with a hop and a lean (Blender-timed), then it snaps shut behind them.
  portalIn(m, toward, o = {}) {
    if (!m || !m.root) return null;
    if (m.rm && rmMove('in_stroll')) return this.arrive(m, toward, o);
    const x = m.pos.x, y = m.pos.y, z = m.pos.z, t = toward || this.ctx.camPos();
    const n = new THREE.Vector3(t.x - x, 0, t.z - z); if (n.lengthSq() < 0.01) n.set(0, 0, 1); n.normalize();
    const c = new THREE.Vector3(x, y + H / 2 - 0.1, z);
    this.open({ k: 'pin:' + m.id + ':' + Math.random(), owner: 'fx', dest: 'blink', c, n, upright: true, wd: this.ctx.dim(), life: 1.25, loud: true });
    (this.steps || (this.steps = [])).push({ m, base: new THREE.Vector3(x, y, z), n, t: 0, out: true, s0: m.root.scale.x || 1 });
    m.cineHide = true; m.vel && m.vel.set(0, 0, 0); m.cmd = null;
  }
  // A Blender-keyframed entrance (a different one most times): see ARRIVALS.
  arrive(m, toward, o) {
    const list = ARRIVALS[m.rm], last = (this.lastIn || (this.lastIn = {}))[m.rm];
    let v = o.v && rmMove(o.v) ? o.v : null;
    if (!v) { const opts = list.filter(([k]) => k !== last), tot = opts.reduce((a, [, w]) => a + w, 0); let r = Math.random() * tot; for (const [k, w] of opts) { r -= w; if (r <= 0) { v = k; break; } } v = v || opts[0][0]; }
    this.lastIn[m.rm] = v;
    const info = rmMove(v), base = o.b ? new THREE.Vector3(...o.b) : m.pos.clone();
    let n = o.n ? new THREE.Vector3(...o.n) : null;
    if (!n) { const t = toward || this.ctx.camPos(); n = new THREE.Vector3(t.x - base.x, 0, t.z - base.z); if (n.lengthSq() < 0.01) n.set(0, 0, 1); n.normalize(); }
    const sky = info.portal === 'sky';
    const c = sky ? new THREE.Vector3(base.x, base.y + 3.75, base.z) : new THREE.Vector3(base.x, base.y + H / 2 - 0.1, base.z), pn = sky ? new THREE.Vector3(0, -1, 0) : n;
    const P = this.open({ k: 'pin:' + m.id + ':' + Math.random(), owner: 'fx', dest: 'blink', c, n: pn, upright: !sky, wd: this.ctx.dim(), life: info.dur + 0.4, loud: true });
    const plane = new THREE.Plane(pn.clone(), -pn.dot(c)), mats = new Set();
    m.root.traverse(q => { if (q.isMesh) for (const mt of [].concat(q.material)) mats.add(mt); });
    if (m.skinMats) for (const mt of m.skinMats) mats.add(mt);
    for (const mt of mats) { mt.clippingPlanes = [plane]; mt.needsUpdate = true; }
    (this.steps || (this.steps = [])).push({ m, base, n, t: 0, v, info, P, plane, mats, ev: 0, s0: m.root.scale.x || 1, yaw0: Math.atan2(n.x, n.z) });
    m.move = { n: v, t: 0 }; m.arriving = true; m.cineHide = false; m.vel && m.vel.set(0, 0, 0); m.cmd = null;
    if (!o.b) this.ctx.send({ t: 'pgun', op: 'rmin', id: m.id, v, b: base.toArray().map(x => +x.toFixed(2)), n: n.toArray().map(x => +x.toFixed(3)) }); // friends see the same entrance
    return v;
  }
  // Cues inside an entrance.
  cue(S, what) {
    const ctx = this.ctx, m = S.m, P = S.P, fx = ctx.fx;
    if (what === 'close') this.close(P);
    else if (what === 'goo') this.burst(P);
    else if (what === 'shot') { // Rick fires back through the portal at whatever is chasing him
      const f = new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw)), a = m.pos.clone().addScaledVector(f, 0.7); a.y += 1.25;
      for (let i = 0; i < 10; i++) { const k = i / 10; fx.emit({ x: a.x + f.x * k * 1.6, y: a.y, z: a.z + f.z * k * 1.6, vx: f.x * 9, vy: 0, vz: f.z * 9, life: 0.18, color: [0.6, 1, 0.3], grav: 0, glow: true, size: 0.16 }); }
      ctx.tone(880, 0.07, 'square', 0.05); ctx.tone(220, 0.12, 'sawtooth', 0.04);
    } else if (what === 'tentacle') S.tent = this.tentacle(P, S.plane);
    else if (what === 'burp') {
      const h = m.pos.clone(); h.y += 1.6; h.addScaledVector(new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw)), 0.3);
      for (let i = 0; i < 8; i++) fx.emit({ x: h.x, y: h.y, z: h.z, vx: (Math.random() - 0.5) * 0.8 + Math.sin(m.yaw) * 0.8, vy: 0.6 + Math.random() * 0.4, vz: (Math.random() - 0.5) * 0.8 + Math.cos(m.yaw) * 0.8, life: 0.9, color: [0.75, 0.95, 0.55], grav: -0.4, drag: 2, glow: false, size: 0.16 });
      ctx.tone(95, 0.32, 'sawtooth', 0.06); ctx.tone(70, 0.4, 'square', 0.03);
    } else if (what === 'thud') {
      for (let i = 0; i < 14; i++) { const a = Math.random() * Math.PI * 2; fx.emit({ x: m.pos.x, y: m.pos.y + 0.1, z: m.pos.z, vx: Math.cos(a) * 2.5, vy: 0.8 + Math.random(), vz: Math.sin(a) * 2.5, life: 0.5, color: [0.55, 0.48, 0.38], grav: 4, drag: 2, glow: false, size: 0.13 }); }
      ctx.tone(70, 0.18, 'sine', 0.12);
    }
  }
  // Something on the other side reaches through after them... and gets its tip chopped off when the portal shuts.
  tentacle(P, plane) {
    const g = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ color: 0x7a3fa0, clippingPlanes: [plane] }), tipMat = new THREE.MeshLambertMaterial({ color: 0x9be24a, clippingPlanes: [plane] });
    const segs = []; let parent = g;
    for (let i = 0; i < 7; i++) { const sz = 0.36 - i * 0.04, seg = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(sz, sz, 0.32), i >= 5 ? tipMat : mat); box.position.z = 0.16; seg.add(box); seg.position.z = i ? 0.3 : 0; parent.add(seg); segs.push(seg); parent = seg; }
    g.position.copy(P.c).addScaledVector(P.n, -2.2); g.position.y -= 0.25; g.lookAt(g.position.clone().add(P.n));
    this.scene.add(g); this.ctx.tone(160, 0.4, 'sawtooth', 0.04);
    return { g, segs, t: 0, mats: [mat, tipMat], P };
  }
  tentStep(T, dt) {
    T.t += dt; const ext = Math.min(2.4, T.t * 5);
    T.g.position.copy(T.P.c).addScaledVector(T.P.n, -2.2 + ext); T.g.position.y -= 0.25;
    T.segs.forEach((s, i) => { s.rotation.y = Math.sin(T.t * 9 + i * 0.9) * 0.3; s.rotation.x = Math.cos(T.t * 7 + i) * 0.22 - 0.05; });
    if (!T.P.closing) return false;
    // chop! the stub snaps back, the cut-off tip flops on the ground squirming
    const tip = T.g.position.clone().addScaledVector(T.P.n, 0.6), fx = this.ctx.fx;
    for (let i = 0; i < 22; i++) fx.emit({ x: tip.x, y: tip.y, z: tip.z, vx: (Math.random() - 0.5) * 4, vy: Math.random() * 3, vz: (Math.random() - 0.5) * 4, life: 0.6, color: i % 2 ? [0.5, 0.25, 0.65] : [0.6, 1, 0.3], grav: 6, glow: i % 2 === 0, size: 0.12 });
    this.ctx.tone(1200, 0.05, 'square', 0.05); this.ctx.tone(300, 0.3, 'sawtooth', 0.05);
    this.scene.remove(T.g); T.g.traverse(q => q.geometry && q.geometry.dispose());
    const bit = this.tentacle(T.P, new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6)); bit.segs.slice(3).forEach(s => s.visible = false);
    bit.g.position.copy(tip); bit.vel = T.P.n.clone().multiplyScalar(2.2).add(new THREE.Vector3(0, 2.8, 0)); bit.life = 2.2;
    (this.debris || (this.debris = [])).push(bit);
    return true;
  }
  // ...and INTO one when they leave: done() runs once they're gone.
  portalOut(m, done) {
    if (!m || !m.root) { if (done) done(); return; }
    const f = new THREE.Vector3(Math.sin(m.yaw), 0, Math.cos(m.yaw)), base = m.pos.clone().addScaledVector(f, 1.0), n = f.clone().negate();
    this.open({ k: 'pout:' + m.id + ':' + Math.random(), owner: 'fx', dest: 'blink', c: new THREE.Vector3(base.x, base.y + H / 2 - 0.1, base.z), n, upright: true, wd: this.ctx.dim(), life: 0.85, loud: true });
    m.leaving = true; m.cmd = null;
    (this.steps || (this.steps = [])).push({ m, base, n, t: -0.25, out: false, s0: m.root.scale.x || 1, done });
  }
  // After the creatures moved this frame: pose whoever is stepping through a portal.
  lateUpdate(dt) {
    if (this.debris) for (const b of [...this.debris]) { // a chopped-off tentacle tip flopping about
      b.life -= dt; b.vel.y -= 14 * dt; b.g.position.addScaledVector(b.vel, dt);
      const gy = this.ctx.groundAt(Math.floor(b.g.position.x), Math.floor(b.g.position.z)); if (b.g.position.y < gy + 0.12) { b.g.position.y = gy + 0.12; b.vel.set(0, b.life > 1 && Math.random() < dt * 8 ? 2.5 : 0, 0); }
      b.segs.forEach((s, i) => { s.rotation.y = Math.sin(b.life * 16 + i) * 0.6; }); b.g.rotation.x += dt * 3;
      if (b.life <= 0) { this.scene.remove(b.g); b.g.traverse(q => q.geometry && q.geometry.dispose()); this.debris.splice(this.debris.indexOf(b), 1); }
    }
    if (!this.steps || !this.steps.length) return;
    for (const S of [...this.steps]) {
      const m = S.m; S.t += dt;
      if (S.info) { // a keyframed entrance
        const I = S.info, c = I.ch, fps = 60, g = (k, d) => { const v = sampleCh(c[k], S.t, fps); return v === null ? d : v; };
        const ev = I.ev || []; while (S.ev < ev.length && ev[S.ev][0] <= S.t) this.cue(S, ev[S.ev++][1]);
        if (S.tent && this.tentStep(S.tent, dt)) S.tent = null;
        const fwd = g('root.fwd', 0), lift = g('root.lift', 0), pitch = g('root.pitch', 0), spin = g('root.spin', 0), sy = g('root.sy', 1);
        m.pos.copy(S.base).addScaledVector(S.n, fwd); m.pos.y = S.base.y + lift; if (m.vel) m.vel.set(0, 0, 0); m.cmd = null;
        m.yaw = S.yaw0 + spin; m._ry = m.yaw;
        if (m.root) { m.root.position.copy(m.pos); m.root.visible = true; m.root.rotation.order = 'YXZ'; m.root.rotation.set(pitch, m.yaw, 0); m.root.scale.set(S.s0, S.s0 * sy, S.s0); }
        if (S.t >= I.dur || !m.root || m.deadT >= 0) {
          this.steps.splice(this.steps.indexOf(S), 1);
          for (const mt of S.mats) { mt.clippingPlanes = null; mt.needsUpdate = true; }
          if (m.root) { m.root.rotation.order = 'XYZ'; m.root.rotation.set(0, m.yaw, 0); m.root.scale.setScalar(S.s0); }
          m.pos.y = S.base.y + Math.max(0, lift); m.arriving = false;
          if (S.tent) { this.scene.remove(S.tent.g); S.tent = null; }
          if (!S.P.closing) this.close(S.P);
        }
        continue;
      }
      const fin = () => { this.steps.splice(this.steps.indexOf(S), 1); if (m.root) { m.root.scale.setScalar(S.s0); m.root.rotation.x = 0; } };
      if (S.out) {
        const fwd = curve('out_fwd', S.t), hop = curve('out_hop', S.t), sc = curve('out_scale', S.t), lean = curve('out_lean', S.t);
        m.pos.copy(S.base).addScaledVector(S.n, fwd + 1.1 - 1.5); m.pos.y = S.base.y + hop; if (m.vel) m.vel.set(0, 0, 0);
        m.yaw = Math.atan2(S.n.x, S.n.z); m.cineHide = fwd < -0.55;
        if (m.root) { m.root.position.copy(m.pos); m.root.visible = !m.cineHide; m.root.scale.setScalar(S.s0 * sc); m.root.rotation.x = lean; }
        if (S.t >= curveEnd('out_fwd')) { m.cineHide = false; fin(); }
      } else {
        const tt = Math.max(0, S.t), fwd = curve('in_fwd', tt), sc = curve('in_scale', tt);
        m.pos.copy(S.base).addScaledVector(S.n, fwd); if (m.vel) m.vel.set(0, 0, 0); m.yaw = Math.atan2(-S.n.x, -S.n.z);
        if (m.root) { m.root.position.copy(m.pos); m.root.visible = !m.cineHide; m.root.scale.setScalar(S.s0 * sc); m.root.rotation.x = 0.3 * Math.min(1, tt / 0.3); }
        if (fwd < -0.5) m.cineHide = true;
        if (tt >= curveEnd('in_fwd')) { fin(); if (S.done) S.done(); }
      }
    }
  }
  onNet(m, from) {
    if (m.op === 'rmin') { const mob = this.ctx.mob && this.ctx.mob(m.id); if (mob && Array.isArray(m.b) && Array.isArray(m.n)) this.portalIn(mob, null, { v: String(m.v), b: m.b.map(Number), n: m.n.map(Number) }); return; }
    const k = from + ':' + m.slot;
    if (m.op === 'close') { const P = this.portals.get(k); if (P) this.close(P); return; }
    if (m.op === 'open' && Array.isArray(m.c) && Array.isArray(m.n)) this.open({ k, owner: from, slot: String(m.slot), dest: String(m.dest), c: new THREE.Vector3(...m.c.map(Number)), n: new THREE.Vector3(...m.n.map(Number)), upright: !!m.up, wd: m.wd || this.ctx.dim() });
  }

  update(dt) {
    const ctx = this.ctx, here = ctx.dim(); this.t += dt; this.cd -= dt; this.useCD = (this.useCD || 0) - dt;
    this.aim();
    if (this.glowMat) this.glowMat.color.setHSL(0.27, 1, 0.55 + Math.sin(this.t * 6) * 0.08);
    for (const s of [...this.shots]) {
      s.t += dt; const f = Math.min(1, s.t / s.dur); s.mesh.position.lerpVectors(s.from, s.to, f);
      if (Math.random() < 0.8) ctx.fx.emit({ x: s.mesh.position.x, y: s.mesh.position.y, z: s.mesh.position.z, vx: 0, vy: 0, vz: 0, life: 0.25, color: [0.55, 1, 0.25], grav: 0, glow: true, size: 0.12 });
      if (f >= 1) { this.scene.remove(s.mesh); this.shots.splice(this.shots.indexOf(s), 1); if (s.hit) this.land(s.hit); else ctx.toast('Nothing to stick a portal to.'); }
    }
    const p = ctx.player(), body = new THREE.Vector3(p.pos.x, p.pos.y + 0.9, p.pos.z);
    for (const P of [...this.portals.values()]) {
      P.age += dt; P.mesh.visible = P.wd === here;
      if (P.age > P.life && !P.closing) this.close(P);
      if (P.closing) { P.closing += dt; if (P.closing > curveEnd('close')) { this.remove(P); continue; } }
      const open = P.closing ? curve('close', P.closing) : curve('open', P.age);
      P.spinT = (P.spinT || 0) + dt * curve('swirl', P.age);
      P.mat.uniforms.uT.value = P.spinT + (P.mat.uniforms.uSeed.value || 0); P.mat.uniforms.uOpen.value = Math.max(0, open);
      if (!P.burst && P.age > 0.05 && P.mesh.visible) { P.burst = true; this.burst(P); }
      if (!P.mesh.visible) continue;
      // green goo dripping off the rim
      if (Math.random() < dt * 14) { const a = Math.random() * Math.PI * 2, u = new THREE.Vector3(Math.cos(a) * W / 2 * 0.95, Math.sin(a) * (P.upright ? H : W * 1.25) / 2 * 0.95, 0).applyQuaternion(P.mesh.quaternion).add(P.c);
        ctx.fx.emit({ x: u.x, y: u.y, z: u.z, vx: P.n.x * 0.6, vy: 0.2, vz: P.n.z * 0.6, life: 0.6 + Math.random() * 0.4, color: [0.45, 1, 0.2], grav: 6, glow: true, size: 0.09 }); }
      // walking through
      if (P.dest === 'blink' || open < 0.9 || this.useCD > 0 || P.wd !== here) continue;
      const rel = body.clone().sub(P.c), dn = rel.dot(P.n);
      if (Math.abs(dn) > 0.55) continue;
      const local = rel.clone().applyQuaternion(P.mesh.quaternion.clone().invert());
      const hw = W / 2, hh = (P.upright ? H : W * 1.25) / 2;
      if ((local.x / hw) ** 2 + (local.y / hh) ** 2 > 1) continue;
      this.enter(P);
    }
  }
  enter(P) {
    const ctx = this.ctx, p = ctx.player();
    if (P.dest === 'pair') {
      const other = [...this.portals.values()].find(o => o.owner === P.owner && o.dest === 'pair' && o.slot !== P.slot && !o.closing);
      if (!other) { if (!this.hinted) { this.hinted = true; ctx.toast('Shoot a second portal to link this one to.'); } return; }
      this.useCD = 1.1;
      const out = other.c.clone().addScaledVector(other.n, 1.1);
      if (other.upright) out.y = other.c.y - H / 2 + 0.2; else out.y -= 2.2;
      const sp = Math.max(4, p.vel.length());
      ctx.teleport(out, Math.atan2(-other.n.x, -other.n.z), other.n.clone().multiplyScalar(other.upright ? sp * 0.6 : 0));
      ctx.tone(220, 0.3, 'sawtooth', 0.04); setTimeout(() => ctx.tone(660, 0.2, 'sine', 0.05), 80);
      ctx.flash();
    } else {
      this.useCD = 4; this.close(P);
      ctx.send({ t: 'pgun', op: 'close', slot: P.slot });
      ctx.tone(180, 0.5, 'sawtooth', 0.04);
      const r = ctx.travel(P.dest === 'rick' ? 'garage' : P.dest);
      if (typeof r === 'string' && !/^ok|falling|is going/.test(r)) ctx.toast(r.replace(/^the player is/, 'You\'re'));
    }
  }
}
