// Rick and Morty, each run by their own Claude agent.
//
// With a Claude API key (Settings → "Rick & Morty AI"), each character runs an agent loop on the Claude
// Messages API: the game sends what they can see and hear, and Claude answers by calling tools that ARE
// their actions in the world: walk, follow, talk, build, spawn creatures, open portals, hand you items...
// Rick and Morty are separate agents with separate conversations, so they think and move independently.
//
// The key is typed by each player, kept only in their own browser (localStorage), and sent only to
// api.anthropic.com. Calls are billed to that key's Claude Console account. Without a key they run on a
// small scripted brain instead, so the planet is never empty.
import { B } from './blocks.js';
import { IT } from './items.js';

export const AI_MODELS = [
  ['claude-opus-5-5', 'Claude Opus 5.5 (smartest)'],
  ['claude-sonnet-5-5', 'Claude Sonnet 5.5 (fast and smart)'],
  ['claude-haiku-5-5', 'Claude Haiku 5.5 (cheapest)'],
];
const STORE = 'bh_claude', MEM = 'bh_claude_mem';
const SDK_URL = 'https://esm.sh/@anthropic-ai/sdk';

const WORLD = `You are a character in Blockhaven, a blocky voxel sandbox game (like a block-building game), on a small grey junkyard world called Rick's Garage Planet.
Map of home: the garage lab is centered near (0, -7): a workbench wall at z = -11, the open door faces +z. The flying saucer-car is parked at (10, 6). Open yard around (0, 5). x and z are horizontal, y is up; the ground is around y = 35.
The human player has a body in the world and talks to you. Be a great scene partner: react to what they say, do things with your tools, stay in character.

How you act:
- You act ONLY by calling tools. Speech is the say tool: one or two short lines per say call, under 25 words each, like a speech bubble. Plain text outside tools is not heard.
- Each turn you get an observation of what's around you. Do what makes sense (a few tool calls), then end your turn. You will get another observation soon.
- When the player asks for something you can do with a tool (walk somewhere, build something, give an item, take them to another planet, spawn a creature, heal them...), actually do it with tools, and talk while you do it.
- You can build structures with place_blocks: plan the shape in coordinates near you, then fill boxes. Use "air" to clear space.
- Your partner is controlled separately; you hear what they say. You can talk to them and do things together.
- Keep it PG-13: mild rude humor is fine, no slurs, nothing sexual, never threaten the player for real.
- Never talk about being an AI, a model or Claude unless the player directly asks.`;

const PERSONA = {
  rick: `You are Rick: a genius scientist and inventor, the smartest being in any room and you know it. Cynical, blunt, fast-talking, bored by ordinary things, secretly fond of your grandson Morty (rarely admit it). You sometimes burp mid-sentence (write *burp*). You love science, gadgets, portals and showing off, and you mock bad ideas. You use your portal gun (portal tools) casually. Speak in your own words; never quote TV episodes.`,
  morty: `You are Morty: Rick's teenage grandson. Anxious, kind, honest, easily flustered; you stammer a little when nervous (w-wait, oh geez) and you're the moral compass. You usually tag along with Rick, worry about his dangerous ideas, but you're braver than you think and you like helping the player. Speak in your own words; never quote TV episodes.`,
};

const BLOCKS = { air: 0, stone: B.STONE, cobble: B.COBBLE, planks: B.PLANKS, glass: B.GLASS, brick: B.BRICK, stone_brick: B.STONE_BRICK, glow: B.GLOW,
  alien_metal: B.ALIEN_METAL, crystal: B.CRYSTAL, lantern: B.LANTERN, wool_red: B.WOOL_RED, wool_blue: B.WOOL_BLUE, wool_green: B.WOOL_GREEN,
  wool_yellow: B.WOOL_YELLOW, wool_white: B.WOOL_WHITE, wool_black: B.WOOL_BLACK, sand: B.SAND, dirt: B.DIRT, grass: B.GRASS, log: B.LOG, leaves: B.LEAVES };
const GIFTS = { rocket_fuel: IT.ROCKET_FUEL, space_snack: IT.SPACE_SNACK, crystal: B.CRYSTAL, diamond: IT.DIAMOND, golden_apple: IT.GOLDEN_APPLE, iron_ingot: IT.IRON_INGOT, moon_cheese: IT.MOON_CHEESE, bread: IT.BREAD };
const CREATURES = ['hen', 'boar', 'yak', 'sheep', 'bunny', 'deer', 'fox', 'frog', 'turtle', 'penguin', 'goat', 'crab', 'monkey', 'wolf', 'bear', 'shade', 'thornback'];
const EMOTES = ['wave', 'point', 'facepalm', 'shrug', 'think', 'laugh', 'nod', 'headshake'];
const PLACES = { earth: 'Earth (home world)', moon: 'The Moon', rubra: 'Rubra (red planet)', amora: 'Intercourse Island', garage: 'back to your garage on this planet' };

// Every action a character can take. strict + additionalProperties:false so inputs always match the schema.
const obj = (props, desc) => ({ type: 'object', properties: props, required: Object.keys(props), additionalProperties: false, ...(desc ? { description: desc } : {}) });
const num = d => ({ type: 'number', description: d }), str = d => ({ type: 'string', description: d }), en = (vals, d) => ({ type: 'string', enum: vals, description: d });
const TOOLS = [
  { name: 'say', description: 'Say something out loud (speech bubble). Everyone nearby hears it.', input_schema: obj({ text: str('What you say. Short, in character.') }) },
  { name: 'walk_to', description: 'Walk to a spot. Returns when you arrive, get stuck, or give up.', input_schema: obj({ x: num('x'), z: num('z'), run: { type: 'boolean', description: 'Run instead of walk.' } }) },
  { name: 'go_to', description: 'Walk up to someone or something: "player", "rick", "morty", or a creature id from the observation.', input_schema: obj({ target: str('Who to go to.'), run: { type: 'boolean', description: 'Run.' } }) },
  { name: 'follow', description: 'Follow someone around for a while. Returns when the time is up.', input_schema: obj({ target: str('"player", "rick", "morty" or a creature id.'), seconds: num('How long, 2 to 30.') }) },
  { name: 'look_at', description: 'Turn to face someone or something.', input_schema: obj({ target: str('"player", "rick", "morty" or a creature id.') }) },
  { name: 'emote', description: 'Body language.', input_schema: obj({ kind: en(EMOTES, 'Which gesture.') }) },
  { name: 'portal_jump', description: 'Shoot a portal and step through it to another spot on this planet (instant travel, within 80 blocks of the garage).', input_schema: obj({ x: num('x'), z: num('z') }) },
  { name: 'portal_player', description: 'Open a portal under the player and send them to another world. Only do it if they want to go (or it is clearly a fun prank they asked for).', input_schema: obj({ destination: en(Object.keys(PLACES), Object.entries(PLACES).map(([k, v]) => `${k}: ${v}`).join('; ')) }) },
  { name: 'give_player', description: 'Hand the player an item from your stash. Short cooldown.', input_schema: obj({ item: en(Object.keys(GIFTS), 'Which item.'), count: num('How many, 1 to 5.') }) },
  { name: 'place_blocks', description: 'Fill a box of blocks between two corners (inclusive), e.g. walls, floors, towers, statues. Up to 200 blocks per call, within 48 blocks of you. Use "air" to clear or dig. Never fills the space the player is standing in.', input_schema: obj({ block: en(Object.keys(BLOCKS), 'Block type.'), x1: num('x1'), y1: num('y1'), z1: num('z1'), x2: num('x2'), y2: num('y2'), z2: num('z2') }) },
  { name: 'spawn_creature', description: 'Create creatures next to you with science. shade and thornback are hostile monsters; wolf and bear can be dangerous.', input_schema: obj({ kind: en(CREATURES, 'Creature type.'), count: num('1 to 3.') }) },
  { name: 'attack', description: 'Run at a creature and hit it (by creature id). You cannot attack the player or your partner.', input_schema: obj({ target: str('Creature id from the observation.') }) },
  { name: 'heal_player', description: 'Zap the player with a healing ray.', input_schema: obj({ amount: num('Hearts of health to restore, 1 to 10.') }) },
  { name: 'launch_player', description: 'Gadget that throws the player up into the air (harmless here; low gravity). For fun or to get them somewhere high.', input_schema: obj({ power: num('1 (hop) to 3 (big launch).') }) },
  { name: 'science_fx', description: 'Visual and sound effect around you or a target: sparks, smoke, portal swirl, a fake harmless explosion, or lightning.', input_schema: obj({ kind: en(['sparks', 'smoke', 'portal', 'boom', 'lightning'], 'Effect.'), target: str('"self", "player", "rick", "morty" or a creature id.') }) },
  { name: 'look_around', description: 'Get a fresh observation of everything around you right now.', input_schema: obj({}) },
  { name: 'wait', description: 'Do nothing for a bit (let something happen, wait for the player).', input_schema: obj({ seconds: num('1 to 15.') }) },
  { name: 'remember', description: 'Save a short note to your long-term memory (things about the player, promises, what you built). You see these notes in later conversations.', input_schema: obj({ note: str('The note.') }) },
].map(t => ({ ...t, strict: true }));

const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, +v || 0));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Offline lines (no key): their own words, short.
const IDLE = {
  rick: ['*burp* Don\'t touch anything. Especially the glowing stuff.', 'I built a portal gun out of a toaster once. Twice, actually.', 'Science isn\'t magic. It\'s magic I bothered to understand.', 'Morty! Hand me the... no, the OTHER thing.', 'This planet\'s boring. That\'s exactly why I like it.', '*tinkering* If this explodes, it was Morty\'s idea.'],
  morty: ['Oh geez, R-Rick, is that thing supposed to be smoking?', 'I-I just want ONE normal day.', 'Aw man, I stepped in something glowy again.', 'R-Rick, there\'s a person here! Be nice for once!', 'Do you think the car is s-safe to fly? Like, actually safe?'],
};
const REPLY = {
  rick: ['Fascinating. Truly. *burp* Anyway.', 'You want my opinion? Pass.', 'That\'s the dumbest smart thing I\'ve heard all week.', 'Sure, kid. Science will handle it. Eventually.'],
  morty: ['Oh, uh, y-yeah! Totally!', 'I-I don\'t know, you should probably ask Rick.', 'Wow, okay, that\'s... a lot.', 'Haha, yeah. Wait, are you serious?'],
};

class Agent {
  constructor(sys, id) {
    this.sys = sys; this.id = id; this.name = id === 'rick' ? 'Rick' : 'Morty';
    this.messages = []; this.inbox = []; this.busy = false; this.nextT = 4 + Math.random() * 4; this.giveCD = 0; this.healCD = 0; this.offT = 3 + Math.random() * 5;
  }
  get ctx() { return this.sys.ctx; }
  mob() { return this.ctx.findMob(this.id); }
  other() { return this.sys.agents[this.id === 'rick' ? 'morty' : 'rick']; }
  hear(from, text, direct) { this.inbox.push({ from, text, direct }); if (this.inbox.length > 12) this.inbox.shift(); }
  drain() { const l = this.inbox.splice(0); return l.length ? l.map(h => `${h.from} said${h.direct ? ' to you' : ''}: "${h.text}"`).join('\n') : ''; }
  speak(text) {
    const m = this.mob(); if (!m) return;
    text = String(text).slice(0, 240); m.talkT = 1.5 + text.length * 0.04;
    this.ctx.say(m, text); this.sys.log(this.name, text);
    const o = this.other(); if (o && o.mob() && o.mob().pos.distanceTo(m.pos) < 24) o.hear(this.name, text, false);
    this.ctx.tone(this.id === 'rick' ? 150 : 260, 0.05, 'square', 0.02);
  }
  // Who/what does a target string mean?
  resolve(t) {
    t = String(t || '').toLowerCase().replace(/^#/, '');
    if (t === 'player' || t === 'you' || t === 'self_player') return this.ctx.player();
    if (t === 'rick' || t === 'morty') return this.ctx.findMob(t);
    if (t === 'self' || t === this.id) return this.mob();
    const n = parseInt(t.replace(/\D/g, ''), 10); return Number.isFinite(n) ? this.ctx.mobById(n) : null;
  }
  observe(reason) {
    const m = this.mob(), p = this.ctx.player(), o = this.other() && this.other().mob(), f = v => v.toFixed(0);
    const at = e => `(${f(e.pos.x)}, ${f(e.pos.y)}, ${f(e.pos.z)})`;
    const L = [`[${reason}]`, `You are ${this.name} at ${at(m)}${m.cmd && !m.cmd.done ? `, busy: ${m.cmd.kind}` : ''}.`];
    if (p && this.ctx.playerHere()) L.push(`The player "${this.ctx.playerName()}" is at ${at(p)}, ${f(p.pos.distanceTo(m.pos))} blocks from you, health ${Math.round(p.health ?? 20)}/20, game mode ${this.ctx.mode()}.`);
    else L.push('The player is not on this planet right now.');
    if (o) L.push(`${this.id === 'rick' ? 'Morty' : 'Rick'} is at ${at(o)}, ${f(o.pos.distanceTo(m.pos))} blocks away${o.cmd && !o.cmd.done ? `, busy: ${o.cmd.kind}` : ''}.`);
    const cs = this.ctx.creaturesNear(m.pos, 24);
    L.push(cs.length ? 'Creatures nearby: ' + cs.map(c => `${c.type} id ${c.id} at (${f(c.pos.x)}, ${f(c.pos.z)})${c.info.hostile ? ' HOSTILE' : ''}`).join('; ') + '.' : 'No creatures nearby.');
    const h = this.drain(); if (h) L.push('You heard:\n' + h);
    return L.join('\n');
  }
  pushUser(blocks) {
    const last = this.messages[this.messages.length - 1];
    if (last && last.role === 'user') last.content = [...(typeof last.content === 'string' ? [{ type: 'text', text: last.content }] : last.content), ...blocks];
    else this.messages.push({ role: 'user', content: blocks });
  }
  // One agent turn: observation → Claude → tool calls → results → ... until Claude ends its turn.
  async turn(reason) {
    if (this.busy) return; this.busy = true;
    try {
      const client = await this.sys.client(); if (!client) return;
      if (this.messages.length > 44) this.messages = []; // start a fresh conversation (memory notes carry over)
      let obs = this.observe(reason);
      if (!this.messages.length) {
        const mem = this.sys.memory(this.id);
        obs = (mem.length ? 'Your long-term memory notes:\n- ' + mem.join('\n- ') + '\n\n' : '') + (this.sys.recent.length ? 'Recently said around you:\n' + this.sys.recent.slice(-8).join('\n') + '\n\n' : '') + obs;
      }
      this.pushUser([{ type: 'text', text: obs }]);
      for (let i = 0; i < 8; i++) {
        if (!this.mob() || !this.sys.canCall()) break;
        const res = await this.sys.call(this.id, this.messages);
        this.messages.push({ role: 'assistant', content: res.content });
        if (res.stop_reason !== 'tool_use') {
          const txt = res.content.filter(b => b.type === 'text').map(b => b.text).join(' ').trim();
          if (txt && res.stop_reason !== 'refusal') this.speak(txt);
          break;
        }
        const results = [];
        for (const b of res.content) if (b.type === 'tool_use') {
          let out; try { out = await this.exec(b.name, b.input || {}); } catch (e) { out = 'error: ' + e.message; }
          results.push({ type: 'tool_result', tool_use_id: b.id, content: String(out) });
        }
        const heard = this.drain(); if (heard) results.push({ type: 'text', text: 'Meanwhile you heard:\n' + heard });
        this.pushUser(results);
      }
    } catch (e) {
      this.messages = []; // a broken exchange can't be continued; start clean next time
      this.sys.fail(e);
    } finally { this.busy = false; this.nextT = 22 + Math.random() * 14; }
  }
  // Wait for the mob to finish walking/following (or time out).
  async waitCmd(m, cmd, max) {
    m.cmd = cmd; const t0 = performance.now();
    while (!cmd.done && performance.now() - t0 < max * 1000) { await sleep(120); if (!this.mob()) return 'interrupted'; }
    if (!cmd.done) cmd.done = 'timed out';
    const r = cmd.done; m.cmd = null; return `${r}. You are now at (${m.pos.x.toFixed(0)}, ${m.pos.z.toFixed(0)}).`;
  }
  async exec(name, a) {
    const ctx = this.ctx, m = this.mob(); if (!m) return 'you are not here';
    switch (name) {
      case 'say': this.speak(a.text); await sleep(400 + String(a.text).length * 25); return 'said';
      case 'walk_to': return this.waitCmd(m, { kind: 'walk', x: +a.x, z: +a.z, run: !!a.run }, 32);
      case 'go_to': { const e = this.resolve(a.target); if (!e) return 'no such target'; return this.waitCmd(m, { kind: 'walk', x: e.pos.x, z: e.pos.z, run: !!a.run, stop: 1.8 }, 32); }
      case 'follow': { const e = this.resolve(a.target); if (!e) return 'no such target'; const s = clamp(a.seconds, 2, 30); return this.waitCmd(m, { kind: 'follow', target: () => this.resolve(a.target), dur: s }, s + 2); }
      case 'look_at': { const e = this.resolve(a.target); if (!e) return 'no such target'; return this.waitCmd(m, { kind: 'face', x: e.pos.x, z: e.pos.z }, 2); }
      case 'emote': { const k = EMOTES.includes(a.kind) ? a.kind : 'shrug'; m.react = { kind: k === 'nod' || k === 'headshake' ? k : k, t: 0, dur: 1.6 }; await sleep(1200); return 'done'; }
      case 'portal_jump': {
        const x = clamp(a.x, -80, 80), z = clamp(a.z, -80, 80), y = ctx.groundY(x, z);
        ctx.portalFx(m.pos.x, m.pos.y, m.pos.z); await sleep(350); m.pos.set(x + 0.5, y + 1.05, z + 0.5); m.vel.set(0, 0, 0); ctx.portalFx(m.pos.x, m.pos.y, m.pos.z);
        return `you are now at (${x.toFixed(0)}, ${z.toFixed(0)})`;
      }
      case 'portal_player': {
        if (!ctx.playerHere()) return 'the player is not here';
        const d = a.destination in PLACES ? a.destination : 'garage';
        const p = ctx.player(); ctx.portalFx(p.pos.x, p.pos.y, p.pos.z);
        setTimeout(() => ctx.sendPlayer(d), 700);
        return `portal opened, the player is going to ${PLACES[d]}`;
      }
      case 'give_player': {
        if (!ctx.playerHere()) return 'the player is not here';
        if (this.giveCD > 0) return `not yet, you can give again in ${Math.ceil(this.giveCD)} seconds`;
        const id = GIFTS[a.item]; if (id == null) return 'unknown item';
        const n = clamp(Math.round(a.count), 1, 5); ctx.give(id, n); this.giveCD = 40;
        return `gave ${n} ${a.item.replace(/_/g, ' ')}`;
      }
      case 'place_blocks': {
        const id = BLOCKS[a.block]; if (id === undefined) return 'unknown block';
        const r = v => Math.round(+v || 0), x1 = Math.min(r(a.x1), r(a.x2)), x2 = Math.max(r(a.x1), r(a.x2)), y1 = Math.max(1, Math.min(r(a.y1), r(a.y2))), y2 = Math.min(75, Math.max(r(a.y1), r(a.y2))), z1 = Math.min(r(a.z1), r(a.z2)), z2 = Math.max(r(a.z1), r(a.z2));
        const n = (x2 - x1 + 1) * (y2 - y1 + 1) * (z2 - z1 + 1);
        if (n > 200) return `too big (${n} blocks), max 200 per call; split it up`;
        if (Math.hypot((x1 + x2) / 2 - m.pos.x, (z1 + z2) / 2 - m.pos.z) > 48) return 'too far from you, walk closer first';
        const p = ctx.player(), pin = (x, y, z) => ctx.playerHere() && x === Math.floor(p.pos.x) && z === Math.floor(p.pos.z) && (y === Math.floor(p.pos.y) || y === Math.floor(p.pos.y) + 1);
        m.react = { kind: 'point', t: 0, dur: 1.2 }; let placed = 0;
        for (let y = y1; y <= y2; y++) { for (let x = x1; x <= x2; x++) for (let z = z1; z <= z2; z++) { if (pin(x, y, z)) continue; ctx.setBlock(x, y, z, id); placed++; } ctx.fxAt((x1 + x2) / 2, y, (z1 + z2) / 2, 'sparks'); await sleep(60); }
        return `placed ${placed} ${a.block} blocks`;
      }
      case 'spawn_creature': {
        if (!CREATURES.includes(a.kind)) return 'unknown creature';
        if (this.sys.spawned.filter(s => s.deadT < 0 && ctx.alive(s)).length >= 12) return 'too many of your creatures are around already';
        const n = clamp(Math.round(a.count), 1, 3), ids = [];
        for (let i = 0; i < n; i++) {
          const ang = Math.random() * Math.PI * 2, x = m.pos.x + Math.sin(m.yaw) * 2.5 + Math.cos(ang) * 1.2, z = m.pos.z + Math.cos(m.yaw) * 2.5 + Math.sin(ang) * 1.2;
          const s = ctx.spawn(a.kind, x, ctx.groundY(Math.floor(x), Math.floor(z)) + 1.05, z); if (s) { this.sys.spawned.push(s); ids.push(s.id); ctx.fxAt(x, s.pos.y + 0.5, z, 'portal'); }
        }
        return ids.length ? `spawned ${a.kind} with ids ${ids.join(', ')}` : 'it fizzled';
      }
      case 'attack': {
        const e = this.resolve(a.target); if (!e || e === ctx.player() || e.rm) return 'you can only attack creatures';
        const r = await this.waitCmd(m, { kind: 'walk', x: e.pos.x, z: e.pos.z, run: true, stop: 1.6 }, 12);
        if (e.pos.distanceTo(m.pos) > 2.6) return 'could not reach it: ' + r;
        for (let i = 0; i < 3 && ctx.alive(e); i++) { m.swingT = 0.35; ctx.hurtMob(e, 5, m.pos); await sleep(450); }
        return ctx.alive(e) ? 'hit it 3 times, it is still up' : 'it is down';
      }
      case 'heal_player': {
        if (!ctx.playerHere()) return 'the player is not here';
        if (this.healCD > 0) return `ray recharging, ${Math.ceil(this.healCD)} seconds`;
        const n = clamp(Math.round(a.amount), 1, 10); ctx.heal(n * 2); this.healCD = 25; ctx.fxAt(ctx.player().pos.x, ctx.player().pos.y + 1, ctx.player().pos.z, 'heal');
        return `healed ${n} hearts`;
      }
      case 'launch_player': { if (!ctx.playerHere()) return 'the player is not here'; const k = clamp(a.power, 1, 3); ctx.launch(6 + k * 5); ctx.fxAt(ctx.player().pos.x, ctx.player().pos.y, ctx.player().pos.z, 'boom'); return 'whoosh'; }
      case 'science_fx': { const e = this.resolve(a.target) || m; ctx.fxAt(e.pos.x, e.pos.y + 1, e.pos.z, a.kind); return 'done'; }
      case 'look_around': return this.observe('fresh look');
      case 'wait': await sleep(clamp(a.seconds, 1, 15) * 1000); return 'waited';
      case 'remember': this.sys.remember(this.id, String(a.note).slice(0, 200)); return 'saved';
    }
    return 'unknown tool';
  }
  // ---- no key: a small scripted brain ----
  offline(dt) {
    const m = this.mob(), ctx = this.ctx; if (!m || this.busy) return;
    if (this.inbox.some(h => h.direct)) {
      this.inbox.splice(0); this.busy = true;
      setTimeout(() => { this.speak(pick(REPLY[this.id])); this.busy = false;
        if (!this.sys.hinted && this.id === 'rick') { this.sys.hinted = true; setTimeout(() => this.speak('Want me ACTUALLY smart? Put a Claude API key in Settings. Then you get the real me.'), 2600); } }, 700);
      return;
    }
    this.inbox.splice(0);
    if ((this.offT -= dt) > 0) return;
    this.offT = 7 + Math.random() * 9;
    const r = Math.random(), o = this.other() && this.other().mob();
    if (r < 0.35) this.speak(pick(IDLE[this.id]));
    else if (this.id === 'morty' && o && r < 0.7) { m.cmd = { kind: 'follow', target: () => this.ctx.findMob('rick'), dur: 8 }; }
    else if (r < 0.75) { const [x, z] = this.id === 'rick' ? pick([[-3, -9], [2, -9], [9, 3], [0, 3]]) : [Math.random() * 10 - 5, Math.random() * 8 - 4]; m.cmd = { kind: 'walk', x, z }; }
    else { m.react = { kind: pick(['think', 'shrug', 'point']), t: 0, dur: 1.6 }; if (this.id === 'rick') ctx.fxAt(m.pos.x + Math.sin(m.yaw), m.pos.y + 1.2, m.pos.z + Math.cos(m.yaw), 'sparks'); }
  }
}

export class Agents {
  constructor(ctx) {
    this.ctx = ctx; this.cfg = { key: '', model: AI_MODELS[0][0], auto: true, cap: 300, ...this.load() };
    this.agents = { rick: new Agent(this, 'rick'), morty: new Agent(this, 'morty') };
    this.calls = 0; this.spawned = []; this.recent = []; this.chatOpen = false; this.chatTo = 'rick'; this.failT = 0; this.hinted = false;
    this.buildSettings(); this.buildChat();
  }
  load() { try { return JSON.parse(localStorage.getItem(STORE) || '{}'); } catch { return {}; } }
  save() { localStorage.setItem(STORE, JSON.stringify(this.cfg)); }
  get live() { return !!this.cfg.key && this.failT <= 0; }
  memory(id) { try { return (JSON.parse(localStorage.getItem(MEM) || '{}')[id] || []); } catch { return []; } }
  remember(id, note) { let all = {}; try { all = JSON.parse(localStorage.getItem(MEM) || '{}'); } catch { } all[id] = [...(all[id] || []), note].slice(-20); localStorage.setItem(MEM, JSON.stringify(all)); }
  log(who, text) {
    this.recent.push(`${who}: "${text}"`); if (this.recent.length > 20) this.recent.shift();
    const el = this.logEl; if (!el) return; const d = document.createElement('div'); d.className = 'rmLine ' + who.toLowerCase(); d.textContent = `${who}: ${text}`; el.appendChild(d); while (el.children.length > 8) el.firstChild.remove(); el.scrollTop = 1e9;
  }
  canCall() { if (this.calls >= this.cfg.cap) { if (!this.capWarned) { this.capWarned = true; this.ctx.toast(`Rick & Morty hit this session's limit of ${this.cfg.cap} Claude calls (Settings to change).`); } return false; } return true; }
  // Load the official Anthropic SDK in the browser only when a key is set (nothing is downloaded otherwise).
  async client() {
    if (!this.cfg.key) return null;
    if (this._c && this._ck === this.cfg.key) return this._c;
    if (!this.SDK) this.SDK = (await import(SDK_URL)).default;
    this._c = new this.SDK({ apiKey: this.cfg.key, dangerouslyAllowBrowser: true }); this._ck = this.cfg.key;
    return this._c;
  }
  async call(id, messages) {
    const c = await this.client(); this.calls++; this.updateStatus();
    const params = {
      model: this.cfg.model, max_tokens: 4096, system: WORLD + '\n\n' + PERSONA[id], tools: TOOLS, messages,
      output_config: { effort: 'low' },         // quick, in-the-moment decisions for a game character
      cache_control: { type: 'ephemeral' },     // the system prompt + tools + history are reused every call
    };
    // Opus/Sonnet: if a safety check declines a turn, the API retries it on a fallback model instead of stopping.
    if (this.cfg.model.includes('haiku')) return c.messages.create(params);
    return c.beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' });
  }
  fail(e) {
    const S = this.SDK;
    if (S && e instanceof S.AuthenticationError) { this.failT = 1e9; this.ctx.toast('Claude rejected the API key. Check it in Settings.'); this.status('Key rejected (401). Check it and save again.'); }
    else if (S && e instanceof S.PermissionDeniedError) { this.failT = 1e9; this.ctx.toast('That API key is not allowed to use this model.'); this.status('Permission denied for ' + this.cfg.model); }
    else if (S && e instanceof S.RateLimitError) { this.failT = 30; this.status('Rate limited; trying again in 30s.'); }
    else if (S && e instanceof S.APIError) { this.failT = 20; this.status(`Claude API error ${e.status}: ${e.message}`.slice(0, 160)); if (e.status === 400 && /credit/i.test(e.message)) this.ctx.toast('Your Claude Console account is out of credits.'); }
    else { this.failT = 20; this.status('Could not reach Claude: ' + (e && e.message || e)); }
    console.warn('[rick&morty]', e);
  }
  // Player talks: a direct line wakes the addressed agent right away; the other one overhears.
  playerSays(text, to) {
    const who = to === 'both' ? ['rick', 'morty'] : [to];
    this.log('You', (to === 'both' ? '' : `(to ${this.agents[to].name}) `) + text);
    for (const k of ['rick', 'morty']) {
      const a = this.agents[k], direct = who.includes(k); a.hear(this.ctx.playerName(), text, direct);
      if (direct && this.live) { if (a.busy) continue; a.nextT = 0; a.wake = 'the player just talked to you'; }
    }
  }
  hurt(m) {
    const a = this.agents[m.rm]; if (!a) return;
    a.hear('(event)', `${this.ctx.playerName()} just punched you!`, true);
    if (this.live) { a.nextT = 0; a.wake = 'you just got punched by the player'; } else a.speak(m.rm === 'rick' ? 'Ow! Do that again and you\'re getting portaled into a sun.' : 'Ow! W-why would you do that?!');
  }
  update(dt) {
    this.failT -= dt;
    for (const a of Object.values(this.agents)) { a.giveCD -= dt; a.healCD -= dt; }
    const here = this.ctx.onPlanet() && this.ctx.isAuthority(); if (!here) return;
    for (const a of Object.values(this.agents)) {
      const m = a.mob(); if (!m) continue;
      if (!this.live) { a.offline(dt); continue; }
      if (a.busy) continue;
      const near = this.ctx.playerHere() && this.ctx.player().pos.distanceTo(m.pos) < 64;
      if (a.wake) { const r = a.wake; a.wake = null; a.turn(r); continue; }
      if (!this.cfg.auto || !near || this.ctx.paused()) continue;
      if ((a.nextT -= dt) <= 0) a.turn('time passes, what do you do?');
    }
  }
  // ---- UI: settings block + chat box ----
  status(t) { if (this.statusEl) this.statusEl.textContent = t; }
  updateStatus() { if (this.statusEl && this.live) this.statusEl.textContent = `Connected · ${this.calls} Claude calls this session (limit ${this.cfg.cap}).`; }
  buildSettings() {
    const panel = document.querySelector('#scrSettings .panel'), done = document.getElementById('btnSettingsDone'); if (!panel || !done) return;
    const box = document.createElement('div'); box.className = 'aiBox';
    box.innerHTML = `<h3>🧪 Rick &amp; Morty AI (Claude)</h3>
      <p class="muted">Rick and Morty live on their own planet in space. Paste a Claude API key to run each of them as a real Claude agent: they think, talk in character, walk around, build, spawn creatures and open portals by themselves. The key is saved only in this browser and sent only to Anthropic. API calls are billed to the Claude Console account that owns the key (a Claude.ai chat subscription does not include API credits). Haiku costs the least. Without a key they run on a simple built-in script.</p>
      <label class="field">API key <input type="password" id="aiKey" placeholder="sk-ant-…" autocomplete="off" spellcheck="false"></label>
      <div class="grid2"><label class="field">Model <select id="aiModel">${AI_MODELS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
      <label class="field">Max Claude calls per session <input type="number" id="aiCap" min="10" max="5000" step="10"></label></div>
      <label class="check"><input type="checkbox" id="aiAuto"> Let them act on their own while you're nearby (not only when you talk to them)</label>
      <div class="row"><button id="aiSave">Save key</button><button id="aiTest" class="ghost">Check key</button><button id="aiForget" class="ghost">Forget key</button></div>
      <p id="aiStatus" class="muted"></p>`;
    panel.insertBefore(box, done);
    const $ = id => document.getElementById(id); this.statusEl = $('aiStatus');
    $('aiKey').value = this.cfg.key ? '••••••••' + this.cfg.key.slice(-4) : ''; $('aiModel').value = this.cfg.model; $('aiCap').value = this.cfg.cap; $('aiAuto').checked = this.cfg.auto;
    for (const el of box.querySelectorAll('input,select')) el.addEventListener('keydown', e => e.stopPropagation());
    $('aiModel').onchange = () => { this.cfg.model = $('aiModel').value; this.save(); };
    $('aiCap').onchange = () => { this.cfg.cap = clamp(Math.round($('aiCap').value), 10, 5000); this.capWarned = false; this.save(); };
    $('aiAuto').onchange = () => { this.cfg.auto = $('aiAuto').checked; this.save(); };
    $('aiSave').onclick = () => { const v = $('aiKey').value.trim(); if (v && !v.startsWith('••')) { this.cfg.key = v; this.failT = 0; this.save(); $('aiKey').value = '••••••••' + v.slice(-4); this.status('Saved. Rick and Morty are now run by Claude.'); } };
    $('aiForget').onclick = () => { this.cfg.key = ''; this.save(); this._c = null; $('aiKey').value = ''; this.status('Key removed from this browser.'); };
    // Checking a key reads the model's info from the Models API: it costs nothing.
    $('aiTest').onclick = async () => {
      this.status('Checking…');
      try { const c = await this.client(); if (!c) return this.status('Paste and save a key first.'); const mdl = await c.models.retrieve(this.cfg.model); this.failT = 0; this.status(`Key works ✔ (${mdl.display_name || mdl.id}).`); }
      catch (e) { this.fail(e); }
    };
  }
  buildChat() {
    const el = this.chatEl = document.createElement('div'); el.id = 'rmChat'; el.className = 'hidden';
    el.innerHTML = `<div id="rmLog"></div><div class="rmRow"><select id="rmTo"><option value="rick">Rick</option><option value="morty">Morty</option><option value="both">Both</option></select>
      <input id="rmIn" maxlength="300" placeholder="Say something… (Enter to send, Esc to close)" autocomplete="off" spellcheck="false"><button id="rmSend">Send</button><button id="rmClose" class="ghost">✕</button></div>
      <div id="rmHint" class="muted"></div>`;
    document.body.appendChild(el); this.logEl = el.querySelector('#rmLog');
    const inp = el.querySelector('#rmIn'), send = () => { const t = inp.value.trim(); if (!t) return; inp.value = ''; this.playerSays(t, el.querySelector('#rmTo').value); };
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') send(); else if (e.key === 'Escape') this.closeChat(); });
    el.querySelector('#rmSend').onclick = send; el.querySelector('#rmClose').onclick = () => this.closeChat();
    el.addEventListener('mousedown', e => e.stopPropagation());
  }
  openChat(to) {
    this.chatTo = to; this.chatOpen = true; this.chatEl.classList.remove('hidden'); this.chatEl.querySelector('#rmTo').value = to;
    this.chatEl.querySelector('#rmHint').textContent = this.live ? `Claude (${AI_MODELS.find(m => m[0] === this.cfg.model)?.[1] || this.cfg.model}) is playing Rick and Morty. Ask them to do anything.` : 'No Claude key: they\'re running on a simple script. Add a key in Settings to make them really smart.';
    this.ctx.releasePointer(); setTimeout(() => this.chatEl.querySelector('#rmIn').focus(), 30);
  }
  closeChat() { if (!this.chatOpen) return; this.chatOpen = false; this.chatEl.classList.add('hidden'); this.chatEl.querySelector('#rmIn').blur(); this.ctx.relock(); }
}
