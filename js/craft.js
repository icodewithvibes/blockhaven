// Crafting: shaped (and a few shapeless) recipes on a 2x2 or 3x3 grid, plus furnace smelting.
import { B } from './blocks.js';
import { IT, toolId } from './items.js';

const LOGS = [B.LOG, B.BIRCH_LOG, B.SPRUCE_LOG, B.JUNGLE_LOG, B.ACACIA_LOG];
const ANY = { L: LOGS, P: [B.PLANKS], S: [IT.STICK], C: [B.COBBLE, B.MOSSY_COBBLE], I: [IT.IRON_INGOT], G: [IT.GOLD_INGOT], D: [IT.DIAMOND] };

export const RECIPES = [];
let order = 0;
// pattern rows use single-char keys; ' ' is empty. key: char -> id | [ids]
function shaped(out, n, rows, key, cat) {
  const k = {}; for (const [ch, v] of Object.entries(key)) k[ch] = Array.isArray(v) ? v : [v];
  RECIPES.push({ out, n, rows, key: k, w: Math.max(...rows.map(r => r.length)), h: rows.length, cat, i: order++ });
}
function shapeless(out, n, items, cat) { RECIPES.push({ out, n, items: items.map(v => (Array.isArray(v) ? v : [v])), shapeless: true, cat, i: order++ }); }

// --- basics ---
shaped(B.PLANKS, 4, ['L'], { L: LOGS }, 'Basics');
shaped(IT.STICK, 4, ['P', 'P'], { P: B.PLANKS }, 'Basics');
shaped(B.CRAFTING_TABLE, 1, ['PP', 'PP'], { P: B.PLANKS }, 'Basics');
shaped(B.TORCH, 4, ['c', 'S'], { c: IT.COAL, S: IT.STICK }, 'Basics');
shaped(B.FURNACE, 1, ['CCC', 'C C', 'CCC'], { C: ANY.C }, 'Basics');
shaped(B.CHEST, 1, ['PPP', 'P P', 'PPP'], { P: B.PLANKS }, 'Basics');
// --- working blocks ---
shaped(B.DOOR, 3, ['PP', 'PP', 'PP'], { P: B.PLANKS }, 'Basics');
shaped(B.TRAPDOOR, 2, ['PPP', 'PPP'], { P: B.PLANKS }, 'Basics');
shaped(B.LADDER, 3, ['S S', 'SSS', 'S S'], { S: IT.STICK }, 'Basics');
shaped(B.GATE, 1, ['SPS', 'SPS'], { S: IT.STICK, P: B.PLANKS }, 'Basics');
shaped(B.BED, 1, ['WWR', 'PPP'], { W: B.WOOL_WHITE, R: B.WOOL_RED, P: B.PLANKS }, 'Basics');
shaped(B.BED_BLUE, 1, ['WWB', 'PPP'], { W: B.WOOL_WHITE, B: B.WOOL_BLUE, P: B.PLANKS }, 'Basics');
// --- tools: wood, stone, iron, gold, diamond ---
const MATS = [[B.PLANKS, 0], [ANY.C, 1], [IT.IRON_INGOT, 2], [IT.GOLD_INGOT, 3], [IT.DIAMOND, 4]];
for (const [m, tier] of MATS) {
  shaped(toolId('pick', tier), 1, ['MMM', ' S ', ' S '], { M: m, S: IT.STICK }, 'Tools');
  shaped(toolId('axe', tier), 1, ['MM', 'MS', ' S'], { M: m, S: IT.STICK }, 'Tools');
  shaped(toolId('shovel', tier), 1, ['M', 'S', 'S'], { M: m, S: IT.STICK }, 'Tools');
  shaped(toolId('sword', tier), 1, ['M', 'M', 'S'], { M: m, S: IT.STICK }, 'Tools');
  shaped(toolId('hoe', tier), 1, ['MM', ' S', ' S'], { M: m, S: IT.STICK }, 'Tools');
}
// --- food ---
shaped(IT.BREAD, 1, ['WWW'], { W: IT.WHEAT }, 'Food');
shaped(IT.GOLDEN_APPLE, 1, ['GGG', 'GaG', 'GGG'], { G: IT.GOLD_INGOT, a: IT.APPLE }, 'Food');
shapeless(IT.SPACE_SNACK, 2, [IT.BERRIES, IT.BREAD, IT.GLOOM_DUST], 'Food');
// --- building ---
shaped(B.STONE_BRICK, 4, ['SS', 'SS'], { S: B.STONE }, 'Building');
shaped(B.CHISELED, 1, ['S', 'S'], { S: B.STONE_BRICK }, 'Building');
shaped(B.SANDSTONE, 1, ['SS', 'SS'], { S: B.SAND }, 'Building');
shaped(B.BRICK, 2, ['DC', 'CD'], { D: B.DIRT, C: ANY.C }, 'Building');
shapeless(B.MOSSY_COBBLE, 1, [B.COBBLE, [B.LEAVES, B.JUNGLE_LEAVES, B.SPRUCE_LEAVES, B.BIRCH_LEAVES, B.ACACIA_LEAVES]], 'Building');
shapeless(B.MOSSY_BRICK, 1, [B.STONE_BRICK, [B.LEAVES, B.JUNGLE_LEAVES, B.SPRUCE_LEAVES, B.BIRCH_LEAVES, B.ACACIA_LEAVES]], 'Building');
shaped(B.HAY, 1, ['WWW', 'WWW', 'WWW'], { W: IT.WHEAT }, 'Building');
shaped(B.BOOKSHELF, 1, ['PPP', 'WWW', 'PPP'], { P: B.PLANKS, W: IT.WHEAT }, 'Building');
shaped(B.SNOW_BLOCK, 1, ['SS', 'SS'], { S: B.SNOW }, 'Building');
shaped(B.PACKED_ICE, 1, ['III', 'III', 'III'], { I: B.ICE }, 'Building');
// --- decoration & light ---
shaped(B.LANTERN, 1, [' I ', 'ItI', ' I '], { I: IT.IRON_INGOT, t: B.TORCH }, 'Light & Deco');
shaped(B.GLOW, 1, [' d ', 'dGd', ' d '], { d: IT.GLOOM_DUST, G: B.GLASS }, 'Light & Deco');
shaped(B.WOOL_WHITE, 1, ['ss', 'ss'], { s: IT.STRING }, 'Light & Deco');
shapeless(B.WOOL_RED, 1, [B.WOOL_WHITE, B.FLOWER_RED], 'Light & Deco');
shapeless(B.WOOL_YELLOW, 1, [B.WOOL_WHITE, B.FLOWER_YELLOW], 'Light & Deco');
shapeless(B.WOOL_BLUE, 1, [B.WOOL_WHITE, B.FLOWER_BLUE], 'Light & Deco');
shapeless(B.WOOL_GREEN, 1, [B.WOOL_WHITE, [B.LEAVES, B.FERN, B.CACTUS]], 'Light & Deco');
shapeless(B.WOOL_BLACK, 1, [B.WOOL_WHITE, IT.COAL], 'Light & Deco');
shaped(B.CRYSTAL, 1, ['dDd'], { d: IT.GLOOM_DUST, D: IT.DIAMOND }, 'Light & Deco');
// --- precious ---
shaped(B.GOLD_BLOCK, 1, ['GGG', 'GGG', 'GGG'], { G: IT.GOLD_INGOT }, 'Precious');
shaped(B.DIAMOND_BLOCK, 1, ['DDD', 'DDD', 'DDD'], { D: IT.DIAMOND }, 'Precious');
shapeless(IT.GOLD_INGOT, 9, [B.GOLD_BLOCK], 'Precious');
shapeless(IT.DIAMOND, 9, [B.DIAMOND_BLOCK], 'Precious');
// --- space ---
shaped(IT.ROCKET_FUEL, 2, ['cdc', 'cIc'], { c: IT.COAL, d: IT.GLOOM_DUST, I: IT.IRON_INGOT }, 'Space');
shaped(IT.STAR_CHART, 1, ['PdP'], { P: IT.WHEAT, d: IT.GLOOM_DUST }, 'Space');

// Match a grid (array of ids or 0, size gw x gw) against the recipes. Returns the recipe or null.
export function matchRecipe(grid, gw) {
  const cells = [];
  let minX = gw, minY = gw, maxX = -1, maxY = -1;
  for (let y = 0; y < gw; y++) for (let x = 0; x < gw; x++) {
    const id = grid[y * gw + x];
    if (id) { cells.push(id); minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  }
  if (!cells.length) return null;
  const w = maxX - minX + 1, h = maxY - minY + 1;
  const at = (x, y) => grid[(y + minY) * gw + (x + minX)];
  for (const r of RECIPES) {
    if (r.shapeless) {
      if (cells.length !== r.items.length) continue;
      const left = cells.slice(); let ok = true;
      for (const opts of r.items) { const k = left.findIndex(id => opts.includes(id)); if (k < 0) { ok = false; break; } left.splice(k, 1); }
      if (ok) return r;
      continue;
    }
    if (r.w !== w || r.h !== h) continue;
    for (const mirror of [false, true]) {
      let ok = true;
      for (let y = 0; y < h && ok; y++) for (let x = 0; x < w && ok; x++) {
        const ch = (r.rows[y][mirror ? w - 1 - x : x]) || ' ';
        const id = at(x, y);
        if (ch === ' ') { if (id) ok = false; } else if (!id || !r.key[ch].includes(id)) ok = false;
      }
      if (ok) return r;
    }
  }
  return null;
}
export const fitsGrid = (r, gw) => (r.shapeless ? r.items.length <= gw * gw : r.w <= gw && r.h <= gw);
// Ingredient count list for a recipe ([[options[], count]]), for the recipe book.
export function ingredients(r) {
  const list = [];
  const add = opts => { const e = list.find(l => l[0] === opts); if (e) e[1]++; else list.push([opts, 1]); };
  if (r.shapeless) for (const o of r.items) add(o);
  else for (const row of r.rows) for (const ch of row) if (ch !== ' ') add(r.key[ch]);
  return list;
}

// ----- smelting -----
export const SMELT = new Map([
  [B.IRON, IT.IRON_INGOT], [B.GOLD_ORE, IT.GOLD_INGOT], [B.SAND, B.GLASS], [B.RED_SAND, B.GLASS], [B.MOON_DUST, B.GLASS], [B.MARS_SAND, B.GLASS],
  [B.COBBLE, B.STONE], [IT.RAW_MEAT, IT.COOKED_MEAT], ...[170, 172, 174, 176, 178, 180, 182, 184].map(r => [r, r + 1]), [B.CACTUS, B.WOOL_GREEN],
  [B.LOG, IT.COAL], [B.BIRCH_LOG, IT.COAL], [B.SPRUCE_LOG, IT.COAL], [B.JUNGLE_LOG, IT.COAL], [B.ACACIA_LOG, IT.COAL],
  [B.STONE_BRICK, B.CRACKED_BRICK], [B.DIAMOND_ORE, IT.DIAMOND], [B.COAL, IT.COAL], [B.SNOW_BLOCK, B.ICE],
]);
// how many items one piece of fuel smelts
export const FUEL = new Map([[IT.COAL, 8], [IT.ROCKET_FUEL, 32], [B.PLANKS, 1.5], [IT.STICK, 0.5], [B.CRAFTING_TABLE, 1.5], [B.BOOKSHELF, 1.5], [B.CHEST, 1.5], [B.HAY, 0.5], ...LOGS.map(l => [l, 1.5])]);
export const SMELT_TIME = 4;
