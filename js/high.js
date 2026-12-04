// Taking a hit from Zorp's joint: a cough, a slow exhale, then a minute or so of warm, swirly vibes.
// Colours get rich and drift through hues, the edges of the screen breathe purple and green, the view
// sways and zooms gently, and everything feels a little slow. It fades back to normal by itself.
const CSS = `
#highFx{position:fixed;inset:0;pointer-events:none;z-index:2;opacity:0;
  background:radial-gradient(ellipse at center,rgba(0,0,0,0) 45%,rgba(120,30,170,.28) 80%,rgba(30,160,80,.45) 100%),
  conic-gradient(from var(--hA,0deg),rgba(255,60,200,.10),rgba(60,255,160,.10),rgba(80,140,255,.10),rgba(255,220,60,.10),rgba(255,60,200,.10))}
#highFx.on{display:block}
`;

export class High {
  constructor(ctx) {
    this.ctx = ctx; this.t = 0; this.dur = 0; this.amt = 0; this.smoke = 0; this.was = false;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    this.el = document.createElement('div'); this.el.id = 'highFx'; document.body.appendChild(this.el);
  }
  level() { return this.amt; }
  start() {
    const left = Math.max(0, this.dur - this.t);
    this.dur = Math.min(150, left + 75); this.t = 0; this.smoke = 3.2;
    const { tone } = this.ctx;
    // the cough
    [0, 260, 470, 900].forEach((d, i) => setTimeout(() => { tone(140 + Math.random() * 40, 0.12, 'sawtooth', 0.05); tone(90, 0.1, 'square', 0.03); }, d + i * 40));
    setTimeout(() => this.ctx.toast('*cough* ...whoa. Okay. Okay okay okay.'), 1200);
    setTimeout(() => this.ctx.toast('Everything is... so... blocky.'), 14000);
  }
  update(dt, camera) {
    this.t += dt;
    const fadeIn = Math.min(1, this.t / 6), fadeOut = Math.min(1, Math.max(0, (this.dur - this.t) / 18));
    const target = this.t < this.dur ? fadeIn * fadeOut : 0;
    this.amt += (target - this.amt) * Math.min(1, dt * 1.5);
    const canvas = this.ctx.canvas();
    if (this.amt < 0.003) {
      if (this.was) { canvas.style.filter = ''; this.el.style.opacity = 0; camera.zoom = 1; camera.updateProjectionMatrix(); this.was = false; }
      return;
    }
    this.was = true;
    const k = this.amt, T = performance.now() / 1000;
    canvas.style.filter = `saturate(${(1 + 0.9 * k).toFixed(3)}) hue-rotate(${(Math.sin(T * 0.23) * 30 * k).toFixed(1)}deg) contrast(${(1 + 0.08 * k).toFixed(3)}) brightness(${(1 + 0.06 * k * Math.sin(T * 0.7)).toFixed(3)})`;
    this.el.style.opacity = (0.55 + 0.25 * Math.sin(T * 0.8)) * k;
    this.el.style.setProperty('--hA', ((T * 12) % 360).toFixed(1) + 'deg');
    // the world sways and breathes
    camera.rotation.z += Math.sin(T * 0.55) * 0.035 * k;
    camera.rotation.x += Math.sin(T * 0.37) * 0.012 * k;
    camera.position.y += Math.sin(T * 0.9) * 0.035 * k;
    camera.zoom = 1 + Math.sin(T * 0.45) * 0.07 * k; camera.updateProjectionMatrix();
    // the exhale: a lazy cloud rolls out in front of you
    if (this.smoke > 0) {
      this.smoke -= dt;
      const fx = this.ctx.fx(), d = this.ctx.look();
      if (fx && this.smoke < 2.6 && Math.random() < dt * 14) {
        const p = camera.position;
        fx.emit({ x: p.x + d.x * 1.1, y: p.y - 0.2 + d.y * 1.1, z: p.z + d.z * 1.1, vx: d.x * 1.4 + (Math.random() - 0.5) * 0.4, vy: 0.25 + Math.random() * 0.2, vz: d.z * 1.2 + (Math.random() - 0.5) * 0.4,
          life: 1.8, color: [0.85, 0.87, 0.9], grav: -0.1, drag: 1.6, glow: false, size: 0.1 + Math.random() * 0.08 });
      }
    }
  }
}
