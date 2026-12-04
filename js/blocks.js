// Block registry. Add new blocks here (and a painter in textures.js for any new tile).
export const TILES = [
  'grass_top', 'grass_side', 'dirt', 'stone', 'cobble', 'sand', 'log_side', 'log_top', 'leaves', 'planks',
  'glass', 'water', 'bedrock', 'brick', 'snow', 'snow_side', 'gravel', 'coal_ore', 'iron_ore',
  'wool_white', 'wool_red', 'wool_blue', 'wool_yellow', 'wool_green', 'wool_black', 'glow', 'ice',
];
const T = Object.fromEntries(TILES.map((n, i) => [n, i]));

export const OPAQUE = 0, CUTOUT = 1, LIQUID = 2, TRANSLUCENT = 3;

export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, COBBLE: 4, SAND: 5, LOG: 6, LEAVES: 7, PLANKS: 8, GLASS: 9,
  WATER: 10, BEDROCK: 11, BRICK: 12, SNOW: 13, GRAVEL: 14, COAL: 15, IRON: 16,
  WOOL_WHITE: 17, WOOL_RED: 18, WOOL_BLUE: 19, WOOL_YELLOW: 20, WOOL_GREEN: 21, WOOL_BLACK: 22, GLOW: 23, ICE: 24,
};

export const BLOCKS = [];
BLOCKS[0] = { id: 0, name: 'Air', type: -1, solid: false, hardness: 0, drop: 0 };

function def(id, name, tiles, o = {}) {
  const t = typeof tiles === 'string' ? [tiles, tiles, tiles] : tiles;
  BLOCKS[id] = {
    id, name, top: T[t[0]], bottom: T[t[1]], side: T[t[2]],
    type: o.type ?? OPAQUE, solid: o.solid ?? true, hardness: o.hardness ?? 1,
    drop: o.drop === undefined ? id : o.drop, emissive: !!o.emissive, sound: o.sound || 'stone',
  };
}

def(B.GRASS, 'Grass Block', ['grass_top', 'dirt', 'grass_side'], { hardness: 0.9, drop: B.DIRT, sound: 'grass' });
def(B.DIRT, 'Dirt', 'dirt', { hardness: 0.75, sound: 'grass' });
def(B.STONE, 'Stone', 'stone', { hardness: 2.5, drop: B.COBBLE });
def(B.COBBLE, 'Cobblestone', 'cobble', { hardness: 3 });
def(B.SAND, 'Sand', 'sand', { hardness: 0.75, sound: 'sand' });
def(B.LOG, 'Log', ['log_top', 'log_top', 'log_side'], { hardness: 2, sound: 'wood' });
def(B.LEAVES, 'Leaves', 'leaves', { type: CUTOUT, hardness: 0.3, drop: 0, sound: 'grass' });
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

// Fast lookup tables used by the mesher and physics.
export const TYPE = new Int8Array(256).fill(-1);
export const SOLID = new Uint8Array(256);
export const OPQ = new Uint8Array(256); // fully opaque cube (hides neighbours, casts AO)
for (const b of BLOCKS) {
  if (!b || b.id === 0) continue;
  TYPE[b.id] = b.type; SOLID[b.id] = b.solid ? 1 : 0; OPQ[b.id] = b.type === OPAQUE ? 1 : 0;
}
OPQ[0] = 0;

export const CREATIVE_LIST = BLOCKS.filter(b => b && b.id !== 0).map(b => b.id);
