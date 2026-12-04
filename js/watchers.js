// The Watchers. Tall, thin, black figures with white eyes that only come out at night.
// They hide behind tree trunks and lean out to stare at you. Look straight at one and it snaps back
// behind the tree. Walk over to the tree and there is nothing there. Sometimes one stands far off in
// a field... or right behind you. Harmless. Probably. Local to each player (everyone sees their own).
import * as THREE from '../vendor/three.module.min.js';
import { B } from './blocks.js';
import { playTone } from './audio.js';

const LOGS = new Set([B.LOG, B.BIRCH_LOG, B.SPRUCE_LOG, B.JUNGLE_LOG, B.ACACIA_LOG]);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

function figure() {
  // Far too tall and far too thin: about 3.3 blocks high, stick limbs, arms that hang past its knees,
  // long fingers, a narrow stretched head and two pale slits for eyes.
  const black = new THREE.MeshBasicMaterial({ color: 0x040406 });
  const eye = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const g = new THREE.Group(), lean = new THREE.Group(); g.add(lean);
  const box = (w, h, d, x, y, z, m = black, parent = lean) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); parent.add(b); return b; };
  box(0.08, 1.95, 0.08, 0.07, 0.975, 0); box(0.08, 1.95, 0.08, -0.07, 0.975, 0);          // long stick legs
  box(0.26, 0.95, 0.13, 0, 2.4, 0);                                                         // thin torso
  box(0.08, 0.2, 0.08, 0, 2.95, 0);                                                         // neck
  const arm = sx => {                                                                       // arms hang to the knees
    const a = new THREE.Group(); a.position.set(sx * 0.17, 2.82, 0); lean.add(a);
    box(0.06, 1.95, 0.06, 0, -0.97, 0, black, a);
    for (let i = 0; i < 3; i++) box(0.022, 0.32, 0.022, (i - 1) * 0.035, -2.08, 0.01 * i, black, a);   // long fingers
    return a;
  };
  const armL = arm(1), armR = arm(-1);
  const head = new THREE.Group(); head.position.set(0, 3.03, 0); lean.add(head);
  box(0.3, 0.58, 0.3, 0, 0.29, 0, black, head);
  const eL = box(0.09, 0.035, 0.02, 0.075, 0.36, 0.155, eye, head), eR = box(0.09, 0.035, 0.02, -0.075, 0.36, 0.155, eye, head);
  // A faint pale glow around the eyes, so they catch your attention from far off in the dark.
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.3), new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; void main(){ vec2 q = (vUv - 0.5) * vec2(2.0, 1.0); float a = 0.0; a += exp(-dot(q - vec2(0.25, 0.0), q - vec2(0.25, 0.0)) * 70.0); a += exp(-dot(q + vec2(0.25, 0.0), q + vec2(0.25, 0.0)) * 70.0); gl_FragColor = vec4(vec3(0.85, 0.9, 1.0) * a * 0.5, 1.0); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  halo.position.set(0, 0.36, 0.17); head.add(halo);
  g.userData = { lean, head, armL, armR, eyes: [eL, eR, halo], mats: [black, eye] };
  g.traverse(o => { if (o.isMesh) o.renderOrder = 1; });
  return g;
}

export class Watchers {
  constructor(scene, ctx) {
    this.scene = scene; this.ctx = ctx; this.list = []; this.cd = 6 + Math.random() * 8; this.enabled = true;
  }
  clear() { for (const w of this.list) this.scene.remove(w.g); this.list = []; }
  get watching() { return this.list.some(w => w.state !== 'gone'); }

  update(dt, camera, night) {
    const world = this.ctx.world(), p = this.ctx.player();
    if (!world || !p) return;
    if (!night || !this.enabled) { for (const w of this.list) this.vanish(w, true); this.list = this.list.filter(w => w.state !== 'gone'); this.cd = Math.max(this.cd, 6); return; }
    this.cd -= dt;
    if (this.cd <= 0 && this.list.length === 0) { this.cd = 10 + Math.random() * 18; if (!this.trySpawn(world, p)) this.cd = 2; }   // no spot found: try again soon
    const look = new THREE.Vector3(); camera.getWorldDirection(look);
    for (const w of this.list) this.tick(w, dt, camera, look, p, world);
    this.list = this.list.filter(w => { if (w.state === 'gone') { this.scene.remove(w.g); return false; } return true; });
  }

  trySpawn(world, p) {
    // Skip if the player is underground.
    const px = Math.floor(p.pos.x), pz = Math.floor(p.pos.z);
    for (let y = Math.floor(p.pos.y) + 2; y < 80; y++) { const id = world.getBlock(px, y, pz); if (id && !LOGS.has(id) && id !== B.LEAVES && id !== B.SPRUCE_LEAVES && id !== B.BIRCH_LEAVES && id !== B.JUNGLE_LEAVES && id !== B.ACACIA_LEAVES) return; }
    // Only ever behind a tree trunk, never out in the open.
    // Find a tree trunk 18-40 blocks away.
    // Sample spots around the player and search a small patch around each one for a trunk.
    for (let tries = 0; tries < 40; tries++) {
      // Mostly somewhere ahead of you (forward is -sin/-cos of yaw), so you have a chance to catch it peeking.
      // Anywhere around you (often behind or beside you), so you find it when you happen to look around.
      const a = Math.random() * Math.PI * 2, d = 13 + Math.random() * 16;
      const x0 = Math.floor(p.pos.x + Math.cos(a) * d), z0 = Math.floor(p.pos.z + Math.sin(a) * d);
      if (!world.isLoaded(x0, z0)) continue;
      for (let k = 0; k < 49; k++) {
      const x = x0 + (k % 7) - 3, z = z0 + Math.floor(k / 7) - 3;
      for (let y = Math.floor(p.pos.y) + 8; y > Math.floor(p.pos.y) - 10; y--) {
        if (LOGS.has(world.getBlock(x, y, z)) && LOGS.has(world.getBlock(x, y + 1, z)) && LOGS.has(world.getBlock(x, y + 2, z)) && !LOGS.has(world.getBlock(x, y - 1, z)) && world.getBlock(x, y - 1, z)) {
          // Lean out on a side where its head isn't buried in leaves and you can actually see it from here.
          const ax = x + 0.5 - p.pos.x, az = z + 0.5 - p.pos.z, al = Math.hypot(ax, az) || 1;
          const sides = Math.random() < 0.5 ? [1, -1] : [-1, 1];
          for (const side of sides) {
            const hx = x + 0.5 + ax / al * 0.62 - az / al * side * 0.8, hz = z + 0.5 + az / al * 0.62 + ax / al * side * 0.8;
            if (world.isSolid(Math.floor(hx), y + 2, Math.floor(hz)) || world.isSolid(Math.floor(hx), y + 3, Math.floor(hz))) continue;
            if (!this.clearView(world, p, hx, y + 3.2, hz)) continue;
            return this.add({ kind: 'tree', tree: V3(x + 0.5, y, z + 0.5), side });
          }
        }
      }
      }
    }
  }
  // Standing still in a gap between the trees ahead, half in shadow. Gone once you've had a good look.
  spawnGap(world, p) {
    const fwd = Math.atan2(-Math.cos(p.yaw), -Math.sin(p.yaw));
    for (let tries = 0; tries < 30; tries++) {
      const a = fwd + (Math.random() - 0.5) * 1.6, d = 14 + Math.random() * 12;
      const x = Math.floor(p.pos.x + Math.cos(a) * d), z = Math.floor(p.pos.z + Math.sin(a) * d);
      if (!world.isLoaded(x, z)) continue;
      for (let y = Math.floor(p.pos.y) + 6; y > Math.floor(p.pos.y) - 8; y--) {
        if (!world.isSolid(x, y, z)) continue;
        if (!world.isSolid(x, y + 1, z) && !world.isSolid(x, y + 2, z) && !world.isSolid(x, y + 3, z) && world.getBlock(x, y + 1, z) !== B.WATER
          && this.clearView(world, p, x + 0.5, y + 3.6, z + 0.5)) return this.add({ kind: 'field', near: true, pos: V3(x + 0.5, y + 1, z + 0.5) });
        break;
      }
    }
  }
  // Is there a clear line from the player's eyes to (tx, ty, tz)?
  clearView(world, p, tx, ty, tz) {
    const ex = p.pos.x, ey = p.pos.y + 1.6, ez = p.pos.z, d = Math.hypot(tx - ex, ty - ey, tz - ez), n = Math.ceil(d * 2);
    for (let i = 1; i < n; i++) { const t = i / n; if (world.isSolid(Math.floor(ex + (tx - ex) * t), Math.floor(ey + (ty - ey) * t), Math.floor(ez + (tz - ez) * t))) return false; }
    return true;
  }
  spawnField(world, p) {
    const a = Math.random() * Math.PI * 2, d = 42 + Math.random() * 14;
    const x = p.pos.x + Math.cos(a) * d, z = p.pos.z + Math.sin(a) * d;
    if (!world.isLoaded(x, z)) return;
    let y = 79; while (y > 1 && !world.isSolid(Math.floor(x), y, Math.floor(z))) y--;
    if (world.getBlock(Math.floor(x), y + 1, Math.floor(z)) === B.WATER) return;
    this.add({ kind: 'field', pos: V3(x, y + 1, z) });
  }
  spawnBehind(world, p) {
    const yaw = p.yaw, x = p.pos.x + Math.sin(yaw) * 7, z = p.pos.z + Math.cos(yaw) * 7;
    let y = Math.floor(p.pos.y) + 3; while (y > 1 && !world.isSolid(Math.floor(x), y - 1, Math.floor(z))) y--;
    if (world.isSolid(Math.floor(x), y, Math.floor(z)) || world.isSolid(Math.floor(x), y + 1, Math.floor(z))) return;
    this.add({ kind: 'behind', pos: V3(x, y, z) });
    playTone(55, 2.5, 'sine', 0.03);
  }
  add(o) {
    const g = figure(); this.scene.add(g);
    const w = { ...o, g, state: o.kind === 'tree' ? 'hidden' : 'stand', t: 0, off: 0, seenT: 0, life: 0, seen: false };
    w.t = o.kind === 'tree' ? 2 + Math.random() * 3 : 0;
    this.list.push(w); this.place(w, this.ctx.player());
    return w;
  }
  place(w, p) {
    const g = w.g;
    if (w.kind === 'tree') {
      // Stay on the far side of the trunk from the player, leaning out by `off`.
      const away = V3(w.tree.x - p.pos.x, 0, w.tree.z - p.pos.z).normalize(), side = V3(-away.z, 0, away.x).multiplyScalar(w.side);
      // Feet stay hidden behind the trunk; only the head and one shoulder lean out past the bark.
      g.position.copy(w.tree).addScaledVector(away, 0.62).addScaledVector(side, Math.min(w.off, 0.8) * 0.2);
      g.userData.lean.rotation.z = -w.side * w.off * 0.24;
      // The arm on the trunk side reaches up and curls its long fingers around the bark.
      const grip = w.side > 0 ? g.userData.armR : g.userData.armL, free = w.side > 0 ? g.userData.armL : g.userData.armR;
      grip.rotation.x = -w.off * 1.5; grip.rotation.z = -w.side * w.off * 0.6; free.rotation.x = 0; free.rotation.z = 0;
    } else g.position.copy(w.pos);
    // Body faces the player; the head tilts a little, curiously.
    const dx = p.pos.x - g.position.x, dz = p.pos.z - g.position.z;
    g.rotation.y = Math.atan2(dx, dz);
    // Head cocked far over, with a slow sway and now and then a sudden twitch.
    const tnow = performance.now() / 1000, tw = (Math.sin(tnow * 0.7 + w.life) > 0.985) ? Math.sin(tnow * 60) * 0.18 : 0;
    g.userData.head.rotation.z = Math.sin(tnow / 1.7) * 0.1 + (w.kind === 'tree' ? -w.side * 0.45 : 0.25) + tw;
  }
  lookedAt(w, camera, look) {
    const head = w.g.position.clone().add(V3(0, 3.3, 0)), to = head.sub(camera.position), d = to.length();
    return to.normalize().dot(look) > Math.cos(d < 25 ? 0.16 : 0.1);
  }
  vanish(w, quiet) { if (w.state === 'gone') return; w.state = 'gone'; if (!quiet) playTone(1900, 0.05, 'sine', 0.012); }

  tick(w, dt, camera, look, p, world) {
    w.life += dt;
    const dist = Math.hypot(p.pos.x - w.g.position.x, p.pos.z - w.g.position.z);
    const looked = this.lookedAt(w, camera, look);
    if (w.kind === 'tree') {
      // It only moves while you aren't watching: it leans out while you look elsewhere, so when you turn around
      // it's already there, peeking. Stare too long, or start walking toward it, and it slips back behind the
      // trunk and is gone before you get close enough to check.
      // "On screen" is a wide cone: it never moves while it's anywhere in view, only when you've turned away.
      const hp = w.g.position.clone(); hp.y += 3.3; const onScreen = hp.sub(camera.position).normalize().dot(look) > 0.72;
      if (looked && w.off > 0.2 && w.seenAt === undefined) w.seenAt = dist;
      const approaching = w.seenAt !== undefined && dist < w.seenAt - 2.5;
      if ((approaching || dist < 11) && w.state !== 'snap') { w.state = 'snap'; w.t = 0.3; }
      w.t -= dt;
      if (w.state === 'hidden') { w.off = Math.max(0, w.off - dt * 6); if (w.t <= 0 && !onScreen) { w.state = 'peek'; w.t = 14 + Math.random() * 12; } }
      else if (w.state === 'peek') {
        if (!onScreen) w.off = Math.min(0.8, w.off + dt * 0.7);   // creeps out only while unobserved
        if (looked && w.off > 0.2) { w.seenT += dt; if (w.seenT > 1.4) { w.state = 'snap'; w.t = 0.6; } }
        if (w.t <= 0) { w.state = 'hidden'; w.t = 3 + Math.random() * 4; }
      } else if (w.state === 'snap') { w.off = Math.max(0, w.off - dt * 10); if (w.off === 0) { w.t -= dt; if (w.t <= 0) return this.vanish(w, true); } }
      if (w.life > 90) return this.vanish(w, true);
    } else if (w.kind === 'field') {
      // Just standing there. Look away after seeing it... and it's gone.
      if (looked) { w.seen = true; w.seenT += dt; } else if (w.seen) return this.vanish(w);
      if (w.near && w.seenT > 1.2) return this.vanish(w);   // stared at long enough: it simply isn't there any more
      if (dist < (w.near ? 9 : 30) || w.life > 60) return this.vanish(w);
      w.g.userData.armL.rotation.x = w.g.userData.armR.rotation.x = 0;
    } else if (w.kind === 'behind') {
      if (looked || w.life > 6) { if (looked) playTone(2400, 0.06, 'square', 0.015); return this.vanish(w); }
    }
    // Eyes blink now and then.
    const blink = (w.life % 4.3) < 0.12;
    for (const e of w.g.userData.eyes) e.visible = !blink;
    this.place(w, p);
  }
}
