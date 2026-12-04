// Chunked voxel world: terrain generation, greedy meshing (low triangle count), raycasting.
import * as THREE from '../vendor/three.module.min.js';
import { BLOCKS, B, TYPE, OPQ, SOLID, LIQUID, OPAQUE, TRANSLUCENT } from './blocks.js';
import { Simplex, hash3 } from './noise.js';

export const CS = 16, H = 80, SEA = 28;
const PW = CS + 2, PL = PW * PW;

// ---------- Materials ----------
export function makeBlockMaterials(tex) {
  const shared = {
    uTex: { value: tex }, uDay: { value: 1 }, uFogColor: { value: new THREE.Color(0x88aaff) },
    uFogNear: { value: 40 }, uFogFar: { value: 64 },
  };
  const vs = `
    attribute vec2 aData;
    varying vec2 vUv; varying float vLayer; varying float vShade; varying float vFog;
    uniform float uFogNear; uniform float uFogFar;
    void main(){
      vUv = uv; vLayer = aData.x; vShade = aData.y;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      vFog = smoothstep(uFogNear, uFogFar, length(mv.xyz));
    }`;
  const fs = `
    precision highp sampler2DArray;
    uniform sampler2DArray uTex; uniform float uDay; uniform vec3 uFogColor; uniform float uAlphaMode;
    varying vec2 vUv; varying float vLayer; varying float vShade; varying float vFog;
    void main(){
      vec2 f = vec2(fract(vUv.x), 1.0 - fract(vUv.y));
      vec4 c = textureGrad(uTex, vec3(f, vLayer), dFdx(vUv), dFdy(vUv));
      if (uAlphaMode < 0.5 && c.a < 0.5) discard;
      float l = vShade > 2.5 ? 1.0 : vShade * (0.16 + 0.84 * uDay);
      vec3 col = mix(c.rgb * l, uFogColor, vFog);
      gl_FragColor = vec4(col, uAlphaMode < 0.5 ? 1.0 : c.a);
    }`;
  const opaque = new THREE.ShaderMaterial({ uniforms: { ...shared, uAlphaMode: { value: 0 } }, vertexShader: vs, fragmentShader: fs });
  const water = new THREE.ShaderMaterial({
    uniforms: { ...shared, uAlphaMode: { value: 1 } }, vertexShader: vs, fragmentShader: fs,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  return { opaque, water, shared };
}

// ---------- Geometry building ----------
class Builder {
  constructor() { this.pos = []; this.uv = []; this.data = []; this.idx = []; this.n = 0; }
  geometry() {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aData', new THREE.Float32BufferAttribute(this.data, 2));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

const FACE_SHADE = [[0.8, 0.8], [1.0, 0.55], [0.68, 0.68]]; // [axis][dir>0 ? 0 : 1]
const AO_CURVE = [0.45, 0.64, 0.82, 1.0];
const _c = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];

function emitQuad(b, d, dir, px, py, pz, w, h, tile, ao, emissive, yDrop, off) {
  const u = (d + 1) % 3, v = (d + 2) % 3;
  for (let k = 0; k < 4; k++) { _c[k][0] = px; _c[k][1] = py; _c[k][2] = pz; }
  _c[1][u] += w; _c[2][u] += w; _c[2][v] += h; _c[3][v] += h;
  const shade = FACE_SHADE[d][dir > 0 ? 0 : 1];
  const auv = [[0, 0], [w, 0], [w, h], [0, h]];
  for (let k = 0; k < 4; k++) {
    b.pos.push(_c[k][0] + off, _c[k][1] + off - yDrop, _c[k][2] + off);
    const au = auv[k][0], av = auv[k][1];
    if (d === 2) b.uv.push(au, av); else b.uv.push(av, au);
    b.data.push(tile, emissive ? 3.0 : shade * AO_CURVE[ao[k]]);
  }
  const i = b.n;
  const flip = ao[1] + ao[3] > ao[0] + ao[2];
  if (dir > 0) {
    if (flip) b.idx.push(i, i + 1, i + 3, i + 1, i + 2, i + 3);
    else b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  } else {
    if (flip) b.idx.push(i, i + 3, i + 1, i + 1, i + 3, i + 2);
    else b.idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
  }
  b.n += 4;
}

// Single cube geometry, used for the held block.
export function buildBlockGeometry(id) {
  const blk = BLOCKS[id], b = new Builder();
  const full = [3, 3, 3, 3];
  for (let d = 0; d < 3; d++) for (const dir of [1, -1]) {
    const p = [0, 0, 0]; p[d] = dir > 0 ? 1 : 0;
    const tile = d === 1 ? (dir > 0 ? blk.top : blk.bottom) : blk.side;
    emitQuad(b, d, dir, p[0], p[1], p[2], 1, 1, tile, full, blk.emissive, 0, -0.5);
  }
  return b.geometry();
}

function visible(a, n) {
  if (n === 0) return true;
  if (OPQ[n]) return false;
  if (a === n) return false;
  return true;
}
const aoV = (s1, s2, c) => (s1 && s2 ? 0 : 3 - (s1 + s2 + c));

// ---------- World ----------
export class World {
  constructor(seed, scene, mats) {
    this.seed = seed >>> 0;
    this.n1 = new Simplex(this.seed);
    this.n2 = new Simplex((this.seed ^ 0x5bd1e995) >>> 0);
    this.scene = scene; this.mats = mats;
    this.chunks = new Map();
    this.edits = new Map();
    this.pad = new Uint8Array(PL * H);
    this.mask = new Int32Array(H * CS);
    this.renderDist = 4;
    this.lastPC = null; this.genList = []; this.meshList = [];
    this.triangles = 0;
  }

  // --- terrain functions (deterministic from seed) ---
  heightAt(x, z) {
    const n = this.n1;
    let h = 32 + n.n2(x / 420, z / 420) * 10 + n.n2(x / 110, z / 110) * 7 + n.n2(x / 32, z / 32) * 2.5;
    const m = this.n2.n2(x / 260, z / 260);
    if (m > 0.15) h += (m - 0.15) * (m - 0.15) * 110;
    return Math.max(4, Math.min(H - 12, Math.floor(h)));
  }
  biomeAt(x, z) { return this.n2.n2(x / 500 + 100, z / 500 + 100); }
  treeAt(x, z) {
    const r = hash3(x, 0, z, this.seed);
    const forest = this.n1.n2(x / 140 + 300, z / 140 + 300);
    if (r > 0.006 + Math.max(0, forest) * 0.05) return 0;
    const h = this.heightAt(x, z);
    if (h <= SEA + 1 || h > 52 || this.biomeAt(x, z) > 0.35) return 0;
    return 4 + Math.floor(hash3(x, 1, z, this.seed) * 3);
  }

  key(cx, cz) { return cx + ',' + cz; }

  generate(cx, cz) {
    const data = new Uint8Array(CS * CS * H);
    const ox = cx * CS, oz = cz * CS, s = this.seed;
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const wx = ox + x, wz = oz + z;
      const h = this.heightAt(wx, wz);
      const desert = this.biomeAt(wx, wz) > 0.35;
      const snowy = h > 54;
      let top;
      if (h < SEA) top = this.n2.n2(wx / 30, wz / 30) > 0.3 ? B.GRAVEL : B.SAND;
      else if (h <= SEA + 1 && !snowy) top = B.SAND;
      else if (desert) top = B.SAND;
      else if (snowy) top = B.SNOW;
      else top = B.GRASS;
      const filler = top === B.SAND ? B.SAND : top === B.GRAVEL ? B.GRAVEL : B.DIRT;
      const maxY = Math.max(h, SEA);
      for (let y = 0; y <= maxY; y++) {
        let id;
        if (y === 0) id = B.BEDROCK;
        else if (y < h - 3) {
          id = B.STONE;
          const r = hash3(wx, y, wz, s);
          if (r < 0.012) id = B.COAL; else if (r < 0.018 && y < 40) id = B.IRON;
        } else if (y < h) id = filler;
        else if (y === h) id = top;
        else id = B.WATER;
        data[(y * CS + z) * CS + x] = id;
      }
    }
    // Trees (may overhang from neighbouring columns).
    for (let tz = -2; tz < CS + 2; tz++) for (let tx = -2; tx < CS + 2; tx++) {
      const wx = ox + tx, wz = oz + tz;
      const th = this.treeAt(wx, wz);
      if (!th) continue;
      const gy = this.heightAt(wx, wz);
      const put = (x, y, z, id, onlyAir) => {
        if (x < 0 || z < 0 || x >= CS || z >= CS || y >= H) return;
        const i = (y * CS + z) * CS + x;
        if (onlyAir && data[i]) return;
        data[i] = id;
      };
      for (let ly = gy + th - 2; ly <= gy + th + 1; ly++) {
        const rad = ly >= gy + th ? 1 : 2;
        for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
          if (Math.abs(dx) === rad && Math.abs(dz) === rad && (rad === 1 || hash3(wx + dx, ly, wz + dz, s) < 0.5)) continue;
          put(tx + dx, ly, tz + dz, B.LEAVES, true);
        }
      }
      for (let y = gy + 1; y <= gy + th; y++) put(tx, y, tz, B.LOG, false);
      put(tx, gy, tz, B.DIRT, false);
    }
    const ed = this.edits.get(this.key(cx, cz));
    if (ed) for (const [i, id] of ed) data[i] = id;
    const ch = { cx, cz, data, mesh: null, wmesh: null, dirty: true };
    this.chunks.set(this.key(cx, cz), ch);
    return ch;
  }

  getBlock(x, y, z) {
    if (y < 0) return B.BEDROCK;
    if (y >= H) return 0;
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS);
    const ch = this.chunks.get(cx + ',' + cz);
    if (!ch) return 0;
    return ch.data[(y * CS + (z - cz * CS)) * CS + (x - cx * CS)];
  }
  isLoaded(x, z) { return this.chunks.has(Math.floor(x / CS) + ',' + Math.floor(z / CS)); }
  isSolid(x, y, z) { return SOLID[this.getBlock(x, y, z)] === 1; }

  setBlock(x, y, z, id) {
    if (y < 0 || y >= H) return false;
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS);
    const lx = x - cx * CS, lz = z - cz * CS, idx = (y * CS + lz) * CS + lx;
    const k = this.key(cx, cz);
    let ed = this.edits.get(k);
    if (!ed) { ed = new Map(); this.edits.set(k, ed); }
    ed.set(idx, id);
    const ch = this.chunks.get(k);
    if (!ch) return true;
    ch.data[idx] = id;
    const touch = [[0, 0]];
    if (lx === 0) touch.push([-1, 0]); if (lx === CS - 1) touch.push([1, 0]);
    if (lz === 0) touch.push([0, -1]); if (lz === CS - 1) touch.push([0, 1]);
    if (touch.length === 3) touch.push([touch[1][0] + touch[2][0], touch[1][1] + touch[2][1]]);
    for (const [dx, dz] of touch) {
      const n = this.chunks.get(this.key(cx + dx, cz + dz));
      if (n) { n.dirty = true; if (this.canMesh(n)) this.buildMesh(n); }
    }
    return true;
  }

  serializeEdits() {
    const out = [];
    for (const [k, ed] of this.edits) {
      const [cx, cz] = k.split(',').map(Number);
      for (const [i, id] of ed) out.push(cx * CS + (i & 15), i >> 8, cz * CS + ((i >> 4) & 15), id);
    }
    return out;
  }
  loadEdits(arr) {
    if (!arr) return;
    for (let i = 0; i + 3 < arr.length; i += 4) {
      const x = arr[i], y = arr[i + 1], z = arr[i + 2], id = arr[i + 3];
      const cx = Math.floor(x / CS), cz = Math.floor(z / CS), k = this.key(cx, cz);
      let ed = this.edits.get(k); if (!ed) { ed = new Map(); this.edits.set(k, ed); }
      ed.set((y * CS + (z - cz * CS)) * CS + (x - cx * CS), id);
    }
  }
  // Apply a single remote edit (same as setBlock; kept separate for clarity).
  applyEdit(x, y, z, id) { return this.setBlock(x, y, z, id); }

  canMesh(ch) {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++)
      if (!this.chunks.has(this.key(ch.cx + dx, ch.cz + dz))) return false;
    return true;
  }

  buildMesh(ch) {
    const P = this.pad;
    for (let dz = -1; dz <= CS; dz++) for (let dx = -1; dx <= CS; dx++) {
      const ncx = ch.cx + (dx < 0 ? -1 : dx >= CS ? 1 : 0), ncz = ch.cz + (dz < 0 ? -1 : dz >= CS ? 1 : 0);
      const src = (ncx === ch.cx && ncz === ch.cz) ? ch : this.chunks.get(this.key(ncx, ncz));
      const lx = (dx + CS) % CS, lz = (dz + CS) % CS, base = (dz + 1) * PW + (dx + 1);
      if (!src) { for (let y = 0; y < H; y++) P[y * PL + base] = B.STONE; continue; }
      const sd = src.data;
      for (let y = 0; y < H; y++) P[y * PL + base] = sd[(y * CS + lz) * CS + lx];
    }
    const get = (x, y, z) => (y < 0 ? B.BEDROCK : y >= H ? 0 : P[y * PL + (z + 1) * PW + x + 1]);
    const op = new Builder(), wt = new Builder();
    const dims = [CS, H, CS], pos = [0, 0, 0], q = [0, 0, 0], mask = this.mask, ao = [3, 3, 3, 3];
    for (let d = 0; d < 3; d++) {
      const u = (d + 1) % 3, v = (d + 2) % 3, nu = dims[u], nv = dims[v];
      const occ = (du, dv) => { q[u] = pos[u] + du; q[v] = pos[v] + dv; return OPQ[get(q[0], q[1], q[2])]; };
      for (const dir of [1, -1]) {
        for (let s = 0; s < dims[d]; s++) {
          let n = 0, any = false;
          for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++, n++) {
            pos[d] = s; pos[u] = i; pos[v] = j;
            const a = get(pos[0], pos[1], pos[2]);
            if (a === 0) { mask[n] = 0; continue; }
            q[0] = pos[0]; q[1] = pos[1]; q[2] = pos[2]; q[d] += dir;
            const nb = get(q[0], q[1], q[2]);
            if (!visible(a, nb)) { mask[n] = 0; continue; }
            const blk = BLOCKS[a];
            const tile = d === 1 ? (dir > 0 ? blk.top : blk.bottom) : blk.side;
            let a0 = 3, a1 = 3, a2 = 3, a3 = 3;
            if (!blk.emissive && TYPE[a] !== LIQUID && TYPE[a] !== TRANSLUCENT) {
              const sum = occ(-1, 0), sup = occ(1, 0), svm = occ(0, -1), svp = occ(0, 1);
              a0 = aoV(sum, svm, occ(-1, -1)); a1 = aoV(sup, svm, occ(1, -1));
              a2 = aoV(sup, svp, occ(1, 1)); a3 = aoV(sum, svp, occ(-1, 1));
            }
            mask[n] = (tile + 1) | (a0 << 8) | (a1 << 10) | (a2 << 12) | (a3 << 14) |
              ((TYPE[a] === LIQUID || TYPE[a] === TRANSLUCENT ? 1 : 0) << 16) | ((blk.emissive ? 1 : 0) << 17) |
              ((TYPE[a] === LIQUID && d === 1 && dir > 0 ? 1 : 0) << 18);
            any = true;
          }
          if (!any) continue;
          for (let j = 0; j < nv; j++) {
            for (let i = 0; i < nu;) {
              n = j * nu + i;
              const k = mask[n];
              if (!k) { i++; continue; }
              ao[0] = (k >> 8) & 3; ao[1] = (k >> 10) & 3; ao[2] = (k >> 12) & 3; ao[3] = (k >> 14) & 3;
              const uni = ao[0] === ao[1] && ao[1] === ao[2] && ao[2] === ao[3];
              let w = 1, h = 1;
              if (uni) {
                while (i + w < nu && mask[n + w] === k) w++;
                outer: while (j + h < nv) {
                  for (let kk = 0; kk < w; kk++) if (mask[n + kk + h * nu] !== k) break outer;
                  h++;
                }
              }
              const p = [0, 0, 0]; p[d] = s + (dir > 0 ? 1 : 0); p[u] = i; p[v] = j;
              emitQuad((k >> 16) & 1 ? wt : op, d, dir, p[0], p[1], p[2], w, h, (k & 255) - 1, ao, (k >> 17) & 1, (k >> 18) & 1 ? 0.12 : 0, 0);
              for (let hh = 0; hh < h; hh++) for (let kk = 0; kk < w; kk++) mask[n + kk + hh * nu] = 0;
              i += w;
            }
          }
        }
      }
    }
    this.setMesh(ch, 'mesh', op.geometry(), this.mats.opaque, 0);
    this.setMesh(ch, 'wmesh', wt.geometry(), this.mats.water, 1);
    ch.dirty = false;
  }

  setMesh(ch, slot, geo, mat, order) {
    const old = ch[slot];
    if (old) { this.triangles -= old.geometry.index.count / 3; this.scene.remove(old); old.geometry.dispose(); ch[slot] = null; }
    if (!geo) return;
    const m = new THREE.Mesh(geo, mat);
    m.position.set(ch.cx * CS, 0, ch.cz * CS);
    m.matrixAutoUpdate = false; m.updateMatrix();
    m.renderOrder = order;
    this.triangles += geo.index.count / 3;
    this.scene.add(m);
    ch[slot] = m;
  }

  unload(ch) {
    this.setMesh(ch, 'mesh', null); this.setMesh(ch, 'wmesh', null);
    this.chunks.delete(this.key(ch.cx, ch.cz));
  }

  dispose() { for (const ch of [...this.chunks.values()]) this.unload(ch); }

  // Stream chunks around the player within a time budget (ms).
  update(px, pz, budgetMs = 6) {
    const pcx = Math.floor(px / CS), pcz = Math.floor(pz / CS), R = this.renderDist;
    const pk = pcx + ',' + pcz + ',' + R;
    if (pk !== this.lastPC) {
      this.lastPC = pk;
      const gen = [], mesh = [];
      for (let dz = -R - 1; dz <= R + 1; dz++) for (let dx = -R - 1; dx <= R + 1; dx++) {
        const d2 = dx * dx + dz * dz;
        if (d2 <= (R + 1.5) * (R + 1.5)) gen.push([pcx + dx, pcz + dz, d2]);
        if (d2 <= (R + 0.5) * (R + 0.5)) mesh.push([pcx + dx, pcz + dz, d2]);
      }
      gen.sort((a, b) => a[2] - b[2]); mesh.sort((a, b) => a[2] - b[2]);
      this.genList = gen; this.meshList = mesh;
      const lim = (R + 2.5) * (R + 2.5);
      for (const ch of [...this.chunks.values()]) {
        const dx = ch.cx - pcx, dz = ch.cz - pcz;
        if (dx * dx + dz * dz > lim) this.unload(ch);
      }
      this.meshSet = new Set(mesh.map(m => m[0] + ',' + m[1]));
      for (const ch of this.chunks.values()) {
        const inRange = this.meshSet.has(this.key(ch.cx, ch.cz));
        if (!inRange && (ch.mesh || ch.wmesh)) { this.setMesh(ch, 'mesh', null); this.setMesh(ch, 'wmesh', null); ch.dirty = true; }
      }
    }
    const t0 = performance.now();
    let pending = 0;
    for (const [cx, cz] of this.genList) {
      if (this.chunks.has(cx + ',' + cz)) continue;
      if (performance.now() - t0 > budgetMs) { pending++; break; }
      this.generate(cx, cz);
    }
    for (const [cx, cz] of this.meshList) {
      const ch = this.chunks.get(cx + ',' + cz);
      if (!ch || !ch.dirty || !this.canMesh(ch)) { if (!ch || ch.dirty) pending++; continue; }
      if (performance.now() - t0 > budgetMs) { pending++; break; }
      this.buildMesh(ch);
    }
    return pending;
  }

  // Ready when the chunks right around the player are meshed.
  readyAround(px, pz) {
    const pcx = Math.floor(px / CS), pcz = Math.floor(pz / CS);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const ch = this.chunks.get(this.key(pcx + dx, pcz + dz));
      if (!ch || ch.dirty) return false;
    }
    return true;
  }

  raycast(o, d, maxD, liquids = false) {
    let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
    const sx = d.x > 0 ? 1 : -1, sy = d.y > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1;
    const tdx = d.x !== 0 ? Math.abs(1 / d.x) : Infinity, tdy = d.y !== 0 ? Math.abs(1 / d.y) : Infinity, tdz = d.z !== 0 ? Math.abs(1 / d.z) : Infinity;
    let tmx = d.x !== 0 ? (d.x > 0 ? x + 1 - o.x : o.x - x) * tdx : Infinity;
    let tmy = d.y !== 0 ? (d.y > 0 ? y + 1 - o.y : o.y - y) * tdy : Infinity;
    let tmz = d.z !== 0 ? (d.z > 0 ? z + 1 - o.z : o.z - z) * tdz : Infinity;
    let nx = 0, ny = 0, nz = 0, t = 0;
    while (t <= maxD) {
      const id = this.getBlock(x, y, z);
      if (id && (liquids || TYPE[id] !== LIQUID)) return { x, y, z, nx, ny, nz, id };
      if (tmx < tmy && tmx < tmz) { x += sx; t = tmx; tmx += tdx; nx = -sx; ny = 0; nz = 0; }
      else if (tmy < tmz) { y += sy; t = tmy; tmy += tdy; nx = 0; ny = -sy; nz = 0; }
      else { z += sz; t = tmz; tmz += tdz; nx = 0; ny = 0; nz = -sz; }
    }
    return null;
  }

  findSpawn() {
    for (let r = 0; r < 400; r += 8) {
      for (let a = 0; a < 8; a++) {
        const x = Math.round(Math.cos(a * Math.PI / 4) * r) + 8, z = Math.round(Math.sin(a * Math.PI / 4) * r) + 8;
        const h = this.heightAt(x, z);
        if (h > SEA + 1 && h < 54 && !this.treeAt(x, z)) return { x: x + 0.5, y: h + 1, z: z + 0.5 };
        if (r === 0) break;
      }
    }
    return { x: 8.5, y: this.heightAt(8, 8) + 2, z: 8.5 };
  }
}
export { OPAQUE };
