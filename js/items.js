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
  [110, 'Doom Shard', 'shard', null, ['#3dff6a', '#0b5a22']],
  [111, 'Golem Heart', 'trophy', null, ['#ff8a2a', '#6a6a70']],
  [112, 'Queen\x27s Fang', 'trophy', null, ['#f2efe0', '#7a1a6a']],
  [113, 'Doom\x27s Mask', 'trophy', null, ['#a9b2b8', '#2f8a3a']],
];
for (const [id, name, kind, mob, colors] of defs) ITEMS[id] = { id, name, kind, mob, colors };
export const EGG = 100;
export const ITEM_LIST = defs.map(d => d[0]);
export const SPAWN_EGG_FOR = Object.fromEntries(defs.filter(d => d[2] === 'spawn').map(d => [d[3], d[0]]));

export const isItem = id => id >= ITEM_BASE;
export const nameOf = id => (isItem(id) ? ITEMS[id]?.name : BLOCKS[id]?.name) || '?';

export function addItemIcons(icons) {
  for (const it of Object.values(ITEMS)) {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d');
    if (it.kind === 'shard' || it.kind === 'trophy') { pixelIcon(g, it); icons[it.id] = c.toDataURL(); continue; }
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
};
function pixelIcon(g, it) {
  const rows = ART[it.id]; g.imageSmoothingEnabled = false;
  const pal = { X: "#1a1a1a", O: it.colors[0], o: it.colors[1], h: "#ffffff" };
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const ch = rows[y][x]; if (ch === ".") continue; g.fillStyle = pal[ch]; g.fillRect(x * 4, y * 4, 4, 4); }
}
