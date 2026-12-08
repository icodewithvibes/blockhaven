// Every hero their own kit. Heroes who used to borrow someone else's powers (Raven, Doctor Doom, Loki and the
// Scarlet Witch on Doctor Strange's; Shazam on Thor's; War Machine and Cyborg on Iron Man's...) now each have four
// abilities from their own comics, in their own colours, with their own projectiles, sigils and sound-effect words.
// A hero kit names a `base` kit: that decides how the body moves (flight poses, wall-climbing, no fall damage)
// while the abilities, colour, punches and effects are the hero's own. The abilities are data run by one engine below.
import * as THREE from '../vendor/three.module.min.js';
import { playTone, playSound } from './audio.js';
import { B } from './blocks.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = s => (Math.random() - 0.5) * 2 * s;
const UP = V3(0, 1, 0);

// ---------- projectiles of their own ----------
const basic = c => new THREE.MeshBasicMaterial({ color: c });
const lam = c => new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(0.3) });
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); return b; };
export const HERO_SHAPES = {
  // Raven's soul-self: a great dark bird with violet wings and white eyes.
  raven: C => { const g = new THREE.Group(), dark = basic(new THREE.Color(0.08, 0.03, 0.14)), wing = basic(C); g.add(box(0.28, 0.22, 0.7, dark)); g.add(box(0.18, 0.18, 0.2, dark, 0, 0.08, 0.38)); g.add(box(0.14, 0.04, 0.16, basic('#2a1a3a'), 0, 0.04, 0.54)); for (const s of [-1, 1]) { g.add(box(0.9, 0.04, 0.34, wing, s * 0.55, 0.05, 0)); g.add(box(0.5, 0.04, 0.22, dark, s * 1.05, 0.08, -0.08)); g.add(box(0.05, 0.05, 0.02, basic('#ffffff'), s * 0.06, 0.12, 0.49)); } g.add(box(0.36, 0.03, 0.3, wing, 0, 0, -0.45)); return g; },
  dagger: C => { const g = new THREE.Group(); g.add(box(0.05, 0.02, 0.45, lam('#d8dde6'), 0, 0, 0.12)); g.add(box(0.2, 0.05, 0.05, basic('#e8b830'), 0, 0, -0.12)); g.add(box(0.05, 0.05, 0.16, basic(C), 0, 0, -0.22)); return g; },
  bullet: C => { const g = new THREE.Group(); g.add(box(0.06, 0.06, 0.18, basic('#ffe8a0'))); g.add(box(0.03, 0.03, 0.6, basic(C), 0, 0, -0.35)); return g; },
  chaos: C => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.TorusKnotGeometry(0.16, 0.045, 40, 6, 2, 3), basic(C))); const k = new THREE.Mesh(new THREE.IcosahedronGeometry(0.08, 0), basic('#ffd0dc')); g.add(k); return g; },
  doombot: C => { const g = new THREE.Group(), steel = lam('#6d737c'); g.add(box(0.36, 0.42, 0.24, steel)); g.add(box(0.24, 0.22, 0.22, steel, 0, 0.34, 0)); g.add(box(0.26, 0.1, 0.02, basic(C), 0, 0.36, 0.12)); g.add(box(0.4, 0.14, 0.26, basic('#1f5e2a'), 0, -0.05, 0)); for (const s of [-1, 1]) g.add(box(0.1, 0.36, 0.1, steel, s * 0.25, -0.02, 0)); return g; },
  wingding: C => { const g = new THREE.Group(), m = basic(C); g.add(box(0.5, 0.03, 0.1, m)); g.add(box(0.1, 0.03, 0.5, m)); g.add(box(0.12, 0.05, 0.12, basic('#ffffff'))); return g; },
  birdarang: C => { const g = new THREE.Group(); for (const s of [-1, 1]) { const w = box(0.32, 0.03, 0.08, basic(C), s * 0.15, 0, 0); w.rotation.y = s * 0.5; g.add(w); } g.add(box(0.1, 0.04, 0.16, basic('#ffd23a'))); return g; },
  shard: C => { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), lam(C)); s.scale.set(0.6, 0.6, 2.6); return s; },
  spear: C => { const g = new THREE.Group(), s = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), basic(C)); s.scale.set(0.5, 0.5, 4.5); g.add(s); const k = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), basic('#ffffff')); k.scale.set(0.5, 0.5, 6); g.add(k); return g; },
  grenade: C => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), lam('#3d4a2c'))); g.add(box(0.06, 0.1, 0.06, lam('#9aa0a8'), 0, 0.17, 0)); g.add(box(0.12, 0.02, 0.02, basic(C), 0.06, 0.2, 0)); return g; },
  sting: C => { const g = new THREE.Group(), s = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), basic(C)); s.scale.set(0.8, 0.8, 3); g.add(s); g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), basic('#ffffff'))); return g; },
  plasma: C => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), new THREE.MeshBasicMaterial({ color: C, transparent: true, opacity: 0.7 }))); g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), basic('#eaffea'))); return g; },
  tendril: C => { const g = new THREE.Group(); for (let i = 0; i < 4; i++) g.add(box(0.12 - i * 0.02, 0.12 - i * 0.02, 0.3, basic(i % 2 ? '#e8e8f0' : '#0c0c12'), Math.sin(i) * 0.05, Math.cos(i * 2) * 0.05, -i * 0.26)); return g; },
  sonic: C => { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.16 + i * 0.1, 0.025, 4, 18), basic(C)); r.position.z = -i * 0.16; g.add(r); } return g; },
  soul: C => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 1), basic(new THREE.Color(0.06, 0.02, 0.1)))); g.add(new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.04, 4, 20), basic(C))); return g; },
  ankh: C => { const g = new THREE.Group(), m = basic(C); g.add(box(0.06, 0.4, 0.06, m, 0, -0.1, 0)); g.add(box(0.3, 0.06, 0.06, m, 0, 0.04, 0)); g.add(new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 4, 12), m)).position.y = 0.2; return g; },
};
export const HERO_ORIENT = new Set(['raven', 'dagger', 'bullet', 'shard', 'spear', 'sting', 'tendril', 'sonic', 'doombot']);
export const HERO_SPIN = { wingding: 'y', birdarang: 'y', chaos: 'z', ankh: 'z', grenade: 'x' };

// ---------- the abilities ----------
// g.k is what it does: shot | zap | nova | dash | blink | behind | barrage | lift | summon | combo | cone | sky
// (taps), fly | buff | cloak | storm (toggles / timed), hbeam | guard | stream (holds).
// Every one can add: word [text, size], sigil [name, size, 'hand'|'ground'|'face'|'aim', spin], pose, tone, shake.
const RAV = [0.58, 0.25, 1], DOOM = [0.55, 1, 0.2], LOKI = [0.15, 0.85, 0.45], WANDA = [1, 0.15, 0.3], GOLD = [1, 0.84, 0.3];
const MILES = [1, 0.85, 0.2], GWEN = [1, 0.45, 0.78], VEN = [0.82, 0.82, 0.92], SG = [1, 0.38, 0.3], WM = [1, 0.6, 0.2], CYB = [1, 0.22, 0.2];
const SHE = [0.4, 1, 0.55], FRZ = [0.7, 0.9, 1], KF = [0.55, 0.68, 1], RICK = [0.4, 1, 0.3], NW = [0.25, 0.55, 1], ROB = [1, 0.3, 0.2];
const VIS = [1, 0.85, 0.25], DP = [1, 0.15, 0.2], WASP = [1, 0.85, 0.15], NAM = [0.25, 0.9, 0.65], KID = [1, 0.95, 0.4], RF = [1, 0.15, 0.08], QS = [0.75, 0.85, 1];
const T = (f, d = 0.15, w = 'sine', v = 0.06) => [f, d, w, v];

export const HERO_AB = {
  // ----- Raven: Azarath Metrion Zinthos -----
  soulSelf: { name: 'Soul-Self', type: 'tap', cd: 5, icon: '🐦', desc: 'Your soul-self bursts out as a huge dark raven that tears through every foe in a line.', g: { k: 'shot', shape: 'raven', scale: 2.2, speed: 26, dmg: 14, knock: 12, pierce: true, status: 'stun', st: 2, col: RAV, word: ['AZARATH METRION ZINTHOS!', 0.9], sigil: ['sigil_hex', 2.6, 'face', 2], pose: ['raise', 0.6], tone: [T(90, 0.8, 'sawtooth', 0.1), T(180, 0.6, 'triangle', 0.06)], shake: 0.3 } },
  darkBolt: { name: 'Dark Energy', type: 'tap', cd: 0.4, icon: '✴', desc: 'Black-and-violet soul energy from your hands.', g: { k: 'shot', shape: 'soul', speed: 40, dmg: 6, knock: 7, col: RAV, sigil: ['sigil_hex', 0.8, 'hand', 5], pose: ['eldritch', 0.35, true], tone: [T(320, 0.12, 'triangle', 0.06)] } },
  shadowPortal: { name: 'Shadow Step', type: 'tap', cd: 1.5, icon: '◐', desc: 'Sink into a pool of shadow and rise out of another where you look.', g: { k: 'blink', col: RAV, smoke: [[0.06, 0.02, 0.1], [0.25, 0.1, 0.4]], sigil: ['sigil_hex', 3, 'ground', 2], pose: ['bamf', 0.3], tone: [T(140, 0.4, 'sine', 0.07)] } },
  ravenFlight: { name: 'Soul Flight', type: 'toggle', cd: 0.3, icon: '✈', desc: 'Float on dark wings of soul energy.', g: { k: 'fly', speed: [10, 26], col: RAV, sigil: ['sigil_hex', 3, 'ground', 1.5] } },
  soulShield: { name: 'Soul Barrier', type: 'hold', cd: 0.3, icon: '⛨', desc: 'A dome of black soul energy stops everything in front of you.', g: { k: 'guard', col: RAV, pose: 'ward' } },
  // ----- Doctor Doom -----
  doomBolt: { name: 'Doom Bolt', type: 'tap', cd: 0.6, icon: 'ϟ', desc: 'Emerald lightning from your gauntlets that arcs through three foes.', g: { k: 'zap', bolt: true, chain: 3, dmg: 8, range: 45, col: DOOM, status: 'stun', st: 0.6, sigil: ['sigil_mystic', 1, 'hand', 6], pose: ['palm', 0.35, true], tone: [T(70, 0.4, 'sawtooth', 0.12), T(1400, 0.1, 'square', 0.04)] } },
  doombots: { name: 'Doombots', type: 'tap', cd: 9, icon: '♜', desc: 'Summon four Doombots that hunt down your enemies and explode.', g: { k: 'summon', shape: 'doombot', n: 4, dmg: 10, speed: 14, explode: true, aoe: 2.5, col: DOOM, word: ['DOOM COMMANDS IT!', 1], sigil: ['sigil_mystic', 6, 'ground', 1], pose: ['raise', 0.7], tone: [T(110, 0.6, 'square', 0.08)] } },
  doomFlight: { name: 'Jet Flight', type: 'toggle', cd: 0.3, icon: '✈', desc: 'The armour\'s jets lift you.', g: { k: 'fly', speed: [14, 34], col: DOOM } },
  doomField: { name: 'Force Field', type: 'hold', cd: 0.3, icon: '⛨', desc: 'A green force field of science and sorcery blocks everything ahead.', g: { k: 'guard', col: DOOM, pose: 'ward', reflect: 6 } },
  // ----- Loki -----
  lokiDaggers: { name: 'Daggers', type: 'tap', cd: 0.5, icon: '🗡', desc: 'A fan of three thrown daggers.', g: { k: 'shot', shape: 'dagger', n: 3, spread: 0.12, speed: 46, dmg: 4, knock: 4, col: GOLD, pose: ['throw', 0.3, true], tone: [T(1500, 0.05, 'triangle', 0.04)] } },
  illusion: { name: 'Illusions', type: 'timed', dur: 6, cd: 14, icon: '👥', desc: 'Vanish and leave three illusions of yourself. Foes attack them, and your first strike hits three times as hard.', g: { k: 'cloak', clones: 3, col: LOKI, word: ['SURPRISE!', 1], sigil: ['sigil_mystic', 4, 'ground', 2], tone: [T(600, 0.4, 'sine', 0.05), T(900, 0.3, 'sine', 0.04)] } },
  scepter: { name: 'Scepter Blast', type: 'tap', cd: 1.2, icon: '✦', desc: 'A blue beam from the scepter that bends a foe\'s mind: it stands dazed.', g: { k: 'zap', dmg: 9, range: 50, col: [0.35, 0.7, 1], status: 'stun', st: 3, w: 0.1, sigil: ['sigil_ring', 1, 'hand', 3], pose: ['thrust', 0.4], tone: [T(800, 0.3, 'sine', 0.06)] } },
  trickster: { name: 'Trickster', type: 'tap', cd: 2.5, icon: '✧', desc: 'Swap places with an illusion behind a foe and knife them.', g: { k: 'behind', dmg: 10, col: LOKI, smoke: [[0.1, 0.4, 0.2], [0.85, 0.7, 0.2]], word: ['HA!', 0.9], pose: ['blinkstrike', 0.3] } },
  // ----- Scarlet Witch -----
  hexBolt: { name: 'Hex Bolts', type: 'tap', cd: 0.45, icon: '✺', desc: 'Twisting red chaos magic that hunts its target.', g: { k: 'shot', shape: 'chaos', n: 2, gap: 0.1, homing: true, speed: 30, dmg: 5, knock: 6, col: WANDA, sigil: ['sigil_hex', 0.9, 'hand', -4], pose: ['fingers', 0.35, true], tone: [T(500, 0.2, 'triangle', 0.05)] } },
  chaosLift: { name: 'Telekinesis', type: 'tap', cd: 5, icon: '⇡', desc: 'Lift every foe around you into the air in red mist, then slam them down.', g: { k: 'lift', r: 12, up: 9, dmg: 12, delay: 1, col: WANDA, sigil: ['sigil_hex', 10, 'ground', 1], pose: ['raise', 1], tone: [T(150, 1, 'sine', 0.08)] } },
  witchFloat: { name: 'Chaos Flight', type: 'toggle', cd: 0.3, icon: '☯', desc: 'Float on red chaos energy.', g: { k: 'fly', speed: [9, 22], col: WANDA, sigil: ['sigil_hex', 3, 'ground', -1] } },
  noMore: { name: 'No More', type: 'tap', cd: 20, icon: '☢', desc: 'Rewrite reality: a vast wave of chaos magic that wrecks everything around you.', g: { k: 'nova', r: 18, dmg: 22, knock: 18, status: 'stun', st: 3, col: WANDA, delay: 0.7, word: ['NO MORE.', 1.8], sigil: ['sigil_hex', 30, 'ground', 0.6], pose: ['nova', 1.1], tone: [T(50, 1.5, 'sawtooth', 0.15), T(400, 1, 'sine', 0.05)], shake: 1 } },
  // ----- Shazam -----
  shazamCall: { name: 'SHAZAM!', type: 'timed', dur: 12, cd: 22, icon: 'ϟ', desc: 'Say the word: magic lightning strikes you. Wisdom, strength, stamina, power, courage and speed for twelve seconds.', g: { k: 'buff', strike: true, run: [8, 16], punch: 2, regen: 1, col: GOLD, word: ['SHAZAM!', 1.8], tone: [T(60, 1, 'sawtooth', 0.15)], shake: 0.8 } },
  magicLightning: { name: 'Magic Lightning', type: 'tap', cd: 0.8, icon: '↯', desc: 'Gold-white magic lightning from your fingertips.', g: { k: 'zap', bolt: true, chain: 2, dmg: 8, range: 40, col: [1, 0.92, 0.55], pose: ['palm', 0.35, true], tone: [T(1200, 0.1, 'sawtooth', 0.05)] } },
  championFlight: { name: 'Flight of Mercury', type: 'toggle', cd: 0.3, icon: '✈', desc: 'Fly fast as the messenger god.', g: { k: 'fly', speed: [16, 40], col: GOLD } },
  thunderStrike: { name: 'Lightning Strike', type: 'tap', cd: 4, icon: '☇', desc: 'Call the wizard\'s lightning down on every foe near where you point.', g: { k: 'sky', r: 8, dmg: 12, col: [1, 0.9, 0.45], status: 'stun', st: 1.5, word: ['KRA-KOOM!', 1.3], sigil: ['ring', 6, 'aim', 0], pose: ['raise', 0.6] } },
  // ----- Miles Morales -----
  venomStrike: { name: 'Venom Strike', type: 'tap', cd: 0.9, icon: '⚡', desc: 'A bio-electric punch: dash in and zap a foe.', g: { k: 'dash', t: 0.2, speed: 30, dmg: 9, status: 'stun', st: 1.5, col: MILES, word: ['ZZAKT!', 0.9], pose: ['superpunch', 0.35], tone: [T(1600, 0.1, 'square', 0.05), T(200, 0.2, 'sawtooth', 0.06)] } },
  camo: { name: 'Camouflage', type: 'timed', dur: 7, cd: 14, icon: '◌', desc: 'Turn invisible. Foes lose you and your first strike hits three times as hard.', g: { k: 'cloak', col: [0.6, 0.6, 0.65], tone: [T(900, 0.3, 'sine', 0.04)] } },
  venomBlast: { name: 'Venom Blast', type: 'tap', cd: 8, icon: '✺', desc: 'Release all your bio-electricity in a crackling blast.', g: { k: 'nova', r: 9, dmg: 13, knock: 14, status: 'stun', st: 2.5, col: MILES, bolts: 10, word: ['VENOM BLAST!', 1.3], sigil: ['sigil_speed', 10, 'ground', 4], pose: ['nova', 0.6], tone: [T(80, 0.7, 'sawtooth', 0.12)], shake: 0.6 } },
  // ----- Spider-Gwen -----
  gwenKick: { name: 'Ghost-Spider Kick', type: 'tap', cd: 1.2, icon: '➶', desc: 'A ballet flip kick that launches your target.', g: { k: 'dash', t: 0.22, speed: 26, dmg: 9, up: 9, col: GWEN, pose: ['flipkick', 0.45], tone: [T(700, 0.1, 'triangle', 0.05)] } },
  webBarrage: { name: 'Web Barrage', type: 'tap', cd: 2.5, icon: '◎', desc: 'Five web blasts in a row that tie up whatever they hit.', g: { k: 'shot', shape: 'orb', n: 5, gap: 0.08, spread: 0.05, speed: 42, dmg: 3, knock: 2, status: 'stun', st: 1, col: [1, 0.85, 0.95], word: ['THWIP-THWIP!', 0.8], pose: ['webshot', 0.5, true] } },
  // ----- Venom -----
  tendrilWhip: { name: 'Symbiote Lash', type: 'tap', cd: 0.8, icon: '〰', desc: 'Black tendrils lash out in a wide arc.', g: { k: 'cone', range: 7, angle: 0.9, dmg: 8, knock: 10, col: VEN, slash: [[0.08, 0.08, 0.12], 5], pose: ['whip', 0.4], tone: [T(140, 0.3, 'sawtooth', 0.08)] } },
  tendrilGrab: { name: 'Tendril Grab', type: 'tap', cd: 1.5, icon: '⟲', desc: 'Shoot a tendril, hook a foe and yank it to you.', g: { k: 'shot', shape: 'tendril', speed: 50, dmg: 5, knock: 0, pull: true, col: VEN, pose: ['lasso', 0.4], tone: [T(200, 0.2, 'square', 0.06)] } },
  weAreVenom: { name: 'We Are Venom', type: 'timed', dur: 12, cd: 22, icon: '☣', desc: 'The symbiote takes over: bigger, faster, stronger, healing as you fight.', g: { k: 'buff', scale: 1.35, run: [7, 12], punch: 2.2, regen: 0.8, col: [0.15, 0.12, 0.2], word: ['WE ARE VENOM!', 1.5], tone: [T(55, 1, 'sawtooth', 0.15)], shake: 0.5 } },
  // ----- Supergirl -----
  solarFlare: { name: 'Solar Flare', type: 'tap', cd: 14, icon: '☀', desc: 'Release all your stored solar energy in one blinding blast.', g: { k: 'nova', r: 14, dmg: 20, knock: 20, status: 'burn', st: 4, col: [1, 0.85, 0.4], delay: 0.5, word: ['FWOOOM!', 1.6], sigil: ['sigil_star', 22, 'ground', 1], pose: ['supernova', 0.9], tone: [T(60, 1.2, 'sawtooth', 0.15)], shake: 1 } },
  kryptonPunch: { name: 'Kryptonian Haymaker', type: 'tap', cd: 1.5, icon: '✊', desc: 'Fly fist-first into a foe and send it into orbit.', g: { k: 'dash', t: 0.3, speed: 40, dmg: 14, up: 6, knock: 30, col: SG, word: ['KRAKOW!', 1.2], pose: ['superpunch', 0.4], tone: [T(90, 0.4, 'sawtooth', 0.1)], shake: 0.4 } },
  // ----- War Machine -----
  minigun: { name: 'Shoulder Minigun', type: 'hold', cd: 0.5, icon: '⁘', desc: 'Hold to rake the area with tracer rounds.', g: { k: 'stream', shape: 'bullet', rate: 0.06, speed: 90, dmg: 1.6, knock: 2, spread: 0.04, col: WM, pose: 'gatling', tone: [T(180, 0.04, 'square', 0.04)] } },
  shoulderCannon: { name: 'Shoulder Cannon', type: 'tap', cd: 2.5, icon: '◉', desc: 'An explosive shell from the shoulder cannon.', g: { k: 'shot', shape: 'missile', speed: 55, dmg: 12, knock: 14, explode: true, aoe: 3.5, col: WM, word: ['KA-BLAM!', 1.1], pose: ['bazooka', 0.45], tone: [T(70, 0.5, 'sawtooth', 0.12)], shake: 0.3 } },
  warBarrage: { name: 'Rocket Barrage', type: 'tap', cd: 8, icon: '⇶', desc: 'Eight rockets from the backpack launchers, each hunting a different foe.', g: { k: 'summon', shape: 'missile', n: 8, speed: 30, dmg: 7, explode: true, aoe: 2.5, col: WM, from: 'back', pose: ['missiles', 0.6], tone: [T(300, 0.3, 'sawtooth', 0.06)] } },
  // ----- Cyborg -----
  sonicCannon: { name: 'Sonic Cannon', type: 'hold', cd: 0.4, icon: '◍', desc: 'Hold to fire the arm cannon: a blue-white beam that pushes everything back.', g: { k: 'hbeam', w: 0.09, dmg: 2.2, knock: 9, range: 40, col: [0.55, 0.8, 1], pose: 'unibeam' } },
  boomTube: { name: 'Boom Tube', type: 'tap', cd: 3, icon: '◯', desc: 'Open a Boom Tube and step out where you aim.', g: { k: 'blink', col: [0.9, 0.95, 1], word: ['BOOM!', 1.2], tube: true, pose: ['raise', 0.4], tone: [T(50, 0.6, 'sawtooth', 0.12), T(1800, 0.2, 'sine', 0.04)] } },
  booyah: { name: 'Booyah!', type: 'tap', cd: 6, icon: '✹', desc: 'Lock on to every foe nearby and fire a volley of mini-rockets. Booyah!', g: { k: 'summon', shape: 'missile', n: 6, speed: 34, dmg: 7, explode: true, aoe: 2, col: CYB, from: 'back', word: ['BOOYAH!', 1.3], pose: ['missiles', 0.5] } },
  cyberFlight: { name: 'Rocket Boots', type: 'toggle', cd: 0.3, icon: '✈', desc: 'Fly on boot thrusters.', g: { k: 'fly', speed: [13, 30], col: CYB } },
  // ----- She-Hulk -----
  objection: { name: 'Objection!', type: 'tap', cd: 4, icon: '⚖', desc: 'Slam the ground and overrule everything around you.', g: { k: 'nova', r: 8, dmg: 11, knock: 16, up: 7, status: 'stun', st: 1.5, col: SHE, slam: true, word: ['OBJECTION!', 1.4], pose: ['slam', 0.5], tone: [T(55, 0.6, 'sawtooth', 0.15)], shake: 0.6 } },
  gammaCombo: { name: 'Gamma Combo', type: 'tap', cd: 0.9, icon: '≡', desc: 'Jab, hook and uppercut that launch the last foe standing.', g: { k: 'combo', n: 3, gap: 0.14, dmg: 6, range: 3.6, last: { dmg: 10, up: 10 }, col: SHE, pose: ['jab', 0.5], poses: ['jab', 'hook', 'upper'] } },
  // ----- Frozone -----
  iceShards: { name: 'Ice Blast', type: 'tap', cd: 0.4, icon: '❄', desc: 'Pull water out of the air and fire it as ice shards that freeze.', g: { k: 'shot', shape: 'shard', n: 3, spread: 0.06, speed: 48, dmg: 3.5, knock: 4, status: 'freeze', st: 1.2, col: FRZ, sigil: ['sigil_frost', 0.9, 'hand', 4], pose: ['palms', 0.3, true], tone: [T(1700, 0.08, 'sine', 0.04)] } },
  frostBarrage: { name: 'Where\'s My Super Suit?', type: 'tap', cd: 9, icon: '✻', desc: 'Freeze every foe around you inside a block of ice.', g: { k: 'nova', r: 10, dmg: 8, knock: 2, status: 'freeze', st: 5, col: FRZ, iceBlocks: true, word: ['FREEZE!', 1.3], sigil: ['sigil_frost', 16, 'ground', 0.8], pose: ['frostnova', 0.5] } },
  // ----- Killer Frost -----
  heatDrain: { name: 'Heat Drain', type: 'hold', cd: 0.4, icon: '❄', desc: 'Hold to drain the warmth out of a foe: it freezes and you heal.', g: { k: 'hbeam', w: 0.06, dmg: 1.4, range: 22, status: 'freeze', st: 1, heal: 0.25, col: KF, pose: 'icebeam' } },
  iceSpears: { name: 'Ice Spears', type: 'tap', cd: 1, icon: '⟶', desc: 'Two jagged ice spears that pin foes in place.', g: { k: 'shot', shape: 'spear', n: 2, gap: 0.12, speed: 60, dmg: 7, knock: 6, status: 'freeze', st: 2.5, col: KF, pose: ['javelin', 0.4, true], tone: [T(1300, 0.15, 'triangle', 0.05)] } },
  blizzard: { name: 'Blizzard', type: 'timed', dur: 9, cd: 22, icon: '🌨', desc: 'A blizzard swirls around you, freezing anything that comes near.', g: { k: 'storm', every: 0.5, r: 12, dmg: 5, status: 'freeze', st: 2, col: KF, hail: true, word: ['FREEZE OVER!', 1.2] } },
  // ----- Rick Sanchez -----
  portalGun: { name: 'Portal Gun', type: 'tap', cd: 0.8, icon: '◎', desc: 'Shoot a green portal and step through it.', g: { k: 'blink', col: RICK, portal: true, pose: ['palm', 0.3], tone: [T(400, 0.2, 'sine', 0.06), T(200, 0.4, 'sine', 0.05)] } },
  portalDrop: { name: 'Portal Drop', type: 'tap', cd: 5, icon: '⊚', desc: 'Open portals under every foe near where you aim: they fall out of the sky.', g: { k: 'lift', r: 8, at: 'aim', up: 0, drop: 14, dmg: 12, delay: 0.8, col: RICK, word: ['WUBBA LUBBA DUB DUB!', 0.9], pose: ['palm', 0.4] } },
  plasmaRifle: { name: 'Plasma Rifle', type: 'tap', cd: 0.35, icon: '●', desc: 'A blob of green plasma.', g: { k: 'shot', shape: 'plasma', speed: 38, dmg: 6, knock: 7, aoe: 1.8, col: RICK, pose: ['palm', 0.25, true], tone: [T(260, 0.15, 'square', 0.05)] } },
  meeseeks: { name: 'Mr. Meeseeks Box', type: 'tap', cd: 12, icon: '☺', desc: 'Press the button: Meeseeks pop out and fling themselves at your foes. "Ooh, can do!"', g: { k: 'summon', shape: 'plasma', n: 5, speed: 18, dmg: 8, scale: 1.4, col: [0.45, 0.75, 1], word: ["I'M MR. MEESEEKS, LOOK AT ME!", 0.8], pose: ['raise', 0.5] } },
  // ----- Nightwing -----
  escrima: { name: 'Escrima Sticks', type: 'tap', cd: 0.6, icon: '⚡', desc: 'Four fast electrified baton strikes.', g: { k: 'combo', n: 4, gap: 0.09, dmg: 4, range: 3.4, status: 'stun', st: 0.6, col: NW, bolts: true, pose: ['jab', 0.45], poses: ['jab', 'hook', 'jab', 'hook'] } },
  wingDings: { name: 'Wing-Dings', type: 'tap', cd: 1, icon: '✦', desc: 'Three blue bird-shaped throwing blades.', g: { k: 'shot', shape: 'wingding', n: 3, spread: 0.1, speed: 40, dmg: 4, knock: 4, status: 'stun', st: 0.8, col: NW, pose: ['batarang', 0.35, true] } },
  acroKick: { name: 'Acrobat Kick', type: 'tap', cd: 1.4, icon: '➶', desc: 'Flip in with a spinning kick.', g: { k: 'dash', t: 0.25, speed: 26, dmg: 8, up: 5, col: NW, pose: ['spinkick', 0.4] } },
  // ----- Robin -----
  boStaff: { name: 'Bo Staff', type: 'tap', cd: 0.7, icon: '—', desc: 'A sweeping staff strike that knocks a crowd down.', g: { k: 'cone', range: 4.5, angle: 1.2, dmg: 7, knock: 10, status: 'stun', st: 0.8, col: ROB, slash: [[1, 0.85, 0.3], 4], pose: ['sweep', 0.4] } },
  birdarang: { name: 'Birdarang', type: 'tap', cd: 0.8, icon: '⋀', desc: 'A red-and-yellow birdarang that bounces between foes.', g: { k: 'shot', shape: 'birdarang', speed: 36, dmg: 5, knock: 4, bounces: 3, status: 'stun', st: 1.5, col: ROB, pose: ['batarang', 0.35, true] } },
  // ----- Vision -----
  mindBeam: { name: 'Mind Stone Beam', type: 'hold', cd: 0.4, icon: '◆', desc: 'Hold to fire a golden beam from the Mind Stone.', g: { k: 'hbeam', w: 0.08, dmg: 3, range: 60, col: VIS, ignite: true, pose: 'stare' } },
  densityDive: { name: 'Density Dive', type: 'tap', cd: 4, icon: '⬇', desc: 'Make yourself diamond-hard and slam down like a meteor.', g: { k: 'nova', r: 7, dmg: 14, knock: 14, status: 'stun', st: 2, col: [0.9, 0.3, 0.35], slam: true, dive: true, word: ['KRRRUNCH!', 1.2], pose: ['slam', 0.5], shake: 0.7 } },
  visionFlight: { name: 'Synthezoid Flight', type: 'toggle', cd: 0.3, icon: '✈', desc: 'Float weightless.', g: { k: 'fly', speed: [12, 30], col: VIS } },
  // ----- Deadpool -----
  katanas: { name: 'Katanas', type: 'tap', cd: 0.5, icon: '⚔', desc: 'Twin katanas: an X-shaped double cut.', g: { k: 'combo', n: 2, gap: 0.12, dmg: 7, range: 3.6, col: [0.9, 0.92, 1], swords: true, pose: ['cross', 0.36, true], poses: ['cross', 'cross2'] } },
  dualPistols: { name: 'Dual Pistols', type: 'tap', cd: 1.2, icon: '⁍', desc: 'Empty both pistols. Bang bang bang bang bang bang.', g: { k: 'shot', shape: 'bullet', n: 6, gap: 0.08, spread: 0.04, speed: 95, dmg: 3, knock: 2, col: [1, 0.8, 0.4], word: ['BLAM BLAM!', 0.9], pose: ['gatling', 0.55], tone: [T(200, 0.05, 'square', 0.06)] } },
  teleBelt: { name: 'Teleport Belt', type: 'tap', cd: 3, icon: '✦', desc: 'Bamf (sort of) behind a foe and stab it. "Did someone order chimichangas?"', g: { k: 'behind', dmg: 11, col: DP, smoke: [[0.4, 0.4, 0.45], [0.8, 0.1, 0.1]], word: ['CHIMICHANGA!', 0.9], pose: ['blinkstrike', 0.3] } },
  grenades: { name: 'Grenade', type: 'tap', cd: 4, icon: '●', desc: 'Lob a grenade that bounces and blows.', g: { k: 'shot', shape: 'grenade', speed: 20, grav: 14, dmg: 14, knock: 14, explode: true, aoe: 4, col: DP, word: ['KABOOM!', 1.2], pose: ['throw', 0.4] } },
  // ----- The Wasp -----
  waspWings: { name: 'Wasp Wings', type: 'toggle', cd: 0.3, icon: '✈', desc: 'Shrink and fly on buzzing wings.', g: { k: 'fly', speed: [12, 28], col: WASP, shrink: 0.35 } },
  waspSting: { name: 'Wasp Sting', type: 'tap', cd: 0.25, icon: '✶', desc: 'Bio-electric stingers from your gauntlets.', g: { k: 'shot', shape: 'sting', n: 2, gap: 0.06, speed: 60, dmg: 3.5, knock: 3, status: 'stun', st: 0.4, col: WASP, pose: ['photon', 0.25, true], tone: [T(1800, 0.05, 'square', 0.03)] } },
  stingSwarm: { name: 'Sting Storm', type: 'tap', cd: 7, icon: '✺', desc: 'A ring of stingers fired out in every direction.', g: { k: 'nova', r: 9, dmg: 9, knock: 8, status: 'stun', st: 1.5, col: WASP, ringShots: 16, word: ['BZZZZT!', 1.1], pose: ['nova', 0.5] } },
  // ----- Namor -----
  ankleWings: { name: 'Ankle Wings', type: 'toggle', cd: 0.3, icon: '✈', desc: 'The wings on your ankles carry you through air and sea.', g: { k: 'fly', speed: [14, 34], col: NAM } },
  imperiusRex: { name: 'Imperius Rex!', type: 'tap', cd: 6, icon: '♛', desc: 'Atlantis\' war cry: a crashing wave of power around you.', g: { k: 'nova', r: 10, dmg: 13, knock: 18, up: 6, col: NAM, water: true, word: ['IMPERIUS REX!', 1.5], sigil: ['ring', 12, 'ground', 0], pose: ['raise', 0.6], shake: 0.6 } },
  krakenCall: { name: 'Call the Deep', type: 'tap', cd: 9, icon: '🦑', desc: 'Sea serpents of water rise and drag every foe near you into a whirlpool.', g: { k: 'lift', r: 12, pull: true, up: 4, dmg: 14, delay: 1.1, col: [0.3, 0.6, 1], water: true, word: ['SPLOOSH!', 1.2], pose: ['tidal', 0.6] } },
  // ----- Kid Flash -----
  speedPunches: { name: 'Speed Punches', type: 'tap', cd: 1.5, icon: '✊', desc: 'Dozens of punches in a second on whatever is in front of you.', g: { k: 'combo', n: 8, gap: 0.04, dmg: 2.2, range: 3.4, col: KID, blur: true, pose: ['jab', 0.4], poses: ['jab', 'hook'] } },
  tornadoSpin: { name: 'Speed Tornado', type: 'tap', cd: 5, icon: '🌪', desc: 'Run in circles so fast you spin up a tornado that throws everything skyward.', g: { k: 'lift', r: 8, up: 13, dmg: 9, delay: 0.8, col: KID, tornado: true, word: ['WHOOOSH!', 1.2], pose: ['spin', 0.8] } },
  // ----- Reverse-Flash -----
  vibratingHand: { name: 'Vibrating Hand', type: 'tap', cd: 3, icon: '✋', desc: 'Phase your vibrating hand straight through a foe.', g: { k: 'dash', t: 0.25, speed: 34, dmg: 18, status: 'stun', st: 2, col: RF, word: ['THROOM!', 1], pose: ['thrust', 0.4], tone: [T(90, 0.5, 'sawtooth', 0.1)] } },
  negativeBolt: { name: 'Negative Lightning', type: 'tap', cd: 2, icon: '↯', desc: 'Red Negative Speed Force lightning hurled from your hand.', g: { k: 'zap', bolt: true, chain: 2, dmg: 10, range: 40, col: RF, pose: ['boltthrow', 0.45] } },
  timeRemnants: { name: 'Time Remnants', type: 'tap', cd: 10, icon: '👥', desc: 'Pull copies of yourself from a second ago: they streak into every foe nearby.', g: { k: 'barrage', n: 6, dmg: 8, col: RF, remnants: true, word: ['ZOOM ZOOM ZOOM', 0.9], pose: ['bamf', 0.4] } },
  // ----- Quicksilver -----
  blurBarrage: { name: 'Blur Barrage', type: 'tap', cd: 5, icon: '≫', desc: 'Zip from foe to foe and hit each one before they can blink.', g: { k: 'barrage', n: 8, dmg: 7, col: QS, word: ['WHOOSH', 0.9], pose: ['rush', 0.4] } },
  sonicRush: { name: 'Sonic Rush', type: 'tap', cd: 1.2, icon: '➤', desc: 'A blur-dash that bowls over everything in your path.', g: { k: 'dash', t: 0.35, speed: 40, dmg: 9, knock: 16, col: QS, boom: true, pose: ['rush', 0.35] } },
};
export const HERO_KITS = {
  raven: { base: 'mystic', name: 'Daughter of Trigon', ab: ['ravenFlight', 'darkBolt', 'shadowPortal', 'soulSelf'], passive: 'Empath: heals slowly. Soul energy drips from your hands.', col: RAV, regen: 2, trail: 'mystic', punch: [3, 6], aura: [RAV, [0.08, 0.02, 0.12]], desc: 'Raven of the Titans. Float on soul energy, hurl black magic, step through pools of shadow, and let your soul-self out as a giant raven. Azarath Metrion Zinthos!', stats: [4, 3, 5, 3, 5] },
  doom: { base: 'mystic', name: 'Monarch of Latveria', ab: ['doomFlight', 'doomBolt', 'doombots', 'doomField'], passive: 'Doom\'s armour: takes less damage.', col: DOOM, armor: 0.7, trail: 'jet', punch: [5, 10], aura: [DOOM, [1, 1, 1]], desc: 'Victor von Doom: genius, sorcerer, king. Jet armour, emerald Doom Bolts that arc through crowds, a squad of exploding Doombots and an impenetrable force field.', stats: [5, 3, 4, 5, 5] },
  loki: { base: 'mystic', name: 'God of Mischief', ab: ['lokiDaggers', 'illusion', 'scepter', 'trickster'], passive: 'Silver-tongued: foes that hit you are sometimes hitting an illusion.', col: LOKI, dodge: 0.25, trail: 'mystic', punch: [3, 6], aura: [LOKI, GOLD], desc: 'Loki, god of mischief. Fan out thrown daggers, scatter illusions of yourself, daze a foe with the scepter and stab them from behind.', stats: [3, 4, 5, 3, 4] },
  scarletwitch: { base: 'mystic', name: 'Chaos Magic', ab: ['witchFloat', 'hexBolt', 'chaosLift', 'noMore'], passive: 'Red mist curls around your fingers.', col: WANDA, trail: 'mystic', punch: [2, 6], aura: [WANDA, [0.5, 0, 0.1]], desc: 'Wanda Maximoff. Float on chaos magic, throw homing hex bolts, lift a whole crowd with telekinesis and rewrite reality with a word.', stats: [5, 3, 4, 2, 5] },
  shazam: { base: 'thunder', name: 'Champion of Magic', ab: ['championFlight', 'magicLightning', 'thunderStrike', 'shazamCall'], passive: 'Gold magic lightning crackles around you.', col: GOLD, prop: '', trail: 'storm', punch: [6, 14], aura: [GOLD, [1, 1, 1]], desc: 'Say the word! Flight of Mercury, magic lightning from your fingers, the wizard\'s lightning from the sky, and SHAZAM! to power up with the might of the gods.', stats: [5, 4, 4, 5, 4] },
  miles: { base: 'spider', name: 'Venom Powers', ab: ['webSwing', 'venomStrike', 'camo', 'venomBlast'], passive: 'Spider-sense, plus bio-electric fists.', col: MILES, punch: [4, 8], aura: [MILES, [1, 1, 1]], zap: true, desc: 'Miles Morales. Web-swing, punch with Venom Strikes, turn invisible with camouflage and let it all out in a Venom Blast.', stats: [4, 4, 5, 3, 3] },
  gwen: { base: 'spider', name: 'Ghost-Spider', ab: ['webSwing', 'webShot', 'gwenKick', 'webBarrage'], passive: 'Spider-sense and ballet-dancer agility.', col: GWEN, punch: [3, 9], desc: 'Gwen Stacy. Swing, web up foes, flip-kick them into the air and pin them with a barrage of webs.', stats: [3, 5, 5, 3, 3] },
  venom: { base: 'spider', name: 'Symbiote', ab: ['webSwing', 'tendrilWhip', 'tendrilGrab', 'weAreVenom'], passive: 'Huge symbiote fists. Spider-sense never fails you.', col: VEN, punch: [6, 12], desc: 'Venom. Swing on symbiote webbing, lash crowds with tendrils, yank foes in, and let the symbiote take over: WE ARE VENOM.', stats: [5, 3, 4, 5, 2] },
  supergirl: { base: 'kryptonian', name: 'Maid of Might', ab: ['flight', 'heatVision', 'kryptonPunch', 'solarFlare'], passive: 'Super-strong punches. No fall damage.', col: SG, desc: 'Kara Zor-El. Fly, burn with heat vision, smash foes into orbit and release a solar flare.', stats: [5, 5, 5, 4, 4] },
  warmachine: { base: 'armor', name: 'War Machine Armour', ab: ['jetFlight', 'minigun', 'shoulderCannon', 'warBarrage'], passive: 'Heavy armour: takes less damage.', col: WM, armor: 0.75, desc: 'James Rhodes. The armour with everything: a shoulder minigun, an explosive cannon and a rocket barrage.', stats: [5, 3, 4, 5, 5] },
  cyborg: { base: 'armor', name: 'Cybernetics', ab: ['cyberFlight', 'sonicCannon', 'boomTube', 'booyah'], passive: 'Machine body: takes less damage.', col: CYB, armor: 0.8, desc: 'Victor Stone. Rocket boots, a sonic arm cannon, Boom Tubes across the map and a volley of mini-rockets. Booyah!', stats: [4, 3, 5, 4, 5] },
  shehulk: { base: 'hulk', name: 'Gamma Lawyer', ab: ['megaLeap', 'gammaCombo', 'objection', 'boulder'], passive: 'Smashes any block. Keeps her cool: always in control.', col: SHE, desc: 'Jennifer Walters. Leap across valleys, land a gamma combo, and OBJECTION! the whole room off its feet.', stats: [5, 3, 3, 5, 2] },
  frozone: { base: 'cryo', name: 'Ice Maker', ab: ['iceSlide', 'iceShards', 'iceWall', 'frostBarrage'], passive: 'Walks on ice without slipping.', col: FRZ, desc: 'Lucius Best. Skate on ice slides, fire freezing shards, raise walls, and freeze everyone in sight.', stats: [3, 5, 4, 3, 4] },
  killerfrost: { base: 'cryo', name: 'Ice Queen', ab: ['iceSlide', 'heatDrain', 'iceSpears', 'blizzard'], passive: 'Draining heat heals you.', col: KF, desc: 'Killer Frost. Ride the ice, drain the heat from foes to heal, pin them with ice spears and bring a blizzard.', stats: [4, 4, 4, 3, 4] },
  rick: { base: 'teleporter', name: 'Smartest Man Alive', ab: ['portalGun', 'plasmaRifle', 'portalDrop', 'meeseeks'], passive: 'Portal fluid in your veins: you climb anything.', col: RICK, punch: [2, 5], desc: 'Rick Sanchez. The portal gun, a plasma rifle, portals that drop foes out of the sky and a box of Mr. Meeseeks.', stats: [3, 4, 5, 2, 5] },
  nightwing: { base: 'gadgets', name: 'Blüdhaven\'s Protector', ab: ['grapple', 'escrima', 'wingDings', 'acroKick'], passive: 'Acrobat: glide and never take fall damage.', col: NW, punch: [5, 9], desc: 'Dick Grayson. Grapple, electrified escrima sticks, Wing-Dings and acrobatic flip kicks.', stats: [3, 5, 5, 3, 3] },
  robin: { base: 'gadgets', name: 'Boy Wonder', ab: ['grapple', 'boStaff', 'birdarang', 'smokeBomb'], passive: 'Cape glide: hold Space while falling.', col: ROB, punch: [4, 8], desc: 'Robin. Grapple, sweep crowds with the bo staff, bounce birdarangs between foes and vanish in smoke.', stats: [3, 4, 5, 3, 3] },
  vision: { base: 'cosmic', name: 'Synthezoid', ab: ['visionFlight', 'mindBeam', 'phase', 'densityDive'], passive: 'Synthetic body: repairs itself.', col: VIS, desc: 'Vision. Float, fire the Mind Stone, phase through walls and turn diamond-dense to crash down on foes.', stats: [5, 3, 5, 5, 4] },
  deadpool: { base: 'claws', name: 'Merc with a Mouth', ab: ['katanas', 'dualPistols', 'teleBelt', 'grenades'], passive: 'Healing factor: you regenerate fast. Maximum effort.', col: DP, prop: 'katana', punch: [4, 7], desc: 'Deadpool. Twin katanas, two pistols, a teleport belt that mostly works and a grenade or six. Maximum effort!', stats: [4, 4, 4, 5, 3] },
  wasp: { base: 'sizeshift', name: 'Size and Sting', ab: ['waspWings', 'shrink', 'waspSting', 'stingSwarm'], passive: 'Tiny but stings like a giant.', col: WASP, punch: [3, 6], desc: 'Janet van Dyne. Shrink and fly on wasp wings, zap foes with stingers and fire a storm of them all around.', stats: [3, 5, 5, 2, 3] },
  namor: { base: 'ocean', name: 'The Sub-Mariner', ab: ['ankleWings', 'trident', 'krakenCall', 'imperiusRex'], passive: 'Breathes underwater, stronger in the sea.', col: NAM, punch: [6, 12], desc: 'Namor, king of Atlantis. Fly on ankle wings, throw the trident, call the deep to drag foes in, and IMPERIUS REX!', stats: [5, 4, 4, 5, 3] },
  kidflash: { base: 'speedster', name: 'Kid Flash', ab: ['speedForce', 'speedPunches', 'tornadoSpin', 'timeSlow'], passive: 'Punches at full speed hit like a truck.', col: KID, trail: 'speed', desc: 'Wally West. Run, throw a hundred punches a second, spin up a tornado and slow time.', stats: [3, 5, 4, 2, 3] },
  reverseflash: { base: 'speedster', name: 'Negative Speed Force', ab: ['speedForce', 'vibratingHand', 'negativeBolt', 'timeRemnants'], passive: 'Red lightning everywhere you go.', col: RF, trail: 'speed', desc: 'Eobard Thawne. Red lightning, the vibrating hand through the chest, negative bolts and time remnants of yourself.', stats: [4, 5, 4, 3, 3] },
  quicksilver: { base: 'speedster', name: 'Mutant Speed', ab: ['speedForce', 'sonicRush', 'blurBarrage', 'timeSlow'], passive: 'Punches at full speed hit like a truck.', col: QS, trail: 'speed', desc: 'Pietro Maximoff. Run, bowl over a crowd in one rush, hit everyone before they blink and see the world in slow motion.', stats: [3, 5, 4, 2, 2] },
};
// Beams held from the hand: [colour, width, range].
export const HERO_BEAMS = Object.fromEntries(Object.entries(HERO_AB).filter(([, v]) => v.g && v.g.k === 'hbeam').map(([k, v]) => [k, [v.g.col, v.g.w || 0.06, v.g.range || 40]]));
// Strike poses: [pose, seconds, mirror on alternate presses].
export const HERO_ACT = Object.fromEntries(Object.entries(HERO_AB).filter(([, v]) => v.g && Array.isArray(v.g.pose)).map(([k, v]) => [k, v.g.pose]));
export const HERO_HOLD = Object.fromEntries(Object.entries(HERO_AB).filter(([, v]) => v.g && typeof v.g.pose === 'string').map(([k, v]) => [k, v.g.pose]));
export const HERO_FLY = new Set(Object.entries(HERO_AB).filter(([, v]) => v.g && v.g.k === 'fly').map(([k]) => k));

// ---------- the engine ----------
export function installHeroes(P) {
  const proto = P.prototype;
  for (const [name, def] of Object.entries(HERO_AB)) if (def.type === 'tap' && !proto[name]) proto[name] = function () { return this.gen(name); };

  // Live, non-friendly foes near a point.
  proto.foes = function (x, y, z, r) { const c = this.ctx; return c.mobsNear(x, y, z, r).filter(m => !(m.info && m.info.npc) && !(m.deadT >= 0) && !m.dead && !m.tame && m !== (c.riding && c.riding())); };
  proto.genFx = function (g, col, at) {
    const c = this.ctx, p = c.player(), q = p.pos, d = c.dir();
    if (g.word) { const P = at || c.eye().addScaledVector(d, 4).add(V3(0, 0.9, 0)); this.vis('word', [P.x, P.y, P.z, g.word[0], col, g.word[1] || 1]); }
    if (g.sigil) {
      const [n, size, where, spin] = g.sigil; let P, o = { spin: spin ?? 1, dur: where === 'hand' ? 0.35 : 0.9 };
      if (where === 'hand') { P = c.handPos(); o.n = [d.x, d.y, d.z]; } else if (where === 'face') { P = c.eye().addScaledVector(d, 1.2); o.n = [d.x, d.y, d.z]; } else if (where === 'aim') { const a = this.aim(60).point; P = V3(a.x, a.y + 0.1, a.z); } else P = V3(q.x, q.y + 0.08, q.z);
      this.vis('sigil', [P.x, P.y, P.z, n, col, size, o]);
    }
    if (g.tone) for (const t of g.tone) playTone(...t);
    if (g.shake) c.shake(g.shake);
  };
  // Fire one tap ability.
  proto.gen = function (name) {
    const def = HERO_AB[name], g = def.g, c = this.ctx, p = c.player(), q = p.pos, col = g.col || this.color;
    let ok = true;
    switch (g.k) {
      case 'shot': this.genShot(g, col); break;
      case 'zap': ok = this.genZap(g, col); break;
      case 'nova': this.genNova(g, col); break;
      case 'dash': this.genDash(g, col); break;
      case 'blink': this.genBlink(g, col); break;
      case 'behind': ok = this.genBehind(g, col); break;
      case 'barrage': ok = this.genBarrage(g, col); break;
      case 'lift': ok = this.genLift(g, col); break;
      case 'summon': this.genSummon(g, col); break;
      case 'combo': this.genCombo(g, col); break;
      case 'cone': this.genCone(g, col); break;
      case 'sky': this.genSky(g, col); break;
    }
    if (ok === false) return false;
    this.genFx(g, col);
    if (!g.pose) this.castT = Math.max(this.castT, 0.3);
    return ok;
  };
  proto.genShot = function (g, col) {
    const c = this.ctx, n = g.n || 1, aimT = this.assisting ? this.tgt : null, base = c.dir().clone(); // keep the aim assist for shots fired a moment later
    for (let i = 0; i < n; i++) c.fx.after(i * (g.gap || 0), () => {
      const d = (aimT ? (() => { const e = c.eye(); return V3(aimT.pos.x - e.x, aimT.pos.y + (aimT.h || 1.6) * 0.55 - e.y, aimT.pos.z - e.z).normalize(); })() : i ? c.dir().clone() : base.clone());
      if (n > 1 && g.spread) d.applyAxisAngle(UP, (i - (n - 1) / 2) * g.spread);
      else if (g.spread) d.add(V3(rnd(g.spread), rnd(g.spread), rnd(g.spread))).normalize();
      let target = aimT;
      if (g.homing && !target) { const p = c.player(), fs = this.foes(p.pos.x, p.pos.y, p.pos.z, 35).filter(m => m.pos.clone().sub(p.pos).normalize().dot(d) > 0.5); target = this.tgt || fs.sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0] || null; }
      const spec = { speed: g.speed || 40, dmg: g.dmg || 5, knock: g.knock ?? 6, col, d, o: c.handPos(), scale: g.scale, grav: g.grav, aoe: g.aoe, explode: g.explode, status: g.status, statusT: g.st, bounces: g.bounces, life: g.life || 3 };
      if (target) Object.assign(spec, { homing: true, target, homeK: 3 });
      if (g.pull) spec.pull = () => c.player().pos.clone().add(V3(0, 1, 0));
      if (g.pierce) { // flies through everything in a line, hitting each foe once
        const P = c.handPos(), hit = new Set(), v = d.clone().multiplyScalar(spec.speed);
        this.shoot(g.shape, { ...spec, dmg: 0, knock: 0, life: 1.4 });
        for (let k = 1; k <= 10; k++) c.fx.after(k * 0.06, () => {
          const at = P.clone().addScaledVector(v, k * 0.06);
          for (const m of this.foes(at.x, at.y, at.z, 2.6 * (g.scale || 1))) if (!hit.has(m)) { hit.add(m); c.hitMob(m, g.dmg, g.knock ?? 8, [at.x - d.x, at.y, at.z - d.z]); if (g.status) c.statusMob(m, g.status, g.st || 2); this.vis('burst', [m.pos.x, m.pos.y + 1, m.pos.z, [col, [0.05, 0.02, 0.08]], 18, 4, { life: 0.4 }]); }
        });
      } else this.shoot(g.shape, spec);
      if (g.tone && i > 0) playTone(...g.tone[0]);
    });
  };
  // Instant lightning or beam from the hand; `chain` forks it on to more foes.
  proto.genZap = function (g, col) {
    const c = this.ctx, h = c.handPos(), a = this.aim(g.range || 45);
    let m = a.mob || this.tgt;
    const draw = (A, B) => g.bolt ? this.vis('bolt', [A.x, A.y, A.z, B.x, B.y, B.z, col, 0.22, 0.45, 2, 0.08]) : this.vis('beam', [A.x, A.y, A.z, B.x, B.y, B.z, col, g.w || 0.08, 0.25]);
    if (!m) { draw(h, a.point); this.vis('burst', [a.point.x, a.point.y, a.point.z, [col, [1, 1, 1]], 16, 4, { life: 0.35 }]); return true; }
    const hit = new Set(); let from = h, cur = m, dmg = g.dmg;
    for (let i = 0; i < (g.chain || 1) && cur; i++) {
      const T = V3(cur.pos.x, cur.pos.y + (cur.h || 1.6) * 0.55, cur.pos.z), F = from.clone(), mob = cur, k = dmg;
      c.fx.after(i * 0.07, () => { draw(F, T); c.hitMob(mob, k, 6, [F.x, F.y, F.z]); if (g.status) c.statusMob(mob, g.status, g.st || 1); this.vis('burst', [T.x, T.y, T.z, [col, [1, 1, 1]], 14, 4, { life: 0.3 }]); });
      hit.add(cur); from = T; dmg *= 0.8;
      cur = this.foes(T.x, T.y, T.z, 10).filter(n => !hit.has(n)).sort((x, y) => x.pos.distanceTo(T) - y.pos.distanceTo(T))[0];
    }
    return true;
  };
  proto.genNova = function (g, col) {
    const c = this.ctx, p = c.player();
    if (g.dive && !p.onGround) { p.vel.y = -40; }
    const go = () => {
      const q = p.pos.clone(), r = g.r || 8;
      this.vis('ring', [q.x, q.y + 0.2, q.z, col, r, 0.6]); this.vis('shell', [q.x, q.y + 1, q.z, col, r * 0.8, 0.45, 0.35]);
      this.vis('burst', [q.x, q.y + 1, q.z, [col, [1, 1, 1]], 60, r, { grav: 1, drag: 2, life: 0.8 }]);
      if (g.slam) this.vis('slam', [q.x, q.y, q.z, r / 7]);
      if (g.water) this.vis('puffs', [q.x, q.y + 0.6, q.z, [[0.85, 0.95, 1], [0.45, 0.75, 1]], 24, r * 0.6, { size: 1.4, life: 1.1, grav: 3, up: 3, alpha: 0.6, spread: 2 }]);
      if (g.bolts) for (let i = 0; i < g.bolts; i++) { const a = Math.random() * 6.28, L = r * (0.5 + Math.random() * 0.5); this.vis('bolt', [q.x, q.y + 1, q.z, q.x + Math.cos(a) * L, q.y + 0.3 + Math.random(), q.z + Math.sin(a) * L, col, 0.15, 0.4, 1, 0.06]); }
      if (g.ringShots) for (let i = 0; i < g.ringShots; i++) { const a = i / g.ringShots * 6.28; this.shoot('sting', { o: q.clone().add(V3(0, 1.1, 0)), d: V3(Math.cos(a), 0, Math.sin(a)), speed: 40, dmg: 0, knock: 0, col, life: 0.4 }); }
      for (const m of this.foes(q.x, q.y + 1, q.z, r)) {
        c.hitMob(m, g.dmg, g.knock ?? 10, [q.x, q.y - 0.5, q.z]); if (g.status) c.statusMob(m, g.status, g.st || 2);
        if (g.up && m.vel) m.vel.y = g.up;
        if (g.iceBlocks) this.encase(m);
      }
      if (g.iceBlocks) this.vis('puffs', [q.x, q.y + 0.4, q.z, [[0.88, 0.95, 1], [1, 1, 1]], 24, r * 0.5, { size: 1.2, life: 1.3, alpha: 0.55, spread: 2 }]);
      c.fovKick(8);
    };
    if (g.delay) { this.vis('shell', [p.pos.x, p.pos.y + 1, p.pos.z, col, 2, g.delay, 0.5]); c.fx.after(g.delay, go); } else go();
  };
  // Lock a foe in a block of ice (Frozone): ice blocks round it that melt away later.
  proto.encase = function (m) {
    const c = this.ctx, w = c.world(), x0 = Math.floor(m.pos.x), y0 = Math.floor(m.pos.y), z0 = Math.floor(m.pos.z), placed = [];
    const ICE = B.PACKED_ICE;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let dy = 0; dy <= Math.ceil(m.h || 1.6); dy++) {
      if (dx === 0 && dz === 0 && dy < Math.ceil(m.h || 1.6)) continue;
      if (Math.abs(dx) + Math.abs(dz) === 2 && dy > 0) continue;
      const x = x0 + dx, y = y0 + dy, z = z0 + dz; if (w.getBlock(x, y, z) === 0) { c.setBlock(x, y, z, ICE); placed.push([x, y, z]); }
    }
    c.fx.after(6, () => { for (const [x, y, z] of placed) if (w.getBlock(x, y, z) === ICE) c.setBlock(x, y, z, 0); });
  };
  proto.genDash = function (g, col) {
    const c = this.ctx, p = c.player(), d = c.dir();
    let dir = V3(d.x, 0, d.z).normalize();
    const t = this.tgt; if (t) { dir = V3(t.pos.x - p.pos.x, 0, t.pos.z - p.pos.z); if (dir.lengthSq() > 0.01) dir.normalize(); }
    this.gdash = { t: g.t || 0.3, dir, speed: g.speed || 26, hit: new Set(), g, col };
    if (g.boom) this.vis('boom', [p.pos.x, p.pos.y + 1, p.pos.z, dir.x, 0, dir.z]);
    c.fovKick(10); this.vis('ring', [p.pos.x, p.pos.y + 0.1, p.pos.z, col, 2, 0.25]);
  };
  proto.gdashTick = function (dt) {
    const D = this.gdash, c = this.ctx, p = c.player(), g = D.g;
    D.t -= dt; p.vel.x = D.dir.x * D.speed; p.vel.z = D.dir.z * D.speed; if (p.vel.y < 0 && !p.flying) p.vel.y *= 0.5;
    for (let i = 0; i < 3; i++) c.fx.emit({ x: p.pos.x + rnd(0.4), y: p.pos.y + 0.3 + Math.random() * 1.5, z: p.pos.z + rnd(0.4), vx: -D.dir.x * 8, vy: rnd(1), vz: -D.dir.z * 8, life: 0.25, color: i ? D.col : [1, 1, 1], grav: 0, drag: 2, glow: true });
    if (!(c.fp && c.fp()) && Math.random() < 0.5) c.ghost();
    for (const m of this.foes(p.pos.x + D.dir.x, p.pos.y + 1, p.pos.z + D.dir.z, 2.2)) if (!D.hit.has(m)) {
      D.hit.add(m); c.hitMob(m, g.dmg, g.knock ?? 12, [p.pos.x, p.pos.y, p.pos.z]); if (g.status) c.statusMob(m, g.status, g.st || 1);
      if (g.up && m.vel) m.vel.y = g.up;
      const P = V3(m.pos.x, m.pos.y + (m.h || 1.6) * 0.6, m.pos.z);
      this.vis('burst', [P.x, P.y, P.z, [D.col, [1, 1, 1]], 24, 6, { life: 0.35 }]); this.vis('ring', [P.x, P.y, P.z, D.col, 2, 0.25]);
      this.vis('slash', [P.x, P.y, P.z, D.dir.x, 0, D.dir.z, -D.dir.z, 0.4, D.dir.x, D.col, 2.4, 0.2]);
      if (c.hitstop) c.hitstop(0.06); c.shake(0.25); playSound('stone', 'hit');
      if (!g.through) { D.t = Math.min(D.t, 0.05); }
    }
    if (D.t <= 0) { this.gdash = null; p.vel.x *= 0.3; p.vel.z *= 0.3; }
  };
  proto.genBlink = function (g, col) {
    const c = this.ctx, p = c.player(), from = p.pos.clone();
    const smoke = g.smoke;
    this.blink();
    const to = p.pos.clone();
    for (const P of [from, to]) {
      if (smoke) this.vis('puffs', [P.x, P.y + 1, P.z, smoke, 14, 1.6, { size: 1.1, life: 1.5 }]);
      if (g.portal) { this.vis('sigil', [P.x, P.y + 1.1, P.z, 'sigil_vortex', col, 2.6, { n: [Math.sin(p.yaw), 0, Math.cos(p.yaw)], spin: 6, dur: 0.8 }]); this.vis('burst', [P.x, P.y + 1.1, P.z, [col, [0.85, 1, 0.6]], 30, 3, { grav: 0, drag: 2, life: 0.6 }]); }
      if (g.tube) { this.vis('shell', [P.x, P.y + 1, P.z, [1, 1, 1], 3, 0.35, 0.7]); this.vis('ring', [P.x, P.y + 1, P.z, [0.8, 0.9, 1], 3, 0.4]); }
    }
  };
  proto.genBehind = function (g, col) {
    const c = this.ctx, p = c.player(), a = this.aim(25);
    let m = a.mob || this.tgt; if (!m) m = this.foes(p.pos.x, p.pos.y, p.pos.z, 20).find(n => n.pos.clone().sub(p.pos).normalize().dot(c.dir()) > 0.7);
    if (!m) { c.toast('No target in sight'); return false; }
    const from = p.pos.clone(), away = m.pos.clone().sub(p.pos); away.y = 0; away.normalize();
    const to = m.pos.clone().addScaledVector(away, (m.w || 1) / 2 + 1); to.y = m.pos.y;
    for (let k = 0; k < 3 && p.collides(c.world(), to.x, to.y, to.z); k++) to.y += 1;
    if (g.smoke) for (const P of [from, to]) this.vis('puffs', [P.x, P.y + 1, P.z, g.smoke, 12, 1.5, { size: 1, life: 1.3 }]);
    c.ghost(); p.pos.copy(to); p.vel.set(0, 0, 0); p.yaw = Math.atan2(-(m.pos.x - to.x), -(m.pos.z - to.z));
    c.fx.after(0.08, () => { const P = V3(m.pos.x, m.pos.y + (m.h || 1.6) * 0.6, m.pos.z); c.hitMob(m, g.dmg, 9, [to.x, to.y, to.z]); c.statusMob(m, 'stun', 1.5); this.vis('slash', [P.x, P.y, P.z, -away.x, 0, -away.z, away.z, -0.6, -away.x, col, 2.6, 0.22]); this.vis('burst', [P.x, P.y, P.z, [col, [1, 1, 1]], 18, 4, { life: 0.3 }]); playSound('stone', 'hit'); });
    return true;
  };
  // Hit up to n foes one after another: a blur (speedsters) or copies of yourself (time remnants).
  proto.genBarrage = function (g, col) {
    const c = this.ctx, p = c.player(), ms = this.foes(p.pos.x, p.pos.y, p.pos.z, 20).slice(0, g.n || 5);
    if (!ms.length) { c.toast('No foes close enough'); return false; }
    if (g.remnants) {
      ms.forEach((m, i) => { const a = p.yaw + (i - ms.length / 2) * 0.5; this.clones.spawn(c, { pos: p.pos.clone().add(V3(-Math.sin(a) * 1.5, 0, -Math.cos(a) * 1.5)), yaw: p.yaw, target: m, life: 2.2, speed: 34, poses: ['jab', 'hook', 'upper'], every: 0.22, poof: [col, [0.3, 0.05, 0.05]], hit: (t, k) => { c.hitMob(t, g.dmg / 2, 8, [k.pos.x, k.pos.y, k.pos.z]); c.statusMob(t, 'stun', 0.6); this.vis('bolt', [k.pos.x, k.pos.y + 1, k.pos.z, t.pos.x, t.pos.y + 1, t.pos.z, col, 0.1, 0.25, 1, 0.05]); playSound('stone', 'hit'); } }); });
      ms.forEach((m, i) => c.fx.after(i * 0.08, () => { // a red streak of you from a second ago into each foe
        const s = p.pos.clone().add(V3(rnd(3), 1, rnd(3))), t = V3(m.pos.x, m.pos.y + 1, m.pos.z);
        this.vis('beam', [s.x, s.y, s.z, t.x, t.y, t.z, col, 0.25, 0.3]); this.vis('bolt', [s.x, s.y, s.z, t.x, t.y, t.z, col, 0.15, 0.4, 1, 0.06]);
        c.hitMob(m, g.dmg, 10, [s.x, s.y, s.z]); c.statusMob(m, 'stun', 1); this.vis('burst', [t.x, t.y, t.z, [col, [1, 1, 1]], 18, 4, { life: 0.3 }]);
        if (c.afterImages && c.model) c.afterImages.spawn(c.model, col);
      }));
      return true;
    }
    const home = p.pos.clone();
    ms.forEach((m, i) => c.fx.after(i * 0.1, () => {
      if (m.deadT >= 0) return;
      const away = p.pos.clone().sub(m.pos); away.y = 0; if (away.lengthSq() < 0.01) away.set(1, 0, 0); away.normalize();
      const to = m.pos.clone().addScaledVector(away, (m.w || 1) / 2 + 0.9); to.y = m.pos.y;
      for (let k = 0; k < 3 && p.collides(c.world(), to.x, to.y, to.z); k++) to.y += 1;
      this.vis('beam', [p.pos.x, p.pos.y + 1, p.pos.z, to.x, to.y + 1, to.z, col, 0.18, 0.25]);
      c.ghost(); p.pos.copy(to); p.vel.set(0, 0, 0); p.yaw = Math.atan2(-(m.pos.x - to.x), -(m.pos.z - to.z));
      c.hitMob(m, g.dmg, 9, [to.x, to.y, to.z]); c.statusMob(m, 'stun', 1);
      this.vis('burst', [m.pos.x, m.pos.y + 1, m.pos.z, [col, [1, 1, 1]], 14, 4, { life: 0.3 }]); playSound('stone', 'hit');
      this.castPose = i % 2 ? 'jab' : 'hook'; this.castT = 0.15;
    }));
    c.fx.after(ms.length * 0.1 + 0.05, () => { if (p.pos.distanceTo(home) < 30) { this.vis('beam', [p.pos.x, p.pos.y + 1, p.pos.z, home.x, home.y + 1, home.z, col, 0.18, 0.25]); } });
    return true;
  };
  // Raise foes into the air (telekinesis, a tornado, portals above them...) then bring them down hard.
  proto.genLift = function (g, col) {
    const c = this.ctx, p = c.player(), at = g.at === 'aim' ? this.aim(50).point : p.pos.clone();
    const ms = this.foes(at.x, at.y + 1, at.z, g.r || 10);
    if (!ms.length) { c.toast('No foes in range'); return false; }
    for (const m of ms) {
      c.statusMob(m, 'stun', (g.delay || 1) + 1);
      if (g.drop) { // Rick: a portal opens under it and it falls out of one high above
        const P = V3(m.pos.x, m.pos.y + 0.1, m.pos.z);
        this.vis('sigil', [P.x, P.y, P.z, 'sigil_vortex', col, 2.6, { spin: 6, dur: 0.6 }]);
        c.fx.after(0.3, () => { m.pos.y += g.drop; if (m.vel) m.vel.y = -2; const Q = V3(m.pos.x, m.pos.y + 1, m.pos.z); this.vis('sigil', [Q.x, Q.y + 1, Q.z, 'sigil_vortex', col, 2.6, { spin: -6, dur: 0.8 }]); });
      } else if (g.pull) { const to = p.pos.clone().sub(m.pos); to.y = 0; const L = to.length() || 1; if (m.vel) { m.vel.x = to.x / L * 9; m.vel.z = to.z / L * 9; m.vel.y = g.up || 5; } }
      else if (m.vel) m.vel.y = g.up || 9;
      const P = V3(m.pos.x, m.pos.y + 1, m.pos.z);
      this.vis('burst', [P.x, P.y, P.z, [col, [1, 1, 1]], 16, 2, { grav: -2, drag: 2, life: 0.8 }]);
      if (g.water) this.vis('puffs', [P.x, P.y - 0.5, P.z, [[0.85, 0.95, 1], [0.4, 0.7, 1]], 8, 2, { size: 1.2, life: 1, up: 4, grav: 4, alpha: 0.6 }]);
      if (!g.drop && !g.tornado) this.vis('shell', [P.x, P.y, P.z, col, 1.6, g.delay || 1, 0.3]);
    }
    if (g.tornado) for (let i = 0; i < 18; i++) c.fx.after(i * 0.05, () => { const a = i * 0.9, r = 2 + i * 0.25; this.vis('puffs', [at.x + Math.cos(a) * r, at.y + 0.5 + i * 0.25, at.z + Math.sin(a) * r, [[0.9, 0.92, 1], [0.75, 0.78, 0.85]], 2, 3, { size: 1, life: 0.7, alpha: 0.45 }]); if (i % 3 === 0) this.vis('bolt', [at.x, at.y + 1, at.z, at.x + Math.cos(a) * r, at.y + 1 + i * 0.2, at.z + Math.sin(a) * r, col, 0.1, 0.3, 0, 0.05]); });
    c.fx.after(g.delay || 1, () => {
      for (const m of ms) { if (m.deadT >= 0) continue; if (m.vel) m.vel.y = -18; c.hitMob(m, g.dmg, 4, [m.pos.x, m.pos.y + 3, m.pos.z]); const P = V3(m.pos.x, m.pos.y, m.pos.z); this.vis('ring', [P.x, P.y + 0.2, P.z, col, 3, 0.4]); this.vis('burst', [P.x, P.y + 0.5, P.z, [col, [0.6, 0.55, 0.5]], 20, 5, { grav: 8, life: 0.6 }]); }
      c.shake(0.5); playTone(60, 0.5, 'sawtooth', 0.12);
    });
    return true;
  };
  // Things that fly out from around you and hunt one foe each (Doombots, rockets, Meeseeks).
  proto.genSummon = function (g, col) {
    const c = this.ctx, p = c.player(), q = p.pos, fs = this.foes(q.x, q.y, q.z, 40);
    for (let i = 0; i < (g.n || 3); i++) c.fx.after(i * 0.12, () => {
      const a = p.yaw + (i - (g.n - 1) / 2) * 0.6, o = g.from === 'back' ? q.clone().add(V3(Math.sin(p.yaw) * 0.4 + Math.cos(p.yaw) * (i % 2 ? 0.4 : -0.4), 1.8, Math.cos(p.yaw) * 0.4 - Math.sin(p.yaw) * (i % 2 ? 0.4 : -0.4))) : q.clone().add(V3(-Math.sin(a) * 1.4, 0.8, -Math.cos(a) * 1.4));
      const t = fs.length ? fs[i % fs.length] : null, d = t ? V3(t.pos.x - o.x, t.pos.y + 1 - o.y, t.pos.z - o.z).normalize() : c.dir().clone().add(V3(rnd(0.3), 0.3, rnd(0.3))).normalize();
      if (g.from !== 'back') this.vis('sigil', [o.x, o.y - 0.7, o.z, 'sigil_vortex', col, 1.4, { spin: 5, dur: 0.5 }]);
      this.shoot(g.shape, { o, d, speed: g.speed || 20, dmg: g.dmg || 8, knock: 10, explode: g.explode, aoe: g.aoe, col, scale: g.scale, life: 4, homing: !!t, target: t, homeK: 2.5 });
    });
  };
  // A quick melee string: each hit swings a slash arc and hits what's in front of you.
  proto.genCombo = function (g, col) {
    const c = this.ctx, p = c.player(), n = g.n || 3;
    for (let i = 0; i < n; i++) c.fx.after(i * (g.gap || 0.12), () => {
      const d = c.dir(), f = V3(d.x, 0, d.z).normalize(), r = V3(-f.z, 0, f.x), last = g.last && i === n - 1;
      p.vel.x += f.x * 3; p.vel.z += f.z * 3;
      const P = c.eye().addScaledVector(d, 1.3).add(V3(0, -0.2, 0)), s = i % 2 ? -1 : 1;
      if (g.swords) for (const t of [1, -1]) this.vis('slash', [P.x, P.y, P.z, f.x, 0, f.z, r.x * t, -0.9, r.z * t, col, 2.6, 0.22]);
      else this.vis('slash', [P.x, P.y, P.z, f.x, 0, f.z, r.x * s, last ? 1 : -0.3, r.z * s, col, last ? 2.8 : 1.9, 0.18]);
      if (g.blur && !(c.fp && c.fp())) c.ghost();
      let any = false;
      this.cone(g.range || 3.5, 0.8, m => {
        if (m.info && m.info.npc) return; any = true;
        c.hitMob(m, last ? g.last.dmg : g.dmg, last ? 12 : 3, [p.pos.x, p.pos.y, p.pos.z]); if (g.status) c.statusMob(m, g.status, g.st || 0.5);
        if (last && g.last.up && m.vel) m.vel.y = g.last.up;
        const M = V3(m.pos.x, m.pos.y + (m.h || 1.6) * 0.6, m.pos.z);
        this.vis('burst', [M.x, M.y, M.z, [col, [1, 1, 1]], 10, 3, { life: 0.25 }]);
        if (g.bolts) this.vis('bolt', [P.x, P.y, P.z, M.x, M.y, M.z, col, 0.1, 0.25, 1, 0.05]);
      });
      if (any) { playSound('stone', 'hit'); c.shake(0.1); }
      playTone(300 + i * 80, 0.06, 'square', 0.04);
      if (g.poses) { this.castPose = g.poses[i % g.poses.length]; this.castT = (g.gap || 0.12) + 0.12; }
    });
  };
  proto.genCone = function (g, col) {
    const c = this.ctx, p = c.player(), d = c.dir(), f = V3(d.x, 0, d.z).normalize(), r = V3(-f.z, 0, f.x);
    const P = c.eye().addScaledVector(d, 2).add(V3(0, -0.3, 0));
    if (g.slash) { this.vis('slash', [P.x, P.y, P.z, f.x, 0, f.z, r.x, -0.2, r.z, g.slash[0], g.slash[1], 0.28]); this.vis('slash', [P.x, P.y + 0.3, P.z, f.x, 0, f.z, -r.x, -0.4, -r.z, col, g.slash[1] * 0.8, 0.3]); }
    this.cone(g.range || 6, g.angle || 0.8, m => { if (m.info && m.info.npc) return; c.hitMob(m, g.dmg, g.knock ?? 8, [p.pos.x, p.pos.y, p.pos.z]); if (g.status) c.statusMob(m, g.status, g.st || 1); this.vis('burst', [m.pos.x, m.pos.y + 1, m.pos.z, [col, [1, 1, 1]], 12, 3, { life: 0.3 }]); });
  };
  // Lightning from the sky on everything near where you aim.
  proto.genSky = function (g, col) {
    const c = this.ctx, a = this.aim(70).point, ms = this.foes(a.x, a.y, a.z, g.r || 8);
    const spots = ms.length ? ms.map(m => V3(m.pos.x, m.pos.y + 0.5, m.pos.z)) : [a];
    spots.forEach((t, i) => c.fx.after(i * 0.08, () => { this.vis('bolt', [t.x + rnd(2), t.y + 24, t.z + rnd(2), t.x, t.y, t.z, col, 0.35, 0.6, 3, 0.12]); this.vis('ring', [t.x, t.y, t.z, col, 3, 0.4]); this.vis('burst', [t.x, t.y + 0.5, t.z, [col, [1, 1, 1]], 24, 5, { grav: 2, life: 0.5 }]); c.sfx && c.sfx('lightning', t); }));
    for (const m of ms) { c.hitMob(m, g.dmg, 8, [m.pos.x, m.pos.y + 3, m.pos.z]); if (g.status) c.statusMob(m, g.status, g.st || 1); }
    playTone(55, 0.8, 'sawtooth', 0.14); c.shake(0.4);
    return true;
  };

  // ---------- toggles ----------
  proto.genToggle = function (slot, name, on) {
    const g = HERO_AB[name].g, c = this.ctx, p = c.player(), q = p.pos, col = g.col || this.color;
    if (on) {
      if (g.k === 'fly') {
        p.flying = true; p.vel.y = 8;
        if (g.shrink) { p.sizeMul = g.shrink; c.setModelScale(g.shrink); }
        this.vis('ring', [q.x, q.y + 0.1, q.z, col, 4, 0.5]); this.vis('burst', [q.x, q.y + 0.4, q.z, [col, [1, 1, 1]], 30, 4, { grav: 0, drag: 2, life: 0.6 }]);
        c.shake(0.15);
      } else if (g.k === 'buff') {
        if (g.scale) c.setModelScale(g.scale);
        if (g.strike) { this.vis('bolt', [q.x + rnd(1), q.y + 26, q.z + rnd(1), q.x, q.y + 1, q.z, col, 0.5, 0.8, 3, 0.15]); this.vis('strike', [q.x, q.y, q.z, col]); c.overlay && c.overlay('flash'); c.sfx && c.sfx('lightning', q); }
        this.vis('shell', [q.x, q.y + 1, q.z, col, 4, 0.5, 0.5]); this.vis('ring', [q.x, q.y + 0.1, q.z, col, 6, 0.5]);
        if (name === 'weAreVenom') this.vis('puffs', [q.x, q.y + 1, q.z, [[0.05, 0.05, 0.08], [0.15, 0.12, 0.2]], 20, 2.5, { size: 1.2, life: 1.2 }]);
        c.toast(HERO_AB[name].name + '!');
      } else if (g.k === 'cloak') {
        this.stealthCrit = true;
        this.vis('puffs', [q.x, q.y + 1, q.z, [[0.2, 0.2, 0.22], col], 14, 1.5, { size: 1, life: 1.2 }]);
        for (const m of this.foes(q.x, q.y, q.z, 12)) c.statusMob(m, 'stun', 2);
        if (g.clones) { this.decoys = []; for (let i = 0; i < g.clones; i++) { const a = p.yaw + (i - 1) * 1.1, P = q.clone().add(V3(-Math.sin(a) * 3, 0, -Math.cos(a) * 3)); this.decoys.push(this.clones.spawn(c, { pos: P, yaw: p.yaw, decoy: true, life: HERO_AB[name].dur || 6, poof: [col, [0.85, 0.7, 0.2]], onEnd: k => { if (this.decoys) this.decoys = this.decoys.filter(d => d !== k); } })); this.vis('sigil', [P.x, P.y + 0.06, P.z, 'sigil_mystic', col, 2, { spin: 2, dur: 1 }]); } }
        c.toast(HERO_AB[name].name + ': they cannot see you');
      } else if (g.k === 'storm') { this.stormG = { t: 0 }; c.overlay && c.overlay('storm', true); }
      this.genFx(g, col);
    } else {
      if (g.k === 'fly') { p.flying = false; if (g.shrink) { p.sizeMul = 1; c.setModelScale(1); } }
      if (g.k === 'buff' && g.scale) c.setModelScale(1);
      if (g.k === 'cloak') { this.stealthCrit = false; if (this.decoys) for (const k of this.decoys) if (k) this.clones.kill(c, k); this.decoys = null; }
      if (g.k === 'storm') { this.stormG = null; c.overlay && c.overlay('storm', false); }
    }
  };
  // Movement and stats while a hero's toggles are on.
  proto.heroApply = function (p) {
    for (let i = 0; i < 4; i++) {
      const n = this.kit.ab[i], def = HERO_AB[n]; if (!def || !this.on[i]) continue;
      const g = def.g;
      if (g.k === 'fly') { p.canFly = true; p.noFall = true; p.flySpeed = g.speed.slice(); }
      if (g.k === 'buff' && g.run) p.runSpeed = g.run;
    }
  };
  proto.heroBuff = function () { for (let i = 0; i < 4; i++) { const d = HERO_AB[this.kit.ab[i]]; if (d && d.g.k === 'buff' && this.on[i]) return d.g; } return null; };

  // ---------- holds ----------
  proto.genHold = function (name, tick, dt) {
    const g = HERO_AB[name].g, c = this.ctx, col = g.col || this.color;
    this.castT = Math.max(this.castT, 0.2);
    if (g.k === 'hbeam' && tick) {
      const o = c.handPos(), a = this.aim(g.range || 40);
      this.vis('burst', [a.point.x, a.point.y, a.point.z, [col, [1, 1, 1]], 6, 3, { grav: 0, life: 0.3 }]);
      if (a.mob) { c.hitMob(a.mob, g.dmg, g.knock ?? 3, [o.x, o.y, o.z]); if (g.status) c.statusMob(a.mob, g.status, g.st || 1); if (g.heal) c.heal(g.heal); if (g.heal) this.vis('burst', [o.x, o.y, o.z, [col], 4, 1, { grav: 0, life: 0.4 }]); }
      if (g.ignite && a.hit && Math.random() < 0.15) this.fire.igniteArea(a.point.x, a.point.y, a.point.z, 1, 0.4);
      if (Math.random() < 0.4) playTone(300 + Math.random() * 80, 0.08, 'sine', 0.04);
    }
    if (g.k === 'guard' && tick && Math.random() < 0.5) { const h = c.eye().addScaledVector(c.dir(), 1); this.vis('sigil', [h.x, h.y - 0.3, h.z, name === 'soulShield' ? 'sigil_hex' : 'sigil_ring', col, 1.8, { n: c.dir().toArray(), dur: 0.25, op: 0.6 }]); }
    if (g.k === 'stream') {
      this.streamT = (this.streamT || 0) - dt;
      while (this.streamT <= 0) { this.streamT += g.rate || 0.08; const d = c.dir().clone().add(V3(rnd(g.spread || 0), rnd(g.spread || 0), rnd(g.spread || 0))).normalize(); this.shoot(g.shape, { d, speed: g.speed || 80, dmg: g.dmg, knock: g.knock ?? 2, col, life: 1 }); if (g.tone) playTone(...g.tone[0]); const h = c.handPos(); c.fx.emit({ x: h.x, y: h.y, z: h.z, vx: rnd(1), vy: 1, vz: rnd(1), life: 0.4, color: [0.9, 0.75, 0.3], grav: 9, drag: 0.5, glow: false }); }
    }
  };
  proto.isGuard = function (name) { const d = HERO_AB[name]; return !!(d && d.g.k === 'guard'); };

  // ---------- every frame ----------
  proto.heroTick = function (dt) {
    const c = this.ctx, p = c.player(), K = this.kit;
    if (this.gdash) this.gdashTick(dt);
    if (!K.base) return;
    if (K.regen) { this.hRegen = (this.hRegen || 0) - dt; if (this.hRegen <= 0) { this.hRegen = K.regen; c.heal(1); } }
    const b = this.heroBuff();
    if (b) {
      if (b.regen) { this.bRegen = (this.bRegen || 0) - dt; if (this.bRegen <= 0) { this.bRegen = b.regen; c.heal(1); } }
      if (Math.random() < dt * 25) c.fx.emit({ x: p.pos.x + rnd(0.5), y: p.pos.y + Math.random() * 2, z: p.pos.z + rnd(0.5), vx: 0, vy: 1.5, vz: 0, life: 0.5, color: b.col, grav: -1, drag: 1, glow: true });
      if (b.strike && Math.random() < dt * 2.5) { const q = p.pos, a = V3(q.x + rnd(0.5), q.y + 0.4 + Math.random() * 1.4, q.z + rnd(0.5)); c.fx.bolt(a, a.clone().add(V3(rnd(0.6), rnd(0.6), rnd(0.6))), b.col, 0.07, 0.2, 0, 0.04); }
    }
    if (this.stealthCrit && Math.random() < dt * 20) { const cl = K.col; c.fx.emit({ x: p.pos.x + rnd(0.4), y: p.pos.y + Math.random() * 1.8, z: p.pos.z + rnd(0.4), vx: rnd(0.3), vy: 0.3, vz: rnd(0.3), life: 0.5, color: Math.random() < 0.3 ? cl : [0.15, 0.15, 0.18], grav: 0, drag: 1, glow: Math.random() < 0.3 }); }
    if (this.decoys) for (const k of this.decoys) if (k && Math.random() < dt * 8) { const P = k.pos; c.fx.emit({ x: P.x + rnd(0.3), y: P.y + Math.random() * 1.8, z: P.z + rnd(0.3), vx: 0, vy: 0.5, vz: 0, life: 0.6, color: K.col, grav: 0, drag: 1, glow: true }); }
    if (this.stormG) {
      const S = this.stormG, sg = this.kit.ab.map(n => HERO_AB[n]).find(d => d && d.g.k === 'storm').g;
      S.t -= dt;
      for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, r = Math.random() * sg.r; c.fx.emit({ x: p.pos.x + Math.cos(a) * r, y: p.pos.y + 4 + Math.random() * 2, z: p.pos.z + Math.sin(a) * r, vx: rnd(3), vy: -6, vz: rnd(3), life: 0.9, color: [0.9, 0.95, 1], grav: 2, drag: 0.2, glow: false }); }
      if (S.t <= 0) { S.t = sg.every; const ms = this.foes(p.pos.x, p.pos.y, p.pos.z, sg.r); const m = ms[Math.floor(Math.random() * ms.length)]; if (m) { const t = V3(m.pos.x, m.pos.y + 1, m.pos.z); this.shoot('shard', { o: t.clone().add(V3(rnd(1), 8, rnd(1))), d: V3(0, -1, 0), speed: 40, dmg: sg.dmg, knock: 3, status: sg.status, statusT: sg.st, col: sg.col, life: 1 }); } }
    }
    if (this.castT > 0 && K.aura) { this.hAuraT = (this.hAuraT || 0) - dt; if (this.hAuraT <= 0) { this.hAuraT = 0.04; const h = c.handPos(); c.fx.emit({ x: h.x + rnd(0.15), y: h.y + rnd(0.15), z: h.z + rnd(0.15), vx: rnd(0.6), vy: 0.6, vz: rnd(0.6), life: 0.4, color: K.aura[Math.random() < 0.6 ? 0 : 1], grav: -0.5, drag: 2, glow: true }); if (K.zap && Math.random() < 0.3) c.fx.bolt(h, h.clone().add(V3(rnd(0.4), rnd(0.4), rnd(0.4))), K.col, 0.05, 0.2, 0, 0.03); } }
  };
  // Damage you take, after a hero's own defences.
  proto.heroDamage = function (n) {
    const K = this.kit; if (!K.base) return n;
    if (K.armor) n *= K.armor;
    if (this.decoys && this.decoys.length) { const k = this.decoys.shift(); if (k) this.clones.kill(this.ctx, k); this.ctx.toast('You hit an illusion!'); return 0; }
    if (K.dodge && Math.random() < K.dodge) { const q = this.ctx.player().pos; this.vis('puffs', [q.x, q.y + 1, q.z, [K.col, [0.85, 0.7, 0.2]], 8, 1.4, { size: 0.8, life: 0.8 }]); this.ctx.toast('It was an illusion!'); return 0; }
    const b = this.heroBuff(); if (b && b.scale) n *= 0.6;
    return n;
  };
}
