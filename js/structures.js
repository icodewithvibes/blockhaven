// Deterministic structures stamped into chunks as they generate: ruined towers, desert temples,
// jungle hives, mountain henges, buried dungeons, hidden libraries and Doom's Citadel.
import { B } from './blocks.js';
import { hash3 } from './noise.js';

const REGION = 96, CSZ = 16, HMAX = 80, SEA_L = 28;
export const ITEM_DOOM_SHARD = 110;

// Doom's Citadel sits ~620 blocks from spawn in a seed-chosen direction.
export function doomPos(seed) {
  const a = hash3(7, 7, 7, seed) * Math.PI * 2;
  return { x: Math.round(Math.cos(a) * 620), z: Math.round(Math.sin(a) * 620) };
}

function cached(world, k, fn) {
  if (!world._structCache) world._structCache = new Map();
  let v = world._structCache.get(k);
  if (v === undefined) { v = fn(); world._structCache.set(k, v); }
  return v;
}

// There's always a village a short walk from spawn, so new players meet people quickly.
export function homeVillagePos(seed) {
  const a = hash3(9, 9, 9, seed) * Math.PI * 2;
  return { x: Math.round(Math.cos(a) * 75), z: Math.round(Math.sin(a) * 75) };
}
const VILLAGE_OK = new Set(['plains', 'savanna', 'desert', 'taiga', 'forest', 'birch', 'snowy']);

export function regionStructure(world, rx, rz) {
  return cached(world, rx + ',' + rz, () => {
    const s = world.seed, r = hash3(rx, 50, rz, s);
    let x = rx * REGION + 20 + Math.floor(hash3(rx, 51, rz, s) * (REGION - 40));
    let z = rz * REGION + 20 + Math.floor(hash3(rx, 52, rz, s) * (REGION - 40));
    const d = doomPos(s);
    const hv = homeVillagePos(s);
    if (Math.floor(hv.x / REGION) === rx && Math.floor(hv.z / REGION) === rz) return village(world, hv.x, hv.z);
    if (Math.hypot(x - d.x, z - d.z) < 110) return null;
    if (r > 0.86 && r < 0.97 && Math.hypot(x, z) > 160) {
      x = rx * REGION + 26 + Math.floor(hash3(rx, 51, rz, s) * (REGION - 52)); z = rz * REGION + 26 + Math.floor(hash3(rx, 52, rz, s) * (REGION - 52));
      if (VILLAGE_OK.has(world.biomeAt(x, z)) && world.heightAt(x, z) > SEA_L + 1 && world.heightAt(x, z) < 50) return village(world, x, z);
    }
    if (Math.hypot(x, z) < 40) return null; // keep spawn clear
    const b = world.biomeAt(x, z), h = world.heightAt(x, z);
    let type = null;
    if (r < 0.6) {
      if (h <= SEA_L + 1) type = r < 0.3 ? 'dungeon' : null;
      else if (b === 'desert' || b === 'mesa') type = 'temple';
      else if (b === 'jungle') type = 'hive';
      else if (b === 'snowy' || b === 'taiga' || h > 48) type = 'henge';
      else type = r < 0.35 ? 'tower' : 'dungeon';
    } else if (r < 0.78) type = 'dungeon';
    else if (r < 0.85) type = 'library';
    if (!type) return null;
    const size = { tower: 6, temple: 9, hive: 10, henge: 11, dungeon: 5, library: 6 }[type];
    // Tall builds on high ground are set down into the hill so their tops stay under the world's ceiling.
    // A cut ramp then leads down to the door (the structure's reach grows by its length, so chunks stamp it whole).
    const y = Math.min(h, HMAX - 1 - ({ temple: 19, hive: 20, tower: 21 }[type] || 0));
    const ramp = y < h ? Math.min(11, h - y + 3) : 0;
    return { type, x, z, y, b, size: size + ramp, ramp };
  });
}

function village(world, x, z) {
  const b = world.biomeAt(x, z);
  return { type: 'village', x, z, y: Math.max(world.heightAt(x, z), SEA_L + 1), b, size: 25 };
}
// Is (x, z) inside a village (trees don't grow there)?
export function inVillage(world, x, z) {
  const rx = Math.floor(x / REGION), rz = Math.floor(z / REGION);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const st = regionStructure(world, rx + dx, rz + dz);
    if (st && st.type === 'village' && Math.abs(st.x - x) <= st.size + 2 && Math.abs(st.z - z) <= st.size + 2) return true;
  }
  return false;
}
// The house plots of a village: where villagers live. Same for every chunk and every player.
export function villagePlan(world, st) {
  if (st.plan) return st.plan;
  const s = world.seed, rnd = i => hash3(st.x, 600 + i, st.z, s);
  const houses = [], farms = [], lamps = [];
  // Houses sit on one side of each road, rotating, so they never overlap. Each faces the road with its
  // front door; L is the length along the road, P the depth away from it.
  const AX = [[1, 0, 0, -1], [0, 1, 1, 0], [-1, 0, 0, 1], [0, -1, -1, 0]];
  const hallSide = Math.floor(rnd(300) * 4);
  let hall = null;
  AX.forEach(([ax, az, px, pz], i) => {
    for (const [j, dist] of [[0, 11], [1, 19]]) {
      if (rnd(i * 4 + j) < 0.18) continue;
      const L = 5 + Math.floor(rnd(i * 4 + j + 40) * 2) * 2, P = 5 + Math.floor(rnd(i * 4 + j + 80) * 2) * 2, off = 3 + (P >> 1);
      houses.push({ x: st.x + ax * dist + px * off, z: st.z + az * dist + pz * off, w: ax ? L : P, d: ax ? P : L, fx: -px, fz: -pz, kind: Math.floor(rnd(i * 4 + j + 120) * 4) });
    }
    // Farms on the other side, gate towards the road.
    if (rnd(i + 200) < 0.6) farms.push({ x: st.x + ax * 15 - px * 7, z: st.z + az * 15 - pz * 7, ax: Math.abs(ax), gx: px, gz: pz });
    // The church stands behind the houses of one road, facing it down a path between them.
    if (i === hallSide) hall = { x: st.x + ax * 15 + px * 17, z: st.z + az * 15 + pz * 17, fx: -px, fz: -pz };
    lamps.push({ x: st.x + ax * 7 + px * 2, z: st.z + az * 7 + pz * 2, ax: -px, az: -pz }, { x: st.x + ax * 15 - px * 2, z: st.z + az * 15 - pz * 2, ax: px, az: pz }, { x: st.x + ax * 23 - px * 2, z: st.z + az * 23 - pz * 2, ax: px, az: pz });
  });
  st.plan = { houses, farms, lamps, hall };
  return st.plan;
}

// All structures whose footprint overlaps a box (used for stamping and for the guide/minimap hints).
export function structuresIn(world, x0, z0, x1, z1) {
  const out = [], pad = 12;
  for (let rz = Math.floor((z0 - pad) / REGION); rz <= Math.floor((z1 + pad) / REGION); rz++)
    for (let rx = Math.floor((x0 - pad) / REGION); rx <= Math.floor((x1 + pad) / REGION); rx++) {
      const st = regionStructure(world, rx, rz);
      if (st && st.x + st.size >= x0 && st.x - st.size <= x1 && st.z + st.size >= z0 && st.z - st.size <= z1) out.push(st);
    }
  const d = doomPos(world.seed);
  if (d.x + 36 >= x0 && d.x - 36 <= x1 && d.z + 36 >= z0 && d.z - 36 <= z1) out.push({ type: 'citadel', x: d.x, z: d.z, size: 36 });
  return out;
}

export function stampStructures(world, cx, cz, data) {
  const ox = cx * CSZ, oz = cz * CSZ, s = world.seed;
  const list = structuresIn(world, ox, oz, ox + CSZ - 1, oz + CSZ - 1);
  if (!list.length) return;
  const put = (x, y, z, id) => {
    const lx = x - ox, lz = z - oz;
    if (lx < 0 || lz < 0 || lx >= CSZ || lz >= CSZ || y < 1 || y >= HMAX) return;
    data[(y * CSZ + lz) * CSZ + lx] = id;
  };
  const get = (x, y, z) => {
    const lx = x - ox, lz = z - oz;
    if (lx < 0 || lz < 0 || lx >= CSZ || lz >= CSZ || y < 0 || y >= HMAX) return 0;
    return data[(y * CSZ + lz) * CSZ + lx];
  };
  const rnd = (x, y, z) => hash3(x, y + 333, z, s);
  const K = { world, put, get, rnd, s, x0: ox, z0: oz };
  for (const st of list) {
    switch (st.type) {
      case 'tower': tower(K, st); break;
      case 'temple': temple(K, st); break;
      case 'hive': hive(K, st); break;
      case 'henge': henge(K, st); break;
      case 'dungeon': dungeon(K, st); break;
      case 'library': library(K, st); break;
      case 'citadel': citadel(K, st); break;
      case 'village': villageStamp(K, st); break;
    }
    if (st.ramp) approach(K, st);
  }
}

// The sunk-in approach: a stepped cutting through the hillside up from a sunk structure's front door (-z).
function approach(K, st) {
  const z0 = st.z - ({ temple: 10, hive: 9, tower: 6 }[st.type] || 6), mat = { temple: B.SANDSTONE, hive: B.MOSSY_COBBLE }[st.type] || B.COBBLE;
  for (let i = 0; i <= st.ramp; i++) for (let dx = -2; dx <= 2; dx++) {
    const x = st.x + dx, z = z0 - i, g = K.world.heightAt(x, z), f = st.y + 1 + i;
    if (f >= g) continue;
    for (let y = f + 1; y <= g; y++) K.put(x, y, z, 0);
    K.put(x, f, z, Math.abs(dx) === 2 ? B.COBBLE : mat);
  }
}
// ---------- helpers ----------
const brick = (K, x, y, z) => { const r = K.rnd(x, y, z); return r < 0.18 ? B.MOSSY_BRICK : r < 0.32 ? B.CRACKED_BRICK : B.STONE_BRICK; };
const rubble = (K, x, y, z) => { const r = K.rnd(x, y + 7, z); return r < 0.3 ? B.MOSSY_COBBLE : r < 0.75 ? B.COBBLE : B.STONE_BRICK; };
// Fill a box (clipped to the chunk being generated). fn may be an id or (x, y, z) => id; negative ids are skipped.
function box(K, x0, y0, z0, x1, y1, z1, fn) {
  if (x0 > x1) [x0, x1] = [x1, x0];
  if (z0 > z1) [z0, z1] = [z1, z0];
  x0 = Math.max(x0, K.x0); x1 = Math.min(x1, K.x0 + CSZ - 1); z0 = Math.max(z0, K.z0); z1 = Math.min(z1, K.z0 + CSZ - 1);
  y0 = Math.max(y0, 1); y1 = Math.min(y1, HMAX - 1);
  const f = typeof fn === 'function';
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const id = f ? fn(x, y, z) : fn; if (id >= 0) K.put(x, y, z, id); }
}
// Solid foundation from floor level down to the terrain under each column.
function foundation(K, x0, z0, x1, z1, floorY, id) {
  if (x0 > x1) [x0, x1] = [x1, x0];
  if (z0 > z1) [z0, z1] = [z1, z0];
  x0 = Math.max(x0, K.x0); x1 = Math.min(x1, K.x0 + CSZ - 1); z0 = Math.max(z0, K.z0); z1 = Math.min(z1, K.z0 + CSZ - 1);
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const h = K.world.heightAt(x, z);
    for (let y = Math.min(h, floorY - 1); y < floorY; y++) { const v = typeof id === 'function' ? id(x, y, z) : id; if (v >= 0) K.put(x, y, z, v); }
  }
}
// A local frame for buildings: u runs along the front wall, p points out of the front door.
function frameOf(K, cx, cz, fx, fz) {
  const ux = -fz, uz = fx;
  const at = (u, p) => [cx + ux * u + fx * p, cz + uz * u + fz * p];
  const L = (u, y, p, id) => { if (id >= 0) { const q = at(u, p); K.put(q[0], y, q[1], id); } };
  const fill = (u0, y0, p0, u1, y1, p1, id) => { const a = at(u0, p0), b = at(u1, p1); box(K, a[0], y0, a[1], b[0], y1, b[1], id); };
  return { at, L, fill };
}
// Pitched roof with 1-block overhangs; the ridge runs along `along` (half length Ah), the slopes across (half width Ph).
// L(along, y, across, id). Gable ends are filled with `fill` so the roof sits on a real triangular wall.
function gableRoof(L, Ah, Ph, yR, roof, ridge, fill) {
  for (let i = 0; ; i++) {
    const pe = Ph + 1 - i; if (pe < 0) break;
    const y = yR - 1 + i;
    for (let a = -Ah - 1; a <= Ah + 1; a++) { L(a, y, pe, pe === 0 ? ridge : roof); if (pe) L(a, y, -pe, roof); }
    if (i >= 1) for (const a of [-Ah, Ah]) for (let p = -pe + 1; p <= pe - 1; p++) L(a, y, p, fill);
  }
}
// Hipped roof: slopes on all four sides.
function hipRoof(L, Ah, Ph, yR, roof, ridge) {
  for (let i = 0; ; i++) {
    const ae = Ah + 1 - i, pe = Ph + 1 - i; if (ae < 0 || pe < 0) break;
    const y = yR - 1 + i, top = ae === 0 || pe === 0;
    for (let a = -ae; a <= ae; a++) for (let p = -pe; p <= pe; p++) if (top || Math.abs(a) === ae || Math.abs(p) === pe) L(a, y, p, top ? ridge : roof);
  }
}
// Square spire: radius r, shrinking one block every `step` levels, topped by a finial.
function spire(K, cx, cz, y, r, step, mat, tips) {
  let yy = y;
  for (let rr = r; rr >= 0; rr--) for (let k = 0; k < step; k++, yy++)
    for (let dz = -rr; dz <= rr; dz++) for (let dx = -rr; dx <= rr; dx++) if (Math.abs(dx) === rr || Math.abs(dz) === rr) K.put(cx + dx, yy, cz + dz, mat);
  for (const t of tips) K.put(cx, yy++, cz, t);
}
// Pointed (lancet) arch opening of half-width hw and straight height h: rows above narrow by one each.
const inArch = (off, k, hw, h) => k < h ? Math.abs(off) <= hw : Math.abs(off) <= hw - (k - h + 1);

// Ruined watchtower: a round, battered tower with string courses, arched door and broken crenellations.
// The floor's centre is a ghost brick over a hidden vault.
function tower(K, st) {
  const { x, z } = st, y = st.y + 1, top = y + 12 + Math.floor(K.rnd(x, 0, z) * 5);
  const breach = K.rnd(x, 3, z) * Math.PI * 2; // the side that collapsed
  const fy = y + Math.floor((top - y) / 5) * 5;
  foundation(K, x - 5, z - 5, x + 5, z + 5, y, (a, b, c) => ((a - x) ** 2 + (c - z) ** 2 <= 21 ? brick(K, a, b, c) : -1));
  box(K, x - 5, y, z - 5, x + 5, top + 3, z + 5, (a, b, c) => ((a - x) ** 2 + (c - z) ** 2 <= 26 ? 0 : -1));
  box(K, x - 5, y, z - 5, x + 5, top + 1, z + 5, (a, b, c) => {
    const dx = a - x, dz = c - z, d2 = dx * dx + dz * dz, k = b - y;
    if (d2 > 21) return -1;
    if (d2 > 13) return k <= 1 ? brick(K, a, b, c) : -1; // battered plinth
    const ang = Math.atan2(dz, dx), off = Math.abs(((ang - breach + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const ruin = b > top - 7 + off * 2.2 || (top - b < 3 && K.rnd(a, b, c) < 0.35);
    if (d2 > 6.8) { // the wall
      if (b > top) return !ruin && ((dx + dz) & 1) === 0 ? brick(K, a, b, c) : -1;
      if (ruin) return -1;
      if (k > 0 && k % 5 === 0) return B.CHISELED; // string course at each floor
      if (k % 5 === 2 || k % 5 === 3) if ((dx === 0 || dz === 0) && k > 5) return 0; // slit windows
      return brick(K, a, b, c);
    }
    if (b > top) return -1;
    if (k === 0) return brick(K, a, b, c);
    if (k % 5 === 0 && !(dx === 1 && dz === 1)) return (dx === -1 && dz === -1 && b === fy) || K.rnd(a, b + 1, c) > 0.15 ? B.PLANKS : -1; // timber floors, partly fallen
    return -1;
  });
  // Arched doorway with a chiselled surround.
  box(K, x - 1, y + 1, z - 4, x + 1, y + 3, z - 3, (a, b, c) => (inArch(a - x, b - y - 1, 1, 2) ? 0 : -1));
  for (const [dx, k] of [[-2, 1], [-2, 2], [2, 1], [2, 2], [-1, 3], [1, 3], [0, 4]]) K.put(x + dx, y + k, z - 3, B.CHISELED);
  K.put(x, y, z, B.GHOST_BRICK);
  // Hidden vault below.
  box(K, x - 2, y - 5, z - 2, x + 2, y - 1, z + 2, (a, b, c) => (Math.abs(a - x) === 2 || Math.abs(c - z) === 2 || b === y - 5 ? brick(K, a, b, c) : 0));
  K.put(x, y - 1, z, 0);
  K.put(x - 1, y - 4, z + 1, B.CHEST); K.put(x + 1, y - 4, z + 1, B.CHEST);
  hangLamp(K, x + 1, y - 2, z - 1); K.put(x - 1, y - 2, z - 1, B.WEB); K.put(x + 1, y - 2, z + 1, B.WEB);
  K.put(x + 2, y + 3, z, B.LANTERN); K.put(x - 2, y + 3, z, B.LANTERN); // wall sconces
  // A chest on the highest floor for climbers and fliers.
  if (fy > y) K.put(x - 1, fy + 1, z - 1, B.CHEST);
  // Fallen masonry scattered around the foot of the tower.
  box(K, x - 6, 1, z - 6, x + 6, 1, z + 6, (a, b, c) => {
    const d2 = (a - x) ** 2 + (c - z) ** 2;
    if (d2 < 22 || d2 > 36 || K.rnd(a, 5, c) > 0.16) return -1;
    K.put(a, K.world.heightAt(a, c) + 1, c, rubble(K, a, 0, c)); return -1;
  });
}

// Desert temple: a banded, stepped pyramid with a columned portico, obelisks and a gilded shrine on top.
// A chiselled ring in the hall floor marks a ghost-brick shaft to the treasure room.
function temple(K, st) {
  const { x, z } = st, y = st.y + 1, R = 8;
  foundation(K, x - R, z - R - 1, x + R, z + R, y, B.SANDSTONE);
  box(K, x - R - 1, y, z - R - 1, x + R + 1, y + 17, z + R + 1, 0);
  for (let l = 0; l < 6; l++) {
    const rr = R - l, yy = y + l * 2;
    box(K, x - rr, yy, z - rr, x + rr, yy + 1, z + rr, (a, b, c) => {
      const edge = Math.abs(a - x) === rr || Math.abs(c - z) === rr;
      if (!edge) return B.SANDSTONE;
      if (b === yy + 1) return B.TERRA_ORANGE; // painted lip on every step
      return (a + c) % 3 === 0 && K.rnd(a, b, c) < 0.5 ? B.TERRA_YELLOW : B.SANDSTONE;
    });
  }
  // Rooftop shrine.
  const ty = y + 12;
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) box(K, x + dx, ty, z + dz, x + dx, ty + 2, z + dz, B.SANDSTONE);
  box(K, x - 2, ty + 3, z - 2, x + 2, ty + 3, z + 2, (a, b, c) => (Math.abs(a - x) === 2 || Math.abs(c - z) === 2 ? B.TERRA_ORANGE : B.SANDSTONE));
  K.put(x, ty + 4, z, B.SANDSTONE); K.put(x, ty, z, B.GOLD_BLOCK); K.put(x, ty + 1, z, B.LANTERN);
  // Pillared hall.
  box(K, x - 5, y + 1, z - 5, x + 5, y + 6, z + 5, 0);
  box(K, x - 5, y, z - 5, x + 5, y, z + 5, (a, b, c) => ((a + c) & 1 ? B.SANDSTONE : B.TERRA_WHITE));
  box(K, x - 6, y + 3, z - 6, x + 6, y + 5, z + 6, (a, b, c) => (Math.abs(a - x) === 6 || Math.abs(c - z) === 6 ? (b === y + 3 ? B.TERRA_ORANGE : b === y + 5 && (a + c) % 2 === 0 ? B.TERRA_RED : -1) : -1));
  for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4], [-4, 0], [4, 0]]) {
    K.put(x + dx, y + 1, z + dz, B.TERRA_YELLOW);
    box(K, x + dx, y + 2, z + dz, x + dx, y + 5, z + dz, B.SANDSTONE);
    K.put(x + dx, y + 6, z + dz, B.TERRA_ORANGE);
  }
  for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) hangLamp(K, x + dx, y + 5, z + dz); // lamps on chains from the ceiling
  // Entrance passage and portico with two columns and a stepped pediment.
  box(K, x - 1, y + 1, z - R - 1, x + 1, y + 3, z - 5, 0);
  box(K, x - 1, y, z - R - 1, x + 1, y, z - 6, B.SANDSTONE);
  for (const dx of [-2, 2]) { K.put(x + dx, y, z - R - 1, B.TERRA_YELLOW); box(K, x + dx, y + 1, z - R - 1, x + dx, y + 3, z - R - 1, B.SANDSTONE); K.put(x + dx, y + 4, z - R - 1, B.TERRA_ORANGE); }
  box(K, x - 2, y + 5, z - R - 1, x + 2, y + 5, z - R - 1, B.TERRA_ORANGE);
  box(K, x - 1, y + 6, z - R - 1, x + 1, y + 6, z - R - 1, B.SANDSTONE); K.put(x, y + 7, z - R - 1, B.GOLD_BLOCK);
  // Obelisks at the front corners.
  for (const dx of [-6, 6]) { const g = Math.min(K.world.heightAt(x + dx, z - R - 1), y - 1); box(K, x + dx, g + 1, z - R - 1, x + dx, y + 4, z - R - 1, B.SANDSTONE); K.put(x + dx, y + 5, z - R - 1, B.GOLD_BLOCK); }
  box(K, x - 1, y, z - 1, x + 1, y, z + 1, B.CHISELED);
  K.put(x, y, z, B.GHOST_BRICK);
  for (let yy = y - 6; yy < y; yy++) K.put(x, yy, z, 0);
  box(K, x - 3, y - 11, z - 3, x + 3, y - 6, z + 3, (a, b, c) => (Math.abs(a - x) === 3 || Math.abs(c - z) === 3 || b === y - 11 ? (b === y - 8 ? B.TERRA_ORANGE : B.SANDSTONE) : 0));
  K.put(x, y - 6, z, 0);
  K.put(x - 2, y - 10, z - 2, B.CHEST); K.put(x + 2, y - 10, z - 2, B.CHEST); K.put(x, y - 10, z + 2, B.CHEST);
  K.put(x - 2, y - 10, z + 2, B.GOLD_BLOCK); K.put(x + 2, y - 10, z + 2, B.GOLD_BLOCK);
  hangLamp(K, x, y - 8, z - 2); K.put(x - 2, y - 8, z, B.WEB); K.put(x + 2, y - 8, z, B.WEB);
}

// Jungle hive temple: a three-tier mossy ziggurat with a carved frieze, pilasters, a corbel-arched door
// and a roof comb. The Hive Queen's altar is in the pillared hall at its heart.
function hive(K, st) {
  const { x, z } = st, y = st.y + 1, R = 7;
  const mossy = (a, b, c) => { const r = K.rnd(a, b, c); return r < 0.45 ? B.MOSSY_BRICK : r < 0.6 ? B.MOSSY_COBBLE : r < 0.7 ? B.CRACKED_BRICK : B.STONE_BRICK; };
  foundation(K, x - R - 1, z - R - 1, x + R + 1, z + R + 1, y, mossy);
  box(K, x - R - 1, y, z - R - 1, x + R + 1, y + 18, z + R + 1, 0);
  box(K, x - R - 1, y, z - R - 1, x + R + 1, y + 7, z + R + 1, (a, b, c) => {
    const dx = a - x, dz = c - z, m = Math.max(Math.abs(dx), Math.abs(dz)), k = b - y, along = Math.abs(dx) === m ? dz : dx;
    if (m === R + 1) {
      if (k <= 1) return mossy(a, b, c); // sloped base
      if (k === 7) return B.MOSSY_COBBLE; // cornice
      return [-7, -4, 4, 7].includes(along) && k <= 6 ? B.STONE_BRICK : -1; // pilasters
    }
    if (m === R) return k === 6 ? B.CHISELED : K.rnd(a, b, c) < 0.05 && k > 3 ? -1 : mossy(a, b, c);
    if (k === 0 || k === 7) return mossy(a, b, c);
    return -1;
  });
  // Upper tiers and shrine with a roof comb.
  box(K, x - 5, y + 8, z - 5, x + 5, y + 10, z + 5, (a, b, c) => (b === y + 10 && (Math.abs(a - x) === 5 || Math.abs(c - z) === 5) ? B.CHISELED : mossy(a, b, c)));
  box(K, x - 3, y + 11, z - 3, x + 3, y + 14, z + 3, (a, b, c) => (Math.abs(a - x) === 3 || Math.abs(c - z) === 3 || b === y + 14 ? mossy(a, b, c) : 0));
  box(K, x, y + 11, z - 3, x, y + 12, z - 3, 0); hangLamp(K, x, y + 12, z);
  box(K, x - 2, y + 15, z, x + 2, y + 17, z, (a, b, c) => ((a + b) & 1 && b < y + 17 ? -1 : mossy(a, b, c)));
  // Hall: webs, mossy pillars, lanterns.
  for (let yy = y + 1; yy <= y + 6; yy++) for (let dz = -R + 1; dz < R; dz++) for (let dx = -R + 1; dx < R; dx++)
    if (K.rnd(x + dx, yy, z + dz) < 0.05 && (Math.abs(dx) > 2 || Math.abs(dz) > 2) && Math.abs(dx) !== 3 && Math.abs(dz) !== 3) K.put(x + dx, yy, z + dz, B.WEB);
  for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) { box(K, x + dx, y + 1, z + dz, x + dx, y + 6, z + dz, B.MOSSY_COBBLE); K.put(x + dx, y + 5, z + dz, B.CHISELED); }
  // Vines of jungle leaves hanging off the walls.
  for (let i = 0; i < 18; i++) { const a = Math.floor(K.rnd(x, i, z) * (2 * R + 1)) - R, side = i % 4; const vx = side < 2 ? x + (side ? R + 2 : -R - 2) : x + a, vz = side < 2 ? z + a : z + (side === 2 ? R + 2 : -R - 2); const len = 2 + Math.floor(K.rnd(vx, i, vz) * 5); for (let k = 0; k < len; k++) K.put(vx, y + 7 - k, vz, B.JUNGLE_LEAVES); }
  for (let i = 0; i < 10; i++) { const vx = x + Math.floor(K.rnd(x, i + 40, z) * 11) - 5, vz = z + Math.floor(K.rnd(x, i + 60, z) * 11) - 5; if (Math.abs(vx - x) > 3 || Math.abs(vz - z) > 3) K.put(vx, y + 11, vz, B.JUNGLE_LEAVES); }
  // Corbel-arched entrance.
  box(K, x - 1, y + 1, z - R - 1, x + 1, y + 4, z - R, (a, b, c) => (b <= y + 3 || a === x ? 0 : -1));
  K.put(x, y + 1, z, B.ALTAR_QUEEN);
  box(K, x - 1, y, z - 1, x + 1, y, z + 1, B.CHISELED);
  K.put(x - 5, y + 1, z + 5, B.CHEST); K.put(x + 5, y + 1, z + 5, B.CHEST);
  for (const [dx, dz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) K.put(x + dx, y + 4, z + dz, B.LANTERN); // corner sconces
  const lg = st.ramp ? y : ground(K, x, z - R - 2); lampPost(K, x - 2, z - R - 2, 1, 0, B.MOSSY_COBBLE, lg); lampPost(K, x + 2, z - R - 2, -1, 0, B.MOSSY_COBBLE, lg);
}

// Golem henge: a weathered circle of sarsen uprights capped by lintels, a horseshoe of tall trilithons
// and a heel stone, around the Golem King's altar on a flagstone dais.
function henge(K, st) {
  const { x, z } = st, y = st.y + 1, R = 7.5;
  const rock = (a, b, c) => { const r = K.rnd(a, b + 50, c); return r < 0.22 ? B.MOSSY_COBBLE : r < 0.3 ? B.COBBLE : B.STONE; };
  box(K, x - 5, 1, z - 5, x + 5, 1, z + 5, (a, b, c) => { // flagstones around the dais
    const d2 = (a - x) ** 2 + (c - z) ** 2; if (d2 > 20 || K.rnd(a, 9, c) < 0.25) return -1;
    K.put(a, K.world.heightAt(a, c), c, rubble(K, a, 1, c)); return -1;
  });
  box(K, x - 2, y - 1, z - 2, x + 2, y - 1, z + 2, (a, b, c) => (Math.abs(a - x) === 2 || Math.abs(c - z) === 2 ? B.STONE_BRICK : B.CHISELED));
  box(K, x - 2, y, z - 2, x + 2, y + 6, z + 2, 0);
  K.put(x, y, z, B.ALTAR_GOLEM);
  const lintelY = y + 4, N = 16, up = [];
  for (let i = 0; i < N; i++) {
    const a = i / N * Math.PI * 2, px = Math.round(x + Math.cos(a) * R), pz = Math.round(z + Math.sin(a) * R);
    const fallen = K.rnd(px, 4, pz) < 0.15;
    up.push(!fallen);
    const gh = K.world.heightAt(px, pz);
    if (fallen) { // a toppled stone lying in the grass
      for (let t = -1; t <= 1; t++) { const qx = Math.round(x + Math.cos(a) * R - Math.sin(a) * t), qz = Math.round(z + Math.sin(a) * R + Math.cos(a) * t); K.put(qx, K.world.heightAt(qx, qz) + 1, qz, rock(qx, t, qz)); }
      continue;
    }
    for (let yy = gh - 1; yy < lintelY; yy++) K.put(px, yy, pz, rock(px, yy, pz));
  }
  // Lintels between standing neighbours (a few have fallen).
  for (let i = 0; i < N; i++) {
    if (!up[i] || !up[(i + 1) % N] || K.rnd(x, 70 + i, z) < 0.25) continue;
    for (let t = 0; t <= 6; t++) {
      const a = (i + t / 6) / N * Math.PI * 2, px = Math.round(x + Math.cos(a) * R), pz = Math.round(z + Math.sin(a) * R);
      K.put(px, lintelY, pz, rock(px, lintelY, pz));
    }
  }
  // Inner horseshoe of trilithons, open towards the heel stone.
  for (const [ang, hh] of [[Math.PI / 2, 7], [Math.PI / 2 - 1.1, 6], [Math.PI / 2 + 1.1, 6], [Math.PI / 2 - 2.2, 5], [Math.PI / 2 + 2.2, 5]]) {
    const cx = x + Math.cos(ang) * 4.6, cz = z + Math.sin(ang) * 4.6, tx = -Math.sin(ang), tz = Math.cos(ang);
    const ends = [-1.2, 1.2].map(s => [Math.round(cx + tx * s), Math.round(cz + tz * s)]);
    for (const [px, pz] of ends) for (let yy = K.world.heightAt(px, pz) - 1; yy < y + hh; yy++) K.put(px, yy, pz, rock(px, yy, pz));
    for (let s = -1.5; s <= 1.5; s += 0.5) { const px = Math.round(cx + tx * s), pz = Math.round(cz + tz * s); K.put(px, y + hh, pz, rock(px, y + hh, pz)); }
  }
  // Heel stone.
  { const hx = x + 1, hz = z - 10, g = K.world.heightAt(hx, hz); for (let yy = g - 1; yy < g + 4; yy++) K.put(hx, yy, hz, rock(hx, yy, hz)); }
  K.put(x - 3, y, z + 3, B.CHEST);
}

// Buried dungeon: a vaulted crypt with ribbed ceiling, a barred cell and a dolmen on the surface.
function dungeon(K, st) {
  const { x, z } = st, h = st.y, y = Math.max(5, h - 13);
  box(K, x - 3, y - 1, z - 3, x + 3, y + 5, z + 3, (a, b, c) => {
    const dx = Math.abs(a - x), dz = Math.abs(c - z), k = b - y;
    if (dx === 3 || dz === 3 || k === -1 || k === 5) return k === -1 ? ((a + c) & 1 ? B.STONE_BRICK : B.COBBLE) : rubble(K, a, b, c);
    if (k === 4 && (dx === 2 || dz === 2)) return brick(K, a, b, c); // vault springing
    if (k === 3 && (dx === 2 && dz === 2)) return brick(K, a, b, c);
    if (k === 4 && (dx === 0 || dz === 0)) return B.STONE_BRICK; // ribs
    return 0;
  });
  for (const [dx, dz] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) box(K, x + dx, y, z + dz, x + dx, y + 3, z + dz, B.CHISELED); // pilasters
  // A barred cell in the east wall.
  box(K, x + 3, y, z - 1, x + 5, y + 3, z + 1, (a, b, c) => (a === x + 5 || Math.abs(c - z) === 1 || b === y + 3 ? rubble(K, a, b, c) : a === x + 3 ? B.FENCE : 0));
  K.put(x + 3, y, z, B.FENCE); K.put(x + 4, y + 2, z, B.WEB);
  K.put(x - 2, y, z - 2, B.CHEST); K.put(x + 2, y, z + 2, B.CHEST);
  K.put(x + 2, y + 2, z - 2, B.LANTERN); K.put(x - 2, y + 2, z + 2, B.LANTERN);
  for (const [a, c] of [[-2, 1], [1, -2], [0, 2], [-1, -2]]) K.put(x + a, y + 2, z + c, B.WEB);
  K.put(x, y, z, B.BOOKSHELF);
  if (h > SEA_L) { // the dolmen that gives it away
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, 1]]) { const g = K.world.heightAt(x + dx, z + dz); for (let yy = g; yy <= h + 2; yy++) K.put(x + dx, yy, z + dz, rubble(K, x + dx, yy, z + dz)); }
    box(K, x - 1, h + 3, z - 1, x + 1, h + 3, z + 1, (a, b, c) => (Math.abs(a - x) + Math.abs(c - z) > 1 && K.rnd(a, b, c) < 0.5 ? -1 : B.MOSSY_COBBLE));
  }
}

// Hidden library: a panelled reading room with chiselled pilasters, timber beams, a carpet and
// free-standing bookcases. A lantern on a chiselled plinth marks the spot above.
function library(K, st) {
  const { x, z } = st, h = st.y, y = Math.max(6, h - 10);
  box(K, x - 4, y - 1, z - 4, x + 4, y + 4, z + 4, (a, b, c) => {
    const dx = a - x, dz = c - z, edge = Math.abs(dx) === 4 || Math.abs(dz) === 4;
    if (b === y - 1) return Math.abs(dx) <= 2 && Math.abs(dz) <= 2 ? B.WOOL_RED : B.PLANKS;
    if (b === y + 4) return B.STONE_BRICK;
    if (edge) {
      if ((Math.abs(dx) === 4 && dz % 4 === 0) || (Math.abs(dz) === 4 && dx % 4 === 0)) return B.CHISELED;
      return b === y + 3 ? B.STONE_BRICK : B.BOOKSHELF;
    }
    if (b === y + 3 && Math.abs(dz) === 2) return B.LOG; // ceiling beams
    return 0;
  });
  for (const [a, c] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { K.put(x + a, y, z + c, B.BOOKSHELF); K.put(x + a, y + 1, z + c, B.BOOKSHELF); }
  K.put(x, y, z, B.CHEST); K.put(x, y + 3, z, B.LANTERN); K.put(x + 3, y, z - 3, B.DIAMOND_BLOCK);
  K.put(x - 3, y, z - 3, B.CRAFTING_TABLE); K.put(x - 3, y + 1, z - 3, B.LANTERN);
  if (h > SEA_L) {
    lampPost(K, x, z, 1, 0, B.CHISELED);
    for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (K.rnd(x + a, 3, z + c) < 0.7) K.put(x + a, K.world.heightAt(x + a, z + c), z + c, B.MOSSY_COBBLE);
  }
}

// ---------- Villages ----------
const ground = (K, x, z) => Math.max(K.world.heightAt(x, z), SEA_L);
// A lantern hanging on a short chain from whatever is above it.
// The chain climbs until it meets something to hang from (up to 6 blocks).
function hangLamp(K, x, y, z) { K.put(x, y, z, B.LANTERN); for (let i = 1; i <= 6 && !K.get(x, y + i, z); i++) K.put(x, y + i, z, B.FENCE); }
// A street lamp: a plinth (base, or none for -1), a post, and an arm (ax, az) with the lantern hanging from it.
function lampPost(K, x, z, ax, az, base, g = ground(K, x, z)) {
  for (let yy = g + 1; yy <= g + 5; yy++) { K.put(x, yy, z, 0); K.put(x + ax, yy, z + az, 0); }
  for (let yy = K.world.heightAt(x, z) + 1; yy <= g; yy++) K.put(x, yy, z, base > 0 ? base : B.FENCE); // piling down through water
  K.put(x, g + 1, z, base > 0 ? base : B.FENCE);
  for (let yy = g + 2; yy <= g + 4; yy++) K.put(x, yy, z, B.FENCE);
  K.put(x + ax, g + 4, z + az, B.FENCE);
  K.put(x + ax, g + 3, z + az, B.LANTERN);
}
const GRASSY = new Set([B.GRASS, B.DRY_GRASS, B.LUSH_GRASS, B.SWAMP_GRASS, B.SNOW]);
function villagePalette(b) {
  if (b === 'desert') return { desert: true, frame: B.ACACIA_LOG, infill: B.PLASTER, base: B.SANDSTONE, roof: B.ROOF_RED, ridge: B.BRICK, path: B.SANDSTONE };
  if (b === 'snowy' || b === 'taiga') return { frame: B.SPRUCE_LOG, infill: B.PLANKS, base: B.STONE_BRICK, roof: B.ROOF_SLATE, ridge: B.STONE_BRICK, path: B.PATH, cold: true };
  if (b === 'birch') return { frame: B.BIRCH_LOG, infill: B.PLASTER, base: B.COBBLE, roof: B.ROOF_SLATE, ridge: B.STONE_BRICK, path: B.PATH };
  if (b === 'savanna') return { frame: B.ACACIA_LOG, infill: B.PLASTER, base: B.COBBLE, roof: B.ROOF_RED, ridge: B.BRICK, path: B.PATH };
  return { frame: B.LOG, infill: B.PLASTER, base: B.COBBLE, roof: B.ROOF_RED, ridge: B.BRICK, path: B.PATH };
}
// Which people live in a village: 0 village folk, 1 cave folk (stone age), 2 advanced folk.
// Mirrors civOf() in mobs.js (same hash) so the villagers and their buildings always agree.
function villageCiv(seed, st) {
  const str = seed + ':civ:' + st.x + ',' + st.z;
  let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  const r = (h >>> 0) % 100; return r < 26 ? 1 : r < 74 ? 0 : 2;
}
function villageStamp(K, st) {
  const civ = villageCiv(K.s, st);
  if (civ === 1) return caveVillage(K, st);
  if (civ === 2) return techVillage(K, st);
  const plan = villagePlan(K.world, st), pal = villagePalette(st.b);
  // Roads: a plus sign of packed dirt with gravelly verges, boardwalk planks where they cross water.
  const road = (x, z, w) => {
    const h = ground(K, x, z);
    if (K.world.heightAt(x, z) < SEA_L) K.put(x, SEA_L, z, B.PLANKS);
    else K.put(x, h, z, w && K.rnd(x, 6, z) < 0.3 ? (pal.desert ? B.SAND : B.GRAVEL) : pal.path);
    for (let y = h + 1; y < h + 5; y++) K.put(x, y, z, 0);
  };
  for (let d = -24; d <= 24; d++) for (let w = -1; w <= 1; w++) {
    if (Math.abs(w) === 1 && K.rnd(st.x + d, 5, st.z + w) < 0.2 && Math.abs(d) > 5) continue;
    road(st.x + d, st.z + w, w); road(st.x + w, st.z + d, w);
  }
  // Paved square around the well.
  box(K, st.x - 5, 1, st.z - 5, st.x + 5, 1, st.z + 5, (a, b, c) => {
    const dx = Math.abs(a - st.x), dz = Math.abs(c - st.z); if (dx + dz > 8) return -1;
    const h = ground(K, a, c);
    K.put(a, h, c, pal.desert ? (K.rnd(a, 8, c) < 0.3 ? B.TERRA_WHITE : B.SANDSTONE) : (dx === 5 || dz === 5 || dx + dz === 8) ? B.STONE_BRICK : K.rnd(a, 8, c) < 0.25 ? B.MOSSY_COBBLE : B.COBBLE);
    for (let y = h + 1; y < h + 6; y++) K.put(a, y, c, 0);
    return -1;
  });
  well(K, st, pal);
  for (const f of plan.farms) farm(K, f, pal);
  for (const h of plan.houses) house(K, h, pal);
  if (plan.hall) church(K, plan.hall, pal);
  for (const l of plan.lamps) lampPost(K, l.x, l.z, l.ax, l.az, pal.base);
}
// ---------------- Furnishing homes ----------------
// Who lives in a house: the same pick as the villager spawner in main.js (npcSpots), so the room fits its owner.
const PROFS = ['farmer', 'smith', 'librarian', 'cleric', 'shepherd', 'baker', 'fisher'];
const profOf = (K, h) => PROFS[Math.floor(hash3(h.x, 77, h.z, K.s) * PROFS.length)];
// Furnish a rectangular room. L(u, y, p, id) in the house frame; the interior is u in [-a, a], p in [-b, b] with
// the door at (0, b + 1). Column u = 0 from the middle to the door is the walkway and is never furnished.
// Bed back-left, the trade's workplace back-right (under the chimney), table front-left, storage front-right.
function furnishRoom(L, civ, prof, a, b, y) {
  const tech = civ === 2;
  const put = (u, yy, p, id) => { if (u === 0 && p >= 0) return; if (Math.abs(u) > a || Math.abs(p) > b) return; L(u, yy, p, id); };
  // Bed, head against the back wall.
  put(-a, y, -b, tech ? B.BED_HEAD_BLUE : B.BED_HEAD); put(-a, y, -b + 1, tech ? B.BED_BLUE : B.BED); // a real bed: pillow end, then the foot
  // Table with a lamp (or the baker's bread), and storage.
  const tz = Math.max(b, -b + 2);
  put(-a, y, tz, tech ? B.GLASS : B.PLANKS);
  put(-a, y + 1, tz, prof === 'baker' ? B.WHEAT : tech ? B.CRYSTAL : B.LANTERN);
  put(a, y, b, B.CHEST);
  // The trade.
  const W = (u, p, ids) => ids.forEach((id, k) => id >= 0 && put(u, y + k, p, id)); // a stack, floor up
  const back = []; for (let u = -a + 1; u <= a - 1; u++) back.push(u); // back-wall cells between bed and workplace
  const side = b >= 2 ? -b + 1 : null; // a second spot along the right wall, if the room is deep enough
  switch (prof) {
    case 'smith':
      W(a, -b, [B.FURNACE, tech ? B.ALIEN_METAL : B.BRICK, tech ? -1 : B.BRICK]); // forge with its hood
      if (back.length) W(back[back.length - 1], -b, [tech ? B.ALIEN_METAL : B.OBSIDIAN]); // anvil
      if (side !== null) W(a, side, [B.COAL]);
      break;
    case 'librarian':
      W(a, -b, [B.BOOKSHELF, B.BOOKSHELF]);
      for (const u of back) W(u, -b, [B.BOOKSHELF, B.BOOKSHELF]);
      W(a, side !== null ? side : 0, tech ? [B.PLASTER, B.CRYSTAL] : [B.FENCE, B.BOOKSHELF]); // lectern
      break;
    case 'baker':
      W(a, -b, [B.FURNACE, tech ? B.PLASTER : B.BRICK, tech ? -1 : B.BRICK]); // oven
      if (back.length) W(back[back.length - 1], -b, [B.FURNACE]);
      if (side !== null) W(a, side, [B.HAY]); // flour sacks
      break;
    case 'farmer':
      W(a, -b, [B.HAY, B.HAY]);
      if (back.length) W(back[back.length - 1], -b, [B.PUMPKIN]);
      if (back.length > 1) W(back[0], -b, [B.MELON]);
      if (side !== null) W(a, side, [B.SPRUCE_LOG]); // seed barrel
      break;
    case 'cleric':
      W(a, -b, tech ? [B.PLASTER, B.CRYSTAL] : [B.CHISELED, B.TORCH]); // altar and candle
      if (back.length) W(back[back.length - 1], -b, tech ? [B.GLASS, B.CRYSTAL] : [B.GOLD_BLOCK, B.TORCH]);
      if (back.length > 1) W(back[0], -b, tech ? [B.PLASTER, B.CRYSTAL] : [B.CHISELED, B.TORCH]);
      break;
    case 'fisher':
      W(a, -b, [B.SPRUCE_LOG, B.SPRUCE_LOG]); // barrels
      if (back.length) W(back[back.length - 1], -b, [B.SPRUCE_LOG, -1, B.WEB]); // and a net hung above
      if (back.length > 1) W(back[0], -b, [-1, -1, B.WEB]);
      if (side !== null) W(a, side, tech ? [B.WOOL_BLUE, B.GLASS] : [B.WOOL_BLUE]); // tackle box / tank
      break;
    case 'shepherd':
      W(a, -b, [B.WOOL_WHITE, B.WOOL_WHITE]); // fleece bales
      if (back.length) W(back[back.length - 1], -b, [B.WOOL_BLACK]);
      if (side !== null) W(a, side, [B.FENCE]); // a hurdle
      break;
  }
}
// Furnish a round hut (cave folk): fur bed, a fire pit, the trade, a stone table with bones, a chest.
// Only interior cells (d < R - 0.5) are used; the walkway from the door to the middle stays clear.
function furnishHut(L, prof, R, y) {
  const k = Math.max(1, Math.floor(R) - 1);
  const put = (u, yy, p, id) => { if (u === 0 && p >= 0) return; if (Math.hypot(u, p) >= R - 0.5) return; L(u, yy, p, id); };
  put(-k, y, -1, B.WOOL_BLACK); put(-k, y, 0, B.WOOL_WHITE); // furs
  put(0, y - 1, -k, B.GLOW); put(0, y, -k, B.TORCH); // fire pit: embers sunk in the floor, flames on top
  put(k, y, 1, B.CHEST);
  put(-k, y, 1, B.STONE); put(-k, y + 1, 1, B.TERRA_WHITE); // stone table, a skull on it
  if (k >= 2) { put(-1, y, -k, B.LOG); put(-1, y + 1, -k, B.TERRA_WHITE); put(1, y, -k, B.COBBLE); } // bone totem, stones
  const W = (p, ids) => ids.forEach((id, j) => id >= 0 && put(k, y + j, p, id));
  switch (prof) {
    case 'smith': W(-1, [B.STONE]); W(0, [B.COBBLE]); break; // stone anvil, knapping stones
    case 'librarian': W(-1, [B.STONE, B.TERRA_RED]); W(0, [B.TERRA_ORANGE]); break; // painted stones
    case 'baker': W(-1, [B.FURNACE]); W(0, [B.HAY]); break; // clay oven, grain
    case 'farmer': W(-1, [B.HAY, B.HAY]); W(0, [B.PUMPKIN]); break;
    case 'cleric': W(-1, [B.LOG, B.TERRA_WHITE]); W(0, [B.STONE, B.TORCH]); break; // bone totem, a candle stone
    case 'fisher': W(-1, [B.SPRUCE_LOG, B.WEB]); W(0, [B.SPRUCE_LOG]); break;
    case 'shepherd': W(-1, [B.WOOL_WHITE, B.WOOL_WHITE]); W(0, [B.WOOL_BLACK]); break;
  }
}

// ---------------- Cave folk: a stone-age camp ----------------
// Dirt tracks, a big campfire ringed with log benches, round drystone huts with thatched cone roofs, a rock
// mound with a painted cave for the elders, stake-fenced plots and torches on log posts.
function caveVillage(K, st) {
  const plan = villagePlan(K.world, st), desert = st.b === 'desert';
  const stoneOf = (a, b, c) => { const r = K.rnd(a, b, c); return desert ? (r < 0.5 ? B.SANDSTONE : B.TERRA_BROWN) : r < 0.35 ? B.MOSSY_COBBLE : r < 0.8 ? B.COBBLE : B.STONE; };
  // Tracks: trodden earth with ragged edges.
  const track = (x, z, w) => {
    if (K.world.heightAt(x, z) < SEA_L) return;
    const h = ground(K, x, z);
    K.put(x, h, z, w ? (K.rnd(x, 6, z) < 0.5 ? B.DIRT : B.PATH) : B.PATH);
    for (let y = h + 1; y < h + 4; y++) K.put(x, y, z, 0);
  };
  for (let d = -24; d <= 24; d++) for (let w = -1; w <= 1; w++) {
    if (Math.abs(w) === 1 && K.rnd(st.x + d, 5, st.z + w) < 0.45 && Math.abs(d) > 5) continue;
    track(st.x + d, st.z + w, w); track(st.x + w, st.z + d, w);
  }
  // The gathering ground and its campfire.
  box(K, st.x - 6, 1, st.z - 6, st.x + 6, 1, st.z + 6, (a, b, c) => {
    const d = Math.hypot(a - st.x, c - st.z); if (d > 6.3) return -1;
    const h = ground(K, a, c);
    K.put(a, h, c, d < 2.5 ? B.GRAVEL : K.rnd(a, 8, c) < 0.6 ? B.PATH : B.DIRT);
    for (let y = h + 1; y < h + 6; y++) K.put(a, y, c, 0);
    return -1;
  });
  { const y = ground(K, st.x, st.z), P = (dx, yy, dz, id) => K.put(st.x + dx, yy, st.z + dz, id);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -2], [0, 2], [-2, 0], [2, 0]]) P(dx, y + 1, dz, stoneOf(st.x + dx, y, st.z + dz));
    P(0, y, 0, B.GLOW); // glowing embers
    for (const [dx, dz] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) { P(dx, y + 1, dz, B.LOG); P(dx, y + 2, dz, B.TORCH); } // the fire
    P(0, y + 1, 0, B.TORCH);
    for (const [dx, dz, ax] of [[-4, -2, 0], [-4, 2, 0], [4, -2, 0], [4, 2, 0], [-2, -4, 1], [2, -4, 1], [-2, 4, 1], [2, 4, 1]]) { // log benches
      const x = st.x + dx, z = st.z + dz; K.put(x, ground(K, x, z) + 1, z, B.LOG);
    }
  }
  for (const f of plan.farms) farm(K, f, { civ: 1, path: B.PATH, desert });
  for (const h of plan.houses) hut(K, h, stoneOf, desert);
  if (plan.hall) elderCave(K, plan.hall, stoneOf);
  for (const l of plan.lamps) torchPost(K, l.x, l.z);
}
// A torch on a short log post.
function torchPost(K, x, z, g = ground(K, x, z)) {
  for (let y = g + 1; y <= g + 4; y++) K.put(x, y, z, 0);
  for (let yy = K.world.heightAt(x, z) + 1; yy <= g; yy++) K.put(x, yy, z, B.LOG);
  K.put(x, g + 1, z, B.LOG); K.put(x, g + 2, z, B.LOG); K.put(x, g + 3, z, B.TORCH);
}
// Round drystone hut with a thatched cone roof, a doorway facing the track, a hay bed, a hearth and a chest.
function hut(K, h, stoneOf, desert) {
  const { at, L, fill } = frameOf(K, h.x, h.z, h.fx, h.fz);
  const R = Math.min(h.w, h.d) / 2 - 0.2, Ri = Math.ceil(R) + 1, y = ground(K, h.x, h.z) + 1, wallTop = y + 2;
  fill(-Ri, y, -Ri, Ri, wallTop + Ri + 4, Ri, 0);
  for (let u = -Ri; u <= Ri; u++) for (let p = -Ri; p <= Ri; p++) {
    const d = Math.hypot(u, p); if (d > R + 0.5) continue;
    const q = at(u, p);
    for (let yy = K.world.heightAt(q[0], q[1]); yy < y - 1; yy++) K.put(q[0], yy, q[1], stoneOf(q[0], yy, q[1]));
    L(u, y - 1, p, d > R - 0.5 ? stoneOf(q[0], y - 1, q[1]) : B.PATH);
    if (d > R - 0.5) for (let yy = y; yy <= wallTop; yy++) L(u, yy, p, stoneOf(q[0], yy, q[1]));
  }
  // Doorway (two high) with a log lintel, and a little window hole at the back.
  const Rd = Math.round(R);
  L(0, y, Rd, 0); L(0, y + 1, Rd, 0); L(0, y + 2, Rd, B.LOG); L(0, y, Rd + 1, 0); L(0, y + 1, Rd + 1, 0);
  L(0, y + 1, -Rd, 0);
  // Thatch cone, overhanging the wall by one, with the ridge pole poking out of the top.
  for (let i = 0; ; i++) {
    const r = R + 1 - i * 0.9; if (r < 0.4) { L(0, wallTop + 1 + i, 0, B.LOG); L(0, wallTop + 2 + i, 0, B.FENCE); break; }
    for (let u = -Ri - 1; u <= Ri + 1; u++) for (let p = -Ri - 1; p <= Ri + 1; p++) {
      const d = Math.hypot(u, p); if (d > r + 0.4) continue;
      L(u, wallTop + 1 + i, p, i === 0 && d < R - 0.5 ? 0 : B.HAY);
    }
  }
  furnishHut(L, profOf(K, h), R, y);
}
// The elders' cave: a grassy rock mound with a tunnel mouth, a domed chamber with ochre paintings on the walls,
// a fire in the middle and the elder's log seat at the back.
function elderCave(K, c, stoneOf) {
  const { at, L, fill } = frameOf(K, c.x, c.z, c.fx, c.fz);
  const y = ground(K, c.x, c.z) + 1, Ro = 6.5, Ri = 4.6, kH = 0.9;
  fill(-7, y, -7, 7, y + 12, 7, 0);
  for (let u = -7; u <= 7; u++) for (let p = -7; p <= 7; p++) {
    const d = Math.hypot(u, p); if (d > Ro) continue;
    const q = at(u, p), top = y + Math.floor(Math.sqrt(Ro * Ro - d * d) * kH), inner = d < Ri ? y + Math.floor(Math.sqrt(Ri * Ri - d * d) * kH) : y - 1;
    for (let yy = K.world.heightAt(q[0], q[1]); yy < y; yy++) K.put(q[0], yy, q[1], stoneOf(q[0], yy, q[1]));
    L(u, y - 1, p, d < Ri ? (K.rnd(q[0], 3, q[1]) < 0.5 ? B.GRAVEL : B.PATH) : stoneOf(q[0], y - 1, q[1]));
    for (let yy = y; yy <= top; yy++) {
      if (yy <= inner) continue;
      let id = stoneOf(q[0], yy, q[1]);
      if (yy === top && d < Ro - 1.2) id = B.GRASS;
      // Cave paintings: ochre and chalk marks on the inner wall at eye height.
      if (d >= Ri - 0.6 && d < Ri + 0.6 && yy >= y + 1 && yy <= y + 2) { const r = K.rnd(q[0], yy + 7, q[1]); if (r < 0.45) id = r < 0.18 ? B.TERRA_RED : r < 0.33 ? B.TERRA_ORANGE : B.TERRA_WHITE; }
      L(u, yy, p, id);
    }
    if (d < Ro - 1.2 && K.rnd(q[0], 4, q[1]) < 0.15) L(u, top + 1, p, B.TALL_GRASS);
  }
  // Tunnel mouth toward the path, framed by standing stones and a lintel.
  for (let p = 4; p <= 7; p++) for (let u = -1; u <= 1; u++) { L(u, y, p, 0); L(u, y + 1, p, 0); if (u === 0) L(u, y + 2, p, 0); }
  for (const u of [-2, 2]) for (let yy = y; yy <= y + 2; yy++) L(u, yy, 7, B.STONE);
  for (let u = -2; u <= 2; u++) L(u, y + 3, 7, B.STONE);
  L(-2, y + 4, 7, B.TORCH); L(2, y + 4, 7, B.TORCH);
  // Fire, seat, torches on the walls, and the tribe's treasure.
  for (const [u, p] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) L(u, y, p, stoneOf(c.x + u, y, c.z + p));
  L(0, y - 1, 0, B.GLOW); L(0, y, 0, B.TORCH);
  L(-1, y, -3, B.LOG); L(0, y, -3, B.LOG); L(1, y, -3, B.LOG); L(0, y + 1, -4, B.LOG);
  for (const [u, p] of [[-3, -2], [3, -2], [-3, 2], [3, 2]]) L(u, y, p, B.TORCH);
  L(-2, y, -3, B.CHEST); L(2, y, 3, B.HAY);
  for (let v = 8; v <= 17; v++) { const q = at(0, v); K.put(q[0], ground(K, q[0], q[1]), q[1], B.PATH); }
  for (const s of [-1, 1]) { const q = at(2 * s, 9); torchPost(K, q[0], q[1]); }
}

// ---------------- Advanced folk: a sleek, glowing town ----------------
// Smooth paved lanes with light strips, a plaza with a crystal obelisk fountain, white modernist homes with
// glass fronts, cantilevered metal roofs and glowing eaves, a glass-domed spire hall, hydroponic gardens and
// light pylons.
function techVillage(K, st) {
  const plan = villagePlan(K.world, st);
  const lane = (x, z, w, d) => {
    const h = ground(K, x, z);
    if (K.world.heightAt(x, z) < SEA_L) K.put(x, SEA_L, z, B.ALIEN_METAL);
    else K.put(x, h, z, w ? (Math.abs(d) % 6 === 3 ? B.GLOW : B.PLASTER) : B.STONE);
    for (let y = h + 1; y < h + 5; y++) K.put(x, y, z, 0);
  };
  for (let d = -24; d <= 24; d++) for (let w = -1; w <= 1; w++) { lane(st.x + d, st.z + w, w, d); lane(st.x + w, st.z + d, w, d); }
  // Plaza: rings of white and grey stone around a fountain with a crystal obelisk.
  box(K, st.x - 6, 1, st.z - 6, st.x + 6, 1, st.z + 6, (a, b, c) => {
    const d = Math.hypot(a - st.x, c - st.z); if (d > 6.3) return -1;
    const h = ground(K, a, c);
    K.put(a, h, c, d > 5.6 ? B.STONE : Math.floor(d) % 2 ? B.PLASTER : B.STONE);
    for (let y = h + 1; y < h + 9; y++) K.put(a, y, c, 0);
    return -1;
  });
  { const y = ground(K, st.x, st.z);
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const d = Math.hypot(dx, dz); if (d > 2.5) continue;
      const x = st.x + dx, z = st.z + dz;
      if (d > 1.6) K.put(x, y + 1, z, B.PLASTER); else { K.put(x, y, z, B.WATER); }
    }
    K.put(st.x, y, st.z, B.ALIEN_METAL); K.put(st.x, y + 1, st.z, B.ALIEN_METAL);
    for (let k = 2; k <= 4; k++) K.put(st.x, y + k, st.z, B.GLASS);
    K.put(st.x, y + 5, st.z, B.CRYSTAL); K.put(st.x, y + 6, st.z, B.ALIEN_METAL);
  }
  for (const f of plan.farms) farm(K, f, { civ: 2, path: B.PLASTER });
  for (const h of plan.houses) pod(K, h);
  if (plan.hall) spireHall(K, plan.hall);
  for (const l of plan.lamps) pylon(K, l.x, l.z);
}
// A slim metal light pylon with a glowing head.
function pylon(K, x, z, g = ground(K, x, z)) {
  for (let y = g + 1; y <= g + 5; y++) K.put(x, y, z, 0);
  for (let yy = K.world.heightAt(x, z) + 1; yy <= g; yy++) K.put(x, yy, z, B.ALIEN_METAL);
  K.put(x, g + 1, z, B.ALIEN_METAL); K.put(x, g + 2, z, B.FENCE); K.put(x, g + 3, z, B.FENCE); K.put(x, g + 4, z, B.GLOW);
}
// Modernist home: white walls, a floor-to-ceiling glass front, glass corners, a flat metal roof that overhangs
// the front with a strip of lights under it. Two-storey homes get an upper floor with a glass-railed balcony.
function pod(K, h) {
  const { at, L, fill } = frameOf(K, h.x, h.z, h.fx, h.fz);
  const Ah = h.fx ? h.d >> 1 : h.w >> 1, Ph = h.fx ? h.w >> 1 : h.d >> 1;
  const y = ground(K, h.x, h.z) + 1, tall = h.kind === 1, wallTop = y + (tall ? 6 : 3), yR = wallTop + 1;
  fill(-Ah - 1, y, -Ph - 1, Ah + 1, yR + 4, Ph + 2, 0);
  const a0 = at(-Ah, -Ph), a1 = at(Ah, Ph + 1);
  foundation(K, a0[0], a0[1], a1[0], a1[1], y, B.STONE);
  for (let u = -Ah; u <= Ah; u++) for (let p = -Ph; p <= Ph; p++) {
    const edge = Math.abs(u) === Ah || Math.abs(p) === Ph, corner = Math.abs(u) === Ah && Math.abs(p) === Ph;
    L(u, y - 1, p, edge ? B.STONE : B.PLASTER);
    if (!edge) continue;
    for (let yy = y; yy <= wallTop; yy++) {
      const k = yy - y;
      let id = B.PLASTER;
      if (corner) id = B.GLASS;
      else if (p === Ph) id = k === 0 ? B.STONE : B.GLASS; // glass front
      else if (Math.abs(u) === Ah && k >= 1 && k <= 2 && Math.abs(p) < Ph - 1) id = B.GLASS; // side window bands
      else if (tall && k >= 4 && k <= 5 && p === -Ph && Math.abs(u) < Ah - 1) id = B.GLASS;
      if (tall && k === 3) id = corner ? B.GLASS : B.ALIEN_METAL; // floor band
      L(u, yy, p, id);
    }
  }
  // Door in the glass front.
  L(0, y, Ph, 0); L(0, y + 1, Ph, 0);
  // Flat roof, overhanging the front by two, with lights tucked under the edge.
  for (let u = -Ah - 1; u <= Ah + 1; u++) for (let p = -Ph - 1; p <= Ph + 2; p++) {
    const rim = Math.abs(u) === Ah + 1 || p === -Ph - 1 || p === Ph + 2;
    L(u, yR, p, p === Ph + 2 && Math.abs(u) <= Ah && (u + Ah) % 2 === 0 ? B.GLOW : rim ? B.PLASTER : B.ALIEN_METAL); // lights set in the front edge
  }
  L(0, yR, 0, B.GLOW); // ceiling light
  if (tall) {
    for (let u = -Ah + 1; u < Ah; u++) for (let p = -Ph + 1; p < Ph; p++) L(u, y + 3, p, B.PLASTER);
    L(0, y + 3, 0, B.GLOW);
    for (let u = -Ah + 1; u <= Ah - 1; u++) { L(u, y + 3, Ph + 1, B.ALIEN_METAL); L(u, y + 4, Ph + 2, B.GLASS); L(u, y + 3, Ph + 2, B.ALIEN_METAL); } // balcony
  }
  // Walkway to the lane.
  { const q = at(0, Ph + 1); K.put(q[0], ground(K, q[0], q[1]), q[1], B.PLASTER); const q2 = at(0, Ph + 2); K.put(q2[0], ground(K, q2[0], q2[1]), q2[1], B.PLASTER); }
  // Inside: white and glass furniture fitted to the owner's trade, and two more light panels in the ceiling.
  furnishRoom(L, 2, profOf(K, h), Ah - 1, Ph - 1, y);
  const cy = tall ? y + 3 : yR; L(-(Ah - 1), cy, -(Ph - 1), B.GLOW); L(Ah - 1, cy, -(Ph - 1), B.GLOW);
}
// The spire hall: a round tower of glass panels between white ribs, metal bands, a glass dome and a crystal
// beacon on a mast; the doors face the lane.
function spireHall(K, c) {
  const { at, L, fill } = frameOf(K, c.x, c.z, c.fx, c.fz);
  const y = ground(K, c.x, c.z) + 1, R = 4.6, Hh = 10;
  fill(-6, y, -6, 6, y + 25, 6, 0);
  for (let u = -5; u <= 5; u++) for (let p = -5; p <= 5; p++) {
    const d = Math.hypot(u, p); if (d > R + 0.5) continue;
    const q = at(u, p), ang = Math.atan2(p, u), rib = Math.round((ang + Math.PI) / (Math.PI * 2) * 12) % 3 === 0;
    for (let yy = K.world.heightAt(q[0], q[1]); yy < y - 1; yy++) K.put(q[0], yy, q[1], B.STONE);
    L(u, y - 1, p, d > R - 0.5 ? B.STONE : (Math.floor(d) % 2 ? B.PLASTER : B.STONE));
    if (d > R - 0.5) for (let yy = y; yy <= y + Hh; yy++) {
      const k = yy - y;
      L(u, yy, p, k === 0 ? B.STONE : k % 4 === 0 ? B.ALIEN_METAL : rib ? B.PLASTER : B.GLASS);
    }
    // Glass dome.
    const dh = Math.sqrt(Math.max(0, R * R - d * d)) * 0.8, top = y + Hh + 1 + Math.floor(dh);
    if (d <= R + 0.5) for (let yy = y + Hh + 1; yy <= top; yy++) if (yy === top || d > R - 0.5) L(u, yy, p, rib && d > R - 0.5 ? B.PLASTER : B.GLASS);
  }
  const apex = y + Hh + 1 + Math.floor(R * 0.8);
  L(0, apex + 1, 0, B.ALIEN_METAL); L(0, apex + 2, 0, B.FENCE); L(0, apex + 3, 0, B.FENCE); L(0, apex + 4, 0, B.CRYSTAL);
  // Doors.
  const Rd = Math.round(R);
  for (let u = -1; u <= 1; u++) for (let yy = y; yy <= y + 2; yy++) L(u, yy, Rd, yy === y + 2 && u ? B.ALIEN_METAL : 0);
  // Inside: a mezzanine ring, a glowing core pillar and the hall's treasure.
  for (let u = -4; u <= 4; u++) for (let p = -4; p <= 4; p++) { const d = Math.hypot(u, p); if (d > 2.4 && d < R - 0.5 && !(Math.abs(u) <= 1 && p > 0)) L(u, y + 4, p, B.ALIEN_METAL); }
  for (let yy = y; yy <= y + 3; yy++) L(0, yy, 0, yy === y ? B.ALIEN_METAL : B.CRYSTAL);
  L(-2, y, -2, B.CHEST); L(2, y, -2, B.BOOKSHELF);
  for (let v = 6; v <= 17; v++) { const q = at(0, v); K.put(q[0], ground(K, q[0], q[1]), q[1], B.PLASTER); }
  for (const s of [-1, 1]) { const q = at(2 * s, 8); pylon(K, q[0], q[1]); }
}

// A stone well with two posts, a windlass beam and a little pitched roof.
function well(K, st, pal) {
  const wy = ground(K, st.x, st.z), { L } = frameOf(K, st.x, st.z, 0, 1);
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
    for (let y = wy - 5; y <= wy; y++) L(dx, y, dz, edge || y === wy - 5 ? B.STONE_BRICK : B.WATER);
    L(dx, wy + 1, dz, edge ? (Math.abs(dx) === 2 && Math.abs(dz) === 2 ? B.CHISELED : B.STONE_BRICK) : 0);
    for (let y = wy + 2; y <= wy + 7; y++) L(dx, y, dz, 0);
  }
  for (const dx of [-2, 2]) for (let y = wy + 2; y <= wy + 3; y++) L(dx, y, 0, B.FENCE);
  for (let dx = -2; dx <= 2; dx++) L(dx, wy + 4, 0, pal.frame);
  L(0, wy + 3, 0, B.LANTERN);
  gableRoof(L, 2, 1, wy + 5, pal.roof, pal.ridge, -1);
}
function farm(K, f, pal) {
  const y = ground(K, f.x, f.z), W = f.ax ? 4 : 3, D = f.ax ? 3 : 4;
  for (let dz = -D; dz <= D; dz++) for (let dx = -W; dx <= W; dx++) {
    const x = f.x + dx, z = f.z + dz, edge = Math.abs(dx) === W || Math.abs(dz) === D;
    for (let yy = ground(K, x, z); yy < y; yy++) K.put(x, yy, z, B.DIRT);
    for (let yy = y + 1; yy < y + 5; yy++) K.put(x, yy, z, 0);
    const mid = f.ax ? dz === 0 : dx === 0;
    if (edge) {
      const gate = (f.gx && dx === f.gx * W && dz === 0) || (f.gz && dz === f.gz * D && dx === 0);
      K.put(x, y, z, gate ? pal.path : pal.desert ? B.SAND : B.GRASS);
      if (!gate) K.put(x, y + 1, z, pal.civ === 2 ? B.GLASS : pal.civ === 1 ? ((dx + dz) & 1 ? 0 : B.LOG) : B.FENCE);
      else if (!pal.civ) K.put(x, y + 1, z, B.GATE + (f.gx ? 1 : 0)); // a working gate in the fence
      continue;
    }
    if (mid) { K.put(x, y, z, B.WATER); continue; }
    K.put(x, y, z, B.FARMLAND);
    K.put(x, y + 1, z, K.rnd(x, y, z) < 0.12 ? B.SPROUT : B.WHEAT);
  }
  // A scarecrow in one corner and hay in another.
  const sx = f.x - (W - 1), sz = f.z - (D - 1);
  K.put(sx, y, sz, B.DIRT); K.put(sx, y + 1, sz, B.FENCE); K.put(sx, y + 2, sz, B.HAY); K.put(sx, y + 3, sz, B.PUMPKIN);
  K.put(f.x + W - 1, y, f.z + D - 1, B.DIRT); K.put(f.x + W - 1, y + 1, f.z + D - 1, B.HAY);
  if (pal.civ === 1) torchPost(K, f.x + W, f.z + D, y); else if (pal.civ === 2) pylon(K, f.x + W, f.z + D, y); else lampPost(K, f.x + W, f.z + D, -1, 0, -1, y);
}
// Village house. Kinds: 0 timber frame with plaster, 1 two storeys (stone below, timber above),
// 2 stone cottage with a slate roof, 3 plank cabin with a hipped roof. Desert villages build flat-roofed adobe.
function house(K, h, pal) {
  const { at, L, fill } = frameOf(K, h.x, h.z, h.fx, h.fz);
  const Ah = h.fx ? h.d >> 1 : h.w >> 1, Ph = h.fx ? h.w >> 1 : h.d >> 1;
  const y = ground(K, h.x, h.z) + 1;
  const tall = h.kind === 1, wallTop = y + (tall ? 6 : 3), yR = wallTop + 1;
  fill(-Ah, y, -Ph - 1, Ah, yR + Ph + 4, Ph + 1, 0);
  const a0 = at(-Ah, -Ph), a1 = at(Ah, Ph);
  foundation(K, a0[0], a0[1], a1[0], a1[1], y, pal.base);
  const p0 = at(-1, Ph + 1), p1 = at(1, Ph + 1);
  foundation(K, p0[0], p0[1], p1[0], p1[1], y, pal.base);
  const stone = (u, yy, p) => { const q = at(u, p), r = K.rnd(q[0], yy, q[1]); return r < 0.2 ? B.MOSSY_COBBLE : r < 0.55 ? B.COBBLE : B.STONE_BRICK; };
  const winU = Ah >= 3 ? 2 : 1;
  const wall = (u, yy, p) => {
    const corner = Math.abs(u) === Ah && Math.abs(p) === Ph, k = yy - y;
    if (pal.desert) return corner || k === 0 ? B.SANDSTONE : h.kind & 1 ? B.SANDSTONE : B.PLASTER;
    if (h.kind === 2) return yy === wallTop ? pal.frame : corner ? B.STONE_BRICK : stone(u, yy, p);
    if (tall && k <= 3) return k === 3 ? pal.frame : corner ? B.STONE_BRICK : stone(u, yy, p);
    if (corner || yy === wallTop) return pal.frame;
    if (k === 0) return pal.base;
    const post = (Math.abs(p) === Ph && Ah >= 3 && Math.abs(u) === 1) || (Math.abs(u) === Ah && Ph >= 3 && Math.abs(p) === 2);
    if (post) return pal.frame;
    return h.kind === 3 ? B.PLANKS : pal.infill;
  };
  for (let u = -Ah; u <= Ah; u++) for (let p = -Ph; p <= Ph; p++) {
    const edge = Math.abs(u) === Ah || Math.abs(p) === Ph;
    L(u, y - 1, p, edge ? pal.base : B.PLANKS);
    if (edge) for (let yy = y; yy <= wallTop; yy++) L(u, yy, p, wall(u, yy, p));
  }
  // Windows (two tall on each storey), and a door with a timber lintel.
  for (const sy of tall ? [y + 1, y + 4] : [y + 1]) for (let yy = sy; yy < sy + (pal.desert ? 1 : 2); yy++) {
    for (const s of [-1, 1]) { L(s * winU, yy, Ph, B.WINDOW); L(s * winU, yy, -Ph, B.WINDOW); }
    L(Ah, yy, 0, B.WINDOW); L(-Ah, yy, 0, B.WINDOW);
  }
  // A working door (its panel runs along the front wall): closed, it keeps the night out.
  { const ax = h.fx ? 1 : 0; L(0, y, Ph, B.DOOR + ax); L(0, y + 1, Ph, B.DOOR + 4 + ax); }
  L(0, y + 2, Ph, pal.desert ? B.SANDSTONE : pal.frame);
  if (pal.desert) {
    // Flat roof with a parapet and timber beam-ends poking out of the walls.
    fill(-Ah, yR, -Ph, Ah, yR, Ph, B.SANDSTONE);
    for (let u = -Ah; u <= Ah; u++) for (let p = -Ph; p <= Ph; p++) if ((Math.abs(u) === Ah || Math.abs(p) === Ph) && ((u + p) & 1) === 0) L(u, yR + 1, p, B.SANDSTONE);
    for (let u = -Ah + 1; u < Ah; u += 2) { L(u, wallTop, Ph + 1, pal.frame); L(u, wallTop, -Ph - 1, pal.frame); }
    for (let u = -1; u <= 1; u++) L(u, y + 2, Ph + 1, u === 0 ? B.WOOL_WHITE : B.WOOL_RED); // striped awning
    L(Ah, y, Ph + 1, B.TERRA_ORANGE);
  } else {
    const roof = h.kind === 2 ? B.ROOF_SLATE : pal.roof, ridge = roof === B.ROOF_SLATE ? B.STONE_BRICK : pal.ridge;
    const gfill = h.kind === 2 ? B.COBBLE : h.kind === 3 ? B.PLANKS : pal.infill;
    if (h.kind === 3) hipRoof(L, Ah, Ph, yR, roof, ridge);
    else {
      gableRoof(L, Ah, Ph, yR, roof, ridge, gfill);
      if (Ph >= 2) { L(Ah, yR + 1, 0, B.WINDOW); L(-Ah, yR + 1, 0, B.WINDOW); }
    }
    // Chimney in the gable wall, with the fireplace (furnace) inside.
    for (let yy = y; yy <= yR + 3; yy++) L(Ah, yy, -(Ph - 1), h.kind === 2 ? B.COBBLE : B.BRICK);
    // Porch: two fence posts, a little roof and a lantern over the door.
    for (const u of [-1, 1]) { L(u, y, Ph + 1, B.FENCE); L(u, y + 1, Ph + 1, B.FENCE); }
    for (let u = -1; u <= 1; u++) { L(u, y - 1, Ph + 1, B.PLANKS); L(u, y + 2, Ph + 1, roof); }
  }
  if (pal.desert) for (const u of [-1, 1]) { L(u, y, Ph + 1, B.FENCE); L(u, y + 1, Ph + 1, B.FENCE); }
  L(2, y + 2, Ph + 1, B.FENCE); L(2, y + 1, Ph + 1, B.LANTERN); // a lantern on a bracket beside the door
  // Step and flowers outside.
  { const q = at(0, Ph + 2); K.put(q[0], ground(K, q[0], q[1]), q[1], pal.path); }
  if (!pal.desert) for (let u = -Ah; u <= Ah; u++) {
    if (Math.abs(u) <= 1) continue;
    const q = at(u, Ph + 1), g = K.world.heightAt(q[0], q[1]);
    if (g === y - 1 && GRASSY.has(K.get(q[0], g, q[1])) && K.rnd(q[0], 4, q[1]) < 0.75) K.put(q[0], g + 1, q[1], [B.FLOWER_RED, B.FLOWER_YELLOW, B.FLOWER_BLUE, B.FLOWER_WHITE][Math.floor(K.rnd(q[0], 2, q[1]) * 4)]);
  }
  // Inside: a hanging lamp, a bed, a hearth, a crafting table (or bookshelf) and a chest.
  if (tall) {
    for (let u = -Ah + 1; u < Ah; u++) for (let p = -Ph + 1; p <= -1; p++) L(u, y + 3, p, B.PLANKS);
    // A ladder up to the loft, against the right-hand wall beside the loft's edge.
    const lad = B.LADDER + (-h.fz > 0 ? 1 : -h.fz < 0 ? 0 : h.fx > 0 ? 3 : 2); // the wall is at +u = (-fz, fx)
    for (let yy = y; yy <= y + 3; yy++) { L(Ah - 1, yy, 0, lad); L(Ah, yy, 0, wall(Ah, yy, 0)); } // solid wall behind it, not a window
  }
  { const q = at(0, 0); hangLamp(K, q[0], wallTop, q[1]); }
  if (tall) { const q = at(0, -1); hangLamp(K, q[0], y + 2, q[1]); } // the ground floor gets its own lamp under the loft
  furnishRoom(L, 0, profOf(K, h), Ah - 1, Ph - 1, y);
}
// Village church / hall: a nave with tall windows and a steep roof, a bell tower with a belfry and spire.
function church(K, c, pal) {
  const { at, L, fill } = frameOf(K, c.x, c.z, c.fx, c.fz);
  const Uh = 4, Vh = 5, y = ground(K, c.x, c.z) + 1, top = y + 5;
  const body = pal.desert ? B.PLASTER : pal.cold ? B.STONE_BRICK : B.PLASTER, quoin = pal.desert ? B.SANDSTONE : B.STONE_BRICK, roof = pal.roof;
  fill(-Uh - 1, y, -Vh - 1, Uh + 1, y + 25, Vh + 1, 0);
  const a0 = at(-Uh, -Vh), a1 = at(Uh, Vh + 1);
  foundation(K, a0[0], a0[1], a1[0], a1[1], y, pal.base);
  for (let u = -Uh; u <= Uh; u++) for (let v = -Vh; v <= Vh; v++) {
    const edge = Math.abs(u) === Uh || Math.abs(v) === Vh;
    L(u, y - 1, v, edge ? pal.base : u === 0 ? B.WOOL_RED : B.STONE_BRICK);
    if (!edge) continue;
    for (let yy = y; yy <= top; yy++) {
      const corner = Math.abs(u) === Uh && Math.abs(v) === Vh;
      L(u, yy, v, yy === y ? pal.base : yy === top ? quoin : corner ? ((yy - y) & 1 ? quoin : B.CHISELED) : body);
    }
  }
  // Tall lancet windows down both sides and on the back.
  for (const v of [-3, 0, 3]) for (const s of [-1, 1]) for (let yy = y + 1; yy <= y + 3; yy++) L(s * Uh, yy, v, B.WINDOW);
  for (const s of [-2, 2]) for (let yy = y + 1; yy <= y + 3; yy++) L(s, yy, -Vh, B.WINDOW);
  const Lc = (a, yy, b, id) => L(b, yy, a, id); // ridge along the nave
  gableRoof(Lc, Vh, Uh, top + 1, roof, pal.ridge, body);
  L(0, top + 2, -Vh, B.WINDOW); L(0, top + 3, -Vh, B.WINDOW);
  // Bell tower over the entrance.
  const tT = y + 12;
  for (let u = -2; u <= 2; u++) for (let v = 2; v <= 6; v++) {
    const edge = Math.abs(u) === 2 || v === 2 || v === 6;
    for (let yy = y; yy <= tT; yy++) {
      if (!edge) { L(u, yy, v, yy === tT ? quoin : 0); continue; }
      const corner = Math.abs(u) === 2 && (v === 2 || v === 6);
      L(u, yy, v, yy === y ? pal.base : yy === y + 7 || yy === tT ? quoin : corner ? quoin : body);
    }
  }
  for (const [u, v] of [[0, 6], [0, 2], [-2, 4], [2, 4]]) { L(u, y + 9, v, 0); L(u, y + 10, v, 0); } // belfry openings
  L(0, y + 10, 4, B.GOLD_BLOCK); L(0, y + 11, 4, B.FENCE); // the bell
  L(0, y + 5, 6, B.WINDOW); L(0, y + 6, 6, B.WINDOW);
  for (let yy = y; yy <= y + 2; yy++) { L(0, yy, 6, 0); L(0, yy, 2, 0); }
  L(0, y + 3, 6, B.CHISELED);
  const sp = at(0, 4);
  spire(K, sp[0], sp[1], tT + 1, 2, 3, roof, [B.FENCE, B.GOLD_BLOCK]);
  // Pews, altar, candles and lamps.
  for (const v of [-2, 0]) for (const s of [-1, 1]) for (let u = 1; u <= 3; u++) L(s * u, y, v, B.PLANKS);
  for (let u = -1; u <= 1; u++) L(u, y, -4, B.CHISELED);
  L(-1, y + 1, -4, B.TORCH); L(1, y + 1, -4, B.TORCH);
  L(-3, y, -4, B.BOOKSHELF); L(3, y, -4, B.BOOKSHELF);
  for (const v of [-2, 1]) { const q = at(0, v); hangLamp(K, q[0], top, q[1]); }
  // A path from the door to the road.
  for (let v = 7; v <= 17; v++) { const q = at(0, v); K.put(q[0], ground(K, q[0], q[1]), q[1], pal.path); }
  for (const s of [-1, 1]) { const q = at(2 * s, 8), r = at(s, 8); lampPost(K, q[0], q[1], r[0] - q[0], r[1] - q[1], pal.base); }
}

// ---------- Doom's Citadel ----------
// A dark fortress: a buttressed curtain wall with corbelled, crenellated parapets and glowing arrow slits,
// four round corner towers with slate spires, a twin-towered gatehouse with a portcullis, barracks, and a
// three-tier keep with buttresses, pinnacles, lancet windows, a rose window and a tall spire.
// Inside the keep, a green-lit throne hall holds Doom's altar.
function citadel(K, st) {
  // The keep (and its spire) stands on Doom's point so the green sky beam rises out of the spire tip;
  // the rest of the fortress is centred 5 blocks in front of it.
  const x = st.x, z = st.z - 5, base = Math.min(33, Math.max(K.world.heightAt(x, z), SEA_L + 2)), y = base + 1, R = 20;
  const dbrick = (a, b, c) => { const r = K.rnd(a, b, c); return r < 0.07 ? B.OBSIDIAN : r < 0.1 ? B.DOOM_STEEL : B.DOOM_BRICK; };
  const cheb = (a, c) => Math.max(Math.abs(a - x), Math.abs(c - z));
  // Site: clear it, lay a plinth, a causeway to the gate and the courtyard paving.
  box(K, x - 25, y, z - 25, x + 25, HMAX - 1, z + 25, 0);
  box(K, x - 4, y, z - 30, x + 4, y + 7, z - 25, 0);
  foundation(K, x - 22, z - 22, x + 22, z + 22, y, B.OBSIDIAN);
  foundation(K, x - 8, z - 25, x + 8, z - 23, y, B.OBSIDIAN);
  foundation(K, x - 3, z - 30, x + 3, z - 25, y, B.DOOM_BRICK);
  box(K, x - 22, y - 1, z - 22, x + 22, y - 1, z + 22, (a, b, c) => {
    const dx = a - x, dz = c - z;
    if (cheb(a, c) >= 21) return B.OBSIDIAN;
    if (Math.abs(dx) <= 2 && dz < -3) return Math.abs(dx) === 2 ? (dz % 3 === 0 ? B.DOOM_GLASS : B.DOOM_TRIM) : B.OBSIDIAN; // processional way
    return dx % 6 === 0 || dz % 6 === 0 ? B.OBSIDIAN : B.DOOM_BRICK;
  });
  box(K, x - 3, y - 1, z - 30, x + 3, y - 1, z - 23, (a, b, c) => (Math.abs(a - x) === 3 ? B.DOOM_TRIM : B.DOOM_BRICK));
  for (const dx of [-3, 3]) for (const dz of [-26, -29]) { box(K, x + dx, y, z + dz, x + dx, y + 2, z + dz, B.DOOM_STEEL); K.put(x + dx, y + 3, z + dz, B.DOOM_GLASS); }
  // Curtain wall.
  box(K, x - 21, y, z - 21, x + 21, y + 10, z + 21, (a, b, c) => {
    const m = cheb(a, c); if (m < 19) return -1;
    const h = b - y, along = Math.abs(a - x) === m ? c - z : a - x, ad = Math.abs(along) % 5;
    if (m <= 20) {
      if (h > 8) return -1;
      if (h <= 1) return B.OBSIDIAN;
      if (m === 20 && h >= 3 && h <= 5 && ad === 2) return B.DOOM_GLASS; // glowing arrow slits
      return dbrick(a, b, c);
    }
    if (h <= 1) return B.OBSIDIAN; // battered base
    if (h <= 7) return ad === 0 ? B.DOOM_STEEL : (Math.abs(along) === 9 || Math.abs(along) === 13) && h >= 2 ? B.BANNER_DOOM : -1;
    if (h === 8) return B.DOOM_TRIM; // corbel course carrying the parapet
    if (h === 9) return dbrick(a, b, c);
    return Math.abs(along) % 3 === 0 ? -1 : dbrick(a, b, c); // merlons
  });
  // Corner towers.
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const tx = x + sx * R, tz = z + sz * R;
    box(K, tx - 5, y, tz - 5, tx + 5, y + 28, tz + 5, (a, b, c) => {
      const dx = a - tx, dz = c - tz, d2 = dx * dx + dz * dz, h = b - y;
      if (d2 > 30.25) return -1;
      const door = h <= 2 && dz === -sz * 2 && (dx === -sx * 3 || dx === -sx * 4 || dx === -sx * 5);
      const walk = (h === 9 || h === 10) && ((dx === -sx * 4 && (dz === 0 || dz === -sz)) || (dz === -sz * 4 && (dx === 0 || dx === -sx)));
      if (door || walk) return 0;
      if (h <= 15) {
        if (d2 > 20.25) return h <= 1 ? B.OBSIDIAN : h === 15 ? B.DOOM_TRIM : -1;
        if (d2 > 12.25) {
          if ((h === 4 || h === 5 || h === 11 || h === 12) && ((dx === sx * 4 && dz === 0) || (dz === sz * 4 && dx === 0))) return B.DOOM_GLASS;
          if ((h === 11 || h === 12) && dx === sx * 3 && dz === sz * 3) return B.DOOM_GLASS;
          return h <= 1 ? B.OBSIDIAN : h === 8 ? B.DOOM_TRIM : dbrick(a, b, c);
        }
        if (h === 8) return dx === -sx && dz === -sz * 2 ? 0 : B.DOOM_STEEL;
        if (h === 15) return B.DOOM_BRICK;
        return 0;
      }
      if (h === 16 && d2 > 20.25) return (dx + dz) & 1 ? -1 : dbrick(a, b, c);
      const k = h - 16, rr = 3.8 * (1 - k / 10);
      if (k <= 9 && d2 <= rr * rr) return k === 0 ? B.DOOM_TRIM : B.ROOF_SLATE;
      if (dx === 0 && dz === 0) return k === 10 ? B.DOOM_TRIM : k === 11 ? B.DOOM_GLASS : -1;
      return -1;
    });
    K.put(tx, y, tz, B.CHEST); K.put(tx, y + 9, tz, B.CHEST);
    K.put(tx, y + 14, tz, B.LANTERN); K.put(tx, y + 7, tz, B.LANTERN);
  }
  // Gatehouse: two flanking towers, a pointed arch with a half-raised portcullis, a glowing window and banners.
  box(K, x - 8, y, z - 25, x + 8, y + 16, z - 15, (a, b, c) => {
    const dx = a - x, dz = c - z, adx = Math.abs(dx), h = b - y;
    const pass = adx <= 2 && dz >= -25 && dz <= -15 && inArch(dx, h, 2, 5);
    if (pass) return dz === -22 && h >= 3 ? B.FENCE : 0;
    if (adx >= 4 && adx <= 7 && dz >= -24 && dz <= -16) { // flanking towers
      if (h <= 13) {
        if ((h === 4 || h === 5 || h === 9 || h === 10) && adx === 6 && dz === -24) return B.DOOM_GLASS;
        return h <= 1 ? B.OBSIDIAN : dbrick(a, b, c);
      }
      if (h === 14) return B.DOOM_BRICK;
    }
    const ring = adx >= 4 && adx <= 8 && dz >= -25 && dz <= -15;
    if (h === 14 && ring) return B.DOOM_TRIM; // corbels
    if ((h === 15 || h === 16) && ring && (adx === 4 || adx === 8 || dz === -25 || dz === -15)) return h === 16 && (dx + dz) & 1 ? -1 : dbrick(a, b, c);
    if (adx <= 3 && dz >= -23 && dz <= -16) { // central block over the gate
      if (h <= 11) {
        if (dz === -23 && adx <= 1 && h >= 8 && h <= 10 && inArch(dx, h - 8, 1, 2)) return B.DOOM_GLASS;
        if (dz === -23 && inArch(dx, h, 3, 6) && !inArch(dx, h, 2, 5)) return adx === 3 && h <= 5 ? B.DOOM_STEEL : B.DOOM_TRIM; // voussoirs
        return h <= 1 ? B.OBSIDIAN : dbrick(a, b, c);
      }
      if (h === 12 && dz === -23) return adx & 1 ? -1 : dbrick(a, b, c);
    }
    if (dz === -25 && (adx === 5) && h >= 6 && h <= 12) return B.BANNER_DOOM;
    return -1;
  });
  // Barracks along the side walls, with lean-to slate roofs.
  for (const s of [-1, 1]) {
    box(K, x + s * 12, y, z - 10, x + s * 18, y + 8, z + 8, (a, b, c) => {
      const ox = Math.abs(a - x), dz = c - z, h = b - y;
      const roofH = 5 + ((ox - 12) >> 1);
      if (h === roofH && ox >= 12) return B.ROOF_SLATE;
      if (h > roofH || ox < 13) return -1;
      const edge = ox === 13 || ox === 18 || dz === -10 || dz === 8;
      if (!edge) return 0;
      if (ox === 13 && dz === -1 && h <= 2) return 0; // door
      if (ox === 13 && (dz === -7 || dz === -4 || dz === 2 || dz === 5) && (h === 2 || h === 3)) return B.DOOM_GLASS;
      return h <= 0 ? B.OBSIDIAN : h === 4 && ox === 13 ? B.DOOM_TRIM : dbrick(a, b, c);
    });
    K.put(x + s * 17, y, z - 8, B.CHEST); hangLamp(K, x + s * 17, y + 3, z + 6);
  }
  // Lamp posts along the processional way.
  for (const dx of [-4, 4]) for (const dz of [-13, -9]) { box(K, x + dx, y, z + dz, x + dx, y + 2, z + dz, B.DOOM_STEEL); K.put(x + dx, y + 3, z + dz, B.DOOM_TRIM); K.put(x + dx, y + 4, z + dz, B.DOOM_GLASS); }
  keep(K, x, y, st.z, dbrick);
  // Secret: one tile of the throne-room floor is false, leading to Doom's private vault.
  K.put(x + 4, y - 1, z, B.GHOST_BRICK);
  box(K, x + 2, y - 6, z - 2, x + 6, y - 2, z + 2, (a, b, c) => (Math.abs(a - (x + 4)) === 2 || Math.abs(c - z) === 2 || b === y - 6 ? B.OBSIDIAN : 0));
  K.put(x + 4, y - 2, z, 0);
  K.put(x + 3, y - 5, z - 1, B.CHEST); K.put(x + 5, y - 5, z + 1, B.CHEST); K.put(x + 5, y - 5, z - 1, B.DIAMOND_BLOCK); hangLamp(K, x + 3, y - 3, z + 1);
}
function keep(K, x, y, zk, dbrick) {
  box(K, x - 10, y - 1, zk - 10, x + 10, y + 45, zk + 10, (a, b, c) => {
    const dx = a - x, dz = c - zk, adx = Math.abs(dx), adz = Math.abs(dz), m = Math.max(adx, adz), h = b - y;
    const along = adx === m ? dz : dx, side = adx === m ? 'x' : 'z', front = side === 'z' && dz < 0;
    // Corner turrets with little spires.
    if (Math.abs(adx - 8) <= 1 && Math.abs(adz - 8) <= 1 && h >= 0) {
      if (h <= 17) return h === 11 || h === 15 ? B.DOOM_TRIM : B.DOOM_STEEL;
      if (h === 18) return B.ROOF_SLATE;
      if (adx === 8 && adz === 8) return h <= 20 ? B.ROOF_SLATE : h === 21 ? B.DOOM_TRIM : h === 22 ? B.DOOM_GLASS : -1;
      return -1;
    }
    if (h === -1) { // throne-hall floor
      if (m > 7) return -1;
      if (adx <= 1 && dz <= 2) return dx === 0 ? B.WOOL_GREEN : B.WOOL_BLACK; // carpet up the aisle
      if (adx === 2 && dz <= 2) return B.DOOM_GLASS;
      for (const cz of [-4, 0, 4]) if (Math.abs(adx - 4) <= 1 && Math.abs(dz - cz) <= 1) return B.STONE_BRICK; // column plinths
      return (dx + dz) & 1 ? B.DOOM_BRICK : B.OBSIDIAN;
    }
    // Tier 1: the throne hall.
    if (h <= 15 || (h === 16 && m >= 8)) {
      if (m === 8 && h <= 15) {
        if (front) {
          if (inArch(dx, h, 1, 4)) return 0; // inner door
          if ((dx * dx + (h - 12) * (h - 12)) <= 5) return dx === 0 && h === 12 ? B.DOOM_TRIM : B.DOOM_GLASS; // rose window
        } else if ((along === -4 || along === 0 || along === 4) && inArch(along, h - 3, 0, 7)) return B.DOOM_GLASS; // lancets
        return h <= 1 ? B.OBSIDIAN : h === 11 ? B.DOOM_TRIM : dbrick(a, b, c);
      }
      if (m < 8 && h <= 14) { // inside the hall
        for (const cz of [-4, 0, 4]) if (adx === 4 && dz === cz) return h === 0 || h === 10 ? B.DOOM_TRIM : B.DOOM_STEEL; // columns
        if (h === 14 && (adx === 4 || dz === -4 || dz === 0 || dz === 4)) return B.DOOM_STEEL; // ceiling ribs
        if (adx === 7 && (dz === -2 || dz === 2) && h >= 5 && h <= 10) return B.BANNER_DOOM;
        if (dx === 0 && (dz === -4 || dz === 0)) return h === 12 ? B.DOOM_GLASS : h === 13 ? B.DOOM_STEEL : 0; // green lamps
        return 0;
      }
      if (h === 15 && m <= 8) return B.DOOM_BRICK; // roof terrace
      if (m === 9) {
        if (front) { // the portal: a projecting gabled frame with a recessed pointed arch
          if (adx <= 3 && h <= 9 && inArch(dx, h, 3, 7)) return inArch(dx, h, 2, 5) ? 0 : h >= 7 ? B.DOOM_TRIM : B.DOOM_STEEL;
          if (adx === 5 && h >= 4 && h <= 11) return B.BANNER_DOOM;
          if (h === 15) return B.DOOM_TRIM;
          if (h === 16) return (dx & 1) ? -1 : dbrick(a, b, c);
          return -1;
        }
        if (h === 15) return B.DOOM_TRIM;
        if (h === 16) return (along & 1) ? -1 : dbrick(a, b, c);
        if ([-6, -2, 2, 6].includes(along)) return h <= 11 ? B.DOOM_STEEL : h === 12 ? B.DOOM_TRIM : -1; // buttresses
        return h <= 1 ? B.OBSIDIAN : -1;
      }
      if (m === 10 && !front && [-6, -2, 2, 6].includes(along)) return h <= 5 ? B.DOOM_STEEL : h === 6 ? B.DOOM_TRIM : -1;
      return -1;
    }
    // Tier 2.
    if (h <= 26) {
      if (adx === 6 && adz === 6) return h <= 27 ? B.DOOM_STEEL : -1;
      if (m === 6 && h <= 24) {
        if ((along === 0 && inArch(along, h - 18, 0, 4)) || ((along === 3 || along === -3) && (h === 19 || h === 20))) return B.DOOM_GLASS;
        return h === 21 ? B.DOOM_TRIM : dbrick(a, b, c);
      }
      if (m === 7 && (along === 5 || along === -5) && h <= 23) return B.DOOM_STEEL;
      if (m === 7 && h === 24) return B.DOOM_TRIM;
      if (m <= 6 && h === 25) return B.DOOM_BRICK;
      if (m === 7 && h === 25) return dbrick(a, b, c);
      if (m === 7 && h === 26) return (along & 1) ? -1 : dbrick(a, b, c);
      if (m < 6 && h <= 24) return 0;
      if (m <= 3 && h === 26) return m === 3 ? B.DOOM_TRIM : 0;
      return -1;
    }
    // Pinnacles on tier 2's corners.
    if (adx === 6 && adz === 6) return h === 27 ? B.DOOM_STEEL : h <= 29 ? B.ROOF_SLATE : h === 30 ? B.DOOM_TRIM : -1;
    // Tier 3: the spire tower.
    if (h <= 32) {
      if (m === 3) return h === 32 ? B.DOOM_TRIM : along === 0 && h >= 28 && h <= 30 ? B.DOOM_GLASS : B.DOOM_STEEL;
      if (m < 3) return 0;
      return -1;
    }
    const k = h - 33, rr = 4 - (k >> 1);
    if (rr >= 0 && m === rr) return B.ROOF_SLATE;
    if (m === 0 && rr < 0) return h === 43 ? B.DOOM_TRIM : h === 44 || h === 45 ? B.DOOM_GLASS : -1;
    return -1;
  });
  // The throne: a raised dais, the altar, a tall back of steel and glowing glass, and two braziers.
  box(K, x - 3, y, zk + 3, x + 3, y, zk + 7, (a, b, c) => (c === zk + 3 ? B.DOOM_TRIM : B.DOOM_BRICK));
  box(K, x - 2, y + 1, zk + 4, x + 2, y + 1, zk + 7, B.OBSIDIAN);
  K.put(x, y + 2, zk + 5, B.ALTAR_DOOM);
  box(K, x - 1, y + 2, zk + 7, x + 1, y + 9, zk + 7, (a, b, c) => (b === y + 9 ? (a === x ? B.DOOM_TRIM : -1) : b === y + 8 ? B.DOOM_TRIM : a === x && b >= y + 3 ? B.DOOM_GLASS : B.DOOM_STEEL));
  K.put(x - 3, y + 1, zk + 3, B.DOOM_GLASS); K.put(x + 3, y + 1, zk + 3, B.DOOM_GLASS);
  // Obelisks flanking the keep's steps.
  for (const dx of [-5, 5]) { box(K, x + dx, y, zk - 11, x + dx, y + 4, zk - 11, B.DOOM_STEEL); K.put(x + dx, y + 5, zk - 11, B.DOOM_TRIM); K.put(x + dx, y + 6, zk - 11, B.DOOM_GLASS); }
}

// What a chest gives when opened. Deterministic per chest so every player sees the same loot.
export function chestLoot(world, x, y, z) {
  const s = world.seed, r = i => hash3(x, y * 7 + i, z, s);
  const d = doomPos(s), inCitadel = Math.hypot(x - d.x, z - d.z) < 36;
  const loot = [];
  const add = (id, n) => { if (n > 0) loot.push({ id, count: n }); };
  if (inCitadel) { add(ITEM_DOOM_SHARD, 1); add(B.DIAMOND_ORE, 1 + Math.floor(r(1) * 2)); add(B.GOLD_BLOCK, Math.floor(r(2) * 2)); return loot; }
  add(B.IRON, Math.floor(r(1) * 4));
  add(B.GOLD_ORE, Math.floor(r(2) * 3));
  if (r(3) < 0.4) add(B.DIAMOND_ORE, 1 + Math.floor(r(4) * 2));
  if (r(5) < 0.35) add(ITEM_DOOM_SHARD, 1);
  if (r(6) < 0.3) add(B.LANTERN, 2);
  if (r(7) < 0.25) add(B.OBSIDIAN, 2 + Math.floor(r(8) * 3));
  if (!loot.length) add(B.COAL, 3);
  return loot;
}
