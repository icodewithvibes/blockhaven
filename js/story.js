// The story of Blockhaven: cutscenes at the big moments, Doom's taunts, mission rewards and side missions.
// Doctor Doom stole Rick's portal tech, rifted into Blockhaven and shattered the Aegis (the ward over the world),
// collared its two guardians (the Golem King and the Hive Queen) and shot down Zorp's saucer. The Journey (journey.js)
// is the main story; this adds the drama around it. Each cutscene plays once per save (flags live in the save).
import * as THREE from '../vendor/three.module.min.js';
import { sfx } from './audio.js';
// Each speaker's babble voice: base pitch and formant shift.
const VOICE = { DOOM: [78, 0.7], ZORP: [470, 1.4], RICK: [135, 1], MORTY: [280, 1.1] };
import { STEPS, CHAPTERS } from './journey.js';
import { IT, nameOf } from './items.js';
import { B } from './blocks.js';
import { inVillage, doomPos } from './structures.js';
import { nearCrash } from './space.js';

const SHARD = 110;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pick = a => a[Math.floor(Math.random() * a.length)];
const WHO = { DOOM: '#7dff4a', RICK: '#7fd4ff', MORTY: '#ffe066', ZORP: '#c69bff', 'GOLEM KING': '#d8c8a8', 'HIVE QUEEN': '#ff8ac0', '': '#ffffff' };

// Doom chimes in after each step (when no cutscene covers it).
const TAUNTS = {
  village: 'DOOM: A village? How quaint. I will make it a parking lot for my Doombots.',
  crash: 'DOOM: The little green one survived my beam? A clerical error. It will be corrected.',
  zorp: 'DOOM: Listen to the space hippie all you like. Nobody escapes DOOM.',
  henge: 'DOOM: You hear that rumbling? That is my Golem, and he is hungry.',
  hive: 'DOOM: Mind the webs. My Queen hates visitors almost as much as I do.',
  rally: 'DOOM: Warn them, then. Fear is the first thing DOOM takes.',
  shards: 'DOOM: Those shards are MINE. Bring them to my throne... if you can.',
  moon: 'DOOM (faint, from the void): ...this... is not... the end...',
};
// Rewards for each main mission, handed over on the "Mission complete" banner.
const REWARDS = {
  village: [[IT.BREAD, 3]], talk: [[IT.APPLE, 4]], crash: [[IT.IRON_INGOT, 2]], zorp: [[IT.ROCKET_FUEL, 1], [IT.IRON_INGOT, 3]],
  henge: [[IT.GOLD_INGOT, 2]], golem: [[IT.GOLDEN_APPLE, 1], [IT.DIAMOND, 2]], hive: [[IT.COOKED_MEAT, 4]], queen: [[IT.GOLDEN_APPLE, 2], [IT.DIAMOND, 2]],
  rally: [[IT.IRON_INGOT, 6], [IT.BREAD, 6]], shards: [[IT.DIAMOND, 3]], citadel: [[IT.GOLDEN_APPLE, 2]], doom: [[IT.DIAMOND, 10], [IT.GOLDEN_APPLE, 4]], moon: [[IT.STAR_CHART, 1], [IT.MOON_CHEESE, 4]],
};
const LOGS = [B.LOG, B.BIRCH_LOG, B.SPRUCE_LOG, B.JUNGLE_LOG, B.ACACIA_LOG];
const COOKED = [IT.COOKED_MEAT, IT.COOKED_CHICKEN, IT.COOKED_PORK, IT.YAK_STEAK, IT.COOKED_MUTTON, IT.COOKED_RABBIT, IT.COOKED_VENISON, IT.COOKED_CAMEL, IT.COOKED_FISH];
// Side missions: multi-part, with objectives the HUD tracks. Villagers offer them ("Any missions for a hero?");
// Zorp's comes by itself once you've talked to him. `after` = the Journey step that unlocks it.
export const SIDE = [
  { id: 'watch', title: 'Night Watch', after: 'talk', why: 'Shades have crept closer every night since Doom\'s beam lit the sky. Thin them out and the village sleeps easy.',
    parts: [{ do: 'Defeat night creatures', kill: ['shade', 'thornback'], n: 4 }, { do: 'Report back to a village', at: 'village' }], reward: [[IT.GOLDEN_APPLE, 1], [IT.IRON_INGOT, 4]] },
  { id: 'tower', title: 'Raise the Watchtower', after: 'talk', why: 'We want a watchtower to see Doom\'s bots coming. We just need the wood.',
    parts: [{ do: 'Gather logs (any wood)', items: LOGS, n: 16 }, { do: 'Bring the logs to a village', at: 'village', take: true }], reward: [[IT.BREAD, 6], [IT.GOLD_INGOT, 2]] },
  { id: 'jammer', title: 'Zorp\'s Signal Jammer', after: 'zorp', auto: true, giver: 'Zorp', why: 'doom tracks you with that beam, demon. help me build a jammer and he goes blind.',
    parts: [{ do: 'Find Iron Ingots', items: [IT.IRON_INGOT], n: 3 }, { do: 'Find Glass', items: [B.GLASS], n: 4 }, { do: 'Bring it all to Zorp at the crash site', at: 'crash', take: true }], reward: [[IT.ROCKET_FUEL, 3], [IT.STAR_CHART, 1]] },
  { id: 'scout', title: 'Scout the Ruins', after: 'golem', why: 'Pieces of the Aegis fell into the old ruins. Scout them so we know where to dig.',
    parts: [{ do: 'Visit a ruined tower', at: 'tower' }, { do: 'Visit a desert temple', at: 'temple' }, { do: 'Report back to a village', at: 'village' }], reward: [[IT.DIAMOND, 3], [SHARD, 1]] },
  { id: 'feast', title: 'Feast for the Brave', after: 'golem', why: 'A guardian is free! That calls for a feast. Cook us something and we\'ll share the spoils.',
    parts: [{ do: 'Cook meat (any kind)', items: COOKED, n: 4 }, { do: 'Bring the food to a village', at: 'village', take: true }], reward: [[IT.GOLDEN_APPLE, 2], [IT.GOLD_INGOT, 3]] },
  { id: 'silk', title: 'Silk for the Banners', after: 'queen', why: 'We\'re sewing banners for the fight against Doom. Spider Silk is the only thread strong enough.',
    parts: [{ do: 'Collect Spider Silk', items: [IT.STRING], n: 6 }, { do: 'Bring it to a village', at: 'village', take: true }], reward: [[IT.DIAMOND, 2], [IT.GOLDEN_APPLE, 1]] },
  { id: 'doombots', title: 'Doombot Patrol', after: 'rally', why: 'Doom\'s creatures have been testing our walls every night since you freed the Queen. Push them back.',
    parts: [{ do: 'Defeat night creatures', kill: ['shade', 'thornback'], n: 8 }, { do: 'Report back to a village', at: 'village' }], reward: [[IT.DIAMOND, 4], [SHARD, 1]] },
];

export class Story {
  constructor(ctx) {
    this.ctx = ctx; this.t = 0; this.queue = []; this.wait = 0; this.domainT = 0; this.holo = null; this.offerI = 0;
    ctx.journey.story = this; ctx.talk.story = this;
    const el = this.banner = document.createElement('div'); el.id = 'mission';
    el.innerHTML = '<div class="mTop"></div><div class="mName"></div><div class="mRew"></div>';
    document.body.appendChild(el);
    const st = document.createElement('style');
    st.textContent = `#mission { position: fixed; left: 50%; top: 20vh; transform: translateX(-50%) scale(0.8); z-index: 35; pointer-events: none; text-align: center; opacity: 0; transition: opacity 0.35s, transform 0.35s; }
#mission.show { opacity: 1; transform: translateX(-50%) scale(1); }
#mission .mTop { font: 900 clamp(26px, 5vw, 54px)/1 system-ui, sans-serif; letter-spacing: 0.08em; color: #ffd84a; text-shadow: 0 4px 0 #7a4a00, 0 0 26px rgba(255,200,40,0.8); }
#mission .mName { margin-top: 6px; font: 700 clamp(15px, 2.2vw, 24px)/1.2 system-ui, sans-serif; color: #fff; text-shadow: 0 2px 0 #000; }
#mission .mRew { margin-top: 6px; font: 600 clamp(12px, 1.6vw, 16px)/1.3 system-ui, sans-serif; color: #b9f58a; text-shadow: 0 2px 0 #000; }`;
    document.head.appendChild(st);
  }
  flags() { return this.ctx.flags(); }
  seen(id) { return !!this.flags()['cine_' + id]; }
  get quests() { return this.ctx.talk.state.quests; }

  // ---------- events from the Journey ----------
  stepDone(s, next) {
    const rw = REWARDS[s.id] || []; for (const [id, n] of rw) this.ctx.give(id, n);
    this.showBanner('MISSION COMPLETE', s.title, rw);
    const scene = { talk: 'villager', crash: 'zorp', zorp: null, rally: 'rally' }[s.id];
    if (scene && !this.seen(scene)) this.queue.push({ id: scene, at: performance.now() + 1500 });
    else if (TAUNTS[s.id]) setTimeout(() => this.ctx.chat(TAUNTS[s.id]), 2600);
    if (s.id === 'zorp') this.offer(SIDE.find(q => q.id === 'jammer'), 'Zorp');
    if (s.id === 'shards' && !this.seen('reveal')) this.queue.push({ id: 'reveal', at: performance.now() + 2500 });
    if (next && next.ch && s.ch && next.ch !== s.ch && !['golem', 'queen', 'doom', 'talk'].includes(s.id)) setTimeout(() => this.ctx.toast(`Chapter ${next.ch < 7 ? next.ch + ': ' : ''}${CHAPTERS[next.ch]}`), 3800);
  }
  bossDown(type) {
    const id = { golem: 'golem_post', queen: 'queen_post', doom: 'victory' }[type];
    if (id && !this.seen(id)) this.queue.push({ id, at: performance.now() + (type === 'doom' ? 4500 : 3000) });
  }
  // Steps the Journey can't tick by itself.
  check(cur, tg, p) {
    if (cur.id === 'zorp') return !!this.flags().zorpMet;
    if (cur.id === 'shards') {
      if (this.ctx.survival()) return this.ctx.count(SHARD) >= 3;
      return tg && tg !== 'none' && Math.hypot(tg.x - p.x, tg.z - p.z) < 16;
    }
    return false;
  }
  hint(cur) {
    if (cur.id === 'shards' && this.ctx.survival()) return `Doom Shards: ${Math.min(3, this.ctx.count(SHARD))}/3. ${cur.hint}`;
    if (cur.id === 'doom' && this.ctx.survival()) {
      const has = [[SHARD, 3, 'Shards'], [111, 1, 'Heart'], [112, 1, 'Fang']].map(([id, n, k]) => `${k} ${Math.min(n, this.ctx.count(id))}/${n}`).join(' · ');
      return `${has}. Use Doom's throne to open the rift.`;
    }
    return cur.hint;
  }
  sideLine() {
    const act = Object.values(this.quests).filter(q => q.side && q.state === 'active').length, av = this.available().length;
    return [act ? `${act} side mission${act > 1 ? 's' : ''} active` : '', av ? `★ ${av} new mission${av > 1 ? 's' : ''}: ask a villager` : ''].filter(Boolean).join(' · ');
  }

  // ---------- side missions ----------
  available() { const J = this.ctx.journey; return SIDE.filter(q => !q.auto && J.done.has(q.after) && !this.quests['side:' + q.id]); }
  offer(def, giver) {
    if (!def || this.quests['side:' + def.id]) return;
    this.quests['side:' + def.id] = { state: 'active', side: true, story: true, sid: def.id, title: def.title, giver, desc: def.parts[0].do, k: 0, seen: {} };
    this.ctx.toast(`New side mission from ${giver}: ${def.title}`); this.ctx.questSound();
  }
  onKill(type) {
    for (const q of Object.values(this.quests)) {
      if (!q.side || q.state !== 'active') continue; const d = SIDE.find(s => s.id === q.sid); if (!d) continue;
      const p = d.parts.find(p => p.kill); if (p && p.kill.includes(type) && (q.k || 0) < p.n) { q.k = (q.k || 0) + 1; if (q.k === p.n) this.ctx.toast(`${q.title}: ${p.do} ✓`); }
    }
  }
  itemCount(ids) { return ids.reduce((a, id) => a + this.ctx.count(id), 0); }
  takeItems(ids, n) { for (const id of ids) { if (n <= 0) break; const k = Math.min(n, this.ctx.count(id)); if (k) { this.ctx.take(id, k); n -= k; } } }
  atPlace(kind, p) {
    const w = this.ctx.world(); if (!w || this.ctx.dim() !== 'earth') return false;
    if (kind === 'village') return inVillage(w, Math.floor(p.x), Math.floor(p.z));
    if (kind === 'crash') return nearCrash(w, p.x, p.z);
    const t = this.target(kind, p); return t && Math.hypot(t.x - p.x, t.z - p.z) < 16;
  }
  target(kind, p) {
    this.tcache = this.tcache || {}; const c = this.tcache[kind], now = performance.now();
    if (c && now - c.t < 6000) return c.v;
    const v = this.ctx.journey.nearest(kind, p.x, p.z); this.tcache[kind] = { t: now, v }; return v;
  }
  tickSide() {
    const p = this.ctx.pos(); if (!p) return;
    for (const q of Object.values(this.quests)) {
      if (!q.side || q.state !== 'active') continue; const d = SIDE.find(s => s.id === q.sid); if (!d) continue;
      let i = 0, prog = '';
      for (; i < d.parts.length; i++) {
        const pt = d.parts[i];
        if (pt.kill) { if ((q.k || 0) >= pt.n) continue; prog = `${q.k || 0}/${pt.n}`; break; }
        if (pt.items) { const h = this.itemCount(pt.items); if (h >= pt.n) continue; prog = `${h}/${pt.n}`; break; }
        if (pt.at) {
          if (q.seen[i]) continue;
          if (this.atPlace(pt.at, p)) {
            if (i < d.parts.length - 1) { q.seen[i] = 1; this.ctx.toast(`${q.title}: ${pt.do} ✓`); this.ctx.sound(); continue; }
            for (const o of d.parts) if (o.items && pt.take) this.takeItems(o.items, o.n);
            this.finishSide(q, d); break;
          }
          const t = pt.at === 'village' || pt.at === 'crash' ? (pt.at === 'crash' ? this.ctx.alienPos() : this.target('village', p)) : this.target(pt.at, p);
          if (t && this.ctx.dim() === 'earth') { const dir = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((Math.atan2(t.x - p.x, -(t.z - p.z)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8]; prog = `${Math.round(Math.hypot(t.x - p.x, t.z - p.z))} m ${dir}`; }
          break;
        }
      }
      if (q.state !== 'active') continue;
      const pt = d.parts[Math.min(i, d.parts.length - 1)];
      q.desc = `(${Math.min(i + 1, d.parts.length)}/${d.parts.length}) ${pt.do}${prog ? ': ' + prog : ''}`;
    }
  }
  finishSide(q, d) {
    q.state = 'done'; q.desc = 'Complete';
    for (const [id, n] of d.reward) this.ctx.give(id, n);
    this.showBanner('SIDE MISSION COMPLETE', d.title, d.reward); this.ctx.questSound(true); this.ctx.save();
  }
  // The villager's chat menu gets "Any missions for a hero?" (talk.js).
  hubOpts(T) {
    const list = this.available(); if (!list.length) return [];
    return [{ label: `Any missions for a hero? (${list.length})`, go: () => this.missionNode(T, list) }];
  }
  missionNode(T, list) {
    const d = list[this.offerI++ % list.length], name = T.pr ? T.pr.name : 'Villager';
    const back = { label: 'Back', go: () => T.villagerHub('Anything else?') };
    const steps = d.parts.map((p, i) => `${i + 1}. ${p.do}${p.n ? ` (${p.n})` : ''}`).join('  ');
    return { text: `${d.why} — "${d.title}": ${steps}. Reward: ${d.reward.map(([id, n]) => `${n} ${nameOf(id)}`).join(', ')}.`, opts: [
      { label: 'I\'m on it!', go: () => { this.offer(d, name); return { text: pick(['You\'re a real hero. Good luck out there!', 'Thank you! Doom won\'t know what hit him.', 'I knew you\'d say yes!']), opts: [back] }; } },
      ...(list.length > 1 ? [{ label: 'Got anything else?', go: () => this.missionNode(T, list) }] : []),
      back,
    ] };
  }
  guideHTML() {
    return '<h3>Side missions</h3><p>Villagers have side missions once the story gets going: ask them <b>"Any missions for a hero?"</b>. Zorp has one too. Side missions have several parts, and the Quests list on the left shows each part with your progress and how far away the next place is. Finish them for big rewards.</p>' +
      SIDE.map(d => { const q = this.quests['side:' + d.id]; return `<p>${q && q.state === 'done' ? '✓' : q ? '▸' : '•'} <b>${d.title}</b> (after "${(STEPS.find(s => s.id === d.after) || {}).title}"): ${d.parts.map(p => p.do).join(' → ')}.</p>`; }).join('');
  }

  // ---------- banner ----------
  showBanner(top, name, rw) {
    const el = this.banner; el.querySelector('.mTop').textContent = top; el.querySelector('.mName').textContent = name;
    el.querySelector('.mRew').textContent = rw && rw.length ? 'Reward: ' + rw.map(([id, n]) => `${n} × ${nameOf(id)}`).join(', ') : '';
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this.bT); this.bT = setTimeout(() => el.classList.remove('show'), 3400);
  }

  // ---------- triggers ----------
  update(dt) {
    const c = this.ctx; if (!c.playing()) { this.wait = 0; return; }
    if ((this.t -= dt) > 0) return; this.t = 0.5;
    this.tickSide();
    if (c.cutscene.active || c.busy()) return;
    this.wait += 0.5;
    const dim = c.dim(), p = c.pos(), J = c.journey, cur = J.current;
    // the intro: a brand-new world, once the ground is there
    if (dim === 'earth' && J.done.size === 0 && !this.seen('intro') && this.wait > 2.5) return this.play('intro');
    // queued scenes (after a boss, a villager, Zorp...)
    const now = performance.now(), qi = this.queue.findIndex(q => q.at <= now);
    if (qi >= 0) { const q = this.queue.splice(qi, 1)[0]; if (!this.seen(q.id)) return this.play(q.id); }
    if (dim === 'domain') { if ((this.domainT += 0.5) > 2 && !this.seen('domain') && !c.bossUp('doom')) return this.play('domain'); } else this.domainT = 0;
    if (dim !== 'earth' || !cur) return;
    // before each boss: walking up to its altar
    if ((cur.id === 'golem' || cur.id === 'queen') && !this.seen(cur.id + '_pre') && !c.bossUp(cur.id)) {
      const t = J.found[cur.where]; if (t && t !== 'none' && Math.hypot(t.x - p.x, t.z - p.z) < 24) return this.play(cur.id + '_pre');
    }
    if ((cur.id === 'citadel' || cur.id === 'doom') && !this.seen('citadel')) { const d = doomPos(c.seed()); if (Math.hypot(d.x - p.x, d.z - p.z) < 120) return this.play('citadel'); }
  }
  play(id) {
    const fn = this['cs_' + id]; if (!fn) return;
    this.flags()['cine_' + id] = 1; this.ctx.save();
    const c = this.ctx;
    if (id !== 'intro') { // only the opening (where Rick and Morty show up) is a cutscene; missions just carry on
      const tell = TELL[id]; if (tell) c.hear(tell);
      if (id === 'victory') setTimeout(() => this.showBanner('THE END?', 'Blockhaven is free. One last trip: fly to Lumen.', []), 800);
      return;
    }
    c.cutscene.run(cs => fn.call(this, cs), {
      begin: () => c.hold(true),
      cleanup: () => this.dropHolo(),
      end: () => { c.hold(false); const tell = TELL[id]; if (tell) c.hear(tell); if (id === 'victory') setTimeout(() => this.showBanner('THE END?', 'Blockhaven is free. One last trip: fly to Lumen.', []), 800); },
    });
  }

  // ---------- cutscene helpers ----------
  async say(cs, who, text, m, pose) {
    cs.line(who, text, WHO[who] || '#ffd9a0');
    if (m) { this.ctx.bubble(m, text); if (pose) m.react = { kind: pose, t: 0, dur: 1.8 }; }
    const vo = VOICE[String(who).toUpperCase()] || [165 + (String(who).length % 5) * 18, 1]; sfx('babble', { f: vo[0], fk: vo[1], n: 3 + Math.min(4, Math.floor(text.length / 25)), at: m && m.pos, gap: 0.1 });
    await cs.hold(1.7 + text.length * 0.045);
  }
  me() { return this.ctx.player(); }
  fwd() { const y = this.me().yaw; return V(-Math.sin(y), 0, -Math.cos(y)); }
  orbit(cs, c, r, h, a0, a1, dur) {
    const t0 = performance.now();
    return cs.move(() => { const a = a0 + (a1 - a0) * Math.min(1, (performance.now() - t0) / (dur * 1000)); return V(c.x + Math.sin(a) * r, c.y + h, c.z + Math.cos(a) * r); }, c.clone ? c.clone() : V(c.x, c.y, c.z), dur);
  }
  async home(cs) { const e = this.ctx.eye(); await cs.move(e, e.clone().add(this.ctx.lookDir()), 0.9); }
  async chapter(cs, n, sub) { cs.title(n < 7 ? `CHAPTER ${n}` : 'EPILOGUE', `${CHAPTERS[n].replace('Epilogue: ', '')}${sub ? ' — ' + sub : ''}`); sfx('chapter'); await cs.hold(2.6); cs.title(null); }
  // Doom as a giant flickering green hologram (he never shows up in person until the Domain).
  showHolo(pos, scale = 3) {
    this.dropHolo();
    const g = new THREE.Group(), mat = c => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const box = (w, h, d, x, y, z, c = 0x4cff3a) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); g.add(m); return m; };
    box(0.5, 1.4, 0.5, -0.3, 0.7, 0); box(0.5, 1.4, 0.5, 0.3, 0.7, 0);            // legs
    box(1.2, 1.5, 0.7, 0, 2.15, 0); box(0.42, 1.4, 0.42, -0.85, 2.2, 0); box(0.42, 1.4, 0.42, 0.85, 2.2, 0); // body, arms
    box(1.5, 2.6, 0.12, 0, 1.7, 0.42, 0x1f8a18);                                   // cape
    box(0.95, 0.95, 0.95, 0, 3.4, 0, 0x2f9a26); box(0.75, 0.7, 0.1, 0, 3.35, -0.5, 0xbfffb0); // hood, the mask
    box(0.14, 0.08, 0.04, -0.18, 3.48, -0.56, 0xffffff); box(0.14, 0.08, 0.04, 0.18, 3.48, -0.56, 0xffffff); // eyes
    g.scale.setScalar(scale); g.position.copy(pos); this.ctx.scene.add(g); this.holo = g;
    const me = this.me(); g.rotation.y = Math.atan2(pos.x - me.pos.x, pos.z - me.pos.z);
    this.ctx.flash(0.5); this.ctx.tone(60, 0.9, 'sawtooth', 0.06); this.ctx.shake(0.3);
    const t0 = performance.now(), tick = () => { if (this.holo !== g) return; const t = (performance.now() - t0) / 1000; g.children.forEach((m, i) => { m.material.opacity = 0.42 + 0.18 * Math.sin(t * 9 + i) * (Math.random() < 0.06 ? 0 : 1); }); g.position.y = pos.y + Math.sin(t * 1.3) * 0.3; requestAnimationFrame(tick); };
    tick(); return g;
  }
  dropHolo() { if (!this.holo) return; this.ctx.scene.remove(this.holo); this.holo.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); this.holo = null; }
  // Rick and Morty step out of portals next to you.
  duo(cs) {
    const me = this.me(), f = this.fwd(), side = V(-f.z, 0, f.x), at = (s, d) => me.pos.clone().addScaledVector(f, d).addScaledVector(side, s);
    const r = at(-1.8, 4), m = at(1.8, 4.3);
    const R = cs.spawn('rick', r.x, r.z), M = cs.spawn('morty', m.x, m.z);
    for (const a of [R, M]) { a.yaw = Math.atan2(me.pos.x - a.pos.x, me.pos.z - a.pos.z); this.ctx.portalFx(a.pos.x, a.pos.y, a.pos.z); }
    cs.facing = [R, M]; return { R, M };
  }
  front(m, dist = 3.2, side = 0.8) { const me = this.me(), d = V(me.pos.x - m.pos.x, 0, me.pos.z - m.pos.z).normalize(); return m.pos.clone().addScaledVector(d, dist).add(V(-d.z * side, 1.7, d.x * side)); }
  headOf(m) { return () => m.pos.clone().add(V(0, 1.5, 0)); }

  // ---------- the scenes ----------
  async cs_intro(cs) {
    const me = this.me(), p = me.pos.clone(), f = this.fwd();
    cs.cut(V(p.x + 34, p.y + 30, p.z + 34), p.clone().add(V(0, 2, 0)));
    cs.title('BLOCKHAVEN', 'a world in blocks'); this.ctx.tone(147, 1.6, 'triangle', 0.04); setTimeout(() => this.ctx.tone(196, 1.4, 'triangle', 0.04), 600);
    await this.orbit(cs, p, 30, 20, 0.8, -0.2, 3.6); cs.title(null);
    await this.say(cs, '', 'For a thousand years the Aegis kept Blockhaven safe: a ward in the sky, watched over by the Golem King and the Hive Queen.');
    const hp = p.clone().addScaledVector(f, 26); hp.y = p.y + 4;
    await cs.move(p.clone().addScaledVector(f, -3).add(V(0, 3.2, 0)), hp.clone().add(V(0, 9, 0)), 1.2);
    this.showHolo(hp, 3.2);
    cs.card('DOCTOR DOOM', 'Tyrant. Genius. Thief of portals.', '#7dff4a');
    await this.say(cs, 'DOOM', 'Citizens of Blockhaven! Your precious Aegis is SHATTERED. Your guardians kneel to DOOM.');
    cs.card(null);
    await this.say(cs, 'DOOM', 'From my Citadel I will drain this world, block by block. Resist me, and be erased.');
    this.dropHolo(); this.ctx.flash(0.4);
    const { R, M } = this.duo(cs); this.ctx.tone(70, 0.5, 'sawtooth', 0.04);
    await cs.move(this.front(R, 3.4, 1.4), this.headOf(R), 1.0);
    await this.say(cs, 'RICK', '*burp* Okay, that guy? He stole MY portal tech. Nobody steals from Rick Sanchez.', R, 'shrug');
    await cs.move(this.front(M, 3, -1.2), this.headOf(M), 0.8);
    await this.say(cs, 'MORTY', 'Aw geez, h-he\'s gonna wreck the whole world, Rick!', M, 'wave');
    const mid = () => R.pos.clone().lerp(M.pos, 0.5).add(V(0, 1.4, 0));
    await cs.move(() => mid().addScaledVector(this.fwd(), -5.5).add(V(0, 0.6, 0)), mid, 1.0);
    await this.say(cs, 'RICK', 'So we wreck him first. You, cube kid. Locals always know stuff. Find a village.', R, 'point');
    await this.say(cs, 'MORTY', 'W-we\'ll be close by! Press P to phone us!', M, 'wave');
    for (const a of [R, M]) this.ctx.portalFx(a.pos.x, a.pos.y, a.pos.z);
    for (const a of cs.actors.splice(0)) this.ctx.dropActor(a); this.ctx.hideReal(false); cs.facing = null;
    await this.chapter(cs, 1, 'Find a village');
    await this.home(cs);
  }
  async cs_villager(cs) {
    const me = this.me(), v = this.ctx.villagers().filter(x => x.pos.distanceTo(me.pos) < 30).sort((a, b) => a.pos.distanceTo(me.pos) - b.pos.distanceTo(me.pos))[0];
    const name = v ? this.ctx.npcName(v).toUpperCase() : 'VILLAGER';
    if (v) { v.talkT = 12; v.lookAt = null; cs.facing = [v]; await cs.move(this.front(v, 3, 1), this.headOf(v), 1); }
    await this.say(cs, name, 'Wait! You\'re not from around here. Did you see the green beam? It started the night the mountain stones began to hum.', v, 'point');
    await this.say(cs, name, 'And a star fell near the village too. Something green climbed out of it and keeps calling everyone "demon".', v, 'shrug');
    await this.say(cs, name, 'If anyone knows what\'s going on, it\'s that thing. Please, find out before the beam reaches us!', v, 'wave');
    await this.chapter(cs, 2, 'The crash site');
    await this.home(cs);
  }
  async cs_zorp(cs) {
    const z = this.ctx.findMob('zorp'), me = this.me();
    if (z) { z.talkT = 14; cs.facing = [z]; await cs.move(this.front(z, 3.4, -1), this.headOf(z), 1.1); }
    else await this.orbit(cs, me.pos.clone(), 10, 6, 0, 1, 2);
    cs.card('ZORP', 'Crashed pilot. Extremely chill.', '#c69bff');
    await this.say(cs, 'ZORP', '*coughs* whoa. a cube person. ...don\'t trip, demon. my saucer just got zapped by a giant green beam.', z, 'wave');
    cs.card(null);
    await this.say(cs, 'ZORP', 'the beam guy? doom. he put collars on the Golem King and the Hive Queen. super bad vibes.', z, 'shrug');
    await this.say(cs, 'ZORP', 'come talk to me, demon. i got a plan. and snacks.', z, 'point');
    await this.home(cs);
  }
  async bossPre(cs, kind) {
    const J = this.ctx.journey, t = J.found[kind === 'golem' ? 'henge' : 'hive'], me = this.me();
    const c = t && t !== 'none' ? V(t.x + 0.5, this.ctx.groundY(t.x, t.z) + 1, t.z + 0.5) : me.pos.clone();
    await this.orbit(cs, c, 16, 9, 0, 1.4, 3.2);
    this.showHolo(c.clone().add(V(0, 7, 0)), 2.4);
    await cs.move(c.clone().addScaledVector(this.fwd(), -14).add(V(0, 6, 0)), c.clone().add(V(0, 12, 0)), 1);
    if (kind === 'golem') {
      await this.say(cs, 'DOOM', 'Beneath these stones sleeps my Golem King. One touch of that altar, and he wakes... hungry.');
      this.dropHolo(); this.ctx.shake(0.6); this.ctx.tone(45, 1.2, 'sawtooth', 0.07);
      await this.say(cs, 'GOLEM KING', 'GRRRMMMM... (the whole hill shakes)');
      const { R, M } = this.duo(cs); await cs.move(this.front(R, 3.4, 1.2), this.headOf(R), 0.9);
      await this.say(cs, 'RICK', 'Big rock guy, Doom collar. Hit him when he\'s winded after a slam. Basic geology.', R, 'point');
      await this.say(cs, 'MORTY', 'I-I\'ll be right behind you! Like, WAY behind you!', M, 'shrug');
      await this.chapter(cs, 3, 'Wake the Golem King at the altar');
    } else {
      await this.say(cs, 'DOOM', 'My Queen has been so lonely in her web. Go on in. She LOVES guests. For dinner.');
      this.dropHolo(); this.ctx.tone(900, 0.3, 'sawtooth', 0.03);
      await this.say(cs, 'HIVE QUEEN', 'Ssssss... fresssh meat...');
      const { R, M } = this.duo(cs); await cs.move(this.front(M, 3, -1.1), this.headOf(M), 0.9);
      await this.say(cs, 'MORTY', 'Spiders. Why is it ALWAYS spiders, Rick?!', M, 'shrug');
      await this.say(cs, 'RICK', 'Webs slow you down, kid. Keep moving and break her collar.', R, 'point');
      await this.chapter(cs, 4, 'Wake the Hive Queen at the altar');
    }
    await this.home(cs);
  }
  cs_golem_pre(cs) { return this.bossPre(cs, 'golem'); }
  cs_queen_pre(cs) { return this.bossPre(cs, 'queen'); }
  async bossPost(cs, kind) {
    const me = this.me(), p = me.pos.clone();
    await this.orbit(cs, p, 6, 2.4, 0.5, 1.6, 2.4);
    this.ctx.fxAt(p.x, p.y + 1, p.z, 'sparks');
    if (kind === 'golem') {
      await this.say(cs, 'GOLEM KING', 'The collar... is broken. My mind is my own again. Thank you, small one.');
      await this.say(cs, 'GOLEM KING', 'Take my Heart. It is one of the keys to Doom\'s Domain. Now free my sister in the jungle.');
      this.showHolo(p.clone().addScaledVector(this.fwd(), 18).add(V(0, 5, 0)), 2.2);
      await cs.move(p.clone().addScaledVector(this.fwd(), -4).add(V(0, 2.5, 0)), this.holo.position.clone().add(V(0, 7, 0)), 1);
      await this.say(cs, 'DOOM', 'A lucky swing. The Queen will not be so gentle.');
    } else {
      await this.say(cs, 'HIVE QUEEN', 'Ssso... freedom tastes sweet. Take my Fang, little hero.');
      await this.say(cs, 'HIVE QUEEN', 'Doom\'s throne opens only to the shards of the Aegis he shattered. Gather them, and his walls will fall.');
      this.showHolo(p.clone().addScaledVector(this.fwd(), 18).add(V(0, 5, 0)), 2.6);
      await cs.move(p.clone().addScaledVector(this.fwd(), -4).add(V(0, 2.5, 0)), this.holo.position.clone().add(V(0, 7, 0)), 1);
      await this.say(cs, 'DOOM', 'ENOUGH! You want DOOM? Come to my Citadel. I will be waiting. My Doombots will not.');
      this.dropHolo(); const { R, M } = this.duo(cs); await cs.move(this.front(R, 3.4, 1.2), this.headOf(R), 0.9);
      await this.say(cs, 'RICK', 'He\'s rattled. Good. Go warn the villagers before his tin cans show up.', R, 'point');
      await this.chapter(cs, 5, 'Warn the village');
    }
    await this.home(cs);
  }
  cs_golem_post(cs) { return this.bossPost(cs, 'golem'); }
  cs_queen_post(cs) { return this.bossPost(cs, 'queen'); }
  async cs_rally(cs) {
    const me = this.me(), v = this.ctx.villagers().filter(x => x.pos.distanceTo(me.pos) < 40).sort((a, b) => a.pos.distanceTo(me.pos) - b.pos.distanceTo(me.pos))[0];
    const name = v ? this.ctx.npcName(v).toUpperCase() : 'VILLAGER';
    if (v) { v.talkT = 12; cs.facing = [v]; await cs.move(this.front(v, 3, 1), this.headOf(v), 1); }
    await this.say(cs, name, 'You freed BOTH guardians?! Everyone, come quick, the hero is back!', v, 'wave');
    await this.say(cs, name, 'The broken Aegis fell as green shards into the old ruins: towers, temples, dungeons. Doom wants them back.', v, 'point');
    await this.say(cs, name, 'Find three before he does. And we have more missions for you, if you have the time!', v, 'shrug');
    await this.home(cs);
  }
  async cs_reveal(cs) { // you hold every key: the camera turns to the beam over the Citadel
    const me = this.me(), p = me.pos.clone(), d = doomPos(this.ctx.seed()), dir = V(d.x - p.x, 0, d.z - p.z).normalize();
    await cs.move(p.clone().add(V(0, 14, 0)).addScaledVector(dir, -6), p.clone().addScaledVector(dir, 120).add(V(0, 40, 0)), 2.2);
    await this.say(cs, '', 'Three shards of the Aegis, the Golem\'s Heart and the Queen\'s Fang. Every key to Doom\'s Domain.');
    await this.say(cs, 'ZORP', '*on the radio* demon. you see that green beam? that\'s his house. go knock.');
    await this.chapter(cs, 6, 'Follow the green beam');
    await this.home(cs);
  }
  async cs_citadel(cs) {
    const d = doomPos(this.ctx.seed()), gy = this.ctx.groundY(d.x, d.z), c = V(d.x, gy + 8, d.z - 5);
    cs.cut(V(c.x + 60, c.y + 40, c.z + 60), c);
    await this.orbit(cs, c, 62, 30, 0.8, 2.2, 4.5);
    cs.card("DOOM'S CITADEL", 'Fortress of the tyrant.', '#7dff4a');
    this.showHolo(c.clone().add(V(0, 26, 0)), 4);
    await cs.move(V(c.x + 30, c.y + 18, c.z + 40), c.clone().add(V(0, 32, 0)), 1.2);
    cs.card(null);
    await this.say(cs, 'DOOM', 'So. The insect has reached my door. Welcome to my home, hero. It will make a fine tomb.');
    await this.say(cs, 'DOOM', 'My throne awaits you inside. Bring my shards, and DOOM will show you his Domain.');
    this.dropHolo();
    const { R, M } = this.duo(cs); await cs.move(this.front(R, 3.4, 1.2), this.headOf(R), 1);
    await this.say(cs, 'RICK', 'Big castle, bigger ego. The throne\'s in the middle. Use it and he opens a rift.', R, 'point');
    await this.say(cs, 'MORTY', 'This is it. Th-this is really it. Let\'s go!', M, 'wave');
    await this.home(cs);
  }
  async cs_domain(cs) {
    const me = this.me(), p = me.pos.clone(), a = V(0.5, p.y + 6, -66);
    await cs.move(p.clone().add(V(0, 8, 8)), a, 2.2);
    cs.title("DOOM'S DOMAIN", 'final chapter'); await cs.hold(2.2); cs.title(null);
    this.showHolo(a.clone().add(V(0, 4, 0)), 3.6);
    await cs.move(V(a.x + 10, a.y + 6, a.z + 24), a.clone().add(V(0, 12, 0)), 1.4);
    await this.say(cs, 'DOOM', 'Here, in the void, I am everything. My pylons shield me. My power is endless.');
    await this.say(cs, 'DOOM', 'Kneel, and DOOM may let you keep a single block of your little world.');
    this.dropHolo();
    const { R, M } = this.duo(cs); await cs.move(this.front(M, 3, -1.2), this.headOf(M), 1);
    await this.say(cs, 'MORTY', 'Break the six crystals on the pylons first! Th-then he\'s wide open!', M, 'point');
    await this.say(cs, 'RICK', 'And give him one from me. He owes me a portal gun.', R, 'shrug');
    await this.home(cs);
  }
  async cs_victory(cs) {
    const me = this.me(), p = me.pos.clone();
    this.showHolo(p.clone().addScaledVector(this.fwd(), 14).add(V(0, 3, 0)), 2.4);
    await cs.move(p.clone().addScaledVector(this.fwd(), -4).add(V(0, 2.4, 0)), this.holo.position.clone().add(V(0, 6, 0)), 1.2);
    for (const g of this.holo.children) g.material.color.setHex(0x2a6a22);
    await this.say(cs, 'DOOM', 'Impossible... DOOM... does not... LOSE...');
    this.dropHolo(); this.ctx.flash(0.7); this.ctx.shake(0.5);
    for (let i = 0; i < 6; i++) setTimeout(() => this.ctx.fxAt(p.x + (Math.random() - 0.5) * 14, p.y + 6 + Math.random() * 6, p.z + (Math.random() - 0.5) * 14, i % 2 ? 'sparks' : 'boom'), i * 350);
    const { R, M } = this.duo(cs);
    await this.orbit(cs, p, 7, 2.6, 0, 1.2, 2.2);
    await this.say(cs, 'MORTY', 'W-we did it! WE ACTUALLY DID IT!', M, 'laugh');
    await this.say(cs, 'RICK', 'Portal tech: recovered. Dictator: deposed. Not bad, kid. Not bad at all.', R, 'point');
    await this.say(cs, '', 'The Aegis glows whole again. The Golem King and the Hive Queen keep watch once more. The villagers cheer your name.');
    await this.say(cs, 'ZORP', '*on the radio* demon!! my saucer works again!! the sky\'s open. come see the view from Lumen.');
    cs.title('BLOCKHAVEN IS FREE', 'thanks for playing'); this.ctx.tone(523, 0.3, 'triangle', 0.06); setTimeout(() => this.ctx.tone(659, 0.3, 'triangle', 0.06), 200); setTimeout(() => this.ctx.tone(784, 0.8, 'triangle', 0.06), 400);
    await cs.hold(3.2); cs.title(null);
    await this.chapter(cs, 7, 'Fly to Lumen');
    await this.home(cs);
  }
}
// What Rick and Morty are told after each scene, so they're in on the story.
const TELL = {
  intro: 'Story: you just appeared to the player in their new world (in a cutscene): Doom stole your portal tech and shattered the Aegis; you told them to find a village and phone you with P.',
  golem_pre: 'Story: the player is at the henge about to wake the Golem King (Doom collared him). You told them to hit him after his slams.',
  queen_pre: 'Story: the player is at the jungle hive about to wake the Hive Queen. Morty hates spiders.',
  queen_post: 'Story: both guardians are free. Doom challenged the player to come to his Citadel. You told them to warn the village first.',
  citadel: "Story: the player reached Doom's Citadel. You told them the throne opens the rift.",
  domain: "Story: the player is in Doom's Domain for the final fight. Break the 6 pylon crystals first.",
  victory: 'Story: the player BEAT DOOM. You got your portal tech back, the Aegis is whole, Zorp\'s saucer works. Celebrate! Last step: fly to Lumen.',
};
