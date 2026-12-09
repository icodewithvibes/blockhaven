// The people of Central City (flash.js), painted in code onto standard 64x64 skins and worn by the game's own
// animated PlayerModel. Original art: each look is described in words below and drawn from that, pixel by pixel,
// with light from above (tops bright, sides and backs darker, a soft gradient down each limb) and a little grain.
const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
// Skin parts: base layer uv, overlay uv, size [w, h, d].
const PARTS = {
  head: { uv: [0, 0], ov: [32, 0], s: [8, 8, 8] }, body: { uv: [16, 16], ov: [16, 32], s: [8, 12, 4] },
  armR: { uv: [40, 16], ov: [40, 32], s: [4, 12, 4] }, armL: { uv: [32, 48], ov: [48, 48], s: [4, 12, 4] },
  legR: { uv: [0, 16], ov: [0, 32], s: [4, 12, 4] }, legL: { uv: [16, 48], ov: [0, 48], s: [4, 12, 4] },
};
const LIGHT = { top: 1.12, front: 1, right: 0.9, left: 0.9, back: 0.8, bottom: 0.66 };
function faces(u, v, w, h, d) {
  return { top: [u + d, v, w, d], bottom: [u + d + w, v, w, d], right: [u, v + d, d, h], front: [u + d, v + d, w, h], left: [u + d + w, v + d, d, h], back: [u + 2 * d + w, v + d, w, h] };
}
let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// spec.paint(part, face, x, y, w, h, layer) -> '#rrggbb' | null. The painter adds the lighting and grain.
function paint(spec) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'), im = g.createImageData(64, 64), D = im.data; seed = spec.seed || 7;
  for (const [part, P] of Object.entries(PARTS)) for (const layer of ['base', 'over']) {
    const [u, v] = layer === 'base' ? P.uv : P.ov, [w, h, d] = P.s;
    for (const [face, [x0, y0, fw, fh]] of Object.entries(faces(u, v, w, h, d))) for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
      const col = spec.paint(part, face, x, y, fw, fh, layer); if (!col) continue;
      let [r, gg, b] = typeof col === 'string' ? hex(col) : col;
      const flat = typeof col !== 'string'; // arrays are drawn exactly (eyes, emblems)
      const lit = flat ? 1 : LIGHT[face] * (face === 'top' || face === 'bottom' ? 1 : 1.05 - 0.12 * (y / Math.max(1, fh - 1))) * (1 + (rnd() - 0.5) * 0.06);
      const i = ((y0 + y) * 64 + x0 + x) * 4;
      D[i] = Math.min(255, r * lit); D[i + 1] = Math.min(255, gg * lit); D[i + 2] = Math.min(255, b * lit); D[i + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0); return c;
}

// ---- a person, from a description ----------------------------------------------------------------------
// o: skin, hair, style ('short' | 'messy' | 'long' | 'curly' | 'bun' | 'slick' | 'buzz' | 'bald' | 'pony'), eyes, lip,
// glasses, beard ('stubble' | 'moustache' | 'goatee'), top (base colour), topPat(face, x, y) for patterns, open (jacket
// colour over the top), sleeves ('long' | 'short'), cuff, legs, shoes, belt, extra(part, face, x, y, w, h, layer).
function person(o) {
  const S = o.skin, Hc = o.hair, Hd = shade(Hc, 0.7), Hl = shade(Hc, 1.25);
  const style = o.style || 'short';
  const hairTopRows = { short: 2, messy: 2, long: 2, curly: 3, bun: 2, slick: 1, buzz: 1, bald: 0, pony: 2 }[style];
  return paint({ seed: o.seed, paint: (part, f, x, y, w, h, L) => {
    if (o.extra) { const e = o.extra(part, f, x, y, w, h, L); if (e !== undefined) return e; }
    if (part === 'head') {
      if (L === 'over') { // volume: fringe, long hair down the back and sides, curls, a bun
        if (style === 'long' || style === 'pony' && f === 'back') { if (f === 'back') return y < 7 ? (x + y) % 3 ? Hc : Hd : null; if (f === 'right' || f === 'left') return y < 7 && (f === 'right' ? x < 4 : x > 3) ? ((x + y) % 2 ? Hc : Hd) : null; if (f === 'top') return Hc; if (f === 'front') return y === 0 || (y === 1 && (x < 2 || x > 5)) ? Hc : null; }
        if (style === 'curly') { if (f === 'top' || (f !== 'bottom' && f !== 'front' && y < 4) || (f === 'front' && y === 0)) return (x * 3 + y * 5) % 4 ? Hc : Hl; }
        if (style === 'messy') { if (f === 'top' && (x + y) % 3 === 0) return Hl; if (f === 'front' && y === 0 && x % 3 !== 1) return Hc; }
        if (o.hood && f !== 'front' && f !== 'bottom') return o.hood;
        if (o.goggles && (f === 'front' && y === 1 || (f === 'left' || f === 'right') && y === 1 || f === 'back' && y === 1)) return f === 'front' && (x === 1 || x === 2 || x === 5 || x === 6) ? o.lens || [120, 200, 230] : '#2a2a2e';
        return null;
      }
      // hair: strands, each column its own tone, a darker parting, highlights where the light from above catches it
      const strand = (a, b) => { const k = (a * 5 + (a * a * 3) % 7 + Math.floor(b / 3)) % 7; return (a + b * 2) % 9 === 0 ? Hd : k === 0 || k === 4 ? Hl : k === 2 ? Hd : Hc; };
      if (f === 'top') return hairTopRows ? (x === 2 && style !== 'curly' && style !== 'buzz' ? Hd : strand(x, y)) : S;
      if (f === 'bottom') return shade(S, 0.85);
      if (f === 'back') { const hb = style === 'buzz' ? 4 : style === 'bald' ? 0 : style === 'slick' ? 5 : 6; return y < hb ? (y === hb - 1 ? Hd : strand(x, y)) : y === hb ? shade(S, 0.9) : S; }
      if (f === 'right' || f === 'left') {
        const ear = y === 4 && (f === 'right' ? x === 3 : x === 4);
        if (ear) return shade(S, 0.85);
        if (hairTopRows && y < hairTopRows + (f === 'right' ? (x < 3 ? 2 : 0) : (x > 4 ? 2 : 0))) return y === 0 ? Hl : strand(x, y);
        if (o.beard === 'stubble' && y >= 5 && (f === 'right' ? x > 4 : x < 3)) return mix(S, Hc, 0.35);
        return S;
      }
      // the face
      if (y < hairTopRows) return y === hairTopRows - 1 && style === 'messy' && x % 3 === 0 ? shade(S, 0.9) : y === 0 ? (x % 3 === 1 ? Hl : Hc) : (x + y) % 3 === 0 ? Hd : Hc;
      if (y === hairTopRows && x > 0 && x < 7 && style !== 'bald') { /* a soft shadow under the hairline */ }
      if (y === hairTopRows && (x === 0 || x === 7) && style !== 'bald' && style !== 'buzz') return Hc;
      if (y === 3 && (x === 1 || x === 2 || x === 5 || x === 6)) return o.glasses ? '#1c1c1c' : shade(Hc, 0.85);
      if (y === 4) {
        if (x === 1 || x === 6) return o.glasses && false ? null : [245, 245, 245];
        if (x === 2 || x === 5) return hex(o.eyes || '#5a3a20');
        if (o.glasses && (x === 0 || x === 3 || x === 4 || x === 7)) return '#1c1c1c';
      }
      if (y === 5 && (x === 3 || x === 4)) return shade(S, 0.86);
      if (y === hairTopRows && style !== 'bald' && style !== 'buzz') return shade(S, 0.9);               // shadow under the hairline
      if (y === 5 && (x === 1 || x === 6) && !o.beard) return mix(S, '#c8645a', 0.14);                   // a little colour in the cheeks
      if (y === 7 && !o.beard) return x === 0 || x === 7 ? shade(S, 0.88) : shade(S, 0.95);             // the jaw, in shadow
      if (y === 6 && (x === 3 || x === 4)) return o.lip || shade(S, 0.72);
      if (y === 6 && (x === 2 || x === 5) && o.beard === 'moustache') return Hd;
      if (y >= 6 && o.beard === 'stubble') return (x + y) % 2 ? mix(S, Hc, 0.4) : mix(S, Hc, 0.25);
      if (y === 7 && (x === 3 || x === 4) && o.beard === 'goatee') return Hd;
      if (y === 5 && o.beard === 'moustache' && x >= 2 && x <= 5) return Hd;
      return S;
    }
    if (L === 'over') { // jackets and coats sit on the overlay
      if (!o.open) return null;
      if (part === 'body') { if (f === 'front' && (x === 3 || x === 4) && y < (o.zip ? 12 : 12)) return o.openCenter === undefined ? null : o.openCenter; if (f === 'top' && (x === 3 || x === 4)) return null; return y >= (o.coatLen || 12) ? null : (f === 'front' && (x === 2 || x === 5) && y < 3 ? shade(o.open, 1.15) : o.open); }
      if ((part === 'armR' || part === 'armL') && f !== 'bottom') return y < 11 ? o.open : null;
      if ((part === 'legR' || part === 'legL') && o.coatLen > 12 && f !== 'top' && f !== 'bottom') return y < o.coatLen - 12 ? o.open : null;
      return null;
    }
    if (part === 'body') {
      if (o.belt && y === 10) return f === 'front' && (x === 3 || x === 4) ? '#b8a060' : o.belt;
      if (y >= 11 && f !== 'top') return o.legs;
      if (o.topPat) { const p = o.topPat(f, x, y); if (p) return p; }
      if (f === 'front' && y === 0 && (x === 3 || x === 4) && o.collar !== false) return o.neck || S;
      return o.top;
    }
    if (part === 'armR' || part === 'armL') {
      const sl = o.sleeves === 'short' ? 4 : 11;
      if (f === 'bottom') return y < 4 && sl >= 11 ? S : S;
      if (y >= sl) return (o.gloves && y >= 9) ? o.gloves : S;
      if (y === sl - 1 && o.cuff) return o.cuff;
      if (o.topPat) { const p = o.topPat(f, x, y + 20); if (p) return p; }
      return o.top;
    }
    // legs
    if (y >= 10) return y === 11 && o.sole ? o.sole : o.shoes;
    if (o.legPat) { const p = o.legPat(f, x, y); if (p) return p; }
    return o.legs;
  } });
}
function shade(c, k) { const [r, g, b] = hex(c); const h = v => Math.max(0, Math.min(255, Math.round(v * k))).toString(16).padStart(2, '0'); return '#' + h(r) + h(g) + h(b); }
function mix(a, b, t) { const A = hex(a), B = hex(b); const h = i => Math.round(A[i] + (B[i] - A[i]) * t).toString(16).padStart(2, '0'); return '#' + h(0) + h(1) + h(2); }
const plaid = (a, b, c) => (f, x, y) => (x % 4 === 0 ? (y % 4 === 0 ? c : b) : y % 4 === 0 ? b : a);
const stripes = (a, b, every = 3) => (f, x, y) => (y % every === 0 ? b : a);

// ---- a costume (a suit that covers everything): body colour, emblem, cowl, eyes -----------------------------
function suit(o) {
  return paint({ seed: o.seed, paint: (part, f, x, y, w, h, L) => {
    if (o.extra) { const e = o.extra(part, f, x, y, w, h, L); if (e !== undefined) return e; }
    if (L === 'over') return null;
    if (part === 'head') {
      if (f === 'front') {
        if (y === 4 && (x === 1 || x === 2 || x === 5 || x === 6)) return o.eyeGlow;
        if (y === 3 && (x === 1 || x === 6)) return o.eyeGlow;
        if (y >= 5 && o.jaw && x >= 1 && x <= 6) return y === 6 && (x === 3 || x === 4) ? o.lip || shade(o.jaw, 0.7) : o.jaw;
        if (o.mouthSlits && y === 6 && x >= 2 && x <= 5) return x % 2 ? '#3a3a3a' : '#0a0a0a';
      }
      if ((f === 'right' || f === 'left') && o.ear && y >= 2 && y <= 5 && (f === 'right' ? x === 3 || x === 4 : x === 3 || x === 4)) return o.ear;
      return o.cowl || o.main;
    }
    if (part === 'body') {
      if (o.emblem && f === 'front') { const e = o.emblem(x, y); if (e) return e; }
      if (o.belt && y === 9) return o.belt;
      if (y >= 11 && o.shorts) return o.shorts;
      return o.torso ? o.torso(f, x, y) || o.main : o.main;
    }
    if (part === 'armR' || part === 'armL') { if (o.gloves && y >= 8) return o.gloves; if (o.armStripe && (f === 'front' || f === 'back') && x === 1) return o.armStripe; return o.main; }
    if (o.boots && y >= 6) return o.boots;
    if (o.legStripe && f === 'right' && x === 1 && part === 'legR' || o.legStripe && f === 'left' && x === 2 && part === 'legL') return o.legStripe;
    return o.legMain || o.main;
  } });
}
// The lightning-bolt emblem in a circle (body front is 8 x 12; centred at x 3.5, y 3.5).
const boltEmblem = (ring, field, bolt) => (x, y) => {
  const dx = x - 3.5, dy = y - 3.5, r = Math.hypot(dx, dy); if (r > 3.3) return null;
  if (r > 2.6) return ring;
  const onBolt = (y === 1 && x === 4) || (y === 2 && (x === 3 || x === 4)) || (y === 3 && (x >= 2 && x <= 5)) || (y === 4 && (x === 3 || x === 4)) || (y === 5 && x === 3) || (y === 6 && x === 3);
  return onBolt ? bolt : field;
};

// ---------------------------------------------------------------------------------------------------------
const FAIR = '#e8c2a0', LIGHT_S = '#dcb08c', TAN = '#c8946c', BROWN = '#8a5a3c', DEEP = '#5e3a26';
export const LOOKS = {
  // Barry at eleven: unruly brown hair, a red-and-navy striped tee, jeans with a patched knee, beat-up sneakers.
  barry_kid: () => person({ seed: 11, skin: FAIR, hair: '#6a4426', style: 'messy', eyes: '#4a6a8a', top: '#b8322c', topPat: stripes('#b8322c', '#22305a', 3), sleeves: 'short', legs: '#4a6aa0', legPat: (f, x, y) => (y === 5 && x > 0 && x < 3 && f === 'front' ? '#6a8ac0' : null), shoes: '#e0e0e0', sole: '#b03030' }),
  // Barry, grown up and a crime scene investigator: the same hair (combed now), a blue-grey plaid shirt under a
  // navy cardigan, dark jeans, brown shoes. A lanyard with his CCPD badge.
  barry: () => person({ seed: 12, skin: FAIR, hair: '#6a4426', style: 'short', eyes: '#4a6a8a', top: '#7a8ca8', topPat: plaid('#7a8ca8', '#5a6a84', '#c8d0dc'), open: '#273248', legs: '#2c3448', shoes: '#5a3a22', openCenter: undefined,
    extra: (p, f, x, y, w, h, L) => (p === 'body' && L === 'over' && f === 'front' && (x === 3 || x === 4) && y < 6 ? (y === 5 ? [220, 220, 230] : [40, 60, 120]) : undefined) }),
  // Nora: warm auburn hair to the shoulders, a cream blouse, a soft blue cardigan, a long grey skirt.
  nora: () => person({ seed: 13, skin: FAIR, hair: '#8a3a1e', style: 'long', eyes: '#3a6a5a', lip: '#b05858', top: '#efe4d0', open: '#5a7ab0', legs: '#7a7a80', shoes: '#4a2e1e', collar: false }),
  // Henry: a doctor. Greying brown hair, glasses, a beige sweater vest over a white shirt, slacks.
  henry: () => person({ seed: 14, skin: FAIR, hair: '#6a5a4a', style: 'short', glasses: true, eyes: '#4a6a8a', top: '#d8c8a0', topPat: (f, x, y) => (y >= 20 ? '#f2f2ee' : f === 'front' && y < 3 && (x === 3 || x === 4) ? '#f2f2ee' : null), legs: '#4a4a52', shoes: '#2a2a2a' }),
  // Iris at ten: dark curls, a yellow tee with a heart, purple leggings, pink shoes.
  iris_kid: () => person({ seed: 15, skin: BROWN, hair: '#1e140e', style: 'curly', eyes: '#3a2414', top: '#f0c838', sleeves: 'short', legs: '#6a3a8a', shoes: '#e070a0',
    topPat: (f, x, y) => (f === 'front' && ((y === 4 && (x === 2 || x === 5)) || (y === 5 && x > 1 && x < 6) || (y === 6 && x > 2 && x < 5)) ? '#d83a5a' : null) }),
  // Iris, a journalist: long dark hair, a mustard jacket over a white top, slim jeans, ankle boots.
  iris: () => person({ seed: 16, skin: BROWN, hair: '#1e140e', style: 'long', eyes: '#3a2414', lip: '#8a3a3a', top: '#f2f0ea', open: '#c8962e', legs: '#30405a', shoes: '#3a2418', collar: false }),
  // Joe: a detective. Close-cropped greying hair, a moustache, a brown jacket, blue shirt and dark tie, grey slacks.
  joe: () => person({ seed: 17, skin: DEEP, hair: '#3a3430', style: 'buzz', beard: 'moustache', eyes: '#2a1a10', top: '#8aa6c8', open: '#6a4a2e', legs: '#5a5a60', shoes: '#1e1e1e', belt: '#2a2018',
    extra: (p, f, x, y, w, h, L) => (p === 'body' && L === 'base' && f === 'front' && (x === 3 || x === 4) && y < 9 ? (y === 0 ? '#8aa6c8' : '#28283a') : undefined) }),
  // Cisco: long black hair loose to the shoulders, a loud graphic tee (orange, teal, a cartoon planet), a charcoal hoodie.
  cisco: () => person({ seed: 18, skin: TAN, hair: '#141010', style: 'long', eyes: '#2a1a10', top: '#2fa8a0', open: '#3a3a42', legs: '#3a3a52', shoes: '#c83a2a', sole: '#f0f0f0',
    topPat: (f, x, y) => (f === 'front' && y >= 2 && y <= 7 && x >= 1 && x <= 6 ? (Math.hypot(x - 3.5, y - 4.5) < 2 ? '#f08a2a' : y === 4 ? '#f0e040' : null) : null) }),
  // Caitlin: auburn-brown hair past her shoulders, a long white lab coat over a dark teal dress, black flats.
  caitlin: () => person({ seed: 19, skin: FAIR, hair: '#5a2e1e', style: 'long', eyes: '#5a7a6a', lip: '#a85a5a', top: '#1e4a52', open: '#f4f4f2', coatLen: 18, legs: '#e8c2a0', shoes: '#1a1a1a', collar: false,
    legPat: (f, x, y) => (y < 3 ? '#1e4a52' : null) }),
  // Dr Wells: neat dark hair, rectangular glasses, a grey quarter-zip sweater over a dark shirt, charcoal trousers.
  wells: () => person({ seed: 20, skin: LIGHT_S, hair: '#2a221c', style: 'slick', glasses: true, eyes: '#5a7aa0', top: '#6a6e78', legs: '#2c2e34', shoes: '#141414',
    topPat: (f, x, y) => (f === 'front' && y < 3 && (x === 3 || x === 4) ? (y === 0 ? '#1e1e24' : '#9aa0aa') : null) }),
  // The schoolyard bullies: a red cap and green hoodie; an orange tee and cargo shorts; a grey hoodie up over his head.
  bully1: () => person({ seed: 21, skin: FAIR, hair: '#c89a5a', style: 'short', eyes: '#3a5a3a', top: '#3a7a3a', legs: '#3a3a4a', shoes: '#2a2a2a', hood: null,
    extra: (p, f, x, y, w, h, L) => (p === 'head' && L === 'over' && (f === 'top' || (f !== 'bottom' && y < 2) || (f === 'front' && y === 2 && x > 0 && x < 7)) ? '#c8302a' : undefined) }),
  bully2: () => person({ seed: 22, skin: TAN, hair: '#2a1a10', style: 'buzz', eyes: '#2a1a10', top: '#e07a2a', sleeves: 'short', legs: '#7a7050', shoes: '#4a4a4a' }),
  bully3: () => person({ seed: 23, skin: LIGHT_S, hair: '#4a3020', style: 'short', eyes: '#4a3020', top: '#7a7a82', hood: '#6a6a72', legs: '#2a3448', shoes: '#f0f0f0' }),
  // Captain Cold: a heavy blue-grey parka with a fur-lined hood down, goggles pushed up, black gloves and boots.
  cold: () => person({ seed: 24, skin: FAIR, hair: '#3a2a1e', style: 'buzz', eyes: '#6a8ab0', beard: 'stubble', top: '#1e2228', open: '#3e4e62', coatLen: 16, legs: '#22242a', shoes: '#101012', gloves: '#141416', goggles: true, lens: [90, 170, 230],
    extra: (p, f, x, y, w, h, L) => (p === 'body' && L === 'over' && y === 0 && f !== 'bottom' ? '#c8bca8' : undefined) }),
  // Heat Wave: a scorched tan work coat with heavy pockets, a soot-dark shirt, scarred arms, goggles with orange lenses.
  heatwave: () => person({ seed: 25, skin: LIGHT_S, hair: '#5a3a20', style: 'buzz', beard: 'stubble', eyes: '#3a2a1a', top: '#2a2420', open: '#8a6a40', coatLen: 14, legs: '#3a3228', shoes: '#1e160e', goggles: true, lens: [240, 140, 40],
    extra: (p, f, x, y, w, h, L) => (p === 'body' && L === 'over' && f === 'front' && y >= 6 && y <= 8 && (x === 1 || x === 6) ? '#6a4a28' : (p === 'armR' || p === 'armL') && L === 'base' && y >= 6 && y < 11 && (x + y) % 3 === 0 ? '#c07a5a' : undefined) }),
  // Weather Wizard: a long storm-grey coat, a dark shirt, swept-back hair, a short beard, a faint glow round his hands.
  mardon: () => person({ seed: 26, skin: LIGHT_S, hair: '#1e1a18', style: 'slick', beard: 'goatee', eyes: '#7a9ab8', top: '#1a1c22', open: '#4a5060', coatLen: 20, legs: '#1e2026', shoes: '#0e0e10', gloves: '#9ac8f0' }),
  // A CCPD officer: navy uniform, a badge, a cap.
  cop: () => person({ seed: 27, skin: TAN, hair: '#2a1a10', style: 'short', eyes: '#2a1a10', top: '#1e2a4a', legs: '#1a2240', shoes: '#0e0e0e', belt: '#141414',
    extra: (p, f, x, y, w, h, L) => (p === 'body' && L === 'base' && f === 'front' && y === 3 && x === 5 ? [230, 200, 80] : p === 'head' && L === 'over' && (f === 'top' || (f !== 'bottom' && y < 2) || (f === 'front' && y === 2)) ? '#141c34' : undefined) }),
  // Reverse-Flash: a yellow suit, a red-ringed black emblem with a red bolt, red trim, a cowl with red eyes.
  reverse: () => suit({ seed: 28, main: '#e2b42a', cowl: '#e2b42a', eyeGlow: [255, 60, 40], jaw: LIGHT_S, emblem: boltEmblem([200, 30, 24], [20, 20, 20], [220, 30, 24]), belt: '#b82018', boots: '#b82018', gloves: '#e2b42a', ear: '#b82018', armStripe: '#c89820' }),
  // The Flash (the blur in the living room): a deep red suit, a gold bolt in a white ring, gold ears, gold boots trim.
  flash: () => suit({ seed: 30, main: '#a8141a', cowl: '#a8141a', eyeGlow: [255, 230, 150], jaw: FAIR, emblem: boltEmblem([240, 240, 235], [168, 20, 26], [240, 190, 40]), belt: '#e0a826', boots: '#8a0e12', ear: '#e0a826', armStripe: '#8a0e12' }),
  // Zoom: black from head to toe, the suit worn and creased, a full mask with a grim mouthpiece and pale eyes.
  zoom: () => suit({ seed: 29, main: '#121214', cowl: '#0c0c0e', eyeGlow: [200, 225, 255], mouthSlits: true, ear: '#1c1c22',
    torso: (f, x, y) => ((x * 5 + y * 3) % 7 === 0 ? '#202026' : null), gloves: '#18181c', boots: '#0a0a0c', legStripe: '#1e1e24' }),
};
// A few people for the streets: mix of jackets, colours and hair.
export function civilian(i) {
  const skins = [FAIR, LIGHT_S, TAN, BROWN, DEEP], hairs = ['#1e140e', '#4a3020', '#8a5a2a', '#c8a060', '#5a5a5a'], tops = ['#a83a3a', '#3a6aa8', '#e8e0d0', '#3a8a5a', '#d8a030', '#6a4a8a', '#2a2a2e'];
  const k = n => [0.37, 0.71, 0.13, 0.59, 0.91, 0.27, 0.83][(i * 3 + n) % 7];
  const styles = ['short', 'long', 'curly', 'buzz', 'pony', 'messy'];
  return person({ seed: 40 + i, skin: skins[Math.floor(k(0) * 5)], hair: hairs[Math.floor(k(1) * 5)], style: styles[i % 6], top: tops[Math.floor(k(2) * 7)], open: k(3) > 0.5 ? tops[Math.floor(k(4) * 7)] : null,
    legs: ['#2c3448', '#4a4a52', '#5a4a3a', '#1e1e22'][i % 4], shoes: ['#1e1e1e', '#e8e8e8', '#5a3a22'][i % 3], eyes: '#3a2a1a' });
}

// A portrait for the dialogue box: the face (and hair layer) drawn big, on a soft gradient.
export function portrait(canvas, glow = '#ffd040') {
  const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
  const gr = g.createRadialGradient(48, 40, 6, 48, 48, 60); gr.addColorStop(0, glow + '66'); gr.addColorStop(1, '#0000'); g.fillStyle = gr; g.fillRect(0, 0, 96, 96);
  g.imageSmoothingEnabled = false;
  g.drawImage(canvas, 8, 8, 8, 8, 12, 12, 72, 72);   // face
  g.drawImage(canvas, 40, 8, 8, 8, 8, 8, 80, 80);    // hat / hair layer, a touch bigger
  return c.toDataURL();
}
