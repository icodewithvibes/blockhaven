// Central City, the Flash world: the runtime. The map is flashworld.js, the cast's skins flashskins.js, the chapters
// and their dialogue flashstory.js; props and camera moves were built in Blender (models/flash_*_blender.py).
// This file runs the people (the game's own animated PlayerModel), a dialogue box made for this world (portraits,
// typed text, choices, an over-the-shoulder camera), clues you examine, the objective HUD, the villains and the
// cutscene shots. Debug: __bh.flash (go(), stage, advance(n), play(name)).
import * as THREE from '../vendor/three.module.min.js';
import { PlayerModel, PX } from './skin.js';
import { SpeedForce } from './speedforce.js';
import { sfx } from './audio.js';
import { LOOKS, civilian, portrait } from './flashskins.js';
import { SPOTS, G as GY, centralProps } from './flashworld.js';
import { VoxProps } from './flashprops.js';
import { FaceRig, act, moodOf } from './flashface.js';
import { Director } from './flashcam.js';
const FACE_MODE = { flash: 'mouth', reverse: 'mouth', zoom: 'none' }; // masked looks: the mouth only, or no face rig
const VILLAIN_LOOK = new Set(['cold', 'heatwave', 'mardon', 'reverse', 'zoom', 'bully1', 'bully2', 'bully3']);
import { STORY, CAST } from './flashstory.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const ease = t => t * t * (3 - 2 * t);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const yawTo = (dx, dz) => Math.atan2(-dx, -dz); // the game's yaw: 0 faces -z

export class Flash {
  constructor(scene, ctx) {
    this.scene = scene; this.ctx = ctx; this.root = new THREE.Group(); scene.add(this.root);
    this.actors = new Map(); this.foes = []; this.clues = []; this.gates = []; this.fxList = [];
    this.skins = new Map(); this.portraits = new Map(); this.props = null; this.propsReq = null; this.cine = null;
    this.tipText = ''; this.dlg = null; this.wasHere = false; this.skinKey = null; this.fovOverride = 0; this.showMe = false;
    this.story = new STORY(this); this.vox = new VoxProps(this.root); this.dir = new Director(); this.cineDir = null; this.focus = null;
    this.buildUI();
    window.addEventListener('keydown', e => this.onKey(e), true);
    // in a cutscene, Enter / a click / a tap shows the next line sooner (Esc still skips the whole scene)
    const adv = e => { if (this.inScene && this.here() && (e.type !== 'keydown' || e.code === 'Enter' || e.code === 'KeyE')) this.cineAdv = true; };
    window.addEventListener('keydown', adv, true); window.addEventListener('pointerdown', adv, true);
    window.addEventListener('mousedown', e => this.onMouse(e), true);
    window.addEventListener('wheel', e => { if (this.dlg && this.dlg.choices) { this.dlg.sel = (this.dlg.sel + (e.deltaY > 0 ? 1 : -1) + this.dlg.choices.length) % this.dlg.choices.length; this.drawChoices(); } }, true);
  }
  here() { return this.ctx.dim() === 'central'; }
  get state() { const f = this.ctx.flags(); return f.fl || (f.fl = { stage: 0, seen: {}, clues: {}, gates: 0, laps: 0 }); }
  get stage() { return this.state.stage; }
  save() { this.ctx.save(); }

  // ================= the cast =================
  skin(look) { if (!this.skins.has(look)) this.skins.set(look, LOOKS[look] ? LOOKS[look]() : civilian(+look.slice(3) || 0)); return this.skins.get(look); }
  face(key) {
    if (!this.portraits.has(key)) { const c = CAST[key] || {}; this.portraits.set(key, c.look ? portrait(this.skin(c.look), c.color) : ''); }
    return this.portraits.get(key);
  }
  groundY(x, z, from = GY + 3) { const w = this.ctx.world(); if (!w) return GY + 1; for (let y = Math.floor(from); y > GY - 12; y--) if (w.isSolid(Math.floor(x), y, Math.floor(z))) return y + 1; return GY + 1; }
  // An actor: someone from the cast (or a passer-by) standing in the world. opt: y, yaw, scale, talk (async fn),
  // walkSpeed, pose, prop ('coldgun' | 'heatgun'), name.
  actor(id, look, x, z, opt = {}) {
    this.drop(id);
    const m = new PlayerModel(this.skin(look), false, opt.name || '');
    const a = { id, look, model: m, pos: V3(x, opt.y ?? this.groundY(x, z, opt.from), z), yaw: opt.yaw ?? 0, speed: 0, goal: null, path: null, run: false, pose: opt.pose || null,
      talk: opt.talk || null, scale: opt.scale || 1, name: opt.name || (CAST[id] && CAST[id].name) || '', bob: Math.random() * 6, prop: null, aim: 0 };
    m.root.scale.setScalar(a.scale); this.root.add(m.root);
    if (opt.prop) this.giveProp(a, opt.prop);
    this.actors.set(id, a); return a;
  }
  drop(id) { const a = this.actors.get(id); if (!a) return; if (a.face) a.face.dispose(); this.root.remove(a.model.root); a.model.dispose && a.model.dispose(); this.actors.delete(id); }
  dropAll(keep) { for (const id of [...this.actors.keys()]) if (!keep || !keep(id)) this.drop(id); }
  walkTo(a, x, z, run = false) { if (typeof a === 'string') a = this.actors.get(a); if (!a) return; a.goal = V3(x, 0, z); a.run = run; }
  lookAt(a, x, z) { if (typeof a === 'string') a = this.actors.get(a); if (a) a.faceTo = [x, z]; }
  giveProp(a, name) {
    if (!this.props) { this.loadProps().then(() => this.giveProp(a, name)); return; }
    const src = this.props[name]; if (!src) return;
    const lo = a.model.parts.rightArm.userData.lower, w = new THREE.Group(), g = src.clone();
    if (lo) { w.position.y = -lo.position.y; lo.add(w); } else a.model.parts.rightArm.add(w);
    g.scale.setScalar(1 / PX); g.rotation.x = -Math.PI / 2; g.position.set(-1, -10.5, 0); w.add(g); a.prop = w;
  }
  updateActors(dt) {
    const p = this.ctx.player();
    for (const a of this.actors.values()) {
      let sp = 0;
      if (a.track) { // driven by a cutscene shot
        const prev = a.pos.clone(); a.pos.copy(a.track()); const d = a.pos.clone().sub(prev); d.y = 0;
        sp = d.length() / Math.max(dt, 1e-3); if (sp > 0.05) a.yaw = yawTo(d.x, d.z);
      } else if (a.goal) {
        const dx = a.goal.x - a.pos.x, dz = a.goal.z - a.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.35) a.goal = null;
        else {
          sp = a.walkSpeed || (a.run ? 4.6 : 1.7) * (a.speedMul || 1); const st = Math.min(d, sp * dt);
          a.pos.x += dx / d * st; a.pos.z += dz / d * st; a.yaw += wrapA(yawTo(dx, dz) - a.yaw) * Math.min(1, dt * 10);
          const gy = this.groundY(a.pos.x, a.pos.z, a.pos.y + 1.2); if (Math.abs(gy - a.pos.y) < 1.6) a.pos.y += (gy - a.pos.y) * Math.min(1, dt * 12);
        }
      } else if (a.faceTo) a.yaw += wrapA(yawTo(a.faceTo[0] - a.pos.x, a.faceTo[1] - a.pos.z) - a.yaw) * Math.min(1, dt * 6);
      else if (a.talk && p && p.pos.distanceTo(a.pos) < 5) a.yaw += wrapA(yawTo(p.pos.x - a.pos.x, p.pos.z - a.pos.z) - a.yaw) * Math.min(1, dt * 4);
      if (a.sf) a.sf.update(dt, a.sfKind, a.pos, sp, a.sfColor, a.model, 1.8);
      a.model.root.position.copy(a.pos); a.model.root.visible = !a.hidden && !a.povHidden;
      a.model.animate(dt, { yaw: a.yaw, pitch: 0, speed: sp, moveYaw: a.yaw, sneak: !!a.sneak, swinging: false, pose: a.pose || (sp > 9 ? 'run' : null) });
      // the face and the acting: look at whoever is talking (or at you, close by), react, gesture
      if (!a.face && FACE_MODE[a.look] !== 'none' && a.model.parts.head) a.face = new FaceRig(a.model, FACE_MODE[a.look] || 'full');
      const fo = this.focus, near = p && p.pos.distanceTo(a.pos) < 6;
      let look = null;
      if (fo && fo.speaker === a) look = fo.listenerHead;
      else if (fo && fo.speakerHead && a.pos.distanceTo(fo.speakerHead) < 12) look = fo.speakerHead;
      else if (near && (a.talk || a.wander)) look = [p.pos.x, p.pos.y + 1.6, p.pos.z];
      if (look && look.isVector3) look = [look.x, look.y, look.z];
      if (a.face) a.face.update(dt, null);
      if (!a.lie) act(a, dt, look, sp > 0.3);
      if (a.aim > 0 || a.prop) { const r = a.model.parts.rightArm; r.rotation.set(-Math.PI / 2 * (a.aim || 0.15), 0, 0); }
      if (a.lie) { a.model.root.rotation.set(-Math.PI / 2, 0, 0); a.model.root.position.y += 0.35; }
    }
  }
  talkable() {
    const p = this.ctx.player(); if (!p) return null; let best = null, bd = 3.2;
    for (const a of this.actors.values()) if (a.talk && !a.hidden) { const d = Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z); if (d < bd && Math.abs(a.pos.y - p.pos.y) < 2.5) { bd = d; best = a; } }
    return best;
  }

  // ================= props from Blender =================
  loadProps() {
    if (this.propsReq) return this.propsReq;
    this.propsReq = fetch(new URL('../models/flash_props.json', import.meta.url)).then(r => r.json()).then(J => {
      this.props = {};
      for (const [name, parts] of Object.entries(J)) {
        const g = new THREE.Group();
        for (const pt of parts) {
          const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pt.p, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(pt.n, 3));
          const col = new THREE.Color(pt.c[0], pt.c[1], pt.c[2]);
          const mat = pt.e ? new THREE.MeshBasicMaterial({ color: col }) : new THREE.MeshStandardMaterial({ color: col, metalness: pt.m || 0, roughness: pt.m > 0.5 ? 0.32 : 0.7 });
          g.add(new THREE.Mesh(geo, mat));
        }
        this.props[name] = g;
      }
    }).catch(e => { console.warn('flash props', e); this.props = {}; });
    return this.propsReq;
  }
  placeProps() {
    if (this.placed || !this.props) return; this.placed = new THREE.Group(); this.root.add(this.placed);
    const put = (name, x, y, z, yaw = 0, s = 1) => { const src = this.props[name]; if (!src) return; const o = src.clone(); o.position.set(x, y, z); o.rotation.y = yaw; o.scale.setScalar(s); this.placed.add(o); return o; };
    const S = SPOTS.star;
    this.halo = put('halo', S.x + 0.5, GY + 15, S.z + 0.5);
    put('console', SPOTS.cortex[0] + 0.5, SPOTS.cortex[2], SPOTS.cortex[1] - 3.5, 0);
    put('treadmill', SPOTS.treadmill[0] + 0.5, GY + 1.02, SPOTS.treadmill[1] + 0.5, Math.PI / 2);
    for (const [dx, yaw] of [[-7, 0], [7, Math.PI]]) put('cruiser', SPOTS.ccpdDoor[0] + dx, GY + 1, SPOTS.ccpdDoor[1] + 6, yaw + Math.PI / 2);
    // parked cars along the downtown kerbs
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
      const h = Math.abs(Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1; if (h > 0.45) continue;
      const cx = i * 48, cz = j * 48 + 20.6; if (cx > 70 || Math.abs(cx) > 160) continue;
      put(h < 0.12 ? 'cruiser' : 'truck', cx + (h * 30 - 15), GY + 1, cz, Math.PI / 2, h < 0.12 ? 1 : 0.8);
    }
    put('truck', 87, GY + 1, 118, 0); // the armoured truck on the bridge (Captain Cold's job)
  }

  // ================= UI: the dialogue box, the objective, the boss bar =================
  buildUI() {
    const css = document.createElement('style');
    css.textContent = `
#flUI { position: fixed; inset: 0; pointer-events: none; z-index: 41; font-family: system-ui, sans-serif; }
#flUI .obj { position: absolute; left: 18px; top: 86px; max-width: min(360px, 70vw); color: #fff; opacity: 0; transition: opacity .4s; }
#flUI .obj.on { opacity: 1; }
#flUI .obj .ch { font: 800 11px/1 system-ui; letter-spacing: .22em; color: #ffcf33; text-transform: uppercase; text-shadow: 0 1px 0 #000; }
#flUI .obj .tx { margin-top: 5px; font: 700 15px/1.3 system-ui; text-shadow: 0 2px 0 #000, 0 0 6px #000; padding-left: 10px; border-left: 3px solid #e0281e; }
#flUI .obj .ds { margin-top: 3px; padding-left: 13px; font: 600 12px system-ui; color: #ffd966; text-shadow: 0 1px 0 #000; }
#flUI .tip { position: absolute; left: 50%; top: 58%; transform: translateX(-50%); padding: 6px 14px; border-radius: 20px; background: rgba(10,10,14,.72); border: 1px solid #ffcf33; color: #fff; font: 700 14px system-ui; display: none; pointer-events: auto; }
#flUI .tip b { color: #ffcf33; }
#flUI .dlg { position: absolute; left: 50%; bottom: 4vh; transform: translate(-50%, 30px); width: min(820px, 94vw); opacity: 0; visibility: hidden; transition: opacity .25s, transform .25s, visibility .25s; pointer-events: none; }
#flUI .dlg.on { opacity: 1; visibility: visible; pointer-events: auto; transform: translate(-50%, 0); }
#flUI .dlg .box { position: relative; display: flex; gap: 14px; padding: 14px 16px 14px 14px; background: linear-gradient(180deg, rgba(18,16,22,.92), rgba(8,8,12,.94)); border: 1px solid rgba(255,207,51,.45); border-radius: 12px; box-shadow: 0 10px 30px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.06); }
#flUI .dlg .box::before { content: ''; position: absolute; left: 0; top: 10px; bottom: 10px; width: 4px; border-radius: 2px; background: var(--c, #ffcf33); }
#flUI .dlg img { width: 84px; height: 84px; border-radius: 10px; background: #000; image-rendering: pixelated; flex: none; border: 2px solid var(--c, #ffcf33); }
#flUI .dlg .who { font: 800 13px/1 system-ui; letter-spacing: .16em; text-transform: uppercase; color: var(--c, #ffcf33); }
#flUI .dlg .role { font: 600 11px system-ui; color: rgba(255,255,255,.5); margin-left: 8px; letter-spacing: .05em; text-transform: none; }
#flUI .dlg .txt { margin-top: 7px; color: #f4f4f4; font: 500 clamp(15px, 2vw, 18px)/1.4 system-ui; min-height: 2.8em; }
#flUI .dlg .txt.thought { font-style: italic; color: #b9d8ff; }
#flUI .dlg .next { position: absolute; right: 14px; bottom: 9px; font: 700 12px system-ui; color: rgba(255,255,255,.55); animation: flb 1s infinite; }
@keyframes flb { 50% { opacity: .3; } }
#flUI .dlg .ch { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; }
#flUI .dlg .ch div { padding: 8px 12px; border-radius: 8px; background: rgba(255,255,255,.06); border: 1px solid rgba(255,255,255,.1); color: #eee; font: 600 15px system-ui; cursor: pointer; }
#flUI .dlg .ch div.sel { background: rgba(224,40,30,.35); border-color: #ffcf33; color: #fff; }
#flUI .dlg .ch div i { font-style: normal; color: #ffcf33; margin-right: 8px; }
#flUI .boss { position: absolute; left: 50%; top: 16px; transform: translateX(-50%); width: min(520px, 80vw); display: none; text-align: center; }
#flUI .boss .n { font: 900 15px system-ui; letter-spacing: .2em; color: #fff; text-shadow: 0 2px 0 #000; }
#flUI .boss .bar { margin-top: 5px; height: 10px; border-radius: 5px; background: rgba(0,0,0,.6); border: 1px solid rgba(255,255,255,.3); overflow: hidden; }
#flUI .boss .bar i { display: block; height: 100%; width: 100%; background: linear-gradient(90deg, var(--c, #e0281e), #ffcf33); transition: width .2s; }
#flUI .boss .hint { margin-top: 4px; font: 600 12px system-ui; color: #ffd966; text-shadow: 0 1px 0 #000; }
#flUI .case { position: absolute; right: 18px; top: 86px; width: 230px; padding: 10px 12px; border-radius: 10px; background: rgba(12,12,16,.75); border: 1px solid rgba(255,207,51,.35); color: #eee; font: 600 12px/1.45 system-ui; display: none; }
#flUI .case b { display: block; font: 800 11px system-ui; letter-spacing: .18em; color: #ffcf33; margin-bottom: 4px; }
#flUI .case .ok { color: #7fe07f; } #flUI .case .no { color: rgba(255,255,255,.4); }
#flUI .meter { position: absolute; left: 50%; bottom: 120px; transform: translateX(-50%); font: 900 28px system-ui; color: #ffcf33; text-shadow: 0 2px 0 #000, 0 0 16px #e0281e; display: none; }
#flUI .meter small { display: block; font: 700 12px system-ui; color: #fff; text-align: center; letter-spacing: .15em; }
#flUI .nav { position: absolute; left: 0; top: 0; transform: translate(-50%, -100%); display: none; text-align: center; white-space: nowrap; }
#flUI .nav .ar { display: block; margin: 0 auto; width: 0; height: 0; border-left: 9px solid transparent; border-right: 9px solid transparent; border-top: 14px solid #ffcf33; filter: drop-shadow(0 1px 1px #000) drop-shadow(0 0 4px #e0281e); }
#flUI .nav.off .ar { border-top: 0; border-bottom: 16px solid #ffcf33; }
#flUI .nav b { display: block; font: 800 12px system-ui; color: #fff; text-shadow: 0 1px 0 #000, 0 0 4px #000; letter-spacing: .04em; }
#flUI .nav span { display: block; font: 700 11px system-ui; color: #ffd966; text-shadow: 0 1px 0 #000; }
#flUI .newobj { position: absolute; left: 50%; top: 25%; transform: translateX(-50%) scale(.96); text-align: center; opacity: 0; transition: opacity .35s, transform .35s; pointer-events: none; max-width: 86vw; }
#flUI .newobj.on { opacity: 1; transform: translateX(-50%) scale(1); }
#flUI .newobj small { display: block; font: 800 12px system-ui; letter-spacing: .3em; color: #ffcf33; text-shadow: 0 1px 0 #000; }
#flUI .newobj div { margin-top: 6px; padding: 8px 18px; border-radius: 8px; background: rgba(10,10,14,.7); border: 1px solid rgba(255,207,51,.5); font: 700 clamp(15px, 2.2vw, 20px)/1.3 system-ui; color: #fff; }
#flUI.cine > :not(.dlg), #flUI.talk > .obj, #flUI.talk > .tip, #flUI.talk > .nav, #flUI.talk > .newobj { visibility: hidden !important; }
#hud.flDlg > :not(#bubbles) { visibility: hidden !important; }
@media (max-width: 700px) { #flUI .dlg img { width: 56px; height: 56px; } #flUI .case { display: none !important; } }`;
    document.head.appendChild(css);
    const el = this.ui = document.createElement('div'); el.id = 'flUI';
    el.innerHTML = `<div class="obj"><div class="ch"></div><div class="tx"></div><div class="ds"></div></div><div class="tip"></div>
<div class="nav"><b></b><span></span><i class="ar"></i></div><div class="newobj"><small>NEW OBJECTIVE</small><div></div></div>
<div class="boss"><div class="n"></div><div class="bar"><i></i></div><div class="hint"></div></div><div class="case"></div><div class="meter"></div>
<div class="dlg"><div class="box"><img alt=""><div style="flex:1;min-width:0"><div class="who"></div><div class="txt"></div><div class="ch"></div></div><div class="next">▸ Space</div></div></div>`;
    document.body.appendChild(el);
    const q = s => el.querySelector(s);
    this.el = { obj: q('.obj'), ch: q('.obj .ch'), tx: q('.obj .tx'), ds: q('.obj .ds'), tip: q('.tip'), nav: q('.nav'), navB: q('.nav b'), navD: q('.nav span'), newobj: q('.newobj'), newobjT: q('.newobj div'), boss: q('.boss'), bossN: q('.boss .n'), bossBar: q('.boss .bar i'), bossHint: q('.boss .hint'),
      case: q('.case'), meter: q('.meter'), dlg: q('.dlg'), img: q('.dlg img'), who: q('.dlg .who'), txt: q('.dlg .txt'), choices: q('.dlg .ch'), next: q('.dlg .next') };
    this.el.dlg.addEventListener('click', e => { const d = e.target.closest('.ch div'); if (d && this.dlg && this.dlg.choices) { this.dlg.sel = +d.dataset.i; this.advance(); } else this.advance(); });
    this.el.tip.addEventListener('click', () => this.key());
  }
  setObjective(ch, tx) { if (tx && (!this.obj || this.obj.tx !== tx)) this.objNew = { tx, t: 0 }; this.obj = tx ? { ch, tx } : null; this.el.ch.textContent = ch || ''; this.el.tx.textContent = tx || ''; this.el.obj.classList.toggle('on', !!tx); }
  // ---- the dialogue: say() types a line and waits; ask() offers choices and returns the index picked ----
  say(who, text, opt = {}) { return this.open(who, text, null, opt); }
  ask(who, text, choices, opt = {}) { return this.open(who, text, choices, opt); }
  think(text) { return this.open('barry', text, null, { thought: true }); }
  open(who, text, choices, opt) {
    if (this.talkStage !== undefined && this.talkStage !== this.story.stage) return new Promise(() => { }); // the chapter moved on: drop the rest of that conversation
    const mood = opt.mood || moodOf(text, who); text = text.replace(/^\s*\((\w+)\)\s*/, (m, w) => moodOf(m, '') === w ? '' : m);
    return new Promise(res => {
      const c = CAST[who] || { name: who, color: '#ffcf33' };
      if (this.dlg && this.dlg.res) this.dlg.res(-1);
      this.dlg = { who, text, choices, sel: 0, res, shown: 0, t: 0, done: false, thought: !!opt.thought, speaker: opt.at || this.actors.get(who) || (/barry/.test(who) ? null : this.lastSpeaker), me: /barry/.test(who) };
      if (this.dlg.speaker) this.lastSpeaker = this.dlg.speaker; else if (this.dlg.me) this.dlg.speaker = this.lastSpeaker;
      // the speaker's face says it, with feeling; the camera picks a shot for it
      const face = this.dlg.me ? this.meRig() : this.dlg.speaker && this.dlg.speaker.face;
      if (face) { face.setMood(mood, 6); if (!opt.thought) face.talk(text); }
      this.dir.line(this.dlg.me ? 'me' : who, mood, VILLAIN_LOOK.has(CAST[who] && CAST[who].look || who), this.story.kid && this.story.kid());
      const E = this.el; E.dlg.style.setProperty('--c', c.color); E.img.src = this.face(who) || ''; E.img.style.display = E.img.src ? '' : 'none';
      E.who.innerHTML = ''; E.who.textContent = c.name; if (c.role) { const r = document.createElement('span'); r.className = 'role'; r.textContent = c.role; E.who.appendChild(r); }
      E.txt.textContent = ''; E.txt.classList.toggle('thought', !!opt.thought); E.choices.innerHTML = ''; E.next.style.display = 'none';
      E.dlg.classList.add('on'); this.holdOn(true); sfx('select', { vol: 0.5 });
    });
  }
  drawChoices() {
    const d = this.dlg, E = this.el; if (!d || !d.choices) return;
    E.choices.innerHTML = ''; d.choices.forEach((t, i) => { const r = document.createElement('div'); r.dataset.i = i; r.className = i === d.sel ? 'sel' : ''; const n = document.createElement('i'); n.textContent = i + 1; r.appendChild(n); r.appendChild(document.createTextNode(t)); E.choices.appendChild(r); });
  }
  advance() {
    const d = this.dlg; if (!d) return;
    if (!d.done) { d.shown = d.text.length; return; } // first press finishes the typing
    const r = d.res, v = d.choices ? d.sel : 0; this.dlg = null; sfx('click', { vol: 0.5 });
    // the box stays up between lines (no flicker); it closes a moment later unless another line arrives
    setTimeout(() => { if (!this.dlg) { this.el.dlg.classList.remove('on'); this.holdOn(false); } }, 120);
    r(v);
  }
  closeDialogue() { if (this.dlg) { this.dlg = null; } this.el.dlg.classList.remove('on'); this.holdOn(false); }
  updateDialogue(dt) {
    const d = this.dlg; if (!d) return;
    if (!d.done) {
      d.t += dt; const before = Math.floor(d.shown); d.shown = Math.min(d.text.length, d.shown + dt * 55);
      if (Math.floor(d.shown) > before && Math.floor(d.shown) % 3 === 0 && !d.thought) sfx('hover', { vol: 0.35 });
      this.el.txt.textContent = d.text.slice(0, Math.floor(d.shown));
      if (d.shown >= d.text.length) { d.done = true; if (d.choices) this.drawChoices(); else this.el.next.style.display = ''; }
    }
  }
  holdOn(on) { if (this.held === on) return; this.held = on; this.ctx.hold(on); document.getElementById('hud')?.classList.toggle('flDlg', on && !this.ctx.cine()); }
  onKey(e) {
    if (!this.dlg) return;
    const k = e.code;
    if (this.dlg.choices && this.dlg.done) {
      const n = parseInt(e.key, 10); if (n >= 1 && n <= this.dlg.choices.length) { this.dlg.sel = n - 1; this.drawChoices(); this.advance(); e.preventDefault(); e.stopPropagation(); return; }
      if (k === 'KeyW' || k === 'ArrowUp') { this.dlg.sel = (this.dlg.sel + this.dlg.choices.length - 1) % this.dlg.choices.length; this.drawChoices(); }
      if (k === 'KeyS' || k === 'ArrowDown') { this.dlg.sel = (this.dlg.sel + 1) % this.dlg.choices.length; this.drawChoices(); }
    }
    if (['Space', 'Enter', 'KeyH', 'KeyE', 'NumpadEnter'].includes(k) && !e.repeat) this.advance();
    if (k !== 'Escape') { e.preventDefault(); e.stopPropagation(); }
  }
  onMouse(e) { if (this.dlg && e.button === 0 && !e.target.closest('#flUI')) { this.advance(); e.preventDefault(); e.stopPropagation(); } }

  // ================= clues =================
  // A clue: a glint in the world you walk up to and examine (H). The camera moves in close, Barry reads it.
  clue(id, x, y, z, label, lines, opt = {}) {
    if (this.clues.find(c => c.id === id)) return;
    const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0xffd94a, transparent: true, opacity: 0.85, depthWrite: false });
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), mat); gem.position.y = 0.55; g.add(gem);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.5, 32), new THREE.MeshBasicMaterial({ color: 0xffd94a, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; g.add(ring);
    if (opt.mesh) g.add(opt.mesh); else if (['boot', 'receipt', 'lock'].includes(id)) g.add(this.evidence(id));
    g.position.set(x, y, z); this.root.add(g);
    this.clues.push({ id, g, gem, ring, x, y, z, label, lines, onFound: opt.onFound });
  }
  // Evidence you can actually see in the close-up, painted on small canvases.
  evidence(kind) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), g2 = new THREE.Group();
    const plane = (w, h, op = 1) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); };
    if (kind === 'boot') { // a grease puddle with a heavy tread print and grey clay in the lugs
      g.fillStyle = 'rgba(20,18,14,0.75)'; g.beginPath(); g.ellipse(64, 64, 58, 46, 0.3, 0, 7); g.fill();
      g.fillStyle = 'rgba(60,54,40,0.6)'; g.beginPath(); g.ellipse(52, 70, 22, 14, 0.2, 0, 7); g.fill();
      g.save(); g.translate(68, 60); g.rotate(-0.4); g.fillStyle = '#0c0b09'; g.beginPath(); g.ellipse(0, -18, 15, 24, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(0, 26, 12, 14, 0, 0, 7); g.fill();
      g.fillStyle = '#8a8a86'; for (let i = -3; i <= 3; i++) for (const x of [-8, 0, 8]) g.fillRect(x - 2, -18 + i * 6, 4, 2); for (let i = 0; i < 3; i++) g.fillRect(-7, 20 + i * 5, 14, 2); g.restore();
      const m = plane(1.3, 1.3, 0.95); m.rotation.x = -Math.PI / 2; m.position.y = 0.02; g2.add(m);
    } else if (kind === 'receipt') { // half a till receipt, curled, lying on the asphalt
      g.fillStyle = '#f2efe6'; g.beginPath(); g.moveTo(30, 6); g.lineTo(98, 6); for (let x = 98; x >= 30; x -= 8) g.lineTo(x, 112 + (x / 8 % 2 ? 8 : 0)); g.fill();
      g.fillStyle = '#3a3a3a'; g.font = 'bold 9px monospace'; g.fillText('PIER 4 HARDWARE', 34, 20); g.font = '8px monospace';
      ['2 COFFEE    4.50', 'DRILL BITS 18.99', 'HSS 6MM  x1', '', 'TOTAL     23.49', '  THANK YOU'].forEach((t, i) => g.fillText(t, 34, 36 + i * 11));
      const m = plane(0.32, 0.32); m.rotation.set(-Math.PI / 2, 0, 0.5); m.position.y = 0.025; g2.add(m);
    } else if (kind === 'lock') { // the back door's lock plate, drilled through three times
      g.fillStyle = '#9aa0a8'; g.fillRect(28, 10, 72, 108); g.fillStyle = '#c8ccd2'; g.fillRect(28, 10, 72, 6);
      g.fillStyle = '#5a6068'; g.beginPath(); g.arc(64, 50, 14, 0, 7); g.fill();
      for (const [x, y] of [[54, 44], [72, 46], [63, 60]]) { g.fillStyle = '#101010'; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); g.strokeStyle = '#e8e8e8'; g.lineWidth = 1; g.stroke(); }
      g.fillStyle = 'rgba(200,200,200,0.8)'; for (let i = 0; i < 20; i++) g.fillRect(40 + Math.random() * 50, 100 + Math.random() * 14, 2, 1);
      const m = plane(0.28, 0.42); m.position.set(0, 1.05, 0); m.rotation.y = Math.PI / 2; g2.add(m);
    }
    return g2;
  }
  clearClues() { for (const c of this.clues) this.root.remove(c.g); this.clues = []; }
  nearClue() { const p = this.ctx.player(); if (!p) return null; for (const c of this.clues) if (!this.state.clues[c.id] && Math.hypot(c.x - p.pos.x, c.z - p.pos.z) < 2.2 && Math.abs(c.y - p.pos.y) < 2.5) return c; return null; }
  async examine(c) {
    const p = this.ctx.player();
    const hy = c.id === 'lock' ? 1.05 : 0; c.gem.visible = false; c.ring.visible = false;
    this.closeUp = { pos: V3(c.x + (p.pos.x - c.x) * 0.3, c.y + hy + (hy ? 0.1 : 0.9), c.z + (p.pos.z - c.z) * 0.3), look: V3(c.x, c.y + hy, c.z) };
    sfx('pickup', { vol: 0.6 });
    for (const l of c.lines) await this.think(l);
    this.closeUp = null; this.state.clues[c.id] = true; this.save();
    this.ctx.toast('Clue logged: ' + c.label);
    if (c.onFound) c.onFound();
    this.story.refresh();
  }
  drawCase(title, items) {
    const E = this.el.case; if (!title) { E.style.display = 'none'; return; }
    E.innerHTML = ''; const b = document.createElement('b'); b.textContent = title; E.appendChild(b);
    for (const [id, label] of items) { const d = document.createElement('div'); const ok = this.state.clues[id]; d.className = ok ? 'ok' : 'no'; d.textContent = (ok ? '✔ ' : '• ') + (ok ? label : '???'); E.appendChild(d); }
    E.style.display = 'block';
  }

  // ================= lightning gates (the first run) =================
  setGates(list) {
    for (const g of this.gates) this.root.remove(g.m); this.gates = [];
    list.forEach(([x, z], i) => {
      const y = this.groundY(x, z, GY + 3) + 2.2, m = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.12, 8, 40), new THREE.MeshBasicMaterial({ color: i ? 0xffcf33 : 0xffffff, transparent: true, opacity: 0.9 }));
      m.position.set(x, y, z); const nx = list[i + 1] || list[i - 1]; m.rotation.y = Math.atan2(nx[0] - x, nx[1] - z); this.root.add(m); this.gates.push({ m, x, y, z });
    });
  }

  // ================= villains =================
  // A villain: one of the cast with hit points, an attack pattern and a weak moment. kind: cold | heat | mardon | reverse | zoom.
  foe(kind, x, z, opt = {}) {
    const look = { cold: 'cold', heat: 'heatwave', mardon: 'mardon', reverse: 'reverse', zoom: 'zoom' }[kind];
    const a = this.actor('foe_' + kind, look, x, z, { prop: kind === 'cold' ? 'coldgun' : kind === 'heat' ? 'heatgun' : null, ...opt });
    const hp = opt.hp || { cold: 140, heat: 150, mardon: 170, reverse: 260, zoom: 340 }[kind];
    if (kind === 'cold' || kind === 'heat') a.walkSpeed = 3.2;
    const m = Object.assign(a, { flFoe: true, kind, hp, maxHp: hp, h: 1.8, w: 0.8, deadT: -1, st: 'idle', t: 1.5, hurtT: 0, stun: 0, name: CAST[kind]?.name || kind, vel: V3(), local: true, isBoss: true });
    if (kind === 'reverse' || kind === 'zoom') { m.sf = new SpeedForce(this.scene, this.ctx.fx, this.ctx.after, {}); m.sfKind = kind === 'reverse' ? 'speed:reverseflash' : 'speed:zoom'; m.sfColor = kind === 'reverse' ? [1, 0.15, 0.1] : [0.4, 0.7, 1]; }
    this.foes.push(m); return m;
  }
  raycast(o, dir, maxD) {
    if (!this.here()) return null; let best = null, bd = maxD;
    for (const m of this.foes) {
      if (m.deadT >= 0 || m.pos.distanceTo(o) > maxD + 3) continue;
      const min = [m.pos.x - 0.45, m.pos.y, m.pos.z - 0.45], max = [m.pos.x + 0.45, m.pos.y + m.h, m.pos.z + 0.45], oo = [o.x, o.y, o.z], dd = [dir.x, dir.y, dir.z];
      let t0 = 0, t1 = bd, ok = true;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(dd[i]) < 1e-8) { if (oo[i] < min[i] || oo[i] > max[i]) { ok = false; break; } continue; }
        let a = (min[i] - oo[i]) / dd[i], b = (max[i] - oo[i]) / dd[i]; if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 < bd) { bd = t0; best = m; }
    }
    return best ? { mob: best, dist: bd, m: best } : null;
  }
  near(x, y, z, r) { if (!this.here()) return []; return this.foes.filter(m => m.deadT < 0 && Math.hypot(m.pos.x - x, m.pos.y + m.h / 2 - y, m.pos.z - z) < r + 0.5); }
  hit(m, dmg, knock, from) {
    if (!m || m.deadT >= 0 || m.invuln) return;
    const p = this.ctx.player();
    // speedsters see most blows coming: they only land while he's stunned, or when you hit him at speed
    if ((m.kind === 'reverse' || m.kind === 'zoom') && m.stun <= 0 && (p.speed || 0) < 22 && Math.random() < 0.75) { this.blink(m, true); this.ctx.toast('Too slow. Hit him while he recovers, or at speed.'); return; }
    if (m.kind === 'mardon' && m.storm) { this.ctx.toast('The wind throws you back. Run laps to break the twister!'); return; }
    m.hp = Math.max(0, m.hp - dmg); m.hurtT = 0.25; sfx('punch', { at: m.pos });
    if (knock && from) { const d = m.pos.clone().sub(V3(from[0], m.pos.y, from[2])); d.y = 0; if (d.lengthSq() > 1e-4) m.pos.addScaledVector(d.normalize(), Math.min(2.5, knock * 0.08)); }
    if (m.hp <= 0) { m.deadT = 0; m.st = 'down'; this.story.foeDown(m); }
  }
  blink(m, dodge) { // a speedster flickers away: an after-image where he was, lightning, then he's somewhere else
    const p = this.ctx.player(), a = Math.random() * Math.PI * 2, r = dodge ? 5 : 3;
    this.ctx.after?.spawn(m.model, m.sfColor || [1, 0.2, 0.1]);
    m.pos.set(p.pos.x + Math.cos(a) * r, 0, p.pos.z + Math.sin(a) * r); m.pos.y = this.groundY(m.pos.x, m.pos.z, p.pos.y + 2);
    sfx('pw_whoosh', { at: m.pos });
  }
  updateFoes(dt) {
    const p = this.ctx.player(), fx = this.ctx.fx; let shown = null;
    for (const m of this.foes) {
      if (m.deadT >= 0) { m.deadT += dt; m.pose = 'sit'; if (m.sf) m.sf.update(dt, null, m.pos, 0, m.sfColor, m.model); continue; }
      if (m.pos.distanceTo(p.pos) < 60) shown = shown || m;
      m.hurtT = Math.max(0, m.hurtT - dt); m.stun = Math.max(0, m.stun - dt);
      const dx = p.pos.x - m.pos.x, dz = p.pos.z - m.pos.z, d = Math.hypot(dx, dz) || 1, eye = V3(m.pos.x, m.pos.y + 1.45, m.pos.z), me = V3(p.pos.x, p.pos.y + 1.2, p.pos.z);
      m.faceTo = null; m.yaw += wrapA(yawTo(dx, dz) - m.yaw) * Math.min(1, dt * 6);
      m.t -= dt;
      if (m.kind === 'cold' || m.kind === 'heat') {
        const ice = m.kind === 'cold', col = ice ? [0.55, 0.85, 1] : [1, 0.5, 0.1];
        // keep 8-14 m away, strafe, then charge the gun (it glows) and fire a long beam
        if (m.st === 'idle') { m.aim = 0.2; const want = d < 8 ? -1 : d > 14 ? 1 : 0, side = Math.sin(performance.now() / 900 + (ice ? 0 : 2));
          this.walkTo(m, m.pos.x + (dx / d) * want * 3 + (-dz / d) * side * 3, m.pos.z + (dz / d) * want * 3 + (dx / d) * side * 3);
          if (m.t <= 0) { m.st = 'charge'; m.t = 0.9; m.goal = null; sfx(ice ? 'pw_ice' : 'fire_ignite', { at: m.pos }); } }
        else if (m.st === 'charge') { m.aim = 1; if (Math.random() < 0.5) fx.burst(eye.x - dx / d * -0.6, eye.y, eye.z - dz / d * -0.6, col, 2, 1); if (m.t <= 0) { m.st = 'fire'; m.t = 1.4; m.dir = me.clone().sub(eye).normalize(); } }
        else if (m.st === 'fire') {
          m.aim = 1; const want = me.clone().sub(eye).normalize(); m.dir.lerp(want, Math.min(1, dt * 1.6)).normalize(); // it tracks you, slowly: keep moving
          const end = eye.clone().addScaledVector(m.dir, 26); fx.beam(eye, end, col, ice ? 0.16 : 0.22, 0.06);
          if (!ice && Math.random() < 0.6) fx.burst(end.x, end.y, end.z, col, 3, 2);
          const rel = me.clone().sub(eye), along = rel.dot(m.dir); if (along > 0 && along < 26 && rel.addScaledVector(m.dir, -along).length() < 1.0) { m.tick = (m.tick || 0) - dt; if (m.tick <= 0) { m.tick = 0.3; this.ctx.hurt(ice ? 2 : 3, [m.pos.x, m.pos.y, m.pos.z], 2); if (ice) { p.vel.multiplyScalar(0.3); } } }
          if (m.t <= 0) { m.st = 'idle'; m.t = 2.2 + Math.random(); m.aim = 0.2; m.stun = 1.2; this.bossHint(ice ? 'His gun needs a second to cool. Now!' : 'Venting heat. Get in close!'); }
        }
      } else if (m.kind === 'mardon') {
        m.pose = 'float'; m.pos.y += ((this.mardonY || m.pos.y) - m.pos.y) * dt;
        if (m.storm) { // the twister: you have to run rings round it to unwind it
          this.updateTwister(dt, m);
        } else if (m.t <= 0) { // lightning from the sky: a ring shows where it'll land, then it lands
          m.t = 1.6; const tx = p.pos.x + p.vel.x * 0.6, tz = p.pos.z + p.vel.z * 0.6, ty = this.groundY(tx, tz, p.pos.y + 3);
          fx.ring(tx, ty + 0.1, tz, [0.6, 0.8, 1], 2.4, 0.9);
          setTimeout(() => { if (m.deadT >= 0 || !this.here()) return; fx.bolt(V3(tx, ty + 30, tz), V3(tx, ty, tz), [0.75, 0.85, 1], 0.3, 1.2, 3); sfx('thunder', { at: V3(tx, ty, tz) }); this.ctx.shake(0.3);
            if (Math.hypot(p.pos.x - tx, p.pos.z - tz) < 2.6) this.ctx.hurt(4, [tx, ty, tz], 6); }, 900);
          if (m.hp < m.maxHp * 0.5 && !m.stormed2) { m.stormed2 = true; this.startTwister(m); }
        }
      } else { // Reverse-Flash and Zoom: circle you at speed, then blink in for a vibrating-hand strike you can see coming
        const zoom = m.kind === 'zoom';
        if (m.st === 'idle') {
          m.orbit = (m.orbit || 0) + dt * (zoom ? 1.7 : 1.4); const r = 9 + Math.sin(m.orbit * 0.7) * 3;
          m.walkSpeed = 30; this.walkTo(m, p.pos.x + Math.cos(m.orbit) * r, p.pos.z + Math.sin(m.orbit) * r, true);
          if (m.t <= 0) { m.st = 'wind'; m.t = zoom ? 0.6 : 0.8; m.goal = null; this.blink(m); sfx('pw_electric', { at: m.pos }); this.bossHint('Vibrating hand! Dodge — move!'); }
        } else if (m.st === 'wind') { m.aim = 1; fx.burst(eye.x, eye.y - 0.2, eye.z, m.sfColor, 3, 3); if (m.t <= 0) { m.st = 'strike'; m.t = 0.15; m.from = p.pos.clone(); } }
        else if (m.st === 'strike') {
          if (m.t <= 0) {
            const missed = p.pos.distanceTo(m.from) > 2.2 || d > 3.6; m.aim = 0;
            if (!missed) this.ctx.hurt(zoom ? 6 : 5, [m.pos.x, m.pos.y, m.pos.z], 12); else this.bossHint('He missed: he\'s open. Hit him!');
            fx.ring(m.pos.x, m.pos.y + 1, m.pos.z, m.sfColor, 3, 0.4); m.st = 'stun'; m.t = missed ? 2.2 : 1.0; m.stun = m.t;
          }
        } else if (m.st === 'stun') { m.pose = null; if (m.t <= 0) { m.st = 'idle'; m.t = (zoom ? 2.4 : 3) + Math.random() * 1.5; } }
        if (zoom && m.hp < m.maxHp * 0.5 && m.st === 'idle' && Math.random() < dt * 0.5) { // phase two: he throws lightning
          fx.bolt(eye, me, [0.5, 0.75, 1], 0.25, 0.8, 2); sfx('zap', { at: m.pos }); if (Math.random() < 0.5) this.ctx.hurt(3, [m.pos.x, m.pos.y, m.pos.z], 4);
        }
      }
      if (m.hurtT > 0) m.model.root.position.x += (Math.random() - 0.5) * 0.05;
    }
    const E = this.el;
    if (shown) { E.boss.style.display = 'block'; E.bossN.textContent = shown.name.toUpperCase(); E.bossBar.style.width = (100 * shown.hp / shown.maxHp) + '%'; E.boss.style.setProperty('--c', CAST[shown.kind]?.color || '#e0281e'); }
    else E.boss.style.display = 'none';
  }
  bossHint(t) { this.el.bossHint.textContent = t; clearTimeout(this.hintT); this.hintT = setTimeout(() => { this.el.bossHint.textContent = ''; }, 2500); }
  clearFoes() { for (const m of this.foes) { if (m.sf) m.sf.dispose(); this.drop(m.id); } this.foes = []; this.el.boss.style.display = 'none'; this.stopTwister(); }
  // ---- Weather Wizard's twister: a funnel of debris. Five laps round it at speed unwinds it ----
  startTwister(m) {
    m.storm = true; this.state.laps = 0; this.lapAng = null; this.lapAcc = 0;
    const N = 260, geo = new THREE.BufferGeometry(), pos = new Float32Array(N * 3); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.tw = { m, pts: new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x9aa6b8, size: 0.45, transparent: true, opacity: 0.8, depthWrite: false })), N, seed: Array.from({ length: N }, () => [Math.random(), Math.random() * Math.PI * 2]) };
    this.root.add(this.tw.pts); this.bossHint('Run laps round the twister — fast!'); sfx('pw_whoosh', { at: m.pos });
  }
  stopTwister() { if (this.tw) { this.root.remove(this.tw.pts); this.tw = null; } this.el.meter.style.display = 'none'; }
  updateTwister(dt, m) {
    const T = this.tw; if (!T) return; T.t = (T.t || 0) + dt; const a = T.pts.geometry.attributes.position.array, p = this.ctx.player();
    for (let i = 0; i < T.N; i++) { const [h, ph] = T.seed[i], r = 1 + h * 7, ang = ph + T.t * (5 - h * 3); a[i * 3] = m.pos.x + Math.cos(ang) * r; a[i * 3 + 1] = m.pos.y - 6 + h * 26; a[i * 3 + 2] = m.pos.z + Math.sin(ang) * r; }
    T.pts.geometry.attributes.position.needsUpdate = true;
    const dx = p.pos.x - m.pos.x, dz = p.pos.z - m.pos.z, d = Math.hypot(dx, dz);
    if (d < 6) { p.vel.x += dx / d * 30 * dt; p.vel.z += dz / d * 30 * dt; } // the wind throws you out
    const ang = Math.atan2(dz, dx);
    if (d < 26 && (p.speed || 0) > 12) { if (this.lapAng != null) this.lapAcc += Math.abs(wrapA(ang - this.lapAng)); }
    this.lapAng = ang; const laps = Math.floor(this.lapAcc / (Math.PI * 2));
    this.el.meter.style.display = 'block'; this.el.meter.innerHTML = `${Math.min(5, laps)} / 5<small>LAPS</small>`;
    if (laps >= 5) { m.storm = false; m.stun = 4; this.stopTwister(); this.ctx.shake(0.5); sfx('slam'); this.bossHint('The twister\'s gone. He\'s exposed!'); }
  }

  // ================= cutscene shots (Blender camera tracks) =================
  loadCine() { return this.cineReq || (this.cineReq = fetch(new URL('../models/flash_cine.json', import.meta.url)).then(r => r.json()).then(j => { this.cine = j; }).catch(() => { this.cine = { fps: 30, shots: {} }; })); }
  // Play a baked shot inside a cutscene: anchor {x, y, z, yaw}; cast maps the shot's actor names to actors.
  async shot(cs, name, anchor, cast = {}, opt = {}) {
    await this.loadCine(); const S = this.cine.shots[name]; if (!S) { await cs.hold(opt.dur || 3); return; }
    const fps = this.cine.fps, n = S.cam.length, dur = opt.dur || S.dur, t0 = performance.now(), q = new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), anchor.yaw || 0);
    const toW = (x, y, z) => V3(x, y, z).applyQuaternion(q).add(V3(anchor.x, anchor.y, anchor.z));
    const sample = (arr, f) => { const i = Math.min(arr.length - 2, Math.floor(f)), u = clamp(f - i, 0, 1); return arr[i].map((v, k) => v + (arr[i + 1][k] - v) * u); };
    const fr = () => clamp((performance.now() - t0) / 1000 / dur, 0, 1) * (n - 1);
    for (const [k, a] of Object.entries(cast)) if (S.actors && S.actors[k] && a) a.track = () => { const s = sample(S.actors[k], fr() * (S.actors[k].length - 1) / (n - 1)); return toW(s[0], s[1], s[2]); };
    cs.shot = null; this.cineDir = null;
    this.cineDrive = () => { const s = sample(S.cam, fr()); cs.pos.copy(toW(s[0], s[1], s[2])); cs.look.copy(toW(s[3], s[4], s[5])); this.fovOverride = s[6]; };
    this.cineDrive();
    try { await (cs.rawHold || cs.hold).call(cs, dur); } finally { this.cineDrive = null; this.fovOverride = 0; for (const a of Object.values(cast)) if (a) a.track = null; }
  }
  // Play a whole scene: letterbox, the scene's own actors, the player's model hidden; skippable. Once per save.
  scene_(id, script, opt = {}) {
    const st = this.state; if (st.seen[id] && !opt.again) { opt.end && opt.end(true); return Promise.resolve(false); }
    const cs = this.ctx.cutscene, before = new Set(this.actors.keys());
    return cs.run(async c => { await script(c); }, {
      begin: () => {
        this.ctx.hold(true); this.inScene = true; this.dir.reset(); this.cineDir = null;
        // every subtitle line is spoken by someone on set: their mouth moves, and the director frames them;
        // a camera move of the scene's own takes over again
        const L0 = cs.line, C0 = cs.cut, M0 = cs.move, H1 = cs.hold, F = this;
        this.csRestore = () => { cs.line = L0; cs.cut = C0; cs.move = M0; cs.hold = H1; delete cs.rawHold; }; cs.rawHold = H1; // (a baked shot runs its own length)
        cs.line = function (who, text, color) { L0.call(this, who, text, color); F.lineNeed = text ? 1.1 + text.length / 16 : 0; F.lineAt = performance.now(); F.cineAdv = false; if (text) F.cineLine(who, text); };
        // a line stays up long enough to read (about 16 characters a second), and Enter, a click or a tap moves on
        const H0 = cs.hold; cs.hold = async function (sec) {
          const need = F.lineNeed || 0; F.lineNeed = 0; if (!need) return H0.call(this, sec);
          const t0 = performance.now(), end = Math.max(t0 + sec * 1000, F.lineAt + need * 1000); F.cineAdv = false; // (counted from when the line appeared)
          while (performance.now() < end) { if (this.skipped) throw new Error('skip'); if (F.cineAdv && performance.now() - t0 > 600) break; await new Promise(r => setTimeout(r, 40)); }
          F.cineAdv = false;
        };
        cs.cut = function (...a) { F.cineDir = null; F.fovOverride = 0; return C0.apply(this, a); };
        cs.move = function (...a) { F.cineDir = null; F.fovOverride = 0; return M0.apply(this, a); };
      },
      cleanup: () => { if (this.csRestore) { this.csRestore(); this.csRestore = null; } this.cineDir = null; this.cineFocus = null; this.focus = null; for (const a of this.actors.values()) a.povHidden = false; this.inScene = false; this.hideMe = false; this.fovOverride = 0; this.cineDrive = null; for (const id of [...this.actors.keys()]) if (!before.has(id) && id.startsWith('cs_')) this.drop(id); this.ctx.hold(false); },
      end: skipped => { st.seen[id] = true; this.save(); opt.end && opt.end(skipped); },
    });
  }

  // ================= hooks from main =================
  key() {
    if (!this.here() || !this.ctx.playing() || this.ctx.cine()) return false;
    if (this.dlg) { this.advance(); return true; }
    const c = this.nearClue(); if (c) { this.examine(c); return true; }
    const a = this.talkable(); if (a) { const fn = a.talk; this.talking = a; this.talkStage = this.story.stage; Promise.resolve(fn(a)).finally(() => { this.talking = null; this.talkStage = undefined; this.story.refresh(); }); return true; }
    return false;
  }
  drive(dt, input) {
    const here = this.here();
    if (here !== this.wasHere) { this.wasHere = here; if (here) this.enter(); else this.leave(); }
    if (!here) return;
    const p = this.ctx.player();
    if (this.dlg || this.held || this.inScene) { input.fwd = 0; input.strafe = 0; input.jump = false; input.sprint = false; }
    if (this.dlg) { // in a conversation Barry turns to the person and looks up at them, not at his shoes
      p.pitch *= Math.exp(-dt * 6); const o = this.dlg.speaker;
      if (o && o.pos) p.yaw += wrapA(yawTo(o.pos.x - p.pos.x, o.pos.z - p.pos.z) - p.yaw) * Math.min(1, dt * 5);
    }
    this.story.drive(dt, p);
  }
  enter() {
    this.loadProps().then(() => this.placeProps()); this.loadCine();
    this.vox.load().then(() => { if (this.here() && this.ctx.world()) this.vox.setList(centralProps(this.ctx.world())); });
    this.story.enter();
  }
  leave() {
    this.dropAll(); this.clearFoes(); this.clearClues(); this.setGates([]); this.setObjective(null); this.drawCase(null);
    if (this.placed) { this.root.remove(this.placed); this.placed = null; }
    this.vox.clear(); if (this.meFace) { this.meFace.dispose(); this.meFace = null; }
    this.story.leave();
  }
  update(dt, camPos) {
    const here = this.here(); this.root.visible = here; this.ui.style.display = here ? '' : 'none';
    if (!here) return;
    this.ui.classList.toggle('cine', this.ctx.cine()); this.ui.classList.toggle('talk', !!this.dlg);
    this.updateDialogue(dt); this.updateActors(dt); this.updateFoes(dt);
    { const p = this.ctx.player(); this.vox.update(dt, p.pos.x, p.pos.z); }
    if (this.meFace) { const on = (this.showMe || this.ctx.cine()) && !this.hideMe; this.meFace.mesh.visible = on; if (on) this.meFace.update(dt, null); }
    if (this.halo) this.halo.rotation.y += dt * 0.05;
    const t = performance.now() / 1000;
    for (const c of this.clues) { if (this.state.clues[c.id]) { c.gem.visible = c.ring.visible = false; continue; } c.gem.rotation.y = t * 2; c.gem.position.y = 0.55 + Math.sin(t * 3) * 0.08; c.ring.material.opacity = 0.35 + 0.3 * Math.sin(t * 4); }
    for (const g of this.gates) g.m.rotation.z = t;
    this.story.update(dt);
    // the prompt under the crosshair
    let tip = '';
    if (!this.dlg && !this.ctx.cine() && this.ctx.playing()) {
      const c = this.nearClue(), a = !c && this.talkable(), K = this.ctx.keyLabel();
      if (c) tip = `<b>${K}</b> Examine ${c.label.toLowerCase()}`; else if (a) tip = `<b>${K}</b> Talk to ${a.name}`;
    }
    if (tip !== this.tipText) { this.tipText = tip; this.el.tip.innerHTML = tip; this.el.tip.style.display = tip ? 'block' : 'none'; }
    // the objective's distance
    const g = this.story.goal(), mk = this.obj && this.story.marker();
    this.updateNav(mk, dt);
    this.updateBeacon(mk ? [mk.x, mk.z, mk.y - 2] : g, dt);
  }
  // The objective on screen: a marker over the place (or person, clue, villain) with its name and distance, or,
  // when it's off screen or behind you, an arrow at the edge of the screen pointing the way. A new objective
  // also shows big in the middle of the screen for a few seconds.
  updateNav(mk, dt) {
    const el = this.el, busy = this.dlg || this.ctx.cine() || !this.ctx.playing();
    if (this.objNew && !busy) { const o = this.objNew; if (!o.t) { el.newobjT.textContent = o.tx; el.newobj.classList.add('on'); } o.t += dt; if (o.t > 4) { el.newobj.classList.remove('on'); this.objNew = null; } }
    const p = this.ctx.player(), cam = this.cam;
    const d = mk ? Math.hypot(mk.x - p.pos.x, mk.z - p.pos.z) : 0;
    el.ds.textContent = mk ? `${mk.label}${d > 4 ? ' · ' + Math.round(d) + ' m' : ' · here'}` : '';
    if (!mk || !cam || d < 2.5 || busy) { el.nav.style.display = 'none'; return; }
    const v = V3(mk.x, mk.y, mk.z).project(cam); let x = v.x, y = v.y; const behind = v.z > 1;
    if (behind) { x = -x; y = -y; if (Math.abs(y) < 0.2) y = -0.6; }
    const on = !behind && Math.abs(x) < 0.92 && Math.abs(y) < 0.86;
    if (!on) { const k = Math.max(Math.abs(x) / 0.88, y > 0 ? y / 0.55 : -y / 0.7); x /= k; y /= k; } // (kept clear of the panels at the top)
    el.nav.style.display = 'block'; el.nav.classList.toggle('off', !on);
    el.navB.textContent = mk.label; el.navD.textContent = `${Math.round(d)} m`;
    const W = innerWidth, H = innerHeight;
    el.nav.style.left = ((x + 1) / 2 * W) + 'px'; el.nav.style.top = ((1 - y) / 2 * H + (on ? 0 : 30)) + 'px';
    el.nav.querySelector('.ar').style.transform = on ? '' : `rotate(${Math.atan2(x, y)}rad)`;
  }
  // A soft column of light over the objective, visible across the city.
  updateBeacon(g, dt) {
    if (!this.beacon) {
      const geo = new THREE.CylinderGeometry(0.6, 0.6, 120, 16, 1, true); geo.translate(0, 60, 0);
      this.beacon = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffcf33, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      this.root.add(this.beacon);
    }
    const p = this.ctx.player(), on = !!g && !this.dlg && !this.ctx.cine() && Math.hypot(g[0] - p.pos.x, g[1] - p.pos.z) > 8;
    this.beacon.visible = on; if (on) this.beacon.position.set(g[0], g[2] ?? this.groundY(g[0], g[1], GY + 3), g[1]);
  }
  // After the cutscene runner: the Blender shot's lens, the dialogue camera, the clue close-up.
  camera(cam) {
    if (!this.here()) return; this.cam = cam;
    if (this.cineDrive && this.ctx.cine()) { this.cineDrive(); this.ctx.cutscene.camera(cam); }
    if (this.cineDir && this.ctx.cine() && !this.cineDrive) { // a cutscene line, framed by the director
      const o = this.cineFrame(cam); if (o) { const cs = this.ctx.cutscene; cs.shot = null; cs.pos.copy(o.pos); cs.look.copy(o.look); this.fovOverride = o.fov; cs.camera(cam); cam.fov = o.fov; cam.updateProjectionMatrix(); return; }
    }
    if (this.fovOverride && this.ctx.cine()) { cam.fov = this.fovOverride; cam.updateProjectionMatrix(); return; }
    let want = null;
    if (this.closeUp) want = this.closeUp;
    else if (this.dlg && this.dlg.speaker && !this.ctx.cine()) { // a conversation: the director's shot for this line
      const o = this.dlg.speaker, me = this.meObj(), them = this.actorObj(o);
      const [S, L] = this.dlg.me ? [me, them] : [them, me];
      const f = this.dir.frame(1 / 60, S, L, this.ctx.world(), { pos: cam.position.clone(), look: this.camL || cam.position.clone(), fov: cam.fov }, this.dir.next && this.bystanders([o]));
      if (f) want = { pos: f.pos, look: f.look, fov: f.fov, direct: true, povMe: f.pov && !this.dlg.me };
      if (f && f.pov && this.dlg.me) o.povHidden = true; else if (o) o.povHidden = false;
    }
    this.showMe = !!want && !this.closeUp && !(want && want.povMe);
    this.focus = this.dlg && this.dlg.speaker ? this.focusFor(this.dlg.me ? 'me' : this.dlg.speaker, this.dlg.me ? this.dlg.speaker : 'me') : this.cineDir ? this.cineFocus : null;
    if (!want) { this.camT = 0; this.camP = null; if (!this.dlg) { this.dir.reset(); for (const a of this.actors.values()) a.povHidden = false; } return; }
    if (want.direct) { // the director smooths its own moves
      this.camP = want.pos.clone(); this.camL = want.look.clone(); cam.position.copy(want.pos); cam.lookAt(want.look); cam.fov = want.fov; cam.updateProjectionMatrix(); return;
    }
    if (!this.camP) { this.camP = cam.position.clone(); this.camL = cam.position.clone().add(new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).multiplyScalar(4)); }
    const k = 1 - Math.exp(-1 / 60 * 5); this.camP.lerp(want.pos, k); this.camL.lerp(want.look, k);
    cam.position.copy(this.camP); cam.lookAt(this.camL);
  }
  // ---- the people in a shot: head position, the way they face, size ----
  meObj() { const p = this.ctx.player(), m = this.ctx.me && this.ctx.me(), s = this.story.kid() ? 0.68 : 1, r = m ? m.root.rotation.y : Math.PI - p.yaw, hr = r + (m ? m.parts.head.rotation.y : 0); return { head: V3(p.pos.x, p.pos.y + 1.62 * s, p.pos.z), fwd: [Math.sin(r), Math.cos(r)], face: [Math.sin(hr), Math.cos(hr)], scale: s }; }
  actorObj(a) { const s = a.scale || 1, r = a.model.root.rotation.y, hr = r + a.model.parts.head.rotation.y; return { head: V3(a.pos.x, a.pos.y + 1.62 * s, a.pos.z), fwd: [Math.sin(r), Math.cos(r)], face: [Math.sin(hr), Math.cos(hr)], scale: s }; }
  // everyone else on set, as points to keep out of a shot (their head and chest)
  bystanders(skip) { const out = []; for (const a of this.actors.values()) if (!a.hidden && !skip.includes(a)) { const s = a.scale || 1; out.push(V3(a.pos.x, a.pos.y + 1.6 * s, a.pos.z), V3(a.pos.x, a.pos.y + 1.0 * s, a.pos.z)); } return out; }
  focusFor(sp, li) { const o = x => x === 'me' ? this.meObj() : this.actorObj(x); return { speaker: sp, speakerHead: o(sp).head, listenerHead: li ? o(li).head : null }; }
  // Barry's own face (the player's model) for when he talks on screen; a masked mouth once he's the Flash
  meRig() {
    const m = this.ctx.me && this.ctx.me(); if (!m || !m.parts || !m.parts.head) return null;
    const mode = this.stage >= 8 ? 'mouth' : 'full';
    if (!this.meFace || this.meFace.model !== m || this.meFace.mode !== mode || this.meFace.mesh.parent !== m.parts.head) { if (this.meFace) this.meFace.dispose(); this.meFace = new FaceRig(m, mode); }
    return this.meFace;
  }
  // A cutscene line: find who says it (by name), animate their face, and frame it unless a baked shot is running.
  cineLine(who, text) {
    const key = Object.keys(CAST).find(k => CAST[k].name === who), look = key && (CAST[key].look || key);
    let sp = null; for (const a of this.actors.values()) if (!a.hidden && (a.look === look || a.id === key) && (!sp || a.id.startsWith('cs_'))) sp = a;
    const me = !sp && /barry/i.test(who) && !this.hideMe && !/^\(/.test(text) ? 'me' : null;
    const mood = moodOf(text, key || ''), face = sp ? sp.face : me ? this.meRig() : null;
    if (face) { face.setMood(mood, 6); face.talk(text, Math.max(0.8, text.length / 15)); }
    if (!sp && !me) return;
    // the listener: the nearest other person on set (or Barry)
    const spPos = sp ? sp.pos : this.ctx.player().pos; let li = null, bd = 9;
    for (const a of this.actors.values()) if (a !== sp && !a.hidden) { const d = a.pos.distanceTo(spPos); if (d < bd) { bd = d; li = a; } }
    if (sp && !this.hideMe && this.ctx.player().pos.distanceTo(spPos) < 14) li = 'me'; // Barry, if he's on set, is who they talk to
    this.cineFocus = this.focusFor(sp || 'me', li);
    if (this.cineDrive || this.noDirect) return;
    this.dir.line(sp ? key : 'me', mood, VILLAIN_LOOK.has(look), false);
    this.cineDir = { sp: sp || 'me', li };
  }
  cineFrame(cam) {
    const d = this.cineDir, o = x => x === 'me' ? this.meObj() : x && this.actorObj(x);
    if (d.sp !== 'me' && !this.actors.has(d.sp.id)) { this.cineDir = null; return null; }
    const S = o(d.sp), L = d.li && (d.li === 'me' || this.actors.has(d.li.id)) ? o(d.li) : null;
    const f = this.dir.frame(1 / 60, S, L, this.ctx.world(), { pos: cam.position.clone(), look: this.ctx.cutscene.look.clone(), fov: cam.fov }, this.dir.next && this.bystanders([d.sp, d.li]));
    if (f && f.pov && d.li && d.li !== 'me') d.li.povHidden = true;
    return f;
  }
  // ---- debug ----
  go() { this.ctx.travel && this.ctx.travel('central'); }
  advance_(n) { this.story.setStage(n); }
}
