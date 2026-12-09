// Speed Force: the speedsters' lightning, trail, after-images, limb smear and momentum physics.
// The shared reference for all of this (colours, the bolt maths, trail fade curves, run timing, physics numbers)
// is docs/speedsters.md: change a number here, change it there.
//
// Everything is drawn into ONE pooled mesh per runner: a fixed buffer of camera-facing quads that is refilled every
// frame (no geometry is created per frame, no per-frame allocations). Each lightning segment is two quads sharing
// a Gaussian glow texture across their width: a narrow white-hot core and a wide halo in the hero's colour.
// Bolt shapes come from midpoint displacement with seeded randomness, re-rolled a set number of times per second
// (the flicker rate), so a bolt holds its shape for a moment and then "re-strikes", as real lightning does.
import * as THREE from '../vendor/three.module.min.js';

// ---------- Per-speedster look ----------
// bolt: main colour, hot: core colour, alt: the darker second tone some strokes take.
// streams: lightning strands in the trail; life: seconds a trail point lasts; rate: re-strikes per second;
// jag: bolt roughness (fraction of length); branch: chance a stroke forks; crawl: body bolts per second at full
// speed; ghost: metres between after-images; ghostCol: their tint; smear: limb motion-blur strength;
// streaks: plain speed-line strands (Quicksilver's silver blur); w: core width in metres.
// tint: a third lightning colour mixed in (CW lightning is never one flat colour: gold bolts with orange-red and
// white-hot flecks for Barry, red with orange for Thawne, blue with violet for Zoom); suit: the colour of the
// suit's own motion-blur streaks, which smear off the body in a different colour from the lightning.
export const SPEEDSTERS = {
  flash:        { tint: [1, 0.22, 0.04], suit: [0.95, 0.05, 0.04], bolt: [1, 0.68, 0.1], hot: [1, 0.96, 0.75], alt: [1, 0.42, 0.04], streams: 3, life: 0.5, rate: 22, jag: 0.17, branch: 0.3, crawl: 40, ghost: 1.1, ghostCol: [1, 0.7, 0.2], smear: 1, streaks: 0, w: 0.085 },
  kidflash:     { tint: [1, 0.35, 0.06], suit: [0.95, 0.12, 0.05], bolt: [1, 0.86, 0.2], hot: [1, 1, 0.85], alt: [1, 0.6, 0.12], streams: 3, life: 0.45, rate: 24, jag: 0.16, branch: 0.28, crawl: 36, ghost: 1.1, ghostCol: [1, 0.85, 0.3], smear: 1, streaks: 0, w: 0.08 },
  reverseflash: { tint: [1, 0.55, 0.08], suit: [1, 0.82, 0.08], bolt: [1, 0.1, 0.04], hot: [1, 0.62, 0.5], alt: [0.55, 0, 0.02], streams: 3, life: 0.5, rate: 30, jag: 0.24, branch: 0.4, crawl: 50, ghost: 1.0, ghostCol: [1, 0.15, 0.08], smear: 1, streaks: 0, w: 0.085 },
  zoom:         { tint: [0.55, 0.3, 1], suit: [0.12, 0.16, 0.45], bolt: [0.2, 0.5, 1], hot: [0.8, 0.92, 1], alt: [0.05, 0.12, 0.6], streams: 3, life: 0.55, rate: 18, jag: 0.22, branch: 0.35, crawl: 44, ghost: 1.1, ghostCol: [0.2, 0.4, 1], smear: 1, streaks: 0, w: 0.09 },
  savitar:      { tint: [0.95, 0.98, 1], suit: [0.62, 0.68, 0.8], bolt: [0.55, 0.8, 1], hot: [1, 1, 1], alt: [0.25, 0.45, 1], streams: 4, life: 0.6, rate: 20, jag: 0.2, branch: 0.4, crawl: 46, ghost: 1.2, ghostCol: [0.6, 0.8, 1], smear: 0.8, streaks: 0, w: 0.1 },
  godspeed:     { tint: [1, 0.86, 0.45], suit: [0.95, 0.85, 0.55], bolt: [0.92, 0.94, 1], hot: [1, 1, 1], alt: [0.7, 0.76, 0.9], streams: 3, life: 0.5, rate: 26, jag: 0.18, branch: 0.3, crawl: 40, ghost: 1.6, ghostCol: [0.9, 0.92, 1], smear: 1, streaks: 0, w: 0.085 },
  // Quicksilver has no lightning on screen: a silver-blue blur, dense after-images and long streak lines.
  quicksilver:  { tint: [0.8, 0.9, 1], suit: [0.35, 0.5, 0.95], bolt: [0.75, 0.85, 1], hot: [1, 1, 1], alt: [0.55, 0.62, 0.78], streams: 0, life: 0.4, rate: 30, jag: 0.1, branch: 0, crawl: 0, ghost: 0.8, ghostCol: [0.6, 0.7, 0.9], smear: 1.4, streaks: 6, w: 0.03 },
};
export function speedsterStyle(kind) {
  const id = kind && kind.length > 6 ? kind.slice(6) : 'flash'; // 'speed' or 'speed:<hero>'
  return SPEEDSTERS[id] || SPEEDSTERS[id === 'speedster' ? 'flash' : ''] || SPEEDSTERS.flash;
}

// ---------- Seeded random (mulberry32): same seed, same bolt ----------
let RS = 1;
const seed = s => { RS = s | 0; };
const rand = () => { RS = (RS + 0x6D2B79F5) | 0; let t = Math.imul(RS ^ (RS >>> 15), 1 | RS); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const srnd = () => rand() * 2 - 1;
const hash = (a, b, c) => (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2246822519)) | 0;

// ---------- Glow texture: a Gaussian across the strip's width ----------
let GLOW = null;
function glowTex() {
  if (GLOW) return GLOW;
  const N = 64, d = new Uint8Array(N * 4);
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N * 2 - 1; // -1..1 across the strip
    const I = Math.min(1, 0.8 * Math.exp(-(u * u) / 0.08) + 0.35 * Math.exp(-(u * u) / 0.5)) * (1 - u * u);
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = Math.round(I * 255);
  }
  GLOW = new THREE.DataTexture(d, N, 1, THREE.RGBAFormat); GLOW.magFilter = GLOW.minFilter = THREE.LinearFilter; GLOW.needsUpdate = true;
  return GLOW;
}

// ---------- The quad batch ----------
const MAXQ = 3600;
class Batch {
  constructor(scene) {
    this.scene = scene; this.n = 0; this.cam = new THREE.Vector3(0, 1e4, 0);
    const pos = this.pos = new Float32Array(MAXQ * 12), col = this.col = new Float32Array(MAXQ * 12), uv = new Float32Array(MAXQ * 8), idx = new Uint32Array(MAXQ * 6);
    for (let q = 0; q < MAXQ; q++) {
      uv.set([0, 0, 1, 0, 1, 1, 0, 1], q * 8);
      const b = q * 4; idx.set([b, b + 1, b + 2, b, b + 2, b + 3], q * 6);
    }
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setDrawRange(0, 0);
    // Glow is in the texture's alpha; additive blending turns colour x alpha into light.
    const m = new THREE.MeshBasicMaterial({ map: glowTex(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
    this.mesh.onBeforeRender = (r, s, cam) => { this.cam.setFromMatrixPosition(cam.matrixWorld); }; // billboard toward last frame's camera
    scene.add(this.mesh);
  }
  begin() { this.n = 0; }
  // One camera-facing strip from a to b, width w, colour (r,g,b) already scaled by intensity.
  quad(ax, ay, az, bx, by, bz, w, r, g, b) {
    if (this.n >= MAXQ || (r + g + b) < 0.01) return;
    let dx = bx - ax, dy = by - ay, dz = bz - az;
    const L = Math.hypot(dx, dy, dz); if (L < 1e-4) return;
    dx /= L; dy /= L; dz /= L;
    const vx = this.cam.x - (ax + bx) * 0.5, vy = this.cam.y - (ay + by) * 0.5, vz = this.cam.z - (az + bz) * 0.5;
    let sx = dy * vz - dz * vy, sy = dz * vx - dx * vz, sz = dx * vy - dy * vx;
    const sl = Math.hypot(sx, sy, sz); if (sl < 1e-6) return;
    const h = w * 0.5 / sl; sx *= h; sy *= h; sz *= h;
    const e = w * 0.25; ax -= dx * e; ay -= dy * e; az -= dz * e; bx += dx * e; by += dy * e; bz += dz * e; // overlap the joints
    const P = this.pos, C = this.col, o = this.n * 12;
    P[o] = ax - sx; P[o + 1] = ay - sy; P[o + 2] = az - sz;
    P[o + 3] = ax + sx; P[o + 4] = ay + sy; P[o + 5] = az + sz;
    P[o + 6] = bx + sx; P[o + 7] = by + sy; P[o + 8] = bz + sz;
    P[o + 9] = bx - sx; P[o + 10] = by - sy; P[o + 11] = bz - sz;
    for (let k = 0; k < 12; k += 3) { C[o + k] = r; C[o + k + 1] = g; C[o + k + 2] = b; }
    this.n++;
  }
  // A lightning segment: white-hot core plus a halo three and a half times as wide in the bolt colour.
  seg(ax, ay, az, bx, by, bz, w, c, hot, I) {
    this.quad(ax, ay, az, bx, by, bz, w * 4.5, c[0] * I * 0.6, c[1] * I * 0.6, c[2] * I * 0.6);
    this.quad(ax, ay, az, bx, by, bz, w, hot[0] * I, hot[1] * I, hot[2] * I);
  }
  end() {
    const g = this.geo, n = this.n;
    g.setDrawRange(0, n * 6);
    for (const a of [g.attributes.position, g.attributes.color]) {
      if (a.clearUpdateRanges) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n * 12)); }
      a.needsUpdate = true;
    }
    this.mesh.visible = n > 0;
  }
  dispose() { this.scene.remove(this.mesh); this.geo.dispose(); this.mesh.material.dispose(); }
}

// ---------- Midpoint displacement ----------
// Fills out[] with 2^levels + 1 points from a to b. Each pass moves every new midpoint sideways (perpendicular
// to the bolt) by rough x (its segment's length) x a random -1..1; rough shrinks by `decay` per level, so big
// kinks are rare and small ones common (a fractal, like real lightning).
const PTS = [new Float32Array(33 * 3), new Float32Array(33 * 3), new Float32Array(33 * 3)];
function mpd(out, ax, ay, az, bx, by, bz, levels, rough, decay = 0.62) {
  const n = 1 << levels;
  out[0] = ax; out[1] = ay; out[2] = az; out[n * 3] = bx; out[n * 3 + 1] = by; out[n * 3 + 2] = bz;
  let dx = bx - ax, dy = by - ay, dz = bz - az; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
  // Two axes perpendicular to the bolt.
  let ux = dy * 0 - dz * 1, uy = dz * 0 - dx * 0, uz = dx * 1 - dy * 0; // d x (0,1,0)
  if (ux * ux + uz * uz < 0.01) { ux = 0; uy = dz; uz = -dy; }
  const ul = Math.hypot(ux, uy, uz); ux /= ul; uy /= ul; uz /= ul;
  const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux;
  for (let step = n; step > 1; step >>= 1) {
    const half = step >> 1, len = L * step / n;
    for (let i = half; i < n; i += step) {
      const a = (i - half) * 3, b = (i + half) * 3, o = i * 3, p = srnd() * rough * len, q = srnd() * rough * len;
      out[o] = (out[a] + out[b]) * 0.5 + ux * p + vx * q;
      out[o + 1] = (out[a + 1] + out[b + 1]) * 0.5 + uy * p + vy * q;
      out[o + 2] = (out[a + 2] + out[b + 2]) * 0.5 + uz * p + vz * q;
    }
    rough *= decay * 2; // per-level roughness: displacement is already relative to the (halving) length
    if (rough > 0.5) rough = 0.5;
  }
  return n + 1;
}

// Draw a bolt a->b, forking: at each interior point, with probability pb x (1 - t), a branch leaves at 20-50
// degrees off the bolt, a quarter to a half the remaining length, dimmer and thinner (L-system style, two deep).
function bolt(B, ax, ay, az, bx, by, bz, levels, rough, w, c, hot, I, pb, depth = 0, taper = true) {
  const P = PTS[depth], n = mpd(P, ax, ay, az, bx, by, bz, levels, rough);
  for (let i = 0; i < n - 1; i++) {
    const o = i * 3, t = i / (n - 1), ww = taper ? w * (1 - 0.55 * t) : w;
    B.seg(P[o], P[o + 1], P[o + 2], P[o + 3], P[o + 4], P[o + 5], ww, c, hot, I);
    if (depth < 2 && i > 0 && rand() < pb * (1 - t)) {
      // Branch direction: the bolt's direction tipped 20-50 degrees towards a random side, a little downward.
      const rem = Math.hypot(bx - P[o], by - P[o + 1], bz - P[o + 2]), bl = rem * (0.25 + rand() * 0.3);
      let dx = P[o + 3] - P[o], dy = P[o + 4] - P[o + 1], dz = P[o + 5] - P[o + 2]; const dl = Math.hypot(dx, dy, dz) || 1;
      const ang = 0.35 + rand() * 0.52, s = Math.tan(ang);
      dx = dx / dl + srnd() * s; dy = dy / dl + srnd() * s - 0.15; dz = dz / dl + srnd() * s;
      const k = bl / (Math.hypot(dx, dy, dz) || 1);
      bolt(B, P[o], P[o + 1], P[o + 2], P[o] + dx * k, P[o + 1] + dy * k, P[o + 2] + dz * k, Math.max(1, levels - 2), rough, w * 0.6, c, hot, I * 0.6, pb * 0.5, depth + 1);
    }
  }
}

// ---------- Body anchors (world positions read from the player model each frame) ----------
// 0 head top, 1 head, 2 neck, 3 chest, 4 hips, 5-7 right shoulder/elbow/hand, 8-10 left, 11-13 right hip/knee/foot, 14-16 left.
const NA = 17;
const CHAINS = [[5, 6, 7], [8, 9, 10], [11, 12, 13], [14, 15, 16], [0, 1, 2, 3, 4], [7, 3, 10], [13, 4, 16], [5, 2, 8], [7, 4], [10, 4], [2, 6], [3, 12], [3, 15]];
const TMP = new THREE.Vector3(), LIMBS = ['rightArm', 'leftArm', 'rightLeg', 'leftLeg'];
function put(A, i, obj, x, y, z) { TMP.set(x, y, z); obj.localToWorld(TMP); A[i * 3] = TMP.x; A[i * 3 + 1] = TMP.y; A[i * 3 + 2] = TMP.z; }
function readAnchors(model, A) {
  const P = model.parts; if (!P || !P.rightArm) return false;
  model.root.updateMatrixWorld(true);
  put(A, 0, P.head, 0, 8, 0); put(A, 1, P.head, 0, 4, 0); put(A, 2, P.body, 0, -1, 0); put(A, 3, P.body, 0, -5, 1); put(A, 4, P.body, 0, -11, 0);
  for (let j = 0; j < 4; j++) {
    const part = P[LIMBS[j]], lo = part.userData.lower, i = 5 + j * 3;
    put(A, i, part, 0, 0, 0);
    if (lo) { put(A, i + 1, lo, 0, 0, 0); put(A, i + 2, lo, 0, -6, 0); } else { put(A, i + 1, part, 0, -5, 0); put(A, i + 2, part, 0, -10, 0); }
  }
  return true;
}
// A point a fraction u along an anchor chain, into o.
function chainPt(A, ch, u, o) {
  const f = Math.max(0, Math.min(ch.length - 1, u * (ch.length - 1))), i0 = Math.min(ch.length - 2, f | 0), t = f - i0, a = ch[i0] * 3, z = ch[i0 + 1] * 3;
  o[0] = A[a] + (A[z] - A[a]) * t; o[1] = A[a + 1] + (A[z + 1] - A[a + 1]) * t; o[2] = A[a + 2] + (A[z + 2] - A[a + 2]) * t;
}
const QP = new Float32Array(3);

// ---------- The runner's effects ----------
const NS = 200, SPACING = 0.35;   // trail samples: one every 35 cm of path
const SMEAR_IDS = [7, 10, 13, 16], SUIT_IDS = [0, 2, 5, 8, 7, 10, 11, 14];
const NGHOST = 28, GHOST_LIFE = 0.5;
const NCRAWL = 40, NSTREAK = 24, NSMEAR = 6;
export class SpeedForce {
  constructor(scene, fx, after, opts = {}) {
    this.fx = fx; this.after = after; this.opts = opts; this.B = new Batch(scene);
    // Trail samples (ring buffer): position, time laid down, running id, side vector.
    this.sx = new Float32Array(NS); this.sy = new Float32Array(NS); this.sz = new Float32Array(NS); this.st = new Float32Array(NS);
    this.snx = new Float32Array(NS); this.snz = new Float32Array(NS); this.sid = new Int32Array(NS); this.sair = new Uint8Array(NS); this.air = false;
    this.head = 0; this.count = 0; this.nextId = 1; this.lx = 0; this.ly = 0; this.lz = 0; this.has = false;
    this.clock = 0; this.real = 0; this.A = new Float32Array(NA * 3); this.anchorsOk = false;
    this.crawl = []; for (let i = 0; i < NCRAWL; i++) this.crawl.push({ life: 0, max: 1, chain: 0, u0: 0, u1: 1, seed: 0, arc: 0, ox: 0, oy: 0, oz: 0, alt: false });
    this.streak = []; for (let i = 0; i < NSTREAK; i++) this.streak.push({ life: 0, max: 1, x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, len: 1 });
    this.smear = new Float32Array(NSMEAR * 4 * 3); this.smearN = 0; // last frames' hand and foot positions
    this.crawlAcc = 0; this.ghostD = 0; this.stepD = 0; this.sp = 0; this.acc = 0; this.k = 0; this.stage = 0; this.lastPos = null;
    this.epoch = -1; this.crackT = 0;
    if (after) after.n = Math.max(after.n, 28); // enough copies for a smooth line of after-images at full speed
    this.ghosts = []; this.gi = 0; for (let i = 0; i < NGHOST; i++) this.ghosts.push({ A: new Float32Array(NA * 3), age: 9, seed: 0 });
  }
  dispose() { this.B.dispose(); }

  // kind: 'speed' / 'speed:<hero>' while Speed Force is on, otherwise null (what's left fades out).
  update(dt, kind, pos, speed, color, model, height = 1.8) {
    const on = !!kind && kind.startsWith('speed');
    if (on) this.style = speedsterStyle(kind);
    const S = this.style || SPEEDSTERS.flash, fx = this.fx;
    const ws = Math.max(0.05, fx.worldScale ?? 1); // Flash Time: what we leave behind hangs in the slowed world
    this.real += dt; this.clock += dt * Math.pow(ws, 0.6);
    const flick = this.real * (0.3 + 0.7 * ws) * S.rate; // re-strikes slow down in slowed time too
    const ep = Math.floor(flick), newEp = ep !== this.epoch; this.epoch = ep;

    // Speed and acceleration from the actual motion (works the same for remote players).
    const sp = on ? speed : 0;
    const prev = this.sp; this.sp += (sp - this.sp) * Math.min(1, dt * 12);
    this.acc += ((this.sp - prev) / Math.max(dt, 1e-3) - this.acc) * Math.min(1, dt * 8);
    const k = this.k = on ? Math.max(0, Math.min(1, (this.sp - 7) / 28)) : 0; // 0 at a jog, 1 at 35 m/s
    const fast = on && speed > 7;

    // Lay trail samples along the real path, every SPACING metres (interpolating at high speed).
    if (fast) {
      if (!this.has || Math.hypot(pos.x - this.lx, pos.y - this.ly, pos.z - this.lz) > 12) { this.lx = pos.x; this.ly = pos.y; this.lz = pos.z; this.has = true; this.push(pos.x, pos.y, pos.z, 0, 0); }
      let dx = pos.x - this.lx, dy = pos.y - this.ly, dz = pos.z - this.lz, d = Math.hypot(dx, dy, dz);
      const SPC = Math.max(SPACING, speed / 70); // wider spacing at space speeds so the trail still spans a good length
      if (d >= SPC) {
        const hl = Math.hypot(dx, dz) || 1, nx = -dz / hl, nz = dx / hl, steps = Math.min(40, Math.floor(d / SPC));
        for (let i = 1; i <= steps; i++) { const t = i * SPC / d; this.push(this.lx + dx * t, this.ly + dy * t, this.lz + dz * t, nx, nz); }
        const t = steps * SPC / d; this.lx += dx * t; this.ly += dy * t; this.lz += dz * t;
      }
    } else this.has = false;
    // Drop samples older than the trail's life.
    while (this.count && this.clock - this.st[(this.head - this.count + NS) % NS] > S.life) this.count--;

    this.anchorsOk = !!(on && model && readAnchors(model, this.A));
    this.air = on && !!model && model.anim && model.anim.lastPose === 'airrun'; // running on air: lay a lightning road
    const B = this.B; B.begin();
    if (S.streams) this.drawTrail(B, S, height, newEp);
    if (S.streaks) this.drawStreaks(B, S, height);
    if (S.streams) this.drawRoad(B, S, pos, newEp);
    if (on) this.suitStreaks(B, S, pos, k);
    this.ghostBolts(B, S, dt);
    if (on && this.anchorsOk) {
      this.bodyBolts(B, S, dt, k, newEp);
      if (this.crackT > 0) { this.crackT -= dt; const A = this.A; seed(hash(this.epoch, 99, 5)); for (let i = 0; i < 6; i++) { const a = [3, 4, 2, 7, 10, 13][i] * 3, L = 1.2 + rand() * 1.2; bolt(B, A[a], A[a + 1], A[a + 2], A[a] + srnd() * L, A[a + 1] + srnd() * L * 0.7, A[a + 2] + srnd() * L, 3, S.jag * 1.4, S.w, S.bolt, S.hot, 1.3, S.branch, 1); } }
      this.limbSmear(B, S, k);
    } else this.smearN = 0;
    this.speedLines(B, S, dt, pos, k, on);
    B.end();

    if (!on) { this.stage = 0; return; }
    this.groundFx(dt, S, pos, speed, k, color);
    // After-images every few metres of path at speed.
    this.ghostD += speed * dt;
    if (model && this.after && speed > 12 && this.ghostD > S.ghost) {
      this.ghostD = 0; this.after.spawn(model, S.ghostCol, GHOST_LIFE, 0.3);
      if (this.anchorsOk && S.crawl) { const g = this.ghosts[this.gi]; this.gi = (this.gi + 1) % NGHOST; g.A.set(this.A); g.age = 0; g.seed = (Math.random() * 1e9) | 0; }
    }
    // Local player: the view widens with speed, and breaking 30 m/s cracks the air.
    if (this.opts.local && this.opts.fovKick && k > 0) this.opts.fovKick(16 * k * k);
    const stage = this.sp > 46 ? 2 : this.sp > 30 ? 1 : 0;
    if (stage > this.stage) {
      this.crackT = 0.12 * stage; // breaking 30 m/s: a crack of lightning bursts off the body (no shock rings: that's the fliers' sonic boom)
      if (this.opts.local && this.opts.shake) this.opts.shake(0.1);
    }
    if (this.sp < 24) this.stage = 0; else this.stage = Math.max(this.stage, stage);
  }

  push(x, y, z, nx, nz) {
    const i = this.head; this.sair[i] = this.air ? 1 : 0; this.sx[i] = x; this.sy[i] = y; this.sz[i] = z; this.st[i] = this.clock; this.snx[i] = nx; this.snz[i] = nz; this.sid[i] = this.nextId++;
    this.head = (i + 1) % NS; this.count = Math.min(NS, this.count + 1);
  }

  // The lightning trail: S.streams strands that follow the path the runner actually took. Each strand weaves
  // around the path with a smooth wave fixed in the world (keyed to the sample's id, so it doesn't swim), jags at
  // every sample (re-rolled each flicker), spreads wider and dims as it ages: I = (1 - age)^1.7. Strands break into
  // strokes of 3-8 samples that flicker on and off on their own; some strokes fork, some arc down to the ground.
  drawTrail(B, S, height, newEp) {
    const n = this.count; if (n < 2) return;
    const A = this.A, has = this.anchorsOk;
    for (let s = 0; s < S.streams; s++) {
      seed(hash(s, 977, this.nextId >> 12)); // stable per strand
      const ph = rand() * 6.28, ph2 = rand() * 6.28, h0 = 0.18 + 0.7 * (s + rand() * 0.6) / S.streams, amp = 0.25 + rand() * 0.45, alt = s === S.streams - 1;
      const c = alt ? S.alt : s === 1 && S.streams > 2 ? S.tint : S.bolt;
      let px = 0, py = 0, pz = 0, have = false, stroke = -1, strokeOn = true, strokeI = 1;
      for (let j = 0; j < n; j++) {
        const i = (this.head - 1 - j + NS) % NS, id = this.sid[i];
        const age = Math.min(1, (this.clock - this.st[i]) / S.life);
        // Strokes: runs of samples that flicker together.
        const sk = Math.floor(id / (3 + (s * 2 + 3) % 6));
        if (sk !== stroke) { stroke = sk; seed(hash(sk, s, this.epoch)); strokeOn = rand() > 0.18 + age * 0.25; strokeI = 0.55 + rand() * 0.6; }
        seed(hash(id, s * 31 + 7, this.epoch));
        const wave = Math.sin(id * 0.31 + ph) * 0.65 + Math.sin(id * 0.83 + ph2) * 0.35, spread = 1 + age * 1.6;
        const conv = Math.min(1, j / 4); // the first metre converges onto the body
        const off = amp * wave * spread * conv, jag = S.jag * (0.6 + age);
        let x = this.sx[i] + this.snx[i] * off + srnd() * jag, y = this.sy[i] + height * h0 + age * 0.35 + Math.sin(id * 0.57 + ph) * 0.12 + srnd() * jag, z = this.sz[i] + this.snz[i] * off + srnd() * jag;
        if (j === 0 && has) { const a = (s % 3 === 0 ? 4 : s % 3 === 1 ? 3 : 2) * 3; x = A[a]; y = A[a + 1]; z = A[a + 2]; } // strands start on the runner
        if (have && strokeOn) {
          const I = Math.pow(1 - age, 1.7) * strokeI * (j < 3 ? 1.3 : 1), w = S.w * (1.15 - age * 0.6);
          // One extra jagged midpoint per sample gap.
          const mx = (px + x) * 0.5 + srnd() * jag * 0.7, my = (py + y) * 0.5 + srnd() * jag * 0.7, mz = (pz + z) * 0.5 + srnd() * jag * 0.7;
          B.seg(px, py, pz, mx, my, mz, w, c, S.hot, I); B.seg(mx, my, mz, x, y, z, w, c, S.hot, I);
          // Forks off the stroke; now and then one strikes the ground.
          if (rand() < S.branch * 0.22 && I > 0.15) {
            const toGround = rand() < 0.3, bl = 0.7 + rand() * 1.4;
            const ex = x + this.snx[i] * srnd() * bl, ey = toGround ? this.sy[i] + 0.02 : y + srnd() * bl * 0.6, ez = z + this.snz[i] * srnd() * bl;
            bolt(B, x, y, z, ex, ey, ez, 2, S.jag * 1.2, w * 0.6, c, S.hot, I * 0.7, S.branch * 0.6, 1);
            if (toGround && newEp && age < 0.5 && rand() < 0.5) this.fx.emit({ x: ex, y: ey + 0.05, z: ez, vx: srnd() * 1.5, vy: 1 + rand() * 2, vz: srnd() * 1.5, life: 0.3, color: S.hot, grav: 9, drag: 1, glow: true });
          }
        }
        px = x; py = y; pz = z; have = true;
      }
    }
  }

  // Running on air (and in space): a road of lightning under the feet that the runner lays down and leaves behind.
  // Two jagged rails 0.45 m either side of the path at foot height, a spine down the middle, zig-zag rungs every
  // few samples, and a short pad reaching ahead of the feet. Only under samples laid while in the air, fading
  // with the trail: I = (1 - age)^1.4.
  drawRoad(B, S, pos, newEp) {
    const n = this.count; if (n < 2) return;
    const W = 0.45, lift = 0.04;
    for (let r = 0; r < 3; r++) {
      const off = (r - 1) * W, c = r === 1 ? S.hot : r === 0 ? S.bolt : S.tint, wm = r === 1 ? 0.55 : 0.8;
      let px = 0, py = 0, pz = 0, have = false;
      for (let j = 0; j < n; j++) {
        const i = (this.head - 1 - j + NS) % NS;
        if (!this.sair[i]) { have = false; continue; }
        const age = Math.min(1, (this.clock - this.st[i]) / S.life), I = Math.pow(1 - age, 1.4) * 1.1;
        seed(hash(this.sid[i], r * 13 + 5, this.epoch));
        const x = this.sx[i] + this.snx[i] * off + srnd() * 0.07, y = this.sy[i] + lift + srnd() * 0.04, z = this.sz[i] + this.snz[i] * off + srnd() * 0.07;
        if (have) B.seg(px, py, pz, x, y, z, S.w * wm, c, S.hot, I);
        // Rungs: a zig-zag across the road every third sample.
        if (r === 0 && this.sid[i] % 3 === 0) {
          const x2 = this.sx[i] - this.snx[i] * W, z2 = this.sz[i] - this.snz[i] * W;
          bolt(B, x, y, z, x2 + srnd() * 0.1, y, z2 + srnd() * 0.1, 2, S.jag * 0.8, S.w * 0.6, S.bolt, S.hot, I * 0.8, 0, 2);
        }
        px = x; py = y; pz = z; have = true;
      }
    }
    // Pad ahead of the feet while on air.
    if (this.air) {
      const i = (this.head - 1 + NS) % NS, fx = this.snz[i], fz = -this.snx[i]; // forward = side rotated back
      seed(hash(this.epoch, 71, 2));
      for (let r = -1; r <= 1; r++) {
        const ox = this.snx[i] * r * W * 0.8, oz = this.snz[i] * r * W * 0.8;
        bolt(B, pos.x + ox, pos.y + 0.03, pos.z + oz, pos.x + ox + fx * 1.6, pos.y + 0.03, pos.z + oz + fz * 1.6, 2, S.jag * 0.8, S.w * 0.7, r ? S.bolt : S.hot, S.hot, 1.1, 0, 2);
      }
      if (newEp && Math.random() < 0.5) this.fx.emit({ x: pos.x + srnd() * 0.4, y: pos.y, z: pos.z + srnd() * 0.4, vx: srnd() * 2, vy: -1 - Math.random() * 2, vz: srnd() * 2, life: 0.35, color: S.hot, grav: 6, drag: 1, glow: true });
    }
  }

  // The suit smears: soft streaks in the suit's colour (not the lightning's) pulled back from the head, shoulders,
  // hips and hands along the path, 1 to 4 m long with speed. In CW this is the red blur Barry leaves under the gold.
  suitStreaks(B, S, pos, k) {
    const n = this.count; if (n < 3 || !this.anchorsOk || k < 0.15) return;
    const A = this.A, c = S.suit, m = Math.min(n, 3 + Math.floor(10 * k));
    const ids = SUIT_IDS;
    for (let s = 0; s < ids.length; s++) {
      const a = ids[s] * 3, ox = A[a] - pos.x, oy = A[a + 1] - pos.y, oz = A[a + 2] - pos.z;
      let px = A[a], py = A[a + 1], pz = A[a + 2];
      for (let j = 1; j < m; j++) {
        const i = (this.head - 1 - j + NS) % NS, f = 1 - j / m, I = f * f * 0.75 * k;
        const x = this.sx[i] + ox, y = this.sy[i] + oy, z = this.sz[i] + oz;
        if (Math.abs(x - px) + Math.abs(z - pz) > 6) break;
        B.quad(px, py, pz, x, y, z, 0.13 * (0.5 + f * 0.5), c[0] * I, c[1] * I, c[2] * I);
        px = x; py = y; pz = z;
      }
    }
  }

  // Each after-image keeps the pose it was made in and crackles with its own lightning (2 bolts along its limbs,
  // sometimes an arc off it) that re-strikes at the flicker rate and fades with it: I = 0.85 (1 - age/life)^1.5.
  ghostBolts(B, S, dt) {
    for (const g of this.ghosts) {
      if (g.age >= GHOST_LIFE) continue;
      g.age += dt; const f = 1 - g.age / GHOST_LIFE; if (f <= 0) continue;
      const I = 0.85 * Math.pow(f, 1.5), A = g.A;
      seed(hash(g.seed, this.epoch, 11));
      for (let j = 0; j < 2; j++) {
        const ch = CHAINS[(rand() * CHAINS.length) | 0], u0 = rand() * 0.4, u1 = u0 + 0.4 + rand() * 0.6;
        chainPt(A, ch, u0, QP); const ax = QP[0], ay = QP[1], az = QP[2]; chainPt(A, ch, Math.min(1, u1), QP);
        bolt(B, ax, ay, az, QP[0] + srnd() * 0.15, QP[1] + srnd() * 0.15, QP[2] + srnd() * 0.15, 2, S.jag * 1.6, S.w * 0.75, j ? S.alt : S.bolt, S.hot, I, 0, 2);
      }
      if (rand() < 0.35) { const a = ((rand() * NA) | 0) * 3, L = 0.5 + rand() * 0.6; bolt(B, A[a], A[a + 1], A[a + 2], A[a] + srnd() * L, A[a + 1] + srnd() * L, A[a + 2] + srnd() * L, 2, S.jag * 1.4, S.w * 0.6, S.bolt, S.hot, I * 0.8, 0, 2); }
    }
  }

  // Quicksilver: straight silver speed-lines laid along the path at several heights, no lightning.
  drawStreaks(B, S, height) {
    const n = this.count; if (n < 2) return;
    for (let s = 0; s < S.streaks; s++) {
      const h0 = 0.12 + 0.8 * (s + 0.5) / S.streaks, side = (s % 2 ? 1 : -1) * (0.1 + (s % 3) * 0.08);
      let px = 0, py = 0, pz = 0, have = false;
      for (let j = 0; j < n; j++) {
        const i = (this.head - 1 - j + NS) % NS, age = Math.min(1, (this.clock - this.st[i]) / S.life);
        const x = this.sx[i] + this.snx[i] * side, y = this.sy[i] + height * h0, z = this.sz[i] + this.snz[i] * side;
        if (have) { const I = Math.pow(1 - age, 2) * 0.55; B.quad(px, py, pz, x, y, z, S.w * 3, S.bolt[0] * I, S.bolt[1] * I, S.bolt[2] * I); B.quad(px, py, pz, x, y, z, S.w, I, I, I); }
        px = x; py = y; pz = z; have = true;
      }
    }
  }

  // Lightning crawling over the body: bolts run along a limb or jump across the body between anchors and re-strike
  // at the flicker rate; others leap off the body backwards into the air. More of them the faster you go;
  // a few still crackle while standing with the Speed Force on.
  bodyBolts(B, S, dt, k, newEp) {
    if (!S.crawl) return;
    this.crawlAcc += dt * (S.crawl * (0.12 + 0.88 * k));
    const A = this.A;
    while (this.crawlAcc >= 1) {
      this.crawlAcc -= 1;
      let b = null; for (const o of this.crawl) if (o.life <= 0) { b = o; break; } if (!b) break;
      b.seed = (Math.random() * 1e9) | 0; b.chain = (Math.random() * CHAINS.length) | 0; b.u0 = Math.random() * 0.5; b.u1 = b.u0 + 0.3 + Math.random() * 0.5;
      b.max = b.life = 0.1 + Math.random() * 0.16 * (1 + k); b.arc = Math.random() < 0.25 + 0.35 * k ? 1 : 0; b.alt = Math.random() < 0.3; b.tint = !b.alt && Math.random() < 0.25;
      const back = 0.5 + Math.random() * 0.6; b.ox = (Math.random() - 0.5) * 0.9; b.oy = (Math.random() - 0.5) * 0.7 - 0.1; b.oz = back;
    }
    // "Behind" = away from the motion; for a runner standing still, any side.
    const hx = A[4 * 3] - A[2 * 3], hz = A[4 * 3 + 2] - A[2 * 3 + 2];
    const lx = this.lx - this.sx[(this.head - 2 + NS) % NS], lz = this.lz - this.sz[(this.head - 2 + NS) % NS], ll = Math.hypot(lx, lz);
    const bx = ll > 0.01 && this.count > 2 ? -lx / ll : hx, bz = ll > 0.01 && this.count > 2 ? -lz / ll : hz;
    for (const b of this.crawl) {
      if (b.life <= 0) continue;
      b.life -= dt;
      const ch = CHAINS[b.chain], c = b.alt ? S.alt : b.tint ? S.tint : S.bolt, I = (0.7 + 0.5 * Math.min(1, b.life / b.max * 2)) * (0.6 + 0.4 * k);
      seed(hash(b.seed, this.epoch, 3));
      // Along the chain, in 4 pieces, each lifted off the skin and jagged.
      let ppx = 0, ppy = 0, ppz = 0;
      for (let s = 0; s <= 4; s++) {
        chainPt(A, ch, b.u0 + (Math.min(1, b.u1) - b.u0) * s / 4, QP);
        const x = QP[0] + srnd() * 0.18, y = QP[1] + srnd() * 0.18, z = QP[2] + srnd() * 0.18;
        if (s) B.seg(ppx, ppy, ppz, x, y, z, S.w * 0.9, c, S.hot, I);
        ppx = x; ppy = y; ppz = z;
      }
      // Arcs leaping off the end of it into the air behind.
      if (b.arc) {
        const L = 0.8 + 1.0 * k;
        const ex = ppx + (bx * b.oz + -bz * b.ox) * L, ey = ppy + b.oy * L, ez = ppz + (bz * b.oz + bx * b.ox) * L;
        bolt(B, ppx, ppy, ppz, ex, ey, ez, 3, S.jag * 1.3, S.w * 0.8, c, S.hot, I * 0.9, S.branch, 1);
      }
    }
  }

  // Motion blur on the arms and legs: faint strips joining where each hand and foot was over the last few frames.
  limbSmear(B, S, k) {
    const A = this.A, M = this.smear, ids = SMEAR_IDS;
    M.copyWithin(12, 0, (NSMEAR - 1) * 12);
    for (let j = 0; j < 4; j++) { M[j * 3] = A[ids[j] * 3]; M[j * 3 + 1] = A[ids[j] * 3 + 1]; M[j * 3 + 2] = A[ids[j] * 3 + 2]; }
    this.smearN = Math.min(NSMEAR, this.smearN + 1);
    const amt = Math.max(0, (this.sp - 12) / 18) * S.smear; if (amt <= 0) return;
    const c = S.ghostCol;
    for (let f = 0; f < this.smearN - 1; f++) {
      const I = 0.3 * amt * (1 - f / NSMEAR), a = f * 12, b = (f + 1) * 12;
      for (let j = 0; j < 4; j++) {
        const o = a + j * 3, p = b + j * 3;
        if (Math.abs(M[o] - M[p]) + Math.abs(M[o + 2] - M[p + 2]) > 1.5) continue; // teleported
        B.quad(M[o], M[o + 1], M[o + 2], M[p], M[p + 1], M[p + 2], 0.22, c[0] * I, c[1] * I, c[2] * I);
      }
    }
  }

  // Wind streaks: thin white lines that appear around and ahead of the runner and hang in the air as they pass.
  speedLines(B, S, dt, pos, k, on) {
    const n = this.count;
    if (on && k > 0.3 && n > 2 && Math.random() < dt * 40 * k) {
      let o = null; for (const q of this.streak) if (q.life <= 0) { o = q; break; }
      const i = (this.head - 1 + NS) % NS, i2 = (this.head - 2 + NS) % NS;
      if (o) {
        let dx = this.sx[i] - this.sx[i2], dy = this.sy[i] - this.sy[i2], dz = this.sz[i] - this.sz[i2]; const l = Math.hypot(dx, dy, dz) || 1;
        o.dx = dx / l; o.dy = dy / l; o.dz = dz / l; const a = Math.random() * 6.28, r = 0.8 + Math.random() * 1.8;
        o.x = pos.x + o.dx * (2 + Math.random() * 4) + this.snx[i] * Math.cos(a) * r; o.y = pos.y + 1 + Math.sin(a) * r * 0.8; o.z = pos.z + o.dz * (2 + Math.random() * 4) + this.snz[i] * Math.cos(a) * r;
        o.len = 1.5 + k * 3 + Math.random() * 2; o.max = o.life = 0.18 + Math.random() * 0.12;
        const r2 = Math.random(); o.c = r2 < 0.35 ? S.suit : r2 < 0.6 ? S.bolt : r2 < 0.75 ? S.tint : null; // CW streaks: suit-coloured, gold, flecks of tint
      }
    }
    for (const o of this.streak) {
      if (o.life <= 0) continue; o.life -= dt;
      const t = 1 - o.life / o.max, I = Math.sin(Math.PI * Math.min(1, t)) * 0.22;
      const cc = o.c, J = cc ? I * 1.8 : I;
      B.quad(o.x, o.y, o.z, o.x - o.dx * o.len, o.y - o.dy * o.len, o.z - o.dz * o.len, cc ? 0.045 : 0.03, cc ? cc[0] * J : I, cc ? cc[1] * J : I, cc ? cc[2] * J : I * 1.05);
    }
  }

  // Feet: sparks and dust where they strike, a spray when braking hard, water thrown up when running on water.
  groundFx(dt, S, pos, speed, k, color) {
    const fx = this.fx, A = this.A;
    this.stepD += speed * dt;
    if (speed > 9 && this.stepD > 1.2 && this.anchorsOk) {
      this.stepD = 0;
      const f = (Math.random() < 0.5 ? 13 : 16) * 3, gy = pos.y + 0.03;
      for (let i = 0; i < 2 + 2 * k; i++) fx.emit({ x: A[f] + (Math.random() - 0.5) * 0.2, y: gy, z: A[f + 2] + (Math.random() - 0.5) * 0.2, vx: (Math.random() - 0.5) * 2, vy: 1 + Math.random() * 2.5, vz: (Math.random() - 0.5) * 2, life: 0.3, color: Math.random() < 0.4 ? S.hot : S.bolt, grav: 9, drag: 1, glow: true });
      if (k > 0.3) fx.emit({ x: A[f], y: gy + 0.1, z: A[f + 2], vx: (Math.random() - 0.5) * 1.5, vy: 0.6, vz: (Math.random() - 0.5) * 1.5, life: 0.7, color: [0.62, 0.57, 0.5], grav: -0.3, drag: 2, glow: false });
    }
    // Hard braking: the feet plough, dust and sparks spray forward.
    if (this.acc < -22 && this.sp > 6) {
      const i = (this.head - 1 + NS) % NS, nx = this.snz[i], nz = -this.snx[i]; // forward = side rotated back
      for (let j = 0; j < 3; j++) fx.emit({ x: pos.x + (Math.random() - 0.5) * 0.6, y: pos.y + 0.08, z: pos.z + (Math.random() - 0.5) * 0.6, vx: nx * (3 + Math.random() * 5) + (Math.random() - 0.5) * 3, vy: 0.8 + Math.random() * 1.6, vz: nz * (3 + Math.random() * 5) + (Math.random() - 0.5) * 3, life: 0.8 + Math.random() * 0.5, color: Math.random() < 0.5 ? [0.62, 0.56, 0.47] : [0.75, 0.7, 0.62], grav: 2, drag: 2, glow: false });
      if (Math.random() < 0.5) fx.emit({ x: pos.x, y: pos.y + 0.1, z: pos.z, vx: nx * 6 + (Math.random() - 0.5) * 3, vy: 1.5, vz: nz * 6 + (Math.random() - 0.5) * 3, life: 0.3, color: S.hot, grav: 9, drag: 1, glow: true });
    }
  }
}

// ---------- Movement: momentum for speedsters (called by js/player.js on the ground and in the air) ----------
// Thrust tapers toward top speed (v approaches top like 1 - e^-t/0.45s); turning is limited by grip: the most
// sideways acceleration the feet can take, so the turn rate is GRIP / speed (wide arcs at full tilt, sharp turns
// slow); letting go brakes to a slide; pushing back against your motion skids to a stop first; in the air you
// keep your momentum. Sets p.skid (0..1) and p.turnRate (rad/s) for the run animation.
const THRUST = 160, GRIP = 380, AIR_GRIP = 40, BRAKE = 230, SKID = 320, AIR_DRAG = 0.6, AIR_BRAKE = 30;
// Control assist: the Flash is fast but in full control every instant. Turns never get slower than MIN_TURN rad/s
// however fast you go (9 on the ground, 5 in the air), letting go stops you in about 0.4 s from 90 m/s, a reversal
// plants and flips you in about 0.3 s, and holding sneak drops to PRECISE m/s for fine moves (lining up a grab,
// threading a doorway) while the lightning stays on.
const MIN_TURN = 9, MIN_TURN_AIR = 5, PRECISE = 16, AIR_THRUST = 40;
export function speedsterMove(p, dt, wx, wz, top) {
  const v = p.vel, ground = p.onGround, hs = Math.hypot(v.x, v.z), wl = Math.hypot(wx, wz);
  p.turnRate = 0; p.skid = 0;
  if (ground) p.wasInput = false;
  if (wl < 0.05) {
    const dec = ground ? BRAKE : p.wasInput ? AIR_BRAKE : AIR_DRAG, ns = Math.max(0, hs - dec * dt);
    if (hs > 1e-4) { v.x *= ns / hs; v.z *= ns / hs; }
    if (ground && hs > 8) p.skid = Math.min(1, hs / 20);
    return;
  }
  p.wasInput = true; // (a jump with no input keeps its momentum; letting go mid-air after steering slows you)
  const want = (p.sneak ? Math.min(top, PRECISE) : top) * Math.min(1, wl), dx = wx / wl, dz = wz / wl;
  if (hs < 1) { const a = (ground ? THRUST : AIR_THRUST) * dt; v.x += dx * a; v.z += dz * a; return; }
  let cx = v.x / hs, cz = v.z / hs;
  const ang = Math.atan2(cx * dz - cz * dx, cx * dx + cz * dz);
  let ns = hs;
  if (ground && Math.abs(ang) > 2.2 && hs > 9) { // reversing at speed: plant the feet and skid
    ns = Math.max(0, hs - SKID * dt); p.skid = 1;
  } else {
    const w = Math.max(ground ? MIN_TURN : MIN_TURN_AIR, (ground ? GRIP : AIR_GRIP) / Math.max(hs, 4)), rot = Math.max(-w * dt, Math.min(w * dt, ang));
    const c = Math.cos(rot), s = Math.sin(rot), nx = cx * c - cz * s, nz = cx * s + cz * c; cx = nx; cz = nz;
    p.turnRate = rot / Math.max(dt, 1e-3);
    if (ground) {
      if (ns < want) ns = Math.min(want, ns + (THRUST * (1 - ns / (top * 1.08)) + 6) * dt);
      else ns = Math.max(want, ns - 30 * dt);
      ns *= 1 - Math.min(0.3, Math.abs(rot) * 0.05); // carving sheds a little speed
    } else if (ns < want) ns = Math.min(want, ns + AIR_THRUST * dt);
    else if (p.sneak) ns = Math.max(want, ns - AIR_BRAKE * dt);
  }
  v.x = cx * ns; v.z = cz * ns;
}
