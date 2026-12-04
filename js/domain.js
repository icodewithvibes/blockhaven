// Doom's Domain: the void world DOOM rules from. Floating obsidian islands over nothing at all, a
// causeway to his arena, six pylons that feed him power, and his throne. You get in through a rift
// that tears open at his citadel's throne on Earth (bring 3 Doom Shards, the Golem Heart and the
// Queen's Fang), and you get home through the gate on the arrival island, or the one that opens when he falls.
import * as THREE from '../vendor/three.module.min.js';
import { B } from './blocks.js';
import { hash3 } from './noise.js';

const CS = 16, H = 80;
const ss = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };

export const FLOOR = 35;                          // walking level of the arrival island, causeway and arena
export const ARR = { x: 0, z: 10, r: 10.5 };      // arrival island (you spawn at 0.5, 36, 13.5 facing the arena)
export const MAIN = { x: 0, z: -86, r: 40 };      // the main island; the arena is its flat middle
export const ARENA = 26;
export const THRONE = { x: 0, z: MAIN.z - 19 };   // DOOM's altar sits here on a three-step dais
export const HOME_GATE = { x: 0, y: FLOOR + 1, z: 19 }; // bottom-centre block of the way home (3 wide, 4 tall)
const BRIDGE = { z0: 4, z1: MAIN.z + MAIN.r - 4 };

// The six pylons ring the arena. Each is an obsidian pillar with steps up its outer side; the crystal
// that powers DOOM hovers on top (it's an entity, see bosses.js), so anything that hits mobs can break it.
export function pylonSpots() {
  const out = [];
  for (let k = 0; k < 6; k++) {
    const a = (k * 60 + 30) * Math.PI / 180;
    out.push({ x: Math.round(Math.sin(a) * 22), z: MAIN.z + Math.round(Math.cos(a) * 22), h: 3 + (k % 3), ox: Math.sin(a), oz: Math.cos(a) });
  }
  return out;
}

// ---------- terrain ----------
const ISLET = 52;
function islet(world, cx, cz) {
  const s = world.seed;
  if (hash3(cx, 900, cz, s) > 0.72) return null;
  const x = (cx + 0.2 + hash3(cx, 901, cz, s) * 0.6) * ISLET, z = (cz + 0.2 + hash3(cx, 902, cz, s) * 0.6) * ISLET;
  const r = 3 + hash3(cx, 903, cz, s) * 5;
  if (Math.hypot(x - MAIN.x, z - MAIN.z) < MAIN.r + r + 12 || Math.hypot(x - ARR.x, z - ARR.z) < ARR.r + r + 10) return null;
  if (Math.abs(x) < r + 7 && z < BRIDGE.z0 + 6 && z > BRIDGE.z1 - 6) return null;
  return { x, z, r, y: 20 + Math.floor(hash3(cx, 904, cz, s) * 40), loot: hash3(cx, 905, cz, s) < 0.3, k: hash3(cx, 906, cz, s) };
}
// Top and bottom of the land in a column (or null: open void).
function column(world, x, z) {
  const n = world.n1, n2 = world.n2;
  let r = Math.hypot(x - ARR.x, z - ARR.z), R = ARR.r + n.n2(x / 7, z / 7) * 1.6;
  if (r < R) { const k = 1 - (r / R) ** 2; return { top: FLOOR, bot: Math.round(FLOOR - 3 - k * 13 - Math.abs(n2.n2(x / 5, z / 5)) * 6 * k), isle: 'arr' }; }
  r = Math.hypot(x - MAIN.x, z - MAIN.z); R = MAIN.r + n.n2(x / 11, z / 11) * 4.5;
  if (r < R) {
    const k = 1 - (r / R) ** 2, hill = Math.max(0, Math.round((n.n2(x / 17, z / 17) * 0.5 + 0.5) * 5 * ss(ARENA + 3, ARENA + 10, r) - 1));
    return { top: FLOOR + hill, bot: Math.max(2, Math.round(FLOOR - 4 - Math.pow(k, 0.7) * 24 - Math.abs(n2.n2(x / 4, z / 4)) * 9 * k)), isle: 'main', r };
  }
  const gx = Math.floor(x / ISLET), gz = Math.floor(z / ISLET);
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const o = islet(world, gx + i, gz + j); if (!o) continue;
    const d = Math.hypot(x - o.x, z - o.z), RR = o.r + n.n2(x / 5, z / 5) * 1.2;
    if (d < RR) { const k = 1 - (d / RR) ** 2; return { top: o.y + Math.round(k * 1.5), bot: Math.max(2, Math.round(o.y - 1 - k * o.r * 1.5 - Math.abs(n2.n2(x / 3, z / 3)) * 3 * k)), isle: 'islet' }; }
  }
  return null;
}
export function domainHeight(world, x, z) {
  const c = column(world, x, z);
  if (!c) return Math.abs(x) <= 2 && z <= BRIDGE.z0 && z >= BRIDGE.z1 ? FLOOR : 1;
  return c.top;
}

export function generateDomain(world, cx, cz) {
  const data = new Uint8Array(CS * CS * H), s = world.seed, ox = cx * CS, oz = cz * CS;
  const set = (x, y, z, id) => { if (y >= 1 && y < H) data[(y * CS + z) * CS + x] = id; };
  for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
    const wx = ox + x, wz = oz + z, c = column(world, wx, wz);
    if (!c) continue;
    for (let y = c.bot; y <= c.top; y++) {
      let id = y >= c.top - 1 ? B.OBSIDIAN : B.MOON_ROCK;
      if (id === B.MOON_ROCK) { const r = hash3(wx, y, wz, s); if (r < 0.012) id = B.DOOM_GLASS; else if (r < 0.02) id = B.OBSIDIAN; else if (r < 0.024) id = B.CRYSTAL; }
      set(x, y, z, id);
    }
    // Crystal spikes and glowing shards on the wilds (not the arena or the arrival island).
    if (c.isle !== 'arr' && !(c.isle === 'main' && c.r < ARENA + 2)) {
      const r = hash3(wx, 77, wz, s);
      if (r < 0.006) { const n = 1 + Math.floor(hash3(wx, 78, wz, s) * 3); for (let i = 1; i <= n; i++) set(x, c.top + i, z, B.CRYSTAL); }
      else if (r < 0.01) set(x, c.top + 1, z, B.DOOM_GLASS);
    }
  }
  stampDomain(world, cx, cz, data);
  return data;
}

function stampDomain(world, cx, cz, data) {
  const ox = cx * CS, oz = cz * CS;
  const put = (x, y, z, id) => { x -= ox; z -= oz; if (x < 0 || z < 0 || x >= CS || z >= CS || y < 1 || y >= H) return; data[(y * CS + z) * CS + x] = id; };
  const get = (x, y, z) => { x -= ox; z -= oz; if (x < 0 || z < 0 || x >= CS || z >= CS || y < 0 || y >= H) return 0; return data[(y * CS + z) * CS + x]; };
  const near = (x0, z0, x1, z1) => !(x1 < ox || x0 >= ox + CS || z1 < oz || z0 >= oz + CS);
  const box = (x0, y0, z0, x1, y1, z1, f) => {
    for (let z = Math.max(z0, oz); z <= Math.min(z1, oz + CS - 1); z++) for (let x = Math.max(x0, ox); x <= Math.min(x1, ox + CS - 1); x++) for (let y = y0; y <= y1; y++) {
      const id = typeof f === 'function' ? f(x, y, z) : f; if (id >= 0) put(x, y, z, id);
    }
  };
  const F = FLOOR;

  // --- The causeway from the arrival island to the arena ---
  if (near(-3, BRIDGE.z1, 3, BRIDGE.z0)) {
    box(-3, F - 3, BRIDGE.z1, 3, F + 3, BRIDGE.z0, (x, y, z) => {
      const ax = Math.abs(x), h = y - F;
      if (h === 0) return ax <= 1 ? ((z & 3) === 0 ? B.DOOM_TRIM : B.DOOM_BRICK) : ax === 2 ? B.DOOM_TRIM : -1;
      if (h === -1) return ax <= 1 ? B.OBSIDIAN : ax === 2 && (z & 7) === 0 ? B.OBSIDIAN : -1;
      if (h === -2) return ax === 0 && (z & 7) === 0 ? B.OBSIDIAN : -1;
      if (h === -3) return ax === 0 && (z & 7) === 0 && (z & 15) === 0 ? B.DOOM_GLASS : -1;
      if (ax === 2 && (z & 7) === 4) return h <= 1 ? B.DOOM_STEEL : h === 2 ? B.DOOM_GLASS : -1; // lit posts
      if (h > 0 && h <= 3 && ax <= 2) return 0;
      return -1;
    });
  }

  // --- Arrival island: paving, two braziers and the gate home ---
  const G0 = HOME_GATE;
  if (near(ARR.x - 6, ARR.z - 6, ARR.x + 6, G0.z + 2)) {
    box(ARR.x - 6, F, ARR.z - 6, ARR.x + 6, F, G0.z + 1, (x, y, z) => {
      const d = Math.hypot(x - ARR.x, z - (ARR.z + 3)); if (d > 6.3 || !get(x, F, z)) return -1;
      return d > 5.4 ? B.DOOM_TRIM : (x + z) & 1 ? B.DOOM_BRICK : B.OBSIDIAN;
    });
    for (const sx of [-4, 4]) { box(sx, F + 1, ARR.z + 1, sx, F + 2, ARR.z + 1, B.DOOM_STEEL); put(sx, F + 3, ARR.z + 1, B.DOOM_GLASS); }
    // Gate frame: obsidian pillars, a trim lintel, glowing glass at the corners. The swirl is drawn by DomainRift.
    box(G0.x - 2, F, G0.z, G0.x + 2, F + 6, G0.z, (x, y, z) => {
      const ax = Math.abs(x - G0.x), h = y - F;
      if (h === 0) return B.DOOM_TRIM;
      if (ax <= 1 && h <= 4) return 0;
      if (h === 5) return ax === 2 ? B.DOOM_GLASS : B.DOOM_TRIM;
      if (h === 6) return ax === 0 ? B.DOOM_GLASS : ax === 1 ? B.DOOM_TRIM : -1;
      return B.OBSIDIAN;
    });
    box(G0.x - 2, F + 1, G0.z + 1, G0.x + 2, F + 5, G0.z + 1, (x, y) => (Math.abs(x - G0.x) === 2 ? B.OBSIDIAN : -1));
  }

  // --- The arena: a round, patterned floor with a glowing ring and the portal pit in the middle ---
  const M = MAIN;
  if (near(M.x - ARENA, M.z - ARENA, M.x + ARENA, M.z + ARENA)) {
    box(M.x - ARENA, F, M.z - ARENA, M.x + ARENA, F + 14, M.z + ARENA, (x, y, z) => {
      const dx = x - M.x, dz = z - M.z, r = Math.hypot(dx, dz); if (r > ARENA + 0.5) return -1;
      if (y > F) return 0;
      if (r < 2.5) return 0; // the pit; the exit swirl appears here once DOOM is beaten
      if (r < 3.6) return B.DOOM_TRIM;
      if (Math.abs(r - 12) < 0.55) return (Math.round(Math.atan2(dz, dx) * 12) & 1) ? B.DOOM_GLASS : B.DOOM_TRIM;
      if (r > ARENA - 1.2) return B.DOOM_TRIM;
      const spoke = Math.abs(dx) < 0.6 || Math.abs(dz) < 0.6 || Math.abs(Math.abs(dx) - Math.abs(dz)) < 0.8;
      if (spoke) return B.OBSIDIAN;
      return (Math.floor(r / 3) & 1) ? B.DOOM_BRICK : B.OBSIDIAN;
    });
    box(M.x - 2, F - 1, M.z - 2, M.x + 2, F - 1, M.z + 2, (x, y, z) => (Math.hypot(x - M.x, z - M.z) < 2.5 ? B.OBSIDIAN : -1));
    box(M.x - 3, F - 2, M.z - 3, M.x + 3, F - 2, M.z + 3, B.OBSIDIAN);

    // Pylons.
    for (const p of pylonSpots()) {
      box(p.x - 1, F + 1, p.z - 1, p.x + 1, F + p.h, p.z + 1, (x, y) => (y === F + p.h ? B.DOOM_TRIM : B.OBSIDIAN));
      const ax = Math.abs(p.ox) > Math.abs(p.oz), sg = Math.sign(ax ? p.ox : p.oz); // steps run straight out along one axis so you can climb them
      for (let d = 2; d <= p.h; d++) { const sx = p.x + (ax ? sg * d : 0), sz = p.z + (ax ? 0 : sg * d); box(sx, F + 1, sz, sx, F + p.h - d + 1, sz, B.DOOM_BRICK); }
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(p.x + a, F + p.h, p.z + b, B.DOOM_GLASS);
    }

    // The throne: a three-step dais, a tall steel back with a glowing spine, armrests, and two obelisks.
    const T = THRONE;
    box(T.x - 5, F + 1, T.z - 4, T.x + 5, F + 3, T.z + 4, (x, y, z) => {
      const h = y - F, front = z - T.z; // the dais faces +z, toward the arena's middle
      const need = front >= 4 ? 1 : front >= 3 ? 2 : 3;
      if (h > need) return -1;
      return h === need ? (Math.abs(x - T.x) <= 1 && front >= 1 ? B.WOOL_GREEN : B.DOOM_BRICK) : B.OBSIDIAN;
    });
    put(T.x, F + 4, T.z, B.ALTAR_DOOM);
    box(T.x - 2, F + 4, T.z - 2, T.x + 2, F + 13, T.z - 2, (x, y) => {
      const ax = Math.abs(x - T.x), h = y - F;
      if (h === 13) return ax === 0 ? B.DOOM_GLASS : ax === 1 ? B.DOOM_TRIM : -1;
      if (h === 12) return ax <= 1 ? B.DOOM_TRIM : -1;
      if (ax === 2) return h <= 7 ? B.DOOM_STEEL : -1;
      return ax === 0 && h >= 6 ? B.DOOM_GLASS : B.DOOM_STEEL;
    });
    for (const sx of [-2, 2]) box(T.x + sx, F + 4, T.z - 1, T.x + sx, F + 5, T.z, B.DOOM_STEEL);
    for (const sx of [-7, 7]) {
      box(T.x + sx - 1, F + 1, T.z - 3, T.x + sx + 1, F + 14, T.z - 1, (x, y, z) => {
        const h = y - F, edge = Math.abs(x - (T.x + sx)) === 1 && Math.abs(z - (T.z - 2)) === 1;
        if (h === 14) return edge ? -1 : B.DOOM_GLASS;
        if (h === 13) return B.DOOM_TRIM;
        if (h === 9 && !edge) return B.DOOM_TRIM;
        return B.OBSIDIAN;
      });
      box(T.x + sx, F + 6, T.z, T.x + sx, F + 11, T.z, B.BANNER_DOOM);
    }
  }

  // --- Ruined shrines on some of the far islets, with a chest of loot ---
  const gx0 = Math.floor((ox - 12) / ISLET), gx1 = Math.floor((ox + CS + 12) / ISLET), gz0 = Math.floor((oz - 12) / ISLET), gz1 = Math.floor((oz + CS + 12) / ISLET);
  for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) {
    const o = islet(world, gx, gz); if (!o || !o.loot) continue;
    const x = Math.round(o.x), z = Math.round(o.z), y = o.y + 1;
    if (!near(x - 3, z - 3, x + 3, z + 3)) continue;
    box(x - 2, y, z - 2, x + 2, y, z + 2, (a, b, c) => (Math.abs(a - x) === 2 || Math.abs(c - z) === 2 ? B.DOOM_TRIM : B.DOOM_BRICK));
    for (const [a, c] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { const hh = 1 + Math.floor(hash3(x + a, 5, z + c, world.seed) * 4); box(x + a, y + 1, z + c, x + a, y + hh, z + c, B.OBSIDIAN); if (hh >= 3) put(x + a, y + hh + 1, z + c, B.DOOM_GLASS); }
    put(x, y + 1, z, B.CHEST);
  }
}

// ---------- the rift and the gates ----------
const portalVS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const portalFS = `
  uniform float t; uniform float round; uniform float open; varying vec2 vUv;
  void main(){
    vec2 p = vUv * 2.0 - 1.0; float r = length(p), a = atan(p.y, p.x);
    float d = round > 0.5 ? r : max(abs(p.x), abs(p.y));
    float sw = sin(a * 5.0 + r * 11.0 - t * 3.5) * 0.5 + 0.5;
    float sw2 = sin(a * -3.0 + r * 17.0 + t * 2.3) * 0.5 + 0.5;
    float core = 1.0 - smoothstep(0.0, 0.85, r);
    float edge = smoothstep(1.0, 0.78, d);
    vec3 dark = vec3(0.02, 0.10, 0.04), mid = vec3(0.12, 0.85, 0.30), hot = vec3(0.75, 1.0, 0.80);
    vec3 c = mix(dark, mid, sw * 0.75 + sw2 * 0.25);
    c = mix(c, hot, pow(sw * sw2, 3.0) * 0.8 + core * 0.35);
    c += vec3(0.4, 1.0, 0.5) * smoothstep(0.82, 1.0, d) * edge * 1.4;
    gl_FragColor = vec4(c, edge * open * (0.72 + sw * 0.28));
  }`;
function makeGate(w, h, round) {
  const mat = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, round: { value: round ? 1 : 0 }, open: { value: 0 } }, vertexShader: portalVS, fragmentShader: portalFS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.visible = false; m.renderOrder = 5;
  if (round) m.rotation.x = -Math.PI / 2;
  return m;
}

export class DomainRift {
  // ctx: G(), flags(), scene, fx(), switchDim(dim,pos,o), toast(m), say(m), tone(f,d,type,v), damage(n),
  //      bosses(), countItem(id), takeItem(id,n), mode(), online()
  constructor(scene, ctx) {
    this.ctx = ctx; this.t = 0; this.cool = 0; this.inGate = false; this.wakeCD = 0; this.tipT = 0;
    this.earthGate = makeGate(3, 4, false); this.homeGate = makeGate(3, 4, false); this.exitGate = makeGate(4.8, 4.8, true);
    this.homeGate.position.set(HOME_GATE.x + 0.5, HOME_GATE.y + 2, HOME_GATE.z + 0.5);
    this.exitGate.position.set(MAIN.x + 0.5, FLOOR + 0.35, MAIN.z + 0.5);
    for (const g of [this.earthGate, this.homeGate, this.exitGate]) scene.add(g);
    // Drifting green embers and far-off void stars, only in the Domain.
    const n = 420, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 120; pos[i * 3 + 1] = (Math.random() - 0.5) * 80; pos[i * 3 + 2] = (Math.random() - 0.5) * 120; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.motes = new THREE.Points(g, new THREE.PointsMaterial({ color: 0x5dff86, size: 0.16, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.motes.visible = false; scene.add(this.motes);
    const sn = 900, sp = new Float32Array(sn * 3);
    for (let i = 0; i < sn; i++) { const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u); sp[i * 3] = r * Math.cos(a) * 400; sp[i * 3 + 1] = u * 400; sp[i * 3 + 2] = r * Math.sin(a) * 400; }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xb8ffc8, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
    this.stars.visible = false; scene.add(this.stars);
  }
  get flags() { return this.ctx.flags(); }
  // Where the rift stands on Earth (bottom-centre block of a 3x4 opening facing ±z), if it's open.
  earthRift() { const r = this.flags.rift; return Array.isArray(r) ? { x: r[0], y: r[1], z: r[2] } : null; }

  // Someone used DOOM's throne altar. Returns true if the rift handled it.
  altar(hit) {
    const G = this.ctx.G(), F = this.flags;
    if (G.dim === 'domain') {
      if (F.domainWon) { // something sleeps beneath the throne: wake it (as often as you like)
        const B_ = this.ctx.bosses(); if (!B_.authority) return true;
        if (this.wakeCD > 0) return true; this.wakeCD = 8;
        const msg = B_.summonWyrm(MAIN.x, MAIN.z); if (msg) this.ctx.toast('NYXHAL ' + msg);
        return true;
      }
      this.wake(true); return true;
    }
    if (G.dim !== 'earth' || this.ctx.online()) return false; // online: he still fights you right here
    if (this.earthRift()) { this.ctx.toast('The rift is already open. Step into it!'); return true; }
    if (this.ctx.mode() === 'survival') {
      const shards = this.ctx.countItem(110), heart = this.ctx.countItem(111), fang = this.ctx.countItem(112);
      const miss = [];
      if (heart < 1) miss.push('the Golem Heart (beat the Golem King)');
      if (fang < 1) miss.push("the Queen's Fang (beat the Hive Queen)");
      if (shards < 3) miss.push(`3 Doom Shards (you have ${shards}, they're in treasure chests)`);
      if (miss.length) { this.ctx.toast('The throne hums, but the rift stays shut. It wants ' + miss.join(', ') + '.'); this.ctx.tone(90, 0.5, 'sine', 0.08); return true; }
      this.ctx.takeItem(110, 3);
    }
    // Tear the rift open a few blocks in front of the altar (down the aisle), or right in front of it.
    const w = G.world, clear = (x, y, z) => { for (let dx = -1; dx <= 1; dx++) for (let dy = 0; dy < 4; dy++) if (w.getBlock(x + dx, y + dy, z)) return false; return true; };
    let spot = [hit.x, hit.y - 2, hit.z - 5];
    if (!clear(...spot)) spot = [hit.x, hit.y, hit.z - 2];
    if (!clear(...spot)) spot = [hit.x, hit.y + 1, hit.z];
    F.rift = spot;
    const fx = this.ctx.fx(), cx = spot[0] + 0.5, cy = spot[1] + 2, cz = spot[2] + 0.5;
    this.ctx.vis(['shell', cx, cy, cz, [0.25, 1, 0.4], 9, 1.0, 0.5]); this.ctx.vis(['strike', cx, spot[1], cz, [0.25, 1, 0.4]]);
    fx.burst(cx, cy, cz, [[0.25, 1, 0.4], [0.8, 1, 0.85]], 60, 7, { grav: 0, life: 1.2 });
    this.ctx.shake(0.9); this.ctx.tone(60, 1.4, 'sawtooth', 0.16); this.ctx.tone(220, 1.0, 'sine', 0.06);
    this.ctx.say('DOOM: "So. You carry the heart of my golem and the fang of my queen. Come then. Come to MY domain."');
    setTimeout(() => this.ctx.toast('A rift tore open in the throne hall. Step through it to reach Doom\'s Domain.'), 2500);
    return true;
  }

  enter() {
    const G = this.ctx.G();
    if (!this.ctx.switchDim('domain', new THREE.Vector3(0.5, FLOOR + 1, 13.5), { ground: true, msg: 'Falling through the rift…' })) return;
    G.player.yaw = 0; G.player.pitch = 0; this.cool = 3; this.inGate = true;
    const first = !this.flags.domainSeen; this.flags.domainSeen = true;
    setTimeout(() => {
      this.ctx.toast(first ? "Doom's Domain. Nothing but void below. Cross the causeway to his throne." : "Back in Doom's Domain.");
      if (first) setTimeout(() => this.ctx.say('DOOM: "Welcome to the end of your journey. Mind the edge. The void is hungry."'), 2500);
    }, 1600);
  }
  leave() {
    const G = this.ctx.G(), r = this.earthRift();
    const dest = r ? new THREE.Vector3(r.x + 0.5, r.y, r.z - 2.5) : new THREE.Vector3((G.earthPos || { x: 8 }).x, 70, (G.earthPos || { z: 8 }).z);
    if (!this.ctx.switchDim('earth', dest, { ground: !r, msg: 'Back through the rift…' })) return;
    G.player.yaw = 0; G.player.pitch = 0; this.cool = 3; this.inGate = true;
    setTimeout(() => this.ctx.toast(this.flags.domainWon ? 'Home again, champion.' : 'Back on Earth. The rift stays open behind you.'), 1600);
  }
  wake(fromAltar) {
    const B_ = this.ctx.bosses();
    if (this.wakeCD > 0 || !B_.authority) return;
    for (const b of B_.list.values()) if (b.type === 'doom' && b.deadT < 0) { if (fromAltar) this.ctx.toast('DOOM is already here!'); return; }
    this.wakeCD = 6;
    B_.summonDomain(THRONE.x + 0.5, FLOOR + 6, THRONE.z + 0.5, pylonSpots().map(p => [p.x + 0.5, FLOOR + p.h + 0.6, p.z + 0.5]));
  }
  bossDown(type) {
    const G = this.ctx.G();
    if (G.dim !== 'domain') return;
    if (type === 'wyrm') {
      const first = !this.flags.wyrmWon; this.flags.wyrmWon = true;
      setTimeout(() => { this.ctx.toast(first ? '★ NYXHAL, THE VOID WYRM, is slain! Take its scale: you are the champion of the void. ★' : 'NYXHAL falls again. The void will remember you.'); this.ctx.tone(523, 1.0, 'sine', 0.07); }, 3500);
      return;
    }
    if (type !== 'doom') return;
    this.flags.domainWon = true;
    setTimeout(() => { this.ctx.toast('The portal in the middle of the arena is open. Step in to go home.'); this.ctx.tone(330, 0.8, 'sine', 0.06); }, 5000);
    setTimeout(() => this.ctx.toast('...but something stirs in the void beneath his throne. Use the throne again, if you dare.'), 11000);
  }

  update(dt) {
    const G = this.ctx.G(); if (!G || !G.world) return;
    this.t += dt; this.cool -= dt; this.wakeCD -= dt;
    const dim = G.dim, F = this.flags, r = this.earthRift();
    // Gate visuals.
    const showEarth = dim === 'earth' && !!r, inDom = dim === 'domain';
    this.earthGate.visible = showEarth; this.homeGate.visible = inDom; this.exitGate.visible = inDom && !!F.domainWon;
    if (showEarth) this.earthGate.position.set(r.x + 0.5, r.y + 2, r.z + 0.5);
    for (const g of [this.earthGate, this.homeGate, this.exitGate]) if (g.visible) { const u = g.material.uniforms; u.t.value = this.t; u.open.value = Math.min(1, u.open.value + dt * 0.8); } else g.material.uniforms.open.value = 0;
    this.motes.visible = this.stars.visible = inDom;
    const cam = this.ctx.camera();
    if (inDom && cam) {
      this.stars.position.copy(cam.position);
      const a = this.motes.geometry.attributes.position, arr = a.array, c = cam.position;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] += dt * (0.4 + (i % 7) * 0.08); arr[i] += Math.sin(this.t * 0.5 + i) * dt * 0.3;
        for (let k = 0; k < 3; k++) { const cc = k === 0 ? c.x : k === 1 ? c.y : c.z, half = k === 1 ? 40 : 60; let v = arr[i + k]; if (v - cc > half) v -= half * 2; else if (v - cc < -half) v += half * 2; arr[i + k] = v; }
      }
      a.needsUpdate = true;
    }
    if (G.state !== 'playing') return;
    const p = G.player.pos, fx = this.ctx.fx();
    // Sparks around open gates.
    for (const g of [this.earthGate, this.homeGate, this.exitGate]) if (g.visible && Math.random() < dt * 14 && g.position.distanceTo(p) < 40) {
      const q = g.position, round = g === this.exitGate;
      fx.emit({ x: q.x + (Math.random() - 0.5) * 3, y: q.y + (round ? 0 : (Math.random() - 0.5) * 4), z: q.z + (round ? (Math.random() - 0.5) * 3 : (Math.random() - 0.5) * 0.4), vx: 0, vy: round ? 2.5 : 0.6, vz: 0, life: 0.9, color: [0.3, 1, 0.45], grav: 0, drag: 0.5, glow: true, size: 0.12 });
    }
    // Stepping through a gate.
    let inside = false;
    const inRect = (cx, y0, cz) => Math.abs(p.x - cx) < 1.45 && Math.abs(p.z - cz) < 0.75 && p.y > y0 - 0.6 && p.y < y0 + 3.6;
    if (showEarth && inRect(r.x + 0.5, r.y, r.z + 0.5)) inside = 'enter';
    if (inDom && inRect(HOME_GATE.x + 0.5, HOME_GATE.y, HOME_GATE.z + 0.5)) inside = 'leave';
    if (inDom && F.domainWon && Math.hypot(p.x - (MAIN.x + 0.5), p.z - (MAIN.z + 0.5)) < 2.3 && p.y < FLOOR + 0.6) inside = 'leave';
    if (inside && !this.inGate && this.cool <= 0) { this.ctx.tone(120, 0.9, 'sine', 0.1); this.ctx.tone(480, 0.6, 'triangle', 0.04); inside === 'enter' ? this.enter() : this.leave(); return; }
    this.inGate = !!inside;
    if (!inDom) return;
    // The void: fall off and it throws you back to the arrival island (and it hurts).
    if (p.y < 4) {
      p.set(0.5, FLOOR + 1.2, 13.5); G.player.vel.set(0, 0, 0); G.player.maxFallY = null;
      this.ctx.damage(6); this.ctx.vis(['shell', 0.5, FLOOR + 2, 13.5, [0.25, 1, 0.4], 3, 0.5, 0.5]); this.ctx.tone(80, 0.6, 'sawtooth', 0.1);
      this.ctx.toast('The void spat you back out.'); return;
    }
    // Walk into the arena and DOOM comes down from his throne.
    if (!F.domainWon && Math.hypot(p.x - MAIN.x, p.z - MAIN.z) < ARENA + 3 && p.y > FLOOR - 3) this.wake(false);
    else if (!F.domainWon && (this.tipT -= dt) <= 0 && Math.hypot(p.x - MAIN.x, p.z - MAIN.z) < ARENA + 20) { this.tipT = 1e9; this.ctx.toast('His six pylons feed him power. Smash the floating crystals to break his shield!'); }
  }
}
