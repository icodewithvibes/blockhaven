// Capes and trophies worn on the player model's body, in pixel units (the same units as the skin boxes).
// buildCape(kind) -> { cape, extras }:
//   cape: a Group pivoting at the top of the back. Its children hang down -y and sit just behind the body (-z).
//         cape.userData.lower is the lower panel, pivoting where the two panels meet, so it can swing on its own.
//   extras: things fixed to the body (collars, clasps, a trophy head on the shoulder).
// 'battlebeast': Thragg's trophy after he killed Battle Beast. The beast's striped orange hide as a cape, its pale
// mane as a collar, a gold Viltrum clasp at the throat, and the lion's head draped over his left shoulder.
import * as THREE from '../vendor/three.module.min.js';

const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; };
const lam = color => new THREE.MeshLambertMaterial({ color });

// The hide: 12 x 12 pixels per panel. Tan fur, dark tiger-ish stripes, a lighter belly streak, and on the upper
// panel a gold Viltrum emblem. The lower panel ends in a ragged edge (cut out with alphaTest).
function hideTexture(lower) {
  const c = document.createElement('canvas'); c.width = 12; c.height = 12;
  const g = c.getContext('2d'), rnd = mulberry(lower ? 7 : 3);
  for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) {
    const n = rnd() * 0.12 - 0.06;
    const base = [0.79 + n, 0.53 + n, 0.27 + n * 0.5];
    // Stripes: bands slanting down from each side, darker toward the edges.
    const s = Math.sin((y + (lower ? 12 : 0)) * 0.9 + Math.abs(x - 5.5) * 0.55);
    const k = s > 0.55 && Math.abs(x - 5.5) > 1 ? 0.45 : 1;
    const belly = Math.abs(x - 5.5) < 1.5 ? 1.12 : 1;
    g.fillStyle = rgb(base.map(v => v * k * belly));
    g.fillRect(x, y, 1, 1);
  }
  if (!lower) {
    // The gold emblem of the Viltrum Empire: a ring with a bar through it.
    g.fillStyle = '#e3b341';
    for (const [x, y] of [[4, 3], [5, 3], [6, 3], [7, 3], [3, 4], [8, 4], [3, 5], [8, 5], [3, 6], [8, 6], [4, 7], [5, 7], [6, 7], [7, 7]]) g.fillRect(x, y, 1, 1);
    g.fillStyle = '#ffd866'; g.fillRect(5, 4, 2, 3);
    g.fillStyle = '#9c7420'; g.fillRect(5, 8, 2, 1);
  } else {
    // Ragged bottom: torn, uneven tufts.
    const cut = [2, 1, 3, 2, 0, 2, 3, 1, 2, 0, 3, 2];
    for (let x = 0; x < 12; x++) g.clearRect(x, 12 - cut[x], 1, cut[x]);
  }
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const rgb = v => `rgb(${v.map(x => Math.round(Math.max(0, Math.min(1, x)) * 255)).join(',')})`;
function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

function panel(lower) {
  const fur = new THREE.MeshLambertMaterial({ map: hideTexture(lower), alphaTest: 0.5, side: THREE.DoubleSide });
  const inside = new THREE.MeshLambertMaterial({ color: 0x5a3a24, alphaTest: 0.5 });
  inside.map = fur.map; inside.color.setRGB(0.55, 0.4, 0.3); // the raw underside of the hide
  const edge = lam(0x6b4423);
  // BoxGeometry face order: +x, -x, +y, -y, +z (toward the body: the inside), -z (the outside, the fur).
  const m = new THREE.Mesh(new THREE.BoxGeometry(11, 12, 0.7), [edge, edge, edge, edge, inside, fur]);
  m.position.set(0, -6, 0);
  return m;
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
  cape.position.set(0, -0.3, -2.7); // top of the back, just behind the body
  cape.add(panel(false));
  const lower = new THREE.Group(); lower.position.y = -12; lower.add(panel(true)); cape.add(lower);
  cape.userData.lower = lower;
  cape.rotation.x = 0.06; // hangs just off the back at rest

  const extras = [];
  // The mane collar wrapped round the neck and over the shoulders.
  const mane = lam(0xeee2c4), maneShade = lam(0xcbbb98), col = new THREE.Group(); col.name = 'mane-collar';
  col.add(box(11, 3, 2, mane, 0, 0.9, -3));         // across the back
  col.add(box(3.4, 2.6, 6.2, maneShade, -4.6, 1, -0.2));    // over the right shoulder
  col.add(box(3.4, 2.6, 6.2, maneShade, 4.6, 1, -0.2));     // over the left shoulder
  col.add(box(2.8, 2.4, 1.6, mane, -2.7, 0.6, 2.7));      // front, either side of the clasp
  col.add(box(2.8, 2.4, 1.6, mane, 2.7, 0.6, 2.7));
  for (const [x, z] of [[-5, -2.6], [5, -2.6], [-1.8, -3.4], [1.8, -3.4], [0, -3.2]]) col.add(box(1.4, 1.2, 1.2, maneShade, x, 1.9, z)); // tufts
  extras.push(col);
  const c = clasp(); c.position.set(0, -0.6, 2.7); extras.push(c);
  // The head over his left shoulder, tipped forward and outward like a pauldron.
  const head = lionHead(); head.name = 'battlebeast-head';
  head.scale.setScalar(0.82); head.position.set(6, 3.2, 0.4); head.rotation.set(0.35, 0.35, -0.35);
  extras.push(head);
  return { cape, extras };
}
