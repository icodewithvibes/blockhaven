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
  const black = new THREE.MeshBasicMaterial({ color: 0x050507 });
  const eye = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
  const g = new THREE.Group(), lean = new THREE.Group(); g.add(lean);
  const box = (w, h, d, x, y, z, m = black, parent = lean) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); parent.add(b); return b; };
  box(0.13, 1.45, 0.13, 0.09, 0.725, 0); box(0.13, 1.45, 0.13, -0.09, 0.725, 0);       // long legs
  box(0.42, 0.85, 0.22, 0, 1.87, 0);                                                    // narrow torso
  const armL = new THREE.Group(); armL.position.set(0.27, 2.25, 0); lean.add(armL); box(0.11, 1.55, 0.11, 0, -0.75, 0, black, armL);
  const armR = new THREE.Group(); armR.position.set(-0.27, 2.25, 0); lean.add(armR); box(0.11, 1.55, 0.11, 0, -0.75, 0, black, armR);
  const head = new THREE.Group(); head.position.set(0, 2.34, 0); lean.add(head);
  box(0.46, 0.5, 0.46, 0, 0.25, 0, black, head);
  const eL = box(0.13, 0.06, 0.02, 0.11, 0.27, 0.235, eye, head), eR = box(0.13, 0.06, 0.02, -0.11, 0.27, 0.235, eye, head);
  g.userData = { lean, head, armL, armR, eyes: [eL, eR], mats: [black, eye] };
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
    if (this.cd <= 0 && this.list.length === 0) { this.cd = 15 + Math.random() * 25; if (!this.trySpawn(world, p)) this.cd = 3; }   // no spot found: try again soon
    const look = new THREE.Vector3(); camera.getWorldDirection(look);
    for (const w of this.list) this.tick(w, dt, camera, look, p, world);
    this.list = this.list.filter(w => { if (w.state === 'gone') { this.scene.remove(w.g); return false; } return true; });
  }

  trySpawn(world, p) {
    // Skip if the player is underground.
    const px = Math.floor(p.pos.x), pz = Math.floor(p.pos.z);
    for (let y = Math.floor(p.pos.y) + 2; y < 80; y++) { const id = world.getBlock(px, y, pz); if (id && !LOGS.has(id) && id !== B.LEAVES && id !== B.SPRUCE_LEAVES && id !== B.BIRCH_LEAVES && id !== B.JUNGLE_LEAVES && id !== B.ACACIA_LEAVES) return; }
    const r = Math.random();
    if (r < 0.15) return this.spawnBehind(world, p);
    if (r < 0.3) return this.spawnField(world, p);
    // Find a tree trunk 18-40 blocks away.
    // Sample spots around the player and search a small patch around each one for a trunk.
    for (let tries = 0; tries < 40; tries++) {
      const a = Math.random() * Math.PI * 2, d = 13 + Math.random() * 20;
      const x0 = Math.floor(p.pos.x + Math.cos(a) * d), z0 = Math.floor(p.pos.z + Math.sin(a) * d);
      if (!world.isLoaded(x0, z0)) continue;
      for (let k = 0; k < 49; k++) {
      const x = x0 + (k % 7) - 3, z = z0 + Math.floor(k / 7) - 3;
      for (let y = Math.floor(p.pos.y) + 8; y > Math.floor(p.pos.y) - 10; y--) {
        if (LOGS.has(world.getBlock(x, y, z)) && LOGS.has(world.getBlock(x, y + 1, z)) && LOGS.has(world.getBlock(x, y + 2, z)) && !LOGS.has(world.getBlock(x, y - 1, z)) && world.getBlock(x, y - 1, z)) {
          return this.add({ kind: 'tree', tree: V3(x + 0.5, y, z + 0.5), side: Math.random() < 0.5 ? 1 : -1 });
        }
      }
      }
    }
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
      g.position.copy(w.tree).addScaledVector(away, 0.62).addScaledVector(side, w.off);
      g.userData.lean.rotation.z = -w.side * w.off * 0.35;
    } else g.position.copy(w.pos);
    // Body faces the player; the head tilts a little, curiously.
    const dx = p.pos.x - g.position.x, dz = p.pos.z - g.position.z;
    g.rotation.y = Math.atan2(dx, dz);
    g.userData.head.rotation.z = Math.sin(performance.now() / 1700) * 0.12 + (w.kind === 'tree' ? -w.side * 0.25 : 0.15);
  }
  lookedAt(w, camera, look) {
    const head = w.g.position.clone().add(V3(0, 2.5, 0)), to = head.sub(camera.position), d = to.length();
    return to.normalize().dot(look) > Math.cos(d < 25 ? 0.16 : 0.1);
  }
  vanish(w, quiet) { if (w.state === 'gone') return; w.state = 'gone'; if (!quiet) playTone(1900, 0.05, 'sine', 0.012); }

  tick(w, dt, camera, look, p, world) {
    w.life += dt;
    const dist = Math.hypot(p.pos.x - w.g.position.x, p.pos.z - w.g.position.z);
    const looked = this.lookedAt(w, camera, look);
    if (w.kind === 'tree') {
      // Walk up to the tree: nothing there.
      if (dist < 8) return this.vanish(w, true);
      w.t -= dt;
      if (w.state === 'hidden') { w.off = Math.max(0, w.off - dt * 6); if (w.t <= 0) { w.state = 'peek'; w.t = 6 + Math.random() * 10; } }
      else if (w.state === 'peek') {
        w.off = Math.min(0.62, w.off + dt * 0.5); // slowly leans out
        if (looked && w.off > 0.2) { w.seenT += dt; if (w.seenT > 0.25) { w.state = 'snap'; w.t = 1 + Math.random() * 2; playTone(70, 0.25, 'triangle', 0.035); } }
        else w.seenT = Math.max(0, w.seenT - dt);
        if (w.t <= 0) { w.state = 'hidden'; w.t = 3 + Math.random() * 4; }
      } else if (w.state === 'snap') { w.off = Math.max(0, w.off - dt * 9); if (w.off === 0) { w.t -= dt; if (w.t <= 0) this.vanish(w, true); } }
      if (w.life > 70) this.vanish(w, true);
    } else if (w.kind === 'field') {
      // Just standing there. Look away after seeing it... and it's gone.
      if (looked) { w.seen = true; w.seenT += dt; } else if (w.seen) return this.vanish(w);
      if (dist < 30 || w.life > 60) return this.vanish(w);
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
