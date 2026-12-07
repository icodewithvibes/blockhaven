// The Straw Hats' two ships as voxel models (one block = one voxel), built here and sailed in pirate.js.
//   Going Merry:    a small caravel with a light wooden hull, white rails, one mast with a crow's nest, a white sail with
//                   the straw-hat Jolly Roger, a stern cabin, and the sheep's head figurehead with curly horns.
//   Thousand Sunny: a bigger brig with a lawn for a deck, a stern cabin with round windows, an observation room up the mast,
//                   and the sunflower-maned lion's head on the bow.
// Ship space: +z is the bow, +x the port side (the ship's left), y up. The deck surface is at y = D.
import * as THREE from '../vendor/three.module.min.js';

const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const SHADE = [0.86, 0.8, 1.0, 0.6, 0.92, 0.74];
class Vox {
  constructor() { this.m = new Map(); }
  k(x, y, z) { return x + ',' + y + ',' + z; }
  set(x, y, z, c) { this.m.set(this.k(x, y, z), [x, y, z, c]); }
  has(x, y, z) { return this.m.has(this.k(x, y, z)); }
  del(x, y, z) { this.m.delete(this.k(x, y, z)); }
  geometry() {
    const pos = [], nor = [], col = [], c = new THREE.Color();
    for (const [x, y, z, hex] of this.m.values()) {
      c.set(hex); const j = 0.94 + ((x * 73 + y * 37 + z * 19) & 7) * 0.012; // a little grain from block to block
      FACES.forEach(([nx, ny, nz], f) => {
        if (this.has(x + nx, y + ny, z + nz)) return;
        const s = SHADE[f] * j, r = c.r * s, g = c.g * s, b = c.b * s;
        // the face's four corners (a voxel spans x-0.5..x+0.5, y..y+1, z-0.5..z+0.5)
        const q = [];
        for (const [a, bb] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const v = nx ? [nx * 0.5, a * 0.5, bb * 0.5] : ny ? [a * 0.5, ny * 0.5, bb * 0.5] : [a * 0.5, bb * 0.5, nz * 0.5];
          q.push([x + v[0], y + 0.5 + v[1], z + v[2]]);
        }
        // wind the triangles so the face points outward
        const e1 = q[1].map((v, i) => v - q[0][i]), e2 = q[2].map((v, i) => v - q[0][i]);
        const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const flip = cr[0] * nx + cr[1] * ny + cr[2] * nz < 0;
        const tri = flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
        for (const i of tri) { pos.push(...q[i]); nor.push(nx, ny, nz); col.push(r, g, b); }
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeBoundingSphere();
    return g;
  }
}

// The straw-hat Jolly Roger, 9 wide x 9 tall (top row first). h hat, r red band, s skull, e eye, b bones, . nothing.
const ROGER = [
  '..hhhhh..',
  '.hhhhhhh.',
  'hrrrrrrrh',
  'b.sssss.b',
  '.bsesesb.',
  '..sssss..',
  '..bs.sb..',
  '.b.....b.',
  'b.......b',
];
const ROGER_COL = { h: '#e8c454', r: '#c8242a', s: '#141414', e: '#f8f6ee', b: '#141414' };
// Paint it on a sheet that lies in the x-y plane at depth z (centred on x = cx, top row at y = top).
function roger(v, cx, top, z) {
  for (let r = 0; r < ROGER.length; r++) for (let c = 0; c < 9; c++) { const ch = ROGER[r][c]; if (ch !== '.') v.set(cx + 4 - c, top - r, z, ROGER_COL[ch]); }
}

function hull(v, o) {
  const { half, HB, D, lower, band, upper, deck, deck2, rail } = o, out = [];
  for (let k = -half; k <= half; k++) {
    const f = k / half;
    let hb = f > 0.25 ? HB * Math.sqrt(Math.max(0, 1 - ((f - 0.25) / 0.8) ** 2)) : f < -0.8 ? HB * 0.88 : HB;
    const w = Math.max(1, Math.round(hb)); out[k + half] = w;
    const bot = -2 + (Math.abs(f) > 0.55 ? Math.round((Math.abs(f) - 0.55) * 5) : 0) + (Math.abs(f) > 0.9 ? 1 : 0);
    for (let i = -w; i <= w; i++) {
      const edge = Math.abs(i) === w, keel = Math.abs(i) <= w - 2 ? bot : bot + 1;
      for (let j = keel; j < D; j++) v.set(i, j, k, j === D - 1 && !edge ? ((i + k * 3) & 1 ? deck : deck2) : j <= 0 ? lower : j === D - 2 ? band : upper);
      if (edge || k === half || k === -half) v.set(i, D, k, rail);
    }
  }
  // close the rail across the bow and stern ends
  return out;
}
function mast(v, x, z, D, top, c) { for (let j = D; j <= D + top; j++) v.set(x, j, z, c); }

export function buildMerry() {
  const v = new Vox(), half = 10, D = 3;
  const W = hull(v, { half, HB: 3.4, D, lower: '#a87838', band: '#7a4a24', upper: '#dcc07a', deck: '#c49a5a', deck2: '#b88c50', rail: '#f2eee2' });
  // the stern cabin, with a door on the deck side and a little rail on its roof
  for (let k = -10; k <= -7; k++) for (let i = -2; i <= 2; i++) for (let j = D; j <= D + 2; j++) {
    const wall = Math.abs(i) === 2 || k === -7 || k === -10; if (!wall) continue;
    if (k === -7 && i === 0 && j < D + 2) continue;
    v.set(i, j, k, j === D + 1 && Math.abs(i) === 2 && k === -9 ? '#78c8f0' : '#ecdcaa');
  }
  for (let k = -11; k <= -7; k++) for (let i = -3; i <= 3; i++) v.set(i, D + 3, k, '#a0582a');
  for (let i = -3; i <= 3; i++) { v.set(i, D + 4, -11, '#f2eee2'); }
  // the helm: a wheel on a post
  v.set(0, D, -5, '#7a4a24'); v.set(0, D + 1, -5, '#7a4a24');
  for (const [a, b] of [[-1, 0], [1, 0], [0, 1], [0, -1], [-1, 1], [1, 1], [-1, -1], [1, -1]]) v.set(a, D + 2 + b, -5, Math.abs(a) + Math.abs(b) === 2 ? '#5a3418' : '#8a5a2e');
  v.del(0, D + 2, -5); v.set(0, D + 2, -5, '#c8a050');
  // the mast, crow's nest, yards, the sail with the Jolly Roger, and the black flag on top
  mast(v, 0, 1, D, 17, '#8a5a2e');
  for (let i = -1; i <= 1; i++) for (let k = 0; k <= 2; k++) if (i || k !== 1) { v.set(i, D + 13, k, '#a06a3a'); v.set(i, D + 14, k, '#a06a3a'); }
  for (let i = -5; i <= 5; i++) { v.set(i, D + 12, 1, '#8a5a2e'); v.set(i, D + 2, 1, '#8a5a2e'); }
  for (let j = D + 3; j <= D + 11; j++) for (let i = -5; i <= 5; i++) v.set(i, j, 2, '#f8f6ee');
  for (let j = D + 3; j <= D + 11; j++) for (let i = -4; i <= 4; i++) v.set(i, j, 3, '#f8f6ee'); // the sail bellies out in the wind
  roger(v, 0, D + 11, 3);
  for (let j = D + 16; j <= D + 17; j++) for (let k = 0; k >= -3; k--) v.set(0, j, k, '#141414');
  v.set(0, D + 16, -2, '#f8f6ee'); v.set(0, D + 17, -1, '#f8f6ee');
  // the jib: a triangle from the bowsprit to the mast
  for (let j = D + 3; j <= D + 11; j++) { const reach = Math.round((D + 11 - j) * 0.8); for (let k = 4; k <= 4 + reach; k++) if (k <= half + 2) v.set(0, j, k, '#f4f2e8'); }
  for (let k = half; k <= half + 3; k++) v.set(0, D, k, '#8a5a2e'); // bowsprit
  // the sheep's head figurehead: woolly white head, tan face, black eyes, and big curly yellow horns
  for (let k = half; k <= half + 1; k++) for (let j = D - 2; j <= D - 1; j++) v.set(0, j, k, '#f6f2ea');
  for (let k = half + 1; k <= half + 2; k++) for (let i = -1; i <= 1; i++) for (let j = D - 1; j <= D + 1; j++) v.set(i, j, k, '#f6f2ea');
  for (let i = -1; i <= 1; i++) for (let j = D - 1; j <= D; j++) v.set(i, j, half + 3, '#ecd8b0');
  v.set(-1, D, half + 3, '#141414'); v.set(1, D, half + 3, '#141414');
  for (const s of [-1, 1]) for (const [dj, dk] of [[1, 1], [1, 2], [0, 2], [-1, 2], [-1, 1], [0, 1]]) v.set(s * 2, D + dj, half + dk, '#e8c060');
  const mesh = new THREE.Mesh(v.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  return { name: 'the Going Merry', short: 'Going Merry', mesh, half, D, W, speed: 11, helm: { x: 0, z: -4 }, gang: { x: 2.2, z: 3 },
    block: (x, z) => (z < -6.4 && Math.abs(x) < 2.6) || Math.hypot(x, z - 1) < 0.8 || Math.hypot(x, z + 5) < 0.7,
    spots: [[1.6, 4, 0.4], [-1.6, 5, -0.4], [-2, -1, 1.4], [2, -2, -1.4], [0, 7, 0], [1.5, -3, 3.1], [-1, 1.5, 0]] };
}

export function buildSunny() {
  const v = new Vox(), half = 13, D = 4;
  const W = hull(v, { half, HB: 4.7, D, lower: '#a8642c', band: '#f2e6c4', upper: '#c07a3a', deck: '#5fbf4a', deck2: '#55b043', rail: '#7a4a22' });
  for (let k = -half; k <= half; k++) { const w = W[k + half]; for (const i of [-w, w]) v.set(i, D - 2, k, '#f2e6c4'); }
  // stern cabin with round blue windows and a red roof
  for (let k = -13; k <= -8; k++) for (let i = -3; i <= 3; i++) for (let j = D; j <= D + 3; j++) {
    const wall = Math.abs(i) === 3 || k === -8 || k === -13; if (!wall) continue;
    if (k === -8 && Math.abs(i) <= 0 && j < D + 2) continue;
    v.set(i, j, k, j === D + 2 && (k === -10 || k === -11 || (k === -8 && Math.abs(i) === 2)) ? '#78c8f0' : '#f0e6cc');
  }
  for (let k = -14; k <= -7; k++) for (let i = -4; i <= 4; i++) v.set(i, D + 4, k, '#c84a2a');
  // helm
  v.set(0, D, -6, '#7a4a22'); v.set(0, D + 1, -6, '#7a4a22');
  for (const [a, b] of [[-1, 0], [1, 0], [0, 1], [0, -1], [-1, 1], [1, 1], [-1, -1], [1, -1]]) v.set(a, D + 2 + b, -6, Math.abs(a) + Math.abs(b) === 2 ? '#5a3418' : '#a06a3a');
  v.set(0, D + 2, -6, '#e8c030');
  // a tangerine grove up front (Nami's), in two planters
  for (const s of [-1, 1]) { v.set(s * 3, D, 6, '#7a4a22'); v.set(s * 3, D + 1, 6, '#3e8e2e'); v.set(s * 3, D + 2, 6, '#3e8e2e'); v.set(s * 3 + s, D + 2, 6, '#ff9a20'); v.set(s * 3, D + 3, 6, '#3e8e2e'); }
  // the mast with the observation room, the big sail and the flag
  mast(v, 0, 2, D, 20, '#7a4a22');
  for (let i = -2; i <= 2; i++) for (let k = 0; k <= 4; k++) for (let j = D + 14; j <= D + 16; j++) if (Math.abs(i) === 2 || k === 0 || k === 4 || j !== D + 15) v.set(i, j, k, j === D + 15 && (i === 0 || k === 2) ? '#78c8f0' : '#f0e6cc');
  for (let i = -7; i <= 7; i++) { v.set(i, D + 13, 2, '#7a4a22'); v.set(i, D + 2, 2, '#7a4a22'); }
  for (let j = D + 3; j <= D + 12; j++) for (let i = -7; i <= 7; i++) v.set(i, j, 3, '#f8f6ee');
  for (let j = D + 3; j <= D + 11; j++) for (let i = -6; i <= 6; i++) v.set(i, j, 4, '#f8f6ee');
  roger(v, 0, D + 11, 4);
  for (let j = D + 19; j <= D + 20; j++) for (let k = 1; k >= -3; k--) v.set(0, j, k, '#141414');
  v.set(0, D + 19, -2, '#f8f6ee'); v.set(0, D + 20, -1, '#f8f6ee');
  // the lion figurehead: a round yellow face with a ring of orange and yellow petals for a mane
  const fk = half + 2, fy = D + 1;
  for (let k = half; k <= fk; k++) for (let j = D - 2; j <= D; j++) v.set(0, j, k, '#c07a3a');
  for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
    const r = Math.hypot(a, b);
    if (r <= 2.3) v.set(a, fy + b, fk + 1, '#ffd34a');
    else if (r <= 4.3) v.set(a, fy + b, fk, (Math.round(Math.atan2(b, a) * 3) & 1) ? '#ff8a1e' : '#ffb020');
  }
  v.set(-1, fy + 1, fk + 2, '#141414'); v.set(1, fy + 1, fk + 2, '#141414'); v.set(0, fy, fk + 2, '#c07020'); v.set(0, fy - 1, fk + 2, '#7a3a10'); v.set(-1, fy - 1, fk + 2, '#7a3a10'); v.set(1, fy - 1, fk + 2, '#7a3a10');
  const mesh = new THREE.Mesh(v.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true }));
  return { name: 'the Thousand Sunny', short: 'Thousand Sunny', mesh, half, D, W, speed: 15, helm: { x: 0, z: -5 }, gang: { x: 3.2, z: 0 },
    block: (x, z) => (z < -7.4 && Math.abs(x) < 3.6) || Math.hypot(x, z - 2) < 0.8 || Math.hypot(x, z + 6) < 0.7 || (Math.abs(z - 6) < 0.8 && Math.abs(Math.abs(x) - 3) < 0.8),
    spots: [[2, 4, 0.4], [-2, 5, -0.4], [-2.6, -1, 1.4], [2.6, -2, -1.4], [0, 9, 0], [2, -4, 3.1], [-1.4, 1, 0]] };
}
// Half-width of the walkable deck at ship-z, from the hull rows.
export function deckHalf(S, z) { const k = Math.round(z); if (k < -S.half || k > S.half) return -1; return S.W[k + S.half] - 0.7; }
