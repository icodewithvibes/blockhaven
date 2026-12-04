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
    const size = { tower: 6, temple: 9, hive: 8, henge: 9, dungeon: 5, library: 6 }[type];
    return { type, x, z, y: h, b, size };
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
  // Houses sit on one side of each road, rotating, so they never overlap.
  const AX = [[1, 0, 0, -1], [0, 1, 1, 0], [-1, 0, 0, 1], [0, -1, -1, 0]];
  AX.forEach(([ax, az, px, pz], i) => {
    for (const [j, dist] of [[0, 11], [1, 19]]) {
      if (rnd(i * 4 + j) < 0.18) continue;
      const w = 5 + Math.floor(rnd(i * 4 + j + 40) * 2) * 2, dpt = 5 + Math.floor(rnd(i * 4 + j + 80) * 2);
      houses.push({ x: st.x + ax * dist + px * 6, z: st.z + az * dist + pz * 6, w, d: dpt, fx: -px, fz: -pz, kind: Math.floor(rnd(i * 4 + j + 120) * 4) });
    }
    // Farms on the other side.
    if (rnd(i + 200) < 0.6) farms.push({ x: st.x + ax * 15 - px * 7, z: st.z + az * 15 - pz * 7, ax: Math.abs(ax) });
    lamps.push({ x: st.x + ax * 23 + pz * 2, z: st.z + az * 23 + px * 2 }, { x: st.x + ax * 5 - px * 2, z: st.z + az * 5 - pz * 2 });
  });
  st.plan = { houses, farms, lamps };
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
  if (d.x + 20 >= x0 && d.x - 20 <= x1 && d.z + 20 >= z0 && d.z - 20 <= z1) out.push({ type: 'citadel', x: d.x, z: d.z, size: 20 });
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
  const K = { world, put, get, rnd, s };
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
  }
}

// ---------- helpers ----------
const brick = (K, x, y, z) => { const r = K.rnd(x, y, z); return r < 0.18 ? B.MOSSY_BRICK : r < 0.32 ? B.CRACKED_BRICK : B.STONE_BRICK; };
function box(K, x0, y0, z0, x1, y1, z1, fn) { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const id = typeof fn === 'function' ? fn(x, y, z) : fn; if (id >= 0) K.put(x, y, z, id); } }
// Solid foundation from floor level down to the terrain under each column.
function foundation(K, x0, z0, x1, z1, floorY, id) {
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const h = K.world.heightAt(x, z);
    for (let y = Math.min(h, floorY - 1); y < floorY; y++) K.put(x, y, z, typeof id === 'function' ? id(x, y, z) : id);
  }
}

// Ruined tower: crumbling stone-brick ring. The floor's centre is a ghost brick over a hidden vault.
function tower(K, st) {
  const { x, z } = st, y = st.y + 1, r = 3, top = y + 9 + Math.floor(K.rnd(x, 0, z) * 5);
  foundation(K, x - r, z - r, x + r, z + r, y, (a, b, c) => brick(K, a, b, c));
  box(K, x - r, y, z - r, x + r, top + 2, z + r, 0);
  for (let yy = y; yy <= top; yy++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    const edge = Math.abs(dx) === r || Math.abs(dz) === r;
    if (Math.abs(dx) === r && Math.abs(dz) === r) continue;
    // Ruined top: walls crumble away above a noisy line.
    const erode = top - yy < 3 && K.rnd(x + dx, yy, z + dz) < 0.45;
    if (yy === y || (yy - y) % 5 === 0) { if (!edge && !(dx === 1 && dz === 1)) K.put(x + dx, yy, z + dz, brick(K, x + dx, yy, z + dz)); }
    if (edge && !erode) K.put(x + dx, yy, z + dz, brick(K, x + dx, yy, z + dz));
  }
  // Doorway and windows.
  K.put(x, y + 1, z - r, 0); K.put(x, y + 2, z - r, 0);
  K.put(x + r, y + 7, z, 0); K.put(x - r, y + 7, z, 0);
  K.put(x, y, z, B.GHOST_BRICK);
  // Hidden vault below.
  box(K, x - 2, y - 5, z - 2, x + 2, y - 1, z + 2, (a, b, c) => (Math.abs(a - x) === 2 || Math.abs(c - z) === 2 || b === y - 5 ? brick(K, a, b, c) : 0));
  K.put(x, y - 1, z, 0);
  K.put(x - 1, y - 4, z + 1, B.CHEST); K.put(x + 1, y - 4, z + 1, B.CHEST);
  K.put(x + 1, y - 4, z - 1, B.LANTERN); K.put(x - 1, y - 2, z - 1, B.WEB); K.put(x + 1, y - 2, z + 1, B.WEB);
  // A chest on the highest floor for climbers and fliers.
  const fy = y + Math.floor((top - y) / 5) * 5;
  if (fy > y) K.put(x - 1, fy + 1, z - 1, B.CHEST);
}

// Desert temple: stepped sandstone pyramid; a chiselled floor marks a ghost-brick shaft to the treasure room.
function temple(K, st) {
  const { x, z } = st, y = st.y + 1, R = 8;
  foundation(K, x - R, z - R, x + R, z + R, y, B.SANDSTONE);
  box(K, x - R, y, z - R, x + R, y + 12, z + R, 0);
  for (let l = 0; l < 6; l++) {
    const rr = R - l, yy = y + l * 2;
    box(K, x - rr, yy, z - rr, x + rr, yy + 1, z + rr, (a, b, c) => (Math.abs(a - x) === rr || Math.abs(c - z) === rr ? (b % 3 === 0 && K.rnd(a, b, c) < 0.3 ? B.CHISELED : B.SANDSTONE) : -1));
  }
  box(K, x - R + 1, y, z - R + 1, x + R - 1, y, z + R - 1, B.SANDSTONE);
  box(K, x - 5, y + 1, z - 5, x + 5, y + 6, z + 5, 0); // inner hall
  box(K, x - 1, y + 1, z - R, x + 1, y + 3, z - R + 3, 0); // entrance
  for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) { box(K, x + dx, y + 1, z + dz, x + dx, y + 5, z + dz, B.CHISELED); K.put(x + dx, y + 6, z + dz, B.LANTERN); }
  box(K, x - 1, y, z - 1, x + 1, y, z + 1, B.CHISELED);
  K.put(x, y, z, B.GHOST_BRICK);
  for (let yy = y - 6; yy < y; yy++) K.put(x, yy, z, 0);
  box(K, x - 3, y - 11, z - 3, x + 3, y - 6, z + 3, (a, b, c) => (Math.abs(a - x) === 3 || Math.abs(c - z) === 3 || b === y - 11 ? B.SANDSTONE : 0));
  K.put(x, y - 6, z, 0);
  K.put(x - 2, y - 10, z - 2, B.CHEST); K.put(x + 2, y - 10, z - 2, B.CHEST); K.put(x, y - 10, z + 2, B.CHEST);
  K.put(x - 2, y - 10, z + 2, B.GOLD_BLOCK); K.put(x + 2, y - 10, z + 2, B.GOLD_BLOCK);
  K.put(x, y - 8, z - 2, B.LANTERN); K.put(x - 2, y - 8, z, B.WEB); K.put(x + 2, y - 8, z, B.WEB);
}

// Jungle hive temple: mossy, web-choked; the Hive Queen's altar is at its heart.
function hive(K, st) {
  const { x, z } = st, y = st.y + 1, R = 7;
  const mossy = (a, b, c) => { const r = K.rnd(a, b, c); return r < 0.45 ? B.MOSSY_BRICK : r < 0.6 ? B.MOSSY_COBBLE : r < 0.7 ? B.CRACKED_BRICK : B.STONE_BRICK; };
  foundation(K, x - R, z - R, x + R, z + R, y, mossy);
  box(K, x - R, y, z - R, x + R, y + 9, z + R, 0);
  box(K, x - R, y, z - R, x + R, y, z + R, mossy);
  for (let yy = y + 1; yy <= y + 6; yy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
    if (Math.abs(dx) === R || Math.abs(dz) === R) { if (K.rnd(x + dx, yy, z + dz) > 0.08 || yy < y + 4) K.put(x + dx, yy, z + dz, mossy(x + dx, yy, z + dz)); }
    else if (K.rnd(x + dx, yy, z + dz) < 0.06 && (Math.abs(dx) > 2 || Math.abs(dz) > 2)) K.put(x + dx, yy, z + dz, B.WEB);
  }
  box(K, x - R, y + 7, z - R, x + R, y + 7, z + R, (a, b, c) => (K.rnd(a, b, c) < 0.85 ? mossy(a, b, c) : -1));
  box(K, x - R + 2, y + 8, z - R + 2, x + R - 2, y + 8, z + R - 2, (a, b, c) => (K.rnd(a, b, c) < 0.7 ? mossy(a, b, c) : -1));
  // Vines of jungle leaves hanging off the walls.
  for (let i = 0; i < 14; i++) { const a = Math.floor(K.rnd(x, i, z) * (2 * R + 1)) - R, side = i % 4; const vx = side < 2 ? x + (side ? R + 1 : -R - 1) : x + a, vz = side < 2 ? z + a : z + (side === 2 ? R + 1 : -R - 1); const len = 2 + Math.floor(K.rnd(vx, i, vz) * 4); for (let k = 0; k < len; k++) K.put(vx, y + 7 - k, vz, B.JUNGLE_LEAVES); }
  box(K, x - 1, y + 1, z - R, x + 1, y + 3, z - R, 0);
  K.put(x, y + 1, z, B.ALTAR_QUEEN);
  box(K, x - 1, y, z - 1, x + 1, y, z + 1, B.CHISELED);
  K.put(x - 5, y + 1, z + 5, B.CHEST); K.put(x + 5, y + 1, z + 5, B.CHEST);
  K.put(x - 5, y + 1, z - 5, B.LANTERN); K.put(x + 5, y + 1, z - 5, B.LANTERN);
}

// Golem henge: a ring of standing stones on a high place around the Golem King's altar.
function henge(K, st) {
  const { x, z } = st, y = st.y + 1, R = 7;
  box(K, x - 2, y - 1, z - 2, x + 2, y - 1, z + 2, B.CHISELED);
  box(K, x - 2, y, z - 2, x + 2, y + 6, z + 2, 0);
  K.put(x, y, z, B.ALTAR_GOLEM);
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2, px = Math.round(x + Math.cos(a) * R), pz = Math.round(z + Math.sin(a) * R);
    const gh = K.world.heightAt(px, pz) + 1, hh = 3 + Math.floor(K.rnd(px, 1, pz) * 3);
    for (let k = -2; k < hh; k++) K.put(px, gh + k, pz, k === hh - 1 && K.rnd(px, 2, pz) < 0.4 ? B.MOSSY_COBBLE : B.STONE_BRICK);
    if (i % 2 === 0) { const b2 = (i + 1) / 10 * Math.PI * 2, qx = Math.round(x + Math.cos(b2) * R), qz = Math.round(z + Math.sin(b2) * R); K.put(Math.round((px + qx) / 2), gh + hh, Math.round((pz + qz) / 2), B.STONE_BRICK); K.put(px, gh + hh, pz, B.STONE_BRICK); }
  }
  K.put(x + 3, y, z + 3, B.LANTERN); K.put(x - 3, y, z - 3, B.LANTERN);
  K.put(x - 3, y, z + 3, B.CHEST);
}

// Buried dungeon under a mossy cairn.
function dungeon(K, st) {
  const { x, z } = st, h = st.y, y = Math.max(5, h - 13);
  box(K, x - 3, y - 1, z - 3, x + 3, y + 4, z + 3, (a, b, c) => (Math.abs(a - x) === 3 || Math.abs(c - z) === 3 || b === y - 1 || b === y + 4 ? (K.rnd(a, b, c) < 0.5 ? B.MOSSY_COBBLE : B.COBBLE) : 0));
  K.put(x - 2, y, z - 2, B.CHEST); K.put(x + 2, y, z + 2, B.CHEST);
  K.put(x + 2, y + 2, z - 2, B.LANTERN);
  for (const [a, c] of [[-2, 2], [2, -1], [0, 2], [-1, -2]]) K.put(x + a, y + 3, z + c, B.WEB);
  K.put(x, y, z, B.BOOKSHELF);
  if (h > SEA_L) { // the cairn that gives it away
    K.put(x, h + 1, z, B.MOSSY_COBBLE); K.put(x + 1, h + 1, z, B.COBBLE); K.put(x, h + 1, z + 1, B.MOSSY_COBBLE); K.put(x, h + 2, z, B.MOSSY_COBBLE);
  }
}

// Hidden library: a lantern on a chiselled block marks a buried reading room.
function library(K, st) {
  const { x, z } = st, h = st.y, y = Math.max(6, h - 10);
  box(K, x - 4, y - 1, z - 4, x + 4, y + 4, z + 4, (a, b, c) => {
    const edge = Math.abs(a - x) === 4 || Math.abs(c - z) === 4;
    if (b === y - 1) return B.STONE_BRICK; if (b === y + 4) return B.STONE_BRICK;
    if (edge) return b === y + 3 ? B.STONE_BRICK : B.BOOKSHELF;
    return 0;
  });
  for (const [a, c] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) K.put(x + a, y, z + c, B.BOOKSHELF);
  K.put(x, y, z, B.CHEST); K.put(x, y + 3, z, B.LANTERN); K.put(x + 3, y, z - 3, B.DIAMOND_BLOCK);
  if (h > SEA_L) { K.put(x, h + 1, z, B.CHISELED); K.put(x, h + 2, z, B.LANTERN); }
}

// ---------- Villages ----------
const ground = (K, x, z) => Math.max(K.world.heightAt(x, z), SEA_L);
function villageStamp(K, st) {
  const plan = villagePlan(K.world, st), desert = st.b === 'desert', snowy = st.b === 'snowy' || st.b === 'taiga';
  const pathId = desert ? B.SANDSTONE : B.PATH;
  // Roads: a plus sign of packed dirt, planks where they cross water.
  const road = (x, z) => {
    const h = ground(K, x, z);
    if (K.world.heightAt(x, z) < SEA_L) K.put(x, SEA_L, z, B.PLANKS); else K.put(x, h, z, pathId);
    for (let y = h + 1; y < h + 5; y++) K.put(x, y, z, 0);
  };
  for (let d = -24; d <= 24; d++) for (let w = -1; w <= 1; w++) {
    if (Math.abs(w) === 1 && K.rnd(st.x + d, 5, st.z + w) < 0.25 && Math.abs(d) > 3) continue;
    road(st.x + d, st.z + w); road(st.x + w, st.z + d);
  }
  // Well in the square.
  const wy = ground(K, st.x, st.z);
  for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
    const x = st.x + dx, z = st.z + dz, edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
    for (let y = wy - 4; y <= wy; y++) K.put(x, y, z, edge ? B.COBBLE : y > wy - 4 ? B.WATER : B.COBBLE);
    K.put(x, wy + 1, z, edge && !(Math.abs(dx) === 2 && Math.abs(dz) === 2) ? B.COBBLE : 0);
    for (let y = wy + 2; y <= wy + 4; y++) K.put(x, y, z, Math.abs(dx) === 2 && Math.abs(dz) === 2 ? B.LOG : 0);
    K.put(x, wy + 5, z, Math.abs(dx) <= 2 && Math.abs(dz) <= 2 ? (edge ? B.PLANKS : B.COBBLE) : 0);
  }
  K.put(st.x, wy + 4, st.z, B.LANTERN);
  for (const f of plan.farms) farm(K, f);
  for (const h of plan.houses) house(K, h, desert, snowy);
  for (const l of plan.lamps) {
    const y = ground(K, l.x, l.z);
    K.put(l.x, y + 1, l.z, B.LOG); K.put(l.x, y + 2, l.z, B.LOG); K.put(l.x, y + 3, l.z, B.LANTERN);
  }
}
function farm(K, f) {
  const y = ground(K, f.x, f.z), W = f.ax ? 4 : 3, D = f.ax ? 3 : 4;
  for (let dz = -D; dz <= D; dz++) for (let dx = -W; dx <= W; dx++) {
    const x = f.x + dx, z = f.z + dz, edge = Math.abs(dx) === W || Math.abs(dz) === D;
    for (let yy = ground(K, x, z); yy < y; yy++) K.put(x, yy, z, B.DIRT);
    for (let yy = y + 1; yy < y + 5; yy++) K.put(x, yy, z, 0);
    const mid = f.ax ? dz === 0 : dx === 0;
    if (edge) { K.put(x, y, z, B.LOG); continue; }
    if (mid) { K.put(x, y, z, B.WATER); continue; }
    K.put(x, y, z, B.FARMLAND);
    K.put(x, y + 1, z, K.rnd(x, y, z) < 0.12 ? 0 : B.WHEAT);
  }
  K.put(f.x + W, y + 1, f.z + D, B.HAY);
}
function house(K, h, desert, snowy) {
  const hw = h.w >> 1, hd = h.d >> 1;
  const x0 = h.x - hw, x1 = h.x + hw, z0 = h.z - hd, z1 = h.z + hd;
  const y = ground(K, h.x, h.z) + 1;
  const wall = desert ? B.SANDSTONE : snowy ? B.SPRUCE_LOG : [B.PLANKS, B.PLANKS, B.COBBLE, B.BIRCH_LOG][h.kind];
  const corner = desert ? B.SANDSTONE : snowy ? B.STONE_BRICK : B.LOG;
  const roof = desert ? B.SANDSTONE : snowy ? B.SPRUCE_LOG : h.kind === 2 ? B.PLANKS : B.BRICK;
  foundation(K, x0, z0, x1, z1, y, B.COBBLE);
  box(K, x0 - 1, y, z0 - 1, x1 + 1, y + 9, z1 + 1, 0);
  box(K, x0, y - 1, z0, x1, y - 1, z1, desert ? B.SANDSTONE : B.PLANKS);
  for (let yy = y; yy <= y + 3; yy++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
    const ex = x === x0 || x === x1, ez = z === z0 || z === z1;
    if (!ex && !ez) continue;
    const win = yy === y + 1 && ((ex && !ez && (z - h.z) % 2 === 0 && z !== h.z) || (ez && !ex && (x - h.x) % 2 === 0 && x !== h.x));
    K.put(x, yy, z, ex && ez ? corner : yy === y + 3 ? corner : win ? B.GLASS : wall);
  }
  // Roof: a stepped pyramid (flat with a parapet in the desert).
  if (desert) { box(K, x0, y + 4, z0, x1, y + 4, z1, B.SANDSTONE); for (let x = x0; x <= x1; x++) for (const z of [z0, z1]) if ((x + z) % 2 === 0) K.put(x, y + 5, z, B.SANDSTONE); }
  else for (let i = 0; i <= Math.max(hw, hd) + 1; i++) {
    const a0 = x0 - 1 + i, a1 = x1 + 1 - i, b0 = z0 - 1 + i, b1 = z1 + 1 - i;
    if (a0 > a1 || b0 > b1) break;
    for (let z = b0; z <= b1; z++) for (let x = a0; x <= a1; x++) if (x === a0 || x === a1 || z === b0 || z === b1 || a1 - a0 < 2 || b1 - b0 < 2) K.put(x, y + 4 + i, z, roof);
  }
  // Door facing the road, with a step of path outside.
  const dx = h.x + h.fx * (hw), dz = h.z + h.fz * (hd);
  K.put(dx, y, dz, 0); K.put(dx, y + 1, dz, 0);
  K.put(dx + h.fx, ground(K, dx + h.fx, dz + h.fz), dz + h.fz, desert ? B.SANDSTONE : B.PATH);
  K.put(dx + h.fx, y + 2, dz + h.fz, B.TORCH);
  // Inside: a lamp, a bed, a crafting table and a chest (or a little library).
  K.put(h.x, y + 3, h.z, B.LANTERN);
  const bx = h.x - h.fx * (hw - 1) + (h.fz ? 1 - hw + 1 : 0), bz = h.z - h.fz * (hd - 1) + (h.fx ? 1 - hd + 1 : 0);
  K.put(bx, y, bz, B.WOOL_RED); K.put(bx + Math.abs(h.fz), y, bz + Math.abs(h.fx), B.WOOL_RED);
  const cx = h.x - h.fx * (hw - 1) - (h.fz ? 1 - hw + 1 : 0), cz = h.z - h.fz * (hd - 1) - (h.fx ? 1 - hd + 1 : 0);
  K.put(cx, y, cz, h.kind === 3 ? B.BOOKSHELF : B.CRAFTING_TABLE);
  K.put(cx + Math.abs(h.fz) * (cx > h.x ? -1 : 1), y, cz + Math.abs(h.fx) * (cz > h.z ? -1 : 1), h.kind === 1 ? B.FURNACE : B.CHEST);
}

// Doom's Citadel: walls of doom steel and obsidian, four towers, and the throne hall with Doom's altar.
function citadel(K, st) {
  const { x, z } = st, base = Math.max(K.world.heightAt(x, z), SEA_L + 2), y = base + 1, R = 15;
  const steel = (a, b, c) => ((b - y) % 6 === 5 ? B.DOOM_TRIM : K.rnd(a, b, c) < 0.12 ? B.OBSIDIAN : B.DOOM_STEEL);
  foundation(K, x - R, z - R, x + R, z + R, y, B.OBSIDIAN);
  box(K, x - R, y, z - R, x + R, y + 24, z + R, 0);
  box(K, x - R, y - 1, z - R, x + R, y - 1, z + R, (a, b, c) => ((a + c) % 4 === 0 ? B.DOOM_TRIM : B.DOOM_STEEL));
  // Outer wall with crenellations.
  for (let yy = y; yy <= y + 11; yy++) for (let d = -R; d <= R; d++) {
    for (const [a, c] of [[x + d, z - R], [x + d, z + R], [x - R, z + d], [x + R, z + d]]) {
      if (yy === y + 11 && (d & 1)) continue;
      K.put(a, yy, c, steel(a, yy, c));
    }
  }
  box(K, x - 2, y, z - R, x + 2, y + 5, z - R, 0); // gate
  K.put(x - 3, y + 6, z - R - 1, B.LANTERN); K.put(x + 3, y + 6, z - R - 1, B.LANTERN);
  // Corner towers, each guarding a chest.
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const tx = x + sx * (R - 1), tz = z + sz * (R - 1);
    for (let yy = y; yy <= y + 17; yy++) for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const edge = Math.abs(dx) === 2 || Math.abs(dz) === 2;
      if (yy === y + 17 && edge && ((dx + dz) & 1)) continue;
      K.put(tx + dx, yy, tz + dz, edge || yy === y + 12 ? steel(tx + dx, yy, tz + dz) : 0);
    }
    K.put(tx - sx * 2, y + 1, tz, 0); K.put(tx - sx * 2, y + 2, tz, 0);
    K.put(tx, y + 13, tz, B.CHEST); K.put(tx, y + 1, tz, B.CHEST);
    K.put(tx, y + 16, tz, B.LANTERN);
  }
  // Central keep with the throne hall.
  const kr = 6;
  for (let yy = y; yy <= y + 20; yy++) for (let dz = -kr; dz <= kr; dz++) for (let dx = -kr; dx <= kr; dx++) {
    const edge = Math.abs(dx) === kr || Math.abs(dz) === kr;
    const rr = yy > y + 14 ? kr - (yy - y - 14) : kr;
    if (Math.abs(dx) > rr || Math.abs(dz) > rr) continue;
    const shell = edge || Math.abs(dx) === rr || Math.abs(dz) === rr || yy === y + 14;
    if (shell) K.put(x + dx, yy, z + dz, yy > y + 14 ? B.OBSIDIAN : steel(x + dx, yy, z + dz));
  }
  box(K, x - 1, y, z - kr, x + 1, y + 4, z - kr, 0);
  for (const [a, c] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) { box(K, x + a, y, z + c, x + a, y + 13, z + c, B.DOOM_TRIM); K.put(x + a, y + 6, z + c + (c < 0 ? 1 : -1), B.LANTERN); }
  box(K, x - 2, y, z + 1, x + 2, y, z + 4, B.OBSIDIAN);
  K.put(x, y + 1, z + 3, B.ALTAR_DOOM);
  K.put(x - 2, y + 1, z + 4, B.DOOM_TRIM); K.put(x + 2, y + 1, z + 4, B.DOOM_TRIM);
  // Secret: one tile of the throne-room floor is false, leading to Doom's private vault.
  K.put(x + 4, y - 1, z, B.GHOST_BRICK);
  box(K, x + 2, y - 6, z - 2, x + 6, y - 2, z + 2, (a, b, c) => (Math.abs(a - (x + 4)) === 2 || Math.abs(c - z) === 2 || b === y - 6 ? B.OBSIDIAN : 0));
  K.put(x + 4, y - 2, z, 0);
  K.put(x + 3, y - 5, z - 1, B.CHEST); K.put(x + 5, y - 5, z + 1, B.CHEST); K.put(x + 5, y - 5, z - 1, B.DIAMOND_BLOCK); K.put(x + 3, y - 3, z + 1, B.LANTERN);
}

// What a chest gives when opened. Deterministic per chest so every player sees the same loot.
export function chestLoot(world, x, y, z) {
  const s = world.seed, r = i => hash3(x, y * 7 + i, z, s);
  const d = doomPos(s), inCitadel = Math.hypot(x - d.x, z - d.z) < 22;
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
