// The world's background sound and the player's body sounds, driven once per frame from main.js:
// wind, birdsong and night insects on Earth, a deep hum in space, water/lava/fire beds when they're
// near, plus jump, land, splash and swim sounds read from the player's movement (no edits to player.js).
import { B } from './blocks.js';
import { sfx, setAmbience, setUnderwater, bindListener } from './audio.js';
import { fireNear } from './fire.js';

const EARTHLY = new Set(['earth', 'grand', 'c137', 'cronen', 'rick']);   // worlds that sound like home (no alien hum)
const LAVA = new Set(['LAVA', 'MAGMA', 'LAVA_ROCK'].map(k => B[k]).filter(x => x !== undefined));

export class Soundscape {
  // ctx: { G(), camera, day() -> 0..1, playing() }
  constructor(ctx) {
    this.ctx = ctx; bindListener(ctx.camera);
    this.scanT = 0; this.near = { water: 0, lava: 0, open: 1, leaves: 0 };
    this.was = null; this.minVy = 0; this.swimT = 0; this.lavaT = 0;
  }
  scan(world, p) {
    // A cheap look around (a sparse 9x5x9 grid): is there water, lava, sky, trees nearby?
    let water = 0, lava = 0, leaves = 0, n = 0;
    const x0 = Math.floor(p.x), y0 = Math.floor(p.y), z0 = Math.floor(p.z);
    for (let dx = -8; dx <= 8; dx += 4) for (let dz = -8; dz <= 8; dz += 4) for (let dy = -3; dy <= 3; dy += 3) {
      const id = world.getBlock(x0 + dx, y0 + dy, z0 + dz); n++;
      if (id === B.WATER) water++; else if (LAVA.has(id)) lava++; else if (id === B.LEAVES || (B.BIRCH_LEAVES && id === B.BIRCH_LEAVES)) leaves++;
    }
    // open sky above the head? (roofs and caves kill the wind and the birds)
    let open = 1; for (let y = y0 + 2; y < y0 + 24; y++) { const id = world.getBlock(x0, y, z0); if (id && id !== B.LEAVES && id !== B.WATER) { open = 0; break; } }
    this.near = { water: Math.min(1, water / 6), lava: Math.min(1, lava / 4), open, leaves: Math.min(1, leaves / 5), height: p.y };
  }
  update(dt) {
    const c = this.ctx, G = c.G(), p = G.player;
    if (!p || !c.playing()) { setAmbience({}, dt); this.was = null; return; }
    const world = G.world;
    if (world && (this.scanT -= dt) <= 0) { this.scanT = 0.5; this.scan(world, p.pos); }
    const nr = this.near, dim = G.dim, under = !!p.headInWater;
    setUnderwater(under);
    // ---- ambience
    const a = {};
    if (dim === 'space') { a.space = 1; }
    else if (under) { a.under = 1; }
    else {
      const day = c.day(), night = 1 - day, earth = dim === 'earth' || dim === 'grand';
      const high = Math.max(0, Math.min(1, ((nr.height || 64) - 70) / 50));
      a.wind = nr.open ? (earth ? 0.35 + high * 0.65 + night * 0.1 : 0.7) : 0.08;
      a.birds = earth && nr.open ? day * (0.4 + nr.leaves * 0.6) * (1 - high * 0.7) : 0;
      a.night = earth && nr.open ? Math.max(0, night - 0.3) * 1.4 : 0;
      a.water = nr.water; a.lava = nr.lava;
      a.hum = EARTHLY.has(dim) ? 0 : 0.5;  // alien worlds: a low undertone
      const f = fireNear(); a.fire = Math.min(1, f / 4);
      if (nr.lava > 0.1 && (this.lavaT -= dt) <= 0) { this.lavaT = 0.4 + Math.random() * 1.2; sfx('lava_pop', { k: nr.lava, vol: 0.6 }); }
    }
    setAmbience(a, dt);
    // ---- body sounds from movement
    const st = { ground: !!p.onGround, water: !!p.inWater, vy: p.vel.y, fly: !!p.flying };
    const w = this.was; this.was = st;
    if (!w || st.fly || G.state !== 'playing') { this.minVy = 0; return; }
    if (!st.ground) this.minVy = Math.min(this.minVy, st.vy);
    if (w.ground && !st.ground && st.vy > 4 && !st.water) sfx('jump');
    if (!w.ground && st.ground && !st.water) {
      const k = Math.max(0, Math.min(1, (-this.minVy - 4) / 18));
      if (-this.minVy > 5) sfx('land', { k });
      this.minVy = 0;
    }
    if (!w.water && st.water && !under) { sfx('splash', { k: Math.min(1, Math.max(0.2, -this.minVy / 14)), at: p.pos }); this.minVy = 0; }
    if (st.water) { this.swimT -= dt * Math.min(1, Math.hypot(p.vel.x, p.vel.z) / 2); if (this.swimT <= 0) { this.swimT = 0.7; sfx('swim', { vol: under ? 0.6 : 1 }); } }
    if (w.water && !st.water && !st.ground) sfx('drip');
  }
}
