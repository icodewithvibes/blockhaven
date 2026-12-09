// Character animation for the roaming hero bosses (worldbosses.js calls animateBoss right after pm.animate).
// The rig has already posed the model for this frame; this layer reshapes it so each boss moves like its character:
// Thragg's regal contempt, Omni-Man's hands on hips, Hulk's hunched stomp, Ghost Rider's dragged chain, Venom's
// prowl, Thor twirling Mjolnir, Goku's carefree float, and a signature version of every move they throw.
//
// How it works: the rig's result is read into one flat array of channels (rotations of the six parts, knee and elbow
// bends, the whole-body tilt and lift). The hero's function edits that array, and the result is written back. When the
// move or stage changes, the last output is cross-faded into the new one, so nothing ever snaps.
// Conventions (same as skin.js): arm x < 0 raises it forward (-PI is straight up), right arm z < 0 swings it out to the
// side (left arm mirrored), leg x < 0 lifts the thigh forward, bends are positive radians, tilt x > 0 leans forward.

import * as THREE from '../vendor/three.module.min.js';

const PI = Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const ramp = (t, a, b) => ease((t - a) / (b - a));
const mixv = (a, b, k) => a + (b - a) * k;
const wa = x => Math.abs(x) > PI * 1.5 ? Math.atan2(Math.sin(x), Math.cos(x)) : x;

// Channel layout.
const H = 0, BD = 3, RA = 6, LA = 9, RL = 12, LL = 15, KR = 18, KL = 19, ER = 20, EL = 21, TX = 22, TY = 23, TZ = 24, PY = 25, N = 26;
const PARTS = ['head', 'body', 'rightArm', 'leftArm', 'rightLeg', 'leftLeg'];

function read(pm, w) {
  const P = pm.parts;
  for (let i = 0; i < 6; i++) { const r = P[PARTS[i]].rotation; w[i * 3] = r.x; w[i * 3 + 1] = r.y; w[i * 3 + 2] = r.z; }
  const lo = n => P[n].userData.lower;
  w[KR] = lo('rightLeg') ? lo('rightLeg').rotation.x : 0; w[KL] = lo('leftLeg') ? lo('leftLeg').rotation.x : 0;
  w[ER] = lo('rightArm') ? -lo('rightArm').rotation.x : 0; w[EL] = lo('leftArm') ? -lo('leftArm').rotation.x : 0;
  const t = pm.tilt; w[TX] = t.rotation.x; w[TY] = t.rotation.y; w[TZ] = t.rotation.z; w[PY] = t.position.y;
}
function write(pm, w) {
  const P = pm.parts;
  for (let i = 0; i < 6; i++) P[PARTS[i]].rotation.set(w[i * 3], w[i * 3 + 1], w[i * 3 + 2]);
  const lo = n => P[n].userData.lower;
  if (lo('rightLeg')) { lo('rightLeg').rotation.set(w[KR], 0, 0); lo('leftLeg').rotation.set(w[KL], 0, 0); lo('rightArm').rotation.set(-w[ER], 0, 0); lo('leftArm').rotation.set(-w[EL], 0, 0); }
  pm.tilt.rotation.set(w[TX], w[TY], w[TZ]); pm.tilt.position.y = w[PY];
}

// ---------- tiny posing kit (k = how much of it, 0..1) ----------
const set = (w, i, x, y, z, k = 1) => { w[i] = mixv(w[i], x, k); w[i + 1] = mixv(w[i + 1], y, k); w[i + 2] = mixv(w[i + 2], z, k); };
const bend = (w, kr, kl, er, el, k = 1) => { w[KR] = mixv(w[KR], kr, k); w[KL] = mixv(w[KL], kl, k); w[ER] = mixv(w[ER], er, k); w[EL] = mixv(w[EL], el, k); };
const arms = (w, x, z, k = 1, er = null) => { set(w, RA, x, 0, -z, k); set(w, LA, x, 0, z, k); if (er !== null) { w[ER] = mixv(w[ER], er, k); w[EL] = mixv(w[EL], er, k); } };
// Lean the whole body forward by a, keeping the feet planted under it.
const hunch = (w, a) => { w[TX] += a; w[RL] -= a * 0.85; w[LL] -= a * 0.85; w[H] -= a * 0.7; };
// Crouch: bend the knees and sink.
const crouch = (w, d, scale = 1) => { w[KR] += d * 1.4; w[KL] += d * 1.4; w[RL] -= d * 0.7; w[LL] -= d * 0.7; w[TX] += d * 0.2; w[PY] -= d * 0.22 * scale; };
// Plant the feet wide apart.
const wide = (w, a) => { w[RL + 2] += a; w[LL + 2] -= a; };
const tremble = (w, T, a) => { const j = Math.sin(T * 53) * a, q = Math.sin(T * 41 + 1) * a; w[RA] += j; w[LA] -= q; w[H] += q * 0.5; w[TZ] += j * 0.15; };
const breathe = (w, T, a, rate = 1.6) => { const b = Math.sin(T * rate); w[RA + 2] -= b * a * 0.4; w[LA + 2] += b * a * 0.4; w[H] -= b * a * 0.3; w[PY] += b * a * 0.04; };
// Aim an arm by direction (model space: +x = the model's left, +y up, +z forward), given for the RIGHT arm; the left
// is mirrored. up = shoulder to elbow, fore = elbow to hand. Returns the Euler angles and the elbow bend.
const _E = new THREE.Euler(), _M = new THREE.Matrix4(), _X = new THREE.Vector3(), _Y = new THREE.Vector3(), _Z = new THREE.Vector3();
function aimArm(up, fore, left = false) {
  const m = left ? -1 : 1;
  _Y.set(-up[0] * m, -up[1], -up[2]).normalize(); // the arm's +y runs from the hand up to the shoulder
  const f = new THREE.Vector3(fore[0] * m, fore[1], fore[2]).normalize();
  const e = Math.acos(clamp(-_Y.dot(f), -1, 1)); // elbow bend
  _Z.copy(f).addScaledVector(_Y, -f.dot(_Y)); if (_Z.lengthSq() < 1e-6) _Z.set(0, 0, 1); _Z.normalize(); // bends toward local +z
  _X.crossVectors(_Y, _Z).normalize();
  _M.makeBasis(_X, _Y, _Z); _E.setFromRotationMatrix(_M, 'XYZ');
  return [_E.x, _E.y, _E.z, e];
}
const armPose = (up, fore) => ({ R: aimArm(up, fore), L: aimArm(up, fore, true) });
const putArms = (w, ap, k = 1) => { set(w, RA, ap.R[0], ap.R[1], ap.R[2], k); set(w, LA, ap.L[0], ap.L[1], ap.L[2], k); w[ER] = mixv(w[ER], ap.R[3], k); w[EL] = mixv(w[EL], ap.L[3], k); };
const AP = {
  hips: armPose([-0.55, -0.75, -0.3], [0.75, -0.35, 0.25]),
  back: armPose([-0.12, -0.85, -0.5], [0.95, 0.05, -0.25]),
  head: armPose([-0.65, 0.65, -0.25], [0.8, 0.25, -0.45]),
};
// Hands behind the back (regal) / on the hips (heroic) / folded across the chest (Viltrumite).
const behindBack = (w, k = 1) => putArms(w, AP.back, k);
const onHips = (w, k = 1) => putArms(w, AP.hips, k);
const folded = (w, k = 1) => { set(w, RA, -1.2, 0.1, 0.72, k); set(w, LA, -1.1, -0.1, -0.72, k); w[ER] = mixv(w[ER], 1.45, k); w[EL] = mixv(w[EL], 1.45, k); };
const fists = (w, k = 1, out = 0.28) => { set(w, RA, 0.12, 0, -out, k); set(w, LA, 0.12, 0, out, k); w[ER] = mixv(w[ER], 0.35, k); w[EL] = mixv(w[EL], 0.35, k); };
// A flying superman punch: body flat, the fist leading, the other arm swept back.
const flyPunch = (w, k, side = 1) => {
  const A = side > 0 ? RA : LA, O = side > 0 ? LA : RA;
  set(w, A, -PI + 0.1, 0, 0.06 * side, k); set(w, O, 0.55, 0, 0.3 * side, k);
  set(w, RL, 0.12, 0, 0.05, k); set(w, LL, 0.22, 0, -0.05, k); w[TX] = mixv(w[TX], 1.35, k); w[H] = mixv(w[H], -1.05, k);
  bend(w, 0.1, 0.3, side > 0 ? 0.05 : 0.6, side > 0 ? 0.6 : 0.05, k);
};
// One knee down, fist on the ground (the superhero landing).
const heroLand = (w, k) => {
  set(w, RL, -1.25, 0, 0.12, k); set(w, LL, 0.5, 0, -0.1, k); bend(w, 1.6, 2.1, 0.2, 0.5, k);
  set(w, RA, -0.6, 0, -0.15, k); set(w, LA, -0.3, 0, 0.5, k); w[TX] = mixv(w[TX], 0.45, k); w[PY] = mixv(w[PY], 0.9 - 0.42, k); w[H] = mixv(w[H], -0.4, k);
};
// Straight up, both arms raised overhead (a launch).
const launch = (w, k, fist = 1) => {
  set(w, RA, -PI + 0.05, 0, 0.1, k * fist); set(w, LA, 0.25, 0, 0.18, k); set(w, RL, 0.08, 0, 0.04, k); set(w, LL, 0.25, 0, -0.04, k);
  bend(w, 0.15, 0.6, 0.05, 0.4, k); w[TX] = mixv(w[TX], -0.08, k); w[H] = mixv(w[H], -0.5, k);
};
// Head-first dive, fists leading toward the ground.
const diveDown = (w, k) => {
  set(w, RA, -PI + 0.15, 0, 0.12, k); set(w, LA, -PI + 0.15, 0, -0.12, k); set(w, RL, 0.05, 0, 0.04, k); set(w, LL, 0.12, 0, -0.04, k);
  bend(w, 0.1, 0.25, 0.05, 0.05, k); w[TX] = mixv(w[TX], PI - 0.25, k); w[H] = mixv(w[H], -0.9, k);
};
// Stunned and wide open after a big move: bent over, hands on the knees, heaving.
const openPant = (w, T, k, heavy = 1) => {
  const b = Math.sin(T * 5.5);
  set(w, RA, -0.75, 0, -0.08, k); set(w, LA, -0.75, 0, 0.08, k); bend(w, 0.7, 0.7, 0.35, 0.35, k);
  set(w, RL, -0.55, 0, 0.14, k); set(w, LL, -0.55, 0, -0.14, k);
  w[TX] = mixv(w[TX], 0.75 + b * 0.06 * heavy, k); w[H] = mixv(w[H], -0.55 - b * 0.08, k); w[PY] = mixv(w[PY], 0.9 - 0.2 + b * 0.02, k); w[BD] = mixv(w[BD], 0.1, k);
};
// A roar to the sky: chest out, fists clenched and shaking at the sides.
const roarPose = (w, T, t, k, big = 1) => {
  const c = ramp(t, 0, 0.35), r = ramp(t, 0.3, 0.6) * k;
  set(w, RA, 0.25 - 0.5 * r * big, 0, -0.5 - 0.55 * r * big, c * k); set(w, LA, 0.25 - 0.5 * r * big, 0, 0.5 + 0.55 * r * big, c * k);
  bend(w, 0.35, 0.35, 1.5 - 0.6 * r, 1.5 - 0.6 * r, c * k); wide(w, 0.18 * c * k);
  w[H] -= (0.15 * c + 0.55 * r) * k; w[TX] -= 0.2 * r; w[PY] -= 0.06 * c * k; tremble(w, T, 0.05 * r * big);
};

// ---------- per-hero ----------
// c = { T: age, t: time in this stage, kind, stage, walk: 0..1 smoothed, spd, ph: stride phase, fly, ph3, n }
const HEROES = {
  thragg(w, st, c) {
    const { T, t, kind, stage } = c;
    if (!kind) {
      if (c.fly) { folded(w); w[H] -= 0.12; return; }
      if (st.calm) {
        // The Grand Regent strolls his land: hands clasped behind the back, chin high, a slow measured stride.
        behindBack(w); w[H] -= 0.16; w[TX] -= 0.04; w[BD + 1] += Math.sin(c.ph) * 0.06 * c.walk;
        w[RL] *= 0.85; w[LL] *= 0.85; breathe(w, T, 0.6, 1.1); return;
      }
      // Fighting stance: upright, contemptuous, one fist at the hip and the other hand still behind his back in phase 1.
      if (c.phase < 2) { set(w, LA, AP.back.L[0], AP.back.L[1], AP.back.L[2]); w[EL] = AP.back.L[3]; set(w, RA, -0.3, 0, -0.32); w[ER] = 1.2; }
      else { set(w, RA, -0.95, 0, -0.15); set(w, LA, -1.2, 0, 0.3); bend(w, w[KR], w[KL], 1.5, 1.7); }
      w[H] -= 0.1; breathe(w, T, 1, 1.6); return;
    }
    if (kind === 'combo') { if (c.phase < 2) { set(w, LA, AP.back.L[0], AP.back.L[1], AP.back.L[2], 0.9); w[EL] = mixv(w[EL], AP.back.L[3], 0.9); } w[TX] += 0.06; return; } // one-handed, as if you aren't worth both
    if (kind === 'dash') { // Regent's Blow
      if (stage === 'wind') { const k = ramp(t, 0, 0.4); set(w, RA, 0.85, 0, -0.35, k); set(w, LA, -1.5, 0, 0.15, k); bend(w, 0.6, 0.4, 1.5, 0.1, k); w[TY] -= 0.55 * k; crouch(w, 0.35 * k); w[H] += 0.1 * k; tremble(w, T, 0.03 * k); return; }
      if (stage === 'go') { flyPunch(w, 1, 1); return; }
      const k = 1 - ramp(t, 0.1, 0.6); flyPunch(w, k * 0.6, 1); set(w, RA, 0.3, 0, -0.4, 1 - k); w[ER] = mixv(w[ER], 0.8, 1 - k); return;
    }
    if (kind === 'kneel') { // Kneel Before Viltrum: both fists hauled overhead, then driven into the earth
      if (stage === 'wind') { const k = ramp(t, 0, 0.6); arms(w, -PI + 0.2, 0.15, k, 0.5); w[H] -= 0.4 * k; w[TX] -= 0.15 * k; w[PY] += 0.25 * k; bend(w, 0.4, 0.4, 0.5, 0.5, k); return; }
      if (stage === 'go') { const k = ramp(t, 0, 0.12); arms(w, -0.9, -0.15, 1, 0.1); heroLand(w, k); set(w, RA, -0.9, 0, 0.12); set(w, LA, -0.9, 0, -0.12); w[TX] += 0.35 * k; return; }
      const k = 1 - ramp(t, 0.2, 0.9); heroLand(w, k); return;
    }
    if (kind === 'dive' || kind === 'space' || kind === 'carry' || kind === 'spacefight') return VILTRUM_SKY(w, st, c);
    return COMMON(w, st, c);
  },

  omniman(w, st, c) {
    const { T, t, kind, stage } = c;
    if (!kind) {
      if (c.fly) { if (c.spd > 4) flyPunch(w, 0.7, 1); else { folded(w); w[H] -= 0.08; } return; } // hovers arms crossed, flies fist-first
      if (st.calm) { onHips(w); w[H] -= 0.1; w[TX] -= 0.05; w[BD + 1] += Math.sin(c.ph) * 0.05 * c.walk; breathe(w, T, 0.7, 1.2); return; }
      // Guard up like the boxer he is, bouncing slightly.
      set(w, RA, -1.25, 0, -0.05); set(w, LA, -1.45, 0, 0.2); bend(w, w[KR] + 0.2, w[KL] + 0.2, 1.9, 2.0); w[TY] -= 0.2; w[PY] += Math.abs(Math.sin(T * 4)) * 0.03; return;
    }
    if (kind === 'dash') { // Viltrumite Haymaker: the fist cocked way back behind the head, then a straight flying blow
      if (stage === 'wind') { const k = ramp(t, 0, 0.35); set(w, RA, -2.4, 0.3, -0.7, k); set(w, LA, -1.4, 0, 0.1, k); bend(w, 0.3, 0.5, 1.7, 0.2, k); w[TY] -= 0.7 * k; w[TX] -= 0.18 * k; tremble(w, T, 0.025 * k); return; }
      if (stage === 'go') { flyPunch(w, 1, 1); return; }
      flyPunch(w, 1 - ramp(t, 0.1, 0.6), 1); return;
    }
    if (kind === 'grab') { // Think, Mark! He catches you, holds you up at arm's length and pummels or flies off with you.
      if (stage === 'catch') { const k = ramp(t, 0, 0.12); set(w, LA, -1.6, 0, 0.12, k); w[EL] = mixv(w[EL], 0.15, k); set(w, RA, 0.4, 0, -0.3, k); w[TX] += 0.15 * k; return; }
      if (stage === 'throw') { const k = ramp(t, 0, 0.15); arms(w, -2.2 + 1.3 * k, 0.2, 1, 0.2); w[TX] += 0.35 * k; w[TY] += 0.4 * k; return; }
      // hold / up / down / pummel / think: the victim hangs from the left fist while the right hammers away
      set(w, LA, -1.75, 0, 0.08); w[EL] = 0.1;
      const beat = (t * 3.2) % 1, hit = beat < 0.35 ? ease(beat / 0.35) : 1 - ease((beat - 0.35) / 0.5);
      const pum = stage === 'hold' || stage === 'pummel' || stage === 'think';
      if (pum) { set(w, RA, 0.6 - 2.15 * hit, 0, -0.35 + 0.3 * hit); w[ER] = 1.8 - 1.6 * hit; w[TY] = mixv(w[TY], -0.15 + 0.4 * hit, 1); }
      else { set(w, RA, 0.45, 0, -0.3); w[ER] = 0.6; }
      if (stage === 'up') { w[TX] = -0.2; set(w, RL, 0.1, 0, 0.04); set(w, LL, 0.3, 0, -0.04); bend(w, 0.2, 0.7, w[ER], w[EL]); }
      if (stage === 'down') { w[TX] = 0.9; set(w, RL, 0.1, 0, 0.04); set(w, LL, 0.2, 0, -0.04); }
      if (stage === 'think') { w[H] += 0.15; w[H + 1] += Math.sin(T * 1.3) * 0.1; }
      return;
    }
    if (kind === 'cone') { // Sonic Clap: rises, arms flung back, then claps with the whole body behind it
      const lift = stage === 'wind' ? ramp(t, 0, 0.5) : stage === 'go' ? 1 : 1 - ramp(t, 0, 0.5);
      w[PY] += 0.35 * lift; w[RL] += 0.12 * lift; w[LL] += 0.25 * lift; w[KL] += 0.4 * lift;
      if (stage === 'wind') { const k = ramp(t, 0, 0.45); set(w, RA, -1.3, 0, -1.9, k); set(w, LA, -1.3, 0, 1.9, k); w[TX] -= 0.25 * k; w[H] -= 0.2 * k; tremble(w, T, 0.02 * k); }
      if (stage === 'go') { const k = ramp(t, 0, 0.06); set(w, RA, -1.5, 0, 0.32 * k - 1.9 * (1 - k)); set(w, LA, -1.5, 0, -0.32 * k + 1.9 * (1 - k)); w[TX] += 0.3 * k; bend(w, w[KR], w[KL], 0.1, 0.1); }
      return;
    }
    if (kind === 'dive' || kind === 'carry' || kind === 'spacefight') return VILTRUM_SKY(w, st, c);
    if (kind === 'combo') { w[TX] += 0.05; return; }
    return COMMON(w, st, c);
  },

  hulk(w, st, c) {
    const { T, t, kind, stage } = c;
    // Always hunched: the shoulders roll forward, the arms hang heavy, knees bent under the weight.
    const base = () => { hunch(w, 0.32); w[KR] += 0.3; w[KL] += 0.3; w[PY] -= 0.05; w[RA + 2] -= 0.22; w[LA + 2] += 0.22; w[ER] += 0.25; w[EL] += 0.25; };
    if (!kind) {
      base();
      if (st.calm || c.walk > 0.2) {
        // The stomp: arms swing big and late, the shoulders roll over each step, the head bobs low.
        const s = Math.sin(c.ph), wk = c.walk;
        w[RA] = w[RA] * 1.5 - 0.15; w[LA] = w[LA] * 1.5 - 0.15; w[TZ] += s * 0.09 * wk; w[BD + 1] += s * 0.12 * wk; w[H + 2] -= s * 0.06 * wk;
        w[RL + 2] += 0.08; w[LL + 2] -= 0.08; w[PY] -= Math.abs(Math.cos(c.ph)) * 0.05 * wk;
        breathe(w, T, 1.2, 1.4); return;
      }
      // Fight idle: fists balled and swinging, heaving shoulders, glaring from under the brow.
      const b = Math.sin(T * 2.6); set(w, RA, -0.25 + b * 0.05, 0, -0.5); set(w, LA, -0.25 - b * 0.05, 0, 0.5); w[ER] = 0.9; w[EL] = 0.9;
      w[PY] += b * 0.025; w[H] += 0.12; wide(w, 0.15); w[TX] += b * 0.03; return;
    }
    base();
    if (kind === 'cone') { // Thunderclap
      if (stage === 'wind') { const k = ramp(t, 0, 0.5); set(w, RA, -1.2, 0, -2.0, k); set(w, LA, -1.2, 0, 2.0, k); w[TX] -= 0.35 * k; w[H] -= 0.3 * k; wide(w, 0.2 * k); tremble(w, T, 0.04 * k); return; }
      if (stage === 'go') { const k = ramp(t, 0, 0.06); set(w, RA, -1.55, 0, 0.3 * k - 2 * (1 - k)); set(w, LA, -1.55, 0, -0.3 * k + 2 * (1 - k)); w[ER] = w[EL] = 0.1; crouch(w, 0.3 * k); w[TX] += 0.25 * k; return; }
      const k = 1 - ramp(t, 0.1, 0.5); set(w, RA, -1.55, 0, 0.3, k); set(w, LA, -1.55, 0, -0.3, k); return;
    }
    if (kind === 'volley') { // Boulder Toss: squat, dig in, heave it overhead, hurl it
      if (stage === 'wind') {
        const d = ramp(t, 0, 0.3), up = ramp(t, 0.4, 0.85);
        crouch(w, 0.6 * d * (1 - up)); arms(w, mixv(-0.9, -PI + 0.35, up), 0.35 * (1 - up) + 0.25 * up, 1, mixv(0.4, 1.0, up));
        w[TX] += 0.5 * d * (1 - up) - 0.35 * up; w[H] -= 0.3 * up; tremble(w, T, 0.04 * up); wide(w, 0.22); return;
      }
      if (stage === 'go') { const k = ramp(t, 0, 0.15); arms(w, mixv(-PI + 0.35, -0.6, k), 0.2, 1, mixv(1.0, 0.1, k)); w[TX] += mixv(-0.35, 0.55, k); w[RL] -= 0.4 * k; w[LL] += 0.3 * k; return; }
      return;
    }
    if (kind === 'dive') { // Mega Leap
      if (stage === 'wind') { DIVE_WIND(w, t, T, 1.4); return; }
      if (stage === 'up') { const k = ramp(t, 0, 0.12); launch(w, k, 0); arms(w, -PI + 0.2, 0.3, k, 0.3); w[TX] -= 0.1 * k; return; }
      if (stage === 'hang') { const k = ramp(t, 0, 0.3); arms(w, -PI + 0.2, 0.05, 1, mixv(0.3, 1.7, k)); bend(w, 1.8 * k, 1.8 * k, w[ER], w[EL]); set(w, RL, -1.2 * k, 0, 0.15); set(w, LL, -1.2 * k, 0, -0.15); w[TX] += 0.15; return; }
      if (stage === 'down') { arms(w, -PI + 0.15, 0.05, 1, 0.6); set(w, RL, -0.3, 0, 0.2); set(w, LL, -0.3, 0, -0.2); bend(w, 0.8, 0.8, 0.6, 0.6); w[TX] += 0.4; return; }
      const k = 1 - ramp(t, 0.25, 1.0); arms(w, -0.8, -0.1, k, 0.1); crouch(w, 0.9 * k); w[TX] += 0.5 * k; wide(w, 0.25 * k); return;
    }
    if (kind === 'dash') { // Gamma Charge: head down, shoulder first, arms pumping like pistons
      const k = stage === 'wind' ? ramp(t, 0, 0.4) : 1, s = Math.sin(T * 13);
      if (stage === 'wind') { crouch(w, 0.45 * k); set(w, RA, 0.7, 0, -0.4, k); set(w, LA, 0.7, 0, 0.4, k); w[TX] += 0.3 * k; w[H] += 0.25 * k; tremble(w, T, 0.03 * k); return; }
      if (stage === 'go') { hunch(w, 0.5); set(w, RA, -0.9 * s - 0.3, 0, -0.35); set(w, LA, 0.9 * s - 0.3, 0, 0.35); w[ER] = w[EL] = 1.3; set(w, RL, 0.9 * s - 0.4, 0, 0.1); set(w, LL, -0.9 * s - 0.4, 0, -0.1); w[KR] = 0.6 + 0.6 * Math.max(0, s); w[KL] = 0.6 + 0.6 * Math.max(0, -s); w[H] += 0.3; return; }
      return;
    }
    if (kind === 'wave') { // Ground Pound: both fists hammer the ground, again and again
      if (stage === 'wind') { const k = ramp(t, 0, 0.5); arms(w, -PI + 0.25, 0.1, k, 0.6); w[TX] -= 0.4 * k; w[H] -= 0.4 * k; w[PY] += 0.1 * k; return; }
      const beat = (t * 3) % 1, down = beat < 0.25 ? ease(beat / 0.25) : 1 - ease((beat - 0.35) / 0.6);
      arms(w, mixv(-PI + 0.25, -0.55, down), 0.1, 1, mixv(0.6, 0.15, down)); w[TX] += mixv(-0.4, 0.7, down); crouch(w, 0.55 * down); w[H] += 0.2 * down; return;
    }
    if (kind === 'roar') { roarPose(w, T, t, 1, 1.4); w[TX] -= 0.25; return; }
    return COMMON(w, st, c);
  },

  ghostrider(w, st, c) {
    const { T, t, kind, stage } = c;
    if (!kind) {
      // The chain hangs from the right fist and drags behind him; a loose, lurching stalk, the skull cocked.
      set(w, RA, 0.32 + Math.sin(c.ph) * 0.08 * c.walk, 0, -0.22); w[ER] = 0.25; w[LA] *= 0.6; w[LA + 2] += 0.12;
      w[H + 2] += 0.14; w[H] += 0.12; w[TZ] -= 0.05; w[BD + 1] -= 0.08; w[TX] += 0.06;
      if (!st.calm) { set(w, RA, -0.4 + Math.sin(T * 6) * 0.35, Math.cos(T * 6) * 0.25, -0.5); w[ER] = 0.6; w[H + 2] = Math.sin(T * 0.9) * 0.15; } // the chain twirls, ready
      return;
    }
    if (kind === 'cone') { // Chain Whip: whirled overhead, then cracked down across the body
      if (stage === 'wind') { const s = T * 14; set(w, RA, -PI + 0.3 + Math.sin(s) * 0.25, 0, -0.25 + Math.cos(s) * 0.3); w[ER] = 0.25; set(w, LA, 0.2, 0, 0.45); w[H] -= 0.15; wide(w, 0.15); w[TY] -= 0.25; return; }
      if (stage === 'go') { const k = ramp(t, 0, 0.1); set(w, RA, mixv(-PI + 0.3, -0.45, k), 0, mixv(-0.25, 0.75, k)); w[ER] = 0.1; w[TY] += 0.6 * k; hunch(w, 0.3 * k); w[RL] -= 0.35 * k; w[LL] += 0.3 * k; return; }
      const k = 1 - ramp(t, 0.1, 0.5); set(w, RA, -0.45, 0, 0.75, k); w[TY] += 0.6 * k; return;
    }
    if (kind === 'volley') { // Hellfire Skulls: hunched, an underhand hurl from the hip
      hunch(w, 0.25); w[H] += 0.2; return;
    }
    if (kind === 'rain') { // Hellfire Geysers: drops to a knee, slams a palm into the ground, then raises both hands as fire erupts
      if (stage === 'wind') { const k = ramp(t, 0, 0.25); heroLand(w, k); set(w, RA, -0.75, 0, -0.1, k); w[ER] = mixv(w[ER], 0.1, k); return; }
      const k = ramp(t, 0, 0.5), b = 1 - k; heroLand(w, b);
      arms(w, mixv(-0.75, -2.2, k), 0.6, k, 0.5); w[H] -= 0.35 * k; return;
    }
    if (kind === 'beam') { // Penance Stare: seizes you by the collar, leans in skull to face, trembling with fire
      const k = ramp(t, 0, 0.3); hunch(w, 0.3 * k); set(w, RA, -1.6, 0, 0.18, k); set(w, LA, -1.5, 0, -0.18, k); bend(w, 0.4, 0.3, 1.0, 1.0, k); w[H] += 0.15 * k; w[H + 2] = Math.sin(T * 1.7) * 0.1; tremble(w, T, 0.025 * k); return;
    }
    if (kind === 'roar') { roarPose(w, T, t, 1, 1); w[H + 2] += Math.sin(T * 7) * 0.12; return; }
    return COMMON(w, st, c);
  },

  venom(w, st, c) {
    const { T, t, kind, stage } = c;
    // A predator: low, knees deep, claws forward, the head weaving side to side.
    const prowl = (k = 1) => {
      hunch(w, 0.4 * k); crouch(w, 0.25 * k); wide(w, 0.12 * k);
      set(w, RA, -0.65 + Math.sin(c.ph) * 0.35 * c.walk, 0, -0.45, k); set(w, LA, -0.65 - Math.sin(c.ph) * 0.35 * c.walk, 0, 0.45, k); bend(w, w[KR], w[KL], 0.9, 0.9, k);
      w[H + 1] += Math.sin(T * 1.4) * 0.3 * k; w[H + 2] += Math.sin(T * 1.1) * 0.12 * k; w[TZ] += Math.sin(T * 1.4 + 0.5) * 0.05 * k; w[BD + 1] += Math.sin(c.ph) * 0.15 * c.walk;
    };
    if (!kind) { prowl(); if (!st.calm) { w[PY] += Math.sin(T * 3) * 0.02; w[ER] += Math.sin(T * 4) * 0.2; w[EL] -= Math.sin(T * 4) * 0.2; } return; }
    if (kind === 'dash') { // Symbiote Lunge: coils low, then springs through the air claws-first
      if (stage === 'wind') { const k = ramp(t, 0, 0.35); prowl(1); crouch(w, 0.45 * k); set(w, RA, 0.6, 0, -0.55, k); set(w, LA, 0.6, 0, 0.55, k); w[H] -= 0.25 * k; tremble(w, T, 0.02 * k); return; }
      if (stage === 'go') { set(w, RA, -2.6, 0, -0.3); set(w, LA, -2.6, 0, 0.3); bend(w, 0.3, 0.6, 0.5, 0.5); set(w, RL, 0.35, 0, 0.1); set(w, LL, 0.55, 0, -0.1); w[TX] = 1.15; w[H] = -0.9; return; }
      const k = 1 - ramp(t, 0, 0.45); prowl(1); crouch(w, 0.5 * k); set(w, RA, -0.7, 0, -0.2, k); set(w, LA, -0.7, 0, 0.2, k); return;
    }
    if (kind === 'grab') { // We Are Venom: tendrils lash out, yank you in, the jaws snap
      prowl(0.6);
      const k = ramp(t, 0, 0.12);
      if (stage === 'catch' || stage === 'wind') { arms(w, -1.65, -0.1, k, 0.05); w[TX] += 0.25 * k; return; }
      const bite = Math.max(0, Math.sin(t * 9)); arms(w, -1.25, -0.25, 1, 1.4); w[H] += -0.3 + bite * 0.6; w[TX] += 0.2 + bite * 0.15; tremble(w, T, 0.02); return;
    }
    if (kind === 'rain') { // Tendril Spikes: claws plunged into the ground, the whole body shuddering
      const k = ramp(t, 0, 0.2); prowl(1); crouch(w, 0.5 * k); arms(w, -0.95, 0.1, k, 0.2); w[TX] += 0.35 * k; w[H] -= 0.3 * k; tremble(w, T, 0.035 * k); return;
    }
    if (kind === 'volley') { prowl(0.5); return; }
    if (kind === 'roar') { prowl(0.4); roarPose(w, T, t, 1, 1.2); w[H] -= 0.25; return; }
    return COMMON(w, st, c);
  },

  thor(w, st, c) {
    const { T, t, kind, stage } = c;
    if (!kind) {
      if (st.calm) {
        // Twirls Mjolnir by its strap as he walks, chest out, the other arm swinging free.
        const s = T * 7; set(w, RA, -0.55 + Math.sin(s) * 0.25, 0, -0.32 + Math.cos(s) * 0.25); w[ER] = 1.0 + Math.sin(s + 1) * 0.25;
        w[LA] *= 1.2; w[H] -= 0.08; w[TX] -= 0.04; w[BD + 1] += Math.sin(c.ph) * 0.05 * c.walk; return;
      }
      // Hammer held ready at the shoulder, left hand open, sparks crawling over him.
      set(w, RA, -0.55, 0, -0.35); w[ER] = 1.9; set(w, LA, -0.75, 0, 0.45); w[EL] = 0.6; wide(w, 0.15); w[TY] -= 0.15; breathe(w, T, 1, 1.5);
      return;
    }
    if (kind === 'rain') { // Call the Storm: Mjolnir thrust to the sky, head back, lifted off his feet as the sky answers
      const k = stage === 'wind' ? ramp(t, 0, 0.5) : 1 - (stage === 'end' ? ramp(t, 0, 0.5) : 0);
      set(w, RA, -PI + 0.02, 0, -0.05, k); w[ER] = mixv(w[ER], 0, k); set(w, LA, -0.25, 0, 1.0, k); w[EL] = mixv(w[EL], 0.2, k);
      w[H] -= 0.5 * k; w[TX] -= 0.12 * k; w[PY] += 0.45 * k + Math.sin(T * 3) * 0.03 * k; set(w, RL, 0.15, 0, 0.08, k); set(w, LL, 0.3, 0, -0.06, k); bend(w, 0.2, 0.5, w[ER], w[EL], k);
      tremble(w, T, 0.015 * k); return;
    }
    if (kind === 'volley') { w[PY] += 0.05; return; } // the rig's spin-throw already reads as Thor
    if (kind === 'beam') { // God Blast: risen into the air, hammer pointed, the left hand bracing the arm
      const k = ramp(t, 0, 0.5); w[PY] += 0.5 * k; set(w, RL, 0.15, 0, 0.1, k); set(w, LL, 0.35, 0, -0.1, k); bend(w, 0.3, 0.6, w[ER], w[EL], k); tremble(w, T, 0.015 * k);
      if (stage !== 'wind') { set(w, RA, -1.55, 0, 0.05); w[ER] = 0; set(w, LA, -1.35, 0, -0.55); w[EL] = 0.9; }
      return;
    }
    if (kind === 'dive') { // Hammer Fall: leaps up, Mjolnir raised in both hands, then crashes down in a two-handed slam
      if (stage === 'wind') { DIVE_WIND(w, t, T); return; }
      if (stage === 'up' || stage === 'hang') { const k = ramp(t, 0, 0.25); arms(w, -PI + 0.25, 0.08, k, 1.2); bend(w, 0.9 * k, 1.2 * k, w[ER], w[EL]); w[TX] -= 0.2 * k; w[H] -= 0.3 * k; return; }
      if (stage === 'down') { arms(w, -0.4, 0.05, 1, 0.1); w[TX] += 0.55; bend(w, 0.6, 0.6, 0.1, 0.1); return; }
      const k = 1 - ramp(t, 0.3, 1.0); heroLand(w, k); arms(w, -0.65, 0.05, k, 0.1); return;
    }
    if (kind === 'roar') { roarPose(w, T, t, 1, 1); set(w, RA, -PI + 0.1, 0, -0.1, ramp(t, 0.2, 0.5)); w[ER] = mixv(w[ER], 0, ramp(t, 0.2, 0.5)); return; }
    return COMMON(w, st, c);
  },

  goku(w, st, c) {
    const { T, t, kind, stage } = c;
    if (!kind) {
      if (st.calm) {
        // Floats along without a care, hands behind his head, one knee up, bobbing.
        putArms(w, AP.head);
        set(w, RL, -0.55, 0, 0.1); set(w, LL, 0.1, 0, -0.05); bend(w, 1.3, 0.35, w[ER], w[EL]); w[TX] -= 0.22; w[H] -= 0.1; w[PY] += Math.sin(T * 1.6) * 0.06; return;
      }
      if (c.spd > 3) return; // fly_ki from the rig: rigid as a missile
      // Fighting stance: open left hand forward, right fist chambered at the hip, light on his feet.
      set(w, LA, -1.35, 0, 0.12); w[EL] = 0.5; set(w, RA, -0.35, 0, -0.2); w[ER] = 1.9; set(w, RL, 0.25, 0, 0.12); set(w, LL, -0.45, 0, -0.1); bend(w, 0.6, 0.7, w[ER], w[EL]);
      w[TY] -= 0.45; w[H + 1] += 0.4; w[PY] += Math.sin(T * 2.2) * 0.05; return;
    }
    if (kind === 'volley') { // Ki Barrage: palms thrust out left-right-left, faster than the eye
      if (stage === 'wind') { const k = ramp(t, 0, 0.35); arms(w, 0.35, 0.3, k, 1.6); w[TY] -= 0.3 * k; return; }
      const s = Math.sin(t * 22), r = Math.max(0, s), l = Math.max(0, -s);
      set(w, RA, mixv(0.2, -1.55, r), 0, -0.1); set(w, LA, mixv(0.2, -1.55, l), 0, 0.1); w[ER] = 1.6 * (1 - r); w[EL] = 1.6 * (1 - l); w[TY] += s * 0.25; wide(w, 0.15); return;
    }
    if (kind === 'teleport') { // Instant Transmission: two fingers to the forehead, eyes shut
      const k = ramp(t, 0, 0.15); set(w, RA, -2.55, 0, 0.6, k); w[ER] = mixv(w[ER], 1.7, k); set(w, LA, 0.05, 0, 0.1, k); w[H] += 0.15 * k; return;
    }
    if (kind === 'beam') { // KAMEHAMEHA: deep stance, twisted back while it charges, then thrust out
      const k = ramp(t, 0, 0.4); set(w, RL, -0.45, 0, 0.35, k); set(w, LL, 0.45, 0, -0.3, k); bend(w, 0.8, 0.6, w[ER], w[EL], k); w[PY] -= 0.15 * k;
      if (stage === 'wind') { w[TY] -= 0.35 * k; w[ER] = mixv(w[ER], 1.3, k); w[EL] = mixv(w[EL], 1.3, k); tremble(w, T, 0.015 * k); } else { w[ER] = 0; w[EL] = 0; w[TX] += 0.1; tremble(w, T, 0.02); }
      return;
    }
    if (kind === 'bomb') { // Spirit Bomb: both arms held to the sky, then hurled
      wide(w, 0.2); w[PY] += 0.2; tremble(w, T, 0.01); return;
    }
    if (kind === 'combo') { w[PY] += 0.06; return; }
    return COMMON(w, st, c);
  },
};

// ---------- each hero's own combo blows ----------
// The fight logic sends generic combo poses (hook, upper, hammer, smash...). Each hero turns them into strikes of
// their own: Thragg's spear-hand thrust and backhand, Venom's claw rakes, Ghost Rider's chain lashes, Hulk's swats.
// k = time in the rig pose; wd = the wind-up, ht = the strike, both easing back to 0 so blows chain cleanly.
const blow = (k, wu = 0.09, sn = 0.07, rc = 0.3) => { const wd = ease(k / wu) * (1 - ease((k - wu) / sn)), ht = ease((k - wu) / sn) * (1 - ease((k - wu - sn - 0.1) / rc)); return [wd, ht]; };
const STYLE = {
  thragg(w, c) { // Viltrumite brutality: a straight spear-hand driven through you, and a contemptuous backhand
    const [wd, ht] = blow(c.pt);
    if (c.pose === 'upper') { // backhand from across the body
      set(w, RA, mixv(mixv(-0.6, -1.25, wd), -1.45, ht), 0, mixv(mixv(-0.3, 1.05, wd), -1.25, ht)); w[ER] = mixv(mixv(0.6, 1.4, wd), 0.15, ht); w[TY] += 0.45 * wd - 0.55 * ht; w[H + 1] -= 0.2 * ht; return;
    }
    if (c.pose === 'superpunch') return;
    set(w, RA, mixv(mixv(-0.4, 0.55, wd), -1.45, ht), 0, mixv(-0.3, 0.02, ht)); w[ER] = mixv(mixv(0.9, 1.8, wd), 0, ht); // spear-hand: dead straight
    w[TY] += -0.35 * wd + 0.4 * ht; w[TX] += 0.22 * ht; w[RL] -= 0.35 * ht; w[LL] += 0.25 * ht; w[KR] += 0.35 * ht;
  },
  venom(w, c) { // claws: raking swipes high to low, a rising rake, and both claws slammed down together
    const [wd, ht] = blow(c.pt, 0.08, 0.08);
    if (c.pose === 'smash') { arms(w, mixv(mixv(-1.2, -2.95, wd), -0.75, ht), mixv(0.45, 0.2, ht), 1, mixv(0.6, 0.25, ht)); w[TX] += -0.2 * wd + 0.55 * ht; w[H] += 0.3 * ht; return; }
    const left = c.pose === 'upper', A = left ? LA : RA, m = left ? -1 : 1;
    if (left) { set(w, A, mixv(mixv(-0.6, 0.35, wd), -2.5, ht), 0, m * mixv(mixv(-0.4, -0.25, wd), 0.35, ht)); w[EL] = mixv(0.9, 0.35, ht); }
    else { set(w, A, mixv(mixv(-0.6, -2.7, wd), -0.55, ht), 0, m * mixv(mixv(-0.4, -1.0, wd), 0.75, ht)); w[ER] = mixv(mixv(0.9, 0.5, wd), 0.6, ht); }
    w[TY] += m * (-0.3 * wd + 0.45 * ht); w[TX] += 0.25 * ht; w[H] += 0.2 * ht; w[H + 1] += m * 0.2 * ht; // the head lunges in with the claws, jaws first
  },
  ghostrider(w, c) { // the chain: a backhand lash across, and an overhead crack; the uppercut is a flaming fist
    const [wd, ht] = blow(c.pt, 0.1, 0.09);
    if (c.pose === 'hammer') { set(w, RA, mixv(mixv(-0.5, -3.0, wd), -0.45, ht), 0, mixv(-0.3, 0.35, ht)); w[ER] = mixv(0.6, 0.05, ht); w[TX] += -0.15 * wd + 0.4 * ht; return; }
    if (c.pose === 'upper') return;
    set(w, RA, mixv(mixv(-0.4, -1.15, wd), -1.3, ht), 0, mixv(mixv(-0.3, 1.0, wd), -1.45, ht)); w[ER] = mixv(mixv(0.4, 1.3, wd), 0.05, ht); w[TY] += 0.5 * wd - 0.7 * ht; w[H + 2] += 0.1 * ht;
  },
  hulk(w, c) { // the hook becomes a huge backhand swat that sweeps across; hammer and smash are already pure Hulk
    if (c.pose !== 'hook') return;
    const [wd, ht] = blow(c.pt, 0.12, 0.09, 0.35);
    set(w, RA, mixv(mixv(-0.4, -1.35, wd), -1.4, ht), 0, mixv(mixv(-0.5, 1.15, wd), -1.6, ht)); w[ER] = mixv(mixv(0.5, 1.2, wd), 0.15, ht); w[TY] += 0.6 * wd - 0.8 * ht; w[TX] += 0.15 * ht;
  },
  goku(w, c) { // martial artist: punches pull the other fist back to the hip (chamber) and snap the hip round
    if (c.pose !== 'jab') return;
    const [wd, ht] = blow(c.pt, 0.05, 0.05, 0.2); set(w, LA, -0.25, 0, 0.2, ht); w[EL] = mixv(w[EL], 1.9, ht); w[TY] += 0.25 * ht;
  },
};

// Viltrumites in the sky: Planet Breaker / Sky Fall dives and Thragg's grab into space.
function VILTRUM_SKY(w, st, c) {
  const { t, kind, stage, T } = c;
  if (kind === 'carry') { // seize you and haul you away: a coiled crouch, the grab, flying off with you, then the slam
    if (stage === 'wind') { const k = ramp(t, 0, 0.35); crouch(w, 0.3 * k); set(w, LA, 0.5, 0, 0.3, k); set(w, RA, 0.5, 0, -0.3, k); w[H] += 0.15 * k; return; }
    if (stage === 'go') { // the flying lunge: body flat, the left hand open and reaching for you, the right fist cocked
      const k = ramp(t, 0, 0.12); flyPunch(w, k, -1); set(w, LA, -PI + 0.2, 0, -0.05, k); w[EL] = mixv(w[EL], 0.25, k); set(w, RA, 0.6, 0, -0.35, k); w[ER] = mixv(w[ER], 1.6, k); return;
    }
    if (stage === 'down') { set(w, LA, -PI + 0.3, 0, -0.1); w[EL] = 0.2; set(w, RA, -PI + 0.3, 0, 0.1); w[ER] = 0.3; w[TX] = mixv(w[TX], PI - 0.5, ramp(t, 0, 0.2)); set(w, RL, 0.1, 0, 0.04); set(w, LL, 0.2, 0, -0.04); return; }
  }
  if (kind === 'space' || kind === 'carry' || kind === 'spacefight') {
    if (stage === 'throw') { THROW_TO(w, t, T); return; }
    const brawl = kind === 'spacefight' && stage !== 'grab'; // trading blows in space, both hands free
    const tp = kind === 'carry' ? Math.max(0, t - 0.35) : t; // the catch gets a beat before the pounding starts
    // Rising with you: upright, a slow roll and sway so he never looks frozen, legs trailing and drifting.
    launch(w, 1, 0); w[TZ] += Math.sin(T * 1.3) * 0.08; w[TY] += Math.sin(T * 0.9) * 0.1;
    w[RL] += Math.sin(T * 2.1) * 0.1; w[LL] += Math.sin(T * 2.1 + 1.3) * 0.12; w[KR] += 0.25 + Math.sin(T * 1.7) * 0.15; w[KL] += 0.45 + Math.sin(T * 1.7 + 1) * 0.2;
    set(w, RA, 0.3, 0, -0.35); w[ER] = 1.4; // the free fist cocked and ready
    if (brawl) { set(w, LA, -1.2, 0, 0.2); w[EL] = 1.7; } // guard up
    else { const sh = Math.sin(T * 11) * 0.05 + Math.sin(T * 17) * 0.03; set(w, LA, -1.6 + sh, 0, 0.12); w[EL] = 0.5 + sh; } // the grip, shaking as you struggle
    pound(w, tp, brawl);
    if (kind === 'carry') { // the catch: snatched out of the air and yanked in close, then he turns skyward
      const g = 1 - ramp(t, 0.12, 0.35); set(w, LA, -1.65, 0, 0.1, g); w[EL] = mixv(w[EL], 0.6, g); w[TX] = mixv(w[TX], 1.0, g);
      set(w, RL, 0.25, 0, 0.05, g); set(w, LL, 0.35, 0, -0.05, g); bend(w, 0.3, 0.5, w[ER], w[EL], g);
    }
    return;
  }
  if (stage === 'wind') { DIVE_WIND(w, t, T); return; }
  if (stage === 'up') { launch(w, ramp(t, 0, 0.15)); return; }
  if (stage === 'hang') { const k = ramp(t, 0, 0.4); set(w, RA, -0.4, 0, -0.9, k); set(w, LA, -0.4, 0, 0.9, k); w[H] += 0.6 * k; w[TX] += 0.25 * k; bend(w, 0.3, 0.5, 0.4, 0.4, k); w[PY] += Math.sin(T * 2) * 0.03; return; }
  if (stage === 'down' || stage === 'go') { diveDown(w, ramp(t, 0, 0.15)); return; }
  heroLand(w, 1 - ramp(t, 0.35, 1.1)); // land / end
}

// A brawl in the air: a run of different blows (hooks, a headbutt, a knee, an uppercut, a hammer fist), each with a
// wind-up, a snap and a follow-through that settles back to the ready pose, so one flows into the next.
// Each blow is [wind deltas, hit deltas]; brawl mode (both hands free) alternates hands.
const BLOWS = [
  [{ RA: [0.4, 0, -0.55], ER: 0.3, TY: -0.3 }, { RA: [-1.8, 0, 0.7], ER: -1.0, TY: 0.4, TX: 0.1 }], // hook
  [{ RA: [0.3, 0, 0.1], ER: 0.5, TX: 0.15 }, { RA: [-2.6, 0, 0.45], ER: -0.3, TX: -0.2, H: -0.3 }], // uppercut
  [{ H: -0.5, TX: -0.3, EL: 0.4 }, { H: 0.45, TX: 0.35, EL: 0.9 }], // headbutt, yanking you in by the grip
  [{ RL: 0.35, KR: -0.2, TX: -0.1 }, { RL: -1.5, KR: 1.6, TX: 0.2, EL: 0.8 }], // knee to the gut
  [{ RA: [0.4, 0, -0.55], ER: 0.3, TY: -0.3 }, { RA: [-1.8, 0, 0.7], ER: -1.0, TY: 0.4, TX: 0.1 }], // hook again
  [{ RA: [-3.1, 0, 0.1], ER: -0.2, TX: -0.25, H: -0.2 }, { RA: [-1.3, 0, 0.45], ER: -1.3, TX: 0.35, H: 0.2 }], // hammer fist
];
const CHI = { RA, LA, RL, LL, H, TX, TY, ER, EL, KR, KL };
const MIR = { RA: 'LA', LA: 'RA', ER: 'EL', EL: 'ER', RL: 'LL', LL: 'RL', KR: 'KL', KL: 'KR' };
function addBlow(w, d, k, mirror) {
  for (const key in d) {
    const v = d[key], i = CHI[mirror ? MIR[key] || key : key], m = mirror ? -1 : 1;
    if (Array.isArray(v)) { w[i] += v[0] * k; w[i + 1] += v[1] * k * m; w[i + 2] += v[2] * k * m; } else w[i] += v * k * (key === 'TY' ? m : 1);
  }
}
function pound(w, tp, brawl) {
  if (tp <= 0) return;
  const x = tp * (brawl ? 1.8 : 1.6), i = Math.floor(x), f = x - i;
  const wind = ease(f / 0.4) * (1 - ease((f - 0.4) / 0.15)), hit = ease((f - 0.4) / 0.15) * (1 - ease((f - 0.6) / 0.4));
  const idx = brawl ? [0, 1, 0, 3, 5, 1][i % 6] : i % BLOWS.length, b = BLOWS[idx];
  const mirror = brawl && (i & 1) === 1 && idx !== 3;
  addBlow(w, b[0], wind, mirror); addBlow(w, b[1], hit, mirror);
}
// Hurling you away (down to his planet): both hands haul you back over his head, then a full-body throw.
function THROW_TO(w, t, T) {
  const up = ramp(t, 0, 0.35), go = ramp(t, 0.4, 0.55), after = ramp(t, 0.6, 1.2);
  launch(w, 1, 0);
  arms(w, mixv(mixv(-1.6, -PI + 0.15, up), -0.9, go), 0.15, 1, mixv(mixv(0.5, 1.4, up), 0.1, go));
  w[TX] += -0.45 * up * (1 - go) + 0.7 * go * (1 - after * 0.6); w[H] -= 0.3 * up * (1 - go);
  w[KR] += 0.9 * up * (1 - go); w[KL] += 0.9 * up * (1 - go); w[RL] += 0.4 * go; w[LL] += 0.6 * go; tremble(w, T, 0.02 * up * (1 - go));
}
// Zero gravity (st.space): everything drifts a little, limbs float loose, the body turns slowly in the void.
function zeroG(w, T, k) {
  w[TX] += Math.sin(T * 0.7) * 0.12 * k; w[TZ] += Math.sin(T * 0.53 + 1) * 0.1 * k; w[PY] += Math.sin(T * 0.9) * 0.08 * k;
  w[KR] += (0.35 + Math.sin(T * 1.1) * 0.15) * k; w[KL] += (0.5 + Math.sin(T * 1.1 + 2) * 0.2) * k;
  w[RL] += Math.sin(T * 0.8) * 0.15 * k; w[LL] += Math.sin(T * 0.8 + 1.5) * 0.15 * k; w[H + 2] += Math.sin(T * 0.6) * 0.06 * k;
}

// Coiling for a leap or a flying dive: a deep crouch, arms swept back, then a tremble of building power.
function DIVE_WIND(w, t, T, big = 1) {
  const k = ramp(t, 0, 0.35); crouch(w, 0.55 * k * big); arms(w, 0.75, 0.3, k, 0.5); w[TX] += 0.2 * k; w[H] -= 0.2 * k; tremble(w, T, 0.02 * k * big);
}

// Moves every boss shares.
function COMMON(w, st, c) {
  const { T, t, kind } = c;
  if (kind === 'open' && st.space) { // dazed in the void: knocked back, limbs flung loose, slowly tumbling, shaking it off
    const k = ramp(t, 0, 0.3); set(w, RA, -0.9 + Math.sin(T * 1.3) * 0.25, 0, -1.1, k); set(w, LA, -0.7 + Math.sin(T * 1.1 + 1) * 0.25, 0, 1.0, k);
    bend(w, 0.8 + Math.sin(T * 1.6) * 0.3, 0.5 + Math.sin(T * 1.4 + 2) * 0.3, 0.5, 0.6, k); w[TX] = mixv(w[TX], -0.5 + Math.sin(T * 0.8) * 0.2, k); w[TZ] += 0.25 * Math.sin(T * 0.6) * k;
    w[H] += (0.35 - 0.3 * ramp(t, 0.8, 1.4)) * k; w[H + 1] += Math.sin(T * 3) * 0.25 * (1 - ramp(t, 0.8, 1.4)) * k; return; // head lolling, then he snaps out of it
  }
  if (kind === 'open') { openPant(w, T, ramp(t, 0, 0.25), st.hero === 'hulk' ? 1.6 : 1); return; }
  if (kind === 'roar') { roarPose(w, T, t, 1, 1); return; }
  if (kind === 'intro') { // a slow, menacing look up at you, then a point
    const k = ramp(t, 0.2, 0.8); set(w, RA, -1.55, 0, 0.05, ramp(t, 1.0, 1.25) * (1 - ramp(t, 2.2, 2.6))); w[H] -= 0.2 * k; return;
  }
}

// Rig poses that already are the whole story (hit reactions, being knocked down): this layer stays out of them.
const HANDS_OFF = new Set(['stagger', 'downed', 'ko', 'getup', 'block']);

const STATE = new WeakMap();
export function animateBoss(pm, st) {
  if (!pm || !pm.parts || !st) return;
  const dt = clamp(st.dt || 0.016, 0, 0.1);
  let s = STATE.get(pm);
  if (!s) { s = { out: new Float64Array(N), w: new Float64Array(N), snap: new Float64Array(N), key: null, fT: 1, fL: 0.2, walk: 0, has: false }; STATE.set(pm, s); }
  const fn = HEROES[st.hero];
  const [kind, stage] = (st.move || '').split(':');
  const off = !fn || kind === 'dying' || (HANDS_OFF.has(st.pose) && kind !== 'open');
  const w = s.w; read(pm, w);
  const T = (pm.anim && pm.anim.t) || st.age || 0;
  s.walk += (clamp((st.speed || 0) / 2, 0, 1) - s.walk) * Math.min(1, dt * 6);
  const c = { T, t: st.t || 0, kind: kind || '', stage: stage || '', walk: s.walk, spd: st.speed || 0, ph: (pm.anim && pm.anim.limb) || 0, fly: !!st.flying, phase: st.phase || 1, n: st.n || 0, pose: st.pose || '', pt: (pm.anim && pm.anim.pt) || 0 };
  s.zg = (s.zg || 0) + ((st.space && !off ? 1 : 0) - (s.zg || 0)) * Math.min(1, dt * 2);
  if (!off) { try { fn(w, st, c); if (c.kind === 'combo' && STYLE[st.hero]) STYLE[st.hero](w, c); if (s.zg > 0.01) zeroG(w, T, s.zg); } catch (e) { if (!s.warned) { s.warned = true; console.warn('bossanims', e); } } }
  // Cross-fade whenever the move, stage, flying or calm state changes. Hits come in fast, everything else eases.
  const key = off ? 'off' : `${c.kind}:${c.stage}:${c.kind === 'combo' ? c.pose : ''}:${c.fly ? 1 : 0}:${st.calm ? 1 : 0}`;
  if (key !== s.key) {
    if (s.has) { s.snap.set(s.out); s.fT = 0; } else s.fT = 1;
    s.fL = c.stage === 'go' || c.kind === 'combo' ? 0.11 : c.stage === 'down' ? 0.12 : s.key && s.key.endsWith(':1') !== key.endsWith(':1') ? 0.45 : 0.22;
    s.key = key;
  }
  s.fT += dt;
  const out = s.out;
  if (s.fT < s.fL) { const f = ease(s.fT / s.fL); for (let i = 0; i < N; i++) out[i] = w[i] - wa(w[i] - s.snap[i]) * (1 - f); }
  else out.set(w);
  for (let i = 0; i < N; i++) if (!Number.isFinite(out[i])) out[i] = w[i]; // never let a bad number reach the model
  s.has = true;
  write(pm, out);
  if (pm.cape) cloth(pm, s, dt, T);
}

// ---------- cape cloth ----------
// pm.cape (pivot at the top of the back) holds a chain of segments in pm.cape.userData.segs, each a child of the one
// above and pivoting at its top edge (optionally split into seg.userData.cols = [left, centre, right]). A strip of
// verlet points hangs from the shoulders in world space, so the cape trails behind dashes and flight, swings when he
// turns, settles when he stops and ripples in the wind. Collision keeps it behind the back and the legs.
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();
function cloth(pm, s, dt, T) {
  const cape = pm.cape, segs = (cape.userData.segs && cape.userData.segs.length) ? cape.userData.segs : cape.userData.lower ? [cape, cape.userData.lower] : [cape];
  const n = segs.length, body = pm.parts.body;
  pm.root.updateMatrixWorld(true);
  cape.getWorldScale(_s); const wsc = _s.y;
  // Segment lengths (world units) from where each segment's child pivot sits, or an even split of the cape height.
  let C = s.cloth;
  if (!C || C.n !== n) {
    const len = []; const H = cape.userData.height || 20;
    for (let i = 0; i < n; i++) { const nx = segs[i + 1]; len.push(nx ? Math.max(0.5, Math.abs(nx.position.y)) : i ? len[i - 1] : H); }
    C = s.cloth = { n, len, p: [], o: [], init: false };
    for (let i = 0; i <= n; i++) { C.p.push(new THREE.Vector3()); C.o.push(new THREE.Vector3()); }
  }
  for (const sg of segs) sg.rotation.set(0, 0, 0);
  cape.updateMatrixWorld(true);
  const anchor = segs[0].getWorldPosition(_a);
  const L = C.len.map(l => l * wsc);
  if (!C.init || C.p[0].distanceTo(anchor) > 4) { // first frame or a teleport: hang straight down
    let y = 0; for (let i = 0; i <= n; i++) { C.p[i].set(anchor.x, anchor.y - y, anchor.z); C.o[i].copy(C.p[i]); y += L[i] || 0; }
    C.init = true;
  }
  _m.copy(body.matrixWorld).invert();
  const P = pm.parts, legBack = Math.max(P.rightLeg.rotation.x, P.leftLeg.rotation.x, 0);
  const sub = 2, h = Math.min(dt, 0.05) / sub, damp = Math.pow(0.975, h * 60), g = -16 * h * h;
  const spd = C.p[0].distanceTo(anchor) / Math.max(dt, 1e-3);
  for (let k = 0; k < sub; k++) {
    C.p[0].lerp(anchor, (k + 1) / sub);
    for (let i = 1; i <= n; i++) {
      const p = C.p[i], o = C.o[i];
      const vx = (p.x - o.x) * damp, vy = (p.y - o.y) * damp, vz = (p.z - o.z) * damp; o.copy(p);
      // Flutter: a little wind noise, much more when moving fast through the air.
      const fl = (0.0006 + Math.min(spd, 30) * 0.00025) * (i / n);
      p.x += vx + Math.sin(T * 9.1 + i * 1.7) * fl; p.y += vy + g; p.z += vz + Math.cos(T * 7.3 + i * 2.3) * fl;
    }
    for (let it = 0; it < 3; it++) {
      for (let i = 0; i < n; i++) { // keep each segment its own length (the top end is pinned)
        const a = C.p[i], b = C.p[i + 1]; _v.subVectors(b, a); const d = _v.length() || 1e-6, e = (d - L[i]) / d;
        if (i === 0) b.addScaledVector(_v, -e); else { a.addScaledVector(_v, e * 0.5); b.addScaledVector(_v, -e * 0.5); }
      }
      for (let i = 2; i <= n; i++) { // a little bending stiffness: heavy hide, not silk
        const p0 = C.p[i - 2], p1 = C.p[i - 1], p = C.p[i]; _v.subVectors(p1, p0).normalize().multiplyScalar(L[i - 1]).add(p1);
        p.lerp(_v, 0.3);
      }
      for (let i = 1; i <= n; i++) { // stay behind the back and behind the legs (in body space, pixels)
        _v.copy(C.p[i]).applyMatrix4(_m);
        let zMax = -2.7;
        if (_v.y < -12) zMax = -2.7 + Math.min(0, -(-12 - _v.y) * Math.sin(legBack)) - 0.3;
        const xm = _v.y < -12 ? 5.5 : 4.2; let hit = false;
        if (_v.z > zMax) { _v.z = zMax; hit = true; }
        if (Math.abs(_v.x) > xm) { _v.x = Math.sign(_v.x) * xm; hit = true; }
        if (hit) C.p[i].copy(_v.applyMatrix4(body.matrixWorld));
      }
    }
  }
  // Point the segments down the simulated strip.
  for (let i = 0; i < n; i++) {
    const sg = segs[i]; _v.subVectors(C.p[i + 1], C.p[i]);
    sg.parent.getWorldQuaternion(_q); _v.applyQuaternion(_q.invert()).normalize();
    sg.rotation.set(Math.atan2(-_v.z, -_v.y), 0, Math.asin(clamp(_v.x, -1, 1)));
    sg.updateMatrixWorld(true);
    const cols = sg.userData.cols;
    if (cols) { const r = (0.02 + Math.min(spd, 25) * 0.005) * (i + 1) / n; for (let j = 0; j < cols.length; j++) cols[j].rotation.x = Math.sin(T * 8 + i * 1.3 + j * 2.1) * r * (j === 1 ? 0.5 : 1); }
  }
}
