// Rick's workshop on Junkhalo comes alive: when nobody is giving them orders, Rick welds at the bench, checks
// the portal-fluid vats, reads the dimension scanner and fires up the portal gate in the yard (a real portal:
// walk through it and you go wherever it's tuned to). Morty hauls scrap, sweeps, and pokes things he shouldn't.
// Whoever runs Rick and Morty runs this too; the sparks, lines and portal are shared with everyone.
import * as THREE from '../vendor/three.module.min.js';

const FY = 35;                                   // standing level in the garage yard
export const GATE = { x: -11, z: 1.5 };          // the arch's frame column; the portal opens just east of it
const GATE_DESTS = ['c137', 'cronen', 'moon', 'amora', 'glacia', 'verdant', 'ember', 'kessa', 'rubra'];
const pick = a => a[Math.floor(Math.random() * a.length)];

const LINES = {
  weld: ['*burp* Hold this. No, don\'t hold this.', 'Almost got it... a little more plutonic quarks...', 'This is gonna be either amazing or a crater.', 'Science, Morty. Sweet, sweet science.'],
  vats: ['Portal fluid\'s running low. Gotta go harvest some more.', 'Hm. This batch is a little cloudy. Eh, it\'s fine.'],
  scan: ['Scanning dimensions... boring, boring, cats with hands, boring.', 'Huh. There\'s a reality where I\'m a pickle. Weird. Hot.'],
  gate: d => [`Gate's open to ${d}. Jump in or don't, I'm not your dad.`, `Tuned it to ${d}. You've got about twenty seconds.`],
  haul: ['Aw geez, this scrap is h-heavy, Rick!', 'Where do you want this one?', 'I think this one\'s still... ticking?'],
  sweep: ['Somebody\'s gotta keep this place clean.', 'Why is there always goo everywhere?'],
  poke: ['W-what does this button do?', 'I-I\'m not touching anything! I swear!'],
};

export class Workshop {
  constructor(ctx) { this.ctx = ctx; this.job = { rick: null, morty: null }; this.wait = { rick: 3, morty: 5 }; this.gateT = 20; this.n = 0; }

  update(dt) {
    const c = this.ctx;
    this.gateT -= dt;
    if (c.dim() !== 'rick' || !c.playing() || c.cine()) { this.job.rick = this.job.morty = null; return; }
    for (const k of ['rick', 'morty']) {
      const m = c.findMob(k);
      if (!m || !c.runs(k) || c.away(k)) { this.job[k] = null; continue; }
      let J = this.job[k];
      if (J && J.cmd && m.cmd !== J.cmd) { this.job[k] = null; this.wait[k] = 8; continue; } // somebody gave them real orders
      if (!J) {
        if ((this.wait[k] -= dt) > 0 || (m.cmd && !m.cmd.done) || m.talkT > 0 || c.talking(k)) continue;
        J = this.job[k] = this.plan(k, m); if (!J) { this.wait[k] = 4; continue; }
      }
      c.hush(k); // keep their idle wandering out of the way while they work
      this.step(k, m, J, dt);
    }
  }

  plan(k, m) {
    if (k === 'rick') {
      const r = Math.random();
      if (this.gateT <= 0 && r < 0.4) { this.gateT = 70 + Math.random() * 50; return this.job_({ kind: 'gate', at: [GATE.x + 2.6, GATE.z], look: [GATE.x, GATE.z], dur: 2.2 }); }
      if (r < 0.65) { const x = pick([-4, -1, 2, 4]); return this.job_({ kind: 'weld', at: [x + 0.5, -9.4], look: [x + 0.5, -11], dur: 5 + Math.random() * 3 }); }
      if (r < 0.82) return this.job_({ kind: 'vats', at: [-4.4, -7.5], look: [-6, -7.5], dur: 3.5 });
      return this.job_({ kind: 'scan', at: [4.4, -7.5], look: [6, -7.5], dur: 3.5 });
    }
    const r = Math.random();
    if (r < 0.4) { const p = pick([[-11, 4.5], [-9, 9], [10, -8], [-12, -4]]); return this.job_({ kind: 'haul', route: [p, [1.5, -9.2]], look: [1.5, -11], dur: 1.6 }); }
    if (r < 0.7) return this.job_({ kind: 'sweep', route: [[pick([-3, 0, 3]), -4], [pick([-5, 5]), -6], [pick([-2, 2]), -3.5]], look: null, dur: 1.2 });
    return this.job_({ kind: 'poke', at: pick([[-4.4, -8.4], [4.4, -8.4]]), look: null, dur: 2.5 });
  }
  job_(o) { o.route = o.route || [o.at]; o.i = 0; o.t = 0; o.phase = 'walk'; o.cmd = null; o.said = false; return o; }

  step(k, m, J, dt) {
    const c = this.ctx;
    if (J.phase === 'walk') {
      if (!J.cmd) { const [x, z] = J.route[J.i]; J.cmd = m.cmd = { kind: 'walk', x, z, stop: 0.5, run: J.kind === 'haul' && J.i === 0 }; }
      if (!J.cmd.done) return;
      if (J.kind === 'haul' && J.i === 0) c.fxAt(m.pos.x, m.pos.y + 1, m.pos.z, 'smoke'); // picked it up
      if (++J.i < J.route.length) { J.cmd = null; if (J.kind === 'sweep') c.react(m, 'shrug'); return; }
      J.phase = 'work'; J.t = 0;
      if (J.look) J.cmd = m.cmd = { kind: 'face', x: J.look[0], z: J.look[1] };
      else J.cmd = null;
      return;
    }
    J.t += dt; m.cmd = J.cmd; // stay put (and facing the thing) while working
    if (J.cmd && J.cmd.done) J.cmd.t = 0, J.cmd.done = null;
    const ahead = (d = 1) => [m.pos.x + Math.sin(m.yaw) * d, m.pos.y + 1.1, m.pos.z + Math.cos(m.yaw) * d];
    if (!J.said && J.t > 0.4) { J.said = true; if (Math.random() < 0.5 || J.kind === 'gate') { const L = LINES[J.kind]; c.say(m, pick(typeof L === 'function' ? L(c.destName(J.dest = pick(GATE_DESTS))) : L)); } }
    switch (J.kind) {
      case 'weld':
        if ((J.fx = (J.fx || 0) - dt) <= 0) { J.fx = 0.18 + Math.random() * 0.2; const [x, y, z] = ahead(1.2); c.fxAt(x, y + 0.3, z, 'sparks', true); c.tone(900 + Math.random() * 700, 0.05, 'square', 0.012); }
        if (J.t > 2.5 && !J.reacted) { J.reacted = true; c.react(m, 'think'); }
        break;
      case 'vats': case 'scan':
        if (!J.reacted) { J.reacted = true; c.react(m, J.kind === 'vats' ? 'think' : 'point'); }
        if (J.kind === 'vats' && (J.fx = (J.fx || 0) - dt) <= 0) { J.fx = 0.7; const [x, y, z] = ahead(1.4); c.fxAt(x, y + 0.5, z, 'heal', true); }
        break;
      case 'gate':
        if (!J.fired && J.t > 0.8) { J.fired = true; c.react(m, 'point'); c.openGate(J.dest || pick(GATE_DESTS)); }
        break;
      case 'haul': if (!J.reacted) { J.reacted = true; c.fxAt(m.pos.x, m.pos.y + 0.5, m.pos.z - 1, 'smoke'); c.tone(120, 0.15, 'square', 0.03); } break;
      case 'poke': if (!J.reacted && J.t > 1) { J.reacted = true; c.react(m, 'facepalm'); const [x, y, z] = ahead(1.2); c.fxAt(x, y, z, 'sparks'); c.tone(200, 0.2, 'sawtooth', 0.03); } break;
    }
    if (J.t >= J.dur) { if (J.cmd) J.cmd.done = 'ok'; m.cmd = null; this.job[k] = null; this.wait[k] = 2 + Math.random() * 4; }
  }
}
export const gatePortal = () => ({ c: new THREE.Vector3(GATE.x + 1.05, FY + 2.7 / 2 - 0.1, GATE.z), n: new THREE.Vector3(1, 0, 0) });
