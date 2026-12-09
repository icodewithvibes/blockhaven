// Central City (flash.js): faces and acting for the cast.
// FaceRig lays a sharper face (four times the skin's pixels) over the eyes, brows and mouth of a PlayerModel's head:
// eyes that blink, glance and widen, brows that show the mood, and a mouth that shapes the words as they're spoken
// (open vowels, rounded O and U, closed M B P, teeth on F and V). The skin underneath is copied, so it always
// matches the look. act() adds the body: the head turns to whoever is talking, nods on the beats of a line, drops
// when sad; the arms gesture (beats, a fist shaken in anger, hands up in fright, arms folded, a hand on the chin).
import * as THREE from '../vendor/three.module.min.js';

const W = 32, H = 20, K = 4;                 // the rig's canvas: face rows 3-7 of the head, at 4x
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---- what a line sounds like: its mood, and its mouth shapes ----------------------------------------------
const VILLAINS = new Set(['cold', 'heatwave', 'mardon', 'reverse', 'zoom', 'bully1', 'bully2', 'bully3']);
export function moodOf(text, who = '') {
  const t = ' ' + text.toLowerCase() + ' ';
  const m = /^\s*\((\w+)\)/.exec(text); if (m && MOOD[m[1]]) return m[1];
  if (/\b(sorry|died|dead|gone|miss (her|him|you)|mom\b|lost|alone|never (came|saw)|funeral|cry|tears)/.test(t) && !/!{1}\s*$/.test(text)) return 'sad';
  if (/\b(run|help|no no|look out|get down|watch out|oh no)\b/.test(t)) return 'scared';
  if (/\b(what\?|wait|how did|that's impossible|you're|what is that|whoa|huh)\b/.test(t) && /[?!]/.test(text)) return 'surprised';
  if (/\b(ha\b|haha|nice|great|thanks|thank you|love|yes!|awesome|amazing|proud|welcome|good to see|happy)/.test(t)) return 'happy';
  if (/\b(stop|enough|never again|i'll|we're going to|not today|let's go|watch me|i can do)/.test(t) && /!/.test(text)) return 'determined';
  if (/!/.test(text) && (VILLAINS.has(who) || /\b(you|nerd|freak|idiot|loser|out of my way|how dare)\b/.test(t))) return 'angry';
  if (VILLAINS.has(who)) return 'smug';
  if (/\.\.\.|\bhmm\b|\bmaybe\b|i think|i don't know|not sure/.test(t)) return 'thinking';
  if (/\?\s*$/.test(text)) return 'curious';
  return 'neutral';
}
// brows: [outer, inner] offset in px (negative = up); lids: upper lid rows covered; mouth corner; gesture
const MOOD = {
  neutral: { brow: [0, 0], lid: 0.6, corner: 0, gest: 'beat' },
  happy: { brow: [-1, -1], lid: 0.5, corner: 1, gest: 'open' },
  sad: { brow: [1, -2], lid: 1.3, corner: -1, gest: 'low', head: 0.22, tilt: 0.12 },
  angry: { brow: [-1, 2], lid: 1.2, corner: -1, gest: 'fist', head: -0.08 },
  surprised: { brow: [-2, -2], lid: 0, corner: 0, gest: 'hands', open: 0.5 },
  scared: { brow: [0, -2], lid: 0, corner: -1, gest: 'guard', head: 0.1 },
  determined: { brow: [0, 1], lid: 1, corner: 0, gest: 'fist', head: -0.05 },
  smug: { brow: [-1, 1], lid: 1.4, corner: 1, gest: 'fold', head: -0.12, tilt: -0.08 },
  thinking: { brow: [0, -1], lid: 1, corner: 0, gest: 'chin', tilt: 0.1 },
  curious: { brow: [-1, -1], lid: 0.4, corner: 0, gest: 'beat', tilt: 0.14 },
  worried: { brow: [1, -2], lid: 0.5, corner: -1, gest: 'low', tilt: 0.08 },
};
// a letter -> [open 0..1, width 0..1, shape]
function viseme(ch) {
  ch = ch.toLowerCase();
  if ('a'.includes(ch)) return [0.95, 0.8, 'open'];
  if ('ei'.includes(ch)) return [0.55, 1, 'open'];
  if ('ouwy'.includes(ch)) return [0.7, 0.35, 'round'];
  if ('mbp'.includes(ch)) return [0, 0.7, 'closed'];
  if ('fv'.includes(ch)) return [0.15, 0.8, 'teeth'];
  if ('lthdnrsckgjqxz'.includes(ch)) return [0.35, 0.75, 'open'];
  return null; // spaces and punctuation: a rest
}

// ---- the face ----------------------------------------------------------------------------------------------
export class FaceRig {
  // mode: 'full' (eyes, brows, mouth) | 'mouth' (a masked hero: the mouth only)
  constructor(model, mode = 'full') {
    this.model = model; this.mode = mode; this.src = null;
    this.c = document.createElement('canvas'); this.c.width = W; this.c.height = H; this.g = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c); this.tex.magFilter = this.tex.minFilter = THREE.NearestFilter; this.tex.generateMipmaps = false;
    this.mat = new THREE.MeshLambertMaterial({ map: this.tex, transparent: mode === 'mouth', alphaTest: mode === 'mouth' ? 0.5 : 0 });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), this.mat); this.mesh.position.set(0, 2.5, 4.03);
    model.parts.head.add(this.mesh);
    this.mood = 'neutral'; this.moodT = 0; this.blink = 0; this.blinkT = 1 + Math.random() * 3; this.gaze = [0, 0]; this.gazeT = 0; this.gazeGoal = [0, 0];
    this.say = null; this.open = 0; this.wide = 0.7; this.shape = 'closed'; this.key = '';
  }
  dispose() { this.model.parts.head.remove(this.mesh); this.mesh.geometry.dispose(); this.mat.dispose(); this.tex.dispose(); }
  setMood(m, hold = 4) { if (MOOD[m]) { this.mood = m; this.moodT = hold; } }
  // Speak a line over dur seconds: the mouth runs through its letters at a natural rate.
  talk(text, dur) {
    const clean = text.replace(/^\s*\(\w+\)\s*/, '');
    this.say = { text: clean, t: 0, dur: Math.max(0.5, dur || clean.length / 15) };
  }
  hush() { this.say = null; }
  get talking() { return !!this.say; }
  // read the face colours off the skin (the model's own texture canvas)
  sample() {
    const img = this.model.tex && this.model.tex.image; this.src = img; if (!img || !img.getContext) return false;
    const d = img.getContext('2d').getImageData(8, 8, 8, 8).data, px = (x, y) => { const i = (y * 8 + x) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
    const css = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`, dk = (c, k) => css(c.map((v, i) => i < 3 ? v * k : v));
    this.col = {
      skin: css(px(0, 5)), skinD: dk(px(0, 5), 0.82), brow: css(px(1, 3)), iris: css(px(2, 4)), irisD: dk(px(2, 4), 0.55),
      lip: css(px(3, 6)), lipD: dk(px(3, 6), 0.7), mouthBg: css(px(2, 6)), glasses: px(0, 4)[0] < 50 && px(3, 4)[0] < 50,
    };
    return true;
  }
  update(dt, lookAt) {
    if (this.model.tex.image !== this.src && !this.sample()) return;
    // blinking: every few seconds, now and then twice
    this.blinkT -= dt; if (this.blinkT <= 0) { this.blink = 1; this.blinkT = Math.random() < 0.2 ? 0.25 : 2 + Math.random() * 3.5; }
    this.blink = Math.max(0, this.blink - dt * 7);
    // the eyes glance: small jumps, toward what they're looking at
    this.gazeT -= dt; if (this.gazeT <= 0) { this.gazeT = 0.6 + Math.random() * 1.8; this.gazeGoal = [clamp((lookAt ? lookAt[0] : 0) + (Math.random() - 0.5) * 1.2, -1, 1), clamp((lookAt ? lookAt[1] : 0) + (Math.random() - 0.5) * 0.6, -1, 1)]; }
    this.gaze[0] = lerp(this.gaze[0], this.gazeGoal[0], Math.min(1, dt * 20)); this.gaze[1] = lerp(this.gaze[1], this.gazeGoal[1], Math.min(1, dt * 20));
    if (this.moodT > 0 && !this.say) { this.moodT -= dt; if (this.moodT <= 0) this.mood = 'neutral'; }
    // the mouth: letters at ~13 a second, eased between shapes
    let o = 0, w = 0.7, sh = 'closed';
    if (this.say) {
      const s = this.say; s.t += dt;
      const f = s.t / s.dur, i = Math.floor(f * s.text.length);
      if (f >= 1) this.say = null;
      else { const v = viseme(s.text[i] || ' '); if (v) { [o, w, sh] = v; o *= 0.75 + 0.25 * Math.sin(s.t * 31); } }
    }
    const mo = MOOD[this.mood];
    if (!this.say && mo.open) o = mo.open * 0.5;
    this.open = lerp(this.open, o, Math.min(1, dt * 22)); this.wide = lerp(this.wide, w, Math.min(1, dt * 18)); this.shape = this.open < 0.08 ? (sh === 'teeth' ? 'teeth' : 'closed') : sh;
    const key = [this.mood, Math.round(this.blink * 4), Math.round(this.gaze[0] * 2), Math.round(this.gaze[1]), Math.round(this.open * 4), Math.round(this.wide * 3), this.shape].join();
    if (key !== this.key) { this.key = key; this.draw(); }
  }
  draw() {
    const g = this.g, C = this.col, mo = MOOD[this.mood], img = this.src;
    g.imageSmoothingEnabled = false; g.clearRect(0, 0, W, H);
    const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    if (this.mode === 'full') {
      g.drawImage(img, 8, 11, 8, 5, 0, 0, W, H);              // the painted face underneath (rows 3-7)
      for (const cx of [1, 2, 5, 6]) { R(cx * K, 0, K, K, C.skin); R(cx * K, K, K, K, C.skin); } // clear the old brows and eyes
      R(3 * K, 3 * K, 2 * K, K, C.mouthBg);                      // and the old mouth
      // eyes: whites, iris, pupil, a catch-light; the upper lid comes down to blink and to show the mood
      const lid = this.blink > 0.15 ? 4 : clamp(mo.lid, 0, 4);
      for (const side of [0, 1]) {
        const x0 = side ? 20 : 5, gx = Math.round(this.gaze[0]) * (1), gy = Math.round(this.gaze[1]);
        R(x0, 4, 7, 4, '#f2f0ea'); R(x0, 7, 7, 1, '#d8d4cc');
        const ix = x0 + 2 + gx, iy = 4 + (this.mood === 'scared' ? 1 : 0) + gy, isz = this.mood === 'scared' ? 2 : 3;
        R(ix, iy, isz, Math.min(isz + 1, 8 - iy), C.iris); R(ix + (isz > 2 ? 1 : 0), iy + 1, 1, 2, '#141210'); R(ix, iy, 1, 1, '#ffffff');
        if (lid > 0) { const n = Math.min(4, Math.round(lid)); R(x0, 4, 7, n, C.skinD); }
        R(x0 - (side ? 0 : 1), 4 + Math.min(3, Math.round(lid)), 8, 1, '#2a1c14');           // the lash line
        if (this.blink > 0.15) R(x0, 7, 7, 1, C.skinD);
        // brows, tilted: outer and inner ends
        const [bo, bi] = mo.brow, up = this.mood === 'surprised' ? -1 : 0;
        for (let i = 0; i < 8; i++) { const t = side ? i / 7 : 1 - i / 7, y = 1 + up + Math.round(lerp(bo, bi, 1 - t)); R(x0 - 1 + i, clamp(y, 0, 3), 1, 2, C.brow); }
      }
      if (C.glasses) { for (const x0 of [3, 19]) { R(x0, 3, 11, 1, '#1c1c1c'); R(x0, 8, 11, 1, '#1c1c1c'); R(x0, 3, 1, 6, '#1c1c1c'); R(x0 + 10, 3, 1, 6, '#1c1c1c'); } R(14, 4, 4, 1, '#1c1c1c'); }
    }
    // the mouth, centred under the nose
    const cx = 16, my = 13, o = this.open, w = Math.round(4 + this.wide * 5), corner = mo.corner;
    if (this.mode === 'mouth') R(cx - 6, my - 2, 12, 6, C.mouthBg);
    if (this.shape === 'closed' || o < 0.08) {
      R(cx - (w >> 1), my, w, 1, C.lipD);
      if (corner) { R(cx - (w >> 1) - 1, my - corner, 1, 1, C.lipD); R(cx + (w >> 1) + (w & 1), my - corner, 1, 1, C.lipD); }
      R(cx - (w >> 1) + 1, my + 1, w - 2, 1, C.lip);
    } else if (this.shape === 'teeth') {
      R(cx - (w >> 1), my - 1, w, 1, C.lipD); R(cx - (w >> 1), my, w, 1, '#ece8de'); R(cx - (w >> 1) + 1, my + 1, w - 2, 1, C.lip);
    } else {
      const h = 1 + Math.round(o * 3), ww = this.shape === 'round' ? Math.max(3, Math.round(w * 0.6)) : w, x = cx - (ww >> 1);
      R(x, my - 1, ww, 1, C.lipD); R(x, my, ww, h, '#2a0e0c');
      if (this.shape !== 'round' && h >= 2) R(x + 1, my, ww - 2, 1, '#ece8de');         // upper teeth
      if (h >= 3) R(x + 1, my + h - 1, ww - 2, 1, '#9a3a36');                            // the tongue
      R(x, my + h, ww, 1, C.lip);
      if (this.shape === 'round') { R(x - 1, my, 1, h, C.lipD); R(x + ww, my, 1, h, C.lipD); }
    }
    this.tex.needsUpdate = true;
  }
}

// ---- the body: head and arms, layered on top of the model's own animation ---------------------------------
// a: { model, yaw, face (FaceRig), act: {} } ; look: [x, y, z] to turn the head toward (or null); moving: walking.
export function act(a, dt, look, moving) {
  const P = a.model.parts, S = a.act || (a.act = { w: 0, hy: 0, hp: 0, t: Math.random() * 9, g: null, gt: 0 });
  S.t += dt;
  const f = a.face, mood = f ? f.mood : 'neutral', mo = MOOD[mood], talking = !!(f && f.talking);
  // head: toward the look target (within the neck's reach), the mood's carriage, nods on the beats of speech
  let hy = 0, hp = mo.head || 0;
  if (look) {
    const p = a.model.root.position, dx = look[0] - p.x, dz = look[2] - p.z, dy = look[1] - (p.y + 1.6 * (a.scale || 1));
    hy = clamp(Math.atan2(dx, dz) - a.model.root.rotation.y - (a.bodyYawOff || 0), -Math.PI, Math.PI);
    hy = Math.atan2(Math.sin(hy), Math.cos(hy)); hy = clamp(hy, -0.9, 0.9); hp += clamp(-Math.atan2(dy, Math.hypot(dx, dz)), -0.5, 0.5) * 0.6;
  }
  if (talking) hp += Math.sin(S.t * 5.3) * 0.05 + Math.sin(S.t * 2.1) * 0.03;
  else hp += Math.sin(S.t * 1.3) * 0.012; // breathing
  S.hy = lerp(S.hy, hy, Math.min(1, dt * 6)); S.hp = lerp(S.hp, hp, Math.min(1, dt * 5));
  P.head.rotation.y += S.hy; P.head.rotation.x += S.hp; P.head.rotation.z += (mo.tilt || 0) + (talking ? Math.sin(S.t * 1.7) * 0.04 : 0);
  // arms: a gesture for the mood while speaking (and a held pose for some moods), not while walking or posed
  const free = !moving && !a.pose && !a.prop && !a.aim;
  const want = free && (talking || ['fold', 'chin', 'guard', 'low'].includes(mo.gest)) ? mo.gest : null;
  if (want !== S.g && S.w < 0.05) S.g = want;
  S.w = lerp(S.w, want && want === S.g ? 1 : 0, Math.min(1, dt * 5));
  if (S.w < 0.01 || !S.g) return;
  const r = P.rightArm, l = P.leftArm, rl = r.userData.lower, ll = l.userData.lower, t = S.t, k = S.w;
  const set = (o, x, y, z) => { o.rotation.x = lerp(o.rotation.x, x, k); o.rotation.y = lerp(o.rotation.y, y, k); o.rotation.z = lerp(o.rotation.z, z, k); };
  switch (S.g) {
    case 'beat': set(r, -0.55 - 0.25 * Math.max(0, Math.sin(t * 4.2)), 0, -0.1); if (rl) set(rl, -0.9, 0, 0); break;
    case 'open': set(r, -0.7, 0, -0.45 - 0.1 * Math.sin(t * 3)); set(l, -0.7, 0, 0.45 + 0.1 * Math.sin(t * 3)); if (rl) set(rl, -0.5, 0, 0); if (ll) set(ll, -0.5, 0, 0); break;
    case 'fist': set(r, -1.25 - 0.2 * Math.abs(Math.sin(t * 7)), 0, 0.1); if (rl) set(rl, -1.3, 0, 0); break;
    case 'hands': set(r, -1.5, 0, -0.3); set(l, -1.5, 0, 0.3); if (rl) set(rl, -0.9, 0, 0); if (ll) set(ll, -0.9, 0, 0); break;
    case 'guard': set(r, -1.3, 0, 0.3); set(l, -1.3, 0, -0.3); if (rl) set(rl, -1.6, 0, 0); if (ll) set(ll, -1.6, 0, 0); break;
    case 'fold': set(r, -0.95, 0, 0.75); set(l, -0.95, 0, -0.75); if (rl) set(rl, -1.5, 0, 0); if (ll) set(ll, -1.5, 0, 0); break;
    case 'chin': set(r, -1.35, 0, 0.45); if (rl) set(rl, -1.9, 0, 0); set(l, -0.6, 0, -0.6); if (ll) set(ll, -1.3, 0, 0); break;
    case 'low': set(r, 0.08, 0, 0.12); set(l, 0.08, 0, -0.12); break;
  }
}
