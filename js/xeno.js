// Wild aliens: every world beyond Earth has its own species, each with its own look, habits and way of
// attacking. They live only here (not in the MobManager): main.js routes hits on them through powerCtx
// (m.xeno), the way it does for UFO crews. Models are jointed and animated (see BUILD and ANIM).
import * as THREE from '../vendor/three.module.min.js';
import { B } from './blocks.js';
import { IT } from './items.js';
import { PLANETS, POOL_Y, emberPool } from './space.js';

// n: how many live around you; drops: [id, count, chance].
export const SPECIES = {
  moon: { name: 'Dusthopper', n: 7, hp: 10, w: 0.9, h: 1.1, about: 'One-eyed hoppers that bound about in huge low-gravity arcs. Get too close (or hit one) and it body-slams you.', drops: [[IT.MOON_CHEESE, 1, 0.5], [B.CRYSTAL, 1, 0.25]] },
  rubra: { name: 'Rustback', n: 6, hp: 16, w: 1.1, h: 0.8, about: 'Six-legged crawlers that hide under the sand with only the tail tip showing, then burst out and sting. The venom keeps hurting for a few seconds.', drops: [[IT.IRON_INGOT, 1, 0.6], [B.GOLD_ORE, 1, 0.15]] },
  amora: { name: 'Bloomjelly', n: 8, hp: 8, w: 0.9, h: 1.3, about: 'Gentle floating flowers that drift after you, humming. Hit one and it bursts with pollen that blasts you away, and the rest flee.', drops: [[B.FLOWER_RED, 2, 0.8], [IT.SPACE_SNACK, 1, 0.3]] },
  rick: { name: 'Scrapmite', n: 0, /* gone: players found them more annoying than fun */ hp: 6, w: 0.6, h: 0.7, about: 'Little junk robots that zip about in gangs, circle you, and zap you with sparks from a few blocks away.', drops: [[IT.IRON_INGOT, 1, 0.5], [IT.ROCKET_FUEL, 1, 0.25]] },
  glacia: { name: 'Glimmerhorn', n: 5, hp: 18, w: 0.8, h: 2.8, about: 'Tall crystal stalkers on three stilt legs. They keep their distance and fire ice shards that slow you down. Rush them.', drops: [[B.PACKED_ICE, 2, 0.8], [IT.DIAMOND, 1, 0.2]] },
  verdant: { name: 'Lurkcap', n: 7, hp: 14, w: 1.1, h: 1.5, about: 'Look exactly like a big mushroom until you walk past. Then they stand up on stubby legs and spit clouds of stinging spores.', drops: [[B.MUSHROOM_RED, 2, 0.8], [B.GLOW, 1, 0.3]] },
  ember: { name: 'Magmaw', n: 6, hp: 20, w: 1.0, h: 0.9, about: 'Salamanders that swim in the magma pools, rear up and lob fireballs. Bite back hard up close.', drops: [[IT.COAL, 2, 0.8], [IT.GOLD_INGOT, 1, 0.3]] },
  kessa: { name: 'Anunnaki', n: 4, hp: 40, w: 1.0, h: 3.0, build: [0.95, 1.08, 1.0, 1.15],
    about: 'From real Sumerian and Akkadian myth: the Anunnaki were the great gods, children of An, the sky. In the Atrahasis story the lesser gods (the Igigi) grew tired of digging the rivers and canals and rebelled, so humans were made from clay mixed with a god\'s blood to take over the work. The Anunnaki also sat as judges who "decree fates". (The idea that they were spacemen from a planet called Nibiru who came to mine gold comes from a 1976 book, not from the tablets.) Here they hold council among the dunes, wearing horned crowns and flounced wool robes, with the rod-and-ring in hand. Leave them be and they only watch. Strike one and the whole council turns on you: a ring of gold marks the ground under you, then the sky strikes it. Keep moving.',
    meet: 'Anunnaki: the great gods of Sumerian myth. The horned crown is how Mesopotamian art shows a god. Leave them in peace.',
    drops: [[IT.GOLD_INGOT, 2, 0.9], [B.GOLD_BLOCK, 1, 0.15]] },
  tumble: { name: 'Tumblebug', n: 6, hp: 14, w: 1.0, h: 0.9, build: [0.8, 1.25, 0.8, 1.25],
    about: 'Frost-crusted pill bugs the size of a sheep. They sit curled up among the boulders looking exactly like rocks, graze frost off the stones, and bowl themselves at anything that comes close. Sidestep and let one hit a wall: it is dazed for a moment and takes double damage. Curled up, its armour halves your hits.',
    drops: [[B.PACKED_ICE, 1, 0.6], [IT.IRON_INGOT, 1, 0.4]] },
  halo: { name: 'Nordic', n: 4, hp: 30, w: 0.7, h: 2.2, build: [0.97, 1.07, 0.92, 1.0],
    about: 'From modern UFO stories, not ancient myth: in the 1950s, people who called themselves "contactees" described tall, fair-haired, blue-eyed visitors in close-fitting one-piece suits. In the stories they came from Venus, later from the Pleiades star cluster, spoke mind to mind and warned people about atomic weapons. Nobody has ever shown they exist. Here they keep watch on the ring in pairs. Stay near them and they mend your wounds. They never strike back: hit one and it throws up a shield, vanishes in a flash and lifts you off your feet with a thought.',
    meet: 'Nordics: tall, fair-haired visitors from 1950s UFO stories, said to come from the Pleiades. Stay close and they heal you.',
    drops: [[B.CRYSTAL, 2, 0.8], [IT.DIAMOND, 1, 0.25]] },
  velorum: { name: 'Skyray', n: 6, hp: 12, w: 2.2, h: 0.5, about: 'Manta-winged gliders that circle high over the islands and dive at you. Step aside at the last moment.', drops: [[B.CRYSTAL, 1, 0.5], [IT.STRING, 2, 0.5]] },
};

// What they say. Nordic lines echo the themes of 1950s contactee stories; Anunnaki lines the Mesopotamian myths.
const NORDIC_LINES = [
  'A calm voice in your head: "We come from the Pleiades, the Seven Sisters. We only watch."',
  'A calm voice in your head: "Your people learned to split the atom. Be careful with that fire."',
  'A calm voice in your head: "Look after your own world, traveller. It is rarer than you think."',
  'A calm voice in your head: "Rest here a while. We will mend you."',
];
const ANUNNAKI_LINES = [
  'The Anunnaki looks down at you. In the old stories, people were made to take over the gods\' hard work.',
  'It points at the ground, then at you. The digging, it seems, is your job.',
  'Its eyes are white shell and blue lapis, like the inlaid eyes of statues from Sumerian temples.',
];
const DECREE_LINES = ['The Anunnaki decree your fate! Move off the golden ring!', 'The council fixes its gaze on you. Gold light gathers at your feet. Move!'];

// ---------- building blocks for the models ----------
// Parts are boxes, balls, cylinders and cones. Each joint's parts are merged into one mesh per look (plain,
// glowing, see-through), so a detailed creature still costs only a handful of draw calls. Parts that animate on
// their own are { solo: true } and stay separate meshes.
const GEO = new THREE.BoxGeometry(1, 1, 1), MATS = new Map();
const SHAPES = { box: GEO.toNonIndexed(), sph: new THREE.SphereGeometry(0.5, 10, 7).toNonIndexed(), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 8).toNonIndexed(), cone: new THREE.ConeGeometry(0.5, 1, 8).toNonIndexed() };
function mat(c, e = 0, op = 1) {
  const k = c + '|' + e + '|' + op;
  if (!MATS.has(k)) MATS.set(k, new THREE.MeshLambertMaterial({ color: c, emissive: e ? c : 0x000000, emissiveIntensity: e, transparent: op < 1, opacity: op, depthWrite: op >= 1 }));
  return MATS.get(k);
}
function glowMat(c) { const k = 'glow|' + c; if (!MATS.has(k)) MATS.set(k, new THREE.MeshBasicMaterial({ color: c })); return MATS.get(k); }
// Small pixel textures (32x32, near white so the part's colour shows through), drawn once on first use.
const TEX = {}, TEXDRAW = {
  wool(px) { // kaunakes: the tufted, flounced wool of Sumerian robes, rows of hanging locks
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const r = y % 8, col = (x + (Math.floor(y / 8) % 2) * 2) % 4; px(x, y, 0.8 + (col === 0 ? -0.22 : 0) + (r > 5 ? -0.18 : r < 2 ? 0.12 : 0) + Math.random() * 0.06); }
  },
  beard(px) { // rows of tight ringlets
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const cx = (x % 6) - 2.5 + (Math.floor(y / 5) % 2) * 3, cy = (y % 5) - 2; const d = Math.hypot(((cx % 6) + 6) % 6 - 2.5, cy); px(x, y, d < 1.6 ? 1 : d < 2.4 ? 0.55 : 0.7); }
  },
  gold(px) { // beaten gold with engraved bands and highlights
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) px(x, y, (y % 8 === 0 ? 0.62 : 0.9) + ((x + y) % 11 === 0 ? 0.1 : 0) + Math.random() * 0.08);
  },
  skin(px) { for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) px(x, y, 0.93 + Math.random() * 0.07); },
  suit(px) { // a smooth one-piece suit: soft vertical sheen and fine seams
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) px(x, y, 0.84 + Math.sin(x / 32 * Math.PI * 2) * 0.08 + (x % 16 === 0 ? -0.18 : 0) + (y % 16 === 8 && x % 2 ? -0.05 : 0) + Math.random() * 0.03);
  },
  hair(px) { // long, fine strands
    const off = Array.from({ length: 32 }, () => Math.random()); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) px(x, y, 0.72 + off[x] * 0.24 + Math.sin((y + off[x] * 9) / 3) * 0.04);
  },
  chitin(px) { // pitted, mottled armour plate with growth lines
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const n = Math.random(); px(x, y, (y % 10 === 0 ? 0.6 : 0.82) + (n > 0.93 ? -0.3 : n < 0.05 ? 0.15 : 0) + Math.sin(x * 0.7 + y * 0.3) * 0.04); }
  },
};
function tex(name) {
  if (TEX[name]) return TEX[name];
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; const c2 = cv.getContext('2d'), im = c2.createImageData(32, 32);
  TEXDRAW[name]((x, y, v) => { const i = (y * 32 + x) * 4, b = Math.max(0, Math.min(255, v * 255)); im.data[i] = im.data[i + 1] = im.data[i + 2] = b; im.data[i + 3] = 255; });
  c2.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
  return (TEX[name] = t);
}
const KMATS = new Map();
function kindMat(kind) {
  if (!KMATS.has(kind)) KMATS.set(kind, kind === 'g' ? new THREE.MeshBasicMaterial({ vertexColors: true })
    : kind[0] === 'x' ? new THREE.MeshLambertMaterial({ vertexColors: true, map: tex(kind.slice(1)) })
    : kind === 'p' ? new THREE.MeshLambertMaterial({ vertexColors: true })
    : new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: +kind.slice(1), depthWrite: false }));
  return KMATS.get(kind);
}
function box(par, w, h, d, c, x, y, z, o = {}) {
  const g = o.g || 'box';
  if (o.solo) {
    const m = new THREE.Mesh(SHAPES[g], o.e ? glowMat(c) : mat(c, 0, o.op || 1)); m.scale.set(w, h, d); m.position.set(x, y, z);
    m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); par.add(m); return m;
  }
  (par.userData.parts || (par.userData.parts = [])).push({ g, w, h, d, c, x, y, z, rx: o.rx || 0, ry: o.ry || 0, rz: o.rz || 0, kind: o.e ? 'g' : o.op ? 't' + o.op : o.tx ? 'x' + o.tx : 'p' });
  return null;
}
const ball = (par, w, h, d, c, x, y, z, o = {}) => box(par, w, h, d, c, x, y, z, { ...o, g: 'sph' });
function piv(par, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); return g; }
const _M = new THREE.Matrix4(), _N = new THREE.Matrix3(), _Q = new THREE.Quaternion(), _E = new THREE.Euler(), _S = new THREE.Vector3(), _V = new THREE.Vector3(), _C = new THREE.Color();
function bake(root) {
  const nodes = []; root.traverse(o => { if (o.userData.parts) nodes.push(o); });
  for (const node of nodes) {
    const by = {}; for (const p of node.userData.parts) (by[p.kind] || (by[p.kind] = [])).push(p);
    for (const [kind, parts] of Object.entries(by)) {
      let n = 0; for (const p of parts) n += SHAPES[p.g].attributes.position.count;
      const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = kind[0] === 'x' ? new Float32Array(n * 2) : null; let o = 0;
      for (const p of parts) {
        if (uv) { const gu = SHAPES[p.g].attributes.uv, k = Math.max(p.w, p.h, p.d) * 2.5; for (let i = 0; i < gu.count; i++) { uv[(o + i) * 2] = gu.getX(i) * k; uv[(o + i) * 2 + 1] = gu.getY(i) * k; } }
        const G = SHAPES[p.g], gp = G.attributes.position, gn = G.attributes.normal;
        _M.compose(_V.set(p.x, p.y, p.z), _Q.setFromEuler(_E.set(p.rx, p.ry, p.rz)), _S.set(p.w, p.h, p.d)); _N.getNormalMatrix(_M); _C.setHex(p.c);
        for (let i = 0; i < gp.count; i++, o++) {
          _V.fromBufferAttribute(gp, i).applyMatrix4(_M); pos[o * 3] = _V.x; pos[o * 3 + 1] = _V.y; pos[o * 3 + 2] = _V.z;
          _V.fromBufferAttribute(gn, i).applyMatrix3(_N).normalize(); nor[o * 3] = _V.x; nor[o * 3 + 1] = _V.y; nor[o * 3 + 2] = _V.z;
          col[o * 3] = _C.r; col[o * 3 + 1] = _C.g; col[o * 3 + 2] = _C.b;
        }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.userData.baked = true; node.add(new THREE.Mesh(geo, kindMat(kind)));
    }
    delete node.userData.parts;
  }
}
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const ease = t => t * t * (3 - 2 * t);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const PI = Math.PI;

// ---------- the models (all face +z, feet at y=0). P.lids are eyelids: the tick blinks them. ----------
const BUILD = {
  moon(g, P) { // Dusthopper: a pitted grey dumpling with one huge teal eye, frog legs with long flat feet, little hands, two glowing feelers
    const SK = 0x9a9aa4, DK = 0x74747e, LT = 0xc8c8d0;
    P.body = piv(g, 0, 0.64, 0);
    ball(P.body, 0.92, 0.8, 0.86, SK, 0, 0, 0); ball(P.body, 0.6, 0.48, 0.3, LT, 0, -0.14, 0.3);
    for (const [x, y, z, s] of [[0.22, 0.36, -0.1, 0.16], [-0.26, 0.28, 0.05, 0.12], [0.05, 0.38, -0.28, 0.1], [-0.36, 0.05, -0.22, 0.14], [0.38, -0.05, -0.15, 0.1]]) ball(P.body, s, 0.06, s, DK, x, y, z);
    ball(P.body, 0.5, 0.5, 0.2, 0xf4f4ee, 0, 0.1, 0.36);
    P.eye = piv(P.body, 0, 0.1, 0.45); ball(P.eye, 0.27, 0.27, 0.06, 0x3ad0b8, 0, 0, 0, { e: 1 }); ball(P.eye, 0.13, 0.13, 0.05, 0x080810, 0, 0, 0.025); box(P.eye, 0.05, 0.05, 0.02, 0xffffff, 0.05, 0.05, 0.055);
    P.lids = [piv(P.body, 0, 0.36, 0.37)]; ball(P.lids[0], 0.54, 0.52, 0.24, SK, 0, -0.26, 0.01);
    box(P.body, 0.56, 0.07, 0.12, DK, 0, 0.38, 0.38, { rx: 0.2 }); box(P.body, 0.2, 0.04, 0.04, 0x302830, 0, -0.2, 0.44);
    for (const s of [-1, 1]) ball(P.body, 0.12, 0.08, 0.06, 0xb0a0b8, s * 0.3, -0.12, 0.38);
    P.feelers = [];
    for (const s of [-1, 1]) {
      const f = piv(P.body, s * 0.16, 0.36, -0.05); f.rotation.z = -s * 0.35; box(f, 0.05, 0.36, 0.05, DK, 0, 0.18, 0);
      const f2 = piv(f, 0, 0.34, 0); box(f2, 0.04, 0.26, 0.04, DK, 0, 0.13, 0); ball(f2, 0.13, 0.13, 0.13, 0x9affe0, 0, 0.3, 0, { e: 1 }); P.feelers.push([f, f2]);
    }
    P.arms = [];
    for (const s of [-1, 1]) { const a = piv(P.body, s * 0.42, -0.06, 0.18); box(a, 0.1, 0.26, 0.1, SK, 0, -0.11, 0); for (const k of [-1, 0, 1]) box(a, 0.035, 0.08, 0.035, DK, k * 0.035, -0.27, 0.02); P.arms.push(a); }
    P.legs = [];
    for (const s of [-1, 1]) {
      const hip = piv(g, s * 0.3, 0.44, -0.08); box(hip, 0.28, 0.36, 0.32, SK, 0, -0.12, 0);
      const knee = piv(hip, 0, -0.27, 0.05); box(knee, 0.17, 0.22, 0.17, DK, 0, -0.08, 0); box(knee, 0.3, 0.08, 0.5, DK, 0, -0.16, 0.12);
      for (const k of [-1, 0, 1]) box(knee, 0.07, 0.06, 0.12, LT, k * 0.1, -0.17, 0.4);
      P.legs.push([hip, knee]);
    }
  },
  rubra(g, P) { // Rustback: a plated crawler with four glowing eyes, mandibles, whip feelers, six jointed legs and a barbed curling tail
    const SH = 0x9a4420, SH2 = 0x8a3a1a, HI = 0xc06030, DK = 0x3a1608, LG = 0x5a2410;
    P.body = piv(g, 0, 0.42, 0);
    ball(P.body, 0.56, 0.3, 0.42, SH2, 0, 0, 0.5); box(P.body, 0.44, 0.08, 0.28, HI, 0, 0.13, 0.46);
    for (const [x, y, s] of [[-0.09, 0.1, 0.1], [0.09, 0.1, 0.1], [-0.2, 0.05, 0.06], [0.2, 0.05, 0.06]]) ball(P.body, s, s, s, 0xffd040, x, y, 0.69, { e: 1 });
    P.mand = []; P.feel = [];
    for (const s of [-1, 1]) {
      const md = piv(P.body, s * 0.13, -0.07, 0.66); box(md, 0.07, 0.07, 0.24, DK, 0, 0, 0.1, { ry: -s * 0.3 }); box(md, 0.06, 0.06, 0.12, DK, -s * 0.07, 0, 0.22, { ry: -s * 1.1 }); md.side = s; P.mand.push(md);
      const f = piv(P.body, s * 0.16, 0.12, 0.64); f.rotation.set(-0.5, s * 0.5, 0); box(f, 0.03, 0.03, 0.6, LG, 0, 0, 0.3); ball(f, 0.06, 0.06, 0.06, 0xffb020, 0, 0, 0.6, { e: 1 }); f.side = s; P.feel.push(f);
    }
    for (const [z, w, hh] of [[0.12, 0.84, 0.38], [-0.26, 0.8, 0.36], [-0.6, 0.66, 0.3]]) {
      ball(P.body, w, hh, 0.46, SH, 0, 0.02, z); box(P.body, w * 0.7, 0.07, 0.32, HI, 0, hh * 0.48, z);
      box(P.body, 0.06, 0.18, 0.06, DK, 0, hh * 0.5 + 0.08, z, { rx: -0.4 });
      for (const s of [-1, 1]) box(P.body, 0.05, 0.12, 0.05, DK, s * w * 0.36, hh * 0.42, z, { rz: -s * 0.6 });
    }
    P.legs = [];
    [0.3, -0.06, -0.4].forEach((z, row) => [-1, 1].forEach(s => {
      const hip = piv(P.body, s * 0.36, -0.02, z), base = s * (row - 1) * 0.35; hip.rotation.y = base;
      box(hip, 0.36, 0.09, 0.09, LG, s * 0.16, 0.07, 0, { rz: s * 0.4 });
      const kn = piv(hip, s * 0.33, 0.14, 0); ball(kn, 0.1, 0.1, 0.1, SH, 0, 0, 0); box(kn, 0.07, 0.58, 0.07, LG, s * 0.075, -0.28, 0, { rz: s * 0.26 }); box(kn, 0.05, 0.1, 0.05, DK, s * 0.15, -0.55, 0);
      P.legs.push({ hip, base, s, tri: (row + (s > 0 ? 1 : 0)) % 2 });
    }));
    P.tail = []; let par = piv(P.body, 0, 0.1, -0.82);
    for (let i = 0; i < 5; i++) {
      ball(par, 0.26 - i * 0.03, 0.22 - i * 0.02, 0.3, i % 2 ? SH : SH2, 0, 0, -0.12); box(par, 0.05, 0.12, 0.05, DK, 0, 0.12 - i * 0.01, -0.12, { rx: -0.5 });
      par.rotation.x = 0.55; P.tail.push(par); par = piv(par, 0, 0, -0.26);
    }
    P.sting = piv(par, 0, 0, -0.04); ball(P.sting, 0.2, 0.2, 0.26, 0xffb020, 0, 0, -0.1, { e: 1 }); box(P.sting, 0.07, 0.22, 0.07, 0xfff0c0, 0, 0, -0.3, { g: 'cone', rx: -PI / 2 });
  },
  amora(g, P) { // Bloomjelly: a see-through bell with a sleepy face and a beating glowing heart, two rings of petals, pollen lights, trailing tendrils
    P.body = piv(g, 0, 0.95, 0);
    P.bell = piv(P.body, 0, 0, 0);
    ball(P.bell, 0.76, 0.58, 0.76, 0xffa8dc, 0, 0.12, 0, { op: 0.55 }); ball(P.bell, 0.5, 0.3, 0.5, 0xffd0ea, 0, 0.32, 0, { op: 0.55 });
    P.lids = [];
    for (const s of [-1, 1]) {
      ball(P.bell, 0.1, 0.12, 0.06, 0x3a1030, s * 0.13, 0.14, 0.35); ball(P.bell, 0.03, 0.03, 0.02, 0xffffff, s * 0.13 + 0.02, 0.17, 0.38); ball(P.bell, 0.1, 0.05, 0.04, 0xff6ab0, s * 0.22, 0.04, 0.33);
      const l = piv(P.bell, s * 0.13, 0.21, 0.36); ball(l, 0.12, 0.14, 0.07, 0xffb8e2, 0, -0.07, 0); P.lids.push(l);
    }
    box(P.bell, 0.08, 0.03, 0.03, 0x3a1030, 0, 0.02, 0.37);
    P.core = piv(P.body, 0, 0.08, 0);
    for (const s of [-1, 1]) ball(P.core, 0.14, 0.14, 0.12, 0xff3a98, s * 0.055, 0.04, 0, { e: 1 });
    box(P.core, 0.13, 0.13, 0.1, 0xff3a98, 0, -0.03, 0, { e: 1, rz: PI / 4 });
    P.petals = [];
    for (const [n, r, y, len, c1, c2, off, base] of [[6, 0.3, 0.3, 0.46, 0xff7ac8, 0xffe0f0, 0, -0.35], [5, 0.17, 0.42, 0.32, 0xffd0ea, 0xff9ad8, 0.6, -0.95]]) for (let i = 0; i < n; i++) {
      const a = i / n * PI * 2 + off, p = piv(n === 6 ? P.body : P.inner || (P.inner = piv(P.body, 0, 0, 0)), Math.sin(a) * r, y, Math.cos(a) * r); p.rotation.y = a;
      const q = n === 6 ? piv(p, 0, 0, 0) : p; if (n !== 6) q.rotation.x = base; box(q, len * 0.7, 0.05, len, c1, 0, 0, len / 2); box(q, len * 0.45, 0.06, len * 0.4, c2, 0, 0.01, len * 0.85); box(q, 0.03, 0.065, len * 0.8, 0xffffff, 0, 0.012, len * 0.45);
      if (n === 6) { q.base = base; P.petals.push(q); }
    }
    P.orbit = piv(P.body, 0, 0.15, 0);
    for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2; ball(P.orbit, 0.08, 0.08, 0.08, i % 2 ? 0xfff0a0 : 0xffc0f0, Math.cos(a) * 0.62, (i % 2) * 0.14 - 0.07, Math.sin(a) * 0.62, { e: 1 }); }
    P.tend = [];
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * PI * 2 + 0.3, chain = []; let par = piv(P.body, Math.sin(a) * 0.22, -0.14, Math.cos(a) * 0.22);
      for (let k = 0; k < 2; k++) { const L = 0.34 - k * 0.06; box(par, 0.045 - k * 0.01, L, 0.045 - k * 0.01, 0xffc0e8, 0, -L / 2, 0); chain.push(par); if (k < 1) par = piv(par, 0, -L, 0); else ball(par, 0.08, 0.08, 0.08, 0xffe0f4, 0, -L, 0); }
      P.tend.push(chain);
    }
  },
  rick(g, P) { // Scrapmite: a junk robot on twin treads, patched panels and a warning stripe, a periscope head with a red lens and shutter, pincer arms, exhaust, sparking antenna
    const MT = 0x7a7a80, DK = 0x2a2a2e, ST = 0x5a5a60;
    P.wheels = [];
    for (const s of [-1, 1]) {
      const tr = piv(g, s * 0.25, 0.13, 0); box(tr, 0.14, 0.24, 0.62, 0x26262a, 0, 0, 0); box(tr, 0.15, 0.05, 0.5, 0x3a3a40, 0, 0.13, 0);
      for (let k = 0; k < 6; k++) box(tr, 0.16, 0.03, 0.04, 0x1a1a1c, 0, -0.125, -0.25 + k * 0.1);
      for (const z of [-0.21, 0, 0.21]) { const w = piv(tr, s * 0.05, 0, z); box(w, 0.17, 0.04, 0.17, 0x9a9aa0, 0, 0, 0, { g: 'cyl', rz: PI / 2 }); box(w, 0.05, 0.03, 0.14, 0x5a5a60, 0, 0, 0); P.wheels.push(w); }
    }
    P.body = piv(g, 0, 0.37, 0);
    box(P.body, 0.46, 0.26, 0.5, MT, 0, 0.05, 0); box(P.body, 0.22, 0.16, 0.04, 0xa8582a, -0.1, 0.07, -0.26); box(P.body, 0.04, 0.18, 0.2, 0x5a6a5a, 0.24, 0.05, 0.08);
    for (let i = 0; i < 5; i++) box(P.body, 0.07, 0.05, 0.02, i % 2 ? 0xffd020 : 0x202020, -0.14 + i * 0.07, -0.05, 0.255, { rz: 0.5 });
    for (const [x, y] of [[-0.19, 0.15], [0.19, 0.15], [-0.19, -0.05], [0.19, -0.05]]) box(P.body, 0.03, 0.03, 0.02, 0x404048, x, y, 0.255);
    box(P.body, 0.07, 0.24, 0.07, 0x4a4a50, 0.14, 0.26, -0.2, { g: 'cyl' }); box(P.body, 0.09, 0.03, 0.09, 0x2a2a2e, 0.14, 0.38, -0.2, { g: 'cyl' });
    P.exhaust = piv(P.body, 0.14, 0.42, -0.2);
    P.neck = piv(P.body, 0, 0.18, 0.04); box(P.neck, 0.08, 0.2, 0.08, ST, 0, 0.1, 0, { g: 'cyl' }); box(P.neck, 0.12, 0.04, 0.12, DK, 0, 0.02, 0, { g: 'cyl' });
    P.head = piv(P.neck, 0, 0.2, 0);
    box(P.head, 0.34, 0.22, 0.26, 0x8a8a90, 0, 0.06, 0); box(P.head, 0.36, 0.05, 0.28, 0xa8582a, 0, 0.19, 0, { rz: 0.06 });
    box(P.head, 0.21, 0.08, 0.21, DK, 0, 0.05, 0.14, { g: 'cyl', rx: PI / 2 }); box(P.head, 0.05, 0.05, 0.02, 0x200000, 0, 0.05, 0.19);
    P.lens = box(P.head, 0.13, 0.04, 0.13, 0xff3020, 0, 0.05, 0.18, { g: 'cyl', rx: PI / 2, solo: true, e: 1 });
    box(P.head, 0.04, 0.04, 0.04, 0x60ff60, -0.15, 0.13, 0.1, { e: 1 }); box(P.head, 0.06, 0.1, 0.06, ST, 0.18, 0.04, 0);
    P.lids = [piv(P.head, 0, 0.165, 0.2)]; box(P.lids[0], 0.22, 0.13, 0.025, ST, 0, -0.065, 0);
    P.ant = piv(P.head, 0.1, 0.2, -0.06); box(P.ant, 0.025, 0.3, 0.025, 0x9a9aa0, 0, 0.15, 0); box(P.ant, 0.08, 0.02, 0.02, 0x9a9aa0, 0, 0.22, 0);
    P.spark = box(P.ant, 0.08, 0.08, 0.08, 0x80d8ff, 0, 0.32, 0, { e: 1, solo: true, g: 'sph' });
    P.arms = [];
    for (const s of [-1, 1]) {
      const sh = piv(P.body, s * 0.27, 0.08, 0.06); ball(sh, 0.09, 0.09, 0.09, DK, 0, 0, 0); box(sh, 0.06, 0.06, 0.2, ST, 0, 0, 0.1);
      const el = piv(sh, 0, 0, 0.2); box(el, 0.05, 0.05, 0.18, 0x6a6a70, 0, 0, 0.09);
      const c1 = piv(el, 0, 0.02, 0.18), c2 = piv(el, 0, -0.02, 0.18);
      box(c1, 0.035, 0.03, 0.11, 0x9a9aa0, 0, 0, 0.05, { rx: 0.2 }); box(c2, 0.035, 0.03, 0.11, 0x9a9aa0, 0, 0, 0.05, { rx: -0.2 });
      P.arms.push({ sh, el, c1, c2, s });
    }
  },
  glacia(g, P) { // Glimmerhorn: a cut-gem body on three knee-jointed stilt legs, icicles beneath, a long neck, a crested head with slit eyes and one glowing horn
    const LEG = 0x8ab8d8, PALE = 0xd8f4ff;
    P.body = piv(g, 0, 2.0, 0);
    box(P.body, 0.56, 0.56, 0.56, 0xbfe8ff, 0, 0, 0, { op: 0.7, rx: PI / 4, rz: PI / 4 }); box(P.body, 0.4, 0.4, 0.4, 0x9ad8ff, 0, -0.04, 0, { op: 0.5, ry: PI / 4 });
    P.core = box(P.body, 0.22, 0.22, 0.22, 0x5ac8ff, 0, 0, 0, { e: 1, solo: true, g: 'sph' });
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; box(P.body, 0.07, 0.18 + (i % 3) * 0.1, 0.07, PALE, Math.sin(a) * 0.2, -0.42 - (i % 3) * 0.05, Math.cos(a) * 0.2, { g: 'cone', rx: PI }); }
    P.legs = [];
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * PI * 2 + PI / 3, L = piv(P.body, Math.sin(a) * 0.22, -0.3, Math.cos(a) * 0.22); L.rotation.y = a;
      const th = piv(L, 0, 0, 0); ball(th, 0.14, 0.14, 0.14, 0x9ae8ff, 0, 0, 0, { e: 1 }); box(th, 0.1, 0.94, 0.1, LEG, 0, -0.42, 0.17, { rx: 0.38 });
      const kn = piv(th, 0, -0.85, 0.34); ball(kn, 0.13, 0.13, 0.13, 0x9ae8ff, 0, 0, 0, { e: 1 }); box(kn, 0.08, 0.78, 0.08, 0xa8d0f0, 0, -0.39, 0); box(kn, 0.13, 0.16, 0.13, 0xcff4ff, 0, -0.82, 0, { g: 'cone', rx: PI });
      P.legs.push({ th, kn });
    }
    P.neck = piv(P.body, 0, 0.3, 0.1); box(P.neck, 0.12, 0.38, 0.12, LEG, 0, 0.17, 0.05, { rx: 0.25 });
    P.head = piv(P.neck, 0, 0.34, 0.1);
    box(P.head, 0.32, 0.24, 0.46, PALE, 0, 0, 0.06); box(P.head, 0.22, 0.14, 0.2, 0xc0e4f8, 0, -0.04, 0.36); box(P.head, 0.18, 0.04, 0.16, 0x2a5aa0, 0, -0.1, 0.36);
    P.lids = [];
    for (const s of [-1, 1]) { box(P.head, 0.04, 0.05, 0.14, 0x40b0ff, s * 0.165, 0.04, 0.18, { e: 1 }); const l = piv(P.head, s * 0.17, 0.075, 0.18); box(l, 0.03, 0.06, 0.15, PALE, 0, -0.03, 0); P.lids.push(l); }
    P.crest = piv(P.head, 0, 0.12, -0.02);
    for (let k = 0; k < 3; k++) box(P.crest, 0.04, 0.32 - k * 0.06, 0.18, 0xbff0ff, 0, 0.14, -0.06 - k * 0.13, { rx: -0.55, op: 0.8 });
    P.hornBase = piv(P.head, 0, 0.1, 0.3); P.hornBase.rotation.x = -0.35;
    box(P.hornBase, 0.12, 0.6, 0.12, 0x9ae8ff, 0, 0, 0.3, { g: 'cone', rx: PI / 2 });
    P.horn = box(P.hornBase, 0.12, 0.12, 0.12, 0xcff8ff, 0, 0, 0.62, { e: 1, solo: true, g: 'sph' });
    P.shards = piv(P.body, 0, 0, 0);
    for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; box(P.shards, 0.08, 0.22, 0.08, 0xcff4ff, Math.sin(a) * 0.64, 0.12 * (i % 2), Math.cos(a) * 0.64, { e: 1, rx: PI / 4, ry: PI / 4 }); }
  },
  verdant(g, P) { // Lurkcap: a warty mushroom with glowing gills... which has eye stalks, a toothy mouth, root arms and stubby rooty legs tucked away
    const ST = 0xeee0c0, RT = 0xd8c8a0, RT2 = 0xb8a880;
    P.legs = [];
    for (const s of [-1, 1]) { const l = piv(g, s * 0.2, 0.36, 0); box(l, 0.17, 0.36, 0.17, RT, 0, -0.17, 0, { g: 'cyl' }); for (const k of [-1, 0, 1]) box(l, 0.06, 0.06, 0.18, RT2, k * 0.07, -0.33, 0.08, { ry: k * 0.4 }); l.side = s; P.legs.push(l); }
    P.body = piv(g, 0, 0.3, 0);
    box(P.body, 0.46, 0.72, 0.46, ST, 0, 0.36, 0, { g: 'cyl' }); box(P.body, 0.62, 0.05, 0.62, 0xf8f0d8, 0, 0.52, 0, { g: 'cyl' }); box(P.body, 0.56, 0.08, 0.56, 0xf0e4c8, 0, 0.47, 0, { g: 'cyl' });
    box(P.body, 0.26, 0.13, 0.03, 0x301010, 0, 0.27, 0.225);
    for (let k = 0; k < 4; k++) box(P.body, 0.035, 0.05, 0.02, 0xfff8e0, -0.08 + k * 0.055, 0.31, 0.24);
    P.jaw = piv(P.body, 0, 0.21, 0.22); box(P.jaw, 0.28, 0.06, 0.05, 0xe0d0b0, 0, 0, 0); for (let k = 0; k < 3; k++) box(P.jaw, 0.035, 0.05, 0.02, 0xfff8e0, -0.06 + k * 0.06, 0.04, 0.01);
    P.cap = piv(P.body, 0, 0.8, 0);
    ball(P.cap, 1.2, 0.62, 1.2, 0xd83a2a, 0, 0.08, 0); box(P.cap, 0.94, 0.04, 0.94, 0xf0d8a0, 0, -0.12, 0, { g: 'cyl' });
    for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; box(P.cap, 0.02, 0.06, 0.36, 0xffe080, Math.sin(a) * 0.26, -0.15, Math.cos(a) * 0.26, { ry: a, e: 1 }); }
    for (const [a, el, s] of [[0.3, 0.9, 0.18], [2.1, 0.7, 0.15], [3.6, 1.0, 0.16], [4.9, 0.6, 0.14], [1.2, 0.35, 0.12], [5.6, 0.3, 0.13], [2.9, 0.3, 0.12]]) ball(P.cap, s, 0.07, s, 0xfff8f0, Math.sin(a) * Math.cos(el) * 0.58, 0.08 + Math.sin(el) * 0.3, Math.cos(a) * Math.cos(el) * 0.58);
    P.stalks = []; P.lids = [];
    for (const s of [-1, 1]) {
      const st = piv(P.body, s * 0.13, 0.62, 0.16); st.rotation.set(1.25, 0, -s * 0.45); box(st, 0.06, 0.4, 0.06, ST, 0, 0.2, 0, { g: 'cyl' });
      ball(st, 0.15, 0.15, 0.15, 0xffffa0, 0, 0.43, 0, { e: 1 }); ball(st, 0.07, 0.03, 0.06, 0x101010, 0, 0.5, 0.02);
      const l = piv(st, 0, 0.43, -0.08); ball(l, 0.16, 0.16, 0.16, ST, 0, 0, 0.08); P.lids.push(l); st.side = s; P.stalks.push(st);
    }
    P.arms = [];
    for (const s of [-1, 1]) { const a = piv(P.body, s * 0.25, 0.52, 0.02); box(a, 0.08, 0.38, 0.08, RT, 0, -0.17, 0, { rz: s * 0.15 }); for (const k of [-1, 0, 1]) box(a, 0.03, 0.14, 0.03, RT2, s * 0.03 + k * 0.03, -0.4, k * 0.03, { rz: k * 0.35 }); a.side = s; P.arms.push(a); }
  },
  ember(g, P) { // Magmaw: a salamander of cooled rock with glowing cracks and dorsal spines, horned frills, a toothy glowing maw, four splayed legs and a flame-tipped tail
    const SK = 0x3a1a12, SK2 = 0x45201a, DK = 0x2a100a, GL = 0xff7a1a, HN = 0x5a2a1a;
    P.body = piv(g, 0, 0.34, 0);
    P.chest = piv(P.body, 0, 0, 0.2); ball(P.chest, 0.62, 0.36, 0.6, SK2, 0, 0, 0); box(P.chest, 0.38, 0.03, 0.4, 0xff5a10, 0, -0.17, 0, { e: 1 });
    P.hips = piv(P.body, 0, 0, -0.22); ball(P.hips, 0.64, 0.36, 0.6, SK, 0, 0.02, -0.04);
    for (const [seg, zs] of [[P.chest, [0.12, -0.12]], [P.hips, [0.06, -0.18]]]) for (const z of zs) {
      box(seg, 0.06, 0.2, 0.12, GL, 0, 0.22, z, { e: 1, rx: -0.4 });
      for (const s of [-1, 1]) box(seg, 0.18, 0.03, 0.05, GL, s * 0.16, 0.16, z + 0.05, { e: 1, ry: s * 0.6, rz: s * 0.4 });
    }
    P.head = piv(P.chest, 0, 0.05, 0.3);
    box(P.head, 0.56, 0.2, 0.46, SK2, 0, 0.06, 0.22); box(P.head, 0.44, 0.14, 0.22, SK2, 0, 0.04, 0.52); box(P.head, 0.5, 0.06, 0.1, DK, 0, 0.18, 0.32);
    for (const s of [-1, 1]) {
      ball(P.head, 0.11, 0.11, 0.08, 0xffd040, s * 0.19, 0.17, 0.38, { e: 1 }); box(P.head, 0.03, 0.06, 0.02, 0x200800, s * 0.19, 0.17, 0.42);
      for (let k = 0; k < 3; k++) box(P.head, 0.07, 0.28 - k * 0.05, 0.07, HN, s * (0.25 + k * 0.03), 0.12 + k * 0.03, 0.12 - k * 0.12, { g: 'cone', rx: -1.07, rz: -s * 0.5 });
    }
    for (let k = 0; k < 6; k++) box(P.head, 0.035, 0.06, 0.035, 0xfff0d0, -0.18 + k * 0.072, -0.05, 0.6, { g: 'cone', rx: PI });
    P.jaw = piv(P.head, 0, -0.04, 0.06); box(P.jaw, 0.5, 0.1, 0.52, DK, 0, -0.04, 0.27); box(P.jaw, 0.38, 0.03, 0.38, 0xff5a10, 0, 0.02, 0.26, { e: 1 });
    for (let k = 0; k < 5; k++) box(P.jaw, 0.035, 0.06, 0.035, 0xfff0d0, -0.15 + k * 0.075, 0.04, 0.5, { g: 'cone' });
    P.throat = box(P.head, 0.3, 0.1, 0.24, GL, 0, -0.1, 0.14, { e: 1, solo: true });
    P.legs = [];
    for (const [seg, z, front] of [[P.chest, 0.05, 1], [P.hips, -0.06, 0]]) for (const s of [-1, 1]) {
      const hip = piv(seg, s * 0.32, -0.04, z); box(hip, 0.32, 0.12, 0.14, DK, s * 0.15, 0.04, 0, { rz: s * 0.35 });
      const kn = piv(hip, s * 0.3, 0.1, 0); box(kn, 0.1, 0.36, 0.1, DK, s * 0.02, -0.18, 0);
      for (const k of [-1, 0, 1]) box(kn, 0.04, 0.04, 0.14, HN, s * 0.02 + k * 0.05, -0.34, 0.06, { ry: k * 0.4 });
      P.legs.push({ hip, s, ph: (front ? 0 : PI) + (s > 0 ? PI : 0) });
    }
    P.tail = []; let par = piv(P.hips, 0, 0, -0.32);
    for (let i = 0; i < 4; i++) { ball(par, 0.36 - i * 0.07, 0.26 - i * 0.05, 0.44, i === 3 ? GL : SK, 0, 0, -0.18, { e: i === 3 ? 1 : 0 }); if (i < 3) box(par, 0.05, 0.12, 0.08, GL, 0, 0.13 - i * 0.02, -0.18, { e: 1, rx: -0.4 }); P.tail.push(par); par = piv(par, 0, 0, -0.36); }
    box(par, 0.16, 0.32, 0.16, 0xffc040, 0, 0.02, 0.02, { g: 'cone', rx: -PI / 2, e: 1 });
  },
  velorum(g, P) { // Skyray: a manta glider with jointed wings that ripple, curling head lobes, glowing side eyes and gills, a dorsal light stripe and a two-part spined tail
    const C1 = 0x4a3a8a, C2 = 0x8a7ad8, C3 = 0x3a2a6a, W = 0x5a4aa8, GL = 0x9affff;
    P.body = piv(g, 0, 0.25, 0);
    ball(P.body, 0.8, 0.22, 1.2, C1, 0, 0, 0); ball(P.body, 0.5, 0.12, 0.9, C2, 0, 0.08, 0.05);
    for (let k = 0; k < 4; k++) box(P.body, 0.06, 0.03, 0.14, GL, 0, 0.14, 0.3 - k * 0.22, { e: 1 });
    for (const s of [-1, 1]) {
      for (let k = 0; k < 4; k++) box(P.body, 0.12, 0.02, 0.03, GL, s * 0.18, -0.1, 0.26 - k * 0.07, { e: 1 });
      ball(P.body, 0.11, 0.11, 0.11, 0xffe070, s * 0.3, 0.04, 0.42, { e: 1 }); ball(P.body, 0.04, 0.06, 0.04, 0x100820, s * 0.35, 0.04, 0.44);
    }
    P.lobes = [];
    for (const s of [-1, 1]) { const lb = piv(P.body, s * 0.22, 0, 0.55); lb.rotation.y = -s * 0.25; box(lb, 0.1, 0.06, 0.3, C3, 0, 0, 0.14); const tip = piv(lb, 0, 0, 0.28); box(tip, 0.08, 0.05, 0.18, C3, 0, 0, 0.07); P.lobes.push({ lb, tip, s }); }
    P.wings = [];
    for (const s of [-1, 1]) {
      const inner = piv(P.body, s * 0.36, 0, 0.05); box(inner, 0.76, 0.07, 0.95, W, s * 0.36, 0, -0.08); box(inner, 0.6, 0.075, 0.24, C3, s * 0.4, 0, -0.5);
      box(inner, 0.12, 0.08, 0.12, GL, s * 0.3, 0, 0.1, { e: 1 }); box(inner, 0.08, 0.08, 0.08, GL, s * 0.55, 0, -0.2, { e: 1 });
      const outer = piv(inner, s * 0.74, 0, 0); box(outer, 0.66, 0.05, 0.6, W, s * 0.31, 0, -0.2); box(outer, 0.3, 0.05, 0.3, C3, s * 0.7, 0, -0.42, { ry: s * 0.4 });
      box(outer, 0.13, 0.06, 0.13, GL, s * 0.3, 0, -0.14, { e: 1 });
      P.wings.push({ inner, outer, s });
    }
    P.tail = piv(P.body, 0, 0, -0.6); box(P.tail, 0.08, 0.06, 0.7, C3, 0, 0, -0.35);
    for (const s of [-1, 1]) box(P.tail, 0.03, 0.03, 0.14, C2, s * 0.06, 0.02, -0.5, { ry: s * 0.6 });
    P.tail2 = piv(P.tail, 0, 0, -0.7); box(P.tail2, 0.05, 0.05, 0.7, C3, 0, 0, -0.35); ball(P.tail2, 0.1, 0.1, 0.14, GL, 0, 0, -0.72, { e: 1 });
  },
  kessa(g, P) { // Anunnaki, drawn the way Sumerian and Akkadian art shows a god: tall and broad, a cap with stacked pairs of horns (the mark of divinity), a long squared beard in rows of ringlets, big inlaid eyes of shell and lapis, a tiered flounced wool robe over the left shoulder (right shoulder bare), the rod-and-ring in the right hand and the melam, a god's dazzling radiance, behind the head
    const SK = 0xc08a5a, SKD = 0x9a6a40, BD = 0x241a2c, R1 = 0xf0e4c8, R2 = 0xd4c09a, GD = 0xffcc40, LP = 0x2a4ab8, HN = 0xeadcb4, W = { tx: 'wool' }, S = { tx: 'skin' }, G = { tx: 'gold' };
    P.feet = [];
    for (const s of [-1, 1]) { const f = piv(g, s * 0.17, 0, 0.1); box(f, 0.19, 0.1, 0.36, SKD, 0, 0.05, 0.1, S); box(f, 0.21, 0.03, 0.38, 0x6a4a2a, 0, 0.012, 0.1); P.feet.push(f); }
    P.robe = piv(g, 0, 1.15, 0);
    for (let k = 0; k < 5; k++) { // five flounces widening to the hem, each with a fringe of wool locks
      const y = -0.2 - k * 0.2, r = 0.36 + k * 0.045, c = k % 2 ? R2 : R1;
      box(P.robe, r * 2, 0.21, r * 1.5, c, 0, y, 0, { g: 'cyl', ...W });
      for (let j = 0; j < 12; j++) { const a = j / 12 * PI * 2; box(P.robe, 0.07, 0.09, 0.04, c === R1 ? R2 : R1, Math.sin(a) * r, y - 0.1, Math.cos(a) * r * 0.75, { ry: a, ...W }); }
    }
    P.body = piv(g, 0, 1.15, 0);
    box(P.body, 0.7, 0.8, 0.42, R1, 0.03, 0.4, 0, W); // robe body
    box(P.body, 0.3, 0.46, 0.38, SK, -0.22, 0.58, 0.03, S); // bare right shoulder and chest
    box(P.body, 0.14, 1.0, 0.46, R2, 0.02, 0.42, 0, { rz: -0.62, ...W }); // the robe's edge, slung over the left shoulder
    box(P.body, 0.74, 0.1, 0.46, GD, 0, 0.04, 0, G); // belt
    for (let j = 0; j < 7; j++) { const a = (j - 3) * 0.28; ball(P.body, 0.07, 0.07, 0.07, j % 2 ? GD : LP, Math.sin(a) * 0.2, 0.74 - Math.cos(a) * 0.1, 0.22); } // lapis and gold collar beads
    box(P.body, 0.18, 0.12, 0.18, SK, 0, 0.84, 0.01, S);
    P.head = piv(P.body, 0, 0.88, 0.02);
    box(P.head, 0.38, 0.44, 0.36, SK, 0, 0.2, 0, S);
    box(P.head, 0.1, 0.15, 0.09, SKD, 0, 0.17, 0.2, S); // strong nose
    P.lids = [];
    for (const s of [-1, 1]) {
      box(P.head, 0.13, 0.08, 0.03, 0xf8f4ea, s * 0.095, 0.27, 0.18); box(P.head, 0.065, 0.075, 0.03, 0x14204a, s * 0.095, 0.27, 0.19); // shell whites, lapis pupils
      box(P.head, 0.17, 0.035, 0.03, BD, s * 0.1, 0.335, 0.185, { rz: -s * 0.18 }); // bold brows
      const l = piv(P.head, s * 0.095, 0.31, 0.198); box(l, 0.14, 0.09, 0.02, SK, 0, -0.045, 0, S); P.lids.push(l);
    }
    box(P.head, 0.42, 0.56, 0.16, BD, 0, -0.12, 0.15, { tx: 'beard' }); box(P.head, 0.3, 0.06, 0.06, BD, 0, 0.11, 0.22, { tx: 'beard' }); // the squared beard and moustache
    box(P.head, 0.36, 0.06, 0.17, 0x3a2e48, 0, -0.42, 0.15); // the beard's squared-off end
    box(P.head, 0.42, 0.5, 0.16, BD, 0, 0.06, -0.18, { tx: 'beard' }); ball(P.head, 0.24, 0.2, 0.18, BD, 0, 0.0, -0.28, { tx: 'beard' }); // hair and the bun at the nape
    P.crown = piv(P.head, 0, 0.42, 0);
    box(P.crown, 0.42, 0.46, 0.42, 0xd8a840, 0, 0.21, 0, { g: 'cyl', ...G });
    for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { // four pairs of horns wrapping round the cap, front to back
      const y = 0.05 + k * 0.11; box(P.crown, 0.22, 0.05, 0.05, HN, s * 0.12, y, 0.17, { ry: s * 0.55 }); box(P.crown, 0.12, 0.05, 0.05, HN, s * 0.23, y + 0.035, 0.05, { ry: s * 1.4, rz: s * 0.45 });
    }
    ball(P.crown, 0.13, 0.13, 0.13, GD, 0, 0.5, 0, G);
    P.melam = piv(P.head, 0, 0.32, -0.34);
    for (let j = 0; j < 16; j++) { const a = j / 16 * PI * 2; box(P.melam, 0.09, 0.09, 0.03, j % 2 ? 0xffe890 : 0xfff6c8, Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0, { e: 1, rz: a }); }
    P.arms = [];
    for (const s of [-1, 1]) {
      const sh = piv(P.body, s * 0.43, 0.68, 0); box(sh, 0.2, 0.42, 0.22, s < 0 ? SK : R1, 0, -0.18, 0, s < 0 ? S : W);
      const el = piv(sh, 0, -0.38, 0); box(el, 0.16, 0.36, 0.17, SK, 0, -0.16, 0, S); box(el, 0.18, 0.07, 0.19, GD, 0, -0.3, 0, G); ball(el, 0.17, 0.15, 0.17, SK, 0, -0.39, 0.02, S);
      P.arms.push({ sh, el, s });
    }
    const rod = piv(P.arms[0].el, 0, -0.42, 0.06); // the rod-and-ring: a measuring rod and a coiled rope ring, the symbol of a god's authority
    box(rod, 0.05, 0.5, 0.05, GD, 0, 0.02, 0.06, G);
    for (let j = 0; j < 12; j++) { const a = j / 12 * PI * 2; box(rod, 0.05, 0.07, 0.05, GD, 0, 0.02 + Math.sin(a) * 0.16, 0.24 + Math.cos(a) * 0.16, { rx: -a, ...G }); }
  },
  tumble(g, P) { // Tumblebug: a frost-crusted pill bug the size of a sheep. Seven armour plates that roll it into a near-perfect boulder, a small head with long feelers, and a fringe of legs underneath
    const PL = 0x8e847a, PD = 0x605852, FR = 0xe2f4ff, LG = 0x3e3834, EY = 0xff9a3a, C = { tx: 'chitin' };
    P.roll = piv(g, 0, 0.46, 0); P.segs = [];
    for (let i = 0; i < 7; i++) {
      const sg = piv(P.roll, 0, 0, 0), w = 0.96 - Math.abs(i - 3) * 0.08;
      box(sg, w, 0.13, 0.31, i % 2 ? PL : PD, 0, 0.42, 0, C); box(sg, w + 0.05, 0.07, 0.07, PD, 0, 0.38, -0.14, C); // plate and its overlapping rim
      for (const s of [-1, 1]) box(sg, 0.07, 0.11, 0.07, PD, s * w * 0.36, 0.5, 0, C); // ridge knobs
      for (let j = 0; j < 3; j++) if ((i * 5 + j * 3) % 4 === 0) box(sg, 0.16, 0.035, 0.15, FR, (j - 1) * 0.28, 0.49, 0.02); // frost patches
      P.segs.push(sg);
    }
    P.headP = piv(P.segs[0], 0, 0.3, 0.17);
    ball(P.headP, 0.38, 0.24, 0.24, PD, 0, 0, 0.02, C);
    for (const s of [-1, 1]) { ball(P.headP, 0.08, 0.08, 0.06, EY, s * 0.11, 0.03, 0.12, { e: 1 }); box(P.headP, 0.05, 0.04, 0.05, LG, s * 0.06, -0.08, 0.13); }
    P.feel = [];
    for (const s of [-1, 1]) { const f = piv(P.headP, s * 0.08, 0.06, 0.12); box(f, 0.035, 0.035, 0.42, LG, 0, 0, 0.2); box(f, 0.03, 0.03, 0.2, LG, 0, 0.06, 0.48, { rx: -0.4 }); P.feel.push(f); }
    for (const s of [-1, 1]) box(P.segs[6], 0.08, 0.05, 0.2, PD, s * 0.15, 0.32, -0.2, { ry: s * 0.3 }); // the little tail forks
    P.legs = [];
    for (let k = 0; k < 6; k++) for (const s of [-1, 1]) { const L = piv(g, s * 0.28, 0.24, 0.3 - k * 0.12); box(L, 0.24, 0.045, 0.045, LG, s * 0.1, -0.07, 0, { rz: s * 0.65 }); P.legs.push({ p: L, k }); }
  },
  halo(g, P) { // Nordic, the way 1950s UFO 'contactees' described them: tall, slim and human-looking, fair skin, long pale-blond hair, blue eyes, a close-fitting one-piece suit with a broad belt and soft boots
    const SU = 0xe2e6ee, SD = 0xa8b2c6, SK = 0xf3dccb, HR = 0xf6e6a6, HD = 0xd8c07a, EY = 0x3a8ae8, GL = 0x9ad8ff, U = { tx: 'suit' }, S = { tx: 'skin' }, H = { tx: 'hair' };
    P.legs = [];
    for (const s of [-1, 1]) {
      const hip = piv(g, s * 0.11, 1.02, 0); box(hip, 0.16, 0.52, 0.18, SU, 0, -0.26, 0, U);
      const kn = piv(hip, 0, -0.52, 0); box(kn, 0.14, 0.4, 0.16, SU, 0, -0.2, 0, U); box(kn, 0.16, 0.13, 0.18, SD, 0, -0.38, 0, U); box(kn, 0.16, 0.07, 0.28, SD, 0, -0.465, 0.05, U);
      P.legs.push({ hip, kn });
    }
    P.body = piv(g, 0, 1.02, 0);
    box(P.body, 0.42, 0.72, 0.24, SU, 0, 0.38, 0, U); box(P.body, 0.3, 0.2, 0.22, SU, 0, -0.02, 0, U);
    box(P.body, 0.02, 0.6, 0.02, SD, 0, 0.42, 0.125); // the suit's front seam
    box(P.body, 0.46, 0.1, 0.28, SD, 0, 0.06, 0, U); // broad belt
    P.glow = piv(P.body, 0, 0.06, 0.145); box(P.glow, 0.1, 0.07, 0.02, GL, 0, 0, 0, { e: 1 });
    box(P.body, 0.36, 0.06, 0.26, SD, 0, 0.74, 0, U); box(P.body, 0.12, 0.1, 0.12, SK, 0, 0.8, 0, S);
    P.head = piv(P.body, 0, 0.84, 0.01);
    box(P.head, 0.27, 0.35, 0.28, SK, 0, 0.17, 0, S);
    box(P.head, 0.05, 0.08, 0.05, 0xe6c8b6, 0, 0.15, 0.15, S); box(P.head, 0.09, 0.02, 0.02, 0xc08a80, 0, 0.07, 0.145);
    P.lids = [];
    for (const s of [-1, 1]) {
      box(P.head, 0.07, 0.045, 0.02, 0xffffff, s * 0.065, 0.21, 0.142); box(P.head, 0.035, 0.042, 0.02, EY, s * 0.065, 0.21, 0.148); box(P.head, 0.08, 0.015, 0.02, HD, s * 0.065, 0.25, 0.142);
      const l = piv(P.head, s * 0.065, 0.235, 0.153); box(l, 0.075, 0.05, 0.01, SK, 0, -0.025, 0); P.lids.push(l);
    }
    box(P.head, 0.31, 0.08, 0.31, HR, 0, 0.37, -0.005, H); box(P.head, 0.3, 0.06, 0.06, HR, 0.03, 0.32, 0.13, { rz: -0.1, ...H }); // hair on top and a side-swept fringe
    for (const s of [-1, 1]) box(P.head, 0.05, 0.44, 0.24, HR, s * 0.16, 0.12, -0.03, H);
    P.hair = piv(P.head, 0, 0.37, -0.14); box(P.hair, 0.32, 0.64, 0.07, HR, 0, -0.31, 0, H); box(P.hair, 0.26, 0.06, 0.06, HD, 0, -0.62, 0.01, H); // long hair, past the shoulders
    P.arms = [];
    for (const s of [-1, 1]) {
      const sh = piv(P.body, s * 0.27, 0.68, 0); box(sh, 0.12, 0.4, 0.13, SU, 0, -0.18, 0, U);
      const el = piv(sh, 0, -0.38, 0); box(el, 0.11, 0.34, 0.12, SU, 0, -0.16, 0, U); box(el, 0.12, 0.04, 0.13, SD, 0, -0.31, 0); ball(el, 0.1, 0.12, 0.1, SK, 0, -0.38, 0, S);
      P.arms.push({ sh, el });
    }
    P.shield = piv(g, 0, 1.1, 0); ball(P.shield, 1.3, 2.5, 1.3, GL, 0, 0, 0, { op: 0.28 });
  },
};

// The tick runs these each frame (this = the Xenos); m.spd is how fast it's moving (blocks/s), m.anim its clock.
const ANIM = {
  moon(m, dt, p) {
    const P = m.P, air = !m.onGround, up = m.vel.y > 0, k = Math.min(1, dt * 12), br = Math.sin(m.anim * 2.5);
    P.legs.forEach(([hip, knee]) => { hip.rotation.x += ((air ? (up ? 1.0 : -0.55) : -m.squash * 0.4) - hip.rotation.x) * k; knee.rotation.x += ((air ? (up ? -0.25 : 0.7) : 0.2 + m.squash * 0.6) - knee.rotation.x) * k; });
    P.body.position.y = 0.64 + (air ? 0.04 : br * 0.02 - m.squash * 0.12); P.body.scale.set(1 - br * 0.015, 1 + br * 0.03, 1);
    P.arms.forEach((a, i) => { a.rotation.x += ((m.state === 'slam' && air ? -2.5 : air ? -0.8 : Math.sin(m.anim * 2 + i) * 0.12) - a.rotation.x) * k; a.rotation.z = (i ? -1 : 1) * (air ? 0.4 : 0.1); });
    P.feelers.forEach(([f, f2], i) => { f.rotation.x = Math.sin(m.anim * 3 + i) * 0.25 + (air ? (up ? 0.7 : -0.3) : 0); f2.rotation.x = Math.sin(m.anim * 3 + i + 1) * 0.35 + (air ? 0.3 : 0); });
    const look = wrapA(Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw);
    P.eye.position.x = clamp(Math.sin(look) * 0.2, -0.11, 0.11); P.eye.position.y = 0.1 + clamp((p.pos.y + 1.4 - m.pos.y - 0.7) * 0.03, -0.06, 0.06);
  },
  rubra(m, dt) {
    const P = m.P, sp = Math.min(1, m.spd / 3), sting = m.state === 'sting' ? Math.sin(clamp(1 - m.t / 0.35, 0, 1) * PI) : 0, buried = m.state === 'buried';
    m.gait = (m.gait || 0) + dt * (2 + m.spd * 4.5);
    P.legs.forEach(L => { const ph = m.gait + (L.tri ? PI : 0); L.hip.rotation.y = L.base + Math.sin(ph) * 0.45 * sp; L.hip.rotation.z = L.s * Math.max(0, Math.cos(ph)) * 0.4 * sp; });
    P.tail.forEach((t, i) => { t.rotation.x = 0.55 + sting * 0.3 + Math.sin(m.anim * (buried ? 6 : 2) + i * 0.8) * (buried ? 0.12 : 0.06); t.rotation.y = Math.sin(m.anim * 1.3 + i) * 0.05; });
    P.sting.scale.setScalar(1 + sting * 0.3 + (buried ? Math.sin(m.anim * 8) * 0.1 : 0));
    const busy = m.state === 'chase' || m.state === 'sting';
    P.mand.forEach(md => { md.rotation.y = md.side * ((busy ? 0.25 : 0.1) + Math.sin(m.anim * (busy ? 14 : 4)) * (busy ? 0.2 : 0.05)); });
    P.feel.forEach(f => { f.rotation.x = -0.5 + Math.sin(m.anim * 3 + f.side) * 0.2; f.rotation.y = f.side * (0.5 + Math.sin(m.anim * 2.2 + f.side) * 0.15); });
    P.body.position.y = 0.42 + Math.abs(Math.sin(m.gait)) * 0.03 * sp;
  },
  amora(m, dt) {
    const P = m.P, flee = m.state === 'flee'; m.swim = (m.swim || 0) + dt * (flee ? 4.5 : 2.2);
    const pulse = Math.sin(m.swim), sp = Math.min(1, m.spd / 2);
    P.bell.scale.set(1 - pulse * 0.08, 1 + pulse * 0.1, 1 - pulse * 0.08);
    P.petals.forEach(q => { q.rotation.x = q.base + pulse * 0.35; });
    P.tend.forEach((chain, i) => chain.forEach((s, k) => { s.rotation.x = Math.sin(m.swim - k * 0.9 + i) * 0.25 * (1 + k * 0.4) + (k === 0 ? sp * 0.45 : 0); s.rotation.z = Math.cos(m.anim * 1.6 + i + k) * 0.15; }));
    const beat = (m.anim * (flee ? 2.4 : 1.3)) % 1; P.core.scale.setScalar(1 + (beat < 0.1 ? 0.28 : beat > 0.2 && beat < 0.3 ? 0.18 : 0));
    P.orbit.rotation.y += dt * (flee ? 5 : 1.4); if (P.inner) { P.inner.rotation.y -= dt * 0.4; P.inner.scale.set(1 + pulse * 0.1, 1, 1 + pulse * 0.1); } P.orbit.position.y = 0.15 + Math.sin(m.anim * 1.7) * 0.05;
    P.body.position.y = 0.95 + pulse * 0.05; P.body.rotation.x = sp * 0.25;
  },
  rick(m, dt, p) {
    const P = m.P, zap = m.state === 'zap' ? clamp(1 - m.t / 0.35, 0, 1) : 0, k = Math.min(1, dt * 10);
    P.wheels.forEach(w => { w.rotation.x += m.spd * dt / 0.085; });
    P.body.position.y = 0.37 + Math.abs(Math.sin(m.anim * 22)) * 0.012 * Math.min(1, m.spd); P.body.rotation.z = Math.sin(m.anim * 9) * 0.03;
    const engaged = m.state === 'circle' || m.state === 'zap' || m.angry > 0;
    const look = engaged ? clamp(wrapA(Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw), -1.3, 1.3) : Math.sin(m.anim * 1.1) * 0.8;
    P.head.rotation.y += (look - P.head.rotation.y) * k; P.head.rotation.x = -zap * 0.25 + (engaged ? 0 : Math.sin(m.anim * 0.7) * 0.1);
    P.neck.position.y = 0.18 + zap * 0.06;
    P.arms.forEach(a => { a.sh.rotation.x += ((zap ? -0.9 : Math.sin(m.anim * 6 + a.s) * 0.25) - a.sh.rotation.x) * k; a.el.rotation.x = zap ? -0.4 : 0.2; const open = zap ? 0.6 : Math.max(0, Math.sin(m.anim * 4 + a.s)) * 0.3; a.c1.rotation.x = -open; a.c2.rotation.x = open; });
    P.spark.scale.setScalar(zap ? 0.08 + Math.random() * 0.14 : 0.08 + Math.sin(m.anim * 5) * 0.015); P.ant.rotation.z = Math.sin(m.anim * 7) * 0.15;
    P.lens.scale.set(0.13 * (1 + zap * 0.5), 0.04, 0.13 * (1 + zap * 0.5));
    if (Math.random() < dt * (1.5 + m.spd)) { const e = P.exhaust.getWorldPosition(_V); this.ctx.fx.emit({ x: e.x, y: e.y, z: e.z, vx: rnd(-0.3, 0.3), vy: rnd(0.8, 1.5), vz: rnd(-0.3, 0.3), life: 0.8, color: [0.35, 0.35, 0.38], grav: 0, drag: 1.5, glow: false, size: 0.1 }); }
  },
  glacia(m, dt, p) {
    const P = m.P, ch = m.state === 'charge' ? clamp(1 - m.t / 0.6, 0, 1) : 0, sp = Math.min(1, m.spd / 1.8);
    m.gait = (m.gait || 0) + dt * (1 + m.spd * 2.4);
    P.legs.forEach((L, i) => { const ph = m.gait + i * 2.094; L.th.rotation.x = Math.sin(ph) * 0.32 * sp + Math.sin(m.anim * 1.5 + i) * 0.03; L.kn.rotation.x = -Math.max(0, Math.cos(ph)) * 0.55 * sp; });
    P.body.position.y = 2.0 + Math.sin(m.gait * 2) * 0.04 * sp + Math.sin(m.anim * 1.6) * 0.03; P.body.rotation.z = Math.sin(m.gait) * 0.05 * sp;
    const look = clamp(wrapA(Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw), -0.8, 0.8);
    P.neck.rotation.y = look * 0.5; P.head.rotation.y = look * 0.4; P.head.rotation.z = Math.sin(m.anim * 0.7) * 0.15 * (1 - ch); P.head.rotation.x = -ch * 0.25;
    P.crest.rotation.x = -ch * 0.6; P.horn.scale.setScalar(0.12 * (1 + ch * 1.6 + (ch ? Math.random() * 0.3 : 0)));
    P.core.scale.setScalar(0.22 * (1 + Math.sin(m.anim * 3) * 0.12 + ch * 0.4));
    P.shards.rotation.y += dt * (1.2 + ch * 12); P.shards.position.y = Math.sin(m.anim * 2) * 0.06;
  },
  verdant(m, dt) {
    const P = m.P, up = m.state === 'disguised' ? 0 : m.state === 'reveal' ? ease(clamp(1 - m.t / 0.6, 0, 1)) : 1, hunt = m.state === 'hunt', wk = Math.min(1, m.spd / 1.5);
    m.spit = Math.max(0, (m.spit || 0) - dt); const sp = m.spit > 0 ? Math.sin(m.spit / 0.5 * PI) : 0;
    P.legs.forEach(l => { l.scale.y = Math.max(0.01, up); l.rotation.x = hunt ? Math.sin(m.anim * 8 + l.side * 1.6) * 0.5 * wk : 0; });
    P.arms.forEach(a => { a.scale.setScalar(Math.max(0.01, up)); a.rotation.x = hunt ? -Math.sin(m.anim * 8 + a.side * 1.6) * 0.4 * wk - sp * 0.8 : 0; a.rotation.z = a.side * (0.2 + sp * 0.4); });
    P.stalks.forEach(st => { st.scale.setScalar(Math.max(0.01, up)); st.rotation.z = -st.side * (0.45 + Math.sin(m.anim * 2.3 + st.side) * 0.15); st.rotation.x = 1.25 + Math.sin(m.anim * 1.7 + st.side * 2) * 0.12; });
    P.body.position.y = 0.3 * up - (1 - up) * 0.08; P.body.rotation.z = hunt ? Math.sin(m.anim * 8) * 0.07 * wk : 0;
    P.jaw.position.y = 0.21 - sp * 0.09 - (hunt ? Math.max(0, Math.sin(m.anim * 3)) * 0.02 : 0);
    const br = m.state === 'disguised' ? Math.sin(m.anim * 0.9) * 0.015 : 0;
    P.cap.scale.set(1 + sp * 0.12 + br, 1 - sp * 0.18 - br, 1 + sp * 0.12 + br); P.cap.rotation.z = hunt ? Math.sin(m.anim * 8) * 0.05 * wk : 0;
  },
  ember(m, dt) {
    const P = m.P, rear = m.state === 'rear' ? ease(clamp(1 - m.t / 0.7, 0, 1)) : 0, sp = Math.min(1, m.spd / 1.5);
    m.bite = Math.max(0, (m.bite || 0) - dt); m.gait = (m.gait || 0) + dt * (1.5 + m.spd * 5);
    P.body.rotation.x = -rear * 0.6; P.head.rotation.x = -rear * 0.3 + (m.bite > 0 ? 0.2 : 0);
    P.jaw.rotation.x = rear * 0.7 + (m.bite > 0 ? 0.9 : Math.max(0, Math.sin(m.anim * 0.8)) * 0.08);
    const wave = Math.sin(m.gait) * (0.08 + 0.14 * sp); P.chest.rotation.y = wave; P.hips.rotation.y = -wave; P.head.rotation.y = -wave * 0.8;
    P.tail.forEach((t, i) => { t.rotation.y = Math.sin(m.anim * 3 - i * 0.9) * 0.25 + Math.sin(m.gait - i) * 0.2 * sp; });
    P.legs.forEach(L => { const ph = m.gait + L.ph; L.hip.rotation.y = Math.sin(ph) * 0.5 * sp; L.hip.rotation.z = L.s * Math.max(0, Math.cos(ph)) * 0.35 * sp; });
    P.throat.scale.set(0.3, 0.1 * (1 + rear * 1.4 + Math.sin(m.anim * 3) * 0.15), 0.24);
    P.chest.scale.y = 1 + Math.sin(m.anim * 2) * 0.03;
  },
  velorum(m, dt) {
    const P = m.P, dive = m.state === 'dive', climb = m.state === 'climb', k = Math.min(1, dt * 6);
    m.flap = (m.flap || 0) + dt * (dive ? 0.6 : climb ? 6 : 3.2);
    const amp = dive ? 0.06 : climb ? 0.7 : 0.45;
    P.wings.forEach(w => { w.inner.rotation.z = w.s * Math.sin(m.flap) * amp; w.outer.rotation.z = w.s * Math.sin(m.flap - 0.9) * amp * 1.3; w.inner.rotation.y += ((dive ? w.s * 0.55 : 0) - w.inner.rotation.y) * k; });
    P.lobes.forEach(L => { L.tip.rotation.y = -L.s * (0.6 + Math.sin(m.anim * 2 + L.s) * 0.3); L.lb.rotation.x = Math.sin(m.anim * 2.4) * 0.1; });
    P.tail.rotation.y = Math.sin(m.anim * 2) * 0.3; P.tail2.rotation.y = Math.sin(m.anim * 2 - 1) * 0.45; P.tail.rotation.x = dive ? 0.2 : -Math.sin(m.flap) * 0.08;
    P.body.rotation.x = dive ? 0.5 : climb ? -0.4 : 0; P.body.rotation.z = -Math.sin(m.ang || 0) * 0.15;
  },
  kessa(m, dt, p) {
    const P = m.P, dec = m.state === 'decree' ? ease(clamp(1 - m.t / 1.3, 0, 1)) : 0, gaze = m.state === 'gaze', sp = Math.min(1, m.spd / 1.2), k = Math.min(1, dt * 6);
    m.gait = (m.gait || 0) + dt * (1 + m.spd * 3.2);
    P.feet.forEach((f, i) => { f.position.z = 0.1 + Math.sin(m.gait + i * PI) * 0.14 * sp; f.position.y = Math.max(0, Math.cos(m.gait + i * PI)) * 0.05 * sp; });
    P.robe.rotation.z = Math.sin(m.gait) * 0.03 * sp; P.body.rotation.z = Math.sin(m.gait) * 0.025 * sp; P.body.position.y = 1.15 + Math.abs(Math.sin(m.gait)) * 0.03 * sp;
    const [R, L] = P.arms;
    R.sh.rotation.x += ((dec ? -2.7 * dec : -0.4 + Math.sin(m.anim * 0.8) * 0.04) - R.sh.rotation.x) * k; R.el.rotation.x = dec ? 0 : -0.55;
    const gest = gaze ? -1.3 : Math.max(0, Math.sin(m.anim * 0.5 + m.home.x)) * -0.9; // talking with its hands in council
    L.sh.rotation.x += ((dec ? -2.2 * dec : gest) - L.sh.rotation.x) * k; L.el.rotation.x = dec ? -0.2 : -0.6; L.sh.rotation.z = 0.08;
    const look = gaze || dec ? clamp(wrapA(Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw), -0.6, 0.6) : Math.sin(m.anim * 0.4) * 0.3;
    P.head.rotation.y += (look - P.head.rotation.y) * k; P.head.rotation.x += ((gaze ? 0.2 : 0) - P.head.rotation.x) * k; // looks down at you
    P.melam.rotation.z += dt * (0.3 + dec * 5); P.melam.scale.setScalar(1 + dec * 0.7 + Math.sin(m.anim * 2) * 0.04 + (m.angry > 0 ? 0.15 : 0));
  },
  tumble(m, dt) {
    const P = m.P, want = m.state === 'rock' || m.state === 'roll' || m.state === 'aim' ? 1 : 0;
    m.curl = m.curl == null ? want : m.curl + (want - m.curl) * Math.min(1, dt * (want ? 7 : 2.5));
    const c = m.curl, spread = 0.3 + c * 0.6, wk = Math.min(1, m.spd / 1.3), dz = m.state === 'dizzy';
    P.segs.forEach((sg, i) => { sg.rotation.x = (3 - i) * spread; });
    P.roll.position.y = 0.2 + c * 0.26;
    if (m.state === 'roll') P.roll.rotation.x += m.spd * dt / 0.48; else P.roll.rotation.x = wrapA(P.roll.rotation.x) * Math.pow(0.01, dt);
    P.roll.rotation.z = dz ? Math.sin(m.anim * 9) * 0.12 : 0;
    P.legs.forEach(L => { L.p.scale.setScalar(Math.max(0.01, 1 - c)); L.p.rotation.x = Math.sin(m.anim * 14 + L.k * 0.9) * 0.5 * wk; });
    P.feel.forEach((f, i) => { f.rotation.x = -0.5 + Math.sin(m.anim * 4 + i * 2) * 0.3; f.rotation.y = (i ? 1 : -1) * (0.35 + (dz ? Math.sin(m.anim * 12) * 0.4 : 0)); });
    P.roll.scale.setScalar(m.state === 'rock' ? 1 + Math.sin(m.anim * 1.2) * 0.012 : 1);
  },
  halo(m, dt, p) {
    const P = m.P, sp = Math.min(1, m.spd / 1.5), lift = m.state === 'lift' ? 1 : 0, k = Math.min(1, dt * 6);
    m.gait = (m.gait || 0) + dt * (1 + m.spd * 3.5);
    P.legs.forEach((L, i) => { const ph = m.gait + i * PI; L.hip.rotation.x = Math.sin(ph) * 0.45 * sp; L.kn.rotation.x = Math.max(0, -Math.sin(ph)) * 0.6 * sp; });
    P.arms.forEach((a, i) => { const sw = -Math.sin(m.gait + i * PI) * 0.35 * sp; a.sh.rotation.x += ((i === 0 && lift ? -1.6 : sw) - a.sh.rotation.x) * k; a.el.rotation.x = i === 0 && lift ? 0 : -0.2; a.sh.rotation.z = (i ? -1 : 1) * 0.06; });
    const near = Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z) < 10, look = clamp(wrapA(Math.atan2(p.pos.x - m.pos.x, p.pos.z - m.pos.z) - m.yaw), -0.9, 0.9);
    P.head.rotation.y += ((near ? look : Math.sin(m.anim * 0.5) * 0.4) - P.head.rotation.y) * k; P.head.rotation.z = near ? Math.sin(m.anim * 0.7) * 0.08 : 0; // a curious tilt
    P.hair.rotation.x = 0.05 + Math.sin(m.anim * 1.3) * 0.04 + sp * 0.12;
    P.glow.scale.setScalar(1 + Math.sin(m.anim * 2.4) * 0.2);
    P.shield.visible = m.shieldT > 0; if (P.shield.visible) P.shield.scale.setScalar(1 + Math.sin(m.anim * 20) * 0.03);
  },
};

export class Xenos {
  constructor(scene, ctx) {
    this.scene = scene; this.ctx = ctx; this.list = []; this.shots = []; this.clouds = []; this.dim = null; this.spawnT = 0;
    this.venom = null; this.slowT = 0; this.lastPos = new THREE.Vector3(); this.tmp = new THREE.Vector3(); this.tmp2 = new THREE.Vector3();
  }
  drop(m) { this.scene.remove(m.group); m.group.traverse(o => { if (o.geometry && o.geometry.userData.baked) o.geometry.dispose(); }); }
  clear() {
    for (const m of this.list) this.drop(m);
    for (const s of this.shots) this.scene.remove(s.mesh);
    this.list = []; this.shots = []; this.clouds = []; this.venom = null; this.slowT = 0;
  }
  get species() { return SPECIES[this.dim]; }

  // ---------- spawning ----------
  ground(x, z, y0) {
    const w = this.ctx.world(), bx = Math.floor(x), bz = Math.floor(z), top = Math.min(78, Math.floor(y0) + 3);
    for (let y = top; y > Math.max(1, top - 16); y--) if (w.isSolid(bx, y, bz) && !w.isSolid(bx, y + 1, bz)) return y + 1;
    return w.heightAt(bx, bz) + 1;
  }
  spawnOne(p) {
    const dim = this.dim, S = SPECIES[dim], w = this.ctx.world();
    // Anunnaki gather in one council; Nordics walk in pairs.
    const alive = this.list.filter(o => o.deadT < 0), anchor = dim === 'kessa' ? alive[0] : dim === 'halo' && alive.length % 2 ? alive[alive.length - 1] : null;
    for (let k = 0; k < 8; k++) {
      const a = Math.random() * Math.PI * 2, d = anchor ? rnd(2.5, 5) : rnd(20, 56), x = (anchor ? anchor.pos.x : p.pos.x) + Math.cos(a) * d, z = (anchor ? anchor.pos.z : p.pos.z) + Math.sin(a) * d;
      if (Math.hypot(x, z) < 16 || !w.isLoaded(x, z)) continue;
      if (dim === 'ember' && !emberPool(w, Math.floor(x), Math.floor(z))) continue;
      let y = w.heightAt(Math.floor(x), Math.floor(z)) + 1;
      if (dim === 'velorum') { if (y < 30) y = 36; y += rnd(9, 15); }
      else if (dim === 'ember') y = POOL_Y + 0.8;
      else if (dim === 'amora' && y <= 33) continue; // not out at sea
      const g = new THREE.Group(), parts = {}; BUILD[dim](g, parts); bake(g);
      // Each one has its own build: [shortest, tallest, slimmest, broadest].
      const bd = S.build || (dim === 'rick' ? [0.85, 1.15] : [0.94, 1.06]), bh = rnd(bd[0], bd[1]), bw = bd[2] ? rnd(bd[2], bd[3]) : bh;
      const m = { xeno: true, dim, name: S.name, type: 'xeno', info: { hp: S.hp, hostile: true, name: S.name, w: S.w, h: S.h }, hp: S.hp, maxHp: S.hp, h: S.h,
        pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(), knock: new THREE.Vector3(), yaw: Math.random() * 6.28, deadT: -1, state: 'idle', t: rnd(0.5, 2), atk: rnd(1, 3),
        group: g, P: parts, bw, bh, anim: Math.random() * 10, spd: 0, blinkT: rnd(1, 4), squash: 0, angry: 0, home: new THREE.Vector3(x, y, z), onGround: true };
      if (dim === 'rubra') m.state = 'buried';
      if (dim === 'verdant') m.state = 'disguised';
      if (dim === 'velorum') { m.ang = Math.random() * 6.28; m.circR = rnd(7, 13); }
      if (dim === 'tumble') { m.state = 'rock'; m.t = rnd(3, 8); }
      if (dim === 'halo') { m.healT = 2; m.shieldT = 0; m.tpT = 0; }
      if (anchor && dim === 'kessa') m.home.copy(anchor.home);
      this.scene.add(g); this.list.push(m);
      // Scrapmites come in gangs.
      if (dim === 'rick' && !p._gang && this.list.length < S.n) { p._gang = true; this.spawnOne(p); this.spawnOne(p); p._gang = false; }
      return;
    }
  }

  // ---------- main tick ----------
  update(dt) {
    const ctx = this.ctx, dim = ctx.dim();
    if (dim !== this.dim) { this.clear(); this.dim = dim; }
    const S = SPECIES[dim]; if (!S) return;
    const p = ctx.player(), playing = ctx.playing();
    this.grav = 28 * (PLANETS[dim].g || 1);
    if (playing) {
      this.spawnT -= dt;
      let alive = 0; for (const m of this.list) if (m.deadT < 0) alive++;
      if (alive < S.n && this.spawnT <= 0) { this.spawnT = 0.6; this.spawnOne(p); }
      this.afflict(dt, p);
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i], dx = p.pos.x - m.pos.x, dz = p.pos.z - m.pos.z, dist = Math.hypot(dx, dz);
      if (m.deadT >= 0) {
        m.deadT += dt; const k = Math.max(0, 1 - m.deadT / 0.6); m.group.scale.setScalar(Math.max(0.01, k)); m.group.rotation.z = (1 - k) * 1.4;
        if (m.deadT > 0.6) { this.drop(m); this.list.splice(i, 1); }
        continue;
      }
      if (dist > 96) { this.drop(m); this.list.splice(i, 1); continue; }
      m.anim += dt; m.t -= dt; m.atk -= dt; m.angry = Math.max(0, m.angry - dt); m.squash *= Math.pow(0.004, dt);
      const ox = m.pos.x, oz = m.pos.z;
      if (playing) this['ai_' + dim](m, dt, p, dist, dx, dz);
      // knockback from your hits
      if (m.knock.lengthSq() > 0.01) { m.pos.x += m.knock.x * dt; m.pos.z += m.knock.z * dt; m.knock.multiplyScalar(Math.pow(0.02, dt)); }
      m.spd += (Math.hypot(m.pos.x - ox, m.pos.z - oz) / Math.max(dt, 1e-3) - m.spd) * Math.min(1, dt * 8);
      ANIM[dim].call(this, m, dt, p);
      m.blinkT -= dt; if (m.blinkT <= 0) m.blinkT = rnd(2, 5);
      for (const l of m.P.lids || []) l.scale.y = m.blinkT < 0.13 ? 1 : 0.12;
      m.group.position.copy(m.pos); m.group.rotation.y = m.yaw;
      const sq = m.squash; m.group.scale.set((1 + sq * 0.25) * m.bw, (1 - sq * 0.3) * m.bh, (1 + sq * 0.25) * m.bw);
      if (S.meet && dist < 12 && playing) this.meet(dim, S.meet);
    }
    this.updateShots(dt, p, playing);
    this.updateClouds(dt, p, playing);
  }
  // Venom ticks and the ice slow-down.
  afflict(dt, p) {
    if (this.venom) { this.venom.t -= dt; if (this.venom.t <= 0) { this.venom.t = 1; this.venom.n--; this.ctx.hurt(1, null, 0); this.ctx.fx.burst(p.pos.x, p.pos.y + 1, p.pos.z, [0.7, 1, 0.2], 6, 1.5, { grav: -1, life: 0.5 }); if (this.venom.n <= 0) this.venom = null; } }
    if (this.slowT > 0) {
      this.slowT -= dt;
      const mx = p.pos.x - this.lastPos.x, mz = p.pos.z - this.lastPos.z;
      if (Math.abs(mx) < 2 && Math.abs(mz) < 2) { p.pos.x -= mx * 0.55; p.pos.z -= mz * 0.55; } // wading through frost
      if (Math.random() < dt * 10) this.ctx.fx.emit({ x: p.pos.x + rnd(-0.4, 0.4), y: p.pos.y + rnd(0, 1.6), z: p.pos.z + rnd(-0.4, 0.4), vx: 0, vy: -0.5, vz: 0, life: 0.6, color: [0.75, 0.95, 1], grav: 0, drag: 1, glow: true, size: 0.08 });
    }
    this.lastPos.copy(p.pos);
  }

  // ---------- shared movement ----------
  face(m, x, z, dt, rate = 6) { m.yaw += wrapA(Math.atan2(x - m.pos.x, z - m.pos.z) - m.yaw) * Math.min(1, dt * rate); }
  walk(m, dt, speed, dirYaw = m.yaw) {
    const nx = m.pos.x + Math.sin(dirYaw) * speed * dt, nz = m.pos.z + Math.cos(dirYaw) * speed * dt, gy = this.ground(nx, nz, m.pos.y);
    if (gy - m.pos.y > 1.15) { m.t = 0; m.yaw += rnd(1.5, 3); return false; } // a wall: turn away
    m.pos.x = nx; m.pos.z = nz;
    if (gy > m.pos.y) m.pos.y = gy; // step up
    return true;
  }
  fall(m, dt) {
    const gy = this.ground(m.pos.x, m.pos.z, m.pos.y);
    m.vel.y -= this.grav * dt; m.pos.y += m.vel.y * dt; m.pos.x += m.vel.x * dt; m.pos.z += m.vel.z * dt;
    const was = m.onGround; m.onGround = false;
    if (m.pos.y <= gy) { m.pos.y = gy; m.vel.set(0, 0, 0); m.onGround = true; if (!was) m.squash = 1; }
    return m.onGround && !was; // just landed
  }
  wander(m, dt, speed) {
    if (m.t <= 0) { m.t = rnd(1.5, 4); m.wYaW = Math.random() < 0.35 ? null : m.yaw + rnd(-1.6, 1.6); if (m.pos.distanceTo(m.home) > 24) m.wYaW = Math.atan2(m.home.x - m.pos.x, m.home.z - m.pos.z); }
    if (m.wYaW == null) return false;
    m.yaw += wrapA(m.wYaW - m.yaw) * Math.min(1, dt * 3); this.walk(m, dt, speed); return true;
  }
  hurtP(n, m, knock) { this.ctx.hurt(n, m.pos, knock); }

  // ---------- Dusthopper: hops around in long arcs; body-slams anyone who crowds it ----------
  ai_moon(m, dt, p, dist, dx, dz) {
    const landed = this.fall(m, dt);
    if (m.state === 'slam' && landed) {
      this.ctx.fx.ring(m.pos.x, m.pos.y + 0.1, m.pos.z, [0.8, 0.8, 0.85], 2.6, 0.4);
      this.ctx.fx.burst(m.pos.x, m.pos.y + 0.2, m.pos.z, [0.7, 0.7, 0.72], 14, 3, { grav: 1, life: 0.8, glow: false });
      if (Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z) < 1.9 && Math.abs(p.pos.y - m.pos.y) < 2) this.hurtP(3, m, 9);
      this.ctx.tone(90, 0.2, 'square', 0.05); m.state = 'idle'; m.t = rnd(0.8, 1.6); m.atk = rnd(2.5, 4);
    }
    if (!m.onGround) return;
    if ((dist < 5 || (m.angry && dist < 14)) && m.atk <= 0) { // leap at you
      const T = 1.1; m.state = 'slam'; m.vel.set(dx / T, this.grav * T / 2, dz / T); m.onGround = false; m.yaw = Math.atan2(dx, dz);
      this.ctx.tone(420, 0.12, 'sine', 0.04); return;
    }
    if (m.t <= 0) { m.t = rnd(1.2, 3); const a = m.pos.distanceTo(m.home) > 20 ? Math.atan2(m.home.x - m.pos.x, m.home.z - m.pos.z) : m.yaw + rnd(-1.5, 1.5); m.yaw = a; m.vel.set(Math.sin(a) * 3, rnd(6, 8), Math.cos(a) * 3); m.onGround = false; }
  }

  // ---------- Rustback: buried ambusher with a venomous tail ----------
  ai_rubra(m, dt, p, dist, dx, dz) {
    const gy = this.ground(m.pos.x, m.pos.z, m.pos.y + 1);
    if (m.state === 'buried') { m.pos.y = gy - 0.75; if (dist < 6 || m.angry) { m.state = 'erupt'; m.t = 0.5; this.ctx.tone(140, 0.3, 'sawtooth', 0.05); } return; }
    if (m.state === 'erupt') {
      m.pos.y = gy - 0.75 * (m.t / 0.5); this.face(m, p.pos.x, p.pos.z, dt, 10);
      if (Math.random() < dt * 40) this.ctx.fx.emit({ x: m.pos.x + rnd(-0.6, 0.6), y: gy + 0.1, z: m.pos.z + rnd(-0.6, 0.6), vx: rnd(-2, 2), vy: rnd(3, 6), vz: rnd(-2, 2), life: 0.7, color: [0.85, 0.35, 0.15], grav: 10, drag: 1, glow: false, size: 0.12 });
      if (m.t <= 0) { m.state = 'chase'; m.t = 8; }
      return;
    }
    m.pos.y += (gy - m.pos.y) * Math.min(1, dt * 12);
    if (m.state === 'sting') {
      if (m.t <= 0) {
        if (dist < 2.1) { this.hurtP(2, m, 5); this.venom = { n: 3, t: 1 }; this.ctx.toast('Stung! Rustback venom.'); this.ctx.fx.burst(p.pos.x, p.pos.y + 1, p.pos.z, [0.7, 1, 0.2], 10, 2.5, { life: 0.4 }); }
        this.ctx.tone(260, 0.08, 'square', 0.04); m.state = 'chase'; m.atk = 1.4;
      }
      return;
    }
    if (dist < 12) m.t = Math.max(m.t, 4);
    this.face(m, p.pos.x, p.pos.z, dt, 5);
    if (dist > 1.5) this.walk(m, dt, 3.2);
    if (dist < 1.8 && m.atk <= 0) { m.state = 'sting'; m.t = 0.35; }
    if (m.t <= 0 && dist > 10) { m.state = 'buried'; this.ctx.fx.burst(m.pos.x, gy, m.pos.z, [0.85, 0.35, 0.15], 10, 2, { grav: 8, glow: false }); }
  }

  // ---------- Bloomjelly: drifts after you humming; hit it and it blasts out pollen ----------
  ai_amora(m, dt, p, dist, dx, dz) {
    const gy = this.ground(m.pos.x, m.pos.z, m.pos.y), want = gy + 2.2 + Math.sin(m.anim * 1.3) * 0.4;
    m.pos.y += (want - m.pos.y) * Math.min(1, dt * 2);
    let sp = 0;
    if (m.state === 'flee') { m.yaw = Math.atan2(-dx, -dz); sp = 4; if (m.t <= 0) m.state = 'idle'; }
    else if (dist < 11 && dist > 3.2) { this.face(m, p.pos.x, p.pos.z, dt, 2); sp = 1.6; if (Math.random() < dt * 0.4) this.ctx.tone(rnd(500, 800), 0.25, 'sine', 0.015); }
    else if (m.t <= 0) { m.t = rnd(2, 5); m.yaw += rnd(-1.5, 1.5); }
    else sp = dist < 3.2 ? 0 : 0.8;
    if (sp) { m.pos.x += Math.sin(m.yaw) * sp * dt; m.pos.z += Math.cos(m.yaw) * sp * dt; }
  }
  pollen(m) {
    const p = this.ctx.player(), d = p.pos.distanceTo(m.pos);
    this.ctx.fx.burst(m.pos.x, m.pos.y + 1, m.pos.z, [[1, 0.9, 0.3], [1, 0.6, 0.85]], 26, 5, { grav: 0.5, life: 0.9 });
    this.ctx.fx.ring(m.pos.x, m.pos.y + 1, m.pos.z, [1, 0.8, 0.5], 4, 0.4); this.ctx.tone(900, 0.15, 'triangle', 0.05);
    if (d < 4.5) this.hurtP(1, m, 14);
    for (const o of this.list) if (o.dim === 'amora' && o.deadT < 0 && o.pos.distanceTo(m.pos) < 9) { o.state = 'flee'; o.t = 6; }
  }

  // ---------- Scrapmite: zips about in gangs, circles you and zaps ----------
  ai_rick(m, dt, p, dist, dx, dz) {
    this.fall(m, dt);
    if (m.state === 'zap') {
      if (m.t <= 0) {
        const from = m.P.spark.getWorldPosition(this.tmp), to = this.tmp2.set(p.pos.x + rnd(-0.3, 0.3), p.pos.y + 1.1, p.pos.z + rnd(-0.3, 0.3));
        const hit = Math.random() < 0.75; if (!hit) to.x += rnd(-1.5, 1.5);
        this.ctx.fx.beam(from.clone(), to.clone(), [0.5, 0.85, 1], 0.05, 0.12); this.ctx.fx.burst(to.x, to.y, to.z, [0.6, 0.9, 1], 6, 2, { grav: 2, life: 0.25 });
        this.ctx.tone(1400, 0.05, 'square', 0.03); if (hit && dist < 7) this.hurtP(1, m, 2);
        m.state = 'circle'; m.atk = rnd(1.8, 2.8);
      }
      return;
    }
    if (dist < 14 || m.angry) {
      // Circle at about 4.5 blocks, dashing in short bursts.
      m.dir = m.dir || (Math.random() < 0.5 ? 1 : -1);
      const a = Math.atan2(-dx, -dz) + m.dir * 0.5, tx = p.pos.x + Math.sin(a) * 4.5, tz = p.pos.z + Math.cos(a) * 4.5;
      this.face(m, tx, tz, dt, 8);
      if (Math.sin(m.anim * 3) > -0.3) this.walk(m, dt, 4.8);
      if (m.atk <= 0 && dist < 7) { m.state = 'zap'; m.t = 0.35; this.face(m, p.pos.x, p.pos.z, 1, 1); this.ctx.tone(2200, 0.04, 'square', 0.02); }
      return;
    }
    if (m.t <= 0) { m.t = rnd(0.6, 2); m.wYaW = m.yaw + rnd(-2, 2); m.dash = Math.random() < 0.6; }
    if (m.dash) { m.yaw += wrapA(m.wYaW - m.yaw) * Math.min(1, dt * 6); this.walk(m, dt, 4.5); }
  }

  // ---------- Glimmerhorn: keeps its distance and snipes with slowing ice shards ----------
  ai_glacia(m, dt, p, dist, dx, dz) {
    const gy = this.ground(m.pos.x, m.pos.z, m.pos.y); m.pos.y += (gy - m.pos.y) * Math.min(1, dt * 8);
    if (dist < 26 || m.angry) {
      this.face(m, p.pos.x, p.pos.z, dt, 4);
      if (dist < 9) this.walk(m, dt, 2.6, Math.atan2(-dx, -dz)); else if (dist > 18) this.walk(m, dt, 2);
      if (m.state === 'charge') {
        if (m.t <= 0) {
          const from = m.P.horn.getWorldPosition(new THREE.Vector3()), to = new THREE.Vector3(p.pos.x, p.pos.y + 1.1, p.pos.z);
          const v = to.sub(from).normalize().multiplyScalar(24);
          this.shoot('ice', from, v, 0); this.ctx.tone(1800, 0.1, 'triangle', 0.035); m.state = 'idle'; m.atk = rnd(2.2, 3.2);
        }
      } else if (m.atk <= 0) { m.state = 'charge'; m.t = 0.6; this.ctx.tone(1200, 0.5, 'sine', 0.02); }
      return;
    }
    m.state = 'idle'; this.wander(m, dt, 1.4);
  }

  // ---------- Lurkcap: a mushroom that isn't; spits clouds of spores ----------
  ai_verdant(m, dt, p, dist, dx, dz) {
    const gy = this.ground(m.pos.x, m.pos.z, m.pos.y); m.pos.y += (gy - m.pos.y) * Math.min(1, dt * 10);
    if (m.state === 'disguised') { if (dist < 4.5 || m.angry) { m.state = 'reveal'; m.t = 0.6; this.ctx.tone(300, 0.15, 'square', 0.04); setTimeout(() => this.ctx.tone(520, 0.1, 'square', 0.04), 120); } return; }
    if (m.state === 'reveal') { this.face(m, p.pos.x, p.pos.z, dt, 8); if (m.t <= 0) { m.state = 'hunt'; m.t = 15; m.atk = 0.4; } return; }
    this.face(m, p.pos.x, p.pos.z, dt, 4);
    if (dist < 14) m.t = Math.max(m.t, 5);
    if (dist > 6) this.walk(m, dt, 1.7); else if (dist < 3.5) this.walk(m, dt, 1.4, Math.atan2(-dx, -dz));
    if (m.atk <= 0 && dist < 13) {
      const from = new THREE.Vector3(m.pos.x, m.pos.y + 1.2, m.pos.z), T = 0.9, g = 14;
      const v = new THREE.Vector3((p.pos.x - from.x) / T, (p.pos.y + 0.5 - from.y) / T + g * T / 2, (p.pos.z - from.z) / T);
      this.shoot('spore', from, v, g); this.ctx.tone(180, 0.15, 'sawtooth', 0.04); m.squash = 0.8; m.spit = 0.5; m.atk = rnd(2.2, 3);
    }
    if (m.t <= 0 && dist > 12) { m.state = 'disguised'; m.angry = 0; }
  }

  // ---------- Magmaw: swims in magma, rears up and lobs fireballs; bites up close ----------
  ai_ember(m, dt, p, dist, dx, dz) {
    const w = this.ctx.world(), inPool = emberPool(w, Math.floor(m.pos.x), Math.floor(m.pos.z));
    if (inPool) m.pos.y += (POOL_Y + 0.8 - m.pos.y) * Math.min(1, dt * 6); else { const gy = this.ground(m.pos.x, m.pos.z, m.pos.y); m.pos.y += (gy - m.pos.y) * Math.min(1, dt * 8); }
    const swim = (sp, yaw) => {
      const nx = m.pos.x + Math.sin(yaw) * sp * dt, nz = m.pos.z + Math.cos(yaw) * sp * dt;
      if (emberPool(w, Math.floor(nx), Math.floor(nz)) || !inPool) { m.pos.x = nx; m.pos.z = nz; } else { m.yaw += rnd(1, 2.5); m.t = 0; }
    };
    if (m.state === 'rear') {
      this.face(m, p.pos.x, p.pos.z, dt, 6);
      if (m.t <= 0) {
        const from = new THREE.Vector3(m.pos.x + Math.sin(m.yaw) * 0.8, m.pos.y + 1, m.pos.z + Math.cos(m.yaw) * 0.8), T = Math.min(1.6, 0.6 + dist / 18), g = 16;
        const v = new THREE.Vector3((p.pos.x - from.x) / T, (p.pos.y + 0.6 - from.y) / T + g * T / 2, (p.pos.z - from.z) / T);
        this.shoot('fire', from, v, g); this.ctx.tone(110, 0.3, 'sawtooth', 0.05); m.state = 'swim'; m.atk = rnd(2.6, 3.6);
      }
      return;
    }
    if (dist < 2.4 && m.atk <= 0) { this.face(m, p.pos.x, p.pos.z, 1, 1); this.hurtP(3, m, 7); this.ctx.tone(80, 0.15, 'square', 0.06); m.squash = 1; m.atk = 1.8; m.bite = 0.3; return; }
    if (dist < 24 || m.angry) {
      if (m.atk <= 0 && dist > 3) { m.state = 'rear'; m.t = 0.7; return; }
      this.face(m, p.pos.x, p.pos.z, dt, 2); if (dist > 6) swim(inPool ? 2.2 : 1.1, m.yaw);
      return;
    }
    if (m.t <= 0) { m.t = rnd(1.5, 4); m.yaw += rnd(-1.2, 1.2); }
    swim(inPool ? 1.4 : 0.8, m.yaw);
    if (inPool && Math.random() < dt * 3) this.ctx.fx.emit({ x: m.pos.x + rnd(-0.4, 0.4), y: POOL_Y + 1.1, z: m.pos.z + rnd(-0.4, 0.4), vx: 0, vy: rnd(1, 2.5), vz: 0, life: 0.8, color: [1, rnd(0.4, 0.7), 0.1], grav: 0, drag: 1, glow: true, size: 0.1 });
  }

  // ---------- Skyray: circles high up, then dives ----------
  ai_velorum(m, dt, p, dist, dx, dz) {
    if (m.state === 'dive') {
      const to = this.tmp.set(p.pos.x - m.pos.x, p.pos.y + 1 - m.pos.y, p.pos.z - m.pos.z), d = to.length();
      m.vel.lerp(to.normalize().multiplyScalar(17), Math.min(1, dt * 2.5)); m.pos.addScaledVector(m.vel, dt);
      m.yaw = Math.atan2(m.vel.x, m.vel.z);
      if (d < 1.4) { this.hurtP(3, m, 10); this.ctx.tone(220, 0.12, 'square', 0.05); m.state = 'climb'; m.t = 2.5; }
      else if (m.t <= 0 || m.pos.y < p.pos.y - 1) { m.state = 'climb'; m.t = 2.5; }
      return;
    }
    const gy = this.ground(m.home.x, m.home.z, 70), alt = Math.max(gy, 30) + 11;
    if (m.state === 'climb') { m.vel.y += (6 - m.vel.y) * dt * 2; m.pos.addScaledVector(m.vel, dt); m.vel.x *= 0.98; m.vel.z *= 0.98; m.yaw = Math.atan2(m.vel.x, m.vel.z); if (m.t <= 0 || m.pos.y > alt) { m.state = 'idle'; m.atk = rnd(4, 6.5); m.home.set(m.pos.x, alt, m.pos.z); } return; }
    // circle round the anchor point
    m.ang += dt * 6 / m.circR;
    const tx = m.home.x + Math.cos(m.ang) * m.circR, tz = m.home.z + Math.sin(m.ang) * m.circR;
    m.vel.set(tx - m.pos.x, alt - m.pos.y, tz - m.pos.z).multiplyScalar(1.5); m.pos.addScaledVector(m.vel, dt); m.yaw = Math.atan2(m.vel.x, m.vel.z);
    if (dist < 22) m.home.lerp(this.tmp.set(p.pos.x, alt, p.pos.z), dt * 0.25);
    if (dist < 18 && m.atk <= 0 && p.pos.y < m.pos.y) { m.state = 'dive'; m.t = 2.6; this.ctx.tone(700, 0.3, 'sine', 0.03); }
  }

  // Lines said once per creature type, or no more often than every few seconds.
  meet(dim, text) { const F = this.ctx.flags && this.ctx.flags(); if (!F || F['meet_' + dim]) return; F['meet_' + dim] = 1; this.ctx.toast(text); }
  say(text, cool) { const now = performance.now(); if (now < (this.sayT || 0)) return; this.sayT = now + cool * 1000; this.ctx.toast(text); }

  // ---------- Anunnaki: a council of gods; they watch you, and if you strike one, the council decrees your fate ----------
  ai_kessa(m, dt, p, dist, dx, dz) {
    const gy = this.ground(m.pos.x, m.pos.z, m.pos.y + 1); m.pos.y += (gy - m.pos.y) * Math.min(1, dt * 8);
    if (m.state === 'decree') {
      this.face(m, p.pos.x, p.pos.z, dt, 4); const mk = m.mark, fx = this.ctx.fx;
      if ((m.ringT = (m.ringT || 0) - dt) <= 0) { m.ringT = 0.22; fx.ring(mk.x, mk.y + 0.1, mk.z, [1, 0.8, 0.25], 2.4 * (0.6 + 0.4 * m.t / 1.3), 0.3); }
      if (m.t <= 0) {
        fx.beam(new THREE.Vector3(mk.x, mk.y + 16, mk.z), new THREE.Vector3(mk.x, mk.y, mk.z), [1, 0.85, 0.3], 0.4, 0.35);
        fx.burst(mk.x, mk.y + 0.3, mk.z, [[1, 0.85, 0.3], [1, 1, 0.8]], 26, 5, { grav: 3, life: 0.7 }); fx.ring(mk.x, mk.y + 0.1, mk.z, [1, 0.9, 0.4], 3.2, 0.4);
        this.ctx.tone(90, 0.4, 'sawtooth', 0.06);
        if (Math.hypot(p.pos.x - mk.x, p.pos.z - mk.z) < 2.3 && Math.abs(p.pos.y - mk.y) < 3) this.hurtP(4, { pos: mk }, 9);
        m.state = 'idle'; m.atk = rnd(3, 4.5);
      }
      return;
    }
    if (m.angry > 0 && dist < 32) {
      this.face(m, p.pos.x, p.pos.z, dt, 3); if (dist > 11) this.walk(m, dt, 1.5);
      if (m.atk <= 0) {
        m.state = 'decree'; m.t = 1.3; m.ringT = 0; m.mark = new THREE.Vector3(p.pos.x, this.ground(p.pos.x, p.pos.z, p.pos.y + 1), p.pos.z);
        this.ctx.tone(220, 1.2, 'sine', 0.03); this.say(pick(DECREE_LINES), 9);
      }
      return;
    }
    if (dist < 7) { m.state = 'gaze'; this.face(m, p.pos.x, p.pos.z, dt, 2); this.say(pick(ANUNNAKI_LINES), 35); return; }
    m.state = 'idle'; this.wander(m, dt, 0.8);
  }

  // ---------- Tumblebug: sits curled up like a boulder, grazes frost, and bowls itself at you ----------
  ai_tumble(m, dt, p, dist, dx, dz) {
    const fx = this.ctx.fx;
    if (m.state === 'roll') {
      const sp = 9.5, nx = m.pos.x + Math.sin(m.rollYaw) * sp * dt, nz = m.pos.z + Math.cos(m.rollYaw) * sp * dt, gy = this.ground(nx, nz, m.pos.y);
      if (gy - m.pos.y > 1.15) { // smacked into a wall: dazed
        m.state = 'dizzy'; m.t = 2.6; m.squash = 1; fx.burst(m.pos.x, m.pos.y + 0.5, m.pos.z, [0.7, 0.68, 0.64], 14, 3, { grav: 4, glow: false, life: 0.6 }); this.ctx.tone(70, 0.25, 'square', 0.06); return;
      }
      m.pos.x = nx; m.pos.z = nz; m.yaw = m.rollYaw;
      if (gy > m.pos.y) { m.pos.y = gy; if (m.onGround) { m.vel.y = 3.5; m.onGround = false; } } // bumps fling it into a hop
      this.fall(m, dt);
      if (!m.hitP && Math.hypot(p.pos.x - m.pos.x, p.pos.z - m.pos.z) < 1.3 && Math.abs(p.pos.y - m.pos.y) < 1.6) { m.hitP = true; this.hurtP(3, m, 11); this.ctx.tone(110, 0.15, 'square', 0.06); }
      if (m.onGround && Math.random() < dt * 20) fx.emit({ x: m.pos.x + rnd(-0.4, 0.4), y: m.pos.y + 0.1, z: m.pos.z + rnd(-0.4, 0.4), vx: rnd(-1, 1), vy: rnd(0.5, 1.5), vz: rnd(-1, 1), life: 0.6, color: [0.6, 0.57, 0.53], grav: 1, drag: 1.5, glow: false, size: 0.12 });
      if (m.t <= 0) { m.state = 'graze'; m.t = rnd(2, 4); m.atk = rnd(2.5, 4); }
      return;
    }
    this.fall(m, dt);
    if (m.state === 'dizzy') {
      if (Math.random() < dt * 6) { const a = m.anim * 5; fx.emit({ x: m.pos.x + Math.cos(a) * 0.5, y: m.pos.y + 1.1, z: m.pos.z + Math.sin(a) * 0.5, vx: 0, vy: 0.3, vz: 0, life: 0.5, color: [1, 0.95, 0.4], grav: 0, drag: 1, glow: true, size: 0.12 }); }
      if (m.t <= 0) { m.state = 'graze'; m.t = 3; m.atk = rnd(1.5, 3); }
      return;
    }
    if (m.state === 'aim') { this.face(m, p.pos.x, p.pos.z, dt, 8); if (m.t <= 0) { m.state = 'roll'; m.t = 2.4; m.rollYaw = m.yaw; m.hitP = false; this.ctx.tone(160, 0.3, 'sawtooth', 0.04); } return; }
    if (m.state === 'rock') { if (dist < 6.5 || m.angry) { m.state = 'aim'; m.t = 0.55; this.ctx.tone(300, 0.1, 'triangle', 0.04); } else if (m.t <= 0) { m.state = 'graze'; m.t = rnd(4, 8); } return; }
    if ((dist < 12 || (m.angry && dist < 20)) && m.atk <= 0) { m.state = 'aim'; m.t = 0.55; return; }
    if (m.t <= 0 && Math.random() < 0.4) { m.state = 'rock'; m.t = rnd(5, 10); return; }
    this.wander(m, dt, 1.3);
  }

  // ---------- Nordic: calm visitors who heal you and speak in your head; they won't fight, but they shield, vanish and lift you ----------
  ai_halo(m, dt, p, dist, dx, dz) {
    const gy = this.ground(m.pos.x, m.pos.z, m.pos.y + 1); m.pos.y += (gy + 0.12 + Math.sin(m.anim * 1.4) * 0.05 - m.pos.y) * Math.min(1, dt * 6); // they float a hair off the ground
    m.shieldT = Math.max(0, m.shieldT - dt);
    if (m.tpT > 0 && (m.tpT -= dt) <= 0) this.blink(m);
    if (m.state === 'lift') { this.face(m, p.pos.x, p.pos.z, dt, 8); if (m.t <= 0) m.state = 'idle'; return; }
    if (m.angry > 0) {
      this.face(m, p.pos.x, p.pos.z, dt, 5); if (dist < 7) this.walk(m, dt, 2.2, Math.atan2(-dx, -dz));
      if (m.atk <= 0 && dist < 14) {
        const fx = this.ctx.fx; m.state = 'lift'; m.t = 0.9; m.atk = rnd(5, 7);
        fx.beam(new THREE.Vector3(m.pos.x, m.pos.y + 1.6, m.pos.z), new THREE.Vector3(p.pos.x, p.pos.y + 0.9, p.pos.z), [0.6, 0.85, 1], 0.08, 0.5);
        fx.ring(p.pos.x, p.pos.y + 0.1, p.pos.z, [0.6, 0.85, 1], 2, 0.5); if (p.vel) p.vel.y = 9; this.ctx.tone(520, 0.5, 'sine', 0.03);
        this.say('Your feet leave the ground. A Nordic is holding you up with a thought.', 6);
      }
      return;
    }
    m.state = 'idle';
    if (dist < 9) {
      this.face(m, p.pos.x, p.pos.z, dt, 3);
      if (dist < 6 && (m.healT -= dt) <= 0 && p.health > 0 && p.health < 20 && this.ctx.heal) {
        m.healT = 3; this.ctx.heal(1); this.ctx.fx.burst(p.pos.x, p.pos.y + 1, p.pos.z, [0.7, 0.9, 1], 8, 1.2, { grav: -1, life: 0.6 });
      }
      if (dist < 8) this.say(pick(NORDIC_LINES), 30);
      return;
    }
    this.wander(m, dt, 1.0);
  }
  blink(m) { // vanish in a flash and reappear a little way off
    const fx = this.ctx.fx, w = this.ctx.world();
    fx.burst(m.pos.x, m.pos.y + 1.1, m.pos.z, [[1, 1, 1], [0.6, 0.85, 1]], 22, 4, { grav: 0, life: 0.5 });
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * PI * 2, d = rnd(9, 15), x = m.pos.x + Math.cos(a) * d, z = m.pos.z + Math.sin(a) * d;
      if (!w.isLoaded(x, z)) continue; m.pos.set(x, this.ground(x, z, m.pos.y + 6), z); break;
    }
    fx.burst(m.pos.x, m.pos.y + 1.1, m.pos.z, [[1, 1, 1], [0.6, 0.85, 1]], 22, 4, { grav: 0, life: 0.5 }); this.ctx.tone(1600, 0.2, 'sine', 0.03);
  }

  // ---------- projectiles and spore clouds ----------
  shoot(kind, from, vel, grav) {
    const col = kind === 'ice' ? 0xbff0ff : kind === 'fire' ? 0xff6a10 : 0x9ad84a, s = kind === 'ice' ? 0.22 : 0.4;
    const mesh = new THREE.Mesh(GEO, mat(col, 1, kind === 'spore' ? 0.85 : 1)); mesh.scale.set(s, s, kind === 'ice' ? 0.6 : s); mesh.position.copy(from);
    this.scene.add(mesh); this.shots.push({ kind, pos: from.clone(), vel: vel.clone(), grav, mesh, life: 4 });
  }
  updateShots(dt, p, playing) {
    const ctx = this.ctx, w = ctx.world();
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.life -= dt; s.vel.y -= s.grav * dt; s.pos.addScaledVector(s.vel, dt);
      s.mesh.position.copy(s.pos); s.mesh.lookAt(this.tmp.copy(s.pos).add(s.vel)); s.mesh.rotation.z += dt * 8;
      const c = s.kind === 'ice' ? [0.7, 0.95, 1] : s.kind === 'fire' ? [1, rnd(0.3, 0.7), 0.1] : [0.6, 0.9, 0.3];
      if (Math.random() < dt * 30) ctx.fx.emit({ x: s.pos.x, y: s.pos.y, z: s.pos.z, vx: rnd(-0.4, 0.4), vy: rnd(-0.4, 0.4), vz: rnd(-0.4, 0.4), life: 0.4, color: c, grav: 0, drag: 2, glow: true, size: 0.1 });
      const dp = Math.hypot(p.pos.x - s.pos.x, p.pos.y + 0.9 - s.pos.y, p.pos.z - s.pos.z);
      const hitP = playing && dp < (s.kind === 'ice' ? 0.9 : 1.1), hitW = w.isSolid(Math.floor(s.pos.x), Math.floor(s.pos.y), Math.floor(s.pos.z));
      if (hitP || hitW || s.life <= 0) {
        if (s.kind === 'ice') { ctx.fx.burst(s.pos.x, s.pos.y, s.pos.z, [0.8, 0.95, 1], 10, 2.5, { grav: 6, life: 0.4 }); ctx.tone(2400, 0.05, 'triangle', 0.03); if (hitP) { ctx.hurt(2, s.pos, 3); this.slowT = 2.2; } }
        else if (s.kind === 'fire') {
          ctx.fx.burst(s.pos.x, s.pos.y, s.pos.z, [[1, 0.5, 0.1], [1, 0.85, 0.3]], 22, 5, { grav: 2, life: 0.6 }); ctx.fx.ring(s.pos.x, s.pos.y, s.pos.z, [1, 0.5, 0.1], 2.4, 0.35); ctx.tone(60, 0.3, 'sawtooth', 0.06);
          if (playing && dp < 2.4) ctx.hurt(3, s.pos, 8);
        } else this.clouds.push({ x: s.pos.x, y: s.pos.y, z: s.pos.z, t: 4, tick: 0.2 });
        this.scene.remove(s.mesh); this.shots.splice(i, 1);
      }
    }
  }
  updateClouds(dt, p, playing) {
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const c = this.clouds[i]; c.t -= dt; c.tick -= dt;
      for (let k = 0; k < 2; k++) this.ctx.fx.emit({ x: c.x + rnd(-2, 2), y: c.y + rnd(-0.3, 1.2), z: c.z + rnd(-2, 2), vx: rnd(-0.3, 0.3), vy: rnd(0.1, 0.5), vz: rnd(-0.3, 0.3), life: 1, color: Math.random() < 0.5 ? [0.55, 0.85, 0.3] : [0.75, 0.95, 0.45], grav: 0, drag: 1, glow: false, size: 0.22 });
      if (playing && c.tick <= 0 && Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < 2.4 && Math.abs(p.pos.y - c.y) < 2.5) { c.tick = 0.8; this.ctx.hurt(1, null, 0); }
      if (c.t <= 0) this.clouds.splice(i, 1);
    }
  }

  // ---------- being hit (routed from main.js powerCtx) ----------
  raycast(o, dir, maxD) {
    let best = null, bd = maxD;
    for (const m of this.list) {
      if (m.deadT >= 0 || m.pos.distanceTo(o) > maxD + 3) continue;
      const hw = m.info.w / 2, buried = m.state === 'buried', y0 = buried ? m.pos.y + 0.5 : m.pos.y, y1 = m.pos.y + (buried ? 1.6 : m.h);
      const min = [m.pos.x - hw, y0, m.pos.z - hw], max = [m.pos.x + hw, y1, m.pos.z + hw];
      let t0 = 0, t1 = bd, ok = true; const oo = [o.x, o.y, o.z], dd = [dir.x, dir.y, dir.z];
      for (let i = 0; i < 3; i++) {
        if (Math.abs(dd[i]) < 1e-8) { if (oo[i] < min[i] || oo[i] > max[i]) { ok = false; break; } continue; }
        let a = (min[i] - oo[i]) / dd[i], b = (max[i] - oo[i]) / dd[i]; if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 < bd) { bd = t0; best = m; }
    }
    return best ? { mob: best, dist: bd } : null;
  }
  near(x, y, z, r) { return this.list.filter(m => m.deadT < 0 && Math.hypot(m.pos.x - x, m.pos.y + m.h / 2 - y, m.pos.z - z) < r + 0.5); }
  hit(m, dmg, from, knock = 6) {
    if (m.deadT >= 0) return;
    const ctx = this.ctx;
    if (m.dim === 'halo') { // a Nordic's shield soaks the next hits, then it blinks away
      if (m.shieldT > 0) { ctx.fx.ring(m.pos.x, m.pos.y + 1.1, m.pos.z, [0.6, 0.85, 1], 1.4, 0.3); ctx.tone(1800, 0.06, 'sine', 0.03); m.angry = 12; return; }
      m.shieldT = 1.4; m.tpT = 0.5;
    }
    if (m.dim === 'tumble') { if (m.state === 'dizzy') dmg *= 2; else if (m.state === 'rock' || m.state === 'roll') dmg *= 0.5; }
    if (m.dim === 'kessa') { if (!(m.angry > 0)) this.say('You struck a god. The whole council turns to face you.', 4); for (const o of this.list) if (o.dim === 'kessa' && o !== m && o.deadT < 0 && o.pos.distanceTo(m.pos) < 26) o.angry = 12; }
    m.hp -= dmg; m.squash = 1; m.angry = 12;
    ctx.fx.burst(m.pos.x, m.pos.y + m.h * 0.6, m.pos.z, [1, 0.5, 0.5], 6, 2, { grav: 3, life: 0.3 });
    ctx.tone(m.dim === 'rick' ? 600 : 300 + Math.random() * 200, 0.08, m.dim === 'rick' ? 'square' : 'triangle', 0.04);
    if (from) { const fx = Array.isArray(from) ? from[0] : from.x, fz = Array.isArray(from) ? from[2] : from.z, dx = m.pos.x - fx, dz = m.pos.z - fz, l = Math.hypot(dx, dz) || 1; m.knock.set(dx / l * Math.min(10, knock), 0, dz / l * Math.min(10, knock)); }
    if (m.dim === 'amora') this.pollen(m);
    if (m.dim === 'rubra' && m.state === 'buried') { m.state = 'erupt'; m.t = 0.3; }
    if (m.dim === 'verdant' && m.state === 'disguised') { m.state = 'reveal'; m.t = 0.3; }
    if (m.dim === 'moon') m.atk = Math.min(m.atk, 0.4);
    if (m.hp > 0) return;
    m.deadT = 0;
    ctx.fx.burst(m.pos.x, m.pos.y + m.h * 0.5, m.pos.z, [[1, 1, 1], PLANETS[m.dim].atmo], 18, 3.5, { grav: 4, life: 0.7 });
    ctx.tone(200, 0.25, 'sine', 0.05); setTimeout(() => ctx.tone(130, 0.3, 'sine', 0.04), 150);
    for (const [id, n, ch] of SPECIES[m.dim].drops || []) if (Math.random() < ch) ctx.drop(id, n, m.pos.x, m.pos.y + 0.5, m.pos.z);
    const F = ctx.flags && ctx.flags(); if (F) { const k = 'xeno_' + m.dim; if (!F[k]) { F[k] = 1; ctx.toast(`You beat ${/^[AEIOU]/.test(m.name) ? 'an' : 'a'} ${m.name}!`); } }
  }
}
