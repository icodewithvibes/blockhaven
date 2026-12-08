// Hero kits: every hero has four canon abilities on F / G / C / X plus a passive.
// Effects use the skin's colour where it makes sense, and every visual is replayed for other players.
import * as THREE from '../vendor/three.module.min.js';
import { B, BLOCKS, TYPE, LIQUID, PLANT, IS_LEAVES } from './blocks.js';
import { playTone, playSound, sfx } from './audio.js';
// Each ability also gets a layered sound from its family (picked from its name), on top of its own tones.
const PW_FAM = [
  [/web|grapple|lasso|rope|tether/i, 'pw_web'],
  [/fire|flame|hell|heat|burn|ember|photon|solar|magma|chainWhip|inferno|nova/i, 'pw_fire'],
  [/ice|frost|freez|snow|cold|blizzard|glacier/i, 'pw_ice'],
  [/lightning|thunder|storm|shock|bolt|electr|zap|spark/i, 'pw_electric'],
  [/beam|laser|ray|vision|blast|repulsor|unibeam|eye|cannon|kamehameha|wave/i, 'pw_beam'],
  [/punch|smash|slam|stomp|clap|ground|quake|hammer|uppercut|kick|charge|rage|berserk|strike|combo|fist|claw|slash/i, 'pw_punch'],
  [/shield|bracer|absorb|dome|barrier|armou?r|block/i, 'pw_shield'],
  [/heal|regen|life|restore/i, 'pw_heal'],
  [/magic|mystic|spell|eldritch|portal|rune|astral|dimension|sling|construct|cage|spring|ring/i, 'pw_magic'],
  [/dark|shadow|void|smoke|fear|hypno|mind|psych|telekin|gravity|phase|ghost/i, 'pw_dark'],
  [/missile|rocket|tech|scan|drone|suit|gadget|xray|detect|batarang|disc|gun|grenade/i, 'pw_tech'],
  [/speed|dash|blur|zip|leap|jump|pounce|wind|gust|tornado|flight|fly|surf|sea|trident|throw|time/i, 'pw_whoosh'],
];
const pwSound = name => { for (const [re, s] of PW_FAM) if (re.test(name)) return s; return 'pw_blast'; };
import { spawnConstruct, CONSTRUCT_TIMES } from './constructs.js';
import { getFire, flammable } from './fire.js';
import { HeldBeam } from './fx.js';
import { fallsAsBlock } from './physics.js';
import { FlightFx } from './flight.js';
import { HERO_AB, HERO_KITS, HERO_SHAPES, HERO_ORIENT, HERO_SPIN, HERO_BEAMS, HERO_ACT, HERO_HOLD, installHeroes } from './heroes.js';
import { Clones } from './clones.js';
import { installCanon, CANON_FLY_POSE } from './canon.js';
import { ANIME_AB, ANIME_KITS, ANIME_SHAPES, ANIME_ORIENT, ANIME_SPIN, ANIME_TOGGLE, ANIME_HOLD_POSE, ANIME_FLY_POSE, animeTrail, animeAura, installAnime } from './anime.js';

export const KEYS = ['F', 'G', 'C', 'X'];

// ---------- Ability catalogue ----------
// type: tap (press once) | hold (while held) | toggle (on/off) | timed (on for `dur` seconds)
const A = {
  // Speedster
  speedForce: { name: 'Speed Force', type: 'toggle', cd: 0.3, icon: '⚡', desc: 'Run at super-speed: lightning trail, run up walls, across water.' },
  phase: { name: 'Phase', type: 'hold', cd: 0.5, icon: '≋', desc: 'Vibrate your molecules and walk straight through walls.' },
  timeSlow: { name: 'Time Slow', type: 'timed', dur: 8, cd: 20, icon: '◷', desc: 'Move so fast the world crawls in slow motion.' },
  lightningThrow: { name: 'Lightning Throw', type: 'tap', cd: 2.5, icon: '↯', desc: 'Spin up a bolt of Speed Force lightning and hurl it.' },
  // Spider
  webSwing: { name: 'Web Swing', type: 'hold', cd: 0.2, icon: '🕸', desc: 'Hold to swing from a web line. Let go to fly off with your momentum.' },
  webShot: { name: 'Web Shot', type: 'tap', cd: 0.5, icon: '◎', desc: 'Web up animals and bosses, or plaster webs on blocks.' },
  wallCrawl: { name: 'Wall Crawl', type: 'toggle', cd: 0.3, icon: '▦', desc: 'Stick to walls and climb them (W/Space up, Shift down).' },
  webZip: { name: 'Web Zip', type: 'tap', cd: 1, icon: '➶', desc: 'Zip straight to where you aim.' },
  // Kryptonian
  flight: { name: 'Flight', type: 'toggle', cd: 0.3, icon: '✈', desc: 'Fly. Hold R / double-tap W to break the sound barrier.' },
  heatVision: { name: 'Heat Vision', type: 'hold', cd: 0.3, icon: '◉', desc: 'Twin red eye beams: melt ice, scorch wood, turn sand to glass.' },
  freezeBreath: { name: 'Freeze Breath', type: 'hold', cd: 0.3, icon: '❄', desc: 'A freezing gale that ices water and freezes animals solid.' },
  xray: { name: 'X-Ray Vision', type: 'timed', dur: 10, cd: 14, icon: '◈', desc: 'See ores, chests and altars through rock.' },
  // Amazon
  lasso: { name: 'Lasso of Truth', type: 'tap', cd: 1.2, icon: '➰', desc: 'Rope a target and drag it to you.' },
  bracers: { name: 'Bracers', type: 'hold', cd: 0.3, icon: '⛨', desc: 'Cross your bracers: block all damage and deflect blasts.' },
  groundStrike: { name: 'Ground Strike', type: 'tap', cd: 4, icon: '✸', desc: 'Dive and smash the ground with a huge shockwave.' },
  // Armour
  jetFlight: { name: 'Repulsor Flight', type: 'toggle', cd: 0.3, icon: '✈', desc: 'Fly on boot jets. Boost breaks the sound barrier.' },
  repulsor: { name: 'Repulsor', type: 'tap', cd: 0.35, icon: '◌', desc: 'Palm blast.' },
  unibeam: { name: 'Unibeam', type: 'hold', cd: 1, icon: '◍', desc: 'Massive chest beam that bores through anything.' },
  missiles: { name: 'Micro-Missiles', type: 'tap', cd: 6, icon: '⇶', desc: 'A swarm of homing missiles.' },
  // Hulk
  megaLeap: { name: 'Mega Leap', type: 'tap', cd: 1.5, icon: '⤒', desc: 'Leap fifty blocks and crater the ground when you land.' },
  thunderclap: { name: 'Thunderclap', type: 'tap', cd: 3, icon: '◖◗', desc: 'Clap so hard it blasts everything in front of you away.' },
  rage: { name: 'Rage', type: 'timed', dur: 12, cd: 25, icon: '☢', desc: 'The madder you get, the stronger you get.' },
  boulder: { name: 'Boulder Throw', type: 'tap', cd: 2, icon: '⬢', desc: 'Rip up the ground and throw it.' },
  // Panther
  pounce: { name: 'Pounce', type: 'tap', cd: 1.2, icon: '⤳', desc: 'Leap at your prey.' },
  kineticBurst: { name: 'Kinetic Burst', type: 'tap', cd: 4, icon: '✺', desc: 'Release stored kinetic energy. Hits you deal and take charge it up.' },
  clawCombo: { name: 'Claw Combo', type: 'tap', cd: 0.8, icon: '≡', desc: 'Three vibranium claw slashes.' },
  // Captain
  shieldThrow: { name: 'Shield Throw', type: 'tap', cd: 1.2, icon: '⛭', desc: 'Throw the shield: it ricochets between targets and comes back.' },
  shieldBlock: { name: 'Shield Block', type: 'hold', cd: 0.3, icon: '⛨', desc: 'Block all damage and deflect blasts.' },
  charge: { name: 'Shield Charge', type: 'tap', cd: 2, icon: '➤', desc: 'Charge forward, bowling everything over.' },
  shieldSlam: { name: 'Shield Slam', type: 'tap', cd: 4, icon: '✪', desc: 'Slam the shield down: a stunning star-burst.' },
  // Thunder god
  hammerThrow: { name: 'Hammer Throw', type: 'tap', cd: 1, icon: '⚒', desc: 'Throw the hammer. It always comes back.' },
  lightning: { name: 'Lightning', type: 'tap', cd: 1, icon: 'ϟ', desc: 'Call lightning down where you aim.' },
  hammerFlight: { name: 'Hammer Flight', type: 'toggle', cd: 0.3, icon: '✈', desc: 'Spin the hammer and fly.' },
  godBlast: { name: 'God Blast', type: 'tap', cd: 10, icon: '☇', desc: 'Raise the hammer, take the storm into you, and unleash it.' },
  // Storm
  windGust: { name: 'Wind Gust', type: 'tap', cd: 1.5, icon: '≈', desc: 'A gale that blows everything away.' },
  thunderstorm: { name: 'Thunderstorm', type: 'timed', dur: 10, cd: 25, icon: '☈', desc: 'Lightning strikes everything around you.' },
  // Pyro
  flameOn: { name: 'Flame On!', type: 'toggle', cd: 0.3, icon: '🔥', desc: 'Burst into flame and fly.' },
  fireball: { name: 'Fireball', type: 'tap', cd: 0.45, icon: '●', desc: 'Exploding fireball.' },
  flameNova: { name: 'Flame Nova', type: 'tap', cd: 4, icon: '✹', desc: 'A ring of fire bursts out around you.' },
  supernova: { name: 'Supernova', type: 'tap', cd: 30, icon: '☀', desc: 'Go nova. Enormous explosion.' },
  // Hellfire rider
  chainWhip: { name: 'Chain Whip', type: 'tap', cd: 0.8, icon: '⛓', desc: 'Lash a burning chain across everything in front of you.' },
  hellfire: { name: 'Hellfire', type: 'tap', cd: 0.6, icon: '●', desc: 'A blast of hellfire.' },
  hellRide: { name: 'Hellfire Ride', type: 'toggle', cd: 0.3, icon: '☠', desc: 'Tear across land and water on hellfire wheels.' },
  penance: { name: 'Penance Stare', type: 'tap', cd: 8, icon: '◉', desc: 'Look into its soul: stuns and burns the target.' },
  // Cryo
  iceSlide: { name: 'Ice Slide', type: 'toggle', cd: 0.3, icon: '⛸', desc: 'Build an ice path as you go (Space up, Shift down).' },
  freezeBeam: { name: 'Freeze Beam', type: 'hold', cd: 0.2, icon: '❄', desc: 'Freeze beam: ice walls, frozen water, frozen animals.' },
  iceWall: { name: 'Ice Wall', type: 'tap', cd: 2, icon: '▥', desc: 'Raise a wall of ice.' },
  frostNova: { name: 'Frost Nova', type: 'tap', cd: 6, icon: '✻', desc: 'Freeze everything around you.' },
  // Teleporter
  blink: { name: 'Bamf', type: 'tap', cd: 0.6, icon: '✦', desc: 'Teleport where you look.' },
  blinkStrike: { name: 'Blink Strike', type: 'tap', cd: 2, icon: '✧', desc: 'Teleport behind a target and strike.' },
  smokeBomb: { name: 'Smoke Bomb', type: 'tap', cd: 4, icon: '☁', desc: 'Vanish in a cloud of smoke, stunning everything nearby.' },
  // Gadgets
  grapple: { name: 'Grapple Gun', type: 'tap', cd: 1, icon: '⚓', desc: 'Fire a grapple line and reel yourself in.' },
  batarang: { name: 'Batarang', type: 'tap', cd: 0.8, icon: '⋀', desc: 'Stuns and returns.' },
  detective: { name: 'Detective Mode', type: 'timed', dur: 12, cd: 14, icon: '◈', desc: 'Highlights animals, chests and secrets through walls.' },
  // Cosmic
  binaryFlight: { name: 'Binary Flight', type: 'toggle', cd: 0.3, icon: '✈', desc: 'Fly wreathed in cosmic fire.' },
  photon: { name: 'Photon Blast', type: 'tap', cd: 0.4, icon: '✶', desc: 'Photon blast from your fists.' },
  absorb: { name: 'Absorb', type: 'hold', cd: 0.3, icon: '⛨', desc: 'Absorb energy: blocks damage and charges Binary Nova.' },
  surfBoard: { name: 'Surfboard', type: 'toggle', cd: 0.3, icon: '🏄', desc: 'Ride the board: the fastest flier there is, and far faster still out in space. Hold Shift to boost.' },
  cosmicBlast: { name: 'Power Cosmic', type: 'tap', cd: 0.35, icon: '✦', desc: 'A bolt of cosmic energy from your hand.' },
  boardRam: { name: 'Board Ram', type: 'tap', cd: 2.5, icon: '➶', desc: 'Rocket ahead on the board and plough through everything in the way.' },
  cosmicStorm: { name: 'Cosmic Storm', type: 'tap', cd: 12, icon: '☄', desc: 'Raise a fist: the Power Cosmic rains down on every enemy around you.' },
  binaryNova: { name: 'Binary Nova', type: 'tap', cd: 12, icon: '✺', desc: 'Release everything you absorbed.' },
  // Mystic
  levitate: { name: 'Levitation', type: 'toggle', cd: 0.3, icon: '☯', desc: 'Float on mystic energy.' },
  eldritch: { name: 'Eldritch Bolts', type: 'tap', cd: 0.35, icon: '✴', desc: 'Bolts of mystic energy.' },
  portal: { name: 'Sling Ring', type: 'tap', cd: 2, icon: '◯', desc: 'Open a sparking portal and step through to where you aim (80 blocks).' },
  mysticShield: { name: 'Shield of Seraphim', type: 'hold', cd: 0.3, icon: '⛨', desc: 'A rune shield blocks everything.' },
  // Claws
  berserker: { name: 'Berserker', type: 'timed', dur: 10, cd: 20, icon: '☢', desc: 'Berserker rage: faster, harder hits.' },
  clawSlash: { name: 'Claw Slash', type: 'tap', cd: 0.5, icon: '≡', desc: 'Adamantium claws. Snikt!' },
  clawSpin: { name: 'Claw Spin', type: 'tap', cd: 3, icon: '✷', desc: 'Spin attack hitting everything around you.' },
  // Lantern
  lanternFlight: { name: 'Ring Flight', type: 'toggle', cd: 0.3, icon: '✈', desc: 'Fly in a green aura.' },
  constructStrike: { name: 'Construct', type: 'tap', cd: 1.6, icon: '✊', desc: 'Willpower made solid. Each press builds the next construct: a giant fist, a hammer, a buzzsaw, a sword.' },
  constructGuard: { name: 'Guard Construct', type: 'tap', cd: 3, icon: '◯', desc: 'Aim at a creature to lock it in a cage. Otherwise raise a dome shield. Look straight down to launch off a spring.' },
  lanternBeam: { name: 'Ring Beam', type: 'hold', cd: 0.3, icon: '◍', desc: 'A beam of willpower.' },
  // Size shifter
  shrink: { name: 'Shrink', type: 'toggle', cd: 0.5, icon: '▾', desc: 'Shrink to ant size: fit through 1-block gaps.' },
  grow: { name: 'Giant', type: 'toggle', cd: 0.5, icon: '▴', desc: 'Grow giant: huge steps, huge stomps.' },
  antSwarm: { name: 'Ant Swarm', type: 'tap', cd: 5, icon: '⁂', desc: 'Send a swarm of ants after the nearest target.' },
  pymDisc: { name: 'Pym Disc', type: 'tap', cd: 1, icon: '◐', desc: 'A disc that stuns what it hits.' },
  // Ocean
  trident: { name: 'Trident', type: 'tap', cd: 1, icon: 'Ψ', desc: 'Throw the trident; it returns.' },
  tidalWave: { name: 'Tidal Wave', type: 'tap', cd: 5, icon: '≋', desc: 'A wall of water crashes forward.' },
  waterJet: { name: 'Water Jet', type: 'hold', cd: 0.3, icon: '◍', desc: 'A blasting jet of water.' },
  seaLeap: { name: 'Sea Leap', type: 'tap', cd: 1.5, icon: '⤒', desc: 'Burst out of the water in a huge leap.' },
  // Storm's own
  windRide: { name: 'Wind Ride', type: 'toggle', cd: 0.3, icon: '🌪', desc: 'Ride a whirlwind through the sky.' },
  chainLightning: { name: 'Chain Lightning', type: 'tap', cd: 1.2, icon: 'ϟ', desc: 'Lightning leaps from your hands and forks through up to five foes.' },
  // Amazon's own
  godkiller: { name: 'Godkiller', type: 'tap', cd: 0.55, icon: '⚔', desc: 'The Amazon sword: two sweeping golden cuts, and the third launches your foe skyward.' },
  // Panther's own
  pantherStealth: { name: 'Panther Stealth', type: 'timed', dur: 8, cd: 16, icon: '◐', desc: 'Vanish into the shadows: foes nearby lose you, and your first strike from stealth hits three times as hard.' },
  // Healing factor's own
  feralCharge: { name: 'Feral Charge', type: 'tap', cd: 3, icon: '⋙', desc: 'Charge headlong, claws out, slashing through everything in your path.' },
  // Teleporter's own
  cutlass: { name: 'Cutlass', type: 'tap', cd: 0.6, icon: '⚔', desc: 'Swashbuckling twin-sword cuts.' },
  bamfBarrage: { name: 'Bamf Barrage', type: 'tap', cd: 6, icon: '✺', desc: 'Teleport from foe to foe, striking each one, in a chain of sulphur puffs.' },
};
Object.assign(A, ANIME_AB, HERO_AB);
export const ABILITIES = A;

export const KITS = {
  none: { name: 'No powers', ab: [], passive: '' },
  speedster: { name: 'Speedster', ab: ['speedForce', 'phase', 'timeSlow', 'lightningThrow'], passive: 'Punches thrown at full speed hit like a truck.', trail: 'speed' },
  spider: { name: 'Spider Powers', ab: ['webSwing', 'webShot', 'wallCrawl', 'webZip'], passive: 'Spider-sense tingles when danger is near.' },
  kryptonian: { name: 'Kryptonian', ab: ['flight', 'heatVision', 'freezeBreath', 'xray'], passive: 'Super-strong punches. No fall damage.', trail: 'flight' },
  amazon: { name: 'Amazon Warrior', ab: ['godkiller', 'lasso', 'bracers', 'groundStrike'], passive: 'Strong punches. No fall damage.', trail: 'flight' },
  armor: { name: 'Power Armour', ab: ['jetFlight', 'repulsor', 'unibeam', 'missiles'], passive: 'No fall damage.', trail: 'jet' },
  hulk: { name: 'Gamma Giant', ab: ['megaLeap', 'thunderclap', 'rage', 'boulder'], passive: 'Punches smash any block and send animals flying.' },
  panther: { name: 'Panther', ab: ['pounce', 'kineticBurst', 'clawCombo', 'pantherStealth'], passive: 'Vibranium suit stores kinetic energy. Climbs walls like a cat.' },
  captain: { name: 'Super-Soldier', ab: ['shieldThrow', 'shieldBlock', 'charge', 'shieldSlam'], passive: 'Peak human: faster sprint, higher jumps.' },
  thunder: { name: 'God of Thunder', ab: ['hammerThrow', 'lightning', 'hammerFlight', 'godBlast'], passive: 'Static crackles around you.', trail: 'storm' },
  storm: { name: 'Weather Witch', ab: ['windRide', 'chainLightning', 'windGust', 'thunderstorm'], passive: 'Rides the winds.', trail: 'flight' },
  pyro: { name: 'Pyro', ab: ['flameOn', 'fireball', 'flameNova', 'supernova'], passive: 'Immune to your own fire.', trail: 'fire' },
  hellfire: { name: 'Hellfire Rider', ab: ['chainWhip', 'hellfire', 'hellRide', 'penance'], passive: 'Burning skull.', trail: 'hell' },
  cryo: { name: 'Cryo', ab: ['iceSlide', 'freezeBeam', 'iceWall', 'frostNova'], passive: 'Walks on ice without slipping.', trail: 'ice' },
  teleporter: { name: 'Teleporter', ab: ['blink', 'blinkStrike', 'cutlass', 'bamfBarrage'], passive: 'Bamf! Clings to walls and ceilings.' },
  gadgets: { name: 'Gadgets', ab: ['grapple', 'batarang', 'smokeBomb', 'detective'], passive: 'Cape glide: hold Space while falling.' },
  surfer: { name: 'Power Cosmic', ab: ['surfBoard', 'cosmicBlast', 'boardRam', 'cosmicStorm'], passive: 'Living chrome: no fall damage. The fastest thing in the cosmos.', trail: 'surf', prop: 'surfboard' },
  cosmic: { name: 'Cosmic Binary', ab: ['binaryFlight', 'photon', 'absorb', 'binaryNova'], passive: 'Glows with cosmic energy.', trail: 'cosmic' },
  mystic: { name: 'Mystic Arts', ab: ['levitate', 'eldritch', 'portal', 'mysticShield'], passive: 'Rune circles at your fingertips.', trail: 'mystic' },
  claws: { name: 'Healing Factor', ab: ['berserker', 'clawSlash', 'feralCharge', 'clawSpin'], passive: 'Healing factor: you regenerate fast.' },
  lantern: { name: 'Power Ring', ab: ['lanternFlight', 'constructStrike', 'constructGuard', 'lanternBeam'], passive: 'Willpower made solid.', trail: 'lantern' },
  sizeshift: { name: 'Size Shifter', ab: ['shrink', 'grow', 'antSwarm', 'pymDisc'], passive: 'Shrunk punches hit full-size.' },
  ocean: { name: 'Ocean King', ab: ['trident', 'tidalWave', 'waterJet', 'seaLeap'], passive: 'Swims like a fish and breathes underwater.' },
};
Object.assign(KITS, ANIME_KITS, HERO_KITS);
// Old single-power ids from saved settings.
const LEGACY = { speed: 'speedster', flight: 'kryptonian', strength: 'hulk', blink: 'teleporter' };
export const kitId = id => KITS[id] ? id : (LEGACY[id] || 'none');
// Back-compat for the old menu code.
export const POWERS = Object.fromEntries(Object.entries(KITS).map(([k, v]) => [k, { name: v.name, desc: v.ab.map((a, i) => `${KEYS[i]}: ${A[a].name}`).join(' · ') + (v.passive ? ' · Passive: ' + v.passive : '') }]));

const DEFAULT_COLOR = { speedster: [1, 0.8, 0.15], kryptonian: [0.4, 0.7, 1], hulk: [0.4, 1, 0.3], pyro: [1, 0.45, 0.1], cryo: [0.55, 0.9, 1], teleporter: [0.75, 0.35, 1], storm: [0.6, 0.75, 1], thunder: [0.6, 0.8, 1], spider: [1, 0.2, 0.2], amazon: [1, 0.8, 0.3], armor: [0.6, 0.9, 1], panther: [0.7, 0.4, 1], captain: [0.3, 0.5, 1], hellfire: [1, 0.5, 0.1], gadgets: [0.9, 0.85, 0.3], cosmic: [1, 0.75, 0.3], mystic: [1, 0.55, 0.15], claws: [0.9, 0.9, 0.95], lantern: [0.2, 1, 0.35], sizeshift: [1, 0.25, 0.2], ocean: [0.3, 1, 0.75], none: [1, 1, 1] };
// Some kits look wrong in the skin's colour (fire is orange, ice is blue, heat vision is red...).
const ANIME_COL = { rubber: [1, 0.25, 0.2], ninja: [0.45, 0.75, 1], soulreaper: [0.55, 0.8, 1], saiyan: [1, 0.85, 0.3], limitless: [0.45, 0.65, 1], slayer: [0.35, 0.7, 1], ofa: [0.3, 1, 0.45], onepunch: [1, 0.85, 0.2] };
const FIXED_COLOR = { ...ANIME_COL, surfer: [0.82, 0.92, 1], pyro: [1, 0.5, 0.12], hellfire: [1, 0.45, 0.08], cryo: [0.6, 0.9, 1], lantern: [0.2, 1, 0.35], mystic: [1, 0.55, 0.15], cosmic: [1, 0.75, 0.3], ocean: [0.3, 0.9, 1] };

export function skinColor(canvas) {
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const d = g.getImageData(0, 0, 64, 64).data;
  const buckets = new Array(12).fill(0).map(() => ({ w: 0, r: 0, g: 0, b: 0 }));
  const regions = [[16, 20, 40, 32], [40, 20, 56, 32], [0, 20, 16, 32], [16, 36, 40, 48]];
  for (const [x0, y0, x1, y1] of regions) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * 64 + x) * 4; if (d[i + 3] < 128) continue;
    const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), sat = mx ? (mx - mn) / mx : 0;
    if (sat < 0.35 || mx < 0.25) continue;
    let h = 0; const c = mx - mn;
    if (mx === r) h = ((gg - b) / c + 6) % 6; else if (mx === gg) h = (b - r) / c + 2; else h = (r - gg) / c + 4;
    const k = buckets[Math.floor(h * 2) % 12]; const w = sat * mx;
    k.w += w; k.r += r * w; k.g += gg * w; k.b += b * w;
  }
  const best = buckets.reduce((a, b) => (b.w > a.w ? b : a));
  if (best.w < 3) return null;
  let col = [best.r / best.w, best.g / best.w, best.b / best.w];
  const mx = Math.max(...col); col = col.map(v => Math.min(1, v / mx));
  return col;
}
// Every hero's effects come in their own colours, whatever skin they wear: Flash gold, Thor electric blue,
// Storm white-violet, Panther vibranium purple, Nightcrawler indigo, Wolverine steel... Anime forms keep the skin tint.
const HERO_COLOR = { speedster: [1, 0.82, 0.15], spider: [1, 0.22, 0.2], kryptonian: [0.4, 0.7, 1], amazon: [1, 0.8, 0.28], armor: [0.55, 0.92, 1], hulk: [0.4, 1, 0.3], panther: [0.62, 0.35, 1], captain: [0.35, 0.55, 1], thunder: [0.5, 0.75, 1], storm: [0.82, 0.78, 1], teleporter: [0.5, 0.3, 0.95], gadgets: [1, 0.8, 0.25], claws: [0.86, 0.9, 0.97], sizeshift: [1, 0.25, 0.2] };
export function powerColor(kit, skinCol) { kit = kitId(kit); const K = KITS[kit]; return (K && K.base && K.col) || FIXED_COLOR[kit] || HERO_COLOR[kit] || skinCol || DEFAULT_COLOR[kit] || [1, 1, 1]; }

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;

// ---------- Trails: each kind of hero leaves its own wake ----------
const RIBBON = 36;
export class PowerTrail {
  // opts go to the high-speed flight effects: { local, shake, fovKick, camPos }
  constructor(scene, fx, after, opts = {}) {
    this.scene = scene; this.fx = fx; this.after = after; this.opts = opts; this.flight = null; this.kiKind = ''; this.kiRGB = [1, 1, 1];
    this.hist = []; this.boltT = 0; this.ghostT = 0; this.arcT = 0; this.puffT = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RIBBON * 2 * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(RIBBON * 2 * 3), 3));
    const idx = []; for (let i = 0; i < RIBBON - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    geo.setIndex(idx);
    this.ribbon = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.ribbon.frustumCulled = false; this.ribbon.renderOrder = 3; this.ribbon.visible = false;
    scene.add(this.ribbon);
  }
  // Silver Surfer's wake: the board hums with a pale glow, leaves a shimmering silver streak and a scatter of
  // star-sparks, and every time he punches through a new speed a ring of cosmic light bursts off the board.
  surfFx(dt, pos, color) {
    const fx = this.fx, lp = this.surfLast || pos.clone(); this.surfLast = (this.surfLast || pos.clone()).copy(pos);
    const vx = (pos.x - lp.x) / Math.max(dt, 1e-3), vy = (pos.y - lp.y) / Math.max(dt, 1e-3), vz = (pos.z - lp.z) / Math.max(dt, 1e-3);
    const sp = Math.min(3000, Math.hypot(vx, vy, vz)); this.surfSp = (this.surfSp || 0) + (sp - (this.surfSp || 0)) * Math.min(1, dt * 6);
    const s = this.surfSp, n = s > 1e-3 ? 1 / Math.max(s, 1e-3) : 0, dx = vx * n, dy = vy * n, dz = vz * n;
    // Under-board glow and the odd spark falling off it.
    if (Math.random() < dt * 30) fx.emit({ x: pos.x + rnd(0.7), y: pos.y - 0.08, z: pos.z + rnd(0.7), vx: rnd(0.3), vy: -0.6, vz: rnd(0.3), life: 0.5, color: Math.random() < 0.5 ? [1, 1, 1] : color, grav: 0, drag: 1, glow: true });
    if (s > 8) {
      // The silver streak: a tight line of light left hanging where the board passed, longer the faster you go.
      const k = Math.min(1, s / 120), cnt = 2 + Math.floor(k * 4);
      for (let i = 0; i < cnt; i++) { const b = Math.random() * Math.min(3, s * dt); fx.emit({ x: pos.x - dx * b + rnd(0.12), y: pos.y - 0.02 - dy * b, z: pos.z - dz * b + rnd(0.12), vx: 0, vy: 0, vz: 0, life: 0.35 + k * 0.45, color: i % 2 ? [1, 1, 1] : color, grav: 0, drag: 0, glow: true }); }
      if (Math.random() < dt * (10 + k * 30)) fx.emit({ x: pos.x + rnd(1.2), y: pos.y + Math.random() * 1.8, z: pos.z + rnd(1.2), vx: rnd(1), vy: rnd(1), vz: rnd(1), life: 0.9, color: [1, 1, 1], grav: 0, drag: 2, glow: true });
    }
    if (s > 60) for (let i = 0; i < 3; i++) { const a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * 2.5; fx.emit({ x: pos.x + Math.cos(a) * r, y: pos.y + 0.9 + Math.sin(a) * r, z: pos.z + Math.sin(a) * r * 0.5, vx: -dx * 90, vy: -dy * 90, vz: -dz * 90, life: 0.12, color: [0.9, 0.95, 1], grav: 0, drag: 0, glow: true }); }
    // Speed rings: 40, 150 and 600 m/s each pop a ring of light (and nudge your camera if it's you).
    const stage = s > 600 ? 3 : s > 150 ? 2 : s > 40 ? 1 : 0;
    if (stage > (this.surfStage || 0)) {
      const r = [0, 3, 5, 8][stage];
      fx.ring(pos.x, pos.y + 0.4, pos.z, [1, 1, 1], r, 0.4); fx.ring(pos.x, pos.y + 0.4, pos.z, color, r * 1.6, 0.6);
      fx.burst(pos.x, pos.y + 0.6, pos.z, [[1, 1, 1], color], 20 + stage * 15, 4 + stage * 3, { grav: 0, life: 0.5, drag: 2 });
      if (this.opts.local) { if (this.opts.shake) this.opts.shake(0.15 * stage); if (this.opts.fovKick) this.opts.fovKick(6 + stage * 4); playTone(900 + stage * 400, 0.3, 'sine', 0.05); }
    }
    if (stage < (this.surfStage || 0) && s < [0, 30, 120, 500][this.surfStage]) this.surfStage = stage; else this.surfStage = Math.max(stage, this.surfStage || 0);
  }
  dispose() { this.scene.remove(this.ribbon); this.ribbon.geometry.dispose(); this.ribbon.material.dispose(); if (this.flight) this.flight.dispose(); }

  update(dt, kind, pos, speed, color, model, height = 1.8) {
    // Flight at speed: Goku's ki ('ki#rrggbb'), Superman's sound barrier ('super'), everyone else's air wake.
    let fstyle = null;
    if (kind && kind.startsWith('ki#')) {
      if (kind !== this.kiKind) { this.kiKind = kind; const n = parseInt(kind.slice(3), 16); this.kiRGB = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
      fstyle = 'ki'; color = this.kiRGB; kind = 'fx'; // FlightFx draws all of it
    } else if (kind === 'super') { fstyle = 'super'; kind = 'fx'; }
    else if (kind === 'flight' || kind === 'jet') fstyle = 'air';
    if (fstyle && !this.flight) this.flight = new FlightFx(this.scene, this.fx, this.after, this.opts);
    if (this.flight) this.flight.update(dt, fstyle, color, pos, model, this.fx.getWorld && this.fx.getWorld());
    const minSpeed = kind === 'speed' ? 7 : kind === 'hell' ? 8 : 11;
    const fast = kind && speed > minSpeed;
    const now = performance.now() / 1000;
    if (fast) this.hist.push({ x: pos.x, y: pos.y, z: pos.z, t: now });
    while (this.hist.length && (now - this.hist[0].t > 0.45 || this.hist.length > RIBBON)) this.hist.shift();
    const H = this.hist;
    const ribbonOn = kind === 'speed' || kind === 'fire' || kind === 'cosmic' || kind === 'lantern' || kind === 'hell' || kind === 'mystic';
    this.ribbon.visible = ribbonOn && H.length > 2;
    if (this.ribbon.visible) {
      const P = this.ribbon.geometry.attributes.position.array, C = this.ribbon.geometry.attributes.color.array;
      const lo = kind === 'speed' || kind === 'hell' ? 0.25 : 0.6, hi = kind === 'speed' ? 1.55 : 1.3;
      for (let i = 0; i < RIBBON; i++) {
        const h = H[Math.min(i, H.length - 1)];
        const f = Math.min(i, H.length - 1) / (H.length - 1);
        const fl = Math.sin(now * 40 + i) * 0.04;
        P[i * 6] = h.x; P[i * 6 + 1] = h.y + lo + fl; P[i * 6 + 2] = h.z;
        P[i * 6 + 3] = h.x; P[i * 6 + 4] = h.y + hi - fl; P[i * 6 + 5] = h.z;
        const k = f * f * 0.8;
        for (let j = 0; j < 2; j++) { C[i * 6 + j * 3] = color[0] * k; C[i * 6 + j * 3 + 1] = color[1] * k; C[i * 6 + j * 3 + 2] = color[2] * k; }
      }
      this.ribbon.geometry.attributes.position.needsUpdate = this.ribbon.geometry.attributes.color.needsUpdate = true;
    }
    if (!kind) return;
    const fx = this.fx;
    if (kind === 'surf') return this.surfFx(dt, pos, color);
    // Some trails also show at low speed (flames, glows).
    if (kind === 'fire' || kind === 'hell') {
      for (let i = 0; i < (fast ? 4 : 2); i++) fx.emit({ x: pos.x + rnd(0.35), y: pos.y + Math.random() * height, z: pos.z + rnd(0.35), vx: rnd(0.5), vy: 1.5 + Math.random() * 2, vz: rnd(0.5), life: 0.45, color: Math.random() < 0.4 ? [1, 0.9, 0.4] : color, grav: -2, drag: 1, glow: true });
      if (Math.random() < dt * 8) fx.emit({ x: pos.x, y: pos.y + height, z: pos.z, vx: 0, vy: 1, vz: 0, life: 1, color: [0.2, 0.2, 0.2], grav: -1, drag: 0.5, glow: false });
    }
    if (kind === 'cosmic' || kind === 'lantern' || kind === 'mystic') {
      if (Math.random() < dt * 20) fx.emit({ x: pos.x + rnd(0.5), y: pos.y + Math.random() * height, z: pos.z + rnd(0.5), vx: rnd(0.3), vy: 0.4, vz: rnd(0.3), life: 0.6, color, grav: 0, drag: 1, glow: true });
    }
    if (kind === 'storm' && Math.random() < dt * 4) { const a = V3(pos.x + rnd(0.5), pos.y + 0.4 + Math.random() * 1.4, pos.z + rnd(0.5)); fx.bolt(a, a.clone().add(V3(rnd(0.6), rnd(0.6), rnd(0.6))), color, 0.07, 0.2, 0, 0.04); }
    if (kind === 'ice' && Math.random() < dt * 14) fx.emit({ x: pos.x + rnd(0.4), y: pos.y + 0.1, z: pos.z + rnd(0.4), vx: rnd(1), vy: 1, vz: rnd(1), life: 0.6, color: [0.85, 0.95, 1], grav: 3, drag: 1, glow: true });
    if (!fast) return;
    if (kind === 'speed') {
      // Lightning chasing the runner + crackling arcs + sparks + after-images.
      this.boltT -= dt;
      if (this.boltT <= 0 && H.length > 4) {
        this.boltT = 0.045;
        const last = H.length - 1, near = Math.random() < 0.7;
        const i1 = near ? last : Math.floor(Math.random() * (H.length - 4)) + 3;
        const i0 = Math.max(0, i1 - 2 - Math.floor(Math.random() * (near ? 5 : 4)));
        const yoff = () => 0.3 + Math.random() * (height - 0.4);
        const dx = H[last].x - H[0].x, dz = H[last].z - H[0].z, dl = Math.hypot(dx, dz) || 1;
        const sx = -dz / dl, sz = dx / dl, side = (Math.random() < 0.5 ? -1 : 1);
        const s0 = side * (0.4 + Math.random() * 0.7), s1 = side * (0.1 + Math.random() * 0.3);
        fx.bolt(V3(H[i0].x + sx * s0, H[i0].y + yoff(), H[i0].z + sz * s0), V3(H[i1].x + sx * s1, H[i1].y + yoff(), H[i1].z + sz * s1), color, 0.2, 0.7, 1);
      }
      this.arcT -= dt;
      if (this.arcT <= 0) { this.arcT = 0.06; const c = V3(pos.x, pos.y + 0.3 + Math.random() * (height - 0.3), pos.z); fx.bolt(c, c.clone().add(V3(rnd(0.7), rnd(0.6), rnd(0.7))), color, 0.08, 0.35, 0, 0.045); }
      for (let i = 0; i < 2; i++) fx.emit({ x: pos.x + rnd(0.25), y: pos.y + 0.1 + Math.random() * 0.2, z: pos.z + rnd(0.25), vx: rnd(1), vy: 1 + Math.random() * 2.5, vz: rnd(1), life: 0.35, color: Math.random() < 0.3 ? [1, 1, 1] : color, grav: 9, drag: 1, glow: true });
      this.ghostT -= dt;
      if (this.ghostT <= 0 && model) { this.ghostT = 0.035; this.after.spawn(model, color); }
    } else if (kind === 'flight' || kind === 'jet') {
      // Fliers: no lightning. Vapour contrails off the body, wind streaks rushing past, cape snapping.
      const dx = H.length > 1 ? H[H.length - 1].x - H[H.length - 2].x : 0, dz = H.length > 1 ? H[H.length - 1].z - H[H.length - 2].z : 0;
      for (let i = 0; i < 2; i++) fx.emit({ x: pos.x + rnd(0.3), y: pos.y + 0.6 + Math.random() * 0.8, z: pos.z + rnd(0.3), vx: -dx * 4, vy: 0, vz: -dz * 4, life: 0.5, color: [0.9, 0.93, 1], grav: 0, drag: 2, glow: false });
      if (kind === 'jet') for (let i = 0; i < 3; i++) fx.emit({ x: pos.x + rnd(0.15), y: pos.y + 0.05, z: pos.z + rnd(0.15), vx: rnd(0.4), vy: -4 - Math.random() * 3, vz: rnd(0.4), life: 0.25, color: i ? color : [1, 1, 1], grav: 0, drag: 2, glow: true });
    }
  }
}

// ---------- Projectile shapes ----------
function shapeMesh(shape, col) {
  const C = new THREE.Color(...col);
  const basic = c => new THREE.MeshBasicMaterial({ color: c });
  const lam = c => new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(0.25) });
  switch (shape) {
    case 'shield': { const g = new THREE.Group(); const rings = ['#c8202a', '#f0f0f0', '#c8202a', '#1d3c9a']; rings.forEach((c, i) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.5 - i * 0.11, 0.5 - i * 0.11, 0.06 + i * 0.01, 18), lam(c)); g.add(m); }); const st = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.14), basic('#ffffff')); st.position.y = 0.04; g.add(st); g.rotation.x = Math.PI / 2; const o = new THREE.Group(); o.add(g); return o; }
    case 'hammer': { const g = new THREE.Group(); const h = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.3), lam('#9aa0a8')); const s = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.08), lam('#6a4a2a')); s.position.y = -0.38; g.add(h, s); return g; }
    case 'rock': return new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 1.0), lam('#7c7468'));
    case 'bat': { const g = new THREE.Group(); const w = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 0.16), basic('#1a1a1e')); const t = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.28), basic('#1a1a1e')); g.add(w, t); return g; }
    case 'missile': return new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.4), lam('#d8d8d8'));
    case 'web': { const g = new THREE.Group(); const m = new THREE.LineBasicMaterial({ color: 0xf4f4f4 }); const pts = []; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; pts.push(0, 0, 0, Math.cos(a) * 0.32, Math.sin(a) * 0.32, 0); const b = (i + 1) / 8 * Math.PI * 2; pts.push(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0, Math.cos(b) * 0.2, Math.sin(b) * 0.2, 0); } const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); const ls = new THREE.LineSegments(geo, m); g.add(ls); const ls2 = ls.clone(); ls2.rotation.y = Math.PI / 2; g.add(ls2); return g; }
    case 'trident': { const g = new THREE.Group(); const s = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.2), lam('#e6c050')); g.add(s); for (const x of [-0.12, 0, 0.12]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.3), lam('#e6c050')); p.position.set(x, 0, 0.7); g.add(p); } return g; }
    case 'disc': return new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 12), basic(C));
    case 'repulse': { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 6, 16), basic(C))); g.add(new THREE.Mesh(new THREE.CircleGeometry(0.16, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }))); return g; } // Iron Man: a ring of force with a white-hot core
    case 'photon': { const g = new THREE.Group(); const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), basic(C)); s.scale.set(0.7, 0.7, 2.2); g.add(s); const k = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), basic('#ffffff')); k.scale.set(1, 1, 2); g.add(k); return g; } // Captain Marvel: a long blazing star-bolt
    case 'rune': { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 4, 20), basic(C))); g.add(new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.025, 4, 6), basic(C.clone().lerp(new THREE.Color(1, 1, 1), 0.4)))); for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.03, 0.03), basic(C)); b.rotation.z = i * Math.PI / 4; g.add(b); } return g; } // Doctor Strange: a spinning mandala
    case 'skull': { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.34), lam('#e8e0cc'))); for (const x of [-0.08, 0.08]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.02), basic('#ff6a10')); e.position.set(x, 0.03, 0.175); g.add(e); } const j = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.3), lam('#d8d0bc')); j.position.set(0, -0.17, 0.02); g.add(j); return g; } // Ghost Rider: a burning skull
    case 'rope': return new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 6, 14), basic('#ffd24a'));
    case 'big': return new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), basic(C.clone().lerp(new THREE.Color(1, 1, 1), 0.4)));
    default: if (HERO_SHAPES[shape]) return HERO_SHAPES[shape](C);
      if (ANIME_SHAPES[shape]) return ANIME_SHAPES[shape](C);
      return new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 0), basic(C.clone().lerp(new THREE.Color(1, 1, 1), 0.45)));
  }
}
const SPIN = { rune: 'z', shield: 'y', hammer: 'x', bat: 'y', disc: 'y', rock: 'x', rope: 'z', ...ANIME_SPIN, ...HERO_SPIN };

// Launch a projectile (owner: deals damage; otherwise visual only).
export function launchProj(c, s) {
  const mesh = shapeMesh(s.shape, s.col);
  if (s.scale && s.scale !== 1) mesh.scale.setScalar(s.scale);
  const p = {
    pos: s.o.clone(), vel: s.v.clone(), grav: s.grav || 0, mesh, life: s.life || 3,
    hitMob: s.owner ? (o, d, m) => (s.hits && s.hits.size ? filterRay(c, o, d, m, s.hits) : c.mobRay(o, d, m)) : null,
    trail: (fx, pr, dt) => {
      const ax = SPIN[s.shape];
      if (ax) { mesh.rotation.set(0, 0, 0); if (ax === 'y') mesh.rotation.y = pr.life * 20; else if (ax === 'x') { mesh.lookAt(pr.pos.clone().add(pr.vel)); mesh.rotateX(pr.life * 18); } else mesh.rotation.z = pr.life * 15; }
      else if (s.shape === 'missile' || s.shape === 'trident' || s.shape === 'repulse' || s.shape === 'photon' || s.shape === 'skull' || ANIME_ORIENT.has(s.shape) || HERO_ORIENT.has(s.shape)) mesh.lookAt(pr.pos.clone().add(pr.vel));
      if (s.homing && s.owner) { const t = s.target && !(s.target.deadT >= 0) && !s.target.dead ? s.target : null; if (t) { const want = V3(t.pos.x, t.pos.y + (t.h || 1.6) * 0.5, t.pos.z).sub(pr.pos).normalize().multiplyScalar(pr.vel.length()); pr.vel.lerp(want, Math.min(1, dt * (s.homeK || 4))); } }
      if (s.returnTo && pr.t === undefined) pr.t = 0;
      if (s.returnTo) { pr.t += dt; const home = s.returnTo(); const dir = home.clone().sub(pr.pos); if (dir.length() < 1.2) { pr.life = 0; pr.caught = true; } else pr.vel.copy(dir.normalize().multiplyScalar(Math.max(20, pr.vel.length()))); }
      trailFx(fx, s, pr);
    },
    onHit: (hit, pr, mobHit) => {
      if (pr.caught) { if (s.onCatch) s.onCatch(); return; }
      impactFx(c, s, pr.pos);
      if (s.owner) {
        if (mobHit) { c.hitMob(mobHit.mob, s.dmg || 4, s.knock ?? 6, [pr.pos.x - pr.vel.x * 0.05, pr.pos.y, pr.pos.z - pr.vel.z * 0.05]); if (s.status) c.statusMob(mobHit.mob, s.status, s.statusT || 3); if (s.pull) c.pullMob(mobHit.mob, s.pull()); }
        if (s.aoe) for (const m of c.mobsNear(pr.pos.x, pr.pos.y, pr.pos.z, s.aoe)) if (!mobHit || m !== mobHit.mob) { c.hitMob(m, (s.dmg || 4) * 0.7, s.knock ?? 6, [pr.pos.x, pr.pos.y, pr.pos.z]); if (s.status) c.statusMob(m, s.status, s.statusT || 3); }
        if (s.blocks && hit) breakSphere(c, pr.pos.x, pr.pos.y, pr.pos.z, s.blocks, s.blockFilter);
        if (s.ignite) getFire(c).igniteArea(pr.pos.x, pr.pos.y, pr.pos.z, s.ignite, 0.55);
        if (s.onBlock && hit && !mobHit) s.onBlock(hit, pr);
      }
      // Ricochet to the next target, then come home.
      if (s.bounces && mobHit && s.owner) {
        s.hits = s.hits || new Set(); s.hits.add(mobHit.mob);
        const next = c.mobsNear(pr.pos.x, pr.pos.y, pr.pos.z, 14).find(m => !s.hits.has(m));
        if (next && s.bounces > 0) { const d = V3(next.pos.x, next.pos.y + next.h / 2, next.pos.z).sub(pr.pos).normalize(); launchProj(c, { ...s, o: pr.pos.clone(), v: d.multiplyScalar(30), bounces: s.bounces - 1, target: s.homing ? next : s.target }); c.vis('proj', [s.shape, pr.pos.x, pr.pos.y, pr.pos.z, d.x, d.y, d.z, s.col, 0, 0]); return; }
      }
      if (s.boomerang) { const back = { ...s, o: pr.pos.clone(), v: pr.vel.clone().multiplyScalar(-1), returnTo: s.returnTo || s.boomerang, boomerang: null, bounces: 0, life: 4, dmg: s.owner ? (s.dmg || 4) * 0.5 : 0, hits: new Set(mobHit ? [mobHit.mob] : []) }; launchProj(c, back); }
    },
  };
  c.fx.projectile(p);
}
function filterRay(c, o, d, m, skip) { const r = c.mobRay(o, d, m); return r && !skip.has(r.mob) ? r : null; }
function trailFx(fx, s, pr) {
  const P = pr.pos, col = s.col;
  if (animeTrail(fx, s, P)) return;
  switch (s.shape) {
    case 'rock': if (Math.random() < 0.5) fx.emit({ x: P.x, y: P.y, z: P.z, vx: rnd(1), vy: 0, vz: rnd(1), life: 0.5, color: [0.5, 0.45, 0.4], grav: 6, drag: 1, glow: false }); break;
    case 'missile': fx.emit({ x: P.x, y: P.y, z: P.z, vx: rnd(0.3), vy: 0.3, vz: rnd(0.3), life: 0.6, color: [0.75, 0.75, 0.75], grav: -0.5, drag: 1, glow: false }); fx.emit({ x: P.x, y: P.y, z: P.z, vx: 0, vy: 0, vz: 0, life: 0.15, color: [1, 0.7, 0.3], grav: 0, drag: 0, glow: true }); break;
    case 'hammer': if (Math.random() < 0.5) { const a = P.clone(); fx.bolt(a, a.clone().add(V3(rnd(0.8), rnd(0.8), rnd(0.8))), col, 0.08, 0.3, 0, 0.04); } break;
    case 'shield': case 'bat': case 'trident': case 'disc': fx.emit({ x: P.x, y: P.y, z: P.z, vx: 0, vy: 0, vz: 0, life: 0.2, color: [1, 1, 1], grav: 0, drag: 0, glow: true }); break;
    case 'web': case 'rope': fx.emit({ x: P.x, y: P.y, z: P.z, vx: 0, vy: 0, vz: 0, life: 0.25, color: s.shape === 'rope' ? [1, 0.85, 0.3] : [1, 1, 1], grav: 0, drag: 0, glow: false }); break;
    case 'skull': case 'fire': for (let i = 0; i < 3; i++) fx.emit({ x: P.x, y: P.y, z: P.z, vx: rnd(0.8), vy: rnd(0.8) + 0.5, vz: rnd(0.8), life: 0.35, color: [[1, 0.9, 0.4], [1, 0.45, 0.1], col][i], grav: -2, drag: 2, glow: true }); if (Math.random() < 0.3) fx.emit({ x: P.x, y: P.y, z: P.z, vx: 0, vy: 0.6, vz: 0, life: 0.7, color: [0.25, 0.25, 0.25], grav: -1, drag: 1, glow: false }); break;
    default: for (let i = 0; i < 2; i++) fx.emit({ x: P.x, y: P.y, z: P.z, vx: rnd(0.6), vy: rnd(0.6), vz: rnd(0.6), life: 0.3, color: i ? col : [1, 1, 1], grav: 0, drag: 2, glow: true });
  }
}
function impactFx(c, s, P) {
  const fx = c.fx, col = s.col;
  if (s.explode) { explosionFx(fx, P.x, P.y, P.z, col); c.shake(0.4 / Math.max(1, c.eye().distanceTo(P) / 8)); sfx('explosion', { at: P, k: 0.8 }); return; }
  if (s.shape === 'rock') { fx.burst(P.x, P.y, P.z, [[0.55, 0.5, 0.45], [0.4, 0.36, 0.32]], 40, 7, { glow: false, grav: 14, life: 1 }); fx.ring(P.x, P.y, P.z, [1, 0.9, 0.7], 5, 0.5); c.shake(0.3); playTone(60, 0.4, 'sawtooth', 0.15); return; }
  if (s.shape === 'web') { fx.burst(P.x, P.y, P.z, [1, 1, 1], 18, 3, { glow: false, grav: 2, life: 0.6 }); sfx('pw_web', { at: P, vol: 0.6 }); return; }
  fx.burst(P.x, P.y, P.z, [col, [1, 1, 1]], 18, 4, { grav: 1, life: 0.4 }); fx.ring(P.x, P.y, P.z, col, 1.6, 0.25);
  sfx(s.shape === 'fire' || s.shape === 'skull' ? 'pw_fire' : 'proj_hit', { at: P, vol: s.shape === 'fire' ? 0.5 : 1 });
}
// Smash the blocks in a ball. What breaks flies out as physical debris (for everyone), sand and gravel left
// hanging over the hole fall and land as blocks, loose blocks left floating drop, and big blasts scorch the grass.
function breakSphere(c, x, y, z, r, filter) {
  const w = c.world(), cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z), R = Math.ceil(r), cells = [];
  for (let dx = -R; dx <= R; dx++) for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) {
    if (dx * dx + dy * dy + dz * dz > r * r + Math.random()) continue;
    const id = w.getBlock(cx + dx, cy + dy, cz + dz);
    if (!id || id === B.BEDROCK || TYPE[id] === LIQUID || BLOCKS[id].hardness === Infinity) continue;
    if (filter && !filter(id)) continue;
    c.setBlock(cx + dx, cy + dy, cz + dz, 0); cells.push(cx + dx, cy + dy, cz + dz, id);
  }
  if (!cells.length || !c.debris) return;
  const falls = [], gone = new Set(), key = (a, b, d) => a + ',' + b + ',' + d;
  for (let i = 0; i < cells.length; i += 4) gone.add(key(cells[i], cells[i + 1], cells[i + 2]));
  const air = (a, b, d) => gone.has(key(a, b, d)) || !w.isSolid(a, b, d);
  const drop = (a, b, d, id, land) => { c.setBlock(a, b, d, 0); gone.add(key(a, b, d)); falls.push(a, b, d, land ? id : -id); };
  for (let i = 0; i < cells.length && falls.length < 160; i += 4) {
    const X = cells[i], Y = cells[i + 1], Z = cells[i + 2];
    // Sand and gravel stacked above the hole come down.
    for (let yy = Y + 1; yy < Y + 6; yy++) { if (gone.has(key(X, yy, Z))) continue; const id = w.getBlock(X, yy, Z); if (!fallsAsBlock(id) || !air(X, yy - 1, Z)) break; drop(X, yy, Z, id, true); }
    // A block the blast left with nothing touching it at all falls and shatters.
    for (const [ox, oy, oz] of NB6) {
      const a = X + ox, b = Y + oy, d = Z + oz; if (gone.has(key(a, b, d))) continue;
      const id = w.getBlock(a, b, d); if (!id || TYPE[id] === LIQUID || TYPE[id] === PLANT || id === B.BEDROCK || BLOCKS[id].hardness === Infinity) continue;
      if (NB6.every(([px, py, pz]) => air(a + px, b + py, d + pz))) drop(a, b, d, id, fallsAsBlock(id));
    }
  }
  // Scorched earth around big craters.
  if (r >= 2.2) for (let k = 0; k < 14; k++) {
    const an = Math.random() * Math.PI * 2, rr = r + 0.5 + Math.random() * 1.6, X = Math.floor(x + Math.cos(an) * rr), Z = Math.floor(z + Math.sin(an) * rr);
    for (let yy = cy + R; yy >= cy - R - 1; yy--) { const id = w.getBlock(X, yy, Z); if (id === B.GRASS || id === B.LUSH_GRASS || id === B.DRY_GRASS) { c.setBlock(X, yy, Z, B.DIRT); break; } if (w.isSolid(X, yy, Z)) break; }
  }
  c.debris(x, y, z, r, cells, falls);
}
const NB6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

// ---------- Visual replay for other players ----------
// list entries: [kind, ...args]. Every ability draws through vis() so others see the same show.
// Other players' held beams: one steady HeldBeam per beam, eased toward each update, fading out when they stop.
export class RemoteBeams {
  constructor(scene) { this.scene = scene; this.m = new Map(); }
  got(a) {
    const key = a[1] + ':' + a[2]; let r = this.m.get(key);
    if (!r) { r = { hb: new HeldBeam(this.scene), a: V3(a[3], a[4], a[5]), b: V3(a[6], a[7], a[8]), ta: V3(), tb: V3(), o: {}, t: 0 }; this.m.set(key, r); }
    r.ta.set(+a[3] || 0, +a[4] || 0, +a[5] || 0); r.tb.set(+a[6] || 0, +a[7] || 0, +a[8] || 0);
    const o = r.o; o.color = [+a[9] || 0, +a[10] || 0, +a[11] || 0]; o.w = Math.min(1.5, +a[12] || 0.05); o.r0 = +a[13] || 0; o.taper = +a[14] || 0.5; o.soft = +a[15] || 0; o.src = +a[16] || 0; o.hit = +a[17] || 0; o.halo = +a[18] || 6;
    r.t = 0.22;
  }
  update(dt, cam) {
    for (const [k, r] of this.m) {
      r.t -= dt;
      if (r.t > 0) { const f = Math.min(1, dt * 16); r.a.lerp(r.ta, f); r.b.lerp(r.tb, f); r.o.cam = cam; r.hb.set(r.a, r.b, r.o); }
      r.hb.update(dt);
      if (r.t < -3) { r.hb.dispose(); this.m.delete(k); }
    }
  }
}
export function playVis(c, list) {
  const fx = c.fx;
  for (const e of list) {
    const k = e[0], a = e;
    switch (k) {
      case 'bolt': fx.bolt(V3(a[1], a[2], a[3]), V3(a[4], a[5], a[6]), a[7], a[8] ?? 0.2, a[9] ?? 0.7, a[10] ?? 1, a[11]); break;
      case 'hb': if (c.remoteBeams) c.remoteBeams.got(a); break;
      case 'debris': if (c.debrisFx) c.debrisFx(+a[1], +a[2], +a[3], +a[4], a[5] || [], a[6] || [], false); break;
      case 'beam': fx.beam(V3(a[1], a[2], a[3]), V3(a[4], a[5], a[6]), a[7], a[8], a[9]); break;
      case 'burst': fx.burst(a[1], a[2], a[3], a[4], a[5], a[6], a[7] || {}); break;
      case 'ring': fx.ring(a[1], a[2], a[3], a[4], a[5], a[6]); break;
      case 'shell': fx.shell(a[1], a[2], a[3], a[4], a[5], a[6], a[7]); break;
      case 'boom': { fx.sonicBoom(V3(a[1], a[2], a[3]), V3(a[4], a[5], a[6])); // crack, then the double thump and a long rumble
        playTone(2400, 0.04, 'square', 0.08); playTone(900, 0.06, 'sawtooth', 0.09);
        fx.after(0.03, () => { playTone(62, 0.35, 'sawtooth', 0.2); playTone(110, 0.15, 'square', 0.1); });
        fx.after(0.16, () => { playTone(48, 0.9, 'sawtooth', 0.16); playTone(30, 1.3, 'sine', 0.14); }); break; }
      case 'strike': lightningFx(c, V3(a[1], a[2], a[3]), a[4]); break;
      case 'explode': explosionFx(fx, a[1], a[2], a[3], a[4]); break;
      case 'slam': slamFx(fx, a[1], a[2], a[3], a[4]); break;
      case 'smoke': smokeFx(fx, a[1], a[2], a[3], a[4]); break;
      case 'sigil': fx.sigil(+a[1], +a[2], +a[3], String(a[4]), a[5], Math.min(40, +a[6] || 2), a[7] || {}); break;
      case 'slash': fx.slash(V3(a[1], a[2], a[3]), V3(a[4], a[5], a[6]), V3(a[7], a[8], a[9]), a[10], Math.min(10, +a[11] || 2), +a[12] || 0.22); break;
      case 'word': fx.word(+a[1], +a[2], +a[3], String(a[4]).slice(0, 24), a[5], Math.min(3, +a[6] || 1)); break;
      case 'puffs': fx.puffs(+a[1], +a[2], +a[3], a[4], Math.min(40, a[5] | 0), +a[6] || 1, a[7] || {}); break;
      case 'portal': portalFx(fx, V3(a[1], a[2], a[3]), V3(a[4], a[5], a[6]), a[7]); break;
      case 'proj': { const d = V3(a[5], a[6], a[7]); const spd = a[10] || 30; launchProj(c, { shape: a[1], o: V3(a[2], a[3], a[4]), v: d.normalize().multiplyScalar(spd), col: a[8], grav: a[9], owner: false, explode: a[11], life: a[12] || 3, scale: Math.min(8, +a[13] || 1) }); break; }
      case 'aura': animeAura(c.fx, +a[1], +a[2], +a[3], a[4], Math.min(8, +a[5] || 1), Math.min(6, +a[6] || 1.8)); break;
      case 'sound': playTone(a[1], a[2], a[3], a[4]); break;
      case 'web': fx.web(V3(a[1], a[2], a[3]), V3(a[4], a[5], a[6]), { dur: a[7] || 0.3, shoot: a[8] || 0 }); break;
      case 'fire': getFire(c).show(a[1] | 0, a[2] | 0, a[3] | 0, Math.min(30, +a[4] || 2), a[5] | 0); break;
      case 'douse': getFire(c).douseLocal(+a[1], +a[2], +a[3], Math.min(12, +a[4] || 1)); break;
      case 'construct': spawnConstruct(fx, c.scene, a[1], V3(a[2], a[3], a[4]), V3(a[5], a[6], a[7]), a[8], a[9]); break;
      case 'splat': fx.webSplat(V3(a[1], a[2], a[3]), V3(a[4], a[5], a[6]), a[7] || 6, a[8] || 0.5); break;
    }
  }
}

// ---------- Local ability controller ----------
// Action pose for each tap ability: [pose, seconds, alternate hands].
const ACT_POSE = {
  // Every hero's powers have their own move: nobody shares a generic 'throw' or 'cast' any more.
  lightningThrow: ['boltthrow', 0.45], webShot: ['webshot', 0.25, true], webZip: ['webzip', 0.3], grapple: ['grapple', 0.3],
  lasso: ['lasso', 0.45], shieldThrow: ['shieldthrow', 0.4], hammerThrow: ['hammerthrow', 0.4], trident: ['javelin', 0.45], batarang: ['batarang', 0.35, true], pymDisc: ['discflick', 0.35, true],
  clawSlash: ['clawfury', 0.4], clawCombo: ['clawcombo', 0.4], blinkStrike: ['blinkstrike', 0.3], blink: ['bamf', 0.25], smokeBomb: ['smokebomb', 0.35],
  clawSpin: ['spin', 0.45], thunderclap: ['clap', 0.45], boulder: ['lift', 0.6], lightning: ['raise', 0.5], godBlast: ['godblast', 1.4], kineticBurst: ['kinetic', 0.5],
  charge: ['charge', 0.45], repulsor: ['palm', 0.3, true], photon: ['photon', 0.3, true], missiles: ['missiles', 0.5], cosmicBlast: ['cosmicblast', 0.35, true], antSwarm: ['antcall', 0.5],
  windGust: ['sweep', 0.45], chainLightning: ['gust', 0.45], cutlass: ['cross', 0.36, true], tidalWave: ['tidal', 0.5], chainWhip: ['whip', 0.4], iceWall: ['icewall', 0.45], penance: ['penance', 0.8],
  eldritch: ['eldritch', 0.35, true], portal: ['slingring', 0.5], flameNova: ['nova', 0.5], supernova: ['supernova', 1.2], binaryNova: ['binarynova', 0.6], frostNova: ['frostnova', 0.5],
  fireball: ['fireball', 0.3, true], hellfire: ['hellfire', 0.3, true], cosmicStorm: ['raise', 0.7],
};
Object.assign(ACT_POSE, HERO_ACT);
// What gathers in a hero's hand while they use a power.
const HAND_AURA = {
  thunder: (fx, h, col) => { if (Math.random() < 0.5) fx.bolt(h, h.clone().add(V3(rnd(0.5), rnd(0.5), rnd(0.5))), col, 0.06, 0.3, 0, 0.03); },
  speedster: (fx, h, col) => { if (Math.random() < 0.4) fx.bolt(h, h.clone().add(V3(rnd(0.4), rnd(0.4), rnd(0.4))), col, 0.05, 0.3, 0, 0.025); fx.emit({ x: h.x, y: h.y, z: h.z, vx: rnd(2), vy: rnd(2), vz: rnd(2), life: 0.2, color: col, grav: 6, drag: 1, glow: true }); },
  cryo: (fx, h) => fx.emit({ x: h.x + rnd(0.1), y: h.y, z: h.z + rnd(0.1), vx: rnd(0.4), vy: -0.6, vz: rnd(0.4), life: 0.7, color: Math.random() < 0.5 ? [0.85, 0.95, 1] : [1, 1, 1], grav: 1, drag: 1.5, glow: true }),
  lantern: (fx, h) => fx.emit({ x: h.x + rnd(0.15), y: h.y + rnd(0.15), z: h.z + rnd(0.15), vx: rnd(0.3), vy: 0.3, vz: rnd(0.3), life: 0.5, color: [0.2, 1, 0.35], grav: 0, drag: 2, glow: true }),
  ocean: (fx, h) => fx.emit({ x: h.x + rnd(0.15), y: h.y, z: h.z + rnd(0.15), vx: rnd(0.8), vy: 0.8, vz: rnd(0.8), life: 0.5, color: Math.random() < 0.5 ? [0.4, 0.7, 1] : [0.85, 0.95, 1], grav: 9, drag: 0.5, glow: false }),
  hellfire: (fx, h) => fx.emit({ x: h.x + rnd(0.1), y: h.y, z: h.z + rnd(0.1), vx: rnd(0.4), vy: 1.6, vz: rnd(0.4), life: 0.45, color: Math.random() < 0.6 ? [1, 0.45, 0.05] : [1, 0.8, 0.2], grav: -2, drag: 1, glow: true }),
  cosmic: (fx, h) => fx.emit({ x: h.x + rnd(0.15), y: h.y + rnd(0.15), z: h.z + rnd(0.15), vx: rnd(1), vy: rnd(1), vz: rnd(1), life: 0.3, color: Math.random() < 0.5 ? [1, 0.85, 0.4] : [1, 1, 1], grav: 0, drag: 3, glow: true }),
  armor: (fx, h) => fx.emit({ x: h.x, y: h.y, z: h.z, vx: rnd(0.3), vy: rnd(0.3), vz: rnd(0.3), life: 0.15, color: [0.7, 0.95, 1], grav: 0, drag: 3, glow: true }),
  storm: (fx, h) => fx.emit({ x: h.x + rnd(0.3), y: h.y + rnd(0.3), z: h.z + rnd(0.3), vx: rnd(2), vy: 0.5, vz: rnd(2), life: 0.4, color: [0.9, 0.93, 1], grav: 0, drag: 1, glow: false }),
  teleporter: (fx, h) => fx.emit({ x: h.x + rnd(0.15), y: h.y, z: h.z + rnd(0.15), vx: rnd(0.3), vy: 0.4, vz: rnd(0.3), life: 0.8, color: Math.random() < 0.5 ? [0.35, 0.15, 0.45] : [0.2, 0.2, 0.25], grav: -0.3, drag: 1, glow: false }),
  surfer: (fx, h) => fx.emit({ x: h.x + rnd(0.1), y: h.y + rnd(0.1), z: h.z + rnd(0.1), vx: rnd(0.6), vy: rnd(0.6), vz: rnd(0.6), life: 0.35, color: [0.9, 0.95, 1], grav: 0, drag: 3, glow: true }),
  panther: (fx, h) => { if (Math.random() < 0.5) fx.emit({ x: h.x, y: h.y, z: h.z, vx: rnd(1), vy: rnd(1), vz: rnd(1), life: 0.25, color: [0.75, 0.45, 1], grav: 0, drag: 3, glow: true }); },
  sizeshift: (fx, h) => { if (Math.random() < 0.4) fx.emit({ x: h.x, y: h.y, z: h.z, vx: rnd(0.8), vy: rnd(0.8), vz: rnd(0.8), life: 0.3, color: [1, 0.3, 0.25], grav: 0, drag: 3, glow: true }); },
};
// Where two heroes share a power, each still does it their own way.
const KIT_ACT = { storm: { lightning: ['stormcall', 0.5] } };
const HOLD_POSE = { ...ANIME_HOLD_POSE, heatVision: 'stare', freezeBreath: 'breath', freezeBeam: 'icebeam', lanternBeam: 'construct', waterJet: 'waterjet', unibeam: 'unibeam', bracers: 'bracers', shieldBlock: 'block', absorb: 'ward', mysticShield: 'ward' };
Object.assign(HOLD_POSE, HERO_HOLD);
// [moving, hovering] flight poses per hero.
const FLY_POSE = {
  ...ANIME_FLY_POSE,
  ...CANON_FLY_POSE,
  kryptonian: ['fly', 'hover_hips'], amazon: ['fly2', 'hover'], armor: ['fly_jet', 'hover_jet'], thunder: ['fly_hammer', 'hover_hammer'], storm: ['fly_wind', 'hover_wind'],
  pyro: ['fly_flame', 'hover_flame'], cosmic: ['fly_dual', 'hover_glow'], mystic: ['float', 'meditate'], lantern: ['fly_ring', 'hover_ring'],
};
const PROP = { claws: 'claws', panther: 'pclaws', lantern: 'ring' };
const CONSTRUCTS = ['fist', 'hammer', 'saw', 'sword'], CONSTRUCT_NAMES = ['Fist', 'Hammer', 'Buzzsaw', 'Sword'];
const RING = [0.2, 1, 0.35];
// Beams held from the hand: [colour, width, range].
const HAND_BEAMS = { freezeBeam: [[0.6, 0.9, 1], 0.045, 30], lanternBeam: [[0.2, 1, 0.35], 0.065, 50], waterJet: [[0.35, 0.65, 1], 0.06, 18] };
Object.assign(HAND_BEAMS, HERO_BEAMS);

export class Powers {
  constructor(ctx) {
    this.ctx = ctx; this.id = 'none'; this.hero = 'none'; this.kit = KITS.none; this.clones = new Clones(); this.cages = [];
    this.cds = [0, 0, 0, 0]; this.on = [false, false, false, false]; this.held = [false, false, false, false]; this.timedT = [0, 0, 0, 0];
    this.castT = 0; this.beamHeld = false; this.blocking = false; this.visQ = []; this.tickT = 0;
    this.hbeams = []; this.bv = { e: new THREE.Vector3(), d: new THREE.Vector3(), r: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3() };
    this.leaping = false; this.boosting = false; this.rope = null; this.kinetic = 0; this.absorbed = 0; this.punchMul = 1; this.senseT = 0;
    this.xrayBoxes = []; this.iceLevel = null; this.regenT = 0; this.godT = 0; this.stormT = 0; this.handT = 0; this.phaseSafe = null;
    // Ability aim assist: while a power is being cast, "where you're looking" bends onto the target picked for it
    // (your lock-on, the enemy you're fighting, or one near the crosshair), so beams, blasts, cones and leaps land.
    this.tgt = null; this.assisting = false; this.buf = null; this.readyT = [0, 0, 0, 0];
    const rawDir = ctx.dir;
    ctx.dir = () => {
      const d = rawDir(), m = this.assisting && this.tgt;
      if (!m || m.deadT >= 0 || m.dead) return d;
      const e = ctx.eye(), to = V3(m.pos.x - e.x, m.pos.y + (m.h || 1.6) * 0.55 - e.y, m.pos.z - e.z), L = to.length();
      return L > 0.6 ? to.multiplyScalar(1 / L) : d;
    };
  }
  // Run fn with the assist aimed at what pick() finds (range, cone half-angle in radians).
  assisted(range, cone, fn) {
    const c = this.ctx; this.tgt = c.pickTarget ? c.pickTarget(range, cone) : null; this.assisting = !!this.tgt;
    try { return fn(); } finally { this.assisting = false; }
  }
  // Back-compat: anything with a truthy `active` speed mode.
  get active() { return this.isOn('speedForce'); }
  setPower(id) {
    this.reset();
    this.hero = kitId(id); this.kit = KITS[this.hero]; this.id = this.kit.base || this.hero; // a hero kit moves like its base kit
    this.applyToPlayer();
  }
  reset() {
    const p = this.ctx.player();
    for (let i = 0; i < 4; i++) { if (this.on[i]) this.toggleOff(i); this.on[i] = false; this.held[i] = false; this.cds[i] = 0; this.timedT[i] = 0; }
    if (this.rope && this.rope.web) this.rope.web.end(0.1);
    this.rope = null; this.dome = null; this.propHideT = 0; this.castPose = null; this.flipT = 0; this.leaping = false; this.blocking = false; this.beamHeld = false;
    if (this.form) { this.form = 0; this.ctx.setFormSkin && this.ctx.setFormSkin(null, false); }
    this.form = 0; this.formCd = 0; this.formScale = 1; this.tfT = 0; this.voidPos = null;
    p.flying = false; p.phase = false; p.climb = false; p.ballistic = false; p.sizeMul = 1; this.ctx.setModelScale(1);
    this.clearXray();
    if (this.kitBase) { this.kit = this.kitBase; this.kitBase = null; }
    this.stretches = null; this.carry = null; this.vSeq = null; if (this.toonOn) { p.gravMul = 1; this.toonOn = false; }
    this.gdash = null; this.stormG = null; this.decoys = null; this.stealthCrit = false; if (this.clones) this.clones.clear(this.ctx);
  }
  get color() { return this.ctx.color(); }
  isOn(name) { const i = this.kit.ab.indexOf(name); return i >= 0 && this.on[i]; }
  has(name) { return this.kit.ab.includes(name); }

  applyToPlayer() {
    const p = this.ctx.player(), k = this.id;
    p.runSpeed = null; p.flySpeed = null; p.waterWalk = false; p.canFly = false; p.autoStep = false; p.noFall = false; p.glide = false; p.swimBoost = false; p.climb = false;
    if (this.isOn('speedForce')) { p.runSpeed = [10, 34]; p.waterWalk = true; p.autoStep = true; p.noFall = true; }
    if (this.isOn('hellRide')) { p.runSpeed = [12, 22]; p.waterWalk = true; p.autoStep = true; p.noFall = true; }
    if (this.isOn('iceSlide')) { p.runSpeed = [8, 13]; p.noFall = true; }
    const flyAb = ['flight', 'windRide', 'jetFlight', 'hammerFlight', 'flameOn', 'binaryFlight', 'levitate', 'lanternFlight', 'surfBoard'].find(a => this.isOn(a));
    if (flyAb) { p.canFly = true; p.noFall = true; p.flySpeed = flyAb === 'levitate' ? [8, 16] : flyAb === 'surfBoard' ? [20, 60] : flyAb === 'flight' && k === 'kryptonian' ? [16, 48] : flyAb === 'windRide' ? [15, 40] : [14, 34]; }
    if (k === 'surfer') p.noFall = true;
    if (['kryptonian', 'amazon', 'armor', 'hulk', 'thunder', 'storm', 'pyro', 'cosmic', 'lantern', 'panther', 'spider', 'claws', 'mystic'].includes(k)) p.noFall = true;
    if (k === 'captain') p.runSpeed = this.isOn('speedForce') ? p.runSpeed : [5, 8];
    if (k === 'claws' && this.isOn('berserker')) p.runSpeed = [7, 11];
    if (k === 'hulk' && this.isOn('rage')) p.runSpeed = [7, 11];
    if (k === 'gadgets') { p.glide = true; p.noFall = true; }
    if (k === 'ocean') { p.swimBoost = true; p.noFall = true; }
    if (this.isOn('wallCrawl') || k === 'teleporter' || k === 'panther') p.climb = true; // Nightcrawler and the Panther climb by nature
    if (this.kit.anime) {
      const f = this.fm; p.noFall = true;
      if (f && f.spd) p.runSpeed = f.spd;
      if (this.kit.fly || (f && f.fly)) { p.canFly = true; p.flySpeed = f && f.mul > 2 ? [16, 44] : [12, 32]; }
      else if (p.flying) p.flying = false;
      if (k === 'ninja') p.climb = true;
    }
    this.heroApply(p);
    this.flyBase = p.flySpeed ? p.flySpeed.slice() : null;
    if (p.flySpeed) p.flySpeed = p.flySpeed.slice();
  }

  // ---- input ----
  press(slot = 0) {
    const name = this.kit.ab[slot]; if (!name) return;
    if (this.ctx.canAct && !this.ctx.canAct() && !this.on[slot]) return this.denied();
    this.lastAbility = name;
    const def = A[name];
    if (def.type === 'toggle' || def.type === 'timed') {
      if (this.on[slot]) { this.toggleOff(slot); this.on[slot] = false; this.cds[slot] = def.type === 'timed' ? def.cd : def.cd; this.applyToPlayer(); return; }
      if (this.cds[slot] > 0) return this.denied();
      this.on[slot] = true; if (def.type === 'timed') this.timedT[slot] = def.dur;
      this.toggleOn(slot, name); this.applyToPlayer(); this.comic(name); return;
    }
    // Pressed a moment early: it fires the instant it's ready instead of being eaten.
    if (this.cds[slot] > 0) { if (def.type !== 'hold' && this.cds[slot] < 0.4) { this.buf = { slot, t: 0.45 }; return; } return this.denied(); }
    if (def.type === 'hold') { this.held[slot] = true; this.holdStart(name); if (def.start) this[def.start](); return; }
    this.castPose = null; this.buf = null;
    if (this.assisted(def.range || 60, 0.26, () => this[name]()) !== false) {
      if (this.tgt && this.ctx.faceTarget) this.ctx.faceTarget(this.tgt);
      this.cds[slot] = def.cd * (this.isOn('timeSlow') ? 0.5 : 1) * ((this.fm && this.fm.cdMul) || 1);
      this.signature(name); this.comic(name);
      const ap = (KIT_ACT[this.id] || {})[name] || ACT_POSE[name];
      if (ap) { this.altFlip = !this.altFlip; this.castPose = ap[0] + (ap[2] && this.altFlip ? '2' : ''); this.castT = Math.max(this.castT, ap[1]); }
      if (name === 'hammerThrow' || name === 'shieldThrow') this.propHideT = 1.15;
    }
  }
  release(slot = 0) {
    const name = this.kit.ab[slot]; if (!name || !this.held[slot]) return;
    this.held[slot] = false; this.holdEnd(name); this.cds[slot] = A[name].cd;
  }
  // Each power's own flourish at the hand or feet the instant it fires (sent to other players too):
  // web fibres, golden lasso glitter, repulsor flare, missile exhaust, shield glint, hammer crackle, embers, frost, dust...
  signature(name) {
    const c = this.ctx, p = c.player(), h = c.handPos(), q = p.pos, col = this.color, W = [1, 1, 1];
    sfx(pwSound(name), { vol: 0.7 });
    const at = (x, y, z, cols, n, sp, o) => this.vis('burst', [x, y, z, cols, n, sp, o]);
    switch (name) {
      case 'webShot': at(h.x, h.y, h.z, [W, [0.85, 0.85, 0.9]], 8, 2.5, { grav: 4, life: 0.3, glow: false }); break;
      case 'webZip': case 'grapple': at(h.x, h.y, h.z, [W, name === 'grapple' ? [1, 0.85, 0.4] : W], 10, 3, { grav: 0, life: 0.2 }); this.vis('ring', [h.x, h.y, h.z, W, 0.5, 0.15]); break;
      case 'lasso': this.vis('ring', [h.x, h.y + 0.3, h.z, [1, 0.85, 0.3], 1.4, 0.35]); at(h.x, h.y + 0.3, h.z, [[1, 0.9, 0.4], W], 24, 2.5, { grav: -0.5, drag: 2, life: 0.6 }); break;
      case 'repulsor': this.vis('shell', [h.x, h.y, h.z, [0.7, 0.95, 1], 0.6, 0.12, 0.6]); at(h.x, h.y, h.z, [[0.7, 0.95, 1], W], 10, 4, { grav: 0, life: 0.2 }); break;
      case 'missiles': for (const s of [-1, 1]) at(q.x + Math.cos(p.yaw) * 0.4 * s, q.y + 1.6, q.z - Math.sin(p.yaw) * 0.4 * s, [[0.7, 0.7, 0.72], [0.5, 0.5, 0.52]], 14, 1.5, { glow: false, grav: -1, drag: 1.5, life: 1.2 }); break;
      case 'shieldThrow': at(h.x, h.y, h.z, [W, [0.3, 0.5, 1], [1, 0.25, 0.25]], 14, 3, { grav: 0, drag: 3, life: 0.3 }); break;
      case 'hammerThrow': for (let i = 0; i < 3; i++) this.vis('bolt', [h.x, h.y, h.z, h.x + rnd(0.9), h.y + rnd(0.9), h.z + rnd(0.9), col, 0.12, 0.3, 0, 0.04]); break;
      case 'lightning':
        if (this.id === 'thunder') this.vis('bolt', [h.x + rnd(1), h.y + 18, h.z + rnd(1), h.x, h.y + 0.5, h.z, col, 0.2, 0.7, 1, 0.08]); // the storm answers through the hammer
        else { const e = c.eye(); at(e.x, e.y, e.z, [W, col], 12, 1.5, { grav: 0, drag: 3, life: 0.5 }); this.vis('ring', [q.x, q.y + 0.1, q.z, [0.85, 0.9, 1], 4, 0.5]); } // eyes go white, the wind kicks up
        break;
      case 'windGust': this.vis('ring', [h.x, h.y, h.z, [0.85, 0.9, 1], 1.6, 0.3]); break;
      case 'fireball': at(h.x, h.y, h.z, [[1, 0.85, 0.3], [1, 0.45, 0.08]], 16, 2.5, { grav: -2, drag: 2, life: 0.45 }); break;
      case 'hellfire': case 'chainWhip': at(h.x, h.y, h.z, [[1, 0.5, 0.05], [1, 0.2, 0], [0.15, 0.12, 0.12]], 18, 2.5, { grav: -2.5, drag: 1.5, life: 0.6 }); break;
      case 'penance': { const e = c.eye(); at(e.x, e.y + 0.1, e.z, [[1, 0.55, 0.1], [1, 0.25, 0]], 30, 1.5, { grav: -3, drag: 1, life: 0.8 }); break; }
      case 'iceWall': this.vis('ring', [q.x, q.y + 0.1, q.z, [0.75, 0.95, 1], 5, 0.5]); at(q.x, q.y + 0.3, q.z, [[0.85, 0.95, 1], W], 30, 3, { grav: 3, drag: 2, life: 0.8 }); break;
      case 'batarang': at(h.x, h.y, h.z, [[0.25, 0.25, 0.3]], 6, 2, { glow: false, grav: 0, life: 0.2 }); break;
      case 'pymDisc': this.vis('ring', [h.x, h.y, h.z, [1, 0.25, 0.2], 0.6, 0.2]); break;
      case 'antSwarm': at(q.x, q.y + 0.05, q.z, [[0.12, 0.09, 0.07]], 30, 2.5, { glow: false, grav: 0, drag: 2, life: 0.9 }); break;
      case 'trident': at(h.x, h.y, h.z, [[0.4, 0.7, 1], [0.85, 0.95, 1]], 16, 3, { glow: false, grav: 8, life: 0.6 }); break;
      case 'tidalWave': at(q.x, q.y + 0.2, q.z, [[0.35, 0.65, 1], [0.85, 0.95, 1]], 40, 4, { glow: false, grav: 9, up: 5, life: 0.9 }); break;
      case 'portal': this.vis('ring', [h.x, h.y, h.z, [1, 0.55, 0.15], 1.2, 0.45]); at(h.x, h.y, h.z, [[1, 0.7, 0.2], [1, 0.45, 0.05]], 30, 3, { grav: 6, drag: 1, life: 0.5 }); break;
      case 'clawCombo': case 'clawSlash': at(h.x, h.y, h.z, [this.id === 'panther' ? [0.75, 0.45, 1] : W], 10, 3, { grav: 6, life: 0.25 }); break; // claws striking sparks
      case 'charge': case 'pounce': case 'megaLeap': at(q.x, q.y + 0.1, q.z, [[0.6, 0.55, 0.48], [0.45, 0.42, 0.38]], 20, 3, { glow: false, grav: 6, drag: 2, life: 0.7 }); break; // kicked-up dust
      case 'blink': case 'blinkStrike': at(q.x, q.y + 1, q.z, [[0.6, 0.55, 0.2], [0.2, 0.1, 0.25]], 14, 1.2, { glow: false, grav: -0.5, drag: 1, life: 1.2 }); break; // a whiff of brimstone
      case 'cosmicBlast': at(h.x, h.y, h.z, [W, [0.85, 0.93, 1]], 12, 3, { grav: 0, drag: 3, life: 0.35 }); break;
      case 'photon': at(h.x, h.y, h.z, [[1, 0.85, 0.4], [1, 0.6, 0.15]], 12, 3, { grav: 0, drag: 3, life: 0.35 }); break;
      case 'eldritch': at(h.x, h.y, h.z, [col, [1, 0.85, 0.4]], 10, 2, { grav: 0, drag: 3, life: 0.4 }); break;
    }
  }
  // The comic-book layer: each hero's look straight from their source material, using the Blender-made
  // sigils and slash arcs (models/fx_blender.py) and comic sound-effect words. Sent to other players too.
  comic(name) {
    const c = this.ctx, p = c.player(), q = p.pos, e = c.eye(), d = c.dir(), h = c.handPos(), id = this.id;
    const right = V3(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), UP = V3(0, 1, 0);
    const ahead = (k, y = 0) => c.eye().addScaledVector(c.dir(), k).add(V3(0, y, 0));
    const sig = (P, n, cl, size, o = {}) => this.vis('sigil', [P.x, P.y, P.z, n, cl, size, o]);
    const facing = (P, n, cl, size, o = {}) => sig(P, n, cl, size, { n: [d.x, d.y, d.z], ...o });
    const ground = (n, cl, size, o = {}) => sig(V3(q.x, q.y + 0.06, q.z), n, cl, size, o);
    const word = (t, cl, size = 1, P = ahead(4, 0.9)) => this.vis('word', [P.x, P.y, P.z, t, cl, size]);
    const puffs = (P, cols, n, sp, o = {}) => this.vis('puffs', [P.x, P.y, P.z, cols, n, sp, o]);
    const slash = (P, ax, cl, size = 2.2, dur = 0.22, f = c.dir()) => this.vis('slash', [P.x, P.y, P.z, f.x, f.y, f.z, ax.x, ax.y, ax.z, cl, size, dur]);
    // Claws: three parallel claw-marks per swipe. dir: +1 left-to-right, -1 right-to-left; tilt: how diagonal.
    const claws = (cl, s, tilt = -0.45, size = 2, gap = 0.17) => { const ax = right.clone().multiplyScalar(s).addScaledVector(UP, tilt); for (let j = -1; j <= 1; j++) slash(ahead(1.2, j * gap), ax, cl, size, 0.2); };
    const STEEL = [0.85, 0.9, 1], VIB = [0.65, 0.4, 1], GOLD = [1, 0.82, 0.3], ICE = [0.7, 0.93, 1], FIRE = [1, 0.5, 0.1], HELL = [1, 0.42, 0.05];
    const SMOKE = [[0.1, 0.08, 0.14], [0.2, 0.16, 0.28], [0.3, 0.26, 0.36]];
    switch (name) {
      // ----- Spider-Man -----
      case 'webShot': case 'webZip': word('THWIP!', [1, 0.25, 0.2], 0.8); break;
      // ----- Wolverine: SNIKT!, adamantium claw-marks, an X to finish -----
      case 'berserker': word('SNIKT!', STEEL, 1.3); puffs(q.clone().add(V3(0, 1, 0)), [[0.5, 0.08, 0.06]], 8, 1.2, { size: 0.6, life: 0.8 }); break;
      case 'clawSlash':
        if (performance.now() - (this.snikt || 0) > 4000) { this.snikt = performance.now(); word('SNIKT!', STEEL, 1.1); }
        c.fx.after(0, () => claws(STEEL, 1, -0.5)); c.fx.after(0.12, () => claws(STEEL, -1, -0.5));
        c.fx.after(0.24, () => { for (const s of [1, -1]) { const ax = right.clone().multiplyScalar(s).addScaledVector(UP, -1); for (let j = -1; j <= 1; j++) slash(ahead(1.2, j * 0.14), ax, STEEL, 2.4, 0.24); } }); break;
      case 'feralCharge': for (let i = 0; i < 5; i++) c.fx.after(i * 0.1, () => claws(STEEL, i % 2 ? -1 : 1, -0.35, 2.2)); break;
      case 'clawSpin': for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, f = V3(Math.cos(a), 0, Math.sin(a)), t = V3(-Math.sin(a), 0, Math.cos(a)); this.vis('slash', [q.x + f.x * 1.2, q.y + 1.1, q.z + f.z * 1.2, f.x, 0, f.z, t.x, -0.2, t.z, STEEL, 2.2, 0.3]); } break;
      // ----- Black Panther: purple vibranium claws, the kinetic hex flare -----
      case 'clawCombo': for (let i = 0; i < 3; i++) c.fx.after(i * 0.12, () => claws(VIB, i % 2 ? -1 : 1, -0.25, 1.8, 0.14)); break;
      case 'kineticBurst': ground('sigil_hex', VIB, 9 * (0.5 + this.kinetic), { spin: 0.6, dur: 0.9 }); facing(ahead(1.2), 'sigil_hex', VIB, 2.4, { dur: 0.5 }); word('WHUMMM!', VIB, 1.2); break;
      case 'pantherStealth': ground('sigil_hex', VIB, 4, { spin: -1, dur: 1 }); puffs(q.clone().add(V3(0, 1, 0)), SMOKE, 14, 1.4, { size: 1.2, life: 1.6 }); break;
      // ----- Nightcrawler: blue-steel cutlasses (BAMF! is in teleport) -----
      case 'cutlass': c.fx.after(0, () => slash(ahead(1.3), right.clone().addScaledVector(UP, -0.6), [0.55, 0.65, 1], 2.6)); c.fx.after(0.14, () => slash(ahead(1.3), right.clone().multiplyScalar(-1).addScaledVector(UP, -0.6), [0.6, 0.4, 1], 2.6)); break;
      // ----- Wonder Woman: the golden sword arcs, the lasso's glow -----
      case 'godkiller': { const n = this.gkN || 0; slash(ahead(1.5, -0.1), n === 2 ? UP : right.clone().multiplyScalar(n ? -1 : 1).addScaledVector(UP, -0.25), GOLD, n === 2 ? 3.2 : 2.9, 0.26); if (n === 2) { ground('ring', GOLD, 5, { spin: 0, dur: 0.5 }); word('SHHING!', GOLD, 1); } break; }
      case 'lasso': facing(h, 'sigil_ring', GOLD, 1.1, { dur: 0.45 }); break;
      // ----- Thor: runes in the ground where Mjolnir calls the storm down -----
      case 'lightning': if (id === 'thunder') { const a = this.aim(70), t = a.point; sig(V3(t.x, t.y + 0.1, t.z), 'sigil_thunder', [0.55, 0.8, 1], 5, { spin: 2, dur: 0.9 }); word('KRAKA-THOOM!', [0.6, 0.85, 1], 1.2, V3(t.x, t.y + 2.5, t.z)); } break;
      case 'godBlast': ground('sigil_thunder', [0.55, 0.8, 1], 7, { spin: 1.2, dur: 1.5 }); c.fx.after(0.6, () => word('KRAKOOOM!', [0.6, 0.85, 1], 1.5)); break;
      case 'hammerFlight': ground('sigil_thunder', [0.55, 0.8, 1], 4, { dur: 0.7 }); break;
      // ----- Storm: her eyes go white, the vortex beneath her -----
      case 'chainLightning': { const E = c.eye(); this.vis('burst', [E.x, E.y + 0.05, E.z, [[1, 1, 1]], 10, 0.6, { grav: 0, drag: 4, life: 0.5 }]); facing(ahead(1), 'sigil_vortex', [0.85, 0.82, 1], 1.4, { spin: 6, dur: 0.4 }); word('KRAKKA!', [0.88, 0.85, 1], 1); break; }
      case 'windRide': ground('sigil_vortex', [0.88, 0.9, 1], 5, { spin: 5, dur: 1 }); puffs(q.clone().add(V3(0, 0.3, 0)), [[0.85, 0.87, 0.95], [0.7, 0.72, 0.85]], 14, 3, { size: 1.2, life: 1.2, up: 1.5 }); break;
      case 'windGust': facing(ahead(1.4), 'sigil_vortex', [0.88, 0.9, 1], 2.2, { spin: 8, dur: 0.45 }); for (let i = 0; i < 6; i++) { const P = ahead(1.5 + i * 1.5, -0.3); puffs(P, [[0.9, 0.92, 1]], 2, 2.5, { size: 1, life: 0.6, alpha: 0.4 }); } word('WHOOSH!', [0.88, 0.9, 1], 1); break;
      case 'thunderstorm': ground('sigil_vortex', [0.75, 0.72, 1], 14, { spin: 2, dur: 2 }); word('KRAKADOOM!', [0.85, 0.82, 1], 1.4); break;
      // ----- Doctor Strange: orange spell mandalas -----
      case 'eldritch': facing(h, 'sigil_mystic', [1, 0.55, 0.15], 0.9, { spin: 4, dur: 0.4 }); break;
      case 'portal': facing(ahead(2, -0.5), 'sigil_mystic', [1, 0.55, 0.15], 3.2, { spin: 3, dur: 0.9 }); break;
      case 'levitate': ground('sigil_mystic', [1, 0.55, 0.15], 3, { spin: 1.5, dur: 1 }); break;
      // ----- Green Lantern: the ring's emerald glow -----
      case 'constructStrike': facing(h, 'sigil_ring', [0.2, 1, 0.35], 1.2, { dur: 0.4 }); break;
      case 'constructGuard': case 'lanternFlight': ground('sigil_ring', [0.2, 1, 0.35], 4, { spin: 2, dur: 0.8 }); break;
      // ----- Human Torch -----
      case 'flameOn': word('FLAME ON!', FIRE, 1.4); ground('sigil_flame', FIRE, 4, { spin: 3, dur: 0.8 }); puffs(q.clone().add(V3(0, 1, 0)), [[0.25, 0.22, 0.2]], 8, 1.5, { size: 1, life: 1.2 }); break;
      case 'flameNova': ground('sigil_flame', FIRE, 14, { spin: 2.5, dur: 0.8 }); word('FWOOOSH!', FIRE, 1.3); break;
      case 'supernova': c.fx.after(0.9, () => { const Q = c.player().pos; sig(V3(Q.x, Q.y + 0.1, Q.z), 'sigil_flame', [1, 0.7, 0.2], 28, { spin: 1.5, dur: 1.2 }); word('KA-BWOOOM!', [1, 0.75, 0.2], 2); }); break;
      case 'fireball': facing(h, 'sigil_flame', FIRE, 0.8, { spin: 6, dur: 0.3 }); break;
      // ----- Iceman -----
      case 'frostNova': ground('sigil_frost', ICE, 15, { spin: 0.8, dur: 1.2 }); puffs(q.clone().add(V3(0, 0.4, 0)), [[0.85, 0.94, 1], [1, 1, 1]], 22, 4, { size: 1.2, life: 1.3, up: 0.2, alpha: 0.6 }); word('KRRRSSHH!', ICE, 1.2); break;
      case 'iceWall': { const L = q.clone().addScaledVector(V3(d.x, 0, d.z).normalize(), 4); puffs(L.add(V3(0, 1, 0)), [[0.88, 0.95, 1]], 16, 2.5, { size: 1.3, life: 1.2, alpha: 0.55, spread: 3 }); ground('sigil_frost', ICE, 3, { dur: 0.6 }); break; }
      case 'iceSlide': ground('sigil_frost', ICE, 3, { dur: 0.7 }); break;
      // ----- Ghost Rider: hellfire, chains and the stare -----
      case 'chainWhip': slash(ahead(3, -0.3), right.clone().addScaledVector(UP, -0.2), HELL, 6, 0.3); puffs(ahead(2.5, -0.3), [[0.15, 0.12, 0.1]], 8, 1.5, { size: 0.9, life: 1 }); break;
      case 'penance': { const E = c.eye(); facing(E.clone().addScaledVector(d, 0.6), 'sigil_flame', HELL, 1.2, { spin: 4, dur: 0.8 }); puffs(E, [[0.12, 0.1, 0.08]], 10, 1, { size: 0.8, life: 1.4, up: 1 }); word('LOOK INTO MY EYES', HELL, 0.9); break; }
      case 'hellRide': ground('sigil_flame', HELL, 4, { spin: 4, dur: 0.8 }); word('VRRROOOM!', HELL, 1.2); break;
      case 'hellfire': puffs(h, [[0.15, 0.12, 0.1]], 4, 0.8, { size: 0.6, life: 0.9 }); break;
      // ----- Captain Marvel and the Silver Surfer: cosmic stars -----
      case 'photon': facing(h, 'sigil_star', [1, 0.8, 0.35], 1.3, { spin: 3, dur: 0.35 }); break;
      case 'binaryNova': ground('sigil_star', [1, 0.8, 0.35], 18, { spin: 1, dur: 1.1 }); facing(ahead(1), 'sigil_star', [1, 0.9, 0.6], 4, { dur: 0.6 }); word('BWAAOOM!', [1, 0.8, 0.35], 1.6); break;
      case 'binaryFlight': facing(q.clone().add(V3(0, 1.1, 0)), 'sigil_star', [1, 0.8, 0.35], 3, { dur: 0.6 }); break;
      case 'cosmicStorm': ground('sigil_star', [0.9, 0.95, 1], 16, { spin: 1, dur: 1 }); break;
      // ----- Flash: the lightning wheel -----
      case 'speedForce': ground('sigil_speed', this.color, 4, { spin: 10, dur: 0.6 }); word('ZOOM!', this.color, 1.1); break;
      case 'timeSlow': ground('sigil_speed', this.color, 16, { spin: 1, dur: 1.5 }); break;
      case 'lightningThrow': facing(h, 'sigil_speed', [1, 0.82, 0.15], 1.2, { spin: 14, dur: 0.4 }); break;
      // ----- Hulk -----
      case 'thunderclap': word('KLAPOOM!', [0.5, 1, 0.35], 1.5); puffs(ahead(3, -0.6), [[0.6, 0.56, 0.5]], 10, 4, { size: 1.4, life: 1, spread: 1.5 }); break;
      case 'rage': word('RRAAAGH!', [0.5, 1, 0.35], 1.5); break;
      // ----- Captain America -----
      case 'shieldThrow': c.fx.after(0.35, () => word('KLANG!', [0.4, 0.6, 1], 0.9)); break;
      case 'charge': puffs(q.clone().add(V3(0, 0.3, 0)), [[0.6, 0.56, 0.5]], 8, 2, { size: 1, life: 0.9 }); break;
      // ----- Iron Man -----
      case 'repulsor': facing(h, 'sigil_ring', [0.6, 0.95, 1], 0.9, { dur: 0.25 }); break;
      case 'missiles': puffs(q.clone().add(V3(0, 1.7, 0)), [[0.75, 0.75, 0.78]], 12, 1.5, { size: 1, life: 1.6, up: 1 }); break;
      // ----- Batman -----
      case 'smokeBomb': puffs(q.clone().add(V3(0, 0.8, 0)), [[0.2, 0.2, 0.22], [0.32, 0.32, 0.35], [0.45, 0.45, 0.48]], 30, 3.5, { size: 2, life: 2.5, grow: 2.5, spread: 1.5 }); break;
      // ----- Ant-Man -----
      case 'shrink': case 'grow': ground('sigil_ring', this.color, 3, { spin: name === 'shrink' ? -6 : 6, dur: 0.6 }); break;
      // ----- Aquaman: sea spray -----
      case 'trident': puffs(h, [[0.8, 0.92, 1], [0.5, 0.75, 1]], 6, 2, { size: 0.6, life: 0.7, grav: 3, alpha: 0.6 }); break;
      case 'tidalWave': for (let k = 1; k <= 8; k++) c.fx.after(k * 0.07, () => { const P = q.clone().addScaledVector(V3(d.x, 0, d.z).normalize(), k * 2).add(V3(0, 1, 0)); puffs(P, [[0.85, 0.95, 1], [0.55, 0.8, 1]], 6, 3, { size: 1.4, life: 1, grav: 2, up: 2, alpha: 0.6, spread: 3 }); }); word('SPLOOOSH!', [0.4, 0.8, 1], 1.4); break;
      case 'seaLeap': puffs(q.clone().add(V3(0, 0.3, 0)), [[0.85, 0.95, 1]], 12, 3, { size: 1.2, life: 1, grav: 3, up: 2, alpha: 0.6 }); break;
    }
  }
  denied() { sfx('deny', { vol: 0.6 }); }
  slots() {
    const sl = this.slotList();
    const F = this.kit.forms;
    if (F) { const nx = ((this.form || 0) + 1) % F.length; sl.push({ key: 'Y', name: nx ? F[nx].name : 'Power down', icon: nx ? '⇪' : '⇩', desc: nx ? `Transform: ${F[nx].name}` : `Leave ${F[this.form].name}`, cd: Math.max(0, this.formCd || 0), max: this.form ? 3 : 1.5, on: (this.form || 0) > 0, timed: F[this.form || 0].limit && this.form ? this.formT / F[this.form].limit : 0 }); }
    return sl;
  }
  slotList() { return this.kit.ab.map((n, i) => ({ key: KEYS[i], name: n === 'constructStrike' ? 'Construct: ' + CONSTRUCT_NAMES[(this.cIdx || 0) % 4] : (this.kit.anime && this.abName(i)) || A[n].name, icon: A[n].icon, desc: A[n].desc, cd: this.cds[i], max: A[n].cd, on: this.on[i] || this.held[i], ready: this.readyT[i] > 0, timed: A[n].type === 'timed' ? this.timedT[i] / A[n].dur : 0 })); }

  // Visual (local + queued for the network).
  vis(kind, args) { const e = [kind, ...args]; playVis(this.ctx, [e]); this.visQ.push(e); }
  // Send to the other players only (we draw our own version locally, e.g. the held beams).
  visNet(kind, args) { this.visQ.push([kind, ...args]); }

  // ---- per-frame ----
  update(dt, input) {
    const c = this.ctx, p = c.player();
    this.input = input;
    for (let i = 0; i < 4; i++) {
      const was = this.cds[i];
      this.cds[i] = Math.max(0, this.cds[i] - dt);
      // Back off cooldown: a soft chime and the slot flashes.
      if (was > 0 && this.cds[i] === 0 && !this.on[i] && (A[this.kit.ab[i]] || {}).cd >= 2.5) { this.readyT[i] = 0.45; if (!(this.buf && this.buf.slot === i)) playTone(1180, 0.06, 'sine', 0.022); }
      if (this.readyT[i] > 0) this.readyT[i] -= dt;
      if (this.on[i] && A[this.kit.ab[i]].type === 'timed') { this.timedT[i] -= dt; if (this.timedT[i] <= 0) { this.toggleOff(i); this.on[i] = false; this.cds[i] = A[this.kit.ab[i]].cd; this.applyToPlayer(); } }
      if (this.held[i]) { if (this.ctx.canAct && !this.ctx.canAct()) this.release(i); else { this.lastAbility = this.kit.ab[i]; this.holdTick(this.kit.ab[i], dt); } }
    }
    if (this.buf) { this.buf.t -= dt; if (this.cds[this.buf.slot] <= 0) { const s = this.buf.slot; this.buf = null; this.press(s); } else if (this.buf.t <= 0) this.buf = null; }
    this.castT = Math.max(0, this.castT - dt);
    if (this.propHideT > 0) this.propHideT -= dt;
    if (this.dome) this.domeTick(dt);
    this.blocking = this.held.some((h, i) => h && (['bracers', 'shieldBlock', 'absorb', 'mysticShield'].includes(this.kit.ab[i]) || this.isGuard(this.kit.ab[i])));
    this.beamHeld = this.held.some((h, i) => h && (['heatVision', 'freezeBreath', 'unibeam', 'freezeBeam', 'lanternBeam', 'waterJet'].includes(this.kit.ab[i]) || A[this.kit.ab[i]].beam || !!HAND_BEAMS[this.kit.ab[i]]));
    if (this.beamHeld || this.blocking) this.castT = Math.max(this.castT, 0.15);
    this.beamFrame(dt);
    // Sonic boom when a flier hits top speed.
    if (p.flying && p.canFly) {
      const boost = input.sprint && input.fwd > 0 && (this.id === 'surfer' || this.id === 'kryptonian' || this.id === 'amazon' || this.id === 'armor' || this.id === 'storm' || this.id === 'cosmic' || this.id === 'thunder' || this.id === 'lantern' || this.id === 'pyro' || !!this.kit.anime);
      // Keep boosting and you keep accelerating: Superman climbs from Mach 1 to hypersonic, ki fliers nearly double.
      this.boostT = boost ? (this.boostT || 0) + dt : Math.max(0, (this.boostT || 0) - dt * 3);
      if (this.flyBase && p.flySpeed) {
        const k = this.id === 'surfer' ? Math.pow(Math.min(1, this.boostT / 3), 1.3) * 1.8 : this.id === 'kryptonian' ? Math.pow(Math.min(1, this.boostT / 5), 1.5) * 1.3 : this.kit.anime ? Math.min(1, this.boostT / 2.5) * 0.8 : Math.min(1, this.boostT / 3) * 0.3;
        p.flySpeed[1] = this.flyBase[1] * (1 + k);
      }
      if (boost && !this.boosting && this.id !== 'kryptonian' && this.id !== 'surfer' && !this.kit.anime) {
        const d = c.dir(), q = p.pos.clone().add(V3(0, 0.9, 0));
        this.vis('boom', [q.x, q.y, q.z, d.x, d.y, d.z]); c.shake(0.5); c.fovKick(14);
        playTone(38, 1.0, 'sawtooth', 0.2); playTone(90, 0.4, 'square', 0.08);
      }
      this.boosting = boost;
      if (boost && Math.random() < dt * 40) { const d = c.dir(); c.fx.emit({ x: p.pos.x + rnd(2) + d.x * 5, y: p.pos.y + Math.random() * 2.5, z: p.pos.z + rnd(2) + d.z * 5, vx: -d.x * 40, vy: -d.y * 40, vz: -d.z * 40, life: 0.2, color: [0.85, 0.9, 1], grav: 0, drag: 0, glow: true }); }
    } else this.boosting = false;
    // Leaps and dives land with a crater.
    if (this.leaping && (p.onGround || p.inWater)) { this.leaping = false; p.keepBallistic = false; this.land(); }
    this.moveTick(dt);
    if (this.dashT > 0) { this.dashT -= dt; const d = this.dashDir; p.vel.x = d.x * 22; p.vel.z = d.z * 22; for (const m of c.mobsNear(p.pos.x, p.pos.y + 1, p.pos.z, 1.8)) if (!this.dashHit.has(m)) { this.dashHit.add(m); c.hitMob(m, this.dashDmg || 6, 16, [p.pos.x, p.pos.y, p.pos.z]); c.statusMob(m, 'stun', 1.5); c.shake(0.2); } if (this.dashKind === 'feral') { const r = V3(-d.z, 0, d.x); for (let i = 0; i < 3; i++) { const sd = i % 2 ? 1 : -1, a = p.pos.clone().add(V3(0, 1.2 + rnd(0.3), 0)).addScaledVector(r, sd * 0.4); c.fx.emit({ x: a.x, y: a.y, z: a.z, vx: -d.x * 6 + r.x * sd * 3, vy: rnd(2), vz: -d.z * 6 + r.z * sd * 3, life: 0.25, color: [0.9, 0.92, 1], grav: 0, drag: 2, glow: true }); } if (this.dashT <= 0) this.dashKind = null; } else if (Math.random() < 0.5) c.fx.emit({ x: p.pos.x, y: p.pos.y + 0.1, z: p.pos.z, vx: rnd(1), vy: 1, vz: rnd(1), life: 0.4, color: [0.6, 0.55, 0.5], grav: 4, drag: 1, glow: false }); }
    if (this.dashT <= 0) this.dashDmg = 0;
    if (this.ramT > 0) this.ramTick(dt);
    if (this.fluxT > 0) { this.fluxT -= dt; const q = p.pos, t = performance.now() / 90, cols = this.breathCol(); for (let i = 0; i < 3; i++) this.vis('burst', [q.x + Math.cos(t + i * 2) * 0.7, q.y + 1 + Math.sin(t + i * 2) * 0.7, q.z, cols, 2, 1, { grav: this.form ? -1 : 1, life: 0.6, drag: 2 }]); }
    this.ropeTick(dt, input);
    if (this.flipT > 0) this.flipT -= dt;
    this.passives(dt);
    this.heroTick(dt); this.canonTick(dt); this.clones.update(dt, c); if (this.cages.length) this.cageTick(dt);
    if (this.kit.anime) { this.animeTick(dt); if (p.onGround) this.airDash = false; if (this.voidPos) this.voidTick(dt); }
    if (this.isOn('iceSlide')) this.iceTick(dt);
    if (this.isOn('thunderstorm')) { this.stormT -= dt; if (this.stormT <= 0) { this.stormT = 0.45 + Math.random() * 0.4; const ms = c.mobsNear(p.pos.x, p.pos.y, p.pos.z, 24); const m = ms[Math.floor(Math.random() * ms.length)]; const t = m ? V3(m.pos.x, m.pos.y + m.h * 0.5, m.pos.z) : V3(p.pos.x + rnd(16), p.pos.y, p.pos.z + rnd(16)); if (!m) { const h = c.world().raycast(V3(t.x, t.y + 20, t.z), V3(0, -1, 0), 40); if (h) t.set(h.x + 0.5, h.y + 1, h.z + 0.5); } this.vis('strike', [t.x, t.y, t.z, this.color]); if (m) { c.hitMob(m, 8, 6, [t.x, t.y + 1, t.z]); c.statusMob(m, 'stun', 1); } if (Math.random() < 0.3) this.fire.igniteArea(t.x, t.y, t.z, 1.6, 0.5); } }
    if (this.isOn('rage') || this.isOn('berserker')) if (Math.random() < dt * 20) c.fx.emit({ x: p.pos.x + rnd(0.5), y: p.pos.y + Math.random() * 2, z: p.pos.z + rnd(0.5), vx: 0, vy: 1.5, vz: 0, life: 0.5, color: this.id === 'hulk' ? [0.4, 1, 0.3] : [1, 0.3, 0.2], grav: -1, drag: 1, glow: true });
    if (this.isOn('detective') || this.isOn('xray')) this.xrayFollow();
    if (this.godT > 0) this.godTick(dt);
    if (this.visQ.length) { c.send({ k: 'vb', l: this.visQ.splice(0, 40) }); }
  }

  passives(dt) {
    const c = this.ctx, p = c.player();
    this.envTick(dt);
    if (this.id === 'claws' || this.id === 'cosmic') { this.regenT -= dt; if (this.regenT <= 0) { this.regenT = this.id === 'claws' ? 0.7 : 2.5; c.heal(1); } }
    if (this.id === 'spider') {
      this.senseT -= dt;
      const d = c.danger();
      if (d && this.senseT <= 0) { this.senseT = 4; c.overlay('sense'); c.toast('Spider-sense tingling — ' + d); playTone(1800, 0.08, 'sine', 0.05); playTone(2400, 0.12, 'sine', 0.04); }
    }
    if (this.id === 'thunder' && Math.random() < dt * 3) { const q = p.pos; const a = V3(q.x + rnd(0.5), q.y + 0.4 + Math.random() * 1.4, q.z + rnd(0.5)); c.fx.bolt(a, a.clone().add(V3(rnd(0.4), rnd(0.4), rnd(0.4))), this.color, 0.07, 0.2, 0, 0.04); }
    if (this.id === 'pyro' && !this.isOn('flameOn')) { this.handT -= dt; if (this.handT <= 0) { this.handT = 0.07; const h = c.handPos(); c.fx.emit({ x: h.x, y: h.y, z: h.z, vx: rnd(0.3), vy: 1.4, vz: rnd(0.3), life: 0.4, color: Math.random() < 0.5 ? [1, 0.5, 0.1] : [1, 0.85, 0.3], grav: -1, drag: 1, glow: true }); } }
    if (this.id === 'mystic' && (this.castT > 0 || p.flying) && Math.random() < dt * 15) { const h = c.handPos(); c.fx.emit({ x: h.x + rnd(0.15), y: h.y + rnd(0.15), z: h.z + rnd(0.15), vx: rnd(0.5), vy: rnd(0.5), vz: rnd(0.5), life: 0.4, color: this.color, grav: 0, drag: 2, glow: true }); }
    if (this.isOn('windRide') && p.flying) { this.windT = (this.windT || 0) + dt; for (let i = 0; i < 2; i++) { const a = this.windT * 9 + i * Math.PI, y = Math.random() * 1.6, r = 0.25 + y * 0.45; c.fx.emit({ x: p.pos.x + Math.cos(a + y * 3) * r, y: p.pos.y - 0.3 - y, z: p.pos.z + Math.sin(a + y * 3) * r, vx: -Math.sin(a) * 2, vy: 1.5, vz: Math.cos(a) * 2, life: 0.4, color: i ? [0.92, 0.94, 1] : [0.75, 0.78, 0.92], grav: 0, drag: 1, glow: false }); } } // the whirlwind under Storm
    if (this.isOn('pantherStealth')) { if (Math.random() < dt * 25) c.fx.emit({ x: p.pos.x + rnd(0.4), y: p.pos.y + Math.random() * 1.8, z: p.pos.z + rnd(0.4), vx: rnd(0.3), vy: 0.3, vz: rnd(0.3), life: 0.5, color: Math.random() < 0.3 ? [0.6, 0.35, 1] : [0.08, 0.05, 0.12], grav: 0, drag: 2, glow: Math.random() < 0.3 }); if (Math.random() < dt * 4) c.ghost(); }
    if (this.castT > 0 && !this.kit.base && HAND_AURA[this.id]) { this.auraT = (this.auraT || 0) - dt; if (this.auraT <= 0) { this.auraT = 0.035; HAND_AURA[this.id](c.fx, c.handPos(), this.color); } }
    if (this.isOn('phase') || this.held[this.kit.ab.indexOf('phase')]) {
      if (Math.random() < dt * 12) c.ghost();
    }
  }

  // How a hero's body touches the world as they move.
  envTick(dt) {
    const c = this.ctx, p = c.player(), w = c.world(), x = Math.floor(p.pos.x), y = Math.floor(p.pos.y), z = Math.floor(p.pos.z);
    // Speedsters run across water.
    if (this.isOn('speedForce') && p.speed > 9 && !p.flying) {
      const below = w.getBlock(x, Math.floor(p.pos.y - 0.6), z), top = Math.floor(p.pos.y - 0.6);
      if (below === B.WATER && w.getBlock(x, top + 1, z) !== B.WATER && p.pos.y < top + 1.3 && p.vel.y <= 0.5) {
        p.pos.y = top + 1.02; p.vel.y = Math.max(0, p.vel.y); p.onGround = true; p.inWater = false;
        if (Math.random() < 0.6) c.fx.emit({ x: p.pos.x + rnd(0.4), y: top + 1, z: p.pos.z + rnd(0.4), vx: -p.vel.x * 0.15 + rnd(1.5), vy: 3 + Math.random() * 2, vz: -p.vel.z * 0.15 + rnd(1.5), life: 0.6, color: [0.75, 0.9, 1], grav: 9, drag: 0.5, glow: false });
      }
    }
    this.envT = (this.envT || 0) - dt; if (this.envT > 0) return; this.envT = 0.15;
    // Burning heroes scorch the ground and set what they touch alight.
    if (this.isOn('flameOn') || this.isOn('hellRide')) {
      const F = this.fire;
      for (const [dx, dy, dz] of [[0, -1, 0], [0, 0, 0], [0, 1, 0]]) { const id = w.getBlock(x + dx, y + dy, z + dz); if (id && flammable(id) && Math.random() < (dy < 0 ? 0.5 : 0.8)) F.ignite(x + dx, y + dy, z + dz); }
      if (p.flying) for (let i = 0; i < 2; i++) { const ax = x + Math.round(rnd(1.5)), ay = y + Math.round(Math.random() * 2), az = z + Math.round(rnd(1.5)), id = w.getBlock(ax, ay, az); if (id && flammable(id)) F.ignite(ax, ay, az); }
      for (const m of c.mobsNear(p.pos.x, p.pos.y + 1, p.pos.z, 1.8)) c.statusMob(m, 'burn', 2);
    }
    // Giants and raging brutes crash through leaves, plants and glass.
    if ((p.sizeMul > 1 || this.isOn('rage')) && p.speed > 2) { const r = p.sizeMul > 1 ? 2.4 : 1.4; breakSphere(c, p.pos.x + p.vel.x * 0.08, p.pos.y + r * 0.6, p.pos.z + p.vel.z * 0.08, r, SOFT); }
    // Speed Force: the slipstream at full tilt rips up flowers and grass tufts.
    if (this.isOn('speedForce') && p.speed > 14 && p.onGround) { const id = w.getBlock(x, y, z); if (TYPE[id] === PLANT && id !== B.WEB) c.setBlock(x, y, z, 0); }
  }

  // Punch strength for melee hits (main.js uses this).
  punch() {
    const p = this.ctx.player();
    let dmg = 1, knock = 4, breakAll = false;
    if (['kryptonian', 'amazon', 'thunder', 'cosmic'].includes(this.id)) { dmg = 6; knock = 14; }
    if (this.id === 'hulk') { dmg = 7; knock = 18; breakAll = true; }
    if (this.id === 'panther' || this.id === 'captain') { dmg = 4; knock = 8; this.kinetic = Math.min(1, this.kinetic + 0.15); }
    if (this.id === 'claws') { dmg = this.isOn('berserker') ? 7 : 4; knock = 6; }
    if (this.id === 'speedster' && this.isOn('speedForce') && p.speed > 9) { dmg = 9; knock = 20; }
    if (this.id === 'sizeshift' && p.sizeMul !== 1) { dmg = 5; knock = p.sizeMul > 1 ? 20 : 8; breakAll = p.sizeMul > 1; }
    // Everyone else hits in their own way too.
    const PUNCH = { spider: [3, 8], speedster: [2, 5], storm: [2, 6], pyro: [2, 5], hellfire: [4, 8], cryo: [2, 5], teleporter: [3, 6], gadgets: [4, 8], mystic: [2, 5], lantern: [3, 8], ocean: [5, 10], armor: [5, 12], surfer: [4, 10] };
    if (dmg === 1 && PUNCH[this.id]) [dmg, knock] = PUNCH[this.id];
    if (this.kit.base && this.kit.punch) [dmg, knock] = this.kit.punch;
    const hb = this.heroBuff(); if (hb && hb.punch) { dmg *= hb.punch; knock *= 1.4; }
    if (this.stealthCrit) { dmg *= 3; knock *= 1.5; this.stealthCrit = false; const q = p.pos; this.vis('burst', [q.x, q.y + 1.2, q.z, [[0.55, 0.3, 0.95], [1, 1, 1]], 30, 5, { life: 0.4 }]); playTone(90, 0.3, 'square', 0.1); }
    if (this.isOn('rage')) { dmg *= 2.5; knock *= 1.5; }
    if (this.kit.anime) { dmg = 4 * this.mul; knock = 8 * Math.min(2.5, this.mul); breakAll = this.mul >= 3; }
    return this.styleHit({ dmg, knock, breakAll, big: dmg >= 6 });
  }
  // Damage taken: return the amount after defences.
  takeDamage(n, from) {
    const c = this.ctx, p = c.player();
    n = this.heroDamage(n); if (!n) return 0;
    if (this.dome && p.pos.distanceTo(this.dome.pos) < 3.2) {
      const q = p.pos; this.vis('burst', [q.x, q.y + 1.1, q.z, [0.3, 1, 0.45], 14, 4, { grav: 2, life: 0.3 }]); playTone(900, 0.06, 'square', 0.06);
      return 0;
    }
    // Blocks only stop what hits you from the front: get behind a blocker to break the guard.
    const front = !from || (() => { const d = this.ctx.dir(), dx = from.x - p.pos.x, dz = from.z - p.pos.z, l = Math.hypot(dx, dz); return l < 0.5 || (dx * d.x + dz * d.z) / (l * (Math.hypot(d.x, d.z) || 1)) > -0.2; })();
    if (this.blocking && front) {
      const q = p.pos; this.vis('burst', [q.x, q.y + 1.1, q.z, this.color, 14, 4, { grav: 2, life: 0.3 }]); playTone(900, 0.06, 'square', 0.08); playSound('stone', 'hit');
      if (this.has('absorb')) this.absorbed = Math.min(1, this.absorbed + 0.25);
      return 0;
    }
    if (this.id === 'panther') this.kinetic = Math.min(1, this.kinetic + 0.25);
    if (this.isOn('rage')) n *= 0.5;
    if (this.kit.anime) n = this.animeDefend(n, from) / Math.max(1, Math.sqrt(this.mul) * 0.85);
    return n;
  }

  // Pose name for the player model.
  // Takeoffs and touchdowns: watch for leaving / meeting the ground and play a matching pose with dust.
  moveTick(dt) {
    const c = this.ctx, p = c.player(), fly = !!(p.flying && p.canFly), q = p.pos;
    const ground = () => { const w = c.world(); for (let k = 0; k < 3; k++) if (w.getBlock(Math.floor(q.x), Math.floor(q.y - 0.3 - k), Math.floor(q.z))) return k; return -1; };
    if (fly && !this.wasFly && this.id !== 'none') {
      this.takeoffT = 0.55; this.takeoffName = this.id === 'surfer' ? 'surf_up' : this.id === 'armor' ? 'takeoff_jet' : this.id === 'mystic' ? 'takeoff_float' : 'takeoff';
      const g = ground(); if (g >= 0) { const y = Math.floor(q.y - 0.3 - g) + 1.05; this.vis('ring', [q.x, y, q.z, [0.9, 0.88, 0.8], 3.5, 0.45]); this.vis('burst', [q.x, y, q.z, [[0.6, 0.55, 0.48], [0.78, 0.74, 0.66]], 24, 4.5, { glow: false, grav: 2, drag: 2.5, life: 0.9, up: 1 }]); }
    }
    if (!p.onGround && !p.inWater) { this.airT = (this.airT || 0) + dt; this.minVy = Math.min(this.minVy || 0, p.vel.y); }
    if (p.onGround && !this.wasGround) {
      const vy = this.minVy || 0, hard = vy < -13 || this.fromFly || (fly && vy < -4);
      if (hard && (this.airT || 0) > 0.25) {
        const heavy = vy < -24 || this.id === 'hulk' && vy < -10;
        this.landT = heavy ? 0.75 : 0.6;
        const SPIDERY = ['spider', 'teleporter', 'panther', 'claws', 'gadgets'];
        this.landName = this.id === 'hulk' ? 'land_smash' : this.id === 'mystic' ? 'land_soft' : SPIDERY.includes(this.id) ? 'land_spider' : this.id === 'none' ? 'land_crouch' : (heavy || fly || this.fromFly) ? 'land_hero' + (Math.random() < 0.5 ? '2' : '') : 'land_crouch';
        const k = Math.min(1.4, -vy / 20 + 0.4);
        this.vis('ring', [q.x, q.y + 0.08, q.z, [0.9, 0.88, 0.8], 2.5 + 3 * k, 0.45]);
        this.vis('burst', [q.x, q.y + 0.1, q.z, [[0.6, 0.55, 0.48], [0.78, 0.74, 0.66]], Math.floor(14 + 24 * k), 3 + 3 * k, { glow: false, grav: 5, drag: 2, life: 0.8, up: 1.5 }]);
        if (heavy) { c.shake(0.35); playSound('stone', 'dig'); } else playSound('stone', 'step');
      }
      this.airT = 0; this.minVy = 0; this.fromFly = false;
    }
    if (!fly && this.wasFly) this.fromFly = true;
    if (p.onGround && !fly) this.fromFly = false;
    this.wasFly = fly; this.wasGround = p.onGround;
    if (this.takeoffT > 0) this.takeoffT -= dt; if (this.landT > 0) this.landT -= dt;
  }

  pose(p) {
    if (this.tfT > 0) return 'powerup';
    if (this.landT > 0 && !this.leaping) { if (p.vel.y < -9 || p.vel.y > 4) this.landT = 0; else return this.landName; }
    if (this.leaping) { const k = this.leapKind; if (k === 'pounce') return 'pounce'; if (k === 'ninja') return 'ninja'; if (k === 'sea') return p.vel.y > -4 ? 'sealeap' : 'fly_dive'; return p.vel.y > 3 ? 'leap' : 'slam'; }
    if (this.blocking || this.beamHeld) { const h = this.kit.ab.find((n, i) => this.held[i] && HOLD_POSE[n]); return h ? HOLD_POSE[h] : 'beam'; }
    if (this.id === 'surfer' && p.flying && p.canFly) { if (this.ramT > 0) return 'surf_fast'; if (this.castT > 0) return this.lastAbility === 'cosmicStorm' ? 'surf_raise' : 'surf_blast'; }
    if (this.castT > 0) return this.castPose || 'cast';
    if (this.rope) return 'swing';
    if (this.flipT > 0) return 'flip';
    if (this.isOn('speedForce') && p.onGround && p.speed > 7) return 'run';
    if (this.isOn('hellRide') && p.onGround && p.speed > 7) return 'run';
    if (p.flying && p.canFly) return this.takeoffT > 0 ? this.takeoffName : this.flyPose(p);
    if (p.flying) return this.flyPose(p, true); // plain creative flight gets its own easy-going poses
    if (this.isOn('iceSlide')) return 'surf';
    if (p.onWall) return 'climb';
    if (p.glide && !p.onGround && this.input && this.input.jump && p.vel.y < 0) return 'glide';
    if (!p.onGround && !p.inWater && p.vel.y < -16 && !p.phase) return 'fall';
    return null;
  }
  // Flight pose from where you're actually moving relative to where you face: forward, backward,
  // sideways (rolled into the turn), straight up, or a head-first dive. Held briefly so it never flickers.
  flyPose(p, free) {
    if (this.id === 'surfer' && !free) return this.surfPose(p);
    const f = free ? ['fly_free', 'hover_free'] : FLY_POSE[this.hero + ':' + (this.form || 0)] || FLY_POSE[this.hero] || FLY_POSE[this.id] || ['fly', 'hover'], v = p.vel, sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    const vf = -v.x * sy - v.z * cy, vr = v.x * cy - v.z * sy, hs = Math.hypot(vf, vr);
    const jet = !free && this.id === 'armor', sfx = free ? '_free' : jet ? '_jet' : this.id === 'mystic' ? '_mystic' : this.id === 'thunder' ? '_hammer' : '';
    let want;
    const space = performance.now() - (p.spaceFlyAt || 0) < 300, sp3 = v.length();
    if (space) want = this.input && this.input.fwd < 0 ? 'fly_back' + sfx : sp3 > 6 ? (sp3 > 26 && f[0] === 'fly' ? 'fly_super' : f[0]) : f[1]; // in space: always nose-first (see voyage.fly)
    else if (v.y > 5.5 && v.y > hs * 1.1) want = 'fly_up' + sfx;
    else if (v.y < -5.5 && -v.y > hs * 1.1) want = 'fly_dive' + (jet ? '_jet' : free ? '_free' : '');
    else if (hs > 3 && vf < -2.5 && -vf > Math.abs(vr) * 0.8) want = 'fly_back' + sfx;
    else if (hs > 3 && Math.abs(vr) > 3 && Math.abs(vr) > vf * 1.2) want = free ? 'fly_free' : 'fly_side' + (jet ? '_jet' : '') + (vr < 0 ? '2' : '');
    else if (free && vf < -2.5) want = 'hover_free';
    else want = hs > 6 ? (hs > 26 && f[0] === 'fly' ? 'fly_super' : f[0]) : f[1];
    const now = performance.now();
    if (want !== this.flyPoseName) { if (now - (this.flyPoseAt || 0) < 220) return this.flyPoseName; this.flyPoseName = want; this.flyPoseAt = now; }
    return want;
  }
  // Silver Surfer on the board: cruising, crouched at full speed, leaning back to climb, forward to dive.
  surfPose(p) {
    const v = p.vel, sy = Math.sin(p.yaw), cy = Math.cos(p.yaw), vf = -v.x * sy - v.z * cy, hs = Math.hypot(v.x, v.z), sp = v.length();
    const space = performance.now() - (p.spaceFlyAt || 0) < 300;
    let want;
    if (space) want = this.input && this.input.fwd < 0 ? 'surf_back' : sp > 120 ? 'surf_fast' : sp > 6 ? 'surf_ride' : 'surf_hover';
    else if (v.y > 6 && v.y > hs * 0.9) want = 'surf_up';
    else if (v.y < -6 && -v.y > hs * 0.9) want = 'surf_dive';
    else if (hs > 3 && vf < -2.5) want = 'surf_back';
    else want = sp > 34 ? 'surf_fast' : sp > 5 ? 'surf_ride' : 'surf_hover';
    const now = performance.now();
    if (want !== this.flyPoseName) { if (now - (this.flyPoseAt || 0) < 220) return this.flyPoseName; this.flyPoseName = want; this.flyPoseAt = now; }
    return want;
  }
  // Prop shown in the hands of the player model.
  prop() {
    if (this.kit.base && 'prop' in this.kit) return this.kit.prop || null;
    if (this.id === 'surfer') return this.isOn('surfBoard') ? 'surfboard' : 'chrome';
    if (this.id === 'thunder' || this.id === 'captain') return this.propHideT > 0 ? null : this.id === 'thunder' ? 'hammer' : 'shield';
    if (this.kit.prop) { const f = this.fm; return (f && f.prop) || this.kit.prop; }
    return PROP[this.id] || null;
  }
  trailKind(p) {
    if (this.id === 'surfer') return this.isOn('surfBoard') && p.flying ? 'surf' : 'cosmic';
    if (this.isOn('speedForce')) return 'speed';
    if (this.isOn('hellRide')) return 'hell';
    if (this.isOn('flameOn')) return 'fire';
    if (this.isOn('iceSlide')) return 'ice';
    if (p.flying && p.canFly) {
      if (this.id === 'kryptonian') return 'super';
      if (this.kit.anime) { // ki flight in the colour of your current form
        const col = this.id === 'saiyan' && this.kiCol ? this.kiCol() : this.fcol ? this.fcol() : this.color, key = col.join();
        if (key !== this.kiKey) { this.kiKey = key; this.kiTk = 'ki#' + col.map(v => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join(''); }
        return this.kiTk;
      }
      return this.kit.trail === 'speed' ? 'flight' : (this.kit.trail || 'flight');
    }
    if (this.id === 'thunder') return 'storm';
    return null;
  }

  // ---------- toggles ----------
  toggleOn(slot, name) {
    const c = this.ctx, p = c.player(), q = p.pos, col = this.color;
    sfx('pw_on'); sfx(pwSound(name), { vol: 0.6 });
    if (ANIME_TOGGLE[name]) return this[ANIME_TOGGLE[name][0]]();
    if (HERO_AB[name]) return this.genToggle(slot, name, true);
    switch (name) {
      case 'speedForce':
        this.vis('burst', [q.x, q.y + 1, q.z, col, 30, 5, { grav: 0 }]); this.vis('ring', [q.x, q.y + 0.1, q.z, col, 3, 0.4]);
        this.vis('bolt', [q.x, q.y + 2, q.z, q.x + rnd(1), q.y, q.z + rnd(1), col, 0.2, 0.5, 1]);
        playTone(300, 0.25, 'sawtooth', 0.08); playTone(900, 0.2, 'square', 0.04); c.toast('Speed Force: ON'); break;
      case 'surfBoard':
        // The board streaks in from nowhere under your feet in a flash of silver.
        p.flying = true; p.vel.y = 7;
        this.vis('ring', [q.x, q.y + 0.05, q.z, [0.85, 0.93, 1], 3.2, 0.4]); this.vis('ring', [q.x, q.y + 0.05, q.z, [1, 1, 1], 1.6, 0.25]);
        this.vis('burst', [q.x, q.y + 0.1, q.z, [[0.85, 0.93, 1], [1, 1, 1]], 40, 5, { grav: 0, drag: 2, life: 0.6 }]);
        playTone(1500, 0.25, 'sine', 0.05); playTone(750, 0.4, 'sine', 0.05); playTone(2250, 0.2, 'triangle', 0.03); c.shake(0.15); break;
      case 'windRide': // a whirlwind spins up under her and lifts her
        p.flying = true; p.vel.y = 8;
        for (let i = 0; i < 3; i++) this.vis('ring', [q.x, q.y + 0.2 + i * 0.5, q.z, [0.85, 0.88, 1], 2.5 - i * 0.5, 0.5]);
        this.vis('burst', [q.x, q.y + 0.3, q.z, [[0.9, 0.92, 1], [0.7, 0.75, 0.9]], 40, 6, { glow: false, grav: -2, drag: 1.5, life: 0.8 }]);
        playTone(180, 0.6, 'sine', 0.06); playSound('sand', 'dig'); c.shake(0.15); break;
      case 'pantherStealth': this.stealthOn(); break;
      case 'flight': case 'jetFlight': case 'hammerFlight': case 'binaryFlight': case 'levitate': case 'lanternFlight': case 'flameOn':
        p.flying = true; p.vel.y = name === 'levitate' ? 2 : 9;
        this.vis('ring', [q.x, q.y + 0.1, q.z, name === 'flameOn' ? [1, 0.5, 0.1] : col, 4, 0.5]);
        this.vis('burst', [q.x, q.y + 0.1, q.z, [0.85, 0.85, 0.85], 26, 5, { glow: false, grav: 1, life: 0.7 }]);
        if (name === 'flameOn') { this.vis('shell', [q.x, q.y + 1, q.z, [1, 0.5, 0.1], 3, 0.4, 0.5]); this.vis('burst', [q.x, q.y + 1, q.z, [[1, 0.9, 0.3], [1, 0.4, 0.05]], 60, 6, { grav: -2, life: 0.6 }]); c.toast('Flame on!'); playTone(160, 0.5, 'sawtooth', 0.1); }
        else if (name === 'jetFlight') { playTone(120, 0.6, 'sawtooth', 0.06); }
        else if (name === 'hammerFlight') { this.vis('strike', [q.x, q.y, q.z, col]); }
        else if (name === 'binaryFlight') { this.vis('shell', [q.x, q.y + 1, q.z, col, 4, 0.5, 0.5]); }
        else playSound('sand', 'dig');
        c.shake(0.2); break;
      case 'wallCrawl': c.toast('Wall crawl: ON — walk into a wall to climb'); playTone(600, 0.08, 'triangle', 0.05); break;
      case 'timeSlow': c.timeScale(0.25); this.vis('shell', [q.x, q.y + 1, q.z, col, 25, 0.8, 0.2]); playTone(200, 0.8, 'sine', 0.1); playTone(100, 1.2, 'sine', 0.08); c.toast('Time slows to a crawl...'); c.overlay('timeslow', true); break;
      case 'xray': case 'detective': this.xrayScan(name === 'detective'); c.overlay(name, true); playTone(1200, 0.2, 'sine', 0.05); break;
      case 'rage': c.setModelScale(1.3); this.vis('shell', [q.x, q.y + 1, q.z, [0.4, 1, 0.3], 5, 0.4, 0.4]); this.vis('ring', [q.x, q.y + 0.1, q.z, [0.4, 1, 0.3], 7, 0.5]); c.shake(0.6); playTone(70, 0.8, 'sawtooth', 0.18); c.toast('HULK SMASH!'); break;
      case 'berserker': this.vis('burst', [q.x, q.y + 1, q.z, [1, 0.2, 0.15], 30, 4, { grav: 2 }]); playTone(110, 0.4, 'sawtooth', 0.12); c.toast('Berserker rage!'); break;
      case 'thunderstorm': c.overlay('storm', true); this.vis('strike', [q.x + 4, q.y, q.z + 4, col]); c.toast('The storm answers.'); break;
      case 'hellRide': this.vis('shell', [q.x, q.y + 1, q.z, [1, 0.45, 0.05], 3, 0.4, 0.5]); this.vis('burst', [q.x, q.y + 0.2, q.z, [[1, 0.5, 0.1], [1, 0.85, 0.3]], 50, 5, { grav: -2 }]); playTone(80, 0.7, 'sawtooth', 0.12); break;
      case 'iceSlide': this.iceLevel = Math.floor(p.pos.y) - 1; c.toast('Ice slide: Space to rise, Shift to drop'); break;
      case 'shrink': case 'grow': {
        const other = this.kit.ab.indexOf(name === 'shrink' ? 'grow' : 'shrink'); if (this.on[other]) { this.on[other] = false; }
        const s = name === 'shrink' ? 0.25 : 2.6;
        p.sizeMul = s; c.setModelScale(s);
        if (s > 1) for (let i = 0; i < 6 && p.collides(c.world(), p.pos.x, p.pos.y, p.pos.z); i++) p.pos.y += 1;
        this.vis('burst', [q.x, q.y + 0.5, q.z, [1, 0.3, 0.2], 30, 3, { grav: 0, life: 0.4 }]); this.vis('ring', [q.x, q.y + 0.1, q.z, [1, 0.3, 0.2], s > 1 ? 6 : 1.5, 0.4]);
        playTone(s > 1 ? 90 : 1400, 0.3, 'sine', 0.08); break;
      }
    }
  }
  toggleOff(slot) {
    const name = this.kit.ab[slot], c = this.ctx, p = c.player();
    sfx('pw_off');
    if (ANIME_TOGGLE[name]) return this[ANIME_TOGGLE[name][1]]();
    if (HERO_AB[name]) return this.genToggle(slot, name, false);
    switch (name) {
      case 'speedForce': c.toast('Speed Force: off'); break;
      case 'flight': case 'windRide': case 'jetFlight': case 'hammerFlight': case 'binaryFlight': case 'levitate': case 'lanternFlight': case 'flameOn': case 'surfBoard': p.flying = false; break;
      case 'pantherStealth': this.stealthCrit = false; break;
      case 'timeSlow': c.timeScale(1); c.overlay('timeslow', false); playTone(400, 0.4, 'sine', 0.06); break;
      case 'xray': case 'detective': this.clearXray(); c.overlay(name, false); break;
      case 'rage': c.setModelScale(1); break;
      case 'thunderstorm': c.overlay('storm', false); break;
      case 'iceSlide': this.iceLevel = null; break;
      case 'shrink': case 'grow': p.sizeMul = 1; c.setModelScale(1); for (let i = 0; i < 4 && p.collides(c.world(), p.pos.x, p.pos.y, p.pos.z); i++) p.pos.y += 1; break;
    }
  }

  // ---------- holds ----------
  holdStart(name) {
    const c = this.ctx, p = c.player();
    sfx(pwSound(name), { vol: 0.7 });
    if (name === 'phase') { p.phase = true; this.phaseSafe = p.pos.clone(); playTone(80, 0.3, 'sine', 0.06); c.overlay('phase', true); }
    if (name === 'webSwing') this.startSwing();
    if (name === 'unibeam') { this.uniCharge = 0; }
    if (['bracers', 'shieldBlock', 'absorb', 'mysticShield'].includes(name)) { playTone(500, 0.08, 'square', 0.05); this.shieldVis(); }
    this.beamTick = 0;
  }
  holdEnd(name) {
    const c = this.ctx, p = c.player();
    if (name === 'phase') {
      p.phase = false; c.overlay('phase', false);
      // Never leave the player stuck inside a wall.
      const w = c.world();
      if (p.collides(w, p.pos.x, p.pos.y, p.pos.z)) {
        let ok = false;
        for (let k = 1; k <= 12 && !ok; k++) if (!p.collides(w, p.pos.x, p.pos.y + k, p.pos.z)) { p.pos.y += k; ok = true; }
        if (!ok && this.phaseSafe) p.pos.copy(this.phaseSafe);
      }
    }
    if (name === 'webSwing') this.releaseSwing();
  }
  holdTick(name, dt) {
    const c = this.ctx, p = c.player();
    this.beamTick -= dt;
    const tick = this.beamTick <= 0; if (tick) this.beamTick = 0.09;
    if (tick) this.tgt = c.pickTarget ? c.pickTarget(60, 0.2) : null;
    this.assisting = !!this.tgt;
    this.holdDt = dt;
    try { this.holdSwitch(name, tick, c, p); } finally { this.assisting = false; }
  }
  holdSwitch(name, tick, c, p) {
    switch (name) {
      case 'phase':
        if (!p.collides(c.world(), p.pos.x, p.pos.y, p.pos.z)) this.phaseSafe = p.pos.clone();
        if (tick) { const q = p.pos; this.vis('burst', [q.x, q.y + 1, q.z, this.color, 4, 1.5, { grav: 0, life: 0.25 }]); }
        break;
      case 'heatVision': if (tick) this.heatVisionTick(); break;
      case 'freezeBreath': if (tick) this.breathTick(); break;
      case 'unibeam': if (tick) this.uniTick(); break;
      case 'freezeBeam': if (tick) this.freezeBeamTick(); break;
      case 'lanternBeam': if (tick) this.simpleBeam([0.2, 1, 0.35], 2.5, 0.16, 50); break;
      case 'waterJet': if (tick) this.waterJetTick(); break;
      case 'bracers': case 'shieldBlock': case 'absorb': case 'mysticShield': if (tick && Math.random() < 0.5) this.shieldVis(); break;
      default: if (HERO_AB[name]) this.genHold(name, tick, this.holdDt || 0.016); else if (tick && A[name].tick) this[A[name].tick]();
    }
  }
  shieldVis() {
    const c = this.ctx, h = c.eye().addScaledVector(c.dir(), 0.9);
    const col = this.kit.base ? this.color : this.id === 'mystic' ? [1, 0.55, 0.15] : this.id === 'captain' ? [0.9, 0.9, 1] : this.id === 'cosmic' ? [1, 0.8, 0.3] : [1, 0.85, 0.4];
    this.vis('ring', [h.x, h.y - 0.3, h.z, col, 0.9, 0.2]);
    if (this.id === 'mystic') this.vis('burst', [h.x, h.y - 0.2, h.z, col, 6, 1.2, { grav: 0, life: 0.3 }]);
  }

  // ---------- aiming helpers ----------
  aim(max = 60) {
    const c = this.ctx, o = c.eye(), d = c.dir();
    const hit = c.world().raycast(o, d, max);
    const mh = c.mobRay(o, d, max);
    if (mh && (!hit || mh.dist < hit.t)) return { point: o.clone().addScaledVector(d, mh.dist), mob: mh.mob, hit: null, dist: mh.dist };
    if (hit) return { point: V3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5), hit, mob: null, dist: hit.t };
    return { point: o.clone().addScaledVector(d, max), hit: null, mob: null, dist: max };
  }
  shoot(shape, spec = {}) {
    const c = this.ctx, o = spec.o || c.handPos(), d = (spec.d || c.dir()).clone().normalize(), speed = spec.speed || 32;
    if (this.assisting && this.tgt && !spec.target && !spec.returnTo && !spec.pull) spec = { homing: true, target: this.tgt, homeK: 2.2, ...spec };
    const col = spec.col || this.color;
    launchProj(c, { shape, o, v: d.clone().multiplyScalar(speed), col, owner: true, ...spec });
    this.visQ.push(['proj', shape, o.x, o.y, o.z, d.x, d.y, d.z, col, spec.grav || 0, speed, spec.explode ? 1 : 0, spec.life || 3, spec.scale || 1]);
    this.castT = 0.3;
  }
  cone(range, angle, fn) {
    const c = this.ctx, p = c.player(), d = c.dir();
    for (const m of c.mobsNear(p.pos.x, p.pos.y + 1, p.pos.z, range)) {
      const to = V3(m.pos.x - p.pos.x, m.pos.y + m.h / 2 - p.pos.y - 1.2, m.pos.z - p.pos.z); const l = to.length() || 1;
      if (to.dot(d) / l > Math.cos(angle)) fn(m, l);
    }
  }
  aoe(x, y, z, r, dmg, knock, status, st) {
    const c = this.ctx;
    for (const m of c.mobsNear(x, y, z, r)) { c.hitMob(m, dmg, knock, [x, y - 0.5, z]); if (status) c.statusMob(m, status, st || 3); }
  }
  leap(fwd, up) {
    const c = this.ctx, p = c.player(), d = c.dir();
    const hx = d.x, hz = d.z, hl = Math.hypot(hx, hz) || 1;
    p.vel.set(hx / hl * fwd, up, hz / hl * fwd); p.onGround = false; p.ballistic = true; p.keepBallistic = true; p.pos.y += 0.05;
    this.leaping = true;
  }
  land() {
    const c = this.ctx, p = c.player(), q = p.pos, fall = Math.min(1.6, Math.max(0.5, -p.vel.y / 25 + 0.6));
    if (this.leapKind === 'hulk') {
      this.vis('slam', [q.x, q.y, q.z, 1.4 * fall]); this.vis('word', [q.x, q.y + 3, q.z, this.hero === 'shehulk' ? 'SHE-HULK SMASH!' : 'HULK SMASH!', this.color, 1.6]); c.shake(1.2); c.fovKick(10);
      playTone(45, 0.9, 'sawtooth', 0.25); playTone(70, 0.5, 'square', 0.12); playSound('stone', 'dig');
      breakSphere(c, q.x, q.y - 1, q.z, 3.2 * fall, id => !OPQ_SAFE.has(id));
      this.aoe(q.x, q.y + 0.5, q.z, 8 * fall, 10, 16, 'stun', 1.5);
    } else if (this.leapKind === 'amazon' || this.leapKind === 'captain') {
      this.vis('slam', [q.x, q.y, q.z, 1]); this.vis('sigil', [q.x, q.y + 0.08, q.z, this.leapKind === 'captain' ? 'sigil_star' : 'ring', this.leapKind === 'captain' ? [0.75, 0.85, 1] : [1, 0.82, 0.3], 9, { spin: 0.5, dur: 0.8 }]); this.vis('word', [q.x, q.y + 2.6, q.z, this.leapKind === 'captain' ? 'KRANNNG!' : 'KRA-KOOM!', this.leapKind === 'captain' ? [0.45, 0.65, 1] : [1, 0.82, 0.3], 1.3]); this.vis('ring', [q.x, q.y + 0.2, q.z, this.leapKind === 'captain' ? [0.8, 0.85, 1] : [1, 0.85, 0.4], 9, 0.6]); c.shake(0.8);
      playTone(60, 0.7, 'sawtooth', 0.2); this.aoe(q.x, q.y + 0.5, q.z, 7, 7, 16, 'stun', 2);
      breakSphere(c, q.x, q.y + 0.6, q.z, 3, SOFT); breakSphere(c, q.x, q.y - 1, q.z, 1.6, CRACK);
    } else if (this.leapKind === 'pounce') {
      this.vis('burst', [q.x, q.y + 0.2, q.z, [0.5, 0.45, 0.4], 16, 3, { glow: false, grav: 9 }]); this.aoe(q.x, q.y + 0.8, q.z, 2.6, 7, 8, 'stun', 1); breakSphere(c, q.x, q.y + 0.6, q.z, 1.6, SOFT);
    } else {
      this.vis('ring', [q.x, q.y + 0.1, q.z, [0.6, 0.9, 1], 4, 0.4]);
      if (this.leapKind === 'sea') { this.vis('burst', [q.x, q.y + 0.3, q.z, [[0.4, 0.7, 1], [0.9, 0.95, 1]], 40, 6, { glow: false, grav: 12, up: 4, life: 1 }]); this.fire.douse(q.x, q.y + 0.5, q.z, 4); this.aoe(q.x, q.y + 0.5, q.z, 4, 5, 12, 'stun', 1); }
    }
    this.leapKind = null;
  }

  // ================= abilities (taps) =================
  lightningThrow() {
    const c = this.ctx, h = c.handPos(), a = this.aim(70), col = this.color;
    // Wind-up crackle in the hand, then the bolt.
    for (let i = 0; i < 3; i++) this.vis('bolt', [h.x, h.y, h.z, h.x + rnd(0.6), h.y + rnd(0.6), h.z + rnd(0.6), col, 0.1, 0.2, 0, 0.04]);
    c.fx.after(0.12, () => {
      this.vis('bolt', [h.x, h.y, h.z, a.point.x, a.point.y, a.point.z, col, 0.35, 0.8, 2, 0.12]);
      this.vis('bolt', [h.x, h.y, h.z, a.point.x, a.point.y, a.point.z, [1, 1, 1], 0.25, 0.5, 0, 0.05]);
      this.vis('burst', [a.point.x, a.point.y, a.point.z, [col, [1, 1, 1]], 40, 6, { grav: 2, life: 0.5 }]);
      this.vis('ring', [a.point.x, a.point.y, a.point.z, col, 3, 0.35]);
      this.aoe(a.point.x, a.point.y, a.point.z, 2.5, 10, 10, 'stun', 2);
      if (a.hit) { const H = a.hit; if (H.id === B.SAND || H.id === B.RED_SAND) c.setBlock(H.x, H.y, H.z, B.GLASS); else breakSphere(c, H.x + 0.5, H.y + 0.5, H.z + 0.5, 1.2, id => id !== B.SAND); this.fire.igniteArea(a.point.x, a.point.y, a.point.z, 1.8, 0.5); }
      c.fx.flash = Math.max(c.fx.flash, 0.6); playTone(55, 0.6, 'sawtooth', 0.2); c.shake(0.3);
    });
    this.castT = 0.4; playTone(900, 0.12, 'sawtooth', 0.05);
  }
  webShot() {
    this.shoot('web', { speed: 44, grav: 2, dmg: 2, knock: 1.5, status: 'web', statusT: 6, col: [1, 1, 1], onBlock: (hit) => { const c = this.ctx, w = c.world(); const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz; if (!w.getBlock(x, y, z)) c.setBlock(x, y, z, B.WEB); const pt = V3(hit.x + 0.5 + hit.nx * 0.5, hit.y + 0.5 + hit.ny * 0.5, hit.z + 0.5 + hit.nz * 0.5); this.vis('splat', [pt.x, pt.y, pt.z, hit.nx, hit.ny, hit.nz, 8, 0.7]); } });
    const h = this.ctx.handPos(), a = this.aim(40); this.vis('web', [h.x, h.y, h.z, a.point.x, a.point.y, a.point.z, 0.22, 0.12]);
    this.castT = 0.25;
    playTone(1700, 0.04, 'triangle', 0.05); playTone(1300, 0.05, 'triangle', 0.04);
  }
  webZip() { return this.zipTo([1, 1, 1], 34, 50); }
  grapple() { return this.zipTo([0.25, 0.25, 0.28], 30, 55); }
  zipTo(col, spd, max) {
    const c = this.ctx, p = c.player(), a = this.aim(max);
    if (!a.hit && !a.mob) { c.toast('Nothing to latch onto'); return false; }
    const h = c.handPos();
    if (this.id === 'spider') { this.vis('web', [h.x, h.y, h.z, a.point.x, a.point.y, a.point.z, 0.4, 0.08]); if (a.hit) { const H = a.hit; this.vis('splat', [H.x + 0.5 + H.nx * 0.5, H.y + 0.5 + H.ny * 0.5, H.z + 0.5 + H.nz * 0.5, H.nx, H.ny, H.nz, 5, 0.5]); } this.flipT = 0; }
    else this.vis('beam', [h.x, h.y, h.z, a.point.x, a.point.y, a.point.z, col, 0.025, 0.35]);
    const d = a.point.clone().sub(p.pos.clone().add(V3(0, 1, 0))).normalize();
    p.vel.copy(d.multiplyScalar(spd)); p.vel.y += 4; p.onGround = false; p.ballistic = true; p.keepBallistic = false; p.flying = false;
    // Zipped at a creature: arrive feet-first and kick it.
    if (a.mob) { const m = a.mob; c.fx.after(0.22, () => { if (m.deadT >= 0 || m.pos.distanceTo(p.pos) > 3.5) return; c.hitMob(m, 6, 12, [p.pos.x, p.pos.y, p.pos.z]); c.statusMob(m, 'stun', 1); this.vis('burst', [m.pos.x, m.pos.y + 1, m.pos.z, [[1, 1, 1]], 14, 4, { life: 0.3 }]); c.shake(0.2); playSound('stone', 'hit'); }); }
    playTone(700, 0.15, 'sawtooth', 0.05); this.castT = 0.3;
  }
  // Aim assist: look for the best thing to stick a web to (tall, ahead of you, near where you aim).
  findAnchor(maxD = 50) {
    const c = this.ctx, o = c.eye(), d = c.dir(), p = c.player(), w = c.world();
    const fwd = V3(d.x, 0, d.z); if (fwd.lengthSq() < 1e-4) fwd.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); fwd.normalize();
    const right = V3(-fwd.z, 0, fwd.x);
    const cands = [];
    const direct = w.raycast(o, d, maxD); if (direct) cands.push([direct, d.clone(), 12]);
    for (const el of [0.45, 0.7, 0.95, 1.2]) for (const side of [-0.55, -0.28, 0, 0.28, 0.55]) {
      const dir = fwd.clone().multiplyScalar(Math.cos(el)).addScaledVector(right, side * Math.cos(el)).add(V3(0, Math.sin(el), 0)).normalize();
      const h = w.raycast(o, dir, maxD); if (h) cands.push([h, dir, 0]);
    }
    let best = null, bs = -1e9;
    for (const [h, dir, bonus] of cands) {
      const pt = V3(h.x + 0.5 + h.nx * 0.5, h.y + 0.5 + h.ny * 0.5, h.z + 0.5 + h.nz * 0.5), rel = pt.clone().sub(o);
      if (rel.y < 2.5 || h.ny > 0) continue; // must be above you, and not the top of a floor
      const ahead = rel.dot(fwd), dist = rel.length();
      const sc = ahead * 0.9 + Math.min(rel.y, 22) * 0.7 - Math.abs(dist - 20) * 0.35 + d.dot(dir) * 10 + bonus;
      if (sc > bs) { bs = sc; best = { point: pt, normal: V3(h.nx, h.ny, h.nz) }; }
    }
    return best;
  }
  startSwing() {
    const c = this.ctx, p = c.player();
    let a = this.findAnchor();
    let sky = false;
    if (!a) { // Nothing around: web to the clouds (a little Spidey cheat so swinging always works).
      const d = c.dir(), f = V3(d.x, 0, d.z).normalize();
      a = { point: p.pos.clone().addScaledVector(f, 18).add(V3(0, 22, 0)), normal: V3(0, -1, 0) }; sky = true;
    }
    const chest = p.pos.clone().add(V3(0, 1.2, 0));
    const len = Math.max(4, chest.distanceTo(a.point) * 0.9);
    const h = c.handPos();
    this.rope = { anchor: a.point, len, visT: 0, sky, t: 0, web: c.fx.web(h, a.point, { shoot: 0.1 }) };
    if (!sky) { c.fx.webSplat(a.point, a.normal, 6, 0.5); this.visQ.push(['splat', a.point.x, a.point.y, a.point.z, a.normal.x, a.normal.y, a.normal.z]); }
    this.visQ.push(['web', h.x, h.y, h.z, a.point.x, a.point.y, a.point.z, 0.25, 0.1]);
    p.ballistic = true; p.keepBallistic = true; p.flying = false;
    // Assist: a little hop and forward push so the first swing gets going.
    if (p.onGround) { p.vel.y = 7; p.onGround = false; }
    const f = V3(c.dir().x, 0, c.dir().z).normalize(); const hs = Math.hypot(p.vel.x, p.vel.z);
    if (hs < 9) { p.vel.x += f.x * (9 - hs); p.vel.z += f.z * (9 - hs); }
    playTone(1500, 0.05, 'triangle', 0.05); playTone(2300, 0.04, 'sine', 0.03);
    this.castT = 0.15;
  }
  ropeTick(dt, input = {}) {
    const r = this.rope; if (!r) return;
    const c = this.ctx, p = c.player(), w = c.world();
    r.t += dt;
    const chest = p.pos.clone().add(V3(0, 1.2, 0));
    const rel = chest.clone().sub(r.anchor), dist = rel.length() || 1, n = rel.clone().divideScalar(dist);
    // Space reels in, so you can climb up to a rooftop.
    if (input.jump) r.len = Math.max(3, r.len - dt * 14);
    // Don't scrape the ground at the bottom of the arc: shorten the web.
    const feetBlock = w.getBlock(Math.floor(p.pos.x), Math.floor(p.pos.y - 1.2), Math.floor(p.pos.z));
    if (feetBlock && p.vel.y < 0) r.len = Math.max(3, r.len - dt * 9);
    // Pendulum: the web can't stretch.
    if (dist > r.len) {
      p.pos.addScaledVector(n, -(dist - r.len));
      const out = p.vel.dot(n); if (out > 0) p.vel.addScaledVector(n, -out);
    }
    // Pump along where you look (tangent to the swing), stronger near the bottom of the arc.
    const look = c.dir(), tang = look.clone().addScaledVector(n, -look.dot(n));
    if (tang.lengthSq() > 1e-4) { tang.normalize(); const bottom = Math.max(0, -n.y); p.vel.addScaledVector(tang, (10 + 12 * bottom) * dt); }
    if (input.strafe) { const rt = V3(Math.cos(p.yaw), 0, -Math.sin(p.yaw)); p.vel.addScaledVector(rt, input.strafe * 8 * dt); }
    const sp = p.vel.length(); if (sp > 42) p.vel.multiplyScalar(42 / sp);
    p.ballistic = true; p.keepBallistic = true;
    const h = c.handPos();
    if (r.web) r.web.set(h, r.anchor, dist < r.len * 0.85 ? 0.4 : 0);
    r.visT -= dt; if (r.visT <= 0) { r.visT = 0.1; this.visQ.push(['web', h.x, h.y, h.z, r.anchor.x, r.anchor.y, r.anchor.z, 0.13, 0]); }
    if (Math.random() < dt * Math.min(1, sp / 20) * 20) c.fx.emit({ x: p.pos.x, y: p.pos.y + 1, z: p.pos.z, vx: -p.vel.x * 0.05, vy: -p.vel.y * 0.05, vz: -p.vel.z * 0.05, life: 0.25, color: [1, 1, 1], grav: 0, drag: 0, glow: false });
    if (p.onGround && p.vel.y <= 0 && r.t > 0.4) p.keepBallistic = false;
  }
  releaseSwing() {
    const r = this.rope, c = this.ctx, p = c.player(); if (!r) return;
    this.rope = null;
    if (r.web) r.web.end(0.35);
    p.ballistic = true; p.keepBallistic = false;
    // Sling: let go while rising and you get flung up and forward with a flip.
    const sp = p.vel.length();
    if (p.vel.y > 1 && sp > 8) {
      const d = p.vel.clone().normalize();
      p.vel.addScaledVector(d, 5); p.vel.y += 7;
      this.flipT = 0.7; c.fovKick(8);
      playTone(520, 0.12, 'sine', 0.05); playTone(780, 0.16, 'sine', 0.04);
    } else p.vel.y += 3;
  }
  // ---- world reactions shared by the elemental powers ----
  get fire() { return getFire(this.ctx); }
  // Heat a block: flammable things catch fire, sand turns to glass, ice and snow melt, and anything
  // else glows and finally melts away if you keep the heat on it.
  heatBlock(x, y, z, amt) {
    const c = this.ctx, w = c.world(), id = w.getBlock(x, y, z); if (!id) return;
    const F = this.fire, k = x + ',' + y + ',' + z, h = (F.heat.get(k) || 0) + amt; F.heat.set(k, h); if (F.heat.size > 500) F.heat.clear();
    if (flammable(id)) { if (h >= 1) F.ignite(x, y, z); return; }
    if (TYPE[id] === LIQUID) { if (Math.random() < 0.5) this.vis('burst', [x + 0.5, y + 1, z + 0.5, [0.9, 0.9, 0.95], 4, 1.5, { glow: false, grav: -2, life: 1 }]); return; }
    const MELT = { [B.SAND]: [3, B.GLASS], [B.RED_SAND]: [3, B.GLASS], [B.ICE]: [2, B.WATER], [B.PACKED_ICE]: [3, B.WATER], [B.SNOW_BLOCK]: [2, B.WATER], [B.SNOW]: [1.5, B.DIRT], [B.GLASS]: [6, 0] };
    const m = MELT[id];
    if (m) { if (h >= m[0]) { c.setBlock(x, y, z, m[1]); F.heat.delete(k); this.vis('burst', [x + 0.5, y + 0.5, z + 0.5, m[1] === B.WATER ? [0.8, 0.9, 1] : [1, 0.6, 0.2], 10, 2.5, { grav: -1, life: 0.6 }]); } return; }
    const hard = BLOCKS[id].hardness; if (hard === Infinity || id === B.BEDROCK || hard === undefined) return;
    const thr = 4 + hard * 3;
    if (h >= thr) { c.setBlock(x, y, z, 0); F.heat.delete(k); this.vis('burst', [x + 0.5, y + 0.5, z + 0.5, [[1, 0.45, 0.05], [1, 0.85, 0.3]], 18, 4, { grav: 6, life: 0.8 }]); playTone(140, 0.12, 'sawtooth', 0.04); }
    else if (Math.random() < 0.6) this.vis('burst', [x + 0.5, y + 0.5, z + 0.5, [1, 0.25 + 0.5 * (1 - h / thr), 0.05], 3, 1.5, { grav: 3, life: 0.5 }]);
  }
  // Frost a spot: water freezes, grass and dirt get snowed over, fires go out, small plants shatter.
  frostBlock(x, y, z, spread = 0) {
    const c = this.ctx, w = c.world(), id = w.getBlock(x, y, z);
    this.fire.douse(x + 0.5, y + 0.5, z + 0.5, 1.6 + spread);
    const one = (x, y, z) => {
      const id = w.getBlock(x, y, z), up = w.getBlock(x, y + 1, z);
      if (id === B.WATER && up !== B.WATER) { c.setBlock(x, y, z, B.ICE); return; }
      if ((id === B.GRASS || id === B.DRY_GRASS || id === B.LUSH_GRASS || id === B.SWAMP_GRASS || id === B.DIRT) && (!up || TYPE[up] === PLANT)) { c.setBlock(x, y, z, B.SNOW); if (TYPE[up] === PLANT && up !== B.WEB) c.setBlock(x, y + 1, z, 0); return; }
      if (TYPE[id] === PLANT && id !== B.WEB) { c.setBlock(x, y, z, 0); this.vis('burst', [x + 0.5, y + 0.4, z + 0.5, [0.85, 0.95, 1], 6, 2, { glow: false, grav: 6, life: 0.6 }]); }
    };
    one(x, y, z);
    if (spread) for (const [a, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (Math.random() < 0.6) { for (let dy = 1; dy >= -1; dy--) { const t = w.getBlock(x + a, y + dy, z + d); if (t) { one(x + a, y + dy, z + d); break; } } }
  }

  // Held beams, drawn every frame from where they really start (eyes, chest or hand) to what you're aiming at.
  // First person: they start as a hairline just under your view so they run into the crosshair.
  beamFrame(dt) {
    const c = this.ctx;
    let n = 0;
    if (this.beamHeld) {
      const fp = !!(c.fp && c.fp()), cam = c.camPos ? c.camPos() : null;
      this.assisting = !!this.tgt;
      this.eachBeam(fp, (a, b, o) => { o.fp = fp; o.cam = cam; const hb = this.hbeams[n] || (this.hbeams[n] = new HeldBeam(c.scene)); hb.set(a, b, o); n++; });
      // Other players get the same beams (from your body, not your eyes' view) ~11 times a second and
      // smooth between updates, so they see exactly what you see in third person.
      this.hbNetT = (this.hbNetT || 0) - dt;
      if (this.hbNetT <= 0) {
        this.hbNetT = 0.09; let k = 0; const id = c.myId ? c.myId() : 'me', r = v => Math.round(v * 100) / 100;
        this.assisting = !!this.tgt;
        this.eachBeam(false, (a, b, o) => this.visNet('hb', [id, k++, r(a.x), r(a.y), r(a.z), r(b.x), r(b.y), r(b.z), ...o.color, o.w, o.r0 ?? 0, o.taper ?? 1, o.soft || 0, o.src || 0, o.hit ?? 0, o.halo ?? 6]));
      }
    }
    this.assisting = false;
    for (const hb of this.hbeams) hb.update(dt);
  }
  // Every beam currently held: beam(start, end, look). fp = drawn from your own eyes.
  eachBeam(fp, beam) {
    const c = this.ctx, p = c.player(), V = this.bv, e = V.e.copy(c.eye()), d = V.d.copy(c.dir());
    const right = V.r.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
    // Exactly where the crosshair ray lands (aim() gives block centres, which sit below the crosshair).
    const spot = max => { const a = this.aim(max); return V.b.copy(e).addScaledVector(d, Math.max(0.5, a.dist - 0.05)); };
    for (let i = 0; i < 4; i++) {
      if (!this.held[i]) continue;
      const name = this.kit.ab[i];
      if (name === 'heatVision') {
        const t = spot(60);
        for (const sd of [-1, 1]) {
          V.a.copy(e).addScaledVector(right, sd * (fp ? 0.04 : 0.1)).addScaledVector(d, fp ? 0.4 : 0.25); V.a.y += fp ? -0.05 : 0.02;
          beam(V.a, t, { w: 0.03 * this.hvPower(), r0: fp ? 0.001 : 0.012, taper: fp ? 5 : 0.5, color: [1, 0.12, 0.04], src: fp ? 0 : 0.22, hit: 0.55 });
        }
      } else if (name === 'freezeBreath') {
        // In first person the gale is all particles and screen frost (a cone around the camera just draws rings).
        if (fp) continue;
        V.a.copy(e).addScaledVector(d, 0.45); V.a.y -= 0.18;
        const a = this.aim(9);
        beam(V.a, spot(9), { w: 0.9 * Math.min(1, a.dist / 9) + 0.2, r0: 0.04, taper: 9, color: [0.6, 0.85, 1], soft: 0.85, hit: 1.4 });
      } else if (name === 'unibeam') {
        V.a.set(p.pos.x, p.pos.y + 1.25, p.pos.z).addScaledVector(d, 0.4);
        beam(V.a, spot(60), { w: fp ? 0.09 : 0.14, r0: fp ? 0.01 : 0.07, taper: fp ? 3 : 0.6, color: [0.6, 0.9, 1], src: fp ? 0 : 0.7, hit: 1.3, halo: 3.5 });
      } else if (A[name].beam) { this.animeBeam(name, fp, beam, spot);
      } else {
        const cfg = HAND_BEAMS[name];
        if (!cfg) continue;
        beam(fp ? c.handPos() : (c.handPosBody ? c.handPosBody() : c.handPos()), spot(cfg[2]), { w: cfg[1], r0: fp ? 0.008 : 0.025, taper: fp ? 1.6 : 0.3, color: cfg[0], src: fp ? 0.3 : 0.35, hit: 0.75 });
      }
    }
  }
  // What a held power looks like from your own eyes (main.js uses this for the first-person arm and screen glow).
  fpCast() {
    for (let i = 0; i < 4; i++) {
      if (!this.held[i]) continue;
      const n = this.kit.ab[i];
      if (n === 'heatVision') return { from: 'eyes', col: [1, 0.15, 0.05] };
      if (n === 'freezeBreath') return { from: 'eyes', col: [0.6, 0.85, 1] };
      if (n === 'unibeam') return { from: 'chest', col: [0.6, 0.9, 1] };
      if (n === 'freezeBeam') return { from: 'hand', col: [0.6, 0.9, 1] };
      if (n === 'lanternBeam') return { from: 'hand', col: [0.2, 1, 0.35] };
      if (n === 'waterJet') return { from: 'hand', col: [0.35, 0.65, 1] };
      if (n === 'kamehameha') return { from: 'hand', col: this.kameCol() };
      if (n === 'bracers' || n === 'shieldBlock' || n === 'absorb' || n === 'mysticShield') return { from: 'block', col: this.color };
    }
    return null;
  }
  heatVisionTick() {
    const c = this.ctx, a = this.aim(60), e = c.eye(), p = c.player();
    this.vis('burst', [a.point.x, a.point.y, a.point.z, [[1, 0.35, 0.05], [1, 0.9, 0.4], [1, 1, 1]], 9, 3.5, { grav: 5, life: 0.45 }]);
    if (Math.random() < 0.5) this.vis('burst', [a.point.x, a.point.y + 0.3, a.point.z, [0.25, 0.24, 0.23], 2, 0.8, { glow: false, grav: -1.5, life: 1.2 }]);
    const hp = this.hvPower();
    if (a.mob) { c.hitMob(a.mob, 2.2 * hp, 1.5 * hp, [e.x, e.y, e.z]); c.statusMob(a.mob, 'burn', 3); }
    // A molten line glows where the beam has swept.
    for (let i = 0; i < hp; i++) c.fx.emit({ x: a.point.x + rnd(0.15), y: a.point.y + 0.05, z: a.point.z + rnd(0.15), vx: 0, vy: 0.15, vz: 0, life: 2.2, color: Math.random() < 0.5 ? [1, 0.45, 0.08] : [1, 0.75, 0.25], grav: 0, drag: 3, glow: true });
    if (a.hit) {
      this.heatBlock(a.hit.x, a.hit.y, a.hit.z, 1);
      // The beam scorches the spot it sweeps over: things right next to it catch too.
      if (Math.random() < 0.25) { const nx = a.hit.x + a.hit.nx, ny = a.hit.y + a.hit.ny, nz = a.hit.z + a.hit.nz; const id = c.world().getBlock(nx, ny, nz); if (TYPE[id] === PLANT) this.fire.ignite(nx, ny, nz); }
    }
    if (Math.random() < 0.35) playTone(1700 + Math.random() * 600, 0.04, 'sawtooth', 0.025);
  }
  breathTick() {
    const c = this.ctx, e = c.eye(), d = c.dir(), w = c.world();
    // In first person the frost starts a little further out so it doesn't fill the screen.
    const mouth = e.clone().add(V3(0, -0.18, 0)).addScaledVector(d, c.fp && c.fp() ? 1.0 : 0.45);
    for (let i = 0; i < 7; i++) { const s = 11 + Math.random() * 8; c.fx.emit({ x: mouth.x, y: mouth.y, z: mouth.z, vx: d.x * s + rnd(3), vy: d.y * s + rnd(3), vz: d.z * s + rnd(3), life: 0.75, color: Math.random() < 0.4 ? [1, 1, 1] : [0.75, 0.9, 1], grav: 0.5, drag: 1.6, glow: true }); }
    // Frost flakes (solid) start further out in first person so they don't splat over the view.
    const fl = c.fp && c.fp() ? mouth.clone().addScaledVector(d, 1.5) : mouth;
    for (let i = 0; i < 3; i++) { const s = 6 + Math.random() * 5; c.fx.emit({ x: fl.x, y: fl.y, z: fl.z, vx: d.x * s + rnd(2), vy: d.y * s + rnd(2), vz: d.z * s + rnd(2), life: 1.1, color: [0.88, 0.94, 1], grav: 1.5, drag: 1.2, glow: fl !== mouth }); }
    this.visQ.push(['burst', e.x + d.x * 3, e.y + d.y * 3, e.z + d.z * 3, [[0.85, 0.95, 1], [1, 1, 1]], 8, 4, { grav: 0, life: 0.6 }]);
    this.cone(11, 0.42, m => { c.statusMob(m, 'freeze', 4); c.hitMob(m, 1.3, 3.5, [e.x, e.y, e.z]); this.frostLock(m, 0.08); });
    // Frost everything the gale touches: a spread of rays through the cone.
    const up = V3(0, 1, 0), side = V3().crossVectors(d, up).normalize(), vup = V3().crossVectors(side, d).normalize();
    for (let i = 0; i < 4; i++) {
      const r = d.clone().addScaledVector(side, rnd(0.6)).addScaledVector(vup, rnd(0.6)).normalize();
      const hit = w.raycast(e, r, 12, true);
      if (hit) { this.frostBlock(hit.x, hit.y, hit.z, 1); this.vis('burst', [hit.x + 0.5, hit.y + 1, hit.z + 0.5, [0.9, 0.97, 1], 3, 1.2, { glow: false, grav: 1, life: 0.8 }]); }
    }
    if (Math.random() < 0.35) playTone(260 + Math.random() * 120, 0.12, 'sine', 0.025);
  }
  uniTick() {
    const c = this.ctx, p = c.player(), d = c.dir(), o = p.pos.clone().add(V3(0, 1.25, 0)).addScaledVector(d, 0.4);
    const hit = c.world().raycast(o, d, 60); const mh = c.mobRay(o, d, 60);
    const end = mh && (!hit || mh.dist < hit.t) ? o.clone().addScaledVector(d, mh.dist) : hit ? V3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5) : o.clone().addScaledVector(d, 60);
    this.vis('burst', [end.x, end.y, end.z, [[0.7, 0.95, 1], [1, 1, 1]], 10, 5, { grav: 1, life: 0.3 }]);
    c.shake(0.08);
    if (mh && (!hit || mh.dist < hit.t)) c.hitMob(mh.mob, 4.5, 9, [o.x, o.y, o.z]);
    else if (hit) { breakSphere(c, end.x, end.y, end.z, 1.6); if (Math.random() < 0.3) this.fire.igniteArea(end.x, end.y, end.z, 2.2, 0.35); }
    if (Math.random() < 0.4) playTone(180 + Math.random() * 40, 0.1, 'sawtooth', 0.04);
  }
  freezeBeamTick() {
    const c = this.ctx, o = c.handPos(), d = c.dir(), w = c.world();
    const hit = w.raycast(c.eye(), d, 30, true); const mh = c.mobRay(c.eye(), d, 30);
    const end = mh && (!hit || mh.dist < hit.t) ? c.eye().addScaledVector(d, mh.dist) : hit ? V3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5) : c.eye().addScaledVector(d, 30);
    this.vis('burst', [end.x, end.y, end.z, [0.85, 0.95, 1], 4, 3, { grav: 4, life: 0.5 }]);
    if (Math.random() < 0.5) playTone(1800 + Math.random() * 600, 0.05, 'sine', 0.03);
    if (mh && (!hit || mh.dist < hit.t)) { c.statusMob(mh.mob, 'freeze', 5); c.hitMob(mh.mob, 1.5, 0.5, [o.x, o.y, o.z]); return; }
    if (!hit) return;
    this.frostBlock(hit.x, hit.y, hit.z, 1);
    if (hit.id === B.WATER) { for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (w.getBlock(hit.x + dx, hit.y, hit.z + dz) === B.WATER && w.getBlock(hit.x + dx, hit.y + 1, hit.z + dz) !== B.WATER) c.setBlock(hit.x + dx, hit.y, hit.z + dz, B.ICE); }
    else { const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz, cur = w.getBlock(x, y, z); if ((cur === 0 || cur === B.WATER || TYPE[cur] === PLANT) && !boxHitsPlayer(c.player(), x, y, z)) c.setBlock(x, y, z, B.ICE); }
  }
  simpleBeam(col, w, dmg, max) {
    const c = this.ctx, o = c.handPos(), a = this.aim(max);
    if (a.hit && Math.random() < 0.3) breakSphere(c, a.point.x, a.point.y, a.point.z, 0.8, id => IS_LEAVES(id) || TYPE[id] === PLANT || id === B.GLASS);
    this.vis('burst', [a.point.x, a.point.y, a.point.z, col, 5, 3, { grav: 0, life: 0.3 }]);
    if (a.mob) c.hitMob(a.mob, dmg * 6, 5, [o.x, o.y, o.z]);
    if (Math.random() < 0.4) playTone(400 + Math.random() * 60, 0.08, 'sine', 0.04);
  }
  waterJetTick() {
    const c = this.ctx, o = c.handPos(), d = c.dir();
    for (let i = 0; i < 4; i++) { const s = 18 + Math.random() * 6; c.fx.emit({ x: o.x, y: o.y, z: o.z, vx: d.x * s + rnd(1), vy: d.y * s + rnd(1), vz: d.z * s + rnd(1), life: 0.8, color: [0.4, 0.75, 1], grav: 9, drag: 0.5, glow: false }); }
    const a = this.aim(18);
    this.vis('burst', [a.point.x, a.point.y, a.point.z, [[0.5, 0.8, 1], [0.9, 0.97, 1]], 8, 4, { glow: false, grav: 9, life: 0.6 }]);
    this.fire.douse(a.point.x, a.point.y, a.point.z, 2.5);
    if (a.hit) { const h = a.hit, w = c.world(), up = w.getBlock(h.x, h.y + 1, h.z); if (TYPE[up] === PLANT && up !== B.WEB && Math.random() < 0.3) c.setBlock(h.x, h.y + 1, h.z, 0); }
    if (a.mob) c.hitMob(a.mob, 2.2, 11, [o.x, o.y, o.z]);
    if (Math.random() < 0.3) playSound('sand', 'hit');
  }

  lasso() { const c = this.ctx; this.shoot('rope', { speed: 38, dmg: 4, knock: 0, status: 'stun', statusT: 3.5, col: [1, 0.85, 0.3], pull: () => c.player().pos.clone(), life: 1 }); playTone(900, 0.15, 'triangle', 0.05); }
  groundStrike() {
    const c = this.ctx, p = c.player();
    if (!p.onGround) { p.vel.set(p.vel.x * 0.3, -45, p.vel.z * 0.3); p.flying = false; this.leaping = true; this.leapKind = 'amazon'; p.ballistic = true; p.keepBallistic = true; return; }
    this.leapKind = 'amazon'; this.land();
  }
  repulsor() { this.shoot('repulse', { speed: 45, dmg: 5, knock: 10, blocks: 1.1, blockFilter: id => SOFT(id) || CRACK(id), col: [0.7, 0.95, 1], o: this.ctx.handPos() }); playTone(1100, 0.12, 'sine', 0.06); playTone(500, 0.15, 'triangle', 0.05); }
  missiles() {
    const c = this.ctx, p = c.player(), targets = c.mobsNear(p.pos.x, p.pos.y, p.pos.z, 40).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos));
    for (let i = 0; i < 8; i++) c.fx.after(i * 0.07, () => {
      const o = p.pos.clone().add(V3(rnd(0.5), 1.6, rnd(0.5))), d = c.dir().add(V3(rnd(0.5), 0.6, rnd(0.5))).normalize();
      this.shoot('missile', { o, d, speed: 22, dmg: 4, knock: 8, explode: true, aoe: 2, blocks: 1.3, ignite: 1.2, homing: true, target: targets[i % Math.max(1, targets.length)] || null, life: 4 });
      playTone(700 - i * 30, 0.08, 'sawtooth', 0.04);
    });
  }
  megaLeap() {
    const p = this.ctx.player(); if (!p.onGround && !p.inWater) return false;
    const q = p.pos;
    this.leap(30, 30); this.leapKind = 'hulk';
    this.vis('ring', [q.x, q.y + 0.1, q.z, [0.9, 0.85, 0.7], 5, 0.5]); this.vis('burst', [q.x, q.y + 0.1, q.z, [[0.6, 0.5, 0.4], [0.45, 0.4, 0.35]], 40, 7, { glow: false, grav: 12, life: 1 }]);
    breakSphere(this.ctx, q.x, q.y - 1, q.z, 1.2, id => !OPQ_SAFE.has(id));
    this.ctx.shake(0.6); this.ctx.fovKick(12); playTone(70, 0.5, 'sawtooth', 0.18);
  }
  thunderclap() {
    const c = this.ctx, p = c.player(), d = c.dir(), q = p.pos.clone().add(V3(0, 1.3, 0)).addScaledVector(d, 1.2);
    this.vis('shell', [q.x, q.y, q.z, [1, 1, 1], 4, 0.3, 0.5]);
    this.vis('boom', [q.x, q.y, q.z, d.x, d.y, d.z]);
    for (let k = 2; k <= 12; k += 2) { const x = q.x + d.x * k, y = q.y + d.y * k, z = q.z + d.z * k; c.fx.after(k * 0.02, () => this.vis('ring', [x, y, z, [1, 1, 1], 1 + k * 0.3, 0.3])); breakSphere(c, x, y, z, 1.3, SOFT); this.fire.douse(x, y, z, 2.5); }
    this.cone(14, 0.6, (m, l) => { c.hitMob(m, 8 - l * 0.3, 24, [p.pos.x, p.pos.y, p.pos.z]); c.statusMob(m, 'stun', 2); });
    c.shake(0.9); c.fovKick(8); playTone(45, 0.8, 'sawtooth', 0.25); playTone(120, 0.3, 'square', 0.12); this.castT = 0.4;
  }
  boulder() {
    const c = this.ctx, p = c.player(), w = c.world();
    // Rip a chunk out of the ground at your feet.
    const bx = Math.floor(p.pos.x + c.dir().x * 1.5), bz = Math.floor(p.pos.z + c.dir().z * 1.5), by = Math.floor(p.pos.y) - 1;
    if (w.getBlock(bx, by, bz) && w.getBlock(bx, by, bz) !== B.BEDROCK) c.setBlock(bx, by, bz, 0);
    this.vis('burst', [bx + 0.5, by + 1, bz + 0.5, [[0.55, 0.5, 0.45], [0.4, 0.35, 0.3]], 20, 4, { glow: false, grav: 10 }]);
    this.shoot('rock', { o: p.pos.clone().add(V3(0, 2.4, 0)), speed: 30, grav: 14, dmg: 10, knock: 14, aoe: 3, blocks: 2.2, life: 5, d: c.dir().add(V3(0, 0.15, 0)) });
    c.shake(0.3); playTone(80, 0.3, 'sawtooth', 0.12);
  }
  pounce() { const p = this.ctx.player(); if (!p.onGround && !p.onWall) return false; this.leap(20, 10); this.leapKind = 'pounce'; playTone(220, 0.15, 'sawtooth', 0.06); }
  kineticBurst() {
    const c = this.ctx, q = c.player().pos, k = 0.4 + this.kinetic;
    this.vis('shell', [q.x, q.y + 1, q.z, [0.7, 0.4, 1], 6 * k, 0.45, 0.5]); this.vis('ring', [q.x, q.y + 0.1, q.z, [0.7, 0.4, 1], 8 * k, 0.5]);
    this.vis('burst', [q.x, q.y + 1, q.z, [[0.7, 0.4, 1], [1, 1, 1]], 60, 8 * k, { grav: 0, life: 0.5 }]);
    this.aoe(q.x, q.y + 1, q.z, 7 * k, 5 + 8 * this.kinetic, 18 * k, 'stun', 1.5);
    breakSphere(c, q.x, q.y + 1, q.z, 2.6 * k, id => SOFT(id) || (k > 0.9 && CRACK(id)));
    c.shake(0.5 * k); playTone(90, 0.6, 'sawtooth', 0.15); playTone(400, 0.3, 'sine', 0.08);
    this.kinetic = 0;
  }
  clawCombo() {
    const c = this.ctx, p = c.player(), col = this.id === 'claws' ? [0.9, 0.9, 1] : [0.7, 0.4, 1];
    for (let i = 0; i < 3; i++) c.fx.after(i * 0.12, () => {
      const e = c.eye(), d = c.dir(), right = V3(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), s = i % 2 ? 1 : -1;
      const a = e.clone().addScaledVector(d, 1.2).addScaledVector(right, s * 0.8).add(V3(0, 0.5, 0)), b = e.clone().addScaledVector(d, 1.6).addScaledVector(right, -s * 0.8).add(V3(0, -0.5, 0));
      for (let j = 0; j < 3; j++) this.vis('beam', [a.x, a.y + j * 0.12, a.z, b.x, b.y + j * 0.12, b.z, col, 0.03, 0.12]);
      this.cone(3.5, 0.8, m => c.hitMob(m, this.isOn('berserker') ? 6 : 4, 4, [p.pos.x, p.pos.y, p.pos.z]));
      breakSphere(c, e.x + d.x * 1.8, e.y + d.y * 1.8, e.z + d.z * 1.8, 1.3, SOFT);
      playTone(1500 - i * 200, 0.05, 'sawtooth', 0.05); playSound('cloth', 'hit');
    });
    this.castT = 0.4;
  }
  clawSlash() { this.clawCombo(); }
  clawSpin() {
    const c = this.ctx, q = c.player().pos;
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; this.vis('beam', [q.x, q.y + 1, q.z, q.x + Math.cos(a) * 3, q.y + 1, q.z + Math.sin(a) * 3, [0.9, 0.9, 1], 0.03, 0.2]); }
    this.vis('ring', [q.x, q.y + 1, q.z, [0.9, 0.9, 1], 4, 0.3]);
    this.aoe(q.x, q.y + 1, q.z, 4, 7, 10, 'stun', 1); breakSphere(c, q.x, q.y + 1, q.z, 3.2, SOFT); playTone(900, 0.2, 'sawtooth', 0.08);
  }
  shieldThrow() {
    const c = this.ctx;
    this.shoot('shield', { speed: 34, dmg: 6, knock: 10, status: 'stun', statusT: 1.5, bounces: 3, blocks: 1, blockFilter: SOFT, boomerang: () => c.handPos(), col: [0.9, 0.9, 1], life: 1.2 });
    playTone(600, 0.1, 'triangle', 0.06);
  }
  charge() { const c = this.ctx, d = c.dir(); this.dashDir = V3(d.x, 0, d.z).normalize(); this.dashT = 0.45; this.dashHit = new Set(); c.fovKick(10); playTone(150, 0.3, 'sawtooth', 0.08); this.castT = 0.45; }
  shieldSlam() {
    const c = this.ctx, p = c.player();
    if (!p.onGround) { p.vel.set(p.vel.x * 0.3, -40, p.vel.z * 0.3); this.leaping = true; this.leapKind = 'captain'; p.ballistic = true; p.keepBallistic = true; return; }
    this.leapKind = 'captain'; this.land();
    const q = p.pos; for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; this.vis('beam', [q.x, q.y + 0.2, q.z, q.x + Math.cos(a) * 5, q.y + 0.2, q.z + Math.sin(a) * 5, [1, 1, 1], 0.06, 0.4]); }
  }
  hammerThrow() {
    const c = this.ctx;
    this.shoot('hammer', { speed: 36, dmg: 8, knock: 14, status: 'stun', statusT: 1, blocks: 1.4, blockFilter: id => SOFT(id) || CRACK(id), onBlock: (h, pr) => { const P = pr.pos; this.vis('bolt', [P.x + rnd(2), P.y + 14, P.z + rnd(2), P.x, P.y, P.z, this.color, 0.25, 0.6, 1, 0.1]); c.shake(0.3); if (Math.random() < 0.5) this.fire.igniteArea(P.x, P.y, P.z, 1.6, 0.5); }, boomerang: () => c.handPos(), life: 1.1 });
    playTone(200, 0.2, 'sawtooth', 0.08);
  }
  lightning() {
    const c = this.ctx, a = this.aim(70);
    let t = a.point.clone(); if (a.hit) t.set(a.hit.x + 0.5, a.hit.y + 1, a.hit.z + 0.5);
    this.vis('strike', [t.x, t.y, t.z, this.color]); c.shake(0.5);
    if (a.hit) breakSphere(c, a.hit.x + 0.5, a.hit.y + 0.5, a.hit.z + 0.5, 1.1, id => id !== B.SAND);
    if (a.hit && (a.hit.id === B.SAND || a.hit.id === B.RED_SAND)) c.setBlock(a.hit.x, a.hit.y, a.hit.z, B.GLASS);
    this.fire.igniteArea(t.x, t.y, t.z, 2.2, 0.5);
    this.aoe(t.x, t.y, t.z, 3.5, 9, 7, 'stun', 1.5);
    this.castT = 0.5;
  }
  godBlast() {
    // Raise the hammer: lightning strikes you, then a storm beam tears forward.
    const c = this.ctx, p = c.player(), q = p.pos;
    this.vis('strike', [q.x, q.y + 2.2, q.z, this.color]); c.shake(0.6); this.castT = 1.4; this.godT = 1.2; this.godFired = false;
    playTone(40, 1.2, 'sawtooth', 0.2);
  }
  godTick(dt) {
    const c = this.ctx, p = c.player(); this.godT -= dt; this.castT = Math.max(this.castT, 0.2);
    const q = p.pos; if (Math.random() < 0.6) this.vis('bolt', [q.x + rnd(0.8), q.y + 2.6, q.z + rnd(0.8), q.x + rnd(0.6), q.y + 0.5, q.z + rnd(0.6), this.color, 0.1, 0.4, 0, 0.05]);
    if (this.godT < 0.6 && !this.godFired) {
      this.godFired = true;
      const e = c.eye(), d = c.dir(), end = e.clone().addScaledVector(d, 45);
      for (let i = 0; i < 4; i++) this.vis('bolt', [e.x, e.y, e.z, end.x + rnd(1.5), end.y + rnd(1.5), end.z + rnd(1.5), i ? this.color : [1, 1, 1], 0.5, 1.4, 2, i ? 0.18 : 0.08]);
      this.vis('beam', [e.x, e.y - 0.2, e.z, end.x, end.y, end.z, this.color, 0.4, 0.4]);
      for (let k = 4; k <= 45; k += 3) { const x = e.x + d.x * k, y = e.y + d.y * k, z = e.z + d.z * k; this.aoe(x, y, z, 2.5, 14, 12, 'stun', 2); if (k % 9 === 1) this.vis('burst', [x, y, z, [this.color, [1, 1, 1]], 20, 5, { grav: 0, life: 0.4 }]); breakSphere(c, x, y, z, 1.2, id => id !== B.STONE || Math.random() < 0.3); if (k % 6 === 4) this.fire.igniteArea(x, y, z, 2, 0.4); }
      c.fx.flash = 1; c.shake(1.2); c.fovKick(14); playTone(35, 1.2, 'sawtooth', 0.3);
    }
  }
  windGust() {
    const c = this.ctx, e = c.eye(), d = c.dir();
    for (let i = 0; i < 40; i++) { const s = 18 + Math.random() * 10; c.fx.emit({ x: e.x + rnd(0.8), y: e.y + rnd(0.8), z: e.z + rnd(0.8), vx: d.x * s + rnd(3), vy: d.y * s + rnd(3), vz: d.z * s + rnd(3), life: 0.6, color: [0.85, 0.9, 1], grav: 0, drag: 1, glow: false }); }
    this.visQ.push(['burst', e.x + d.x * 4, e.y, e.z + d.z * 4, [0.85, 0.9, 1], 30, 10, { glow: false, grav: 0, life: 0.5 }]);
    this.cone(16, 0.6, m => { c.hitMob(m, 5, 26, [e.x, e.y - 1, e.z]); });
    for (let k = 2; k < 14; k += 2) { breakSphere(c, e.x + d.x * k, e.y + d.y * k, e.z + d.z * k, 1.3, id => (TYPE[id] === PLANT && id !== B.WEB) || IS_LEAVES(id)); this.fire.douse(e.x + d.x * k, e.y + d.y * k, e.z + d.z * k, 2.5); }
    playSound('sand', 'dig'); playTone(200, 0.4, 'sine', 0.06);
  }
  fireball() {
    this.shoot('fire', { speed: 28, grav: 2, dmg: 7, knock: 8, explode: true, aoe: 3.5, blocks: 2.2, ignite: 3, status: 'burn', statusT: 4, col: [1, 0.5, 0.12] });
    playTone(220, 0.25, 'sawtooth', 0.08);
  }
  hellfire() { this.shoot('skull', { speed: 30, grav: 1, dmg: 7, knock: 8, explode: true, aoe: 3, blocks: 1.6, ignite: 2.6, status: 'burn', statusT: 5, col: [1, 0.4, 0.05] }); playTone(160, 0.3, 'sawtooth', 0.1); }
  flameNova() {
    const c = this.ctx, q = c.player().pos;
    this.vis('ring', [q.x, q.y + 0.3, q.z, [1, 0.5, 0.1], 8, 0.6]); this.vis('ring', [q.x, q.y + 1, q.z, [1, 0.85, 0.3], 6, 0.45]);
    this.vis('burst', [q.x, q.y + 1, q.z, [[1, 0.9, 0.4], [1, 0.45, 0.08], [1, 0.2, 0]], 120, 10, { grav: -1, drag: 2.5, life: 0.7 }]);
    this.vis('shell', [q.x, q.y + 1, q.z, [1, 0.5, 0.1], 7, 0.45, 0.4]);
    this.aoe(q.x, q.y + 1, q.z, 7, 8, 12, 'burn', 5);
    this.fire.igniteArea(q.x, q.y + 0.5, q.z, 6, 0.45);
    c.shake(0.5); playTone(90, 0.6, 'sawtooth', 0.18);
  }
  supernova() {
    const c = this.ctx, q = c.player().pos.clone();
    this.castT = 1.2; c.overlay('flashwhite'); playTone(200, 1.0, 'sine', 0.1);
    for (let i = 0; i < 8; i++) c.fx.after(i * 0.1, () => this.vis('shell', [q.x, q.y + 1, q.z, [1, 0.9, 0.5], 1 + i * 0.3, 0.2, 0.5]));
    c.fx.after(0.9, () => {
      this.vis('shell', [q.x, q.y + 1, q.z, [1, 0.6, 0.15], 18, 0.9, 0.6]); this.vis('shell', [q.x, q.y + 1, q.z, [1, 1, 0.9], 10, 0.5, 0.7]);
      this.vis('explode', [q.x, q.y + 1, q.z, [1, 0.5, 0.1]]); this.vis('ring', [q.x, q.y + 0.3, q.z, [1, 0.7, 0.2], 20, 1]);
      breakSphere(c, q.x, q.y + 1, q.z, 4.5); this.aoe(q.x, q.y + 1, q.z, 14, 22, 26, 'burn', 6); this.fire.igniteArea(q.x, q.y + 1, q.z, 10, 0.4);
      c.fx.flash = 1; c.shake(1.5); c.fovKick(16); playTone(30, 1.5, 'sawtooth', 0.3); playTone(60, 1, 'square', 0.15);
    });
  }
  chainWhip() {
    const c = this.ctx, p = c.player(), e = c.eye(), d = c.dir(), right = V3(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
    let prev = c.handPos();
    for (let i = 1; i <= 10; i++) { const t = i / 10, sw = Math.sin(t * Math.PI) * 3.5; const pt = e.clone().addScaledVector(d, t * 9).addScaledVector(right, sw - 1.5).add(V3(0, -0.3, 0)); this.vis('beam', [prev.x, prev.y, prev.z, pt.x, pt.y, pt.z, [1, 0.5, 0.08], 0.06, 0.25]); if (i % 2 === 0) { this.vis('burst', [pt.x, pt.y, pt.z, [[1, 0.8, 0.3], [1, 0.4, 0.05]], 5, 2, { grav: -2, life: 0.4 }]); this.fire.igniteArea(pt.x, pt.y - 0.5, pt.z, 1.2, 0.35); } prev = pt; }
    this.cone(9.5, 0.65, m => { c.hitMob(m, 6, 10, [p.pos.x, p.pos.y, p.pos.z]); c.statusMob(m, 'burn', 4); });
    playTone(300, 0.12, 'sawtooth', 0.08); playSound('stone', 'hit'); this.castT = 0.35;
  }
  penance() {
    const c = this.ctx, a = this.aim(25);
    if (!a.mob) { c.toast('Look straight at a target'); return false; }
    const e = c.eye(), t = V3(a.mob.pos.x, a.mob.pos.y + a.mob.h * 0.7, a.mob.pos.z);
    for (let i = 0; i < 3; i++) c.fx.after(i * 0.25, () => { this.vis('beam', [e.x, e.y, e.z, t.x, t.y, t.z, [1, 0.45, 0.05], 0.14, 0.3]); this.vis('burst', [t.x, t.y, t.z, [[1, 0.6, 0.1], [0.3, 0.3, 0.3]], 20, 3, { grav: -2, life: 0.6 }]); c.hitMob(a.mob, 9, 0, [e.x, e.y, e.z]); });
    c.statusMob(a.mob, 'stun', 4); c.statusMob(a.mob, 'burn', 6); c.overlay('flashred');
    c.fx.after(0.5, () => this.fire.igniteArea(a.mob.pos.x, a.mob.pos.y, a.mob.pos.z, 1.8, 0.7));
    playTone(50, 1.2, 'sawtooth', 0.15); playTone(66, 1.2, 'sawtooth', 0.1); c.toast('Look into my eyes...'); this.castT = 0.8;
  }
  iceTick(dt) {
    const c = this.ctx, p = c.player(), inp = this.input || {};
    if (this.iceLevel === null) this.iceLevel = Math.floor(p.pos.y) - 1;
    if (inp.jump) this.iceLevel += dt * 5; else if (inp.sneak) this.iceLevel -= dt * 5;
    const L = Math.floor(this.iceLevel), w = c.world(), d = c.dir();
    for (const k of [0, 1, 2]) { const x = Math.floor(p.pos.x + d.x * k), z = Math.floor(p.pos.z + d.z * k), cur = w.getBlock(x, L, z); if (cur === 0 || cur === B.WATER || TYPE[cur] === PLANT) { c.setBlock(x, L, z, B.ICE); if (Math.random() < 0.5) this.vis('burst', [x + 0.5, L + 1, z + 0.5, [0.85, 0.95, 1], 4, 2, { grav: 3, life: 0.4 }]); } }
    if (p.pos.y < L + 1 && !p.collides(w, p.pos.x, L + 1, p.pos.z)) { p.pos.y = L + 1; if (p.vel.y < 0) p.vel.y = 0; }
  }
  iceWall() {
    const c = this.ctx, p = c.player(), w = c.world(), d = c.dir(), hx = d.x, hz = d.z, l = Math.hypot(hx, hz) || 1;
    const cx = p.pos.x + hx / l * 4, cz = p.pos.z + hz / l * 4, rx = -hz / l, rz = hx / l;
    for (let s = -3; s <= 3; s++) for (let y = 0; y < 4; y++) { const x = Math.floor(cx + rx * s), z = Math.floor(cz + rz * s), by = Math.floor(p.pos.y) + y; const cur = w.getBlock(x, by, z); if ((cur === 0 || cur === B.WATER || TYPE[cur] === PLANT) && !boxHitsPlayer(p, x, by, z)) c.fx.after(y * 0.06 + Math.abs(s) * 0.03, () => { c.setBlock(x, by, z, B.PACKED_ICE); this.vis('burst', [x + 0.5, by + 0.5, z + 0.5, [0.85, 0.95, 1], 5, 2, { grav: 2, life: 0.4 }]); }); }
    // Anything standing where the wall bursts up is flung back and frozen in place.
    for (let s = -3; s <= 3; s += 2) this.aoe(cx + rx * s, p.pos.y + 1, cz + rz * s, 1.8, 6, 9, 'freeze', 3);
    playTone(1600, 0.3, 'sine', 0.06); playSound('glass', 'place');
  }
  frostNova() {
    const c = this.ctx, q = c.player().pos, w = c.world();
    this.vis('ring', [q.x, q.y + 0.2, q.z, [0.7, 0.95, 1], 9, 0.7]); this.vis('shell', [q.x, q.y + 1, q.z, [0.7, 0.95, 1], 8, 0.5, 0.35]);
    this.vis('burst', [q.x, q.y + 1, q.z, [[0.85, 0.95, 1], [1, 1, 1]], 90, 9, { grav: 2, drag: 2, life: 0.9 }]);
    this.aoe(q.x, q.y + 1, q.z, 9, 8, 8, 'freeze', 6);
    for (let dx = -7; dx <= 7; dx++) for (let dz = -7; dz <= 7; dz++) { if (dx * dx + dz * dz > 49) continue; for (let dy = 2; dy >= -3; dy--) { const x = Math.floor(q.x) + dx, y = Math.floor(q.y) + dy, z = Math.floor(q.z) + dz, id = w.getBlock(x, y, z); if (id === B.WATER && w.getBlock(x, y + 1, z) !== B.WATER) { c.setBlock(x, y, z, B.ICE); break; } if (id && SOLIDISH(id)) { if (Math.random() < 0.7) this.frostBlock(x, y, z); break; } } }
    this.fire.douse(q.x, q.y + 1, q.z, 10);
    c.shake(0.4); playTone(1200, 0.6, 'sine', 0.08); playTone(600, 0.8, 'triangle', 0.06);
  }
  blink() {
    const c = this.ctx, p = c.player(), o = c.eye(), d = c.dir();
    const hit = c.world().raycast(o, d, 40);
    let tx, ty, tz;
    if (hit) { tx = hit.x + 0.5 + hit.nx * 0.8; ty = hit.y + (hit.ny > 0 ? 1 : 0) + Math.min(0, hit.ny); tz = hit.z + 0.5 + hit.nz * 0.8; if (hit.ny === 0) ty = hit.y; }
    else { tx = o.x + d.x * 40; ty = o.y + d.y * 40 - 1.6; tz = o.z + d.z * 40; }
    for (let k = 0; k < 4 && p.collides(c.world(), tx, ty, tz); k++) ty += 1;
    this.teleport(V3(tx, ty, tz));
  }
  teleport(to) {
    const c = this.ctx, p = c.player(), from = p.pos.clone();
    this.vis('smoke', [from.x, from.y + 1, from.z, 1]); this.vis('smoke', [to.x, to.y + 1, to.z, 1]);
    this.vis('burst', [from.x, from.y + 1, from.z, [this.color, [0.15, 0.05, 0.2]], 30, 4, { grav: 0, drag: 4, life: 0.6 }]);
    if (this.hero === 'teleporter') { this.vis('word', [from.x, from.y + 2, from.z, 'BAMF!', [0.6, 0.4, 1], 1.1]); this.vis('puffs', [from.x, from.y + 1, from.z, [[0.1, 0.06, 0.16], [0.25, 0.12, 0.4], [0.5, 0.45, 0.2]], 14, 1.6, { size: 1.1, life: 1.8 }]); this.vis('puffs', [to.x, to.y + 1, to.z, [[0.1, 0.06, 0.16], [0.25, 0.12, 0.4]], 8, 1.4, { size: 0.9, life: 1.3 }]); }
    c.ghost(); p.pos.copy(to); p.vel.set(0, 0, 0); p.maxFallY = null;
    playTone(1200, 0.12, 'sine', 0.1); playTone(300, 0.25, 'triangle', 0.08);
  }
  blinkStrike() {
    const c = this.ctx, p = c.player(), a = this.aim(25);
    let m = a.mob; if (!m) { const near = c.mobsNear(p.pos.x, p.pos.y, p.pos.z, 20); m = near.find(n => { const to = n.pos.clone().sub(p.pos).normalize(); return to.dot(c.dir()) > 0.7; }); }
    if (!m) { c.toast('No target in sight'); return false; }
    const behind = m.pos.clone().sub(p.pos); behind.y = 0; behind.normalize();
    const to = m.pos.clone().addScaledVector(behind, m.w / 2 + 1); to.y = m.pos.y;
    for (let k = 0; k < 3 && p.collides(c.world(), to.x, to.y, to.z); k++) to.y += 1;
    this.teleport(to); p.yaw = Math.atan2(-(m.pos.x - to.x), -(m.pos.z - to.z));
    c.fx.after(0.08, () => { c.hitMob(m, 8, 8, [to.x, to.y, to.z]); c.statusMob(m, 'stun', 1.5); this.vis('burst', [m.pos.x, m.pos.y + m.h / 2, m.pos.z, [1, 1, 1], 16, 4, { life: 0.3 }]); playSound('stone', 'hit'); });
  }
  smokeBomb() {
    const c = this.ctx, q = c.player().pos;
    this.vis('smoke', [q.x, q.y + 1, q.z, 2.5]);
    this.aoe(q.x, q.y + 1, q.z, 6, 1, 3, 'stun', 3); this.fire.douse(q.x, q.y + 1, q.z, 4);
    c.overlay('smoke'); playTone(180, 0.4, 'triangle', 0.1); playSound('sand', 'dig');
  }
  batarang() {
    const c = this.ctx;
    this.shoot('bat', { speed: 34, dmg: 5, knock: 4, bounces: 2, status: 'stun', statusT: 2, blocks: 0.8, blockFilter: SOFT, boomerang: () => c.handPos(), col: [0.2, 0.2, 0.25], life: 1 });
    playTone(1000, 0.08, 'triangle', 0.05);
  }
  photon() { this.shoot('photon', { speed: 48, dmg: 6, knock: 10, aoe: 1.8, blocks: 1.4, ignite: 1.3, col: [1, 0.8, 0.3] }); this.vis('ring', [...this.ctx.handPos().toArray(), [1, 0.8, 0.3], 0.8, 0.2]); playTone(800, 0.15, 'sawtooth', 0.06); }
  // ---------- Hero-only powers ----------
  // Storm: lightning out of her hands that forks from foe to foe, each jump a little weaker, white-violet.
  chainLightning() {
    const c = this.ctx, p = c.player(), h = c.handPos(), a = this.aim(40), col = [0.82, 0.78, 1];
    let m = a.mob || this.tgt; if (!m) { const d = c.dir(); m = c.mobsNear(p.pos.x, p.pos.y, p.pos.z, 22).filter(n => n.pos.clone().sub(p.pos).normalize().dot(d) > 0.75).sort((x, y) => x.pos.distanceTo(p.pos) - y.pos.distanceTo(p.pos))[0]; }
    this.castT = 0.45; playTone(1400, 0.1, 'sawtooth', 0.05);
    if (!m) { // nothing to jump to: the bolt grounds where you aim
      this.vis('bolt', [h.x, h.y, h.z, a.point.x, a.point.y, a.point.z, col, 0.3, 0.8, 2, 0.08]); this.vis('burst', [a.point.x, a.point.y, a.point.z, [col, [1, 1, 1]], 24, 5, { grav: 2, life: 0.4 }]);
      if (a.hit) this.fire.igniteArea(a.point.x, a.point.y, a.point.z, 1.2, 0.5); playTone(70, 0.4, 'sawtooth', 0.15); return;
    }
    const hit = new Set(); let from = h, cur = m;
    for (let i = 0; i < 5 && cur; i++) {
      const to = V3(cur.pos.x, cur.pos.y + (cur.h || 1.6) * 0.6, cur.pos.z), f = from.clone(), tgt = cur, dmg = 9 - i * 1.4;
      c.fx.after(i * 0.08, () => {
        this.vis('bolt', [f.x, f.y, f.z, to.x, to.y, to.z, col, 0.3, 0.9, 1, 0.09]); this.vis('bolt', [f.x, f.y, f.z, to.x, to.y, to.z, [1, 1, 1], 0.2, 0.5, 0, 0.035]);
        this.vis('burst', [to.x, to.y, to.z, [col, [1, 1, 1]], 18, 4, { grav: 0, life: 0.35 }]);
        if (!(tgt.deadT >= 0)) { c.hitMob(tgt, dmg, 6, [f.x, f.y, f.z]); c.statusMob(tgt, 'stun', 1); }
        playTone(1800 - i * 200, 0.06, 'sawtooth', 0.05);
      });
      hit.add(cur); from = to;
      cur = c.mobsNear(cur.pos.x, cur.pos.y, cur.pos.z, 9).filter(n => !hit.has(n) && !(n.deadT >= 0) && !(n.info && n.info.npc)).sort((x, y) => x.pos.distanceTo(to) - y.pos.distanceTo(to))[0];
    }
    c.shake(0.25);
  }
  // Wonder Woman: the sword. Two sweeping golden cuts, then a rising third that launches the foe.
  godkiller() {
    const c = this.ctx, p = c.player(), now = performance.now() / 1000;
    this.gkN = now - (this.gkT || 0) > 1.1 ? 0 : ((this.gkN || 0) + 1) % 3; this.gkT = now;
    const n = this.gkN, e = c.eye(), d = c.dir(), right = V3(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), s = n === 1 ? -1 : 1, gold = [1, 0.82, 0.3];
    // The blade's arc: a fan of golden light, wide for the cuts, vertical for the launcher.
    for (let i = 0; i <= 8; i++) {
      const t = i / 8 - 0.5, a = e.clone().addScaledVector(d, 1.6), b = a.clone();
      if (n < 2) { a.addScaledVector(right, s * t * 3.2).add(V3(0, -t * 0.6 * s - 0.3, 0)); b.copy(a).addScaledVector(d, 0.5); }
      else { a.add(V3(0, t * 2.6 - 0.2, 0)).addScaledVector(d, -Math.abs(t) * 0.5); b.copy(a).addScaledVector(d, 0.5); }
      c.fx.after(i * 0.012, () => this.vis('beam', [a.x, a.y, a.z, b.x, b.y, b.z, i % 3 ? gold : [1, 1, 0.85], 0.05, 0.18]));
    }
    this.cone(4.2, 0.75, m => {
      if (n < 2) { c.hitMob(m, 7, 8, [p.pos.x, p.pos.y, p.pos.z]); }
      else { c.hitMob(m, 12, 16, [p.pos.x, p.pos.y - 3, p.pos.z]); c.statusMob(m, 'stun', 1.5); if (m.vel) m.vel.y = Math.max(m.vel.y || 0, 11); }
      this.vis('burst', [m.pos.x, m.pos.y + 1, m.pos.z, [gold, [1, 1, 1]], 14, 4, { grav: 3, life: 0.35 }]);
    });
    breakSphere(c, e.x + d.x * 2, e.y + d.y * 2, e.z + d.z * 2, 1.3, id => TYPE[id] === PLANT || IS_LEAVES(id));
    playTone(n < 2 ? 1300 + n * 150 : 900, 0.09, 'sawtooth', 0.05); playSound('cloth', 'hit'); if (n === 2) { c.shake(0.3); playTone(180, 0.25, 'square', 0.08); }
    this.castPose = n === 2 ? 'thrust' : n ? 'bigslash2' : 'bigslash'; this.castT = n === 2 ? 0.4 : 0.32;
  }
  // Black Panther: melts into the dark. Foes close by lose track of you and stagger, and the next blow is a critical.
  stealthOn() {
    const c = this.ctx, q = c.player().pos, pur = [0.55, 0.3, 0.95];
    this.stealthCrit = true;
    this.vis('smoke', [q.x, q.y + 1, q.z, 1.2]); this.vis('shell', [q.x, q.y + 1, q.z, pur, 2.5, 0.4, 0.4]); this.vis('burst', [q.x, q.y + 1, q.z, [pur, [0.1, 0.05, 0.15]], 40, 3, { grav: 0, drag: 3, life: 0.8 }]);
    for (const m of c.mobsNear(q.x, q.y, q.z, 10)) c.statusMob(m, 'stun', 2);
    c.overlay('smoke'); c.toast('Panther stealth: they cannot see you'); playTone(160, 0.6, 'sine', 0.06); playTone(90, 0.8, 'triangle', 0.05);
  }
  // Wolverine: a headlong charge, claws out, slashing everything in the way.
  feralCharge() {
    const c = this.ctx, d = c.dir(); this.dashDir = V3(d.x, 0, d.z).normalize(); this.dashT = 0.5; this.dashHit = new Set(); this.dashDmg = this.isOn('berserker') ? 13 : 10; this.dashKind = 'feral';
    c.fovKick(12); c.shake(0.2); playTone(260, 0.12, 'sawtooth', 0.07); playTone(120, 0.4, 'sawtooth', 0.08); c.toast('SNIKT!');
    this.castPose = 'clawcombo'; this.castT = 0.5;
  }
  // Nightcrawler: twin cutlass cuts, blue steel with a purple edge.
  cutlass() {
    const c = this.ctx, p = c.player(), col = [0.55, 0.45, 1];
    for (let i = 0; i < 2; i++) c.fx.after(i * 0.14, () => {
      const e = c.eye(), d = c.dir(), right = V3(Math.cos(p.yaw), 0, -Math.sin(p.yaw)), s = i ? -1 : 1;
      const a = e.clone().addScaledVector(d, 1.3).addScaledVector(right, s * 1.0).add(V3(0, 0.6, 0)), b = e.clone().addScaledVector(d, 1.8).addScaledVector(right, -s * 1.0).add(V3(0, -0.6, 0));
      this.vis('beam', [a.x, a.y, a.z, b.x, b.y, b.z, col, 0.04, 0.16]); this.vis('beam', [a.x, a.y + 0.05, a.z, b.x, b.y + 0.05, b.z, [0.9, 0.95, 1], 0.015, 0.16]);
      this.cone(3.6, 0.8, m => { c.hitMob(m, 5, 5, [p.pos.x, p.pos.y, p.pos.z]); this.vis('burst', [m.pos.x, m.pos.y + 1, m.pos.z, [col, [1, 1, 1]], 10, 3, { life: 0.25 }]); });
      playTone(1700 - i * 250, 0.05, 'sawtooth', 0.05); playSound('cloth', 'hit');
    });
    this.castT = 0.36;
  }
  // Nightcrawler: bamf from foe to foe, one strike each, leaving a trail of sulphur puffs.
  bamfBarrage() {
    const c = this.ctx, p = c.player(), ms = c.mobsNear(p.pos.x, p.pos.y, p.pos.z, 18).filter(m => !(m.info && m.info.npc) && !(m.deadT >= 0)).slice(0, 5);
    if (!ms.length) { c.toast('No foes close enough'); return false; }
    ms.forEach((m, i) => c.fx.after(i * 0.2, () => {
      if (m.deadT >= 0) return;
      const away = p.pos.clone().sub(m.pos); away.y = 0; if (away.lengthSq() < 0.01) away.set(1, 0, 0); away.normalize();
      const to = m.pos.clone().addScaledVector(away, -(m.w / 2 + 1)); to.y = m.pos.y;
      for (let k = 0; k < 3 && p.collides(c.world(), to.x, to.y, to.z); k++) to.y += 1;
      this.teleport(to); p.yaw = Math.atan2(-(m.pos.x - to.x), -(m.pos.z - to.z));
      c.hitMob(m, 8, 9, [to.x, to.y, to.z]); c.statusMob(m, 'stun', 1.2);
      this.vis('burst', [m.pos.x, m.pos.y + 1, m.pos.z, [[0.55, 0.45, 1], [1, 1, 1]], 14, 4, { life: 0.3 }]); playSound('stone', 'hit');
      this.castPose = i % 2 ? 'blinkstrike' : 'cross'; this.castT = 0.22;
    }));
    this.castT = ms.length * 0.2 + 0.2; this.castPose = 'bamf';
  }
  // ---------- Silver Surfer ----------
  cosmicBlast() {
    const c = this.ctx, h = c.handPos(), a = this.aim(80), col = [0.85, 0.93, 1];
    this.shoot('orb', { speed: 75, dmg: 9, knock: 9, blocks: 1, blockFilter: SOFT, col, scale: 0.85, o: h });
    this.vis('beam', [h.x, h.y, h.z, a.point.x, a.point.y, a.point.z, col, 0.06, 0.12]);
    this.vis('ring', [h.x, h.y, h.z, [1, 1, 1], 0.7, 0.18]);
    playTone(1900, 0.09, 'sine', 0.05); playTone(950, 0.16, 'triangle', 0.04); this.castT = 0.28;
  }
  boardRam() {
    const c = this.ctx, p = c.player(), d = c.dir();
    if (!this.isOn('surfBoard')) { const i = this.kit.ab.indexOf('surfBoard'); if (i >= 0 && !this.on[i]) { this.on[i] = true; this.toggleOn(i, 'surfBoard'); this.applyToPlayer(); } }
    this.ramDir = d.clone().normalize(); this.ramT = 0.42; this.ramHit = new Set(); this.ramBreak = 0;
    c.fovKick(16); c.shake(0.3); this.vis('ring', [p.pos.x, p.pos.y + 0.5, p.pos.z, [0.85, 0.93, 1], 3, 0.3]);
    playTone(220, 0.45, 'sawtooth', 0.07); playTone(1320, 0.3, 'sine', 0.04);
  }
  ramTick(dt) {
    const c = this.ctx, p = c.player(), d = this.ramDir; this.ramT -= dt;
    p.vel.copy(d).multiplyScalar(58);
    for (const m of c.mobsNear(p.pos.x, p.pos.y + 0.8, p.pos.z, 2.4)) if (!this.ramHit.has(m)) { this.ramHit.add(m); c.hitMob(m, 13, 24, [p.pos.x - d.x, p.pos.y, p.pos.z - d.z]); c.statusMob(m, 'stun', 1.5); this.vis('burst', [m.pos.x, m.pos.y + 1, m.pos.z, [[1, 1, 1], [0.8, 0.9, 1]], 24, 6, { grav: 0, life: 0.4 }]); c.shake(0.35); }
    this.ramBreak -= dt; if (this.ramBreak <= 0) { this.ramBreak = 0.07; breakSphere(c, p.pos.x + d.x * 1.5, p.pos.y + 0.8 + d.y * 1.5, p.pos.z + d.z * 1.5, 1.5, SOFT); }
    for (let i = 0; i < 3; i++) c.fx.emit({ x: p.pos.x + rnd(0.6), y: p.pos.y + Math.random() * 1.6, z: p.pos.z + rnd(0.6), vx: -d.x * 30, vy: -d.y * 30, vz: -d.z * 30, life: 0.25, color: [0.85, 0.93, 1], grav: 0, drag: 0, glow: true });
    if (this.ramT <= 0) p.vel.multiplyScalar(0.35);
  }
  cosmicStorm() {
    const c = this.ctx, p = c.player(), q = p.pos, col = [0.85, 0.93, 1];
    const ms = c.mobsNear(q.x, q.y + 1, q.z, 22).filter(m => !(m.info && m.info.npc)).slice(0, 10);
    this.vis('ring', [q.x, q.y + 0.2, q.z, col, 12, 0.7]); this.vis('shell', [q.x, q.y + 1, q.z, col, 5, 0.5, 0.45]);
    this.vis('beam', [q.x, q.y + 2, q.z, q.x, q.y + 40, q.z, [1, 1, 1], 0.25, 0.5]);
    ms.forEach((m, i) => c.fx.after(0.25 + i * 0.09, () => {
      if (m.deadT >= 0) return;
      const t = V3(m.pos.x, m.pos.y + (m.h || 1.6) * 0.5, m.pos.z);
      this.vis('beam', [t.x + rnd(3), t.y + 30, t.z + rnd(3), t.x, t.y, t.z, col, 0.18, 0.3]);
      this.vis('burst', [t.x, t.y, t.z, [[1, 1, 1], col], 36, 7, { grav: 0, life: 0.5 }]); this.vis('ring', [t.x, m.pos.y + 0.1, t.z, col, 3, 0.35]);
      c.hitMob(m, 15, 12, [t.x, t.y + 2, t.z]); c.statusMob(m, 'stun', 2); playTone(600 + i * 70, 0.12, 'sine', 0.05);
    }));
    if (!ms.length) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, x = q.x + Math.cos(a) * 7, z = q.z + Math.sin(a) * 7; c.fx.after(0.25 + i * 0.07, () => this.vis('beam', [x, q.y + 30, z, x, q.y, z, col, 0.15, 0.3])); }
    c.fx.flash = 0.6; c.shake(0.6); c.fovKick(8); playTone(90, 1, 'sine', 0.12); playTone(1800, 0.6, 'sine', 0.04);
    this.castT = 0.7;
  }
  binaryNova() {
    const c = this.ctx, q = c.player().pos, k = 0.6 + this.absorbed;
    this.vis('shell', [q.x, q.y + 1, q.z, [1, 0.8, 0.3], 10 * k, 0.6, 0.6]); this.vis('ring', [q.x, q.y + 0.3, q.z, [1, 0.7, 0.2], 14 * k, 0.8]);
    this.vis('burst', [q.x, q.y + 1, q.z, [[1, 0.9, 0.5], [1, 0.6, 0.1], [1, 1, 1]], 150, 12 * k, { grav: 0, life: 0.8 }]);
    this.aoe(q.x, q.y + 1, q.z, 10 * k, 12 + 14 * this.absorbed, 20, 'stun', 2);
    breakSphere(c, q.x, q.y + 1, q.z, 3.2 * k, id => !OPQ_SAFE.has(id)); this.fire.igniteArea(q.x, q.y + 1, q.z, 7 * k, 0.3);
    c.fx.flash = 1; c.shake(1); c.fovKick(12); playTone(40, 1.2, 'sawtooth', 0.25);
    this.absorbed = 0;
  }
  eldritch() { const col = this.color; this.shoot('rune', { speed: 40, dmg: 5, knock: 7, blocks: 1.2, blockFilter: SOFT, col }); this.vis('ring', [...this.ctx.handPos().toArray(), col, 0.6, 0.25]); playTone(600 + Math.random() * 200, 0.12, 'triangle', 0.06); }
  portal() {
    const c = this.ctx, p = c.player(), a = this.aim(80);
    let t = a.point.clone(); if (a.hit) { t.set(a.hit.x + 0.5 + a.hit.nx, a.hit.y + Math.max(0, a.hit.ny), a.hit.z + 0.5 + a.hit.nz); }
    for (let k = 0; k < 6 && p.collides(c.world(), t.x, t.y, t.z); k++) t.y += 1;
    const front = p.pos.clone().addScaledVector(c.dir().setY(0).normalize(), 1.5);
    this.vis('portal', [front.x, front.y + 1.1, front.z, t.x, t.y + 1.1, t.z, this.color]);
    c.fx.after(0.35, () => { c.ghost(); p.pos.copy(t); p.vel.set(0, 0, 0); p.maxFallY = null; playTone(500, 0.3, 'sine', 0.08); });
    playTone(900, 0.4, 'sawtooth', 0.04); this.castT = 0.5;
  }
  // ---- Power Ring constructs: animated hard-light shapes (see constructs.js) ----
  construct(kind, o, t, yaw) { this.vis('construct', [kind, o.x, o.y, o.z, t.x, t.y, t.z, yaw, RING]); }
  constructStrike() {
    const c = this.ctx, p = c.player(), d = c.dir(), i = (this.cIdx || 0) % 4, kind = CONSTRUCTS[i];
    this.cIdx = i + 1;
    const yaw = Math.atan2(d.x, d.z), T = CONSTRUCT_TIMES[kind].hit;
    playTone(520, 0.25, 'sine', 0.06); playTone(260, 0.35, 'triangle', 0.05);
    if (kind === 'fist') {
      const h = c.handPos(), a = this.aim(30), t = a.point;
      this.construct('fist', h, t, yaw);
      c.fx.after(T, () => { this.aoe(t.x, t.y, t.z, 2.6, 10, 24, 'stun', 1); breakSphere(c, t.x, t.y, t.z, 1.2, id => IS_LEAVES(id) || TYPE[id] === PLANT || id === B.GLASS); c.shake(0.5); playTone(70, 0.4, 'square', 0.15); playSound('stone', 'hit'); });
    } else if (kind === 'hammer') {
      const a = this.aim(40); let t;
      if (a.hit) t = V3(a.hit.x + 0.5, a.hit.y + 1, a.hit.z + 0.5);
      else { const g = c.world().raycast(a.point, V3(0, -1, 0), 30); t = g ? V3(g.x + 0.5, g.y + 1, g.z + 0.5) : a.point.clone(); }
      const hy = Math.atan2(t.x - p.pos.x, t.z - p.pos.z);
      this.construct('hammer', t, t, isFinite(hy) ? hy : yaw);
      c.fx.after(T, () => { this.vis('slam', [t.x, t.y, t.z, 1.1]); this.aoe(t.x, t.y + 0.5, t.z, 4.5, 12, 14, 'stun', 2.5); breakSphere(c, t.x, t.y - 0.5, t.z, 1.8); c.shake(0.9); c.fovKick(6); playTone(50, 0.7, 'sawtooth', 0.22); playTone(90, 0.3, 'square', 0.1); });
    } else if (kind === 'saw') {
      const o = p.pos.clone(), fwd = V3(Math.sin(yaw), 0, Math.cos(yaw)), hit = new Set();
      this.construct('saw', o, o, yaw);
      for (let k = 0.2; k <= 1.4; k += 0.08) c.fx.after(k, () => {
        const run = Math.min(1, (k - 0.2) / 1.2), q = o.clone().addScaledVector(fwd, 1.5 + run * 22);
        for (const m of c.mobsNear(q.x, q.y + 1.2, q.z, 2.2)) if (!hit.has(m)) { hit.add(m); c.hitMob(m, 7, 10, [q.x, q.y, q.z]); playTone(1400, 0.08, 'sawtooth', 0.05); }
        breakSphere(c, q.x, q.y + 0.5, q.z, 1.2, id => IS_LEAVES(id) || TYPE[id] === PLANT);
      });
      playTone(900, 1.2, 'sawtooth', 0.025);
    } else {
      const o = p.pos.clone();
      this.construct('sword', o, o, yaw);
      c.fx.after(T * 0.6, () => { this.cone(8, 1.4, m => { const q = c.player().pos; c.hitMob(m, 9, 14, [q.x, q.y, q.z]); }); breakSphere(c, o.x + Math.sin(yaw) * 4, o.y + 1, o.z + Math.cos(yaw) * 4, 2.5, id => IS_LEAVES(id) || TYPE[id] === PLANT); c.shake(0.3); playTone(1200, 0.2, 'triangle', 0.06); });
    }
    this.castPose = 'construct'; this.castT = kind === 'hammer' ? 0.75 : 0.5;
  }
  constructGuard() {
    const c = this.ctx, p = c.player(), d = c.dir(), yaw = Math.atan2(d.x, d.z), a = this.aim(30);
    if (d.y < -0.85 && p.onGround) {
      const o = p.pos.clone(); this.construct('spring', o, o, yaw);
      c.fx.after(CONSTRUCT_TIMES.spring.hit, () => { this.leap(6, 26); this.leapKind = 'spring'; c.fovKick(8); playTone(300, 0.3, 'sine', 0.08); playTone(600, 0.2, 'triangle', 0.05); });
    } else if (a.mob || (this.tgt && !(this.tgt.info && this.tgt.info.npc))) {
      const m = a.mob || this.tgt, t = V3(m.pos.x, m.pos.y, m.pos.z);
      this.construct('cage', t, t, yaw);
      // The bars hold it: snapped to the middle and kept there (bosses break out sooner).
      c.fx.after(CONSTRUCT_TIMES.cage.hit, () => { this.cages.push({ m, t, time: m.isBoss ? 2.5 : CONSTRUCT_TIMES.cage.end - 0.6, st: 0 }); c.toast('Caged!'); playTone(180, 0.3, 'square', 0.08); });
      playTone(700, 0.3, 'sine', 0.06);
    } else {
      const o = p.pos.clone(); this.construct('dome', o, o, yaw);
      this.dome = { pos: o.clone().add(V3(0, 0.9, 0)), t: CONSTRUCT_TIMES.dome.end - 0.4, push: 0 };
      c.toast('Dome construct: safe inside for 6 s'); playTone(440, 0.5, 'sine', 0.07);
    }
    this.castPose = 'construct'; this.castT = 0.5;
  }
  cageTick(dt) {
    const c = this.ctx;
    for (const k of [...this.cages]) {
      const m = k.m; k.time -= dt;
      if (k.time <= 0 || m.deadT >= 0 || m.dead) { this.cages.splice(this.cages.indexOf(k), 1); continue; }
      m.pos.x = k.t.x; m.pos.z = k.t.z; if (m.pos.y > k.t.y + 0.2) m.pos.y = k.t.y + 0.2;
      if (m.vel) { m.vel.x = 0; m.vel.z = 0; if (m.vel.y > 0) m.vel.y = 0; }
      k.st -= dt; if (k.st <= 0) { k.st = 0.5; c.statusMob(m, 'stun', 0.7); }
      if (Math.random() < dt * 6) c.fx.emit({ x: k.t.x + rnd(0.6), y: k.t.y + Math.random() * 2, z: k.t.z + rnd(0.6), vx: 0, vy: 0.4, vz: 0, life: 0.4, color: RING, grav: 0, drag: 1, glow: true });
    }
  }
  domeTick(dt) {
    const c = this.ctx, d = this.dome;
    d.t -= dt; if (d.t <= 0) { this.dome = null; return; }
    d.push -= dt; if (d.push > 0) return; d.push = 0.4;
    for (const m of c.mobsNear(d.pos.x, d.pos.y, d.pos.z, 3.3)) c.hitMob(m, 1, 10, [d.pos.x, d.pos.y - 0.5, d.pos.z]);
  }
  antSwarm() {
    const c = this.ctx, p = c.player(), ms = c.mobsNear(p.pos.x, p.pos.y, p.pos.z, 25);
    if (!ms.length) { c.toast('No targets for the ants'); return false; }
    const m = this.tgt && ms.includes(this.tgt) ? this.tgt : ms.sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
    for (let i = 0; i < 6; i++) c.fx.after(i * 0.2, () => { if (m.deadT >= 0) return; this.vis('burst', [m.pos.x, m.pos.y + 0.2, m.pos.z, [0.1, 0.08, 0.06], 25, 2, { glow: false, grav: 1, life: 0.5 }]); c.hitMob(m, 3.5, 0.5, null); });
    c.statusMob(m, 'stun', 2);
    this.vis('burst', [p.pos.x, p.pos.y + 0.1, p.pos.z, [0.1, 0.08, 0.06], 40, 3, { glow: false, grav: 2, life: 0.8 }]);
    playTone(2000, 0.3, 'square', 0.02);
  }
  pymDisc() { this.shoot('disc', { speed: 36, dmg: 6, knock: 7, aoe: 2, status: 'stun', statusT: 3, col: [1, 0.25, 0.2] }); playTone(1200, 0.08, 'sine', 0.05); }
  trident() { const c = this.ctx; this.shoot('trident', { speed: 40, dmg: 8, knock: 10, blocks: 1, blockFilter: SOFT, boomerang: () => c.handPos(), col: [1, 0.85, 0.3], life: 1.1 }); playTone(500, 0.12, 'triangle', 0.06); }
  tidalWave() {
    const c = this.ctx, p = c.player(), d = c.dir(), hx = d.x, hz = d.z, l = Math.hypot(hx, hz) || 1, rx = -hz / l, rz = hx / l, hit = new Set();
    for (let k = 1; k <= 8; k++) c.fx.after(k * 0.07, () => {
      const cx = p.pos.x + hx / l * k * 2, cz = p.pos.z + hz / l * k * 2;
      for (let s = -3; s <= 3; s++) this.vis('burst', [cx + rx * s, p.pos.y + 0.5, cz + rz * s, [[0.35, 0.65, 1], [0.8, 0.95, 1]], 6, 3, { glow: false, grav: 8, up: 4, life: 0.8 }]);
      for (const m of c.mobsNear(cx, p.pos.y + 1, cz, 3)) if (!hit.has(m)) { hit.add(m); c.hitMob(m, 12, 16, [p.pos.x, p.pos.y, p.pos.z]); c.statusMob(m, 'stun', 1.2); } // each creature is hit once, then carried by the wave this.fire.douse(cx, p.pos.y + 0.5, cz, 4); breakSphere(c, cx, p.pos.y + 1, cz, 2.4, id => (TYPE[id] === PLANT && id !== B.WEB) || IS_LEAVES(id));
    });
    playSound('sand', 'dig'); playTone(120, 0.8, 'sine', 0.08);
  }
  seaLeap() { const p = this.ctx.player(); if (!p.inWater && !p.onGround) return false; const q = p.pos; this.leap(22, 22); this.leapKind = 'sea'; this.vis('burst', [q.x, q.y + 0.5, q.z, [[0.4, 0.7, 1], [0.9, 0.95, 1]], 50, 6, { glow: false, grav: 12, life: 1 }]); playSound('sand', 'dig'); }

  // ---------- X-ray / detective outlines ----------
  xrayScan(detective) {
    this.clearXray();
    const c = this.ctx, p = c.player(), w = c.world(), R = 16;
    const want = { [B.COAL]: [0.3, 0.3, 0.3], [B.IRON]: [0.85, 0.65, 0.5], [B.GOLD_ORE]: [1, 0.85, 0.2], [B.DIAMOND_ORE]: [0.4, 1, 1], [B.CHEST]: [1, 0.6, 0.1], [B.ALTAR_GOLEM]: [1, 0.3, 1], [B.ALTAR_QUEEN]: [1, 0.3, 1], [B.ALTAR_DOOM]: [0.2, 1, 0.3], [B.GHOST_BRICK]: [1, 1, 1] };
    if (detective) { delete want[B.COAL]; delete want[B.IRON]; }
    const px = Math.floor(p.pos.x), py = Math.floor(p.pos.y), pz = Math.floor(p.pos.z);
    for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const id = w.getBlock(px + dx, py + dy, pz + dz); const col = want[id];
      if (col && this.xrayBoxes.length < 160) this.addBox(px + dx + 0.5, py + dy + 0.5, pz + dz + 0.5, col, 1.02);
    }
    this.xrayMode = detective ? 'detective' : 'xray';
  }
  addBox(x, y, z, col, s, mob) {
    if (!this._boxGeo) this._boxGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
    const m = new THREE.LineSegments(this._boxGeo, new THREE.LineBasicMaterial({ color: new THREE.Color(...col), depthTest: false, transparent: true, opacity: 0.85 }));
    m.position.set(x, y, z); m.scale.setScalar(s); m.renderOrder = 10; m.userData.mob = mob || null;
    this.ctx.scene.add(m); this.xrayBoxes.push(m); return m;
  }
  xrayFollow() {
    // Detective mode also tracks animals and bosses through walls.
    if (this.xrayMode !== 'detective') return;
    const c = this.ctx, p = c.player();
    for (const b of this.xrayBoxes) if (b.userData.mob) b.visible = false;
    let i = 0;
    for (const m of c.mobsNear(p.pos.x, p.pos.y, p.pos.z, 40)) {
      let b = this.xrayBoxes.filter(x => x.userData.mob)[i++];
      if (!b) b = this.addBox(0, 0, 0, [1, 0.5, 0.2], 1, true);
      b.visible = true; b.position.set(m.pos.x, m.pos.y + m.h / 2, m.pos.z); b.scale.set(m.w + 0.1, m.h + 0.1, m.w + 0.1);
      b.material.color.setRGB(m.boss ? 1 : 1, m.boss ? 0.15 : 0.6, m.boss ? 0.15 : 0.2);
    }
  }
  clearXray() { for (const b of this.xrayBoxes) { this.ctx.scene.remove(b); b.material.dispose(); } this.xrayBoxes = []; this.xrayMode = null; }
}
const OPQ_SAFE = new Set([B.BEDROCK, B.CHEST, B.ALTAR_DOOM, B.ALTAR_GOLEM, B.ALTAR_QUEEN, B.WATER]);
const SOLIDISH = id => TYPE[id] !== LIQUID && TYPE[id] !== PLANT;
// Things a lighter hit still smashes: leaves, plants, glass and ice.
const SOFT = id => IS_LEAVES(id) || (TYPE[id] === PLANT && id !== B.WEB) || id === B.GLASS || id === B.ICE;
const CRACK = id => !OPQ_SAFE.has(id) && (BLOCKS[id].hardness ?? 9) <= 1.5;
function boxHitsPlayer(p, x, y, z) { return x + 1 > p.pos.x - 0.3 && x < p.pos.x + 0.3 && y + 1 > p.pos.y && y < p.pos.y + 1.8 && z + 1 > p.pos.z - 0.3 && z < p.pos.z + 0.3; }

// ---------- Shared one-shot effects ----------
export function explosionFx(fx, x, y, z, col) {
  fx.burst(x, y, z, [[1, 0.95, 0.5], [1, 0.5, 0.1], col || [1, 0.3, 0]], 80, 8, { grav: -1, drag: 3, life: 0.7 });
  fx.burst(x, y, z, [[0.3, 0.3, 0.3], [0.45, 0.42, 0.4]], 34, 3, { glow: false, grav: -2, drag: 2, life: 1.4 });
  fx.shell(x, y, z, [1, 0.6, 0.2], 4, 0.35, 0.5);
  fx.ring(x, y, z, [1, 0.6, 0.2], 5.5, 0.45);
  fx.puffs(x, y, z, [[0.22, 0.2, 0.19], [0.35, 0.33, 0.31], [0.5, 0.3, 0.15]], 12, 2.5, { size: 1.6, life: 1.8, up: 1, spread: 1 });
  fx.flash = Math.max(fx.flash, 0.35);
}
export function slamFx(fx, x, y, z, k = 1) {
  fx.ring(x, y + 0.1, z, [1, 0.9, 0.6], 8 * k, 0.6);
  fx.ring(x, y + 0.3, z, [1, 1, 1], 4.5 * k, 0.35);
  fx.shell(x, y, z, [1, 0.95, 0.8], 5 * k, 0.4, 0.3);
  fx.burst(x, y + 0.2, z, [[0.55, 0.45, 0.35], [0.4, 0.35, 0.3]], Math.floor(70 * k), 9 * k, { glow: false, grav: 14, drag: 1, life: 1.2, up: 3 });
  fx.burst(x, y + 0.2, z, [1, 0.9, 0.6], 25, 6, { grav: 0, drag: 3, life: 0.4 });
  fx.puffs(x, y + 0.4, z, [[0.6, 0.55, 0.48], [0.48, 0.44, 0.4]], Math.floor(14 * k), 5 * k, { size: 1.6 * k, life: 1.6, up: 0.6, spread: 2 * k, grav: 0.3 });
}
export function smokeFx(fx, x, y, z, s = 1) {
  fx.puffs(x, y, z, [[0.12, 0.1, 0.16], [0.22, 0.18, 0.3], [0.34, 0.3, 0.4]], Math.min(30, Math.floor(10 * s)), 1.8 * s, { size: 1.1 * Math.min(2, s), life: 1.6, spread: 0.6 * s });
  fx.burst(x, y, z, [[0.12, 0.1, 0.14], [0.25, 0.22, 0.28], [0.4, 0.38, 0.42]], Math.floor(50 * s), 3 * s, { glow: false, grav: -0.6, drag: 3, life: 1.6 });
  fx.burst(x, y, z, [0.5, 0.2, 0.7], 12, 2, { grav: 0, drag: 3, life: 0.5 });
}
export function portalFx(fx, a, b, col) {
  for (const q of [a, b]) {
    for (let i = 0; i < 40; i++) { const t = i / 40 * Math.PI * 2; fx.emit({ x: q.x + Math.cos(t) * 1.1, y: q.y + Math.sin(t) * 1.1, z: q.z, vx: -Math.sin(t) * 3, vy: Math.cos(t) * 3, vz: rnd(0.3), life: 0.5 + Math.random() * 0.3, color: Math.random() < 0.3 ? [1, 0.95, 0.6] : col, grav: 3, drag: 1, glow: true }); }
    fx.ring(q.x, q.y - 1, q.z, col, 1.8, 0.5);
  }
}
export function lightningFx(c, t, col) {
  const top = t.clone().add(V3(rnd(3), 45, rnd(3)));
  c.fx.bolt(top, t, col, 0.35, 2.2, 3);
  c.fx.bolt(top, t, [1, 1, 1], 0.25, 1.2, 1);
  c.fx.bolt(top, t, col, 0.3, 2.6, 2);
  c.fx.burst(t.x, t.y, t.z, [[1, 1, 1], col], 50, 6, { grav: 3, drag: 2, life: 0.6 });
  c.fx.ring(t.x, t.y, t.z, col, 4, 0.4);
  c.fx.shell(t.x, t.y, t.z, [1, 1, 1], 3, 0.25, 0.4);
  c.fx.flash = 1;
  playTone(45, 0.9, 'sawtooth', 0.2); playSound('glass', 'dig');
}

// Anime heroes' techniques and transformations (js/anime.js).
installAnime(Powers.prototype, { breakSphere, SOFT, CRACK, OPQ_SAFE, playTone, playSound, getFire, B });

// Canon techniques for every form, Haki, Luffy's rubber limbs, the Viltrumites and the Kryptonian upgrades (js/canon.js).
installCanon(Powers.prototype, { breakSphere, SOFT, CRACK, OPQ_SAFE, KITS });

installHeroes(Powers);
