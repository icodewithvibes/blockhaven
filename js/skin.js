// Player model that uses the standard community 64x64 / 64x32 skin layout
// (classic 4px arms and slim 3px arms, with all overlay layers).
import * as THREE from '../vendor/three.module.min.js';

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
function boxGeometry(x0, y0, z0, w, h, d, u, v, inf) {
  const X0 = x0 - inf, Y0 = y0 - inf, Z0 = z0 - inf, X1 = x0 + w + inf, Y1 = y0 + h + inf, Z1 = z0 + d + inf;
  const pos = [], nor = [], uv = [], idx = [];
  const face = (tl, tr, bl, br, n, u0, v0, u1, v1) => {
    const b = pos.length / 3;
    pos.push(...tl, ...tr, ...bl, ...br);
    for (let i = 0; i < 4; i++) nor.push(...n);
    uv.push(u0 / 64, 1 - v0 / 64, u1 / 64, 1 - v0 / 64, u0 / 64, 1 - v1 / 64, u1 / 64, 1 - v1 / 64);
    idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
  };
  face([X0, Y1, Z1], [X1, Y1, Z1], [X0, Y0, Z1], [X1, Y0, Z1], [0, 0, 1], u + d, v + d, u + d + w, v + d + h); // front
  face([X1, Y1, Z0], [X0, Y1, Z0], [X1, Y0, Z0], [X0, Y0, Z0], [0, 0, -1], u + 2 * d + w, v + d, u + 2 * d + 2 * w, v + d + h); // back
  face([X0, Y1, Z0], [X0, Y1, Z1], [X0, Y0, Z0], [X0, Y0, Z1], [-1, 0, 0], u, v + d, u + d, v + d + h); // right side (-X)
  face([X1, Y1, Z1], [X1, Y1, Z0], [X1, Y0, Z1], [X1, Y0, Z0], [1, 0, 0], u + d + w, v + d, u + 2 * d + w, v + d + h); // left side (+X)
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

function buildPart(def, mats) {
  const pivot = new THREE.Group();
  pivot.position.set(...def.pivot);
  pivot.userData.rest = new THREE.Vector3(...def.pivot);
  const [bx, by, bz] = def.box, [w, h, d] = def.size;
  pivot.add(new THREE.Mesh(boxGeometry(bx, by, bz, w, h, d, def.uv[0], def.uv[1], 0), mats.base));
  pivot.add(new THREE.Mesh(boxGeometry(bx, by, bz, w, h, d, def.ov[0], def.ov[1], def.inf), mats.over));
  return pivot;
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
    for (const [k, def] of Object.entries(defs)) { this.parts[k] = buildPart(def, this.mats); this.inner.add(this.parts[k]); }
  }
  setSkin(canvas, slim) {
    this.tex.dispose();
    this.tex = skinTexture(canvas);
    this.mats.base.map = this.tex; this.mats.over.map = this.tex;
    this.mats.base.needsUpdate = this.mats.over.needsUpdate = true;
    this.build(slim);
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
    this.root.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    this.tex.dispose(); this.mats.base.dispose(); this.mats.over.dispose();
    if (this.tag) { this.tag.material.map.dispose(); this.tag.material.dispose(); }
  }

  // state: { yaw, pitch, speed (horizontal blocks/s), moveYaw, sneak, swinging }
  animate(dt, st) {
    const a = this.anim, P = this.parts;
    a.age += dt * 20;
    // Walk cycle (same timing as the classic blocky-humanoid walk).
    const target = Math.min(st.speed / 5, 1);
    a.amt += (target - a.amt) * Math.min(1, dt * 8);
    a.limb += a.amt * dt * 20 * (st.sneak ? 0.6 : 1) * Math.min(3.2, Math.max(1, st.speed / 5.6));
    // Body yaw follows movement, head turns up to 50 degrees before the body follows.
    const wrap = x => Math.atan2(Math.sin(x), Math.cos(x));
    if (st.speed > 0.4) {
      let t = st.moveYaw;
      if (Math.abs(wrap(t - st.yaw)) > Math.PI / 2 + 0.1) t += Math.PI;
      a.bodyYaw += wrap(t - a.bodyYaw) * Math.min(1, dt * 10);
    }
    let rel = wrap(st.yaw - a.bodyYaw);
    const lim = 50 * Math.PI / 180;
    if (rel > lim) { a.bodyYaw = st.yaw - lim; rel = lim; } else if (rel < -lim) { a.bodyYaw = st.yaw + lim; rel = -lim; }
    this.root.rotation.y = a.bodyYaw + Math.PI;

    for (const p of Object.values(P)) { p.rotation.set(0, 0, 0); p.position.copy(p.userData.rest); }
    P.head.rotation.y = rel;
    P.head.rotation.x = -st.pitch;
    const s = a.limb * 0.6662, m = a.amt;
    P.rightArm.rotation.x = Math.cos(s + Math.PI) * m;
    P.leftArm.rotation.x = Math.cos(s) * m;
    P.rightLeg.rotation.x = Math.cos(s) * 1.4 * m;
    P.leftLeg.rotation.x = Math.cos(s + Math.PI) * 1.4 * m;
    // Idle breathing sway.
    P.rightArm.rotation.z -= Math.cos(a.age * 0.09) * 0.05 + 0.05;
    P.leftArm.rotation.z += Math.cos(a.age * 0.09) * 0.05 + 0.05;
    P.rightArm.rotation.x += Math.sin(a.age * 0.067) * 0.05;
    P.leftArm.rotation.x -= Math.sin(a.age * 0.067) * 0.05;
    // Attack / use swing.
    if (st.swinging && a.swing >= 1) a.swing = 0;
    if (a.swing < 1) {
      a.swing = Math.min(1, a.swing + dt / 0.3);
      const f = a.swing;
      P.body.rotation.y = Math.sin(Math.sqrt(f) * Math.PI * 2) * 0.2;
      P.rightArm.rotation.y += P.body.rotation.y;
      P.leftArm.rotation.y += P.body.rotation.y;
      let f1 = 1 - f; f1 = 1 - f1 * f1 * f1 * f1;
      const f2 = Math.sin(f1 * Math.PI);
      const f3 = Math.sin(f * Math.PI) * -(P.head.rotation.x - 0.7) * 0.75;
      P.rightArm.rotation.x -= f2 * 1.2 + f3;
      P.rightArm.rotation.y += P.body.rotation.y * 2;
      P.rightArm.rotation.z += Math.sin(f * Math.PI) * 0.4;
    }
    // Sneak pose.
    if (st.sneak) {
      P.body.rotation.x = 0.5;
      P.rightArm.rotation.x += 0.4; P.leftArm.rotation.x += 0.4;
      P.rightLeg.position.z = P.leftLeg.position.z = -4;
      P.rightLeg.position.y = P.leftLeg.position.y = 11.8;
      P.head.position.y = 19.8; P.body.position.y = 20.8;
      P.rightArm.position.y = P.leftArm.position.y = P.rightArm.userData.rest.y - 3.2;
    }
    this.applyPose(dt, st, s, m);
  }

  // Power / riding poses layered on top of the base animation.
  applyPose(dt, st, s, m) {
    const P = this.parts, a = this.anim, pose = st.pose || null;
    const tiltTarget = pose === 'fly' ? 1.35 : pose === 'run' ? 0.12 : pose === 'hover' ? 0.15 : 0;
    a.tilt = (a.tilt || 0) + (tiltTarget - (a.tilt || 0)) * Math.min(1, dt * 6);
    this.tilt.rotation.x = a.tilt;
    a.t = (a.t || 0) + dt;
    if (pose === 'run') {
      // Speedster sprint: deep forward lean, big knife-hand arm pumps, long strides.
      P.body.rotation.x = 0.45;
      P.head.rotation.x -= 0.5;
      P.head.position.z = 1.2;
      P.rightArm.rotation.x = Math.cos(s + Math.PI) * 1.7 * m + 0.25; P.leftArm.rotation.x = Math.cos(s) * 1.7 * m + 0.25;
      P.rightArm.rotation.z = -0.12; P.leftArm.rotation.z = 0.12;
      P.rightArm.position.z = P.leftArm.position.z = 1.5;
      P.rightLeg.rotation.x = Math.cos(s) * 1.7 * m; P.leftLeg.rotation.x = Math.cos(s + Math.PI) * 1.7 * m;
      P.rightLeg.position.z = P.leftLeg.position.z = -2;
    } else if (pose === 'fly') {
      // Superhero flight: one fist forward over the head, other arm swept back, legs trailing.
      P.head.rotation.x = -st.pitch - a.tilt + 0.15;
      P.rightArm.rotation.set(-Math.PI + 0.1, 0, -0.1);
      P.leftArm.rotation.set(0.25, 0, 0.15);
      P.rightLeg.rotation.x = 0.08 + Math.sin(a.t * 3) * 0.06; P.leftLeg.rotation.x = 0.16 + Math.sin(a.t * 3 + 1) * 0.06;
      P.rightLeg.rotation.z = 0.04; P.leftLeg.rotation.z = -0.04;
    } else if (pose === 'hover') {
      P.rightArm.rotation.z = -0.35 + Math.sin(a.t * 2) * 0.05; P.leftArm.rotation.z = 0.35 - Math.sin(a.t * 2) * 0.05;
      P.rightLeg.rotation.x = 0.15 + Math.sin(a.t * 2) * 0.1; P.leftLeg.rotation.x = -0.05 + Math.sin(a.t * 2 + 1.5) * 0.1;
      this.tilt.position.y = 0.9 + Math.sin(a.t * 2) * 0.05;
    } else if (pose === 'cast') {
      // Throwing / casting: right arm thrust toward where you look.
      P.rightArm.rotation.set(-Math.PI / 2 + P.head.rotation.x, P.head.rotation.y, 0);
      P.body.rotation.y = P.head.rotation.y * 0.4;
    } else if (pose === 'beam') {
      P.rightArm.rotation.set(-Math.PI / 2 + P.head.rotation.x, P.head.rotation.y - 0.15, 0);
      P.leftArm.rotation.set(-Math.PI / 2 + P.head.rotation.x, P.head.rotation.y + 0.15, 0);
    } else if (pose === 'slam') {
      // Leap: both arms raised overhead, knees tucked.
      P.rightArm.rotation.set(-Math.PI + 0.35, 0, -0.25); P.leftArm.rotation.set(-Math.PI + 0.35, 0, 0.25);
      P.rightLeg.rotation.x = -0.9; P.leftLeg.rotation.x = -0.5;
    } else if (pose === 'swing') {
      // Web swing: right arm locked up on the web line, left arm out for balance, knees tucked, body swaying with the arc.
      P.rightArm.rotation.set(-Math.PI + 0.25, 0, -0.15);
      P.leftArm.rotation.set(-0.4 + Math.sin(a.t * 4) * 0.15, 0, 0.9);
      P.rightLeg.rotation.set(-0.9 + Math.sin(a.t * 3) * 0.2, 0, 0.1); P.leftLeg.rotation.set(-0.3 + Math.sin(a.t * 3 + 1) * 0.2, 0, -0.1);
      P.body.rotation.x = -0.1; P.head.rotation.x -= 0.2;
    } else if (pose === 'flip') {
      // Release: tuck into a front flip.
      if (a.lastPose !== 'flip') a.flipT = 0;
      a.flipT += dt;
      const k = Math.min(1, a.flipT / 0.6);
      this.tilt.rotation.x = k * Math.PI * 2;
      P.rightArm.rotation.set(-0.6, 0, -0.5); P.leftArm.rotation.set(-0.6, 0, 0.5);
      P.rightLeg.rotation.x = -1.6 * Math.sin(k * Math.PI); P.leftLeg.rotation.x = -1.6 * Math.sin(k * Math.PI);
    } else if (pose === 'sit') {
      // Riding: legs forward and apart, arms holding on.
      P.rightLeg.rotation.set(-1.4, 0, 0.12); P.leftLeg.rotation.set(-1.4, 0, -0.12);
      P.rightArm.rotation.x = -0.6; P.leftArm.rotation.x = -0.6;
    }
    if (pose !== 'hover') this.tilt.position.y = 0.9;
    a.lastPose = pose;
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
