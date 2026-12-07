import { B } from './blocks.js';
import { ITEMS, maxStack } from './items.js';

export const MAX_STACK = 64;

// Simple recipes (no crafting grid): ingredients -> result.
export const RECIPES = [
  { out: [B.PLANKS, 4], need: [[B.LOG, 1]] },
  { out: [B.STONE, 1], need: [[B.COBBLE, 1]] },
  { out: [B.GLASS, 1], need: [[B.SAND, 2]] },
  { out: [B.BRICK, 2], need: [[B.DIRT, 2], [B.COBBLE, 2]] },
  { out: [B.GLOW, 1], need: [[B.GLASS, 1], [B.COAL, 1]] },
  { out: [B.WOOL_WHITE, 1], need: [[B.LEAVES, 4]] },
  { out: [B.WOOL_RED, 1], need: [[B.WOOL_WHITE, 1], [B.BRICK, 1]] },
  { out: [B.WOOL_BLUE, 1], need: [[B.WOOL_WHITE, 1], [B.IRON, 1]] },
  { out: [B.WOOL_YELLOW, 1], need: [[B.WOOL_WHITE, 1], [B.SAND, 1]] },
  { out: [B.WOOL_GREEN, 1], need: [[B.WOOL_WHITE, 1], [B.LEAVES, 2]] },
  { out: [B.WOOL_BLACK, 1], need: [[B.WOOL_WHITE, 1], [B.COAL, 1]] },
];

export const CREATIVE_HOTBAR = [B.GRASS, B.DIRT, B.STONE, B.COBBLE, B.PLANKS, B.LOG, B.GLASS, B.BRICK, B.GLOW];

export class Inventory {
  constructor() { this.slots = new Array(36).fill(null); this.sel = 0; this.version = 0; }
  selected() { return this.bare ? null : this.slots[this.sel]; } // bare: item put away, empty hand
  touch() { this.version++; }
  setCreativeDefaults() { CREATIVE_HOTBAR.forEach((id, i) => { this.slots[i] = { id, count: 1 }; }); this.touch(); }
  count(id) { let n = 0; for (const s of this.slots) if (s && s.id === id) n += s.count; return n; }
  add(id, n = 1, dur) {
    if (!id) return 0;
    const M = maxStack(id), tool = ITEMS[id] && ITEMS[id].kind === 'tool';
    if (!tool) for (const s of this.slots) if (s && s.id === id && s.count < M) { const k = Math.min(n, M - s.count); s.count += k; n -= k; if (!n) break; }
    for (let i = 0; i < 36 && n > 0; i++) if (!this.slots[i]) { const k = Math.min(n, M); this.slots[i] = { id, count: k }; if (tool) this.slots[i].dur = dur ?? ITEMS[id].dur; n -= k; }
    this.touch();
    return n;
  }
  // Wear down the selected tool; returns true if it broke.
  wear(n = 1) {
    const s = this.selected(); if (!s || s.dur === undefined) return false;
    s.dur -= n; this.touch();
    if (s.dur <= 0) { this.slots[this.sel] = null; return true; }
    return false;
  }
  remove(id, n) {
    for (let i = 35; i >= 0 && n > 0; i--) { const s = this.slots[i]; if (s && s.id === id) { const k = Math.min(n, s.count); s.count -= k; n -= k; if (!s.count) this.slots[i] = null; } }
    this.touch();
  }
  consumeSelected() { const s = this.selected(); if (!s) return; s.count--; if (s.count <= 0) this.slots[this.sel] = null; this.touch(); }
  canCraft(r) { return r.need.every(([id, n]) => this.count(id) >= n); }
  craft(r) { if (!this.canCraft(r)) return false; for (const [id, n] of r.need) this.remove(id, n); this.add(r.out[0], r.out[1]); return true; }
  toJSON() { return { slots: this.slots, sel: this.sel }; }
  load(o) { if (!o) return; this.slots = (o.slots || []).slice(0, 36); while (this.slots.length < 36) this.slots.push(null); this.sel = o.sel || 0; this.touch(); }
}
