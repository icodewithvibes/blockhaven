// "Shaders" graphics: real-time sun shadows plus a small post stack (bloom, god rays, filmic tone
// mapping, vignette). Tuned to stay light enough for a Mali-G52 Chromebook at ~540p.
import * as THREE from '../vendor/three.module.min.js';

const FSQ_VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export class SunShadow {
  constructor(renderer, mats, size = 1024) {
    this.r = renderer; this.mats = mats; this.size = size; this.span = 72; this.frame = 0;
    this.rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true });
    this.rt.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType);
    this.rt.texture.generateMipmaps = false;
    this.cam = new THREE.OrthographicCamera(-this.span / 2, this.span / 2, this.span / 2, -this.span / 2, 1, 260);
    this.cam.layers.set(1);
    this.mat = new THREE.Matrix4();
    mats.shared.uShadow.value = this.rt.depthTexture;
    mats.shared.uShadowTexel.value = 1 / size;
  }
  // Re-render the shadow map around `center` (snapped to texels so shadows don't shimmer).
  update(scene, center, sunDir, strength) {
    const sh = this.mats.shared;
    sh.uShadowOn.value = strength;
    if (strength <= 0.01) return;
    // The sun creeps a tiny bit every frame, so only redraw the shadow map every third frame (or at once if the
    // sun jumps, e.g. sleeping or time commands). The map stays world-anchored, so the lag is invisible.
    const f = this.frame++ % 3;
    if (f !== 0 && this.lastDir && this.lastDir.distanceToSquared(sunDir) < 1e-4 && this.lastC && this.lastC.distanceToSquared(center) < 9) return;
    this.lastC = (this.lastC || new THREE.Vector3()).copy(center);
    const c = this.cam, texel = this.span / this.size;
    const d = sunDir.clone().normalize();
    // Build a stable light basis, then snap the center in light space.
    const up = Math.abs(d.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(up, d).normalize(), up2 = new THREE.Vector3().crossVectors(d, right);
    const cx = Math.round(center.dot(right) / texel) * texel, cy = Math.round(center.dot(up2) / texel) * texel, cz = center.dot(d);
    const snapped = right.clone().multiplyScalar(cx).addScaledVector(up2, cy).addScaledVector(d, cz);
    c.position.copy(snapped).addScaledVector(d, 130);
    c.up.copy(up2); c.lookAt(snapped);
    c.updateMatrixWorld(); c.updateProjectionMatrix();
    sh.uShadowMat.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    this.lastDir = d.clone();
    const r = this.r, prevOverride = scene.overrideMaterial, prevBg = scene.background, prevFog = scene.fog;
    scene.overrideMaterial = this.mats.depth; scene.background = null; scene.fog = null;
    sh.uShadowOn.value = 0;
    r.setRenderTarget(this.rt); r.clear(true, true, false); r.render(scene, c); r.setRenderTarget(null);
    sh.uShadowOn.value = strength;
    scene.overrideMaterial = prevOverride; scene.background = prevBg; scene.fog = prevFog;
  }
  dispose() { this.rt.dispose(); this.mats.shared.uShadow.value = null; this.mats.shared.uShadowOn.value = 0; }
}

export class Post {
  constructor(renderer, lite = false) {
    this.r = renderer;
    const gl = renderer.getContext();
    const half = renderer.extensions.has('EXT_color_buffer_half_float') || renderer.extensions.has('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    this.type = half ? THREE.HalfFloatType : THREE.UnsignedByteType;
    const opt = { type: this.type, depthBuffer: false };
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: this.type, depthBuffer: true });
    this.a = new THREE.WebGLRenderTarget(4, 4, opt); this.b = new THREE.WebGLRenderTarget(4, 4, opt); this.c = new THREE.WebGLRenderTarget(4, 4, opt);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera();
    const M = (fs, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: FSQ_VS, fragmentShader: fs, depthTest: false, depthWrite: false });
    this.bright = M(`uniform sampler2D t; uniform float th; varying vec2 vUv;
      void main(){ vec3 c = texture2D(t, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(th, th + 0.35, l), 1.0); }`, { t: { value: null }, th: { value: 0.9 } });
    this.blur = M(`uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;
      void main(){ vec3 s = texture2D(t, vUv).rgb * 0.227;
        s += (texture2D(t, vUv + dir * 1.38).rgb + texture2D(t, vUv - dir * 1.38).rgb) * 0.316;
        s += (texture2D(t, vUv + dir * 3.23).rgb + texture2D(t, vUv - dir * 3.23).rgb) * 0.07;
        gl_FragColor = vec4(s, 1.0); }`, { t: { value: null }, dir: { value: new THREE.Vector2() } });
    this.rays = M(`uniform sampler2D t; uniform vec2 sun; varying vec2 vUv;
      void main(){ vec2 d = (sun - vUv) / 20.0; vec2 p = vUv; vec3 s = vec3(0.0); float w = 1.0;
        for (int i = 0; i < ${lite ? 12 : 20}; i++) { s += texture2D(t, p).rgb * w; w *= ${lite ? '0.89' : '0.93'}; p += d${lite ? ' * 1.66' : ''}; }
        gl_FragColor = vec4(s / ${lite ? '6.5' : '9.0'}, 1.0); }`, { t: { value: null }, sun: { value: new THREE.Vector2(0.5, 0.5) } });
    this.comp = M(`uniform sampler2D tS, tB, tR; uniform float bloom, rays, exposure, sat, vig, ldr; uniform vec3 tint; varying vec2 vUv;
      vec3 soft(vec3 x){ vec3 k = 0.78 + 0.22 * (1.0 - exp(-(x - 0.78) / 0.22)); return mix(x, k, step(0.78, x)); }
      void main(){
        vec3 c = texture2D(tS, vUv).rgb;
        c += texture2D(tB, vUv).rgb * bloom + texture2D(tR, vUv).rgb * rays * tint;
        c = soft(c * exposure); c = mix(c, c * c * (3.0 - 2.0 * c), 0.25);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, sat);
        vec2 q = vUv - 0.5; c *= 1.0 - dot(q, q) * vig;
        gl_FragColor = vec4(c, 1.0);
      }`, { tS: { value: null }, tB: { value: null }, tR: { value: null }, bloom: { value: 0.4 }, rays: { value: 0 }, exposure: { value: 1.07 }, sat: { value: 1.06 }, vig: { value: 0.7 }, tint: { value: new THREE.Color(1, 0.9, 0.7) }, ldr: { value: half ? 0 : 1 } });
    this.w = 0; this.h = 0;
  }
  setSize(w, h) {
    if (w === this.w && h === this.h) return; this.w = w; this.h = h;
    this.scene.setSize(w, h);
    const qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
    this.a.setSize(qw, qh); this.b.setSize(qw, qh); this.c.setSize(qw, qh);
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); }
  // Render `scene` through the post stack. sunUV: sun position on screen (or null), raysAmt 0..1.
  render(scene, camera, sunUV, raysAmt, tint) {
    const r = this.r;
    r.setRenderTarget(this.scene); r.render(scene, camera);
    this.bright.uniforms.t.value = this.scene.texture; this.pass(this.bright, this.a);
    const rays = raysAmt > 0.01 && sunUV;
    if (rays) { this.rays.uniforms.t.value = this.a.texture; this.rays.uniforms.sun.value.copy(sunUV); this.pass(this.rays, this.c); }
    const qw = this.a.width, qh = this.a.height;
    this.blur.uniforms.t.value = this.a.texture; this.blur.uniforms.dir.value.set(1 / qw, 0); this.pass(this.blur, this.b);
    this.blur.uniforms.t.value = this.b.texture; this.blur.uniforms.dir.value.set(0, 1 / qh); this.pass(this.blur, this.a);
    const u = this.comp.uniforms;
    u.tS.value = this.scene.texture; u.tB.value = this.a.texture; u.tR.value = this.c.texture; u.rays.value = rays ? raysAmt : 0;
    if (tint) u.tint.value.copy(tint);
    this.pass(this.comp, null);
  }
  dispose() { for (const t of [this.scene, this.a, this.b, this.c]) t.dispose(); }
}
