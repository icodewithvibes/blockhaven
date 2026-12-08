// Minimap: a round, top-down map of the land around you that turns with you (up = where you face).
// Friends show as coloured dots with their names; ones out of range sit on the rim pointing the way.
// M toggles a big map.
import { BLOCKS, B, TYPE, PLANT, LIQUID, IS_LEAVES } from './blocks.js';
import { buildTiles } from './textures.js';
import { H } from './world.js';

const FIX = {
  [B.GRASS]: [0.42, 0.66, 0.28], [B.LUSH_GRASS]: [0.33, 0.7, 0.25], [B.DRY_GRASS]: [0.66, 0.66, 0.34], [B.SWAMP_GRASS]: [0.36, 0.48, 0.26],
  [B.LEAVES]: [0.2, 0.46, 0.16], [B.BIRCH_LEAVES]: [0.36, 0.56, 0.24], [B.SPRUCE_LEAVES]: [0.16, 0.34, 0.2], [B.JUNGLE_LEAVES]: [0.14, 0.5, 0.12], [B.ACACIA_LEAVES]: [0.4, 0.5, 0.16],
  [B.WATER]: [0.2, 0.42, 0.85], [B.SNOW]: [0.94, 0.96, 1], [B.SNOW_BLOCK]: [0.94, 0.96, 1],
};

export class Minimap {
  constructor(ctx) {
    this.ctx = ctx; this.big = false;
    // Average colour of each block's top texture.
    const { images } = buildTiles(); this.col = [];
    for (const b of BLOCKS) { if (!b) continue; const d = images[b.top] || images[b.side] || []; let r = 0, g = 0, bl = 0, n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { r += d[i]; g += d[i + 1]; bl += d[i + 2]; n++; } this.col[b.id] = FIX[b.id] || (n ? [r / n / 255, g / n / 255, bl / n / 255] : [0.5, 0.5, 0.5]); }
    const st = document.createElement('style');
    st.textContent = `
      #minimap { position: fixed; right: 10px; bottom: 40px; z-index: 6; pointer-events: none; border-radius: 50%; overflow: hidden;
        box-shadow: 0 0 0 3px #000, 0 0 0 5px rgba(255,255,255,.35), 0 4px 14px rgba(0,0,0,.5); background: #0b1418; transition: width .2s, height .2s; }
      #minimap.hidden { display: none; }
      #minimap canvas { display: block; width: 100%; height: 100%; }
      #minimapKey { position: fixed; right: 12px; z-index: 6; pointer-events: none; font: 600 10px system-ui, sans-serif; color: #dde; text-shadow: 0 1px 2px #000; }`;
    document.head.appendChild(st);
    this.el = document.createElement('div'); this.el.id = 'minimap';
    this.cv = document.createElement('canvas'); this.el.appendChild(this.cv); this.g = this.cv.getContext('2d');
    this.key = document.createElement('div'); this.key.id = 'minimapKey'; this.key.textContent = 'M: big map';
    (document.getElementById('hud') || document.body).append(this.el, this.key);
    // Terrain is baked into an offscreen image a few rows at a time.
    this.tc = document.createElement('canvas'); this.tg = this.tc.getContext('2d');
    this.job = null; this.img = null; this.center = null; this.t = 0;
    this.setSize();
    addEventListener('keydown', e => {
      if (e.code !== 'KeyM' || e.repeat || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') || !ctx.playing()) return;
      this.big = !this.big; this.setSize(); this.center = null;
    });
  }
  setSize() {
    const px = this.big ? Math.min(420, innerHeight * 0.6) : 150;
    this.R = this.big ? 128 : 48; this.step = this.big ? 2 : 1;
    this.el.style.width = this.el.style.height = px + 'px';
    this.key.style.bottom = (40 + px + 8) + 'px';
    this.cv.width = this.cv.height = Math.round(px * Math.min(2, devicePixelRatio || 1));
    this.job = null; this.img = null;
  }
  // Colour of the top of one column (with simple relief shading and water depth).
  column(w, x, z, top) {
    let y = top, id = 0;
    for (; y > 0; y--) { id = w.getBlock(x, y, z); if (id && TYPE[id] !== PLANT && id !== B.WEB) break; }
    if (!id) return null;
    let c = this.col[id] || [0.5, 0.5, 0.5], depth = 0;
    if (TYPE[id] === LIQUID) { let yy = y; while (yy > 0 && TYPE[w.getBlock(x, yy, z)] === LIQUID && depth < 8) { yy--; depth++; } }
    return { c, y, depth, leaf: IS_LEAVES(id) };
  }
  startJob() {
    const c = this.ctx, p = c.player(), w = c.world(); if (!p || !w) return;
    const n = Math.floor((this.R * 2) / this.step) + 1;
    if (this.tc.width !== n) { this.tc.width = this.tc.height = n; }
    this.job = { cx: Math.floor(p.pos.x), cz: Math.floor(p.pos.z), top: Math.min(H - 1, Math.floor(p.pos.y) + 24), n, row: 0, data: this.tg.createImageData(n, n), prevY: new Float32Array(n).fill(NaN) };
  }
  stepJob(rows) {
    const j = this.job, w = this.ctx.world(); if (!j || !w) return;
    const d = j.data.data, n = j.n, s = this.step, R = this.R;
    for (let k = 0; k < rows && j.row < n; k++, j.row++) {
      const z = j.cz - R + j.row * s;
      let left = NaN;
      for (let i = 0; i < n; i++) {
        const x = j.cx - R + i * s, o = (j.row * n + i) * 4, col = this.column(w, x, z, j.top);
        if (!col) { d[o] = 14; d[o + 1] = 22; d[o + 2] = 26; d[o + 3] = 255; left = NaN; j.prevY[i] = NaN; continue; }
        let [r, g, b] = col.c;
        // Relief: lit from the north-west.
        const up = j.prevY[i], sl = (isNaN(up) ? 0 : col.y - up) + (isNaN(left) ? 0 : col.y - left);
        let sh = col.depth ? 1 - Math.min(0.45, col.depth * 0.06) : 1 + Math.max(-0.3, Math.min(0.3, sl * 0.09));
        sh *= 0.85 + Math.min(0.3, Math.max(-0.2, (col.y - 30) * 0.006));
        d[o] = Math.min(255, r * 255 * sh); d[o + 1] = Math.min(255, g * 255 * sh); d[o + 2] = Math.min(255, b * 255 * sh); d[o + 3] = 255;
        left = col.y; j.prevY[i] = col.y;
      }
    }
    if (j.row >= n) { this.tg.putImageData(j.data, 0, 0); this.img = { cx: j.cx, cz: j.cz, n }; this.job = null; this.t = 0; }
  }

  update(dt) {
    const c = this.ctx, live = c.playing() && c.dim() !== 'space';
    this.el.classList.toggle('hidden', !live); this.key.style.display = live ? '' : 'none';
    if (!live) { this.img = null; this.job = null; return; }
    const p = c.player();
    this.t += dt;
    const moved = this.img ? Math.hypot(p.pos.x - this.img.cx, p.pos.z - this.img.cz) : 1e9;
    // Keep it cheap: rebuild terrain only after you've moved a fair way (or every 10 s), a few rows per frame,
    // and redraw the canvas at ~15 fps.
    if (!this.job && (moved > this.R * 0.35 || this.t > 10)) this.startJob();
    if (this.job) this.stepJob(this.big ? 3 : 4);
    this.drawT = (this.drawT || 0) - dt; if (this.drawT > 0) return; this.drawT = 1 / 15;
    this.draw();
  }
  draw() {
    const c = this.ctx, p = c.player(), g = this.g, W = this.cv.width, half = W / 2, R = this.R, sc = half / R; // px per block
    g.save(); g.fillStyle = '#0b1418'; g.fillRect(0, 0, W, W);
    g.translate(half, half);
    g.rotate(p.yaw); // turn the map so you always face up
    if (this.img) {
      const s = this.step, ox = (this.img.cx - R - p.pos.x) * sc, oz = (this.img.cz - R - p.pos.z) * sc;
      g.imageSmoothingEnabled = false; g.drawImage(this.tc, ox, oz, this.img.n * s * sc, this.img.n * s * sc);
    }
    // North marker on the rim.
    g.fillStyle = '#ff5a4a'; g.font = `bold ${Math.round(W * 0.09)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(0, -half + W * 0.07); g.rotate(-p.yaw); g.fillText('N', 0, 0); g.restore();
    // Friends.
    const mark = (x, z, col, name, h) => {
      let dx = (x - p.pos.x) * sc, dz = (z - p.pos.z) * sc; const l = Math.hypot(dx, dz), rim = half - W * 0.06, out = l > rim;
      if (out) { dx *= rim / l; dz *= rim / l; }
      g.save(); g.translate(dx, dz); g.rotate(-p.yaw);
      g.fillStyle = col; g.strokeStyle = '#000'; g.lineWidth = Math.max(2, W * 0.012);
      const r = W * (this.big ? 0.022 : 0.04);
      if (out) { const a = Math.atan2(dz, dx) + p.yaw; g.rotate(a); g.beginPath(); g.moveTo(r * 1.6, 0); g.lineTo(-r, r); g.lineTo(-r, -r); g.closePath(); g.stroke(); g.fill(); g.rotate(-a); }
      else { g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); g.fill(); }
      if (name) { g.font = `600 ${Math.round(W * (this.big ? 0.032 : 0.07))}px system-ui`; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.85)'; const ty = -r * 2.2 + (out ? 0 : 0); g.strokeText(name + h, 0, ty); g.fillStyle = '#fff'; g.fillText(name + h, 0, ty); }
      g.restore();
    };
    for (const r of c.remotes().values()) {
      if (!r.seen || r.pos.y < -50) continue;
      const dy = r.pos.y - p.pos.y;
      mark(r.pos.x, r.pos.z, c.color(r.id), r.name || 'Friend', dy > 6 ? ' ▲' : dy < -6 ? ' ▼' : '');
    }
    if (c.marks) for (const k of c.marks()) mark(k.x, k.z, k.col, k.name, ''); // world bosses (worldbosses.js)
    g.restore();
    // You: an arrow in the middle, always pointing up.
    g.save(); g.translate(half, half);
    const a = W * (this.big ? 0.03 : 0.055);
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = Math.max(2, W * 0.012);
    g.beginPath(); g.moveTo(0, -a); g.lineTo(a * 0.7, a * 0.75); g.lineTo(0, a * 0.35); g.lineTo(-a * 0.7, a * 0.75); g.closePath(); g.stroke(); g.fill();
    g.restore();
    // Soft vignette at the rim.
    if (!this.grd || this.grdW !== W) { this.grd = g.createRadialGradient(half, half, half * 0.75, half, half, half); this.grd.addColorStop(0, 'rgba(0,0,0,0)'); this.grd.addColorStop(1, 'rgba(0,0,0,0.45)'); this.grdW = W; }
    g.fillStyle = this.grd; g.fillRect(0, 0, W, W);
  }
}
