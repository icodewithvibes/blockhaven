// Lightweight visual effects: glowing particles, shockwave rings, lightning, beams,
// projectiles and after-images. Everything is pooled and capped to stay GPU-cheap.
import * as THREE from '../vendor/three.module.min.js';

const MAXP = 700;
// Effect textures rendered in Blender (models/fx_blender.py): white, so each hero tints them in their own colour.
const TL = new THREE.TextureLoader(), FXT = {};
export function fxTex(n) { if (!FXT[n]) { const t = TL.load(new URL('../textures/fx/' + n + '.png', import.meta.url).href); t.colorSpace = THREE.SRGBColorSpace; FXT[n] = t; } return FXT[n]; }

const _wc = new THREE.Vector3(), _ws = new THREE.Vector3(), _wt = new THREE.Vector3(); // web ribbon scratch
export class FX {
  constructor(scene, world) {
    this.scene = scene; this.getWorld = world;
    // Glow particles (additive) and solid particles (normal blending).
    this.glow = this.makePoints(0.3, THREE.AdditiveBlending); this.glow.pts.material.map = fxTex('glow'); // soft round glows, not square dots
    this.soft = this.makeSoft(); this.sigils = []; this.words = []; this.planeGeo = new THREE.PlaneGeometry(1, 1); this.planeGeo.userData.shared = true;
    this.solid = this.makePoints(0.12, THREE.NormalBlending);
    this.webs = []; this.anims = []; this.shapes = []; this.rings = []; this.bolts = []; this.beams = []; this.projectiles = []; this.timers = [];
    this.flash = 0;
    this.ringGeo = new THREE.PlaneGeometry(2.1, 2.1).rotateX(-Math.PI / 2); // shockwaves use the Blender ring sprite
    this.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    this.sphereGeo = new THREE.IcosahedronGeometry(1, 2);
    // Vapour cone: open cone whose tip points along +Z (direction of travel).
    this.coneGeo = new THREE.ConeGeometry(1, 1, 20, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    this.discGeo = new THREE.RingGeometry(0.2, 1, 40);
    this.ringGeo2 = new THREE.RingGeometry(0.72, 1, 48); // thin shock-front ring
    for (const g of [this.beamGeo, this.sphereGeo, this.coneGeo, this.discGeo, this.ringGeo2]) g.userData.shared = true;
  }
  // Generic animated mesh: grows from s0 to s1 (per axis) and fades over dur.
  shape(geo, color, pos, opt = {}) {
    if (this.shapes.length >= 160) { const o = this.shapes.shift(); this.scene.remove(o.m); o.m.material.dispose(); } // cap: drop the oldest
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, opacity: opt.op ?? 0.6, blending: opt.normal ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.copy(pos); if (opt.look) m.lookAt(opt.look); if (opt.quat) m.quaternion.copy(opt.quat);
    m.renderOrder = 4; m.frustumCulled = false; this.scene.add(m);
    this.shapes.push({ m, t: 0, dur: opt.dur ?? 0.5, s0: opt.s0 || [0.2, 0.2, 0.2], s1: opt.s1 || [3, 3, 3], op: opt.op ?? 0.6, ease: opt.ease ?? 2 });
    return m;
  }
  // Expanding shockwave bubble.
  shell(x, y, z, color, maxR = 6, dur = 0.5, op = 0.35) { return this.shape(this.sphereGeo, color, new THREE.Vector3(x, y, z), { s0: [0.3, 0.3, 0.3], s1: [maxR, maxR, maxR], dur, op }); }
  // Sonic boom: a white vapour cone around the flier plus a shock disc facing the direction of travel.
  // Sonic boom: a bright snap at the flier, a condensation cone that hangs in the air behind them,
  // three shock rings rolling out one after another, speed streaks, and dust kicked off the ground below.
  sonicBoom(pos, dir, color = [1, 1, 1]) {
    dir = dir.clone().normalize(); const V = THREE.Vector3;
    const up = Math.abs(dir.y) > 0.9 ? new V(1, 0, 0) : new V(0, 1, 0), u = new V().crossVectors(dir, up).normalize(), v = new V().crossVectors(dir, u);
    const look = pos.clone().add(dir), at = k => pos.clone().addScaledVector(dir, k);
    // Snap: white-hot core and a quick flash.
    this.shape(this.sphereGeo, [1, 1, 1], pos, { s0: [0.4, 0.4, 0.4], s1: [2.2, 2.2, 2.2], dur: 0.18, op: 0.9 });
    this.flash = Math.max(this.flash, 0.55);
    // Vapour cone: a pale shell wrapped around the flier that stretches back and lingers.
    this.shape(this.coneGeo, [0.92, 0.96, 1], pos, { look, s0: [1.1, 1.1, 1.6], s1: [3, 3, 6.5], dur: 1.0, op: 0.32, normal: true, ease: 3 });
    this.shape(this.coneGeo, color, at(0.5), { look: look.clone().addScaledVector(dir, 0.5), s0: [0.7, 0.7, 1], s1: [2.6, 2.6, 4.2], dur: 0.5, op: 0.45 });
    for (let i = 0; i < 70; i++) {
      const a = Math.random() * Math.PI * 2, back = Math.random() * 3.5, r = 0.9 + back * 0.55 + Math.random() * 0.3;
      const o = u.clone().multiplyScalar(Math.cos(a) * r).add(v.clone().multiplyScalar(Math.sin(a) * r)).addScaledVector(dir, -back);
      this.emit({ x: pos.x + o.x, y: pos.y + o.y, z: pos.z + o.z, vx: o.x * 0.8 - dir.x * 2, vy: o.y * 0.8 - dir.y * 2 + 0.2, vz: o.z * 0.8 - dir.z * 2, life: 0.9 + Math.random() * 0.7, color: Math.random() < 0.5 ? [0.97, 0.98, 1] : [0.85, 0.9, 0.97], grav: -0.1, drag: 2.5, glow: false });
    }
    // Shock rings, staggered so the boom visibly rolls outward.
    for (let i = 0; i < 3; i++) this.after(i * 0.07, () => {
      this.shape(this.ringGeo2, i ? [0.8, 0.9, 1] : [1, 1, 1], at(-0.5 - i * 1.4), { look: at(-2.5 - i * 1.4), s0: [1 + i * 0.5, 1 + i * 0.5, 1 + i * 0.5], s1: [6 + i * 3, 6 + i * 3, 6 + i * 3], dur: 0.45 + i * 0.15, op: 0.5 - i * 0.12, ease: 3 });
    });
    this.shell(pos.x, pos.y, pos.z, [1, 1, 1], 6, 0.35, 0.14);
    // Speed streaks peeling back off the shock front.
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2 + Math.random() * 0.3, r = 1.2 + Math.random() * 0.8;
      const s0 = pos.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r);
      const s1 = s0.clone().addScaledVector(dir, -(6 + Math.random() * 6)).addScaledVector(u, Math.cos(a) * 2.5).addScaledVector(v, Math.sin(a) * 2.5);
      this.beam(s0, s1, [0.9, 0.95, 1], 0.02 + Math.random() * 0.02, 0.15 + Math.random() * 0.15, false);
    }
    // Fast spray thrown off the cone.
    for (let i = 0; i < 30; i++) { const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 2; const o = u.clone().multiplyScalar(Math.cos(a) * r).add(v.clone().multiplyScalar(Math.sin(a) * r)); this.emit({ x: pos.x + o.x, y: pos.y + o.y, z: pos.z + o.z, vx: o.x * 7 - dir.x * 12, vy: o.y * 7 - dir.y * 12, vz: o.z * 7 - dir.z * 12, life: 0.5, color: [0.95, 0.97, 1], grav: 0, drag: 3, glow: true }); }
    // The pressure wave hits the ground below: a dust ring.
    const w = this.getWorld && this.getWorld();
    if (w) for (let k = 1; k <= 14; k++) {
      const gy = Math.floor(pos.y - k), id = w.getBlock(Math.floor(pos.x), gy, Math.floor(pos.z));
      if (!id) continue;
      const gx = pos.x, gz = pos.z, y0 = gy + 1.05, s = 1 - k / 16;
      this.after(k * 0.025, () => {
        this.ring(gx, y0, gz, [0.85, 0.8, 0.7], 6 + 6 * s, 0.7);
        for (let i = 0; i < 40 * s + 10; i++) { const a = Math.random() * Math.PI * 2, sp = 6 + Math.random() * 6; this.emit({ x: gx + Math.cos(a), y: y0, z: gz + Math.sin(a), vx: Math.cos(a) * sp, vy: 1 + Math.random() * 2, vz: Math.sin(a) * sp, life: 1 + Math.random() * 0.6, color: Math.random() < 0.5 ? [0.62, 0.56, 0.47] : [0.75, 0.7, 0.62], grav: 1.5, drag: 2, glow: false }); }
      });
      break;
    }
  }
  // ---------- Blender-made effects (models/fx_blender.py renders textures/fx/*.png) ----------
  // Soft smoke: big textured puffs that swell and fade (sulphur clouds, smoke bombs, dust, steam).
  makeSoft() {
    const N = 260, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    geo.setAttribute('rgba', new THREE.BufferAttribute(new Float32Array(N * 4), 4));
    geo.setAttribute('psize', new THREE.BufferAttribute(new Float32Array(N), 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: fxTex('smoke') }, scale: { value: 500 } }, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec4 rgba; attribute float psize; uniform float scale; varying vec4 vC; void main(){ vC = rgba; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = psize * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec4 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC.rgb * (0.75 + 0.25 * t.r), vC.a * t.a); }',
    });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 3; this.scene.add(pts);
    return { pts, geo, list: [], N };
  }
  // p: {x,y,z,vx,vy,vz,life,color,grav,drag,size,grow,alpha}
  puff(p) { const s = this.soft; p.max = p.life; p.size = p.size || 0.8; p.grow = p.grow ?? 1.6; p.alpha = p.alpha ?? 0.75; if (s.list.length >= s.N) s.list.shift(); s.list.push(p); }
  puffs(x, y, z, cols, n, speed = 1.5, opt = {}) {
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, sp = speed * (0.3 + Math.random() * 0.7), r = Math.sqrt(1 - u * u);
      this.puff({ x: x + (Math.random() - 0.5) * (opt.spread || 0.3), y: y + (Math.random() - 0.5) * (opt.spread || 0.3), z: z + (Math.random() - 0.5) * (opt.spread || 0.3), vx: Math.cos(a) * r * sp, vy: u * sp * 0.6 + (opt.up || 0.4), vz: Math.sin(a) * r * sp, life: (opt.life || 1.4) * (0.7 + Math.random() * 0.6), color: Array.isArray(cols[0]) ? cols[i % cols.length] : cols, grav: opt.grav ?? -0.3, drag: opt.drag ?? 2, size: (opt.size || 0.9) * (0.7 + Math.random() * 0.6), grow: opt.grow ?? 1.8, alpha: opt.alpha ?? 0.8 }); }
  }
  // A glowing sigil (rune circle, snowflake, hex lattice...) that blooms open, turns and fades.
  // opt: { n: facing normal (default up), spin: radians/s, dur, op, grow }
  sigil(x, y, z, name, color, size = 2, opt = {}) {
    if (this.sigils.length >= 40) { const o = this.sigils.shift(); this.scene.remove(o.m); o.m.material.dispose(); }
    const m = new THREE.Mesh(this.planeGeo, new THREE.MeshBasicMaterial({ map: fxTex(name), color: new THREE.Color(...color), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, opacity: 0 }));
    m.position.set(x, y, z); const n = opt.n ? new THREE.Vector3(...opt.n).normalize() : new THREE.Vector3(0, 1, 0);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); m.renderOrder = 5; m.frustumCulled = false; this.scene.add(m);
    this.sigils.push({ m, t: 0, dur: opt.dur || 0.8, size, spin: opt.spin ?? 1.5, op: opt.op ?? 1, grow: opt.grow ?? 1.15, rot: 0 });
    return m;
  }
  // A sword or claw slash: a crescent of light swept through the air. fwd = which way it cuts, axis = the
  // direction the blade travels across (right for a sideways cut, up for an uppercut).
  slash(pos, fwd, axis, color, size = 2.2, dur = 0.22) {
    const X = fwd.clone().normalize(), Y = axis.clone().addScaledVector(X, -axis.dot(X)).normalize(), Z = new THREE.Vector3().crossVectors(X, Y);
    const m = new THREE.Mesh(this.planeGeo, new THREE.MeshBasicMaterial({ map: fxTex('slash'), color: new THREE.Color(...color), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.matrixAutoUpdate = true; m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); m.position.copy(pos); m.renderOrder = 5; m.frustumCulled = false; this.scene.add(m);
    this.sigils.push({ m, t: 0, dur, size, spin: 0, op: 1, grow: 1.1, rot: 0, slash: Z, q0: m.quaternion.clone() });
  }
  // A comic-book sound effect (THWIP! SNIKT! BAMF!) that punches out at the impact and floats up.
  word(x, y, z, text, color = [1, 0.9, 0.2], size = 1.4) {
    // Kept small, brief and out of the way: at most one every half second (big titles always show), never
    // over the middle of the screen where you aim.
    const now = performance.now(); if (size < 1.8 && now - (this.wordAt || 0) < 500) return; this.wordAt = now;
    size *= 0.45;
    const cam = this.viewCam;
    if (cam) { const n = new THREE.Vector3(x, y, z).project(cam); if (n.z < 1 && Math.abs(n.x) < 0.3 && Math.abs(n.y) < 0.3) { n.x = (n.x < 0 ? -1 : 1) * 0.36; n.y = Math.max(n.y, 0.12); n.unproject(cam); x = n.x; y = n.y; z = n.z; } }
    if (this.words.length >= 12) { const o = this.words.shift(); this.scene.remove(o.s); o.s.material.map.dispose(); o.s.material.dispose(); }
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 192; const g = cv.getContext('2d');
    g.font = 'italic 900 118px Impact, "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.translate(256, 96); g.rotate(-0.08);
    const c = `rgb(${color.map(v => Math.round(v * 255)).join(',')})`;
    g.lineJoin = 'round'; g.lineWidth = 26; g.strokeStyle = '#111'; g.strokeText(text, 0, 0);
    g.lineWidth = 10; g.strokeStyle = '#fff'; g.strokeText(text, 0, 0); g.fillStyle = c; g.fillText(text, 0, 0);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })); s.position.set(x, y, z); s.renderOrder = 9; this.scene.add(s);
    this.words.push({ s, t: 0, dur: 0.55, size });
  }
  updateFxSprites(dt, camera) {
    // soft smoke
    const S = this.soft, pos = S.geo.attributes.position.array, col = S.geo.attributes.rgba.array, sz = S.geo.attributes.psize.array; let n = 0, live = 0;
    if (camera) S.pts.material.uniforms.scale.value = window.innerHeight / (2 * Math.tan((camera.fov || 70) * Math.PI / 360));
    for (let i = 0; i < S.list.length; i++) { const p = S.list[i]; p.life -= dt; if (p.life <= 0) continue; S.list[live++] = p;
      const dr = Math.max(0, 1 - p.drag * dt); p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr - p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; }
    S.list.length = live;
    for (const p of S.list) { const k = 1 - p.life / p.max; pos[n * 3] = p.x; pos[n * 3 + 1] = p.y; pos[n * 3 + 2] = p.z;
      col[n * 4] = p.color[0]; col[n * 4 + 1] = p.color[1]; col[n * 4 + 2] = p.color[2]; col[n * 4 + 3] = p.alpha * Math.min(1, k * 8) * (1 - k) * (1 - k * 0.3); sz[n] = p.size * (1 + (p.grow - 1) * k); n++; }
    S.geo.setDrawRange(0, n); S.geo.attributes.position.needsUpdate = S.geo.attributes.rgba.needsUpdate = S.geo.attributes.psize.needsUpdate = true;
    // sigils and slashes
    for (let i = this.sigils.length - 1; i >= 0; i--) { const g = this.sigils[i]; g.t += dt; const k = g.t / g.dur;
      if (k >= 1) { this.scene.remove(g.m); g.m.material.dispose(); this.sigils.splice(i, 1); continue; }
      const open = 1 - Math.pow(1 - Math.min(1, k * 4), 3), s = g.size * (0.35 + 0.65 * open) * (1 + (g.grow - 1) * k);
      if (g.slash) { g.m.scale.set(s, s, 1); g.m.quaternion.copy(g.q0).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.9 * (1 - open))); g.m.material.opacity = k < 0.35 ? 1 : 1 - (k - 0.35) / 0.65; }
      else { g.m.scale.set(s, s, 1); g.m.rotateZ(g.spin * dt); g.m.material.opacity = g.op * Math.min(1, k * 6) * (k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4); }
    }
    // comic words: punch in big, settle, float up and fade
    for (let i = this.words.length - 1; i >= 0; i--) { const w = this.words[i]; w.t += dt; const k = w.t / w.dur;
      if (k >= 1) { this.scene.remove(w.s); w.s.material.map.dispose(); w.s.material.dispose(); this.words.splice(i, 1); continue; }
      const pop = k < 0.12 ? 0.5 + 0.6 * (k / 0.12) : 1.1 - 0.1 * Math.min(1, (k - 0.12) / 0.15); w.s.scale.set(w.size * 2.6 * pop, w.size * pop, 1);
      w.s.position.y += dt * 0.5; w.s.material.opacity = k < 0.6 ? 0.9 : 0.9 * (1 - (k - 0.6) / 0.4); }
  }
  makePoints(size, blending) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAXP * 3), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAXP * 3), 3));
    const mat = new THREE.PointsMaterial({ size, vertexColors: true, blending, transparent: blending !== THREE.NormalBlending, depthWrite: blending === THREE.NormalBlending });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; pts.renderOrder = 2;
    this.scene.add(pts);
    return { pts, geo, list: [] };
  }

  // p: {x,y,z,vx,vy,vz,life,color:[r,g,b],grav,drag,glow,fade}
  emit(p) {
    const sys = p.glow ? this.glow : this.solid;
    p.max = p.life;
    // Full: overwrite one slot in turn (no shifting a 700-long array for every new particle in a big blast).
    if (sys.list.length >= MAXP) { sys.cur = ((sys.cur || 0) + 1) % MAXP; sys.list[sys.cur] = p; return; }
    sys.list.push(p);
  }
  burst(x, y, z, color, n, speed = 3, opt = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = speed * (0.4 + Math.random() * 0.6), r = Math.sqrt(1 - u * u);
      const c = Array.isArray(color[0]) ? color[i % color.length] : color;
      this.emit({ x, y, z, vx: Math.cos(a) * r * s, vy: u * s + (opt.up || 0), vz: Math.sin(a) * r * s, life: (opt.life || 0.6) * (0.6 + Math.random() * 0.8), color: c, grav: opt.grav ?? 4, drag: opt.drag ?? 2, glow: opt.glow ?? true });
    }
  }

  ring(x, y, z, color, maxR = 4, dur = 0.5) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ map: fxTex('ring'), color: new THREE.Color(...color), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(x, y, z); this.scene.add(m);
    this.rings.push({ m, t: 0, dur, maxR });
  }

  // Jagged lightning between two points.
  bolt(a, b, color, dur = 0.25, jag = 0.6, branches = 2, width) {
    const pts = [];
    const seg = (p, q, depth, j) => {
      const n = Math.max(3, Math.floor(p.distanceTo(q) / 1.2));
      let prev = p.clone();
      for (let i = 1; i <= n; i++) {
        const t = i / n, cur = p.clone().lerp(q, t);
        if (i < n) cur.add(new THREE.Vector3((Math.random() - 0.5) * j, (Math.random() - 0.5) * j, (Math.random() - 0.5) * j));
        pts.push(prev.x, prev.y, prev.z, cur.x, cur.y, cur.z);
        if (depth > 0 && Math.random() < 0.18) {
          const end = cur.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4, -Math.random() * 3, (Math.random() - 0.5) * 4));
          seg(cur, end, depth - 1, j * 0.6);
        }
        prev = cur;
      }
    };
    seg(a, b, branches, jag);
    // Build each segment as two crossed glowing strips so bolts have real thickness from any angle.
    const w = width ?? Math.min(0.1, 0.04 + jag * 0.04);
    const P = new THREE.Vector3(), Q = new THREE.Vector3(), D = new THREE.Vector3(), U1 = new THREE.Vector3(), U2 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
    // Two layers: a hot, nearly white core and a wide soft halo in the power colour.
    const build = (ww) => {
      const pos = [], idx = [];
      for (let i = 0; i < pts.length; i += 6) {
        P.set(pts[i], pts[i + 1], pts[i + 2]); Q.set(pts[i + 3], pts[i + 4], pts[i + 5]);
        D.subVectors(Q, P).normalize();
        U1.crossVectors(D, Math.abs(D.y) > 0.9 ? X : UP).normalize().multiplyScalar(ww);
        U2.crossVectors(D, U1).normalize().multiplyScalar(ww);
        for (const U of [U1, U2]) {
          const b0 = pos.length / 3;
          pos.push(P.x - U.x, P.y - U.y, P.z - U.z, P.x + U.x, P.y + U.y, P.z + U.z, Q.x + U.x, Q.y + U.y, Q.z + U.z, Q.x - U.x, Q.y - U.y, Q.z - U.z);
          idx.push(b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3);
        }
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx);
      return geo;
    };
    for (let i = 0; i < pts.length; i += 12) if (this.glow.list.length < MAXP - 50) this.emit({ x: pts[i + 3], y: pts[i + 4], z: pts[i + 5], vx: 0, vy: 0, vz: 0, life: dur * 1.2, color, grav: 0, drag: 0, glow: true });
    const core = [color[0] * 0.45 + 0.55, color[1] * 0.45 + 0.55, color[2] * 0.45 + 0.55];
    const mk = (geo, col, op) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(...col), transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.frustumCulled = false; m.renderOrder = 3; m.userData.base = op;
      return m;
    };
    const m = mk(build(w * 0.55), core, 1);
    m.add(mk(build(w * 2.4), color, 0.45));
    this.scene.add(m);
    this.bolts.push({ m, t: 0, dur });
  }

  // Thick glowing beam (cylinder) from a to b for dur seconds.
  // Beam: a bright core inside a soft wide glow so it reads clearly at any distance, with a flare where it lands.
  beam(a, b, color, width = 0.12, dur = 0.08, flare = true) {
    const g = new THREE.Group(), L = a.distanceTo(b);
    const mk = (w, op, col) => { const m = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })); m.scale.set(w, w, L); m.userData.base = op; m.renderOrder = 5; g.add(m); return m; };
    const col = new THREE.Color(...color);
    mk(width, 0.85, col); mk(width * 2.8, 0.22, col);
    const fl = new THREE.Mesh(this.sphereGeo, new THREE.MeshBasicMaterial({ color: col.clone().lerp(new THREE.Color(1, 1, 1), 0.4), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    fl.position.z = L; fl.scale.setScalar(Math.min(0.9, width * 3.5 + 0.08)); fl.userData.base = 0.6; if (flare) g.add(fl); else fl.material.dispose();
    g.position.copy(a); g.lookAt(b); g.frustumCulled = false; g.traverse(o => { o.frustumCulled = false; });
    this.scene.add(g);
    this.beams.push({ m: g, t: 0, dur });
  }

  // proj: {pos, vel, grav, mesh, trail(fx,proj), onHit(hit,proj), life, owner}
  projectile(p) { if (p.mesh) { p.mesh.position.copy(p.pos); this.scene.add(p.mesh); } p.life = p.life ?? 4; this.projectiles.push(p); }

  // Per-frame animation callback; return false to stop.
  anim(fn) { this.anims.push(fn); }
  after(sec, fn) { this.timers.push({ t: sec, fn }); }

  // A web strand: three thin twisted threads from a to b, optionally shooting out over `shoot` seconds.
  web(a, b, o = {}) {
    const N = 16, g = new THREE.Group(), mat = new THREE.LineBasicMaterial({ color: o.color ?? 0xf4f4f4, transparent: true, opacity: 0.95, fog: true });
    const lines = [];
    for (let k = 0; k < 3; k++) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); const l = new THREE.Line(geo, mat); l.frustumCulled = false; g.add(l); lines.push(l); }
    // A thin camera-facing ribbon down the middle so the line still reads at a distance (1px lines vanish).
    const rg = new THREE.BufferGeometry(), idx = [];
    rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
    for (let i = 0; i < N - 1; i++) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    rg.setIndex(idx);
    const mat2 = new THREE.MeshBasicMaterial({ color: o.color ?? 0xf4f4f4, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false, fog: true });
    const rib = new THREE.Mesh(rg, mat2); rib.frustumCulled = false; g.add(rib);
    const w = { g, lines, mat, mat2, rib, a: a.clone(), b: b.clone(), t: 0, dur: o.dur ?? Infinity, sag: o.sag ?? 0, shoot: o.shoot ?? 0, seed: Math.random() * 10, N };
    w.set = (a2, b2, sag) => { w.a.copy(a2); w.b.copy(b2); if (sag !== undefined) w.sag = sag; };
    w.end = (fade = 0.3) => { w.dur = w.t + fade; w.fadeFrom = w.t; };
    this.scene.add(g); this.webs.push(w); this.layoutWeb(w);
    return w;
  }
  layoutWeb(w) {
    const d = new THREE.Vector3().subVectors(w.b, w.a), len = d.length() || 1;
    const k = w.shoot > 0 ? Math.min(1, w.t / w.shoot) : 1;
    const dn = d.clone().divideScalar(len), u = new THREE.Vector3(0, 1, 0).cross(dn); if (u.lengthSq() < 1e-4) u.set(1, 0, 0); u.normalize();
    const v = new THREE.Vector3().crossVectors(dn, u);
    for (let s = 0; s < 3; s++) {
      const arr = w.lines[s].geometry.attributes.position.array;
      for (let i = 0; i < w.N; i++) {
        const f = i / (w.N - 1) * k;
        const ang = f * len * 1.7 + s * 2.094 + w.seed, r = 0.03 + 0.025 * Math.sin(f * Math.PI);
        const sag = w.sag * 4 * f * (1 - f) * Math.min(6, len * 0.12);
        arr[i * 3] = w.a.x + d.x * f + (u.x * Math.cos(ang) + v.x * Math.sin(ang)) * r;
        arr[i * 3 + 1] = w.a.y + d.y * f + (u.y * Math.cos(ang) + v.y * Math.sin(ang)) * r - sag;
        arr[i * 3 + 2] = w.a.z + d.z * f + (u.z * Math.cos(ang) + v.z * Math.sin(ang)) * r;
      }
      w.lines[s].geometry.attributes.position.needsUpdate = true;
    }
    if (w.rib) { // ribbon along the centre line, turned to face the camera, thickest mid-span
      const arr = w.rib.geometry.attributes.position.array, cam = this.viewCam ? this.viewCam.position : null, c = _wc, sd = _ws, tg = _wt;
      for (let i = 0; i < w.N; i++) {
        const f = i / (w.N - 1) * k, sag = w.sag * 4 * f * (1 - f) * Math.min(6, len * 0.12);
        c.set(w.a.x + d.x * f, w.a.y + d.y * f - sag, w.a.z + d.z * f);
        tg.copy(dn); if (w.sag) tg.y -= w.sag * 4 * (1 - 2 * f) * Math.min(6, len * 0.12) / len;
        if (cam) sd.subVectors(cam, c).cross(tg); else sd.copy(u);
        if (sd.lengthSq() < 1e-8) sd.copy(u);
        const hw = 0.014 + 0.012 * Math.sin(f * Math.PI) + (cam ? Math.min(0.05, c.distanceTo(cam) * 0.0012) : 0);
        sd.normalize().multiplyScalar(hw);
        arr[i * 6] = c.x - sd.x; arr[i * 6 + 1] = c.y - sd.y; arr[i * 6 + 2] = c.z - sd.z;
        arr[i * 6 + 3] = c.x + sd.x; arr[i * 6 + 4] = c.y + sd.y; arr[i * 6 + 5] = c.z + sd.z;
      }
      w.rib.geometry.attributes.position.needsUpdate = true;
    }
  }
  // A web splat stuck on a surface: spokes plus sagging rings.
  webSplat(pos, normal, life = 5, size = 0.6) {
    const pts = [], S = 8, rings = [0.3, 0.55, 0.8, 1];
    const sp = []; for (let i = 0; i < S; i++) { const a = i / S * Math.PI * 2 + Math.random() * 0.3; sp.push([Math.cos(a), Math.sin(a), 0.85 + Math.random() * 0.3]); }
    for (const [x, y, l] of sp) pts.push(0, 0, 0, x * size * l, y * size * l, 0);
    for (const r of rings.slice(0, 3)) for (let i = 0; i < S; i++) {
      const a = sp[i], b = sp[(i + 1) % S], rr = r * size;
      const mx = (a[0] + b[0]) * 0.5 * 0.86, my = (a[1] + b[1]) * 0.5 * 0.86;
      pts.push(a[0] * rr, a[1] * rr, 0, mx * rr, my * rr, 0, mx * rr, my * rr, 0, b[0] * rr, b[1] * rr, 0);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const mat = new THREE.LineBasicMaterial({ color: 0xf4f4f4, transparent: true, opacity: 0.95 });
    const g = new THREE.LineSegments(geo, mat);
    const n = normal.clone().normalize();
    g.position.copy(pos).addScaledVector(n, 0.03); g.lookAt(pos.clone().add(n)); g.rotateZ(Math.random() * 6);
    this.scene.add(g);
    this.webs.push({ g, lines: [g], mat, t: 0, dur: life, fadeFrom: life - 0.8, static: true });
    return g;
  }
  update(dt) {
    this.updateFxSprites(dt, this.camera || { fov: 75 });
    for (let i = this.webs.length - 1; i >= 0; i--) {
      const w = this.webs[i]; w.t += dt;
      if (w.t >= w.dur) { this.scene.remove(w.g); for (const l of w.lines) l.geometry.dispose(); w.mat.dispose(); if (w.rib) { w.rib.geometry.dispose(); w.mat2.dispose(); } this.webs.splice(i, 1); continue; }
      const ff = w.fadeFrom ?? (w.dur - 0.25);
      w.mat.opacity = w.t > ff ? 0.95 * (1 - (w.t - ff) / Math.max(0.05, w.dur - ff)) : 0.95;
      if (w.mat2) w.mat2.opacity = w.mat.opacity;
      if (!w.static) this.layoutWeb(w);
    }
    const world = this.getWorld(), pdt = dt * (this.worldScale ?? 1); // particles hang in the world's time (a speedster's Flash Time slows them)
    for (const sys of [this.glow, this.solid]) {
      const pos = sys.geo.attributes.position.array, col = sys.geo.attributes.color.array;
      let n = 0;
      const L = sys.list;
      let live = 0; // dead particles are compacted out in one pass instead of spliced one by one
      for (let i = 0; i < L.length; i++) {
        const p = L[i]; p.life -= pdt;
        if (p.life <= 0) continue;
        L[live++] = p;
        const dr = Math.max(0, 1 - p.drag * pdt);
        p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr - p.grav * pdt;
        p.x += p.vx * pdt; p.y += p.vy * pdt; p.z += p.vz * pdt;
        if (!p.glow && world && world.isSolid(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))) { p.y = Math.floor(p.y) + 1.02; p.vy = 0; p.vx *= 0.4; p.vz *= 0.4; }
      }
      L.length = live;
      for (const p of L) {
        const f = p.glow ? Math.min(1, p.life / p.max * 1.5) : 1;
        pos[n * 3] = p.x; pos[n * 3 + 1] = p.y; pos[n * 3 + 2] = p.z;
        col[n * 3] = p.color[0] * f; col[n * 3 + 1] = p.color[1] * f; col[n * 3 + 2] = p.color[2] * f; n++;
      }
      sys.geo.setDrawRange(0, n);
      sys.geo.attributes.position.needsUpdate = sys.geo.attributes.color.needsUpdate = true;
    }
    for (let i = this.shapes.length - 1; i >= 0; i--) {
      const sh = this.shapes[i]; sh.t += dt; const k = sh.t / sh.dur;
      if (k >= 1) { this.scene.remove(sh.m); sh.m.material.dispose(); this.shapes.splice(i, 1); continue; }
      const e = 1 - Math.pow(1 - k, sh.ease);
      sh.m.scale.set(sh.s0[0] + (sh.s1[0] - sh.s0[0]) * e, sh.s0[1] + (sh.s1[1] - sh.s0[1]) * e, sh.s0[2] + (sh.s1[2] - sh.s0[2]) * e);
      sh.m.material.opacity = sh.op * (1 - k) * (1 - k);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.t += dt; const k = r.t / r.dur;
      if (k >= 1) { this.scene.remove(r.m); r.m.material.dispose(); this.rings.splice(i, 1); continue; }
      const s = 0.3 + (1 - (1 - k) * (1 - k)) * r.maxR; r.m.scale.set(s, 1, s); r.m.material.opacity = 1 - k;
    }
    for (const arr of [this.bolts, this.beams]) for (let i = arr.length - 1; i >= 0; i--) {
      const b = arr[i]; b.t += dt;
      if (b.t >= b.dur) {
        this.scene.remove(b.m);
        b.m.traverse(o => { if (o.isMesh) { o.material.dispose(); if (!o.geometry.userData.shared) o.geometry.dispose(); } });
        arr.splice(i, 1); continue;
      }
      const flick = (1 - b.t / b.dur) * (0.6 + Math.random() * 0.4);
      b.m.traverse(o => { if (o.isMesh) o.material.opacity = flick * (o.userData.base ?? 0.8); });
    }
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]; p.life -= dt;
      p.vel.y -= (p.grav || 0) * dt;
      const step = p.vel.length() * dt;
      const dir = p.vel.clone().normalize();
      const hit = world && world.raycast(p.pos, dir, step + 0.05);
      const mobHit = p.hitMob ? p.hitMob(p.pos, dir, step + 0.3) : null;
      if (hit || mobHit || p.life <= 0) {
        this.projectiles.splice(i, 1);
        if (p.mesh) { this.scene.remove(p.mesh); p.mesh.traverse(o => { if (o.isMesh || o.isPoints || o.isSprite) { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); if (o.material) o.material.dispose(); } }); }
        if (p.onHit) p.onHit(hit, p, mobHit);
        continue;
      }
      p.pos.addScaledVector(p.vel, dt);
      if (p.mesh) { p.mesh.position.copy(p.pos); p.mesh.rotation.x += dt * 8; p.mesh.rotation.y += dt * 5; }
      if (p.trail) p.trail(this, p, dt);
    }
    for (let i = this.anims.length - 1; i >= 0; i--) { let keep = false; try { keep = this.anims[i](dt) !== false; } catch (e) { console.error(e); } if (!keep) this.anims.splice(i, 1); }
    for (let i = this.timers.length - 1; i >= 0; i--) { const t = this.timers[i]; t.t -= dt; if (t.t <= 0) { this.timers.splice(i, 1); t.fn(); } }
    this.flash = Math.max(0, this.flash - dt * 3);
  }
}

// Ghost copies of a player model for speed after-images.
export class AfterImages {
  constructor(scene, n = 7) {
    this.scene = scene; this.pool = []; this.i = 0; this.n = n; this.timer = 0;
  }
  // life: seconds the copy lasts (speedsters pass a longer one); peak: its brightest opacity.
  spawn(model, color, life = 0.35, peak = 0.32) {
    let g = this.pool[this.i];
    if (!g || g.src !== model) {
      if (g) { this.scene.remove(g.root); g.mat.dispose(); }
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
      const root = model.root.clone(true);
      root.traverse(o => { if (o.isMesh) o.material = mat; if (o.isSprite) o.visible = false; });
      g = this.pool[this.i] = { root, mat, src: model, life: 0 };
      this.scene.add(root);
    }
    g.mat.color.setRGB(...color);
    // Copy the live pose.
    const a = [], b = [];
    model.root.traverse(o => a.push(o)); g.root.traverse(o => b.push(o));
    for (let k = 0; k < a.length && k < b.length; k++) { b[k].position.copy(a[k].position); b[k].rotation.copy(a[k].rotation); b[k].scale.copy(a[k].scale); }
    g.root.visible = true; g.life = g.max = life; g.peak = peak;
    this.i = (this.i + 1) % this.n;
  }
  update(dt, camera) {
    for (const g of this.pool) {
      if (!g || !g.root.visible) continue;
      g.life -= dt;
      // Fade in briefly (so the newest copy doesn't cover the runner), then fade out.
      // Copies right in front of the camera fade away so they never smear the view.
      if (g.life <= 0) { g.root.visible = false; continue; }
      let near = 1;
      if (camera) near = Math.min(1, Math.max(0, (g.root.position.distanceTo(camera.position) - 1.5) / 2.5));
      const m = g.max || 0.35, f = g.life / m; // fade in over 0.06 s, then out on a smooth ease (no hard tail)
      g.mat.opacity = Math.min(1, (m - g.life) / 0.06) * f * f * (3 - 2 * f) * (g.peak ?? 0.32) * near;
    }
  }
  disposeFor(model) {
    this.pool.forEach((g, k) => { if (g && g.src === model) { this.scene.remove(g.root); g.mat.dispose(); this.pool[k] = null; } });
  }
}

// ---------- Held beams ----------
// Beams that stay on while a power is held (heat vision, unibeam, freeze/lantern/water beams) are one mesh
// updated every frame instead of a new beam per tick, so they don't flicker and allocate nothing per frame.
// The beam tapers to a point where it starts: fired from your eyes or chest in first person it reads as a
// thin line running into the crosshair rather than a wall of colour, and a breath tapers into a cone.
// Energy pulses run along it, it glows where it starts and where it lands, and it fades in and out.
let beamTex = null, glowTex = null;
function textures() {
  if (beamTex) return;
  // Bright and dim bands along the beam; scrolled to make energy run toward the target.
  const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d');
  for (let y = 0; y < 64; y++) { const v = 0.62 + 0.38 * (0.5 + 0.5 * Math.sin(y / 64 * Math.PI * 6)) * (0.7 + 0.3 * Math.sin(y / 64 * Math.PI * 14 + 1)); g.fillStyle = `rgb(${v * 255 | 0},${v * 255 | 0},${v * 255 | 0})`; g.fillRect(0, y, 4, 1); }
  beamTex = new THREE.CanvasTexture(c); beamTex.wrapS = beamTex.wrapT = THREE.RepeatWrapping;
  const s = document.createElement('canvas'); s.width = s.height = 64; const q = s.getContext('2d');
  const grd = q.createRadialGradient(32, 32, 0, 32, 32, 32); grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.25, 'rgba(255,255,255,0.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  q.fillStyle = grd; q.fillRect(0, 0, 64, 64); glowTex = new THREE.CanvasTexture(s);
}
const RINGS = 6, SEG = 10;
export class HeldBeam {
  constructor(scene) {
    textures();
    this.scene = scene; this.on = false; this.k = 0; this.t = 0;
    const n = RINGS * (SEG + 1);
    this.pos = new Float32Array(n * 3); const uv = new Float32Array(n * 2), idx = [];
    for (let i = 0; i < RINGS; i++) for (let j = 0; j <= SEG; j++) { uv[(i * (SEG + 1) + j) * 2] = j / SEG; if (i < RINGS - 1 && j < SEG) { const a = i * (SEG + 1) + j, b = a + SEG + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } }
    this.uv = uv;
    const geo = this.geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx);
    const mat = op => new THREE.MeshBasicMaterial({ map: beamTex, color: 0xffffff, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.g = new THREE.Group(); this.g.visible = false; this.g.renderOrder = 4;
    this.core = new THREE.Mesh(geo, mat(1)); this.halo = new THREE.Mesh(geo, mat(0.3)); this.halo2 = new THREE.Mesh(geo, mat(0.12));
    this.halo.scale.set(2.6, 2.6, 1); this.halo2.scale.set(6, 6, 1);
    const sp = op => new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.hitGlow = sp(0.9); this.srcGlow = sp(0.8);
    for (const o of [this.core, this.halo, this.halo2]) { o.frustumCulled = false; o.renderOrder = 4; this.g.add(o); }
    this.hitGlow.renderOrder = this.srcGlow.renderOrder = 5;
    this.g.add(this.hitGlow, this.srcGlow);
    this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.t1 = new THREE.Vector3(); this.t2 = new THREE.Vector3(); this.col = new THREE.Color(); this.white = new THREE.Color(1, 1, 1);
    scene.add(this.g);
  }
  // o: { fp: seen from your own eyes, cam: camera position (third person), halo: outer glow width (x radius),
  //      w: end radius, r0: start radius, taper: metres until full width, color: [r,g,b], soft: 0..1 (breath), src: start glow size, hit: end glow size }
  set(a, b, o) {
    this.a.copy(a); this.b.copy(b); this.o = o; this.on = true;
  }
  off() { this.on = false; }
  dispose() {
    this.scene.remove(this.g); this.geo.dispose();
    for (const o of [this.core, this.halo, this.halo2, this.hitGlow, this.srcGlow]) o.material.dispose();
  }
  update(dt) {
    this.t += dt;
    this.k = Math.max(0, Math.min(1, this.k + (this.on ? dt / 0.07 : -dt / 0.14)));
    this.on = false; // must be set again every frame to stay on
    if (this.k <= 0 || !this.o) { this.g.visible = false; return; }
    const o = this.o, L = Math.max(0.05, this.a.distanceTo(this.b)), g = this.g;
    g.visible = true; g.position.copy(this.a); g.lookAt(this.b);
    // Taper profile: start radius r0 grows to w over `taper` metres (eased), then holds; pulses slightly.
    const tl = Math.min(o.taper ?? 1, L * 0.95), w = o.w * (1 + 0.12 * Math.sin(this.t * 31) + 0.06 * Math.sin(this.t * 53)), r0 = o.r0 ?? w * 0.3;
    const P = this.pos;
    for (let i = 0; i < RINGS; i++) {
      const d = i < RINGS - 1 ? tl * Math.pow(i / (RINGS - 2), 1.6) : L, f = tl > 0 ? Math.min(1, d / tl) : 1;
      const r = r0 + (w - r0) * (1 - (1 - f) * (1 - f));
      for (let j = 0; j <= SEG; j++) {
        const an = j / SEG * Math.PI * 2, p = (i * (SEG + 1) + j) * 3;
        P[p] = Math.cos(an) * r; P[p + 1] = Math.sin(an) * r; P[p + 2] = d;
        this.uv[(i * (SEG + 1) + j) * 2 + 1] = d / 1.6;
      }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.uv.needsUpdate = true;
    beamTex.offset.y = -this.t * 4.5;
    // A third-person camera sitting in the beam's path (front view) would be inside the tube: fade it there.
    let k = this.k;
    if (o.cam && !o.fp) {
      const ab = this.t1.subVectors(this.b, this.a), q = Math.max(0, Math.min(1, this.t2.subVectors(o.cam, this.a).dot(ab) / Math.max(1e-6, ab.lengthSq())));
      const dist = this.t2.copy(this.a).addScaledVector(ab, q).distanceTo(o.cam);
      k *= Math.max(0, Math.min(1, (dist - 0.2) / 1.2));
    }
    const soft = o.soft || 0, flick = 0.88 + Math.random() * 0.12;
    this.col.setRGB(o.color[0], o.color[1], o.color[2]);
    this.core.material.color.copy(this.col).lerp(this.white, 0.65); this.core.material.opacity = k * flick * (1 - soft * 0.8);
    this.halo.material.color.copy(this.col); this.halo.material.opacity = k * 0.38 * flick * (1 - soft * 0.4);
    this.halo2.material.color.copy(this.col); this.halo2.material.opacity = k * 0.1 * (1 - soft); this.halo2.visible = soft < 0.5;
    // Soft beams (breath) are a faint cone: no hard outer shells, the particles carry the look.
    if (soft) { const hs2 = 1 + 0.6 * (1 - soft); this.halo.scale.set(hs2, hs2, 1); this.core.material.opacity *= 0.5; this.halo.material.opacity *= 0.35; } else this.halo.scale.set(2.6, 2.6, 1);
    this.hitGlow.position.set(0, 0, L); // In first person a close target would put a huge glow in your face: shrink it with distance.
    const near = o.fp ? Math.min(1, 0.25 + L / 7) : 1, hs = (o.hit ?? w * 9) * near * (0.85 + Math.random() * 0.3);
    const hw = (o.halo ?? 6) * (o.fp ? Math.min(1, 0.35 + L / 10) : 1); this.halo2.scale.set(hw, hw, 1); this.hitGlow.scale.set(hs, hs, 1);
    this.hitGlow.material.color.copy(this.col).lerp(this.white, 0.3); this.hitGlow.material.opacity = k * 0.9 * (1 - soft);
    const ss = o.src ?? 0; this.srcGlow.visible = ss > 0; this.srcGlow.position.set(0, 0, 0.02); this.srcGlow.scale.set(ss, ss, 1);
    this.srcGlow.material.color.copy(this.col).lerp(this.white, 0.4); this.srcGlow.material.opacity = k * 0.85;
  }
}
