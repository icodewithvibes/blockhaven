// Fire that lives in the world: blocks catch, burn with real flames and smoke, spread to what's
// next to them and burn away (grass chars to dirt). Water, ice and frost powers put it out.
// The player who started a fire runs it (spreading + burning blocks away, which syncs as block edits);
// everyone else just sees the flames through the 'fire' / 'douse' visuals.
import * as THREE from '../vendor/three.module.min.js';
import { B, TYPE, PLANT, LIQUID, IS_LEAVES } from './blocks.js';
import { sfx } from './audio.js';

const LOGS = [B.LOG, B.BIRCH_LOG, B.SPRUCE_LOG, B.JUNGLE_LOG, B.ACACIA_LOG].filter(x => x !== undefined);
const GRASSES = [B.GRASS, B.DRY_GRASS, B.LUSH_GRASS, B.SWAMP_GRASS].filter(x => x !== undefined);
const WOOD = [B.PLANKS, B.CRAFTING_TABLE, B.BOOKSHELF].filter(x => x !== undefined);
const CLOTH = Object.keys(B).filter(k => k.startsWith('WOOL')).map(k => B[k]).concat([B.HAY].filter(x => x !== undefined));
// [burn seconds, spread chance per check, what is left behind]
export function flammable(id) {
  if (!id) return null;
  if (IS_LEAVES(id)) return [2.6, 0.45, 0];
  if (LOGS.includes(id)) return [7, 0.22, 0];
  if (WOOD.includes(id)) return [5, 0.3, 0];
  if (CLOTH.includes(id)) return [3, 0.45, 0];
  if (id === B.DRY_GRASS) return [1.6, 0.3, B.DIRT];
  if (GRASSES.includes(id)) return [1.4, 0.12, B.DIRT];
  if (TYPE[id] === PLANT && id !== B.WEB) return [0.8, 0.5, 0];
  if (id === B.WEB) return [0.4, 0.6, 0];
  return null;
}
const MAX_FIRES = 140, MAX_GEN = 12;

let flameTex = null;
function flameTexture() {
  if (flameTex) return flameTex;
  const c = document.createElement('canvas'); c.width = 32; c.height = 64; const g = c.getContext('2d');
  const grd = g.createRadialGradient(16, 46, 2, 16, 40, 30);
  grd.addColorStop(0, 'rgba(255,255,220,1)'); grd.addColorStop(0.25, 'rgba(255,210,90,0.95)'); grd.addColorStop(0.55, 'rgba(255,110,20,0.75)'); grd.addColorStop(1, 'rgba(200,30,0,0)');
  g.fillStyle = grd;
  g.beginPath(); g.moveTo(16, 2); g.bezierCurveTo(30, 26, 30, 44, 26, 54); g.bezierCurveTo(22, 62, 10, 62, 6, 54); g.bezierCurveTo(2, 44, 2, 26, 16, 2); g.fill();
  flameTex = new THREE.CanvasTexture(c); return flameTex;
}

const key = (x, y, z) => x + ',' + y + ',' + z;

export class Fire {
  constructor(c) {
    this.c = c; this.sim = new Map(); this.shown = new Map(); this.heat = new Map(); this.burned = new Map(); this.tickT = 0; this.soundT = 0;
    c.fx.anim(dt => { try { this.update(dt); } catch (e) { console.warn(e); } return true; });
  }
  get count() { return this.sim.size; }
  // Start a fire on a block (owner side). Returns true if it caught.
  ignite(x, y, z, gen = 0) {
    const w = this.c.world(); if (!w) return false;
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    const k = key(x, y, z); if (this.sim.has(k) || this.sim.size >= MAX_FIRES) return false;
    const id = w.getBlock(x, y, z), f = flammable(id); if (!f) return false;
    if (TYPE[w.getBlock(x, y + 1, z)] === LIQUID) return false;
    // Plants just flash and vanish, passing the flame on.
    const dur = f[0] * (0.8 + Math.random() * 0.4);
    this.sim.set(k, { x, y, z, id, t: dur, gen, spreadT: 0.3 + Math.random() * 0.4, left: f[2] });
    this.c.vis('fire', [x, y, z, +dur.toFixed(2), TYPE[id] === PLANT ? 1 : GRASSES.includes(id) ? 2 : 0]);
    return true;
  }
  // Light everything flammable in a ball (explosions, flame novas...).
  igniteArea(cx, cy, cz, r, chance = 0.6) {
    const w = this.c.world(); if (!w) return 0;
    let n = 0; const R = Math.ceil(r);
    for (let dx = -R; dx <= R; dx++) for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) {
      if (dx * dx + dy * dy + dz * dz > r * r || Math.random() > chance) continue;
      const x = Math.floor(cx) + dx, y = Math.floor(cy) + dy, z = Math.floor(cz) + dz;
      const id = w.getBlock(x, y, z);
      if (flammable(id) && this.exposed(x, y, z) && this.ignite(x, y, z, 3)) n++;
    }
    return n;
  }
  exposed(x, y, z) { const w = this.c.world(); for (const [a, b, d] of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]]) { const id = w.getBlock(x + a, y + b, z + d); if (!id || TYPE[id] === PLANT || IS_LEAVES(id)) return true; } return false; }
  // Put out fires (sends to everyone).
  douse(x, y, z, r) { let any = false; for (const f of this.shown.values()) if (Math.hypot(f.x + 0.5 - x, f.y + 0.5 - y, f.z + 0.5 - z) < r) { any = true; break; } if (any) this.c.vis('douse', [+x.toFixed(2), +y.toFixed(2), +z.toFixed(2), r]); return any; }

  // ---------- visuals (everyone) ----------
  show(x, y, z, dur, kind) {
    const k = key(x, y, z); const old = this.shown.get(k);
    if (old) { old.t = Math.max(old.t, dur); return; }
    const mk = (s, op) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTexture(), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })); m.scale.set(s, s * 1.6, 1); m.renderOrder = 6; return m; };
    const g = new THREE.Group(), big = kind === 0;
    const base = kind === 2 ? 1.05 : kind === 1 ? 0.35 : 0.55;
    const flames = [];
    const n = big ? 3 : 2;
    for (let i = 0; i < n; i++) { const m = mk(big ? 1.0 : 0.65, 0.85); m.position.set((Math.random() - 0.5) * (big ? 0.7 : 0.5), base + (big ? 0.15 : 0), (Math.random() - 0.5) * (big ? 0.7 : 0.5)); g.add(m); flames.push(m); }
    const core = mk(big ? 0.55 : 0.4, 1); core.position.y = base; g.add(core); flames.push(core);
    g.position.set(x + 0.5, y, z + 0.5); this.c.scene.add(g);
    this.shown.set(k, { x, y, z, g, flames, t: dur, max: dur, kind, ph: Math.random() * 10 });
  }
  hide(k) { const f = this.shown.get(k); if (!f) return; this.c.scene.remove(f.g); for (const m of f.flames) m.material.dispose(); this.shown.delete(k); }
  douseLocal(x, y, z, r) {
    let n = 0;
    for (const [k, f] of [...this.shown]) if (Math.hypot(f.x + 0.5 - x, f.y + 0.5 - y, f.z + 0.5 - z) < r) {
      this.hide(k); n++;
      for (let i = 0; i < 4; i++) this.c.fx.emit({ x: f.x + 0.5 + (Math.random() - 0.5) * 0.6, y: f.y + 1, z: f.z + 0.5 + (Math.random() - 0.5) * 0.6, vx: (Math.random() - 0.5) * 0.6, vy: 1.5 + Math.random(), vz: (Math.random() - 0.5) * 0.6, life: 1.2, color: [0.85, 0.85, 0.88], grav: -0.6, drag: 1, glow: false });
    }
    for (const [k, f] of [...this.sim]) if (Math.hypot(f.x + 0.5 - x, f.y + 0.5 - y, f.z + 0.5 - z) < r) this.sim.delete(k);
    if (n) sfx('sizzle', { at: [x, y, z] });
  }

  // ---------- per frame ----------
  update(dt) {
    const c = this.c, fx = c.fx, w = c.world();
    if (!w) { for (const k of [...this.shown.keys()]) this.hide(k); this.sim.clear(); return; }
    const time = performance.now() / 1000;
    for (const [k, f] of this.shown) {
      f.t -= dt;
      if (f.t <= 0) { this.hide(k); continue; }
      const fade = Math.min(1, f.t / 0.5, (f.max - f.t) / 0.25 + 0.2);
      f.flames.forEach((m, i) => { const fl = 0.8 + 0.25 * Math.sin(time * 13 + f.ph + i * 2.1) + 0.12 * Math.sin(time * 29 + i); const s = (i === f.flames.length - 1 ? 0.55 : f.kind === 0 ? 1.0 : 0.65) * fl; m.scale.set(s, s * 1.7, 1); m.material.opacity = (i === f.flames.length - 1 ? 1 : 0.8) * fade; });
      if (Math.random() < dt * (f.kind === 0 ? 9 : 4)) fx.emit({ x: f.x + 0.5 + (Math.random() - 0.5) * 0.8, y: f.y + 0.8 + Math.random() * 0.4, z: f.z + 0.5 + (Math.random() - 0.5) * 0.8, vx: (Math.random() - 0.5) * 0.5, vy: 2 + Math.random() * 1.5, vz: (Math.random() - 0.5) * 0.5, life: 0.5, color: Math.random() < 0.5 ? [1, 0.6, 0.15] : [1, 0.85, 0.35], grav: -1, drag: 1, glow: true });
      if (Math.random() < dt * (f.kind === 0 ? 3 : 1.2)) fx.emit({ x: f.x + 0.5 + (Math.random() - 0.5) * 0.6, y: f.y + 1.4, z: f.z + 0.5 + (Math.random() - 0.5) * 0.6, vx: (Math.random() - 0.5) * 0.4, vy: 1.2 + Math.random(), vz: (Math.random() - 0.5) * 0.4, life: 2, color: [0.22, 0.21, 0.2], grav: -0.4, drag: 0.6, glow: false });
    }
    // Crackle when fires are near.
    this.soundT -= dt;
    if (this.soundT <= 0) { this.soundT = 0.12 + Math.random() * 0.25; const e = c.eye(); let near = 0, best = null, bd = 1e9; for (const f of this.shown.values()) { const d = Math.abs(f.x - e.x) + Math.abs(f.z - e.z) + Math.abs(f.y - e.y); if (d < 18) { near++; if (d < bd) { bd = d; best = f; } } } this.nearCount = near; if (best) sfx('fire_crackle', { at: [best.x + 0.5, best.y + 0.5, best.z + 0.5], k: Math.min(1.2, 0.5 + near * 0.08) }); }
    // Owner simulation: burn, spread, burn away.
    this.tickT -= dt; if (this.tickT > 0) return; const step = 0.25 - this.tickT; this.tickT = 0.25;
    const burnHit = new Set();
    for (const [k, f] of [...this.sim]) {
      if (w.getBlock(f.x, f.y, f.z) !== f.id) { this.sim.delete(k); this.c.vis('douse', [f.x + 0.5, f.y + 0.5, f.z + 0.5, 0.6]); continue; }
      f.t -= step; f.spreadT -= step;
      if (f.spreadT <= 0 && f.gen < MAX_GEN) {
        f.spreadT = 0.6 + Math.random() * 0.5;
        const ch = flammable(f.id)[1];
        for (const [a, b, d] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0], [1, 1, 0], [-1, 1, 0], [0, 1, 1], [0, 1, -1]]) {
          const nx = f.x + a, ny = f.y + b, nz = f.z + d, nid = w.getBlock(nx, ny, nz), nf = flammable(nid);
          if (!nf || Math.random() > ch * nf[1] * 2.2 * (b > 0 ? 1.4 : 1)) continue;
          if (GRASSES.includes(nid) && w.getBlock(nx, ny + 1, nz) && TYPE[w.getBlock(nx, ny + 1, nz)] !== PLANT) continue;
          this.ignite(nx, ny, nz, f.gen + 1);
        }
      }
      for (const m of c.mobsNear(f.x + 0.5, f.y + 1, f.z + 0.5, 1.1)) if (!burnHit.has(m)) { burnHit.add(m); const last = this.burned.get(m) || 0; if (time - last > 1) { this.burned.set(m, time); c.statusMob(m, 'burn', 3); c.hitMob(m, 1, 0, [f.x + 0.5, f.y, f.z + 0.5]); } }
      if (f.t <= 0) {
        this.sim.delete(k);
        c.setBlock(f.x, f.y, f.z, f.left);
        if (f.left === 0) { const up = w.getBlock(f.x, f.y + 1, f.z); if (TYPE[up] === PLANT) c.setBlock(f.x, f.y + 1, f.z, 0); }
      }
    }
    if (this.burned.size > 200) this.burned.clear();
  }
}

let FIRE = null;
export function getFire(c) { if (!FIRE) FIRE = new Fire(c); return FIRE; }
// How many fires burn near the eye (for the soundscape's fire bed).
export function fireNear() { return FIRE ? FIRE.nearCount || 0 : 0; }
