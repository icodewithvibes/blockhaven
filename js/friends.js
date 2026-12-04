// Find your friends online: an on-screen marker with name and distance for every other player
// (pinned to the screen edge with an arrow when they're off-screen), a coloured light beacon over
// them that you can see from far away, a join announcement, and K to warp to a friend.
import * as THREE from '../vendor/three.module.min.js';

const COLS = ['#5fd4ff', '#ffb347', '#9dff6a', '#ff7ad9', '#c59bff', '#ffe066', '#ff6b6b', '#6bffd8'];
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export class Friends {
  constructor(ctx) {
    this.ctx = ctx; this.marks = new Map(); this.pick = 0; this.cd = 0; this.n = 0;
    const style = document.createElement('style');
    style.textContent = `
      .fmark { position: fixed; left: 0; top: 0; pointer-events: none; z-index: 6; transform: translate(-50%, -100%); text-align: center;
        font: 600 13px/1.2 system-ui, sans-serif; color: #fff; text-shadow: 0 1px 2px #000, 0 0 4px #000; white-space: nowrap; transition: opacity .2s; }
      .fmark .fn { padding: 2px 7px; border-radius: 9px; background: rgba(0,0,0,.55); border: 2px solid var(--c); display: inline-block; }
      .fmark .fd { font-size: 11px; opacity: .9; margin-top: 2px; }
      .fmark .fa { width: 0; height: 0; margin: 3px auto 0; border-left: 8px solid transparent; border-right: 8px solid transparent; border-top: 11px solid var(--c); filter: drop-shadow(0 0 2px #000); }
      .fmark.edge .fa { border-top-width: 16px; border-left-width: 10px; border-right-width: 10px; }
      .fmark.join .fn { animation: fpulse 0.8s ease 4; }
      @keyframes fpulse { 50% { transform: scale(1.35); box-shadow: 0 0 16px var(--c); } }
      #friendHint { position: fixed; left: 50%; top: 64px; transform: translateX(-50%); z-index: 6; pointer-events: none;
        font: 600 13px system-ui, sans-serif; color: #fff; background: rgba(0,0,0,.5); padding: 5px 12px; border-radius: 10px; text-shadow: 0 1px 2px #000; opacity: 0; transition: opacity .4s; }`;
    document.head.appendChild(style);
    this.hint = document.createElement('div'); this.hint.id = 'friendHint'; document.body.appendChild(this.hint);
    this.beamGeo = new THREE.CylinderGeometry(0.45, 0.45, 160, 8, 1, true); this.beamGeo.translate(0, 80, 0);
    addEventListener('keydown', e => {
      if (e.code !== 'KeyK' || e.repeat || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') || !ctx.playing()) return;
      this.goTo();
    });
  }
  color(id) { let m = this.marks.get(id); return m ? m.col : '#fff'; }
  make(r) {
    const col = COLS[this.n++ % COLS.length];
    const el = document.createElement('div'); el.className = 'fmark join'; el.style.setProperty('--c', col);
    el.innerHTML = '<div class="fn"></div><div class="fd"></div><div class="fa"></div>';
    el.querySelector('.fn').textContent = r.name || 'Friend';
    document.body.appendChild(el);
    const beam = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(col), transparent: true, opacity: 0.28, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    beam.renderOrder = 3; this.ctx.scene.add(beam);
    const m = { el, beam, col, joinT: 8, fd: el.querySelector('.fd') };
    this.marks.set(r.id, m);
    this.say(`${r.name || 'A friend'} joined! Follow the ${['blue', 'orange', 'green', 'pink', 'purple', 'yellow', 'red', 'teal'][(this.n - 1) % COLS.length]} beacon, or press K to warp to them.`, 7);
    return m;
  }
  drop(id) { const m = this.marks.get(id); if (!m) return; m.el.remove(); this.ctx.scene.remove(m.beam); m.beam.material.dispose(); this.marks.delete(id); }
  clear() { for (const id of [...this.marks.keys()]) this.drop(id); this.n = 0; }
  say(t, s = 4) { this.hint.textContent = t; this.hint.style.opacity = 1; this.hintT = s; }
  list() { return [...this.ctx.remotes().values()].filter(r => r.seen && r.pos.y > -50); }

  // Warp next to a friend (cycles through them if there are several).
  goTo() {
    const fr = this.list(); if (!fr.length) { this.say('Nobody else is here yet — share your room code!'); return; }
    if (this.ctx.blocked && this.ctx.blocked()) { this.say('No warping during a PvP battle — follow the beacon!'); return; }
    if (this.cd > 0) { this.say(`Warp recharging… ${Math.ceil(this.cd)} s`); return; }
    const r = fr[this.pick++ % fr.length];
    this.ctx.teleport(r.t || r.pos); this.cd = 8;
    this.say(`Warped to ${r.name}!`, 2.5);
  }

  update(dt) {
    const c = this.ctx, cam = c.camera, me = c.player(), live = c.playing();
    this.cd = Math.max(0, this.cd - dt);
    if (this.hintT > 0) { this.hintT -= dt; if (this.hintT <= 0) this.hint.style.opacity = 0; }
    const rem = c.remotes();
    for (const id of [...this.marks.keys()]) if (!rem.has(id)) this.drop(id);
    if (!me) return;
    const W = innerWidth, H = innerHeight, v = this.v || (this.v = new THREE.Vector3()), t = performance.now() / 1000;
    for (const r of rem.values()) {
      if (!r.seen) continue;
      const m = this.marks.get(r.id) || this.make(r);
      const show = live && r.pos.y > -50 && !(r.ar && r.ar.ko);
      const d = Math.hypot(r.pos.x - me.pos.x, r.pos.y - me.pos.y, r.pos.z - me.pos.z);
      // Beacon: shows up once they're a little way off, pulses for a while after they join.
      m.joinT = Math.max(0, m.joinT - dt);
      m.beam.visible = show && d > 14; m.beam.position.set(r.pos.x, r.pos.y + 2.2, r.pos.z);
      m.beam.material.opacity = (m.joinT > 0 ? 0.35 + 0.25 * Math.sin(t * 8) : 0.24) * Math.min(1, (d - 14) / 20);
      m.beam.scale.set(1 + Math.min(3, d / 80), 1, 1 + Math.min(3, d / 80));
      if (!show || d < 6) { m.el.style.opacity = 0; continue; }
      v.set(r.pos.x, r.pos.y + 2.3, r.pos.z).project(cam);
      const behind = v.z > 1;
      let x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
      if (behind) { x = W - x; y = H - y; }
      const pad = 40, off = behind || x < pad || x > W - pad || y < pad + 30 || y > H - pad;
      let ang = 0;
      if (off) {
        // Pin to the screen edge, arrow pointing the way.
        let dx = x - W / 2, dy = y - H / 2; if (behind && Math.abs(dy) < 1) dy = 1;
        const s = Math.min((W / 2 - pad) / Math.max(1e-3, Math.abs(dx)), (H / 2 - pad - 30) / Math.max(1e-3, Math.abs(dy)));
        x = W / 2 + dx * s; y = H / 2 + dy * s + 15; ang = Math.atan2(dy, dx) * 180 / Math.PI - 90;
      }
      m.el.classList.toggle('edge', off); m.el.classList.toggle('join', m.joinT > 0);
      m.el.querySelector('.fa').style.transform = off ? `rotate(${ang}deg)` : '';
      m.el.style.opacity = 1; m.el.style.left = x + 'px'; m.el.style.top = y + 'px';
      const bear = Math.atan2(r.pos.x - me.pos.x, -(r.pos.z - me.pos.z)); // 0 = north (-z)
      const dir = DIRS[((Math.round(bear / (Math.PI / 4)) % 8) + 8) % 8];
      const dy = r.pos.y - me.pos.y, up = dy > 6 ? ' ▲' : dy < -6 ? ' ▼' : '';
      const txt = `${Math.round(d)} m ${dir}${up}`;
      if (m.fd.textContent !== txt) m.fd.textContent = txt;
    }
  }
}
