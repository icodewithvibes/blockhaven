// All block art is generated procedurally at startup (original art, ~0 bytes to download).
import { TILES, BLOCKS } from './blocks.js';
import { mulberry32 } from './noise.js';

const S = 16;

function painterKit(d, r) {
  const set = (x, y, c, a = 255) => {
    const i = ((y & 15) * S + (x & 15)) * 4;
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = a;
  };
  const vary = (c, amt) => { const k = 1 + (r() - 0.5) * amt; return [c[0] * k, c[1] * k, c[2] * k]; };
  const fill = (c, amt, a = 255) => { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) set(x, y, vary(c, amt), a); };
  const speck = (c, n, amt = 0.15) => { for (let k = 0; k < n; k++) set(Math.floor(r() * S), Math.floor(r() * S), vary(c, amt)); };
  const blob = (c, n) => {
    for (let k = 0; k < n; k++) {
      const bx = Math.floor(r() * 13) + 1, by = Math.floor(r() * 13) + 1;
      for (let j = 0; j < 4; j++) set(bx + (r() < 0.5 ? 0 : 1), by + (r() < 0.5 ? 0 : 1), vary(c, 0.2));
    }
  };
  return { set, vary, fill, speck, blob, r };
}

const DIRT = [134, 96, 67], GRASS = [95, 159, 53], STONE = [128, 128, 128];

const PAINT = {
  grass_top: k => { k.fill(GRASS, 0.35); k.speck([120, 185, 70], 14); },
  dirt: k => { k.fill(DIRT, 0.25); k.speck([100, 70, 48], 22); k.speck([165, 122, 86], 10); },
  grass_side: k => {
    PAINT.dirt(k);
    for (let x = 0; x < S; x++) {
      const g = 2 + Math.floor(k.r() * 3);
      for (let y = 0; y < g; y++) k.set(x, y, k.vary(GRASS, 0.3));
      if (k.r() < 0.4) k.set(x, g, k.vary(GRASS, 0.3));
    }
  },
  stone: k => {
    k.fill(STONE, 0.16);
    for (let n = 0; n < 7; n++) {
      const y = Math.floor(k.r() * S), x = Math.floor(k.r() * S), len = 2 + Math.floor(k.r() * 4);
      for (let i = 0; i < len; i++) k.set(x + i, y, k.vary([100, 100, 100], 0.1));
    }
  },
  cobble: k => {
    const pts = [];
    for (let i = 0; i < 9; i++) pts.push([k.r() * S, k.r() * S, 0.8 + k.r() * 0.4]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let d1 = 1e9, d2 = 1e9, best = 0;
      pts.forEach((p, i) => {
        let dx = Math.abs(x + 0.5 - p[0]), dy = Math.abs(y + 0.5 - p[1]);
        dx = Math.min(dx, S - dx); dy = Math.min(dy, S - dy);
        const dd = Math.sqrt(dx * dx + dy * dy);
        if (dd < d1) { d2 = d1; d1 = dd; best = i; } else if (dd < d2) d2 = dd;
      });
      if (d2 - d1 < 1.1) k.set(x, y, k.vary([72, 72, 72], 0.15));
      else k.set(x, y, k.vary([130 * pts[best][2], 130 * pts[best][2], 130 * pts[best][2]], 0.18));
    }
  },
  sand: k => { k.fill([219, 207, 160], 0.1); k.speck([190, 175, 130], 12); },
  log_side: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++)
      k.set(x, y, k.vary(x % 4 === 0 ? [78, 60, 36] : [104, 82, 50], 0.18));
  },
  log_top: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (x === 0 || y === 0 || x === 15 || y === 15) { k.set(x, y, k.vary([104, 82, 50], 0.15)); continue; }
      const d = Math.sqrt((x - 7.5) ** 2 + (y - 7.5) ** 2);
      k.set(x, y, k.vary(Math.floor(d * 0.9) % 2 ? [172, 140, 88] : [148, 116, 70], 0.08));
    }
  },
  leaves: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      if (k.r() < 0.2) k.set(x, y, [40, 90, 30], 0); else k.set(x, y, k.vary([58, 128, 40], 0.55));
    }
  },
  planks: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const row = y >> 2, seamX = row % 2 ? 3 : 11;
      const seam = (y & 3) === 3 || x === seamX;
      k.set(x, y, seam ? k.vary([112, 86, 52], 0.1) : k.vary([172, 138, 86], 0.12));
    }
  },
  glass: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const edge = x === 0 || y === 0 || x === 15 || y === 15;
      if (edge) k.set(x, y, [205, 232, 240]);
      else if ((x === y + 3 && x > 3 && x < 8) || (x === y + 5 && x > 6 && x < 10)) k.set(x, y, [235, 250, 255]);
      else k.set(x, y, [0, 0, 0], 0);
    }
  },
  water: k => { k.fill([48, 92, 205], 0.14, 170); },
  ice: k => { k.fill([150, 200, 245], 0.08, 200); for (let i = 0; i < 6; i++) { const x = Math.floor(k.r() * 12), y = Math.floor(k.r() * 12); for (let j = 0; j < 4; j++) k.set(x + j, y + j, [225, 245, 255], 220); } },
  bedrock: k => {
    const pal = [[40, 40, 40], [85, 85, 85], [60, 60, 60], [120, 120, 120]];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) k.set(x, y, pal[Math.floor(k.r() * 4)]);
  },
  brick: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const row = y >> 2;
      const mortar = (y & 3) === 3 || x === (row % 2 ? 0 : 8);
      k.set(x, y, mortar ? k.vary([186, 180, 170], 0.06) : k.vary([150, 66, 52], 0.2));
    }
  },
  snow: k => { k.fill([243, 247, 252], 0.05); },
  snow_side: k => {
    PAINT.dirt(k);
    for (let x = 0; x < S; x++) { const g = 3 + Math.floor(k.r() * 3); for (let y = 0; y < g; y++) k.set(x, y, k.vary([243, 247, 252], 0.05)); }
  },
  gravel: k => {
    const pal = [[140, 135, 130], [110, 105, 100], [165, 160, 155], [92, 88, 85]];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) k.set(x, y, k.vary(pal[Math.floor(k.r() * 4)], 0.1));
  },
  coal_ore: k => { PAINT.stone(k); k.blob([34, 34, 34], 5); },
  iron_ore: k => { PAINT.stone(k); k.blob([206, 166, 128], 5); },
  glow: k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const frame = x === 0 || y === 0 || x === 15 || y === 15 || x === 7 || y === 7;
      k.set(x, y, frame ? k.vary([110, 80, 40], 0.1) : k.vary([255, 222, 120], 0.14));
    }
  },
};
const WOOL = { white: [232, 232, 232], red: [176, 46, 38], blue: [52, 70, 168], yellow: [240, 190, 40], green: [86, 140, 40], black: [30, 30, 34] };
for (const [n, c] of Object.entries(WOOL)) {
  PAINT['wool_' + n] = k => {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) k.set(x, y, k.vary((x + y) % 4 === 0 ? c.map(v => v * 0.88) : c, 0.1));
  };
}

let cache = null;
export function buildTiles() {
  if (cache) return cache;
  const count = TILES.length;
  const data = new Uint8Array(S * S * 4 * count);
  const images = [];
  TILES.forEach((name, i) => {
    const d = new Uint8ClampedArray(S * S * 4);
    PAINT[name](painterKit(d, mulberry32(1000 + i * 7919)));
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

// Isometric inventory icons.
export function makeIcons() {
  const icons = [];
  const tc = TILES.map((_, i) => tileCanvas(i));
  for (const b of BLOCKS) {
    if (!b || b.id === 0) continue;
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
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
