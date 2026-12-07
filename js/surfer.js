// The Silver Surfer: his board (a Blender model, models/surfboard.blend exported to models/surfboard.json)
// and the mirror-chrome look for his body and board.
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

let MODEL = null; const waiting = [];
fetch(new URL('../models/surfboard.json', import.meta.url)).then(r => r.json()).then(j => {
  MODEL = j.parts.map(p => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.nor, 3));
    g.setIndex(p.idx); g.computeBoundingSphere(); return { kind: p.kind, color: new THREE.Color(...p.color), geo: g };
  });
  for (const f of waiting.splice(0)) f();
}).catch(() => { });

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
// It fills itself in when the model finishes loading.
export function makeBoard() {
  const root = new THREE.Group(); root.userData.shared = true;
  const fill = () => {
    const M = mats();
    for (const p of MODEL) { const m = new THREE.Mesh(p.geo, M[p.kind] || M.chrome); m.userData.shared = true; root.add(m); }
    root.rotation.y = Math.PI; // the export points the nose at -Z
  };
  if (MODEL) fill(); else waiting.push(fill);
  const holder = new THREE.Group(); holder.add(root); holder.userData.shared = true;
  return holder;
}
