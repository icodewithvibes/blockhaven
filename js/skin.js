// Player model that uses the standard community 64x64 / 64x32 skin layout
// (classic 4px arms and slim 3px arms, with all overlay layers).
import * as THREE from '../vendor/three.module.min.js';
import { makeBoard, chromeSkin } from './surfer.js';
import { buildCape } from './capes.js';

export const PX = 0.9375 / 16; // one skin pixel in world units

// ---------- Skin processing ----------
// Accepts any loaded image/canvas; returns a normalized 64x64 canvas + slim guess.
export function processSkin(img) {
  const w = img.width, h = img.height;
  if (!w || !h || w % 64 !== 0 || (h !== w && h * 2 !== w)) throw new Error('Skin must be 64x64 or 64x32 (or an HD multiple of those).');
  const legacy = h * 2 === w;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0, w, h, 0, 0, 64, legacy ? 32 : 64);
  if (legacy) {
    const copy = (x, y, dx, dy, cw, ch) => {
      g.save(); g.translate(x + dx + cw, y + dy); g.scale(-1, 1);
      g.drawImage(c, x, y, cw, ch, 0, 0, cw, ch); g.restore();
    };
    copy(4, 16, 16, 32, 4, 4); copy(8, 16, 16, 32, 4, 4);
    copy(0, 20, 24, 32, 4, 12); copy(4, 20, 16, 32, 4, 12); copy(8, 20, 8, 32, 4, 12); copy(12, 20, 16, 32, 4, 12);
    copy(44, 16, -8, 32, 4, 4); copy(48, 16, -8, 32, 4, 4);
    copy(40, 20, 0, 32, 4, 12); copy(44, 20, -8, 32, 4, 12); copy(48, 20, -16, 32, 4, 12); copy(52, 20, -8, 32, 4, 12);
  }
  const id = g.getImageData(0, 0, 64, 64), d = id.data;
  const A = (x, y) => d[(y * 64 + x) * 4 + 3];
  // Slim (3px arm) skins leave columns 54-55 of the right-arm area empty.
  let slim = !legacy;
  if (slim) { for (let y = 20; y < 32 && slim; y++) for (let x = 54; x < 56; x++) if (A(x, y) !== 0) { slim = false; break; } }
  // Old skins with a fully opaque hat layer: treat the hat as empty.
  if (legacy) {
    let anyClear = false;
    for (let y = 0; y < 16 && !anyClear; y++) for (let x = 32; x < 64; x++) if (A(x, y) < 128) { anyClear = true; break; }
    if (!anyClear) for (let y = 0; y < 16; y++) for (let x = 32; x < 64; x++) d[(y * 64 + x) * 4 + 3] = 0;
  }
  // Base layers are always opaque.
  const solid = (x0, y0, x1, y1) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) d[(y * 64 + x) * 4 + 3] = 255; };
  solid(0, 0, 32, 16); solid(0, 16, 64, 32); solid(16, 48, 48, 64);
  g.putImageData(id, 0, 0);
  return { canvas: c, slim };
}

export function loadImage(src) {
  return new Promise((res, rej) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => rej(new Error('Could not load image')); im.src = src; });
}

// Original default skin (teal hoodie explorer).
export function defaultSkinCanvas() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const box = (u, v, w, h, d, fn) => {
    const faces = { top: [u + d, v, w, d], bottom: [u + d + w, v, w, d], right: [u, v + d, d, h], front: [u + d, v + d, w, h], left: [u + d + w, v + d, d, h], back: [u + 2 * d + w, v + d, w, h] };
    for (const [name, [x0, y0, fw, fh]] of Object.entries(faces))
      for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) { const col = fn(name, x, y, fw, fh); if (col) { g.fillStyle = col; g.fillRect(x0 + x, y0 + y, 1, 1); } }
  };
  const SKIN = '#d9a582', HAIR = '#4a2f1d', HOOD = '#2a9a96', HOOD_D = '#1f7471', PANTS = '#2f3a5e', SHOE = '#3a3a3a';
  box(0, 0, 8, 8, 8, (f, x, y) => {
    if (f === 'top') return HAIR;
    if (f === 'bottom') return SKIN;
    if (f === 'back') return y < 7 ? HAIR : SKIN;
    if (f === 'left' || f === 'right') return y < 3 || (y < 5 && (f === 'right' ? x < 3 : x > 4)) ? HAIR : SKIN;
    if (y < 2 || (y === 2 && (x === 0 || x === 7))) return HAIR;
    if (y === 4 && (x === 1 || x === 6)) return '#ffffff';
    if (y === 4 && (x === 2 || x === 5)) return '#2d4a8a';
    if (y === 6 && (x === 3 || x === 4)) return '#a0605a';
    return SKIN;
  });
  box(16, 16, 8, 12, 4, (f, x, y) => {
    if (f === 'front' && y >= 7 && y <= 9 && x >= 2 && x <= 5) return HOOD_D;
    if (f === 'front' && y < 4 && (x === 3 || x === 4)) return '#e8e8e8';
    return y === 11 ? HOOD_D : HOOD;
  });
  const arm = (u, v) => box(u, v, 4, 12, 4, (f, x, y) => (f === 'bottom' || y >= 9 ? SKIN : y === 8 ? HOOD_D : HOOD));
  arm(40, 16); arm(32, 48);
  const leg = (u, v) => box(u, v, 4, 12, 4, (f, x, y) => (f === 'bottom' || y >= 10 ? SHOE : PANTS));
  leg(0, 16); leg(16, 48);
  return c;
}

// ---------- Geometry ----------
// r0/r1 pick a band of texture rows on the four sides (used to cut limbs at the knee and elbow).
function boxGeometry(x0, y0, z0, w, h, d, u, v, inf, r0 = 0, r1 = h) {
  const X0 = x0 - inf, Y0 = y0 - inf, Z0 = z0 - inf, X1 = x0 + w + inf, Y1 = y0 + (r1 - r0) + inf, Z1 = z0 + d + inf;
  const pos = [], nor = [], uv = [], idx = [];
  const face = (tl, tr, bl, br, n, u0, v0, u1, v1) => {
    const b = pos.length / 3;
    pos.push(...tl, ...tr, ...bl, ...br);
    for (let i = 0; i < 4; i++) nor.push(...n);
    uv.push(u0 / 64, 1 - v0 / 64, u1 / 64, 1 - v0 / 64, u0 / 64, 1 - v1 / 64, u1 / 64, 1 - v1 / 64);
    idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
  };
  const s0 = v + d + r0, s1 = v + d + r1;
  face([X0, Y1, Z1], [X1, Y1, Z1], [X0, Y0, Z1], [X1, Y0, Z1], [0, 0, 1], u + d, s0, u + d + w, s1); // front
  face([X1, Y1, Z0], [X0, Y1, Z0], [X1, Y0, Z0], [X0, Y0, Z0], [0, 0, -1], u + 2 * d + w, s0, u + 2 * d + 2 * w, s1); // back
  face([X0, Y1, Z0], [X0, Y1, Z1], [X0, Y0, Z0], [X0, Y0, Z1], [-1, 0, 0], u, s0, u + d, s1); // right side (-X)
  face([X1, Y1, Z1], [X1, Y1, Z0], [X1, Y0, Z1], [X1, Y0, Z0], [1, 0, 0], u + d + w, s0, u + 2 * d + w, s1); // left side (+X)
  face([X0, Y1, Z0], [X1, Y1, Z0], [X0, Y1, Z1], [X1, Y1, Z1], [0, 1, 0], u + d, v, u + d + w, v + d); // top
  face([X0, Y0, Z1], [X1, Y0, Z1], [X0, Y0, Z0], [X1, Y0, Z0], [0, -1, 0], u + d + w, v, u + d + 2 * w, v + d); // bottom
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// Part definitions: pivot, box min, size, base uv, overlay uv, overlay inflate.
function partDefs(slim) {
  const aw = slim ? 3 : 4, ay = slim ? 21.5 : 22;
  return {
    head: { pivot: [0, 24, 0], box: [-4, 0, -4], size: [8, 8, 8], uv: [0, 0], ov: [32, 0], inf: 0.5 },
    body: { pivot: [0, 24, 0], box: [-4, -12, -2], size: [8, 12, 4], uv: [16, 16], ov: [16, 32], inf: 0.25 },
    rightArm: { pivot: [-5, ay, 0], box: [-aw + 1, -10, -2], size: [aw, 12, 4], uv: [40, 16], ov: [40, 32], inf: 0.25 },
    leftArm: { pivot: [5, ay, 0], box: [-1, -10, -2], size: [aw, 12, 4], uv: [32, 48], ov: [48, 48], inf: 0.25 },
    rightLeg: { pivot: [-1.9, 12, 0], box: [-2, -12, -2], size: [4, 12, 4], uv: [0, 16], ov: [0, 32], inf: 0.25 },
    leftLeg: { pivot: [1.9, 12, 0], box: [-2, -12, -2], size: [4, 12, 4], uv: [16, 48], ov: [0, 48], inf: 0.25 },
  };
}

function makeMaterials(tex) {
  return {
    base: new THREE.MeshLambertMaterial({ map: tex }),
    over: new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide }),
  };
}

function skinTexture(canvas) {
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  return t;
}

// Arms and legs are two segments (upper + lower, hinged at the elbow / knee) so they can bend. The lower
// segment overlaps the upper by one pixel, which hides the seam when the joint flexes.
function buildPart(def, mats, limb) {
  const pivot = new THREE.Group();
  pivot.position.set(...def.pivot);
  pivot.userData.rest = new THREE.Vector3(...def.pivot);
  const [bx, by, bz] = def.box, [w, h, d] = def.size;
  const seg = (g, y0, r0, r1) => {
    g.add(new THREE.Mesh(boxGeometry(bx, y0, bz, w, h, d, def.uv[0], def.uv[1], 0, r0, r1), mats.base));
    g.add(new THREE.Mesh(boxGeometry(bx, y0, bz, w, h, d, def.ov[0], def.ov[1], def.inf, r0, r1), mats.over));
  };
  if (!limb) { seg(pivot, by, 0, h); return pivot; }
  const cut = h / 2, jy = by + h - cut; // joint height in the part's space
  seg(pivot, jy, 0, cut);
  const lower = new THREE.Group(); lower.position.set(0, jy, 0); lower.userData.rest = lower.position.clone();
  seg(lower, by - jy, cut - 1, h);
  pivot.add(lower); pivot.userData.lower = lower;
  return pivot;
}

// How long a pose change cross-fades: strikes snap in fast and ease back out; taking off, landing from flight
// and switching flight poses glide; impacts hit quickly and recover slowly.
// Angle difference for blending: normal limb moves stay as they are (an arm coming down from overhead goes
// down the front), but angles that have wound up by whole turns (spins, twirls, tumbles) take the short way.
const wa = x => Math.abs(x) > Math.PI * 1.5 ? Math.atan2(Math.sin(x), Math.cos(x)) : x;
const AIR_STRIKE = new Set(['jab', 'hook', 'upper', 'cross', 'kick', 'rush', 'rushhit', 'hammer', 'palms']); // combat moves that get the mid-air tuck
const isFlyPose = p => !!p && (p.startsWith('fly') || p.startsWith('hover') || p === 'float' || p === 'meditate' || p.startsWith('takeoff') || p === 'glide');
// Body tilt for the heroes' own flight styles (radians forward; negative leans back).
const FLY_TILT = { fly_pocket: 0.22, fly_sword: 0.4, fly_regal: 0.55, fly_cloak: 0.5, fly_bound: 0.2, fly_cloud: -1.25, fly_phase: 0.95, fly_hex: 0.7, fly_ninja: 1.05, fly_deku: 1.2, fly_swim: 1.5, fly_wings: 0.9, fly_ki: 1.45, fly_viltrum: 1.4, fly_bolt: 1.35, fly_streak: 1.45, fly_cannon: 1.3, fly_scrappy: 1.3 };
const STRIKES = new Set(['jab', 'hook', 'upper', 'kick', 'hammer', 'superpunch', 'sknee', 'spinkick', 'flipkick', 'axe', 'palms']);
function blendTime(from, to) {
  if (to === 'ragdoll' || from === 'ragdoll' || to === 'ko') return 0.12;
  if (to === 'flinch' || to === 'stagger') return 0.05; // getting hit lands at once
  if (to === 'tech') return 0.1;                          // the recovery flip eases in from however you landed
  if (from === 'flinch' || from === 'stagger') return 0.2;
  if (from && to && from.startsWith('surf_') && to.startsWith('surf_')) return to === 'surf_blast' ? 0.12 : 0.45; // the board stances flow into each other
  if (STRIKES.has(to)) return 0.07;                                          // combo blows chain snappily
  if (isFlyPose(from) !== isFlyPose(to)) return 0.38;
  if (isFlyPose(to)) return 0.3;
  if (to && to.startsWith('land')) return 0.12;
  if (from && from.startsWith('land')) return 0.32;
  if (!to) return 0.3;
  if (!from) return 0.1;
  return 0.15;
}
export class PlayerModel {
  constructor(canvas, slim, name) {
    this.root = new THREE.Group();
    this.inner = new THREE.Group();
    this.inner.scale.setScalar(PX);
    this.tilt = new THREE.Group(); this.tilt.position.y = 0.9; this.inner.position.y = -0.9;
    this.tilt.add(this.inner); this.root.add(this.tilt);
    this.tex = skinTexture(canvas);
    this.mats = makeMaterials(this.tex);
    this.slim = null;
    this.parts = {};
    this.build(slim);
    this.anim = { limb: 0, amt: 0, age: Math.random() * 100, swing: 1, bodyYaw: 0 };
    if (name) this.setName(name);
  }
  build(slim) {
    if (this.slim === slim) return;
    this.slim = slim;
    for (const p of Object.values(this.parts)) { this.inner.remove(p); p.traverse(o => o.geometry && o.geometry.dispose()); }
    const defs = partDefs(slim);
    for (const [k, def] of Object.entries(defs)) { this.parts[k] = buildPart(def, this.mats, /Arm|Leg/.test(k)); this.inner.add(this.parts[k]); }
    if (this.capeKind) { const k = this.capeKind; this.capeKind = null; this.setCape(k); } // the body was rebuilt
  }
  // A cape worn on the body ('battlebeast': Thragg's Battle Beast hide, mane collar, gold clasp and the lion's
  // head on his left shoulder). this.cape is the cape group, pivoting at the top of the back: rotation.x > 0
  // flares it back; this.cape.userData.segs is the cloth chain (see capes.js), left at rest for the animator. null takes it off.
  setCape(kind) {
    kind = kind || null;
    if (kind === this.capeKind) return;
    if (this.capeParts) for (const o of this.capeParts) { o.parent && o.parent.remove(o); o.traverse(x => { if (x.isMesh) { x.geometry.dispose(); for (const m of [].concat(x.material)) { if (m.map) m.map.dispose(); m.dispose(); } } }); }
    this.capeParts = null; this.cape = null; this.capeKind = kind;
    const b = kind && buildCape(kind);
    if (!b) { this.capeKind = null; return; }
    this.cape = b.cape; this.capeParts = [b.cape, ...b.extras];
    for (const o of this.capeParts) this.parts.body.add(o);
    if (this.chromeOn) { this.chromeOn = false; this.setChrome(true); }
  }
  setSkin(canvas, slim) {
    this.tex.dispose();
    this.tex = skinTexture(canvas);
    this.mats.base.map = this.tex; this.mats.over.map = this.tex;
    this.mats.base.needsUpdate = this.mats.over.needsUpdate = true;
    this.build(slim);
    if (this.chromeOn) { this.chromeOn = false; this.setChrome(true); }
  }
  // Mirror-polished skin (the Silver Surfer): the same texture on a reflective metal material.
  setChrome(on) {
    if (!!on === !!this.chromeOn) return; this.chromeOn = !!on;
    if (on && !this.chromeMats) this.chromeMats = chromeSkin(this.tex);
    if (!this.chromeMats) return;
    this.chromeMats.base.map = this.chromeMats.over.map = this.tex; this.chromeMats.base.needsUpdate = this.chromeMats.over.needsUpdate = true;
    const from = on ? this.mats : this.chromeMats, to = on ? this.chromeMats : this.mats;
    this.inner.traverse(o => { if (o.isMesh) { if (o.material === from.base) o.material = to.base; else if (o.material === from.over) o.material = to.over; } });
  }
  setName(name) {
    if (this.tag) { this.root.remove(this.tag); this.tag.material.map.dispose(); this.tag.material.dispose(); }
    const c = document.createElement('canvas'); const g = c.getContext('2d');
    g.font = 'bold 28px monospace'; const w = Math.ceil(g.measureText(name).width) + 16;
    c.width = w; c.height = 40;
    g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, 0, w, 40);
    g.font = 'bold 28px monospace'; g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(name, 8, 21);
    const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false }));
    s.scale.set(w / 40 * 0.3, 0.3, 1); s.position.y = 2.15;
    this.tag = s; this.root.add(s);
  }
  dispose() {
    this.root.traverse(o => { if (o.geometry && !o.userData.shared) o.geometry.dispose(); });
    this.tex.dispose(); this.mats.base.dispose(); this.mats.over.dispose();
    if (this.chromeMats) { this.chromeMats.base.dispose(); this.chromeMats.over.dispose(); }
    if (this.tag) { this.tag.material.map.dispose(); this.tag.material.dispose(); }
  }

  // state: { yaw, pitch, speed (horizontal blocks/s), moveYaw, sneak, swinging }
  // The base layer is built from smoothed weights (walk, run, airborne, landing, idle) so every change of
  // state blends instead of snapping. Vertical motion is read from root.position, so remote players and
  // previews animate jumps and falls from their positions alone.
  animate(dt, st) {
    const a = this.anim, P = this.parts, PI = Math.PI;
    dt = Math.min(dt, 0.1);
    a.age += dt * 20;
    const sm = r => 1 - Math.exp(-dt * r); // frame-rate independent smoothing factor
    const sstep = (e0, e1, x) => { x = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return x * x * (3 - 2 * x); };
    const free = !st.pose || st.pose === 'run'; // the base layer only drives the whole body without a power/emote pose
    // Vertical speed from position changes (one-frame step-ups and teleports are ignored).
    const y = this.root.position.y;
    let vy = a.py === undefined ? 0 : (y - a.py) / Math.max(dt, 1e-3);
    if (Math.abs(y - (a.py ?? y)) > 2.5) vy = 0;
    a.py = y;
    vy = Math.max(-30, Math.min(30, vy));
    a.vy = (a.vy || 0) + (vy - (a.vy || 0)) * sm(14);
    // Landed = still, right after coming down fast (or still for a moment). The top of a jump also passes through
    // zero speed for a frame, and must not count as landing.
    a.gT = Math.abs(vy) < 0.3 ? (a.gT || 0) + dt : 0;
    if (Math.abs(vy) > 1.4) { a.airT = (a.airT || 0) + dt; a.minVy = Math.min(a.minVy ?? 0, a.vy); }
    else if (Math.abs(vy) < 0.3 && (a.vy < -1.5 || a.gT > 0.08)) {
      // Back on the ground after a real jump or fall: squash on landing, harder the faster we came down.
      if (free && (a.airT || 0) > 0.22 && (a.minVy ?? 0) < -3) { a.land = Math.min(1, -a.minVy / 16 + 0.25); a.landT = 0; }
      a.airT = 0; a.minVy = 0;
    }
    const inAir = free && (a.airT || 0) > 0.1 && !st.sneak;
    a.air = (a.air || 0) + ((inAir ? 1 : 0) - (a.air || 0)) * sm(inAir ? 9 : 16);
    a.landT = (a.landT ?? 9) + dt;
    const LD = 0.42, lk = a.landT / LD;
    const landK = a.land && lk < 1 ? a.land * (lk < 0.14 ? sstep(0, 1, lk / 0.14) : 1 - sstep(0, 1, (lk - 0.14) / 0.86)) : 0;
    const air = a.air, ground = 1 - air;

    // Gait: stride length grows with speed so the cycle never looks like a wind-up toy; amplitude scales too.
    const sp = st.speed || 0;
    const target = Math.min(sp / 4.3, 1) * (1 - air * 0.85);
    a.amt += (target - a.amt) * sm(target > a.amt ? 9 : 6);
    const run = sstep(4.6, 6.2, sp) * ground;
    a.run = (a.run || 0) + (run - (a.run || 0)) * sm(6);
    const cyc = Math.min(sp * 0.9, 0.95 + 0.16 * Math.min(sp, 22)); // stride cycles per second (two steps each)
    a.limb += cyc * 2 * PI * dt * (st.sneak ? 0.8 : 1) * (1 - air * 0.9);
    const ph = a.limb, m = a.amt, R = a.run;
    // Exertion builds up while running and fades slowly: heavier, faster breathing afterwards.
    a.exert = Math.max(0, Math.min(1, (a.exert || 0) + (R > 0.5 ? dt * 0.12 : -dt * 0.05)));

    // Body yaw follows movement, head turns up to 50 degrees before the body follows.
    const wrap = x => Math.atan2(Math.sin(x), Math.cos(x));
    const by0 = a.bodyYaw;
    if (sp > 0.4) {
      let t = st.moveYaw;
      if (Math.abs(wrap(t - st.yaw)) > PI / 2 + 0.1) t += PI;
      a.bodyYaw += wrap(t - a.bodyYaw) * sm(10);
    } else if (Math.abs(wrap(st.yaw - a.bodyYaw)) > 0.6) a.bodyYaw += wrap(st.yaw - a.bodyYaw) * sm(2.5); // feet shuffle round to face the view
    let rel = wrap(st.yaw - a.bodyYaw);
    const lim = 50 * PI / 180;
    if (rel > lim) { a.bodyYaw = st.yaw - lim; rel = lim; } else if (rel < -lim) { a.bodyYaw = st.yaw + lim; rel = -lim; }
    this.root.rotation.y = a.bodyYaw + PI;
    const turn = wrap(a.bodyYaw - by0) / Math.max(dt, 1e-3);

    // Idle: after a few seconds of not looking around, glance about and shift weight from leg to leg.
    const looked = Math.abs(wrap(st.yaw - (a.lyaw ?? st.yaw))) + Math.abs((st.pitch || 0) - (a.lpitch ?? st.pitch ?? 0));
    a.lyaw = st.yaw; a.lpitch = st.pitch || 0;
    a.still = sp < 0.3 && looked < 0.002 && free ? (a.still || 0) + dt : 0;
    const idleK = sstep(3.5, 5, a.still);
    a.idle = (a.idle || 0) + (idleK - (a.idle || 0)) * sm(idleK > a.idle ? 1.5 : 8);
    const T = a.age / 20;
    a.shiftT = (a.shiftT ?? 2 + Math.random() * 4) - dt;
    if (a.shiftT <= 0) { a.shiftT = 4 + Math.random() * 5; a.shiftTo = Math.random() < 0.25 ? 0 : Math.random() < 0.5 ? -1 : 1; }
    const stand = (1 - m) * ground * (free ? 1 : 0);
    a.shift = (a.shift || 0) + ((a.shiftTo || 0) * stand - (a.shift || 0)) * sm(1.6);

    for (const p of Object.values(P)) { p.rotation.set(0, 0, 0); p.position.copy(p.userData.rest); }
    this.inner.scale.setScalar(PX);
    // Head: eases toward where you look (fast enough to read aim), plus idle glances.
    const gy = (Math.sin(T * 0.37 + 1.3) * 0.7 + Math.sin(T * 0.83) * 0.3) * 0.45 * a.idle;
    const gp = (Math.sin(T * 0.29) * 0.6 + Math.sin(T * 0.71 + 2) * 0.4) * 0.14 * a.idle;
    a.hy = a.hy === undefined ? rel : a.hy + wrap(rel + gy - a.hy) * sm(16);
    a.hp = a.hp === undefined ? -st.pitch : a.hp + (-st.pitch + gp - a.hp) * sm(16);
    P.head.rotation.y = a.hy;
    P.head.rotation.x = a.hp;

    // Legs and arms: swing scales with speed; running pumps the arms harder and holds them a little out.
    const v = Math.sin(ph), legA = (0.6 + 0.38 * R) * m, armA = (0.42 + 0.55 * R) * m, va = Math.sin(ph - 0.22);
    P.rightLeg.rotation.x = v * legA + Math.max(0, -v) * 0.12 * R * m;
    P.leftLeg.rotation.x = -v * legA + Math.max(0, v) * 0.12 * R * m;
    P.rightArm.rotation.x = -va * armA - 0.18 * R * m;
    P.leftArm.rotation.x = va * armA - 0.18 * R * m;
    P.rightArm.rotation.z += Math.max(0, va) * 0.07 * m; P.leftArm.rotation.z -= Math.max(0, -va) * 0.07 * m;
    P.head.rotation.x += Math.cos(ph * 2) * 0.025 * m; // a small nod with each step
    // Shoulders counter-twist against the hips.
    // Torso: counter-twists against the hips while walking and turns part-way toward where the head looks;
    // the shoulders (and arms) ride round with it.
    const tw = v * 0.09 * m * (1 - air) + a.hy * 0.3 * (free ? 1 : 0);
    P.body.rotation.y = tw;
    const swT = Math.sin(tw), cwT = Math.cos(tw);
    for (const arm of [P.rightArm, P.leftArm]) {
      const rx = arm.userData.rest.x;
      arm.position.x = rx * cwT; arm.position.z += -rx * swT; arm.rotation.y += tw;
    }
    // Secondary motion: arms fling out on the outside of a sharp turn and settle back afterwards.
    a.tLag = (a.tLag || 0) + (Math.max(-6, Math.min(6, turn)) - (a.tLag || 0)) * sm(5);
    P.rightArm.rotation.z -= a.tLag * 0.045 * (0.4 + m); P.leftArm.rotation.z -= a.tLag * 0.045 * (0.4 + m);
    // Turning on the spot: little shuffling steps as the feet catch up with the body.
    const shufW = Math.min(1, Math.abs(turn) / 2.5) * (1 - m) * ground;
    a.shuf = (a.shuf || 0) + (shufW - (a.shuf || 0)) * sm(8);
    a.shufP = (a.shufP || 0) + dt * 13 * a.shuf;
    if (a.shuf > 0.01) {
      const q = Math.sin(a.shufP) * 0.32 * a.shuf;
      P.rightLeg.rotation.x += q; P.leftLeg.rotation.x -= q;
      P.rightLeg.rotation.z -= Math.max(0, q) * 0.3; P.leftLeg.rotation.z += Math.max(0, -q) * 0.3;
    }
    // Breathing: arms drift out, the chest and head rise a touch; faster and deeper after a sprint.
    const ex = a.exert, br = a.brP = (a.brP || 0) + dt * (1.7 + ex * 3.2), bA = 1 + ex * 1.6;
    const breath = Math.sin(br);
    P.rightArm.rotation.z -= 0.05 + breath * 0.035 * bA + 0.08 * R * m;
    P.leftArm.rotation.z += 0.05 + breath * 0.035 * bA + 0.08 * R * m;
    P.rightArm.rotation.x += Math.sin(a.age * 0.067) * 0.04 * (1 - m);
    P.leftArm.rotation.x -= Math.sin(a.age * 0.067) * 0.04 * (1 - m);
    P.head.position.y += breath * 0.12 * bA; P.rightArm.position.y += breath * 0.1 * bA; P.leftArm.position.y += breath * 0.1 * bA;
    // Weight shift: one hip drops, the free leg relaxes out a little.
    const sh = a.shift;
    P.rightLeg.rotation.z = Math.max(0, -sh) * -0.06; P.leftLeg.rotation.z = Math.max(0, sh) * 0.06;
    P.rightLeg.rotation.x += Math.max(0, -sh) * -0.08; P.leftLeg.rotation.x += Math.max(0, sh) * -0.08;

    // Airborne: rising tucks one knee and lifts the arms; falling spreads the arms and lets the legs trail.
    if (air > 0.01) {
      const up = Math.max(-1, Math.min(1, a.vy / 6)), fall = sstep(4, 14, -a.vy), wob = Math.sin(T * 9) * 0.12 * fall;
      const rise = Math.max(0, up), drop = Math.max(0, -up);
      P.rightLeg.rotation.x += air * (-0.55 * rise + 0.1 * drop + wob);
      P.leftLeg.rotation.x += air * (0.25 * rise - 0.2 * drop - wob);
      P.rightLeg.rotation.z += air * -0.06 * drop; P.leftLeg.rotation.z += air * 0.06 * drop;
      P.rightArm.rotation.x += air * (-0.35 * rise - (0.5 + 1.2 * fall) * drop + wob);
      P.leftArm.rotation.x += air * (-0.2 * rise - (0.5 + 1.2 * fall) * drop - wob);
      P.rightArm.rotation.z += air * -(0.25 + 0.5 * drop); P.leftArm.rotation.z += air * (0.25 + 0.5 * drop);
      P.head.rotation.x += air * 0.12 * drop;
    }
    // Landing: knees give, arms come forward, body squashes and springs back.
    if (landK > 0.001) {
      P.rightArm.rotation.x += -0.45 * landK; P.leftArm.rotation.x += -0.45 * landK;
      P.rightArm.rotation.z -= 0.15 * landK; P.leftArm.rotation.z += 0.15 * landK;
      P.body.rotation.x += 0.28 * landK;
      P.rightLeg.rotation.x -= 0.5 * landK; P.leftLeg.rotation.x -= 0.5 * landK; // thighs forward, knees bend below
      P.rightLeg.position.z = P.leftLeg.position.z = -0.8 * landK;
      P.head.position.y -= 1.6 * landK; P.body.position.y -= 1.2 * landK;
      P.rightArm.position.y -= 1.4 * landK; P.leftArm.position.y -= 1.4 * landK;
      P.head.position.z -= 1.5 * landK; P.head.rotation.x -= 0.2 * landK;
      this.inner.scale.set(PX * (1 + 0.05 * landK), PX * (1 - 0.09 * landK), PX * (1 + 0.05 * landK));
    }
    // Whole-body motion handed to applyPose (it owns the tilt group): physical bob (the hips drop by what the
    // spread legs lose in height), forward lean when running or accelerating, roll into turns, weight shift.
    const legDrop = (1 - Math.cos(Math.abs(v) * legA)) * 12 * PX * 0.8;
    a.acc = (a.acc || 0) + (((sp - (a.lsp ?? sp)) / Math.max(dt, 1e-3)) - (a.acc || 0)) * sm(6); a.lsp = sp;
    const lean = (0.05 * m + 0.17 * R) * ground + Math.max(-0.1, Math.min(0.12, a.acc * 0.012)) * ground;
    a.bLean = (a.bLean || 0) + (lean - (a.bLean || 0)) * sm(8);
    const roll = Math.max(-0.22, Math.min(0.22, turn * 0.035 * Math.min(1, sp / 5))) + Math.sin(ph) * 0.035 * m * ground + sh * 0.035;
    a.bRoll = (a.bRoll || 0) + (roll - (a.bRoll || 0)) * sm(8);
    a.bBob = -legDrop * ground + Math.abs(Math.sin(ph)) * 0.04 * R - landK * 0.16 - 0.006 * breath * (1 - m);
    a.bSway = Math.sin(ph) * 0.03 * m * ground * (1 - R * 0.5);
    a.bFree = free;
    P.head.rotation.z -= (a.bRoll || 0) * 0.7 * (free ? 1 : 0);
    // Keep the eyes level against the lean.
    P.head.rotation.x -= a.bLean * 0.8 * (free ? 1 : 0);

    // Attack / use swing.
    // Combo moves (jab, hook, uppercut, kick) animate the whole body themselves: no generic arm swing on top.
    const atk = !!st.pose && /^(jab|hook|upper|kick|hammer|superpunch|sknee|spinkick|flipkick|axe|palms|flinch|stagger|dash|tech)2?$/.test(st.pose);
    if (atk) a.swing = 1;
    else if (st.swinging && a.swing >= 1) a.swing = 0;
    if (a.swing < 1) {
      a.swing = Math.min(1, a.swing + dt / 0.3);
      const f = a.swing;
      P.body.rotation.y = Math.sin(Math.sqrt(f) * PI * 2) * 0.2;
      P.rightArm.rotation.y += P.body.rotation.y;
      P.leftArm.rotation.y += P.body.rotation.y;
      let f1 = 1 - f; f1 = 1 - f1 * f1 * f1 * f1;
      const f2 = Math.sin(f1 * PI);
      const f3 = Math.sin(f * PI) * -(P.head.rotation.x - 0.7) * 0.75;
      P.rightArm.rotation.x -= f2 * 1.2 + f3;
      P.rightArm.rotation.y += P.body.rotation.y * 2;
      P.rightArm.rotation.z += Math.sin(f * PI) * 0.4;
      // Put the body into it: a small forward lean and dip that follows the arm through.
      const lb = Math.sin(Math.min(1, f * 1.4) * PI);
      P.body.rotation.x += lb * 0.12; P.head.rotation.x -= lb * 0.06; P.leftArm.rotation.x += lb * 0.25;
    }
    // Sneak pose, eased in and out.
    a.sneak = (a.sneak || 0) + ((st.sneak ? 1 : 0) - (a.sneak || 0)) * sm(14);
    const sn = a.sneak;
    if (sn > 0.001) {
      P.body.rotation.x += 0.5 * sn;
      P.rightArm.rotation.x += 0.4 * sn; P.leftArm.rotation.x += 0.4 * sn;
      P.rightLeg.position.z += -4 * sn; P.leftLeg.position.z += -4 * sn;
      P.rightLeg.position.y -= 0.2 * sn; P.leftLeg.position.y -= 0.2 * sn;
      P.head.position.y -= 4.2 * sn; P.body.position.y -= 3.2 * sn;
      P.rightArm.position.y -= 3.2 * sn; P.leftArm.position.y -= 3.2 * sn;
    }
    if ((st.prop || null) !== (this.propKind || null)) this.setProp(st.prop);
    if (!!st.mask !== !!this.maskOn) this.setMask(st.mask);
    if ((st.eyes || null) !== (this.eyesKey || null)) this.setEyes(st.eyes);
    this.applyPose(dt, st, ph, m);
    if (st.pose && st.pose.startsWith('emote_')) this.emotePose(st.pose.slice(6), this.anim.pt || 0, st.pitch || 0);
    // Knees and elbows. The swinging leg folds its knee as it comes through, the planted one stays nearly
    // straight; running pumps bent arms; jumps tuck, landings give at the knees. Power and emote poses keep
    // limbs straight (the base weight fades out), riding sits with bent knees.
    const bw = a.bW ?? 1, cph = Math.cos(ph), sw = a.swing < 1 ? Math.sin(a.swing * PI) : 0;
    const rise = Math.max(0, Math.min(1, a.vy / 6)), drop = Math.max(0, Math.min(1, -a.vy / 6));
    const load = 0.13 * m * (1 - R * 0.4);
    let kR = load * Math.max(0, -Math.sin(ph - 0.6)) + 0.06 * m + (0.45 + 0.65 * R) * m * Math.pow(Math.max(0, -cph), 1.4) + 0.2 * Math.max(0, -sh) + air * (0.95 * rise + 0.3 * drop) + landK * 1.0 + 0.3 * sn;
    let kL = load * Math.max(0, Math.sin(ph - 0.6)) + 0.06 * m + (0.45 + 0.65 * R) * m * Math.pow(Math.max(0, cph), 1.4) + 0.2 * Math.max(0, sh) + air * (0.35 * rise + 0.4 * drop) + landK * 1.0 + 0.3 * sn;
    let eR = 0.1 + 0.15 * m + 0.85 * R * m + 0.3 * m * (0.5 + 0.5 * Math.sin(ph - 0.7)) + air * (0.3 + 0.2 * rise) + 0.45 * landK + 0.02 * breath;
    let eL = 0.1 + 0.15 * m + 0.85 * R * m + 0.3 * m * (0.5 - 0.5 * Math.sin(ph - 0.7)) + air * (0.3 + 0.2 * rise) + 0.45 * landK + 0.02 * breath;
    eR *= 1 - sw * 0.85; kR *= bw; kL *= bw; eR *= bw; eL *= bw;
    if (st.pose === 'sit') { kR = kL = 1.35; eR = eL = 0.5; }
    if (a.poseBend) [kR, kL, eR, eL] = a.poseBend;
    const kb = a.kb || (a.kb = [kR, kL, eR, eL]), kk = sm(18);
    kb[0] += (kR - kb[0]) * kk; kb[1] += (kL - kb[1]) * kk; kb[2] += (eR - kb[2]) * kk; kb[3] += (eL - kb[3]) * kk;
    const lo = n => P[n].userData.lower;
    if (lo('rightLeg')) { lo('rightLeg').rotation.set(kb[0], 0, 0); lo('leftLeg').rotation.set(kb[1], 0, 0); lo('rightArm').rotation.set(-kb[2], 0, 0); lo('leftArm').rotation.set(-kb[3], 0, 0); }
    this.applyStretch(st.stretch);
  }
  // Rubber limbs (Luffy). stretch = { r, l, rl, ll: extra reach in blocks, fat: arm thickness (Gear 4), fist: [r, g, b] }.
  // The whole limb pulls out along its length and thins like rubber; a fist stays a fist on the end.
  applyStretch(S) {
    const P = this.parts, unit = 12 * PX * (this.root.scale.x || 1);
    for (const [k, key] of [['rightArm', 'r'], ['leftArm', 'l'], ['rightLeg', 'rl'], ['leftLeg', 'll']]) {
      const part = P[k], arm = k.endsWith('Arm'), v = S ? Math.max(0, S[key] || 0) : 0, s = 1 + v / unit;
      const fat = S && S.fat && arm ? S.fat : 1, thin = s > 1 ? Math.max(0.55, Math.pow(s, -0.14)) : 1;
      part.scale.set(thin * fat, s, thin * fat);
      const lo = part.userData.lower;
      if (lo && s > 1.25) lo.rotation.x = 0; // a stretched limb is a straight rubber line
      // The fist: a solid block on the end of a long arm, so it reads as a punch, not a noodle.
      let fist = part.userData.fist;
      const show = arm && s > 1.6;
      if (show && !fist) {
        const g = new THREE.BoxGeometry(5, 5, 5), m = new THREE.MeshLambertMaterial({ color: 0xf2c6a0 });
        fist = new THREE.Mesh(g, m); fist.userData.shared = false; (lo || part).add(fist); part.userData.fist = fist;
        fist.position.set(k === 'rightArm' ? -1 : 1, lo ? -5 : -9, 0);
      }
      if (fist) {
        fist.visible = show;
        if (show) { const c = (S && S.fist) || [0.95, 0.78, 0.63]; fist.material.color.setRGB(c[0], c[1], c[2]); const z = fat * (S && S.fistK || 1); fist.scale.set(z / (thin * fat), z / s, z / (thin * fat)); }
      }
    }
  }
  // Emotes (J): wave, dance, bow, point, cheer, facepalm, and arms-to-the-sky to call a UFO.
  emotePose(kind, k, pitch) {
    const P = this.parts, R = P.rightArm, L = P.leftArm, ease = Math.min(1, k * 5), sin = Math.sin;
    if (kind === 'wave') { R.rotation.x = -2.9 * ease; R.rotation.z = -0.2 + sin(k * 11) * 0.35; P.head.rotation.z = 0.12; }
    else if (kind === 'beam') {
      R.rotation.x = L.rotation.x = -3.0 * ease; R.rotation.z = -0.28 + sin(k * 15) * 0.07; L.rotation.z = 0.28 - sin(k * 15 + 1) * 0.07;
      P.head.rotation.x = -0.75 * ease; P.body.rotation.x = -0.08 * ease; this.tilt.position.y += Math.max(0, sin(k * 3)) * 0.04;
    } else if (kind === 'dance') {
      const t = k * 8;
      R.rotation.x = -2.5 + sin(t) * 0.7; L.rotation.x = -2.5 - sin(t) * 0.7; R.rotation.z = -0.4; L.rotation.z = 0.4;
      P.rightLeg.rotation.x = Math.min(0, sin(t)) * 0.7; P.leftLeg.rotation.x = Math.min(0, -sin(t)) * 0.7;
      P.head.rotation.z = sin(t) * 0.25; P.body.rotation.y = sin(t * 0.5) * 0.35; this.tilt.rotation.z = sin(t) * 0.1; this.tilt.position.y += Math.abs(sin(t)) * 0.08;
    } else if (kind === 'bow') {
      const b = Math.min(1, k * 2.5) * (k > 1.6 ? Math.max(0, 1 - (k - 1.6) * 2.5) : 1);
      this.tilt.rotation.x = 0.8 * b; R.rotation.x = -1.0 * b; R.rotation.z = 0.7 * b; L.rotation.x = 0.6 * b; L.rotation.z = 0.2 * b;
    } else if (kind === 'point') { R.rotation.x = (-1.57 - pitch) * ease; R.rotation.z = 0; P.head.rotation.x = -pitch; }
    else if (kind === 'cheer') {
      R.rotation.x = L.rotation.x = (-2.8 + sin(k * 12) * 0.25) * ease; R.rotation.z = -0.45; L.rotation.z = 0.45; this.tilt.position.y += Math.abs(sin(k * 6)) * 0.14;
    } else if (kind === 'facepalm') { R.rotation.x = -2.3 * ease; R.rotation.z = 0.6 * ease; P.head.rotation.x = 0.4 * ease; P.head.rotation.y = 0; P.body.rotation.x = 0.1 * ease; }
  }

  // Glowing eyes (heat vision, Six Eyes, Sage Mode...): two bright slits on the face and a soft halo.
  setEyes(col) {
    this.eyesKey = col || null;
    if (this.eyesG) { this.parts.head.remove(this.eyesG); this.eyesG.traverse(x => { if (x.isMesh) { x.geometry.dispose(); x.material.dispose(); } }); this.eyesG = null; }
    if (!col) return;
    const g = new THREE.Group(), core = new THREE.MeshBasicMaterial({ color: col }), halo = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
    for (const x of [-2, 2]) { const e = new THREE.Mesh(new THREE.BoxGeometry(2, 1, 0.3), core); e.position.set(x, 4, 4.35); g.add(e); const h = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 0.6), halo); h.position.set(x, 4, 4.5); g.add(h); }
    this.eyesG = g; this.parts.head.add(g);
  }
  // Doom's Mask: steel faceplate with eye slits and a mouth grille, under a green hood. Pixel units on the head.
  setMask(on) {
    this.maskOn = !!on;
    if (this.maskG) { this.parts.head.remove(this.maskG); this.maskG.traverse(x => { if (x.isMesh) { x.geometry.dispose(); x.material.dispose(); } }); this.maskG = null; }
    if (!on) return;
    const g = new THREE.Group(), lam = c => new THREE.MeshLambertMaterial({ color: c });
    const box = (c, x, y, z, w, h, d, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m || lam(c)); o.position.set(x, y, z); g.add(o); return o; };
    const steel = lam('#a9b2b8'), dark = new THREE.MeshBasicMaterial({ color: 0x0a0f0a }), glow = new THREE.MeshBasicMaterial({ color: 0x3dff6a });
    box(0, 0, 4, 4.55, 8.6, 7.4, 0.5, steel);                 // faceplate
    box(0, 0, 4.4, 4.75, 8.2, 1.0, 0.3, lam('#8b949a'));       // brow ridge
    for (const x of [-2, 2]) { box(0, x, 4.1, 4.82, 2.2, 0.7, 0.1, dark); box(0, x, 4.1, 4.86, 1.2, 0.35, 0.06, glow); } // eye slits
    box(0, 0, 3.0, 4.82, 0.6, 2.2, 0.1, dark);                  // nose line
    for (const x of [-1.5, -0.5, 0.5, 1.5]) box(0, x, 1.3, 4.82, 0.45, 1.6, 0.1, dark); // grille
    const hood = lam('#1f6a2a');
    box(0, 0, 8.5, 0, 9.2, 1.0, 9.2, hood);                    // top
    box(0, 0, 4, -4.55, 9.2, 9.2, 0.9, hood);                    // back
    for (const x of [-4.55, 4.55]) box(0, x, 4, -0.3, 0.9, 9.2, 8.6, hood); // sides
    this.maskG = g; this.parts.head.add(g);
  }
  // Hero props held in the hands (hammer, shield, claws, ring). Pixel units, attached to the arm pivots.
  setProp(kind) {
    this.propKind = kind || null;
    for (const o of this.props || []) { o.parent.remove(o); o.traverse(x => { if (x.isMesh && !x.userData.shared) { x.geometry.dispose(); x.material.dispose(); } }); }
    this.props = []; this.board = null;
    // The Silver Surfer: chrome all over, and the board under his feet when he rides it.
    this.setChrome(kind === 'surfboard' || kind === 'chrome');
    if (kind === 'surfboard') { const b = makeBoard(); b.position.y = -0.045; this.root.add(b); this.props.push(b); this.board = b; return; }
    if (!kind || kind === 'chrome') return;
    const lam = c => new THREE.MeshLambertMaterial({ color: c }), glow = c => new THREE.MeshBasicMaterial({ color: c });
    const box = (parent, mat, x, y, z, w, h, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m; };
    const holder = arm => { const lo = this.parts[arm].userData.lower, w = new THREE.Group(), g = new THREE.Group(); if (lo) { w.position.y = -lo.position.y; lo.add(w); } else this.parts[arm].add(w); w.add(g); this.props.push(w); return g; };
    if (kind === 'hammer') {
      const g = holder('rightArm');
      box(g, lam('#5a3a22'), -1, -13, 0, 1.4, 9, 1.4);
      box(g, lam('#9aa2ad'), -1, -19, 0, 4.4, 4.4, 7.2);
      box(g, lam('#c9ced6'), -1, -19, 0, 4.7, 1.2, 7.4);
      box(g, lam('#3c2616'), -1, -8.2, 0, 1.6, 1.2, 1.6);
    } else if (kind === 'shield') {
      const g = holder('leftArm'), rings = ['#c8202a', '#f0f0f0', '#c8202a', '#1d3c9a'];
      rings.forEach((c, i) => { const r = 7 - i * 1.45; const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.8, 22).rotateZ(Math.PI / 2), lam(c)); m.position.set(3.6 + i * 0.25, -5, 0); g.add(m); });
      const st = box(g, glow('#ffffff'), 4.7, -5, 0, 0.3, 2.2, 2.2); st.rotation.x = Math.PI / 4;
    } else if (kind === 'claws' || kind === 'pclaws') {
      const long = kind === 'claws', mat = long ? lam('#dfe4ea') : lam('#7d8590');
      for (const [arm, x] of [['rightArm', -1], ['leftArm', 1]]) { const g = holder(arm); for (const z of [-1.3, 0, 1.3]) box(g, mat, x, long ? -14.5 : -11.5, z, 0.45, long ? 9 : 3, 0.35); }
    } else if (kind === 'zangetsu' || kind === 'dual') {
      // Zangetsu (Thousand-Year Blood War): a huge dark cleaver with a pale edge and a wrapped hilt.
      const g = holder('rightArm');
      box(g, lam('#e8e8e8'), -1, -10.8, 0, 1.3, 3.2, 1.3); box(g, lam('#3a3a40'), -1, -12.8, 0, 1.6, 0.9, 3.4);
      box(g, lam('#24242a'), -1, -22.5, 0.4, 0.6, 18.5, 4.6); box(g, lam('#cfd5dc'), -1, -22.5, 2.9, 0.5, 18.5, 0.7);
      if (kind === 'dual') { const h = holder('leftArm'); box(h, lam('#e8e8e8'), 1, -10.8, 0, 1.1, 2.6, 1.1); box(h, lam('#3a3a40'), 1, -12.4, 0, 1.4, 0.7, 2.4); box(h, lam('#1a1a20'), 1, -17.5, 0, 0.45, 9.5, 1.5); box(h, lam('#cfd5dc'), 1, -17.5, 0.85, 0.4, 9.5, 0.35); }
    } else if (kind === 'tensa') {
      // Tensa Zangetsu: a slim all-black blade with a manji guard and a trailing chain.
      const g = holder('rightArm');
      box(g, lam('#1d1d22'), -1, -10.8, 0, 1.1, 3, 1.1); box(g, lam('#2c2c32'), -1, -12.5, 0, 1.2, 0.6, 3); box(g, lam('#2c2c32'), -1, -12.5, 0, 3, 0.6, 1.2);
      box(g, lam('#0d0d10'), -1, -20.5, 0, 0.45, 15, 1.7); box(g, lam('#5a5f66'), -1, -20.5, 0.9, 0.4, 15, 0.3);
      for (let i = 0; i < 4; i++) box(g, lam('#6b6f75'), -1, -9 + i * 1.2, -0.8 - i * 0.6, 0.5, 0.9, 0.5);
    } else if (kind === 'katana' || kind === 'redblade') {
      // Nichirin blade: black for Tanjiro, glowing red-hot once the Mark awakens.
      const g = holder('rightArm'), red = kind === 'redblade';
      box(g, lam('#1f2a44'), -1, -10.8, 0, 1, 3.4, 1); box(g, lam('#262626'), -1, -12.7, 0, 1.8, 0.5, 2.6);
      box(g, red ? glow('#ff5a1f') : lam('#141416'), -1, -20, 0, 0.4, 14, 1.2); box(g, red ? glow('#ffc070') : lam('#8a9096'), -1, -20, 0.62, 0.36, 14, 0.25);
    } else if (kind === 'ring') {
      const g = holder('rightArm');
      box(g, glow('#33ff66'), -1, -8.6, 2.2, 1.6, 1.6, 0.8);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x33ff66, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
      s.scale.set(5, 5, 1); s.position.set(-1, -8.6, 2.8); g.add(s);
    }
  }

  // Power / riding poses layered on top of the base animation. Every hero has its own flight and action
  // poses; pose changes cross-fade so nothing snaps. A trailing '2' mirrors the pose (left-hand version).
  applyPose(dt, st, s, m) {
    const MOVE_TILT = { surf_ride: 0.1, surf_fast: 0.28, surf_hover: 0, surf_up: -0.12, surf_dive: 0.32, surf_back: -0.18, surf_blast: 0.05, surf_raise: -0.05, surf_lie: 0, ninja: 0.75, glide: 1.15, pounce: 1.0, sealeap: 1.25, leap: 0.25, fall: -0.15, climb: 0, surf: 0, takeoff: 0, takeoff_jet: 0, takeoff_float: 0, land_hero: 0, land_smash: 0, land_crouch: 0, land_spider: 0, land_soft: 0, webdive: 1.7, webfall: 0.85, webfly: 0.3, wallup: -1.2, perch: 0.15 };
    const P = this.parts, a = this.anim, PI = Math.PI;
    a.poseBend = null; // a pose may set [kneeR, kneeL, elbowR, elbowL] (radians, positive = bent)
    let pose = st.pose || null, mir = false;
    if (pose && pose.endsWith('2')) { mir = true; pose = pose.slice(0, -1); }
    if (pose !== a.lastPose || mir !== a.lastMir) { a.pt = 0; a.snap = a.last || null; a.snapTy = a.lastTy; a.snapTr = a.lastTr; a.bt = 0; a.bl = blendTime(a.lastPose, pose); } else a.pt = (a.pt || 0) + dt;
    a.t = (a.t || 0) + dt; a.bt = (a.bt ?? 1) + dt;
    const t = a.t, k = a.pt, sg = mir ? -1 : 1;
    // Riding the board: the whole body turns side-on to it (left foot forward), eased in and out.
    const surf = !!pose && pose.startsWith('surf_');
    a.stance = (a.stance || 0) + ((surf && pose !== 'surf_lie' ? -1.25 : 0) - (a.stance || 0)) * Math.min(1, dt * (pose === 'surf_lie' || a.lastPose === 'surf_lie' ? 3 : 9));
    this.inner.rotation.order = 'YXZ'; this.inner.rotation.set(0, a.stance, 0); this.inner.position.x = this.inner.position.z = 0;
    if (!surf) a.sLie = a.sFlex = a.sSpr = undefined;
    const fly = !!pose && (pose.startsWith('fly') || pose === 'float');
    const hover = !!pose && (pose.startsWith('hover') || pose === 'meditate');
    // Body tilt: flat out when flying fast (steeper when climbing or diving), upright when hovering.
    let tt = 0;
    if (fly) {
      if (pose.startsWith('fly_up')) tt = pose === 'fly_up_mystic' ? 0 : pose === 'fly_up_free' ? -0.06 : 0.12 + Math.sin(t * 1.7) * 0.04;
      else if (pose === 'fly_dive_free') tt = 0.2;
      else if (pose.startsWith('fly_dive')) tt = 2.55;
      else if (pose === 'fly_free') tt = Math.max(0.25, Math.min(1.1, 0.6 - (st.pitch || 0) * 0.35));
      else if (pose.startsWith('fly_back')) tt = -0.32;
      else if (pose.startsWith('fly_side')) tt = 0.4;
      else if (FLY_TILT[pose] !== undefined) tt = FLY_TILT[pose];
      else tt = pose === 'float' ? 0.3 : Math.max(0.45, Math.min(2.0, (pose === 'fly_flame' || pose === 'fly_super' ? 1.5 : 1.35) - (st.pitch || 0) * 0.65));
    }
    else if (MOVE_TILT[pose] !== undefined) tt = MOVE_TILT[pose];
    else if (pose === 'run') tt = 0.12; else if (hover && pose !== 'meditate') tt = 0.1; else if (pose === 'charge') tt = 0.3;
    a.tilt = (a.tilt || 0) + (tt - (a.tilt || 0)) * Math.min(1, dt * 6);
    // Bank into turns while flying.
    const wrap = x => Math.atan2(Math.sin(x), Math.cos(x));
    const yr = a.prevYaw === undefined ? 0 : wrap(st.yaw - a.prevYaw) / Math.max(dt, 1e-3); a.prevYaw = st.yaw;
    let bankT = fly || surf ? Math.max(-0.75, Math.min(0.75, yr * (surf ? 0.3 : 0.22))) : 0;
    if (pose && pose.startsWith('fly_side')) bankT = (mir ? -1 : 1) * 0.6;
    a.bank = (a.bank || 0) + (bankT - (a.bank || 0)) * Math.min(1, dt * 5);
    this.tilt.rotation.set(a.tilt, 0, a.bank);
    this.tilt.position.y = 0.9;
    // Base-layer body motion (bob, lean, roll from animate), faded in and out with pose changes.
    a.bW = (a.bW || 0) + ((a.bFree ? 1 : 0) - (a.bW || 0)) * Math.min(1, dt * 10);
    this.tilt.position.x = (a.bSway || 0) * (a.bW || 0);
    if (a.bW > 0.001) { this.tilt.rotation.x += (a.bLean || 0) * a.bW; this.tilt.rotation.z += (a.bRoll || 0) * a.bW; this.tilt.position.y += (a.bBob || 0) * a.bW; }
    const R = mir ? P.leftArm : P.rightArm, L = mir ? P.rightArm : P.leftArm;
    const hx = P.head.rotation.x, bob = (sp, amp) => { this.tilt.position.y = 0.9 + Math.sin(t * sp) * amp; };
    const lookFwd = () => { P.head.rotation.x = -st.pitch - a.tilt + 0.15; };
    const legsTrail = (sp = 3, amp = 0.06, l0 = 0.08, l1 = 0.16) => { P.rightLeg.rotation.set(l0 + Math.sin(t * sp) * amp, 0, 0.04); P.leftLeg.rotation.set(l1 + Math.sin(t * sp + 1) * amp, 0, -0.04); };
    const legsDangle = (sp = 2) => { P.rightLeg.rotation.x = 0.15 + Math.sin(t * sp) * 0.1; P.leftLeg.rotation.x = -0.05 + Math.sin(t * sp + 1.5) * 0.1; };
    const aim = (arm, dz = 0) => arm.rotation.set(-PI / 2 + hx, 0, dz);
    const pb = (kR, kL, eR, eL) => { a.poseBend = mir ? [kL, kR, eL, eR] : [kR, kL, eR, eL]; }; // knee/elbow bends for this pose, mirror-aware
    const ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    const mixv = (p, q, f) => p + (q - p) * f;
    // Landing crouch: drop fast, hold, then rise back up over the second half.
    const landCurve = (k, dur) => k < 0.07 ? ease(k / 0.07) : 1 - ease((k - dur * 0.5) / (dur * 0.45));
    switch (pose) {
      case 'run': case 'airrun': {
        // Speedster sprint (docs/speedsters.md section 5), on the ground ('run') or on air ('airrun'). Everything
        // blends on the direction of travel relative to the body, smoothed so nothing snaps:
        //   f = forward (1) .. backward (-1), sd = sideways, vv = climbing (1) .. diving (-1) (air only).
        // Ground: whole-body lean from the hips (more with speed and acceleration), banking into turns
        // (atan(v w / g) x 0.45), stride rate 2.4 + 0.17 v cycles/s (max 8), high knees, locked elbows.
        // Air: slower, longer strides, body laid forward, arms swept back; climbing stands you up with knees driving
        // high and arms pumping; diving lays you into it with the legs trailing. Backward plays the cycle in reverse
        // (a back-pedal sprint) leaning back. Sideways leans toward the travel.
        const air = pose === 'airrun', sp = st.speed || 0, kk = Math.max(0, Math.min(1, (sp - 7) / 28));
        const wrp = x => Math.atan2(Math.sin(x), Math.cos(x)), my = st.moveYaw || 0;
        const rel = wrp(my - (a.bodyYaw || 0)), sm = r => Math.min(1, dt * r);
        a.sfF = (a.sfF ?? 1) + (Math.cos(rel) - (a.sfF ?? 1)) * sm(6);
        a.sfS = (a.sfS || 0) + (Math.sin(rel) - (a.sfS || 0)) * sm(6);
        a.sfV = (a.sfV || 0) + ((air ? Math.max(-1, Math.min(1, (a.vy || 0) / 14)) : 0) - (a.sfV || 0)) * sm(5);
        a.sfA = (a.sfA || 0) + ((air ? 1 : 0) - (a.sfA || 0)) * sm(7); // ground <-> air blend
        const f = a.sfF, fw = Math.max(0, f), bk = Math.max(0, -f), sd = a.sfS, up = Math.max(0, a.sfV), dn = Math.max(0, -a.sfV), A = a.sfA, G = 1 - A;
        const om = a.sfMy === undefined ? 0 : wrp(my - a.sfMy) / Math.max(dt, 1e-3); a.sfMy = my;
        const bankT = Math.max(-0.55, Math.min(0.55, Math.atan(om * Math.min(sp, 52) / 28) * 0.45)) * fw;
        a.sfBank = (a.sfBank || 0) + (bankT - (a.sfBank || 0)) * sm(8);
        a.sfSp = a.sfSp ?? sp; const accl = (sp - a.sfSp) / Math.max(dt, 1e-3); a.sfSp = sp;
        a.sfAcc = (a.sfAcc || 0) + (Math.max(-30, Math.min(60, accl)) - (a.sfAcc || 0)) * sm(5);
        // Stride: forward runs the cycle forward, backward runs it in reverse (smoothly through sideways).
        const rate = G * Math.min(8, 2.4 + sp * 0.17) + A * Math.min(5, 1.6 + sp * 0.08);
        a.sfPh = (a.sfPh || 0) + dt * 2 * PI * rate * (f >= -0.15 ? 1 : -1) * (0.75 + 0.25 * Math.abs(f));
        const q = a.sfPh, cq = Math.cos(q), cl = Math.cos(q + PI), sq = Math.sin(q), sl = Math.sin(q + PI);
        // Lean: forward sprint vs back-pedal, more in the air, upright climbing, laid down diving.
        const leanG = (0.2 + 0.3 * kk + Math.max(0, a.sfAcc) * 0.004) * fw - 0.42 * bk; // cancels the base layer's run lean too
        const leanA = (0.65 + Math.min(0.25, sp * 0.004)) * fw - 0.3 * bk - 0.55 * up * fw + 0.45 * dn;
        const lean = G * leanG + A * leanA;
        this.tilt.rotation.x += lean; this.tilt.rotation.z += a.sfBank * (G + 0.6 * A) + sd * 0.18 * kk;
        this.tilt.position.y += G * (Math.abs(sq) * 0.05 - 0.05); // a bounce each footfall on the ground
        P.body.rotation.x = 0.1 * G + 0.05 * A; P.head.rotation.x = -(lean + 0.1) - (st.pitch || 0) * 0.3 + 0.05 + 0.1 * A;
        // Legs: ground stride, air reaching stride, climbing high knees, diving trailing legs.
        const strideAmp = 1.05 * (1 - 0.3 * bk) * G + A * (1.35 - 0.75 * dn - 0.15 * up);
        const legBase = -0.45 * G + A * (-0.35 - 0.45 * up + 0.35 * dn);
        P.rightLeg.rotation.set(legBase + strideAmp * cq, 0, 0.03 + 0.05 * A); P.leftLeg.rotation.set(legBase + strideAmp * cl, 0, -0.03 - 0.05 * A);
        // Arms: pumping on the ground and climbing, swept back like wings in a forward/diving leap, forward for
        // balance when going backwards in the air.
        const pump = 1.1 * G + A * (0.15 + 0.85 * up), sw = Math.sin(t * 9) * 0.06 * A;
        const armBase = -0.3 * G + A * (0.95 * (1 - up) * fw + 0.3 * dn - 0.25 * up - 0.6 * bk);
        P.rightArm.rotation.set(armBase + sw - pump * cq, 0, -0.14 - 0.14 * A); P.leftArm.rotation.set(armBase - sw - pump * cl, 0, 0.14 + 0.14 * A);
        // Knees fold on the forward swing (more when climbing, less when diving); elbows near 90 when pumping.
        const kAmp = 1.9 * G + A * (1.4 + 0.6 * up - 0.8 * dn);
        const kR = 0.2 + kAmp * Math.pow(Math.max(0, sq), 0.8), kL = 0.2 + kAmp * Math.pow(Math.max(0, sl), 0.8);
        const el = G * 1.35 + A * (0.35 + 1.1 * up);
        a.poseBend = [kR, kL, el + 0.3 * G * Math.max(0, cq), el + 0.3 * G * Math.max(0, cl)]; break; }
      case 'skid': {
        // Slide to a stop: leaning back against the momentum, front leg braced out ahead, back knee dropped low,
        // arms thrown out for balance, the body shuddering as the feet plough.
        const j = Math.sin(t * 47) * 0.03;
        this.tilt.rotation.x += -0.42 + j; this.tilt.position.y -= 0.16;
        P.body.rotation.x = 0.2; P.head.rotation.x = 0.25;
        P.rightLeg.rotation.set(-0.95 + j, 0, 0.06); P.leftLeg.rotation.set(0.55, 0, -0.1);
        P.rightArm.rotation.set(-0.9 + j, 0, -0.85); P.leftArm.rotation.set(-0.4, 0, 1.0 - j);
        a.poseBend = [0.25, 1.5, 0.5, 0.7]; break; }
      // ---------- flight ----------
      case 'fly': // classic: one fist punched forward, the other swept back
        lookFwd(); R.rotation.set(-PI + 0.1, 0, -0.1 * sg); L.rotation.set(0.25, 0, 0.15 * sg); legsTrail(); break;
      case 'fly_dual': // both fists forward, glowing
        lookFwd(); R.rotation.set(-PI + 0.12, 0, 0.1 * sg); L.rotation.set(-PI + 0.12, 0, -0.1 * sg); legsTrail(4, 0.05, 0.1, 0.12); break;
      case 'fly_jet': { // armour: arms locked back, palms aiming behind as stabilisers, legs straight on the boot jets
        lookFwd(); const j = Math.sin(t * 37) * 0.025;
        P.rightArm.rotation.set(0.4 + j, 0, -0.2); P.leftArm.rotation.set(0.4 - j, 0, 0.2);
        P.rightLeg.rotation.set(0.04 + j, 0, 0.03); P.leftLeg.rotation.set(0.04 - j, 0, -0.03); break; }
      case 'fly_super': { // past the sound barrier: fist forward, the other arm pinned, legs locked, body shuddering
        lookFwd(); const j = Math.sin(t * 43) * 0.02;
        R.rotation.set(-PI + 0.04 + j, 0, -0.04 * sg); L.rotation.set(0.06 - j, 0, 0.04 * sg);
        P.rightLeg.rotation.set(0.03 + j, 0, 0.015); P.leftLeg.rotation.set(0.03 - j, 0, -0.015); this.tilt.position.y = 0.9 + j * 2; break; }
      // Climbing straight up: the fist punches up to the sky over the first moment, the other arm tucks in tight,
      // legs pull together and stream underneath with the toes pointed, and the whole body corkscrews a little.
      case 'fly_up': {
        const u = ease(k / 0.28), sw = Math.sin(t * 2.2);
        P.head.rotation.x = Math.min(0.5, -st.pitch * 0.4 - 0.45 * u);
        R.rotation.set(-0.4 * (1 - u) + (-PI + 0.05) * u, 0, -0.08 * sg + sw * 0.03);
        L.rotation.set(0.2 + 0.15 * u, 0, (0.25 - 0.13 * u) * sg);
        P.rightLeg.rotation.set(0.1 + Math.sin(t * 4) * 0.05, 0, 0.03 - 0.02 * u); P.leftLeg.rotation.set(0.24 + Math.sin(t * 4 + 1.4) * 0.05, 0, -0.03 + 0.02 * u);
        P.body.rotation.y = sw * 0.08 * u; this.tilt.rotation.z += Math.sin(t * 1.1) * 0.05 * u; bob(3, 0.03); break; }
      // Plain creative flight: relaxed and easy, no hero fist.
      case 'fly_free': // cruising: leaning into it, arms loose and back by the sides, legs trailing
        lookFwd(); P.rightArm.rotation.set(0.45 + Math.sin(t * 2.4) * 0.07, 0, -0.32); P.leftArm.rotation.set(0.45 + Math.sin(t * 2.4 + 1) * 0.07, 0, 0.32);
        legsTrail(2.4, 0.07, 0.12, 0.22); break;
      case 'hover_free': // treading air: arms out a little, legs paddling slowly
        P.rightArm.rotation.set(-0.15 + Math.sin(t * 2) * 0.12, 0, -0.42 - Math.sin(t * 2) * 0.08); P.leftArm.rotation.set(-0.15 + Math.sin(t * 2 + PI) * 0.12, 0, 0.42 + Math.sin(t * 2) * 0.08);
        P.rightLeg.rotation.set(0.2 * Math.sin(t * 2), 0, 0.06); P.leftLeg.rotation.set(-0.2 * Math.sin(t * 2), 0, -0.06); bob(2, 0.06); break;
      case 'fly_up_free': { // rising: arms sweep down and back like a push off the air, legs together, looking up
        const u = ease(k / 0.3), push = Math.sin(t * 3.2);
        P.head.rotation.x = -0.35 * u + hx * (1 - u);
        P.rightArm.rotation.set(0.3 + push * 0.12, 0, -0.25 - 0.35 * u + push * 0.08); P.leftArm.rotation.set(0.3 + push * 0.12, 0, 0.25 + 0.35 * u - push * 0.08);
        P.rightLeg.rotation.set(0.12 + Math.sin(t * 3.2 + 0.8) * 0.06, 0, 0.02); P.leftLeg.rotation.set(0.2 + Math.sin(t * 3.2 + 2) * 0.06, 0, -0.02); bob(3.2, 0.04); break; }
      case 'fly_dive_free': // sinking: knees up a touch, arms raised out to the sides
        P.head.rotation.x = 0.3; P.rightArm.rotation.set(-0.3, 0, -1.0 + Math.sin(t * 3) * 0.06); P.leftArm.rotation.set(-0.3, 0, 1.0 - Math.sin(t * 3) * 0.06);
        P.rightLeg.rotation.set(-0.35, 0, 0.08); P.leftLeg.rotation.set(-0.15, 0, -0.08); break;
      case 'fly_back_free': // drifting back: leaning back, hands out in front
        lookFwd(); P.rightArm.rotation.set(-1.0, 0, -0.3); P.leftArm.rotation.set(-1.0, 0, 0.3); P.rightLeg.rotation.set(-0.35 + Math.sin(t * 2.4) * 0.1, 0, 0.05); P.leftLeg.rotation.set(-0.1, 0, -0.05); break;
      case 'fly_up_jet': { // rising on full thrust: palms down by the hips, legs locked, a little wobble on the jets
        const j = Math.sin(t * 37) * 0.03; P.head.rotation.x = -0.3; this.tilt.rotation.z += Math.sin(t * 2.6) * 0.04; bob(5, 0.02);
        P.rightArm.rotation.set(0.12 + j, 0, -0.32); P.leftArm.rotation.set(0.12 - j, 0, 0.32);
        P.rightLeg.rotation.set(0.02 + j, 0, 0.04); P.leftLeg.rotation.set(0.02 - j, 0, -0.04); break; }
      case 'fly_up_hammer': // hauled up by the hammer, legs swinging under it
        P.head.rotation.x = -0.45; P.rightArm.rotation.set(-PI + 0.02, Math.sin(t * 3) * 0.2, -0.04); P.leftArm.rotation.set(0.35, 0, 0.3);
        P.rightLeg.rotation.x = 0.2 + Math.sin(t * 4) * 0.2; P.leftLeg.rotation.x = -0.1 + Math.sin(t * 4 + 1.6) * 0.2; break;
      case 'fly_up_mystic': // rising with arms lifted in a V, palms open
        P.head.rotation.x = -0.3; P.rightArm.rotation.set(-2.55 + Math.sin(t * 2) * 0.06, 0, -0.55); P.leftArm.rotation.set(-2.55 + Math.sin(t * 2 + 1) * 0.06, 0, 0.55);
        P.rightLeg.rotation.set(0.2, 0, 0.05); P.leftLeg.rotation.set(0.35, 0, -0.05); break;
      // Head-first dive: arms together over the head like a diver, legs streaming.
      case 'fly_dive':
        P.head.rotation.x = -0.6; R.rotation.set(-PI + 0.05, 0, 0.12 * sg); L.rotation.set(-PI + 0.05, 0, -0.12 * sg);
        P.rightLeg.rotation.set(0.04 + Math.sin(t * 14) * 0.06, 0, 0.02); P.leftLeg.rotation.set(0.04 + Math.sin(t * 14 + 2) * 0.06, 0, -0.02); break;
      case 'fly_dive_jet': { // power dive: arms swept back, boots firing
        const j = Math.sin(t * 41) * 0.025; P.head.rotation.x = -0.6;
        P.rightArm.rotation.set(0.32 + j, 0, -0.12); P.leftArm.rotation.set(0.32 - j, 0, 0.12); P.rightLeg.rotation.set(j, 0, 0.02); P.leftLeg.rotation.set(-j, 0, -0.02); break; }
      // Backing up: leaning back, hands out in front braking, legs kicking forward.
      case 'fly_back':
        lookFwd(); R.rotation.set(-1.45 + Math.sin(t * 3) * 0.06, 0, -0.32 * sg); L.rotation.set(-1.3 + Math.sin(t * 3 + 1) * 0.06, 0, 0.38 * sg);
        P.rightLeg.rotation.set(-0.55 + Math.sin(t * 2.6) * 0.18, 0, 0.06); P.leftLeg.rotation.set(-0.25 + Math.sin(t * 2.6 + PI) * 0.18, 0, -0.06); break;
      case 'fly_back_jet': { // reverse thrust: both palms forward firing as air brakes
        lookFwd(); const j = Math.sin(t * 33) * 0.03;
        P.rightArm.rotation.set(-1.52 + j, 0, -0.12); P.leftArm.rotation.set(-1.52 - j, 0, 0.12);
        P.rightLeg.rotation.set(-0.3 + j, 0, 0.05); P.leftLeg.rotation.set(-0.3 - j, 0, -0.05); break; }
      case 'fly_back_hammer': // drifting back with the hammer held out on guard
        lookFwd(); P.rightArm.rotation.set(-1.25 + Math.sin(t * 2) * 0.08, 0, -0.2); P.leftArm.rotation.set(-0.8, 0, 0.45);
        P.rightLeg.rotation.set(-0.5 + Math.sin(t * 2.4) * 0.12, 0, 0.05); P.leftLeg.rotation.set(-0.15, 0, -0.05); break;
      case 'fly_back_mystic': // gliding back, palms out holding a ward
        lookFwd(); P.rightArm.rotation.set(-1.6, 0, -0.55 + Math.sin(t * 2) * 0.05); P.leftArm.rotation.set(-1.6, 0, 0.55 - Math.sin(t * 2) * 0.05);
        P.rightLeg.rotation.set(-0.7, 0, -0.35); P.leftLeg.rotation.set(-0.7, 0, 0.35); break;
      // Sliding sideways: rolled over, the leading arm reaching out, legs swept behind the roll.
      case 'fly_side':
        lookFwd(); R.rotation.set(-0.35, 0, -1.45 * sg + Math.sin(t * 2.5) * 0.06); L.rotation.set(0.25, 0, 0.35 * sg);
        P.rightLeg.rotation.set(0.15, 0, (mir ? -0.05 : 0.28)); P.leftLeg.rotation.set(0.22, 0, (mir ? -0.28 : 0.05)); break;
      case 'fly_side_jet': { // side thrusters: the trailing palm fires out to the side
        lookFwd(); const j = Math.sin(t * 35) * 0.03;
        R.rotation.set(0.05, 0, -0.35 * sg + j); L.rotation.set(-0.1, 0, 1.35 * sg - j);
        P.rightLeg.rotation.set(0.05, 0, 0.06); P.leftLeg.rotation.set(0.05, 0, -0.06); break; }
      case 'hover_jet': { // hovering on repulsors: palms down and out, little thrust corrections
        const j = Math.sin(t * 31) * 0.03;
        P.rightArm.rotation.set(0.15 + Math.sin(t * 1.7) * 0.08, 0, -0.5 + j); P.leftArm.rotation.set(0.15 + Math.sin(t * 1.7 + 1) * 0.08, 0, 0.5 - j);
        P.rightLeg.rotation.set(0.05, 0, 0.1); P.leftLeg.rotation.set(0.05, 0, -0.1); bob(2.6, 0.04); break; }
      case 'fly_hammer': // thunder god: hammer arm thrown forward, dragged through the sky
        lookFwd(); P.rightArm.rotation.set(-PI + 0.05, 0, -0.05); P.leftArm.rotation.set(0.5, 0, 0.22); legsTrail(2.5, 0.12, 0.25, -0.1); break;
      case 'hover_hammer': // twirling the hammer overhead
        P.rightArm.rotation.set(-PI + 0.25, t * 22, -0.25); P.leftArm.rotation.set(-0.15, 0, 0.4); legsDangle(2); bob(2, 0.05); break;
      case 'fly_wind': // weather witch: arms spread like wings riding the wind
        lookFwd(); P.rightArm.rotation.set(0.1, 0, -1.35 + Math.sin(t * 2) * 0.12); P.leftArm.rotation.set(0.1, 0, 1.35 - Math.sin(t * 2) * 0.12); legsTrail(2, 0.05, 0.05, 0.08); break;
      case 'hover_wind': // arms raised to the sky, robes in the gale
        P.rightArm.rotation.set(-0.3, 0, -2.25 + Math.sin(t * 1.6) * 0.12); P.leftArm.rotation.set(-0.3, 0, 2.25 - Math.sin(t * 1.6 + 0.6) * 0.12); legsDangle(1.6); bob(1.6, 0.06); break;
      case 'fly_flame': // human torch: streamlined, both hands forward like a comet
        lookFwd(); P.rightArm.rotation.set(-PI + 0.15, 0, 0.06); P.leftArm.rotation.set(-PI + 0.15, 0, -0.06); legsTrail(9, 0.08, 0.3, 0.12); break;
      case 'hover_flame': // tucked, palms up full of fire
        P.rightArm.rotation.set(-0.8, 0, -0.45); P.leftArm.rotation.set(-0.8, 0, 0.45); P.rightLeg.rotation.x = -0.6 + Math.sin(t * 3) * 0.08; P.leftLeg.rotation.x = 0.1; bob(3, 0.05); break;
      case 'fly_ring': // ring fist leads, other arm at the side
        lookFwd(); P.rightArm.rotation.set(-PI + 0.1, 0, -0.08); P.leftArm.rotation.set(0.15, 0, 0.1); legsTrail(2.5, 0.04, 0.06, 0.06); break;
      case 'hover_ring': // ring held up in front, ready
        P.rightArm.rotation.set(-1.75, 0, 0.45); P.leftArm.rotation.set(0.05, 0, 0.2); legsDangle(2); bob(2, 0.05); break;
      case 'hover_glow': // cosmic: arms out, palms down, radiating
        P.rightArm.rotation.set(-0.4, 0, -0.95 + Math.sin(t * 2) * 0.05); P.leftArm.rotation.set(-0.4, 0, 0.95 - Math.sin(t * 2) * 0.05); P.head.rotation.x -= 0.15; legsDangle(2); bob(2, 0.05); break;
      case 'hover_hips': // hands-on-hips hero hover
        P.rightArm.rotation.set(0.3, 0, -0.6); P.leftArm.rotation.set(0.3, 0, 0.6); P.rightLeg.rotation.set(0.05 + Math.sin(t * 1.5) * 0.04, 0, 0.1); P.leftLeg.rotation.set(-0.03, 0, -0.1); bob(1.5, 0.05); break;
      // ---------- each hero's own way of flying ----------
      case 'fly_ki': // Saiyan: rigid as a missile, fists clenched down by the hips, legs locked together
        lookFwd(); P.rightArm.rotation.set(0.18, 0, -0.12); P.leftArm.rotation.set(0.18, 0, 0.12); P.rightLeg.rotation.set(0.02, 0, 0.02); P.leftLeg.rotation.set(0.02, 0, -0.02); pb(0, 0, 0.5, 0.5); break;
      case 'hover_ki': // Saiyan: powered-up stance in the air, fists at the sides, legs apart
        P.rightArm.rotation.set(0.15, 0, -0.35); P.leftArm.rotation.set(0.15, 0, 0.35); P.rightLeg.rotation.set(-0.1, 0, 0.2); P.leftLeg.rotation.set(0.1, 0, -0.2); pb(0.35, 0.2, 1.1, 1.1); bob(2.2, 0.04); break;
      case 'fly_pocket': case 'hover_pocket': // Gojo: strolling on nothing, hands in his pockets, head tilted
        P.rightArm.rotation.set(0.12, 0, -0.18); P.leftArm.rotation.set(0.12, 0, 0.18); pb(0, 0.1, 0.75, 0.75); P.head.rotation.z = 0.12;
        if (pose === 'fly_pocket') { P.rightLeg.rotation.set(0.15 + Math.sin(t * 2) * 0.1, 0, 0); P.leftLeg.rotation.set(0.25 - Math.sin(t * 2) * 0.1, 0, 0); } else { P.rightLeg.rotation.set(0, 0, 0.03); P.leftLeg.rotation.set(0.2, 0, -0.03); bob(1.4, 0.05); } break;
      case 'fly_ninja': // Naruto run through the sky: arms swept straight back, legs sprinting
        lookFwd(); P.rightArm.rotation.set(1.25, 0, -0.15); P.leftArm.rotation.set(1.25, 0, 0.15);
        P.rightLeg.rotation.x = Math.sin(t * 16) * 0.9; P.leftLeg.rotation.x = -Math.sin(t * 16) * 0.9; pb(0.6 + Math.sin(t * 16) * 0.4, 0.6 - Math.sin(t * 16) * 0.4, 0, 0); break;
      case 'fly_sword': // Ichigo stepping on spirit particles: running on air, the sword arm trailed back
        lookFwd(); R.rotation.set(0.9, 0, -0.25 * sg); L.rotation.set(-0.4 + Math.sin(t * 9) * 0.5, 0, 0.15 * sg);
        P.rightLeg.rotation.x = Math.sin(t * 9) * 0.7; P.leftLeg.rotation.x = -Math.sin(t * 9) * 0.7; pb(0.4 + Math.max(0, Math.sin(t * 9)) * 0.6, 0.4 + Math.max(0, -Math.sin(t * 9)) * 0.6, 0.2, 0.3); break;
      case 'hover_sword': // standing on the air, blade held low and ready
        R.rotation.set(-0.5, 0, -0.35 * sg); L.rotation.set(0.1, 0, 0.2 * sg); P.rightLeg.rotation.set(-0.25, 0, 0.12); P.leftLeg.rotation.set(0.2, 0, -0.12); pb(0.45, 0.15, 0.3, 0.2); bob(1.8, 0.03); break;
      case 'fly_bound': case 'hover_bound': { // Gear 4: bouncing on the air like a rubber ball, huge arms up and out
        const b = Math.abs(Math.sin(t * (pose === 'fly_bound' ? 7 : 5)));
        this.tilt.position.y = 0.9 + b * 0.35; P.rightArm.rotation.set(-0.6, 0, -0.9 + b * 0.2); P.leftArm.rotation.set(-0.6, 0, 0.9 - b * 0.2);
        P.rightLeg.rotation.set(-0.6 - (1 - b) * 0.5, 0, 0.25); P.leftLeg.rotation.set(-0.6 - (1 - b) * 0.5, 0, -0.25); pb(1.2 + (1 - b) * 0.8, 1.2 + (1 - b) * 0.8, 0.7, 0.7);
        P.body.rotation.x = 0.15; break; }
      case 'fly_cloud': // Gear 5: lounging on his back across the sky, hands behind the head, legs crossed
        P.rightArm.rotation.set(-2.6, 0, 0.9); P.leftArm.rotation.set(-2.6, 0, -0.9); pb(0, 0.15, 2.2, 2.2);
        P.rightLeg.rotation.set(-0.1, 0, -0.18); P.leftLeg.rotation.set(-0.25, 0, 0.12); P.head.rotation.x = 0.55; bob(3, 0.08); break;
      case 'hover_cloud': // Gear 5: cross-legged in mid-air, rocking with laughter
        P.rightLeg.rotation.set(-1.4, 0, -0.7); P.leftLeg.rotation.set(-1.4, 0, 0.7); pb(2, 2, 2.2, 2.2);
        P.rightArm.rotation.set(-2.6, 0, 0.85); P.leftArm.rotation.set(-2.6, 0, -0.85); P.head.rotation.x = -0.3 + Math.sin(t * 9) * 0.08; this.tilt.rotation.x += Math.sin(t * 9) * 0.08; this.tilt.position.y += 0.3; break;
      case 'fly_deku': // Deku floating: arms spread out behind like wings, legs together, green sparks
        lookFwd(); P.rightArm.rotation.set(0.5, 0, -1.0); P.leftArm.rotation.set(0.5, 0, 1.0); legsTrail(3, 0.05, 0.1, 0.18); break;
      case 'hover_deku': // ready stance in the air, fists up
        P.rightArm.rotation.set(-1.2, 0, -0.2); P.leftArm.rotation.set(-1.0, 0, 0.25); pb(0.3, 0.5, 1.4, 1.5); P.rightLeg.rotation.set(-0.3, 0, 0.08); P.leftLeg.rotation.set(0.15, 0, -0.08); bob(2.5, 0.04); break;
      case 'fly_viltrum': case 'hover_viltrum': // Viltrumite: arms folded across the chest, utterly unbothered
        P.rightArm.rotation.set(-1.25, 0.1, 0.75); P.leftArm.rotation.set(-1.15, -0.1, -0.75); pb(0, 0, 1.4, 1.4);
        if (pose === 'fly_viltrum') { lookFwd(); P.rightLeg.rotation.set(0.03, 0, 0.02); P.leftLeg.rotation.set(0.03, 0, -0.02); } else { P.rightLeg.rotation.set(0.02, 0, 0.05); P.leftLeg.rotation.set(0.12, 0, -0.03); bob(1.2, 0.03); } break;
      case 'fly_scrappy': // Invincible: one fist up front, the other arm pumping, knees bent, still learning
        lookFwd(); R.rotation.set(-PI + 0.15, 0, -0.1 * sg); L.rotation.set(0.5 + Math.sin(t * 5) * 0.2, 0, 0.3 * sg); P.rightLeg.rotation.set(0.2, 0, 0.05); P.leftLeg.rotation.set(0.45, 0, -0.05); pb(0.5, 0.9, 0, 0.6); break;
      case 'fly_bolt': // Shazam: one fist forward, the other on the hip, cape snapping
        lookFwd(); R.rotation.set(-PI + 0.08, 0, -0.08 * sg); L.rotation.set(0.35, 0, 0.65 * sg); legsTrail(3, 0.05, 0.05, 0.12); pb(0.05, 0.12, 0, 1.6); break;
      case 'fly_streak': // Supergirl: arms swept back along the body, chin up, like a streak of light
        lookFwd(); P.rightArm.rotation.set(0.4, 0, -0.08); P.leftArm.rotation.set(0.4, 0, 0.08); legsTrail(5, 0.04, 0.04, 0.12); P.head.rotation.x -= 0.15; break;
      case 'fly_cannon': // Cyborg: sonic cannon arm aimed ahead, the other trailing, boot jets
        lookFwd(); { const j = Math.sin(t * 37) * 0.025; R.rotation.set(-PI + 0.12 + j, 0, -0.06 * sg); L.rotation.set(0.45 - j, 0, 0.2 * sg); P.rightLeg.rotation.set(0.04 + j, 0, 0.02); P.leftLeg.rotation.set(0.04 - j, 0, -0.02); } break;
      case 'hover_gun': // War Machine: hovering on the boot jets, the gun levelled in both hands
        { const j = Math.sin(t * 31) * 0.03; aim(R, 0.1 * sg + j); L.rotation.set(-PI / 2 + hx + 0.2, 0, -0.45 * sg); P.rightLeg.rotation.set(0.05, 0, 0.08); P.leftLeg.rotation.set(0.05, 0, -0.08); bob(2.6, 0.04); } break;
      case 'fly_regal': case 'hover_regal': // Doom: upright, hands open at the sides, gliding like a monarch
        P.rightArm.rotation.set(0.1, 0, -0.32); P.leftArm.rotation.set(0.1, 0, 0.32); pb(0, 0, 0.25, 0.25); P.rightLeg.rotation.set(0.05, 0, 0.02); P.leftLeg.rotation.set(0.1, 0, -0.02); bob(1.3, 0.03); break;
      case 'fly_phase': case 'hover_phase': // Vision: weightless and still, arms loose at the sides, no effort at all
        P.rightArm.rotation.set(0.08, 0, -0.1); P.leftArm.rotation.set(0.08, 0, 0.1); P.rightLeg.rotation.set(0.02, 0, 0.01); P.leftLeg.rotation.set(0.04, 0, -0.01); P.head.rotation.x *= 0.5; bob(1, 0.04); break;
      case 'fly_hex': // Scarlet Witch: arms flung back and out, fingers crackling, legs trailing
        lookFwd(); P.rightArm.rotation.set(0.6, 0, -0.75 + Math.sin(t * 3) * 0.08); P.leftArm.rotation.set(0.6, 0, 0.75 - Math.sin(t * 3) * 0.08); legsTrail(2, 0.06, 0.1, 0.2); break;
      case 'hover_hex': // hands at the waist, palms out, weaving chaos
        P.rightArm.rotation.set(-0.7 + Math.sin(t * 3) * 0.15, Math.sin(t * 2) * 0.3, -0.55); P.leftArm.rotation.set(-0.7 + Math.sin(t * 3 + 1.5) * 0.15, -Math.sin(t * 2) * 0.3, 0.55); legsDangle(1.6); bob(1.6, 0.05); break;
      case 'fly_cloak': // Raven: wrapped in her cloak, arms folded in tight, legs together
        P.rightArm.rotation.set(-0.5, 0, 0.35); P.leftArm.rotation.set(-0.5, 0, -0.35); pb(0, 0, 1.3, 1.3); P.rightLeg.rotation.set(0.05, 0, 0.01); P.leftLeg.rotation.set(0.08, 0, -0.01); bob(1.4, 0.04); break;
      case 'fly_swim': case 'hover_swim': { // Namor: swims through the sky, breaststroke arms and a frog kick
        const sw = Math.sin(t * (pose === 'fly_swim' ? 4 : 2.5));
        if (pose === 'fly_swim') lookFwd();
        P.rightArm.rotation.set(-2.6 + (sw + 1) * 0.9, 0, -0.3 - (sw + 1) * 0.5); P.leftArm.rotation.set(-2.6 + (sw + 1) * 0.9, 0, 0.3 + (sw + 1) * 0.5);
        P.rightLeg.rotation.set(0.1 - sw * 0.2, 0, 0.15 + sw * 0.15); P.leftLeg.rotation.set(0.1 - sw * 0.2, 0, -0.15 - sw * 0.15); pb(0.6 + sw * 0.5, 0.6 + sw * 0.5, 0.2, 0.2); break; }
      case 'fly_wings': case 'hover_wings': // Wasp: darting on buzzing wings, knees tucked, fists ready to sting
        if (pose === 'fly_wings') lookFwd(); P.rightArm.rotation.set(-1.1, 0, -0.25); P.leftArm.rotation.set(-0.9, 0, 0.25); pb(0.9, 1.1, 1.2, 1.3);
        P.rightLeg.rotation.set(0.3, 0, 0.06); P.leftLeg.rotation.set(0.45, 0, -0.06); bob(14, 0.02); break;
      case 'hover':
        P.rightArm.rotation.z = -0.35 + Math.sin(t * 2) * 0.05; P.leftArm.rotation.z = 0.35 - Math.sin(t * 2) * 0.05; legsDangle(2); bob(2, 0.05); break;
      case 'float': // mystic drifting: upright, palms forward, legs flowing behind
        P.rightArm.rotation.set(-0.95 + Math.sin(t * 1.5) * 0.1, 0, -0.45); P.leftArm.rotation.set(-0.95 + Math.sin(t * 1.5 + 1.2) * 0.1, 0, 0.45);
        P.rightLeg.rotation.x = 0.25 + Math.sin(t * 1.8) * 0.1; P.leftLeg.rotation.x = 0.4 + Math.sin(t * 1.8 + 1) * 0.1; break;
      case 'meditate': // cross-legged levitation, hands resting on the knees
        P.rightLeg.rotation.set(-1.45, 0, -0.75); P.leftLeg.rotation.set(-1.45, 0, 0.75);
        P.rightArm.rotation.set(-0.7, 0, -0.3); P.leftArm.rotation.set(-0.7, 0, 0.3); P.head.rotation.x *= 0.5;
        bob(1.4, 0.08); this.tilt.position.y += 0.35; break;
      // ---------- actions ----------
      case 'cast': aim(R); P.body.rotation.y = P.head.rotation.y * 0.4; break;
      case 'palm': { // repulsor / photon: palm thrust with recoil
        const rc = 0.45 * Math.exp(-k * 12); aim(R); R.rotation.x -= rc; L.rotation.set(0.2, 0, 0.15 * sg); P.body.rotation.y = sg * 0.3 * (1 - rc); break; }
      case 'construct': { // ring arm locked forward, other hand bracing the wrist, straining with willpower
        const tr = Math.sin(t * 47) * 0.02; aim(R, 0.12 * sg + tr); L.rotation.set(-PI / 2 + hx + 0.25, 0, -0.6 * sg); P.body.rotation.x = 0.08; P.rightLeg.rotation.x = -0.25; P.leftLeg.rotation.x = 0.2; break; }
      case 'throw': { // wind up behind the head, whip through
        const w = ease(k / 0.12), f = ease((k - 0.12) / 0.16);
        R.rotation.set(-0.3 + (-PI - 0.3 + 0.3) * w + (PI + 0.3 - 0.9) * f, 0, -0.2 * sg);
        L.rotation.set(-0.9 * w + 0.6 * f, 0, 0.2 * sg); P.body.rotation.y = sg * (0.45 * w - 0.8 * f);
        P.rightLeg.rotation.x = -0.3 * f; P.leftLeg.rotation.x = 0.3 * f; break; }
      case 'slash': { // claw rake from high outside to low across
        const f = ease(k / 0.18);
        R.rotation.set(-2.3 + 1.3 * f, 0, (-1.0 + 1.6 * f) * sg); L.rotation.set(-1.3, 0, 0.35 * sg);
        P.body.rotation.y = sg * (0.5 - 1.0 * f); P.rightLeg.rotation.x = -0.4; P.leftLeg.rotation.x = 0.3; break; }
      case 'spin': { // claw spin: arms out, full turn
        P.rightArm.rotation.set(-1.5, 0, -0.3); P.leftArm.rotation.set(-1.5, 0, 0.3); this.tilt.rotation.y = ease(k / 0.4) * PI * 2;
        P.rightLeg.rotation.x = -0.3; P.leftLeg.rotation.x = 0.2; break; }
      case 'clap': { // arms flung wide, then smashed together
        const o = ease(k / 0.16), c = ease((k - 0.16) / 0.07), open = o * (1 - c);
        P.rightArm.rotation.set(-1.45, 0, -1.4 * open + 0.3 * c); P.leftArm.rotation.set(-1.45, 0, 1.4 * open - 0.3 * c);
        P.body.rotation.x = -0.15 * open + 0.2 * c; P.rightLeg.rotation.x = -0.35; P.leftLeg.rotation.x = 0.35; break; }
      case 'lift': { // rip up the ground, hoist it overhead, hurl it
        const up = ease(k / 0.22), th = ease((k - 0.32) / 0.14);
        const x = -0.3 + (-PI + 0.5) * up + (PI - 1.5) * th;
        P.rightArm.rotation.set(x, 0, -0.3); P.leftArm.rotation.set(x, 0, 0.3); P.body.rotation.x = -0.25 * up + 0.5 * th; break; }
      case 'raise': // call down the lightning: arm straight up, back arched
        R.rotation.set(-PI, 0, -0.08 * sg); L.rotation.set(0, 0, 0.6 * sg); P.body.rotation.x = -0.15; P.head.rotation.x = hx - 0.35; break;
      case 'charge': // shield forward, shoulder down
        P.leftArm.rotation.set(-1.5, 0, -0.35); P.rightArm.rotation.set(0.5, 0, -0.15); P.body.rotation.x = 0.3; break;
      case 'block': // shield braced in front
        P.leftArm.rotation.set(-1.55 + hx * 0.5, 0, -0.55); P.rightArm.rotation.set(0.2, 0, -0.2); P.rightLeg.rotation.x = 0.35; P.leftLeg.rotation.x = -0.35; break;
      case 'bracers': // forearms crossed in front of the face
        P.rightArm.rotation.set(-2.15, 0, 0.6); P.leftArm.rotation.set(-2.15, 0, -0.6); P.rightLeg.rotation.x = 0.3; P.leftLeg.rotation.x = -0.3; break;
      case 'ward': // two-handed barrier, palms out
        P.rightArm.rotation.set(-1.5 + hx, 0, -0.28 + Math.sin(t * 9) * 0.03); P.leftArm.rotation.set(-1.5 + hx, 0, 0.28 - Math.sin(t * 9) * 0.03); break;
      case 'stare': // eye beams: fists clenched at the sides, leaning in
        P.rightArm.rotation.set(0.15, 0, -0.25); P.leftArm.rotation.set(0.15, 0, 0.25); P.body.rotation.x = 0.1; P.rightLeg.rotation.x = 0.25; P.leftLeg.rotation.x = -0.2; break;
      case 'unibeam': // chest thrust out, arms flung back
        P.rightArm.rotation.set(0.75, 0, -0.5); P.leftArm.rotation.set(0.75, 0, 0.5); P.body.rotation.x = -0.25; P.head.rotation.x = hx - 0.15; P.rightLeg.rotation.x = 0.35; P.leftLeg.rotation.x = -0.3; break;
      case 'missiles': // arms out, shoulder pods open
        P.rightArm.rotation.set(-0.7, 0, -1.1); P.leftArm.rotation.set(-0.7, 0, 1.1); P.body.rotation.x = -0.1; break;
      case 'sweep': { // big two-armed sweep from one side to the other
        const f = ease(k / 0.3);
        P.rightArm.rotation.set(-1.5, 0, -1.2 + 1.8 * f); P.leftArm.rotation.set(-1.5, 0, -0.6 + 1.8 * f); P.body.rotation.y = -0.5 + 1.0 * f;
        P.rightLeg.rotation.x = -0.3; P.leftLeg.rotation.x = 0.3; break; }
      case 'conjure': { // hands circling each other, weaving the spell
        const c = t * 10;
        P.rightArm.rotation.set(-1.35 + Math.cos(c) * 0.25 + hx * 0.5, 0, -0.1 + Math.sin(c) * 0.25); P.leftArm.rotation.set(-1.35 + Math.cos(c + PI) * 0.25 + hx * 0.5, 0, 0.1 + Math.sin(c + PI) * 0.25); break; }
      case 'nova': { // curl up, then explode outwards
        const c = ease(k / 0.18), o = ease((k - 0.2) / 0.08);
        P.rightArm.rotation.set(-1.2 * c * (1 - o) - 0.3 * o, 0, 0.6 * c * (1 - o) - 1.9 * o); P.leftArm.rotation.set(-1.2 * c * (1 - o) - 0.3 * o, 0, -0.6 * c * (1 - o) + 1.9 * o);
        P.body.rotation.x = 0.35 * c * (1 - o) - 0.2 * o; P.head.rotation.x = hx - 0.4 * o; P.rightLeg.rotation.set(-0.5 * c * (1 - o), 0, 0.3 * o); P.leftLeg.rotation.set(-0.2 * c * (1 - o), 0, -0.3 * o); break; }
      case 'beam':
        P.rightArm.rotation.set(-PI / 2 + hx, 0, 0.12); P.leftArm.rotation.set(-PI / 2 + hx, 0, -0.12); break;
      // ---------- signature power moves: every hero throws, casts and strikes in their own way ----------
      case 'boltthrow': { // speedster: the arm whips round low to spin the bolt up (it crackles in the hand), then a sidearm hurl
        const w = ease(k / 0.12), f = ease((k - 0.12) / 0.08), r = ease((k - 0.3) / 0.14), s = f * (1 - r), d = w * (1 - f), jit = Math.sin(t * 70) * 0.06 * d;
        R.rotation.set(0.9 * d + (-1.65 + hx) * s + jit, 0, sg * (-0.7 * d - 0.15 * s));
        L.rotation.set(-1.1 * d - 0.4 * s, 0, sg * (0.3 * d + 0.6 * s));
        this.tilt.rotation.y = sg * (-0.7 * d + 0.55 * s); this.tilt.rotation.x += 0.12 * d + 0.3 * s; this.tilt.position.y -= 0.1 * (d + s);
        P.rightLeg.rotation.x = 0.35 * d - 0.5 * s; P.leftLeg.rotation.x = -0.3 * d + 0.45 * s;
        pb(0.6 * (d + s), 0.4 * (d + s), 0.9 * d + 0.05 * s, 1.2 * (d + s)); break; }
      case 'webshot': { // spider: low wide crouch, the arm snaps out straight at the target (thwip!), the other hand tucked
        const f = ease(k / 0.04), rc = 0.35 * Math.exp(-k * 14) * f;
        R.rotation.set((-PI / 2 + hx) * f - rc, 0, -0.06 * sg); L.rotation.set(-0.9, 0, -0.35 * sg);
        this.tilt.position.y -= 0.16; this.tilt.rotation.x += 0.18; this.tilt.rotation.y = sg * 0.3 * f;
        P.rightLeg.rotation.set(-0.35, 0, 0.32); P.leftLeg.rotation.set(0.3, 0, -0.32);
        pb(0.9, 0.9, 0.05, 1.7); break; }
      case 'webzip': { // spider: both arms thrown at the anchor, then yanked off the feet and pulled along behind them
        const f = ease(k / 0.06), y = ease((k - 0.08) / 0.12);
        R.rotation.set(-PI / 2 + hx - 0.15 * y, 0, -0.08 * sg); L.rotation.set(-PI / 2 + hx - 0.05 - 0.15 * y, 0, 0.12 * sg);
        this.tilt.rotation.x += 0.15 * f + 0.45 * y; P.rightLeg.rotation.x = 0.35 * y; P.leftLeg.rotation.x = 0.6 * y; P.head.rotation.x = hx - 0.2 * y;
        pb(0.3 + 0.8 * y, 0.3 + 0.4 * y, 0.6 * (1 - f) + 0.15 * y, 0.6 * (1 - f) + 0.3 * y); break; }
      case 'grapple': { // gadgets: grapple gun aimed one-handed, braced by the other hand, a hard kick of recoil, then reeled away
        const rc = 0.5 * Math.exp(-k * 16), y = ease((k - 0.1) / 0.12);
        aim(R, 0.06 * sg); R.rotation.x -= rc; L.rotation.set(-PI / 2 + hx + 0.3, 0, -0.55 * sg);
        this.tilt.rotation.x += -0.1 * rc + 0.4 * y; this.tilt.rotation.y = sg * 0.2; P.rightLeg.rotation.x = 0.4 * y; P.leftLeg.rotation.x = -0.1 + 0.3 * y;
        pb(0.2 + 0.5 * y, 0.2 + 0.7 * y, 0.1 + rc, 0.9); break; }
      case 'lasso': { // amazon: the lasso twirled overhead, then cast out with a full-body throw
        const f = ease((k - 0.2) / 0.1), sp = t * 22;
        R.rotation.set(-2.85 * (1 - f) + (-1.4 + hx) * f + Math.sin(sp) * 0.18 * (1 - f), 0, sg * (-0.3 + Math.cos(sp) * 0.25 * (1 - f)));
        L.rotation.set(-0.5 - 0.6 * f, 0, sg * (0.6 - 0.3 * f)); this.tilt.rotation.y = sg * (-0.25 * (1 - f) + 0.45 * f); this.tilt.rotation.x += 0.2 * f;
        P.rightLeg.rotation.x = -0.45 * f + 0.15; P.leftLeg.rotation.x = 0.35 * f - 0.1;
        pb(0.3, 0.3, 0.5 * (1 - f), 0.6); break; }
      case 'shieldthrow': { // super-soldier: shield arm coiled across the chest, then an unwinding backhand frisbee throw
        const w = ease(k / 0.12), f = ease((k - 0.12) / 0.09), d = w * (1 - f);
        P.leftArm.rotation.set(-1.45 + hx * 0.5, 0, -0.95 * d + 0.75 * f); P.rightArm.rotation.set(-0.5 * d + 0.4 * f, 0, -0.3 - 0.4 * f);
        this.tilt.rotation.y = -0.75 * d + 0.4 * f; this.tilt.rotation.x += 0.12 * d + 0.18 * f; this.tilt.position.y -= 0.1 * d;
        P.leftLeg.rotation.x = -0.45 * f; P.rightLeg.rotation.x = 0.35 * f;
        a.poseBend = [0.5 * d + 0.2, 0.5 * d + 0.25, 0.5, 1.6 * d + 0.1 * f]; break; }
      case 'hammerthrow': { // thunder god: a full spin with the hammer swung out at arm's length, let go at the end of the turn
        const sp = ease(k / 0.26), f = ease((k - 0.2) / 0.08);
        this.tilt.rotation.y = sg * PI * 2 * sp; this.tilt.rotation.x += -0.12 * (1 - f) + 0.25 * f;
        R.rotation.set(-1.0 + (-0.55 + hx) * f, 0, sg * -1.3 * (1 - f)); L.rotation.set(-0.3, 0, sg * (0.3 + 1.0 * (1 - f)));
        P.rightLeg.rotation.set(-0.25 * f, 0, 0.2 * (1 - f)); P.leftLeg.rotation.set(0.3 * f, 0, -0.2 * (1 - f));
        pb(0.35, 0.35, 0.1, 0.4); break; }
      case 'javelin': { // ocean king: a skip-step run-up, the trident cocked by the ear, the other arm sighting the target, then launched
        const w = ease(k / 0.16), f = ease((k - 0.16) / 0.08), d = w * (1 - f), hop = Math.sin(Math.min(1, k / 0.16) * PI);
        R.rotation.set(-0.4 * (1 - w) - 3.5 * d + (-1.35 + hx) * f, 0, -0.25 * sg);
        L.rotation.set((-PI / 2 + hx) * d + 0.4 * f, 0, 0.2 * sg); this.tilt.rotation.y = sg * (-0.5 * d + 0.5 * f); this.tilt.rotation.x += -0.2 * d + 0.35 * f;
        this.tilt.position.y += 0.12 * hop; P.rightLeg.rotation.x = 0.4 * d - 0.5 * f; P.leftLeg.rotation.x = -0.5 * d + 0.4 * f;
        pb(0.4 * hop + 0.2, 0.3, 0.5 * d, 0.2); break; }
      case 'batarang': { // gadgets: low and quick, the batarang flicked backhand from across the chest
        const w = ease(k / 0.07), f = ease((k - 0.07) / 0.06), d = w * (1 - f);
        R.rotation.set(-1.35 + hx * f, 0, sg * (0.95 * d - 0.55 * f)); L.rotation.set(-0.4, 0, sg * 0.5);
        this.tilt.rotation.y = sg * (0.5 * d - 0.45 * f); this.tilt.position.y -= 0.14; this.tilt.rotation.x += 0.2;
        P.rightLeg.rotation.set(-0.35, 0, 0.25); P.leftLeg.rotation.set(0.35, 0, -0.2);
        pb(0.8, 0.8, 1.5 * d + 0.1 * f, 0.4); break; }
      case 'discflick': { // size shifter: the disc palmed at the chest, then flicked out with a snap of the wrist
        const f = ease((k - 0.06) / 0.06), rc = 0.2 * Math.exp(-Math.max(0, k - 0.12) * 14) * f;
        R.rotation.set(-1.1 * (1 - f) + (-PI / 2 + hx) * f - rc, 0, sg * (0.5 * (1 - f) - 0.1 * f)); L.rotation.set(-0.3, 0, 0.25 * sg);
        this.tilt.rotation.y = sg * 0.25 * f; P.rightLeg.rotation.x = -0.2 * f; P.leftLeg.rotation.x = 0.2 * f;
        pb(0.2, 0.2, 1.9 * (1 - f) + 0.1, 0.3); break; }
      case 'clawcombo': { // panther: three vibranium rakes from a low prowl, left, right, left, each a little lower
        const i = Math.min(2, Math.floor(k / 0.12)), q = ease((k - i * 0.12) / 0.09), ss = (i % 2 ? -1 : 1) * sg;
        const A1 = ss > 0 ? P.rightArm : P.leftArm, A2 = ss > 0 ? P.leftArm : P.rightArm;
        A1.rotation.set(-2.4 + 1.5 * q, 0, ss * (-1.0 + 1.7 * q)); A2.rotation.set(-1.2, 0, ss * -0.3);
        this.tilt.rotation.y = ss * (0.45 - 0.9 * q); this.tilt.position.y -= 0.22; this.tilt.rotation.x += 0.35 + 0.05 * i;
        P.rightLeg.rotation.set(-0.5, 0, 0.3); P.leftLeg.rotation.set(0.35, 0, -0.3); P.head.rotation.x = hx - 0.3;
        a.poseBend = [1.2, 1.0, 0.5, 0.5]; break; }
      case 'clawfury': { // healing factor: two savage alternating overhead rakes, then both claws slashed down in an X
        const i = Math.min(2, Math.floor(k / 0.12)), q = ease((k - i * 0.12) / 0.08);
        if (i < 2) {
          const ss = (i ? -1 : 1) * sg, A1 = ss > 0 ? P.rightArm : P.leftArm, A2 = ss > 0 ? P.leftArm : P.rightArm;
          A1.rotation.set(-2.9 + 2.2 * q, 0, ss * (-0.5 + 0.9 * q)); A2.rotation.set(-1.0, 0, ss * 0.5);
          this.tilt.rotation.y = ss * (0.35 - 0.7 * q); this.tilt.rotation.x += 0.1 + 0.25 * q;
        } else { P.rightArm.rotation.set(-2.8 + 2.3 * q, 0, -0.8 + 1.3 * q); P.leftArm.rotation.set(-2.8 + 2.3 * q, 0, 0.8 - 1.3 * q); this.tilt.rotation.x += -0.15 + 0.5 * q; P.head.rotation.x = hx - 0.35 * (1 - q); }
        this.tilt.position.y -= 0.12; P.rightLeg.rotation.x = -0.4; P.leftLeg.rotation.x = 0.35;
        a.poseBend = [0.8, 0.6, 0.3, 0.3]; break; }
      case 'blinkstrike': { // teleporter: arrives mid-somersault behind the target and drops a heel on it
        const fl = ease(k / 0.22), arc = Math.sin(fl * PI);
        this.tilt.rotation.x += PI * 2 * fl; this.tilt.position.y += 0.45 * arc;
        P.rightArm.rotation.set(-2.6 * arc - 0.3, 0, -0.6 * arc); P.leftArm.rotation.set(-2.6 * arc - 0.3, 0, 0.6 * arc);
        P.rightLeg.rotation.set(-1.6 * arc - 0.6 * ease((k - 0.15) / 0.07), 0, 0.05); P.leftLeg.rotation.set(-1.3 * arc, 0, -0.05);
        a.poseBend = [1.8 * arc, 1.9 * arc, 0.7, 0.7]; break; }
      case 'bamf': { // teleporter: arrives from the bamf crouched low on all fours, then springs upright
        const c = 1 - ease(k / 0.25);
        this.tilt.position.y -= 0.42 * c; this.tilt.rotation.x += 0.55 * c; P.head.rotation.x = hx - 0.5 * c;
        P.rightArm.rotation.set(-0.9 * c, 0, -0.35 * c); P.leftArm.rotation.set(-0.9 * c, 0, 0.35 * c);
        P.rightLeg.rotation.set(-0.9 * c, 0, 0.35 * c); P.leftLeg.rotation.set(-0.5 * c, 0, -0.35 * c);
        a.poseBend = [1.9 * c, 1.7 * c, 0.4 * c, 0.4 * c]; break; }
      case 'smokebomb': { // the pellet hurled down at the feet while the other arm sweeps up across the face like a cloak
        const f = ease(k / 0.08), c = ease((k - 0.05) / 0.1);
        R.rotation.set(-2.4 * (1 - f) + 0.35 * f, 0, -0.2 * sg); L.rotation.set(-2.1 * c, 0, -0.7 * sg * c);
        this.tilt.position.y -= 0.3 * f; this.tilt.rotation.x += 0.3 * f; P.head.rotation.x = hx + 0.2 * f;
        P.rightLeg.rotation.x = -0.6 * f; P.leftLeg.rotation.x = 0.4 * f;
        pb(1.3 * f, 1.0 * f, 0.2, 1.4 * c); break; }
      case 'kinetic': { // panther: arms crossed tight to soak it all in, then flung down and back as the stored energy explodes out
        const c = ease(k / 0.15), o = ease((k - 0.16) / 0.07), h = c * (1 - o);
        P.rightArm.rotation.set(-1.7 * h + 0.6 * o, 0, 0.75 * h - 0.9 * o); P.leftArm.rotation.set(-1.7 * h + 0.6 * o, 0, -0.75 * h + 0.9 * o);
        this.tilt.position.y -= 0.25 * h + 0.1 * o; this.tilt.rotation.x += 0.3 * h - 0.2 * o; P.head.rotation.x = hx + 0.3 * h - 0.4 * o;
        P.rightLeg.rotation.set(-0.5 * h, 0, 0.35 * o); P.leftLeg.rotation.set(0.3 * h, 0, -0.35 * o);
        a.poseBend = [1.2 * h + 0.3 * o, 1.0 * h + 0.3 * o, 1.3 * h, 1.3 * h]; break; }
      case 'stormcall': { // weather witch: both arms swept up into a V, head thrown back, lifted off her feet as the sky answers
        const u = ease(k / 0.18), fl = Math.sin(t * 6) * 0.04;
        P.rightArm.rotation.set(-2.75 * u, 0, -0.55 * u + fl); P.leftArm.rotation.set(-2.75 * u, 0, 0.55 * u - fl);
        this.tilt.position.y += 0.18 * u; this.tilt.rotation.x -= 0.18 * u; P.head.rotation.x = hx - 0.5 * u;
        P.rightLeg.rotation.set(0.15 * u, 0, 0.12 * u); P.leftLeg.rotation.set(0.05 * u, 0, -0.12 * u); pb(0.3 * u, 0.35 * u, 0, 0); break; }
      case 'godblast': { // thunder god: hammer hoisted to the storm and held while it fills him, then driven forward to unleash it
        const u = ease(k / 0.15), f = ease((k - 0.6) / 0.08), sh = Math.sin(t * 50) * 0.03 * u * (1 - f);
        R.rotation.set(-PI * u * (1 - f) + (-PI / 2 + hx) * f + sh, 0, -0.08 * sg); L.rotation.set(0.2 * (1 - f) + (-PI / 2 + hx + 0.25) * f, 0, sg * (0.6 * (1 - f) - 0.45 * f));
        this.tilt.rotation.x += -0.22 * u * (1 - f) + 0.25 * f; P.head.rotation.x = hx - 0.45 * u * (1 - f); this.tilt.position.y += 0.05 * u * (1 - f) - 0.1 * f;
        P.rightLeg.rotation.x = -0.45 * f; P.leftLeg.rotation.x = 0.4 * f + 0.1; pb(0.5 * f, 0.3 + 0.3 * f, 0, 0.6 * f); break; }
      case 'gust': { // weather witch: hands drawn back to the chest, then both palms shoved out, a step into the gale
        const w = ease(k / 0.1), f = ease((k - 0.1) / 0.07), d = w * (1 - f), x = -0.9 * d + (-PI / 2 + hx) * f;
        P.rightArm.rotation.set(x, 0, 0.35 * d - 0.25 * f); P.leftArm.rotation.set(x, 0, -0.35 * d + 0.25 * f);
        this.tilt.rotation.x += -0.12 * d + 0.25 * f; P.rightLeg.rotation.x = -0.5 * f; P.leftLeg.rotation.x = 0.35 * f;
        a.poseBend = [0.5 * f, 0.3 * f, 1.8 * d + 0.1 * f, 1.8 * d + 0.1 * f]; break; }
      case 'tidal': { // ocean king: crouched, both arms scoop up from the floor to raise the wave overhead, then hurl it down and forward
        const u = ease(k / 0.2), f = ease((k - 0.22) / 0.1), x = 0.5 * (1 - u) - 2.9 * u * (1 - f) - 1.2 * f;
        P.rightArm.rotation.set(x, 0, -0.35); P.leftArm.rotation.set(x, 0, 0.35);
        this.tilt.position.y -= 0.3 * (1 - u) + 0.15 * f; this.tilt.rotation.x += 0.35 * (1 - u) - 0.2 * u * (1 - f) + 0.4 * f; P.head.rotation.x = hx - 0.3 * u * (1 - f);
        P.rightLeg.rotation.x = -0.4 * f; P.leftLeg.rotation.x = 0.3 * f; pb(1.3 * (1 - u) + 0.6 * f, 1.3 * (1 - u) + 0.4 * f, 0.3, 0.3); break; }
      case 'whip': { // hellfire rider: the burning chain whirled overhead, then cracked down across the body
        const f = ease((k - 0.14) / 0.09), sp = t * 26;
        R.rotation.set(-2.9 * (1 - f) + (-0.9 + hx * 0.5) * f, 0, sg * ((-0.4 + Math.sin(sp) * 0.3) * (1 - f) + 0.55 * f));
        L.rotation.set(-0.6, 0, 0.45 * sg); this.tilt.rotation.y = sg * (-0.35 * (1 - f) + 0.5 * f); this.tilt.rotation.x += 0.3 * f;
        P.rightLeg.rotation.x = -0.4 * f; P.leftLeg.rotation.x = 0.3 * f; pb(0.4 * f, 0.3, 0.4 * (1 - f), 0.6); break; }
      case 'icewall': { // cryo: a deep squat with palms to the floor, then both arms heave up and the wall rises with them
        const u = ease((k - 0.06) / 0.18), c = 1 - u;
        P.rightArm.rotation.set(-0.5 * c - 2.0 * u, 0, -0.3); P.leftArm.rotation.set(-0.5 * c - 2.0 * u, 0, 0.3);
        this.tilt.position.y -= 0.35 * c; this.tilt.rotation.x += 0.45 * c; P.head.rotation.x = hx - 0.25 * u;
        P.rightLeg.rotation.set(-0.7 * c, 0, 0.25); P.leftLeg.rotation.set(-0.7 * c, 0, -0.25); pb(1.8 * c, 1.8 * c, 0.2, 0.2); break; }
      case 'frostnova': { // cryo: a hop and a slam onto one knee, palm driven into the ground as the frost bursts out
        const j = ease(k / 0.1), sl = ease((k - 0.1) / 0.06), hop = Math.sin(Math.min(1, k / 0.16) * PI);
        R.rotation.set(-2.6 * j * (1 - sl) - 0.75 * sl, 0, -0.15 * sg); L.rotation.set(-0.3 - 0.5 * sl, 0, sg * (0.4 + 0.8 * sl));
        this.tilt.position.y += 0.25 * hop - 0.48 * sl; this.tilt.rotation.x += 0.55 * sl; P.head.rotation.x = hx - 0.3 * sl;
        P.rightLeg.rotation.set(-1.45 * sl, 0, 0.1); P.leftLeg.rotation.set(0.55 * sl, 0, -0.1);
        pb(1.6 * sl, 1.9 * sl, 0, 0.3); break; }
      case 'binarynova': { // cosmic: gathered into a ball, then thrown wide open in a star, head back, blazing
        const c = ease(k / 0.2), o = ease((k - 0.22) / 0.08), h = c * (1 - o);
        P.rightArm.rotation.set(-1.4 * h - 0.2 * o, 0, 0.5 * h - 2.3 * o); P.leftArm.rotation.set(-1.4 * h - 0.2 * o, 0, -0.5 * h + 2.3 * o);
        P.rightLeg.rotation.set(-1.2 * h, 0, 0.5 * o); P.leftLeg.rotation.set(-1.2 * h, 0, -0.5 * o);
        this.tilt.position.y += 0.2 * c; this.tilt.rotation.x += 0.4 * h - 0.25 * o; P.head.rotation.x = hx + 0.4 * h - 0.6 * o;
        a.poseBend = [2.0 * h, 2.0 * h, 1.4 * h, 1.4 * h]; break; }
      case 'supernova': { // pyro: curls up in the air, shaking and burning brighter, then explodes open at the moment of the blast
        const c = ease(k / 0.3), o = ease((k - 0.88) / 0.08), h = c * (1 - o), sh = Math.sin(t * 60) * 0.05 * h * Math.min(1, k / 0.8);
        P.rightArm.rotation.set(-1.6 * h - 0.3 * o + sh, 0, 0.7 * h - 2.2 * o); P.leftArm.rotation.set(-1.6 * h - 0.3 * o - sh, 0, -0.7 * h + 2.2 * o);
        P.rightLeg.rotation.set(-1.3 * h, 0, 0.45 * o); P.leftLeg.rotation.set(-1.1 * h, 0, -0.45 * o);
        this.tilt.position.y += 0.4 * c; this.tilt.rotation.x += 0.5 * h - 0.3 * o + sh; P.head.rotation.x = hx + 0.5 * h - 0.7 * o;
        a.poseBend = [2.1 * h, 2.1 * h, 1.6 * h, 1.6 * h]; break; }
      case 'fireball': { // pyro: a pitcher's wind-up, the front knee lifting, then the fireball fired overhand with a big follow-through
        const w = ease(k / 0.1), f = ease((k - 0.1) / 0.07), d = w * (1 - f);
        R.rotation.set(-0.3 - 3.3 * w + (2.4 + hx) * f, 0, -0.35 * sg * d); L.rotation.set(-1.4 * d + 0.3 * f, 0, sg * (0.3 * d + 0.4 * f));
        this.tilt.rotation.y = sg * (-0.6 * d + 0.55 * f); this.tilt.rotation.x += -0.1 * d + 0.4 * f;
        P.leftLeg.rotation.x = -1.0 * d + 0.1 * f; P.rightLeg.rotation.x = 0.2 * d + 0.5 * f;
        pb(0.3 * d + 0.5 * f, 1.4 * d + 0.2 * f, 1.3 * d, 0.5); break; }
      case 'hellfire': { // hellfire rider: an underhand hurl from the hip, hunched and menacing, the skull jutting forward
        const w = ease(k / 0.08), f = ease((k - 0.08) / 0.07), d = w * (1 - f);
        R.rotation.set(0.9 * d + (-1.5 + hx) * f, 0, sg * (-0.25 * d - 0.05 * f)); L.rotation.set(-0.7, 0, sg * 0.5);
        this.tilt.rotation.x += 0.3; this.tilt.rotation.y = sg * (-0.4 * d + 0.35 * f); P.head.rotation.x = hx - 0.25;
        P.rightLeg.rotation.x = 0.3 * d - 0.45 * f; P.leftLeg.rotation.x = 0.35 * f; pb(0.5, 0.4, 0.6 * d, 1.1); break; }
      case 'eldritch': { // mystic: the casting hand thrust out through a rune, the other raised by the face in the warding sign
        const f = ease(k / 0.07), rc = 0.25 * Math.exp(-k * 10) * f, sw = Math.sin(t * 12) * 0.05;
        R.rotation.set((-PI / 2 + hx) * f - 0.6 * (1 - f) - rc, 0, sg * (-0.1 + sw)); L.rotation.set(-2.25, 0, sg * -0.55);
        this.tilt.rotation.y = sg * 0.25 * f; P.rightLeg.rotation.x = -0.25; P.leftLeg.rotation.x = 0.2;
        pb(0.25, 0.25, 0.9 * (1 - f) + 0.1, 1.6); break; }
      case 'slingring': { // mystic: the ring fist held steady while the other hand sweeps a big sparking circle in the air
        const c = ease(k / 0.06), ph = Math.min(1, k / 0.4) * PI * 2;
        L.rotation.set(-PI / 2 + hx + 0.1, 0, sg * -0.15); R.rotation.set((-1.5 + Math.cos(ph) * 0.55) * c + hx * 0.5, 0, sg * (-0.15 + Math.sin(ph) * 0.55) * c);
        this.tilt.rotation.y = sg * 0.12 * Math.sin(ph); P.rightLeg.rotation.x = -0.2; P.leftLeg.rotation.x = 0.2; pb(0.2, 0.2, 0.3, 0.6); break; }
      case 'penance': { // hellfire rider: grabs the target by the collar and leans in skull to face, burning stare
        const g = ease(k / 0.12), sh = Math.sin(t * 40) * 0.02;
        P.rightArm.rotation.set(-1.45 * g + hx * 0.5, 0, 0.32 * g + sh); P.leftArm.rotation.set(-1.45 * g + hx * 0.5, 0, -0.32 * g - sh);
        this.tilt.rotation.x += 0.3 * g; P.head.rotation.x = hx + 0.15 * g; this.tilt.position.y -= 0.05 * g;
        P.rightLeg.rotation.x = -0.35 * g; P.leftLeg.rotation.x = 0.3 * g; a.poseBend = [0.35 * g, 0.3 * g, 0.9 * g, 0.9 * g]; break; }
      case 'cosmicblast': { // silver surfer: the classic stance, one arm flung straight out with fingers spread, the other swept behind
        const f = ease(k / 0.07), rc = 0.3 * Math.exp(-k * 12) * f;
        R.rotation.set((-PI / 2 + hx) * f - rc, 0, sg * -0.12 * f); L.rotation.set(0.7 * f, 0, sg * 0.55 * f);
        this.tilt.rotation.y = sg * 0.45 * f; this.tilt.rotation.x -= 0.08 * f; P.rightLeg.rotation.x = -0.35 * f; P.leftLeg.rotation.x = 0.4 * f;
        pb(0.15, 0.3, 0, 0.1); break; }
      case 'photon': { // cosmic binary: both fists driven forward together, one just ahead of the other, blazing
        const f = ease(k / 0.06), rc = 0.35 * Math.exp(-k * 12) * f, x = (-PI / 2 + hx) * f + 0.5 * (1 - f);
        R.rotation.set(x - rc, 0, sg * 0.1); L.rotation.set(x + 0.15 - rc, 0, sg * -0.18);
        this.tilt.rotation.y = sg * 0.2 * f; this.tilt.rotation.x += 0.15 * f; P.rightLeg.rotation.x = -0.4 * f; P.leftLeg.rotation.x = 0.35 * f;
        pb(0.4 * f, 0.3 * f, 1.5 * (1 - f) + 0.05, 1.5 * (1 - f) + 0.35); break; }
      case 'antcall': { // size shifter: two fingers to the helmet to call the swarm, the other arm pointing them at the target
        const u = ease(k / 0.1);
        R.rotation.set(-2.5 * u, 0, sg * 0.7 * u); L.rotation.set((-PI / 2 + hx) * u, 0, sg * -0.05); P.head.rotation.x = hx + 0.1 * u;
        this.tilt.rotation.y = sg * -0.2 * u; pb(0, 0, 2.0 * u, 0); break; }
      case 'breath': // freeze breath: chest filled, leaning into the gale, fists back at the hips
        P.rightArm.rotation.set(0.35, 0, -0.35); P.leftArm.rotation.set(0.35, 0, 0.35); this.tilt.rotation.x += 0.22; P.head.rotation.x = hx - 0.1;
        P.rightLeg.rotation.x = -0.3; P.leftLeg.rotation.x = 0.35; a.poseBend = [0.3, 0.2, 1.2, 1.2]; break;
      case 'icebeam': // cryo: wrists together, palms open at the target, arms braced and trembling with the cold
        P.rightArm.rotation.set(-PI / 2 + hx, 0, 0.2); P.leftArm.rotation.set(-PI / 2 + hx, 0, -0.2); this.tilt.rotation.x += 0.08 + Math.sin(t * 30) * 0.01;
        P.rightLeg.rotation.x = -0.3; P.leftLeg.rotation.x = 0.3; a.poseBend = [0.35, 0.25, 0.25, 0.25]; break;
      case 'waterjet': // ocean king: one palm driving the jet, the other hand braced under the wrist, leaning into the kick
        aim(R); L.rotation.set(-PI / 2 + hx + 0.35, 0, -0.45 * sg); this.tilt.rotation.x += 0.12; P.rightLeg.rotation.x = -0.35; P.leftLeg.rotation.x = 0.35;
        pb(0.4, 0.3, 0.05, 1.0); break;
      // ---------- anime ----------
      case 'powerup': { // transformation: fists clenched at the sides, knees bent, then a roar with the head thrown back
        const c = ease(k / 0.25), r = ease((k - 0.35) / 0.3), tr = Math.sin(t * 60) * 0.035 * c;
        P.rightArm.rotation.set(0.3 + tr, 0, -0.6 * c); P.leftArm.rotation.set(0.3 - tr, 0, 0.6 * c);
        P.body.rotation.x = 0.12 * c - 0.2 * r; P.head.rotation.x = hx - 0.5 * r + tr;
        P.rightLeg.rotation.set(-0.25 * c, 0, 0.3 * c); P.leftLeg.rotation.set(0.25 * c, 0, -0.3 * c); this.tilt.position.y = 0.9 - 0.12 * c; break; }
      case 'kame': { // Kamehameha: hands cupped at the hip while it charges, then thrust out together
        const f = ease((k - 0.5) / 0.12), x = -PI / 2 + hx;
        P.rightArm.rotation.set(0.55 * (1 - f) + x * f, 0, -0.15 * (1 - f) + 0.22 * f); P.leftArm.rotation.set(0.45 * (1 - f) + x * f, 0, -0.65 * (1 - f) - 0.22 * f);
        P.body.rotation.y = -0.55 * (1 - f); P.body.rotation.x = 0.1; P.head.rotation.y += 0.4 * (1 - f);
        P.rightLeg.rotation.set(-0.35, 0, 0.22); P.leftLeg.rotation.set(0.35, 0, -0.22); if (f > 0) bob(40, 0.008); break; }
      case 'rasengan': { // the ball forms in the right palm with the left hand shaping it, then driven forward
        const f = ease((k - 0.25) / 0.1);
        R.rotation.set(-1.15 * (1 - f) + (-PI / 2 + hx) * f, 0, 0.1 * sg); L.rotation.set(-1.0 * (1 - f) + 0.4 * f, 0, (-0.5 * (1 - f) + 0.3 * f) * sg);
        P.body.rotation.x = 0.15 + 0.2 * f; P.rightLeg.rotation.x = -0.5 * f; P.leftLeg.rotation.x = 0.4 * f; break; }
      case 'handsign': // hands pressed together in a seal in front of the chest
        P.rightArm.rotation.set(-1.35, 0, 0.5); P.leftArm.rotation.set(-1.35, 0, -0.5); P.head.rotation.x = hx + 0.1; break;
      case 'fingers': // Gojo: two fingers raised in front of the face
        R.rotation.set(-1.95 + hx * 0.5, 0, 0.45 * sg); L.rotation.set(0.1, 0, 0.12 * sg); break;
      case 'purple': { // Blue in one hand, Red in the other, brought together, then flicked forward
        const o = 1 - ease(k / 0.55), f = ease((k - 0.6) / 0.1);
        P.rightArm.rotation.set(-1.5 + hx * 0.5, 0, -1.1 * o + 0.35 * (1 - o)); P.leftArm.rotation.set(-1.5 + hx * 0.5 + 1.3 * f, 0, 1.1 * o - 0.35 * (1 - o));
        if (f > 0) P.rightArm.rotation.set(-PI / 2 + hx, 0, 0.15); P.body.rotation.x = 0.05; break; }
      case 'spiritbomb': { // both arms straight up gathering energy, then hurled down
        const f = ease((k - 1.72) / 0.14), x = (-PI + 0.12) * (1 - f) + (-1.1 + hx) * f;
        P.rightArm.rotation.set(x, 0, -0.25 * (1 - f)); P.leftArm.rotation.set(x, 0, 0.25 * (1 - f));
        P.head.rotation.x = hx - 0.55 * (1 - f); P.body.rotation.x = -0.12 * (1 - f) + 0.25 * f; P.rightLeg.rotation.x = 0.2; P.leftLeg.rotation.x = -0.2; break; }
      case 'it': // Instant Transmission: index and middle finger to the forehead
        R.rotation.set(-2.55, 0, 0.6 * sg); L.rotation.set(0.05, 0, 0.1 * sg); P.head.rotation.x = hx + 0.15; break;
      // ---------- combo moves: wind-up, strike, recover; the whole body twists into each blow ----------
      case 'jab': { // quick right straight, left hand up guarding the face
        const w = ease(k / 0.05), f = ease((k - 0.04) / 0.06), r = ease((k - 0.17) / 0.12), s = f * (1 - r), g = 1 - r;
        R.rotation.set(0.35 * w * (1 - f) + (-PI / 2 + hx) * s, 0, -0.08 * sg * s);
        L.rotation.set(-1.25 * g, 0, 0.4 * sg * g);
        this.tilt.rotation.y = sg * (0.34 * s - 0.12 * w * (1 - f)); this.tilt.rotation.x += 0.1 * s;
        P.rightLeg.rotation.x = 0.3 * g; P.leftLeg.rotation.x = -0.35 * g;
        { const eS = 1.5 * g * (1 - s) + 0.05 * s, eG = 1.7 * g; a.poseBend = mir ? [0.35 * g, 0.3 * g, eG, eS] : [0.3 * g, 0.35 * g, eS, eG]; } break; }
      case 'hook': { // left hook: elbow out, the fist sweeps across, body whips round
        const w = ease(k / 0.06), f = ease((k - 0.05) / 0.08), r = ease((k - 0.2) / 0.13), s = f * (1 - r), g = 1 - r;
        L.rotation.set((-1.45 + hx * 0.6) * Math.max(w * 0.5 * (1 - f), s), 0, sg * (-0.9 * w * (1 - f) * g + 0.35 * s));
        R.rotation.set(-1.2 * g, 0, -0.4 * sg * g);
        this.tilt.rotation.y = sg * (-0.5 * s + 0.2 * w * (1 - f)); this.tilt.rotation.x += 0.08 * s;
        P.rightLeg.rotation.x = -0.3 * g; P.leftLeg.rotation.x = 0.3 * g;
        { const eH = 1.35 * Math.max(w * (1 - f), s), eG = 1.7 * g; a.poseBend = mir ? [0.3 * g, 0.4 * g, eH, eG] : [0.4 * g, 0.3 * g, eG, eH]; } break; }
      case 'upper': { // finisher: dip, then drive the fist up through the chin, rising onto the toes
        const w = ease(k / 0.08), f = ease((k - 0.08) / 0.09), r = ease((k - 0.28) / 0.15), s = f * (1 - r), d = w * (1 - f);
        R.rotation.set(0.5 * d - 2.75 * s, 0, -0.15 * sg * s);
        L.rotation.set(-1.0 * (1 - r) + 0.4 * s, 0, 0.3 * sg);
        this.tilt.position.y -= 0.12 * d; this.tilt.rotation.x += 0.2 * d - 0.16 * s; this.tilt.rotation.y = sg * (0.3 * s - 0.15 * d);
        P.rightLeg.rotation.x = 0.35 * d - 0.15 * s; P.leftLeg.rotation.x = -0.45 * d + 0.1 * s; P.head.rotation.x = hx - 0.25 * s;
        { const eU = 1.3 * d + 0.55 * s, eG = 1.5 * (1 - r), kn = 0.7 * d + 0.12; a.poseBend = mir ? [kn, kn, eG, eU] : [kn, kn, eU, eG]; } break; }
      case 'kick': { // finisher: spin into a roundhouse, arms flung out for balance, leaning back
        const w = ease(k / 0.08), f = ease((k - 0.07) / 0.1), r = ease((k - 0.3) / 0.16), s = f * (1 - r), d = w * (1 - f);
        P.rightLeg.rotation.set(0.3 * d - 1.5 * s, 0, -0.35 * sg * s); P.leftLeg.rotation.x = 0.12 * s;
        R.rotation.set(0.2 * s, 0, 0.95 * sg * s + 0.2 * sg * d); L.rotation.set(-0.5 * s, 0, -0.95 * sg * s);
        this.tilt.rotation.y = sg * (0.65 * s - 0.35 * d); this.tilt.rotation.x -= 0.25 * s;
        a.poseBend = [1.5 * d + 0.05 * s, 0.35 * (d + s), 0.8 * (d + s), 0.8 * (d + s)]; break; } // the knee chambers, then snaps straight
      case 'hammer': { // brawler finisher: both fists hauled up over the head, then brought down like a sledgehammer
        const w = ease(k / 0.14), fz = ease((k - 0.14) / 0.09), r = ease((k - 0.32) / 0.18), s = fz * (1 - r), d = w * (1 - fz);
        const ax = -2.9 * d - 0.55 * s;
        R.rotation.set(ax, 0, -0.18 * sg * (d + s)); L.rotation.set(ax, 0, 0.18 * sg * (d + s));
        this.tilt.rotation.x += -0.3 * d + 0.5 * s; this.tilt.position.y += 0.06 * d - 0.16 * s;
        P.rightLeg.rotation.x = -0.5 * s; P.leftLeg.rotation.x = 0.35 * s; P.head.rotation.x = hx - 0.3 * d + 0.25 * s;
        a.poseBend = [0.7 * s, 0.3 * s, 0.25 * d, 0.25 * d]; break; }
      case 'superpunch': { // flying fist: the body goes flat behind one arm driven straight through, the other swept back
        const w = ease(k / 0.06), fz = ease((k - 0.05) / 0.08), r = ease((k - 0.26) / 0.14), s = fz * (1 - r), d = w * (1 - fz);
        this.tilt.rotation.x += 1.15 * s + 0.25 * d; this.tilt.rotation.y = sg * (-0.4 * d + 0.15 * s);
        R.rotation.set(0.85 * d + (-PI + 0.15) * s, 0, -0.1 * sg * s); L.rotation.set(-1.0 * d + 0.5 * s, 0, 0.25 * sg);
        P.rightLeg.rotation.x = 0.12 * s + 0.3 * d; P.leftLeg.rotation.x = 0.28 * s - 0.4 * d; P.head.rotation.x = hx - 1.0 * s;
        a.poseBend = [0.15 * s + 0.6 * d, 0.35 * s, 1.3 * d, 0.4 * s + 0.6 * d]; break; }
      case 'sknee': { // flying knee: grab the head, drive the knee up into it
        const KL = mir ? P.leftLeg : P.rightLeg, OL = mir ? P.rightLeg : P.leftLeg;
        const w = ease(k / 0.05), fz = ease((k - 0.04) / 0.07), r = ease((k - 0.2) / 0.16), s = fz * (1 - r), d = w * (1 - fz), g = d + s;
        KL.rotation.set(-1.95 * s + 0.45 * d, 0, 0); OL.rotation.x = 0.4 * s;
        R.rotation.set(-1.7 * d - 1.0 * s, 0, -0.25 * sg * g); L.rotation.set(-1.7 * d - 1.0 * s, 0, 0.25 * sg * g);
        this.tilt.rotation.x += -0.28 * s + 0.15 * d; P.head.rotation.x = hx + 0.2 * s;
        a.poseBend = mir ? [0.5 * s, 2.1 * s, 1.0 * g, 1.0 * g] : [2.1 * s, 0.5 * s, 1.0 * g, 1.0 * g]; break; }
      case 'spinkick': { // spinning back kick: a full turn, the leg whips out straight at the end of it
        const KL = mir ? P.leftLeg : P.rightLeg, OL = mir ? P.rightLeg : P.leftLeg;
        const sp = ease(k / 0.3), out = ease((k - 0.08) / 0.1) * (1 - ease((k - 0.3) / 0.14));
        this.tilt.rotation.y = sg * sp * PI * 2; this.tilt.rotation.z += -0.5 * sg * out; this.tilt.position.y += 0.08 * out;
        KL.rotation.set(-0.35 * out, 0, -1.45 * sg * out); OL.rotation.x = 0.2 * out;
        R.rotation.set(-1.1 * out, 0, 0.35 * sg * out); L.rotation.set(-0.9 * out, 0, -0.55 * sg * out);
        a.poseBend = mir ? [0.55 * out, 0, 1.3 * out, 1.3 * out] : [0, 0.55 * out, 1.3 * out, 1.3 * out]; break; }
      case 'flipkick': { // flash kick: a backflip, one leg snapping up through the target at the top of it
        const KL = mir ? P.leftLeg : P.rightLeg, OL = mir ? P.rightLeg : P.leftLeg;
        const fl = ease(k / 0.38), arc = Math.sin(fl * PI), kk = Math.sin(Math.min(1, k / 0.3) * PI);
        this.tilt.rotation.x -= fl * PI * 2; this.tilt.position.y += 0.35 * arc;
        KL.rotation.set(-2.3 * kk, 0, 0); OL.rotation.set(-1.0 * arc, 0, 0);
        R.rotation.set(-0.5 * arc, 0, -1.25 * sg * arc); L.rotation.set(-0.5 * arc, 0, 1.25 * sg * arc); P.head.rotation.x = hx - 0.4 * arc;
        a.poseBend = mir ? [1.6 * arc, 0.1 * kk, 0.3, 0.3] : [0.1 * kk, 1.6 * arc, 0.3, 0.3]; break; }
      case 'axe': { // aerial finisher: a front somersault that ends with the heel chopping straight down
        const KL = mir ? P.leftLeg : P.rightLeg, OL = mir ? P.rightLeg : P.leftLeg;
        const fl = ease(k / 0.22), up = ease(k / 0.07), ch = ease((k - 0.18) / 0.08), r = ease((k - 0.34) / 0.16), s = ch * (1 - r), hold = up * (1 - ch);
        this.tilt.rotation.x += fl * PI * 2 + 0.45 * s;
        KL.rotation.set(-2.6 * hold - 0.9 * s, 0, 0); OL.rotation.x = 0.35 * (hold + s);
        R.rotation.set(-2.5 * hold + 0.7 * s, 0, -0.3 * sg); L.rotation.set(-2.5 * hold + 0.7 * s, 0, 0.3 * sg);
        P.head.rotation.x = hx + 0.35 * s;
        a.poseBend = mir ? [0.9 * (hold + s), 0, 0.4, 0.4] : [0, 0.9 * (hold + s), 0.4, 0.4]; break; }
      case 'palms': { // energy user: hands pulled back to the hip, then both palms thrust out together
        const w = ease(k / 0.07), fz = ease((k - 0.06) / 0.06), r = ease((k - 0.2) / 0.14), s = fz * (1 - r), d = w * (1 - fz), g = s + d;
        const x = 0.5 * d + (-PI / 2 + hx) * s;
        R.rotation.set(x, 0, 0.14 * sg * s); L.rotation.set(x, 0, -0.14 * sg * s);
        this.tilt.rotation.x += 0.22 * s - 0.1 * d; this.tilt.rotation.y = sg * 0.25 * d; this.tilt.position.y -= 0.08 * g;
        P.rightLeg.rotation.x = -0.45 * g; P.leftLeg.rotation.x = 0.4 * g;
        a.poseBend = [0.45 * g, 0.3 * g, 1.6 * d + 0.1 * s, 1.6 * d + 0.1 * s]; break; }
      // ---------- getting hit (js/combat.js): '2' = from behind ----------
      case 'flinch': { // head snaps back, hands come up, a half step back
        const s = k < 0.04 ? ease(k / 0.04) : 1 - ease((k - 0.04) / 0.2), fs = sg;
        this.tilt.rotation.x += -0.22 * fs * s; P.head.rotation.x = hx - 0.45 * fs * s; P.body.rotation.y = 0.15 * s;
        P.rightArm.rotation.set(-1.25 * s, 0, 0.3 * s); P.leftArm.rotation.set(-1.45 * s, 0, -0.3 * s);
        P.rightLeg.rotation.x = 0.25 * fs * s; P.leftLeg.rotation.x = -0.1 * fs * s;
        a.poseBend = [0.3 * s, 0.4 * s, 1.5 * s, 1.6 * s]; break; }
      case 'stagger': { // rocked: thrown off balance, stumbling back with the arms windmilling, then catching yourself
        const s = k < 0.05 ? ease(k / 0.05) : 1 - ease((k - 0.12) / 0.3), fs = sg, wv = Math.sin(k * 22) * s, st2 = Math.sin(k * 16);
        this.tilt.rotation.x += -0.5 * fs * s; this.tilt.position.y -= 0.06 * s; this.tilt.rotation.z += 0.12 * Math.sin(k * 9) * s;
        P.rightArm.rotation.set(-1.4 * s + 0.5 * wv, 0, -0.9 * s); P.leftArm.rotation.set(-1.2 * s - 0.5 * wv, 0, 0.9 * s);
        P.rightLeg.rotation.x = (0.35 * fs + 0.4 * st2) * s; P.leftLeg.rotation.x = (-0.15 * fs - 0.4 * st2) * s;
        P.head.rotation.x = hx - 0.55 * fs * s;
        a.poseBend = [0.5 * s, 0.5 * s, 0.6 * s, 0.6 * s]; break; }
      case 'tech': { // recovery: from flat on your back, a quick back flip onto your feet
        const fz = ease(Math.min(1, k / 0.28)), arc = Math.sin(fz * PI);
        this.tilt.rotation.set(-sg * (PI / 2 + 1.5 * PI * fz), 0, 0); this.tilt.position.y = 0.3 + 0.6 * fz + 0.3 * arc;
        P.rightArm.rotation.set(-2.4 * (1 - fz) - 0.6 * arc, 0, -0.5 * arc); P.leftArm.rotation.set(-2.4 * (1 - fz) - 0.6 * arc, 0, 0.5 * arc);
        P.rightLeg.rotation.set(-1.5 * arc, 0, 0.05); P.leftLeg.rotation.set(-1.3 * arc, 0, -0.05); P.head.rotation.x = 0.3 * arc;
        a.poseBend = [1.9 * arc, 1.9 * arc, 0.8 * arc, 0.8 * arc]; break; }
      case 'smash': { // pull the fist back, then a full-body punch
        const w = ease(k / 0.13), f = ease((k - 0.15) / 0.07);
        R.rotation.set(0.6 * w * (1 - f) + (-PI / 2 + hx) * f, 0, -0.1 * sg); L.rotation.set(-0.5 * f, 0, 0.25 * sg);
        P.body.rotation.y = sg * (0.55 * w * (1 - f) - 0.45 * f); P.body.rotation.x = 0.15 * f; P.rightLeg.rotation.x = -0.45 * f; P.leftLeg.rotation.x = 0.35 * f; break; }
      case 'gatling': { // a blur of alternating punches
        const a = Math.sin(t * 42) * 0.45;
        P.rightArm.rotation.set(-PI / 2 + hx + a, 0, 0.1 + Math.cos(t * 37) * 0.12); P.leftArm.rotation.set(-PI / 2 + hx - a, 0, -0.1 - Math.cos(t * 33) * 0.12);
        P.body.rotation.y = Math.sin(t * 42) * 0.12; P.rightLeg.rotation.x = -0.3; P.leftLeg.rotation.x = 0.3; break; }
      case 'stretch': // both arms flung out ahead to grab
        P.rightArm.rotation.set(-PI / 2 - 0.25 + hx, 0, 0.08); P.leftArm.rotation.set(-PI / 2 - 0.25 + hx, 0, -0.08); P.body.rotation.x = 0.2; break;
      case 'bazooka': { // both arms wound back, then both palms slammed forward
        const w = ease(k / 0.15), f = ease((k - 0.18) / 0.08), x = 0.8 * w * (1 - f) + (-PI / 2 + hx) * f;
        P.rightArm.rotation.set(x, 0, 0.18 * f); P.leftArm.rotation.set(x, 0, -0.18 * f); P.body.rotation.x = -0.1 * w * (1 - f) + 0.25 * f;
        P.rightLeg.rotation.x = -0.5 * f; P.leftLeg.rotation.x = 0.4 * f; break; }
      case 'bigslash': { // a big diagonal sword chop from over the shoulder
        const f = ease(k / 0.16);
        R.rotation.set(-2.8 + 2.3 * f, 0, (-0.45 + 0.95 * f) * sg); L.rotation.set(-0.9 * (1 - f), 0, 0.2 * sg);
        P.body.rotation.y = sg * (0.45 - 0.9 * f); P.body.rotation.x = 0.2 * f; P.rightLeg.rotation.x = -0.4; P.leftLeg.rotation.x = 0.3; break; }
      case 'cross': { // two crossing slashes
        const a = ease(k / 0.12), b = ease((k - 0.2) / 0.12), first = k < 0.2, f = first ? a : b;
        P.rightArm.rotation.set(-2.6 + 2.1 * f, 0, first ? -0.6 + 1.2 * f : 0.6 - 1.2 * f); P.leftArm.rotation.set(-1, 0, -0.3);
        P.body.rotation.y = first ? 0.4 - 0.8 * f : -0.4 + 0.8 * f; P.rightLeg.rotation.x = -0.4; P.leftLeg.rotation.x = 0.3; break; }
      case 'thrust': // sword lunge: blade forward, body low and long
        P.rightArm.rotation.set(-PI / 2 + hx, 0, 0.12); P.leftArm.rotation.set(0.7, 0, 0.3); P.body.rotation.x = 0.35; P.rightLeg.rotation.x = -0.7; P.leftLeg.rotation.x = 0.6; break;
      case 'flick': { // Delaware Smash: a finger flick with a big recoil
        const rc = 0.5 * Math.exp(-k * 10); aim(R); R.rotation.x -= rc; L.rotation.set(0.15, 0, 0.12 * sg); P.body.rotation.y = sg * 0.25; break; }
      case 'smashkick': { // St. Louis Smash: leaning back, the leg whips up and through
        const f = ease(k / 0.22);
        P.rightLeg.rotation.set(-1.7 * f, 0, 0.1); P.leftLeg.rotation.x = 0.25 * f; P.body.rotation.x = -0.35 * f;
        P.rightArm.rotation.set(0.4, 0, -0.9 * f); P.leftArm.rotation.set(-0.6, 0, 0.9 * f); break; }
      case 'ninja': // ninja run-leap: leaning hard into it, arms streaming behind
        P.rightArm.rotation.set(1.25, 0, -0.18); P.leftArm.rotation.set(1.25, 0, 0.18); P.rightLeg.rotation.x = -0.7; P.leftLeg.rotation.x = 0.5; P.head.rotation.x = hx - 0.6; break;
      // ---------- takeoff & landing ----------
      case 'takeoff': case 'takeoff_jet': { // crouch, then spring up: fist to the sky (or boots firing for armour)
        const d = ease(k / 0.13), u = ease((k - 0.11) / 0.2), cr = d * (1 - u);
        this.tilt.position.y = 0.9 - 0.3 * cr; this.tilt.rotation.x = 0.35 * cr;
        if (pose === 'takeoff') { R.rotation.set(0.7 * cr + (-PI + 0.08) * u, 0, -0.15 * sg); L.rotation.set(0.7 * cr + 0.2 * u, 0, 0.2 * sg); }
        else { const j = Math.sin(t * 37) * 0.03 * u; P.rightArm.rotation.set(0.6 * cr + 0.2 * u + j, 0, -0.2 - 0.2 * u); P.leftArm.rotation.set(0.6 * cr + 0.2 * u - j, 0, 0.2 + 0.2 * u); }
        P.rightLeg.rotation.set(-0.8 * cr + 0.06 * u, 0, 0.05); P.leftLeg.rotation.set(-0.5 * cr + 0.14 * u, 0, -0.05);
        P.head.rotation.x = hx * (1 - u) - 0.4 * u; break; }
      case 'takeoff_float': { // levitating up: arms rise out from the sides, palms up
        const u = ease(k / 0.5);
        P.rightArm.rotation.set(-0.2 * u, 0, -0.2 - 1.1 * u); P.leftArm.rotation.set(-0.2 * u, 0, 0.2 + 1.1 * u);
        P.rightLeg.rotation.x = 0.1 * u; P.leftLeg.rotation.x = 0.25 * u; P.head.rotation.x = hx - 0.3 * u; break; }
      case 'land_hero': { // three-point superhero landing: knee down, fist planted, other arm swept back, then rise
        const c = landCurve(k, 0.6), RL = mir ? P.leftLeg : P.rightLeg, LL = mir ? P.rightLeg : P.leftLeg;
        this.tilt.position.y = 0.9 - 0.38 * c; this.tilt.rotation.x = 0.5 * c;
        R.rotation.set(-0.45 * c, 0, 0.1 * sg * c); L.rotation.set(0.95 * c, 0, -0.55 * sg * c);
        RL.rotation.set(0.95 * c, 0, 0); LL.rotation.set(-1.35 * c, 0, -0.08 * sg * c);
        P.head.rotation.x = hx * (1 - c) - 0.5 * c; break; }
      case 'land_smash': { // gamma crater: both fists hammered into the ground, legs wide
        const c = landCurve(k, 0.75);
        this.tilt.position.y = 0.9 - 0.32 * c; this.tilt.rotation.x = 0.65 * c;
        P.rightArm.rotation.set(-0.55 * c, 0, 0.25 * c); P.leftArm.rotation.set(-0.55 * c, 0, -0.25 * c);
        P.rightLeg.rotation.set(-0.7 * c, 0, 0.45 * c); P.leftLeg.rotation.set(-0.7 * c, 0, -0.45 * c); P.head.rotation.x = hx * (1 - c) - 0.6 * c; break; }
      case 'land_spider': { // low wide crouch, one hand on the ground, the other up for balance
        const c = landCurve(k, 0.6);
        this.tilt.position.y = 0.9 - 0.42 * c; this.tilt.rotation.x = 0.45 * c;
        R.rotation.set(-0.4 * c, 0, -0.15 * sg * c); L.rotation.set(-1.6 * c, 0, 1.2 * sg * c);
        P.rightLeg.rotation.set(-0.95 * c, 0, 0.75 * c); P.leftLeg.rotation.set(-0.95 * c, 0, -0.75 * c); P.head.rotation.x = hx * (1 - c) - 0.45 * c; break; }
      case 'land_crouch': { // knees bent to soak the drop, arms out for balance
        const c = landCurve(k, 0.6);
        this.tilt.position.y = 0.9 - 0.28 * c; this.tilt.rotation.x = 0.3 * c;
        P.rightArm.rotation.set(-0.5 * c, 0, -0.9 * c); P.leftArm.rotation.set(-0.5 * c, 0, 0.9 * c);
        P.rightLeg.rotation.set(-0.75 * c, 0, 0.12 * c); P.leftLeg.rotation.set(-0.45 * c, 0, -0.12 * c); P.head.rotation.x = hx * (1 - c) - 0.3 * c; break; }
      case 'land_soft': { // mystic touchdown: arms drift down, a small dip
        const c = landCurve(k, 0.6), f = ease(k / 0.5);
        this.tilt.position.y = 0.9 - 0.1 * c; P.rightArm.rotation.set(-0.3 * (1 - f), 0, -1.2 * (1 - f) - 0.15); P.leftArm.rotation.set(-0.3 * (1 - f), 0, 1.2 * (1 - f) + 0.15);
        P.rightLeg.rotation.x = -0.2 * c; P.leftLeg.rotation.x = -0.1 * c; break; }
      // ---------- leaps, glides, climbs ----------
      case 'leap': // launching up: arms thrown up and forward, legs pushing off behind
        P.rightArm.rotation.set(-2.5, 0, -0.35); P.leftArm.rotation.set(-2.5, 0, 0.35); P.rightLeg.rotation.x = 0.45; P.leftLeg.rotation.x = 0.15; P.head.rotation.x = hx - 0.3; break;
      case 'pounce': // cat leap: claws forward, body stretched out, legs extended behind
        P.rightArm.rotation.set(-PI + 0.35, 0, -0.3); P.leftArm.rotation.set(-PI + 0.35, 0, 0.3); P.rightLeg.rotation.x = 0.5; P.leftLeg.rotation.x = 0.7; P.head.rotation.x = -0.9; break;
      case 'sealeap': // dolphin leap: arms together forward, legs kicking
        P.rightArm.rotation.set(-PI + 0.05, 0, 0.06); P.leftArm.rotation.set(-PI + 0.05, 0, -0.06);
        P.rightLeg.rotation.x = 0.1 + Math.sin(t * 12) * 0.2; P.leftLeg.rotation.x = 0.1 - Math.sin(t * 12) * 0.2; P.head.rotation.x = -0.9; break;
      case 'glide': // cape glide: arms spread wide like wings, legs together
        P.rightArm.rotation.set(0.25, 0, -1.4 + Math.sin(t * 3) * 0.06); P.leftArm.rotation.set(0.25, 0, 1.4 - Math.sin(t * 3) * 0.06);
        P.rightLeg.rotation.set(0.05, 0, 0.02); P.leftLeg.rotation.set(0.1, 0, -0.02); P.head.rotation.x = -0.95; break;
      case 'climb': { // wall crawl: hands reaching up in turn, knees out frog-style
        const c = t * 6;
        P.rightArm.rotation.set(-2.5 + Math.sin(c) * 0.45, 0, -0.35); P.leftArm.rotation.set(-2.5 - Math.sin(c) * 0.45, 0, 0.35);
        P.rightLeg.rotation.set(-0.5 - Math.sin(c) * 0.4, 0, 0.45); P.leftLeg.rotation.set(-0.5 + Math.sin(c) * 0.4, 0, -0.45);
        P.body.rotation.x = -0.1; P.head.rotation.x = hx - 0.3; break; }
      // ---------- Silver Surfer on his board (the comics' look: side-on, knees bent, one arm reaching ahead and
      // the other trailing; a deep crouch with a hand near the board at full speed; a fist raised to the sky) ----------
      case 'surf_hover': case 'surf_ride': case 'surf_fast': case 'surf_up': case 'surf_dive': case 'surf_back': case 'surf_blast': case 'surf_raise': case 'surf_lie': {
        // Everything is driven by smoothed values (knee flex, hip hinge, lying down) so he flows from one stance into
        // the next like a real rider: knees soak up the ride, hips hinge over the toes, arms drift and answer the turns.
        const lie = pose === 'surf_lie', sm = f => Math.min(1, dt * f);
        const flexT = lie ? 0.3 : { surf_hover: 0.3, surf_ride: 0.5, surf_fast: 0.95, surf_up: 0.55, surf_dive: 0.75, surf_back: 0.62, surf_blast: 0.55, surf_raise: 0.2 }[pose];
        a.sFlex = (a.sFlex ?? flexT) + (flexT - (a.sFlex ?? flexT)) * sm(3);
        a.sLie = (a.sLie ?? (lie ? 1 : 0)) + ((lie ? 1 : 0) - (a.sLie ?? 0)) * sm(2.2);
        const fx = a.sFlex, lk = ease(a.sLie), bank = a.bank || 0;
        const drift = Math.sin(t * 0.9) * 0.6 + Math.sin(t * 1.63 + 1) * 0.4, sway = Math.sin(t * 1.7);
        const bob = pose === 'surf_hover' ? Math.sin(t * 1.8) * 0.03 : Math.sin(t * 2.6) * 0.012;
        const absorb = Math.sin(t * 2.6 + 0.9) * 0.05 * (0.4 + fx);            // knees pump softly with the ride
        const th = fx * 0.72 + absorb, dth = Math.max(-0.25, Math.min(0.25, bank * 0.4)), sp = 0.3 + 0.1 * fx, lam = 0.06 + fx * 0.26;
        const thF = Math.max(0.05, th + dth), thB = Math.max(0.05, th - dth);    // the front knee sinks into a turn
        // Standing: thighs forward, shins back (feet stay under the hips), the whole body hinged forward over the toes.
        const m = (p, q) => mixv(p, q, lk), kick = Math.sin(t * 1.4);
        P.leftLeg.rotation.set(m(-(thF + lam), 0.02), 0, m(sp, 0.07)); P.rightLeg.rotation.set(m(-(thB + lam), 0.06), 0, m(-sp, -0.07));
        const kF = m(thF * 2, 0.75 + kick * 0.35), kB = m(thB * 2, 1.05 - kick * 0.35); // lying: lazy kicks, feet in the air
        // Arms: [x, z, elbow] for the front (left, toward the nose) and back arm, plus drift and the turn.
        const ARM = {
          surf_hover: [[-0.15, 0.35 + sway * 0.06, 0.35], [0.05, -0.35 - sway * 0.06, 0.35]],
          surf_ride: [[-0.4, 1.2 + sway * 0.05, 0.3], [0.3, -0.8 - sway * 0.05, 0.45]],
          surf_fast: [[-0.8, 0.55, 0.55], [0.55, -1.35 + sway * 0.04, 0.2]],
          surf_up: [[-2.85, 0.2, 0.08], [0.35, -0.7, 0.4]],
          surf_dive: [[0.55, 0.55, 0.3], [0.6, -0.9, 0.3]],
          surf_back: [[-1.15, 0.6, 0.6], [-0.6, -0.5, 0.7]],
          surf_blast: [[-0.15, (1.0 + 0.6 * ease(k / 0.08)) - hx * ease(k / 0.08), 0], [0.3, -0.95, 0.4]],
          surf_raise: [[-2.95 * ease(k / 0.15), 0.15, 0.05], [-2.6 * ease(k / 0.15), -0.35, 0.1]],
          surf_lie: [[-1.5, 0.3, 1.55], [-1.5, -0.3, 1.55]],
        }[pose];
        const free = pose !== 'surf_blast' && pose !== 'surf_raise' ? 1 : 0;
        // Follow-through: limbs chase their targets on soft springs (sub-stepped), so they lag, overshoot a touch
        // and settle; the hands trail the shoulders, the knees soak up each change. Blasts stay crisp.
        const SP = a.sSpr || (a.sSpr = {}), stiff = free ? 55 : 400, damp = 2 * 0.72 * Math.sqrt(stiff), nSub = Math.max(1, Math.ceil(dt / 0.008));
        const spr = (key, tg, kMul = 1) => {
          const o = SP[key] || (SP[key] = { x: tg, v: 0 }), K = stiff * kMul, D = damp * Math.sqrt(kMul), h = dt / nSub;
          for (let i = 0; i < nSub; i++) { o.v += ((tg - o.x) * K - o.v * D) * h; o.x += o.v * h; }
          return o.x;
        };
        L.rotation.set(spr('lx', m(ARM[0][0] + drift * 0.06 * free, -1.5)), 0, spr('lz', m(ARM[0][1] + bank * 0.45 * free, 0.3), 0.8));
        R.rotation.set(spr('rx', m(ARM[1][0] - drift * 0.05 * free, -1.5), 0.9), 0, spr('rz', m(ARM[1][1] + bank * 0.3 * free, -0.3), 0.7));
        pb(Math.max(0, spr('kb', kB, 1.6)), Math.max(0, spr('kf', kF, 1.6)), Math.max(0, spr('er', m(ARM[1][2], 1.55) + drift * 0.05 * free, 0.6)), Math.max(0, spr('el', m(ARM[0][2], 1.55), 0.6)));
        // Head: looks down the board toward the nose; lying, the chin comes up to see ahead.
        P.head.rotation.y -= a.stance * 0.92; P.head.rotation.x = m(hx * 0.7, -1.0 + hx * 0.3);
        // Lean: hinged in his own frame about the feet, shifted back so the feet stay on the centre line;
        // lying, he lies along the board, propped on his elbows, centred on it.
        const lean = m(lam, 1.38), back = m(0.7 * Math.sin(lam), 0.92);
        this.inner.rotation.x = lean; this.inner.position.x = -Math.sin(a.stance) * back; this.inner.position.z = -Math.cos(a.stance) * back;
        const feet = 0.7 * Math.cos(lam) - 0.7 * Math.cos(th) * Math.cos(sp); // how high the feet sit above the board's pivot
        this.tilt.position.y = 0.9 + m(bob - feet - 0.035, 0.02 + bob * 0.4);
        if (this.board) {
          const bp = { surf_up: -0.28, surf_dive: 0.3, surf_back: -0.12, surf_fast: 0.04 }[pose] || 0;
          a.bp = (a.bp || 0) + (bp - (a.bp || 0)) * sm(4);
          this.board.rotation.set(a.bp, 0, bank * 0.9); this.board.position.y = -0.045 + bob;
        }
        break; }
      case 'surf': // ice slide: side-on stance, knees bent, arms out for balance
        this.tilt.rotation.y = -0.85; P.head.rotation.y += 0.85; this.tilt.position.y = 0.82;
        P.rightArm.rotation.set(-0.2, 0, -1.1 + Math.sin(t * 2.2) * 0.15); P.leftArm.rotation.set(-0.2, 0, 1.1 + Math.sin(t * 2.2) * 0.15);
        P.rightLeg.rotation.set(-0.35, 0, 0.3); P.leftLeg.rotation.set(0.35, 0, -0.3); break;
      case 'fall': // falling hard: arms flailing overhead, legs pedalling
        P.rightArm.rotation.set(-2.6 + Math.sin(t * 9) * 0.4, 0, -0.6); P.leftArm.rotation.set(-2.6 + Math.sin(t * 9 + 2) * 0.4, 0, 0.6);
        P.rightLeg.rotation.x = Math.sin(t * 8) * 0.6; P.leftLeg.rotation.x = -Math.sin(t * 8) * 0.6; P.head.rotation.x = hx + 0.3; break;
      case 'slam':
        // Leap: both arms raised overhead, knees tucked.
        P.rightArm.rotation.set(-PI + 0.35, 0, -0.25); P.leftArm.rotation.set(-PI + 0.35, 0, 0.25);
        P.rightLeg.rotation.x = -0.9; P.leftLeg.rotation.x = -0.5; break;
      case 'swing': {
        // Web swing (docs/spiderman.md, poses): the web arm locked up the line, the rest answers the arc, read from
        // vertical speed. Dropping into the arc: laid out, legs together trailing, free arm swept back. Through the
        // bottom: legs sweep forward. Climbing out: leaning back, knees tucked, the free hand reaching for the next web.
        const sm = r => Math.min(1, dt * r);
        a.swU = (a.swU ?? 0) + (Math.max(-1, Math.min(1, (a.vy || 0) / 12)) - (a.swU ?? 0)) * sm(6);
        const u = a.swU, dn = Math.max(0, -u), up = Math.max(0, u), bot = 1 - Math.abs(u), spd = Math.min(1, (st.speed || 0) / 30);
        this.tilt.rotation.x += 0.45 * dn - 0.5 * up - 0.15 * bot * spd;
        this.tilt.rotation.z += -0.16 * sg;
        R.rotation.set(-PI + 0.3 - 0.15 * up, 0, -0.22 * sg);
        L.rotation.set(0.5 * dn - 1.3 * up - 0.2 * bot, 0, sg * (0.55 * dn + 0.25 * up + 0.5 * bot));
        const lg = 0.35 * dn - 0.55 * bot * spd - 1.25 * up, fl = Math.sin(t * 3) * 0.06;
        P.rightLeg.rotation.set(lg + fl, 0, 0.06); P.leftLeg.rotation.set(lg + 0.18 * up - 0.1 * dn - fl, 0, -0.06);
        P.head.rotation.x = hx - 0.25 * up + 0.2 * dn;
        pb(0.15 + 1.9 * up + 0.5 * bot, 0.4 + 1.6 * up + 0.3 * bot, 0.15, 0.4 + 0.6 * up); break; }
      case 'webfly': { // just let go: one hand already reaching for the next web, the other out for balance, legs trailing
        const fl = Math.sin(t * 5) * 0.06;
        R.rotation.set(-2.1 + fl, 0, -0.45 * sg); L.rotation.set(-0.5 - fl, 0, 0.95 * sg);
        P.rightLeg.rotation.set(0.25 + fl, 0, 0.08); P.leftLeg.rotation.set(-0.35 - fl, 0, -0.08); P.head.rotation.x = hx - 0.15;
        pb(0.35, 1.1, 0.2, 0.5); break; }
      case 'webfall': { // falling between swings: spread like a skydiver, limbs fluttering in the wind
        const fl = Math.sin(t * 11) * 0.05;
        P.rightArm.rotation.set(-0.35 + fl, 0, -1.25); P.leftArm.rotation.set(-0.35 - fl, 0, 1.25);
        P.rightLeg.rotation.set(0.35 - fl, 0, 0.3); P.leftLeg.rotation.set(0.35 + fl, 0, -0.3); P.head.rotation.x = hx - 0.7;
        pb(0.7, 0.7, 0.45, 0.45); break; }
      case 'webdive': { // diving to build speed: head first, arms swept back along the body, legs together, buffeted
        const fl = Math.sin(t * 17) * 0.03;
        P.rightArm.rotation.set(0.35 + fl, 0, -0.22); P.leftArm.rotation.set(0.35 - fl, 0, 0.22);
        P.rightLeg.rotation.set(0.06 + fl, 0, 0.03); P.leftLeg.rotation.set(0.1 - fl, 0, -0.03); P.head.rotation.x = -0.9;
        pb(0.1, 0.2, 0.1, 0.1); break; }
      case 'perch': { // crouched on a ledge: knees wide, one hand down on the edge, the other on a knee, head up scanning
        const look = Math.sin(t * 0.7) * 0.35, br = Math.sin(t * 2) * 0.02;
        this.tilt.position.y -= 0.48 + br;
        P.rightLeg.rotation.set(-1.35, 0, 0.42); P.leftLeg.rotation.set(-1.25, 0, -0.42);
        R.rotation.set(-0.55, 0, -0.12 * sg); L.rotation.set(-1.0, 0, 0.45 * sg);
        P.head.rotation.x = hx - 0.35; P.head.rotation.y += look;
        pb(2.3, 2.2, 0.5, 1.2); break; }
      case 'wallup': case 'wallrun': { // running up (body laid back off the face) or along a wall (rolled toward it)
        const ph = t * 2 * PI * 3.2, c1 = Math.cos(ph), s1 = Math.sin(ph), along = pose === 'wallrun';
        if (along) { this.tilt.rotation.z += -0.6 * sg; this.tilt.rotation.x += 0.25; }
        P.rightLeg.rotation.set(-0.5 + 1.0 * c1, 0, 0.04); P.leftLeg.rotation.set(-0.5 - 1.0 * c1, 0, -0.04);
        P.rightArm.rotation.set(-0.3 - 0.9 * c1, 0, -0.2); P.leftArm.rotation.set(-0.3 + 0.9 * c1, 0, 0.2);
        P.head.rotation.x = along ? hx : 0.5;
        pb(0.2 + 1.7 * Math.max(0, s1), 0.2 + 1.7 * Math.max(0, -s1), 1.3, 1.3); break; }
      case 'vault': { // over a low obstacle: hands planted ahead, legs tucked and swung through to the side
        const f = Math.min(1, k / 0.4), s1 = Math.sin(f * PI);
        this.tilt.rotation.x += 0.6 * s1; this.tilt.rotation.z += 0.45 * s1;
        P.rightArm.rotation.set(-1.0 + 0.3 * f, 0, -0.15); P.leftArm.rotation.set(-1.0 + 0.3 * f, 0, 0.15);
        P.rightLeg.rotation.set(-1.4 * s1, 0, 0.5 * s1); P.leftLeg.rotation.set(-1.2 * s1, 0, 0.35 * s1);
        pb(2 * s1, 1.8 * s1, 0.2, 0.2); break; }
      case 'corkscrew': case 'backflip': case 'twist': { // air tricks off a release
        const f = Math.min(1, k / 0.6), e = f * f * (3 - 2 * f), tuck = Math.sin(f * PI);
        if (pose === 'corkscrew') this.tilt.rotation.set(0.9, e * PI * 2, 0);
        else if (pose === 'backflip') this.tilt.rotation.x = -e * PI * 2;
        else { this.tilt.rotation.x = e * PI * 2; this.tilt.rotation.y = e * PI * 2; }
        const arms = pose === 'corkscrew' ? 0.25 : -0.6;
        P.rightArm.rotation.set(arms, 0, -0.35 - 0.4 * (1 - tuck)); P.leftArm.rotation.set(arms, 0, 0.35 + 0.4 * (1 - tuck));
        P.rightLeg.rotation.x = -1.5 * tuck; P.leftLeg.rotation.x = -1.5 * tuck * (pose === 'corkscrew' ? 0.3 : 1);
        pb(2.2 * tuck, 2.2 * tuck, 0.6, 0.6); break; }
      case 'flip': {
        // Release: tuck into a front flip.
        const f = Math.min(1, k / 0.6);
        this.tilt.rotation.x = f * PI * 2;
        P.rightArm.rotation.set(-0.6, 0, -0.5); P.leftArm.rotation.set(-0.6, 0, 0.5);
        P.rightLeg.rotation.x = -1.6 * Math.sin(f * PI); P.leftLeg.rotation.x = -1.6 * Math.sin(f * PI); pb(2 * Math.sin(f * PI), 2 * Math.sin(f * PI), 0.5, 0.5); break; }
      // ---------- getting launched (js/combat.js) ----------
      case 'ragdoll': { // knocked flying: limp tumble, limbs flung by the spin and flailing, slowing as it goes
        // Tips over backwards from the blow (about a third of a turn, no endless cartwheel), the limbs trailing
        // loosely toward where the hit came from and settling as the momentum dies.
        if (k === 0) a.rag = 0;
        const spin = 6.5 * Math.exp(-k * 2.6), ang = (a.rag = Math.min(2.1, (a.rag || 0) + spin * dt)) * -sg, wob = Math.exp(-k * 3);
        this.tilt.rotation.set(ang + Math.sin(k * 4) * 0.08 * wob, 0, Math.sin(k * 3.1) * 0.2 * wob);
        const fl = (o, amp) => (Math.sin(t * 7 + o) * amp + Math.sin(t * 4.3 + o * 2) * amp * 0.4) * (0.4 + 0.6 * wob);
        P.rightArm.rotation.set(-1.3 + fl(0, 0.35), 0, -0.7 + fl(1, 0.25)); P.leftArm.rotation.set(-1.1 + fl(2, 0.35), 0, 0.8 + fl(3, 0.25));
        P.rightLeg.rotation.set(-0.7 + fl(4, 0.35), 0, 0.2); P.leftLeg.rotation.set(-0.3 + fl(6, 0.35), 0, -0.2);
        P.head.rotation.set(0.45 * sg + fl(8, 0.15), 0, 0); P.body.rotation.x = 0.1 * sg;
        a.poseBend = [0.7 + fl(5, 0.2), 0.95, 0.5, 0.7]; break; }
      case 'downed': { // beaten: slams down and bounces, then stays down and struggles (writhing, clutching, rolling
        // onto a side, curling up, trying to push up on the arms and collapsing again), never quite still
        const b = Math.exp(-k * 9) * Math.abs(Math.sin(k * 22)), on = ease((k - 0.45) / 0.8), u = k + (a.dSeed ?? (a.dSeed = Math.random() * 9));
        const roll = Math.sin(u * 0.55) * Math.abs(Math.sin(u * 0.55)), curl = 0.5 + 0.5 * Math.sin(u * 1.25 + 1), wr = Math.sin(u * 2.3);
        const c = (u % 6.2), push = (c > 3.4 ? ease((c - 3.4) / 1.0) : 0) * (1 - ease((c - 4.75) / 0.16)) * on; // the slow push up and the sudden collapse
        const fall = c > 4.75 && c < 5.3 ? Math.exp(-(c - 4.75) * 10) * Math.abs(Math.sin((c - 4.75) * 26)) : 0;
        const tr = Math.sin(t * 47) * 0.04 * push, lift = 0.85 * push;
        this.tilt.rotation.set((-PI / 2 + lift) * sg, roll * 0.95 * on * (1 - push), 0.12 + roll * 0.25 * on * (1 - push)); this.tilt.position.y = 0.2 + b * 0.25 + fall * 0.1 + push * 0.12;
        const clutch = on * (1 - push) * (0.55 + 0.45 * curl); // hands drawn in to the gut
        P.rightArm.rotation.set(mixv(-2.6 + b, -0.95, clutch) * (1 - push) + (0.35 + tr) * push, 0, mixv(-0.9, 0.55, clutch) * (1 - push) - 0.25 * push);
        P.leftArm.rotation.set(mixv(-2.2 - b, -1.1, clutch) * (1 - push) + (0.35 - tr) * push, 0, mixv(0.7, -0.5, clutch) * (1 - push) + 0.25 * push);
        const kn = on * (1 - push * 0.6);
        P.rightLeg.rotation.set(-0.15 + b * 0.4 - (0.25 + 0.75 * curl + 0.2 * wr) * kn - lift, 0, 0.35 - 0.2 * kn);
        P.leftLeg.rotation.set(0.1 - (0.15 + 0.6 * (1 - curl) - 0.2 * wr) * kn - lift, 0, -0.25 + 0.15 * kn);
        P.head.rotation.set(-0.3 * sg + b * 0.5 + (0.55 * push + 0.15 * curl * on) * sg, 0.4 * (1 - on) + Math.sin(u * 0.9) * 0.45 * on * (1 - push), 0);
        P.body.rotation.x = 0.1 * curl * on;
        a.poseBend = [(0.3 + 1.3 * curl + 0.3 * wr) * kn + 0.4 * push, (0.3 + 1.0 * (1 - curl)) * kn + 0.5 * push, 1.5 * clutch + 0.25 * push, 1.4 * clutch + 0.25 * push];
        break; }
      case 'ko': { // knocked out cold: thrown flat, bounces once or twice, then lies limp with the head lolled over;
        // every so often a groggy twitch, a hand flopping, a slow roll of the head as they half come round
        const b = Math.exp(-k * 6) * Math.abs(Math.sin(k * 16)), still = 1 - Math.exp(-k * 3), br = Math.sin(t * 1.6) * 0.02 * still;
        const u = k + (a.dSeed ?? (a.dSeed = Math.random() * 9)), c = u % 4.7, tw = c > 3.9 ? Math.sin(ease((c - 3.9) / 0.8) * PI) * still : 0;
        const gro = Math.max(0, Math.sin(u * 0.45)) * still;
        this.tilt.rotation.set(-PI / 2 * sg, 0, 0.18 + b * 0.3 + 0.06 * tw); this.tilt.position.y = 0.16 + b * 0.35;
        P.rightArm.rotation.set(-1.9 + b * 0.8 + 0.35 * tw, 0.2, -1.2 - b * 0.4 + 0.2 * tw); P.leftArm.rotation.set(-0.5 - b * 0.6, -0.2, 1.3 + b * 0.3 - 0.15 * gro);
        P.rightLeg.rotation.set(-0.35 + b * 0.5 - 0.3 * gro, 0, 0.45); P.leftLeg.rotation.set(0.15 - b * 0.3 - 0.12 * tw, 0, -0.3);
        P.head.rotation.set(-0.2 * sg + b * 0.4 + br + 0.12 * gro * sg, 0.95 * still - 0.6 * gro, 0.25 * still); P.body.rotation.x = br;
        a.poseBend = [0.15 + 0.6 * gro, 0.1 + 0.2 * tw, 0.25 + 0.6 * tw, 0.2]; break; }
      case 'getup': { // kip-up: legs swing, push off the hands, land in a crouch, stand
        const f = ease(Math.min(1, k / 0.36)), arc = Math.sin(f * PI);
        a.poseBend = [1.6 * arc, 1.6 * arc, 0.5 * arc, 0.5 * arc];
        this.tilt.rotation.set(-PI / 2 * sg * (1 - f), 0, 0); this.tilt.position.y = 0.2 + 0.7 * f - 0.25 * arc;
        P.rightArm.rotation.set(-2.6 * (1 - f) - 0.6 * arc, 0, -0.4 * (1 - f)); P.leftArm.rotation.set(-2.6 * (1 - f) - 0.6 * arc, 0, 0.4 * (1 - f));
        P.rightLeg.rotation.set(-1.7 * arc, 0, 0.05); P.leftLeg.rotation.set(-1.4 * arc, 0, -0.05); P.head.rotation.x = 0.4 * arc; break; }
      case 'rush': { // homing dash: lean hard into it, rear fist cocked, then it fires as you arrive
        const f = ease(Math.min(1, k / 0.1));
        this.tilt.rotation.set(0.85 * f, 0, 0); P.head.rotation.x = -0.75 * f;
        P.rightArm.rotation.set(0.9 * f, 0, -0.35); P.leftArm.rotation.set(-1.2 * f, 0, 0.2);
        P.rightLeg.rotation.set(0.6 * f, 0, 0.05); P.leftLeg.rotation.set(-0.5 * f, 0, -0.05); break; }
      case 'rushhit': { // the strike at the end of the dash: full-extension straight punch
        const f = ease(Math.min(1, k / 0.06)), back = ease(Math.max(0, (k - 0.16) / 0.2));
        this.tilt.rotation.set(0.35 * (1 - back), 0.2 * (1 - back), 0); P.body.rotation.y = 0.35 * f * (1 - back);
        P.rightArm.rotation.set(-1.62 * f * (1 - back), 0, 0); P.leftArm.rotation.set(-0.9 * (1 - back), 0, 0.4 * (1 - back));
        P.rightLeg.rotation.x = 0.35 * (1 - back); P.leftLeg.rotation.x = -0.5 * (1 - back); break; }
      // ---------- dodges (js/combat.js, 0.32 s) ----------
      case 'roll': { // forward roll: tuck, go over the shoulder, come up on your feet
        const f = ease(k / 0.3), arc = Math.sin(f * PI);
        this.tilt.rotation.x = f * PI * 2; this.tilt.position.y = 0.9 - 0.5 * arc; a.poseBend = [1.9 * arc, 1.9 * arc, 1.3 * arc, 1.3 * arc];
        P.rightArm.rotation.set(-1.0 - 0.6 * arc, 0, -0.3); P.leftArm.rotation.set(-1.0 - 0.6 * arc, 0, 0.3);
        P.rightLeg.rotation.set(-1.5 * arc, 0, 0.05); P.leftLeg.rotation.set(-1.35 * arc, 0, -0.05); P.head.rotation.x = 0.6 * arc; P.body.rotation.x = 0.2 * arc; break; }
      case 'backflip': { // back handspring: arms swing up and over, legs follow
        const f = ease(k / 0.32), arc = Math.sin(f * PI);
        this.tilt.rotation.x = -f * PI * 2; this.tilt.position.y = 0.9 + 0.45 * arc; a.poseBend = [1.5 * arc, 1.5 * arc, 0.2, 0.2];
        P.rightArm.rotation.set(-2.9 * arc, 0, -0.25); P.leftArm.rotation.set(-2.9 * arc, 0, 0.25);
        P.rightLeg.rotation.set(-1.2 * arc, 0, 0.08); P.leftLeg.rotation.set(-1.0 * arc, 0, -0.08); P.head.rotation.x = -0.5 * arc; break; }
      case 'sidestep': { // a low lateral hop: lean away, the trailing leg sweeps, arms out for balance
        const f = ease(k / 0.28), arc = Math.sin(f * PI);
        this.tilt.rotation.z = -sg * 0.55 * arc; this.tilt.position.y = 0.9 - 0.24 * arc; a.poseBend = [0.9 * arc, 0.9 * arc, 0.9 * arc, 0.9 * arc];
        P.rightArm.rotation.set(-0.3, 0, -0.9 * arc - 0.1); P.leftArm.rotation.set(-0.3, 0, 0.9 * arc + 0.1);
        P.rightLeg.rotation.set(-0.3 * arc, 0, (sg > 0 ? 0.55 : 0.15) * arc); P.leftLeg.rotation.set(0.2 * arc, 0, -(sg > 0 ? 0.15 : 0.55) * arc);
        P.head.rotation.z = sg * 0.25 * arc; break; }
      case 'dash': { // ground dash: drop low and burst forward, arms swept back, a long stride
        const fz = ease(k / 0.06), out = 1 - ease((k - 0.22) / 0.1), q = fz * out;
        this.tilt.rotation.x = 0.62 * q; this.tilt.position.y = 0.9 - 0.14 * q;
        P.rightArm.rotation.set(0.95 * q, 0, -0.25 * q); P.leftArm.rotation.set(0.85 * q, 0, 0.25 * q);
        P.rightLeg.rotation.x = -0.85 * q; P.leftLeg.rotation.x = 0.7 * q; P.head.rotation.x = hx - 0.55 * q;
        a.poseBend = [1.0 * q, 0.3 * q, 0.3 * q, 0.3 * q]; break; }
      case 'airdash': { // mid-air burst: body flat along the dash, arms swept back
        const f = ease(k / 0.12), out = 1 - ease((k - 0.22) / 0.1);
        this.tilt.rotation.x = 1.1 * f * out; P.rightArm.rotation.set(0.9 * f, 0, -0.35); P.leftArm.rotation.set(0.9 * f, 0, 0.35);
        P.rightLeg.rotation.set(0.25 * f, 0, 0.05); P.leftLeg.rotation.set(0.45 * f, 0, -0.05); P.head.rotation.x = -0.7 * f * out; break; }
      case 'sit':
        // Riding: legs forward and apart, arms holding on.
        P.rightLeg.rotation.set(-1.4, 0, 0.12); P.leftLeg.rotation.set(-1.4, 0, -0.12);
        P.rightArm.rotation.x = -0.6; P.leftArm.rotation.x = -0.6; break;
    }
    // Mid-air strikes: combat moves are built standing, so in the air the legs tuck up under the body (a kicking
    // leg stays out), knees bend, the body leans into the blow and lifts a touch. Fades in and out with airtime.
    const airStrike = (a.airT || 0) > 0.12 && AIR_STRIKE.has(pose);
    a.airK = (a.airK || 0) + ((airStrike ? 1 : 0) - (a.airK || 0)) * Math.min(1, dt * 10);
    if (a.airK > 0.01) {
      const q = a.airK, up = Math.max(0, Math.min(1, (a.vy || 0) / 8));
      const kickLeg = pose === 'kick' ? (mir ? P.leftLeg : P.rightLeg) : null;
      if (kickLeg !== P.rightLeg) P.rightLeg.rotation.x += q * (-0.7 - 0.3 * up);
      if (kickLeg !== P.leftLeg) P.leftLeg.rotation.x += q * (-0.35 - 0.2 * up);
      if (!a.poseBend) a.poseBend = [kickLeg === P.rightLeg ? 0 : q * (1.3 + 0.3 * up), kickLeg === P.leftLeg ? 0 : q * 0.95, 0, 0];
      this.tilt.rotation.x += q * 0.14; this.tilt.position.y += q * 0.08;
    }
    // Cross-fade from the previous pose so limbs glide into place instead of snapping.
    const parts = [P.head, P.body, P.rightArm, P.leftArm, P.rightLeg, P.leftLeg], BL = a.bl || 0.22;
    if (a.snap && a.bt < BL) {
      const w = ease(a.bt / BL);
      if (a.snapTy !== undefined) this.tilt.position.y = a.snapTy + (this.tilt.position.y - a.snapTy) * w; // body height glides too
      const tr = this.tilt.rotation, q = a.snapTr;
      if (q) tr.set(q[0] + wa(tr.x - q[0]) * w, q[1] + wa(tr.y - q[1]) * w, q[2] + wa(tr.z - q[2]) * w);
      parts.forEach((p, i) => { const q = a.snap[i]; p.rotation.set(q[0] + wa(p.rotation.x - q[0]) * w, q[1] + wa(p.rotation.y - q[1]) * w, q[2] + wa(p.rotation.z - q[2]) * w); p.position.set(q[3] + (p.position.x - q[3]) * w, q[4] + (p.position.y - q[4]) * w, q[5] + (p.position.z - q[5]) * w); });
    }
    // Final follow-through: every limb eases toward its target over ~35 ms, which rounds off the one-frame jumps
    // inside power poses (wind-up to strike, cast to recover) without adding any noticeable lag.
    const sm = a.sm || (a.sm = parts.map(() => new Float32Array(3)));
    if (!a.smOn) { a.smOn = true; parts.forEach((p, i) => { sm[i][0] = p.rotation.x; sm[i][1] = p.rotation.y; sm[i][2] = p.rotation.z; }); }
    const fol = 1 - Math.exp(-Math.min(dt, 0.1) * 28);
    parts.forEach((p, i) => {
      const q = sm[i];
      // A limb thrown more than ~2.6 rad in one frame is a deliberate snap (a respawn, a teleport pose): follow at once.
      if (Math.abs(wa(p.rotation.x - q[0])) > 2.6 || Math.abs(wa(p.rotation.y - q[1])) > 2.6 || Math.abs(wa(p.rotation.z - q[2])) > 2.6) { q[0] = p.rotation.x; q[1] = p.rotation.y; q[2] = p.rotation.z; return; }
      q[0] = p.rotation.x - wa(p.rotation.x - q[0]) * (1 - fol); q[1] = p.rotation.y - wa(p.rotation.y - q[1]) * (1 - fol); q[2] = p.rotation.z - wa(p.rotation.z - q[2]) * (1 - fol);
      p.rotation.set(q[0], q[1], q[2]);
    });
    a.last = parts.map(p => [p.rotation.x, p.rotation.y, p.rotation.z, p.position.x, p.position.y, p.position.z]); a.lastTy = this.tilt.position.y;
    { // body tilt follows through too (big deliberate jumps, like the end of a spin, snap straight there)
      const tr = this.tilt.rotation, q = a.trS || (a.trS = [tr.x, tr.y, tr.z]);
      if (Math.abs(wa(tr.x - q[0])) > 2.6 || Math.abs(wa(tr.y - q[1])) > 2.6 || Math.abs(wa(tr.z - q[2])) > 2.6) { q[0] = tr.x; q[1] = tr.y; q[2] = tr.z; }
      else { q[0] = tr.x - wa(tr.x - q[0]) * (1 - fol); q[1] = tr.y - wa(tr.y - q[1]) * (1 - fol); q[2] = tr.z - wa(tr.z - q[2]) * (1 - fol); tr.set(q[0], q[1], q[2]); }
      a.lastTr = [tr.x, tr.y, tr.z];
    }
    a.lastPose = pose; a.lastMir = mir;
  }
}

// First-person right arm (own skin).
export function makeFirstPersonArm(canvas, slim) {
  const tex = skinTexture(canvas);
  const mats = makeMaterials(tex);
  const def = partDefs(slim).rightArm;
  const g = new THREE.Group();
  const [bx, by, bz] = def.box, [w, h, d] = def.size;
  g.add(new THREE.Mesh(boxGeometry(bx, by, bz, w, h, d, def.uv[0], def.uv[1], 0), mats.base));
  g.add(new THREE.Mesh(boxGeometry(bx, by, bz, w, h, d, def.ov[0], def.ov[1], def.inf), mats.over));
  g.scale.setScalar(PX);
  g.userData.dispose = () => { g.traverse(o => o.geometry && o.geometry.dispose()); tex.dispose(); mats.base.dispose(); mats.over.dispose(); };
  return g;
}

// Flat front/back preview for the skin menu.
export function drawSkinPreview(ctx, canvas, slim) {
  const k = 6; ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const aw = slim ? 3 : 4;
  const R = (sx, sy, w, h, dx, dy) => ctx.drawImage(canvas, sx, sy, w, h, dx * k, dy * k, w * k, h * k);
  const front = ox => {
    R(8, 8, 8, 8, ox + 4, 1); R(20, 20, 8, 12, ox + 4, 9);
    R(44, 20, aw, 12, ox + 4 - aw, 9); R(36, 52, aw, 12, ox + 12, 9);
    R(4, 20, 4, 12, ox + 4, 21); R(20, 52, 4, 12, ox + 8, 21);
    R(40, 8, 8, 8, ox + 4, 1); R(20, 36, 8, 12, ox + 4, 9);
    R(44, 36, aw, 12, ox + 4 - aw, 9); R(52, 52, aw, 12, ox + 12, 9);
    R(4, 36, 4, 12, ox + 4, 21); R(4, 52, 4, 12, ox + 8, 21);
  };
  const back = ox => {
    R(24, 8, 8, 8, ox + 4, 1); R(32, 20, 8, 12, ox + 4, 9);
    R(48 + aw, 20, aw, 12, ox + 12, 9); R(40 + aw, 52, aw, 12, ox + 4 - aw, 9);
    R(12, 20, 4, 12, ox + 8, 21); R(28, 52, 4, 12, ox + 4, 21);
    R(56, 8, 8, 8, ox + 4, 1); R(32, 36, 8, 12, ox + 4, 9);
    R(48 + aw, 36, aw, 12, ox + 12, 9); R(56 + aw, 52, aw, 12, ox + 4 - aw, 9);
    R(12, 36, 4, 12, ox + 8, 21); R(12, 52, 4, 12, ox + 4, 21);
  };
  front(0); back(18);
}
