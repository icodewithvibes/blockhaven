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

export function regionStructure(world, rx, rz) {
  return cached(world, rx + ',' + rz, () => {
    const s = world.seed, r = hash3(rx, 50, rz, s);
    const x = rx * REGION + 20 + Math.floor(hash3(rx, 51, rz, s) * (REGION - 40));
    const z = rz * REGION + 20 + Math.floor(hash3(rx, 52, rz, s) * (REGION - 40));
    const d = doomPos(s);
    if (Math.hypot(x - d.x, z - d.z) < 110) return null;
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
