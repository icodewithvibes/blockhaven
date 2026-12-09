// All block art is generated procedurally at startup (original art, ~0 bytes to download).
// The style is classic 16x16 pixel art: each material uses a small ramp of 4-6 shades,
// clustered noise instead of white noise, and bevels/outlines on bricks, ores and planks.
import { TILES, BLOCKS, TYPE, PLANT } from './blocks.js';
import { mulberry32 } from './noise.js';
import { FLASH_PAINT } from './flashtex.js';
import { SPIDER_PAINT } from './spidertex.js';

const S = 16;

function painterKit(d, r) {
  const set = (x, y, c, a = 255) => {
    const i = ((y & 15) * S + (x & 15)) * 4;
    d[i] = Math.max(0, Math.min(255, c[0])); d[i + 1] = Math.max(0, Math.min(255, c[1])); d[i + 2] = Math.max(0, Math.min(255, c[2])); d[i + 3] = a;
  };
  const get = (x, y) => { const i = ((y & 15) * S + (x & 15)) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
  const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
  const vary = (c, amt) => mul(c, 1 + (r() - 0.5) * amt);
  const ramp = (c, ks = [0.62, 0.75, 0.87, 1, 1.12]) => ks.map(k => mul(c, k));
  // Tileable value noise (cell = 2, 4, 8 or 16 px), smoothed.
  const vnoise = cell => {
    const n = S / cell, g = Array.from({ length: n * n }, () => r());
    const sm = t => t * t * (3 - 2 * t);
    return (x, y) => {
      const fx = x / cell, fy = y / cell, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = sm(fx - x0), ty = sm(fy - y0);
      const v = (a, b) => g[(((b % n) + n) % n) * n + (((a % n) + n) % n)];
      const a = v(x0, y0) * (1 - tx) + v(x0 + 1, y0) * tx, b = v(x0, y0 + 1) * (1 - tx) + v(x0 + 1, y0 + 1) * tx;
      return a * (1 - ty) + b * ty;
    };
  };
  const fbm = (w = [0.5, 0.3, 0.2], cells = [8, 4, 2]) => { const ns = cells.map(vnoise); return (x, y) => ns.reduce((s, f, i) => s + f(x, y) * w[i], 0); };
  // Paint the whole tile from a shade ramp driven by clustered noise + a bit of per-pixel grain.
  const paintRamp = (pal, grain = 0.25, f = fbm(), a = 255) => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const v = Math.max(0, Math.min(0.999, f(x, y) + (r() - 0.5) * grain));
      set(x, y, pal[Math.floor(v * pal.length)], a);
    }
  };
  const fill = (c, amt, a = 255) => { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) set(x, y, vary(c, amt), a); };
  const speck = (c, n, amt = 0.15) => { for (let k = 0; k < n; k++) set(Math.floor(r() * S), Math.floor(r() * S), vary(c, amt)); };
  const clear = () => { for (let i = 0; i < d.length; i++) d[i] = 0; };
  // Ore veins: small clusters with a dark rim and a bright highlight pixel.
  const ore = (c, n) => {
    for (let k = 0; k < n; k++) {
      const bx = 1 + Math.floor(r() * 12), by = 1 + Math.floor(r() * 12);
      const cells = [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [1, 2]].filter(() => r() < 0.8);
      for (const [dx, dy] of cells) for (const [ox, oy] of [[1, 0], [0, 1]]) { const p = get(bx + dx + ox, by + dy + oy); set(bx + dx + ox, by + dy + oy, mul(p, 0.72)); }
      for (const [dx, dy] of cells) set(bx + dx, by + dy, vary(c, 0.18));
      set(bx, by, mul(c, 1.35));
    }
  };
  // Bevelled rectangle (bricks, plates): light top/left edge, dark bottom/right edge.
  const bevel = (x0, y0, w, h, base, hi = 1.18, lo = 0.7) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      let k = 1;
      if (y === y0 || x === x0) k = hi; else if (y === y0 + h - 1 || x === x0 + w - 1) k = lo;
      set(x, y, vary(mul(base, k), 0.12));
    }
  };
  return { set, get, mul, vary, ramp, vnoise, fbm, paintRamp, fill, speck, clear, ore, bevel, r };
}

const DIRT = [134, 96, 67], STONE = [126, 126, 126];
const GRASS = { grass: [92, 168, 54], dry: [184, 172, 80], lush: [56, 162, 40], swamp: [84, 120, 54] };

function grassTop(col) {
  return k => {
    k.paintRamp(k.ramp(col, [0.7, 0.8, 0.9, 1, 1.1]), 0.35, k.fbm([0.35, 0.35, 0.3], [4, 2, 2]));
    for (let i = 0; i < 18; i++) { const x = Math.floor(k.r() * S), y = Math.floor(k.r() * S); k.set(x, y, k.mul(col, 0.62)); k.set(x, y - 1, k.mul(col, 1.15)); }
  };
}
function grassSide(col) {
  return k => {
    PAINT.dirt(k);
    for (let x = 0; x < S; x++) {
      let g = 3 + Math.floor(k.r() * 2);
      if (k.r() < 0.25) g += 2 + Math.floor(k.r() * 2);           // drips
      for (let y = 0; y < g; y++) k.set(x, y, k.vary(k.mul(col, y === 0 ? 1.1 : y >= g - 1 ? 0.78 : 0.95), 0.18));
      k.set(x, g, k.mul(k.get(x, g), 0.78));                      // shadow under the grass lip
    }
  };
}
function logSide(bark, dark) {
  return k => {
    const f = k.vnoise(4);
    for (let x = 0; x < S; x++) {
      const groove = (x % 4 === 0) || (x % 4 === 3 && k.r() < 0.3);
      for (let y = 0; y < S; y++) {
        const wob = Math.floor(f(x, y) * 3);
        k.set(x, y, k.vary(groove || (x + wob) % 5 === 0 ? dark : k.mul(bark, 0.92 + f(x, y) * 0.2), 0.14));
      }
    }
  };
}
function logTop(ring, ring2, bark) {
  return k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (x === 0 || y === 0 || x === 15 || y === 15) { k.set(x, y, k.vary(bark, 0.15)); continue; }
      const d = Math.sqrt((x - 7.5) ** 2 + (y - 7.5) ** 2);
      k.set(x, y, k.vary(Math.floor(d * 0.85) % 2 ? ring : ring2, 0.07));
    }
  };
}
function leaves(col, holes = 0.18) {
  return k => {
    const f = k.fbm([0.5, 0.5], [4, 2]), pal = k.ramp(col, [0.55, 0.7, 0.85, 1, 1.18]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (k.r() < holes) { k.set(x, y, [0, 0, 0], 0); continue; }
      const v = Math.max(0, Math.min(0.999, f(x, y) + (k.r() - 0.5) * 0.45));
      k.set(x, y, pal[Math.floor(v * pal.length)]);
    }
  };
}
function terra(col) {
  return k => { k.paintRamp(k.ramp(col, [0.88, 0.94, 1, 1.05]), 0.2, k.fbm([0.6, 0.4], [8, 4])); };
}
// Plants: transparent background, drawn as two crossed quads in the world.
function blades(cols, n = 9, maxH = 13) {
  return k => {
    k.clear();
    for (let i = 0; i < n; i++) {
      let x = 1 + Math.floor(k.r() * 14); const h = 5 + Math.floor(k.r() * (maxH - 5)); const lean = k.r() < 0.5 ? -1 : 1;
      for (let j = 0; j < h; j++) { if (j > h * 0.6 && k.r() < 0.4) x += lean; k.set(x, 15 - j, k.vary(cols[Math.min(cols.length - 1, Math.floor(j / h * cols.length))], 0.12)); }
    }
  };
}
function flower(petal, center, stem = [70, 130, 40]) {
  return k => {
    k.clear();
    for (let y = 8; y < 16; y++) k.set(7, y, k.vary(stem, 0.1));
    k.set(6, 12, stem); k.set(5, 11, stem); k.set(8, 13, stem); k.set(9, 12, stem);
    for (const [dx, dy] of [[0, -2], [-2, 0], [2, 0], [0, 2], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [-1, 0], [1, 0], [0, 1]]) k.set(7 + dx, 5 + dy, k.vary(petal, 0.12));
    k.set(7, 5, center);
  };
}
function mushroom(cap, spots) {
  return k => {
    k.clear();
    for (let y = 9; y < 15; y++) { k.set(7, y, [226, 214, 196]); k.set(8, y, [206, 194, 176]); }
    for (let y = 5; y < 10; y++) for (let x = 4; x < 12; x++) { if (y === 5 && (x < 6 || x > 9)) continue; k.set(x, y, k.vary(k.mul(cap, y === 9 ? 0.75 : 1), 0.1)); }
    if (spots) for (const [x, y] of [[6, 6], [9, 7], [5, 8], [10, 8]]) k.set(x, y, [240, 240, 236]);
  };
}
function altarSide(glow) {
  return k => {
    PAINT.obsidian(k);
    // A glowing rune drawn in the middle.
    const rune = [[7, 3], [8, 3], [7, 4], [8, 4], [5, 6], [6, 6], [9, 6], [10, 6], [7, 7], [8, 7], [6, 8], [9, 8], [7, 9], [8, 9], [5, 10], [10, 10], [7, 11], [8, 11], [7, 12], [8, 12]];
    for (const [x, y] of rune) k.set(x, y, k.vary(glow, 0.15));
    for (let x = 1; x < 15; x++) { k.set(x, 1, k.mul(glow, 0.5)); k.set(x, 14, k.mul(glow, 0.5)); }
  };
}

const PAINT = {
  grass_top: grassTop(GRASS.grass), grass_side: grassSide(GRASS.grass),
  dry_grass_top: grassTop(GRASS.dry), dry_grass_side: grassSide(GRASS.dry),
  lush_grass_top: grassTop(GRASS.lush), lush_grass_side: grassSide(GRASS.lush),
  swamp_grass_top: grassTop(GRASS.swamp), swamp_grass_side: grassSide(GRASS.swamp),
  dirt: k => {
    k.paintRamp(k.ramp(DIRT, [0.7, 0.82, 0.92, 1, 1.1]), 0.3, k.fbm([0.4, 0.35, 0.25], [4, 2, 2]));
    for (let i = 0; i < 6; i++) { const x = Math.floor(k.r() * 15), y = Math.floor(k.r() * 15); k.set(x, y, [160, 130, 100]); k.set(x + 1, y + 1, [92, 66, 46]); }
  },
  stone: k => {
    k.paintRamp(k.ramp(STONE, [0.78, 0.88, 0.96, 1.04, 1.12]), 0.2, k.fbm([0.5, 0.3, 0.2], [8, 4, 2]));
    for (let n = 0; n < 5; n++) {
      let x = Math.floor(k.r() * S), y = Math.floor(k.r() * S); const len = 2 + Math.floor(k.r() * 4);
      for (let i = 0; i < len; i++) { k.set(x, y, k.mul(STONE, 0.7)); k.set(x, y - 1, k.mul(STONE, 1.12)); x++; if (k.r() < 0.3) y++; }
    }
  },
  cobble: k => {
    const pts = [];
    for (let i = 0; i < 10; i++) pts.push([k.r() * S, k.r() * S, 0.82 + k.r() * 0.36]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let d1 = 1e9, d2 = 1e9, best = 0, bdx = 0, bdy = 0;
      pts.forEach((p, i) => {
        let dx = x + 0.5 - p[0], dy = y + 0.5 - p[1];
        if (dx > 8) dx -= 16; if (dx < -8) dx += 16; if (dy > 8) dy -= 16; if (dy < -8) dy += 16;
        const dd = Math.hypot(dx, dy);
        if (dd < d1) { d2 = d1; d1 = dd; best = i; bdx = dx; bdy = dy; } else if (dd < d2) d2 = dd;
      });
      const base = k.mul(STONE, pts[best][2]);
      if (d2 - d1 < 1.0) k.set(x, y, k.vary([62, 62, 64], 0.15));
      else k.set(x, y, k.vary(k.mul(base, 1 + (-bdx - bdy) * 0.025), 0.1)); // lit from top-left
    }
  },
  mossy_cobble: k => {
    PAINT.cobble(k); const f = k.vnoise(4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (f(x, y) > 0.55 && k.r() < 0.8) k.set(x, y, k.vary([82, 118, 52], 0.25));
  },
  sand: k => { k.paintRamp(k.ramp([219, 206, 158], [0.9, 0.95, 1, 1.04]), 0.35, k.fbm([0.5, 0.5], [4, 2])); k.speck([180, 165, 120], 8); },
  red_sand: k => { k.paintRamp(k.ramp([190, 102, 44], [0.88, 0.94, 1, 1.06]), 0.35, k.fbm([0.5, 0.5], [4, 2])); k.speck([150, 80, 34], 8); },
  sandstone_side: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const band = y < 3 ? 1.08 : y < 5 ? 0.86 : y > 12 ? 0.9 : 1;
      k.set(x, y, k.vary(k.mul([216, 200, 150], band), 0.07));
    }
    for (let x = 0; x < S; x++) if (k.r() < 0.3) k.set(x, 4, [170, 152, 108]);
  },
  sandstone_top: k => { k.paintRamp(k.ramp([220, 205, 155], [0.92, 0.97, 1, 1.04]), 0.15, k.fbm([0.6, 0.4], [8, 4])); },
  terra_orange: terra([168, 88, 40]), terra_red: terra([142, 60, 46]), terra_yellow: terra([186, 134, 36]),
  terra_white: terra([208, 178, 160]), terra_brown: terra([96, 64, 46]),
  log_side: logSide([110, 86, 52], [70, 54, 32]), log_top: logTop([176, 142, 90], [150, 116, 70], [104, 82, 50]),
  birch_side: k => {
    k.fill([220, 218, 210], 0.06);
    for (let i = 0; i < 9; i++) { const x = Math.floor(k.r() * 14), y = Math.floor(k.r() * 16), w = 1 + Math.floor(k.r() * 3); for (let j = 0; j < w; j++) k.set(x + j, y, [42, 40, 38]); }
    for (let y = 0; y < S; y++) if (k.r() < 0.2) k.set(Math.floor(k.r() * 16), y, [190, 188, 178]);
  },
  birch_top: logTop([214, 196, 140], [192, 172, 120], [220, 218, 210]),
  spruce_side: logSide([84, 60, 38], [52, 36, 22]), spruce_top: logTop([150, 112, 70], [128, 94, 58], [84, 60, 38]),
  jungle_side: k => { logSide([118, 92, 50], [80, 62, 30])(k); for (let i = 0; i < 10; i++) k.set(Math.floor(k.r() * 16), Math.floor(k.r() * 16), [92, 120, 50]); },
  jungle_top: logTop([178, 132, 84], [156, 112, 66], [118, 92, 50]),
  acacia_side: logSide([108, 100, 92], [74, 68, 62]), acacia_top: logTop([196, 108, 56], [172, 90, 44], [108, 100, 92]),
  leaves: leaves([52, 146, 36]), birch_leaves: leaves([112, 164, 64], 0.16), spruce_leaves: leaves([38, 98, 58], 0.14),
  jungle_leaves: leaves([38, 158, 28], 0.12), acacia_leaves: leaves([118, 152, 36], 0.2),
  planks: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const row = y >> 2, seamX = row % 2 ? 4 : 12;
      const gap = (y & 3) === 3, seam = x === seamX;
      const grain = Math.sin((x + row * 5) * 0.9 + (y & 3)) > 0.6 ? 0.9 : 1;
      let c = [172, 138, 86];
      if (gap) c = [96, 74, 44]; else if (seam) c = [128, 98, 60]; else if ((y & 3) === 0) c = k.mul(c, 1.07); else c = k.mul(c, grain);
      k.set(x, y, k.vary(c, 0.08));
    }
    for (const [x, y] of [[2, 1], [14, 1], [6, 9], [10, 13]]) k.set(x, y, [88, 66, 40]);
  },
  glass: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const edge = x === 0 || y === 0 || x === 15 || y === 15;
      if (edge) k.set(x, y, (x + y) % 2 ? [205, 230, 240] : [180, 210, 225]);
      else if ((x === y + 3 && x > 3 && x < 8) || (x === y + 5 && x > 6 && x < 10) || (x === y - 6 && x > 2 && x < 5)) k.set(x, y, [240, 252, 255]);
      else k.set(x, y, [0, 0, 0], 0);
    }
  },
  water: k => {
    const f = k.fbm([0.6, 0.4], [8, 4]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const v = f(x, y) + Math.sin((x + y * 0.5) * 0.8) * 0.08;
      k.set(x, y, k.mul([46, 92, 210], 0.85 + v * 0.35), 165);
    }
  },
  ice: k => { k.fill([150, 200, 245], 0.06, 200); for (let i = 0; i < 6; i++) { const x = Math.floor(k.r() * 12), y = Math.floor(k.r() * 12); for (let j = 0; j < 4; j++) k.set(x + j, y + j, [225, 245, 255], 220); } },
  packed_ice: k => { k.paintRamp(k.ramp([140, 180, 235], [0.88, 0.95, 1, 1.06]), 0.2, k.fbm([0.6, 0.4], [8, 4])); for (let i = 0; i < 5; i++) { const x = Math.floor(k.r() * 13), y = Math.floor(k.r() * 13); for (let j = 0; j < 3; j++) k.set(x + j, y + j, [210, 232, 255]); } },
  bedrock: k => { const pal = [[36, 36, 36], [70, 70, 70], [54, 54, 54], [104, 104, 104], [86, 86, 86]]; k.paintRamp(pal, 0.6, k.fbm([0.5, 0.5], [4, 2])); },
  brick: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const row = y >> 2, off = row % 2 ? 0 : 4, bx = (x + off) & 7, by = y & 3;
      if (by === 3 || bx === 7) { k.set(x, y, k.vary([180, 172, 160], 0.06)); continue; }
      const k2 = by === 0 ? 1.15 : bx === 6 ? 0.8 : 1;
      k.set(x, y, k.vary(k.mul([150, 68, 52], k2), 0.16));
    }
  },
  stone_brick: k => {
    k.fill([60, 60, 60], 0.05);
    for (const [x, y, w, h] of [[0, 0, 8, 8], [8, 0, 8, 8], [0, 8, 4, 8], [4, 8, 8, 8], [12, 8, 4, 8]]) k.bevel(x, y, w, h, [128, 128, 126]);
  },
  cracked_brick: k => {
    PAINT.stone_brick(k);
    let x = 3, y = 1; for (let i = 0; i < 14; i++) { k.set(x, y, [44, 44, 44]); y++; x += k.r() < 0.5 ? 1 : 0; }
    x = 11; y = 9; for (let i = 0; i < 6; i++) { k.set(x, y, [44, 44, 44]); x--; y += k.r() < 0.5 ? 1 : 0; }
  },
  mossy_brick: k => {
    PAINT.stone_brick(k); const f = k.vnoise(4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (f(x, y) > 0.58) k.set(x, y, k.vary([84, 120, 54], 0.25));
  },
  chiseled: k => {
    k.bevel(0, 0, 16, 16, [128, 128, 126]);
    for (let i = 3; i < 13; i++) { k.set(i, 3, [86, 86, 86]); k.set(i, 12, [160, 160, 158]); k.set(3, i, [86, 86, 86]); k.set(12, i, [160, 160, 158]); }
    for (const [x, y] of [[7, 6], [8, 6], [6, 7], [9, 7], [6, 8], [9, 8], [7, 9], [8, 9]]) k.set(x, y, [80, 80, 80]);
  },
  snow: k => { k.paintRamp(k.ramp([240, 245, 252], [0.94, 0.97, 1, 1.02]), 0.2, k.fbm([0.6, 0.4], [4, 2])); },
  snow_block: k => PAINT.snow(k),
  snow_side: k => {
    PAINT.dirt(k);
    for (let x = 0; x < S; x++) { const g = 3 + Math.floor(k.r() * 3); for (let y = 0; y < g; y++) k.set(x, y, k.vary([243, 247, 252], 0.04)); k.set(x, g, [200, 206, 214]); }
  },
  gravel: k => {
    const pal = [[150, 144, 140], [118, 112, 108], [170, 164, 160], [92, 88, 85], [132, 126, 120]];
    for (let y = 0; y < S; y += 2) for (let x = 0; x < S; x += 2) {
      const c = pal[Math.floor(k.r() * 5)];
      k.set(x, y, k.mul(c, 1.1)); k.set(x + 1, y, c); k.set(x, y + 1, c); k.set(x + 1, y + 1, k.mul(c, 0.8));
    }
  },
  coal_ore: k => { PAINT.stone(k); k.ore([38, 38, 40], 5); },
  iron_ore: k => { PAINT.stone(k); k.ore([214, 170, 134], 5); },
  gold_ore: k => { PAINT.stone(k); k.ore([248, 210, 60], 5); },
  diamond_ore: k => { PAINT.stone(k); k.ore([96, 232, 226], 5); },
  obsidian: k => { k.paintRamp([[16, 10, 26], [26, 16, 40], [40, 24, 60], [58, 36, 84]], 0.4, k.fbm([0.5, 0.5], [4, 2])); },
  glow: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const frame = x === 0 || y === 0 || x === 15 || y === 15 || x === 7 || y === 7;
      const d = Math.min(Math.abs(x - 3.5), Math.abs(x - 11.5)) + Math.min(Math.abs(y - 3.5), Math.abs(y - 11.5));
      k.set(x, y, frame ? k.vary([110, 80, 40], 0.1) : k.vary(k.mul([255, 222, 120], 1.08 - d * 0.04), 0.06));
    }
  },
  // Iron lantern: hanging ring, domed cap, a caged glass body with a warm flame glow, and a footed base.
  lantern: k => {
    k.clear();
    const iron = [46, 44, 48], hi = [86, 82, 84];
    for (const [x, y] of [[7, 0], [8, 0], [6, 1], [9, 1]]) k.set(x, y, iron); // ring
    for (let x = 6; x <= 9; x++) k.set(x, 2, hi); // cap
    for (let x = 5; x <= 10; x++) k.set(x, 3, iron);
    for (let x = 4; x <= 11; x++) k.set(x, 4, x === 4 || x === 11 ? iron : hi);
    for (let y = 5; y <= 11; y++) for (let x = 4; x <= 11; x++) {
      if (x === 4 || x === 11) { k.set(x, y, iron); continue; }
      const d = Math.hypot(x - 7.5, (y - 8.6) * 0.8);
      k.set(x, y, k.vary(d < 1.3 ? [255, 246, 200] : d < 2.6 ? [255, 206, 104] : [232, 150, 58], 0.05));
    }
    for (let x = 4; x <= 11; x++) k.set(x, 12, iron); // base
    for (let x = 5; x <= 10; x++) k.set(x, 13, hi);
    k.set(5, 14, iron); k.set(10, 14, iron); // feet
  },
  lantern_top: k => {
    k.clear();
    for (let y = 5; y <= 10; y++) for (let x = 5; x <= 10; x++) k.set(x, y, x === 5 || x === 10 || y === 5 || y === 10 ? [46, 44, 48] : [86, 82, 84]);
    for (const [x, y] of [[7, 7], [8, 7], [7, 8], [8, 8]]) k.set(x, y, [255, 214, 120]);
  },
  cactus_side: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const rib = x % 4 === 1;
      k.set(x, y, k.vary(rib ? [44, 110, 40] : [72, 148, 56], 0.1));
    }
    for (let i = 0; i < 10; i++) k.set(Math.floor(k.r() * 4) * 4 + 1, Math.floor(k.r() * 16), [220, 220, 180]);
  },
  cactus_top: k => { k.fill([82, 156, 62], 0.1); for (let i = 2; i < 14; i++) { k.set(i, 2, [50, 112, 42]); k.set(i, 13, [50, 112, 42]); k.set(2, i, [50, 112, 42]); k.set(13, i, [50, 112, 42]); } },
  pumpkin_side: k => { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) k.set(x, y, k.vary(x % 4 === 0 ? [180, 96, 20] : [222, 128, 30], 0.08)); },
  pumpkin_top: k => { PAINT.pumpkin_side(k); for (let y = 6; y < 10; y++) for (let x = 6; x < 10; x++) k.set(x, y, [96, 74, 30]); },
  melon_side: k => { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) k.set(x, y, k.vary((x + Math.floor(y / 3)) % 4 === 0 ? [140, 180, 60] : [92, 148, 40], 0.1)); },
  melon_top: k => { k.fill([110, 160, 46], 0.12); for (let i = 0; i < 16; i++) k.set(i, i, [150, 190, 70]); },
  tall_grass: blades([[62, 140, 36], [88, 176, 50], [118, 200, 66]]),
  dry_tall_grass: blades([[150, 140, 70], [180, 168, 90], [200, 190, 110]], 8),
  fern: k => {
    k.clear();
    for (const [sx, lean] of [[5, -1], [8, 0], [11, 1]]) {
      let x = sx;
      for (let y = 15; y > 3; y--) { k.set(x, y, k.vary([60, 120, 50], 0.1)); if (y % 2 === 0) { k.set(x - 1, y, [74, 140, 58]); k.set(x + 1, y, [74, 140, 58]); } if (y < 9 && y % 3 === 0) x += lean; }
    }
  },
  flower_red: flower([214, 40, 40], [40, 30, 20]), flower_yellow: flower([246, 214, 50], [210, 140, 30]),
  flower_blue: flower([70, 120, 230], [240, 230, 120]), flower_white: flower([236, 236, 236], [240, 200, 60]),
  dead_bush: k => {
    k.clear(); const c = [118, 84, 44];
    for (const [x0, dx] of [[7, -1], [8, 1], [7, 0]]) { let x = x0; for (let y = 15; y > 5; y--) { k.set(x, y, k.vary(c, 0.15)); if (k.r() < 0.4) x += dx; if (k.r() < 0.25) k.set(x + (k.r() < 0.5 ? -1 : 1), y, c); } }
  },
  mushroom_red: mushroom([200, 36, 30], true), mushroom_brown: mushroom([150, 106, 74], false),
  web: k => {
    k.clear(); const c = [230, 230, 236];
    for (let i = 0; i < 16; i++) { k.set(i, i, c, 220); k.set(15 - i, i, c, 220); k.set(i, 7, c, 200); k.set(7, i, c, 200); }
    for (const r of [3, 6]) for (let a = 0; a < 16; a++) { const t = a / 16 * Math.PI * 2; k.set(Math.round(7.5 + Math.cos(t) * r), Math.round(7.5 + Math.sin(t) * r), c, 200); }
  },
  doom_steel: k => {
    k.fill([30, 52, 38], 0.06);
    for (const [x, y] of [[0, 0], [8, 0], [0, 8], [8, 8]]) k.bevel(x, y, 8, 8, [46, 76, 54], 1.25, 0.6);
    for (const [x, y] of [[1, 1], [6, 1], [1, 6], [6, 6], [9, 1], [14, 1], [9, 6], [14, 6], [1, 9], [6, 9], [1, 14], [6, 14], [9, 9], [14, 9], [9, 14], [14, 14]]) k.set(x, y, [120, 140, 120]);
  },
  doom_trim: k => {
    PAINT.doom_steel(k);
    for (let x = 0; x < S; x++) for (const y of [6, 7, 8, 9]) k.set(x, y, k.vary(y === 6 ? [240, 206, 90] : y === 9 ? [150, 110, 30] : [214, 172, 60], 0.08));
    for (let x = 1; x < S; x += 4) { k.set(x, 7, [70, 130, 70]); k.set(x, 8, [70, 130, 70]); }
  },
  chest_side: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const edge = x === 0 || x === 15 || y === 0 || y === 15, band = y === 6 || y === 7;
      k.set(x, y, k.vary(edge ? [70, 46, 22] : band ? [60, 40, 20] : (y & 3) === 3 ? [130, 90, 44] : [168, 118, 56], 0.08));
    }
    for (let y = 5; y < 10; y++) for (let x = 6; x < 10; x++) k.set(x, y, y === 5 || x === 6 ? [255, 230, 120] : [200, 160, 50]);
    k.set(7, 7, [60, 40, 20]); k.set(8, 7, [60, 40, 20]);
  },
  chest_top: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const edge = x === 0 || x === 15 || y === 0 || y === 15;
      k.set(x, y, k.vary(edge ? [70, 46, 22] : (x & 3) === 3 ? [130, 90, 44] : [176, 124, 60], 0.08));
    }
  },
  altar_golem: altarSide([110, 230, 120]), altar_queen: altarSide([200, 120, 255]), altar_doom: altarSide([90, 255, 120]),
  altar_top: k => {
    PAINT.obsidian(k);
    for (let a = 0; a < 40; a++) { const t = a / 40 * Math.PI * 2; k.set(Math.round(7.5 + Math.cos(t) * 6), Math.round(7.5 + Math.sin(t) * 6), [220, 180, 255]); }
    for (let i = 4; i < 12; i++) { k.set(i, i, [220, 180, 255]); k.set(15 - i, i, [220, 180, 255]); }
  },
  bookshelf: k => {
    PAINT.planks(k);
    const cols = [[150, 40, 40], [40, 70, 150], [50, 120, 50], [170, 130, 40], [110, 50, 120], [200, 200, 190]];
    for (const y0 of [1, 9]) for (let x = 1; x < 15;) {
      const w = 1 + Math.floor(k.r() * 2), h = 5 + Math.floor(k.r() * 2), c = cols[Math.floor(k.r() * cols.length)];
      for (let xx = x; xx < Math.min(15, x + w); xx++) for (let y = y0 + 6 - h; y < y0 + 6; y++) k.set(xx, y, k.vary(k.mul(c, xx === x ? 1.15 : 1), 0.06));
      x += w;
    }
  },
  gold_block: k => { k.bevel(0, 0, 16, 16, [240, 200, 60], 1.15, 0.72); for (let i = 3; i < 13; i += 3) for (let j = 3; j < 13; j += 3) k.set(i, j, [255, 240, 160]); },
  diamond_block: k => { k.bevel(0, 0, 16, 16, [96, 220, 214], 1.2, 0.7); for (let i = 2; i < 14; i += 4) for (let j = 2; j < 14; j += 4) { k.set(i, j, [220, 255, 255]); k.set(i + 1, j + 1, [60, 160, 160]); } },
};
Object.assign(PAINT, {
  crafting_top: k => {
    PAINT.planks(k);
    for (let i = 0; i < S; i++) { k.set(i, 0, [90, 62, 34]); k.set(i, 15, [90, 62, 34]); k.set(0, i, [90, 62, 34]); k.set(15, i, [90, 62, 34]); }
    for (let i = 2; i < 14; i++) { k.set(i, 5, [110, 80, 46]); k.set(i, 10, [110, 80, 46]); k.set(5, i, [110, 80, 46]); k.set(10, i, [110, 80, 46]); }
  },
  crafting_side: k => {
    PAINT.planks(k);
    for (let i = 0; i < S; i++) { k.set(i, 0, [110, 80, 46]); k.set(i, 1, [140, 104, 60]); }
    // saw + hammer hanging on the side
    for (let x = 2; x < 7; x++) for (let y = 4; y < 9; y++) if (y - 4 <= x - 2) k.set(x, y, k.vary([190, 196, 204], 0.06));
    for (let y = 4; y < 12; y++) k.set(11, y, [100, 70, 40]);
    for (let x = 9; x < 14; x++) { k.set(x, 4, [150, 150, 160]); k.set(x, 5, [120, 120, 130]); }
  },
  furnace_side: k => {
    PAINT.cobble(k);
    for (let y = 7; y < 13; y++) for (let x = 4; x < 12; x++) k.set(x, y, y > 10 ? k.vary([255, 150 - (12 - y) * 20, 40], 0.1) : [24, 22, 22]);
    for (let x = 3; x < 13; x++) { k.set(x, 6, [90, 90, 90]); k.set(x, 13, [90, 90, 90]); }
    for (let x = 4; x < 12; x++) k.set(x, 3, [60, 60, 60]);
  },
  farmland: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) k.set(x, y, k.vary(y % 4 === 0 ? [62, 40, 22] : y % 4 === 1 ? [92, 62, 36] : [110, 76, 44], 0.12));
  },
  wheat: k => {
    k.clear();
    for (const sx of [2, 5, 8, 11, 14]) {
      const h = 9 + Math.floor(k.r() * 4);
      for (let y = 15; y > 15 - h; y--) k.set(sx, y, k.vary([150, 160, 60], 0.12));
      for (let y = 15 - h; y < 15 - h + 4; y++) { k.set(sx - 1, y, k.vary([214, 184, 80], 0.1)); k.set(sx, y, k.vary([232, 202, 96], 0.1)); }
    }
  },
  hay_top: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) k.set(x, y, k.vary((x * 7 + y * 3) % 5 === 0 ? [176, 140, 40] : [214, 180, 64], 0.12));
    for (let i = 0; i < S; i++) { k.set(i, 0, [150, 112, 30]); k.set(i, 15, [150, 112, 30]); k.set(0, i, [150, 112, 30]); k.set(15, i, [150, 112, 30]); }
  },
  hay_side: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) k.set(x, y, k.vary(x % 3 === 0 ? [184, 150, 50] : [220, 186, 70], 0.12));
    for (const y of [3, 4, 11, 12]) for (let x = 0; x < S; x++) k.set(x, y, k.vary([130, 46, 30], 0.08));
  },
  path_top: k => { k.paintRamp(k.ramp([148, 120, 74], [0.8, 0.9, 1, 1.06]), 0.35, k.fbm([0.5, 0.5], [4, 2])); k.speck([120, 96, 60], 10); },
  moon_rock: k => {
    k.paintRamp(k.ramp([150, 150, 156], [0.7, 0.82, 0.92, 1, 1.08]), 0.3);
    for (let c = 0; c < 3; c++) { const cx = 2 + Math.floor(k.r() * 12), cy = 2 + Math.floor(k.r() * 12), r = 1 + Math.floor(k.r() * 2);
      for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) { const d = Math.hypot(x, y); if (d <= r) k.set(cx + x, cy + y, k.mul(k.get(cx + x, cy + y), 0.72)); else if (d <= r + 1 && y < 0) k.set(cx + x, cy + y, k.mul(k.get(cx + x, cy + y), 1.15)); } }
  },
  moon_dust: k => { k.paintRamp(k.ramp([196, 196, 200], [0.86, 0.93, 1, 1.05]), 0.4, k.fbm([0.5, 0.5], [4, 2])); },
  crystal: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const f = ((x + y) % 8 < 4) ? 1 : 0.8, g = ((x - y + 16) % 6 === 0) ? 1.3 : 1; k.set(x, y, k.vary(k.mul([150, 90, 255], f * g), 0.08)); }
    for (const [x, y] of [[3, 3], [11, 5], [6, 11], [13, 12]]) { k.set(x, y, [240, 220, 255]); k.set(x + 1, y, [200, 170, 255]); }
  },
  alien_metal: k => {
    k.fill([170, 180, 190], 0.04);
    for (const [x, y] of [[0, 0], [8, 0], [0, 8], [8, 8]]) k.bevel(x, y, 8, 8, [176, 188, 198], 1.18, 0.66);
    for (const [x, y] of [[3, 3], [11, 11]]) { k.set(x, y, [80, 255, 140]); k.set(x + 1, y, [60, 220, 120]); }
  },
  mars_sand: k => { k.paintRamp(k.ramp([196, 100, 58], [0.84, 0.92, 1, 1.06]), 0.35, k.fbm([0.5, 0.5], [4, 2])); },
  mars_rock: k => { k.paintRamp(k.ramp([140, 66, 44], [0.7, 0.82, 0.92, 1, 1.1]), 0.3); k.speck([90, 40, 30], 12); },
  sprout: k => { k.clear(); for (const sx of [4, 8, 12]) { for (let y = 15; y > 10; y--) k.set(sx, y, k.vary([90, 170, 60], 0.12)); k.set(sx - 1, 11, [110, 190, 70]); k.set(sx + 1, 12, [110, 190, 70]); } },
  torch: k => {
    k.clear();
    for (let y = 6; y < 16; y++) { k.set(7, y, [120, 84, 44]); k.set(8, y, [100, 70, 36]); }
    for (const [x, y, c] of [[7, 3, [255, 240, 160]], [8, 3, [255, 220, 120]], [7, 4, [255, 200, 80]], [8, 4, [255, 170, 60]], [7, 5, [240, 130, 40]], [8, 5, [220, 110, 30]], [7, 2, [255, 255, 220]]]) k.set(x, y, c);
  },
});
// Architecture: shingled roofs, lime plaster, leaded windows, fences and Doom's dark masonry.
function shingles(base) {
  return k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const row = y >> 2, by = y & 3, bx = (x + (row & 1) * 2) & 3;
      let c = k.mul(base, 0.92 + ((row * 5 + ((x + (row & 1) * 2) >> 2) * 3) % 4) * 0.05);
      if (by === 3) c = k.mul(base, 0.52); // shadow under each course
      else if (by === 0) c = k.mul(c, 1.14); // lit top edge
      if (bx === 3 && by < 3) c = k.mul(c, 0.74); // gap between tiles
      k.set(x, y, k.vary(c, 0.08));
    }
    for (let i = 0; i < 5; i++) k.set(Math.floor(k.r() * 16), Math.floor(k.r() * 4) * 4 + 1, k.mul(base, 0.7));
  };
}
Object.assign(PAINT, {
  roof_red: shingles([170, 74, 50]),
  roof_slate: shingles([74, 84, 100]),
  plaster: k => {
    k.paintRamp(k.ramp([226, 216, 192], [0.92, 0.96, 1, 1.03]), 0.18, k.fbm([0.6, 0.4], [8, 4]));
    k.speck([196, 184, 160], 6, 0.08);
  },
  window: k => {
    const wood = [104, 74, 42], hi = [140, 104, 62];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const frame = x === 0 || y === 0 || x === 15 || y === 15, mull = x === 7 || x === 8 || y === 7 || y === 8;
      if (frame || mull) k.set(x, y, k.vary(x === 0 || y === 0 || x === 7 || y === 7 ? hi : wood, 0.08));
      else if ((x + y) % 7 === 0 && (x % 8) + (y % 8) < 9) k.set(x, y, [214, 236, 246], 230); // glint
      else k.set(x, y, [0, 0, 0], 0);
    }
  },
  fence: k => {
    k.clear();
    const c = [150, 112, 66];
    for (let y = 0; y < S; y++) for (let x = 6; x < 10; x++) k.set(x, y, k.vary(k.mul(c, x === 6 ? 1.15 : x === 9 ? 0.72 : 1), 0.08));
    for (const y0 of [3, 10]) for (let y = y0; y < y0 + 3; y++) for (let x = 0; x < S; x++) if (x < 6 || x > 9) k.set(x, y, k.vary(k.mul(c, y === y0 ? 1.1 : y === y0 + 2 ? 0.75 : 0.95), 0.08));
  },
  fence_top: k => {
    k.clear();
    for (let y = 6; y < 10; y++) for (let x = 6; x < 10; x++) k.set(x, y, k.vary(x === 6 || y === 6 ? [176, 136, 84] : [150, 112, 66], 0.08));
  },
  doom_brick: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const row = y >> 2, off = row % 2 ? 0 : 4, bx = (x + off) & 7, by = y & 3;
      if (by === 3 || bx === 7) { k.set(x, y, k.vary([18, 20, 22], 0.1)); continue; }
      const tone = 0.85 + ((row * 3 + ((x + off) >> 3)) % 3) * 0.1;
      k.set(x, y, k.vary(k.mul([54, 50, 62], (by === 0 ? 1.2 : bx === 6 ? 0.78 : 1) * tone), 0.12));
    }
    for (let i = 0; i < 4; i++) k.set(Math.floor(k.r() * 16), Math.floor(k.r() * 4) * 4 + 3, [40, 110, 60]);
  },
  doom_glass: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const frame = x < 2 || x > 13 || y === 0 || y === 15, mull = x === 7 || x === 8, came = (x + y) % 5 === 0 || (x - y + 20) % 5 === 0;
      if (frame || mull) k.set(x, y, k.vary([34, 40, 38], 0.1));
      else if (came) k.set(x, y, [40, 150, 70]);
      else k.set(x, y, k.vary(k.mul([110, 255, 140], 1 - Math.abs(y - 7.5) * 0.03), 0.06));
    }
  },
  banner_doom: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const gold = x < 2 || x > 13, stripe = x > 5 && x < 10;
      const dia = Math.abs(x - 7.5) + Math.abs(y - 7.5) < 4.5;
      let c = gold ? (x === 0 || x === 15 ? [150, 112, 34] : [214, 170, 60]) : [28, 32, 30];
      if (!gold && stripe) c = [40, 120, 64];
      if (!gold && dia) c = Math.abs(x - 7.5) + Math.abs(y - 7.5) < 2.5 ? [150, 255, 170] : [70, 200, 100];
      k.set(x, y, k.vary(c, 0.07));
    }
  },
  // ----- Working blocks -----
  // Door: framed planks with a panel below and a four-pane window above.
  door_lo: k => doorTile(k, false),
  door_hi: k => doorTile(k, true),
  trapdoor: k => {
    const wood = [150, 112, 66];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const frame = x < 2 || x > 13 || y < 2 || y > 13, bar = y === 7 || y === 8;
      const hole = !frame && !bar && (x === 4 || x === 5 || x === 10 || x === 11);
      if (hole) { k.set(x, y, [0, 0, 0], 0); continue; }
      k.set(x, y, k.vary(k.mul(wood, frame ? (x === 0 || y === 0 ? 1.15 : x === 15 || y === 15 ? 0.7 : 0.92) : bar ? 0.85 : 1.04), 0.08));
    }
    for (const [x, y] of [[1, 1], [14, 1], [1, 14], [14, 14]]) k.set(x, y, [70, 70, 76]);
  },
  ladder: k => {
    k.clear();
    const c = [138, 100, 58];
    for (let y = 0; y < S; y++) for (const x of [1, 2, 13, 14]) k.set(x, y, k.vary(k.mul(c, x === 1 || x === 13 ? 1.12 : 0.8), 0.08));
    for (const y0 of [2, 6, 10, 14]) for (let x = 3; x < 13; x++) { k.set(x, y0, k.vary(k.mul(c, 1.08), 0.08)); k.set(x, y0 + 1, k.vary(k.mul(c, 0.72), 0.08)); }
  },
  bed_head: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const pillow = x > 1 && x < 14 && y > 2 && y < 13, edge = pillow && (x === 2 || x === 13 || y === 3 || y === 12);
      k.set(x, y, k.vary(pillow ? (edge ? [212, 212, 216] : [244, 244, 246]) : [228, 226, 220], 0.04));
    }
  },
  bed_foot: k => blanket(k, [176, 46, 38]),
  bed_foot_blue: k => blanket(k, [52, 70, 168]),
  bed_side: k => bedSide(k, [176, 46, 38]),
  bed_side_blue: k => bedSide(k, [52, 70, 168]),
  gate: k => {
    k.clear();
    const c = [150, 112, 66];
    for (let y = 2; y < 14; y++) for (const x of [0, 1, 14, 15, 7, 8]) if (x < 2 || x > 13 || (y > 3 && y < 12)) k.set(x, y, k.vary(k.mul(c, x === 0 || x === 14 || x === 7 ? 1.12 : 0.8), 0.08));
    for (const y0 of [4, 9]) for (let x = 2; x < 14; x++) for (let y = y0; y < y0 + 3; y++) k.set(x, y, k.vary(k.mul(c, y === y0 ? 1.1 : y === y0 + 2 ? 0.75 : 0.95), 0.08));
  },
});
function doorTile(k, upper) {
  const wood = [150, 108, 62];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const frame = x < 2 || x > 13 || (upper ? y < 2 : y > 13);
    let c = k.mul(wood, frame ? (x === 0 ? 1.15 : x === 15 ? 0.7 : 0.95) : ((x >> 2) % 2 ? 1.04 : 0.96));
    if (!frame && ((x & 3) === 3)) c = k.mul(wood, 0.78); // plank seams
    if (upper && !frame && y > 2 && y < 12 && x > 2 && x < 13) {
      const mull = x === 7 || x === 8 || y === 7;
      if (mull) c = k.mul(wood, 0.85);
      else { k.set(x, y, (x + y) % 6 === 0 ? [214, 236, 246] : [0, 0, 0], (x + y) % 6 === 0 ? 220 : 0); continue; }
    }
    if (!upper && !frame && (y === 3 || y === 11) && x > 2 && x < 13) c = k.mul(wood, 0.75); // panel rails
    k.set(x, y, k.vary(c, 0.07));
  }
  if (!upper) { k.set(12, 1, [210, 180, 70]); k.set(12, 2, [150, 120, 40]); k.set(11, 1, [180, 150, 50]); } // handle (top of the lower half)
}
function blanket(k, c) {
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const hem = y === 0 || y === 15 || x === 0 || x === 15, fold = y === 1 || y === 2;
    k.set(x, y, k.vary(hem ? k.mul(c, 0.72) : fold ? [236, 234, 228] : (x + y) % 4 === 0 ? k.mul(c, 0.88) : c, 0.05));
  }
}
function bedSide(k, c) {
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    // The bed box covers 3..9 px from the bottom: blanket over a wooden frame, legs below.
    const v = 15 - y; let col;
    if (v >= 6) col = k.mul(c, v === 6 ? 0.75 : 1);
    else if (v >= 3) col = k.mul([150, 108, 62], v === 5 ? 1.12 : v === 3 ? 0.7 : 1);
    else col = [120, 86, 50];
    k.set(x, y, k.vary(col, 0.06));
  }
}
const WOOL = { white: [232, 232, 232], red: [176, 46, 38], blue: [52, 70, 168], yellow: [240, 190, 40], green: [86, 140, 40], black: [30, 30, 34] };
for (const [n, c] of Object.entries(WOOL)) {
  PAINT['wool_' + n] = k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) k.set(x, y, k.vary((x + y) % 4 === 0 ? c.map(v => v * 0.86) : (x - y + 32) % 4 === 0 ? c.map(v => Math.min(255, v * 1.06 + 4)) : c, 0.07));
  };
}

Object.assign(PAINT, FLASH_PAINT); // Central City (the Flash world)
Object.assign(PAINT, SPIDER_PAINT); // New York (the Spider-Man world)

let cache = null;
export function buildTiles() {
  if (cache) return cache;
  const count = TILES.length;
  const data = new Uint8Array(S * S * 4 * count);
  const images = [];
  TILES.forEach((name, i) => {
    const d = new Uint8ClampedArray(S * S * 4);
    if (!PAINT[name]) console.warn('missing painter', name);
    else PAINT[name](painterKit(d, mulberry32(1000 + i * 7919)));
    data.set(d, i * S * S * 4);
    images.push(d);
  });
  cache = { data, count, images };
  return cache;
}

function tileCanvas(i) {
  const { images } = buildTiles();
  const c = document.createElement('canvas'); c.width = c.height = S;
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(images[i]), S, S), 0, 0);
  return c;
}

// Isometric inventory icons (plants are drawn flat, like a sprite).
export function makeIcons() {
  const icons = [];
  const tc = TILES.map((_, i) => tileCanvas(i));
  for (const b of BLOCKS) {
    if (!b || b.id === 0) continue;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    if (TYPE[b.id] === PLANT) { g.drawImage(tc[b.side], 4, 4, 56, 56); icons[b.id] = c.toDataURL(); continue; }
    // Flat sprite icons (doors are two tiles stacked, half width).
    if (b.icon) { const n = b.icon.length; b.icon.forEach((t, i) => g.drawImage(tc[t], n > 1 ? 18 : 4, n > 1 ? 4 + i * 28 : 4, n > 1 ? 28 : 56, n > 1 ? 28 : 56)); icons[b.id] = c.toDataURL(); continue; }
    const k = 64 / 32;
    const face = (img, a, bb, cc, dd, e, f, shade) => {
      g.setTransform(a * k, bb * k, cc * k, dd * k, e * k, f * k);
      g.drawImage(img, 0, 0);
      if (shade) { g.fillStyle = `rgba(0,0,0,${shade})`; g.globalCompositeOperation = 'source-atop'; g.fillRect(0, 0, 16, 16); g.globalCompositeOperation = 'source-over'; }
    };
    face(tc[b.top], 15 / 16, 7.5 / 16, -15 / 16, 7.5 / 16, 16, 1, 0);
    face(tc[b.side], 15 / 16, 7.5 / 16, 0, 15 / 16, 1, 8.5, 0.22);
    face(tc[b.side], 15 / 16, -7.5 / 16, 0, 15 / 16, 16, 16, 0.4);
    icons[b.id] = c.toDataURL();
  }
  return icons;
}

// Average colour per block (for break particles).
export function blockColors() {
  const { images } = buildTiles();
  const out = [];
  for (const b of BLOCKS) {
    if (!b || b.id === 0) continue;
    const d = images[b.side]; let r = 0, g = 0, bl = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { r += d[i]; g += d[i + 1]; bl += d[i + 2]; n++; }
    out[b.id] = n ? [r / n / 255, g / n / 255, bl / n / 255] : [1, 1, 1];
  }
  return out;
}

// 10 crack stages for block breaking.
export function makeCracks() {
  const r = mulberry32(77);
  const stages = [];
  const pts = [];
  for (let s = 0; s < 10; s++) {
    for (let n = 0; n < 4; n++) {
      let x = 8 + Math.floor(r() * 3 - 1), y = 8 + Math.floor(r() * 3 - 1);
      const len = 3 + s;
      const dx = Math.round(r() * 2 - 1) || 1, dy = Math.round(r() * 2 - 1);
      for (let i = 0; i < len; i++) { x += r() < 0.6 ? dx : 0; y += r() < 0.6 ? dy || (r() < 0.5 ? 1 : -1) : 0; pts.push([x & 15, y & 15]); }
    }
    const c = document.createElement('canvas'); c.width = c.height = 16;
    const g = c.getContext('2d'); g.fillStyle = 'rgba(0,0,0,0.75)';
    for (const p of pts) g.fillRect(p[0], p[1], 1, 1);
    stages.push(c);
  }
  return stages;
}
