// Central City: the ground of the Flash world (dim 'central'). The story and everyone in it: flash.js.
// A city grid (lots centred on multiples of 48), a river with two bridges, the suburbs where Barry grew up,
// STAR Labs on its campus to the north, and wooded hills all round. Plan and coordinates: docs/flash-world.md.
import { B } from './blocks.js';
import { hash3 } from './noise.js';

const CS = 16, H = 80;
export const G = 34;                                  // street level: the top of the asphalt
export const RIVER = [76, 98];                        // x range of the river (water below the banks)
const WATER_TOP = G - 3, BED = G - 9;
const CITY = { x0: -212, x1: 260, z0: -212, z1: 236 }; // the grid; hills and forest outside it
export const STAR = { x: -24, z: -120, R: 24 };        // STAR Labs, the round building
const CAMPUS = { x0: -76, x1: 28, z0: -172, z1: -70 };
// Where things are (flash.js reads these).
export const SPOTS = {
  landing: [2, 11], plaza: [0, 0], jitters: [44, 0], jittersDoor: [40, 11], ccpd: [0, -48], ccpdDoor: [0, -33],
  lab: [6, -54, G + 11],                               // Barry's crime lab (top floor) and its floor height
  alley: [-48, -48], allen: [144, 0], allenDoor: [140, 11], living: [141, 2], west: [144, 48], school: [148, -52], schoolYard: [140, -40],
  shed: [129, -38], shedIn: [129.5, -38.5], bridge: [87, 120], bridge2: [87, 24], docks: [48, 144], tower: [-48, 48],
  star: [STAR.x, STAR.z], starDoor: [STAR.x, STAR.z + 25], cortex: [STAR.x, STAR.z, G + 8], speedLab: [STAR.x + 13, STAR.z - 2, G + 1],
  treadmill: [STAR.x + 13, STAR.z - 5], pipeline: [STAR.x, STAR.z - 16, G - 8], medbay: [STAR.x - 13, STAR.z, G + 1],
  podium: [STAR.x, STAR.z + 40], park: [-120, 72], bigBelly: [-48, 10], pictureNews: [48, 48], mercury: [-96, -48], iron: [-270, 10], ironVisit: [-270, 13],
};
export const TOWER_TOP = 40;                           // the tallest tower's roof (Zoom's fight)

const grid = v => v - 48 * Math.round(v / 48);         // -24..24 from the nearest lot centre
const inCity = (x, z) => x >= CITY.x0 && x <= CITY.x1 && z >= CITY.z0 && z <= CITY.z1;
const inCampus = (x, z) => x >= CAMPUS.x0 && x <= CAMPUS.x1 && z >= CAMPUS.z0 && z <= CAMPUS.z1;
const river = x => x >= RIVER[0] && x <= RIVER[1];

export function centralHeight(world, x, z) {
  if (river(x) && inCity(x, z)) return BED;
  const e = edge(x, z);
  if (e <= 0) return G;
  if (x >= IRON.x - 30 && x <= CITY.x0 && z >= IRON.z - 26 && z <= IRON.z + 32) return G; // Iron Heights and its road
  const n = world.n1;
  return Math.max(6, Math.min(H - 12, Math.floor(G + Math.min(1, e / 30) * (n.n2(x / 70, z / 70) * 9 + 7) + n.n2(x / 19, z / 19) * 2 * Math.min(1, e / 20))));
}
// How far outside the city grid (blocks); <= 0 inside.
function edge(x, z) { return Math.max(CITY.x0 - x, x - CITY.x1, CITY.z0 - z, z - CITY.z1); }

// ---------------------------------------------------------------------------------------------------------
export function generateCentral(world, cx, cz) {
  const data = new Uint8Array(CS * CS * H), ox = cx * CS, oz = cz * CS, s = world.seed;
  const set = (x, y, z, id) => { if (y > 0 && y < H && x >= 0 && z >= 0 && x < CS && z < CS) data[(y * CS + z) * CS + x] = id; };
  const put = (x, y, z, id) => set(x - ox, y, z - oz, id);
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z;
    set(x, 0, z, B.BEDROCK);
    if (!inCity(wx, wz)) { // the countryside: hills, meadows and woods
      const h = centralHeight(world, wx, wz);
      for (let y = 1; y <= h; y++) set(x, y, z, y < h - 3 ? B.STONE : y < h ? B.DIRT : B.GRASS);
      const r = hash3(wx, 5, wz, s);
      if (r < 0.022 && edge(wx, wz) > 4) tree(set, x, h, z, hash3(wx, 6, wz, s), hash3(wx, 7, wz, s) < 0.4);
      else if (r > 0.93) set(x, h + 1, z, r > 0.985 ? B.FLOWER_YELLOW : B.TALL_GRASS);
      continue;
    }
    if (river(wx)) { // the river: concrete banks, a sandy bed, water
      const bank = wx === RIVER[0] || wx === RIVER[1];
      for (let y = 1; y <= (bank ? G : BED); y++) set(x, y, z, bank ? (y > G - 1 ? B.SIDEWALK : B.CONCRETE) : y < BED ? B.STONE : hash3(wx, 9, wz, s) < 0.3 ? B.GRAVEL : B.SAND);
      if (!bank) for (let y = BED + 1; y <= WATER_TOP; y++) set(x, y, z, B.WATER);
      continue;
    }
    for (let y = 1; y < G; y++) set(x, y, z, y < G - 4 ? B.STONE : y < G - 1 ? B.DIRT : B.CONCRETE);
    set(x, G, z, surface(wx, wz, s));
  }
  // structures that reach into this chunk
  for (const st of structures()) if (st.x1 >= ox && st.x0 < ox + CS && st.z1 >= oz && st.z0 < oz + CS) st.draw(put, s);
  // lot contents, from every lot whose footprint touches the chunk
  for (let i = Math.round((ox - 24) / 48); i <= Math.round((ox + CS + 24) / 48); i++)
    for (let j = Math.round((oz - 24) / 48); j <= Math.round((oz + CS + 24) / 48); j++) {
      const lx = i * 48, lz = j * 48;
      if (lx + 18 < ox || lx - 18 >= ox + CS || lz + 18 < oz || lz - 18 >= oz + CS) continue;
      lot(put, i, j, lx, lz, s);
    }
  return data;
}

// The ground: roads, sidewalks, lots.
function surface(x, z, s) {
  if (inCampus(x, z)) return campusGround(x, z, s);
  const u = grid(x), v = grid(z), au = Math.abs(u), av = Math.abs(v);
  const suburb = x > RIVER[1];
  if (au >= 20 || av >= 20) {
    // the crossing: plain asphalt with zebra stripes either side; otherwise a lane line down the middle
    if (au >= 20 && av >= 20) return (au === 18 || av === 18) ? B.SIDEWALK : B.ASPHALT;
    if (au >= 20) { if (av >= 15 && av <= 17 && (z & 1)) return B.SNOW_BLOCK; return au === 24 && (((z % 6) + 6) % 6) < 3 ? B.ROAD_LINE : B.ASPHALT; }
    if (au >= 15 && au <= 17 && (x & 1)) return B.SNOW_BLOCK;
    return av === 24 && (((x % 6) + 6) % 6) < 3 ? B.ROAD_LINE : B.ASPHALT;
  }
  if (au >= 18 || av >= 18) return B.SIDEWALK;
  return suburb ? B.GRASS : B.CONCRETE;
}
function campusGround(x, z, s) {
  const dx = x - STAR.x, dz = z - STAR.z, r = Math.hypot(dx, dz);
  if (r < STAR.R + 3) return B.LAB_FLOOR;
  if (z > STAR.z + 34 && z < CAMPUS.z1 - 2 && Math.abs(dx) < 40) { // the parking lot in front
    const px = ((x - STAR.x) % 4 + 4) % 4; return px === 0 && Math.abs(z - (STAR.z + 41)) > 2 ? B.SNOW_BLOCK : B.ASPHALT;
  }
  if (Math.abs(dx) <= 2 && dz > 0) return B.SIDEWALK; // the front walk
  const a = Math.atan2(dz, dx), spoke = Math.abs(Math.sin(a * 3)) < 0.05 && r < 44;
  if (spoke || Math.abs(r - 34) < 1.2) return B.PATH;
  return B.GRASS;
}

function tree(set, x, h, z, k, birch) {
  const t = 5 + Math.floor(k * 4), log = birch ? B.BIRCH_LOG : B.LOG, lv = birch ? B.BIRCH_LEAVES : B.LEAVES;
  for (let y = 1; y <= t; y++) set(x, h + y, z, log);
  for (let dy = t - 3; dy <= t + 1; dy++) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
    const r = Math.hypot(dx, dz) + Math.max(0, dy - t + 1) * 1.3;
    if (r <= 2.9 - (dy === t - 3 ? 0.8 : 0) && !(dx === 0 && dz === 0 && dy <= t)) set(x + dx, h + dy, z + dz, lv);
  }
}
function wtree(put, x, z, k, y0 = G) { // a tree in world coordinates
  const t = 4 + Math.floor(k * 3);
  for (let y = 1; y <= t; y++) put(x, y0 + y, z, B.LOG);
  for (let dy = t - 2; dy <= t + 1; dy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++)
    if (Math.abs(dx) + Math.abs(dz) + Math.max(0, dy - t) * 2 <= 3 && !(dx === 0 && dz === 0 && dy <= t)) put(x + dx, y0 + dy, z + dz, B.LEAVES);
}
// Voxel props (street furniture, fire escapes, sills, cornices...: models/flash_voxprops_blender.py, drawn by
// flashprops.js). pr() records one while centralProps() walks the map; while chunks are built it does nothing.
// (fx, fz): the way the model's street side faces.
let PR = null;
const pr = (name, x, y, z, fx = 0, fz = 1) => { if (PR) PR.push([name, x, y, z, Math.atan2(fx, fz)]); };
export function centralProps(world) {
  PR = []; const s = world.seed, nop = () => {};
  for (let i = Math.floor(CITY.x0 / 48) - 1; i <= Math.ceil(CITY.x1 / 48) + 1; i++)
    for (let j = Math.floor(CITY.z0 / 48) - 1; j <= Math.ceil(CITY.z1 / 48) + 1; j++) lot(nop, i, j, i * 48, j * 48, s);
  for (const st of structures()) st.draw(nop); // STAR Labs' rooms, the bridges, the prison
  const out = PR; PR = null; return out;
}
const box = (put, x0, y0, z0, x1, y1, z1, id) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, id); };
// A piece of furniture: the voxel model, and invisible solid blocks under its footprint (w blocks across its front,
// d deep, h tall) so you bump into it and can stand on it. Facing (fx, fz) is where its front points.
function fp(put, name, x, y, z, fx, fz, w = 1, d = 1, h = 1) {
  pr(name, x, y, z, fx, fz); if (!w) return;
  const sx = fz ? w : d, sz = fz ? d : w, yb = Math.floor(y + 0.01);
  for (let cx = Math.floor(x - sx / 2 + 0.05); cx <= Math.floor(x + sx / 2 - 0.05); cx++) for (let cz = Math.floor(z - sz / 2 + 0.05); cz <= Math.floor(z + sz / 2 - 0.05); cz++) for (let k = 0; k < h; k++) put(cx, yb + k, cz, B.CC_PROP);
}
function lamp(put, x, z, y0 = G) { put(x, y0 + 1, z, B.CC_PROP); pr('lamp_park', x + 0.5, y0 + 1, z + 0.5); } // an iron lantern post
// A street tree: a short trunk and a round crown, in an iron grate on the sidewalk.
function streetTree(put, x, z, k) {
  const t = 3 + (k > 0.5 ? 1 : 0); put(x, G, z, B.DIRT); pr('treegrate', x + 0.5, G + 1, z + 0.5);
  for (let y = 1; y <= t; y++) put(x, G + y, z, B.LOG);
  for (let dy = -1; dy <= 3; dy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++)
    if (Math.hypot(dx, dz, (dy - 1) * 1.25) <= 2.45 && !(dx === 0 && dz === 0 && dy <= 0)) put(x + dx, G + t + dy, z + dz, B.LEAVES);
}

// ---------------------------------------------------------------------------------------------------------
// One lot of the grid.
function lot(put, i, j, cx, cz, s) {
  if (inCampus(cx, cz)) { if (i === -1 && j === -2) campusExtras(put, s); return; }
  if (!inCity(cx - 20, cz - 20) || !inCity(cx + 20, cz + 20)) return; // past the edge of the grid: countryside
  const k = hash3(i, 31, j, s);
  if (cx - 18 <= RIVER[1] && cx + 18 >= RIVER[0]) return riverPark(put, cx, cz, s);
  const suburb = cx > RIVER[1];
  streetDetails(put, cx, cz, i, j, s, suburb);
  if (i === 0 && j === 0) return plaza(put);
  if (i === 1 && j === 0) return jitters(put, cx, cz);
  if (i === 0 && j === -1) return precinct(put, cx, cz);
  if (i === -1 && j === -1) return alley(put, cx, cz, s);
  if (i === 1 && j === 3) return warehouse(put, cx, cz);
  if (i === -1 && j === 0) return bigBelly(put, cx, cz, s);
  if (i === 1 && j === 1) return pictureNews(put, cx, cz, s);
  if (i === -2 && j === -1) return mercury(put, cx, cz);
  if ((i === -3 || i === -2) && (j === 1 || j === 2)) return bigPark(put, cx, cz, i, j, s);
  if (i === 3 && j === 0) return allenHouse(put, cx, cz);
  if (i === 3 && j === 1) return house(put, cx, cz, 7, s, true);
  if (i === 3 && j === -1) return school(put, cx, cz, s);
  if (suburb) { // the suburbs: one house a lot, trees, fences
    if (k < 0.1) return park(put, cx, cz, s);
    return house(put, cx, cz, i * 131 + j, s, false);
  }
  if (k < 0.05) return park(put, cx, cz, s);
  if (i === -1 && j === 1 || k > 0.8) return tower(put, cx, cz, i, j, s);
  cityBlock(put, cx, cz, i, j, s);
}

// ---- Street furniture round a lot: lamps, street trees in grates, hydrants, benches, bins, newspaper boxes,
// traffic lights at the corners, a bus shelter on some blocks. (The parked cars are Blender models: flash.js.)
function streetDetails(put, cx, cz, i, j, s, suburb) {
  const sides = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  for (const [sx, sz] of sides) {
    for (let t = -16; t <= 16; t++) {
      const x = sx ? cx + sx * 19 : cx + t, z = sz ? cz + sz * 19 : cz + t, h = hash3(x, 77, z, s), X = x + 0.5, Z = z + 0.5;
      const solid = () => put(x, G + 1, z, B.CC_PROP);
      if (t % 12 === 0) { solid(); pr(suburb ? 'lamp_sub' : 'lamp', X, G + 1, Z, sx, sz); }
      else if (!suburb && (t + 6) % 12 === 0) streetTree(put, x, z, h);
      else if (t === 3 && h < 0.5) { solid(); pr('hydrant', X, G + 1, Z, sx, sz); }
      else if (!suburb && t === -3 && h < 0.6) { solid(); pr('bin', X, G + 1, Z, sx, sz); }
      else if (!suburb && t === 8 && h < 0.45) { solid(); pr(h < 0.15 ? 'newsbox_red' : 'newsbox', X, G + 1, Z, sx, sz); }
      else if (!suburb && t === -9 && h < 0.5) pr('bench', X, G + 1, Z, -sx, -sz);
      else if (!suburb && (t === -14 || t === 10 || t === 14) && h > 0.35) pr('meter', X, G + 1, Z, sx, sz);
      else if (suburb && t === 4) { solid(); pr('mailbox', X, G + 1, Z, sx, sz); }
      if (t === 15) pr('drain', sx ? cx + sx * 20 + 0.5 : X, G + 1, sz ? cz + sz * 20 + 0.5 : Z, sx, sz); // at the kerb
    }
  }
  if (hash3(i, 78, j, s) < 0.6) pr('manhole', cx + 9.5, G + 1, cz + 24.5);
  if (!suburb) { // traffic signals on two corners, their arms out over the road; a bus shelter on every third block
    for (const [dx, dz, fx, fz] of [[-19, -19, -1, 0], [19, 19, 0, 1]]) { const x = cx + dx, z = cz + dz; put(x, G + 1, z, B.CC_PROP); pr('signal', x + 0.5, G + 1, z + 0.5, fx, fz); }
    if (((i * 7 + j * 3) % 3 + 3) % 3 === 0) pr('shelter', cx + 7.5, G + 1, cz + 18.5, 0, 1);
  }
}
// ---- A city block: a service alley down the middle, and a row of buildings either side of it, each one its own
// kind (brick walk-up with a shop, concrete offices, a low shop, a parking deck), facing its street.
function cityBlock(put, cx, cz, i, j, s) {
  for (let z = cz - 2; z <= cz + 2; z++) for (let x = cx - 17; x <= cx + 17; x++) put(x, G, z, hash3(x, 3, z, s) < 0.12 ? B.GRAVEL : B.ASPHALT);
  for (const side of [-1, 1]) {
    const zf = cz + side * 17, zb = cz + side * 3; // front wall (on the street) and back wall (on the alley)
    let x = cx - 17, n = 0;
    while (x < cx + 17) {
      const k = hash3(i * 13 + n, 51 + side, j, s), w = Math.min(cx + 17 - x, 7 + Math.floor(k * 9));
      const x1 = w < 5 ? cx + 17 : x + w - 1;
      const kind = k < 0.48 ? 'walkup' : k < 0.72 ? 'office' : k < 0.9 ? 'shop' : 'deck';
      building(put, x, Math.min(zf, zb), x1, Math.max(zf, zb), side, kind, hash3(i, n * 7 + side, j, s), s);
      x = x1 + 1; n++;
    }
  }
  // the alley: dumpsters, bags, crates, a steam vent, a lamp over a back door
  for (const dx of [-11, 6]) { put(cx + dx - 1, G + 1, cz - 2, B.CC_PROP); put(cx + dx, G + 1, cz - 2, B.CC_PROP); pr('dumpster', cx + dx, G + 1, cz - 1.5, 0, 1); }
  for (const dx of [-6, 10, 14]) if (hash3(cx + dx, 9, cz, s) < 0.7) put(cx + dx, G + 1, cz + 2, B.WOOL_BLACK);
  put(cx + 1, G + 1, cz + 2, B.PLANKS); put(cx + 1, G + 2, cz + 2, B.PLANKS); put(cx + 2, G + 1, cz + 2, B.CHEST);
  put(cx - 2, G, cz, B.COBBLE); put(cx - 2, G + 4, cz - 3 + 0, B.LANTERN);
}
function building(put, x0, z0, x1, z1, side, kind, k, s) {
  const front = side < 0 ? z0 : z1, back = side < 0 ? z1 : z0, fd = side; // fd: the street is +side z
  const fz = fd > 0 ? front + 1 : front, bz = fd > 0 ? back : back + 1;   // the planes of the front and back walls
  const floors = kind === 'walkup' ? 4 + Math.floor(k * 4) : kind === 'office' ? 6 + Math.floor(k * 6) : kind === 'shop' ? 2 : 3;
  const top = G + floors * 4, brickCol = [B.CITY_BRICK, B.BRICK, B.TERRA_BROWN, B.TERRA_WHITE][Math.floor(k * 4)];
  if (kind === 'deck') { // a parking deck: open floors on columns, a ramp line, cars are added by flash.js
    for (let f = 1; f <= 3; f++) { const y = G + f * 4; box(put, x0, y, z0, x1, y, z1, B.CONCRETE); for (let x = x0; x <= x1; x++) { put(x, y + 1, front, B.CONCRETE); put(x, y + 1, back, B.CONCRETE); } }
    for (let x = x0; x <= x1; x += 4) for (const z of [z0, z1]) for (let y = G + 1; y <= G + 12; y++) put(x, y, z, B.CONCRETE);
    for (let f = 0; f <= 3; f++) for (let x = x0 + 1; x < x1; x += 3) put(x, G + f * 4, (z0 + z1) >> 1, B.SNOW_BLOCK);
    return;
  }
  // tall offices step back for their top three floors (a wedding-cake crown)
  const step = kind === 'office' && floors >= 9 && x1 - x0 >= 9, setTop = step ? G + (floors - 3) * 4 : top;
  const shell = (xa, za, xb, zb, ya, yb) => {
    const fr = fd > 0 ? zb : za, bk = fd > 0 ? za : zb;
    for (let y = ya; y <= yb; y++) for (let z = za; z <= zb; z++) for (let x = xa; x <= xb; x++) {
      const ex = x === xa || x === xb, ez = z === za || z === zb, fl = (y - G) % 4 === 0;
      if (!ex && !ez) { if (fl && y < yb) put(x, y, z, B.CONCRETE); continue; }
      const f = (y - G - 1) % 4, ground = y <= G + 4, corner = ex && ez, onFront = z === fr;
      let id;
      if (kind === 'office') {
        id = corner || fl ? B.CONCRETE : (f === 1 || f === 2) ? (hash3(x, y >> 2, z, s) < 0.3 ? B.OFFICE_LIT : B.OFFICE_GLASS) : B.CONCRETE;
        if (!corner && !fl && (ex ? z : x) % 4 === 0) id = B.STAR_STEEL;                        // mullion fins
        if (ground && onFront) id = corner ? B.CONCRETE : f === 3 ? B.STAR_STEEL : B.GLASS;
      } else {
        id = brickCol;
        const win = !corner && !fl && (f === 1 || f === 2) && ((ex ? z : x) % 3 !== 0);
        if (win) id = hash3(x * 3, y >> 2, z, s) < 0.25 ? B.OFFICE_LIT : B.WINDOW;
        if (y === G + 1 && !onFront) id = B.STONE_BRICK;                                          // the stone base
        if (onFront && y === G + 5 && !corner) id = B.STONE_BRICK;                                // a stone band over the shop
        if (ground && onFront && !corner) id = f === 3 ? B.WOOL_BLACK : (x % 4 === 0 ? brickCol : B.GLASS); // the shopfront and its sign band
        if (win && onFront && f === 1 && y > G + 4 && !ex) {                                      // a sill and lintel under every front window,
          pr('sill', x + 0.5, y - 0.125, fz, 0, fd);                                              // and an air conditioner in a few
          if (hash3(x, y, z, s + 5) < 0.09) pr('windowac', x + 0.5, y, fz, 0, fd);
        }
      }
      if (onFront && x === ((xa + xb) >> 1) && y <= G + 3) id = 0;   // the front door
      if (z === bk && x === xa + 2 && y <= G + 2) id = 0;            // the back door, on the alley
      put(x, y, z, id);
    }
  };
  shell(x0, z0, x1, z1, G + 1, setTop);
  let rx0 = x0, rx1 = x1, rz0 = z0, rz1 = z1;
  if (step) { // the lower roof, a parapet round it, then the stepped-back top
    box(put, x0, setTop, z0, x1, setTop, z1, B.CONCRETE);
    for (let x = x0; x <= x1; x++) { put(x, setTop + 1, z0, B.CONCRETE); put(x, setTop + 1, z1, B.CONCRETE); }
    for (let z = z0; z <= z1; z++) { put(x0, setTop + 1, z, B.CONCRETE); put(x1, setTop + 1, z, B.CONCRETE); }
    rx0 = x0 + 2; rx1 = x1 - 2; if (fd > 0) rz1 = z1 - 2; else rz0 = z0 + 2;
    shell(rx0, rz0, rx1, rz1, setTop + 1, top);
  }
  box(put, rx0, top, rz0, rx1, top, rz1, kind === 'office' ? B.CONCRETE : B.STONE_BRICK);
  // a parapet round the roof; on brick fronts a carved cornice under it
  for (let x = rx0; x <= rx1; x++) { put(x, top + 1, rz0, kind === 'office' ? B.STAR_STEEL : brickCol); put(x, top + 1, rz1, kind === 'office' ? B.STAR_STEEL : brickCol); }
  for (let z = rz0; z <= rz1; z++) { put(rx0, top + 1, z, kind === 'office' ? B.STAR_STEEL : brickCol); put(rx1, top + 1, z, kind === 'office' ? B.STAR_STEEL : brickCol); }
  if (kind !== 'office') for (let x = x0; x <= x1; x++) pr('cornice', x + 0.5, top - 0.25, fz, 0, fd);
  // shop: a striped awning over the sidewalk, a counter and shelves inside, a lit sign
  if (kind !== 'office') {
    const aw = ['awning_red', 'awning_green', 'awning_blue', 'awning_orange'][Math.floor(k * 4)];
    for (let x = x0 + 1; x < x1; x++) pr(aw, x + 0.5, G + 3, fz, 0, fd);
    put(((x0 + x1) >> 1) + 1, G + 4, front, B.GLOW);
  }
  for (let x = x0 + 1; x < x1; x++) put(x, G + 1, back - fd * 2, x % 3 ? B.BOOKSHELF : B.CHEST);
  if (x1 - x0 > 4) for (let x = x0 + 2; x < x1 - 1; x++) put(x, G + 1, front - fd * 3, B.PLANKS);
  put(x0 + 1, G + 3, (z0 + z1) >> 1, B.GLOW);
  // a fire escape on the alley side of brick buildings: a grated landing at every floor (you can stand on them)
  // and a stair down to the one below; the lowest stair comes down to the alley
  if (kind === 'walkup' && x1 - x0 >= 5) {
    const xc = Math.min(x1 - 1, x0 + 4);
    for (let f = 1; f < floors; f++) {
      pr('fireesc', xc, G + f * 4 + 1 - 1 / 16, bz, 0, -fd);
      for (let x = xc - 2; x < xc + 2; x++) put(x, G + f * 4, back - fd, B.CC_PROP);
    }
  }
  // the roof: a wooden water tower on old brick buildings, AC units, vents and a dish on the rest
  const wx = (rx0 + rx1) >> 1, wz = (rz0 + rz1) >> 1;
  if (kind === 'walkup' && k > 0.55) pr('watertower', wx + 0.5, top + 1, wz + 0.5, 0, fd);
  else {
    if (rx1 - rx0 >= 5) pr('acunit', rx0 + 2.5, top + 1, wz + 0.5, 0, fd);
    pr('vent', rx1 - 1.5, top + 1, rz0 + 2.5);
    if (hash3(x0, 99, z0, s) < 0.35) pr('dish', rx1 - 2.5, top + 1, rz1 - 2.5, 1, 0);
  }
}

// ---- Big Belly Burger: a chrome-and-red diner with a giant burger on the roof and booths inside.
function bigBelly(put, cx, cz, s) {
  cityBlockHalf(put, cx, cz, s, -1);
  const x0 = cx - 12, x1 = cx + 12, z0 = cz + 4, z1 = cz + 16;
  for (let y = G + 1; y <= G + 6; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const e = x === x0 || x === x1 || z === z0 || z === z1; if (!e) { put(x, y, z, 0); continue; }
    put(x, y, z, z === z1 && y >= G + 2 && y <= G + 4 && x !== x0 && x !== x1 ? (x === cx ? (y <= G + 3 ? 0 : B.GLASS) : B.GLASS) : y === G + 5 ? B.WOOL_RED : y === G + 1 ? B.STAR_STEEL : B.TERRA_WHITE);
  }
  box(put, x0, G + 7, z0, x1, G + 7, z1, B.STAR_STEEL); box(put, x0 + 1, G, z0 + 1, x1 - 1, G, z1 - 1, B.CHISELED);
  for (let x = x0 + 2; x < x1 - 1; x += 4) { put(x, G + 1, z1 - 2, B.WOOL_RED); put(x + 1, G + 1, z1 - 2, B.PLANKS); put(x + 2, G + 1, z1 - 2, B.WOOL_RED); }
  for (let x = x0 + 2; x <= x1 - 2; x++) put(x, G + 1, z0 + 3, x % 4 ? B.STAR_STEEL : B.FURNACE);
  // the burger: bun, lettuce, patty, cheese, bun, on a pole
  for (let y = 1; y <= 2; y++) put(cx, G + 7 + y, cz + 10, B.FENCE);
  const layers = [B.TERRA_ORANGE, B.WOOL_GREEN, B.TERRA_BROWN, B.WOOL_YELLOW, B.TERRA_ORANGE];
  layers.forEach((id, n) => { for (let dz = -2; dz <= 2; dz++) for (let dx = -3; dx <= 3; dx++) if (Math.abs(dx) + Math.abs(dz) < (n === 4 ? 4 : 5)) put(cx + dx, G + 10 + n, cz + 10 + dz, id); });
  for (let x = x0; x <= x1; x++) put(x, G + 6, z1 + 1, x % 2 ? B.GLOW : B.WOOL_RED);
}
function cityBlockHalf(put, cx, cz, s, side) { // just one row of buildings (the other half is a landmark)
  for (let z = cz - 2; z <= cz + 2; z++) for (let x = cx - 17; x <= cx + 17; x++) put(x, G, z, B.ASPHALT);
  const zf = cz + side * 17, zb = cz + side * 3; let x = cx - 17, n = 0;
  while (x < cx + 17) { const k = hash3(cx + n, 52, cz, s), w = Math.min(cx + 17 - x, 8 + Math.floor(k * 8)), x1 = w < 5 ? cx + 17 : x + w - 1;
    building(put, x, Math.min(zf, zb), x1, Math.max(zf, zb), side, k < 0.6 ? 'walkup' : 'office', k, s); x = x1 + 1; n++; }
}
// ---- Central City Picture News: a stately old newspaper building, stone base, tall arched windows, a big sign.
function pictureNews(put, cx, cz, s) {
  const x0 = cx - 15, x1 = cx + 15, z0 = cz - 12, z1 = cz + 14, top = G + 22;
  for (let y = G + 1; y <= top; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const ex = x === x0 || x === x1, ez = z === z0 || z === z1; if (!ex && !ez) { if ((y - G) % 5 === 0) put(x, y, z, B.CONCRETE); continue; }
    const f = (y - G - 1) % 5, col = ((ez ? x : z) % 3 + 3) % 3 === 0;
    let id = y <= G + 5 ? B.STONE_BRICK : B.TERRA_WHITE;
    if (!col && !(ex && ez) && f >= 1 && f <= 3 && y > G + 5) id = hash3(x, y, z, s) < 0.3 ? B.OFFICE_LIT : B.WINDOW;
    if (z === z1 && Math.abs(x - cx) <= 2 && y <= G + 4) id = Math.abs(x - cx) === 2 ? B.CHISELED : 0;
    put(x, y, z, id);
  }
  box(put, x0, top, z0, x1, top, z1, B.STONE_BRICK);
  for (let x = x0 - 1; x <= x1 + 1; x++) { put(x, top + 1, z1 + 1, B.CHISELED); put(x, G + 6, z1 + 1, B.CHISELED); }
  for (let x = cx - 9; x <= cx + 9; x++) for (let y = top - 3; y <= top - 1; y++) put(x, y, z1 + 1, y === top - 2 ? (x % 2 ? B.GLOW : B.WOOL_BLACK) : B.WOOL_BLACK); // the sign
  for (let y = 1; y <= 6; y++) put(cx, top + y, cz, B.FENCE); put(cx, top + 7, cz, B.GLOW);
  for (let x = cx - 6; x <= cx + 6; x += 3) for (let z = cz - 8; z <= cz + 8; z += 4) { put(x, G + 1, z, B.PLANKS); put(x, G + 2, z, B.LAB_SCREEN); }
}
// ---- Mercury Labs: a white tower of glass fins with a dome on top.
function mercury(put, cx, cz) {
  const R = 13, top = G + 30;
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
    const r = Math.hypot(dx, dz); if (r > R + 0.5) continue; const x = cx + dx, z = cz + dz, a = Math.atan2(dz, dx);
    put(x, G, z, B.LAB_FLOOR);
    for (let y = G + 1; y <= top; y++) {
      if (r > R - 1) put(x, y, z, Math.abs(Math.sin(a * 10)) < 0.25 ? B.TERRA_WHITE : (y - G) % 5 === 0 ? B.TERRA_WHITE : B.STAR_GLASS);
      else if ((y - G) % 5 === 0) put(x, y, z, B.LAB_FLOOR);
      if (dz === R && Math.abs(dx) <= 1 && y <= G + 3) put(x, y, z, 0);
    }
    const dy = Math.round(Math.sqrt(Math.max(0, R * R - r * r)) * 0.6); for (let y = 1; y <= dy; y++) if (y === dy || r > R - 1.5) put(x, top + y, z, B.STAR_GLASS);
  }
  for (let a = 0; a < 16; a++) { const t = a / 16 * Math.PI * 2; put(Math.round(cx + Math.cos(t) * 8), G + 4, Math.round(cz + Math.sin(t) * 8), B.GLOW); }
  for (let dx = -4; dx <= 4; dx++) put(cx + dx, G + 1, cz + 8, B.STAR_STEEL);
}
// ---- Central City Park: four lots of lawn, a pond with a little island, winding paths, a bandstand, woods.
function bigPark(put, cx, cz, i, j, s) {
  const pcx = -120, pcz = 72; // the park's centre (four lots, the streets inside it are paths)
  for (let z = cz - 24; z < cz + 24; z++) for (let x = cx - 24; x < cx + 24; x++) {
    const dx = x - pcx, dz = z - pcz, r = Math.hypot(dx * 0.8, dz);
    if (Math.abs(grid(x)) >= 18 && Math.abs(x - pcx) > 45 || Math.abs(grid(z)) >= 18 && Math.abs(z - pcz) > 45) continue; // keep the outer streets
    const path = Math.abs(r - 24) < 1.2 || Math.abs(dx - Math.sin(dz / 9) * 6) < 1.1 && r > 14;
    if (r < 12) { put(x, G - 2, z, B.SAND); put(x, G - 1, z, B.WATER); put(x, G, z, r < 3 ? B.GRASS : B.WATER); if (r < 3) put(x, G - 1, z, B.DIRT); continue; }
    put(x, G, z, path ? B.PATH : B.GRASS); for (let y = G + 1; y < G + 3; y++) put(x, y, z, 0);
    const h = hash3(x, 15, z, s);
    if (!path && r > 15 && r < 40 && h < 0.012) wtree(put, x, z, hash3(x, 16, z, s));
    else if (!path && h > 0.95) put(x, G + 1, z, h > 0.985 ? B.FLOWER_BLUE : B.TALL_GRASS);
  }
  if (i === -2 && j === 1) { // the bandstand on the island path's east side
    const bx = pcx + 30, bz = pcz; for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (Math.hypot(dx, dz) < 3.6) { put(bx + dx, G + 1, bz + dz, B.PLANKS); put(bx + dx, G + 6, bz + dz, B.ROOF_RED); }
    for (const [dx, dz] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) for (let y = 2; y <= 5; y++) put(bx + dx, G + y, bz + dz, B.FENCE);
  }
  wtree(put, pcx, pcz, 0.9, G);
}
// ---- Iron Heights: the prison out west. Grey walls, watchtowers, a visiting room.
export const IRON = { x: -270, z: 10 };
function ironHeights(put) {
  const { x: X, z: Z } = IRON, W = 22, Dd = 18, y0 = G;
  for (let z = Z - Dd - 6; z <= Z + Dd + 14; z++) for (let x = X - W - 6; x <= X + W + 6; x++) { for (let y = y0 + 1; y < y0 + 12; y++) put(x, y, z, 0); put(x, y0, z, B.GRAVEL); for (let y = y0 - 4; y < y0; y++) put(x, y, z, B.STONE); }
  for (let z = Z - Dd; z <= Z + Dd; z++) for (let x = X - W; x <= X + W; x++) {
    const e = x === X - W || x === X + W || z === Z - Dd || z === Z + Dd; if (!e) continue;
    const gate = z === Z + Dd && Math.abs(x - X) <= 2;
    for (let y = y0 + 1; y <= y0 + 9; y++) put(x, y, z, gate && y <= y0 + 4 ? 0 : y === y0 + 9 ? B.FENCE : B.CONCRETE);
  }
  for (const [dx, dz] of [[-W, -Dd], [W, -Dd], [-W, Dd], [W, Dd]]) { for (let y = 1; y <= 13; y++) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) put(X + dx + a, y0 + y, Z + dz + b, y > 11 ? (a || b ? B.GLASS : B.GLOW) : B.CONCRETE); box(put, X + dx - 2, y0 + 14, Z + dz - 2, X + dx + 2, y0 + 14, Z + dz + 2, B.ROOF_SLATE); }
  // the block inside, with the visiting room by the gate: a long table split by glass, two phones
  const bx0 = X - 14, bx1 = X + 14, bz0 = Z - 12, bz1 = Z + 6;
  for (let y = y0 + 1; y <= y0 + 8; y++) for (let z = bz0; z <= bz1; z++) for (let x = bx0; x <= bx1; x++) {
    const e = x === bx0 || x === bx1 || z === bz0 || z === bz1; if (!e) { if (y === y0 + 5 && z < Z - 2) put(x, y, z, B.CONCRETE); continue; }
    put(x, y, z, z === bz1 && Math.abs(x - X) <= 1 && y <= y0 + 3 ? 0 : (y === y0 + 3 && x % 4 === 0 ? B.FENCE : B.CONCRETE));
  }
  box(put, bx0, y0 + 9, bz0, bx1, y0 + 9, bz1, B.CONCRETE);
  for (let x = X - 8; x <= X + 8; x++) { put(x, y0 + 1, Z + 1, B.PLANKS); for (let y = 2; y <= 4; y++) put(x, y0 + y, Z + 1, B.GLASS); }
  for (const dx of [-3, 3]) { put(X + dx, y0 + 2, Z + 2, B.WOOL_BLACK); put(X + dx, y0 + 2, Z, B.WOOL_BLACK); }
  for (let x = X - 8; x <= X + 8; x += 4) put(x, y0 + 8, Z, B.GLOW);
  for (let x = X - 8; x <= X + 8; x += 4) for (let z = bz0 + 2; z < Z - 3; z += 4) { put(x, y0 + 1, z, B.BED); put(x, y0 + 1, z + 1, B.BED_HEAD); for (let y = 1; y <= 4; y++) put(x + 2, y0 + y, z, B.FENCE); }
  // a road from the city gate to the prison gate
  for (let x = CITY.x0 - 1; x >= X + 2; x--) for (let dz = -3; dz <= 3; dz++) { put(x, y0, Z + Dd + 8 + dz, dz === 0 && x % 6 < 3 ? B.ROAD_LINE : B.ASPHALT); for (let y = 1; y < 10; y++) put(x, y0 + y, Z + Dd + 8 + dz, 0); }
  for (let z = Z + Dd + 1; z <= Z + Dd + 5; z++) for (let dx = -2; dx <= 2; dx++) put(X + dx, y0, z, B.ASPHALT);
}

// Glass towers: concrete core, curtain walls lit at random, a lobby at street level, roof plant.
function tower(put, cx, cz, i, j, s) {
  const zoom = i === -1 && j === 1;
  const k = hash3(i, 41, j, s), d = Math.hypot(cx + 24, cz), tall = zoom ? TOWER_TOP : Math.round(14 + (1 - Math.min(1, d / 220)) * 20 + k * 10);
  const w = zoom ? 13 : 9 + Math.floor(hash3(i, 42, j, s) * 6), dd = zoom ? 13 : 9 + Math.floor(hash3(i, 43, j, s) * 6);
  const x0 = cx - w, x1 = cx + w, z0 = cz - dd, z1 = cz + dd, top = G + tall, brick = !zoom && k < 0.3;
  for (let y = G + 1; y <= top; y++) {
    const floor = (y - G) % 4 === 0, lobby = y <= G + 4;
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const ex = x === x0 || x === x1, ez = z === z0 || z === z1; if (!ex && !ez) { if (floor && !lobby) put(x, y, z, B.CONCRETE); continue; }
      const corner = ex && ez, col = ((ex ? z : x) % 5 + 5) % 5 === 0;
      let id;
      if (corner || floor) id = brick ? B.STONE_BRICK : B.CONCRETE;
      else if (lobby) { const door = ez && z === z1 && Math.abs(x - cx) <= 1 && y <= G + 3; id = door ? 0 : col ? B.CONCRETE : B.GLASS; }
      else if (brick) id = col ? B.CITY_BRICK : (y % 4 === 2 || y % 4 === 3) && hash3(x * 7 + z, y, 3, s) < 0.5 ? B.OFFICE_LIT : (y % 4 === 1 ? B.CITY_BRICK : B.WINDOW);
      else id = col ? B.CONCRETE : hash3(x * 3 + z * 5, y >> 2, 7, s) < 0.32 ? B.OFFICE_LIT : B.OFFICE_GLASS;
      put(x, y, z, id);
    }
  }
  box(put, x0, top, z0, x1, top, z1, B.CONCRETE);
  for (let x = x0; x <= x1; x++) { put(x, top + 1, z0, B.FENCE); put(x, top + 1, z1, B.FENCE); }
  for (let z = z0; z <= z1; z++) { put(x0, top + 1, z, B.FENCE); put(x1, top + 1, z, B.FENCE); }
  if (zoom) { // a helipad and a mast: the highest point in the city
    for (let a = 0; a < 64; a++) { const t = a / 64 * Math.PI * 2; put(Math.round(cx + Math.cos(t) * 6), top, Math.round(cz + Math.sin(t) * 6), B.SNOW_BLOCK); }
    for (let y = 1; y <= 4; y++) put(cx + 10, top + y, cz - 10, B.FENCE); put(cx + 10, top + 5, cz - 10, B.GLOW);
  } else { box(put, cx - 2, top + 1, cz - 2, cx + 1, top + 2, cz + 1, B.STAR_STEEL); put(cx + 3, top + 1, cz + 3, B.FURNACE); }
  // lobby: a desk and lights
  for (let x = cx - 3; x <= cx + 3; x++) put(x, G + 1, z1 - 4, B.PLANKS);
  put(cx - 4, G + 4, z1 - 2, B.GLOW); put(cx + 4, G + 4, z1 - 2, B.GLOW);
  lamp(put, x0 - 2, z1 + 2); lamp(put, x1 + 2, z1 + 2);
}

function park(put, cx, cz, s) {
  for (let z = cz - 17; z <= cz + 17; z++) for (let x = cx - 17; x <= cx + 17; x++) {
    const p = Math.abs(x - cx) <= 1 || Math.abs(z - cz) <= 1; put(x, G, z, p ? B.PATH : B.GRASS);
    const r = hash3(x, 13, z, s); if (!p && r > 0.94) put(x, G + 1, z, r > 0.985 ? B.FLOWER_RED : B.TALL_GRASS);
  }
  for (const [dx, dz] of [[-10, -10], [10, -9], [-9, 11], [11, 10], [-13, 2], [13, -2]]) wtree(put, cx + dx, cz + dz, hash3(cx + dx, 3, cz + dz, s));
  for (const d of [-6, 6]) { put(cx + d, G + 1, cz + 3, B.PLANKS); put(cx + d + 1, G + 1, cz + 3, B.PLANKS); }
  lamp(put, cx + 3, cz + 3); lamp(put, cx - 3, cz - 3);
}
function riverPark(put, cx, cz, s) {
  for (let z = cz - 17; z <= cz + 17; z++) for (let x = Math.max(cx - 17, RIVER[1] + 1); x <= cx + 17; x++) put(x, G, z, x === RIVER[1] + 2 ? B.SIDEWALK : B.GRASS);
  for (let z = cz - 15; z <= cz + 15; z += 7) wtree(put, RIVER[1] + 8, z, hash3(z, 4, cx, s));
  for (let z = cz - 17; z <= cz + 17; z++) put(RIVER[1] + 1, G + 1, z, B.FENCE);
  for (let z = cz - 17; z <= cz + 17; z++) put(RIVER[0] - 1, G + 1, z, B.FENCE); // railing on the west quay
}

// ---- Central City Plaza: the landing. Paving in rings, a fountain with a lightning bolt, planters, the big screen.
function plaza(put) {
  for (let z = -17; z <= 17; z++) for (let x = -17; x <= 17; x++) {
    const r = Math.hypot(x, z); put(x, G, z, r < 6 ? B.STONE_BRICK : (Math.floor(r) % 4 === 0 ? B.CHISELED : B.SIDEWALK));
  }
  for (let z = -5; z <= 5; z++) for (let x = -5; x <= 5; x++) { const r = Math.hypot(x, z); if (r <= 5.2 && r > 4.2) put(x, G + 1, z, B.STONE_BRICK); else if (r <= 4.2) { put(x, G, z, B.WATER); put(x, G - 1, z, B.STONE_BRICK); } }
  // the bolt in the middle: a jagged column of gold and glow
  for (const [x, y, z, id] of [[0, 1, 0, B.STONE_BRICK], [0, 2, 0, B.GOLD_BLOCK], [1, 3, 0, B.GOLD_BLOCK], [0, 4, 0, B.GOLD_BLOCK], [-1, 5, 0, B.GOLD_BLOCK], [0, 6, 0, B.GLOW], [1, 7, 0, B.GOLD_BLOCK]]) put(x, G + y, z, id);
  for (const [x, z] of [[-12, -12], [12, -12], [-12, 12], [12, 12]]) { box(put, x - 1, G + 1, z - 1, x + 1, G + 1, z + 1, B.STONE_BRICK); put(x, G + 1, z, B.GRASS); wtree(put, x, z, 0.5, G + 1); }
  for (const [x, z] of [[-8, 0], [8, 0], [0, -8]]) { put(x, G + 1, z, B.PLANKS); put(x, G + 1, z + 1, B.PLANKS); }
  for (const [x, z] of [[-15, -6], [15, -6], [-15, 6], [15, 6]]) lamp(put, x, z);
  // the big screen on two legs, facing the plaza from the north
  for (const x of [-6, 6]) for (let y = 1; y <= 8; y++) put(x, G + y, -15, B.STAR_STEEL);
  box(put, -5, G + 6, -15, 5, G + 11, -15, B.LAB_SCREEN); for (let x = -6; x <= 6; x++) { put(x, G + 5, -15, B.STAR_STEEL); put(x, G + 12, -15, B.STAR_STEEL); }
}

// ---- Jitters: a corner café. Brown brick, big windows, a striped awning, the glowing sign, tables and a counter.
function jitters(put, cx, cz) {
  const x0 = cx - 14, x1 = cx + 2, z0 = cz - 10, z1 = cz + 10, y1 = G + 6;
  box(put, x0, G + 1, z0, x1, y1 + 1, z1, 0);
  for (let y = G + 1; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const ex = x === x0 || x === x1, ez = z === z0 || z === z1; if (!ex && !ez) continue;
    const front = z === z1 || x === x0, win = front && y >= G + 2 && y <= G + 4 && !(ex && ez) && ((ez ? x : z) % 4 + 4) % 4 !== 0;
    const door = z === z1 && (x === x0 + 4) && y <= G + 3;
    put(x, y, z, door ? 0 : win ? B.GLASS : y === G + 5 && front ? B.CAFE_SIGN : B.TERRA_BROWN);
  }
  box(put, x0, y1 + 1, z0, x1, y1 + 1, z1, B.ROOF_SLATE);
  for (let x = x0 - 1; x <= x1 + 1; x++) { put(x, G + 5, z1 + 1, (x & 1) ? B.TERRA_BROWN : B.WOOL_WHITE); } // the awning
  for (let z = z0 - 1; z <= z1 + 1; z++) put(x0 - 1, G + 5, z, (z & 1) ? B.TERRA_BROWN : B.WOOL_WHITE);
  box(put, x0 + 1, G, z0 + 1, x1 - 1, G, z1 - 1, B.PLANKS);
  for (let x = x0 + 2; x <= x1 - 2; x++) { put(x, G + 1, z0 + 3, B.PLANKS); } // the counter
  pr('espresso', x0 + 4, G + 2, z0 + 3.5, 0, -1); put(x1 - 3, G + 2, z0 + 3, B.CHEST); // the espresso machine faces the barista; the till
  for (const x of [x0 + 8, x0 + 9]) put(x, G + 1, z0 + 3, 0); fp(put, 'pastrycase', x0 + 9, G + 1, z0 + 3.5, 0, 1, 2);
  pr('menuboard', x0 + 5.5, G + 3, z0 + 1, 0, 1); pr('menuboard', x0 + 11.5, G + 3, z0 + 1, 0, 1); fp(put, 'counter_coffee', x0 + 2.5, G + 1, z0 + 1.5, 0, 1); fp(put, 'sink', x0 + 3.5, G + 1, z0 + 1.5, 0, 1); fp(put, 'fridge', x1 - 1.5, G + 1, z0 + 1.5, 0, 1, 1, 1, 2);
  for (const [x, z] of [[x0 + 3, z1 - 3], [x0 + 8, z1 - 3], [x0 + 3, z0 + 7], [x0 + 8, z0 + 7], [x0 + 12, z1 - 3]]) { fp(put, 'cafetable', x + 0.5, G + 1, z + 0.5, 0, 1); pr('stool', x - 0.4, G + 1, z + 0.5, 1, 0); pr('stool', x + 1.4, G + 1, z + 0.5, -1, 0); }
  for (const z of [z0 + 6, z0 + 12]) fp(put, 'sofa_brown', x1 - 0.9, G + 1, z + 0.5, -1, 0, 3); fp(put, 'plant', x0 + 1.5, G + 1, z1 - 1.5, 0, 1, 0); pr('frame', x1 - 0.05, G + 3, z0 + 9.5, -1, 0);
  for (let x = x0 + 2; x <= x1 - 2; x += 5) put(x, y1, cz, B.GLOW);
  // the shop next door (a bookstore)
  for (let y = G + 1; y <= G + 8; y++) for (let z = z0; z <= z1; z++) for (let x = x1 + 2; x <= cx + 14; x++) {
    const e = x === x1 + 2 || x === cx + 14 || z === z0 || z === z1; if (!e) continue;
    put(x, y, z, z === z1 && y >= G + 2 && y <= G + 4 && x > x1 + 3 && x < cx + 13 ? B.GLASS : y === G + 8 ? B.STONE_BRICK : B.CITY_BRICK);
  }
  box(put, x1 + 2, G + 8, z0, cx + 14, G + 8, z1, B.STONE_BRICK);
  for (let x = x1 + 4; x <= cx + 12; x++) put(x, G + 1, z0 + 2, B.BOOKSHELF);
  for (let z = cz - 2; z <= cz + 2; z++) put(x1 + 2, G + 1, z, z === cz ? 0 : B.CITY_BRICK), put(x1 + 2, G + 2, z, z === cz ? 0 : B.CITY_BRICK);
  for (const x of [x0 - 3, x1 + 1, cx + 16]) lamp(put, x, z1 + 3);
}

// ---- CCPD: three floors of brick on a stone base, a blue band, steps up to the doors, Barry's lab on top.
function precinct(put, cx, cz) {
  const x0 = cx - 14, x1 = cx + 14, z0 = cz - 14, z1 = cz + 14, top = G + 15;
  for (let y = G + 1; y <= top; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const ex = x === x0 || x === x1, ez = z === z0 || z === z1, slab = y === G + 5 || y === G + 10;
    if (!ex && !ez) { if (slab && !(x >= x1 - 4 && x <= x1 - 2 && z >= z0 + 2 && z <= z0 + 12)) put(x, y, z, B.CONCRETE); continue; }
    const f = (y - G - 1) % 5, col = ((ez ? x : z) % 4 + 4) % 4 === 0, corner = ex && ez;
    let id = y <= G + 2 ? B.STONE_BRICK : B.CITY_BRICK;
    if (slab) id = B.WOOL_BLUE;
    else if (!corner && !col && (f === 1 || f === 2) && y > G + 1) id = B.WINDOW;
    if (z === z1 && Math.abs(x - cx) <= 2 && y <= G + 3) id = Math.abs(x - cx) === 2 ? B.STONE_BRICK : 0; // the doors
    put(x, y, z, id);
  }
  box(put, x0, top, z0, x1, top, z1, B.STONE_BRICK);
  for (let x = x0; x <= x1; x++) { put(x, top + 1, z0, B.STONE_BRICK); put(x, top + 1, z1, B.STONE_BRICK); }
  // a skylight over the lab, the sign and flagpole out front, the steps
  box(put, cx + 2, top, cz - 12, cx + 10, top, cz - 2, B.GLASS);
  for (let x = cx - 4; x <= cx + 4; x++) { put(x, G + 4, z1 + 1, B.GLOW); put(x, G + 5, z1 + 1, B.WOOL_BLUE); }
  for (let x = cx - 3; x <= cx + 3; x++) { put(x, G, z1 + 1, B.STONE_BRICK); put(x, G, z1 + 2, B.STONE_BRICK); }
  for (let y = 1; y <= 9; y++) put(cx + 9, G + y, z1 + 4, B.FENCE); put(cx + 9, G + 9, z1 + 4, B.WOOL_BLUE); put(cx + 10, G + 9, z1 + 4, B.WOOL_WHITE);
  // ground floor: front desk, the bullpen
  for (let x = cx - 5; x <= cx + 5; x++) put(x, G + 1, z1 - 5, B.PLANKS);
  for (let dz = -9; dz <= 3; dz += 4) for (const dx of [-9, -5, 5, 9]) { fp(put, 'desk_office', cx + dx + 1, G + 1, cz + dz + 0.5, 0, 1, 2); pr('chair_desk', cx + dx + 1, G + 1, cz + dz + 1.7, 0, -1); }
  for (const z of [cz - 10, cz - 8, cz - 6]) fp(put, 'filing', x0 + 1.5, G + 1, z + 0.5, 1, 0); fp(put, 'watercooler', x0 + 1.5, G + 1, cz + 6.5, 1, 0);
  for (const x of [cx - 7, cx + 7]) fp(put, 'plant', x + 0.5, G + 1, z1 - 1.5, 0, -1, 0);
  for (let x = x0 + 2; x <= x1 - 2; x += 6) for (const y of [G + 4, G + 9, G + 14]) put(x, y, cz, B.GLOW);
  // stairs in the north-east corner, floor to floor
  for (let f = 0; f < 2; f++) for (let i = 0; i < 5; i++) { const y = G + 1 + f * 5 + i, z = z0 + 2 + i * 2; put(x1 - 3, y, z, B.PLANKS); put(x1 - 3, y, z + 1, B.PLANKS); put(x1 - 2, y, z, B.PLANKS); put(x1 - 2, y, z + 1, B.PLANKS); }
  // top floor: Barry's crime lab (east half): benches, a chalkboard, shelves of chemicals, a microscope, a sofa
  const ly = G + 11;
  for (let z = z0 + 1; z < z1; z++) put(cx, ly, z, z === cz - 6 || z === cz - 5 ? 0 : B.PLASTER), put(cx, ly + 1, z, z === cz - 6 || z === cz - 5 ? 0 : B.PLASTER), put(cx, ly + 2, z, B.PLASTER);
  // two rows of lab benches under the skylight, a microscope, glassware, a centrifuge and a workstation on them;
  // the chalkboard of equations on the east wall, the evidence board (photos, red string) on the partition,
  // shelves of reference books and files along the south wall, a desk, and the old sofa he sleeps on
  for (const z of [cz - 3.5, cz + 2.5]) for (const x of [cx + 4, cx + 6, cx + 8]) fp(put, 'labbench', x, ly, z, 0, 1, 2);
  pr('microscope', cx + 3.6, ly + 1, cz - 3.4, 0, 1); pr('glassware', cx + 6, ly + 1, cz - 3.5, 0, 1); pr('centrifuge', cx + 8.4, ly + 1, cz - 3.5, 0, 1);
  pr('computer', cx + 6, ly + 1, cz + 2.6, 0, 1); pr('glassware', cx + 8.2, ly + 1, cz + 2.5, 0, 1); pr('microscope', cx + 3.6, ly + 1, cz + 2.6, 0, 1);
  pr('chair_desk', cx + 6, ly, cz + 3.8, 0, -1); pr('chair_desk', cx + 4, ly, cz - 2.3, 0, -1);
  pr('chalkboard', x1, ly + 0.4, cz + 0.5, -1, 0); pr('evidenceboard', cx + 1, ly + 0.6, cz + 5, 1, 0);
  for (const x of [cx + 3, cx + 5, cx + 7]) fp(put, 'bookcase', x, ly, z1 - 0.6, 0, -1, 2, 1, 2);
  for (const x of [cx + 8.5, cx + 9.5]) fp(put, 'filing', x, ly, z1 - 0.6, 0, -1);
  fp(put, 'desk_office', cx + 11, ly, cz + 9.5, 0, 1, 2); pr('chair_desk', cx + 11, ly, cz + 10.7, 0, -1);
  fp(put, 'sofa_brown', cx + 3.5, ly, z0 + 1.6, 0, 1, 3); fp(put, 'plant', cx + 12.5, ly, z1 - 1.5, 0, 1, 0); fp(put, 'watercooler', cx + 1.5, ly, cz - 8.5, 1, 0);
  for (let x = cx + 1; x <= x1 - 1; x += 4) put(x, ly + 3, cz + 6, B.GLOW);
}

// ---- The alley behind the warehouses: two brick blocks, dumpsters, fire escapes.
function alley(put, cx, cz, s) {
  for (const [a, b] of [[cx - 16, cx - 3], [cx + 3, cx + 16]]) {
    for (let y = G + 1; y <= G + 12; y++) for (let z = cz - 16; z <= cz + 16; z++) for (let x = a; x <= b; x++) {
      const e = x === a || x === b || z === cz - 16 || z === cz + 16; if (!e) { if (y % 4 === 0) put(x, y, z, B.CONCRETE); continue; }
      put(x, y, z, (y % 4 === 2 && ((x + z) % 3 === 0)) ? B.WINDOW : B.CITY_BRICK);
    }
    box(put, a, G + 13, cz - 16, b, G + 13, cz + 16, B.CONCRETE);
  }
  for (let z = cz - 16; z <= cz + 16; z++) for (let x = cx - 2; x <= cx + 2; x++) put(x, G, z, hash3(x, 2, z, s) < 0.2 ? B.GRAVEL : B.ASPHALT);
  for (const z of [cz - 9, cz + 6]) { box(put, cx - 2, G + 1, z, cx - 2, G + 2, z + 2, B.WOOL_GREEN); }
  for (let y = G + 4; y <= G + 12; y += 4) for (let z = cz - 4; z <= cz + 4; z++) put(cx + 2, y, z, B.FENCE);
  put(cx + 2, G + 3, cz, B.LANTERN);
  for (let y = G + 1; y <= G + 2; y++) put(cx - 3, y, cz + 2, B.PLANKS); // Rourke's back door (the drilled lock is flash.js evidence)
  put(cx - 3, G + 3, cz + 2, B.GLOW);
}

// ---- The docks warehouse (the Rogues): a big corrugated shed with roller doors, crates, a crane on the quay.
function warehouse(put, cx, cz) {
  const x0 = cx - 15, x1 = cx + 15, z0 = cz - 14, z1 = cz + 14, top = G + 10;
  for (let z = z0 - 2; z <= z1 + 2; z++) for (let x = x0 - 2; x <= x1 + 2; x++) put(x, G, z, B.ASPHALT);
  for (let y = G + 1; y <= top; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const e = x === x0 || x === x1 || z === z0 || z === z1; if (!e) continue;
    const door = (z === z1 || x === x1) && Math.abs((z === z1 ? x - cx : z - cz)) <= 4 && y <= G + 6;
    put(x, y, z, door ? 0 : y === top ? B.CONCRETE : (((x + z) & 1) ? B.STONE : B.CONCRETE));
  }
  for (let r = 0; r <= 4; r++) box(put, x0, top + r, z0 + r * 3, x1, top + r, z1 - r * 3, B.ROOF_SLATE);
  for (let x = x0 + 1; x < x1; x++) for (let z = z0 + 1; z < z1; z++) put(x, G + 9, z, 0);
  for (const [x, z, h] of [[x0 + 3, z0 + 3, 3], [x0 + 4, z0 + 7, 2], [x1 - 4, z0 + 3, 4], [x0 + 3, z1 - 5, 2], [cx, cz - 6, 2], [cx + 6, cz + 2, 3], [x1 - 6, z1 - 6, 2]])
    for (let y = 1; y <= h; y++) { put(x, G + y, z, B.PLANKS); put(x + 1, G + y, z, y === h ? B.CHEST : B.PLANKS); put(x, G + y, z + 1, B.PLANKS); }
  for (let x = x0 + 4; x < x1; x += 7) put(x, G + 8, cz, B.LANTERN);
}

// ---- Midway Elementary: two floors of brick, the yard, the hoop, the hedge and the garden shed (the hiding place).
function school(put, cx, cz, s) {
  const x0 = cx - 6, x1 = cx + 16, z0 = cz - 14, z1 = cz + 2, top = G + 10;
  for (let z = cz - 17; z <= cz + 17; z++) for (let x = cx - 17; x <= cx + 17; x++) put(x, G, z, z > z1 + 1 && x < x1 ? B.ASPHALT : B.GRASS);
  for (let y = G + 1; y <= top; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const ex = x === x0 || x === x1, ez = z === z0 || z === z1; if (!ex && !ez) { if (y === G + 5) put(x, y, z, B.PLANKS); continue; }
    const win = (y === G + 2 || y === G + 3 || y === G + 7 || y === G + 8) && ((ez ? x : z) % 3 !== 0) && !(ex && ez);
    const door = z === z1 && (x === cx + 2 || x === cx + 3) && y <= G + 3;
    put(x, y, z, door ? 0 : win ? B.WINDOW : y === top ? B.STONE_BRICK : B.CITY_BRICK);
  }
  box(put, x0, top, z0, x1, top, z1, B.ROOF_SLATE);
  for (let x = cx; x <= cx + 5; x++) put(x, G + 6, z1 + 1, B.WOOL_WHITE);
  // yard markings, a hoop, the hedge that hides the shed corner, the shed
  for (let x = cx - 12; x <= cx + 10; x++) put(x, G, cz + 10, B.SNOW_BLOCK);
  for (let y = 1; y <= 4; y++) put(cx - 10, G + y, cz + 10, B.FENCE); put(cx - 10, G + 5, cz + 10, B.WOOL_WHITE); put(cx - 9, G + 5, cz + 10, B.WOOL_RED);
  for (let x = cx - 17; x <= cx + 17; x++) { if (Math.abs(x - (cx - 2)) > 1) put(x, G + 1, cz + 17, B.FENCE); }
  for (let z = cz - 17; z <= cz + 10; z++) put(cx - 17, G + 1, z, B.FENCE);
  for (let z = cz + 4; z <= cz + 16; z++) { put(cx - 13, G + 1, z, B.LEAVES); put(cx - 13, G + 2, z, B.LEAVES); }
  const [sx, sz] = SPOTS.shed; // the shed: planks, a slate roof, an open doorway facing east, dark inside
  for (let y = G + 1; y <= G + 3; y++) for (let z = sz - 2; z <= sz + 2; z++) for (let x = sx - 2; x <= sx + 2; x++) {
    const e = x === sx - 2 || x === sx + 2 || z === sz - 2 || z === sz + 2; if (!e) { put(x, y, z, 0); continue; }
    put(x, y, z, x === sx + 2 && z === sz && y <= G + 2 ? 0 : B.PLANKS);
  }
  box(put, sx - 3, G + 4, sz - 3, sx + 3, G + 4, sz + 3, B.ROOF_SLATE);
  put(sx - 1, G + 1, sz - 1, B.HAY); put(sx - 1, G + 1, sz + 1, B.CHEST);
  for (const x of [cx - 4, cx + 8]) wtree(put, x, cz + 14, 0.4);
}

// ---- A suburban house. kind seeds its colour; west = the Wests' (Joe and Iris).
function house(put, cx, cz, id, s, west) {
  const k = hash3(id, 61, 7, s), walls = west ? B.TERRA_YELLOW : [B.PLASTER, B.TERRA_WHITE, B.BRICK, B.TERRA_ORANGE, B.WOOL_WHITE][Math.floor(k * 5)];
  const roof = k > 0.5 ? B.ROOF_SLATE : B.ROOF_RED, x0 = cx - 7, x1 = cx + 7, z0 = cz - 4, z1 = cz + 8, y0 = G;
  for (let y = y0 + 1; y <= y0 + 4; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const ex = x === x0 || x === x1, ez = z === z0 || z === z1; if (!ex && !ez) continue;
    const door = z === z1 && x === cx && y <= y0 + 2, win = (y === y0 + 2 || y === y0 + 3) && !(ex && ez) && ((ez ? x - cx : z - cz) % 3 === 1);
    put(x, y, z, door ? 0 : win ? B.WINDOW : walls);
  }
  box(put, x0 + 1, y0, z0 + 1, x1 - 1, y0, z1 - 1, B.PLANKS); box(put, x0, y0 + 5, z0, x1, y0 + 5, z1, B.PLANKS);
  for (let r = 0; r <= 5; r++) for (let x = x0 - 1; x <= x1 + 1; x++) { put(x, y0 + 5 + r, z0 - 1 + r, roof); put(x, y0 + 5 + r, z1 + 1 - r, roof); if (r && x >= x0 && x <= x1 && (x === x0 || x === x1)) for (let z = z0 - 1 + r + 1; z < z1 + 1 - r; z++) put(x, y0 + 5 + r, z, walls); }
  for (let z = z1 + 1; z <= cz + 17; z++) put(cx, y0, z, B.PATH);
  for (let x = cx - 17; x <= cx + 17; x++) if (Math.abs(x - cx) > 1) put(x, y0 + 1, cz + 16, B.FENCE);
  // inside: a living room at the front (sofa, TV, coffee table on a rug), the kitchen along the back, a dining table, a bed
  const y = y0 + 1;
  pr('rug', cx - 3.5, y, cz + 5, 0, 1);
  fp(put, west ? 'sofa' : 'sofa_brown', cx - 3.5, y, cz + 3.5, 0, 1, 3);
  fp(put, 'coffeetable', cx - 4, y, cz + 5.5, 0, 1, 2); fp(put, 'tv', cx - 4, y, z1 - 0.6, 0, -1, 2);
  fp(put, 'floorlamp', cx - 1.5, y, cz + 3.5, 0, 1, 0); fp(put, 'plant', cx + 5.5, y, z1 - 1.5, 0, 1, 0);
  fp(put, 'counter', cx + 1.5, y, z0 + 1.5, 0, 1); fp(put, 'sink', cx + 2.5, y, z0 + 1.5, 0, 1); fp(put, 'stove', cx + 3.5, y, z0 + 1.5, 0, 1);
  fp(put, 'counter_coffee', cx + 4.5, y, z0 + 1.5, 0, 1); fp(put, 'fridge', cx + 5.5, y, z0 + 1.5, 0, 1, 1, 1, 2);
  fp(put, 'table', cx + 4, y, cz + 2.5, 0, 1, 2); for (const dx of [-0.5, 0.5]) { pr('chair', cx + 4 + dx, y, cz + 1.6, 0, 1); pr('chair', cx + 4 + dx, y, cz + 3.4, 0, -1); }
  fp(put, west ? 'bed' : 'bed_kid', cx - 5.5, y, cz - 2, 0, 1, 1, 2); fp(put, 'bookcase', cx - 3, y, z0 + 0.6, 0, 1, 2, 1, 2);
  pr('frame', x1, y + 1.4, cz + 5.5, -1, 0); if (west) { pr('frame', x1, y + 1.4, cz + 3.5, -1, 0); fp(put, 'desk', cx - 1, y, z0 + 0.6, 0, 1, 2); pr('chair_desk', cx - 1, y, z0 + 1.8, 0, 1); }
  put(cx - 4, y0 + 4, cz + 2, B.GLOW); put(cx + 4, y0 + 4, cz + 2, B.GLOW);
  for (const [dx, dz] of [[-12, 12], [12, -12]]) wtree(put, cx + dx, cz + dz, hash3(cx + dx, 1, cz + dz, s));
  if (west) { put(cx + 3, y0 + 1, z1 + 3, B.CC_PROP); pr('mailbox', cx + 3.5, y0 + 1, z1 + 3.5, 0, 1); }
}

// ---- The Allen house: two storeys of white siding, a porch, the living room with the fireplace (the night of the
// storm), stairs, Barry's room upstairs with the bed, the desk and a shelf of science books.
function allenHouse(put, cx, cz) {
  const x0 = cx - 9, x1 = cx + 9, z0 = cz - 6, z1 = cz + 9, y0 = G, W = B.PLASTER, TRIM = B.WOOL_WHITE;
  for (let z = cz - 17; z <= cz + 17; z++) for (let x = cx - 17; x <= cx + 17; x++) put(x, G, z, B.GRASS);
  for (let y = y0 + 1; y <= y0 + 9; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const ex = x === x0 || x === x1, ez = z === z0 || z === z1;
    if (!ex && !ez) { if (y === y0 + 5 && !(x >= x0 + 1 && x <= x0 + 2 && z >= z0 + 2 && z <= z0 + 8)) put(x, y, z, B.PLANKS); continue; }
    const fy = y > y0 + 5 ? y - y0 - 5 : y - y0, corner = ex && ez;
    let id = y === y0 + 5 ? TRIM : corner ? TRIM : W;
    if ((fy === 2 || fy === 3) && !corner && y !== y0 + 5 && ((ez ? x - cx : z - cz) % 4 === 2 || (ez ? x - cx : z - cz) % 4 === -2)) id = B.WINDOW;
    if (z === z1 && x === cx - 4 && y <= y0 + 2) id = 0; // front door
    put(x, y, z, id);
  }
  box(put, x0 + 1, y0, z0 + 1, x1 - 1, y0, z1 - 1, B.PLANKS);
  for (let r = 0; r <= 9; r++) for (let x = x0 - 1; x <= x1 + 1; x++) {
    const za = z0 - 1 + r, zb = z1 + 1 - r; if (za > zb) break;
    put(x, y0 + 10 + Math.floor(r * 0.7), za, B.ROOF_SLATE); put(x, y0 + 10 + Math.floor(r * 0.7), zb, B.ROOF_SLATE);
    if (x === x0 || x === x1) for (let z = za + 1; z < zb; z++) put(x, y0 + 10 + Math.floor(r * 0.7), z, W);
  }
  // porch, steps, path, mailbox, picket fence
  for (let x = x0; x <= cx; x++) { put(x, y0, z1 + 1, B.PLANKS); put(x, y0, z1 + 2, B.PLANKS); put(x, y0 + 4, z1 + 1, B.ROOF_SLATE); put(x, y0 + 4, z1 + 2, B.ROOF_SLATE); }
  for (const x of [x0, cx]) for (let y = 1; y <= 3; y++) put(x, y0 + y, z1 + 2, B.FENCE);
  for (let z = z1 + 3; z <= cz + 17; z++) put(cx - 4, y0, z, B.PATH);
  for (let x = cx - 17; x <= cx + 17; x++) if (Math.abs(x - (cx - 4)) > 1) put(x, y0 + 1, cz + 16, B.FENCE);
  put(cx - 7, y0 + 1, cz + 15, B.FENCE); put(cx - 7, y0 + 2, cz + 15, B.WOOL_RED);
  // living room (front-left): sofa, armchair, the fireplace on the west wall, a rug, a lamp
  const y1f = y0 + 1;
  fp(put, 'fireplace', x0 + 1, y1f, cz + 3, 1, 0, 2, 1); pr('frame', x0 + 1, y1f + 2.6, cz + 0.5, 1, 0);
  pr('rug', cx - 2.5, y1f, cz + 2.5, 1, 0);
  fp(put, 'sofa', cx + 1.5, y1f, cz + 2.5, -1, 0, 3); fp(put, 'coffeetable', cx - 0.5, y1f, cz + 3, -1, 0, 2);
  fp(put, 'armchair', cx - 3.5, y1f, cz + 5.5, -0.4, -1); fp(put, 'floorlamp', cx + 1.5, y1f, cz + 4.5, 0, 1, 0);
  fp(put, 'bookcase', cx - 7, y1f, z1 - 0.6, 0, -1, 2, 1, 2); fp(put, 'plant', cx + 7.5, y1f, z1 - 1.5, 0, 1, 0); pr('frame', x1, y1f + 1.4, cz + 3.5, -1, 0);
  // kitchen at the back: cabinets, the sink under the window, the stove, the fridge covered in Barry's drawings, the table
  [['counter', 2.5], ['sink', 3.5], ['stove', 4.5], ['counter_coffee', 5.5], ['counter', 6.5], ['counter', 7.5]].forEach(([n, dx]) => fp(put, n, cx + dx, y1f, z0 + 1.5, 0, 1));
  fp(put, 'fridge', cx + 8.5, y1f, z0 + 1.5, 0, 1, 1, 1, 2);
  fp(put, 'table', cx + 5, y1f, z0 + 4.5, 0, 1, 2); for (const dx of [-0.5, 0.5]) { pr('chair', cx + 5 + dx, y1f, z0 + 3.6, 0, 1); pr('chair', cx + 5 + dx, y1f, z0 + 5.4, 0, -1); }
  // stairs up the west side (behind the fireplace wall)
  for (let i = 0; i < 5; i++) { put(x0 + 1, y0 + 1 + i, z0 + 2 + i, B.PLANKS); put(x0 + 2, y0 + 1 + i, z0 + 2 + i, B.PLANKS); for (let y = y0 + 2 + i; y <= y0 + 4; y++) { put(x0 + 1, y, z0 + 2 + i, 0); put(x0 + 2, y, z0 + 2 + i, 0); } }
  // upstairs: Barry's room (front), a bed, a desk, books
  const y2f = y0 + 6; // upstairs: Barry's room, the red quilt, a desk under the window, his science books
  fp(put, 'bed_kid', cx + 5.5, y2f, z1 - 2, 0, -1, 1, 2); fp(put, 'desk', cx + 1, y2f, z1 - 0.6, 0, -1, 2); pr('chair_desk', cx + 1, y2f, z1 - 1.8, 0, -1);
  fp(put, 'bookcase', cx - 2, y2f, z1 - 0.6, 0, -1, 2, 1, 2); pr('rug', cx + 2.5, y2f, cz + 4, 0, 1); pr('frame', x1, y2f + 1.4, cz + 5.5, -1, 0);
  fp(put, 'bed', cx + 5.5, y2f, z0 + 2, 0, 1, 1, 2); pr('frame', cx + 5.5, y2f + 1.6, z0 + 1, 0, 1); // Nora and Henry's room at the back
  put(cx, y0 + 9, cz + 4, B.GLOW); put(cx - 4, y0 + 4, cz + 2, B.GLOW); put(cx + 5, y0 + 4, z0 + 3, B.GLOW);
  for (const [dx, dz] of [[-14, 13], [13, -13], [14, 12]]) wtree(put, cx + dx, cz + dz, 0.6);
}

// ---- STAR Labs ------------------------------------------------------------------------------------------
// The round building: steel cladding with two glass bands, the entrance canopy. Inside: L1 (floor G) lobby, Speed
// Lab (east, the treadmill) and med bay (west); L2 (floor G+7) the Cortex in the middle, ringed by glass and screens;
// the basement (floor G-9) the pipeline: a ring corridor of glowing cells. The accelerator ring tunnel runs under the
// lawn at radius 30. The tilted halo ring on the roof is a Blender model (flash.js places it).
const STAR_FLOOR = [G, G + 7, G + 14];
function starLabs(put) {
  const { x: X, z: Z, R } = STAR, B9 = G - 9;
  for (let dz = -R - 1; dz <= R + 1; dz++) for (let dx = -R - 1; dx <= R + 1; dx++) {
    const r = Math.hypot(dx, dz), x = X + dx, z = Z + dz, a = Math.atan2(dz, dx); if (r > R + 0.5) continue;
    const wall = r > R - 1.1, front = dz > 0 && Math.abs(dx) <= 2;
    // basement: carve, then floor, the ring corridor, cells
    for (let y = B9; y < G; y++) put(x, y, z, r < 22 ? 0 : B.CONCRETE);
    put(x, B9, z, r < 22 ? B.LAB_FLOOR : B.CONCRETE); put(x, G - 1, z, B.CONCRETE);
    if (r < 22) {
      if (r > 21 - 0.5) for (let y = B9 + 1; y < G - 1; y++) put(x, y, z, B.STAR_STEEL);
      else if (r > 16.5 && r < 17.5) { const cell = Math.floor((a + Math.PI) / (Math.PI * 2) * 24), door = ((a + Math.PI) / (Math.PI * 2) * 24) % 1;
        for (let y = B9 + 1; y < G - 1; y++) put(x, y, z, door > 0.15 && door < 0.85 && y < B9 + 5 ? B.PIPE_CELL : B.STAR_STEEL); if (cell % 2 === 0) put(x, G - 2, z, B.GLOW); }
      else if (r > 17.5) { const sep = ((a + Math.PI) / (Math.PI * 2) * 24) % 1 < 0.1; if (sep) for (let y = B9 + 1; y < G - 1; y++) put(x, y, z, B.STAR_STEEL); }
      else if (r < 12.5 && r > 11.5) for (let y = B9 + 1; y < G - 1; y++) put(x, y, z, B.STAR_STEEL);
      else if (r <= 11.5) { if (Math.floor(r) % 4 === 0) put(x, B9, z, B.STAR_STEEL); }
    }
    // the floors
    put(x, G, z, B.LAB_FLOOR); put(x, G + 7, z, r < 4 ? B.STAR_GLASS : B.LAB_FLOOR); put(x, G + 14, z, r < 8 ? B.STAR_GLASS : B.STAR_STEEL);
    for (let y = G + 1; y <= G + 13; y++) {
      if (y === G + 7) continue;
      let id = 0;
      if (wall) {
        const fy = y > G + 7 ? y - G - 7 : y - G;
        id = (fy >= 2 && fy <= 5) ? B.STAR_GLASS : B.STAR_STEEL;
        if (Math.abs(Math.sin(a * 12)) < 0.12) id = B.STAR_STEEL;            // ribs
        if (front && y <= G + 4) id = 0;                                     // the entrance
      }
      put(x, y, z, id);
    }
    // parapet and a roof ring
    if (wall) { put(x, G + 15, z, B.STAR_STEEL); if (Math.abs(Math.sin(a * 6)) < 0.2) put(x, G + 16, z, B.STAR_STEEL); }
  }
  // L1 inner walls: the Cortex shaft walls (radius 11) on L2, the Speed Lab and med bay rooms on L1
  for (let dz = -12; dz <= 12; dz++) for (let dx = -12; dx <= 12; dx++) {
    const r = Math.hypot(dx, dz), a = Math.atan2(dz, dx), x = X + dx, z = Z + dz;
    if (r > 10.5 && r < 11.5) for (let y = G + 8; y <= G + 13; y++) { const door = Math.abs(dx) <= 1 && dz > 0; put(x, y, z, door && y <= G + 10 ? 0 : y >= G + 9 && y <= G + 11 ? B.STAR_GLASS : B.STAR_STEEL); }
    if (r > 8.5 && r < 9.5 && (a > -0.9 && a < 0.9 || a > 2.3 || a < -2.3)) for (let y = G + 9; y <= G + 10; y++) put(x, y, z, B.LAB_SCREEN); // the monitor wall, east and west
  }
  // the Cortex desks (a horseshoe of consoles) and the central hologram table
  for (const a of [-2.4, -1.9, -1.4, -0.9]) { // the horseshoe of consoles, operators on the inside looking out
    const x = X + Math.cos(a) * 6.2, z = Z + Math.sin(a) * 6.2; fp(put, 'console', x, G + 8, z, -Math.cos(a), -Math.sin(a), 0);
    put(Math.floor(x), G + 8, Math.floor(z), B.CC_PROP); pr('chair_desk', X + Math.cos(a) * 4.6, G + 8, Z + Math.sin(a) * 4.6, Math.cos(a), Math.sin(a));
  }
  for (const a of [1.35, 1.8]) fp(put, 'serverrack', X + Math.cos(a) * 9.5, G + 8, Z + Math.sin(a) * 9.5, -Math.cos(a), -Math.sin(a), 0);
  fp(put, 'suitcase', Math.floor(X + Math.cos(1.0) * 8) + 0.5, G + 8, Math.floor(Z + Math.sin(1.0) * 8) + 0.5, -Math.cos(1.0), -Math.sin(1.0), 1, 1, 3); // the suit, lit in its case
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) put(X + dx, G + 8, Z + dz + 2, B.STAR_STEEL);
  put(X, G + 9, Z + 2, B.CRYSTAL);
  // L1: Speed Lab (east): treadmill on a raised steel deck, a screen wall; med bay (west): beds and monitors
  const [tx, tz] = SPOTS.treadmill;
  for (let dz = -6; dz <= 6; dz++) for (let dx = -3; dx <= 3; dx++) put(tx + dx, G, tz + dz, B.STAR_STEEL);
  for (let dz = -3; dz <= 3; dz++) put(tx, G, tz + dz, B.TREADMILL), put(tx - 1, G, tz + dz, B.TREADMILL);
  for (const dz of [-4, 4]) for (const dx of [-2, 1]) for (let y = 1; y <= 2; y++) put(tx + dx, G + y, tz + dz, B.FENCE);
  for (let dz = -3; dz <= 3; dz++) put(tx - 3, G + 3, tz + dz, B.LAB_SCREEN);
  for (let dz = -6; dz <= 6; dz++) for (let y = 1; y <= 6; y++) if (Math.abs(dz) > 1 || y > 3) put(X + 6, G + y, Z + dz, B.STAR_GLASS);
  for (let dz = -6; dz <= 6; dz++) for (let y = 1; y <= 6; y++) if (Math.abs(dz) > 1 || y > 3) put(X - 6, G + y, Z + dz, B.STAR_GLASS);
  const [mx, mz] = SPOTS.medbay;
  for (const dz of [-4, 0, 4]) { fp(put, 'medbed', mx - 3, G + 1, mz + dz + 0.5, 1, 0, 1, 2); pr('vitals', mx - 4.4, G + 1, mz + dz + 1.4, 1, 0); pr('ivstand', mx - 4.5, G + 1, mz + dz - 0.6, 1, 0); }
  fp(put, 'serverrack', tx - 2.5, G + 1, tz + 7.5, 0, -1, 1, 1, 2); pr('vitals', tx - 2.4, G + 1, tz - 5, 1, 0);
  // lobby: reception desk and the logo wall behind it
  for (let dx = -4; dx <= 4; dx++) put(X + dx, G + 1, Z + 14, B.STAR_STEEL);
  pr('computer', X - 2, G + 2, Z + 14.5, 0, 1); for (const dx of [-6, 6]) fp(put, 'plant', X + dx + 0.5, G + 1, Z + 15.5, 0, 1, 0);
  for (let dx = -3; dx <= 3; dx++) { put(X + dx, G + 3, Z + 8, B.STAR_STEEL); put(X + dx, G + 4, Z + 8, dx % 2 ? B.GLOW : B.STAR_STEEL); }
  // stairs: L1 → L2 (north-east), L1 → basement (north-west)
  for (let i = 0; i < 7; i++) { const z = Z - 15 + i; for (const x of [X + 8, X + 9]) { put(x, G + 1 + i, z, B.STAR_STEEL); for (let y = G + 2 + i; y <= G + 8; y++) put(x, y, z, 0); } put(X + 8, G + 7, z, 0); put(X + 9, G + 7, z, 0); }
  for (let i = 0; i < 8; i++) { const z = Z - 8 - i; for (const x of [X - 9, X - 8]) { put(x, G - 1 - i, z, B.STAR_STEEL); for (let y = G - i; y <= G + 2; y++) put(x, y, z, 0); } }
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) put(X + dx, G, Z - 2 + dz, B.LAB_FLOOR);
  // lights
  for (let a = 0; a < 12; a++) { const t = a / 12 * Math.PI * 2; put(Math.round(X + Math.cos(t) * 15), G + 6, Math.round(Z + Math.sin(t) * 15), B.GLOW); put(Math.round(X + Math.cos(t) * 15), G + 13, Math.round(Z + Math.sin(t) * 15), B.GLOW); }
  // the entrance canopy
  for (let dz = R; dz <= R + 6; dz++) for (let dx = -4; dx <= 4; dx++) put(X + dx, G + 5, Z + dz, dz === R + 6 ? B.STAR_GLASS : B.STAR_STEEL);
  for (const dx of [-4, 4]) for (let y = 1; y <= 4; y++) put(X + dx, G + y, Z + R + 6, B.STAR_STEEL);
}
// The accelerator tunnel: a ring of steel, the glowing beam pipe through the middle, joined to the pipeline.
function accelerator(put) {
  const { x: X, z: Z } = STAR, y0 = G - 9;
  for (let dz = -34; dz <= 34; dz++) for (let dx = -34; dx <= 34; dx++) {
    const r = Math.hypot(dx, dz), x = X + dx, z = Z + dz; if (r < 26.5 || r > 33.5) continue;
    const shell = r < 27.5 || r > 32.5;
    for (let y = y0; y <= y0 + 7; y++) put(x, y, z, shell || y === y0 || y === y0 + 7 ? (y === y0 ? B.CONCRETE : B.STAR_STEEL) : 0);
    if (Math.abs(r - 30) < 0.6) { put(x, y0 + 3, z, B.ACCEL_RING); put(x, y0 + 2, z, B.STAR_STEEL); }
    if (!shell && Math.abs(r - 30) > 1.4 && (Math.round(Math.atan2(dz, dx) * 30) % 6 === 0)) put(x, y0 + 6, z, B.GLOW);
  }
  for (let dz = -28; dz <= -21; dz++) for (let dx = -2; dx <= 2; dx++) for (let y = y0; y <= y0 + 6; y++) // the connector north
    put(X + dx, y, Z + dz, y === y0 ? B.CONCRETE : Math.abs(dx) === 2 || y === y0 + 6 ? B.STAR_STEEL : 0);
}
function campusExtras(put, s) {
  // a fence round the campus with a gate on the south side, trees, lamps, the launch stage in the car park
  const { x0, x1, z0, z1 } = CAMPUS;
  for (let x = x0; x <= x1; x++) { put(x, G + 1, z0, B.FENCE); if (Math.abs(x - STAR.x) > 4) put(x, G + 1, z1, B.FENCE); }
  for (let z = z0; z <= z1; z++) { put(x0, G + 1, z, B.FENCE); put(x1, G + 1, z, B.FENCE); }
  for (let i = 0; i < 18; i++) { const t = i / 18 * Math.PI * 2; const x = Math.round(STAR.x + Math.cos(t) * 40), z = Math.round(STAR.z + Math.sin(t) * 40); if (z < STAR.z + 30) wtree(put, x, z, hash3(i, 2, 9, s)); }
  for (const dx of [-8, 8]) lamp(put, STAR.x + dx, STAR.z + 30);
  const [px, pz] = SPOTS.podium; // the launch stage
  for (let dz = -2; dz <= 2; dz++) for (let dx = -6; dx <= 6; dx++) put(px + dx, G + 1, pz + dz, B.STAR_STEEL);
  put(px, G + 2, pz - 1, B.STAR_STEEL); put(px, G + 3, pz - 1, B.LAB_SCREEN);
  for (const dx of [-7, 7]) for (let y = 1; y <= 5; y++) put(px + dx, G + y, pz - 2, y === 5 ? B.GLOW : B.FENCE);
}

// The bridges: decks at street level on concrete piers, railings, and two towers with cables on the north one.
function bridge(put, zc, towers) {
  for (let x = RIVER[0]; x <= RIVER[1]; x++) for (let dz = -6; dz <= 6; dz++) {
    const z = zc + dz, edge = Math.abs(dz) === 6, walk = Math.abs(dz) >= 4;
    put(x, G, z, walk ? B.SIDEWALK : dz === 0 && (((x % 6) + 6) % 6) < 3 ? B.ROAD_LINE : B.ASPHALT); put(x, G - 1, z, B.CONCRETE);
    if (edge) put(x, G + 1, z, B.FENCE);
    if ((x - RIVER[0]) % 7 === 3 && (dz === -3 || dz === 3)) for (let y = BED; y < G - 1; y++) put(x, y, z, B.CONCRETE);
  }
  if (!towers) return;
  for (const tx of [RIVER[0] + 4, RIVER[1] - 4]) for (const dz of [-6, 6]) {
    for (let y = 1; y <= 16; y++) { put(tx, G + y, zc + dz, B.CONCRETE); put(tx + 1, G + y, zc + dz, B.CONCRETE); }
    put(tx, G + 17, zc + dz, B.GLOW);
  }
  for (const dz of [-6, 6]) for (let x = RIVER[0] + 5; x <= RIVER[1] - 5; x++) { const t = (x - (RIVER[0] + 5)) / (RIVER[1] - RIVER[0] - 10), y = Math.round(G + 16 - Math.sin(t * Math.PI) * 13); put(x, y, zc + dz, B.FENCE); }
}

let STRUCTS = null;
function structures() {
  if (STRUCTS) return STRUCTS;
  const { x: X, z: Z } = STAR;
  STRUCTS = [
    { x0: X - 34, x1: X + 34, z0: Z - 34, z1: Z + 34, draw: put => accelerator(put) },
    { x0: X - 25, x1: X + 25, z0: Z - 25, z1: Z + 32, draw: put => starLabs(put) },
    { x0: RIVER[0], x1: RIVER[1], z0: 18, z1: 30, draw: put => bridge(put, 24, false) },
    { x0: RIVER[0], x1: RIVER[1], z0: 114, z1: 126, draw: put => bridge(put, 120, true) },
    { x0: IRON.x - 30, x1: CITY.x0, z0: IRON.z - 26, z1: IRON.z + 32, draw: put => ironHeights(put) },
  ];
  return STRUCTS;
}
