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
