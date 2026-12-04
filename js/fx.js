// Lightweight visual effects: glowing particles, shockwave rings, lightning, beams,
// projectiles and after-images. Everything is pooled and capped to stay GPU-cheap.
import * as THREE from '../vendor/three.module.min.js';

const MAXP = 700;

export class FX {
  constructor(scene, world) {
    this.scene = scene; this.getWorld = world;
    // Glow particles (additive) and solid particles (normal blending).
    this.glow = this.makePoints(0.17, THREE.AdditiveBlending);
    this.solid = this.makePoints(0.12, THREE.NormalBlending);
    this.webs = []; this.anims = []; this.shapes = []; this.rings = []; this.bolts = []; this.beams = []; this.projectiles = []; this.timers = [];
    this.flash = 0;
    this.ringGeo = new THREE.RingGeometry(0.85, 1, 28).rotateX(-Math.PI / 2);
    this.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    this.sphereGeo = new THREE.IcosahedronGeometry(1, 2);
    // Vapour cone: open cone whose tip points along +Z (direction of travel).
    this.coneGeo = new THREE.ConeGeometry(1, 1, 20, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    this.discGeo = new THREE.RingGeometry(0.2, 1, 40);
    for (const g of [this.beamGeo, this.sphereGeo, this.coneGeo, this.discGeo]) g.userData.shared = true;
  }
  // Generic animated mesh: grows from s0 to s1 (per axis) and fades over dur.
  shape(geo, color, pos, opt = {}) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, opacity: opt.op ?? 0.6, blending: opt.normal ? THREE.NormalBlending : THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.copy(pos); if (opt.look) m.lookAt(opt.look); if (opt.quat) m.quaternion.copy(opt.quat);
    m.renderOrder = 4; m.frustumCulled = false; this.scene.add(m);
    this.shapes.push({ m, t: 0, dur: opt.dur ?? 0.5, s0: opt.s0 || [0.2, 0.2, 0.2], s1: opt.s1 || [3, 3, 3], op: opt.op ?? 0.6, ease: opt.ease ?? 2 });
    return m;
  }
  // Expanding shockwave bubble.
  shell(x, y, z, color, maxR = 6, dur = 0.5, op = 0.35) { return this.shape(this.sphereGeo, color, new THREE.Vector3(x, y, z), { s0: [0.3, 0.3, 0.3], s1: [maxR, maxR, maxR], dur, op }); }
  // Sonic boom: a white vapour cone around the flier plus a shock disc facing the direction of travel.
  sonicBoom(pos, dir, color = [1, 1, 1]) {
    const look = pos.clone().add(dir);
    this.shape(this.coneGeo, [0.9, 0.95, 1], pos, { look, s0: [1.2, 1.2, 1.5], s1: [4.5, 4.5, 6], dur: 0.7, op: 0.55, normal: true });
    this.shape(this.coneGeo, color, pos.clone().addScaledVector(dir, 0.6), { look: look.clone().addScaledVector(dir, 0.6), s0: [0.8, 0.8, 1], s1: [3, 3, 4], dur: 0.45, op: 0.5 });
    this.shape(this.discGeo, [1, 1, 1], pos.clone().addScaledVector(dir, -0.5), { look: pos.clone().addScaledVector(dir, -2), s0: [1, 1, 1], s1: [14, 14, 14], dur: 0.6, op: 0.7 });
    this.shape(this.discGeo, [0.8, 0.9, 1], pos.clone().addScaledVector(dir, -3), { look: pos.clone().addScaledVector(dir, -5), s0: [2, 2, 2], s1: [22, 22, 22], dur: 0.9, op: 0.4 });
    this.shell(pos.x, pos.y, pos.z, [1, 1, 1], 9, 0.45, 0.25);
    for (let i = 0; i < 40; i++) { const a = Math.random() * Math.PI * 2, r = 1 + Math.random() * 2.5; const up = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0); const u = new THREE.Vector3().crossVectors(dir, up).normalize(), v = new THREE.Vector3().crossVectors(dir, u); const o = u.multiplyScalar(Math.cos(a) * r).add(v.multiplyScalar(Math.sin(a) * r)); this.emit({ x: pos.x + o.x, y: pos.y + o.y, z: pos.z + o.z, vx: o.x * 6 - dir.x * 10, vy: o.y * 6 - dir.y * 10, vz: o.z * 6 - dir.z * 10, life: 0.6, color: [0.95, 0.97, 1], grav: 0, drag: 3, glow: false }); }
    this.flash = Math.max(this.flash, 0.5);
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
    if (sys.list.length >= MAXP) sys.list.shift();
    p.max = p.life; sys.list.push(p);
  }
  burst(x, y, z, color, n, speed = 3, opt = {}) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = speed * (0.4 + Math.random() * 0.6), r = Math.sqrt(1 - u * u);
      const c = Array.isArray(color[0]) ? color[i % color.length] : color;
      this.emit({ x, y, z, vx: Math.cos(a) * r * s, vy: u * s + (opt.up || 0), vz: Math.sin(a) * r * s, life: (opt.life || 0.6) * (0.6 + Math.random() * 0.8), color: c, grav: opt.grav ?? 4, drag: opt.drag ?? 2, glow: opt.glow ?? true });
    }
  }

  ring(x, y, z, color, maxR = 4, dur = 0.5) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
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
  beam(a, b, color, width = 0.12, dur = 0.08) {
    const g = new THREE.Group(), L = a.distanceTo(b);
    const mk = (w, op, col) => { const m = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false })); m.scale.set(w, w, L); m.userData.base = op; m.renderOrder = 5; g.add(m); return m; };
    const col = new THREE.Color(...color);
    mk(width, 0.85, col); mk(width * 2.8, 0.22, col);
    const fl = new THREE.Mesh(this.sphereGeo, new THREE.MeshBasicMaterial({ color: col.clone().lerp(new THREE.Color(1, 1, 1), 0.4), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    fl.position.z = L; fl.scale.setScalar(Math.min(0.9, width * 3.5 + 0.08)); fl.userData.base = 0.6; g.add(fl);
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
    const w = { g, lines, mat, a: a.clone(), b: b.clone(), t: 0, dur: o.dur ?? Infinity, sag: o.sag ?? 0, shoot: o.shoot ?? 0, seed: Math.random() * 10, N };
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
    for (let i = this.webs.length - 1; i >= 0; i--) {
      const w = this.webs[i]; w.t += dt;
      if (w.t >= w.dur) { this.scene.remove(w.g); for (const l of w.lines) l.geometry.dispose(); w.mat.dispose(); this.webs.splice(i, 1); continue; }
      const ff = w.fadeFrom ?? (w.dur - 0.25);
      w.mat.opacity = w.t > ff ? 0.95 * (1 - (w.t - ff) / Math.max(0.05, w.dur - ff)) : 0.95;
      if (!w.static) this.layoutWeb(w);
    }
    const world = this.getWorld();
    for (const sys of [this.glow, this.solid]) {
      const pos = sys.geo.attributes.position.array, col = sys.geo.attributes.color.array;
      let n = 0;
      const L = sys.list;
      for (let i = L.length - 1; i >= 0; i--) {
        const p = L[i]; p.life -= dt;
        if (p.life <= 0) { L.splice(i, 1); continue; }
        const dr = Math.max(0, 1 - p.drag * dt);
        p.vx *= dr; p.vz *= dr; p.vy = p.vy * dr - p.grav * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (!p.glow && world && world.isSolid(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))) { p.y = Math.floor(p.y) + 1.02; p.vy = 0; p.vx *= 0.4; p.vz *= 0.4; }
      }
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
  spawn(model, color) {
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
    g.root.visible = true; g.life = 0.35;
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
      g.mat.opacity = Math.min(1, (0.35 - g.life) / 0.06) * (g.life / 0.35) * 0.32 * near;
    }
  }
  disposeFor(model) {
    this.pool.forEach((g, k) => { if (g && g.src === model) { this.scene.remove(g.root); g.mat.dispose(); this.pool[k] = null; } });
  }
}
