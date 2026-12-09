// Central City's story (flash.js runs it): sixteen chapters from a schoolyard chase to the roof of the tallest tower.
// Every line here is written for this game; the arc follows the familiar shape of the TV story, nothing is copied.
import * as THREE from '../vendor/three.module.min.js';
import { SPOTS, STAR, G as GY, TOWER_TOP } from './flashworld.js';
import { sfx } from './audio.js';
import { SpeedForce } from './speedforce.js';

export const CAST = {
  kbarry: { name: 'Barry', role: 'age 11', color: '#e8573f', look: 'barry_kid' },
  barry: { name: 'Barry Allen', role: 'CSI, CCPD', color: '#e8573f', look: 'barry' },
  iris_kid: { name: 'Iris', role: 'age 10', color: '#f0c838', look: 'iris_kid' },
  iris: { name: 'Iris West', role: 'reporter', color: '#f0b838', look: 'iris' },
  joe: { name: 'Joe West', role: 'Detective, CCPD', color: '#7fb0e8', look: 'joe' },
  nora: { name: 'Nora Allen', color: '#e88a8a', look: 'nora' },
  henry: { name: 'Henry Allen', color: '#c8b48a', look: 'henry' },
  cisco: { name: 'Cisco Ramon', role: 'engineer, STAR Labs', color: '#3fd0c0', look: 'cisco' },
  caitlin: { name: 'Caitlin Snow', role: 'bioengineer, STAR Labs', color: '#bfe2ff', look: 'caitlin' },
  wells: { name: 'Harrison Wells', role: 'STAR Labs', color: '#c0c8d8', look: 'wells' },
  bully1: { name: 'Tony', role: 'bully', color: '#e05a3a', look: 'bully1' },
  bully2: { name: 'Mason', color: '#e07a2a', look: 'bully2' },
  bully3: { name: 'Hood', color: '#9a9aa2', look: 'bully3' },
  cold: { name: 'Captain Cold', color: '#7cc8ff', look: 'cold' },
  heat: { name: 'Heat Wave', color: '#ff8a2a', look: 'heatwave' },
  mardon: { name: 'Weather Wizard', color: '#9ab8ff', look: 'mardon' },
  reverse: { name: 'Reverse-Flash', color: '#ff3a2a', look: 'reverse' },
  zoom: { name: 'Zoom', color: '#7ab8ff', look: 'zoom' },
  radio: { name: 'Radio', color: '#9ae0a0' },
  civ: { name: 'Passer-by', color: '#d8d8d8' },
};
const S = SPOTS, X = STAR.x, Z = STAR.z;
// stage: [chapter, objective, goal [x, z, y?] or null]
const STAGES = [
  ['Fifteen years ago', 'Run! Lose the bullies — hide in the old shed behind the school', [S.shedIn[0], S.shedIn[1]]],
  ['Fifteen years ago', 'Talk to Iris', null],
  ['Fifteen years ago', 'Go home. Mom\'s making dinner', [S.living[0], S.living[1]]],
  ['Chapter 1: Late again', 'Joe\'s waiting for you outside the CCPD', [S.ccpdDoor[0], S.ccpdDoor[1] + 3]],
  ['Chapter 1: Late again', 'Investigate the jewellery break-in in the alley off Fifth', [S.alley[0], S.alley[1]]],
  ['Chapter 2: Jitters', 'Meet Iris at Jitters', [S.jitters[0], S.jitters[1]]],
  ['Chapter 2: Jitters', 'Go to the STAR Labs launch (the campus, north)', [S.podium[0], S.podium[1] - 4]],
  ['Chapter 3: The storm', 'A storm\'s rolling in. Get back to your lab, top floor of the CCPD', [S.lab[0], S.lab[1], S.lab[2]]],
  ['Chapter 4: The fastest man alive', 'Run through the lightning gates', null],
  ['Chapter 4: The fastest man alive', 'Push it: hold 40 m/s', null],
  ['Chapter 5: Iron Heights', 'Run to Iron Heights prison (far west) and see your dad', [S.ironVisit[0], S.ironVisit[1]]],
  ['Chapter 6: Cold front', 'Captain Cold is hitting an armoured truck on the river bridge', [S.bridge[0], S.bridge[1]]],
  ['Chapter 7: Storm warning', 'The Weather Wizard is tearing up Central City Park', [S.park[0], S.park[1]]],
  ['Chapter 8: Fire and ice', 'Cold and Heat Wave are holed up at the docks warehouse', [S.docks[0], S.docks[1]]],
  ['Chapter 9: The man in the lightning', 'Something\'s wrong at STAR Labs. Get to the Cortex', [S.cortex[0], S.cortex[1], S.cortex[2]]],
  ['Chapter 10: Zoom', 'Zoom is waiting on the roof of the tallest tower downtown. Run up the wall', [S.tower[0], S.tower[1], GY + TOWER_TOP + 1]],
  ['Central City', 'Free roam. Your friends are around the city — talk to them', null],
];
const GATES = [[-24, -72], [24, -72], [24, -24], [24, 24], [-24, 24], [-72, 24], [-72, -24], [-24, -24]];
const CASE = [['lock', 'The back-door lock'], ['boot', 'A boot print'], ['receipt', 'A torn receipt']];

export class STORY {
  constructor(F) { this.F = F; this.t = 0; }
  get st() { return this.F.state; }
  get stage() { return this.st.stage; }
  goal() { if (!this.F.here()) return null; const s = STAGES[Math.min(this.stage, STAGES.length - 1)]; if (this.stage === 8) { const g = GATES[this.st.gates || 0]; return g ? [g[0], g[1]] : null; } return s[2]; }
  kid() { return this.stage <= 2; }
  // Where the objective is right now, for the on-screen marker: a person, the next clue, a villain, or a place.
  marker() {
    const F = this.F, n = this.stage; if (!F.here()) return null;
    const who = (id, label) => { const a = F.actors.get(id); return a ? { x: a.pos.x, z: a.pos.z, y: a.pos.y + 2.2 * (a.scale || 1), label } : null; };
    const at = (s, label, y) => ({ x: s[0], z: s[1], y: (y ?? s[2] ?? F.groundY(s[0], s[1], GY + 3)) + 2, label });
    const foe = (kinds, label) => { const m = F.foes.find(f => kinds.includes(f.kind) && f.deadT < 0); return m ? { x: m.pos.x, z: m.pos.z, y: m.pos.y + 2.4, label: label || m.name } : null; };
    switch (n) {
      case 0: return at(S.shedIn, 'The old shed');
      case 1: return who('iris_kid', 'Iris');
      case 2: return at(S.allenDoor, 'Home');
      case 3: return who('joe', 'Joe West');
      case 4: { if (this.st.solved) return who('joe', 'Joe West');
        const c = F.clues.find(c => !this.st.clues[c.id]); return c ? { x: c.x, z: c.z, y: c.y + 1.3, label: c.label } : null; }
      case 5: return who('iris', 'Iris, at Jitters') || at(S.jitters, 'Jitters');
      case 6: return at(S.podium, 'STAR Labs launch');
      case 7: return at(S.lab, 'Your lab, CCPD top floor');
      case 8: { const g = GATES[this.st.gates || 0]; return g ? at(g, `Gate ${(this.st.gates || 0) + 1} of ${GATES.length}`) : null; }
      case 10: return who('henry', 'Dad, Iron Heights');
      case 11: return foe(['cold']) || at(S.bridge, 'The river bridge');
      case 12: return foe(['mardon'], 'Weather Wizard') || at(S.park, 'Central City Park');
      case 13: return foe(['cold', 'heat']) || at(S.docks, 'The docks warehouse');
      case 14: return this.st.seen.reveal ? foe(['reverse'], 'Reverse-Flash') : at(S.cortex, 'The Cortex, STAR Labs');
      case 15: return foe(['zoom']) || at(S.tower, 'Tower roof', GY + TOWER_TOP + 1);
    }
    return null;
  }
  setStage(n) { this.busy = false; this.st.stage = n; this.F.closeDialogue(); this.F.save(); this.F.clearFoes(); this.F.clearClues(); this.F.setGates([]); this.F.drawCase(null); this.F.el.meter.style.display = 'none'; this.stageSet = false; this.refresh(); }
  next() { this.setStage(this.stage + 1); }
  tp(x, z, y, yaw) { const p = this.F.ctx.player(); p.pos.set(x, y ?? this.F.groundY(x, z, GY + 3), z); p.vel.set(0, 0, 0); if (yaw !== undefined) p.yaw = yaw; }

  // ---- arriving, leaving ----
  enter() {
    this.stageSet = false; this.applyBody(true);
    if (this.stage === 0 && !this.st.seen.intro) this.tp(S.schoolYard[0] + 8, S.schoolYard[1] + 4);
    if (this.stage === 0 && !this.st.seen.intro) setTimeout(() => { if (this.stage === 0 && this.F.here()) this.intro(); }, 600);
    this.refresh();
  }
  leave() {
    const c = this.F.ctx; c.setScale(1);
    if (this.slowed) { c.player().runSpeed = null; this.slowed = false; } // (only our own slow walk: never a power's speed)
    if (this.skinned) { c.restoreSkin(); this.skinned = null; } if (this.gated) { c.restorePower(); this.gated = false; }
  }
  // Who you are: an eleven-year-old (small and slow), a grown man with no powers, then the Flash.
  applyBody(force) {
    const c = this.F.ctx, p = c.player(), kid = this.kid();
    c.setScale(kid ? 0.68 : 1);
    // before the strike you walk like a kid, then like a man; after it the Speed Force sets your speed (powers.js),
    // so hand it back once and never touch it again
    if (this.stage < 8) { p.runSpeed = kid ? [2.4, 3.6] : [4.0, 5.4]; this.slowed = true; }
    else if (this.slowed) { p.runSpeed = null; this.slowed = false; if (c.powerId() !== 'none') c.setPower(c.powerId()); }
    const want = this.stage < 8 ? (kid ? 'barry_kid' : 'barry') : null;
    if (want && (this.skinned !== want || force)) { c.setSkin(this.F.skin(want)); this.skinned = want; }
    if (!want && this.skinned) { c.restoreSkin(); this.skinned = null; }
    if (this.stage < 8 && c.powerId() !== 'none') { c.setPower('none'); this.gated = true; }
  }

  // ---- the people of each chapter ----
  refresh() {
    const F = this.F, n = this.stage; if (!F.here()) return;
    const [ch, tx] = STAGES[Math.min(n, STAGES.length - 1)]; F.setObjective(ch, n === 4 && this.st.solved ? 'Report what you found to Joe, at the mouth of the alley' : tx);
    if (this.stageSet === n) return; this.stageSet = n;
    F.dropAll(id => id.startsWith('cs_'));
    const say = (k, ...l) => async a => { for (const t of l) await F.say(k, t); };
    // civilians on the downtown sidewalks
    for (let i = 0; i < (n <= 2 ? 6 : 14); i++) { const lx = ((i * 5) % 7 - 3) * 48, lz = ((i * 3) % 5 - 2) * 48; if (lx > 60) continue; const a = F.actor('civ' + i, 'civ' + i, lx + 19, lz + (i % 2 ? 19 : -19)); a.wander = [lx, lz]; a.talk = this.civTalk(i); }
    if (n === 0) {
      F.actor('bully1', 'bully1', S.schoolYard[0] + 2, S.schoolYard[1] - 3, { scale: 0.74 }); F.actor('bully2', 'bully2', S.schoolYard[0] + 4, S.schoolYard[1] - 2, { scale: 0.74 }); F.actor('bully3', 'bully3', S.schoolYard[0] + 1, S.schoolYard[1] - 5, { scale: 0.72 });
    }
    if (n === 1) { const a = F.actor('iris_kid', 'iris_kid', S.shed[0] + 6, S.shed[1] + 3, { scale: 0.66 }); a.talk = () => this.talkIrisKid(); }
    if (n === 2) { const a = F.actor('iris_kid', 'iris_kid', S.shed[0] + 3, S.shed[1] + 4, { scale: 0.66 }); a.follow = true; a.talk = say('iris_kid', 'Go on, your mom\'s waiting. See you tomorrow, Barry!'); }
    if (n === 3) { const a = F.actor('joe', 'joe', S.ccpdDoor[0] + 2, S.ccpdDoor[1] + 3); a.talk = () => this.talkJoe1(); }
    if (n === 4) { this.caseClues(); const a = F.actor('joe', 'joe', S.alley[0] - 1, S.alley[1] + 19); a.talk = () => this.talkJoeReport(); F.actor('cop1', 'cop', S.alley[0] + 1.5, S.alley[1] + 18); }
    if (n === 5) { const a = F.actor('iris', 'iris', S.jitters[0] - 2, S.jitters[1] + 2, { from: GY + 3 }); a.talk = () => this.talkIris(); }
    if (n === 6) { F.actor('iris', 'iris', S.podium[0] + 3, S.podium[1] - 6); F.actor('wells', 'wells', S.podium[0], S.podium[1] + 1, { y: this.F.groundY(S.podium[0], S.podium[1], GY + 4) }); for (let i = 0; i < 10; i++) F.actor('crowd' + i, 'civ' + (i + 20), S.podium[0] - 9 + (i % 5) * 4.5, S.podium[1] - 5 - Math.floor(i / 5) * 3, { yaw: Math.PI }); }
    if (n >= 3) { const a = F.actor('henry', 'henry', S.ironVisit[0] - 3, S.ironVisit[1] - 4, { from: GY + 3 }); a.talk = n === 10 ? () => this.talkHenry() : say('henry', 'I\'m proud of you, slugger. Every day.'); }
    if (n >= 8) {
      const ci = F.actor('cisco', 'cisco', S.cortex[0] + 3, S.cortex[1] + 2, { y: S.cortex[2] }); ci.talk = () => this.talkCisco();
      const ca = F.actor('caitlin', 'caitlin', S.cortex[0] - 3, S.cortex[1] + 2, { y: S.cortex[2] }); ca.talk = say('caitlin', n < 11 ? 'Your cells regenerate faster than anything I\'ve seen. Eat something. A lot of something.' : 'Vitals look good. Try not to get frozen again, okay?');
      if (n < 14) { const w = F.actor('wells', 'wells', S.cortex[0], S.cortex[1] - 3, { y: S.cortex[2], pose: 'sit' }); w.talk = say('wells', n < 11 ? 'Speed is only the start, Barry. Learn to think as fast as you run.' : 'Every villain you face makes you faster. I am counting on it.'); }
      const j = F.actor('joe', 'joe', S.ccpdDoor[0] + 2, S.ccpdDoor[1] + 3); j.talk = say('joe', n < 16 ? 'Keep your head down out there, Barry. I mean it.' : 'Whole city\'s talking about a red streak. I tell \'em I\'ve never heard of him.');
      const ir = F.actor('iris', 'iris', S.jitters[0] - 2, S.jitters[1] + 2, { from: GY + 3 }); ir.talk = say('iris', n < 16 ? 'There\'s a red streak all over my blog\'s comments. You wouldn\'t know anything about that, would you?' : 'Coffee\'s on me. You saved the city. Again.');
    }
    if (n === 8) { this.st.gates = this.st.gates || 0; F.setGates(GATES.slice(this.st.gates)); }
    if (n === 11) { F.foe('cold', S.bridge[0], S.bridge[1] + 4, { from: GY + 6 }); }
    if (n === 12) { // over open lawn, not inside a tree: the nearest spot with clear air from the grass to well above his head
      const w = F.ctx.world(), clearAt = (x, z) => { for (let y = GY + 1; y <= GY + 8; y++) for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (w.isSolid(Math.floor(x) + dx, y, Math.floor(z) + dz)) return false; return true; };
      let sx = S.park[0], sz = S.park[1] + 14;
      search: for (let r = 0; r <= 24; r += 2) for (let a = 0; a < 16; a++) { const x = S.park[0] + Math.cos(a / 16 * 6.283) * r, z = S.park[1] + 14 + Math.sin(a / 16 * 6.283) * r; if (clearAt(x, z)) { sx = Math.floor(x) + 0.5; sz = Math.floor(z) + 0.5; break search; } }
      const m = F.foe('mardon', sx, sz, { y: GY + 4 }); F.mardonY = GY + 4; m.armed = false; this.mardonAt = [sx, sz];
    }
    if (n === 13) { F.foe('cold', S.docks[0] - 4, S.docks[1], { from: GY + 3 }); F.foe('heat', S.docks[0] + 4, S.docks[1], { from: GY + 3 }); }
    if (n === 14 && this.st.seen.reveal) this.rfFight();
    if (n === 15) { F.foe('zoom', S.tower[0] + 2, S.tower[1] + 2, { y: GY + TOWER_TOP + 1 }); }
  }
  civTalk(i) {
    const L = [['Morning! Mind the puddles.'], ['Did you hear thunder just now? Clear skies, too.'], ['They say STAR Labs is going to change everything.', 'My brother-in-law says it\'s going to blow us all up. He also says the moon is fake.'], ['Jitters does the best coffee in town.', 'Don\'t tell Big Belly I said that.'], ['My cousin swears she saw a red streak on Fifth.', 'Then her coffee was gone.']];
    return async a => { a.goal = null; for (const t of L[i % L.length]) await this.F.say('civ', t, { at: a }); };
  }

  // ---- per-frame chapter logic ----
  drive(dt, p) {
    const F = this.F, n = this.stage; this.t += dt;
    this.applyBody(false);
    if (F.ctx.cine() || F.dlg || this.busy) return;
    const g = this.goal(), at = (r, yr = 3) => g && Math.hypot(p.pos.x - g[0], p.pos.z - g[1]) < r && (g[2] === undefined || Math.abs(p.pos.y - g[2]) < yr);
    // civilians amble round their block
    for (const a of F.actors.values()) if (a.wander && !a.goal) { const [lx, lz] = a.wander, side = Math.floor(Math.random() * 4), t = Math.random() * 36 - 18; F.walkTo(a, lx + (side === 0 ? 19 : side === 1 ? -19 : t), lz + (side === 2 ? 19 : side === 3 ? -19 : t)); }
    if (n === 0) this.chase(dt, p);
    if (n === 2) { const ir = F.actors.get('iris_kid'); if (ir && ir.follow) { const d = ir.pos.distanceTo(p.pos); if (d > 2.5 && d < 30) F.walkTo(ir, p.pos.x + 1, p.pos.z + 1, d > 6); if (Math.hypot(p.pos.x - S.allenDoor[0], p.pos.z - S.allenDoor[1]) < 14) { ir.follow = false; F.walkTo(ir, S.west[0], S.west[1]); } } if (at(4)) this.nightScene(); }
    if (n === 4 && CASE.every(([id]) => this.st.clues[id]) && !this.st.solved && !this.deducing) this.deduce();
    if (n === 4) F.drawCase('CASE FILE — Rourke\'s Jewellers', CASE);
    if (n === 6 && at(7)) this.launchScene();
    if (n === 7 && at(3.5, 2)) this.strikeScene();
    if (n === 8) { const gi = this.st.gates || 0, gt = F.gates[0]; if (gt && Math.hypot(p.pos.x - gt.x, p.pos.z - gt.z) < 3.4 && Math.abs(p.pos.y + 1 - gt.y) < 4) { F.root.remove(gt.m); F.gates.shift(); this.st.gates = gi + 1; sfx('zap', { vol: 0.7 }); F.ctx.fx.burst(gt.x, gt.y, gt.z, [1, 0.85, 0.2], 24, 6); if (!F.gates.length) { F.ctx.toast('Every gate. Cisco is cheering in your ear.'); F.ctx.give('GOLD_INGOT', 3); this.next(); } } }
    if (n === 9) { const sp = p.speed || 0; F.el.meter.style.display = 'block'; F.el.meter.innerHTML = `${Math.round(sp)} m/s<small>${sp >= 40 ? 'HOLD IT' : 'FASTER'}</small>`; this.hold40 = sp >= 40 ? (this.hold40 || 0) + dt : 0; if (this.hold40 > 1.2) { F.el.meter.style.display = 'none'; this.mach(); } }
    if (n === 11 && at(30, 20) && !this.st.seen.cold) this.villainIntro('cold', 'cold');
    if (n === 12) { const m = F.foes[0]; if (m && !m.armed && at(40, 30)) { m.armed = true; this.villainIntro('mardon', 'mardon').then(() => F.startTwister(m)); } }
    if (n === 13 && at(25, 10) && !this.st.seen.heat) this.villainIntro('heat', 'heat');
    if (n === 14 && !this.st.seen.reveal && at(6, 3)) this.reveal();
    if (n === 15 && at(30, 6) && !this.st.seen.zoom) this.villainIntro('zoom', 'zoom');
    // villains wait for their intro before they fight
    for (const m of F.foes) if (!this.st.seen[{ cold: n === 13 ? 'heat' : 'cold', heat: 'heat', mardon: 'mardon', zoom: 'zoom', reverse: 'reveal' }[m.kind]]) m.t = Math.max(m.t, 1);
  }
  update(dt) { }

  // ================= chapter 0-2: Barry, eleven =================
  intro() {
    const F = this.F;
    return F.scene_('intro', async cs => {
      cs.card('CENTRAL CITY', 'Fifteen years ago', '#ffcf33');
      await F.shot(cs, 'drone_city', { x: 0, y: GY, z: 0, yaw: 0.4 }, {}, { dur: 6.5 }); cs.card(null);
      const p = F.ctx.player(), b = F.actors.get('bully1');
      const yaw = Math.atan2(p.pos.x - b.pos.x, p.pos.z - b.pos.z);
      await F.shot(cs, 'two_shot', { x: (p.pos.x + b.pos.x) / 2, y: p.pos.y, z: (p.pos.z + b.pos.z) / 2, yaw: yaw + Math.PI / 2 }, {}, { dur: 2.5 });
      cs.line('Tony', 'Hey, Allen! Where\'s the fire?', CAST.bully1.color); await cs.hold(2.2);
      cs.line('Barry', 'There\'s no fire. I\'m just going home.', CAST.kbarry.color); await cs.hold(2.2);
      cs.line('Tony', 'Home\'s that way, nerd. Through us.', CAST.bully1.color); await cs.hold(2);
      cs.line('Barry', '(Okay. Okay. Don\'t panic. The old shed behind the school...)', '#b9d8ff'); await cs.hold(2.4);
      cs.line(null);
    }, { end: () => { this.chaseT = 0; F.ctx.toast('Run! (Hold sprint.) They\'re bigger, but you know a hiding place.'); } });
  }
  chase(dt, p) {
    const F = this.F; if (!this.st.seen.intro) return;
    this.chaseT = (this.chaseT || 0) + dt;
    for (const k of ['bully1', 'bully2', 'bully3']) {
      const b = F.actors.get(k); if (!b) continue;
      if (b.laughT > 0) { b.laughT -= dt; b.goal = null; continue; }
      b.walkSpeed = 3.25 + (k === 'bully1' ? 0.15 : 0); F.walkTo(b, p.pos.x, p.pos.z, true);
      const d = Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z);
      if (d < 1.1 && this.chaseT > 2) { // caught: a shove, a laugh, and a head start again
        const dx = (p.pos.x - b.pos.x) / d, dz = (p.pos.z - b.pos.z) / d; p.vel.x += dx * 7; p.vel.z += dz * 7; p.vel.y = 4;
        for (const kk of ['bully1', 'bully2', 'bully3']) { const o = F.actors.get(kk); if (o) o.laughT = 2.2; }
        sfx('hurt', { vol: 0.6 }); F.ctx.shake(0.2); F.ctx.toast(['"Ha! Nice one, Flash!" — they shove you down.', '"Too slow, Allen!"', 'Shoved into the dirt. Get up. Keep going.'][Math.floor(Math.random() * 3)]);
      }
    }
    if (Math.hypot(p.pos.x - S.shedIn[0], p.pos.z - S.shedIn[1]) < 2.4) {
      F.ctx.toast('You squeeze into the shed and hold your breath...');
      for (const k of ['bully1', 'bully2', 'bully3']) { const b = F.actors.get(k); if (b) { b.walkSpeed = 1.6; F.walkTo(b, S.school[0] + 10, S.school[1] - 20); } }
      setTimeout(() => { if (this.stage === 0) { for (const k of ['bully1', 'bully2', 'bully3']) F.drop(k); this.next(); F.ctx.toast('Their voices fade. Someone knocks on the shed door.'); } }, 2500);
      this.busy = true; // (between chapters while they walk off)
    }
  }
  async talkIrisKid() {
    const F = this.F;
    await F.say('iris_kid', 'Barry? You can come out. They\'re gone. I watched the whole thing from the swings.');
    const a = await F.ask('kbarry', 'What do you say?', ['They\'d have flattened me if I\'d stayed.', 'I wasn\'t hiding. I was... thinking.']);
    if (a === 0) await F.say('iris_kid', 'Running away isn\'t the same as losing. You got away, didn\'t you? That\'s winning.');
    else await F.say('iris_kid', 'Thinking. In a shed. With spiders. Sure you were.');
    await F.say('iris_kid', 'You\'re fast, you know. Faster than you think. You just keep looking behind you.');
    const b = await F.ask('kbarry', 'What do you say?', ['Thanks, Iris.', 'Race you to my house?']);
    if (b === 1) await F.say('iris_kid', 'You\'re on! Loser has to eat my dad\'s meatloaf.');
    else await F.say('iris_kid', 'Come on. Your mom\'s making dinner. I\'ll walk you halfway.');
    this.next();
  }
  nightScene() {
    const F = this.F, L = S.living, liv = { x: L[0] + 0.5, y: F.groundY(L[0], L[1], GY + 3), z: L[1] + 0.5 };
    this.tp(liv.x - 3, liv.z + 2, liv.y, 0);
    return F.scene_('night', async cs => {
      const nora = F.actor('cs_nora', 'nora', liv.x + 1.2, liv.z, { y: liv.y }), henry = F.actor('cs_henry', 'henry', liv.x - 1.2, liv.z, { y: liv.y });
      F.lookAt(nora, liv.x - 3, liv.z + 2); F.lookAt(henry, liv.x - 3, liv.z + 2);
      cs.card('THAT NIGHT', '', '#e88a8a');
      await F.shot(cs, 'est_crane', { x: S.allen[0], y: GY, z: S.allen[1], yaw: Math.PI }, {}, { dur: 4 }); cs.card(null);
      await F.shot(cs, 'two_shot', { x: liv.x, y: liv.y, z: liv.z, yaw: Math.PI }, {}, { dur: 0.1 });
      cs.line('Nora Allen', 'There\'s my boy. Did school treat you all right today?', CAST.nora.color); await cs.hold(2.8);
      cs.line('Barry', 'It was fine. Mostly.', CAST.kbarry.color); await cs.hold(2);
      cs.line('Henry Allen', '"Mostly." I know that word, kiddo. I\'ve used it on your mother for years.', CAST.henry.color); await cs.hold(3);
      cs.line('Nora Allen', 'Wash up. And Barry... whoever it was, they don\'t get to decide who you are.', CAST.nora.color); await cs.hold(3.2);
      cs.line(null); cs.title('Later that night'); await cs.hold(2); cs.title(null);
      // the blurs: red and yellow lightning circling Nora. We never see what happens. Only Barry's eyes, and the light.
      F.drop('cs_henry'); nora.faceTo = null;
      const y = F.actor('cs_blurY', 'reverse', liv.x, liv.z, { y: liv.y }), r = F.actor('cs_blurR', 'flash', liv.x, liv.z, { y: liv.y });
      const sfY = this.sfFor(y, 'speed:reverseflash', [1, 0.15, 0.1]), sfR = this.sfFor(r, 'speed', [1, 0.85, 0.2]);
      sfx('thunder'); F.ctx.flash(0.6); F.ctx.shake(0.5);
      cs.line('Nora Allen', 'Barry — stay back! Go!', CAST.nora.color);
      await F.shot(cs, 'swirl', { x: liv.x, y: liv.y, z: liv.z, yaw: 0 }, { blurY: y, blurR: r });
      sfx('thunder'); F.ctx.flash(1);
      cs.line(null); F.drop('cs_blurY'); F.drop('cs_blurR'); F.drop('cs_nora'); sfY.dispose(); sfR.dispose();
      // a blur grabs Barry and sets him down twenty blocks away
      this.tp(96, 60, undefined, Math.PI);
      const p = F.ctx.player();
      await F.shot(cs, 'push_in', { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: Math.PI }, {}, { dur: 4 });
      cs.line('Barry', 'Mom...?', CAST.kbarry.color); await cs.hold(2.5); cs.line(null);
      cs.card('That night Nora Allen died.', 'Henry Allen was arrested for it. Barry was the only one who believed him.', '#e88a8a'); await cs.hold(4.5);
      cs.card('He never stopped looking', 'for the man in the lightning.', '#ffcf33'); await cs.hold(3.5); cs.card(null);
      cs.title('FIFTEEN YEARS LATER'); await cs.hold(3); cs.title(null);
    }, { again: true, end: () => { this.next(); this.applyBody(true); this.tp(S.plaza[0] + 4, S.plaza[1] + 12, undefined, 0); F.ctx.toast('Barry Allen, CSI. And very, very late.'); } });
  }
  sfFor(a, kind, color) { const F = this.F; a.sfKind = kind; a.sfColor = color; a.sf = new SpeedForce(F.scene, F.ctx.fx, F.ctx.after, {}); return a.sf; }
  rfFight() { const F = this.F; if (!F.foes.some(f => f.kind === 'reverse')) F.foe('reverse', S.starDoor[0], S.starDoor[1] + 18); }

  // ================= chapter 1-2: Barry the CSI =================
  async talkJoe1() {
    const F = this.F;
    await F.say('joe', 'Barry. You know what time it is?');
    const a = await F.ask('barry', 'What do you say?', ['Sorry, Joe. The bus was late.', 'I was up late with a case file.']);
    if (a === 0) await F.say('joe', 'You walk to work, son.');
    else { await F.say('joe', 'Your mom\'s case again.'); await F.say('joe', 'Barry... I know. I know. But it\'s been fifteen years. You can\'t keep living in that night.'); await F.ask('barry', 'What do you say?', ['My dad didn\'t do it, Joe.']); await F.say('joe', '...Not today. Today I need your eyes.'); }
    await F.say('joe', 'Break-in at Rourke\'s Jewellers, back of the alley off Fifth. The uniforms are trampling everything. Get in there before they wreck my crime scene.');
    await F.say('joe', 'Find me three things that tell me who and where. Then come and find me.');
    this.next();
  }
  caseClues() {
    const F = this.F, [ax, az] = S.alley, y = F.groundY(ax, az, GY + 3);
    F.clue('lock', ax - 1.97, y, az + 2.5, 'The back-door lock', ['The lock\'s been drilled, not picked. Three clean holes, all the same size.', 'Professionals. And they weren\'t worried about noise... like they knew the alarm wouldn\'t go off.']);
    F.clue('boot', ax + 0.5, y, az - 4, 'A boot print', ['A boot print in spilled grease. Heavy work boot, size eleven.', 'There\'s grey clay packed in the tread. River clay. You only get that down by the docks.']);
    F.clue('receipt', ax + 1.2, y, az + 9, 'A torn receipt', ['Half a receipt: two coffees, a box of drill bits... from the hardware stall on Pier 4.', 'Dated yesterday. Somebody went shopping for this job.']);
  }
  async deduce() {
    const F = this.F; this.deducing = true;
    await F.think('Okay. Three clues. What do they add up to?');
    for (;;) {
      const a = await F.ask('barry', 'Where is the crew working from?', ['Jitters, on Main', 'The old warehouse down at the docks', 'STAR Labs']);
      if (a === 1) { await F.think('River clay on the boot. Drill bits from Pier 4. They\'re working out of the docks.'); break; }
      await F.think(a === 0 ? 'No... nothing here says coffee shop. Except the coffees. Think about where they were bought.' : 'STAR Labs has better security than a drill. No. Look at the clay, and the receipt.');
    }
    for (;;) {
      const b = await F.ask('barry', 'And the alarm that never went off?', ['They cut the power to the block', 'Someone inside the shop switched it off', 'They were too fast for it']);
      if (b === 1) { await F.think('The lock was drilled after the alarm was already off. Someone gave them the code. Someone on the inside.'); break; }
      await F.think(b === 0 ? 'The lights in the shop were on all night. The power was fine.' : 'Too fast for an alarm? Nobody\'s that fast.');
    }
    this.st.solved = true; this.F.save(); this.deducing = false; F.ctx.toast('Case solved. Report to Joe at the end of the alley.');
    F.setObjective('Chapter 1: Late again', 'Report what you found to Joe');
  }
  async talkJoeReport() {
    const F = this.F;
    if (!this.st.solved) { await F.say('joe', 'Don\'t look at me. Look at the scene. Three things, Barry.'); return; }
    await F.say('joe', 'Talk to me. What\'ve you got?');
    await F.ask('barry', 'What do you say?', ['A crew working out of the docks. Pros. And somebody in the shop gave them the alarm code.']);
    await F.say('joe', '...From a lock, a boot and a scrap of paper.');
    await F.say('joe', 'That\'s good work, Barry. Real good. I\'ll send a car to Pier 4 and have a chat with Rourke\'s night manager.');
    await F.say('joe', 'Now get out of here. Iris is waiting on you at Jitters, and if you\'re late for her too, that\'s on you.');
    F.ctx.give('IRON_INGOT', 4); this.next();
  }
  async talkIris() {
    const F = this.F;
    await F.say('iris', 'There he is. I got your usual. I may have stolen a sip. Or four.');
    const a = await F.ask('barry', 'What do you say?', ['Joe put me on the jewellery job. I cracked it.', 'Sorry. I lost track of time.']);
    if (a === 0) await F.say('iris', 'Look at you, Mr. CSI. Dad pretends he isn\'t proud of you. He\'s terrible at pretending.');
    else await F.say('iris', 'You always lose track of time, Barry. One day you\'re going to be late for your own wedding.');
    await F.say('iris', 'Tonight\'s the night: Dr. Wells is switching on the particle accelerator. The whole city\'s going up to STAR Labs to watch. Come with me?');
    const b = await F.ask('barry', 'What do you say?', ['Wouldn\'t miss it.', 'A working particle accelerator? Obviously.']);
    if (b === 1) await F.say('iris', 'Down, nerd. I\'ll see you there.');
    else await F.say('iris', 'Good. Meet me by the stage on the lawn.');
    F.ctx.give('BREAD', 3); this.next();
  }
  launchScene() {
    const F = this.F;
    return F.scene_('launch', async cs => {
      const w = F.actors.get('wells'), ir = F.actors.get('iris');
      cs.card('STAR LABS', 'The particle accelerator launch', '#bfe2ff');
      await F.shot(cs, 'est_crane', { x: X, y: GY, z: Z + 30, yaw: Math.PI }, {}, { dur: 5 }); cs.card(null);
      if (w) { w.faceTo = [w.pos.x, w.pos.z - 10]; await F.shot(cs, 'push_in', { x: w.pos.x, y: w.pos.y, z: w.pos.z, yaw: Math.PI }, {}, { dur: 0.1 }); }
      cs.line('Harrison Wells', 'The future has a way of arriving faster than any of us expect.', CAST.wells.color); await cs.hold(3);
      cs.line('Harrison Wells', 'Tonight it arrives here, in Central City. Tonight, we switch it on.', CAST.wells.color); await cs.hold(3.2);
      cs.line('Harrison Wells', 'What it shows us, I cannot promise. Only that the world will not be the same tomorrow.', CAST.wells.color); await cs.hold(3.4);
      const p = F.ctx.player();
      if (ir) await F.shot(cs, 'two_shot', { x: (p.pos.x + ir.pos.x) / 2, y: p.pos.y, z: (p.pos.z + ir.pos.z) / 2, yaw: Math.atan2(ir.pos.x - p.pos.x, ir.pos.z - p.pos.z) + Math.PI / 2 }, {}, { dur: 0.1 });
      cs.line('Iris West', 'He makes it sound like magic.', CAST.iris.color); await cs.hold(2.4);
      cs.line('Barry', 'It\'s better than magic. It\'s real.', CAST.barry.color); await cs.hold(2.4);
      cs.line('Iris West', 'Go home before the rain starts, nerd. I\'m covering this for the blog.', CAST.iris.color); await cs.hold(2.6); cs.line(null);
    }, { end: () => { this.next(); F.ctx.toast('Thunder rolls in from the river.'); } });
  }
  strikeScene() {
    const F = this.F, lab = S.lab;
    return F.scene_('strike', async cs => {
      const fx = F.ctx.fx;
      cs.line('Radio', '...STAR Labs reports a failure in the accelerator. Evacuate the campus — I repeat —', CAST.radio.color);
      await F.shot(cs, 'shockwave', { x: X, y: GY, z: Z, yaw: 0 }, {}, { dur: 2.2 });
      sfx('explosion'); F.ctx.flash(1); F.ctx.shake(0.8);
      for (let i = 0; i < 4; i++) setTimeout(() => fx.shell(X, GY + 14, Z, [1, 0.6, 0.3], 60 + i * 40, 1.6, 0.25), i * 250);
      await cs.hold(5.4); cs.line(null);
      const p = F.ctx.player(); this.tp(lab[0] + 0.5, lab[1] + 0.5, lab[2], Math.PI);
      await F.shot(cs, 'dolly_zoom', { x: p.pos.x, y: p.pos.y, z: p.pos.z, yaw: 0 }, {}, { dur: 2.2 });
      fx.bolt(new THREE.Vector3(p.pos.x, p.pos.y + 14, p.pos.z), new THREE.Vector3(p.pos.x, p.pos.y + 1, p.pos.z), [1, 0.95, 0.6], 0.6, 1.2, 4);
      sfx('thunder'); sfx('zap'); F.ctx.flash(1.4); F.ctx.shake(1);
      await cs.hold(1.3);
      cs.title('NINE MONTHS LATER'); await cs.hold(3); cs.title(null);
      // waking up in the STAR Labs med bay
      const mb = S.medbay; this.tp(mb[0] + 0.5, mb[1] + 0.5, mb[2], 0);
      const pp = F.ctx.player();
      F.hideMe = true; const ci = F.actor('cs_cisco', 'cisco', pp.pos.x + 1.3, pp.pos.z - 2.6, { y: mb[2] }), ca = F.actor('cs_caitlin', 'caitlin', pp.pos.x - 1.3, pp.pos.z - 2.6, { y: mb[2] });
      F.lookAt(ci, pp.pos.x, pp.pos.z); F.lookAt(ca, pp.pos.x, pp.pos.z);
      await F.shot(cs, 'wake_up', { x: pp.pos.x, y: pp.pos.y, z: pp.pos.z, yaw: Math.PI }, {}, { dur: 3 });
      cs.line('Cisco Ramon', 'He\'s awake! Caitlin — he\'s awake! Dude!', CAST.cisco.color); await cs.hold(2.4);
      cs.line('Caitlin Snow', 'Easy. Don\'t sit up yet. You were in a coma for nine months.', CAST.caitlin.color); await cs.hold(3);
      cs.line('Barry', 'Nine... months?', CAST.barry.color); await cs.hold(1.8);
      cs.line('Caitlin Snow', 'Lightning went right through you. Your heart\'s been racing like a hummingbird\'s ever since.', CAST.caitlin.color); await cs.hold(3.2);
      const w = F.actor('cs_wells', 'wells', pp.pos.x, pp.pos.z - 3.6, { y: mb[2], pose: 'sit' }); F.lookAt(w, pp.pos.x, pp.pos.z);
      cs.line('Harrison Wells', 'Welcome back, Mr. Allen. Something extraordinary happened to you. Let\'s find out what.', CAST.wells.color); await cs.hold(3.4);
      cs.line(null);
    }, { end: () => { F.ctx.unlock(); this.next(); F.ctx.toast('You have the Speed Force. Sprint to run. Every speedster power is yours now.'); } });
  }

  // ================= chapters 4-5: learning to run =================
  async talkCisco() {
    const F = this.F, n = this.stage;
    if (n === 8) { await F.say('cisco', 'Okay, so. I put up lightning gates around downtown. Run through all eight. In order. Try not to hit a laundry truck.'); await F.say('cisco', 'I\'ll be watching from here. With snacks.'); return; }
    if (n === 9) { await F.say('cisco', 'Now open it up. I want to see 40 metres a second on my screen. Hold it there.'); return; }
    if (n >= 16) { await F.say('cisco', 'Free day? Wanna test the treadmill? I promise it only caught fire once.'); return; }
    await F.say('cisco', ['The bad guys don\'t stand a chance. Probably. Maybe.', 'I named everybody so far. You\'re welcome.'][n % 2]);
  }
  async mach() {
    const F = this.F; this.busy = true;
    await F.say('cisco', 'FORTY! He\'s holding forty! Caitlin, look at this!');
    await F.say('caitlin', 'Heart rate... fine. Completely fine. That should not be possible.');
    await F.say('cisco', 'You know what you need? A name. A good one. Something like... the Flash.');
    const a = await F.ask('barry', 'What do you say?', ['The Flash. I like it.', 'Let\'s not get carried away.']);
    if (a === 1) await F.say('cisco', 'Too late. It\'s on the suit. It\'s on everything.');
    F.ctx.give('DIAMOND', 2); this.setStage(10);
    await F.think('First, Dad. He should hear it from me — that I saw the lightning again.');
  }
  async talkHenry() {
    const F = this.F;
    await F.say('henry', 'Slugger. You look... different. Good different. Sit, sit.');
    const a = await F.ask('barry', 'What do you say?', ['Dad, I saw it again. The lightning. I\'m going to find him.', 'Something happened to me. I can\'t tell you yet.']);
    if (a === 0) await F.say('henry', 'Barry. Listen to me. Don\'t spend your life on my case.');
    else await F.say('henry', 'Then don\'t. Whatever it is, I can see it\'s good. That\'s enough for me.');
    await F.say('henry', 'Your mother would want you to live. Run, laugh, fall in love. Promise me.');
    await F.ask('barry', 'What do you say?', ['I can do both, Dad. I promise.']);
    await F.say('henry', 'That\'s my boy.');
    await F.say('radio', 'All units: armed robbery in progress on the river bridge. Reports of... freezing? Somebody\'s freezing the road.');
    F.ctx.give('GOLDEN_APPLE', 1); this.next();
  }

  // ================= villains =================
  villainIntro(id, kind) {
    const F = this.F, m = F.foes.find(f => f.kind === kind) || F.foes[0]; if (!m) return Promise.resolve();
    const L = {
      cold: [['cold', 'So this is the fastest man alive. I brought something to slow you down.'], ['cold', 'Here\'s the thing about speed, kid. Cold makes everything stop.']],
      mardon: [['mardon', 'My brother died the night that accelerator blew. You walked away with a gift.'], ['mardon', 'Let\'s see you outrun the sky.']],
      heat: [['heat', 'Snart told me about you. Said you were fast. I want to see if you\'re fireproof.'], ['cold', 'Hot and cold, Flash. Pick your poison.']],
      zoom: [['zoom', 'Faster. I came a long way to see how fast you are.'], ['zoom', 'And when I\'ve seen it... I\'m going to take it.']],
    }[id];
    const shot = { cold: 'orbit_hero', mardon: 'reveal', heat: 'two_shot', zoom: 'orbit_hero' }[id];
    return F.scene_(id, async cs => {
      cs.card(CAST[kind].name.toUpperCase(), '', CAST[kind].color);
      await F.shot(cs, shot, { x: m.pos.x, y: m.pos.y, z: m.pos.z, yaw: m.yaw + Math.PI }, {}, { dur: 2 });
      cs.card(null);
      for (const [k, t] of L) { cs.line(CAST[k].name, t, CAST[k].color); await cs.hold(3); }
      cs.line(null);
    });
  }
  foeDown(m) {
    const F = this.F, n = this.stage; sfx('slam'); F.ctx.shake(0.4);
    const left = F.foes.filter(f => f.deadT < 0).length;
    const lines = { cold: 'You\'re quick, kid. We\'ll see how quick when I bring a friend.', heat: 'This... isn\'t over...', mardon: 'The storm... always comes back...', zoom: 'Faster... than me...', reverse: 'This isn\'t over, Barry. It never is.' };
    F.ctx.toast(`${m.name}: "${lines[m.kind]}"`);
    if (left) return;
    setTimeout(() => {
      F.clearFoes();
      if (n === 11) { F.ctx.give('DIAMOND', 2); F.ctx.toast('Captain Cold is in a CCPD cell. For now.'); this.next(); }
      else if (n === 12) { F.ctx.give('GOLD_INGOT', 5); F.ctx.toast('The sky clears over the park.'); this.next(); }
      else if (n === 13) { F.ctx.give('DIAMOND', 3); this.next(); F.ctx.toast('Cisco: "Uh, Barry? Get back here. Something\'s really, really wrong with Dr. Wells."'); }
      else if (n === 14) { this.next(); F.ctx.toast('A black shape on the tallest tower downtown. Watching. Waiting.'); }
      else if (n === 15) this.finale();
    }, 1600);
  }
  reveal() {
    const F = this.F; this.busy = true;
    return F.scene_('reveal', async cs => {
      const c = S.cortex, w = F.actor('cs_wells', 'wells', c[0], c[1] - 3, { y: c[2], pose: 'sit' }), p = F.ctx.player();
      F.drop('wells'); F.lookAt(w, p.pos.x, p.pos.z);
      await F.shot(cs, 'push_in', { x: w.pos.x, y: w.pos.y, z: w.pos.z, yaw: Math.atan2(p.pos.x - w.pos.x, p.pos.z - w.pos.z) }, {}, { dur: 3 });
      cs.line('Harrison Wells', 'You always wondered who the man in the lightning was, Barry.', CAST.wells.color); await cs.hold(3);
      w.pose = null; sfx('zap'); F.ctx.flash(0.6); cs.shake = 0.6;
      cs.line('Harrison Wells', 'Every day in that chair was a day closer to this. I made you. I made the Flash.', CAST.wells.color); await cs.hold(3.4);
      F.drop('cs_wells'); const rf = F.actor('cs_rf', 'reverse', c[0], c[1] - 3, { y: c[2] }); F.lookAt(rf, p.pos.x, p.pos.z);
      sfx('thunder'); F.ctx.flash(1); F.ctx.shake(0.6);
      cs.card('REVERSE-FLASH', 'The man in the yellow suit', CAST.reverse.color);
      await F.shot(cs, 'dolly_zoom', { x: rf.pos.x, y: rf.pos.y, z: rf.pos.z, yaw: Math.atan2(p.pos.x - rf.pos.x, p.pos.z - rf.pos.z) }, {}, { dur: 3.5 });
      cs.card(null); cs.line('Reverse-Flash', 'Catch me if you can. Outside. Where there\'s room to run.', CAST.reverse.color); await cs.hold(2.8); cs.line(null);
    }, { end: () => { this.busy = false; this.tp(S.starDoor[0], S.starDoor[1] + 6); this.rfFight(); F.setObjective('Chapter 9: The man in the lightning', 'Defeat the Reverse-Flash. Wait for his vibrating hand to miss, then hit back'); } });
  }
  finale() {
    const F = this.F;
    F.scene_('finale', async cs => {
      cs.title('THE FLASH', 'Central City\'s fastest'); await F.shot(cs, 'drone_city', { x: 0, y: GY, z: 0, yaw: -0.6 }, {}, { dur: 6 }); cs.title(null);
      // the people who matter, together with him on the plaza
      const px = S.plaza[0] + 3, pz = S.plaza[1] + 10; this.tp(px, pz, undefined, Math.PI);
      const ir = F.actor('cs_iris', 'iris', px - 1.4, pz - 2.2), jo = F.actor('cs_joe', 'joe', px + 1.5, pz - 2.0);
      F.lookAt(ir, px, pz); F.lookAt(jo, px, pz); await cs.hold(0.3);
      cs.line('Iris West', 'Somebody\'s going to write the story of the red streak one day. Might as well be me.', CAST.iris.color); await cs.hold(3.2);
      cs.line('Joe West', 'Your mom would be proud of you, Barry. Your dad already is. So am I.', CAST.joe.color); await cs.hold(3.2);
      cs.line('Barry', 'My name is Barry Allen, and I\'m the fastest man alive.', CAST.barry.color); await cs.hold(3.2); cs.line(null);
    }, { end: () => { F.ctx.give('GOLDEN_APPLE', 3); F.ctx.give('DIAMOND', 5); this.setStage(16); this.tp(S.plaza[0] + 3, S.plaza[1] + 10); } });
  }
}
