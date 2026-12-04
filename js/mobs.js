// Animals: blocky original designs with procedural animation (walk cycles, grazing,
// pecking, hopping, ear/tail motion, breathing, hurt, death), AI, breeding, eggs, riding.
import * as THREE from '../vendor/three.module.min.js';
import { ALIEN_COLORS } from './space.js';
import { B, SOLID, BLOCKS, IS_LEAVES } from './blocks.js';
import { ITEMS, EGG, isItem, IT, MEAT_OF } from './items.js';
import { playTone, playSound } from './audio.js';

const PXM = 1 / 16;
// New types go on the END: the network snapshot sends the index.
export const MOB_TYPES = ['hen', 'boar', 'yak', 'sheep', 'bunny', 'shade', 'thornback', 'villager', 'alien',
  'deer', 'fox', 'frog', 'turtle', 'camel', 'penguin', 'fish', 'butterfly', 'monkey'];
const ANIMALS = ['hen', 'boar', 'yak', 'sheep', 'bunny', 'deer', 'fox', 'frog', 'turtle', 'camel', 'penguin', 'fish', 'butterfly', 'monkey'];
const LAND_ANIMALS = ['hen', 'boar', 'yak', 'sheep', 'bunny', 'deer', 'fox', 'frog', 'turtle', 'camel', 'penguin']; // mystery eggs
const GRAZERS = new Set(['yak', 'sheep', 'bunny', 'deer', 'camel']);
const SLEEPERS = new Set(['hen', 'boar', 'yak', 'sheep', 'bunny', 'deer', 'fox', 'camel']);
const SEA_LEVEL = 28;
const LOGS = new Set([B.LOG, B.BIRCH_LOG, B.SPRUCE_LOG, B.JUNGLE_LOG, B.ACACIA_LOG]);
// A field guide for the Guide screen: where each creature lives and what it does.
export const CREATURES = [
  ['Hen', 'plains, forest, jungle', 'Pecks, scratches and dust-bathes. Lays eggs; feed two to hatch chicks.'],
  ['Boar', 'most grassy places', 'Roots in the soil. Rideable.'],
  ['Yak', 'snow and dry hills', 'Big, slow and shaggy. Rideable.'],
  ['Sheep', 'plains', 'Flocks together. Shear with an empty hand for wool; it regrows as they graze.'],
  ['Bunny', 'everywhere', 'Freezes, then bolts in zigzags.'],
  ['Deer', 'forest, birch woods, taiga', 'Very shy: they flag their white tails and bound away long before you get close. Bucks have antlers.'],
  ['Fox', 'taiga and snow', 'Stalks hens, bunnies and frogs, then pounces. Arctic foxes are white.'],
  ['Frog', 'swamps and jungle', 'Hops about and croaks. Fine swimmers.'],
  ['Turtle', 'sandy beaches', 'Slow and steady. Pulls into its shell when you come close.'],
  ['Camel', 'desert and badlands', 'Two humps, long legs, patient. Rideable, and fast when you sprint.'],
  ['Penguin', 'snowy taiga', 'Waddles in groups and belly-slides away when spooked. Swims well.'],
  ['Fish', 'any deep water', 'Swim in schools and scatter when you splash in.'],
  ['Butterfly', 'plains, forests, jungle', 'Flutters over the grass by day and rests at night.'],
  ['Monkey', 'jungle', 'Lives up in the canopy: hangs from the leaves and swings from tree to tree, hooting. Comes down to scamper about, and climbs right back up if you chase it.'],
];
// Villager looks: robe, trim, hat (by profession)
export const VILLAGER_LOOKS = {
  farmer: ['#8a6a3a', '#c8a050', '#d8c070'], smith: ['#3a3a40', '#8a8a90', '#2a2a2a'], librarian: ['#e8e4d8', '#7a2a2a', '#7a2a2a'],
  cleric: ['#6a2a8a', '#e0c040', '#6a2a8a'], shepherd: ['#e0e0d8', '#5a7a3a', '#6a4a2a'], baker: ['#f0e8d8', '#c87a3a', '#ffffff'],
  fisher: ['#3a6a8a', '#e0c070', '#e0c070'], kid: ['#4a8ac8', '#e85a5a', null],
};
const SKINS = ['#e8b898', '#c8946c', '#9a6a48', '#6a4630', '#f0c8a8'];
const hashS = str => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };
// Each village belongs to one civilization: 0 village folk, 1 cave folk (still in the stone age), 2 advanced folk.
export const CIV_NAMES = ['Village', 'Cave Tribe', 'Advanced'];
export function civOf(seed, x, z) { const r = hashS(seed + ':civ:' + x + ',' + z) % 100; return r < 26 ? 1 : r < 74 ? 0 : 2; }
const GRASSES = new Set([B.GRASS, B.DRY_GRASS, B.LUSH_GRASS, B.SWAMP_GRASS]);
// How close a person can get before each animal starts to back off.
const WARY = { hen: 3, boar: 2.5, yak: 3.5, sheep: 4, bunny: 6, deer: 9, fox: 5, frog: 2.5, turtle: 2.5, camel: 2.5, penguin: 3.5, fish: 4, butterfly: 2.5, monkey: 4 };
const FISH_COLS = [['#e8803a', '#fff4e8'], ['#5a8ac8', '#d8e8f8'], ['#b8c0a0', '#6a7a5a']];
const FLY_COLS = [['#f08a20', '#2a1a10'], ['#5ab0f0', '#14224a'], ['#f4e860', '#3a3a1a'], ['#f070c0', '#4a1a3a']];
const WOOL_COLORS = [['#efefea', B.WOOL_WHITE], ['#2a2a2e', B.WOOL_BLACK], ['#e8c440', B.WOOL_YELLOW], ['#b8463c', B.WOOL_RED]];

// ---------- Model definitions (px units, facing +Z, origin at feet) ----------
const EYE = '#151515';
function defs(type, wool, idx = 0) {
  switch (type) {
    case 'deer': {
      const c = '#9a6a42', d = '#6e4a2c', belly = '#eadfcc', white = '#f4f0e8';
      const leg = { b: [[-1, -9, -1, 2, 9, 2, '#86603e'], [-1.1, -9.1, -1.1, 2.2, 1.2, 2.2, '#2a2018']] };
      const def = {
        body: { p: [0, 12, 0], b: [[-3.5, -3, -7, 7, 7, 14, c], [-3, -3.3, -5, 6, 1, 10, belly], [-2.5, 0, -7.4, 5, 3.5, 1, white]] },
        head: { p: [0, 15, 6], b: [[-1.5, -1, -0.5, 3, 7, 3, c], [-2.5, 5, -0.5, 5, 4, 6, c], [-1.5, 5, 5, 3, 2.6, 2.5, d], [-0.8, 6.6, 7.4, 1.6, 1, 0.3, '#151515'],
          [-2.6, 7, 2.2, 0.3, 1, 1, EYE], [2.3, 7, 2.2, 0.3, 1, 1, EYE], [-1, 4.6, 5.5, 2, 0.6, 1.8, white]] },
        earL: { p: [2.5, 23.5, 7], parent: 'head', rel: true, b: [[0, -0.5, -0.5, 3, 1.5, 1, c], [0.3, -0.3, 0.45, 2.4, 1, 0.2, '#e8c8b8']] },
        earR: { p: [-2.5, 23.5, 7], parent: 'head', rel: true, b: [[-3, -0.5, -0.5, 3, 1.5, 1, c], [-2.7, -0.3, 0.45, 2.4, 1, 0.2, '#e8c8b8']] },
        legFL: { p: [2, 9, 5], ...leg }, legFR: { p: [-2, 9, 5], ...leg }, legBL: { p: [2, 9, -5], ...leg }, legBR: { p: [-2, 9, -5], ...leg },
        tail: { p: [0, 14.5, -7], b: [[-1, -2.5, -1, 2, 3, 1.2, white], [-1, 0, -1.1, 2, 0.6, 0.3, c]] },
      };
      if (idx === 1) { // buck: antlers
        const a = '#d8c8a0';
        def.head.b.push([1, 9, 1.5, 0.8, 4, 0.8, a], [1, 12, -0.5, 0.8, 0.8, 2.5, a], [1.6, 11, 1.5, 2.5, 0.8, 0.8, a], [3.6, 11, 1.5, 0.8, 3, 0.8, a],
          [-1.8, 9, 1.5, 0.8, 4, 0.8, a], [-1.8, 12, -0.5, 0.8, 0.8, 2.5, a], [-4.1, 11, 1.5, 2.5, 0.8, 0.8, a], [-4.4, 11, 1.5, 0.8, 3, 0.8, a]);
      }
      return def;
    }
    case 'fox': {
      const arctic = idx === 1;
      const c = arctic ? '#f2f2f0' : '#d8692a', w = arctic ? '#ffffff' : '#f6f0e4', k = arctic ? '#a8a8b0' : '#2a1e18';
      const leg = { b: [[-1, -4, -1, 2, 4, 2, k]] };
      return {
        body: { p: [0, 6, 0], b: [[-2.5, -2, -5, 5, 4.5, 10, c], [-2, -2.2, -2, 4, 1, 6, w], [-2.2, -1.5, 2.5, 4.4, 3.5, 2.6, w]] },
        head: { p: [0, 7.5, 5], b: [[-2.5, -1.5, 0, 5, 4, 4, c], [-1.5, -1.5, 3.5, 3, 2, 3, w], [-0.6, -0.4, 6.3, 1.2, 1, 0.4, '#151515'],
          [-2.6, 1, 2.2, 0.3, 1, 1, EYE], [2.3, 1, 2.2, 0.3, 1, 1, EYE], [-2.9, -1.4, 0.5, 0.6, 2.4, 3, w], [2.3, -1.4, 0.5, 0.6, 2.4, 3, w]] },
        earL: { p: [1.6, 10, 5.8], parent: 'head', rel: true, b: [[-1, 0, -0.5, 2, 2.5, 1, c], [-0.6, 0.4, 0.45, 1.2, 1.6, 0.2, k]] },
        earR: { p: [-1.6, 10, 5.8], parent: 'head', rel: true, b: [[-1, 0, -0.5, 2, 2.5, 1, c], [-0.6, 0.4, 0.45, 1.2, 1.6, 0.2, k]] },
        legFL: { p: [1.5, 4, 3], ...leg }, legFR: { p: [-1.5, 4, 3], ...leg }, legBL: { p: [1.5, 4, -3.5], ...leg }, legBR: { p: [-1.5, 4, -3.5], ...leg },
        tail: { p: [0, 7.5, -5], b: [[-1.5, -1.5, -6, 3, 3, 6, c], [-1.6, -1.6, -7.6, 3.2, 3.2, 1.8, w]] },
      };
    }
    case 'frog': {
      const c = '#5a9a3a', d = '#3e7a2a', belly = '#d8e0a0', eyeY = '#e8e070';
      return {
        body: { p: [0, 1.5, 0], b: [[-2.5, 0, -2.5, 5, 3, 5, c], [-2, -0.1, -2, 4, 0.5, 4, belly], [-1.5, 3, -1.5, 1, 0.3, 1, d], [0.8, 3, 0, 1, 0.3, 1, d]] },
        head: { p: [0, 2.5, 2.2], b: [[-2.5, 0, 0, 5, 2.5, 3, c], [-2.8, 2, 0.3, 1.8, 1.6, 1.8, eyeY], [1, 2, 0.3, 1.8, 1.6, 1.8, eyeY],
          [-2.5, 2.5, 1.7, 0.9, 0.9, 0.6, EYE], [1.6, 2.5, 1.7, 0.9, 0.9, 0.6, EYE], [-2, 0.4, 2.9, 4, 0.4, 0.2, d]] },
        sac: { p: [0, 2.5, 4.4], b: [[-1.3, -0.6, -0.6, 2.6, 1.3, 1.3, '#eef0c0']] },
        legBL: { p: [2.3, 1.5, -1.5], b: [[0, -1.5, -1.5, 1.8, 1.6, 4, d], [0, -1.5, 2.3, 2.4, 0.4, 1.4, d]] },
        legBR: { p: [-2.3, 1.5, -1.5], b: [[-1.8, -1.5, -1.5, 1.8, 1.6, 4, d], [-2.4, -1.5, 2.3, 2.4, 0.4, 1.4, d]] },
        legFL: { p: [1.8, 1.8, 2], b: [[-0.5, -1.8, -0.5, 1, 1.8, 1, d], [-0.8, -1.8, -0.2, 1.6, 0.4, 1.4, d]] },
        legFR: { p: [-1.8, 1.8, 2], b: [[-0.5, -1.8, -0.5, 1, 1.8, 1, d], [-0.8, -1.8, -0.2, 1.6, 0.4, 1.4, d]] },
      };
    }
    case 'turtle': {
      const shell = '#4a6a3a', shell2 = '#6a8a4a', skin = '#8aa86a', rim = '#c8b878';
      const leg = { b: [[-1.5, -2, -1.5, 3, 2.5, 3, skin]] };
      return {
        body: { p: [0, 2.5, 0], b: [[-5.2, -0.5, -5.2, 10.4, 1, 10.4, rim], [-5, 0, -5, 10, 3.5, 10, shell], [-4, 3.5, -4, 8, 1.5, 8, shell2], [-2, 5, -2, 4, 0.8, 4, shell],
          [-4.2, 3.6, -1, 1, 1.5, 2, '#3a5a2a'], [3.2, 3.6, -1, 1, 1.5, 2, '#3a5a2a'], [-1, 3.6, 3.2, 2, 1.5, 1, '#3a5a2a']] },
        head: { p: [0, 3, 4.5], b: [[-1.5, -1, 0, 3, 3, 3.5, skin], [-1.6, 0.6, 2, 0.3, 0.8, 0.8, EYE], [1.3, 0.6, 2, 0.3, 0.8, 0.8, EYE], [-1, -1, 3.4, 2, 0.5, 0.2, '#5a7a4a']] },
        legFL: { p: [3.5, 2, 3.5], ...leg }, legFR: { p: [-3.5, 2, 3.5], ...leg }, legBL: { p: [3.5, 2, -3.5], ...leg }, legBR: { p: [-3.5, 2, -3.5], ...leg },
        tail: { p: [0, 2.5, -5], b: [[-0.5, -0.5, -1.5, 1, 1, 1.5, skin]] },
      };
    }
    case 'camel': {
      const c = '#c89a5a', d = '#a87a42', pale = '#e0c090';
      const leg = { b: [[-1.5, -14, -1.5, 3, 14, 3, c], [-1.6, -7, -1.6, 3.2, 2, 3.2, d], [-2, -14.1, -2, 4, 1.2, 4, '#6a5030']] };
      return {
        body: { p: [0, 18, 0], b: [[-5, -4, -9, 10, 8, 18, c], [-4.5, -4.3, -7, 9, 1, 14, pale],
          [-4, 4, -7, 8, 4, 5, d], [-3, 8, -6, 6, 1.5, 3, d], [-4, 4, 2, 8, 4, 5, d], [-3, 8, 3, 6, 1.5, 3, d]] },
        head: { p: [0, 20, 8], b: [[-1.5, -3, -1, 3, 12, 3.5, c], [-2.5, 7, -0.5, 5, 4, 7, c], [-2, 6.6, 6, 4, 3, 2, d], [-1.2, 8.6, 7.9, 0.8, 0.6, 0.3, '#2a1a10'], [0.4, 8.6, 7.9, 0.8, 0.6, 0.3, '#2a1a10'],
          [-2.6, 9.5, 2, 0.3, 1, 1, EYE], [2.3, 9.5, 2, 0.3, 1, 1, EYE], [-2.6, 10.3, 1.8, 0.3, 0.4, 1.4, '#5a4020'], [2.3, 10.3, 1.8, 0.3, 0.4, 1.4, '#5a4020']] },
        earL: { p: [2, 31, 8.5], parent: 'head', rel: true, b: [[-0.5, 0, -0.5, 1.2, 1.5, 1, d]] },
        earR: { p: [-2, 31, 8.5], parent: 'head', rel: true, b: [[-0.7, 0, -0.5, 1.2, 1.5, 1, d]] },
        legFL: { p: [3, 14, 6], ...leg }, legFR: { p: [-3, 14, 6], ...leg }, legBL: { p: [3, 14, -6], ...leg }, legBR: { p: [-3, 14, -6], ...leg },
        tail: { p: [0, 19, -9], b: [[-0.5, -6, -1, 1, 6, 1, d], [-0.8, -7, -1.3, 1.6, 1.5, 1.6, '#5a4020']] },
      };
    }
    case 'penguin': {
      const k = '#1e2230', w = '#f4f4f0', o = '#f0a020';
      return {
        body: { p: [0, 2, 0], b: [[-3, 0, -2.5, 6, 9, 5, k], [-2.5, 0.5, 1.8, 5, 7.5, 1, w], [-1, 0, -3.5, 2, 1.5, 1.2, k]] },
        head: { p: [0, 11, 0], b: [[-2.5, 0, -2.5, 5, 4, 5, k], [-1.8, 0.3, 2.3, 3.6, 2.4, 0.4, w], [-0.75, 1, 2.5, 1.5, 1, 2, o],
          [-2.6, 2.2, 1.2, 0.3, 0.8, 0.8, EYE], [2.3, 2.2, 1.2, 0.3, 0.8, 0.8, EYE], [-2.6, 2.0, 0.2, 0.3, 1.4, 0.8, w], [2.3, 2.0, 0.2, 0.3, 1.4, 0.8, w]] },
        wingL: { p: [3, 10, 0], b: [[0, -6.5, -1.5, 0.8, 6.5, 3, k]] },
        wingR: { p: [-3, 10, 0], b: [[-0.8, -6.5, -1.5, 0.8, 6.5, 3, k]] },
        legL: { p: [1.2, 2, 0.5], b: [[-0.5, -2, -0.5, 1, 2, 1, o], [-1, -2, -0.5, 2, 0.5, 3, o]] },
        legR: { p: [-1.2, 2, 0.5], b: [[-0.5, -2, -0.5, 1, 2, 1, o], [-1, -2, -0.5, 2, 0.5, 3, o]] },
      };
    }
    case 'fish': {
      const [c, c2] = FISH_COLS[idx % FISH_COLS.length];
      return {
        body: { p: [0, 2.5, 0], b: [[-1, -1.8, -3, 2, 3.8, 6, c], [-1.1, -1.2, 0.8, 2.2, 2.6, 1, c2], [-1.1, 0.4, 1.6, 0.3, 0.9, 0.9, EYE], [0.8, 0.4, 1.6, 0.3, 0.9, 0.9, EYE],
          [-0.3, 2, -2, 0.6, 1.4, 3, c2], [-1, -1.9, -1, 2, 0.4, 3, c2]] },
        tail: { p: [0, 2.5, -3], b: [[-0.3, -2.2, -3, 0.6, 4.4, 3, c2], [-0.4, -0.6, -0.5, 0.8, 1.2, 0.6, c]] },
      };
    }
    case 'butterfly': {
      const [c, c2] = FLY_COLS[idx % FLY_COLS.length], b = '#2a2018';
      return {
        body: { p: [0, 2, 0], b: [[-0.5, -0.5, -2.5, 1, 1, 5, b], [-0.6, -0.4, 2, 1.2, 1.2, 1.2, b], [-0.6, 0.6, 2.8, 0.25, 2, 0.25, b], [0.35, 0.6, 2.8, 0.25, 2, 0.25, b]] },
        wingL: { p: [0.5, 2.2, 0], b: [[0, 0, -0.5, 5, 0.25, 4.5, c], [0, 0.02, -3.8, 4, 0.25, 3.3, c], [3.4, 0.3, 1.2, 1.3, 0.05, 1.3, c2], [0.4, 0.3, -3.2, 1.4, 0.05, 1.4, c2]] },
        wingR: { p: [-0.5, 2.2, 0], b: [[-5, 0, -0.5, 5, 0.25, 4.5, c], [-4, 0.02, -3.8, 4, 0.25, 3.3, c], [-4.7, 0.3, 1.2, 1.3, 0.05, 1.3, c2], [-1.8, 0.3, -3.2, 1.4, 0.05, 1.4, c2]] },
      };
    }
    case 'hen': return {
      body: { p: [0, 5, 0], b: [[-3, 0, -4, 6, 5, 8, '#f2f0ea'], [-2, 2, -6, 4, 4, 2, '#e6e2d8']] },
      head: { p: [0, 8, 3], b: [[-2, 0, -1, 4, 5, 3, '#f6f4ee'], [-1, 2, 2, 2, 1, 2, '#f0a020'], [-0.5, 0.8, 2, 1, 1.2, 1, '#d0302a'], [-0.5, 5, -0.5, 1, 1.5, 2.5, '#d8302a'], [-2.1, 3, 0.4, 0.3, 1, 1, EYE], [1.8, 3, 0.4, 0.3, 1, 1, EYE]] },
      wingL: { p: [3, 9.5, 0], b: [[0, -4, -3, 1, 4, 6, '#e4e0d6']] },
      wingR: { p: [-3, 9.5, 0], b: [[-1, -4, -3, 1, 4, 6, '#e4e0d6']] },
      legL: { p: [1.2, 5, 0.5], b: [[-0.5, -5, -0.5, 1, 5, 1, '#e8a030'], [-1.2, -5, -1, 2.4, 0.6, 2.6, '#e8a030']] },
      legR: { p: [-1.2, 5, 0.5], b: [[-0.5, -5, -0.5, 1, 5, 1, '#e8a030'], [-1.2, -5, -1, 2.4, 0.6, 2.6, '#e8a030']] },
    };
    case 'boar': {
      const leg = { b: [[-1.5, -5, -1.5, 3, 5, 3, '#6e4630'], [-1.6, -5.1, -1.6, 3.2, 1.2, 3.2, '#2e1d10']] };
      return {
        body: { p: [0, 9, 0], b: [[-5, -4, -7, 10, 8, 14, '#8a5a3a'], [-1, 4, -6, 2, 1.2, 12, '#4a2e1a'], [-4.5, -4.2, -5, 9, 1, 10, '#a87858']] },
        head: { p: [0, 10, 7], b: [[-4, -4, 0, 8, 7, 6, '#946040'], [-2, -3, 6, 4, 3, 2, '#d89a88'], [-1.3, -2, 7.9, 0.8, 0.8, 0.3, '#3a2016'], [0.5, -2, 7.9, 0.8, 0.8, 0.3, '#3a2016'], [-3, -3.5, 5, 1, 2.4, 1, '#f4f0e0'], [2, -3.5, 5, 1, 2.4, 1, '#f4f0e0'], [-4.1, 0, 3.5, 0.3, 1, 1, EYE], [3.8, 0, 3.5, 0.3, 1, 1, EYE]] },
        earL: { p: [3, 13, 8], parent: 'head', rel: true, b: [[-1, 0, -0.5, 2, 2.5, 1, '#6a4028']] },
        earR: { p: [-3, 13, 8], parent: 'head', rel: true, b: [[-1, 0, -0.5, 2, 2.5, 1, '#6a4028']] },
        legFL: { p: [3, 5, 4.5], ...leg }, legFR: { p: [-3, 5, 4.5], ...leg }, legBL: { p: [3, 5, -4.5], ...leg }, legBR: { p: [-3, 5, -4.5], ...leg },
        tail: { p: [0, 11, -7], b: [[-0.5, -2.5, -1, 1, 2.5, 1, '#6a4028'], [-0.5, -3, -1.8, 1, 1, 1, '#6a4028']] },
      };
    }
    case 'yak': {
      const leg = { b: [[-2, -8, -2, 4, 8, 4, '#3a2c24'], [-2.1, -8.1, -2.1, 4.2, 1.5, 4.2, '#1e1712']] };
      return {
        body: { p: [0, 13, 0], b: [[-6, -5, -9, 12, 11, 18, '#4a3a30'], [-4, 6, -1, 8, 3, 8, '#3e3028'], [-6.5, -7, -8, 13, 3, 16, '#33271f']] },
        head: { p: [0, 15, 9], b: [[-4, -5, 0, 8, 8, 6, '#3e3028'], [-3, -5, 5, 6, 4, 2, '#2a201a'], [-7, 1, 1, 3, 2, 2, '#e6dcc4'], [-8, 2, 1, 1, 4, 2, '#e6dcc4'], [4, 1, 1, 3, 2, 2, '#e6dcc4'], [7, 2, 1, 1, 4, 2, '#e6dcc4'], [-4.1, 0, 3.5, 0.3, 1, 1, '#d8d0c0'], [3.8, 0, 3.5, 0.3, 1, 1, '#d8d0c0']] },
        legFL: { p: [4, 8, 6], ...leg }, legFR: { p: [-4, 8, 6], ...leg }, legBL: { p: [4, 8, -6], ...leg }, legBR: { p: [-4, 8, -6], ...leg },
        tail: { p: [0, 16, -9], b: [[-1, -7, -1, 2, 7, 1, '#2a201a']] },
      };
    }
    case 'sheep': {
      const leg = { b: [[-1.5, -7, -1.5, 3, 7, 3, '#3a3634']] };
      return {
        body: { p: [0, 11, 0], b: [[-4, -3, -6, 8, 7, 12, '#d8c0b0']] },
        wool: { p: [0, 11, 0], b: [[-5, -4, -7, 10, 9, 14, wool], [-3, 5, -5, 6, 1, 9, wool]] },
        head: { p: [0, 13, 6], b: [[-3, -4, 0, 6, 6, 6, '#3a3634'], [-3.5, 1, 0, 7, 2.6, 5, wool], [-3.1, -1, 3, 0.3, 1, 1.2, '#eeeeee'], [2.8, -1, 3, 0.3, 1, 1.2, '#eeeeee'], [-1, -4, 5.9, 2, 1, 0.3, '#d8a0a0']] },
        earL: { p: [3, 13, 8], parent: 'head', rel: true, b: [[0, -0.5, -1, 2.5, 1, 2, '#3a3634']] },
        earR: { p: [-3, 13, 8], parent: 'head', rel: true, b: [[-2.5, -0.5, -1, 2.5, 1, 2, '#3a3634']] },
        legFL: { p: [2.5, 7, 4.5], ...leg }, legFR: { p: [-2.5, 7, 4.5], ...leg }, legBL: { p: [2.5, 7, -4.5], ...leg }, legBR: { p: [-2.5, 7, -4.5], ...leg },
        tail: { p: [0, 12, -7], b: [[-1, -3, -1.5, 2, 3, 1.5, wool]] },
      };
    }
    case 'shade': {
      const c = '#18141e', c2 = '#241e2c', eye = '#a8f4ff';
      return {
        legL: { p: [2, 12, 0], b: [[-2, -12, -2, 4, 12, 4, c]] }, legR: { p: [-2, 12, 0], b: [[-2, -12, -2, 4, 12, 4, c]] },
        body: { p: [0, 12, 0], b: [[-4, 0, -2, 8, 13, 4, c2], [-4.5, -5, -2.5, 9, 6, 5, c], [-3, 2, -2.6, 2, 9, 0.6, '#0c0a10'], [1.5, 0, -2.6, 2, 7, 0.6, '#0c0a10']] },
        head: { p: [0, 25, 0], b: [[-4, 0, -4, 8, 8, 8, c], [-4.5, 5, -4.5, 9, 4, 9, c2], [-3, 3, 3.95, 2, 1.2, 0.3, eye, 1], [1, 3, 3.95, 2, 1.2, 0.3, eye, 1]] },
        armL: { p: [6, 23, 0], b: [[-1.5, -14, -1.5, 3, 15, 3, c], [-1.8, -15, -1.8, 3.6, 2, 3.6, '#0c0a10']] },
        armR: { p: [-6, 23, 0], b: [[-1.5, -14, -1.5, 3, 15, 3, c], [-1.8, -15, -1.8, 3.6, 2, 3.6, '#0c0a10']] },
      };
    }
    case 'thornback': {
      const c = '#3e4a3a', d = '#2a3428', bone = '#e4dcc0', red = '#ff4a2a';
      const leg = { b: [[-1.5, -5, -1.5, 3, 5, 3, d], [-1.8, -5.2, -1.2, 3.6, 1, 4, bone]] };
      return {
        body: { p: [0, 8, 0], b: [[-5, -3, -8, 10, 7, 16, c], [-4, -3.5, -6, 8, 1, 12, '#5a6a50'],
          [-0.75, 4, -6, 1.5, 3, 1.5, bone], [-0.75, 4, -3, 1.5, 4, 1.5, bone], [-0.75, 4, 0, 1.5, 4.5, 1.5, bone], [-0.75, 4, 3, 1.5, 3.5, 1.5, bone],
          [-3.5, 4, -4, 1.2, 2.5, 1.2, bone], [2.3, 4, -4, 1.2, 2.5, 1.2, bone], [-3.5, 4, 1, 1.2, 3, 1.2, bone], [2.3, 4, 1, 1.2, 3, 1.2, bone]] },
        head: { p: [0, 9, 8], b: [[-3.5, -3, 0, 7, 6, 6, '#465744'], [-2.5, -3, 5.5, 5, 3, 2, d], [-3.6, -2, 6, 1, 3, 1, bone], [2.6, -2, 6, 1, 3, 1, bone],
          [-3.6, 0.5, 4, 0.3, 1, 1.2, red, 1], [3.3, 0.5, 4, 0.3, 1, 1.2, red, 1], [-1, 3, 1, 2, 2.5, 2, bone]] },
        legFL: { p: [3.5, 5, 5], ...leg }, legFR: { p: [-3.5, 5, 5], ...leg }, legBL: { p: [3.5, 5, -5], ...leg }, legBR: { p: [-3.5, 5, -5], ...leg },
        tail: { p: [0, 9, -8], b: [[-1, -1, -5, 2, 2, 5, c], [-0.6, 0, -7, 1.2, 1.2, 2.5, bone]] },
      };
    }
    case 'monkey': {
      const c = '#6a4428', d = '#4a2e1a', tan = '#d8b48a', palm = '#3a2416';
      return {
        body: { p: [0, 7, 0], b: [[-2.5, -2, -2, 5, 6.5, 4, c], [-1.8, -1.5, 1.95, 3.6, 4.6, 0.3, tan], [-2.6, 3.5, -2.1, 5.2, 1.2, 4.2, d]] },
        head: { p: [0, 13, 0.3], b: [[-2.5, -0.5, -2.4, 5, 5, 4.8, c], [-2, 0, 2.3, 4, 3.8, 0.4, tan], [-1.5, -0.2, 2.6, 3, 1.7, 1.3, tan],
          [-0.9, 0.9, 3.85, 0.5, 0.4, 0.1, palm], [0.4, 0.9, 3.85, 0.5, 0.4, 0.1, palm], [-1, 0.1, 3.85, 2, 0.3, 0.1, '#5a2a1a'],
          [-1.7, 2.3, 2.75, 1.1, 0.9, 0.2, '#f4ead8'], [-1.4, 2.35, 2.9, 0.6, 0.7, 0.1, EYE], [0.6, 2.3, 2.75, 1.1, 0.9, 0.2, '#f4ead8'], [0.8, 2.35, 2.9, 0.6, 0.7, 0.1, EYE],
          [-2.2, 3.3, 2.5, 4.4, 0.6, 0.5, d], [-3.4, 1.4, -0.6, 1, 1.8, 1.6, tan], [2.4, 1.4, -0.6, 1, 1.8, 1.6, tan], [-1.2, 4.4, -1.6, 2.4, 0.6, 2.6, d]] },
        armL: { p: [3, 10.5, 0], b: [[-1, -9.5, -1, 2, 10, 2, c], [-1.15, -10.6, -1.15, 2.3, 1.4, 2.3, palm]] },
        armR: { p: [-3, 10.5, 0], b: [[-1, -9.5, -1, 2, 10, 2, c], [-1.15, -10.6, -1.15, 2.3, 1.4, 2.3, palm]] },
        legL: { p: [1.4, 5, 0], b: [[-1, -5, -1, 2, 5, 2, c], [-1.1, -5, -1, 2.2, 0.8, 3, palm]] },
        legR: { p: [-1.4, 5, 0], b: [[-1, -5, -1, 2, 5, 2, c], [-1.1, -5, -1, 2.2, 0.8, 3, palm]] },
        tail: { p: [0, 5.5, -2], b: [[-0.5, -0.5, -5, 1, 1, 5, c], [-0.5, -0.5, -6, 1, 4, 1, c], [-0.5, 2.5, -6, 1, 1, 2.5, c], [-0.5, 1.5, -4, 1, 2, 1, c]] },
      };
    }
    case 'villager': {
      // Three kinds of people: village folk (civ 0), cave folk (civ 1) and the advanced folk (civ 2).
      // Smooth skin and cloth (no fur grain); faces get eyes, brows, a mouth and hair.
      const [robe, trim, hat] = wool.look, skin = wool.skin, civ = wool.civ || 0, v = wool.v || 0, kid = !!wool.kid;
      const hair = ['#2a1a10', '#5a3a1a', '#c89a4a', '#1a1a1a', '#8a4a2a', '#b8b8b0', '#3a2418', '#6a2a1a'][v % 8];
      const dark = '#' + [1, 3, 5].map(i => Math.round(parseInt(skin.slice(i, i + 2), 16) * 0.78).toString(16).padStart(2, '0')).join('');
      const eyes = (iris, y = 5) => [[-3, y, 3.95, 2, 1.2, 0.2, '#f4f0ea'], [-2.2, y, 4.05, 1, 1.2, 0.2, iris], [-2.1, y + 0.3, 4.15, 0.5, 0.5, 0.1, '#101010'],
        [1, y, 3.95, 2, 1.2, 0.2, '#f4f0ea'], [1.2, y, 4.05, 1, 1.2, 0.2, iris], [1.6, y + 0.3, 4.15, 0.5, 0.5, 0.1, '#101010']];
      const iris = ['#2a5a2a', '#3a2a1a', '#2a4a7a', '#4a3a1a'][(v >> 1) % 4];
      if (civ === 1) {
        // Cave folk: fur pelts, bare arms and shins, a heavy brow, a unibrow, wild hair, a beard and a club.
        const pelt = ['#7a5530', '#8a6a40', '#5a4028', '#9a7a50'][v % 4], spot = '#4a3018', fur = '#a08050', bone = '#e8e0c8';
        const def = {
          legL: { p: [2, 12, 0], b: [[-2, -12, -2, 4, 12, 4, skin], [-2.3, -9, -2.3, 4.6, 3, 4.6, pelt], [-2.2, -12, -2.4, 4.4, 1.5, 4.8, dark]] },
          legR: { p: [-2, 12, 0], b: [[-2, -12, -2, 4, 12, 4, skin], [-2.3, -9, -2.3, 4.6, 3, 4.6, pelt], [-2.2, -12, -2.4, 4.4, 1.5, 4.8, dark]] },
          body: { p: [0, 12, 0], b: [[-4, 0, -3, 8, 12, 6, skin], [-4.3, -5, -3.3, 8.6, 13, 6.6, pelt], [-4.6, -6, -3.6, 9.2, 2, 7.2, fur],
            [-3, 3, 3.35, 2, 2, 0.2, spot], [1, 6, 3.35, 2.5, 1.5, 0.2, spot], [-2, -3, 3.35, 1.5, 1.5, 0.2, spot], [2, -2, -3.4, 2, 2, 0.2, spot],
            [-4.4, 8, -3.4, 3, 4, 6.8, skin], // one bare shoulder
            [-2.5, 10.4, 3.3, 5, 0.5, 0.4, '#5a3a20'], [-2, 9.2, 3.45, 1, 1.4, 0.4, bone], [-0.5, 8.8, 3.45, 1, 1.8, 0.4, bone], [1, 9.2, 3.45, 1, 1.4, 0.4, bone]] },
          head: { p: [0, 24, 0], b: [[-4, 0, -4, 8, 10, 8, skin], [-4.2, 6.2, 3.7, 8.4, 1.6, 1.4, dark], [-3.4, 7.6, 4.6, 6.8, 0.8, 0.5, hair], // brow ridge + unibrow
            [-1.5, 2.5, 3.9, 3, 3, 1.8, dark], [-2, 1.2, 4, 4, 0.7, 0.2, '#5a2a1a'], [0.6, 1.3, 4.15, 0.8, 0.7, 0.15, '#f0ead0'],
            ...eyes('#2a1a10', 5).map(b => (b[1] = 5.1, b)),
            [-4.6, 8.4, -4.6, 9.2, 2.6, 9.2, hair], [-3.6, 10.6, -3.4, 3, 1.6, 3, hair], [0.8, 10.8, -2, 3, 1.4, 3.2, hair], [-1.4, 11, 0.6, 2.6, 1.2, 2.8, hair],
            [-4.8, 2, -4.4, 1, 7, 7.5, hair], [3.8, 2, -4.4, 1, 7, 7.5, hair], [-4.4, -1, -4.8, 8.8, 9.5, 1.2, hair],
            ...(kid ? [] : [[-3.4, -2.4, 3.4, 6.8, 3.6, 1.4, hair], [-4.1, 0, 3, 1, 3, 1.4, hair], [3.1, 0, 3, 1, 3, 1.4, hair]])] },
          armL: { p: [6, 22, 0], b: [[-2, -10, -2, 4, 12, 4, skin], [-2.2, -8, -2.2, 4.4, 1.4, 4.4, pelt], [-2, -11, -2, 4, 2, 4, dark]] },
          armR: { p: [-6, 22, 0], b: [[-2, -10, -2, 4, 12, 4, skin], [-2.2, -8, -2.2, 4.4, 1.4, 4.4, pelt], [-2, -11, -2, 4, 2, 4, dark],
            ...(kid ? [] : [[-0.9, -11.5, -1, 1.8, 1.8, 7, '#6a4a2a'], [-1.8, -12.4, 5, 3.6, 3.6, 4.4, '#7a5a34'], [-1.2, -9.8, 6, 0.8, 0.8, 1.6, bone]])] },
        };
        if (wool.prof === 'cleric') def.head.b.push([-3, 10.5, -3, 6, 3, 6, bone], [-2.2, 11, 2.9, 1.2, 1.2, 0.3, '#151515'], [1, 11, 2.9, 1.2, 1.2, 0.3, '#151515'], [-0.4, 13, -0.5, 0.8, 4, 0.8, '#c84030'], [1.2, 13, -1, 0.8, 3, 0.8, '#3a8a40']);
        return def;
      }
      if (civ === 2) {
        // Advanced folk: sleek two-tone suits, glowing trim and a visor, an earpiece, a holo-pad on the wrist.
        const glow = { farmer: '#5aff8a', smith: '#ff9a3a', librarian: '#5ac8ff', cleric: '#ff6ad0', shepherd: '#b0ff5a', baker: '#ffe05a', fisher: '#40f0e0', kid: '#b070ff' }[wool.prof] || '#5ac8ff';
        const suit = v % 2 ? '#e8ecf0' : '#d8dee8', core = '#262c3a', sleek = ['#1a1a20', '#e8e8f0', '#3a2a5a', '#2a3a4a'][v % 4];
        return {
          legL: { p: [2, 12, 0], b: [[-2, -12, -2, 4, 12, 4, core], [1.6, -11, -0.4, 0.5, 10, 0.8, glow, 1], [-2.2, -12, -2.5, 4.4, 2.6, 5, suit]] },
          legR: { p: [-2, 12, 0], b: [[-2, -12, -2, 4, 12, 4, core], [-2.1, -11, -0.4, 0.5, 10, 0.8, glow, 1], [-2.2, -12, -2.5, 4.4, 2.6, 5, suit]] },
          body: { p: [0, 12, 0], b: [[-4, 0, -2.8, 8, 12, 5.6, core], [-4.2, 3, -3, 8.4, 9, 6, suit], [-4.25, -0.2, -3.05, 8.5, 1, 6.1, glow, 1],
            [-1, 6, 3.05, 2, 2, 0.15, glow, 1], [-3.4, 4, 3.05, 0.4, 7, 0.1, glow, 1], [3, 4, 3.05, 0.4, 7, 0.1, glow, 1],
            [-4.6, 10, -3.2, 2.4, 2.4, 6.4, suit], [2.2, 10, -3.2, 2.4, 2.4, 6.4, suit], [-2.5, 11, 2.95, 5, 1, 0.2, core]] },
          head: { p: [0, 24, 0], b: [[-4, 0, -4, 8, 10, 8, skin], [-1, 2.5, 3.9, 2, 2.5, 1.3, skin], [-1.4, 1.5, 4, 2.8, 0.5, 0.15, '#6a3a3a'],
            ...eyes('#4ae0ff'), [-4.2, 4.6, 3.95, 8.4, 2, 0.4, glow, 1], [-4.25, 4.6, -1, 0.3, 2, 5, core], [3.95, 4.6, -1, 0.3, 2, 5, core],
            [-4.2, 8.6, -4.2, 8.4, 1.4, 8.4, sleek], [-4.25, 4, -4.3, 8.5, 6, 1, sleek], [-4.2, 8.3, 3.6, 5, 1, 0.8, sleek],
            [4, 3, 0, 0.8, 2, 1.6, core], [4.3, 5, 0.5, 0.3, 4, 0.3, core], [4.2, 9, 0.4, 0.5, 0.5, 0.5, glow, 1]] },
          armL: { p: [6, 22, 0], b: [[-2, -10, -2, 4, 12, 4, suit], [-2.1, -8.5, -2.1, 4.2, 1, 4.2, glow, 1], [-2, -11, -2, 4, 2.5, 4, core], [-0.5, -9, 2.05, 2.5, 1.6, 0.4, '#101820'], [-0.3, -8.8, 2.4, 2.1, 1.2, 0.1, glow, 1]] },
          armR: { p: [-6, 22, 0], b: [[-2, -10, -2, 4, 12, 4, suit], [-2.1, -8.5, -2.1, 4.2, 1, 4.2, glow, 1], [-2, -11, -2, 4, 2.5, 4, core]] },
        };
      }
      const shoe = '#2a2018', pants = ['#3a3028', '#4a4038', '#2e3440'][v % 3];
      const def = {
        legL: { p: [2, 12, 0], b: [[-2, -12, -2, 4, 12, 4, pants], [-2.2, -12, -2.4, 4.4, 2, 4.8, shoe]] },
        legR: { p: [-2, 12, 0], b: [[-2, -12, -2, 4, 12, 4, pants], [-2.2, -12, -2.4, 4.4, 2, 4.8, shoe]] },
        body: { p: [0, 12, 0], b: [[-4, 0, -3, 8, 12, 6, robe], [-4.5, -7, -3.5, 9, 7, 7, robe], [-4.6, 0, -3.6, 9.2, 1.2, 7.2, trim], [-1, 2, 2.9, 2, 9, 0.3, trim],
          [-0.7, 0.1, 3.65, 1.4, 1, 0.2, '#d8c070'], [-2.5, 11, 2.9, 5, 1, 0.4, trim], [-4.55, -7, 3.4, 9.1, 0.8, 0.2, trim]] },
        head: { p: [0, 24, 0], b: [[-4, 0, -4, 8, 10, 8, skin], [-1, 2.5, 3.9, 2, 3, 1.6, skin], [-1, 2.4, 5.4, 2, 1, 0.2, dark], [-1.5, 1.3, 4, 3, 0.55, 0.15, '#7a3a2a'],
          ...eyes(iris), [-3.2, 6.5, 4.0, 2.4, 0.6, 0.2, hair], [0.8, 6.5, 4.0, 2.4, 0.6, 0.2, hair],
          [-4.25, 8.5, -4.25, 8.5, 1.8, 8.5, hair], [-4.25, v % 3 === 0 ? -1 : 3, -4.3, 8.5, v % 3 === 0 ? 11 : 7, 1.2, hair],
          [-4.3, 5, -4.2, 0.6, 4.5, 6, hair], [3.7, 5, -4.2, 0.6, 4.5, 6, hair], [-4.2, 8, 3.7, 6, 1, 0.6, hair]] },
        armL: { p: [6, 22, 0], b: [[-2, -10, -2, 4, 12, 4, robe], [-2.1, -9, -2.1, 4.2, 1, 4.2, trim], [-2, -11, -2, 4, 2, 4, skin]] },
        armR: { p: [-6, 22, 0], b: [[-2, -10, -2, 4, 12, 4, robe], [-2.1, -9, -2.1, 4.2, 1, 4.2, trim], [-2, -11, -2, 4, 2, 4, skin]] },
      };
      if (!kid && v % 4 === 1) def.head.b.push([-2, 1.9, 4, 4, 0.7, 0.3, hair], [-2.5, -0.3, 3.6, 5, 2.2, 0.8, hair]); // moustache + beard
      if (hat) def.head.b.push([-4.6, 9, -4.6, 9.2, 2, 9.2, hat], [-3, 11, -3, 6, 1.5, 6, hat]);
      return def;
    }
    case 'alien': {
      // A classic slender grey: big domed head, huge almond eyes, thin neck, narrow shoulders,
      // long thin arms with three long fingers, a slim waist and thin backward-kneed legs.
      const [g, g2] = ALIEN_COLORS[(wool && wool.alienCol) || 0], eye = '#3a0610', suit = '#2e3050', suit2 = '#44486e', gold = '#e0c040';
      const leg = s => ({ b: [[-0.9, -4, -0.9, 1.8, 4, 1.8, suit], [-0.75, -7.5, -1.5, 1.5, 4, 1.5, g2], [-0.6, -10, -0.6, 1.2, 3, 1.2, g2], [-0.85, -8, -1.6, 1.7, 1.2, 1.7, g],
        [-1.2, -10, -0.8, 2.4, 0.7, 2, g2], [-1.4 * s - 0.2, -10, 1, 0.6, 0.6, 1.6, g2], [-0.3, -10, 1.1, 0.6, 0.6, 1.8, g2], [1.4 * s - 0.4, -10, 1, 0.6, 0.6, 1.6, g2]] });
      const fingers = [[-0.75, -13.6, -0.35, 0.4, 2.4, 0.4, g], [-0.2, -14.1, -0.1, 0.4, 2.9, 0.4, g], [0.35, -13.6, -0.35, 0.4, 2.4, 0.4, g], [-0.2, -12.6, 0.45, 0.35, 1.4, 0.35, g]];
      const arm = [[-0.75, -4.5, -0.75, 1.5, 5, 1.5, suit2], [-0.5, -8, -0.5, 1, 3.6, 1, g], [-0.55, -11, -0.55, 1.1, 3.2, 1.1, g], [-0.7, -7.5, -0.7, 1.4, 1, 1.4, g2],
        [-0.8, -12.2, -0.6, 1.6, 1.4, 1.3, g], ...fingers];
      return {
        lids: { p: [0, 25.7, 3.0], parent: 'head', rel: true, b: [[-3.9, -1.2, 0, 2.9, 1.3, 0.45, g2], [1, -1.2, 0, 2.9, 1.3, 0.45, g2], [-3.9, -1.25, 0.4, 2.9, 0.15, 0.1, '#2a2a2a'], [1, -1.25, 0.4, 2.9, 0.15, 0.1, '#2a2a2a']] },
        legL: { p: [1.2, 10, 0], ...leg(1) },
        legR: { p: [-1.2, 10, 0], ...leg(-1) },
        body: { p: [0, 10, 0], b: [[-2.2, 0, -1.4, 4.4, 1.8, 2.8, suit], [-1.4, 1.8, -1.1, 2.8, 2.6, 2.2, suit], [-1.7, 1.2, -1.2, 3.4, 0.8, 2.4, gold],
          [-2.4, 4.2, -1.5, 4.8, 3.6, 3, suit2], [-2.8, 6.8, -1.3, 5.6, 1.2, 2.6, suit2], [-0.8, 5, 1.45, 1.6, 1.6, 0.3, '#7affd0', 1],
          [-2.5, 4.5, 1.4, 0.4, 3, 0.2, gold], [2.1, 4.5, 1.4, 0.4, 3, 0.2, gold], [-0.5, 8, -0.5, 1, 1.6, 1, g]] },
        head: { p: [0, 19.4, 0], b: [
          [-0.5, -0.6, -0.6, 1, 1.4, 1, g],                 // neck
          [-1.3, 0.6, -0.6, 2.6, 1.4, 2.6, g],              // narrow chin
          [-2.4, 1.6, -1.6, 4.8, 2, 4.4, g],                // lower face
          [-3.4, 3.4, -2.6, 6.8, 2.4, 5.6, g],              // cheeks / eye line
          [-4.2, 5.6, -3.6, 8.4, 2.6, 7, g],                // cranium
          [-4.4, 7.8, -4.2, 8.8, 1.8, 7.8, g],              // dome
          [-3.8, 9.4, -3.8, 7.6, 1, 6.8, g], [-2.8, 10.2, -3, 5.6, 0.7, 5, g],
          [-4.25, 5.8, -3.4, 0.3, 2, 5, g2], [3.95, 5.8, -3.4, 0.3, 2, 5, g2], [-2.4, 1.6, 2.65, 4.8, 0.5, 0.2, g2], // shading creases
          // big almond eyes, slanted up toward the temples
          [-3.3, 3.6, 2.95, 2.4, 1.4, 0.35, eye], [-3.6, 4.6, 2.9, 2.2, 1.3, 0.35, eye], [-1.6, 3.3, 2.95, 1, 1, 0.35, eye],
          [0.9, 3.6, 2.95, 2.4, 1.4, 0.35, eye], [1.4, 4.6, 2.9, 2.2, 1.3, 0.35, eye], [0.6, 3.3, 2.95, 1, 1, 0.35, eye],
          [-3, 4.9, 3.25, 0.5, 0.3, 0.1, '#ffd0d0', 1], [2.4, 4.9, 3.25, 0.5, 0.3, 0.1, '#ffd0d0', 1],
          // red, bloodshot rims and veins, with pinprick dark pupils... he is very relaxed
          [-3.7, 3.45, 2.92, 2.9, 0.3, 0.35, '#c42a36'], [0.8, 3.45, 2.92, 2.9, 0.3, 0.35, '#c42a36'], [-3.75, 3.6, 2.9, 0.3, 1.6, 0.35, '#c42a36'], [3.45, 3.6, 2.9, 0.3, 1.6, 0.35, '#c42a36'],
          [-2.9, 3.9, 3.27, 1.2, 0.12, 0.05, '#ff4a5a', 1], [-2.2, 4.2, 3.27, 0.12, 0.6, 0.05, '#ff4a5a', 1], [1.6, 3.9, 3.27, 1.2, 0.12, 0.05, '#ff4a5a', 1], [2.2, 4.1, 3.27, 0.12, 0.7, 0.05, '#ff4a5a', 1],
          [-2.4, 4.0, 3.28, 0.5, 0.5, 0.05, '#000000'], [1.8, 4.0, 3.28, 0.5, 0.5, 0.05, '#000000'],
          [-1.3, 3.15, 2.96, 0.6, 0.25, 0.1, '#8a3a4a'], [0.7, 3.15, 2.96, 0.6, 0.25, 0.1, '#8a3a4a'], // puffy bags under the eyes
          [-0.35, 2.9, 2.95, 0.25, 0.3, 0.2, g2], [0.1, 2.9, 2.95, 0.25, 0.3, 0.2, g2], // nostrils
          [-0.8, 2.0, 2.75, 1.6, 0.3, 0.2, '#1e3a1e'],      // small mouth
          [-0.3, 10.6, -0.3, 0.6, 2.6, 0.6, g2], [-0.8, 13, -0.8, 1.6, 1.6, 1.6, '#ff6ad8', 1]] }, // antenna
        armL: { p: [3.2, 17.4, 0], b: arm.slice() },
        // Right arm has a real elbow so he can bring the joint to his lips.
        armR: { p: [-3.2, 17.4, 0], b: [[-0.75, -4.5, -0.75, 1.5, 5, 1.5, suit2], [-0.5, -6.7, -0.5, 1, 2.4, 1, g]] },
        foreR: { p: [-3.2, 10.8, 0], parent: 'armR', rel: true, b: [[-0.7, -0.9, -0.7, 1.4, 1, 1.4, g2], [-0.55, -4.4, -0.55, 1.1, 4.5, 1.1, g], [-0.8, -5.6, -0.6, 1.6, 1.4, 1.3, g],
          ...fingers.map(([x, y, z, w, h, d, c]) => [x, y + 6.6, z, w, h, d, c])] },
        // The joint, pinched between his fingers (pivot at the crutch): cardboard crutch, hand-rolled paper that
        // widens toward the lit end, a glued seam, herb packed at the tip, then a growing ash cone around a live ember.
        joint: { p: [-3.2, 5.05, 0.3], parent: 'foreR', rel: true, b: [
          [-0.33, -0.33, 0, 0.66, 0.66, 1.1, '#d8c090'], [-0.2, -0.05, -0.01, 0.4, 0.1, 0.05, '#a88850'], [-0.36, -0.36, 0.85, 0.72, 0.72, 0.25, '#e8dcc0'],
          [-0.38, -0.38, 1.1, 0.76, 0.76, 1.3, '#f6f2ea'], [-0.43, -0.43, 2.4, 0.86, 0.86, 1.3, '#f2eee4'], [-0.49, -0.49, 3.7, 0.98, 0.98, 1.0, '#eee8dc'],
          [-0.08, 0.38, 1.1, 0.16, 0.06, 3.6, '#d8d0c0'], [-0.2, -0.48, 2.7, 0.3, 0.05, 0.3, '#c8b890'], [0.1, -0.51, 3.9, 0.3, 0.05, 0.4, '#b8a880'],
          [-0.42, -0.42, 4.68, 0.84, 0.84, 0.12, '#5a7a2a'], [-0.3, -0.25, 4.72, 0.25, 0.25, 0.1, '#8aaa3a'], [0.05, -0.05, 4.72, 0.2, 0.2, 0.1, '#7a5a2a'], [-0.1, 0.15, 4.72, 0.22, 0.2, 0.1, '#9aba4a']] },
        ash: { p: [-3.2, 5.05, 5.05], parent: 'joint', rel: true, b: [[-0.47, -0.47, 0, 0.94, 0.94, 0.6, '#8e8c88'], [-0.4, 0.38, 0.1, 0.5, 0.1, 0.4, '#bcbab4'], [-0.3, -0.48, 0.2, 0.4, 0.1, 0.3, '#6a6864']] },
        ember: { p: [-3.2, 5.05, 5.05], parent: 'joint', rel: true, b: [[-0.36, -0.36, 0.02, 0.72, 0.72, 0.62, '#ff4a0a', 1], [-0.2, -0.2, 0.6, 0.4, 0.4, 0.06, '#ffc040', 1]] },
      };
    }
    case 'bunny': return {
      body: { p: [0, 3, 0], b: [[-3, 0, -4, 6, 5, 8, '#b89474'], [-2, 0.2, -2, 4, 1, 5, '#d8c4ac']] },
      head: { p: [0, 6.5, 4], b: [[-2.5, -1, 0, 5, 5, 4, '#c09c7c'], [-0.5, 1, 3.9, 1, 1, 0.6, '#e090a0'], [-2.6, 2, 1.5, 0.3, 1.2, 1.2, EYE], [2.3, 2, 1.5, 0.3, 1.2, 1.2, EYE], [-1.5, -1, 3, 3, 1, 1.2, '#e8dccc']] },
      earL: { p: [1.2, 10.5, 5.5], parent: 'head', rel: true, b: [[-0.75, 0, -0.5, 1.5, 5, 1, '#c09c7c'], [-0.4, 0.5, 0.45, 0.8, 4, 0.2, '#e8b0b8']] },
      earR: { p: [-1.2, 10.5, 5.5], parent: 'head', rel: true, b: [[-0.75, 0, -0.5, 1.5, 5, 1, '#c09c7c'], [-0.4, 0.5, 0.45, 0.8, 4, 0.2, '#e8b0b8']] },
      tail: { p: [0, 5, -4], b: [[-1.5, -1.5, -2, 3, 3, 2, '#ffffff']] },
      legBL: { p: [2.2, 2, -2.5], b: [[-1, -2, -2, 2, 2, 5, '#a88464']] },
      legBR: { p: [-2.2, 2, -2.5], b: [[-1, -2, -2, 2, 2, 5, '#a88464']] },
      legFL: { p: [1.5, 3, 2.5], b: [[-0.75, -3, -0.75, 1.5, 3, 1.5, '#a88464']] },
      legFR: { p: [-1.5, 3, 2.5], b: [[-0.75, -3, -0.75, 1.5, 3, 1.5, '#a88464']] },
    };
  }
}

export const MOB_INFO = {
  hen: { hp: 4, speed: 1.5, w: 0.45, h: 0.75, sound: [880, 0.09, 'square'] },
  boar: { hp: 10, speed: 2.0, w: 0.85, h: 0.9, ride: true, seat: 1.0, sound: [110, 0.25, 'sawtooth'] },
  yak: { hp: 14, speed: 1.6, w: 1.1, h: 1.45, ride: true, seat: 1.6, sound: [75, 0.5, 'sawtooth'] },
  sheep: { hp: 8, speed: 1.7, w: 0.85, h: 1.25, sound: [320, 0.35, 'square'] },
  bunny: { hp: 3, speed: 3.4, w: 0.45, h: 0.55, hop: true, sound: [1400, 0.05, 'sine'] },
  shade: { hp: 16, speed: 2.6, w: 0.6, h: 2.05, hostile: true, humanoid: true, dmg: 3, sound: [70, 0.6, 'sawtooth'] },
  thornback: { hp: 22, speed: 1.9, w: 0.95, h: 1.0, hostile: true, dmg: 5, sound: [55, 0.45, 'square'] },
  villager: { hp: 20, speed: 1.4, w: 0.6, h: 1.95, humanoid: true, npc: true, sound: [230, 0.16, 'triangle'] },
  alien: { hp: 60, speed: 1.0, w: 0.6, h: 1.75, humanoid: true, npc: true, sound: [700, 0.18, 'sine'] },
  deer: { hp: 10, speed: 2.4, w: 0.7, h: 1.45, sound: [520, 0.14, 'triangle'] },
  fox: { hp: 8, speed: 2.6, w: 0.5, h: 0.7, sound: [1100, 0.1, 'triangle'] },
  frog: { hp: 3, speed: 2.0, w: 0.4, h: 0.35, hop: true, swims: true, sound: [180, 0.08, 'square'] },
  turtle: { hp: 12, speed: 0.7, w: 0.75, h: 0.45, swims: true, sound: [140, 0.1, 'sine'] },
  camel: { hp: 16, speed: 1.5, w: 1.1, h: 1.95, ride: true, seat: 1.75, sound: [95, 0.55, 'sawtooth'] },
  penguin: { hp: 6, speed: 1.2, w: 0.45, h: 0.85, swims: true, sound: [620, 0.12, 'square'] },
  fish: { hp: 2, speed: 1.8, w: 0.3, h: 0.35, swim: true, sound: null },
  butterfly: { hp: 1, speed: 1.6, w: 0.35, h: 0.25, fly: true, sound: null },
  monkey: { hp: 8, speed: 2.4, w: 0.5, h: 0.95, sound: [780, 0.07, 'square'] },
};
const MEAT = { hen: [1, 1], boar: [1, 3], yak: [2, 3], sheep: [1, 2], bunny: [1, 1], thornback: [1, 2], deer: [1, 3], camel: [2, 3], penguin: [1, 1], fish: [1, 1] };

const FACES = [
  [[1, 0, 0], [[1, 1, 1], [1, 0, 1], [1, 0, 0], [1, 1, 0]]], [[-1, 0, 0], [[0, 1, 0], [0, 0, 0], [0, 0, 1], [0, 1, 1]]],
  [[0, 1, 0], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]]], [[0, -1, 0], [[0, 0, 1], [0, 0, 0], [1, 0, 0], [1, 0, 1]]],
  [[0, 0, 1], [[0, 1, 1], [0, 0, 1], [1, 0, 1], [1, 1, 1]]], [[0, 0, -1], [[1, 1, 0], [1, 0, 0], [0, 0, 0], [0, 1, 0]]],
];
const _col = new THREE.Color();
// A shared 16x16 pixel "fur" texture (1 texel = 1 model pixel) that multiplies each box's colour,
// so hides, feathers and shells get grain and flecks instead of flat fills.
const furTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 16;
  const g = c.getContext('2d'); let seed = 1337;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const strand = Array.from({ length: 16 }, () => rnd() * 0.08);
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    let v = 0.9 + (rnd() - 0.5) * 0.12 - strand[x] + ((x + y * 3) % 7 === 0 ? 0.06 : 0);
    if (rnd() < 0.06) v -= 0.12; // dark flecks
    if (rnd() < 0.04) v += 0.08; // light hairs
    const k = Math.round(Math.max(0.6, Math.min(1, v)) * 255);
    g.fillStyle = `rgb(${k},${k},${k})`; g.fillRect(x, y, 1, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
function partGeometry(boxes) {
  const pos = [], nor = [], col = [], uv = [], idx = [];
  for (const [x, y, z, w, h, d, c] of boxes) {
    _col.set(c);
    const ox = (x * 7.3 + z * 3.1) % 16, oy = (y * 5.7 + z * 2.3) % 16; // vary the grain per box
    for (const [n, corners] of FACES) {
      const b = pos.length / 3;
      for (const [cx, cy, cz] of corners) {
        const px = x + cx * w, py = y + cy * h, pz = z + cz * d;
        pos.push(px, py, pz); nor.push(...n);
        // Fake ambient occlusion: undersides and the lower edges of sides are darker, tops a touch brighter.
        const sh = n[1] < 0 ? 0.68 : n[1] > 0 ? 1.06 : (h > 1.2 ? 0.8 + 0.22 * cy : 0.92 + 0.08 * cy);
        col.push(Math.min(1, _col.r * sh), Math.min(1, _col.g * sh), Math.min(1, _col.b * sh));
        const [u, v] = n[0] ? [pz, py] : n[1] ? [px, pz] : [px, py];
        uv.push((u + ox) / 16, (v + oy) / 16);
      }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const geoCache = new Map();
const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
function buildModel(type, woolIdx, look) {
  const wool = look || (WOOL_COLORS[woolIdx || 0] || WOOL_COLORS[0])[0];
  const d = defs(type, wool, woolIdx || 0);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: type === 'alien' || type === 'villager' ? null : furTex }); // people have smooth skin and cloth
  const root = new THREE.Group(), inner = new THREE.Group();
  inner.scale.setScalar(PXM); root.add(inner);
  const parts = {};
  for (const [name, def] of Object.entries(d)) {
    const key = type + name + (look ? JSON.stringify(look) : ':' + (woolIdx || 0));
    let geo = geoCache.get(key), geoG = geoCache.get(key + '#g');
    if (!geo) {
      geo = partGeometry(def.b.filter(b => !b[7])); geoCache.set(key, geo);
      const gl = def.b.filter(b => b[7]); geoG = gl.length ? partGeometry(gl) : null; geoCache.set(key + '#g', geoG);
    }
    const pivot = new THREE.Group();
    pivot.add(new THREE.Mesh(geo, mat));
    if (geoG) pivot.add(new THREE.Mesh(geoG, glowMat));
    parts[name] = pivot;
    pivot.userData.def = def;
  }
  for (const [name, def] of Object.entries(d)) {
    const pv = parts[name];
    if (def.parent) {
      const pp = d[def.parent].p;
      pv.position.set(def.p[0] - pp[0], def.p[1] - pp[1], def.p[2] - pp[2]);
      parts[def.parent].add(pv);
    } else { pv.position.set(...def.p); inner.add(pv); }
    pv.userData.rest = pv.position.clone();
  }
  return { root, inner, parts, mat };
}

// ---------- Mob ----------
let NEXT_ID = 1, HERD_ID = 1;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export class Mob {
  constructor(type, x, y, z, o = {}) {
    this.id = o.id ?? NEXT_ID++;
    if (this.id >= NEXT_ID) NEXT_ID = this.id + 1;
    this.type = type; this.info = MOB_INFO[type];
    this.woolIdx = o.woolIdx ?? (type === 'sheep' ? (Math.random() < 0.8 ? 0 : 1 + Math.floor(Math.random() * 3))
      : type === 'deer' ? (Math.random() < 0.35 ? 1 : 0) : type === 'fish' ? Math.floor(Math.random() * FISH_COLS.length)
      : type === 'butterfly' ? Math.floor(Math.random() * FLY_COLS.length) : 0);
    // Villagers get a deterministic look from their id (profession, skin); kids are small.
    let look = null;
    if (type === 'villager') {
      const PROFS = Object.keys(VILLAGER_LOOKS);
      // woolIdx packs civ*64 + profession*8 + skin, so other players see the same person.
      if (o.prof) this.woolIdx = (o.civ || 0) * 64 + PROFS.indexOf(o.prof) * 8 + (o.skin ?? 0);
      this.civ = Math.floor(this.woolIdx / 64) % 3; const rem = this.woolIdx % 64;
      this.prof = PROFS[Math.floor(rem / 8)] || 'farmer'; const sk = rem % 8; this.vid = o.vid || null; this.kid = this.prof === 'kid';
      this.home = o.home || null; this.sq = o.sq || null;
      const v = (hashS(this.vid || String(this.id)) >>> 3) % 8;
      look = { look: VILLAGER_LOOKS[this.prof] || VILLAGER_LOOKS.farmer, skin: SKINS[sk % SKINS.length], kid: this.kid, civ: this.civ, prof: this.prof, v };
    }
    if (type === 'alien') { this.vid = o.vid || 'alien'; look = { alienCol: this.woolIdx % 5 }; }
    const m = buildModel(type, this.woolIdx, look);
    Object.assign(this, { root: m.root, inner: m.inner, parts: m.parts, mat: m.mat });
    this.pos = new THREE.Vector3(x, y, z); this.vel = new THREE.Vector3(); this.target = this.pos.clone();
    this.yaw = o.yaw ?? Math.random() * Math.PI * 2; this.headYaw = 0; this.headPitch = 0;
    this.hp = this.info.hp; this.baby = !!o.baby; this.growT = o.growT ?? (this.baby ? 180 : 0);
    this.sheared = !!o.sheared; this.state = 'idle'; this.timer = 1 + Math.random() * 3; this.goal = null;
    this.love = 0; this.loveCD = 0; this.eggT = 60 + Math.random() * 90; this.hurtT = 0; this.deadT = -1;
    this.onGround = false; this.rider = null; this.fleeFrom = null; this.lookAt = null; this.soundT = 5 + Math.random() * 15;
    // animation state
    this.phase = Math.random() * 10; this.amt = 0; this.age = Math.random() * 100; this.speedVis = 0;
    this.hop = 0; this.squash = 0; this.earT = 0; this.earL = 0; this.earR = 0; this.tailT = 0; this.wingFlap = 0; this.peckT = 0; this.spawnPop = o.pop ? 0 : 1;
    this.netState = 0; this.prevPos = this.pos.clone(); this.herd = o.herd || 0; this.status = {}; this.tame = false; this.zig = 0; this.sleepAmt = 0;
    if (this.kid) { this.baby = true; this.growT = Infinity; }
    if (this.info.hostile) { this.state = 'prowl'; this.atkCD = 0; }
    this.applyLook();
  }
  get scale() { return this.baby ? 0.55 : 1; }
  get w() { return this.info.w * this.scale; }
  get h() { return this.info.h * this.scale; }
  applyLook() {
    if (this.parts.wool) this.parts.wool.visible = !this.sheared;
    if (this.parts.head) this.parts.head.scale.setScalar(this.baby ? 1.45 : 1);
  }
  dispose() { this.root.traverse(o => { if (o.isMesh) { /* geometry is cached/shared */ } }); this.mat.dispose(); }

  // ---------- physics ----------
  collides(world, x, y, z) {
    const hw = this.w / 2, h = this.h;
    for (let yy = Math.floor(y); yy <= Math.floor(y + h - 1e-3); yy++)
      for (let zz = Math.floor(z - hw); zz <= Math.floor(z + hw - 1e-3); zz++)
        for (let xx = Math.floor(x - hw); xx <= Math.floor(x + hw - 1e-3); xx++)
          if (world.isSolid(xx, yy, zz)) return true;
    return false;
  }
  physics(dt, world, wantX, wantZ, speed) {
    const p = this.pos, v = this.vel;
    const inWater = world.getBlock(Math.floor(p.x), Math.floor(p.y + 0.3), Math.floor(p.z)) === B.WATER;
    const k = Math.min(1, dt * (this.onGround ? 10 : inWater ? 4 : 2));
    v.x += (wantX * speed - v.x) * k; v.z += (wantZ * speed - v.z) * k;
    if (inWater) { v.y += 14 * dt; v.y = Math.min(v.y, 1.6); v.y *= 0.95; }
    else v.y -= 26 * dt;
    let blocked = false;
    const tryMove = (axis, amt) => {
      const old = p[axis]; p[axis] += amt;
      if (this.collides(world, p.x, p.y, p.z)) { p[axis] = old; return true; }
      return false;
    };
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) * dt / 0.3));
    this.onGround = false;
    for (let i = 0; i < steps; i++) {
      if (tryMove('x', v.x * dt / steps)) { blocked = true; v.x = 0; }
      if (tryMove('z', v.z * dt / steps)) { blocked = true; v.z = 0; }
      if (tryMove('y', v.y * dt / steps)) { if (v.y < 0) { this.onGround = true; p.y = Math.floor(p.y + 0.01); if (this.collides(world, p.x, p.y, p.z)) p.y += 1; } v.y = 0; }
    }
    if (!this.onGround && v.y === 0 && this.collides(world, p.x, p.y - 0.05, p.z)) this.onGround = true;
    // Step up only onto a real one-block ledge with room above it; never hop at walls over and over.
    this.jumpCD = Math.max(0, (this.jumpCD || 0) - dt);
    if (blocked && this.onGround && (wantX || wantZ)) {
      const l = Math.hypot(wantX, wantZ) || 1, r = this.w / 2 + 0.35;
      const ax = Math.floor(p.x + wantX / l * r), az = Math.floor(p.z + wantZ / l * r), fy = Math.floor(p.y + 0.01), hh = Math.ceil(this.h);
      let room = !world.isSolid(Math.floor(p.x), fy + hh, Math.floor(p.z));
      for (let k = 1; k <= hh; k++) if (world.isSolid(ax, fy + k, az)) room = false;
      const ledge = world.isSolid(ax, fy, az) && room;
      // v = 8.4 peaks at ~1.35 blocks (gravity 26), enough to clear a full block; the old 7.2 peaked just
      // under 1 block, so mobs bounced against every step forever. If a hop still fails, give up after two
      // tries and let the AI pick another way instead of bouncing in place.
      if (ledge && this.jumpCD <= 0 && (this.hopFails || 0) < 2) { v.y = 8.4; this.jumpCD = 0.5; this.hopFails = (this.hopFails || 0) + 1; }
      else this.stuckT = (this.stuckT || 0) + dt * (ledge ? 2 : 1);
      if ((this.hopFails || 0) >= 2 && this.jumpCD <= 0) { this.stuckT = Math.max(this.stuckT || 0, 1); this.hopFails = 0; this.jumpCD = 2.5; }
      this.clearT = 0;
    } else if (!blocked) {
      this.stuckT = Math.max(0, (this.stuckT || 0) - dt);
      if (this.onGround && (this.clearT = (this.clearT || 0) + dt) > 0.4) this.hopFails = 0; // made it over
    }
    if (p.y < -30) this.deadT = 0.9;
    return blocked;
  }
  // Free 3D movement for swimmers (kept inside water) and fliers.
  move3(dt, world, ai, inWater) {
    const v = this.vel, p = this.pos, k = Math.min(1, dt * 3);
    v.x += (ai.wantX * ai.speed - v.x) * k; v.y += ((ai.wantY || 0) * ai.speed - v.y) * k; v.z += (ai.wantZ * ai.speed - v.z) * k;
    const ok = () => !this.collides(world, p.x, p.y, p.z) && (!inWater || world.getBlock(Math.floor(p.x), Math.floor(p.y + this.h * 0.5), Math.floor(p.z)) === B.WATER);
    let blocked = false;
    for (const ax of ['x', 'y', 'z']) { const o = p[ax]; p[ax] += v[ax] * dt; if (!ok()) { p[ax] = o; v[ax] *= -0.3; blocked = true; } }
    this.onGround = false;
    this.stuckT = blocked ? (this.stuckT || 0) + dt : 0;
    if (blocked && this.stuckT > 0.5) { this.goal = null; this.stuckT = 0; }
    if (p.y < -30) this.deadT = 0.9;
  }
  // Is it safe to walk toward (x,z)? Avoid water and big drops.
  safeAt(world, x, z) {
    const bx = Math.floor(x), bz = Math.floor(z);
    let y = Math.floor(this.pos.y);
    for (let d = 0; d < 4; d++) {
      const id = world.getBlock(bx, y - 1 - d, bz);
      if (id === B.WATER) return !!this.info.swims;
      if (SOLID[id]) return true;
    }
    return false;
  }
}

// ---------- Manager ----------
export class MobManager {
  constructor(scene, ctx) {
    this.scene = scene; this.ctx = ctx; this.mobs = new Map(); this.drops = new Map(); this.hatching = [];
    this.spawnT = 2; this.netT = 0; this.authority = true; this.cap = 24; this.dropId = 1;
    this.eggGeo = new THREE.IcosahedronGeometry(0.22, 1).scale(1, 1.28, 1);
  }
  clear() { for (const m of this.mobs.values()) this.remove(m); for (const d of [...this.drops.values()]) this.removeDrop(d.id); for (const h of this.hatching) this.scene.remove(h.mesh); this.hatching = []; }

  add(m) { this.mobs.set(m.id, m); this.scene.add(m.root); return m; }
  remove(m) { this.scene.remove(m.root); m.dispose(); this.mobs.delete(m.id); }
  spawn(type, x, y, z, o = {}) { if (type === 'random') type = LAND_ANIMALS[Math.floor(Math.random() * LAND_ANIMALS.length)]; return this.add(new Mob(type, x, y, z, o)); }

  // ----- natural spawning (authority only) -----
  naturalSpawn(dt) {
    this.spawnT -= dt; if (this.spawnT > 0) return;
    const world = this.ctx.world(); const pl = this.ctx.players().map(q => q.pos || q);
    if (!world || !pl.length) return;
    this.spawnNpcs(world, pl);
    if (this.ctx.hostiles && this.ctx.hostiles()) this.spawnHostile(world, pl);
    if (this.ctx.noAnimals && this.ctx.noAnimals()) { this.spawnT = 2; return; }
    let near = 0;
    for (const m of this.mobs.values()) if (!m.boss && ANIMALS.includes(m.type)) for (const p of pl) if (m.pos.distanceTo(p) < 70) { near++; break; }
    // Fill an empty area quickly, then top up slowly.
    this.spawnT = near < this.cap / 2 ? 0.4 : 3;
    if (near >= this.cap) return;
    const p = pl[Math.floor(Math.random() * pl.length)];
    const a = Math.random() * Math.PI * 2, r = 14 + Math.random() * 34;
    const x = Math.floor(p.x + Math.cos(a) * r), z = Math.floor(p.z + Math.sin(a) * r);
    if (!world.isLoaded(x, z)) return;
    let y = 79; while (y > 1 && !world.getBlock(x, y, z)) y--;
    const top = world.getBlock(x, y, z), biome = world.biomeAt ? world.biomeAt(x, z) : 'plains';
    const snow = top === B.SNOW || top === B.SNOW_BLOCK;
    let pool, sy = y + 1.2;
    if (top === B.WATER) { // fish schools need water at least 2 deep
      let d = 0; while (d < 8 && world.getBlock(x, y - d, z) === B.WATER) d++;
      if (d < 2) return;
      pool = ['fish']; sy = y - Math.min(d - 1, 3) + 0.15;
    } else if (top === B.SAND || top === B.RED_SAND) {
      if (biome === 'desert' || biome === 'mesa') pool = ['camel', 'camel', 'bunny'];
      else if (y <= SEA_LEVEL + 3) pool = ['turtle'];
      else return;
    } else if (snow) pool = biome === 'snowy' ? ['penguin', 'penguin', 'fox', 'yak', 'bunny'] : ['yak', 'bunny', 'yak', 'fox'];
    else if (!GRASSES.has(top)) return;
    else pool = {
      forest: ['deer', 'deer', 'hen', 'boar', 'butterfly', 'fox', 'sheep'], birch: ['deer', 'deer', 'sheep', 'butterfly', 'bunny'],
      taiga: ['deer', 'fox', 'fox', 'yak', 'bunny'], snowy: ['penguin', 'fox', 'yak'], swamp: ['frog', 'frog', 'frog', 'boar', 'hen'],
      jungle: ['monkey', 'monkey', 'monkey', 'boar', 'hen', 'frog', 'butterfly'], savanna: ['yak', 'boar', 'bunny', 'camel'], mesa: ['camel'], desert: ['camel'],
    }[biome] || (top === B.DRY_GRASS ? ['yak', 'boar', 'bunny'] : ['hen', 'boar', 'sheep', 'bunny', 'hen', 'sheep', 'yak', 'sheep', 'butterfly', 'butterfly', 'deer']);
    const type = pool[Math.floor(Math.random() * pool.length)];
    const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
    const n = { bunny: R(1, 2), sheep: R(3, 5), deer: R(2, 4), fox: 1, frog: R(2, 3), turtle: R(1, 2), camel: R(1, 2), penguin: R(3, 5), fish: R(4, 7), butterfly: R(2, 3), monkey: R(2, 4) }[type] ?? R(2, 4);
    const herd = type === 'bunny' || type === 'butterfly' || type === 'fox' ? 0 : HERD_ID++;
    const o = { herd };
    if (type === 'fish') o.woolIdx = Math.floor(Math.random() * FISH_COLS.length); // a school shares its colours
    if (type === 'fox' && (snow || biome === 'snowy')) o.woolIdx = 1; // arctic fox
    for (let i = 0; i < n; i++) {
      const sx = x + 0.5 + (Math.random() - 0.5) * 3, sz = z + 0.5 + (Math.random() - 0.5) * 3;
      let yy = sy;
      if (type === 'fish') { if (world.getBlock(Math.floor(sx), Math.floor(sy), Math.floor(sz)) !== B.WATER) continue; }
      else if (type === 'butterfly') yy = y + 1.6 + Math.random() * 1.5;
      this.spawn(type, sx, yy, sz, { ...o, baby: type !== 'fish' && type !== 'butterfly' && Math.random() < 0.2 });
    }
  }

  // Villagers live in villages (always the same people, same names); one alien hangs out by his crashed saucer.
  spawnNpcs(world, pl) {
    if (!this.ctx.npcSpots) return;
    const have = new Set(); for (const m of this.mobs.values()) if (m.vid) have.add(m.vid);
    for (const sp of this.ctx.npcSpots(pl)) {
      if (have.has(sp.vid) || !world.isLoaded(sp.x, sp.z)) continue;
      let y = sp.y ?? 79, sx = sp.x, sz = sp.z;
      if (sp.y === undefined) {
        // Stand them on the ground, never on a roof, eave or fence: look at their spot and the blocks around it
        // for a floor near terrain level with two blocks of headroom.
        y = -1;
        if (world.heightAt) for (const [ox, oz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
          const fx = Math.floor(sp.x) + ox, fz = Math.floor(sp.z) + oz, h = world.heightAt(fx, fz);
          for (let yy = h - 3; yy <= h + 2; yy++) if (world.isSolid(fx, yy, fz) && !world.isSolid(fx, yy + 1, fz) && !world.isSolid(fx, yy + 2, fz)) { y = yy; sx = fx; sz = fz; break; }
          if (y >= 0) break;
        }
        if (y < 0) { y = 79; while (y > 1 && !world.isSolid(Math.floor(sp.x), y, Math.floor(sp.z))) y--; }
      }
      if (y <= 1) continue;
      this.spawn(sp.type, sx + 0.5, y + 1.05, sz + 0.5, sp);
      have.add(sp.vid);
    }
  }
  spawnHostile(world, pl) {
    let n = 0; for (const m of this.mobs.values()) if (m.info.hostile) n++;
    if (n >= 7) return;
    const p = pl[Math.floor(Math.random() * pl.length)];
    const a = Math.random() * Math.PI * 2, r = 20 + Math.random() * 18;
    const x = Math.floor(p.x + Math.cos(a) * r), z = Math.floor(p.z + Math.sin(a) * r);
    if (!world.isLoaded(x, z)) return;
    let y = 79; while (y > 1 && !world.getBlock(x, y, z)) y--;
    const top = world.getBlock(x, y, z);
    if (!SOLID[top] || top === B.WATER || IS_LEAVES(top)) return;
    if (this.ctx.safeZone && this.ctx.safeZone(x, z)) return; // villages are lit and safe
    this.spawn(Math.random() < 0.65 ? 'shade' : 'thornback', x + 0.5, y + 1.05, z + 0.5, { pop: true });
  }

  // ----- AI -----
  // Behaviour modelled on the real animals: herds stay together and panic together, prey keeps a wary
  // distance from people, bunnies freeze before bolting in zigzags, hens scratch and dust-bathe,
  // boars root in the soil, and everyone beds down at night.
  think(m, dt, world, players) {
    const info = m.info;
    if (info.hostile) return this.thinkHostile(m, dt, world, players);
    if (m.type === 'villager') return this.thinkVillager(m, dt, world, players);
    if (m.type === 'alien') return this.thinkAlien(m, dt, world, players);
    if (info.swim) return this.thinkFish(m, dt, world, players);
    if (info.fly) return this.thinkFlier(m, dt, world, players);
    if (m.type === 'monkey') return this.thinkMonkey(m, dt, world, players);
    m.timer -= dt; m.loveCD = Math.max(0, m.loveCD - dt);
    if (m.love > 0) m.love -= dt;
    if (m.baby) { m.growT -= dt; if (m.growT <= 0) { m.baby = false; m.applyLook(); } }
    let near = null, nd = 1e9;
    for (const p of players) { const d = p.pos.distanceTo(m.pos); if (d < nd) { nd = d; near = p; } }
    m.lookAt = null;
    let wantX = 0, wantZ = 0, speed = info.speed * (m.baby ? 1.15 : 1);
    const goTo = (tx, tz, spd) => {
      const dx = tx - m.pos.x, dz = tz - m.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.6) return true;
      const ty = Math.atan2(dx, dz);
      m.yaw += wrap(ty - m.yaw) * Math.min(1, dt * (m.state === 'flee' ? 9 : 5));
      const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
      if (!m.safeAt(world, m.pos.x + fx * (m.w / 2 + 0.6), m.pos.z + fz * (m.w / 2 + 0.6)) && m.state !== 'flee') return true;
      if ((m.stuckT || 0) > 0.35) { m.stuckT = 0; m.yaw += Math.PI * (0.5 + Math.random()); if (m.state === 'wander' || m.state === 'root') return true; }
      wantX = fx; wantZ = fz; speed = spd;
      return false;
    };
    const ground = world.getBlock(Math.floor(m.pos.x), Math.floor(m.pos.y - 0.5), Math.floor(m.pos.z));
    const grassy = GRASSES.has(ground);
    const night = this.ctx.night ? this.ctx.night() : false;
    const food = near && IS_LEAVES(near.holding);
    // Herd centre (same type and herd id nearby).
    let hx = 0, hz = 0, hn = 0;
    if (m.herd) for (const o of this.mobs.values()) if (o !== m && o.herd === m.herd && o.deadT < 0) { hx += o.pos.x; hz += o.pos.z; hn++; }
    if (hn) { hx /= hn; hz /= hn; }
    const herdFar = hn && Math.hypot(hx - m.pos.x, hz - m.pos.z) > (m.type === 'sheep' ? 4.5 : 7);
    // People make prey nervous: a sprinting or close player who isn't offering food.
    const sprinting = near && near.speed > 5;
    const wary = WARY[m.type] * (sprinting ? 1.8 : 1);
    if (near && !food && nd < wary && m.state !== 'flee' && m.state !== 'love' && m.state !== 'follow' && m.state !== 'freeze' && m.state !== 'hide' && !m.baby && !m.tame) {
      if (m.type === 'turtle') { m.state = 'hide'; m.timer = 2.5 + Math.random() * 2; }
      else if (m.type === 'deer') { m.state = 'flee'; m.timer = 3 + Math.random() * 2; m.fleeFrom = near.pos.clone(); if (Math.random() < 0.5) this.mobSound(m); // the whole herd bolts
        for (const o of this.mobs.values()) if (o !== m && o.type === 'deer' && o.deadT < 0 && o.pos.distanceTo(m.pos) < 14) { o.state = 'flee'; o.timer = m.timer; o.fleeFrom = m.fleeFrom; } }
      else if (m.type === 'bunny') { m.state = 'freeze'; m.timer = 0.8 + Math.random() * 1.2; m.fleeFrom = near.pos.clone(); }
      else if (m.state === 'sleep') { if (nd < 2.5) { m.state = 'wary'; m.timer = 2; m.fleeFrom = near.pos.clone(); } }
      else { m.state = 'wary'; m.timer = 1.5 + Math.random(); m.fleeFrom = near.pos.clone(); }
    }
    if (food && nd < 8 && m.state !== 'flee' && m.state !== 'love') { m.state = 'follow'; m.tame = true; }
    // Foxes hunt small animals: stalk low and slow, then pounce.
    if (m.type === 'fox' && !m.baby) {
      m.huntCD = Math.max(0, (m.huntCD ?? 5) - dt);
      if (m.huntCD <= 0 && (m.state === 'idle' || m.state === 'wander')) {
        let prey = null, pd = 12;
        for (const o of this.mobs.values()) if ((o.type === 'hen' || o.type === 'bunny' || o.type === 'frog') && o.deadT < 0) { const d = o.pos.distanceTo(m.pos); if (d < pd) { pd = d; prey = o; } }
        if (prey) { m.prey = prey; m.state = 'stalk'; m.timer = 12; }
        else m.huntCD = 3;
      }
    }
    switch (m.state) {
      case 'stalk': case 'pounce': {
        const pr = m.prey;
        if (!pr || pr.deadT >= 0 || m.timer <= 0 || pr.pos.distanceTo(m.pos) > 18) { m.state = 'idle'; m.timer = 1; m.huntCD = 10; m.prey = null; break; }
        const dx = pr.pos.x - m.pos.x, dz = pr.pos.z - m.pos.z, d = Math.hypot(dx, dz) || 1;
        m.lookAt = { pos: pr.pos };
        if (m.state === 'stalk') {
          if (d > 3.2) goTo(pr.pos.x, pr.pos.z, info.speed * 0.45);
          else if (m.onGround) { m.state = 'pounce'; m.timer = 1.2; m.yaw = Math.atan2(dx, dz); m.vel.y = 6.8; m.squash = 0.7; playTone(1300, 0.06, 'triangle', 0.04); }
        } else {
          m.yaw += wrap(Math.atan2(dx, dz) - m.yaw) * Math.min(1, dt * 8);
          wantX = dx / d; wantZ = dz / d; speed = info.speed * 2.6;
          if (d < 1.1 + pr.w / 2) { this.hurt(pr, 20, m.pos, 2); m.state = 'idle'; m.timer = 2; m.huntCD = 45; m.prey = null; m.squash = 0.6; }
          else if (m.timer <= 0.2 && m.onGround) { m.state = 'idle'; m.timer = 1; m.huntCD = 8; m.prey = null; }
        }
        break;
      }
      case 'hide': // turtle: tucked into its shell until things calm down
        if (m.timer <= 0) { if (near && nd < wary) m.timer = 1.5; else { m.state = 'idle'; m.timer = 1; } }
        break;
      case 'idle':
        if (near && nd < 7) m.lookAt = near;
        if (m.timer <= 0) {
          const r = Math.random();
          if (m.love > 0) { m.state = 'love'; m.timer = 10; }
          else if (night && r < 0.6 && SLEEPERS.has(m.type)) { m.state = 'sleep'; m.timer = 20 + Math.random() * 30; }
          else if (herdFar) { m.goal = [hx + (Math.random() - 0.5) * 3, hz + (Math.random() - 0.5) * 3]; m.state = 'wander'; m.timer = 8; }
          else if (r < 0.35) {
            const a = Math.random() * Math.PI * 2, d = 3 + Math.random() * 7;
            // Wander, but drift with the herd.
            let gx = m.pos.x + Math.cos(a) * d, gz = m.pos.z + Math.sin(a) * d;
            if (hn) { gx = gx * 0.6 + hx * 0.4; gz = gz * 0.6 + hz * 0.4; }
            m.goal = [gx, gz]; m.state = 'wander'; m.timer = 8;
          }
          else if (r < 0.7 && grassy && GRAZERS.has(m.type)) { m.state = 'graze'; m.timer = 2.5 + Math.random() * 4; }
          else if (r < 0.75 && m.type === 'boar') { m.state = 'root'; m.timer = 3 + Math.random() * 3; }
          else if (r < 0.72 && m.type === 'hen') { m.state = (ground === B.SAND || ground === B.DIRT || Math.random() < 0.25) ? 'dust' : 'scratch'; m.timer = 2 + Math.random() * 3; }
          else { m.state = 'idle'; m.timer = 1.5 + Math.random() * 4; if (m.type === 'hen') m.peckT = 1.2; }
        }
        break;
      case 'wander':
        if (!m.goal || goTo(m.goal[0], m.goal[1], speed * (herdFar ? 1.3 : 1)) || m.timer <= 0) { m.state = 'idle'; m.timer = 1 + Math.random() * 3; }
        break;
      case 'graze': case 'scratch': case 'dust':
        if (m.state === 'scratch' && Math.random() < dt * 1.5) m.peckT = 0.6;
        if (m.timer <= 0) {
          m.state = 'idle'; m.timer = 1 + Math.random() * 2;
          if (m.type === 'sheep' && m.sheared && Math.random() < 0.5) {
            const bx = Math.floor(m.pos.x), by = Math.floor(m.pos.y - 0.5), bz = Math.floor(m.pos.z);
            if (GRASSES.has(world.getBlock(bx, by, bz))) this.ctx.setBlock(bx, by, bz, B.DIRT);
            m.sheared = false; m.applyLook();
          }
        }
        break;
      case 'root': // boars snuffle and dig at the ground as they move slowly
        if (m.timer > 1.5 && Math.random() < dt * 0.6) { const a = m.yaw + (Math.random() - 0.5); m.goal = [m.pos.x + Math.sin(a) * 1.5, m.pos.z + Math.cos(a) * 1.5]; }
        if (m.goal) goTo(m.goal[0], m.goal[1], speed * 0.35);
        if (m.timer <= 0) {
          m.state = 'idle'; m.timer = 1 + Math.random() * 2;
          const bx = Math.floor(m.pos.x + Math.sin(m.yaw) * 0.8), by = Math.floor(m.pos.y - 0.5), bz = Math.floor(m.pos.z + Math.cos(m.yaw) * 0.8);
          if (GRASSES.has(world.getBlock(bx, by, bz)) && Math.random() < 0.3) this.ctx.setBlock(bx, by, bz, B.DIRT);
        }
        break;
      case 'sleep':
        if (!night && m.timer > 3) m.timer = 1 + Math.random() * 3;
        if (m.timer <= 0) { m.state = 'idle'; m.timer = 1; }
        break;
      case 'freeze': // bunny: stock-still, ears up... then bolt
        m.lookAt = { pos: m.fleeFrom };
        if (m.timer <= 0) { m.state = 'flee'; m.timer = 2.5; m.zig = Math.random() * 6; }
        else if (near && nd < 2.2) { m.state = 'flee'; m.timer = 2.5; }
        break;
      case 'wary': { // calmly put some distance between us, glancing back
        const f = m.fleeFrom || m.pos;
        const ax = m.pos.x - f.x, az = m.pos.z - f.z, l = Math.hypot(ax, az) || 1;
        m.lookAt = near;
        if (l < wary + 2) goTo(m.pos.x + ax / l * 4, m.pos.z + az / l * 4, info.speed * (sprinting ? 1.6 : 0.9));
        if (m.timer <= 0) { m.state = 'idle'; m.timer = 0.5; if (near) m.fleeFrom = near.pos.clone(); if (near && nd < wary) { m.state = 'wary'; m.timer = 1; } }
        break;
      }
      case 'flee': {
        const f = m.fleeFrom || m.pos;
        let ax = m.pos.x - f.x, az = m.pos.z - f.z; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l;
        if (m.type === 'bunny' || m.type === 'hen' || m.type === 'frog') { // zigzag escape
          m.zig = (m.zig || 0) + dt * 5; const s = Math.sign(Math.sin(m.zig)) * 0.8;
          const px = -az, pz = ax; ax += px * s; az += pz * s;
        } else if (hn) { ax = ax * 0.7 + (hx - m.pos.x) * 0.05; az = az * 0.7 + (hz - m.pos.z) * 0.05; } // stampede together
        goTo(m.pos.x + ax * 5, m.pos.z + az * 5, info.speed * (m.type === 'penguin' ? 2.6 : 2.3));
        if (m.timer <= 0) { m.state = 'wary'; m.timer = 2; }
        break;
      }
      case 'follow':
        if (!near || nd > 10 || !IS_LEAVES(near.holding)) { m.state = 'idle'; m.timer = 1; break; }
        m.lookAt = near;
        if (nd > 2.2) goTo(near.pos.x, near.pos.z, info.speed * 1.2);
        break;
      case 'love': {
        let mate = null, md = 1e9;
        for (const o of this.mobs.values()) if (o !== m && o.type === m.type && o.love > 0 && !o.baby && o.deadT < 0) { const d = o.pos.distanceTo(m.pos); if (d < md) { md = d; mate = o; } }
        if (m.love <= 0) { m.state = 'idle'; break; }
        if (mate && md < 10) {
          m.lookAt = { pos: mate.pos };
          if (md > 1.4) goTo(mate.pos.x, mate.pos.z, info.speed);
          else if (m.id < mate.id) {
            m.love = mate.love = 0; m.loveCD = mate.loveCD = 60; m.state = mate.state = 'idle';
            const x = (m.pos.x + mate.pos.x) / 2, y = Math.max(m.pos.y, mate.pos.y) + 0.2, z = (m.pos.z + mate.pos.z) / 2;
            if (m.type === 'hen') this.dropItem(EGG, 1, x, y + 0.3, z, true, { hatchType: 'hen' });
            else this.hatchAt(x, y, z, m.type, false);
          }
        } else if (m.timer <= 0) m.timer = 3;
        break;
      }
      default: m.state = 'idle';
    }
    // Babies stick close to an adult of their kind.
    if (m.baby && (m.state === 'idle' || m.state === 'wander') && hn && Math.hypot(hx - m.pos.x, hz - m.pos.z) > 3) goTo(hx, hz, speed * 1.1);
    if (m.type === 'hen' && !m.baby) { m.eggT -= dt; if (m.eggT <= 0) { m.eggT = 90 + Math.random() * 120; this.dropItem(EGG, 1, m.pos.x, m.pos.y + 0.25, m.pos.z, true); m.squash = 1; playTone(600, 0.08, 'square', 0.04); } }
    m.soundT -= dt;
    if (m.soundT <= 0 && m.state !== 'sleep') { m.soundT = 8 + Math.random() * 16; if (nd < 16) this.mobSound(m); }
    return { wantX, wantZ, speed };
  }

  // ----- hostile night creatures -----
  // Shades stalk you and blink closer in puffs of smoke; Thornbacks paw the ground, then charge in a straight line.
  // Is this player looking right at the mob? (only the local player sends a look direction)
  watched(pl, m) {
    if (!pl.look) return false;
    const dx = m.pos.x - pl.pos.x, dy = m.pos.y + 1.3 - (pl.pos.y + 1.6), dz = m.pos.z - pl.pos.z, l = Math.hypot(dx, dy, dz) || 1;
    return (dx * pl.look.x + dy * pl.look.y + dz * pl.look.z) / l > 0.9 - Math.min(0.1, 1.5 / l);
  }
  // A spot right behind a tree trunk (on the far side from the player), about `want` blocks from them,
  // preferring trees on the shade's side.
  findCover(world, pp, mp, want) {
    let best = null, bs = 1e9;
    const toM = Math.atan2(mp.z - pp.z, mp.x - pp.x);
    for (let i = 0; i < 60; i++) {
      const a = toM + (Math.random() - 0.5) * 2.4, d = Math.max(4, want + (Math.random() - 0.5) * 6);
      const x = Math.floor(pp.x + Math.cos(a) * d), z = Math.floor(pp.z + Math.sin(a) * d);
      let log = false;
      for (let y = Math.floor(pp.y) - 3; y <= Math.floor(pp.y) + 4 && !log; y++) if (LOGS.has(world.getBlock(x, y, z)) && LOGS.has(world.getBlock(x, y + 1, z))) log = true;
      if (!log) continue;
      const cx = x + 0.5, cz = z + 0.5, dl = Math.hypot(cx - pp.x, cz - pp.z) || 1;
      const hx = cx + (cx - pp.x) / dl * 0.95, hz = cz + (cz - pp.z) / dl * 0.95;
      if (world.isSolid(Math.floor(hx), Math.floor(pp.y) + 1, Math.floor(hz)) && world.isSolid(Math.floor(hx), Math.floor(pp.y), Math.floor(hz))) continue;
      const sc = Math.abs(dl - want) + Math.hypot(hx - mp.x, hz - mp.z) * 0.15;
      if (sc < bs) { bs = sc; best = { x: hx, z: hz }; }
    }
    return best;
  }
  thinkHostile(m, dt, world, players) {
    const info = m.info; m.timer -= dt; m.atkCD = Math.max(0, m.atkCD - dt);
    let near = null, nd = 1e9;
    for (const p of players) { const d = p.pos.distanceTo(m.pos); if (d < nd) { nd = d; near = p; } }
    let wantX = 0, wantZ = 0, speed = info.speed;
    const face = (tx, tz, k = 6) => { m.yaw += wrap(Math.atan2(tx - m.pos.x, tz - m.pos.z) - m.yaw) * Math.min(1, dt * k); };
    const fwd = () => { wantX = Math.sin(m.yaw); wantZ = Math.cos(m.yaw); };
    const day = this.ctx.night ? !this.ctx.night() : false;
    // Daylight: shades dissolve, thornbacks wander off to sleep it out.
    if (day && m.type === 'shade') { m.burnT = (m.burnT || 0) + dt; if (Math.random() < dt * 20) this.ctx.fx().emit({ x: m.pos.x + (Math.random() - 0.5) * 0.6, y: m.pos.y + Math.random() * 2, z: m.pos.z + (Math.random() - 0.5) * 0.6, vx: 0, vy: 1.2, vz: 0, life: 0.8, color: [0.15, 0.12, 0.2], grav: -1, drag: 1, glow: false, size: 0.18 }); if (m.burnT > 3) { m.deadT = 0; m.noDrop = true; } }
    m.lookAt = near && nd < 16 ? near : null;
    switch (m.state) {
      case 'prowl':
        if (near && nd < (m.type === 'shade' ? 26 : 14)) { m.state = m.type === 'shade' ? 'lurk' : 'stalk'; m.target2 = near; m.cover = null; break; }
        if (m.timer <= 0) { m.timer = 2 + Math.random() * 4; m.goal = [m.pos.x + (Math.random() - 0.5) * 12, m.pos.z + (Math.random() - 0.5) * 12]; }
        if (m.goal) { face(m.goal[0], m.goal[1], 3); fwd(); speed = info.speed * 0.4; if (Math.hypot(m.goal[0] - m.pos.x, m.goal[1] - m.pos.z) < 1) m.goal = null; }
        break;
      // Shades hunt like something out of a nightmare: they slip from tree to tree, hide behind the trunk
      // and lean out to stare. Look straight at one and it ducks back (or, caught in the open, freezes).
      // Every time you look away it creeps a tree closer, and once it's close and your back is turned,
      // it lunges, strikes once and melts back into the trees.
      case 'lurk': case 'peek': case 'still': {
        if (m.type !== 'shade') { m.state = 'prowl'; break; }
        if (!near || nd > 34) { m.state = 'prowl'; m.cover = null; break; }
        const watched = this.watched(near, m);
        m.unseenT = watched ? 0 : (m.unseenT || 0) + dt; m.seenT = watched ? (m.seenT || 0) + dt : 0;
        if (nd < 7 && m.unseenT > 1.2 && m.atkCD <= 0) { m.state = 'chase'; m.cover = null; playTone(55, 0.5, 'sawtooth', 0.05); break; }
        if (m.state === 'peek') {
          face(near.pos.x, near.pos.z, 3);
          if (m.seenT > 0.35) { m.state = 'lurk'; m.cover = null; m.waitT = 0.6 + Math.random(); if (nd < 20) playTone(1800, 0.05, 'sine', 0.01); } // ducks back
          else if (m.unseenT > 2.2 + (m.id % 3)) { m.state = 'lurk'; m.cover = null; }                                              // creeps closer
          break;
        }
        if (watched) { m.state = 'still'; break; }       // caught in the open: it stops dead and stares
        m.state = 'lurk';
        m.waitT = Math.max(0, (m.waitT || 0) - dt); if (m.waitT > 0) break;
        if (!m.cover) m.cover = this.findCover(world, near.pos, m.pos, m.atkCD > 2 ? 13 : Math.max(5, Math.min(nd - 3.5, 16)));
        if (m.cover) {
          if (Math.hypot(m.cover.x - m.pos.x, m.cover.z - m.pos.z) < 0.45 || (m.stuckT || 0) > 0.8) { m.state = 'peek'; m.seenT = 0; m.unseenT = 0; m.stuckT = 0; break; }
          face(m.cover.x, m.cover.z, 7); fwd(); speed = info.speed * 1.35;
        } else if (nd > 6.5) { face(near.pos.x, near.pos.z, 6); fwd(); speed = info.speed * 0.8; } // no trees: creep across the open
        break;
      }
      case 'chase': // shade
        if (!near || nd > 30) { m.state = 'prowl'; break; }
        face(near.pos.x, near.pos.z, 8); fwd();
        if ((m.stuckT || 0) > 0.6 || (nd > 6 && nd < 12 && m.atkCD <= 0 && Math.random() < dt * 0.5)) {
          // Blink: vanish in smoke and reappear a few blocks closer.
          const dx = near.pos.x - m.pos.x, dz = near.pos.z - m.pos.z, l = Math.hypot(dx, dz) || 1, j = Math.min(l - 2, 4);
          const tx = m.pos.x + dx / l * j, tz = m.pos.z + dz / l * j;
          let ty = Math.floor(m.pos.y) + 3; while (ty > m.pos.y - 4 && !world.isSolid(Math.floor(tx), ty - 1, Math.floor(tz))) ty--;
          if (!m.collides(world, tx, ty, tz)) {
            this.ctx.fx().burst(m.pos.x, m.pos.y + 1, m.pos.z, [0.12, 0.1, 0.16], 16, 2, { glow: false, grav: -1, life: 0.6 });
            m.pos.set(tx, ty, tz); m.squash = 1; m.atkCD = 0.8; m.stuckT = 0;
            this.ctx.fx().burst(tx, ty + 1, tz, [[0.12, 0.1, 0.16], [0.6, 0.95, 1]], 16, 2, { glow: true, grav: -1, life: 0.5 });
            playTone(140, 0.25, 'sawtooth', 0.05);
          }
        }
        if (nd < 1.7 && m.atkCD <= 0) { m.atkCD = 5 + Math.random() * 3; m.swingT = 0.35; this.ctx.hurtPlayer && this.ctx.hurtPlayer(near, info.dmg, m.pos, 5); m.state = 'lurk'; m.cover = null; m.waitT = 0.4; break; } // strike once, then back to the trees
        if (nd < 1.1) { const ax = m.pos.x - near.pos.x, az = m.pos.z - near.pos.z, l = Math.hypot(ax, az) || 1; wantX = ax / l * 0.5; wantZ = az / l * 0.5; }
        speed = info.speed * (nd < 5 ? 1.25 : 1);
        break;
      case 'stalk': // thornback circles, then winds up a charge
        if (!near || nd > 22) { m.state = 'prowl'; break; }
        face(near.pos.x, near.pos.z, 5);
        if (nd > 9) { fwd(); speed = info.speed; }
        else if (m.atkCD <= 0) { m.state = 'windup'; m.timer = 0.9; playTone(50, 0.6, 'sawtooth', 0.07); }
        else { const a = m.yaw + Math.PI / 2; wantX = Math.sin(a) * 0.6; wantZ = Math.cos(a) * 0.6; speed = info.speed * 0.7; }
        break;
      case 'windup':
        if (near) face(near.pos.x, near.pos.z, 10);
        if (Math.random() < dt * 14) this.ctx.fx().burst(m.pos.x - Math.sin(m.yaw) * 0.6, m.pos.y + 0.1, m.pos.z - Math.cos(m.yaw) * 0.6, [0.45, 0.35, 0.25], 2, 1.5, { glow: false, grav: 8, life: 0.4 });
        if (m.timer <= 0) { m.state = 'charge'; m.timer = 1.3; m.hitThis = false; }
        break;
      case 'charge':
        fwd(); speed = 8.5;
        if (near && !m.hitThis && nd < 1.6) { m.hitThis = true; this.ctx.hurtPlayer && this.ctx.hurtPlayer(near, info.dmg, m.pos, 12); }
        if ((m.stuckT || 0) > 0.05) { m.state = 'dazed'; m.timer = 1.6; m.squash = 1; this.ctx.fx().ring(m.pos.x, m.pos.y + 0.5, m.pos.z, [1, 0.9, 0.5], 1.5, 0.3); playTone(90, 0.2, 'square', 0.08); m.stuckT = 0; m.status.stun = 1.6; }
        if (m.timer <= 0 || m.hitThis && nd > 3) { m.state = 'stalk'; m.atkCD = 2.5 + Math.random() * 1.5; }
        break;
      case 'dazed': if (m.timer <= 0) { m.state = 'stalk'; m.atkCD = 2; } break;
      default: m.state = 'prowl';
    }
    m.soundT -= dt;
    if (m.soundT <= 0) { m.soundT = 5 + Math.random() * 8; if (nd < 20) this.mobSound(m); }
    return { wantX, wantZ, speed };
  }

  // ----- fish: schools that drift together, scatter from splashes, flop on land -----
  thinkFish(m, dt, world, players) {
    m.timer -= dt;
    const water = (x, y, z) => world.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)) === B.WATER;
    if (!water(m.pos.x, m.pos.y + m.h / 2, m.pos.z)) { // stranded
      m.flopT = (m.flopT || 0) + dt;
      if (m.onGround && Math.random() < dt * 3) { m.vel.y = 3.5; m.vel.x = (Math.random() - 0.5) * 2; m.vel.z = (Math.random() - 0.5) * 2; m.yaw += (Math.random() - 0.5) * 3; m.squash = 1; }
      if (m.flopT > 2) { m.flopT = 0; this.hurt(m, 1, null, 0); }
      return { wantX: 0, wantZ: 0, speed: 0 };
    }
    m.flopT = 0;
    let near = null, nd = 1e9;
    for (const p of players) { const d = p.pos.distanceTo(m.pos); if (d < nd) { nd = d; near = p; } }
    if (near && nd < WARY.fish + (near.speed > 3 ? 2 : 0) && m.state !== 'flee') { m.state = 'flee'; m.timer = 1.2 + Math.random(); m.fleeFrom = near.pos.clone().add(new THREE.Vector3(0, 1, 0)); }
    let cx = 0, cy = 0, cz = 0, cn = 0;
    if (m.herd) for (const o of this.mobs.values()) if (o !== m && o.herd === m.herd && o.deadT < 0) { cx += o.pos.x; cy += o.pos.y; cz += o.pos.z; cn++; }
    if (cn) { cx /= cn; cy /= cn; cz /= cn; }
    let dx = 0, dy = 0, dz = 0, speed = m.info.speed;
    if (m.state === 'flee' && m.fleeFrom) {
      dx = m.pos.x - m.fleeFrom.x; dy = (m.pos.y - m.fleeFrom.y) * 0.3; dz = m.pos.z - m.fleeFrom.z; speed *= 2.6;
      if (m.timer <= 0) { m.state = 'idle'; m.goal = null; }
    } else {
      if (!m.goal || m.timer <= 0 || Math.hypot(m.goal[0] - m.pos.x, m.goal[2] - m.pos.z) < 0.7) {
        const bx = cn ? cx : m.pos.x, by = cn ? cy : m.pos.y, bz = cn ? cz : m.pos.z;
        for (let i = 0; i < 4; i++) {
          const g = [bx + (Math.random() - 0.5) * 10, by + (Math.random() - 0.5) * 2, bz + (Math.random() - 0.5) * 10];
          if (water(g[0], g[1], g[2]) && water(g[0], g[1] + 0.4, g[2])) { m.goal = g; break; }
        }
        m.timer = 3 + Math.random() * 4;
      }
      if (m.goal) { dx = m.goal[0] - m.pos.x; dy = m.goal[1] - m.pos.y; dz = m.goal[2] - m.pos.z; }
      if (cn && Math.hypot(cx - m.pos.x, cz - m.pos.z) > 3) { dx += (cx - m.pos.x) * 0.5; dz += (cz - m.pos.z) * 0.5; dy += (cy - m.pos.y) * 0.5; }
      speed *= 0.6 + 0.4 * Math.sin(m.age * 0.7 + m.id);
    }
    const l = Math.hypot(dx, dy, dz) || 1;
    if (l > 0.3) m.yaw += wrap(Math.atan2(dx, dz) - m.yaw) * Math.min(1, dt * 4);
    return { wantX: dx / l, wantY: dy / l, wantZ: dz / l, speed: l > 0.3 ? speed : 0, swim: true };
  }

  // ----- butterflies: flutter about over the grass by day, settle down at night -----
  thinkFlier(m, dt, world, players) {
    m.timer -= dt;
    if (!m.home) m.home = m.pos.clone();
    const groundAt = (x, z, y0) => { for (let y = Math.floor(y0) + 4; y > y0 - 12; y--) if (world.isSolid(Math.floor(x), y, Math.floor(z)) || world.getBlock(Math.floor(x), y, Math.floor(z)) === B.WATER) return y + 1; return y0 - 3; };
    let near = null, nd = 1e9;
    for (const p of players) { const d = p.pos.distanceTo(m.pos); if (d < nd) { nd = d; near = p; } }
    const night = this.ctx.night ? this.ctx.night() : false;
    let dx = 0, dy = 0, dz = 0, speed = m.info.speed;
    if (night && !(near && nd < 2)) { // drift down and rest
      m.state = 'sleep';
      if (!world.isSolid(Math.floor(m.pos.x), Math.floor(m.pos.y - 0.1), Math.floor(m.pos.z))) { dy = -1; speed = 0.6; }
      return { wantX: 0, wantY: dy, wantZ: 0, speed, fly: true };
    }
    if (m.state === 'sleep') m.state = 'idle';
    if (near && nd < WARY.butterfly) { dx = m.pos.x - near.pos.x; dz = m.pos.z - near.pos.z; dy = 1; speed *= 2; m.goal = null; }
    else {
      if (!m.goal || m.timer <= 0 || Math.hypot(m.goal[0] - m.pos.x, m.goal[1] - m.pos.y, m.goal[2] - m.pos.z) < 0.6) {
        const far = m.pos.distanceTo(m.home) > 10;
        const gx = (far ? m.home.x : m.pos.x) + (Math.random() - 0.5) * 8, gz = (far ? m.home.z : m.pos.z) + (Math.random() - 0.5) * 8;
        m.goal = [gx, groundAt(gx, gz, m.pos.y) + 0.8 + Math.random() * 2.4, gz]; m.timer = 2 + Math.random() * 3;
      }
      dx = m.goal[0] - m.pos.x; dy = m.goal[1] - m.pos.y; dz = m.goal[2] - m.pos.z;
    }
    const l = Math.hypot(dx, dy, dz) || 1;
    m.yaw += wrap(Math.atan2(dx, dz) - m.yaw) * Math.min(1, dt * 6);
    // Erratic flutter on top of the path.
    return { wantX: dx / l + Math.sin(m.age * 3.1 + m.id) * 0.5, wantY: dy / l + Math.sin(m.age * 7.3 + m.id * 2) * 0.9, wantZ: dz / l + Math.cos(m.age * 2.7 + m.id) * 0.5, speed, fly: true };
  }

  // ----- monkeys: life in the canopy -----
  // A monkey hangs from the underside of the leaves, then swings arm over arm to the next hold in a
  // pendulum arc. Now and then it drops down to scamper about on the ground, and scrambles back up a tree
  // when you come close. Movement in the trees is kinematic (no physics): it follows the arcs exactly.
  findHang(world, x, y, z, rMin, rMax) {
    for (let i = 0; i < 28; i++) {
      const a = Math.random() * Math.PI * 2, r = rMin + Math.random() * (rMax - rMin);
      const lx = Math.floor(x + Math.cos(a) * r), lz = Math.floor(z + Math.sin(a) * r);
      for (let ly = Math.floor(y) + 5; ly >= Math.floor(y) - 2; ly--) {
        if (IS_LEAVES(world.getBlock(lx, ly, lz)) && !world.isSolid(lx, ly - 1, lz) && !world.isSolid(lx, ly - 2, lz)) return { x: lx + 0.5, y: ly - 1.55, z: lz + 0.5, ly };
      }
    }
    return null;
  }
  thinkMonkey(m, dt, world, players) {
    m.timer -= dt;
    let near = null, nd = 1e9;
    for (const p of players) { const d = p.pos.distanceTo(m.pos); if (d < nd) { nd = d; near = p; } }
    m.lookAt = near && nd < 8 ? near : null;
    const hoot = () => { if (this._cam && this._cam.distanceTo(m.pos) < 20) this.mobSound(m); };
    const st = m.state;
    if (st === 'hang') {
      m.pos.set(m.hold.x, m.hold.y + Math.sin(m.age * 2) * 0.03, m.hold.z);
      if (!IS_LEAVES(world.getBlock(Math.floor(m.hold.x), m.hold.ly, Math.floor(m.hold.z)))) { m.state = 'idle'; m.timer = 2; return { wantX: 0, wantZ: 0, speed: 0 }; } // branch gone: fall
      if (near && nd < 3) m.timer = Math.min(m.timer, 0.3); // too close: move on
      if (m.timer <= 0) {
        const next = Math.random() < 0.88 || (near && nd < 6) ? this.findHang(world, m.pos.x, m.pos.y + 1.55, m.pos.z, 2.2, 6) : null;
        if (next) { m.from = m.pos.clone(); m.to = next; m.swingT = 0; m.swingDur = 0.45 + Math.hypot(next.x - m.pos.x, next.z - m.pos.z) * 0.14; m.state = 'swing'; if (Math.random() < 0.35) hoot(); }
        else { m.state = 'idle'; m.timer = 4 + Math.random() * 6; return { wantX: 0, wantZ: 0, speed: 0 }; } // let go and drop
      }
      return { kine: true };
    }
    if (st === 'swing' || st === 'climb') {
      m.swingT += dt / m.swingDur; const t = Math.min(1, m.swingT), A = m.from, Bp = m.to;
      const e = st === 'swing' ? t : t * t * (3 - 2 * t), dip = st === 'swing' ? Math.min(1.8, 0.35 + Math.hypot(Bp.x - A.x, Bp.z - A.z) * 0.3) : 0;
      m.pos.set(A.x + (Bp.x - A.x) * e, A.y + (Bp.y - A.y) * e - Math.sin(t * Math.PI) * dip, A.z + (Bp.z - A.z) * e);
      m.yaw += wrap(Math.atan2(Bp.x - A.x, Bp.z - A.z) - m.yaw) * Math.min(1, dt * 10);
      if (t >= 1) { m.hold = Bp; m.state = 'hang'; m.timer = 1 + Math.random() * 4; }
      return { kine: true };
    }
    // On the ground: scamper and forage; climb back into the trees when spooked or bored.
    let wantX = 0, wantZ = 0, speed = m.info.speed;
    if ((near && nd < 5) || m.timer <= 0) {
      const up = this.findHang(world, m.pos.x, m.pos.y + 2, m.pos.z, 0.5, 5);
      if (up) { m.from = m.pos.clone(); m.to = up; m.swingT = 0; m.swingDur = 0.5 + m.pos.distanceTo(new THREE.Vector3(up.x, up.y, up.z)) * 0.25; m.state = 'climb'; hoot(); return { kine: true }; }
      if (near && nd < 5) { m.yaw += wrap(Math.atan2(m.pos.x - near.pos.x, m.pos.z - near.pos.z) - m.yaw) * Math.min(1, dt * 6); wantX = Math.sin(m.yaw); wantZ = Math.cos(m.yaw); speed *= 1.6; m.state = 'flee'; return { wantX, wantZ, speed }; }
      m.timer = 3 + Math.random() * 5; m.goal = Math.random() < 0.6 ? [m.pos.x + (Math.random() - 0.5) * 10, m.pos.z + (Math.random() - 0.5) * 10] : null; m.state = 'idle';
    }
    if (m.goal) {
      const dx = m.goal[0] - m.pos.x, dz = m.goal[1] - m.pos.z;
      if (Math.hypot(dx, dz) < 0.8 || (m.stuckT || 0) > 0.6) { m.goal = null; m.stuckT = 0; }
      else { m.yaw += wrap(Math.atan2(dx, dz) - m.yaw) * Math.min(1, dt * 6); if (m.safeAt(world, m.pos.x + Math.sin(m.yaw) * 0.8, m.pos.z + Math.cos(m.yaw) * 0.8)) { wantX = Math.sin(m.yaw); wantZ = Math.cos(m.yaw); } else m.goal = null; }
    }
    if (Math.random() < dt * 0.05) hoot();
    return { wantX, wantZ, speed };
  }
  animMonkey(m, P, s, a, dt) {
    const t = m.age, st = m.state;
    P.tail.rotation.x = 0.3 + Math.sin(t * 1.7) * 0.25; P.tail.rotation.y = Math.sin(t * 1.1) * 0.4;
    if (st === 'hang') {
      // one arm up holding the leaves, the other dangling and swinging, legs kicking lazily
      P.armR.rotation.x = Math.PI; P.armL.rotation.x = -0.3 + Math.sin(t * 1.5) * 0.4; P.armL.rotation.z = 0.3;
      P.legL.rotation.x = Math.sin(t * 2) * 0.3; P.legR.rotation.x = -Math.sin(t * 2) * 0.3; P.tail.rotation.x = -0.6 + Math.sin(t * 1.4) * 0.3;
      m.inner.rotation.z = Math.sin(t * 1.2) * 0.12; m.inner.rotation.x = 0;
    } else if (st === 'swing') {
      const k = Math.min(1, m.swingT || 0), lead = Math.sin(k * Math.PI);
      P.armR.rotation.x = Math.PI - 0.4 * (1 - k); P.armL.rotation.x = -Math.PI * 0.55 - lead * 1.4; // reaching for the next hold
      P.legL.rotation.x = P.legR.rotation.x = -0.7 * lead; P.tail.rotation.x = -0.9;
      m.inner.rotation.x = -0.35 * Math.cos(k * Math.PI); m.inner.rotation.z = 0;
    } else if (st === 'climb') {
      const c = Math.sin(t * 14);
      P.armL.rotation.x = -2.6 + c * 0.5; P.armR.rotation.x = -2.6 - c * 0.5; P.legL.rotation.x = -0.6 - c * 0.4; P.legR.rotation.x = -0.6 + c * 0.4;
      m.inner.rotation.x = 0; m.inner.rotation.z = 0;
    } else {
      // four-limbed knuckle-walk: arms work like front legs
      m.inner.rotation.x = 0.55 * Math.min(1, a * 2); m.inner.rotation.z = 0;
      const g = Math.sin(s * 1.3) * 0.8 * a;
      P.armL.rotation.x = -0.55 * Math.min(1, a * 2) + g; P.armR.rotation.x = -0.55 * Math.min(1, a * 2) - g;
      P.legL.rotation.x = -g; P.legR.rotation.x = g; P.head.rotation.x -= 0.45 * Math.min(1, a * 2);
      if (a < 0.1 && Math.sin(t * 0.9 + m.id) > 0.6) { P.armR.rotation.x = -1.9 + Math.sin(t * 9) * 0.15; P.head.rotation.x = 0.2; } // scratching / eating
      m.inner.position.y = Math.abs(Math.sin(s * 1.3)) * 0.05 * a;
    }
  }

  // ----- villagers -----
  // Villagers keep a routine instead of drifting at random: by day they work their trade by their house,
  // now and then gather in the square to chat with neighbours, and at night they go home and sleep.
  // Kids play tag around the square. Everyone stops to look at you when you come close.
  thinkVillager(m, dt, world, players) {
    m.timer -= dt; m.talkT = Math.max(0, (m.talkT || 0) - dt);
    let near = null, nd = 1e9;
    for (const p of players) { const d = p.pos.distanceTo(m.pos); if (d < nd) { nd = d; near = p; } }
    let wantX = 0, wantZ = 0, speed = m.info.speed * (m.kid ? 1.5 : 1) * (m.civ === 2 ? 1.15 : m.civ === 1 ? 0.9 : 1);
    m.lookAt = near && nd < 6 ? near : null;
    if (m.talkT > 0 || m.state === 'talk') { if (near) m.lookAt = near; if (m.talkT <= 0) m.state = 'idle'; return { wantX, wantZ, speed: 0 }; }
    if (m.state === 'flee' && m.fleeFrom) {
      const ax = m.pos.x - m.fleeFrom.x, az = m.pos.z - m.fleeFrom.z;
      m.yaw += wrap(Math.atan2(ax, az) - m.yaw) * Math.min(1, dt * 8); wantX = Math.sin(m.yaw); wantZ = Math.cos(m.yaw); speed *= 2.2;
      if (m.timer <= 0) { m.state = 'idle'; m.timer = 1; m.plan = null; }
      return { wantX, wantZ, speed };
    }
    const night = this.ctx.night ? this.ctx.night() : false;
    const h = m.home || (m.home = { x: m.pos.x, z: m.pos.z }), sq = m.sq || h;
    const goTo = (tx, tz, arrive = 0.8, k = 1) => {
      const dx = tx - m.pos.x, dz = tz - m.pos.z;
      if (Math.hypot(dx, dz) < arrive) return true;
      m.yaw += wrap(Math.atan2(dx, dz) - m.yaw) * Math.min(1, dt * 5);
      if (m.safeAt(world, m.pos.x + Math.sin(m.yaw) * 0.9, m.pos.z + Math.cos(m.yaw) * 0.9)) { wantX = Math.sin(m.yaw); wantZ = Math.cos(m.yaw); speed *= k; }
      if ((m.stuckT || 0) > 0.8) { m.stuckT = 0; return true; } // close enough
      return false;
    };
    const face = (tx, tz) => { m.yaw += wrap(Math.atan2(tx - m.pos.x, tz - m.pos.z) - m.yaw) * Math.min(1, dt * 4); };
    const R = r => (Math.random() - 0.5) * 2 * r;
    if (m.timer <= 0 || !m.plan || (!m.goal && m.plan !== 'stroll') || (night && m.plan !== 'home' && !m.kid) || (!night && m.plan === 'home')) {
      // The day is split into shifts (offset per person, so not everyone moves at once).
      const shift = Math.floor((performance.now() / 1000 + (m.id * 17.3) % 50) / 50) % 4;
      m.timer = 6 + Math.random() * 6; m.partner = null; m.state = 'idle';
      if (night && (!m.kid || Math.random() < 0.85)) { m.plan = 'home'; m.goal = [h.x + R(0.6), h.z + R(0.6)]; m.timer = 20; }
      else if (m.kid) { m.plan = 'play'; m.goal = [sq.x + R(6), sq.z + R(6)]; }
      else if (shift < 2) { m.plan = 'work'; m.goal = [h.x + R(3), h.z + R(3)]; m.timer = 10 + Math.random() * 10; }
      else if (shift === 2) { m.plan = 'gather'; m.goal = [sq.x + R(2.5), sq.z + R(2.5)]; m.timer = 14 + Math.random() * 8; }
      else { m.plan = 'stroll'; m.goal = [h.x + R(8), h.z + R(8)]; }
    }
    // Someone walks up: they stop what they're doing and look (unless they're asleep or busy hammering).
    if (nd < 3.2 && m.state !== 'sleep' && m.state !== 'work') { m.state = 'idle'; face(near.pos.x, near.pos.z); return { wantX: 0, wantZ: 0, speed: 0 }; }
    if (m.plan === 'home') {
      if (m.state === 'sleep' || !m.goal || goTo(m.goal[0], m.goal[1], 0.7)) { m.state = 'sleep'; m.lookAt = null; }
    } else if (m.plan === 'work') {
      if (m.state === 'work' || !m.goal || goTo(m.goal[0], m.goal[1])) { m.state = 'work'; if (nd < 3.2) m.lookAt = null; }
    } else if (m.plan === 'gather') {
      if (m.state === 'chat' || !m.goal || goTo(m.goal[0], m.goal[1], 1)) {
        // Find a neighbour in the square and chat.
        if ((!m.partner || m.partner.deadT >= 0) && (m.scanT = (m.scanT || 0) - dt) <= 0 && (m.scanT = 1)) for (const o of this.mobs.values()) if (o !== m && o.type === 'villager' && !o.kid && o.deadT < 0 && o.pos.distanceTo(m.pos) < 5) { m.partner = o; break; }
        if (m.partner) {
          m.state = 'chat'; face(m.partner.pos.x, m.partner.pos.z); m.lookAt = m.partner;
          if (m.partner.plan === 'gather' && !m.partner.partner) m.partner.partner = m;
          m.banterT = (m.banterT ?? 3 + Math.random() * 6) - dt;
          if (m.banterT <= 0) { m.banterT = 14 + Math.random() * 12; if (m.partner.state === 'chat' && this.ctx.banter) this.ctx.banter(m, m.partner); }
        } else m.state = 'idle';
      }
    } else if (m.plan === 'play') {
      // Tag: chase the nearest other kid, or run laps of the square.
      if (!m.partner && (m.scanT = (m.scanT || 0) - dt) <= 0 && (m.scanT = 1.5)) for (const o of this.mobs.values()) if (o !== m && o.kid && o.deadT < 0 && o.pos.distanceTo(m.pos) < 14) { m.partner = o; break; }
      if (m.partner && m.id % 2) { if (goTo(m.partner.pos.x, m.partner.pos.z, 1.1, 1.3)) { m.timer = 0; m.squash = 0.4; } }
      else if (!m.goal || goTo(m.goal[0], m.goal[1], 0.8, 1.2)) m.goal = [sq.x + R(6), sq.z + R(6)];
    } else if (m.goal && goTo(m.goal[0], m.goal[1])) m.goal = null;
    m.soundT -= dt;
    if (m.soundT <= 0) { m.soundT = 10 + Math.random() * 20; if (nd < 12 && m.state !== 'sleep') this.mobSound(m); }
    return { wantX, wantZ, speed };
  }

  // ----- the alien: just chilling. Takes a puff, blows smoke, sways to music only he can hear. -----
  thinkAlien(m, dt, world, players) {
    m.talkT = Math.max(0, (m.talkT || 0) - dt); m.timer -= dt; m.giggleT = Math.max(0, (m.giggleT || 0) - dt);
    if (!m.home) m.home = { x: m.pos.x, z: m.pos.z };
    let near = null, nd = 1e9;
    for (const p of players) { const d = p.pos.distanceTo(m.pos); if (d < nd) { nd = d; near = p; } }
    m.lookAt = near && nd < 10 ? near : null;
    const face = (tx, tz, k = 3) => { m.yaw += wrap(Math.atan2(tx - m.pos.x, tz - m.pos.z) - m.yaw) * Math.min(1, dt * k); };
    if (m.talkT > 0 || m.state === 'talk') { if (near) face(near.pos.x, near.pos.z, 5); if (m.talkT <= 0) { m.state = 'idle'; m.timer = 2; } return { wantX: 0, wantZ: 0, speed: 0 }; }
    // Someone walks up: he notices (eventually), stands up and turns to vibe with them.
    if (near && nd < 4.5 && m.state !== 'idle' && m.state !== 'giggle') { m.state = 'idle'; m.timer = 4 + Math.random() * 3; }
    if (near && nd < 4.5) face(near.pos.x, near.pos.z, 2);
    let wantX = 0, wantZ = 0, speed = m.info.speed * 0.7;
    if (m.timer <= 0) {
      const r = Math.random(), night = this.ctx.night ? this.ctx.night() : false;
      if (near && nd < 4.5) { m.state = 'idle'; m.timer = 3; }
      else if (r < 0.4) { const a = Math.random() * Math.PI * 2, d = 2 + Math.random() * 6; m.goal = [m.home.x + Math.cos(a) * d, m.home.z + Math.sin(a) * d]; m.state = 'wander'; m.timer = 10; }
      else if (r < 0.62) { m.state = 'sit'; m.timer = 12 + Math.random() * 15; }
      else if (r < 0.75 + (night ? 0.15 : 0)) { m.state = 'gaze'; m.timer = 8 + Math.random() * 8; }
      else if (r < 0.85) { m.state = 'giggle'; m.timer = 1.6 + Math.random(); m.giggleT = m.timer; if (this._cam && this._cam.distanceTo(m.pos) < 14) for (let i = 0; i < 5; i++) setTimeout(() => playTone(620 + Math.random() * 200 - i * 40, 0.06, 'sine', 0.03), i * 120); }
      else { m.state = 'idle'; m.timer = 3 + Math.random() * 5; }
    }
    if (m.state === 'wander' && m.goal) {
      const dx = m.goal[0] - m.pos.x, dz = m.goal[1] - m.pos.z;
      if (Math.hypot(dx, dz) < 0.7 || (m.stuckT || 0) > 0.8) { m.state = 'idle'; m.timer = 2 + Math.random() * 4; m.stuckT = 0; }
      else {
        face(m.goal[0], m.goal[1], 2.5);
        const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
        if (m.safeAt(world, m.pos.x + fx * 0.8, m.pos.z + fz * 0.8)) { wantX = fx; wantZ = fz; speed *= 0.8 + Math.sin(m.age * 0.9) * 0.2; } // meandering pace
        else { m.state = 'idle'; m.timer = 2; }
      }
    }
    if (near && nd > 12 && nd < 30 && Math.random() < dt * 0.05) this.mobSound(m);
    return { wantX, wantZ, speed };
  }

  mobSound(m) {
    if (!m.info.sound) return;
    const [f, d, t] = m.info.sound, k = (m.baby ? 1.6 : 1) * (0.9 + Math.random() * 0.2);
    if (m.type === 'monkey') { [0, 1, 2, 3].forEach(i => setTimeout(() => playTone((i < 2 ? 520 : 820) * k + i * 30, i < 3 ? 0.08 : 0.2, 'square', 0.03), i * 130)); return; } // ooh ooh ooh AAH
    if (m.type === 'frog') { m.croakT = 0.6; playTone(f * k, d, t, 0.045); setTimeout(() => playTone(f * k * 1.35, d * 1.4, t, 0.045), 110); return; } // rib-bit
    if (m.type === 'fox') { playTone(f * k, d, t, 0.04); setTimeout(() => playTone(f * k * 1.5, d * 0.7, t, 0.035), 90); return; } // yip-yip
    if (m.type === 'penguin') { playTone(f * k, d, t, 0.035); setTimeout(() => playTone(f * k * 0.8, d * 1.6, t, 0.035), 120); return; } // squawk
    if (m.type === 'deer') { playTone(f * k, d, t, 0.03); setTimeout(() => playTone(f * k * 0.6, d * 2, 'sine', 0.03), 80); return; } // alarm snort
    playTone(f * k, d, t, 0.05);
  }

  update(dt, camPos) {
    const world = this.ctx.world(); if (!world) return;
    const players = this.ctx.players();
    if (this.authority) this.naturalSpawn(dt);
    for (const m of [...this.mobs.values()]) {
      if (m.deadT >= 0) { m.deadT += dt; if (m.deadT > 0.9) { this.ctx.fx().burst(m.pos.x, m.pos.y + m.h / 2, m.pos.z, [0.9, 0.9, 0.9], 14, 2, { glow: false, grav: -1, life: 0.6 }); this.remove(m); continue; } }
      else if (this.authority) {
        if (m.rider) {/* driven by rider */ }
        else if (world.isLoaded(m.pos.x, m.pos.z)) {
          for (const k in m.status) { m.status[k] -= dt; if (m.status[k] <= 0) delete m.status[k]; }
          if (m.status.burn && Math.random() < dt) this.hurt(m, 1, null, 0);
          const held = m.status.freeze || m.status.web || m.status.stun;
          // Far from everyone: think ~6 times a second instead of every frame (physics still runs every frame).
          let nd2 = 1e9; for (const p of players) { const dx = p.pos.x - m.pos.x, dz = p.pos.z - m.pos.z, d = dx * dx + dz * dz; if (d < nd2) nd2 = d; }
          m.thinkAcc = (m.thinkAcc || 0) + dt;
          let ai;
          if (held) ai = { wantX: 0, wantZ: 0, speed: 0, swim: m.info.swim && !m.flopT, fly: m.info.fly };
          else if (nd2 > 1024 && m.lastAi && m.thinkAcc < 0.16 && !m.lastAi.kine) ai = m.lastAi;
          else { ai = this.think(m, m.thinkAcc, world, players); m.thinkAcc = 0; m.lastAi = ai; }
          if (ai.kine) { m.vel.set(0, 0, 0); m.onGround = false; }
          else if (ai.swim || ai.fly) m.move3(dt, world, ai, !!ai.swim);
          else m.physics(dt, world, ai.wantX, ai.wantZ, ai.speed);
        }
        // despawn far away
        let far = true; for (const p of players) if (p.pos.distanceTo(m.pos) < (m.info.hostile ? 64 : 110)) far = false;
        if (far) { this.remove(m); continue; }
      } else if (!m.rider || !m.riderLocal) {
        m.pos.lerp(m.target, Math.min(1, dt * 10));
      }
      m.hurtT = Math.max(0, m.hurtT - dt);
      this.animate(m, dt, camPos);
    }
    // hatching eggs
    for (let i = this.hatching.length - 1; i >= 0; i--) {
      const h = this.hatching[i]; h.t += dt;
      const fx = this.ctx.fx();
      const k = h.t / 1.8;
      const wob = Math.sin(h.t * (10 + h.t * 14)) * Math.min(0.6, h.t * 0.4);
      h.mesh.rotation.z = wob; h.mesh.position.y = h.y + 0.28 + Math.abs(Math.sin(h.t * 9)) * 0.04 * k;
      h.mesh.scale.setScalar(Math.min(1, h.t * 5) * (1 + (k > 0.85 ? (k - 0.85) * 1.6 : 0)));
      if (h.t > h.nextTick) { h.nextTick += 0.45 - k * 0.25; playTone(1200 + Math.random() * 400, 0.03, 'square', 0.04); fx.burst(h.x, h.y + 0.4, h.z, [1, 1, 0.8], 3, 1.2, { glow: true, grav: 0, life: 0.4 }); }
      if (h.t >= 1.8) {
        const col = new THREE.Color(h.c0), col2 = new THREE.Color(h.c1);
        fx.burst(h.x, h.y + 0.35, h.z, [[col.r, col.g, col.b], [col2.r, col2.g, col2.b]], 22, 3.5, { glow: false, grav: 12, life: 0.9 });
        fx.burst(h.x, h.y + 0.35, h.z, [1, 0.95, 0.6], 16, 2.5, { glow: true, grav: -1, life: 0.7 });
        fx.ring(h.x, h.y + 0.05, h.z, [1, 0.9, 0.5], 1.6, 0.45);
        playTone(500, 0.12, 'triangle', 0.08); playSound('glass', 'dig');
        this.scene.remove(h.mesh); h.mesh.material.dispose();
        this.hatching.splice(i, 1);
        if (this.authority) { const m = this.spawn(h.type, h.x, h.y + 0.1, h.z, { baby: h.baby, pop: true }); m.yaw = Math.random() * 6.28; m.squash = 1; }
      }
    }
    // drops
    for (const d of [...this.drops.values()]) this.updateDrop(d, dt, world);
  }

  // ----- animation -----
  animate(m, dt, camPos) {
    const P = m.parts, info = m.info; this._cam = camPos;
    const moved = Math.hypot(m.pos.x - m.prevPos.x, m.pos.z - m.prevPos.z);
    const airborne = Math.abs(m.pos.y - m.prevPos.y) > 0.004;
    m.prevPos.copy(m.pos);
    const spd = moved / Math.max(dt, 1e-4);
    m.speedVis += (spd - m.speedVis) * Math.min(1, dt * 8);
    if (!this.authority && spd > 0.3) { const ty = Math.atan2(m.target.x - m.pos.x, m.target.z - m.pos.z); m.yaw += wrap(ty - m.yaw) * Math.min(1, dt * 8); }
    m.root.position.copy(m.pos);
    const camD = camPos ? camPos.distanceTo(m.pos) : 0;
    m.root.visible = !camPos || camD < 48;
    if (!m.root.visible) return;
    m.root.rotation.set(0, m.yaw, 0);
    m.age += dt;
    const target = Math.min(1, m.speedVis / info.speed);
    m.amt += (target - m.amt) * Math.min(1, dt * 6);
    m.phase += dt * (4 + m.speedVis * 3.2) * (m.amt > 0.05 ? 1 : 0);
    const s = m.phase, a = m.amt;
    for (const p of Object.values(P)) { p.rotation.set(0, 0, 0); p.position.copy(p.userData.rest); }
    m.inner.position.y = 0;
    // spawn pop + squash
    m.spawnPop = Math.min(1, m.spawnPop + dt * 2.5);
    const pop = m.spawnPop < 1 ? 1 + Math.sin(m.spawnPop * Math.PI * 2.5) * (1 - m.spawnPop) * 0.5 : 1;
    m.squash = Math.max(0, m.squash - dt * 3);
    const breathe = 1 + Math.sin(m.age * 2.2) * 0.012;
    const sq = m.squash * 0.18;
    m.inner.scale.set(PXM * m.scale * pop * (1 + sq), PXM * m.scale * pop * breathe * (1 - sq), PXM * m.scale * pop * (1 + sq));
    // head look
    let hy = 0, hp = 0;
    if (m.lookAt && m.lookAt.pos) {
      const dx = m.lookAt.pos.x - m.pos.x, dz = m.lookAt.pos.z - m.pos.z;
      hy = Math.max(-1, Math.min(1, wrap(Math.atan2(dx, dz) - m.yaw)));
      hp = Math.max(-0.5, Math.min(0.5, -((m.lookAt.pos.y + 1.4) - (m.pos.y + m.h)) / Math.max(1, Math.hypot(dx, dz))));
    } else if (m.state === 'idle') { hy = Math.sin(m.age * 0.7 + m.id) * 0.5; hp = Math.sin(m.age * 0.4 + m.id * 2) * 0.15; }
    const grazing = m.state === 'graze' || m.netState === 2;
    if (grazing) { hp = 0.95 + Math.sin(m.age * 14) * 0.06; hy = Math.sin(m.age * 1.3) * 0.15; }
    m.headYaw += (hy - m.headYaw) * Math.min(1, dt * 5); m.headPitch += (hp - m.headPitch) * Math.min(1, dt * 6);
    if (P.head) { P.head.rotation.y = m.headYaw; P.head.rotation.x = m.headPitch; }
    if (m.state === 'freeze') m.headYaw *= 0.9;
    // ear twitches
    m.earT -= dt; if (m.earT <= 0) { m.earT = 1.5 + Math.random() * 4; (Math.random() < 0.5 ? (m.earL = 1) : (m.earR = 1)); }
    m.earL = Math.max(0, m.earL - dt * 4); m.earR = Math.max(0, m.earR - dt * 4);
    const tw = x => Math.sin(x * Math.PI * 3) * x;

    if (m.type === 'hen') {
      P.legL.rotation.x = Math.sin(s * 1.6) * 0.9 * a; P.legR.rotation.x = -Math.sin(s * 1.6) * 0.9 * a;
      P.body.rotation.z = Math.sin(s * 1.6) * 0.08 * a;                       // waddle
      P.head.position.z += Math.sin(s * 3.2) * 0.9 * a;                       // head bob
      m.peckT = Math.max(0, m.peckT - dt);
      if (m.peckT > 0) P.head.rotation.x = Math.max(0, Math.sin(m.peckT * 12)) * 1.1;
      const flap = airborne || m.state === 'flee' || m.hurtT > 0;
      m.wingFlap += ((flap ? 1 : 0) - m.wingFlap) * Math.min(1, dt * 8);
      const wf = Math.sin(m.age * 28) * 0.9 * m.wingFlap + 0.05;
      P.wingL.rotation.z = -wf; P.wingR.rotation.z = wf;
    } else if (m.type === 'monkey') {
      this.animMonkey(m, P, s, a, dt);
    } else if (info.humanoid) {
      this.animHumanoid(m, P, s, a, dt);
    } else if (m.type === 'bunny') {
      // Hop: cycle tied to phase while moving; squash on landing.
      const moving = a > 0.15;
      const hopPhase = (s * 0.5) % 1;
      const lift = moving ? Math.sin(hopPhase * Math.PI) : 0;
      m.inner.position.y = lift * 0.45 * m.scale;
      P.body.rotation.x = moving ? (hopPhase < 0.5 ? -0.35 : 0.25) * lift : 0;
      P.legBL.rotation.x = P.legBR.rotation.x = moving ? (hopPhase < 0.5 ? 1.0 : -0.2) * lift : 0;
      P.legFL.rotation.x = P.legFR.rotation.x = moving ? (hopPhase < 0.5 ? -0.8 : 0.6) * lift : 0;
      if (moving && hopPhase > 0.92 && !m._landed) { m.squash = 0.6; m._landed = true; } if (hopPhase < 0.5) m._landed = false;
      P.earL.rotation.x = P.earR.rotation.x = moving ? 0.5 * lift + 0.2 : -0.05;
      P.earL.rotation.z = -0.12 - tw(m.earL) * 0.4; P.earR.rotation.z = 0.12 + tw(m.earR) * 0.4;
      P.head.position.y += Math.sin(m.age * 18) * 0.08 * (moving || m.state === 'freeze' || m.state === 'sleep' ? 0 : 1);  // nose wiggle
      P.tail.rotation.x = Math.sin(m.age * 6) * 0.1;
    } else if (m.type === 'fish') {
      const out = !!m.flopT && m.flopT > 0;
      const w = Math.sin(m.age * (7 + m.speedVis * 5)) * (0.35 + Math.min(1, m.speedVis) * 0.3);
      P.tail.rotation.y = w; P.body.rotation.y = -w * 0.25;
      P.body.rotation.x = -Math.max(-0.6, Math.min(0.6, m.vel.y * 0.4));
      if (out) { m.root.rotation.z = Math.PI / 2; P.tail.rotation.y = Math.sin(m.age * 25) * 0.7; }
      m.inner.position.y = out ? 0.1 : Math.sin(m.age * 2 + m.id) * 0.02;
    } else if (m.type === 'butterfly') {
      const rest = m.state === 'sleep';
      const f = rest ? 1.25 + Math.sin(m.age * 1.2) * 0.1 : 0.45 + Math.sin(m.age * 24 + m.id) * 0.85;
      P.wingL.rotation.z = f; P.wingR.rotation.z = -f;
      P.body.rotation.x = rest ? 0 : -0.25 + Math.sin(m.age * 24 + m.id) * 0.08;
      m.inner.position.y = rest ? 0 : Math.sin(m.age * 12 + m.id) * 0.03;
    } else if (m.type === 'frog') {
      const moving = a > 0.15, hp = (s * 0.45) % 1, lift = moving ? Math.sin(hp * Math.PI) : 0;
      m.inner.position.y = lift * 0.35 * m.scale;
      P.body.rotation.x = -0.35 * lift; P.head.rotation.x -= 0.2 * lift;
      P.legBL.rotation.x = P.legBR.rotation.x = 1.0 * lift; P.legFL.rotation.x = P.legFR.rotation.x = -0.7 * lift;
      if (moving && hp > 0.92 && !m._landed) { m.squash = 0.5; m._landed = true; } if (hp < 0.5) m._landed = false;
      m.croakT = Math.max(0, (m.croakT || 0) - dt);
      P.sac.scale.setScalar(1 + Math.sin(Math.min(1, m.croakT / 0.6) * Math.PI * 2) ** 2 * 1.1);
      P.head.position.y += Math.sin(m.age * 3) * 0.05; // throat breathing
    } else if (m.type === 'penguin') {
      m.slide = (m.slide || 0) + (((m.state === 'flee') ? 1 : 0) - (m.slide || 0)) * Math.min(1, dt * 6);
      const w = Math.sin(s * 1.6) * a * (1 - m.slide);
      P.legL.rotation.x = w * 0.7; P.legR.rotation.x = -w * 0.7;
      P.body.rotation.z = w * 0.22; P.head.rotation.z = -w * 0.12;                     // waddle
      const flap = m.hurtT > 0 || m.slide > 0.5 ? Math.sin(m.age * 20) * 0.5 : 0;
      P.wingL.rotation.z = 0.12 + Math.abs(w) * 0.25 + flap; P.wingR.rotation.z = -0.12 - Math.abs(w) * 0.25 - flap;
      m.inner.rotation.x = m.slide * Math.PI / 2;                                        // belly slide
      m.inner.position.y = m.slide * 0.18 * m.scale;
      if (m.slide > 0.5) { P.legL.rotation.x = P.legR.rotation.x = 1.2; P.wingL.rotation.z = 0.9; P.wingR.rotation.z = -0.9; if (Math.random() < dt * 10) this.ctx.fx().burst(m.pos.x, m.pos.y + 0.05, m.pos.z, [0.92, 0.95, 1], 2, 1, { glow: false, grav: 6, life: 0.35 }); }
    } else {
      // Quadruped diagonal gait.
      const legAmp = ({ yak: 0.6, camel: 0.5, turtle: 0.45, deer: 0.85, fox: 0.85 }[m.type] || 0.75) * a;
      P.legFL.rotation.x = Math.sin(s) * legAmp; P.legBR.rotation.x = Math.sin(s) * legAmp;
      P.legFR.rotation.x = -Math.sin(s) * legAmp; P.legBL.rotation.x = -Math.sin(s) * legAmp;
      P.body.position.y += Math.abs(Math.sin(s)) * 0.45 * a;
      P.body.rotation.z = Math.sin(s) * 0.03 * a;
      if (P.wool) { P.wool.position.y = P.body.position.y; P.wool.rotation.z = P.body.rotation.z; }
      P.head.position.y += Math.abs(Math.sin(s)) * 0.35 * a;
      m.tailT += dt * (m.state === 'love' ? 14 : 3);
      if (P.tail) { P.tail.rotation.z = Math.sin(m.tailT) * (m.type === 'yak' ? 0.25 : 0.4); P.tail.rotation.x = m.type === 'boar' ? 0.3 : 0.1; }
      if (P.earL) { P.earL.rotation.z = tw(m.earL) * 0.6; P.earR.rotation.z = -tw(m.earR) * 0.6; }
      if (m.rider) { P.legFL.rotation.x *= 1.3; P.legBR.rotation.x *= 1.3; P.legFR.rotation.x *= 1.3; P.legBL.rotation.x *= 1.3; }
      if (m.type === 'camel') { P.head.rotation.x += Math.sin(s) * 0.08 * a; P.body.rotation.z = Math.sin(s) * 0.06 * a; } // pacing sway
      if (m.type === 'deer' && (m.state === 'flee' || m.netState === 3)) { // bounding gait, white tail up
        const b = Math.abs(Math.sin(s * 0.5));
        m.inner.position.y = b * 0.3 * m.scale; P.body.rotation.x = Math.cos(s * 0.5) * 0.18;
        P.legFL.rotation.x = P.legFR.rotation.x = -0.9 * b; P.legBL.rotation.x = P.legBR.rotation.x = 0.9 * b;
        P.tail.rotation.x = -1.3; P.head.rotation.x = -0.25;
      }
      if (m.type === 'fox') {
        P.tail.rotation.x = 0.35 - a * 0.25; P.tail.rotation.y = Math.sin(m.age * 2) * 0.25;
        if (m.state === 'stalk') { m.inner.position.y = -0.1 * m.scale; P.head.rotation.x = 0.35; P.tail.rotation.x = 0.1; P.earL.rotation.x = P.earR.rotation.x = -0.3; }
        if (m.state === 'pounce') { P.legFL.rotation.x = P.legFR.rotation.x = -1.2; P.legBL.rotation.x = P.legBR.rotation.x = 1.1; P.body.rotation.x = -0.3; }
      }
      if (m.type === 'turtle') {
        m.hideAmt = (m.hideAmt || 0) + (((m.state === 'hide' || m.state === 'freeze') ? 1 : 0) - (m.hideAmt || 0)) * Math.min(1, dt * 8);
        const h = m.hideAmt;
        P.head.position.z -= 3.8 * h; P.head.scale.setScalar((m.baby ? 1.45 : 1) * (1 - 0.4 * h)); P.tail.scale.setScalar(1 - h * 0.9);
        for (const n of ['legFL', 'legFR', 'legBL', 'legBR']) { P[n].position.y += 1.6 * h; P[n].scale.setScalar(1 - 0.5 * h); }
        m.inner.position.y = -0.1 * h * m.scale;
      }
    }
    // Behaviour poses: sleeping, rooting, freezing, scratching, dust-bathing.
    const st = m.state;
    m.sleepAmt += ((st === 'sleep' && SLEEPERS.has(m.type) ? 1 : 0) - m.sleepAmt) * Math.min(1, dt * 2);
    if (m.sleepAmt > 0.01) {
      const k = m.sleepAmt;
      m.inner.position.y = -({ yak: 0.5, boar: 0.32, sheep: 0.4, hen: 0.22, bunny: 0.1, deer: 0.5, fox: 0.2, camel: 0.8 }[m.type] || 0) * k * m.scale;
      for (const n of ['legFL', 'legFR', 'legL', 'legR']) if (P[n]) P[n].rotation.x = 1.45 * k;
      for (const n of ['legBL', 'legBR']) if (P[n]) P[n].rotation.x = (m.type === 'bunny' ? 0 : -1.45) * k;
      if (P.head) { P.head.rotation.x = 0.55 * k + Math.sin(m.age * 1.1) * 0.03; P.head.rotation.y = 0.5 * k * (m.id % 2 ? 1 : -1); }
      if (P.earL && m.type === 'bunny') { P.earL.rotation.x = P.earR.rotation.x = -1.2 * k; }
      if (P.wingL) { P.wingL.rotation.z = -0.15 * k; P.wingR.rotation.z = 0.15 * k; }
      m.inner.scale.y *= 1 + Math.sin(m.age * 1.3) * 0.025 * k; // slow sleepy breaths
      if (Math.random() < dt * 0.25) this.ctx.fx().emit({ x: m.pos.x, y: m.pos.y + m.h + 0.1, z: m.pos.z, vx: 0.1, vy: 0.35, vz: 0, life: 1.6, color: [0.85, 0.9, 1], grav: 0, drag: 0, glow: false, size: 0.08 });
    }
    if (st === 'root' && P.head) { P.head.rotation.x = 0.85 + Math.sin(m.age * 15) * 0.12; P.head.rotation.y = Math.sin(m.age * 2.3) * 0.35; if (Math.random() < dt * 4) this.ctx.fx().burst(m.pos.x + Math.sin(m.yaw) * 0.8, m.pos.y + 0.1, m.pos.z + Math.cos(m.yaw) * 0.8, [0.45, 0.32, 0.2], 2, 1.2, { glow: false, grav: 9, life: 0.4 }); }
    if (st === 'freeze' && m.type !== 'turtle') { if (P.earL) { P.earL.rotation.x = P.earR.rotation.x = -0.12; P.earL.rotation.z = -0.05; P.earR.rotation.z = 0.05; } m.inner.position.y = 0.03; if (P.body) P.body.rotation.x = -0.25; }
    if (st === 'scratch' && P.legL) { const k = Math.max(0, Math.sin(m.age * 11)); P.legL.rotation.x = -k * 1.1; P.legR.rotation.x = -Math.max(0, Math.sin(m.age * 11 + Math.PI)) * 1.1; if (k > 0.95 && Math.random() < 0.3) this.ctx.fx().burst(m.pos.x - Math.sin(m.yaw) * 0.3, m.pos.y + 0.05, m.pos.z - Math.cos(m.yaw) * 0.3, [0.5, 0.38, 0.25], 2, 1, { glow: false, grav: 9, life: 0.35 }); }
    if (st === 'dust' && P.body) {
      m.inner.position.y = -0.2 * m.scale; P.legL.rotation.x = P.legR.rotation.x = 1.4;
      P.body.rotation.z = Math.sin(m.age * 26) * 0.18; P.wingL.rotation.z = -0.5 - Math.sin(m.age * 30) * 0.4; P.wingR.rotation.z = 0.5 + Math.sin(m.age * 30) * 0.4;
      if (Math.random() < dt * 8) this.ctx.fx().burst(m.pos.x, m.pos.y + 0.1, m.pos.z, [0.72, 0.6, 0.42], 2, 1.4, { glow: false, grav: 3, life: 0.6 });
    }
    // Love hearts
    if ((m.love > 0 || m.netState === 4) && Math.random() < dt * 3) this.ctx.fx().emit({ x: m.pos.x + (Math.random() - 0.5) * 0.6, y: m.pos.y + m.h + 0.2, z: m.pos.z + (Math.random() - 0.5) * 0.6, vx: 0, vy: 0.8, vz: 0, life: 1, color: [1, 0.3, 0.5], grav: 0, drag: 0, glow: true });
    // Hurt flash & death tip-over
    const st2 = m.status || {};
    if (m.hurtT > 0) m.mat.emissive.setRGB(0.6, 0, 0);
    else if (st2.freeze) m.mat.emissive.setRGB(0.15, 0.4, 0.75);
    else if (st2.web) m.mat.emissive.setRGB(0.45, 0.45, 0.45);
    else if (st2.burn) m.mat.emissive.setRGB(0.5, 0.2, 0);
    else m.mat.emissive.setRGB(0, 0, 0);
    if (st2.burn && Math.random() < dt * 20) this.ctx.fx().emit({ x: m.pos.x + (Math.random() - 0.5) * m.w, y: m.pos.y + Math.random() * m.h, z: m.pos.z + (Math.random() - 0.5) * m.w, vx: 0, vy: 1.5, vz: 0, life: 0.4, color: Math.random() < 0.5 ? [1, 0.5, 0.1] : [1, 0.85, 0.3], grav: -1, drag: 1, glow: true });
    if (st2.stun && Math.random() < dt * 6) this.ctx.fx().emit({ x: m.pos.x + Math.cos(m.age * 6) * 0.4, y: m.pos.y + m.h + 0.2, z: m.pos.z + Math.sin(m.age * 6) * 0.4, vx: 0, vy: 0, vz: 0, life: 0.3, color: [1, 1, 0.4], grav: 0, drag: 0, glow: true });
    if (m.deadT >= 0) { m.root.rotation.z = Math.min(1, m.deadT * 2.5) * Math.PI / 2; m.mat.emissive.setRGB(0.5, 0, 0); }
  }

  animHumanoid(m, P, s, a, dt) {
    const sw = Math.sin(s * 0.9) * 0.9 * a;
    P.legL.rotation.x = sw; P.legR.rotation.x = -sw;
    P.armL.rotation.x = -sw * 0.8; P.armR.rotation.x = sw * 0.8;
    P.armL.rotation.z = 0.06 + Math.sin(m.age * 1.3) * 0.03; P.armR.rotation.z = -0.06 - Math.sin(m.age * 1.3) * 0.03;
    if (m.type === 'shade') {
      // Arms reach out; the whole body flickers and sways.
      const reach = m.state === 'chase' ? 1 : 0.3;
      P.armL.rotation.x = -1.45 * reach + Math.sin(m.age * 3) * 0.12; P.armR.rotation.x = -1.45 * reach + Math.sin(m.age * 3 + 1) * 0.12;
      m.swingT = Math.max(0, (m.swingT || 0) - dt);
      if (m.swingT > 0) { const k = Math.sin(m.swingT / 0.35 * Math.PI); P.armL.rotation.x -= k * 0.8; P.armR.rotation.x -= k * 0.8; }
      P.body.rotation.z = Math.sin(m.age * 2.1) * 0.05; P.head.rotation.z = Math.sin(m.age * 1.7) * 0.12;
      m.inner.position.y = Math.sin(m.age * 2) * 0.03;
      // Peeking round a trunk: the whole body leans out sideways, head tilted, one hand gripping the bark.
      // Frozen in the open: dead still, arms limp, head cocked.
      const side = m.id % 2 ? 1 : -1, peeking = m.state === 'peek' || m.netState === 16;
      m.peekK = (m.peekK || 0) + ((peeking ? 1 : 0) - (m.peekK || 0)) * Math.min(1, dt * (peeking ? 3 : 10));
      m.inner.rotation.z = side * 0.42 * m.peekK;
      if (m.peekK > 0.05) { P.head.rotation.z = -side * 0.5 * m.peekK; (side > 0 ? P.armL : P.armR).rotation.x = -1.6 * m.peekK; (side > 0 ? P.armL : P.armR).rotation.z = side * -0.6 * m.peekK; }
      if (m.state === 'still' || m.netState === 8) { P.armL.rotation.x = P.armR.rotation.x = 0; P.body.rotation.z = 0; P.head.rotation.z = 0.35; m.inner.position.y = 0; }
      if (Math.random() < dt * 6) this.ctx.fx().emit({ x: m.pos.x + (Math.random() - 0.5) * 0.5, y: m.pos.y + Math.random() * 0.6, z: m.pos.z + (Math.random() - 0.5) * 0.5, vx: 0, vy: 0.3, vz: 0, life: 0.9, color: [0.1, 0.08, 0.14], grav: -0.3, drag: 1, glow: false, size: 0.16 });
    } else if (m.type === 'villager') {
      this.animVillager(m, P, s, a, dt);
    } else if (m.type === 'alien') {
      this.animSmoker(m, P, dt);
      if (m.talkT > 0) P.head.rotation.x += Math.sin(m.age * 6) * 0.05;
      if (m.react) this.animReact(m, P, dt);
    }
  }

  // ----- villager body language: their trade, chatting, sleeping, and how each civilization carries itself -----
  animVillager(m, P, s, a, dt) {
    const t = m.age, still = a < 0.1, near = this._cam ? this._cam.distanceTo(m.pos) < 14 : false;
    if (m.civ === 1) { // cave folk: knuckle-dragging swagger, big arm swings, a bobbing head
      P.armL.rotation.x *= 1.6; P.armR.rotation.x *= 1.6; P.armL.rotation.z = 0.25; P.armR.rotation.z = -0.25;
      P.head.position.z += 0.6; P.head.rotation.x += 0.12 + Math.abs(Math.sin(s * 0.9)) * 0.15 * a; P.body.rotation.x = 0.1;
      if (!a) m.inner.position.y = 0;
    } else if (m.civ === 2 && still) { P.armL.rotation.x = 0.15; P.armR.rotation.x = 0.15; P.armL.rotation.z = -0.12; P.armR.rotation.z = 0.12; } // hands behind back
    if (m.talkT > 0 || m.state === 'talk' || m.state === 'chat') {
      P.armL.rotation.x = -0.6 + Math.sin(t * 5) * 0.35; P.armR.rotation.x = -0.4 + Math.sin(t * 4 + 2) * 0.45; P.head.rotation.z = Math.sin(t * 3) * 0.08;
      if (m.state === 'chat' && Math.sin(t * 0.7 + m.id) > 0.85) { P.head.rotation.x -= 0.25; P.body.rotation.x = -0.08; } // a laugh
    } else if (m.state === 'sleep') {
      P.head.rotation.x = 0.45 + Math.sin(t * 0.8) * 0.05; P.armL.rotation.x = P.armR.rotation.x = 0; m.inner.position.y = Math.sin(t * 0.8) * 0.01;
      if (near && Math.random() < dt * 0.4) this.ctx.fx().emit({ x: m.pos.x, y: m.pos.y + m.h + 0.1, z: m.pos.z, vx: 0.1, vy: 0.35, vz: 0, life: 1.8, color: [0.85, 0.9, 1], grav: -0.1, drag: 1, glow: false, size: 0.14 });
    } else if (m.state === 'work') {
      const w = m.civ === 2 ? 'scan' : m.prof, k = Math.abs(Math.sin(t * 4.5));
      if (w === 'scan') { P.armL.rotation.x = -1.35; P.armL.rotation.z = -0.4; P.head.rotation.x = 0.35; P.head.rotation.y = -0.3; P.armR.rotation.x = -0.9 + Math.sin(t * 6) * 0.15; }
      else if (w === 'smith') { P.armR.rotation.x = -2.2 + k * 1.6; P.armL.rotation.x = -0.6; P.head.rotation.x = 0.35;
        if (near && k < 0.08 && !m._clank) { m._clank = true; playTone(m.civ === 1 ? 140 : 900, 0.06, m.civ === 1 ? 'square' : 'triangle', 0.025); this.ctx.fx().burst(m.pos.x + Math.sin(m.yaw) * 0.6, m.pos.y + 0.6, m.pos.z + Math.cos(m.yaw) * 0.6, [1, 0.7, 0.3], 3, 2, { life: 0.3 }); }
        if (k > 0.3) m._clank = false; }
      else if (w === 'farmer' || w === 'shepherd') { P.armL.rotation.x = P.armR.rotation.x = -0.6 - k * 0.7; P.body.rotation.x = 0.15 * k; P.head.rotation.x = 0.4; }
      else if (w === 'librarian') { P.armL.rotation.x = P.armR.rotation.x = -1.1; P.armL.rotation.z = -0.3; P.armR.rotation.z = 0.3; P.head.rotation.x = 0.45; P.head.rotation.y = Math.sin(t * 0.6) * 0.2; }
      else if (w === 'cleric') { P.armL.rotation.x = P.armR.rotation.x = -1.2; P.armL.rotation.z = -0.5; P.armR.rotation.z = 0.5; P.head.rotation.x = 0.3 + Math.sin(t) * 0.05; }
      else if (w === 'baker') { P.armL.rotation.x = -0.9 - Math.max(0, Math.sin(t * 5)) * 0.5; P.armR.rotation.x = -0.9 - Math.max(0, -Math.sin(t * 5)) * 0.5; P.head.rotation.x = 0.35; }
      else if (w === 'fisher') { const c = (t * 0.35) % 1; P.armR.rotation.x = c < 0.15 ? -2.6 + c * 10 : -1.0 + Math.sin(t * 3) * 0.05; P.armL.rotation.x = -0.8; }
      else { P.armR.rotation.x = -1 - k * 0.6; }
    } else if (still && m.civ === 0) { P.armL.rotation.x = -0.35; P.armR.rotation.x = -0.35; P.armL.rotation.z = -0.35; P.armR.rotation.z = 0.35; }
    if (m.kid && a > 0.5) m.inner.position.y = Math.abs(Math.sin(s * 0.9)) * 0.12; // skipping
    if (m.state === 'flee') { P.armL.rotation.x = -2.8; P.armR.rotation.x = -2.8; }
  }

  // Zorp's reactions in conversation, layered on top of his smoking routine.
  animReact(m, P, dt) {
    const r = m.react; r.t += dt;
    if (r.t >= r.dur) { m.react = null; return; }
    const k = Math.sin(Math.min(1, r.t / r.dur) * Math.PI), e = Math.min(1, k * 2.2), t = m.age, L = (a, b) => a + (b - a) * e;
    switch (r.kind) {
      case 'nod': P.head.rotation.x += Math.sin(r.t * 9) * 0.22 * e; break;
      case 'headshake': P.head.rotation.y += Math.sin(r.t * 11) * 0.4 * e; P.armL.rotation.z = L(P.armL.rotation.z, 0.5); P.armL.rotation.x = L(P.armL.rotation.x, -0.6); break;
      case 'laugh': // doubled over, shoulders shaking, head thrown back between fits
        P.body.rotation.x = 0.25 * e + Math.sin(r.t * 22) * 0.05 * e; P.head.rotation.x += (-0.45 + Math.sin(r.t * 22) * 0.08) * e;
        P.armL.rotation.x = L(P.armL.rotation.x, -0.9); P.armL.rotation.z = L(P.armL.rotation.z, -0.4); m.inner.position.y += Math.abs(Math.sin(r.t * 22)) * 0.02 * e; break;
      case 'offer': // holds the joint out toward you
        P.armR.rotation.x = L(P.armR.rotation.x, -1.35); P.armR.rotation.z = L(P.armR.rotation.z, 0.15); P.foreR.rotation.x = L(P.foreR.rotation.x, -0.15); P.joint.rotation.x = L(P.joint.rotation.x, 1.4); P.head.rotation.x += 0.1 * e; break;
      case 'puff': if (m.hitT !== undefined && m.hitT < 0) m.hitT = 0; m.react = null; break; // takes a real hit
      case 'wave': P.armL.rotation.x = L(P.armL.rotation.x, -2.7); P.armL.rotation.z = L(P.armL.rotation.z, -0.3) + Math.sin(r.t * 12) * 0.35 * e; break;
      case 'point': // points up at the sky, head following
        P.armL.rotation.x = L(P.armL.rotation.x, -2.9); P.armL.rotation.z = L(P.armL.rotation.z, 0.15); P.head.rotation.x += -0.55 * e; break;
      case 'facepalm': P.armL.rotation.x = L(P.armL.rotation.x, -2.3); P.armL.rotation.z = L(P.armL.rotation.z, 0.75); P.head.rotation.x += 0.35 * e; P.head.rotation.y += Math.sin(r.t * 5) * 0.12 * e; break;
      case 'shrug': P.armL.rotation.z = L(P.armL.rotation.z, -0.9); P.armL.rotation.x = L(P.armL.rotation.x, -0.5); P.head.rotation.z += 0.3 * e; P.body.position.y += 0.6 * e; break;
      case 'think': P.armL.rotation.x = L(P.armL.rotation.x, -2.1); P.armL.rotation.z = L(P.armL.rotation.z, 0.55); P.head.rotation.x += 0.15 * e; P.head.rotation.z += 0.2 * e + Math.sin(t * 2) * 0.03; break;
      case 'show': P.armR.rotation.x = L(P.armR.rotation.x, -1.0); P.foreR.rotation.x = L(P.foreR.rotation.x, -1.2); P.head.rotation.x += 0.3 * e; P.head.rotation.y += -0.3 * e; break;
    }
  }

  // ----- Zorp's smoke routine -----
  // A full hit, like the real thing: bring it up, a long slow drag (the cherry flares and crackles, the chest
  // fills), lower it, hold, then let it out in a lazy stream, now and then a smoke ring or a little cough.
  // Between hits the joint smoulders, a thin wisp curls off the tip, the ash grows and he taps it off.
  animSmoker(m, P, dt) {
    const fx = this.ctx.fx(), V = THREE.Vector3;
    const near = this._cam ? this._cam.distanceTo(m.pos) < 12 : false;
    const sway = Math.sin(m.age * 1.1), sway2 = Math.sin(m.age * 0.53 + 1);
    const st = m.state === 'sleep' ? 'sit' : m.state;
    P.body.rotation.z = sway * 0.04; P.head.rotation.z = sway * 0.09 + sway2 * 0.04; P.head.rotation.x += 0.05 + sway2 * 0.03;
    if (m.speedVis < 0.3) { P.armL.rotation.z = 0.18 + sway * 0.04; P.armL.rotation.x = -0.1; P.legR.rotation.x = 0.12 * Math.max(0, Math.sin(m.age * 2.2)); } // tapping a foot
    P.legL.rotation.z = 0.05; P.legR.rotation.z = -0.05;
    if (m.speedVis > 0.3) { m.inner.position.y = Math.abs(Math.sin(m.phase * 0.9)) * 0.03; P.body.rotation.y = Math.sin(m.phase * 0.9) * 0.12; P.head.rotation.y -= Math.sin(m.phase * 0.9) * 0.1; } // loose, lazy stroll
    // Eyelids hang low; every few seconds a slow, heavy blink.
    m.blinkT = (m.blinkT ?? 3) - dt; if (m.blinkT < -0.45) m.blinkT = 2.5 + Math.random() * 4;
    const blink = m.blinkT < 0 ? Math.sin(-m.blinkT / 0.45 * Math.PI) : 0;
    P.lids.position.y -= 0.0 + blink * 1.1; P.lids.scale.set(1, 1 + blink * 1.3, 1);
    // Sitting on the ground, legs out, leaning back on one hand.
    m.sitAmt = (m.sitAmt || 0) + ((st === 'sit' || st === 'gaze' ? 1 : 0) - (m.sitAmt || 0)) * Math.min(1, dt * 3);
    if (m.sitAmt > 0.01) {
      const k = m.sitAmt; m.inner.position.y = -0.56 * k * m.scale;
      P.legL.rotation.x = P.legR.rotation.x = -1.5 * k; P.legL.rotation.z = 0.15 * k; P.legR.rotation.z = -0.15 * k;
      P.body.rotation.x = -0.18 * k; P.armL.rotation.x = 0.6 * k; P.armL.rotation.z = 0.5 * k;
    }
    if (st === 'gaze') P.head.rotation.x -= 0.6 * m.sitAmt;            // staring up at the stars, mind blown
    if (st === 'giggle' || m.giggleT > 0) {                                // cracking up at nothing
      const k = Math.abs(Math.sin(m.age * 18)); P.body.rotation.x += k * 0.08; P.head.rotation.x += k * 0.12 - 0.15; P.armL.rotation.x = -0.9; P.armL.rotation.z = -0.4;
    }
    m.ashLen = Math.min(2.4, (m.ashLen ?? 0.6) + dt * 0.035);
    if (m.hitT === undefined) { m.hitT = -(2 + Math.random() * 3); m.flickT = 0; }
    m.hitT += dt; P.body.scale.set(1, 1, 1);
    const T = m.hitT;                                   // < 0: waiting for the next hit
    const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
    let raise = 0, inhale = 0, exhale = 0, glow = 0.15 + Math.sin(m.age * 3) * 0.05;
    if (T >= 0) {
      raise = T < 0.9 ? ease(T / 0.9) : T < 2.6 ? 1 : ease(1 - (T - 2.6) / 0.7);
      if (T > 0.9 && T < 2.6) { inhale = (T - 0.9) / 1.7; glow = 0.6 + inhale * 0.6 + Math.sin(T * 30) * 0.08; }
      if (T > 3.8 && T < 6.6) exhale = 1 - (T - 3.8) / 2.8;
      if (T >= 6.6) { m.hitT = -(4 + Math.random() * 5); m.hits = (m.hits || 0) + 1; }
      // The drag: crackling cherry, sparks, chest swells, head tips back a touch.
      if (inhale > 0) {
        P.body.scale.set(1 + inhale * 0.04, 1 + inhale * 0.03, 1 + inhale * 0.08);
        if (near && Math.random() < dt * 9) playTone(2400 + Math.random() * 2600, 0.012, 'square', 0.006);
        if (Math.random() < dt * 8) { const e = P.ember.localToWorld(new V(0, 0, 0.7)); fx.emit({ x: e.x, y: e.y, z: e.z, vx: (Math.random() - 0.5) * 0.4, vy: 0.4 + Math.random() * 0.3, vz: (Math.random() - 0.5) * 0.4, life: 0.3, color: [1, 0.6, 0.15], grav: 1, drag: 1, glow: true, size: 0.035 }); }
      } else P.body.scale.set(1, 1, 1);
      if (T > 2.6 && T < 3.8) { P.head.rotation.x -= 0.12; P.body.scale.set(1.04, 1.03, 1.08); } // holding it in
      if (exhale > 0) {
        P.head.rotation.x -= 0.18 * exhale; P.body.scale.set(1 + exhale * 0.04, 1 + exhale * 0.03, 1 + exhale * 0.08);
        const mouth = P.head.localToWorld(new V(0, 2.1, 3.2)), fw = new V(Math.sin(m.yaw), 0, Math.cos(m.yaw));
        if (Math.random() < dt * 45 * exhale) fx.emit({ x: mouth.x, y: mouth.y, z: mouth.z, vx: fw.x * (0.7 + exhale) + (Math.random() - 0.5) * 0.25, vy: 0.35 + Math.random() * 0.25, vz: fw.z * (0.7 + exhale) + (Math.random() - 0.5) * 0.25, life: 2.4, color: [0.8, 0.82, 0.84], grav: -0.22, drag: 0.9, glow: false, size: 0.16 + exhale * 0.12 });
        if (exhale > 0.6 && !m.ringDone && m.hits % 3 === 2) { m.ringDone = true; for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, r = 0.12; const side = new V(fw.z, 0, -fw.x); fx.emit({ x: mouth.x + side.x * Math.cos(a) * r, y: mouth.y + Math.sin(a) * r, z: mouth.z + side.z * Math.cos(a) * r, vx: fw.x * 0.9 + side.x * Math.cos(a) * 0.25, vy: 0.12 + Math.sin(a) * 0.25, vz: fw.z * 0.9 + side.z * Math.cos(a) * 0.25, life: 2.2, color: [0.86, 0.87, 0.9], grav: -0.1, drag: 0.6, glow: false, size: 0.1 }); } }
        if (exhale < 0.6 && !m.coughDone && m.hits % 4 === 3) { // the occasional cough
          m.coughDone = true; m.coughT = 0.9; if (near) for (let i = 0; i < 3; i++) setTimeout(() => playTone(160 + Math.random() * 60, 0.07, 'sawtooth', 0.025), i * 230);
        }
      }
      if (T < 0.1) { m.ringDone = false; m.coughDone = false; }
    }
    if (m.coughT > 0) {
      m.coughT -= dt; const c = Math.max(0, Math.sin(m.coughT * 22));
      P.body.rotation.x = c * 0.18; P.head.rotation.x += c * 0.3; P.armL.rotation.x = -1.2;
      if (c > 0.95 && Math.random() < 0.5) { const mouth = P.head.localToWorld(new V(0, 2.1, 3.2)); fx.burst(mouth.x, mouth.y, mouth.z, [0.8, 0.82, 0.84], 4, 0.8, { glow: false, grav: -0.3, life: 1.2 }); }
    }
    // Arm: joint to the lips (rotation measured so the crutch meets his mouth), or resting low by his hip.
    const L = (a, b) => a + (b - a) * raise, walking = m.speedVis > 0.3;
    P.armR.rotation.set(L(-0.15 + sway2 * 0.05 + (walking ? Math.sin(m.phase * 0.9) * 0.3 : 0), -1.4), 0, L(-0.12, 0.85));
    P.foreR.rotation.set(L(-0.6, -2.05), 0, 0);
    P.joint.rotation.set(L(1.1, -2.4), L(0.05, -0.85), 0);
    // Tap off the ash when it gets long: a quick flick of the wrist, flakes fall.
    if (T < -1 && m.ashLen > 1.8 && m.flickT <= 0) m.flickT = 0.45;
    if (m.flickT > 0) {
      m.flickT -= dt; const f = Math.sin((0.45 - m.flickT) / 0.45 * Math.PI * 3);
      P.foreR.rotation.z += f * 0.35; P.foreR.rotation.x -= 0.3;
      if (m.flickT <= 0.2 && m.ashLen > 0.6) { const e = P.ash.localToWorld(new V(0, 0, 0.4)); fx.burst(e.x, e.y, e.z, [[0.6, 0.6, 0.58], [0.4, 0.4, 0.38]], 6, 0.6, { glow: false, grav: 6, life: 0.8 }); m.ashLen = 0.5; }
    }
    // Ash cone and cherry ride the burning tip; the cherry swells and brightens on a drag.
    P.ash.scale.set(1, 1, m.ashLen); P.ember.position.z += 0.6 * m.ashLen - 0.62;
    const g = 0.85 + glow * 0.9; P.ember.scale.set(g, g, 1);
    if (Math.random() < dt * (inhale > 0 ? 0 : 3.5)) { // smouldering wisp curling off the tip
      const e = P.ember.localToWorld(new V(0, 0, 0.7));
      fx.emit({ x: e.x, y: e.y + 0.02, z: e.z, vx: Math.sin(m.age * 2.3) * 0.12, vy: 0.45, vz: Math.cos(m.age * 1.7) * 0.12, life: 1.6, color: [0.72, 0.74, 0.8], grav: -0.25, drag: 1.2, glow: false, size: 0.06 });
    }
    if (m.talkT > 0) P.head.rotation.x += Math.sin(m.age * 6) * 0.05;
  }

  // ----- interactions (authority) -----
  hurt(m, dmg, from, knock = 4) {
    if (m.deadT >= 0) return;
    if (m.type === 'alien') { m.hurtT = 0.2; this.ctx.npcHurt && this.ctx.npcHurt(m); return; }
    m.hp -= dmg; m.hurtT = 0.35;
    if (from) { const dx = m.pos.x - from.x, dz = m.pos.z - from.z, l = Math.hypot(dx, dz) || 1; const kk = m.info.hostile ? knock * 0.7 : knock; m.vel.x += dx / l * kk; m.vel.z += dz / l * kk; m.vel.y = Math.min(8, 4 + kk * 0.4); }
    if (m.info.hostile || m.type === 'villager') {
      if (m.info.hostile && m.state !== 'charge') m.state = m.type === 'shade' ? 'chase' : 'stalk';
      if (m.type === 'villager') { m.hits = (m.hits || 0) + 1; m.hitAt = performance.now(); m.plan = null; m.state = 'flee'; m.timer = 3; m.fleeFrom = from ? from.clone() : null; this.ctx.npcHurt && this.ctx.npcHurt(m); }
      this.mobSound(m);
      if (m.hp <= 0) { m.deadT = 0; this.deathDrops(m); }
      return;
    }
    m.state = 'flee'; m.timer = 4; m.fleeFrom = from ? from.clone() : null; m.tame = false;
    // Panic spreads through the herd.
    for (const o of this.mobs.values()) if (o !== m && o.deadT < 0 && (o.herd && o.herd === m.herd || o.type === m.type) && o.pos.distanceTo(m.pos) < 12) { o.state = 'flee'; o.timer = 3 + Math.random() * 2; o.fleeFrom = m.fleeFrom || m.pos.clone(); }
    this.mobSound(m);
    if (m.rider) { this.ctx.dismount(m); }
    if (m.hp <= 0) {
      m.deadT = 0;
      if (m.type === 'hen' && Math.random() < 0.6) this.dropItem(EGG, 1, m.pos.x, m.pos.y + 0.3, m.pos.z, true);
      if (m.type === 'sheep' && !m.sheared) this.dropItem(WOOL_COLORS[m.woolIdx][1], 1, m.pos.x, m.pos.y + 0.5, m.pos.z, true);
      this.deathDrops(m);
    }
  }
  deathDrops(m) {
    this.ctx.onKill && this.ctx.onKill(m);
    if (m.noDrop || m.baby) return;
    const mt = MEAT[m.type];
    if (mt) {
      // Each animal drops its own meat (already cooked if it died burning).
      const raw = MEAT_OF[m.type] || IT.RAW_MEAT, cooked = raw === IT.RAW_MEAT ? IT.COOKED_MEAT : raw + 1;
      const n = mt[0] + Math.floor(Math.random() * (mt[1] - mt[0] + 1));
      this.dropItem(m.status.burn ? cooked : raw, n, m.pos.x, m.pos.y + 0.5, m.pos.z, true);
    }
    if (m.type === 'shade') { this.dropItem(IT.GLOOM_DUST, 1 + Math.floor(Math.random() * 2), m.pos.x, m.pos.y + 0.8, m.pos.z, true); if (Math.random() < 0.3) this.dropItem(IT.COAL, 1, m.pos.x, m.pos.y + 0.8, m.pos.z, true); }
    if (m.type === 'thornback' && Math.random() < 0.5) this.dropItem(IT.STRING, 1 + Math.floor(Math.random() * 2), m.pos.x, m.pos.y + 0.6, m.pos.z, true);
  }
  setStatus(m, s, t) { if (m.deadT >= 0) return; m.status[s] = Math.max(m.status[s] || 0, t); if (s === 'freeze' || s === 'web') { m.vel.x = m.vel.z = 0; } }
  pull(m, to) { const d = to.clone().sub(m.pos); const l = d.length() || 1; m.vel.set(d.x / l * Math.min(18, l * 2.2), 6, d.z / l * Math.min(18, l * 2.2)); }
  feed(m) {
    if (m.deadT >= 0) return false;
    if (m.baby) { m.growT -= 40; this.ctx.fx().burst(m.pos.x, m.pos.y + m.h, m.pos.z, [0.4, 1, 0.4], 8, 1.5, { grav: 0 }); return true; }
    if (m.loveCD > 0 || m.love > 0) return false;
    m.love = 30; m.state = 'love'; m.timer = 10;
    return true;
  }
  shear(m) {
    if (m.type !== 'sheep' || m.sheared || m.baby || m.deadT >= 0) return false;
    m.sheared = true; m.applyLook();
    const n = 1 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) this.dropItem(WOOL_COLORS[m.woolIdx][1], 1, m.pos.x, m.pos.y + 0.8, m.pos.z, true);
    playSound('cloth', 'dig');
    return true;
  }

  // ----- eggs -----
  hatchAt(x, y, z, type, baby = true, colors) {
    if (type === 'random') type = LAND_ANIMALS[Math.floor(Math.random() * LAND_ANIMALS.length)];
    const it = colors || (ITEMS[Object.keys(ITEMS).find(k => ITEMS[k].mob === type)] || ITEMS[EGG]).colors;
    const mat = new THREE.MeshLambertMaterial({ color: it[0], emissive: new THREE.Color(it[1]).multiplyScalar(0.25) });
    const mesh = new THREE.Mesh(this.eggGeo, mat);
    mesh.position.set(x, y + 0.28, z); mesh.scale.setScalar(0.01);
    this.scene.add(mesh);
    this.hatching.push({ mesh, x, y, z, type, baby, t: 0, nextTick: 0.2, c0: it[0], c1: it[1] });
    this.ctx.fx().ring(x, y + 0.05, z, [0.9, 0.8, 1], 1.2, 0.4);
    if (this.authority) this.ctx.netFx({ k: 'hatch', a: [x, y, z, type, baby ? 1 : 0] });
  }

  // ----- item drops -----
  dropItem(item, count, x, y, z, broadcast, extra) {
    const id = (this.ctx.myIdTag() + '-' + this.dropId++);
    const v = [(Math.random() - 0.5) * 2, 3, (Math.random() - 0.5) * 2];
    this.createDrop(id, item, count, x, y, z, v, extra);
    if (broadcast) this.ctx.netDrop({ id, item, count, x, y, z, v, extra });
    return id;
  }
  createDrop(id, item, count, x, y, z, v, extra) {
    let mesh;
    if (isItem(item) && this.ctx.itemMesh && ITEMS[item].kind !== 'egg' && ITEMS[item].kind !== 'spawn') mesh = this.ctx.itemMesh(item);
    else if (isItem(item)) mesh = new THREE.Mesh(this.eggGeo, new THREE.MeshLambertMaterial({ color: ITEMS[item].colors[0] }));
    else { mesh = this.ctx.blockMesh(item); mesh.scale.setScalar(0.25); }
    if (isItem(item) && !mesh.userData.flat) mesh.scale.setScalar(0.7);
    mesh.position.set(x, y, z); this.scene.add(mesh);
    this.drops.set(id, { id, item, count, pos: new THREE.Vector3(x, y, z), vel: new THREE.Vector3(...v), mesh, age: 0, extra: extra || null, grounded: false });
  }
  removeDrop(id) { const d = this.drops.get(id); if (!d) return; this.scene.remove(d.mesh); if (d.mesh.userData.flat) { /* shared */ } else if (isItem(d.item)) d.mesh.material.dispose(); else d.mesh.geometry.dispose(); this.drops.delete(id); }
  updateDrop(d, dt, world) {
    d.age += dt;
    if (!d.grounded) {
      d.vel.y -= 18 * dt; d.pos.addScaledVector(d.vel, dt);
      if (world.isSolid(Math.floor(d.pos.x), Math.floor(d.pos.y - 0.15), Math.floor(d.pos.z))) { d.pos.y = Math.floor(d.pos.y - 0.15) + 1.15; d.vel.set(0, 0, 0); d.grounded = true; }
    }
    d.mesh.position.set(d.pos.x, d.pos.y + Math.sin(d.age * 3) * 0.06, d.pos.z);
    d.mesh.rotation.y += dt * 1.8;
    // Hatching eggs laid by breeding hens.
    if (d.extra && d.extra.hatchType && d.age > 4 && this.authority) { this.hatchAt(d.pos.x, d.pos.y - 0.15, d.pos.z, d.extra.hatchType, true); this.removeDrop(d.id); this.ctx.netPickup(d.id); return; }
    if (d.age > 300) { this.removeDrop(d.id); return; }
    const me = this.ctx.localPos();
    if (d.age > 0.6 && me && Math.abs(me.x - d.pos.x) < 1.3 && Math.abs(me.z - d.pos.z) < 1.3 && d.pos.y > me.y - 0.6 && d.pos.y < me.y + 2) {
      if (this.ctx.give(d.item, d.count)) { this.removeDrop(d.id); this.ctx.netPickup(d.id); playTone(900 + Math.random() * 300, 0.05, 'sine', 0.06); }
    }
  }

  // Ray vs mob boxes.
  raycast(o, dir, maxD) {
    let best = null, bd = maxD;
    for (const m of this.mobs.values()) {
      if (m.deadT >= 0) continue;
      const hw = m.w / 2 + 0.05;
      const min = [m.pos.x - hw, m.pos.y, m.pos.z - hw], max = [m.pos.x + hw, m.pos.y + m.h, m.pos.z + hw];
      let t0 = 0, t1 = bd; const oo = [o.x, o.y, o.z], dd = [dir.x, dir.y, dir.z]; let ok = true;
      for (let i = 0; i < 3; i++) {
        if (Math.abs(dd[i]) < 1e-8) { if (oo[i] < min[i] || oo[i] > max[i]) { ok = false; break; } continue; }
        let a = (min[i] - oo[i]) / dd[i], b = (max[i] - oo[i]) / dd[i]; if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) { ok = false; break; }
      }
      if (ok && t0 < bd) { bd = t0; best = m; }
    }
    return best ? { mob: best, dist: bd } : null;
  }

  // ----- network snapshot -----
  stateCode(m) { return m.deadT >= 0 ? 5 : m.state === 'chase' || m.state === 'charge' ? 10 : m.state === 'graze' ? 2 : m.state === 'flee' ? 3 : m.love > 0 ? 4 : m.state === 'sleep' || m.state === 'sit' || m.state === 'gaze' ? 6 : m.state === 'root' || m.state === 'scratch' ? 7 : m.state === 'freeze' || m.state === 'hide' || m.state === 'still' ? 8 : m.state === 'dust' ? 9 : m.state === 'work' ? 11 : m.state === 'chat' ? 12 : m.state === 'hang' ? 13 : m.state === 'swing' ? 14 : m.state === 'climb' ? 15 : m.state === 'peek' ? 16 : 0; }
  snapshot() {
    const out = [];
    for (const m of this.mobs.values()) out.push([m.id, MOB_TYPES.indexOf(m.type), +m.pos.x.toFixed(2), +m.pos.y.toFixed(2), +m.pos.z.toFixed(2), +m.yaw.toFixed(2), this.stateCode(m), (m.baby ? 1 : 0) | (m.sheared ? 2 : 0) | (m.hurtT > 0 ? 4 : 0) | (m.status.freeze ? 8 : 0) | (m.status.web ? 16 : 0) | (m.status.burn ? 32 : 0) | (m.status.stun ? 64 : 0), m.woolIdx, m.rider || 0]);
    return out;
  }
  applySnapshot(list, myId) {
    const seen = new Set();
    for (const [id, ti, x, y, z, yaw, st, fl, wool, rider] of list) {
      seen.add(id);
      let m = this.mobs.get(id);
      if (!m) { m = this.add(new Mob(MOB_TYPES[ti], x, y, z, { id, woolIdx: wool, baby: !!(fl & 1), sheared: !!(fl & 2), yaw })); }
      if (m.riderLocal) continue;
      m.target.set(x, y, z);
      if (Math.abs(wrap(yaw - m.yaw)) > 0.01 && m.speedVis < 0.3) m.yaw += wrap(yaw - m.yaw) * 0.5;
      m.netState = st; m.state = ['idle', 'idle', 'graze', 'flee', 'idle', 'idle', 'sleep', m.type === 'boar' ? 'root' : 'scratch', 'freeze', 'dust', m.type === 'shade' ? 'chase' : 'charge', 'work', 'chat', 'hang', 'swing', 'climb', 'peek'][st] || 'idle';
      if (st === 5 && m.deadT < 0) m.deadT = 0;
      if ((fl & 4) && m.hurtT <= 0) m.hurtT = 0.3;
      m.status = {}; if (fl & 8) m.status.freeze = 1; if (fl & 16) m.status.web = 1; if (fl & 32) m.status.burn = 1; if (fl & 64) m.status.stun = 1;
      const baby = !!(fl & 1), sh = !!(fl & 2);
      if (baby !== m.baby || sh !== m.sheared) { m.baby = baby; m.sheared = sh; m.applyLook(); }
      m.rider = rider || null;
    }
    for (const m of [...this.mobs.values()]) if (!seen.has(m.id) && m.deadT < 0 && !m.riderLocal) this.remove(m);
  }

  serialize() { return [...this.mobs.values()].filter(m => m.deadT < 0 && ANIMALS.includes(m.type)).map(m => ({ t: m.type, x: m.pos.x, y: m.pos.y, z: m.pos.z, b: m.baby, s: m.sheared, w: m.woolIdx, g: m.growT })); }
  load(arr) { for (const o of arr || []) this.spawn(o.t, o.x, o.y, o.z, { baby: o.b, sheared: o.s, woolIdx: o.w, growT: o.g }); }
}
