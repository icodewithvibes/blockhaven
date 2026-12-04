// Tiny procedural sound effects (no audio files to download).
let ctx = null, noise = null, master = null, vol = 0.5;
const FREQ = { grass: 1400, stone: 700, wood: 450, sand: 2200, glass: 3200, cloth: 900, water: 500 };

function ensure() {
  if (ctx) return ctx;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = vol; master.connect(ctx.destination);
    const len = Math.floor(ctx.sampleRate * 0.4);
    noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noise.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  } catch { ctx = null; }
  return ctx;
}
export function setVolume(v) { vol = v; if (master) master.gain.value = v; }
export function resumeAudio() { const c = ensure(); if (c && c.state === 'suspended') c.resume(); }

export function playSound(kind = 'stone', type = 'dig') {
  const c = ensure(); if (!c || vol <= 0 || c.state !== 'running') return;
  const t = c.currentTime;
  const src = c.createBufferSource(); src.buffer = noise;
  const f = c.createBiquadFilter(); f.type = 'bandpass';
  f.frequency.value = (FREQ[kind] || 800) * (type === 'step' ? 0.8 : 1) * (0.9 + Math.random() * 0.2);
  f.Q.value = kind === 'glass' ? 6 : 1.2;
  const g = c.createGain();
  const dur = type === 'step' ? 0.07 : type === 'place' ? 0.1 : type === 'hit' ? 0.05 : 0.16;
  const peak = type === 'step' ? 0.22 : type === 'hit' ? 0.25 : 0.6;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t, Math.random() * 0.2, dur + 0.02);
}

export function playTone(freq = 440, dur = 0.12, type = 'square', gain = 0.15) {
  const c = ensure(); if (!c || vol <= 0 || c.state !== 'running') return;
  const t = c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.6, t + dur);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
}
