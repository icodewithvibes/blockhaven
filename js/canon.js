// Canon: what every transformation really unlocks, Luffy's rubber body, Haki, the Viltrumites and a stronger Kryptonian.
// - Forms swap in their own techniques (form.ab = { slot: ability }) with their own physics: Gear 4 never stops
//   bouncing, Gear 5 is a cartoon (floaty, springy, BOING), Kaioken pushes Blue past its limit, Ultra Instinct
//   dodges and counters on its own, Baryon Mode drains life with every touch.
// - Luffy's limbs stretch on the model itself (skin.js applyStretch): wind-ups, rubber snap-backs, giant Gear 4 fists.
// - Haki: Gear 2+ fists are coated black (Armament) and hits crackle black-red; Gear 4/5 read attacks (Observation)
//   and can unleash Conqueror's Haki.
// - Viltrumites (Omni-Man, Invincible): grab-and-pummel brawlers. Every third punch is a haymaker, flying flat out
//   into a foe rams through it, and they carry foes into the sky or through the ground.
// - Kryptonians: glowing eyes, heat vision that powers up the longer you hold it and leaves molten trails, freeze
//   breath that locks foes in ice, a super-speed blitz that ends in a thunderclap.
import * as THREE from '../vendor/three.module.min.js';
import { playTone, playSound } from './audio.js';
import { HERO_AB, HERO_KITS, HERO_ACT, HERO_FLY } from './heroes.js';
import { ANIME_KITS } from './anime.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = s => (Math.random() - 0.5) * 2 * s;
const T = (f, d = 0.15, w = 'sine', v = 0.06) => [f, d, w, v];
const CONQ = [1, 0.45, 0.15], THRAGG = [0.75, 0.08, 0.12];
const HAKI = [0.7, 0.05, 0.15], HAKI_DARK = [0.08, 0.02, 0.06], OMNI = [0.95, 0.16, 0.16], INV = [1, 0.85, 0.2], SUN = [1, 0.5, 0.1];

// ---------- the new techniques ----------
// Data ones run on the hero engine (heroes.js gen); `g.k: 'custom'` ones are methods below (g.sp = showcase pose).
const CANON_AB = {
  // Luffy
  jetStamp: { name: 'Gum-Gum Jet Stamp', type: 'tap', cd: 1.1, icon: '🦶', desc: 'Gear 2: the leg stretches out faster than the eye and stamps the foe flat.', g: { k: 'custom', col: [1, 0.55, 0.65], sp: 'kick' } },
  conquerorsHaki: { name: 'Conqueror\'s Haki', type: 'tap', cd: 12, icon: '👑', desc: 'The will of a king: black-red lightning rolls out, everything nearby is stunned and the weak drop where they stand.', g: { k: 'custom', col: HAKI, sp: 'powerup' } },
  toonGrab: { name: 'Gum-Gum Toon Grab', type: 'tap', cd: 4, icon: '🤹', desc: 'Gear 5: grab a foe from across the field, twirl it overhead like a toy and slam it into the ground. BOING!', g: { k: 'custom', col: [1, 1, 1], sp: 'stretch' } },
  boltGrab: { name: 'Gum-Gum Thunder Grab', type: 'tap', cd: 7, icon: '⚡', desc: 'Gear 5: pluck a lightning bolt out of the sky and hurl it like a spear.', g: { k: 'custom', col: [1, 1, 0.75], sp: 'throw' } },
  // Naruto
  frogKumite: { name: 'Frog Kumite', type: 'tap', cd: 2.5, icon: '🐸', desc: 'Sage taijutsu: natural energy reaches past your fists, so blows land from twice as far.', g: { k: 'combo', n: 5, gap: 0.11, dmg: 8, range: 6.5, col: [1, 0.6, 0.15], poses: ['jab', 'hook', 'kick', 'jab', 'upper'], last: { dmg: 16, up: 12 }, word: ['FROG KUMITE!', 1.1], sigil: ['sigil_star', 3, 'ground', 2], tone: [T(200, 0.3, 'triangle', 0.08)] } },
  truthSeekers: { name: 'Truth-Seeking Balls', type: 'tap', cd: 4, icon: '⚫', desc: 'Six Paths: the black orbs that float behind you fly out and hunt foes down, passing through everything.', g: { k: 'custom', col: [1, 0.82, 0.25], sp: 'eldritch' } },
  baryonDrain: { name: 'Baryon Strike', type: 'tap', cd: 3, icon: '🔴', desc: 'Baryon Mode: every touch burns away a quarter of the foe\'s life force, and some of it comes back to you.', g: { k: 'custom', col: [1, 0.35, 0.15], sp: 'jab' } },
  // Ichigo
  bankaiFlash: { name: 'Bankai Flash Step', type: 'tap', cd: 4, icon: '⚡', desc: 'Tensa Zangetsu\'s speed: you cut through five foes before any of them sees you move.', g: { k: 'barrage', n: 5, dmg: 11, col: [0.85, 0.08, 0.12], word: ['TENSA ZANGETSU', 1], tone: [T(900, 0.08, 'square', 0.05)] } },
  sonido: { name: 'Sonido', type: 'tap', cd: 1.2, icon: '⇢', desc: 'The Hollow\'s step: gone in static, behind the foe, claws first.', g: { k: 'behind', dmg: 14, col: [1, 0.15, 0.1], smoke: [[0.15, 0.02, 0.03], [0.9, 0.1, 0.08]], tone: [T(180, 0.2, 'sawtooth', 0.08)] } },
  // Goku
  afterimage: { name: 'Afterimage Strike', type: 'tap', cd: 2.5, icon: '👤', desc: 'Super Saiyan speed: an afterimage stays where you stood while you hit the foe from behind.', g: { k: 'custom', col: [1, 0.85, 0.2], sp: 'kick' } },
  dragonFist: { name: 'Dragon Fist', type: 'tap', cd: 9, icon: '🐉', desc: 'Super Saiyan 4: a golden dragon roars out of your fist and drills through everything in its path.', g: { k: 'custom', col: [1, 0.75, 0.2], sp: 'superpunch' } },
  kaioken: { name: 'Kaioken x10', type: 'timed', dur: 10, cd: 25, icon: '🔥', desc: 'Super Saiyan Blue Kaioken: a red aura over the blue. Everything you do hits half again as hard and you move faster.', g: { k: 'buff', col: [1, 0.15, 0.1], punch: 1.5, run: 13, word: ['KAIOKEN TIMES TEN!', 1.2], shake: 0.6, tone: [T(70, 1, 'sawtooth', 0.15)] } },
  // Tanjiro
  sunHaloDragon: { name: 'Sun Halo Dragon Head Dance', type: 'tap', cd: 8, icon: '🐲', desc: 'Sun Breathing, Tenth Form: you become a dragon of fire weaving through every foe in reach.', g: { k: 'custom', col: SUN, sp: 'bigslash' } },
  // Deku
  manchester: { name: 'Manchester Smash', type: 'tap', cd: 2, icon: '🌀', desc: 'Leap, flip and bring your heel down like a hammer: a shockwave rings out where you land.', g: { k: 'custom', col: [0.3, 1, 0.5], sp: 'axe' } },
  // Saitama
  seriousTableFlip: { name: 'Serious Table Flip', type: 'tap', cd: 8, icon: '🏔', desc: 'Grab the ground and flip it. Everything standing on it goes flying.', g: { k: 'custom', col: [1, 0.9, 0.6], sp: 'lift' } },
  seriousSneeze: { name: 'Serious Sneeze', type: 'tap', cd: 12, icon: '🤧', desc: 'Ah... ah... ACHOO! A sneeze that clears the horizon.', g: { k: 'cone', range: 32, angle: 0.75, dmg: 45, knock: 45, col: [0.9, 0.95, 1], word: ['ACHOOOO!', 2.4], sigil: ['sigil_star', 10, 'face', 3], pose: ['nova', 0.8], tone: [T(50, 1.2, 'sawtooth', 0.2), T(120, 0.6, 'square', 0.08)], shake: 1 } },
  // Viltrumites
  viltrumHaymaker: { name: 'Viltrumite Haymaker', type: 'tap', cd: 2, icon: '👊', desc: 'Close the distance at the speed of sound and throw one punch that sends anything into the next county.', g: { k: 'dash', t: 0.35, speed: 62, dmg: 20, knock: 40, up: 10, boom: true, col: OMNI, word: ['WHAM!', 1.5], pose: ['superpunch', 0.4], tone: [T(60, 0.5, 'sawtooth', 0.15)], shake: 0.6 } },
  grabPummel: { name: 'Grab and Pummel', type: 'tap', cd: 6, icon: '✊', desc: 'Fly in, seize the foe by the throat, hammer it six times and hurl it away.', g: { k: 'custom', col: OMNI, sp: 'jab' } },
  thinkMark: { name: 'Think, Mark!', type: 'tap', cd: 14, icon: '☄', desc: 'Grab the foe, rocket straight up into the sky, then drive it head-first into the earth. A crater is all that is left.', g: { k: 'custom', col: OMNI, sp: 'superpunch' } },
  invincibleFlurry: { name: 'Invincible Flurry', type: 'tap', cd: 2.5, icon: '🥊', desc: 'Eight wild, desperate punches in a second and a rising uppercut. Not pretty. Works.', g: { k: 'combo', n: 8, gap: 0.075, dmg: 4.5, range: 3.6, blur: true, col: INV, poses: ['jab', 'hook', 'jab', 'cross', 'hook', 'jab', 'hook', 'upper'], last: { dmg: 13, up: 15 }, word: ['RAAAAGH!', 1.2], tone: [T(260, 0.2, 'square', 0.06)] } },
  invincibleRam: { name: 'Flying Tackle', type: 'tap', cd: 3, icon: '💥', desc: 'Fly shoulder-first through a whole line of foes with a sonic boom behind you.', g: { k: 'dash', t: 0.5, speed: 54, dmg: 13, knock: 24, up: 5, through: true, boom: true, col: INV, word: ['BOOM!', 1.3], pose: ['charge', 0.5], tone: [T(70, 0.5, 'sawtooth', 0.12)], shake: 0.5 } },
  earthDrag: { name: 'Earth Drag', type: 'tap', cd: 9, icon: '🌍', desc: 'Grab the foe and fly low, dragging it through the ground and everything in the way, then throw it.', g: { k: 'custom', col: INV, sp: 'charge' } },
  // Conquest: the old warrior who lives for the fight
  bloodlust: { name: 'Bloodlust Combo', type: 'tap', cd: 2.5, icon: '🩸', desc: 'Six savage blows, each heavier than the last, and a skull-rattling hammer to finish.', g: { k: 'combo', n: 6, gap: 0.12, dmg: 7, range: 3.8, col: CONQ, poses: ['hook', 'upper', 'hook', 'cross', 'upper', 'hammer'], last: { dmg: 20, up: 4 }, word: ['MORE!', 1.3], tone: [T(90, 0.3, 'sawtooth', 0.1)], shake: 0.3 } },
  crushingGrip: { name: 'Crushing Grip', type: 'tap', cd: 7, icon: '🤜', desc: 'Seize a foe and squeeze while you laugh in its face, then headbutt it away.', g: { k: 'custom', col: CONQ, sp: 'jab' } },
  battleRage: { name: 'Battle Rage', type: 'timed', dur: 12, cd: 22, icon: '😤', desc: 'Conquest finally gets a real fight: punches nearly double and wounds close as you fight.', g: { k: 'buff', col: CONQ, punch: 1.8, regen: 1.5, run: 11, word: ['YES! FIGHT ME!', 1.3], shake: 0.5, tone: [T(60, 1, 'sawtooth', 0.15)] } },
  // Thragg: the Grand Regent of the Viltrum Empire
  regentBlow: { name: 'Regent\'s Blow', type: 'tap', cd: 3, icon: '👑', desc: 'Cross any distance faster than sound and end it with one punch.', g: { k: 'dash', t: 0.35, speed: 75, dmg: 28, knock: 55, up: 12, boom: true, col: THRAGG, word: ['FALL.', 1.4], pose: ['superpunch', 0.4], tone: [T(45, 0.7, 'sawtooth', 0.18)], shake: 0.8 } },
  kneel: { name: 'Kneel Before Viltrum', type: 'tap', cd: 10, icon: '⬇', desc: 'Your presence alone drives every foe around you into the ground, stunned.', g: { k: 'custom', col: THRAGG, sp: 'stare' } },
  planetBreaker: { name: 'Planet Breaker', type: 'tap', cd: 16, icon: '🌋', desc: 'Rise into the sky and come down fist-first. The ground caves in for a long way around.', g: { k: 'custom', col: THRAGG, sp: 'smash' } },
  // Superman
  superBlitz: { name: 'Super-Speed Blitz', type: 'tap', cd: 8, icon: '💨', desc: 'Hit six foes faster than they can see, then clap your hands: the thunderclap knocks everyone flat.', g: { k: 'custom', col: [0.4, 0.7, 1], sp: 'clap' } },
};
Object.assign(HERO_AB, CANON_AB);
for (const [k, v] of Object.entries(CANON_AB)) if (Array.isArray(v.g.pose)) HERO_ACT[k] = v.g.pose;

// ---------- what each form unlocks ----------
// ab: slot → technique; physics: their own movement. Old per-slot names that no longer apply are dropped.
const FORMS = {
  rubber: [null,
    { ab: { 2: 'jetStamp' }, haki: true },
    { ab: { 2: 'conquerorsHaki' }, haki: true, bounce: true, dodge: 0.15 },
    { ab: { 1: 'toonGrab', 2: 'boltGrab' }, haki: true, toon: true, dodge: 0.25 }],
  ninja: [null, { ab: { 2: 'frogKumite' } }, { ab: { 2: 'truthSeekers' } }, { ab: { 2: 'baryonDrain' } }],
  soulreaper: [null, { ab: { 1: 'bankaiFlash' } }, { ab: { 1: 'sonido' } }, { ab: { 1: 'sonido' } }, { ab: { 1: 'bankaiFlash' } }],
  saiyan: [null, { ab: { 2: 'afterimage' } }, { ab: { 3: 'dragonFist' } }, { ab: { 2: 'kaioken' } }, { counter: true }],
  slayer: [null, { ab: { 3: 'sunHaloDragon' } }],
  ofa: [null, { ab: { 2: 'manchester' } }],
  onepunch: [null, { ab: { 1: 'seriousTableFlip', 2: 'seriousSneeze' } }],
};
for (const [kit, list] of Object.entries(FORMS)) list.forEach((o, i) => {
  const f = ANIME_KITS[kit] && ANIME_KITS[kit].forms[i]; if (!f || !o) return;
  Object.assign(f, o);
  if (o.ab && f.names) for (const s of Object.keys(o.ab)) delete f.names[s];
});
// Ultra Instinct already dodges; Gear 4 / 5 dodge with Observation Haki (form.dodge is read by animeDefend).

// ---------- the Viltrumites ----------
Object.assign(HERO_KITS, {
  omniman: { base: 'kryptonian', name: 'Viltrumite Warlord', ab: ['flight', 'viltrumHaymaker', 'grabPummel', 'thinkMark'], passive: 'Viltrumite: nearly unbreakable and heals fast. Every third punch is a haymaker; flying flat out into a foe rams straight through it.', col: OMNI, armor: 0.55, regen: 2.5, punch: [8, 16], style: 'viltrum', trail: 'flight', aura: [OMNI, [1, 1, 1]], desc: 'Nolan Grayson, Omni-Man. A conqueror who fights like a wrecking ball: haymakers at the speed of sound, grab-and-pummel, and the sky-to-earth pile-driver.', stats: [5, 5, 5, 5, 3] },
  invincible: { base: 'kryptonian', name: 'Half-Viltrumite', ab: ['flight', 'invincibleFlurry', 'invincibleRam', 'earthDrag'], passive: 'Never stays down: heals, and the more hurt you are, the harder you hit. Every third punch is a haymaker.', col: INV, armor: 0.7, regen: 3, punch: [6, 12], style: 'viltrum', grit: true, trail: 'flight', aura: [INV, [0.2, 0.4, 1]], desc: 'Mark Grayson, Invincible. Scrappy and relentless: wild flurries, flying tackles through whole crowds, and dragging foes through the earth.', stats: [4, 5, 5, 4, 4] },
});
Object.assign(HERO_KITS, {
  conquest: { base: 'kryptonian', name: 'Viltrumite Veteran', ab: ['flight', 'bloodlust', 'crushingGrip', 'battleRage'], passive: 'Revels in pain: every hit you take makes your next punches harder. Every third punch is a haymaker.', col: CONQ, armor: 0.6, regen: 3, punch: [9, 16], style: 'viltrum', revel: true, trail: 'flight', aura: [CONQ, [1, 0.9, 0.7]], desc: 'Conquest. Scarred, half-machine and grinning: he wades in with savage combos, crushes foes in his grip and only gets stronger the more he bleeds.', stats: [5, 5, 4, 5, 3] },
  thragg: { base: 'kryptonian', name: 'Grand Regent', ab: ['flight', 'regentBlow', 'kneel', 'planetBreaker'], passive: 'The strongest Viltrumite: barely scratched by anything, heals, punches like a meteor. Every third punch is a haymaker.', col: THRAGG, armor: 0.45, regen: 2, punch: [11, 20], style: 'viltrum', trail: 'flight', aura: [THRAGG, [0.1, 0.05, 0.05]], desc: 'Thragg, Grand Regent of the Viltrum Empire. Cold, precise and overwhelming: one-punch blows across the field, a presence that forces foes to kneel, and a dive that breaks the land.', stats: [5, 5, 5, 5, 3] },
});
HERO_FLY.add('flight');

// ---------- each hero's own way of flying ([moving, hovering]; 'kit:form' wins over 'kit') ----------
export const CANON_FLY_POSE = {
  saiyan: ['fly_ki', 'hover_ki'], limitless: ['fly_pocket', 'hover_pocket'], ninja: ['fly_ninja', 'float'], rubber: ['fly_bound', 'hover_bound'], 'rubber:3': ['fly_cloud', 'hover_cloud'],
  soulreaper: ['fly_sword', 'hover_sword'], ofa: ['fly_deku', 'hover_deku'], omniman: ['fly_viltrum', 'hover_viltrum'], thragg: ['fly_viltrum', 'hover_viltrum'], conquest: ['fly_dual', 'hover_ki'], invincible: ['fly_scrappy', 'hover_hips'],
  shazam: ['fly_bolt', 'hover_hips'], supergirl: ['fly_streak', 'hover_hips'], cyborg: ['fly_cannon', 'hover_jet'], warmachine: ['fly_jet', 'hover_gun'], doom: ['fly_regal', 'hover_regal'],
  vision: ['fly_phase', 'hover_phase'], scarletwitch: ['fly_hex', 'hover_hex'], raven: ['fly_cloak', 'meditate'], namor: ['fly_swim', 'hover_swim'], wasp: ['fly_wings', 'hover_wings'],
};
// Eye glow per hero / form (heat vision lights them up whoever you are).
const FORM_EYES = {  'limitless:1': '#8fe6ff', 'saiyan:4': '#d8e2ff', 'soulreaper:2': '#ffd21a', 'soulreaper:3': '#ffd21a', 'ninja:1': '#ffae22', 'ninja:2': '#ffd240', 'ninja:3': '#ff5a2a', 'slayer:1': '#ff6a1a', 'onepunch:1': '#ffffff' };

export function installCanon(proto, H) {
  const { breakSphere, SOFT, CRACK, OPQ_SAFE, KITS } = H;
  // Superman trades X-Ray for the blitz.
  if (KITS && KITS.kryptonian) { const i = KITS.kryptonian.ab.indexOf('xray'); if (i >= 0) KITS.kryptonian.ab[i] = 'superBlitz'; }
  const DIRT = [[0.55, 0.45, 0.35], [0.4, 0.33, 0.25], [0.6, 0.57, 0.52]];
  const foeAhead = (P, r = 28) => { const c = P.ctx, p = c.player(), a = P.aim(r); return a.mob || P.tgt || P.foes(p.pos.x, p.pos.y, p.pos.z, r).filter(m => m.pos.clone().sub(p.pos).normalize().dot(c.dir()) > 0.55).sort((x, y) => x.pos.distanceTo(p.pos) - y.pos.distanceTo(p.pos))[0] || null; };
  const chest = m => V3(m.pos.x, m.pos.y + (m.h || 1.6) * 0.55, m.pos.z);
  const crater = (P, at, r, dmg) => {
    const c = P.ctx;
    P.vis('ring', [at.x, at.y + 0.15, at.z, [0.9, 0.85, 0.75], r * 1.8, 0.6]); P.vis('slam', [at.x, at.y, at.z, r / 3]);
    P.vis('burst', [at.x, at.y + 0.4, at.z, DIRT, 70, r * 2, { glow: false, grav: 9, drag: 1.5, life: 1.2, up: 6 }]);
    P.vis('puffs', [at.x, at.y + 0.6, at.z, [[0.62, 0.58, 0.52], [0.45, 0.42, 0.38]], 22, r * 1.2, { size: 1.6, life: 1.5, alpha: 0.6, spread: 2 }]);
    breakSphere(c, at.x, at.y - 0.4, at.z, r, CRACK);
    for (const m of P.foes(at.x, at.y + 1, at.z, r * 2.5)) { c.hitMob(m, dmg, 14, [at.x, at.y - 1, at.z]); if (m.vel) m.vel.y = 9; }
    c.shake(0.9); c.fovKick && c.fovKick(12); playTone(40, 1.2, 'sawtooth', 0.2); playSound('stone', 'dig');
  };
  const word = (P, at, text, size, col) => P.vis('word', [at.x, at.y, at.z, text, col || P.color, size || 1]);

  Object.assign(proto, {
    // The ability in a slot right now (a form can swap techniques in).
    kitFor(K, f) { return f && f.ab ? { ...K, ab: K.ab.map((n, i) => f.ab[i] || n) } : K; },

    // ===== Luffy: rubber limbs =====
    // A stretch: limb k ('r' | 'l' | 'rl' | 'll') reaches len blocks out over `out` s, holds, snaps back with a wobble.
    stretchLimb(k, len, out = 0.07, hold = 0.06, back = 0.2, delay = 0) { (this.stretches || (this.stretches = [])).push({ k, len, t: -delay, out, hold, back }); },
    stretchState() {
      if (this.id !== 'rubber') return null;
      const f = this.form || 0, L = this.stretches || [], S = { r: 0, l: 0, rl: 0, ll: 0, fat: f === 2 ? 1.75 : 1, fistK: f === 2 ? 1.5 : f === 3 ? 1.25 : 1, fist: f === 3 ? [1, 1, 1] : f >= 1 ? HAKI_DARK : [0.95, 0.78, 0.63] };
      for (const s of L) {
        const t = s.t; let v = 0;
        if (t >= 0) { if (t < s.out) v = t / s.out; else if (t < s.out + s.hold) v = 1; else { const u = (t - s.out - s.hold) / s.back; v = u >= 1 ? 0 : (1 - u) * (1 - u) + Math.sin(u * Math.PI * 3) * 0.12 * (1 - u); } }
        S[s.k] = Math.max(S[s.k], v * s.len);
      }
      return S;
    },
    // The rubber line drawn for the camera when you can't see your own body (first person) and for everyone else.
    rubberLine(from, to, w, col, dur) {
      const c = this.ctx;
      if (c.fp && c.fp()) this.vis('beam', [from.x, from.y, from.z, to.x, to.y, to.z, col, w, dur]); else this.visNet('beam', [from.x, from.y, from.z, to.x, to.y, to.z, col, w, dur]);
    },
    // Armament Haki: black-red sparks crackle off every blow.
    hakiHit(P, k = 1) {
      for (let i = 0; i < 3 * k; i++) this.vis('bolt', [P.x, P.y, P.z, P.x + rnd(1.4 * k), P.y + rnd(1.4 * k), P.z + rnd(1.4 * k), HAKI, 0.1, 0.25, 1, 0.05]);
      this.vis('burst', [P.x, P.y, P.z, [HAKI, HAKI_DARK], 10 * k, 3 * k, { life: 0.3, grav: 0 }]);
    },
    jetStamp() {
      const c = this.ctx, p = c.player(), m = foeAhead(this, 16), h = p.pos.clone().add(V3(0, 0.5, 0));
      const P = m ? chest(m) : c.eye().addScaledVector(c.dir(), 9), D = Math.max(1, h.distanceTo(P) - 0.5);
      this.stretchLimb('rl', D, 0.05, 0.08, 0.18);
      this.castPose = 'kick'; this.castT = 0.35;
      this.rubberLine(h, P, 0.16, [1, 0.6, 0.6], 0.15);
      c.fx.after(0.05, () => {
        this.vis('ring', [P.x, P.y, P.z, [1, 0.9, 0.9], 2.5, 0.3]); this.hakiHit(P);
        if (m) { c.hitMob(m, 11 * this.mul / 1.4, 22, [h.x, h.y, h.z]); c.statusMob(m, 'stun', 1); }
        this.aoe(P.x, P.y, P.z, 1.6, 4 * this.mul, 10, null);
        breakSphere(c, P.x, P.y, P.z, 1, SOFT);
      });
      const q = p.pos; this.vis('burst', [q.x, q.y + 1, q.z, [[1, 0.8, 0.85], [1, 1, 1]], 10, 2, { glow: false, grav: -1, life: 0.7 }]);
      playTone(560, 0.06, 'triangle', 0.08); playTone(180, 0.15, 'sine', 0.08);
    },
    conquerorsHaki() {
      const c = this.ctx, p = c.player(), q = p.pos.clone(), R = 18;
      this.castPose = 'powerup'; this.castT = 1; this.tfT = 0.6;
      word(this, q.clone().add(V3(0, 3.4, 0)), 'HAOSHOKU HAKI', 1.4, HAKI);
      this.vis('shell', [q.x, q.y + 1, q.z, HAKI_DARK, 5, 0.6, 0.6]);
      for (let w = 0; w < 3; w++) c.fx.after(w * 0.18, () => {
        this.vis('ring', [q.x, q.y + 0.2 + w * 0.6, q.z, w % 2 ? HAKI : HAKI_DARK, R * (0.6 + w * 0.2), 0.6]);
        for (let i = 0; i < 10; i++) { const a = Math.random() * 6.28, L = R * (0.4 + Math.random() * 0.6); this.vis('bolt', [q.x, q.y + 1.2, q.z, q.x + Math.cos(a) * L, q.y + Math.random() * 3, q.z + Math.sin(a) * L, i % 2 ? HAKI : HAKI_DARK, 0.25, 0.5, 2, 0.1]); }
      });
      c.overlay && c.overlay('flash'); c.shake(0.8); c.fovKick && c.fovKick(14);
      playTone(45, 1.4, 'sawtooth', 0.2); playTone(90, 1, 'square', 0.08);
      let dropped = 0;
      for (const m of this.foes(q.x, q.y + 1, q.z, R)) {
        const max = m.maxHp || (m.info && m.info.hp) || 20;
        c.statusMob(m, 'stun', 4);
        if (!m.isBoss && max <= 16) { c.hitMob(m, 999, 2, [q.x, q.y, q.z]); dropped++; } // the weak-willed simply faint
        else c.hitMob(m, 6 * this.mul, 6, [q.x, q.y, q.z]);
      }
      if (dropped) c.toast(`${dropped} fainted from the pressure.`);
    },
    toonGrab() {
      const c = this.ctx, p = c.player(), m = foeAhead(this, 26);
      if (!m) { c.toast('Nothing to grab!'); return false; }
      const h = c.handPos(), D = h.distanceTo(chest(m));
      this.stretchLimb('r', D, 0.12, 0.05, 0.25); this.stretchLimb('l', D, 0.12, 0.05, 0.25);
      this.rubberLine(h, chest(m), 0.5, [1, 1, 1], 0.2);
      word(this, chest(m).add(V3(0, 1.4, 0)), 'GOTCHA!', 1, [1, 1, 1]);
      this.castPose = 'stretch'; this.castT = 0.3;
      if (m.isBoss) { c.fx.after(0.15, () => { c.hitMob(m, 22, 10, [p.pos.x, p.pos.y, p.pos.z]); crater(this, V3(m.pos.x, m.pos.y, m.pos.z), 2.5, 6); }); return true; }
      // Reel it in, twirl it overhead, slam.
      c.fx.after(0.15, () => this.grab(m, 1.4, {
        at: t => { const a = t * 11, r = 3.2; return p.pos.clone().add(V3(Math.cos(a) * r, 3.4 + Math.sin(t * 6) * 0.4, Math.sin(a) * r)); },
        tick: t => { this.castPose = 'hover_wind'; this.castT = 0.1; if (Math.random() < 0.3) playTone(400 + Math.sin(t * 11) * 200, 0.05, 'sine', 0.05); },
        done: () => {
          const d = c.dir(), at = p.pos.clone().add(V3(d.x * 3.5, 0, d.z * 3.5));
          m.pos.set(at.x, at.y + 0.2, at.z);
          c.hitMob(m, 26 * this.mul / 3, 6, [at.x, at.y + 4, at.z]); this.hakiHit(chest(m), 1.5);
          word(this, at.clone().add(V3(0, 2.5, 0)), 'BOING!', 1.8, [1, 1, 1]);
          crater(this, at, 2.6, 8); this.castPose = 'smash'; this.castT = 0.4;
          for (let k = 0; k < 4; k++) c.fx.after(k * 0.12, () => playTone(300 - k * 50, 0.12, 'sine', 0.12)); // boing-oing-oing
        },
      }));
      return true;
    },
    boltGrab() {
      const c = this.ctx, p = c.player(), h = c.handPos();
      this.castPose = 'raise'; this.castT = 0.6;
      this.stretchLimb('r', 9, 0.12, 0.3, 0.2);
      this.vis('bolt', [h.x + rnd(1), h.y + 30, h.z + rnd(1), h.x, h.y + 9, h.z, [1, 1, 0.8], 0.4, 0.6, 3, 0.14]); c.sfx && c.sfx('lightning', h);
      word(this, h.clone().add(V3(0, 3, 0)), 'GRAB!', 1, [1, 1, 0.7]);
      c.fx.after(0.45, () => {
        const H = c.handPos(), a = this.aim(70), m = a.mob || this.tgt, P = m ? chest(m) : a.point;
        this.castPose = 'throw'; this.castT = 0.4;
        this.vis('bolt', [H.x, H.y, H.z, P.x, P.y, P.z, [1, 1, 0.8], 0.5, 0.5, 3, 0.16]); this.vis('bolt', [H.x, H.y, H.z, P.x, P.y, P.z, [1, 1, 1], 0.2, 0.5, 2, 0.08]);
        this.vis('ring', [P.x, P.y, P.z, [1, 1, 0.75], 6, 0.5]); this.vis('burst', [P.x, P.y, P.z, [[1, 1, 0.8], [1, 1, 1]], 50, 8, { life: 0.6 }]);
        for (const f of this.foes(P.x, P.y, P.z, 6)) { c.hitMob(f, 9 * this.mul, 14, [H.x, H.y, H.z]); c.statusMob(f, 'stun', 2.5); }
        breakSphere(c, P.x, P.y, P.z, 2, CRACK); c.shake(0.6); playTone(50, 0.8, 'sawtooth', 0.18); c.sfx && c.sfx('lightning', P);
      });
    },

    // ===== Naruto =====
    truthSeekers() {
      const c = this.ctx, p = c.player(), q = p.pos, fs = this.foes(q.x, q.y, q.z, 40);
      for (let i = 0; i < 6; i++) c.fx.after(i * 0.09, () => {
        const a = performance.now() / 600 + i * 1.05, o = q.clone().add(V3(Math.cos(a) * 0.9, 2.1, Math.sin(a) * 0.9));
        const t = fs.length ? fs[i % fs.length] : null, d = t ? chest(t).sub(o).normalize() : c.dir().clone().add(V3(rnd(0.2), rnd(0.1), rnd(0.2))).normalize();
        this.shoot('tbb', { o, d, speed: 30, dmg: 7 * this.mul / 2.3, knock: 8, col: [1, 0.82, 0.25], scale: 0.4, life: 3, homing: !!t, target: t, homeK: 4, blocks: 1, blockFilter: id => !OPQ_SAFE.has(id) });
        playTone(160 + i * 20, 0.12, 'sine', 0.05);
      });
    },
    baryonDrain() {
      const c = this.ctx, p = c.player(), m = foeAhead(this, 18);
      if (!m) { c.toast('No foe close enough'); return false; }
      const ok = this.genBehind({ dmg: 0 }, [1, 0.35, 0.15]); if (ok === false) return false;
      for (let i = 0; i < 3; i++) c.fx.after(0.12 + i * 0.16, () => {
        if (m.dead || m.deadT >= 0) return;
        const max = m.maxHp || (m.info && m.info.hp) || 20, P = chest(m);
        c.hitMob(m, m.isBoss ? 14 : Math.max(5, max * 0.25), 6, [p.pos.x, p.pos.y, p.pos.z]);
        this.vis('burst', [P.x, P.y, P.z, [[1, 0.35, 0.15], [1, 0.6, 0.25]], 18, 3, { life: 0.5, grav: -1 }]);
        for (let k = 0; k < 6; k++) c.fx.emit({ x: P.x + rnd(0.4), y: P.y + rnd(0.4), z: P.z + rnd(0.4), vx: (p.pos.x - P.x) * 2.5, vy: (p.pos.y + 1 - P.y) * 2.5, vz: (p.pos.z - P.z) * 2.5, life: 0.4, color: [1, 0.4, 0.2], grav: 0, drag: 0, glow: true });
        c.heal(1); this.castPose = i % 2 ? 'hook' : 'jab'; this.castT = 0.15; playTone(120, 0.15, 'sawtooth', 0.08);
      });
      return true;
    },

    // ===== Goku =====
    afterimage() {
      const c = this.ctx, p = c.player();
      const left = p.pos.clone();
      this.clones.spawn(c, { pos: left, yaw: p.yaw, decoy: true, life: 1.6, poof: [[1, 0.85, 0.2], [1, 1, 1]] });
      const ok = this.genBehind({ dmg: 12 * this.mul / 1.6, smoke: null }, [1, 0.85, 0.2]); if (ok === false) return false;
      this.castPose = 'spinkick'; this.castT = 0.4; playTone(1500, 0.05, 'sine', 0.05);
      return true;
    },
    dragonFist() {
      const c = this.ctx, p = c.player(), d = c.dir(), f = V3(d.x, 0, d.z).normalize(), o = p.pos.clone().add(V3(0, 1.2, 0));
      this.gdash = { t: 0.45, dir: f, speed: 48, hit: new Set(), g: { dmg: 30 * this.mul / 2.2, knock: 34, up: 12, through: true }, col: [1, 0.75, 0.2] };
      word(this, o.clone().addScaledVector(f, 4).add(V3(0, 1.4, 0)), 'DRAGON FIST!', 1.5, [1, 0.8, 0.2]);
      this.vis('boom', [o.x, o.y, o.z, f.x, 0, f.z]);
      // The dragon: a golden serpent that coils out along the path.
      for (let i = 0; i < 26; i++) c.fx.after(i * 0.025, () => {
        const s = i * 0.9, P = o.clone().addScaledVector(f, s), r = V3(-f.z, 0, f.x), w = Math.sin(i * 0.7) * 1.3;
        P.addScaledVector(r, w); P.y += Math.cos(i * 0.7) * 1.1;
        this.vis('burst', [P.x, P.y, P.z, [[1, 0.8, 0.2], [1, 0.95, 0.6], [1, 0.5, 0.1]], i < 3 ? 26 : 8, i < 3 ? 2.5 : 1.2, { grav: 0, drag: 2, life: 0.7 }]);
      });
      this.castPose = 'superpunch'; this.castT = 0.5; c.shake(0.6); c.fovKick && c.fovKick(14); playTone(80, 0.9, 'sawtooth', 0.16); playTone(200, 0.5, 'square', 0.06);
    },

    // ===== Tanjiro =====
    sunHaloDragon() {
      const c = this.ctx, p = c.player(), d = c.dir(), f = V3(d.x, 0, d.z).normalize();
      this.gdash = { t: 0.75, dir: f, speed: 26, hit: new Set(), g: { dmg: 16 * this.mul / 2.1, knock: 14, status: 'burn', st: 4, through: true }, col: SUN };
      word(this, c.eye().addScaledVector(d, 4).add(V3(0, 1, 0)), 'SUN HALO DRAGON HEAD DANCE', 1, SUN);
      for (let i = 0; i < 30; i++) c.fx.after(i * 0.025, () => {
        const q = p.pos, a = i * 0.6, r = V3(-f.z, 0, f.x), P = q.clone().add(V3(0, 1 + Math.sin(a) * 0.9, 0)).addScaledVector(r, Math.cos(a) * 1.4);
        this.vis('burst', [P.x, P.y, P.z, [[1, 0.6, 0.1], [1, 0.85, 0.3], [1, 0.3, 0.05]], 10, 1.5, { grav: -2, drag: 2, life: 0.8 }]);
        if (i % 4 === 0) this.vis('slash', [P.x, P.y, P.z, f.x, 0, f.z, r.x, Math.sin(a), r.z, SUN, 2.4, 0.25]);
      });
      this.castPose = 'bigslash'; this.castT = 0.8; playTone(220, 0.8, 'sawtooth', 0.1);
    },

    // ===== Deku =====
    manchester() {
      const c = this.ctx, p = c.player(), d = c.dir(), f = V3(d.x, 0, d.z).normalize(), m = foeAhead(this, 16);
      const to = m ? m.pos.clone() : p.pos.clone().addScaledVector(f, 7), L = Math.hypot(to.x - p.pos.x, to.z - p.pos.z);
      p.vel.set((to.x - p.pos.x) / 0.45, 15, (to.z - p.pos.z) / 0.45); p.onGround = false;
      this.castPose = 'flipkick'; this.castT = 0.45;
      word(this, p.pos.clone().add(V3(0, 3, 0)), 'MANCHESTER SMASH!', 1.1, [0.3, 1, 0.5]);
      c.fx.after(0.42, () => {
        p.vel.set(0, -48, 0); this.castPose = 'axe'; this.castT = 0.4;
        c.fx.after(0.12, () => { const q = p.pos.clone(); crater(this, q, 2.2 + Math.min(1.5, L * 0.05), 10 * this.mul / 2.5); for (let i = 0; i < 8; i++) this.vis('bolt', [q.x, q.y + 0.3, q.z, q.x + rnd(4), q.y + 0.2, q.z + rnd(4), [0.3, 1, 0.5], 0.1, 0.3, 1, 0.05]); });
      });
      playTone(400, 0.2, 'triangle', 0.08);
    },

    // ===== Saitama =====
    seriousTableFlip() {
      const c = this.ctx, p = c.player(), d = c.dir(), f = V3(d.x, 0, d.z).normalize(), q = p.pos.clone();
      this.castPose = 'lift'; this.castT = 1;
      word(this, q.clone().addScaledVector(f, 5).add(V3(0, 3, 0)), 'SERIOUS TABLE FLIP', 1.4, [1, 0.9, 0.6]);
      c.fx.after(0.3, () => {
        for (let i = 1; i <= 6; i++) { const P = q.clone().addScaledVector(f, i * 2.2); breakSphere(c, P.x, P.y - 0.6, P.z, 2.3, id => !OPQ_SAFE.has(id)); this.vis('burst', [P.x, P.y, P.z, DIRT, 40, 6, { glow: false, grav: 10, drag: 1, life: 1.6, up: 14 }]); }
        for (const m of this.foes(q.x + f.x * 7, q.y, q.z + f.z * 7, 9)) { c.hitMob(m, 30, 10, [q.x, q.y - 2, q.z]); if (m.vel) { m.vel.y = 24; m.vel.x += f.x * 8; m.vel.z += f.z * 8; } }
        c.shake(1); playTone(35, 1.4, 'sawtooth', 0.22); playSound('stone', 'dig');
      });
    },

    // ===== Viltrumites =====
    // Hold a foe: it follows `at(t)` (or your fist) until `t` runs out, then `done(m)`.
    grab(m, t, o = {}) { this.carry = { m, t, age: 0, ...o }; },
    carryTick(dt) {
      const C = this.carry, c = this.ctx, m = C.m;
      if (!m || m.dead || m.deadT >= 0) { this.carry = null; return; }
      C.t -= dt; C.age += dt;
      const P = C.at ? C.at(C.age) : c.handPos().addScaledVector(c.dir(), 0.6);
      m.pos.set(P.x, P.y - (m.h || 1.6) * 0.5, P.z); if (m.vel) m.vel.set(0, 0, 0);
      C.st = (C.st || 0) - dt; if (C.st <= 0) { C.st = 0.25; c.statusMob(m, 'stun', 0.5); }
      if (C.tick) C.tick(C.age, dt);
      if (C.t <= 0) { this.carry = null; if (C.done) C.done(m); }
    },
    // Close the distance to a foe in a blink of speed (a streak and a sonic boom), then call next().
    flyTo(m, next) {
      const c = this.ctx, p = c.player(), from = p.pos.clone(), away = from.clone().sub(m.pos); away.y = 0; if (away.lengthSq() < 0.01) away.set(1, 0, 0); away.normalize();
      const to = m.pos.clone().addScaledVector(away, (m.w || 1) / 2 + 0.8); to.y = m.pos.y;
      for (let k = 0; k < 3 && p.collides(c.world(), to.x, to.y, to.z); k++) to.y += 1;
      if (from.distanceTo(to) > 2.5) { this.vis('beam', [from.x, from.y + 1, from.z, to.x, to.y + 1, to.z, this.color, 0.35, 0.25]); this.vis('boom', [from.x, from.y + 1, from.z, -away.x, 0, -away.z]); c.ghost(); }
      p.pos.copy(to); p.vel.set(0, 0, 0); p.yaw = Math.atan2(-(m.pos.x - to.x), -(m.pos.z - to.z));
      next();
    },
    grabPummel() {
      const c = this.ctx, p = c.player(), m = foeAhead(this, 30), col = this.color;
      if (!m) { c.toast('No foe in reach'); return false; }
      this.flyTo(m, () => {
        word(this, chest(m).add(V3(0, 1.5, 0)), 'GOT YOU.', 1, col);
        const hold = !m.isBoss;
        if (hold) this.grab(m, 1.5, { at: () => { const e = c.eye(), d = c.dir(); return e.addScaledVector(V3(d.x, 0, d.z).normalize(), 1.4).add(V3(0, -0.3, 0)); } });
        for (let i = 0; i < 6; i++) c.fx.after(0.15 + i * 0.2, () => {
          if (m.dead || m.deadT >= 0) return;
          const P = chest(m); this.castPose = i % 2 ? 'hook' : 'jab'; this.castT = 0.18;
          c.hitMob(m, 5, 1, [p.pos.x, p.pos.y + 1, p.pos.z]); this.vis('burst', [P.x, P.y, P.z, [col, [1, 1, 1]], 12, 3, { life: 0.25 }]);
          playSound('stone', 'hit'); c.shake(0.15);
        });
        c.fx.after(1.5, () => {
          if (m.dead || m.deadT >= 0) return;
          this.carry = null; const d = c.dir(); this.castPose = 'superpunch'; this.castT = 0.4;
          c.hitMob(m, 14, 30, [p.pos.x - d.x, p.pos.y + 1, p.pos.z - d.z]); if (m.vel) { m.vel.x = d.x * 32; m.vel.z = d.z * 32; m.vel.y = 7; }
          const P = chest(m); this.vis('boom', [P.x, P.y, P.z, d.x, d.y, d.z]); this.vis('ring', [P.x, P.y, P.z, col, 4, 0.35]);
          word(this, P.add(V3(0, 1.3, 0)), 'PATHETIC.', 1.2, col); c.shake(0.5); playTone(55, 0.5, 'sawtooth', 0.15);
        });
      });
      return true;
    },
    thinkMark() {
      const c = this.ctx, p = c.player(), m = foeAhead(this, 30), col = this.color;
      if (!m) { c.toast('No foe in reach'); return false; }
      this.flyTo(m, () => {
        word(this, c.eye().add(V3(0, 1.5, 0)), 'THINK, MARK!', 1.6, col);
        if (m.isBoss) { c.hitMob(m, 30, 10, [p.pos.x, p.pos.y + 5, p.pos.z]); crater(this, m.pos.clone(), 3, 10); return; }
        const fist = () => { const e = c.eye(), d = c.dir(); return e.addScaledVector(V3(d.x, 0, d.z).normalize(), 1.2); };
        this.vSeq = { ph: 'up', t: 0.9, m };
        this.grab(m, 3, { at: () => this.vSeq && this.vSeq.ph === 'down' ? p.pos.clone().add(V3(0, -0.6, 0)) : fist() });
        playTone(90, 1, 'sawtooth', 0.12);
      });
      return true;
    },
    thinkTick(dt) {
      const S = this.vSeq, c = this.ctx, p = c.player();
      S.t -= dt;
      if (S.ph === 'up') {
        p.vel.set(0, 34, 0); this.castPose = 'fly_up'; this.castT = 0.1;
        if (Math.random() < 0.6) c.fx.emit({ x: p.pos.x + rnd(0.5), y: p.pos.y, z: p.pos.z + rnd(0.5), vx: 0, vy: -20, vz: 0, life: 0.3, color: [1, 1, 1], grav: 0, drag: 0, glow: true });
        if (S.t <= 0) { S.ph = 'down'; S.t = 2.5; this.vis('boom', [p.pos.x, p.pos.y, p.pos.z, 0, -1, 0]); c.shake(0.3); }
      } else {
        p.vel.set(0, -70, 0); this.castPose = 'fly_dive'; this.castT = 0.1;
        for (let i = 0; i < 2; i++) c.fx.emit({ x: p.pos.x + rnd(0.6), y: p.pos.y - 0.5, z: p.pos.z + rnd(0.6), vx: rnd(2), vy: 25, vz: rnd(2), life: 0.35, color: i ? this.color : [1, 0.85, 0.6], grav: 0, drag: 1, glow: true });
        if (p.onGround || p.inWater || S.t <= 0) {
          const m = S.m, at = p.pos.clone(); this.vSeq = null; this.carry = null; p.vel.set(0, 6, 0);
          if (m && !m.dead && !(m.deadT >= 0)) { m.pos.set(at.x, at.y, at.z); c.hitMob(m, 34, 4, [at.x, at.y + 3, at.z]); }
          crater(this, at, S.big ? 5.5 : 3.6, S.big ? 22 : 12); this.vis('boom', [at.x, at.y + 1, at.z, 0, 1, 0]);
          if (S.big) for (let k = 1; k <= 3; k++) c.fx.after(k * 0.15, () => { this.vis('ring', [at.x, at.y + 0.2, at.z, this.color, 8 + k * 5, 0.6]); for (const o of this.foes(at.x, at.y + 1, at.z, 8 + k * 5)) { c.hitMob(o, 6, 16, [at.x, at.y - 1, at.z]); if (o.vel) o.vel.y = 10; } c.shake(0.5); });
          if (c.hitstop) c.hitstop(0.12);
        }
      }
    },
    earthDrag() {
      const c = this.ctx, p = c.player(), m = foeAhead(this, 30), col = this.color;
      if (!m) { c.toast('No foe in reach'); return false; }
      this.flyTo(m, () => {
        if (m.isBoss) { c.hitMob(m, 22, 20, [p.pos.x, p.pos.y, p.pos.z]); return; }
        const d = c.dir(), f = V3(d.x, 0, d.z).normalize();
        word(this, chest(m).add(V3(0, 1.5, 0)), 'COME HERE!', 1.1, col);
        this.dragF = f;
        this.grab(m, 1.3, {
          at: () => p.pos.clone().addScaledVector(this.dragF, 1.4).add(V3(0, 0.4, 0)),
          tick: (t, dt) => {
            p.vel.set(this.dragF.x * 24, -1, this.dragF.z * 24); this.castPose = 'charge'; this.castT = 0.1;
            const P = m.pos; breakSphere(c, P.x + this.dragF.x, P.y + 0.3, P.z + this.dragF.z, 1.4, CRACK);
            this.vis('burst', [P.x, P.y + 0.2, P.z, DIRT, 6, 4, { glow: false, grav: 8, drag: 1, life: 0.8, up: 3 }]);
            this.dragHit = (this.dragHit || 0) - dt; if (this.dragHit <= 0) { this.dragHit = 0.2; c.hitMob(m, 3, 0, [P.x, P.y - 1, P.z]); c.shake(0.2); playSound('stone', 'dig'); }
            for (const o of this.foes(P.x, P.y + 1, P.z, 2)) if (o !== m) { c.hitMob(o, 8, 18, [P.x, P.y, P.z]); }
          },
          done: () => {
            this.castPose = 'throw'; this.castT = 0.4; p.vel.set(0, 4, 0);
            c.hitMob(m, 14, 28, [p.pos.x, p.pos.y, p.pos.z]); if (m.vel) { m.vel.x = this.dragF.x * 30; m.vel.z = this.dragF.z * 30; m.vel.y = 12; }
            const P = chest(m); this.vis('ring', [P.x, P.y, P.z, col, 4, 0.4]); this.vis('boom', [P.x, P.y, P.z, this.dragF.x, 0.3, this.dragF.z]); c.shake(0.5);
          },
        });
      });
      return true;
    },

    // ===== Conquest =====
    crushingGrip() {
      const c = this.ctx, p = c.player(), m = foeAhead(this, 30), col = this.color;
      if (!m) { c.toast('No foe in reach'); return false; }
      this.flyTo(m, () => {
        word(this, chest(m).add(V3(0, 1.5, 0)), 'HA HA HA!', 1.2, col);
        if (!m.isBoss) this.grab(m, 1.6, {
          at: () => { const e = c.eye(), d = c.dir(); return e.addScaledVector(V3(d.x, 0, d.z).normalize(), 1.2).add(V3(0, 0.2, 0)); },
          tick: (t, dt) => { this.castPose = 'lift'; this.castT = 0.1; this.gripT = (this.gripT || 0) - dt; if (this.gripT <= 0) { this.gripT = 0.25; c.hitMob(m, 4, 0, [p.pos.x, p.pos.y + 1, p.pos.z]); const P = chest(m); this.vis('burst', [P.x, P.y, P.z, [col, [1, 1, 1]], 8, 2, { life: 0.3 }]); playTone(70, 0.12, 'square', 0.06); } },
        });
        c.fx.after(m.isBoss ? 0.2 : 1.6, () => {
          if (m.dead || m.deadT >= 0) return;
          this.carry = null; const d = c.dir(); this.castPose = 'sknee'; this.castT = 0.4;
          c.hitMob(m, 16, 30, [p.pos.x - d.x, p.pos.y + 1, p.pos.z - d.z]); if (m.vel) { m.vel.x = d.x * 26; m.vel.z = d.z * 26; m.vel.y = 9; }
          const P = chest(m); word(this, P.clone().add(V3(0, 1.3, 0)), 'CRUNCH!', 1.3, col); this.vis('ring', [P.x, P.y, P.z, col, 3, 0.3]); if (c.hitstop) c.hitstop(0.1); c.shake(0.5); playTone(50, 0.5, 'sawtooth', 0.16);
        });
      });
      return true;
    },

    // ===== Thragg =====
    kneel() {
      const c = this.ctx, p = c.player(), q = p.pos.clone(), col = this.color, R = 14;
      this.castPose = 'stare'; this.castT = 0.9;
      word(this, q.clone().add(V3(0, 3.2, 0)), 'KNEEL.', 1.8, col);
      this.vis('shell', [q.x, q.y + 1, q.z, col, R * 0.7, 0.5, 0.35]); this.vis('ring', [q.x, q.y + 0.2, q.z, col, R, 0.7]);
      let n = 0;
      for (const m of this.foes(q.x, q.y + 1, q.z, R)) {
        n++; c.statusMob(m, 'stun', 3); c.hitMob(m, 12, 2, [m.pos.x, m.pos.y + 4, m.pos.z]); if (m.vel) m.vel.set(0, -30, 0);
        const P = V3(m.pos.x, m.pos.y, m.pos.z); c.fx.after(0.12, () => { this.vis('ring', [P.x, P.y + 0.1, P.z, [0.6, 0.55, 0.5], 2.5, 0.4]); this.vis('burst', [P.x, P.y + 0.2, P.z, DIRT, 16, 3, { glow: false, grav: 8, life: 0.7, up: 2 }]); breakSphere(c, P.x, P.y - 0.5, P.z, 1.1, CRACK); });
      }
      c.shake(0.6); playTone(35, 1.2, 'sawtooth', 0.2); if (n) c.toast(n + ' forced to their knees.');
    },
    planetBreaker() {
      const c = this.ctx, p = c.player(), col = this.color;
      word(this, c.eye().add(V3(0, 1.4, 0)), 'PLANET BREAKER', 1.4, col);
      this.vSeq = { ph: 'up', t: 0.6, m: null, big: true }; playTone(80, 0.8, 'sawtooth', 0.1);
    },

    // ===== Superman =====
    superBlitz() {
      const c = this.ctx, p = c.player(), col = this.color;
      const ms = this.foes(p.pos.x, p.pos.y, p.pos.z, 22).slice(0, 6);
      if (ms.length) this.genBarrage({ n: 6, dmg: 9 }, col);
      c.fx.after(ms.length * 0.1 + 0.15, () => {
        const q = p.pos.clone(); this.castPose = 'clap'; this.castT = 0.5;
        word(this, q.clone().add(V3(0, 3, 0)), 'THUNDERCLAP!', 1.5, col);
        this.vis('ring', [q.x, q.y + 1.2, q.z, [1, 1, 1], 14, 0.5]); this.vis('ring', [q.x, q.y + 0.2, q.z, col, 10, 0.6]); this.vis('shell', [q.x, q.y + 1.2, q.z, [0.85, 0.92, 1], 6, 0.35, 0.4]);
        this.vis('boom', [q.x, q.y + 1.2, q.z, c.dir().x, 0, c.dir().z]);
        for (const m of this.foes(q.x, q.y + 1, q.z, 12)) { c.hitMob(m, 6, 26, [q.x, q.y, q.z]); c.statusMob(m, 'stun', 2.5); if (m.vel) m.vel.y = 7; }
        breakSphere(c, q.x, q.y + 1, q.z, 3.5, SOFT); c.shake(0.8); c.fovKick && c.fovKick(12); playTone(40, 1, 'sawtooth', 0.2); playTone(1200, 0.1, 'square', 0.06);
      });
    },

    // ===== every frame =====
    canonTick(dt) {
      const c = this.ctx, p = c.player(), K = this.kit, f = this.fm;
      if (this.stretches) { for (const s of this.stretches) s.t += dt; this.stretches = this.stretches.filter(s => s.t < s.out + s.hold + s.back); }
      if (this.carry) this.carryTick(dt);
      if (this.vSeq) this.thinkTick(dt);
      // Gear 4: Boundman never stands still — bounce, bounce, bounce. Sneak to plant your feet.
      if (f && f.bounce) {
        if (p.onGround && !(this.input && this.input.sneak) && !p.flying) { p.vel.y = 9.5; p.onGround = false; playTone(95, 0.1, 'sine', 0.12); const q = p.pos; this.vis('ring', [q.x, q.y + 0.1, q.z, HAKI, 1.6, 0.25]); }
      }
      // Gear 5: the world is a cartoon. You float, land with a BOING and the ground ripples.
      if (f && f.toon) {
        p.gravMul = 0.55;
        if (p.onGround && !this.toonWasGround && (this.toonFall || 0) < -9) { const q = p.pos; this.vis('ring', [q.x, q.y + 0.1, q.z, [1, 1, 1], 4, 0.5]); this.vis('ring', [q.x, q.y + 0.1, q.z, [1, 1, 1], 7, 0.8]); word(this, q.clone().add(V3(0, 2.4, 0)), 'BOING!', 1, [1, 1, 1]); p.vel.y = 7; playTone(220, 0.25, 'sine', 0.14); playTone(330, 0.2, 'sine', 0.08); }
        this.toonFall = p.onGround ? 0 : Math.min(this.toonFall || 0, p.vel.y); this.toonWasGround = p.onGround;
      } else if (this.toonOn) p.gravMul = 1;
      this.toonOn = !!(f && f.toon);
      // Kaioken: the red over the blue.
      if (this.isOn('kaioken') && Math.random() < dt * 30) { const q = p.pos; c.fx.emit({ x: q.x + rnd(0.6), y: q.y + Math.random() * 2, z: q.z + rnd(0.6), vx: 0, vy: 4, vz: 0, life: 0.5, color: Math.random() < 0.7 ? [1, 0.12, 0.08] : [1, 0.5, 0.4], grav: -2, drag: 1, glow: true }); }
      // Six Paths: the truth-seeking balls float behind your back.
      if (this.id === 'ninja' && this.form >= 2 && Math.random() < dt * 20) { const t = performance.now() / 600, q = p.pos; for (let i = 0; i < 6; i++) { const a = t + i * 1.05; c.fx.emit({ x: q.x + Math.cos(a) * 0.9, y: q.y + 2.1, z: q.z + Math.sin(a) * 0.9, vx: 0, vy: 0, vz: 0, life: 0.06, color: [0.05, 0.04, 0.07], grav: 0, drag: 0, glow: false }); } }
      // Viltrumites and Kryptonians: flying flat out into a foe rams straight through it.
      if ((K.style === 'viltrum' || this.id === 'kryptonian') && p.flying && p.canFly) {
        const v = p.vel, sp = v.length();
        if (sp > 28) {
          const at = p.pos.clone().addScaledVector(v, 0.05).add(V3(0, 1, 0));
          this.rammed = this.rammed || new Map();
          for (const m of this.foes(at.x, at.y, at.z, 2.2)) {
            const last = this.rammed.get(m) || 0, now = performance.now(); if (now - last < 800) continue; this.rammed.set(m, now);
            const d = v.clone().normalize();
            c.hitMob(m, Math.min(24, sp * 0.35), 30, [at.x - d.x * 2, at.y - d.y * 2, at.z - d.z * 2]); if (m.vel) { m.vel.addScaledVector(d, 25); m.vel.y += 6; }
            const P = chest(m); this.vis('boom', [P.x, P.y, P.z, d.x, d.y, d.z]); this.vis('burst', [P.x, P.y, P.z, [this.color, [1, 1, 1]], 30, 7, { life: 0.4 }]);
            word(this, P.add(V3(0, 1.4, 0)), 'KRAKOOM!', 1.2); c.shake(0.4); if (c.hitstop) c.hitstop(0.07);
          }
        }
      }
      if (K.revel) { const hp = p.health ?? 20; if (this.lastHp != null && hp < this.lastHp) { this.revelK = Math.min(2, (this.revelK || 0) + (this.lastHp - hp) * 0.15); if (Math.random() < 0.4) word(this, p.pos.clone().add(V3(0, 2.8, 0)), ['IS THAT ALL?', 'HA!', 'MORE!'][(Math.random() * 3) | 0], 0.9, this.color); } this.lastHp = hp; this.revelK = Math.max(0, (this.revelK || 0) - dt * 0.05); }
      // Heat vision: how long you've held it (full power after a second) and the molten line it leaves.
      const hv = this.held.some((h, i) => h && this.kit.ab[i] === 'heatVision');
      this.hvT = hv ? (this.hvT || 0) + dt : 0;
      if (hv && this.hvT > 1 && !this.hvFull) { this.hvFull = true; const e = c.eye(); word(this, e.clone().addScaledVector(c.dir(), 3).add(V3(0, 0.8, 0)), 'FULL POWER', 1, [1, 0.25, 0.1]); playTone(140, 0.5, 'sawtooth', 0.1); c.shake(0.25); }
      if (!hv) this.hvFull = false;
    },
    // How hot the eye beams burn right now (powers.js eachBeam widens them).
    hvPower() { return this.hvT > 1 ? 1 + Math.min(1, (this.hvT - 1) * 2) : 1; },
    eyes() {
      if (this.held.some((h, i) => h && this.kit.ab[i] === 'heatVision')) return this.hvT > 1 ? '#ffe0a0' : '#ff3a18';
      return FORM_EYES[this.hero + ':' + (this.form || 0)] || (this.isOn('kaioken') ? '#ff2a10' : null);
    },
    // Melee: Viltrumite rhythm (third punch is a haymaker), Invincible's grit, Haki-coated fists.
    styleHit(r) {
      const c = this.ctx, p = c.player(), K = this.kit;
      if (K.style === 'viltrum') {
        const now = performance.now(); this.vRhythm = now - (this.vLast || 0) < 900 ? (this.vRhythm || 0) + 1 : 1; this.vLast = now;
        if (this.vRhythm % 3 === 0) {
          r.dmg *= 2.2; r.knock *= 2; r.big = true;
          const P = c.eye().addScaledVector(c.dir(), 1.6); this.vis('boom', [P.x, P.y, P.z, c.dir().x, c.dir().y, c.dir().z]); word(this, P.clone().add(V3(0, 0.8, 0)), ['CRACK!', 'THOOM!', 'WHAM!'][(Math.random() * 3) | 0], 1.1);
          if (c.hitstop) c.hitstop(0.08); c.shake(0.35); playTone(50, 0.4, 'sawtooth', 0.14);
        }
      }
      if (K.revel && this.revelK) r.dmg *= 1 + this.revelK;
      if (K.grit) r.dmg *= 1 + Math.max(0, (20 - (p.health ?? 20)) / 20);
      const f = this.fm; if (f && f.haki) { r.dmg *= 1.25; this.hakiHit(c.eye().addScaledVector(c.dir(), 1.5), 0.6); }
      return r;
    },
    // Freeze breath locks a foe in ice once it has been in the gale long enough.
    frostLock(m, dt) {
      m.frostT = (m.frostT || 0) + dt;
      if (m.frostT > 1.2 && !(m.iceUntil > performance.now()) && !m.isBoss) { m.iceUntil = performance.now() + 6000; this.encase(m); const P = chest(m); word(this, P.add(V3(0, 1.4, 0)), 'FROZEN SOLID', 0.9, [0.7, 0.9, 1]); playTone(1800, 0.2, 'sine', 0.05); }
    },
  });
}
