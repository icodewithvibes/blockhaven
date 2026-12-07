// Rick's portal gun: shoot a swirling green portal onto any wall or floor and step through it.
// Two modes: "linked" (two portals in this world joined to each other) or a world (one portal that takes you there).
// Sneak + use cycles the destination. Rick and Morty's own portals use the same look (blink).
import * as THREE from '../vendor/three.module.min.js';
import { DIM_NAMES } from './space.js';

const DESTS = ['pair', 'earth', 'c137', 'cronen', 'rick', 'moon', 'rubra', 'amora', 'glacia', 'verdant', 'ember', 'velorum', 'kessa', 'tumble', 'halo'];
const W = 1.7, H = 2.7;           // portal size (blocks)
const LIFE = { pair: 150, world: 60, blink: 2.4 };

const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// A wobbly-edged oval of swirling greens with a bright rim and a pale glowing core.
const FRAG = `
uniform float uT, uOpen, uSeed; varying vec2 vUv;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 p = vUv * 2.0 - 1.0; float a = atan(p.y, p.x), r = length(p);
  float edge = (0.9 + 0.05 * sin(a * 9.0 + uT * 3.7 + uSeed) + 0.035 * sin(a * 15.0 - uT * 5.3) + 0.03 * n2(vec2(a * 3.0, uT * 2.0))) * uOpen;
  if (r > edge + 0.11) discard;
  float q = r / max(edge, 0.001);
  float tw = a + q * 5.5 - uT * 2.6;                       // the spiral
  float sw = 0.5 + 0.5 * sin(tw * 3.0 + n2(vec2(q * 6.0, a * 2.0 + uT)) * 2.5);
  float sw2 = 0.5 + 0.5 * sin(tw * 5.0 - q * 9.0 + uT * 1.5);
  vec3 deep = vec3(0.07, 0.42, 0.05), mid = vec3(0.36, 0.86, 0.12), hi = vec3(0.80, 1.0, 0.40), core = vec3(0.93, 1.0, 0.72);
  vec3 col = mix(deep, mid, sw);
  col = mix(col, hi, pow(sw2, 5.0) * 0.7);
  col = mix(col, core, smoothstep(0.5, 0.0, q) * 0.75);
  float rim = smoothstep(0.78, 0.97, q) * (1.0 - smoothstep(1.0, 1.12, q));
  col = mix(col, vec3(0.55, 1.0, 0.22), rim * 0.8);
  col += vec3(0.25, 0.5, 0.1) * rim;
  float alpha = q < 1.0 ? 0.98 : (1.0 - smoothstep(1.0, 1.12, q)) * 0.75;
  gl_FragColor = vec4(col * 1.15, alpha);
}`;

export class PortalGun {
  constructor(scene, ctx) {
    this.scene = scene; this.ctx = ctx; this.portals = new Map(); this.shots = []; this.cd = 0; this.t = 0; this.nextSlot = 'A';
    this.mode = Math.max(0, DESTS.indexOf(localStorage.getItem('blockhaven_pgun_mode') || 'pair'));
    this.geo = new THREE.PlaneGeometry(1, 1);
    this.shotGeo = new THREE.SphereGeometry(0.16, 10, 8);
    this.shotMat = new THREE.MeshBasicMaterial({ color: 0x9dff3c, toneMapped: false });
  }
  get dest() { return DESTS[this.mode]; }
  destName(d = this.dest) { return d === 'pair' ? 'Linked portals (here)' : d === 'rick' ? 'Junkhalo (Rick\'s garage)' : DIM_NAMES[d] || d; }

  // ---- the gun in your hand: grey-white body, handle, glowing green fluid tube on top ----
  handMesh() {
    const g = new THREE.Group(), M = (c, e) => new THREE.MeshLambertMaterial({ color: c, emissive: e || 0x000000 });
    const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
    const body = M(0xdfe4e6), dark = M(0x6d7478), glow = new THREE.MeshBasicMaterial({ color: 0x8dff3a, toneMapped: false });
    box(0.13, 0.12, 0.34, body, 0, 0.05, -0.06);            // body
    box(0.15, 0.14, 0.07, dark, 0, 0.05, -0.25);            // front cap
    box(0.07, 0.07, 0.03, glow, 0, 0.05, -0.29);            // emitter
    box(0.08, 0.17, 0.08, dark, 0, -0.07, 0.05);            // handle
    box(0.05, 0.03, 0.05, M(0xc23a2a), 0.06, 0.12, 0.02);   // dial
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.24, 10), glow); tube.rotation.x = Math.PI / 2; tube.position.set(0, 0.15, -0.04); g.add(tube);
    const cap1 = box(0.09, 0.09, 0.03, dark, 0, 0.15, 0.09), cap2 = box(0.09, 0.09, 0.03, dark, 0, 0.15, -0.17); void cap1; void cap2;
    g.scale.setScalar(0.95); g.rotation.y = 0.05; g.userData.portalGun = true; this.glowMat = glow;
    return g;
  }

  // ---- shooting ----
  fire(sneak) {
    const ctx = this.ctx;
    if (sneak) {
      this.mode = (this.mode + 1) % DESTS.length; localStorage.setItem('blockhaven_pgun_mode', this.dest);
      ctx.toast('Portal gun: ' + this.destName()); ctx.tone(300 + this.mode * 40, 0.08, 'square', 0.04); return;
    }
    if (this.cd > 0) return; this.cd = 0.5;
    const o = ctx.eye(new THREE.Vector3()), d = ctx.look(new THREE.Vector3()), hit = ctx.raycast(o, d, 70);
    ctx.tone(880, 0.06, 'sine', 0.05); setTimeout(() => ctx.tone(520, 0.12, 'triangle', 0.05), 50);
    const start = ctx.hand ? ctx.hand() : o.clone().addScaledVector(d, 0.6);
    const end = hit ? new THREE.Vector3(hit.x + 0.5 + hit.nx * 0.5, hit.y + 0.5 + hit.ny * 0.5, hit.z + 0.5 + hit.nz * 0.5) : o.clone().addScaledVector(d, 40);
    const mesh = new THREE.Mesh(this.shotGeo, this.shotMat); mesh.position.copy(start); this.scene.add(mesh);
    this.shots.push({ mesh, from: start.clone(), to: end, t: 0, dur: Math.max(0.08, start.distanceTo(end) / 70), hit });
  }
  land(hit) {
    const ctx = this.ctx, p = ctx.player();
    const n = new THREE.Vector3(hit.nx, hit.ny, hit.nz); let c, normal, upright = true;
    if (hit.ny === 1) { // shot at the ground: it opens standing up, facing you
      const f = new THREE.Vector3(p.pos.x - (hit.x + 0.5), 0, p.pos.z - (hit.z + 0.5)); if (f.lengthSq() < 0.01) f.set(0, 0, 1); f.normalize();
      c = new THREE.Vector3(hit.x + 0.5, hit.y + 1 + H / 2 - 0.15, hit.z + 0.5); normal = f;
    } else if (hit.ny === -1) { c = new THREE.Vector3(hit.x + 0.5, hit.y - 0.03, hit.z + 0.5); normal = n; upright = false; }
    else { c = new THREE.Vector3(hit.x + 0.5 + hit.nx * 0.53, Math.max(hit.y + 0.5, ctx.groundAt(hit.x + hit.nx, hit.z + hit.nz) + H / 2 - 0.15), hit.z + 0.5 + hit.nz * 0.53); normal = n; }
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
  onNet(m, from) {
    const k = from + ':' + m.slot;
    if (m.op === 'close') { const P = this.portals.get(k); if (P) this.close(P); return; }
    if (m.op === 'open' && Array.isArray(m.c) && Array.isArray(m.n)) this.open({ k, owner: from, slot: String(m.slot), dest: String(m.dest), c: new THREE.Vector3(...m.c.map(Number)), n: new THREE.Vector3(...m.n.map(Number)), upright: !!m.up, wd: m.wd || this.ctx.dim() });
  }

  update(dt) {
    const ctx = this.ctx, here = ctx.dim(); this.t += dt; this.cd -= dt; this.useCD = (this.useCD || 0) - dt;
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
      if (P.closing) { P.closing += dt; if (P.closing > 0.5) { this.remove(P); continue; } }
      const open = P.closing ? 1 - P.closing / 0.5 : Math.min(1, P.age / 0.45);
      P.mat.uniforms.uT.value = this.t; P.mat.uniforms.uOpen.value = open * (1 + 0.15 * Math.sin(Math.min(1, P.age / 0.45) * Math.PI)); // pops open a bit past full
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
