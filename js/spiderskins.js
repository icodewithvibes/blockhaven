// Skins for the Spider-Man world's cast (spider.js), painted in code on the standard 64x64 layout so the game's own
// PlayerModel wears them. Original pixel art: a small spec per person (hair, face, clothes), painted with shading.
const cache = {};

// Shade a #rrggbb colour by k (1 = as is).
function sh(hex, k) {
  const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * k))));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}

function paint(S) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const px = (x, y, col) => { if (col) { g.fillStyle = col; g.fillRect(x, y, 1, 1); } };
  // Paint the six faces of a box part. fn(face, x, y, w, h) returns a colour (or null).
  const box = (u, v, w, h, d, fn) => {
    const F = { top: [u + d, v, w, d], bottom: [u + d + w, v, w, d], right: [u, v + d, d, h], front: [u + d, v + d, w, h], left: [u + d + w, v + d, d, h], back: [u + 2 * d + w, v + d, w, h] };
    for (const [n, [x0, y0, fw, fh]] of Object.entries(F)) for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) px(x0 + x, y0 + y, fn(n, x, y, fw, fh));
  };
  const skin = S.skin || '#e0b090', hair = S.hair || '#4a3020', hs = S.hairStyle || 'short';
  const noise = (x, y) => 1 + (((x * 7 + y * 13) % 5) - 2) * 0.025;
  // ---- head ----
  box(0, 0, 8, 8, 8, (f, x, y) => {
    if (S.mask) return S.mask(f, x, y);
    const top = f === 'top', back = f === 'back', side = f === 'left' || f === 'right';
    if (hs === 'bald') { if (top) return sh(skin, 0.95); if ((back || side) && y < 4 && y >= 2) return sh(hair, 1); }
    else {
      if (top) return sh(hair, noise(x, y));
      if (back) return y < (hs === 'long' ? 8 : 6) ? sh(hair, noise(x, y) * (y > 4 ? 0.9 : 1)) : sh(skin, 0.9);
      if (side) return y < (hs === 'long' ? 8 : hs === 'bun' ? 4 : 3) || (y < 5 && hs !== 'buzz' && (f === 'right' ? x < 2 : x > 5)) ? sh(hair, noise(x, y) * 0.95) : sh(skin, 0.92);
    }
    if (f === 'bottom') return sh(skin, 0.85);
    // the face
    if (hs !== 'bald' && (y < 2 || (y === 2 && (hs === 'bowl' || x === 0 || x === 7 || (hs === 'long' && (x < 2 || x > 5)))))) return sh(hair, noise(x, y));
    if (hs === 'long' && y > 2 && (x === 0 || x === 7)) return sh(hair, 0.9);
    if (S.goggles && y >= 3 && y <= 4 && x >= 1 && x <= 6) return x === 1 || x === 6 || x === 3 || x === 4 ? '#2a2a2a' : y === 3 ? S.goggles : sh(S.goggles, 0.7);
    if (S.glasses && y === 4 && (x === 0 || x === 7 || x === 3 || x === 4)) return '#2a2a2a';
    if (S.glasses && y === 3 && x >= 1 && x <= 6 && x !== 3 && x !== 4) return '#3a3a3a';
    if (y === 4 && (x === 1 || x === 6)) return '#ffffff';
    if (y === 4 && (x === 2 || x === 5)) return S.eyes || '#3a2a1a';
    if (y === 3 && (x === 1 || x === 2 || x === 5 || x === 6)) return sh(hair, 0.8); // brows
    if (S.mustache && y === 6 && x >= 2 && x <= 5) return S.mustache;
    if (y === 6 && (x === 3 || x === 4)) return S.lips || sh(skin, 0.75);
    if (S.beard && y >= 6) return S.beard;
    if (y === 5 && (x === 3 || x === 4)) return sh(skin, 0.9);
    return sh(skin, x === 0 || x === 7 ? 0.95 : 1);
  });
  // the hat layer: buns, caps, hoods, beanies
  if (S.hat) box(32, 0, 8, 8, 8, (f, x, y) => S.hat(f, x, y));
  // ---- body ----
  const shirt = S.shirt || '#3a5a9a', jacket = S.jacket || null, pants = S.pants || '#3a4a6a', shoes = S.shoes || '#3a3028';
  box(16, 16, 8, 12, 4, (f, x, y, w) => {
    if (S.body) { const r = S.body(f, x, y, w); if (r) return r; }
    if (f === 'top') return y === 0 || !jacket ? sh(shirt, 1.05) : sh(jacket, 1);
    if (f === 'bottom') return sh(pants, 0.9);
    if (y >= 10 && !S.dress) return y === 10 ? (S.belt || sh(pants, 0.7)) : sh(pants, 1);
    if (jacket && (f !== 'front' || x < 2 || x > 5)) return sh(jacket, noise(x, y) * (y === 0 ? 1.1 : 1));
    if (S.tie && f === 'front' && (x === 3 || x === 4) && y < 9) return y === 0 ? sh(S.tie, 1.2) : S.tie;
    if (S.stripe && f === 'front' && y >= 3 && y <= 4) return S.stripe;
    if (S.logo && f === 'front' && y >= 3 && y <= 5 && x >= 3 && x <= 4) return S.logo;
    if (f === 'front' && y === 0 && x >= 2 && x <= 5 && !S.noCollar) return sh(skin, 0.95);
    return sh(shirt, noise(x, y) * (f === 'back' || f === 'right' ? 0.94 : 1));
  });
  // ---- arms ----
  const sleeve = S.sleeve || jacket || shirt;
  const arm = (u, v) => box(u, v, 4, 12, 4, (f, x, y) => {
    if (S.arm) { const r = S.arm(f, x, y); if (r) return r; }
    if (f === 'bottom') return S.gloves || sh(skin, 0.95);
    if (y >= (S.short ? 4 : 10)) return S.gloves && y >= 9 ? S.gloves : sh(skin, f === 'back' ? 0.92 : 1);
    return sh(sleeve, noise(x, y) * (f === 'back' ? 0.92 : 1) * (y === 9 ? 0.85 : 1));
  });
  arm(40, 16); arm(32, 48);
  // ---- legs ----
  const leg = (u, v) => box(u, v, 4, 12, 4, (f, x, y) => {
    if (S.leg) { const r = S.leg(f, x, y); if (r) return r; }
    if (f === 'bottom' || y >= 10) return sh(shoes, y === 11 || f === 'bottom' ? 0.8 : 1);
    if (S.dress && y < 5) return sh(S.dress, noise(x, y));
    if (S.dress) return sh(skin, 0.95);
    return sh(pants, noise(x, y) * (f === 'back' ? 0.92 : 1));
  });
  leg(0, 16); leg(16, 48);
  return c;
}

// A hat-layer helper: a cap/beanie/hood that covers the top of the head down to row r.
const capHat = (col, r, peak) => (f, x, y) => {
  if (f === 'top') return col;
  if (f === 'bottom') return null;
  if (y < r) return y === r - 1 ? sh(col, 0.85) : col;
  if (peak && f === 'front' && y === r) return sh(col, 0.7);
  return null;
};

export const CAST = {
  // Peter before the suit: messy brown hair, a blue sweater over a white collar, khakis, sneakers.
  peter: { skin: '#e8bc98', hair: '#5a3a22', shirt: '#4a6aa8', stripe: '#3a5690', pants: '#8a7a5c', shoes: '#c8c0b0', eyes: '#5a3a1a' },
  may: { skin: '#eac0a4', hair: '#c8c4c0', hairStyle: 'bun', shirt: '#d88ca8', jacket: '#b86a8a', dress: '#8a6a9a', shoes: '#5a3a3a', lips: '#c07070',
    hat: (f, x, y) => (f === 'back' && y < 4 && x > 1 && x < 6) || (f === 'top' && x > 2 && x < 5 && y > 4) ? '#bcb8b4' : null },
  ben: { skin: '#e4b896', hair: '#b8b4ae', hairStyle: 'short', glasses: true, shirt: '#e8e0cc', jacket: '#8a6a48', pants: '#5a5048', shoes: '#3a2a20', mustache: '#a8a49e' },
  mj: { skin: '#f0c8a8', hair: '#c8401c', hairStyle: 'long', shirt: '#3a9a6a', pants: '#3a4a7a', shoes: '#e8e0d8', eyes: '#3a7a4a', lips: '#c85050' },
  harry: { skin: '#eac2a0', hair: '#8a3a1a', shirt: '#e8e4dc', jacket: '#5a2a4a', pants: '#2a2a32', shoes: '#1a1a1a', eyes: '#4a6a3a' },
  jonah: { skin: '#e0b090', hair: '#1e1e1e', hairStyle: 'buzz', mustache: '#3a3a3a', shirt: '#f0eee6', tie: '#a02a2a', pants: '#5a5a62', shoes: '#1a1a1a', short: true,
    hat: (f, x, y) => (f === 'left' || f === 'right') && y >= 2 && y < 4 ? '#c8c8c8' : null },
  otto: { skin: '#e4b890', hair: '#4a3020', hairStyle: 'bowl', goggles: '#c03020', shirt: '#6a6a60', jacket: '#3a5a3a', pants: '#2a2a2a', shoes: '#1a1a1a' },
  thug1: { skin: '#c89070', hair: '#1a1a1a', shirt: '#5a5a62', jacket: '#3a3a42', pants: '#2a3048', shoes: '#1a1a1a', hat: capHat('#2a2a2a', 3) },
  thug2: { skin: '#8a5a3a', hair: '#1a1a1a', hairStyle: 'buzz', shirt: '#7a2a2a', pants: '#3a3a3a', shoes: '#e0e0e0', beard: '#2a1a10' },
  thug3: { skin: '#e8c0a0', hair: '#6a4a2a', shirt: '#2a5a3a', jacket: '#4a3a2a', pants: '#3a3a4a', shoes: '#3a2a1a', hat: capHat('#7a1a1a', 3, true) },
  thief: { skin: '#d8a888', hair: '#1a1a1a', shirt: '#6a6a6a', pants: '#2a2a2a', shoes: '#1a1a1a', hat: capHat('#1a1a1a', 4) },
  cop: { skin: '#d8a888', hair: '#3a2a1a', shirt: '#2a3a6a', pants: '#1e2a4a', shoes: '#111111', logo: '#e0c040', hat: capHat('#1a2448', 3, true) },
  civ1: { skin: '#f0c8a8', hair: '#e0c060', hairStyle: 'long', shirt: '#e06a8a', pants: '#3a4a7a', shoes: '#ffffff' },
  civ2: { skin: '#7a4a2a', hair: '#1a1a1a', hairStyle: 'buzz', shirt: '#e0a030', pants: '#3a3a3a', shoes: '#6a4a2a' },
  civ3: { skin: '#e8c0a0', hair: '#7a5a3a', shirt: '#5a8ac0', jacket: '#3a3a3a', tie: '#2a2a6a', pants: '#2a2a32', shoes: '#1a1a1a' },
  cleaner: { skin: '#d8a888', hair: '#3a2a1a', shirt: '#e0a020', pants: '#3a5a8a', shoes: '#3a2a1a', hat: capHat('#e0e0e0', 2, true), stripe: '#e8e8e8' },
  driver: { skin: '#c89070', hair: '#6a6a6a', shirt: '#3a5a8a', pants: '#2a2a3a', shoes: '#1a1a1a', hat: capHat('#2a3a5a', 3, true) },
  // "Big Brick" Bruno, the warehouse wrestler: a red mask with white eye patches, bare arms, a black singlet.
  bruno: { skin: '#d8a080', shirt: '#1a1a1a', pants: '#1a1a1a', shoes: '#a02020', short: true, belt: '#d0a030',
    mask: (f, x, y) => f === 'front' && y >= 3 && y <= 4 && (x === 1 || x === 2 || x === 5 || x === 6) ? (y === 4 && (x === 2 || x === 5) ? '#1a1a1a' : '#ffffff') : f === 'front' && y === 6 && x >= 3 && x <= 4 ? '#e8b090' : sh('#c02020', 1 + ((x + y) % 3) * 0.04) },
  // Green Goblin: green scaled face with yellow eyes and a grin, a purple hood and tunic, green arms and legs, purple boots and gloves.
  goblin: { skin: '#4a9a3a', shirt: '#6a3a8a', pants: '#3a8a2a', shoes: '#5a2a7a', gloves: '#5a2a7a', sleeve: '#3a8a2a', belt: '#4a2a5a', noCollar: true,
    mask: (f, x, y) => {
      const sc = (x + y) % 2 ? '#3e8a30' : '#4a9a3a';
      if (f === 'top' || f === 'back' || ((f === 'left' || f === 'right') && (y < 4 || x % 7 === 0))) return (x + y) % 3 ? '#6a3a8a' : '#5a2a7a';
      if (f === 'front') {
        if (y < 2) return '#6a3a8a';
        if (y === 3 && (x === 1 || x === 2 || x === 5 || x === 6)) return '#ffe030';
        if (y === 2 && (x === 2 || x === 5)) return '#2a5a1a';
        if (y === 6 && x >= 1 && x <= 6) return x % 2 ? '#e8e8d0' : '#1a2a10';
        if (y === 5 && (x === 1 || x === 6)) return '#1a2a10';
      }
      return sc;
    },
    hat: (f, x, y) => f === 'top' || ((f === 'left' || f === 'right' || f === 'back') && y < 5) ? (y === 4 ? '#4a2a5a' : '#6a3a8a') : f === 'front' && y === 0 ? '#5a2a6a' : null,
    body: (f, x, y) => f === 'front' && y < 9 && (y === 0 || x === 0 || x === 7) ? '#4a2a5a' : f === 'front' && y >= 2 && y <= 3 && x >= 2 && x <= 5 ? '#3a8a2a' : null },
  // The Vulture: an older man, bald with a fringe, a hooked nose, a green feathered flight suit.
  vulture: { skin: '#d8b090', hair: '#9a9a8a', hairStyle: 'bald', shirt: '#3a6a3a', pants: '#2e5a2e', shoes: '#2a3a2a', gloves: '#2a3a2a', noCollar: true, eyes: '#2a2a1a',
    body: (f, x, y) => f === 'front' && y >= 0 && y <= 2 ? ((x + y) % 2 ? '#e0dcc8' : '#cac6b0') : null },
};

export function castSkin(k) {
  if (cache[k]) return cache[k];
  return (cache[k] = paint(CAST[k] || CAST.civ1));
}
