// Rick's ship: a garage-built junk saucer. A lens hull of mismatched patched panels, an open two-seat cockpit
// behind a taped-up windscreen, a roll-cage hoop, twin copper exhausts, scrap-plate fins, a spinning ring of
// vents underneath and four fold-up landing legs. It is a real model (boxes, balls, cylinders, rings), baked
// into one mesh per joint and per material so it costs only a handful of draw calls.
// It is parked in the Junkhalo garage yard. Walk up and press H to climb in, then:
//   on the ground it hover-drives (W/S, A/D slide, mouse steers), Space lifts off, Shift sets it down;
//   in the sky it flies where you look; fly high enough and you are in space (voyage.js does the trip);
//   in space it flies like the UFOs; fly into a planet and it lands there with you in it. H again to get out.
// Other players see the ship you fly (it rides along in your net state as `js`).
import * as THREE from '../vendor/three.module.min.js';
import { SOLID, BLOCKS, LIQUID } from './blocks.js';

const PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const damp = (k, dt) => 1 - Math.exp(-k * dt);
const PARK_H = 2.2, HOVER_H = 1.6;                    // hull centre above the ground: on its legs / hovering
const HOME = { dim: 'rick', x: 10, y: 35 + PARK_H, z: 6, h: -PI / 2 }; // the garage yard, nose toward +x
const SEAT = new THREE.Vector3(-0.62, 0.68, 0.5);       // the driver's seat (left), in body space
const PSEAT = new THREE.Vector3(0.62, 0.68, 0.5);       // the passenger seat (right): where you sit when Rick drives
const CRUISE = 86;                                      // autopilot cruising height: above every block in a world
const KEY = 'bh_junkship';

// ---------- shapes, little pixel textures and the bake (one mesh per joint per material) ----------
const SHAPES = {
  box: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), sph: new THREE.SphereGeometry(0.5, 16, 9).toNonIndexed(),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 14).toNonIndexed(), cone: new THREE.ConeGeometry(0.5, 1, 10).toNonIndexed(),
  tor: new THREE.TorusGeometry(0.5, 0.06, 6, 28).toNonIndexed(),
};
const TEXDRAW = {
  plate(px) { // riveted panels with seams and a bit of grime
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const sx = x % 32, sy = y % 16, seam = sx === 0 || sy === 0, rivet = (sx === 2 || sx === 29) && (sy === 3 || sy === 12);
      px(x, y, seam ? 0.62 : rivet ? 1 : 0.9 + ((x * 7 + y * 13) % 5) * 0.02 + (Math.random() < 0.04 ? -0.1 : 0));
    }
  },
  rust(px) { // blotchy, pitted scrap
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) px(x, y, 0.7 + Math.sin(x * 0.9) * Math.cos(y * 0.7) * 0.12 + Math.random() * 0.16);
  },
  tread(px) { for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) px(x, y, (x + y) % 6 < 2 ? 0.6 : 0.9); },
};
const TEX = {};
function tex(name) {
  if (TEX[name]) return TEX[name];
  const cv = document.createElement('canvas'); cv.width = cv.height = 32; const c2 = cv.getContext('2d'), im = c2.createImageData(32, 32);
  TEXDRAW[name]((x, y, v) => { const i = (y * 32 + x) * 4, b = clamp(v * 255, 0, 255); im.data[i] = im.data[i + 1] = im.data[i + 2] = b; im.data[i + 3] = 255; });
  c2.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.magFilter = t.minFilter = THREE.NearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if ('colorSpace' in t) t.colorSpace = THREE.SRGBColorSpace;
  return (TEX[name] = t);
}
const MATS = new Map();
function kindMat(kind) {
  if (!MATS.has(kind)) MATS.set(kind, kind === 'g' ? new THREE.MeshBasicMaterial({ vertexColors: true })
    : kind === 'a' ? new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
    : kind[0] === 'x' ? new THREE.MeshLambertMaterial({ vertexColors: true, map: tex(kind.slice(1)) })
    : kind === 'p' ? new THREE.MeshLambertMaterial({ vertexColors: true })
    : new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: +kind.slice(1), depthWrite: false, side: THREE.DoubleSide }));
  return MATS.get(kind);
}
// o: e (glows), a (additive glow), op (see-through), tx (texture), rx/ry/rz
function part(par, g, w, h, d, c, x, y, z, o = {}) {
  (par.userData.parts || (par.userData.parts = [])).push({ g, w, h, d, c, x, y, z, rx: o.rx || 0, ry: o.ry || 0, rz: o.rz || 0, kind: o.a ? 'a' : o.e ? 'g' : o.op ? 't' + o.op : o.tx ? 'x' + o.tx : 'p' });
}
const box = (p, ...a) => part(p, 'box', ...a), ball = (p, ...a) => part(p, 'sph', ...a), cyl = (p, ...a) => part(p, 'cyl', ...a), cone = (p, ...a) => part(p, 'cone', ...a), ring = (p, ...a) => part(p, 'tor', ...a);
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
        const G = SHAPES[p.g], gp = G.attributes.position, gn = G.attributes.normal, gu = G.attributes.uv;
        if (uv) { const k = Math.max(p.w, p.h, p.d) * 0.4; for (let i = 0; i < gu.count; i++) { uv[(o + i) * 2] = gu.getX(i) * k; uv[(o + i) * 2 + 1] = gu.getY(i) * k * 0.5; } }
        _M.compose(_V.set(p.x, p.y, p.z), _Q.setFromEuler(_E.set(p.rx, p.ry, p.rz)), _S.set(p.w, p.h, p.d)); _N.getNormalMatrix(_M); _C.setHex(p.c);
        for (let i = 0; i < gp.count; i++, o++) {
          _V.fromBufferAttribute(gp, i).applyMatrix4(_M); pos[o * 3] = _V.x; pos[o * 3 + 1] = _V.y; pos[o * 3 + 2] = _V.z;
          _V.fromBufferAttribute(gn, i).applyMatrix3(_N).normalize(); nor[o * 3] = _V.x; nor[o * 3 + 1] = _V.y; nor[o * 3 + 2] = _V.z;
          col[o * 3] = _C.r; col[o * 3 + 1] = _C.g; col[o * 3 + 2] = _C.b;
        }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); if (uv) geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      const m = new THREE.Mesh(geo, kindMat(kind)); if (kind === 'a' || kind[0] === 't') m.renderOrder = 3; node.add(m);
    }
    delete node.userData.parts;
  }
}

// ---------- the model (nose toward -z, hull centre at the origin) ----------
const HULL = 0xb0b6bd, HULL2 = 0x868d96, UNDER = 0x555a62, DARK = 0x26282d, DASH = 0x3a3e44, PIPE = 0xb23b2d, COPPER = 0xb8763e,
  RUST = 0xa5582e, TEAL = 0x4f8c85, YEL = 0xd8b03c, LILAC = 0x7c6c9c, SEATC = 0x6d3b27, TAPE = 0xc9c9c4, GLOW = 0x7dffa4, CYAN = 0x8ff4ff, HEAD = 0xfff0b4;
const RX = 3.2, RZ = 3.7, RH = 0.65;                     // the hull lens: half-width, half-length, half-height
const hullY = (x, z) => { const u = 1 - (x / RX) ** 2 - (z / RZ) ** 2; return u > 0 ? RH * Math.sqrt(u) : 0; };
// a flat plate lying on the curved top of the hull
function patch(par, w, d, c, x, z, o = {}) {
  const f = Math.max(0.05, Math.sqrt(Math.max(0, 1 - (x / RX) ** 2 - (z / RZ) ** 2)));
  const gx = -RH * (x / (RX * RX)) / f, gz = -RH * (z / (RZ * RZ)) / f;
  box(par, w, 0.05, d, c, x, hullY(x, z) + 0.03, z, { rx: -Math.atan(gz), rz: Math.atan(gx), ry: o.ry || 0, tx: o.tx });
}
export function buildJunkship() {
  const root = new THREE.Group(), P = {};
  const body = P.body = piv(root, 0, 0, 0);
  // Hull: the lens, a rim band of welded plate round its waist, a darker belly.
  ball(body, RX * 2, RH * 2, RZ * 2, HULL, 0, 0, 0, { tx: 'plate' });
  cyl(body, 6.72, 0.32, 7.72, HULL2, 0, 0.02, 0, { tx: 'plate' });
  ball(body, 5.4, 1.0, 6.2, UNDER, 0, -0.3, 0, { tx: 'rust' });
  for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; box(body, 0.22, 0.36, 0.22, HULL2, Math.cos(a) * 3.38, 0.02, Math.sin(a) * 3.86, { ry: -a }); } // bumper studs
  // Mismatched scrap patches welded on the rim band and the top, with rivets.
  for (const [a, c, w] of [[0.5, RUST, 1.2], [1.9, TEAL, 0.9], [2.7, YEL, 1.0], [3.9, LILAC, 1.3], [4.7, RUST, 0.8], [5.6, TEAL, 1.1]]) {
    const x = Math.cos(a) * 3.37, z = Math.sin(a) * 3.87, nx = Math.cos(a) / 3.37, nz = Math.sin(a) / 3.87, ry = Math.atan2(nx, nz);
    box(body, w, 0.3, 0.06, c, x, 0.03, z, { ry, tx: 'rust' });
    for (const s of [-1, 1]) ball(body, 0.07, 0.07, 0.07, 0xd0d0d0, x + Math.cos(ry) * s * w * 0.42 + nx * 0.4, 0.03, z - Math.sin(ry) * s * w * 0.42 + nz * 0.4);
  }
  patch(body, 1.0, 0.8, RUST, -2.0, -1.9, { tx: 'rust' }); patch(body, 0.8, 1.0, TEAL, 2.05, -1.6, { ry: 0.3, tx: 'rust' });
  patch(body, 0.9, 0.7, YEL, 0.0, -2.75); patch(body, 0.18, 0.72, DARK, -0.22, -2.75, { ry: 0.6 }); patch(body, 0.18, 0.72, DARK, 0.22, -2.75, { ry: 0.6 }); // hazard stripes
  patch(body, 0.7, 0.9, LILAC, -2.4, 0.5, { tx: 'rust' }); patch(body, 1.1, 0.6, HULL2, 1.2, 2.7, { ry: -0.2, tx: 'plate' });
  // Cockpit: a rubber-matted deck inside a black coaming ring, two bucket seats (one taped up), dash, yoke.
  cyl(body, 3.3, 0.16, 4.1, 0x404248, 0, 0.6, 0.25, { tx: 'tread' });
  ring(body, 3.45, 4.25, 2.2, 0x1c1d21, 0, 0.7, 0.25, { rx: PI / 2 });
  for (const s of [-1, 1]) {
    const x = s * 0.62;
    box(body, 0.95, 0.28, 0.9, SEATC, x, 0.82, 0.5); box(body, 0.95, 1.05, 0.22, SEATC, x, 1.32, 1.0, { rx: 0.2 });
    box(body, 0.75, 0.22, 0.2, SEATC, x, 1.92, 1.1, { rx: 0.2 }); // headrest
    if (s > 0) { box(body, 0.2, 1.07, 0.24, TAPE, x + 0.18, 1.32, 1.0, { rx: 0.2 }); box(body, 0.97, 0.12, 0.24, TAPE, x, 1.5, 0.96, { rx: 0.2 }); }
  }
  box(body, 0.22, 0.4, 0.8, DASH, 0, 0.9, 0.45); ball(body, 0.18, 0.18, 0.18, 0xe04030, 0, 1.14, 0.25); // gear stick between the seats
  box(body, 2.9, 0.42, 0.6, DASH, 0, 0.98, -1.15, { rx: -0.3 });
  box(body, 0.62, 0.34, 0.05, 0x55ff99, 0, 1.14, -0.88, { rx: -0.3, e: 1 });                                 // a little glowing screen
  for (const [x, c] of [[-1.1, 0xffb040], [-0.8, GLOW], [0.7, 0xff5040], [1.0, CYAN], [1.25, 0xffb040]]) box(body, 0.14, 0.1, 0.05, c, x, 1.16, -0.9, { rx: -0.3, e: 1 });
  P.yoke = piv(body, -0.62, 1.0, -0.78);
  cyl(P.yoke, 0.08, 0.5, 0.08, DARK, 0, 0.04, 0.12, { rx: 1.0 }); ring(P.yoke, 0.62, 0.62, 2, 0x18191c, 0, 0.2, 0.32, { rx: -0.6 }); box(P.yoke, 0.5, 0.06, 0.06, 0x18191c, 0, 0.2, 0.32, { rx: -0.6 });
  // Windscreen: tinted glass leaning back in a red pipe frame, one corner taped where it cracked.
  box(body, 3.0, 0.9, 0.05, 0x9fd8ff, 0, 1.36, -1.6, { rx: -0.55, op: 0.3 });
  box(body, 3.12, 0.09, 0.09, PIPE, 0, 1.75, -1.4); for (const s of [-1, 1]) box(body, 0.09, 1.0, 0.09, PIPE, s * 1.52, 1.34, -1.6, { rx: -0.55 });
  box(body, 0.5, 0.1, 0.07, TAPE, 0.9, 1.5, -1.5, { rx: -0.55, rz: 0.6 }); box(body, 0.5, 0.1, 0.07, TAPE, 0.9, 1.5, -1.5, { rx: -0.55, rz: -0.6 });
  // Roll-cage hoop behind the seats.
  ring(body, 3.0, 2.5, 1.6, PIPE, 0, 0.72, 1.55);
  // Engine pod and twin copper exhausts with glowing nozzles.
  box(body, 2.4, 0.9, 1.4, HULL2, 0, 0.72, 2.5, { tx: 'plate' });
  for (let i = 0; i < 4; i++) box(body, 2.0, 0.07, 0.1, DARK, 0, 1.19, 2.0 + i * 0.3);
  ball(body, 0.36, 0.36, 0.36, YEL, 0.9, 1.22, 2.9); // an oil cap
  for (const s of [-1, 1]) {
    cyl(body, 0.9, 1.8, 0.9, COPPER, s * 0.78, 0.62, 3.35, { rx: PI / 2 });
    ring(body, 0.98, 0.98, 2.2, DARK, s * 0.78, 0.62, 4.24); ring(body, 0.98, 0.98, 2.2, DARK, s * 0.78, 0.62, 2.9);
    cyl(body, 0.72, 0.05, 0.72, GLOW, s * 0.78, 0.62, 4.25, { rx: PI / 2, e: 1 });
  }
  P.flames = [];
  for (const s of [-1, 1]) {
    const f = piv(body, s * 0.78, 0.62, 4.27);
    cone(f, 0.55, 1, 0.55, 0xd8ffe4, 0, 0, 0.5, { rx: PI / 2, a: 1 }); cone(f, 0.8, 1.5, 0.8, 0x3fe0a0, 0, 0, 0.75, { rx: PI / 2, a: 1 });
    P.flames.push(f);
  }
  // Scrap-plate fins with nav lights (red left, green right): they flap when you bank.
  P.fins = [];
  for (const s of [-1, 1]) {
    const f = piv(body, s * 3.05, 0.25, 1.9);
    box(f, 1.5, 0.08, 1.7, s < 0 ? RUST : TEAL, s * 0.62, 0.22, 0, { rz: s * 0.35, tx: 'rust' });
    box(f, 0.09, 0.14, 1.72, DARK, s * 1.35, 0.48, 0, { rz: s * 0.35 });
    ball(f, 0.2, 0.2, 0.2, s < 0 ? 0xff4848 : 0x58ff78, s * 1.38, 0.55, 0.75, { e: 1 });
    P.fins.push(f);
  }
  // Headlights in the nose.
  for (const s of [-1, 1]) { cyl(body, 0.56, 0.32, 0.56, DARK, s * 1.45, 0.05, -3.47, { rx: PI / 2 }); cyl(body, 0.42, 0.06, 0.42, HEAD, s * 1.45, 0.05, -3.64, { rx: PI / 2, e: 1 }); }
  // A strapped-on fuel canister.
  cyl(body, 0.52, 1.3, 0.52, 0xc23b2b, 2.15, hullY(2.15, 1.0) + 0.24, 1.0, { rz: PI / 2 });
  for (const x of [1.75, 2.55]) box(body, 0.08, 0.58, 0.58, DARK, x, hullY(2.15, 1.0) + 0.24, 1.0);
  cyl(body, 0.12, 0.2, 0.12, 0xd0d0d0, 2.15, hullY(2.15, 1.0) + 0.55, 1.0);
  // Whip antenna with a glowing ball: two joints so it can wobble.
  P.ant1 = piv(body, -2.2, hullY(2.2, 1.9) + 0.02, 1.9); cyl(P.ant1, 0.07, 0.3, 0.07, DARK, 0, 0.15, 0); cyl(P.ant1, 0.05, 1.3, 0.05, 0xa8a8a8, 0, 0.9, 0);
  P.ant2 = piv(P.ant1, 0, 1.55, 0); cyl(P.ant2, 0.035, 0.7, 0.035, 0xa8a8a8, 0, 0.35, 0); ball(P.ant2, 0.24, 0.24, 0.24, GLOW, 0, 0.78, 0, { e: 1 });
  // Underneath: a glowing core and a ring of vents that spins up when it flies.
  ball(body, 1.2, 0.5, 1.2, GLOW, 0, -0.78, 0, { e: 1 });
  P.ring = piv(body, 0, -0.72, 0);
  ring(P.ring, 4.6, 4.6, 2.4, DARK, 0, 0, 0, { rx: PI / 2 });
  for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2; box(P.ring, 0.55, 0.08, 0.26, CYAN, Math.cos(a) * 2.0, -0.04, Math.sin(a) * 2.0, { ry: -a, e: 1 }); }
  // A soft glow under the hull when it hovers.
  P.wash = piv(root, 0, -1.5, 0); cyl(P.wash, 4.5, 0.02, 4.5, 0x2a6a4c, 0, 0, 0, { a: 1 });
  // Four fold-up landing legs: hip (strut) and knee (lower strut and a fat rubber foot).
  P.legs = [];
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const hip = piv(body, sx * 2.05, -0.3, sz * 2.3), knee = piv(hip, 0, -1.0, 0);
    cyl(hip, 0.22, 0.3, 0.22, DARK, 0, 0, 0); cyl(hip, 0.18, 1.05, 0.18, 0x5a5f66, 0, -0.5, 0, { tx: 'plate' });
    ball(knee, 0.24, 0.24, 0.24, DARK, 0, 0, 0); cyl(knee, 0.13, 0.75, 0.13, 0xa0a4aa, 0, -0.38, 0); ball(knee, 0.55, 0.24, 0.55, 0x1c1d21, 0, -0.8, 0);
    P.legs.push({ hip, knee, sx, sz });
  }
  bake(root);
  return { root, P };
}

// ---------- the Blender model (models/junkship.json, made by models/junkship_blender.py) ----------
// Joints with pivots, and per joint one mesh per material kind (colours are palette indices). Until it has
// loaded (or if it can't), the box-built model above is used.
let MODEL = null, modelReady = null;
const BMATS = {};
function bmat(kind) {
  return BMATS[kind] || (BMATS[kind] = kind === 'glow' ? new THREE.MeshBasicMaterial({ vertexColors: true })
    : kind === 'add' ? new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
    : kind === 'glass' ? new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide })
    : new THREE.MeshLambertMaterial({ vertexColors: true }));
}
export function loadJunkshipModel() {
  return modelReady || (modelReady = fetch(new URL('../models/junkship.json', import.meta.url)).then(r => r.ok ? r.json() : null).then(d => {
    if (!d || !d.joints || !d.meshes) return null;
    const pal = d.pal.map(c => new THREE.Color(c[0], c[1], c[2]));
    const geos = d.meshes.map(m => {
      const n = m.pos.length / 3, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const c = pal[m.col[i]] || pal[0]; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m.nor, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(m.idx); g.computeBoundingSphere();
      return { joint: m.joint, kind: m.kind, geo: g };
    });
    return (MODEL = { joints: d.joints, geos });
  }).catch(() => null));
}
function buildFromModel(M) {
  const root = new THREE.Group(), J = {}, piv = {};
  for (const j of M.joints) piv[j.name] = j.pivot;
  for (const j of M.joints) { // parents come before children in the file
    const g = new THREE.Group(), pp = j.parent ? piv[j.parent] : [0, 0, 0];
    g.position.set(j.pivot[0] - pp[0], j.pivot[1] - pp[1], j.pivot[2] - pp[2]); (j.parent ? J[j.parent] : root).add(g); J[j.name] = g;
  }
  for (const m of M.geos) { const mesh = new THREE.Mesh(m.geo, bmat(m.kind)); if (m.kind === 'add' || m.kind === 'glass') mesh.renderOrder = 3; J[m.joint].add(mesh); }
  const P = { body: J.body, yoke: J.yoke, flames: [J.flame0, J.flame1], fins: [J.fin0, J.fin1], ant1: J.ant1, ant2: J.ant2, ring: J.ring, wash: J.wash,
    legs: [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz], k) => ({ hip: J['hip' + k], knee: J['knee' + k], sx, sz })) };
  return { root, P };
}
const makeShip = () => (MODEL ? buildFromModel(MODEL) : buildJunkship());

// Pose the joints: fold 0 = legs down, 1 = tucked up. spin: vent ring angle. thrust 0..1: flame length.
function pose(P, fold, spin, thrust, t, bank) {
  for (const L of P.legs) {
    L.hip.rotation.set((L.sz > 0 ? 1 : -1) * fold * 1.35, 0, L.sx * 0.22 * (1 - fold));
    L.knee.rotation.x = (L.sz > 0 ? 1 : -1) * fold * 1.6;
  }
  P.ring.rotation.y = spin;
  for (const f of P.flames) { const k = 0.15 + thrust * 1.6 + Math.sin(t * 40 + f.position.x) * 0.08 * (0.3 + thrust); f.scale.set(0.6 + thrust * 0.5, 0.6 + thrust * 0.5, k); f.visible = thrust > 0.02 || fold > 0.5; }
  P.fins[0].rotation.z = -bank * 0.5; P.fins[1].rotation.z = -bank * 0.5;
  P.yoke.rotation.z = -bank * 1.6;
  P.ant1.rotation.x = Math.sin(t * 3.1) * 0.05 + thrust * 0.25; P.ant2.rotation.x = Math.sin(t * 5.3 + 1) * 0.12 + thrust * 0.3; P.ant2.rotation.z = Math.sin(t * 4.2) * 0.08;
}

export class Junkship {
  // ctx: player, world, dim, state, seed, talkOpen, voyaging, remotes, toast, tone, fx, fovKick, keyLabel, flags
  constructor(scene, ctx) {
    this.scene = scene; this.ctx = ctx; this.t = 0;
    const { root, P } = buildJunkship(); this.root = root; this.P = P; scene.add(root); root.visible = false;
    loadJunkshipModel().then(M => { if (!M) return; const { root, P } = buildFromModel(M); root.visible = this.root.visible; root.position.copy(this.root.position); root.rotation.copy(this.root.rotation); this.scene.remove(this.root); this.scene.add(root); this.root = root; this.P = P; for (const R of this.remote.values()) this.scene.remove(R.root); this.remote.clear(); });
    this.s = { ...HOME }; this.pos = new THREE.Vector3(HOME.x, HOME.y, HOME.z); this.vel = new THREE.Vector3(); this.heading = HOME.h;
    this.fold = 0; this.spin = 0; this.thrust = 0; this.bank = 0; this.tilt = 0; this.grounded = true; this.autoLand = false;
    this.at = null; this.dim = null; this.seedLoaded = null; this.remote = new Map(); this.humT = 0; this.saveT = 0;
    this.tmp = new THREE.Vector3(); this.tmp2 = new THREE.Vector3(); this.tmp3 = new THREE.Vector3();
    const tip = this.tipEl = document.createElement('div'); tip.id = 'junkTip'; this.tipText = '';
    Object.assign(tip.style, { position: 'fixed', left: '50%', bottom: '150px', transform: 'translateX(-50%)', padding: '6px 14px', background: 'rgba(22,18,10,0.8)', color: '#cfffd8', font: '15px monospace', border: '1px solid rgba(125,255,164,0.5)', borderRadius: '6px', pointerEvents: 'none', zIndex: 30, display: 'none', textShadow: '0 1px 2px #000', whiteSpace: 'pre', textAlign: 'center' });
    tip.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); this.key(); });
    document.body.appendChild(tip);
  }
  get aboard() { return !!this.at; }
  reset() { this.at = null; this.dim = null; this.seedLoaded = null; for (const r of this.remote.values()) this.scene.remove(r.root); this.remote.clear(); }

  // ---------- saving where it is parked (per world) ----------
  load() {
    const seed = this.ctx.seed(); if (this.seedLoaded === seed) return; this.seedLoaded = seed;
    let s = null; try { s = JSON.parse(localStorage.getItem(KEY) || '{}')[seed]; } catch { }
    this.s = s && typeof s.x === 'number' && s.dim ? s : { ...HOME };
    this.pos.set(this.s.x, this.s.y, this.s.z); this.heading = this.s.h || 0; this.vel.set(0, 0, 0); this.fold = 0;
  }
  save() {
    if (this.seedLoaded == null) return;
    this.s = { dim: this.s.dim, x: +this.pos.x.toFixed(2), y: +this.pos.y.toFixed(2), z: +this.pos.z.toFixed(2), h: +this.heading.toFixed(3) };
    try { const all = JSON.parse(localStorage.getItem(KEY) || '{}'); all[this.seedLoaded] = this.s; localStorage.setItem(KEY, JSON.stringify(all)); } catch { }
  }
  goHome() { this.s = { ...HOME }; this.pos.set(HOME.x, HOME.y, HOME.z); this.heading = HOME.h; this.vel.set(0, 0, 0); this.fold = 0; this.save(); }

  // ---------- ground ----------
  surf(w, x, z) { // top of the ground (or water) under a point
    const bx = Math.floor(x), bz = Math.floor(z);
    for (let y = 78; y > 0; y--) { const id = w.getBlock(bx, y, bz); if (SOLID[id] === 1 || (BLOCKS[id] && BLOCKS[id].type === LIQUID)) return y + 1; }
    return -1e9;
  }
  groundUnder(w) {
    const c = Math.cos(this.heading), s = Math.sin(this.heading); let g = this.surf(w, this.pos.x, this.pos.z);
    for (const [lx, lz] of [[2.4, 2.6], [-2.4, 2.6], [2.4, -2.6], [-2.4, -2.6]]) g = Math.max(g, this.surf(w, this.pos.x + lx * c + lz * s, this.pos.z - lx * s + lz * c));
    return g;
  }
  // Does the hull's waist band hit blocks at this centre?
  hits(w, x, y, z) {
    const c = Math.cos(this.heading), s = Math.sin(this.heading);
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * PI * 2, lx = Math.cos(a) * 3.3, lz = Math.sin(a) * 3.8, wx = x + lx * c + lz * s, wz = z - lx * s + lz * c;
      for (const dy of [-0.35, 0.45]) if (w.isSolid(Math.floor(wx), Math.floor(y + dy), Math.floor(wz))) return true;
    }
    return false;
  }
  seatWorld(out, seat = this.at && this.at.pass ? PSEAT : SEAT) { this.root.updateMatrixWorld(true); return this.P.body.localToWorld(out.copy(seat)); }
  place() { this.root.position.copy(this.pos); this.root.rotation.set(0, this.heading, 0); }

  // ---------- the H key: returns true if it did something ----------
  key() {
    const ctx = this.ctx; if (ctx.state() !== 'playing' || ctx.talkOpen()) return false;
    if (this.at) return this.getOut(), true;
    if (!this.near()) return false;
    this.at = { last: new THREE.Vector3() }; this.s.dim = ctx.dim(); this.grounded = ctx.dim() !== 'space'; this.autoLand = false;
    const p = ctx.player(); p.yaw = this.heading; p.pitch = -0.12;
    this.seatWorld(this.at.last); p.pos.copy(this.at.last); p.vel.set(0, 0, 0);
    ctx.tone(160, 0.25, 'square', 0.04); setTimeout(() => ctx.tone(90, 0.6, 'sawtooth', 0.04), 200); setTimeout(() => ctx.tone(220, 0.4, 'sine', 0.05), 520);
    const F = ctx.flags(); if (!F.junkship) { F.junkship = 1; ctx.toast('You climbed into Rick\'s ship. W/S drive · mouse steers · Space lifts off · Shift lands. Fly straight up to reach space.'); }
    else ctx.toast('Engine coughs... and catches. Hold Space to lift off.');
    return true;
  }
  near() {
    const p = this.ctx.player(), dim = this.ctx.dim();
    if (this.s.dim !== dim || !this.root.visible || this.hiddenByRemote) return false;
    if (dim === 'space') return p.pos.distanceTo(this.pos) < 9;
    return Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z) < 5.4 && p.pos.y > this.pos.y - 4 && p.pos.y < this.pos.y + 2.5;
  }
  getOut(quiet) {
    const ctx = this.ctx, p = ctx.player(), dim = ctx.dim(), w = ctx.world();
    if (this.auto && !quiet && !this.grounded && dim !== 'space') { ctx.toast('Not mid-flight! ' + this.auto.who + ' will set her down soon.'); return; }
    if (this.auto) this.endRide(true);
    if (!quiet && dim !== 'space' && !this.grounded && w) {
      const g = this.groundUnder(w); if (this.pos.y - (g + HOVER_H) > 3) { ctx.toast('Too high to hop out! Hold Shift to set her down first.'); return; }
    }
    this.at = null; this.autoLand = false;
    const c = Math.cos(this.heading), s = Math.sin(this.heading), lx = -4.4, lz = 0.6;
    const x = this.pos.x + lx * c + lz * s, z = this.pos.z - lx * s + lz * c;
    p.vel.copy(dim === 'space' ? this.vel : this.tmp.set(0, 0, 0)); p.pitch = 0;
    if (dim === 'space') { p.pos.set(x, this.pos.y, z); p.flying = true; }
    else { const g = w ? this.surf(w, x, z) : -1e9; p.pos.set(x, g > -1e8 && g < this.pos.y + 4 ? g + 0.05 : this.pos.y - 1, z); p.flying = false; p.onGround = false; }
    p.maxFallY = null; this.vel.multiplyScalar(dim === 'space' ? 0.3 : 0);
    if (!quiet) { ctx.tone(300, 0.15, 'square', 0.03); ctx.toast(dim === 'rick' ? 'You hop out. Rick: "*burp* If it\'s scratched, you\'re fixing it."' : 'You hop out. The ship waits here for you (H to climb back in).'); }
    this.save();
  }

  // ---------- flying it (runs before the player's own physics) ----------
  drive(dt, input) {
    const ctx = this.ctx, A = this.at, p = ctx.player(), dim = ctx.dim();
    this.load();
    if (dim !== this.dim) this.changedWorld(dim);
    if (!A) return;
    if (ctx.state() === 'dead') { this.at = null; this.endRide(true); return; }
    if (p.pos.distanceTo(A.last) > 6) { this.at = null; this.endRide(true); this.save(); return; } // teleported away (a portal, respawn): you're out
    if (this.auto) return this.autoDrive(dt);
    const w = ctx.world(), space = dim === 'space';
    if (ctx.talkOpen()) input = { fwd: 0, strafe: 0, jump: false, sneak: false, sprint: false };
    // Steering: the ship turns to where you look.
    const dh = wrapA(p.yaw - this.heading), turn = dh * Math.min(1, dt * 2.8); this.heading = wrapA(this.heading + turn);
    const busy = input.fwd || input.strafe || input.jump || input.sneak;
    if (busy && (input.fwd > 0 || input.jump)) this.autoLand = false;
    const fwdX = -Math.sin(this.heading), fwdZ = -Math.cos(this.heading), rX = Math.cos(this.heading), rZ = -Math.sin(this.heading);
    const want = this.tmp2.set(0, 0, 0), v = this.vel;
    let g = -1e9;
    if (space) {
      const sp = input.sprint ? 420 : 130, cp = Math.cos(p.pitch);
      want.set(-Math.sin(p.yaw) * cp, Math.sin(p.pitch), -Math.cos(p.yaw) * cp).multiplyScalar(input.fwd * sp);
      want.x += rX * input.strafe * sp * 0.6; want.z += rZ * input.strafe * sp * 0.6; want.y += ((input.jump ? 1 : 0) - (input.sneak ? 1 : 0)) * sp * 0.5;
      v.lerp(want, damp(busy ? 1.6 : 0.4, dt)); this.pos.addScaledVector(v, dt); this.grounded = false;
    } else {
      const loaded = w && w.isLoaded(this.pos.x, this.pos.z); g = loaded ? this.groundUnder(w) : -1e9;
      const floor = g + HOVER_H, alt = this.pos.y - floor;
      if (this.grounded) { // hover-driving: flat along the ground
        const sp = input.sprint ? 30 : 15;
        want.set(fwdX * input.fwd * sp + rX * input.strafe * sp * 0.6, 0, fwdZ * input.fwd * sp + rZ * input.strafe * sp * 0.6);
        v.x += (want.x - v.x) * damp(input.fwd || input.strafe ? 2.2 : 3, dt); v.z += (want.z - v.z) * damp(input.fwd || input.strafe ? 2.2 : 3, dt);
        v.y = (floor - this.pos.y) * 8;
        if (input.jump) { this.grounded = false; v.y = 9; ctx.tone(70, 0.5, 'sawtooth', 0.05); }
      } else { // flying
        const sp = input.sprint ? 80 : 34, cp = Math.cos(p.pitch);
        want.set(-Math.sin(p.yaw) * cp, Math.sin(p.pitch), -Math.cos(p.yaw) * cp).multiplyScalar(input.fwd * sp);
        want.x += rX * input.strafe * sp * 0.6; want.z += rZ * input.strafe * sp * 0.6; want.y += ((input.jump ? 1 : 0) - (input.sneak ? 1 : 0)) * sp * 0.55;
        if (this.autoLand && !input.jump) want.y = Math.min(want.y, -Math.min(14, Math.max(3, alt * 0.8)));
        v.lerp(want, damp(busy || this.autoLand ? 1.8 : 1.2, dt));
        if (loaded && alt < 0.4 && v.y <= 0.5 && !input.jump) { this.grounded = true; this.autoLand = false; ctx.tone(80, 0.3, 'square', 0.04); dust(ctx.fx, this.pos, 18); }
      }
      // Move, sliding along walls; a low wall makes it hop up and over.
      let blocked = false;
      if (w) {
        const nx = this.pos.x + v.x * dt; if (!this.hits(w, nx, this.pos.y, this.pos.z)) this.pos.x = nx; else { v.x = 0; blocked = true; }
        const nz = this.pos.z + v.z * dt; if (!this.hits(w, this.pos.x, this.pos.y, nz)) this.pos.z = nz; else { v.z = 0; blocked = true; }
      } else { this.pos.x += v.x * dt; this.pos.z += v.z * dt; }
      if (blocked && this.grounded && (input.fwd || input.strafe)) v.y = Math.max(v.y, 7);
      this.pos.y += v.y * dt;
      if (loaded && this.pos.y < floor) { this.pos.y += Math.min(floor - this.pos.y, 20 * dt); if (v.y < 0) v.y = 0; }
    }
    // Looks: bank into turns and slides, nose dips when you hit the gas, legs tuck, vents spin, flames.
    const thr = clamp(Math.abs(input.fwd) * (input.sprint ? 1 : 0.6) + (input.jump && !this.grounded ? 0.5 : 0) + (space ? v.length() / 500 : 0), 0, 1);
    this.thrust += (thr - this.thrust) * damp(5, dt);
    this.bank += (clamp(-input.strafe * 0.25 - turn / Math.max(dt, 1e-3) * 0.05, -0.45, 0.45) - this.bank) * damp(4, dt);
    const tiltT = this.grounded ? -input.fwd * 0.06 : clamp(p.pitch * 0.45, -0.45, 0.45) - input.fwd * 0.05;
    this.tilt += (tiltT - this.tilt) * damp(3, dt);
    this.fold += ((this.grounded && v.lengthSq() < 0.5 && !busy ? 0 : 1) - this.fold) * damp(4, dt);
    this.spin += dt * (2 + this.thrust * 14 + (this.grounded ? 0 : 4));
    this.P.body.rotation.set(this.tilt, 0, this.bank); this.P.body.position.y = Math.sin(this.t * 2.3) * (this.grounded ? 0.04 : 0.1);
    this.place();
    // Glue the player into the driver's seat.
    const seat = this.seatWorld(A.last); p.pos.copy(seat);
    p.vel.copy(v); p.onGround = this.grounded || space; p.flying = false; p.maxFallY = null; p.inWater = false; p.headInWater = false; p.speed = 0; p.sneak = false;
    const sp = v.length(); ctx.fovKick(Math.min(14, sp / (space ? 28 : 6)));
    if (!space && this.grounded && sp > 4 && Math.random() < dt * 20) dust(ctx.fx, this.pos, 2);
    this.humT -= dt; if (this.humT <= 0) { this.humT = 0.28; ctx.tone(42 + Math.min(90, sp * (space ? 0.2 : 1.6)) + (Math.random() * 6), 0.32, 'sawtooth', 0.02); }
    if ((this.saveT -= dt) <= 0) { this.saveT = 4; this.save(); }
  }

  // ---------- Rick (or Morty) drives you: the ship bursts out of a portal next to you, you ride in the passenger
  // seat, and it flies you to o.x, o.z in world o.dim. Another world means flying through a portal on the way.
  // o: { dim, x, z, name, who: 'Rick', vid: 'rick', done() }
  ride(o) {
    const ctx = this.ctx, p = ctx.player(), dim = ctx.dim(), w = ctx.world();
    if (this.auto) this.endRide(true);
    if (this.at) this.getOut(true);
    this.load(); this.dim = dim; this.s.dim = dim;
    const h = p.yaw, rx = Math.cos(h), rz = -Math.sin(h);
    this.heading = h; this.pos.set(p.pos.x + rx * 6, p.pos.y + 2, p.pos.z + rz * 6);
    if (w && dim !== 'space') { const g = this.groundUnder(w); if (g > -1e8) this.pos.y = Math.max(this.pos.y, g + HOVER_H + 1.5); }
    this.vel.set(0, 0, 0); this.grounded = false; this.fold = 1; this.autoLand = false; this.place();
    ctx.portalFx(this.pos.x, this.pos.y - 1, this.pos.z);
    this.at = { last: new THREE.Vector3(), pass: true }; p.yaw = h; p.pitch = -0.1;
    this.seatWorld(this.at.last); p.pos.copy(this.at.last); p.vel.set(0, 0, 0);
    this.auto = { ...o, phase: dim === 'space' ? 'portal' : 'lift', t: 0, tt: 0 };
    this.driver = null; ctx.hideReal(true);
    ctx.tone(160, 0.25, 'square', 0.04); setTimeout(() => ctx.tone(90, 0.6, 'sawtooth', 0.04), 200); setTimeout(() => ctx.tone(220, 0.4, 'sine', 0.05), 520);
    this.save(); return true;
  }
  endRide(cancel) {
    const o = this.auto; if (!o) return; this.auto = null;
    if (this.driver) { const d = this.driver; this.ctx.portalFx(d.pos.x, d.pos.y, d.pos.z); this.ctx.dropDriver(d); this.driver = null; }
    this.ctx.hideReal(false);
    if (!cancel) { if (this.at) this.getOut(true); if (o.done) o.done(); }
  }
  seatDriver() {
    const o = this.auto, ctx = this.ctx;
    if (!this.driver || !ctx.driverAlive(this.driver)) { this.driver = ctx.spawnDriver(o.vid, this.pos.x, this.pos.y, this.pos.z); ctx.hideReal(true); }
    const d = this.driver; if (!d) return;
    this.seatWorld(d.pos, SEAT); d.yaw = this.heading + PI; if (d.vel) d.vel.set(0, 0, 0);
    if (d.root) d.root.position.copy(d.pos);
  }
  autoDrive(dt) {
    const ctx = this.ctx, A = this.at, o = this.auto, p = ctx.player(), dim = ctx.dim(), w = ctx.world(), v = this.vel, space = dim === 'space';
    o.t += dt; o.tt += dt;
    const loaded = w && !space && w.isLoaded(this.pos.x, this.pos.z), g = loaded ? this.groundUnder(w) : -1e9;
    const there = dim === o.dim, dx = o.x - this.pos.x, dz = o.z - this.pos.z, dist = Math.hypot(dx, dz);
    const want = this.tmp2.set(0, 0, 0), fwdX = -Math.sin(this.heading), fwdZ = -Math.cos(this.heading);
    let face = null;
    if (o.phase === 'lift') { // straight up off the ground
      want.y = 11; face = there && dist > 4 ? Math.atan2(-dx, -dz) : null;
      if (!loaded || this.pos.y > g + 13 || o.t > 4) { o.phase = there ? 'cruise' : 'portal'; o.t = 0; }
    } else if (o.phase === 'portal') { // a green portal opens dead ahead: punch it
      if (!o.gate) { o.gate = true; ctx.portalFx(this.pos.x + fwdX * 18, this.pos.y - 1, this.pos.z + fwdZ * 18); ctx.tone(420, 0.5, 'sine', 0.06); }
      want.set(fwdX, 0.05, fwdZ).multiplyScalar(Math.min(45, 8 + o.t * 40));
      if (o.t > 1.15) {
        // Come out on the other side 50 blocks from where we're going, high up, already pointing at it.
        o.phase = 'warp'; o.t = 0;
        const a = Math.random() * PI * 2, sx = o.x + Math.cos(a) * 50, sz = o.z + Math.sin(a) * 50;
        this.pos.set(sx, CRUISE, sz); this.heading = Math.atan2(-(o.x - sx), -(o.z - sz)); this.vel.set(0, 0, 0); this.place();
        const seat = this.seatWorld(new THREE.Vector3());
        if (!ctx.jump(o.dim, seat, o.name)) { this.endRide(true); return; }
        return;
      }
    } else if (o.phase === 'cruise') { // across the land at a safe height, slowing as we get close
      face = dist > 2 ? Math.atan2(-dx, -dz) : null;
      const sp = Math.min(55, 4 + dist * 0.75), ux = dist > 0.01 ? dx / dist : 0, uz = dist > 0.01 ? dz / dist : 0;
      want.set(ux * sp, 0, uz * sp);
      const ty = dist > 40 || !loaded ? CRUISE : g + HOVER_H + 5;
      want.y = clamp((ty - this.pos.y) * 1.1, -14, 14);
      if (dist < 3 && loaded) { o.phase = 'land'; o.t = 0; }
      if (o.tt > 100) { this.pos.x = o.x; this.pos.z = o.z; } // stuck somewhere: just get there
    } else if (o.phase === 'land') { // straight down onto the spot
      want.set(clamp(dx * 1.5, -4, 4), 0, clamp(dz * 1.5, -4, 4));
      want.y = loaded ? -Math.min(12, Math.max(2.5, (this.pos.y - g - HOVER_H) * 0.8)) : 0;
      if (loaded && (this.pos.y - (g + HOVER_H) < 0.4 || o.t > 12)) { this.grounded = true; v.set(0, 0, 0); ctx.tone(80, 0.3, 'square', 0.04); dust(ctx.fx, this.pos, 18); o.phase = 'done'; o.t = 0; }
    } else if (o.phase === 'done') { if (o.t > 0.9) { this.endRide(false); return; } }
    if (o.phase !== 'done') v.lerp(want, damp(o.phase === 'portal' ? 4 : 1.8, dt));
    let turn = 0;
    if (face !== null) { turn = wrapA(face - this.heading) * Math.min(1, dt * 2.2); this.heading = wrapA(this.heading + turn); }
    // Move, sliding along walls; bump into something and she climbs over it.
    if (w && !space) {
      const climb = o.phase === 'cruise' || o.phase === 'lift' ? 8 : -1e9; // bumping into something while travelling: climb over it
      const nx = this.pos.x + v.x * dt; if (!this.hits(w, nx, this.pos.y, this.pos.z)) this.pos.x = nx; else { v.x = 0; v.y = Math.max(v.y, climb); }
      const nz = this.pos.z + v.z * dt; if (!this.hits(w, this.pos.x, this.pos.y, nz)) this.pos.z = nz; else { v.z = 0; v.y = Math.max(v.y, climb); }
      const ny = this.pos.y + v.y * dt;
      if (v.y < 0 && this.hits(w, this.pos.x, ny, this.pos.z)) { v.y = 0; if (o.phase === 'land') { this.grounded = true; v.set(0, 0, 0); ctx.tone(80, 0.3, 'square', 0.04); dust(ctx.fx, this.pos, 18); o.phase = 'done'; o.t = 0; } } // set down on top of whatever is there
      else this.pos.y = ny;
      if (loaded && this.pos.y < g + HOVER_H) { this.pos.y = g + HOVER_H; if (v.y < 0) v.y = 0; }
    } else this.pos.addScaledVector(v, dt);
    // Looks, same as when you fly her yourself.
    const sp = v.length(), thr = clamp(sp / 40 + (o.phase === 'lift' ? 0.5 : 0), 0, 1);
    this.thrust += (thr - this.thrust) * damp(5, dt);
    this.bank += (clamp(-turn / Math.max(dt, 1e-3) * 0.12, -0.45, 0.45) - this.bank) * damp(4, dt);
    this.tilt += (clamp(-v.y * 0.015, -0.3, 0.3) - Math.min(0.12, sp * 0.003) - this.tilt) * damp(3, dt);
    this.fold += ((this.grounded ? 0 : 1) - this.fold) * damp(4, dt);
    this.spin += dt * (2 + this.thrust * 14 + (this.grounded ? 0 : 4));
    this.P.body.rotation.set(this.tilt, 0, this.bank); this.P.body.position.y = Math.sin(this.t * 2.3) * (this.grounded ? 0.04 : 0.1);
    this.place();
    const seat = this.seatWorld(A.last); p.pos.copy(seat);
    p.vel.copy(v); p.onGround = true; p.flying = false; p.maxFallY = null; p.inWater = false; p.headInWater = false; p.speed = 0; p.sneak = false;
    ctx.fovKick(Math.min(14, sp / 6));
    this.humT -= dt; if (this.humT <= 0) { this.humT = 0.28; ctx.tone(42 + Math.min(90, sp * 1.6) + (Math.random() * 6), 0.32, 'sawtooth', 0.02); }
    if ((this.saveT -= dt) <= 0) { this.saveT = 4; this.save(); }
  }
  // The world changed under us: flying between worlds brings the ship along; a portal leaves it behind.
  changedWorld(dim) {
    const was = this.dim; this.dim = dim; if (was === null) { if (this.s.dim !== dim && dim === 'rick') this.goHome(); return; }
    const p = this.ctx.player();
    if (this.at && this.auto) { // Rick flew you through a portal: same ship, new sky
      this.s.dim = dim; this.vel.set(0, 0, 0); this.grounded = false; this.auto.phase = 'cruise'; this.auto.t = 0;
      this.place(); this.seatWorld(this.at.last); p.pos.copy(this.at.last); this.save(); return;
    }
    if (this.at) {
      if (this.ctx.voyaging()) {
        this.s.dim = dim; const off = this.tmp.copy(SEAT); this.pos.copy(p.pos).sub(off); this.vel.copy(p.vel); this.grounded = false; this.autoLand = dim !== 'space';
        if (dim !== 'space') this.vel.set(0, -6, 0);
        this.place(); this.seatWorld(this.at.last); p.pos.copy(this.at.last); this.save(); return;
      }
      this.at = null; this.save();
    }
    if (dim === 'rick' && this.s.dim !== 'rick') { this.goHome(); setTimeout(() => this.ctx.toast('Rick\'s ship is back in the garage yard. (It has a homing beacon. Rick hates walking.)'), 2500); }
  }

  // ---------- camera ----------
  camera(camera, camMode, eyeFn) {
    if (!this.at || camMode === 0) return;
    const p = this.ctx.player(), w = this.ctx.world(), cp = Math.cos(p.pitch), dir = this.tmp.set(-Math.sin(p.yaw) * cp, Math.sin(p.pitch), -Math.cos(p.yaw) * cp);
    const c = this.tmp2.copy(this.pos); c.y += 1.6;
    const sign = camMode === 1 ? -1 : 1, max = 11; let d = 2;
    if (w && this.ctx.dim() !== 'space') { while (d < max) { const q = this.tmp3.copy(c).addScaledVector(dir, sign * (d + 0.3)); if (w.isSolid(Math.floor(q.x), Math.floor(q.y), Math.floor(q.z))) break; d += 0.25; } } else d = max;
    camera.position.copy(c).addScaledVector(dir, sign * d); if (camMode === 1) camera.position.y += 1.4 * d / max;
  }

  // ---------- every frame: parked ship, remote ships, prompt ----------
  update(dt, o = {}) {
    const ctx = this.ctx, dim = ctx.dim(), state = ctx.state(), p = ctx.player(), w = ctx.world(); this.t += dt;
    if (state === 'title' || !p) { this.root.visible = false; this.prompt(''); return; }
    this.load(); if (this.dim === null && dim) this.changedWorld(dim);
    // Other players flying it: draw their ship; while one is out, ours stays hidden so there's only one.
    let other = false;
    const rem = ctx.remotes ? ctx.remotes() : null, seen = new Set();
    if (rem) for (const [id, r] of rem) {
      if (!r.js || r.dim !== dim || !r.model || !r.model.root.visible) continue;
      seen.add(id); other = true;
      let R = this.remote.get(id); if (!R) { const b = makeShip(); R = { root: b.root, P: b.P, pos: new THREE.Vector3(r.js[0], r.js[1], r.js[2]), h: r.js[3], t: 0 }; this.scene.add(R.root); this.remote.set(id, R); }
      const j = r.js; R.pos.lerp(this.tmp.set(j[0], j[1], j[2]), damp(12, dt)); R.h += wrapA(j[3] - R.h) * damp(12, dt); R.t += dt;
      R.root.position.copy(R.pos); R.root.rotation.set(0, R.h, 0); R.P.body.rotation.set(j[4] || 0, 0, j[5] || 0);
      R.spin = (R.spin || 0) + dt * (3 + (j[6] || 0) * 14); pose(R.P, j[7] ?? 1, R.spin, j[6] || 0, R.t, j[5] || 0); R.root.visible = true;
    }
    for (const [id, R] of this.remote) if (!seen.has(id)) { this.scene.remove(R.root); this.remote.delete(id); }
    this.hiddenByRemote = other && !this.at;
    const vis = this.s.dim === dim && !this.hiddenByRemote; this.root.visible = vis;
    if (!vis) { this.prompt(''); return; }
    if (!this.at) { // parked: settle onto its legs, idle engine glow
      if (dim === 'space') { this.vel.multiplyScalar(Math.exp(-dt * 0.8)); this.pos.addScaledVector(this.vel, dt); }
      else if (w && w.isLoaded(this.pos.x, this.pos.z)) {
        const g = this.groundUnder(w), want = g + PARK_H;
        if (this.pos.y > want + 0.01) this.pos.y -= Math.min(this.pos.y - want, 5 * dt); else this.pos.y = want;
        this.grounded = true;
      }
      this.fold += ((dim === 'space' ? 1 : 0) - this.fold) * damp(3, dt);
      this.thrust += (0 - this.thrust) * damp(3, dt); this.bank *= Math.exp(-dt * 3); this.tilt *= Math.exp(-dt * 3); this.spin += dt * 0.8;
      this.P.body.rotation.set(this.tilt, 0, this.bank); this.P.body.position.y = 0; this.place();
      // You can't walk through it.
      if (dim !== 'space' && p.pos.y < this.pos.y + 0.8 && p.pos.y > this.pos.y - 3) {
        const c = Math.cos(this.heading), s = Math.sin(this.heading), dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
        const lx = dx * c - dz * s, lz = dx * s + dz * c, e = (lx / (RX + 0.35)) ** 2 + (lz / (RZ + 0.35)) ** 2;
        if (e < 1 && e > 1e-4) { const k = 1 / Math.sqrt(e) - 1; p.pos.x += dx * k; p.pos.z += dz * k; }
      }
    }
    if (this.auto && this.at) this.seatDriver();
    pose(this.P, this.fold, this.spin, this.thrust, this.t, this.bank);
    this.P.wash.visible = !this.grounded || this.fold > 0.5 ? dim !== 'space' : false;
    if (this.P.wash.visible && w) { const g = this.groundUnder(w); this.P.wash.position.y = clamp(g - this.pos.y + 0.05, -12, -0.9); this.P.wash.scale.setScalar(clamp(1.4 - (this.pos.y - g) * 0.06, 0.3, 1.3)); }
    // the prompt
    let txt = '';
    if (state === 'playing' && !ctx.talkOpen()) {
      const K = ctx.keyLabel ? ctx.keyLabel() : 'H';
      if (this.at && this.auto) { const o = this.auto; txt = `🛸 ${o.who} is flying you to ${o.name}   ${this.vel.length().toFixed(0)} m/s\nSit back. Look around.${this.grounded ? `  ${K} — get out` : ''}`; }
      else if (this.at) { const v = this.vel.length(); txt = `🛸 Rick's ship   ${v.toFixed(0)} m/s${dim !== 'space' && !this.grounded ? '  ·  fly straight up to reach space' : ''}\n${K === 'H' ? (this.grounded && dim !== 'space' ? 'W/S drive · mouse steer · Space lift off · ' : 'W/S thrust · mouse steer · Space/Shift up/down · sprint boost · ') : ''}${K} — get out`; }
      else if (this.near()) txt = `${K} — climb into Rick's ship`;
    }
    this.prompt(txt);
  }
  prompt(txt) {
    if (txt !== this.tipText) { this.tipText = txt; this.tipEl.textContent = txt; this.tipEl.style.display = txt ? '' : 'none'; }
    this.tipEl.style.pointerEvents = txt && this.ctx.keyLabel && this.ctx.keyLabel() === 'Tap here' ? 'auto' : 'none';
  }
  // For the net state: where the ship is while you fly it.
  netState() {
    if (!this.at) return null;
    return [+this.pos.x.toFixed(2), +this.pos.y.toFixed(2), +this.pos.z.toFixed(2), +this.heading.toFixed(3), +this.tilt.toFixed(2), +this.bank.toFixed(2), +this.thrust.toFixed(2), +this.fold.toFixed(2)];
  }
  // Saved while flying: put the player on the ground below instead of mid-air.
  safeSpot(world) {
    if (!this.at || !world) return null;
    const g = this.surf(world, this.pos.x, this.pos.z); return g > 0 ? { x: this.pos.x + 4, y: g + 0.1, z: this.pos.z } : null;
  }
}
function dust(fx, pos, n) {
  if (!fx) return;
  for (let i = 0; i < n; i++) { const a = Math.random() * PI * 2, r = 2 + Math.random() * 1.6; fx.emit({ x: pos.x + Math.cos(a) * r, y: pos.y - 1.4, z: pos.z + Math.sin(a) * r, vx: Math.cos(a) * 3, vy: 0.6 + Math.random(), vz: Math.sin(a) * 3, life: 0.5 + Math.random() * 0.4, color: [0.55, 0.53, 0.5], grav: -1, drag: 2, size: 0.18 }); }
}
