// Hard-light constructs for the Power Ring: glowing see-through shapes with bright edges that
// grow in with an overshoot, do their thing, then dissolve into sparks. Pure visuals: the caster's
// Powers code applies the damage on the same timeline, and every other player replays the same animation.
import * as THREE from '../vendor/three.module.min.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const BOX = new THREE.BoxGeometry(1, 1, 1);
const EDGE = new THREE.EdgesGeometry(BOX);
const BALL = new THREE.IcosahedronGeometry(1, 2);
const BALL_EDGE = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1, 1));
const clamp01 = x => Math.max(0, Math.min(1, x));
const easeOutBack = k => { const c = 1.9; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
const easeIn = k => k * k * k;
const smooth = k => k * k * (3 - 2 * k);

function mats(col) {
  const c = new THREE.Color(...col);
  return {
    fill: new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(0.7), transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    edge: new THREE.LineBasicMaterial({ color: c.clone().lerp(new THREE.Color(1, 1, 1), 0.35), transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false }),
    col,
  };
}
function block(parent, m, x, y, z, w, h, d) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.scale.set(w, h, d);
  const f = new THREE.Mesh(BOX, m.fill), e = new THREE.LineSegments(EDGE, m.edge);
  f.renderOrder = e.renderOrder = 5; g.add(f, e); parent.add(g); return g;
}

// ---- shape builders (local +Z is "forward") ----
function buildFist(m) {
  const g = new THREE.Group(), fist = new THREE.Group(); g.add(fist);
  block(fist, m, 0, 0, 0, 2.2, 1.9, 1.7);                       // fist body
  for (let i = 0; i < 4; i++) block(fist, m, -0.78 + i * 0.52, 0.42, 1.0, 0.46, 0.62, 0.5); // knuckles
  block(fist, m, 1.25, -0.25, 0.4, 0.5, 0.9, 1.0);              // thumb
  block(fist, m, 0, -0.35, -1.15, 1.6, 1.3, 0.7);              // wrist
  const arm = block(g, m, 0, -0.3, -2, 1.3, 1.1, 1);            // forearm, stretched back to the ring every frame
  return { g, parts: { fist, arm } };
}
function buildHammer(m) {
  const g = new THREE.Group(), pivot = new THREE.Group(); g.add(pivot);
  block(pivot, m, 0, 2.4, 0, 0.45, 4.8, 0.45);                  // handle (pivot at the bottom)
  block(pivot, m, 0, 0.1, 0, 0.7, 0.4, 0.7);                    // pommel
  block(pivot, m, 0, 5.0, 0, 3.4, 2.2, 2.2);                    // head
  block(pivot, m, 0, 5.0, 0, 3.7, 1.2, 1.2);                    // head band
  for (const s of [-1, 1]) block(pivot, m, s * 1.86, 5.0, 0, 0.12, 1.9, 1.9); // striking faces
  return { g, parts: { pivot } };
}
function buildSaw(m) {
  const g = new THREE.Group(), wheel = new THREE.Group(); g.add(wheel);
  block(wheel, m, 0, 0, 0, 0.5, 1.0, 1.0);
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, s = new THREE.Group(); s.rotation.x = a; wheel.add(s);
    block(s, m, 0, 1.1, 0, 0.22, 1.4, 0.55);                    // spoke / blade plate
    const t = block(s, m, 0, 1.95, 0.25, 0.22, 0.5, 0.5); t.rotation.x = 0.6; // tooth
  }
  block(g, m, 0, 0, 0, 1.3, 0.25, 0.25);                        // axle
  return { g, parts: { wheel } };
}
function buildSword(m) {
  const g = new THREE.Group(), arm = new THREE.Group(); g.add(arm);
  block(arm, m, 0, 0, 1.0, 0.35, 0.35, 1.6);                    // grip
  block(arm, m, 0, 0, 1.9, 2.2, 0.35, 0.3);                     // cross-guard
  block(arm, m, 0, 0, 5.0, 0.9, 0.18, 5.8);                     // blade
  const tip = block(arm, m, 0, 0, 8.1, 0.64, 0.17, 0.64); tip.rotation.y = Math.PI / 4;
  return { g, parts: { arm } };
}
function buildCage(m) {
  const g = new THREE.Group(), bars = [];
  const n = 10, r = 1.25, h = 3.2;
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; const b = new THREE.Group(); b.position.set(Math.cos(a) * r, 0, Math.sin(a) * r); g.add(b); block(b, m, 0, h / 2, 0, 0.16, h, 0.16); bars.push(b); }
  const lid = new THREE.Group(); g.add(lid);
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; const s = block(lid, m, Math.cos(a) * r * 0.95, 0, Math.sin(a) * r * 0.95, 0.16, 0.16, 0.85); s.rotation.y = -a; }
  block(lid, m, 0, 0.25, 0, 1.4, 0.18, 1.4);
  const base = new THREE.Group(); g.add(base);
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; const s = block(base, m, Math.cos(a) * r * 0.95, 0.05, Math.sin(a) * r * 0.95, 0.16, 0.16, 0.85); s.rotation.y = -a; }
  return { g, parts: { bars, lid, base, h } };
}
function buildDome(m) {
  const g = new THREE.Group();
  const shell = new THREE.Mesh(BALL, m.fill), lines = new THREE.LineSegments(BALL_EDGE, m.edge);
  shell.renderOrder = lines.renderOrder = 5; g.add(shell, lines);
  return { g, parts: { shell, lines } };
}
function buildSpring(m) {
  const g = new THREE.Group(), coil = new THREE.Group(); g.add(coil);
  for (let i = 0; i < 6; i++) { const ring = new THREE.Group(); ring.position.y = 0.3 + i * 0.4; coil.add(ring); for (let k = 0; k < 4; k++) { const s = block(ring, m, 0, 0, 0, 2.2, 0.16, 0.16); s.rotation.y = k * Math.PI / 4; } }
  const pad = block(g, m, 0, 2.7, 0, 2.6, 0.3, 2.6);
  block(g, m, 0, 0.05, 0, 2.8, 0.2, 2.8);
  return { g, parts: { coil, pad } };
}
const BUILD = { fist: buildFist, hammer: buildHammer, saw: buildSaw, sword: buildSword, cage: buildCage, dome: buildDome, spring: buildSpring };

// Timelines: build-in, act and fade, in seconds. The caster's damage uses the same `hit` times.
export const CONSTRUCT_TIMES = { fist: { hit: 0.42, end: 1.1 }, hammer: { hit: 0.62, end: 1.4 }, saw: { hit: 0.25, end: 1.7 }, sword: { hit: 0.42, end: 1.0 }, cage: { hit: 0.4, end: 5.6 }, dome: { hit: 0.25, end: 6.4 }, spring: { hit: 0.3, end: 1.2 } };

// Spawn one construct. o: start/anchor point, t: target point, yaw: facing (radians, 0 = +Z), col: [r,g,b].
export function spawnConstruct(fx, scene, kind, o, t, yaw, col) {
  const build = BUILD[kind]; if (!build) return;
  const m = mats(col), { g, parts } = build(m);
  g.rotation.y = yaw; scene.add(g);
  const T = CONSTRUCT_TIMES[kind], fwd = V(Math.sin(yaw), 0, Math.cos(yaw));
  let time = 0, hitDone = false;
  const sparks = (p, n, spread, speed = 2) => { for (let i = 0; i < n; i++) fx.emit({ x: p.x + (Math.random() - 0.5) * spread, y: p.y + (Math.random() - 0.5) * spread, z: p.z + (Math.random() - 0.5) * spread, vx: (Math.random() - 0.5) * speed, vy: (Math.random() - 0.2) * speed, vz: (Math.random() - 0.5) * speed, life: 0.5 + Math.random() * 0.4, color: col, grav: -0.5, drag: 2, glow: true }); };
  // Particles stream in from around the shape while it forms.
  const gather = (p, r, n) => { for (let i = 0; i < n; i++) { const d = V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(r); fx.emit({ x: p.x + d.x, y: p.y + d.y, z: p.z + d.z, vx: -d.x * 3.2, vy: -d.y * 3.2, vz: -d.z * 3.2, life: 0.3, color: col, grav: 0, drag: 0, glow: true }); } };
  const fade = k => { const a = 1 - smooth(clamp01(k)); m.fill.opacity = 0.32 * a; m.edge.opacity = a; };
  const flicker = () => { m.edge.opacity = Math.min(1, m.edge.opacity * (0.85 + Math.random() * 0.15)); };
  const dist = o.distanceTo(t);

  fx.anim(dt => {
    time += dt; const k = time;
    if (kind === 'fist') {
      // Forms at the ring, cocks back, then rockets out to the target, the forearm stretching behind it.
      const form = clamp01(k / 0.16), go = clamp01((k - 0.2) / (T.hit - 0.2));
      const back = k < 0.2 ? -0.8 * smooth(clamp01((k - 0.08) / 0.12)) : 0;
      const along = k < 0.2 ? back : -0.8 + (dist + 0.8 - 1.2) * easeIn(go);
      const pos = o.clone().addScaledVector(t.clone().sub(o).normalize(), Math.max(-0.8, along) + 1.2);
      g.position.copy(pos); g.lookAt(t);
      const s = easeOutBack(form) * (k > T.hit ? 1 + 0.15 * Math.sin(clamp01((k - T.hit) / 0.2) * Math.PI) : 1);
      parts.fist.scale.setScalar(s * (1 + go * 0.5));
      parts.fist.rotation.z = (1 - go) * 0.9 * Math.sin(k * 4);
      const L = Math.max(0.4, pos.distanceTo(o) - 1.2); parts.arm.scale.set(1.1 + go * 0.4, 0.95 + go * 0.3, L); parts.arm.position.z = -1.4 - L / 2;
      if (k < 0.18) gather(pos, 2, 6);
      if (go > 0 && go < 1) sparks(pos, 2, 1.2, 1);
      if (!hitDone && k >= T.hit) { hitDone = true; sparks(t, 40, 1.5, 9); fx.shell(t.x, t.y, t.z, col, 3.5, 0.35, 0.4); fx.ring(t.x, t.y, t.z, col, 4, 0.4); }
      if (k > 0.7) fade((k - 0.7) / (T.end - 0.7)); else flicker();
    } else if (kind === 'hammer') {
      // Rises behind the target leaning back, winds up, then crashes down head-first.
      g.position.copy(t).addScaledVector(fwd, -5.0); g.position.y = t.y + 1.0;
      const form = clamp01(k / 0.25), wind = clamp01((k - 0.15) / 0.25), swing = clamp01((k - 0.4) / (T.hit - 0.4));
      g.scale.setScalar(easeOutBack(form));
      let ang = -0.15 - 0.55 * smooth(wind) + (Math.PI / 2 + 0.7) * easeIn(swing);
      if (k > T.hit) ang = Math.PI / 2 - 0.12 * Math.sin(clamp01((k - T.hit) / 0.25) * Math.PI);
      parts.pivot.rotation.x = ang;
      if (k < 0.3) gather(V(g.position.x, g.position.y + 4, g.position.z), 3, 8);
      if (swing > 0 && swing < 1) { const h = g.position.clone().add(V(0, Math.cos(ang) * 5, 0)).addScaledVector(fwd, Math.sin(ang) * 5); sparks(h, 4, 1.8, 1); }
      if (!hitDone && k >= T.hit) { hitDone = true; sparks(t, 60, 2.5, 10); fx.ring(t.x, t.y - 0.3, t.z, col, 7, 0.55); fx.shell(t.x, t.y, t.z, col, 5, 0.4, 0.35); fx.flash = Math.max(fx.flash, 0.35); }
      if (k > 0.95) fade((k - 0.95) / (T.end - 0.95)); else flicker();
    } else if (kind === 'saw') {
      // Spins up at your feet, then tears forward along the ground.
      const form = clamp01(k / 0.2), run = clamp01((k - 0.2) / 1.2);
      g.position.copy(o).addScaledVector(fwd, 1.5 + run * 22); g.position.y = o.y + 1.9;
      g.scale.setScalar(easeOutBack(form) * 1.1);
      parts.wheel.rotation.x -= dt * (8 + form * 26);
      if (k < 0.2) gather(g.position, 2.5, 6);
      else { const p = g.position; for (let i = 0; i < 3; i++) fx.emit({ x: p.x + (Math.random() - 0.5) * 0.6, y: p.y - 1.8, z: p.z + (Math.random() - 0.5) * 0.6, vx: -fwd.x * 6 + (Math.random() - 0.5) * 3, vy: 3 + Math.random() * 3, vz: -fwd.z * 6 + (Math.random() - 0.5) * 3, life: 0.4, color: Math.random() < 0.5 ? col : [1, 1, 1], grav: 9, drag: 1, glow: true }); }
      if (k > 1.4) fade((k - 1.4) / (T.end - 1.4)); else flicker();
    } else if (kind === 'sword') {
      // A giant blade sweeps a wide arc in front of you.
      g.position.copy(o); g.position.y = o.y + 1.0;
      const form = clamp01(k / 0.14), sw = clamp01((k - 0.14) / 0.42);
      g.scale.setScalar(easeOutBack(form));
      const a = 1.6 - 3.2 * (1 - Math.pow(1 - sw, 3));
      parts.arm.rotation.y = a; parts.arm.rotation.z = 0.25 * Math.sin(sw * Math.PI);
      if (sw > 0 && sw < 1) { const tip = V(Math.sin(yaw + a), 0, Math.cos(yaw + a)); for (let i = 0; i < 3; i++) { const r = 3 + Math.random() * 5; fx.emit({ x: o.x + tip.x * r, y: o.y + 1 + (Math.random() - 0.5) * 0.4, z: o.z + tip.z * r, vx: 0, vy: 0.3, vz: 0, life: 0.35, color: col, grav: 0, drag: 0, glow: true }); } }
      if (k < 0.14) gather(V(o.x + fwd.x * 3, o.y + 1, o.z + fwd.z * 3), 3, 6);
      if (k > 0.6) fade((k - 0.6) / (T.end - 0.6)); else flicker();
    } else if (kind === 'cage') {
      // Bars shoot up out of the ground one after another, then the lid slams shut.
      g.position.copy(t);
      parts.bars.forEach((b, i) => { const kk = clamp01((k - i * 0.025) / 0.2); b.scale.set(1, easeOutBack(kk), 1); });
      const lid = clamp01((k - 0.25) / 0.15); parts.lid.position.y = parts.h + 2.5 * (1 - easeIn(lid)); parts.lid.scale.setScalar(lid > 0 ? 1 : 0.001);
      parts.base.scale.setScalar(easeOutBack(clamp01(k / 0.15)));
      g.rotation.y = yaw + Math.sin(k * 1.5) * 0.05;
      if (!hitDone && k >= T.hit) { hitDone = true; sparks(V(t.x, t.y + parts.h, t.z), 24, 1.5, 4); fx.ring(t.x, t.y + 0.1, t.z, col, 2.5, 0.35); }
      if (k > T.end - 0.6) fade((k - (T.end - 0.6)) / 0.6); else { flicker(); if (Math.random() < dt * 8) sparks(V(t.x, t.y + Math.random() * parts.h, t.z), 1, 2.4, 0.5); }
    } else if (kind === 'dome') {
      // A faceted shield bubble pops up around you and pulses.
      g.position.copy(o); g.position.y = o.y + 0.9;
      const r = 3 * easeOutBack(clamp01(k / 0.3)) * (1 + 0.03 * Math.sin(k * 6));
      g.scale.setScalar(Math.max(0.01, r)); parts.lines.rotation.y = k * 0.3; parts.shell.rotation.y = -k * 0.2;
      if (k < 0.3) gather(g.position, 4, 10);
      if (k > T.end - 0.6) fade((k - (T.end - 0.6)) / 0.6); else { m.fill.opacity = 0.12 + 0.05 * Math.sin(k * 6); flicker(); }
    } else if (kind === 'spring') {
      // A spring forms under your feet, compresses, and launches you.
      g.position.copy(o); g.position.y = o.y - 0.1;
      const form = clamp01(k / 0.18), comp = k < 0.3 ? smooth(clamp01((k - 0.1) / 0.2)) : 0, rel = clamp01((k - 0.3) / 0.15);
      g.scale.setScalar(easeOutBack(form));
      const sy = k < 0.3 ? 1 - 0.55 * comp : 0.45 + 0.85 * easeOutBack(rel); parts.coil.scale.y = sy; parts.pad.position.y = 2.7 * sy + 0.05;
      if (!hitDone && k >= T.hit) { hitDone = true; fx.ring(o.x, o.y + 0.2, o.z, col, 4, 0.4); sparks(V(o.x, o.y + 0.5, o.z), 26, 2, 6); }
      if (k > 0.6) fade((k - 0.6) / (T.end - 0.6)); else flicker();
    }
    if (time >= T.end) {
      // Dissolve: shed sparks from the shape's bounds, then free everything.
      const box = new THREE.Box3().setFromObject(g), c = box.getCenter(V(0, 0, 0)), s = box.getSize(V(0, 0, 0));
      for (let i = 0; i < 20; i++) fx.emit({ x: c.x + (Math.random() - 0.5) * s.x, y: c.y + (Math.random() - 0.5) * s.y, z: c.z + (Math.random() - 0.5) * s.z, vx: (Math.random() - 0.5) * 1.5, vy: 0.8 + Math.random(), vz: (Math.random() - 0.5) * 1.5, life: 0.7, color: col, grav: -0.5, drag: 1.5, glow: true });
      scene.remove(g); m.fill.dispose(); m.edge.dispose();
      return false;
    }
    return true;
  });
}
