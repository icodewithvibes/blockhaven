// Physical debris: chunks of the blocks your powers smash fly out of the blast, tumble, bounce off the
// ground and walls, slide to a stop and crumble away. Sand and gravel left hanging over a hole fall as
// whole blocks and land as blocks again. One instanced mesh draws every chunk (no per-frame allocations).
import * as THREE from '../vendor/three.module.min.js';
import { BLOCKS, B, TYPE, LIQUID, PLANT, IS_LEAVES } from './blocks.js';
import { buildTiles } from './textures.js';

const MAX = 260;
const FALLS = new Set([B.SAND, B.RED_SAND, B.GRAVEL, B.MARS_SAND, B.MOON_DUST].filter(x => x !== undefined));
export const fallsAsBlock = id => FALLS.has(id);

// Average colour of each block's side texture (computed once, on first use).
let COL = null;
export function blockColor(id) {
  if (!COL) {
    COL = [];
    const { images } = buildTiles();
    for (const b of BLOCKS) {
      if (!b) continue;
      const d = images[b.side] || images[b.top] || []; let r = 0, g = 0, bl = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { r += d[i]; g += d[i + 1]; bl += d[i + 2]; n++; }
      COL[b.id] = n ? [r / n / 255, g / n / 255, bl / n / 255] : [0.5, 0.5, 0.5];
    }
  }
  return COL[id] || [0.5, 0.5, 0.5];
}

export class Debris {
  // ctx: { world(), setBlock(x,y,z,id), sound(kind) }
  constructor(scene, ctx) {
    this.ctx = ctx; this.list = []; this.free = [];
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    for (let i = 0; i < MAX; i++) this.free.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), s: 0.3, c: [1, 1, 1], life: 0, max: 0, land: 0, own: false, rest: false, bounces: 0 });
    this.m4 = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.sv = new THREE.Vector3(); this.tc = new THREE.Color();
  }
  // One chunk. o: { size, life, land: block id to re-place where it lands (falling sand), own: this client places it }
  spawn(x, y, z, vx, vy, vz, id, o = {}) {
    let d = this.free.pop();
    if (!d) { d = this.list.shift(); if (!d) return; } // reuse the oldest
    const c = blockColor(id), sh = 0.82 + Math.random() * 0.3;
    d.p.set(x, y, z); d.v.set(vx, vy, vz); d.s = o.size || 0.2 + Math.random() * 0.28;
    d.land = o.land || 0; d.own = !!o.own; d.rest = false; d.bounces = 0;
    d.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    const spin = d.land ? 0 : 6 + Math.hypot(vx, vy, vz) * 0.6;
    d.w.set((Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin);
    if (d.land) d.r.set(0, 0, 0);
    d.c[0] = Math.min(1, c[0] * sh); d.c[1] = Math.min(1, c[1] * sh); d.c[2] = Math.min(1, c[2] * sh);
    d.life = d.max = o.life || 2.6 + Math.random() * 2;
    this.list.push(d);
  }
  // A blast: blocks [x,y,z,id, ...] that just broke around (cx,cy,cz) fly outward; `force` ~ blast radius.
  burst(cx, cy, cz, force, cells) {
    const n = cells.length / 4, keep = Math.min(1, 34 / Math.max(1, n)); // cap the chunks per blast
    for (let i = 0; i < n; i++) {
      if (Math.random() > keep) continue;
      const x = cells[i * 4] + 0.5, y = cells[i * 4 + 1] + 0.5, z = cells[i * 4 + 2] + 0.5, id = cells[i * 4 + 3];
      if (!BLOCKS[id] || TYPE[id] === LIQUID || TYPE[id] === PLANT) continue;
      let dx = x - cx, dy = y - cy, dz = z - cz; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      // Closer to the centre = thrown harder; everything gets kicked upward a bit.
      const sp = (3 + force * 4.5) * (0.5 + Math.random() * 0.7) / Math.max(0.6, l / Math.max(1, force) + 0.4);
      const pieces = IS_LEAVES(id) ? 1 : 1 + (Math.random() < 0.5 ? 1 : 0);
      for (let k = 0; k < pieces; k++) this.spawn(x + (Math.random() - 0.5) * 0.6, y + (Math.random() - 0.5) * 0.6, z + (Math.random() - 0.5) * 0.6,
        dx * sp + (Math.random() - 0.5) * 2, Math.max(dy, 0.15) * sp + 3 + Math.random() * 4, dz * sp + (Math.random() - 0.5) * 2, id,
        { size: IS_LEAVES(id) ? 0.16 + Math.random() * 0.12 : undefined });
    }
  }
  update(dt) {
    const w = this.ctx.world(), L = this.list;
    const solid = (x, y, z) => w && w.isSolid(Math.floor(x), Math.floor(y), Math.floor(z));
    for (let i = L.length - 1; i >= 0; i--) {
      const d = L[i]; d.life -= dt;
      if (d.life <= 0) { L.splice(i, 1); this.free.push(d); continue; }
      if (!d.rest) {
        const p = d.p, v = d.v, h = d.s * 0.5;
        v.y -= 26 * dt; if (v.y < -50) v.y = -50;
        const ad = Math.max(0, 1 - 0.25 * dt); v.x *= ad; v.z *= ad;
        // Axis by axis so chunks bounce off walls as well as floors.
        p.x += v.x * dt; if (solid(p.x + Math.sign(v.x) * h, p.y, p.z)) { p.x -= v.x * dt; v.x *= -0.35; d.w.multiplyScalar(0.7); }
        p.z += v.z * dt; if (solid(p.x, p.y, p.z + Math.sign(v.z) * h)) { p.z -= v.z * dt; v.z *= -0.35; d.w.multiplyScalar(0.7); }
        p.y += v.y * dt;
        if (v.y < 0 && solid(p.x, p.y - h, p.z)) {
          p.y = Math.floor(p.y - h) + 1 + h;
          if (d.land) { this.place(d); L.splice(i, 1); this.free.push(d); continue; }
          const impact = -v.y;
          if (impact > 6 && d.bounces < 2 && this.ctx.sound) this.ctx.sound(Math.min(1, impact / 20));
          v.y = impact > 2.5 ? impact * 0.32 : 0; v.x *= 0.62; v.z *= 0.62; d.w.multiplyScalar(0.55); d.bounces++;
          if (v.y === 0 && Math.hypot(v.x, v.z) < 0.6) { d.rest = true; d.life = Math.min(d.life, 1.6 + Math.random() * 1.6); }
        } else if (v.y > 0 && solid(p.x, p.y + h, p.z)) { p.y -= v.y * dt; v.y *= -0.2; }
        d.r.x += d.w.x * dt; d.r.y += d.w.y * dt; d.r.z += d.w.z * dt;
      } else if (!solid(d.p.x, d.p.y - d.s * 0.5 - 0.05, d.p.z)) d.rest = false; // ground under it was dug away
    }
    // Write the instances: chunks crumble (shrink) over their last half second.
    const m = this.mesh, col = m.instanceColor.array;
    let n = 0;
    for (const d of L) {
      const k = Math.min(1, d.life / 0.5), s = d.s * (d.land ? 1 : k);
      this.q.setFromEuler(d.r); this.sv.set(s, s, s);
      this.m4.compose(d.p, this.q, this.sv); m.setMatrixAt(n, this.m4);
      col[n * 3] = d.c[0]; col[n * 3 + 1] = d.c[1]; col[n * 3 + 2] = d.c[2]; n++;
    }
    m.count = n;
    if (n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
  // A falling block lands: put it back as a block (only the player whose blast dropped it does, so it's sent once).
  place(d) {
    if (!d.own) return;
    const w = this.ctx.world(), x = Math.floor(d.p.x), y = Math.floor(d.p.y), z = Math.floor(d.p.z);
    for (let yy = y; yy < y + 3; yy++) { const id = w.getBlock(x, yy, z); if (!id || TYPE[id] === PLANT || TYPE[id] === LIQUID) { this.ctx.setBlock(x, yy, z, d.land); return; } }
  }
}
