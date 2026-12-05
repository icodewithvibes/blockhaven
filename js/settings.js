const KEY = 'bh_settings';
const DEF = {
  renderDist: 4, res: 540, fpsCap: 60, fov: 70, sens: 1.0, invertY: false, showFps: true,
  bob: true, particles: true, pixelated: true, volume: 0, name: '', skinModel: 'auto', showCoords: false, power: 'none', gfx: 'shaders',
};
function parse(s) { try { return JSON.parse(s) || {}; } catch { return {}; } }
export const settings = Object.assign({}, DEF, parse(localStorage.getItem(KEY)));
// Sound starts muted (the player asked for silence). One-time switch for saves made before this; turn it back up
// any time with the Volume slider in Settings.
if (!settings.muted1) { settings.volume = 0; settings.muted1 = true; localStorage.setItem(KEY, JSON.stringify(settings)); }
if (!settings.name) settings.name = 'Player' + Math.floor(Math.random() * 900 + 100);
// Phones and tablets: their screens have 2-3x as many pixels as the page reports, so the old 540p default looked
// blurry and blocky there. One-time switch: sharper 720p and shaders back on (dynamic resolution keeps it smooth).
const touchDev = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && (navigator.maxTouchPoints || 0) > 0;
if (touchDev && !settings.mobileGfx1) { settings.mobileGfx1 = true; if (!settings.res || settings.res <= 540) settings.res = 720; settings.gfx = 'shaders'; settings.pixelated = false; localStorage.setItem(KEY, JSON.stringify(settings)); }
export function saveSettings() { localStorage.setItem(KEY, JSON.stringify(settings)); }
