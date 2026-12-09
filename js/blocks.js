// Block registry. Add new blocks here (and a painter in textures.js for any new tile).
import { FLASH_TILES } from './flashtex.js';
import { SPIDER_TILES } from './spidertex.js';
export const TILES = [
  'grass_top', 'grass_side', 'dirt', 'stone', 'cobble', 'sand', 'log_side', 'log_top', 'leaves', 'planks',
  'glass', 'water', 'bedrock', 'brick', 'snow', 'snow_side', 'gravel', 'coal_ore', 'iron_ore',
  'wool_white', 'wool_red', 'wool_blue', 'wool_yellow', 'wool_green', 'wool_black', 'glow', 'ice',
  // biomes & trees
  'birch_side', 'birch_top', 'birch_leaves', 'spruce_side', 'spruce_top', 'spruce_leaves',
  'jungle_side', 'jungle_top', 'jungle_leaves', 'acacia_side', 'acacia_top', 'acacia_leaves',
  'cactus_side', 'cactus_top', 'sandstone_side', 'sandstone_top', 'red_sand',
  'terra_orange', 'terra_red', 'terra_yellow', 'terra_white', 'terra_brown',
  'dry_grass_top', 'dry_grass_side', 'lush_grass_top', 'lush_grass_side', 'swamp_grass_top', 'swamp_grass_side',
  'snow_block', 'packed_ice', 'pumpkin_side', 'pumpkin_top', 'melon_side', 'melon_top',
  // plants (drawn as crossed quads)
  'tall_grass', 'fern', 'flower_red', 'flower_yellow', 'flower_blue', 'flower_white', 'dead_bush',
  'mushroom_red', 'mushroom_brown', 'web', 'dry_tall_grass',
  // structures, ores & secrets
  'mossy_cobble', 'stone_brick', 'cracked_brick', 'mossy_brick', 'chiseled', 'gold_ore', 'diamond_ore', 'obsidian',
  'doom_steel', 'doom_trim', 'chest_side', 'chest_top', 'altar_golem', 'altar_queen', 'altar_doom', 'altar_top',
  'bookshelf', 'gold_block', 'diamond_block', 'lantern', 'lantern_top',
  // villages, crafting & space
  'crafting_top', 'crafting_side', 'furnace_side', 'farmland', 'wheat', 'hay_top', 'hay_side', 'path_top',
  'moon_rock', 'moon_dust', 'crystal', 'alien_metal', 'mars_sand', 'mars_rock', 'torch', 'sprout',
  // architecture
  'roof_red', 'roof_slate', 'plaster', 'window', 'fence', 'fence_top', 'doom_brick', 'doom_glass', 'banner_doom',
  // working blocks: doors, trapdoors, ladders, beds, gates
  'door_lo', 'door_hi', 'trapdoor', 'ladder', 'bed_head', 'bed_foot', 'bed_side', 'bed_foot_blue', 'bed_side_blue', 'gate',
  // Central City, the Flash world (flashtex.js)
  ...FLASH_TILES,
  // New York, the Spider-Man world (spidertex.js)
  ...SPIDER_TILES,
];
const T = Object.fromEntries(TILES.map((n, i) => [n, i]));

export const OPAQUE = 0, CUTOUT = 1, LIQUID = 2, TRANSLUCENT = 3, PLANT = 4, SHAPE = 5; // SHAPE: drawn as a few thin boxes (BLOCKS[id].boxes)

export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, COBBLE: 4, SAND: 5, LOG: 6, LEAVES: 7, PLANKS: 8, GLASS: 9,
  WATER: 10, BEDROCK: 11, BRICK: 12, SNOW: 13, GRAVEL: 14, COAL: 15, IRON: 16,
  WOOL_WHITE: 17, WOOL_RED: 18, WOOL_BLUE: 19, WOOL_YELLOW: 20, WOOL_GREEN: 21, WOOL_BLACK: 22, GLOW: 23, ICE: 24,
  BIRCH_LOG: 25, BIRCH_LEAVES: 26, SPRUCE_LOG: 27, SPRUCE_LEAVES: 28, JUNGLE_LOG: 29, JUNGLE_LEAVES: 30,
  ACACIA_LOG: 31, ACACIA_LEAVES: 32, CACTUS: 33, SANDSTONE: 34, RED_SAND: 35,
  TERRA_ORANGE: 36, TERRA_RED: 37, TERRA_YELLOW: 38, TERRA_WHITE: 39, TERRA_BROWN: 40,
  DRY_GRASS: 41, LUSH_GRASS: 42, SWAMP_GRASS: 43, SNOW_BLOCK: 44, PACKED_ICE: 45, PUMPKIN: 46, MELON: 47,
  TALL_GRASS: 48, FERN: 49, FLOWER_RED: 50, FLOWER_YELLOW: 51, FLOWER_BLUE: 52, FLOWER_WHITE: 53, DEAD_BUSH: 54,
  MUSHROOM_RED: 55, MUSHROOM_BROWN: 56, WEB: 57, DRY_TALL_GRASS: 58,
  MOSSY_COBBLE: 59, STONE_BRICK: 60, CRACKED_BRICK: 61, MOSSY_BRICK: 62, CHISELED: 63, GOLD_ORE: 64, DIAMOND_ORE: 65,
  OBSIDIAN: 66, DOOM_STEEL: 67, DOOM_TRIM: 68, CHEST: 69, ALTAR_GOLEM: 70, ALTAR_QUEEN: 71, ALTAR_DOOM: 72,
  BOOKSHELF: 73, GOLD_BLOCK: 74, DIAMOND_BLOCK: 75, LANTERN: 76, GHOST_BRICK: 77,
  CRAFTING_TABLE: 78, FURNACE: 79, FARMLAND: 80, WHEAT: 81, HAY: 82, PATH: 83,
  MOON_ROCK: 84, MOON_DUST: 85, CRYSTAL: 86, ALIEN_METAL: 87, MARS_SAND: 88, MARS_ROCK: 89, TORCH: 90, SPROUT: 91,
  ROOF_RED: 92, ROOF_SLATE: 93, PLASTER: 94, WINDOW: 95, FENCE: 96, DOOM_BRICK: 97, DOOM_GLASS: 98, BANNER_DOOM: 99,
  // Working blocks live at 200+ (items skip those ids). A door is 8 ids: DOOR + axis + 2*open + 4*upper half.
  DOOR: 200, TRAPDOOR: 208, TRAPDOOR_OPEN: 209, LADDER: 210, BED: 214, BED_HEAD: 215, BED_BLUE: 216, BED_HEAD_BLUE: 217, GATE: 218,
  // Central City (the Flash world): 240-254.
  ASPHALT: 240, ROAD_LINE: 241, SIDEWALK: 242, CITY_BRICK: 243, OFFICE_GLASS: 244, OFFICE_LIT: 245, CONCRETE: 246, STAR_STEEL: 247,
  STAR_GLASS: 248, LAB_FLOOR: 249, LAB_SCREEN: 250, PIPE_CELL: 251, TREADMILL: 252, CAFE_SIGN: 253, ACCEL_RING: 254,
  CC_PROP: 239, // invisible and solid: the footprint of a street prop (the prop itself is a voxel model, flash.js)
  // New York (the Spider-Man world): 222-229, 231-238 and 192-197 (218-221 are the gate's states, 230 is an item).
  BROWNSTONE: 222, TOWER_GLASS: 223, TOWER_LIT: 224, LIMESTONE: 225, LIME_WINDOW: 226, TAR_ROOF: 227, WATER_TANK: 228, GIRDER: 229,
  NY_ROAD: 231, NY_LINE: 232, NY_WALK: 233, CROSSWALK: 234, BILLBOARD: 235, OSCORP_GLASS: 236, BUGLE_SIGN: 237, FIRE_ESCAPE: 238,
  SASH_WINDOW: 192, SASH_BLIND: 193, NY_BRICK: 194, GLASS_BAND: 195, CORNICE: 196, LAMP_POST: 197,
};

export const BLOCKS = [];
BLOCKS[0] = { id: 0, name: 'Air', type: -1, solid: false, hardness: 0, drop: 0 };

function def(id, name, tiles, o = {}) {
  const t = typeof tiles === 'string' ? [tiles, tiles, tiles] : tiles;
  BLOCKS[id] = {
    id, name, top: T[t[0]], bottom: T[t[1]], side: T[t[2]],
    type: o.type ?? OPAQUE, solid: o.solid ?? true, hardness: o.hardness ?? 1,
    drop: o.drop === undefined ? id : o.drop, emissive: !!o.emissive, sound: o.sound || 'stone',
    hidden: !!o.hidden, variant: !!o.variant, icon: o.icon ? o.icon.map(n => T[n]) : null,
  };
}
const plant = (id, name, tile, o = {}) => def(id, name, tile, { type: PLANT, solid: false, hardness: 0.05, sound: 'grass', ...o });

def(B.GRASS, 'Grass Block', ['grass_top', 'dirt', 'grass_side'], { hardness: 0.9, drop: B.DIRT, sound: 'grass' });
def(B.DIRT, 'Dirt', 'dirt', { hardness: 0.75, sound: 'grass' });
def(B.STONE, 'Stone', 'stone', { hardness: 2.5, drop: B.COBBLE });
def(B.COBBLE, 'Cobblestone', 'cobble', { hardness: 3 });
def(B.SAND, 'Sand', 'sand', { hardness: 0.75, sound: 'sand' });
def(B.LOG, 'Oak Log', ['log_top', 'log_top', 'log_side'], { hardness: 2, sound: 'wood' });
def(B.LEAVES, 'Oak Leaves', 'leaves', { type: CUTOUT, hardness: 0.3, drop: 0, sound: 'grass' });
def(B.PLANKS, 'Planks', 'planks', { hardness: 2, sound: 'wood' });
def(B.GLASS, 'Glass', 'glass', { type: CUTOUT, hardness: 0.45, drop: 0, sound: 'glass' });
def(B.WATER, 'Water', 'water', { type: LIQUID, solid: false, hardness: Infinity, drop: 0, sound: 'water' });
def(B.BEDROCK, 'Bedrock', 'bedrock', { hardness: Infinity, drop: 0 });
def(B.BRICK, 'Bricks', 'brick', { hardness: 3 });
def(B.SNOW, 'Snowy Dirt', ['snow', 'dirt', 'snow_side'], { hardness: 0.6, drop: B.DIRT, sound: 'cloth' });
def(B.GRAVEL, 'Gravel', 'gravel', { hardness: 0.9, sound: 'sand' });
def(B.COAL, 'Coal Ore', 'coal_ore', { hardness: 3 });
def(B.IRON, 'Iron Ore', 'iron_ore', { hardness: 3.5 });
def(B.WOOL_WHITE, 'White Wool', 'wool_white', { hardness: 1.2, sound: 'cloth' });
def(B.WOOL_RED, 'Red Wool', 'wool_red', { hardness: 1.2, sound: 'cloth' });
def(B.WOOL_BLUE, 'Blue Wool', 'wool_blue', { hardness: 1.2, sound: 'cloth' });
def(B.WOOL_YELLOW, 'Yellow Wool', 'wool_yellow', { hardness: 1.2, sound: 'cloth' });
def(B.WOOL_GREEN, 'Green Wool', 'wool_green', { hardness: 1.2, sound: 'cloth' });
def(B.WOOL_BLACK, 'Black Wool', 'wool_black', { hardness: 1.2, sound: 'cloth' });
def(B.GLOW, 'Glow Lamp', 'glow', { hardness: 0.45, emissive: true, sound: 'glass' });
def(B.ICE, 'Ice', 'ice', { type: TRANSLUCENT, hardness: 0.5, sound: 'glass' });

def(B.BIRCH_LOG, 'Birch Log', ['birch_top', 'birch_top', 'birch_side'], { hardness: 2, sound: 'wood' });
def(B.BIRCH_LEAVES, 'Birch Leaves', 'birch_leaves', { type: CUTOUT, hardness: 0.3, drop: 0, sound: 'grass' });
def(B.SPRUCE_LOG, 'Spruce Log', ['spruce_top', 'spruce_top', 'spruce_side'], { hardness: 2, sound: 'wood' });
def(B.SPRUCE_LEAVES, 'Spruce Needles', 'spruce_leaves', { type: CUTOUT, hardness: 0.3, drop: 0, sound: 'grass' });
def(B.JUNGLE_LOG, 'Jungle Log', ['jungle_top', 'jungle_top', 'jungle_side'], { hardness: 2, sound: 'wood' });
def(B.JUNGLE_LEAVES, 'Jungle Leaves', 'jungle_leaves', { type: CUTOUT, hardness: 0.3, drop: 0, sound: 'grass' });
def(B.ACACIA_LOG, 'Acacia Log', ['acacia_top', 'acacia_top', 'acacia_side'], { hardness: 2, sound: 'wood' });
def(B.ACACIA_LEAVES, 'Acacia Leaves', 'acacia_leaves', { type: CUTOUT, hardness: 0.3, drop: 0, sound: 'grass' });
def(B.CACTUS, 'Cactus', ['cactus_top', 'cactus_top', 'cactus_side'], { hardness: 0.4, sound: 'cloth' });
def(B.SANDSTONE, 'Sandstone', ['sandstone_top', 'sandstone_top', 'sandstone_side'], { hardness: 1.6 });
def(B.RED_SAND, 'Red Sand', 'red_sand', { hardness: 0.75, sound: 'sand' });
def(B.TERRA_ORANGE, 'Orange Clay', 'terra_orange', { hardness: 1.4 });
def(B.TERRA_RED, 'Red Clay', 'terra_red', { hardness: 1.4 });
def(B.TERRA_YELLOW, 'Yellow Clay', 'terra_yellow', { hardness: 1.4 });
def(B.TERRA_WHITE, 'White Clay', 'terra_white', { hardness: 1.4 });
def(B.TERRA_BROWN, 'Brown Clay', 'terra_brown', { hardness: 1.4 });
def(B.DRY_GRASS, 'Savanna Grass', ['dry_grass_top', 'dirt', 'dry_grass_side'], { hardness: 0.9, drop: B.DIRT, sound: 'grass' });
def(B.LUSH_GRASS, 'Jungle Grass', ['lush_grass_top', 'dirt', 'lush_grass_side'], { hardness: 0.9, drop: B.DIRT, sound: 'grass' });
def(B.SWAMP_GRASS, 'Swamp Grass', ['swamp_grass_top', 'dirt', 'swamp_grass_side'], { hardness: 0.9, drop: B.DIRT, sound: 'grass' });
def(B.SNOW_BLOCK, 'Snow', 'snow_block', { hardness: 0.4, sound: 'cloth' });
def(B.PACKED_ICE, 'Packed Ice', 'packed_ice', { hardness: 0.8, sound: 'glass' });
def(B.PUMPKIN, 'Pumpkin', ['pumpkin_top', 'pumpkin_top', 'pumpkin_side'], { hardness: 1, sound: 'wood' });
def(B.MELON, 'Melon', ['melon_top', 'melon_top', 'melon_side'], { hardness: 1, sound: 'wood' });

plant(B.TALL_GRASS, 'Tall Grass', 'tall_grass', { drop: 0 });
plant(B.FERN, 'Fern', 'fern', { drop: 0 });
plant(B.FLOWER_RED, 'Red Flower', 'flower_red');
plant(B.FLOWER_YELLOW, 'Yellow Flower', 'flower_yellow');
plant(B.FLOWER_BLUE, 'Blue Flower', 'flower_blue');
plant(B.FLOWER_WHITE, 'White Flower', 'flower_white');
plant(B.DEAD_BUSH, 'Dead Bush', 'dead_bush', { drop: 0 });
plant(B.MUSHROOM_RED, 'Red Mushroom', 'mushroom_red');
plant(B.MUSHROOM_BROWN, 'Brown Mushroom', 'mushroom_brown');
plant(B.WEB, 'Web', 'web', { hardness: 0.6, sound: 'cloth' });
plant(B.DRY_TALL_GRASS, 'Dry Grass', 'dry_tall_grass', { drop: 0 });

def(B.MOSSY_COBBLE, 'Mossy Cobblestone', 'mossy_cobble', { hardness: 3 });
def(B.STONE_BRICK, 'Stone Bricks', 'stone_brick', { hardness: 3 });
def(B.CRACKED_BRICK, 'Cracked Stone Bricks', 'cracked_brick', { hardness: 2.5 });
def(B.MOSSY_BRICK, 'Mossy Stone Bricks', 'mossy_brick', { hardness: 3 });
def(B.CHISELED, 'Chiseled Stone', 'chiseled', { hardness: 3 });
def(B.GOLD_ORE, 'Gold Ore', 'gold_ore', { hardness: 4 });
def(B.DIAMOND_ORE, 'Diamond Ore', 'diamond_ore', { hardness: 5 });
def(B.OBSIDIAN, 'Obsidian', 'obsidian', { hardness: 12 });
def(B.DOOM_STEEL, 'Doom Steel', 'doom_steel', { hardness: 10 });
def(B.DOOM_TRIM, 'Doom Trim', 'doom_trim', { hardness: 10 });
def(B.CHEST, 'Chest', ['chest_top', 'chest_top', 'chest_side'], { hardness: 2, sound: 'wood' }); // keeps what you put in it
def(B.ALTAR_GOLEM, 'Golem Altar', ['altar_top', 'obsidian', 'altar_golem'], { hardness: Infinity, drop: 0, emissive: true });
def(B.ALTAR_QUEEN, 'Hive Altar', ['altar_top', 'obsidian', 'altar_queen'], { hardness: Infinity, drop: 0, emissive: true });
def(B.ALTAR_DOOM, 'Doom Throne Altar', ['altar_top', 'obsidian', 'altar_doom'], { hardness: Infinity, drop: 0, emissive: true });
def(B.BOOKSHELF, 'Bookshelf', ['planks', 'planks', 'bookshelf'], { hardness: 1.5, sound: 'wood' });
def(B.GOLD_BLOCK, 'Gold Block', 'gold_block', { hardness: 4 });
def(B.DIAMOND_BLOCK, 'Diamond Block', 'diamond_block', { hardness: 5 });
// A small iron lantern (cut out of its block): hangs from a chain or an arm, or sits on a post.
def(B.LANTERN, 'Lantern', ['lantern_top', 'lantern_top', 'lantern'], { type: CUTOUT, hardness: 0.5, emissive: true, sound: 'glass' });
// Looks exactly like stone bricks, but you can walk straight through it. Secret doors!
def(B.GHOST_BRICK, 'Secret Wall', 'stone_brick', { solid: false, hardness: 0.5, hidden: true });

def(B.CRAFTING_TABLE, 'Crafting Table', ['crafting_top', 'planks', 'crafting_side'], { hardness: 2, sound: 'wood' });
def(B.FURNACE, 'Furnace', ['cobble', 'cobble', 'furnace_side'], { hardness: 3.5 });
def(B.FARMLAND, 'Farmland', ['farmland', 'dirt', 'dirt'], { hardness: 0.7, drop: B.DIRT, sound: 'grass' });
plant(B.WHEAT, 'Wheat', 'wheat');
def(B.HAY, 'Hay Bale', ['hay_top', 'hay_top', 'hay_side'], { hardness: 0.6, sound: 'grass' });
def(B.PATH, 'Dirt Path', ['path_top', 'dirt', 'dirt'], { hardness: 0.7, drop: B.DIRT, sound: 'grass' });
def(B.MOON_ROCK, 'Moon Rock', 'moon_rock', { hardness: 2.5 });
def(B.MOON_DUST, 'Moon Dust', ['moon_dust', 'moon_rock', 'moon_dust'], { hardness: 0.8, sound: 'grass' });
def(B.CRYSTAL, 'Alien Crystal', 'crystal', { hardness: 1.5, emissive: true, sound: 'glass' });
def(B.ALIEN_METAL, 'Alien Alloy', 'alien_metal', { hardness: 5 });
def(B.MARS_SAND, 'Red Planet Sand', 'mars_sand', { hardness: 0.6, sound: 'grass' });
def(B.MARS_ROCK, 'Red Planet Rock', 'mars_rock', { hardness: 2.5 });
plant(B.TORCH, 'Torch', 'torch', { hardness: 0.05, sound: 'wood', emissive: true }); // its flame lights the area
plant(B.SPROUT, 'Wheat Sprout', 'sprout', { drop: 0 });
// Architecture: roofs, walls, windows and the trappings of Doom's Citadel. (Ids 92-99: items start at 100.)
def(B.ROOF_RED, 'Clay Roof Tiles', 'roof_red', { hardness: 2 });
def(B.ROOF_SLATE, 'Slate Roof Tiles', 'roof_slate', { hardness: 2.5 });
def(B.PLASTER, 'Plaster', 'plaster', { hardness: 1.2 });
def(B.WINDOW, 'Window', 'window', { type: CUTOUT, hardness: 0.6, sound: 'glass' });
def(B.FENCE, 'Fence', ['fence_top', 'fence_top', 'fence'], { type: CUTOUT, hardness: 2, sound: 'wood' });
def(B.DOOM_BRICK, 'Doom Bricks', 'doom_brick', { hardness: 8 });
def(B.DOOM_GLASS, 'Doom Glass', 'doom_glass', { hardness: 3, emissive: true, sound: 'glass' });
def(B.BANNER_DOOM, 'Doom Banner', 'banner_doom', { hardness: 0.8, sound: 'cloth' });

// Central City (flashworld.js): streets, towers and STAR Labs.
def(B.ASPHALT, 'Asphalt', 'asphalt', { hardness: 2 });
def(B.ROAD_LINE, 'Road Line', ['asphalt_line', 'asphalt', 'asphalt'], { hardness: 2 });
def(B.SIDEWALK, 'Sidewalk', ['sidewalk', 'concrete', 'concrete'], { hardness: 2.2 });
def(B.CITY_BRICK, 'City Brick', 'city_brick', { hardness: 3 });
def(B.OFFICE_GLASS, 'Office Glass', 'office_glass', { hardness: 1.2, sound: 'glass' });
def(B.OFFICE_LIT, 'Lit Office Window', 'office_lit', { hardness: 1.2, emissive: true, sound: 'glass' });
def(B.CONCRETE, 'Concrete', 'concrete', { hardness: 3 });
def(B.STAR_STEEL, 'STAR Labs Cladding', 'star_steel', { hardness: 5 });
def(B.STAR_GLASS, 'STAR Labs Glass', 'star_glass', { type: TRANSLUCENT, hardness: 1, sound: 'glass' });
def(B.LAB_FLOOR, 'Lab Floor', 'lab_floor', { hardness: 2 });
def(B.LAB_SCREEN, 'Lab Monitor', ['star_steel', 'star_steel', 'lab_screen'], { hardness: 1, emissive: true, sound: 'glass' });
def(B.PIPE_CELL, 'Pipeline Cell Field', 'pipe_cell', { type: CUTOUT, hardness: 6, emissive: true, sound: 'glass' });
def(B.TREADMILL, 'Speed Lab Treadmill', ['treadmill', 'star_steel', 'star_steel'], { hardness: 4 });
def(B.CAFE_SIGN, 'Cafe Sign', 'cafe_sign', { hardness: 1, emissive: true, sound: 'wood' });
def(B.ACCEL_RING, 'Accelerator Ring', 'accel_ring', { hardness: 8, emissive: true });

// New York (spiderworld.js): towers, rooftops and streets to swing through.
def(B.BROWNSTONE, 'Brownstone', 'brownstone', { hardness: 3 });
def(B.TOWER_GLASS, 'Tower Glass', 'tower_glass', { hardness: 1.2, sound: 'glass' });
def(B.TOWER_LIT, 'Lit Tower Window', 'tower_lit', { hardness: 1.2, emissive: true, sound: 'glass' });
def(B.LIMESTONE, 'Limestone', 'limestone', { hardness: 3 });
def(B.LIME_WINDOW, 'Limestone Window', ['limestone', 'limestone', 'lime_window'], { hardness: 2 });
def(B.TAR_ROOF, 'Roof Tar', 'tar_roof', { hardness: 1.5 });
def(B.WATER_TANK, 'Water Tower', ['tank_top', 'tank_top', 'tank_wood'], { hardness: 2, sound: 'wood' });
def(B.GIRDER, 'Steel Girder', 'girder', { type: CUTOUT, hardness: 6 });
def(B.NY_ROAD, 'City Road', 'ny_road', { hardness: 2 });
def(B.NY_LINE, 'Lane Line', ['ny_line', 'ny_road', 'ny_road'], { hardness: 2 });
def(B.NY_WALK, 'City Sidewalk', ['ny_walk', 'ny_walk', 'limestone'], { hardness: 2.2 });
def(B.CROSSWALK, 'Crosswalk', ['crosswalk', 'ny_road', 'ny_road'], { hardness: 2 });
def(B.BILLBOARD, 'Billboard', 'billboard', { hardness: 1, emissive: true });
def(B.OSCORP_GLASS, 'Oscorp Glass', 'oscorp_glass', { hardness: 1.5, sound: 'glass' });
def(B.BUGLE_SIGN, 'Bugle Globe Sign', 'bugle_sign', { hardness: 1, emissive: true });
def(B.FIRE_ESCAPE, 'Fire Escape', ['fire_escape', 'fire_escape', 'fire_rail'], { type: CUTOUT, hardness: 3 });
def(B.SASH_WINDOW, 'Sash Window', ['cornice_top', 'cornice_top', 'sash_window'], { hardness: 1, sound: 'glass' });
def(B.SASH_BLIND, 'Sash Window (Blind)', ['cornice_top', 'cornice_top', 'sash_blind'], { hardness: 1, sound: 'glass' });
def(B.NY_BRICK, 'City Brick', 'ny_brick', { hardness: 3 });
def(B.GLASS_BAND, 'Spandrel Glass', 'glass_band', { hardness: 1.2, sound: 'glass' });
def(B.CORNICE, 'Cornice', ['cornice_top', 'cornice_top', 'cornice'], { hardness: 3 });

// ----- Working blocks: doors, trapdoors, ladders, beds and gates -----
// Each is drawn as a few boxes, given in 16ths of a block: [x0, y0, z0, x1, y1, z1]. Ids that only differ by state
// (open, facing, which half) are 'variants': they drop and show in the block index as their base block.
const shaped = (id, name, tiles, boxes, o = {}) => { def(id, name, tiles, { type: SHAPE, hardness: 1.5, sound: 'wood', ...o }); BLOCKS[id].boxes = boxes; };
const swapXZ = bs => bs.map(([a, b, c, d, e, f]) => [c, b, a, f, e, d]);
// Door panel: closed it stands across the middle of its cell; open it lies flat against the cell's side.
for (let id = B.DOOR; id < B.DOOR + 8; id++) {
  const axis = id & 1, open = (id - B.DOOR) >> 1 & 1, upper = (id - B.DOOR) >> 2;
  const box = open ? [[0, 0, 0, 3, 16, 16]] : [[0, 0, 6.5, 16, 16, 9.5]];
  shaped(id, 'Door', ['planks', 'planks', upper ? 'door_hi' : 'door_lo'], axis ? swapXZ(box) : box,
    { solid: !open, drop: B.DOOR, variant: id !== B.DOOR, icon: ['door_hi', 'door_lo'] });
}
shaped(B.LAMP_POST, 'Lamp Post', 'lamp_iron', [[6.5, 0, 6.5, 9.5, 16, 9.5], [5.5, 0, 5.5, 10.5, 1.5, 10.5]], { hardness: 3, sound: 'metal' }); // New York street lamps
// Central City: the invisible, solid footprint under a street prop (the prop is drawn by flash.js).
shaped(B.CC_PROP, 'Street Prop', 'concrete', [], { hardness: Infinity, drop: 0, variant: true, sound: 'metal' });
shaped(B.TRAPDOOR, 'Trapdoor', 'trapdoor', [[0, 13, 0, 16, 16, 16]], { icon: ['trapdoor'] });
shaped(B.TRAPDOOR_OPEN, 'Trapdoor', 'trapdoor', [[0, 0, 0, 16, 16, 3]], { solid: false, drop: B.TRAPDOOR, variant: true });
// Ladders hug the wall they were put against: -x, +x, -z, +z side of the cell.
[[0, 0, 0, 1, 16, 16], [15, 0, 0, 16, 16, 16], [0, 0, 0, 16, 16, 1], [0, 0, 15, 16, 16, 16]].forEach((box, i) =>
  shaped(B.LADDER + i, 'Ladder', 'ladder', [box], { solid: false, hardness: 0.6, drop: B.LADDER, variant: i > 0, icon: ['ladder'] }));
// Beds: two blocks, the foot (blanket) and the head (pillow). Sleep in one at night.
const BED_BOX = [[0, 3, 0, 16, 9, 16], [0, 0, 0, 2, 3, 2], [14, 0, 0, 16, 3, 2], [0, 0, 14, 2, 3, 16], [14, 0, 14, 16, 3, 16]];
shaped(B.BED, 'Red Bed', ['bed_foot', 'planks', 'bed_side'], BED_BOX, { hardness: 0.4, sound: 'cloth' });
shaped(B.BED_HEAD, 'Red Bed', ['bed_head', 'planks', 'bed_side'], BED_BOX, { hardness: 0.4, sound: 'cloth', drop: B.BED, variant: true });
shaped(B.BED_BLUE, 'Blue Bed', ['bed_foot_blue', 'planks', 'bed_side_blue'], BED_BOX, { hardness: 0.4, sound: 'cloth' });
shaped(B.BED_HEAD_BLUE, 'Blue Bed', ['bed_head', 'planks', 'bed_side_blue'], BED_BOX, { hardness: 0.4, sound: 'cloth', drop: B.BED_BLUE, variant: true });
// Gates: two stiles and two rails across the cell; open, the two leaves swing back against the posts.
const GATE_SHUT = [[0, 5, 7, 2, 15, 9], [14, 5, 7, 16, 15, 9], [2, 6, 7, 14, 8, 9], [2, 11, 7, 14, 13, 9], [7, 7, 7, 9, 12, 9]];
const GATE_OPEN = [[0, 5, 7, 2, 15, 9], [14, 5, 7, 16, 15, 9], [0, 6, 9, 2, 8, 15], [0, 11, 9, 2, 13, 15], [14, 6, 9, 16, 8, 15], [14, 11, 9, 16, 13, 15]];
for (let i = 0; i < 4; i++) {
  const open = i >> 1, box = open ? GATE_OPEN : GATE_SHUT;
  shaped(B.GATE + i, 'Gate', 'planks', i & 1 ? swapXZ(box) : box, { solid: !open, drop: B.GATE, variant: i > 0, icon: ['gate'] });
}
export const IS_DOOR = id => id >= B.DOOR && id < B.DOOR + 8;
export const IS_LADDER = id => id >= B.LADDER && id < B.LADDER + 4;
export const IS_BED = id => id >= B.BED && id <= B.BED_HEAD_BLUE;
export const IS_GATE = id => id >= B.GATE && id < B.GATE + 4;
export const IS_TRAPDOOR = id => id === B.TRAPDOOR || id === B.TRAPDOOR_OPEN;

// Fast lookup tables used by the mesher and physics.
export const TYPE = new Int8Array(256).fill(-1);
export const SOLID = new Uint8Array(256);
export const OPQ = new Uint8Array(256); // fully opaque cube (hides neighbours, casts AO)
for (const b of BLOCKS) {
  if (!b || b.id === 0) continue;
  TYPE[b.id] = b.type; SOLID[b.id] = b.solid ? 1 : 0; OPQ[b.id] = b.type === OPAQUE ? 1 : 0;
}
OPQ[0] = 0;

export const IS_PLANT = id => TYPE[id] === PLANT;
export const IS_LEAVES = id => id === B.LEAVES || id === B.BIRCH_LEAVES || id === B.SPRUCE_LEAVES || id === B.JUNGLE_LEAVES || id === B.ACACIA_LEAVES;
const NOT_IN_CREATIVE = new Set([B.ALTAR_GOLEM, B.ALTAR_QUEEN, B.ALTAR_DOOM, B.GHOST_BRICK, B.SPROUT]);
export const CREATIVE_LIST = BLOCKS.filter(b => b && b.id !== 0 && !NOT_IN_CREATIVE.has(b.id) && !b.variant).map(b => b.id);
// Finer sound materials than the defaults (audio.js synthesises each: dig, place, hit and footsteps).
for (const [mat, ids] of Object.entries({
  dirt: [B.DIRT, B.FARMLAND, B.PATH, B.MOON_DUST],
  sand: [B.MARS_SAND],
  gravel: [B.GRAVEL, B.TAR_ROOF],
  snow: [B.SNOW, B.SNOW_BLOCK],
  metal: [B.GOLD_BLOCK, B.DIAMOND_BLOCK, B.DOOM_STEEL, B.DOOM_TRIM, B.ALIEN_METAL, B.LANTERN, B.STAR_STEEL, B.ACCEL_RING, B.TREADMILL, B.GIRDER, B.FIRE_ESCAPE, B.LAMP_POST],
})) for (const id of ids) if (id !== undefined && BLOCKS[id]) BLOCKS[id].sound = mat;
