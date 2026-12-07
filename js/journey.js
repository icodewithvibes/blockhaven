// The Journey: a chain of goals that walks a new player through the world, with a HUD card,
// a compass arrow with the distance, and a gold beam of light over the current destination.
import * as THREE from '../vendor/three.module.min.js';
import { regionStructure, doomPos, inVillage } from './structures.js';
import { nearCrash } from './space.js';

const REGION = 96;
// Each step: what to do, a one-line hint for the HUD, and a longer explanation for the Guide.
export const STEPS = [
  { id: 'village', ch: 1, story: 'Doom has shattered the Aegis, the old ward over Blockhaven. The villagers will know what happened.', title: 'Find a village', hint: 'Follow the arrow to the nearest village.', where: 'village',
    guide: 'Villages are clusters of houses, farms and lamp posts on flat land. There is always one a short walk from spawn. They are safe at night: nothing hostile spawns inside.' },
  { id: 'talk', ch: 1, story: 'Find out what the locals saw the night the green beam lit up the sky.', title: 'Talk to a villager', hint: 'Click a villager to chat. Ask if they need help!', where: 'village',
    guide: 'Every villager has a name, a job and a personality. Click one to talk, ask for <b>rumors</b>, and ask if they <b>need help</b> to get a side quest with a reward.' },
  { id: 'crash', ch: 2, story: 'A star fell the same night. The villagers say something green climbed out of it.', title: 'Visit the alien crash site', hint: 'A flying saucer crashed nearby. Go say hi.', where: 'crash',
    guide: 'A smoking crater with a crashed flying saucer. Zorp, a very relaxed alien, hangs out there. He knows the way to space and can hand you Rocket Fuel.' },
  { id: 'zorp', ch: 2, story: 'Zorp saw who shot his saucer down. Hear him out.', title: 'Talk to Zorp', hint: 'Click Zorp at the crash site and hear what he saw.', where: 'crash',
    guide: 'Zorp is the very relaxed alien by his crashed saucer. Doom\'s beam shot him down, and he knows Doom has chained the two guardians of the Aegis. He also has side missions and Rocket Fuel.' },
  { id: 'henge', ch: 3, story: 'Doom collared the Golem King, first guardian of the Aegis. His henge is in the mountains.', title: 'Find a stone henge', hint: 'Rings of standing stones sit up in the mountains and snowy woods.', where: 'henge',
    guide: 'A ring of tall standing stones on a mountain top or in the snowy taiga, with an altar in the middle and a treasure chest. The Golem King sleeps beneath it.' },
  { id: 'golem', ch: 3, story: 'Break Doom\'s hold on the Golem King. His Heart is one of the keys to Doom\'s Domain.', title: 'Beat the Golem King', hint: 'Use the altar in the middle of the henge (Place mode / right-click) to wake him.', where: 'henge', boss: 'golem',
    guide: 'A giant of living rock. He slams the ground, throws boulders and charges through walls. Keep moving and hit him when he is recovering. Drops the Golem Heart.' },
  { id: 'hive', ch: 4, story: 'The second guardian, the Hive Queen, is trapped in a jungle temple, mad with Doom\'s poison.', title: 'Find a jungle hive', hint: 'A web-choked temple deep in the jungle.', where: 'hive',
    guide: 'A dark, web-covered temple deep in the jungle, full of cobwebs and treasure. The Hive Queen nests inside it.' },
  { id: 'queen', ch: 4, story: 'Free the Queen. Her Fang is the second key to Doom\'s Domain.', title: 'Beat the Hive Queen', hint: 'Wake her altar inside the hive. Watch out for webs!', where: 'hive', boss: 'queen',
    guide: 'A huge spider queen. She spits webs, pounces and calls a brood of spiderlings. Drops the Queen\'s Fang.' },
  { id: 'rally', ch: 5, story: 'Both guardians are free and Doom is furious. Warn the village before his Doombots come.', title: 'Warn the village', hint: 'Head back to a village and warn everyone.', where: 'village',
    guide: 'With both guardians free, Doom stops hiding. Go back to any village to warn the villagers: they have more missions for you, and they know where the shards of the Aegis fell.' },
  { id: 'shards', ch: 5, story: 'The shattered Aegis fell as Doom Shards into old ruins. Doom\'s throne only opens to its own shards.', title: 'Recover 3 Doom Shards', hint: 'Loot treasure chests in ruined towers, desert temples, dungeons and libraries.', where: 'ruin',
    guide: 'Doom Shards are the broken pieces of the Aegis. They sit in treasure chests in ruined towers, desert temples, buried dungeons, hidden libraries, henges and hives. In Survival you need 3. In Creative, reaching a ruin is enough.' },
  { id: 'citadel', ch: 6, story: 'Shards, Heart and Fang: you hold every key. Follow the green beam to Doom\'s fortress.', title: 'Find Doom\'s Citadel', hint: 'Follow the green beam of light in the sky.', where: 'citadel',
    guide: 'The huge dark fortress of doom steel lit by green lights, about 620 blocks from spawn, under a green beam you can see from far away. It is DOOM\'s home and the final boss fight.' },
  { id: 'doom', ch: 6, story: 'Tear open a rift to his Domain and end Doom\'s reign.', title: 'Beat DOOM', hint: 'Use his throne with 3 Doom Shards, the Golem Heart and the Queen\'s Fang to tear open a rift to his Domain, then beat him there.', where: 'citadel', boss: 'doom',
    guide: 'The final boss. Using his throne opens a rift to Doom\'s Domain, floating islands over a void. In Survival the rift needs 3 Doom Shards from treasure chests plus the Golem Heart and the Queen\'s Fang. In the arena six pylons shield and heal him, so break their floating crystals first. He has homing bolts, orb bursts, a sweeping beam, a vortex, Doombots, teleports, green lightning and meteors, and he gets angrier as he weakens. Drops Doom\'s Mask, and a portal home opens.' },
  { id: 'moon', ch: 7, story: 'The Aegis is whole again and the sky is open. Zorp says the view from Lumen is unreal.', title: 'Fly to Lumen', hint: 'Get Rocket Fuel from Zorp, hold it, jump and hold jump. Go straight up!', where: 'crash',
    guide: 'Space is above the clouds. Hold Rocket Fuel (Zorp gives you some) and hold jump, or fly with a flying hero, and keep going up. In space, aim for Lumen, the gray moon, and fly into it to land.' },
];
export const CHAPTERS = { 1: 'A World in Blocks', 2: 'The Fallen Star', 3: 'The Stone King', 4: 'Web of the Queen', 5: 'Gathering Storm', 6: "Doom's Citadel", 7: 'Epilogue: Open Skies' };
const NEW_STEPS = ['zorp', 'rally', 'shards']; // added later: old saves that are past them get them ticked
const RUINS = ['tower', 'temple', 'dungeon', 'library'];
const PLACE_R = { village: 0, crash: 0, henge: 14, hive: 14, citadel: 42, ruin: 0 };

export class Journey {
  constructor(ctx) {
    this.ctx = ctx; this.done = new Set(); this.t = 0; this.found = {}; this.searchT = 0; this.hidden = localStorage.getItem('bh_journey_hide') === '1';
    this.el = document.createElement('div'); this.el.id = 'journey';
    this.el.innerHTML = '<div class="jhead">JOURNEY <span class="jn"></span> <span class="jkey">J</span></div><div class="jch"></div><div class="jtitle"></div><div class="jwhy"></div><div class="jhint"></div><div class="jside"></div><div class="jnav"><div class="jarrow">▲</div><div class="jdist"></div></div>';
    const style = document.createElement('style');
    style.textContent = `#journey { position: fixed; top: 10px; right: 10px; width: 250px; z-index: 6; pointer-events: none; background: rgba(0,0,0,0.42); border: 2px solid #000; box-shadow: inset 0 0 0 1px rgba(255,224,102,0.35); padding: 6px 9px 7px; color: #fff; text-shadow: 2px 2px 0 #222; font-size: 13px; }
      #journey.hidden { display: none; } #journey.min .jhint, #journey.min .jnav { display: none; }
      #journey .jhead { color: #ffe066; font-size: 12px; letter-spacing: 1px; } #journey .jn { color: #cdd; } #journey .jkey { float: right; color: #889; font-size: 11px; }
      #journey .jtitle { font-size: 16px; margin: 2px 0; } #journey .jch { color: #9fd8ff; font-size: 11px; letter-spacing: 0.5px; } #journey .jwhy { color: #ffe9a8; font-size: 11px; font-style: italic; line-height: 1.25; margin-bottom: 3px; }
      #journey .jside { color: #b9f58a; font-size: 11px; margin-top: 4px; } #journey .jside:empty { display: none; } #journey.min .jwhy, #journey.min .jside { display: none; } #journey .jhint { color: #cdd; font-size: 12px; line-height: 1.3; }
      #journey .jnav { display: flex; align-items: center; gap: 10px; margin-top: 5px; } #journey .jnav.off { display: none; }
      #journey .jarrow { width: 30px; height: 30px; border-radius: 50%; background: rgba(255,224,102,0.18); border: 2px solid #ffe066; color: #ffe066; font-size: 17px; line-height: 27px; text-align: center; transition: transform 0.08s linear; }
      #journey .jdist { font-size: 15px; } #journey .jdist small { color: #aab; font-size: 11px; display: block; }
      #journey.flash { animation: jflash 1.2s ease; } @keyframes jflash { 0%,60% { box-shadow: inset 0 0 0 2px #ffe066, 0 0 18px #ffe066; } }`;
    document.head.appendChild(style);
    (document.getElementById('hud') || document.body).appendChild(this.el);
    this.$ = k => this.el.querySelector(k);
    // Gold beam over the current destination.
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 220, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd34a, transparent: true, opacity: 0.2, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.beam.visible = false; ctx.scene.add(this.beam);
    addEventListener('keydown', e => {
      if (e.code !== 'KeyJ' || e.repeat || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || '') || !ctx.playing()) return;
      this.hidden = !this.hidden; localStorage.setItem('bh_journey_hide', this.hidden ? '1' : '0'); this.key = '';
    });
  }
  toJSON() { return [...this.done]; }
  load(arr) {
    this.done = new Set(Array.isArray(arr) ? arr : []); this.found = {}; this.key = ''; this.searchT = 0;
    for (const id of NEW_STEPS) { const i = STEPS.findIndex(s => s.id === id); if (STEPS.slice(i + 1).some(s => this.done.has(s.id))) this.done.add(id); }
  }
  get current() { return STEPS.find(s => !this.done.has(s.id)) || null; }
  complete(id) {
    if (this.done.has(id)) return;
    this.done.add(id);
    const s = STEPS.find(q => q.id === id), next = this.current;
    this.ctx.toast(next ? `Journey: ${s.title} ✓   Next: ${next.title}` : 'Journey complete! You have seen it all. ★');
    this.ctx.sound(true); this.el.classList.remove('flash'); void this.el.offsetWidth; this.el.classList.add('flash');
    this.found = {}; this.key = ''; this.ctx.save && this.ctx.save();
    if (this.ctx.stepDone) this.ctx.stepDone(s, next); // Rick and Morty hear about it
    if (this.story) this.story.stepDone(s, next);
  }
  bossDown(type) {
    const s = STEPS.find(q => q.boss === type); if (!s) return;
    const i = STEPS.indexOf(s);
    for (const q of STEPS.slice(0, i)) if (!q.boss || q.where === s.where) this.done.add(q.id); // beat it, so you obviously got there
    this.complete(s.id);
    if (this.story) this.story.bossDown(type);
  }

  // Nearest structure of a kind, searching region by region outward (cached by the world).
  nearest(kind, x, z, maxR = 9, world = this.ctx.world()) {
    if (!world) return null;
    if (kind === 'citadel') { const d = doomPos(world.seed); return { x: d.x, z: d.z }; }
    if (kind === 'crash') { const a = this.ctx.alienPos(); return a ? { x: a.x, z: a.z } : null; }
    if (kind === 'ruin') { let b = null, bd = 1e9; for (const k of RUINS) { const t = this.nearest(k, x, z, maxR, world); if (t) { const d = Math.hypot(t.x - x, t.z - z); if (d < bd) { bd = d; b = t; } } } return b; }
    const rx0 = Math.floor(x / REGION), rz0 = Math.floor(z / REGION);
    let best = null, bd = 1e9;
    for (let r = 0; r <= maxR; r++) {
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const st = regionStructure(world, rx0 + dx, rz0 + dz);
        if (!st || st.type !== kind) continue;
        const d = Math.hypot(st.x - x, st.z - z); if (d < bd) { bd = d; best = st; }
      }
      if (best && bd < (r - 1) * REGION) break; // nothing in a further ring can be closer
    }
    return best ? { x: best.x, z: best.z } : null;
  }

  update(dt) {
    const ctx = this.ctx;
    if (this.story) this.story.update(dt);
    this.el.classList.toggle('hidden', this.hidden || !ctx.playing());
    if (!ctx.playing()) { this.beam.visible = false; return; }
    const dim = ctx.dim(), p = ctx.pos();
    // Things that count wherever you are.
    if (dim === 'moon') this.complete('moon');
    if (ctx.talkedToVillager()) this.complete('talk');
    this.t -= dt;
    const cur = this.current;
    if (this.t <= 0) {
      this.t = 0.5;
      if (cur && dim === 'earth') {
        this.searchT -= 0.5;
        if (!this.found[cur.where] || this.searchT <= 0) { this.found[cur.where] = this.nearest(cur.where, p.x, p.z) || 'none'; this.searchT = 6; }
        // For the talk step, aim at the nearest actual villager, not the village square.
        if (cur.id === 'talk' && ctx.villagers) {
          let best = null, bd = 1e9;
          for (const v of ctx.villagers()) { const d = Math.hypot(v.pos.x - p.x, v.pos.z - p.z); if (d < bd) { bd = d; best = v; } }
          if (best) { this.found.village = { x: Math.floor(best.pos.x), z: Math.floor(best.pos.z), npc: best }; this.searchT = 6; }
        }
        const w = ctx.world(), tg = this.found[cur.where];
        if (cur.id === 'village' && inVillage(w, Math.floor(p.x), Math.floor(p.z))) this.complete('village');
        else if (cur.id === 'crash' && nearCrash(w, p.x, p.z)) this.complete('crash');
        else if (cur.id === 'rally' && inVillage(w, Math.floor(p.x), Math.floor(p.z))) this.complete('rally');
        else if (this.story && this.story.check(cur, tg, p)) this.complete(cur.id);
        else if (!cur.boss && cur.id !== 'talk' && cur.id !== 'moon' && tg && tg !== 'none' && PLACE_R[cur.where] && Math.hypot(tg.x - p.x, tg.z - p.z) < PLACE_R[cur.where]) this.complete(cur.id);
      }
    }
    this.render(cur, dim, p);
  }

  render(cur, dim, p) {
    const n = this.done.size;
    const tg = cur && dim === 'earth' ? this.found[cur.where] : null;
    const has = tg && tg !== 'none';
    let rel = 0, dist = 0;
    if (has) {
      const dx = tg.x + 0.5 - p.x, dz = tg.z + 0.5 - p.z; dist = Math.hypot(dx, dz);
      const look = this.ctx.look();
      // three.js is right-handed: looking down +Z, +X is on your LEFT, so screen rotation is the negative angle.
      rel = Math.atan2(dx, dz) - Math.atan2(look.x, look.z);
      rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      this.beam.position.set(tg.x + 0.5, 120, tg.z + 0.5);
      if (tg.npc) { tg.x = Math.floor(tg.npc.pos.x); tg.z = Math.floor(tg.npc.pos.z); } // follow them as they walk
      this.beam.visible = cur.where !== 'citadel' && dist > (tg.npc ? 2.5 : 12) && dist < 700; // the citadel has its own green beam
      this.beam.material.opacity = 0.14 + 0.06 * Math.sin(performance.now() / 500);
    } else this.beam.visible = false;
    const hint = !cur ? 'You did it all. The world is yours: build, explore, and go find more secrets.'
      : dim !== 'earth' && cur.id !== 'moon' && !(dim === 'domain' && cur.id === 'doom') ? 'Head back to Earth to continue.'
      : tg === 'none' ? 'None found nearby yet. Explore further: ' + cur.hint
      : tg && tg.npc ? `The gold beam is on ${this.ctx.npcName ? this.ctx.npcName(tg.npc) : 'a villager'}. Walk up and click them to chat!`
      : cur.id === 'talk' ? 'Villagers live by their front doors around the village. Look between the houses.'
      : this.story ? this.story.hint(cur) : cur.hint;
    const side = this.story ? this.story.sideLine() : '';
    const key = [this.hidden, cur && cur.id, n, hint, side].join('|');
    if (tg && tg.npc) this.beam.position.y = tg.npc.pos.y + 110; // the beam's foot rests on their head
    if (key !== this.key) {
      this.key = key;
      this.$('.jn').textContent = cur ? `${STEPS.indexOf(cur) + 1}/${STEPS.length}` : `${STEPS.length}/${STEPS.length}`;
      this.$('.jtitle').textContent = cur ? cur.title : 'Journey complete ★';
      this.$('.jhint').textContent = hint;
      this.$('.jch').textContent = cur && cur.ch ? `Chapter ${cur.ch < 7 ? cur.ch + ' · ' : ''}${CHAPTERS[cur.ch]}` : '';
      this.$('.jwhy').textContent = cur && cur.story ? cur.story : '';
      this.$('.jside').textContent = side;
    }
    this.$('.jnav').classList.toggle('off', !has);
    if (has) {
      this.$('.jarrow').style.transform = `rotate(${(-rel).toFixed(3)}rad)`;
      const dir = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((Math.atan2(tg.x - p.x, -(tg.z - p.z)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
      const txt = `${Math.round(dist)} m<small>${tg.x}, ${tg.z} · ${dir}</small>`;
      if (txt !== this.distTxt) { this.distTxt = txt; this.$('.jdist').innerHTML = txt; }
    }
  }

  // Guide tab: the steps, with ticks, and what each place is.
  guideHTML() {
    return '<p>Not sure what to do or where to go? Follow the <b>Journey</b> card in the top-right corner: the arrow points to your next goal (straight up means straight ahead) and shows how far it is, and a <b>gold beam of light</b> marks the spot. Each step ticks off by itself when you get there or do it. Press <b>J</b> to hide or show the card.</p>' +
      '<p><b>The story:</b> Doctor Doom stole Rick\'s portal tech, rifted into Blockhaven and shattered the Aegis, the ancient ward over the world. He collared its two guardians, the Golem King and the Hive Queen, and shot down Zorp\'s saucer on the way. Free the guardians, gather the shards of the Aegis, storm his Citadel and beat him in his own Domain. Rick, Morty and Zorp help you along the way. Big moments play a cutscene: press <b>Esc</b> to skip one.</p>' +
      STEPS.map((s, i) => `${s.ch && (i === 0 || STEPS[i - 1].ch !== s.ch) ? `<h3 style="color:#9fd8ff">Chapter ${s.ch < 7 ? s.ch + ': ' : ''}${CHAPTERS[s.ch]}</h3>` : ''}<h3>${this.done.has(s.id) ? '✓' : (i + 1) + '.'} ${s.title}</h3><p>${s.story ? `<i>${s.story}</i> ` : ''}${s.guide}</p>`).join('') +
      (this.story ? this.story.guideHTML() : '') +
      '<h3>Other places to find</h3><p><b>Ruined towers</b>, <b>desert temples</b> (sandstone pyramids in the desert), <b>buried dungeons</b>, and <b>hidden libraries</b> (a lantern on a carved block marks one: dig) all hide treasure chests, and treasure chests hold the <b>Doom Shards</b> you need for DOOM.</p>';
  }
}
