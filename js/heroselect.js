// Character select: a big 3D stage with the hero turning on a lit platform (drag to spin), the hero's
// story, powers and stats beside it, and a grid of every hero underneath. The stage only renders while
// the screen is open.
import * as THREE from '../vendor/three.module.min.js';
import { PlayerModel, processSkin, loadImage } from './skin.js';
import { KITS, ABILITIES, KEYS, kitId, powerColor } from './powers.js';
import { FX } from './fx.js';
import { SHOW } from './heroshow.js';
import { animeAura } from './anime.js';

// What each power set is about and how it plays (1–5). The power showcase on the stage is in heroshow.js.
const INFO = {
  none: { desc: 'Just you, your fists and whatever you can build. Pick a hero below to get a power set.', stats: [1, 2, 1, 2, 1] },
  speedster: { desc: 'The fastest thing alive. Outrun anything, run up walls and across water, phase through solid rock and slow time to a crawl.', stats: [3, 5, 4, 2, 3] },
  spider: { desc: 'Swing between trees and towers on your webs, stick to any wall, and tie enemies up before they know you are there.', stats: [3, 4, 5, 3, 4] },
  kryptonian: { desc: 'Faster than a speeding bullet. Fly anywhere, melt rock with heat vision, lock foes in ice with your breath, ram through anything at full speed and blitz a whole crowd before the thunderclap.', stats: [5, 4, 5, 5, 4] },
  amazon: { desc: 'A warrior princess. Fly into battle, catch foes in the golden lasso, deflect blows with your bracers and shake the ground.', stats: [4, 3, 4, 5, 3] },
  armor: { desc: 'A flying suit of armour packed with tech: jet boots, palm repulsors, a chest beam and a rack of homing missiles.', stats: [4, 4, 5, 4, 5] },
  hulk: { desc: 'The angrier you get, the stronger you get. Leap across valleys, clap out shockwaves and smash any block in one punch.', stats: [5, 2, 3, 5, 2] },
  panther: { desc: 'A king in a vibranium suit. Pounce from the shadows, slash with claws, climb walls and release stored kinetic energy.', stats: [3, 4, 4, 4, 2] },
  captain: { desc: 'A super-soldier with an unbreakable shield. Throw it, block with it, charge in behind it and slam it into the ground.', stats: [3, 3, 2, 4, 3] },
  thunder: { desc: 'The god of thunder. Spin your hammer to fly, throw it and call it back, and bring lightning down on your enemies.', stats: [5, 3, 4, 5, 4] },
  storm: { desc: 'Command the weather. Ride the wind, blast foes with gusts and lightning, and call down a full thunderstorm.', stats: [4, 3, 5, 2, 5] },
  pyro: { desc: 'Flame on! Burst into fire and fly, hurl fireballs, set the ground ablaze and go supernova.', stats: [4, 4, 4, 3, 4] },
  hellfire: { desc: 'A burning skull on a blazing ride. Whip a flaming chain, leave fire in your wake and stare sinners into submission.', stats: [4, 4, 3, 4, 3] },
  cryo: { desc: 'Make ice out of thin air. Slide on ice ramps, freeze enemies solid, raise ice walls and blast out a frost nova.', stats: [3, 4, 4, 3, 4] },
  teleporter: { desc: 'Bamf! Blink from place to place, strike from behind, crawl on walls and vanish in a puff of smoke.', stats: [3, 5, 5, 2, 2] },
  gadgets: { desc: 'No powers, just the best gear. Grapple up buildings, throw batarangs, drop smoke bombs and glide on your cape.', stats: [2, 3, 4, 3, 4] },
  surfer: { desc: 'Herald of the cosmos on a board of living silver. The fastest flier there is, and four times faster in space: a piercing silver lance that arcs between foes, a board he rams with or throws like a boomerang, and a storm that turns enemies to silver.', stats: [4, 5, 5, 4, 5] },
  cosmic: { desc: 'Powered by a star. Fly on photon blasts, soak up energy and unleash it in a binary nova.', stats: [5, 4, 5, 4, 5] },
  mystic: { desc: 'Master of the mystic arts. Levitate, cast eldritch bolts, open portals and raise glowing shields of runes.', stats: [4, 3, 5, 3, 5] },
  claws: { desc: 'Claws out and healing fast. Pounce, slash, spin through crowds and go berserk when the fight gets close.', stats: [4, 3, 3, 5, 1] },
  lantern: { desc: 'Willpower made solid. Fly on your ring and build glowing constructs: giant fists, shields and beams.', stats: [4, 4, 5, 4, 4] },
  sizeshift: { desc: 'Shrink to the size of an ant or grow into a giant. Call an ant swarm and throw discs that resize anything.', stats: [3, 3, 3, 3, 3] },
  rubber: { desc: 'Monkey D. Luffy, the rubber man who will be King of the Pirates. Stretch your punches across the map, sling yourself anywhere, then go Gear 2, Gear 4 Boundman and finally Gear 5: the Sun God Nika, laughing to the Drums of Liberation.', stats: [5, 4, 5, 5, 4] },
  ninja: { desc: 'Naruto Uzumaki, the Seventh Hokage. Rasengan, Shadow Clones and ninja leaps up walls; then Sage Mode, Six Paths Sage Mode with Kurama, and the all-or-nothing Baryon Mode.', stats: [5, 4, 5, 4, 4] },
  soulreaper: { desc: 'Ichigo Kurosaki, Substitute Soul Reaper. Fire Getsuga Tensho, Flash Step behind foes, then release Bankai, put on the Hollow mask, become the Vasto Lorde, and wield his True Bankai from the Thousand-Year Blood War.', stats: [5, 5, 4, 4, 4] },
  saiyan: { desc: 'Son Goku. Fly, rapid-fire ki blasts, hold the Kamehameha, Instant Transmission and the Spirit Bomb. Climb through Super Saiyan, Super Saiyan 4 (Daima), Super Saiyan Blue and Ultra Instinct, which dodges on its own.', stats: [5, 5, 5, 5, 5] },
  limitless: { desc: 'Satoru Gojo, the strongest. Infinity stops what touches you. Blue drags everything in, Red throws it away, Hollow Purple erases it, and Domain Expansion: Infinite Void freezes everyone inside. Take off the blindfold for the Six Eyes.', stats: [5, 4, 4, 5, 5] },
  slayer: { desc: 'Tanjiro Kamado. Water Breathing forms flow from one to the next and a nose for danger warns you first. Awaken the Demon Slayer Mark and your blade turns red: Sun Breathing, the Dance of the Fire God.', stats: [4, 4, 4, 3, 2] },
  ofa: { desc: 'Izuku Midoriya, Deku. Flick out Delaware Smashes, Shoot Style kicks and Blackwhip, warned by Danger Sense. Go Full Cowl 100% and float, then unleash the United States of Smash.', stats: [5, 5, 4, 3, 4] },
  onepunch: { desc: 'Saitama, One Punch Man. A bored hero who ends every fight with one Normal Punch. Consecutive Normal Punches, a jump that cracks the ground, and the Serious Punch that splits the landscape. Get serious for Serious Mode.', stats: [5, 5, 4, 5, 3] },
  ocean: { desc: 'King of the seas. Throw your trident, ride tidal waves, blast water jets and leap out of the ocean like a dolphin.', stats: [4, 4, 3, 4, 3] },
};
const STAT_NAMES = ['Power', 'Speed', 'Mobility', 'Toughness', 'Range'];
const PROP = { claws: 'claws', panther: 'pclaws', lantern: 'ring', thunder: 'hammer', captain: 'shield' };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function faceCanvas(src) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 8; cv.className = 'face';
  const g = cv.getContext('2d');
  const draw = img => { g.clearRect(0, 0, 8, 8); g.drawImage(img, 8, 8, 8, 8, 0, 0, 8, 8); if (img.height >= 32) g.drawImage(img, 40, 8, 8, 8, 0, 0, 8, 8); };
  if (src instanceof HTMLCanvasElement) draw(src);
  else { const img = new Image(); img.onload = () => draw(img); img.src = src; }
  return cv;
}

// The 3D stage.
class Stage {
  constructor(box) {
    this.box = box; this.running = false; this.spin = 0.5; this.vel = 0; this.idleT = 0; this.poseI = -1; this.poseT = 0; this.act = null;
    this.cv = document.createElement('canvas'); this.cv.className = 'stagecv'; box.prepend(this.cv);
    const r = this.renderer = new THREE.WebGLRenderer({ canvas: this.cv, antialias: true, alpha: true, powerPreference: 'low-power' });
    r.setClearColor(0x000000, 0);
    if ('outputColorSpace' in r) r.outputColorSpace = THREE.SRGBColorSpace;
    const s = this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
    s.add(new THREE.HemisphereLight(0xdde8ff, 0x302838, 1.15));
    const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(2.5, 4, 3.5); s.add(key);
    this.rim = new THREE.DirectionalLight(0xffffff, 1.4); this.rim.position.set(-3, 2.5, -3); s.add(this.rim);
    // Platform: dark disc with a glowing rim and a soft glow under the feet.
    this.pc = new THREE.Color(1, 1, 1);
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.16, 48), new THREE.MeshLambertMaterial({ color: 0x23232c }));
    plat.position.y = -0.08; s.add(plat);
    this.ringMat = new THREE.MeshBasicMaterial({ color: this.pc, transparent: true, opacity: 0.9 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.025, 8, 64), this.ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.005; s.add(ring);
    const gc = document.createElement('canvas'); gc.width = gc.height = 64; const gg = gc.getContext('2d');
    const grd = gg.createRadialGradient(32, 32, 0, 32, 32, 32); grd.addColorStop(0, 'rgba(255,255,255,0.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    gg.fillStyle = grd; gg.fillRect(0, 0, 64, 64);
    this.glowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(gc), color: this.pc, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.3), this.glowMat); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.012; s.add(glow);
    // Motes drifting up around the hero, in the power colour.
    const N = 40, pos = new Float32Array(N * 3); this.mote = { N, pos, sp: new Float32Array(N) };
    for (let i = 0; i < N; i++) this.resetMote(i, true);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.moteMat = new THREE.PointsMaterial({ color: this.pc, size: 0.045, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
    this.points = new THREE.Points(pg, this.moteMat); s.add(this.points);
    this.turn = new THREE.Group(); s.add(this.turn);
    // Power effects use the game's own effects code, drawn into this scene (no world to collide with).
    this.fx = new FX(s, () => null); this.col = [1, 1, 1]; this.acts = SHOW.none;
    const V = () => new THREE.Vector3();
    this.sp = { eye: V(), eyeL: V(), eyeR: V(), mouth: V(), fwd: V(), side: V(), up: new THREE.Vector3(0, 1, 0), rh: V(), lh: V(), chest: V(), feet: V(), col: null };
    this.cap = document.createElement('div'); this.cap.className = 'stagecap'; box.appendChild(this.cap);
    this.model = null;
    // Drag to spin (mouse and touch), with a little momentum; it turns by itself again after a moment.
    let down = false, lastX = 0, lastT = 0;
    this.cv.addEventListener('pointerdown', e => { down = true; lastX = e.clientX; lastT = performance.now(); this.vel = 0; this.cv.setPointerCapture(e.pointerId); this.box.classList.add('grab'); });
    this.cv.addEventListener('pointermove', e => {
      if (!down) return;
      const now = performance.now(), dx = e.clientX - lastX, d = dx * 0.012;
      this.spin += d; this.vel = d / Math.max(0.008, (now - lastT) / 1000) * 0.6; lastX = e.clientX; lastT = now; this.idleT = 2.5;
    });
    const up = () => { down = false; this.box.classList.remove('grab'); };
    this.cv.addEventListener('pointerup', up); this.cv.addEventListener('pointercancel', up);
    this.cv.addEventListener('dblclick', () => this.nextPose());
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(box);
  }
  resetMote(i, any) {
    const p = this.mote.pos, a = Math.random() * Math.PI * 2, r = 0.5 + Math.random() * 0.55;
    p[i * 3] = Math.cos(a) * r; p[i * 3 + 1] = any ? Math.random() * 2.4 : 0; p[i * 3 + 2] = Math.sin(a) * r; this.mote.sp[i] = 0.2 + Math.random() * 0.35;
  }
  resize() {
    const w = this.box.clientWidth, h = this.box.clientHeight; if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(1.5, devicePixelRatio || 1));
    this.renderer.setSize(w, h, false);
    const c = this.cam; c.aspect = w / h;
    // Fit a 2-block figure with headroom for raised arms, props and hovering to the height, or the width on tall narrow boxes.
    const vf = THREE.MathUtils.degToRad(c.fov), fitH = 3.15 / (2 * Math.tan(vf / 2)), fitW = 1.9 / (2 * Math.tan(vf / 2) * c.aspect);
    const d = Math.max(fitH, fitW);
    c.position.set(0, 1.4 + d * 0.1, d); c.lookAt(0, 1.2, 0); c.updateProjectionMatrix();
  }
  setColor(rgb) {
    this.pc.setRGB(rgb[0], rgb[1], rgb[2]); this.col = rgb;
    this.ringMat.color.copy(this.pc); this.glowMat.color.copy(this.pc); this.moteMat.color.copy(this.pc); this.rim.color.copy(this.pc).lerp(new THREE.Color(1, 1, 1), 0.35);
  }
  show(canvas, slim, kit) {
    if (!this.model) { this.model = new PlayerModel(canvas, slim); this.turn.add(this.model.root); }
    else this.model.setSkin(canvas, slim);
    this.forms = null; this.curForm = 0;
    this.endAct();
    this.kit = kit; this.acts = SHOW[kit] || SHOW.none; this.poseI = -1; this.poseT = 1.2; this.pose = null; this.act = null;
  }
  propNow() { const K = KITS[this.kit]; if (K && K.prop) { const f = K.forms && K.forms[this.curForm || 0]; return (f && f.prop) || K.prop; } return PROP[this.kit] || null; }
  // Anime heroes: skins for each transformation ({ canvas, slim } per form; form 0 is the suit).
  setForms(list) { this.forms = list; if (this.curForm) this.wearForm(this.curForm, true); }
  wearForm(i, force) {
    if (!this.model || (!force && i === (this.curForm || 0))) return;
    const f = this.forms && this.forms[i]; this.curForm = i;
    if (f) this.model.setSkin(f.canvas, f.slim);
  }
  // Jump straight to a form's transformation act (the Transformations buttons).
  forceForm(i) {
    const idx = this.acts.findIndex(a => a.ab === 4 && a.form === i);
    if (idx < 0) { this.wearForm(i); this.poseI = -1; this.nextPose(); return; }
    this.poseI = idx * 2; this.nextPose();
  }
  // Alternate a short idle with each of the hero's power acts in turn.
  nextPose() {
    this.endAct();
    this.poseI = (this.poseI + 1) % (this.acts.length * 2);
    const act = this.poseI % 2 ? this.acts[(this.poseI - 1) / 2] : null;
    if (act && KITS[this.kit] && KITS[this.kit].forms) this.wearForm(act.form || 0);
    this.act = act; this.pose = act ? act.p : null; this.poseT = act ? 3.4 : 1.6; this.actT = 0; this.fireT = act ? act.delay ?? 0 : 0; this.fireN = 0;
    if (act) {
      const K = KITS[this.kit], fm = K.forms && K.forms[this.curForm || 0];
      const name = act.ab === 4 && K.forms ? 'Transform: ' + K.forms[act.form].name : act.ab >= 0 && K.ab[act.ab] ? (fm && fm.names && fm.names[act.ab]) || ABILITIES[K.ab[act.ab]].name : K.passive ? 'Passive' : '';
      this.cap.innerHTML = name ? `${act.ab === 4 ? '<kbd>Y</kbd>' : act.ab >= 0 ? `<kbd>${KEYS[act.ab]}</kbd>` : '<kbd>★</kbd>'}${esc(name)}` : '';
      this.cap.classList.toggle('show', !!name);
    } else this.cap.classList.remove('show');
  }
  endAct() { if (this.act && this.act.stop && this.actSt) this.act.stop(this.actSt); this.actSt = null; if (this.model) this.model.root.scale.setScalar(1); }
  // Where the hero's eyes, hands, chest and feet are right now, in world space (reuses the same vectors).
  bodyPoints() {
    const P = this.model.parts, s = this.sp;
    this.model.root.updateMatrixWorld(true);
    P.head.localToWorld(s.eye.set(0, 3.6, 4.3)); P.head.localToWorld(s.eyeL.set(-2, 3.6, 4.3)); P.head.localToWorld(s.eyeR.set(2, 3.6, 4.3));
    P.head.localToWorld(s.mouth.set(0, 1.5, 4.3)); P.head.localToWorld(s.fwd.set(0, 3.6, 24)); s.fwd.sub(s.eye).normalize();
    s.side.crossVectors(s.fwd, s.up).normalize();
    P.rightArm.localToWorld(s.rh.set(-1, -10, 0)); P.leftArm.localToWorld(s.lh.set(1, -10, 0));
    P.body.localToWorld(s.chest.set(0, -4, 0)); P.rightLeg.localToWorld(s.feet.set(1.9, -12, 0));
    s.col = this.col;
    return s;
  }
  start() {
    if (this.running) return; this.running = true; this.last = performance.now(); this.resize();
    const loop = now => {
      // Stop as soon as the screen is closed.
      if (!this.running || this.box.offsetParent === null) { this.running = false; this.endAct(); this.act = null; return; }
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      this.frame(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  frame(dt) {
    if (this.idleT > 0) { this.idleT -= dt; this.vel *= Math.pow(0.04, dt); this.spin += this.vel * dt; }
    else this.spin += dt * (this.act ? 0.25 : 0.45);
    this.turn.rotation.y = this.spin;
    const m = this.mote, p = m.pos;
    for (let i = 0; i < m.N; i++) { p[i * 3 + 1] += m.sp[i] * dt; if (p[i * 3 + 1] > 2.6) this.resetMote(i, false); }
    this.points.geometry.attributes.position.needsUpdate = true;
    if (this.model) {
      this.poseT -= dt; if (this.poseT <= 0) this.nextPose();
      const pose = this.pose || (this.propNow() === 'surfboard' ? 'surf_hover' : null), act = this.act;
      this.model.animate(dt, { yaw: 0, pitch: pose === 'stare' || pose === 'beam' ? 0.1 : 0, speed: pose === 'run' ? 6 : 0, moveYaw: 0, sneak: false, swinging: false, pose, prop: this.propNow(), mask: false });
      const F = KITS[this.kit] && KITS[this.kit].forms, fm = F && F[this.curForm || 0];
      if (fm && fm.aura) { this.auraT = (this.auraT || 0) - dt; if (this.auraT <= 0) { this.auraT = 0.05; animeAura(this.fx, 0, this.model.root.position.y, 0, fm.aura, pose === 'powerup' ? 2.5 : 1, 1.8); } }
      // Hover poses float a little above the platform.
      const lift = this.propNow() === 'surfboard' ? 0.45 + Math.sin(performance.now() / 700) * 0.05 : pose && (pose.startsWith('hover') || pose === 'meditate') ? 0.35 + Math.sin(performance.now() / 600) * 0.06 : 0;
      this.model.root.position.y += (lift - this.model.root.position.y) * Math.min(1, dt * 4);
      // The power in action.
      if (act) {
        this.actT += dt;
        if (act.scale) this.model.root.scale.setScalar(act.scale(this.actT / 3.4));
        if (act.fire || act.start || act.tick) {
          const s = this.bodyPoints();
          if (act.start && !this.actSt && this.actT > (act.delay ?? 0.2)) this.actSt = act.start(this.fx, s);
          if (act.tick && this.actSt) act.tick(this.fx, s, this.actSt, dt);
          // Effects stop half a second before the pose ends so it can settle.
          if (act.fire && this.poseT > 0.5) { this.fireT -= dt; if (this.fireT <= 0) { this.fireT += act.every ?? 0.5; act.fire(this.fx, s, this.fireN++); } }
          if (this.actSt && this.poseT <= 0.5) this.endAct();
        }
      }
    }
    this.fx.update(dt);
    this.renderer.render(this.scene, this.cam);
  }
}

export class HeroSelect {
  // ctx: { current() -> { file, canvas, slim, kit }, choose(group, skin) -> Promise, skinColor(canvas) }
  constructor(ctx) {
    this.ctx = ctx; this.groups = []; this.sel = null; this.cache = new Map();
    this.el = {
      stage: document.getElementById('heroStage'), name: document.getElementById('heroName'), sub: document.getElementById('heroSub'),
      desc: document.getElementById('heroDesc'), powers: document.getElementById('heroPowers'), stats: document.getElementById('heroStats'),
      suits: document.getElementById('heroSuits'), play: document.getElementById('btnHeroPlay'), grid: document.getElementById('heroGrid'),
      search: document.getElementById('heroSearch'), screen: document.getElementById('scrSkin'),
    };
    this.el.play.onclick = () => this.play();
    this.el.search.addEventListener('input', () => this.renderGrid());
    this.el.stage.querySelector('.stagehint').onclick = () => this.stage && this.stage.nextPose();
  }
  setGroups(g) { this.groups = g; this.renderGrid(); }
  async skin(file) {
    if (!this.cache.has(file)) this.cache.set(file, loadImage('skins/' + file).then(processSkin));
    return this.cache.get(file);
  }
  open() {
    if (!this.stage) window.__heroStage = this.stage = new Stage(this.el.stage);
    const cur = this.ctx.current();
    const g = cur.file && this.groups.find(g => g.skins.some(s => s.file === cur.file));
    if (g) this.select(g, g.skins.find(s => s.file === cur.file));
    else this.select(null, null);
    this.stage.start();
  }
  // Show a hero (or your own custom skin when g is null) on the stage and in the info panel.
  async select(g, v) {
    const cur = this.ctx.current();
    this.sel = { g, v };
    const kit = g ? g.kit : kitId(cur.kit), K = KITS[kit] || KITS.none, info = INFO[kit] || (K.desc ? { desc: K.desc, stats: K.stats || [3, 3, 3, 3, 3] } : INFO[K.base] || INFO.none);
    const E = this.el;
    E.name.textContent = g ? g.hero : 'Custom skin';
    E.sub.textContent = g ? `${v.name} · ${K.name}` : (kit === 'none' ? 'Upload any player skin below' : `Your skin · ${K.name}`);
    E.desc.textContent = info.desc;
    E.powers.innerHTML = K.ab.map((a, i) => { const A = ABILITIES[a]; return `<li><kbd>${KEYS[i]}</kbd><span class="pic">${A.icon || '★'}</span><div><b>${esc(A.name)}</b><small>${esc(A.desc || '')}</small></div></li>`; }).join('')
      + (K.forms ? `<li><kbd>Y</kbd><span class="pic">⇪</span><div><b>Transform</b><small>${esc(K.forms.map(f => f.name).join(' → '))}</small></div></li>` : '')
      + (K.passive ? `<li class="passive"><kbd>★</kbd><span class="pic">✦</span><div><b>Passive</b><small>${esc(K.passive)}</small></div></li>` : '')
      + (!K.ab.length ? '<li class="passive"><div><small>No abilities. Pick a hero below.</small></div></li>' : '');
    E.stats.innerHTML = info.stats.map((n, i) => `<div class="stat"><span>${STAT_NAMES[i]}</span><i><b style="width:${n * 20}%"></b></i></div>`).join('');
    E.suits.innerHTML = '';
    if (g && g.skins.length > 1) for (const s of g.skins) {
      const b = document.createElement('button'); b.className = 'suit' + (s === v ? ' on' : ''); b.title = s.name;
      const l = document.createElement('span'); l.textContent = s.name;
      b.append(faceCanvas('skins/' + s.file), l); b.onclick = () => this.select(g, s);
      E.suits.appendChild(b);
    }
    if (!E.forms) { E.forms = document.createElement('div'); E.forms.id = 'heroForms'; E.suits.after(E.forms); }
    E.forms.innerHTML = '';
    if (g && K.forms) {
      const lab = document.createElement('small'); lab.className = 'formlab'; lab.textContent = 'Transformations (Y)'; E.forms.appendChild(lab);
      K.forms.forEach((f, i) => {
        const b = document.createElement('button'); b.className = 'suit form'; b.title = f.name;
        const l = document.createElement('span'); l.textContent = f.name;
        b.append(faceCanvas('skins/' + (f.skin || v.file)), l);
        b.onclick = () => { for (const x of E.forms.querySelectorAll('.suit')) x.classList.toggle('on', x === b); if (this.stage) this.stage.forceForm(i); };
        E.forms.appendChild(b);
      });
    }
    this.markGrid();
    this.updatePlay();
    // Skin on the stage.
    let skin;
    if (g) { try { skin = await this.skin(v.file); } catch { return; } if (this.sel.v !== v) return; }
    else skin = { canvas: cur.canvas, slim: cur.slim };
    const col = powerColor(kit, this.ctx.skinColor(skin.canvas));
    E.screen.style.setProperty('--pc', `rgb(${col.map(c => Math.round(c * 255)).join(',')})`);
    if (this.stage) { this.stage.setColor(col); this.stage.show(skin.canvas, skin.slim, kit); }
    if (g && K.forms && this.stage) {
      const list = await Promise.all(K.forms.map(f => f.skin ? this.skin(f.skin).catch(() => skin) : skin));
      if (this.sel.v === v) this.stage.setForms(list);
    }
  }
  updatePlay() {
    const { g, v } = this.sel, cur = this.ctx.current(), wearing = g ? cur.file === v.file : !cur.file;
    const b = this.el.play;
    b.hidden = !g; document.getElementById('skinCustom').open = !g;
    if (!g) return;
    b.disabled = wearing; b.classList.toggle('on', wearing);
    b.textContent = wearing ? `✓ Playing as ${g.hero}` : `Play as ${g.hero}`;
  }
  async play() {
    const { g, v } = this.sel; if (!g) return;
    this.el.play.disabled = true; this.el.play.textContent = 'Loading…';
    try { await this.ctx.choose(g, v, await this.skin(v.file)); } catch { this.el.play.textContent = 'Could not load that skin'; return; }
    this.updatePlay(); this.markGrid();
  }
  markGrid() {
    const cur = this.ctx.current();
    for (const b of this.el.grid.children) {
      const g = b._g;
      b.classList.toggle('sel', g ? this.sel && this.sel.g === g : this.sel && !this.sel.g);
      b.classList.toggle('worn', g ? g.skins.some(s => s.file === cur.file) : !cur.file);
    }
  }
  renderGrid() {
    const q = this.el.search.value.trim().toLowerCase(), box = this.el.grid; box.innerHTML = '';
    const mk = (g, face, label, title) => {
      const b = document.createElement('button'); b.className = 'hero'; b._g = g; b.title = title;
      const l = document.createElement('span'); l.textContent = label;
      b.append(face, l);
      if (g && g.skins.length > 1) { const n = document.createElement('i'); n.textContent = g.skins.length; n.title = `${g.skins.length} suits`; b.appendChild(n); }
      b.onclick = () => this.select(g, g ? g.skins[0] : null);
      box.appendChild(b);
    };
    if (!q || 'custom skin upload'.includes(q)) mk(null, faceCanvas(this.ctx.current().canvas), 'Custom', 'Upload your own skin');
    for (const g of this.groups) {
      const K = KITS[g.kit];
      if (q && !(g.hero.toLowerCase().includes(q) || K.name.toLowerCase().includes(q) || (g.anime || '').toLowerCase().includes(q))) continue;
      mk(g, faceCanvas('skins/' + g.skins[0].file), g.hero, `${g.hero} — ${K.name}`);
    }
    if (this.sel) this.markGrid();
  }
  // Your own skin changed (upload / reset): refresh the stage if it's showing it.
  refresh() { if (this.sel && !this.sel.g && this.el.screen && !this.el.screen.classList.contains('hidden')) this.select(null, null); this.renderGrid(); }
}
