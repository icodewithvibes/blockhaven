// Little living touches in the overworld at night: fireflies drifting over grassy ground, and the odd
// shooting star streaking across the sky. One draw call each, nothing at all during the day.
import * as THREE from '../vendor/three.module.min.js';
import { B } from './blocks.js';

const N = 64;
const GREEN = new Set([B.GRASS, B.LUSH_GRASS, B.SWAMP_GRASS, B.TALL_GRASS, B.FERN, B.LEAVES, B.FLOWER_RED, B.FLOWER_YELLOW, B.FLOWER_BLUE, B.FLOWER_WHITE]);

export class Ambient {
  constructor(scene, ctx) {
    this.ctx = ctx; this.t = 0;
    // ---- fireflies ----
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(N * 3); this.glow = new Float32Array(N);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aGlow', new THREE.BufferAttribute(this.glow, 1));
    this.fm = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 300 } },
      vertexShader: `attribute float aGlow; varying float vG; uniform float uScale;
        void main(){ vG = aGlow; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(uScale * (0.05 + 0.07 * aGlow) / -mv.z, 1.5, 22.0); }`,
      fragmentShader: `varying float vG;
        void main(){ vec2 q = gl_PointCoord - 0.5; float d = dot(q, q) * 4.0; float a = exp(-d * 5.0) + 0.6 * exp(-d * 40.0);
          if (vG < 0.01) discard;
          gl_FragColor = vec4(vec3(0.75, 1.0, 0.35) * a * vG * 1.6, 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    this.ff = new THREE.Points(g, this.fm); this.ff.frustumCulled = false; this.ff.visible = false; this.ff.renderOrder = 5;
    scene.add(this.ff);
    this.flies = Array.from({ length: N }, () => ({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, ph: Math.random() * 9, sp: 0.6 + Math.random() * 1.2, live: false }));
    // ---- shooting star: a short tapered streak ----
    const sg = new THREE.BufferGeometry();
    this.spos = new Float32Array(6); this.scol = new Float32Array([1, 1, 1, 0, 0, 0]);
    sg.setAttribute('position', new THREE.BufferAttribute(this.spos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(this.scol, 3));
    this.star = new THREE.Line(sg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.star.frustumCulled = false; this.star.visible = false;
    scene.add(this.star);
    this.nextStar = 6 + Math.random() * 10; this.shoot = null;
  }
  spawn(f, cam) {
    const world = this.ctx.world(); if (!world) return;
    const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 17;
    const x = Math.floor(cam.x + Math.cos(a) * r), z = Math.floor(cam.z + Math.sin(a) * r);
    // find the ground below a point a little above the camera
    for (let y = Math.floor(cam.y) + 6; y > cam.y - 14; y--) {
      const id = world.getBlock(x, y, z);
      if (!id) continue;
      if (!GREEN.has(id)) return;   // fireflies keep to grass, meadows and woods (not water, sand or stone)
      f.x = x + Math.random(); f.z = z + Math.random(); f.y = y + 1.4 + Math.random() * 2.2; f.base = f.y;
      f.live = true; f.age = 0; return;
    }
  }
  update(dt, camera, day, active) {
    this.t += dt;
    const night = active ? Math.max(0, Math.min(1, (0.32 - day) / 0.2)) : 0;
    this.ff.visible = night > 0.01;
    if (this.ff.visible) {
      const cam = camera.position;
      this.fm.uniforms.uScale.value = window.innerHeight * 0.9;
      let tries = 3;   // only a few new fireflies per frame, so spawning never costs much
      for (let i = 0; i < N; i++) {
        const f = this.flies[i];
        if (!f.live || Math.abs(f.x - cam.x) > 24 || Math.abs(f.z - cam.z) > 24 || Math.abs(f.y - cam.y) > 18) {
          f.live = false; if (tries-- > 0) this.spawn(f, cam);
          this.glow[i] = 0; this.pos[i * 3 + 1] = -999; continue;
        }
        f.age += dt;
        // lazy wandering loops with a gentle bob
        f.vx += (Math.random() - 0.5) * dt * 2.2; f.vz += (Math.random() - 0.5) * dt * 2.2;
        f.vx *= 1 - dt * 0.8; f.vz *= 1 - dt * 0.8;
        f.x += f.vx * dt * 0.8; f.z += f.vz * dt * 0.8;
        f.y = f.base + Math.sin(this.t * f.sp + f.ph) * 0.35;
        // slow pulsing blink; each one has its own rhythm
        const blink = Math.max(0, Math.sin(this.t * f.sp * 1.7 + f.ph * 3.1));
        this.glow[i] = Math.pow(blink, 3) * night * Math.min(1, f.age);
        this.pos[i * 3] = f.x; this.pos[i * 3 + 1] = f.y; this.pos[i * 3 + 2] = f.z;
      }
      this.ff.geometry.attributes.position.needsUpdate = true;
      this.ff.geometry.attributes.aGlow.needsUpdate = true;
    }
    // shooting stars
    const sky = active ? Math.max(0, Math.min(1, (0.25 - day) / 0.15)) : 0;
    if (!this.shoot && sky > 0.5) {
      this.nextStar -= dt;
      if (this.nextStar <= 0) {
        this.nextStar = 10 + Math.random() * 25;
        const a = Math.random() * Math.PI * 2, el = 0.35 + Math.random() * 0.5;
        const dir = new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el));
        const side = new THREE.Vector3(-Math.sin(a), -0.35 - Math.random() * 0.3, Math.cos(a)).normalize();
        if (Math.random() < 0.5) side.x *= -1, side.z *= -1;
        this.shoot = { t: 0, dur: 0.6 + Math.random() * 0.5, dir, side, len: 0.06 + Math.random() * 0.05 };
      }
    }
    if (this.shoot) {
      const s = this.shoot; s.t += dt;
      const k = s.t / s.dur;
      if (k >= 1 || sky < 0.3) { this.shoot = null; this.star.visible = false; }
      else {
        const R = 300, cam = camera.position;
        const head = s.dir.clone().addScaledVector(s.side, k * 0.35).normalize();
        const tail = s.dir.clone().addScaledVector(s.side, k * 0.35 - s.len).normalize();
        this.spos.set([cam.x + head.x * R, cam.y + head.y * R, cam.z + head.z * R, cam.x + tail.x * R, cam.y + tail.y * R, cam.z + tail.z * R]);
        const fade = Math.sin(k * Math.PI) * sky;
        this.scol[0] = this.scol[1] = fade; this.scol[2] = fade * 0.9;
        this.star.geometry.attributes.position.needsUpdate = true; this.star.geometry.attributes.color.needsUpdate = true;
        this.star.visible = true;
      }
    }
  }
}
