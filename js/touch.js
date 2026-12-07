// Touch controls for phones and tablets (iPhone / iPad / Android). Shown on touch screens whenever no controller
// is in use. Everything the keyboard and mouse can do has a thumb-sized control:
//
//   Left side      a joystick appears wherever your thumb lands; push it to the edge to sprint
//   Right side     drag to look around · tap to place / use · touch and hold to break / attack
//   Buttons        Jump (double-tap to fly) · Break · Use · Sneak (toggle)
//   Top row        Pause · Inventory · Chat · Camera · Map · Transform · Fly
//   Hotbar         tap a slot to hold it        Hero abilities: tap (or hold) their tiles
//   Inventory      tap to pick up / put down · touch and hold a slot to split a stack
// Phones and tablets (main pointer is a finger). Laptops with touch screens switch over on their first real touch.
const isTouchDevice = () => matchMedia('(pointer: coarse)').matches && (navigator.maxTouchPoints || 0) > 0;
const STICK_R = 46;
const SIZES = ['S', 'M', 'L'];
const isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const standalone = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone === true;
// Full screen: real fullscreen where the browser allows it (Android, iPad, desktop). iPhone Safari doesn't let
// web pages go full screen, so there it explains the Home Screen trick, which opens the game with no browser bars.
export function toggleFullscreen() {
  const d = document, el = d.documentElement;
  if (isFullscreen()) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); return; }
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (req) {
    Promise.resolve(req.call(el, { navigationUI: 'hide' })).then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch {} }).catch(showHomeScreenTip);
    return;
  }
  showHomeScreenTip();
}
function showHomeScreenTip() {
  if (standalone()) return;
  let t = document.getElementById('fsTip');
  if (!t) {
    t = document.createElement('div'); t.id = 'fsTip';
    t.innerHTML = `<b>Full screen on iPhone</b><ol><li>Tap the <b>Share</b> button <span class="shareic">⬆︎</span> in Safari</li><li>Choose <b>Add to Home Screen</b></li><li>Open Blockhaven from the new icon — it fills the whole screen</li></ol><button>Got it</button>`;
    t.querySelector('button').onclick = () => t.remove();
    document.body.appendChild(t);
  }
}

// iPhone Safari ignores user-scalable=no: a quick double tap (double-tap jump to fly!) or a pinch zooms the page in,
// and the game ends up cropped to a corner of the screen. Swallow those gestures over the game, and if Safari zoomed
// anyway, the next frames keep re-checking the size.
const GAME_AREA = '#touchUI, canvas, #hud, #emoteWheel, #crosshair, #bubbles';
export class Touch {
  noZoom() {
    let last = 0;
    document.addEventListener('touchend', e => {
      const now = performance.now();
      if (now - last < 400 && e.target.closest && e.target.closest(GAME_AREA)) e.preventDefault();
      last = now;
    }, { passive: false });
    document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
    document.addEventListener('touchmove', e => { if (e.touches.length > 1 || (e.scale !== undefined && e.scale !== 1)) e.preventDefault(); }, { passive: false });
  }
  constructor(act) {
    this.act = act;
    this.enabled = isTouchDevice();
    this.move = { fwd: 0, strafe: 0, jump: false, sneak: false, sprint: false };
    this.stick = null; this.looks = new Map(); this.held = new Map();
    this.sneakOn = false; this.lastJump = 0; this.shown = false;
    this.noZoom();
    this.build();
    this.setSize(Math.max(0, SIZES.indexOf(localStorage.getItem('bh_touchSize') || 'S')));
    const fsChange = () => { const b = this.ui.querySelector('.tfull'); b.textContent = isFullscreen() ? '🗗' : '⛶'; };
    document.addEventListener('fullscreenchange', fsChange); document.addEventListener('webkitfullscreenchange', fsChange);
    if (this.enabled) document.body.classList.add('touch');
    // The first real touch anywhere switches touch controls on (covers laptops with touch screens too).
    addEventListener('touchstart', () => { if (!this.enabled) { this.enabled = true; document.body.classList.add('touch'); } }, { passive: true, capture: true });
    this.menuTaps();
  }
  // Size of the buttons, HUD and menus on a touch screen: S (default) / M / L.
  setSize(i, say) {
    this.size = i; const s = SIZES[i];
    for (const x of SIZES) document.body.classList.toggle('tsize-' + x, x === s);
    localStorage.setItem('bh_touchSize', s);
    const b = this.ui.querySelector('.tsize'); if (b) b.textContent = s;
    if (say) this.act.toast('Screen controls size: ' + ['Small', 'Medium', 'Large'][i]);
  }
  get active() { return this.enabled && !this.act.padActive(); }

  build() {
    const ui = this.ui = document.createElement('div'); ui.id = 'touchUI';
    const btn = (act, label, cls = '') => `<button data-act="${act}" class="tbtn ${cls}">${label}</button>`;
    ui.innerHTML = `
      <div class="tstick hidden"><div class="tknob"></div></div>
      <div class="tstick-ghost">MOVE</div>
      <div class="ttop">${btn('pause', '⏸')}${btn('inv', '🎒')}${btn('chat', '💬')}${btn('cam', '🎥')}${btn('map', '🗺')}${btn('emote', '😀')}${btn('transform', '⇪', 'tform hidden')}${btn('fly', '🕊', 'tfly hidden')}${btn('full', '⛶', 'tfull')}${btn('size', 'S', 'tsize')}</div>
      <div class="tpad">
        ${btn('use', '✋<small>USE</small>', 'tuse')}
        ${btn('break', '⛏<small>BREAK</small>', 'tbreak')}
        ${btn('sneak', '⇩<small>SNEAK</small>', 'tsneak')}
        ${btn('jump', '⤒<small>JUMP</small>', 'tjump')}
        ${btn('dash', '»<small>DASH</small>', 'tdash')}
      </div>`;
    document.body.appendChild(ui);
    const rot = document.createElement('div'); rot.id = 'rotateHint'; rot.textContent = '↻ Turn your phone sideways for a bigger view';
    document.body.appendChild(rot);
    const close = document.createElement('button'); close.id = 'tClose'; close.className = 'tbtn'; close.textContent = '✕'; close.title = 'Close';
    close.addEventListener('click', () => this.act.closeInv()); document.body.appendChild(close);
    this.knob = ui.querySelector('.tknob'); this.base = ui.querySelector('.tstick');
    ui.addEventListener('pointerdown', e => this.down(e));
    addEventListener('pointermove', e => this.moveP(e), { passive: false });
    addEventListener('pointerup', e => this.up(e)); addEventListener('pointercancel', e => this.up(e));
    ui.addEventListener('contextmenu', e => e.preventDefault());
    // Hotbar slots and hero ability tiles sit in the HUD; make them tappable.
    const hud = document.getElementById('hud');
    hud.addEventListener('pointerdown', e => {
      if (!this.active) return;
      const slot = e.target.closest('#hotbar .slot'), ab = e.target.closest('#abilityBar .ab');
      if (slot) { e.preventDefault(); this.act.slot([...slot.parentElement.children].indexOf(slot)); }
      if (ab) { e.preventDefault(); const i = +ab.dataset.i; this.held.set(e.pointerId, { ab: i }); this.act.abilityDown(i); ab.classList.add('tdown'); }
    });
  }

  // ---------- touches ----------
  down(e) {
    if (!this.active) return;
    e.preventDefault();
    const b = e.target.closest('[data-act]');
    if (b) { this.press(b, e.pointerId); return; }
    const x = e.clientX, y = e.clientY;
    if (x < innerWidth * 0.42 && !this.stick) { // left side: floating joystick
      this.stick = { id: e.pointerId, x, y, dx: 0, dy: 0 };
      this.base.style.left = x + 'px'; this.base.style.top = y + 'px'; this.base.classList.remove('hidden'); this.knob.style.transform = '';
      this.ui.classList.add('sticking');
      return;
    }
    // right side: look; a quick tap uses / places, a long still press breaks
    const l = { x, y, sx: x, sy: y, t: performance.now(), moved: 0, breaking: false };
    l.timer = setTimeout(() => { if (l.moved < 12) { l.breaking = true; this.act.setBreak(true); } }, 320);
    this.looks.set(e.pointerId, l);
  }
  moveP(e) {
    if (this.stick && e.pointerId === this.stick.id) {
      e.preventDefault();
      let dx = e.clientX - this.stick.x, dy = e.clientY - this.stick.y; const m = Math.hypot(dx, dy);
      if (m > STICK_R) { dx *= STICK_R / m; dy *= STICK_R / m; }
      this.stick.dx = dx / STICK_R; this.stick.dy = dy / STICK_R; this.stick.full = m > STICK_R * 1.15;
      this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
      return;
    }
    const l = this.looks.get(e.pointerId); if (!l) return;
    e.preventDefault();
    const dx = e.clientX - l.x, dy = e.clientY - l.y; l.x = e.clientX; l.y = e.clientY;
    l.moved = Math.max(l.moved, Math.hypot(e.clientX - l.sx, e.clientY - l.sy));
    const s = 0.0055 * this.act.sens(), p = this.act.player();
    p.yaw -= dx * s;
    p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch - dy * s * (this.act.invertY() ? -1 : 1)));
  }
  up(e) {
    if (this.stick && e.pointerId === this.stick.id) { this.stick = null; this.base.classList.add('hidden'); this.ui.classList.remove('sticking'); return; }
    const l = this.looks.get(e.pointerId);
    if (l) {
      clearTimeout(l.timer); this.looks.delete(e.pointerId);
      if (l.breaking) this.act.setBreak(false);
      else if (l.moved < 12 && performance.now() - l.t < 320) this.act.tapUse();
      return;
    }
    const h = this.held.get(e.pointerId); if (!h) return;
    this.held.delete(e.pointerId);
    if (h.ab !== undefined) { this.act.abilityUp(h.ab); document.querySelectorAll('#abilityBar .tdown').forEach(x => x.classList.remove('tdown')); return; }
    h.el.classList.remove('tdown');
    if (h.act === 'break') this.act.setBreak(false);
    if (h.act === 'use') this.act.setPlace(false);
    if (h.act === 'jump') this.move.jump = false;
  }
  press(b, id) {
    const a = this.act, act = b.dataset.act;
    b.classList.add('tdown'); this.held.set(id, { act, el: b });
    switch (act) {
      case 'break': a.setBreak(true); break;
      case 'use': a.setPlace(true); break;
      case 'jump': { this.move.jump = true; const now = performance.now(); if (now - this.lastJump < 300) { a.toggleFly(); this.lastJump = 0; } else this.lastJump = now; break; }
      case 'dash': if (a.dash) a.dash(); break;
      case 'sneak': this.sneakOn = !this.sneakOn; b.classList.toggle('on', this.sneakOn); break;
      case 'pause': a.pause(); break;
      case 'inv': a.inventory(); break;
      case 'chat': a.chat(); break;
      case 'cam': a.camera(); break;
      case 'map': a.map(); break;
      case 'emote': if (a.emotes) a.emotes(); break;
      case 'full': toggleFullscreen(); break;
      case 'size': this.setSize((this.size + 1) % SIZES.length, true); break;
      case 'transform': a.transform(); break;
      case 'fly': a.toggleFly(); break;
    }
  }
  releaseAll() {
    for (const [, l] of this.looks) { clearTimeout(l.timer); if (l.breaking) this.act.setBreak(false); }
    this.looks.clear();
    for (const [, h] of this.held) { if (h.ab !== undefined) this.act.abilityUp(h.ab); else h.el.classList.remove('tdown'); }
    if (this.held.size) { this.act.setBreak(false); this.act.setPlace(false); }
    this.held.clear(); this.stick = null; this.base.classList.add('hidden'); this.move.jump = false;
  }

  // Inventory slots and villager conversations react to mousedown. Phones only send that after a tap if the
  // page didn't change on hover, so send it ourselves: tap = left click, touch and hold = right click (split a stack).
  menuTaps() {
    const ITEMS = '#scrInv [data-k], #scrInv [data-pal], #scrInv [data-book], #scrInv [data-tab], #talk';
    let hold = null;
    const fire = (el, button, t) => {
      for (const type of ['mousedown', 'mouseup']) el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button, clientX: t.clientX, clientY: t.clientY }));
      document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: t.clientX, clientY: t.clientY }));
    };
    addEventListener('touchstart', e => {
      const el = e.target.closest && e.target.closest(ITEMS); if (!el || e.touches.length > 1) return;
      e.preventDefault(); // no delayed mouse events, no zoom, no text callout
      const t = e.changedTouches[0], target = document.elementFromPoint(t.clientX, t.clientY) || el;
      hold = { target, t: { clientX: t.clientX, clientY: t.clientY }, timer: setTimeout(() => { if (hold) { fire(hold.target, 2, hold.t); hold.done = true; } }, 420) };
    }, { passive: false, capture: true });
    addEventListener('touchend', e => {
      if (!hold) return;
      clearTimeout(hold.timer);
      if (!hold.done) fire(hold.target, 0, hold.t);
      hold = null; e.preventDefault();
    }, { passive: false, capture: true });
    addEventListener('touchmove', () => { if (hold) { clearTimeout(hold.timer); hold = null; } }, { passive: true, capture: true });
  }

  update(dt) {
    const a = this.act;
    const show = this.active && a.playing();
    if (show !== this.shown) { this.shown = show; this.ui.classList.toggle('on', show); if (!show) this.releaseAll(); }
    if (!show) { this.move = { fwd: 0, strafe: 0, jump: false, sneak: false, sprint: false }; return; }
    a.hideClickToPlay();
    const s = this.stick;
    // a small dead zone in the middle, then speed grows with how far the thumb pushes
    let mx = s ? s.dx : 0, my = s ? s.dy : 0; const mm = Math.hypot(mx, my);
    if (mm < 0.15) { mx = my = 0; } else { const k = (mm - 0.15) / 0.85 / mm; mx *= k; my *= k; }
    this.move.fwd = -my; this.move.strafe = mx;
    this.move.sprint = !!(s && s.full && -s.dy > 0.7);
    this.move.sneak = this.sneakOn;
    this.ui.querySelector('.tform').classList.toggle('hidden', !a.hasForms());
    this.ui.querySelector('.tfly').classList.toggle('hidden', !a.canFly());
    this.ui.querySelector('.tfull').classList.toggle('hidden', standalone());
  }
}
