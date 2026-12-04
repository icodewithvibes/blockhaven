import * as THREE from '../vendor/three.module.min.js';
import { BLOCKS, B, TYPE, SOLID, LIQUID, CREATIVE_LIST } from './blocks.js';
import { buildTiles, makeIcons, makeCracks, blockColors } from './textures.js';
import { World, CS, H, makeBlockMaterials, buildBlockGeometry } from './world.js';
import { Player } from './player.js';
import { PlayerModel, processSkin, loadImage, defaultSkinCanvas, makeFirstPersonArm, drawSkinPreview } from './skin.js';
import { Inventory, RECIPES } from './inventory.js';
import { Net } from './net.js';
import { settings, saveSettings } from './settings.js';
import { playSound, playTone, setVolume, resumeAudio } from './audio.js';
import { hashStr } from './noise.js';
import { ITEMS, ITEM_LIST, EGG, isItem, nameOf, addItemIcons } from './items.js';
import { MobManager, MOB_INFO } from './mobs.js';
import { FX, AfterImages } from './fx.js';
import { Powers, PowerTrail, POWERS, skinColor, powerColor, fireballFx, slamFx, blinkFx, lightningFx, iceBeamFx } from './powers.js';

THREE.ColorManagement.enabled = false;
const $ = id => document.getElementById(id);

// ---------------- Renderer & scene ----------------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'default' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setPixelRatio(1);
renderer.info.autoReset = false;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x88aaff, 40, 64);
scene.background = new THREE.Color(0x88aaff);
const camera = new THREE.PerspectiveCamera(settings.fov, 16 / 9, 0.05, 400);
camera.rotation.order = 'YXZ';
const ambient = new THREE.AmbientLight(0xffffff, 0.65);
const sunLight = new THREE.DirectionalLight(0xffffff, 0.6);
sunLight.position.set(0.4, 1, 0.3);
scene.add(ambient, sunLight);

const tiles = buildTiles();
const blockTex = new THREE.DataArrayTexture(tiles.data, 16, 16, tiles.count);
blockTex.magFilter = THREE.NearestFilter;
blockTex.minFilter = THREE.NearestMipmapLinearFilter;
blockTex.generateMipmaps = true;
blockTex.needsUpdate = true;
const mats = makeBlockMaterials(blockTex);
const ICONS = makeIcons();
addItemIcons(ICONS);
const COLORS = blockColors();
const PALETTE = [...CREATIVE_LIST, ...ITEM_LIST];

// Sun & moon (cheap camera-relative quads).
const sun = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: 0xfff3b0, fog: false }));
const moon = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), new THREE.MeshBasicMaterial({ color: 0xdfe6ff, fog: false }));
for (const m of [sun, moon]) { m.renderOrder = -1; m.material.depthWrite = false; scene.add(m); }

// Block selection outline + crack overlay.
const selBox = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004)), new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 }));
selBox.visible = false; scene.add(selBox);
const crackTex = makeCracks().map(c => { const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; return t; });
const crackMesh = new THREE.Mesh(new THREE.BoxGeometry(1.006, 1.006, 1.006), new THREE.MeshBasicMaterial({ map: crackTex[0], transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }));
crackMesh.visible = false; scene.add(crackMesh);

// Particles.
const MAXP = 240;
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAXP * 3), 3));
pGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAXP * 3), 3));
const pts = new THREE.Points(pGeo, new THREE.PointsMaterial({ size: 0.11, vertexColors: true }));
pts.frustumCulled = false; scene.add(pts);
const particles = [];

// First-person hand scene.
const handScene = new THREE.Scene();
const handCam = new THREE.PerspectiveCamera(70, 16 / 9, 0.01, 10);
handScene.add(new THREE.AmbientLight(0xffffff, 2.2));
const handLight = new THREE.DirectionalLight(0xffffff, 1.4); handLight.position.set(-0.5, 1, 0.6); handScene.add(handLight);
const handHolder = new THREE.Group(); handScene.add(handHolder);
let fpArm = null, heldMesh = null, heldId = -1;

// ---------------- Game state ----------------
const G = {
  state: 'title', world: null, player: new Player(), inv: new Inventory(), mode: 'creative', seed: 0, time: 0.3,
  remotes: new Map(), isClient: false, camMode: 0, swingCount: 0, fpSwing: 1, wantSwing: false,
  mouseL: false, mouseR: false, breakCD: 0, placeCD: 0, mining: null, mineProg: 0, mineSwingT: 0,
  drownT: 0, regenT: 0, saveT: 0, lastHealthShown: -1, expectUnlock: false, pendingEdits: [], pendingWelcome: null,
};
const SAVE_KEY = 'bh_world';

// ---------------- Effects, powers, animals ----------------
const fx = new FX(scene, () => G.world);
const afterImages = new AfterImages(scene, 8);
const localTrail = new PowerTrail(scene, fx, afterImages);
let shakeAmt = 0;
const eggHandGeo = new THREE.IcosahedronGeometry(0.22, 1).scale(1, 1.28, 1);
function blockMesh(id) { return new THREE.Mesh(buildBlockGeometry(id), mats.opaque); }
const powerCtx = {
  player: () => G.player, world: () => G.world, fx,
  color: () => myColor(),
  eye: () => eyePos(new THREE.Vector3()), dir: () => lookDir(new THREE.Vector3()),
  handPos: () => { const e = eyePos(new THREE.Vector3()), p = G.player; return e.add(new THREE.Vector3(Math.cos(p.yaw) * 0.35, -0.3, -Math.sin(p.yaw) * 0.35)).addScaledVector(lookDir(new THREE.Vector3()), 0.5); },
  setBlock: (x, y, z, id) => { if (y < 0 || y >= H) return; G.world.setBlock(x, y, z, id); net.sendBlock(x, y, z, id); },
  send: m => net.sendCustom({ t: 'fx', ...m }),
  shake: a => { shakeAmt = Math.max(shakeAmt, a); },
  toast: m => toast(m),
  ghost: () => afterImages.spawn(localModel, myColor()),
  mobRay: (o, d, max) => mobs.raycast(o, d, max),
  hurtMobsNear: (x, y, z, r, dmg, knock) => {
    const from = new THREE.Vector3(x, y, z);
    for (const m of mobs.mobs.values()) if (m.deadT < 0 && m.pos.distanceTo(from) < r) mobAct(m, 'hit', { dmg, knock, from: [x, y, z] });
  },
};
const powers = new Powers(powerCtx);
const mobs = new MobManager(scene, {
  world: () => G.world, fx: () => fx,
  players: () => {
    const l = [];
    if (G.world && G.state !== 'title') l.push({ pos: G.player.pos, holding: heldItemId() });
    for (const r of G.remotes.values()) if (r.seen) l.push({ pos: r.pos, holding: r.holding || 0 });
    return l;
  },
  setBlock: (x, y, z, id) => powerCtx.setBlock(x, y, z, id),
  netFx: m => net.sendCustom({ t: 'fx', ...m }),
  netDrop: d => net.sendCustom({ t: 'drop', d }),
  netPickup: id => net.sendCustom({ t: 'pickup', id }),
  myIdTag: () => (net.online ? net.myId.slice(-6) : 'l'),
  localPos: () => (G.world && G.state === 'playing' ? G.player.pos : null),
  give: (item, n) => G.inv.add(item, n) < n,
  blockMesh,
  dismount: m => { if (G.riding === m) dismount(); },
});
function heldItemId() { const s = G.inv.selected(); return s ? s.id : 0; }
let mySkinColor = null;
function myColor() { return powerColor(settings.power || 'none', mySkinColor); }

// ---------------- Skin ----------------
const mySkin = { canvas: null, dataURL: '', detected: false, slim: false };
function resolveSlim() { return settings.skinModel === 'auto' ? mySkin.detected : settings.skinModel === 'slim'; }
function setMySkin(canvasIn, detected, persist = true) {
  mySkin.canvas = canvasIn; mySkin.detected = detected; mySkin.slim = resolveSlim();
  mySkin.dataURL = canvasIn.toDataURL('image/png');
  mySkinColor = skinColor(canvasIn);
  afterImages.disposeFor(localModel);
  if (persist) localStorage.setItem('bh_skin', JSON.stringify({ data: mySkin.dataURL, slim: detected }));
  localModel.setSkin(mySkin.canvas, mySkin.slim);
  rebuildArm();
  const pc = $('skinPreview');
  drawSkinPreview(pc.getContext('2d'), mySkin.canvas, mySkin.slim);
  if (net.online) net.sendSkin();
  refreshPowerUI();
}
function rebuildArm() {
  if (fpArm) { handHolder.remove(fpArm); fpArm.userData.dispose(); }
  fpArm = makeFirstPersonArm(mySkin.canvas, mySkin.slim);
  handHolder.add(fpArm);
  heldId = -1;
}
const localModel = new PlayerModel(defaultSkinCanvas(), false);
localModel.root.visible = false; scene.add(localModel.root);

async function initSkin() {
  try {
    const saved = JSON.parse(localStorage.getItem('bh_skin') || 'null');
    if (saved && saved.data) {
      const img = await loadImage(saved.data);
      const r = processSkin(img); setMySkin(r.canvas, !!saved.slim, false); return;
    }
  } catch { }
  setMySkin(defaultSkinCanvas(), false, false);
}

// ---------------- Networking ----------------
const net = new Net({
  getWorldInfo: () => ({ seed: G.seed, mode: G.mode, time: G.time, edits: G.world ? G.world.serializeEdits() : [] }),
  getProfile: () => ({ name: settings.name, skin: mySkin.dataURL, slim: mySkin.slim }),
  getState: () => {
    const p = G.player;
    const s = { p: [+p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2)], y: +p.yaw.toFixed(3), pi: +p.pitch.toFixed(3), sn: p.sneak ? 1 : 0, sw: G.swingCount,
      tk: powers.trailKind(p), po: G.riding ? 'sit' : powers.pose(p), c: myColor().map(v => +v.toFixed(2)), h: heldItemId() };
    if (G.riding) { const m = G.riding; s.rd = [m.id, +m.pos.x.toFixed(2), +m.pos.y.toFixed(2), +m.pos.z.toFixed(2), +m.yaw.toFixed(2)]; }
    return s;
  },
  custom: (m, from) => onCustom(m, from),
  getWorldTime: () => G.time,
  setTime: v => { G.time = v; },
  addRemote, removeRemote,
  remoteState: (id, s) => {
    const r = G.remotes.get(id); if (!r || !s || !s.p) return;
    r.t.set(s.p[0], s.p[1], s.p[2]); r.yaw = s.y; r.pitch = s.pi; r.sneak = !!s.sn;
    if (s.sw !== r.sw) { r.sw = s.sw; r.swingNow = true; }
    if (!r.seen) { r.pos.copy(r.t); r.seen = true; }
    r.tk = s.tk || null; r.pose = s.po || null; r.col = Array.isArray(s.c) ? s.c : [1, 1, 1]; r.holding = s.h || 0;
    // Remote rider drives the animal they're on (host is authoritative for everything else).
    if (s.rd && mobs.authority) { const m = mobs.mobs.get(s.rd[0]); if (m) { m.rider = id; m.pos.set(s.rd[1], s.rd[2], s.rd[3]); m.yaw = s.rd[4]; } }
    else if (mobs.authority) for (const m of mobs.mobs.values()) if (m.rider === id) m.rider = null;
  },
  remoteSkin: (id, skin, slim) => { const r = G.remotes.get(id); if (r) applyRemoteSkin(r, skin, slim); },
  applyBlock: (x, y, z, b) => {
    if (!G.world || ![x, y, z, b].every(Number.isInteger) || b < 0 || !(b === 0 || BLOCKS[b])) return false;
    const old = G.world.getBlock(x, y, z);
    G.world.setBlock(x, y, z, b);
    if (b === 0 && old) spawnBreak(x, y, z, old);
    return true;
  },
  chat: (name, text) => addChat(name, text),
  onWelcome: m => { G.pendingWelcome = m; G.pendingEdits = []; clearRemotes(); for (const p of m.players) { addRemote(p.id, p.name, p.skin, p.slim); if (p.st) net.h.remoteState(p.id, p.st); } },
  onEdits: e => { G.pendingEdits.push(...e); },
  onReady: () => {
    const m = G.pendingWelcome; if (!m) return;
    G.isClient = true;
    startWorld({ seed: m.seed, mode: m.mode, time: m.time, edits: G.pendingEdits, inv: null, player: null });
    G.pendingEdits = [];
  },
  onDisconnect: reason => { toast(reason); quitToTitle(false); },
});

function addRemote(id, name, skin, slim) {
  if (G.remotes.has(id)) removeRemote(id);
  const model = new PlayerModel(defaultSkinCanvas(), false, name);
  scene.add(model.root);
  const r = { id, name, model, pos: new THREE.Vector3(0, -100, 0), t: new THREE.Vector3(0, -100, 0), yaw: 0, pitch: 0, sneak: false, sw: 0, swingNow: false, seen: false, speed: 0, moveYaw: 0 };
  G.remotes.set(id, r);
  if (skin) applyRemoteSkin(r, skin, slim);
}
function removeRemote(id) { const r = G.remotes.get(id); if (!r) return; scene.remove(r.model.root); afterImages.disposeFor(r.model); if (r.trail) r.trail.dispose(); r.model.dispose(); G.remotes.delete(id); }

// Messages for effects, animals and item drops.
function onCustom(m, from) {
  switch (m.t) {
    case 'fx': playRemoteFx(m); return true;
    case 'drop': { const d = m.d; if (d && !mobs.drops.has(d.id)) mobs.createDrop(d.id, d.item, d.count, d.x, d.y, d.z, d.v, d.extra); return true; }
    case 'pickup': mobs.removeDrop(m.id); return true;
    case 'mobs': if (!mobs.authority) mobs.applySnapshot(m.l); return false;
    case 'mobact': { const mob = mobs.mobs.get(m.id); if (mob && mobs.authority) mobAct(mob, m.act, m.o || {}, from); return false; }
    case 'mobspawn': if (mobs.authority) mobs.hatchAt(m.x, m.y, m.z, m.type, !!m.baby); return false;
  }
  return false;
}
function playRemoteFx(m) {
  const a = m.a || [], col = Array.isArray(m.col) ? m.col : [1, 0.8, 0.2];
  const V = (i) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
  switch (m.k) {
    case 'fireball': fireballFx(powerCtx, V(0), V(3), col, false); break;
    case 'slam': slamFx(fx, a[0], a[1], a[2]); break;
    case 'blink': blinkFx(fx, V(0), V(3), col); break;
    case 'bolt': lightningFx(powerCtx, V(0), col); break;
    case 'ice': iceBeamFx(fx, V(0), V(3), col); break;
    case 'boom': fx.ring(a[0], a[1] + 0.9, a[2], [1, 1, 1], 5, 0.5); playTone(60, 0.4, 'sawtooth', 0.1); break;
    case 'zap': case 'takeoff': fx.ring(a[0], a[1] + 0.1, a[2], col, 3, 0.4); break;
    case 'hatch': if (!mobs.authority) mobs.hatchAt(a[0], a[1], a[2], a[3], !!a[4]); break;
    case 'throw': throwEggFx(V(0), V(3), false); break;
  }
}

// Animal interactions. Runs on the host (or single player); clients forward requests.
function mobAct(mob, act, o = {}, from = 'me') {
  if (!mobs.authority) { net.sendCustom({ t: 'mobact', id: mob.id, act, o }); if (act === 'hit') { mob.hurtT = 0.3; } return; }
  const src = o.from ? new THREE.Vector3(...o.from) : null;
  if (act === 'hit') mobs.hurt(mob, o.dmg || 1, src, o.knock ?? 4);
  else if (act === 'feed') mobs.feed(mob);
  else if (act === 'shear') mobs.shear(mob);
}

function throwEggFx(o, d, owner) {
  const mesh = new THREE.Mesh(eggHandGeo, new THREE.MeshLambertMaterial({ color: ITEMS[EGG].colors[0] }));
  mesh.scale.setScalar(0.6);
  fx.projectile({
    pos: o.clone(), vel: d.clone().multiplyScalar(16), grav: 20, mesh, life: 4,
    hitMob: owner ? (p, dir, max) => mobs.raycast(p, dir, max) : null,
    onHit: (hit, p, mh) => {
      fx.burst(p.pos.x, p.pos.y, p.pos.z, [[1, 1, 0.95], [1, 0.85, 0.2]], 14, 2.5, { glow: false, grav: 12, life: 0.6 });
      playSound('sand', 'place');
      if (mh) mobAct(mh.mob, 'hit', { dmg: 0.5, knock: 2, from: [p.pos.x, p.pos.y, p.pos.z] });
      if (owner && Math.random() < 0.3) {
        const x = p.pos.x, y = hit ? hit.y + 1 + Math.min(0, hit.ny) : p.pos.y, z = p.pos.z;
        if (mobs.authority) mobs.hatchAt(x, y, z, 'hen', true); else net.sendCustom({ t: 'mobspawn', x, y, z, type: 'hen', baby: 1 });
      }
    },
  });
}

// Riding
function mount(m) {
  G.riding = m; m.rider = net.online ? net.myId : 'me'; m.riderLocal = true; m.state = 'idle';
  toast('Riding! WASD to steer, Space to jump, Shift to get off.');
}
function dismount() {
  const m = G.riding; if (!m) return;
  m.rider = null; m.riderLocal = false; G.riding = null;
  G.player.pos.set(m.pos.x + 1, m.pos.y + 0.2, m.pos.z); G.player.vel.set(0, 0, 0);
  for (let k = 0; k < 4 && G.player.collides(G.world, G.player.pos.x, G.player.pos.y, G.player.pos.z); k++) G.player.pos.y += 1;
}
function updateRiding(dt, input) {
  const m = G.riding, p = G.player;
  if (!m || !mobs.mobs.has(m.id) || m.deadT >= 0) { G.riding = null; return false; }
  if (input.sneak) { dismount(); return false; }
  m.yaw += (Math.atan2(Math.sin(p.yaw + Math.PI - m.yaw), Math.cos(p.yaw + Math.PI - m.yaw))) * Math.min(1, dt * 6);
  const fx_ = -Math.sin(p.yaw) * input.fwd + Math.cos(p.yaw) * input.strafe, fz_ = -Math.cos(p.yaw) * input.fwd - Math.sin(p.yaw) * input.strafe;
  const l = Math.hypot(fx_, fz_) || 1;
  const spd = m.info.speed * (input.sprint ? 4.2 : 3);
  if (input.jump && m.onGround) m.vel.y = 8;
  m.physics(dt, G.world, input.fwd || input.strafe ? fx_ / l : 0, input.fwd || input.strafe ? fz_ / l : 0, spd);
  p.pos.set(m.pos.x, m.pos.y + m.info.seat * m.scale - 0.55, m.pos.z); p.vel.set(0, 0, 0); p.maxFallY = null;
  p.speed = 0; p.onGround = false;
  return true;
}
function clearRemotes() { for (const id of [...G.remotes.keys()]) removeRemote(id); }
async function applyRemoteSkin(r, skin, slim) {
  if (typeof skin !== 'string' || !skin.startsWith('data:image/') || skin.length > 400000) return;
  try { const img = await loadImage(skin); const p = processSkin(img); r.model.setSkin(p.canvas, !!slim); } catch { }
}

// ---------------- World lifecycle ----------------
function loadSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { return null; } }
function saveWorld() {
  if (!G.world || G.isClient || G.state === 'loading') return;
  const p = G.player;
  const data = {
    v: 1, seed: G.seed, mode: G.mode, time: G.time, edits: G.world.serializeEdits(), inv: G.inv.toJSON(), mobs: mobs.serialize(),
    player: { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: p.pitch, flying: p.flying, health: p.health },
  };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch { toast('Could not save (storage full)'); }
}

function startWorld(o) {
  if (G.world) G.world.dispose();
  G.seed = o.seed >>> 0; G.mode = o.mode || 'creative'; G.time = o.time ?? 0.3;
  G.world = new World(G.seed, scene, mats);
  G.world.renderDist = settings.renderDist;
  G.world.loadEdits(o.edits);
  G.inv = new Inventory();
  if (o.inv) G.inv.load(o.inv); else if (G.mode === 'creative') G.inv.setCreativeDefaults();
  const p = G.player = new Player();
  p.onDamage = n => damage(n); p.onStep = () => stepSound();
  mobs.clear(); mobs.authority = !G.isClient; G.riding = null;
  if (o.mobs) mobs.load(o.mobs);
  powers.setPower(settings.power || 'none');
  if (o.player) {
    p.pos.set(o.player.x, o.player.y, o.player.z); p.yaw = o.player.yaw || 0; p.pitch = o.player.pitch || 0;
    p.flying = !!o.player.flying && G.mode === 'creative'; p.health = o.player.health ?? 20;
    G.needSpawn = false;
  } else {
    const s = G.world.findSpawn(); p.pos.set(s.x, s.y, s.z); G.needSpawn = true;
  }
  G.state = 'loading'; showScreen('scrLoading'); $('loadingText').textContent = 'Generating world…';
  $('hud').classList.add('hidden');
  updateModeButton();
}

function finishLoading() {
  const p = G.player;
  if (G.needSpawn) {
    let y = H - 1; const x = Math.floor(p.pos.x), z = Math.floor(p.pos.z);
    while (y > 0 && !G.world.isSolid(x, y, z)) y--;
    p.pos.y = y + 1; G.needSpawn = false;
  }
  G.state = 'playing';
  showScreen(null); $('hud').classList.remove('hidden');
  renderHotbar(); renderHearts(true);
  $('roomTag').classList.toggle('hidden', !net.online);
  if (net.online) $('roomTag').textContent = (net.role === 'host' ? 'Hosting · code ' : 'Online · room ') + net.code;
  lockPointer();
}

function quitToTitle(save = true) {
  if (save) saveWorld();
  net.close(); clearRemotes(); mobs.clear(); G.riding = null;
  if (G.world) { G.world.dispose(); G.world = null; }
  G.isClient = false; G.state = 'title';
  $('hud').classList.add('hidden'); localModel.root.visible = false;
  if (document.pointerLockElement) { G.expectUnlock = true; document.exitPointerLock(); }
  showScreen('scrTitle'); refreshTitle();
}

// ---------------- Interaction ----------------
const tmpV = new THREE.Vector3(), dirV = new THREE.Vector3();
function eyePos(out) { const p = G.player; return out.set(p.pos.x, p.pos.y + p.eye, p.pos.z); }
function lookDir(out) { const p = G.player; const cp = Math.cos(p.pitch); return out.set(-Math.sin(p.yaw) * cp, Math.sin(p.pitch), -Math.cos(p.yaw) * cp); }

function swing() { G.swingCount++; G.fpSwing = 0; G.wantSwing = true; }

function breakBlock(hit) {
  const id = hit.id, w = G.world;
  if (G.mode === 'survival' && BLOCKS[id].hardness === Infinity) return;
  w.setBlock(hit.x, hit.y, hit.z, 0);
  net.sendBlock(hit.x, hit.y, hit.z, 0);
  spawnBreak(hit.x, hit.y, hit.z, id);
  playSound(BLOCKS[id].sound, 'dig');
  if (G.mode === 'survival') { const d = BLOCKS[id].drop; if (d) G.inv.add(d, 1); }
}

function placeBlock(hit) {
  const s = G.inv.selected(); if (!s || isItem(s.id)) return false;
  const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz;
  if (y < 0 || y >= H || !G.world.isLoaded(x, z)) return false;
  const cur = G.world.getBlock(x, y, z);
  if (cur && TYPE[cur] !== LIQUID) return false;
  if (SOLID[s.id]) {
    const hits = (px, py, pz, h) => x + 1 > px - 0.3 && x < px + 0.3 && y + 1 > py && y < py + h && z + 1 > pz - 0.3 && z < pz + 0.3;
    const p = G.player;
    if (hits(p.pos.x, p.pos.y, p.pos.z, p.height)) return false;
    for (const r of G.remotes.values()) if (hits(r.pos.x, r.pos.y, r.pos.z, 1.8)) return false;
  }
  G.world.setBlock(x, y, z, s.id);
  net.sendBlock(x, y, z, s.id);
  playSound(BLOCKS[s.id].sound, 'place');
  if (G.mode === 'survival') G.inv.consumeSelected();
  return true;
}

function spawnBreak(x, y, z, id) {
  if (!settings.particles) return;
  const c = COLORS[id] || [1, 1, 1];
  for (let i = 0; i < 14; i++) {
    if (particles.length >= MAXP) particles.shift();
    const k = 0.75 + Math.random() * 0.4;
    particles.push({ x: x + Math.random(), y: y + Math.random(), z: z + Math.random(), vx: (Math.random() - 0.5) * 3, vy: Math.random() * 3 + 1, vz: (Math.random() - 0.5) * 3, life: 0.6 + Math.random() * 0.5, r: c[0] * k, g: c[1] * k, b: c[2] * k });
  }
}

function updateInteraction(dt) {
  const w = G.world;
  const hit = w.raycast(eyePos(tmpV), lookDir(dirV), G.mode === 'creative' ? 6 : 5);
  selBox.visible = !!hit && G.state === 'playing';
  if (hit) selBox.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
  G.breakCD -= dt; G.placeCD -= dt;
  const locked = !!document.pointerLockElement || G.testInput;
  const mh = mobs.raycast(eyePos(tmpV), lookDir(dirV), 4.5);
  const mobFirst = mh && (!hit || mh.dist < eyePos(new THREE.Vector3()).distanceTo(new THREE.Vector3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5)) - 0.4);
  if (mobFirst) selBox.visible = false;
  // Hitting animals
  if (G.mouseL && locked && mobFirst) {
    if (G.breakCD <= 0) {
      const p = G.player, strong = powers.id === 'strength';
      mobAct(mh.mob, 'hit', { dmg: strong ? 6 : 1, knock: strong ? 14 : 4, from: [p.pos.x, p.pos.y, p.pos.z] });
      if (strong) { fx.ring(mh.mob.pos.x, mh.mob.pos.y + 0.5, mh.mob.pos.z, [1, 0.9, 0.6], 2, 0.3); shakeAmt = Math.max(shakeAmt, 0.2); }
      fx.burst(mh.mob.pos.x, mh.mob.pos.y + mh.mob.h * 0.6, mh.mob.pos.z, [1, 1, 1], 6, 2, { grav: 2, life: 0.3 });
      swing(); G.breakCD = 0.4;
    }
    G.mining = null; crackMesh.visible = false;
  } else if (G.mouseL && locked && hit) {
    if (G.mode === 'creative' || powers.id === 'strength') {
      if (powers.id === 'strength' && G.breakCD <= 0) { fx.burst(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, [1, 0.9, 0.6], 8, 3, { grav: 2, life: 0.3 }); shakeAmt = Math.max(shakeAmt, 0.08); }
      if (G.breakCD <= 0) { breakBlock(hit); swing(); G.breakCD = 0.25; }
      crackMesh.visible = false;
    } else {
      const key = hit.x + ',' + hit.y + ',' + hit.z;
      if (G.mining !== key) { G.mining = key; G.mineProg = 0; }
      const hard = BLOCKS[hit.id].hardness;
      if (hard !== Infinity) G.mineProg += dt / hard;
      G.mineSwingT -= dt;
      if (G.mineSwingT <= 0) { swing(); playSound(BLOCKS[hit.id].sound, 'hit'); G.mineSwingT = 0.28; }
      if (G.mineProg >= 1) { breakBlock(hit); G.mining = null; G.mineProg = 0; crackMesh.visible = false; G.breakCD = 0.15; }
      else {
        crackMesh.visible = G.mineProg > 0;
        crackMesh.position.copy(selBox.position);
        crackMesh.material.map = crackTex[Math.min(9, Math.floor(G.mineProg * 10))];
      }
    }
  } else { G.mining = null; G.mineProg = 0; crackMesh.visible = false; }
  // Using / placing
  if ((G.mouseR || G.keyPlace) && locked && G.placeCD <= 0) {
    G.placeCD = 0.25;
    const s = G.inv.selected(), id = s ? s.id : 0;
    if (mobFirst) {
      const m = mh.mob;
      if (id === B.LEAVES) { mobAct(m, 'feed'); if (G.mode === 'survival') G.inv.consumeSelected(); swing(); playSound('grass', 'dig'); return; }
      if (!id && m.type === 'sheep' && !m.sheared && !m.baby) { mobAct(m, 'shear'); swing(); return; }
      if (!id && m.info.ride && !m.baby && !m.rider) { mount(m); return; }
    }
    if (id === EGG) {
      const o = powerCtx.handPos(), d = lookDir(new THREE.Vector3()).clone();
      throwEggFx(o, d, true); net.sendCustom({ t: 'fx', k: 'throw', a: [o.x, o.y, o.z, d.x, d.y, d.z] });
      if (G.mode === 'survival') G.inv.consumeSelected();
      swing(); playTone(500, 0.06, 'sine', 0.05); G.placeCD = 0.3; return;
    }
    if (id && isItem(id) && ITEMS[id].kind === 'spawn') {
      if (!hit) return;
      const x = hit.x + hit.nx + 0.5, y = hit.y + hit.ny, z = hit.z + hit.nz + 0.5;
      if (mobs.authority) mobs.hatchAt(x, y, z, ITEMS[id].mob, false); else net.sendCustom({ t: 'mobspawn', x, y, z, type: ITEMS[id].mob, baby: 0 });
      if (G.mode === 'survival') G.inv.consumeSelected();
      swing(); G.placeCD = 0.5; return;
    }
    if (hit && placeBlock(hit)) swing();
  }
}

// ---------------- Health ----------------
function damage(n) {
  if (G.mode !== 'survival' || G.state !== 'playing') return;
  const p = G.player; p.health = Math.max(0, p.health - n);
  playTone(180, 0.15, 'sawtooth', 0.12);
  const h = $('hurt'); h.style.opacity = 1; setTimeout(() => (h.style.opacity = 0), 150);
  if (p.health <= 0) die();
}
function die() {
  G.state = 'dead'; G.expectUnlock = true; document.exitPointerLock();
  showScreen('scrDeath');
}
function respawn() {
  const s = G.world.findSpawn(); const p = G.player;
  p.pos.set(s.x, s.y + 1, s.z); p.vel.set(0, 0, 0); p.health = 20; p.maxFallY = null;
  G.needSpawn = true; G.state = 'loading'; showScreen('scrLoading'); $('loadingText').textContent = 'Respawning…';
}

// ---------------- Input ----------------
const keys = new Set();
let lastW = 0, lastSpace = 0, wheelAcc = 0;
function lockPointer() {
  if (G.state !== 'playing') return;
  resumeAudio();
  try {
    const r = canvas.requestPointerLock({ unadjustedMovement: false });
    if (r && r.catch) r.catch(() => $('clickToPlay').classList.remove('hidden'));
  } catch { $('clickToPlay').classList.remove('hidden'); }
}
$('clickToPlay').addEventListener('click', () => { $('clickToPlay').classList.add('hidden'); lockPointer(); });
canvas.addEventListener('click', () => { if (G.state === 'playing' && !document.pointerLockElement && isNoScreen()) lockPointer(); });

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if (locked) { $('clickToPlay').classList.add('hidden'); showScreen(null); G.expectUnlock = false; return; }
  keys.clear(); G.mouseL = G.mouseR = false; G.keyPlace = false;
  if (G.expectUnlock) { G.expectUnlock = false; return; }
  if (G.state === 'playing' && isNoScreen()) openPause();
});
document.addEventListener('pointerlockerror', () => { if (G.state === 'playing') $('clickToPlay').classList.remove('hidden'); });

document.addEventListener('mousemove', e => {
  if (document.pointerLockElement !== canvas) return;
  const s = 0.0022 * settings.sens, p = G.player;
  p.yaw -= e.movementX * s;
  p.pitch -= e.movementY * s * (settings.invertY ? -1 : 1);
  p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch));
});
document.addEventListener('mousedown', e => {
  if (document.pointerLockElement !== canvas) return;
  if (e.button === 0) { G.mouseL = true; G.breakCD = 0; }
  if (e.button === 2) { G.mouseR = true; G.placeCD = 0; }
});
document.addEventListener('mouseup', e => { if (e.button === 0) G.mouseL = false; if (e.button === 2) G.mouseR = false; });
document.addEventListener('contextmenu', e => e.preventDefault());
document.addEventListener('wheel', e => {
  if (document.pointerLockElement !== canvas) return;
  wheelAcc += e.deltaY;
  while (Math.abs(wheelAcc) >= 60) { selectSlot((G.inv.sel + (wheelAcc > 0 ? 1 : 8)) % 9); wheelAcc -= Math.sign(wheelAcc) * 60; }
}, { passive: true });

function isNoScreen() { return !document.querySelector('.screen:not(.hidden)'); }

document.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (document.activeElement === $('chatInput')) {
    if (e.key === 'Enter') { sendChat($('chatInput').value); closeChat(true); }
    else if (e.key === 'Escape') closeChat(false);
    return;
  }
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') && e.target.type !== 'range' && e.target.type !== 'checkbox') return;
  if (G.state === 'playing' && !$('scrInv').classList.contains('hidden')) {
    if (k === 'e') { closeInventory(true); e.preventDefault(); }
    else if (e.key === 'Escape') closeInventory(false);
    return;
  }
  if (G.state !== 'playing' || document.pointerLockElement !== canvas) return;
  if (e.ctrlKey || e.metaKey) { e.preventDefault(); return; }
  if (!e.repeat) {
    const now = performance.now();
    if (k === 'w') { if (now - lastW < 280) G.player.sprint = true; lastW = now; }
    if (k === ' ') { if ((G.mode === 'creative' || G.player.canFly) && now - lastSpace < 280) { G.player.flying = !G.player.flying; G.player.vel.y = 0; lastSpace = 0; } else lastSpace = now; }
    if (k >= '1' && k <= '9') selectSlot(+k - 1);
    if (k === 'e') { openInventory(); e.preventDefault(); return; }
    if (k === 't' || k === '/') { openChat(k === '/' ? '/' : ''); e.preventDefault(); return; }
    if (k === 'v') cycleCamera();
    if (k === 'q') { G.keyPlace = true; G.placeCD = 0; }
    if (k === 'f') powers.press();
  }
  keys.add(k);
  if ([' ', 'tab'].includes(k)) e.preventDefault();
});
document.addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys.delete(k); if (k === 'q') G.keyPlace = false; if (k === 'f') powers.release(); });
window.addEventListener('blur', () => { keys.clear(); G.mouseL = G.mouseR = false; });

function readInput() {
  return {
    fwd: (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0),
    strafe: (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0),
    jump: keys.has(' '), sneak: keys.has('shift'), sprint: keys.has('r'),
  };
}

function selectSlot(i) { G.inv.sel = i; G.inv.touch(); const s = G.inv.selected(); showHeldName(s ? nameOf(s.id) : ''); }
function cycleCamera() { G.camMode = (G.camMode + 1) % 3; updateCamButton(); }
function updateCamButton() { $('btnCamP').textContent = 'Camera: ' + ['1st person', '3rd (back)', '3rd (front)'][G.camMode]; }
function updateModeButton() { $('btnModeP').textContent = 'Mode: ' + (G.mode === 'creative' ? 'Creative' : 'Survival'); }
function setMode(m) {
  G.mode = m; if (m === 'survival') G.player.flying = false;
  if (m === 'creative' && !G.inv.slots.some(Boolean)) G.inv.setCreativeDefaults();
  updateModeButton(); renderHearts(true); G.inv.touch(); toast('Game mode: ' + m);
}

// ---------------- Screens ----------------
let returnTo = 'scrTitle';
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('hidden', s.id !== id));
}
function openPause() {
  showScreen('scrPause'); saveWorld();
  $('hostInfo').classList.toggle('hidden', !net.online);
  $('btnHost').classList.toggle('hidden', net.online || G.isClient);
  if (net.online) $('hostCode').textContent = net.code;
  updateCamButton(); updateModeButton();
}
function resume() { showScreen(null); lockPointer(); }
function refreshTitle() {
  const s = loadSave();
  $('btnContinue').disabled = !s;
  $('btnContinue').textContent = s ? `Continue World (${s.mode})` : 'Continue World';
  $('nameInput').value = settings.name;
  $('overwriteWarn').classList.toggle('hidden', !s);
}

$('nameInput').addEventListener('change', e => { settings.name = (e.target.value.trim() || settings.name).slice(0, 16); saveSettings(); localModel.setName && null; });
$('btnContinue').onclick = () => { const s = loadSave(); if (s) startWorld(s); };
$('btnNew').onclick = () => showScreen('scrNew');
$('btnNewBack').onclick = () => showScreen('scrTitle');
$('btnCreate').onclick = () => {
  const txt = $('seedInput').value.trim();
  const seed = txt ? (/^-?\d+$/.test(txt) ? (+txt >>> 0) : hashStr(txt)) : (Math.random() * 4294967296) >>> 0;
  localStorage.removeItem(SAVE_KEY);
  startWorld({ seed, mode: $('modeInput').value });
};
$('btnJoinMenu').onclick = () => { $('joinStatus').textContent = ''; showScreen('scrJoin'); $('codeInput').focus(); };
$('btnJoinBack').onclick = () => { net.close(); showScreen('scrTitle'); };
$('btnJoin').onclick = async () => {
  const code = $('codeInput').value.trim();
  if (code.length !== 5) { $('joinStatus').textContent = 'Codes are 5 characters.'; return; }
  $('joinStatus').textContent = 'Connecting…'; $('btnJoin').disabled = true;
  try { await net.join(code); $('joinStatus').textContent = 'Connected! Downloading world…'; }
  catch (e) { net.close(); $('joinStatus').textContent = e.message || String(e); }
  $('btnJoin').disabled = false;
};
$('btnResume').onclick = resume;
$('btnHost').onclick = async () => {
  $('btnHost').disabled = true; $('btnHost').textContent = 'Opening…';
  try {
    const code = await net.host();
    $('hostCode').textContent = code; $('hostInfo').classList.remove('hidden'); $('btnHost').classList.add('hidden');
    $('roomTag').textContent = 'Hosting · code ' + code; $('roomTag').classList.remove('hidden');
    addChat(null, `Online! Room code: ${code}`);
  } catch (e) { toast('Could not go online: ' + (e.message || e.type || e)); }
  $('btnHost').disabled = false; $('btnHost').textContent = 'Open to Friends (Online)';
};
$('btnQuit').onclick = () => quitToTitle(true);
$('btnCamP').onclick = cycleCamera;
$('btnModeP').onclick = () => setMode(G.mode === 'creative' ? 'survival' : 'creative');
$('btnRespawn').onclick = respawn;
for (const [btn, from] of [['btnSettingsT', 'scrTitle'], ['btnSettingsP', 'scrPause']]) $(btn).onclick = () => { returnTo = from; openSettings(); };
for (const [btn, from] of [['btnSkinT', 'scrTitle'], ['btnSkinP', 'scrPause']]) $(btn).onclick = () => { returnTo = from; openSkin(); };
for (const [btn, from] of [['btnHelpT', 'scrTitle'], ['btnHelpP', 'scrPause']]) $(btn).onclick = () => { returnTo = from; showScreen('scrHelp'); };
$('btnHelpDone').onclick = () => showScreen(returnTo);

// Settings screen
const S_RANGE = ['renderDist', 'fov', 'sens', 'volume'], S_SELECT = ['res', 'fpsCap'], S_CHECK = ['showFps', 'showCoords', 'bob', 'particles', 'pixelated', 'invertY'];
function openSettings() {
  for (const k of S_RANGE) { $('s_' + k).value = settings[k]; $('v_' + k).textContent = fmt(k, settings[k]); }
  for (const k of S_SELECT) $('s_' + k).value = settings[k];
  for (const k of S_CHECK) $('s_' + k).checked = settings[k];
  showScreen('scrSettings');
}
const fmt = (k, v) => k === 'renderDist' ? v + ' chunks' : k === 'fov' ? v + '°' : k === 'volume' ? Math.round(v * 100) + '%' : (+v).toFixed(2);
for (const k of S_RANGE) $('s_' + k).addEventListener('input', e => { settings[k] = +e.target.value; $('v_' + k).textContent = fmt(k, settings[k]); applySettings(); });
for (const k of S_SELECT) $('s_' + k).addEventListener('change', e => { settings[k] = +e.target.value; applySettings(); });
for (const k of S_CHECK) $('s_' + k).addEventListener('change', e => { settings[k] = e.target.checked; applySettings(); });
$('btnSettingsDone').onclick = () => { saveSettings(); showScreen(returnTo); };
function applySettings() {
  if (G.world) G.world.renderDist = settings.renderDist;
  camera.fov = settings.fov; handCam.fov = 70;
  canvas.classList.toggle('pixelated', settings.pixelated);
  setVolume(settings.volume);
  resize();
}

// Skin screen
function openSkin() { $('skinModel').value = settings.skinModel; $('skinStatus').textContent = ''; refreshPowerUI(); drawSkinPreview($('skinPreview').getContext('2d'), mySkin.canvas, mySkin.slim); showScreen('scrSkin'); }
$('btnSkinDone').onclick = () => showScreen(returnTo);
$('powerSel').innerHTML = Object.entries(POWERS).map(([k, v]) => `<option value="${k}">${v.name}</option>`).join('');
function refreshPowerUI() {
  $('powerSel').value = settings.power || 'none';
  $('powerDesc').textContent = POWERS[settings.power || 'none'].desc + (settings.power && settings.power !== 'none' ? ` Effect colour comes from your skin.` : '');
  const c = myColor().map(v => Math.round(v * 255));
  $('powerTag').innerHTML = settings.power && settings.power !== 'none' ? `<span style="color:rgb(${c})">⚡</span> ${POWERS[settings.power].name} [F]` : '';
}
$('powerSel').addEventListener('change', e => { settings.power = e.target.value; saveSettings(); powers.setPower(settings.power); refreshPowerUI(); });
// Bundled hero skins (skins/index.json): face icons; clicking wears the skin and picks its power.
(async () => {
  let list = [];
  try { list = await (await fetch('skins/index.json')).json(); } catch { return; }
  const box = $('skinPresets');
  for (const s of list) {
    const b = document.createElement('button'); b.className = 'preset'; b.title = `${s.name} (${POWERS[s.power]?.name || 'No power'})`;
    const cv = document.createElement('canvas'); cv.width = cv.height = 8;
    const img = new Image();
    img.onload = () => { const g = cv.getContext('2d'); g.drawImage(img, 8, 8, 8, 8, 0, 0, 8, 8); if (img.height >= 32) g.drawImage(img, 40, 8, 8, 8, 0, 0, 8, 8); };
    img.src = 'skins/' + s.file;
    const label = document.createElement('span'); label.textContent = s.name;
    b.append(cv, label);
    b.onclick = async () => {
      try {
        await loadSkinBlob(await (await fetch('skins/' + s.file)).blob());
        settings.power = POWERS[s.power] ? s.power : 'none'; saveSettings(); powers.setPower(settings.power); refreshPowerUI();
        $('skinStatus').textContent = `Now wearing ${s.name} — power: ${POWERS[settings.power].name}. Skin by its Skindex creator.`;
      } catch { $('skinStatus').textContent = 'Could not load that skin.'; }
    };
    box.appendChild(b);
  }
})();
$('btnSkinFile').onclick = () => $('skinFile').click();
$('skinFile').addEventListener('change', e => { const f = e.target.files[0]; if (f) loadSkinBlob(f); e.target.value = ''; });
$('btnSkinUrl').onclick = async () => {
  const url = $('skinUrl').value.trim(); if (!url) return;
  $('skinStatus').textContent = 'Loading…';
  try {
    const r = await fetch(url, { mode: 'cors' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    await loadSkinBlob(await r.blob());
  } catch { $('skinStatus').textContent = 'That site blocks direct loading. Download the PNG, then use Upload.'; }
};
$('skinModel').addEventListener('change', e => { settings.skinModel = e.target.value; saveSettings(); setMySkin(mySkin.canvas, mySkin.detected, true); });
$('btnSkinReset').onclick = () => { localStorage.removeItem('bh_skin'); setMySkin(defaultSkinCanvas(), false, false); $('skinStatus').textContent = 'Default skin restored.'; };
$('btnSkin3D').onclick = () => {
  if (G.state === 'playing') { G.camMode = 2; showScreen(null); lockPointer(); toast('Press V to change the camera'); }
  else $('skinStatus').textContent = 'Join or start a world, then use this to see your skin in 3D.';
};
const skinScr = $('scrSkin');
skinScr.addEventListener('dragover', e => e.preventDefault());
skinScr.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) loadSkinBlob(f); });
document.addEventListener('paste', e => {
  if (skinScr.classList.contains('hidden')) return;
  const it = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/'));
  if (it) loadSkinBlob(it.getAsFile());
});
async function loadSkinBlob(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    const r = processSkin(img);
    setMySkin(r.canvas, r.slim, true);
    $('skinStatus').textContent = `Skin loaded (${r.slim ? 'slim' : 'classic'} arms detected).`;
  } catch (e) { $('skinStatus').textContent = e.message || 'Not a valid skin image.'; }
  URL.revokeObjectURL(url);
}

// ---------------- HUD ----------------
let hotVer = -1;
function slotHTML(s, sel) {
  if (!s) return `<div class="slot${sel ? ' sel' : ''}"></div>`;
  const n = G.mode === 'survival' && s.count > 1 ? `<span class="n">${s.count}</span>` : '';
  return `<div class="slot${sel ? ' sel' : ''}" title="${nameOf(s.id)}"><img src="${ICONS[s.id]}">${n}</div>`;
}
function renderHotbar() {
  hotVer = G.inv.version;
  $('hotbar').innerHTML = G.inv.slots.slice(0, 9).map((s, i) => slotHTML(s, i === G.inv.sel)).join('');
  if (!$('scrInv').classList.contains('hidden')) renderInventory();
}
function renderHearts(force) {
  const p = G.player;
  if (!force && p.health === G.lastHealthShown) return;
  G.lastHealthShown = p.health;
  if (G.mode !== 'survival') { $('hearts').innerHTML = ''; return; }
  let h = '';
  for (let i = 0; i < 10; i++) { const v = p.health - i * 2; h += `<span style="color:${v >= 2 ? '#ff3b3b' : v === 1 ? '#ff9b9b' : '#3a1a1a'}">❤</span>`; }
  $('hearts').innerHTML = h;
}
let heldT = 0;
function showHeldName(n) { const el = $('heldName'); el.textContent = n; el.style.opacity = n ? 1 : 0; heldT = 2; }
let toastT = null;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => (t.style.opacity = 0), 2600); }

// Chat
function addChat(name, text) {
  const d = document.createElement('div');
  if (name) d.textContent = `<${name}> ${text}`; else { d.textContent = text; d.className = 'sys'; }
  const log = $('chatLog'); log.appendChild(d);
  while (log.children.length > 10) log.firstChild.remove();
  setTimeout(() => (d.style.opacity = 0), 9000);
}
function openChat(prefix) {
  G.expectUnlock = true; document.exitPointerLock();
  const i = $('chatInput'); i.classList.remove('hidden'); i.value = prefix; $('chatLog').classList.add('open');
  setTimeout(() => i.focus(), 0);
}
function closeChat(relock) {
  const i = $('chatInput'); i.blur(); i.classList.add('hidden'); $('chatLog').classList.remove('open');
  if (relock) lockPointer(); else $('clickToPlay').classList.remove('hidden');
}
function sendChat(text) {
  text = text.trim(); if (!text) return;
  if (text.startsWith('/')) return runCommand(text.slice(1).split(/\s+/));
  addChat(settings.name, text); net.sendChat(text);
}
function runCommand(a) {
  const p = G.player;
  switch (a[0]) {
    case 'time': G.time = a[1] === 'night' ? 0.75 : a[1] === 'day' ? 0.3 : (+a[1] || 0) % 1; addChat(null, 'Time set.'); break;
    case 'gamemode': case 'gm': setMode(/^(s|survival|0)$/.test(a[1]) ? 'survival' : 'creative'); break;
    case 'tp': if (a.length >= 4) { p.pos.set(+a[1], +a[2], +a[3]); p.vel.set(0, 0, 0); addChat(null, 'Teleported.'); } break;
    case 'seed': addChat(null, 'Seed: ' + G.seed); break;
    default: addChat(null, 'Commands: /time day|night, /gamemode creative|survival, /tp x y z, /seed');
  }
}

// Inventory screen
let cursorStack = null;
function openInventory() {
  G.expectUnlock = true; document.exitPointerLock();
  showScreen('scrInv'); renderInventory();
}
function closeInventory(relock) {
  if (cursorStack) { G.inv.add(cursorStack.id, cursorStack.count); cursorStack = null; }
  $('cursorStack').classList.add('hidden');
  showScreen(null);
  if (relock) lockPointer(); else $('clickToPlay').classList.remove('hidden');
}
function renderInventory() {
  const inv = G.inv, creative = G.mode === 'creative';
  $('invTitle').textContent = creative ? 'Creative — click a block to put it in your selected hotbar slot' : 'Inventory';
  $('invPalette').classList.toggle('hidden', !creative);
  $('invMain').classList.toggle('hidden', creative);
  $('craftBox').classList.toggle('hidden', creative);
  if (creative) $('invPalette').innerHTML = PALETTE.map(id => `<div class="slot" data-pal="${id}" title="${nameOf(id)}"><img src="${ICONS[id]}"></div>`).join('');
  else $('invMain').innerHTML = inv.slots.slice(9).map((s, i) => slotHTML(s, false).replace('<div class="slot', `<div data-slot="${i + 9}" class="slot`)).join('');
  $('invHot').innerHTML = inv.slots.slice(0, 9).map((s, i) => slotHTML(s, i === inv.sel).replace('<div class="slot', `<div data-slot="${i}" class="slot`)).join('');
  if (!creative) {
    $('craftList').innerHTML = RECIPES.map((r, i) => {
      const ok = inv.canCraft(r);
      const need = r.need.map(([id, n]) => `${n}× <img src="${ICONS[id]}" title="${nameOf(id)}">`).join(' + ');
      return `<div class="recipe${ok ? '' : ' no'}">${need} → ${r.out[1]}× <img src="${ICONS[r.out[0]]}"> ${nameOf(r.out[0])}<button data-craft="${i}" ${ok ? '' : 'disabled'}>Craft</button></div>`;
    }).join('');
  }
}
$('scrInv').addEventListener('mousedown', e => {
  const inv = G.inv;
  const pal = e.target.closest('[data-pal]');
  if (pal) { inv.slots[inv.sel] = { id: +pal.dataset.pal, count: 1 }; inv.touch(); playTone(660, 0.05, 'square', 0.05); return; }
  const cr = e.target.closest('[data-craft]');
  if (cr) { if (inv.craft(RECIPES[+cr.dataset.craft])) playTone(520, 0.08, 'square', 0.06); return; }
  const sl = e.target.closest('[data-slot]');
  if (!sl) return;
  const i = +sl.dataset.slot;
  if (G.mode === 'creative') { inv.sel = Math.min(i, 8); inv.touch(); return; }
  const s = inv.slots[i];
  if (!cursorStack) { cursorStack = s; inv.slots[i] = null; }
  else if (s && s.id === cursorStack.id) { const k = Math.min(64 - s.count, cursorStack.count); s.count += k; cursorStack.count -= k; if (!cursorStack.count) cursorStack = null; }
  else { inv.slots[i] = cursorStack; cursorStack = s; }
  inv.touch();
  const cs = $('cursorStack');
  cs.classList.toggle('hidden', !cursorStack);
  if (cursorStack) { cs.innerHTML = `<img src="${ICONS[cursorStack.id]}"><span class="n">${cursorStack.count}</span>`; moveCursor(e); }
});
function moveCursor(e) { const cs = $('cursorStack'); cs.style.left = e.clientX - 20 + 'px'; cs.style.top = e.clientY - 20 + 'px'; }
document.addEventListener('mousemove', e => { if (cursorStack) moveCursor(e); });

// ---------------- Rendering helpers ----------------
function resize() {
  const ih = window.innerHeight, iw = window.innerWidth;
  const h = settings.res ? Math.min(settings.res, ih) : ih;
  const w = Math.round(h * iw / ih);
  renderer.setSize(w, h, false);
  camera.aspect = handCam.aspect = iw / ih;
  camera.updateProjectionMatrix(); handCam.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

const skyDay = new THREE.Color(0.53, 0.72, 1.0), skyNight = new THREE.Color(0.02, 0.03, 0.08), skyWater = new THREE.Color(0.08, 0.2, 0.55);
const sunset = new THREE.Color(0.95, 0.55, 0.3);
function updateSky() {
  const a = G.time * Math.PI * 2, s = Math.sin(a);
  const day = Math.max(0, Math.min(1, s * 2.2 + 0.35));
  const col = skyNight.clone().lerp(skyDay, day);
  const dusk = Math.max(0, 1 - Math.abs(s) * 4) * 0.45;
  col.lerp(sunset, dusk);
  const p = G.player, under = p.headInWater;
  const fogCol = under ? skyWater : col;
  scene.background.copy(fogCol); scene.fog.color.copy(fogCol); mats.shared.uFogColor.value.copy(fogCol);
  mats.shared.uDay.value = day;
  ambient.intensity = 0.7 + 1.5 * day; sunLight.intensity = 0.3 + 1.3 * day;
  const far = settings.renderDist * CS - 2;
  const fn = under ? 2 : far * 0.62, ff = under ? 14 : far;
  mats.shared.uFogNear.value = scene.fog.near = fn; mats.shared.uFogFar.value = scene.fog.far = ff;
  camera.far = far + 120;
  const sd = tmpV.set(Math.cos(a), Math.sin(a), 0.25).normalize();
  sun.position.copy(camera.position).addScaledVector(sd, 100); sun.lookAt(camera.position);
  moon.position.copy(camera.position).addScaledVector(sd, -100); moon.lookAt(camera.position);
  sun.visible = !under && s > -0.2; moon.visible = !under && s < 0.2;
  $('underwater').classList.toggle('hidden', !under);
}

function updateCamera() {
  const p = G.player;
  eyePos(tmpV);
  let bobX = 0, bobY = 0;
  if (settings.bob && p.onGround && G.camMode === 0) { const amt = Math.min(1, p.speed / 4.3); bobX = Math.sin(p.walkDist * Math.PI) * 0.035 * amt; bobY = -Math.abs(Math.cos(p.walkDist * Math.PI)) * 0.06 * amt; }
  camera.rotation.set(p.pitch, p.yaw, 0);
  if (G.camMode === 0) {
    camera.position.set(tmpV.x + Math.cos(p.yaw) * bobX, tmpV.y + bobY, tmpV.z - Math.sin(p.yaw) * bobX);
  } else {
    lookDir(dirV);
    const sign = G.camMode === 1 ? -1 : 1;
    let d = 0;
    while (d < 4) { const nx = tmpV.x + dirV.x * sign * (d + 0.3), ny = tmpV.y + dirV.y * sign * (d + 0.3), nz = tmpV.z + dirV.z * sign * (d + 0.3); if (G.world.isSolid(Math.floor(nx), Math.floor(ny), Math.floor(nz))) break; d += 0.1; }
    camera.position.set(tmpV.x + dirV.x * sign * d, tmpV.y + dirV.y * sign * d, tmpV.z + dirV.z * sign * d);
    if (sign > 0) camera.rotation.set(-p.pitch, p.yaw + Math.PI, 0);
  }
  if (Math.abs(camera.fov - settings.fov * (p.sprint ? 1.12 : 1)) > 0.1) { camera.fov += (settings.fov * (p.sprint ? 1.12 : 1) - camera.fov) * 0.25; camera.updateProjectionMatrix(); }
}

function updateHand(dt) {
  const p = G.player, s = G.inv.selected();
  const id = s ? s.id : 0;
  if (id !== heldId) {
    heldId = id;
    if (heldMesh) { handHolder.remove(heldMesh); if (heldMesh.geometry !== eggHandGeo) heldMesh.geometry.dispose(); else heldMesh.material.dispose(); heldMesh = null; }
    if (id && isItem(id)) { heldMesh = new THREE.Mesh(eggHandGeo, new THREE.MeshLambertMaterial({ color: ITEMS[id].colors[0], emissive: new THREE.Color(ITEMS[id].colors[1]).multiplyScalar(0.3) })); heldMesh.scale.setScalar(0.7); heldMesh.position.set(0.02, 0.06, -0.06); handHolder.add(heldMesh); }
    else if (id) { heldMesh = new THREE.Mesh(buildBlockGeometry(id), mats.opaque); heldMesh.scale.setScalar(0.32); heldMesh.position.set(0.02, 0.02, -0.06); heldMesh.rotation.set(0, Math.PI / 4, 0); handHolder.add(heldMesh); }
    fpArm.visible = !id;
  }
  // Show the arm (not the item) while using a power so the cast animation reads clearly.
  const casting = powers.castT > 0 || powers.beamHeld;
  if (casting) { fpArm.visible = true; if (heldMesh) heldMesh.visible = false; } else { fpArm.visible = !id; if (heldMesh) heldMesh.visible = true; }
  G.fpSwing = Math.min(1, G.fpSwing + dt / 0.28);
  const t = G.fpSwing, sw = t < 1 ? t : 0;
  const amt = settings.bob && p.onGround ? Math.min(1, p.speed / 4.3) : 0;
  const bx = Math.sin(p.walkDist * Math.PI) * 0.025 * amt, by = -Math.abs(Math.cos(p.walkDist * Math.PI)) * 0.03 * amt;
  handHolder.position.set(0.52 + bx - Math.sin(Math.sqrt(sw) * Math.PI) * 0.22, -0.5 + by + Math.sin(Math.sqrt(sw) * Math.PI * 2) * 0.1, -0.72 - Math.sin(sw * Math.PI) * 0.12);
  handHolder.rotation.set(-Math.sin(sw * Math.PI) * 0.5, -0.25 - Math.sin(Math.sqrt(sw) * Math.PI) * 0.3, 0);
  if (fpArm) {
    if (casting) {
      // Arm thrust forward toward the crosshair, with a slight recoil shake.
      const jit = powers.beamHeld ? (Math.random() - 0.5) * 0.02 : 0;
      fpArm.position.set(-0.12 + jit, 0.02 + jit, 0.1); fpArm.rotation.set(1.62, 0.12, 0.0);
    } else { fpArm.position.set(0.12, -0.05, 0.25); fpArm.rotation.set(1.25, 0.35, 0.15); }
  }
}

function updateParticles(dt) {
  const pos = pGeo.attributes.position.array, col = pGeo.attributes.color.array;
  let n = 0;
  for (let i = particles.length - 1; i >= 0; i--) {
    const q = particles[i]; q.life -= dt;
    if (q.life <= 0) { particles.splice(i, 1); continue; }
    q.vy -= 14 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
    if (G.world.isSolid(Math.floor(q.x), Math.floor(q.y), Math.floor(q.z))) { q.y = Math.floor(q.y) + 1.01; q.vy = 0; q.vx *= 0.5; q.vz *= 0.5; }
  }
  for (const q of particles) { pos[n * 3] = q.x; pos[n * 3 + 1] = q.y; pos[n * 3 + 2] = q.z; col[n * 3] = q.r; col[n * 3 + 1] = q.g; col[n * 3 + 2] = q.b; n++; }
  pGeo.setDrawRange(0, n);
  pGeo.attributes.position.needsUpdate = pGeo.attributes.color.needsUpdate = true;
}

function updateRemotes(dt) {
  for (const r of G.remotes.values()) {
    const before = r.pos.clone();
    r.pos.lerp(r.t, Math.min(1, dt * 12));
    const dx = r.pos.x - before.x, dz = r.pos.z - before.z;
    const sp = Math.hypot(dx, dz) / Math.max(dt, 1e-4);
    r.speed += (sp - r.speed) * Math.min(1, dt * 10);
    if (sp > 0.3) r.moveYaw = Math.atan2(-dx, -dz);
    r.model.root.position.copy(r.pos);
    r.model.animate(dt, { yaw: r.yaw, pitch: r.pitch, speed: r.speed, moveYaw: r.moveYaw, sneak: r.sneak, swinging: r.swingNow, pose: r.pose });
    r.swingNow = false;
    if (!r.trail) r.trail = new PowerTrail(scene, fx, afterImages);
    r.trail.update(dt, r.tk, r.pos, r.speed, r.col || [1, 1, 1], r.model);
  }
}

function stepSound() {
  const p = G.player;
  const id = G.world.getBlock(Math.floor(p.pos.x), Math.floor(p.pos.y - 0.1), Math.floor(p.pos.z));
  if (id && !p.sneak) playSound(BLOCKS[id].sound, 'step');
}

function updateSurvival(dt) {
  const p = G.player;
  if (G.mode !== 'survival') return;
  if (p.headInWater) { G.drownT += dt; if (G.drownT > 10) { damage(2); G.drownT = 9; } } else G.drownT = 0;
  if (p.health < 20 && p.health > 0) { G.regenT += dt; if (G.regenT > 4) { p.health++; G.regenT = 0; } }
}

// ---------------- Main loop ----------------
let last = performance.now(), lastFrame = 0, fpsAcc = 0, fpsN = 0, fpsShown = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const cap = settings.fpsCap;
  if (cap && now - lastFrame < 1000 / cap - 2) return;
  lastFrame = now;
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  fpsAcc += dt; fpsN++;
  if (fpsAcc >= 0.5) { fpsShown = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; }

  const w = G.world;
  if (!w) { renderer.setClearColor(0x1b2233); renderer.clear(); return; }
  const p = G.player;

  if (G.state === 'loading') {
    w.update(p.pos.x, p.pos.z, 30);
    if (w.readyAround(p.pos.x, p.pos.z)) finishLoading();
  } else {
    w.update(p.pos.x, p.pos.z, 5);
  }

  if (G.state === 'playing' || G.state === 'dead') {
    G.time = (G.time + dt / 900) % 1;
    const active = G.state === 'playing' && (document.pointerLockElement === canvas || G.testInput);
    const input = active ? (G.testKeys || readInput()) : { fwd: 0, strafe: 0, jump: false, sneak: false, sprint: false };
    if (w.isLoaded(p.pos.x, p.pos.z) && G.state === 'playing') {
      if (G.mode !== 'creative' && !p.canFly) p.flying = false;
      powers.update(dt, input);
      if (!(G.riding && updateRiding(dt, input))) p.update(dt, w, input, G.mode === 'survival');
      if (p.pos.y < -40) { if (G.mode === 'survival') damage(100); else { p.pos.y = H; p.vel.set(0, 0, 0); } }
    }
    updateInteraction(dt);
    updateSurvival(dt);
    net.update(dt);
    updateRemotes(dt);
    mobs.update(dt, camera.position);
    if (net.role === 'host') { G.mobNetT = (G.mobNetT || 0) + dt; if (G.mobNetT > 0.12) { G.mobNetT = 0; net.broadcast({ t: 'mobs', l: mobs.snapshot() }); } }
    if (G.inv.version !== hotVer) renderHotbar();
    renderHearts(false);
    heldT -= dt; if (heldT <= 0) $('heldName').style.opacity = 0;
  }

  updateCamera();
  updateSky();
  // Local model (visible in 3rd person, always animated so it's ready).
  localModel.root.visible = G.camMode !== 0;
  localModel.root.position.copy(p.pos);
  localModel.animate(dt, { yaw: p.yaw, pitch: p.pitch, speed: p.speed, moveYaw: p.moveYaw, sneak: p.sneak, swinging: G.wantSwing, pose: G.riding ? 'sit' : powers.pose(p) });
  if (G.riding) localModel.anim.bodyYaw = G.riding.yaw + Math.PI;
  localTrail.update(dt, G.state === 'playing' ? powers.trailKind(p) : null, p.pos, p.speed, myColor(), localModel);
  afterImages.update(dt, camera);
  fx.update(dt);
  flash.style.opacity = Math.min(0.85, fx.flash);
  G.wantSwing = false;
  updateParticles(dt);

  if (shakeAmt > 0.001) { camera.position.x += (Math.random() - 0.5) * shakeAmt * 0.5; camera.position.y += (Math.random() - 0.5) * shakeAmt * 0.5; camera.rotation.z = (Math.random() - 0.5) * shakeAmt * 0.06; shakeAmt *= Math.pow(0.02, dt); }
  renderer.info.reset();
  renderer.render(scene, camera);
  if (G.camMode === 0 && G.state === 'playing') {
    updateHand(dt);
    renderer.autoClear = false; renderer.clearDepth(); renderer.render(handScene, handCam); renderer.autoClear = true;
  }

  if (settings.showFps || settings.showCoords) {
    let t = '';
    if (settings.showFps) t += `${fpsShown} fps  ${renderer.info.render.triangles | 0} tris  ${renderer.info.render.calls} draws\nchunks ${w.chunks.size}  ${renderer.domElement.width}x${renderer.domElement.height}`;
    if (settings.showCoords) t += `${t ? '\n' : ''}xyz ${p.pos.x.toFixed(1)} ${p.pos.y.toFixed(1)} ${p.pos.z.toFixed(1)}`;
    if (net.online) t += `\nonline: ${G.remotes.size + 1} players`;
    $('stats').textContent = t;
  } else $('stats').textContent = '';

  G.saveT += dt;
  if (G.saveT > 20 && G.state === 'playing') { G.saveT = 0; saveWorld(); }
}

window.addEventListener('beforeunload', () => saveWorld());
document.addEventListener('visibilitychange', () => { if (document.hidden) saveWorld(); });

// Debug handle for testing from the console.
window.__bh = { G, net, settings, scene, camera, renderer };

// ---------------- Boot ----------------
applySettings();
window.__bh.setSkin = (c, slim) => setMySkin(c, !!slim, false); window.__bh.powers = powers; window.__bh.mobs = mobs; window.__bh.fx = fx; window.__bh.localModel = localModel;
initSkin().then(() => { refreshTitle(); refreshPowerUI(); showScreen('scrTitle'); requestAnimationFrame(frame); });
