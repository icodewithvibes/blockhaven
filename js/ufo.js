// UFOs. Four kinds of alien craft (a classic saucer, a cigar mothership, a black triangle and a little scout pod),
// each with its own hull plating, lights and a real interior you can walk around in. Every ship has a crew with
// names and personalities. Talk them into handing over the controls, or start a fight and take the ship,
// then sit in the pilot seat and fly it anywhere: across Earth, up to space, down onto Lumen.
import * as THREE from '../vendor/three.module.min.js';
import { Mob } from './mobs.js';
import { B } from './blocks.js';
import { IT } from './items.js';
import { SPECIES, makeCrewBody, pickSpecies, quirk, voiced, seeded } from './ufo_crew.js';
import { PLANETS } from './space.js';

const rnd = Math.random, pick = a => a[Math.floor(rnd() * a.length)];
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const sstep = v => { v = Math.min(1, Math.max(0, v)); return v * v * (3 - 2 * v); };
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const AI = ['idle', 'walk', 'seated', 'panic', 'fight', 'surrender', 'ko'];
const shuffleR = (R, a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---------- procedural textures ----------
function cnv(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function mkTex(c, rep = [1, 1]) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function shade(hex, k) { const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
function rrect(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill(); }

// Hull plating: panels of slightly different shades, seams with a highlight edge, rivets, grime streaks,
// optional rows of portholes (lit ones go into the emissive map) and glowing stripes.
function hullTex(o) {
  const S = o.size || 256, c = cnv(S), e = cnv(S), g = c.getContext('2d'), ge = e.getContext('2d');
  g.fillStyle = o.base; g.fillRect(0, 0, S, S); ge.fillStyle = '#000'; ge.fillRect(0, 0, S, S);
  const panels = [];
  const split = (x, y, w, h, d) => {
    if (d > 0 && (w > 40 || h > 40) && rnd() < 0.85) {
      if (w >= h) { const k = Math.round(w * (0.3 + rnd() * 0.4) / 8) * 8; split(x, y, k, h, d - 1); split(x + k, y, w - k, h, d - 1); }
      else { const k = Math.round(h * (0.3 + rnd() * 0.4) / 8) * 8; split(x, y, w, k, d - 1); split(x, y + k, w, h - k, d - 1); }
    } else panels.push([x, y, w, h]);
  };
  for (let y = 0; y < S; y += 64) for (let x = 0; x < S; x += 128) split(x, y, 128, 64, 3);
  for (const [x, y, w, h] of panels) {
    g.fillStyle = shade(o.base, 0.86 + rnd() * 0.22); g.fillRect(x, y, w, h);
    const gr = g.createLinearGradient(x, y, x, y + h); gr.addColorStop(0, 'rgba(255,255,255,0.07)'); gr.addColorStop(1, 'rgba(0,0,0,0.08)'); g.fillStyle = gr; g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(x + 1, y + 1, w - 2, 1); g.fillRect(x + 1, y + 1, 1, h - 2);
    g.fillStyle = o.seam; g.fillRect(x, y, w, 1); g.fillRect(x, y, 1, h);
    if (o.rivets) { g.fillStyle = 'rgba(0,0,0,0.4)'; for (let i = 4; i < w - 2; i += 7) { g.fillRect(x + i, y + 3, 1, 1); g.fillRect(x + i, y + h - 4, 1, 1); } }
    if (o.glowSeams && rnd() < 0.35) { ge.fillStyle = o.glowSeams; ge.fillRect(x, y, w, 1); g.fillStyle = o.glowSeams; g.fillRect(x, y, w, 1); }
    if (o.vents && rnd() < 0.12 && w > 24 && h > 16) { g.fillStyle = 'rgba(0,0,0,0.45)'; for (let i = 0; i < 5; i++) g.fillRect(x + 6, y + 5 + i * 3, w - 12, 1); }
  }
  if (o.hex) { // honeycomb armour lines
    g.strokeStyle = o.hex; g.lineWidth = 1;
    const r = 9, hh = r * Math.sqrt(3);
    for (let row = -1; row < S / hh + 1; row++) for (let col = -1; col < S / (r * 1.5) + 1; col++) {
      const cx = col * r * 1.5, cy = row * hh + (col & 1 ? hh / 2 : 0);
      g.beginPath(); for (let k = 0; k <= 6; k++) { const a = k / 6 * Math.PI * 2; g[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); } g.stroke();
    }
  }
  for (let i = 0; i < S * 10; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,255,255'},${rnd() * 0.07})`; g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2); }
  for (let i = 0; i < S / 6; i++) { const x = rnd() * S, y = rnd() * S, gr = g.createLinearGradient(x, y, x, y + 40); gr.addColorStop(0, `rgba(0,0,0,${0.05 + rnd() * 0.1})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x, y, 1 + rnd() * 3, 40); }
  for (const s of o.stripes || []) {
    const y = s.v * S;
    if (s.vertical) { g.fillStyle = s.col; g.fillRect(y, 0, s.h, S); if (s.glow) { ge.fillStyle = s.col; ge.fillRect(y, 0, s.h, S); } }
    else { g.fillStyle = s.col; g.fillRect(0, y, S, s.h); if (s.glow) { ge.fillStyle = s.col; ge.fillRect(0, y, S, s.h); } }
  }
  for (const wr of o.windows || []) for (let a = wr.off || 4; a < S; a += wr.step) {
    const b = wr.v * S, [x, y, w, h] = wr.vertical ? [b, a, wr.h, wr.w] : [a, b, wr.w, wr.h], lit = rnd() < (wr.lit ?? 0.8);
    g.fillStyle = shade(o.base, 0.55); rrect(g, x - 1.5, y - 1.5, w + 3, h + 3, (wr.r || 2) + 1);
    g.fillStyle = '#0c1118'; rrect(g, x, y, w, h, wr.r || 2);
    if (lit) { ge.fillStyle = wr.col; rrect(ge, x + 1, y + 1, w - 2, h - 2, wr.r || 2); g.fillStyle = wr.col; rrect(g, x + 1, y + 1, w - 2, h - 2, wr.r || 2); }
    g.fillStyle = 'rgba(200,240,255,0.45)'; g.fillRect(x + 2, y + 2, Math.max(1, w * 0.3), 1);
  }
  return { map: mkTex(c, o.rep), emi: mkTex(e, o.rep) };
}
function hullMat(t, o = {}) {
  return new THREE.MeshPhongMaterial({ map: t.map, emissiveMap: t.emi, emissive: 0xffffff, specular: o.spec ?? 0x8a8f99, shininess: o.shin ?? 70, side: o.side ?? THREE.FrontSide });
}
let glowTexC = null;
function glowTex() {
  if (glowTexC) return glowTexC;
  const c = cnv(64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  glowTexC = new THREE.CanvasTexture(c); return glowTexC;
}
function glow(col, size, op = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(size); s.userData.size = size; s.userData.op = op; return s;
}

// Interior surfaces. Light is baked into the textures and vertex colours so the cabins look the same by day,
// at night and out in space.
const intTexCache = new Map();
function interiorTex(look) {
  if (!intTexCache.has(look)) intTexCache.set(look, makeInteriorTex(look));
  return intTexCache.get(look);
}
function makeInteriorTex(look) {
  const A = look.accent;
  const wall = cnv(128), g = wall.getContext('2d');
  g.fillStyle = look.wall; g.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 64) {
    const gr = g.createLinearGradient(x, 0, x + 64, 0); gr.addColorStop(0, 'rgba(255,255,255,0.08)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)');
    g.fillStyle = gr; g.fillRect(x, 0, 64, 128); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(x, 0, 1, 128); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 1, 0, 1, 128);
  }
  g.fillStyle = shade(look.wall, 0.6); g.fillRect(0, 0, 128, 10); g.fillRect(0, 104, 128, 24);
  g.fillStyle = 'rgba(255,255,255,0.15)'; g.fillRect(0, 104, 128, 1);
  g.fillStyle = shade(look.wall, 0.45); g.fillRect(0, 52, 128, 12);
  g.fillStyle = A; g.fillRect(0, 55, 128, 6); g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(0, 57, 128, 2);
  for (let x = 10; x < 128; x += 64) { g.fillStyle = 'rgba(0,0,0,0.4)'; for (let i = 0; i < 6; i++) g.fillRect(x, 72 + i * 4, 18, 2); }
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${rnd() * 0.05})`; g.fillRect(rnd() * 128, rnd() * 128, 2, 2); }
  const floor = cnv(128), f = floor.getContext('2d');
  f.fillStyle = look.floor; f.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 32) for (let x = 0; x < 128; x += 32) {
    f.fillStyle = shade(look.floor, 0.9 + rnd() * 0.2); f.fillRect(x + 1, y + 1, 30, 30);
    f.fillStyle = 'rgba(255,255,255,0.09)'; for (let k = 0; k < 6; k++) for (let j = 0; j < 6; j++) f.fillRect(x + 3 + k * 5 + (j & 1) * 2, y + 3 + j * 5, 3, 1);
  }
  f.fillStyle = 'rgba(0,0,0,0.5)'; for (let i = 0; i < 128; i += 32) { f.fillRect(i, 0, 1, 128); f.fillRect(0, i, 128, 1); }
  f.fillStyle = A; for (let i = 0; i < 128; i += 32) for (let j = 0; j < 128; j += 32) f.fillRect(i - 1, j - 1, 3, 3);
  const ceil = cnv(128), c = ceil.getContext('2d');
  c.fillStyle = look.ceil; c.fillRect(0, 0, 128, 128);
  c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(0, 63, 128, 2); c.fillRect(63, 0, 2, 128);
  for (const [x, y] of [[12, 12], [76, 76]]) { c.fillStyle = A; c.fillRect(x - 2, y - 2, 44, 44); c.fillStyle = '#f2fbff'; c.fillRect(x, y, 40, 40); c.fillStyle = 'rgba(0,0,0,0.08)'; for (let k = 0; k < 40; k += 5) c.fillRect(x, y + k, 40, 1); }
  const panel = cnv(64), p = panel.getContext('2d');
  p.fillStyle = look.panel; p.fillRect(0, 0, 64, 64);
  p.fillStyle = 'rgba(255,255,255,0.12)'; p.fillRect(0, 0, 64, 1); p.fillStyle = 'rgba(0,0,0,0.4)'; p.fillRect(0, 31, 64, 1);
  const btn = ['#ff5a5a', '#ffd24a', '#5aff9a', A, A, '#ffffff'];
  for (let i = 0; i < 26; i++) { p.fillStyle = pick(btn); p.fillRect(4 + Math.floor(rnd() * 14) * 4, 36 + Math.floor(rnd() * 6) * 4, 3, 2); }
  for (let i = 0; i < 4; i++) { p.fillStyle = 'rgba(0,0,0,0.5)'; p.fillRect(6 + i * 14, 8, 10, 16); p.fillStyle = A; p.fillRect(7 + i * 14, 9 + Math.floor(rnd() * 10), 8, 2); }
  const fab = cnv(32), fb = fab.getContext('2d');
  fb.fillStyle = '#ffffff'; fb.fillRect(0, 0, 32, 32); for (let i = 0; i < 32; i += 4) { fb.fillStyle = 'rgba(0,0,0,0.08)'; fb.fillRect(0, i, 32, 2); }
  return { wall: mkTex(wall), floor: mkTex(floor), ceil: mkTex(ceil), panel: mkTex(panel), fabric: mkTex(fab) };
}
// Console screens: radar sweep, waveforms and scrolling alien glyphs. One canvas per accent colour, redrawn live.
const screens = new Map();
function screenFor(accent) {
  let s = screens.get(accent);
  if (!s) { const c = cnv(128, 64); s = { c, g: c.getContext('2d'), tex: mkTex(c), accent, t: 0 }; screens.set(accent, s); drawScreen(s, 0); }
  return s;
}
function drawScreen(s, t) {
  const g = s.g, A = s.accent;
  g.fillStyle = '#03080e'; g.fillRect(0, 0, 128, 64);
  g.strokeStyle = 'rgba(120,200,255,0.12)'; g.lineWidth = 1; for (let x = 0; x < 128; x += 8) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, 64); g.stroke(); }
  g.strokeStyle = A; g.globalAlpha = 0.9; g.beginPath(); g.arc(32, 32, 24, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(32, 32, 12, 0, Math.PI * 2); g.stroke();
  const a = t * 2.2; g.globalAlpha = 0.45; g.fillStyle = A; g.beginPath(); g.moveTo(32, 32); g.arc(32, 32, 24, a - 0.6, a); g.fill();
  g.globalAlpha = 1; g.fillStyle = '#ffffff'; for (let i = 0; i < 3; i++) { const b = i * 2.1 + 0.4; g.fillRect(32 + Math.cos(b) * (8 + i * 5) - 1, 32 + Math.sin(b) * (8 + i * 5) - 1, 2, 2); }
  g.strokeStyle = A; g.beginPath(); for (let x = 62; x < 126; x++) { const y = 16 + Math.sin(x * 0.25 + t * 6) * 6 * Math.sin(t + x * 0.03); x === 62 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke();
  g.fillStyle = A; for (let r = 0; r < 4; r++) for (let k = 0; k < 9; k++) if (Math.sin(k * 12.9 + r * 7.1 + Math.floor(t * 3 + r)) > -0.2) g.fillRect(64 + k * 7, 32 + r * 7, 4 + ((k + r) & 1), 3);
  s.tex.needsUpdate = true;
}

// ---------- box geometry builder (merged, with baked shading) ----------
class Boxes {
  constructor(ceil) { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.ceil = ceil; }
  add(x0, y0, z0, x1, y1, z1, col = [1, 1, 1]) {
    const F = [
      [[1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], 0.8],
      [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], 0.8],
      [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], 0.9],
      [[0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], 0.9],
      [[0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], 1],
      [[0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], 0.72],
    ];
    for (const [n, q, k] of F) {
      const b = this.p.length / 3;
      for (const v of q) {
        this.p.push(v[0], v[1], v[2]); this.n.push(n[0], n[1], n[2]);
        if (n[1]) this.u.push(v[0] * 0.5, v[2] * 0.5); else this.u.push((n[0] ? v[2] : v[0]) * 0.5, v[1] / this.ceil);
        const ao = n[1] ? 1 : 0.7 + 0.3 * Math.min(1, Math.max(0, v[1]) / 2.2);
        this.c.push(col[0] * k * ao, col[1] * k * ao, col[2] * k * ao);
      }
      this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    return g;
  }
}

// ---------- the four designs ----------
// Interior plans: one character per 1x1 cell, rows run front (-z) to back (+z). Front is where the pilot looks.
// # wall  W window  . floor  C console  P pilot seat  H hatch  R reactor  B bunk  T table  L locker
// E engine  K crates  s stool   (space = outside the hull)
const SOLID_CH = new Set(['#', 'W', 'C', 'R', 'B', 'T', 'L', 'E', 'K', ' ']);
const DESIGNS = {
  saucer: {
    name: 'saucer', title: 'Saucer', crew: 3, ceil: 3.2, domeOpen: 3, radius: 13.5, bottom: -2.05,
    look: { hull: '#b9c3cf', under: '#6b7480', seam: '#4b535e', accent: '#5ef2ff', win: '#9ff6ff', glass: 0x8affe6, wall: '#c4ced9', floor: '#3c434c', ceil: '#2b3038', panel: '#262c35' },
    plan: [
      '     #WWW#     ',
      '   ##.....##   ',
      '  #W.s...s.W#  ',
      ' #...........# ',
      ' W....CCC....W ',
      '#......P......#',
      'W.............W',
      '#.T.........T.#',
      'W.............W',
      '#.L....H....L.#',
      ' W...........W ',
      ' #B.........B# ',
      '  #B..RRR..B#  ',
      '   ##.....##   ',
      '     #WWW#     '],
  },
  cigar: {
    name: 'mothership', title: 'Mothership', crew: 5, ceil: 3.2, radius: 19, bottom: -4.9,
    look: { hull: '#8f969f', under: '#5a6069', seam: '#3c4148', accent: '#ffb347', win: '#ffd27a', wall: '#cbbfa9', floor: '#3f3a34', ceil: '#2e2a26', panel: '#2b2723' },
    plan: [
      '  #WWWWW#  ',
      ' #W.CCC.W# ',
      '#W...P...W#',
      '#..s...s..#',
      '#.........#',
      '####...####',
      '#L.......L#',
      'W.........W',
      '#B...H...B#',
      'W.........W',
      '#B.......B#',
      '####...####',
      '#K.......K#',
      'W..TTTTT..W',
      '#.........#',
      'W..TTTTT..W',
      '#s.......s#',
      '####...####',
      '#E.......E#',
      '#...RRR...#',
      '#E..RRR..E#',
      '#.........#',
      ' #EEEEEEE# '],
  },
  triangle: {
    name: 'black triangle', title: 'Black Triangle', crew: 3, ceil: 3.2, radius: 15, bottom: -0.8,
    look: { hull: '#3a3e48', under: '#1b1c21', seam: '#15171c', accent: '#ff4a5a', win: '#ff8a8a', wall: '#3b3f49', floor: '#22252b', ceil: '#191b20', panel: '#15171b' },
    plan: [
      '        #W#        ',
      '       #.C.#       ',
      '      W..P..W      ',
      '     #.......#     ',
      '    W..s...s..W    ',
      '   #...........#   ',
      '  W....#...#....W  ',
      ' #..L..#.H.#..L..# ',
      'W..B..##...##..B..W',
      '#..B...........B..#',
      '#....E..RRR..E....#',
      '#WW###WWWWWWW###WW#'],
  },
  scout: {
    name: 'scout pod', title: 'Scout Pod', crew: 1, ceil: 2.6, radius: 6.2, bottom: -3.9,
    look: { hull: '#e4e8ee', under: '#9aa3ae', seam: '#7d8692', accent: '#7dff6a', win: '#c8ffb8', glass: 0x9affb0, wall: '#dfe5ec', floor: '#4a525c', ceil: '#353b44', panel: '#2a3038' },
    plan: [
      ' #WWW# ',
      '#W.C.W#',
      'W..P..W',
      '#.....#',
      '#s.H.s#',
      ' #...# ',
      '  ###  '],
  },
  halo: {
    name: 'halo cruiser', title: 'Halo Cruiser', crew: 4, ceil: 3.2, radius: 14.5, bottom: -4.6,
    look: { hull: '#d9d4c6', under: '#8a8478', seam: '#5e5a52', accent: '#c46aff', win: '#e6b8ff', wall: '#d6d0e0', floor: '#3a3448', ceil: '#2a2636', panel: '#241f30' },
    plan: [
      '  #WWW#  ',
      ' #..C..# ',
      '#...P...#',
      '#s.....s#',
      'W...R...W',
      '#L.....L#',
      '#B..H..B#',
      ' #.....# ',
      '  #####  '],
  },
};
for (const [k, d] of Object.entries(DESIGNS)) if (d.plan.some(r => r.length !== d.plan[0].length)) console.warn('ufo plan rows uneven:', k);

// Exterior hulls. Each returns the hull group plus its blinking lights.
const texCache = new Map();
const cachedTex = (key, o) => { if (!texCache.has(key)) texCache.set(key, hullTex(o)); return texCache.get(key); };
function chaseLights(g, L, n, r, y, col, size = 1.6, geoR = 0.26) {
  const geo = new THREE.SphereGeometry(geoR, 8, 6);
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col })), s = glow(col, size, 0.9);
    m.position.set(Math.cos(a) * r, y, Math.sin(a) * r); s.position.copy(m.position); g.add(m, s); L.push({ m, s, i, n });
  }
}
function buildSaucer(d) {
  const g = new THREE.Group(), L = [], lk = d.look;
  const top = cachedTex('saucerTop', { base: lk.hull, seam: lk.seam, rivets: true, vents: true, rep: [8, 1], stripes: [{ v: 0.92, h: 3, col: lk.accent, glow: true }] });
  const bot = cachedTex('saucerBot', { base: lk.under, seam: lk.seam, rivets: true, vents: true, rep: [8, 1], stripes: [{ v: 0.15, h: 2, col: lk.accent, glow: true }] });
  const band = cachedTex('saucerBand', { base: lk.under, seam: lk.seam, rep: [10, 1], windows: [{ v: 0.3, step: 26, w: 13, h: 13, r: 6, col: lk.win, lit: 0.95 }] });
  const upper = [[12.8, 0.95], [12.35, 1.35], [10.8, 2.25], [9.0, 3.25], [7.2, 3.95], [5.8, 4.22], [4.95, 4.3]].map(([r, y]) => new THREE.Vector2(r, y));
  const lower = [[0.01, -2.05], [2.2, -2.0], [3.0, -1.75], [5.5, -1.45], [8.5, -0.85], [11.2, -0.1], [12.8, 0.32]].map(([r, y]) => new THREE.Vector2(r, y));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(upper, 64), hullMat(top)));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(lower, 64), hullMat(bot, { shin: 40 })));
  const bandM = new THREE.Mesh(new THREE.CylinderGeometry(12.8, 12.8, 0.66, 64, 1, true), hullMat(band)); bandM.position.y = 0.635; g.add(bandM);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(4.95, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhongMaterial({ color: lk.glass, transparent: true, opacity: 0.32, specular: 0xffffff, shininess: 120, depthWrite: false }));
  dome.position.y = 4.22; g.add(dome);
  const domeIn = new THREE.Mesh(dome.geometry, new THREE.MeshBasicMaterial({ color: lk.glass, transparent: true, opacity: 0.07, side: THREE.BackSide, depthWrite: false })); domeIn.position.copy(dome.position); g.add(domeIn);
  const domeRing = new THREE.Mesh(new THREE.TorusGeometry(4.98, 0.16, 6, 64), new THREE.MeshBasicMaterial({ color: lk.accent })); domeRing.rotation.x = Math.PI / 2; domeRing.position.y = 4.26; g.add(domeRing);
  chaseLights(g, L, 24, 12.98, 0.63, 0xffffff, 1.5, 0.22);
  const spin = new THREE.Group(); g.add(spin);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(5.6, 0.34, 8, 48), new THREE.MeshBasicMaterial({ color: lk.accent })); ring.rotation.x = Math.PI / 2; ring.position.y = -1.5; spin.add(ring);
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, s = glow(lk.accent, 2.4, 0.8); s.position.set(Math.cos(a) * 5.6, -1.6, Math.sin(a) * 5.6); spin.add(s); }
  const under = glow(lk.accent, 11, 0.55); under.position.y = -2.4; g.add(under);
  // an energy rim that breathes, and a mast with a strobe on top of the dome
  const rim = new THREE.Mesh(new THREE.TorusGeometry(13.08, 0.09, 6, 96), new THREE.MeshBasicMaterial({ color: lk.accent, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.32; rim.userData.op = 0.9; g.add(rim);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.09, 1.6, 6), new THREE.MeshPhongMaterial({ color: 0x9aa3ae })); mast.position.y = 9.9; g.add(mast);
  const strobe = glow(0xff4060, 1.8, 1); strobe.position.y = 10.8; g.add(strobe); L.push({ m: null, s: strobe, i: 0, n: 1, strobe: true });
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 1.5, th = glow(lk.accent, 4, 0.7); th.position.set(Math.cos(a) * 3.2, -2.3, Math.sin(a) * 3.2); g.add(th); }
  const legM = new THREE.MeshPhongMaterial({ color: 0x4a515b, shininess: 50 });
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + 0.5, l = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 1.2, 8), legM); l.position.set(Math.cos(a) * 7.5, -1.6, Math.sin(a) * 7.5); g.add(l); const f = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.2, 10), legM); f.position.set(l.position.x, -2.2, l.position.z); g.add(f); }
  return { g, L, spin, pulse: [under, rim] };
}
function buildCigar(d) {
  const g = new THREE.Group(), L = [], lk = d.look, hull = new THREE.Group(); hull.rotation.x = -Math.PI / 2; hull.position.y = 1.6; g.add(hull);
  const body = cachedTex('cigarBody', { size: 512, base: lk.hull, seam: lk.seam, rivets: true, vents: true, rep: [1, 1],
    windows: [{ v: 0.2, vertical: true, step: 22, w: 9, h: 7, r: 2, col: lk.win, lit: 0.75 }, { v: 0.29, vertical: true, step: 22, off: 15, w: 9, h: 7, r: 2, col: lk.win, lit: 0.6 },
      { v: 0.7, vertical: true, step: 22, w: 9, h: 7, r: 2, col: lk.win, lit: 0.75 }, { v: 0.79, vertical: true, step: 22, off: 15, w: 9, h: 7, r: 2, col: lk.win, lit: 0.6 }],
    stripes: [{ v: 0.5, h: 4, col: lk.accent, glow: true, vertical: true }, { v: 0.0, h: 3, col: '#c0c6ce', vertical: true }] });
  const cap = cachedTex('cigarCap', { base: lk.hull, seam: lk.seam, rivets: true, rep: [4, 1], stripes: [{ v: 0.45, h: 3, col: lk.accent, glow: true }] });
  hull.add(new THREE.Mesh(new THREE.CylinderGeometry(6.5, 6.5, 24, 48, 1, true), hullMat(body, { shin: 50 })));
  const nose = [[6.5, 12], [6.3, 13.6], [5.6, 15.0], [4.4, 16.3], [2.8, 17.3], [1.0, 17.9], [0.01, 18.0]].map(([r, y]) => new THREE.Vector2(r, y));
  const tail = [[0.01, -18.4], [2.4, -18.2], [3.1, -17.3], [4.6, -16.0], [5.8, -14.4], [6.5, -12]].map(([r, y]) => new THREE.Vector2(r, y));
  hull.add(new THREE.Mesh(new THREE.LatheGeometry(nose, 48), hullMat(cap)), new THREE.Mesh(new THREE.LatheGeometry(tail, 48), hullMat(cap)));
  // a glowing bridge eye on the nose
  const eye = glow(lk.win, 6, 0.9); eye.position.set(0, 3.4, -16.4); g.add(eye);
  const finM = hullMat(cap, { shin: 30 });
  for (let i = 0; i < 3; i++) {
    const piv = new THREE.Group(); piv.position.set(0, 1.6, 14); piv.rotation.z = i / 3 * Math.PI * 2; g.add(piv);
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.5, 4.5, 6.5), finM); f.position.y = 7.6; f.rotation.x = -0.25; piv.add(f);
    const tip = glow(lk.accent, 2, 0.9); tip.position.set(0, 9.6, 16.5 - 14); piv.add(tip);
  }
  const eng = glow(lk.accent, 13, 0.85); eng.position.set(0, 1.6, 18.8); g.add(eng);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(2.6, 9, 20, 1, true), new THREE.MeshBasicMaterial({ color: lk.accent, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  cone.rotation.x = -Math.PI / 2; cone.position.set(0, 1.6, 22.8); g.add(cone);
  const nav = (col, x, y, z, s) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), new THREE.MeshBasicMaterial({ color: col })), sp = glow(col, s, 1); m.position.set(x, y, z); sp.position.copy(m.position); g.add(m, sp); return { m, s: sp }; };
  L.push({ ...nav(0xff3030, -6.6, 1.6, -6, 2.4), i: 0, n: 2, fixed: 0xff3030 }, { ...nav(0x30ff60, 6.6, 1.6, -6, 2.4), i: 1, n: 2, fixed: 0x30ff60 });
  for (let k = 0; k < 4; k++) L.push({ ...nav(0xffffff, 0, 8.15, -9 + k * 6, 2), i: k, n: 4, strobe: true });
  const bay = glow(lk.accent, 6, 0.6); bay.position.set(0, -5, -3); g.add(bay);
  // a gravity ring that turns slowly around the middle of the hull
  const tilt = new THREE.Group(); tilt.rotation.x = Math.PI / 2; tilt.position.set(0, 1.6, 2); g.add(tilt);
  const spin = new THREE.Group(); tilt.add(spin);
  const gr = new THREE.Mesh(new THREE.TorusGeometry(8.6, 0.55, 10, 64), hullMat(cap, { shin: 60 })); gr.rotation.x = Math.PI / 2; spin.add(gr);
  for (let i = 0; i < 4; i++) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 2.2), finM); const a = i / 4 * Math.PI * 2; st.position.set(Math.cos(a) * 7.4, 0, Math.sin(a) * 7.4); st.rotation.y = -a + Math.PI / 2; spin.add(st); }
  chaseLights(spin, L, 16, 9.2, 0, lk.accent, 1.6, 0.2);
  return { g, L, spin, pulse: [eng, bay] };
}
function buildTriangle(d) {
  const g = new THREE.Group(), L = [], lk = d.look;
  const t = cachedTex('triHull', { base: lk.hull, seam: lk.seam, hex: 'rgba(0,0,0,0.35)', glowSeams: '#8a1824', rep: [1 / 10, 1 / 10] });
  const sh = new THREE.Shape(); sh.moveTo(0, -11); sh.lineTo(15, 7.5); sh.lineTo(-15, 7.5); sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 4, bevelEnabled: true, bevelThickness: 0.7, bevelSize: 1.0, bevelSegments: 3, steps: 1 });
  geo.rotateX(Math.PI / 2); geo.translate(0, 3.9, 0);
  g.add(new THREE.Mesh(geo, hullMat(t, { shin: 90, spec: 0x5a5f6a })));
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 15), new THREE.MeshBasicMaterial({ color: lk.accent })); spine.position.set(0, 4.65, -1); g.add(spine);
  for (const [x, z] of [[0, -9.4], [12.4, 6.2], [-12.4, 6.2]]) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff6dd })), s = glow(0xfff2d0, 7, 1);
    m.position.set(x, -0.85, z); s.position.set(x, -1.2, z); g.add(m, s); L.push({ m, s, i: L.length, n: 3, big: true });
  }
  const red = glow(0xff2030, 8, 0.9); red.position.set(0, -1.1, 1); g.add(red);
  const spin = new THREE.Group(); spin.position.set(0, -1.0, 1); g.add(spin);
  const pr = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.16, 6, 48), new THREE.MeshBasicMaterial({ color: 0xff3a4a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  pr.rotation.x = Math.PI / 2; spin.add(pr);
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2, n = glow(0xff4050, 2.2, 0.9); n.position.set(Math.cos(a) * 3.2, 0, Math.sin(a) * 3.2); spin.add(n); }
  // glowing seams along the three edges
  const edgeM = new THREE.MeshBasicMaterial({ color: lk.accent, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }), edges = new THREE.Group(); g.add(edges);
  const corners = [[0, -11.9], [16.1, 8.1], [-16.1, 8.1]];
  for (let e = 0; e < 3; e++) { const a = corners[e], b = corners[(e + 1) % 3], len = Math.hypot(b[0] - a[0], b[1] - a[1]), st = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, len), edgeM); st.position.set((a[0] + b[0]) / 2, 2.15, (a[1] + b[1]) / 2); st.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]); edges.add(st); }
  const redM = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff3040 })); redM.position.set(0, -0.8, 1); g.add(redM);
  // small amber chasers along the edges
  const pts = [[0, -11], [15, 7.5], [-15, 7.5]];
  for (let e = 0; e < 3; e++) for (let k = 1; k < 7; k++) {
    const a = pts[e], b = pts[(e + 1) % 3], f = k / 7, x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f;
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.18, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffaa33 })), s = glow(0xffaa33, 1.2, 0.8);
    m.position.set(x * 1.03, 1.9, z * 1.03 + (e === 1 ? 0.6 : 0)); s.position.copy(m.position); g.add(m, s); L.push({ m, s, i: e * 6 + k, n: 18, amber: true });
  }
  return { g, L, spin, pulse: [red] };
}
function buildScout(d) {
  const g = new THREE.Group(), L = [], lk = d.look;
  const t = cachedTex('scoutHull', { base: lk.hull, seam: lk.seam, rivets: true, rep: [4, 1], stripes: [{ v: 0.48, h: 6, col: '#ff8a2a' }, { v: 0.56, h: 2, col: lk.accent, glow: true }] });
  const body = new THREE.Mesh(new THREE.SphereGeometry(5.2, 48, 28), hullMat(t, { shin: 80 })); body.position.y = 1.3; g.add(body);
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(5.32, 32, 16, Math.PI * 1.5 - 0.62, 1.24, 0.95, 0.7), new THREE.MeshPhongMaterial({ color: 0x1e5a44, emissive: 0x0c3a2a, transparent: true, opacity: 0.85, specular: 0xffffff, shininess: 140, depthWrite: false }));
  canopy.position.y = 1.3; g.add(canopy);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(5.75, 0.5, 10, 64), new THREE.MeshPhongMaterial({ color: 0x3a414c, shininess: 60 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.6; g.add(ring);
  chaseLights(g, L, 14, 6.3, 0.6, 0xffffff, 1.3, 0.2);
  const finM = new THREE.MeshPhongMaterial({ color: 0xff8a2a, shininess: 40 });
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4, f = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.4, 2), finM); f.position.set(Math.cos(a) * 3.8, -2.6, Math.sin(a) * 3.8); f.rotation.y = -a; f.rotation.z = 0.4 * Math.cos(a); g.add(f); }
  const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 2.2, 6), new THREE.MeshPhongMaterial({ color: 0x9aa3ae })); ant.position.set(0, 7.5, 0.6); g.add(ant);
  const tip = glow(0xff4060, 1.6, 1); tip.position.set(0, 8.7, 0.6); g.add(tip); L.push({ m: null, s: tip, i: 0, n: 1, strobe: true });
  const thr = glow(lk.accent, 7, 0.7); thr.position.y = -4.3; g.add(thr);
  // twin engine pods on short arms
  const podM = new THREE.MeshPhongMaterial({ color: 0xff8a2a, shininess: 60 }), pods = [];
  for (const sx of [1, -1]) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.6, 4.2, 14), podM); pod.rotation.x = Math.PI / 2; pod.position.set(sx * 6.9, 0.4, 0.4); g.add(pod);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.75, 14, 10), podM); cap.position.set(sx * 6.9, 0.4, -1.7); g.add(cap);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.3, 0.8), podM); arm.position.set(sx * 6.1, 0.5, 0.4); g.add(arm);
    const ex = glow(lk.accent, 3.6, 0.85); ex.position.set(sx * 6.9, 0.4, 2.7); g.add(ex); pods.push(ex);
  }
  return { g, L, pulse: [thr, ...pods] };
}
// A pearl sphere inside a turning ring: three spokes, engine pods on the rim, a violet core.
function buildHalo(d) {
  const g = new THREE.Group(), L = [], lk = d.look;
  const shell = cachedTex('haloShell', { base: lk.hull, seam: lk.seam, rivets: true, vents: true, rep: [6, 3], stripes: [{ v: 0.5, h: 4, col: lk.accent, glow: true }],
    windows: [{ v: 0.42, step: 24, w: 10, h: 8, r: 3, col: lk.win, lit: 0.9 }] });
  const ringT = cachedTex('haloRing', { base: lk.under, seam: lk.seam, rivets: true, rep: [16, 1], stripes: [{ v: 0.5, h: 3, col: lk.accent, glow: true }] });
  const body = new THREE.Mesh(new THREE.SphereGeometry(6, 48, 32), hullMat(shell, { shin: 90 })); body.position.y = 1.4; g.add(body);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(6.04, 0.14, 6, 72), new THREE.MeshBasicMaterial({ color: lk.accent })); belt.rotation.x = Math.PI / 2; belt.position.y = 1.4; g.add(belt);
  const spin = new THREE.Group(); spin.position.y = 1.4; g.add(spin);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(13, 1.05, 14, 96), hullMat(ringT, { shin: 70 })); ring.rotation.x = Math.PI / 2; spin.add(ring);
  const sm = hullMat(ringT, { shin: 40 }), podM = new THREE.MeshPhongMaterial({ color: 0x2a2436, shininess: 80 });
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2, sx = Math.cos(a), sz = Math.sin(a);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 6.4), sm); spoke.position.set(sx * 9.1, 0, sz * 9.1); spoke.rotation.y = Math.PI / 2 - a; spin.add(spoke);
    const pod = new THREE.Mesh(new THREE.SphereGeometry(1.7, 20, 14), podM); pod.position.set(sx * 13, 0, sz * 13); pod.scale.set(1, 0.8, 1); spin.add(pod);
    const pg = glow(lk.accent, 5, 0.85); pg.position.copy(pod.position); spin.add(pg);
  }
  chaseLights(spin, L, 30, 14.1, 0, 0xffffff, 1.4, 0.18);
  const core = glow(lk.accent, 12, 0.6); core.position.y = -4.9; g.add(core);
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.35, 3, 10), new THREE.MeshPhongMaterial({ color: 0xbab4a6, shininess: 80 })); spire.position.y = 8.6; g.add(spire);
  const tip = glow(lk.accent, 2.4, 1); tip.position.y = 10.3; g.add(tip); L.push({ m: null, s: tip, i: 0, n: 1, strobe: true });
  return { g, L, spin, pulse: [core] };
}
const BUILD = { saucer: buildSaucer, cigar: buildCigar, triangle: buildTriangle, scout: buildScout, halo: buildHalo };
// Each design is built once; later ships of the same type are clones that share its geometry and hull
// materials. Only the blinking lights and pulsing glows get their own materials, since they animate per ship.
const protos = new Map();
function buildExt(type, d) {
  const P = protos.get(type);
  if (!P) { const e = BUILD[type](d); protos.set(type, e); return e; }
  const g = P.g.clone(), a = [], b = []; P.g.traverse(o => a.push(o)); g.traverse(o => b.push(o));
  const map = new Map(a.map((o, i) => [o, b[i]])), own = o => { if (o) o.material = o.material.clone(); return o; };
  return { g, L: P.L.map(l => ({ ...l, m: own(map.get(l.m) || null), s: own(map.get(l.s)) })), spin: P.spin && map.get(P.spin), pulse: (P.pulse || []).map(x => own(map.get(x))) };
}
let beamGeo = null;
const beamGeos = () => beamGeo || (beamGeo = { cone: new THREE.CylinderGeometry(1.4, 6.5, 60, 24, 1, true), ring: new THREE.TorusGeometry(1, 0.06, 6, 32) });

// ---------- interiors ----------
function buildInterior(ship) {
  const d = ship.d, plan = d.plan, W = ship.W, D = ship.D, CEIL = d.ceil, lk = d.look, T = interiorTex(lk);
  const mat = (map, o = {}) => new THREE.MeshBasicMaterial({ map, vertexColors: true, ...o });
  const M = { wall: mat(T.wall), floor: mat(T.floor), ceil: mat(T.ceil), panel: mat(T.panel), fabric: mat(T.fabric), screen: new THREE.MeshBasicMaterial({ map: screenFor(lk.accent).tex }),
    glass: new THREE.MeshBasicMaterial({ color: lk.glass || 0x9fe8ff, transparent: true, opacity: 0.13, depthWrite: false }), glowM: new THREE.MeshBasicMaterial({ color: lk.accent }) };
  const bx = {}; const box = (k, ...a) => (bx[k] || (bx[k] = new Boxes(CEIL))).add(...a);
  const grp = new THREE.Group(), cx = i => i - W / 2 + 0.5, cz = j => j - D / 2 + 0.5;
  const accent = new THREE.Color(lk.accent), A3 = [accent.r * 1.6, accent.g * 1.6, accent.b * 1.6];
  const blankets = [[0.85, 0.35, 0.4], [0.35, 0.55, 0.9], [0.5, 0.8, 0.45], [0.9, 0.75, 0.3]];
  const reactor = [];
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const ch = plan[j][i]; if (ch === ' ') continue;
    const x = cx(i), z = cz(j), x0 = x - 0.5, x1 = x + 0.5, z0 = z - 0.5, z1 = z + 0.5;
    box('floor', x0, -0.25, z0, x1, 0, z1);
    if (!(d.domeOpen && Math.hypot(x, z) < d.domeOpen)) box('ceil', x0, CEIL, z0, x1, CEIL + 0.2, z1);
    switch (ch) {
      case '#': box('wall', x0, 0, z0, x1, CEIL, z1); break;
      case 'W': box('wall', x0, 0, z0, x1, 0.9, z1); box('wall', x0, 2.2, z0, x1, CEIL, z1); box('glass', x0 + 0.02, 0.9, z0 + 0.02, x1 - 0.02, 2.2, z1 - 0.02); break;
      case 'C': box('panel', x0 + 0.04, 0, z0 + 0.04, x1 - 0.04, 0.85, z1 - 0.04, [0.9, 0.9, 0.95]); box('screen', x0 + 0.08, 0.85, z0 + 0.1, x1 - 0.08, 0.9, z1 - 0.1);
        box('panel', x0 + 0.04, 0.85, z0 + 0.04, x1 - 0.04, 1.6, z0 + 0.14); box('screen', x0 + 0.1, 0.95, z0 + 0.141, x1 - 0.1, 1.5, z0 + 0.16); break;
      case 'P': box('panel', x - 0.12, 0, z - 0.12, x + 0.12, 0.45, z + 0.12); box('fabric', x - 0.38, 0.45, z - 0.36, x + 0.38, 0.62, z + 0.36, [0.25, 0.28, 0.34]);
        box('fabric', x - 0.38, 0.62, z + 0.26, x + 0.38, 1.55, z + 0.4, [0.25, 0.28, 0.34]); box('glow', x - 0.4, 0.5, z - 0.3, x - 0.36, 1.2, z + 0.3, A3); box('glow', x + 0.36, 0.5, z - 0.3, x + 0.4, 1.2, z + 0.3, A3);
        box('panel', x - 0.5, 0.55, z - 0.3, x - 0.38, 0.85, z + 0.2); box('panel', x + 0.38, 0.55, z - 0.3, x + 0.5, 0.85, z + 0.2); break;
      case 'R': { const core = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, CEIL - 0.6, 16), M.glowM); core.position.set(x, CEIL / 2, z); grp.add(core); reactor.push(core);
        box('panel', x0 + 0.08, 0, z0 + 0.08, x1 - 0.08, 0.3, z1 - 0.08); box('panel', x0 + 0.08, CEIL - 0.3, z0 + 0.08, x1 - 0.08, CEIL, z1 - 0.08);
        for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box('panel', x + a * 0.38 - 0.04, 0.3, z + b * 0.38 - 0.04, x + a * 0.38 + 0.04, CEIL - 0.3, z + b * 0.38 + 0.04);
        box('glass', x0 + 0.12, 0.3, z0 + 0.12, x1 - 0.12, CEIL - 0.3, z1 - 0.12); break; }
      case 'B': box('panel', x0 + 0.05, 0, z0 + 0.05, x1 - 0.05, 0.5, z1 - 0.05); box('fabric', x0 + 0.08, 0.5, z0 + 0.08, x1 - 0.08, 0.66, z1 - 0.08, blankets[(i + j) % 4]);
        box('fabric', x0 + 0.15, 0.66, z0 + 0.12, x1 - 0.15, 0.78, z0 + 0.4, [1, 1, 1]); break;
      case 'T': box('panel', x - 0.1, 0, z - 0.1, x + 0.1, 0.75, z + 0.1); box('wall', x0, 0.75, z0, x1, 0.86, z1, [0.95, 0.95, 0.95]);
        if ((i * 7 + j * 3) % 3 === 0) box('glow', x - 0.1, 0.86, z - 0.1, x + 0.06, 1.02, z + 0.06, A3); break;
      case 'L': box('wall', x0 + 0.04, 0, z0 + 0.04, x1 - 0.04, 2.3, z1 - 0.04, [0.8, 0.82, 0.88]); box('glow', x - 0.06, 1.1, z0 + 0.02, x + 0.06, 1.3, z1 - 0.02, A3); break;
      case 'E': box('panel', x0 + 0.03, 0, z0 + 0.03, x1 - 0.03, 2.2, z1 - 0.03); for (let k = 0; k < 4; k++) box('glow', x0 + 0.01, 0.4 + k * 0.4, z0 + 0.2, x1 - 0.01, 0.48 + k * 0.4, z1 - 0.2, A3); break;
      case 'K': box('wall', x0 + 0.08, 0, z0 + 0.08, x1 - 0.08, 0.8, z1 - 0.08, [0.75, 0.7, 0.6]); box('wall', x0 + 0.2, 0.8, z0 + 0.25, x1 - 0.25, 1.3, z1 - 0.15, [0.6, 0.75, 0.7]); break;
      case 's': box('panel', x - 0.06, 0, z - 0.06, x + 0.06, 0.42, z + 0.06); box('fabric', x - 0.25, 0.42, z - 0.25, x + 0.25, 0.52, z + 0.25, [0.3, 0.33, 0.4]); break;
      case 'H': { const r = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.46, 24), M.glowM); r.rotation.x = -Math.PI / 2; r.position.set(x, 0.02, z); grp.add(r); ship.hatchRing = r; break; }
    }
  }
  if (d.domeOpen) { // a collar up to the glass dome, and a floor ring for the dome seen from outside
    const h = 4.25 - CEIL, col = new THREE.Mesh(new THREE.CylinderGeometry(d.domeOpen, d.domeOpen, h, 32, 1, true), new THREE.MeshBasicMaterial({ map: T.wall, side: THREE.DoubleSide, color: 0xb0b8c4 }));
    col.position.y = CEIL + h / 2; grp.add(col);
    const ring = new THREE.Mesh(new THREE.RingGeometry(d.domeOpen, 5.0, 40), new THREE.MeshBasicMaterial({ map: T.ceil, side: THREE.DoubleSide, color: 0x8890a0 })); ring.rotation.x = Math.PI / 2; ring.position.y = 4.24; grp.add(ring);
  }
  M.glow = new THREE.MeshBasicMaterial({ vertexColors: true }); // light strips: bright vertex colours, no texture
  for (const [k, b] of Object.entries(bx)) grp.add(new THREE.Mesh(b.geo(), M[k]));
  ship.intMats = [M.wall, M.floor, M.ceil, M.panel, M.fabric];
  ship.reactor = reactor; ship.reactorMat = M.glowM; ship.accent = accent;
  return grp;
}

// ---------- crews: names, roles and personalities ----------
const NAMES = ['Vrell', 'Oob', 'Zix', 'Plimb', 'Kreeb', 'Nooma', 'Glix', 'Torv', 'Ulla', 'Squee', 'Morb', 'Yaz', 'Fennix', 'Drub', 'Quazz', 'Lumo', 'Pex', 'Bibble', 'Xoxa', 'Grent', 'Wub', 'Olo', 'Snee', 'Trask'];
const SHIP_NAMES = ['Bloop Dancer', 'Nebula Noodle', 'Cosmic Couch', 'Star Snacker', 'The Wobbler', 'Moon Muffin', 'Orbit Otter', 'Glimmer Goose', 'Sky Pickle', 'Void Waffle', 'Lazy Comet', 'Hum Drum', 'Space Biscuit', 'Night Owl', 'Big Mood'];
const ROLE_TITLE = { captain: 'Captain', nerd: 'Engineer', tourist: 'Tourist', cook: 'Cook', tough: 'Security', nervous: 'Inventory clerk', chill: 'Navigator' };
const P = {
  chill: { greet: ['ayyy, a visitor! welcome aboard, demon.', '*waves lazily* oh hey. we got guests now? cool cool.'],
    about: n => `I'm ${n}. I mostly look out the window and say "whoa." It's a whole job.`,
    chat: ['*hums along to the engine*', 'space is big, demon. like, BIG big.', 'you want a snack? I don\'t have one. but do you want one?'],
    hit: ['ow. dude.', 'not cool, demon.', 'whoa whoa whoa'], panic: ['no no no, not the vibes!', 'this is so not chill!'], fight: ['ok NOW I\'m annoyed', 'you asked for it, demon'],
    surrender: ['ok ok, chill. take whatever.', 'it\'s cool. it\'s cool. I\'m cool.'], ko: ['zzz...'], ride: ['wheee!', 'you drive better than the captain lol', 'this is the most fun this ship\'s ever had', 'ok but put on some music'],
    extra: ['What\'s the vibe up here?', 'The vibe is "floating." Highly recommend it.'] },
  proud: { greet: ['Halt! You stand aboard the {ship}, finest vessel in the sector! ...Welcome, I suppose.', 'A cube-person, on MY ship? How... quaint.'],
    about: n => `Captain ${n}, Third Fleet. Decorated twice: once for bravery, once for parking.`,
    chat: ['*polishes a medal*', 'Mind the paint.', 'A captain is only as good as their hat. My hat is excellent.'],
    hit: ['You DARE?!', 'Outrageous!', 'Mutiny! MUTINY!'], panic: ['Abandon dignity!'], fight: ['Battle stations! Repel the cube!', 'For the fleet!', 'Have at you!'],
    surrender: ['I yield! I yield! Mind the paint!', 'Fine! Take her! But I\'m writing a strongly worded report.'], ko: ['...tell my hat... I loved it...'],
    ride: ['Gentle on the throttle!', 'MIND THE PAINT!', '...not bad. Not bad at all.', 'That\'s a rather good turn, actually.'],
    extra: ['Nice hat.', 'Thank you. It\'s regulation. I wrote the regulation.'] },
  nervous: { greet: ['AH! oh. oh it\'s a- hi. hello. please don\'t eat us.', '*hides behind a console* ...is it friendly?'],
    about: n => `I'm ${n}. I count things. Right now I'm counting how many of you there are. One. Phew.`,
    chat: ['*counts the bolts on the wall, quietly*', 'did you hear that noise? I heard a noise.', 'I\'m fine. Everything is fine.'],
    hit: ['AAAH!', 'eep!', 'why would you DO that'], panic: ['HELP! THE CUBE IS LOOSE!', 'not the face, not the face!', 'I KNEW this would happen!'], fight: ['s-stay back!'],
    surrender: ['I surrender! I surrendered before you even asked!', 'please, I have a pet space slug!'], ko: ['*fainted*'],
    ride: ['are we going to die', 'I\'m going to be sick. in zero-g. that\'s bad.', 'slower. SLOWER.', '*whimpers*'],
    extra: ['Are you okay?', 'No! Yes. Maybe. You\'re very... square. It\'s fine. I\'m fine.'] },
  tough: { greet: ['Hmph. A cube. Don\'t touch anything.', '*cracks knuckles* State your business, cube.'],
    about: n => `${n}. Security. I once wrestled a space bear. The bear was me, in a costume, but I still won.`,
    chat: ['*stares at you, unblinking*', 'I\'m watching you, cube.', 'Nice try.'],
    hit: ['Big mistake.', 'Is that all?', 'Heh. Finally.'], panic: ['Tactical retreat!'], fight: ['Come on then!', 'Is that all you got?!', 'HRRAAH!'],
    surrender: ['...fine. You win. This time.', 'Respect, cube. Respect.'], ko: ['...ugh...'],
    ride: ['Not bad, cube. Not bad.', 'Faster.', 'Heh. Do a barrel roll.'],
    extra: ['Want to arm wrestle?', '*looks at your arm* ...it\'s a rectangle. That\'s not fair. For you.'] },
  nerd: { greet: ['Oh! A carbon-cube lifeform! May I scan you? *beep* You\'re 87% snacks.', 'Fascinating! A visitor! Don\'t touch the core, it\'s spicy.'],
    about: n => `${n}, ship's engineer. I keep the antigravity anti-ing and the gravity... grav-ing.`,
    chat: ['*tapping on a console* ...no, no, carry the wobble...', 'the core is running at 140% today!', 'did you know this ship is held together by 30% bolts and 70% vibes?'],
    hit: ['My glasses! I don\'t wear glasses, but still!', 'Ow! That\'s not scientific!'], panic: ['Engineering to anyone! ENGINEERING TO ANYONE!', 'this was not in my calculations!'], fight: ['I know kung-fu! I read about it!'],
    surrender: ['Take it! Just don\'t touch the core settings!', 'I yield! Please don\'t reboot me!'], ko: ['*error noises*'],
    ride: ['Fascinating! You\'re pushing her to 140% wobble!', 'The core LOVES you!', 'please check the mirrors. we don\'t have mirrors. check anyway.'],
    extra: ['How does this thing fly?', 'Simple! The crystal core spins a reverse-wobble field, which tells gravity "not today." Then we just... go.'] },
  tourist: { greet: ['OH MY STARS. A real cube-person! *FLASH* Sorry. *FLASH* Sorry!', 'Can I get a picture? With you? *FLASH* Thanks!'],
    about: n => `I'm ${n}! I'm on vacation! This is my first time seeing Earth. It's so... square.`,
    chat: ['*FLASH*', '*scrolls through 4,000 photos of clouds*', 'is it true you guys punch trees? that\'s so cool.'],
    hit: ['ow! that\'s going in my review!', 'this was NOT in the brochure!'], panic: ['this was NOT in the brochure!', 'I want a REFUND!'], fight: ['I know karate! I bought a DVD!'],
    surrender: ['please don\'t delete my photos', 'take the ship! keep my camera out of it!'], ko: ['*FLASH* ...zzz'],
    ride: ['*FLASH* *FLASH* this is going on my feed', 'best. vacation. EVER.', 'can you fly past that cloud again? for the lighting?'],
    extra: ['Want a photo together?', '*FLASH* Perfect! You blinked. *FLASH* Perfect! ...You blinked again.'] },
  cook: { greet: ['Welcome aboard! You hungry? You look hungry. Everyone looks hungry to me.', 'Ooh, a guest! Sit, sit. I\'ll warm something up.'],
    about: n => `${n}, ship's cook. I can make forty dishes out of moon cheese. Thirty-nine of them are just moon cheese.`,
    chat: ['*stirs something that is floating slightly*', 'the secret ingredient is gravity. we don\'t have much, so I use it sparingly.', 'mmm, smells like stardust in here.'],
    hit: ['Hey! I\'m holding a spatula!', 'Not in my KITCHEN!'], panic: ['NOT IN MY KITCHEN!', 'save the soup! SAVE THE SOUP!'], fight: ['Eat spatula!', 'You want seconds?!'],
    surrender: ['Take the ship, leave the kitchen.', 'ok ok! I yield! just don\'t touch the soup.'], ko: ['*dreams of soup*'],
    ride: ['Careful! The soup is in zero-g now!', 'who wants a snack? nobody? the snacks are flying. ok.', 'ooh, smooth flying, chef\'s kiss'],
    extra: ['Got any food?', null] },
};
const CREW_PERSONAS = ['nerd', 'tourist', 'cook', 'tough', 'nervous', 'chill'];
const SHIP_LORE = {
  saucer: 'Classic Mk-IV disc. Spins the gravity, hums the bass. Sleeps three, if nobody snores. Somebody always snores.',
  cigar: 'This is a MOTHERSHIP, cube. Bridge up front, bunks, a mess hall, an engine room. We even have a hallway just for walking.',
  triangle: 'Stealth triangle. Matte black so nobody can see us. Then we put the big lights on. ...Yeah, we know.',
  scout: 'Scout pod. One seat, one window, one very small snack drawer. She\'s quick though.',
  halo: 'Halo cruiser. The ring spins so the engines can breathe, the sphere stays still so we don\'t spill our drinks. Very civilised.',
};
const DEST = ['Nowhere special. That\'s the best place to go.', 'The Lumen Lounge! Blorp\'s doing a set tonight.', 'We were going to Cindral but someone forgot the snacks.', 'Just cruising. Looking at your planet. It\'s cute.', 'Nimbara, to look at the rings. Again. We love the rings.'];

// ---------- the manager ----------
export class Ufos {
  constructor(scene, ctx) {
    this.scene = scene; this.ctx = ctx; this.t = 0; this.ships = []; this.at = null; this.beaming = null; this.beamDown = null; this.visit = null;
    this.visitT = 60 + rnd() * 60; this.lastDim = null; this.reanchor = false; this.chatT = 4; this.screenT = 0; this.humT = 0; this.sirenT = 0;
    this.tmp = new THREE.Vector3(); this.tmp2 = new THREE.Vector3();
    this.ghosts = new Map(); this.netT = 0; this.netSlow = 0; this.inT = 0; // other players' ships, keyed by their global id
    // Crew speech and voices: each species sounds like itself, and what a shared ship's crew says reaches everyone.
    const rawSay = ctx.say, rawBlip = ctx.blip;
    ctx.say = (m, t) => { rawSay(m, t); const c = m && m.ufoCrew; if (c && !c.ship.ghost && c.ship.gid && this.online) this.send({ k: 'say', g: c.ship.gid, c: c.k, x: String(t).slice(0, 200) }); };
    ctx.blip = m => { if (m && m.ufoCrew) this.voice(m.ufoCrew); else if (rawBlip) rawBlip(m); };
    // Cruisers out in space, a few around each planet.
    for (const [type, home] of [['saucer', 'moon'], ['scout', 'moon'], ['triangle', 'moon'], ['cigar', 'rubra'], ['saucer', 'rubra'], ['halo', 'amora'], ['scout', 'earth'], ['triangle', 'earth'], ['saucer', 'earth'], ['halo', 'earth']]) {
      const s = this.make(type, 'space'); const H = PLANETS[home];
      Object.assign(s, { kind: 'cruise', home: H, a: rnd() * 6.28, rad: H.r + (type === 'cigar' ? 140 : 70) + rnd() * 130, sp: (0.04 + rnd() * 0.06) * (rnd() < 0.5 ? -1 : 1), tilt: rnd() * 0.8 - 0.4 });
      this.placeOrbit(s, 0);
    }
    // Night visitors over Earth: one of each kind, the same ships (and crews) come back.
    this.visitors = ['saucer', 'triangle', 'scout', 'cigar', 'halo'].map(type => { const s = this.make(type, 'earth'); s.kind = 'visitor'; s.active = false; return s; });
    // On-screen prompt.
    const tip = document.createElement('div');
    Object.assign(tip.style, { position: 'fixed', left: '50%', bottom: '150px', transform: 'translateX(-50%)', padding: '6px 14px', background: 'rgba(8,12,26,0.78)', color: '#c8faff', font: '15px monospace', border: '1px solid rgba(120,240,255,0.45)', borderRadius: '6px', pointerEvents: 'none', zIndex: 30, display: 'none', textShadow: '0 1px 2px #000', whiteSpace: 'pre', textAlign: 'center' });
    document.body.appendChild(tip); this.tipEl = tip; this.tipText = '';
    // On a phone the prompt itself is the button (there's no H key): tap it to board, sit, get up or leave.
    tip.id = 'ufoTip';
    tip.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.key(); });
  }
  get aboard() { return !!(this.at || this.beaming); }
  reset() { this.at = null; this.beaming = null; this.beamDown = null; this.endVisit(); this.lastDim = null; }

  make(type, dim, o = {}) {
    const d = DESIGNS[type], ext = buildExt(type, d), group = new THREE.Group();
    group.add(ext.g); this.scene.add(group); group.visible = false;
    // The seed decides the ship's name and its whole crew, so another player can rebuild the same ship from it.
    const seed = o.seed ?? (Math.floor(rnd() * 2147483647) >>> 0);
    const s = { id: this.ships.length, type, d, seed, name: o.name || SHIP_NAMES[seed % SHIP_NAMES.length], ghost: !!o.ghost, owner: null, guests: new Map(), seenT: 0,
      group, ext, dim, active: true, heading: rnd() * 6.28,
      vel: new THREE.Vector3(), W: d.plan[0].length, D: d.plan.length, crew: [], int: null, alarm: false, yielded: false, friendly: false, mine: false, duel: null, greeted: false, flown: false };
    s.cells = { P: [], H: [], s: [], floor: [] };
    for (let j = 0; j < s.D; j++) for (let i = 0; i < s.W; i++) {
      const ch = d.plan[j][i], c = { x: i - s.W / 2 + 0.5, z: j - s.D / 2 + 0.5, ch };
      if (ch === 'P') s.cells.P.push(c); if (ch === 'H') s.cells.H.push(c); if (ch === 's') s.cells.s.push(c);
      if (!SOLID_CH.has(ch) && ch !== 'P' && ch !== 'H') s.cells.floor.push(c);
    }
    s.hatch = s.cells.H[0]; s.seat = s.cells.P[0];
    // the boarding beam under the hatch
    const beam = new THREE.Group(); beam.position.set(s.hatch.x, d.bottom, s.hatch.z); group.add(beam);
    const BG = beamGeos(), cone = new THREE.Mesh(BG.cone, new THREE.MeshBasicMaterial({ color: d.look.accent, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    cone.position.y = -30; beam.add(cone);
    const rings = [];
    for (let k = 0; k < 4; k++) { const r = new THREE.Mesh(BG.ring, new THREE.MeshBasicMaterial({ color: d.look.accent, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); r.rotation.x = Math.PI / 2; beam.add(r); rings.push(r); }
    beam.visible = false; s.beam = beam; s.beamRings = rings;
    this.ships.push(s); return s;
  }
  ensureInterior(s) {
    if (s.int) return;
    s.int = buildInterior(s); s.group.add(s.int);
    this.makeCrew(s);
  }
  makeCrew(s) {
    const R = seeded(s.seed * 7 + 11), n = s.d.crew, used = new Set(), usedN = new Set(), capP = R.pick(['proud', 'proud', 'chill', 'tough', 'nervous']);
    const spots = shuffleR(R, [...s.cells.s.map(c => ({ ...c, seat: true })), ...shuffleR(R, s.cells.floor).slice(0, 8)]);
    for (let k = 0; k < n; k++) {
      let persona = capP;
      if (k > 0) { const opts = CREW_PERSONAS.filter(x => !used.has(x)); persona = R.pick(opts.length ? opts : CREW_PERSONAS); }
      used.add(persona);
      const species = pickSpecies(R, s.type), Sp = SPECIES[species];
      let name = R.pick(Sp.names); for (let i = 0; i < 8 && usedN.has(name); i++) name = R.pick(Sp.names); usedN.add(name);
      const role = k === 0 ? 'captain' : persona;
      const m = makeCrewBody(species, R);
      const hp = (role === 'captain' ? 14 : 10) + (persona === 'tough' ? 8 : 0) + (species === 'krill' ? 4 : species === 'bot' ? 2 : 0);
      const c = { m, ship: s, k, persona, role, name, species, lp: new THREE.Vector3(), vel: new THREE.Vector3(), yaw: 0, ai: 'idle', hp, maxHp: hp, t: 1 + rnd() * 3, goal: null, phase: rnd() * 6, amt: 0, shootT: 1, sayT: 0, nearT: 0, gave: false, met: false, flashT: 0 };
      m.ufoCrew = c;
      if (k === 0 && s.seat) { c.lp.set(s.seat.x, 0, s.seat.z); c.ai = 'seated'; c.yaw = Math.PI; }
      else { const sp = spots.pop() || s.cells.floor[0]; c.lp.set(sp.x, 0, sp.z); if (sp.seat) { c.ai = 'seated'; c.seatAt = sp; } c.yaw = R() * 6.28; }
      s.group.add(m.root); s.crew.push(c);
    }
  }
  captainOf(s) { return s.crew.find(c => c.role === 'captain'); }
  // A line mixing the crew member's species with their job and personality (robots always shout).
  line(c, kind) {
    const S = SPECIES[c.species], a = S && S[kind], b = P[c.persona] && P[c.persona][kind];
    const l = a && (!b || rnd() < 0.55) ? a : b;
    return voiced(c.species, l ? pick(l) : '...');
  }
  // Each species has its own voice: Zetan hums, Gloopian blubs, Kr'tak clicks, Cephalon warbles, Vexbot beeps.
  voice(c) {
    const S = SPECIES[c.species]; if (!S) return;
    const p = this.ctx.player(); if (p && c.m.pos.distanceTo(p.pos) > 18) return;
    const [f0, w, n, st, d] = S.voice, f = f0 * (0.9 + (c.k % 3) * 0.08) * (c.role === 'captain' ? 0.88 : 1);
    for (let i = 0; i < n; i++) setTimeout(() => this.ctx.tone(f * Math.pow(st, i) * (0.97 + rnd() * 0.06), d, w, w === 'square' || w === 'sawtooth' ? 0.018 : 0.03), i * d * 1300);
  }
  title(c) { return c.role === 'captain' ? 'Captain ' + c.name : c.name; }

  // ---------- cell helpers ----------
  solidAt(s, x, z) { const i = Math.floor(x + s.W / 2), j = Math.floor(z + s.D / 2); if (i < 0 || j < 0 || i >= s.W || j >= s.D) return true; return SOLID_CH.has(s.d.plan[j][i]); }
  blocked(s, x, z, h = 0.3) { return this.solidAt(s, x - h, z - h) || this.solidAt(s, x + h, z - h) || this.solidAt(s, x - h, z + h) || this.solidAt(s, x + h, z + h); }
  slide(s, lp, vx, vz, dt, h) {
    let hit = false; const nx = lp.x + vx * dt; if (!this.blocked(s, nx, lp.z, h)) lp.x = nx; else hit = true;
    const nz = lp.z + vz * dt; if (!this.blocked(s, lp.x, nz, h)) lp.z = nz; else hit = true;
    return hit;
  }
  los(s, a, b) { const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / 0.25); for (let i = 1; i < n; i++) { const f = i / n; if (this.solidAt(s, a.x + (b.x - a.x) * f, a.z + (b.z - a.z) * f)) return false; } return true; }
  toWorld(s, v, out = new THREE.Vector3()) { return s.group.localToWorld(out.copy(v)); }
  setTransform(s) { s.group.rotation.set(0, s.heading, 0); s.group.updateMatrixWorld(true); }
  groundAt(world, x, z) { const bx = Math.floor(x), bz = Math.floor(z); for (let y = 78; y > 0; y--) if (world.isSolid(bx, y, bz)) return y + 1; return -1e9; }
  clearGround(s) {
    const w = this.ctx.world(); if (!w || this.ctx.dim() === 'space') return;
    const r = s.d.radius * 0.6, p = s.group.position; let g = -1e9;
    for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) g = Math.max(g, this.groundAt(w, p.x + dx, p.z + dz));
    const need = g - s.d.bottom + 0.3;
    if (p.y < need) { p.y = need; if (s.vel.y < 0) s.vel.y = 0; }
  }
  placeOrbit(s, dt) {
    s.a += s.sp * dt; const c = s.home.c, old = this.tmp2.copy(s.group.position);
    s.group.position.set(c.x + Math.cos(s.a) * s.rad, c.y + Math.sin(s.a * 1.7) * 30 + Math.sin(s.a) * s.rad * s.tilt, c.z + Math.sin(s.a) * s.rad);
    if (dt > 0) { const dx = s.group.position.x - old.x, dz = s.group.position.z - old.z; if (dx * dx + dz * dz > 1e-6) s.heading += wrapA(Math.atan2(-dx, -dz) - s.heading) * Math.min(1, dt * 2); s.vel.copy(s.group.position).sub(old).divideScalar(dt); }
    this.setTransform(s);
  }

  // ---------- player control (runs before the player's own physics) ----------
  drive(dt, input) {
    const p = this.ctx.player(), dim = this.ctx.dim();
    if (this.beamDown) {
      this.beamDown.ship.beam.visible = true; p.maxFallY = null; this.beamDown.t = (this.beamDown.t || 0) + dt;
      if (p.vel.y < -6) p.vel.y = -6;
      if ((p.onGround || p.inWater) && this.beamDown.t > 0.3 || this.beamDown.t > 14 || dim === 'space') this.beamDown = null;
    }
    if (this.beaming) {
      const B0 = this.beaming, s = B0.ship; B0.t += dt; s.beam.visible = true;
      const k = sstep(B0.t / 1.4), to = this.toWorld(s, this.tmp.set(s.hatch.x, 0, s.hatch.z));
      p.pos.lerpVectors(B0.from, to, k); p.vel.set(0, 0, 0); p.maxFallY = null; p.onGround = false;
      if (B0.t >= 1.4) { this.beaming = null; this.at = { ship: s, lp: new THREE.Vector3(s.hatch.x, 0, s.hatch.z), vel: new THREE.Vector3(), vy: 0, onGround: true, piloting: false, last: p.pos.clone(), step: 0 }; this.onBoard(s); }
      return;
    }
    const A = this.at; if (!A) return;
    const s = A.ship;
    if (s.ghost) { // a friend's ship: it moves by itself; follow it if it jumps to another world
      this.reanchor = false;
      if (s.dim !== dim) { if (!A.following && this.ctx.travel) { A.following = true; this.ctx.travel(s.dim, this.toWorld(s, A.lp, new THREE.Vector3())); } return; }
      A.following = false;
    } else if (this.reanchor) { // the world changed under us (space, a planet, home): bring the ship along
      this.reanchor = false; s.dim = dim; s.active = true;
      const off = this.tmp.copy(A.lp).applyAxisAngle(this.tmp2.set(0, 1, 0), s.heading);
      s.group.position.copy(p.pos).sub(off); if (dim !== 'space') s.group.position.y += 4; s.vel.set(0, 0, 0);
      if (s === (this.visit && this.visit.ship)) this.visit = null;
    } else if (p.pos.distanceTo(A.last) > 6) { // teleported away (respawn, command): you're not aboard any more
      this.at = null; return;
    }
    if (A.piloting && !s.ghost) this.pilot(dt, input, A, s, dim);
    else this.walk(dt, input, A, s);
    if (!s.ghost) { if (dim !== 'space') this.clearGround(s); this.setTransform(s); }
    const w = this.toWorld(s, A.lp); p.pos.copy(w); A.last.copy(w);
    p.vel.copy(s.vel); p.onGround = true; p.flying = false; p.maxFallY = null; p.inWater = false; p.headInWater = false;
    p.speed = A.piloting ? 0 : Math.hypot(A.vel.x, A.vel.z);
    if (p.speed > 0.1) p.moveYaw = Math.atan2(-A.vel.x, -A.vel.z) + s.heading;
  }
  walk(dt, input, A, s) {
    const p = this.ctx.player(), yl = p.yaw - s.heading;
    const fx = -Math.sin(yl), fz = -Math.cos(yl), rx = Math.cos(yl), rz = -Math.sin(yl);
    let wx = fx * input.fwd + rx * input.strafe, wz = fz * input.fwd + rz * input.strafe; const l = Math.hypot(wx, wz); if (l > 0) { wx /= l; wz /= l; }
    const sp = input.sneak ? 1.4 : input.sprint ? 5.4 : 4.0, k = Math.min(1, dt * 12);
    A.vel.x += (wx * sp - A.vel.x) * k; A.vel.z += (wz * sp - A.vel.z) * k;
    this.slide(s, A.lp, A.vel.x, A.vel.z, dt, 0.3);
    A.vy -= 22 * dt; if (input.jump && A.onGround) { A.vy = 6.4; A.onGround = false; }
    A.lp.y += A.vy * dt;
    if (A.lp.y <= 0) { A.lp.y = 0; A.vy = 0; A.onGround = true; }
    const top = s.d.domeOpen && Math.hypot(A.lp.x, A.lp.z) < s.d.domeOpen - 0.4 ? 4.0 : s.d.ceil;
    if (A.lp.y + 1.85 > top) { A.lp.y = top - 1.85; A.vy = Math.min(A.vy, 0); }
    A.step += Math.hypot(A.vel.x, A.vel.z) * dt;
    if (A.step > 1.6 && A.onGround) { A.step = 0; this.ctx.tone(150 + rnd() * 40, 0.04, 'square', 0.025); }
    // ship holds still while you're walking around in it
    if (!s.ghost) { s.vel.multiplyScalar(Math.exp(-dt * 2)); s.group.position.addScaledVector(s.vel, dt); }
  }
  pilot(dt, input, A, s, dim) {
    const p = this.ctx.player(), space = dim === 'space';
    A.lp.set(s.seat.x, 0.15, s.seat.z); A.vel.set(0, 0, 0);
    s.heading += wrapA(p.yaw - s.heading) * Math.min(1, dt * 2.6);
    const sp = space ? (input.sprint ? 420 : 130) : (input.sprint ? 48 : 22);
    const cp = Math.cos(p.pitch), look = this.tmp.set(-Math.sin(p.yaw) * cp, Math.sin(p.pitch), -Math.cos(p.yaw) * cp);
    const want = this.tmp2.copy(look).multiplyScalar(input.fwd * sp);
    want.x += Math.cos(p.yaw) * input.strafe * sp * 0.6; want.z += -Math.sin(p.yaw) * input.strafe * sp * 0.6;
    want.y += ((input.jump ? 1 : 0) - (input.sneak ? 1 : 0)) * sp * 0.5;
    const busy = input.fwd || input.strafe || input.jump || input.sneak;
    s.vel.lerp(want, 1 - Math.exp(-dt * (busy ? 1.6 : space ? 0.4 : 1.2)));
    s.group.position.addScaledVector(s.vel, dt);
    const e = s.ext.g; e.rotation.z += (-input.strafe * 0.14 - e.rotation.z) * Math.min(1, dt * 3); e.rotation.x += (-input.fwd * 0.06 - e.rotation.x) * Math.min(1, dt * 3);
    const v = s.vel.length(); this.ctx.fovKick(Math.min(14, v / (space ? 26 : 5)));
    this.humT -= dt; if (this.humT <= 0) { this.humT = 0.3; this.ctx.tone(48 + Math.min(80, v * (space ? 0.25 : 2)), 0.34, 'sine', 0.035); }
    // crew along for the ride have opinions about your driving
    if (v > (space ? 60 : 12) && rnd() < dt * 0.12) { const c = pick(s.crew.filter(c => c.ai !== 'ko')); if (c) this.ctx.say(c.m, c.ai === 'surrender' ? voiced(c.species, pick(P.nervous.ride)) : this.line(c, 'ride')); }
  }

  // ---------- the H key ----------
  key() {
    const ctx = this.ctx; if (ctx.state() !== 'playing' || ctx.talkOpen() || this.beaming) return;
    const A = this.at;
    if (A) {
      const s = A.ship;
      if (A.piloting) { A.piloting = false; A.lp.set(s.seat.x, 0, s.seat.z + 0.9); if (this.blocked(s, A.lp.x, A.lp.z)) A.lp.z = s.seat.z; s.ext.g.rotation.set(0, 0, 0); A.leftSeatT = performance.now(); ctx.toast(`You get up from the pilot seat. ${ctx.keyLabel ? ctx.keyLabel() : 'H'} again to leave the ship.`); return; }
      const near = this.nearCell(A);
      if (near === 'P' && !(A.leftSeatT && performance.now() - A.leftSeatT < 4000)) return this.takeHelm(A, s);
      return this.leave(A, s); // from anywhere on board
    }
    const s = this.boardable(); if (s) this.board(s);
  }
  nearCell(A) {
    const s = A.ship;
    if (s.seat && Math.hypot(A.lp.x - s.seat.x, A.lp.z - s.seat.z) < 1.4) return 'P';
    if (Math.hypot(A.lp.x - s.hatch.x, A.lp.z - s.hatch.z) < 1.1) return 'H';
    return null;
  }
  boardable() {
    const p = this.ctx.player(), dim = this.ctx.dim();
    let best = null, bd = 1e9;
    for (const s of this.ships) {
      if (!s.active || s.dim !== dim || !s.group.visible) continue;
      const h = this.toWorld(s, this.tmp.set(s.hatch.x, s.d.bottom, s.hatch.z)), c = s.group.position;
      let ok, d;
      if (dim === 'space') { d = Math.min(p.pos.distanceTo(h), p.pos.distanceTo(c) - s.d.radius); ok = d < 18; }
      else { d = Math.hypot(p.pos.x - h.x, p.pos.z - h.z); ok = (d < (s.beam.visible ? 7 : 4) && p.pos.y < h.y + 1 && h.y - p.pos.y < 75) || p.pos.distanceTo(c) < s.d.radius + 3; }
      if (ok && d < bd) { bd = d; best = s; }
    }
    return best;
  }
  board(s) {
    const p = this.ctx.player(); this.ensureInterior(s);
    this.beaming = { ship: s, t: 0, from: p.pos.clone() };
    this.ctx.tone(220, 0.5, 'sine', 0.06); setTimeout(() => this.ctx.tone(440, 0.5, 'sine', 0.05), 250); setTimeout(() => this.ctx.tone(880, 0.4, 'sine', 0.04), 500);
  }
  onBoard(s) {
    const F = this.ctx.flags();
    // You called them with the emote: they came for you, so they let you drive.
    if (this.visit && this.visit.summoned && this.visit.ship === s && !s.yielded) setTimeout(() => { if (this.at && this.at.ship === s) this.yieldShip(s, 'talk'); }, 2200);
    if (!F.ufoAboard) { F.ufoAboard = true; setTimeout(() => this.ctx.toast('You\'re aboard! Click a crew member to talk. Pilot seat or hatch: walk up and press H.'), 600); }
    else this.ctx.toast(`Aboard the ${s.d.title} "${s.name}"`);
    const pl = this.at.lp; let near = null, nd = 1e9;
    for (const c of s.crew) if (c.ai !== 'ko') { const d = c.lp.distanceTo(pl); if (d < nd) { nd = d; near = c; } }
    if (near) setTimeout(() => {
      if (!this.at) return;
      const line = near.ai === 'surrender' ? 'oh no. it\'s back.' : s.yielded && s.friendly ? pick(['Back again, demon?', 'Welcome back, pilot!', 'She missed you.']) : this.line(near, 'greet').replace('{ship}', s.name);
      this.ctx.say(near.m, line); this.ctx.blip(near.m);
    }, 900);
  }
  takeHelm(A, s) {
    const ctx = this.ctx, cap = this.captainOf(s);
    if (s.ghost) {
      const who = this.nameOf(s.owner);
      if (s.netPilot) { ctx.toast(`${who} is flying the "${s.name}". Wait for them to get up, then ask for a turn.`); return; }
      if (!s.yielded) { ctx.toast(`The crew still runs this ship. Talk them round (or fight them) and the "${s.name}" is yours.`); return; }
      ctx.toast(`Asking ${who} for the helm...`); this.send({ k: 'take', to: s.owner, g: s.gid }); return;
    }
    if (!s.yielded) {
      const sitter = s.crew.find(c => c.ai === 'seated' && c.seatAt === undefined);
      if (sitter) { ctx.say(sitter.m, pick(['Uh. That\'s my seat, demon.', 'Excuse me. I\'m sitting here.', 'Nope. Captain\'s chair.'])); ctx.toast(`${this.title(sitter)} is in the pilot seat. Talk them into it... or take the ship by force.`); return; }
      const guard = s.crew.find(c => c.ai !== 'ko' && c.ai !== 'surrender');
      if (guard) { ctx.say(guard.m, pick(['HEY! Hands off the controls!', 'Don\'t you dare touch that!'])); ctx.toast('The crew won\'t let you fly. Persuade the captain, or deal with them.'); return; }
    }
    A.piloting = true; A.lp.set(s.seat.x, 0.15, s.seat.z); A.vel.set(0, 0, 0); s.mine = true; s.yielded = true;
    if (s.kind === 'visitor' && this.visit && this.visit.ship === s) this.visit = null;
    s.kind = 'mine';
    const F = ctx.flags();
    if (!F.ufoHijack) { F.ufoHijack = true; ctx.questSound(true); ctx.toast('You\'re flying a UFO!  Mouse steers · W/S thrust · Space/Shift up/down · R boost · H leaves the seat · V camera'); }
    else ctx.toast(`Flying the "${s.name}".  W/S thrust · Space/Shift · R boost · H to get up`);
    if (cap && cap.ai !== 'ko' && s.friendly) setTimeout(() => this.ctx.say(cap.m, pick(['Easy on her, demon.', 'Don\'t touch the red button.', 'She pulls a little to the left.'])), 1200);
    ctx.tone(330, 0.2, 'triangle', 0.05); setTimeout(() => ctx.tone(495, 0.25, 'triangle', 0.05), 120);
  }
  leave(A, s) {
    const p = this.ctx.player(), dim = this.ctx.dim();
    this.at = null; if (s.ghost) this.send({ k: 'out', to: s.owner, g: s.gid }); else s.ext.g.rotation.set(0, 0, 0);
    const out = this.toWorld(s, this.tmp.set(s.hatch.x, s.d.bottom - 2.2, s.hatch.z));
    p.pos.copy(out); p.maxFallY = null;
    if (dim === 'space') { if (!s.ghost) s.vel.set(0, 0, 0); p.vel.set(0, -3, 0); p.flying = true; this.ctx.toast(`You float out of the hatch. The ship waits here: ${this.ctx.keyLabel ? this.ctx.keyLabel() : 'H'} near it to get back in.`); } // the ship parks so you can get back in
    else { p.vel.set(0, -2, 0); p.flying = false; this.beamDown = { ship: s, t: 0 }; this.ctx.toast('*bwoooop* The beam lowers you down.'); }
    this.ctx.tone(880, 0.3, 'sine', 0.05); setTimeout(() => this.ctx.tone(440, 0.4, 'sine', 0.05), 200);
    if (s.alarm && !s.yielded && !s.ghost && !s.guests.size) { s.alarm = false; s.duel = null; for (const c of s.crew) if (c.ai === 'fight' || c.ai === 'panic') { c.ai = 'idle'; c.m.info.npc = true; } }
    if (this.visit && this.visit.ship === s) this.visit.hover = 99;
  }

  // ---------- world update: ships, crews, lights ----------
  update(dt, camera, o = {}) {
    const ctx = this.ctx, dim = ctx.dim(), state = ctx.state(), p = ctx.player(); this.t += dt;
    if (dim !== this.lastDim) { if (this.lastDim !== null && this.at) this.reanchor = true; if (dim !== 'earth') this.endVisit(); this.lastDim = dim; }
    if (state === 'dead' && (this.at || this.beaming)) { this.at = null; this.beaming = null; }
    const cam = camera.position;
    this.updateVisit(dt, cam, dim === 'earth' && o.night && !o.alt && state === 'playing');
    for (const s of this.ships) {
      if (s.ghost && this.t - s.seenT > 3) { if (s.active) { s.active = false; if (this.at && this.at.ship === s) this.lostShip(s); } }
      if (!s.ghost && s.guests.size) for (const [id, g] of s.guests) if (this.t - g.t > 2.5) s.guests.delete(id);
      const vis = s.active && s.dim === dim; s.group.visible = vis; if (!vis) continue;
      const mineAboard = this.at && this.at.ship === s, dCam = s.group.position.distanceTo(cam), guests = s.guests.size > 0;
      if (s.ghost) {
        const k = 1 - Math.exp(-dt * 10);
        if (s.fresh || s.group.position.distanceToSquared(s.tp) > 900) { s.fresh = false; s.group.position.copy(s.tp); s.heading = s.th; } else { s.group.position.lerp(s.tp, k); s.heading += wrapA(s.th - s.heading) * k; }
        this.setTransform(s); const e = s.ext.g.rotation; e.x += ((+s.te[0] || 0) - e.x) * k; e.z += ((+s.te[1] || 0) - e.z) * k;
      } else if (s.kind === 'cruise') {
        if (mineAboard || guests || (this.beaming && this.beaming.ship === s) || dCam < 150) {
          if (!mineAboard && dCam < 150) { const dx = p.pos.x - s.group.position.x, dz = p.pos.z - s.group.position.z; s.heading += wrapA(Math.atan2(-dx, -dz) - s.heading) * Math.min(1, dt * 0.8); this.setTransform(s); }
          if (!s.greeted && dCam < 110 && state === 'playing') { s.greeted = true; this.greet(s); }
        } else { this.placeOrbit(s, dt); if (dCam > 420) s.greeted = false; }
      } else if (s.kind === 'mine' && !mineAboard) { s.vel.multiplyScalar(Math.exp(-dt * 1.5)); s.group.position.addScaledVector(s.vel, dt); if (dim !== 'space') this.clearGround(s); this.setTransform(s); }
      // far away: keep orbiting but draw nothing; past ~650 the light sprites are sub-pixel, so hide and skip them
      if (dCam > 2600 && !mineAboard && !guests) { s.group.visible = false; continue; }
      const lightsOn = dCam < 650 || mineAboard;
      if (lightsOn !== s.lightsOn) { s.lightsOn = lightsOn; for (const l of s.ext.L) { l.s.visible = lightsOn; if (l.m) l.m.visible = lightsOn; } }
      if (lightsOn) this.animShip(s, dt, dCam); else if (s.ext.spin) s.ext.spin.rotation.y += dt * 1.2;
      if (dCam < 260 || guests) this.ensureInterior(s);
      if (s.int) { s.int.visible = dCam < 200; if (s.ghost) { if (dCam < 110) this.ghostCrew(s, dt); } else if (dCam < 110 || guests) this.crewUpdate(s, dt); }
      const localBeam = (this.beaming && this.beaming.ship === s) || (this.beamDown && this.beamDown.ship === s);
      if (s.ghost) s.beam.visible = s.netBeam || localBeam;
      else if (!localBeam && !(this.visit && this.visit.ship === s && this.visit.beam) && !(s.rbeamT > this.t)) s.beam.visible = false;
      else if (s.rbeamT > this.t) s.beam.visible = true;
      if (s.beam.visible) s.beamRings.forEach((r, k) => { const f = ((this.t * 0.45 + k / 4) % 1); r.position.y = -f * 40; r.scale.setScalar(1.4 + f * 4.6); r.material.opacity = 0.55 * (1 - f); });
    }
    // live console screens
    this.screenT -= dt; if (this.screenT <= 0 && this.at) { this.screenT = 0.12; drawScreen(screenFor(this.at.ship.d.look.accent), this.t); }
    this.crewChatter(dt);
    this.siren(dt);
    this.prompt(state);
    this.netTick(dt);
  }
  greet(s) {
    const cap = this.captainOf(s), who = cap ? this.title(cap) : 'Someone';
    const lines = {
      saucer: `*the saucer "${s.name}" wobbles its lights at you. ${who} waves from the dome.*`,
      cigar: `*the mothership "${s.name}" slows down. A hundred little windows. Somebody in one of them waves.*`,
      triangle: `*the black triangle "${s.name}" goes dark... then flashes all three lights at you. Hi?*`,
      scout: `*the scout pod "${s.name}" zips a circle around you. ${who} gives you a thumbs up.*`,
    };
    this.ctx.toast(lines[s.type]); this.ctx.tone(320, 0.25, 'sine', 0.06); setTimeout(() => this.ctx.tone(240, 0.35, 'sine', 0.06), 260);
    if (!this.ctx.flags().ufoAboard) setTimeout(() => this.ctx.toast('Fly up close to a UFO and press H to go aboard.'), 3200);
  }
  animShip(s, dt, dCam) {
    const t = this.t, L = s.ext.L, alarm = s.alarm;
    for (const l of L) {
      if (l.fixed) { l.s.material.opacity = 0.7 + 0.3 * Math.sin(t * 3 + l.i); continue; }
      if (l.strobe) { const on = ((t * 1.3 + l.i * 0.27) % 1) < 0.08; l.s.material.opacity = on ? 1 : 0.05; if (l.m) l.m.material.color.setRGB(on ? 1 : 0.3, on ? 1 : 0.3, on ? 1 : 0.3); continue; }
      if (l.big) { const k = 0.75 + 0.25 * Math.sin(t * 1.4 + l.i * 2.1); l.s.material.opacity = k; l.s.scale.setScalar(l.s.userData.size * (0.9 + 0.15 * k)); continue; }
      const k = (Math.floor(t * (alarm ? 12 : 6)) + l.i) % l.n;
      const lit = k < Math.max(2, l.n / 6);
      if (alarm) { l.m && l.m.material.color.setRGB(lit ? 1 : 0.4, 0.1, 0.1); l.s.material.color.setRGB(1, 0.15, 0.15); }
      else if (l.amber) { l.m && l.m.material.color.setRGB(1, lit ? 0.75 : 0.4, 0.2); l.s.material.color.setRGB(1, 0.6, 0.2); }
      else { const h = (t * 0.15 + l.i / l.n) % 1; l.m && l.m.material.color.setHSL(h, 1, lit ? 0.75 : 0.4); l.s.material.color.setHSL(h, 1, 0.6); }
      l.s.material.opacity = lit ? 1 : 0.35;
    }
    if (s.ext.spin) s.ext.spin.rotation.y += dt * 1.2;
    for (const g of s.ext.pulse || []) g.material.opacity = g.userData.op * (0.7 + 0.3 * Math.sin(t * 4 + s.id));
    if (s.int && s.int.visible) {
      const a = alarm ? 0.5 + 0.5 * Math.cos(t * 7) : 1;
      for (const m of s.intMats) m.color.setRGB(1, a, a);
      const k = 0.75 + 0.25 * Math.sin(t * 5 + s.id);
      s.reactorMat.color.copy(s.accent).multiplyScalar(alarm ? 0.6 : k * 1.2); if (alarm) s.reactorMat.color.r = 1;
      if (s.hatchRing) s.hatchRing.scale.setScalar(1 + 0.12 * Math.sin(t * 4));
    }
  }

  // Night visits over Earth: a UFO drifts in, hovers over you with its beam on, then zips off.
  // The "beam me up" emote: a visitor ship drops out of the sky right over you, day or night, and takes you aboard.
  summon() {
    const ctx = this.ctx, p = ctx.player();
    if (ctx.dim() !== 'earth' || this.at || this.beaming) return false;
    if (this.visit) { if (this.visit.summoned) return true; this.endVisit(); }
    const pool = this.visitors.filter(s => !s.mine && !s.ghost), s = pick(pool); if (!s) return false;
    const start = p.pos.clone(); start.y += 90;
    this.visit = { ship: s, p: start, dir: new THREE.Vector3(1, 0, 0), t: 0, hover: 0, beam: false, told: true, summoned: true };
    s.heading = s.heading || 0; s.active = true; s.dim = 'earth'; s.group.position.copy(start); this.setTransform(s);
    ctx.tone(140, 1.2, 'sawtooth', 0.04); setTimeout(() => ctx.tone(90, 1.4, 'sine', 0.06), 400);
    ctx.toast(`*the clouds part... a ${s.d.name} drops straight down on top of you*`);
    return true;
  }
  updateVisit(dt, cam, allowed) {
    if (this.visit && this.visit.summoned) {
      const R = this.visit, s = R.ship, p = this.ctx.player(); R.t += dt;
      const held = (this.at && this.at.ship === s) || (this.beaming && this.beaming.ship === s) || s.guests.size > 0;
      if (!held && !R.boarded) {
        const ty = p.pos.y + 13 + s.d.radius * 0.4, k = Math.min(1, dt * 2.2);
        R.p.x += (p.pos.x - R.p.x) * k; R.p.z += (p.pos.z - R.p.z) * k; R.p.y += (ty - R.p.y) * Math.min(1, dt * 1.6);
        if (R.p.y - ty < 2) { R.hover += dt; R.beam = true; }
        if (R.hover > 1.2 && !this.beaming) { R.boarded = true; this.board(s); }
      } else if (held) R.beam = !!this.beaming;
      else { R.beam = false; R.p.y += 40 * dt; if (R.p.y > p.pos.y + 160 || R.t > 600) { this.endVisit(); return; } } // you left: it shoots off into the sky
      s.beam.visible = R.beam;
      if (!held) { s.group.position.copy(R.p); s.group.position.y += Math.sin(R.t * 2) * 0.4; s.heading += dt * 0.6; this.setTransform(s); }
      return;
    }
    if (!this.visit) {
      if (!allowed) return;
      this.visitT -= dt; if (this.visitT > 0) return;
      this.visitT = 140 + rnd() * 200;
      const pool = this.visitors.filter(s => !s.mine && !s.ghost), r = rnd(), want = r < 0.3 ? 'saucer' : r < 0.52 ? 'triangle' : r < 0.7 ? 'halo' : r < 0.87 ? 'scout' : 'cigar';
      const s = pool.find(x => x.type === want) || pool[0]; if (!s) return;
      const a = rnd() * Math.PI * 2, side = (rnd() - 0.5) * 60, dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), perp = new THREE.Vector3(-dir.z, 0, dir.x);
      const start = cam.clone().addScaledVector(dir, -170).addScaledVector(perp, side); start.y = Math.max(cam.y + 22 + s.d.radius * 0.5, 72);
      this.visit = { ship: s, p: start, dir, t: 0, hover: 0, beam: false, told: false };
      s.active = true; s.dim = 'earth'; s.heading = Math.atan2(-dir.x, -dir.z); s.group.position.copy(start); this.setTransform(s);
      const F = this.ctx.flags(); if (!F.sawUfo) { F.sawUfo = true; setTimeout(() => this.ctx.toast('...what is THAT in the sky?'), 3000); }
    }
    const R = this.visit, s = R.ship; R.t += dt;
    const held = (this.at && this.at.ship === s) || (this.beaming && this.beaming.ship === s) || s.guests.size > 0;
    const near = Math.hypot(R.p.x - cam.x, R.p.z - cam.z);
    if (held) { R.beam = !!this.beaming; }
    else if (near < 30 && R.hover < 9) {
      R.hover += dt; R.beam = true;
      const k = Math.min(1, dt * 1.5); R.p.x += (cam.x - R.p.x) * k; R.p.z += (cam.z - R.p.z) * k; // drift right overhead
      if (!R.told) { R.told = true; this.ctx.toast(`*a ${s.d.name} hovers right over you, beam on...*   (H to get beamed up)`); this.ctx.tone(300, 0.6, 'sine', 0.05); }
    } else { R.beam = false; R.p.addScaledVector(R.dir, (R.hover >= 9 ? 70 : 22) * dt); }
    s.beam.visible = R.beam;
    if (!held) { s.group.position.copy(R.p); s.group.position.y += Math.sin(R.t * 2) * 0.6; this.setTransform(s); }
    if (!held && (R.t > 40 || (!allowed && R.t > 2 && R.hover >= 9) || (!allowed && R.hover === 0 && R.t > 2))) this.endVisit();
  }
  endVisit() { if (!this.visit) return; const s = this.visit.ship; if (s.kind === 'visitor') { s.active = false; s.beam.visible = false; } this.visit = null; }

  // ---------- crew AI ----------
  playerLocal(s, c) {
    const mine = this.at && this.at.ship === s ? this.at.lp : null;
    if (c && c.target && c.target !== 'me') { const g = s.guests.get(c.target); if (g && g.inside) return g.lp; }
    if (mine) return mine;
    for (const g of s.guests.values()) if (g.inside) return g.lp;
    return null;
  }
  // Who a crew member is looking at: null = me, or a friend's id.
  targetId(s, c) {
    if (c.target && c.target !== 'me') { const g = s.guests.get(c.target); if (g && g.inside) return c.target; }
    if (this.at && this.at.ship === s) return null;
    for (const [id, g] of s.guests) if (g.inside) return id;
    return null;
  }
  crewUpdate(s, dt) {
    const talkMob = this.ctx.talkMob(), ctx = this.ctx;
    if (s.alarm && !s.yielded) {
      const fighters = s.crew.filter(c => c.ai === 'fight');
      if (s.duel ? s.duel.ai === 'ko' || s.duel.ai === 'surrender' : !fighters.length) this.yieldShip(s, s.duel ? 'duel' : 'force');
    }
    for (const c of s.crew) {
      const m = c.m, pl = this.playerLocal(s, c); c.t -= dt; c.sayT -= dt;
      let wx = 0, wz = 0, sp = 0;
      const dP = pl ? Math.hypot(pl.x - c.lp.x, pl.z - c.lp.z) : 99;
      if (talkMob === m) { this.faceP(c, pl, dt); if (c.ai === 'walk') c.ai = 'idle'; }
      else switch (c.ai) {
        case 'seated': if (pl && dP < 4) { /* turn the head instead */ } break;
        case 'idle':
          if (pl && dP < 3) this.faceP(c, pl, dt);
          if (c.t <= 0) {
            const seatFree = s.cells.s.filter(x => !s.crew.some(o => o !== c && o.seatAt === x));
            if (seatFree.length && rnd() < 0.3) { c.goal = pick(seatFree); c.goal.seat = true; } else c.goal = pick(s.cells.floor);
            c.ai = 'walk'; c.t = 12;
          }
          break;
        case 'walk': {
          const g = c.goal, dx = g.x - c.lp.x, dz = g.z - c.lp.z, d = Math.hypot(dx, dz);
          if (d < 0.25 || c.t <= 0) { if (g.ch === 's' && d < 0.25) { c.ai = 'seated'; c.seatAt = g; c.lp.set(g.x, 0, g.z); } else c.ai = 'idle'; c.t = 3 + rnd() * 6; break; }
          wx = dx / d; wz = dz / d; sp = 1.3; break;
        }
        case 'panic': {
          if (!pl) { c.ai = 'idle'; break; }
          if (c.t <= 0 || !c.goal) { c.t = 1.6; let best = null, bd = -1; for (let i = 0; i < 10; i++) { const g = pick(s.cells.floor), dd = Math.hypot(g.x - pl.x, g.z - pl.z); if (dd > bd) { bd = dd; best = g; } } c.goal = best; }
          const dx = c.goal.x - c.lp.x, dz = c.goal.z - c.lp.z, d = Math.hypot(dx, dz);
          if (d > 0.3) { wx = dx / d; wz = dz / d; sp = 3.3; } else this.faceP(c, pl, dt);
          if (c.sayT <= 0) { c.sayT = 3 + rnd() * 3; ctx.say(m, this.line(c, 'panic')); ctx.blip(m); }
          c.nearT = dP < 1.8 ? c.nearT + dt : Math.max(0, c.nearT - dt);
          if (c.nearT > 1.2 || c.hp < c.maxHp * 0.5) this.surrender(c);
          break;
        }
        case 'fight': {
          if (!pl) { c.ai = 'idle'; break; }
          this.faceP(c, pl, dt);
          const dx = pl.x - c.lp.x, dz = pl.z - c.lp.z, d = Math.max(0.01, dP);
          if (d > 5) { wx = dx / d; wz = dz / d; sp = 2.6; } else if (d < 2.2) { wx = -dx / d; wz = -dz / d; sp = 2; } else { const side = Math.sin(this.t * 0.9 + c.k * 2) > 0 ? 1 : -1; wx = -dz / d * side; wz = dx / d * side; sp = 1.2; }
          c.shootT -= dt;
          if (c.shootT <= 0) { c.shootT = 1.2 + rnd() * 0.9; if (this.los(s, c.lp, pl)) this.shoot(c, s); }
          if (c.sayT <= 0) { c.sayT = 4 + rnd() * 4; ctx.say(m, this.line(c, 'fight')); }
          if (c.hp < c.maxHp * 0.3 && c.persona !== 'tough' && !s.duel) this.surrender(c);
          break;
        }
        case 'surrender': this.faceP(c, pl, dt); break;
        case 'ko': if (c.t <= 0) { c.ai = 'surrender'; c.hp = Math.ceil(c.maxHp * 0.5); c.m.info.npc = true; ctx.say(m, pick(['ugh... my head...', 'wha... what happened?', '...did we win? we didn\'t win, did we.'])); } break;
      }
      if (sp) {
        c.vel.x += (wx * sp - c.vel.x) * Math.min(1, dt * 8); c.vel.z += (wz * sp - c.vel.z) * Math.min(1, dt * 8);
        if (this.slide(s, c.lp, c.vel.x, c.vel.z, dt, 0.28) && c.ai === 'walk') { c.ai = 'idle'; c.t = 1 + rnd() * 2; }
        if (c.ai !== 'fight') c.yaw += wrapA(Math.atan2(wx, wz) - c.yaw) * Math.min(1, dt * 8);
      } else c.vel.multiplyScalar(Math.exp(-dt * 10));
      this.animCrew(c, dt, pl);
      this.toWorld(s, c.lp, m.pos);
    }
  }
  faceP(c, pl, dt) { if (pl) c.yaw += wrapA(Math.atan2(pl.x - c.lp.x, pl.z - c.lp.z) - c.yaw) * Math.min(1, dt * 8); }
  animCrew(c, dt, pl) {
    const m = c.m, Pt = m.parts, spd = Math.hypot(c.vel.x, c.vel.z);
    c.amt += (Math.min(1, spd / 2) - c.amt) * Math.min(1, dt * 8); c.phase += dt * (3 + spd * 2.2);
    const sw = Math.sin(c.phase) * 0.75 * c.amt, ai = c.ai;
    m.root.position.copy(c.lp); m.root.rotation.set(0, c.yaw, 0); m.inner.position.set(0, 0, 0);
    let aL = -sw * 0.8, aR = sw * 0.8, lL = sw, lR = -sw, hy = 0, hp = 0, az = 0;
    if (ai === 'seated') { m.inner.position.y = { blorb: -0.04, octo: -0.12, bot: -0.12 }[m.species] ?? -0.32; lL = lR = -1.45; aL = aR = -0.5; }
    else if (ai === 'surrender') { aL = aR = -2.9; az = 0.25; hp = 0.15 + Math.sin(this.t * 9) * 0.05; }
    else if (ai === 'fight') { aR = -1.5; aL = -0.3 + sw * 0.4; }
    else if (ai === 'panic') { aL = -2.6 + Math.sin(this.t * 18) * 0.5; aR = -2.6 + Math.cos(this.t * 17) * 0.5; }
    else if (ai === 'ko') { m.root.rotation.set(-Math.PI / 2, c.yaw, 0, 'YXZ'); m.root.position.y = 0.18; aL = aR = -2.8; }
    else if (m.react && m.react.t < m.react.dur) { m.react.t += dt; aR = -2.7 + Math.sin(this.t * 12) * 0.35; az = 0.3; }
    else { aL += Math.sin(this.t * 1.3 + c.k) * 0.06; aR -= Math.sin(this.t * 1.1 + c.k) * 0.06; }
    if (pl && ai !== 'ko') { const want = wrapA(Math.atan2(pl.x - c.lp.x, pl.z - c.lp.z) - c.yaw); if (Math.abs(want) < 1.6 && Math.hypot(pl.x - c.lp.x, pl.z - c.lp.z) < 6) hy = want * 0.8; }
    if (Pt.legL) Pt.legL.rotation.x = lL; if (Pt.legR) Pt.legR.rotation.x = lR;
    if (Pt.armL) { Pt.armL.rotation.x = aL; Pt.armL.rotation.z = az; } if (Pt.armR) { Pt.armR.rotation.x = aR; Pt.armR.rotation.z = -az; }
    if (Pt.head) { Pt.head.rotation.y += (hy - Pt.head.rotation.y) * Math.min(1, dt * 6); Pt.head.rotation.x = ai === 'ko' ? 0 : hp; }
    c.flashT -= dt; if (c.flashT > 0) m.mat.emissive.setRGB(0.7, 0, 0); else if (m.baseEm) m.mat.emissive.copy(m.baseEm); else m.mat.emissive.setRGB(0, 0, 0);
    if (m.species) quirk(m, this.t, c.k, c.amt, ai);
  }
  crewChatter(dt) {
    this.chatT -= dt; if (this.chatT > 0 || this.ctx.talkOpen()) return; this.chatT = 7 + rnd() * 8;
    const s = this.at && !this.at.ship.ghost ? this.at.ship : this.ships.find(x => !x.ghost && x.guests.size && x.int); if (!s) return;
    const pl = this.playerLocal(s); if (!pl || (this.at && this.at.ship === s && this.at.piloting)) return;
    const near = s.crew.filter(c => (c.ai === 'idle' || c.ai === 'seated' || c.ai === 'walk') && c.lp.distanceTo(pl) < 7);
    if (!near.length) return; const c = pick(near);
    this.ctx.say(c.m, s.yielded && !s.friendly ? pick(['...', '*sulks*', 'this is my ship, you know.', '*glares*']) : this.line(c, 'chat')); this.ctx.blip(c.m);
  }
  siren(dt) {
    if (!this.at || !this.at.ship.alarm) return;
    this.sirenT -= dt; if (this.sirenT > 0) return; this.sirenT = 0.45;
    this.sirenHi = !this.sirenHi; this.ctx.tone(this.sirenHi ? 660 : 495, 0.4, 'square', 0.018);
  }
  shoot(c, s) {
    const ctx = this.ctx, p = ctx.player(), m = c.m, tid = this.targetId(s, c);
    const from = this.toWorld(s, this.tmp.set(c.lp.x + Math.sin(c.yaw) * 0.45, 1.25, c.lp.z + Math.cos(c.yaw) * 0.45), new THREE.Vector3());
    const to = tid ? this.toWorld(s, this.tmp2.copy(s.guests.get(tid).lp), new THREE.Vector3()).add(this.tmp.set(0, 1.3, 0)) : new THREE.Vector3(p.pos.x, p.pos.y + 1.3, p.pos.z), hit = rnd() < 0.7;
    if (!hit) to.add(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(1.6));
    this.zap(from, to);
    this.send({ k: 'zap', a: [from.x, from.y, from.z, to.x, to.y, to.z].map(r2) });
    const dmg = c.role === 'captain' || c.persona === 'tough' ? 3 : 2;
    if (hit) { if (tid) { if (ctx.send) ctx.send({ t: 'phurt', to: tid, n: dmg, f: [r2(m.pos.x), r2(m.pos.y), r2(m.pos.z)], k: 0 }); } else ctx.hurt(dmg, m.pos); }
  }
  zap(from, to) {
    const ctx = this.ctx, p = ctx.player();
    ctx.fx.beam(from, to, [1, 0.3, 0.95], 0.07, 0.14); ctx.fx.burst(to.x, to.y, to.z, [1, 0.4, 1], 6, 2, { grav: 0, life: 0.25 });
    if (p.pos.distanceTo(from) < 30) { ctx.tone(1100, 0.06, 'square', 0.03); setTimeout(() => ctx.tone(380, 0.1, 'sawtooth', 0.025), 50); }
  }
  surrender(c) {
    if (c.ai === 'surrender' || c.ai === 'ko') return;
    c.ai = 'surrender'; c.m.info.npc = true; c.vel.set(0, 0, 0); this.ctx.say(c.m, this.line(c, 'surrender')); this.ctx.blip(c.m);
  }
  raiseAlarm(s, by) {
    if (s.ghost) { this.send({ k: 'act', to: s.owner, g: s.gid, a: 'alarm', c: by ? by.k : 0 }); return; }
    if (s.yielded) return;
    const culprit = s.claim || 'me';
    if (!s.alarm) { s.alarm = true; this.ctx.toast(`RED ALERT on the "${s.name}"!`); }
    for (const c of s.crew) {
      if (c.ai === 'ko' || c.ai === 'surrender') continue;
      const brave = c.persona === 'tough' || c.persona === 'proud' || (c.persona === 'chill' && rnd() < 0.4) || (c.persona === 'cook' && rnd() < 0.5);
      if (c.persona === 'nervous' && c.role === 'captain') { this.surrender(c); continue; }
      c.ai = brave ? 'fight' : 'panic'; c.m.info.npc = false; c.t = 0; c.goal = null; c.seatAt = undefined; c.sayT = rnd() * 1.5; c.shootT = 0.8 + rnd(); c.target = culprit;
    }
  }
  yieldShip(s, how) {
    const ctx = this.ctx;
    if (s.ghost) { this.send({ k: 'act', to: s.owner, g: s.gid, a: 'yield', how }); return; }
    if (s.yielded) return;
    if (s.claim && s.claim !== 'me' && this.online) return this.giveShip(s, s.claim, how); // a friend won it: it's theirs
    s.yielded = true; s.friendly = how === 'talk'; s.alarm = false; s.duel = null;
    for (const c of s.crew) {
      if (c.ai === 'fight' || c.ai === 'panic') this.surrender(c);
      if (how === 'talk' && c.ai === 'surrender') c.ai = 'idle';
      c.m.info.npc = true;
      if (c.ai === 'seated' && c.seatAt === undefined) { c.ai = 'walk'; c.goal = s.cells.s[0] || pick(s.cells.floor); c.t = 12; }
    }
    ctx.questSound(true);
    const K = ctx.keyLabel ? ctx.keyLabel() : 'H';
    ctx.toast(how === 'talk' ? `The "${s.name}" is yours to fly! Walk to the pilot seat: ${K}. Fly straight up to reach space.` : `The crew gives up. The "${s.name}" is yours! Pilot seat: ${K}.`);
    if (how !== 'talk' && !s.lootGiven) { s.lootGiven = true; ctx.give(IT.ROCKET_FUEL, 4); setTimeout(() => ctx.toast('The crew hands over their spare Rocket Fuel.'), 2600); }
  }

  // ---------- hooks for combat and talking ----------
  raycast(o, dir, maxD) {
    let best = null, bd = maxD;
    for (const s of this.ships) {
      if (!s.group.visible || !s.int || s.group.position.distanceTo(o) > s.d.radius + maxD + 4) continue;
      for (const c of s.crew) {
        if (c.ai === 'ko') continue;
        const m = c.m, hw = 0.35, min = [m.pos.x - hw, m.pos.y, m.pos.z - hw], max = [m.pos.x + hw, m.pos.y + m.h, m.pos.z + hw];
        let t0 = 0, t1 = bd, ok = true; const oo = [o.x, o.y, o.z], dd = [dir.x, dir.y, dir.z];
        for (let i = 0; i < 3; i++) {
          if (Math.abs(dd[i]) < 1e-8) { if (oo[i] < min[i] || oo[i] > max[i]) { ok = false; break; } continue; }
          let a = (min[i] - oo[i]) / dd[i], b = (max[i] - oo[i]) / dd[i]; if (a > b) [a, b] = [b, a];
          t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { ok = false; break; }
        }
        if (ok && t0 < bd) { bd = t0; best = m; }
      }
    }
    return best ? { mob: best, dist: bd } : null;
  }
  near(x, y, z, r) {
    const out = [];
    if (!this.at) return out;
    for (const c of this.at.ship.crew) if (c.ai !== 'ko' && Math.hypot(c.m.pos.x - x, c.m.pos.y + 0.9 - y, c.m.pos.z - z) < r + 0.4) out.push(c.m);
    return out;
  }
  hit(m, dmg, from, by) {
    const c = m.ufoCrew, s = c.ship, ctx = this.ctx; if (c.ai === 'ko') return;
    c.flashT = 0.2;
    ctx.fx.burst(m.pos.x, m.pos.y + 1.1, m.pos.z, [0.6, 1, 0.6], 6, 2, { grav: 3, life: 0.3 });
    if (s.ghost) { this.send({ k: 'hit', to: s.owner, g: s.gid, c: c.k, n: Math.round(dmg * 10) / 10 }); return; }
    c.hp -= dmg; s.claim = by || 'me'; c.target = s.claim;
    if (from && this.at && this.at.ship === s) { const pl = this.at.lp, dx = c.lp.x - pl.x, dz = c.lp.z - pl.z, l = Math.hypot(dx, dz) || 1; this.slide(s, c.lp, dx / l * 6, dz / l * 6, 0.08, 0.28); }
    if (c.hp <= 0) {
      c.ai = 'ko'; c.t = 45; c.m.info.npc = true; c.vel.set(0, 0, 0); c.seatAt = undefined;
      ctx.say(m, this.line(c, 'ko')); ctx.tone(300, 0.3, 'sine', 0.05); setTimeout(() => ctx.tone(180, 0.4, 'sine', 0.05), 200);
      return;
    }
    if (c.sayT <= 0 || c.ai === 'idle' || c.ai === 'seated' || c.ai === 'walk') { c.sayT = 2; ctx.say(m, this.line(c, 'hit')); ctx.blip(m); }
    if (s.duel && s.duel === c) return;
    if (s.yielded) { if (c.ai !== 'surrender') this.surrender(c); return; }
    if (s.duel) s.duel = null;
    this.raiseAlarm(s, c);
    if (c.ai === 'surrender' && c.hp < c.maxHp * 0.5) return;
  }
  profile(m) { const c = m.ufoCrew; return { name: c.role === 'captain' ? 'Captain ' + c.name : c.name, title: `${c.role === 'captain' ? 'Captain' : ROLE_TITLE[c.persona]} · ${c.ship.d.title} "${c.ship.name}"`, trait: 'alien', h: 0 }; }

  // Conversations. Each crew member has a personality; the captain decides who flies the ship.
  tree(m, T, X) {
    const c = m.ufoCrew, s = c.ship, Pp = P[c.persona], F = T.state.flags, cap = this.captainOf(s), self = this, Sp = SPECIES[c.species] || SPECIES.grey;
    const claim = () => { if (!s.ghost) s.claim = 'me'; };
    const capName = cap ? this.title(cap) : 'the captain';
    const bye = { label: 'Later!', go: () => { X.say(m, pick(['Bye bye!', 'Safe travels, cube.', 'Stay weird.', '*waves*'])); return null; } };
    const back = (t) => ({ label: t || 'ok', go: () => hub(pick(['Anything else?', 'Mhm. What else?', '*looks at you expectantly*'])) });
    // Every reply comes out in the species' own voice (robots shout).
    const V = n => { if (!n || n.__v) return n; n.__v = 1; if (n.text) n.text = voiced(c.species, n.text); for (const o of n.opts || []) { const g = o.go; o.go = () => V(g()); } return n; };
    if (c.ai === 'surrender' || (s.yielded && !s.friendly)) {
      return V({ text: this.line(c, 'surrender'), opts: [
        { label: 'Relax. Nobody\'s getting hurt.', go: () => { if (s.ghost) self.send({ k: 'act', to: s.owner, g: s.gid, a: 'calm', c: c.k }); else { c.ai = 'idle'; c.t = 3; } return { text: pick(['...really? oh thank the stars.', '*slowly lowers arms* ...ok. ok. cool.', 'You\'re... nicer than you punch.']), opts: [back('Who flies this thing?'), bye] }; } },
        { label: 'Who\'s in charge here?', go: () => ({ text: cap && cap !== c ? `${capName}. ${cap.ai === 'ko' ? 'They\'re... taking a nap right now. Because of you.' : 'Talk to them. Please. Not me.'}` : 'Me. Unfortunately. Today.', opts: [bye] }) },
        ...(s.yielded ? [{ label: 'Can I fly the ship?', go: () => ({ text: 'Like we could stop you. The pilot seat is up front. Press H when you\'re in it.', opts: [bye] }) }] : []),
        bye] });
    }
    const flyQ = () => {
      if (s.yielded) return { text: pick(['She\'s all yours, demon. Pilot seat\'s up front. Press H in the seat.', 'Go on, take her for a spin. Up front, the big chair.']), opts: [back('thanks!'), bye] };
      if (c !== cap) return { text: cap && cap.ai === 'ko' ? `Well... ${capName} is napping. So technically nobody\'s in charge. But the rest of us are watching you.` : `Ha! Ask ${capName}. It\'s their baby.`, opts: [back(), bye] };
      return persuade();
    };
    const persuade = () => {
      const ask = { proud: `Fly MY ship? The "${s.name}"? Give me one good reason.`, chill: 'Fly it? *shrugs* I mean... sure? Why not?', tough: 'Earn it.', nervous: 'F-fly it? You? ...would that make you happy? Like, calm-happy?' }[c.persona];
      const yes = (line, how = 'talk') => ({ text: line, opts: [{ label: 'Let\'s go!', go: () => { claim(); self.yieldShip(s, how); return null; } }] });
      const no = line => ({ text: line, opts: [{ label: 'Hmm.', go: () => persuade() }, bye] });
      const o = [];
      o.push({ label: 'Please? I\'ll be careful.', go: () => c.persona === 'chill' ? yes('*tosses you an imaginary key* Sure, demon. It\'s basically a rental anyway.') : c.persona === 'nervous' ? yes('...o-okay. Please be careful. Please. She\'s all we have.') : no(c.persona === 'proud' ? 'The Captain does not respond to "please."' : 'No.') });
      o.push({ label: 'Nice ship, Captain. Bet she handles like a dream.', go: () => c.persona === 'proud' ? yes('She DOES. She really does. ...Fine. ONE lap. Don\'t touch the red button.') : c.persona === 'tough' ? no('Flattery. Cute. No.') : yes('Aw, you think so? Yeah, okay, go on, take her for a spin.') });
      if (X.count(B.CRYSTAL) > 0) o.push({ label: 'I\'ll give you a Crystal for a spin.', go: () => { X.take(B.CRYSTAL, 1); return yes(c.persona === 'tough' ? '...is that a CRYSTAL? ...No. No! ...Okay. FINE. Take her.' : c.persona === 'proud' ? 'A crystal! For the core! ...You have yourself a deal, cube.' : 'Ooooh, shiny. Deal!'); } });
      if (F.zorpMet) o.push({ label: 'Zorp said it\'d be cool.', go: () => c.persona === 'proud' ? no('Zorp has crashed FOUR saucers. Zorp\'s opinion is not a qualification.') : c.persona === 'tough' ? no('Zorp owes me money.') : yes('ZORP? Ha! That guy. Okay, any friend of Zorp\'s... just maybe don\'t fly like him.') });
      if (c.persona === 'tough') o.push({ label: 'I\'ll fight you for it.', go: () => ({ text: '*grins* Finally, someone with guts. One on one, cube. Nobody else jumps in.', opts: [{ label: 'Bring it.', go: () => { if (s.ghost) self.send({ k: 'act', to: s.owner, g: s.gid, a: 'duel', c: c.k }); else { claim(); s.duel = c; c.ai = 'fight'; c.m.info.npc = false; c.shootT = 1.5; c.seatAt = undefined; c.target = 'me'; } X.toast(`Duel with ${capName}! Knock them out to win the ship.`); return null; } }, { label: 'Actually, no.', go: () => persuade() }] }) });
      o.push({ label: 'Hand over the ship. Now.', go: () => {
        if (c.persona === 'nervous') return yes('OKAY OKAY TAKE IT! TAKE IT! *hides under the console*', 'force');
        return { text: pick(['Oh, it\'s like THAT? Crew! Battle stations!', 'Wrong answer, cube.', 'Mutiny! On MY ship? Get them!']), opts: [{ label: '...uh oh', go: () => { claim(); self.raiseAlarm(s, c); return null; } }] };
      } });
      o.push({ label: 'Never mind.', go: () => hub('Mhm. What else?') });
      return { text: ask, opts: o };
    };
    const extra = () => {
      const [q, a] = Pp.extra;
      if (c.persona === 'cook') return { label: q, go: () => { if (!c.gave) { c.gave = true; X.give(IT.SPACE_SNACK, 2); X.questSound(false); return { text: 'Here! Space Snacks. Fresh from the vacuum. Don\'t tell the captain.', opts: [back('thank you!'), bye] }; } return { text: 'I already gave you my snacks! ...I\'m making more. Come back later.', opts: [back(), bye] }; } };
      if (c.persona === 'tourist') return { label: q, go: () => { X.flash(); return { text: a, opts: [back('lol'), bye] }; } };
      return { label: q, go: () => ({ text: a, opts: [back(), bye] }) };
    };
    const hub = text => ({ text, opts: [
      { label: 'Who are you?', go: () => ({ text: Pp.about(c.name), opts: [back(), bye] }) },
      { label: `What's a ${Sp.name}?`, go: () => ({ text: Sp.about, opts: [{ label: Sp.q[0], go: () => ({ text: Sp.q[1], opts: [back(), bye] }) }, back(), bye] }) },
      { label: 'What is this ship?', go: () => ({ text: SHIP_LORE[s.type], opts: [{ label: 'Where are you headed?', go: () => ({ text: pick(DEST), opts: [back(), bye] }) }, back()] }) },
      { label: 'Can I fly this thing?', go: () => flyQ() },
      extra(),
      ...(!s.yielded ? [{ label: 'This is a hijacking!', go: () => c.persona === 'nervous' && c === cap ? { text: 'A HIJACKING?! OKAY! TAKE IT! I don\'t even like flying!', opts: [{ label: '...that was easy', go: () => { claim(); self.yieldShip(s, 'force'); return null; } }] }
        : { text: pick(['A WHAT?!', '*squints* ...you and what army?', 'Oh, you did NOT just say that.']), opts: [{ label: 'You heard me.', go: () => { claim(); self.raiseAlarm(s, c); return null; } }, { label: 'Just kidding!', go: () => hub('...ha. Ha ha. Don\'t do that.') }] } }] : []),
      bye] });
    const first = !c.met; c.met = true;
    const hi = first ? `${this.line(c, 'greet').replace('{ship}', s.name)} ${c.role === 'captain' ? `I'm ${capName}.` : `I'm ${c.name}, ${ROLE_TITLE[c.persona].toLowerCase()} on the "${s.name}".`}` : s.yielded ? pick(['How\'s she flying?', 'Hey, pilot.', 'Back for more?']) : pick(['Yes?', 'Oh, you again!', 'Hi hi!', '*waves*', pick(Sp.chat)]);
    return V(hub(hi));
  }

  // ---------- multiplayer ----------
  // Whoever is involved with a ship (aboard, being beamed up, visited, or flying it) owns it and sends its state
  // ten times a second. Everyone else builds a "ghost" of it from the same seed (same name, same crew) and moves
  // it from those messages. Friends can board a ghost and walk around with you; crew AI stays on the owner's
  // computer, so their hits, talk and hijack attempts go to the owner. Whoever wins the crew over gets the ship.
  get online() { return !!(this.ctx.online && this.ctx.online()); }
  myId() { return (this.ctx.myId && this.ctx.myId()) || 'me'; }
  nameOf(id) { return (this.ctx.remoteName && this.ctx.remoteName(id)) || 'Your friend'; }
  send(m) { if (this.online && this.ctx.send) this.ctx.send({ t: 'ufo', ...m }); }
  gidOf(s) { return s.gid || (s.gid = `${this.myId()}:${s.id}:${s.seed % 9973}`); }
  byGid(g) { return this.ships.find(s => !s.ghost && s.gid === g) || null; }
  hot(s) {
    return (this.at && this.at.ship === s) || (this.beaming && this.beaming.ship === s) || (this.beamDown && this.beamDown.ship === s) || (this.visit && this.visit.ship === s) || s.guests.size > 0;
  }
  stateOf(s) {
    const p = s.group.position, e = s.ext.g.rotation;
    const o = { g: this.gidOf(s), ty: s.type, sd: s.seed, nm: s.name, d: s.dim, p: [r2(p.x), r2(p.y), r2(p.z)], h: r3(s.heading), e: [r3(e.x), r3(e.z)],
      b: s.beam.visible ? 1 : 0, al: s.alarm ? 1 : 0, y: s.yielded ? (s.friendly ? 2 : 1) : 0, pi: this.at && this.at.ship === s && this.at.piloting ? 1 : 0 };
    if (s.int) o.c = s.crew.map(c => [r2(c.lp.x), r2(c.lp.y), r2(c.lp.z), r2(c.yaw), AI.indexOf(c.ai), c.flashT > 0 ? 1 : 0]);
    return o;
  }
  netTick(dt) {
    if (!this.online) return;
    this.netT -= dt; this.netSlow -= dt; if (this.netT > 0) return; this.netT = 0.1;
    const slow = this.netSlow <= 0; if (slow) this.netSlow = 1;
    const l = [];
    for (const s of this.ships) if (!s.ghost && s.active && (this.hot(s) ? true : slow && s.kind === 'mine')) l.push(this.stateOf(s));
    if (l.length) this.send({ k: 'st', l });
    // aboard (or being beamed into) a friend's ship: tell its owner where I am
    const A = this.at, B0 = this.beaming, gs = A && A.ship.ghost ? A.ship : B0 && B0.ship.ghost ? B0.ship : null;
    this.inT -= 0.1;
    if (gs && this.inT <= 0) { this.inT = 0.2; this.send({ k: 'in', to: gs.owner, g: gs.gid, lp: A ? [r2(A.lp.x), r2(A.lp.y), r2(A.lp.z)] : null, bm: B0 ? 1 : 0 }); }
  }
  onNet(m, from) {
    if (!m || typeof m.k !== 'string' || !from) return;
    if (m.to && m.to !== this.myId()) return;
    const mine = () => { const s = this.byGid(m.g); return s && !s.ghost ? s : null; };
    switch (m.k) {
      case 'st': if (Array.isArray(m.l)) for (const o of m.l.slice(0, 8)) this.applyState(o, from); break;
      case 'say': { const s = this.ghosts.get(m.g), c = s && s.crew[m.c | 0]; if (c && typeof m.x === 'string' && s.group.visible) { this.ctx.say(c.m, m.x.slice(0, 200)); this.voice(c); } break; }
      case 'zap': { const a = m.a; if (Array.isArray(a) && a.length === 6 && a.every(Number.isFinite)) this.zap(new THREE.Vector3(a[0], a[1], a[2]), new THREE.Vector3(a[3], a[4], a[5])); break; }
      case 'in': {
        const s = mine(); if (!s) break;
        let g = s.guests.get(from); if (!g) { g = { lp: new THREE.Vector3(), t: 0, inside: false }; s.guests.set(from, g); }
        g.inside = Array.isArray(m.lp); if (g.inside) g.lp.set(+m.lp[0] || 0, +m.lp[1] || 0, +m.lp[2] || 0); g.t = this.t;
        if (m.bm) s.rbeamT = this.t + 0.4;
        if (g.inside && !g.hi) { g.hi = true; this.guestHello(s, from); }
        break;
      }
      case 'out': { const s = mine(); if (s) s.guests.delete(from); break; }
      case 'act': {
        const s = mine(); if (!s) break; this.ensureInterior(s); const c = s.crew[m.c | 0];
        s.claim = from;
        if (m.a === 'yield') this.yieldShip(s, m.how === 'talk' ? 'talk' : 'force');
        else if (m.a === 'alarm') this.raiseAlarm(s, c);
        else if (m.a === 'duel' && c && !s.yielded) { s.duel = c; c.ai = 'fight'; c.m.info.npc = false; c.shootT = 1.5; c.seatAt = undefined; c.target = from; }
        else if (m.a === 'calm' && c && c.ai === 'surrender') { c.ai = 'idle'; c.t = 3; }
        break;
      }
      case 'hit': { const s = mine(), c = s && s.crew[m.c | 0]; if (c) this.hit(c.m, Math.min(40, Math.max(0, +m.n || 1)), null, from); break; }
      case 'take': { // a friend asks to fly my (already won) ship
        const s = mine(); if (!s) break;
        if (this.at && this.at.ship === s && this.at.piloting) { this.send({ k: 'busy', to: from, g: m.g }); break; }
        if (!s.yielded) break;
        this.ctx.toast(`${this.nameOf(from)} takes the helm of the "${s.name}".`); this.giveShip(s, from, 'talk'); break;
      }
      case 'busy': this.ctx.toast(`${this.nameOf(from)} is still flying. Wait until they get up.`); break;
      case 'give': { const s = this.ghosts.get(m.g); if (s && s.owner === from) this.takeOwnership(s, m); break; }
    }
  }
  applyState(o, from) {
    if (!o || typeof o.g !== 'string' || !DESIGNS[o.ty] || !Array.isArray(o.p) || o.p.length !== 3 || !o.p.every(Number.isFinite)) return;
    let s = this.ghosts.get(o.g);
    if (!s) {
      if (this.byGid(o.g)) return; // already mine (a late message from before a hand-over)
      s = this.make(o.ty, String(o.d), { seed: (+o.sd >>> 0), name: String(o.nm || '').slice(0, 32), ghost: true });
      s.gid = o.g; s.kind = 'ghost'; s.fresh = true; s.tp = new THREE.Vector3(); s.te = [0, 0]; this.ghosts.set(o.g, s);
    }
    s.owner = from; s.dim = String(o.d); s.active = true; s.seenT = this.t;
    s.tp.set(o.p[0], o.p[1], o.p[2]); s.th = +o.h || 0; s.te = Array.isArray(o.e) ? o.e : [0, 0];
    s.netBeam = !!o.b; s.alarm = !!o.al; s.yielded = o.y > 0; s.friendly = o.y === 2; s.netPilot = !!o.pi;
    if (Array.isArray(o.c)) s.netCrew = o.c;
  }
  // A friend's crew: positions and moods come from the owner; we only animate them.
  ghostCrew(s, dt) {
    const L = s.netCrew, k = 1 - Math.exp(-dt * 10);
    s.crew.forEach((c, i) => {
      const e = L && L[i];
      if (Array.isArray(e)) {
        if (!c.tp) { c.tp = new THREE.Vector3(); c.lp.set(+e[0] || 0, +e[1] || 0, +e[2] || 0); c.yaw = +e[3] || 0; }
        c.tp.set(+e[0] || 0, +e[1] || 0, +e[2] || 0); c.tyaw = +e[3] || 0;
        const ai = AI[e[4]]; if (ai) c.ai = ai; if (e[5]) c.flashT = 0.12;
        c.m.info.npc = c.ai !== 'fight' && c.ai !== 'panic';
      }
      if (c.tp && dt > 0) { const ox = c.lp.x, oz = c.lp.z; c.lp.lerp(c.tp, k); c.yaw += wrapA(c.tyaw - c.yaw) * k; c.vel.set((c.lp.x - ox) / dt, 0, (c.lp.z - oz) / dt); }
      this.animCrew(c, dt, this.playerLocal(s, c)); this.toWorld(s, c.lp, c.m.pos);
    });
  }
  // The ship I was standing in vanished (its owner left the game, or went far away).
  lostShip(s) {
    const p = this.ctx.player(); this.at = null; p.maxFallY = null;
    if (this.ctx.dim() === 'space') p.flying = true; else { p.vel.set(0, -2, 0); p.flying = false; }
    this.ctx.toast(`*bzzt* The "${s.name}" blinks out from around you!`);
  }
  // My crew gave up to a friend: the ship (and its crew) becomes theirs; I stay aboard as their passenger.
  giveShip(s, to, how) {
    const st = this.stateOf(s);
    this.send({ k: 'give', to, how, hp: s.crew.map(c => c.hp), ...st });
    if (this.visit && this.visit.ship === s) this.visit = null;
    s.ghost = true; s.owner = to; s.kind = 'ghost'; s.mine = false; s.alarm = false; s.duel = null; s.claim = null; s.guests.clear();
    s.seenT = this.t; s.tp = s.group.position.clone(); s.th = s.heading; s.te = [0, 0]; s.netCrew = st.c; s.netBeam = false; s.yielded = true;
    for (const c of s.crew) c.tp = null;
    this.ghosts.set(s.gid, s);
    this.ctx.toast(`The crew of the "${s.name}" sides with ${this.nameOf(to)}. It's their ship now!`);
  }
  takeOwnership(s, m) {
    this.ghosts.delete(s.gid);
    s.ghost = false; s.owner = null; s.kind = 'mine'; s.active = true; s.vel.set(0, 0, 0); s.claim = 'me';
    if (s.tp) s.group.position.copy(s.tp); s.ext.g.rotation.set(0, 0, 0); this.setTransform(s);
    this.ensureInterior(s);
    s.crew.forEach((c, i) => { if (Array.isArray(m.hp) && Number.isFinite(+m.hp[i])) c.hp = +m.hp[i]; c.tp = null; c.target = null; if (c.ai === 'fight' || c.ai === 'panic') c.ai = 'surrender'; });
    s.yielded = false; s.alarm = false; s.duel = null;
    this.yieldShip(s, m.how === 'talk' ? 'talk' : 'force');
  }
  // Someone came aboard my ship.
  guestHello(s, id) {
    const who = this.nameOf(id); this.ctx.toast(`${who} came aboard the "${s.name}".`);
    if (!s.int) return;
    const c = s.crew.find(x => x.ai !== 'ko' && x.ai !== 'fight'); if (!c) return;
    setTimeout(() => { if (s.guests.has(id)) this.ctx.say(c.m, s.alarm ? voiced(c.species, 'ANOTHER one?!') : this.line(c, 'greet').replace('{ship}', s.name)); }, 700);
  }

  // ---------- camera ----------
  camera(camera, camMode, eyeFn) {
    const A = this.at; if (!A || camMode === 0) return;
    const s = A.ship, V = this.cv || (this.cv = { dir: new THREE.Vector3(), e: new THREE.Vector3(), d: new THREE.Vector3(), q: new THREE.Vector3() });
    if (A.piloting) {
      const c = this.tmp.copy(s.group.position); c.y += 1.6;
      camera.getWorldDirection(V.dir);
      const dist = s.d.radius * 2.6;
      camera.position.copy(c).addScaledVector(V.dir, -dist);
      if (camMode === 1) camera.position.y += s.d.radius * 0.35;
      return;
    }
    // keep the third-person camera inside the cabin walls
    const e = s.group.worldToLocal(eyeFn(V.e)), d = s.group.worldToLocal(V.d.copy(camera.position)).sub(e), L = d.length(); d.normalize();
    let t = 0; while (t < L) { const q = V.q.copy(e).addScaledVector(d, t + 0.25); if (this.solidAt(s, q.x, q.z) || q.y > s.d.ceil - 0.1 || q.y < 0.1) break; t += 0.1; }
    camera.position.copy(s.group.localToWorld(e.addScaledVector(d, t)));
  }

  // ---------- prompts ----------
  prompt(state) {
    let txt = '';
    if (state === 'playing' && !this.ctx.talkOpen() && !this.beaming) {
      const A = this.at;
      if (A) {
        const s = A.ship;
        const K = this.ctx.keyLabel ? this.ctx.keyLabel() : 'H', up = this.ctx.dim() === 'earth' ? '  ·  fly straight up to reach space' : '';
        if (A.piloting) { const v = s.vel.length(); txt = `🛸 ${s.name}   ${v.toFixed(0)} m/s${up}\n${K === 'H' ? 'W/S thrust · mouse steer · Space/Shift up/down · R boost · ' : ''}${K} — get up`; }
        else { const n = this.nearCell(A); txt = n === 'P' && !(A.leftSeatT && performance.now() - A.leftSeatT < 4000) ? `${K} — ${s.ghost ? (s.netPilot ? `${this.nameOf(s.owner)} is flying` : s.yielded ? 'ask for the helm' : 'sit in the pilot seat') : s.yielded ? 'take the helm' : 'sit in the pilot seat'}` : `${K} — leave the ship`; }
        if (s.ghost && s.netPilot) txt = `🛸 ${s.name} — ${this.nameOf(s.owner)} is flying\n${txt}`;
      } else { const s = this.boardable(), K = this.ctx.keyLabel ? this.ctx.keyLabel() : 'H'; if (s) txt = this.ctx.dim() === 'space' ? `${K} — board the ${s.d.name} "${s.name}"` : s.beam.visible ? `${K} — get beamed up` : `${K} — board the ${s.d.name}`; }
    }
    if (txt !== this.tipText) { this.tipText = txt; this.tipEl.textContent = txt; this.tipEl.style.display = txt ? '' : 'none'; }
    this.tipEl.style.pointerEvents = txt && this.ctx.keyLabel && this.ctx.keyLabel() === 'Tap here' ? 'auto' : 'none';
  }
  // Where to put the player if the game is saved while aboard (so you don't load in mid-air).
  safeSpot(world) {
    if (!this.at) return null;
    const p = this.ctx.player(); const g = this.groundAt(world, p.pos.x, p.pos.z);
    return g > 0 ? { x: p.pos.x, y: g + 0.1, z: p.pos.z } : null;
  }
}
