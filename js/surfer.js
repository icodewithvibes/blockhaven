// The Silver Surfer: his board (built here, see boardGeometry) and the mirror-chrome look for his body and board.
import * as THREE from '../vendor/three.module.min.js';

// A soft studio "room" reflected in the chrome: bright sky above, a white horizon band, cool dark floor, and a
// couple of hot highlights so the metal flashes as he turns. Shared by every chrome surface.
let ENV = null;
export function chromeEnv() {
  if (ENV) return ENV;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#5f7396'); gr.addColorStop(0.32, '#9db3d4'); gr.addColorStop(0.46, '#eef4ff'); gr.addColorStop(0.5, '#ffffff');
  gr.addColorStop(0.53, '#4a5466'); gr.addColorStop(0.75, '#1c222e'); gr.addColorStop(1, '#07090d');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  // Hot highlights (studio lights) and dark panels so the metal shows sharp light and shadow as it moves.
  g.fillStyle = '#ffffff'; g.fillRect(30, 20, 30, 10); g.fillRect(150, 28, 40, 7); g.fillRect(212, 44, 14, 14); g.fillRect(96, 38, 10, 18);
  g.fillStyle = '#1a2030'; g.fillRect(70, 14, 22, 30); g.fillRect(186, 10, 18, 36);
  g.fillStyle = 'rgba(140,185,255,0.8)'; g.fillRect(0, 62, 256, 2);
  ENV = new THREE.CanvasTexture(c); ENV.mapping = THREE.EquirectangularReflectionMapping;
  return ENV;
}
// The skin, but mirror-polished: metal that reflects the room around it, still showing the skin's own shading.
export function chromeSkin(tex) {
  const o = { map: tex, metalness: 0.95, roughness: 0.12, envMap: chromeEnv(), envMapIntensity: 1.25 };
  return { base: new THREE.MeshStandardMaterial(o), over: new THREE.MeshStandardMaterial({ ...o, alphaTest: 0.5, side: THREE.DoubleSide }) };
}

// The board, built to match the comics: a long smooth oval (rounded at both ends, the nose a touch fuller), thickest
// down the middle and tapering to a fine edge like a lens, with a gentle upward curve (rocker) toward each end,
// more at the nose. A bright rolled rim traces the outline so the silhouette reads sharp against the sky.
const BL = 1.08, BW = 0.34, BT = 0.075, NU = 72, NV = 18;
function outline(u) { // half-width at u in -1..1 (tail..nose): a superellipse, fuller toward the nose
  const p = u > 0 ? 2.35 : 2.6, au = Math.min(1, Math.abs(u));
  return BW * Math.pow(Math.max(0, 1 - Math.pow(au, p)), 1 / p) * (1 + 0.04 * u);
}
const rocker = u => (u > 0 ? 0.13 : 0.08) * Math.pow(Math.abs(u), 3.2);
function boardGeometry() {
  const pos = [], idx = [], row = NV + 1;
  for (let side = 0; side < 2; side++) { // 0 = deck (top), 1 = hull (bottom)
    for (let i = 0; i <= NU; i++) {
      const u = -1 + 2 * (0.5 - 0.5 * Math.cos(Math.PI * i / NU)), w = outline(u), z = u * BL, y0 = rocker(u);
      const tl = BT * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), 2.4))); // thinner toward the ends
      for (let j = 0; j <= NV; j++) {
        const v = -1 + 2 * j / NV, x = v * w, lens = Math.sqrt(Math.max(0, 1 - v * v));
        const y = side === 0 ? y0 - tl * 0.35 + tl * 0.35 * lens : y0 - tl * 0.35 - tl * 0.65 * lens;
        pos.push(x, y, z);
      }
    }
  }
  const off = (NU + 1) * row;
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
    const a0 = i * row + j, a1 = a0 + 1, b0 = a0 + row, b1 = b0 + 1;
    idx.push(a0, b0, a1, a1, b0, b1); // deck faces up
    idx.push(off + a0, off + a1, off + b0, off + a1, off + b1, off + b0); // hull faces down
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g.computeVertexNormals(); g.computeBoundingSphere(); return g;
}
function rimGeometry() {
  const pts = [];
  for (let i = 0; i < 120; i++) { const th = i / 120 * Math.PI * 2, u = Math.cos(th), tl = BT * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u), 2.4))); pts.push(new THREE.Vector3(Math.sign(Math.sin(th)) * outline(u), rocker(u) - tl * 0.35, u * BL)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 160, 0.011, 6, true);
}
let GEO = null;
const geos = () => GEO || (GEO = { hull: boardGeometry(), rim: rimGeometry() });

let MATS = null;
function mats() {
  if (MATS) return MATS;
  const env = chromeEnv();
  MATS = {
    chrome: new THREE.MeshStandardMaterial({ color: 0xdfe6f0, metalness: 1, roughness: 0.14, envMap: env, envMapIntensity: 1.5 }),
    bright: new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.05, envMap: env, envMapIntensity: 1.8 }),
    glow: new THREE.MeshBasicMaterial({ color: 0xbfe0ff }),
  };
  return MATS;
}
// A board (in metres, nose toward +Z, deck at y = 0). Shared geometry and materials: never dispose them.
export function makeBoard() {
  const root = new THREE.Group(); root.userData.shared = true;
  const M = mats(), G = geos();
  for (const [geo, mat] of [[G.hull, M.chrome], [G.rim, M.bright]]) { const m = new THREE.Mesh(geo, mat); m.userData.shared = true; root.add(m); }
  const holder = new THREE.Group(); holder.add(root); holder.userData.shared = true;
  return holder;
}
