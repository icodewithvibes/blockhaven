// Anime heroes: Luffy, Naruto, Ichigo, Goku, Gojo, Tanjiro, Deku and Saitama (One Punch Man). Each has four canon techniques on
// F / G / C / X and a ladder of canon transformations on Y. Every form is its own Skindex skin (the whole
// bundle lives with the hero), changes the technique names the way the series does, and makes them hit harder.
// Installed into the Powers class by powers.js (installAnime), so the methods below run with `this` = Powers.
import * as THREE from '../vendor/three.module.min.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
const pick = a => a[(Math.random() * a.length) | 0];
const HAKI_C = [0.7, 0.05, 0.15];

// ---------- techniques ----------
export const ANIME_AB = {
  // Monkey D. Luffy
  gumPistol: { name: 'Gum-Gum Pistol', type: 'tap', cd: 0.5, icon: '👊', desc: 'Stretch your arm across the field and punch.' },
  gumGatling: { name: 'Gum-Gum Gatling', type: 'tap', cd: 3, icon: '✋', desc: 'A storm of stretching punches.' },
  gumRocket: { name: 'Gum-Gum Rocket', type: 'tap', cd: 1.2, icon: '🚀', desc: 'Grab what you aim at and sling yourself there.' },
  gumBazooka: { name: 'Gum-Gum Bazooka', type: 'tap', cd: 6, icon: '✊', desc: 'Both palms, stretched back and slammed forward.' },
  // Naruto Uzumaki
  rasengan: { name: 'Rasengan', type: 'tap', cd: 1.2, icon: '🌀', desc: 'A spinning ball of chakra driven into the target.' },
  shadowClone: { name: 'Shadow Clone Jutsu', type: 'tap', cd: 6, icon: '👥', desc: 'Clones pop out of the smoke and strike everything nearby.' },
  ninjaDash: { name: 'Body Flicker', type: 'tap', cd: 0.8, icon: '💨', desc: 'A blur of a ninja leap.' },
  rasenshuriken: { name: 'Rasenshuriken', type: 'tap', cd: 5, icon: '✴', desc: 'A screaming shuriken of wind chakra that bursts into a dome.' },
  // Ichigo Kurosaki
  getsuga: { name: 'Getsuga Tensho', type: 'tap', cd: 0.9, icon: '☾', desc: 'Swing Zangetsu and fire a crescent of spirit energy.' },
  shunpo: { name: 'Flash Step', type: 'tap', cd: 0.7, icon: '⇢', desc: 'Shunpo: vanish and reappear ahead.' },
  zangetsuSlash: { name: 'Zangetsu', type: 'tap', cd: 0.45, icon: '🗡', desc: 'Heavy sword slashes.' },
  getsugaCross: { name: 'Getsuga Jujisho', type: 'tap', cd: 6, icon: '✚', desc: 'A cross of two Getsugas. Hollowfied, it becomes a Cero.' },
  // Son Goku
  kiBlast: { name: 'Ki Blast', type: 'tap', cd: 0.25, icon: '•', desc: 'Rapid ki blasts.' },
  kamehameha: { name: 'Kamehameha', type: 'hold', cd: 1.5, icon: '🌊', desc: 'Hold to charge at your hip, then fire the wave. Fly with double-tap Space.', beam: 1, tick: 'kameTick', start: 'kameStart' },
  instantTransmission: { name: 'Instant Transmission', type: 'tap', cd: 2.5, icon: '☝', desc: 'Two fingers to the forehead: appear beside the target.' },
  spiritBomb: { name: 'Spirit Bomb', type: 'tap', cd: 22, icon: '◉', desc: 'Raise your hands, gather energy from all around, and throw it.' },
  // Satoru Gojo
  lapseBlue: { name: 'Lapse: Blue', type: 'tap', cd: 4, icon: '🔵', desc: 'A point of attraction that drags everything in and crushes it.' },
  reversalRed: { name: 'Reversal: Red', type: 'tap', cd: 3, icon: '🔴', desc: 'Repulsion: a blast that throws everything away.' },
  hollowPurple: { name: 'Hollow Purple', type: 'tap', cd: 12, icon: '🟣', desc: 'Blue and Red collide. Erases everything in its path.' },
  infiniteVoid: { name: 'Domain Expansion', type: 'timed', dur: 8, cd: 30, icon: '∞', desc: 'Infinite Void: everything inside freezes, flooded with infinite information.' },
  // Tanjiro Kamado
  waterSlash: { name: 'Water Surface Slash', type: 'tap', cd: 0.6, icon: '〰', desc: 'Water Breathing, First Form.' },
  waterWheel: { name: 'Water Wheel', type: 'tap', cd: 1.6, icon: '◌', desc: 'Water Breathing, Second Form: a flipping vertical slash.' },
  constantFlux: { name: 'Constant Flux', type: 'tap', cd: 3, icon: '🐉', desc: 'Water Breathing, Tenth Form: a dragon of water that grows as you dash.' },
  hinokami: { name: 'Hinokami Kagura', type: 'tap', cd: 7, icon: '☀', desc: 'Dance of the Fire God: a whirl of sun-flame.' },
  // Izuku Midoriya
  delaware: { name: 'Delaware Smash', type: 'tap', cd: 0.7, icon: '☄', desc: 'Flick the air hard enough to make a blast.' },
  stLouis: { name: 'St. Louis Smash', type: 'tap', cd: 1.4, icon: '🦵', desc: 'Shoot Style: leap in and kick.' },
  blackwhip: { name: 'Blackwhip', type: 'tap', cd: 1.1, icon: '〽', desc: 'Black tendrils grab a foe and yank it in, or pull you to a wall.' },
  detroit: { name: 'Detroit Smash', type: 'tap', cd: 6, icon: '💥', desc: 'One For All in one punch: a wall of wind.' },
  // Saitama
  normalPunch: { name: 'Normal Punch', type: 'tap', cd: 0.5, icon: '👊', desc: 'Just a normal punch. Whatever it hits does not get back up.' },
  consecutivePunches: { name: 'Consecutive Normal Punches', type: 'tap', cd: 3, icon: '🥊', desc: 'Dozens of normal punches in a second. Leaves afterimages.' },
  seriousJump: { name: 'Serious Jump', type: 'tap', cd: 1.5, icon: '⤴', desc: 'Jump so hard the ground cracks. Lands like a meteor.' },
  seriousPunch: { name: 'Serious Punch', type: 'tap', cd: 15, icon: '💢', desc: 'Serious Series: Serious Punch. Splits the landscape and parts the clouds.' },
};

// ---------- heroes and their forms ----------
// form: { name, skin (file in skins/, null = the suit you picked), col, mul (damage), spd ([walk, sprint]), fly, scale,
//         aura (style), limit (seconds before it wears off), names: { slot: technique name in this form }, line (what they say) }
export const ANIME_KITS = {
  rubber: {
    name: 'Rubber Body', anime: true, ab: ['gumPistol', 'gumGatling', 'gumRocket', 'gumBazooka'],
    passive: 'Rubber: no fall damage, lightning slides off.',
    forms: [
      { name: 'Base', col: [1, 0.25, 0.2], mul: 1 },
      { name: 'Gear 2', skin: null, col: [1, 0.55, 0.65], mul: 1.4, spd: [7, 13], aura: 'steam', names: { 0: 'Jet Pistol', 1: 'Jet Gatling', 3: 'Jet Bazooka' }, line: 'Gear Second!' },
      { name: 'Gear 4: Boundman', skin: 'luffy-gear4-21953761.png', col: [0.75, 0.12, 0.12], mul: 2.2, fly: true, scale: 1.2, aura: 'haki', limit: 40, names: { 0: 'Kong Gun', 1: 'Kong Organ', 2: 'Rhino Schneider', 3: 'King Kong Gun' }, line: 'Gear Fourth! Boundman!' },
      { name: 'Gear 5', skin: 'luffy-gear5-22710952.png', col: [1, 1, 1], mul: 3, fly: true, scale: 1.12, spd: [7, 14], aura: 'nika', limit: 50, names: { 0: 'Gum-Gum Dawn Whip', 1: 'Dawn Gatling', 2: 'Gum-Gum Rocket', 3: 'Bajrang Gun' }, line: 'Gear Fifth! The Drums of Liberation!' },
    ],
  },
  ninja: {
    name: 'Nine-Tails Jinchuriki', anime: true, ab: ['rasengan', 'shadowClone', 'ninjaDash', 'rasenshuriken'],
    passive: 'Ninja: runs up walls, no fall damage. Sage forms sense danger.',
    forms: [
      { name: 'Base', col: [0.45, 0.75, 1], mul: 1 },
      { name: 'Sage Mode', skin: 'naruto-sage-24421489.png', col: [1, 0.6, 0.15], mul: 1.5, aura: 'sage', sense: true, names: { 0: 'Big Ball Rasengan', 3: 'Sage Art: Rasenshuriken' }, line: 'Sage Mode!' },
      { name: 'Six Paths Sage Mode', skin: 'naruto-sixpaths-21509991.png', col: [1, 0.82, 0.25], mul: 2.3, fly: true, spd: [7, 14], aura: 'chakra', sense: true, names: { 0: 'Planetary Rasengan', 1: 'Kurama Clones', 3: 'Tailed Beast Bomb' }, line: 'Six Paths Sage Mode!' },
      { name: 'Baryon Mode', skin: 'naruto-baryon-21986651.png', col: [1, 0.35, 0.15], mul: 3.4, fly: true, spd: [8, 16], aura: 'baryon', sense: true, limit: 30, names: { 0: 'Baryon Rasengan', 2: 'Baryon Rush', 3: 'Baryon Bomb' }, line: 'Baryon Mode... let\'s finish this, Kurama.' },
    ],
  },
  soulreaper: {
    name: 'Soul Reaper', anime: true, ab: ['getsuga', 'shunpo', 'zangetsuSlash', 'getsugaCross'], prop: 'zangetsu',
    passive: 'Spiritual pressure: no fall damage, walks on air with Flash Step.',
    forms: [
      { name: 'Shikai', col: [0.55, 0.8, 1], mul: 1 },
      { name: 'Bankai: Tensa Zangetsu', skin: 'ichigo-bankai-4343111.png', col: [0.85, 0.08, 0.12], mul: 1.6, spd: [7, 14], aura: 'reiatsu', names: { 0: 'Black Getsuga Tensho', 2: 'Tensa Zangetsu' }, line: 'Bankai! Tensa Zangetsu!', prop: 'tensa' },
      { name: 'Hollow Mask', skin: 'ichigo-hollow-22801705.png', col: [0.95, 0.08, 0.08], mul: 2.1, spd: [7, 14], aura: 'reiatsu', names: { 0: 'Black Getsuga Tensho', 3: 'Cero' }, line: '...', prop: 'tensa' },
      { name: 'Vasto Lorde', skin: 'ichigo-vastolorde-7236384.png', col: [1, 0.12, 0.1], mul: 2.7, spd: [8, 15], fly: true, aura: 'hollow', regen: 1, names: { 0: 'Getsuga (Hollow)', 2: 'Hollow Claws', 3: 'Gran Rey Cero' }, line: '' },
      { name: 'True Bankai', skin: 'ichigo-truebankai-24104498.png', col: [0.5, 0.72, 1], mul: 3.1, spd: [8, 15], fly: true, aura: 'truebankai', names: { 0: 'Getsuga Tensho', 3: 'Getsuga Jujisho' }, line: 'Zangetsu. Bankai.', prop: 'dual' },
    ],
  },
  saiyan: {
    name: 'Saiyan', anime: true, ab: ['kiBlast', 'kamehameha', 'instantTransmission', 'spiritBomb'], fly: true,
    passive: 'Flies (double-tap Space). Gets stronger with every form.',
    forms: [
      { name: 'Base', col: [1, 0.9, 0.45], mul: 1 },
      { name: 'Super Saiyan', skin: 'goku-ssj-20703565.png', col: [1, 0.85, 0.2], mul: 1.6, spd: [7, 13], aura: 'ssj', line: 'Haaaaa... HAAAAAAA!' },
      { name: 'Super Saiyan 4', skin: 'goku-ssj4-23060834.png', col: [1, 0.35, 0.3], mul: 2.2, spd: [7, 13], aura: 'ssj4', names: { 1: '10x Kamehameha' }, line: 'Super Saiyan 4!' },
      { name: 'Super Saiyan Blue', skin: 'goku-blue-20470634.png', col: [0.3, 0.7, 1], mul: 2.9, spd: [8, 15], aura: 'blue', names: { 1: 'God Kamehameha' }, line: 'Super Saiyan God Super Saiyan.' },
      { name: 'Ultra Instinct', skin: 'goku-mui-22943370.png', col: [0.85, 0.9, 1], mul: 3.5, spd: [9, 17], aura: 'ui', dodge: 0.6, names: { 0: 'Silver Barrage', 1: 'Kamehameha (UI)' }, line: '' },
    ],
  },
  limitless: {
    name: 'Limitless', anime: true, ab: ['lapseBlue', 'reversalRed', 'hollowPurple', 'infiniteVoid'], fly: true,
    passive: 'Infinity: most damage never reaches you. Floats (double-tap Space).',
    forms: [
      { name: 'Blindfold', col: [0.45, 0.65, 1], mul: 1 },
      { name: 'Six Eyes', skin: 'gojo-sixeyes-22098181.png', col: [0.55, 0.85, 1], mul: 2, cdMul: 0.6, aura: 'sixeyes', names: { 0: 'Maximum: Blue', 2: '200% Hollow Purple' }, line: 'Throughout heaven and earth, I alone am the honoured one.' },
    ],
  },
  slayer: {
    name: 'Demon Slayer', anime: true, ab: ['waterSlash', 'waterWheel', 'constantFlux', 'hinokami'], prop: 'katana',
    passive: 'Keen sense of smell: senses danger. No fall damage.',
    forms: [
      { name: 'Water Breathing', col: [0.35, 0.7, 1], mul: 1, sense: true },
      { name: 'Demon Slayer Mark', skin: 'tanjiro-mark-20063003.png', col: [1, 0.45, 0.1], mul: 2.1, spd: [8, 14], aura: 'mark', sense: true, prop: 'redblade', names: { 0: 'Clear Blue Sky', 1: 'Fire Wheel', 2: 'Sunflower Thrust', 3: 'Sun Halo Dragon' }, line: 'Sun Breathing... Hinokami Kagura!' },
    ],
  },
  onepunch: {
    name: 'One Punch', anime: true, ab: ['normalPunch', 'consecutivePunches', 'seriousJump', 'seriousPunch'],
    passive: 'Hero for fun: barely feels a hit. No fall damage.',
    forms: [
      { name: 'Hero for Fun', col: [1, 0.85, 0.2], mul: 1 },
      { name: 'Serious Mode', skin: 'saitama-serious-24086502.png', col: [1, 0.3, 0.15], mul: 3, spd: [10, 19], aura: 'serious', names: { 0: 'Serious Punch (light)', 1: 'Serious Series: Consecutive Normal Punches', 2: 'Serious Side Hops', 3: 'Serious Series: Serious Punch' }, line: 'Okay. Now I\'m serious.' },
    ],
  },
  ofa: {
    name: 'One For All', anime: true, ab: ['delaware', 'stLouis', 'blackwhip', 'detroit'],
    passive: 'Danger Sense warns you of threats. No fall damage.',
    forms: [
      { name: 'Full Cowl 20%', col: [0.3, 1, 0.45], mul: 1, aura: 'cowl', sense: true },
      { name: 'Full Cowl 100%', skin: 'deku-fullcowl-13870099.png', col: [0.3, 1, 0.55], mul: 2.5, spd: [9, 16], fly: true, aura: 'cowl100', sense: true, names: { 3: 'United States of Smash' }, line: 'One For All... 100%!' },
    ],
  },
};

// ---------- projectile shapes ----------
const basic = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o, depthWrite: o >= 1 });
const add = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
function orb(core, halo, r, hr = 1.7) { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), basic(core))); g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(r * hr, 2), add(halo, 0.35))); return g; }
export const ANIME_SHAPES = {
  kiblast: C => orb(C.clone().lerp(new THREE.Color(1, 1, 1), 0.6), C, 0.18),
  rasen: C => orb(new THREE.Color(0.85, 0.95, 1), C, 0.35, 1.6),
  shuriken: C => { const g = orb(new THREE.Color(0.9, 0.97, 1), C, 0.35); const m = add(new THREE.Color(0.85, 0.95, 1), 0.55); for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.04, 0.32), m); b.rotation.y = i * Math.PI / 4; g.add(b); } return g; },
  tbb: C => orb(new THREE.Color(0.08, 0.04, 0.1), C, 0.9, 1.4),
  crescent: C => { const g = new THREE.Group(); const geo = new THREE.TorusGeometry(1.3, 0.12, 6, 20, Math.PI); geo.rotateZ(Math.PI / 2); geo.rotateY(Math.PI / 2); g.add(new THREE.Mesh(geo, basic(C.clone().lerp(new THREE.Color(1, 1, 1), 0.5)))); const h = new THREE.Mesh(geo.clone().scale(1.05, 1.6, 1.6), add(C, 0.45)); g.add(h); return g; },
  cross: C => { const g = new THREE.Group(); for (const r of [Math.PI / 4, -Math.PI / 4]) { const geo = new THREE.TorusGeometry(1.8, 0.16, 6, 20, Math.PI); geo.rotateZ(Math.PI / 2 + r); geo.rotateY(Math.PI / 2); g.add(new THREE.Mesh(geo, basic(C.clone().lerp(new THREE.Color(1, 1, 1), 0.45)))); g.add(new THREE.Mesh(geo.clone().scale(1.05, 1.6, 1.6), add(C, 0.4))); } return g; },
  spiritbomb: C => orb(new THREE.Color(0.85, 0.95, 1), new THREE.Color(0.4, 0.7, 1), 2.4, 1.3),
  red: C => orb(new THREE.Color(1, 0.5, 0.45), new THREE.Color(1, 0.08, 0.05), 0.35, 2),
  purple: C => orb(new THREE.Color(0.85, 0.6, 1), new THREE.Color(0.55, 0.1, 1), 1.6, 1.45),
  fist: C => { const g = new THREE.Group(); const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1.1), new THREE.MeshLambertMaterial({ color: C, emissive: C.clone().multiplyScalar(0.3) })); g.add(m); return g; },
};
export const ANIME_ORIENT = new Set(['crescent', 'cross', 'fist']);
export const ANIME_SPIN = { shuriken: 'y' };
// Projectile trails.
export function animeTrail(fx, s, P) {
  const col = s.col;
  switch (s.shape) {
    case 'rasen': case 'shuriken': for (let i = 0; i < 3; i++) fx.emit({ x: P.x + rnd(0.3), y: P.y + rnd(0.3), z: P.z + rnd(0.3), vx: rnd(2), vy: rnd(2), vz: rnd(2), life: 0.3, color: i ? col : [0.9, 0.97, 1], grav: 0, drag: 3, glow: true }); return true;
    case 'tbb': case 'purple': case 'spiritbomb': { const r = s.shape === 'spiritbomb' ? 2.2 : s.shape === 'purple' ? 1.5 : 0.9; for (let i = 0; i < 4; i++) fx.emit({ x: P.x + rnd(r), y: P.y + rnd(r), z: P.z + rnd(r), vx: rnd(1.5), vy: rnd(1.5), vz: rnd(1.5), life: 0.5, color: i % 2 ? col : [1, 1, 1], grav: 0, drag: 2, glow: true }); return true; }
    case 'crescent': case 'cross': for (let i = 0; i < 4; i++) fx.emit({ x: P.x + rnd(0.2), y: P.y + rnd(1.3), z: P.z + rnd(0.2), vx: rnd(0.5), vy: rnd(0.5), vz: rnd(0.5), life: 0.3, color: col, grav: 0, drag: 2, glow: true }); return true;
    case 'red': for (let i = 0; i < 3; i++) fx.emit({ x: P.x, y: P.y, z: P.z, vx: rnd(3), vy: rnd(3), vz: rnd(3), life: 0.25, color: [1, 0.15, 0.1], grav: 0, drag: 1, glow: true }); return true;
    case 'fist': if (Math.random() < 0.6) fx.emit({ x: P.x, y: P.y, z: P.z, vx: rnd(0.5), vy: rnd(0.5), vz: rnd(0.5), life: 0.3, color: [1, 1, 1], grav: 0, drag: 2, glow: false }); return true;
  }
  return false;
}

// ---------- auras (local and replayed for other players) ----------
const AURA = {
  steam: { c: [[1, 0.75, 0.8], [1, 0.9, 0.9]], up: 2.5, glow: false, n: 2 },
  haki: { c: [[0.55, 0.08, 0.08], [0.15, 0.05, 0.05], [1, 0.4, 0.3]], up: 2.2, glow: false, n: 3 },
  nika: { c: [[1, 1, 1], [0.95, 0.97, 1], [1, 0.95, 0.8]], up: 1.2, glow: true, n: 3, cloud: true },
  sage: { c: [[1, 0.6, 0.15], [1, 0.8, 0.4]], up: 1, glow: true, n: 1 },
  chakra: { c: [[1, 0.82, 0.25], [1, 0.6, 0.1], [1, 1, 0.7]], up: 3, glow: true, n: 4, orbs: true },
  baryon: { c: [[1, 0.35, 0.15], [1, 0.6, 0.2], [1, 0.2, 0.3]], up: 2, glow: true, n: 4, bubbles: true },
  reiatsu: { c: [[0.9, 0.05, 0.1], [0.08, 0.02, 0.04], [0.3, 0.02, 0.05]], up: 4.5, glow: false, n: 3, col: true },
  hollow: { c: [[1, 0.1, 0.08], [0.1, 0.02, 0.02]], up: 3.5, glow: true, n: 3, col: true },
  truebankai: { c: [[0.5, 0.75, 1], [0.08, 0.08, 0.15], [1, 1, 1]], up: 4, glow: true, n: 3, col: true },
  ssj: { c: [[1, 0.88, 0.25], [1, 0.95, 0.6], [1, 0.75, 0.1]], up: 4, glow: true, n: 5, flame: true },
  ssj4: { c: [[1, 0.35, 0.25], [1, 0.85, 0.3], [1, 0.6, 0.2]], up: 3.5, glow: true, n: 4, flame: true, spark: [1, 0.9, 0.6] },
  blue: { c: [[0.3, 0.7, 1], [0.6, 0.9, 1], [0.2, 0.5, 1]], up: 4, glow: true, n: 5, flame: true },
  ui: { c: [[0.85, 0.9, 1], [0.6, 0.7, 1], [1, 1, 1]], up: 1.6, glow: true, n: 3, wisp: true },
  sixeyes: { c: [[0.55, 0.85, 1], [1, 1, 1]], up: 0.6, glow: true, n: 1 },
  mark: { c: [[1, 0.45, 0.1], [1, 0.8, 0.3]], up: 1.5, glow: true, n: 2 },
  cowl: { c: [[0.3, 1, 0.45]], up: 0, glow: true, n: 0, spark: [0.4, 1, 0.5], sparkP: 0.25 },
  serious: { c: [[1, 1, 1], [1, 0.9, 0.55]], up: 0.9, glow: false, n: 1 },
  cowl100: { c: [[0.3, 1, 0.5], [0.7, 1, 0.75]], up: 1.5, glow: true, n: 2, spark: [0.4, 1, 0.55], sparkP: 0.9 },
};
export function animeAura(fx, x, y, z, style, k = 1, h = 1.8) {
  const A = AURA[style]; if (!A) return;
  const n = Math.round(A.n * k + Math.random() * 0.5);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = A.flame ? 0.45 + Math.random() * 0.25 : 0.3 + Math.random() * 0.35;
    const yy = A.flame ? y + Math.random() * h * 0.4 : y + Math.random() * h;
    fx.emit({ x: x + Math.cos(a) * r, y: yy, z: z + Math.sin(a) * r, vx: -Math.cos(a) * (A.flame ? 0.6 : 0.1), vy: A.up * (0.6 + Math.random() * 0.6), vz: -Math.sin(a) * (A.flame ? 0.6 : 0.1), life: A.flame ? 0.55 : A.wisp ? 0.9 : 0.8, color: pick(A.c), grav: A.flame ? -1.5 : -0.4, drag: A.glow ? 1.5 : 2.5, glow: A.glow });
  }
  if (A.cloud && Math.random() < 0.3 * k) fx.emit({ x: x + rnd(0.5), y: y + h * 0.9 + Math.random() * 0.4, z: z + rnd(0.5), vx: rnd(0.4), vy: 0.6, vz: rnd(0.4), life: 1.2, color: [1, 1, 1], grav: -0.3, drag: 1.5, glow: false });
  if (A.bubbles && Math.random() < 0.35 * k) fx.emit({ x: x + rnd(1.1), y: y + Math.random() * 2.2, z: z + rnd(1.1), vx: 0, vy: 0.35, vz: 0, life: 1.4, color: [1, 0.45, 0.3], grav: 0, drag: 0.5, glow: true });
  if (A.orbs && Math.random() < 0.5 * k) { const t = performance.now() / 600; for (let i = 0; i < 3; i++) { const a = t + i * 2.1; fx.emit({ x: x + Math.cos(a) * 0.8, y: y + h + 0.25, z: z + Math.sin(a) * 0.8, vx: 0, vy: 0, vz: 0, life: 0.12, color: [0.08, 0.06, 0.12], grav: 0, drag: 0, glow: false }); } }
  if (A.col && Math.random() < 0.25 * k) for (let i = 0; i < 4; i++) fx.emit({ x: x + rnd(0.35), y: y + 0.2, z: z + rnd(0.35), vx: rnd(0.3), vy: 6 + Math.random() * 4, vz: rnd(0.3), life: 0.45, color: pick(A.c), grav: 0, drag: 0.5, glow: A.glow });
  if (A.spark && Math.random() < (A.sparkP ?? 0.15) * k) { const a = V3(x + rnd(0.45), y + Math.random() * h, z + rnd(0.45)); fx.bolt(a, a.clone().add(V3(rnd(0.6), rnd(0.6), rnd(0.6))), A.spark, 0.08, 0.35, 0, 0.03); }
}

// ---------- the techniques ----------
export function installAnime(P, H) {
  const { breakSphere, SOFT, CRACK, OPQ_SAFE, playTone, playSound, getFire, B } = H;
  const M = {
    // Current form, its colour and damage multiplier.
    get fm() { return this.kit.forms ? this.kit.forms[this.form || 0] : null; },
    get mul() { const f = this.fm; return (f ? f.mul : 1) * (this.isOn('kaioken') ? 1.5 : 1); },
    fcol() { const f = this.fm; return f ? f.col : this.color; },
    abName(i) { const f = this.fm, n = this.kit.ab[i]; return (f && f.names && f.names[i]) || (n === 'kamehameha' && this.kit.forms && this.form === 0 ? 'Kamehameha' : null); },

    // ===== Transformations =====
    transform() {
      const K = this.kit; if (!K.forms) return;
      if ((this.formCd || 0) > 0) return this.denied();
      if (this.ctx.canAct && !this.ctx.canAct()) return this.denied();
      const next = (this.form || 0) + 1 < K.forms.length ? (this.form || 0) + 1 : 0;
      this.setForm(next, true);
    },
    setForm(i, fxOn) {
      const K = this.kitBase || this.kit, c = this.ctx, p = c.player(), q = p.pos; if (!K.forms) return;
      const prev = this.form || 0; this.form = i; const f = K.forms[i];
      // The form's own techniques swap into their slots (anything left running in a swapped slot is switched off).
      const nk = this.kitFor(K, f);
      for (let s = 0; s < 4; s++) if (nk.ab[s] !== this.kit.ab[s]) { if (this.on[s]) { this.toggleOff(s); this.on[s] = false; } this.held[s] = false; this.cds[s] = 0; }
      this.kitBase = K; this.kit = nk;
      this.formCd = i ? 3 : 1.5; this.formT = f.limit || 0;
      c.setFormSkin && c.setFormSkin(i ? (f.skin === undefined ? null : f.skin) : null, i > 0);
      this.formScale = f.scale || 1; c.setModelScale(this.formScale);
      if (this.formScale > 1) for (let k = 0; k < 3 && p.collides(c.world(), q.x, q.y, q.z); k++) q.y += 1;
      this.applyToPlayer();
      if (!fxOn) return;
      const col = f.col;
      if (i > prev) {
        // Power up: crouch, roar, the aura explodes outward.
        this.tfT = 1.1; this.castT = 0;
        this.vis('shell', [q.x, q.y + 1, q.z, col, 4 + i, 0.6, 0.45]); this.vis('ring', [q.x, q.y + 0.1, q.z, col, 6 + i * 2, 0.7]);
        this.vis('burst', [q.x, q.y + 1, q.z, [col, [1, 1, 1]], 70 + i * 20, 7 + i * 1.5, { grav: -1, life: 0.9, drag: 2 }]);
        this.vis('burst', [q.x, q.y + 0.1, q.z, [[0.6, 0.55, 0.48], [0.78, 0.74, 0.66]], 40, 6, { glow: false, grav: 4, drag: 2, life: 1, up: 2 }]);
        for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2; this.vis('bolt', [q.x, q.y + 1, q.z, q.x + Math.cos(a) * 3, q.y + 0.3 + Math.random() * 2, q.z + Math.sin(a) * 3, col, 0.3, 0.8, 1, 0.06]); }
        c.shake(0.6 + i * 0.15); c.fovKick && c.fovKick(10); c.overlay('transform');
        breakSphere(c, q.x, q.y + 0.6, q.z, 2.2 + i * 0.4, SOFT);
        this.aoe(q.x, q.y + 1, q.z, 4 + i, 3 * f.mul, 14, 'stun', 1);
        playTone(70, 1.1, 'sawtooth', 0.18); playTone(140, 0.7, 'square', 0.06); playTone(420 + i * 120, 0.5, 'sine', 0.06);
        if (K === ANIME_KITS.rubber && i === 3) for (let k = 0; k < 6; k++) c.fx.after(k * 0.32, () => { playTone(95, 0.12, 'sine', 0.18); playTone(190, 0.08, 'triangle', 0.08); });
        c.toast(f.line ? `${f.name}! ${f.line}` : f.name);
      } else {
        this.vis('burst', [q.x, q.y + 1, q.z, [K.forms[prev].col, [0.8, 0.8, 0.8]], 30, 3, { grav: 0, life: 0.6 }]);
        this.vis('smoke', [q.x, q.y + 1, q.z, 0.6]);
        playTone(300, 0.4, 'sine', 0.06); playTone(150, 0.5, 'sine', 0.05);
        c.toast(prev && K.forms[prev].limit && this.formTimedOut ? `${K.forms[prev].name} wore off.` : `Back to ${f.name}.`);
      }
      this.formTimedOut = false;
    },
    animeTick(dt) {
      const c = this.ctx, p = c.player(), f = this.fm; if (!f) return;
      if (this.formCd > 0) this.formCd -= dt;
      if (this.tfT > 0) { this.tfT -= dt; if (Math.random() < dt * 30) { const q = p.pos; c.fx.emit({ x: q.x + rnd(3), y: q.y + Math.random() * 0.3, z: q.z + rnd(3), vx: 0, vy: 3 + Math.random() * 3, vz: 0, life: 0.7, color: [0.55, 0.5, 0.45], grav: 3, drag: 1, glow: false }); } }
      if (f.limit && this.form) { this.formT -= dt; if (this.formT <= 0) { this.formTimedOut = true; this.setForm(0, true); return; } }
      if (f.regen) { this.regenT = (this.regenT || 0) - dt; if (this.regenT <= 0) { this.regenT = 1.2; c.heal(1); } }
      // Aura: drawn here every frame-ish, and replayed for the other players a little less often.
      if (f.aura) {
        const q = p.pos, h = 1.8 * (this.formScale || 1);
        this.auraT = (this.auraT || 0) - dt;
        if (this.auraT <= 0) { this.auraT = 0.05; animeAura(c.fx, q.x, q.y, q.z, f.aura, (this.tfT > 0 ? 3 : 1) * (p.speed > 6 ? 1.4 : 1), h); }
        this.auraNetT = (this.auraNetT || 0) - dt;
        if (this.auraNetT <= 0) { this.auraNetT = 0.15; this.visNet('aura', [+q.x.toFixed(2), +q.y.toFixed(2), +q.z.toFixed(2), f.aura, this.tfT > 0 ? 6 : 3, +h.toFixed(2)]); }
      }
      if (f.sense || (this.kit.forms[0].sense && this.form === 0)) {
        this.senseT = (this.senseT || 0) - dt;
        const d = c.danger();
        if (d && this.senseT <= 0) { this.senseT = 4; c.overlay('sense'); c.toast((this.id === 'slayer' ? 'You smell danger — ' : this.id === 'ninja' ? 'Sage senses chakra — ' : 'Danger Sense — ') + d); playTone(1800, 0.08, 'sine', 0.05); }
      }
    },
    // Ultra Instinct dodges; Infinity stops most damage.
    animeDefend(n, from) {
      const c = this.ctx, p = c.player(), f = this.fm;
      if (f && f.dodge && Math.random() < f.dodge) {
        c.ghost(); const d = c.dir(), s = Math.random() < 0.5 ? 1 : -1;
        p.vel.x += -d.z * s * 9; p.vel.z += d.x * s * 9;
        const q = p.pos; this.vis('burst', [q.x, q.y + 1, q.z, [0.85, 0.9, 1], 10, 2, { grav: 0, life: 0.3 }]); playTone(1400, 0.06, 'sine', 0.05);
        return 0;
      }
      if (this.id === 'onepunch') { if (n > 0 && Math.random() < 0.3) c.toast(pick(['...huh? Did something touch me?', 'Ok.', '*yawns*'])); return n * (this.form ? 0.04 : 0.12); }
      if (this.id === 'limitless') { const q = p.pos; if (Math.random() < 0.4) this.vis('ring', [q.x, q.y + 1, q.z, [0.6, 0.85, 1], 1.2, 0.25]); return n * (this.isOn('infiniteVoid') ? 0 : 0.25); }
      return n;
    },

    // ===== Luffy =====
    // His real arms stretch (canon.js stretchLimb drives the model); the rubber line is only drawn where you can't see
    // your own body (first person) and for the other players.
    stretch(from, to, w, col, dur = 0.18) {
      this.rubberLine(from, to, w, col, dur);
      this.vis('burst', [to.x, to.y, to.z, [col, [1, 1, 1]], 10, 3, { grav: 0, life: 0.25, glow: false }]);
    },
    luffyArm() { const f = this.form || 0; return f === 3 ? [[1, 1, 1], 0.55] : f === 2 ? [[0.3, 0.06, 0.06], 0.4] : f === 1 ? [[1, 0.6, 0.6], 0.16] : [[0.95, 0.72, 0.55], 0.12]; },
    gumPistol() {
      const c = this.ctx, h = c.handPos(), f = this.form || 0, a = this.aim(f >= 2 ? 30 : 22), [col, w] = this.luffyArm(), P = a.point;
      const flip = (this.altFlip = !this.altFlip), side = flip ? 'r' : 'l', D = Math.max(1, h.distanceTo(P) - 0.3);
      // Base: the arm whips back behind you first, then snaps out across the field. Gear 2 (Jet): no wind-up at all.
      const jet = f === 1, at = jet ? 0.02 : 0.15, hitAt = jet ? 0.06 : 0.21;
      if (!jet) this.stretchLimb(side, 1.6, 0.1, 0.03, 0.03);
      this.stretchLimb(side, D, jet ? 0.04 : 0.06, f >= 2 ? 0.12 : 0.06, f >= 2 ? 0.3 : 0.2, at);
      c.fx.after(at, () => this.stretch(c.handPos(), P, w, col, jet ? 0.1 : 0.16));
      c.fx.after(hitAt, () => {
        this.vis('ring', [P.x, P.y, P.z, f === 3 ? [1, 1, 1] : [1, 0.9, 0.7], 1.5 + f, 0.3]);
        if (a.mob) { c.hitMob(a.mob, 6 * this.mul, 10 + 4 * f, [h.x, h.y, h.z]); if (f >= 2) c.statusMob(a.mob, 'stun', 1); }
        if (f >= 1) this.hakiHit(P, f >= 2 ? 1.4 : 0.8);
        this.aoe(P.x, P.y, P.z, 1 + f * 0.8, 3 * this.mul, 8, null);
        if (a.hit) breakSphere(c, P.x, P.y, P.z, 0.8 + f * 0.6, f >= 2 ? id => !OPQ_SAFE.has(id) : SOFT);
        if (f >= 2) { c.shake(0.3); playSound('stone', 'dig'); }
      });
      if (jet) { const q = c.player().pos; this.vis('burst', [q.x, q.y + 1, q.z, [1, 0.8, 0.85], 6, 2, { glow: false, grav: -1, life: 0.6 }]); }
      playTone(f === 3 ? 160 : 520, 0.08, 'triangle', 0.08); playTone(240, 0.12, 'sine', 0.06);
      this.castPose = jet ? (flip ? 'jab' : 'jab2') : flip ? 'smash' : 'smash2'; this.castT = jet ? 0.25 : 0.4;
    },
    gumGatling() {
      const c = this.ctx, f = this.form || 0, [col, w] = this.luffyArm(), d = c.dir(), N = f === 1 ? 18 : 12, range = f >= 2 ? 18 : 11;
      for (let i = 0; i < N; i++) c.fx.after(i * 0.055, () => {
        const h = c.handPos(), o = c.eye(), dd = d.clone().add(V3(rnd(0.22), rnd(0.18), rnd(0.22))).normalize();
        const hit = c.world().raycast(o, dd, range), t = hit ? hit.t : range, P = o.clone().addScaledVector(dd, t);
        // Both real arms pump in and out at full length; the extra fists are the blur of a hundred punches.
        this.stretchLimb(i % 2 ? 'l' : 'r', Math.max(1, t - 0.5), 0.025, 0.01, 0.05);
        this.vis('beam', [h.x + rnd(0.3), h.y + rnd(0.3), h.z + rnd(0.3), P.x, P.y, P.z, col, w * 0.8, 0.07]);
        this.vis('burst', [P.x, P.y, P.z, f >= 1 ? [HAKI_C, [1, 1, 1]] : [1, 1, 1], 3, 2, { grav: 0, life: 0.2, glow: false }]);
        if (hit && Math.random() < 0.3) breakSphere(c, P.x, P.y, P.z, 0.6 + f * 0.3, f >= 2 ? CRACK : SOFT);
        if (i % 2 === 0) playTone(300 + Math.random() * 200, 0.04, 'square', 0.04);
      });
      this.cone(range, 0.35, m => { for (let k = 0; k < 4; k++) c.fx.after(k * 0.15, () => c.hitMob(m, 2.2 * this.mul, 3, null)); });
      this.castPose = 'gatling'; this.castT = N * 0.055 + 0.1;
    },
    gumRocket() {
      const c = this.ctx, p = c.player(), a = this.aim(40), [col, w] = this.luffyArm();
      if (!a.hit && !a.mob) { c.toast('Nothing to grab!'); return false; }
      const h = c.handPos(), P = a.point, D = Math.max(1, h.distanceTo(P) - 0.3);
      // Both arms shoot out and grab hold, then the rubber yanks you after them (they shorten as you fly).
      this.stretchLimb('r', D, 0.1, 0.06, 0.45); this.stretchLimb('l', D, 0.1, 0.06, 0.45);
      this.stretch(h, P, w * 0.8, col, 0.3);
      c.fx.after(0.14, () => {
        const d = P.clone().sub(p.pos).add(V3(0, 1.5, 0)); const L = d.length(); d.normalize();
        p.vel.copy(d.multiplyScalar(Math.min(44, 18 + L))); p.onGround = false; p.ballistic = true; p.keepBallistic = true; p.pos.y += 0.05;
        this.leaping = true; this.leapKind = 'rubber';
        this.vis('word', [P.x, P.y + 1, P.z, 'BOING!', [1, 0.9, 0.8], 1]);
        playTone(200, 0.3, 'triangle', 0.1);
      });
      this.castPose = 'stretch'; this.castT = 0.25;
    },
    gumBazooka() {
      const c = this.ctx, f = this.form || 0, q = c.player().pos, d = c.dir();
      if (f >= 2) {
        // King Kong Gun / Bajrang Gun: the arm pumps itself up into a gigantic fist and rides out with it.
        this.castPose = 'smash'; this.castT = 0.6;
        const big = f === 3;
        this.stretchLimb('r', 1.2, 0.2, 0.05, 0.05);
        c.fx.after(0.25, () => { this.stretchLimb('r', 16, 0.45, 0.1, 0.35); this.shoot('fist', { col: big ? [1, 1, 1] : [0.3, 0.06, 0.06], speed: big ? 26 : 30, dmg: (big ? 30 : 22) * (this.mul / (big ? 3 : 2.2)), knock: 30, explode: true, aoe: big ? 8 : 5, blocks: big ? 4.5 : 3.2, blockFilter: id => !OPQ_SAFE.has(id), life: 2.5, scale: big ? 4.5 : 2.6 }); this.vis('word', [q.x + d.x * 5, q.y + 3, q.z + d.z * 5, big ? 'BAJRANG GUN!' : 'KING KONG GUN!', big ? [1, 1, 1] : [0.85, 0.15, 0.15], 1.6]); c.shake(0.8); playTone(50, 1, 'sawtooth', 0.2); });
        return;
      }
      const P = c.eye().addScaledVector(d, 3.5);
      const [col, w] = this.luffyArm();
      // Both arms reel far back behind him, then both palms slam forward together.
      this.stretchLimb('r', 2.4, 0.13, 0.04, 0.03); this.stretchLimb('l', 2.4, 0.13, 0.04, 0.03);
      this.stretchLimb('r', 3, 0.05, 0.08, 0.2, 0.18); this.stretchLimb('l', 3, 0.05, 0.08, 0.2, 0.18);
      c.fx.after(0.2, () => {
        for (const s of [-1, 1]) { const h = c.eye().add(V3(-d.z * s * 0.3, -0.4, d.x * s * 0.3)); this.stretch(h, P.clone().add(V3(-d.z * s * 0.25, 0, d.x * s * 0.25)), w * 1.3, col, 0.2); }
        this.vis('ring', [P.x, P.y, P.z, [1, 0.95, 0.85], 3 + f, 0.35]); this.vis('shell', [P.x, P.y, P.z, [1, 1, 1], 2.5, 0.25, 0.25]);
        if (f >= 1) this.hakiHit(P, 1.2);
        this.cone(7 + f * 2, 0.6, (m, l) => { c.hitMob(m, 9 * this.mul, 26, [q.x, q.y + 1, q.z]); c.statusMob(m, 'stun', 1.5); });
        breakSphere(c, P.x, P.y, P.z, 1.8 + f * 0.5, SOFT); c.shake(0.5); playTone(80, 0.5, 'sawtooth', 0.15);
      });
      this.castPose = 'bazooka'; this.castT = 0.5;
    },

    // ===== Naruto =====
    rasengan() {
      const c = this.ctx, p = c.player(), f = this.form || 0, d = c.dir(), col = f === 3 ? [1, 0.45, 0.2] : f === 2 ? [1, 0.85, 0.35] : [0.45, 0.75, 1];
      const big = [1, 1.8, 2.2, 1.6][f];
      // Form the ball in the palm (one-handed after training; a clone helps shape the big ones), then drive it in.
      const h = c.handPos(); this.vis('shell', [h.x, h.y, h.z, col, 0.5 * big, 0.35, 0.6]);
      this.vis('burst', [h.x, h.y, h.z, [col, [0.9, 0.97, 1]], 20, 2, { grav: 0, drag: 5, life: 0.35 }]);
      playTone(700, 0.35, 'sawtooth', 0.04); playTone(1400, 0.3, 'sine', 0.03);
      this.castPose = 'rasengan'; this.castT = 0.55;
      c.fx.after(0.25, () => {
        p.vel.x = d.x * 16; p.vel.z = d.z * 16; p.vel.y = Math.max(p.vel.y, d.y * 10 + 1);
        c.fx.after(0.14, () => {
          const P = c.eye().addScaledVector(c.dir(), 2.2);
          this.vis('shell', [P.x, P.y, P.z, col, 2.2 * big, 0.45, 0.45]); this.vis('ring', [P.x, P.y, P.z, col, 3.5 * big, 0.4]);
          this.vis('burst', [P.x, P.y, P.z, [col, [1, 1, 1]], 50, 7 * big, { grav: 0, life: 0.5, drag: 2 }]);
          this.aoe(P.x, P.y, P.z, 2.4 * big, 10 * this.mul, 20, 'stun', 1.2);
          breakSphere(c, P.x, P.y, P.z, 1.3 * big, f >= 2 ? id => !OPQ_SAFE.has(id) : id => SOFT(id) || CRACK(id));
          c.shake(0.4 * big); playTone(90, 0.5, 'sawtooth', 0.15);
        });
      });
    },
    shadowClone() {
      const c = this.ctx, p = c.player(), q = p.pos, f = this.form || 0;
      for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; this.vis('smoke', [q.x + Math.cos(a) * 1.4, q.y + 1, q.z + Math.sin(a) * 1.4, 0.8]); }
      playTone(400, 0.12, 'triangle', 0.06); c.toast(f === 2 ? 'Kurama clones!' : 'Shadow Clone Jutsu!');
      // Real shadow clones: copies of you pop out of the smoke, run at a foe each and fight it. Each one vanishes
      // in a puff when it's hit or its chakra runs out; with Kurama (form 2) they glow orange and hit harder.
      const n = 3 + f * 2, foes = c.mobsNear(q.x, q.y + 1, q.z, 20).filter(m => !(m.info && m.info.npc) && !(m.deadT >= 0) && !m.tame);
      for (let i = 0; i < n; i++) {
        const a = p.yaw + Math.PI + (i - (n - 1) / 2) * 0.7, P = q.clone().add(V3(-Math.sin(a) * 1.6, 0, -Math.cos(a) * 1.6));
        this.clones.spawn(c, { pos: P, yaw: p.yaw, target: foes.length ? foes[i % foes.length] : null, life: 7 + f * 2, speed: 11, poses: ['jab', 'hook', 'kick', 'upper'], every: 0.32,
          hit: (t, k) => { c.hitMob(t, 3 * this.mul, 7, [k.pos.x, k.pos.y, k.pos.z]); c.statusMob(t, 'stun', 0.4); c.fx.burst(t.pos.x, t.pos.y + (t.h || 1.6) * 0.6, t.pos.z, [[1, 0.6, 0.15], [1, 1, 1]], 10, 3, { grav: 0, life: 0.25 }); playSound('stone', 'hit'); } });
      }
      if (!foes.length) c.toast('Shadow clones ready: they go for the next enemy that comes close');
      this.castPose = 'handsign'; this.castT = 0.4;
    },
    ninjaDash() {
      const c = this.ctx, p = c.player(), f = this.form || 0;
      if (!p.onGround && !p.onWall && !p.flying && f < 2) { if (this.airDash) return false; this.airDash = true; }
      const q = p.pos; this.vis('smoke', [q.x, q.y + 0.5, q.z, 0.5]);
      if (p.flying) { const d = c.dir(); p.vel.copy(d.multiplyScalar(36)); c.ghost(); }
      else { this.leap(18 + f * 3, 9 + f); this.leapKind = 'ninja'; }
      playTone(900, 0.06, 'triangle', 0.05); playTone(500, 0.1, 'sine', 0.04);
    },
    rasenshuriken() {
      const c = this.ctx, f = this.form || 0;
      if (f >= 2) {
        // Tailed Beast Bomb: chakra pulled into a black sphere, then fired.
        const col = f === 3 ? [1, 0.35, 0.15] : [0.55, 0.2, 0.9], h = c.eye().addScaledVector(c.dir(), 1.6);
        this.vis('shell', [h.x, h.y, h.z, col, 1.2, 0.4, 0.7]); this.vis('burst', [h.x, h.y, h.z, [col, [0.1, 0.05, 0.1]], 30, -3, { grav: 0, life: 0.4 }]);
        playTone(60, 0.8, 'sawtooth', 0.15);
        c.fx.after(0.35, () => this.shoot('tbb', { o: h, col, speed: 34, dmg: 18 * this.mul / 2.3, knock: 24, explode: true, aoe: 7, blocks: 4, blockFilter: id => !OPQ_SAFE.has(id), life: 3 }));
        this.castPose = 'beam'; this.castT = 0.6; return;
      }
      const col = f === 1 ? [0.75, 0.9, 1] : [0.6, 0.85, 1];
      this.castPose = 'throw'; this.castT = 0.4; playTone(1600, 0.4, 'sawtooth', 0.03);
      this.shoot('shuriken', { col, speed: 26, dmg: 12 * this.mul, knock: 12, explode: true, aoe: 5, blocks: 2.6, blockFilter: id => SOFT(id) || CRACK(id), status: 'stun', statusT: 2, life: 2.5,
        onBlock: (hit, pr) => { const P = pr.pos; this.vis('shell', [P.x, P.y, P.z, col, 5, 0.9, 0.35]); } });
    },

    // ===== Ichigo =====
    getsuga() {
      const c = this.ctx, f = this.form || 0, col = this.fcol();
      this.castPose = (this.altFlip = !this.altFlip) ? 'bigslash' : 'bigslash2'; this.castT = 0.4;
      c.fx.after(0.12, () => this.shoot('crescent', { col: f >= 1 && f <= 3 ? [0.12, 0.02, 0.05] : col, speed: 34, dmg: 8 * this.mul, knock: 12, aoe: 2.2, blocks: 1.2 + f * 0.4, blockFilter: f >= 3 ? id => !OPQ_SAFE.has(id) : id => SOFT(id) || CRACK(id), life: 1.6, ignite: 0 }));
      if (f >= 1 && f <= 3) c.fx.after(0.12, () => { const h = c.handPos(); this.vis('burst', [h.x, h.y, h.z, [col, [0.05, 0.02, 0.02]], 20, 4, { grav: 0, life: 0.35 }]); });
      playTone(300, 0.2, 'sawtooth', 0.07); playTone(900, 0.1, 'sine', 0.04);
    },
    shunpo() {
      const c = this.ctx, p = c.player(), o = c.eye(), d = c.dir(), f = this.form || 0, R = 12 + f * 2;
      const hit = c.world().raycast(o, d, R), t = hit ? Math.max(0, hit.t - 1.2) : R;
      const to = o.clone().addScaledVector(d, t); to.y -= 1.6;
      for (let k = 0; k < 4 && p.collides(c.world(), to.x, to.y, to.z); k++) to.y += 1;
      c.ghost(); const from = p.pos.clone();
      this.vis('burst', [from.x, from.y + 1, from.z, [0.85, 0.85, 0.9], 12, 2, { grav: 0, life: 0.25, glow: false }]);
      p.pos.copy(to); p.vel.set(d.x * 4, Math.max(0, d.y * 4), d.z * 4); p.maxFallY = null;
      playTone(2200, 0.05, 'sine', 0.06); playTone(700, 0.08, 'triangle', 0.04);
    },
    zangetsuSlash() {
      const c = this.ctx, q = c.player().pos, f = this.form || 0, col = this.fcol();
      const P = c.eye().addScaledVector(c.dir(), 1.8);
      this.cone(3.8 + f * 0.3, 0.9, m => { c.hitMob(m, 7 * this.mul, 9, [q.x, q.y + 1, q.z]); if (f === 3) c.statusMob(m, 'stun', 0.5); });
      this.vis('burst', [P.x, P.y, P.z, [col, [1, 1, 1]], 12, 4, { grav: 0, life: 0.2 }]);
      breakSphere(c, P.x, P.y, P.z, 1, SOFT); playSound('stone', 'hit'); playTone(500, 0.06, 'sawtooth', 0.05);
      this.castPose = (this.altFlip = !this.altFlip) ? 'bigslash' : 'bigslash2'; this.castT = 0.32;
    },
    getsugaCross() {
      const c = this.ctx, f = this.form || 0, col = this.fcol();
      if (f === 2 || f === 3) {
        // Cero: charged between the horns / at the fingertip, then fired as a beam.
        const o = c.eye().add(V3(0, f === 3 ? 0.3 : 0, 0)).addScaledVector(c.dir(), 0.8), R = f === 3 ? 60 : 45, w = f === 3 ? 0.55 : 0.4;
        this.vis('shell', [o.x, o.y, o.z, [1, 0.1, 0.1], 0.8, 0.35, 0.8]); playTone(1000, 0.4, 'sawtooth', 0.04);
        this.castPose = f === 3 ? 'stare' : 'cast'; this.castT = 0.8;
        c.fx.after(0.35, () => {
          const o2 = c.eye().addScaledVector(c.dir(), 0.8), d = c.dir(), hit = c.world().raycast(o2, d, R), L = hit ? hit.t : R, P = o2.clone().addScaledVector(d, L);
          this.vis('beam', [o2.x, o2.y, o2.z, P.x, P.y, P.z, [1, 0.1, 0.08], w, 0.5]); this.vis('beam', [o2.x, o2.y, o2.z, P.x, P.y, P.z, [1, 0.85, 0.8], w * 0.35, 0.5]);
          this.vis('explode', [P.x, P.y, P.z, [1, 0.15, 0.1]]);
          for (let s = 0; s < L; s += 2) { const Q = o2.clone().addScaledVector(d, s); this.aoe(Q.x, Q.y, Q.z, 1.6, 14 * this.mul / 2, 16, null); if (s > 3) breakSphere(c, Q.x, Q.y, Q.z, f === 3 ? 1.6 : 1.1, id => !OPQ_SAFE.has(id)); }
          breakSphere(c, P.x, P.y, P.z, f === 3 ? 3.5 : 2.5, id => !OPQ_SAFE.has(id)); c.shake(0.8); c.fx.flash = Math.max(c.fx.flash, 0.4); playTone(50, 1, 'sawtooth', 0.2);
        });
        return;
      }
      this.castPose = 'cross'; this.castT = 0.55;
      c.fx.after(0.25, () => this.shoot('cross', { col: f === 1 ? [0.12, 0.02, 0.05] : col, speed: 30, dmg: 20 * this.mul / 1.5, knock: 24, explode: true, aoe: 4 + f, blocks: 2.4 + f * 0.6, blockFilter: id => !OPQ_SAFE.has(id), life: 2 }));
      playTone(200, 0.5, 'sawtooth', 0.1);
    },

    // ===== Goku =====
    kiCol() { const f = this.form || 0; return [[1, 0.92, 0.5], [1, 0.85, 0.3], [1, 0.7, 0.3], [0.4, 0.75, 1], [0.8, 0.88, 1]][f]; },
    kiBlast() {
      const c = this.ctx, col = this.kiCol(), f = this.form || 0;
      const n = f === 4 ? 3 : 1;
      for (let i = 0; i < n; i++) c.fx.after(i * 0.05, () => { const d = c.dir().add(V3(rnd(0.04), rnd(0.04), rnd(0.04))); this.shoot('kiblast', { d, col, speed: 44, dmg: 3 * this.mul, knock: 6, explode: false, aoe: 1.2, blocks: 0.7, blockFilter: id => SOFT(id) || CRACK(id), life: 2 }); });
      this.castPose = (this.altFlip = !this.altFlip) ? 'palm' : 'palm2'; this.castT = 0.22;
      playTone(900 + Math.random() * 200, 0.06, 'square', 0.04);
    },
    kameStart() { this.kameT = 0; this.kameFired = false; this.ctx.toast(this.form === 2 ? '10x... Kamehame...' : 'Kame... hame...'); playTone(300, 1.2, 'sine', 0.05); },
    kameCol() { return this.form === 2 ? [1, 0.3, 0.25] : this.form === 4 ? [0.7, 0.85, 1] : [0.45, 0.8, 1]; },
    kameTick() {
      const c = this.ctx; this.kameT = (this.kameT || 0) + 0.09;
      const col = this.kameCol();
      if (this.kameT < 0.6) {
        // Charging: a ball of light cupped at the hip, energy pulled in.
        const h = this.kamePoint(true);
        this.vis('burst', [h.x, h.y, h.z, [col, [1, 1, 1]], 6, -2.5, { grav: 0, life: 0.3, drag: 0 }]);
        c.fx.emit({ x: h.x, y: h.y, z: h.z, vx: 0, vy: 0, vz: 0, life: 0.12, color: [1, 1, 1], grav: 0, drag: 0, glow: true });
        return;
      }
      if (!this.kameFired) { this.kameFired = true; c.toast('HAAAAAAAA!'); c.shake(0.5); playTone(80, 1.5, 'sawtooth', 0.15); playTone(160, 1.5, 'square', 0.04); }
      const a = this.aim(90), P = a.point, k = Math.sqrt(this.mul);
      if (a.mob) { c.hitMob(a.mob, 2.4 * this.mul, 10, null); }
      this.aoe(P.x, P.y, P.z, 1.6 * k, 1.4 * this.mul, 8, null);
      if (a.hit) breakSphere(c, P.x, P.y, P.z, 1.1 * k, id => !OPQ_SAFE.has(id));
      // Things caught along the wave get pushed with it.
      const o = c.eye(), d = c.dir();
      for (let s = 2; s < Math.min(a.dist, 40); s += 3) { const Q = o.clone().addScaledVector(d, s); for (const m of c.mobsNear(Q.x, Q.y, Q.z, 1.4 * k)) if (m !== a.mob) c.hitMob(m, 1.2 * this.mul, 6, [Q.x - d.x, Q.y - d.y, Q.z - d.z]); }
      if (Math.random() < 0.5) this.vis('burst', [P.x, P.y, P.z, [col, [1, 1, 1]], 8, 5, { grav: 0, life: 0.3 }]);
      if (Math.random() < 0.25) c.shake(0.15);
    },
    // Where the wave comes from: cupped hands at the hip while charging, pushed out in front of the chest when fired.
    kamePoint(charging, fp) {
      const c = this.ctx, p = c.player(), d = c.dir(), yaw = p.yaw, r = V3(Math.cos(yaw), 0, -Math.sin(yaw));
      if (fp) return c.eye().addScaledVector(d, 0.9).add(V3(0, -0.32, 0));
      if (charging) return V3(p.pos.x, p.pos.y + 1.0, p.pos.z).addScaledVector(r, -0.45).addScaledVector(d, 0.1);
      return V3(p.pos.x, p.pos.y + 1.25, p.pos.z).addScaledVector(d, 0.85);
    },
    // Held beams drawn by Powers.eachBeam.
    animeBeam(name, fp, beam, spot) {
      if (name !== 'kamehameha' || (this.kameT || 0) < 0.6) return;
      const k = Math.sqrt(this.mul), col = this.kameCol();
      beam(this.kamePoint(false, fp), spot(90), { w: (fp ? 0.11 : 0.24) * k, r0: fp ? 0.01 : 0.12, taper: fp ? 4 : 0.8, color: col, src: fp ? 0 : 0.9 * k, hit: 1.6 * k, halo: fp ? 2 : 3 });
    },
    instantTransmission() {
      const c = this.ctx, p = c.player(), a = this.aim(60);
      let m = a.mob; if (!m) { const near = c.mobsNear(p.pos.x, p.pos.y, p.pos.z, 50); m = near.find(n => { const to = n.pos.clone().sub(p.pos).normalize(); return to.dot(c.dir()) > 0.8; }); }
      let to;
      if (m) { const side = m.pos.clone().sub(p.pos); side.y = 0; side.normalize(); to = m.pos.clone().addScaledVector(side, -(m.w / 2 + 1)); to.y = m.pos.y; }
      else if (a.hit) { to = V3(a.hit.x + 0.5 + a.hit.nx * 0.8, a.hit.y + (a.hit.ny > 0 ? 1 : 0), a.hit.z + 0.5 + a.hit.nz * 0.8); }
      else { c.toast('No ki to lock on to.'); return false; }
      for (let k = 0; k < 4 && p.collides(c.world(), to.x, to.y, to.z); k++) to.y += 1;
      this.castPose = 'it'; this.castT = 0.35;
      c.fx.after(0.18, () => {
        const from = p.pos.clone();
        this.vis('burst', [from.x, from.y + 1, from.z, [[1, 1, 1], this.kiCol()], 16, 1.5, { grav: 0, life: 0.25 }]);
        p.pos.copy(to); p.vel.set(0, 0, 0); p.maxFallY = null;
        if (m) p.yaw = Math.atan2(-(m.pos.x - to.x), -(m.pos.z - to.z));
        this.vis('burst', [to.x, to.y + 1, to.z, [[1, 1, 1], this.kiCol()], 16, 1.5, { grav: 0, life: 0.25 }]);
        playTone(1800, 0.05, 'sine', 0.07); playTone(2600, 0.05, 'sine', 0.05);
      });
    },
    spiritBomb() {
      const c = this.ctx, p = c.player();
      this.castPose = 'spiritbomb'; this.castT = 2.1; c.toast('Everyone, lend me your energy!');
      const above = () => V3(p.pos.x, p.pos.y + 4.2, p.pos.z);
      for (let i = 0; i < 14; i++) c.fx.after(i * 0.12, () => {
        const A = above(), r = 0.5 + i * 0.12;
        this.vis('shell', [A.x, A.y, A.z, [0.6, 0.85, 1], r, 0.2, 0.5]);
        for (let k = 0; k < 4; k++) { const a = Math.random() * Math.PI * 2, s = 12 + Math.random() * 8; c.fx.emit({ x: A.x + Math.cos(a) * s, y: A.y + rnd(6), z: A.z + Math.sin(a) * s, vx: -Math.cos(a) * s * 1.6, vy: 0, vz: -Math.sin(a) * s * 1.6, life: 0.6, color: [0.7, 0.9, 1], grav: 0, drag: 0, glow: true }); }
        if (i % 3 === 0) playTone(200 + i * 30, 0.2, 'sine', 0.05);
      });
      c.fx.after(1.75, () => {
        const A = above(), d = c.dir();
        this.shoot('spiritbomb', { o: A, d, col: [0.5, 0.8, 1], speed: 16, dmg: 26 * this.mul, knock: 30, explode: true, aoe: 9, blocks: 5, blockFilter: id => !OPQ_SAFE.has(id), life: 5 });
        c.shake(0.5); playTone(60, 1.4, 'sawtooth', 0.2);
      });
    },

    // ===== Gojo =====
    lapseBlue() {
      const c = this.ctx, f = this.form || 0, a = this.aim(f ? 32 : 24), P = a.hit ? a.point.clone().addScaledVector(c.dir(), -1.2) : a.point.clone(), R = f ? 11 : 8;
      this.castPose = 'fingers'; this.castT = 0.5; playTone(180, 1.2, 'sine', 0.08);
      this.vis('shell', [P.x, P.y, P.z, [0.2, 0.45, 1], 1.2, 1.4, 0.75]);
      for (let i = 0; i < 7; i++) c.fx.after(i * 0.18, () => {
        this.vis('burst', [P.x, P.y, P.z, [[0.2, 0.45, 1], [0.7, 0.85, 1]], 18, -R * 0.9, { grav: 0, life: 0.6, drag: 0 }]);
        this.vis('ring', [P.x, P.y, P.z, [0.3, 0.55, 1], R * 0.5, 0.25]);
        for (const m of c.mobsNear(P.x, P.y, P.z, R)) { c.pullMob(m, P); if (i % 2) c.hitMob(m, 2.5 * this.mul, 1, null); }
        breakSphere(c, P.x, P.y, P.z, 1 + i * 0.25 * (f ? 1.4 : 1), id => SOFT(id) || CRACK(id));
      });
      c.fx.after(1.3, () => { this.vis('burst', [P.x, P.y, P.z, [0.4, 0.6, 1], 40, 6, { grav: 0, life: 0.4 }]); this.aoe(P.x, P.y, P.z, 3, 6 * this.mul, 4, 'stun', 1); playTone(90, 0.4, 'sawtooth', 0.12); });
    },
    reversalRed() {
      const c = this.ctx, f = this.form || 0;
      this.castPose = 'fingers'; this.castT = 0.4;
      const h = c.handPos(); this.vis('shell', [h.x, h.y, h.z, [1, 0.1, 0.05], 0.5, 0.25, 0.8]);
      c.fx.after(0.15, () => this.shoot('red', { col: [1, 0.12, 0.08], speed: 46, dmg: 12 * this.mul, knock: 40, explode: true, aoe: 4 + f, blocks: 2 + f, blockFilter: id => !OPQ_SAFE.has(id), life: 2 }));
      playTone(260, 0.2, 'sawtooth', 0.1);
    },
    hollowPurple() {
      const c = this.ctx, p = c.player(), f = this.form || 0, size = f ? 2.4 : 1.6;
      this.castPose = 'purple'; this.castT = 1.3; c.toast(f ? '200% Hollow Purple.' : 'Hollow Technique: Purple.');
      // Blue in one hand, Red in the other, brought together.
      for (let i = 0; i < 6; i++) c.fx.after(i * 0.1, () => {
        const d = c.dir(), r = V3(-d.z, 0, d.x).normalize(), o = c.eye().addScaledVector(d, 1.2), s = 0.9 * (1 - i / 6);
        const Lp = o.clone().addScaledVector(r, -s), Rp = o.clone().addScaledVector(r, s);
        this.vis('burst', [Lp.x, Lp.y, Lp.z, [0.2, 0.45, 1], 5, 0.5, { grav: 0, life: 0.2 }]); this.vis('burst', [Rp.x, Rp.y, Rp.z, [1, 0.12, 0.08], 5, 0.5, { grav: 0, life: 0.2 }]);
      });
      playTone(150, 0.8, 'sine', 0.08); playTone(900, 0.6, 'sine', 0.03);
      c.fx.after(0.65, () => {
        const d = c.dir().clone(), pos = c.eye().addScaledVector(d, 2.5), col = [0.6, 0.15, 1], speed = 24;
        this.vis('proj', ['purple', pos.x, pos.y, pos.z, d.x, d.y, d.z, col, 0, speed, 0, 2.6]);
        const ghost = { pos: pos.clone(), t: 0, hits: new Set() };
        c.fx.flash = Math.max(c.fx.flash, 0.5); c.shake(0.7); playTone(40, 1.5, 'sawtooth', 0.22);
        // It erases everything it passes through.
        c.fx.anim(dt => {
          ghost.t += dt; ghost.pos.addScaledVector(d, speed * dt);
          const Q = ghost.pos;
          breakSphere(c, Q.x, Q.y, Q.z, size, id => !OPQ_SAFE.has(id));
          for (const m of c.mobsNear(Q.x, Q.y, Q.z, size + 1)) if (!ghost.hits.has(m)) { ghost.hits.add(m); c.hitMob(m, 40 * this.mul, 30, [Q.x - d.x, Q.y, Q.z - d.z]); }
          if (ghost.t > 2.6) { this.vis('explode', [Q.x, Q.y, Q.z, col]); return false; }
        });
      });
    },
    voidOn() {
      const c = this.ctx, q = c.player().pos;
      this.voidPos = q.clone(); c.overlay('void', true); c.toast('Domain Expansion: Infinite Void.');
      this.vis('shell', [q.x, q.y + 1, q.z, [0.12, 0.1, 0.25], 20, 1.2, 0.85]); this.vis('ring', [q.x, q.y + 0.1, q.z, [0.6, 0.8, 1], 22, 1.2]);
      playTone(55, 2.5, 'sine', 0.2); playTone(110, 2, 'sine', 0.08); playTone(1760, 1.5, 'sine', 0.02);
    },
    voidTick(dt) {
      const c = this.ctx, Q = this.voidPos; if (!Q) return;
      this.voidT = (this.voidT || 0) - dt; if (this.voidT > 0) return; this.voidT = 0.4;
      for (const m of c.mobsNear(Q.x, Q.y, Q.z, 22)) { c.statusMob(m, 'stun', 0.6); if (Math.random() < 0.3) this.vis('burst', [m.pos.x, m.pos.y + m.h, m.pos.z, [[1, 1, 1], [0.6, 0.8, 1]], 6, 1, { grav: 0, life: 0.5 }]); }
      this.vis('burst', [Q.x, Q.y + 3, Q.z, [[1, 1, 1], [0.55, 0.75, 1], [0.8, 0.6, 1]], 40, 14, { grav: 0, life: 1.2, drag: 0.5 }]);
    },
    voidOff() { this.voidPos = null; this.ctx.overlay('void', false); },

    // ===== Tanjiro =====
    breathCol() { return this.form ? [[1, 0.5, 0.1], [1, 0.8, 0.3], [1, 0.25, 0.05]] : [[0.3, 0.65, 1], [0.75, 0.9, 1], [0.15, 0.45, 0.95]]; },
    arc(center, axisA, axisB, r, a0, a1, n, cols, life = 0.45) {
      const fx = this.ctx.fx;
      for (let i = 0; i < n; i++) { const t = a0 + (a1 - a0) * i / (n - 1), x = Math.cos(t) * r, y = Math.sin(t) * r; const P = center.clone().addScaledVector(axisA, x).addScaledVector(axisB, y); this.vis('burst', [P.x, P.y, P.z, cols, 3, 1, { grav: this.form ? -1 : 2, life, drag: 3 }]); }
    },
    waterSlash() {
      const c = this.ctx, q = c.player().pos, d = c.dir(), r = V3(-d.z, 0, d.x).normalize();
      const C0 = c.eye().addScaledVector(d, 1.2).add(V3(0, -0.4, 0));
      this.arc(C0, r, d, 2.2, -1.3, 1.3, 12, this.breathCol());
      this.cone(4.2, 0.95, m => { c.hitMob(m, 7 * this.mul, 9, [q.x, q.y + 1, q.z]); if (this.form) c.statusMob(m, 'burn', 3); });
      breakSphere(c, C0.x, C0.y, C0.z, 1.2, SOFT);
      if (this.form) getFire(c).igniteArea(C0.x, C0.y, C0.z, 1.2, 0.3); else getFire(c).douse(C0.x, C0.y, C0.z, 2);
      this.castPose = (this.altFlip = !this.altFlip) ? 'slash' : 'slash2'; this.castT = 0.3;
      playTone(this.form ? 300 : 700, 0.15, 'sawtooth', 0.05); playSound('stone', 'hit');
    },
    waterWheel() {
      const c = this.ctx, p = c.player();
      if (p.onGround) { this.leap(10, 9); this.leapKind = 'wheel'; }
      this.flipT = 0.6;
      c.fx.after(0.3, () => {
        const d = c.dir(), up = V3(0, 1, 0), C0 = p.pos.clone().add(V3(0, 1, 0)).addScaledVector(V3(d.x, 0, d.z).normalize(), 1.2);
        this.arc(C0, V3(d.x, 0, d.z).normalize(), up, 1.8, 0, Math.PI * 2, 18, this.breathCol(), 0.5);
        this.aoe(C0.x, C0.y, C0.z, 3, 9 * this.mul, 14, this.form ? 'burn' : 'stun', 1.5);
        breakSphere(c, C0.x, C0.y, C0.z, 1.6, SOFT); playTone(500, 0.2, 'sawtooth', 0.06);
      });
    },
    constantFlux() {
      const c = this.ctx, d = c.dir(), p = c.player();
      if (this.form) {
        // Sunflower Thrust: one lightning-fast lunge.
        this.dashDir = V3(d.x, 0, d.z).normalize(); this.dashT = 0.22; this.dashHit = new Set(); this.dashDmg = 12 * this.mul;
      } else { this.dashDir = V3(d.x, 0, d.z).normalize(); this.dashT = 0.6; this.dashHit = new Set(); this.dashDmg = 6 * this.mul; }
      this.fluxT = this.dashT; c.fovKick && c.fovKick(10); this.castPose = 'thrust'; this.castT = this.dashT;
      playTone(this.form ? 400 : 600, 0.4, 'sawtooth', 0.06);
    },
    hinokami() {
      const c = this.ctx, q = c.player().pos, f = this.form || 0, R = f ? 6.5 : 5;
      const cols = [[1, 0.5, 0.1], [1, 0.8, 0.3], [1, 0.25, 0.05]];
      this.castPose = 'spin'; this.castT = 0.55;
      for (let k = 0; k < 3; k++) c.fx.after(k * 0.12, () => { const C0 = q.clone().add(V3(0, 0.6 + k * 0.5, 0)); this.arc(C0, V3(1, 0, 0), V3(0, 0, 1), R * (0.6 + k * 0.2), k, k + Math.PI * 2, 22, cols, 0.6); });
      this.vis('ring', [q.x, q.y + 0.2, q.z, [1, 0.5, 0.1], R + 1, 0.6]);
      if (f) this.vis('shell', [q.x, q.y + 1, q.z, [1, 0.6, 0.15], R, 0.6, 0.35]);
      this.aoe(q.x, q.y + 1, q.z, R, 11 * this.mul, 18, 'burn', 4);
      getFire(c).igniteArea(q.x, q.y, q.z, R * 0.6, 0.35);
      breakSphere(c, q.x, q.y + 1, q.z, R * 0.45, SOFT);
      c.shake(0.4); playTone(120, 0.7, 'sawtooth', 0.14); playTone(600, 0.3, 'sine', 0.05);
    },

    // ===== Saitama =====
    opFist(h, P, col = [1, 0.85, 0.2], w = 0.5) { this.vis('beam', [h.x, h.y, h.z, P.x, P.y, P.z, [1, 0.95, 0.85], w * 0.3, 0.07]); this.vis('burst', [P.x, P.y, P.z, [[1, 1, 1], col], 8, 3, { grav: 0, life: 0.25, glow: false }]); },
    normalPunch() {
      const c = this.ctx, f = this.form || 0, a = this.aim(f ? 9 : 5.5), h = c.handPos(), P = a.point;
      this.castPose = (this.altFlip = !this.altFlip) ? 'smash' : 'smash2'; this.castT = 0.28;
      this.opFist(h, P);
      if (a.mob) {
        const m = a.mob; c.hitMob(m, 999, 46 + f * 20, [h.x, h.y - 0.4, h.z]);
        this.vis('ring', [P.x, P.y, P.z, [1, 1, 1], 2.5 + f * 2, 0.35]); this.vis('shell', [P.x, P.y, P.z, [1, 0.95, 0.8], 1.6 + f, 0.25, 0.35]);
        c.shake(0.45 + f * 0.3); c.fovKick && c.fovKick(6); playTone(55, 0.45, 'sawtooth', 0.2); playTone(110, 0.2, 'square', 0.08);
        if (Math.random() < 0.25) c.toast(pick(['ONE PUNCH.', '...oops. Too hard again.', 'Ok.', 'Huh. One punch again.']));
      } else {
        this.vis('ring', [P.x, P.y, P.z, [1, 1, 1], 1.2 + f, 0.25]);
        if (a.hit) breakSphere(c, P.x, P.y, P.z, 1.1 + f * 1.4, id => !OPQ_SAFE.has(id));
        playTone(160, 0.1, 'square', 0.08);
      }
      this.cone(f ? 9 : 4, 0.35, m => { if (m !== a.mob) c.hitMob(m, 30 * this.mul, 22, [h.x, h.y, h.z]); }); // the wind off the punch
    },
    consecutivePunches() {
      const c = this.ctx, f = this.form || 0, N = f ? 40 : 24, range = f ? 14 : 7;
      this.castPose = 'smash'; this.castT = N * 0.03 + 0.2;
      for (let i = 0; i < N; i++) c.fx.after(i * 0.03, () => {
        const o = c.eye(), d = c.dir().clone().add(V3(rnd(0.25), rnd(0.2), rnd(0.25))).normalize(), side = V3(-d.z, 0, d.x).normalize();
        const h = c.handPos().addScaledVector(side, rnd(0.5)).add(V3(0, rnd(0.35), 0));
        const hit = c.world().raycast(o, d, range), t = hit ? hit.t : range, P = o.clone().addScaledVector(d, Math.min(t, range));
        this.opFist(h, P, [1, 0.9, 0.5], 0.45);
        this.aoe(P.x, P.y, P.z, 1.6 + f, 14 * this.mul, 6, 'stun', 0.6);
        if (hit && i % 3 === 0) breakSphere(c, P.x, P.y, P.z, 0.7 + f * 0.6, f ? id => !OPQ_SAFE.has(id) : id => SOFT(id) || CRACK(id));
        if (i % 2 === 0) playTone(240 + Math.random() * 220, 0.035, 'square', 0.05);
        if (i % 6 === 0) c.shake(0.12);
      });
    },
    seriousJump() {
      const c = this.ctx, p = c.player(), q = p.pos, f = this.form || 0;
      this.vis('ring', [q.x, q.y + 0.1, q.z, [0.85, 0.8, 0.7], 4 + f * 2, 0.5]);
      this.vis('burst', [q.x, q.y + 0.1, q.z, [[0.6, 0.55, 0.48], [0.78, 0.74, 0.66]], 30, 5, { glow: false, grav: 9, up: 4, life: 0.9 }]);
      breakSphere(c, q.x, q.y - 1, q.z, 1.4 + f * 0.6, id => SOFT(id) || CRACK(id));
      this.leap(f ? 16 : 9, f ? 34 : 24); this.leapKind = 'hulk';
      c.shake(0.4); playTone(70, 0.5, 'sawtooth', 0.14); playSound('stone', 'dig');
      this.castPose = 'smashkick'; this.castT = 0.4;
    },
    seriousPunch() {
      const c = this.ctx, f = this.form || 0, q = c.player().pos, d = c.dir();
      this.castPose = 'smash'; this.castT = 1.1;
      c.toast(f ? 'Serious Series...  SERIOUS PUNCH.' : 'Serious Punch.');
      playTone(220, 0.5, 'sine', 0.05);
      c.fx.after(0.45, () => {
        const R = f ? 60 : 40, o = c.eye();
        for (let s = 2; s < R; s += 2.5) {
          const Q = o.clone().addScaledVector(d, s), r = 1.6 + s * (f ? 0.09 : 0.06);
          this.vis('ring', [Q.x, Q.y, Q.z, [1, 1, 1], r + 1, 0.6]);
          breakSphere(c, Q.x, Q.y, Q.z, r, id => !OPQ_SAFE.has(id));
        }
        const E = o.clone().addScaledVector(d, R);
        this.vis('beam', [o.x, o.y, o.z, E.x, E.y, E.z, [1, 1, 1], f ? 3.5 : 2.4, 0.5]);
        this.vis('shell', [o.x + d.x * 3, o.y + d.y * 3, o.z + d.z * 3, [1, 0.97, 0.9], 6 + f * 3, 0.6, 0.4]);
        this.vis('burst', [o.x + d.x * 4, o.y + d.y * 4, o.z + d.z * 4, [[1, 1, 1], [0.85, 0.85, 0.85]], 120, 22, { grav: 0, life: 1, glow: false, drag: 1 }]);
        this.cone(R, 0.5, m => { c.hitMob(m, 9999, 60, [q.x, q.y + 1, q.z]); });
        c.shake(1.4); c.fovKick && c.fovKick(18); c.fx.flash = Math.max(c.fx.flash, 0.6);
        playTone(35, 1.6, 'sawtooth', 0.28); playTone(70, 1, 'square', 0.14); playSound('stone', 'dig');
        c.fx.after(1.2, () => c.toast(pick(['The clouds split in half.', '...I overdid it.', 'Huh. That was a bit much.'])));
      });
    },

    // ===== Deku =====
    delaware() {
      const c = this.ctx, f = this.form || 0, a = this.aim(f ? 40 : 30), h = c.handPos(), P = a.point;
      this.vis('beam', [h.x, h.y, h.z, P.x, P.y, P.z, [0.85, 1, 0.9], 0.25 + f * 0.2, 0.15]);
      for (let s = 2; s < a.dist; s += 4) { const Q = h.clone().lerp(P, s / a.dist); this.vis('ring', [Q.x, Q.y, Q.z, [0.9, 1, 0.95], 0.6 + f * 0.4, 0.2]); }
      this.vis('burst', [P.x, P.y, P.z, [[1, 1, 1], [0.4, 1, 0.5]], 20, 5, { grav: 0, life: 0.35, glow: false }]);
      this.aoe(P.x, P.y, P.z, 2 + f, 6 * this.mul, 24, 'stun', 0.8);
      if (a.hit) breakSphere(c, P.x, P.y, P.z, 1 + f * 0.8, f ? id => SOFT(id) || CRACK(id) : SOFT);
      this.castPose = (this.altFlip = !this.altFlip) ? 'flick' : 'flick2'; this.castT = 0.3;
      playTone(180, 0.15, 'sawtooth', 0.1); c.shake(0.15);
    },
    stLouis() {
      const c = this.ctx, p = c.player();
      if (p.onGround || p.flying) { const d = c.dir(); p.vel.set(d.x * 18, Math.max(5, d.y * 18 + 5), d.z * 18); p.onGround = false; }
      this.castPose = 'smashkick'; this.castT = 0.55;
      c.fx.after(0.25, () => {
        const P = c.eye().addScaledVector(c.dir(), 2), f = this.form || 0;
        this.vis('ring', [P.x, P.y, P.z, [0.4, 1, 0.55], 3 + f * 2, 0.35]); this.vis('burst', [P.x, P.y, P.z, [[1, 1, 1], [0.4, 1, 0.55]], 25, 6, { grav: 0, life: 0.35 }]);
        this.aoe(P.x, P.y, P.z, 3 + f, 10 * this.mul, 22, 'stun', 1);
        breakSphere(c, P.x, P.y, P.z, 1.5 + f, f ? id => SOFT(id) || CRACK(id) : SOFT); c.shake(0.4); playTone(90, 0.4, 'sawtooth', 0.14);
      });
    },
    blackwhip() {
      const c = this.ctx, p = c.player(), a = this.aim(36), h = c.handPos(), P = a.point;
      if (!a.mob && !a.hit) { c.toast('Nothing to grab.'); return false; }
      for (let i = 0; i < 3; i++) this.vis('bolt', [h.x, h.y, h.z, P.x + rnd(0.3), P.y + rnd(0.3), P.z + rnd(0.3), i ? [0.08, 0.25, 0.12] : [0.2, 0.9, 0.4], 0.45, 0.35, 0, 0.05]);
      this.vis('web', [h.x, h.y, h.z, P.x, P.y, P.z, 0.35, 0.12]);
      if (a.mob) { c.pullMob(a.mob, V3(p.pos.x, p.pos.y + 1, p.pos.z)); c.statusMob(a.mob, 'stun', 1.5); c.hitMob(a.mob, 3 * this.mul, 0, null); }
      else c.fx.after(0.1, () => { const d = P.clone().sub(p.pos); const L = d.length(); d.normalize(); p.vel.copy(d.multiplyScalar(Math.min(40, 14 + L))); p.onGround = false; p.ballistic = true; p.keepBallistic = true; p.pos.y += 0.05; this.leaping = true; this.leapKind = 'whip'; });
      this.castPose = 'cast'; this.castT = 0.35; playTone(220, 0.2, 'triangle', 0.08);
    },
    detroit() {
      const c = this.ctx, q = c.player().pos, f = this.form || 0, d = c.dir();
      this.castPose = 'smash'; this.castT = 0.75; playTone(300, 0.35, 'sine', 0.06);
      const h0 = c.handPos(); for (let i = 0; i < 4; i++) this.vis('bolt', [h0.x, h0.y, h0.z, h0.x + rnd(0.7), h0.y + rnd(0.7), h0.z + rnd(0.7), [0.4, 1, 0.55], 0.3, 0.4, 0, 0.04]);
      c.fx.after(0.32, () => {
        const R = f ? 16 : 10, P = c.eye().addScaledVector(d, 2);
        this.vis('shell', [P.x, P.y, P.z, [0.9, 1, 0.95], 3 + f * 2, 0.4, 0.4]);
        for (let s = 2; s < R; s += 2) { const Q = c.eye().addScaledVector(d, s); this.vis('ring', [Q.x, Q.y, Q.z, [0.9, 1, 0.95], 1 + s * 0.25 * (f ? 1.5 : 1), 0.4]); breakSphere(c, Q.x, Q.y, Q.z, (f ? 1.6 : 0.9) + s * 0.06, f ? id => SOFT(id) || CRACK(id) : SOFT); }
        this.vis('burst', [P.x, P.y, P.z, [[1, 1, 1], [0.4, 1, 0.55]], 60, 12, { grav: 0, life: 0.6, glow: false }]);
        this.cone(R, 0.55, m => { c.hitMob(m, 16 * this.mul, 34, [q.x, q.y + 1, q.z]); c.statusMob(m, 'stun', 2); });
        c.shake(0.9); c.fovKick && c.fovKick(14); c.fx.flash = Math.max(c.fx.flash, 0.25); playTone(45, 1.1, 'sawtooth', 0.22); playTone(90, 0.5, 'square', 0.1);
      });
    },
  };
  for (const [k, v] of Object.entries(Object.getOwnPropertyDescriptors(M))) Object.defineProperty(P, k, v);
}
// Toggle hooks for timed anime techniques.
export const ANIME_TOGGLE = { infiniteVoid: ['voidOn', 'voidOff'] };
// Action poses: [pose, seconds] are set inside the techniques; hold poses here.
export const ANIME_HOLD_POSE = { kamehameha: 'kame' };
export const ANIME_FLY_POSE = { saiyan: ['fly', 'hover'], limitless: ['float', 'hover_hips'], ninja: ['fly2', 'hover'], rubber: ['fly2', 'hover'], soulreaper: ['fly', 'hover'], ofa: ['fly', 'hover'] };
