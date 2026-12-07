// Space! The sky has no ceiling: fly high enough and you leave Earth. Out there: stars, eight worlds you can
// land on (each with its own ground, sky, gravity and wild alien species), UFOs, and a lot of very relaxed aliens.
// The dimension ids (moon, rubra, amora, rick, velorum...) are save-file keys and never change; the names do.
import * as THREE from '../vendor/three.module.min.js';
import { B } from './blocks.js';
import { IT } from './items.js';
import { hash3 } from './noise.js';
import { structuresIn } from './structures.js';
import { generateDomain, domainHeight } from './domain.js';
import { DIMS, dimHeight, generateDim } from './dims.js';

const CS = 16, H = 80, SEA = 28;
const ss = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- the solar system (space coordinates; you enter space at the origin, Earth is "below") ----------
// sky: the colour of the sky on the ground; sun: sunlight tint; atmo: the glow round the planet seen from space.
export const PLANETS = {
  earth: { name: 'Earth', c: V3(0, -1500, 0), r: 1400, land: true, atmo: [0.35, 0.6, 1.0], hud: '#6ab0ff' },
  moon: { name: 'Lumen', c: V3(2600, 900, -3200), r: 160, land: true, g: 0.3, atmo: [0.1, 0.1, 0.12], sky: 0x07070a, sun: [1.05, 1.0, 0.96], hud: '#dddddd',
    hello: 'You landed on Lumen, Earth\'s gray moon. Gravity is low here. Go say hi in the dome. Watch out for Dusthoppers.',
    blurb: 'Earth\'s gray moon: dust, craters and crystals. Low gravity, so you can jump very high. The Lumen Lounge dome is where Blorp spins records.' },
  rubra: { name: 'Cindral', c: V3(-5200, 2400, 3800), r: 260, land: true, g: 0.62, atmo: [0.9, 0.4, 0.2], sky: 0x2a0e08, sun: [1.0, 0.8, 0.65], day: 0.85, hud: '#ff7a4a',
    hello: 'You landed on Cindral, the rust-red world. Rustbacks hide under the sand: watch for their tails.',
    blurb: 'A rusty red desert of dunes and stepped mesas with iron and gold in the rock. Vexa paints the six-hour sunsets.' },
  amora: { name: 'Amoretta', c: V3(-3400, 600, -4200), r: 200, land: true, g: 0.55, atmo: [1.0, 0.45, 0.8], sky: 0xe07ab8, sun: [1.1, 0.88, 0.95], hud: '#ff7ac8',
    hello: 'Welcome to Amoretta! 💕 Home of the Mwahri. Be respectful, they are linking.',
    blurb: 'One round tropical island in a warm pink sea, with palms, flowers and the Great Heart. The Mwahri live here.' },
  rick: { name: 'Junkhalo', c: V3(5600, -900, -1800), r: 180, land: true, g: 0.8, atmo: [0.4, 1.0, 0.5], sky: 0x4f8f7a, sun: [1.05, 1.0, 0.96], hud: '#6aff8a',
    hello: 'Junkhalo, the junkyard world. Click Rick or Morty in the garage to talk to them.',
    blurb: 'A grey junkyard world of gravel and scrap piles, with a garage lab and a parked flying car.' },
  glacia: { name: 'Frostmere', c: V3(-1800, 3400, 5200), r: 220, land: true, g: 0.85, atmo: [0.6, 0.9, 1.0], sky: 0x9fd4ea, sun: [1.0, 1.02, 1.1], hud: '#9fe8ff',
    hello: 'You landed on Frostmere. Snow, ice spikes and frozen lakes. Glimmerhorns shoot ice from far away: close in fast.',
    blurb: 'A frozen world of snowfields, frozen lakes and tall ice spikes, with diamonds deep in the rock.' },
  verdant: { name: 'Mossvane', c: V3(4200, 2600, 4400), r: 240, land: true, g: 1.15, atmo: [0.4, 1.0, 0.4], sky: 0x1f4a2a, sun: [0.85, 1.05, 0.8], day: 0.9, hud: '#7aff7a',
    hello: 'You landed on Mossvane. Heavy gravity, giant glowing mushrooms... and some of the small ones are not mushrooms.',
    blurb: 'A damp, heavy world of moss, ferns and giant glowing mushrooms. Gravity is stronger than Earth\'s.' },
  ember: { name: 'Emberwake', c: V3(-7200, -600, -1200), r: 230, land: true, g: 1.25, atmo: [1.0, 0.4, 0.1], sky: 0x3a1206, sun: [1.15, 0.7, 0.45], day: 0.85, hud: '#ffa040',
    hello: 'You landed on Emberwake. Heavy gravity and glowing magma pools. Magmaws lob fireballs from the pools.',
    blurb: 'A volcanic world of dark rock, obsidian and glowing magma pools round a huge volcano. Heavy gravity.' },
  velorum: { name: 'Nimbara', c: V3(7000, 3200, 7000), r: 700, land: true, g: 0.5, atmo: [0.6, 0.5, 1.0], sky: 0x6a58b8, sun: [1.0, 0.92, 1.1], hud: '#b48cff',
    hello: 'You landed on Nimbara! No ground here: just islands floating over a sea of cloud. Skyrays dive from above.',
    blurb: 'The ringed giant. There\'s no ground, only grassy islands floating over a violet sea of cloud. Low gravity makes the jumps between them.' },
  grand: { name: 'the Grand Line', c: V3(-2400, -1700, 6600), r: 300, land: true, g: 1, atmo: [0.3, 0.75, 1.0], sky: 0x7cc4f4, sun: [1.08, 1.02, 0.94], hud: '#4ad0ff',
    hello: 'You splash down over the Grand Line! Open sea and islands. Someone in a straw hat is waving from the harbor.',
    blurb: 'A blue ocean world dotted with islands, sea forts and pirate ships. The Straw Hat Pirates are recruiting. (Their world lives in pirate.js.)' },
  // Cindral's two moons and Nimbara's ring: everything you can see out there is somewhere you can land.
  kessa: { name: 'Kessa', parent: 'rubra', c: V3(-5200 + 560, 2400 + 140, 3800 - 200), r: 70, land: true, g: 0.35, atmo: [1.0, 0.7, 0.25], sky: 0x4a2a10, sun: [1.1, 0.9, 0.7], day: 0.9, hud: '#ffc060',
    hello: 'You landed on Kessa, the bigger of Cindral\'s two moons. Amber dust, sandstone arches and glowing hives. Gravity is very low.',
    blurb: 'Cindral\'s bigger moon: amber dunes, sandstone arches, honeycomb hives that glow from inside, and amber crystal spires.' },
  tumble: { name: 'Tumble', parent: 'rubra', c: V3(-5200 - 380, 2400 - 260, 3800 + 520), r: 45, land: true, g: 0.18, atmo: [0.6, 0.55, 0.5], sky: 0x050508, sun: [1.0, 0.95, 0.9], hud: '#c8b8a8',
    hello: 'You landed on Tumble, Cindral\'s little lumpy moon. Gravity is tiny: one jump goes a long way.',
    blurb: 'Cindral\'s small lumpy moon: piled rubble, balancing rocks, ice pockets in the craters and frosty geysers. The lowest gravity anywhere.' },
  halo: { name: 'the Ring of Nimbara', ring: 'velorum', c: V3(7000, 3200, 7000), r: 60, land: true, g: 0.4, atmo: [0.8, 0.7, 1.0], sky: 0x241a48, sun: [1.0, 0.95, 1.1], day: 0.8, hud: '#d8c8ff',
    hello: 'You landed on the Ring of Nimbara: shards of rock and ice drifting over a sea of ring dust, with the giant hanging overhead.',
    blurb: 'Nimbara\'s ring, up close: floating shards of rock and ice with crystal spires, over a pale sea of ring dust. Fly into the ring anywhere to land.' },
};
// The ring lies in a tilted plane round Nimbara (the same tilt as the ring drawn on the planet). Its marker and
// landing pad sit at the point of the ring nearest the middle of the system.
export const RING = (() => {
  const P = PLANETS.velorum, n = V3(0, -Math.sin(Math.PI / 2.4), Math.cos(Math.PI / 2.4)).normalize();
  const u = P.c.clone().negate(); u.addScaledVector(n, -u.dot(n)).normalize();
  const R = { n, r0: 1.3 * P.r, r1: 2.1 * P.r, mid: 1.7 * P.r };
  PLANETS.halo.c.copy(P.c).addScaledVector(u, R.mid);
  return R;
})();
// In space: are you inside the ring's band? Returns the point of the ring plane under you.
export function inRing(pos, slack = 45) {
  const P = PLANETS.velorum, rel = pos.clone().sub(P.c), h = rel.dot(RING.n);
  if (Math.abs(h) > slack) return null;
  rel.addScaledVector(RING.n, -h); const d = rel.length();
  if (d < RING.r0 - 20 || d > RING.r1 + 20) return null;
  return rel.add(P.c);
}
export const SPACE_Y = H + 60; // fly above this on a planet to leave it
export const GRAVITY = { earth: 1, space: 0, domain: 1, ...Object.fromEntries(Object.entries(DIMS).map(([k, D]) => [k, D.g])), ...Object.fromEntries(Object.entries(PLANETS).filter(([, P]) => P.g).map(([k, P]) => [k, P.g])) };
export const DIM_NAMES = { earth: 'Earth', space: 'Space', domain: "Doom's Domain", ...Object.fromEntries(Object.entries(DIMS).map(([k, D]) => [k, D.name])), ...Object.fromEntries(Object.entries(PLANETS).filter(([k]) => k !== 'earth').map(([k, P]) => [k, P.name])) };
// The sky on each world (and fading to black as you climb out of it). day: how bright the light is.
const SKY = { space: 0x020308, domain: 0x06100a, ...Object.fromEntries(Object.entries(DIMS).map(([k, D]) => [k, D.sky])) };
const _skyC = new THREE.Color(), _black = new THREE.Color(0x020308);
export function planetSky(dim, y = 0) {
  const P = PLANETS[dim];
  _skyC.setHex(P && P.sky !== undefined ? P.sky : SKY[dim] ?? (DIMS[dim] ? DIMS[dim].sky : SKY.space)); // (DIMS: made-up dimensions added later)
  if (P && dim !== 'earth') _skyC.lerp(_black, ss(H + 4, SPACE_Y, y) * 0.92); // climbing out: the sky goes black
  const D = DIMS[dim]; if (D) return { col: _skyC, day: D.day || 1, sun: D.sun };
  return { col: _skyC, day: (P && P.day) || 1, sun: (P && P.sun) || (dim === 'domain' ? [0.75, 1.0, 0.8] : [1.05, 1.0, 0.96]) };
}
// The Guide's Space page.
export function spaceGuideHTML(species) {
  return `<h3>Getting there</h3><p>Fly straight up past the clouds: hold Rocket Fuel and hold jump, or fly as a flying hero. Above the sky you're in space.</p>
    <p><b>Flying in space:</b> W thrusts where you look, S brakes, A/D slide sideways, jump / sneak go up and down. Hold sprint (or double-tap W) to boost. Let go and you drift. You slow down near planets so you can't overshoot.</p>
    <p><b>Landing:</b> fly into a planet and you drop through its atmosphere onto the landing pad. <b>Leaving:</b> fly or rocket straight up until the sky turns black.</p>
    <h3>The worlds</h3>${Object.entries(PLANETS).filter(([k]) => k !== 'earth').map(([k, P]) => `<div class="ab-line"><b>${P.name}</b> <span class="who">(gravity ×${P.g})</span> ${P.blurb}${species[k] ? ` <i>Wildlife: ${species[k].name}. ${species[k].about}</i>` : ''}</div>`).join('')}`;
}

// ---------- Zorp's crash site on Earth ----------
const crashCache = new Map();
export function alienPos(seed, world) {
  if (crashCache.has(seed)) return crashCache.get(seed);
  const a0 = hash3(5, 5, 5, seed) * Math.PI * 2;
  let best = null, dry = null;
  for (let k = 0; k < 120; k++) {
    const a = a0 + k * 0.37, d = 150 + (k % 7) * 25;
    const x = Math.round(Math.cos(a) * d), z = Math.round(Math.sin(a) * d);
    if (!world) { best = { x, z }; break; }
    const h = world.heightAt(x, z);
    if (h > SEA + 2 && h < 52) {
      if (!dry) dry = { x, z };
      // Somewhere no village, ruin or fortress already stands (the site reaches about 48 blocks out).
      if (!structuresIn(world, x - 50, z - 50, x + 50, z + 50).length) { best = { x, z }; break; }
    }
  }
  if (!best) best = dry || (() => { const x = Math.round(Math.cos(a0) * 150), z = Math.round(Math.sin(a0) * 150); return { x, z }; })();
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
  if (world.dim === 'domain') return domainHeight(world, x, z);
  if (DIMS[world.dim]) return dimHeight(world, x, z);
  const n = world.n1, dim = world.dim;
  let h;
  if (dim === 'moon') h = 34 + n.n2(x / 160, z / 160) * 7 + n.n2(x / 40, z / 40) * 2 + craterAt(world, x, z);
  else if (dim === 'amora') { // one round island in a warm pink sea
    const k = Math.hypot(x, z) / (62 + n.n2(x / 40, z / 40) * 14 + n.n2(x / 15, z / 15) * 4);
    h = k < 1 ? 33 + (1 - k * k) * 6 + n.n2(x / 30, z / 30) * 2.5 * (1 - k) : 33 - Math.min(12, (k - 1) * 40);
  } else if (dim === 'rick') h = 34 + n.n2(x / 90, z / 90) * 5 + Math.abs(n.n2(x / 20, z / 20)) * 2 + craterAt(world, x, z) * 0.3;
  else if (dim === 'glacia') { // rolling snowfields; frozen lakes sit flat in the hollows
    h = 35 + n.n2(x / 130, z / 130) * 7 + Math.abs(n.n2(x / 32, z / 32)) * 3;
    const lk = world.n2.n2(x / 80, z / 80); if (lk < -0.3) h += (31 - h) * ss(-0.3, -0.42, lk);
  } else if (dim === 'verdant') h = 34 + n.n2(x / 110, z / 110) * 9 + n.n2(x / 28, z / 28) * 3 + Math.abs(world.n2.n2(x / 60, z / 60)) * 4;
  else if (dim === 'ember') { // broken dark rock, magma pools in the low spots, and one big volcano
    h = 34 + n.n2(x / 90, z / 90) * 6 + Math.abs(n.n2(x / 18, z / 18)) * 3;
    const vd = Math.hypot(x - 90, z + 70); if (vd < 48) { const c = 28 * (1 - vd / 48) ** 1.4; h = Math.max(h, 34 + c - (vd < 6 ? (6 - vd) * 1.5 : 0)); }
  } else if (dim === 'velorum') { const top = isleTop(world, x, z); h = top === null ? CLOUD_Y : top; }
  else if (dim === 'halo') { const c = shardCol(world, x, z); h = c ? c.top : DUST_Y; }
  else if (dim === 'kessa') h = 34 + n.n2(x / 120, z / 120) * 5 + Math.abs(n.n2(x / 22, z / 22)) * 2.5 + craterAt(world, x, z) * 0.6;
  else if (dim === 'tumble') h = 34 + n.n2(x / 50, z / 50) * 6 + Math.abs(world.n2.n2(x / 14, z / 14)) * 4 + craterAt(world, x, z) * 0.8;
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
  if (world.dim === 'domain') return generateDomain(world, cx, cz);
  if (DIMS[world.dim]) return generateDim(world, cx, cz);
  if (world.dim === 'amora') return generateAmora(world, cx, cz, data);
  if (world.dim === 'rick') return generateRick(world, cx, cz, data);
  if (world.dim === 'glacia') return generateGlacia(world, cx, cz, data);
  if (world.dim === 'verdant') return generateVerdant(world, cx, cz, data);
  if (world.dim === 'ember') return generateEmber(world, cx, cz, data);
  if (world.dim === 'velorum') return generateNimbara(world, cx, cz, data);
  if (world.dim === 'kessa') return generateKessa(world, cx, cz, data);
  if (world.dim === 'tumble') return generateTumble(world, cx, cz, data);
  if (world.dim === 'halo') return generateHalo(world, cx, cz, data);
  const ox = cx * CS, oz = cz * CS, s = world.seed, moon = world.dim === 'moon';
  const top = moon ? B.MOON_DUST : B.MARS_SAND, rock = moon ? B.MOON_ROCK : B.MARS_ROCK;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z, h = planetHeight(world, wx, wz), patch = world.n3.n2(wx / 70, wz / 70);
    // Lumen has dark rocky "seas"; Cindral has red-sand drifts and mesas striped in coloured rock.
    const skin = moon ? (patch > 0.35 ? B.MOON_ROCK : top) : patch > 0.3 ? B.RED_SAND : top, mesa = !moon && h >= 39;
    for (let y = 0; y <= h; y++) {
      let id = y === 0 ? B.BEDROCK : y >= h - (moon ? 1 : mesa ? 0 : 2) ? skin : mesa && y > 35 ? band(y) : rock;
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
  (moon ? detailMoon : detailRubra)(world, cx, cz, data);
  stampBase(world, cx, cz, data);
  return data;
}

// The alien lounge at (0,0) of each planet: a glass dome over a metal floor, couches, crystal lamps, a bar.
function stampBase(world, cx, cz, data) {
  const ox = cx * CS, oz = cz * CS, R = 10;
  if (ox > R + 2 || ox + CS < -R - 2 || oz > R + 2 || oz + CS < -R - 2) return;
  const put = chunkPut(cx, cz, data), moon = world.dim === 'moon' || world.dim === 'glacia' || world.dim === 'velorum', fy = 34;
  const couch = { moon: B.WOOL_BLUE, glacia: B.WOOL_WHITE, verdant: B.WOOL_GREEN, ember: B.WOOL_BLACK, velorum: B.WOOL_YELLOW, kessa: B.TERRA_ORANGE, tumble: B.WOOL_WHITE, halo: B.WOOL_BLUE }[world.dim] || B.WOOL_RED, accent = moon ? B.CRYSTAL : B.GLOW;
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
// ---------- Amoretta ----------
// A tropical island where the Mwahri live. Beaches, flowers, palms, and a giant heart in the plaza.
const AMORA_SEA = 32;
function generateAmora(world, cx, cz, data) {
  const ox = cx * CS, oz = cz * CS, s = world.seed;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z, h = planetHeight(world, wx, wz), beach = h <= AMORA_SEA + 1;
    for (let y = 0; y <= Math.max(h, AMORA_SEA); y++) {
      const id = y === 0 ? B.BEDROCK : y > h ? B.WATER : y === h ? (beach ? (h < AMORA_SEA - 2 && hash3(wx, 73, wz, s) < 0.3 ? B.GRAVEL : B.SAND) : B.LUSH_GRASS) : y > h - 3 ? (beach ? B.SAND : B.DIRT) : B.STONE;
      data[(y * CS + z) * CS + x] = id;
    }
    // coral gardens on the sea floor
    if (h < AMORA_SEA - 2 && hash3(wx, 74, wz, s) < 0.14) {
      const c = [B.WOOL_RED, B.WOOL_YELLOW, B.TERRA_ORANGE, B.WOOL_WHITE, B.WOOL_BLUE][Math.floor(hash3(wx, 75, wz, s) * 5)], n = 1 + Math.floor(hash3(wx, 76, wz, s) * 3);
      for (let i = 1; i <= n && h + i < AMORA_SEA - 1; i++) data[((h + i) * CS + z) * CS + x] = c;
    }
    const r = hash3(wx, 70, wz, s), d = Math.hypot(wx, wz);
    if (!beach && d > 16 && h + 1 < H) {
      const id = r < 0.05 ? B.FLOWER_RED : r < 0.075 ? B.FLOWER_WHITE : r < 0.085 ? B.FLOWER_YELLOW : r < 0.16 ? B.TALL_GRASS : 0;
      if (id) data[((h + 1) * CS + z) * CS + x] = id;
    }
  }
  detailAmora(world, cx, cz, data);
  stampAmora(world, cx, cz, data);
  return data;
}
function amoraPalms(world) {
  if (world._palms) return world._palms;
  const out = [];
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2 + hash3(i, 80, 0, world.seed) * 0.3, r = 24 + hash3(i, 81, 0, world.seed) * 30;
    const x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r);
    if (planetHeight(world, x, z) > AMORA_SEA + 1) out.push([x, z, 5 + Math.floor(hash3(i, 82, 0, world.seed) * 3), a]);
  }
  return (world._palms = out);
}
const HEART = ['.XX...XX.', 'XXXX.XXXX', 'XXXXXXXXX', 'XXXXXXXXX', '.XXXXXXX.', '..XXXXX..', '...XXX...', '....X....'];
function stampAmora(world, cx, cz, data) {
  const ox = cx * CS, oz = cz * CS, put = chunkPut(cx, cz, data), fy = 34;
  // Palms lean out toward the sea.
  for (const [x, z, n, a] of amoraPalms(world)) {
    if (x < ox - 4 || x > ox + CS + 4 || z < oz - 4 || z > oz + CS + 4) continue;
    const g = planetHeight(world, x, z), lx = Math.round(Math.cos(a)), lz = Math.round(Math.sin(a));
    let tx = x, tz = z;
    for (let i = 1; i <= n; i++) { if (i === n - 1) { tx += lx; tz += lz; } put(tx, g + i, tz, B.JUNGLE_LOG); }
    const ty = g + n + 1;
    put(tx, ty, tz, B.JUNGLE_LEAVES);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 1; k <= 3; k++) put(tx + dx * k, ty - (k === 3 ? 1 : 0), tz + dz * k, B.JUNGLE_LEAVES);
    for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) put(tx + dx, ty, tz + dz, B.JUNGLE_LEAVES);
  }
  const R = 15;
  if (ox > R + 2 || ox + CS < -R - 2 || oz > R + 2 || oz + CS < -R - 2) return;
  // The Plaza of Pinkies: a round sandstone floor, a flower ring and lantern posts.
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
    const r = Math.hypot(dx, dz); if (r > R + 0.5) continue;
    put(dx, fy, dz, r > R - 1 ? B.LUSH_GRASS : ((dx + dz) & 7) === 0 ? B.WOOL_RED : B.SANDSTONE);
    for (let y = fy + 1; y < fy + 12; y++) put(dx, y, dz, 0);
    if (r > R - 1) put(dx, fy + 1, dz, (dx * 5 + dz * 3) & 1 ? B.FLOWER_RED : B.FLOWER_WHITE);
  }
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.2, x = Math.round(Math.cos(a) * (R - 3)), z = Math.round(Math.sin(a) * (R - 3)); put(x, fy + 1, z, B.FENCE); put(x, fy + 2, z, B.FENCE); put(x, fy + 3, z, B.LANTERN); }
  // The Great Heart, on a little pedestal at the back of the plaza.
  for (let dx = -2; dx <= 2; dx++) for (let dz = -11; dz <= -9; dz++) put(dx, fy + 1, dz, B.STONE_BRICK);
  HEART.forEach((row, i) => [...row].forEach((c, j) => { if (c === 'X') { put(j - 4, fy + 9 - i, -10, B.WOOL_RED); put(j - 4, fy + 9 - i, -11, B.GLOW); } }));
}
// ---------- Junkhalo (Rick & Morty's garage) ----------
// A grey junkyard world: a garage lab with a workbench, scrap piles everywhere, and Rick's junk saucer (junkship.js).
function generateRick(world, cx, cz, data) {
  const ox = cx * CS, oz = cz * CS, s = world.seed;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z, h = planetHeight(world, wx, wz), patch = world.n2.n2(wx / 18, wz / 18);
    for (let y = 0; y <= h; y++) {
      const oil = world.n3.n2(wx / 22, wz / 22);
      let id = y === 0 ? B.BEDROCK : y === h ? (oil > 0.5 ? B.WOOL_BLACK : oil < -0.5 ? B.TERRA_BROWN : patch > 0.2 ? B.STONE : B.GRAVEL) : y > h - 3 ? B.GRAVEL : B.STONE;
      if (id === B.STONE && y < h - 2) { const r = hash3(wx, y, wz, s); if (r < 0.012) id = B.IRON; else if (r < 0.02) id = B.COAL; else if (r < 0.023) id = B.CRYSTAL; }
      data[(y * CS + z) * CS + x] = id;
    }
    const r = hash3(wx, 70, wz, s), d = Math.hypot(wx, wz);
    if (d > 18 && h + 3 < H) {
      if (r < 0.02) data[((h + 1) * CS + z) * CS + x] = B.DEAD_BUSH;
      else if (r > 0.996) { const n = 1 + Math.floor(hash3(wx, 71, wz, s) * 3); for (let i = 1; i <= n; i++) data[((h + i) * CS + z) * CS + x] = i === n ? B.ALIEN_METAL : B.IRON; } // scrap pile
    }
  }
  detailRick(world, cx, cz, data);
  stampGarage(world, cx, cz, data);
  return data;
}
function stampGarage(world, cx, cz, data) {
  const ox = cx * CS, oz = cz * CS, R = 16;
  if (ox > R + 2 || ox + CS < -R - 2 || oz > R + 2 || oz + CS < -R - 2) return;
  const put = chunkPut(cx, cz, data), fy = 34;
  // A concrete yard.
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (Math.hypot(dx, dz) <= R) { put(dx, fy, dz, B.STONE_BRICK); for (let y = fy + 1; y < fy + 10; y++) put(dx, y, dz, 0); }
  // The garage: plaster walls, slate roof, the front wide open.
  for (let dz = -12; dz <= -2; dz++) for (let dx = -7; dx <= 7; dx++) {
    const wall = dx === -7 || dx === 7 || dz === -12 || dz === -2;
    put(dx, fy, dz, B.PLANKS);
    for (let y = fy + 1; y <= fy + 5; y++) put(dx, y, dz, wall && !(dz === -2 && Math.abs(dx) <= 4 && y <= fy + 4) ? (y === fy + 3 && dz !== -2 && Math.abs(dx) !== 7 ? B.WINDOW : B.PLASTER) : 0);
    put(dx, fy + 6, dz, (dx + dz) % 5 === 0 && !wall ? B.GLOW : B.ROOF_SLATE);
  }
  for (let dz = -11; dz <= -3; dz++) { put(-7, fy + 3, dz, dz % 3 === 0 ? B.WINDOW : B.PLASTER); put(7, fy + 3, dz, dz % 3 === 0 ? B.WINDOW : B.PLASTER); }
  // Workbench wall: crafting table, furnaces, chests, shelves of weird science.
  [B.CRAFTING_TABLE, B.FURNACE, B.FURNACE, B.CHEST, B.CRAFTING_TABLE, B.BOOKSHELF, B.BOOKSHELF, B.CHEST, B.ALIEN_METAL, B.CRAFTING_TABLE, B.FURNACE].forEach((b, i) => put(-5 + i, fy + 1, -11, b));
  for (let i = -5; i <= 5; i++) put(i, fy + 2, -11, i % 2 ? B.BOOKSHELF : B.CRYSTAL);
  for (const [x, z] of [[-6, -6], [6, -6], [-6, -9], [6, -9]]) { put(x, fy + 1, z, B.ALIEN_METAL); put(x, fy + 2, z, B.LANTERN); }
  // Their ship is parked out front at (10, 6): a real model now, not blocks (see junkship.js).
  // Scrap piles around the yard.
  for (const [x, z, n] of [[-12, 4, 3], [-10, 9, 2], [11, -9, 3], [-13, -5, 2], [4, 12, 2]]) for (let i = 1; i <= n; i++) { put(x, fy + i, z, i === n ? B.ALIEN_METAL : B.IRON); put(x + 1, fy + 1, z, B.COBBLE); }
  // Working gear (Rick and Morty use it: see workshop.js).
  // Portal-fluid vats on the left wall: glowing green crystal in metal tanks.
  for (const z of [-8, -7]) { put(-6, fy + 1, z, B.ALIEN_METAL); put(-6, fy + 2, z, B.CRYSTAL); put(-6, fy + 3, z, B.CRYSTAL); put(-6, fy + 4, z, B.ALIEN_METAL); }
  put(-5, fy + 1, -7, B.FURNACE);
  // The dimension scanner on the right wall: a big black screen with glowing readouts.
  for (const z of [-8, -7]) { put(6, fy + 1, z, B.ALIEN_METAL); put(6, fy + 2, z, B.WOOL_BLACK); put(6, fy + 3, z, z === -8 ? B.GLOW : B.WOOL_BLACK); put(6, fy + 4, z, B.ALIEN_METAL); }
  put(5, fy + 1, -8, B.CRAFTING_TABLE);
  // A half-built gizmo on a stand in the middle, and a crate of parts.
  put(0, fy + 1, -7, B.FENCE); put(0, fy + 2, -7, B.ALIEN_METAL); put(0, fy + 3, -7, B.CRYSTAL); put(-2, fy + 1, -5, B.CHEST); put(2, fy + 1, -5, B.CHEST);
  // The portal gate in the yard: a ring of scrap metal round a backplate, with a control box beside it.
  // Rick fires it up now and then; the portal opens on the plate's east face and you can walk through.
  for (let z = -1; z <= 3; z++) for (let y = fy + 1; y <= fy + 5; y++) { const rim = z === -1 || z === 3 || y === fy + 5; put(-11, y, z, rim ? B.ALIEN_METAL : B.STONE_BRICK); if (rim) put(-12, y, z, B.IRON); }
  put(-11, fy + 5, 1, B.GLOW); put(-11, fy + 6, 1, B.ALIEN_METAL);
  put(-9, fy + 1, -2, B.ALIEN_METAL); put(-9, fy + 2, -2, B.LANTERN); put(-10, fy + 1, -2, B.CRYSTAL);
}
// ---------- Frostmere ----------
// Snowfields over packed ice and stone, frozen lakes in the hollows, ice spikes, diamonds deep down.
const put1 = (data, x, y, z, id) => { if (y > 0 && y < H) data[(y * CS + z) * CS + x] = id; };
function generateGlacia(world, cx, cz, data) {
  const ox = cx * CS, oz = cz * CS, s = world.seed;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z, h = planetHeight(world, wx, wz), lake = h <= 31 && world.n2.n2(wx / 80, wz / 80) < -0.36;
    for (let y = 0; y <= h; y++) {
      let id = y === 0 ? B.BEDROCK : y === h ? (lake ? B.ICE : world.n3.n2(wx / 45, wz / 45) > 0.45 ? B.PACKED_ICE : h >= 41 && hash3(wx, 77, wz, s) < 0.5 ? B.STONE : B.SNOW_BLOCK) : y > h - 3 ? (lake ? B.PACKED_ICE : B.SNOW_BLOCK) : y > h - 6 ? B.PACKED_ICE : B.STONE;
      if (id === B.STONE) { const r = hash3(wx, y, wz, s); if (r < 0.005) id = B.DIAMOND_ORE; else if (r < 0.015) id = B.IRON; else if (r < 0.02) id = B.CRYSTAL; }
      data[(y * CS + z) * CS + x] = id;
    }
    const r = hash3(wx, 70, wz, s);
    if (Math.hypot(wx, wz) < 24 || lake) continue;
    if (r < 0.004) { const n = 4 + Math.floor(hash3(wx, 71, wz, s) * 10); for (let i = 1; i <= n; i++) put1(data, x, h + i, z, i >= n - 1 ? B.ICE : B.PACKED_ICE); } // ice spike
    else if (r > 0.9975) put1(data, x, h + 1, z, B.CRYSTAL);
  }
  detailGlacia(world, cx, cz, data);
  stampBase(world, cx, cz, data);
  return data;
}
// ---------- Mossvane ----------
// Mossy hills, ferns and little mushrooms everywhere, and giant mushrooms with glowing gills.
const SHROOM_CELL = 22;
function shrooms(world, gx, gz) {
  const s = world.seed; if (hash3(gx, 90, gz, s) > 0.72) return null;
  const x = Math.round((gx + 0.2 + hash3(gx, 91, gz, s) * 0.6) * SHROOM_CELL), z = Math.round((gz + 0.2 + hash3(gx, 92, gz, s) * 0.6) * SHROOM_CELL);
  if (Math.hypot(x, z) < 26) return null;
  return { x, z, h: 6 + Math.floor(hash3(gx, 93, gz, s) * 7), r: 3 + Math.floor(hash3(gx, 94, gz, s) * 3), cap: [B.WOOL_RED, B.TERRA_ORANGE, B.WOOL_BLUE][Math.floor(hash3(gx, 95, gz, s) * 3)] };
}
function generateVerdant(world, cx, cz, data) {
  const ox = cx * CS, oz = cz * CS, s = world.seed;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z, h = planetHeight(world, wx, wz), swamp = world.n2.n2(wx / 40, wz / 40) > 0.25;
    for (let y = 0; y <= h; y++) {
      let id = y === 0 ? B.BEDROCK : y === h ? (world.n3.n2(wx / 30, wz / 30) > 0.55 ? B.MOSSY_COBBLE : swamp ? B.SWAMP_GRASS : B.LUSH_GRASS) : y > h - 4 ? B.DIRT : B.STONE;
      if (id === B.STONE) { const r = hash3(wx, y, wz, s); if (r < 0.012) id = B.COAL; else if (r < 0.02) id = B.IRON; else if (r < 0.024) id = B.GOLD_ORE; else if (r < 0.03) id = B.MOSSY_COBBLE; }
      data[(y * CS + z) * CS + x] = id;
    }
    if (Math.hypot(wx, wz) < 14) continue;
    const r = hash3(wx, 70, wz, s);
    const id = r < 0.11 ? B.FERN : r < 0.2 ? B.TALL_GRASS : r < 0.215 ? B.MUSHROOM_RED : r < 0.235 ? B.MUSHROOM_BROWN : r < 0.24 ? B.FLOWER_BLUE : 0;
    if (id) put1(data, x, h + 1, z, id);
  }
  const put = chunkPut(cx, cz, data);
  for (let gz = Math.floor((oz - 6) / SHROOM_CELL); gz <= Math.floor((oz + CS + 6) / SHROOM_CELL); gz++)
    for (let gx = Math.floor((ox - 6) / SHROOM_CELL); gx <= Math.floor((ox + CS + 6) / SHROOM_CELL); gx++) {
      const m = shrooms(world, gx, gz); if (!m) continue;
      const g = planetHeight(world, m.x, m.z), top = g + m.h;
      for (let y = g + 1; y < top; y++) put(m.x, y, m.z, B.BIRCH_LOG);
      for (let dz = -m.r; dz <= m.r; dz++) for (let dx = -m.r; dx <= m.r; dx++) {
        const d = Math.hypot(dx, dz); if (d > m.r + 0.4) continue;
        const dome = d < m.r - 1.2 ? 1 : 0;
        put(m.x + dx, top + dome, m.z + dz, (dx * 7 + dz * 3 & 7) === 0 ? B.WOOL_WHITE : m.cap);
        if (dome) put(m.x + dx, top, m.z + dz, B.GLOW); else put(m.x + dx, top - 1, m.z + dz, d > m.r - 0.6 ? m.cap : 0);
      }
    }
  detailVerdant(world, cx, cz, data);
  stampBase(world, cx, cz, data);
  return data;
}
// ---------- Emberwake ----------
// Dark broken rock and obsidian, magma pools (glowing blocks) in every hollow, a volcano with a molten crater.
export const POOL_Y = 31;
export function emberPool(world, x, z) { return world.dim === 'ember' && planetHeight(world, x, z) < POOL_Y; }
function generateEmber(world, cx, cz, data) {
  const ox = cx * CS, oz = cz * CS, s = world.seed;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z, h = planetHeight(world, wx, wz), vd = Math.hypot(wx - 90, wz + 70);
    const glass = world.n2.n2(wx / 24, wz / 24) > 0.35, crater = vd < 6;
    for (let y = 0; y <= Math.max(h, POOL_Y); y++) {
      let id = y === 0 ? B.BEDROCK : y > h ? B.GLOW : y === h ? (crater ? B.GLOW : vd < 48 ? B.TERRA_RED : glass ? B.OBSIDIAN : world.n3.n2(wx / 34, wz / 34) > 0.4 ? B.GRAVEL : B.TERRA_BROWN) : y > h - 3 ? B.COBBLE : B.STONE;
      if (id === B.STONE) { const r = hash3(wx, y, wz, s); if (r < 0.015) id = B.COAL; else if (r < 0.022) id = B.GOLD_ORE; else if (r < 0.025) id = B.DIAMOND_ORE; else if (r < 0.04) id = B.OBSIDIAN; }
      data[(y * CS + z) * CS + x] = id;
    }
    if (h < POOL_Y || Math.hypot(wx, wz) < 24) continue;
    const r = hash3(wx, 70, wz, s);
    if (r < 0.012) put1(data, x, h + 1, z, B.DEAD_BUSH);
    else if (r > 0.997) { const n = 2 + Math.floor(hash3(wx, 71, wz, s) * 5); for (let i = 1; i <= n; i++) put1(data, x, h + i, z, B.OBSIDIAN); }
  }
  detailEmber(world, cx, cz, data);
  stampBase(world, cx, cz, data);
  return data;
}
// ---------- Nimbara ----------
// No ground: grassy islands with rocky undersides float over a violet sea of cloud. The landing pad's island is
// big and sits right at the middle.
const CLOUD_Y = 20, ISLE_CELL = 44;
function isleList(world, gx, gz) {
  const s = world.seed;
  if (gx === 0 && gz === 0) return { x: 0, z: 0, R: 30, top: 34 };
  if (hash3(gx, 96, gz, s) > 0.8) return null;
  return { x: (gx + 0.18 + hash3(gx, 97, gz, s) * 0.64) * ISLE_CELL, z: (gz + 0.18 + hash3(gx, 98, gz, s) * 0.64) * ISLE_CELL, R: 7 + hash3(gx, 99, gz, s) * 11, top: 30 + Math.floor(hash3(gx, 100, gz, s) * 18) };
}
function isleCol(world, x, z) {
  let best = null;
  const gx = Math.floor(x / ISLE_CELL), gz = Math.floor(z / ISLE_CELL);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const I = isleList(world, gx + i, gz + j); if (!I) continue;
    const d = Math.hypot(x - I.x, z - I.z) / (I.R * (1 + 0.18 * world.n1.n2(x / 9, z / 9))); if (d >= 1) continue;
    const top = I.top + Math.round((1 - d * d) * 2), bot = I.top - Math.round(3 + (1 - d) * I.R * 0.9);
    if (!best || top > best.top) best = { top, bot };
  }
  return best;
}
function isleTop(world, x, z) { const c = isleCol(world, x, z); return c ? c.top : null; }
function generateNimbara(world, cx, cz, data) {
  const ox = cx * CS, oz = cz * CS, s = world.seed;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z;
    data[z * CS + x] = B.BEDROCK;
    for (let y = 1; y <= CLOUD_Y; y++) data[(y * CS + z) * CS + x] = B.WOOL_WHITE;
    const c = isleCol(world, wx, wz); if (!c) continue;
    for (let y = Math.max(CLOUD_Y + 2, c.bot); y <= c.top; y++) {
      let id = y === c.top ? B.LUSH_GRASS : y > c.top - 3 ? B.DIRT : B.STONE;
      if (id === B.STONE) { const r = hash3(wx, y, wz, s); if (r < 0.02) id = B.CRYSTAL; else if (r < 0.035) id = B.IRON; }
      data[(y * CS + z) * CS + x] = id;
    }
    const hang = hash3(wx, 72, wz, s);
    if (c.bot > CLOUD_Y + 3 && hang < 0.08) put1(data, x, c.bot - 1, z, B.CRYSTAL); // crystals hang underneath
    else if (c.bot > CLOUD_Y + 6 && hang > 0.94) for (let k = 1; k <= 1 + Math.floor((hang - 0.94) * 80); k++) put1(data, x, c.bot - k, z, B.JUNGLE_LEAVES); // and vines
    if (Math.hypot(wx, wz) < 14) continue;
    const r = hash3(wx, 70, wz, s);
    if (r > 0.993 && x > 0 && x < CS - 1 && z > 0 && z < CS - 1) { // a little birch, kept inside the chunk
      for (let i = 1; i <= 4; i++) put1(data, x, c.top + i, z, B.BIRCH_LOG);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { put1(data, x + dx, c.top + 4, z + dz, dx || dz ? B.BIRCH_LEAVES : B.BIRCH_LOG); put1(data, x + dx, c.top + 5, z + dz, B.BIRCH_LEAVES); }
    } else { const id = r < 0.06 ? B.TALL_GRASS : r < 0.075 ? B.FLOWER_BLUE : r < 0.085 ? B.FLOWER_WHITE : 0; if (id) put1(data, x, c.top + 1, z, id); }
  }
  detailNimbara(world, cx, cz, data);
  stampBase(world, cx, cz, data);
  return data;
}
// ---------- surface detail: caves, landmarks, plants and ruins ----------
// Big things cross chunk borders, so each kind is scattered on a grid of cells (at most one per cell, placed from
// the seed) and every chunk draws the parts of the nearby ones that fall inside it. Nothing is built near the
// landing base at (0,0).
function scatter(world, cx, cz, cell, salt, margin, chance, fn) {
  const ox = cx * CS, oz = cz * CS, s = world.seed;
  for (let gz = Math.floor((oz - margin) / cell); gz <= Math.floor((oz + CS + margin) / cell); gz++)
    for (let gx = Math.floor((ox - margin) / cell); gx <= Math.floor((ox + CS + margin) / cell); gx++) {
      if (hash3(gx, salt, gz, s) > chance) continue;
      const x = Math.floor((gx + 0.15 + hash3(gx, salt + 1, gz, s) * 0.7) * cell), z = Math.floor((gz + 0.15 + hash3(gx, salt + 2, gz, s) * 0.7) * cell);
      if (Math.hypot(x, z) < 30 + margin) continue;
      if (x < ox - margin || x >= ox + CS + margin || z < oz - margin || z >= oz + CS + margin) continue;
      fn(x, z, k => hash3(gx, salt + 3 + k, gz, s));
    }
}
// An ellipsoid; pick is a block id or (dx,dy,dz,d) => id (undefined leaves the block alone).
function blob(put, x, y, z, rx, ry, rz, pick) {
  const fx = typeof pick === 'function';
  for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy++) for (let dz = -Math.ceil(rz); dz <= Math.ceil(rz); dz++) for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx++) {
    const d = Math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2 + (dz / rz) ** 2); if (d > 1) continue;
    const id = fx ? pick(dx, dy, dz, d) : pick; if (id !== undefined) put(x + dx, Math.round(y) + dy, z + dz, id);
  }
}
// A rock arch two blocks thick, its feet planted on the ground; pick(y) gives the block for each height.
function arch(world, put, x, z, along, L, Hh, pick) {
  const g0 = planetHeight(world, x, z);
  for (let t = -L; t <= L; t++) {
    const px = along ? x + t : x, pz = along ? z : z + t;
    const top = g0 + Math.round(Hh * Math.sqrt(Math.max(0, 1 - (t / (L + 0.5)) ** 2)));
    const lo = Math.abs(t) >= L - 1 ? planetHeight(world, px, pz) - 1 : top - 2;
    for (let w = 0; w <= 1; w++) for (let y = lo; y <= top; y++) put(along ? px : px + w, y, along ? pz + w : pz, pick(y));
  }
}
// Winding tunnels under the ground (the same tube noise Earth uses). Some break the surface as cave mouths;
// on Emberwake the deepest ones run with magma.
function carveCaves(world, cx, cz, data, magma) {
  const ox = cx * CS, oz = cz * CS;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z; if (Math.abs(wx) < 34 && Math.abs(wz) < 34) continue;
    const h = planetHeight(world, wx, wz), top = world.n3.n2(wx / 60, wz / 60) > 0.45 ? h + 2 : h - 3;
    for (let y = 4; y < Math.min(top, H - 1); y++) {
      const i = (y * CS + z) * CS + x; if (!data[i] || data[i] === B.BEDROCK) continue;
      if (world.isCave(wx, y + 4, wz)) data[i] = magma && y < 11 ? B.GLOW : 0;
    }
  }
}
const BANDS = [B.TERRA_ORANGE, B.TERRA_RED, B.TERRA_YELLOW, B.TERRA_RED, B.TERRA_WHITE, B.TERRA_ORANGE, B.TERRA_BROWN];
const band = y => BANDS[((y % BANDS.length) + BANDS.length) % BANDS.length];

function detailMoon(world, cx, cz, data) {
  const put = chunkPut(cx, cz, data), s = world.seed;
  carveCaves(world, cx, cz, data);
  // boulders and rubble
  scatter(world, cx, cz, 15, 200, 3, 0.6, (x, z, r) => {
    const g = planetHeight(world, x, z), R = 1 + r(0) * 1.6;
    blob(put, x, g + R * 0.4, z, R, R * 0.8, R * 1.15, B.MOON_ROCK);
    for (let i = 0; i < 3; i++) put(x + Math.round((r(i + 1) - 0.5) * 7), planetHeight(world, x + Math.round((r(i + 1) - 0.5) * 7), z + Math.round((r(i + 4) - 0.5) * 7)) + 1, z + Math.round((r(i + 4) - 0.5) * 7), B.MOON_ROCK);
  });
  // cracked geodes: half-buried rock shells lined with crystal, a glowing heart in the floor
  scatter(world, cx, cz, 64, 210, 7, 0.55, (x, z, r) => {
    const g = planetHeight(world, x, z), R = 4 + Math.floor(r(0) * 3), cy = g - 1;
    blob(put, x, cy, z, R, R, R, (dx, dy, dz, d) => {
      const broken = dy > 1 && hash3(x + dx, cy + dy, z + dz, s) > 0.5;
      if (d > 1 - 1 / R) return broken ? 0 : B.MOON_ROCK;
      if (d > 1 - 2 / R) return broken ? 0 : B.CRYSTAL;
      return 0;
    });
    put(x, cy - R + 2, z, B.GLOW);
    for (let i = 0; i < 5; i++) { const a = r(i + 1) * 6.28, k = 1 + Math.floor(r(i + 7) * 2), px = x + Math.round(Math.cos(a) * (R - 2.5)), pz = z + Math.round(Math.sin(a) * (R - 2.5)); for (let j = 0; j < k; j++) put(px, cy - R + 3 + j, pz, B.CRYSTAL); }
  });
  // an old lander that came down hard: a scorched pad, three legs (the fourth snapped off), hatch window, antenna
  scatter(world, cx, cz, 150, 220, 7, 0.65, (x, z, r) => {
    const g = planetHeight(world, x, z);
    blob(put, x, g, z, 5, 0.6, 5, (dx, dy, dz) => dy === 0 && hash3(x + dx, 9, z + dz, s) < 0.6 ? B.OBSIDIAN : undefined);
    for (const [dx, dz] of [[-3, -3], [3, -3], [-3, 3]]) for (let y = 1; y <= 3; y++) put(x + dx, g + y, z + dz, B.FENCE);
    put(x + 3, g + 1, z + 3, B.FENCE); put(x + 4, g + 1, z + 4, B.ALIEN_METAL);
    blob(put, x, g + 4.5, z, 2.6, 1.8, 2.6, (dx, dy, dz) => dy === 0 && (Math.abs(dx) === 2 || Math.abs(dz) === 2) ? B.GLASS : dy === -1 && !dx && !dz ? B.GLOW : B.ALIEN_METAL);
    for (let y = 7; y <= 9; y++) put(x, g + y, z, B.FENCE); put(x, g + 10, z, B.LANTERN);
    put(x + 1, g + 7, z, B.ALIEN_METAL); put(x + 2, g + 8, z, B.ALIEN_METAL);
  });
  // beacon pylons left by whoever lived here first
  scatter(world, cx, cz, 96, 230, 2, 0.5, (x, z, r) => {
    const g = planetHeight(world, x, z), n = 6 + Math.floor(r(0) * 5);
    for (let y = 1; y <= n; y++) put(x, g + y, z, y % 3 === 0 ? B.GLOW : B.ALIEN_METAL);
    put(x, g + n + 1, z, B.CRYSTAL); put(x, g + n + 2, z, B.CRYSTAL);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { put(x + dx, g + 1, z + dz, B.MOON_ROCK); put(x + dx, g + n, z + dz, B.ALIEN_METAL); }
  });
}

function detailRubra(world, cx, cz, data) {
  const put = chunkPut(cx, cz, data), s = world.seed;
  carveCaves(world, cx, cz, data);
  // hoodoos: thin banded pillars with a hard rock cap
  scatter(world, cx, cz, 20, 240, 3, 0.55, (x, z, r) => {
    const g = planetHeight(world, x, z); if (g > 40) return;
    const n = 5 + Math.floor(r(0) * 9), wide = r(1) > 0.55;
    for (let y = 1; y <= n; y++) for (let w = 0; w < (wide && y < n - 2 ? 4 : 1); w++) put(x + (w & 1), g + y, z + (w >> 1), band(g + y));
    blob(put, x, g + n + 1, z, 1.6, 0.9, 1.6, B.MARS_ROCK);
  });
  // great stone arches
  scatter(world, cx, cz, 110, 250, 16, 0.55, (x, z, r) => arch(world, put, x, z, r(0) > 0.5, 8 + Math.floor(r(1) * 6), 7 + Math.floor(r(2) * 6), band));
  // a ruined outpost: crumbling brick walls, a fallen glass dome, a mast that still blinks
  scatter(world, cx, cz, 130, 260, 8, 0.6, (x, z, r) => {
    const g = planetHeight(world, x, z);
    for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) {
      put(x + dx, g, z + dz, hash3(x + dx, 3, z + dz, s) < 0.25 ? B.MARS_SAND : B.STONE_BRICK);
      for (let y = 1; y <= 6; y++) put(x + dx, g + y, z + dz, 0);
      if (Math.abs(dx) === 5 || Math.abs(dz) === 5) {
        const hh = Math.floor(hash3(x + dx, 4, z + dz, s) * 4.5) - (dx === 0 || dz === 0 ? 9 : 0);
        for (let y = 1; y <= hh; y++) put(x + dx, g + y, z + dz, hash3(x + dx, g + y, z + dz, s) < 0.4 ? B.CRACKED_BRICK : B.STONE_BRICK);
      } else if (Math.hypot(dx, dz) < 3.5 && hash3(x + dx, 5, z + dz, s) < 0.18) put(x + dx, g + 1, z + dz, B.GLASS);
    }
    for (let y = 1; y <= 9; y++) put(x + 3, g + y, z + 3, y === 9 ? B.GLOW : B.FENCE);
    put(x + 2, g + 8, z + 3, B.ALIEN_METAL); put(x + 4, g + 8, z + 3, B.ALIEN_METAL);
    put(x - 3, g + 1, z - 3, B.ALIEN_METAL); put(x - 3, g + 2, z - 3, B.LANTERN); put(x - 2, g + 1, z - 3, B.CRAFTING_TABLE);
  });
  // wind-cut boulders
  scatter(world, cx, cz, 17, 270, 3, 0.45, (x, z, r) => { const g = planetHeight(world, x, z), R = 1 + r(0) * 1.5; blob(put, x, g + 0.5, z, R * 1.4, R * 0.8, R, B.MARS_ROCK); });
}

function detailAmora(world, cx, cz, data) {
  const put = chunkPut(cx, cz, data), s = world.seed, land = g => g > AMORA_SEA + 1, ox = cx * CS, oz = cz * CS;
  // blossom arches over the island paths
  scatter(world, cx, cz, 26, 300, 5, 0.6, (x, z, r) => {
    const g = planetHeight(world, x, z); if (!land(g)) return;
    arch(world, put, x, z, r(0) > 0.5, 3, 4, () => B.JUNGLE_LEAVES);
    blob(put, x, g + 4, z, 3.2, 1.4, 1.6, (dx, dy, dz) => hash3(x + dx, g + dy, z + dz, s) < 0.3 ? B.WOOL_RED : hash3(x + dx, g + dy + 9, z + dz, s) < 0.15 ? B.WOOL_WHITE : undefined);
    for (let t = -2; t <= 2; t++) put(r(0) > 0.5 ? x + t : x, g + 1, r(0) > 0.5 ? z : z + t, 0);
  });
  // round sandstone huts with red cone roofs and a lantern by the door
  scatter(world, cx, cz, 38, 310, 6, 0.6, (x, z, r) => {
    const g = planetHeight(world, x, z); if (!land(g) || !land(planetHeight(world, x + 4, z + 4)) || !land(planetHeight(world, x - 4, z - 4))) return;
    const door = Math.floor(r(0) * 4), [ddx, ddz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][door];
    for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      const d = Math.hypot(dx, dz); if (d > 3.6) continue;
      for (let y = g - 2; y <= g; y++) put(x + dx, y, z + dz, y === g ? (d < 2.6 ? B.PLANKS : B.SANDSTONE) : B.SANDSTONE);
      const inDoor = ddx ? Math.sign(dx) === ddx && dz === 0 : Math.sign(dz) === ddz && dx === 0;
      for (let y = 1; y <= 3; y++) put(x + dx, g + y, z + dz, d > 2.6 && !(inDoor && y < 3) ? (y === 2 && (dx + dz) % 3 === 0 && !inDoor ? B.WINDOW : B.SANDSTONE) : 0);
      for (let k = 0; k < 4; k++) if (d <= 3.6 - k) put(x + dx, g + 4 + k, z + dz, d > 2.6 - k || k === 3 ? B.ROOF_RED : 0);
    }
    put(x, g + 3, z, B.LANTERN); put(x - ddz, g + 1, z + ddx, B.WOOL_RED); put(x - ddz * 2, g + 1, z + ddx * 2, B.WOOL_RED);
    put(x + ddx * 4 + ddz, g + 1, z + ddz * 4 + ddx, B.FENCE); put(x + ddx * 4 + ddz, g + 2, z + ddz * 4 + ddx, B.LANTERN);
  });
  // sea stacks with a tuft of jungle on top
  scatter(world, cx, cz, 32, 320, 3, 0.55, (x, z, r) => {
    const g = planetHeight(world, x, z); if (g > AMORA_SEA - 3) return;
    const top = AMORA_SEA + 2 + Math.floor(r(0) * 6);
    for (let y = g; y <= top; y++) for (let w = 0; w < 4; w++) put(x + (w & 1), y, z + (w >> 1), y === top ? B.LUSH_GRASS : y > top - 2 ? B.DIRT : B.SANDSTONE);
    blob(put, x, top + 1.5, z, 1.8, 1.2, 1.8, (dx, dy, dz) => dy >= 0 ? B.JUNGLE_LEAVES : undefined); put(x + 1, top + 1, z + 1, B.FLOWER_RED);
  });
  // lantern-lit paths running from the plaza out to the beaches
  for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let t = 16; t <= 70; t++) {
    const px = ax * t, pz = az * t; if (px < ox - 2 || px > ox + CS + 1 || pz < oz - 2 || pz > oz + CS + 1) continue;
    const g = planetHeight(world, px, pz); if (!land(g)) break;
    for (let w = -1; w <= 1; w++) { put(px + az * w, g, pz + ax * w, B.PATH); put(px + az * w, g + 1, pz + ax * w, 0); }
    if (t % 6 === 0) { const sx = px + az * 2, sz = pz + ax * 2; put(sx, g + 1, sz, B.FENCE); put(sx, g + 2, sz, B.LANTERN); }
  }
}

function detailRick(world, cx, cz, data) {
  const put = chunkPut(cx, cz, data), s = world.seed;
  carveCaves(world, cx, cz, data);
  const JUNK = [B.ALIEN_METAL, B.COBBLE, B.PLANKS, B.WOOL_BLACK, B.FURNACE, B.STONE, B.TERRA_BROWN, B.ALIEN_METAL, B.WINDOW];
  // crashed ship hulks, half sunk in the gravel, rusted and torn open
  scatter(world, cx, cz, 72, 330, 14, 0.6, (x, z, r) => {
    const g = planetHeight(world, x, z), L = 8 + Math.floor(r(0) * 5), along = r(1) > 0.5;
    const P = (a, w, y, id) => put(along ? x + a : x + w, y, along ? z + w : z + a, id);
    for (let a = -L; a <= L; a++) for (let w = -4; w <= 4; w++) for (let dy = -3; dy <= 4; dy++) {
      const d = Math.sqrt((a / L) ** 2 + (w / 3.4) ** 2 + (dy / 3.2) ** 2); if (d > 1) continue;
      const shell = d > 1 - 1.2 / 3.2, torn = dy > 0 && hash3(x + a, dy, z + w, s) < 0.28;
      P(a, w, g + dy, shell && !torn ? (Math.abs(a) < L - 2 && dy === 1 && Math.abs(w) >= 2 && a % 3 === 0 ? B.WINDOW : hash3(x + a, dy + 50, z + w, s) < 0.25 ? B.TERRA_BROWN : B.ALIEN_METAL) : 0);
    }
    for (const w of [-1, 1]) { P(-L - 1, w, g, B.GLOW); P(-L, w, g, B.STONE); }
    for (let y = 1; y <= 4; y++) P(-L + 2, 0, g + 3 + y, y === 4 ? B.GLOW : B.ALIEN_METAL);
    for (let i = 0; i < 6; i++) { const a = Math.round((r(i + 2) - 0.5) * L * 3), w = Math.round((r(i + 9) - 0.5) * 14); P(a, w, planetHeight(world, along ? x + a : x + w, along ? z + w : z + a) + 1, JUNK[i % 3]); }
  });
  // junk towers
  scatter(world, cx, cz, 24, 340, 3, 0.6, (x, z, r) => {
    const g = planetHeight(world, x, z), n = 5 + Math.floor(r(0) * 10);
    for (let y = 1; y <= n; y++) for (let w = 0; w < 4; w++) {
      const id = JUNK[Math.floor(hash3(x + (w & 1), g + y, z + (w >> 1), s) * JUNK.length)];
      if (y < n || w === 0) put(x + (w & 1), g + y, z + (w >> 1), id);
    }
    for (let i = 0; i < 3; i++) { const y = g + 2 + Math.floor(r(i + 1) * (n - 2)), side = Math.floor(r(i + 4) * 4); put(x + [2, -1, 0, 1][side], y, z + [0, 1, 2, -1][side], JUNK[i + 2]); }
  });
  // radio masts with blinking tips
  scatter(world, cx, cz, 120, 350, 4, 0.6, (x, z) => {
    const g = planetHeight(world, x, z);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) put(x + dx, g + 1, z + dz, B.COBBLE);
    for (let y = 2; y <= 19; y++) put(x, g + y, z, B.FENCE);
    for (const y of [7, 12, 17]) for (let k = -2; k <= 2; k++) if (k) { put(x + k, g + y, z, B.ALIEN_METAL); }
    put(x, g + 20, z, B.GLOW); put(x - 2, g + 18, z, B.LANTERN); put(x + 2, g + 18, z, B.LANTERN);
  });
  // tyre piles
  scatter(world, cx, cz, 19, 360, 4, 0.45, (x, z, r) => {
    const n = 1 + Math.floor(r(0) * 3);
    for (let k = 0; k < 2; k++) { const px = x + k * 3, pz = z + k, g = planetHeight(world, px, pz); for (let y = 1; y <= (k ? 1 : n); y++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) put(px + dx, g + y, pz + dz, dx || dz ? B.WOOL_BLACK : 0); }
  });
}

function detailGlacia(world, cx, cz, data) {
  const put = chunkPut(cx, cz, data), s = world.seed, lake = (x, z) => planetHeight(world, x, z) <= 31;
  carveCaves(world, cx, cz, data);
  // frosted spruces
  scatter(world, cx, cz, 12, 400, 4, 0.55, (x, z, r) => {
    if (lake(x, z)) return;
    const g = planetHeight(world, x, z), n = 5 + Math.floor(r(0) * 4);
    for (let y = 1; y <= n; y++) put(x, g + y, z, B.SPRUCE_LOG);
    for (let k = 0; k <= n - 2; k++) {
      const y = g + 3 + k, R = Math.max(0.6, (n - 2 - k) * 0.55 + (k % 2) * 0.6);
      for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) if ((dx || dz) && Math.hypot(dx, dz) <= R) put(x + dx, y, z + dz, hash3(x + dx, y, z + dz, s) < 0.35 ? B.SNOW_BLOCK : B.SPRUCE_LEAVES);
    }
    put(x, g + n + 1, z, B.SPRUCE_LEAVES); put(x, g + n + 2, z, B.SNOW_BLOCK);
  });
  // tall ice spires
  scatter(world, cx, cz, 44, 410, 5, 0.5, (x, z, r) => {
    if (lake(x, z)) return;
    const g = planetHeight(world, x, z), R = 1.6 + r(0) * 1.8, n = 12 + Math.floor(r(1) * 14), lx = (r(2) - 0.5) * 0.25, lz = (r(3) - 0.5) * 0.25;
    for (let y = 0; y <= n; y++) {
      const rad = R * (1 - y / n) ** 0.8 + 0.3, ox2 = Math.round(lx * y), oz2 = Math.round(lz * y);
      for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) { const d = Math.hypot(dx, dz); if (d <= rad) put(x + dx + ox2, g + y, z + dz + oz2, d > rad - 0.8 && hash3(x + dx, y, z + dz, s) < 0.5 ? B.ICE : B.PACKED_ICE); }
    }
  });
  // ice arches
  scatter(world, cx, cz, 110, 420, 15, 0.5, (x, z, r) => { if (!lake(x, z)) arch(world, put, x, z, r(0) > 0.5, 7 + Math.floor(r(1) * 6), 6 + Math.floor(r(2) * 5), y => (y & 3) === 0 ? B.ICE : B.PACKED_ICE); });
  // a broken snow-block shelter with a lamp still lit inside
  scatter(world, cx, cz, 120, 430, 7, 0.6, (x, z, r) => {
    if (lake(x, z)) return;
    const g = planetHeight(world, x, z);
    blob(put, x, g, z, 4.5, 4.2, 4.5, (dx, dy, dz, d) => dy < 0 ? undefined : d > 0.78 ? (dy > 2 && hash3(x + dx, g + dy, z + dz, s) < 0.35 ? 0 : B.SNOW_BLOCK) : 0);
    for (let t = 3; t <= 6; t++) for (let y = 1; y <= 3; y++) for (let w = -1; w <= 1; w++) put(x + t, g + y, z + w, (w === 0 && y < 3) || t > 5 ? 0 : B.SNOW_BLOCK);
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) put(x + dx, g, z + dz, B.WOOL_BLUE);
    put(x, g + 1, z - 2, B.LANTERN); put(x - 2, g + 1, z, B.WOOL_WHITE);
  });
  // crystal clusters
  scatter(world, cx, cz, 28, 440, 3, 0.5, (x, z, r) => {
    if (lake(x, z)) return;
    const g = planetHeight(world, x, z), n = 2 + Math.floor(r(0) * 3);
    for (let y = 1; y <= n; y++) put(x, g + y, z, B.CRYSTAL);
    for (const [dx, dz, k] of [[1, 1, 0], [-1, 1, 1], [1, -1, 2], [-1, -1, 3]]) for (let y = 1; y <= 1 + Math.floor(r(k + 1) * 2); y++) put(x + dx * (y > 1 ? 2 : 1), g + y, z + dz * (y > 1 ? 2 : 1), B.CRYSTAL);
  });
}

function detailVerdant(world, cx, cz, data) {
  const put = chunkPut(cx, cz, data), s = world.seed;
  carveCaves(world, cx, cz, data);
  // still ponds in the hollows
  scatter(world, cx, cz, 46, 500, 8, 0.5, (x, z, r) => {
    const R = 4 + r(0) * 3; let g = planetHeight(world, x, z);
    for (let i = 0; i < 8; i++) g = Math.min(g, planetHeight(world, x + Math.round(Math.cos(i * 0.785) * (R + 1)), z + Math.round(Math.sin(i * 0.785) * (R + 1))));
    for (let dz = -8; dz <= 8; dz++) for (let dx = -8; dx <= 8; dx++) {
      const d = Math.hypot(dx, dz) / (R * (1 + 0.15 * world.n1.n2((x + dx) / 5, (z + dz) / 5))); if (d >= 1) continue;
      const h = planetHeight(world, x + dx, z + dz);
      for (let y = g + 1; y <= h + 1; y++) put(x + dx, y, z + dz, 0);
      put(x + dx, g, z + dz, B.WATER); if (d < 0.7) put(x + dx, g - 1, z + dz, B.WATER); put(x + dx, d < 0.7 ? g - 2 : g - 1, z + dz, B.DIRT);
    }
  });
  // jungle giants with hanging vines and root buttresses
  scatter(world, cx, cz, 11, 510, 5, 0.55, (x, z, r) => {
    const g = planetHeight(world, x, z); if (world.n2.n2(x / 40, z / 40) > 0.25 && r(5) < 0.5) return;
    const n = 7 + Math.floor(r(0) * 7), big = r(1) > 0.7;
    for (let y = 1; y <= n; y++) for (let w = 0; w < (big ? 4 : 1); w++) put(x + (w & 1), g + y, z + (w >> 1), B.JUNGLE_LOG);
    for (const [dx, dz] of [[-1, 0], [big ? 2 : 1, 0], [0, -1], [0, big ? 2 : 1]]) put(x + dx, g + 1, z + dz, B.JUNGLE_LOG);
    const R = big ? 4.2 : 3;
    blob(put, x + (big ? 0.5 : 0), g + n + 1, z + (big ? 0.5 : 0), R, 1.8, R, B.JUNGLE_LEAVES);
    for (let i = 0; i < 6; i++) {
      const a = r(i + 2) * 6.28, px = x + Math.round(Math.cos(a) * (R - 0.6)), pz = z + Math.round(Math.sin(a) * (R - 0.6)), L = 2 + Math.floor(r(i + 8) * 5);
      for (let k = 1; k <= L; k++) put(px, g + n + 1 - k, pz, B.JUNGLE_LEAVES);
    }
  });
  // mossy boulders with ferns on top
  scatter(world, cx, cz, 23, 520, 3, 0.5, (x, z, r) => {
    const g = planetHeight(world, x, z), R = 1.3 + r(0) * 1.4;
    blob(put, x, g + R * 0.4, z, R * 1.2, R * 0.9, R, (dx, dy) => dy >= 0 ? B.MOSSY_COBBLE : B.COBBLE);
    put(x, g + Math.round(R * 0.4 + R * 0.9) + 1, z, B.FERN);
  });
  // overgrown shrine ruins: a ring of broken pillars, a fallen one, a carved floor with a glow at its heart
  scatter(world, cx, cz, 100, 530, 9, 0.6, (x, z, r) => {
    const g = planetHeight(world, x, z);
    for (let dz = -7; dz <= 7; dz++) for (let dx = -7; dx <= 7; dx++) { const d = Math.hypot(dx, dz); if (d > 7.5) continue; put(x + dx, g, z + dz, d < 2 ? B.CHISELED : hash3(x + dx, 6, z + dz, s) < 0.5 ? B.MOSSY_BRICK : B.LUSH_GRASS); for (let y = 1; y <= 9; y++) put(x + dx, g + y, z + dz, 0); }
    put(x, g + 1, z, B.CHISELED); put(x, g + 2, z, B.GLOW);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * 6.28, px = x + Math.round(Math.cos(a) * 6), pz = z + Math.round(Math.sin(a) * 6), n = 2 + Math.floor(r(i) * 6);
      for (let y = 1; y <= n; y++) put(px, g + y, pz, [B.MOSSY_BRICK, B.STONE_BRICK, B.CRACKED_BRICK][Math.floor(hash3(px, g + y, pz, s) * 3)]);
      if (n >= 6) { put(px, g + n + 1, pz, B.CHISELED); put(px, g + n + 2, pz, B.JUNGLE_LEAVES); }
    }
    const a = r(9) * 6.28; for (let t = 2; t <= 6; t++) put(x + Math.round(Math.cos(a) * t + 2), g + 1, z + Math.round(Math.sin(a) * t - 3), B.MOSSY_BRICK);
  });
}

function detailEmber(world, cx, cz, data) {
  const put = chunkPut(cx, cz, data), s = world.seed, dry = (x, z) => planetHeight(world, x, z) >= POOL_Y + 1 && Math.hypot(x - 90, z + 70) > 50;
  carveCaves(world, cx, cz, data, true);
  // fields of dark stone columns
  scatter(world, cx, cz, 22, 600, 5, 0.5, (x, z, r) => {
    if (!dry(x, z)) return;
    for (let i = 0; i < 12; i++) {
      const px = x + Math.round((r(i) - 0.5) * 7), pz = z + Math.round((r(i + 20) - 0.5) * 7), g = planetHeight(world, px, pz), n = 2 + Math.floor(r(i + 40) * 7);
      if (g < POOL_Y) continue;
      for (let y = 1; y <= n; y++) put(px, g + y, pz, y === n ? B.OBSIDIAN : B.COBBLE);
    }
  });
  // fire vents: little cones with magma rising up their throats
  scatter(world, cx, cz, 26, 610, 4, 0.55, (x, z, r) => {
    if (!dry(x, z)) return;
    const g = planetHeight(world, x, z), n = 3 + Math.floor(r(0) * 3);
    for (let y = 1; y <= n; y++) { const R = (n - y + 1) * 0.9; for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) { const d = Math.hypot(dx, dz); if (d <= R) put(x + dx, g + y, z + dz, d < 0.5 ? B.GLOW : hash3(x + dx, y, z + dz, s) < 0.3 ? B.OBSIDIAN : B.TERRA_BROWN); } }
    put(x, g + n, z, 0); put(x, g + n - 1, z, B.GLOW);
  });
  // burnt trees
  scatter(world, cx, cz, 15, 620, 4, 0.5, (x, z, r) => {
    if (!dry(x, z)) return;
    const g = planetHeight(world, x, z), n = 4 + Math.floor(r(0) * 4);
    for (let y = 1; y <= n; y++) put(x, g + y, z, B.WOOL_BLACK);
    for (let i = 0; i < 3; i++) { const [dx, dz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(r(i + 1) * 4)], y = g + n - 1 - i; put(x + dx, y, z + dz, B.WOOL_BLACK); put(x + dx * 2, y + 1, z + dz * 2, B.WOOL_BLACK); }
  });
  // an abandoned forge: brick floor, broken walls, furnaces, an obsidian anvil and a glowing trough, a tall chimney
  scatter(world, cx, cz, 140, 630, 8, 0.6, (x, z, r) => {
    if (!dry(x, z)) return;
    const g = planetHeight(world, x, z);
    for (let dz = -4; dz <= 4; dz++) for (let dx = -4; dx <= 4; dx++) {
      put(x + dx, g, z + dz, B.STONE_BRICK); for (let y = 1; y <= 6; y++) put(x + dx, g + y, z + dz, 0);
      if (Math.abs(dx) === 4 || Math.abs(dz) === 4) { const hh = dz === 4 && Math.abs(dx) <= 1 ? 0 : 1 + Math.floor(hash3(x + dx, 7, z + dz, s) * 4); for (let y = 1; y <= hh; y++) put(x + dx, g + y, z + dz, hash3(x + dx, y, z + dz, s) < 0.4 ? B.CRACKED_BRICK : B.STONE_BRICK); }
    }
    put(x - 3, g + 1, z - 3, B.FURNACE); put(x - 2, g + 1, z - 3, B.FURNACE); put(x + 1, g + 1, z, B.OBSIDIAN);
    for (let t = -2; t <= 2; t++) put(x + 3, g, z + t, B.GLOW);
    for (let y = 1; y <= 11; y++) for (let w = 0; w < 4; w++) put(x - 3 + (w & 1), g + 1 + y, z - 3 + (w >> 1), y > 10 ? 0 : B.STONE_BRICK);
    put(x - 3, g + 11, z - 3, B.GLOW);
  });
}

// Nimbara's islands get a big cloud-willow each, vines under them, waterfalls off the edge, and the sky between
// them holds drifting crystal rocks and cloud puffs you can stand on. One island carries an old sky shrine.
function detailNimbara(world, cx, cz, data) {
  const put = chunkPut(cx, cz, data), s = world.seed, ox = cx * CS, oz = cz * CS;
  const shrine = world._shrine || (world._shrine = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1]].find(([i, j]) => isleList(world, i, j)) || [9, 9]);
  for (let gz = Math.floor((oz - 30) / ISLE_CELL); gz <= Math.floor((oz + CS + 30) / ISLE_CELL); gz++)
    for (let gx = Math.floor((ox - 30) / ISLE_CELL); gx <= Math.floor((ox + CS + 30) / ISLE_CELL); gx++) {
      const I = isleList(world, gx, gz); if (!I || (gx === 0 && gz === 0)) continue;
      const x = Math.round(I.x), z = Math.round(I.z), top = isleTop(world, x, z); if (top === null) continue;
      if (gx === shrine[0] && gz === shrine[1]) {
        for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) { const d = Math.hypot(dx, dz); if (d > 5.4) continue; put(x + dx, top, z + dz, d < 1.5 ? B.CHISELED : B.STONE_BRICK); for (let y = 1; y <= 8; y++) put(x + dx, top + y, z + dz, 0); }
        for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28, px = x + Math.round(Math.cos(a) * 4), pz = z + Math.round(Math.sin(a) * 4); for (let y = 1; y <= 5; y++) put(px, top + y, pz, y === 5 ? B.CHISELED : B.STONE_BRICK); put(px, top + 6, pz, B.LANTERN); }
        put(x, top + 1, z, B.CHISELED); put(x, top + 2, z, B.GLOW); put(x, top + 3, z, B.CRYSTAL); put(x, top + 4, z, B.CRYSTAL);
      } else if (I.R > 8) {
        const n = 7 + Math.floor(hash3(gx, 700, gz, s) * 4);
        for (let y = 1; y <= n; y++) put(x, top + y, z, B.SPRUCE_LOG);
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { put(x + dx * 2, top + n - 1, z + dz * 2, B.SPRUCE_LOG); put(x + dx, top + n - 1, z + dz, B.SPRUCE_LOG); }
        blob(put, x, top + n + 1, z, 4.6, 2.2, 4.6, B.BIRCH_LEAVES);
        for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28, px = x + Math.round(Math.cos(a) * 4), pz = z + Math.round(Math.sin(a) * 4), L = 2 + Math.floor(hash3(gx * 9 + i, 701, gz, s) * 4); for (let k = 1; k <= L; k++) put(px, top + n + 1 - k, pz, B.BIRCH_LEAVES); }
      }
      // a waterfall pouring off one edge
      if (hash3(gx, 702, gz, s) < 0.6) {
        const a = hash3(gx, 703, gz, s) * 6.28, ca = Math.cos(a), sa = Math.sin(a);
        let t = 2; while (t < I.R * 1.6 && isleCol(world, Math.round(x + ca * t), Math.round(z + sa * t))) t++;
        const ex = Math.round(x + ca * t), ez = Math.round(z + sa * t);
        for (let k = Math.floor(t * 0.5); k < t; k++) { const px = Math.round(x + ca * k), pz = Math.round(z + sa * k), c = isleCol(world, px, pz); if (c) { put(px, c.top, pz, B.WATER); put(px, c.top + 1, pz, 0); } }
        for (let y = CLOUD_Y + 1; y <= I.top + 1; y++) put(ex, y, ez, B.WATER);
      }
    }
  // drifting crystal rocks
  scatter(world, cx, cz, 30, 710, 3, 0.45, (x, z, r) => {
    const y = 44 + Math.floor(r(0) * 22), c = isleCol(world, x, z); if (c && c.top > y - 10) return;
    blob(put, x, y, z, 2, 1.4, 2, (dx, dy, dz, d) => dy < 0 && d > 0.6 ? B.STONE : d < 0.4 ? B.GLOW : dy >= 0 ? B.LUSH_GRASS : B.STONE);
    for (let k = 1; k <= 2 + Math.floor(r(1) * 2); k++) put(x, y - 1 - k, z, B.CRYSTAL); put(x + 1, y - 2, z, B.CRYSTAL); put(x, y - 2, z - 1, B.CRYSTAL);
  });
  // cloud puffs
  scatter(world, cx, cz, 34, 720, 7, 0.55, (x, z, r) => {
    const y = 52 + Math.floor(r(0) * 16), rx = 3 + r(1) * 3.5;
    blob(put, x, y, z, rx, 1.5, rx * 0.7, B.WOOL_WHITE); blob(put, x + Math.round(rx * 0.5), y + 1, z, rx * 0.5, 1.2, rx * 0.45, B.WOOL_WHITE);
  });
}
// ---------- Kessa (Cindral's bigger moon) ----------
// Amber dunes over sandstone, with sandstone arches, honeycomb hives glowing from inside and amber crystal spires.
function generateKessa(world, cx, cz, data) {
  const ox = cx * CS, oz = cz * CS, s = world.seed;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z, h = planetHeight(world, wx, wz), streak = world.n3.n2(wx / 40, wz / 12);
    for (let y = 0; y <= h; y++) {
      let id = y === 0 ? B.BEDROCK : y === h ? (streak > 0.4 ? B.TERRA_ORANGE : B.TERRA_YELLOW) : y > h - 3 ? B.SAND : y > h - 8 ? B.SANDSTONE : B.STONE;
      if (id === B.STONE) { const r = hash3(wx, y, wz, s); if (r < 0.012) id = B.GOLD_ORE; else if (r < 0.02) id = B.CRYSTAL; else if (r < 0.03) id = B.IRON; }
      data[(y * CS + z) * CS + x] = id;
    }
    if (Math.hypot(wx, wz) > 24 && hash3(wx, 70, wz, s) < 0.012) put1(data, x, h + 1, z, B.DEAD_BUSH);
  }
  const put = chunkPut(cx, cz, data);
  carveCaves(world, cx, cz, data);
  scatter(world, cx, cz, 90, 800, 14, 0.6, (x, z, r) => arch(world, put, x, z, r(0) > 0.5, 6 + Math.floor(r(1) * 5), 6 + Math.floor(r(2) * 5), y => (y & 1) ? B.SANDSTONE : B.TERRA_YELLOW));
  // honeycomb hives: lumpy amber shells full of holes, lit from inside
  scatter(world, cx, cz, 40, 810, 5, 0.55, (x, z, r) => {
    const g = planetHeight(world, x, z), R = 2.5 + r(0) * 1.5;
    blob(put, x, g + R * 0.7, z, R, R * 1.2, R, (dx, dy, dz, d) => d > 0.7 ? (hash3(x + dx, g + dy, z + dz, s) < 0.22 ? 0 : B.TERRA_YELLOW) : d < 0.3 ? B.GLOW : 0);
  });
  // amber crystal spires
  scatter(world, cx, cz, 26, 820, 3, 0.5, (x, z, r) => {
    const g = planetHeight(world, x, z), n = 3 + Math.floor(r(0) * 5);
    for (let y = 1; y <= n; y++) put(x, g + y, z, y === n ? B.GLOW : B.TERRA_ORANGE);
    for (const [dx, dz, k] of [[1, 0, 1], [0, 1, 2], [-1, -1, 3]]) for (let y = 1; y <= 1 + Math.floor(r(k) * 2); y++) put(x + dx, g + y, z + dz, B.TERRA_ORANGE);
  });
  stampBase(world, cx, cz, data);
  return data;
}
// ---------- Tumble (Cindral's little moon) ----------
// Lumpy rubble, piles of boulders, balancing rocks, ice in the crater bottoms and frosty geysers.
function generateTumble(world, cx, cz, data) {
  const ox = cx * CS, oz = cz * CS, s = world.seed;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z, h = planetHeight(world, wx, wz), cr = craterAt(world, wx, wz), patch = world.n3.n2(wx / 16, wz / 16);
    for (let y = 0; y <= h; y++) {
      let id = y === 0 ? B.BEDROCK : y === h ? (cr < -2 ? B.PACKED_ICE : patch > 0.3 ? B.COBBLE : patch < -0.3 ? B.MOON_ROCK : B.GRAVEL) : y > h - 3 ? B.GRAVEL : B.STONE;
      if (id === B.STONE) { const r = hash3(wx, y, wz, s); if (r < 0.015) id = B.IRON; else if (r < 0.022) id = B.DIAMOND_ORE; else if (r < 0.04) id = B.PACKED_ICE; }
      data[(y * CS + z) * CS + x] = id;
    }
  }
  const put = chunkPut(cx, cz, data);
  carveCaves(world, cx, cz, data);
  // boulder piles
  scatter(world, cx, cz, 14, 830, 4, 0.65, (x, z, r) => {
    for (let i = 0; i < 3; i++) { const px = x + Math.round((r(i) - 0.5) * 5), pz = z + Math.round((r(i + 3) - 0.5) * 5), R = 0.9 + r(i + 6) * 1.6; blob(put, px, planetHeight(world, px, pz) + R * 0.5, pz, R, R * 0.85, R, i ? B.COBBLE : B.STONE); }
  });
  // balancing rocks: a big round stone on a thin neck
  scatter(world, cx, cz, 34, 840, 4, 0.5, (x, z, r) => {
    const g = planetHeight(world, x, z), n = 2 + Math.floor(r(0) * 3), R = 1.8 + r(1);
    for (let y = 1; y <= n; y++) put(x, g + y, z, B.STONE);
    blob(put, x, g + n + R, z, R, R * 0.9, R * 1.1, B.MOON_ROCK);
  });
  // frost geysers: an ice cone with a vent of ice up the middle
  scatter(world, cx, cz, 30, 850, 3, 0.5, (x, z, r) => {
    const g = planetHeight(world, x, z), n = 3 + Math.floor(r(0) * 3);
    for (let y = 1; y <= n; y++) { const R = (n - y + 1) * 0.7; for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (Math.hypot(dx, dz) <= R) put(x + dx, g + y, z + dz, dx || dz ? B.PACKED_ICE : B.ICE); }
    for (let y = n + 1; y <= n + 3; y++) put(x, g + y, z, B.ICE);
  });
  stampBase(world, cx, cz, data);
  return data;
}
// ---------- the Ring of Nimbara ----------
// Shards of rock and ice drifting at different heights over a pale sea of ring dust (you can stand on the dust).
// The landing pad's shard is a big flat one at the middle.
const DUST_Y = 16, SHARD_CELL = 30;
function shardList(world, gx, gz) {
  const s = world.seed;
  if (gx === 0 && gz === 0) return { x: 0, z: 0, R: 28, top: 34 };
  if (hash3(gx, 860, gz, s) > 0.85) return null;
  return { x: (gx + 0.2 + hash3(gx, 861, gz, s) * 0.6) * SHARD_CELL, z: (gz + 0.2 + hash3(gx, 862, gz, s) * 0.6) * SHARD_CELL, R: 4 + hash3(gx, 863, gz, s) * 9, top: 26 + Math.floor(hash3(gx, 864, gz, s) * 26), ice: hash3(gx, 865, gz, s) < 0.45 };
}
function shardCol(world, x, z) {
  let best = null;
  const gx = Math.floor(x / SHARD_CELL), gz = Math.floor(z / SHARD_CELL);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const I = shardList(world, gx + i, gz + j); if (!I) continue;
    const d = Math.hypot(x - I.x, z - I.z) / (I.R * (1 + 0.25 * world.n1.n2(x / 6, z / 6))); if (d >= 1) continue;
    const top = I.top + Math.round((1 - d) * 1.5), bot = I.top - Math.round(2 + (1 - d * d) * I.R * 1.1);
    if (!best || top > best.top) best = { top, bot, ice: I.ice };
  }
  return best;
}
function generateHalo(world, cx, cz, data) {
  const ox = cx * CS, oz = cz * CS, s = world.seed;
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z;
    data[z * CS + x] = B.BEDROCK;
    for (let y = 1; y <= DUST_Y; y++) data[(y * CS + z) * CS + x] = y === DUST_Y ? B.MOON_DUST : B.MOON_ROCK;
    const c = shardCol(world, wx, wz); if (!c) { if (hash3(wx, 870, wz, s) < 0.004) put1(data, x, DUST_Y + 1, z, B.CRYSTAL); continue; }
    for (let y = Math.max(DUST_Y + 2, c.bot); y <= c.top; y++) {
      let id = y === c.top ? (c.ice ? B.SNOW_BLOCK : B.MOON_DUST) : c.ice ? (y > c.top - 3 ? B.PACKED_ICE : B.ICE) : B.MOON_ROCK;
      if (id === B.MOON_ROCK) { const r = hash3(wx, y, wz, s); if (r < 0.03) id = B.CRYSTAL; else if (r < 0.045) id = B.IRON; }
      data[(y * CS + z) * CS + x] = id;
    }
    if (c.bot > DUST_Y + 3 && hash3(wx, 871, wz, s) < 0.06) put1(data, x, c.bot - 1, z, c.ice ? B.ICE : B.CRYSTAL);
  }
  const put = chunkPut(cx, cz, data);
  // crystal spires standing on the shards
  scatter(world, cx, cz, 18, 880, 3, 0.45, (x, z, r) => {
    const c = shardCol(world, x, z); if (!c) return;
    const n = 3 + Math.floor(r(0) * 6);
    for (let y = 1; y <= n; y++) put(x, c.top + y, z, y % 4 === 0 ? B.GLOW : B.CRYSTAL);
    put(x + 1, c.top + 1, z, B.CRYSTAL); put(x, c.top + 1, z - 1, B.CRYSTAL);
  });
  // small ice chunks drifting between the shards
  scatter(world, cx, cz, 22, 890, 2, 0.4, (x, z, r) => {
    const y = 40 + Math.floor(r(0) * 24), c = shardCol(world, x, z); if (c && c.top > y - 6) return;
    blob(put, x, y, z, 1.4, 1, 1.2, (dx, dy) => dy > 0 ? B.SNOW_BLOCK : B.PACKED_ICE);
  });
  stampBase(world, cx, cz, data);
  return data;
}
export function planetSpawn() { return { x: 0.5, y: 36, z: 13.5 }; }

// ---------- the aliens ----------
// Everybody up here is chill. Each has a name, a vibe, some things to say, and maybe a trade.
export const ALIENS = {
  zorp: { name: 'Zorp', title: 'Crashed pilot', col: 0 },
  blorp: { name: 'Blorp', title: 'DJ of Lumen', col: 1, dim: 'moon', at: [-3, -4],
    hi: ['*nodding to a beat you cannot hear* Ayyy, a new face! Welcome to the Lumen Lounge, demon!', 'You hear that bassline? That\'s the moon, baby. The moon is the bassline.'],
    talk: [['What\'s this place?', 'The Lumen Lounge! Best spot in the system. Low gravity, no rent, and the view of your planet is unreal. Look up! That blue thing is home.'],
      ['How do you know Zorp?', 'ZORP?! He\'s alive?! Man, he went for snacks like three moons ago. Tell him the lounge misses him. And he owes me twelve Moon Cheese.'],
      ['Any tips for a space rookie?', 'Jump. Seriously, just jump around. Gravity\'s a third of what you\'re used to. Also, the crystals in the craters? Pretty AND useful.']] },
  quixx: { name: 'Quixx', title: 'Trader (chill prices)', col: 3, dim: 'moon', at: [4, -2],
    hi: ['Welcome, welcome! Quixx\'s Cosmic Goods. Everything\'s negotiable except the prices.', 'A customer! Or a friend. Same thing up here, really.'],
    talk: [['What do you sell?', 'Rocket Fuel, mostly. Everybody needs fuel. Bring me Crystals or Moon Cheese and we\'ll work something out.']],
    trades: [{ give: [IT.ROCKET_FUEL, 4], cost: [B.CRYSTAL, 1] }, { give: [IT.SPACE_SNACK, 3], cost: [IT.MOON_CHEESE, 2] }, { give: [IT.DIAMOND, 1], cost: [B.CRYSTAL, 3] }] },
  nebby: { name: 'Nebby', title: 'Stargazer', col: 2, dim: 'moon', at: [-6, 3],
    hi: ['Shhh... I\'m counting the stars. 4,000,812... 4,000,813...', 'Oh, hello. Did you know you\'re made of stardust? Well, star-blocks.'],
    talk: [['What\'s out there?', 'Cindral, the red one, the other way from here. Frostmere if you like snow, Mossvane if you like mushrooms, Emberwake if you like being on fire. And Nimbara, the giant with the ring: no ground at all, just islands floating on clouds. I fell off one. Twice.'],
      ['Why is everyone so chill?', 'No bills. No Shades. No gravity to speak of. And honestly? We decided to be. That\'s the whole secret, demon.']] },
  glorbo: { name: 'Glorbo', title: 'Lounge bouncer', col: 4, dim: 'moon', at: [2, 8],
    hi: ['Name\'s Glorbo. I keep the vibes safe. Your vibes are... *squints* ...approved.', 'Easy there, cube-friend. No running in the lounge. Hopping is fine.'],
    talk: [['Is there a dress code?', 'Shoes optional. Antennae optional. Bad vibes? Not optional. Leave \'em outside.']],
    lift: true },
  vexa: { name: 'Vexa', title: 'Sunset painter', col: 3, dim: 'rubra', at: [-3, -4],
    hi: ['Oh, perfect timing! The sunset on Cindral lasts six hours. I\'m painting all of it.', 'Welcome to Cindral! Red sand, red rocks, red everything. I\'m obsessed.'],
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
  // The Mwahri of Amoretta. They pair up and link pinkies. All day. Very loudly.
  // Rick and Morty live on their own planet. With a Claude API key they're run by a real Claude agent (js/agents.js).
  rick: { name: "Rick", title: "Scientist (genius, allegedly)", col: 0, dim: "rick", at: [-2, -6], species: "rm", hi: ["What. I'm busy."], talk: [] },
  morty: { name: "Morty", title: "Rick's grandson", col: 1, dim: "rick", at: [2, -5], species: "rm", hi: ["Oh, h-hey!"], talk: [] },
  pk0: { name: "Auntie Mwah", title: "Island greeter", col: 0, dim: "amora", at: [0, 8], species: "pinky", lift: true,
    hi: ["Welcome to Amoretta, sweetie! Please keep your pinkies to yourself until you've been introduced.", "Oh! A visitor! Don't stare, darling, they're having a moment."],
    talk: [["What is everyone DOING?", "Pinky linking, darling. Two Mwahri hook their little fingers together and... *fans self* ...well. It's the most intimate thing a Mwahri can do. They do it ALL day."],
      ["Why is it called Amoretta?", "Amor-ETTA! A little bit of love, flowing between our pinkies! Every planet has a name, sweetie, and ours is the only one that BLUSHES. *clutches pearls*"],
      ["Why is everyone moaning?", "Have you ever had your pinky PROPERLY held? No? Then you wouldn't understand. Mmmm. Sorry. Just thinking about it."],
      ["What's the giant heart for?", "That's the Great Heart. Every Mwahri couple links pinkies under it on their first date. Some of them never unlink. Glorp and Blimbo have been going for nine years."]] },
  pk1: { name: "Smoochie", title: "Hopeless romantic", col: 0, dim: "amora", at: [-8, 2], species: "pinky",
    hi: ["Ah! Excuse us! We were in the middle of... *unhooks pinky, blushing* ...nothing. What do you want?", "*still breathing heavily* Mmm-hello. Hi. Yes. Hi."],
    talk: [["Are you two together?", "Wooch and I have been pinky-linked for three whole years. We only stop to eat. And sometimes not even then."]] },
  pk2: { name: "Wooch", title: "Smoochie's other pinky", col: 1, dim: "amora", at: [-7, 2], species: "pinky",
    hi: ["Can a guy get some privacy? We're LINKING here.", "*hides pinky behind back* You didn't see anything."],
    talk: [["What's so great about pinkies?", "It's the smallest finger. The most vulnerable. When you give someone your pinky, you give them EVERYTHING. ...Also it tickles."]] },
  pk3: { name: "Lulu", title: "Poet", col: 2, dim: "amora", at: [6, 4], species: "pinky",
    hi: ["Ohhh, a stranger watching us link. How... scandalous. I'm writing a poem about it.", "Mmm~ oh! Hello. Sorry. I get carried away."],
    talk: [["Can I hear a poem?", "*clears throat* Your pinky, so slender... my pinky, so tender... together, forever, in pinky surrender. *wipes a tear* ...it's a work in progress."]] },
  pk4: { name: "Mimbo", title: "Lulu's muse", col: 0, dim: "amora", at: [7, 4], species: "pinky",
    hi: ["Hi! I don't really get Lulu's poems but I LOVE the pinky part.", "*waves with the wrong hand so the pinky stays linked*"],
    talk: [["Do you ever get tired?", "Tired? Of THIS? *wiggles pinky* Never. My thumb gets jealous sometimes though."]] },
  pk5: { name: "Kissa", title: "Pinky stretcher", col: 1, dim: "amora", at: [-3, -5], species: "pinky",
    hi: ["*stretching pinky* You gotta warm up first. Rookies pull a pinky and they're out for a week.", "We were JUST getting to the good part!"],
    talk: [["Is there technique to it?", "Hook, squeeze, wiggle, hold. Then the double-hook if you're feeling WILD. Never, EVER do the thumb. That's disgusting."]] },
  pk6: { name: "Bopp", title: "Kissa's partner", col: 2, dim: "amora", at: [-2, -5], species: "pinky",
    hi: ["Bopp! That's my name AND the noise my heart makes when Kissa grabs my pinky.", "*panting* sorry... we were... linking... very hard."],
    talk: [["How did you two meet?", "Our pinkies touched by accident reaching for the same snack. We've been linked ever since. The snack is still there."]] },
  pk7: { name: "Fluffo", title: "Beach romantic", col: 0, dim: "amora", at: [26, 18], species: "pinky",
    hi: ["Sunset, sea breeze, and a pinky in my pinky. Life is perfect. Now go away, please.", "*sighs dreamily* ...oh, are you still here?"],
    talk: [["Why the beach?", "The waves go in, the waves go out... just like our pinkies. Mmmm."]] },
  pk8: { name: "Dumpling", title: "Fluffo's sweetie", col: 1, dim: "amora", at: [27, 18], species: "pinky",
    hi: ["Hiii! Have you met Fluffo? He has the most incredible pinky on the island. I'm not biased.", "Shh, we're in the zone."],
    talk: [["Is it really that good?", "*nods so fast her antennae wobble* You have NO idea. Earth people link with their whole HAND?? Barbaric. Too much finger."]] },
  pk9: { name: "Nuzzle", title: "Island DJ (slow jams only)", col: 2, dim: "amora", at: [-24, -20], species: "pinky",
    hi: ["*slow jam playing* Welcome to the vibe. Grab a pinky. Any pinky.", "Mmm, this next track is for all the linkers out there."],
    talk: [["What kind of music is this?", "Pinky-wave. Very slow. Lots of sighing. Snuggs does the sighing."]] },
  pk10: { name: "Snuggs", title: "Professional sigher", col: 0, dim: "amora", at: [-23, -20], species: "pinky",
    hi: ["*long dramatic sigh* ...hello.", "Ohhh~ oh. Oh, a visitor. Hi."],
    talk: [["Why do you sigh so much?", "Because when Nuzzle hooks my pinky, it's either sigh or explode. I choose sigh. Usually."]] },
};
export const PINKY_COLORS = [["#ff8ac8", "#e060a8", "#ffd0ea"], ["#c8a0ff", "#9a70d8", "#ecdcff"], ["#ffb09a", "#e07a6a", "#ffe0d6"]];
// Things the Mwahri say while linked.
export const PINKY_MOANS = ["mmmmm~", "ooooh~ pinky~", "mmm yes... right on the knuckle~", "*pinky squeeze* ohhh~", "ahh~ ahhh~ 💕", "don't you DARE let go~", "your pinky is so... smooth~", "*intense pinky wiggling*", "oh my stars~", "mmm, the double-hook~", "oooh, do the little wiggle again~", "*sigh* ...yes~"];
export const PINKY_BREAK = ["*unhooks* ...whew. I need some water.", "okay. okay. five minutes.", "my pinky is TINGLING", "*stretches pinky* be right back, baby"];
export const PINKY_POUT = ["...pinky? come back~", "*holds pinky out sadly*", "it's so cold without you~"];
export const ALIEN_COLORS = [['#7ee07a', '#5ab856'], ['#b48cff', '#8a64d8'], ['#6ad0ff', '#45a0d0'], ['#ffb36a', '#d88a40'], ['#ff8ad0', '#d060a8']];

export function alienSpots(dim, world, pl) {
  const out = [];
  if (dim === 'earth') {
    const c = alienPos(world.seed, world);
    for (const p of pl) if (Math.hypot(p.x - c.x, p.z - c.z) < 90) { const lo = zorpSpot(world); out.push({ type: 'alien', vid: 'zorp', woolIdx: 0, x: lo.x, z: lo.z }); break; }
  } else for (const [vid, a] of Object.entries(ALIENS)) if (a.dim === dim) out.push({ type: 'alien', vid, woolIdx: a.col, x: a.at[0], y: a.species === 'pinky' ? undefined : 34, z: a.at[1] });
  return out;
}
export function alienProfile(m) { const a = ALIENS[m.vid] || ALIENS.zorp; return { name: a.name, title: a.title, trait: 'alien', h: 0 }; }

// Zorp's conversation. The first thing he says is always the same.
export function alienTree(m, pr, T, ctx) {
  const st = T.state.flags, pick = a => a[Math.floor(Math.random() * a.length)];
  if (ALIENS[m.vid] && ALIENS[m.vid].tree) return ALIENS[m.vid].tree(m, T, ctx); // someone with their own conversation (the Straw Hats: pirate.js)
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
  const herb = () => ({ text: 'This? Moon herb. Grows by the crystals up on Lumen, the moon. Totally normal up there. Down here? ...I don\'t know your laws, demon, and I\'m choosing not to learn them.',
    opts: [{ label: 'wait. the MOON?', go: () => upWhere() }, { label: 'ok... anyway', go: () => hub('Anyway. *exhales* Whats the word, demon.') }] });
  const upWhere = () => ({ text: 'Up THERE, demon. *points the joint at the sky* Past the clouds. Space! Lumen, the moon, got a whole lounge, Blorp spins records up there. Cindral, the red one, got the best sunsets in the system. Frostmere, Mossvane, Emberwake, Nimbara... and stuff LIVES on them. UFOs cruisin\' around. Everybody\'s chill up there.',
    opts: [{ label: 'i can go to space??', go: () => canGo() }, { label: 'nah you\'re high', go: () => ({ text: 'I mean... yeah. *takes a long puff* But I\'m also right. Both things can be true, demon.', opts: [{ label: 'ok but... i can go to space?', go: () => canGo() }] }) }] });
  const canGo = () => { st.zorpSpace = true; return { text: '*coughs* You... you didn\'t KNOW?? Oh my demon. Yeah! Your sky ain\'t got a ceiling. Just go UP. Keep goin\'. Past the clouds the sky goes black, the stars come out, and boom, you\'re out. Lumen\'s the big gray moon. Can\'t miss it.',
    opts: [{ label: 'how do i fly up there?', go: () => how() }, { label: 'this is a lot', go: () => hub('*pats your shoulder* It\'s a lot. Breathe. ...Whats the word, demon.') }] }; };
  const how = () => {
    if (ctx.creative()) return { text: 'You already float around like a lil\' ghost! Double-tap jump to fly, then just hold jump and go up. Way up. Like, keep holding it. Sprint helps.', opts: [{ label: 'say less', go: () => { ctx.quest('Reach Lumen', 'Fly straight up past the clouds, then find Lumen, the gray moon.'); return hub('Go get \'em, demon. Say hi to Blorp for me.'); } }] };
    const first = !st.zorpFuel; st.zorpFuel = true;
    if (first) { ctx.give(IT.ROCKET_FUEL, 6); ctx.give(IT.STAR_CHART, 1); ctx.give(IT.SPACE_SNACK, 2); ctx.quest('Reach Lumen', 'Hold Rocket Fuel, jump, and keep holding jump. Go straight up!'); }
    return { text: (first ? 'Here. *hands you a bunch of stuff* Rocket Fuel, a star chart, and some snacks for the road. I\'m grounded anyway. Literally. ' : '') +
      'Hold the Rocket Fuel in your hand, jump, and HOLD jump. Whoosh. Each can lasts a few seconds. You can craft more: coal, iron, and that gloom dust the Shades drop. Up there, aim for the gray one. Quixx on Lumen sells fuel too.',
    opts: [{ label: 'thanks Zorp!', go: () => hub('Anytime, demon. *exhales a little cloud shaped like the Moon*') }] };
  };
  const saucer = () => {
    if (st.zorpFix === 'done') return { text: 'She purrs like a space cat now. I\'m gonna leave her here though. It\'s nice here. You\'re here.', opts: [{ label: 'aw', go: () => hub('Anyway. Whats the word, demon.') }] };
    if (ctx.count(B.CRYSTAL) > 0) return { text: 'Is that... a CRYSTAL? Demon. DEMON. That\'s exactly what the core needs.', opts: [{ label: 'here, take it', go: () => {
      ctx.take(B.CRYSTAL, 1); st.zorpFix = 'done'; ctx.give(IT.ROCKET_FUEL, 8); ctx.give(IT.GOLDEN_APPLE, 1); ctx.give(IT.MOON_CHEESE, 3); ctx.questDone();
      return { text: '*slots it in* ...*the saucer hums* YOOO. Here, take this, you earned it. Fuel, a golden apple, and Blorp\'s Moon Cheese. Don\'t tell Blorp.', opts: [{ label: 'nice!', go: () => hub('Whats the word, my demon. ...It\'s "grateful." The word is grateful.') }] };
    } }, { label: 'not yet', go: () => hub('No rush. Nothing\'s ever a rush.') }] };
    st.zorpFix = st.zorpFix || 'asked';
    return { text: 'Needs a Crystal for the core. They grow in the craters up on Lumen, the moon. Or, if you\'re fancy, you can craft one: a diamond with gloom dust on each side. Bring me one and I\'ll make it worth your while.', opts: [{ label: 'i\'ll find one', go: () => hub('*thumbs up* Whats the word, demon.') }] };
  };
  return hub(firstTime ? 'whats the word my demon' : pick(['whats the word my demon', 'whats the word my demon! *waves the joint* You came back!', 'whats the word my demon. *exhales* ...you look different. Taller? No. Same. It\'s the herb.']));
}

function chillAlien(m, T, ctx) {
  const a = ALIENS[m.vid], st = T.state.flags, pick = x => x[Math.floor(Math.random() * x.length)];
  const hub = text => ({ text, opts: [
    ...a.talk.map(([q, ans]) => ({ label: q, go: () => ({ text: ans, opts: [{ label: 'cool', go: () => hub(pick(['Anything else, demon?', 'Mhm. What else?', '*vibes*'])) }] }) })),
    ...(a.trades ? [{ label: 'Let\'s trade.', go: () => trade() }] : []),
    ...(a.species === 'pinky' && m.vid !== 'pk0' ? [{ label: 'Can I link pinkies with you?', go: () => pinky() }] : []),
    ...(a.lift ? [{ label: 'Can you give me a lift back to Earth?', go: () => ({ text: 'Sure thing, demon. Hop in the saucer. Hold on to something. Or don\'t, it\'s more fun.', opts: [{ label: 'Take me home', go: () => { ctx.goHome(); return null; } }, { label: 'Actually, I\'ll stay', go: () => hub('Good call. It\'s nice here.') }] }) }] : []),
    { label: 'Later!', go: () => { ctx.say(m, pick(['Stay chill!', 'Later, demon!', '✌'])); return null; } },
  ] });
  const pinky = () => {
    const tries = st.pinkyTries = (st.pinkyTries || 0) + 1;
    if (tries % 3 === 0 || Math.random() < 0.3) {
      if (ctx.hearts) ctx.hearts(m);
      st.pinkyLinks = (st.pinkyLinks || 0) + 1;
      return { text: pick(["*looks around, then slowly hooks your pinky* ...mmmmm~ oh my. OH MY. *hearts everywhere* ...okay that was nice. Do NOT tell my partner.", "*gasp* On the first meeting?! ...fine. Just a little one. *hooks pinky* ...ooooh~ you've done this before, haven't you."]),
        opts: [{ label: '...was it good for you?', go: () => hub(pick(["*fanning self* I need to sit down.", "Best pinky I've had all hour. Don't let it go to your head."])) }] };
    }
    return { text: pick(["*gasps and hides pinky* We JUST met!", "Sorry, this pinky is spoken for. *gestures at partner, who glares*", "Buy me a Space Snack first, at least.", "Your pinky is... square. I'm not ready for that."]), opts: [{ label: 'fair', go: () => hub('Anything else, sweetie?') }] };
  };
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

// ---------- visuals: stars and planets (the UFOs live in ufo.js) ----------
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
    else if (kind === 'rick') { const spot = noise(x / 3, y / 3, 13) > 0.7; r = spot ? 90 : 120 + n * 50; gg = spot ? 220 : 125 + n * 50; b = spot ? 110 : 115 + n * 40; }
    else if (kind === 'amora') { const land = noise(x / 5, y / 5, 11) > 0.62; if (land) { r = 90 + n * 40; gg = 170 + n * 50; b = 90; } else { r = 220 + n * 30; gg = 110 + n * 50; b = 190 + n * 40; } }
    else if (kind === 'glacia') { const lake = noise(x / 4, y / 4, 21) > 0.66; r = lake ? 120 + n * 40 : 215 + n * 40; gg = lake ? 190 + n * 30 : 230 + n * 25; b = 250; }
    else if (kind === 'verdant') { const cap = rnd(x, y, 22) > 0.97; r = cap ? 230 : 40 + n * 50; gg = cap ? 70 : 110 + n * 80; b = cap ? 60 : 50 + n * 30; }
    else if (kind === 'kessa') { const dune = noise(x / 3, y / 5, 31); r = 200 + n * 50; gg = 140 + n * 40 - dune * 20; b = 60 + n * 20; }
    else if (kind === 'tumble') { const ice = noise(x / 2, y / 2, 32) > 0.72; r = ice ? 200 : 100 + n * 60; gg = ice ? 220 : 92 + n * 55; b = ice ? 235 : 85 + n * 45; }
    else if (kind === 'grand') { const isle = noise(x / 3, y / 3, 41) > 0.74; r = isle ? 90 + n * 60 : 20 + n * 30; gg = isle ? 170 + n * 40 : 110 + n * 60; b = isle ? 80 : 200 + n * 50; }
    else if (kind === 'ember') { const crack = Math.abs(noise(x / 3, y / 3, 23) - 0.5) < 0.05; r = crack ? 255 : 50 + n * 40; gg = crack ? 140 : 30 + n * 25; b = crack ? 40 : 25 + n * 20; }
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

// What hangs in the air on each world, drifting round the camera: v is the wind (blocks/s), sway a wobble,
// soft ones are big hazy puffs, glow ones shine. Plus each sky's own sight (see skyDecor).
const WEATHER = {
  moon: { n: 240, col: [0xc8c8d4, 0x9a9aa8], size: 0.12, op: 0.5, v: [0.3, 0.06, 0.2], sway: 0.3 },
  rubra: { n: 700, col: [0xe0905a, 0xc86a40, 0xf0b080], size: 0.14, op: 0.6, v: [11, 0.4, 4], sway: 1.2 },
  amora: { n: 240, col: [0xff8ac8, 0xffc0e0, 0xffffff], size: 0.24, op: 0.95, v: [0.8, -0.9, 0.3], sway: 1.6 },
  rick: { n: 120, col: [0x8a8070, 0x6a6458], size: 10, op: 0.1, v: [1.2, 0.1, 0.5], sway: 0.4, soft: true },
  glacia: { n: 900, col: [0xffffff, 0xd8ecff], size: 0.16, op: 0.95, v: [0.8, -3.2, 0.4], sway: 0.9 },
  verdant: { n: 320, col: [0xc8ff70, 0x80ffb0, 0xfff090], size: 0.16, op: 0.95, v: [0.2, 0.5, 0.1], sway: 0.8, glow: true },
  ember: { n: 520, col: [0xff7a20, 0xffb040, 0xff5010, 0x706860], size: 0.17, op: 1, v: [0.6, 2.8, 0.3], sway: 0.9, glow: true },
  kessa: { n: 300, col: [0xffc060, 0xe0a040, 0xfff0b0], size: 0.13, op: 0.6, v: [3, 0.2, 1.2], sway: 0.8 },
  tumble: { n: 160, col: [0xb0a8a0, 0xe0f0ff], size: 0.1, op: 0.5, v: [0.2, 0.1, 0.1], sway: 0.2 },
  halo: { n: 400, col: [0xe8e0ff, 0xc8f0ff, 0xffffff], size: 0.12, op: 0.8, v: [0.4, 0.15, 0.2], sway: 0.4, glow: true },
  velorum: { n: 110, col: [0xffffff, 0xf0e0ff], size: 14, op: 0.15, v: [1.6, 0.05, 0.6], sway: 0.3, soft: true },
};
let softTex = null;
function softDot() {
  if (softTex) return softTex;
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return (softTex = new THREE.CanvasTexture(c));
}
function auroraTex() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
  for (let x = 0; x < 128; x++) {
    const k = 0.55 + 0.45 * Math.sin(x * 0.31) * Math.sin(x * 0.07 + 1), gr = g.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, 'rgba(120,80,255,0)'); gr.addColorStop(0.35, `rgba(90,200,255,${0.35 * k})`); gr.addColorStop(0.8, `rgba(80,255,160,${0.8 * k})`); gr.addColorStop(1, 'rgba(80,255,160,0)');
    g.fillStyle = gr; g.fillRect(x, 0, 1, 64);
  }
  return new THREE.CanvasTexture(c);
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
    for (const [k, P] of Object.entries(PLANETS)) {
      if (P.ring) continue;
      const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: planetTexture(k) }, sunDir: { value: this.sunDir.clone() }, atmo: { value: new THREE.Vector3(...P.atmo) }, spin: { value: 0 } }, vertexShader: PLANET_VS, fragmentShader: PLANET_FS });
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat); m.scale.setScalar(P.r); m.position.copy(P.c); m.frustumCulled = false;
      // A soft glow of atmosphere round the edge, so a planet looks like somewhere you could fall into.
      if (k !== 'moon') { const halo = new THREE.Mesh(new THREE.SphereGeometry(1.06, 40, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(...P.atmo), transparent: true, opacity: 0.16, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); halo.frustumCulled = false; m.add(halo); }
      m.visible = false; scene.add(m); this.planets[k] = m;
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.3, 2.1, 64), new THREE.MeshBasicMaterial({ color: 0xc8b0ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, fog: false }));
    ring.rotation.x = Math.PI / 2.4; this.planets.velorum.add(ring);
    this.tmp = new THREE.Vector3(); this.tmp2 = new THREE.Vector3();
    this.wxDim = null; this.wx = null; this.decor = {};
  }
  // Weather particles for the world you're standing on, rebuilt when you change worlds.
  weather(dt, cam, dim) {
    if (dim !== this.wxDim) {
      if (this.wx) { this.scene.remove(this.wx); this.wx.geometry.dispose(); this.wx.material.dispose(); this.wx = null; }
      this.wxDim = dim; const W = WEATHER[dim];
      if (W) {
        const pos = new Float32Array(W.n * 3), col = new Float32Array(W.n * 3), c = new THREE.Color();
        for (let i = 0; i < W.n; i++) { for (let k = 0; k < 3; k++) pos[i * 3 + k] = [cam.x, cam.y, cam.z][k] + (Math.random() - 0.5) * 50; c.setHex(W.col[i % W.col.length]); col.set([c.r, c.g, c.b], i * 3); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        this.wx = new THREE.Points(g, new THREE.PointsMaterial({ size: W.size, map: softDot(), vertexColors: true, transparent: true, opacity: W.op, depthWrite: false, blending: W.glow ? THREE.AdditiveBlending : THREE.NormalBlending }));
        this.wx.frustumCulled = false; this.scene.add(this.wx);
      }
    }
    if (!this.wx) return;
    const W = WEATHER[dim], a = this.wx.geometry.attributes.position, arr = a.array, t = this.t, C = [cam.x, cam.y, cam.z];
    for (let i = 0, j = 0; i < arr.length; i += 3, j++) {
      const sw = Math.sin(t * 1.3 + j * 1.7) * W.sway, spd = 0.6 + (j % 7) * 0.12;
      arr[i] += (W.v[0] * spd + sw) * dt; arr[i + 1] += W.v[1] * spd * dt; arr[i + 2] += (W.v[2] * spd + Math.cos(t * 1.1 + j) * W.sway) * dt;
      for (let k = 0; k < 3; k++) { const d = arr[i + k] - C[k]; if (d > 25) arr[i + k] -= 50; else if (d < -25) arr[i + k] += 50; }
    }
    a.needsUpdate = true;
  }
  // One sight in each sky: Frostmere's aurora, Nimbara's ring, Junkhalo's halo of junk.
  skyDecor(cam, dim, far) {
    const D = Math.min(1900, far * 0.8);
    if (dim === 'halo') dim = 'velorum'; // standing on the ring, it still arcs across the sky
    for (const [k, o] of Object.entries(this.decor)) o.visible = k === dim;
    let o = this.decor[dim];
    if (!o && ['glacia', 'velorum', 'rick'].includes(dim)) {
      o = this.decor[dim] = new THREE.Group(); this.scene.add(o);
      if (dim === 'glacia') {
        const tex = auroraTex();
        for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 48, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.frustumCulled = false; m.userData.i = i; o.add(m); }
      } else if (dim === 'velorum') {
        for (const [a, b, op] of [[1, 1.07, 0.42], [1.09, 1.12, 0.25], [1.14, 1.22, 0.18]]) { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 160), new THREE.MeshBasicMaterial({ color: 0xf0e4ff, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, fog: false })); m.frustumCulled = false; o.add(m); }
        o.rotation.set(1.05, 0.4, 0);
      } else if (dim === 'rick') {
        const N = 2400, p = new Float32Array(N * 3), c = new Float32Array(N * 3);
        for (let i = 0; i < N; i++) { const a = Math.random() * Math.PI * 2, r = 1 + (Math.random() - 0.5) * 0.09, y = (Math.random() - 0.5) * 0.03; p.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3); const b = 0.45 + Math.random() * 0.5; c.set(Math.random() < 0.08 ? [1, 0.8, 0.5] : [b, b * 0.92, b * 0.82], i * 3); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
        const m = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, fog: false, transparent: true, depthWrite: false })); m.frustumCulled = false; o.add(m);
        o.rotation.set(1.2, 0.3, 0.2);
      }
    }
    if (!o) return;
    if (dim === 'glacia') o.children.forEach(m => {
      const i = m.userData.i, p = m.geometry.attributes.position;
      m.position.set(cam.x - 200 + i * 160, cam.y + 260 + i * 30, cam.z - D * 0.55 + i * 140); m.rotation.set(-0.25, i * 0.5 - 0.4, 0);
      for (let v = 0; v < p.count; v++) { const u = (v % 49) / 48, top = v < 49; p.setXYZ(v, (u - 0.5) * 900, top ? 70 : -70, Math.sin(u * 9 + this.t * 0.35 + i * 2) * 70 + Math.sin(u * 23 - this.t * 0.6) * 15 + (top ? 25 : 0)); }
      p.needsUpdate = true; m.material.opacity = 0.4 + 0.2 * Math.sin(this.t * 0.5 + i);
    });
    else if (dim === 'velorum' || dim === 'rick') { o.position.copy(cam); o.scale.setScalar(D); o.rotation.y += 0.00002; }
  }
  // dim: 'earth' | 'space' | 'moon' | 'rubra'. alt: 0..1 how far up the Earth sky the player is.
  update(dt, camera, dim, o = {}) {
    this.t += dt;
    const cam = camera.position, inSpace = dim === 'space', onPlanet = !!PLANETS[dim] && dim !== 'earth';
    const starK = inSpace || onPlanet ? 1 : 0; this.stars.scale.setScalar(Math.min(1, camera.far * 0.95 / 9000));
    this.stars.visible = starK > 0.01; this.stars.position.copy(cam); this.starMat.opacity = starK;
    this.dust.visible = inSpace;
    this.weather(dt, cam, onPlanet ? dim : null); this.skyDecor(cam, onPlanet ? dim : null, camera.far);
    if (inSpace) { const a = this.dust.geometry.attributes.position, arr = a.array; for (let i = 0; i < arr.length; i += 3) for (let k = 0; k < 3; k++) { const c = k === 0 ? cam.x : k === 1 ? cam.y : cam.z; let v = arr[i + k]; if (v - c > 60) v -= 120; else if (v - c < -60) v += 120; arr[i + k] = v; } a.needsUpdate = true; }
    for (const [k, m] of Object.entries(this.planets)) {
      m.material.uniforms.spin.value = this.t * (k === 'earth' ? 0.002 : 0.0006);
      if (inSpace) { m.visible = true; m.position.copy(PLANETS[k].c); m.scale.setScalar(PLANETS[k].r); m.material.uniforms.sunDir.value.copy(this.sunDir); continue; }
      if (onPlanet && k !== dim) {
        // Seen from a planet's surface: draw it where it really is, as seen from the top of this planet in space
        // (the flat world you walk on is the top of the ball, and taking off puts you right there), at its real
        // size. Worlds below the horizon stay hidden, unless there's no ground to hide them (Nimbara, the ring).
        const H0 = PLANETS[dim], from = this.tmp2.copy(H0.c), P = PLANETS[k]; from.y += H0.r;
        const dir = this.tmp.copy(P.c).sub(from), dist = dir.length(); dir.normalize();
        const angR = Math.asin(Math.min(1, P.r / dist)), open = dim === 'velorum' || dim === 'halo';
        if (!open && Math.asin(dir.y) < -angR * 0.7) { m.visible = false; continue; }
        const D = 2600; m.visible = true; m.position.copy(cam).addScaledVector(dir, D); m.scale.setScalar(P.r * D / dist);
        m.material.uniforms.sunDir.value.copy(cam).sub(m.position).normalize().add(this.tmp.set(0.7, 0.35, 0)).normalize(); // (lit mostly from your side, so it never looks like a hole)
        continue;
      }
      m.visible = false;
    }
  }
}
