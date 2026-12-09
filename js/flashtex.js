// Central City tiles (the Flash world, flashworld.js): hand-painted 16x16 pixel art in the game's style
// (small shade ramps, clustered noise, bevels). Original art. textures.js merges these painters into PAINT.
const S = 16;
const clamp = v => Math.max(0, Math.min(255, v));

// Worn asphalt: dark aggregate, a few pale stones, tar patches and the odd hairline crack.
function asphalt(k) {
  k.paintRamp(k.ramp([58, 60, 64], [0.78, 0.88, 0.96, 1.04, 1.14]), 0.45, k.fbm([0.3, 0.35, 0.35], [4, 2, 2]));
  k.speck([104, 104, 108], 10, 0.2);
  for (let i = 0; i < 2; i++) { const cx = k.r() * 16, cy = k.r() * 16; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (Math.hypot(x - cx, y - cy) < 2.2) k.set(x, y, k.vary([40, 41, 44], 0.08)); }
  let x = Math.floor(k.r() * 16), y = 0; for (let i = 0; i < 9; i++) { k.set(x, y, [30, 30, 33]); y++; if (k.r() < 0.4) x++; }
}

export const FLASH_TILES = ['asphalt', 'asphalt_line', 'sidewalk', 'city_brick', 'office_glass', 'office_lit', 'concrete', 'star_steel',
  'star_glass', 'lab_floor', 'lab_screen', 'pipe_cell', 'treadmill', 'cafe_sign', 'accel_ring'];

export const FLASH_PAINT = {
  asphalt,
  // Asphalt with a worn yellow centre-line dash running across the tile.
  asphalt_line: k => {
    asphalt(k);
    for (let y = 6; y < 10; y++) for (let x = 0; x < S; x++) if (k.r() > 0.12) k.set(x, y, k.vary(y === 6 ? [246, 206, 70] : y === 9 ? [176, 140, 40] : [228, 186, 52], 0.1));
  },
  // Concrete sidewalk slab: an expansion joint around the edge, a lighter brushed middle, chewing-gum spots.
  sidewalk: k => {
    k.paintRamp(k.ramp([170, 168, 162], [0.9, 0.95, 1, 1.04]), 0.2, k.fbm([0.6, 0.4], [8, 4]));
    for (let i = 0; i < S; i++) { k.set(i, 0, [124, 122, 118]); k.set(0, i, [124, 122, 118]); k.set(i, 1, [190, 188, 182]); k.set(1, i, [186, 184, 178]); }
    k.speck([120, 118, 116], 4, 0.1);
  },
  // Old Central City brick: deep red-brown, dark mortar, every brick its own tone, soot at the bottom of each.
  city_brick: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const row = y >> 2, off = row % 2 ? 4 : 0, bx = (x + off) & 7, by = y & 3;
      if (by === 3 || bx === 7) { k.set(x, y, k.vary([74, 66, 60], 0.1)); continue; }
      const tone = 0.82 + (((row * 7 + ((x + off) >> 3) * 5) % 5) * 0.07);
      const base = k.mul([150, 70, 52], tone * (by === 0 ? 1.12 : by === 2 ? 0.88 : 1) * (bx === 0 ? 1.06 : 1));
      k.set(x, y, k.vary(base, 0.1));
    }
  },
  // Office curtain wall: steel mullions, blue-grey glass with a diagonal sky reflection, unlit.
  office_glass: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const mx = x === 0 || x === 8, my = y === 0 || y === 15;
      if (mx || my) { k.set(x, y, k.vary(x === 0 || y === 0 ? [150, 156, 164] : [110, 116, 124], 0.05)); continue; }
      const refl = ((x + y * 0.6) % 11) < 2 ? 1.35 : 1, sky = 1 + (15 - y) * 0.018;
      k.set(x, y, k.vary(k.mul([52, 74, 98], refl * sky), 0.05));
    }
  },
  // The same wall at night with offices lit: warm panes, the odd cool monitor glow, blinds.
  office_lit: k => {
    FLASH_PAINT.office_glass(k);
    for (const [x0, lit] of [[1, k.r() < 0.75], [9, k.r() < 0.6]]) {
      if (!lit) continue; const cool = k.r() < 0.25;
      for (let y = 2; y < 14; y++) for (let x = x0; x < x0 + 7; x++) {
        const blind = y % 3 === 0 && y < 7;
        k.set(x, y, k.vary(cool ? [150, 196, 236] : blind ? [196, 150, 84] : [255, 214, 142], 0.07));
      }
    }
  },
  // Poured concrete panels with formwork tie holes.
  concrete: k => {
    k.paintRamp(k.ramp([156, 154, 150], [0.9, 0.95, 1, 1.05]), 0.25, k.fbm([0.5, 0.3, 0.2], [8, 4, 2]));
    for (let i = 0; i < S; i++) k.set(i, 15, [120, 118, 114]);
    for (const [x, y] of [[3, 4], [12, 4], [3, 11], [12, 11]]) { k.set(x, y, [96, 94, 92]); k.set(x + 1, y + 1, [178, 176, 172]); }
  },
  // STAR Labs cladding: brushed silver panels with a dark seam and rivets.
  star_steel: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const brush = 1 + Math.sin(y * 2.3 + k.r() * 0.6) * 0.03 + (x / 16) * 0.08;
      k.set(x, y, k.vary(k.mul([176, 182, 190], brush), 0.04));
    }
    for (let i = 0; i < S; i++) { k.set(i, 7, [96, 100, 108]); k.set(i, 8, [206, 212, 220]); }
    for (const x of [2, 13]) for (const y of [3, 12]) { k.set(x, y, [120, 124, 132]); k.set(x, y - 1, [230, 234, 240]); }
  },
  // STAR Labs glass band: deep teal, a pale edge, a bright streak (translucent).
  star_glass: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const edge = x === 0 || y === 0 || x === 15 || y === 15, streak = Math.abs((x - y + 16) % 16 - 5) < 1;
      if (edge) k.set(x, y, [150, 210, 214], 235);
      else k.set(x, y, streak ? [190, 240, 240] : k.vary([60, 150, 160], 0.06), streak ? 170 : 120);
    }
  },
  // Lab floor: big white tiles, grey grout, a faint sheen.
  lab_floor: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const g = x === 0 || y === 0; const shine = 1 + Math.max(0, 6 - Math.abs(x - y)) * 0.012;
      k.set(x, y, g ? [150, 154, 158] : k.vary(k.mul([226, 230, 234], shine), 0.025));
    }
  },
  // A monitor wall: dark bezel, blue UI with a waveform, bars and a red alert pip (glows).
  lab_screen: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const bez = x === 0 || y === 0 || x === 15 || y === 15;
      k.set(x, y, bez ? [26, 28, 32] : k.vary([16, 50, 92], 0.1));
    }
    for (let x = 1; x < 15; x++) { const y = Math.round(5 + Math.sin(x * 0.9) * 2 + (x === 7 ? -2 : 0)); k.set(x, y, [120, 230, 255]); }
    for (let i = 0; i < 4; i++) { const h = 2 + Math.floor(k.r() * 4); for (let y = 0; y < h; y++) k.set(2 + i * 2, 13 - y, [80, 180, 240]); }
    for (let x = 11; x < 14; x++) for (let y = 10; y < 14; y++) k.set(x, y, [60, 120, 180]);
    k.set(13, 2, [255, 70, 60]); k.set(12, 2, [255, 70, 60]);
  },
  // A pipeline cell's containment field: steel frame, glowing blue-white bars (cut out between them).
  pipe_cell: k => {
    k.clear();
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (y < 2 || y > 13) { k.set(x, y, k.vary(y === 0 || y === 14 ? [150, 156, 166] : [96, 100, 110], 0.05)); continue; }
      const bar = x % 4 === 1, glow = x % 4 === 0 || x % 4 === 2;
      if (bar) k.set(x, y, [230, 250, 255]); else if (glow) k.set(x, y, [110, 190, 255], 150);
    }
  },
  // Treadmill belt: black rubber with yellow-edged rollers and grip lines.
  treadmill: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const edge = x < 2 || x > 13;
      k.set(x, y, edge ? k.vary(x === 0 || x === 15 ? [230, 180, 40] : [110, 114, 122], 0.06) : k.vary(y % 3 === 0 ? [44, 44, 48] : [26, 26, 30], 0.08));
    }
  },
  // A café sign: warm brown board, cream lettering-like strokes and a glowing cup.
  cafe_sign: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) k.set(x, y, k.vary(y === 0 || y === 15 ? [70, 40, 24] : [112, 66, 38], 0.06));
    for (let x = 2; x < 14; x++) if (k.r() < 0.7) { k.set(x, 4, [246, 222, 170]); if (x % 3) k.set(x, 5, [246, 222, 170]); }
    for (let y = 8; y < 13; y++) for (let x = 5; x < 10; x++) k.set(x, y, y === 8 ? [255, 236, 190] : [255, 176, 70]);
    k.set(10, 9, [255, 176, 70]); k.set(11, 10, [255, 176, 70]); k.set(10, 11, [255, 176, 70]);
    for (const x of [6, 8]) k.set(x, 6, [255, 240, 220]);
  },
  // The particle accelerator's ring: dark machined steel with a glowing orange conduit down the middle.
  accel_ring: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const c = Math.abs(y - 7.5);
      if (c < 1.6) k.set(x, y, [clamp(255), clamp(150 + (x % 4) * 12), 40]);
      else if (c < 2.6) k.set(x, y, [200, 90, 30]);
      else k.set(x, y, k.vary(k.mul([66, 70, 80], (y < 4 ? 1.15 : 0.92) * (x % 8 === 0 ? 0.7 : 1)), 0.06));
    }
  },
};
