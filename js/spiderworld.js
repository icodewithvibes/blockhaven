// New York, the Spider-Man world (fan content; the layout and every building are original).
// Only the ground lives here (dims.js asks for it); the cast, the villains, the story and the city activities are
// in spider.js. See docs/spider-world.md for the map.
//   The ground is low (street level y = 8) so towers can climb to y = 74.
//   Street grid: lots centred on multiples of 32. u = x - 32*round(x/32): |u| <= 9 lot, 10-11 sidewalk, 12-16 road.
//   Manhattan x -272..111, the river x 124..164 with two bridges, Queens x 165..304, the bay all round.
import { B } from './blocks.js';
import { hash3 } from './noise.js';

const CS = 16, H = 80;
export const G = 8;                                   // street surface; you stand at y = 9
const TOP = 74;                                       // the tallest roof
const WATER_TOP = G - 3;                              // river and bay surface block
const X0 = -272, X1 = 304, Z0 = -272, Z1 = 272;      // the land
const RIVER = [124, 164];
export const BRIDGES = [-48, 80];                     // z of each bridge's centre line
const PARK = { x0: -110, x1: -50, z0: -78, z1: 46 };

const cellOf = v => Math.round(v / 32);
// Landmark lots (cell i, j) and their builders. Everything else is a generic building (or a Queens house).
export const LOTS = {
  '0,0': 'square', '1,-1': 'bugle', '-1,2': 'oscorp', '2,2': 'lab', '3,-2': 'site', '-1,-3': 'church', '3,1': 'ring',
  '6,1': 'parker', '7,-1': 'school',
};
// Named spots the missions use: [x, z] (street level unless said).
export const SPOTS = {
  land: [2, 11], square: [0, 0],
  parker: [192, 32], parkerDoor: [192, 40], parkerRoof: [192, 32], peterRoom: [195, 30],
  school: [224, -32], busStop: [224, -21], oscorpDoor: [-32, 53], exhibit: [-32, 62], oscorp: [-32, 64],
  bugle: [32, -32], bugleDoor: [32, -21], editor: [32, -37],
  ring: [96, 32], ringOffice: [104, 26], docks: [118, 120],
  lab: [64, 64], site: [96, -64], crane: [88, -72], church: [-32, -96], bell: [-32, -88],
  park: [-80, -16],
};
export const OSCORP_TOP = TOP;                        // the helipad's floor is at y = TOP + 1
export const BUGLE_TOP = G + 48;

const inLand = (x, z) => x >= X0 && x <= X1 && z >= Z0 && z <= Z1;
const inRiver = (x, z) => x >= RIVER[0] && x <= RIVER[1];
const inPark = (x, z) => x >= PARK.x0 && x <= PARK.x1 && z >= PARK.z0 && z <= PARK.z1;
const onBridge = (x, z) => x >= 108 && x <= 180 && BRIDGES.some(b => Math.abs(z - b) <= 4);
export const queens = x => x >= 165;

// ---------- the generic Manhattan building on a lot ----------
const KINDS = ['glass', 'lime', 'brick', 'glass', 'brick', 'lime', 'brown'];
export function lotInfo(seed, i, j) {
  const key = i + ',' + j;
  if (LOTS[key]) return { special: LOTS[key] };
  const cx = i * 32, cz = j * 32;
  if (cx + 9 > 111 && cx - 9 < 165 || cx < X0 + 8 || cx > X1 - 8 || cz < Z0 + 8 || cz > Z1 - 8) return null;
  if (queens(cx - 9)) return { queens: true, k: hash3(i, 3, j, seed) };
  if (inPark(cx, cz)) return { park: true };
  const k = hash3(i, 7, j, seed), k2 = hash3(i, 9, j, seed);
  const d = Math.min(1, Math.hypot(cx - 10, cz + 10) / 230);
  let kind = KINDS[Math.floor(k * KINDS.length)];
  if (d > 0.75 && k2 < 0.5) kind = 'brown';
  let h = Math.round(24 + (1 - d) * 30 + k2 * 14);
  if (kind === 'brown') h = 9 + Math.floor(k2 * 5);
  if (kind === 'brick') h = Math.min(h, 34);
  h = Math.min(TOP - G - 2, Math.max(9, h));
  const tank = kind !== 'glass' && hash3(i, 11, j, seed) < 0.75;
  const tu = Math.round((hash3(i, 12, j, seed) - 0.5) * 8), tv = Math.round((hash3(i, 13, j, seed) - 0.5) * 8);
  return { kind, h, top: G + h, tank, tu, tv, lit: k2 };
}
// The footprint's half-width at height y (setbacks on the tall ones).
function extent(L, y) {
  const f = (y - G) / L.h;
  if (L.h > 38 && f > 0.82) return 5;
  if (L.h > 30 && f > 0.6) return 7;
  return 9;
}

export function spiderHeight(world, x, z) {
  if (!inLand(x, z) || (inRiver(x, z) && !onBridge(x, z))) return WATER_TOP - 3;
  return G;
}

export function generateSpider(world, cx, cz) {
  const data = new Uint8Array(CS * CS * H), ox = cx * CS, oz = cz * CS, s = world.seed;
  const set = (x, y, z, id) => { if (y > 0 && y < H && x >= 0 && z >= 0 && x < CS && z < CS) data[(y * CS + z) * CS + x] = id; };
  const put = (x, y, z, id) => set(x - ox, y, z - oz, id);
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) column(set, world, s, x, z, ox + x, oz + z);
  // landmarks (each stamps a box of blocks; only the part inside this chunk is kept)
  for (const [key, kind] of Object.entries(LOTS)) {
    const [i, j] = key.split(',').map(Number), lx = i * 32, lz = j * 32;
    if (lx + 16 < ox || lx - 16 > ox + CS || lz + 16 < oz || lz - 16 > oz + CS) continue;
    BUILD[kind](put, lx, lz, s);
  }
  return data;
}

// ---------- one column of the city ----------
function column(set, world, s, x, z, wx, wz) {
  set(x, 0, z, B.BEDROCK);
  // the bay and the river
  if (!inLand(wx, wz) || inRiver(wx, wz)) {
    const bed = 2 + (hash3(wx, 1, wz, s) < 0.3 ? 1 : 0);
    for (let y = 1; y <= bed; y++) set(x, y, z, y === bed ? B.SAND : B.STONE);
    for (let y = bed + 1; y <= WATER_TOP; y++) set(x, y, z, B.WATER);
    bridge(set, x, z, wx, wz); // the deck, towers and cables stand in the water
    return;
  }
  for (let y = 1; y < G; y++) set(x, y, z, y < G - 3 ? B.STONE : B.DIRT);
  const i = cellOf(wx), j = cellOf(wz), u = wx - i * 32, v = wz - j * 32, au = Math.abs(u), av = Math.abs(v);
  // the riverbanks: a promenade with a railing (and the bridge approaches run across it)
  if ((wx > 111 && wx < RIVER[0]) || (wx > RIVER[1] && wx < 176)) {
    const rail = wx === RIVER[0] - 1 || wx === RIVER[1] + 1;
    const lawn = wx > RIVER[1] + 3 && !onBridge(wx, wz);
    set(x, G, z, onBridge(wx, wz) ? (Math.abs(wz - BRIDGES.find(b => Math.abs(wz - b) <= 4)) === 0 && wx % 4 < 2 ? B.NY_LINE : B.NY_ROAD) : lawn ? B.GRASS : B.NY_WALK);
    if (rail && !onBridge(wx, wz)) set(x, G + 1, z, B.FENCE);
    if (lawn && hash3(wx, 70, wz, s) < 0.03 && wx > RIVER[1] + 5) tree(set, x, G, z, hash3(wx, 71, wz, s));
    if (!rail && !lawn && !onBridge(wx, wz) && wz % 12 === 0 && wx === 118) lamp(set, x, z);
    bridge(set, x, z, wx, wz);
    return;
  }
  // the park
  if (inPark(wx, wz)) { park(set, s, x, z, wx, wz); return; }
  // streets
  const roadX = au >= 12, roadZ = av >= 12, walk = !roadX && !roadZ && (au >= 10 || av >= 10);
  const Q = queens(wx);
  if (roadX || roadZ) {
    let id = B.NY_ROAD;
    if (roadX && !roadZ && au === 16 && ((wz % 4) + 4) % 4 < 2) id = B.NY_LINE;
    else if (roadZ && !roadX && av === 16 && ((wx % 4) + 4) % 4 < 2) id = B.NY_LINE;
    else if (!Q && roadX && !roadZ && av >= 10 && (wx & 1)) id = B.CROSSWALK;   // zebra crossings at the corners
    else if (!Q && roadZ && !roadX && au >= 10 && (wz & 1)) id = B.CROSSWALK;
    set(x, G, z, id);
    return;
  }
  if (walk) {
    set(x, G, z, Q ? B.STONE_BRICK : B.NY_WALK);
    // street lamps and little trees on the corners of the sidewalk
    if ((au === 11 || av === 11) && (au === 11 ? v : u) % 8 === 0 && !(au === 11 && av === 11)) lamp(set, x, z);
    // fire escapes hang off the +x face of brick buildings, over the sidewalk
    if (!Q && u === 10 && av <= 3) { const L = lotInfo(s, i, j); if (L && L.kind === 'brick') for (let y = G + 4; y < L.top - 1; y++) if ((y - G - 1) % 3 === 0 || (av === 3 && Math.sign(v || 1) === (((y - G - 1) / 3 | 0) % 2 ? 1 : -1))) set(x, y, z, B.FIRE_ESCAPE); } // landings at each floor, the ladder zig-zags between ends
    if (Q && (au === 10 || av === 10) && (au === 10 ? v : u) % 6 === 3 && hash3(wx, 72, wz, s) < 0.6) tree(set, x, G, z, hash3(wx, 73, wz, s));
    return;
  }
  // a lot
  const L = lotInfo(s, i, j);
  if (!L || L.special) { set(x, G, z, B.NY_WALK); return; }
  if (L.queens) { queensLot(set, s, x, z, wx, wz, i, j, u, v, L); return; }
  building(set, s, x, z, u, v, au, av, i, j, L);
}

function lamp(set, x, z) {
  for (let y = G + 1; y <= G + 4; y++) set(x, y, z, B.LAMP_POST); // a slim cast-iron post
  set(x, G + 5, z, B.LANTERN);
}
function tree(set, x, h, z, k) {
  const t = 4 + Math.floor(k * 3);
  for (let y = 1; y <= t; y++) set(x, h + y, z, B.LOG);
  for (let dy = t - 2; dy <= t + 1; dy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    if (Math.abs(dx) + Math.abs(dz) + Math.max(0, dy - t) * 2 <= 3 && !(dx === 0 && dz === 0 && dy <= t)) set(x + dx, h + dy, z + dz, B.LEAVES);
  }
}

// ---------- the park: lawns, trees, a pond, paths and a bandstand ----------
function park(set, s, x, z, wx, wz) {
  const cx = (PARK.x0 + PARK.x1) / 2, cz = (PARK.z0 + PARK.z1) / 2;
  const edge = wx === PARK.x0 || wx === PARK.x1 || wz === PARK.z0 || wz === PARK.z1;
  const pond = Math.hypot((wx + 88) / 1.4, wz + 40) < 11;
  const ring = Math.abs(Math.hypot((wx - cx) / 0.6, wz - cz) - 46) < 1.6, cross = Math.abs(wx - cx) < 1.5 || Math.abs(wz - 10) < 1.5;
  const band = Math.hypot(wx + 70, wz - 10) < 4;
  if (pond) { set(x, G - 1, z, B.SAND); set(x, G, z, B.WATER); return; }
  set(x, G, z, ring || cross || band ? B.PATH : B.GRASS);
  if (edge) { set(x, G + 1, z, (wx + wz) % 6 === 0 ? B.STONE_BRICK : B.FENCE); return; }
  if (band) { // the bandstand: a round stage, posts and a roof
    const r = Math.hypot(wx + 70, wz - 10);
    set(x, G + 1, z, B.PLANKS);
    if (r > 3 && (wx + wz) % 2 === 0) for (let y = G + 2; y <= G + 5; y++) set(x, y, z, B.FENCE);
    set(x, G + 6, z, B.ROOF_RED); if (r < 2) set(x, G + 7, z, B.ROOF_RED);
    return;
  }
  if (ring || cross) { if (hash3(wx, 74, wz, s) < 0.04) set(x, G + 1, z, B.PLANKS); return; } // benches
  const r = hash3(wx, 70, wz, s);
  if (r < 0.022 && !pond) tree(set, x, G, z, hash3(wx, 71, wz, s));
  else if (r > 0.93) set(x, G + 1, z, r > 0.985 ? B.FLOWER_RED : r > 0.975 ? B.FLOWER_YELLOW : B.TALL_GRASS);
}

// ---------- a generic Manhattan building ----------
function building(set, s, x, z, u, v, au, av, i, j, L) {
  const m = Math.max(au, av), along = au >= av ? v : u, faceX = au >= av;
  set(x, G, z, B.NY_WALK);
  const top = L.top, par = { glass: B.STONE_BRICK, brown: B.BROWNSTONE, brick: B.NY_BRICK, lime: B.LIMESTONE }[L.kind];
  for (let y = G + 1; y <= top; y++) {
    const e = extent(L, y);
    if (m > e) { if (m === extent(L, y - 1)) set(x, y, z, par); break; } // the parapet round a setback roof
    const roof = y === top || m > extent(L, y + 1);
    set(x, y, z, roof ? (m === e ? par : B.TAR_ROOF) : m < e ? B.STONE : facade(L, y, along, faceX, u, v, i, j, s));
  }
  if (m === extent(L, top)) set(x, top + 1, z, L.kind === 'brick' || L.kind === 'brown' ? B.CORNICE : par);
  // a water tower on the roof
  if (L.tank && Math.abs(u - L.tu) <= 1 && Math.abs(v - L.tv) <= 1) {
    const du = u - L.tu, dv = v - L.tv, T = top, corner = du && dv;
    if (corner) { set(x, T + 1, z, B.FENCE); set(x, T + 2, z, B.FENCE); }
    else for (let y = T + 3; y <= T + 5; y++) set(x, y, z, B.WATER_TANK);
    if (!corner) set(x, T + 2, z, B.PLANKS);
    if (!du && !dv) set(x, T + 6, z, B.WATER_TANK);
  }
}
function facade(L, y, along, faceX, u, v, i, j, s) {
  const f = (y - G - 1) % 3, a = ((along % 3) + 3) % 3, floor = Math.floor((y - G - 1) / 3);
  // billboards on the faces looking onto Neon Square
  if (Math.abs(i) + Math.abs(j) === 1 && y >= G + 6 && y <= G + 16 && Math.abs(along) <= 6) {
    if ((j === 0 && faceX && Math.sign(u) === -Math.sign(i)) || (i === 0 && !faceX && Math.sign(v) === -Math.sign(j))) return y === G + 6 || y === G + 16 || Math.abs(along) === 6 ? B.GLASS_BAND : B.BILLBOARD; // a framed screen
  }
  if (L.kind === 'glass') {
    if (y <= G + 3) return B.TOWER_GLASS;
    if (f === 0) return B.GLASS_BAND; // the floor line between storeys
    return hash3(floor, along + 40 * i, 50 * j + (faceX ? 1 : 2), s) < 0.18 + L.lit * 0.3 ? B.TOWER_LIT : B.TOWER_GLASS;
  }
  if (L.kind === 'lime') return a === 0 || f === 0 ? B.LIMESTONE : B.LIME_WINDOW;
  const win = f === 2 && hash3(floor, Math.floor(along / 3) + 40 * i, 50 * j + (faceX ? 1 : 2), s) < 0.4 ? B.SASH_BLIND : B.SASH_WINDOW; // some upper sashes have the blind down
  if (L.kind === 'brown') return (f !== 0 && a !== 0) ? win : B.BROWNSTONE;
  return (f !== 0 && a !== 0) ? win : B.NY_BRICK;
}

// ---------- Queens: houses with lawns ----------
function queensLot(set, s, x, z, wx, wz, i, j, u, v, L) {
  set(x, G, z, B.GRASS);
  const W = 5, D = 5, hu = u, hv = v + 1, au = Math.abs(hu), av = Math.abs(hv);
  const walls = [B.PLASTER, B.NY_BRICK, B.PLANKS, B.BROWNSTONE, B.TERRA_WHITE][Math.floor(L.k * 5)], roof = L.k > 0.5 ? B.ROOF_RED : B.ROOF_SLATE;
  if (v >= 7 && u === 0) { set(x, G, z, B.PATH); return; } // the front walk (houses face +z)
  if (au > W || av > D) { if (hash3(wx, 75, wz, s) < 0.02 && (au > W + 1 || av > D + 1)) tree(set, x, G, z, hash3(wx, 76, wz, s)); return; }
  set(x, G, z, B.PLANKS);
  const edge = au === W || av === D;
  for (let y = G + 1; y <= G + 8; y++) {
    if (y === G + 5) { set(x, y, z, edge ? B.WOOL_WHITE : B.PLANKS); continue; }
    if (!edge) continue;
    const fy = y > G + 5 ? y - G - 5 : y - G, alongq = au === W ? hv : hu;
    const win = (fy === 2 || fy === 3) && Math.abs(alongq) >= 2 && Math.abs(alongq) <= 3;
    const door = hv === D && hu === 0 && y <= G + 2;
    set(x, y, z, door ? 0 : win ? B.SASH_WINDOW : walls);
  }
  for (let r = 0; r <= D + 1; r++) { // gable roof, ridge along x
    const y = G + 9 + r;
    if (av === D + 1 - r || (r === D + 1 && av === 0)) set(x, y, z, roof);
    else if (av < D + 1 - r && au === W) set(x, y, z, walls);
  }
}

// ---------- the bridges: deck, towers, cables ----------
function bridge(set, x, z, wx, wz) {
  const b = BRIDGES.find(b => Math.abs(wz - b) <= 4); if (b === undefined || wx < 108 || wx > 180) return;
  const dz = wz - b, side = Math.abs(dz) === 4, over = inRiver(wx, wz);
  if (over) {
    set(x, G, z, side ? B.STONE_BRICK : dz === 0 && wx % 4 < 2 ? B.NY_LINE : B.NY_ROAD);
    set(x, G - 1, z, B.GIRDER);
    if (wx % 10 === 4) for (let y = 1; y < G - 1; y++) set(x, y, z, B.STONE_BRICK); // piers
  }
  if (side) set(x, G + 1, z, B.GIRDER);
  // two stone towers, each with a leg on either side of the deck
  for (const tx of [134, 154]) if ((wx === tx || wx === tx + 1) && side) {
    for (let y = 1; y <= G + 44; y++) set(x, y, z, B.STONE_BRICK);
    return;
  }
  for (const tx of [134, 154]) if ((wx === tx || wx === tx + 1) && Math.abs(dz) < 4) for (const y of [G + 14, G + 30, G + 43, G + 44]) set(x, y, z, B.STONE_BRICK);
  // the main cables on both sides, and the hangers down to the deck
  if (!side) return;
  let cy;
  if (wx > 135 && wx < 154) cy = G + 6 + 38 * Math.pow((wx - 144.5) / 9.5, 2);
  else if (wx <= 134) cy = G + 1 + (G + 44 - G - 1) * Math.max(0, (wx - 112) / 22);
  else cy = G + 1 + 43 * Math.max(0, (176 - wx) / 22);
  cy = Math.round(cy);
  if (cy > G + 1) { set(x, cy, z, B.GIRDER); if (wx % 3 === 0) for (let y = G + 2; y < cy; y++) set(x, y, z, B.FENCE); }
}

// ================= landmarks =================
// Each builder gets put(x, y, z, id) in world coordinates and the lot centre.
const clearLot = (put, lx, lz, h = 70, r = 9) => { for (let z = lz - r; z <= lz + r; z++) for (let x = lx - r; x <= lx + r; x++) for (let y = G + 1; y <= G + h; y++) put(x, y, z, 0); };
const floor = (put, lx, lz, id, r = 9) => { for (let z = lz - r; z <= lz + r; z++) for (let x = lx - r; x <= lx + r; x++) put(x, G, z, id); };
const box = (put, x0, y0, z0, x1, y1, z1, id) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, id); };
const shell = (put, x0, y0, z0, x1, y1, z1, id) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (x === x0 || x === x1 || z === z0 || z === z1) put(x, y, z, id); };

const BUILD = {
  // Neon Square: an open plaza, a clock column, planters and benches (the billboards are on the buildings round it).
  square(put, lx, lz) {
    floor(put, lx, lz, B.NY_WALK);
    for (let z = lz - 9; z <= lz + 9; z++) for (let x = lx - 9; x <= lx + 9; x++) if ((x + z) % 2 === 0 && Math.abs(x - lx) < 6 && Math.abs(z - lz) < 6) put(x, G, z, B.STONE_BRICK);
    for (let y = G + 1; y <= G + 7; y++) put(lx, y, lz, y === G + 7 ? B.GLOW : B.LIMESTONE);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(lx + dx, G + 6, lz + dz, B.BILLBOARD);
    for (const [px, pz] of [[-7, -7], [7, -7], [-7, 7], [7, 7]]) {
      box(put, lx + px - 1, G + 1, lz + pz - 1, lx + px + 1, G + 1, lz + pz + 1, B.STONE_BRICK);
      put(lx + px, G + 1, lz + pz, B.GRASS); for (let y = 2; y <= 4; y++) put(lx + px, G + y, lz + pz, B.LOG);
      box(put, lx + px - 1, G + 4, lz + pz - 1, lx + px + 1, G + 5, lz + pz + 1, B.LEAVES);
    }
    for (const x of [-4, 4]) put(lx + x, G + 1, lz - 9, B.PLANKS), put(lx + x, G + 1, lz + 9, B.PLANKS);
  },

  // The Daily Bugle: a limestone tower, a glass lobby, the editor's office at the back, the globe sign on the roof.
  bugle(put, lx, lz) {
    clearLot(put, lx, lz); floor(put, lx, lz, B.NY_WALK);
    const top = BUGLE_TOP;
    for (let y = G + 1; y <= top; y++) for (let z = lz - 9; z <= lz + 9; z++) for (let x = lx - 9; x <= lx + 9; x++) {
      const e = y > G + 38 ? 7 : 9, m = Math.max(Math.abs(x - lx), Math.abs(z - lz)); if (m > e) continue;
      const edge = m === e, f = (y - G - 1) % 3, al = Math.abs(x - lx) === e ? z : x;
      if (y === top) { put(x, y, z, edge ? B.LIMESTONE : B.TAR_ROOF); continue; }
      if (y <= G + 5) { if (edge) put(x, y, z, y === G + 5 ? B.LIMESTONE : B.TOWER_GLASS); else put(x, y, z, y === G + 5 ? B.LIMESTONE : 0); continue; }
      put(x, y, z, edge ? (((al % 3) + 3) % 3 === 0 || f === 0 ? B.LIMESTONE : B.LIME_WINDOW) : B.STONE);
      if (m > (y + 1 > G + 38 ? 7 : 9) && y === G + 38) put(x, y, z, B.TAR_ROOF);
    }
    for (let x = lx - 9; x <= lx + 9; x++) for (let z = lz - 9; z <= lz + 9; z++) if (Math.max(Math.abs(x - lx), Math.abs(z - lz)) > 7) put(x, G + 39, z, Math.max(Math.abs(x - lx), Math.abs(z - lz)) === 9 ? B.LIMESTONE : 0);
    // the doors (south side, toward the street at z = lz + 12) and the lobby
    for (let x = lx - 1; x <= lx + 1; x++) for (let y = G + 1; y <= G + 3; y++) put(x, y, lz + 9, 0);
    box(put, lx - 8, G, lz - 8, lx + 8, G, lz + 8, B.STONE_BRICK);
    for (let x = lx - 3; x <= lx + 3; x++) put(x, G + 1, lz + 3, B.PLANKS); // reception desk
    put(lx - 3, G + 2, lz + 3, B.LANTERN);
    // the editor's office: a glass wall, a big desk, filing cabinets, a window on the city
    for (let x = lx - 8; x <= lx + 8; x++) for (let y = G + 1; y <= G + 4; y++) put(x, y, lz - 2, Math.abs(x - lx) <= 1 && y <= G + 3 ? 0 : B.GLASS);
    box(put, lx - 3, G + 1, lz - 6, lx + 3, G + 1, lz - 6, B.PLANKS); put(lx - 2, G + 2, lz - 6, B.LANTERN); put(lx + 2, G + 2, lz - 6, B.WOOL_WHITE);
    for (let x = lx - 8; x <= lx - 5; x++) { put(x, G + 1, lz - 8, B.CHEST); put(x, G + 2, lz - 8, B.BOOKSHELF); }
    // the globe sign on the roof
    for (let a = -6; a <= 6; a++) for (let b = -6; b <= 6; b++) {
      const r = Math.hypot(a, b); if (r > 6.3) continue;
      put(lx + a, top + 8 + b, lz, r > 4.8 || Math.abs(a) < 0.5 || Math.abs(b) < 0.5 ? B.BUGLE_SIGN : B.GIRDER);
    }
    for (let y = top + 1; y <= top + 2; y++) for (const a of [-3, 3]) put(lx + a, y, lz, B.GIRDER);
  },

  // Oscorp Tower: the tallest in the city, green glass, setbacks, the genetics lab at street level, a helipad on top.
  oscorp(put, lx, lz) {
    clearLot(put, lx, lz); floor(put, lx, lz, B.NY_WALK);
    for (let y = G + 1; y <= TOP; y++) for (let z = lz - 9; z <= lz + 9; z++) for (let x = lx - 9; x <= lx + 9; x++) {
      const e = y > G + 52 ? 6 : y > G + 36 ? 8 : 9, m = Math.max(Math.abs(x - lx), Math.abs(z - lz));
      if (m > e) { if (m === e + 1 && (y === G + 37 || y === G + 53)) put(x, y, z, B.STONE_BRICK); continue; }
      const edge = m === e, corner = Math.abs(x - lx) === e && Math.abs(z - lz) === e;
      if (y === TOP) { put(x, y, z, edge ? B.STONE_BRICK : B.TAR_ROOF); continue; }
      if (y <= G + 6) { // the lab floor: hollow, glass walls, a doorway on the south side
        if (edge) put(x, y, z, y === G + 6 || corner ? B.ALIEN_METAL : B.OSCORP_GLASS);
        else put(x, y, z, y === G + 6 ? B.STONE : 0);
        continue;
      }
      put(x, y, z, edge ? (corner ? B.ALIEN_METAL : B.OSCORP_GLASS) : B.STONE);
    }
    for (let x = lx - 1; x <= lx + 1; x++) for (let y = G + 1; y <= G + 3; y++) put(x, y, lz - 9, 0);
    box(put, lx - 8, G, lz - 8, lx + 8, G, lz + 8, B.PLASTER);
    // the spider exhibit: glass cases on pedestals, the middle one with the special spider
    for (const [ex, ez] of [[-4, -2], [4, -2], [0, -2]]) {
      put(lx + ex, G + 1, lz + ez, B.ALIEN_METAL);
      box(put, lx + ex, G + 2, lz + ez, lx + ex, G + 3, lz + ez, B.GLASS);
    }
    put(lx, G + 2, lz - 2, B.WEB);
    // benches of equipment along the back wall, screens, a sign
    for (let x = lx - 7; x <= lx + 7; x++) { put(x, G + 1, lz + 7, x % 3 === 0 ? B.CRAFTING_TABLE : B.ALIEN_METAL); if (x % 2 === 0) put(x, G + 2, lz + 7, B.GLOW); }
    for (let y = G + 3; y <= G + 4; y++) for (let x = lx - 2; x <= lx + 2; x++) put(x, y, lz + 8, B.WOOL_GREEN);
    // the helipad
    for (let z = lz - 5; z <= lz + 5; z++) for (let x = lx - 5; x <= lx + 5; x++) {
      const r = Math.hypot(x - lx, z - lz); if (r > 5.2) continue;
      const H_ = (Math.abs(x - lx) === 2 && Math.abs(z - lz) <= 2) || (z === lz && Math.abs(x - lx) <= 2);
      put(x, TOP, z, r > 4.2 ? B.WOOL_YELLOW : H_ ? B.WOOL_WHITE : B.WOOL_BLACK);
    }
    for (const [a, b] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) put(lx + a, TOP + 1, lz + b, B.GLOW);
  },

  // Empire State University lab: a hall under a glass dome with the fusion chamber in the middle.
  lab(put, lx, lz) {
    clearLot(put, lx, lz, 30); floor(put, lx, lz, B.NY_WALK);
    const R = 9, H_ = 9;
    for (let z = lz - R; z <= lz + R; z++) for (let x = lx - R; x <= lx + R; x++) {
      put(x, G, z, B.STONE_BRICK);
      const edge = Math.abs(x - lx) === R || Math.abs(z - lz) === R;
      for (let y = G + 1; y <= G + H_; y++) if (edge) put(x, y, z, (y - G) % 4 === 2 && (x + z) % 3 ? B.SASH_WINDOW : B.LIMESTONE);
    }
    for (let x = lx - 1; x <= lx + 1; x++) for (let y = G + 1; y <= G + 3; y++) put(x, y, lz - R, 0);
    // the dome
    for (let z = lz - R; z <= lz + R; z++) for (let x = lx - R; x <= lx + R; x++) for (let y = 0; y <= R; y++) {
      const r = Math.hypot(x - lx, y * 1.1, z - lz); if (r > R + 0.5 || r < R - 0.6) continue;
      put(x, G + H_ + y, z, y === 0 ? B.LIMESTONE : (x + z) % 4 === 0 ? B.ALIEN_METAL : B.GLASS);
    }
    // the fusion chamber: a ring of metal arms around a glowing core
    for (let y = G + 1; y <= G + 7; y++) put(lx, y, lz, y < G + 3 ? B.ALIEN_METAL : B.CRYSTAL);
    for (let a = 0; a < 12; a++) { const t = a / 12 * Math.PI * 2; put(lx + Math.round(Math.cos(t) * 3), G + 1, lz + Math.round(Math.sin(t) * 3), B.ALIEN_METAL); put(lx + Math.round(Math.cos(t) * 3), G + 6, lz + Math.round(Math.sin(t) * 3), B.ALIEN_METAL); }
    put(lx, G + 8, lz, B.GLOW);
    for (let x = lx - 8; x <= lx + 8; x += 4) { put(x, G + 1, lz + 8, B.CRAFTING_TABLE); put(x, G + 2, lz + 8, B.GLOW); }
    for (let z = lz - 6; z <= lz + 6; z += 3) put(lx - 8, G + 1, z, B.BOOKSHELF);
  },

  // A building site: a fence, a half-built tower of girders, a tower crane.
  site(put, lx, lz) {
    clearLot(put, lx, lz); floor(put, lx, lz, B.GRAVEL);
    for (let i = -9; i <= 9; i++) for (const [x, z] of [[lx + i, lz - 9], [lx + i, lz + 9], [lx - 9, lz + i], [lx + 9, lz + i]]) { put(x, G + 1, z, B.FENCE); put(x, G + 2, z, B.FENCE); }
    for (let x = lx - 1; x <= lx + 1; x++) for (let y = G + 1; y <= G + 2; y++) put(x, y, lz + 9, 0);
    // the frame: columns every 5, a floor of beams every 8, planks on some floors
    const fx0 = lx - 2, fz0 = lz - 6, fx1 = lx + 8, fz1 = lz + 6, fh = G + 40;
    for (let y = G + 1; y <= fh; y++) for (let z = fz0; z <= fz1; z++) for (let x = fx0; x <= fx1; x++) {
      const col = (x - fx0) % 5 === 0 && (z - fz0) % 6 === 0, lvl = (y - G) % 8 === 0;
      const beam = lvl && ((x - fx0) % 5 === 0 || (z - fz0) % 6 === 0 || x === fx0 || x === fx1 || z === fz0 || z === fz1);
      if (col || beam) put(x, y, z, B.GIRDER);
      else if (lvl && y < G + 30 && (x + z + y) % 5 !== 0) put(x, y, z, B.PLANKS);
    }
    // the tower crane: a mast, a jib reaching out over the street, a counterweight, the cab
    const mx = lx - 8 + 2, mz = lz - 8 + 2, mt = G + 52;
    for (let y = G + 1; y <= mt; y++) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) put(mx + a, y, mz + b, B.GIRDER);
    for (let x = mx - 8; x <= mx + 26; x++) { put(x, mt, mz, B.GIRDER); put(x, mt, mz + 1, B.GIRDER); if ((x - mx) % 4 === 0) put(x, mt + 1, mz, B.GIRDER); }
    box(put, mx - 8, mt - 2, mz, mx - 6, mt - 1, mz + 1, B.STONE_BRICK);
    box(put, mx - 1, mt - 3, mz - 1, mx + 2, mt - 1, mz - 1, B.WOOL_YELLOW); put(mx, mt - 2, mz - 1, B.GLASS);
    for (let y = mt + 1; y <= mt + 5; y++) put(mx, y, mz, B.GIRDER);
    for (let y = mt - 10; y < mt; y++) put(mx + 22, y, mz, B.FENCE); put(mx + 22, mt - 11, mz, B.WOOL_YELLOW); // the hook
    // stacks of material, a site cabin
    box(put, lx + 2, G + 1, lz + 7, lx + 6, G + 2, lz + 8, B.PLANKS);
    box(put, lx - 8, G + 1, lz + 4, lx - 5, G + 3, lz + 7, B.WOOL_BLUE); put(lx - 5, G + 2, lz + 5, B.SASH_WINDOW);
  },

  // The old church: a stone nave with a slate roof and a bell tower at the front (with the bell).
  church(put, lx, lz) {
    clearLot(put, lx, lz, 40); floor(put, lx, lz, B.STONE_BRICK);
    const x0 = lx - 6, x1 = lx + 6, z0 = lz - 8, z1 = lz + 6;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      put(x, G, z, B.PLANKS);
      const edge = x === x0 || x === x1 || z === z0 || z === z1;
      for (let y = G + 1; y <= G + 9; y++) {
        if (!edge) continue;
        const win = (y >= G + 3 && y <= G + 7) && ((x === x0 || x === x1) ? (z - z0) % 4 === 2 : Math.abs(x - lx) === 3);
        put(x, y, z, win ? (y === G + 7 ? B.WOOL_RED : y % 2 ? B.WOOL_BLUE : B.GLASS) : B.STONE_BRICK);
      }
    }
    for (let r = 0; r <= 7; r++) for (let z = z0 - 1; z <= z1 + 1; z++) { put(x0 - 1 + r, G + 10 + r, z, B.ROOF_SLATE); put(x1 + 1 - r, G + 10 + r, z, B.ROOF_SLATE); }
    for (let r = 0; r <= 6; r++) for (let x = x0 + r; x <= x1 - r; x++) { put(x, G + 10 + r, z0, B.STONE_BRICK); put(x, G + 10 + r, z1, B.STONE_BRICK); }
    for (let z = z0 + 2; z <= z1 - 2; z += 2) for (const x of [lx - 4, lx - 3, lx - 2, lx + 2, lx + 3, lx + 4]) put(x, G + 1, z, B.PLANKS); // pews
    put(lx, G + 1, z0 + 1, B.GOLD_BLOCK); put(lx - 1, G + 1, z0 + 1, B.LANTERN); put(lx + 1, G + 1, z0 + 1, B.LANTERN);
    // the bell tower at the front (+z), with a doorway into the nave and an open belfry
    const tx0 = lx - 2, tx1 = lx + 2, tz0 = z1, tz1 = z1 + 4, th = G + 24;
    for (let y = G + 1; y <= th; y++) for (let z = tz0; z <= tz1; z++) for (let x = tx0; x <= tx1; x++) {
      const edge = x === tx0 || x === tx1 || z === tz0 || z === tz1, corner = (x === tx0 || x === tx1) && (z === tz0 || z === tz1);
      if (!edge) { if (y === G + 18) put(x, y, z, B.PLANKS); continue; }
      const belfry = y >= G + 19 && y <= G + 22 && !corner;
      const door = Math.abs(x - lx) <= 0 && y <= G + 3 && (z === tz1 || z === tz0);
      put(x, y, z, belfry || door ? 0 : B.STONE_BRICK);
    }
    for (let r = 0; r <= 3; r++) for (let z = tz0; z <= tz1; z++) for (let x = tx0; x <= tx1; x++) if (Math.max(Math.abs(x - lx), Math.abs(z - (tz0 + 2))) <= 2 - Math.min(2, r) && (r < 3 || (x === lx && z === tz0 + 2))) put(x, th + 1 + r, z, B.ROOF_SLATE); // the spire
    box(put, lx, G + 20, tz0 + 2, lx, G + 21, tz0 + 2, B.GOLD_BLOCK); put(lx, G + 22, tz0 + 2, B.FENCE); // the bell
  },

  // The wrestling warehouse: a brick shed, a ring under work lights, bleachers, the back office.
  ring(put, lx, lz) {
    clearLot(put, lx, lz, 20); floor(put, lx, lz, B.NY_WALK);
    const R = 9, Hh = 9;
    for (let z = lz - R; z <= lz + R; z++) for (let x = lx - R; x <= lx + R; x++) {
      put(x, G, z, B.STONE);
      const edge = Math.abs(x - lx) === R || Math.abs(z - lz) === R;
      for (let y = G + 1; y <= G + Hh; y++) if (edge) put(x, y, z, y === G + 7 && (x + z) % 3 === 0 ? B.SASH_WINDOW : B.NY_BRICK);
      put(x, G + Hh + 1, z, B.ROOF_SLATE);
      if ((x - lx) % 4 === 0 && (z - lz) % 4 === 0 && !edge) put(x, G + Hh, z, B.GLOW);
    }
    for (let x = lx - 1; x <= lx + 1; x++) for (let y = G + 1; y <= G + 3; y++) put(x, y, lz + R, 0); // the front door (+z)
    // the ring: a raised mat, corner posts, ropes
    for (let z = lz - 3; z <= lz + 3; z++) for (let x = lx - 3; x <= lx + 3; x++) put(x, G + 1, z, Math.abs(x - lx) === 3 || Math.abs(z - lz) === 3 ? B.WOOL_BLUE : B.WOOL_WHITE);
    for (const [a, b] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) for (let y = G + 2; y <= G + 4; y++) put(lx + a, y, lz + b, y === G + 4 ? B.WOOL_RED : B.FENCE);
    // bleachers on two sides
    for (let k = 0; k < 3; k++) for (let x = lx - 6; x <= lx + 6; x++) { put(x, G + 1 + k, lz - 5 - k, B.PLANKS); put(x, G + 1 + k, lz + 5 + k, B.PLANKS); }
    for (let x = lx - 1; x <= lx + 1; x++) for (let k = 0; k < 3; k++) put(x, G + 1 + k, lz + 5 + k, 0); // aisle to the door
    // the back office in the corner (+x, -z): a door, a desk, a cash box
    for (let z = lz - 8; z <= lz - 4; z++) for (let y = G + 1; y <= G + 4; y++) put(lx + 4, y, z, B.NY_BRICK);
    for (let x = lx + 4; x <= lx + 8; x++) for (let y = G + 1; y <= G + 4; y++) put(x, y, lz - 4, B.NY_BRICK);
    for (let y = G + 1; y <= G + 2; y++) put(lx + 6, y, lz - 4, 0);
    put(lx + 7, G + 1, lz - 7, B.PLANKS); put(lx + 7, G + 2, lz - 7, B.CHEST); put(lx + 5, G + 1, lz - 7, B.LANTERN);
    for (let y = G + 1; y <= G + 2; y++) put(lx + R, y, lz - 6, 0); // the back door the thief runs out of
  },

  // The Parker house: two storeys, a porch, Peter's room upstairs at the back.
  parker(put, lx, lz) {
    for (let z = lz - 9; z <= lz + 9; z++) for (let x = lx - 9; x <= lx + 9; x++) { for (let y = G + 1; y <= G + 18; y++) put(x, y, z, 0); put(x, G, z, B.GRASS); }
    const x0 = lx - 5, x1 = lx + 5, z0 = lz - 5, z1 = lz + 5, WALL = B.PLASTER, TRIM = B.WOOL_WHITE, ROOF = B.ROOF_RED;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      put(x, G, z, B.PLANKS); put(x, G + 5, z, B.PLANKS);
      const ex = x === x0 || x === x1, ez = z === z0 || z === z1, corner = ex && ez;
      if (!ex && !ez) continue;
      for (let y = G + 1; y <= G + 9; y++) {
        if (y === G + 5) { put(x, y, z, TRIM); continue; }
        const fy = y > G + 5 ? y - G - 5 : y - G, al = ez ? x - lx : z - lz;
        let b = corner ? TRIM : WALL;
        if ((fy === 2 || fy === 3) && !corner && [-3, -2, 2, 3].includes(al)) b = B.SASH_WINDOW;
        if (z === z1 && x === lx && fy <= 2 && y < G + 5) b = 0;   // front door (+z)
        if (z === z0 && x === lx - 3 && fy <= 2 && y < G + 5) b = 0; // back door
        put(x, y, z, b);
      }
    }
    for (let r = 0; r <= 6; r++) for (let x = x0 - 1; x <= x1 + 1; x++) {
      put(x, G + 10 + r, z0 - 1 + r, ROOF); put(x, G + 10 + r, z1 + 1 - r, ROOF);
      if (x === x0 || x === x1) for (let z = z0 + r; z <= z1 - r; z++) put(x, G + 10 + r, z, z === lz && r === 2 ? B.SASH_WINDOW : WALL);
    }
    for (let x = x0 - 1; x <= x1 + 1; x++) put(x, G + 16, lz, ROOF);
    // porch, steps, the walk, a mailbox
    for (let x = lx - 3; x <= lx + 3; x++) { put(x, G, z1 + 1, B.STONE_BRICK); put(x, G + 4, z1 + 1, ROOF); }
    for (const x of [lx - 3, lx + 3]) for (let y = G + 1; y <= G + 3; y++) put(x, y, z1 + 1, B.FENCE);
    for (let z = z1 + 2; z <= lz + 9; z++) put(lx, G, z, B.PATH);
    put(lx + 3, G + 1, lz + 8, B.FENCE); put(lx + 3, G + 2, lz + 8, B.WOOL_BLUE);
    // stairs up the west wall
    for (let i = 0; i < 4; i++) { put(x0 + 1, G + 1 + i, lz + 3 - i, B.PLANKS); for (let y = G + 2 + i; y <= G + 4; y++) put(x0 + 1, y, lz + 3 - i, 0); }
    for (let z = lz - 1; z <= lz + 3; z++) put(x0 + 1, G + 5, z, 0);
    // downstairs: the kitchen table, the armchair, the TV
    for (const [a, b] of [[2, -2], [3, -2], [2, -3], [3, -3]]) { put(lx + a, G + 1, lz + b, B.FENCE); put(lx + a, G + 2, lz + b, B.PLANKS); }
    put(lx + 3, G + 1, lz + 3, B.WOOL_GREEN); put(lx - 2, G + 1, lz + 4, B.WOOL_BLACK); put(lx - 2, G + 2, lz + 4, B.GLOW);
    [B.FURNACE, B.CRAFTING_TABLE, B.CHEST].forEach((b, i) => put(lx + 1 + i, G + 1, z0 + 1, b));
    // Peter's room (upstairs, back right): a bed, a desk with a lamp, posters, a window
    for (let z = z0 + 1; z < lz; z++) for (let y = G + 6; y <= G + 8; y++) put(lx, y, z, z === lz - 2 && y <= G + 7 ? 0 : B.PLASTER);
    for (let x = lx; x < x1; x++) for (let y = G + 6; y <= G + 8; y++) put(x, y, lz, B.PLASTER);
    put(lx + 4, G + 6, z0 + 1, B.WOOL_RED); put(lx + 4, G + 6, z0 + 2, B.WOOL_WHITE);
    put(lx + 2, G + 6, lz - 1, B.CRAFTING_TABLE); put(lx + 3, G + 6, lz - 1, B.BOOKSHELF); put(lx + 2, G + 7, lz - 1, B.LANTERN);
    put(lx + 1, G + 7, z0, B.WOOL_BLUE); put(lx + 2, G + 7, z0, B.WOOL_RED);
    // the other bedroom (May and Ben's)
    put(lx - 3, G + 6, z0 + 1, B.WOOL_YELLOW); put(lx - 4, G + 6, z0 + 1, B.WOOL_YELLOW);
    // the backyard fence and a tree
    for (let x = lx - 9; x <= lx + 9; x++) put(x, G + 1, lz - 9, B.FENCE);
    for (let y = 1; y <= 5; y++) put(lx + 7, G + y, lz - 7, B.LOG);
    box(put, lx + 5, G + 4, lz - 9, lx + 9, G + 6, lz - 5, B.LEAVES);
  },

  // Midtown High: three storeys of brick, a big entrance, a flagpole, the bus stop out front.
  school(put, lx, lz) {
    for (let z = lz - 9; z <= lz + 9; z++) for (let x = lx - 9; x <= lx + 9; x++) { for (let y = G + 1; y <= G + 20; y++) put(x, y, z, 0); put(x, G, z, B.GRASS); }
    const x0 = lx - 9, x1 = lx + 9, z0 = lz - 9, z1 = lz + 5;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      put(x, G, z, B.PLANKS);
      const edge = x === x0 || x === x1 || z === z0 || z === z1;
      for (let y = G + 1; y <= G + 12; y++) {
        if (!edge) { if (y === G + 5 || y === G + 9) put(x, y, z, B.PLANKS); continue; }
        const f = (y - G - 1) % 4, al = (x === x0 || x === x1) ? z : x;
        put(x, y, z, f === 1 || f === 2 ? ((al % 3) ? B.SASH_WINDOW : B.NY_BRICK) : f === 3 ? B.LIMESTONE : B.NY_BRICK);
      }
      put(x, G + 13, z, edge ? B.LIMESTONE : B.TAR_ROOF);
    }
    for (let x = lx - 1; x <= lx + 1; x++) for (let y = G + 1; y <= G + 3; y++) put(x, y, z1, 0);
    for (let x = lx - 3; x <= lx + 3; x++) { put(x, G + 4, z1 + 1, B.LIMESTONE); put(x, G, z1 + 1, B.STONE_BRICK); }
    for (const x of [lx - 3, lx + 3]) for (let y = G + 1; y <= G + 3; y++) put(x, y, z1 + 1, B.LIMESTONE);
    for (let x = lx - 4; x <= lx + 4; x++) put(x, G + 11, z1 + 1, x === lx - 4 || x === lx + 4 ? B.LIMESTONE : B.WOOL_BLUE); // the name board
    for (let z = z1 + 2; z <= lz + 9; z++) put(lx, G, z, B.PATH);
    for (let y = G + 1; y <= G + 14; y++) put(lx + 6, y, lz + 8, B.FENCE); put(lx + 7, G + 13, lz + 8, B.WOOL_RED); put(lx + 7, G + 14, lz + 8, B.WOOL_BLUE);
    // inside: rows of desks, the science room with benches
    for (let z = z0 + 2; z <= z1 - 3; z += 3) for (let x = x0 + 2; x <= lx - 2; x += 2) put(x, G + 1, z, B.PLANKS);
    for (let z = z0 + 2; z <= z1 - 3; z += 3) for (let x = lx + 2; x <= x1 - 2; x++) put(x, G + 1, z, x % 4 === 0 ? B.GLOW : B.ALIEN_METAL);
    // the bus stop on the sidewalk
    put(lx + 2, G + 1, lz + 11, B.PLANKS); put(lx + 3, G + 1, lz + 11, B.PLANKS);
    for (let y = G + 1; y <= G + 3; y++) put(lx - 1, y, lz + 11, B.FENCE); put(lx - 1, G + 4, lz + 11, B.WOOL_BLUE);
  },
};

// Where a generic building's roof is (for the collectibles and the rescues). null for anything else.
export function roofAt(seed, x, z) {
  const i = cellOf(x), j = cellOf(z), u = x - i * 32, v = z - j * 32;
  if (Math.abs(u) > 9 || Math.abs(v) > 9) return null;
  const L = lotInfo(seed, i, j); if (!L || L.special || L.queens || L.park) return null;
  return { top: L.top, L, i, j };
}
