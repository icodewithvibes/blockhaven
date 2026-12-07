// Flying smash: a flying hero who hits scenery hard enough goes straight through it, LEGO-superhero style.
// Fly into a wall and it bursts; dive at the ground (look down, or hold sneak) and you drill a crater and a shaft.
// How much you can break depends on the hero's force (FORCE below) times how fast you're going:
//   weak fliers break only soft stuff (leaves, glass, ice, plants, dirt and sand) or nothing at all,
//   strong ones plow through stone, and the strongest at full speed break almost anything but bedrock.
// Never broken: altars, chests, furnaces, doors and beds, liquids, unbreakable blocks, Doom's arena, protected zones.
// Every broken block goes out through ctx.setBlock (the normal block-edit path, so friends see it) and debris
// through ctx.debris. Survival gives the same drops as mining it with what you're holding.
import { BLOCKS, B, TYPE, LIQUID, PLANT } from './blocks.js';
import { playSound, playTone } from './audio.js';
import { MAIN, ARENA } from './domain.js';

// Hero force: the hardest block (js/blocks.js hardness) the hero smashes at a reference speed of 30 blocks/s.
export const FORCE = {
  mystic: 0,            // levitation: drifts, doesn't ram
  storm: 0.9, pyro: 0.9, // light fliers: leaves, glass, dirt
  armor: 2.2,           // the suit: wood, sand, dirt, planks
  lantern: 2.8, amazon: 3.2, // stone
  thunder: 4.5, cosmic: 4.5, // ores, gold
  kryptonian: 10, surfer: 10, // everything; obsidian once you're past Mach 1
};
const MIN_SPEED = 12;          // slower than this and you just bump
const NEVER = new Set([B.BEDROCK, B.CHEST, B.FURNACE, B.ALTAR_GOLEM, B.ALTAR_QUEEN, B.ALTAR_DOOM, B.WATER, B.CRAFTING_TABLE]);
const working = id => id >= 200; // doors, trapdoors, ladders, beds, gates (two-part blocks)

// Protected zones other modules can add: { dim, x, z, r } (a vertical cylinder).
export const ZONES = [];
export function protectZone(dim, x, z, r) { ZONES.push({ dim, x, z, r }); }

export class FlightSmash {
  // ctx: { player(), world(), powers, dim(), survival(), setBlock(x,y,z,id), debris(x,y,z,r,cells,falls), fx, shake(a), fovKick(a), drops(id,x,y,z) }
  constructor(ctx) { this.ctx = ctx; this.bonkT = 0; this.soundT = 0; this.inGround = false; this.total = 0; this.mom = 0; }

  // The hero's force right now (0 = can't smash).
  force() {
    const P = this.ctx.powers, p = this.ctx.player();
    if (!p.flying || !p.canFly || !P || !P.kit) return 0;
    if (P.kit.anime) return Math.min(14, 0.6 + 1.4 * (P.mul || 1)); // stronger forms hit harder
    return FORCE[P.id] || 0;
  }
  // Doom's arena and protected zones never break.
  guarded(x, y, z) {
    const dim = this.ctx.dim();
    if (dim === 'domain' && Math.hypot(x + 0.5 - MAIN.x, z + 0.5 - MAIN.z) < ARENA + 6) return true;
    for (const Z of ZONES) if (Z.dim === dim && Math.hypot(x + 0.5 - Z.x, z + 0.5 - Z.z) < Z.r) return true;
    return false;
  }
  breakable(id, x, y, z, eff) {
    if (!id || NEVER.has(id) || working(id) || TYPE[id] === LIQUID) return false;
    const b = BLOCKS[id]; if (!b || b.hardness === Infinity) return false;
    if (TYPE[id] === PLANT) return id !== B.WEB || eff >= 1; // plants just get swept aside
    return b.hardness <= eff && !this.guarded(x, y, z);
  }

  // Runs before the player moves: clear what's in the way along the velocity so the move goes through it.
  update(dt, input) {
    const c = this.ctx, p = c.player(), w = c.world();
    this.bonkT = Math.max(0, this.bonkT - dt); this.soundT = Math.max(0, this.soundT - dt);
    const base = this.force(), v = p.vel, speed = Math.hypot(v.x, v.y, v.z);
    // Hold sneak while flying for a power dive: you drop like a meteor instead of easing down.
    this.sneakT = p.flying && p.canFly && input && input.sneak && !input.jump ? (this.sneakT || 0) + dt : 0;
    if (this.sneakT > 0.35 && base && p.flySpeed) { const want = -p.flySpeed[1] * 0.9; v.y += (want - v.y) * Math.min(1, dt * 4); }
    // Momentum: what you brought into the wall carries you on through it (it fades over about a second).
    this.mom = Math.max(speed, this.mom - 30 * dt);
    if (!base || speed < MIN_SPEED * 0.6 || this.mom < MIN_SPEED || !w) { this.inGround = false; if (speed < 3) this.mom = 0; return; }
    const eff = base * Math.min(1.6, this.mom / 30);
    const dx = v.x / speed, dy = v.y / speed, dz = v.z / speed, s = p.sizeMul || 1;
    const dive = dy < -0.7;
    const cx = p.pos.x, cy = p.pos.y + 0.9 * s, cz = p.pos.z;
    // A dive digs a wider crater; flying level punches a hero-sized hole (3 x 3).
    const r = (dive ? 1.8 : 1.5) * Math.max(1, s), L = speed * dt * 1.6 + 1.1 * s;
    const cells = [], seen = new Set();
    let hardest = 0, blocked = false, total = 0, drops = 0;
    for (let t = 0.4; t <= L; t += 0.45) {
      const px = cx + dx * t, py = cy + dy * t, pz = cz + dz * t, R = Math.ceil(r);
      const bx = Math.floor(px), by = Math.floor(py), bz = Math.floor(pz);
      for (let ox = -R; ox <= R; ox++) for (let oy = -R; oy <= R; oy++) for (let oz = -R; oz <= R; oz++) {
        const X = bx + ox, Y = by + oy, Z = bz + oz;
        const ex = X + 0.5 - px, ey = Y + 0.5 - py, ez = Z + 0.5 - pz;
        if (ex * ex + ey * ey + ez * ez > r * r) continue;
        // Only what's ahead of you (and never the floor you're skimming over when flying level).
        if ((X + 0.5 - cx) * dx + (Y + 0.5 - cy) * dy + (Z + 0.5 - cz) * dz < 0.1) continue;
        // Skimming low: leave open ground under you alone (but a wall's lower blocks still go).
        if (dy > -0.35 && Y + 1 <= p.pos.y + 0.05 && !w.isSolid(X, Y + 1, Z)) continue;
        const k = X + ',' + Y + ',' + Z; if (seen.has(k)) continue; seen.add(k);
        const id = w.getBlock(X, Y, Z); if (!id || !BLOCKS[id] || !BLOCKS[id].solid && TYPE[id] !== PLANT) continue;
        if (!this.breakable(id, X, Y, Z, eff)) { if (BLOCKS[id].solid && Math.abs(ey) < 1.2 && t < 1.6 * s) blocked = true; continue; }
        cells.push(X, Y, Z, id);
        if (TYPE[id] !== PLANT) { total += BLOCKS[id].hardness; hardest = Math.max(hardest, BLOCKS[id].hardness); }
      }
    }
    if (!cells.length) {
      this.inGround = false;
      // Too tough for you: a solid bonk instead.
      if (blocked && !this.bonkT) { this.bonkT = 0.6; c.shake(0.25); playSound('stone', 'hit'); playTone(60, 0.18, 'square', 0.06); }
      return;
    }
    for (let i = 0; i < cells.length; i += 4) {
      const X = cells[i], Y = cells[i + 1], Z = cells[i + 2], id = cells[i + 3];
      c.setBlock(X, Y, Z, 0);
      if (c.survival() && c.drops && drops < 12 && TYPE[id] !== PLANT) { c.drops(id, X, Y, Z); drops++; }
    }
    this.total += cells.length / 4;
    // Each block you go through costs a little speed: harder blocks and a weaker hero cost more.
    const slow = Math.min(0.25, total * 0.012 / Math.max(1, eff));
    v.x *= 1 - slow; v.y *= 1 - slow; v.z *= 1 - slow;
    // The show: debris flung ahead, dust, shake, a thump that's deeper for harder stuff.
    const hx = cx + dx * 1.4, hy = cy + dy * 1.4, hz = cz + dz * 1.4;
    if (c.debris) c.debris(hx, hy, hz, Math.min(4, 1 + speed / 25), cells, []);
    const solidN = cells.filter((_, i) => i % 4 === 3 && TYPE[cells[i]] !== PLANT).length;
    if (solidN && c.fx) {
      c.fx.burst(hx, hy, hz, [[0.55, 0.5, 0.45], [0.75, 0.7, 0.62]], Math.min(30, 6 + solidN * 2), 4 + speed * 0.08, { glow: false, grav: 6, life: 0.8, drag: 2 });
      if (!this.inGround || solidN > 6) c.fx.ring(hx, hy, hz, [1, 0.95, 0.85], 2 + Math.min(4, solidN * 0.3), 0.35);
    }
    if (solidN) {
      c.shake(Math.min(0.7, 0.18 + solidN * 0.03 + hardest * 0.03 + (dive && !this.inGround ? 0.3 : 0)));
      if (!this.inGround && c.fovKick) c.fovKick(dive ? 10 : 6);
      if (!this.soundT) {
        this.soundT = 0.09;
        const id = cells[cells.length - 1]; playSound(BLOCKS[id].sound || 'stone', 'dig');
        playTone(Math.max(35, 110 - hardest * 8), 0.22, 'sawtooth', 0.05 + Math.min(0.08, solidN * 0.006));
      }
      // Breaking into the ground from a dive: a crater ring and a boom.
      if (dive && !this.inGround) {
        c.fx.ring(cx, p.pos.y, cz, [0.9, 0.85, 0.75], 5, 0.5); c.fx.shell && c.fx.shell(cx, p.pos.y, cz, [1, 0.9, 0.7], 3, 0.3, 0.25);
        playTone(45, 0.6, 'sawtooth', 0.14);
      }
      this.inGround = true;
    }
  }
}
