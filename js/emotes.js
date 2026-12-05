// Emotes: J (or hold Create on a controller, or the 😀 touch button) opens a little wheel.
// Your character acts it out (friends see it too). "Beam me up" calls a UFO down on top of you.
export const EMOTES = [
  { k: 'wave', icon: '👋', name: 'Wave', dur: 2.4 },
  { k: 'dance', icon: '🕺', name: 'Dance', dur: 6 },
  { k: 'bow', icon: '🙇', name: 'Bow', dur: 2 },
  { k: 'point', icon: '👉', name: 'Point', dur: 2.5 },
  { k: 'cheer', icon: '🙌', name: 'Cheer', dur: 3 },
  { k: 'facepalm', icon: '🤦', name: 'Facepalm', dur: 2.2 },
  { k: 'sit', icon: '🪑', name: 'Sit', dur: 1e9 },
  { k: 'beam', icon: '🛸', name: 'Beam me up', dur: 3.5 },
];

export class Emotes {
  constructor(ctx) {
    this.ctx = ctx; this.cur = null; this.open = false;
    const el = this.el = document.createElement('div');
    el.id = 'emoteWheel'; el.className = 'hidden';
    const n = EMOTES.length;
    el.innerHTML = `<div class="ewTitle">Emotes</div>` + EMOTES.map((e, i) => {
      const a = (i / n) * Math.PI * 2 - Math.PI / 2, x = Math.cos(a) * 108, y = Math.sin(a) * 108;
      return `<button class="ewBtn${e.k === 'beam' ? ' ufo' : ''}" data-emote="${e.k}" style="left:calc(50% + ${x.toFixed(0)}px);top:calc(50% + ${y.toFixed(0)}px)"><span>${e.icon}</span><small><b>${i + 1}</b> ${e.name}</small></button>`;
    }).join('') + `<button class="ewClose" id="emoteClose">Close</button>`;
    document.body.appendChild(el);
    const pick = ev => {
      const b = ev.target.closest('[data-emote]');
      if (b) { ev.preventDefault(); this.play(b.dataset.emote); this.close(); }
      else if (ev.target.closest('#emoteClose') || ev.target === el) { ev.preventDefault(); this.close(); }
    };
    el.addEventListener('click', pick);
    el.addEventListener('mousedown', e => e.stopPropagation());
    document.addEventListener('keydown', e => {
      if (!this.open) return;
      const i = +e.key;
      if (i >= 1 && i <= EMOTES.length) { this.play(EMOTES[i - 1].k); this.close(); }
      else if (e.key === 'Escape' || e.key.toLowerCase() === 'j') this.close();
      else return;
      e.preventDefault(); e.stopImmediatePropagation();
    }, true);
  }
  toggle() { if (this.open) this.close(); else this.show(); }
  show() {
    if (!this.ctx.playing()) return;
    this.open = true; this.el.classList.remove('hidden'); this.ctx.releasePointer();
  }
  close() {
    if (!this.open) return;
    this.open = false; this.el.classList.add('hidden'); this.ctx.relock();
  }
  play(k) {
    const e = EMOTES.find(x => x.k === k); if (!e) return;
    this.cur = { k, t: 0, dur: e.dur, fired: false };
    if (k === 'beam') {
      if (!this.ctx.canSummon()) { this.ctx.toast(this.ctx.summonWhyNot()); return; }
      this.ctx.toast('🛸 *you raise your arms to the sky...*');
      this.ctx.tone(330, 0.4, 'sine', 0.04); setTimeout(() => this.ctx.tone(495, 0.5, 'sine', 0.04), 300);
    }
  }
  // The pose your model shows right now, or null.
  pose() { return this.cur ? (this.cur.k === 'sit' ? 'sit' : 'emote_' + this.cur.k) : null; }
  update(dt, moving) {
    const c = this.cur; if (!c) return;
    c.t += dt;
    if (moving && c.t > 0.25) { this.cur = null; return; } // walking off cancels it
    if (c.k === 'beam' && !c.fired && c.t > 1.1) { c.fired = true; this.ctx.summon(); }
    if (c.t > c.dur) this.cur = null;
  }
}
