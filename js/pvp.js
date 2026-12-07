// Player-vs-player combat. Other players show up to every hero ability as targets (like animals do), so
// every punch, beam, projectile, shockwave and construct can hit them. The attacker detects the hit
// (what you see is what you hit) and sends it to the victim, who applies their own defences
// (blocking, shields, domes), knockback, status effects and health, and tells everyone when they go down.
import * as THREE from '../vendor/three.module.min.js';
import { playTone } from './audio.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const MAX_HP = 20;
const DMG_SCALE = 0.55, DMG_CAP = 9;           // hero abilities are tuned for animals and bosses
const STATUS_CAP = { stun: 1.1, freeze: 1.8, burn: 3, web: 1.8 };
const STUN_IMMUNE = 2.5;                        // after a stun wears off you can't be stunned again right away
const SPAWN_SHIELD = 3;

let css = false;
function addCss() {
  if (css) return; css = true;
  const s = document.createElement('style');
  s.textContent = `
  #pvpHud{position:fixed;left:50%;bottom:118px;transform:translateX(-50%);width:220px;pointer-events:none;z-index:6;font:bold 12px monospace;color:#fff;text-shadow:0 1px 2px #000;display:none}
  #pvpHud .bar{height:10px;background:rgba(0,0,0,.55);border:2px solid rgba(0,0,0,.7);border-radius:3px;overflow:hidden;margin-top:2px}
  #pvpHud .fill{height:100%;background:linear-gradient(#ff6b6b,#c81e1e);transition:width .15s}
  #pvpHud .lag{position:relative;top:-10px;height:10px;background:rgba(255,230,150,.7);transition:width .6s .25s}
  #pvpHud .st{position:absolute;right:0;top:0;color:#ffd54a}
  #pvpHud .bar{height:14px;position:relative} #pvpHud .lag{top:-14px;height:14px}
  #pvpHud.low .fill{background:linear-gradient(#ff8a7a,#e0201a);animation:pvplow .45s ease-in-out infinite alternate}
  #pvpHud.mid .fill{background:linear-gradient(#ffe27a,#e0a21c)} #pvpHud .fill{background:linear-gradient(#7dff8a,#2fb24a);position:relative;z-index:1}
  @keyframes pvplow{to{filter:brightness(1.7)}}
  #hitMark{position:fixed;left:50%;top:50%;width:22px;height:22px;margin:-11px 0 0 -11px;pointer-events:none;z-index:7;opacity:0;transition:opacity .15s}
  #hitMark:before,#hitMark:after{content:'';position:absolute;left:10px;top:-2px;width:2px;height:26px;background:#fff;box-shadow:0 0 2px #000}
  #hitMark:before{transform:rotate(45deg)}#hitMark:after{transform:rotate(-45deg)}
  #hitMark.kill:before,#hitMark.kill:after{background:#ff4040}
  #dmgDir{position:fixed;inset:0;pointer-events:none;z-index:5}
  #dmgDir div{position:absolute;left:50%;top:50%;width:90px;height:90px;margin:-45px;border-top:6px solid rgba(255,40,40,.8);border-radius:50%;opacity:0;transition:opacity .6s}
  #koScreen{position:fixed;inset:0;display:none;align-items:center;justify-content:center;flex-direction:column;background:radial-gradient(rgba(80,0,0,.25),rgba(40,0,0,.7));color:#fff;font:bold 44px monospace;text-shadow:0 3px 0 #000;z-index:20;pointer-events:none}
  #koScreen small{font-size:18px;margin-top:10px}
  #killFeed{position:fixed;right:10px;top:60px;z-index:6;font:bold 13px monospace;text-align:right;pointer-events:none}
  #killFeed div{background:rgba(0,0,0,.5);color:#fff;padding:3px 8px;margin-bottom:3px;border-radius:3px;transition:opacity .5s}
  #killFeed b{color:#ffb347}#killFeed i{color:#9ad;font-style:normal}`;
  document.head.appendChild(s);
}
const el = (id, parent = document.body) => { let e = document.getElementById(id); if (!e) { e = document.createElement('div'); e.id = id; parent.appendChild(e); } return e; };

export class Arena {
  // ctx: { net, me(): player, myName(), remotes(): Map, scene, fx, camera, powers, mode(): 'creative'|'survival',
  //        state(): G.state, hurtSurvival(n, why), knockLocal(from, knock), shake(a), toast(m), chat(text), spawnPoint() }
  constructor(ctx) {
    this.ctx = ctx; this.enabled = true; this.hp = MAX_HP; this.st = {}; this.stunImmune = 0; this.shield = 0;
    this.lastHit = 0; this.regenT = 0; this.koT = 0; this.ko = 0; this.streak = 0; this.recent = new Map(); this.lastAttacker = null;
    this.proxies = new Map(); this.nums = []; this.burnT = 0;
    addCss();
    this.hud = el('pvpHud'); this.hud.innerHTML = '<span>HP</span><span class="st"></span><div class="bar"><div class="fill"></div><div class="lag"></div></div>';
    this.mark = el('hitMark'); this.dir = el('dmgDir'); this.koEl = el('koScreen'); this.feed = el('killFeed');
  }
  get active() { const n = this.ctx.net; return this.enabled && n.online && this.ctx.state() !== 'title'; }

  // ---------- targets for powers ----------
  proxy(r) {
    let p = this.proxies.get(r.id);
    if (!p) { p = { isPlayer: true, id: r.id, name: r.name, pos: r.pos, h: 1.8, w: 0.6, deadT: -1, info: { name: r.name }, r }; this.proxies.set(r.id, p); }
    p.pos = r.pos; p.r = r; p.h = 1.8 * r.model.root.scale.x; p.w = 0.6 * r.model.root.scale.x;
    return p;
  }
  targets() {
    const out = [];
    if (!this.active) return out;
    for (const r of this.ctx.remotes().values()) if (r.seen && !(r.ar && (r.ar.ko || r.ar.sh))) out.push(this.proxy(r));
    return out;
  }
  near(x, y, z, rad) { return this.targets().filter(p => Math.hypot(p.pos.x - x, p.pos.y + p.h / 2 - y, p.pos.z - z) < rad + 0.4); }
  // Ray vs. player boxes (a little generous so fast fights feel fair).
  ray(o, d, max) {
    let best = null;
    for (const p of this.targets()) {
      const hw = p.w / 2 + 0.12, mn = [p.pos.x - hw, p.pos.y, p.pos.z - hw], mx = [p.pos.x + hw, p.pos.y + p.h + 0.1, p.pos.z + hw];
      let t0 = 0, t1 = max; const oo = [o.x, o.y, o.z], dd = [d.x, d.y, d.z]; let ok = true;
      for (let i = 0; i < 3 && ok; i++) {
        if (Math.abs(dd[i]) < 1e-8) { if (oo[i] < mn[i] || oo[i] > mx[i]) ok = false; continue; }
        let a = (mn[i] - oo[i]) / dd[i], b = (mx[i] - oo[i]) / dd[i]; if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) ok = false;
      }
      if (ok && (!best || t0 < best.dist)) best = { mob: p, dist: t0 };
    }
    return best;
  }

  // ---------- attacker side ----------
  send(m) { this.ctx.net.sendCustom({ ...m, t: 'pvp' }); }
  hit(p, dmg, knock, from) {
    if (!this.active || !(dmg > 0 || knock > 0)) return;
    const f = from || [this.ctx.me().pos.x, this.ctx.me().pos.y, this.ctx.me().pos.z];
    const ab = this.ctx.powers.lastAbility || 'punch';
    this.send({ k: 'hit', to: p.id, dmg: +(+dmg).toFixed(2), kn: +(+knock || 0).toFixed(1), f: f.map(v => +(+v).toFixed(2)), ab, by: this.ctx.myName() });
    const shown = Math.max(0.5, Math.min(DMG_CAP, dmg * DMG_SCALE));
    this.number(V3(p.pos.x, p.pos.y + p.h + 0.3, p.pos.z), shown);
    this.flashModel(p.r);
    this.showMark(false);
    playTone(1100, 0.05, 'square', 0.05); playTone(520, 0.08, 'triangle', 0.05);
  }
  status(p, s, t) { if (this.active && STATUS_CAP[s]) this.send({ k: 'st', to: p.id, s, d: Math.min(+t || 1, 8) }); }
  pull(p, to) { if (this.active) this.send({ k: 'pull', to: p.id, p: [to.x, to.y, to.z].map(v => +v.toFixed(2)) }); }

  // ---------- network ----------
  // Returns true when the host should relay the message to everyone else.
  onMsg(m, from) {
    const me = this.ctx.net.myId;
    if (m.k === 'ko') { this.onKo(m); return true; }
    if (m.k === 'rule') { if (from === 'host') { this.enabled = !!m.on; this.ctx.chat(`PvP is now ${m.on ? 'ON' : 'OFF'}`); } return true; }
    if (m.to !== me) return true;
    if (this.ctx.state() !== 'playing' || this.koT > 0) return false;
    if (m.k === 'hit') this.takeHit(m, from);
    else if (m.k === 'st') this.addStatus(m.s, +m.d || 1);
    else if (m.k === 'pull' && Array.isArray(m.p)) { const p = this.ctx.me(), d = V3(m.p[0] - p.pos.x, m.p[1] - p.pos.y, m.p[2] - p.pos.z), l = d.length(); if (l > 1) { p.vel.copy(d.multiplyScalar(Math.min(22, l * 2.2) / l)); p.vel.y += 3; p.ballistic = true; } }
    return false;
  }
  setRule(on) { if (this.ctx.net.role !== 'host' && this.ctx.net.online) { this.ctx.chat('Only the host can change PvP.'); return; } this.enabled = on; this.send({ k: 'rule', on }); this.ctx.chat(`PvP is now ${on ? 'ON' : 'OFF'}`); }

  // ---------- victim side ----------
  takeHit(m, from) {
    if (this.shield > 0) return;
    const key = from + ':' + m.ab, now = performance.now();
    if (this.recent.get(key) > now - 120) return;            // the same blast reported twice (direct hit + splash)
    this.recent.set(key, now);
    const c = this.ctx, src = Array.isArray(m.f) ? V3(...m.f) : null;
    let n = Math.max(0.5, Math.min(DMG_CAP, (+m.dmg || 1) * DMG_SCALE));
    n = c.powers.takeDamage(n, src);                         // blocking, domes, rage...
    if (src && m.kn) c.knockLocal(src, Math.min(18, +m.kn * (n > 0 ? 0.75 : 0.25)));
    this.lastAttacker = { id: from, name: String(m.by || 'someone').slice(0, 24), ab: String(m.ab || '').slice(0, 24) };
    if (n <= 0) return;
    this.lastHit = 0;
    if (src) this.damageDir(src);
    c.shake(Math.min(0.5, n * 0.07));
    if (c.mode() === 'survival') { c.hurtSurvival(n, 'pvp'); this.hp = c.me().health; if (c.me().health <= 0) this.knockedOut(true); return; }
    this.hp = Math.max(0, this.hp - n);
    const h = document.getElementById('hurt'); if (h) { h.style.opacity = 1; setTimeout(() => (h.style.opacity = 0), 150); }
    playTone(180, 0.15, 'sawtooth', 0.1);
    if (this.hp <= 0) this.knockedOut(false);
  }
  addStatus(s, t) {
    if (this.shield > 0) return;
    if (s === 'stun') { if (this.stunImmune > 0) return; this.stunImmune = Math.min(t, STATUS_CAP.stun) + STUN_IMMUNE; }
    this.st[s] = Math.max(this.st[s] || 0, Math.min(t, STATUS_CAP[s] || 1));
    if (s === 'stun') this.ctx.toast('Stunned!');
    if (s === 'freeze') this.ctx.toast('Frozen!');
  }
  // Movement penalties from status effects.
  filterInput(input) {
    if (!this.active) return input;
    if (this.koT > 0 || this.st.stun > 0) return { fwd: 0, strafe: 0, jump: false, sneak: false, sprint: false };
    if (this.st.freeze > 0 || this.st.web > 0) { const k = this.st.freeze > 0 ? 0.3 : 0.5; return { ...input, fwd: input.fwd * k, strafe: input.strafe * k, jump: false, sprint: false }; }
    return input;
  }
  canAct() { return !this.active || (this.koT <= 0 && !(this.st.stun > 0) && !(this.st.freeze > 0)); }
  knockedOut(survival) {
    const c = this.ctx, a = this.lastAttacker || { name: 'someone', ab: '' };
    this.send({ k: 'ko', who: c.myName(), by: a.name, byId: a.id, ab: a.ab });
    this.onKo({ who: c.myName(), by: a.name, byId: a.id, ab: a.ab, self: true });
    this.st = {}; this.streak = 0;
    if (survival) return;                                     // the normal death screen takes over
    this.koT = 3; this.koEl.style.display = 'flex';
    this.koEl.innerHTML = `KNOCKED OUT<small>by ${esc(a.name)}${a.ab ? ' — ' + esc(niceAb(a.ab)) : ''}</small><small id="koCount">Back in 3</small>`;
    const p = c.me(); c.fx.burst(p.pos.x, p.pos.y + 1, p.pos.z, [[1, 0.3, 0.2], [1, 1, 1]], 40, 6, { grav: 4, life: 0.8 });
    playTone(90, 0.7, 'sawtooth', 0.15); playTone(60, 1, 'sine', 0.1);
  }
  onKo(m) {
    const me = this.ctx.net.myId;
    if (m.byId === me && !m.self) { this.ko++; this.streak++; this.showMark(true); playTone(1500, 0.1, 'square', 0.06); playTone(1900, 0.15, 'square', 0.05);
      const s = this.streak; this.ctx.toast(s >= 5 ? `UNSTOPPABLE! ${s} in a row` : s >= 3 ? `RAMPAGE! ${s} in a row` : s === 2 ? 'Double KO!' : `You knocked out ${m.who}!`); }
    const d = document.createElement('div');
    d.innerHTML = `<b>${esc(m.by || '?')}</b> ✖ ${esc(m.who || '?')}${m.ab ? ` <i>${esc(niceAb(m.ab))}</i>` : ''}`;
    this.feed.appendChild(d); while (this.feed.children.length > 5) this.feed.firstChild.remove();
    setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 600); }, 6000);
  }
  // Shared with everyone through the player state.
  netState() {
    if (!this.active) return undefined;
    const s = { hp: Math.round(this.ctx.mode() === 'survival' ? this.ctx.me().health : this.hp) };
    if (this.koT > 0) s.ko = 1; if (this.shield > 0) s.sh = 1;
    for (const k of ['stun', 'freeze', 'burn', 'web']) if (this.st[k] > 0) { s.st = k; break; }
    return s;
  }

  // ---------- per frame ----------
  update(dt) {
    const c = this.ctx, act = this.active;
    this.hud.style.display = act && c.state() === 'playing' && c.mode() !== 'survival' ? 'block' : 'none';
    if (!act) { this.koEl.style.display = 'none'; this.koT = 0; return; }
    const p = c.me();
    // Knocked out: count down, then respawn with a short spawn shield.
    if (this.koT > 0) {
      this.koT -= dt; const n = document.getElementById('koCount'); if (n) n.textContent = 'Back in ' + Math.max(1, Math.ceil(this.koT));
      if (this.koT <= 0) { this.koEl.style.display = 'none'; const sp = c.spawnPoint(); p.pos.copy(sp); p.vel.set(0, 0, 0); p.maxFallY = null; this.hp = MAX_HP; this.shield = SPAWN_SHIELD; c.toast('Back in the fight — spawn shield for 3 s'); }
      return;
    }
    if (this.shield > 0) { this.shield -= dt; if (Math.random() < dt * 25) c.fx.emit({ x: p.pos.x + (Math.random() - 0.5) * 1.2, y: p.pos.y + Math.random() * 2, z: p.pos.z + (Math.random() - 0.5) * 1.2, vx: 0, vy: 1, vz: 0, life: 0.5, color: [0.6, 0.9, 1], grav: 0, drag: 1, glow: true }); }
    // Status effects.
    for (const k in this.st) if (this.st[k] > 0) this.st[k] -= dt;
    if (this.stunImmune > 0) this.stunImmune -= dt;
    if (this.st.burn > 0) { this.burnT -= dt; if (this.burnT <= 0) { this.burnT = 0.75; this.takeHit({ dmg: 1.5, ab: 'burn' + Math.random(), by: this.lastAttacker ? this.lastAttacker.name : 'fire' }, this.lastAttacker ? this.lastAttacker.id : 'fire'); } }
    if (this.st.stun > 0 || this.st.freeze > 0) { p.vel.x *= 0.85; p.vel.z *= 0.85; if (p.flying) p.vel.y *= 0.85; }
    this.statusFx(p.pos, this.st.stun > 0 ? 'stun' : this.st.freeze > 0 ? 'freeze' : this.st.burn > 0 ? 'burn' : this.st.web > 0 ? 'web' : null, dt);
    // Out-of-combat regeneration (creative battles; survival uses hunger).
    this.lastHit += dt;
    if (c.mode() !== 'survival' && this.lastHit > 5 && this.hp < MAX_HP) { this.regenT -= dt; if (this.regenT <= 0) { this.regenT = 1; this.hp = Math.min(MAX_HP, this.hp + 1); } }
    // HUD.
    const fill = this.hud.querySelector('.fill'), lag = this.hud.querySelector('.lag'), stl = this.hud.querySelector('.st');
    fill.style.width = (this.hp / MAX_HP * 100) + '%'; lag.style.width = (this.hp / MAX_HP * 100) + '%';
    const band = this.hp <= MAX_HP * 0.25 ? 'low' : this.hp <= MAX_HP * 0.5 ? 'mid' : ''; if (this.hud.className !== band) this.hud.className = band;
    this.hud.firstChild.textContent = `HP ${Math.ceil(this.hp)}/${MAX_HP}${this.ko ? `   KOs ${this.ko}` : ''}`;
    const sk = Object.keys(this.st).find(k => this.st[k] > 0); stl.textContent = this.shield > 0 ? 'SHIELDED' : sk ? sk.toUpperCase() : '';
    // Other players: health bars over their heads, status visuals, hurt flashes.
    for (const r of c.remotes().values()) this.updateRemote(r, dt);
    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i]; n.t += dt; n.s.position.y += dt * 1.2; n.s.material.opacity = Math.max(0, 1 - Math.max(0, n.t - 0.5) / 0.5);
      if (n.t > 1) { c.scene.remove(n.s); n.s.material.map.dispose(); n.s.material.dispose(); this.nums.splice(i, 1); }
    }
  }
  updateRemote(r, dt) {
    const a = r.ar;
    if (!a) { if (r.hpBar) r.hpBar.visible = false; return; }
    if (!r.hpBar) {
      const g = new THREE.Group(), bg = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.1), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6, depthTest: false }));
      const fg = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.06), new THREE.MeshBasicMaterial({ color: 0xff3b3b, depthTest: false }));
      // A pale chunk behind the fill shows the damage just taken, then drains away.
      const lg = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.06), new THREE.MeshBasicMaterial({ color: 0xfff3c4, depthTest: false }));
      lg.position.z = 0.0005; fg.position.z = 0.001; bg.renderOrder = 10; lg.renderOrder = 11; fg.renderOrder = 12; g.add(bg, lg, fg); g.userData.fg = fg; g.userData.lg = lg; r.hpBar = g; this.ctx.scene.add(g);
    }
    const hp = Math.max(0, Math.min(MAX_HP, +a.hp || 0)), fg = r.hpBar.userData.fg, lg = r.hpBar.userData.lg, f = hp / MAX_HP;
    fg.scale.x = Math.max(0.001, f); fg.position.x = -0.43 * (1 - f);
    if (r.hpLag === undefined || f > r.hpLag) r.hpLag = f;
    if (r.lastHp !== undefined && hp < r.lastHp) r.lagHold = 0.45; else r.lagHold = Math.max(0, (r.lagHold || 0) - dt);
    if (r.lagHold <= 0) r.hpLag += (f - r.hpLag) * Math.min(1, dt * 4);
    lg.scale.x = Math.max(0.001, r.hpLag); lg.position.x = -0.43 * (1 - r.hpLag);
    r.hpBar.scale.setScalar(f <= 0.25 ? 1 + 0.08 * Math.abs(Math.sin(performance.now() / 120)) : 1); // low health throbs
    fg.material.color.setHex(a.sh ? 0x66ccff : hp > 10 ? 0x4cd04c : hp > 5 ? 0xffc23b : 0xff3b3b);
    r.hpBar.visible = !a.ko; r.hpBar.position.set(r.pos.x, r.pos.y + 2.45 * r.model.root.scale.x, r.pos.z); r.hpBar.quaternion.copy(this.ctx.camera.quaternion);
    if (r.lastHp !== undefined && hp < r.lastHp) this.flashModel(r);
    r.lastHp = hp;
    r.model.root.visible = !a.ko;
    if (r.flashT > 0) { r.flashT -= dt; const k = Math.max(0, r.flashT / 0.2); r.model.mats.base.color.setRGB(1, 1 - 0.65 * k, 1 - 0.65 * k); r.model.mats.over.color.copy(r.model.mats.base.color); }
    this.statusFx(r.pos, a.st || null, dt);
  }
  statusFx(pos, s, dt) {
    if (!s) return; const fx = this.ctx.fx;
    if (s === 'stun' && Math.random() < dt * 14) { const a = performance.now() / 150 + Math.random(); fx.emit({ x: pos.x + Math.cos(a) * 0.45, y: pos.y + 2.05, z: pos.z + Math.sin(a) * 0.45, vx: -Math.sin(a) * 1.5, vy: 0, vz: Math.cos(a) * 1.5, life: 0.35, color: [1, 0.95, 0.3], grav: 0, drag: 0, glow: true }); }
    if (s === 'freeze' && Math.random() < dt * 18) fx.emit({ x: pos.x + (Math.random() - 0.5) * 0.8, y: pos.y + Math.random() * 1.9, z: pos.z + (Math.random() - 0.5) * 0.8, vx: 0, vy: -0.3, vz: 0, life: 0.6, color: [0.75, 0.92, 1], grav: 0, drag: 1, glow: true });
    if (s === 'burn' && Math.random() < dt * 22) fx.emit({ x: pos.x + (Math.random() - 0.5) * 0.6, y: pos.y + Math.random() * 1.8, z: pos.z + (Math.random() - 0.5) * 0.6, vx: 0, vy: 1.6, vz: 0, life: 0.45, color: Math.random() < 0.5 ? [1, 0.5, 0.1] : [1, 0.85, 0.3], grav: -1, drag: 1, glow: true });
    if (s === 'web' && Math.random() < dt * 6) fx.emit({ x: pos.x + (Math.random() - 0.5) * 0.7, y: pos.y + Math.random() * 1.6, z: pos.z + (Math.random() - 0.5) * 0.7, vx: 0, vy: -0.2, vz: 0, life: 0.8, color: [0.95, 0.95, 0.95], grav: 0, drag: 1, glow: false });
  }
  flashModel(r) { if (r && r.model) r.flashT = 0.2; }
  showMark(kill) { const m = this.mark; m.classList.toggle('kill', !!kill); m.style.transition = 'none'; m.style.opacity = 1; void m.offsetWidth; m.style.transition = 'opacity .25s .08s'; m.style.opacity = 0; }
  damageDir(src) {
    const p = this.ctx.me(), a = Math.atan2(src.x - p.pos.x, src.z - p.pos.z), rel = a - p.yaw; // 0 = straight ahead
    const d = document.createElement('div'); d.style.transform = `rotate(${(Math.PI - rel)}rad)`; this.dir.appendChild(d);
    requestAnimationFrame(() => { d.style.opacity = 1; setTimeout(() => { d.style.opacity = 0; setTimeout(() => d.remove(), 600); }, 250); });
  }
  number(pos, n) {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 32; const g = cv.getContext('2d');
    g.font = 'bold 26px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 4; g.strokeStyle = '#000';
    const txt = (Math.round(n * 2) / 2).toString(); g.strokeText(txt, 32, 17); g.fillStyle = n >= 5 ? '#ffb347' : '#fff'; g.fillText(txt, 32, 17);
    const t = new THREE.CanvasTexture(cv), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
    s.scale.set(0.8, 0.4, 1); s.position.copy(pos).add(V3((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5)); s.renderOrder = 12;
    this.ctx.scene.add(s); this.nums.push({ s, t: 0 });
  }
  removeRemote(id) { const p = this.proxies.get(id); if (p && p.r && p.r.hpBar) { this.ctx.scene.remove(p.r.hpBar); } this.proxies.delete(id); }
  reset() { this.hp = MAX_HP; this.st = {}; this.koT = 0; this.shield = 0; this.koEl.style.display = 'none'; }
}
const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const niceAb = ab => ab === 'punch' ? 'punch' : ab.replace(/([A-Z])/g, ' $1').toLowerCase();
