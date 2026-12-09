// Viltrum: the Viltrumite home world after the Scourge Virus and the war. A ruined imperial capital of
// pale stone and white marble, cratered and split by deep fissures, red banners on broken columns. Thragg's
// fight happens on the round marble arena at the middle; the dead of the empire drift in orbit overhead.
// Reached only by the boss fight (switchDim('viltrum', pos, { ground: true })), never from the space map.
//   generateViltrum / viltrumHeight: the ground (registered in dims.js as DIMS.viltrum)
//   installViltrum(scene, getDim): the sky dressing; call .update(dt) every frame
import * as THREE from '../vendor/three.module.min.js';
import { B } from './blocks.js';
import { hash3 } from './noise.js';
import { PlayerModel, processSkin, loadImage } from './skin.js';

const CS = 16, H = 80, FLOOR = 30, ARENA_R = 25;
// arena: the middle of the marble floor; y is where your feet stand (the floor's top block is y - 1).
export const VILTRUM = { id: 'viltrum', arena: { x: 0.5, y: FLOOR + 1, z: 0.5 }, radius: ARENA_R };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rA = (x, z) => Math.hypot(x - 0.5, z - 0.5);

// ---------- ground height ----------
// Craters sit on a 64-block grid (none near the arena); a long fissure splits the world where a ridge of
// noise runs near zero.
function craters(world, x, z, fn) {
  const C = 64, cx0 = Math.floor(x / C), cz0 = Math.floor(z / C);
  for (let i = cx0 - 1; i <= cx0 + 1; i++) for (let j = cz0 - 1; j <= cz0 + 1; j++) {
    if (hash3(i, 301, j, world.seed) > 0.7) continue;
    const ccx = (i + 0.2 + hash3(i, 302, j, world.seed) * 0.6) * C, ccz = (j + 0.2 + hash3(i, 303, j, world.seed) * 0.6) * C, rr = 8 + hash3(i, 304, j, world.seed) * 16;
    if (rA(ccx, ccz) < rr + 40) continue;
    fn(Math.hypot(x - ccx, z - ccz), rr);
  }
}
function fissure(world, x, z) { // 0 outside, up to 1 in the middle of the crack
  if (rA(x, z) < 75) return 0;
  const v = Math.abs(world.n2.n2(x / 170 + 40, z / 170 - 20)), w = 0.035 + world.n3.n2(x / 40, z / 40) * 0.012;
  return v < w ? 1 - v / w : 0;
}
export function viltrumHeight(world, x, z) {
  const r = rA(x, z);
  if (r < ARENA_R) return FLOOR;
  if (r < 28) return FLOOR + 1; // the arena's tiered rim
  if (r < 31) return FLOOR + 2;
  const base = 32 + world.n1.n2(x / 90, z / 90) * 4 + world.n2.n2(x / 25, z / 25) * 1.5, t = clamp((r - 31) / 24, 0, 1);
  let h = FLOOR + 2 + (base - FLOOR - 2) * t;
  craters(world, x, z, (d, rr) => {
    if (d < rr) h -= (1 - (d / rr) ** 2) * rr * 0.45;
    else if (d < rr * 1.3) h += Math.max(0, 1 - Math.abs(d - rr * 1.15) / (rr * 0.15)) * 2;
  });
  const f = fissure(world, x, z); if (f > 0) h = Math.min(h, h - f * 40);
  return Math.floor(clamp(h, 4, H - 10));
}
function inCrater(world, x, z) { let c = false; craters(world, x, z, (d, rr) => { if (d < rr * 1.05) c = true; }); return c; }

// ---------- the Viltrumite crest (our own take): a black V over a gold bar, on red ----------
const BANNER = ['RRR', 'KRK', 'KRK', 'RKR', 'RRR', 'RYR', 'R R'];
const BCOL = { R: B.WOOL_RED, K: B.WOOL_BLACK, Y: B.GOLD_BLOCK };
const CREST = [ // the big inlay in the middle of the arena, 9 x 9
  '.RRRRRRR.', 'RRRRRRRRR', 'RKRRRRRKR', 'RKKRRRKKR', 'RRKRRRKRR', 'RRKKRKKRR', 'RRRKKKRRR', 'RYYYYYYYR', '.RRRRRRR.'];

// ---------- the chunk ----------
export function generateViltrum(world, cx, cz) {
  const data = new Uint8Array(CS * CS * H), ox = cx * CS, oz = cz * CS, s = world.seed;
  const set = (x, y, z, id) => { if (y > 0 && y < H && x >= 0 && z >= 0 && x < CS && z < CS) data[(y * CS + z) * CS + x] = id; };
  const put = (x, y, z, id) => set(x - ox, y, z - oz, id);
  const hAt = (x, z) => viltrumHeight(world, x, z);
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z, h = hAt(wx, wz), r = rA(wx, wz), rnd = hash3(wx, 310, wz, s);
    let top, under = B.STONE;
    if (r < ARENA_R) { // the marble floor: rings of white and carved stone, a red ring at the edge, the crest at the middle
      const ci = wx + 4, cj = wz + 4, c = CREST[cj] && CREST[cj][ci];
      if (c && c !== '.') top = BCOL[c];
      else if (r > 22.6 && r < 23.8) top = B.WOOL_RED;
      else top = Math.floor(r) % 5 === 0 ? B.CHISELED : B.TERRA_WHITE;
      if (r > 6 && rnd < 0.05) top = B.CRACKED_BRICK; // the floor has seen fighting
      under = B.STONE_BRICK;
    } else if (r < 31) { top = rnd < 0.1 ? B.CRACKED_BRICK : B.STONE_BRICK; under = B.STONE_BRICK; }
    else {
      const pave = world.n3.n2(wx / 30, wz / 30) > -0.1 && rnd > 0.12, f = fissure(world, wx, wz);
      if (f > 0) top = B.STONE;
      else if (inCrater(world, wx, wz)) top = rnd < 0.35 ? B.OBSIDIAN : rnd < 0.7 ? B.MARS_ROCK : B.RED_SAND; // scorched glass and slag
      else if (pave) top = rnd < 0.25 ? B.CRACKED_BRICK : (Math.floor(wx / 3) + Math.floor(wz / 3)) % 2 ? B.TERRA_WHITE : B.STONE_BRICK;
      else top = rnd < 0.4 ? B.GRAVEL : rnd < 0.7 ? B.COBBLE : B.RED_SAND;
    }
    for (let y = 0; y <= h; y++) set(x, y, z, y === 0 ? B.BEDROCK : y === h ? top : y > h - 3 ? under : B.STONE);
    if (h < 12 && fissure(world, wx, wz) > 0.6) set(x, h, z, B.GLOW); // the planet's heat, far down the cracks
    if (r > 33 && rnd > 0.985) { set(x, h + 1, z, B.COBBLE); if (rnd > 0.995) set(x, h + 2, z, B.GRAVEL); } // loose rubble
  }

  // ---------- builders (each draws itself whole, clipped to this chunk) ----------
  const near = (x0, z0, x1, z1) => x1 >= ox - 2 && x0 < ox + CS + 2 && z1 >= oz - 2 && z0 < oz + CS + 2;
  const column = (x, z, tall, capital) => { // a fluted 3x3 column (a plus shape) with a base, and a capital if intact
    if (!near(x - 2, z - 2, x + 2, z + 2)) return;
    const g = hAt(x, z);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) put(x + dx, g + 1, z + dz, B.STONE_BRICK);
    for (let y = 2; y <= tall; y++) for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) put(x + dx, g + y, z + dz, (dx || dz) ? B.TERRA_WHITE : B.CHISELED);
    if (capital) for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) put(x + dx, g + tall + 1, z + dz, B.CHISELED);
    else { put(x + 1, g + tall, z, 0); put(x, g + tall, z - 1, 0); } // a jagged broken top
  };
  const banner = (x, y, z, ax) => { // hangs 7 down from y, 3 wide along x (ax = 1) or z (ax = 0)
    BANNER.forEach((row, i) => [...row].forEach((ch, k) => { if (ch !== ' ') put(x + (ax ? k - 1 : 0), y - i, z + (ax ? 0 : k - 1), BCOL[ch]); }));
  };
  const toppled = (x, z, len, ax) => { // a column lying in the rubble
    for (let i = 0; i < len; i++) { const px = x + (ax ? i : 0), pz = z + (ax ? 0 : i), g = hAt(px, pz); if (!near(px, pz, px, pz)) continue; put(px, g + 1, pz, i % 4 === 0 ? B.CHISELED : B.TERRA_WHITE); if (i % 3 !== 1) put(px + (ax ? 0 : 1), g + 1, pz + (ax ? 1 : 0), B.TERRA_WHITE); }
  };

  // The ring of columns round the arena, and four banner pillars facing in.
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, x = Math.round(Math.cos(a) * 34), z = Math.round(Math.sin(a) * 34), q = hash3(i, 320, 0, s);
    if (q < 0.4) column(x, z, 14, true); else if (q < 0.85) column(x, z, 4 + Math.floor(q * 9), false);
    else toppled(x + 2, z, 10, Math.abs(Math.cos(a)) < 0.7 ? 1 : 0);
  }
  for (const [x, z, ax, f] of [[0, -39, 1, 1], [0, 40, 1, -1], [-39, 0, 0, 1], [40, 0, 0, -1]]) {
    if (!near(x - 3, z - 3, x + 3, z + 3)) continue;
    column(x, z, 18, true); const g = hAt(x, z);
    banner(x + (ax ? 0 : f * 2), g + 17, z + (ax ? f * 2 : 0), ax);
  }

  // The great gateway north of the arena: two massive piers and a lintel, broken off on the east side.
  if (near(-14, -62, 14, -52)) {
    for (const px of [-10, 10]) { const g = hAt(px, -56); for (let y = 1; y <= (px > 0 ? 17 : 24); y++) for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (Math.abs(dx) + Math.abs(dz) < 4) put(px + dx, g + y, -56 + dz, y % 6 === 0 ? B.CHISELED : B.TERRA_WHITE); }
    const gy = hAt(-10, -56) + 24;
    for (let x = -12; x <= 4; x++) for (let y = 0; y < 3; y++) for (let dz = -2; dz <= 2; dz++) if (!(x > 1 && y === 2) && !(x > 3 && hash3(x, 321, dz, s) < 0.5)) put(x, gy + y, -56 + dz, y === 1 ? B.CHISELED : B.STONE_BRICK);
    banner(-10, gy - 1, -53, 1); banner(-4, gy - 1, -53, 1); banner(-10, gy - 1, -59, 1);
    for (let i = 0; i < 18; i++) { const x = 8 + Math.floor(hash3(i, 322, 0, s) * 8), z = -60 + Math.floor(hash3(i, 323, 0, s) * 9), g = hAt(x, z); put(x, g + 1, z, i % 3 ? B.STONE_BRICK : B.CHISELED); if (i % 2) put(x, g + 2, z, B.TERRA_WHITE); } // the fallen half
  }

  // The city: ruined halls, colonnades, toppled columns and broken statues on a 28-block grid.
  const CELL = 28;
  for (let i = Math.floor((ox - CELL) / CELL); i <= Math.floor((ox + CS + CELL) / CELL); i++) for (let j = Math.floor((oz - CELL) / CELL); j <= Math.floor((oz + CS + CELL) / CELL); j++) {
    const bx = i * CELL + 4 + Math.floor(hash3(i, 330, j, s) * 8), bz = j * CELL + 4 + Math.floor(hash3(i, 331, j, s) * 8), kind = hash3(i, 332, j, s);
    if (rA(bx, bz) < 62 || (bx > -18 && bx < 18 && bz > -70 && bz < -44) || fissure(world, bx, bz) > 0 || inCrater(world, bx, bz)) continue;
    if (kind < 0.35) { // a ruined hall: four walls snapped off at different heights, window gaps, maybe a banner
      const w = 8 + Math.floor(hash3(i, 333, j, s) * 7), d = 8 + Math.floor(hash3(i, 334, j, s) * 7), top = 6 + Math.floor(hash3(i, 335, j, s) * 9);
      if (!near(bx, bz, bx + w, bz + d)) continue;
      for (let x = bx; x <= bx + w; x++) for (let z = bz; z <= bz + d; z++) {
        if (x !== bx && x !== bx + w && z !== bz && z !== bz + d) continue;
        const g = hAt(x, z), along = x === bx || x === bx + w ? z - bz : x - bx, broke = hash3(x, 336, z, s), hh = broke < 0.25 ? 0 : Math.floor(top * (0.35 + 0.65 * hash3(Math.floor(along / 3), 337, i * 31 + j, s)));
        for (let y = 1; y <= hh; y++) { if (y % 4 === 3 && along % 3 === 1) continue; put(x, g + y, z, y === hh && broke > 0.8 ? B.CRACKED_BRICK : (y + along) % 7 === 0 ? B.CHISELED : broke > 0.6 ? B.STONE_BRICK : B.TERRA_WHITE); }
      }
      if (hash3(i, 338, j, s) < 0.6) { const x = bx + Math.floor(w / 2), g = hAt(x, bz); banner(x, g + Math.min(top, 9), bz - 1, 1); }
    } else if (kind < 0.55) { // a colonnade
      const ax = hash3(i, 339, j, s) < 0.5;
      for (let k = 0; k < 5; k++) { const x = bx + (ax ? k * 4 : 0), z = bz + (ax ? 0 : k * 4), q = hash3(i * 7 + k, 340, j, s); if (q < 0.3) column(x, z, 12, true); else if (q < 0.75) column(x, z, 3 + Math.floor(q * 8), false); else toppled(x, z + (ax ? 2 : 0), 9, ax ? 0 : 1); }
    } else if (kind < 0.66) toppled(bx, bz, 11, hash3(i, 341, j, s) < 0.5 ? 1 : 0);
    else if (kind < 0.76) { // a statue of a Viltrumite, smashed off above the knees
      if (!near(bx - 3, bz - 3, bx + 3, bz + 3)) continue;
      const g = hAt(bx, bz);
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let y = 1; y <= 3; y++) put(bx + dx, g + y, bz + dz, y === 3 ? B.CHISELED : B.STONE_BRICK);
      for (const dx of [-1, 1]) for (let y = 4; y <= 8 + (dx > 0 ? 2 : 0); y++) put(bx + dx, g + y, bz, B.TERRA_WHITE);
      put(bx, g + 4, bz + 2, B.WOOL_RED); put(bx, g + 4, bz - 2, B.WOOL_RED); // a red sash fallen at its feet
      for (let k = 0; k < 6; k++) { const x = bx + 3 + Math.floor(hash3(i * 5 + k, 342, j, s) * 5), z = bz - 2 + Math.floor(hash3(i * 5 + k, 343, j, s) * 5); put(x, hAt(x, z) + 1, z, B.TERRA_WHITE); }
    }
  }
  return data;
}

// ---------- the sky: the broken moon, its debris, and the dead in orbit ----------
// Each dead Viltrumite is a skinned body posed limp and baked to one mesh; bodies that share a skin and a
// pose are one InstancedMesh, so the whole orbit costs a handful of draw calls.
const SKINS = ['skins/viltrumite_1.png', 'skins/viltrumite_2.png', 'skins/viltrumite_3.png', 'skins/viltrumite_4.png'];
const FALLBACK = ['skins/omni-man-24270988.png', 'skins/conquest-24182144.png', 'skins/thragg-24084761.png'];
const POSES = [
  P => { P.rightArm.rotation.set(-2.6, 0, -0.5); P.leftArm.rotation.set(-2.4, 0, 0.7); P.rightLeg.rotation.set(0.3, 0, 0.35); P.leftLeg.rotation.set(-0.25, 0, -0.3); P.head.rotation.set(0.5, 0.3, 0.2); }, // sprawled, arms flung back
  P => { P.rightArm.rotation.set(-0.6, 0, -1.4); P.leftArm.rotation.set(-0.9, 0, 1.2); P.rightLeg.rotation.set(-0.9, 0, 0.15); P.leftLeg.rotation.set(-0.4, 0, -0.2); P.head.rotation.set(-0.6, -0.4, 0); P.body.rotation.x = 0.25; }, // folded, head lolled
  P => { P.rightArm.rotation.set(0.4, 0, -0.25); P.leftArm.rotation.set(-1.8, 0.3, 0.3); P.rightLeg.rotation.set(0.1, 0, 0.6); P.leftLeg.rotation.set(0.5, 0, -0.1); P.head.rotation.set(0.2, 0.9, 0.4); }, // one arm reaching, twisted
];
function bakeBody(pm, matB, matO) {
  pm.root.updateMatrixWorld(true);
  const lists = { b: [], o: [] }, inv = new THREE.Matrix4().copy(pm.root.matrixWorld).invert(), m = new THREE.Matrix4();
  pm.root.traverse(o => { if (!o.isMesh || !o.visible || o.isSprite) return; const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()); g.applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)); (o.material === pm.mats.over ? lists.o : lists.b).push(g); });
  const parts = [...lists.b, ...lists.o], n = parts.reduce((a, g) => a + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let k = 0;
  for (const g of parts) { pos.set(g.attributes.position.array, k * 3); nor.set(g.attributes.normal.array, k * 3); uv.set(g.attributes.uv.array, k * 2); k += g.attributes.position.count; g.dispose(); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const nb = lists.b.reduce((a, g) => a + g.attributes.position.count, 0); geo.addGroup(0, nb, 0); geo.addGroup(nb, n - nb, 1);
  return geo;
}

export function installViltrum(scene, getDim, count = 32) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const A = VILTRUM.arena;
  // The broken moon: a sphere split into drifting pieces, glowing from the crack.
  const moon = new THREE.Group(); moon.position.set(A.x - 120, A.y + 190, A.z - 220); moon.scale.setScalar(1.6); root.add(moon);
  const rockM = new THREE.MeshLambertMaterial({ color: 0x9a7a6a, flatShading: true, fog: false }), hotM = new THREE.MeshBasicMaterial({ color: 0xffa050, fog: false });
  const chunk = (r, x, y, z, rx) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), rockM); m.position.set(x, y, z); m.rotation.set(rx, rx * 2, 0); moon.add(m); return m; };
  const big = chunk(42, 0, 0, 0, 0.3); big.scale.set(1, 0.9, 1);
  const pieces = [chunk(16, 52, 18, 10, 1), chunk(11, 40, -30, -8, 2), chunk(7, 64, -4, 20, 3), chunk(5, 30, 34, 14, 4)];
  const glow = new THREE.Mesh(new THREE.SphereGeometry(30, 12, 8), hotM); glow.position.set(26, 2, 8); glow.scale.set(0.35, 1, 0.6); moon.add(glow);
  // A belt of debris round the sky.
  const DEB = 160, deb = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), rockM, DEB), dd = [];
  for (let i = 0; i < DEB; i++) dd.push({ a: Math.random() * Math.PI * 2, r: 170 + Math.random() * 120, y: 90 + Math.random() * 90, s: 0.8 + Math.random() * 3.5, w: (0.004 + Math.random() * 0.006) * (Math.random() < 0.5 ? 1 : -1), spin: Math.random() * 6 });
  root.add(deb);
  // The dead: built as skins finish loading.
  const groups = [], tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpV = new THREE.Vector3(), tmpS = new THREE.Vector3();
  const bodies = Array.from({ length: count }, (_, i) => ({ a: Math.random() * Math.PI * 2, r: 14 + Math.random() * 80, y: 16 + Math.random() * 55, w: (0.01 + Math.random() * 0.02) * (Math.random() < 0.5 ? 1 : -1), bob: Math.random() * 6, rx: Math.random() * 6, ry: Math.random() * 6, rz: Math.random() * 6, sx: (Math.random() - 0.5) * 0.3, sy: (Math.random() - 0.5) * 0.25, sz: (Math.random() - 0.5) * 0.3, slot: i, s: 1.15 + Math.random() * 0.35 }));
  (async () => {
    const skins = [];
    for (const src of SKINS) { try { skins.push(processSkin(await loadImage(src))); } catch { } }
    if (!skins.length) for (const src of FALLBACK) { try { skins.push(processSkin(await loadImage(src))); } catch { } }
    if (!skins.length) return;
    const combos = []; skins.forEach((sk, si) => POSES.forEach((_, pi) => combos.push([si, pi])));
    const per = combos.map(() => []); bodies.forEach((b, i) => per[i % combos.length].push(b));
    combos.forEach(([si, pi], ci) => {
      if (!per[ci].length) return;
      const sk = skins[si], pm = new PlayerModel(sk.canvas, sk.slim);
      POSES[pi](pm.parts);
      const mats = [new THREE.MeshLambertMaterial({ map: pm.tex, fog: false }), new THREE.MeshLambertMaterial({ map: pm.tex, alphaTest: 0.5, side: THREE.DoubleSide, fog: false })];
      // grey them out a little: they have been up there a long time
      for (const m of mats) m.color.setRGB(0.78, 0.74, 0.74);
      const geo = bakeBody(pm, pm.mats.base, pm.mats.over);
      pm.mats.base.dispose(); pm.mats.over.dispose(); // the texture lives on in our materials
      const im = new THREE.InstancedMesh(geo, mats, per[ci].length); im.frustumCulled = false; root.add(im);
      groups.push({ im, list: per[ci] });
    });
  })();
  let t = 0;
  return {
    root,
    update(dt) {
      const on = getDim() === 'viltrum'; root.visible = on; if (!on) return;
      t += dt;
      moon.rotation.y += dt * 0.004; pieces.forEach((p, i) => { p.position.y += Math.sin(t * 0.1 + i) * dt * 0.3; p.rotation.x += dt * 0.01 * (i + 1); });
      for (let i = 0; i < DEB; i++) {
        const d = dd[i]; d.a += d.w * dt; d.spin += dt * 0.2;
        tmpV.set(A.x + Math.cos(d.a) * d.r, A.y + d.y, A.z + Math.sin(d.a) * d.r); tmpQ.setFromEuler(tmpE.set(d.spin, d.spin * 0.7, 0));
        deb.setMatrixAt(i, tmpM.compose(tmpV, tmpQ, tmpS.setScalar(d.s)));
      }
      deb.instanceMatrix.needsUpdate = true;
      for (const G of groups) {
        G.list.forEach((b, k) => {
          b.a += b.w * dt * 0.15; b.rx += b.sx * dt; b.ry += b.sy * dt; b.rz += b.sz * dt;
          tmpV.set(A.x + Math.cos(b.a) * b.r, A.y + b.y + Math.sin(t * 0.2 + b.bob) * 1.5, A.z + Math.sin(b.a) * b.r);
          tmpQ.setFromEuler(tmpE.set(b.rx, b.ry, b.rz));
          G.im.setMatrixAt(k, tmpM.compose(tmpV, tmpQ, tmpS.setScalar(b.s)));
        });
        G.im.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
