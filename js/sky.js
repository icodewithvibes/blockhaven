// Sky dome (gradient, sun glow, twinkling stars), drifting blocky clouds, and ambient life particles
// (falling leaves, fireflies, snow, desert dust, pollen). All cheap: one draw call each.
import * as THREE from '../vendor/three.module.min.js';

export class Sky {
  constructor(scene) {
    this.u = {
      uTop: { value: new THREE.Color(0.3, 0.5, 0.95) }, uHorizon: { value: new THREE.Color(0.7, 0.8, 1) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uDay: { value: 1 }, uTime: { value: 0 }, uSunCol: { value: new THREE.Color(1, 0.9, 0.7) },
    };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(320, 24, 14), new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
      fragmentShader: `
        uniform vec3 uTop, uHorizon, uSunDir, uSunCol; uniform float uDay, uTime; varying vec3 vDir;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
        void main(){
          vec3 d = normalize(vDir);
          float t = clamp(d.y * 1.6, 0.0, 1.0);
          vec3 col = mix(uHorizon, uTop, pow(t, 0.7));
          if (d.y < 0.0) col = mix(uHorizon, uHorizon * 0.75, clamp(-d.y * 3.0, 0.0, 1.0));
          float sd = max(dot(d, uSunDir), 0.0);
          col += uSunCol * (pow(sd, 8.0) * 0.35 + pow(sd, 64.0) * 0.6) * (0.3 + uDay);
          // Stars: hashed cells on the sphere, twinkling, fading in at night.
          vec3 c = floor(d * 140.0);
          float s = h(c);
          float star = step(0.9965, s) * (0.6 + 0.4 * sin(uTime * (2.0 + s * 9.0) + s * 40.0));
          col += vec3(star) * mix(vec3(1.0), vec3(0.75, 0.85, 1.2), s * 3.0 - 2.0) * (1.0 - uDay) * smoothstep(0.0, 0.25, d.y);
          // The moon opposite the sun, with a soft halo, and a faint milky band across the night sky.
          float nite = 1.0 - uDay, md = max(dot(d, -uSunDir), 0.0);
          col += vec3(0.78, 0.84, 1.0) * (smoothstep(0.99925, 0.9996, md) * 1.5 + pow(md, 60.0) * 0.22 + pow(md, 8.0) * 0.07) * nite;
          float band = exp(-pow(dot(d, normalize(vec3(0.35, 0.45, 0.82))) * 3.5, 2.0));
          float dust = h(floor(d * 70.0)) * 0.5 + h(floor(d * 23.0)) * 0.5;
          col += vec3(0.3, 0.33, 0.55) * band * (0.5 + 0.6 * dust) * 0.09 * nite * smoothstep(0.0, 0.3, d.y);
          gl_FragColor = vec4(col, 1.0);
        }`,
    }));
    this.dome.renderOrder = -3; this.dome.frustumCulled = false;
    scene.add(this.dome);

    // Blocky clouds: one big plane. The cloud pattern is baked into a small wrapping texture (one texel per 12-block
    // cloud cell) that the terrain also reads, so cloud shadows on the ground line up exactly with the clouds.
    const CN = 256, cd = new Uint8Array(CN * CN);
    const hh = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
    const nn = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      const a = hh(ix, iy), b = hh(ix + 1, iy), c = hh(ix, iy + 1), d = hh(ix + 1, iy + 1); return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy; };
    for (let y = 0; y < CN; y++) for (let x = 0; x < CN; x++) cd[y * CN + x] = Math.round((nn(x * 0.23, y * 0.23) * 0.65 + nn(x * 0.71, y * 0.71) * 0.35) * 255);
    this.cloudTex = new THREE.DataTexture(cd, CN, CN, THREE.RedFormat, THREE.UnsignedByteType);
    this.cloudTex.wrapS = this.cloudTex.wrapT = THREE.RepeatWrapping; this.cloudTex.magFilter = this.cloudTex.minFilter = THREE.NearestFilter; this.cloudTex.needsUpdate = true;
    // Same map, smoothly filtered, for soft-edged cloud shadows on the ground.
    this.cloudSoft = new THREE.DataTexture(cd, CN, CN, THREE.RedFormat, THREE.UnsignedByteType);
    this.cloudSoft.wrapS = this.cloudSoft.wrapT = THREE.RepeatWrapping; this.cloudSoft.magFilter = this.cloudSoft.minFilter = THREE.LinearFilter; this.cloudSoft.generateMipmaps = false; this.cloudSoft.needsUpdate = true;
    this.cu = { uTime: { value: 0 }, uDay: { value: 1 }, uCol: { value: new THREE.Color(1, 1, 1) }, uFog: { value: new THREE.Color() }, uCloudTex: { value: this.cloudTex } };
    this.clouds = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: this.cu, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `
        uniform float uTime, uDay; uniform vec3 uCol, uFog; uniform sampler2D uCloudTex; varying vec3 vW;
        void main(){
          vec2 p = floor((vW.xz + vec2(uTime * 1.6, uTime * 0.4)) / 12.0);
          float v = texture2D(uCloudTex, (p + 0.5) / 256.0).r;
          if (v < 0.56) discard;
          float edge = smoothstep(0.56, 0.62, v);
          float dist = length(vW.xz - cameraPosition.xz);
          float a = (0.55 + 0.25 * edge) * (1.0 - smoothstep(180.0, 340.0, dist));
          vec3 c = mix(uCol * 0.85, uCol, edge);
          gl_FragColor = vec4(mix(c, uFog, smoothstep(120.0, 330.0, dist) * 0.7), a);
        }`,
    }));
    this.clouds.renderOrder = -2; this.clouds.frustumCulled = false;
    scene.add(this.clouds);

    // Ambient particles.
    this.N = 160;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.N * 3); this.col = new Float32Array(this.N * 3); this.alpha = new Float32Array(this.N); this.size = new Float32Array(this.N);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, vertexColors: true,
      vertexShader: `attribute float aAlpha; attribute float aSize; varying vec3 vC; varying float vA;
        void main(){ vC = color; vA = aAlpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = aSize * 300.0 / max(1.0, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA; void main(){ vec2 q = gl_PointCoord - 0.5; if (max(abs(q.x), abs(q.y)) > 0.5) discard; gl_FragColor = vec4(vC, vA); }`,
    }));
    this.pts.frustumCulled = false;
    scene.add(this.pts);
    this.parts = [];
    for (let i = 0; i < this.N; i++) this.parts.push({ kind: null, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, ph: Math.random() * 10 });
    this.t = 0;
  }

  setVisible(v) { this.dome.visible = this.clouds.visible = this.pts.visible = v; }

  update(dt, camera, o) {
    this.t += dt;
    const u = this.u;
    u.uTop.value.copy(o.top); u.uHorizon.value.copy(o.horizon); u.uSunDir.value.copy(o.sunDir); u.uDay.value = o.day; u.uTime.value = this.t;
    u.uSunCol.value.copy(o.sunCol);
    this.dome.position.copy(camera.position);
    this.cu.uTime.value = this.t; this.cu.uDay.value = o.day;
    this.cu.uCol.value.setRGB(0.25 + 0.75 * o.day, 0.27 + 0.73 * o.day, 0.33 + 0.67 * o.day).lerp(o.sunCol, o.dusk * 0.5);
    this.cu.uFog.value.copy(o.horizon);
    this.clouds.position.set(camera.position.x, 112, camera.position.z);
    this.updateParticles(dt, camera, o);
  }

  // Which ambient particle suits this place and time?
  pick(o) {
    const night = o.day < 0.3, b = o.biome;
    if (o.underwater) return null;
    if (b === 'snowy') return 'snow';
    if (b === 'desert' || b === 'mesa') return night ? null : 'dust';
    if (night) return b === 'swamp' || b === 'forest' || b === 'plains' || b === 'birch' || b === 'jungle' || b === 'taiga' ? 'firefly' : null;
    if (b === 'forest' || b === 'birch' || b === 'jungle' || b === 'swamp' || b === 'taiga' || b === 'savanna') return 'leaf';
    return 'pollen';
  }

  spawn(p, kind, c, o) {
    const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 20;
    p.kind = kind; p.x = c.x + Math.cos(a) * r; p.z = c.z + Math.sin(a) * r;
    p.life = 4 + Math.random() * 6; p.ph = Math.random() * 10;
    const ground = o.groundAt ? o.groundAt(p.x, p.z) : c.y - 2;
    switch (kind) {
      case 'snow': p.y = c.y + 4 + Math.random() * 10; p.vx = 0.3; p.vy = -1.2 - Math.random() * 0.6; p.vz = 0.15; break;
      case 'leaf': p.y = Math.max(ground + 3, c.y + 1) + Math.random() * 7; p.vx = 0.6 * o.wind; p.vy = -0.6 - Math.random() * 0.3; p.vz = 0.2; break;
      case 'firefly': p.y = ground + 0.6 + Math.random() * 2.5; p.vx = p.vy = p.vz = 0; break;
      case 'dust': p.y = ground + 0.3 + Math.random() * 3; p.vx = 2.5 * o.wind; p.vy = 0.1; p.vz = 0.6; break;
      default: p.y = ground + 0.8 + Math.random() * 3.5; p.vx = 0.3; p.vy = 0.05; p.vz = 0.1;
    }
  }

  updateParticles(dt, camera, o) {
    const kind = this.pick(o), c = camera.position;
    const want = kind === 'snow' ? 160 : kind === 'firefly' ? 50 : kind === 'leaf' ? 45 : kind === 'dust' ? 80 : kind === 'pollen' ? 30 : 0;
    for (let i = 0; i < this.N; i++) {
      const p = this.parts[i];
      p.life -= dt;
      const far = Math.abs(p.x - c.x) > 26 || Math.abs(p.z - c.z) > 26;
      if (p.life <= 0 || far || p.y < -50) {
        if (i < want && kind) this.spawn(p, kind, c, o); else { p.kind = null; p.y = -999; }
      }
      if (!p.kind) { this.alpha[i] = 0; this.pos[i * 3 + 1] = -999; continue; }
      p.ph += dt;
      let r = 1, g = 1, b = 1, a = 1, s = 0.08;
      switch (p.kind) {
        case 'snow': p.x += (p.vx + Math.sin(p.ph * 1.3) * 0.4) * dt; p.y += p.vy * dt; p.z += (p.vz + Math.cos(p.ph) * 0.3) * dt; s = 0.07; a = 0.9; break;
        case 'leaf': {
          p.x += (p.vx + Math.sin(p.ph * 2.1) * 0.9) * dt; p.y += (p.vy + Math.sin(p.ph * 3.3) * 0.35) * dt; p.z += (p.vz + Math.cos(p.ph * 1.7) * 0.6) * dt;
          const autumn = (i % 4 === 0); r = autumn ? 0.85 : 0.32; g = autumn ? 0.45 : 0.6; b = autumn ? 0.12 : 0.18; s = 0.12; a = Math.min(1, p.life);
          r *= 0.5 + 0.5 * o.day; g *= 0.5 + 0.5 * o.day; b *= 0.5 + 0.5 * o.day;
          break;
        }
        case 'firefly': {
          p.x += Math.sin(p.ph * 0.7 + i) * 0.5 * dt; p.y += Math.sin(p.ph * 1.1 + i * 2) * 0.3 * dt; p.z += Math.cos(p.ph * 0.9 + i) * 0.5 * dt;
          const blink = Math.max(0, Math.sin(p.ph * 2.2 + i * 1.7)); r = 0.85; g = 1; b = 0.35; a = blink * blink * Math.min(1, p.life); s = 0.09;
          break;
        }
        case 'dust': p.x += p.vx * dt; p.y += Math.sin(p.ph * 2) * 0.2 * dt; p.z += p.vz * dt; r = 0.9; g = 0.72; b = 0.48; a = 0.45 * Math.min(1, p.life); s = 0.06; break;
        default: p.x += (p.vx + Math.sin(p.ph) * 0.2) * dt; p.y += Math.sin(p.ph * 1.4) * 0.1 * dt; p.z += p.vz * dt; r = 1; g = 0.95; b = 0.7; a = 0.6 * Math.min(1, p.life); s = 0.05;
      }
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b; this.alpha[i] = a; this.size[i] = s;
    }
    const g = this.pts.geometry;
    g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.aAlpha.needsUpdate = g.attributes.aSize.needsUpdate = true;
  }
}
