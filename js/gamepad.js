// Controller support (PS5 DualSense, and any pad the browser reports with the "standard" layout: Xbox, Switch Pro…).
// Works on desktop and on iPhone/iPad Safari, where there is no mouse lock: once a pad is in use it stands in for it.
//
//   Left stick  move            Right stick  look          L3  sprint        R3  switch camera
//   R2          break / attack  L2           place / use   L1 / R1  hotbar slot
//   Cross  ✕    jump (double-tap to fly)     Circle ○  sneak (closes menus)
//   Square □    transform       Triangle △  inventory
//   D-pad       hero abilities ↑ F  → G  ↓ C  ← X
//   Options     pause menu      Create      big map        Touchpad click: pause menu
const DEAD = 0.14;
const BTN = { CROSS: 0, CIRCLE: 1, SQUARE: 2, TRIANGLE: 3, L1: 4, R1: 5, L2: 6, R2: 7, CREATE: 8, OPTIONS: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15, PS: 16, PAD: 17 };
const DPAD_ABIL = [[BTN.UP, 0], [BTN.RIGHT, 1], [BTN.DOWN, 2], [BTN.LEFT, 3]];

const stick = (x, y) => {
  const m = Math.hypot(x, y);
  if (m < DEAD) return [0, 0];
  const k = Math.min(1, (m - DEAD) / (1 - DEAD)) / m; // rescale so the stick still reaches full tilt
  return [x * k, y * k];
};

export class Pad {
  constructor(act) {
    this.act = act;          // callbacks into the game (see main.js)
    this.active = false;     // a controller has been used since the last mouse/keyboard input
    this.prev = [];
    this.move = { fwd: 0, strafe: 0, jump: false, sneak: false, sprint: false };
    this.lastCross = 0; this.name = '';
    addEventListener('gamepadconnected', e => { this.name = e.gamepad.id; this.act.toast('🎮 Controller connected: ' + this.label(e.gamepad.id)); });
    addEventListener('gamepaddisconnected', () => { this.active = false; this.act.toast('🎮 Controller disconnected'); this.release(); });
    // Touching the mouse or keyboard hands control back to them.
    addEventListener('mousedown', () => { if (this.active && this.act.hasMouseLock()) this.active = false; });
  }
  label(id) { return /dualsense|054c.*0ce6|ps5/i.test(id) ? 'PS5 DualSense' : /dualshock|054c/i.test(id) ? 'PlayStation' : /xbox|xinput/i.test(id) ? 'Xbox' : 'Gamepad'; }
  pad() {
    const list = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const g of list) if (g && g.connected && g.buttons.length >= 16) return g;
    return null;
  }
  release() {
    const a = this.act; a.setBreak(false); a.setPlace(false);
    for (const [, s] of DPAD_ABIL) a.abilityUp(s);
    this.move = { fwd: 0, strafe: 0, jump: false, sneak: false, sprint: false };
  }
  update(dt) {
    const g = this.pad(); if (!g) { this.prev = []; return; }
    const b = g.buttons.map(x => x.pressed || x.value > 0.35);
    const ax = g.axes;
    const down = i => b[i] && !this.prev[i], up = i => !b[i] && this.prev[i];
    const anyInput = b.some(Boolean) || ax.slice(0, 4).some(v => Math.abs(v) > 0.4);
    const a = this.act;
    if (anyInput && !this.active) { this.active = true; a.activated(); }
    if (!this.active) { this.prev = b; return; }

    const playing = a.playing(), menu = a.menuOpen();
    // --- menus ---
    if (down(BTN.OPTIONS) || down(BTN.PAD)) { if (playing) a.pause(); else if (a.paused()) a.resume(); }
    if (menu) {
      if (down(BTN.TRIANGLE) || down(BTN.CIRCLE)) a.back();
      else if (down(BTN.CROSS) && a.paused()) a.resume();
    }
    if (!playing) { this.release(); this.prev = b; return; }

    // --- moving and looking ---
    const [lx, ly] = stick(ax[0] || 0, ax[1] || 0), [rx, ry] = stick(ax[2] || 0, ax[3] || 0);
    if (b[BTN.L3]) this.sprintHeld = true;
    if (Math.hypot(lx, ly) < 0.3) this.sprintHeld = false;
    this.move = { fwd: -ly, strafe: lx, jump: b[BTN.CROSS], sneak: b[BTN.CIRCLE], sprint: !!this.sprintHeld };
    const curve = v => Math.sign(v) * Math.pow(Math.abs(v), 1.7); // fine aim near the centre, fast turns at full tilt
    const sp = 3.4 * a.sens();
    const p = a.player();
    p.yaw -= curve(rx) * sp * dt;
    p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch - curve(ry) * sp * 0.7 * dt * (a.invertY() ? -1 : 1)));

    // --- buttons ---
    if (down(BTN.CROSS)) { const now = performance.now(); if (now - this.lastCross < 300) { a.toggleFly(); this.lastCross = 0; } else this.lastCross = now; }
    if (down(BTN.R2)) a.setBreak(true); if (up(BTN.R2)) a.setBreak(false);
    if (down(BTN.L2)) a.setPlace(true); if (up(BTN.L2)) a.setPlace(false);
    if (down(BTN.L1)) a.slot(-1); if (down(BTN.R1)) a.slot(1);
    if (down(BTN.TRIANGLE)) a.inventory();
    if (down(BTN.SQUARE)) a.transform();
    if (down(BTN.R3)) a.camera();
    if (down(BTN.CREATE)) a.map();
    for (const [i, s] of DPAD_ABIL) { if (down(i)) a.abilityDown(s); if (up(i)) a.abilityUp(s); }
    this.prev = b;
  }
}
