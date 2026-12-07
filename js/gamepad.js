// Full controller support (PS5 DualSense, and any pad the browser reports with the "standard" layout).
// Works on desktop and on iPhone/iPad Safari, where there is no mouse lock: once a pad is in use it stands in for it.
// Every menu can be driven with the pad too, and while a pad is in use the on-screen key hints turn into
// PlayStation button icons.
//
//   Left stick  move            Right stick  look          L3  sprint        R3  switch camera
//   R2          break / attack  L2           place / use   L1 / R1  hotbar slot
//   Cross  ✕    jump (double-tap to fly)     Circle ○  sneak
//   Square □    transform       Triangle △  inventory
//   D-pad       hero abilities ↑ F  → G  ↓ C  ← X
//   Options     pause menu      Create      big map (hold: emotes)        Touchpad click: pause menu
// In menus: D-pad / left stick move the highlight, ✕ select, ○ back, □ split a stack, right stick scrolls,
// L1 / R1 switch tabs.
const DEAD = 0.14;
const BTN = { CROSS: 0, CIRCLE: 1, SQUARE: 2, TRIANGLE: 3, L1: 4, R1: 5, L2: 6, R2: 7, CREATE: 8, OPTIONS: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15, PS: 16, PAD: 17 };
const DPAD_ABIL = [[BTN.UP, 0], [BTN.RIGHT, 1], [BTN.DOWN, 2], [BTN.LEFT, 3]];

// ---------- PlayStation button icons ----------
const dpad = arm => {
  const r = { up: [5, 0, 4, 6], right: [8, 5, 6, 4], down: [5, 8, 4, 6], left: [0, 5, 6, 4] };
  const parts = Object.entries(r).map(([k, [x, y, w, h]]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1" fill="${k === arm ? '#fff' : '#666'}"/>`).join('');
  return `<span class="pg pg-dpad"><svg viewBox="0 0 14 14" width="1em" height="1em">${parts}<rect x="5" y="5" width="4" height="4" fill="#666"/></svg></span>`;
};
export function glyph(name) {
  switch (name) {
    case 'x': return '<span class="pg pg-x">✕</span>';
    case 'o': return '<span class="pg pg-o">○</span>';
    case 'sq': return '<span class="pg pg-sq">□</span>';
    case 'tri': return '<span class="pg pg-tri">△</span>';
    case 'up': case 'right': case 'down': case 'left': return dpad(name);
    case 'opt': return '<span class="pg pg-pill">OPTIONS</span>';
    case 'create': return '<span class="pg pg-pill">CREATE</span>';
    case 'ls': return '<span class="pg pg-stick">L</span>';
    case 'rs': return '<span class="pg pg-stick">R</span>';
    default: return `<span class="pg pg-pill">${name}</span>`; // L1 R1 L2 R2 L3 R3
  }
}
// keyboard key -> the button that does the same thing
const KEYMAP = { F: 'up', G: 'right', C: 'down', X: 'left', Y: 'sq', E: 'tri', Q: 'L2', V: 'R3', M: 'create', Esc: 'opt', ESC: 'opt', Space: 'x', SPACE: 'x', Shift: 'o', R: 'L3' };
const g = glyph;
const HINT_RULES = [
  ['kbd, #abilityBar .k, .ab-line > b', t => KEYMAP[t] ? g(KEYMAP[t]) : null],
  ['#invHint', t => /^E\s+/.test(t) ? g('tri') + ' ' + t.replace(/^E\s+/, '') : null],
  ['#modeTag', () => `${g('R2')} BREAK  ${g('L2')} PLACE`],
  ['#talk .opts .muted', () => `${g('x')} to skip`],
  ['#scrInv p.muted', t => !/^E or Esc/.test(t) ? null : `${g('x')} pick up / put down · ${g('sq')} split a stack · ${g('L1')} ${g('R1')} tabs · ${g('o')} close`],
  ['#clickToPlay b', () => `Press ${g('x')} to play`],
  ['#clickToPlay p', () => `${g('opt')} opens the menu`],
];

const stick = (x, y) => {
  const m = Math.hypot(x, y);
  if (m < DEAD) return [0, 0];
  const k = Math.min(1, (m - DEAD) / (1 - DEAD)) / m; // rescale so the stick still reaches full tilt
  return [x * k, y * k];
};
const FOCUSABLE = 'button, input, select, textarea, [data-k], [data-pal], [data-book], [data-tab], [data-opt], .clickable';
const MOUSEDOWN_ITEMS = '#scrInv [data-k], #scrInv [data-pal], #scrInv [data-book], #scrInv [data-tab], #talk [data-opt]';
const shown = el => { if (!el.isConnected || el.disabled || el.closest('.hidden')) return false; const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
const centre = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
const ident = el => el.id ? '#' + el.id : ['k', 'pal', 'book', 'tab', 'opt'].map(d => el.dataset[d] !== undefined ? `[data-${d}="${el.dataset[d]}"]` : '').join('') || null;

export class Pad {
  constructor(act) {
    this.act = act;          // callbacks into the game (see main.js)
    this.active = false;     // a controller has been used since the last mouse/keyboard input
    this.prev = [];
    this.move = { fwd: 0, strafe: 0, jump: false, sneak: false, sprint: false };
    this.lastCross = 0;
    this.focus = null; this.focusId = null; this.focusIdx = 0; this.navT = 0; this.navDir = null; this.root = null;
    this.hintsDirty = true;
    this.hints = document.createElement('div'); this.hints.id = 'padHints'; this.hints.className = 'hidden'; document.body.appendChild(this.hints);
    new MutationObserver(() => { if (this.active) this.hintsDirty = true; }).observe(document.body, { childList: true, subtree: true, characterData: true });
    addEventListener('gamepadconnected', e => this.act.toast('🎮 Controller connected: ' + this.label(e.gamepad.id)));
    addEventListener('gamepaddisconnected', () => { this.setActive(false); this.act.toast('🎮 Controller disconnected'); this.release(); });
    // Moving the mouse or typing hands control back to the mouse and keyboard.
    const back = () => { if (this.active) this.setActive(false); };
    addEventListener('mousedown', e => { if (e.isTrusted) back(); });
    addEventListener('keydown', e => { if (e.isTrusted && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) back(); });
  }
  label(id) { return /dualsense|054c.*0ce6|054c.*0df2|ps5/i.test(id) ? 'PS5 DualSense' : /dualshock|054c/i.test(id) ? 'PlayStation' : /xbox|xinput/i.test(id) ? 'Xbox' : 'Gamepad'; }
  pad() {
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const p of list) if (p && p.connected && p.buttons.length >= 16) return p;
    return null;
  }
  setActive(on) {
    if (this.active === on) return;
    this.active = on;
    document.body.classList.toggle('pad', on);
    if (on) { this.hintsDirty = true; this.act.activated(); } else { this.revertHints(); this.setFocus(null); this.hints.classList.add('hidden'); }
  }
  release() {
    const a = this.act; a.setBreak(false); a.setPlace(false);
    for (const [, s] of DPAD_ABIL) a.abilityUp(s);
    this.move = { fwd: 0, strafe: 0, jump: false, sneak: false, sprint: false };
  }

  // ---------- swapping key hints for button icons ----------
  applyHints() {
    this.hintsDirty = false;
    for (const [sel, fn] of HINT_RULES) for (const el of document.querySelectorAll(sel)) {
      if (el.dataset.padHtml !== undefined && el.innerHTML === el.dataset.padHtml) continue; // already showing icons
      const orig = el.innerHTML, html = fn(el.textContent.trim()); if (!html) continue;
      el.innerHTML = html; el.dataset.kb = orig; el.dataset.padHtml = el.innerHTML;
    }
  }
  revertHints() {
    for (const el of document.querySelectorAll('[data-kb]')) { if (el.innerHTML === el.dataset.padHtml) el.innerHTML = el.dataset.kb; delete el.dataset.kb; delete el.dataset.padHtml; }
  }

  // ---------- menus ----------
  setFocus(el) {
    if (this.focus === el) return;
    if (this.focus) this.focus.classList.remove('padfocus');
    this.focus = el;
    if (!el) return;
    el.classList.add('padfocus'); this.focusId = ident(el);
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const [x, y] = centre(el);
    el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: x, clientY: y }));
    document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x, clientY: y })); // a held stack follows the highlight
  }
  items(root) { return [...root.querySelectorAll(FOCUSABLE)].filter(shown); }
  step(items, dir) {
    if (!this.focus) return items[0];
    const [fx, fy] = centre(this.focus), [dx, dy] = dir;
    let best = null, bs = Infinity;
    for (const el of items) {
      if (el === this.focus) continue;
      const [x, y] = centre(el), vx = x - fx, vy = y - fy;
      const along = vx * dx + vy * dy, across = Math.abs(vx * dy - vy * dx);
      if (along < 4) continue;
      const s = along + across * 2.5;
      if (s < bs) { bs = s; best = el; }
    }
    return best;
  }
  activate(el, button = 0) {
    const [x, y] = centre(el);
    if (el.matches(MOUSEDOWN_ITEMS)) {
      for (const t of ['mousedown', 'mouseup']) el.dispatchEvent(new MouseEvent(t, { bubbles: true, button, clientX: x, clientY: y }));
      return;
    }
    if (button) return;
    if (el.tagName === 'INPUT' && /text|search|number|^$/.test(el.type) || el.tagName === 'TEXTAREA') { el.focus(); return; }
    el.click();
  }
  adjust(el, d) { // left/right on a slider or a drop-down changes its value instead of moving away
    if (el.tagName === 'SELECT') { const n = el.options.length; el.selectedIndex = (el.selectedIndex + d + n) % n; }
    else { const st = +el.step || ((+el.max - +el.min) / 20) || 1; el.value = Math.max(+el.min, Math.min(+el.max, +el.value + d * st)); }
    el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  back(root) {
    const a = this.act;
    if (root.id === 'talk') { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return; }
    if (root.id === 'scrInv') { a.closeInv(); return; }
    if (root.id === 'scrPause') { a.resume(); return; }
    const btn = this.items(root).find(b => b.tagName === 'BUTTON' && (/(back|done|close|cancel|resume)$/i.test(b.id) || /^(back|done|close|cancel|resume)\b/i.test(b.textContent.trim())));
    if (btn) btn.click();
  }
  tabs(root, d) { // L1 / R1: the next tab in the menu's tab row, if it has one
    const tabs = [...root.querySelectorAll('[data-tab]')].filter(shown); if (!tabs.length) return;
    let i = tabs.findIndex(t => t.classList.contains('sel') || t.classList.contains('on') || t.classList.contains('active'));
    i = (Math.max(0, i) + d + tabs.length) % tabs.length;
    this.activate(tabs[i]); this.hintsDirty = true;
  }
  nav(root, b, ax, dt, down) {
    if (root !== this.root) { this.root = root; this.setFocus(null); this.focusId = null; }
    let items = this.items(root);
    if (this.focus && !items.includes(this.focus)) { // the menu re-rendered: find the same thing again
      const again = this.focusId && root.querySelector(this.focusId);
      this.focus = null; this.setFocus(again && shown(again) ? again : items[Math.min(this.focusIdx, items.length - 1)] || null);
    }
    if (!this.focus && items.length) {
      const pick = root.id === 'talk' ? items[0] : items.find(e => e.tagName === 'BUTTON' && !e.closest('.tabs, #guideTabs')) || items[0];
      this.setFocus(pick);
    }
    // which way is being pushed (D-pad, or the left stick with key-repeat)
    const [lx, ly] = stick(ax[0] || 0, ax[1] || 0);
    let dir = b[BTN.UP] ? 'u' : b[BTN.DOWN] ? 'd' : b[BTN.LEFT] ? 'l' : b[BTN.RIGHT] ? 'r' : null;
    if (!dir && Math.hypot(lx, ly) > 0.55) dir = Math.abs(lx) > Math.abs(ly) ? (lx > 0 ? 'r' : 'l') : (ly > 0 ? 'd' : 'u');
    if (dir !== this.navDir) { this.navDir = dir; this.navT = 0; }
    if (dir && (this.navT -= dt) <= 0) {
      this.navT = this.navT === 0 || this.navT < -1 ? 0.38 : 0.11;
      const f = this.focus;
      if (f && (dir === 'l' || dir === 'r') && (f.tagName === 'SELECT' || f.type === 'range')) this.adjust(f, dir === 'r' ? 1 : -1);
      else { const v = { u: [0, -1], d: [0, 1], l: [-1, 0], r: [1, 0] }[dir]; const n = this.step(items, v); if (n) this.setFocus(n); }
    }
    this.focusIdx = Math.max(0, items.indexOf(this.focus));
    // right stick scrolls whatever the highlight is inside
    const ry = stick(ax[2] || 0, ax[3] || 0)[1];
    if (ry) { let s = this.focus || root; while (s && s !== document.body && !(s.scrollHeight > s.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(s).overflowY))) s = s.parentElement; if (s) s.scrollTop += ry * 900 * dt; }
    // buttons
    if (down(BTN.CROSS)) { if (this.focus) this.activate(this.focus); else if (root.id === 'talk') root.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); }
    if (down(BTN.SQUARE) && this.focus) this.activate(this.focus, 2);
    if (down(BTN.CIRCLE) || (down(BTN.TRIANGLE) && root.id === 'scrInv')) this.back(root);
    if (down(BTN.L1)) this.tabs(root, -1);
    if (down(BTN.R1)) this.tabs(root, 1);
    // button hints along the bottom
    const sq = root.id === 'scrInv' ? `${g('sq')} Split  ` : '';
    const html = `${g('ls')} Move  ${g('x')} Select  ${sq}${g('o')} Back  ${g('rs')} Scroll`;
    if (this.hints.dataset.h !== html) { this.hints.innerHTML = html; this.hints.dataset.h = html; }
    this.hints.classList.remove('hidden');
  }

  update(dt) {
    const p = this.pad(); if (!p) { this.prev = []; return; }
    const b = p.buttons.map(x => x.pressed || x.value > 0.35);
    const ax = p.axes;
    const down = i => b[i] && !this.prev[i], up = i => !b[i] && this.prev[i];
    const anyInput = b.some(Boolean) || ax.slice(0, 4).some(v => Math.abs(v) > 0.4);
    const a = this.act;
    if (anyInput && !this.active) { this.setActive(true); this.prev = b; return; } // the press that wakes the pad does nothing else
    if (!this.active) { this.prev = b; return; }
    if (this.hintsDirty) this.applyHints();

    // Options / touchpad: pause, or leave the pause menu
    if (down(BTN.OPTIONS) || down(BTN.PAD)) { if (a.playing()) { a.pause(); this.prev = b; return; } if (a.paused()) { a.resume(); this.prev = b; return; } }
    const root = a.menuRoot();
    if (root) { this.release(); this.nav(root, b, ax, dt, down); this.prev = b; return; }
    if (this.root) { this.root = null; this.setFocus(null); }
    this.hints.classList.add('hidden');
    if (!a.playing()) { this.release(); this.prev = b; return; }

    // --- moving and looking ---
    const [lx, ly] = stick(ax[0] || 0, ax[1] || 0), [rx, ry] = stick(ax[2] || 0, ax[3] || 0);
    if (down(BTN.L3)) this.sprintHeld = !this.sprintHeld;
    if (Math.hypot(lx, ly) < 0.3) this.sprintHeld = false;
    this.move = { fwd: -ly, strafe: lx, jump: b[BTN.CROSS], sneak: b[BTN.CIRCLE], sprint: !!this.sprintHeld };
    const curve = v => Math.sign(v) * Math.pow(Math.abs(v), 1.7); // fine aim near the centre, fast turns at full tilt
    const sp = 3.4 * a.sens();
    const pl = a.player();
    pl.yaw -= curve(rx) * sp * dt;
    pl.pitch = Math.max(-1.55, Math.min(1.55, pl.pitch - curve(ry) * sp * 0.7 * dt * (a.invertY() ? -1 : 1)));

    // --- buttons ---
    if (down(BTN.CROSS)) { const now = performance.now(); if (now - this.lastCross < 300) { a.toggleFly(); this.lastCross = 0; } else this.lastCross = now; }
    if (down(BTN.R2)) a.setBreak(true); if (up(BTN.R2)) a.setBreak(false);
    if (down(BTN.L2)) a.setPlace(true); if (up(BTN.L2)) a.setPlace(false);
    if (down(BTN.L1)) a.slot(-1); if (down(BTN.R1)) a.slot(1);
    if (down(BTN.TRIANGLE)) a.inventory();
    if (down(BTN.SQUARE)) a.transform();
    if (down(BTN.R3)) a.camera();
    // Tap ○ to dash (holding it still sneaks).
    if (down(BTN.CIRCLE)) this.circleT = performance.now();
    if (up(BTN.CIRCLE) && performance.now() - (this.circleT || 0) < 220 && a.dash) a.dash();
    if (down(BTN.CREATE)) { this.createT = performance.now(); this.createFired = false; }
    if (b[BTN.CREATE] && !this.createFired && performance.now() - (this.createT || 0) > 450) { this.createFired = true; if (a.emotes) a.emotes(); }
    if (up(BTN.CREATE) && !this.createFired) a.map();
    for (const [i, s] of DPAD_ABIL) { if (down(i)) a.abilityDown(s); if (up(i)) a.abilityUp(s); }
    this.prev = b;
  }
}
