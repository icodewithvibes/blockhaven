// The Grand Line: a pirate world of open sea and islands (fan content in the spirit of One Piece).
// Only the ground lives here (dims.js asks for it); the crew, the ships, the enemies and the missions are in pirate.js.
//   harbor:  Windmill Harbor, the home island. A little village, a windmill, a tavern and the pier where the Going Merry is moored.
//   fort:    Marine Base 77, a grey fort on a rocky island. Zoro is tied to a post in the yard.
//   baratie: the Baratie, a floating restaurant shaped like a fish, out on the open sea. Sanji cooks here.
//   winter:  the Winter Isle, a snowy mountain with a doctor's cabin and a pink cherry tree on top. Chopper lives here.
//   yard:    Shipwright Isle, cranes and a dry dock. The Thousand Sunny waits at its pier.
//   skull:   Skull Rock, the Iron Tide pirates' hideout. Their captain, Krake, waits in the cove.
import { B } from './blocks.js';
import { hash3 } from './noise.js';

const CS = 16, H = 80;
export const SEA = 32;                       // the top water block; the sea surface is at y = 33
export const ISLANDS = {
  harbor: { name: 'Windmill Harbor', x: 0, z: 0, r: 44, amp: 6, look: 'green' },
  fort: { name: 'Marine Base 77', x: -170, z: 60, r: 34, amp: 5, look: 'rock' },
  baratie: { name: 'the Baratie', x: 150, z: -80, r: 0, look: 'sea' },
  winter: { name: 'the Winter Isle', x: 70, z: 200, r: 42, amp: 22, look: 'snow' },
  yard: { name: 'Shipwright Isle', x: -110, z: -170, r: 36, amp: 4, look: 'green' },
  skull: { name: 'Skull Rock', x: 250, z: 150, r: 34, amp: 3, look: 'dark' },
};
// Where each ship is moored at the start (x, z, heading: 0 = bow toward +z, PI/2 = bow toward +x).
export const MOORINGS = {
  merry: { x: 70, z: 15, h: Math.PI / 2 },
  sunny: { x: -110, z: -126, h: Math.PI / 2 },
};
// Named spots the missions use.
export const SPOTS = {
  luffy: [6, 9], nami: [16, -6], usopp: [-6, 18], tavern: [14, -8],
  zoroPost: [-170, 60], fortGate: [-148, 60],
  baratie: [150, -80], sanji: [146, -80],
  cabin: [70, 200], chopper: [74, 204],
  shipwright: [-104, -146], dock: [-110, -138],
  krake: [250, 160], skullLanding: [228, 132],
};

const ss = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };

// ---------- the ground ----------
function islandAt(world, x, z) {
  let best = null, bh = -1e9;
  for (const [k, I] of Object.entries(ISLANDS)) {
    if (!I.r) continue;
    const n = world.n1, d = Math.hypot(x - I.x, z - I.z), rr = I.r * (1 + n.n2(x / 40 + I.x, z / 40) * 0.14 + n.n2(x / 13, z / 13) * 0.04);
    if (d > rr * 1.6) continue;
    const kk = d / rr;
    let h;
    if (kk < 1) {
      if (I.look === 'snow') h = SEA + 1 + Math.pow(1 - kk, 1.6) * I.amp + n.n2(x / 9, z / 9) * 1.5 * (1 - kk);
      else h = SEA + 1 + (1 - kk * kk) * I.amp + n.n2(x / 20, z / 20) * 2 * (1 - kk);
      if (k === 'harbor') h = Math.min(h, SEA + 3 + Math.max(0, n.n2(x / 30, z / 30)) * 2); // a low, easy island to walk round
      if (k === 'yard' || k === 'fort' || k === 'skull') h = Math.min(h, SEA + 2);
    } else h = SEA + 1 - (kk - 1) * 14;
    if (h > bh) { bh = h; best = k; }
  }
  return { k: best, h: bh };
}
export function pirateHeight(world, x, z) {
  const sea = SEA - 6 + world.n2.n2(x / 50, z / 50) * 3;
  const I = islandAt(world, x, z);
  return Math.max(4, Math.min(H - 10, Math.floor(Math.max(sea, I.h))));
}

export function generatePirate(world, cx, cz) {
  const data = new Uint8Array(CS * CS * H), ox = cx * CS, oz = cz * CS, s = world.seed;
  const set = (x, y, z, id) => { if (y > 0 && y < H && x >= 0 && z >= 0 && x < CS && z < CS) data[(y * CS + z) * CS + x] = id; };
  const get = (x, y, z) => (y > 0 && y < H && x >= 0 && z >= 0 && x < CS && z < CS) ? data[(y * CS + z) * CS + x] : 0;
  const tops = [];
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z, h = pirateHeight(world, wx, wz), I = islandAt(world, wx, wz), look = I.k ? ISLANDS[I.k].look : 'sea';
    let top = B.GRASS, under = B.DIRT, deep = B.STONE;
    if (h <= SEA + 1) { top = h < SEA - 2 ? (world.n3.n2(wx / 20, wz / 20) > 0.2 ? B.GRAVEL : B.SAND) : B.SAND; under = B.SAND; deep = B.SANDSTONE; }
    else if (look === 'snow') { top = h > SEA + 3 ? B.SNOW_BLOCK : B.SAND; under = h > SEA + 6 ? B.STONE : B.DIRT; }
    else if (look === 'rock') { top = world.n3.n2(wx / 8, wz / 8) > 0.1 ? B.COBBLE : B.GRASS; under = B.STONE; }
    else if (look === 'dark') { top = world.n3.n2(wx / 7, wz / 7) > 0 ? B.MOSSY_COBBLE : B.COBBLE; under = B.STONE; }
    else if (h <= SEA + 2) top = B.SAND, under = B.SAND;
    for (let y = 0; y <= h; y++) set(x, y, z, y === 0 ? B.BEDROCK : y === h ? top : y > h - 3 ? under : deep);
    for (let y = h + 1; y <= SEA; y++) set(x, y, z, B.WATER);
    tops.push([h, look, I.k]);
  }
  // trees and plants
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z, [h, look, k] = tops[z * CS + x];
    if (h <= SEA + 1 || nearBuilt(wx, wz)) continue;
    const r = hash3(wx, 91, wz, s);
    if (look === 'snow') { if (r < 0.018 && h < SEA + 14) spruce(set, get, x, h, z, hash3(wx, 92, wz, s)); continue; }
    if (look === 'dark') { if (r < 0.01) for (let y = 1; y <= 2; y++) set(x, h + y, z, B.DEAD_BUSH); continue; }
    if (look === 'rock' && r > 0.5) continue;
    if (r < (h <= SEA + 3 ? 0.016 : 0.008)) palm(set, get, x, h, z, hash3(wx, 93, wz, s));
    else if (r > 0.95 && look === 'green') set(x, h + 1, z, r > 0.985 ? [B.FLOWER_RED, B.FLOWER_YELLOW, B.FLOWER_WHITE][Math.floor(r * 1000) % 3] : B.TALL_GRASS);
  }
  // the buildings: each draws its whole self, clipped to this chunk
  const put = (x, y, z, id) => set(x - ox, y, z - oz, id);
  for (const b of BUILT) if (b.x1 >= ox && b.x0 < ox + CS && b.z1 >= oz && b.z0 < oz + CS) b.draw(put, world);
  return data;
}

function palm(set, get, x, h, z, k) {
  const t = 5 + Math.floor(k * 4), lean = k > 0.5 ? 1 : -1, ax = k > 0.25 && k < 0.75;
  let px = x, pz = z;
  for (let y = 1; y <= t; y++) { if (y === Math.floor(t * 0.6)) { if (ax) px += lean; else pz += lean; } set(px, h + y, pz, B.JUNGLE_LOG); }
  const ty = h + t + 1;
  set(px, ty, pz, B.JUNGLE_LEAVES);
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let i = 1; i <= 3; i++) { const yy = ty - (i === 3 ? 1 : 0); if (!get(px + dx * i, yy, pz + dz * i)) set(px + dx * i, yy, pz + dz * i, B.JUNGLE_LEAVES); }
  for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { set(px + dx, ty, pz + dz, B.JUNGLE_LEAVES); set(px + dx * 2, ty - 1, pz + dz * 2, B.JUNGLE_LEAVES); }
  if (k > 0.8) set(px + 1, ty - 1, pz, B.MELON); // a coconut, more or less
}
function spruce(set, get, x, h, z, k) {
  const t = 5 + Math.floor(k * 4);
  for (let y = 1; y <= t; y++) set(x, h + y, z, B.SPRUCE_LOG);
  for (let y = 3; y <= t + 1; y++) { const r = Math.max(0, Math.floor((t + 1 - y) / 2)); for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if ((dx || dz || y > t) && Math.abs(dx) + Math.abs(dz) <= r + 0.5 && !get(x + dx, h + y, z + dz)) set(x + dx, h + y, z + dz, y % 2 ? B.SPRUCE_LEAVES : B.SNOW_BLOCK); }
  set(x, h + t + 2, z, B.SNOW_BLOCK);
}

// ---------- the buildings ----------
// y: the level you stand on inside (the floor block is y - 1), taken from the ground under the building's middle.
const base = (w, x, z) => pirateHeight(w, x, z) + 1;
// box fills; hollow draws walls only
const box = (put, x0, y0, z0, x1, y1, z1, id) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, y, z, id); };
const hollow = (put, x0, y0, z0, x1, y1, z1, id) => { for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (x === x0 || x === x1 || z === z0 || z === z1) put(x, y, z, id); };
// A little island cottage: plaster walls, a red or slate roof, a door facing `door` ('n','s','e','w').
function cottage(put, y, x0, z0, w, d, door, roof, wall = B.PLASTER) {
  const x1 = x0 + w - 1, z1 = z0 + d - 1;
  box(put, x0 - 1, y, z0 - 1, x1 + 1, y + 9, z1 + 1, 0);
  box(put, x0, y - 1, z0, x1, y - 1, z1, B.PLANKS);
  for (let yy = y - 4; yy < y - 1; yy++) box(put, x0, yy, z0, x1, yy, z1, B.DIRT);
  hollow(put, x0, y, z0, x1, y + 3, z1, wall);
  for (const [cx, cz] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) box(put, cx, y, cz, cx, y + 3, cz, B.LOG);
  const mx = (x0 + x1) >> 1, mz = (z0 + z1) >> 1;
  if (door === 's') box(put, mx, y, z1, mx, y + 1, z1, 0); if (door === 'n') box(put, mx, y, z0, mx, y + 1, z0, 0);
  if (door === 'e') box(put, x1, y, mz, x1, y + 1, mz, 0); if (door === 'w') box(put, x0, y, mz, x0, y + 1, mz, 0);
  put(x0, y + 2, mz, B.WINDOW); put(x1, y + 2, mz, B.WINDOW); put(mx - 1, y + 2, z0, B.WINDOW); put(mx + 1, y + 2, z1, B.WINDOW);
  for (let r = 0; r <= Math.ceil(d / 2); r++) for (let x = x0 - 1; x <= x1 + 1; x++) { put(x, y + 4 + r, z0 - 1 + r, roof); put(x, y + 4 + r, z1 + 1 - r, roof); if (x === x0 || x === x1) for (let z = z0 + r; z <= z1 - r; z++) put(x, y + 4 + r, z, wall); }
  put(x0 + 1, y, z0 + 1, B.CRAFTING_TABLE); put(x1 - 1, y, z0 + 1, B.CHEST); put(x0 + 1, y + 2, z1 - 1, B.LANTERN); put(x1 - 1, y, z1 - 1, B.BED); put(x1 - 1, y, z1 - 2, B.BED_HEAD);
}
function windmill(put, y, cx, cz) {
  for (let yy = y - 4; yy < y; yy++) box(put, cx - 3, yy, cz - 3, cx + 3, yy, cz + 3, yy === y - 1 ? B.COBBLE : B.DIRT);
  box(put, cx - 4, y, cz - 4, cx + 4, y + 14, cz + 4, 0);
  for (let yy = 0; yy < 11; yy++) { const r = yy < 5 ? 3 : 2; hollow(put, cx - r, y + yy, cz - r, cx + r, y + yy, cz + r, yy % 4 === 3 ? B.PLANKS : B.PLASTER); }
  box(put, cx, y, cz + 3, cx, y + 1, cz + 3, 0);
  for (let r = 0; r < 3; r++) box(put, cx - 2 + r, y + 11 + r, cz - 2 + r, cx + 2 - r, y + 11 + r, cz + 2 - r, B.ROOF_RED);
  // the sails: a big X of plank-and-wool arms on the north face
  const hz = cz - 4, hy = y + 8; put(cx, hy, hz, B.LOG); put(cx, hy, hz + 1, B.LOG);
  for (let i = 1; i <= 7; i++) for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { put(cx + sx * i, hy + sy * i, hz, B.PLANKS); if (i > 2) put(cx + sx * i + (sx === sy ? -1 : 1) * 0, hy + sy * i - sy, hz, B.WOOL_WHITE); }
}
function tavern(put, y, x0, z0) {
  cottage(put, y, x0, z0, 11, 8, 's', B.ROOF_SLATE, B.PLANKS);
  const x1 = x0 + 10, z1 = z0 + 7;
  box(put, x0 + 1, y, z0 + 1, x1 - 1, y, z0 + 1, B.PLANKS);      // the bar
  box(put, x0 + 1, y + 1, z0 + 1, x0 + 2, y + 1, z0 + 1, B.LANTERN);
  for (const tx of [x0 + 3, x0 + 7]) { put(tx, y, z0 + 5, B.FENCE); put(tx, y + 1, z0 + 5, B.PLANKS); }
  box(put, x0 + 3, y + 4, z1 + 1, x0 + 7, y + 4, z1 + 1, B.WOOL_RED); // the sign
}
function pier(put, x0, z0, x1, z1) {
  for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) put(x, SEA + 1, z, B.PLANKS); // (where it runs up onto the beach, the beach is the walkway)
  for (let x = x0; x <= x1; x += 4) for (const z of [z0, z1]) { for (let y = SEA - 6; y <= SEA; y++) put(x, y, z, B.LOG); put(x, SEA + 2, z, B.FENCE); }
  put(x1, SEA + 3, z0, B.LANTERN); put(x1, SEA + 3, z1, B.LANTERN);
}
// Marine Base 77: a square stone fort, a tower with the base's flag, and a yard with a post (that's where Zoro is).
function fort(put, y, cx, cz) {
  const R = 14;
  box(put, cx - R - 2, y, cz - R - 2, cx + R + 2, y + 16, cz + R + 2, 0);
  box(put, cx - R, y - 1, cz - R, cx + R, y - 1, cz + R, B.GRAVEL);
  for (let yy = y - 5; yy < y - 1; yy++) box(put, cx - R, yy, cz - R, cx + R, yy, cz + R, B.STONE);
  hollow(put, cx - R, y, cz - R, cx + R, y + 5, cz + R, B.STONE_BRICK);
  for (let x = cx - R; x <= cx + R; x += 2) { put(x, y + 6, cz - R, B.STONE_BRICK); put(x, y + 6, cz + R, B.STONE_BRICK); }
  for (let z = cz - R; z <= cz + R; z += 2) { put(cx - R, y + 6, z, B.STONE_BRICK); put(cx + R, y + 6, z, B.STONE_BRICK); }
  box(put, cx + R, y, cz - 2, cx + R, y + 3, cz + 2, 0);                 // the gate (east, toward the sea lane)
  box(put, cx + R, y + 4, cz - 2, cx + R, y + 4, cz + 2, B.WOOL_BLUE);
  // the tower in the back corner, white with a blue band, and the gull flag
  const tx = cx - R + 4, tz = cz - R + 4;
  for (let yy = 0; yy < 13; yy++) hollow(put, tx - 3, y + yy, tz - 3, tx + 3, y + yy, tz + 3, yy === 9 || yy === 10 ? B.WOOL_BLUE : B.TERRA_WHITE);
  box(put, tx, y, tz + 3, tx, y + 1, tz + 3, 0);
  for (let yy = 0; yy < 12; yy++) put(tx, y + yy, tz, B.LADDER);
  box(put, tx - 3, y + 13, tz - 3, tx + 3, y + 13, tz + 3, B.STONE_BRICK);
  for (let yy = 14; yy < 20; yy++) put(tx, y + yy, tz, B.FENCE);
  box(put, tx + 1, y + 17, tz, tx + 4, y + 19, tz, B.WOOL_WHITE); put(tx + 2, y + 18, tz, B.WOOL_BLUE); put(tx + 3, y + 18, tz, B.WOOL_BLUE);
  // barracks along the north wall
  box(put, cx - 4, y, cz - R + 1, cx + 10, y + 4, cz - R + 6, B.TERRA_WHITE); box(put, cx - 3, y, cz - R + 2, cx + 9, y + 3, cz - R + 5, 0);
  box(put, cx + 3, y, cz - R + 6, cx + 3, y + 1, cz - R + 6, 0); box(put, cx - 4, y + 5, cz - R + 1, cx + 10, y + 5, cz - R + 6, B.ROOF_SLATE);
  // the yard post, with rope (web) round it: Zoro was left here to starve
  const [px, pz] = SPOTS.zoroPost; for (let yy = 0; yy < 4; yy++) put(px, y + yy, pz, B.LOG); put(px - 1, y + 3, pz, B.LOG); put(px + 1, y + 3, pz, B.LOG);
  // crates and a cannon by the gate
  for (const [x, z] of [[cx + 10, cz - 8], [cx + 11, cz - 8], [cx + 10, cz + 9]]) { put(x, y, z, B.CHEST); }
  box(put, cx + 9, y, cz + 4, cx + 11, y, cz + 4, B.OBSIDIAN); put(cx + 12, y, cz + 4, B.WOOL_BLACK);
}
// The Baratie: a floating restaurant on a fish-shaped hull, with a fish head at the bow (east) and a tail fin at the stern.
function baratie(put, cx, cz) {
  const y = SEA + 1;
  for (let x = -16; x <= 16; x++) {
    const half = x > 10 ? Math.max(1, Math.round(8 - (x - 10) * 1.2)) : x < -12 ? Math.max(2, 8 - (-12 - x) * 2) : 8;
    for (let z = -half; z <= half; z++) {
      for (let yy = SEA - 3; yy <= SEA; yy++) put(cx + x, yy, cz + z, Math.abs(z) === half ? B.PLANKS : B.WOOL_WHITE);
      put(cx + x, y, cz + z, Math.abs(z) >= half - 0 || Math.abs(x) >= 15 ? B.PLANKS : (x + z) % 2 ? B.PLANKS : B.BIRCH_LOG);
      for (let yy = y + 1; yy < y + 14; yy++) put(cx + x, yy, cz + z, 0);
      if (Math.abs(z) === half) put(cx + x, y + 1, cz + z, B.FENCE);
    }
  }
  // the fish head at the bow: big round eyes and a gaping mouth
  for (let yy = 0; yy < 5; yy++) for (let z = -3 + (yy > 3 ? 1 : 0); z <= 3 - (yy > 3 ? 1 : 0); z++) put(cx + 17, y + yy, cz + z, yy === 1 && Math.abs(z) < 2 ? 0 : B.TERRA_ORANGE);
  for (const z of [-3, 3]) { put(cx + 17, y + 3, cz + z, B.WOOL_WHITE); put(cx + 18, y + 3, cz + z, B.WOOL_BLACK); }
  // the tail fin at the stern
  for (let yy = 0; yy < 7; yy++) { const w = Math.abs(yy - 3); for (let z = -w; z <= w; z++) put(cx - 17 - Math.floor(yy / 3), y + yy, cz + z * 2, B.TERRA_ORANGE); }
  // the restaurant: two storeys, round windows, a big sign
  const x0 = cx - 9, x1 = cx + 9, z0 = cz - 6, z1 = cz + 6;
  hollow(put, x0, y + 1, z0, x1, y + 4, z1, B.PLASTER);
  box(put, x0, y + 5, z0, x1, y + 5, z1, B.PLANKS);
  hollow(put, x0 + 3, y + 6, z0 + 2, x1 - 3, y + 8, z1 - 2, B.PLASTER);
  box(put, x0 + 2, y + 9, z0 + 1, x1 - 2, y + 9, z1 - 1, B.ROOF_RED); box(put, x0 + 5, y + 10, z0 + 3, x1 - 5, y + 10, z1 - 3, B.ROOF_RED);
  for (let x = x0 + 2; x <= x1 - 2; x += 3) { put(x, y + 3, z0, B.WINDOW); put(x, y + 3, z1, B.WINDOW); put(x, y + 7, z0 + 2, B.WINDOW); put(x, y + 7, z1 - 2, B.WINDOW); }
  box(put, cx - 1, y + 1, z1, cx + 1, y + 2, z1, 0); box(put, cx - 1, y + 1, z0, cx + 1, y + 2, z0, 0); box(put, x1, y + 1, cz - 1, x1, y + 2, cz + 1, 0);
  box(put, cx - 5, y + 5, z1 + 1, cx + 5, y + 6, z1 + 1, B.WOOL_BLUE); // "BARATIE" sign board (blue)
  for (let x = cx - 4; x <= cx + 4; x += 2) put(x, y + 6, z1 + 1, B.WOOL_WHITE);
  // inside: tables, the kitchen
  for (const [tx, tz] of [[-5, -3], [-5, 3], [0, -3], [0, 3]]) { put(cx + tx, y + 1, cz + tz, B.FENCE); put(cx + tx, y + 2, cz + tz, B.WOOL_WHITE); }
  for (let x = cx + 4; x <= cx + 8; x++) put(x, y + 1, cz - 5, x % 2 ? B.FURNACE : B.CRAFTING_TABLE);
  put(cx + 6, y + 1, cz + 5, B.CHEST); put(cx - 8, y + 2, cz, B.LANTERN); put(cx + 8, y + 2, cz, B.LANTERN);
}
// The doctor's cabin on the Winter Isle's peak, with a pink cherry tree beside it (the Doctor's dream).
function cabin(put, world, cx, cz) {
  const hy = pirateHeight(world, cx, cz) + 1;
  box(put, cx - 6, hy, cz - 6, cx + 6, hy + 10, cz + 6, 0);
  box(put, cx - 6, hy - 1, cz - 6, cx + 6, hy - 1, cz + 6, B.SNOW_BLOCK);
  for (let yy = hy - 8; yy < hy - 1; yy++) box(put, cx - 6, yy, cz - 6, cx + 6, yy, cz + 6, B.STONE);
  hollow(put, cx - 4, hy, cz - 3, cx + 4, hy + 3, cz + 3, B.SPRUCE_LOG);
  box(put, cx, hy, cz + 3, cx, hy + 1, cz + 3, 0); put(cx - 2, hy + 2, cz + 3, B.WINDOW); put(cx + 2, hy + 2, cz + 3, B.WINDOW);
  for (let r = 0; r <= 4; r++) box(put, cx - 5, hy + 4 + r, cz - 4 + r, cx + 5, hy + 4 + r, cz + 4 - r, r === 4 ? B.SNOW_BLOCK : B.ROOF_SLATE);
  put(cx - 3, hy, cz - 2, B.BOOKSHELF); put(cx - 2, hy, cz - 2, B.BOOKSHELF); put(cx + 3, hy, cz - 2, B.CHEST); put(cx + 2, hy + 2, cz - 2, B.LANTERN); put(cx + 3, hy, cz + 1, B.BED); put(cx + 3, hy, cz, B.BED_HEAD);
  // the cherry tree: a dark trunk and a cloud of pink (red and white wool blossom)
  const tx = cx + 5, tz = cz - 5;
  for (let yy = 0; yy < 5; yy++) put(tx, hy + yy, tz, B.LOG);
  for (let dy = 3; dy <= 7; dy++) for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if (Math.hypot(dx, (dy - 5) * 1.3, dz) < 3.3 && !(dx === 0 && dz === 0 && dy < 5)) put(tx + dx, hy + dy, tz + dz, (dx * 3 + dy * 5 + dz * 7) % 3 ? B.WOOL_RED : B.TERRA_WHITE);
}
// Shipwright Isle: a long dry dock, two log cranes and the pier where the Sunny is moored.
function shipyard(put, y, cx, cz) {
  box(put, cx - 14, y, cz - 6, cx + 14, y + 10, cz + 14, 0);
  for (let yy = y - 4; yy < y; yy++) box(put, cx - 14, yy, cz - 6, cx + 14, yy, cz + 14, yy === y - 1 ? B.STONE_BRICK : B.STONE);
  box(put, cx - 10, y - 3, cz - 2, cx + 10, y - 1, cz + 6, B.WATER); hollow(put, cx - 11, y - 4, cz - 3, cx + 11, y - 1, cz + 7, B.STONE_BRICK);
  for (let x = cx - 8; x <= cx + 8; x += 4) { put(x, y - 3, cz + 2, B.LOG); } // the keel blocks
  for (const kx of [cx - 13, cx + 13]) { for (let yy = 0; yy < 10; yy++) put(kx, y + yy, cz + 2, B.LOG); for (let i = 1; i < 6; i++) put(kx + (kx < cx ? i : -i), y + 9, cz + 2, B.PLANKS); put(kx + (kx < cx ? 5 : -5), y + 8, cz + 2, B.FENCE); put(kx + (kx < cx ? 5 : -5), y + 7, cz + 2, B.CHEST); }
  // the workshop
  hollow(put, cx - 6, y, cz + 9, cx + 6, y + 4, cz + 14, B.PLANKS); box(put, cx - 7, y + 5, cz + 8, cx + 7, y + 5, cz + 15, B.ROOF_RED); box(put, cx, y, cz + 9, cx, y + 1, cz + 9, 0);
  for (let x = cx - 5; x <= cx + 5; x += 2) put(x, y, cz + 13, x % 4 ? B.CRAFTING_TABLE : B.FURNACE);
}
// Skull Rock: a cliff face carved like a skull, glowing eyes, and a cove inside where Captain Krake waits.
function skull(put, y, cx, cz) {
  const fz = cz - 4;
  for (let dy = 0; dy < 16; dy++) for (let dx = -10; dx <= 10; dx++) {
    const r = Math.hypot(dx / 10, (dy - 9) / 8); if (dy > 4 && r > 1) continue; if (dy <= 4 && Math.abs(dx) > 6) continue;
    for (let dz = 0; dz < 8; dz++) put(cx + dx, y + dy, fz + dz, (dx * 7 + dy * 3 + dz) % 5 ? B.STONE : B.COBBLE);
  }
  for (const ex of [-5, 5]) for (let dy = 8; dy <= 11; dy++) for (let dx = -2; dx <= 1; dx++) { put(cx + ex + dx, y + dy, fz, B.WOOL_BLACK); if (dy === 9 && dx >= -1 && dx <= 0) put(cx + ex + dx, y + dy, fz, B.GLOW); }
  for (let dy = 5; dy <= 7; dy++) put(cx, y + dy, fz, B.WOOL_BLACK);
  for (let dx = -5; dx <= 5; dx++) { put(cx + dx, y + 3, fz, dx % 2 ? B.TERRA_WHITE : B.WOOL_BLACK); put(cx + dx, y + 4, fz, B.TERRA_WHITE); }
  box(put, cx - 3, y, fz, cx + 3, y + 2, fz + 7, 0); // the mouth is the way in
  // the cove behind: a flat arena with the captain's treasure
  box(put, cx - 12, y - 1, cz + 4, cx + 12, y - 1, cz + 22, B.COBBLE); box(put, cx - 12, y, cz + 4, cx + 12, y + 8, cz + 22, 0);
  for (const [x, z] of [[cx - 2, cz + 20], [cx, cz + 21], [cx + 2, cz + 20]]) { put(x, y, z, B.CHEST); put(x, y + 1, z, B.GOLD_BLOCK); }
  for (const [x, z] of [[cx - 10, cz + 6], [cx + 10, cz + 6], [cx - 10, cz + 20], [cx + 10, cz + 20]]) { put(x, y, z, B.FENCE); put(x, y + 1, z, B.TORCH); }
}
const BUILT = [
  { x0: -12, z0: -30, x1: 4, z1: -16, draw: (put, w) => windmill(put, base(w, -4, -22), -4, -22) },
  { x0: 8, z0: -16, x1: 22, z1: -6, draw: (put, w) => tavern(put, base(w, 14, -11), 9, -15) },
  { x0: -24, z0: -8, x1: -14, z1: 4, draw: (put, w) => cottage(put, base(w, -19, -2), -22, -6, 7, 8, 'e', B.ROOF_RED) },
  { x0: -16, z0: 22, x1: -4, z1: 32, draw: (put, w) => cottage(put, base(w, -11, 26), -15, 23, 8, 7, 'n', B.ROOF_SLATE) },
  { x0: 8, z0: 22, x1: 18, z1: 32, draw: (put, w) => cottage(put, base(w, 12, 26), 9, 23, 7, 7, 'n', B.ROOF_RED, B.TERRA_WHITE) },
  { x0: 36, z0: 8, x1: 70, z1: 10, draw: put => pier(put, 38, 8, 68, 10) },
  { x0: -188, z0: 42, x1: -152, z1: 78, draw: (put, w) => fort(put, base(w, -170, 60), -170, 60) },
  { x0: -138, z0: 58, x1: -106, z1: 62, draw: put => pier(put, -136, 58, -108, 62) },
  { x0: 128, z0: -100, x1: 172, z1: -60, draw: put => baratie(put, 150, -80) },
  { x0: 62, z0: 192, x1: 80, z1: 208, draw: (put, w) => cabin(put, w, 70, 200) },
  { x0: -126, z0: -178, x1: -94, z1: -154, draw: (put, w) => shipyard(put, base(w, -110, -170), -110, -170) },
  { x0: -118, z0: -156, x1: -100, z1: -128, draw: put => pier(put, -116, -152, -104, -130) },
  { x0: 236, z0: 140, x1: 264, z1: 176, draw: (put, w) => skull(put, base(w, 250, 160), 250, 150) },
  { x0: 222, z0: 128, x1: 244, z1: 134, draw: put => pier(put, 222, 130, 242, 132) },
];
// Paths and plazas stay free of trees.
function nearBuilt(x, z) { for (const b of BUILT) if (x >= b.x0 - 2 && x <= b.x1 + 2 && z >= b.z0 - 2 && z <= b.z1 + 2) return true; return Math.hypot(x - 2, z - 11) < 7; }
export { ss as _ss };
