import * as THREE from '../vendor/three.module.min.js';
import { BLOCKS, B, TYPE, SOLID, LIQUID, PLANT, CREATIVE_LIST } from './blocks.js';
import { buildTiles, makeIcons, makeCracks, blockColors } from './textures.js';
import { World, CS, H, makeBlockMaterials, buildBlockGeometry, BIOMES } from './world.js';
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
import { Powers, PowerTrail, POWERS, KITS, ABILITIES, KEYS, kitId, skinColor, powerColor, playVis } from './powers.js';
import { Sky } from './sky.js';
import { BossManager, BOSS_INFO } from './bosses.js';
import { Watchers } from './watchers.js';
import { chestLoot, doomPos, ITEM_DOOM_SHARD } from './structures.js';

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
const sky = new Sky(scene);
// A green pillar of light over Doom's citadel, visible from far away.
const beacon = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 260, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x33ff66, transparent: true, opacity: 0.22, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
beacon.visible = false; scene.add(beacon);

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
  drownT: 0, regenT: 0, saveT: 0, timeScale: 1, fovKick: 0, placeMode: !!settings.placeMode, biome: '', biomeT: 0, lastHealthShown: -1, expectUnlock: false, pendingEdits: [], pendingWelcome: null,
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
  scene,
  mobRay: (o, d, max) => { const a = mobs.raycast(o, d, max), b = bosses.raycast(o, d, max); return !a ? b : !b ? a : a.dist < b.dist ? a : b; },
  mobsNear: (x, y, z, r) => {
    const out = [];
    for (const m of mobs.mobs.values()) if (m.deadT < 0 && Math.hypot(m.pos.x - x, m.pos.y + (m.h || 1) / 2 - y, m.pos.z - z) < r + 0.4) out.push(m);
    return out.concat(bosses.near(x, y, z, r));
  },
  hitMob: (m, dmg, knock, from) => (m.isBoss ? bossAct : mobAct)(m, 'hit', { dmg, knock, from }),
  statusMob: (m, st, t) => (m.isBoss ? bossAct : mobAct)(m, 'status', { s: st, t }),
  pullMob: (m, to) => { if (!m.isBoss) mobAct(m, 'pull', { to: [to.x, to.y, to.z] }); },
  hurtMobsNear: (x, y, z, r, dmg, knock) => { for (const m of powerCtx.mobsNear(x, y, z, r)) powerCtx.hitMob(m, dmg, knock, [x, y, z]); },
  timeScale: v => { G.timeScale = v; },
  setModelScale: v => { localModel.root.scale.setScalar(v); },
  fovKick: n => { G.fovKick = Math.max(G.fovKick, n); },
  overlay: (name, on) => setOverlay(name, on),
  danger: () => {
    const me = G.player.pos;
    for (const b of bosses.list.values()) if (b.deadT < 0 && b.windup && b.pos.distanceTo(me) < 40) return b.info.name + ' is about to strike!';
    if (watchers.watching) return 'something is watching you...';
    return null;
  },
  heal: n => { const p = G.player; if (p.health > 0 && p.health < 20) p.health = Math.min(20, p.health + n); },
  vis: (kind, args) => powers.vis(kind, args),
};
// Screen overlays used by powers (spider-sense, slowed time, x-ray...). on=undefined means a one-shot pulse.
const ovEls = {};
function setOverlay(name, on) {
  let el = ovEls[name];
  if (!el) { el = ovEls[name] = document.createElement('div'); el.className = 'ov ov-' + name; $('overlays').appendChild(el); }
  if (on === undefined) { el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); }
  else el.classList.toggle('on', !!on);
}
function clearOverlays() { for (const el of Object.values(ovEls)) el.classList.remove('on', 'pulse'); }
const powers = new Powers(powerCtx);
const mobs = new MobManager(scene, {
  world: () => G.world, fx: () => fx,
  players: () => {
    const l = [];
    if (G.world && G.state !== 'title') l.push({ pos: G.player.pos, holding: heldItemId(), speed: G.player.speed });
    for (const r of G.remotes.values()) if (r.seen) l.push({ pos: r.pos, holding: r.holding || 0, speed: r.speed });
    return l;
  },
  night: () => dayAmount() < 0.3,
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
// ---------------- Bosses & watchers ----------------
const bosses = new BossManager(scene, {
  fx: () => fx, world: () => G.world,
  players: () => {
    const l = [];
    if (G.world && G.state === 'playing') l.push({ id: 'me', pos: G.player.pos });
    for (const r of G.remotes.values()) if (r.seen) l.push({ id: r.id, pos: r.pos });
    return l;
  },
  localPos: () => (G.world && G.state === 'playing' ? G.player.pos : null),
  vis: e => { playVis(powerCtx, [e]); net.sendCustom({ t: 'fx', k: 'vb', l: [e] }); },
  say: text => { bossSay(text); net.sendCustom({ t: 'say', text }); },
  shake: a => powerCtx.shake(a),
  setBlock: (x, y, z, id) => powerCtx.setBlock(x, y, z, id),
  net: m => { if (net.online && net.role === 'host') net.broadcast(m); },
  hurtPlayer: (p, n, from, knock) => {
    if (p.id === 'me') hurtLocal(n, from, knock);
    else net.sendCustom({ t: 'phurt', to: p.id, n, f: from ? [from.x, from.y, from.z] : null, k: knock });
  },
  webPlayer: p => { const x = Math.floor(p.pos.x), y = Math.floor(p.pos.y + 0.5), z = Math.floor(p.pos.z); if (G.world && !G.world.getBlock(x, y, z)) powerCtx.setBlock(x, y, z, B.WEB); },
  drop: (id, n, x, y, z) => mobs.dropItem(id, n, x, y, z, true),
  bossDefeated: type => { net.sendCustom({ t: 'bossdown', type }); onBossDown(type); },
});
const watchers = new Watchers(scene, { world: () => G.world, player: () => G.player });
function bossSay(text) { addChat(null, text); toast(text); }
function onBossDown(type) {
  playTone(392, 0.25, 'square', 0.07); setTimeout(() => playTone(523, 0.25, 'square', 0.07), 220); setTimeout(() => playTone(784, 0.6, 'square', 0.07), 440);
  if (type === 'doom') setTimeout(() => bossSay('★ You defeated DOOM! Latveria is free. Grab his mask — you earned it. ★'), 2500);
}
// Damage from bosses (and other players' bosses) with knockback; powers can block or soften it.
function hurtLocal(n, from, knock) {
  const p = G.player; if (G.state !== 'playing') return;
  n = powers.takeDamage(n, from);
  if (from && knock) { const dx = p.pos.x - from.x, dz = p.pos.z - from.z, l = Math.hypot(dx, dz) || 1; p.vel.x += dx / l * knock * 0.7; p.vel.z += dz / l * knock * 0.7; p.vel.y = Math.max(p.vel.y, knock * 0.4); p.ballistic = true; }
  if (n <= 0) return;
  powerCtx.shake(Math.min(0.6, n * 0.08));
  if (G.mode === 'survival') damage(n);
  else { const h = $('hurt'); h.style.opacity = 1; setTimeout(() => (h.style.opacity = 0), 150); playTone(180, 0.15, 'sawtooth', 0.08); }
}
function bossAct(b, act, o = {}) {
  if (!bosses.authority) { net.sendCustom({ t: 'bossact', id: b.id, act, o }); if (act === 'hit') b.hurtT = 0.25; return; }
  if (act === 'hit') bosses.hurt(b, o.dmg || 1, o.from ? new THREE.Vector3(...o.from) : null, o.knock ?? 4);
  else if (act === 'status') bosses.setStatus(b, o.s, o.t);
}
const ALTARS = { [B.ALTAR_GOLEM]: 'golem', [B.ALTAR_QUEEN]: 'queen', [B.ALTAR_DOOM]: 'doom' };
function useAltar(hit) {
  const kind = ALTARS[hit.id];
  if (kind === 'doom' && G.mode === 'survival') {
    const have = G.inv.count(ITEM_DOOM_SHARD);
    if (have < 3) { toast(`The throne hums... it wants 3 Doom Shards (you have ${have}). Search the chests of the world.`); playTone(90, 0.5, 'sine', 0.08); return; }
    G.inv.remove(ITEM_DOOM_SHARD, 3);
  }
  swing();
  if (bosses.authority) { const err = bosses.summon(kind, hit.x, hit.y, hit.z); if (err) { toast(err.startsWith('is') ? BOSS_INFO[kind].name + ' ' + err : err); if (kind === 'doom' && G.mode === 'survival') G.inv.add(ITEM_DOOM_SHARD, 3); } }
  else net.sendCustom({ t: 'summon', kind, x: hit.x, y: hit.y, z: hit.z });
}
// Open (or break) a treasure chest: the loot goes straight to you; whatever doesn't fit drops.
function lootChest(x, y, z) {
  const loot = chestLoot(G.world, x, y, z);
  powerCtx.setBlock(x, y, z, 0);
  const names = [];
  for (const it of loot) {
    const left = G.inv.add(it.id, it.count);
    if (left > 0) mobs.dropItem(it.id, left, x + 0.5, y + 0.6, z + 0.5, true);
    names.push((it.count > 1 ? it.count + '× ' : '') + nameOf(it.id));
  }
  fx.burst(x + 0.5, y + 0.8, z + 0.5, [[1, 0.85, 0.2], [1, 1, 0.7]], 26, 4, { grav: 5, life: 0.8 });
  playTone(660, 0.1, 'square', 0.06); setTimeout(() => playTone(990, 0.18, 'square', 0.06), 110);
  toast('Treasure! ' + (names.join(', ') || 'Empty...'));
  if (loot.some(l => l.id === ITEM_DOOM_SHARD)) setTimeout(() => toast(`A Doom Shard pulses green... (${G.inv.count(ITEM_DOOM_SHARD)}/3) Follow the green light in the sky.`), 2700);
}
function heldItemId() { const s = G.inv.selected(); return s ? s.id : 0; }
let mySkinColor = null;
function myColor() { return powerColor(settings.power || 'none', mySkinColor); }
function dayAmount() { const s = Math.sin(G.time * Math.PI * 2); return Math.max(0, Math.min(1, s * 2.2 + 0.35)); }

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
      tk: powers.trailKind(p), po: G.riding ? 'sit' : powers.pose(p), c: myColor().map(v => +v.toFixed(2)), h: heldItemId(), sz: +(p.sizeMul || 1).toFixed(2) };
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
    const sz = Math.max(0.1, Math.min(4, +s.sz || 1)); if (r.model.root.scale.x !== sz) r.model.root.scale.setScalar(sz);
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
    case 'boss': if (!bosses.authority && Array.isArray(m.l)) bosses.applySnapshot(m.l); return false;
    case 'bossact': { const b = bosses.list.get(m.id); if (b && bosses.authority) bossAct(b, m.act, m.o || {}); return false; }
    case 'phurt': if (net.online && m.to === net.myId) hurtLocal(+m.n || 1, Array.isArray(m.f) ? new THREE.Vector3(...m.f) : null, +m.k || 0); return false;
    case 'say': if (typeof m.text === 'string') bossSay(m.text.slice(0, 200)); return true;
    case 'bossdown': onBossDown(m.type); return true;
    case 'summon': if (bosses.authority && ['golem', 'queen', 'doom'].includes(m.kind)) bosses.summon(m.kind, m.x | 0, m.y | 0, m.z | 0); return false;
  }
  return false;
}
function playRemoteFx(m) {
  if (m.k === 'vb') { if (Array.isArray(m.l)) { try { playVis(powerCtx, m.l.slice(0, 60)); } catch (e) { console.warn(e); } } return; }
  const a = m.a || [];
  const V = (i) => new THREE.Vector3(a[i], a[i + 1], a[i + 2]);
  switch (m.k) {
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
  else if (act === 'status') mobs.setStatus(mob, o.s, o.t);
  else if (act === 'pull' && Array.isArray(o.to)) mobs.pull(mob, new THREE.Vector3(...o.to));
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
  bosses.clear(); bosses.authority = !G.isClient; watchers.clear(); clearOverlays();
  G.timeScale = 1; G.fovKick = 0; G.biome = ''; localModel.root.scale.setScalar(1);
  const dp = doomPos(G.seed); beacon.position.set(dp.x + 0.5, 140, dp.z + 0.5); beacon.visible = true;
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
  renderHotbar(); renderHearts(true); renderModeTag(); abKit = null;
  $('roomTag').classList.toggle('hidden', !net.online);
  if (net.online) $('roomTag').textContent = (net.role === 'host' ? 'Hosting · code ' : 'Online · room ') + net.code;
  lockPointer();
}

function quitToTitle(save = true) {
  if (save) saveWorld();
  net.close(); clearRemotes(); mobs.clear(); bosses.clear(); watchers.clear(); clearOverlays(); G.riding = null; beacon.visible = false;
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
  if (id === B.CHEST) { lootChest(hit.x, hit.y, hit.z); spawnBreak(hit.x, hit.y, hit.z, id); return; }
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
  if (cur && TYPE[cur] !== LIQUID && TYPE[cur] !== PLANT) return false;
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
  const mh = powerCtx.mobRay(eyePos(tmpV), lookDir(dirV), 4.5);
  const mobFirst = mh && (!hit || mh.dist < eyePos(new THREE.Vector3()).distanceTo(new THREE.Vector3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5)) - 0.4);
  if (mobFirst) selBox.visible = false;
  // Hitting animals
  if (G.mouseL && locked && mobFirst) {
    if (G.breakCD <= 0) {
      const p = G.player, pu = powers.punch(), strong = pu.big;
      powerCtx.hitMob(mh.mob, pu.dmg, pu.knock, [p.pos.x, p.pos.y, p.pos.z]);
      if (strong) { fx.ring(mh.mob.pos.x, mh.mob.pos.y + 0.5, mh.mob.pos.z, [1, 0.9, 0.6], 2, 0.3); shakeAmt = Math.max(shakeAmt, 0.2); }
      fx.burst(mh.mob.pos.x, mh.mob.pos.y + mh.mob.h * 0.6, mh.mob.pos.z, [1, 1, 1], 6, 2, { grav: 2, life: 0.3 });
      swing(); G.breakCD = 0.4;
    }
    G.mining = null; crackMesh.visible = false;
  } else if (G.mouseL && locked && hit) {
    const smash = powers.punch().breakAll && BLOCKS[hit.id].hardness !== Infinity;
    if (G.mode === 'creative' || smash) {
      if (smash && G.breakCD <= 0) { fx.burst(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, [1, 0.9, 0.6], 8, 3, { grav: 2, life: 0.3 }); shakeAmt = Math.max(shakeAmt, 0.08); }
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
    if (hit && !mobFirst && hit.id === B.CHEST) { lootChest(hit.x, hit.y, hit.z); swing(); G.placeCD = 0.4; return; }
    if (hit && !mobFirst && ALTARS[hit.id]) { useAltar(hit); G.placeCD = 0.8; return; }
    if (mobFirst && !mh.mob.isBoss) {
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
  const p = G.player; p.health = Math.max(0, p.health - Math.max(1, Math.round(n)));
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
  // Chromebook-friendly: in Place mode (Z) or with Alt held, a normal click places/uses instead of breaking.
  if (e.button === 0) { if (e.altKey || G.placeMode) { G.mouseR = true; G.placeCD = 0; G.leftAsRight = true; } else { G.mouseL = true; G.breakCD = 0; } }
  if (e.button === 2) { G.mouseR = true; G.placeCD = 0; }
});
document.addEventListener('mouseup', e => { if (e.button === 0) { G.mouseL = false; if (G.leftAsRight) { G.mouseR = false; G.leftAsRight = false; } } if (e.button === 2) G.mouseR = false; });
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
    const slot = ABIL_KEYS[k]; if (slot !== undefined) powers.press(slot);
    if (k === 'z') togglePlaceMode();
  }
  keys.add(k);
  if ([' ', 'tab'].includes(k)) e.preventDefault();
});
document.addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys.delete(k); if (k === 'q') G.keyPlace = false; const slot = ABIL_KEYS[k]; if (slot !== undefined) powers.release(slot); });
const ABIL_KEYS = Object.fromEntries(KEYS.map((key, i) => [key.toLowerCase(), i]));
function togglePlaceMode() {
  G.placeMode = !G.placeMode; settings.placeMode = G.placeMode; saveSettings();
  G.mouseL = G.mouseR = false; renderModeTag();
  toast(G.placeMode ? 'Place mode: click to place blocks & use things (Z to switch back)' : 'Break mode: click to break & attack (Z to switch)');
  playTone(G.placeMode ? 700 : 500, 0.06, 'square', 0.05);
}
function renderModeTag() { const t = $('modeTag'); t.textContent = G.placeMode ? '■ PLACE  [Z]' : '⛏ BREAK  [Z]'; t.classList.toggle('place', G.placeMode); }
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
for (const [btn, from] of [['btnHelpT', 'scrTitle'], ['btnHelpP', 'scrPause']]) $(btn).onclick = () => { returnTo = from; renderGuide(); showScreen('scrHelp'); };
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
  const k = kitId(settings.power || 'none');
  $('powerSel').value = k;
  $('powerDesc').textContent = KITS[k].desc || POWERS[k].desc;
  $('powerTag').textContent = '';
  abKit = null;
}
// Ability bar (F G C X) above the hotbar.
let abKit = null, abT = 0;
function renderAbilities(dt) {
  abT -= dt; if (abT > 0 && abKit === powers.id) return; abT = 0.1;
  const bar = $('abilityBar'), sl = powers.slots();
  if (abKit !== powers.id) {
    abKit = powers.id;
    const c = myColor().map(v => Math.round(v * 255));
    bar.innerHTML = sl.map((a, i) => `<div class="ab" data-i="${i}" title="${a.name}: ${a.desc}"><div class="cd"></div><span class="ic">${a.icon}</span><span class="k">${a.key}</span><span class="nm">${a.name}</span></div>`).join('');
    bar.style.setProperty('--pc', `rgb(${c})`);
  }
  sl.forEach((a, i) => {
    const el = bar.children[i]; if (!el) return;
    el.classList.toggle('on', !!a.on); el.classList.toggle('cool', a.cd > 0 && !a.on);
    el.firstChild.style.height = a.on && a.timed ? (100 - a.timed * 100) + '%' : a.cd > 0 && a.max ? Math.min(100, a.cd / a.max * 100) + '%' : '0%';
  });
}
// Boss health bar at the top of the screen.
let bossShown = null;
function renderBossBar() {
  const b = bosses.active(), el = $('bossBar');
  if (!b) { if (bossShown) { el.classList.add('hidden'); bossShown = null; } return; }
  if (bossShown !== b) { bossShown = b; el.classList.remove('hidden'); el.className = 'boss-' + b.type; $('bossName').textContent = b.info.name + (b.type === 'doom' && b.phase > 1 ? ' — ' + ['', '', 'ENRAGED', 'DESPERATE'][b.phase] : ''); }
  $('bossFill').style.width = Math.max(0, b.hp / b.maxHp * 100) + '%';
  if (b.type === 'doom') $('bossName').textContent = 'DOOM' + (b.phase > 1 ? ' — ' + ['', '', 'ENRAGED', 'DESPERATE'][b.phase] : '');
}
// Biome name pops up when you walk into a new one.
function updateBiome(dt) {
  G.biomeT -= dt; if (G.biomeT > 0) return; G.biomeT = 0.6;
  const p = G.player, b = G.world.biomeAt(Math.floor(p.pos.x), Math.floor(p.pos.z));
  if (b === G.biome) return;
  const first = !G.biome; G.biome = b;
  const el = $('biomeTitle'); el.textContent = (BIOMES[b] && BIOMES[b].name) || b;
  el.classList.remove('show'); void el.offsetWidth; if (!first || true) el.classList.add('show');
}
$('powerSel').addEventListener('change', e => { settings.power = e.target.value; saveSettings(); powers.setPower(settings.power); refreshPowerUI(); });
// Bundled hero skins (skins/index.json), grouped by hero like folders: pick a hero, then the version you like.
let HERO_GROUPS = [];
function faceCanvas(file, size = 8) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 8; cv.className = 'face';
  const img = new Image();
  img.onload = () => { const g = cv.getContext('2d'); g.drawImage(img, 8, 8, 8, 8, 0, 0, 8, 8); if (img.height >= 32) g.drawImage(img, 40, 8, 8, 8, 0, 0, 8, 8); };
  img.src = 'skins/' + file;
  return cv;
}
function kitSummary(kit) {
  const k = KITS[kit]; if (!k || !k.ab.length) return 'No powers';
  return k.ab.map((n, i) => `${KEYS[i]}: ${ABILITIES[n].name}`).join(' · ');
}
function renderHeroes(open) {
  const box = $('skinPresets'); box.innerHTML = '';
  $('heroCrumb').innerHTML = open ? `<button class="ghost tiny" id="heroBack">◂ All heroes</button> <b>${open.hero}</b> <span class="muted">— ${KITS[open.kit].name}: ${kitSummary(open.kit)}</span>` : `<span class="muted">${HERO_GROUPS.length} heroes · pick one to see their skins</span>`;
  if (open) $('heroBack').onclick = () => renderHeroes(null);
  if (!open) {
    for (const g of HERO_GROUPS) {
      const btn = document.createElement('button'); btn.className = 'preset folder'; btn.title = `${g.hero} — ${KITS[g.kit].name}`;
      const label = document.createElement('span'); label.textContent = g.hero;
      const n = document.createElement('i'); n.className = 'count'; n.textContent = g.skins.length;
      btn.append(faceCanvas(g.skins[0].file), label, n);
      btn.onclick = () => renderHeroes(g);
      box.appendChild(btn);
    }
    return;
  }
  for (const v of open.skins) {
    const btn = document.createElement('button'); btn.className = 'preset'; btn.title = `${open.hero} — ${v.name}`;
    const label = document.createElement('span'); label.textContent = v.name;
    btn.append(faceCanvas(v.file), label);
    btn.onclick = async () => {
      try {
        await loadSkinBlob(await (await fetch('skins/' + v.file)).blob());
        settings.power = open.kit; saveSettings(); powers.setPower(settings.power); refreshPowerUI();
        $('skinStatus').textContent = `Now playing as ${open.hero} (${v.name}). Powers: ${kitSummary(open.kit)}. Skin by its Skindex creator.`;
      } catch { $('skinStatus').textContent = 'Could not load that skin.'; }
    };
    box.appendChild(btn);
  }
}
(async () => {
  try { HERO_GROUPS = await (await fetch('skins/index.json')).json(); } catch { return; }
  renderHeroes(null);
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
  for (let i = 0; i < 10; i++) { const v = p.health - i * 2; h += `<i style="background-image:url(${HEART[v >= 2 ? 2 : v >= 1 ? 1 : 0]})"></i>`; }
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
const topDay = new THREE.Color(0.22, 0.42, 0.92), topNight = new THREE.Color(0.005, 0.008, 0.03), topDusk = new THREE.Color(0.25, 0.25, 0.55);
const sunWarm = new THREE.Color(1, 0.96, 0.86), sunDusk = new THREE.Color(1, 0.5, 0.22), moonCol = new THREE.Color(0.32, 0.38, 0.6);
const skyTop = new THREE.Color(), sunCol = new THREE.Color(), sunDirV = new THREE.Vector3();
let skyT = 0;
function updateSky(dt = 0) {
  const a = G.time * Math.PI * 2, s = Math.sin(a);
  const day = Math.max(0, Math.min(1, s * 2.2 + 0.35));
  const col = skyNight.clone().lerp(skyDay, day);
  const dusk = Math.max(0, 1 - Math.abs(s) * 4) * 0.45;
  col.lerp(sunset, dusk);
  const p = G.player, under = p.headInWater;
  const fogCol = under ? skyWater : col;
  scene.background.copy(fogCol); scene.fog.color.copy(fogCol); mats.shared.uFogColor.value.copy(fogCol);
  mats.shared.uDay.value = day;
  skyT += dt;
  skyTop.copy(topNight).lerp(topDay, day).lerp(topDusk, dusk * 0.8);
  if (s > -0.05) sunCol.copy(sunWarm).lerp(sunDusk, Math.min(1, dusk * 2)); else sunCol.copy(moonCol);
  sunDirV.set(Math.cos(a), Math.sin(a), 0.25).normalize();
  const sh = mats.shared, wind = 0.75 + 0.45 * Math.sin(skyT * 0.07) + 0.2 * Math.sin(skyT * 0.31);
  sh.uTime.value = skyT; sh.uWind.value = wind; sh.uSkyTop.value.copy(skyTop); sh.uSunCol.value.copy(sunCol);
  sh.uSunDir.value.copy(s > -0.05 ? sunDirV : sunDirV.clone().negate());
  sky.setVisible(!under);
  if (!under) sky.update(dt, camera, { top: skyTop, horizon: col, sunDir: sunDirV, sunCol, day, dusk, biome: G.biome, underwater: under, wind,
    groundAt: (x, z) => { let y = Math.min(H - 1, Math.floor(p.pos.y) + 12); const ix = Math.floor(x), iz = Math.floor(z); while (y > 0 && !G.world.isSolid(ix, y, iz)) y--; return y + 1; } });
  if (beacon.visible) { beacon.material.opacity = 0.16 + 0.08 * Math.sin(skyT * 2) + (1 - day) * 0.12; beacon.rotation.y += dt * 0.3; }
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
  G.fovKick *= 0.94;
  const fovT = Math.min(130, settings.fov * (p.sprint ? 1.12 : 1) + G.fovKick + (p.flying && p.sprint && p.flySpeed ? 8 : 0));
  if (Math.abs(camera.fov - fovT) > 0.1) { camera.fov += (fovT - camera.fov) * 0.25; camera.updateProjectionMatrix(); }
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
    const dts = dt * (G.timeScale || 1);
    mobs.update(dts, camera.position);
    bosses.update(dts);
    watchers.update(dt, camera, dayAmount() < 0.2 && G.state === 'playing');
    if (G.state === 'playing') { renderAbilities(dt); renderBossBar(); updateBiome(dt); }
    if (net.role === 'host') { G.mobNetT = (G.mobNetT || 0) + dt; if (G.mobNetT > 0.12) { G.mobNetT = 0; net.broadcast({ t: 'mobs', l: mobs.snapshot() }); } }
    if (G.inv.version !== hotVer) renderHotbar();
    renderHearts(false);
    heldT -= dt; if (heldT <= 0) $('heldName').style.opacity = 0;
  }

  updateCamera();
  updateSky(dt);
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

// ---------------- Classic look: pixel hearts, dirt menus, splash text ----------------
const HEART = (() => {
  const shape = ['.XX.XX.', 'XRRXRRX', 'XRWRRRX', 'XRRRRRX', '.XRRRX.', '..XRX..', '...X...'];
  return [0, 1, 2].map(kind => {
    const c = document.createElement('canvas'); c.width = c.height = 9; const g = c.getContext('2d');
    shape.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      const filled = kind === 2 || (kind === 1 && x < 4);
      g.fillStyle = ch === 'X' ? '#1a0a0a' : !filled ? '#3a1414' : ch === 'W' ? '#ffd0d0' : '#e01818';
      g.fillRect(x + 1, y + 1, 1, 1);
    }));
    return c.toDataURL();
  });
})();
(() => {
  // Menu background: the dirt texture, darkened, tiled big and blocky.
  const S = 16, off = 2 * S * S * 4, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), im = g.createImageData(S, S);
  for (let i = 0; i < S * S * 4; i += 4) { im.data[i] = tiles.data[off + i] * 0.32; im.data[i + 1] = tiles.data[off + i + 1] * 0.32; im.data[i + 2] = tiles.data[off + i + 2] * 0.32; im.data[i + 3] = 255; }
  g.putImageData(im, 0, 0);
  document.documentElement.style.setProperty('--dirt', `url(${c.toDataURL()})`);
  const SPLASH = ['Now with DOOM!', 'Hulk leaps for real now!', 'Don\'t stare at the trees at night...', '32 heroes!', 'Sonic booms included!', 'Chromebook approved!', 'Look for the green light!', 'Some walls are not walls.', 'Bamf!', 'Also try Survival!', 'Spider-sense tingling!', 'Not affiliated with anyone!', 'Hand-made pixels!', 'Watch out for the Hive Queen!', 'Press Z if clicking is hard!'];
  $('splash').textContent = SPLASH[Math.floor(Math.random() * SPLASH.length)];
})();

// ---------------- Guide ----------------
const GUIDE = {
  Controls: () => `
    <h3>Moving</h3><p><b>WASD</b> move · <b>Space</b> jump / swim up · <b>Shift</b> sneak / fly down · <b>Double-tap W</b> or hold <b>R</b> to sprint · <b>Double-tap Space</b> to fly (Creative, or heroes who fly)</p>
    <h3>Breaking &amp; placing (Chromebook friendly)</h3>
    <p><b>Click</b> breaks blocks and attacks. To place blocks or use things (feed animals, open chests, ride horses, wake altars) you can:</p>
    <p>• press <b>Z</b> to switch to <b>Place mode</b>: now a normal one-finger click places. Press <b>Z</b> again to go back to Break mode (the corner shows which mode you're in), or</p>
    <p>• hold <b>Alt</b> and click, or</p>
    <p>• press or hold <b>Q</b> while aiming, or</p>
    <p>• two-finger click (right click), as before.</p>
    <h3>Hero powers</h3><p><b>F</b>, <b>G</b>, <b>C</b>, <b>X</b> use your hero's four abilities (shown above the hotbar). Some you tap, some you hold, some switch on and off.</p>
    <h3>Other</h3><p><b>1–9</b> / scroll pick a slot · <b>E</b> inventory &amp; crafting · <b>T</b> chat · <b>V</b> camera view · <b>Esc</b> menu</p>
    <p>Chat commands: <code>/time day</code> <code>/time night</code> <code>/gamemode creative|survival</code> <code>/tp x y z</code> <code>/seed</code></p>`,
  Heroes: () => {
    const byKit = {};
    for (const g of HERO_GROUPS) (byKit[g.kit] = byKit[g.kit] || []).push(g.hero);
    return '<p>Pick a hero in <b>Skin</b>: open their folder and click the version you like. Wearing a hero gives you their powers.</p>' +
      Object.entries(KITS).filter(([k]) => k !== 'none').map(([k, kit]) => `<div class="kit"><b>${kit.name}</b> <span class="who">${(byKit[k] || []).join(', ')}</span>
      ${kit.ab.map((n, i) => `<div class="ab-line"><b>${KEYS[i]}</b> ${ABILITIES[n].icon} ${ABILITIES[n].name}: ${ABILITIES[n].desc}</div>`).join('')}
      ${kit.passive ? `<div class="ab-line">Passive: ${kit.passive}</div>` : ''}</div>`).join('');
  },
  World: () => `
    <h3>Biomes</h3><p>Plains, forests, birch woods, swamps, taiga, snowy taiga, desert, badlands, savanna and jungle. Each has its own trees, plants, animals and weather in the air.</p>
    <h3>Animals</h3><p>Animals graze, sleep at night, stick together in herds and run when you sprint at them or hurt one. Hold leaves and they'll follow you; feed two to make a baby. Right-click (or Place mode) a horse to ride it.</p>
    <h3>Treasure</h3><p>Chests hide in towers, desert temples, jungle hives, stone circles, buried dungeons and libraries. Click or right-click a chest to take its loot.</p>
    <h3>Night</h3><p>When the sun goes down... keep an eye on the tree line. It's probably nothing.</p>`,
  Bosses: () => `
    <h3>The Golem King</h3><p>Sleeps under an altar in the middle of a ring of standing stones. Wake the altar (Place mode / right-click). He slams the ground, throws boulders and charges through walls. Drops the <b>Golem Heart</b>.</p>
    <h3>The Hive Queen</h3><p>Her altar is deep in a web-choked jungle temple. She spits webs, pounces, and calls a brood of spiderlings. Drops the <b>Queen's Fang</b>.</p>
    <h3>DOOM</h3><p>Rules from a green-lit citadel far from spawn: follow the <b>green beam of light</b> in the sky. His throne only wakes for someone carrying <b>3 Doom Shards</b> (in Survival), found in treasure chests. He fires homing bolts, sweeps a beam, summons Doombots, teleports and calls down green lightning, and gets angrier as he weakens. Drops <b>Doom's Mask</b>.</p>
    <p>Boss fights are shared online: everyone in the world can join in.</p>`,
  Secrets: () => `
    <p>Not everything is what it looks like. A few hints:</p>
    <p>• Some walls (and floors) are not really there. Try walking into odd-looking stone bricks, especially in the middle of a floor.</p>
    <p>• A desert temple's fancy chiselled floor tile is worth a closer look... from above, and then below.</p>
    <p>• A mossy pile of stones in the open means someone buried something underneath.</p>
    <p>• A lantern sitting on a carved block marks a forgotten library. Dig.</p>
    <p>• Doom's citadel has a vault even Doom forgot about.</p>
    <p>• The tall figures at night don't hurt you. They just watch. Try walking toward one.</p>
    <p>• Spider-sense tingles when something is about to strike, or when something is watching.</p>`,
};
let guideTab = 'Controls';
function renderGuide() {
  $('guideTabs').innerHTML = Object.keys(GUIDE).map(k => `<button class="${k === guideTab ? 'sel' : ''}" data-tab="${k}">${k}</button>`).join('');
  $('guideBody').innerHTML = GUIDE[guideTab](); $('guideBody').scrollTop = 0;
}
$('guideTabs').addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t) { guideTab = t.dataset.tab; renderGuide(); } });

// ---------------- Boot ----------------
applySettings();
window.__bh.setSkin = (c, slim) => setMySkin(c, !!slim, false); window.__bh.powers = powers; window.__bh.bosses = bosses; window.__bh.watchers = watchers; window.__bh.sky = sky; window.__bh.lootChest = lootChest; window.__bh.mobs = mobs; window.__bh.fx = fx; window.__bh.localModel = localModel;
initSkin().then(() => { refreshTitle(); refreshPowerUI(); showScreen('scrTitle'); requestAnimationFrame(frame); });
