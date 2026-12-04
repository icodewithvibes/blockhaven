// Talking to people: villagers with names, personalities and side quests, and the aliens.
// A small dialogue engine (typewriter text + numbered choices) drives every conversation.
import { B } from './blocks.js';
import { IT, toolId } from './items.js';
import { hashStr } from './noise.js';

const NAMES = ['Barnaby', 'Odessa', 'Fennick', 'Marigold', 'Tobias', 'Wren', 'Hollis', 'Petra', 'Quincy', 'Juniper', 'Alaric', 'Bramble', 'Cosima', 'Dorian', 'Ezra',
  'Florence', 'Gideon', 'Hazel', 'Ignatius', 'Lark', 'Mabel', 'Nico', 'Ottilie', 'Rosalind', 'Silas', 'Tamsin', 'Ulric', 'Vesper', 'Winifred', 'Agatha', 'Bartholomew', 'Clementine'];
const KID_NAMES = ['Timmy', 'Lulu', 'Bean', 'Pippa', 'Ozzie', 'Kit', 'Mo', 'Dot', 'Sprout', 'Nugget'];
const PROF_NAME = { farmer: 'Farmer', smith: 'Blacksmith', librarian: 'Librarian', cleric: 'Cleric', shepherd: 'Shepherd', baker: 'Baker', fisher: 'Fisher', kid: 'Kid' };

const TRAITS = {
  grumpy: { hi: ['Hmph. Another wanderer tracking mud through my village.', 'What. What do you want. I\'m busy being annoyed.', 'Oh, it\'s you again. Wonderful. Truly.'],
    story: 'I\'ve lived here sixty winters. Know what I\'ve learned? Nothing good comes from talking to strangers. Present company... still included.', bye: 'Finally.' },
  cheerful: { hi: ['Oh! Hello hello! What a day, what a DAY!', 'A visitor! Everybody, a visitor! ...nobody\'s listening. Hi!', 'You look like someone who needs a friend. Lucky you, I\'m right here!'],
    story: 'Every morning I wake up and say: today something AMAZING will happen. Usually it\'s just bread. But bread is amazing!', bye: 'Byeee! Come back soon! Or now! Now is good too!' },
  nervous: { hi: ['Ah! Oh. It\'s you. I thought you were a Shade. You\'re not a Shade, right?', 'D-don\'t sneak up like that! My heart\'s still in the last century.', 'Is it dark yet? It feels dark. Is it just me?'],
    story: 'I keep a lantern lit every night. Three, actually. Okay, eleven. You can never have too many lanterns.', bye: 'Stay in the light! Please!' },
  dramatic: { hi: ['Behold! A traveler arrives, as foretold by... well, nobody, but STILL!', 'At last! The hero this village deserves! Or at least the one it got!', 'Ah, destiny brings you to my door once more!'],
    story: 'I was born during the Great Thunderstorm. Some say it was a sign. I say it was a sign that I am MAGNIFICENT.', bye: 'Go forth! Into legend! Watch the step though.' },
  philosopher: { hi: ['Do you ever think the blocks think about us?', 'If a tree falls and you break it with your fist... who is really being punched?', 'Ah, a fellow wanderer in the great cube of existence.'],
    story: 'Everything is made of blocks. Even us, if you squint. So what are the blocks made of? Smaller blocks? I can\'t sleep.', bye: 'Go well. And remember: the sky has no ceiling.' },
  gossip: { hi: ['Psst. Come here. You did NOT hear this from me.', 'Oh good, someone new to tell things to!', 'You will not BELIEVE what I saw last night.'],
    story: 'I know everything that happens in this village. Who stole the hay. Who talks to their sheep. Who doesn\'t talk to their sheep. Suspicious.', bye: 'Bring me news! Juicy news!' },
  sleepy: { hi: ['*yawn* ...oh, hi. Is it morning already?', 'Mmh? Sorry, I was resting my eyes. For six hours.', 'Shh... I\'m napping standing up. It\'s a skill.'],
    story: 'Some people dream big. I just dream. A lot. Last night I dreamt the moon had people on it. Weird, right?', bye: 'zzz... oh, bye.' },
  braggart: { hi: ['You\'re looking at the finest {prof} in three biomes. Probably four.', 'Ah, a fan! Autographs are free today.', 'Did you hear about the time I punched a tree so hard it became planks? True story.'],
    story: 'I once out-ran a Thornback. Backwards. While carrying a pumpkin. Nobody saw it, which is a shame, because it happened.', bye: 'Tell your friends about me!' },
};
const PROF_LINE = {
  farmer: 'I grow the wheat that becomes the bread that feeds this whole lazy village. Hoe the dirt, plant seeds, wait. That\'s the secret.',
  smith: 'Iron in, tools out. Smelt your ore in a furnace, and remember: a wooden pickaxe won\'t touch iron. Stone first, then iron, then diamond.',
  librarian: 'Every book here is a world. Some of them describe worlds ABOVE us. Above the sky. I think they\'re fiction. Mostly.',
  cleric: 'The Shades come when the sun drops. Stay near the lanterns, eat well, and never let your hunger run empty.',
  shepherd: 'My sheep are my family. Right-click one with an empty hand to shear it, gently. Four silk makes wool too, if you fight Thornbacks.',
  baker: 'Three wheat, one loaf. It\'s the oldest recipe there is. A Crafting Table makes everything easier.',
  fisher: 'Nothing bites when the moon\'s out. Something ELSE does. Cook your meat in a furnace, raw meat barely fills you up.',
  kid: 'Wanna know a secret? I\'m not supposed to go past the hills. But I did. And I saw something GREEN.',
};
const CHATTER = {
  grumpy: ['Hmph.', "Don't step on the wheat.", 'Too sunny.', 'Back in my day the blocks were bigger.'],
  cheerful: ['Hiii!', 'What a day!', 'Lovely to see you!', 'Ooh, a visitor!'],
  nervous: ['Is it getting dark?', 'D-did you hear that?', 'Stay close to the lanterns...', 'Eep!'],
  dramatic: ['Ah! Destiny!', 'A hero walks among us!', 'Behold!'],
  philosopher: ['Hmm... cubes.', 'Why is the sky up?', 'What is a block, really?'],
  gossip: ['Psst! Got news!', 'You will NOT believe this...', 'Come here, come here!'],
  sleepy: ['*yawn*', 'zzz...', 'Five more minutes...'],
  braggart: ['Best villager in town, right here.', 'Admire away.', 'Want an autograph?'],
};
const DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const dirName = (dx, dz) => DIRS[((Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) % 8) + 8) % 8];

const QUESTS = {
  farmer: [{ title: 'Harvest Help', ask: 'My back is killing me. Could you bring me 6 Wheat? There\'s a field right here, or plant your own.', need: { item: IT.WHEAT, n: 6 }, reward: [[IT.BREAD, 4], [IT.IRON_INGOT, 3]], thanks: 'Bless you! Here, fresh bread and some iron I found in the dirt.' }],
  smith: [{ title: 'Fuel the Forge', ask: 'The forge is cold. Bring me 8 Coal and I\'ll make it worth your while.', need: { item: IT.COAL, n: 8 }, reward: [[toolId('pick', 2), 1]], thanks: 'Now THAT\'s a fire. Take this pickaxe, it\'ll eat through iron.' },
    { title: 'Iron Will', ask: 'I need 5 Iron Ingots for a commission. Smelt some ore and bring them over.', need: { item: IT.IRON_INGOT, n: 5 }, reward: [[toolId('sword', 2), 1], [IT.COOKED_MEAT, 4]], thanks: 'Perfect. Here, a proper sword. Point the sharp end away from you.' }],
  librarian: [{ title: 'A Glittering Footnote', ask: 'I\'m writing a book on gems. I need a real Diamond to describe. Just one!', need: { item: IT.DIAMOND, n: 1 }, reward: [[IT.STAR_CHART, 1], [IT.GOLDEN_APPLE, 1]], thanks: 'Exquisite! Take this old star chart. It shows a path to the moon. Ha! As if.' }],
  cleric: [{ title: 'Lights Out', ask: 'The Shades grow bold. Defeat 3 of them at night and I\'ll bless you properly.', need: { kill: 'shade', n: 3 }, reward: [[IT.GOLDEN_APPLE, 2], [B.LANTERN, 3]], thanks: 'The village sleeps easier tonight. Take these, you\'ve earned them.' }],
  shepherd: [{ title: 'Wool Gathering', ask: 'Winter\'s coming and the kids need blankets. Bring me 4 White Wool?', need: { item: B.WOOL_WHITE, n: 4 }, reward: [[IT.COOKED_MEAT, 6], [B.LANTERN, 2]], thanks: 'So soft! The little ones will be warm. Here, for your trouble.' }],
  baker: [{ title: 'Meat Pies', ask: 'I\'m inventing meat pies. Bring me 3 Raw Meat, from boars or yaks maybe?', need: { item: IT.RAW_MEAT, n: 3 }, reward: [[IT.BREAD, 6], [IT.BERRIES, 4]], thanks: 'The pies were a disaster but the bread is great. Take it!' }],
  fisher: [{ title: 'Spiky Problem', ask: 'Thornbacks keep wrecking my nets at night. Take care of 2 of them?', need: { kill: 'thornback', n: 2 }, reward: [[IT.DIAMOND, 2]], thanks: 'You did it! Found these in a fish once. Don\'t ask.' }],
  kid: [{ title: 'Flower for Mom', ask: 'It\'s my mom\'s birthday! Can you find me a Red Flower? Pleeease?', need: { item: B.FLOWER_RED, n: 1 }, reward: [[IT.BERRIES, 5], [IT.GLOOM_DUST, 2]], thanks: 'YAY! Here, my secret stash. Also... the green guy past the hills gave me this sparkly dust. Shh.' }],
};

export class Talk {
  constructor(ctx) {
    this.ctx = ctx; this.state = { quests: {}, met: {}, flags: {} };
    this.el = document.getElementById('talk'); this.node = null; this.typing = 0; this.full = '';
    this.el.addEventListener('mousedown', e => {
      const b = e.target.closest('[data-opt]'); e.preventDefault();
      if (this.typing < this.full.length) { this.typing = this.full.length; this.render(); return; }
      if (b) this.choose(+b.dataset.opt);
    });
    document.addEventListener('keydown', e => {
      if (!this.open) return;
      if (e.key === 'Escape') { this.close(); e.preventDefault(); e.stopPropagation(); return; }
      if (e.key === ' ' || e.key === 'Enter') { if (this.typing < this.full.length) { this.typing = this.full.length; this.render(); } else if (this.node && this.node.opts.length === 1) this.choose(0); e.preventDefault(); return; }
      const n = +e.key; if (n >= 1 && n <= 9 && this.node && this.typing >= this.full.length && this.node.opts[n - 1]) { this.choose(n - 1); e.preventDefault(); }
    }, true);
  }
  toJSON() { return this.state; }
  load(o) { this.state = { quests: {}, met: {}, flags: {}, ...(o || {}) }; }

  // ----- who is this person -----
  profile(m) {
    if (m.type === 'alien') return this.ctx.alienProfile(m);
    const h = hashStr(m.vid || String(m.id)) >>> 0;
    const kid = m.prof === 'kid';
    const name = kid ? KID_NAMES[h % KID_NAMES.length] : NAMES[h % NAMES.length];
    const traitKeys = Object.keys(TRAITS), trait = kid ? (h % 2 ? 'cheerful' : 'gossip') : traitKeys[(h >>> 5) % traitKeys.length];
    const qs = QUESTS[m.prof] || QUESTS.farmer, quest = qs[(h >>> 9) % qs.length];
    return { name, trait, prof: m.prof, title: PROF_NAME[m.prof] || 'Villager', quest, h };
  }

  // ----- quest bookkeeping -----
  questOf(m) { return this.state.quests[m.vid]; }
  onKill(type) {
    for (const q of Object.values(this.state.quests)) if (q.state === 'active' && q.kill === type) { q.have = (q.have || 0) + 1; if (q.have === q.n) this.ctx.toast(`Quest: ${q.title} — done! Go back to ${q.giver}.`); }
  }
  activeList() { return Object.values(this.state.quests).filter(q => q.state === 'active'); }

  // ----- conversation -----
  talk(m) {
    const pr = this.profile(m);
    this.mob = m; this.pr = pr; m.talkT = 1e9; m.state = 'talk';
    this.ctx.releasePointer(); this.open = true; this.el.classList.remove('hidden');
    if (m.type === 'alien') { this.go(this.ctx.alienTree(m, pr, this)); return; }
    const T = TRAITS[pr.trait], met = this.state.met[m.vid];
    this.state.met[m.vid] = (met || 0) + 1;
    const hi = met ? T.hi[(met + pr.h) % T.hi.length] : `${T.hi[pr.h % T.hi.length]} I'm ${pr.name}, the ${pr.title.toLowerCase()} here.`;
    this.go(this.villagerHub(hi.replace('{prof}', pr.title.toLowerCase())));
  }
  villagerHub(text) {
    const pr = this.pr, T = TRAITS[pr.trait];
    const q = this.questOf(this.mob);
    const opts = [
      { label: 'What\'s your story?', go: () => ({ text: T.story + ' ' + PROF_LINE[pr.prof], opts: [{ label: 'Back', go: () => this.villagerHub(this.pick(['Anything else?', 'What else?', 'Hm?'])) }] }) },
      { label: q && q.state === 'active' ? `About "${q.title}"…` : q && q.state === 'done' ? 'Need anything else?' : 'Need any help?', go: () => this.questNode() },
      { label: 'Heard any rumors?', go: () => ({ text: this.rumor(), opts: [{ label: 'Interesting…', go: () => this.villagerHub(this.pick(['Anything else?', 'So, yeah.', 'Mhm.'])) }] }) },
      { label: 'Bye.', go: () => { this.ctx.say(this.mob, T.bye); return null; } },
    ];
    return { text, opts };
  }
  questNode() {
    const pr = this.pr, m = this.mob, Q = pr.quest, q = this.questOf(m);
    const back = { label: 'Back', go: () => this.villagerHub('Anything else?') };
    if (q && q.state === 'done') return { text: this.pick(['You\'ve done plenty, friend. Go have an adventure!', 'All good here, thanks to you.', 'Nope! But I\'m telling everyone how helpful you are.']), opts: [back] };
    if (!q) {
      return { text: Q.ask, opts: [
        { label: 'I\'m on it!', go: () => {
          this.state.quests[m.vid] = { state: 'active', title: Q.title, giver: pr.name, item: Q.need.item || null, kill: Q.need.kill || null, n: Q.need.n, have: 0 };
          this.ctx.toast(`New quest: ${Q.title}`); this.ctx.questSound();
          return { text: this.pick(['Wonderful! I\'ll be right here.', 'You\'re a star. Don\'t take forever!', 'Really? Oh, thank you!']), opts: [back] };
        } },
        { label: 'Maybe later.', go: () => this.villagerHub(this.pick(['Suit yourself.', 'The offer stands!', 'Oh. Okay.'])) },
      ] };
    }
    const have = q.item ? this.ctx.count(q.item) : q.have || 0;
    const what = q.item ? `${q.n} ${this.ctx.nameOf(q.item)}` : `${q.n} ${q.kill === 'shade' ? 'Shades' : 'Thornbacks'}`;
    if (have >= q.n) {
      return { text: `${what}? You did it!`, opts: [{ label: q.item ? 'Here you go.' : 'Done and done.', go: () => {
        if (q.item) this.ctx.take(q.item, q.n);
        for (const [id, n] of Q.reward) this.ctx.give(id, n);
        q.state = 'done'; this.ctx.questSound(true); this.ctx.toast(`Quest complete: ${q.title}!`);
        return { text: Q.thanks, opts: [back] };
      } }] };
    }
    return { text: `Still need ${what}. You've got ${have} so far.`, opts: [{ label: 'Working on it!', go: () => this.villagerHub('Good luck!') }] };
  }
  rumor() {
    const pr = this.pr, a = this.ctx.alienPos(), me = this.mob.pos;
    const R = [
      `There's a green fella with huge eyes by a busted flying plate, out to the ${dirName(a.x - me.x, a.z - me.z)}, past the hills. Smokes something funny. Calls everybody "demon". Nice guy though.`,
      'Look up at night. Sometimes the stars... move. Old Petra swears one landed once.',
      'Follow the green beam of light in the sky and you\'ll find DOOM. My advice? Don\'t follow the green beam of light in the sky.',
      'Some walls aren\'t walls. My cousin walked through one and has never stopped bragging about it.',
      'A mossy pile of stones out in the open means someone buried something. Usually treasure. Once, a very angry chicken.',
      'Those tall shapes in the treeline at night? Don\'t stare. They don\'t like it. Or they like it too much.',
      'If you fly high enough, the sky goes black and the moon gets BIG. That\'s what the green fella says, anyway.',
      'Thornbacks paw the ground before they charge. Step aside and let them smack into a wall. Works every time. Mostly.',
      'Shades hate sunlight. Survive till morning and they puff away like smoke.',
      'They say there\'s a Golem King asleep under a ring of standing stones up in the mountains. Let him sleep, I say.',
    ];
    if (pr.prof === 'kid') return R[0].replace('There\'s a green fella', 'I SAW a green guy') + ' Don\'t tell my mom!';
    this.rumorI = ((this.rumorI ?? pr.h) + 1) % R.length;
    return R[this.rumorI];
  }
  pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  // A short line someone says as you walk past.
  chatter(m) {
    if (m.type === 'alien') { const a = this.ctx.alienProfile(m); return this.pick(['*vibing*', 'ayy, demon!', 'stay chill', '*exhales a tiny smoke ring*', 'welcome to the lounge']); }
    const pr = this.profile(m), q = this.questOf(m);
    if (!q && this.state.met[m.vid] && Math.random() < 0.4) return this.pick(['Psst! I could use a hand.', 'Got a minute? I need help!', 'Hey! You! You look helpful.']);
    return this.pick(CHATTER[pr.trait] || CHATTER.cheerful);
  }

  // ----- engine -----
  go(node) {
    if (!node) { this.close(); return; }
    this.node = node; this.full = node.text; this.typing = 0; this.render();
    this.ctx.blip(this.mob);
  }
  choose(i) { const o = this.node && this.node.opts[i]; if (!o) return; this.ctx.click(); this.go(o.go ? o.go() : null); }
  update(dt) {
    if (!this.open) return;
    if (this.mob && (this.mob.deadT >= 0 || this.mob.pos.distanceTo(this.ctx.playerPos()) > 8)) { this.close(); return; }
    if (this.typing < this.full.length) {
      const before = Math.floor(this.typing); this.typing = Math.min(this.full.length, this.typing + dt * 55);
      if (Math.floor(this.typing) !== before) { this.render(); if (Math.floor(this.typing) % 3 === 0 && this.full[Math.floor(this.typing)] !== ' ') this.ctx.blip(this.mob, true); }
    }
  }
  render() {
    const pr = this.pr, n = this.node; if (!n) return;
    const done = this.typing >= this.full.length;
    const text = this.full.slice(0, Math.floor(this.typing)).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*([^*]+)\*/g, '<i>*$1*</i>');
    this.el.innerHTML = `<div class="who"><b>${pr.name}</b> <span>${pr.title}${pr.trait && pr.trait !== 'alien' ? ' · ' + pr.trait : ''}</span></div>
      <div class="said">${text}${done ? '' : '<span class="caret">▌</span>'}</div>
      <div class="opts">${done ? n.opts.map((o, i) => `<button data-opt="${i}"><b>${i + 1}</b> ${o.label}</button>`).join('') : '<span class="muted">click or Space to skip</span>'}</div>`;
  }
  close() {
    if (!this.open) return;
    this.open = false; this.el.classList.add('hidden');
    if (this.mob) { this.mob.talkT = 1.2; this.mob.state = 'idle'; }
    this.mob = null; this.node = null;
    this.ctx.relock();
  }
}
