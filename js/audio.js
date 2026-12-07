// Blockhaven's sound engine: every sound is synthesised live with Web Audio (no files to download).
// Layered oscillators, filtered noise, envelopes and pitch sweeps, with a little random variation on
// every play so nothing sounds copy-pasted. World sounds are placed by distance and direction from the
// camera. A voice cap, per-sound rate limits and a limiter on the master keep it from ever getting loud.
//
//   sfx(name, { at, vol, pitch, ...})   a named sound from the library below (at = world position)
//   playSound(material, 'dig'|'place'|'hit'|'step', at)   block sounds per material
//   playTone(freq, dur, type, gain)     the old simple beep, now a richer voice (kept for every old call)
//   atPos(pos, fn)                      anything played inside fn is placed at pos
//   setAmbience({...})                  wind, birds, night insects, space hum, water, lava, fire beds

let ctx = null, master = null, limiter = null, sfxBus = null, ambBus = null, uiBus = null, muffle = null;
let verb = null, verbIn = null, white = null, pink = null, brown = null, vol = 0.5;
const listener = { cam: null };
let _at = null;            // set by atPos(): the world position the next sounds come from

// ---------------------------------------------------------------- setup
function makeNoise(c, kind, secs = 2) {
  const len = Math.floor(c.sampleRate * secs), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'white') d[i] = w;
    else if (kind === 'pink') { b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
  }
  return buf;
}
function makeVerb(c) {
  // A soft room/hall tail from decaying stereo noise.
  const secs = 1.6, len = Math.floor(c.sampleRate * secs), buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) { const k = i / len; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - k, 3.2) * (i < 200 ? i / 200 : 1); } }
  const conv = c.createConvolver(); conv.buffer = buf; return conv;
}
function ensure() {
  if (ctx) return ctx;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = vol;
    // Glue compressor, then a hard-ish limiter: nothing escapes above about -3 dB.
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -20; glue.knee.value = 10; glue.ratio.value = 3.5; glue.attack.value = 0.006; glue.release.value = 0.25;
    limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -6; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.001; limiter.release.value = 0.12;
    muffle = ctx.createBiquadFilter(); muffle.type = 'lowpass'; muffle.frequency.value = 20000; muffle.Q.value = 0.5;
    sfxBus = ctx.createGain(); ambBus = ctx.createGain(); uiBus = ctx.createGain();
    sfxBus.gain.value = 1; ambBus.gain.value = 0.55; uiBus.gain.value = 0.8;
    sfxBus.connect(muffle); ambBus.connect(muffle); muffle.connect(glue); uiBus.connect(glue);
    glue.connect(master); master.connect(limiter); limiter.connect(ctx.destination);
    verb = makeVerb(ctx); verbIn = ctx.createGain(); verbIn.gain.value = 0.35;
    const vOut = ctx.createGain(); vOut.gain.value = 0.5; verbIn.connect(verb); verb.connect(vOut); vOut.connect(muffle);
    white = makeNoise(ctx, 'white'); pink = makeNoise(ctx, 'pink'); brown = makeNoise(ctx, 'brown', 3);
  } catch { ctx = null; }
  return ctx;
}
export function setVolume(v) { vol = v; if (master) master.gain.setTargetAtTime(v, ctx.currentTime, 0.05); }
export function resumeAudio() { const c = ensure(); if (c && c.state === 'suspended') c.resume(); }
export function bindListener(camera) { listener.cam = camera; }
export function atPos(pos, fn) { const was = _at; _at = pos; try { fn(); } finally { _at = was; } }
// Under water everything goes muffled and dull.
export function setUnderwater(on) { if (!ctx) return; muffle.frequency.setTargetAtTime(on ? 650 : 20000, ctx.currentTime, 0.08); }
const live = () => ctx && vol > 0 && ctx.state === 'running';

// ---------------------------------------------------------------- voices, caps and rate limits
const MAX_VOICES = 36;
let voices = [];                          // { end, key }
const lastKey = new Map();
function admit(key, dur, { gap = 0.025, per = 4, prio = false } = {}) {
  const now = ctx.currentTime;
  if (voices.length > 8) voices = voices.filter(v => v.end > now);
  const lk = lastKey.get(key);
  if (lk !== undefined && now - lk < gap) return false;
  let same = 0; for (const v of voices) if (v.key === key && v.end > now) same++;
  if (same >= per) return false;
  if (voices.length >= MAX_VOICES) {
    if (!prio) return false;
    voices.sort((a, b) => a.end - b.end); voices.shift();
  }
  lastKey.set(key, now); voices.push({ end: now + dur, key });
  if (lastKey.size > 400) lastKey.clear();
  return true;
}

// Where a sound sits: returns { gain, pan, cut } for a world position, or null when it's too far.
const P = v => (!v ? null : Array.isArray(v) ? { x: v[0], y: v[1], z: v[2] } : v);
function place(at, range = 40) {
  const cam = listener.cam; if (!cam || !at) return { gain: 1, pan: 0, cut: 20000 };
  const e = cam.matrixWorld.elements;
  const dx = at.x - e[12], dy = at.y - e[13], dz = at.z - e[14];
  const d = Math.hypot(dx, dy, dz); if (d > range) return null;
  const inv = d > 0.001 ? 1 / d : 0;
  const pan = d < 0.8 ? 0 : (dx * e[0] + dy * e[1] + dz * e[2]) * inv;          // camera right axis
  const front = d < 0.8 ? 1 : -(dx * e[8] + dy * e[9] + dz * e[10]) * inv;      // camera looks down -z
  const ref = range * 0.12;
  let gain = ref / (ref + Math.max(0, d - 1) * 1.1);
  gain *= Math.max(0, 1 - Math.pow(d / range, 3));                              // fade right out at the edge
  if (front < 0) gain *= 1 + front * 0.18;                                       // a touch quieter behind you
  const cut = Math.max(900, 18000 * Math.pow(1 - d / range, 1.6)) * (front < 0 ? 0.7 : 1);
  return { gain, pan: Math.max(-0.92, Math.min(0.92, pan * 0.85)), cut };
}

// Opens a voice: returns its input node and start time, or null if muted/capped/out of range.
function voice(key, dur, o = {}) {
  if (!live()) return null;
  const at = P(o.at !== undefined ? o.at : _at);
  const pl = place(at, o.range || 40); if (!pl || pl.gain < 0.01) return null;
  if (!admit(key, dur, o)) return null;
  const c = ctx, t = c.currentTime + (o.delay || 0) + 0.004;
  const inp = c.createGain(); inp.gain.value = (o.vol ?? 1) * pl.gain;
  let tail = inp;
  if (at) {
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = pl.cut; tail.connect(lp); tail = lp;
    if (c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = pl.pan; tail.connect(pn); tail = pn; }
  } else if (o.pan && c.createStereoPanner) { const pn = c.createStereoPanner(); pn.pan.value = o.pan; tail.connect(pn); tail = pn; }
  tail.connect(o.bus === 'ui' ? uiBus : o.bus === 'amb' ? ambBus : sfxBus);
  if (o.verb) { const s = c.createGain(); s.gain.value = o.verb; tail.connect(s); s.connect(verbIn); }
  setTimeout(() => { try { inp.disconnect(); } catch { /* gone */ } }, (dur + (o.delay || 0) + (o.verb ? 1.8 : 0.3)) * 1000);
  return { out: inp, t, c };
}

// ---------------------------------------------------------------- building blocks
const R = (a = 1) => (Math.random() * 2 - 1) * a;
const vary = (k = 0.05) => 1 + R(k);
function env(g, t, a, peak, dur, curve = 'exp') {
  g.setValueAtTime(0.0001, t);
  if (a <= 0.001) g.setValueAtTime(peak, t); else g.linearRampToValueAtTime(peak, t + a);
  if (curve === 'lin') g.linearRampToValueAtTime(0.0001, t + dur);
  else g.exponentialRampToValueAtTime(0.0001, t + Math.max(a + 0.005, dur));
}
// One oscillator: o = { type, f, f1, dur, a, g, at (start offset), sweep: 'exp'|'lin', det, vib: [rate, depth], fm: [ratio, index], filt: {type,f,f1,q} }
function osc(V, o) {
  const c = V.c, t = V.t + (o.at || 0), dur = o.dur || 0.2;
  const s = c.createOscillator(); s.type = o.type || 'sine';
  const f = Math.max(10, o.f), f1 = o.f1 ? Math.max(10, o.f1) : 0;
  s.frequency.setValueAtTime(f, t);
  if (f1) { if (o.sweep === 'lin') s.frequency.linearRampToValueAtTime(f1, t + (o.st || dur)); else s.frequency.exponentialRampToValueAtTime(f1, t + (o.st || dur)); }
  if (o.det) s.detune.value = o.det;
  if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; l.connect(lg); lg.connect(s.frequency); l.start(t); l.stop(t + dur + 0.05); }
  if (o.fm) { const m = c.createOscillator(), mg = c.createGain(); m.frequency.value = f * o.fm[0]; mg.gain.value = f * o.fm[1]; if (f1) m.frequency.exponentialRampToValueAtTime(f1 * o.fm[0], t + dur); m.connect(mg); mg.connect(s.frequency); m.start(t); m.stop(t + dur + 0.05); }
  const g = c.createGain(); env(g.gain, t, o.a ?? 0.005, o.g ?? 0.2, dur, o.curve);
  let n = s; n.connect(g); n = g;
  if (o.filt) n = filt(V, n, o.filt, t, dur);
  if (o.am) { const a = c.createGain(), l = c.createOscillator(), lg = c.createGain(); a.gain.value = 1 - o.am[1]; l.frequency.value = o.am[0]; lg.gain.value = o.am[1]; l.connect(lg); lg.connect(a.gain); l.start(t); l.stop(t + dur + 0.05); n.connect(a); n = a; }
  n.connect(o.to || V.out);
  s.start(t); s.stop(t + dur + 0.05);
  return s;
}
// Filtered noise burst: o = { buf: 'white'|'pink'|'brown', dur, a, g, at, filt: {type, f, f1, q}, rate }
function nz(V, o) {
  const c = V.c, t = V.t + (o.at || 0), dur = o.dur || 0.2;
  const s = c.createBufferSource(); s.buffer = o.buf === 'pink' ? pink : o.buf === 'brown' ? brown : white;
  s.loop = true; if (o.rate) s.playbackRate.value = o.rate;
  const g = c.createGain(); env(g.gain, t, o.a ?? 0.003, o.g ?? 0.2, dur, o.curve);
  let n = s; if (o.filt) n = filt(V, n, o.filt, t, dur); n.connect(g); n = g;
  if (o.am) { const a = c.createGain(), l = c.createOscillator(), lg = c.createGain(); a.gain.value = 1 - o.am[1]; l.frequency.value = o.am[0]; lg.gain.value = o.am[1]; l.connect(lg); lg.connect(a.gain); l.start(t); l.stop(t + dur + 0.05); n.connect(a); n = a; }
  n.connect(o.to || V.out);
  s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
  return s;
}
function filt(V, n, f, t, dur) {
  const b = V.c.createBiquadFilter(); b.type = f.type || 'lowpass'; b.frequency.setValueAtTime(f.f, t); b.Q.value = f.q ?? 1;
  if (f.f1) b.frequency.exponentialRampToValueAtTime(Math.max(20, f.f1), t + (f.st || dur));
  n.connect(b); return b;
}
// Several noise "grains" (crunch, gravel, crackle).
function grains(V, n, o) { for (let i = 0; i < n; i++) nz(V, { dur: o.dur * vary(0.4), g: o.g * (0.5 + Math.random() * 0.6), at: (o.at || 0) + Math.random() * o.spread, filt: { type: 'bandpass', f: o.f * vary(0.35), q: o.q || 2 } }); }
// A struck bell/metal: inharmonic sine partials.
function bell(V, f, o = {}) { const P = o.partials || [[1, 1], [2.76, 0.5], [5.4, 0.25], [8.93, 0.12]]; for (const [r, k] of P) osc(V, { f: f * r, dur: (o.dur || 1) / Math.sqrt(r), g: (o.g || 0.1) * k, a: 0.002, at: o.at, type: 'sine' }); }
// A vowel: a buzzy source through two formant band-passes.
const VOWELS = { a: [800, 1200], e: [500, 1900], i: [320, 2400], o: [500, 900], u: [350, 700] };
function vowel(V, f, f1, dur, o = {}) {
  const c = V.c, t = V.t + (o.at || 0), [F1, F2] = VOWELS[o.v || 'a'];
  const s = c.createOscillator(); s.type = o.type || 'sawtooth'; s.frequency.setValueAtTime(f, t); s.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1]; l.connect(lg); lg.connect(s.frequency); l.start(t); l.stop(t + dur + 0.05); }
  const g = c.createGain(); env(g.gain, t, o.a ?? 0.015, o.g ?? 0.15, dur);
  const fk = o.fk || 1;
  for (const [F, k] of [[F1 * fk, 1], [F2 * fk, 0.6]]) { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = F; b.Q.value = o.q || 6; const bg = c.createGain(); bg.gain.value = k * 2.2; s.connect(b); b.connect(bg); bg.connect(g); }
  g.connect(o.to || V.out); s.start(t); s.stop(t + dur + 0.05);
}

// ---------------------------------------------------------------- the old beep, made richer
// Every existing playTone call in the game now plays through this: a soft attack, a detuned twin for
// width, a filter that tames the harsh square/saw buzz, slight random pitch, and heavier layers for
// the big low booms (a noise rumble and a sub) so explosions and slams finally have weight.
export function playTone(freq = 440, dur = 0.12, type = 'square', gain = 0.15, o = {}) {
  if (!live()) return;
  const key = 't' + type[0] + Math.round(Math.log2(Math.max(20, freq)) * 6);
  const big = freq < 110 && dur >= 0.3 && gain >= 0.06;
  const V = voice(key, dur + 0.1, { gap: big ? 0.08 : 0.018, per: big ? 2 : 3, at: o.at, vol: o.vol, verb: big ? 0.25 : dur > 0.35 && type === 'sine' ? 0.2 : 0.06 });
  if (!V) return;
  const f = freq * vary(0.025), g = Math.min(0.32, gain) * vary(0.08), harsh = type === 'square' || type === 'sawtooth';
  const fl = { type: 'lowpass', f: Math.min(12000, f * (harsh ? 7 : 12)), f1: Math.min(9000, f * (harsh ? 2.5 : 6)), q: 0.7 };
  osc(V, { type, f, f1: f * 0.6, dur, a: Math.min(0.012, dur * 0.12), g: g * (harsh ? 0.75 : 1), filt: fl });
  if (harsh || type === 'triangle') osc(V, { type: type === 'triangle' ? 'sine' : type, f, f1: f * 0.6, dur, det: 9 + R(3), a: 0.008, g: g * 0.35, filt: fl });
  if (big) {   // booms: rumble + sub thump + a crack on top
    nz(V, { buf: 'brown', dur: dur * 1.3, a: 0.004, g: g * 1.6, filt: { type: 'lowpass', f: 900, f1: 120, q: 0.5 } });
    osc(V, { f: Math.max(32, f * 0.7), f1: 28, dur: dur * 0.9, g: g * 0.9, a: 0.003 });
    nz(V, { dur: 0.08, g: g * 0.6, filt: { type: 'bandpass', f: 1800, q: 0.8 } });
  } else if (freq < 200 && harsh && dur >= 0.1) {   // thumps/grunts: a body of filtered noise
    nz(V, { buf: 'pink', dur: dur * 0.6, g: g * 0.45, filt: { type: 'lowpass', f: 1400, f1: 300, q: 0.7 } });
  } else if (freq > 1100 && dur < 0.07) {           // clicks/zaps: a tiny transient so they "tick"
    nz(V, { dur: 0.015, g: g * 0.35, filt: { type: 'highpass', f: 3000 } });
  }
}

// ---------------------------------------------------------------- block materials
const MAT = { stone: 'stone', cloth: 'cloth', grass: 'grass', sand: 'sand', glass: 'glass', wood: 'wood', water: 'water', dirt: 'dirt', gravel: 'gravel', metal: 'metal', snow: 'snow' };
export function playSound(kind = 'stone', type = 'dig', at) {
  if (!live()) return;
  const m = MAT[kind] || 'stone';
  const step = type === 'step', hit = type === 'hit', place = type === 'place';
  const dur = step ? 0.14 : hit ? 0.12 : place ? 0.2 : m === 'glass' ? 0.6 : 0.35;
  const V = voice('b' + m + type[0], dur, { at, gap: step ? 0.06 : 0.03, per: step ? 2 : 3, vol: step ? 0.55 : hit ? 0.7 : 1 });
  if (!V) return;
  const k = step ? 0.5 : hit ? 0.65 : 1, p = vary(0.08);
  switch (m) {
    case 'stone':
      nz(V, { dur: dur * 0.7, g: 0.32 * k, filt: { type: 'bandpass', f: 1300 * p, f1: 700, q: 1.2 } });
      osc(V, { f: 140 * p, f1: 70, dur: 0.09, g: 0.25 * k });
      if (!step) grains(V, place ? 2 : 4, { dur: 0.03, g: 0.18 * k, f: 2600, spread: 0.08, q: 3 });
      break;
    case 'wood':
      osc(V, { type: 'triangle', f: 230 * p, f1: 180, dur: step ? 0.08 : 0.14, g: 0.3 * k });
      osc(V, { type: 'sine', f: 470 * p, f1: 380, dur: 0.07, g: 0.12 * k });
      nz(V, { dur: dur * 0.6, g: 0.22 * k, filt: { type: 'bandpass', f: 650 * p, q: 3 } });
      if (type === 'dig') grains(V, 3, { dur: 0.04, g: 0.14, f: 1500, spread: 0.12, q: 4 });   // splinters
      break;
    case 'dirt':
      nz(V, { buf: 'pink', dur, g: 0.42 * k, filt: { type: 'lowpass', f: 900 * p, f1: 350, q: 0.8 } });
      osc(V, { f: 95 * p, f1: 60, dur: 0.08, g: 0.18 * k });
      break;
    case 'grass':
      nz(V, { buf: 'pink', dur: dur * 0.8, g: 0.3 * k, filt: { type: 'lowpass', f: 800 * p, q: 0.7 } });
      nz(V, { dur, g: 0.16 * k, filt: { type: 'highpass', f: 2600 * p, q: 0.7 }, am: [24 + R(6), 0.7] });   // leafy rustle
      break;
    case 'sand':
      grains(V, step ? 4 : 8, { dur: 0.03, g: 0.17 * k, f: 3400, spread: dur * 0.7, q: 1.2 });
      nz(V, { dur, g: 0.12 * k, filt: { type: 'highpass', f: 2200, q: 0.5 } });
      break;
    case 'gravel':
      grains(V, step ? 6 : 11, { dur: 0.025, g: 0.2 * k, f: 1700, spread: dur * 0.8, q: 2.5 });
      nz(V, { buf: 'pink', dur: dur * 0.6, g: 0.14 * k, filt: { type: 'lowpass', f: 1200 } });
      break;
    case 'snow':
      grains(V, step ? 5 : 8, { dur: 0.04, g: 0.13 * k, f: 1900, spread: dur * 0.7, q: 1.5 });
      nz(V, { buf: 'pink', dur, g: 0.2 * k, filt: { type: 'lowpass', f: 1000 } });
      break;
    case 'cloth':
      nz(V, { buf: 'pink', dur, g: 0.32 * k, filt: { type: 'lowpass', f: 700 * p, f1: 400, q: 0.6 } });
      break;
    case 'glass':
      if (type === 'dig') {   // a proper shatter: tinkles over a crash
        nz(V, { dur: 0.25, g: 0.3, filt: { type: 'highpass', f: 3000, q: 0.6 } });
        for (let i = 0; i < 7; i++) osc(V, { f: 2200 + Math.random() * 3800, dur: 0.12 + Math.random() * 0.3, g: 0.06, at: Math.random() * 0.25, a: 0.001 });
      } else { bell(V, (step ? 2400 : 1900) * p, { dur: step ? 0.12 : 0.3, g: 0.07 * k }); nz(V, { dur: 0.03, g: 0.08 * k, filt: { type: 'highpass', f: 4000 } }); }
      break;
    case 'metal':
      bell(V, (step ? 520 : hit ? 640 : 380) * p, { dur: step ? 0.25 : type === 'dig' ? 0.9 : 0.5, g: 0.12 * k, partials: [[1, 1], [2.32, 0.6], [4.25, 0.35], [6.8, 0.2]] });
      nz(V, { dur: 0.05, g: 0.18 * k, filt: { type: 'bandpass', f: 3000, q: 1 } });
      break;
    case 'water':
      for (let i = 0; i < (step ? 2 : 4); i++) osc(V, { f: 300 + Math.random() * 400, f1: 900 + Math.random() * 600, dur: 0.06, g: 0.1 * k, at: Math.random() * 0.15 });
      nz(V, { buf: 'pink', dur, g: 0.2 * k, filt: { type: 'lowpass', f: 1500, f1: 500 } });
      break;
  }
}

// ---------------------------------------------------------------- the library
// Each recipe: (V, o) => void. o carries pitch (p), intensity (k) and anything the caller passes.
const LIB = {
  // ---- player
  jump: (V, o) => { nz(V, { buf: 'pink', dur: 0.12, g: 0.08, filt: { type: 'bandpass', f: 700, f1: 1500, q: 0.8 } }); osc(V, { f: 180 * o.p, f1: 260, dur: 0.08, g: 0.03 }); },
  land: (V, o) => { const k = o.k; nz(V, { buf: 'brown', dur: 0.12 + k * 0.2, g: 0.25 + k * 0.4, filt: { type: 'lowpass', f: 500 + k * 400, f1: 120 } }); osc(V, { f: 110 * o.p, f1: 45, dur: 0.1 + k * 0.15, g: 0.15 + k * 0.3 }); if (k > 0.5) nz(V, { dur: 0.05, g: 0.15 * k, filt: { type: 'bandpass', f: 1600 } }); },
  hurt: (V, o) => {   // an "oof": a short grunt with a punch underneath
    vowel(V, 210 * o.p, 140 * o.p, 0.2, { v: Math.random() < 0.5 ? 'u' : 'o', g: 0.38, a: 0.008 });
    nz(V, { buf: 'pink', dur: 0.09, g: 0.45, filt: { type: 'lowpass', f: 1800, f1: 300 } }); osc(V, { f: 120, f1: 60, dur: 0.1, g: 0.2 });
  },
  death: (V, o) => {
    vowel(V, 240 * o.p, 90, 0.9, { v: 'o', g: 0.2, vib: [6, 8] });
    for (let i = 0; i < 4; i++) osc(V, { type: 'triangle', f: [392, 330, 262, 196][i], dur: 0.45, g: 0.06, at: 0.25 + i * 0.22, filt: { type: 'lowpass', f: 1800 } });
    nz(V, { buf: 'brown', dur: 0.4, g: 0.35, at: 0.7, filt: { type: 'lowpass', f: 400 } });
  },
  eat: (V, o) => { for (let i = 0; i < 2; i++) nz(V, { dur: 0.05, g: 0.22, at: i * 0.06 + Math.random() * 0.02, filt: { type: 'bandpass', f: 1400 * vary(0.3), q: 2.5 } }); nz(V, { buf: 'pink', dur: 0.08, g: 0.12, filt: { type: 'lowpass', f: 600 } }); },
  eat_done: (V, o) => { osc(V, { f: 300 * o.p, f1: 120, dur: 0.14, g: 0.15, filt: { type: 'lowpass', f: 900 } }); osc(V, { type: 'triangle', f: 660, dur: 0.12, g: 0.07, at: 0.15 }); osc(V, { type: 'triangle', f: 880, dur: 0.18, g: 0.07, at: 0.24 }); },
  drink: (V, o) => { for (let i = 0; i < 3; i++) osc(V, { f: 260 + i * 40, f1: 520 + i * 60, dur: 0.07, g: 0.1, at: i * 0.12, filt: { type: 'lowpass', f: 1400 } }); },
  swing: (V, o) => nz(V, { dur: 0.16, g: 0.18 * o.k, filt: { type: 'bandpass', f: 600 * o.p, f1: 2600, q: 1.5 } }),
  punch: (V, o) => { nz(V, { buf: 'pink', dur: 0.08, g: 0.35 * o.k, filt: { type: 'lowpass', f: 2200, f1: 400 } }); osc(V, { f: 150 * o.p, f1: 55, dur: 0.12, g: 0.3 * o.k }); },
  pickup: (V, o) => { osc(V, { f: 700 * o.p, f1: 1300 * o.p, dur: 0.06, g: 0.1 }); osc(V, { f: 1500 * o.p, dur: 0.1, g: 0.05, at: 0.05 }); },
  splash: (V, o) => { const k = o.k; nz(V, { dur: 0.4 + k * 0.4, g: 0.3 + k * 0.3, filt: { type: 'bandpass', f: 1600, f1: 500, q: 0.6 } }); nz(V, { buf: 'brown', dur: 0.3, g: 0.3 * k, filt: { type: 'lowpass', f: 400 } }); for (let i = 0; i < 6; i++) osc(V, { f: 400 + Math.random() * 600, f1: 1000 + Math.random() * 800, dur: 0.05, g: 0.05, at: 0.05 + Math.random() * 0.4 }); },
  swim: (V, o) => nz(V, { buf: 'pink', dur: 0.3, g: 0.14, a: 0.08, filt: { type: 'bandpass', f: 700 * o.p, f1: 400, q: 1 } }),
  drip: (V, o) => osc(V, { f: 900 * o.p, f1: 1700, dur: 0.05, g: 0.025 }),
  // ---- UI
  click: (V, o) => { osc(V, { type: 'triangle', f: 1500 * o.p, f1: 1100, dur: 0.035, g: 0.08 }); nz(V, { dur: 0.012, g: 0.05, filt: { type: 'highpass', f: 4000 } }); },
  hover: (V, o) => osc(V, { f: 2200 * o.p, dur: 0.02, g: 0.025 }),
  select: (V, o) => { osc(V, { type: 'triangle', f: 880 * o.p, dur: 0.05, g: 0.07 }); osc(V, { type: 'triangle', f: 1320 * o.p, dur: 0.07, g: 0.06, at: 0.045 }); },
  deny: (V, o) => { osc(V, { type: 'square', f: 180, f1: 150, dur: 0.12, g: 0.045, filt: { type: 'lowpass', f: 900 } }); osc(V, { type: 'square', f: 150, f1: 120, dur: 0.14, g: 0.045, at: 0.1, filt: { type: 'lowpass', f: 900 } }); },
  inv_open: (V, o) => { nz(V, { buf: 'pink', dur: 0.14, g: 0.12, filt: { type: 'bandpass', f: 500, f1: 1600, q: 1 } }); osc(V, { type: 'triangle', f: 520, dur: 0.06, g: 0.06, at: 0.06 }); osc(V, { type: 'triangle', f: 780, dur: 0.08, g: 0.05, at: 0.1 }); },
  inv_close: (V, o) => { nz(V, { buf: 'pink', dur: 0.12, g: 0.1, filt: { type: 'bandpass', f: 1500, f1: 500, q: 1 } }); osc(V, { type: 'triangle', f: 620, dur: 0.06, g: 0.05, at: 0.04 }); },
  craft: (V, o) => { for (let i = 0; i < 3; i++) nz(V, { dur: 0.04, g: 0.15, at: i * 0.07, filt: { type: 'bandpass', f: 1200 + i * 300, q: 3 } }); osc(V, { type: 'triangle', f: 1046, dur: 0.15, g: 0.06, at: 0.22 }); },
  // ---- chests & doors
  chest_open: (V, o) => { osc(V, { type: 'sawtooth', f: 95 * o.p, f1: 140, dur: 0.35, g: 0.08, vib: [18, 10], filt: { type: 'bandpass', f: 700, q: 4 } }); osc(V, { type: 'triangle', f: 200, f1: 150, dur: 0.1, g: 0.18, at: 0.3 }); nz(V, { dur: 0.06, g: 0.15, at: 0.3, filt: { type: 'bandpass', f: 600, q: 2 } }); },
  chest_close: (V, o) => { nz(V, { buf: 'pink', dur: 0.12, g: 0.2, filt: { type: 'bandpass', f: 1400, f1: 400 } }); osc(V, { type: 'triangle', f: 160 * o.p, f1: 90, dur: 0.15, g: 0.28, at: 0.08 }); nz(V, { dur: 0.08, g: 0.15, at: 0.08, filt: { type: 'bandpass', f: 500, q: 2 } }); },
  door_open: (V, o) => { osc(V, { type: 'sawtooth', f: 160 * o.p, f1: 240, dur: 0.45, g: 0.15, vib: [26, 14], filt: { type: 'bandpass', f: 900, q: 5 } }); nz(V, { dur: 0.03, g: 0.12, filt: { type: 'bandpass', f: 2500, q: 3 } }); },
  door_close: (V, o) => { osc(V, { type: 'triangle', f: 140 * o.p, f1: 90, dur: 0.15, g: 0.28 }); nz(V, { buf: 'pink', dur: 0.1, g: 0.2, filt: { type: 'lowpass', f: 900 } }); nz(V, { dur: 0.03, g: 0.12, at: 0.05, filt: { type: 'bandpass', f: 2600, q: 3 } }); },
  // ---- elements
  fire_ignite: (V, o) => { nz(V, { dur: 0.5, g: 0.3, a: 0.06, filt: { type: 'bandpass', f: 300, f1: 2400, q: 0.7 } }); grains(V, 5, { dur: 0.02, g: 0.12, f: 2500, spread: 0.4, at: 0.1 }); },
  fire_crackle: (V, o) => grains(V, 3 + Math.floor(Math.random() * 3), { dur: 0.015, g: 0.14 * o.k, f: 2200, spread: 0.25, q: 1.2 }),
  sizzle: (V, o) => nz(V, { dur: 0.6, g: 0.18, a: 0.02, filt: { type: 'highpass', f: 3500 }, am: [30, 0.5] }),
  lava_pop: (V, o) => { osc(V, { f: 80 * o.p, f1: 220, dur: 0.12, g: 0.18 * o.k, filt: { type: 'lowpass', f: 600 } }); nz(V, { buf: 'brown', dur: 0.15, g: 0.15 * o.k, filt: { type: 'lowpass', f: 500 } }); },
  bubble: (V, o) => osc(V, { f: 250 * o.p, f1: 700 * o.p, dur: 0.05, g: 0.07 * o.k }),
  explosion: (V, o) => {
    const k = o.k;
    nz(V, { buf: 'brown', dur: 1.4 + k * 0.8, a: 0.002, g: 0.6 * k, filt: { type: 'lowpass', f: 1600, f1: 90, q: 0.5 } });
    nz(V, { dur: 0.25, g: 0.4 * k, filt: { type: 'bandpass', f: 1400, f1: 400, q: 0.6 } });
    osc(V, { f: 70 * o.p, f1: 24, dur: 0.9, g: 0.45 * k, a: 0.002 });
    grains(V, 10, { dur: 0.04, g: 0.12 * k, f: 1800, spread: 0.9, at: 0.15, q: 1.5 });  // debris
  },
  thunder: (V, o) => { nz(V, { dur: 0.08, g: 0.4, filt: { type: 'highpass', f: 1500 } }); nz(V, { buf: 'brown', dur: 2.2, a: 0.05, g: 0.6, filt: { type: 'lowpass', f: 700, f1: 80 }, am: [7, 0.4] }); },
  zap: (V, o) => { osc(V, { type: 'sawtooth', f: 1600 * o.p, f1: 200, dur: 0.15, g: 0.12, fm: [0.5, 2] , filt: { type: 'lowpass', f: 6000 } }); nz(V, { dur: 0.12, g: 0.15, filt: { type: 'highpass', f: 3000 }, am: [60, 0.8] }); },
  // ---- villagers: a babble of little vowel syllables
  babble: (V, o) => {
    const n = o.n || 3 + Math.floor(Math.random() * 3), base = (o.f || 200) * o.p, vs = 'aeiou';
    let t = 0;
    for (let i = 0; i < n; i++) {
      const d = 0.07 + Math.random() * 0.08, f = base * vary(0.12) * (i === n - 1 && o.ask ? 1.3 : 1);
      vowel(V, f, f * vary(0.15), d, { at: t, v: vs[Math.floor(Math.random() * 5)], g: 0.16, a: 0.012, fk: o.fk || 1 });
      t += d + 0.02 + Math.random() * 0.04;
    }
  },
  // ---- portals & the portal gun
  portal_gun: (V, o) => { osc(V, { type: 'sawtooth', f: 900 * o.p, f1: 180, dur: 0.22, g: 0.12, fm: [1.5, 1.5], filt: { type: 'lowpass', f: 5000, f1: 800 } }); osc(V, { f: 120, f1: 60, dur: 0.15, g: 0.2 }); nz(V, { dur: 0.18, g: 0.12, filt: { type: 'bandpass', f: 2500, f1: 600, q: 2 } }); },
  portal_open: (V, o) => {   // a swirling green whoomp
    nz(V, { dur: 1.0, a: 0.12, g: 0.3, filt: { type: 'bandpass', f: 300, f1: 2200, q: 3, st: 0.6 }, am: [9, 0.5] });
    osc(V, { f: 110 * o.p, f1: 330 * o.p, dur: 0.9, g: 0.12, vib: [7, 18], a: 0.08 });
    osc(V, { type: 'sawtooth', f: 55 * o.p, f1: 110, dur: 0.8, g: 0.08, filt: { type: 'lowpass', f: 600 }, a: 0.1 });
    osc(V, { f: 880 * o.p, f1: 1760, dur: 0.5, g: 0.04, at: 0.3, vib: [12, 30] });
  },
  portal_close: (V, o) => { nz(V, { dur: 0.6, a: 0.02, g: 0.3, filt: { type: 'bandpass', f: 2200, f1: 200, q: 3 } }); osc(V, { f: 330 * o.p, f1: 60, dur: 0.5, g: 0.13, vib: [9, 20] }); osc(V, { f: 70, f1: 40, dur: 0.15, g: 0.2, at: 0.45 }); },
  portal_whoosh: (V, o) => { nz(V, { dur: 0.7, a: 0.15, g: 0.35, filt: { type: 'bandpass', f: 400, f1: 3000, q: 1.2 } }); osc(V, { f: 200, f1: 900, dur: 0.6, g: 0.07, vib: [10, 30] }); },
  squelch: (V, o) => { for (let i = 0; i < 3; i++) osc(V, { f: 160 * o.p * vary(0.2), f1: 70, dur: 0.18, g: 0.12, at: i * 0.07, filt: { type: 'lowpass', f: 900 }, am: [30, 0.6] }); nz(V, { buf: 'pink', dur: 0.35, g: 0.18, filt: { type: 'bandpass', f: 500, f1: 250, q: 3 } }); },
  teleport: (V, o) => { osc(V, { f: 400 * o.p, f1: 2400, dur: 0.3, g: 0.1, vib: [30, 40] }); nz(V, { dur: 0.3, g: 0.15, filt: { type: 'bandpass', f: 800, f1: 4000, q: 2 } }); },
  // ---- Rick and Morty
  rick_blast: (V, o) => { LIB.portal_gun(V, o); nz(V, { dur: 0.5, g: 0.3, at: 0.08, filt: { type: 'bandpass', f: 2400, f1: 300, q: 1.5 } }); osc(V, { type: 'sawtooth', f: 300, f1: 60, dur: 0.45, g: 0.12, at: 0.08, fm: [0.5, 3], filt: { type: 'lowpass', f: 3000, f1: 300 } }); },
  flask_toss: (V, o) => { nz(V, { dur: 0.3, g: 0.15, filt: { type: 'bandpass', f: 800, f1: 2200, q: 2 } }); osc(V, { f: 1400, f1: 900, dur: 0.25, g: 0.03, vib: [20, 40] }); },
  flask_smash: (V, o) => { playSound('glass', 'dig', o.at); nz(V, { dur: 0.9, a: 0.05, g: 0.18, at: 0.1, filt: { type: 'highpass', f: 2500 }, am: [40, 0.6] }); for (let i = 0; i < 8; i++) osc(V, { f: 300 + Math.random() * 500, f1: 900 + Math.random() * 900, dur: 0.05, g: 0.05, at: 0.15 + Math.random() * 0.6 }); },
  burp: (V, o) => {   // Rick's trademark: a long, gargly belch
    const d = 0.55 + Math.random() * 0.35;
    vowel(V, 95 * o.p, 70 * o.p, d, { v: Math.random() < 0.5 ? 'o' : 'a', g: 0.3, a: 0.03, q: 4, vib: [11, 14], type: 'sawtooth' });
    nz(V, { buf: 'brown', dur: d, a: 0.03, g: 0.2, filt: { type: 'bandpass', f: 500, q: 2 }, am: [22, 0.8] });
  },
  rick_drop: (V, o) => { LIB.portal_open(V, o); osc(V, { f: 1800, f1: 300, dur: 0.9, g: 0.06, at: 0.3, sweep: 'lin' }); },
  slam: (V, o) => { const k = o.k; nz(V, { buf: 'brown', dur: 0.6 + k * 0.4, g: 0.55 * k, filt: { type: 'lowpass', f: 900, f1: 80 } }); osc(V, { f: 90 * o.p, f1: 30, dur: 0.5, g: 0.45 * k }); grains(V, 6, { dur: 0.04, g: 0.12 * k, f: 1600, spread: 0.4, at: 0.05 }); },
  morty_shot: (V, o) => { osc(V, { type: 'square', f: 1900 * o.p, f1: 260, dur: 0.18, g: 0.08, filt: { type: 'lowpass', f: 7000, f1: 1200 } }); osc(V, { f: 950 * o.p, f1: 130, dur: 0.18, g: 0.08 }); nz(V, { dur: 0.04, g: 0.08, filt: { type: 'highpass', f: 3000 } }); },
  morty_flurry: (V, o) => { for (let i = 0; i < 5; i++) { const p = o.p * (1 + i * 0.06); osc(V, { type: 'square', f: 1700 * p, f1: 300, dur: 0.1, g: 0.06, at: i * 0.09, filt: { type: 'lowpass', f: 6000 } }); } },
  morty_yelp: (V, o) => vowel(V, 420 * o.p, 620 * o.p, 0.3, { v: 'a', g: 0.18, vib: [9, 20] }),
  // ---- hero powers (families; powers.js picks one per ability)
  pw_beam: (V, o) => { osc(V, { type: 'sawtooth', f: 220 * o.p, f1: 180, dur: 0.5, g: 0.1, vib: [40, 20], filt: { type: 'lowpass', f: 3000 } }); osc(V, { f: 1320 * o.p, dur: 0.5, g: 0.04, vib: [9, 15] }); nz(V, { dur: 0.45, g: 0.12, filt: { type: 'bandpass', f: 2500 * o.p, q: 2 }, am: [45, 0.6] }); },
  pw_blast: (V, o) => { osc(V, { type: 'sawtooth', f: 700 * o.p, f1: 120, dur: 0.25, g: 0.12, fm: [0.5, 1.5], filt: { type: 'lowpass', f: 5000, f1: 600 } }); nz(V, { dur: 0.2, g: 0.18, filt: { type: 'bandpass', f: 1800, f1: 500, q: 1 } }); osc(V, { f: 120, f1: 50, dur: 0.15, g: 0.2 }); },
  pw_fire: (V, o) => { nz(V, { dur: 0.55, a: 0.05, g: 0.35, filt: { type: 'bandpass', f: 400, f1: 1800, q: 0.8 } }); nz(V, { buf: 'brown', dur: 0.5, g: 0.3, filt: { type: 'lowpass', f: 500 } }); grains(V, 5, { dur: 0.02, g: 0.12, f: 2600, spread: 0.4 }); },
  pw_ice: (V, o) => { for (let i = 0; i < 5; i++) osc(V, { f: (1800 + i * 430) * o.p, dur: 0.4, g: 0.04, at: i * 0.03, a: 0.002 }); nz(V, { dur: 0.35, g: 0.15, filt: { type: 'highpass', f: 5000 } }); grains(V, 4, { dur: 0.02, g: 0.1, f: 3500, spread: 0.2 }); },
  pw_electric: (V, o) => { for (let i = 0; i < 4; i++) nz(V, { dur: 0.05 + Math.random() * 0.06, g: 0.22, at: i * 0.05 + Math.random() * 0.03, filt: { type: 'bandpass', f: 1500 + Math.random() * 3000, q: 1 } }); osc(V, { type: 'sawtooth', f: 60, dur: 0.35, g: 0.1, am: [50, 0.9], filt: { type: 'lowpass', f: 2500 } }); },
  pw_punch: (V, o) => { LIB.punch(V, { ...o, k: 1.3 }); nz(V, { dur: 0.12, g: 0.15, filt: { type: 'bandpass', f: 500, f1: 2400, q: 1 } }); },
  pw_smash: (V, o) => LIB.slam(V, { ...o, k: 1 }),
  pw_whoosh: (V, o) => nz(V, { dur: 0.45, a: 0.08, g: 0.3, filt: { type: 'bandpass', f: 300 * o.p, f1: 2000, q: 1.5 } }),
  pw_shield: (V, o) => { for (const r of [1, 1.5, 2]) osc(V, { f: 330 * r * o.p, dur: 0.6, g: 0.05, a: 0.05, vib: [5, 4] }); nz(V, { dur: 0.3, g: 0.08, filt: { type: 'bandpass', f: 1500, f1: 400, q: 2 } }); },
  pw_magic: (V, o) => { for (let i = 0; i < 6; i++) osc(V, { f: [880, 1108, 1318, 1760, 2217, 2637][i] * o.p, dur: 0.35, g: 0.04, at: i * 0.04, a: 0.002 }); nz(V, { dur: 0.5, a: 0.1, g: 0.08, filt: { type: 'bandpass', f: 4000, q: 3 } }); },
  pw_dark: (V, o) => { osc(V, { type: 'sawtooth', f: 55 * o.p, dur: 0.8, g: 0.12, a: 0.1, det: 15, filt: { type: 'lowpass', f: 500 } }); osc(V, { type: 'sawtooth', f: 58 * o.p, dur: 0.8, g: 0.1, a: 0.1, filt: { type: 'lowpass', f: 500 } }); nz(V, { dur: 0.7, a: 0.2, g: 0.15, filt: { type: 'bandpass', f: 300, f1: 1200, q: 4 } }); },
  pw_web: (V, o) => { nz(V, { dur: 0.1, g: 0.25, filt: { type: 'bandpass', f: 3000, f1: 1200, q: 2 } }); osc(V, { f: 2400 * o.p, f1: 900, dur: 0.08, g: 0.06 }); },
  pw_speed: (V, o) => { nz(V, { dur: 0.6, a: 0.02, g: 0.3, filt: { type: 'bandpass', f: 3000, f1: 500, q: 1 } }); osc(V, { type: 'sawtooth', f: 200, f1: 900, dur: 0.3, g: 0.06, filt: { type: 'lowpass', f: 3000 } }); },
  pw_heal: (V, o) => { [523, 659, 784, 1046].forEach((f, i) => osc(V, { f: f * o.p, dur: 0.5, g: 0.05, at: i * 0.07, a: 0.01 })); },
  pw_tech: (V, o) => { osc(V, { type: 'square', f: 440 * o.p, f1: 880, dur: 0.12, g: 0.05, filt: { type: 'lowpass', f: 3000 } }); osc(V, { type: 'square', f: 660 * o.p, f1: 1320, dur: 0.12, g: 0.05, at: 0.08, filt: { type: 'lowpass', f: 3000 } }); nz(V, { dur: 0.25, g: 0.1, filt: { type: 'bandpass', f: 2000, q: 4 }, am: [35, 0.7] }); },
  pw_on: (V, o) => { osc(V, { f: 300 * o.p, f1: 900 * o.p, dur: 0.3, g: 0.08 }); osc(V, { type: 'triangle', f: 600 * o.p, f1: 1800 * o.p, dur: 0.25, g: 0.04, at: 0.05 }); },
  pw_off: (V, o) => { osc(V, { f: 900 * o.p, f1: 300 * o.p, dur: 0.3, g: 0.07 }); },
  proj_hit: (V, o) => { nz(V, { dur: 0.12, g: 0.25 * o.k, filt: { type: 'bandpass', f: 1500 * o.p, f1: 400, q: 1 } }); osc(V, { f: 160, f1: 60, dur: 0.1, g: 0.18 * o.k }); },
  // ---- bosses
  roar: (V, o) => {   // layered: a growling throat, a breathy rasp and a sub
    const d = 1.2 * (o.len || 1), p = o.p;
    vowel(V, 90 * p, 55 * p, d, { v: 'a', g: 0.35, a: 0.08, q: 3, vib: [13, 9], fk: 0.7 });
    osc(V, { type: 'sawtooth', f: 46 * p, f1: 34 * p, dur: d, g: 0.2, a: 0.1, am: [17, 0.6], filt: { type: 'lowpass', f: 700 } });
    nz(V, { dur: d, a: 0.1, g: 0.3, filt: { type: 'bandpass', f: 900 * p, f1: 500, q: 1.2 }, am: [23, 0.6] });
    osc(V, { f: 40, f1: 28, dur: d, g: 0.3, a: 0.05 });
  },
  boss_slam: (V, o) => LIB.slam(V, { ...o, k: 1.4 }),
  boss_beam: (V, o) => { osc(V, { type: 'sawtooth', f: 110 * o.p, dur: 0.9, g: 0.14, a: 0.05, vib: [30, 15], filt: { type: 'lowpass', f: 2200 } }); osc(V, { type: 'sawtooth', f: 111.5 * o.p, dur: 0.9, g: 0.12, a: 0.05, filt: { type: 'lowpass', f: 2200 } }); nz(V, { dur: 0.9, a: 0.05, g: 0.2, filt: { type: 'bandpass', f: 2000, q: 2 }, am: [55, 0.6] }); },
  boss_charge: (V, o) => { osc(V, { type: 'sawtooth', f: 60 * o.p, f1: 400 * o.p, dur: 1.0, g: 0.1, a: 0.3, filt: { type: 'lowpass', f: 400, f1: 4000 } }); nz(V, { dur: 1.0, a: 0.5, g: 0.18, filt: { type: 'bandpass', f: 300, f1: 3000, q: 3 } }); },
  boss_spawn: (V, o) => { LIB.roar(V, { ...o, len: 1.4 }); osc(V, { f: 55, dur: 2.2, g: 0.25, a: 0.3 }); nz(V, { buf: 'brown', dur: 2, a: 0.4, g: 0.35, filt: { type: 'lowpass', f: 300 } }); },
  boss_defeat: (V, o) => {
    LIB.explosion(V, { ...o, k: 1 });
    vowel(V, 120 * o.p, 40, 2.0, { v: 'o', g: 0.3, a: 0.05, vib: [8, 12], fk: 0.7 });
    [262, 330, 392, 523, 659].forEach((f, i) => { osc(V, { type: 'triangle', f, dur: 2.6, g: 0.05, at: 1.0 + i * 0.12, a: 0.05, filt: { type: 'lowpass', f: 3000 } }); osc(V, { f: f * 2, dur: 2, g: 0.02, at: 1.0 + i * 0.12, a: 0.05 }); });
  },
  // ---- story & progress
  quest_done: (V, o) => { [659, 880, 1175].forEach((f, i) => bell(V, f, { dur: 0.9, g: 0.07, at: i * 0.11 })); osc(V, { type: 'triangle', f: 330, dur: 0.8, g: 0.06, at: 0.22, a: 0.02 }); },
  quest_big: (V, o) => {
    [523, 659, 784, 1046].forEach((f, i) => { osc(V, { type: 'sawtooth', f, dur: 0.18, g: 0.04, at: i * 0.1, filt: { type: 'lowpass', f: 2400 } }); bell(V, f * 2, { dur: 0.6, g: 0.04, at: i * 0.1 }); });
    [523, 659, 784, 1046].forEach(f => osc(V, { type: 'triangle', f, dur: 1.6, g: 0.05, at: 0.45, a: 0.03, vib: [5, 3] }));
    nz(V, { dur: 1.6, a: 0.4, g: 0.05, at: 0.4, filt: { type: 'highpass', f: 6000 } });
  },
  chapter: (V, o) => {   // a cinematic swell into a bright chord
    nz(V, { dur: 1.2, a: 1.0, g: 0.18, filt: { type: 'bandpass', f: 300, f1: 3000, q: 1, st: 1.1 } });
    osc(V, { f: 55, f1: 41, dur: 2.6, g: 0.3, at: 1.05, a: 0.005 });
    [131, 196, 262, 330, 392, 523].forEach(f => osc(V, { type: 'sawtooth', f, dur: 2.4, g: 0.035, at: 1.05, a: 0.02, det: R(8), filt: { type: 'lowpass', f: 3000, f1: 800 } }));
  },
  fail: (V, o) => [392, 370, 349, 330].forEach((f, i) => osc(V, { type: 'triangle', f, dur: i === 3 ? 0.6 : 0.2, g: 0.07, at: i * 0.18, vib: i === 3 ? [6, 6] : null })),
  levelup: (V, o) => [523, 659, 784, 1046, 1318].forEach((f, i) => osc(V, { type: 'square', f, dur: 0.12, g: 0.04, at: i * 0.06, filt: { type: 'lowpass', f: 3000 } })),
  // ---- cutscenes
  cs_start: (V, o) => { nz(V, { dur: 0.9, a: 0.4, g: 0.15, filt: { type: 'bandpass', f: 200, f1: 1500, q: 1 } }); osc(V, { f: 65, dur: 1.6, g: 0.18, a: 0.5 }); osc(V, { f: 98, dur: 1.6, g: 0.08, a: 0.6 }); },
  cs_end: (V, o) => { nz(V, { dur: 0.6, a: 0.02, g: 0.12, filt: { type: 'bandpass', f: 1500, f1: 200, q: 1 } }); },
  cs_cut: (V, o) => nz(V, { dur: 0.18, a: 0.01, g: 0.07, filt: { type: 'bandpass', f: 600, f1: 2500, q: 1 } }),
  cs_title: (V, o) => {   // "BRAAAM"
    for (const f of [55, 82.5, 110]) { osc(V, { type: 'sawtooth', f, dur: 2.4, g: 0.1, a: 0.04, det: -8, filt: { type: 'lowpass', f: 1800, f1: 300 } }); osc(V, { type: 'sawtooth', f, dur: 2.4, g: 0.1, a: 0.04, det: 8, filt: { type: 'lowpass', f: 1800, f1: 300 } }); }
    osc(V, { f: 40, f1: 30, dur: 1.5, g: 0.35 }); nz(V, { buf: 'brown', dur: 1.8, g: 0.3, filt: { type: 'lowpass', f: 500, f1: 100 } });
  },
  cs_line: (V, o) => osc(V, { type: 'triangle', f: (o.f || 700) * o.p, dur: 0.04, g: 0.035 }),
  // ---- doom's dark magic and its domain
  doom_bolt: (V, o) => { osc(V, { type: 'sawtooth', f: 900 * o.p, f1: 90, dur: 0.4, g: 0.13, fm: [0.25, 3], filt: { type: 'lowpass', f: 5000, f1: 500 } }); nz(V, { dur: 0.35, g: 0.18, filt: { type: 'bandpass', f: 1200, f1: 300, q: 2 }, am: [45, 0.7] }); },
  domain: (V, o) => { LIB.pw_dark(V, o); osc(V, { f: 37, dur: 2.5, g: 0.3, a: 0.6 }); nz(V, { dur: 2.2, a: 1.2, g: 0.15, filt: { type: 'bandpass', f: 200, f1: 1800, q: 4, st: 2 } }); },
  // ---- ufo & ships
  ufo_beam: (V, o) => { osc(V, { f: 300 * o.p, dur: 0.8, g: 0.08, vib: [6, 120], a: 0.1 }); osc(V, { f: 600 * o.p, dur: 0.8, g: 0.03, vib: [6, 240], a: 0.1 }); },
  laser: (V, o) => { osc(V, { type: 'square', f: 2400 * o.p, f1: 400, dur: 0.14, g: 0.07, filt: { type: 'lowpass', f: 6000 } }); osc(V, { f: 1200 * o.p, f1: 200, dur: 0.14, g: 0.06 }); },
};

// ---- creature voices
const MOBV = {
  hen: (V, o) => { const n = 2 + Math.floor(Math.random() * 3); for (let i = 0; i < n; i++) vowel(V, 600 * o.p, 520 * o.p, 0.06, { at: i * 0.11, v: 'e', g: 0.13, q: 8, type: 'square' }); if (Math.random() < 0.4) vowel(V, 700 * o.p, 950 * o.p, 0.22, { at: n * 0.11, v: 'a', g: 0.13, type: 'square' }); },
  boar: (V, o) => { for (let i = 0; i < 2; i++) { vowel(V, 95 * o.p, 80 * o.p, 0.16, { at: i * 0.2, v: 'o', g: 0.25, q: 3 }); nz(V, { buf: 'pink', dur: 0.15, at: i * 0.2, g: 0.18, filt: { type: 'bandpass', f: 600, q: 2 }, am: [35, 0.8] }); } },
  yak: (V, o) => vowel(V, 70 * o.p, 62 * o.p, 0.9, { v: 'u', g: 0.32, a: 0.1, q: 4, vib: [4, 3], fk: 0.8 }),
  sheep: (V, o) => vowel(V, 300 * o.p, 270 * o.p, 0.55, { v: 'a', g: 0.22, a: 0.03, vib: [7.5, 18], q: 5 }),
  bunny: (V, o) => osc(V, { f: 1600 * o.p, f1: 2100 * o.p, dur: 0.05, g: 0.05 }),
  shade: (V, o) => { nz(V, { dur: 1.1, a: 0.3, g: 0.25, filt: { type: 'bandpass', f: 400, f1: 1600, q: 7 }, am: [5, 0.6] }); osc(V, { f: 70 * o.p, dur: 1.1, g: 0.12, a: 0.3, det: 20, vib: [3, 4] }); osc(V, { f: 73 * o.p, dur: 1.1, g: 0.1, a: 0.3 }); },
  thornback: (V, o) => { osc(V, { type: 'sawtooth', f: 52 * o.p, f1: 45, dur: 0.7, g: 0.22, am: [21, 0.7], filt: { type: 'lowpass', f: 600 } }); vowel(V, 70 * o.p, 55, 0.7, { v: 'o', g: 0.18, fk: 0.6 }); },
  villager: (V, o) => LIB.babble(V, { ...o, n: 2, f: 170 }),
  alien: (V, o) => { osc(V, { f: 700 * o.p, f1: 1100 * o.p, dur: 0.3, g: 0.07, fm: [1.41, 2] }); osc(V, { f: 1000 * o.p, f1: 600 * o.p, dur: 0.25, g: 0.06, at: 0.2, fm: [2.2, 1.5] }); },
  deer: (V, o) => { nz(V, { dur: 0.12, g: 0.25, filt: { type: 'bandpass', f: 1200, q: 1.5 } }); vowel(V, 480 * o.p, 380 * o.p, 0.25, { at: 0.08, v: 'e', g: 0.12, vib: [9, 12] }); },
  fox: (V, o) => { for (let i = 0; i < 2; i++) vowel(V, 900 * o.p, 1300 * o.p, 0.08, { at: i * 0.1, v: 'i', g: 0.16, type: 'square' }); },
  frog: (V, o) => { osc(V, { type: 'square', f: 160 * o.p, dur: 0.1, g: 0.12, am: [45, 1], filt: { type: 'lowpass', f: 1200 } }); osc(V, { type: 'square', f: 210 * o.p, dur: 0.14, g: 0.12, at: 0.13, am: [50, 1], filt: { type: 'lowpass', f: 1300 } }); },
  turtle: (V, o) => nz(V, { dur: 0.3, a: 0.05, g: 0.15, filt: { type: 'highpass', f: 2000 } }),
  camel: (V, o) => { vowel(V, 95 * o.p, 75 * o.p, 0.8, { v: 'o', g: 0.3, vib: [14, 8], q: 3 }); nz(V, { buf: 'pink', dur: 0.8, g: 0.15, filt: { type: 'bandpass', f: 700, q: 2 }, am: [27, 0.7] }); },
  penguin: (V, o) => { vowel(V, 520 * o.p, 460 * o.p, 0.12, { v: 'a', g: 0.16, type: 'square' }); vowel(V, 460 * o.p, 380 * o.p, 0.25, { at: 0.14, v: 'o', g: 0.16, type: 'square' }); },
  monkey: (V, o) => { [0, 1, 2].forEach(i => vowel(V, 480 * o.p, 560 * o.p, 0.09, { at: i * 0.13, v: 'u', g: 0.3 })); vowel(V, 760 * o.p, 1000 * o.p, 0.25, { at: 0.4, v: 'a', g: 0.35 }); },
  wolf: (V, o) => {
    if (o.howl) { vowel(V, 380 * o.p, 600 * o.p, 0.7, { v: 'u', g: 0.15, a: 0.15, type: 'triangle', st: 0.7 }); vowel(V, 600 * o.p, 360 * o.p, 0.9, { at: 0.65, v: 'o', g: 0.15, type: 'triangle', vib: [5, 6] }); return; }
    for (let i = 0; i < 2; i++) { vowel(V, 330 * o.p, 240 * o.p, 0.1, { at: i * 0.17, v: 'a', g: 0.22, q: 4 }); nz(V, { dur: 0.06, at: i * 0.17, g: 0.15, filt: { type: 'bandpass', f: 1200 } }); }
  },
  bear: (V, o) => LIB.roar(V, { ...o, p: o.p * 1.4, len: 0.8 }),
  goat: (V, o) => vowel(V, 400 * o.p, 360 * o.p, 0.45, { v: 'e', g: 0.18, am: null, vib: [13, 35], q: 5 }),
  crab: (V, o) => { for (let i = 0; i < 3; i++) nz(V, { dur: 0.015, at: i * 0.06, g: 0.15, filt: { type: 'bandpass', f: 3500, q: 4 } }); },
  parrot: (V, o) => { osc(V, { type: 'sawtooth', f: 1400 * o.p, f1: 1900 * o.p, dur: 0.12, g: 0.15, fm: [0.5, 1], filt: { type: 'bandpass', f: 2200, q: 2 } }); osc(V, { type: 'sawtooth', f: 1800 * o.p, f1: 1300 * o.p, dur: 0.16, g: 0.15, at: 0.12, fm: [0.5, 1], filt: { type: 'bandpass', f: 2200, q: 2 } }); },
  fish: (V, o) => LIB.bubble(V, o),
};
const MOB_DUR = { yak: 1, camel: 0.9, shade: 1.2, bear: 1.0, thornback: 0.8, wolf: 1.6, sheep: 0.6 };
// A creature's call. type is the mob type; at its position; baby = higher, smaller.
export function mobVoice(type, at, o = {}) {
  const fn = MOBV[type]; if (!fn || !live()) return false;
  const V = voice('m' + type, MOB_DUR[type] || 0.6, { at, range: o.range || (type === 'bear' || type === 'wolf' ? 48 : 32), gap: 0.12, per: 2, vol: o.vol, verb: 0.08 });
  if (!V) return true;
  fn(V, { p: (o.baby ? 1.6 : 1) * vary(0.06) * (o.pitch || 1), k: 1, howl: o.howl });
  return true;
}
export function mobHurt(type, at, o = {}) {
  if (!live()) return;
  const V = voice('mh', 0.3, { at, range: 28, gap: 0.05, per: 3, vol: o.vol });
  if (!V) return;
  const big = type === 'bear' || type === 'yak' || type === 'camel' || type === 'thornback' || type === 'boar';
  const p = (o.baby ? 1.5 : 1) * vary(0.08) * (big ? 0.5 : 1);
  vowel(V, 700 * p, 420 * p, 0.14, { v: 'a', g: 0.14, type: 'square', q: 4 });
  LIB.punch(V, { p: 1, k: 0.6 });
}

// Per-sound settings: how long it rings (for the voice cap), how often it may restart, which bus.
const META = {
  explosion: { dur: 2.2, gap: 0.09, per: 3, verb: 0.35, prio: true, range: 90 }, thunder: { dur: 2.4, gap: 0.3, per: 1, verb: 0.3, range: 200 },
  roar: { dur: 1.4, gap: 0.5, per: 1, verb: 0.3, prio: true, range: 90 }, boss_spawn: { dur: 2.5, gap: 1, per: 1, verb: 0.4, prio: true, range: 120 },
  boss_defeat: { dur: 4, gap: 2, per: 1, verb: 0.5, prio: true, range: 200 }, boss_slam: { dur: 1.2, gap: 0.12, per: 2, verb: 0.3, range: 80 },
  boss_beam: { dur: 1, gap: 0.3, per: 2, verb: 0.2, range: 80 }, boss_charge: { dur: 1.1, gap: 0.4, per: 1, range: 80 },
  slam: { dur: 1, gap: 0.08, per: 3, verb: 0.25, range: 60 }, portal_open: { dur: 1.1, gap: 0.2, per: 2, verb: 0.3, range: 60 },
  portal_close: { dur: 0.7, gap: 0.2, per: 2, verb: 0.25, range: 60 }, portal_whoosh: { dur: 0.8, gap: 0.2, per: 1, verb: 0.2 },
  rick_drop: { dur: 1.3, gap: 0.3, per: 1, verb: 0.3, range: 60 }, rick_blast: { dur: 0.6, gap: 0.1, per: 2, verb: 0.15, range: 60 },
  flask_smash: { dur: 1.1, gap: 0.15, per: 2, range: 50 }, burp: { dur: 0.95, gap: 0.6, per: 1, range: 40 },
  morty_flurry: { dur: 0.6, gap: 0.2, per: 1, range: 50 }, death: { dur: 1.2, gap: 1, per: 1, verb: 0.3 },
  quest_done: { dur: 1.2, gap: 0.3, per: 1, verb: 0.35, bus: 'ui' }, quest_big: { dur: 2.2, gap: 0.5, per: 1, verb: 0.45, bus: 'ui' },
  chapter: { dur: 3.6, gap: 1, per: 1, verb: 0.5, bus: 'ui' }, fail: { dur: 1, gap: 0.4, per: 1, bus: 'ui' }, levelup: { dur: 0.5, gap: 0.3, per: 1, bus: 'ui' },
  cs_start: { dur: 1.7, gap: 0.5, per: 1, verb: 0.3, bus: 'ui' }, cs_end: { dur: 0.7, gap: 0.5, per: 1, bus: 'ui' }, cs_cut: { dur: 0.2, gap: 0.15, per: 1, bus: 'ui' },
  cs_title: { dur: 2.5, gap: 1, per: 1, verb: 0.5, bus: 'ui' }, cs_line: { dur: 0.06, gap: 0.04, per: 2, bus: 'ui' },
  click: { dur: 0.05, gap: 0.03, per: 2, bus: 'ui' }, hover: { dur: 0.03, gap: 0.04, per: 1, bus: 'ui' }, select: { dur: 0.12, gap: 0.04, per: 2, bus: 'ui' },
  deny: { dur: 0.25, gap: 0.2, per: 1, bus: 'ui' }, inv_open: { dur: 0.2, gap: 0.1, per: 1, bus: 'ui' }, inv_close: { dur: 0.15, gap: 0.1, per: 1, bus: 'ui' }, craft: { dur: 0.4, gap: 0.1, per: 1, bus: 'ui' },
  pickup: { dur: 0.15, gap: 0.04, per: 3 }, babble: { dur: 0.7, gap: 0.25, per: 2, range: 24 }, domain: { dur: 2.6, gap: 1, per: 1, verb: 0.4 },
  fire_crackle: { dur: 0.3, gap: 0.05, per: 3, range: 18 }, lava_pop: { dur: 0.2, gap: 0.08, per: 2, range: 20 }, bubble: { dur: 0.06, gap: 0.04, per: 3, range: 16 },
  sizzle: { dur: 0.6, gap: 0.2, per: 2, range: 24 }, splash: { dur: 0.8, gap: 0.15, per: 2, range: 30 }, swim: { dur: 0.3, gap: 0.25, per: 1 },
  land: { dur: 0.4, gap: 0.12, per: 1 }, jump: { dur: 0.15, gap: 0.12, per: 1 }, hurt: { dur: 0.25, gap: 0.12, per: 1, prio: true },
  eat: { dur: 0.15, gap: 0.08, per: 1 }, eat_done: { dur: 0.45, gap: 0.3, per: 1 }, chest_open: { dur: 0.45, gap: 0.15, per: 1 }, chest_close: { dur: 0.3, gap: 0.15, per: 1 },
  door_open: { dur: 0.5, gap: 0.1, per: 2 }, door_close: { dur: 0.25, gap: 0.1, per: 2 }, pw_dark: { dur: 0.9, gap: 0.1, per: 2, verb: 0.3 },
  pw_magic: { dur: 0.6, gap: 0.08, per: 2, verb: 0.3 }, pw_heal: { dur: 0.8, gap: 0.2, per: 1, verb: 0.3 }, pw_shield: { dur: 0.7, gap: 0.2, per: 1, verb: 0.2 },
};
export function sfx(name, o = {}) {
  const fn = LIB[name]; if (!fn || !live()) return;
  const m = META[name] || {};
  const V = voice('s' + name, m.dur || 0.6, { at: o.at, vol: o.vol, delay: o.delay, gap: o.gap ?? m.gap ?? 0.04, per: m.per ?? 3, prio: m.prio, range: o.range || m.range || 40, verb: o.verb ?? m.verb ?? 0.08, bus: o.bus || m.bus });
  if (!V) return;
  fn(V, { ...o, p: (o.pitch || 1) * vary(0.04), k: o.k ?? 1 });
}

// ---------------------------------------------------------------- ambience beds
// Long-running loops whose levels follow the scene: wind, water, lava, fire, a space hum, and
// scheduled one-shots on top (birdsong by day, crickets and owls at night, distant space pings).
const beds = {};
function bed(name, make) {
  if (beds[name]) return beds[name];
  const c = ctx, g = c.createGain(); g.gain.value = 0; g.connect(ambBus);
  const stop = make(c, g); beds[name] = { g, stop, level: 0 }; return beds[name];
}
function loopNoise(c, buf, rate = 1) { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * 1.5); return s; }
function lfo(c, f, depth, param, base) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = f; lg.gain.value = depth; l.connect(lg); lg.connect(param); if (base !== undefined) param.value = base; l.start(); return l; }
const MAKERS = {
  wind: (c, g) => {
    const s = loopNoise(c, pink, 0.6), b = c.createBiquadFilter(); b.type = 'bandpass'; b.Q.value = 0.9;
    lfo(c, 0.07, 260, b.frequency, 520); lfo(c, 0.13, 120, b.frequency);
    const a = c.createGain(); a.gain.value = 0.7; lfo(c, 0.09, 0.3, a.gain);
    s.connect(b); b.connect(a); a.connect(g);
  },
  water: (c, g) => { const s = loopNoise(c, pink, 0.9), b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = 800; const a = c.createGain(); lfo(c, 0.35, 0.35, a.gain, 0.6); s.connect(b); b.connect(a); a.connect(g); },
  lava: (c, g) => { const s = loopNoise(c, brown, 0.7), b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = 260; const a = c.createGain(); lfo(c, 0.5, 0.3, a.gain, 0.8); s.connect(b); b.connect(a); a.connect(g); },
  fire: (c, g) => { const s = loopNoise(c, pink, 1), b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = 900; b.Q.value = 0.6; s.connect(b); b.connect(g); },
  space: (c, g) => {
    for (const [f, d] of [[41, 0], [61.5, 6], [82, -5]]) { const o = c.createOscillator(); o.frequency.value = f; o.detune.value = d; const og = c.createGain(); og.gain.value = 0.18; lfo(c, 0.05 + Math.random() * 0.05, 0.1, og.gain); o.connect(og); og.connect(g); o.start(); }
    const s = loopNoise(c, brown, 0.5), b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = 180; const a = c.createGain(); a.gain.value = 0.5; s.connect(b); b.connect(a); a.connect(g);
  },
  hum: (c, g) => { const s = loopNoise(c, brown, 0.8), b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = 400; s.connect(b); b.connect(g); },
  under: (c, g) => { const s = loopNoise(c, brown, 0.5), b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = 300; s.connect(b); b.connect(g); },
};
const TARGET = { wind: 0.12, water: 0.12, lava: 0.22, fire: 0.08, space: 0.2, hum: 0.06, under: 0.25 };
let ambT = 0, birdT = 2, cricketT = 1, owlT = 20, pingT = 6;
// a: { wind 0..1, water, lava, fire, space, hum, under, birds 0..1, night 0..1 }
export function setAmbience(a, dt = 0.1) {
  if (!live()) { for (const k in beds) beds[k].g.gain.value = 0; return; }
  for (const k in TARGET) {
    const lv = Math.max(0, Math.min(1, a[k] || 0)) * TARGET[k];
    if (lv < 0.002 && !beds[k]) continue;
    const b = bed(k, MAKERS[k]);
    if (Math.abs(lv - b.level) > 0.001) { b.level = lv; b.g.gain.setTargetAtTime(lv, ctx.currentTime, 0.6); }
  }
  ambT += dt;
  // birds by day: short chirpy phrases from random directions
  if (a.birds > 0.05 && (birdT -= dt) <= 0) { birdT = 1.5 + Math.random() * 5 / a.birds; birdCall(a.birds); }
  if (a.night > 0.05 && (cricketT -= dt) <= 0) { cricketT = 0.5 + Math.random() * 1.2; cricket(a.night); }
  if (a.night > 0.5 && (owlT -= dt) <= 0) { owlT = 18 + Math.random() * 30; owl(); }
  if (a.space > 0.3 && (pingT -= dt) <= 0) { pingT = 5 + Math.random() * 9; spacePing(); }
}
function ambVoice(key, dur, gain) {
  // a sound from a random direction around the listener, on the ambience bus
  return voice(key, dur, { bus: 'amb', gap: 0.1, per: 3, vol: gain, pan: R(0.8), at: null });
}
function birdCall(k) {
  const V = ambVoice('abird', 1.2, 0.5 * k); if (!V) return;
  const kind = Math.floor(Math.random() * 3), base = 2200 + Math.random() * 1600;
  if (kind === 0) { const n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) osc(V, { f: base, f1: base * 1.35, dur: 0.07, g: 0.05, at: i * 0.11, a: 0.005 }); }
  else if (kind === 1) { osc(V, { f: base * 0.8, f1: base * 1.3, dur: 0.18, g: 0.05, a: 0.01 }); osc(V, { f: base * 1.3, f1: base * 0.9, dur: 0.22, g: 0.045, at: 0.22, a: 0.01 }); }
  else { for (let i = 0; i < 6; i++) osc(V, { f: base * (1 + R(0.1)), f1: base * 0.7, dur: 0.04, g: 0.04, at: i * 0.06 }); }
}
function cricket(k) {
  const V = ambVoice('acrk', 0.5, 0.35 * k); if (!V) return;
  const f = 4200 + Math.random() * 900, n = 2 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) osc(V, { f, dur: 0.06, g: 0.035, at: i * 0.09, am: [55, 1], a: 0.005 });
}
function owl() { const V = ambVoice('aowl', 1.4, 0.5); if (!V) return; for (const [at, d] of [[0, 0.25], [0.45, 0.15], [0.65, 0.45]]) vowel(V, 380, 340, d, { at, v: 'u', g: 0.12, type: 'triangle', a: 0.04 }); }
function spacePing() { const V = ambVoice('aping', 2.5, 0.4); if (!V) return; const f = 600 + Math.random() * 900; bell(V, f, { dur: 2.4, g: 0.04 }); osc(V, { f: f * 1.5, dur: 2, g: 0.015, vib: [3, 6], a: 0.3 }); }

// For testing in the console: the sound names.
export const SOUND_NAMES = () => ({ sfx: Object.keys(LIB), mobs: Object.keys(MOBV), materials: Object.keys(MAT) });
// Debug handle for tests: the context, the limiter (tap it with an analyser) and live voice count.
export const audioDebug = () => ({ ctx, limiter, voices: voices.filter(v => ctx && v.end > ctx.currentTime).length, recent: [...lastKey.keys()].slice(-30), beds: Object.fromEntries(Object.entries(beds).map(([k, b]) => [k, +b.level.toFixed(3)])) });
