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
export function saveSettings() { localStorage.setItem(KEY, JSON.stringify(settings)); }
