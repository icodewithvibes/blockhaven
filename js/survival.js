// Survival rules: hunger & saturation, air, health regen and starving, tool tiers and mining speed,
// what blocks drop, eating, and crops. Plus the pixel HUD icons (hearts, drumsticks, bubbles).
import { B, BLOCKS } from './blocks.js';
import { ITEMS, IT, toolId } from './items.js';

// Which tool is right for a block, and the pickaxe level needed to get anything from it.
const PICK = new Set([B.STONE, B.COBBLE, B.COAL, B.IRON, B.GOLD_ORE, B.DIAMOND_ORE, B.BRICK, B.SANDSTONE, B.OBSIDIAN, B.MOSSY_COBBLE,
  B.STONE_BRICK, B.CRACKED_BRICK, B.MOSSY_BRICK, B.CHISELED, B.TERRA_ORANGE, B.TERRA_RED, B.TERRA_YELLOW, B.TERRA_WHITE, B.TERRA_BROWN,
  B.ICE, B.PACKED_ICE, B.GOLD_BLOCK, B.DIAMOND_BLOCK, B.FURNACE, B.LANTERN, B.DOOM_STEEL, B.DOOM_TRIM, B.MOON_ROCK, B.ALIEN_METAL, B.MARS_ROCK, B.CRYSTAL, B.GLOW]);
const AXE = new Set([B.LOG, B.BIRCH_LOG, B.SPRUCE_LOG, B.JUNGLE_LOG, B.ACACIA_LOG, B.PLANKS, B.BOOKSHELF, B.CRAFTING_TABLE, B.CHEST, B.PUMPKIN, B.MELON, B.CACTUS]);
const SHOVEL = new Set([B.GRASS, B.DIRT, B.SAND, B.GRAVEL, B.SNOW, B.SNOW_BLOCK, B.RED_SAND, B.DRY_GRASS, B.LUSH_GRASS, B.SWAMP_GRASS, B.FARMLAND, B.PATH, B.MOON_DUST, B.MARS_SAND]);
const NEEDS = { [B.STONE]: 1, [B.COBBLE]: 1, [B.COAL]: 1, [B.SANDSTONE]: 1, [B.BRICK]: 1, [B.MOSSY_COBBLE]: 1, [B.STONE_BRICK]: 1, [B.CRACKED_BRICK]: 1, [B.MOSSY_BRICK]: 1,
  [B.CHISELED]: 1, [B.TERRA_ORANGE]: 1, [B.TERRA_RED]: 1, [B.TERRA_YELLOW]: 1, [B.TERRA_WHITE]: 1, [B.TERRA_BROWN]: 1, [B.FURNACE]: 1, [B.MOON_ROCK]: 1, [B.MARS_ROCK]: 1,
  [B.IRON]: 2, [B.GOLD_ORE]: 3, [B.DIAMOND_ORE]: 3, [B.GOLD_BLOCK]: 3, [B.DIAMOND_BLOCK]: 3, [B.ALIEN_METAL]: 3, [B.OBSIDIAN]: 4, [B.DOOM_STEEL]: 4, [B.DOOM_TRIM]: 4 };
const toolFor = id => (PICK.has(id) ? 'pick' : AXE.has(id) ? 'axe' : SHOVEL.has(id) ? 'shovel' : null);

export const FOOD_MAX = 20, AIR_MAX = 10;

export class Survival {
  constructor() { this.reset(); this.crops = []; }
  reset() { this.food = 20; this.sat = 5; this.exh = 0; this.air = AIR_MAX; this.airT = 0; this.regenT = 0; this.starveT = 0; this.drownT = 0; this.eatT = 0; this.lastY = null; this.wasGround = true; this.regenBoost = 0; }
  toJSON() { return { food: this.food, sat: this.sat, air: this.air, crops: this.crops }; }
  load(o) { if (!o) return; this.food = o.food ?? 20; this.sat = o.sat ?? 5; this.air = o.air ?? AIR_MAX; this.crops = o.crops || []; }
  exhaust(n) { this.exh += n; }
  canSprint() { return this.food > 6; }

  // Per-frame rules. hooks: { damage(n, why), heal(n) }
  update(dt, p, survival, hooks) {
    // Air: ~15s of breath underwater, then 2 damage a second. Refills fast at the surface.
    if (p.headInWater && survival) {
      this.airT += dt;
      if (this.airT > 1.5) { this.airT = 0; if (this.air > 0) this.air--; }
      if (this.air <= 0) { this.drownT += dt; if (this.drownT > 1) { this.drownT = 0; hooks.damage(2, 'drown'); } }
    } else { this.airT = 0; this.drownT = 0; if (this.air < AIR_MAX) { this.refillT = (this.refillT || 0) + dt; if (this.refillT > 0.15) { this.refillT = 0; this.air++; } } }
    if (!survival) { this.food = 20; return; }
    // Exhaustion from moving: sprinting and swimming cost the most, jumping a little.
    const moved = p.speed * dt;
    if (p.inWater) this.exh += moved * 0.015; else if (p.sprint) this.exh += moved * 0.1; else this.exh += moved * 0.008;
    if (this.wasGround && !p.onGround && p.vel.y > 2 && !p.flying) this.exh += p.sprint ? 0.2 : 0.05;
    this.wasGround = p.onGround;
    while (this.exh >= 4) { this.exh -= 4; if (this.sat > 0) this.sat = Math.max(0, this.sat - 1); else this.food = Math.max(0, this.food - 1); }
    // Health: heal while well fed (faster with saturation), starve when empty.
    this.regenBoost = Math.max(0, this.regenBoost - dt);
    if (p.health < 20 && p.health > 0 && (this.food >= 18 || this.regenBoost > 0)) {
      this.regenT += dt;
      const every = this.regenBoost > 0 ? 1 : this.sat > 0 && this.food >= 20 ? 0.6 : 4;
      if (this.regenT >= every) { this.regenT = 0; hooks.heal(1); if (!this.regenBoost) this.exh += 6; }
    } else this.regenT = 0;
    if (this.food <= 0) { this.starveT += dt; if (this.starveT > 4) { this.starveT = 0; if (p.health > 1) hooks.damage(1, 'starve'); } } else this.starveT = 0;
  }

  canEat(id) { const it = ITEMS[id]; return it && it.kind === 'food' && (this.food < FOOD_MAX || id === IT.GOLDEN_APPLE); }
  eat(id) {
    const it = ITEMS[id]; if (!it || it.kind !== 'food') return false;
    this.food = Math.min(FOOD_MAX, this.food + it.food);
    this.sat = Math.min(this.food, this.sat + it.sat);
    if (id === IT.GOLDEN_APPLE) this.regenBoost = 8;
    return true;
  }

  // Seconds to break `id` holding `held`, and whether it will drop anything.
  mineInfo(id, held) {
    const blk = BLOCKS[id]; if (!blk) return { time: 0.05, drops: true, right: false };
    const hard = blk.hardness;
    if (hard === Infinity) return { time: Infinity, drops: false, right: false };
    const tool = held && ITEMS[held] && ITEMS[held].kind === 'tool' ? ITEMS[held] : null;
    const kind = toolFor(id), need = NEEDS[id] || 0;
    const right = !!(tool && kind && tool.tool === kind);
    const level = right && kind === 'pick' ? tool.level : 0;
    const drops = need === 0 || level >= need;
    let time = hard * 1.1;
    if (right) time /= tool.speed;
    if (!drops) time *= 3.2;
    if (IS_INSTANT.has(id)) time = 0.05;
    return { time: Math.max(0.05, time), drops, right };
  }

  // What breaking a block gives you in survival.
  drops(id, held, rnd = Math.random) {
    const out = [];
    const add = (i, n = 1) => { if (n > 0) out.push([i, n]); };
    const tool = held && ITEMS[held] && ITEMS[held].kind === 'tool' ? ITEMS[held] : null;
    switch (id) {
      case B.COAL: add(IT.COAL, 1); break;
      case B.DIAMOND_ORE: add(IT.DIAMOND, 1); break;
      case B.LEAVES: case B.BIRCH_LEAVES: case B.SPRUCE_LEAVES: case B.JUNGLE_LEAVES: case B.ACACIA_LEAVES: {
        const r = rnd();
        if (r < 0.07) add(id === B.LEAVES || id === B.JUNGLE_LEAVES ? IT.APPLE : IT.STICK, 1);
        else if (r < 0.13) add(IT.STICK, 1 + Math.floor(rnd() * 2));
        else if (r < 0.4) add(id, 1); // keep some leaves for feeding animals
        break;
      }
      case B.TALL_GRASS: case B.FERN: case B.DRY_TALL_GRASS: if (rnd() < 0.14) add(IT.SEEDS, 1); if (rnd() < 0.03) add(IT.BERRIES, 1); break;
      case B.WHEAT: add(IT.WHEAT, 1); add(IT.SEEDS, 1 + Math.floor(rnd() * 2)); break;
      case B.SPROUT: add(IT.SEEDS, 1); break;
      case B.GRAVEL: add(B.GRAVEL, 1); break;
      case B.GLASS: case B.ICE: break;
      case B.WEB: if (tool && tool.tool === 'sword') add(IT.STRING, 1); break;
      case B.MELON: add(IT.BERRIES, 3 + Math.floor(rnd() * 3)); break;
      case B.CRYSTAL: add(B.CRYSTAL, 1); break;
      case B.MOON_DUST: add(rnd() < 0.08 ? IT.MOON_CHEESE : B.MOON_DUST, 1); break;
      default: { const d = BLOCKS[id] ? BLOCKS[id].drop : 0; if (d) add(d, 1); }
    }
    return out;
  }

  // Crops: planted seeds grow into wheat over a couple of minutes.
  plant(x, y, z) { this.crops.push({ x, y, z, t: 70 + Math.random() * 70 }); }
  growCrops(dt, world, setBlock) {
    for (let i = this.crops.length - 1; i >= 0; i--) {
      const c = this.crops[i]; c.t -= dt;
      if (c.t > 0) continue;
      if (!world.isLoaded(c.x, c.z)) continue;
      if (world.getBlock(c.x, c.y, c.z) === B.SPROUT) setBlock(c.x, c.y, c.z, B.WHEAT);
      this.crops.splice(i, 1);
    }
  }
}
const IS_INSTANT = new Set([B.TALL_GRASS, B.FERN, B.DRY_TALL_GRASS, B.FLOWER_RED, B.FLOWER_YELLOW, B.FLOWER_BLUE, B.FLOWER_WHITE, B.DEAD_BUSH, B.MUSHROOM_RED, B.MUSHROOM_BROWN, B.WHEAT, B.SPROUT, B.TORCH]);
export { toolFor };

// ----- HUD icons (9x9 pixel art, drawn once) -----
function icon(rows, pal) {
  const c = document.createElement('canvas'); c.width = c.height = 9; const g = c.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.' && pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); } }));
  return c.toDataURL();
}
const DRUM = ['......XX.', '.....XBBX', '....XBBX.', '..XXMMX..', '.XMMMMX..', 'XMMhMMX..', 'XMMMMX...', 'XMMMX....', '.XXX.....'];
const DRUM_HALF_PAL = { X: '#1a0f08', B: '#f4ead8', M: '#2a1a10', h: '#2a1a10' };
export const HUD_ICONS = {
  foodFull: icon(DRUM, { X: '#1a0f08', B: '#f4ead8', M: '#b8642a', h: '#f0a060' }),
  foodHalf: icon(DRUM.map(r => r.slice(0, 4).replace(/M/g, 'm').replace(/h/g, 'm') + r.slice(4)), { ...DRUM_HALF_PAL, m: '#b8642a', M: '#3a2416' }),
  foodEmpty: icon(DRUM, { X: '#1a0f08', B: '#5a4a3a', M: '#3a2416', h: '#3a2416' }),
  foodHungry: icon(DRUM, { X: '#1a0f08', B: '#d8e0b0', M: '#6a8a2a', h: '#9ab84a' }),
  bubble: icon(['..XXXXX..', '.XWWBBBX.', 'XWWBBBBBX', 'XWBBBBBBX', 'XBBBBBBBX', 'XBBBBBBBX', 'XBBBBBBBX', '.XBBBBBX.', '..XXXXX..'], { X: '#1a3a8a', W: '#ffffff', B: '#6ab8ff' }),
  pop: icon(['.........', '..X...X..', '...X.X...', '.X.....X.', '.........', '.X.....X.', '...X.X...', '..X...X..', '.........'], { X: '#9ad8ff' }),
};
