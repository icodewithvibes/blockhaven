// Capes and trophies worn on the player model's body, in pixel units (the same units as the skin boxes).
// buildCape(kind) -> { cape, extras }:
//   cape: a Group pivoting at the top of the back, at rest (rotation 0). It's cloth made of a chain:
//     cape.userData.segs: SEGS Groups, each a child of the one above, pivoting at its own top edge, each SEG_H px
//       tall; seg.userData.cols = [left, center, right] Groups, each pivoting at the top of its column strip.
//     Anything else riding on the cape (collar, clasp, the trophy head) is a child of cape too.
//   extras: things fixed straight to the body (none for now).
// 'battlebeast': Thragg, Grand Regent: a long crimson cape, a white fur collar, a gold Viltrum clasp, and the head
// of Battle Beast, whom he killed, draped over his left shoulder.
import * as THREE from '../vendor/three.module.min.js';

const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
const lam = color => new THREE.MeshLambertMaterial({ color });

export const SEGS = 5, SEG_H = 4, CAPE_W = 11;
const COLS = [[-3.75, 3.5], [0, 4], [3.75, 3.5]]; // [center x, width] of the left, middle and right strips

// The cloth: 12 x 20 pixels of deep crimson with soft vertical folds, a darker hem and a thin gold edge at the top.
function clothTexture() {
  const W = 12, H = SEGS * SEG_H, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), rnd = mulberry(11);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const fold = 0.82 + 0.18 * Math.sin(x * 1.15 + y * 0.08), n = rnd() * 0.05;
    const down = 1 - y / H * 0.18, edge = x === 0 || x === W - 1 ? 0.78 : 1, hem = y >= H - 2 ? 0.6 : 1;
    const k = fold * down * edge * hem + n;
    g.fillStyle = rgb([0.66 * k, 0.07 * k, 0.08 * k]); g.fillRect(x, y, 1, 1);
  }
  g.fillStyle = '#c99a2e'; g.fillRect(0, 0, W, 1);
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const rgb = v => `rgb(${v.map(x => Math.round(Math.max(0, Math.min(1, x)) * 255)).join(',')})`;
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// One strip of cloth: a plane SEG_H tall hanging down from its group's origin, its UVs cut from the cloth texture.
function strip(mat, k, col) {
  const [cx, w] = COLS[col], u0 = (cx - w / 2 + CAPE_W / 2) / CAPE_W, u1 = (cx + w / 2 + CAPE_W / 2) / CAPE_W;
  const v1 = 1 - k * SEG_H / (SEGS * SEG_H), v0 = 1 - (k + 1) * SEG_H / (SEGS * SEG_H);
  const geo = new THREE.PlaneGeometry(w, SEG_H), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v1 : v0);
  const m = new THREE.Mesh(geo, mat); m.position.y = -SEG_H / 2;
  const g = new THREE.Group(); g.position.x = cx; g.add(m);
  return g;
}

// Battle Beast's head, dead and draped: tan face, a huge pale mane, the snout, fangs, eyes shut.
function lionHead() {
  const g = new THREE.Group();
  const tan = lam(0xc98a4a), dark = lam(0x7a4a22), mane = lam(0xeee2c4), maneShade = lam(0xcbbb98), nose = lam(0x2a1a14), fang = lam(0xfaf6ea), lid = lam(0x4a2c18), blood = lam(0x7a1616);
  g.add(box(9, 8, 5, mane, 0, 0.5, -1.5));          // the mane, behind and around the face
  g.add(box(8, 2, 6, maneShade, 0, 4.5, -1));        // mane top
  g.add(box(2, 6, 5, maneShade, -4.6, 0, -0.5));    // mane sides
  g.add(box(2, 6, 5, maneShade, 4.6, 0, -0.5));
  g.add(box(6, 6, 4, tan, 0, 0.5, 1.5));             // the face
  g.add(box(4, 3, 3, tan, 0, -1, 4.2));              // snout
  g.add(box(2, 1, 1, nose, 0, 0.2, 5.8));            // nose
  g.add(box(4, 0.8, 2.6, dark, 0, -2.6, 4.2));       // jaw line
  g.add(box(0.7, 1.6, 0.7, fang, -1.2, -3.4, 5.2));  // fangs
  g.add(box(0.7, 1.6, 0.7, fang, 1.2, -3.4, 5.2));
  g.add(box(1.6, 0.6, 0.3, lid, -1.6, 2, 3.55));     // eyes, shut
  g.add(box(1.6, 0.6, 0.3, lid, 1.6, 2, 3.55));
  g.add(box(2, 0.5, 0.4, dark, -1.6, 2.9, 3.5));     // heavy brow
  g.add(box(2, 0.5, 0.4, dark, 1.6, 2.9, 3.5));
  g.add(box(1.4, 1.4, 1.4, tan, -2.8, 4.2, 0.6));    // ears
  g.add(box(1.4, 1.4, 1.4, tan, 2.8, 4.2, 0.6));
  g.add(box(0.6, 2.2, 0.3, blood, 2.2, 0, 3.6));     // an old scar
  return g;
}

// The Viltrum clasp: a gold disc with a raised ring and bar, facing forward.
function clasp() {
  const g = new THREE.Group(), gold = new THREE.MeshLambertMaterial({ color: 0xe3b341, emissive: 0x3a2800 }), deep = lam(0x9c7420);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 0.5, 12), gold); disc.rotation.x = Math.PI / 2; g.add(disc);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.22, 4, 12), deep); ring.position.z = 0.3; g.add(ring);
  g.add(box(0.5, 1.8, 0.3, deep, 0, 0, 0.35));
  return g;
}

export function buildCape(kind) {
  if (kind !== 'battlebeast') return null;
  const cape = new THREE.Group(); cape.name = 'cape';
  const at = [0, -0.3, -2.75]; cape.position.set(...at); // top of the back, just behind the body
  const mat = new THREE.MeshLambertMaterial({ map: clothTexture(), side: THREE.DoubleSide });
  const segs = []; let parent = cape;
  for (let k = 0; k < SEGS; k++) {
    const seg = new THREE.Group(); seg.name = 'cape-seg' + k; seg.position.y = k ? -SEG_H : 0;
    seg.userData.cols = [0, 1, 2].map(c => { const g = strip(mat, k, c); seg.add(g); return g; });
    parent.add(seg); segs.push(seg); parent = seg;
  }
  cape.userData.segs = segs;
  // Things that ride on the cape are placed in body space, then shifted into the cape's frame.
  const ride = o => { o.position.x -= at[0]; o.position.y -= at[1]; o.position.z -= at[2]; cape.add(o); };
  // The white fur collar round his neck and over his shoulders.
  const fur = lam(0xf1ede4), furShade = lam(0xd6d0c4), col = new THREE.Group(); col.name = 'fur-collar';
  col.add(box(11, 3, 2, fur, 0, 0.9, -3));
  col.add(box(3.4, 2.6, 6.2, furShade, -4.6, 1, -0.2));
  col.add(box(3.4, 2.6, 6.2, furShade, 4.6, 1, -0.2));
  col.add(box(2.8, 2.4, 1.6, fur, -2.7, 0.6, 2.7));
  col.add(box(2.8, 2.4, 1.6, fur, 2.7, 0.6, 2.7));
  for (const [x, z] of [[-5, -2.6], [5, -2.6], [-1.8, -3.4], [1.8, -3.4], [0, -3.2]]) col.add(box(1.4, 1.2, 1.2, furShade, x, 1.9, z));
  ride(col);
  const c = clasp(); c.position.set(0, -0.6, 2.7); ride(c);
  // Battle Beast's head over his left shoulder, tipped forward and outward like a pauldron.
  const head = lionHead(); head.name = 'battlebeast-head';
  head.scale.setScalar(0.82); head.position.set(6, 3.2, 0.4); head.rotation.set(0.35, 0.35, -0.35);
  ride(head);
  return { cape, extras: [] };
}
