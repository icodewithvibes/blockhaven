// New York tiles (the Spider-Man world, spiderworld.js): hand-painted 16x16 pixel art in the game's style
// (small shade ramps, clustered noise, bevels). Original art. textures.js merges these painters into PAINT.
//
// Window glass is painted with alpha GLZ (about 0.7) inside otherwise solid blocks. The block shader
// (world.js) reads that as "glazing": those texels mirror the sky with a fresnel falloff and catch the sun,
// so curtain walls and sash windows reflect instead of looking like flat blue paint.
const S = 16, GLZ = 178;

// ---- shared pieces ----
// Glass body: dark tinted, a touch lighter at the top (sky behind you), darker low down (the room inside).
function glass(k, x, y, tint, y0 = 0, y1 = 15) {
  const t = (y - y0) / Math.max(1, y1 - y0);
  k.set(x, y, k.vary(k.mul(tint, 1.18 - t * 0.36), 0.035), GLZ);
}

// Brownstone: smooth chocolate sandstone laid in long ashlar blocks with soft joints and a little weathering.
function brownstone(k) {
  const f = k.fbm([0.55, 0.3, 0.15], [8, 4, 2]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const row = y >> 3, off = row ? 8 : 0, bx = (x + off) & 15, by = y & 7;
    if (by === 7 || bx === 15) { k.set(x, y, k.vary([84, 54, 44], 0.05)); continue; }
    const shade = (by === 0 ? 1.08 : by === 6 ? 0.92 : 1) * (row ? 0.96 : 1.02) * (0.9 + f(x, y) * 0.2);
    k.set(x, y, k.vary(k.mul([124, 80, 62], shade), 0.025));
  }
  // rain has run down from a few joints
  for (const x of [3, 11]) for (let y = 1; y < 6; y++) if (k.r() < 0.6) k.set(x, y, k.mul(k.get(x, y), 0.9));
}
// New York red brick: running bond, three-pixel bricks on light mortar, every brick its own shade.
function nyBrick(k) {
  const pal = [[150, 64, 48], [138, 58, 44], [162, 76, 56], [128, 54, 42], [146, 70, 52]];
  for (let c = 0; c < 4; c++) for (let b = 0; b < 3; b++) {
    const x0 = b * 8 - (c % 2 ? 4 : 0), base = k.r() < 0.12 ? [104, 46, 38] : pal[Math.floor(k.r() * pal.length)];
    for (let y = c * 4; y < c * 4 + 3; y++) for (let x = x0; x < x0 + 7; x++) {
      if (x < 0 || x >= S) continue;
      const kk = y === c * 4 ? 1.1 : y === c * 4 + 2 ? 0.9 : 1;
      k.set(x, y, k.vary(k.mul(base, kk), 0.05));
    }
  }
  for (let c = 0; c < 4; c++) {
    for (let x = 0; x < S; x++) k.set(x, c * 4 + 3, k.vary([150, 142, 130], 0.05));
    for (const x of c % 2 ? [3, 11] : [7, 15]) for (let y = c * 4; y < c * 4 + 3; y++) k.set(x, y, k.vary([140, 132, 120], 0.05));
  }
}
// Limestone: pale cream ashlar with a fine grain and crisp, slightly shadowed joints.
function limestone(k) {
  k.paintRamp(k.ramp([208, 198, 174], [0.93, 0.97, 1, 1.03]), 0.12, k.fbm([0.6, 0.4], [8, 4]));
  for (let i = 0; i < S; i++) { k.set(i, 7, [170, 160, 138]); k.set(i, 15, [170, 160, 138]); k.set(i, 0, [222, 214, 194]); k.set(i, 8, [218, 210, 190]); }
  for (let y = 0; y < 7; y++) k.set(5, y, [174, 164, 142]); for (let y = 8; y < 15; y++) k.set(12, y, [174, 164, 142]);
}
// One storey-high strip of curtain wall: a slim aluminium mullion with its shadow, then a full pane.
function curtain(k, tint) {
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (x === 0) { k.set(x, y, k.vary([182, 190, 200], 0.03)); continue; }
    if (x === 1) { k.set(x, y, k.vary([74, 82, 94], 0.03)); continue; }
    glass(k, x, y, tint);
  }
}

export const SPIDER_TILES = ['brownstone', 'tower_glass', 'tower_lit', 'limestone', 'lime_window', 'tar_roof', 'tank_wood', 'girder',
  'ny_road', 'ny_line', 'ny_walk', 'crosswalk', 'billboard', 'oscorp_glass', 'bugle_sign', 'fire_escape', 'tank_top',
  'sash_window', 'sash_blind', 'ny_brick', 'glass_band', 'cornice', 'cornice_top', 'fire_rail', 'lamp_iron'];

export const SPIDER_PAINT = {
  brownstone,
  // Curtain wall: cool blue-grey glass between slim mullions (the shader adds the sky reflection).
  tower_glass: k => curtain(k, [44, 70, 96]),
  // A lit office behind the glass at night: a ceiling light strip, a warm back wall, a partition and desks.
  tower_lit: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (x === 0) { k.set(x, y, [70, 74, 82]); continue; }
      if (x === 1) { k.set(x, y, [40, 42, 48]); continue; }
      let c = k.mul([255, 222, 158], 1.04 - y * 0.022);
      if (y <= 1) c = [255, 250, 232];                       // the light strip
      else if (y === 2) c = [200, 176, 128];
      if (x === 10 && y > 3) c = [176, 140, 96];             // a partition edge
      if (y >= 11 && y <= 12 && (x < 8 || x > 11)) c = [118, 92, 66]; // desks
      if (y >= 13) c = [150, 118, 82];
      k.set(x, y, k.vary(c, 0.03), GLZ); // glazed: by day the shader shows mostly reflection, at night the room
    }
  },
  // The floor line between storeys: an aluminium cap over a dark spandrel panel (also glazed: it reflects).
  glass_band: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (x === 0) { k.set(x, y, k.vary([182, 190, 200], 0.03)); continue; }
      if (y === 0) { k.set(x, y, k.vary([196, 204, 214], 0.03)); continue; }
      if (y === 1) { k.set(x, y, k.vary([120, 128, 140], 0.03)); continue; }
      if (y === 15) { k.set(x, y, k.vary([60, 66, 76], 0.03)); continue; }
      k.set(x, y, k.vary(x === 1 ? [40, 44, 52] : [30, 38, 48], 0.04), GLZ);
    }
  },
  limestone,
  // Art Deco window: a tall recessed pane between stone piers, a bronze mullion and transom.
  lime_window: k => {
    limestone(k);
    for (let y = 0; y < S; y++) for (let x = 3; x < 13; x++) {
      if (x === 3 || x === 12) { k.set(x, y, k.vary([150, 140, 118], 0.04)); continue; } // reveal shadow
      if (x === 7 || x === 8 || y === 7) { k.set(x, y, k.vary(x === 7 || y === 7 ? [136, 104, 60] : [96, 72, 42], 0.05)); continue; }
      glass(k, x, y, [40, 54, 72], y < 7 ? 0 : 8, y < 7 ? 6 : 15);
    }
  },
  // Gravel ballast roof: dark, fine and even, with pale stones (nothing that repeats as a pattern).
  tar_roof: k => {
    k.paintRamp(k.ramp([70, 68, 66], [0.84, 0.92, 1, 1.08]), 0.5, k.fbm([0.3, 0.3, 0.4], [4, 2, 2]));
    k.speck([128, 122, 114], 18, 0.2); k.speck([44, 42, 42], 10, 0.1);
  },
  // Water-tower staves: weathered cedar planks running up, two iron hoops.
  tank_wood: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const st = x >> 2, edge = (x & 3) === 3, tone = [0.92, 1.04, 0.96, 1.08][st];
      k.set(x, y, k.vary(edge ? [72, 50, 34] : k.mul([138, 100, 70], tone * (1 - (y % 5 === 0 ? 0.06 : 0))), 0.08));
    }
    for (const y of [3, 12]) for (let x = 0; x < S; x++) { k.set(x, y, k.vary([58, 56, 58], 0.08)); k.set(x, y + 1, k.vary([40, 38, 40], 0.06)); }
  },
  // The tank's conical lid: dark shingles in rings.
  tank_top: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const r = Math.hypot(x - 7.5, y - 7.5), ring = Math.floor(r / 2.2) % 2;
      k.set(x, y, k.vary(ring ? [84, 70, 58] : [70, 58, 50], 0.08));
    }
    k.set(7, 7, [40, 40, 40]); k.set(8, 8, [40, 40, 40]);
  },
  // Red steel I-beam lattice (cutout): flanges top and bottom, diagonal bracing, rivets.
  girder: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const flange = y < 2 || y > 13 || x < 2 || x > 13, diag = Math.abs(x - y) < 1.5 || Math.abs(x + y - 15) < 1.5;
      if (!flange && !diag) { k.set(x, y, [0, 0, 0], 0); continue; }
      k.set(x, y, k.vary(k.mul([178, 64, 44], y === 0 || x === 0 ? 1.18 : y === 15 || x === 15 ? 0.72 : 1), 0.08));
    }
    for (const [x, y] of [[1, 1], [14, 1], [1, 14], [14, 14], [7, 0], [7, 15]]) k.set(x, y, [230, 140, 110]);
  },
  // City asphalt: dark, fine aggregate, low contrast so it doesn't tile into a grid.
  ny_road: k => {
    k.paintRamp(k.ramp([62, 62, 66], [0.9, 0.95, 1, 1.05]), 0.45, k.fbm([0.3, 0.35, 0.35], [4, 2, 2]));
    k.speck([96, 96, 100], 10, 0.15); k.speck([46, 46, 50], 8, 0.1);
  },
  // The same road with a worn white lane dash across it.
  ny_line: k => {
    SPIDER_PAINT.ny_road(k);
    for (let y = 6; y < 10; y++) for (let x = 0; x < 12; x++) if (k.r() > 0.12) k.set(x, y, k.vary([226, 226, 218], 0.06));
  },
  // Sidewalk: one big pale concrete flag per block, a joint on two edges, a few dark gum spots.
  ny_walk: k => {
    k.paintRamp(k.ramp([176, 174, 168], [0.94, 0.97, 1, 1.03]), 0.14, k.fbm([0.6, 0.4], [8, 4]));
    for (let i = 0; i < S; i++) { k.set(i, 0, [128, 126, 122]); k.set(0, i, [128, 126, 122]); k.set(i, 1, [190, 188, 182]); k.set(1, i, [190, 188, 182]); }
    k.speck([104, 104, 106], 3, 0.1);
  },
  // Zebra crossing: thick worn white bars over asphalt.
  crosswalk: k => {
    SPIDER_PAINT.ny_road(k);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (x >= 2 && x <= 13 && k.r() > 0.07) k.set(x, y, k.vary([230, 230, 224], 0.05));
  },
  // A big LED screen: a dark matrix of lit pixels whose colours flow in soft blobs (tileable noise, so
  // a wall of these reads as one continuous screen instead of a grid of little posters).
  billboard: k => {
    const n = k.fbm([0.6, 0.4], [16, 8]), pal = [[255, 60, 170], [255, 120, 60], [255, 210, 80], [80, 220, 255], [150, 90, 255]];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const v = n(x, y), c = pal[Math.min(pal.length - 1, Math.floor(v * pal.length * 1.2) % pal.length)];
      k.set(x, y, (x % 2 || y % 2) ? k.mul(c, 0.32) : k.vary(c, 0.04));
    }
  },
  // Oscorp's green glass: a silver diagrid (diamonds that run on across blocks) over deep emerald panes.
  oscorp_glass: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const d1 = (x + y) % 16, d2 = (x - y + 16) % 16;
      if (d1 === 0 || d2 === 0) { k.set(x, y, k.vary([200, 212, 208], 0.03)); continue; }
      if (d1 === 1 || d2 === 1) { k.set(x, y, k.vary([70, 96, 90], 0.03)); continue; }
      glass(k, x, y, [26, 84, 66]);
    }
  },
  // The newspaper's roof sign: a lit globe ring over dark steel with gold letters.
  bugle_sign: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const r = Math.hypot(x - 7.5, y - 7.5);
      let c = [40, 44, 52];
      if (r < 7 && r > 5.6) c = [255, 214, 90]; else if (r <= 5.6) c = (Math.abs(x - 7.5) < 0.8 || Math.abs(y - 7.5) < 0.8 || Math.abs(r - 3.2) < 0.6) ? [255, 230, 140] : [60, 120, 200];
      k.set(x, y, k.vary(c, 0.05));
    }
  },
  // Fire-escape railing seen from the side (cutout): a top rail, a kick rail and thin balusters.
  fire_rail: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const bar = y <= 1 || y === 14 || y === 15 || (x % 5 === 2 && y > 1);
      if (!bar) { k.set(x, y, [0, 0, 0], 0); continue; }
      k.set(x, y, k.vary(y === 0 ? [76, 76, 82] : [36, 36, 40], 0.08));
    }
  },
  // Black iron fire-escape grate (cutout): the floor of each landing.
  fire_escape: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const bar = x % 4 === 0 || y === 0 || y === 15 || y % 5 === 0;
      if (!bar) { k.set(x, y, [0, 0, 0], 0); continue; }
      k.set(x, y, k.vary(y === 0 ? [70, 70, 76] : [34, 34, 38], 0.08));
    }
  },
  // Double-hung sash: one pane per block, white-painted frame, a shadowed inner edge. Four of these make
  // a window opening, so the frames meet as a thicker cross in the middle like real meeting rails.
  sash_window: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (x === 0 || y === 0 || x === 15 || y === 15) { k.set(x, y, k.vary([228, 224, 212], 0.03)); continue; }
      if (x === 1 || y === 1) { k.set(x, y, k.vary([58, 58, 62], 0.04)); continue; }
      glass(k, x, y, [40, 54, 68], 2, 14);
    }
  },
  // The same sash with a cream roller blind pulled half down.
  sash_blind: k => {
    SPIDER_PAINT.sash_window(k);
    for (let y = 2; y < 9; y++) for (let x = 2; x < 15; x++) k.set(x, y, k.vary(y === 8 ? [170, 152, 120] : [214, 198, 164], 0.03));
    k.set(8, 9, [120, 100, 70]);
  },
  ny_brick: nyBrick,
  // Pressed-stone cornice capping a brick or brownstone front: a projecting lip, dentils and a plain frieze.
  cornice: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let c;
      if (y <= 1) c = [214, 208, 194];
      else if (y <= 3) c = [150, 144, 132];
      else if (y <= 4) c = [86, 82, 76];
      else if (y <= 8) c = (x % 4 < 2) ? [196, 190, 176] : [92, 88, 80];   // dentils
      else if (y === 9) c = [120, 114, 104];
      else c = k.mul([186, 180, 166], 1.02 - (y - 10) * 0.02);
      k.set(x, y, k.vary(c, 0.035));
    }
  },
  // Cast-iron lamp post (drawn as a slim pole by its block shape): dark green-black with a bright edge.
  lamp_iron: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const c = x % 8 === 3 ? [96, 110, 104] : x % 8 === 4 ? [64, 74, 70] : [36, 42, 40];
      k.set(x, y, k.vary(y % 8 === 0 ? k.mul(c, 1.25) : c, 0.05));
    }
  },
  cornice_top: k => { k.paintRamp(k.ramp([176, 170, 158], [0.92, 0.97, 1, 1.03]), 0.2, k.fbm([0.6, 0.4], [8, 4])); },
};
