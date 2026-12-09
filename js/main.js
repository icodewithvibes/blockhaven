import * as THREE from '../vendor/three.module.min.js';
import { BLOCKS, B, TYPE, SOLID, LIQUID, PLANT, CREATIVE_LIST, IS_LEAVES, IS_DOOR, IS_BED, IS_GATE, IS_TRAPDOOR } from './blocks.js';
import { buildTiles, makeIcons, makeCracks, blockColors } from './textures.js';
import { World, CS, H, makeBlockMaterials, buildBlockGeometry, BIOMES } from './world.js';
import { Player } from './player.js';
import { PlayerModel, processSkin, loadImage, defaultSkinCanvas, makeFirstPersonArm } from './skin.js';
import { makeBoard } from './surfer.js';
import { Inventory } from './inventory.js';
import { RECIPES, matchRecipe, fitsGrid, ingredients, SMELT, FUEL, SMELT_TIME } from './craft.js';
import { Net } from './net.js';
import { settings, saveSettings } from './settings.js';
import { playSound, playTone, setVolume, resumeAudio, sfx } from './audio.js';
import { Soundscape } from './soundscape.js';
import { hashStr } from './noise.js';
import { ITEMS, ITEM_LIST, EGG, isItem, nameOf, addItemIcons, IT, maxStack } from './items.js';
import { Survival, HUD_ICONS, FOOD_MAX, AIR_MAX } from './survival.js';
import { MobManager, MOB_INFO, CREATURES, civOf, Mob } from './mobs.js';
import { High } from './high.js';
import { Journey, STEPS as JOURNEY_STEPS } from './journey.js';
import { FX, AfterImages } from './fx.js';
import { Impact } from './impact.js';
import { Powers, PowerTrail, POWERS, KITS, ABILITIES, KEYS, kitId, skinColor, powerColor, playVis, RemoteBeams } from './powers.js';
import { netFlash, netFlashTick } from './speedkit.js';
import { Sky } from './sky.js';
import { SunShadow, Post } from './post.js';
import { BossManager, BOSS_INFO } from './bosses.js';
import { installWorldBosses } from './worldbosses.js';
import { installViltrum } from './viltrum.js';
import { DomainRift } from './domain.js';
import { FlightSmash } from './smash.js';
import { Watchers } from './watchers.js';
import { Ambient } from './ambient.js';
import { Pad, glyph } from './gamepad.js';
import { Touch } from './touch.js';
import { Emotes } from './emotes.js';
import { Agents, blueprintNames, saveBlueprint } from './agents.js';
import { PortalGun } from './portalgun.js';
import { Cutscene } from './cutscene.js';
import { Story } from './story.js';
import { DIMS, registerDim, dimId } from './dims.js';
import { Workshop, gatePortal } from './workshop.js';
import { chestLoot, doomPos, ITEM_DOOM_SHARD, structuresIn, villagePlan, inVillage, homeVillagePos } from './structures.js';
import { hash3 } from './noise.js';
import { Talk } from './talk.js';
import { Arena } from './pvp.js';
import { Friends } from './friends.js';
import { Minimap } from './minimap.js';
import { HeroSelect } from './heroselect.js';
import { Ufos } from './ufo.js';
import { Junkship } from './junkship.js';
import { Debris } from './physics.js';
import { Combat } from './combat.js';
import { SpaceView, PLANETS, SPACE_Y, GRAVITY, DIM_NAMES, alienPos, alienSpots, alienProfile, alienTree, planetSky, spaceGuideHTML } from './space.js';
import { Voyage } from './voyage.js';
import { Xenos, SPECIES } from './xeno.js';
import { Pirate } from './pirate.js';
import { Flash } from './flash.js';
import { Spider } from './spider.js';

THREE.ColorManagement.enabled = false;
const $ = id => document.getElementById(id);

// ---------------- Renderer & scene ----------------
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.setPixelRatio(1);
renderer.localClippingEnabled = true; // Rick and Morty half-through a portal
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
// Graphics quality: 'shaders' = sun shadows + bloom + god rays + filmic tone mapping; 'fancy' = plain.
let sunShadow = null, post = null, gfxLowT = 0;
const TOUCH_DEV = matchMedia('(pointer: coarse)').matches && (navigator.maxTouchPoints || 0) > 0;
// Phones draw at their real pixel density (capped), not the much smaller size the page reports.
const DEV_PR = TOUCH_DEV ? Math.min(window.devicePixelRatio || 1, 3) : 1;
const DYN_MIN = TOUCH_DEV ? 0.55 : 0.7;
function applyGfx() {
  const want = settings.gfx !== 'fancy';
  if (want && !post) { try { post = new Post(renderer, TOUCH_DEV); sunShadow = new SunShadow(renderer, mats); } catch (e) { console.warn(e); post = sunShadow = null; settings.gfx = 'fancy'; } }
  if (!want && post) { post.dispose(); sunShadow.dispose(); post = sunShadow = null; }
  if (post) { const v = renderer.getDrawingBufferSize(new THREE.Vector2()); post.setSize(v.x, v.y); }
}
const sunUV = new THREE.Vector2(), raysTint = new THREE.Color();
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
const surv = new Survival();
const G = {
  state: 'title', world: null, player: new Player(), inv: new Inventory(), mode: 'creative', seed: 0, time: 0.3,
  remotes: new Map(), isClient: false, camMode: 0, swingCount: 0, fpSwing: 1, wantSwing: false,
  mouseL: false, mouseR: false, breakCD: 0, placeCD: 0, mining: null, mineProg: 0, mineSwingT: 0,
  drownT: 0, regenT: 0, saveT: 0, timeScale: 1, fovKick: 0, placeMode: !!settings.placeMode, biome: '', biomeT: 0, lastHealthShown: -1, expectUnlock: false, pendingEdits: [], pendingWelcome: null,
  dim: 'earth', dimEdits: {}, dimMobs: {}, earthPos: null, reentry: false, transT: 0,
};
const SAVE_KEY = 'bh_world';

// ---------------- Effects, powers, animals ----------------
const fx = new FX(scene, () => G.world); fx.viewCam = camera; // web ribbons turn to face it
const afterImages = new AfterImages(scene, 8);
const impact = new Impact({ fx, camera, hitstop: t => combat.hitstop(t), shake: a => powerCtx.shake(a), fovKick: a => { G.fovKick = Math.max(G.fovKick, a); }, color: () => myColor() }); // fighting-game hit feel
const localTrail = new PowerTrail(scene, fx, afterImages, { local: true, shake: a => powerCtx.shake(a), fovKick: a => { G.fovKick = Math.max(G.fovKick, a); } });
const trailOpts = { camPos: () => camera.position };
// Physical debris from smashed blocks (thrown out of the blast, bouncing, settling, crumbling).
let thudT = 0;
const debris = new Debris(scene, { world: () => G.world, setBlock: (x, y, z, id) => powerCtx.setBlock(x, y, z, id), sound: v => { if (thudT > 0) return; thudT = 0.07; playTone(70 + Math.random() * 50, 0.07, 'square', 0.015 + v * 0.03); } });
const debrisOut = [];
function debrisFx(x, y, z, r, cells, falls, own) {
  debris.burst(x, y, z, r, cells);
  // Sand and gravel left hanging drop as whole blocks (and land as blocks); loose floating blocks fall and shatter.
  for (let i = 0; i + 3 < falls.length; i += 4) { const id = +falls[i + 3]; debris.spawn(+falls[i] + 0.5, +falls[i + 1] + 0.5, +falls[i + 2] + 0.5, (Math.random() - 0.5) * 0.5, -0.5 - Math.random(), (Math.random() - 0.5) * 0.5, Math.abs(id), { size: 0.98, land: id > 0 ? id : 0, own, life: 6 }); }
  // A puff of dust where it all came apart.
  const n = Math.min(26, 6 + r * 6);
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, sp = 1 + Math.random() * r * 1.6; fx.emit({ x: x + Math.cos(a) * r * 0.5, y: y + (Math.random() - 0.3) * r, z: z + Math.sin(a) * r * 0.5, vx: Math.cos(a) * sp, vy: 0.4 + Math.random(), vz: Math.sin(a) * sp, life: 1 + Math.random() * 0.8, color: Math.random() < 0.5 ? [0.55, 0.52, 0.48] : [0.42, 0.4, 0.37], grav: -0.3, drag: 2.2, glow: false }); }
}
// Combat: lock-on, dodge with invincibility frames, perfect-dodge slow motion and counters, hit-stop.
const combat = new Combat({
  player: () => G.player, playing: () => G.state === 'playing', camMode: () => G.camMode, eye: out => eyePos(out), world: () => G.world,
  mobsNear: (x, y, z, r) => powerCtx.mobsNear(x, y, z, r), camera, get model() { return localModel; }, afterImages, color: () => myColor(), fx,
  shake: a => powerCtx.shake(a), fovKick: a => { G.fovKick = Math.max(G.fovKick, a); }, toast: t => toast(t), overlay: (n, on) => setOverlay(n, on), riding: () => G.riding,
  space: () => G.dim === 'space', mouseAt: () => mouseLook.last, kit: () => powers.id,
  // The blow at the end of a rush: your punch, harder, and it knocks them flying.
  strike: (m, mul) => { if (!arena.canAct()) return; const p = G.player, pu = powers.punch(), cm = combat.counter(); powers.lastAbility = 'rush'; powerCtx.hitMob(m, pu.dmg * mul * cm, Math.max(8, pu.knock * 1.6) * (cm > 1 ? 1.5 : 1), [p.pos.x, p.pos.y, p.pos.z]); swing(); surv.exhaust(0.2); },
});
let shakeAmt = 0;
const eggHandGeo = new THREE.IcosahedronGeometry(0.22, 1).scale(1, 1.28, 1);
function blockMesh(id) { return new THREE.Mesh(buildBlockGeometry(id), mats.opaque); }
const fpPalm = new THREE.Vector3(); fpPalm.ok = false;
function handPosBody() { const e = eyePos(new THREE.Vector3()), p = G.player; return e.add(new THREE.Vector3(Math.cos(p.yaw) * 0.35, -0.3, -Math.sin(p.yaw) * 0.35)).addScaledVector(lookDir(new THREE.Vector3()), 0.5); }
const powerCtx = {
  player: () => G.player, world: () => G.world, fx,
  fp: () => G.camMode === 0,
  camPos: () => camera.position,
  handPosBody,
  myId: () => net.myId || 'me',
  remoteBeams: new RemoteBeams(scene),
  // Debris for friends goes out once a frame, every blast of that frame in one message.
  debris: (x, y, z, r, cells, falls) => { debrisFx(x, y, z, r, cells, falls, true); if (net.online) debrisOut.push(['debris', +x.toFixed(2), +y.toFixed(2), +z.toFixed(2), +r.toFixed(2), cells.length > 400 ? cells.slice(0, 400) : cells, falls]); },
  debrisFx: (x, y, z, r, cells, falls, own) => debrisFx(x, y, z, Math.min(8, r || 1), cells.slice(0, 1200), falls.slice(0, 240), own),
  color: () => myColor(),
  eye: () => eyePos(new THREE.Vector3()), dir: () => lookDir(new THREE.Vector3()),
  // First person: powers come out of the palm you can see on screen.
  handPos: () => (G.camMode === 0 && fpPalm.ok) ? camera.localToWorld(new THREE.Vector3().copy(fpPalm)) : handPosBody(),
  setBlock: (x, y, z, id) => { if (y < 0 || y >= H) return; G.world.setBlock(x, y, z, id); net.sendBlock(x, y, z, id); },
  send: m => net.sendCustom({ t: 'fx', ...m }),
  shake: a => { shakeAmt = Math.min(0.8, Math.max(shakeAmt, a)); },
  toast: m => toast(m),
  ghost: () => afterImages.spawn(localModel, myColor()),
  get model() { return localModel; }, // hero clones copy your model and skin
  scene,
  mobRay: (o, d, max) => { let best = null; for (const h of [mobs.raycast(o, d, max), bosses.raycast(o, d, max), arena.ray(o, d, max), ufos.raycast(o, d, max), xenos.raycast(o, d, max), pirate.raycast(o, d, max), cityFlash.raycast(o, d, max)]) if (h && (!best || h.dist < best.dist)) best = h; return best; },
  mobsNear: (x, y, z, r) => {
    const out = [];
    for (const m of mobs.mobs.values()) if (m.deadT < 0 && Math.hypot(m.pos.x - x, m.pos.y + (m.h || 1) / 2 - y, m.pos.z - z) < r + 0.4) out.push(m);
    return out.concat(bosses.near(x, y, z, r), arena.near(x, y, z, r), ufos.near(x, y, z, r), xenos.near(x, y, z, r), pirate.near(x, y, z, r), cityFlash.near(x, y, z, r));
  },
  hitMob: (m, dmg, knock, from) => { const r = powerCtx.hitMobRaw(m, dmg, knock, from); impact.hit(m, dmg, knock, from); return r; },
  hitMobRaw: (m, dmg, knock, from) => (combat.noteHit(m), m.ufoCrew) ? ufos.hit(m, dmg, from) : m.opFoe ? pirate.hit(m, dmg, knock, from) : m.flFoe ? cityFlash.hit(m, dmg, knock, from) : m.xeno ? xenos.hit(m, dmg, from, knock) : m.isPlayer ? arena.hit(m, dmg, knock, from) : (m.isBoss ? bossAct : mobAct)(m, 'hit', { dmg, knock, from }),
  statusMob: (m, st, t) => m.ufoCrew || m.xeno || m.opFoe || m.flFoe ? null : m.isPlayer ? arena.status(m, st, t) : (m.isBoss ? bossAct : mobAct)(m, 'status', { s: st, t }),
  pullMob: (m, to) => { if (m.isPlayer) arena.pull(m, to); else if (!m.isBoss && !m.ufoCrew && !m.xeno && !m.opFoe && !m.flFoe) mobAct(m, 'pull', { to: [to.x, to.y, to.z] }); },
  canAct: () => arena.canAct(),
  hurtMobsNear: (x, y, z, r, dmg, knock) => { for (const m of powerCtx.mobsNear(x, y, z, r)) powerCtx.hitMob(m, dmg, knock, [x, y, z]); },
  timeScale: v => { G.timeScale = v; },
  setModelScale: v => { localModel.root.scale.setScalar(v); },
  setFormSkin: (file, on) => setFormSkin(file, on),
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
  pickTarget: (r, cone) => combat.pick(r, cone), faceTarget: m => combat.face(m),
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
// Flying heroes with enough force smash through walls and dive through the ground (js/smash.js).
const smash = new FlightSmash({ player: () => G.player, world: () => G.world, powers, dim: () => G.dim, survival: () => G.mode === 'survival', fx,
  setBlock: (x, y, z, id) => powerCtx.setBlock(x, y, z, id), debris: (...a) => powerCtx.debris(...a), shake: a => powerCtx.shake(a), fovKick: a => { G.fovKick = Math.max(G.fovKick, a); },
  drops: (id, x, y, z) => { const held = heldItemId(); if (!surv.mineInfo(id, held).drops) return; for (const [d, n] of surv.drops(id, held)) { const left = G.inv.add(d, n); if (left) mobs.dropItem(d, left, x + 0.5, y + 0.6, z + 0.5, true); } } });
const arena = new Arena({
  net: { get online() { return net.online; }, get role() { return net.role; }, get myId() { return net.myId; }, sendCustom: m => net.sendCustom(m) },
  me: () => G.player, myName: () => settings.name || 'Player', remotes: () => G.remotes, scene, fx, camera, powers,
  mode: () => G.mode, state: () => G.state,
  hurtSurvival: (n, why) => { G.deathWhy = why; damage(n); },
  knockLocal: (from, knock) => combat.hit(from, knock),
  shake: a => powerCtx.shake(a), toast: m => toast(m), chat: t => addChat(null, t),
  spawnPoint: () => { const s = G.world.findSpawn(); return new THREE.Vector3(s.x + (Math.random() - 0.5) * 16, s.y + 1, s.z + (Math.random() - 0.5) * 16); },
});
window.__arena = arena;
const mobs = new MobManager(scene, {
  world: () => G.world, fx: () => fx,
  players: () => {
    const l = [];
    if (G.world && G.state !== 'title') l.push({ id: 'me', pos: G.player.pos, holding: heldItemId(), speed: G.player.speed, creative: G.mode !== 'survival', look: lookDir(new THREE.Vector3()) });
    for (const r of G.remotes.values()) if (r.seen) l.push({ id: r.id, pos: r.pos, holding: r.holding || 0, speed: r.speed });
    return l;
  },
  night: () => dayAmount() < 0.3,
  hostiles: () => dayAmount() < 0.22 && G.dim === 'earth',   // creative too: they chase you, but only survival takes damage
  noAnimals: () => G.dim !== 'earth',
  onKill: m => talk.onKill(m.type),
  safeZone: (x, z) => inVillage(G.world, x, z),
  npcSpots: pl => npcSpots(pl),
  npcHurt: m => npcHurt(m),
  npcFights: m => talk.fightsBack(m),
  npcFight: (m, kind) => { if (kind === 'start') { talk.bump(m, -2); talk.crowd(m, 'fight'); } if (G.state === 'playing' && m.pos.distanceTo(G.player.pos) < 24) say(m, talk.fightLine(m, kind)); },
  banter: (a, b) => { if (G.state !== 'playing' || a.pos.distanceTo(G.player.pos) > 16) return; const [x, y] = talk.banter(a, b); say(a, x); setTimeout(() => { if (b.deadT < 0) say(b, y); }, 1800); },
  npcSay: (m, kind) => { if (G.state !== 'playing' || talk.open || m.pos.distanceTo(G.player.pos) > 20) return; const t = talk.line(m, kind); if (t) say(m, t); },
  npcGift: m => talk.gift(m),
  alienSay: (m, t) => { if (G.state === 'playing' && !talk.open && m.pos.distanceTo(G.player.pos) < 18) say(m, t); },
  itemMesh: id => itemMesh(id),
  hurtPlayer: (p, n, from, knock) => {
    if (p.id === 'me') hurtLocal(n, from, knock);
    else if (p.id) net.sendCustom({ t: 'phurt', to: p.id, n, f: from ? [from.x, from.y, from.z] : null, k: knock });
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
  net: m => leadSend(m),
  hurtPlayer: (p, n, from, knock) => {
    if (p.id === 'me') hurtLocal(n, from, knock);
    else net.sendCustom({ t: 'phurt', to: p.id, n, f: from ? [from.x, from.y, from.z] : null, k: knock });
  },
  webPlayer: p => { const x = Math.floor(p.pos.x), y = Math.floor(p.pos.y + 0.5), z = Math.floor(p.pos.z); if (G.world && !G.world.getBlock(x, y, z)) powerCtx.setBlock(x, y, z, B.WEB); },
  drop: (id, n, x, y, z) => mobs.dropItem(id, n, x, y, z, true),
  bossDefeated: type => { net.sendCustom({ t: 'bossdown', type }); onBossDown(type); },
});
const watchers = new Watchers(scene, { world: () => G.world, player: () => G.player });
// Doom's Domain: the rift at his throne, the gates home, the void, and the final fight (js/domain.js).
const rift = new DomainRift(scene, {
  G: () => G, flags: () => talk.state.flags, fx: () => fx, camera: () => camera, switchDim: (d, pos, o) => switchDim(d, pos, o),
  toast: m => toast(m), say: m => bossSay(m), tone: playTone, damage: n => damage(n), bosses: () => bosses, vis: e => playVis(powerCtx, [e]), shake: a => powerCtx.shake(a),
  countItem: id => G.inv.count(id), takeItem: (id, n) => G.inv.remove(id, n), mode: () => G.mode, online: () => net.online,
});
const nightLife = new Ambient(scene, { world: () => G.world });   // fireflies + shooting stars at night
const soundscape = new Soundscape({ G: () => G, camera, day: () => dayAmount(), playing: () => G.state === 'playing' });   // ambience + jump/land/splash sounds
function bossSay(text) { addChat(null, text); toast(text); }
function onBossDown(type) {
  rift.bossDown(type);
  journey.bossDown(type);
  sfx('boss_defeat'); setTimeout(() => sfx('quest_big'), 1900);
  if (type === 'doom') setTimeout(() => bossSay('★ You defeated DOOM! Latveria is free. Grab his mask — you earned it. ★'), 2500);
}
// Damage from bosses (and other players' bosses) with knockback; powers can block or soften it.
function hurtLocal(n, from, knock) {
  const p = G.player; if (G.state !== 'playing' || G.ko) return;
  if (combat.absorb(n, from)) return; // mid-dodge: it misses
  n = powers.takeDamage(n, from);
  if (G.mask && n > 0) { n *= 0.6; maskZap(from); }
  G.lastHit = { from: from ? from.clone ? from.clone() : from : null, knock: knock || 0, t: performance.now() };
  if (from && knock) combat.hit(from, knock); // flinch, stagger or (heavy blows) a tumble
  if (n <= 0) return;
  powerCtx.shake(Math.min(0.6, n * 0.08));
  if (G.mode === 'survival') { damage(n); const hp = Math.round(G.player.health ?? 20); reportEvent(`${settings.name || 'The player'} got hit${from ? ' by something' : ''} and is at ${hp}/20 health${hp <= 8 ? ' (in danger!)' : ''}`, hp <= 8); }
  else { const h = $('hurt'); h.style.opacity = 1; setTimeout(() => (h.style.opacity = 0), 150); sfx('hurt'); }
}
// ---------------- Doom's Mask ----------------
// Wear it (use it while holding it) for 40% less damage from attacks; whoever hits you gets zapped by green
// lightning, and B fires a Doom Bolt.
const MASK_ID = 113, DOOM_GREEN = [0.25, 1, 0.4];
let maskZapT = 0, maskBoltT = 0;
function setMask(on, quiet) {
  G.mask = !!on; setOverlay('doommask', G.mask);
  if (quiet) return;
  if (G.mask) { toast("You put on Doom's Mask: 40% less damage, attackers get zapped, B fires a Doom Bolt"); playTone(110, 0.5, 'sawtooth', 0.1); playTone(220, 0.3, 'square', 0.05); const q = G.player.pos; powers.vis('shell', [q.x, q.y + 1.5, q.z, DOOM_GREEN, 3, 0.4, 0.4]); }
  else { toast("You took off Doom's Mask"); playTone(300, 0.15, 'triangle', 0.05); }
}
function maskZap(from) {
  if (maskZapT > 0 || !from) return;
  const m = powerCtx.mobsNear(from.x, from.y, from.z, 4)[0]; if (!m) return;
  maskZapT = 1.2;
  const q = G.player.pos, t = [m.pos.x, m.pos.y + (m.h || 1) * 0.6, m.pos.z];
  powers.vis('bolt', [q.x, q.y + 1.6, q.z, ...t, DOOM_GREEN, 0.3, 0.7, 2, 0.08]);
  powers.vis('burst', [...t, [DOOM_GREEN, [1, 1, 1]], 20, 4, { grav: 2, life: 0.4 }]);
  powerCtx.hitMob(m, 6, 10, [q.x, q.y, q.z]); powerCtx.statusMob(m, 'stun', 1.2);
  playTone(900, 0.12, 'sawtooth', 0.06);
}
function doomBolt() {
  if (!G.mask || maskBoltT > 0) return;
  maskBoltT = 1.2;
  const h = powerCtx.handPos(), a = powers.aim(60), t = a.point;
  powers.vis('bolt', [h.x, h.y, h.z, t.x, t.y, t.z, DOOM_GREEN, 0.35, 0.8, 2, 0.12]);
  powers.vis('bolt', [h.x, h.y, h.z, t.x, t.y, t.z, [1, 1, 1], 0.25, 0.5, 0, 0.05]);
  powers.vis('burst', [t.x, t.y, t.z, [DOOM_GREEN, [1, 1, 1]], 30, 5, { grav: 2, life: 0.5 }]);
  powers.vis('ring', [t.x, t.y, t.z, DOOM_GREEN, 3, 0.35]);
  for (const m of powerCtx.mobsNear(t.x, t.y, t.z, 2.5)) { powerCtx.hitMob(m, 8, 10, [h.x, h.y, h.z]); powerCtx.statusMob(m, 'stun', 1.5); }
  powerCtx.shake(0.25); playTone(140, 0.3, 'sawtooth', 0.1); playTone(1200, 0.1, 'square', 0.04);
}
function maskTick(dt) {
  maskZapT = Math.max(0, maskZapT - dt); maskBoltT = Math.max(0, maskBoltT - dt);
  if (G.mask && G.inv.count(MASK_ID) === 0) setMask(false, true); // dropped it or died
}
function bossAct(b, act, o = {}) {
  if (!bosses.authority) { net.sendCustom({ t: 'bossact', id: b.id, act, o }); if (act === 'hit') b.hurtT = 0.25; return; }
  if (act === 'hit') bosses.hurt(b, o.dmg || 1, o.from ? new THREE.Vector3(...o.from) : null, o.knock ?? 4);
  else if (act === 'status') bosses.setStatus(b, o.s, o.t);
}
const ALTARS = { [B.ALTAR_GOLEM]: 'golem', [B.ALTAR_QUEEN]: 'queen', [B.ALTAR_DOOM]: 'doom' };
function useAltar(hit) {
  const kind = ALTARS[hit.id];
  if (kind === 'doom' && rift.altar(hit)) return; // single player: his throne opens the rift to his Domain
  if (kind === 'doom' && G.mode === 'survival') {
    const have = G.inv.count(ITEM_DOOM_SHARD);
    if (have < 3) { toast(`The throne hums... it wants 3 Doom Shards (you have ${have}). Search the chests of the world.`); playTone(90, 0.5, 'sine', 0.08); return; }
    G.inv.remove(ITEM_DOOM_SHARD, 3);
  }
  swing();
  reportEvent(`${settings.name || 'The player'} just woke up ${BOSS_INFO[kind] ? BOSS_INFO[kind].name : kind} at (${hit.x}, ${hit.z}): a boss fight is starting`, true);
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
  sfx('chest_open', { at: [x + 0.5, y + 0.5, z + 0.5] }); sfx('quest_done', { delay: 0.3, vol: 0.7 });
  toast('Treasure! ' + (names.join(', ') || 'Empty...'));
  if (loot.some(l => l.id === ITEM_DOOM_SHARD)) setTimeout(() => toast(`A Doom Shard pulses green... (${G.inv.count(ITEM_DOOM_SHARD)}/3) Follow the green light in the sky.`), 2700);
}
function heldItemId() { const s = G.inv.selected(); return s ? s.id : 0; }
let mySkinColor = null;
function myColor() { return powerColor(settings.power || 'none', mySkinColor); }
function dayAmount() { if (G.dim !== 'earth') return 0.85; const s = Math.sin(G.time * Math.PI * 2); return Math.max(0, Math.min(1, s * 2.2 + 0.35)); }

// ---------------- Skin ----------------
const mySkin = { canvas: null, dataURL: '', detected: false, slim: false };
let heroSel = null;
function resolveSlim() { return settings.skinModel === 'auto' ? mySkin.detected : settings.skinModel === 'slim'; }
function setMySkin(canvasIn, detected, persist = true) {
  mySkin.canvas = canvasIn; mySkin.detected = detected; mySkin.slim = resolveSlim();
  mySkin.dataURL = canvasIn.toDataURL('image/png');
  mySkinColor = skinColor(canvasIn);
  afterImages.disposeFor(localModel);
  if (persist) baseSkin = null;
  if (persist) localStorage.setItem('bh_skin', JSON.stringify({ data: mySkin.dataURL, slim: detected }));
  localModel.setSkin(mySkin.canvas, mySkin.slim);
  rebuildArm();
  if (heroSel) heroSel.refresh();
  if (net.online) net.sendSkin();
  refreshPowerUI();
}
// Transformations wear the form's own skin (cached); powering down puts your chosen suit back.
let baseSkin = null, formTok = 0;
const formSkins = new Map();
function setFormSkin(file, on) {
  const tok = ++formTok;
  if (!baseSkin) baseSkin = { canvas: mySkin.canvas, detected: mySkin.detected };
  const b = baseSkin;
  if (!on) baseSkin = null;
  if (!file) { if (mySkin.canvas !== b.canvas) setMySkin(b.canvas, b.detected, false); return; }
  if (!formSkins.has(file)) formSkins.set(file, loadImage('skins/' + file).then(processSkin));
  formSkins.get(file).then(r => { if (tok === formTok) setMySkin(r.canvas, r.slim, false); }).catch(() => { });
}
function rebuildArm() {
  if (fpArm) { handHolder.remove(fpArm); fpArm.userData.dispose(); }
  fpArm = makeFirstPersonArm(mySkin.canvas, mySkin.slim);
  handHolder.add(fpArm);
  heldId = -1;
}
const localModel = new PlayerModel(defaultSkinCanvas(), false);
localModel.root.visible = false; scene.add(localModel.root);
// In first person your body is hidden, so the Silver Surfer's board gets its own copy under your feet.
const fpBoard = makeBoard(); fpBoard.visible = false; fpBoard.matrixAutoUpdate = false; scene.add(fpBoard);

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
  getWorldInfo: () => { const dims = { ...(G.dimEdits || {}) }; if (G.world) dims[G.dim] = G.world.serializeEdits(); delete dims.space; return { seed: G.seed, mode: G.mode, time: G.time, edits: dims.earth || [], dims }; },
  dim: () => G.dim || 'earth',
  getProfile: () => ({ name: settings.name, skin: mySkin.dataURL, slim: mySkin.slim }),
  getState: () => {
    const p = G.player;
    const s = { p: [+p.pos.x.toFixed(2), +p.pos.y.toFixed(2), +p.pos.z.toFixed(2)], y: +p.yaw.toFixed(3), pi: +p.pitch.toFixed(3), sn: p.sneak ? 1 : 0, sw: G.swingCount,
      tk: powers.trailKind(p), po: G.riding || junk.aboard ? 'sit' : combat.pose() || emotes.pose() || powers.pose(p), pr: powers.prop(), ar: arena.netState(), mk: G.mask ? 1 : 0, c: myColor().map(v => +v.toFixed(2)), h: heldItemId(), sz: +((p.sizeMul || 1) * (powers.formScale || 1)).toFixed(2), d: G.dim, ld: G.lead ? 1 : 0 };
    s.jd = journey.done.size; s.jc = (journey.current || {}).id || ''; // Journey progress, so the host's Rick and Morty know it
    if (junk.aboard) s.js = junk.netState();
    if (G.riding) { const m = G.riding; s.rd = [m.id, +m.pos.x.toFixed(2), +m.pos.y.toFixed(2), +m.pos.z.toFixed(2), +m.yaw.toFixed(2)]; }
    return s;
  },
  custom: (m, from) => onCustom(m, from),
  getWorldTime: () => G.time,
  setTime: v => { G.time = v; },
  addRemote, removeRemote,
  remoteState: (id, s) => {
    const r = G.remotes.get(id); if (!r || !s || !s.p) return;
    // Which world they're in. Players in other worlds are hidden (parked out of sight) and skipped by everything else.
    const d = s.d || 'earth'; r.ld = !!s.ld; r.jd = s.jd; r.jc = s.jc;
    if (r.dim !== d) { const was = r.dim; r.dim = d; if (was && G.state !== 'title') addChat(null, `${r.name} ${d === 'earth' ? 'is back on Earth' : d === 'space' ? 'flew out into space' : 'landed on ' + (DIM_NAMES[d] || d)}`); }
    if (d !== G.dim) { hideRemote(r); if (mobs.authority) for (const m of mobs.mobs.values()) if (m.rider === id) m.rider = null; return; }
    r.model.root.visible = true;
    r.t.set(s.p[0], s.p[1], s.p[2]); r.yaw = s.y; r.pitch = s.pi; r.sneak = !!s.sn;
    if (s.sw !== r.sw) { r.sw = s.sw; r.swingNow = true; }
    if (!r.seen) { r.pos.copy(r.t); r.seen = true; }
    r.js = Array.isArray(s.js) && s.js.length >= 4 && s.js.every(Number.isFinite) ? s.js : null; // flying Rick's ship (junkship.js draws it)
    r.tk = s.tk || null; r.pose = s.po || null; r.prop = s.pr || null; r.ar = s.ar && typeof s.ar === 'object' ? s.ar : null;
    const now = performance.now(); if (r.lastT) { const dtr = Math.max(0.03, (now - r.lastT) / 1000); r.tv = (r.tv || new THREE.Vector3()).set((s.p[0] - r.prevP[0]) / dtr, (s.p[1] - r.prevP[1]) / dtr, (s.p[2] - r.prevP[2]) / dtr); if (r.tv.length() > 60) r.tv.set(0, 0, 0); } r.lastT = now; r.prevP = s.p.slice(); r.mask = !!s.mk; r.col = Array.isArray(s.c) ? s.c : [1, 1, 1]; r.holding = s.h || 0;
    const sz = Math.max(0.1, Math.min(4, +s.sz || 1)); if (r.model.root.scale.x !== sz) r.model.root.scale.setScalar(sz);
    // Remote rider drives the animal they're on (host is authoritative for everything else).
    if (s.rd && mobs.authority) { const m = mobs.mobs.get(s.rd[0]); if (m) { m.rider = id; m.pos.set(s.rd[1], s.rd[2], s.rd[3]); m.yaw = s.rd[4]; } }
    else if (mobs.authority) for (const m of mobs.mobs.values()) if (m.rider === id) m.rider = null;
  },
  remoteSkin: (id, skin, slim) => { const r = G.remotes.get(id); if (r) applyRemoteSkin(r, skin, slim); },
  applyBlock: (x, y, z, b, d, quiet) => {
    if (!G.world || ![x, y, z, b].every(Number.isInteger) || b < 0 || !(b === 0 || BLOCKS[b])) return false;
    if (d && d !== G.dim) { if (d !== 'space') (G.dimEdits[d] ||= []).push(x, y, z, b); return true; } // another world: kept for when you go there
    const old = G.world.getBlock(x, y, z);
    G.world.setBlock(x, y, z, b);
    if (b === 0 && old && !quiet) spawnBreak(x, y, z, old);
    return true;
  },
  chat: (name, text) => addChat(name, text),
  outdated: () => showUpdateBar(),
  onWelcome: m => { setTimeout(() => { if (net.online) net.sendCustom({ t: 'dimreq' }); }, 2500); G.pendingWelcome = m; G.pendingEdits = {}; G.dim = 'earth'; agents.resetNet(); clearRemotes(); for (const p of m.players) { addRemote(p.id, p.name, p.skin, p.slim); if (p.st) net.h.remoteState(p.id, p.st); } },
  onEdits: (e, d) => { const l = G.pendingEdits[d] ||= []; for (const v of e) l.push(v); },
  onReady: () => {
    const m = G.pendingWelcome; if (!m) return;
    G.isClient = true;
    startWorld({ seed: m.seed, mode: m.mode, time: m.time, edits: G.pendingEdits.earth || [], dims: G.pendingEdits, inv: null, player: null });
    // Join right next to whoever is hosting, not at the far-off world spawn (you always start on Earth).
    const h = G.remotes.get('host'); if (h && h.seen && h.dim === 'earth' && h.t.y > 0) { G.player.pos.set(h.t.x + 2, h.t.y, h.t.z + 2); G.needSpawn = true; G.spawnNearHost = true; }
    G.pendingEdits = {};
  },
  onDisconnect: reason => { toast(reason); quitToTitle(false); },
});

function addRemote(id, name, skin, slim) {
  if (G.remotes.has(id)) removeRemote(id);
  const model = new PlayerModel(defaultSkinCanvas(), false, name);
  scene.add(model.root);
  const r = { id, name, model, pos: new THREE.Vector3(0, -100, 0), t: new THREE.Vector3(0, -100, 0), yaw: 0, pitch: 0, sneak: false, sw: 0, swingNow: false, seen: false, speed: 0, moveYaw: 0, joinedAt: performance.now() };
  G.remotes.set(id, r);
  if (G.world && G.state === 'playing') setTimeout(() => agents.gameEvent(`${name} just joined the game`), 0); // Rick and Morty notice newcomers
  if (skin) applyRemoteSkin(r, skin, slim);
}
function hideRemote(r) { r.seen = false; r.t.set(0, -100, 0); r.pos.copy(r.t); r.tv = null; r.lastT = 0; r.ar = null; r.model.root.visible = false; r.model.root.position.copy(r.pos); }
// ---- Worlds in multiplayer ----
// Everyone can be in a different world (Earth, space, a planet). In each world one player runs the mobs and bosses
// and sends snapshots to the others there: the host whenever it's in that world, otherwise the client with the
// lowest id. That player's state says ld:1. A newcomer listens for a moment before taking over, so it keeps the
// mobs it already got from the old leader instead of starting the world over.
const leadRank = id => (id === 'host' ? '' : id);
function updateLead(dt) {
  if (!net.online || !G.world || G.state === 'title') return;
  G.dimT = (G.dimT || 0) + dt;
  const me = leadRank(net.myId), peers = [...G.remotes.values()].filter(r => r.dim === G.dim);
  let lead;
  if (net.role === 'host') lead = !!G.lead || G.dimT > 0.8 || !peers.length;
  else if (G.lead) lead = !peers.some(r => r.ld && leadRank(r.id) < me);
  else lead = G.dimT > 0.8 && !peers.some(r => r.ld || leadRank(r.id) < me);
  if (lead !== !!G.lead) setLead(lead);
}
function setLead(on) {
  // Handing a world over: Rick / Morty you ran go to the new leader with their conversation.
  const ran = net.online && G.lead && !on ? Object.values(agents.agents).filter(a => agents.runs(a.id)) : [];
  G.lead = on; mobs.authority = on; bosses.authority = on;
  for (const a of ran) agents.handoff(a, a.w);
  // Taking over: villagers and aliens copied from snapshots don't know who they are (no name or id), so drop them
  // and the world puts the real ones back right away. Copies of Rick and Morty go too unless you now run them.
  if (on) for (const m of [...mobs.mobs.values()]) if ((m.info.npc && !m.rm && (m.copy || !m.vid || m.vid === 'alien')) || (m.rm && !agents.runs(m.rm))) mobs.remove(m);
}
// Leader → everyone in the same world (a client's goes through the host, which passes it on).
function leadSend(m) { if (!net.online || !G.lead) return; m.wd = G.dim; if (net.role === 'host') net.broadcast({ ...m, from: 'host' }); else net.sendCustom(m); }
function removeRemote(id) { const r = G.remotes.get(id); if (!r) return; arena.removeRemote(id); scene.remove(r.model.root); afterImages.disposeFor(r.model); if (r.trail) r.trail.dispose(); r.model.dispose(); G.remotes.delete(id); }

// Messages for effects, animals and item drops.
// m.wd is the sender's world: effects, drops, mobs and bosses only count for players in that same world.
// The host passes on (returns true) whatever it can't handle itself, so the leader of another world gets it.
function onCustom(m, from) {
  const here = !m.wd || m.wd === G.dim, mine = here && mobs.authority, host = net.role === 'host';
  switch (m.t) {
    case 'fx': if (here) playRemoteFx(m); return true;
    case 'pvp': return here ? arena.onMsg(m, from) : true;
    case 'drop': { const d = m.d; if (d && here && !mobs.drops.has(d.id)) mobs.createDrop(d.id, d.item, d.count, d.x, d.y, d.z, d.v, d.extra); return true; }
    case 'pickup': if (here) mobs.removeDrop(m.id); return true;
    case 'mobs': if (here && !mobs.authority) mobs.applySnapshot(m.l); return host;
    case 'mobact': { const mob = mobs.mobs.get(m.id); if (mob && mine) mobAct(mob, m.act, m.o || {}, from); return host && !mine; }
    case 'mobspawn': if (mine) mobs.hatchAt(m.x, m.y, m.z, m.type, !!m.baby); return host && !mine;
    case 'boss': if (here && !bosses.authority && Array.isArray(m.l)) bosses.applySnapshot(m.l); return host;
    case 'bossact': { const b = bosses.list.get(m.id); if (b && here && bosses.authority) bossAct(b, m.act, m.o || {}); return host && !(here && bosses.authority); }
    case 'phurt': if (net.online && m.to === net.myId) { if (here) hurtLocal(+m.n || 1, Array.isArray(m.f) ? new THREE.Vector3(...m.f) : null, +m.k || 0); return false; } return true;
    case 'say': if (here && typeof m.text === 'string') bossSay(m.text.slice(0, 200)); return true;
    case 'bossdown': onBossDown(m.type); return true;
    case 'wbcarry': if (net.online && m.to === net.myId) { if (here) worldBosses.onNet(m); return false; } return true; // a world boss carrying you off (worldbosses.js)
    // Rick & Morty in multiplayer: the host runs them; everyone else talks to them through the host.
    // Rick & Morty in multiplayer: whoever runs the world they're in runs them (see agents.runs); everyone else
    // sends talk and punches to everyone, and gets their speech, effects and orders back. All of it is passed on.
    case 'rmtalk': if (typeof m.text === 'string') { const r = G.remotes.get(from); agents.playerSays(m.text.slice(0, 300), m.to, { id: from, name: r ? r.name : 'Player' }); } return true;
    case 'rmhurt': { const a = agents.agents[m.rm], mob = a && a.mob(), r = G.remotes.get(from); if (mob) agents.hurt(mob, { id: from, name: r ? r.name : 'Player' }); return true; }
    case 'rmsay': if (here && typeof m.text === 'string') { const mob = mobs.mobs.get(m.id); if (mob) { say(mob, m.text.slice(0, 240)); mob.talkT = 1.5 + m.text.length * 0.04; } } return true;
    case 'rmlog': agents.log(String(m.who).slice(0, 20), String(m.text).slice(0, 300)); return true;
    case 'rmfx': if (here && Array.isArray(m.a)) agentFx(+m.a[0], +m.a[1], +m.a[2], String(m.k)); return true;
    case 'rmmv': if (here) { const mob = mobs.mobs.get(m.id); if (mob && mob.rm) mob.move = { n: String(m.n), t: 0 }; } return true;
    case 'rmdo': if (m.to === net.myId) { agentDo(m.act, m.o || {}); return false; } return true;
    case 'rmev': if (host) agents.gameEvent(String(m.text || '').slice(0, 200), !!m.urgent); return false;
    case 'jstep': if (host) agents.stepDone((G.remotes.get(from) || {}).name || 'A friend', from, String(m.title || '').slice(0, 60), String(m.next || '').slice(0, 60)); return false;
    case 'dimreq': if (host) { const l = customDimList(); if (l.length) net.sendCustom({ t: 'dims', l }); } return false;
    case 'dims': if (Array.isArray(m.l)) for (const e of m.l.slice(0, 60)) if (Array.isArray(e)) addCustomDim(String(e[0]), e[1], true, false); return true;
    case 'dimdef': addCustomDim(String(m.id), m.d, true, false); return true;
    case 'rmhand': agents.onHand(m); return true;
    case 'pgun': pgun.onNet(m, from); return true;
    case 'ufo': ufos.onNet(m, from); return true; // UFOs everyone can see and board (ufo.js)
    // A friend's Rick / Morty thinking goes through the host's connection to Claude (schools block it), just between those two.
    case 'rmcall': if (host) agents.onCall(m, from); return false;
    case 'rmres': agents.onRes(m); return false;
    case 'rmtime': if (Number.isFinite(+m.v)) G.time = +m.v; return true;
    case 'rmst': agents.onState(m); return true;
    case 'summon': if (here && bosses.authority && ['golem', 'queen', 'doom'].includes(m.kind)) bosses.summon(m.kind, m.x | 0, m.y | 0, m.z | 0); return host && !(here && bosses.authority);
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
    case 'ftime': netFlash(G, a[0]); break; // a friend's Flash Time slows your world too (speedkit.js)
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
  try { const img = await loadImage(skin); const p = processSkin(img); r.model.setSkin(p.canvas, !!slim); r.skinCanvas = p.canvas; } catch { }
}

// ---------------- World lifecycle ----------------
function loadSave() { try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { return null; } }
function saveWorld() {
  if (!G.world || G.isClient || G.state === 'loading') return;
  const p = G.player;
  const data = {
    v: 1, seed: G.seed, mode: G.mode, time: G.time, edits: [], inv: G.inv.toJSON(), mobs: G.dim === 'earth' ? mobs.serialize() : G.dimMobs.earth || [],
    player: { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: p.yaw, pitch: p.pitch, flying: p.flying, health: p.health }, surv: surv.toJSON(), furnaces: [...G.furnaces], chests: [...G.chests], bed: G.bed,
    talk: talk.toJSON(), dim: G.dim, earthPos: G.earthPos, journey: journey.toJSON(), mask: !!G.mask,
  };
  const dims = { ...G.dimEdits, [G.dim]: G.world.serializeEdits() };
  data.edits = dims.earth || []; delete dims.earth; delete dims.space; data.dims = dims;
  // Saved while floating in space? You'll come back falling gently toward home.
  const ufoSpot = G.dim !== 'space' && (ufos.safeSpot(G.world) || junk.safeSpot(G.world) || pirate.safeSpot()); if (ufoSpot) Object.assign(data.player, ufoSpot); // saved aboard a UFO: land on the ground below
  if (G.dim === 'space') { const e = G.earthPos || { x: 8, z: 8 }; data.dim = 'earth'; data.player.x = e.x; data.player.y = SPACE_Y - 20; data.player.z = e.z; data.reentry = true; }
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch { toast('Could not save (storage full)'); }
}

function startWorld(o) {
  if (G.world) G.world.dispose();
  G.seed = o.seed >>> 0; G.mode = o.mode || 'creative'; G.time = o.time ?? 0.3; loadCustomDims();
  G.dim = o.dim && o.dim !== 'space' ? o.dim : 'earth'; G.dimEdits = { ...(o.dims || {}), earth: o.edits || [] }; G.dimMobs = {}; G.earthPos = o.earthPos || null; G.reentry = !!o.reentry; G.reentryT = 0; G.transT = 0;
  talk.close(); talk.load(o.talk); journey.load(o.journey); ufos.reset(); junk.reset(); setMask(!!o.mask, true);
  G.world = new World(G.seed, scene, mats, G.dim);
  G.world.renderDist = settings.renderDist;
  G.world.loadEdits(G.dimEdits[G.dim]);
  G.inv = new Inventory(); G.inv.bare = true; // you start empty-handed: pick something with 1-9 (0 puts it away again)
  if (o.inv) G.inv.load(o.inv); else if (G.mode === 'creative') G.inv.setCreativeDefaults();
  surv.reset(); surv.crops = []; if (o.surv) surv.load(o.surv);
  G.furnaces = new Map(o.furnaces || []); G.chests = new Map(o.chests || []); G.bed = o.bed || null;
  const p = G.player = new Player();
  p.onDamage = n => damage(n); p.onStep = () => stepSound();
  mobs.clear(); mobs.authority = !G.isClient; G.lead = !G.isClient; G.dimT = 0; G.riding = null;
  bosses.clear(); bosses.authority = !G.isClient; watchers.clear(); clearOverlays();
  G.timeScale = 1; G.fovKick = 0; G.biome = ''; localModel.root.scale.setScalar(1);
  const dp = doomPos(G.seed); beacon.position.set(dp.x + 0.5, 140, dp.z + 0.5); beacon.visible = true;
  if (o.mobs) { if (G.dim === 'earth') mobs.load(o.mobs); else G.dimMobs.earth = o.mobs; }
  p.gravMul = GRAVITY[G.dim] ?? 1; if (G.dim !== 'earth') beacon.visible = false;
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

// Find a spot near (x, z) with solid non-leaf ground and two blocks of open air above it.
function safeGround(x0, z0) {
  const W = G.world, bad = id => IS_LEAVES(id) || id === B.LOG || id === B.BIRCH_LOG || id === B.SPRUCE_LOG || id === B.JUNGLE_LOG || id === B.ACACIA_LOG || id === B.CACTUS || id === B.WATER;
  for (let r = 0; r <= 10; r++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
    const x = x0 + dx, z = z0 + dz;
    let y = H - 2;
    while (y > 0 && !(W.isSolid(x, y, z) || W.getBlock(x, y, z) === B.WATER)) y--;
    const g = W.getBlock(x, y, z);
    if (bad(g) || W.isSolid(x, y + 1, z) || W.isSolid(x, y + 2, z)) continue;
    return { x, y: y + 1, z };
  }
  let y = H - 1; while (y > 0 && !W.isSolid(x0, y, z0)) y--;
  return { x: x0, y: y + 1, z: z0 };
}

function finishLoading() {
  const p = G.player;
  if (G.needSpawn) {
    const sp = (G.toBed && bedSpot()) || safeGround(Math.floor(p.pos.x), Math.floor(p.pos.z)); G.toBed = false;
    p.pos.set(sp.x + 0.5, sp.y, sp.z + 0.5); G.needSpawn = false;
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
  net.close(); agents.resetNet(); clearRemotes(); friends.clear(); mobs.clear(); bosses.clear(); watchers.clear(); clearOverlays(); G.riding = null; beacon.visible = false;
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

// First-person swing shapes: [sideways, wave, thrust, tilt, turn, lift] for 0 any swing, 1 jab, 2 hook, 3 uppercut.
const FP_SWING = [[0.22, 0.1, 0.12, 0.5, 0.3, 0], [0.06, 0.03, 0.4, 0.15, 0.1, 0], [0.55, 0.05, 0.2, 0.2, 0.75, 0], [0.1, 0, 0.22, -0.7, 0.15, 0.3]];
function swing() { G.swingCount++; G.fpSwing = 0; G.wantSwing = true; G.fpKind = G.fpNext || 0; G.fpNext = 0; }

function breakBlock(hit) {
  const id = hit.id, w = G.world;
  if (G.mode === 'survival' && BLOCKS[id].hardness === Infinity) return;
  if (id === B.CHEST) spillChest(hit.x, hit.y, hit.z);
  const mate = partnerOf(hit.x, hit.y, hit.z, id);
  if (mate) { w.setBlock(mate.x, mate.y, mate.z, 0); net.sendBlock(mate.x, mate.y, mate.z, 0); }
  if (id === B.FURNACE) { const k = hit.x + ',' + hit.y + ',' + hit.z, f = G.furnaces.get(k); if (f) { for (const st of [f.in, f.fuel, f.out]) if (st) mobs.dropItem(st.id, st.count, hit.x + 0.5, hit.y + 0.6, hit.z + 0.5, true); G.furnaces.delete(k); } }
  w.setBlock(hit.x, hit.y, hit.z, 0);
  net.sendBlock(hit.x, hit.y, hit.z, 0);
  spawnBreak(hit.x, hit.y, hit.z, id);
  playSound(BLOCKS[id].sound, 'dig');
  if (G.mode === 'survival') {
    const held = heldItemId(), mi = surv.mineInfo(id, held);
    if (mi.drops) for (const [d, n] of surv.drops(id, held)) { const left = G.inv.add(d, n); if (left) mobs.dropItem(d, left, hit.x + 0.5, hit.y + 0.6, hit.z + 0.5, true); }
    else if (BLOCKS[id].hardness > 0.3) toast('You need a better pickaxe to get anything from ' + BLOCKS[id].name);
    if (ITEMS[held] && ITEMS[held].kind === 'tool' && BLOCKS[id].hardness > 0.05 && G.inv.wear(mi.right ? 1 : 2)) toolBroke(held);
    surv.exhaust(0.005);
  }
}
function toolBroke(id) {
  playSound('glass', 'dig'); playTone(300, 0.15, 'square', 0.06); toast('Your ' + nameOf(id) + ' broke!');
  const h = powerCtx.handPos(); fx.burst(h.x, h.y, h.z, [0.7, 0.6, 0.5], 12, 3, { glow: false, grav: 12, life: 0.5 });
}

// ----- Working blocks: doors, trapdoors, gates, ladders, beds -----
const usable = id => IS_DOOR(id) || IS_GATE(id) || IS_TRAPDOOR(id) || IS_BED(id);
function someoneIn(x, y, z) {
  const hits = (px, py, pz, h) => x + 1 > px - 0.3 && x < px + 0.3 && y + 1 > py && y < py + h && z + 1 > pz - 0.3 && z < pz + 0.3;
  const p = G.player;
  if (hits(p.pos.x, p.pos.y, p.pos.z, p.height)) return true;
  for (const r of G.remotes.values()) if (hits(r.pos.x, r.pos.y, r.pos.z, 1.8)) return true;
  return false;
}
// What placing `id` at (x, y, z) really puts down: doors get their top half, beds their head, and doors, gates
// and ladders turn to face the way you are looking (or the wall you clicked). Null if there's no room.
function orient(id, x, y, z, hit) {
  const p = G.player, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), alongX = Math.abs(fx) > Math.abs(fz);
  const free = (a, b, c) => { const v = G.world.getBlock(a, b, c); return !v || TYPE[v] === LIQUID || TYPE[v] === PLANT; };
  if (id === B.DOOR) { if (y + 1 >= H || !free(x, y + 1, z)) return null; const d = B.DOOR + (alongX ? 1 : 0); return [[x, y, z, d], [x, y + 1, z, d + 4]]; }
  if (id === B.GATE) return [[x, y, z, B.GATE + (alongX ? 1 : 0)]];
  if (id === B.LADDER) {
    const side = hit.nx ? (hit.nx > 0 ? 0 : 1) : hit.nz ? (hit.nz > 0 ? 2 : 3) : alongX ? (fx > 0 ? 1 : 0) : (fz > 0 ? 3 : 2);
    return [[x, y, z, B.LADDER + side]];
  }
  if (id === B.BED || id === B.BED_BLUE) {
    const hx = x + (alongX ? Math.sign(fx) : 0), hz = z + (alongX ? 0 : Math.sign(fz));
    if (!free(hx, y, hz)) { toast('Not enough room for a bed'); return null; }
    return [[x, y, z, id], [hx, y, hz, id + 1]];
  }
  return [[x, y, z, id]];
}
// The other half of a two-block thing (door top/bottom, bed head/foot), if there is one.
function partnerOf(x, y, z, id) {
  const g = (a, b, c) => G.world.getBlock(a, b, c);
  if (IS_DOOR(id)) { const up = id - B.DOOR >= 4, yy = up ? y - 1 : y + 1; return IS_DOOR(g(x, yy, z)) ? { x, y: yy, z } : null; }
  if (IS_BED(id)) {
    const want = (id - B.BED) % 2 ? id - 1 : id + 1;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (g(x + dx, y, z + dz) === want) return { x: x + dx, y, z: z + dz };
  }
  return null;
}
function useBlock(hit) {
  const { x, y, z, id } = hit;
  if (IS_BED(id)) { sleepIn(x, y, z); return; }
  let cells;
  const flip = (n, base) => base + ((n - base) ^ 2); // the 'open' bit of a door or gate id
  if (IS_DOOR(id)) { const m = partnerOf(x, y, z, id); cells = [[x, y, z, flip(id, B.DOOR)]]; if (m) cells.push([m.x, m.y, m.z, flip(G.world.getBlock(m.x, m.y, m.z), B.DOOR)]); }
  else if (IS_GATE(id)) cells = [[x, y, z, flip(id, B.GATE)]];
  else cells = [[x, y, z, id === B.TRAPDOOR ? B.TRAPDOOR_OPEN : B.TRAPDOOR]];
  // Don't shut a door on someone standing in the doorway.
  if (cells.some(([a, b, c, n]) => SOLID[n] && someoneIn(a, b, c))) return;
  for (const [a, b, c, n] of cells) powerCtx.setBlock(a, b, c, n);
  const opening = !SOLID[cells[0][3]];
  sfx(opening ? 'door_open' : 'door_close', { at: [x + 0.5, y + 0.5, z + 0.5] });
}
// Sleep (at night only): skips to morning and makes this bed your spawn point.
function sleepIn(x, y, z) {
  if (G.dim !== 'earth') { toast('You can\'t sleep here: there is no night to skip.'); return; }
  G.bed = { x, y, z };
  if (dayAmount() > 0.45) { toast('Spawn point set. You can only sleep at night.'); return; }
  if (net.online && net.role !== 'host') { toast('Spawn point set. Only the host can sleep the night away.'); return; }
  if (G.sleeping) return;
  G.sleeping = true;
  let f = document.getElementById('sleepFade');
  if (!f) { f = document.createElement('div'); f.id = 'sleepFade'; f.style.cssText = 'position:fixed;inset:0;background:#05060c;opacity:0;pointer-events:none;transition:opacity 1.1s ease;z-index:50;display:flex;align-items:center;justify-content:center;color:#cfd6ff;font:600 22px system-ui'; document.body.appendChild(f); }
  f.textContent = 'Zzz…'; requestAnimationFrame(() => (f.style.opacity = 1));
  setTimeout(() => {
    G.time = 0.02; if (G.mode === 'survival') G.player.health = Math.min(20, G.player.health + 6);
    if (net.online) net.broadcast?.({ t: 'time', v: G.time });
    f.style.opacity = 0; G.sleeping = false; toast('Good morning! Your bed is your new spawn point.');
  }, 1700);
}
// A free spot next to your bed to wake up in (on the bed itself if it's boxed in). Null if the bed is gone.
function bedSpot() {
  const b = G.bed; if (!b || !IS_BED(G.world.getBlock(b.x, b.y, b.z))) { if (b) toast('Your bed was missing or blocked.'); G.bed = null; return null; }
  const W = G.world, open = (x, y, z) => !W.isSolid(x, y, z) && !W.isSolid(x, y + 1, z) && W.getBlock(x, y, z) !== B.WATER;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
    const x = b.x + dx, z = b.z + dz;
    if (open(x, b.y, z) && W.isSolid(x, b.y - 1, z) && !IS_BED(W.getBlock(x, b.y, z))) return { x, y: b.y, z };
  }
  return { x: b.x, y: b.y + 1, z: b.z };
}
// Chests keep what you put in them. A chest the world made starts with its treasure in it.
function chestSlots(x, y, z) {
  const k = x + ',' + y + ',' + z;
  if (!G.chests.has(k)) {
    const slots = Array(27).fill(null), loot = chestLoot(G.world, x, y, z);
    loot.forEach((it, i) => { slots[(i * 7 + 4) % 27] = newStack(it.id, it.count); });
    G.chests.set(k, slots);
    if (loot.some(l => l.id === ITEM_DOOM_SHARD)) setTimeout(() => toast('A Doom Shard pulses green in this chest... Collect all 3 and follow the green light in the sky.'), 300);
  }
  return G.chests.get(k);
}
function spillChest(x, y, z) {
  for (const st of chestSlots(x, y, z)) if (st) mobs.dropItem(st.id, st.count, x + 0.5, y + 0.6, z + 0.5, true);
  G.chests.delete(x + ',' + y + ',' + z);
}

function placeBlock(hit) {
  const s = G.inv.selected(); if (!s || isItem(s.id)) return false;
  const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz;
  if (y < 0 || y >= H || !G.world.isLoaded(x, z)) return false;
  const cur = G.world.getBlock(x, y, z);
  if (cur && TYPE[cur] !== LIQUID && TYPE[cur] !== PLANT) return false;
  const put = orient(s.id, x, y, z, hit);
  if (!put) return false;
  if (put.some(([px, py, pz, pid]) => SOLID[pid] && someoneIn(px, py, pz))) return false;
  for (const [px, py, pz, pid] of put) { G.world.setBlock(px, py, pz, pid); net.sendBlock(px, py, pz, pid); }
  if (s.id === B.CHEST) G.chests.set(x + ',' + y + ',' + z, Array(27).fill(null)); // a chest you place starts empty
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
  const locked = !!document.pointerLockElement || G.testInput || pad.active || tc.active;
  const mh = powerCtx.mobRay(eyePos(tmpV), lookDir(dirV), 4.5) || {};
  let mobFirst = mh.mob && (!hit || mh.dist < eyePos(new THREE.Vector3()).distanceTo(new THREE.Vector3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5)) - 0.4);
  // A touchpad tap presses and releases between two frames: G.clickQ remembers it so the attack still happens.
  const wantHit = (G.mouseL || G.clickQ) && locked; G.clickQ = false;
  // Aim assist: clicking near an enemy (or with one locked on in reach) hits it even off the crosshair.
  if (wantHit && !mobFirst && G.breakCD <= 0) {
    const a = combat.assist(), e = eyePos(new THREE.Vector3());
    if (a && (!hit || a.pos.distanceTo(e) < e.distanceTo(new THREE.Vector3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5)) + 0.6)) { combat.face(a); mobFirst = true; mh.mob = a; } // a wall in between: mine it instead
  }
  if (mobFirst) selBox.visible = false;
  // Hitting animals
  if (wantHit && mobFirst) {
    if (G.breakCD <= 0) {
      const p = G.player, pu = powers.punch(), strong = pu.big, held = heldItemId(), tool = ITEMS[held] && ITEMS[held].kind === 'tool' ? ITEMS[held] : null;
      if (mh.mob.info.npc && !G.keyPlace) { /* don't punch people by accident: a click talks */ talkTo(mh.mob); G.breakCD = 0.5; G.mouseL = false; return; }
      if (!arena.canAct()) { G.mouseL = false; return; }
      powers.lastAbility = tool ? nameOf(held) : 'punch';
      const cm = combat.counter(), step = combat.combo(); // 1, 2, 3 = finisher that launches them
      powerCtx.hitMob(mh.mob, (pu.dmg + (tool ? tool.dmg - 1 : 0)) * cm * [1, 1, 1.15, 1.6][step], pu.knock * (cm > 1 ? 1.6 : 1) * (step === 3 ? 2.2 : 1), [p.pos.x, p.pos.y, p.pos.z]);
      if (strong || cm > 1 || step === 3) combat.hitstop(0.075); // only heavy blows freeze the world; jabs flow
      combat.impact(mh.mob, step); combat.attack(step, mh.mob); G.fpNext = step;
      if (tool && G.mode === 'survival' && G.inv.wear(tool.tool === 'sword' ? 1 : 2)) toolBroke(held);
      surv.exhaust(0.1);
      if (strong) { fx.ring(mh.mob.pos.x, mh.mob.pos.y + 0.5, mh.mob.pos.z, [1, 0.9, 0.6], 2, 0.3); shakeAmt = Math.max(shakeAmt, 0.2); }
      fx.burst(mh.mob.pos.x, mh.mob.pos.y + mh.mob.h * 0.6, mh.mob.pos.z, [1, 1, 1], 6, 2, { grav: 2, life: 0.3 });
      swing(); G.breakCD = step === 3 ? 0.5 : 0.3;
    }
    G.mining = null; crackMesh.visible = false;
  } else if ((G.mouseL || wantHit) && locked && hit) {
    const smash = powers.punch().breakAll && BLOCKS[hit.id].hardness !== Infinity;
    if (G.mode === 'creative' || smash) {
      if (smash && G.breakCD <= 0) { fx.burst(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5, [1, 0.9, 0.6], 8, 3, { grav: 2, life: 0.3 }); shakeAmt = Math.max(shakeAmt, 0.08); }
      if (G.breakCD <= 0) { breakBlock(hit); swing(); G.breakCD = 0.25; }
      crackMesh.visible = false;
    } else {
      const key = hit.x + ',' + hit.y + ',' + hit.z;
      if (G.mining !== key) { G.mining = key; G.mineProg = 0; }
      const mi = surv.mineInfo(hit.id, heldItemId());
      if (mi.time !== Infinity) G.mineProg += dt / mi.time;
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
  const usingNow = (G.mouseR || G.keyPlace) && locked;
  const selNow = G.inv.selected(), selId = selNow ? selNow.id : 0;
  const onStation = hit && !mobFirst && (hit.id === B.CHEST || hit.id === B.CRAFTING_TABLE || hit.id === B.FURNACE || ALTARS[hit.id] || usable(hit.id));
  if (usingNow && G.mode === 'survival' && ITEMS[selId] && ITEMS[selId].kind === 'food' && !onStation && !(mobFirst && mh.mob.info.npc)) {
    if (surv.canEat(selId)) {
      G.eatT = (G.eatT || 0) + dt; G.eating = true;
      if (Math.random() < dt * 14) { const h = powerCtx.handPos(), c = new THREE.Color(ITEMS[selId].colors[0]); fx.burst(h.x, h.y + 0.1, h.z, [c.r, c.g, c.b], 2, 1.6, { glow: false, grav: 12, life: 0.4 }); }
      G.eatSndT = (G.eatSndT || 0) - dt; if (G.eatSndT <= 0) { G.eatSndT = 0.22; sfx('eat'); }
      if (G.eatT >= 1.4) { surv.eat(selId); G.inv.consumeSelected(); G.eatT = 0; G.placeCD = 0.35; sfx('eat_done'); }
    } else if (G.placeCD <= 0) { G.placeCD = 1; toast('You\'re not hungry'); }
    return;
  }
  G.eatT = 0; G.eating = false;
  if ((G.mouseR || G.keyPlace) && locked && G.placeCD <= 0) {
    G.placeCD = 0.25;
    const s = G.inv.selected(), id = s ? s.id : 0;
    if (mobFirst && mh.mob.info.npc) { talkTo(mh.mob); G.placeCD = 0.5; return; }
    if (powers.flashGrabUse && powers.flashGrabUse(mobFirst ? mh.mob : null)) { G.placeCD = 0.3; return; } // speedster: grab / throw in Flash Time
    if (id === IT.PORTAL_GUN) { pgun.fire(G.player.sneak); G.placeCD = 0.45; swing(); return; }
    if (hit && !mobFirst && hit.id === B.CRAFTING_TABLE) { openInventory(3); G.placeCD = 0.4; return; }
    if (hit && !mobFirst && hit.id === B.FURNACE) { openInventory(3, 'furnace'); G.placeCD = 0.4; return; }
    if (hit && !mobFirst && ITEMS[id] && ITEMS[id].tool === 'hoe' && (hit.id === B.GRASS || hit.id === B.DIRT || hit.id === B.DRY_GRASS || hit.id === B.LUSH_GRASS || hit.id === B.SWAMP_GRASS || hit.id === B.PATH) && !SOLID[G.world.getBlock(hit.x, hit.y + 1, hit.z)]) {
      powerCtx.setBlock(hit.x, hit.y + 1, hit.z, 0); powerCtx.setBlock(hit.x, hit.y, hit.z, B.FARMLAND); playSound('grass', 'dig'); swing();
      if (G.mode === 'survival' && G.inv.wear(1)) toolBroke(id); return;
    }
    if (hit && !mobFirst && id === IT.SEEDS) {
      if (hit.id === B.FARMLAND && hit.ny === 1 && !G.world.getBlock(hit.x, hit.y + 1, hit.z)) {
        powerCtx.setBlock(hit.x, hit.y + 1, hit.z, B.SPROUT); surv.plant(hit.x, hit.y + 1, hit.z); playSound('grass', 'place'); swing();
        if (G.mode === 'survival') G.inv.consumeSelected();
      } else toast('Plant seeds on farmland (use a hoe on grass or dirt)');
      return;
    }
    if (hit && !mobFirst && hit.id === B.CHEST) { openInventory(3, 'chest'); G.placeCD = 0.4; return; }
    if (hit && !mobFirst && usable(hit.id) && !(G.player.sneak && id && !isItem(id))) { useBlock(hit); swing(); G.placeCD = 0.3; return; }
    if (hit && !mobFirst && ALTARS[hit.id]) { useAltar(hit); G.placeCD = 0.8; return; }
    if (mobFirst && !mh.mob.isBoss) {
      const m = mh.mob;
      if (id === B.LEAVES && !m.info.humanoid && !m.info.hostile) { mobAct(m, 'feed'); if (G.mode === 'survival') G.inv.consumeSelected(); swing(); playSound('grass', 'dig'); return; }
      if (!id && m.type === 'sheep' && !m.sheared && !m.baby) { mobAct(m, 'shear'); swing(); return; }
      if (!id && m.info.ride && !m.baby && !m.rider) { mount(m); return; }
    }
    if (id === MASK_ID) { setMask(!G.mask); swing(); G.placeCD = 0.4; return; }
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
  if (G.mode !== 'survival' || G.state !== 'playing' || G.ko) return;
  const p = G.player; p.health = Math.max(0, p.health - Math.max(1, Math.round(n)));
  sfx('hurt');
  const h = $('hurt'); h.style.opacity = 1; setTimeout(() => (h.style.opacity = 0), 150);
  if (p.health <= 0) die();
}
function die() {
  // Knocked out: the last blow throws you limp (third person so you see it), you lie there, then the death screen.
  if (!G.ko && G.state === 'playing') {
    const h = G.lastHit && performance.now() - G.lastHit.t < 1500 ? G.lastHit : null;
    G.ko = { cam: G.camMode }; G.camMode = 1; G.mouseL = G.mouseR = false;
    combat.knockout(h && h.from, Math.max(8, h ? h.knock : 0));
    const k = $('koTag') || Object.assign(document.createElement('div'), { id: 'koTag' }); k.textContent = 'KNOCKED OUT'; k.className = 'ko show'; document.body.appendChild(k);
    setTimeout(() => { if (G.ko) die(); }, 2800);
    return;
  }
  if (G.ko) { G.camMode = G.ko.cam; G.ko = null; const k = $('koTag'); if (k) k.className = 'ko'; }
  reportEvent(`${settings.name || 'The player'} just died (${G.deathWhy || 'killed'}) and is respawning`, true);
  G.state = 'dead'; G.expectUnlock = true; document.exitPointerLock(); sfx('death');
  if (G.mode === 'survival') {
    const p = G.player;
    for (let i = 0; i < 36; i++) { const s = G.inv.slots[i]; if (s) mobs.dropItem(s.id, s.count, p.pos.x + (Math.random() - 0.5), p.pos.y + 1, p.pos.z + (Math.random() - 0.5), true); G.inv.slots[i] = null; }
    G.inv.touch();
  }
  const why = { drown: 'You ran out of air.', starve: 'You starved.', fall: 'You hit the ground too hard.' }[G.deathWhy] || 'You died!';
  const msg = document.querySelector('#scrDeath h2, #scrDeath h1'); if (msg) msg.textContent = why;
  G.deathWhy = null;
  showScreen('scrDeath');
}
function respawn() {
  const b = G.dim === 'earth' && G.bed, s = b ? { x: b.x + 0.5, y: b.y, z: b.z + 0.5 } : G.world.findSpawn(); const p = G.player;
  G.toBed = !!b; combat.wake();
  p.pos.set(s.x, s.y + 1, s.z); p.vel.set(0, 0, 0); p.health = 20; p.maxFallY = null; surv.reset();
  G.needSpawn = true; G.state = 'loading'; showScreen('scrLoading'); $('loadingText').textContent = 'Respawning…';
}

// ---------------- Input ----------------
const keys = new Set();
// PS5 / standard controllers (js/gamepad.js). On iPhone there is no mouse lock, so a controller in use counts as "locked".
const pad = new Pad({
  toast: m => toast(m),
  hasMouseLock: () => document.pointerLockElement === canvas,
  activated: () => { if (G.state === 'playing' && isNoScreen()) $('clickToPlay').classList.add('hidden'); },
  playing: () => G.state === 'playing' && isNoScreen() && !talk.open && !emotes.open && !agents.chatOpen,
  // the menu the pad drives: a villager conversation, else whichever screen is open (not the loading screen)
  menuRoot: () => talk.open ? $('talk') : emotes.open ? $('emoteWheel') : document.querySelector('.screen:not(.hidden):not(#scrLoading)'),
  closeInv: () => { closeInventory(false); $('clickToPlay').classList.add('hidden'); },
  paused: () => !$('scrPause').classList.contains('hidden'),
  pause: () => { if (document.pointerLockElement) { G.expectUnlock = true; document.exitPointerLock(); } openPause(); },
  resume: () => { showScreen(null); $('clickToPlay').classList.add('hidden'); },
  player: () => G.player, sens: () => settings.sens, invertY: () => settings.invertY,
  setBreak: v => { G.mouseL = v; if (v) G.breakCD = 0; },
  setPlace: v => { G.mouseR = v; if (v) G.placeCD = 0; },
  slot: d => selectSlot((G.inv.sel + (d > 0 ? 1 : 8)) % 9),
  inventory: () => { if (junk.tipText) junk.key(); else if (pirate.tipText) pirate.key(); else if (cityFlash.tipText) cityFlash.key(); else if (ufos.tipText) ufos.key(); else openInventory(); },
  transform: () => powers.transform(),
  camera: () => cycleCamera(),
  map: () => { minimap.big = !minimap.big; minimap.setSize(); minimap.center = null; },
  emotes: () => emotes.toggle(),
  abilityDown: s => powers.press(s), abilityUp: s => powers.release(s),
  dash: () => dashNow(),
  toggleFly: () => { if (G.mode === 'creative' || G.player.canFly) { G.player.flying = !G.player.flying; G.player.vel.y = 0; } },
});
const clampAxis = v => Math.max(-1, Math.min(1, v));
// Dash the way you're moving (forward if nothing's held); locked on, it's the rush; knocked down, it's a recovery.
function dashNow() { if (G.state !== 'playing') return; const i = withPad(readInput()); combat.dash(i.fwd, i.strafe); }
function withPad(inp) {
  for (const src of [pad, tc]) {
    if (!src.active) continue;
    const m = src.move;
    inp = { fwd: clampAxis(inp.fwd + m.fwd), strafe: clampAxis(inp.strafe + m.strafe), jump: inp.jump || m.jump, sneak: inp.sneak || m.sneak, sprint: inp.sprint || m.sprint };
  }
  return inp;
}
// Touch screens (js/touch.js): joystick, drag-to-look and thumb buttons; hidden while a controller is in use.
// Emotes (J). Arms to the sky outdoors calls a UFO down to beam you up.
const skyClear = () => { const p = G.player.pos, x = Math.floor(p.x), z = Math.floor(p.z); for (let y = Math.floor(p.y) + 2; y < Math.floor(p.y) + 40; y++) if (SOLID[G.world.getBlock(x, y, z)]) return false; return true; };
const emotes = new Emotes({
  playing: () => G.state === 'playing' && isNoScreen() && !talk.open,
  releasePointer: () => { if (document.pointerLockElement) { G.expectUnlock = true; document.exitPointerLock(); } },
  relock: () => { if (G.state === 'playing') lockPointer(); },
  toast, tone: (f, d, t, v) => playTone(f, d, t, v),
  canSummon: () => G.dim === 'earth' && !ufos.at && !ufos.beaming && skyClear(),
  summonWhyNot: () => G.dim !== 'earth' ? 'No UFOs answer out here... try it on Earth.' : ufos.at ? "You're already aboard!" : "They can't see you under a roof. Go outside!",
  summon: () => { if (!ufos.summon()) toast('...nothing answers. Try again in a moment.'); },
});

// Rick and Morty: each is run by its own Claude agent when a key is set (js/agents.js).
const agentsV = new THREE.Vector3();
function agentFx(x, y, z, kind) {
  if (kind === 'portal') try { pgun.blink(x, y, z); } catch { } // a real swirling portal opens (once the gun exists)
  const C = { sparks: [1, 0.9, 0.4], smoke: [0.55, 0.55, 0.55], portal: [0.35, 1, 0.45], boom: [1, 0.55, 0.2], lightning: [0.7, 0.85, 1], heal: [1, 0.4, 0.6] }[kind] || [1, 1, 1];
  if (kind === 'portal') for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2; fx.emit({ x: x + Math.cos(a) * 1.1, y: y + 1 + Math.sin(a) * 1.1, z, vx: -Math.cos(a) * 0.6, vy: -Math.sin(a) * 0.6, vz: 0, life: 0.9, color: C, grav: 0, drag: 0, glow: true }); }
  else if (kind === 'lightning') { for (let i = 0; i < 40; i++) fx.emit({ x: x + (Math.random() - 0.5) * 0.4, y: y + i * 0.35, z: z + (Math.random() - 0.5) * 0.4, vx: 0, vy: 0, vz: 0, life: 0.35, color: C, grav: 0, drag: 0, glow: true }); fx.flash = Math.max(fx.flash || 0, 0.4); }
  else fx.burst(x, y, z, C, kind === 'boom' ? 40 : 18, kind === 'boom' ? 7 : 3, { glow: kind !== 'smoke', grav: kind === 'smoke' ? -1 : 2, life: kind === 'smoke' ? 1.6 : 0.7 });
  if (kind === 'boom') { sfx('explosion', { at: [x, y, z], k: 0.7 }); powerCtx.shake(0.3); } else if (kind === 'lightning') sfx('thunder', { at: [x, y, z] }); else if (kind === 'portal') sfx('portal_open', { at: [x, y, z] }); else if (kind === 'heal') sfx('pw_heal', { at: [x, y, z] }); else sfx('zap', { at: [x, y, z], vol: 0.5 });
}
// Rick & Morty know the whole game: the Guide pages as plain text, real places in this world, and how to get there.
const guideText = topic => { const k = Object.keys(GUIDE).find(n => n.toLowerCase().includes(String(topic).toLowerCase())) || 'Journey'; const d = document.createElement('div'); d.innerHTML = GUIDE[k](); for (const td of d.querySelectorAll('td')) td.append(' '); for (const b of d.querySelectorAll('h3,p,tr,div')) b.append('\n'); return d.textContent.replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim(); };
function earthQuery() { if (G.dim === 'earth') return G.world; if (!G.earthQ || G.earthQ.seed !== G.seed >>> 0) G.earthQ = new World(G.seed, null, null, 'earth'); return G.earthQ; }
// Where a player is on Earth (or where they left it): the local player, or another player in multiplayer.
function earthOrigin(pid) { const r = pid && pid !== 'me' ? G.remotes.get(pid) : null; return r ? r.pos : G.dim === 'earth' ? G.player.pos : G.earthPos || { x: 8, z: 8 }; }
function earthSpot(kind, o = earthOrigin('me')) {
  const w = earthQuery();
  if (kind === 'spawn') return { x: 8, z: 8 };
  if (kind === 'home_village') return homeVillagePos(G.seed);
  if (kind === 'crash') return alienPos(G.seed, w);
  if (kind === 'citadel') return doomPos(G.seed);
  return journey.nearest(kind, o.x, o.z, 12, w);
}
function describeSpot(kind, pid = 'me') {
  const o = earthOrigin(pid), t = earthSpot(kind, o); if (!t) return null;
  const d = Math.hypot(t.x - o.x, t.z - o.z);
  const dir = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(((Math.atan2(t.x - o.x, -(t.z - o.z)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
  return `${kind.replace(/_/g, ' ')} at x ${t.x}, z ${t.z} on Earth: ${Math.round(d)} blocks ${dir} of ${G.dim === 'earth' ? 'the player' : 'where the player left Earth'}${G.dim === 'earth' ? '' : ' (the player is not on Earth now)'}. North is -z. They can also /tp ${t.x} 80 ${t.z} in Creative.`;
}
function travelTo(place) {
  // Within Earth it's a straight teleport; other worlds swap the world (in multiplayer too: each player can be in a different world).
  const land = (dim, x, z, msg) => {
    if (dim === 'earth' && G.dim === 'earth') { const p = G.player; p.pos.set(x + 0.5, 75, z + 0.5); p.vel.set(0, 0, 0); p.maxFallY = null; agentFx(p.pos.x, p.pos.y, p.pos.z, 'portal'); G.needSpawn = true; G.state = 'loading'; showScreen('scrLoading'); $('loadingText').textContent = msg; $('hud').classList.add('hidden'); return 'ok'; }
    return switchDim(dim, new THREE.Vector3(x + 0.5, 70, z + 0.5), { ground: true, msg }) ? 'ok' : 'error: the portal fizzled';
  };
  let r;
  if (place === 'earth') { if (G.dim === 'earth') return 'the player is already on Earth.'; returnEarth(); return 'the player is falling back to Earth where they left.'; }
  if (place === 'garage') {
    if (G.dim === 'rick') { G.player.pos.set(0.5, G.world.heightAt(0, 3) + 1.05, 3.5); G.player.vel.set(0, 0, 0); agentFx(0.5, G.player.pos.y, 3.5, 'portal'); return 'the player is back in the garage yard.'; }
    r = land('rick', 0, 3, 'Through the portal…');
  } else if (['moon', 'rubra', 'amora', 'glacia', 'verdant', 'ember', 'velorum', 'kessa', 'tumble', 'halo'].includes(place)) r = land(place, 0, 13, 'Through the portal…');
  else if (DIMS[place]) { r = land(place, 2, 11, 'Through the portal…'); if (r === 'ok') { setTimeout(() => toast(DIMS[place].hello), 1500); return `the player is going to ${DIMS[place].name}.`; } }
  else {
    const t = earthSpot(place); if (!t) return 'error: none of those found near the player in this world';
    // Land outside the place, on the side facing spawn (inside a fortress or temple is no fun).
    const back = { citadel: 60, henge: 14, hive: 16, temple: 14, tower: 8, dungeon: 6, library: 6, crash: 10, village: 0, home_village: 0, spawn: 0 }[place] || 0, len = Math.hypot(t.x, t.z) || 1;
    r = land('earth', Math.round(t.x - t.x / len * back), Math.round(t.z - t.z / len * back), 'Through the portal…');
    if (r === 'ok') return `the player is arriving at the ${EARTH_SPOT_NAMES[place] || place} (x ${t.x}, z ${t.z}).`;
  }
  if (r === 'ok') { setTimeout(() => toast('You stumble out of a green portal on ' + DIM_NAMES[place === 'garage' ? 'rick' : place] + '.'), 1500); return `the player is going to ${DIM_NAMES[place === 'garage' ? 'rick' : place]}.`; }
  return r;
}
const EARTH_SPOT_NAMES = { spawn: 'world spawn', home_village: 'village near spawn', village: 'nearest village', crash: 'alien crash site', henge: 'stone henge', hive: 'jungle hive', citadel: "edge of Doom's Citadel", temple: 'desert temple', tower: 'ruined tower', dungeon: 'buried dungeon', library: 'hidden library' };
// Put every changed block in a circle back the way the world first built it (altars, henges, temples, houses...).
function restoreArea(cx, cz, r) {
  const w = G.world; if (!w || !w.pristine) return 0; let n = 0;
  for (let gx = Math.floor((cx - r) / CS); gx <= Math.floor((cx + r) / CS); gx++) for (let gz = Math.floor((cz - r) / CS); gz <= Math.floor((cz + r) / CS); gz++) {
    const ed = w.edits.get(w.key(gx, gz)); if (!ed || !ed.size) continue;
    const orig = w.pristine(gx, gz), ch = w.chunks.get(w.key(gx, gz));
    for (const i of [...ed.keys()]) {
      const lx = i % CS, lz = Math.floor(i / CS) % CS, y = Math.floor(i / (CS * CS)), x = gx * CS + lx, z = gz * CS + lz;
      if ((x - cx) ** 2 + (z - cz) ** 2 > r * r) continue;
      if ((ch ? ch.data[i] : ed.get(i)) !== orig[i]) { w.setBlock(x, y, z, orig[i]); net.sendBlock(x, y, z, orig[i]); n++; }
    }
  }
  return n;
}
// Something happened to me that Rick and Morty should react to right away (the host runs them).
function reportEvent(text, urgent) { if (net.online && net.role !== 'host') net.sendCustom({ t: 'rmev', text, urgent: !!urgent }); else agents.gameEvent(text, urgent); }
// What a player looks like: a photo of them from the front, their skin texture blown up, and their gear.
function playerLook(pid) {
  const me = pid === 'me', r = me ? null : G.remotes.get(pid); if (!me && !r) return null;
  const pos = me ? G.player.pos : r.pos, yaw = me ? G.player.yaw : r.yaw || 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const photo = agentView({ x: pos.x + fx * 3.2, y: pos.y + 1.7, z: pos.z + fz * 3.2 }, { x: pos.x, y: pos.y + 1, z: pos.z });
  const sk = me ? mySkin.canvas : r.skinCanvas; let skin = null;
  if (sk) { try { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(sk, 0, 0, 256, 256 * sk.height / sk.width); skin = c.toDataURL('image/png').split(',')[1]; } catch { } }
  let text;
  if (me) { const held = G.inv.selected(), kit = KITS[settings.power]; text = `${settings.name || 'Player'}: hero powers ${kit && settings.power !== 'none' ? kit.name : 'none'}, holding ${held ? nameOf(held.id) : 'nothing'}${G.mask ? ", wearing Doom's Mask" : ''}${mySkin.dataURL ? ', custom skin' : ', default skin'}.`; }
  else text = `${r.name}${r.skinCanvas ? ', custom skin' : ', default skin'}.`;
  return { photo, skin, text };
}
function journeyStepDone(s, next) {
  const o = { title: s.title, next: next ? next.title : '' };
  if (net.online && net.role !== 'host') net.sendCustom({ t: 'jstep', ...o }); else agents.stepDone(settings.name || 'The player', 'me', o.title, o.next);
}
function playerInfoText(pid = 'me') {
  if (pid !== 'me') { const r = G.remotes.get(pid) || {}, st = JOURNEY_STEPS.find(q => q.id === r.jc); return `${r.name || 'That player'} plays on another computer (multiplayer): you can't see their inventory, so ask them. Journey: ${r.jd ?? '?'}/${JOURNEY_STEPS.length} done${st ? `, next goal "${st.title}"` : r.jd != null ? ', all done' : ''}.`; }
  const inv = new Map(); for (const sl of G.inv.slots) if (sl) inv.set(sl.id, (inv.get(sl.id) || 0) + sl.count);
  const held = G.inv.selected(), kit = KITS[settings.power], step = journey.current;
  return `Player's held item: ${held ? nameOf(held.id) : 'nothing'}. Hero powers: ${kit && settings.power !== 'none' ? kit.name : 'none'}. Journey: ${journey.done.size}/${JOURNEY_STEPS.length} done${step ? `, next goal "${step.title}"` : ', all done'}. Inventory: ${[...inv].slice(0, 16).map(([id, n]) => `${nameOf(id)} x${n}`).join(', ') || 'empty'}.`;
}
// What Rick and Morty do to a player: right here, or sent to that player's computer in multiplayer.
function agentDo(act, o) {
  if (act === 'give') { if (ITEMS[o.id] || BLOCKS[o.id]) giveOrDrop({ id: o.id, count: Math.max(1, Math.min(64, o.n | 0)) }); return 'ok'; }
  if (act === 'heal') { G.player.health = Math.min(20, (G.player.health ?? 20) + Math.min(20, +o.n || 0)); renderHearts(true); return 'ok'; }
  if (act === 'launch') { G.player.vel.y = Math.min(25, +o.v || 0); return 'ok'; }
  if (act === 'hurt') { hurtLocal(Math.max(1, Math.min(6, +o.n || 1)), Array.isArray(o.f) ? new THREE.Vector3(+o.f[0], +o.f[1], +o.f[2]) : null, Math.min(8, +o.k || 0)); return 'ok'; } // Rick or Morty hit you (someone asked them to)
  if (act === 'travel') return travelTo(String(o.place));
  if (act === 'journey') { // Rick or Morty did your current objective for you
    const s = journey.current; if (!s) return 'their Journey is already complete';
    if (o.id && s.id !== o.id) return `their current step is "${s.title}" now`;
    if (s.boss) { journey.bossDown(s.boss); const tr = { golem: 111, queen: 112, doom: 113 }[s.boss]; if (tr) giveOrDrop({ id: tr, count: 1 }); } else journey.complete(s.id);
    return `done: "${s.title}"`;
  }
  if (act === 'ride') return startRide(o);
  if (act === 'altar') { // Rick works an altar for you (wakes a boss / opens Doom's rift) exactly like you would
    const x = o.x | 0, y = o.y | 0, z = o.z | 0, id = G.world && G.world.getBlock(x, y, z);
    if (!ALTARS[id]) return 'no altar there'; useAltar({ id, x, y, z }); return 'ok';
  }
  if (act === 'rift') { if (G.dim !== 'earth' || !rift.earthRift()) return 'no rift open'; rift.enter(); return 'ok'; }
  if (act === 'prepdoom') { // what the throne wants in Survival: topped up so the fight can start
    if (G.mode !== 'survival') return 'ok';
    const got = []; const need = [[ITEM_DOOM_SHARD, 3, 'Doom Shards'], [111, 1, 'the Golem Heart'], [112, 1, "the Queen's Fang"]];
    for (const [id, n, name] of need) { const have = G.inv.count(id); if (have < n) { G.inv.add(id, n - have); got.push(name); } }
    return got.length ? 'gave them ' + got.join(', ') : 'ok';
  }
  if (act === 'goto' && Array.isArray(o.p)) { // Rick or Morty fetched you to a friend: into their world if needed, right next to them
    const v = new THREE.Vector3(+o.p[0], +o.p[1], +o.p[2]);
    if (o.dim && o.dim !== G.dim) return switchDim(o.dim, v, { ground: true, msg: 'Through the portal…' }) ? 'ok' : 'error: the portal fizzled';
    G.player.pos.copy(v); G.player.vel.set(0, 0, 0); G.player.maxFallY = null; agentFx(v.x, v.y, v.z, 'portal'); return 'ok';
  }
  if (act === 'note' && o.text) { toast(String(o.text).slice(0, 200)); return 'ok'; } // a line from Rick or Morty when they aren't in your world
  if (act === 'tp' && Array.isArray(o.p)) { G.player.pos.set(+o.p[0], +o.p[1], +o.p[2]); G.player.vel.set(0, 0, 0); return 'ok'; } // Rick or Morty's run_commands
  return 'error: unknown';
}

// ---- Rick's ship as a taxi: Rick (or Morty) flies the player somewhere in it (junkship.js ride / autoDrive) ----
const RIDE_PLANETS = ['moon', 'rubra', 'amora', 'glacia', 'verdant', 'ember', 'velorum', 'kessa', 'tumble', 'halo'];
function rideTarget(place, o) {
  if (place === 'coords') return Number.isFinite(+o.x) && Number.isFinite(+o.z) ? { dim: G.dim === 'space' ? 'earth' : G.dim, x: +o.x, z: +o.z, name: `x ${Math.round(+o.x)}, z ${Math.round(+o.z)}` } : 'error: coords needs x and z';
  if (place === 'earth') { const e = G.dim === 'earth' ? G.player.pos : G.earthPos || { x: 8, z: 8 }; return { dim: 'earth', x: e.x, z: e.z, name: 'Earth' }; }
  if (place === 'garage') return { dim: 'rick', x: 10, z: 6, name: "Rick's garage on Junkhalo" };
  if (RIDE_PLANETS.includes(place)) return { dim: place, x: 0, z: 13, name: DIM_NAMES[place] || place };
  if (DIMS[place]) return { dim: place, x: 2, z: 11, name: DIMS[place].name };
  if (!(place in EARTH_SPOT_NAMES)) return 'error: unknown place';
  const t = earthSpot(place); if (!t) return 'error: none of those found near the player in this world';
  const back = { citadel: 60, henge: 14, hive: 16, temple: 14, tower: 8, dungeon: 6, library: 6, crash: 10 }[place] || 0, len = Math.hypot(t.x, t.z) || 1;
  return { dim: 'earth', x: Math.round(t.x - t.x / len * back), z: Math.round(t.z - t.z / len * back), name: `the ${EARTH_SPOT_NAMES[place] || place}` };
}
const RIDE_DONE = { rick: ['*burp* We\'re here. Out. And don\'t touch the dash on the way.', 'Destination reached. Tips are appreciated, kid. Tips are mandatory.', 'Here we are. You\'re welcome. Now get out of my car.'], morty: ['W-we made it! Oh geez, I didn\'t crash! Rick, did you see that?', 'Okay, we\'re here! That was... that was actually kinda fun.', 'Landed it! Don\'t tell Rick I scraped the fin.'] };
function startRide(o) {
  if (G.state !== 'playing') return 'error: the player is busy (loading or in a menu)';
  if (ufos.aboard || G.riding || cutscene.active) return 'error: the player is busy riding something else right now';
  const t = rideTarget(String(o.place), o); if (typeof t === 'string') return t;
  if (t.dim === G.dim && Math.hypot(t.x - G.player.pos.x, t.z - G.player.pos.z) < 8) return 'error: the player is already right there';
  const vid = o.vid === 'morty' ? 'morty' : 'rick', who = vid === 'morty' ? 'Morty' : 'Rick';
  junk.ride({ ...t, who, vid, done: () => { const l = RIDE_DONE[vid]; toast(`${who}: "${l[Math.floor(Math.random() * l.length)]}"`); } });
  toast(`${who} pulls up in the ship. "Get in!" — flying you to ${t.name}.`);
  return `flying the player to ${t.name}${t.dim !== G.dim ? ' (through a portal on the way)' : ''}.`;
}
// ---- Dimensions Rick and Morty make up (create_dimension): saved per world, shared with everyone in the game ----
const CDIMS = 'bh_custom_dims';
function customDims() { try { return JSON.parse(localStorage.getItem(CDIMS) || '{}')[G.seed >>> 0] || {}; } catch { return {}; } }
function customDimList() { return Object.entries(DIMS).filter(([, D]) => D.custom).map(([id, D]) => [id, D]); }
function loadCustomDims() { for (const [id, D] of Object.entries(DIMS)) if (D.custom) delete DIMS[id]; for (const [id, d] of Object.entries(customDims())) addCustomDim(id, d, false, false); }
function addCustomDim(id, d, save = true, share = true) {
  if (!registerDim(id, d)) return null; const D = DIMS[id];
  GRAVITY[id] = D.g; DIM_NAMES[id] = D.name; pgun.addDest(id, D.hello.slice(0, 60));
  if (save) try { const all = JSON.parse(localStorage.getItem(CDIMS) || '{}'), k = G.seed >>> 0; all[k] = { ...(all[k] || {}), [id]: D }; localStorage.setItem(CDIMS, JSON.stringify(all)); } catch { }
  if (share && net.online) net.sendCustom({ t: 'dimdef', id, d: D });
  return id;
}
function makeDim(d) {
  let id = dimId(d.name || ''); if (id.length < 2) return null;
  if (DIMS[id] && !DIMS[id].custom) id = id.slice(0, 13) + '2';
  return addCustomDim(id, d);
}
function dimByName(n) { const k = String(n).trim().toLowerCase(); if (DIMS[k] && DIMS[k].custom) return k; for (const [id, D] of Object.entries(DIMS)) if (D.custom && (D.name.toLowerCase() === k || dimId(D.name) === dimId(k))) return id; return null; }
const agentsFx = (x, y, z, k) => { agentFx(x, y, z, k); if (net.online) net.sendCustom({ t: 'rmfx', a: [+x.toFixed(2), +y.toFixed(2), +z.toFixed(2)], k }); };
const agents = new Agents({
  findMob: id => { for (const m of mobs.mobs.values()) if (m.vid === id && m.deadT < 0 && !m.local && !m.leaving) return m; return null; },
  // Arriving and leaving through a real portal they step in and out of (timing keyframed in Blender).
  portalIn: (m, toward) => {
    if (m.rm && !m.errand && G.state === 'playing' && G.player.pos.distanceTo(m.pos) < 48) { const q = arrivalSpot(m); if (q) { m.pos.set(q.x + 0.5, q.y, q.z + 0.5); toward = null; } } // somewhere you'll see them come through
    const v = pgun.portalIn(m, toward); if (!v && net.online) net.sendCustom({ t: 'rmfx', a: [+m.pos.x.toFixed(2), +m.pos.y.toFixed(2), +m.pos.z.toFixed(2)], k: 'portal' });
  },
  mobById: n => mobs.mobs.get(n) || null,
  alive: m => m.deadT < 0 && mobs.mobs.get(m.id) === m,
  player: () => G.player, playerName: () => settings.name || 'Player', mode: () => G.mode,
  onPlanet: () => G.dim === 'rick', playerHere: () => G.state === 'playing', paused: () => G.state !== 'playing',
  dim: () => G.dim, dimName: () => DIM_NAMES[G.dim] || G.dim, maxY: () => H - 2,
  removeMob: m => {
    if (m.rm && m.root && m.root.visible && !m.leaving) { if (net.online) net.sendCustom({ t: 'rmfx', a: [+m.pos.x.toFixed(2), +m.pos.y.toFixed(2), +m.pos.z.toFixed(2)], k: 'portal' }); pgun.portalOut(m, () => { if (mobs.mobs.get(m.id) === m) mobs.remove(m); }); }
    else { agentFx(m.pos.x, m.pos.y, m.pos.z, 'portal'); mobs.remove(m); }
  },
  playerInfo: playerInfoText, guide: guideText, findPlace: describeSpot, travel: travelTo,
  makeDim: d => makeDim(d), dimByName: n => dimByName(n), dimInfo: id => DIMS[id],
  view: (from, at, m) => agentView(from, at, m && m.root),
  restore: (x, z, r) => restoreArea(x, z, r),
  playerLook: pid => playerLook(pid),
  metRM: () => story.seen('intro') || !!localStorage.getItem('blockhaven_cine_rm_' + String(G.seed)), // introduced: the meeting scene, or their garage scene
  introduce: () => story.introduce(),
  spawnSoon: () => { mobs.spawnT = Math.min(mobs.spawnT || 0, 0.2); }, // a phone call: they show up right away
  // Doing quests for real: the player's current Journey step, where things are, the bosses, their own moves.
  questStep: pid => {
    const s = pid === 'me' ? journey.current : (() => { const r = G.remotes.get(pid); if (!r) return undefined; if (!r.jc) return r.jd >= JOURNEY_STEPS.length ? null : undefined; return JOURNEY_STEPS.find(q => q.id === r.jc); })();
    return s ? { id: s.id, title: s.title, where: s.where, boss: s.boss || '', hint: s.hint, guide: s.guide || '' } : s;
  },
  spotOf: (kind, pid) => earthSpot(kind, earthOrigin(pid || 'me')),
  playerDim: pid => (pid === 'me' ? G.dim : (G.remotes.get(pid) || {}).dim || G.dim),
  bossList: () => [...bosses.list.values()].filter(b => b.deadT < 0),
  hitBoss: (b, dmg, from) => bossAct(b, 'hit', { dmg, from: from ? [from.x, from.y, from.z] : null, knock: 2 }),
  summonBoss: (kind, x, y, z) => { if (bosses.authority) return bosses.summon(kind, x, y, z); net.sendCustom({ t: 'summon', kind, x, y, z }); return null; },
  beam: (a, b, col, w) => bosses.vis('beam', [a.x, a.y, a.z, b.x, b.y, b.z, col || [0.55, 1, 0.3], w || 0.18, 0.3]),
  boom: (x, y, z, col) => { bosses.vis('explode', [x, y, z, col || [0.55, 1, 0.3]]); },
  shake: a => powerCtx.shake(a),
  move: (m, n) => { if (!m) return; m.move = { n, t: 0 }; if (net.online) net.sendCustom({ t: 'rmmv', id: m.id, n }); },
  villagers: () => [...mobs.mobs.values()].filter(v => v.type === 'villager' && v.deadT < 0),
  npcName: v => { try { return talk.profile(v).name; } catch { return 'a villager'; } },
  floorAt: (x, z, fromY) => { for (let y = Math.floor(fromY); y > 1; y--) if (SOLID[G.world.getBlock(x, y - 1, z)] && !SOLID[G.world.getBlock(x, y, z)] && !SOLID[G.world.getBlock(x, y + 1, z)]) return y; return null; },
  findBlock: (id, cx, cz, r, y0, y1) => { let best = null, bd = 1e9; for (let x = cx - r; x <= cx + r; x++) for (let z = cz - r; z <= cz + r; z++) for (let y = y0 || 1; y <= (y1 || H - 2); y++) if (G.world.getBlock(x, y, z) === id) { const d = Math.hypot(x - cx, z - cz); if (d < bd) { bd = d; best = { x, y, z }; } } return best; },
  ALTAR: { golem: B.ALTAR_GOLEM, queen: B.ALTAR_QUEEN, doom: B.ALTAR_DOOM },
  online: () => net.online,
  online: () => net.online,
  players: () => {
    const out = G.state !== 'title' && G.world ? [{ id: 'me', name: settings.name || 'Player', pos: G.player.pos, health: G.player.health ?? 20, isPlayer: true }] : [];
    for (const r of G.remotes.values()) if (r.seen) out.push({ id: r.id, name: r.name, pos: r.pos, health: null, isPlayer: true });
    return out;
  },
  act: (pid, act, o) => (pid === 'me' ? agentDo(act, o) : (net.sendCustom({ t: 'rmdo', to: pid, act, o }), act === 'travel' ? 'the portal opened on their screen' : 'ok')),
  netSay: (id, text) => { if (net.online) net.sendCustom({ t: 'rmsay', id, text }); },
  netLog: (who, text) => { if (net.online) net.sendCustom({ t: 'rmlog', who, text }); },
  netSend: m => { if (net.online) net.sendCustom(m); },
  netTo: (id, m) => { if (net.online) net.sendTo(id, m); },
  isHost: () => net.role === 'host', isLead: () => !!G.lead && !!G.world && G.state !== 'title', myId: () => net.myId,
  everyone: () => { // every player online, in any world, newest join last
    const l = G.world && G.state !== 'title' ? [{ id: 'me', name: settings.name || 'Player', world: G.dim, pos: G.player.pos, joinedAt: 0 }] : [];
    for (const r of G.remotes.values()) l.push({ id: r.id, name: r.name, world: r.dim || null, pos: r.seen ? r.pos : null, joinedAt: r.joinedAt || 0 });
    return l;
  },
  worldOf: id => (id === 'me' ? G.dim : (G.remotes.get(id) || {}).dim || null),
  worldHasPlayers: w => G.dim === w || [...G.remotes.values()].some(r => r.dim === w),
  sendTalk: (text, to) => net.sendCustom({ t: 'rmtalk', text, to }),
  sendHurt: rm => net.sendCustom({ t: 'rmhurt', rm }),
  isAuthority: () => !net.online || net.role === 'host',
  creaturesNear: (pos, r) => [...mobs.mobs.values()].filter(m => !m.rm && m.deadT < 0 && m.pos.distanceTo(pos) < r).slice(0, 10),
  groundY: (x, z) => G.world.heightAt(Math.floor(x), Math.floor(z)),
  topBlock: (x, z) => { for (let y = H - 2; y > 0; y--) { const id = G.world.getBlock(x, y, z); if (id) return { y, id }; } return null; },
  getBlock: (x, y, z) => G.world.getBlock(x, y, z),
  setTime: t => { G.time = t; if (net.online) net.sendCustom({ t: 'rmtime', v: t }); },
  setBlock: (x, y, z, id) => { G.world.setBlock(x, y, z, id); net.sendBlock(x, y, z, id); },
  spawn: (kind, x, y, z) => mobs.spawn(kind, x, y, z),
  hurtMob: (m, dmg, from) => mobs.hurt(m, dmg, from, 5),
  give: (id, n) => giveOrDrop({ id, count: n }),
  heal: n => { G.player.health = Math.min(20, (G.player.health ?? 20) + n); renderHearts(true); },
  launch: v => { G.player.vel.y = v; },
  sendPlayer: d => {
    if (d === 'earth') return returnEarth();
    if (d === 'garage') { G.player.pos.set(0.5, G.world.heightAt(0, 3) + 1.05, 3.5); G.player.vel.set(0, 0, 0); agentFx(0.5, G.player.pos.y, 3.5, 'portal'); return; }
    if (switchDim(d, agentsV.set(0.5, 60, 13.5).clone(), { ground: true, msg: 'Through the portal…' })) setTimeout(() => toast('You stumble out of a green portal on ' + DIM_NAMES[d] + '.'), 1500);
  },
  portalFx: (x, y, z) => agentsFx(x, y, z, 'portal'), fxAt: agentsFx,
  say: (m, t) => say(m, t), toast, tone: (f, d, t, v) => playTone(f, d, t, v),
  releasePointer: () => { if (document.pointerLockElement) { G.expectUnlock = true; document.exitPointerLock(); } },
  relock: () => { if (G.state === 'playing') lockPointer(); },
});

const tc = new Touch({
  padActive: () => pad.active,
  playing: () => G.state === 'playing' && isNoScreen() && !talk.open && !emotes.open && !agents.chatOpen,
  player: () => G.player, sens: () => settings.sens, invertY: () => settings.invertY,
  setBreak: v => { G.mouseL = v; if (v) G.breakCD = 0; },
  setPlace: v => { G.mouseR = v; if (v) G.placeCD = 0; },
  tapUse: () => { G.mouseR = true; G.placeCD = 0; setTimeout(() => { G.mouseR = false; }, 140); },
  slot: i => { if (i >= 0 && i < 9) selectSlot(i); },
  abilityDown: s => (s === 4 && powers.kit.forms ? powers.transform() : powers.press(s)), abilityUp: s => powers.release(s),
  dash: () => dashNow(),
  toggleFly: () => { if (G.mode === 'creative' || G.player.canFly) { G.player.flying = !G.player.flying; G.player.vel.y = 0; } },
  canFly: () => G.mode === 'creative' || !!G.player.canFly,
  hasForms: () => !!(powers.kit && powers.kit.forms),
  pause: () => { if (document.pointerLockElement) { G.expectUnlock = true; document.exitPointerLock(); } openPause(); },
  inventory: () => openInventory(),
  chat: () => openChat(''),
  camera: () => cycleCamera(),
  map: () => { minimap.big = !minimap.big; minimap.setSize(); minimap.center = null; },
  emotes: () => emotes.toggle(),
  transform: () => powers.transform(),
  closeInv: () => { closeInventory(false); $('clickToPlay').classList.add('hidden'); },
  toast: m => toast(m),
  hideClickToPlay: () => { const c = $('clickToPlay'); if (!c.classList.contains('hidden')) c.classList.add('hidden'); },
});
if (!HTMLCanvasElement.prototype.requestPointerLock) { const t = document.querySelector('#clickToPlay b'), s = document.querySelector('#clickToPlay p'); if (t) t.textContent = '🎮 Press any button on your controller'; if (s) s.textContent = 'Options opens the menu'; }
let lastW = 0, lastSpace = 0, wheelAcc = 0; const lastTap = { k: null, t: 0 };
function lockPointer() {
  if (G.state !== 'playing') return;
  if (pad.active || tc.active) { $('clickToPlay').classList.add('hidden'); if (!canvas.requestPointerLock || tc.active && !matchMedia('(pointer: fine)').matches) return; }
  resumeAudio();
  // Ask for raw mouse input (no Windows pointer acceleration, and none of the sudden jumps accelerated
  // input gets in Chrome). Browsers that can't do raw input fall back to a normal lock.
  const fail = () => $('clickToPlay').classList.remove('hidden');
  const plain = () => { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(fail); } catch { fail(); } };
  try {
    const r = canvas.requestPointerLock({ unadjustedMovement: true });
    if (r && r.catch) r.catch(plain); else if (!r) plain();
  } catch { plain(); }
}
$('clickToPlay').addEventListener('click', () => { $('clickToPlay').classList.add('hidden'); lockPointer(); });
canvas.addEventListener('click', () => { if (G.state === 'playing' && !document.pointerLockElement && isNoScreen() && !talk.open && !agents.chatOpen) lockPointer(); });

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if (locked) { $('clickToPlay').classList.add('hidden'); showScreen(null); G.expectUnlock = false; return; }
  keys.clear(); G.mouseL = G.mouseR = false; G.keyPlace = false;
  if (G.expectUnlock) { G.expectUnlock = false; return; }
  if (G.state === 'playing' && isNoScreen()) openPause();
});
document.addEventListener('pointerlockerror', () => { if (G.state === 'playing') $('clickToPlay').classList.remove('hidden'); });

// Chromium browsers (Chrome, Brave, Edge) on Windows sometimes report bogus mouse jumps while the pointer is
// locked: right after it locks, after alt-tab, when the hidden cursor would hit the window edge, or one big
// summed-up move after a frame hitch. They can come two or three in a row. So every move is checked against
// how fast the mouse has really been moving lately: a little faster is fine (that's how a flick speeds up),
// a bit too fast gets clamped, and anything wildly out of line is thrown away. Nothing can whip the view around.
const mouseLook = { avgX: 0, avgY: 0, quietUntil: 0, last: 0 };
const mouseSettle = () => { mouseLook.quietUntil = performance.now() + 150; mouseLook.avgX = mouseLook.avgY = 0; };
document.addEventListener('pointerlockchange', mouseSettle);
window.addEventListener('focus', mouseSettle); window.addEventListener('blur', mouseSettle);
document.addEventListener('visibilitychange', mouseSettle);
function mouseAxis(v, key) {
  const a = mouseLook[key], lim = Math.max(70, a * 4); // what this axis can plausibly do in one event
  if (Math.abs(v) > lim * 3) return 0; // way out of line: a glitch, not a hand
  v = Math.max(-lim, Math.min(lim, v));
  mouseLook[key] = a + (Math.abs(v) - a) * 0.25;
  return v;
}
document.addEventListener('mousemove', e => {
  if (document.pointerLockElement !== canvas) return;
  const now = performance.now();
  if (now < mouseLook.quietUntil) return;
  if (now - mouseLook.last > 400) mouseLook.avgX = mouseLook.avgY = 0; // the mouse was resting
  mouseLook.last = now;
  const dx = mouseAxis(e.movementX || 0, 'avgX'), dy = mouseAxis(e.movementY || 0, 'avgY');
  const s = 0.0022 * settings.sens, p = G.player;
  p.yaw -= dx * s;
  p.pitch -= dy * s * (settings.invertY ? -1 : 1);
  p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch));
});
document.addEventListener('mousedown', e => {
  if (document.pointerLockElement !== canvas) return;
  // Chromebook-friendly: in Place mode (Z) or with Alt held, a normal click places/uses instead of breaking.
  // (In Place mode a click on or near an enemy still attacks.)
  if (e.button === 0) { if ((e.altKey || G.placeMode) && !(G.placeMode && !e.altKey && (combat.assist() || (powerCtx.mobRay(eyePos(tmpV), lookDir(dirV), 4.5) || {}).mob))) { G.mouseR = true; G.placeCD = 0; G.leftAsRight = true; } else { G.mouseL = true; G.clickQ = true; G.breakCD = 0; } }
  if (e.button === 2) { G.mouseR = true; G.placeCD = 0; }
  if (e.button === 1) { combat.toggle(); e.preventDefault(); } // middle click: lock on / let go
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
  if (talk.open) return;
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
    // Double-tap A / S / D to dodge that way (W while locked on rushes the target; otherwise double-tap W sprints).
    const dodgeDir = { w: [1, 0], s: [-1, 0], a: [0, -1], d: [0, 1], arrowup: [1, 0], arrowdown: [-1, 0], arrowleft: [0, -1], arrowright: [0, 1] }[k];
    // Double-tap W while locked on: rush straight at the target and hit it.
    if (dodgeDir && (k !== 'w' && k !== 'arrowup' || combat.target) && lastTap.k === k && now - lastTap.t < 260) { if (dodgeDir[0] > 0) combat.rush(); else combat.dodge(dodgeDir[0], dodgeDir[1]); lastTap.t = 0; lastW = 0; }
    else if (dodgeDir) { lastTap.k = k; lastTap.t = now; }
    if (k === 'w' && !combat.target) { if (now - lastW < 280) G.player.sprint = true; lastW = now; }
    if (k === 'tab') combat.cycle();
    if (k === 'shift') { G.shiftAt = now; G.shiftUsed = false; } else G.shiftUsed = true;
    if (k === 'alt') { e.preventDefault(); dashNow(); } // the dash key
    if (k === ' ' && combat.rag && combat.tech()) lastSpace = 0; // knocked down: tap jump to recover
    else if (k === ' ') { if ((G.mode === 'creative' || G.player.canFly) && now - lastSpace < 280) { G.player.flying = !G.player.flying; G.player.vel.y = 0; lastSpace = 0; } else lastSpace = now; }
    if (k >= '1' && k <= '9') { if (+k - 1 === G.inv.sel && !G.inv.bare) setBare(true); else selectSlot(+k - 1); } // same number again: put it away
    if (k === '0') setBare(!G.inv.bare);
    if (k === 'e') { openInventory(); e.preventDefault(); return; }
    if (k === 't' || k === '/') { openChat(k === '/' ? '/' : ''); e.preventDefault(); return; }
    if (k === 'v') cycleCamera();
    if (k === 'h' && !junk.key() && !pirate.key() && !cityFlash.key()) ufos.key();
    if (k === 'j') { emotes.toggle(); e.preventDefault(); return; }
    if (k === 'p') { agents.openChat(agents.chatTo || 'both', true); e.preventDefault(); return; } // phone Rick & Morty from anywhere
    if (k === 'b') doomBolt();
    if (k === 'l' && powers.id === 'surfer' && G.player.flying && G.player.canFly) { powers.surfLie = !powers.surfLie; toast(powers.surfLie ? '🏄 Lying down on the board (L to stand)' : '🏄 Back on your feet'); }
    if (k === 'q') { G.keyPlace = true; G.placeCD = 0; }
    const slot = ABIL_KEYS[k]; if (slot !== undefined) powers.press(slot);
    if (k === 'y') powers.transform();
    if (k === 'z') togglePlaceMode();
  }
  keys.add(k);
  if ([' ', 'tab'].includes(k)) e.preventDefault();
});
document.addEventListener('keyup', e => { const k = e.key.toLowerCase(); keys.delete(k); if (k === 'alt') e.preventDefault(); if (k === 'q') G.keyPlace = false;
  // Tap Shift (quick press, nothing else) for an instant dash; holding it still sneaks.
  if (k === 'shift' && G.state === 'playing' && performance.now() - (G.shiftAt || 0) < 200 && !G.shiftUsed) { const i = readInput(); combat.dash(i.fwd, i.strafe); } const slot = ABIL_KEYS[k]; if (slot !== undefined) powers.release(slot); });
const ABIL_KEYS = Object.fromEntries(KEYS.map((key, i) => [key.toLowerCase(), i]));
function togglePlaceMode() {
  G.placeMode = !G.placeMode; settings.placeMode = G.placeMode; saveSettings();
  G.mouseL = G.mouseR = false; renderModeTag();
  toast(G.placeMode ? 'Place mode: click to place blocks & use things (Z to switch back)' : 'Break mode: click to break & attack (Z to switch)');
  sfx('select', { pitch: G.placeMode ? 1.2 : 0.9 });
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

function setBare(on) { G.inv.bare = on; G.inv.touch(); const s = G.inv.selected(); showHeldName(on ? 'Empty hand' : s ? nameOf(s.id) : ''); }
function selectSlot(i) { G.inv.sel = i; G.inv.bare = false; G.inv.touch(); const s = G.inv.selected(); showHeldName(s ? nameOf(s.id) : ''); }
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
// Your copy of the game is older than the host's: worlds are built differently between versions, so planets and
// players don't line up ("glitchy"). One click reloads the newest game and joins the same room again.
function showUpdateBar() {
  if ($('updateBar') || !net.code) return;
  const d = document.createElement('div'); d.id = 'updateBar';
  d.style.cssText = 'position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:60;background:#2a1a08;color:#ffd27a;border:2px solid #ffb02e;border-radius:8px;padding:10px 14px;font:600 15px system-ui;display:flex;gap:12px;align-items:center;box-shadow:0 4px 18px rgba(0,0,0,.5)';
  d.innerHTML = '<span>The game was updated and your copy is older than the host’s, so worlds may look wrong.</span><button style="font:700 15px system-ui;padding:6px 12px;cursor:pointer">Update &amp; rejoin</button>';
  d.querySelector('button').onclick = () => { try { sessionStorage.setItem('bh_rejoin', net.code); } catch { } location.reload(); };
  document.body.appendChild(d);
  if (document.pointerLockElement) { G.expectUnlock = true; document.exitPointerLock(); }
}
function autoRejoin() {
  let code = null; try { code = sessionStorage.getItem('bh_rejoin'); sessionStorage.removeItem('bh_rejoin'); } catch { }
  if (!code) return;
  showScreen('scrJoin'); $('codeInput').value = code; $('btnJoin').onclick();
}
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
  $('s_gfx').value = settings.gfx === 'fancy' ? 'fancy' : 'shaders';
  showScreen('scrSettings');
}
const fmt = (k, v) => k === 'renderDist' ? v + ' chunks' : k === 'fov' ? v + '°' : k === 'volume' ? Math.round(v * 100) + '%' : (+v).toFixed(2);
for (const k of S_RANGE) $('s_' + k).addEventListener('input', e => { settings[k] = +e.target.value; $('v_' + k).textContent = fmt(k, settings[k]); applySettings(); });
for (const k of S_SELECT) $('s_' + k).addEventListener('change', e => { settings[k] = +e.target.value; applySettings(); });
for (const k of S_CHECK) $('s_' + k).addEventListener('change', e => { settings[k] = e.target.checked; applySettings(); });
$('s_gfx').addEventListener('change', e => { settings.gfx = e.target.value; gfxLowT = -20; applyGfx(); saveSettings(); });
$('btnSettingsDone').onclick = () => { saveSettings(); showScreen(returnTo); };
function applySettings() {
  if (G.world) G.world.renderDist = settings.renderDist;
  camera.fov = settings.fov; handCam.fov = 70;
  canvas.classList.toggle('pixelated', settings.pixelated);
  setVolume(settings.volume);
  resize();
  applyGfx();
}

// Skin screen
function openSkin() { $('skinModel').value = settings.skinModel; $('skinStatus').textContent = ''; refreshPowerUI(); showScreen('scrSkin'); heroSel.open(); }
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
  const abKey = powers.id + ':' + (powers.form || 0);
  abT -= dt; if (abT > 0 && abKit === abKey) return; abT = 0.1;
  const bar = $('abilityBar'), sl = powers.slots();
  if (abKit !== abKey) {
    abKit = abKey;
    const c = myColor().map(v => Math.round(v * 255));
    bar.innerHTML = sl.map((a, i) => `<div class="ab" data-i="${i}" title="${a.name}: ${a.desc}"><div class="cd"></div><span class="ic">${a.icon}</span><span class="k">${a.key}</span><span class="nm">${a.name}</span></div>`).join('');
    bar.style.setProperty('--pc', `rgb(${c})`);
  }
  sl.forEach((a, i) => {
    const el = bar.children[i]; if (!el) return;
    el.classList.toggle('on', !!a.on); el.classList.toggle('cool', a.cd > 0 && !a.on); el.classList.toggle('ready', !!a.ready);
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
  if (b.type === 'doom') $('bossName').textContent = 'DOOM' + (b.phase > 1 ? ' — ' + ['', '', 'ENRAGED', 'DESPERATE'][b.phase] : '') + (b.shielded ? ` — SHIELDED (${b.pylons} pylon${b.pylons > 1 ? 's' : ''})` : '');
}
// Biome name pops up when you walk into a new one.
function updateBiome(dt) {
  G.biomeT -= dt; if (G.biomeT > 0) return; G.biomeT = 0.6;
  const p = G.player, b = G.world.biomeAt(Math.floor(p.pos.x), Math.floor(p.pos.z));
  if (b === G.biome) return;
  const first = !G.biome; G.biome = b;
  const el = $('biomeTitle'); el.textContent = (BIOMES[b] && BIOMES[b].name) || DIM_NAMES[b] || b;
  el.classList.remove('show'); void el.offsetWidth; if (!first || true) el.classList.add('show');
}
$('powerSel').addEventListener('change', e => { settings.power = e.target.value; saveSettings(); powers.setPower(settings.power); refreshPowerUI(); });
// Bundled hero skins (skins/index.json), grouped by hero like folders: pick a hero, then the version you like.
// Character select (big 3D stage, hero info, hero grid): js/heroselect.js.
let HERO_GROUPS = [];
heroSel = new HeroSelect({
  current: () => ({ file: settings.heroSkin || null, canvas: mySkin.canvas, slim: mySkin.slim, kit: settings.power || 'none' }),
  skinColor,
  choose: async (g, v, skin) => {
    settings.heroSkin = v.file; settings.power = g.kit; saveSettings();
    powers.setPower(settings.power); setMySkin(skin.canvas, skin.slim, true); refreshPowerUI();
    $('skinStatus').textContent = `Now playing as ${g.hero} (${v.name}). Skin by its Skindex creator.`;
  },
});
(async () => {
  try { HERO_GROUPS = await (await fetch('skins/index.json')).json(); } catch { return; }
  heroSel.setGroups(HERO_GROUPS);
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
$('btnSkinReset').onclick = () => { localStorage.removeItem('bh_skin'); settings.heroSkin = null; saveSettings(); setMySkin(defaultSkinCanvas(), false, false); $('skinStatus').textContent = 'Default skin restored.'; };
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
    settings.heroSkin = null; saveSettings();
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
  const it = ITEMS[s.id], dur = s.dur !== undefined && it && s.dur < it.dur ? `<b class="dur" style="width:${Math.max(1, s.dur / it.dur * 100)}%;background:hsl(${s.dur / it.dur * 120},90%,45%)"></b>` : '';
  return `<div class="slot${sel ? ' sel' : ''}" title="${nameOf(s.id)}"><img src="${ICONS[s.id]}">${n}${dur}</div>`;
}
function renderHotbar() {
  hotVer = G.inv.version;
  $('hotbar').innerHTML = G.inv.slots.slice(0, 9).map((s, i) => slotHTML(s, i === G.inv.sel && !G.inv.bare)).join('');
  if (!$('scrInv').classList.contains('hidden')) renderInventory();
}
function renderHearts(force) {
  const p = G.player;
  if (!force && p.health === G.lastHealthShown) return;
  G.lastHealthShown = p.health;
  if (G.mode !== 'survival') { $('hearts').innerHTML = ''; return; }
  let h = '';
  for (let i = 0; i < 10; i++) { const v = p.health - i * 2; h += `<i style="background-image:url(${HEART[v >= 2 ? 2 : v >= 1 ? 1 : 0]});animation-delay:${-i * 0.09}s"></i>`; }
  const el = $('hearts'); el.innerHTML = h; el.classList.toggle('low', p.health <= 4);
  if (G.prevHealth !== undefined && p.health < G.prevHealth) { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
  G.prevHealth = p.health;
}
let heldT = 0;
function showHeldName(n) { const el = $('heldName'); el.textContent = n; el.style.opacity = n ? 1 : 0; heldT = 2; }
let toastT = null;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => (t.style.opacity = 0), 2600); }

// Chat
function addChat(name, text) {
  const d = document.createElement('div');
  if (name) d.textContent = `<${name}> ${text}`; else { d.textContent = text; d.className = 'sys'; }
  if (name) agents.overhear(name, String(text)); // Rick and Morty read the chat too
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
  if (text.startsWith('/')) return runCommand(text.slice(1).trim().split(/\s+/), text.slice(1).trim());
  addChat(settings.name, text); net.sendChat(text);
}
// Your build console: every command Rick and Morty build with works in chat too (/fill ~ ~ ~ ~5 ~3 ~5 brick hollow),
// several at once with ; between them. /bp builds a blueprint, /load runs a script file, /save keeps your last script.
const SCRIPT_CMDS = new Set(['setblock', 'fill', 'clear', 'replace', 'count', 'sphere', 'cylinder', 'line', 'pyramid', 'getblock', 'ground', 'give', 'summon', 'spawn', 'heal', 'launch', 'fx', 'repeat', 'origin']);
let lastScript = '';
function runScriptChat(text) {
  lastScript = text;
  agents.playerScript(text).then(r => { const L = String(r).split('\n'); addChat(null, L[0]); for (const l of L.slice(1, 7)) if (/ERROR/.test(l)) addChat(null, l); });
}
function runCommand(a, raw = a.join(' ')) {
  const p = G.player;
  if (SCRIPT_CMDS.has((a[0] || '').toLowerCase())) return runScriptChat(raw);
  switch (a[0]) {
    case 'bp': case 'blueprint': case 'build': {
      if (!a[1] || a[1] === 'list') { addChat(null, 'Blueprints: ' + blueprintNames().join(', ') + '. Use /bp name [block].'); break; }
      const d = lookDir(new THREE.Vector3()), x = Math.round(p.pos.x + d.x * 14), z = Math.round(p.pos.z + d.z * 14);
      agents.playerScript(null, { name: a[1], x, z, block: a[2] }).then(r => addChat(null, String(r).split('\n')[0])); break;
    }
    case 'run': runScriptChat(raw.replace(/^run\s+/, '')); break;
    case 'load': {
      const f = document.createElement('input'); f.type = 'file'; f.accept = '.txt,.mcfunction,text/plain';
      f.onchange = async () => { const file = f.files && f.files[0]; if (!file) return; if (file.size > 200000) { addChat(null, 'That file is too big.'); return; } runScriptChat(await file.text()); };
      f.click(); break;
    }
    case 'save': if (!lastScript) addChat(null, 'Run some build commands first, then /save name.'); else addChat(null, saveBlueprint(a[1], 'saved by ' + (settings.name || 'you'), lastScript.replace(/~/g, '@'))); break;
    case 'time': G.time = a[1] === 'night' ? 0.75 : a[1] === 'day' ? 0.3 : (+a[1] || 0) % 1; addChat(null, 'Time set.'); break;
    case 'gamemode': case 'gm': setMode(/^(s|survival|0)$/.test(a[1]) ? 'survival' : 'creative'); break;
    case 'tp': if (a.length >= 4) { p.pos.set(+a[1], +a[2], +a[3]); p.vel.set(0, 0, 0); addChat(null, 'Teleported.'); } break;
    case 'seed': addChat(null, 'Seed: ' + G.seed); break;
    case 'intro': localStorage.removeItem('blockhaven_cine_rm'); if (G.dim === 'rick') cutscene.play('rm'); else addChat(null, 'Rick & Morty\'s intro plays when you next land on Junkhalo.'); break;
    case 'pvp': arena.setRule(a[1] ? !/^(off|0|false)$/.test(a[1]) : !arena.enabled); break;
    case 'friend': case 'find': case 'warp': friends.goTo(); break;
    default: addChat(null, 'Build: /fill x1 y1 z1 x2 y2 z2 block [hollow], /setblock, /sphere x y z r block, /cylinder, /line, /pyramid, /replace, /clear (~ = you, ; between commands), /bp list, /bp castle [block], /load (script file), /save name. Other: /time day|night, /gamemode creative|survival, /tp x y z, /warp (to a friend, or press K), /seed, /pvp on|off');
  }
}

// Inventory screen
let cursorStack = null;
// ---------------- Inventory, crafting, furnace & the creative block index ----------------
const craftGrid = new Array(9).fill(null);
let gridW = 2, station = null, hoverId = 0, cTab = 'Building', bookOnlyCan = false;
G.furnaces = new Map(); G.chests = new Map(); G.bed = null;
const isTool = id => ITEMS[id] && ITEMS[id].kind === 'tool';
const newStack = (id, count, dur) => { const st = { id, count }; if (isTool(id)) st.dur = dur ?? ITEMS[id].dur; return st; };
function openInventory(n = 2, kind) {
  G.expectUnlock = true; document.exitPointerLock();
  gridW = n === 3 ? 3 : 2;
  station = kind === 'furnace' ? furnaceAtAim() : kind === 'chest' ? chestAtAim() : null;
  showScreen('scrInv'); renderInventory(); if (!station || !station.chest) sfx('inv_open');
  if (G.mode === 'creative') setTimeout(() => $('cSearch').focus({ preventScroll: true }), 30);
}
function furnaceAtAim() {
  const hit = G.world.raycast(eyePos(tmpV), lookDir(dirV), 6); if (!hit || hit.id !== B.FURNACE) return null;
  const k = hit.x + ',' + hit.y + ',' + hit.z;
  if (!G.furnaces.has(k)) G.furnaces.set(k, { in: null, fuel: null, out: null, burn: 0, burnMax: 1, prog: 0 });
  return { key: k, f: G.furnaces.get(k) };
}
function chestAtAim() {
  const hit = G.world.raycast(eyePos(tmpV), lookDir(dirV), 6); if (!hit || hit.id !== B.CHEST) return null;
  sfx('chest_open', { at: [hit.x + 0.5, hit.y + 0.5, hit.z + 0.5] });
  return { key: hit.x + ',' + hit.y + ',' + hit.z, chest: chestSlots(hit.x, hit.y, hit.z) };
}
function closeInventory(relock) {
  for (let i = 0; i < 9; i++) if (craftGrid[i]) { giveOrDrop(craftGrid[i]); craftGrid[i] = null; }
  if (cursorStack) { giveOrDrop(cursorStack); cursorStack = null; }
  $('cursorStack').classList.add('hidden');
  sfx(station && station.chest ? 'chest_close' : 'inv_close');
  showScreen(null);
  if (relock) lockPointer(); else $('clickToPlay').classList.remove('hidden');
}
function giveOrDrop(st) { const left = G.inv.add(st.id, st.count, st.dur); if (left) { const p = G.player; mobs.dropItem(st.id, left, p.pos.x, p.pos.y + 1.2, p.pos.z, true); } }

// ----- creative index -----
const CATS = {
  Building: id => !isItem(id) && [B.STONE, B.COBBLE, B.MOSSY_COBBLE, B.PLANKS, B.BRICK, B.GLASS, B.SANDSTONE, B.STONE_BRICK, B.CRACKED_BRICK, B.MOSSY_BRICK, B.CHISELED, B.OBSIDIAN, B.PATH, B.HAY, B.SNOW_BLOCK, B.PACKED_ICE, B.BEDROCK, B.DOOM_STEEL, B.DOOM_TRIM, B.FARMLAND, B.DOOR, B.TRAPDOOR, B.LADDER, B.GATE, B.BED, B.BED_BLUE].includes(id),
  Nature: id => !isItem(id) && ([B.GRASS, B.DIRT, B.SAND, B.GRAVEL, B.SNOW, B.ICE, B.CACTUS, B.PUMPKIN, B.MELON, B.RED_SAND, B.DRY_GRASS, B.LUSH_GRASS, B.SWAMP_GRASS, B.WATER, B.TERRA_ORANGE, B.TERRA_RED, B.TERRA_YELLOW, B.TERRA_WHITE, B.TERRA_BROWN].includes(id) || IS_LEAVES(id) || [B.LOG, B.BIRCH_LOG, B.SPRUCE_LOG, B.JUNGLE_LOG, B.ACACIA_LOG].includes(id) || (TYPE[id] === PLANT && id !== B.TORCH && id !== B.WEB)),
  'Ores & Gems': id => [B.COAL, B.IRON, B.GOLD_ORE, B.DIAMOND_ORE, B.GOLD_BLOCK, B.DIAMOND_BLOCK, IT.COAL, IT.IRON_INGOT, IT.GOLD_INGOT, IT.DIAMOND].includes(id),
  'Light & Deco': id => [B.GLOW, B.LANTERN, B.TORCH, B.BOOKSHELF, B.CHEST, B.CRAFTING_TABLE, B.FURNACE, B.WEB, B.WOOL_WHITE, B.WOOL_RED, B.WOOL_BLUE, B.WOOL_YELLOW, B.WOOL_GREEN, B.WOOL_BLACK].includes(id),
  Space: id => [B.MOON_ROCK, B.MOON_DUST, B.CRYSTAL, B.ALIEN_METAL, B.MARS_SAND, B.MARS_ROCK, IT.ROCKET_FUEL, IT.STAR_CHART, IT.SPACE_SNACK, IT.MOON_CHEESE].includes(id),
  Tools: id => isTool(id),
  Food: id => ITEMS[id] && ITEMS[id].kind === 'food',
  'Items & Eggs': id => isItem(id) && !isTool(id) && ITEMS[id].kind !== 'food',
};
const CAT_ICON = { Building: B.STONE_BRICK, Nature: B.GRASS, 'Ores & Gems': B.DIAMOND_ORE, 'Light & Deco': B.LANTERN, Space: B.MOON_ROCK, Tools: 144, Food: IT.BREAD, 'Items & Eggs': EGG };
function renderCreative() {
  $('cTabs').innerHTML = Object.keys(CATS).map(c => `<button class="ctab${c === cTab ? ' sel' : ''}" data-tab="${c}" title="${c}"><img src="${ICONS[CAT_ICON[c]]}"><span>${c}</span></button>`).join('');
  const q = $('cSearch').value.trim().toLowerCase();
  const list = PALETTE.filter(id => (q ? nameOf(id).toLowerCase().includes(q) : CATS[cTab](id)));
  $('invPalette').innerHTML = list.map(id => `<div class="slot" data-pal="${id}" title="${nameOf(id)}"><img src="${ICONS[id]}"></div>`).join('') || '<p class="muted">Nothing found.</p>';
  $('cInfo').textContent = q ? list.length + ' found' : 'Click: put in your selected hotbar slot · Shift-click: first empty slot · Hover + 1–9: put in that slot';
}

// ----- crafting helpers -----
function gridIds() { return craftGrid.slice(0, gridW * gridW).map(c => (c ? c.id : 0)); }
function currentRecipe() { if (station) return null; return matchRecipe(gridIds(), gridW); }
function haveCount(opts) { let n = 0; for (const id of opts) n += G.inv.count(id); for (let i = 0; i < gridW * gridW; i++) if (craftGrid[i] && opts.includes(craftGrid[i].id)) n += craftGrid[i].count; return n; }
function canMake(r) { return fitsGrid(r, gridW) && ingredients(r).every(([opts, n]) => haveCount(opts) >= n); }
function doCraft(r) {
  for (let i = 0; i < gridW * gridW; i++) { const c = craftGrid[i]; if (c) { c.count--; if (c.count <= 0) craftGrid[i] = null; } }
  sfx('craft');
}
function fillGridFor(r) {
  for (let i = 0; i < 9; i++) if (craftGrid[i]) { G.inv.add(craftGrid[i].id, craftGrid[i].count, craftGrid[i].dur); craftGrid[i] = null; }
  const take = opts => { for (const id of opts) if (G.inv.count(id) > 0) { G.inv.remove(id, 1); return id; } return 0; };
  if (r.shapeless) r.items.forEach((opts, i) => { const id = take(opts); if (id) craftGrid[i] = newStack(id, 1); });
  else for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) { const ch = r.rows[y][x] || ' '; if (ch === ' ') continue; const id = take(r.key[ch]); if (id) craftGrid[y * gridW + x] = newStack(id, 1); }
  G.inv.touch();
}

// ----- furnace -----
function tickFurnaces(dt) {
  for (const [k, f] of G.furnaces) {
    const out = f.in && SMELT.get(f.in.id);
    const canOut = out && (!f.out || (f.out.id === out && f.out.count < maxStack(out)));
    if (f.burn <= 0 && canOut && f.fuel) { const v = FUEL.get(f.fuel.id) || 0; if (v) { f.burn = f.burnMax = v * SMELT_TIME; f.fuel.count--; if (f.fuel.count <= 0) f.fuel = null; } }
    if (f.burn > 0) { f.burn -= dt; if (canOut) { f.prog += dt; if (f.prog >= SMELT_TIME) { f.prog = 0; f.in.count--; if (f.in.count <= 0) f.in = null; if (f.out) f.out.count++; else f.out = newStack(out, 1); if (station && station.key === k) renderInventory(); } } else f.prog = 0; }
    else f.prog = Math.max(0, f.prog - dt * 2);
    if (!f.in && !f.fuel && !f.out && f.burn <= 0) { const [x, y, z] = k.split(',').map(Number); if (G.world.getBlock(x, y, z) !== B.FURNACE) G.furnaces.delete(k); }
  }
  if (station && station.f && !$('scrInv').classList.contains('hidden')) {
    const f = station.f; $('fFlame').style.setProperty('--k', f.burn > 0 ? (f.burn / f.burnMax).toFixed(3) : 0); $('fArrow').style.setProperty('--k', (f.prog / SMELT_TIME).toFixed(3));
  }
}

// ----- rendering -----
function sHTML(st, key, extra = '') {
  if (!st) return `<div class="slot${extra}" data-k="${key}"></div>`;
  const n = st.count > 1 ? `<span class="n">${st.count}</span>` : '';
  const it = ITEMS[st.id], dur = st.dur !== undefined && it && st.dur < it.dur ? `<b class="dur" style="width:${Math.max(1, st.dur / it.dur * 100)}%;background:hsl(${st.dur / it.dur * 120},90%,45%)"></b>` : '';
  return `<div class="slot${extra}" data-k="${key}" title="${nameOf(st.id)}"><img src="${ICONS[st.id]}">${n}${dur}</div>`;
}
function renderInventory() {
  const inv = G.inv, creative = G.mode === 'creative' && !(station && station.chest);
  $('creativeBox').classList.toggle('hidden', !creative);
  $('survBox').classList.toggle('hidden', creative);
  $('invTitle').textContent = creative ? 'Block Index' : station ? (station.chest ? 'Chest' : 'Furnace') : gridW === 3 ? 'Crafting Table' : 'Inventory';
  if (creative) renderCreative();
  else {
    $('invMain').innerHTML = inv.slots.slice(9).map((st, i) => sHTML(st, 'inv:' + (i + 9))).join('');
    if (station && station.chest) {
      $('craftArea').innerHTML = `<div class="chestgrid" style="display:grid;grid-template-columns:repeat(9,auto);gap:2px;justify-content:center">${station.chest.map((st, i) => sHTML(st, 'ch:' + i)).join('')}</div>
        <p class="muted small">Shift-click moves a stack between the chest and your bag.</p>`;
    } else if (station) {
      const f = station.f;
      $('craftArea').innerHTML = `<div class="furnace"><div class="fcol">${sHTML(f.in, 'fin')}<div id="fFlame" class="flame"></div>${sHTML(f.fuel, 'ffuel')}</div><div id="fArrow" class="arrow prog">➜</div>${sHTML(f.out, 'fout', ' big')}</div>
        <p class="muted small">Top: what to smelt (ores, sand, raw meat, logs…) · Bottom: fuel (coal, wood)</p>`;
    } else {
      const r = currentRecipe();
      $('craftArea').innerHTML = `<div class="crafter"><div class="slots g${gridW}">${craftGrid.slice(0, gridW * gridW).map((st, i) => sHTML(st, 'grid:' + i)).join('')}</div><div class="arrow">➜</div>${sHTML(r ? newStack(r.out, r.n) : null, 'out', ' big' + (r ? ' ready' : ''))}</div>
        ${gridW === 2 ? '<p class="muted small">2×2 here. Use a <b>Crafting Table</b> for 3×3 recipes (tools, furnace…).</p>' : ''}`;
    }
    renderBook();
  }
  $('invHot').innerHTML = inv.slots.slice(0, 9).map((st, i) => sHTML(st, 'inv:' + i, i === inv.sel ? ' sel' : '')).join('');
  renderCursor();
}
function renderBook() {
  const q = ($('bookSearch').value || '').trim().toLowerCase();
  const list = RECIPES.filter(r => !q || nameOf(r.out).toLowerCase().includes(q) || (r.cat || '').toLowerCase().includes(q))
    .map(r => ({ r, can: canMake(r), fits: fitsGrid(r, gridW) }))
    .filter(e => !bookOnlyCan || e.can)
    .sort((x, y) => (y.can - x.can) || (y.fits - x.fits) || (x.r.i - y.r.i));
  const seen = new Set();
  $('bookList').innerHTML = list.filter(e => { const k = e.r.out + ':' + e.r.i; if (seen.has(k)) return false; seen.add(k); return true; }).map(e => {
    const ing = ingredients(e.r).map(([opts, n]) => `<span class="ing">${n > 1 ? n + '×' : ''}<img src="${ICONS[opts[0]]}" title="${nameOf(opts[0])}"></span>`).join('');
    return `<div class="book${e.can ? ' can' : ''}${e.fits ? '' : ' table'}" data-book="${RECIPES.indexOf(e.r)}" title="${e.fits ? (e.can ? 'Click to fill the grid' : 'Missing ingredients') : 'Needs a Crafting Table'}"><img class="o" src="${ICONS[e.r.out]}"><span class="nm">${nameOf(e.r.out)}${e.r.n > 1 ? ' ×' + e.r.n : ''}</span><span class="ings">${ing}</span></div>`;
  }).join('') || '<p class="muted small">No recipes.</p>';
}
function renderCursor() {
  const cs = $('cursorStack');
  cs.classList.toggle('hidden', !cursorStack);
  if (cursorStack) cs.innerHTML = `<img src="${ICONS[cursorStack.id]}">${cursorStack.count > 1 ? `<span class="n">${cursorStack.count}</span>` : ''}`;
}

// ----- slot access -----
function getSlot(k) {
  const [a, i] = k.split(':'); const f = station && station.f;
  if (a === 'inv') return G.inv.slots[+i]; if (a === 'grid') return craftGrid[+i]; if (a === 'ch') return station.chest[+i];
  if (a === 'fin') return f.in; if (a === 'ffuel') return f.fuel; if (a === 'fout') return f.out; return null;
}
function setSlot(k, st) {
  const [a, i] = k.split(':'); const f = station && station.f;
  if (st && st.count <= 0) st = null;
  if (a === 'inv') G.inv.slots[+i] = st; else if (a === 'grid') craftGrid[+i] = st; else if (a === 'ch') station.chest[+i] = st;
  else if (a === 'fin') f.in = st; else if (a === 'ffuel') f.fuel = st; else if (a === 'fout') f.out = st;
}
function quickMove(k) {
  const st = getSlot(k); if (!st) return;
  const [a, i] = k.split(':');
  if (a === 'inv' && station && station.chest) {
    const c = station.chest; let n = st.count;
    if (!isTool(st.id)) for (let j = 0; j < 27 && n; j++) { const t = c[j]; if (t && t.id === st.id && t.count < maxStack(st.id)) { const m = Math.min(n, maxStack(st.id) - t.count); t.count += m; n -= m; } }
    for (let j = 0; j < 27 && n; j++) if (!c[j]) { c[j] = newStack(st.id, n, st.dur); n = 0; }
    setSlot(k, n ? newStack(st.id, n, st.dur) : null); return;
  }
  if (a === 'inv' && station && station.f) {
    const target = SMELT.has(st.id) ? 'fin' : FUEL.has(st.id) ? 'ffuel' : null;
    if (target) { const t = getSlot(target); if (!t) { setSlot(target, st); setSlot(k, null); return; } if (t.id === st.id) { const m = Math.min(st.count, maxStack(st.id) - t.count); t.count += m; st.count -= m; setSlot(k, st.count ? st : null); return; } }
  }
  setSlot(k, null);
  if (a === 'inv') {
    // hotbar <-> main inventory
    const range = +i < 9 ? [9, 36] : [0, 9]; let n = st.count;
    if (!isTool(st.id)) for (let j = range[0]; j < range[1] && n; j++) { const t = G.inv.slots[j]; if (t && t.id === st.id && t.count < maxStack(st.id)) { const m = Math.min(n, maxStack(st.id) - t.count); t.count += m; n -= m; } }
    for (let j = range[0]; j < range[1] && n; j++) if (!G.inv.slots[j]) { G.inv.slots[j] = newStack(st.id, n, st.dur); n = 0; }
    if (n) setSlot(k, newStack(st.id, n, st.dur));
  } else giveOrDrop(st);
}
function takeOutput(shift) {
  const r = currentRecipe(); if (!r) return;
  if (shift) {
    let guard = 64;
    while (guard-- > 0) { const rr = currentRecipe(); if (!rr || rr.out !== r.out) break; if (G.inv.add(rr.out, rr.n)) break; doCraft(rr); }
    return;
  }
  if (cursorStack && (cursorStack.id !== r.out || isTool(r.out) || cursorStack.count + r.n > maxStack(r.out))) return;
  if (cursorStack) cursorStack.count += r.n; else cursorStack = newStack(r.out, r.n);
  doCraft(r);
}
function clickSlot(k, button, shift) {
  if (k === 'out') { takeOutput(shift); return; }
  if (shift) { quickMove(k); return; }
  const st = getSlot(k), readOnly = k === 'fout';
  if (button === 2) { // right click: split / drop one
    if (!cursorStack && st) { const half = Math.ceil(st.count / 2); cursorStack = newStack(st.id, half, st.dur); st.count -= half; setSlot(k, st.count ? st : null); }
    else if (cursorStack && !readOnly && (!st || (st.id === cursorStack.id && !isTool(st.id) && st.count < maxStack(st.id)))) {
      if (st) st.count++; else setSlot(k, newStack(cursorStack.id, 1, cursorStack.dur));
      cursorStack.count--; if (!cursorStack.count) cursorStack = null;
    }
    return;
  }
  if (!cursorStack) { if (st) { cursorStack = st; setSlot(k, null); } return; }
  if (readOnly) { if (st && st.id === cursorStack.id && !isTool(st.id)) { const m = Math.min(st.count, maxStack(st.id) - cursorStack.count); cursorStack.count += m; st.count -= m; setSlot(k, st.count ? st : null); } return; }
  if (st && st.id === cursorStack.id && !isTool(st.id)) { const m = Math.min(maxStack(st.id) - st.count, cursorStack.count); st.count += m; cursorStack.count -= m; if (!cursorStack.count) cursorStack = null; }
  else { setSlot(k, cursorStack); cursorStack = st || null; }
}
$('scrInv').addEventListener('contextmenu', e => e.preventDefault());
$('scrInv').addEventListener('mousedown', e => {
  const inv = G.inv;
  if (e.target.closest('.slot')) sfx('click');
  const tab = e.target.closest('[data-tab]');
  if (tab) { cTab = tab.dataset.tab; $('cSearch').value = ''; renderCreative(); sfx('select'); return; }
  const pal = e.target.closest('[data-pal]');
  if (pal) {
    const id = +pal.dataset.pal; let slot = inv.sel;
    if (e.shiftKey) { const j = inv.slots.slice(0, 9).findIndex(x => !x); if (j >= 0) slot = j; }
    inv.slots[slot] = newStack(id, isTool(id) ? 1 : maxStack(id)); inv.touch(); sfx('select'); renderInventory(); return;
  }
  const bk = e.target.closest('[data-book]');
  if (bk) {
    const r = RECIPES[+bk.dataset.book];
    if (!fitsGrid(r, gridW)) { toast('That one needs a Crafting Table (3×3)'); return; }
    if (!canMake(r)) { toast('Missing: ' + ingredients(r).filter(([o, n]) => haveCount(o) < n).map(([o, n]) => (n - haveCount(o)) + '× ' + nameOf(o[0])).join(', ')); return; }
    if (station) return;
    fillGridFor(r); if (e.shiftKey) takeOutput(true);
    sfx('select'); renderInventory(); return;
  }
  const sl = e.target.closest('[data-k]');
  if (!sl) return;
  if (G.mode === 'creative' && !(station && station.chest)) { const [a, i] = sl.dataset.k.split(':'); if (a === 'inv' && +i < 9) { if (e.button === 2 || e.shiftKey) inv.slots[+i] = null; else { inv.sel = +i; inv.bare = false; } inv.touch(); renderInventory(); } return; }
  clickSlot(sl.dataset.k, e.button, e.shiftKey);
  inv.touch(); renderInventory(); moveCursor(e);
});
$('scrInv').addEventListener('mouseover', e => { const p = e.target.closest('[data-pal]'); hoverId = p ? +p.dataset.pal : 0; if (p) $('cInfo').textContent = nameOf(hoverId); });
$('cSearch').addEventListener('input', () => renderCreative());
$('cSearch').addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape') { e.target.blur(); closeInventory(false); } });
$('bookSearch').addEventListener('input', () => renderBook());
$('bookSearch').addEventListener('keydown', e => e.stopPropagation());
$('bookCan').addEventListener('change', e => { bookOnlyCan = e.target.checked; renderBook(); });
// Hover an item in the index and press 1-9 to put it in that hotbar slot.
document.addEventListener('keydown', e => {
  if ($('scrInv').classList.contains('hidden') || G.mode !== 'creative' || !hoverId || document.activeElement === $('cSearch')) return;
  const n = +e.key; if (n >= 1 && n <= 9) { G.inv.slots[n - 1] = newStack(hoverId, isTool(hoverId) ? 1 : maxStack(hoverId)); G.inv.touch(); renderInventory(); sfx('select'); }
});
function moveCursor(e) { const cs = $('cursorStack'); cs.style.left = e.clientX - 20 + 'px'; cs.style.top = e.clientY - 20 + 'px'; }
document.addEventListener('mousemove', e => { if (cursorStack) moveCursor(e); });

// ---------------- Rendering helpers ----------------
// Dynamic resolution: when the GPU can't keep up, render fewer lines (down to 70%) instead of dropping frames.
let dynScale = 1, dynT = 0;
function dynResolution(dt) {
  if (!fpsShown || G.state !== 'playing') return;
  const cap = settings.fpsCap || 60;
  dynT += dt;
  if (dynT < 2) return;
  if (fpsShown < cap * 0.85 && dynScale > DYN_MIN) { dynScale = Math.max(DYN_MIN, dynScale - 0.1); dynT = 0; resize(); }
  else if (fpsShown >= cap - 2 && dynScale < 1 && dynT > 8) { dynScale = Math.min(1, dynScale + 0.1); dynT = 0; resize(); }
  else if (dynT > 8) dynT = 2;
}
let sizedW = 0, sizedH = 0;
function resize() {
  const ih = window.innerHeight, iw = window.innerWidth;
  sizedW = iw; sizedH = ih;
  const full = ih * DEV_PR, h = Math.round((settings.res ? Math.min(settings.res, full) : full) * dynScale);
  const w = Math.round(h * iw / ih);
  renderer.setSize(w, h, false);
  if (post) post.setSize(w, h);
  camera.aspect = handCam.aspect = iw / ih;
  camera.updateProjectionMatrix(); handCam.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
// Phones report the new size a moment after rotating (and when the browser bars slide away), so check again
// shortly after, and every frame catch any size change that slipped through. Otherwise part of the screen stays grey.
const resizeSoon = () => { resize(); setTimeout(resize, 120); setTimeout(resize, 500); };
window.addEventListener('orientationchange', resizeSoon);
if (window.visualViewport) visualViewport.addEventListener('resize', resizeSoon);
document.addEventListener('fullscreenchange', resizeSoon); document.addEventListener('webkitfullscreenchange', resizeSoon);
function checkSize() { if (innerWidth !== sizedW || innerHeight !== sizedH) resize(); }

const waterFog = new THREE.Color(), waterNight = new THREE.Color(0.01, 0.04, 0.08);
const skyDay = new THREE.Color(0.55, 0.76, 1.0), skyNight = new THREE.Color(0.05, 0.08, 0.17), skyWater = new THREE.Color(0.02, 0.36, 0.56);
const sunset = new THREE.Color(1.0, 0.52, 0.28);
const topDay = new THREE.Color(0.16, 0.4, 0.95), topNight = new THREE.Color(0.012, 0.025, 0.075), topDusk = new THREE.Color(0.25, 0.25, 0.55);
const sunWarm = new THREE.Color(1, 0.96, 0.86), sunDusk = new THREE.Color(1, 0.5, 0.22), moonCol = new THREE.Color(0.55, 0.65, 0.95);
const skyTop = new THREE.Color(), sunCol = new THREE.Color(), sunDirV = new THREE.Vector3();
let skyT = 0;
function updateSky(dt = 0) {
  if (G.dim !== 'earth') return spaceSky(dt);
  const a = G.time * Math.PI * 2, s = Math.sin(a);
  const day = Math.max(0, Math.min(1, s * 2.2 + 0.35));
  const col = skyNight.clone().lerp(skyDay, day);
  const dusk = Math.max(0, 1 - Math.abs(s) * 4) * 0.45;
  col.lerp(sunset, dusk);
  const p = G.player, under = p.headInWater;
  // Climb high enough and the sky starts turning black... (there's more up there).
  const alt = Math.max(0, Math.min(1, (p.pos.y - 92) / 45)); G.alt = alt;
  if (alt > 0) col.multiplyScalar(1 - alt * 0.92);
  // Underwater: clear blue-green water that darkens with depth and at night.
  const fogCol = under ? waterFog.copy(skyWater).lerp(waterNight, 1 - day).multiplyScalar(Math.max(0.35, 1 - Math.max(0, 28 - p.pos.y) * 0.03)) : col;
  mats.shared.uUnder.value = under ? 1 : 0;
  scene.background.copy(fogCol); scene.fog.color.copy(fogCol); mats.shared.uFogColor.value.copy(fogCol);
  mats.shared.uDay.value = day;
  skyT += dt * (G.timeScale || 1); // clouds and water drift on the world's clock
  skyTop.copy(topNight).lerp(topDay, day).lerp(topDusk, dusk * 0.8); if (alt > 0) skyTop.multiplyScalar(1 - alt);
  if (s > -0.05) sunCol.copy(sunWarm).lerp(sunDusk, Math.min(1, dusk * 2)); else sunCol.copy(moonCol);
  sunDirV.set(Math.cos(a), Math.sin(a), 0.25).normalize();
  const sh = mats.shared, wind = 0.75 + 0.45 * Math.sin(skyT * 0.07) + 0.2 * Math.sin(skyT * 0.31);
  sh.uTime.value = skyT; sh.uWind.value = wind; sh.uSkyTop.value.copy(skyTop); sh.uSunCol.value.copy(sunCol);
  sh.uCloudTex.value = sky.cloudSoft; sh.uCloudT.value = sky.t; sh.uCloudOn.value = under ? 0 : 1;   // cloud shadows track the sky's clouds
  sh.uSunDir.value.copy(s > -0.05 ? sunDirV : sunDirV.clone().negate());
  sky.setVisible(!under);
  if (!under) sky.update(dt, camera, { top: skyTop, horizon: col, sunDir: sunDirV, sunCol, day: day * (1 - alt), dusk: dusk * (1 - alt), biome: G.biome, underwater: under, wind,
    groundAt: (x, z) => { let y = Math.min(H - 1, Math.floor(p.pos.y) + 12); const ix = Math.floor(x), iz = Math.floor(z); while (y > 0 && !G.world.isSolid(ix, y, iz)) y--; return y + 1; } });
  if (beacon.visible) { beacon.material.opacity = 0.16 + 0.08 * Math.sin(skyT * 2) + (1 - day) * 0.12; beacon.rotation.y += dt * 0.3; }
  ambient.intensity = 0.7 + 1.5 * day; sunLight.intensity = 0.3 + 1.3 * day;
  const far = settings.renderDist * CS - 2;
  const fn = under ? 1 : far * 0.62, ff = under ? 34 : far;
  mats.shared.uFogNear.value = scene.fog.near = fn; mats.shared.uFogFar.value = scene.fog.far = ff;
  const nf = far + 120 + (alt > 0 ? 3000 : 0);
  if (camera.far !== nf || camera.near !== 0.05) { camera.far = nf; camera.near = 0.05; camera.updateProjectionMatrix(); }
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
    // Front view while locked on would put the fight behind the camera: frame it from behind instead.
    const sign = G.camMode === 1 || (G.camMode === 2 && combat.target) ? -1 : 1;
    let d = 0;
    while (d < 4) { const nx = tmpV.x + dirV.x * sign * (d + 0.3), ny = tmpV.y + dirV.y * sign * (d + 0.3), nz = tmpV.z + dirV.z * sign * (d + 0.3); if (G.world.isSolid(Math.floor(nx), Math.floor(ny), Math.floor(nz))) break; d += 0.1; }
    // Pull in at once when something's behind you, but ease back out (no popping in and out in fights).
    if (!(G.camD >= 0) || d < G.camD) G.camD = d; else G.camD += (d - G.camD) * 0.12;
    d = G.camD;
    camera.position.set(tmpV.x + dirV.x * sign * d, tmpV.y + dirV.y * sign * d, tmpV.z + dirV.z * sign * d);
    if (sign < 0 && powers.camLag && d > 2.5) camera.position.add(powers.camLag); // swinging: the camera trails with speed (spiderkit.js)
    if (sign < 0 && combat.shoulder > 0.01) { const sh = combat.shoulder * Math.min(1, d / 2); camera.position.x += Math.cos(p.yaw) * 0.85 * sh; camera.position.z -= Math.sin(p.yaw) * 0.85 * sh; camera.position.y += 0.3 * sh; }
    if (sign > 0) camera.rotation.set(-p.pitch, p.yaw + Math.PI, 0);
  }
  G.fovKick = Math.min(24, G.fovKick * 0.94);
  const fovT = Math.min(130, settings.fov * (p.sprint ? 1.12 : 1) + G.fovKick + (p.flying && p.sprint && p.flySpeed ? 8 : 0));
  if (Math.abs(camera.fov - fovT) > 0.1) { camera.fov += (fovT - camera.fov) * 0.25; camera.updateProjectionMatrix(); }
}

const handBob = { amt: 0, sx: 0, sy: 0, ly: null, lp: null, fall: 0, dip: 0, air: 0, t: 0 };
function updateHand(dt) {
  const p = G.player, s = G.inv.selected();
  const id = s ? s.id : 0;
  if (id !== heldId) {
    heldId = id;
    if (heldMesh) { handHolder.remove(heldMesh); if (heldMesh.userData.portalGun) { /* its own little model */ } else if (heldMesh.geometry !== eggHandGeo) heldMesh.geometry.dispose(); else heldMesh.material.dispose(); heldMesh = null; }
    if (id === IT.PORTAL_GUN) { heldMesh = pgun.handMesh(); heldMesh.position.set(0.03, 0.02, -0.08); handHolder.add(heldMesh); }
    else if (id && isItem(id)) { heldMesh = new THREE.Mesh(eggHandGeo, new THREE.MeshLambertMaterial({ color: ITEMS[id].colors[0], emissive: new THREE.Color(ITEMS[id].colors[1]).multiplyScalar(0.3) })); heldMesh.scale.setScalar(0.7); heldMesh.position.set(0.02, 0.06, -0.06); handHolder.add(heldMesh); }
    else if (id) { heldMesh = new THREE.Mesh(buildBlockGeometry(id), mats.opaque); heldMesh.scale.setScalar(0.32); heldMesh.position.set(0.02, 0.02, -0.06); heldMesh.rotation.set(0, Math.PI / 4, 0); handHolder.add(heldMesh); }
    fpArm.visible = !id;
  }
  // Show the arm (not the item) while using a power so the cast animation reads clearly. Eye powers
  // (heat vision, frost breath) leave your hands alone.
  const fc = powers.fpCast(), from = fc ? fc.from : null;
  const casting = (powers.castT > 0 && from !== 'eyes') || (from && from !== 'eyes');
  if (casting) { fpArm.visible = true; if (heldMesh) heldMesh.visible = false; } else { fpArm.visible = !id; if (heldMesh) heldMesh.visible = true; }
  G.fpSwing = Math.min(1, G.fpSwing + dt / 0.28);
  const t = G.fpSwing, sw = t < 1 ? t : 0;
  // Hand motion: bob eases in and out with speed, the hand lags behind view turns, dips on landing,
  // floats a little in the air and breathes when standing still.
  const hb = handBob, k6 = 1 - Math.exp(-Math.min(dt, 0.1) * 8), cl = (x, l) => Math.max(-l, Math.min(l, x));
  const want = settings.bob && p.onGround ? Math.min(1, p.speed / 4.3) : 0;
  hb.amt += (want - hb.amt) * k6;
  const amt = hb.amt, on = settings.bob ? 1 : 0, idt = 1 / Math.max(dt, 1e-3);
  const dyaw = Math.atan2(Math.sin(p.yaw - (hb.ly ?? p.yaw)), Math.cos(p.yaw - (hb.ly ?? p.yaw))), dpit = p.pitch - (hb.lp ?? p.pitch);
  hb.ly = p.yaw; hb.lp = p.pitch;
  hb.sx += (cl(dyaw * idt * 0.012, 0.07) * on - hb.sx) * Math.min(1, dt * 10);
  hb.sy += (cl(dpit * idt * 0.012, 0.06) * on - hb.sy) * Math.min(1, dt * 10);
  if (!p.onGround) hb.fall = Math.min(hb.fall, p.vel.y);
  else { if (hb.fall < -4) hb.dip = Math.min(0.11, -hb.fall * 0.006) * on; hb.fall = 0; }
  hb.dip *= Math.exp(-dt * 6);
  hb.air += ((p.onGround ? 0 : cl(-p.vel.y * 0.004, 0.035) * on) - hb.air) * k6;
  hb.t += dt;
  const bx = Math.sin(p.walkDist * Math.PI) * 0.025 * amt, by = -Math.abs(Math.cos(p.walkDist * Math.PI)) * 0.03 * amt;
  const bre = Math.sin(hb.t * 1.7) * 0.005 * (1 - amt) * on;
  // Combo punches each move differently on screen: 1 a straight jab, 2 a hook sweeping across, 3 an uppercut.
  const [sx, sy, sz, rx, ry, up] = FP_SWING[G.fpKind || 0];
  handHolder.position.set(0.52 + bx + hb.sx - Math.sin(Math.sqrt(sw) * Math.PI) * sx, -0.5 + by - hb.sy - hb.dip + hb.air + bre + Math.sin(Math.sqrt(sw) * Math.PI * 2) * sy + Math.sin(sw * Math.PI) * up, -0.72 - Math.sin(sw * Math.PI) * sz);
  handHolder.rotation.set(-Math.sin(sw * Math.PI) * rx + hb.sy * 0.8 + hb.dip * 1.2, -0.25 - Math.sin(Math.sqrt(sw) * Math.PI) * ry + hb.sx * 0.6, bx * 0.8 - hb.sx * 0.5);
  if (fpArm) armPose(dt, casting, from, fc);
  fpGlow(fc, dt);
}
// First-person arm: each kind of power has its own motion, and the arm eases between poses instead of snapping.
// Quick casts punch out and glide back; hand beams hold the palm out with a tremor; the chest beam pulls the
// arm down out of the way; shields come up across the view. The palm glows in the power's colour.
const armT = { p: new THREE.Vector3(0.12, -0.05, 0.25), r: new THREE.Vector3(1.25, 0.35, 0.15) };
let castPeak = 0, lastCastT = 0, palmGlow = null;
function lerp3(v, x, y, z, k) { v.x += (x - v.x) * k; v.y += (y - v.y) * k; v.z += (z - v.z) * k; }
function armPose(dt, casting, from, fc) {
  if (powers.castT > lastCastT + 0.02) castPeak = powers.castT;
  lastCastT = powers.castT;
  let px = 0.12, py = -0.05, pz = 0.25, rx = 1.25, ry = 0.35, rz = 0.15, glow = 0, k = Math.min(1, dt * 16);
  const t = performance.now() / 1000, jit = () => (Math.random() - 0.5) * 0.012;
  if (powers.rope) { fpArm.visible = true; if (heldMesh) heldMesh.visible = false; px = -0.05; py = 0.25; pz = 0.05; rx = 2.5; ry = 0.1; rz = 0.1; k = Math.min(1, dt * 22); }
  else if (from === 'hand') { px = -0.2 + jit(); py = 0.1 + jit() + Math.sin(t * 9) * 0.006; pz = 0.02; rx = 1.7; ry = 0.18; rz = 0.05; glow = 1; }
  else if (from === 'chest') { px = 0.3 + jit(); py = -0.75 + jit(); pz = 0.3; rx = 0.6; ry = 0.4; rz = 0.3; } // arm drops out of the way of the chest beam
  else if (from === 'block') { px = -0.26; py = -0.02 + Math.sin(t * 3) * 0.008; pz = 0.06; rx = 1.5; ry = -0.5; rz = -1.1; glow = 0.4; }
  else if (casting && castPeak > 0) {
    // Punch out fast, then glide back.
    const c = 1 - powers.castT / castPeak, f = c < 0.18 ? 1 - Math.pow(1 - c / 0.18, 2) : 1 - 0.75 * Math.pow((c - 0.18) / 0.82, 1.5);
    px = 0.12 - 0.26 * f; py = -0.05 + 0.08 * f; pz = 0.25 - 0.25 * f; rx = 1.25 + 0.4 * f; ry = 0.35 - 0.25 * f; rz = 0.15 - 0.15 * f; glow = f; k = Math.min(1, dt * 30);
  }
  lerp3(armT.p, px, py, pz, k); lerp3(armT.r, rx, ry, rz, k);
  fpArm.position.copy(armT.p); fpArm.rotation.set(armT.r.x, armT.r.y, armT.r.z);
  // Where the palm is (camera space): hand powers start there, and it glows.
  fpArm.updateMatrix(); handHolder.updateMatrix();
  fpPalm.set(-1, -11.5, 0).applyMatrix4(fpArm.matrix).applyMatrix4(handHolder.matrix); fpPalm.ok = fpArm.visible || casting;
  if (!palmGlow) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    palmGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending }));
    palmGlow.renderOrder = 10; handHolder.add(palmGlow); palmGlow.userData.a = 0;
  }
  const show = casting && fpArm.visible && powers.id !== 'none';
  palmGlow.userData.a += ((show ? glow : 0) - palmGlow.userData.a) * Math.min(1, dt * 14);
  const ga = palmGlow.userData.a; palmGlow.visible = ga > 0.02;
  if (palmGlow.visible) {
    palmGlow.position.set(-1, -11.5, 0).applyMatrix4(fpArm.matrix);
    const col = fc ? fc.col : myColor(); palmGlow.material.color.setRGB(col[0], col[1], col[2]);
    palmGlow.material.opacity = ga * (0.75 + Math.random() * 0.25); palmGlow.scale.setScalar(0.12 + 0.1 * ga + Math.sin(t * 20) * 0.01);
  }
}
// A soft glow at the edge of the screen while you hold a beam: red at the eyes for heat vision, frost for
// breath, from below for the chest beam, from the hand side for hand beams.
const powerGlow = document.createElement('div'); powerGlow.id = 'powerGlow';
powerGlow.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:5;opacity:0;mix-blend-mode:screen;';
document.body.appendChild(powerGlow);
let glowKey = '', glowA = 0;
function fpGlow(fc, dt) {
  const want = fc && fc.from !== 'block' ? 1 : 0;
  glowA += (want - glowA) * Math.min(1, dt * (want ? 10 : 6));
  if (fc && fc.from !== 'block') {
    const c = fc.col.map(v => Math.round(v * 255)).join(','), key = fc.from + c;
    if (key !== glowKey) {
      glowKey = key;
      powerGlow.style.background = fc.from === 'eyes' ? `radial-gradient(ellipse 75% 60% at 50% 50%, transparent 55%, rgba(${c},0.42) 100%), radial-gradient(ellipse 50% 22% at 50% 0%, rgba(${c},0.35), transparent)`
        : fc.from === 'chest' ? `radial-gradient(ellipse 45% 40% at 50% 112%, rgba(${c},0.6), transparent 70%), radial-gradient(ellipse 80% 70% at 50% 50%, transparent 60%, rgba(${c},0.22) 100%)`
        : `radial-gradient(ellipse 35% 35% at 78% 100%, rgba(${c},0.5), transparent 70%)`;
    }
  }
  const o = glowA < 0.01 ? 0 : glowA * (0.85 + Math.random() * 0.15);
  if (Math.abs(o - (+powerGlow.style.opacity || 0)) > 0.02 || o === 0) powerGlow.style.opacity = o.toFixed(2);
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
    if (r.dim && r.dim !== G.dim) continue; // in another world
    const before = r.pos.clone();
    // Aim slightly ahead along the last known velocity so fast heroes don't trail behind their real spot.
    const ahead = r.tv && r.lastT ? Math.min(0.12, (performance.now() - r.lastT) / 1000) : 0;
    const goal = ahead ? r.t.clone().addScaledVector(r.tv, ahead) : r.t;
    if (r.pos.distanceTo(goal) > 12) r.pos.copy(goal); else r.pos.lerp(goal, Math.min(1, dt * 14));
    const dx = r.pos.x - before.x, dz = r.pos.z - before.z;
    const sp = Math.hypot(dx, dz) / Math.max(dt, 1e-4);
    r.speed += (sp - r.speed) * Math.min(1, dt * 10);
    if (sp > 0.3) r.moveYaw = Math.atan2(-dx, -dz);
    r.model.root.position.copy(r.pos);
    r.model.animate(dt, { yaw: r.yaw, pitch: r.pitch, speed: r.speed, moveYaw: r.moveYaw, sneak: r.sneak, swinging: r.swingNow, pose: r.pose, prop: r.prop, mask: r.mask });
    r.swingNow = false;
    if (!r.trail) r.trail = new PowerTrail(scene, fx, afterImages, trailOpts);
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
  surv.update(dt, p, G.mode === 'survival' && G.state === 'playing', {
    damage: (n, why) => { G.deathWhy = why; damage(n); },
    heal: n => { if (p.health > 0 && p.health < 20) p.health = Math.min(20, p.health + n); },
  });
  if (G.state === 'playing') surv.growCrops(dt, G.world, (x, y, z, id) => powerCtx.setBlock(x, y, z, id));
  renderBars();
}
// Hunger drumsticks and air bubbles, right-aligned above the hotbar like the hearts.
let barsKey = '';
function renderBars() {
  const surviving = G.mode === 'survival';
  const showAir = surviving && (G.player.headInWater || surv.air < AIR_MAX);
  const key = [surviving, surv.food, surv.air, showAir, surv.food <= 6].join();
  if (key === barsKey) return; barsKey = key;
  $('statRow').classList.toggle('hidden', !surviving);
  $('invHint').textContent = surviving ? 'E  Inventory & Crafting' : 'E  Block Index';
  let f = '';
  for (let i = 0; i < 10; i++) { const v = surv.food - i * 2; f += `<i style="background-image:url(${v >= 2 ? HUD_ICONS.foodFull : v >= 1 ? HUD_ICONS.foodHalf : HUD_ICONS.foodEmpty})"></i>`; }
  $('hunger').innerHTML = f; $('hunger').classList.toggle('starving', surv.food <= 6);
  let a = '';
  if (showAir) for (let i = 0; i < AIR_MAX; i++) a += `<i style="background-image:url(${i < surv.air ? HUD_ICONS.bubble : i === surv.air ? HUD_ICONS.pop : 'none'})"></i>`;
  $('air').innerHTML = a;
}

// ---------------- Main loop ----------------
let last = performance.now(), lastFrame = 0, fpsAcc = 0, fpsN = 0, fpsShown = 0;
// Online, from a covered or minimized window the browser draws only ~1 frame a second, and the whole world you
// host (creatures, Rick and Morty, friends' requests) would crawl at a twentieth of real time. A worker timer keeps
// the game running at 20 ticks a second whenever the screen stops drawing; those ticks skip drawing (nobody sees it).
let rafAt = 0;
try {
  const tick = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'], { type: 'text/javascript' })));
  tick.onmessage = () => { const now = performance.now(); if (net.online && G.world && now - rafAt > 250) frame(now, true); };
} catch { }
function frame(now, bg) {
  if (!bg) {
    requestAnimationFrame(frame); rafAt = now;
    const cap = settings.fpsCap;
    if (cap && now - lastFrame < 1000 / cap - 2) return;
    lastFrame = now;
  }
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!bg) { fpsAcc += dt; fpsN++; }
  if (fpsAcc >= 0.5) { fpsShown = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0; dynResolution(0.5); }

  const w = G.world;
  if (!w) { renderer.setClearColor(0x1b2233); renderer.clear(); return; }
  const p = G.player;

  if (G.state === 'loading') {
    w.update(p.pos.x, p.pos.z, 30);
    if (w.readyAround(p.pos.x, p.pos.z)) finishLoading();
  } else {
    if (G.dim !== 'space') w.update(p.pos.x, p.pos.z, 5);
  }

  checkSize(); pad.update(dt); tc.update(dt); emotes.update(dt, G.player && (G.player.speed > 0.6 || !!G.player.flying && G.player.vel.lengthSq() > 1));
  if (G.state === 'playing' || G.state === 'dead') {
    G.time = (G.time + dt * (G.timeScale || 1) / 900) % 1;
    const active = G.state === 'playing' && (document.pointerLockElement === canvas || G.testInput || pad.active || tc.active);
    const input = arena.filterInput(active && !combat.helpless() && !cutscene.active ? (G.testKeys || withPad(readInput())) : { fwd: 0, strafe: 0, jump: false, sneak: false, sprint: false });
    arena.update(dt);
    if (G.state === 'playing') { junk.drive(dt, input); pirate.drive(dt, input); cityFlash.drive(dt, input); ufos.drive(dt, input); } // driving Rick's ship; walking around inside a UFO, or flying one
    const inSpace = G.dim === 'space'; // no ground in space: powers and combat still run, voyage.fly moves you
    if ((inSpace || w.isLoaded(p.pos.x, p.pos.z)) && G.state === 'playing') {
      if (G.mode !== 'creative' && !p.canFly && !inSpace) p.flying = false;
      if (G.mode === 'survival' && !surv.canSprint()) { input.sprint = false; p.sprint = false; }
      rocketThrust(dt, input); reentry(dt);
      const me = netFlashTick(G, dt, powers); // caught in a friend's Flash Time: you crawl too
      powers.update(dt * me, input);
      combat.update(dt * me);
      if (!inSpace && !ufos.aboard && !junk.aboard && !G.riding) smash.update(dt, input);
      if (!inSpace && !ufos.aboard && !junk.aboard && !pirate.aboard && !(G.riding && updateRiding(dt, input))) p.update(dt * me, w, input, G.mode === 'survival');
      // Falling out of the world (not in space: Junkhalo and Emberwake sit far below y 0 out there).
      if (!inSpace && p.pos.y < -40) { if (G.mode === 'survival') damage(100); else { p.pos.y = H; p.vel.set(0, 0, 0); } }
    }
    if (G.dim === 'space' && G.state === 'playing' && !ufos.aboard && !junk.aboard) spaceFly(dt, input);
    checkSpace(dt);
    pgun.update(dt);
    cutscene.update(dt);
    workshop.update(dt);
    talk.update(dt); updateBubbles(dt); chatter(dt); renderQuests(dt); journey.update(dt);
    updateInteraction(dt);
    updateSurvival(dt);
    tickFurnaces(dt);
    net.update(dt);
    updateRemotes(dt); friends.update(dt); minimap.update(dt);
    const dts = dt * (G.timeScale || 1) * combat.scale; // hit-stop and perfect-dodge slow motion slow the world, not you
    mobs.update(dts, camera.position); xenos.update(dts); pgun.lateUpdate(dts);
    agents.update(dts);
    bosses.update(dts); rift.update(dt); impact.update(dts); viltrumSky.update(dt);
    watchers.update(dt, camera, dayAmount() < 0.2 && G.state === 'playing' && G.dim === 'earth');
    nightLife.update(dts, camera, dayAmount(), G.state === 'playing' && G.dim === 'earth' && !G.player.headInWater);
    soundscape.update(dt);
    if (G.state === 'playing') { renderAbilities(dt); renderBossBar(); updateBiome(dt); }
    updateLead(dt);
    if (G.lead && net.online) { G.mobNetT = (G.mobNetT || 0) + dt; if (G.mobNetT > 0.12) { G.mobNetT = 0; leadSend({ t: 'mobs', l: mobs.snapshot() }); } }
    if (G.inv.version !== hotVer) renderHotbar();
    renderHearts(false);
    heldT -= dt; if (heldT <= 0) $('heldName').style.opacity = 0;
  }

  // Big blasts: each edited chunk is rebuilt once (spread over frames if there are many), and their debris
  // goes to friends in one message.
  G.world.flushRemesh(p.pos.x, p.pos.z);
  if (debrisOut.length) { if (net.online) net.sendCustom({ t: 'fx', k: 'vb', l: debrisOut.splice(0, 12) }); if (debrisOut.length > 24) debrisOut.length = 24; }
  updateCamera(); ufos.camera(camera, G.camMode, eyePos); junk.camera(camera, G.camMode, eyePos); pirate.camera(camera, G.camMode); cutscene.camera(camera); cityFlash.camera(camera);
  camera.rotation.z += combat.roll + (powers.camRoll || 0); combat.draw(dt); // camRoll: the web line's lean (spiderkit.js)
  updateSky(dt);
  spaceView.update(dt, camera, G.dim, { alt: G.dim === 'earth' ? G.alt || 0 : 0 });
  ufos.update(dt, camera, { alt: G.dim === 'earth' ? G.alt || 0 : 0, night: dayAmount() < 0.25 }); junk.update(dt); pirate.update(dt, camera.position); cityFlash.update(dt, camera.position); spider.update(dt, camera);
  updateSpaceHud();
  // Local model (visible in 3rd person, always animated so it's ready).
  localModel.root.visible = (G.camMode !== 0 || cutscene.active || !!(pirate.at && pirate.at.piloting) || cityFlash.showMe) && !cityFlash.hideMe;
  localModel.root.position.copy(p.pos);
  if (combat.dodging()) localModel.anim.bodyYaw = p.yaw; // dodges keep facing the way you look
  localModel.animate(dt, { yaw: p.yaw, pitch: p.pitch, speed: combat.dodging() ? 0 : p.speed, moveYaw: p.moveYaw, sneak: p.sneak, swinging: G.wantSwing, pose: G.riding || junk.aboard ? 'sit' : combat.pose() || emotes.pose() || powers.pose(p), prop: powers.prop(), mask: !!G.mask, stretch: powers.stretchState(), eyes: powers.eyes() });
  maskTick(dt);
  if (G.riding) localModel.anim.bodyYaw = G.riding.yaw + Math.PI;
  { const tk = G.state === 'playing' ? powers.trailKind(p) : null; // speedsters in space: the lightning sees your real space speed
    localTrail.update(dt, tk, p.pos, G.dim === 'space' && tk && tk.startsWith('speed') ? voyage.spd : p.speed, myColor(), localModel); }
  { const b = localModel.board; fpBoard.visible = !!b && !localModel.root.visible && G.state === 'playing';
    if (fpBoard.visible) { b.updateWorldMatrix(true, false); fpBoard.matrix.copy(b.matrixWorld); fpBoard.matrixWorldNeedsUpdate = true; } }
  afterImages.update(dt, camera);
  thudT -= dt;
  fx.worldScale = G.timeScale || 1; // Flash Time: particles and debris crawl with the world
  fx.update(dt * combat.scale); debris.update(dt * combat.scale * (G.timeScale || 1));
  powerCtx.remoteBeams.update(dt, camera.position);
  flash.style.opacity = Math.min(0.85, fx.flash);
  G.wantSwing = false;
  updateParticles(dt * (G.timeScale || 1));

  // Shake: a smooth rumble (layered sine waves), not random per-frame jumps that read as glitching; softer in
  // first person. Adds to the dodge camera roll instead of overwriting it.
  if (shakeAmt > 0.001) { const t = (G.shT = (G.shT || 0) + dt), a = shakeAmt * (G.camMode === 0 ? 0.14 : 0.2); camera.position.x += (Math.sin(t * 43) * 0.6 + Math.sin(t * 77 + 2) * 0.4) * a; camera.position.y += (Math.sin(t * 51 + 1) * 0.6 + Math.sin(t * 89) * 0.4) * a; camera.rotation.z += Math.sin(t * 37) * shakeAmt * 0.025; shakeAmt *= Math.pow(0.02, dt); }
  high.update(dt, camera);
  renderer.info.reset();
  if (bg) { /* not drawn */ } else if (post) {
    const sd = mats.shared.uSunDir.value, under = p.headInWater;
    const sunUp = Math.max(0, Math.min(1, sunDirV.y * 5));
    sunShadow.update(scene, p.pos, sunDirV, under ? 0 : sunUp);
    // God rays when the sun is on screen.
    const sp = camera.position.clone().addScaledVector(sunDirV, 200).project(camera);
    let rays = 0;
    if (sunUp > 0 && !under && sp.z < 1) { sunUV.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5); const off = Math.max(Math.abs(sp.x), Math.abs(sp.y)); rays = Math.max(0, 1 - Math.max(0, off - 0.6) / 1.2) * sunUp * 0.22; }
    raysTint.copy(mats.shared.uSunCol.value);
    post.render(scene, camera, sunUV, rays, raysTint);
    // Too slow? Drop back to plain graphics automatically.
    if (fpsShown && fpsShown < 24 && G.state === 'playing' && dynScale <= DYN_MIN + 0.01) { gfxLowT += dt; /* only once lower resolution alone couldn't keep it smooth */ if (gfxLowT > 6) { settings.gfx = 'fancy'; saveSettings(); applyGfx(); toast('Shaders turned off to keep the game smooth (Settings → Graphics)'); } } else gfxLowT = Math.max(0, gfxLowT - dt);
  } else renderer.render(scene, camera);
  if (bg) { /* not drawn */ } else if (G.camMode === 0 && G.state === 'playing' && !cutscene.active) {
    updateHand(dt);
    renderer.autoClear = false; renderer.clearDepth(); renderer.render(handScene, handCam); renderer.autoClear = true;
  } else fpGlow(null, dt);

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
window.__bh = { G, net, settings, scene, camera, renderer, combat, debris };
window.__bh.smash = smash;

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
  Journey: () => journey.guideHTML(),
  '📱 Touch': () => `<h3>Playing on a phone or tablet</h3><p>Turn your phone sideways. For full screen on iPhone, tap Share → Add to Home Screen and open the game from that icon.</p>
    <table class="padtable">
      <tr><td>Left thumb</td><td>A joystick appears wherever you touch the left side. Push it all the way forward to sprint.</td></tr>
      <tr><td>Right thumb</td><td>Drag to look around. <b>Tap</b> to place blocks and use doors, beds, chests or talk to villagers. <b>Touch and hold</b> to break blocks and attack.</td></tr>
      <tr><td>⤒ Jump</td><td>Jump and swim up. Double-tap to fly (Creative, or heroes who fly).</td></tr>
      <tr><td>⛏ Break · ✋ Use</td><td>Hold these too if you prefer buttons to taps.</td></tr>
      <tr><td>⇩ Sneak</td><td>Tap to sneak, tap again to stand. Flying: sneak goes down.</td></tr>
      <tr><td>Hotbar</td><td>Tap a slot to hold it. Hero ability tiles above it: tap (or hold) to use.</td></tr>
      <tr><td>Top row</td><td>⏸ Pause · 🎒 Inventory · 💬 Chat · 🎥 Camera · 🗺 Big map · 😀 Emotes · ⇪ Transform · 🕊 Fly</td></tr>
      <tr><td>Inventory</td><td>Tap to pick up and put down. Touch and hold a slot to split a stack. ✕ in the corner closes it.</td></tr>
    </table><p>Connect a PS5 controller any time and the touch buttons step aside.</p>`,
  '🎮 Controller': () => {
    const row = (b, t) => `<tr><td>${b}</td><td>${t}</td></tr>`;
    return `<h3>PS5 DualSense (and other controllers)</h3><p>Pair it in your phone's or computer's Bluetooth settings (hold PS + Create until the light flashes), then press any button. The key hints change to PlayStation buttons while you play with it.</p>
    <table class="padtable">${[
      [glyph('ls'), 'Move'], [glyph('rs'), 'Look around'], [glyph('L3'), 'Sprint (click the left stick)'], [glyph('R3'), 'Switch camera'],
      [glyph('x'), 'Jump · double-tap to fly'], [glyph('o'), 'Sneak / fly down'], [glyph('R2'), 'Break blocks, attack'], [glyph('L2'), 'Place blocks, use doors, beds, chests, talk'],
      [glyph('L1') + ' ' + glyph('R1'), 'Hotbar slot'], [glyph('tri'), 'Inventory & crafting'], [glyph('sq'), 'Transform (heroes with forms)'],
      [glyph('up') + glyph('right') + glyph('down') + glyph('left'), 'Hero abilities 1–4'], [glyph('opt'), 'Pause menu (touchpad click too)'], [glyph('create'), 'Big map (hold: emotes)'],
    ].map(([b, t]) => row(b, t)).join('')}</table>
    <h3>In menus</h3><table class="padtable">${[
      [glyph('up') + glyph('down') + ' / ' + glyph('ls'), 'Move the highlight'], [glyph('x'), 'Select · pick up / put down'], [glyph('sq'), 'Split a stack'],
      [glyph('o'), 'Back / close'], [glyph('L1') + ' ' + glyph('R1'), 'Switch tabs'], [glyph('rs'), 'Scroll'], [glyph('up') + ' ' + glyph('right'), 'Left/right changes sliders and choices'],
    ].map(([b, t]) => row(b, t)).join('')}</table>`;
  },
  Controls: () => `
    <h3>Moving</h3><p><b>WASD</b> move · <b>Space</b> jump / swim up · <b>Shift</b> sneak / fly down · <b>Double-tap W</b> or hold <b>R</b> to sprint · <b>Double-tap Space</b> to fly (Creative, or heroes who fly)</p>
    <h3>Combat</h3><p><b>Tab</b> or <b>middle click</b> locks on to the nearest enemy you're facing (Tab again switches target) · <b>Double-tap A / S / D</b> to dodge; you can't be hit mid-dodge · <b>Double-tap W while locked on</b> (or <b>tap Shift</b>) to rush straight at your target and land a heavy strike; not locked on, <b>Alt</b> or a tap of <b>Shift</b> is an instant dash (the <b>DASH</b> button on touch screens, a tap of ○ on a controller) · in the air your combo changes: every hero fights in their own style · punches chain into a <b>3-hit combo</b> whose finisher launches them · aim assist: click near an enemy and the punch finds it (touchpad taps work too) · dodge right as a hit lands for a <b>Perfect Dodge</b>: the world slows down and your next punch counters for double damage · light hits make you flinch, medium ones knock you back a step, only heavy blows (or a flurry) send you tumbling: tap <b>Space</b> or dash to recover · all of it works in space too</p>
    <h3>Breaking &amp; placing (Chromebook friendly)</h3>
    <p><b>Click</b> breaks blocks and attacks. To place blocks or use things (feed animals, open chests, ride horses, wake altars) you can:</p>
    <p>• press <b>Z</b> to switch to <b>Place mode</b>: now a normal one-finger click places. Press <b>Z</b> again to go back to Break mode (the corner shows which mode you're in), or</p>
    <p>• hold <b>Alt</b> and click, or</p>
    <p>• press or hold <b>Q</b> while aiming, or</p>
    <p>• two-finger click (right click), as before.</p>
    <h3>Hero powers</h3><p><b>F</b>, <b>G</b>, <b>C</b>, <b>X</b> use your hero's four abilities (shown above the hotbar). Some you tap, some you hold, some switch on and off. Anime heroes transform with <b>Y</b> (press again at the top form to power down).</p>
    <h3>Other</h3><p><b>Click</b> a villager to talk · <b>1–9</b> / scroll pick a slot · <b>E</b> inventory &amp; crafting (Survival) or block index (Creative) · <b>T</b> chat · <b>V</b> camera view · <b>P</b> phone Rick &amp; Morty (from anywhere: they portal in to you) · <b>J</b> emotes (🛸 <i>Beam me up</i> outdoors calls a UFO to take you aboard) · <b>Esc</b> menu</p>
    <p>Chat commands: <code>/time day</code> <code>/time night</code> <code>/gamemode creative|survival</code> <code>/tp x y z</code> <code>/seed</code></p>`,
  Heroes: () => {
    const byKit = {};
    for (const g of HERO_GROUPS) (byKit[g.kit] = byKit[g.kit] || []).push(g.hero);
    return '<p>Pick a hero in <b>Skin</b>: open their folder and click the version you like. Wearing a hero gives you their powers.</p>' +
      Object.entries(KITS).filter(([k]) => k !== 'none').map(([k, kit]) => `<div class="kit"><b>${kit.name}</b> <span class="who">${(byKit[k] || []).join(', ')}</span>
      ${kit.ab.map((n, i) => `<div class="ab-line"><b>${KEYS[i]}</b> ${ABILITIES[n].icon} ${ABILITIES[n].name}: ${ABILITIES[n].desc}</div>`).join('')}
      ${kit.forms ? `<div class="ab-line"><b>Y</b> ⇪ Transform: ${kit.forms.map(f => f.name).join(' → ')}</div>` : ''}
      ${kit.passive ? `<div class="ab-line">Passive: ${kit.passive}</div>` : ''}</div>`).join('');
  },
  World: () => `
    <h3>Biomes</h3><p>Plains, forests, birch woods, swamps, taiga, snowy taiga, desert, badlands, savanna and jungle. Each has its own trees, plants, animals and weather in the air.</p>
    <h3>Animals</h3><p>Animals graze, sleep at night, stick together in herds and run when you sprint at them or hurt one. Hold leaves and they'll follow you; feed two to make a baby. Right-click (or Place mode) a boar, yak or camel to ride it. Each animal drops its own meat: cook it in a furnace for a much better meal.</p>
    ${CREATURES.map(([n, where, what]) => `<div class="ab-line"><b>${n}</b> <span class="who">(${where})</span> ${what}</div>`).join('')}
    <h3>Treasure</h3><p>Chests hide in towers, desert temples, jungle hives, stone circles, buried dungeons and libraries. Click or right-click a chest to take its loot.</p>
    <h3>Night</h3><p>When the sun goes down... keep an eye on the tree line. It's probably nothing.</p>`,
  Survival: () => `
    <h3>Staying alive</h3><p>Hearts are your health, drumsticks your hunger. Sprinting and fighting make you hungry; a full belly heals you. Underwater, bubbles count down your air. Hold right-click (or Q) with food to eat.</p>
    <h3>Crafting</h3><p><b>E</b> opens your inventory with a 2×2 crafting grid. Place a <b>Crafting Table</b> (4 planks) and use it for the 3×3 grid. The recipe book on the right shows everything you can make: click a recipe to fill the grid. Shift-click the result to craft as many as you can.</p>
    <p>Start: logs → planks → sticks → wooden pickaxe → stone tools. Smelt ore, sand and raw meat in a <b>Furnace</b> (8 cobblestone) with coal or wood as fuel.</p>
    <h3>Tools</h3><p>Wooden picks can't mine iron, stone picks can't mine diamond. Tools wear out (watch the bar). Hoes turn grass into farmland: plant seeds and come back for wheat.</p>
    <h3>Night</h3><p>Shades drift out of the dark and Thornbacks charge (step aside and let them hit a wall). Villages are safe. Daylight sends Shades away.</p>
    <h3>Creative</h3><p>In Creative, <b>E</b> opens the block index: tabs, a search box, and every block and item. Click to grab, or hover and press 1–9 to put it in a hotbar slot.</p>`,
  People: () => `
    <h3>Villagers</h3><p>There's always a village a short walk from spawn. <b>Click</b> a villager to talk (number keys or click to pick what to say; Esc to leave). Everyone has a name, a personality and a job.</p>
    <p>Ask if they <b>need help</b> to get a side quest: fetch something, or deal with the night creatures. Active quests show in the top-left corner. Bring the goods back for a reward.</p>
    <p>Ask about <b>rumors</b>, too. Villagers notice a lot. Some of them have seen something green out past the hills...</p>`,
  Space: () => spaceGuideHTML(SPECIES),
  Bosses: () => `
    <h3>The Golem King</h3><p>Sleeps under an altar in the middle of a ring of standing stones. Wake the altar (Place mode / right-click). He slams the ground, throws boulders and charges through walls. Drops the <b>Golem Heart</b>.</p>
    <h3>The Hive Queen</h3><p>Her altar is deep in a web-choked jungle temple. She spits webs, pounces, and calls a brood of spiderlings. Drops the <b>Queen's Fang</b>.</p>
    <h3>DOOM</h3><p>Rules from a green-lit citadel far from spawn: follow the <b>green beam of light</b> in the sky. His throne only wakes for someone carrying <b>3 Doom Shards</b> (in Survival), found in treasure chests. He fires homing bolts, sweeps a beam, summons Doombots, teleports and calls down green lightning, and gets angrier as he weakens. Drops <b>Doom's Mask</b>: hold it and use it (right-click) to wear it. While you wear it you take 40% less damage from attacks, anything that hits you gets zapped by green lightning, and <b>B</b> fires a Doom Bolt. Use it again to take it off.</p>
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
let guideTab = 'Journey';
function renderGuide() {
  $('guideTabs').innerHTML = Object.keys(GUIDE).map(k => `<button class="${k === guideTab ? 'sel' : ''}" data-tab="${k}">${k}</button>`).join('');
  $('guideBody').innerHTML = GUIDE[guideTab](); $('guideBody').scrollTop = 0;
}
$('guideTabs').addEventListener('click', e => { const t = e.target.closest('[data-tab]'); if (t) { guideTab = t.dataset.tab; renderGuide(); } });

// ---------------- Villagers & other people ----------------
const PROFS = ['farmer', 'smith', 'librarian', 'cleric', 'shepherd', 'baker', 'fisher'];
function npcSpots(pl) {
  const out = [], seen = new Set();
  if (G.dim === 'earth') for (const p of pl) for (const st of structuresIn(G.world, p.x - 90, p.z - 90, p.x + 90, p.z + 90)) {
    if (st.type !== 'village' || seen.has(st.x + ',' + st.z)) continue; seen.add(st.x + ',' + st.z);
    villagePlan(G.world, st).houses.forEach((h, i) => {
      const r = hash3(h.x, 77, h.z, G.seed), hw = h.w >> 1, hd = h.d >> 1;
      const dx = h.x + h.fx * (hw + 2), dz = h.z + h.fz * (hd + 2);
      const civ = civOf(G.seed, st.x, st.z), sq = { x: st.x, z: st.z };
      out.push({ type: 'villager', vid: 'v:' + h.x + ',' + h.z, prof: PROFS[Math.floor(r * PROFS.length)], skin: Math.floor(hash3(h.x, 78, h.z, G.seed) * 5), civ, sq, x: dx, z: dz, home: { x: dx, z: dz } });
      if (hash3(h.x, 79, h.z, G.seed) < 0.35) out.push({ type: 'villager', vid: 'k:' + h.x + ',' + h.z, prof: 'kid', skin: Math.floor(r * 5), civ, sq, x: dx + 1, z: dz + 1, home: { x: st.x, z: st.z } });
    });
  }
  for (const sp of extraNpcSpots(pl)) out.push(sp);
  return out;
}
// Online, Rick and Morty's home-planet bodies only appear when they're actually at home (they may be out following someone).
const extraNpcSpots = pl => [...alienSpots(G.dim, G.world, pl).filter(sp => !agents.agents[sp.vid] || (agents.runs(sp.vid) && !agents.with(sp.vid))), ...agents.companionSpots(G.dim, pl)];
const itemMats = new Map(), itemQuad = new THREE.PlaneGeometry(0.42, 0.42);
function itemMesh(id) {
  let m = itemMats.get(id);
  if (!m) { const t = new THREE.TextureLoader().load(ICONS[id]); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; m = new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }); itemMats.set(id, m); }
  const mesh = new THREE.Mesh(itemQuad, m); mesh.userData.flat = true; return mesh;
}
// ---------------- Talking, speech bubbles & quests ----------------
const pick = a => a[Math.floor(Math.random() * a.length)];
function questSound(big) { sfx(big ? 'quest_big' : 'quest_done'); }
const baseCtx = {
  toast, questSound, nameOf, say: (m, t) => say(m, t),
  count: id => G.inv.count(id), take: (id, n) => G.inv.remove(id, n), give: (id, n) => giveOrDrop({ id, count: n }),
};
const alienCtx = {
  ...baseCtx, creative: () => G.mode !== 'survival', questDone: () => questSound(true),
  hearts: m => { for (let i = 0; i < 24; i++) fx.emit({ x: m.pos.x + (Math.random() - 0.5) * 1.4, y: m.pos.y + 0.6 + Math.random(), z: m.pos.z + (Math.random() - 0.5) * 1.4, vx: (Math.random() - 0.5) * 0.6, vy: 0.8 + Math.random(), vz: (Math.random() - 0.5) * 0.6, life: 1.6, color: [1, 0.3 + Math.random() * 0.3, 0.6], grav: 0, drag: 0, glow: true }); [523, 659, 784].forEach((f, i) => setTimeout(() => playTone(f, 0.25, 'sine', 0.04), i * 120)); },
  quest: (title, desc) => { const k = 'story:' + title; if (talk.state.quests[k]) return; talk.state.quests[k] = { state: 'active', title, desc, story: true, giver: 'Zorp' }; toast('New quest: ' + title); questSound(); },
  goHome: () => setTimeout(() => returnEarth(), 60),
};
const talk = new Talk({
  ...baseCtx, alienProfile: m => (m.ufoCrew ? ufos.profile(m) : alienProfile(m)), alienTree: (m, pr, T) => (m.ufoCrew ? ufos.tree(m, T, { ...alienCtx, flash: () => { fx.flash = Math.max(fx.flash, 0.5); playTone(1800, 0.05, 'square', 0.03); } }) : alienTree(m, pr, T, alienCtx)), alienPos: () => alienPos(G.seed, G.dim === 'earth' ? G.world : null),
  releasePointer: () => { if (document.pointerLockElement) { G.expectUnlock = true; document.exitPointerLock(); } },
  relock: () => { if (G.state === 'playing') lockPointer(); },
  blip: (m, small) => { // each speaker babbles in their own voice
    const al = m && m.type === 'alien', h = m ? (m.id || 0) % 7 : 0, rm = m && m.rm;
    const f = rm === 'rick' ? 135 : rm === 'morty' ? 280 : al ? 480 + h * 40 : m && m.kid ? 300 + h * 15 : 150 + h * 14;
    sfx('babble', { at: m && m.pos, f, n: small ? 1 : 3, fk: al && !rm ? 1.4 : m && m.kid ? 1.25 : 1, vol: small ? 0.55 : 0.9, gap: small ? 0.06 : 0.2 });
  },
  click: () => sfx('click'), playerPos: () => G.player.pos,
  playerInfo: () => { const id = heldItemId(), it = ITEMS[id]; return { held: id, heldName: id ? nameOf(id) : '', isFood: !!(it && it.kind === 'food'), hp: G.mode === 'survival' ? G.player.health : null, food: G.mode === 'survival' ? surv.food : null, night: dayAmount() < 0.3, high: high.level(), speed: G.player.speed || 0, flying: !!G.player.flying, wet: !!G.player.headInWater }; },
  getHigh: () => high.start(), highLevel: () => high.level(),
  nearby: (m, r) => [...mobs.mobs.values()].filter(n => n !== m && n.type === 'villager' && n.deadT < 0 && n.state !== 'sleep' && n.pos.distanceTo(m.pos) < r),
});
const high = new High({ canvas: () => renderer.domElement, fx: () => fx, look: () => lookDir(new THREE.Vector3()), toast, tone: (f, d, t, v) => playTone(f, d, t, v) });
const journey = new Journey({
  scene, world: () => G.world, dim: () => G.dim, pos: () => G.player.pos, look: () => lookDir(new THREE.Vector3()),
  playing: () => G.state === 'playing' && !!G.world, toast, sound: big => questSound(big), save: () => saveSoon(),
  alienPos: () => (G.dim === 'earth' ? alienPos(G.seed, G.world) : null),
  talkedToVillager: () => Object.keys(talk.state.met || {}).some(k => k.startsWith('v:') || k.startsWith('k:')),
  villagers: () => [...mobs.mobs.values()].filter(m => m.type === 'villager' && m.deadT < 0), npcName: m => talk.profile(m).name,
  stepDone: (s, next) => journeyStepDone(s, next),
});
// Friend finder: markers, beacons and H to warp to a friend.
const friends = new Friends({
  scene, camera, remotes: () => G.remotes, player: () => G.player, playing: () => G.state === 'playing' && !!G.world,
  blocked: () => arena.active && [...arena.recent.values()].some(t => t > performance.now() - 6000),
  teleport: q => { const p = G.player; fx.burst(p.pos.x, p.pos.y + 1, p.pos.z, [0.6, 0.9, 1], 30, 4, { grav: 0, life: 0.5 }); p.pos.set(q.x + 0.7, q.y + 0.05, q.z + 0.7); p.vel.set(0, 0, 0); p.maxFallY = null; fx.ring(p.pos.x, p.pos.y + 0.1, p.pos.z, [0.6, 0.9, 1], 3, 0.4); sfx('teleport'); },
});
window.__friends = friends;
const minimap = new Minimap({ world: () => G.world, player: () => G.player, remotes: () => G.remotes, playing: () => G.state === 'playing' && !!G.world, dim: () => G.dim, color: id => friends.color(id) });
window.__minimap = minimap;
// Roaming world bosses: real heroes who own a territory each (js/worldbosses.js).
const worldBosses = installWorldBosses(bosses, minimap, {
  toast: m => toast(m), player: () => (G.state === 'playing' ? G.player : null), hurt: (n, from, knock) => hurtLocal(n, from, knock),
  send: m => leadSend(m), hasDim: id => !!DIM_NAMES[id], goDim: (d, pos, o) => switchDim(d, pos, o), returnEarth: () => returnEarth(),
}); window.__bh.worldBosses = worldBosses;
const viltrumSky = installViltrum(scene, () => G.dim); // Viltrum's broken moon and its dead, drifting overhead (viltrum.js)
function talkTo(m) { if (talk.open || G.state !== 'playing') return; if (m.rm) { G.mouseL = G.mouseR = false; agents.openChat(m.rm); return; } G.mouseL = G.mouseR = false; talk.talk(m); }
function npcHurt(m) {
  if (m.rm) { agents.hurt(m); return; }
  if (m.pinky) say(m, pick(['OW! Not the pinky!', 'Violence?! On the island of LOVE?!', '*gasps* I will never link with YOU.', 'Rude! We were having a moment!']));
  else if (m.type === 'alien') say(m, pick(['ow. demon. rude.', 'whoa whoa whoa, chill', '*coughs* not cool, demon', 'violence is so not the word']));
  else { talk.bump(m, -2); say(m, talk.hurtLine(m)); }
}
const bubbles = [], tmpB = new THREE.Vector3();
// Where Rick or Morty comes through a portal: in front of you, a bit to the side, on open ground you can see.
function arrivalSpot(m) {
  if (G.state !== 'playing' || !G.world) return null;
  const P = G.player, look = Math.atan2(-Math.sin(P.yaw), -Math.cos(P.yaw)), side = m.rm === 'morty' ? 1 : -1, cam = camera.position, w = G.world;
  const free = (x, y, z) => { const id = w.getBlock(x, y, z); return !SOLID[id] && TYPE[id] !== LIQUID; };
  for (const [d, a] of [[6.5, 0.38], [5.5, 0.22], [8, 0.5], [4.5, 0.55], [6.5, -0.3], [4, 0.9], [3.5, 0]]) {
    const ang = look + a * side, x = Math.floor(P.pos.x + Math.sin(ang) * d), z = Math.floor(P.pos.z + Math.cos(ang) * d);
    let y = null; for (let yy = Math.floor(P.pos.y) + 3; yy >= Math.floor(P.pos.y) - 5; yy--) if (SOLID[w.getBlock(x, yy - 1, z)] && free(x, yy, z) && free(x, yy + 1, z) && free(x, yy + 2, z)) { y = yy; break; }
    if (y === null) continue;
    const tx = x + 0.5 - cam.x, ty = y + 1.2 - cam.y, tz = z + 0.5 - cam.z, L = Math.hypot(tx, ty, tz); let seen = true;
    for (let k = 0.6; k < L - 0.6; k += 0.4) if (SOLID[w.getBlock(Math.floor(cam.x + tx / L * k), Math.floor(cam.y + ty / L * k), Math.floor(cam.z + tz / L * k))]) { seen = false; break; }
    if (seen) return { x, y, z };
  }
  return null;
}
const rmTags = new Map(), RM_DOING = { think: '💭 thinking', build: '🔨 building', fight: '⚔ fighting', guide: '👉 leading the way', talk: '' };
function updateTags() {
  const live = new Set();
  if (G.state === 'playing' && !cutscene.active) for (const m of mobs.mobs.values()) {
    if (!m.rm || m.deadT >= 0 || !m.root || !m.root.visible) continue;
    const d = camera.position.distanceTo(m.pos); if (d > 48) continue;
    const v = tmpB.set(m.pos.x, m.pos.y + m.info.h + 0.28, m.pos.z).project(camera); if (v.z >= 1) continue;
    live.add(m.id);
    let t = rmTags.get(m.id);
    if (!t) { t = document.createElement('div'); t.className = 'rmtag ' + m.rm; t.innerHTML = `<b>${m.rm === 'rick' ? 'Rick' : 'Morty'}</b><i></i>`; $('bubbles').appendChild(t); rmTags.set(m.id, t); }
    const doing = m.arriving ? '🌀 portaling in' : RM_DOING[m.pose] || '';
    if (t.dataset.doing !== doing) { t.dataset.doing = doing; t.lastChild.textContent = doing; }
    t.style.left = ((v.x * 0.5 + 0.5) * innerWidth) + 'px'; t.style.top = ((-v.y * 0.5 + 0.5) * innerHeight) + 'px';
    t.style.opacity = d > 34 ? Math.max(0, (48 - d) / 14) : 1; t.style.transform = `translate(-50%, -100%) scale(${Math.max(0.7, Math.min(1, 9 / Math.max(d, 1)))})`;
  }
  for (const [id, t] of rmTags) if (!live.has(id)) { t.remove(); rmTags.delete(id); }
}
// Rick and Morty's eyes: a real picture of the world from a spot (their head, or a vantage point over a build),
// sent to Claude as an image. Rendered into a small offscreen target, so the player's screen never flickers.
const EYE_W = 640, EYE_H = 384, eyeRT = new THREE.WebGLRenderTarget(EYE_W, EYE_H), eyeCam = new THREE.PerspectiveCamera(75, EYE_W / EYE_H, 0.1, 300);
const eyeCan = document.createElement('canvas'); eyeCan.width = EYE_W; eyeCan.height = EYE_H; const eyeCtx = eyeCan.getContext('2d'), eyePx = new Uint8Array(EYE_W * EYE_H * 4);
// The world only gets drawn near this computer's player: build the ground around wherever an agent is looking.
function meshAround(x, z, R = 2) {
  const w = G.world; if (!w || !w.buildMesh) return; const cx = Math.floor(x / CS), cz = Math.floor(z / CS); let budget = 40;
  for (let dz = -R - 1; dz <= R + 1; dz++) for (let dx = -R - 1; dx <= R + 1; dx++) if (!w.chunks.has(w.key(cx + dx, cz + dz)) && budget-- > 0) w.generate(cx + dx, cz + dz);
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) { const ch = w.chunks.get(w.key(cx + dx, cz + dz)); if (ch && (!ch.mesh || ch.dirty) && w.canMesh(ch) && budget-- > 0) w.buildMesh(ch); }
}
function agentView(from, at, hide) {
  try {
    meshAround(at.x, at.z); if (Math.hypot(from.x - at.x, from.z - at.z) > 24) meshAround(from.x, from.z, 1);
    const lmv = localModel.root.visible; localModel.root.visible = G.state === 'playing'; // you're visible to them even in first person
    eyeCam.position.set(from.x, from.y, from.z); eyeCam.lookAt(at.x, at.y, at.z); eyeCam.updateMatrixWorld();
    const was = hide && hide.visible; if (hide) hide.visible = false;
    const prev = renderer.getRenderTarget(); renderer.setRenderTarget(eyeRT); renderer.clear(); renderer.render(scene, eyeCam); renderer.readRenderTargetPixels(eyeRT, 0, 0, EYE_W, EYE_H, eyePx); renderer.setRenderTarget(prev);
    if (hide) hide.visible = was; localModel.root.visible = lmv;
    const img = eyeCtx.createImageData(EYE_W, EYE_H), row = EYE_W * 4;
    for (let y = 0; y < EYE_H; y++) img.data.set(eyePx.subarray((EYE_H - 1 - y) * row, (EYE_H - y) * row), y * row); // GL rows run bottom-up
    eyeCtx.putImageData(img, 0, 0);
    return eyeCan.toDataURL('image/jpeg', 0.72).split(',')[1];
  } catch (e) { console.warn('agent view', e); return null; }
}
function say(m, text) {
  let b = bubbles.find(x => x.m === m);
  if (!b) { b = { m, el: document.createElement('div') }; b.el.className = 'bubble' + (m.rm ? ' ' + m.rm : ''); if (m.rm) b.el.dataset.who = m.rm === 'rick' ? 'Rick' : 'Morty'; $('bubbles').appendChild(b.el); bubbles.push(b); }
  b.el.textContent = text; b.t = 2.5 + text.length * 0.05;
}
function updateBubbles(dt) {
  updateTags();
  for (let i = bubbles.length - 1; i >= 0; i--) {
    const b = bubbles[i], m = b.m; b.t -= dt;
    if (b.t <= 0 || m.deadT >= 0 || (!mobs.mobs.has(m.id) && !m.ufoCrew) || (talk.open && talk.mob === m)) { b.el.remove(); bubbles.splice(i, 1); continue; }
    const v = tmpB.set(m.pos.x, m.pos.y + m.info.h * (m.kid ? 0.62 : 1) + (m.rm ? 0.85 : 0.45), m.pos.z).project(camera); // over Rick and Morty's name tags
    const vis = v.z < 1 && camera.position.distanceTo(m.pos) < 22;
    b.el.style.display = vis ? '' : 'none';
    if (vis) {
      // Keep the whole bubble on screen; the little tail still points at whoever is talking.
      const x = (v.x * 0.5 + 0.5) * innerWidth, y = (-v.y * 0.5 + 0.5) * innerHeight, w = b.el.offsetWidth, h = b.el.offsetHeight, pad = 8;
      const cx = Math.min(innerWidth - pad - w / 2, Math.max(pad + w / 2, x)), cy = Math.min(innerHeight - pad, Math.max(pad + h + 6, y));
      b.el.style.left = cx + 'px'; b.el.style.top = cy + 'px'; b.el.style.opacity = Math.min(1, b.t * 2);
      b.el.style.setProperty('--tx', Math.max(12 - w / 2, Math.min(w / 2 - 12, x - cx)) + 'px');
    }
  }
}
// People notice you and say things as you walk by.
let chatT = 1;
function chatter(dt) {
  chatT -= dt; if (chatT > 0 || G.state !== 'playing' || talk.open) return; chatT = 0.8;
  const p = G.player.pos; let best = null, bd = 1e9;
  for (const m of mobs.mobs.values()) if (m.info.npc && m.deadT < 0 && !m.rm) { const d = m.pos.distanceTo(p); if (d < bd) { bd = d; best = m; } }
  if (!best || bd > (best.type === 'alien' ? 11 : 6.5) || (best.chatCD || 0) > performance.now()) return;
  best.chatCD = performance.now() + (best.type === 'alien' ? 25000 : 14000 + Math.random() * 12000);
  say(best, best.vid === 'zorp' ? 'whats the word my demon' : talk.chatter(best));
  talk.ctx.blip(best);
}
let questT = 0, questKey = '';
function renderQuests(dt) {
  questT -= dt; if (questT > 0) return; questT = 0.4;
  const list = G.state === 'playing' ? talk.activeList() : [];
  const html = list.slice(0, 4).map(q => {
    let prog = '';
    if (q.story) prog = q.desc;
    else { const have = q.item ? G.inv.count(q.item) : q.have || 0; prog = `${Math.min(have, q.n)}/${q.n} ${q.item ? nameOf(q.item) : q.kill === 'shade' ? 'Shades' : 'Thornbacks'}${have >= q.n ? ' ✓ return to ' + q.giver : ''}`; }
    return `<div><b>${q.title}</b><span>${prog}</span></div>`;
  }).join('');
  if (html === questKey) return; questKey = html;
  $('questLog').innerHTML = html ? '<h4>Quests</h4>' + html : '';
}

// ---------------- Space travel ----------------
const spaceView = new SpaceView(scene);
// UFOs: different designs with real interiors, crews with personalities, and ships you can hijack and fly.
const ufos = new Ufos(scene, {
  player: () => G.player, world: () => G.world, dim: () => G.dim, state: () => G.state, talkOpen: () => talk.open, talkMob: () => (talk.open ? talk.mob : null),
  flags: () => talk.state.flags, toast, say: (m, t) => say(m, t), blip: m => talk.ctx.blip(m), tone: playTone, fx, questSound,
  give: (id, n) => giveOrDrop({ id, count: n }), hurt: (n, from) => hurtLocal(n, from, 3), fovKick: n => { G.fovKick = Math.max(G.fovKick, n); },
  keyLabel: () => (tc.active ? 'Tap here' : pad.active ? '△' : 'H'),
  online: () => net.online, myId: () => net.myId, send: m => { if (net.online) net.sendCustom(m); }, remoteName: id => (G.remotes.get(id) || {}).name,
  travel: (dim, pos) => switchDim(dim, pos, { msg: 'The ship takes you with it…' }),
});
// Rick's ship (junkship.js): a junk saucer you can drive, fly, and take to space.
const junk = new Junkship(scene, {
  player: () => G.player, world: () => G.world, dim: () => G.dim, state: () => G.state, seed: () => G.seed, talkOpen: () => talk.open, voyaging: () => !!voyage.seq,
  remotes: () => G.remotes, flags: () => talk.state.flags, toast, tone: playTone, fx, fovKick: n => { G.fovKick = Math.max(G.fovKick, n); },
  keyLabel: () => (tc.active ? 'Tap here' : pad.active ? '△' : 'H'),
  // Rick driving you (ride): a stand-in at the wheel, the real one hidden meanwhile, and the jump through a portal.
  portalFx: (x, y, z) => agentsFx(x, y, z, 'portal'),
  hideReal: on => { for (const k of ['rick', 'morty']) { const m = agents.ctx.findMob(k); if (m) m.cineHide = on; } },
  spawnDriver: (vid, x, y, z) => { const m = mobs.add(new Mob('alien', x, y, z, { id: vid === 'morty' ? -904 : -903, vid })); m.local = true; return m; },
  dropDriver: m => mobs.remove(m), driverAlive: m => mobs.mobs.get(m.id) === m,
  jump: (dim, pos, name) => switchDim(dim, pos, { msg: `Through the portal… (${name})` }),
});
// Flight and the trips down to planets and back up (voyage.js); each world's wild aliens (xeno.js).
const voyage = new Voyage({ speedMul: () => powers.id === 'surfer' && powers.isOn('surfBoard') ? 4 : powers.isOn('speedForce') ? 3 : 1, G: () => G, flags: () => talk.state.flags, quests: () => talk.state.quests, talkOpen: () => talk.open, aboard: () => ufos.aboard || junk.aboard, switchDim: (d, pos, o) => switchDim(d, pos, o), returnEarth: () => returnEarth(), faceToward: v => faceToward(v), lookDir: v => lookDir(v), toast, questSound, fx, tone: playTone });
const xenos = new Xenos(scene, { player: () => G.player, world: () => G.world, dim: () => G.dim, playing: () => G.state === 'playing', flags: () => talk.state.flags, fx, toast, tone: playTone, hurt: (n, from, knock) => hurtLocal(n, from, knock), heal: n => { const pl = G.player; if (pl.health > 0 && pl.health < 20) { pl.health = Math.min(20, pl.health + n); renderHearts(true); } }, drop: (id, n, x, y, z) => mobs.dropItem(id, n, x, y, z, true) });
window.__bh.voyage = voyage; window.__bh.xenos = xenos; window.__bh.junk = junk;
// Rick's portal gun (portalgun.js): green portals you can shoot and walk through; Rick and Morty's portals look the same.
const pgun = new PortalGun(scene, {
  player: () => G.player, dim: () => G.dim, eye: v => eyePos(v), look: v => lookDir(v), raycast: (o, d, m) => G.world.raycast(o, d, m),
  groundAt: (x, z) => { for (let y = H - 2; y > 0; y--) if (SOLID[G.world.getBlock(x, y, z)] && !SOLID[G.world.getBlock(x, y + 1, z)]) return y + 1; return 0; },
  toast, tone: (f, d, t, v) => playTone(f, d, t, v), fx, camPos: () => camera.position, hand: () => powerCtx.handPos().clone(),
  send: m => { if (net.online) net.sendCustom(m); }, flash: () => fadeFlash(), travel: place => travelTo(place), mob: id => mobs.mobs.get(id) || null,
  teleport: (pos, yaw, vel) => { const p = G.player; p.pos.copy(pos); p.yaw = yaw; p.vel.copy(vel); p.maxFallY = null; },
  holding: () => G.state === 'playing' && heldItemId() === IT.PORTAL_GUN && !cutscene.active,
  relock: () => { try { const r = canvas.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch { } },
});
window.__bh.pgun = pgun;
// Cutscenes (cutscene.js): Rick and Morty introduce themselves the first time you come to Junkhalo.
const cutscene = new Cutscene({
  dim: () => G.dim, playing: () => G.state === 'playing' && !talk.open, player: () => G.player, camera: () => camera,
  findMob: id => agents.ctx.findMob(id), groundY: (x, z) => agents.ctx.groundY(Math.floor(x), Math.floor(z)), runs: () => agents.runs('rick'),
  say: (m, t) => { say(m, t); m.talkT = 1.5 + t.length * 0.04; agents.log(m.rm === 'rick' ? 'Rick' : 'Morty', t); if (net.online) net.sendCustom({ t: 'rmsay', id: m.id, text: t }); },
  tone: (f, d, t, v) => playTone(f, d, t, v), portalFx: (x, y, z) => agentsFx(x, y, z, 'portal'), fxAt: (x, y, z, k) => agentsFx(x, y, z, k),
  react: (m, kind) => { m.react = { kind, t: 0, dur: 1.8 }; },
  eye: () => eyePos(new THREE.Vector3()), lookDir: () => lookDir(new THREE.Vector3()),
  begin: () => { agents.hold = true; $('hud').classList.add('cine'); G.mouseL = G.mouseR = false; },
  giftGun: () => cineGun(),
  worldKey: () => String(G.seed),
  // Stand-ins for the scene: local copies, so it plays the same for the host, solo, or someone who joined.
  actor: (vid, x, y, z) => { const m = mobs.add(new Mob('alien', x, y, z, { id: vid === 'rick' ? -901 : -902, vid })); m.local = true; return m; },
  dropActor: m => mobs.remove(m),
  hideReal: on => { for (const k of ['rick', 'morty']) { const m = agents.ctx.findMob(k); if (m) m.cineHide = on; } },
  end: () => {
    agents.hold = false; $('hud').classList.remove('cine'); cineGun();
    for (const k of ['rick', 'morty']) if (agents.runs(k)) agents.agents[k].hear('(event)', `${settings.name || 'The player'} just arrived on Junkhalo for the first time. You already introduced yourselves and handed them a spare portal gun.`, false);
  },
});
function cineGun() {
  const inv = G.inv; inv.bare = false; if (inv.count(IT.PORTAL_GUN)) { inv.sel = inv.slots.findIndex(s => s && s.id === IT.PORTAL_GUN) < 9 ? inv.slots.findIndex(s => s && s.id === IT.PORTAL_GUN) : inv.sel; inv.touch(); return; }
  let i = inv.slots.slice(0, 9).findIndex(s => !s); if (i < 0) i = inv.sel;
  const old = inv.slots[i]; inv.slots[i] = { id: IT.PORTAL_GUN, count: 1 }; inv.sel = i; inv.touch(); if (old) giveOrDrop(old);
  toast('You got a Portal Gun! It\'s in your hand. Click to shoot a portal, R to pick where it goes.');
}
window.__bh.cutscene = cutscene;
// The story (story.js): cutscenes at the big Journey moments, Doom's taunts, mission rewards and side missions.
const story = new Story({
  journey, talk, cutscene, scene, flags: () => talk.state.flags, player: () => G.player, pos: () => G.player.pos, dim: () => G.dim, world: () => G.world, seed: () => G.seed,
  playing: () => G.state === 'playing' && !!G.world && isNoScreen() && !talk.open && !agents.chatOpen,
  busy: () => !!(ufos.aboard || junk.aboard || G.riding || voyage.seq || bosses.list.size && [...bosses.list.values()].some(b => b.deadT < 0 && b.type !== 'doom' && !b.calm)),
  bossUp: type => [...bosses.list.values()].some(b => b.deadT < 0 && b.type === type),
  rmNear: r => [...mobs.mobs.values()].some(m => m.rm && m.deadT < 0 && m.pos.distanceTo(G.player.pos) < r),
  survival: () => G.mode === 'survival', count: id => G.inv.count(id), take: (id, n) => G.inv.remove(id, n), give: (id, n) => giveOrDrop({ id, count: n }),
  toast, chat: t => addChat(null, t), questSound: big => questSound(big), sound: () => questSound(), tone: playTone, save: () => saveSoon(),
  alienPos: () => (G.dim === 'earth' ? alienPos(G.seed, G.world) : null),
  findMob: vid => { for (const m of mobs.mobs.values()) if (m.vid === vid && m.deadT < 0 && !m.local) return m; return null; },
  villagers: () => [...mobs.mobs.values()].filter(m => m.type === 'villager' && m.deadT < 0), npcName: m => talk.profile(m).name,
  bubble: (m, t) => say(m, t), groundY: (x, z) => agents.ctx.groundY(Math.floor(x), Math.floor(z)),
  portalFx: (x, y, z) => agentFx(x, y, z, 'portal'), fxAt: (x, y, z, k) => agentFx(x, y, z, k), flash: a => { fx.flash = Math.max(fx.flash || 0, a); }, shake: a => powerCtx.shake(a),
  dropActor: m => mobs.remove(m), hideReal: on => { for (const k of ['rick', 'morty']) { const m = agents.ctx.findMob(k); if (m) m.cineHide = on; } },
  eye: () => eyePos(new THREE.Vector3()), lookDir: () => lookDir(new THREE.Vector3()),
  hold: on => { agents.hold = on; $('hud').classList.toggle('cine', on); G.mouseL = G.mouseR = false; },
  hear: text => { for (const k of ['rick', 'morty']) if (agents.runs(k)) agents.agents[k].hear('(event)', text, false); },
});
window.__bh.story = story;
// The Grand Line (pirate.js): the Straw Hat crew, the Going Merry and the Thousand Sunny, and a mission chain.
const pirate = new Pirate(scene, {
  dim: () => G.dim, world: () => G.world, player: () => G.player, playing: () => G.state === 'playing', cine: () => cutscene.active, talkOpen: () => talk.open,
  flags: () => talk.state.flags, save: () => saveSoon(), mobs, fx, toast, tone: playTone, questSound, nameOf, cutscene,
  say: (m, t) => say(m, t), hurt: (n, from, knock) => hurtLocal(n, from, knock), heal: n => { const pl = G.player; if (pl.health > 0 && pl.health < 20) { pl.health = Math.min(20, pl.health + n); renderHearts(true); } },
  give: (id, n) => giveOrDrop({ id, count: n }), drop: (id, n, x, y, z) => mobs.dropItem(id, n, x, y, z, true),
  shake: a => powerCtx.shake(a), flash: a => { fx.flash = Math.max(fx.flash || 0, a); }, fovKick: n => { G.fovKick = Math.max(G.fovKick, n); },
  hold: on => { agents.hold = on; $('hud').classList.toggle('cine', on); G.mouseL = G.mouseR = false; },
  keyLabel: () => (tc.active ? 'Tap here' : pad.active ? '△' : 'H'),
  hear: text => { for (const k of ['rick', 'morty']) if (agents.runs(k)) agents.agents[k].hear('(event)', text, false); },
});
window.__bh.pirate = pirate;
// Central City (flash.js): Barry Allen's story from the schoolyard to the Flash, with its own dialogue, clues and villains.
const cityFlash = new Flash(scene, {
  dim: () => G.dim, world: () => G.world, player: () => G.player, me: () => localModel, playing: () => G.state === 'playing', cine: () => cutscene.active,
  flags: () => talk.state.flags, save: () => saveSoon(), fx, after: afterImages, toast, cutscene, keyLabel: () => (tc.active ? 'Tap' : pad.active ? '△' : 'H'),
  hurt: (n, from, knock) => hurtLocal(n, from, knock), give: (name, n) => giveOrDrop({ id: IT[name] ?? B[name], count: n }),
  shake: a => powerCtx.shake(a), flash: a => { fx.flash = Math.max(fx.flash || 0, a); },
  hold: on => { agents.hold = on; $('hud').classList.toggle('cine', on); G.mouseL = G.mouseR = false; },
  setScale: v => localModel.root.scale.setScalar(v), setSkin: c => setMySkin(c, false, false), travel: travelTo,
  restoreSkin: () => { const s = JSON.parse(localStorage.getItem('bh_skin') || 'null'); if (s && s.data) loadImage(s.data).then(img => setMySkin(processSkin(img).canvas, !!s.slim, false)).catch(() => { }); else setMySkin(defaultSkinCanvas(), false, false); },
  powerId: () => powers.id, setPower: id => { powers.setPower(id); refreshPowerUI(); }, restorePower: () => { powers.setPower(settings.power || 'none'); refreshPowerUI(); },
  unlock: () => { settings.heroSkin = 'the-flash.png'; settings.power = 'speedster'; saveSettings(); powers.setPower('speedster'); refreshPowerUI(); loadImage('skins/the-flash.png').then(processSkin).then(r => setMySkin(r.canvas, r.slim, true)).catch(() => { }); },
});
window.__bh.flash = cityFlash;
// New York (spider.js): Peter Parker's story from the school trip to the friendly neighbourhood hero, with crimes, backpacks and villains.
const spider = new Spider(scene, {
  dim: () => G.dim, world: () => G.world, player: () => G.player, playing: () => G.state === 'playing', cine: () => cutscene.active,
  flags: () => talk.state.flags, save: () => saveSoon(), fx, toast, tone: playTone, questSound, nameOf, cutscene, switchDim: (d, pos, o) => switchDim(d, pos, o),
  hurt: (n, from, knock) => hurtLocal(n, from, knock), give: (id, n) => giveOrDrop({ id, count: n }), drop: (id, n, x, y, z) => mobs.dropItem(id, n, x, y, z, true),
  shake: a => powerCtx.shake(a), flash: a => { fx.flash = Math.max(fx.flash || 0, a); },
  hold: on => { agents.hold = on; $('hud').classList.toggle('cine', on); G.mouseL = G.mouseR = false; },
  kit: () => settings.power || 'none', setPowerTemp: id => { powers.setPower(id); refreshPowerUI(); }, restorePower: () => { powers.setPower(settings.power || 'none'); refreshPowerUI(); },
  giveKit: kit => { settings.power = kit; saveSettings(); powers.setPower(kit); refreshPowerUI(); },
  tempSkin: c => setMySkin(c, false, false),
  restoreSkin: () => { const s = JSON.parse(localStorage.getItem('bh_skin') || 'null'); if (s && s.data) loadImage(s.data).then(img => setMySkin(processSkin(img).canvas, !!s.slim, false)).catch(() => { }); else setMySkin(defaultSkinCanvas(), false, false); },
  heroSkin: file => loadImage('skins/' + file).then(processSkin).then(r => { settings.heroSkin = file; saveSettings(); setMySkin(r.canvas, r.slim, true); }).catch(() => { }),
});
spider.hookPowers(powerCtx); pgun.addDest('spider', 'Towers, Queens and a web-slinger\'s story', 'NYC');
window.__bh.spider = spider;
// Rick's workshop (workshop.js): when nobody's giving them orders, Rick and Morty get on with their work.
let wsFxT = 0;
const workshop = new Workshop({
  dim: () => G.dim, playing: () => G.state === 'playing', cine: () => cutscene.active,
  findMob: id => agents.ctx.findMob(id), runs: k => agents.runs(k), away: k => agents.with(k),
  talking: k => !!agents.agents[k].busy || (agents.chatOpen && (agents.chatTo === k || agents.chatTo === 'both')),
  hush: k => { agents.agents[k].offT = Math.max(agents.agents[k].offT || 0, 6); },
  say: (m, t) => { say(m, t); m.talkT = 1.5 + t.length * 0.04; agents.log(m.rm === 'rick' ? 'Rick' : 'Morty', t); if (net.online) net.sendCustom({ t: 'rmsay', id: m.id, text: t }); },
  react: (m, kind) => { m.react = { kind, t: 0, dur: 1.8 }; }, tone: (f, d, t, v) => playTone(f, d, t, v),
  fxAt: (x, y, z, k, often) => { const now = performance.now(); if (often && now - wsFxT < 450) agentFx(x, y, z, k); else { wsFxT = now; agentsFx(x, y, z, k); } },
  destName: d => pgun.destName(d),
  openGate: dest => {
    const g = gatePortal(); pgun.open({ k: 'gate', owner: 'gate', slot: 'gate', dest, c: g.c, n: g.n, upright: true, wd: 'rick', life: 24, loud: true });
    if (net.online) net.sendCustom({ t: 'pgun', op: 'open', slot: 'gate', dest, c: g.c.toArray(), n: g.n.toArray(), up: 1, wd: 'rick' });
  },
});
window.__bh.workshop = workshop;
function fadeFlash() { const f = $('fade'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); }
function switchDim(dim, pos, o = {}) {
  const p = G.player, from = G.dim;
  // Online: someone already in that world runs its mobs, so wait for theirs; an empty world is yours to run.
  const others = net.online && [...G.remotes.values()].some(r => r.dim === dim);
  agents.beforeLeave(dim); // Rick / Morty you run go with whoever they're following
  G.dimEdits[from] = G.world.serializeEdits();
  if (from === 'earth') { G.dimMobs.earth = mobs.serialize(); G.earthPos = { x: p.pos.x, z: p.pos.z }; }
  talk.close(); mobs.clear(); bosses.clear(); watchers.clear(); G.riding = null; G.mining = null;
  G.world.dispose();
  G.dim = dim;
  G.world = new World(G.seed, scene, mats, dim); G.world.renderDist = settings.renderDist; G.world.loadEdits(G.dimEdits[dim]);
  if (net.online) { setLead(!others); G.dimT = 0; for (const r of G.remotes.values()) if (r.dim !== dim) hideRemote(r); else r.model.root.visible = true; }
  if (dim === 'earth' && G.dimMobs.earth && !others) mobs.load(G.dimMobs.earth);
  p.pos.copy(pos); p.vel.set(0, 0, 0); p.maxFallY = null; p.gravMul = GRAVITY[dim] ?? 1;
  beacon.visible = dim === 'earth'; G.biome = ''; G.transT = 2; G.alt = 0;
  fadeFlash(); saveSoon();
  if (dim === 'space') { p.flying = true; return true; }
  if (o.fall) p.flying = false;
  G.needSpawn = !!o.ground; G.state = 'loading'; showScreen('scrLoading'); $('loadingText').textContent = o.msg || 'Landing…'; $('hud').classList.add('hidden');
  return true;
}
function saveSoon() { G.saveT = 18; }
function faceToward(v) { const p = G.player, d = v.clone().sub(p.pos); p.yaw = Math.atan2(-d.x, -d.z); p.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)) * 0.6; }
function returnEarth() {
  const e = G.earthPos || { x: 8, z: 8 };
  if (switchDim('earth', new THREE.Vector3(e.x, SPACE_Y - 22, e.z), { msg: 'Re-entering the atmosphere…', fall: true })) { G.reentry = true; G.reentryT = 0; G.player.pitch = -0.6; }
}
// Landing, taking off and space flight live in voyage.js.
function checkSpace(dt) { voyage.check(dt); }
function spaceFly(dt, input) { voyage.fly(dt, input); }
// Rocket Fuel: hold it, jump, keep holding jump.
function rocketThrust(dt, input) {
  const p = G.player;
  if (G.dim === 'space' || heldItemId() !== IT.ROCKET_FUEL || !input.jump || p.flying || p.inWater) { G.rocketOn = false; return; }
  if (p.onGround && !G.rocketOn) return;
  if (!G.rocketOn && !talk.state.flags.rocket) { talk.state.flags.rocket = true; toast('WHOOSH! Keep holding jump to go up.'); }
  G.rocketOn = true;
  p.vel.y = Math.min(p.vel.y + 48 * dt, 18); p.maxFallY = null;
  G.fuelT = (G.fuelT || 0) + dt;
  if (G.fuelT > 3.2) { G.fuelT = 0; if (G.mode === 'survival') G.inv.consumeSelected(); }
  for (let i = 0; i < 3; i++) fx.emit({ x: p.pos.x + (Math.random() - 0.5) * 0.4, y: p.pos.y + 0.2, z: p.pos.z + (Math.random() - 0.5) * 0.4, vx: (Math.random() - 0.5) * 2, vy: -8 - Math.random() * 4, vz: (Math.random() - 0.5) * 2, life: 0.35 + Math.random() * 0.2, color: Math.random() < 0.5 ? [1, 0.75, 0.25] : [1, 0.4, 0.1], grav: 0, drag: 2, glow: true, size: 0.14 });
  if (Math.random() < dt * 14) playTone(70 + Math.random() * 40, 0.08, 'sawtooth', 0.025);
}
// Falling back to Earth: flames, a capped fall speed, and no fall damage.
function reentry(dt) {
  if (!G.reentry) return;
  const p = G.player; p.maxFallY = null; G.reentryT = (G.reentryT || 0) + dt;
  if (p.vel.y < -20) p.vel.y = -20;
  if (p.pos.y > 70) for (let i = 0; i < 2; i++) fx.emit({ x: p.pos.x + (Math.random() - 0.5), y: p.pos.y - 0.2, z: p.pos.z + (Math.random() - 0.5), vx: (Math.random() - 0.5) * 2, vy: 6 + Math.random() * 4, vz: (Math.random() - 0.5) * 2, life: 0.4, color: [1, 0.5 + Math.random() * 0.3, 0.15], grav: 0, drag: 1, glow: true, size: 0.18 });
  if (p.flying) { G.reentry = false; return; }
  if ((p.onGround || p.inWater) && G.reentryT > 0.6) { G.reentry = false; toast('Welcome home.'); }
}
function spaceSky(dt) {
  const p = G.player, sh = mats.shared;
  sh.uCloudOn.value = 0;
  const S = planetSky(G.dim, G.player.pos.y), col = S.col; // each world's own sky, going black as you climb out
  scene.background.copy(col); scene.fog.color.copy(col); sh.uFogColor.value.copy(col);
  sh.uDay.value = S.day; skyT += dt;
  if (G.dim === 'space') sunDirV.copy(spaceView.sunDir); else sunDirV.set(0.55, 0.75, -0.4).normalize();
  sunCol.setRGB(...S.sun);
  sh.uTime.value = skyT; sh.uWind.value = 0.2; sh.uSkyTop.value.copy(col); sh.uSunCol.value.copy(sunCol); sh.uSunDir.value.copy(sunDirV);
  sky.setVisible(false);
  ambient.intensity = 1.6; sunLight.intensity = 1.5;
  const far = settings.renderDist * CS - 2;
  sh.uFogNear.value = scene.fog.near = far * 0.6; sh.uFogFar.value = scene.fog.far = far; sh.uUnder.value = 0;
  if (camera.far !== 12000) { camera.far = 12000; camera.near = 0.1; camera.updateProjectionMatrix(); }
  sun.position.copy(camera.position).addScaledVector(sunDirV, 100); sun.lookAt(camera.position); sun.visible = G.dim !== 'domain'; moon.visible = false;
  $('underwater').classList.add('hidden');
}
// On-screen markers for planets while in space.
const hudV = new THREE.Vector3();
function updateSpaceHud() {
  const el = $('spaceHud'), on = G.dim === 'space' && G.state === 'playing';
  el.classList.toggle('hidden', !on); if (!on) return;
  if (!el.children.length) for (const k of Object.keys(PLANETS)) { const d = document.createElement('div'); d.dataset.k = k; el.appendChild(d); }
  for (const d of el.children) {
    const P = PLANETS[d.dataset.k], dist = Math.max(0, G.player.pos.distanceTo(P.c) - P.r);
    hudV.copy(P.c).project(camera);
    const behind = hudV.z > 1; let x = hudV.x, y = hudV.y;
    if (behind) { x = -x; y = -y; }
    const m = Math.max(Math.abs(x), Math.abs(y)); if (behind || m > 0.92) { x = x / m * 0.92; y = y / m * 0.92; }
    d.style.left = ((x * 0.5 + 0.5) * innerWidth) + 'px'; d.style.top = ((-y * 0.5 + 0.5) * innerHeight) + 'px';
    d.className = (behind || m > 0.92 ? 'edge ' : '') + d.dataset.k;
    d.textContent = `${P.name} · ${dist > 999 ? (dist / 1000).toFixed(1) + 'k' : Math.round(dist)}m`;
  }
}


// ---------------- Boot ----------------
applySettings();
window.__bh.agents = agents; window.__bh.pad = pad; window.__bh.emotes = emotes; window.__bh.tc = tc; window.__bh.setSkin = (c, slim) => setMySkin(c, !!slim, false); window.__bh.powers = powers; window.__bh.bosses = bosses; window.__bh.watchers = watchers; window.__bh.sky = sky; window.__bh.lootChest = lootChest; window.__bh.mobs = mobs; window.__bh.fx = fx; window.__bh.localModel = localModel; window.__bh.openInventory = openInventory; window.__bh.surv = surv; window.__bh.talk = talk; window.__bh.talkTo = m => talkTo(m); window.__bh.switchDim = switchDim; window.__bh.spaceView = spaceView; window.__bh.ufos = ufos; window.__bh.craftGrid = craftGrid; window.__bh.setMask = setMask; window.__bh.doomBolt = doomBolt; window.__bh.rift = rift; window.__bh.useAltar = useAltar; window.__bh.clickSlot = (k, b, sh) => { clickSlot(k, b, sh); G.inv.touch(); renderInventory(); };
initSkin().then(() => { refreshTitle(); refreshPowerUI(); showScreen('scrTitle'); requestAnimationFrame(frame); autoRejoin(); });
