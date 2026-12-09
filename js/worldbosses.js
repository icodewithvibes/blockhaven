// World bosses: real heroes from the game (Thragg, Omni-Man, Hulk, Ghost Rider, Venom, Thor, and Goku out on the
// planets) who each own a territory somewhere in the world. Where they live comes from the world seed, so everyone
// in a room meets the same ones in the same places.
// - While nobody is fighting them they roam their land with their own walk: Thragg's slow regal stroll with his
//   hands behind his back, Hulk's ground-shaking stomp, Ghost Rider dragging his chain through fire, Venom's prowl,
//   Thor swinging Mjolnir, Goku floating in his aura. Heavy walkers shake the ground and kick up dust as they go.
// - Walk into their territory (or hit them) and the fight starts: a roar, then the health bar. No cutscene.
// - Every attack is telegraphed (a line, circle or cone on the ground, a wind-up pose) and can be dodged. After a
//   big move they are OPEN for a moment and take extra damage. Three phases: new moves at 66%, ENRAGED at 33%, plus
//   arena hazards and a hard berserk if the fight drags on. Lose everyone for a few seconds and they heal and roam.
// - Rewards on a win; the boss comes back 10 minutes later. Markers on the minimap and a red pillar on the horizon.
// The world's lead runs them through the BossManager (bosses.js BOSS_HOOKS); everyone else gets snapshots.
import * as THREE from '../vendor/three.module.min.js';
import { BOSS_INFO, BOSS_HOOKS } from './bosses.js';
import { PlayerModel, loadImage, processSkin } from './skin.js';
import { sfx, playTone } from './audio.js';
import { B, SOLID, BLOCKS, TYPE, LIQUID, IS_LEAVES } from './blocks.js';
import { SEA } from './world.js';
import { structuresIn } from './structures.js';
// The character animations (js/bossanims.js, the animation session's file) load on their own, so a missing file never breaks the bosses.
let animateBoss = () => { };
import('./bossanims.js').then(m => { if (m.animateBoss) animateBoss = m.animateBoss; }).catch(() => { });

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pick = l => l[Math.floor(Math.random() * l.length)];
const RED = [1, 0.18, 0.12], WHITE = [1, 1, 1];
const RESPAWN = 10 * 60 * 1000, ARENA = 24, LEASH = 62, SEE = 125, DROP = 165;

// ---------- the bosses ----------
// gait: how they walk while roaming. moves: k = attack kind (see act()), w = weight, ph = from phase, d = [min, max] range.
const ROSTER = {
  thragg: {
    name: 'THRAGG', title: 'Grand Regent of Viltrum', skin: 'thragg-regent-24084761.png', hp: 1500, scale: 1.3, walk: 1.25, run: 6.5, armor: 0.7,
    gait: 'regal', heavy: 0.5, col: [0.85, 0.08, 0.12], eyes: '#ff2a2a', pref: 2.6, idle: ['stare'], hazard: 'quake', fly: true, hay: 'FALL.', cape: 'battlebeast',
    moves: [
      { k: 'combo', w: 3, d: [0, 4.2], poses: ['jab', 'hook', 'superpunch'], dmg: 3 },
      { k: 'dash', w: 3, d: [5, 30], n: "Regent's Blow", word: 'FALL.', wind: 0.95, dmg: 8, chain: 3 },
      { k: 'wave', w: 2, d: [0, 13], n: 'KNEEL.', wind: 1.1, pose: 'stare', dmg: 6, r: 16, kneel: true },
      { k: 'dive', w: 2, ph: 2, d: [4, 40], n: 'Planet Breaker', dmg: 11 },
      // His signature: he grabs you and flies you up through the sky, out into space, all the way to Viltrum.
      { k: 'carry', w: 5, ph: 2, d: [0, 26], n: 'You will see Viltrum.', mode: 'space', once: true, wind: 0.9, dmg: 4 },
    ],
    lines: { intro: 'THRAGG: "You walk on Viltrumite land. Kneel... or be broken."', ph2: 'THRAGG: "Enough. Now you see a Viltrumite fight."', ph3: 'THRAGG: "I will not be humiliated by THIS!"', down: 'THRAGG falls to one knee... "This changes nothing." He is gone, for now.', lose: 'Thragg turns away. "Not even worth the effort."' },
  },
  omniman: {
    name: 'OMNI-MAN', title: 'Viltrumite Warlord', skin: 'omni-man-24270988.png', hp: 1300, scale: 1.25, walk: 1.4, run: 7, armor: 0.75,
    gait: 'hips', heavy: 0.4, col: [0.95, 0.16, 0.16], eyes: '#ff4040', pref: 2.6, idle: ['stare', 'powerup'], hazard: 'boom', fly: true, hay: 'PATHETIC.',
    moves: [
      { k: 'combo', w: 3, d: [0, 4.2], poses: ['jab', 'cross', 'hook', 'superpunch'], dmg: 2.6 },
      { k: 'dash', w: 3, d: [5, 30], n: 'Viltrumite Haymaker', word: 'WHAM!', wind: 0.85, dmg: 8, chain: 2 },
      { k: 'carry', w: 3, d: [0, 22], n: 'THINK, MARK!', mode: 'slam', wind: 0.75, dmg: 12, say: 'THINK, MARK!' },
      { k: 'grab', w: 1, d: [0, 5], n: 'Grab and Pummel', dmg: 10, say: 'GOT YOU.' },
      { k: 'cone', w: 2, d: [0, 12], n: 'Sonic Clap', pose: 'clap', wind: 0.85, dmg: 7, r: 14 },
      { k: 'dive', w: 2, ph: 2, d: [4, 40], n: 'Sky Fall', dmg: 10 },
    ],
    lines: { intro: 'OMNI-MAN: "You think you can handle me? Let\'s find out."', ph2: 'OMNI-MAN: "Why did you make me do this?"', ph3: 'OMNI-MAN: "I\'ll paint this land with you!"', down: 'OMNI-MAN staggers back. "Hm. Not bad... for a human." He flies off.', lose: 'Omni-Man shrugs. "What\'s the point."' },
  },
  hulk: {
    name: 'HULK', title: 'The Strongest There Is', skin: 'hulk-24054063.png', hp: 1700, scale: 1.85, walk: 1.5, run: 6.2, armor: 0.75,
    gait: 'stomp', heavy: 1, col: [0.35, 0.95, 0.3], eyes: '#7dff5a', pref: 3.2, idle: ['powerup', 'clap'], hazard: 'rocks',
    moves: [
      { k: 'combo', w: 3, d: [0, 5], poses: ['hammer', 'hook', 'smash'], dmg: 3.4 },
      { k: 'cone', w: 3, d: [0, 13], n: 'Thunderclap', pose: 'clap', wind: 0.9, dmg: 8, r: 15 },
      { k: 'volley', w: 2, d: [8, 40], n: 'Boulder Toss', pose: 'lift', shape: 'rock', wind: 1.0, dmg: 6, n2: 1, ph3n: 3 },
      { k: 'dive', w: 2, d: [6, 40], n: 'Mega Leap', dmg: 11, leap: true },
      { k: 'dash', w: 2, d: [6, 26], n: 'Gamma Charge', wind: 0.9, dmg: 8, ground: true },
      { k: 'wave', w: 2, ph: 2, d: [0, 14], n: 'Ground Pound', pose: 'smash', wind: 1.0, dmg: 6, r: 15 },
    ],
    lines: { intro: 'HULK: "PUNY HERO! THIS IS HULK\'S PLACE!"', ph2: 'HULK: "HULK GETTING ANGRY!"', ph3: 'HULK: "THE MADDER HULK GETS... THE STRONGER HULK GETS!"', down: 'HULK: "...Hulk... tired." He leaps away over the hills.', lose: 'HULK: "HAH! PUNY HERO RUN AWAY!"' },
  },
  ghostrider: {
    name: 'GHOST RIDER', title: 'Spirit of Vengeance', skin: 'ghost-rider-24135706.png', hp: 1250, scale: 1.3, walk: 1.2, run: 6, armor: 0.8,
    gait: 'drag', heavy: 0.3, col: [1, 0.45, 0.08], eyes: '#ff8a1a', pref: 5, idle: ['whip', 'stare'], hazard: 'fire', fire: true,
    moves: [
      { k: 'combo', w: 2, d: [0, 4.2], poses: ['hook', 'upper', 'hammer'], dmg: 2.8 },
      { k: 'cone', w: 3, d: [0, 13], n: 'Chain Whip', pose: 'whip', wind: 0.8, dmg: 7, r: 13, narrow: true },
      { k: 'volley', w: 2, d: [6, 40], n: 'Hellfire Skulls', pose: 'hellfire', shape: 'orb', wind: 0.8, dmg: 4, n2: 3, ph3n: 5, homing: true },
      { k: 'rain', w: 2, d: [0, 40], n: 'Hellfire Geysers', pose: 'raise', wind: 0.5, dmg: 6, fx: 'fire' },
      { k: 'beam', w: 2, ph: 2, d: [3, 26], n: 'Penance Stare', pose: 'penance', wind: 1.7, dmg: 2.4, col: [1, 0.5, 0.1], say: 'Look into my eyes...' },
    ],
    lines: { intro: 'GHOST RIDER: "Your soul is stained with innocent blood... or it will be."', ph2: 'GHOST RIDER: "Feel your sins burn!"', ph3: 'The Spirit of Vengeance roars. Hellfire pours out of the earth!', down: 'GHOST RIDER: "...This isn\'t over." He rides off in a trail of fire.', lose: 'The flames die down. Ghost Rider goes back to his hunt.' },
  },
  venom: {
    name: 'VENOM', title: 'Lethal Protector', skin: 'venom-24423797.png', hp: 1200, scale: 1.4, walk: 1.6, run: 8.5, armor: 0.8,
    gait: 'prowl', heavy: 0.35, col: [0.35, 0.3, 0.45], eyes: '#ffffff', pref: 2.6, idle: ['pounce', 'stare'], hazard: 'spike',
    moves: [
      { k: 'combo', w: 3, d: [0, 4.2], poses: ['hook', 'hook', 'upper', 'smash'], dmg: 2.6 },
      { k: 'dash', w: 3, d: [4, 24], n: 'Symbiote Lunge', wind: 0.75, dmg: 7, ground: true, chain: 2 },
      { k: 'grab', w: 2, d: [0, 6], n: 'We Are Venom', pose: 'webzip', dmg: 9, reach: 6, say: 'WE ARE VENOM!' },
      { k: 'rain', w: 2, d: [0, 40], n: 'Tendril Spikes', pose: 'smash', wind: 0.6, dmg: 6, fx: 'spike' },
      { k: 'volley', w: 1, ph: 2, d: [6, 30], n: 'Symbiote Glob', pose: 'webshot', shape: 'web', wind: 0.6, dmg: 3, n2: 3, ph3n: 5, web: true },
    ],
    lines: { intro: 'VENOM: "Look at this... a snack walked right into our nest."', ph2: 'VENOM: "We are going to bite your head off!"', ph3: 'VENOM: "NO MORE GAMES! WE ARE VENOM!"', down: 'VENOM melts into a puddle of black goo and slithers into the dark.', lose: 'VENOM: "Running? Smart snack."' },
  },
  thor: {
    name: 'THOR', title: 'God of Thunder', skin: 'thor-24218795.png', hp: 1350, scale: 1.3, walk: 1.4, run: 6.5, armor: 0.75, prop: 'hammer',
    gait: 'storm', heavy: 0.4, col: [0.45, 0.75, 1], eyes: '#bfe6ff', pref: 5, idle: ['stormcall', 'raise'], hazard: 'lightning',
    moves: [
      { k: 'combo', w: 2, d: [0, 4.5], poses: ['hammer', 'hook', 'hammer'], dmg: 3 },
      { k: 'rain', w: 3, d: [0, 40], n: 'Call the Storm', pose: 'raise', wind: 0.6, dmg: 6, fx: 'lightning' },
      { k: 'volley', w: 2, d: [5, 40], n: 'Mjolnir Throw', pose: 'hammerthrow', shape: 'orb', wind: 0.75, dmg: 7, n2: 1, ph3n: 1, homing: true, col: [0.5, 0.8, 1] },
      { k: 'beam', w: 2, ph: 2, d: [4, 30], n: 'God Blast', pose: 'godblast', wind: 1.6, dmg: 2.6, col: [0.5, 0.8, 1] },
      { k: 'dive', w: 2, ph: 2, d: [5, 40], n: 'Hammer Fall', dmg: 10 },
    ],
    lines: { intro: 'THOR: "Who dares disturb the Son of Odin? Have at thee!"', ph2: 'THOR: "Now you face the storm itself!"', ph3: 'THOR: "BRING ME THANOS... no. Bring me YOU!"', down: 'THOR laughs and lowers Mjolnir. "Well fought! Another mug of ale!" He is gone in a flash of lightning.', lose: 'THOR: "Flee then, coward!"' },
  },
  goku: {
    name: 'GOKU', title: 'Super Saiyan', skin: 'goku-ssj-24320964.png', hp: 1300, scale: 1.2, walk: 1.6, run: 8, armor: 0.8,
    gait: 'float', heavy: 0, col: [1, 0.85, 0.2], eyes: '#5ad8ff', pref: 6, idle: ['hover_ki', 'powerup'], hazard: 'ki',
    moves: [
      { k: 'combo', w: 2, d: [0, 4.2], poses: ['jab', 'kick', 'jab', 'spinkick'], dmg: 2.5 },
      { k: 'volley', w: 3, d: [4, 40], n: 'Ki Barrage', pose: 'palms', shape: 'orb', wind: 0.6, dmg: 3, n2: 5, ph3n: 8, col: [1, 0.85, 0.3] },
      { k: 'teleport', w: 2, d: [3, 40], n: 'Instant Transmission' },
      { k: 'beam', w: 2, d: [5, 34], n: 'KAMEHAMEHA', pose: 'kame', wind: 1.8, dmg: 2.8, col: [0.45, 0.8, 1], say: 'KA... ME... HA... ME...' },
      { k: 'bomb', w: 2, ph: 3, d: [0, 40], n: 'Spirit Bomb', pose: 'spiritbomb', dmg: 13 },
    ],
    lines: { intro: 'GOKU: "Hey! You look strong! Let\'s fight!"', ph2: 'GOKU: "Ha! I\'m getting serious now!"', ph3: 'GOKU: "This is what a Super Saiyan can do!"', down: 'GOKU grins. "That was awesome! Let\'s do it again sometime!" and he\'s gone.', lose: 'GOKU: "Aw, leaving already?"' },
  },
};
const EARTH = ['thragg', 'omniman', 'hulk', 'ghostrider', 'venom', 'thor'];
const AWAY = ['goku', 'venom', 'thragg']; // one each on Cronenberg World and the planets

// Network pose codes (append only).
const POSES = ['', 'stare', 'powerup', 'clap', 'whip', 'raise', 'stormcall', 'hover_ki', 'pounce', 'charge', 'superpunch', 'jab', 'cross', 'hook', 'upper', 'smash', 'hammer',
  'kick', 'spinkick', 'lift', 'throw', 'hellfire', 'penance', 'godblast', 'kame', 'palms', 'spiritbomb', 'fingers', 'webzip', 'webshot', 'hammerthrow', 'fly_viltrum',
  'hover_viltrum', 'fly_dive', 'land_smash', 'stagger', 'downed', 'ko', 'leap', 'dash', 'grapple', 'fly_ki', 'getup', 'block'];
const PC = p => Math.max(0, POSES.indexOf(p || ''));
// What it's doing, for js/bossanims.js: packed into netAnim above the pose bits (pose & 63, move >> 6) so clients get it too.
const MOVES = ['', 'combo', 'dash', 'wave', 'cone', 'volley', 'rain', 'grab', 'beam', 'dive', 'teleport', 'bomb', 'roar', 'open', 'intro', 'carry', 'spacefight'];
const STAGES = ['', 'wind', 'go', 'end', 'up', 'hang', 'down', 'land', 'catch', 'hold', 'throw', 'miss', 'brawl', 'grab'];
const SPACE_HOLD = 124; // the edge of space over Earth, where Thragg fights you before the trip (the sky is near black up here)
const setMv = (b, k, st = '') => { b.mvCode = (Math.max(0, MOVES.indexOf(k)) << 4) | Math.max(0, STAGES.indexOf(st)); };
const mvName = c => { const k = MOVES[c >> 4] || '', s = STAGES[c & 15] || ''; return k ? (s ? k + ':' + s : k) : ''; };

// Each boss is its own type in BOSS_INFO (appended, so older snapshot type numbers stay the same).
for (const [k, d] of Object.entries(ROSTER)) BOSS_INFO['wb_' + k] = { name: d.name + ' — ' + d.title, hp: d.hp, w: 0.75 * d.scale, h: 1.85 * d.scale, speed: d.run, boss: true, hero: true, wb: k };
const defOf = b => ROSTER[b.info.wb];

// ---------- skins ----------
const skins = {}, loading = {};
function skinFor(k) {
  if (skins[k] || loading[k]) return skins[k];
  loading[k] = true; loadImage('skins/' + ROSTER[k].skin).then(im => { skins[k] = processSkin(im); }).catch(() => {});
  return null;
}
for (const k of Object.keys(ROSTER)) skinFor(k);

// ---------- where they live ----------
function hash(seed, i, j = 0) { let h = (seed ^ (i * 374761393) ^ (j * 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h = (h ^ (h >>> 16)) >>> 0; return h / 4294967296; }
const homes = new Map();
export function wbTerritories(world) {
  if (!world) return [];
  const key = world.seed + ':' + world.dim; if (homes.has(key)) return homes.get(key);
  const out = [], s = world.seed >>> 0;
  if (world.dim === 'earth') {
    EARTH.forEach((k, i) => {
      let best = null;
      for (let t = 0; t < 30 && !best; t++) {
        const a = (i / EARTH.length) * Math.PI * 2 + hash(s, i, t) * 0.8, r = 300 + i * 85 + hash(s, i + 50, t) * 140;
        const x = Math.round(Math.cos(a) * r), z = Math.round(Math.sin(a) * r), h = world.heightAt(x, z);
        if (h > SEA + 2 && h < 62 && !structuresIn(world, x - 36, z - 36, x + 36, z + 36).length) best = { x, z }; // open land, away from temples, villages and the citadel
      }
      if (!best) { const a = (i / EARTH.length) * Math.PI * 2; best = { x: Math.round(Math.cos(a) * 340), z: Math.round(Math.sin(a) * 340) }; }
      out.push({ id: 'wb_earth_' + k, k, x: best.x + 0.5, z: best.z + 0.5 });
    });
  } else if (world.dim === 'viltrum') { // Thragg's throne world: he holds the arena in the middle
    const a = VILTRUM_AT(); out.push({ id: 'wb_viltrum_thragg', k: 'thragg', x: a.x, z: a.z });
  } else if (world.dim === 'cronen' || /^x/.test(world.dim)) {
    const h = hash(s, world.dim.length * 31 + world.dim.charCodeAt(world.dim.length - 1)), k = world.dim === 'cronen' ? 'venom' : AWAY[Math.floor(h * AWAY.length)];
    const a = h * Math.PI * 2, r = world.dim === 'cronen' ? 0 : 70;
    out.push({ id: 'wb_' + world.dim + '_' + k, k, x: Math.round(8 + Math.cos(a) * r) + 0.5, z: Math.round((world.dim === 'cronen' ? 75 : 8) + Math.sin(a) * r) + 0.5 });
  }
  homes.set(key, out);
  return out;
}
// The ground at x, z if that bit of the world is loaded, else null.
function groundAt(world, x, z, near) {
  const fx = Math.floor(x), fz = Math.floor(z), h = near ?? world.heightAt(fx, fz);
  for (let y = Math.min(78, Math.floor(h) + 12); y > Math.max(1, Math.floor(h) - 14); y--) { const id = world.getBlock(fx, y, fz); if (IS_LEAVES(id) || (BLOCKS[id] && /log|wood/i.test(BLOCKS[id].name || ''))) continue; if (SOLID[id] && !SOLID[world.getBlock(fx, y + 1, fz)] && !SOLID[world.getBlock(fx, y + 2, fz)]) return y + 1; }
  return null;
}
let VILTRUM_AT = () => ({ x: 0.5, z: 0.5 });
const DOWN_KEY = s => 'bh_wbdown_' + s;
function downMap(world) { try { return JSON.parse(localStorage.getItem(DOWN_KEY(world.seed)) || '{}'); } catch { return {}; } }
function setDown(world, id) { const m = downMap(world); m[id] = Date.now() + RESPAWN; try { localStorage.setItem(DOWN_KEY(world.seed), JSON.stringify(m)); } catch { } }
const isDown = (world, id) => (downMap(world)[id] || 0) > Date.now();

// ---------- install ----------
export function installWorldBosses(M, minimap, opt = {}) {
  const toast = opt.toast || (() => {});
  const W = { M, warned: new Set(), pillars: new Map(), scanT: 0, gone: new Map(), carry: null, arrive: null, homeT: 0 };
  if (opt.viltrumAt) VILTRUM_AT = opt.viltrumAt;
  // Being carried off (Thragg to Viltrum, Omni-Man's "Think, Mark!"): this player's own game flies them; the lead
  // only sends the message. m: { mode: 'space' | 'slam', k, hpK, ph, dmg, x, y, z }
  W.onNet = m => {
    if (m.mode === 'throw') { if (W.carry && W.carry.mode === 'space') { W.carry.throw = true; W.carry.t2 = 0; if (+m.hpK > 0) W.carry.hpK = clamp(+m.hpK, 0.05, 1); if (+m.ph > 0) W.carry.ph = +m.ph; } return; } // the end of the space fight
    if (W.carry) return;
    W.carry = { mode: m.mode === 'space' ? 'space' : 'slam', k: ROSTER[m.k] ? m.k : 'thragg', t: 0, hpK: clamp(+m.hpK || 1, 0.05, 1), ph: +m.ph || 2, dmg: +m.dmg || 8, down: false };
    const p = opt.player && opt.player(); if (!p) { W.carry = null; return; }
    vis('boom', [p.pos.x, p.pos.y + 1, p.pos.z, 0, 1, 0]); M.ctx.shake(0.8); sfx('pw_whoosh', { pitch: 0.5 });
    if (W.carry.mode === 'space') toast(`${ROSTER[W.carry.k].name} has you by the throat...`);
  };
  function carryTick(dt) {
    const C = W.carry, p = opt.player && opt.player(); if (!C) return; if (!p) { W.carry = null; return; }
    C.t += dt; p.maxFallY = null;
    const boomFx = () => { for (let i = 0; i < 3; i++) M.fx.emit({ x: p.pos.x + rnd(0.6), y: p.pos.y - 0.4, z: p.pos.z + rnd(0.6), vx: rnd(1), vy: C.down ? 25 : -25, vz: rnd(1), life: 0.35, color: i ? [1, 1, 1] : ROSTER[C.k].col, grav: 0, drag: 0.5, glow: true }); };
    if (C.mode === 'space') {
      // Straight up, faster and faster, sonic booms on the way, to the edge of space. He fights you up there,
      // in zero gravity, and only then hurls you down to Viltrum.
      if (!C.float) {
        p.vel.set(0, Math.min(46, 18 + C.t * 22) * clamp((SPACE_HOLD + 2 - p.pos.y) / 12, 0.25, 1), 0); boomFx();
        if (Math.floor(C.t / 0.45) !== C.n) { C.n = Math.floor(C.t / 0.45); vis('ring', [p.pos.x, p.pos.y, p.pos.z, [1, 1, 1], 5 + C.n * 2, 0.4]); M.ctx.shake(0.4); }
        if (p.pos.y >= SPACE_HOLD - 1 || C.t > 3.6) { C.float = true; C.ft = 0; C.holdY = Math.max(p.pos.y, SPACE_HOLD - 4); toast('Zero gravity! Fight back: hit him, and dodge his dashes.'); }
        return;
      }
      if (!C.throw) {
        // Floating: you steer, he can knock you around, nothing pulls you down.
        C.ft += dt; p.vel.y += ((C.holdY - p.pos.y) * 2 - p.vel.y) * Math.min(1, dt * 3);
        if (Math.random() < dt * 6) M.fx.emit({ x: p.pos.x + rnd(3), y: p.pos.y + rnd(2), z: p.pos.z + rnd(3), vx: rnd(0.3), vy: rnd(0.3), vz: rnd(0.3), life: 1.2, color: [0.8, 0.85, 1], grav: 0, drag: 0, glow: true, size: 0.08 });
        const alive = [...M.list.values()].some(b => b.info.wb === C.k && b.deadT < 0);
        C.lost = alive ? 0 : (C.lost || 0) + dt;
        if (C.lost > 2.5) { C.mode = 'lower'; return; } // he's gone (beaten up there): drift back down
        if (C.ft > 32) { C.throw = true; C.t2 = 0; } // no word from the lead: on to Viltrum anyway
        return;
      }
      C.t2 += dt;
      if (C.t2 < 0.6) { p.vel.set(p.vel.x * 0.85, (C.holdY - p.pos.y) * 2, p.vel.z * 0.85); return; }
      if (!C.hurled) { C.hurled = true; vis('boom', [p.pos.x, p.pos.y, p.pos.z, 0, -1, 0]); vis('ring', [p.pos.x, p.pos.y, p.pos.z, ROSTER[C.k].col, 8, 0.5]); M.ctx.shake(1); sfx('boss_slam'); toast(`${ROSTER[C.k].name} hurls you toward Viltrum!`); }
      p.vel.set(0, -30, 0); boomFx();
      if (C.t2 > 1.3) {
        W.carry = null;
        const a = VILTRUM_AT();
        if (opt.hasDim && opt.hasDim('viltrum') && opt.goDim && opt.goDim('viltrum', V3(a.x + 4, 70, a.z + 4), { ground: true, msg: 'Thragg drags you through the sky... out into space... to VILTRUM.' })) {
          W.arrive = { k: C.k, hpK: C.hpK, ph: C.ph, t: 0 };
          setTimeout(() => toast('Viltrum. The dead of a whole empire drift overhead. Beat Thragg to get home.'), 2600);
        } else { p.vel.set(0, -40, 0); toast('Thragg hurls you back down to Earth!'); } // no Viltrum in this build: thrown straight back down
      }
      return;
    }
    if (C.mode === 'lower') { p.vel.set(p.vel.x * 0.95, -9, p.vel.z * 0.95); if (p.onGround || p.inWater || C.t > 25) W.carry = null; return; }
    // "Think, Mark!": up, a moment at the top, then slammed into the ground.
    if (!C.down) { p.vel.set(0, C.t < 0.9 ? 30 : 0, 0); if (C.t > 1.15) { C.down = true; C.t = 0; vis('boom', [p.pos.x, p.pos.y, p.pos.z, 0, -1, 0]); M.ctx.shake(0.4); } }
    else {
      p.vel.set(0, -70, 0); boomFx();
      if (p.onGround || p.inWater || C.t > 2.5) {
        W.carry = null; p.vel.set(0, 6, 0);
        const at = p.pos.clone(); vis('slam', [at.x, at.y, at.z, 1.4]); vis('ring', [at.x, at.y + 0.2, at.z, ROSTER[C.k].col, 9, 0.6]); vis('boom', [at.x, at.y + 1, at.z, 0, 1, 0]);
        M.ctx.shake(1.2); sfx('boss_slam', { at }); if (opt.hurt) opt.hurt(C.dmg, V3(at.x, at.y + 3, at.z), 0);
        smash(at.x, at.y - 1, at.z, 3, { flat: true }); // driven into the ground: it caves in under you
      }
    }
  }
  const fx = () => M.fx;
  const vis = (k, a) => M.vis(k, a);
  const local = () => M.ctx.localPos();

  // ---------- the world takes the hits ----------
  // Everything here goes through the normal synced block edits, plus flying debris and dust everyone sees.
  const TREE = id => IS_LEAVES(id) || !!(BLOCKS[id] && / Log$/.test(BLOCKS[id].name || ''));
  const breakable = id => id && id !== B.BEDROCK && BLOCKS[id] && BLOCKS[id].hardness !== Infinity && TYPE[id] !== LIQUID;
  W.budget = 240; // blocks a second at most, however wild the fight gets
  // Smash a rough ball of blocks (flat: a wide shallow crater). Capped at 3.2 blocks across.
  function smash(x, y, z, r, o = {}) {
    const world = M.ctx.world(); if (!world) return 0;
    r = Math.min(3.2, r); const R = Math.ceil(r), cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z), cells = [];
    for (let dy = R; dy >= -R; dy--) for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
      if (W.budget <= 0 || cells.length >= 480) break;
      if (dx * dx + dy * dy * (o.flat ? 2.4 : 1) + dz * dz > r * r + Math.random() * 0.8) continue;
      const X = cx + dx, Y = cy + dy, Z = cz + dz; if (Y < 1) continue;
      const id = world.getBlock(X, Y, Z); if (!breakable(id)) continue;
      M.ctx.setBlock(X, Y, Z, 0); cells.push(X, Y, Z, id); W.budget--;
    }
    if (cells.length) vis('debris', [x, y, z, r, cells, []]);
    if (!o.quiet) vis('puffs', [x, y + 0.5, z, [[0.62, 0.58, 0.5], [0.5, 0.46, 0.4]], Math.round(Math.min(28, 8 + r * 6)), 1 + r, { size: 1.1, life: 1.1 }]);
    return cells.length / 4;
  }
  // Bodies don't get caught in trees: leaves in the way just break, and so do trunks when it's hit hard.
  // pos: feet. v: how it's moving (looks ahead along it).
  function clearBody(world, pos, w, h, v, hard) {
    const sp = Math.hypot(v.x, v.y, v.z), cells = [], hw = w / 2 + 0.2;
    const ahead = sp > 1 ? [0, Math.min(1.8, 0.45 + sp * 0.05)] : [0];
    for (const a of ahead) {
      const ox = pos.x + (sp > 1 ? v.x / sp * a : 0), oy = pos.y + (sp > 1 ? v.y / sp * a : 0), oz = pos.z + (sp > 1 ? v.z / sp * a : 0);
      for (let y = Math.floor(oy); y <= Math.floor(oy + h - 0.01); y++) for (let z = Math.floor(oz - hw); z <= Math.floor(oz + hw); z++) for (let x = Math.floor(ox - hw); x <= Math.floor(ox + hw); x++) {
        if (W.budget <= 0) break;
        const id = world.getBlock(x, y, z); if (!id || !TREE(id) || (!hard && !IS_LEAVES(id))) continue;
        M.ctx.setBlock(x, y, z, 0); cells.push(x, y, z, id); W.budget--;
      }
    }
    if (cells.length) { vis('debris', [pos.x, pos.y + h / 2, pos.z, 1, cells, []]); if (cells.length > 8 || hard) sfx('slam', { at: pos, k: 0.3, vol: 0.5 }); }
    return cells.length;
  }
  // Fighting near a boss (or being carried): you crash through trees, and getting thrown into a wall or the
  // ground leaves a mark where you hit.
  function playerWorld(dt, world, p) {
    const me = p.pos;
    let near = !!W.carry;
    if (!near) for (const b of M.list.values()) if (b.info.wb && !b.calm && b.deadT < 0 && b.pos.distanceTo(me) < 45) { near = true; break; }
    if (!near) { W.fling = null; return; }
    const v = p.vel, hs = Math.hypot(v.x, v.z);
    clearBody(world, me, 0.6, 1.8, v, hs > 12 || v.y < -18 || !!W.carry);
    const F = W.fling;
    if (F) {
      F.t -= dt;
      const now = Math.hypot(v.x, v.z), stopped = now < F.s * 0.4;
      if (stopped && F.s > 15) { // slammed into something: a wall, a tree, a cliff
        const ux = F.x / F.s, uz = F.z / F.s, hx = me.x + ux * 0.9, hz = me.z + uz * 0.9;
        if (SOLID[world.getBlock(Math.floor(hx), Math.floor(me.y + 0.9), Math.floor(hz))] || SOLID[world.getBlock(Math.floor(hx), Math.floor(me.y + 0.2), Math.floor(hz))]) {
          smash(hx + ux * 0.4, me.y + 1, hz + uz * 0.4, clamp(F.s / 11, 1.3, 2.6)); M.ctx.shake(0.6); sfx('boss_slam', { at: me, vol: 0.6 });
        }
        W.fling = null;
      } else if (F.y < -24 && p.onGround) { smash(me.x, me.y - 0.8, me.z, clamp(-F.y / 14, 1.4, 2.4), { flat: true }); M.ctx.shake(0.6); sfx('boss_slam', { at: me, vol: 0.6 }); W.fling = null; }
      else if (F.t <= 0) W.fling = null;
    }
    if (!W.carry && !p.runSpeed && (hs > 15 || v.y < -24)) { const G2 = W.fling || (W.fling = { t: 0 }); G2.t = 0.5; G2.x = v.x; G2.y = Math.min(v.y, G2.y ?? 0); G2.z = v.z; G2.s = Math.max(hs, 0.01); }
  }

  // Model: the hero's own skin on the game's player rig, scaled up. Until the skin loads, a default one.
  BOSS_HOOKS.model = (type, b) => {
    const d = ROSTER[BOSS_INFO[type].wb], sk = skinFor(BOSS_INFO[type].wb);
    const root = new THREE.Group(), inner = new THREE.Group(); root.add(inner);
    const cv = sk ? sk.canvas : document.createElement('canvas'); if (!sk) { cv.width = cv.height = 64; const g = cv.getContext('2d'); g.fillStyle = '#333'; g.fillRect(0, 0, 64, 64); }
    const pm = new PlayerModel(cv, sk ? sk.slim : false, '☠ ' + d.name); pm.root.scale.setScalar(d.scale); inner.add(pm.root);
    if (pm.tag) { pm.tag.position.y = 2.25; pm.tag.material.color.setRGB(1, 0.55, 0.5); }
    if (d.cape && pm.setCape) pm.setCape(d.cape); // Thragg's crimson Grand Regent cape with the Battle Beast's head (capes.js)
    b.pm = pm; b.skinReady = !!sk; b.def = d; b.calm = true; b.state = 'roam';
    return { root, inner, P: {}, mat: new THREE.MeshLambertMaterial(), glow: new THREE.MeshBasicMaterial() };
  };
  BOSS_HOOKS.remove = (Mg, b) => { if (b.pm) b.pm.dispose(); };

  // ---------- spawning, despawning, markers (every frame) ----------
  BOSS_HOOKS.tick = (Mg, dt, world, players) => {
    W.scanT -= dt; W.budget = Math.min(240, W.budget + dt * 160);
    carryTick(dt);
    { const p = opt.player && opt.player(); if (p) playerWorld(dt, world, p); }
    const me = local(), T = wbTerritories(world);
    if (world.dim === 'viltrum' && me) {
      // Beat him and you're thrown home; or fly straight up out of the arena to run.
      const vb = Mg.list.get('wb_viltrum_thragg');
      if (isDown(world, 'wb_viltrum_thragg') && !(vb && vb.deadT < 0)) { W.homeT += dt; if (W.homeT > 7 && opt.returnEarth) { W.homeT = 0; toast('You fall back home through the atmosphere...'); opt.returnEarth(); } }
      else W.homeT = 0;
      if (me.y > 140 && opt.returnEarth) { toast('You escape Viltrum and fall back to Earth.'); opt.returnEarth(); }
    }
    markers(world, T, me, dt);
    if (!Mg.authority || W.scanT > 0) return;
    W.scanT = 0.5;
    for (const t of T) {
      let b = Mg.list.get(t.id);
      const near = players.some(p => Math.hypot(p.pos.x - t.x, p.pos.z - t.z) < SEE);
      if (!b && near && !isDown(world, t.id) && !((W.gone.get(t.id) || 0) > Date.now())) {
        const at = patrolPoint(t, Date.now() / 1000), y = groundAt(world, at.x, at.z);
        if (y == null) continue; // not loaded yet
        b = Mg.spawn('wb_' + t.k, at.x, y + 0.05, at.z, t.id); b.home = V3(t.x, y, t.z); b.terr = t; b.calm = true; b.state = 'roam'; b.yaw = Math.random() * 6.28;
        // Carried here by him: he lands right in front of you and the fight carries on where it left off.
        const A = W.arrive;
        if (A && world.dim === 'viltrum' && A.k === t.k && me) {
          W.arrive = null; startFight(Mg, b, true);
          b.pos.set(me.x + 5, (groundAt(world, me.x + 5, me.z) ?? me.y) + 14, me.z); b.target.copy(b.pos);
          b.hp = Math.max(1, b.maxHp * A.hpK); b.phase = b.hp > b.maxHp * 0.66 ? 1 : b.hp > b.maxHp * 0.33 ? 2 : 3; b.used = new Set(b.def.moves.filter(m => m.once));
          Mg.say(`${b.def.name}: "Look up. Those are the bodies of my people. You will join them."`);
        }
      }
      if (b && b.deadT < 0 && !players.some(p => p.pos.distanceTo(b.pos) < DROP)) Mg.remove(b);
    }
  };
  // Where a boss would be on its rounds at time t, so you meet it somewhere along its patrol.
  function patrolPoint(t, s) { const ph = (t.x * 0.37 + t.z * 0.11) % 6.28; return { x: t.x + Math.sin(s * 0.011 + ph) * 13 + Math.sin(s * 0.029) * 4, z: t.z + Math.cos(s * 0.008 + ph * 1.3) * 13 }; }

  // Red pillars on the horizon over each living boss's land, and the minimap markers.
  function markers(world, T, me, dt) {
    const live = new Set();
    if (me) for (const t of T) {
      const d = Math.hypot(me.x - t.x, me.z - t.z), b = M.list.get(t.id);
      if (isDown(world, t.id) && !(b && b.deadT < 0)) continue;
      // Territory warning, once per approach.
      if (d < ARENA + 22 && !W.warned.has(t.id)) { W.warned.add(t.id); toast(`⚠ You're entering ${ROSTER[t.k].name}'s territory...`); sfx('boss_charge', { vol: 0.35, pitch: 0.6 }); }
      if (d > ARENA + 60) W.warned.delete(t.id);
      if (d < 60 || d > 900) continue;
      live.add(t.id);
      let pl = W.pillars.get(t.id);
      if (!pl) {
        const col = new THREE.Color(...ROSTER[t.k].col).lerp(new THREE.Color(1, 0.1, 0.1), 0.5);
        pl = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 140, 8, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
        pl.frustumCulled = false; M.scene.add(pl); W.pillars.set(t.id, pl);
      }
      const gy = b ? b.pos.y : (world.heightAt(Math.floor(t.x), Math.floor(t.z)) + 1);
      pl.position.set(b ? b.pos.x : t.x, gy + 70, b ? b.pos.z : t.z);
      const k = clamp((d - 60) / 60, 0, 1); pl.material.opacity = (0.22 + Math.sin(performance.now() / 400) * 0.06) * k; pl.scale.set(1 + d / 300, 1, 1 + d / 300);
    }
    for (const [id, pl] of W.pillars) if (!live.has(id)) { M.scene.remove(pl); pl.geometry.dispose(); pl.material.dispose(); W.pillars.delete(id); }
  }
  if (minimap) minimap.ctx.marks = () => {
    const world = M.ctx.world(); if (!world) return [];
    return wbTerritories(world).filter(t => !isDown(world, t.id) || (M.list.get(t.id) && M.list.get(t.id).deadT < 0)).map(t => {
      const b = M.list.get(t.id);
      return { x: b ? b.pos.x : t.x, z: b ? b.pos.z : t.z, col: b && !b.calm ? '#ff2a2a' : '#c0392b', name: '☠ ' + ROSTER[t.k].name, boss: true };
    });
  };

  // ---------- AI (the lead only) ----------
  function think(Mg, b, dt, world, players) {
    const d = b.def, home = b.home || (b.home = b.pos.clone());
    b.openT = Math.max(0, (b.openT || 0) - dt);
    if (b.pos.y < home.y - 40 || b.pos.y < -10) { b.pos.set(home.x, home.y + 2, home.z); b.vel.set(0, 0, 0); if (b.hp <= 0) b.hp = b.maxHp; } // fell out of the loaded world
    const frozen = b.status.freeze || b.status.web || b.status.stun;
    if (b.calm) return roam(Mg, b, dt, world, players);
    if (b.state === 'intro') {
      b.t -= dt; stop(b); b.netAnim = PC('powerup');
      const tg = nearest(b, players); if (tg) face(b, tg.pos, dt, 4);
      if (b.t <= 0) { b.state = 'fight'; b.netAnim = 0; b.cd = 0.6; b.fightT = 0; }
      return;
    }
    // Who it's fighting: anyone still inside the leash. Lose everyone for a few seconds and it resets.
    const held = b.act && b.act.k === 'carry' && b.act.stage >= 2 && players.find(p => p.id === b.act.tg.id); // up in the sky with him: no leash
    const inside = held ? [held] : players.filter(p => Math.hypot(p.pos.x - home.x, p.pos.z - home.z) < LEASH);
    if (!inside.length) { b.lostT = (b.lostT || 0) + dt; if (b.lostT > 4) reset(Mg, b); stop(b); return; }
    b.lostT = 0;
    const tg = nearest(b, inside), tp = tg.pos, dist = Math.hypot(tp.x - b.pos.x, tp.z - b.pos.z);
    b.fightT = (b.fightT || 0) + dt;
    // Phases: new moves at 66%, ENRAGED at 33%; berserk if the fight drags past three minutes.
    const ph = b.hp > b.maxHp * 0.66 ? 1 : b.hp > b.maxHp * 0.33 ? 2 : 3;
    if (ph > b.phase && !b.act) { b.phase = ph; phaseUp(Mg, b, players); return; }
    if (b.fightT > 180 && !b.berserk) { b.berserk = true; Mg.say(`${d.name} is done playing! (BERSERK)`); vis('word', [b.pos.x, b.pos.y + b.h + 1, b.pos.z, 'BERSERK!', RED, 2]); sfx('roar', { at: b.pos, pitch: 0.8 }); }
    if (b.phase >= 2 && !(b.act && b.act.k === 'carry')) hazards(Mg, b, dt, world, inside);
    if (b.act) { runAct(Mg, b, dt, world, players); return; }
    if (frozen) { stop(b); return; }
    // Moving: keep to its favourite range, circle a little, always facing you.
    const pref = d.pref, run = d.run * (b.phase >= 3 ? 1.2 : 1) * (b.berserk ? 1.25 : 1);
    if (b.openT > 0) { stop(b); b.netAnim = PC('stagger'); face(b, tp, dt, 2); return; }
    if (d.fly && (dist > pref + 6 || b.flying || tp.y > b.pos.y + 3)) {
      // Viltrumites don't walk to you. They fly: low and fast, with a sonic boom as they kick off.
      if (!b.flying) { b.flying = true; b.vel.y = 9; vis('boom', [b.pos.x, b.pos.y + 1, b.pos.z, Math.sin(b.yaw), 0.3, Math.cos(b.yaw)]); sfx('pw_whoosh', { at: b.pos, pitch: 0.6 }); }
      face(b, tp, dt, 6);
      const fd = V3(tp.x - b.pos.x, 0, tp.z - b.pos.z), l = fd.length(), sp = l > pref + 0.5 ? Math.min(run * 2.6, l * 3) : 0;
      fd.normalize(); b.netAnim = PC(sp > 9 ? 'fly_viltrum' : 'hover_viltrum');
      b.vel.x += (fd.x * sp - b.vel.x) * Math.min(1, dt * 5); b.vel.z += (fd.z * sp - b.vel.z) * Math.min(1, dt * 5); b.vel.y += ((tp.y + 0.4 - b.pos.y) * 4 - b.vel.y) * Math.min(1, dt * 5);
      if (sp > 15 && Math.random() < dt * 40) M.fx.emit({ x: b.pos.x + rnd(0.3), y: b.pos.y + b.h * 0.5, z: b.pos.z + rnd(0.3), vx: -b.vel.x * 0.1, vy: 0, vz: -b.vel.z * 0.1, life: 0.5, color: WHITE, grav: 0, drag: 1, glow: true, size: 0.25 });
      if (l < pref + 1.5 && Math.abs(tp.y - b.pos.y) < 1.6 && grounded(world, { pos: tp })) b.flying = false; // touch down and trade blows
      b.cd -= dt; if (b.cd > 0) return;
    }
    if (!b.flying || !d.fly) b.netAnim = d.gait === 'float' ? PC('hover_ki') : 0;
    face(b, tp, dt, 5);
    if (b.flying && d.fly) { /* still airborne: no walking */ }
    else if (dist > pref + 0.8) walk(b, run, dt);
    else if (dist < pref - 2 && pref > 4) walk(b, -run * 0.6, dt);
    else { const s = Math.sin(b.age * 0.5) > 0 ? 1 : -1; b.vel.x += (Math.cos(b.yaw) * s * 2 - b.vel.x) * Math.min(1, dt * 4); b.vel.z += (-Math.sin(b.yaw) * s * 2 - b.vel.z) * Math.min(1, dt * 4); }
    if (d.gait === 'float') hoverAt(b, tp.y + 1.5, dt);
    unstick(Mg, b, dt, world, dist > pref + 0.8, true);
    b.cd -= dt;
    if (b.cd <= 0) {
      const ok = d.moves.filter(m => (m.ph || 1) <= b.phase && dist >= m.d[0] && dist <= m.d[1] && m !== b.lastMv && !(m.once && b.used && b.used.has(m)) && !(m.mode === 'space' && world.dim === 'viltrum'));
      if (ok.length) { let r = Math.random() * ok.reduce((s, m) => s + m.w, 0), mv = ok[0]; for (const m of ok) { r -= m.w; if (r <= 0) { mv = m; break; } } begin(Mg, b, mv, tg, world); }
    }
  }
  BOSS_HOOKS.think = (Mg, b, dt, world, players) => {
    think(Mg, b, dt, world, players);
    b.poise = Math.max(0, (b.poise || 0) - dt * b.maxHp * 0.025); b.poiseCd = Math.max(0, (b.poiseCd || 0) - dt);
    if (!b.calm && b.deadT < 0) { // in a fight it never gets caught in a tree: it goes through
      const lp = b.thinkP || (b.thinkP = b.pos.clone()), mv = V3((b.pos.x - lp.x) / Math.max(dt, 1e-3), (b.pos.y - lp.y) / Math.max(dt, 1e-3), (b.pos.z - lp.z) / Math.max(dt, 1e-3)); lp.copy(b.pos);
      const v = b.vel.lengthSq() > mv.lengthSq() ? b.vel : mv;
      clearBody(world, b.pos, b.w, b.h, v, v.length() > 10 || (b.stuckT || 0) > 0.25 || !!b.flying);
    }
    const c = b.calm ? 0 : b.state === 'intro' ? MOVES.indexOf('intro') << 4 : b.act ? (b.mvCode || 0) : b.openT > 0 ? MOVES.indexOf('open') << 4 : 0;
    b.netAnim = (b.netAnim & 63) | (c << 6);
  };
  const nearest = (b, list) => { let best = null, bd = 1e9; for (const p of list) { const dd = p.pos.distanceTo(b.pos); if (dd < bd) { bd = dd; best = p; } } return best; };
  const face = (b, to, dt, k = 4) => { b.yaw += wrap(Math.atan2(to.x - b.pos.x, to.z - b.pos.z) - b.yaw) * Math.min(1, dt * k); };
  const walk = (b, spd, dt) => { b.vel.x += (Math.sin(b.yaw) * spd - b.vel.x) * Math.min(1, dt * 6); b.vel.z += (Math.cos(b.yaw) * spd - b.vel.z) * Math.min(1, dt * 6); };
  // Walking into a tree or a wall: hop, and in a fight smash straight through it. Returns true if it gave up.
  const unstick = (Mg, b, dt, world, wants, fight) => {
    const moved = Math.hypot(b.vel.x, b.vel.z) > 0.5 || (b.spd || 0) > 0.5;
    b.stuckT = wants && !moved ? (b.stuckT || 0) + dt : 0;
    if (b.stuckT > 0.5 && b.onGround !== false && b.vel.y <= 0.1 && !b.hopped) { b.vel.y = 10; b.hopped = true; }
    if (b.stuckT < 0.5) b.hopped = false;
    if (b.stuckT > (fight ? 0.7 : 1.4)) {
      b.stuckT = 0;
      if (!fight) return true;
      const fw = V3(Math.sin(b.yaw), 0, Math.cos(b.yaw)), q = b.pos;
      for (let y = 0; y < Math.ceil(b.h) + 1; y++) for (let s = -1; s <= 1; s++) for (const f of [1, 2]) {
        const x = Math.floor(q.x + fw.x * (b.w / 2 + f * 0.6) + fw.z * s * 0.6), z = Math.floor(q.z + fw.z * (b.w / 2 + f * 0.6) - fw.x * s * 0.6), yy = Math.floor(q.y) + y, id = world.getBlock(x, yy, z);
        if (id && id !== B.BEDROCK && BLOCKS[id] && BLOCKS[id].hardness !== Infinity && TYPE[id] !== LIQUID) Mg.ctx.setBlock(x, yy, z, 0);
      }
      vis('burst', [q.x + fw.x * 1.5, q.y + 1, q.z + fw.z * 1.5, [[0.5, 0.4, 0.3], [0.3, 0.5, 0.2]], 20, 5, { glow: false, grav: 12, life: 0.7 }]); sfx('slam', { at: q, k: 0.5 });
    }
    return false;
  };
  const stop = b => { b.vel.x *= 0.8; b.vel.z *= 0.8; };
  const hoverAt = (b, y, dt) => { b.flying = true; b.vel.y += (y + Math.sin(b.age * 1.4) * 0.4 - b.pos.y) * dt * 4; };
  const dmul = b => (b.phase >= 3 ? 1.25 : 1) * (b.berserk ? 1.4 : 1);
  const wmul = b => (b.phase >= 3 ? 0.78 : 1) * (b.berserk ? 0.7 : 1);
  const hurtP = (Mg, b, p, n, from, knock) => Mg.hurtPlayer(p, n * dmul(b), from, knock);
  const grounded = (world, p) => { const x = Math.floor(p.pos.x), z = Math.floor(p.pos.z); return SOLID[world.getBlock(x, Math.floor(p.pos.y - 0.2), z)] || SOLID[world.getBlock(x, Math.floor(p.pos.y - 0.7), z)]; };
  const gy = (world, x, y, z) => { for (let yy = Math.floor(y) + 3; yy > Math.floor(y) - 12; yy--) if (SOLID[world.getBlock(Math.floor(x), yy, Math.floor(z))]) return yy + 1; return y; };

  // ----- roaming -----
  function roam(Mg, b, dt, world, players) {
    const d = b.def, home = b.home;
    b.flying = d.gait === 'float';
    // Aggro: someone walks into the territory, or gets right up close.
    for (const p of players) {
      const inT = Math.hypot(p.pos.x - home.x, p.pos.z - home.z) < ARENA && Math.abs(p.pos.y - home.y) < 30, close = p.pos.distanceTo(b.pos) < 12;
      if (inT || close) { startFight(Mg, b); return; }
    }
    if (b.idleT > 0) { // standing about: its own idle
      b.idleT -= dt; stop(b); b.netAnim = PC(b.idlePose);
      if (d.gait === 'float') hoverAt(b, home.y + 2.5, dt);
      return;
    }
    if (!b.wp || Math.hypot(b.wp.x - b.pos.x, b.wp.z - b.pos.z) < 1.2 || (b.wpT -= dt) < 0) {
      if (b.wp) { b.idleT = 3 + Math.random() * 4; b.idlePose = pick(d.idle); b.wp = null; return; }
      const a = Math.random() * 6.28, r = 4 + Math.random() * (ARENA - 8); b.wp = V3(home.x + Math.cos(a) * r, home.y, home.z + Math.sin(a) * r); b.wpT = 25;
    }
    b.netAnim = d.gait === 'float' ? PC('hover_ki') : 0;
    face(b, b.wp, dt, 1.6); walk(b, d.walk, dt);
    if (unstick(Mg, b, dt, world, true, false)) { b.wp = null; b.wpT = 25; }
    if (d.gait === 'float') hoverAt(b, home.y + 2.5, dt);
  }
  function startFight(Mg, b, quiet) {
    const d = b.def;
    b.calm = false; b.state = 'intro'; b.t = 2.2; b.phase = 1; b.act = null; b.fightT = 0; b.berserk = false; b.lostT = 0; b.lastMv = null; b.used = new Set();
    if (!quiet) Mg.say(d.lines.intro);
    const q = b.pos; vis('shell', [q.x, q.y + b.h / 2, q.z, d.col, 10, 1.0, 0.45]); vis('ring', [q.x, q.y + 0.2, q.z, d.col, 14, 0.9]);
    vis('word', [q.x, q.y + b.h + 1.2, q.z, d.name, d.col, 2.2]);
    sfx('roar', { at: q, pitch: d.gait === 'stomp' ? 0.75 : 1 }); sfx('boss_spawn', { at: q, delay: 0.2 }); Mg.ctx.shake(0.7);
  }
  function reset(Mg, b) {
    b.calm = true; b.state = 'roam'; b.act = null; b.hp = b.maxHp; b.phase = 1; b.flying = b.def.gait === 'float'; b.berserk = false; b.wp = null; b.idleT = 1; b.idlePose = b.def.idle[0];
    Mg.say(b.def.lines.lose);
  }
  function phaseUp(Mg, b, players) {
    const d = b.def, q = b.pos.clone();
    b.act = { k: 'roar', t: 0, end: 1.5 }; b.netAnim = PC('powerup'); stop(b); setMv(b, 'roar');
    Mg.say(b.phase === 2 ? d.lines.ph2 : d.lines.ph3);
    vis('shell', [q.x, q.y + b.h / 2, q.z, d.col, 12, 0.9, 0.5]); vis('ring', [q.x, q.y + 0.2, q.z, d.col, 14, 0.8]);
    vis('word', [q.x, q.y + b.h + 1, q.z, b.phase === 3 ? 'ENRAGED!' : 'PHASE 2', b.phase === 3 ? RED : d.col, 2.2]);
    Mg.ctx.shake(0.9); sfx('roar', { at: q, pitch: d.gait === 'stomp' ? 0.7 : 0.95 });
    for (const p of players) { const dd = p.pos.distanceTo(q); if (dd < 9) Mg.hurtPlayer(p, 2, q, 16); }
    if (b.phase === 3) b.status = {};
  }

  // ----- arena hazards (phase 2+) -----
  function hazards(Mg, b, dt, world, list) {
    b.hazT = (b.hazT ?? 3) - dt; if (b.hazT > 0) return;
    b.hazT = (b.phase >= 3 ? 2.4 : 4) * (b.berserk ? 0.7 : 1);
    for (const p of list) strikeAt(Mg, b, world, p.pos.x + rnd(5), p.pos.y, p.pos.z + rnd(5), b.def.hazard, 4.5, 1.1);
  }
  // A marked spot on the ground, then the hit lands there. kind: lightning, fire, spike, rocks, quake, boom, ki.
  function strikeAt(Mg, b, world, x, y, z, kind, dmg, delay) {
    const g = gy(world, x, y, z), col = { lightning: [0.6, 0.85, 1], fire: [1, 0.45, 0.1], spike: [0.6, 0.55, 0.75], rocks: [1, 0.6, 0.3], quake: [1, 0.3, 0.15], boom: [1, 1, 1], ki: [1, 0.85, 0.3] }[kind] || RED;
    vis('sigil', [x, g + 0.08, z, kind === 'lightning' ? 'sigil_thunder' : kind === 'fire' ? 'sigil_flame' : 'sigil_ring', col, 4.6, { dur: delay + 0.25, spin: 0.6, grow: 1.02 }]);
    vis('ring', [x, g + 0.1, z, col, 2.3, delay]);
    if (kind === 'rocks') Mg.proj(b, 'rock', V3(x + rnd(2), g + 26, z + rnd(2)), V3(rnd(1), -26 / Math.max(0.5, delay), rnd(1)), 0, [0.6, 0.55, 0.5], 0, 0, 0);
    setTimeout(() => {
      if (b.deadT >= 0 || b.calm) return;
      if (kind === 'lightning') { vis('strike', [x, g, z, col]); sfx('thunder', { at: [x, g, z], vol: 0.7 }); }
      else if (kind === 'fire') { vis('explode', [x, g + 0.3, z, col]); vis('burst', [x, g + 0.5, z, [[1, 0.5, 0.1], [1, 0.85, 0.3]], 30, 6, { grav: -4, life: 0.8 }]); sfx('pw_fire', { at: [x, g, z] }); }
      else if (kind === 'spike') { vis('burst', [x, g + 0.5, z, [[0.12, 0.1, 0.16], [0.3, 0.28, 0.4]], 34, 7, { glow: false, grav: 12, life: 0.7, up: 8 }]); vis('slam', [x, g, z, 0.5]); sfx('squelch', { at: [x, g, z] }); }
      else if (kind === 'ki') { vis('explode', [x, g + 0.3, z, col]); sfx('pw_blast', { at: [x, g, z] }); }
      else if (kind === 'boom') { vis('shell', [x, g + 1, z, WHITE, 3, 0.3, 0.6]); vis('ring', [x, g + 0.3, z, WHITE, 4, 0.4]); sfx('pw_whoosh', { at: [x, g, z], pitch: 0.6 }); }
      else { vis('slam', [x, g, z, 0.6]); vis('burst', [x, g + 0.4, z, [[0.55, 0.5, 0.45], [1, 0.45, 0.15]], 20, 7, { glow: false, grav: 16, life: 0.7 }]); sfx('slam', { at: [x, g, z], k: 0.6 }); }
      for (const p of Mg.ctx.players()) if (Math.hypot(p.pos.x - x, p.pos.z - z) < 2.4 && Math.abs(p.pos.y - g) < 3.5) hurtP(Mg, b, p, dmg, V3(x, g - 1.5, z), 10);
    }, delay * 1000);
  }

  // ----- attacks -----
  function begin(Mg, b, mv, tg, world) {
    const d = b.def, q = b.pos, wind = (mv.wind || 0.6) * wmul(b);
    b.lastMv = mv; b.act = { mv, k: mv.k, t: 0, wind, tg, stage: 0, hit: new Set(), n: 0 }; setMv(b, mv.k, 'wind'); if (mv.once) (b.used ||= new Set()).add(mv);
    if (d.fly && b.flying && !['carry', 'dash', 'dive', 'combo'].includes(mv.k)) b.flying = false; // lands for the ground moves
    const A = b.act, tp = tg.pos;
    A.dir = V3(tp.x - q.x, 0, tp.z - q.z).normalize(); b.yaw = Math.atan2(A.dir.x, A.dir.z);
    stop(b);
    if (mv.n && mv.k !== 'combo') vis('word', [q.x, q.y + b.h + 0.8, q.z, mv.n.toUpperCase(), d.col, 1.1]);
    if (mv.say) Mg.say(`${d.name}: "${mv.say}"`);
    switch (mv.k) {
      case 'combo': A.wind = 0.45 * wmul(b); b.netAnim = PC('charge'); vis('ring', [q.x, q.y + 0.15, q.z, RED, 4.2, A.wind]); break;
      case 'dash': {
        b.netAnim = PC('charge');
        const L = 26; A.len = L; A.from = q.clone();
        lineTel(world, q, A.dir, L, wind, RED);
        sfx('boss_charge', { at: q });
        break;
      }
      case 'wave': b.netAnim = PC(mv.pose || 'smash'); vis('sigil', [q.x, q.y + 0.1, q.z, 'sigil_ring', RED, mv.r * 2, { dur: wind + 0.9, spin: 0.4, grow: 1.0 }]); vis('ring', [q.x, q.y + 0.2, q.z, RED, mv.r, wind]); vis('word', [q.x, q.y + b.h + 2.2, q.z, 'JUMP!', WHITE, 1.4]); sfx('boss_charge', { at: q, pitch: 0.7 }); break;
      case 'cone': {
        b.netAnim = PC(mv.pose); const half = mv.narrow ? 0.32 : 0.6;
        for (const s of [-half, -half / 2, 0, half / 2, half]) { const a = b.yaw + s, e = V3(q.x + Math.sin(a) * mv.r, q.y, q.z + Math.cos(a) * mv.r); groundBeam(world, q, e, wind, RED, s === 0 ? 0.35 : 0.18); }
        sfx('boss_charge', { at: q }); break;
      }
      case 'volley': b.netAnim = PC(mv.pose); vis('burst', [q.x, q.y + b.h, q.z, mv.col || d.col, 16, 2, { grav: 0, life: wind }]); break;
      case 'rain': b.netAnim = PC(mv.pose); break;
      case 'grab': b.netAnim = PC(mv.pose || 'grapple'); vis('ring', [q.x + A.dir.x * 2, q.y + 0.15, q.z + A.dir.z * 2, RED, mv.reach || 4.5, 0.55 * wmul(b)]); A.wind = 0.55 * wmul(b); sfx('pw_whoosh', { at: q, pitch: 0.7 }); break;
      case 'beam': b.netAnim = PC(mv.pose); A.aim = V3(tp.x, tp.y + 1, tp.z); sfx('boss_beam', { at: q, pitch: 0.8 }); break;
      case 'dive': b.netAnim = PC('charge'); A.wind = 0.55 * wmul(b); vis('burst', [q.x, q.y + 0.3, q.z, [[0.55, 0.5, 0.45], [0.4, 0.36, 0.3]], 16, 4, { glow: false, grav: 9 }]); break;
      case 'teleport': b.netAnim = PC('fingers'); A.wind = 0.4 * wmul(b); vis('shell', [q.x, q.y + 1.2, q.z, d.col, 2.5, 0.4, 0.5]); break;
      case 'carry': b.netAnim = PC('charge'); A.from = q.clone(); lineTel(world, q, A.dir, Math.min(26, q.distanceTo(tp) + 2), wind, RED); sfx('boss_charge', { at: q, pitch: 0.7 }); break;
      case 'bomb': b.netAnim = PC('spiritbomb'); A.wind = 3.2 * wmul(b); A.sky = V3(q.x, q.y + 16, q.z); vis('shell', [q.x, q.y + 16, q.z, [0.6, 0.85, 1], 6, A.wind, 0.6]); Mg.say(`${d.name}: "Everyone... lend me your energy!"`); break;
    }
  }
  function lineTel(world, q, dir, L, dur, col) { const e = V3(q.x + dir.x * L, q.y, q.z + dir.z * L); groundBeam(world, q, e, dur, col, 0.5); for (let i = 1; i <= 4; i++) { const t = i / 4 * L, x = q.x + dir.x * t, z = q.z + dir.z * t; vis('ring', [x, gy(world, x, q.y + 1, z) + 0.12, z, col, 2.2, dur]); } }
  function groundBeam(world, a, b2, dur, col, w) { const ya = gy(world, a.x, a.y + 1, a.z) + 0.15, yb = gy(world, b2.x, a.y + 1, b2.z) + 0.15; vis('beam', [a.x, ya, a.z, b2.x, yb, b2.z, col, w, dur]); }

  function runAct(Mg, b, dt, world, players) {
    const A = b.act, d = b.def, mv = A.mv, q = b.pos; A.t += dt;
    const done = (open = 0.6) => { b.act = null; b.netAnim = 0; b.flying = d.gait === 'float'; b.cd = [0, 1.5, 1.1, 0.8][b.phase] * (b.berserk ? 0.6 : 1) + Math.random() * 0.5; if (open > 0.9) { b.openT = open; vis('word', [q.x, q.y + b.h + 0.6, q.z, 'OPEN!', [1, 0.95, 0.3], 1.1]); } else b.openT = 0; };
    if (A.k === 'roar') { stop(b); if (A.t > A.end) done(0); return; }
    if ((b.mvCode >> 4) === MOVES.indexOf(A.k)) setMv(b, A.k, A.k === 'dive' ? ['wind', 'up', 'hang', 'down', 'land'][A.stage] : A.k === 'carry' ? ['wind', 'go', 'catch', 'down'][A.stage] : (A.stage > 0 || A.t >= A.wind) ? 'go' : 'wind');
    const tg = A.tg, tp = tg.pos;
    // The tell: a white glint at its eyes a beat before the blow lands. Hit it in the wind-up to break it.
    if (!A.gl && A.stage === 0 && A.wind > 0.3 && A.t >= A.wind - 0.25 && A.k !== 'bomb') { A.gl = true; vis('sigil', [q.x + Math.sin(b.yaw) * 0.5, q.y + b.h * 0.88, q.z + Math.cos(b.yaw) * 0.5, 'sigil_star', WHITE, 1.4, { n: [Math.sin(b.yaw), 0, Math.cos(b.yaw)], dur: 0.25, spin: 3, grow: 1.5 }]); sfx('boss_charge', { at: q, vol: 0.3, pitch: 1.6 }); }
    switch (A.k) {
      case 'combo': {
        // Three or four blows, a step forward with each. Back off and they miss.
        if (A.t < A.wind) { face(b, tp, dt, 6); stop(b); return; }
        const i = Math.floor((A.t - A.wind) / 0.3);
        if (i >= mv.poses.length) { done(0.7); return; }
        if (i !== A.n - 1 || A.n === 0) {
          if (A.n <= i) {
            A.n = i + 1; b.netAnim = PC(mv.poses[i]); face(b, tp, 1, 1);
            b.vel.x = Math.sin(b.yaw) * 5; b.vel.z = Math.cos(b.yaw) * 5;
            const fw = V3(Math.sin(b.yaw), 0, Math.cos(b.yaw)), last = i === mv.poses.length - 1, reach = 2.4 + b.w;
            sfx('pw_punch', { at: q, pitch: d.gait === 'stomp' ? 0.6 : 0.9 });
            for (const p of players) { const v = p.pos.clone().sub(q); v.y = 0; const l = v.length(); if (l < reach && v.normalize().dot(fw) > 0.2 && Math.abs(p.pos.y - q.y) < b.h) { hurtP(Mg, b, p, mv.dmg * (last ? 1.6 : 1), q, last ? 20 : 8); vis('burst', [p.pos.x, p.pos.y + 1, p.pos.z, [d.col, WHITE], 10, 4, { grav: 2, life: 0.3 }]); if (last) Mg.ctx.shake(0.4); } }
            if (last && d.hay) { vis('word', [q.x + fw.x * 2, q.y + b.h + 0.4, q.z + fw.z * 2, d.hay, d.col, 1.4]); vis('boom', [q.x + fw.x, q.y + 1.2, q.z + fw.z, fw.x, 0, fw.z]); sfx('boss_slam', { at: q, pitch: 0.8 }); }
          }
        }
        return;
      }
      case 'dash': {
        if (A.stage === 0) { if (A.t < A.wind) { stop(b); return; } A.stage = 1; A.t = 0; b.netAnim = PC(mv.ground ? 'dash' : 'superpunch'); b.flying = !mv.ground; vis('boom', [q.x, q.y + 1, q.z, A.dir.x, 0, A.dir.z]); sfx('pw_whoosh', { at: q }); }
        if (A.stage === 1) {
          const spd = mv.ground ? 30 : 48; b.vel.set(A.dir.x * spd, b.flying ? (A.from.y + 0.6 - q.y) * 6 : b.vel.y, A.dir.z * spd); b.yaw = Math.atan2(A.dir.x, A.dir.z);
          if (Math.random() < dt * 30) vis('burst', [q.x, q.y + 0.3, q.z, [[0.55, 0.5, 0.45], d.col], 3, 3, { glow: false, grav: 8 }]);
          // A wall in the way doesn't stop it: it goes through, and leaves a hole.
          if ((A.walls || 0) < 4 && A.lq && A.lq.distanceTo(q) < spd * dt * 0.3 && A.t > 0.05) { A.walls = (A.walls || 0) + 1; smash(q.x + A.dir.x * (b.w / 2 + 0.9), q.y + b.h * 0.45, q.z + A.dir.z * (b.w / 2 + 0.9), 1.7); Mg.ctx.shake(0.5); sfx('boss_slam', { at: q, vol: 0.7 }); }
          (A.lq ||= q.clone()).copy(q);
          for (const p of players) if (!A.hit.has(p.id) && p.pos.distanceTo(V3(q.x, q.y + b.h * 0.4, q.z)) < b.w + 1.6) { A.hit.add(p.id); hurtP(Mg, b, p, mv.dmg, q.clone().addScaledVector(A.dir, -2), 30); if (mv.word) vis('word', [p.pos.x, p.pos.y + 2, p.pos.z, mv.word, d.col, 1]); if (!mv.ground) vis('boom', [p.pos.x, p.pos.y + 1, p.pos.z, A.dir.x, 0, A.dir.z]); Mg.ctx.shake(0.6); }
          if (q.distanceTo(A.from) > A.len || A.t > 1.0) {
            stop(b); b.vel.y = 0; b.flying = false;
            // Phase 3: it turns and comes again (each one telegraphed, shorter).
            if (b.phase >= 3 && mv.chain && (A.chain || 1) < mv.chain) { const c = (A.chain || 1) + 1; begin(Mg, b, mv, tg, world); b.act.chain = c; b.act.wind = 0.5 * wmul(b); return; }
            done(1.2);
          }
        }
        return;
      }
      case 'wave': {
        // A shockwave rolls out along the ground: be in the air when it passes you.
        stop(b);
        if (A.stage === 0) { if (A.t < A.wind) return; A.stage = 1; A.t = 0; b.netAnim = PC('land_smash'); vis('slam', [q.x, q.y, q.z, 1.2]); Mg.ctx.shake(1); sfx('boss_slam', { at: q }); smash(q.x + Math.sin(b.yaw) * 1.2, q.y - 1, q.z + Math.cos(b.yaw) * 1.2, mv.kneel ? 2.4 : 1.8, { flat: true, quiet: true }); }
        const r = 2 + A.t * 18;
        if (Math.floor(A.t / 0.09) !== A.n) { A.n = Math.floor(A.t / 0.09); vis('ring', [q.x, q.y + 0.25, q.z, [1, 0.5, 0.25], r + 0.5, 0.12]); }
        for (const p of players) { if (A.hit.has(p.id)) continue; const dd = Math.hypot(p.pos.x - q.x, p.pos.z - q.z); if (Math.abs(dd - r) < 1.6 && grounded(world, p) && Math.abs(p.pos.y - q.y) < 2.5) { A.hit.add(p.id); if (mv.kneel) { hurtP(Mg, b, p, mv.dmg, V3(p.pos.x, p.pos.y + 5, p.pos.z), 4); vis('ring', [p.pos.x, p.pos.y + 0.1, p.pos.z, [0.6, 0.55, 0.5], 2.5, 0.4]); vis('burst', [p.pos.x, p.pos.y + 0.2, p.pos.z, [[0.5, 0.42, 0.3], [0.35, 0.3, 0.22]], 16, 3, { glow: false, grav: 8, life: 0.7 }]); } else hurtP(Mg, b, p, mv.dmg, V3(q.x, q.y - 2, q.z), 14); } }
        if (r > mv.r) done(1.1);
        return;
      }
      case 'cone': {
        stop(b);
        if (A.t < A.wind) return;
        const half = mv.narrow ? 0.36 : 0.64, fw = V3(Math.sin(b.yaw), 0, Math.cos(b.yaw));
        b.netAnim = PC(mv.pose === 'clap' ? 'clap' : 'whip');
        vis('ring', [q.x + fw.x * 2, q.y + 1, q.z + fw.z * 2, d.col, 5, 0.35]);
        for (let i = 0; i < 10; i++) { const a = b.yaw + rnd(half), s = 3 + Math.random() * mv.r; vis('burst', [q.x + Math.sin(a) * s, q.y + 1, q.z + Math.cos(a) * s, [d.col, WHITE], 4, 4, { grav: 0, life: 0.3 }]); }
        vis('shell', [q.x + fw.x * 3, q.y + 1.2, q.z + fw.z * 3, d.col, 4, 0.3, 0.4]);
        Mg.ctx.shake(0.6); sfx(mv.pose === 'clap' ? 'boss_slam' : 'pw_fire', { at: q });
        for (const p of players) { const v = p.pos.clone().sub(q); v.y = 0; const l = v.length(); if (l < mv.r && l > 0.1 && Math.acos(clamp(v.normalize().dot(fw), -1, 1)) < half && Math.abs(p.pos.y - q.y) < 4) hurtP(Mg, b, p, mv.dmg, q, 22); }
        done(1.0); return;
      }
      case 'volley': {
        stop(b); face(b, tp, dt, 4);
        if (A.t < A.wind) return;
        const n = b.phase >= 3 ? mv.ph3n : mv.n2;
        if (A.n < n && A.t >= A.wind + A.n * 0.18) {
          const p = players[A.n % players.length] || tg; A.n++;
          b.netAnim = PC(mv.pose === 'lift' ? 'throw' : mv.pose);
          const o = V3(q.x, q.y + b.h * 0.85, q.z), t = V3(p.pos.x + (A.n > 1 ? rnd(2) : 0), p.pos.y + 0.8, p.pos.z + (A.n > 1 ? rnd(2) : 0));
          if (mv.shape === 'rock') { const dd = t.clone().sub(o), dist = Math.hypot(dd.x, dd.z), time = Math.max(0.7, dist / 20); vis('sigil', [t.x, gy(world, t.x, t.y, t.z) + 0.1, t.z, 'sigil_ring', RED, 6, { dur: time + 0.2, spin: 0.5, grow: 1 }]); Mg.proj(b, 'rock', o, V3(dd.x / time, dd.y / time + 7 * time, dd.z / time), 14, [0.6, 0.55, 0.5], mv.dmg * dmul(b), 3, 2); }
          else Mg.proj(b, mv.shape, o, t.sub(o).normalize().multiplyScalar(mv.homing ? 15 : 22), 0, mv.col || d.col, mv.dmg * dmul(b), 1.6, 0, !!mv.web, mv.homing ? p : null);
          sfx(mv.shape === 'rock' ? 'boss_slam' : 'pw_blast', { at: q, vol: 0.6 });
        }
        if (A.n >= n && A.t > A.wind + n * 0.18 + 0.4) done(mv.shape === 'rock' ? 1.0 : 0.6);
        return;
      }
      case 'rain': {
        stop(b);
        if (A.stage === 0 && A.t >= A.wind) {
          A.stage = 1; const n = b.phase >= 3 ? 7 : 5;
          for (const p of players) { if (Math.hypot(p.pos.x - b.home.x, p.pos.z - b.home.z) > LEASH) continue; for (let i = 0; i < n; i++) { const x = p.pos.x + (i ? rnd(6) : 0), z = p.pos.z + (i ? rnd(6) : 0); setTimeout(() => { if (b.deadT < 0 && !b.calm) strikeAt(Mg, b, world, x, p.pos.y, z, mv.fx, mv.dmg, 0.95); }, i * 160); } }
          if (mv.fx === 'lightning') sfx('thunder', { at: q, vol: 0.5 });
        }
        if (A.t > A.wind + 1.6) done(0.9);
        return;
      }
      case 'grab': {
        stop(b);
        if (A.t < A.wind) { face(b, tp, dt, 6); return; }
        if (A.stage === 0) {
          A.stage = 1; b.netAnim = PC('superpunch');
          const reach = (mv.reach || 4.5) + b.w * 0.5, fw = V3(Math.sin(b.yaw), 0, Math.cos(b.yaw)); let got = false;
          for (const p of players) { const v = p.pos.clone().sub(q); v.y = 0; if (v.length() < reach && v.normalize().dot(fw) > 0.3 && Math.abs(p.pos.y - q.y) < 3) { got = true; hurtP(Mg, b, p, mv.dmg, V3(p.pos.x, p.pos.y - 3, p.pos.z), 34); smash(p.pos.x, p.pos.y - 0.8, p.pos.z, 1.6, { flat: true, quiet: true }); vis('explode', [p.pos.x, p.pos.y + 1, p.pos.z, d.col]); Mg.ctx.shake(0.8); } }
          sfx(got ? 'boss_slam' : 'pw_whoosh', { at: q });
          A.missed = !got;
        }
        if (A.t > A.wind + 0.4) done(A.missed ? 1.8 : 0.6); // dodge it and it's wide open
        return;
      }
      case 'beam': {
        stop(b);
        const o = V3(q.x, q.y + b.h * 0.78, q.z), want = V3(tp.x, tp.y + 1, tp.z);
        if (A.stage === 0) {
          // Charging: a thin line tracks you, then locks for the last moment before it fires.
          const lock = A.wind - 0.5;
          if (A.t < lock) { A.aim.lerp(want, Math.min(1, dt * 3)); face(b, A.aim, dt, 6); }
          if (Math.floor(A.t / 0.15) !== A.n) { A.n = Math.floor(A.t / 0.15); const dd = A.aim.clone().sub(o).normalize(), e = o.clone().addScaledVector(dd, 34); vis('beam', [o.x, o.y, o.z, e.x, e.y, e.z, A.t < lock ? RED : WHITE, A.t < lock ? 0.05 : 0.12, 0.17]); vis('burst', [o.x + Math.sin(b.yaw) * 0.8, o.y, o.z + Math.cos(b.yaw) * 0.8, mv.col, 6, 1.5, { grav: 0, life: 0.3 }]); }
          if (A.t >= A.wind) { A.stage = 1; A.t = 0; A.n = -1; A.dir3 = A.aim.clone().sub(o).normalize(); if (mv.pose === 'kame') Mg.say(`${d.name}: "...HAAAAAA!"`); sfx('pw_beam', { at: q }); Mg.ctx.shake(0.5); }
          return;
        }
        // Firing: sweeps slowly toward you. Get behind something solid.
        const tgt = want.clone().sub(o).normalize(); A.dir3.lerp(tgt, Math.min(1, dt * 0.55)).normalize(); b.yaw = Math.atan2(A.dir3.x, A.dir3.z);
        if (Math.floor(A.t / 0.1) !== A.n) {
          A.n = Math.floor(A.t / 0.1);
          const hit = world.raycast(o, A.dir3, 40), L = hit ? (hit.t ?? o.distanceTo(V3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5))) : 40, e = o.clone().addScaledVector(A.dir3, L);
          vis('beam', [o.x, o.y, o.z, e.x, e.y, e.z, mv.col, 0.55, 0.14]); vis('beam', [o.x, o.y, o.z, e.x, e.y, e.z, WHITE, 0.2, 0.14]); vis('burst', [e.x, e.y, e.z, [mv.col, WHITE], 8, 4, { grav: 1, life: 0.35 }]);
          for (const p of players) { const c = p.pos.clone().add(V3(0, 1, 0)), t = clamp(c.clone().sub(o).dot(A.dir3), 0, L); if (o.clone().addScaledVector(A.dir3, t).distanceTo(c) < 1.5) hurtP(Mg, b, p, mv.dmg, o, 5); }
          if (hit && hit.id !== B.BEDROCK && BLOCKS[hit.id] && BLOCKS[hit.id].hardness !== Infinity && TYPE[hit.id] !== LIQUID && Math.random() < 0.35) Mg.ctx.setBlock(hit.x, hit.y, hit.z, 0);
        }
        if (A.t > 1.5) done(1.5);
        return;
      }
      case 'dive': {
        // Up into the sky; a marker hunts you on the ground, locks, and it comes down there. Keep moving.
        if (A.stage === 0) { stop(b); if (A.t < A.wind) return; A.stage = 1; A.t = 0; b.flying = true; b.vel.set(0, mv.leap ? 22 : 30, 0); b.netAnim = PC(mv.leap ? 'leap' : 'fly_viltrum'); sfx('pw_whoosh', { at: q, pitch: 0.5 }); vis('burst', [q.x, q.y + 0.3, q.z, [[0.55, 0.5, 0.45], [0.4, 0.36, 0.3]], 30, 6, { glow: false, grav: 10 }]); A.mark = V3(tp.x, tp.y, tp.z); }
        if (A.stage === 1 || A.stage === 2) {
          b.vel.x *= 0.9; b.vel.z *= 0.9; b.vel.y = A.stage === 1 ? Math.max(0, (A.mark.y + 22 - q.y) * 3) : 0;
          if (A.stage === 1) A.mark.lerp(V3(tp.x, tp.y, tp.z), Math.min(1, dt * 5));
          if (Math.floor(A.t / 0.2) !== A.n) { A.n = Math.floor(A.t / 0.2); const g = gy(world, A.mark.x, A.mark.y + 1, A.mark.z); vis('sigil', [A.mark.x, g + 0.1, A.mark.z, 'sigil_ring', A.stage === 1 ? RED : WHITE, 10, { dur: 0.25, spin: 1, grow: 1 }]); }
          if (A.stage === 1 && A.t > 1.3) { A.stage = 2; A.t = 0; vis('ring', [A.mark.x, gy(world, A.mark.x, A.mark.y + 1, A.mark.z) + 0.15, A.mark.z, WHITE, 5.5, 0.6]); sfx('boss_charge', { at: A.mark }); }
          if (A.stage === 2 && A.t > 0.6 * wmul(b)) { A.stage = 3; A.t = 0; b.netAnim = PC(mv.leap ? 'smash' : 'fly_dive'); }
          return;
        }
        if (A.stage === 3) {
          const g = gy(world, A.mark.x, A.mark.y + 1, A.mark.z), to = V3(A.mark.x, g, A.mark.z), dv = to.clone().sub(q), l = dv.length();
          if (l < 1.2 || A.t > 0.8) { q.copy(to); b.vel.set(0, 0, 0); b.flying = false; A.stage = 4; A.t = 0; b.netAnim = PC('land_smash'); crater(Mg, b, world, to, mv.dmg); }
          else b.vel.copy(dv.normalize().multiplyScalar(Math.max(40, l * 6)));
          return;
        }
        stop(b); if (A.t > 0.2) done(1.6); // stuck in the crater for a moment
        return;
      }
      case 'carry': {
        if (A.stage === 0) { stop(b); face(b, tp, dt, 6); if (A.t < A.wind) return; A.stage = 1; A.t = 0; b.flying = true; b.netAnim = PC('fly_viltrum'); vis('boom', [q.x, q.y + 1, q.z, A.dir.x, 0.2, A.dir.z]); sfx('pw_whoosh', { at: q, pitch: 0.6 }); }
        if (A.stage === 1) { // straight at you
          const to = V3(tp.x, tp.y + 0.6, tp.z), dv = to.clone().sub(q), l = dv.length();
          // Moved straight there (not by velocity), so a hill or a tree in the way can't make him miss: he smashes through.
          dv.normalize(); if (A.t > 0.45) dv.copy(A.ld ||= dv.clone()); // homes in at first, then commits: a late sidestep makes him miss
          q.addScaledVector(dv, Math.min(Math.max(0, l - 1), clamp(l * 6, 22, 54) * dt)); b.vel.set(0, 0, 0); b.target.copy(q); b.yaw = Math.atan2(dv.x, dv.z);
          if (l < b.w + 1.5) {
            A.stage = 2; A.t = 0; b.netAnim = PC('grapple');
            vis('word', [tp.x, tp.y + 2.6, tp.z, mv.n.toUpperCase(), d.col, 1.5]); vis('boom', [tp.x, tp.y + 1, tp.z, 0, 1, 0]); Mg.ctx.shake(0.7); sfx('boss_slam', { at: q });
            if (mv.say) Mg.say(`${d.name}: "${mv.say}"`); else if (mv.mode === 'space') Mg.say(`${d.name}: "Come. I will show you what Viltrum did to the last world that defied it."`);
            hurtP(Mg, b, tg, mv.dmg * (mv.mode === 'space' ? 1 : 0.3), q, 0);
            const msg = { mode: mv.mode, k: b.info.wb, hpK: b.hp / b.maxHp, ph: b.phase, dmg: mv.dmg * dmul(b) };
            if (tg.id === 'me') W.onNet(msg); else if (opt.send) opt.send({ t: 'wbcarry', to: tg.id, ...msg });
          } else if (A.t > 1.1) { b.flying = false; b.vel.set(0, 0, 0); if (b.used) b.used.delete(mv); done(1.8); } // missed: wide open, and he'll try again later
          return;
        }
        if (A.stage === 2) { // holding you, going up
          const up = mv.mode === 'space' || A.t < 1.15;
          b.netAnim = PC(up ? 'fly_viltrum' : 'fly_dive'); b.vel.set(0, 0, 0);
          q.set(tp.x - Math.sin(b.yaw) * 0.9, tp.y - 0.3, tp.z - Math.cos(b.yaw) * 0.9); b.target.copy(q);
          if (Math.random() < dt * 30) M.fx.emit({ x: q.x + rnd(0.4), y: q.y, z: q.z + rnd(0.4), vx: 0, vy: up ? -20 : 20, vz: 0, life: 0.35, color: WHITE, grav: 0, drag: 0, glow: true });
          if (mv.mode === 'space') {
            if (tp.y >= SPACE_HOLD - 2 || A.t > 3.8) {
              if (!(opt.hasDim && opt.hasDim('viltrum'))) { b.flying = false; done(1.5); return; }
              A.stage = 4; A.t = 0; A.sf = { hp0: b.hp, mode: 'brawl', mt: 0, i: 0, n: 0 };
              b.vel.set(-Math.sin(b.yaw) * 8, 2, -Math.cos(b.yaw) * 8); // shoves off you
              Mg.say(`${d.name}: "Look down. Your whole world, and no one to save you. Now fight me."`);
              vis('shell', [q.x, q.y + 1, q.z, d.col, 6, 0.5, 0.4]);
            }
            return;
          }
          if (A.t > 1.15) { A.stage = 3; A.t = 0; }
          return;
        }
        if (A.stage >= 4) { spaceFight(Mg, b, A, dt, tg, done); return; }
        // "Think, Mark!": straight down with you, into the ground
        const g = gy(world, tp.x, tp.y + 1, tp.z), to = V3(tp.x, g, tp.z); b.netAnim = PC('fly_dive');
        const dv = to.clone().sub(q), l = dv.length();
        if (l < 2.2 || tp.y < to.y + 0.6 || A.t > 2.4) { q.copy(to); b.vel.set(0, 0, 0); b.flying = false; b.netAnim = PC('land_smash'); vis('slam', [to.x, to.y, to.z, 1.6]); vis('ring', [to.x, to.y + 0.2, to.z, d.col, 10, 0.7]); Mg.ctx.shake(1); sfx('boss_slam', { at: to }); done(1.4); }
        else b.vel.copy(dv.normalize().multiplyScalar(Math.max(40, l * 8)));
        return;
      }
      case 'teleport': {
        stop(b);
        if (A.t < A.wind) return;
        const away = q.clone().sub(tp); away.y = 0; away.normalize();
        const to = V3(tp.x - away.x * 2.6, tp.y + 0.2, tp.z - away.z * 2.6);
        vis('shell', [q.x, q.y + 1.2, q.z, d.col, 2.5, 0.3, 0.6]); q.copy(to); b.target.copy(to); vis('shell', [to.x, to.y + 1.2, to.z, d.col, 2.5, 0.3, 0.6]); sfx('teleport', { at: to });
        b.yaw = Math.atan2(tp.x - to.x, tp.z - to.z);
        begin(Mg, b, d.moves.find(m => m.k === 'combo'), tg, world); b.act.wind = 0.3;
        return;
      }
      case 'bomb': {
        stop(b); hoverAt(b, b.home.y + 3, dt);
        if (A.stage === 0) {
          if (Math.floor(A.t / 0.25) !== A.n) { A.n = Math.floor(A.t / 0.25); vis('burst', [A.sky.x, A.sky.y, A.sky.z, [[0.6, 0.85, 1], WHITE], 10, 6, { grav: 0, life: 0.4 }]); }
          if (A.t >= A.wind - 1.2 && !A.locked) { A.locked = V3(tp.x, tp.y, tp.z); const g = gy(world, tp.x, tp.y + 1, tp.z); vis('sigil', [tp.x, g + 0.1, tp.z, 'sigil_ring', WHITE, 20, { dur: 2.4, spin: 0.4, grow: 1 }]); vis('word', [tp.x, tp.y + 3, tp.z, 'RUN!', WHITE, 1.6]); }
          if (A.t >= A.wind) {
            A.stage = 1; b.netAnim = PC('throw'); const L = A.locked, o = A.sky.clone(), v = L.clone().sub(o), time = 1.1;
            vis('proj', ['orb', o.x, o.y, o.z, v.x, v.y, v.z, [0.6, 0.85, 1], 0, v.length() / time, 0, 3, 6]);
            setTimeout(() => {
              if (b.deadT >= 0) return; const g = gy(world, L.x, L.y + 1, L.z);
              vis('explode', [L.x, g + 1, L.z, [0.6, 0.85, 1]]); vis('shell', [L.x, g + 1, L.z, [0.7, 0.9, 1], 10, 0.6, 0.6]); vis('ring', [L.x, g + 0.3, L.z, WHITE, 14, 0.8]); Mg.ctx.shake(1.3); sfx('explosion', { at: [L.x, g, L.z] }); smash(L.x, g - 0.5, L.z, 3.2);
              for (const p of Mg.ctx.players()) { const dd = p.pos.distanceTo(V3(L.x, g, L.z)); if (dd < 9.5) hurtP(Mg, b, p, mv.dmg * (1 - dd / 20), V3(L.x, g - 1, L.z), 26); }
            }, time * 1000);
          }
          return;
        }
        if (A.t > A.wind + 1.4) done(2.0);
        return;
      }
    }
  }
  // ----- the fight at the edge of space (Thragg's carry, between the climb and the throw) -----
  // Zero gravity for both of you. He brawls up close, grabs and pounds you, or backs off and comes through you
  // like a missile (a red line shows the path: move off it). After a dash he's OPEN. Hurt him enough, or hold out,
  // and he ends it: he grabs you, hauls you over his head and hurls you down to Viltrum.
  function spaceFight(Mg, b, A, dt, tg, done) {
    const d = b.def, q = b.pos, tp = tg.pos, S = A.sf, mv = A.mv;
    b.flying = true; S.mt += dt;
    const to = V3(tp.x - q.x, tp.y + 0.2 - q.y, tp.z - q.z), l = to.length();
    const steer = (want, k = 5) => { b.vel.x += (want.x - b.vel.x) * Math.min(1, dt * k); b.vel.y += (want.y - b.vel.y) * Math.min(1, dt * k); b.vel.z += (want.z - b.vel.z) * Math.min(1, dt * k); };
    const fw = () => V3(Math.sin(b.yaw), 0, Math.cos(b.yaw));
    const close = (gap = 2.4) => { if (l > gap) steer(to.clone().normalize().multiplyScalar(Math.min(26, (l - gap) * 6))); else steer(V3(0, (tp.y + 0.2 - q.y) * 3, 0), 3); };
    const blow = (n, knock, word) => {
      if (l < 3.4) { hurtP(Mg, b, tg, n, q, knock); vis('burst', [tp.x, tp.y + 1, tp.z, [d.col, WHITE], 10, 4, { grav: 0, life: 0.3 }]); if (word) vis('word', [tp.x, tp.y + 2.3, tp.z, word, d.col, 1.2]); Mg.ctx.shake(0.35); }
      sfx('pw_punch', { at: q, pitch: 0.8 });
    };
    const next = () => { S.i++; S.mt = 0; S.n = 0; S.mode = ['dash', 'brawl', 'grab', 'brawl', 'dash'][S.i % 5]; };
    // He's had enough: the throw.
    if (S.mode !== 'throw' && (A.t > 18 || b.hp < S.hp0 - b.maxHp * 0.12) && S.mode !== 'dash') { S.mode = 'throw'; S.mt = 0; Mg.say(`${d.name}: "ENOUGH. You will die on Viltrum, with the rest of them."`); }
    if (S.mode !== 'dash' || S.mt > 0.9) face(b, tp, dt, 8);
    switch (S.mode) {
      case 'brawl': { // trading blows, both hands free
        setMv(b, 'spacefight', 'brawl'); close(2.2); b.netAnim = PC(S.n % 2 ? 'hook' : 'jab');
        if (S.mt > 0.35 + S.n * 0.42) { S.n++; blow(2.2, 6, S.n === 4 ? d.hay : null); b.netAnim = PC(S.n === 4 ? 'superpunch' : S.n % 2 ? 'hook' : 'jab'); }
        if (S.n >= 4) next();
        return;
      }
      case 'grab': { // by the throat, pounding
        if (l > 2.6 && S.mt < 1.2) { setMv(b, 'spacefight', 'brawl'); close(1.6); b.netAnim = PC('fly_viltrum'); return; }
        if (!S.held) { S.held = true; S.mt = 0; vis('word', [tp.x, tp.y + 2.4, tp.z, 'GOT YOU.', d.col, 1.3]); }
        setMv(b, 'spacefight', 'grab'); b.netAnim = PC('grapple');
        steer(V3(tp.x - fw().x * 1.3 - q.x, tp.y - q.y, tp.z - fw().z * 1.3 - q.z).multiplyScalar(8), 8);
        if (S.mt > 0.25 + S.n * 0.28) { S.n++; blow(1.6, 0, null); }
        if (S.mt > 1.6) { blow(3, 22, 'PATHETIC.'); vis('boom', [tp.x, tp.y + 1, tp.z, fw().x, 0, fw().z]); S.held = false; next(); }
        return;
      }
      case 'dash': { // back off, line up, come through you like a missile
        if (S.n === 0) { S.n = 1; S.from = q.clone(); S.back = to.clone().normalize().multiplyScalar(-1); }
        if (S.mt < 0.5) { setMv(b, 'dash', 'wind'); steer(S.back.clone().multiplyScalar(14)); b.netAnim = PC('hover_viltrum'); return; }
        if (S.mt < 1.25) {
          setMv(b, 'dash', 'wind'); steer(V3(0, 0, 0), 6); b.netAnim = PC('charge');
          S.dir = V3(tp.x - q.x, tp.y + 0.6 - q.y, tp.z - q.z).normalize(); // aims at you until the line locks
          if (S.mt < 1.0 && Math.floor(S.mt / 0.12) !== S.k) { S.k = Math.floor(S.mt / 0.12); const e = q.clone().addScaledVector(S.dir, 30); vis('beam', [q.x, q.y + 1, q.z, e.x, e.y + 1, e.z, RED, 0.08, 0.14]); }
          if (S.mt >= 1.0 && !S.locked) { S.locked = true; const e = q.clone().addScaledVector(S.dir, 30); vis('beam', [q.x, q.y + 1, q.z, e.x, e.y + 1, e.z, WHITE, 0.16, 0.3]); sfx('boss_charge', { at: q }); }
          return;
        }
        if (!S.went) { S.went = true; vis('boom', [q.x, q.y + 1, q.z, S.dir.x, S.dir.y, S.dir.z]); sfx('pw_whoosh', { at: q, pitch: 0.5 }); }
        setMv(b, 'dash', 'go'); b.netAnim = PC('superpunch'); b.vel.copy(S.dir).multiplyScalar(50); b.yaw = Math.atan2(S.dir.x, S.dir.z);
        if (Math.random() < dt * 40) M.fx.emit({ x: q.x, y: q.y + 1, z: q.z, vx: 0, vy: 0, vz: 0, life: 0.6, color: WHITE, grav: 0, drag: 0, glow: true, size: 0.3 });
        if (!S.hit && tp.distanceTo(V3(q.x, q.y + 0.4, q.z)) < b.w + 1.6) { S.hit = true; hurtP(Mg, b, tg, mv.dmg * 1.5, q.clone().addScaledVector(S.dir, -2), 28); vis('word', [tp.x, tp.y + 2, tp.z, 'FALL.', d.col, 1.4]); Mg.ctx.shake(0.7); }
        if (S.mt > 1.85) { b.vel.multiplyScalar(0.2); S.locked = S.went = S.hit = false; b.openT = 1.4; vis('word', [q.x, q.y + b.h + 0.6, q.z, 'OPEN!', [1, 0.95, 0.3], 1.1]); S.mode = 'open'; S.mt = 0; }
        return;
      }
      case 'open': setMv(b, 'open'); steer(V3(0, 0, 0), 2); b.netAnim = PC('stagger'); if (S.mt > 1.4) next(); return;
      case 'throw': { // grab, haul back, hurl
        if (!S.got) { setMv(b, 'spacefight', 'brawl'); close(1.4); b.netAnim = PC('fly_viltrum'); if (l < 2.4 || S.mt > 2) { S.got = true; S.mt = 0; } return; }
        setMv(b, 'spacefight', 'throw'); b.netAnim = PC('throw'); steer(V3(tp.x - fw().x * 1.1 - q.x, tp.y + 0.5 - q.y, tp.z - fw().z * 1.1 - q.z).multiplyScalar(8), 8);
        if (S.mt > 0.6 && !S.sent) {
          S.sent = true; hurtP(Mg, b, tg, mv.dmg, V3(tp.x, tp.y + 3, tp.z), 0);
          const msg = { mode: 'throw', hpK: b.hp / b.maxHp, ph: b.phase }; // the damage you did up there carries over to Viltrum
          if (tg.id === 'me') W.onNet(msg); else if (opt.send) opt.send({ t: 'wbcarry', to: tg.id, ...msg });
        }
        if (S.mt > 1.5) { Mg.say(`${d.name} dives after his prey... down to Viltrum.`); W.gone.set(b.id, Date.now() + 3 * 60 * 1000); Mg.remove(b); }
        return;
      }
    }
  }
  function crater(Mg, b, world, at, dmg) {
    const d = b.def;
    vis('slam', [at.x, at.y, at.z, 1.6]); vis('ring', [at.x, at.y + 0.2, at.z, d.col, 10, 0.7]); vis('shell', [at.x, at.y + 0.5, at.z, [1, 0.9, 0.7], 5, 0.4, 0.4]);
    vis('burst', [at.x, at.y + 0.5, at.z, [[0.55, 0.5, 0.45], [0.4, 0.33, 0.25]], 60, 10, { glow: false, grav: 14, life: 1.1, up: 7 }]);
    Mg.ctx.shake(1.3); sfx('boss_slam', { at }); sfx('explosion', { at, k: 0.6 });
    smash(at.x, at.y - 1, at.z, 2.8, { flat: true, quiet: true }); // the ground caves in where it lands
    for (const p of Mg.ctx.players()) { const dd = p.pos.distanceTo(at); if (dd < 6.5) hurtP(Mg, b, p, dmg * (1 - dd / 13), V3(at.x, at.y - 1.5, at.z), 24); }
  }

  // ---------- damage ----------
  BOSS_HOOKS.hurt = (Mg, b, dmg, from) => {
    if (b.calm) { startFight(Mg, b); return 0; } // hitting it wakes it up (no free damage while it roars)
    const n = dmg * b.def.armor * (b.openT > 0 ? 1.6 : 1);
    // Poise: hit it hard enough while it's winding up (or between moves) and it staggers, the move broken.
    b.poise = (b.poise || 0) + n; const A = b.act;
    if (Mg.authority && b.poise > b.maxHp * 0.06 && !(b.poiseCd > 0) && b.state === 'fight' && (!A || (A.k !== 'roar' && A.k !== 'carry' && A.stage === 0 && A.t < A.wind))) {
      b.poise = 0; b.poiseCd = 7; b.act = null; b.cd = 1.2; b.openT = 0.9; b.vel.x *= 0.2; b.vel.z *= 0.2;
      const q = b.pos; vis('ring', [q.x, q.y + b.h * 0.6, q.z, [1, 0.95, 0.4], 3, 0.3]); vis('burst', [q.x, q.y + b.h * 0.7, q.z, [[1, 0.95, 0.4], WHITE], 14, 5, { grav: 2, life: 0.35 }]); sfx('boss_slam', { at: q, vol: 0.5, pitch: 1.3 });
    }
    return n;
  };
  BOSS_HOOKS.kill = (Mg, b) => {
    const d = b.def, q = b.pos, world = Mg.ctx.world();
    b.act = null; b.netAnim = PC('downed');
    vis('shell', [q.x, q.y + 1.5, q.z, WHITE, 14, 1.2, 0.5]); vis('explode', [q.x, q.y + 1.5, q.z, d.col]); Mg.ctx.shake(1.2);
    Mg.say(d.lines.down);
    setTimeout(() => Mg.say(`★ ${d.name} defeated! The ${d.title} will be back in 10 minutes. ★`), 2200);
    const drop = (id, n) => id && Mg.ctx.drop(id, n, q.x, q.y + 1, q.z);
    drop(B.DIAMOND_ORE, 6); drop(B.GOLD_BLOCK, 3); drop(B.DIAMOND_BLOCK, 1);
    if (world) setDown(world, b.id);
    Mg.ctx.bossDefeated(b.type);
  };
  BOSS_HOOKS.dying = (Mg, b, dt) => {
    if (!b.markedDown) { b.markedDown = true; const w = Mg.ctx.world(); if (w && b.id.startsWith('wb_')) { setDown(w, b.id); if (w.dim === 'viltrum') setDown(w, 'wb_earth_' + b.info.wb); } }
    b.root.position.copy(b.pos);
    const pm = b.pm, d = b.def;
    pm.animate(dt, { yaw: b.yaw + Math.PI, pitch: 0, speed: 0, moveYaw: b.yaw + Math.PI, pose: b.deadT < 1.2 ? 'downed' : 'ko' });
    try { animateBoss(pm, { hero: b.info.wb, move: 'dying', pose: b.deadT < 1.2 ? 'downed' : 'ko', t: b.deadT, dt, speed: 0, calm: false, phase: 3, flying: false, holding: false, age: b.age }); } catch (e) { }
    if (Math.random() < dt * 14) Mg.fx.burst(b.pos.x + rnd(1), b.pos.y + Math.random() * b.h * 0.5, b.pos.z + rnd(1), [d.col, WHITE], 5, 3, { grav: -1, life: 0.6 });
    if (b.deadT > 2.6 && !b.gone) { b.gone = true; Mg.fx.burst(b.pos.x, b.pos.y + 1, b.pos.z, [d.col, WHITE], 60, 9, { grav: 0, life: 0.9 }); b.root.visible = false; }
  };

  // ---------- animation (everyone) ----------
  BOSS_HOOKS.animate = (Mg, b, dt) => {
    const d = b.def, pm = b.pm;
    if (!b.skinReady && skins[b.info.wb]) { b.skinReady = true; const sk = skins[b.info.wb]; pm.setSkin(sk.canvas, sk.slim); }
    // Everyone getting snapshots: carry it on along the way it was going between snapshots, so a fast boss
    // (a 50 m/s dash, the climb to space) stays where it really is instead of trailing behind.
    if (!Mg.authority) {
      const T = b.target; if (!b.nT) { b.nT = T.clone(); b.nV = V3(0, 0, 0); b.nAge = 0; }
      if (!T.equals(b.nT)) { if (T.distanceTo(b.nT) > 25) { b.nV.set(0, 0, 0); b.pos.copy(T); } else { b.nV.subVectors(T, b.nT).divideScalar(Math.max(0.05, b.nAge)); if (b.nV.length() > 90) b.nV.setLength(90); } b.nT.copy(T); b.nAge = 0; }
      else b.nAge += dt;
      const pred = b.nT.clone().addScaledVector(b.nV, Math.min(b.nAge, 0.18)); b.pos.lerp(pred, Math.min(1, dt * 16));
    }
    // Carried off: on your own screen he's right there in front of you, face to face, the whole way.
    const C = W.carry;
    if (C && C.k === b.info.wb && (C.mode === 'slam' || (C.mode === 'space' && (!C.float || (C.throw && C.t2 < 0.6))))) {
      const p = opt.player && opt.player();
      if (p) { const fx2 = -Math.sin(p.yaw || 0), fz2 = -Math.cos(p.yaw || 0), up = C.mode === 'slam' && C.down ? 0.9 : -0.15; b.pos.set(p.pos.x + fx2 * 1.25, p.pos.y + up, p.pos.z + fz2 * 1.25); b.yaw = Math.atan2(-fx2, -fz2); if (Mg.authority) b.target.copy(b.pos); }
    }
    b.root.position.copy(b.pos); b.root.rotation.set(0, 0, 0);
    // Speed from how it actually moved (works the same for the lead and for everyone getting snapshots).
    const lp = b.lastP || (b.lastP = b.pos.clone()), mvx = (b.pos.x - lp.x) / Math.max(dt, 1e-3), mvz = (b.pos.z - lp.z) / Math.max(dt, 1e-3); lp.copy(b.pos);
    b.spd = (b.spd || 0) + (clamp(Math.hypot(mvx, mvz), 0, 60) - (b.spd || 0)) * Math.min(1, dt * 8);
    if (b.spd > 0.3) b.mvYaw = Math.atan2(mvx, mvz);
    const pose = POSES[b.netAnim & 63] || (d.gait === 'float' ? (b.spd > 3 ? 'fly_ki' : 'hover_ki') : '');
    const me = Mg.ctx.localPos(), fighting = !b.calm;
    const lookYaw = fighting && me ? Math.atan2(me.x - b.pos.x, me.z - b.pos.z) : b.yaw;
    // The slow ones walk slow on purpose: a calmer stride (lower speed fed to the rig) for a heavier, deliberate gait.
    const slow = b.calm && d.gait !== 'prowl' ? 0.7 : 1;
    pm.animate(dt, { yaw: lookYaw + Math.PI, pitch: 0, speed: pose ? 0 : b.spd * slow, moveYaw: (b.mvYaw ?? b.yaw) + Math.PI, sneak: d.gait === 'prowl' && !pose, swinging: false, pose, prop: d.prop || null, mask: false, eyes: b.phase >= 3 || b.berserk ? d.eyes : null });
    const P = pm.parts, t = b.age, walkK = clamp(b.spd / 2, 0, 1) * (pose ? 0 : 1);
    // Their own walks and every move's character animation live in js/bossanims.js.
    const mc = b.netAnim >> 6, mvs = mvName(mc); if (mc !== b.amc) { b.amc = mc; b.amT = 0; } else b.amT = (b.amT || 0) + dt;
    try { animateBoss(pm, { hero: b.info.wb, move: mvs, pose, t: b.amT, dt, speed: b.spd, calm: b.calm, phase: b.phase || 1, flying: /fly|hover/.test(pose), holding: mvs === 'carry:catch' || mvs === 'spacefight:grab' || mvs === 'spacefight:throw', space: mvs.startsWith('spacefight') || (b.pos.y > SPACE_HOLD - 14 && !b.calm), age: b.age }); } catch (e) { if (!W.animErr) { W.animErr = true; console.warn('bossanims', e); } }
    // Heavy footfalls: the ground shakes, dust kicks up, a deep thud (louder the bigger they are).
    if (d.heavy && !pose && b.spd > 0.4 && d.gait !== 'float') {
      const step = Math.floor(pm.anim.limb / Math.PI);
      if (step !== b.stepN) {
        b.stepN = step;
        const side = step & 1 ? 1 : -1, fx2 = b.pos.x + Math.cos(b.mvYaw || 0) * side * 0.3 * d.scale, fz2 = b.pos.z - Math.sin(b.mvYaw || 0) * side * 0.3 * d.scale;
        Mg.fx.burst(fx2, b.pos.y + 0.1, fz2, [[0.55, 0.5, 0.45], [0.42, 0.38, 0.33]], Math.round(4 + d.heavy * 8), 1.6 + d.heavy * 2, { glow: false, grav: 4, life: 0.7 });
        if (d.fire) Mg.fx.burst(fx2, b.pos.y + 0.1, fz2, [[1, 0.45, 0.1], [1, 0.8, 0.2]], 6, 1.2, { grav: -3, life: 0.6 });
        if (me) { const dist = Math.hypot(me.x - b.pos.x, me.z - b.pos.z); if (dist < 30) { Mg.ctx.shake(d.heavy * 0.35 * (1 - dist / 30)); sfx('slam', { at: b.pos, k: 0.25 + d.heavy * 0.3, pitch: 0.55 - d.heavy * 0.15, vol: 0.5 + d.heavy * 0.4 }); } }
      }
    }
    // Auras and the hero's own flair.
    const ph = b.phase || 1;
    if (d.fire && Math.random() < dt * 22) Mg.fx.emit({ x: b.pos.x + rnd(0.25), y: b.pos.y + b.h * 0.92 + Math.random() * 0.3, z: b.pos.z + rnd(0.25), vx: rnd(0.4), vy: 2.2, vz: rnd(0.4), life: 0.5, color: Math.random() < 0.5 ? [1, 0.45, 0.1] : [1, 0.85, 0.3], grav: -1, drag: 0.5, glow: true, size: 0.22 });
    if (d.gait === 'float' && Math.random() < dt * 18) Mg.fx.emit({ x: b.pos.x + rnd(0.6), y: b.pos.y + Math.random() * b.h, z: b.pos.z + rnd(0.6), vx: 0, vy: 2.5, vz: 0, life: 0.5, color: d.col, grav: -1, drag: 0.3, glow: true, size: 0.16 });
    if (d.gait === 'storm' && Math.random() < dt * (ph >= 2 ? 6 : 1.5)) Mg.fx.emit({ x: b.pos.x + rnd(0.8), y: b.pos.y + b.h * 0.8 + rnd(0.5), z: b.pos.z + rnd(0.8), vx: rnd(2), vy: rnd(2), vz: rnd(2), life: 0.25, color: [0.7, 0.9, 1], grav: 0, drag: 0, glow: true, size: 0.12 });
    if (fighting && ph >= 2 && Math.random() < dt * (ph >= 3 ? 26 : 10)) Mg.fx.emit({ x: b.pos.x + rnd(0.7), y: b.pos.y + Math.random() * b.h, z: b.pos.z + rnd(0.7), vx: rnd(0.5), vy: 2 + Math.random(), vz: rnd(0.5), life: 0.6, color: ph >= 3 ? RED : d.col, grav: -0.5, drag: 0.5, glow: true, size: 0.15 });
    // Hit flash, an angry red pulse when enraged, a pale tint while frozen.
    const frozen = b.status.freeze ? [0.15, 0.35, 0.7] : null, k = ph >= 3 ? 0.12 + Math.sin(t * 7) * 0.08 : 0;
    for (const m of [pm.mats.base, pm.mats.over]) if (m.emissive) m.emissive.setRGB(b.hurtT > 0 ? 0.6 : frozen ? frozen[0] : k, b.hurtT > 0 ? 0.12 : frozen ? frozen[1] : 0, b.hurtT > 0 ? 0.1 : frozen ? frozen[2] : 0);
    if (pm.tag) pm.tag.visible = b.calm;
    // The boss bar shows the phase.
    if (fighting && me && b.pos.distanceTo(me) < 80) { const el = document.getElementById('bossName'); if (el) { const txt = d.name + ' — ' + (b.berserk ? 'BERSERK' : ph >= 3 ? 'ENRAGED' : ph === 2 ? d.title + ' (PHASE 2)' : d.title); if (el.textContent !== txt && Mg.active() === b) el.textContent = txt; } }
  };
  return W;
}
