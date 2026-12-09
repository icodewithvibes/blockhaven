// Central City's street furniture and building details: voxel models made in Blender (models/flash_voxprops_blender.py,
// ambient occlusion baked into their colours), drawn here as one InstancedMesh per model and part. Where they stand
// comes from the map itself (centralProps() in flashworld.js), so they always line up with the blocks. Only props
// near the player are drawn: small ones (sills, meters) closer in than big ones (lamps, water towers).
import * as THREE from '../vendor/three.module.min.js';

const DIR = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
// Indoors the sun doesn't reach: those props are drawn unlit, with the baked Blender shading and the same per-face
// light as the blocks around them (tops brightest, undersides darkest).
const INDOOR = new Set(), SHADE = [0.8, 0.8, 1.0, 0.55, 0.9, 0.9];
const FAR = { sill: 40, windowac: 48, cornice: 60, manhole: 36, drain: 36, meter: 44, hydrant: 52, bin: 52, newsbox: 52, newsbox_red: 52,
  mailbox: 52, bench: 52, treegrate: 44, fireesc: 64, fireladder: 56, acunit: 70, vent: 56, dish: 70 };
// the furniture and equipment indoors: only drawn close by
for (const k of ['sofa', 'sofa_brown', 'armchair', 'coffeetable', 'tv', 'bookcase', 'floorlamp', 'fireplace', 'frame', 'plant', 'rug', 'counter', 'sink', 'counter_coffee',
  'stove', 'fridge', 'table', 'chair', 'stool', 'bed', 'bed_kid', 'desk', 'desk_office', 'chair_desk', 'filing', 'labbench', 'microscope', 'glassware', 'centrifuge',
  'computer', 'chalkboard', 'evidenceboard', 'watercooler', 'console', 'medbed', 'vitals', 'ivstand', 'serverrack', 'suitcase', 'espresso', 'pastrycase', 'cafetable', 'menuboard']) { FAR[k] = 34; INDOOR.add(k); }
const DEF_FAR = 96;
let MATS = null;
function mats() {
  if (!MATS) MATS = [
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    new THREE.MeshBasicMaterial({ vertexColors: true }),
    new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false }),
    new THREE.MeshBasicMaterial({ vertexColors: true }),
  ];
  return MATS;
}

export class VoxProps {
  constructor(root) { this.group = new THREE.Group(); root.add(this.group); this.geo = null; this.req = null; this.kinds = new Map(); this.at = null; this.t = 0; }
  load() {
    if (this.req) return this.req;
    this.req = fetch(new URL('../models/flash_voxprops.json', import.meta.url)).then(r => r.json()).then(J => {
      this.geo = {};
      for (const [name, parts] of Object.entries(J)) this.geo[name] = parts.map(pt => {
        const n = pt.p.length / 3, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
        for (let i = 0; i < n * 3; i++) { pos[i] = pt.p[i] / 16; col[i] = pt.c[i] / 255; }
        for (let t = 0; t < pt.n.length; t++) { const d = DIR[pt.n[t]]; for (let v = 0; v < 3; v++) nor.set(d, (t * 3 + v) * 3); }
        const inside = INDOOR.has(name) && pt.k === 0;
        if (inside) for (let t = 0; t < pt.n.length; t++) for (let i = t * 9; i < t * 9 + 9; i++) col[i] = Math.min(1, col[i] * SHADE[pt.n[t]] * 1.08);
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        return { g, k: inside ? 3 : pt.k };
      });
    }).catch(e => { console.warn('flash voxprops', e); this.geo = {}; });
    return this.req;
  }
  // list: [name, x, y, z, yaw] in world blocks; yaw turns the model's +z (its street side) toward (sin yaw, cos yaw).
  setList(list) {
    this.clear(); if (!this.geo) return;
    const by = new Map(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    for (const e of list) { if (this.geo[e[0]]) (by.get(e[0]) || by.set(e[0], []).get(e[0])).push(e); }
    for (const [name, es] of by) {
      const mtx = new Float32Array(es.length * 16), xz = new Float32Array(es.length * 2);
      es.forEach((e, i) => { q.setFromAxisAngle(up, e[4]); m.compose(p.set(e[1], e[2], e[3]), q, one); m.toArray(mtx, i * 16); xz[i * 2] = e[1]; xz[i * 2 + 1] = e[3]; });
      const meshes = this.geo[name].map(pt => { const im = new THREE.InstancedMesh(pt.g, mats()[pt.k], es.length); im.count = 0; im.frustumCulled = false; this.group.add(im); return im; });
      this.kinds.set(name, { mtx, xz, meshes, far: FAR[name] || DEF_FAR });
    }
    this.at = null;
  }
  clear() { for (const k of this.kinds.values()) for (const im of k.meshes) { this.group.remove(im); im.dispose(); } this.kinds.clear(); }
  // Refill the instance lists when the player has moved a few blocks (or once a second).
  update(dt, x, z) {
    this.t += dt;
    if (this.at && this.t < 1 && Math.hypot(x - this.at[0], z - this.at[1]) < 5) return;
    this.at = [x, z]; this.t = 0;
    for (const k of this.kinds.values()) {
      const f2 = k.far * k.far, n = k.xz.length / 2, dst = k.meshes[0].instanceMatrix.array; let c = 0;
      for (let i = 0; i < n; i++) {
        const dx = k.xz[i * 2] - x, dz = k.xz[i * 2 + 1] - z; if (dx * dx + dz * dz > f2) continue;
        dst.set(k.mtx.subarray(i * 16, i * 16 + 16), c * 16); c++;
      }
      for (const im of k.meshes) { if (im !== k.meshes[0]) im.instanceMatrix.array.set(dst.subarray(0, c * 16)); im.count = c; im.instanceMatrix.needsUpdate = true; }
    }
  }
}
