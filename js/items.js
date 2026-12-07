// Non-block items (ids >= 100): eggs and spawn eggs.
import { BLOCKS } from './blocks.js';
import { mulberry32 } from './noise.js';

export const ITEM_BASE = 100;
export const ITEMS = {};
const defs = [
  [100, 'Egg', 'egg', null, ['#f3e6c8', '#dcc59a']],
  [101, 'Hen Spawn Egg', 'spawn', 'hen', ['#f4f4f0', '#d23b2b']],
  [102, 'Boar Spawn Egg', 'spawn', 'boar', ['#8a5a3a', '#2e1d10']],
  [103, 'Yak Spawn Egg', 'spawn', 'yak', ['#4a3a30', '#e6d8b8']],
  [104, 'Sheep Spawn Egg', 'spawn', 'sheep', ['#ececec', '#8a7a70']],
  [105, 'Bunny Spawn Egg', 'spawn', 'bunny', ['#c8a888', '#ffffff']],
  [106, 'Mystery Egg', 'spawn', 'random', ['#6a3aa8', '#ffd23a']],
  [107, 'Deer Spawn Egg', 'spawn', 'deer', ['#9a6a42', '#f4f0e8']],
  [108, 'Fox Spawn Egg', 'spawn', 'fox', ['#d8692a', '#f6f0e4']],
  [109, 'Frog Spawn Egg', 'spawn', 'frog', ['#5a9a3a', '#e8e070']],
  [114, 'Turtle Spawn Egg', 'spawn', 'turtle', ['#4a6a3a', '#c8b878']],
  [115, 'Camel Spawn Egg', 'spawn', 'camel', ['#c89a5a', '#6a5030']],
  [116, 'Penguin Spawn Egg', 'spawn', 'penguin', ['#1e2230', '#f0a020']],
  [117, 'Fish Spawn Egg', 'spawn', 'fish', ['#e8803a', '#5a8ac8']],
  [118, 'Butterfly Spawn Egg', 'spawn', 'butterfly', ['#f08a20', '#5ab0f0']],
  [119, 'Monkey Spawn Egg', 'spawn', 'monkey', ['#6a4428', '#d8b48a']],
  [186, 'Wolf Spawn Egg', 'spawn', 'wolf', ['#7a7a82', '#e8b830']],
  [187, 'Bear Spawn Egg', 'spawn', 'bear', ['#6a4a2e', '#b89a78']],
  [188, 'Goat Spawn Egg', 'spawn', 'goat', ['#ecebe4', '#a89a80']],
  [189, 'Crab Spawn Egg', 'spawn', 'crab', ['#d8482a', '#f0a080']],
  [190, 'Parrot Spawn Egg', 'spawn', 'parrot', ['#e0302a', '#2a6ad8']],
  [110, 'Doom Shard', 'shard', null, ['#3dff6a', '#0b5a22']],
  [111, 'Golem Heart', 'trophy', null, ['#ff8a2a', '#6a6a70']],
  [112, 'Queen\x27s Fang', 'trophy', null, ['#f2efe0', '#7a1a6a']],
  [113, 'Doom\x27s Mask', 'trophy', null, ['#a9b2b8', '#2f8a3a']],
  [230, 'Void Wyrm Scale', 'trophy', null, ['#b56cff', '#2a1b3d']],
];
for (const [id, name, kind, mob, colors] of defs) ITEMS[id] = { id, name, kind, mob, colors, stack: kind === 'trophy' ? 1 : 16 };

// ----- Survival items: materials, food and tools -----
export const IT = {
  STICK: 120, COAL: 121, IRON_INGOT: 122, GOLD_INGOT: 123, DIAMOND: 124, SEEDS: 125, WHEAT: 126, GLOOM_DUST: 127, STRING: 128,
  APPLE: 130, BREAD: 131, RAW_MEAT: 132, COOKED_MEAT: 133, GOLDEN_APPLE: 134, SPACE_SNACK: 135, MOON_CHEESE: 136, BERRIES: 137,
  STAR_CHART: 138, ROCKET_FUEL: 139, PORTAL_GUN: 191,
  // Each animal drops its own meat (raw id, cooked id = raw + 1).
  RAW_CHICKEN: 170, COOKED_CHICKEN: 171, RAW_PORK: 172, COOKED_PORK: 173, RAW_YAK: 174, YAK_STEAK: 175, RAW_MUTTON: 176, COOKED_MUTTON: 177,
  RAW_RABBIT: 178, COOKED_RABBIT: 179, RAW_VENISON: 180, COOKED_VENISON: 181, RAW_CAMEL: 182, COOKED_CAMEL: 183, RAW_FISH: 184, COOKED_FISH: 185,
};
// Which raw meat each animal drops.
export const MEAT_OF = { hen: IT.RAW_CHICKEN, boar: IT.RAW_PORK, yak: IT.RAW_YAK, sheep: IT.RAW_MUTTON, bunny: IT.RAW_RABBIT, deer: IT.RAW_VENISON, camel: IT.RAW_CAMEL, fish: IT.RAW_FISH, penguin: IT.RAW_FISH, goat: IT.RAW_MUTTON, crab: IT.RAW_FISH };
const MAT = [
  [IT.STICK, 'Stick', 'stick', ['#9a6a3a', '#6a4424']], [IT.COAL, 'Coal', 'lump', ['#2a2a2e', '#56565e']],
  [IT.IRON_INGOT, 'Iron Ingot', 'ingot', ['#d8d8dc', '#9a9aa2']], [IT.GOLD_INGOT, 'Gold Ingot', 'ingot', ['#ffd84a', '#c89a1a']],
  [IT.DIAMOND, 'Diamond', 'gem', ['#7ff0e8', '#2aa8a0']], [IT.SEEDS, 'Seeds', 'seeds', ['#8ac04a', '#5a8a2a']],
  [IT.WHEAT, 'Wheat', 'wheat', ['#e8c860', '#b8902a']], [IT.GLOOM_DUST, 'Gloom Dust', 'gem', ['#8a5ad8', '#3a1a6a']],
  [IT.STRING, 'Spider Silk', 'string', ['#f0f0f0', '#b8b8c0']], [IT.STAR_CHART, 'Star Chart', 'chart', ['#2a3a8a', '#ffe680']],
  [IT.ROCKET_FUEL, 'Rocket Fuel', 'can', ['#ff7a2a', '#7a7a80']],
];
for (const [id, name, shape, colors] of MAT) ITEMS[id] = { id, name, kind: 'mat', shape, colors, stack: 64 };
// Rick's portal gun (from Rick or Morty): use it to shoot portals, sneak + use to pick where they go.
ITEMS[IT.PORTAL_GUN] = { id: IT.PORTAL_GUN, name: 'Portal Gun', kind: 'mat', shape: 'portalgun', colors: ['#dfe4e6', '#8dff3a'], stack: 1 };
// food: hunger points restored and saturation
const FOOD = [
  [IT.APPLE, 'Apple', 'apple', ['#e23a2a', '#7a1a10'], 4, 2.4], [IT.BREAD, 'Bread', 'bread', ['#c88a3a', '#8a5a1a'], 5, 6],
  [IT.RAW_MEAT, 'Raw Meat', 'meat', ['#e87a7a', '#f4e0d0'], 3, 1.8], [IT.COOKED_MEAT, 'Cooked Meat', 'meat', ['#9a5a2a', '#f4e0d0'], 8, 12.8],
  [IT.GOLDEN_APPLE, 'Golden Apple', 'apple', ['#ffd84a', '#b8901a'], 4, 9.6], [IT.SPACE_SNACK, 'Space Snack', 'can', ['#7aff9a', '#2a8a4a'], 6, 8],
  [IT.RAW_CHICKEN, 'Raw Chicken', 'drumstick', ['#f4c8b8', '#fff4e8'], 2, 1.2], [IT.COOKED_CHICKEN, 'Cooked Chicken', 'drumstick', ['#c87a32', '#fff4e8'], 6, 7.2],
  [IT.RAW_PORK, 'Raw Porkchop', 'chop', ['#f0a0a0', '#fff0e8'], 3, 1.8], [IT.COOKED_PORK, 'Cooked Porkchop', 'chop', ['#b8743a', '#f4dca8'], 8, 12.8],
  [IT.RAW_YAK, 'Raw Yak', 'steak', ['#c8383a', '#f4e4d8'], 3, 1.8], [IT.YAK_STEAK, 'Yak Steak', 'steak', ['#7a4220', '#d8b070'], 8, 12.8],
  [IT.RAW_MUTTON, 'Raw Mutton', 'chop', ['#d85a5a', '#f8f0e0'], 2, 1.2], [IT.COOKED_MUTTON, 'Cooked Mutton', 'chop', ['#9a5428', '#ead4a8'], 6, 9.6],
  [IT.RAW_RABBIT, 'Raw Rabbit', 'leg', ['#f0b0a0', '#fff4ec'], 3, 1.8], [IT.COOKED_RABBIT, 'Cooked Rabbit', 'leg', ['#b0683a', '#f0dcb0'], 5, 6],
  [IT.RAW_VENISON, 'Raw Venison', 'steak', ['#a82a30', '#f0d8c8'], 3, 1.8], [IT.COOKED_VENISON, 'Venison Steak', 'steak', ['#6a3a1a', '#c8a060'], 8, 12.8],
  [IT.RAW_CAMEL, 'Raw Camel', 'steak', ['#c8504a', '#f8e8c8'], 3, 1.8], [IT.COOKED_CAMEL, 'Camel Roast', 'steak', ['#8a4e26', '#e8c888'], 8, 11],
  [IT.RAW_FISH, 'Raw Fish', 'fish', ['#8ab0c8', '#e8f0f4'], 2, 0.4], [IT.COOKED_FISH, 'Cooked Fish', 'fish', ['#c8904a', '#f4e4c0'], 5, 6],
  [IT.MOON_CHEESE, 'Moon Cheese', 'cheese', ['#f4e27a', '#c8a83a'], 6, 7], [IT.BERRIES, 'Sweet Berries', 'berries', ['#d82a5a', '#3a8a2a'], 2, 1.2],
];
for (const [id, name, shape, colors, food, sat] of FOOD) ITEMS[id] = { id, name, kind: 'food', shape, colors, food, sat, stack: 64 };
// tools: id = 140 + kind * 5 + tier
export const TOOL_KINDS = ['pick', 'axe', 'shovel', 'sword', 'hoe'];
export const TIERS = [
  { name: 'Wooden', col: ['#b08850', '#7a5a30'], dur: 60, speed: 2, dmg: 0 },
  { name: 'Stone', col: ['#9a9a9a', '#5a5a5a'], dur: 132, speed: 4, dmg: 1 },
  { name: 'Iron', col: ['#e8e8ec', '#9a9aa2'], dur: 250, speed: 6, dmg: 2 },
  { name: 'Golden', col: ['#ffe066', '#c8a020'], dur: 33, speed: 11, dmg: 0 },
  { name: 'Diamond', col: ['#8ff4ec', '#2aa8a0'], dur: 1560, speed: 8, dmg: 3 },
];
const KIND_NAME = { pick: 'Pickaxe', axe: 'Axe', shovel: 'Shovel', sword: 'Sword', hoe: 'Hoe' };
const KIND_DMG = { pick: 2, axe: 3, shovel: 1.5, sword: 4, hoe: 1 };
export const toolId = (kind, tier) => 140 + TOOL_KINDS.indexOf(kind) * 5 + tier;
TOOL_KINDS.forEach(kind => TIERS.forEach((t, tier) => {
  const id = toolId(kind, tier);
  // "level" decides which ores it can mine: wood 1, stone 2, iron 3, gold 1, diamond 4
  ITEMS[id] = { id, name: t.name + ' ' + KIND_NAME[kind], kind: 'tool', tool: kind, tier, level: [1, 2, 3, 1, 4][tier], colors: t.col, dur: t.dur, speed: t.speed, dmg: KIND_DMG[kind] + t.dmg, stack: 1 };
}));
export const EGG = 100;
export const ITEM_LIST = Object.keys(ITEMS).map(Number).filter(id => ITEMS[id].kind !== 'trophy');
export const maxStack = id => (id >= ITEM_BASE ? ITEMS[id]?.stack || 64 : 64);
export const SPAWN_EGG_FOR = Object.fromEntries(defs.filter(d => d[2] === 'spawn').map(d => [d[3], d[0]]));

export const isItem = id => id >= ITEM_BASE && !BLOCKS[id]; // block ids 200+ (doors, beds...) are blocks
export const nameOf = id => (isItem(id) ? ITEMS[id]?.name : BLOCKS[id]?.name) || '?';

export function addItemIcons(icons) {
  for (const it of Object.values(ITEMS)) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    if (it.kind === 'shard' || it.kind === 'trophy') { pixelIcon(g, it); icons[it.id] = c.toDataURL(); continue; }
    if (it.kind === 'tool' || it.kind === 'mat' || it.kind === 'food') { drawItem(g, it); icons[it.id] = c.toDataURL(); continue; }
    const r = mulberry32(it.id * 31);
    g.save();
    g.beginPath(); g.ellipse(32, 35, 17, 22, 0, 0, Math.PI * 2); g.closePath();
    g.fillStyle = it.colors[0]; g.fill(); g.clip();
    g.fillStyle = it.colors[1];
    const spots = it.kind === 'egg' ? 4 : 9;
    for (let i = 0; i < spots; i++) { g.beginPath(); g.arc(14 + r() * 36, 14 + r() * 42, 2 + r() * 4, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(25, 24, 5, 8, -0.4, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.ellipse(40, 46, 14, 12, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 2; g.beginPath(); g.ellipse(32, 35, 17, 22, 0, 0, Math.PI * 2); g.stroke();
    icons[it.id] = c.toDataURL();
  }
}

// Chunky 16x16 pixel-art icons for loot and boss trophies.
const ART = {
  110: ["......XX........", ".....XooX.......", "....XoOOoX......", "...XoOOOOoX.....", "...XoOhOOoX.....", "..XoOhOOOOoX....", "..XoOOOOOOoX....", ".XoOOOOOhOOoX...", ".XoOOOOOOOOoX...", "..XoOOOOOOoX....", "...XoOOOOoX.....", "....XoOOoX......", ".....XooX.......", "......XX........", "................", "................"],
  111: ["................", "...XXX..XXX.....", "..XoooXXoooX....", ".XoOOOooOOOoX...", ".XoOhOOOOOOoX...", ".XoOOOOOOOOoX...", ".XoOOOOOOOOoX...", "..XoOOOOOOoX....", "...XoOOOOoX.....", "....XoOOoX......", ".....XooX.......", "......XX........", "................", "................", "................", "................"],
  112: ["................", "......XX........", ".....XohX.......", ".....XOhX.......", "....XoOOX.......", "....XoOOX.......", "...XoOOOX.......", "...XoOOOX.......", "...XoOOX........", "..XoOOOX........", "..XoOOX.........", "..XoOX..........", "..XoX...........", "..XX............", "................", "................"],
  113: ["................", "...XXXXXXXXX....", "..XOOOOOOOOOX...", ".XOOhOOOOOOOOX..", ".XOOOOOOOOOOOX..", ".XOXXXOOOXXXOX..", ".XOXooOOOooXOX..", ".XOOOOOOOOOOOX..", ".XOOOOXXXOOOOX..", ".XOOOOOOOOOOOX..", "..XOOXXXXXOOX...", "..XOOOOOOOOOX...", "...XOOOOOOOX....", "....XXXXXXX.....", "................", "................"],
  230: ["................", ".......XX.......", "......XohX......", ".....XoOhoX.....", "....XoOOhOoX....", "...XoOOOhOOoX...", "..XoOOOOhOOOoX..", "..XoOOOOhOOOoX..", "...XoOOOhOOoX...", "...XoOOOhOOoX...", "....XoOOhOoX....", ".....XoOhoX.....", "......XohX......", ".......XX.......", "................", "................"],
};
function pixelIcon(g, it) {
  const rows = ART[it.id]; g.imageSmoothingEnabled = false;
  const pal = { X: "#1a1a1a", O: it.colors[0], o: it.colors[1], h: "#ffffff" };
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const ch = rows[y][x]; if (ch === ".") continue; g.fillStyle = pal[ch]; g.fillRect(x * 4, y * 4, 4, 4); }
}

// ----- 16x16 pixel icons for tools, food and materials -----
function drawItem(g, it) {
  const px = new Map();
  const P = (x, y, c) => { if (x >= 0 && y >= 0 && x < 16 && y < 16) px.set(x + ',' + y, c); };
  const [c0, c1] = it.colors, wood = '#8a5a2a', woodD = '#5a3a1a';
  const line = (x0, y0, x1, y1, c, c2) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)); for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n); P(x, y, c); if (c2) P(x + 1, y, c2); } };
  const disc = (cx, cy, r, c, shade) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) P(cx + x, cy + y, shade && x + y > r * 0.6 ? shade : c); };
  const sh = it.tool || it.shape;
  switch (sh) {
    case 'pick': line(3, 13, 10, 6, wood, woodD); line(4, 3, 9, 3, c0); line(9, 3, 12, 6, c0); line(10, 3, 13, 6, c1); line(3, 4, 4, 3, c1); line(12, 7, 13, 8, c1); P(3, 5, c1); P(13, 8, c1); break;
    case 'axe': line(3, 13, 10, 6, wood, woodD); for (let y = 2; y < 8; y++) for (let x = 8; x < 13; x++) if (x - 8 + (7 - y) > 1 && x + y < 18) P(x, y, x === 12 || y === 7 ? c1 : c0); break;
    case 'shovel': line(3, 13, 9, 7, wood, woodD); for (let y = 2; y < 8; y++) for (let x = 8; x < 14; x++) if (Math.abs(x - 11) + Math.abs(y - 4) < 3) P(x, y, x + y > 15 ? c1 : c0); break;
    case 'sword': line(5, 10, 12, 3, c0, c1); P(13, 2, c0); line(3, 9, 6, 12, '#4a3a2a'); line(2, 13, 4, 11, wood, woodD); P(2, 14, '#c8a040'); break;
    case 'hoe': line(3, 13, 10, 6, wood, woodD); line(8, 3, 12, 3, c0); line(8, 4, 10, 4, c1); P(12, 4, c1); line(10, 4, 11, 5, wood); break;
    case 'stick': line(4, 12, 11, 3, c0, c1); break;
    case 'portalgun': { // body pointing up-right, handle down-left, green tube on top
      for (let i = 0; i < 9; i++) for (let w = 0; w < 3; w++) P(4 + i + w, 11 - i + w, i > 6 ? '#6d7478' : w === 2 ? '#a8b0b4' : c0);
      line(5, 12, 3, 14, '#6d7478'); line(6, 13, 4, 15, '#4a5054');
      line(5, 8, 10, 3, c1); line(6, 8, 11, 3, '#c8ff8a'); P(4, 9, '#6d7478'); P(11, 2, '#6d7478');
      P(14, 3, c1); P(15, 2, '#c8ff8a'); P(8, 12, '#c23a2a'); break; }
    case 'lump': disc(8, 8, 4, c0, c1); P(6, 6, '#7a7a84'); P(9, 9, '#7a7a84'); P(7, 10, '#111'); break;
    case 'ingot': for (let y = 6; y < 11; y++) for (let x = 3; x < 13; x++) if (x - 3 >= (10 - y) * 0.5 && 12 - x >= (10 - y) * 0.5) P(x, y, y === 6 ? '#ffffff' : y === 10 ? c1 : c0); break;
    case 'gem': for (let y = 3; y < 13; y++) for (let x = 3; x < 13; x++) if (Math.abs(x - 7.5) + Math.abs(y - 7.5) < 5.5) P(x, y, x < 7 && y < 8 ? '#ffffff' : x + y > 16 ? c1 : c0); P(6, 5, '#ffffff'); break;
    case 'seeds': for (const [x, y] of [[5, 6], [9, 5], [7, 9], [11, 9], [4, 11], [8, 12]]) { P(x, y, c0); P(x + 1, y, c1); } break;
    case 'wheat': for (const x of [5, 8, 11]) { line(x, 14, x, 7, '#a8a040'); for (let y = 3; y < 8; y++) { P(x - 1, y, c0); P(x, y, c1); } } line(4, 11, 12, 11, '#c83a2a'); break;
    case 'string': for (let i = 0; i < 12; i++) P(3 + i, 8 + Math.round(Math.sin(i * 0.9) * 3), i % 2 ? c0 : c1); break;
    case 'chart': for (let y = 3; y < 13; y++) for (let x = 2; x < 14; x++) P(x, y, c0); for (const [x, y] of [[4, 5], [7, 8], [11, 6], [9, 11], [5, 10]]) P(x, y, c1); line(4, 5, 7, 8, '#6a7ad8'); line(7, 8, 11, 6, '#6a7ad8'); break;
    case 'can': for (let y = 3; y < 14; y++) for (let x = 4; x < 12; x++) P(x, y, y < 5 || y > 11 ? c1 : x === 4 ? '#ffffff' : c0); line(5, 8, 10, 8, '#ffffff'); break;
    case 'apple': disc(8, 9, 5, c0, c1); P(8, 3, '#5a3a1a'); P(8, 4, '#5a3a1a'); P(9, 3, '#4aa83a'); P(10, 2, '#4aa83a'); P(6, 7, '#ffffff'); break;
    case 'bread': for (let y = 6; y < 12; y++) for (let x = 2; x < 14; x++) if (((x - 8) / 6) ** 2 + ((y - 9) / 3.2) ** 2 < 1) P(x, y, y > 9 ? c1 : c0); for (const x of [5, 8, 11]) P(x, 7, '#e8b870'); break;
    case 'meat': disc(9, 7, 4, c0, it.id === 133 ? '#6a3a1a' : '#c85a5a'); line(3, 13, 6, 10, c1); P(2, 14, c1); P(3, 14, c1); P(2, 13, c1); break;
    case 'drumstick': { // meaty end top-right, bone bottom-left
      const cooked = it.name.startsWith('Cooked');
      for (let y = 2; y < 11; y++) for (let x = 6; x < 15; x++) { const d = ((x - 10) / 4.4) ** 2 + ((y - 6) / 4) ** 2; if (d < 1) P(x, y, d > 0.6 && x + y > 15 ? (cooked ? '#8a4a1a' : '#e0a090') : c0); }
      P(9, 4, cooked ? '#f0b060' : '#ffe8e0'); P(10, 4, cooked ? '#f0b060' : '#ffe8e0'); P(8, 5, cooked ? '#e09a48' : '#fff');
      line(3, 12, 7, 9, c1); line(4, 13, 7, 10, '#e0d4c0'); P(2, 12, c1); P(2, 13, c1); P(3, 14, c1); P(4, 14, c1); break;
    }
    case 'chop': {
      const cooked = /Cooked/.test(it.name);
      for (let y = 3; y < 13; y++) for (let x = 2; x < 13; x++) { const d = ((x - 7) / 5.4) ** 2 + ((y - 8) / 4.6) ** 2; if (d < 1) P(x, y, d > 0.62 ? c1 : (x * 7 + y * 3) % 5 === 0 ? (cooked ? '#8a4a1a' : '#e07878') : c0); }
      for (let y = 6; y < 10; y++) P(12, y, '#f4f0e0'); P(13, 7, '#f4f0e0'); P(13, 8, '#e0d8c4'); P(14, 7, '#f4f0e0');
      if (cooked) { line(4, 6, 9, 11, '#6a3410'); line(6, 5, 10, 9, '#6a3410'); } break;
    }
    case 'steak': {
      const cooked = !it.name.startsWith('Raw');
      for (let y = 3; y < 13; y++) for (let x = 2; x < 14; x++) { const d = ((x - 8) / 6) ** 2 + ((y - 8) / 4.6) ** 2 + (x < 6 && y < 6 ? 0.4 : 0); if (d < 1) P(x, y, d > 0.68 ? c1 : c0); }
      for (const [x, y] of [[6, 7], [9, 9], [10, 6], [7, 10]]) P(x, y, cooked ? '#4a2410' : '#e86a6a');
      if (cooked) { line(4, 7, 8, 11, '#3a1a08'); line(7, 5, 11, 9, '#3a1a08'); } else { line(5, 8, 10, 8, '#f0e0d0'); } break;
    }
    case 'leg': {
      for (let y = 5; y < 14; y++) for (let x = 2; x < 11; x++) { const d = ((x - 6) / 4) ** 2 + ((y - 9.5) / 4.2) ** 2; if (d < 1) P(x, y, d > 0.6 ? c1 : c0); }
      line(9, 6, 13, 2, '#f0e8d8'); P(14, 1, '#f0e8d8'); P(13, 1, '#f0e8d8'); P(14, 2, '#d8ccb8'); P(5, 8, '#ffffff'); break;
    }
    case 'fish': {
      for (let y = 5; y < 12; y++) for (let x = 3; x < 12; x++) { const d = ((x - 7.5) / 4.6) ** 2 + ((y - 8.5) / 3.2) ** 2; if (d < 1) P(x, y, y > 9 ? c1 : c0); }
      for (let y = 5; y < 13; y++) { const w = Math.abs(y - 8.5); if (w < 3.6) { P(12, y, c0); if (w > 1) P(13, y, c0); if (w > 2.2) P(14, y, c0); } }
      P(5, 7, '#111'); line(7, 6, 9, 6, it.name.startsWith('Raw') ? '#5a7a98' : '#8a5a28'); break;
    }
    case 'cheese': for (let y = 5; y < 12; y++) for (let x = 2; x < 14; x++) if (x - 2 >= (11 - y) * 1.6) P(x, y, y === 5 + Math.floor((x - 2) / 1.6) ? '#fff6b0' : c0); for (const [x, y] of [[9, 9], [12, 8], [7, 10]]) P(x, y, c1); break;
    case 'berries': for (const [x, y] of [[6, 8], [9, 7], [8, 10], [11, 10]]) disc(x, y, 1, c0); line(8, 3, 9, 6, c1); P(10, 3, c1); break;
    default: disc(8, 8, 5, c0, c1);
  }
  g.imageSmoothingEnabled = false;
  // dark outline for readability
  const out = new Set();
  for (const k of px.keys()) { const [x, y] = k.split(',').map(Number); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = (x + dx) + ',' + (y + dy); if (!px.has(n)) out.add(n); } }
  g.fillStyle = 'rgba(20,14,10,0.85)';
  for (const k of out) { const [x, y] = k.split(',').map(Number); if (x >= 0 && y >= 0 && x < 16 && y < 16) g.fillRect(x * 4, y * 4, 4, 4); }
  for (const [k, c] of px) { const [x, y] = k.split(',').map(Number); g.fillStyle = c; g.fillRect(x * 4, y * 4, 4, 4); }
}
