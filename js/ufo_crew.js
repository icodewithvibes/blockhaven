// UFO crews: five alien species, each with its own body, voice, way of moving and way of talking.
// Every crew member is built from the ship's seed, so every player in a room sees the same aliens.
// Bodies are rigged like mobs (root > inner > parts.legL/legR/armL/armR/head) so ufo.js can animate them.
import * as THREE from '../vendor/three.module.min.js';

// Small seeded random generator: the same seed gives the same crew on every computer.
export function seeded(seed) {
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.pick = l => l[Math.floor(r() * l.length)];
  return r;
}

const BOX = new THREE.BoxGeometry(1, 1, 1), SPH = new THREE.SphereGeometry(1, 18, 12), CYL = new THREE.CylinderGeometry(1, 1, 1, 10);
const MATS = new Map();
const lam = c => { const k = 'l' + c; if (!MATS.has(k)) MATS.set(k, new THREE.MeshLambertMaterial({ color: c })); return MATS.get(k); };
const shiny = c => { const k = 's' + c; if (!MATS.has(k)) MATS.set(k, new THREE.MeshPhongMaterial({ color: c, specular: 0xffffff, shininess: 90 })); return MATS.get(k); };
const glowM = c => { const k = 'g' + c; if (!MATS.has(k)) MATS.set(k, new THREE.MeshBasicMaterial({ color: c })); return MATS.get(k); };
const glassM = c => { const k = 'q' + c; if (!MATS.has(k)) MATS.set(k, new THREE.MeshPhongMaterial({ color: c, transparent: true, opacity: 0.22, specular: 0xffffff, shininess: 140, depthWrite: false })); return MATS.get(k); };
function bx(par, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) { const m = new THREE.Mesh(BOX, mat); m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); par.add(m); return m; }
function sp(par, r, mat, x, y, z, sx = 1, sy = 1, sz = 1) { const m = new THREE.Mesh(SPH, mat); m.scale.set(r * sx, r * sy, r * sz); m.position.set(x, y, z); par.add(m); return m; }
function cy(par, r, h, mat, x, y, z) { const m = new THREE.Mesh(CYL, mat); m.scale.set(r, h, r); m.position.set(x, y, z); par.add(m); return m; }
function pv(par, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); return g; }
// A bendy tentacle: a chain of pivots, each a little thinner. Returns the pivots so they can be waved.
function tentacle(par, n, len, r0, mat, x, y, z) {
  const segs = []; let p = pv(par, x, y, z);
  for (let i = 0; i < n; i++) { const r = r0 * (1 - i / (n + 1)); bx(p, r * 2, len, r * 2, mat, 0, -len / 2, 0); segs.push(p); p = pv(p, 0, -len, 0); }
  return segs;
}

// ---------- bodies ----------
const BUILD = {
  // Zetans: tall, slender greys with huge black eyes.
  grey(R, col) {
    const body = new THREE.MeshLambertMaterial({ color: col.skin, emissive: 0x111418 }), suit = lam(col.suit), eye = shiny('#050608');
    const o = rig();
    for (const s of [1, -1]) {
      const leg = o.parts[s > 0 ? 'legL' : 'legR'] = pv(o.inner, 0.11 * s, 0.82, 0);
      bx(leg, 0.12, 0.5, 0.12, suit, 0, -0.25, 0); bx(leg, 0.09, 0.36, 0.09, body, 0, -0.64, 0); bx(leg, 0.12, 0.05, 0.2, suit, 0, -0.81, 0.04);
      const arm = o.parts[s > 0 ? 'armL' : 'armR'] = pv(o.inner, 0.23 * s, 1.3, 0);
      bx(arm, 0.08, 0.34, 0.08, suit, 0, -0.17, 0); bx(arm, 0.06, 0.36, 0.06, body, 0, -0.5, 0);
      for (const f of [-1, 0, 1]) bx(arm, 0.02, 0.13, 0.02, body, f * 0.025, -0.73, 0.01 * f, f * 0.2, 0, 0);
    }
    bx(o.inner, 0.36, 0.5, 0.22, suit, 0, 1.06, 0); bx(o.inner, 0.38, 0.05, 0.24, glowM(col.glow), 0, 0.86, 0); bx(o.inner, 0.1, 0.1, 0.02, glowM(col.glow), 0, 1.18, 0.115);
    bx(o.inner, 0.06, 0.12, 0.06, body, 0, 1.36, 0);
    const head = o.parts.head = pv(o.inner, 0, 1.38, 0);
    sp(head, 0.24, body, 0, 0.27, -0.02, 1.15, 1.22, 1.1); sp(head, 0.12, body, 0, 0.09, 0.05, 1, 1, 1);
    const eL = sp(head, 0.095, eye, 0.105, 0.25, 0.19, 1.45, 0.7, 0.55), eR = sp(head, 0.095, eye, -0.105, 0.25, 0.19, 1.45, 0.7, 0.55);
    eL.rotation.z = 0.4; eR.rotation.z = -0.4; o.parts.eyes = [eL, eR];
    bx(head, 0.06, 0.008, 0.01, lam('#5a6068'), 0, 0.06, 0.16);
    return { ...o, h: 1.76, mat: body };
  },
  // Gloopians: a friendly blob with one eye on a stalk.
  blorb(R, col) {
    const body = new THREE.MeshPhongMaterial({ color: col.skin, emissive: col.dark, transparent: true, opacity: 0.86, shininess: 80, specular: 0xffffff });
    const o = rig(), blob = o.parts.blob = pv(o.inner, 0, 0, 0);
    sp(blob, 0.48, body, 0, 0.5, 0, 1, 0.92, 0.95); sp(blob, 0.16, glowM(col.glow), 0, 0.46, 0); sp(blob, 0.06, glowM(col.glow), 0.14, 0.62, 0.1); sp(blob, 0.05, glowM(col.glow), -0.16, 0.36, -0.08);
    for (const s of [1, -1]) {
      const leg = o.parts[s > 0 ? 'legL' : 'legR'] = pv(o.inner, 0.2 * s, 0.16, 0); sp(leg, 0.13, body, 0, -0.06, 0.02, 1, 0.7, 1.2);
      const arm = o.parts[s > 0 ? 'armL' : 'armR'] = pv(o.inner, 0.43 * s, 0.6, 0); sp(arm, 0.11, body, 0, -0.2, 0, 1, 2.4, 1);
    }
    sp(blob, 0.16, lam('#2a1a10'), 0, 0.42, 0.42, 1.2, 0.35, 0.5); // mouth
    const head = o.parts.head = pv(o.inner, 0, 0.92, 0);
    cy(head, 0.045, 0.36, body, 0, 0.18, 0);
    sp(head, 0.15, lam('#f4f4f0'), 0, 0.42, 0); sp(head, 0.08, lam(col.iris), 0, 0.43, 0.1, 1, 1, 0.6); sp(head, 0.045, lam('#050505'), 0, 0.43, 0.145, 1, 1, 0.5);
    return { ...o, h: 1.4, mat: body };
  },
  // Kr'tak: four-armed insect warriors.
  krill(R, col) {
    const body = new THREE.MeshPhongMaterial({ color: col.skin, emissive: 0x101010, shininess: 70, specular: 0x88aacc }), dark = lam(col.suit), eyeM = glowM(col.glow);
    const o = rig();
    for (const s of [1, -1]) {
      const leg = o.parts[s > 0 ? 'legL' : 'legR'] = pv(o.inner, 0.14 * s, 0.9, -0.05);
      bx(leg, 0.11, 0.48, 0.11, body, 0, -0.2, 0.08, 0.45); bx(leg, 0.07, 0.48, 0.07, dark, 0, -0.62, 0.02, -0.4); bx(leg, 0.14, 0.04, 0.22, dark, 0, -0.88, 0.05);
      const arm = o.parts[s > 0 ? 'armL' : 'armR'] = pv(o.inner, 0.21 * s, 1.42, 0.03);
      bx(arm, 0.08, 0.42, 0.08, body, 0, -0.21, 0); bx(arm, 0.04, 0.46, 0.1, lam('#e8e0c8'), 0, -0.6, 0.06, 0.25);
      const arm2 = o.parts[s > 0 ? 'arm2L' : 'arm2R'] = pv(o.inner, 0.17 * s, 1.17, 0.06);
      bx(arm2, 0.06, 0.34, 0.06, body, 0, -0.17, 0); bx(arm2, 0.03, 0.22, 0.05, dark, 0, -0.42, 0.02);
    }
    bx(o.inner, 0.32, 0.46, 0.24, body, 0, 1.2, 0.02); bx(o.inner, 0.26, 0.12, 0.26, dark, 0, 0.98, 0); sp(o.inner, 0.22, dark, 0, 0.95, -0.28, 1, 0.8, 1.55);
    for (let k = 0; k < 3; k++) bx(o.inner, 0.34, 0.03, 0.25, dark, 0, 1.08 + k * 0.12, 0.03);
    const head = o.parts.head = pv(o.inner, 0, 1.48, 0.04);
    sp(head, 0.15, body, 0, 0.12, 0.05, 1.05, 0.95, 1.5); sp(head, 0.07, eyeM, 0.11, 0.17, 0.12, 1, 1.3, 1); sp(head, 0.07, eyeM, -0.11, 0.17, 0.12, 1, 1.3, 1);
    o.parts.mandL = pv(head, 0.05, 0.04, 0.22); bx(o.parts.mandL, 0.03, 0.03, 0.13, dark, 0, 0, 0.06, 0, -0.3);
    o.parts.mandR = pv(head, -0.05, 0.04, 0.22); bx(o.parts.mandR, 0.03, 0.03, 0.13, dark, 0, 0, 0.06, 0, 0.3);
    o.parts.antL = pv(head, 0.05, 0.25, 0.12); bx(o.parts.antL, 0.015, 0.36, 0.015, dark, 0, 0.18, 0); sp(o.parts.antL, 0.025, eyeM, 0, 0.37, 0);
    o.parts.antR = pv(head, -0.05, 0.25, 0.12); bx(o.parts.antR, 0.015, 0.36, 0.015, dark, 0, 0.18, 0); sp(o.parts.antR, 0.025, eyeM, 0, 0.37, 0);
    o.parts.antL.rotation.set(0.7, 0, -0.35); o.parts.antR.rotation.set(0.7, 0, 0.35);
    return { ...o, h: 1.9, mat: body };
  },
  // Cephalons: octopus artists in fishbowl helmets.
  octo(R, col) {
    const body = new THREE.MeshPhongMaterial({ color: col.skin, emissive: 0x140808, shininess: 60, specular: 0xffccff }), suit = lam(col.suit), gold = lam('#e8c04a');
    const o = rig();
    o.parts.legL = pv(o.inner, 0.1, 0.56, 0); o.parts.legR = pv(o.inner, -0.1, 0.56, 0);
    o.tents = [];
    for (const [p, x, z] of [[o.parts.legL, 0, 0], [o.parts.legR, 0, 0], [o.inner, 0.07, -0.1], [o.inner, -0.07, -0.1], [o.inner, 0, 0.08]]) {
      const segs = tentacle(p, 4, 0.14, 0.055, body, x, p === o.inner ? 0.56 : 0, z); o.tents.push(segs);
    }
    bx(o.inner, 0.34, 0.38, 0.24, suit, 0, 0.76, 0); bx(o.inner, 0.36, 0.06, 0.26, gold, 0, 0.6, 0);
    for (const y of [0.7, 0.8, 0.9]) bx(o.inner, 0.03, 0.03, 0.02, gold, 0, y, 0.125);
    bx(o.inner, 0.42, 0.08, 0.28, suit, 0, 0.94, 0); // shoulders / collar
    o.arms = [];
    for (const s of [1, -1]) { const arm = o.parts[s > 0 ? 'armL' : 'armR'] = pv(o.inner, 0.22 * s, 0.92, 0); o.arms.push(tentacle(arm, 4, 0.13, 0.045, body, 0, 0, 0)); }
    const head = o.parts.head = pv(o.inner, 0, 0.98, 0);
    sp(head, 0.27, body, 0, 0.36, -0.02, 1, 1.22, 1.05);
    for (const s of [1, -1]) { sp(head, 0.07, lam('#fff8e0'), 0.11 * s, 0.33, 0.21, 1, 1, 0.6); bx(head, 0.07, 0.025, 0.02, lam('#101010'), 0.11 * s, 0.33, 0.255); }
    o.face = []; for (let k = 0; k < 4; k++) o.face.push(tentacle(head, 3, 0.07, 0.025, body, (k - 1.5) * 0.06, 0.16, 0.17));
    sp(head, 0.46, glassM(0xbfe8ff), 0, 0.3, 0); cy(head, 0.3, 0.06, gold, 0, 0.0, 0);
    return { ...o, h: 1.75, mat: body };
  },
  // Vexbots: polite chrome robots with screen faces.
  bot(R, col) {
    const body = new THREE.MeshPhongMaterial({ color: col.skin, emissive: 0x0a0a0a, shininess: 110, specular: 0xffffff }), dark = lam(col.suit), eyeM = glowM(col.glow);
    const o = rig();
    for (const s of [1, -1]) {
      const leg = o.parts[s > 0 ? 'legL' : 'legR'] = pv(o.inner, 0.13 * s, 0.56, 0);
      bx(leg, 0.13, 0.46, 0.13, dark, 0, -0.23, 0); bx(leg, 0.17, 0.08, 0.26, body, 0, -0.52, 0.04); cy(leg, 0.06, 0.15, body, 0, -0.02, 0).rotation.z = Math.PI / 2;
      const arm = o.parts[s > 0 ? 'armL' : 'armR'] = pv(o.inner, 0.3 * s, 1.04, 0);
      sp(arm, 0.07, body, 0, 0, 0); bx(arm, 0.08, 0.42, 0.08, dark, 0, -0.24, 0); bx(arm, 0.04, 0.1, 0.1, body, 0.03, -0.49, 0); bx(arm, 0.04, 0.1, 0.1, body, -0.03, -0.49, 0);
    }
    bx(o.inner, 0.48, 0.5, 0.33, body, 0, 0.86, 0); bx(o.inner, 0.3, 0.24, 0.02, dark, 0, 0.9, 0.17);
    o.lights = []; for (let k = 0; k < 3; k++) o.lights.push(bx(o.inner, 0.05, 0.05, 0.02, glowM(['#ff5050', '#ffd040', '#50ff80'][k]).clone(), -0.08 + k * 0.08, 0.92, 0.182));
    const head = o.parts.head = pv(o.inner, 0, 1.12, 0);
    cy(head, 0.05, 0.08, dark, 0, 0.02, 0); bx(head, 0.42, 0.32, 0.32, body, 0, 0.2, 0); bx(head, 0.34, 0.22, 0.02, lam('#0a1218'), 0, 0.2, 0.165);
    o.parts.eyes = [bx(head, 0.07, 0.07, 0.01, eyeM, 0.08, 0.22, 0.177), bx(head, 0.07, 0.07, 0.01, eyeM, -0.08, 0.22, 0.177)];
    bx(head, 0.14, 0.02, 0.01, eyeM, 0, 0.13, 0.177);
    bx(head, 0.02, 0.2, 0.02, dark, 0.12, 0.45, 0); o.ant = sp(head, 0.04, glowM(col.glow).clone(), 0.12, 0.56, 0);
    for (const s of [1, -1]) cy(head, 0.06, 0.04, dark, 0.22 * s, 0.2, 0).rotation.z = Math.PI / 2;
    return { ...o, h: 1.5, mat: body };
  },
};
function rig() { const root = new THREE.Group(), inner = new THREE.Group(); root.add(inner); return { root, inner, parts: {} }; }

// Extra movement on top of the walk cycle: what makes each species move like itself.
const QUIRK = {
  grey(b, t, k, amt, ai) { const h = b.parts.head; h.rotation.z = Math.sin(t * 0.7 + k) * 0.12; const blink = (t * 0.4 + k * 0.37) % 1 < 0.03 ? 0.15 : 1; for (const e of b.parts.eyes) e.scale.y = 0.095 * 0.7 * blink; },
  blorb(b, t, k, amt, ai) {
    const sq = Math.sin(t * (6 + amt * 6) + k), bl = b.parts.blob; bl.scale.set(1 - sq * 0.05, 1 + sq * 0.08, 1 - sq * 0.05); b.inner.position.y += Math.abs(Math.sin(t * 6 + k)) * 0.12 * amt;
    b.parts.head.rotation.z = Math.sin(t * 2.3 + k) * 0.25; b.parts.head.rotation.x += Math.sin(t * 1.7 + k) * 0.15;
  },
  krill(b, t, k, amt, ai) {
    const c = Math.sin(t * (ai === 'fight' ? 18 : 5) + k) * 0.25; b.parts.mandL.rotation.y = -c; b.parts.mandR.rotation.y = c;
    b.parts.antL.rotation.x = 0.7 + Math.sin(t * 3.1 + k) * 0.12; b.parts.antR.rotation.x = 0.7 + Math.sin(t * 2.7 + k + 1) * 0.12;
    const a2 = ai === 'fight' ? -1.2 + Math.sin(t * 9) * 0.4 : ai === 'surrender' ? -2.6 : Math.sin(t * 1.4 + k) * 0.15 - 0.2;
    b.parts.arm2L.rotation.x = a2; b.parts.arm2R.rotation.x = ai === 'fight' ? -1.2 - Math.sin(t * 9) * 0.4 : a2;
  },
  octo(b, t, k, amt, ai) {
    b.tents.forEach((segs, i) => segs.forEach((s, j) => { s.rotation.x = Math.sin(t * 3 + i * 1.3 + j * 0.8 + k) * (0.18 + amt * 0.2); s.rotation.z = Math.cos(t * 2.4 + i + j) * 0.12; }));
    b.face.forEach((segs, i) => segs.forEach((s, j) => { s.rotation.x = Math.sin(t * 4 + i * 1.7 + j) * 0.3; }));
    b.arms.forEach((segs, i) => segs.forEach((s, j) => { if (j) s.rotation.x = Math.sin(t * 2.6 + i * 2 + j) * 0.25; }));
    b.parts.head.position.y = 0.98 + Math.sin(t * 2 + k) * 0.02;
  },
  bot(b, t, k, amt, ai) {
    const st = Math.floor(t * 0.7 + k * 0.3); if (st !== b.st && ai !== 'fight') { b.st = st; b.look = ((st * 2654435761 + k * 97) >>> 0) % 5 * 0.25 - 0.5; }
    b.parts.head.rotation.y += ((b.look || 0) - b.parts.head.rotation.y) * 0.35;
    b.ant.material.color.setRGB(...(Math.floor(t * 2 + k) % 2 ? [1, 0.25, 0.25] : [0.3, 0.3, 0.3]));
    b.lights.forEach((l, i) => { l.visible = Math.floor(t * 3 + i * 1.7 + k) % 3 !== 0; });
    b.inner.position.y += Math.abs(Math.sin(t * 8)) * 0.02 * amt;
  },
};

// Colour schemes per species (skin, suit/dark, glow, iris, emissive dark).
const COLS = {
  grey: [{ skin: '#b9c2cb', suit: '#2a3040', glow: '#6af0ff' }, { skin: '#9fb0a2', suit: '#30283c', glow: '#b880ff' }, { skin: '#c8c8d4', suit: '#1c2a2c', glow: '#7dff9a' }],
  blorb: [{ skin: '#5ee06a', dark: 0x0a3010, glow: '#e8ff6a', iris: '#2a8aff' }, { skin: '#ff7ad0', dark: 0x3a0a28, glow: '#fff0a0', iris: '#20c060' }, { skin: '#6ad8ff', dark: 0x0a2638, glow: '#ffffff', iris: '#ff8a20' }, { skin: '#ffb340', dark: 0x3a2008, glow: '#ff5a2a', iris: '#6a2aff' }],
  krill: [{ skin: '#6a3a8a', suit: '#2a1830', glow: '#7dff6a' }, { skin: '#2a7a6a', suit: '#10302a', glow: '#ffd23a' }, { skin: '#8a3028', suit: '#301010', glow: '#3ae0ff' }],
  octo: [{ skin: '#e0703a', suit: '#2a3a7a' }, { skin: '#a050d0', suit: '#6a1a2a' }, { skin: '#e04a6a', suit: '#1a4a3a' }, { skin: '#40a8c0', suit: '#4a2a10' }],
  bot: [{ skin: '#c8ced6', suit: '#3a4048', glow: '#5af0ff' }, { skin: '#d8b860', suit: '#40382a', glow: '#ff6a3a' }, { skin: '#8a9aaa', suit: '#2a2e36', glow: '#9aff5a' }],
};

// What each species is like. Their lines mix with the crew member's job and personality (ufo.js P).
// voice: [base pitch, wave, notes, step between notes, note length]
export const SPECIES = {
  grey: { name: 'Zetan', plural: 'Zetans', voice: [940, 'sine', 2, 1.18, 0.07],
    names: ['Zeta-7', 'Xen', 'Oolo', 'Ithra', 'Vex', 'Noor', 'Tal-9', 'Sere', 'Quill', 'Ayo'],
    about: 'A Zetan: grey skin, huge black eyes, very calm. We have studied your planet for four hundred years. We still do not understand why you punch trees.',
    greet: ['Greetings, specimen. We come in peace. Mostly peace.', 'Ah. A cube-being. Please hold still. This will not tickle.', '*stares with enormous black eyes* ...hello. We have been expecting you. Not you specifically. But someone.'],
    chat: ['*tilts its enormous head* ...fascinating.', 'We have watched your species for four centuries. You build a lot of dirt houses.', 'Do not be alarmed by the probe. It is decorative.', 'Our hobby is drawing circles in fields. It relaxes us.'],
    panic: ['This was not in the abduction manual!', 'Protocol! Where is the PROTOCOL?!'], fight: ['Initiating defensive probing.', 'Specimen is hostile. Adjusting tone to: angry.'],
    hit: ['Ow. Noted.', 'The specimen bites back. Writing that down.'], ride: ['Your flight pattern is... erratic. We approve.', 'Abduct that cow! No? Fine.', 'Fascinating. You are worse at this than Zorp.'],
    surrender: ['We yield. Please do not probe us back.'], ko: ['*a long, sad beeeep*'],
    q: ['Why do you abduct people?', 'Abduct is a strong word. We "borrow". We ask a few questions, we take a cheek swab, we give you a sticker. You got a sticker, yes?'] },
  blorb: { name: 'Gloopian', plural: 'Gloopians', voice: [210, 'sine', 3, 1.35, 0.11],
    names: ['Blib', 'Gloop', 'Squelch', 'Wibbles', 'Bloop', 'Smoosh', 'Plop', 'Jibbly', 'Oozie', 'Splat'],
    about: 'A Gloopian! I\'m a walking blob of friendly goo with one big eye. I eat almost anything, I hug everyone, and if you squish me I just... bounce back!',
    greet: ['HI!! *wobbles excitedly* You\'re so SQUARE! Can I hug you? I\'m going to hug you.', 'Ooh, a new friend! Do you taste like cube? Just asking.', '*jiggles* a VISITOR! everybody look! a visitor!'],
    chat: ['*jiggles happily*', 'I ate a bolt earlier. It was crunchy. Ten out of ten.', 'Hug count today: forty-seven. Want to make it forty-eight?', '*a small fish swims around inside it* ...that\'s Gerald. He lives here now.'],
    panic: ['*splats against the wall* AAAH!', 'I\'m too squishy for this!'], fight: ['GLOOP SMASH!', 'I\'ll absorb you! ...not really. But I\'ll TRY!'],
    hit: ['*squelch* hey!', 'that went right through me. rude.'], ride: ['WHEEEE *sloshes to the back*', 'my insides are on my outsides a little', 'again! AGAIN!'],
    surrender: ['*melts into a sad puddle* ok you win'], ko: ['*is now a puddle*'],
    q: ['Can I have a hug?', '*wraps all of itself around you* ...you\'re a little sticky now. That\'s how you know it was a good hug.'] },
  krill: { name: 'Kr\'tak', plural: 'Kr\'tak', voice: [1500, 'sawtooth', 3, 0.92, 0.035],
    names: ['Kr\'tak', 'Zzik', 'Thrax', 'Kesh\'ka', 'Vrik', 'Tchk', 'Sskar', 'Krell', 'Ixa', 'Chitt'],
    about: 'Kr\'tak. Four arms, one Hive, no fear. *click* We are warriors. Beat one of us fairly and we will respect you forever. Cheat and we will remember that forever too.',
    greet: ['*click click* You stand on a ship of the Kr\'tak Hive. Show honor, soft-cube.', 'A warrior of the square world. *clacks mandibles* We will see if you have honor.', '*all four arms cross* State your purpose, cube.'],
    chat: ['*sharpens a forearm blade on the console*', 'The Hive does not sleep. The Hive naps. Aggressively.', 'Honor is everything. Snacks are second.', '*click* ...I like your square head. It is a good shape for a helmet.'],
    panic: ['Retreat is... *click* ...strategic!', 'The Hive will hear of this!'], fight: ['FOR THE HIVE!', '*shrieks* Face me with honor!', 'Kr\'tak never flee!'],
    hit: ['A worthy strike. *click*', 'Hrrk! You have teeth, cube.'], ride: ['Faster, pilot. The Hive demands speed.', '*clacks approvingly*', 'You fly like a warrior. Or a fool. Same thing.'],
    surrender: ['You fought with honor. The ship is yours. *bows with all four arms*'], ko: ['*twitches*'],
    q: ['What does honor mean to the Hive?', 'Fight fair. Keep your word. Share the last snack. *click* The last one is the hardest.'] },
  octo: { name: 'Cephalon', plural: 'Cephalons', voice: [520, 'triangle', 3, 1.26, 0.09],
    names: ['Octavia', 'Inkle', 'Marquis Bloop', 'Calamara', 'Sir Tentaculus', 'Ottoline', 'Pomp', 'Bijou', 'Squirmond', 'Lady Siphon'],
    about: 'A Cephalon, darling. Eight arms, three hearts, one fishbowl. We breathe water, we paint with ink, and we treat every single moment like opening night.',
    greet: ['Oh, DARLING. A visitor! And so... angular. Welcome aboard, you dear little brick.', '*adjusts fishbowl helmet* Charmed, I\'m sure. Do mind the carpet.', 'A cube! In MY ship! How deliciously avant-garde.'],
    chat: ['*paints the starscape with three tentacles at once*', 'Space is my canvas, darling. Your planet is a rough sketch.', 'I once performed for the Emperor of Nebula Nine. He wept. I wept. The ink went everywhere.', '*gurgles in the helmet* ...pardon me.'],
    panic: ['Not the HELMET! Anything but the helmet!', '*squirts ink everywhere* DARLING, NO!'], fight: ['You\'ll regret crumpling my ensemble!', 'En garde, darling! All eight of me!'],
    hit: ['How DARE you, I\'m an ARTIST!', '*ink spurts* ...vulgar.'], ride: ['Darling, you drive like a hurricane. I adore it.', 'Mind my helmet! It\'s vintage!', 'More drama! Spin us!'],
    surrender: ['Fine, fine, take the wretched thing. I was redecorating anyway.'], ko: ['*a long, dramatic swoon*'],
    q: ['Will you paint me?', '*three tentacles blur across a canvas* ...there. A cube, sitting on a cube, dreaming of cubes. I call it "Brick, Interrupted." It\'s yours, darling. Hang it somewhere dramatic.'] },
  bot: { name: 'Vexbot', plural: 'Vexbots', voice: [880, 'square', 2, 1.5, 0.06],
    names: ['Unit-4', 'B0-B', 'K-11', 'Servo', 'Rivet', 'GL1-TCH', 'Bolt', 'Q-7', 'Sprocket', 'D3-NNY'],
    about: 'I AM A VEXBOT. A SERVICE ROBOT. I AM VERY POLITE AND VERY LITERAL. I CALCULATE THE ODDS OF THINGS GOING WRONG. THE ODDS ARE USUALLY HIGH.',
    greet: ['GREETINGS, ORGANIC. YOUR VISIT HAS BEEN LOGGED. PLEASE WIPE YOUR FEET.', 'BEEP. NEW LIFEFORM DETECTED. THREAT LEVEL: SQUARE.', 'HELLO. I HAVE PREPARED A WELCOME SPEECH. IT IS FOUR HOURS LONG. ...SKIPPING.'],
    chat: ['*whirrs* RUNNING DIAGNOSTICS. RESULT: STILL A ROBOT.', 'I HAVE CALCULATED THE MEANING OF LIFE. IT IS 0.0003% SNACKS.', 'ODDS OF THIS SHIP EXPLODING TODAY: LOW. ...LOWISH.', 'I DO NOT DREAM. BUT LAST NIGHT I DEFRAGMENTED, AND IT WAS NICE.'],
    panic: ['ERROR. ERROR. PANIC.EXE HAS STARTED.', 'DOES NOT COMPUTE! DOES NOT COMPUTE!'], fight: ['ENGAGING COMBAT SUBROUTINE.', 'YOU WILL NOW BE... MILDLY ZAPPED.'],
    hit: ['DAMAGE: 4%. ANNOYANCE: 100%.', 'OUCH.WAV'], ride: ['SPEED: EXCESSIVE. APPROVAL: ALSO EXCESSIVE.', 'MY GYROSCOPE IS CRYING.', 'RECALCULATING... RECALCULATING... WHEEEE.'],
    surrender: ['SURRENDER PROTOCOL ENGAGED. HAVE A NICE DAY.'], ko: ['*powers down with a sad boop*'],
    q: ['Tell me a joke.', 'WHY DID THE ROBOT GO ON VACATION? TO RECHARGE. ...HA. HA. HA. THAT IS MY ONLY JOKE. I HAVE TOLD IT 9,412 TIMES.'], loud: true },
};

// Which species fly which ship.
export const CREW_MIX = {
  saucer: [['grey', 5], ['blorb', 2], ['bot', 2]],
  cigar: [['octo', 4], ['grey', 2], ['blorb', 2], ['krill', 1], ['bot', 1]],
  triangle: [['krill', 6], ['bot', 2]],
  scout: [['blorb', 3], ['bot', 3], ['grey', 1]],
  halo: [['octo', 3], ['bot', 3], ['krill', 2]],
};
export function pickSpecies(R, type) { const l = CREW_MIX[type] || CREW_MIX.saucer, tot = l.reduce((a, b) => a + b[1], 0); let x = R() * tot; for (const [k, w] of l) { x -= w; if (x <= 0) return k; } return l[0][0]; }

let NEXT = 0;
// Build a crew body. It looks like a mob to the rest of the game (talking, speech bubbles, combat).
export function makeCrewBody(species, R) {
  const cols = COLS[species], col = cols[Math.floor(R() * cols.length)], b = BUILD[species](R, col);
  const s = 0.94 + R() * 0.12; b.root.scale.setScalar(s);
  const m = { type: 'alien', vid: 'ufocrew', id: 700000 + (NEXT++) * 7 + ['grey', 'blorb', 'krill', 'octo', 'bot'].indexOf(species), species,
    info: { h: b.h * s, w: 0.6, npc: true, hostile: false, name: SPECIES[species].name }, h: b.h * s, pos: new THREE.Vector3(), yaw: 0, deadT: -1,
    root: b.root, inner: b.inner, parts: b.parts, mat: b.mat, body: b, baseEm: b.mat.emissive.clone() };
  b.root.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return m;
}
export function quirk(m, t, k, amt, ai) { const q = QUIRK[m.species]; if (q) q(m.body, t, k, amt, ai); }
// Line in this species' voice (robots always shout).
export function voiced(species, text) { return SPECIES[species] && SPECIES[species].loud && text ? text.toUpperCase() : text; }
