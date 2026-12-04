// Space! The sky has no ceiling: fly high enough and you leave Earth. Out there: stars, planets you can
// land on (the Moon and red Rubra), a gas giant, UFOs, and a lot of very relaxed aliens.
import * as THREE from '../vendor/three.module.min.js';
import { B } from './blocks.js';
import { IT } from './items.js';
import { hash3 } from './noise.js';

const CS = 16, H = 80, SEA = 28;
const ss = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };

// ---------- the solar system (space coordinates; you enter space at the origin, Earth is "below") ----------
export const PLANETS = {
  earth: { name: 'Earth', c: new THREE.Vector3(0, -1500, 0), r: 1400, land: true },
  moon: { name: 'The Moon', c: new THREE.Vector3(2600, 900, -3200), r: 160, land: true },
  rubra: { name: 'Rubra', c: new THREE.Vector3(-5200, 2400, 3800), r: 260, land: true },
  velorum: { name: 'Velorum (gas giant)', c: new THREE.Vector3(9000, 4200, 9500), r: 900, land: false },
};
export const SPACE_Y = H + 60; // fly above this on a planet to leave it
export const GRAVITY = { earth: 1, moon: 0.3, rubra: 0.62, space: 0 };
export const DIM_NAMES = { earth: 'Earth', space: 'Space', moon: 'The Moon', rubra: 'Rubra' };

// ---------- Zorp's crash site on Earth ----------
const crashCache = new Map();
export function alienPos(seed, world) {
  if (crashCache.has(seed)) return crashCache.get(seed);
  const a0 = hash3(5, 5, 5, seed) * Math.PI * 2;
  let best = null;
  for (let k = 0; k < 24; k++) {
    const a = a0 + k * 0.5, d = 150 + (k % 3) * 25;
    const x = Math.round(Math.cos(a) * d), z = Math.round(Math.sin(a) * d);
    if (!world) { best = { x, z }; break; }
    const h = world.heightAt(x, z);
    if (h > SEA + 2 && h < 52) { best = { x, z }; break; }
    if (!best) best = { x, z };
  }
  if (world) crashCache.set(seed, best);
  return best;
}
// The crash site is laid out in its own frame (ship flying +lx, skid trench behind it toward -lx, Zorp's lounge
// off to +lz), turned to whichever of the four directions keeps the trench on dry ground.
const frameCache = new Map();
function crashFrame(world) {
  const c = alienPos(world.seed, world);
  if (frameCache.has(world.seed)) return frameCache.get(world.seed);
  const rot = (k, a, b) => k === 0 ? [a, b] : k === 1 ? [-b, a] : k === 2 ? [-a, -b] : [b, -a];
  const base = Math.max(SEA + 2, world.heightAt(c.x, c.z));
  let best = 0, bestS = -1e9;
  for (let k = 0; k < 4; k++) {
    let s = 0;
    for (let t = 12; t <= 44; t += 4) { const [X, Z] = rot(k, -t, 0), h = world.heightAt(c.x + X, c.z + Z); s += (h > SEA + 1 ? 1 : -2) - Math.abs(h - base) * 0.08; }
    const [LX, LZ] = rot(k, 3, 22), hl = world.heightAt(c.x + LX, c.z + LZ); s += hl > SEA + 1 ? 2 : -4;
    if (s > bestS) { bestS = s; best = k; }
  }
  const k = best;
  const f = {
    c, base, k,
    W: (a, b) => { const [X, Z] = rot(k, a, b); return [c.x + X, c.z + Z]; }, // local -> world
    L: (x, z) => rot((4 - k) % 4, x - c.x, z - c.z), // world -> local
  };
  frameCache.set(world.seed, f);
  return f;
}
const REACH = 46;
export function nearCrash(world, x, z) {
  const c = alienPos(world.seed, world);
  return Math.abs(x - c.x) < REACH + 2 && Math.abs(z - c.z) < REACH + 2;
}

function chunkPut(cx, cz, data) {
  const ox = cx * CS, oz = cz * CS;
  return (x, y, z, id) => {
    x -= ox; z -= oz;
    if (x < 0 || z < 0 || x >= CS || z >= CS || y < 1 || y >= H) return;
    data[(y * CS + z) * CS + x] = id;
  };
}
function chunkGet(cx, cz, data) {
  const ox = cx * CS, oz = cz * CS;
  return (x, y, z) => { x -= ox; z -= oz; if (x < 0 || z < 0 || x >= CS || z >= CS || y < 0 || y >= H) return 0; return data[(y * CS + z) * CS + x]; };
}

// Zorp's crash: a long skid trench ploughed through the ground, an impact crater with a raised dirt rim and an
// ash-grey scorched bowl, and his saucer jammed into it at a steep angle: a lens-shaped hull with running lights,
// portholes, a glass cockpit dome, a glowing drive core underneath and a torn-open breach into the cabin
// (pilot seat, console, cracked reactor, bunks). Pieces that tore off lie along the trench.
// Up on the rise beside it, his lounge: a salvaged-panel canopy, a couch facing the wreck, rug, speakers,
// lava lamp, cooler, a satellite dish and a crystal fire pit.
export function stampCrash(world, cx, cz, data) {
  const c = alienPos(world.seed, world);
  const ox = cx * CS, oz = cz * CS;
  if (c.x + REACH < ox || c.x - REACH > ox + CS - 1 || c.z + REACH < oz || c.z - REACH > oz + CS - 1) return;
  const put0 = chunkPut(cx, cz, data), get = chunkGet(cx, cz, data), s = world.seed;
  const F = crashFrame(world), base = F.base;
  const R = (x, y, z) => hash3(x, y + 900, z, s);
  const hAt = (a, b) => { const [x, z] = F.W(a, b); return world.heightAt(x, z); };
  const P = (a, y, b, id) => { const [x, z] = F.W(a, b); put0(x, y, z, id); }; // put in local coords
  // Ground shape at a local column (null = untouched).
  const surf = (a, b) => {
    const g = hAt(a, b), r = Math.hypot(a / 1.2, b), w = 1.6 + Math.max(0, a + 42) * 0.05;
    if (r <= 12) return { top: base - Math.round((1 - (r / 12) ** 2) * 3), mat: r < 7.5 ? B.GRAVEL : B.DIRT };
    if (a < -8 && a >= -42 && Math.abs(b) <= w) return { top: Math.min(g, base) - (Math.abs(b) < w - 1 ? 2 : 1), mat: Math.abs(b) < 1 ? B.GRAVEL : B.DIRT };
    if (r <= 15) { const f = (r - 12) / 3; return { top: Math.round(base * (1 - f) + Math.max(g, base - 2) * f) + (r < 14 ? 1 : 0), mat: B.DIRT }; }
    if (a < -8 && a >= -42 && Math.abs(b) <= w + 2) return { top: g + 1, mat: B.DIRT };
    return null;
  };
  for (let z = oz; z < oz + CS; z++) for (let x = ox; x < ox + CS; x++) {
    const [a, b] = F.L(x, z), sf = surf(a, b); if (!sf) continue;
    const g = world.heightAt(x, z);
    for (let y = H - 1; y > sf.top; y--) if (get(x, y, z) !== B.WATER || y > SEA) put0(x, y, z, 0);
    for (let y = Math.min(g, sf.top) - 2; y < sf.top; y++) if (!get(x, y, z) || y > g) put0(x, y, z, B.DIRT);
    put0(x, sf.top, z, sf.mat);
  }
  const ground = (a, b) => { const sf = surf(a, b); return sf ? sf.top : hAt(a, b); };
  // A torn-off tail fin stuck upright in the trench, and an engine pod further back where it first hit.
  { const g = ground(-20, 0); for (let i = 0; i < 4; i++) for (let k = 0; k <= 3 - i; k++) P(-21 + i, g + 1 + k, 0, B.ALIEN_METAL); P(-21, g + 4, 0, B.CRYSTAL); }
  { const g = ground(-31, -1);
    for (let i = 0; i < 4; i++) for (const [bb, e] of [[-1, 0], [0, 0], [-1, 1], [0, 1]]) P(-32 + i, g + 1 + e, bb, i === 3 ? B.CRYSTAL : B.ALIEN_METAL); }
  // ---- the saucer ----
  // Modelled as a lens-shaped hull in its own frame (u = nose, v = up, w = side), pitched nose-down into the
  // crater and rolled a little, then voxelised, so it sits at a real crash angle instead of as a flat disc.
  const su = 1, yc = base + 1, bAng = 1.75; // the breach faces the lounge (+lz)
  const th = 0.72, ph = 0.12, cT = Math.cos(th), sT = Math.sin(th), cP = Math.cos(ph), sP = Math.sin(ph);
  const toLocal = (X, Y, Z) => { const y1 = Y * cP - Z * sP, z1 = Y * sP + Z * cP; return [X * cT - y1 * sT, X * sT + y1 * cT, z1]; };
  const toShip = (u, v, w) => { const X = u * cT + v * sT, y1 = -u * sT + v * cT; return [Math.round(X), Math.round(y1 * cP + w * sP), Math.round(-y1 * sP + w * cP)]; };
  const top = rr => rr > 8 ? 0.6 : rr > 2.8 ? 0.6 + (8 - rr) * 0.65 : 4 + Math.sqrt(2.8 * 2.8 - rr * rr) * 0.9;
  const bot = rr => Math.max(-2.4, -0.6 - Math.max(0, 7 - rr) * 0.3);
  const hull = (u, v, w, x, z) => {
    const rr = Math.hypot(u, w); if (rr > 9.6) return -1;
    const ht = top(rr); if (v > ht || v < bot(rr)) return -1;
    const ang = Math.atan2(w, u); let da = Math.abs(ang - bAng); if (da > Math.PI) da = Math.PI * 2 - da;
    if (rr > 3.6 && v > 0.4 && da < 0.6 - R(x, 2, z) * 0.3) return 0; // torn open
    if (rr < 6.6 && v > 0.4 && v < ht - 1.1) return 0; // the cabin
    const seg = Math.round((ang + Math.PI) / (Math.PI * 2) * 18);
    if (rr < 2.8 && v > 3.0) return B.GLASS; // cockpit dome
    if (rr > 8.7 && v > -0.7 && v < 0.7) return seg % 3 === 0 ? B.CRYSTAL : B.ALIEN_METAL; // running lights
    if (rr > 5.8 && rr < 7.0 && v > 0.9 && v < 1.9 && seg % 2 === 0) return B.GLASS; // portholes
    if (rr < 1.7 && v < -1.2) return B.CRYSTAL; // drive core
    return B.ALIEN_METAL;
  };
  for (let z = oz; z < oz + CS; z++) for (let x = ox; x < ox + CS; x++) {
    const [a, b] = F.L(x, z), X = a - su, Z = b; if (Math.abs(X) > 11 || Math.abs(Z) > 11) continue;
    for (let Y = -10; Y <= 12; Y++) {
      const [u, v, w] = toLocal(X, Y, Z), id = hull(u, v, w, x, z);
      if (id > 0) put0(x, yc + Y, z, id);
      else if (id === 0 && yc + Y > base - 4) put0(x, yc + Y, z, 0);
    }
  }
  const LP = (u, v, w, id) => { const [X, Y, Z] = toShip(u, v, w); P(su + X, yc + Y, Z, id); };
  // Cabin: control console and pilot seat at the nose, the cracked reactor, bunks, a salvage chest.
  for (let w = -2; w <= 2; w++) { LP(5, 1, w, B.ALIEN_METAL); if (w) LP(5, 2, w, B.CRYSTAL); }
  LP(3, 1, 0, B.WOOL_BLACK); LP(2, 1, 0, B.WOOL_BLACK); LP(2, 2, 0, B.WOOL_BLACK);
  LP(-2, 1, 0, B.ALIEN_METAL); LP(-2, 2, 0, B.CRYSTAL); LP(-2, 3, 0, B.GLASS);
  for (const w of [-3, -4]) { LP(-4, 1, w, B.WOOL_GREEN); LP(-5, 1, w, B.WOOL_GREEN); }
  LP(-1, 1, -5, B.CHEST); LP(1, 2, -5, B.LANTERN); LP(-5, 3, -2, B.WEB);
  LP(-1, 6.6, 0, B.FENCE); LP(-1.6, 7.6, 0, B.FENCE); LP(-2.2, 8.6, 0, B.CRYSTAL); // bent antenna, still blinking
  // Landing legs: struts straight down to the crater floor from the raised side; one snapped off.
  [[-5, 3.5], [-5, -3.5], [1, -6]].forEach(([u, w], i) => {
    const [X, Y, Z] = toShip(u, -1.6, w), a = su + X, floor = ground(a, Z);
    if (i === 2) { P(a, yc + Y - 1, Z, B.FENCE); P(a + 1, floor + 1, Z - 1, B.ALIEN_METAL); P(a + 2, floor + 1, Z - 1, B.FENCE); return; }
    for (let y = yc + Y - 1; y > floor; y--) P(a, y, Z, y === floor + 1 ? B.ALIEN_METAL : B.FENCE);
  });
  // Hull plates ripped off in the breach, lying in the crater toward the lounge.
  for (const [a, b] of [[-1, 9], [0, 9], [2, 10], [-3, 10]]) P(a, ground(a, b) + 1, b, B.ALIEN_METAL);
  // ---- Zorp's lounge ----
  const LX = 3, LZ = 22, gL = Math.max(SEA + 1, hAt(LX, LZ));
  const Q = (dx, y, dz, id) => P(LX + dx, y, LZ + dz, id);
  const hQ = (dx, dz) => hAt(LX + dx, LZ + dz);
  for (let dz = -5; dz <= 5; dz++) for (let dx = -7; dx <= 7; dx++) {
    for (let y = gL + 1; y <= gL + 8; y++) Q(dx, y, dz, 0);
    if (Math.abs(dx) > 6 || Math.abs(dz) > 4) continue;
    for (let y = hQ(dx, dz); y < gL; y++) Q(dx, y, dz, B.DIRT);
    const edge = Math.abs(dx) === 6 || Math.abs(dz) === 4, rug = Math.abs(dx) <= 2 && Math.abs(dz) <= 1;
    Q(dx, gL, dz, rug ? (Math.abs(dx) === 2 || Math.abs(dz) === 1 ? B.WOOL_WHITE : B.WOOL_BLUE) : edge ? B.PLANKS : B.ALIEN_METAL);
  }
  // Canopy: a salvaged hull panel on fence posts, sloping back, with crystal string lights along the front.
  for (const dx of [-6, 6]) { for (let y = gL + 1; y <= gL + 3; y++) Q(dx, y, -4, B.FENCE); for (let y = gL + 1; y <= gL + 4; y++) Q(dx, y, 4, B.FENCE); }
  for (let dz = -4; dz <= 4; dz++) for (let dx = -6; dx <= 6; dx++) Q(dx, gL + 4 + (dz >= 1 ? 1 : 0), dz, dz === -4 && dx % 3 === 0 ? B.CRYSTAL : B.ALIEN_METAL);
  for (const dx of [-3, 3]) Q(dx, gL + 3, -3, B.LANTERN);
  // Couch facing the wreck, coffee table, cooler, lava lamp and speakers.
  for (let dx = -2; dx <= 2; dx++) { Q(dx, gL + 1, 2, B.WOOL_GREEN); Q(dx, gL + 1, 3, B.WOOL_GREEN); Q(dx, gL + 2, 3, B.WOOL_GREEN); }
  for (const dx of [-3, 3]) { Q(dx, gL + 1, 2, B.ALIEN_METAL); Q(dx, gL + 1, 3, B.ALIEN_METAL); }
  Q(0, gL + 1, -1, B.ALIEN_METAL); Q(0, gL + 2, -1, B.LANTERN);
  Q(4, gL + 1, 3, B.CHEST);
  Q(-4, gL + 1, 3, B.FENCE); Q(-4, gL + 2, 3, B.CRYSTAL);
  for (const dx of [-5, 5]) { Q(dx, gL + 1, -2, B.WOOL_BLACK); Q(dx, gL + 2, -2, B.WOOL_BLACK); Q(dx, gL + 3, -2, B.GLOW); }
  // Satellite dish behind the lounge, tuned to the stars.
  { const g = hQ(-9, 3); for (let y = g + 1; y <= g + 3; y++) Q(-9, y, 3, B.FENCE);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) Q(-9 + a, g + 4 + (b > 0 ? 1 : 0), 3 + b, B.ALIEN_METAL);
    Q(-9, g + 5, 2, B.FENCE); Q(-9, g + 6, 2, B.CRYSTAL); }
  // Crystal fire pit with log benches.
  { const g = hQ(10, 0);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { for (let y = g + 1; y <= g + 4; y++) Q(10 + a, y, b, 0); Q(10 + a, g + 1, b, a || b ? B.COBBLE : B.CRYSTAL); }
    for (const b of [-3, 3]) for (let a = -1; a <= 1; a++) { for (let y = g + 1; y <= g + 3; y++) Q(10 + a, y, b, 0); Q(10 + a, Math.max(g, hQ(10 + a, b)) + 1, b, B.LOG); } }
}

/** Where Zorp hangs out: in front of the couch in his lounge. */
function zorpSpot(world) { const F = crashFrame(world), [x, z] = F.W(3, 23); return { x, z }; }

// ---------- planet terrain ----------
const CRATER_CELL = 44;
function craterAt(world, x, z) {
  let d = 0;
  const gx = Math.floor(x / CRATER_CELL), gz = Math.floor(z / CRATER_CELL), s = world.seed;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = gx + i, cz = gz + j;
    if (hash3(cx, 60, cz, s) > 0.75) continue;
    const px = (cx + 0.2 + hash3(cx, 61, cz, s) * 0.6) * CRATER_CELL, pz = (cz + 0.2 + hash3(cx, 62, cz, s) * 0.6) * CRATER_CELL;
    const R = 6 + hash3(cx, 63, cz, s) * 13, r = Math.hypot(x - px, z - pz) / R;
    if (r < 1) d -= (1 - r * r) * R * 0.45; else if (r < 1.45) d += Math.sin((r - 1) / 0.45 * Math.PI) * R * 0.12;
  }
  return d;
}
export function planetHeight(world, x, z) {
  const n = world.n1, dim = world.dim;
  let h;
  if (dim === 'moon') h = 34 + n.n2(x / 160, z / 160) * 7 + n.n2(x / 40, z / 40) * 2 + craterAt(world, x, z);
  else { // rubra: dunes, plus stepped red mesas
    h = 33 + n.n2(x / 200, z / 200) * 5 + Math.abs(n.n2(x / 26, z / 26)) * 2;
    const m = world.n2.n2(x / 120, z / 120);
    if (m > 0.25) { const top = 44 + Math.floor(n.n2(x / 60, z / 60) * 3) * 3; h += (top - h) * ss(0.25, 0.4, m); }
    h += craterAt(world, x, z) * 0.4;
  }
  // flatten the alien base area
  const r = Math.hypot(x, z), k = ss(16, 30, r);
  h = 34 * (1 - k) + h * k;
  return Math.max(4, Math.min(H - 8, Math.floor(h)));
}

export function generatePlanet(world, cx, cz) {
  const data = new Uint8Array(CS * CS * H);
  if (world.dim === 'space') return data;
  const ox = cx * CS, oz = cz * CS, s = world.seed, moon = world.dim === 'moon';
  const top = moon ? B.MOON_DUST : B.MARS_SAND, rock = moon ? B.MOON_ROCK : B.MARS_ROCK;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z, h = planetHeight(world, wx, wz);
    for (let y = 0; y <= h; y++) {
      let id = y === 0 ? B.BEDROCK : y >= h - (moon ? 1 : 2) ? top : rock;
      if (id === rock) {
        const r = hash3(wx, y, wz, s);
        if (r < 0.006) id = B.CRYSTAL; else if (r < 0.016) id = B.IRON; else if (r < 0.02) id = moon ? B.DIAMOND_ORE : B.GOLD_ORE; else if (r < 0.03 && !moon) id = B.COAL;
      }
      data[(y * CS + z) * CS + x] = id;
    }
    // Crystal clusters poke out of crater floors; alien debris lies around.
    const r = hash3(wx, 70, wz, s);
    if (Math.hypot(wx, wz) > 24) {
      if (r < (moon ? 0.006 : 0.003) && craterAt(world, wx, wz) < -1.5) { const n = 1 + Math.floor(hash3(wx, 71, wz, s) * 3); for (let i = 1; i <= n; i++) data[((h + i) * CS + z) * CS + x] = B.CRYSTAL; }
      else if (r > 0.9993) { data[((h + 1) * CS + z) * CS + x] = B.ALIEN_METAL; }
    }
  }
  stampBase(world, cx, cz, data);
  return data;
}

// The alien lounge at (0,0) of each planet: a glass dome over a metal floor, couches, crystal lamps, a bar.
function stampBase(world, cx, cz, data) {
  const ox = cx * CS, oz = cz * CS, R = 10;
  if (ox > R + 2 || ox + CS < -R - 2 || oz > R + 2 || oz + CS < -R - 2) return;
  const put = chunkPut(cx, cz, data), moon = world.dim === 'moon', fy = 34;
  const couch = moon ? B.WOOL_BLUE : B.WOOL_RED, accent = moon ? B.CRYSTAL : B.GLOW;
  for (let dz = -R - 1; dz <= R + 1; dz++) for (let dx = -R - 1; dx <= R + 1; dx++) {
    const r = Math.hypot(dx, dz);
    if (r > R + 0.5) continue;
    for (let y = fy - 2; y <= fy; y++) put(dx, y, dz, B.ALIEN_METAL);
    if (r > R - 1.5 && r <= R + 0.5 && ((dx * 3 + dz * 7) & 3) === 0) put(dx, fy, dz, accent);
    for (let y = fy + 1; y < fy + R + 2; y++) {
      const d = Math.hypot(r, (y - fy) * 1.15);
      const shell = d > R - 0.6 && d <= R + 0.5;
      const door = Math.abs(dx) <= 1 && dz > 0 && y <= fy + 3;
      put(dx, y, dz, shell && !door ? (y === fy + 1 ? B.ALIEN_METAL : B.GLASS) : 0);
    }
  }
  // furniture
  for (let i = -2; i <= 2; i++) { put(i, fy + 1, -6, couch); put(-6, fy + 1, i, couch); }
  for (let i = -1; i <= 1; i++) put(i, fy + 1, -7, B.ALIEN_METAL);
  for (let i = -2; i <= 2; i++) put(5, fy + 1, i - 2, B.ALIEN_METAL);
  put(5, fy + 2, -4, B.LANTERN); put(-3, fy + 1, -3, B.CRYSTAL); put(3, fy + 1, 3, B.CRYSTAL); put(-4, fy + 1, 4, B.GLOW);
  put(0, fy + 1, 0, B.ALIEN_METAL); put(0, fy + 2, 0, moon ? B.CRYSTAL : B.GLOW);
}
export function planetSpawn() { return { x: 0.5, y: 36, z: 13.5 }; }

// ---------- the aliens ----------
// Everybody up here is chill. Each has a name, a vibe, some things to say, and maybe a trade.
export const ALIENS = {
  zorp: { name: 'Zorp', title: 'Crashed pilot', col: 0 },
  blorp: { name: 'Blorp', title: 'DJ of the Moon', col: 1, dim: 'moon', at: [-3, -4],
    hi: ['*nodding to a beat you cannot hear* Ayyy, a new face! Welcome to the Moon Lounge, demon!', 'You hear that bassline? That\'s the moon, baby. The moon is the bassline.'],
    talk: [['What\'s this place?', 'The Moon Lounge! Best spot in the system. Low gravity, no rent, and the view of your planet is unreal. Look up! That blue thing is home.'],
      ['How do you know Zorp?', 'ZORP?! He\'s alive?! Man, he went for snacks like three moons ago. Tell him the lounge misses him. And he owes me twelve Moon Cheese.'],
      ['Any tips for a space rookie?', 'Jump. Seriously, just jump around. Gravity\'s a third of what you\'re used to. Also, the crystals in the craters? Pretty AND useful.']] },
  quixx: { name: 'Quixx', title: 'Trader (chill prices)', col: 3, dim: 'moon', at: [4, -2],
    hi: ['Welcome, welcome! Quixx\'s Cosmic Goods. Everything\'s negotiable except the prices.', 'A customer! Or a friend. Same thing up here, really.'],
    talk: [['What do you sell?', 'Rocket Fuel, mostly. Everybody needs fuel. Bring me Crystals or Moon Cheese and we\'ll work something out.']],
    trades: [{ give: [IT.ROCKET_FUEL, 4], cost: [B.CRYSTAL, 1] }, { give: [IT.SPACE_SNACK, 3], cost: [IT.MOON_CHEESE, 2] }, { give: [IT.DIAMOND, 1], cost: [B.CRYSTAL, 3] }] },
  nebby: { name: 'Nebby', title: 'Stargazer', col: 2, dim: 'moon', at: [-6, 3],
    hi: ['Shhh... I\'m counting the stars. 4,000,812... 4,000,813...', 'Oh, hello. Did you know you\'re made of stardust? Well, star-blocks.'],
    talk: [['What\'s out there?', 'Rubra, the red one, the other way from here. Velorum, the giant with the ring, but you can\'t land on it, it\'s all gas. Believe me. I tried.'],
      ['Why is everyone so chill?', 'No bills. No Shades. No gravity to speak of. And honestly? We decided to be. That\'s the whole secret, demon.']] },
  glorbo: { name: 'Glorbo', title: 'Lounge bouncer', col: 4, dim: 'moon', at: [2, 8],
    hi: ['Name\'s Glorbo. I keep the vibes safe. Your vibes are... *squints* ...approved.', 'Easy there, cube-friend. No running in the lounge. Hopping is fine.'],
    talk: [['Is there a dress code?', 'Shoes optional. Antennae optional. Bad vibes? Not optional. Leave \'em outside.']],
    lift: true },
  vexa: { name: 'Vexa', title: 'Sunset painter', col: 3, dim: 'rubra', at: [-3, -4],
    hi: ['Oh, perfect timing! The sunset on Rubra lasts six hours. I\'m painting all of it.', 'Welcome to Rubra! Red sand, red rocks, red everything. I\'m obsessed.'],
    talk: [['Why is everything red?', 'Iron dust! The whole planet\'s rusty. Same stuff you smelt into ingots back home. Dig a bit and you\'ll find it.'],
      ['Can I see your painting?', '*turns the canvas* ...it\'s a red square. I know. I KNOW. But look how red it is.']] },
  krel: { name: 'Krel', title: 'UFO mechanic', col: 0, dim: 'rubra', at: [4, -1],
    hi: ['*wrench noises* Hold on. Hold on. ...Okay. Hi. What\'s broken?', 'Krel\'s Saucer Repair. If it flies, I fix it. If it doesn\'t fly, I also fix it.'],
    talk: [['Zorp crashed on Earth.', 'AGAIN? That\'s his fourth saucer this year. He flies with his eyes closed "to feel the cosmos." Bring him a Crystal for the core, he\'ll be fine.']],
    trades: [{ give: [IT.ROCKET_FUEL, 6], cost: [IT.IRON_INGOT, 3] }, { give: [IT.GOLDEN_APPLE, 1], cost: [IT.GOLD_INGOT, 4] }] },
  mumu: { name: 'Mumu', title: 'Very small alien', col: 1, dim: 'rubra', at: [-6, 3],
    hi: ['blip!', 'blip blip! :)'],
    talk: [['Hello little guy!', 'BLIP! *hands you a pebble* ...blip.'], ['What are you?', 'blip. (Mumu is 400 years old.)']],
    lift: true },
};
export const ALIEN_COLORS = [['#7ee07a', '#5ab856'], ['#b48cff', '#8a64d8'], ['#6ad0ff', '#45a0d0'], ['#ffb36a', '#d88a40'], ['#ff8ad0', '#d060a8']];

export function alienSpots(dim, world, pl) {
  const out = [];
  if (dim === 'earth') {
    const c = alienPos(world.seed, world);
    for (const p of pl) if (Math.hypot(p.x - c.x, p.z - c.z) < 90) { const lo = zorpSpot(world); out.push({ type: 'alien', vid: 'zorp', woolIdx: 0, x: lo.x, z: lo.z }); break; }
  } else for (const [vid, a] of Object.entries(ALIENS)) if (a.dim === dim) out.push({ type: 'alien', vid, woolIdx: a.col, x: a.at[0], y: 34, z: a.at[1] });
  return out;
}
export function alienProfile(m) { const a = ALIENS[m.vid] || ALIENS.zorp; return { name: a.name, title: a.title, trait: 'alien', h: 0 }; }

// Zorp's conversation. The first thing he says is always the same.
export function alienTree(m, pr, T, ctx) {
  const st = T.state.flags, pick = a => a[Math.floor(Math.random() * a.length)];
  if (m.vid !== 'zorp') return chillAlien(m, T, ctx);
  const firstTime = !st.zorpMet; st.zorpMet = true;
  const hub = text => ({ text, opts: [
    { label: 'whats the word?', go: () => ({ text: pick(['*long exhale* ...the word is CHILL, my demon. The word is always chill. You\'re lookin\' real tense for a cube person.', '*blows a smoke ring shaped like a little saucer* The word? The word is "vibes." Write it down.', 'The word is that your sky is way bigger than you think, demon. *winks with both eyes*']),
      opts: [{ label: 'who are you?', go: () => who() }, { label: 'uh... are you an alien?', go: () => alien() }, { label: 'what is that you\'re smoking?', go: () => herb() }] }) },
    ...(st.zorpSpace ? [{ label: 'how do i get to space again?', go: () => how() }] : [{ label: 'uh... are you an alien?', go: () => alien() }]),
    { label: st.zorpFix === 'done' ? 'how\'s the saucer?' : 'can you fix your saucer?', go: () => saucer() },
    { label: 'why do you call me demon?', go: () => ({ text: 'On my planet "demon" means like... homie. Bestie. Light of my life. Down here it means something else? ...Huh. *takes a puff* I\'m keepin\' it.', opts: [{ label: 'fair enough', go: () => hub('*nods slowly* So... whats the word, my demon.') }] }) },
    { label: 'later, Zorp', go: () => { ctx.say(m, pick(['Stay chill, demon. ✌', 'Later, demon. Look up sometime.', '*salutes with the joint* Peace.'])); return null; } },
  ] });
  const who = () => ({ text: 'Name\'s Zorp. Zorp Blazeworth the Third. Pilot, philosopher, professional relaxer. That busted saucer over there? Yeah. Mine. Long story. Short story, actually: I was vibing and the ground came up real fast.',
    opts: [{ label: 'so you ARE an alien', go: () => alien() }, { label: 'where were you flying?', go: () => upWhere() }] });
  const alien = () => ({ text: 'Bro, I\'m green, I got an antenna, I crashed a flying saucer into your backyard. ...Yeah. Yeah, I\'m an alien. Don\'t trip though, there\'s a LOT of us up there.',
    opts: [{ label: 'up where?', go: () => upWhere() }, { label: 'a LOT of you?', go: () => upWhere() }] });
  const herb = () => ({ text: 'This? Moon herb. Grows by the crystals up on the Moon. Totally normal up there. Down here? ...I don\'t know your laws, demon, and I\'m choosing not to learn them.',
    opts: [{ label: 'wait. the MOON?', go: () => upWhere() }, { label: 'ok... anyway', go: () => hub('Anyway. *exhales* Whats the word, demon.') }] });
  const upWhere = () => ({ text: 'Up THERE, demon. *points the joint at the sky* Past the clouds. Space! The Moon\'s got a whole lounge, Blorp spins records up there. Rubra, the red one, got the best sunsets in the system. UFOs cruisin\' around. Everybody\'s chill up there.',
    opts: [{ label: 'i can go to space??', go: () => canGo() }, { label: 'nah you\'re high', go: () => ({ text: 'I mean... yeah. *takes a long puff* But I\'m also right. Both things can be true, demon.', opts: [{ label: 'ok but... i can go to space?', go: () => canGo() }] }) }] });
  const canGo = () => { st.zorpSpace = true; return { text: '*coughs* You... you didn\'t KNOW?? Oh my demon. Yeah! Your sky ain\'t got a ceiling. Just go UP. Keep goin\'. Past the clouds the sky goes black, the stars come out, and boom, you\'re out. The Moon\'s the big gray one. Can\'t miss it.',
    opts: [{ label: 'how do i fly up there?', go: () => how() }, { label: 'this is a lot', go: () => hub('*pats your shoulder* It\'s a lot. Breathe. ...Whats the word, demon.') }] }; };
  const how = () => {
    if (ctx.creative()) return { text: 'You already float around like a lil\' ghost! Double-tap jump to fly, then just hold jump and go up. Way up. Like, keep holding it. Sprint helps.', opts: [{ label: 'say less', go: () => { ctx.quest('Reach the Moon', 'Fly straight up past the clouds, then find the gray Moon.'); return hub('Go get \'em, demon. Say hi to Blorp for me.'); } }] };
    const first = !st.zorpFuel; st.zorpFuel = true;
    if (first) { ctx.give(IT.ROCKET_FUEL, 6); ctx.give(IT.STAR_CHART, 1); ctx.give(IT.SPACE_SNACK, 2); ctx.quest('Reach the Moon', 'Hold Rocket Fuel, jump, and keep holding jump. Go straight up!'); }
    return { text: (first ? 'Here. *hands you a bunch of stuff* Rocket Fuel, a star chart, and some snacks for the road. I\'m grounded anyway. Literally. ' : '') +
      'Hold the Rocket Fuel in your hand, jump, and HOLD jump. Whoosh. Each can lasts a few seconds. You can craft more: coal, iron, and that gloom dust the Shades drop. Up there, aim for the gray one. Quixx on the Moon sells fuel too.',
    opts: [{ label: 'thanks Zorp!', go: () => hub('Anytime, demon. *exhales a little cloud shaped like the Moon*') }] };
  };
  const saucer = () => {
    if (st.zorpFix === 'done') return { text: 'She purrs like a space cat now. I\'m gonna leave her here though. It\'s nice here. You\'re here.', opts: [{ label: 'aw', go: () => hub('Anyway. Whats the word, demon.') }] };
    if (ctx.count(B.CRYSTAL) > 0) return { text: 'Is that... a CRYSTAL? Demon. DEMON. That\'s exactly what the core needs.', opts: [{ label: 'here, take it', go: () => {
      ctx.take(B.CRYSTAL, 1); st.zorpFix = 'done'; ctx.give(IT.ROCKET_FUEL, 8); ctx.give(IT.GOLDEN_APPLE, 1); ctx.give(IT.MOON_CHEESE, 3); ctx.questDone();
      return { text: '*slots it in* ...*the saucer hums* YOOO. Here, take this, you earned it. Fuel, a golden apple, and Blorp\'s Moon Cheese. Don\'t tell Blorp.', opts: [{ label: 'nice!', go: () => hub('Whats the word, my demon. ...It\'s "grateful." The word is grateful.') }] };
    } }, { label: 'not yet', go: () => hub('No rush. Nothing\'s ever a rush.') }] };
    st.zorpFix = st.zorpFix || 'asked';
    return { text: 'Needs a Crystal for the core. They grow in the craters up on the Moon. Or, if you\'re fancy, you can craft one: a diamond with gloom dust on each side. Bring me one and I\'ll make it worth your while.', opts: [{ label: 'i\'ll find one', go: () => hub('*thumbs up* Whats the word, demon.') }] };
  };
  return hub(firstTime ? 'whats the word my demon' : pick(['whats the word my demon', 'whats the word my demon! *waves the joint* You came back!', 'whats the word my demon. *exhales* ...you look different. Taller? No. Same. It\'s the herb.']));
}

function chillAlien(m, T, ctx) {
  const a = ALIENS[m.vid], st = T.state.flags, pick = x => x[Math.floor(Math.random() * x.length)];
  const hub = text => ({ text, opts: [
    ...a.talk.map(([q, ans]) => ({ label: q, go: () => ({ text: ans, opts: [{ label: 'cool', go: () => hub(pick(['Anything else, demon?', 'Mhm. What else?', '*vibes*'])) }] }) })),
    ...(a.trades ? [{ label: 'Let\'s trade.', go: () => trade() }] : []),
    ...(a.lift ? [{ label: 'Can you give me a lift back to Earth?', go: () => ({ text: 'Sure thing, demon. Hop in the saucer. Hold on to something. Or don\'t, it\'s more fun.', opts: [{ label: 'Take me home', go: () => { ctx.goHome(); return null; } }, { label: 'Actually, I\'ll stay', go: () => hub('Good call. It\'s nice here.') }] }) }] : []),
    { label: 'Later!', go: () => { ctx.say(m, pick(['Stay chill!', 'Later, demon!', '✌'])); return null; } },
  ] });
  const trade = () => ({ text: 'Here\'s what I\'ve got:', opts: [
    ...a.trades.map(t => ({ label: `${t.give[1]} ${ctx.nameOf(t.give[0])} for ${t.cost[1]} ${ctx.nameOf(t.cost[0])}${ctx.count(t.cost[0]) >= t.cost[1] ? '' : ' (need more)'}`, go: () => {
      if (ctx.count(t.cost[0]) < t.cost[1]) return { text: pick(['Come back when you\'ve got the goods, demon. No stress.', 'Not enough, friend. But I believe in you.']), opts: [{ label: 'ok', go: () => trade() }] };
      ctx.take(t.cost[0], t.cost[1]); ctx.give(t.give[0], t.give[1]); ctx.questSound(true);
      return { text: pick(['Pleasure doing business!', 'Deal! Stay chill.', 'Ayyy, enjoy!']), opts: [{ label: 'trade more', go: () => trade() }, { label: 'done', go: () => hub('Anything else?') }] };
    } })),
    { label: 'Never mind', go: () => hub('No worries.') }] });
  const first = !st['met_' + m.vid]; st['met_' + m.vid] = true;
  return hub((first ? '' : '') + pick(a.hi));
}

// ---------- visuals: stars, planets, UFOs ----------
function planetTexture(kind) {
  const W = 128, Hh = 64, c = document.createElement('canvas'); c.width = W; c.height = Hh;
  const g = c.getContext('2d'), img = g.createImageData(W, Hh), d = img.data;
  const rnd = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const noise = (x, y, s) => { // value noise, wraps in x
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, w = 16;
    const a = rnd(xi % w, yi, s), b = rnd((xi + 1) % w, yi, s), cc = rnd(xi % w, yi + 1, s), dd = rnd((xi + 1) % w, yi + 1, s);
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return a + (b - a) * u + (cc - a) * v + (a - b - cc + dd) * u * v;
  };
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const n = noise(x / 8, y / 8, 1) * 0.6 + noise(x / 4, y / 4, 2) * 0.3 + noise(x / 2, y / 2, 3) * 0.1;
    let r, gg, b;
    const lat = Math.abs(y / Hh - 0.5) * 2;
    if (kind === 'earth') {
      if (lat > 0.86) { r = gg = b = 240; }
      else if (n > 0.55) { const dry = noise(x / 6, y / 6, 7); r = 70 + dry * 90; gg = 140 + dry * 30 - lat * 30; b = 60; }
      else { r = 30; gg = 80 + n * 60; b = 170 + n * 50; }
      const cl = noise(x / 5, y / 3, 9); if (cl > 0.62) { const k = Math.min(1, (cl - 0.62) * 4); r += (250 - r) * k; gg += (250 - gg) * k; b += (255 - b) * k; }
    } else if (kind === 'moon') { const v = 120 + n * 80; r = v; gg = v; b = v + 6; if (rnd(x, y, 4) > 0.985) { r = gg = b = 90; } }
    else if (kind === 'rubra') { r = 170 + n * 70; gg = 70 + n * 40; b = 40 + n * 20; }
    else { const band = Math.sin(y / Hh * 22 + noise(x / 10, y / 3, 5) * 3); r = 150 + band * 40; gg = 110 + band * 30; b = 190 + band * 40; }
    const i = (y * W + x) * 4; d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}
const PLANET_VS = `varying vec2 vUv; varying vec3 vN; varying vec3 vW; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const PLANET_FS = `uniform sampler2D map; uniform vec3 sunDir; uniform vec3 atmo; uniform float spin; varying vec2 vUv; varying vec3 vN; varying vec3 vW;
  void main(){ vec3 c = texture2D(map, vUv + vec2(spin, 0.0)).rgb; float l = max(dot(normalize(vN), sunDir), 0.0);
    vec3 v = normalize(cameraPosition - vW); float rim = pow(1.0 - max(dot(normalize(vN), v), 0.0), 3.0);
    vec3 col = c * (0.14 + 1.0 * l) + atmo * rim * (0.25 + l);
    gl_FragColor = vec4(col, 1.0); }`;

function makeSaucer() {
  const g = new THREE.Group();
  const metal = new THREE.MeshLambertMaterial({ color: 0xa8b4c4 }), dark = new THREE.MeshLambertMaterial({ color: 0x55606e });
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(5, 6, 1.2, 16), metal); g.add(disc);
  const bot = new THREE.Mesh(new THREE.CylinderGeometry(6, 3, 1.4, 16), dark); bot.position.y = -1.3; g.add(bot);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7affd0, transparent: true, opacity: 0.55 })); dome.position.y = 0.6; g.add(dome);
  const lights = [];
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2, l = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.4, 0.7), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    l.position.set(Math.cos(a) * 5.6, -0.2, Math.sin(a) * 5.6); g.add(l); lights.push(l);
  }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 7, 40, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0x9affc8, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  beam.position.y = -21; beam.visible = false; g.add(beam);
  g.userData = { lights, beam };
  return g;
}

export class SpaceView {
  constructor(scene) {
    this.scene = scene; this.t = 0;
    // Stars: a sphere of points that follows the camera (infinitely far away).
    const N = 3200, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
      pos[i * 3] = Math.cos(a) * r * 9000; pos[i * 3 + 1] = u * 9000; pos[i * 3 + 2] = Math.sin(a) * r * 9000;
      const k = Math.random(), b = 0.5 + Math.random() * 0.8;
      col[i * 3] = b * (k < 0.15 ? 1 : k < 0.3 ? 0.75 : 0.95); col[i * 3 + 1] = b * (k < 0.15 ? 0.8 : 0.9); col[i * 3 + 2] = b * (k < 0.15 ? 0.6 : k < 0.3 ? 1.2 : 1);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.starMat = new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false });
    this.stars = new THREE.Points(sg, this.starMat); this.stars.frustumCulled = false; this.stars.renderOrder = -2; scene.add(this.stars);
    // Space dust near the camera so you can feel your speed.
    const D = 300, dp = new Float32Array(D * 3); for (let i = 0; i < D * 3; i++) dp[i] = (Math.random() - 0.5) * 120;
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.25, color: 0xb0c0ff, fog: false, transparent: true, opacity: 0.6, depthWrite: false })); this.dust.frustumCulled = false; scene.add(this.dust);
    // Planets.
    this.sunDir = new THREE.Vector3(-0.5, 0.55, 0.7).normalize();
    this.planets = {};
    const atmo = { earth: [0.35, 0.6, 1.0], moon: [0.1, 0.1, 0.12], rubra: [0.9, 0.4, 0.2], velorum: [0.6, 0.5, 1.0] };
    for (const [k, P] of Object.entries(PLANETS)) {
      const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: planetTexture(k) }, sunDir: { value: this.sunDir.clone() }, atmo: { value: new THREE.Vector3(...atmo[k]) }, spin: { value: 0 } }, vertexShader: PLANET_VS, fragmentShader: PLANET_FS });
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat); m.scale.setScalar(P.r); m.position.copy(P.c); m.frustumCulled = false;
      m.visible = false; scene.add(m); this.planets[k] = m;
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.3, 2.1, 64), new THREE.MeshBasicMaterial({ color: 0xc8b0ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, fog: false }));
    ring.rotation.x = Math.PI / 2.4; this.planets.velorum.add(ring);
    // UFOs cruising around in space.
    this.ufos = [];
    for (let i = 0; i < 7; i++) {
      const u = makeSaucer(); u.visible = false; scene.add(u);
      const home = i < 3 ? PLANETS.moon : i < 5 ? PLANETS.rubra : PLANETS.earth;
      this.ufos.push({ g: u, home, a: Math.random() * 6.28, rad: home.r + 60 + Math.random() * 140, sp: (0.05 + Math.random() * 0.08) * (Math.random() < 0.5 ? -1 : 1), tilt: Math.random() * 0.8 - 0.4, greeted: false });
    }
    // The Earth UFO: shows up some nights and drifts over you with its beam on.
    this.earthUfo = makeSaucer(); this.earthUfo.visible = false; scene.add(this.earthUfo);
    this.earthUfoT = 60 + Math.random() * 60; this.earthUfoRun = null;
    this.tmp = new THREE.Vector3();
  }
  // dim: 'earth' | 'space' | 'moon' | 'rubra'. alt: 0..1 how far up the Earth sky the player is.
  update(dt, camera, dim, o = {}) {
    this.t += dt;
    const cam = camera.position, inSpace = dim === 'space', onPlanet = dim === 'moon' || dim === 'rubra';
    const starK = inSpace || onPlanet ? 1 : 0; this.stars.scale.setScalar(Math.min(1, camera.far * 0.95 / 9000));
    this.stars.visible = starK > 0.01; this.stars.position.copy(cam); this.starMat.opacity = starK;
    this.dust.visible = inSpace;
    if (inSpace) { const a = this.dust.geometry.attributes.position, arr = a.array; for (let i = 0; i < arr.length; i += 3) for (let k = 0; k < 3; k++) { const c = k === 0 ? cam.x : k === 1 ? cam.y : cam.z; let v = arr[i + k]; if (v - c > 60) v -= 120; else if (v - c < -60) v += 120; arr[i + k] = v; } a.needsUpdate = true; }
    for (const [k, m] of Object.entries(this.planets)) {
      m.material.uniforms.spin.value = this.t * (k === 'earth' ? 0.002 : 0.0006);
      if (inSpace) { m.visible = true; m.position.copy(PLANETS[k].c); m.scale.setScalar(PLANETS[k].r); m.material.uniforms.sunDir.value.copy(this.sunDir); continue; }
      if (onPlanet && k !== dim) {
        // Seen from a planet's surface: draw it in the sky at its real direction and angular size.
        const from = PLANETS[dim].c, P = PLANETS[k], dir = this.tmp.copy(P.c).sub(from), dist = dir.length(); dir.normalize();
        const D = 2600; m.visible = true; m.position.copy(cam).addScaledVector(dir.set(dir.x, Math.abs(dir.y) * 0.6 + 0.35, dir.z).normalize(), D); m.scale.setScalar(P.r * D / dist * 0.75);
        m.material.uniforms.sunDir.value.copy(cam).sub(m.position).normalize().add(this.tmp.set(0.7, 0.35, 0)).normalize();
        continue;
      }
      m.visible = false;
    }
    for (const u of this.ufos) {
      u.g.visible = inSpace;
      if (!inSpace) continue;
      u.a += u.sp * dt;
      const c = u.home.c;
      u.g.position.set(c.x + Math.cos(u.a) * u.rad, c.y + Math.sin(u.a * 1.7) * 30 + Math.sin(u.a) * u.rad * u.tilt, c.z + Math.sin(u.a) * u.rad);
      u.g.rotation.y += dt * 1.5;
      this.blink(u.g, 0);
      const d = u.g.position.distanceTo(cam);
      if (d < 90 && !u.greeted) { u.greeted = true; o.onUfo && o.onUfo(u); }
      if (d > 400) u.greeted = false;
    }
    this.updateEarthUfo(dt, cam, dim === 'earth' && o.night && !o.alt, o);
  }
  blink(g, off) { const L = g.userData.lights; for (let i = 0; i < L.length; i++) { const k = (Math.floor(this.t * 6) + i + off) % L.length; L[i].material.color.setHSL(((this.t * 0.2 + i / L.length) % 1), 1, k < 3 ? 0.75 : 0.35); } }
  updateEarthUfo(dt, cam, allowed, o) {
    const u = this.earthUfo;
    if (!this.earthUfoRun) {
      u.visible = false;
      if (!allowed) return;
      this.earthUfoT -= dt; if (this.earthUfoT > 0) return;
      this.earthUfoT = 140 + Math.random() * 200;
      const a = Math.random() * Math.PI * 2, side = (Math.random() - 0.5) * 60;
      const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), perp = new THREE.Vector3(-dir.z, 0, dir.x);
      const start = cam.clone().addScaledVector(dir, -160).addScaledVector(perp, side); start.y = Math.max(cam.y + 35, 96);
      this.earthUfoRun = { p: start, dir, t: 0, hover: 0 };
      o.onEarthUfo && o.onEarthUfo();
    }
    const R = this.earthUfoRun; R.t += dt;
    const near = R.p.distanceTo(this.tmp.set(cam.x, R.p.y, cam.z));
    // It slows down and hovers over you for a moment, beam on, then zips off.
    if (near < 30 && R.hover < 4) { R.hover += dt; u.userData.beam.visible = true; } else { u.userData.beam.visible = false; R.p.addScaledVector(R.dir, (R.hover >= 4 ? 70 : 22) * dt); }
    u.visible = true; u.position.copy(R.p); u.position.y += Math.sin(R.t * 2) * 0.6; u.rotation.y += dt * 2; u.rotation.z = Math.sin(R.t) * 0.08;
    this.blink(u, 0);
    if (R.t > 30 || (!allowed && R.t > 2)) { this.earthUfoRun = null; u.visible = false; }
  }
}
