// Chunked voxel world: biome terrain, caves, trees, plants, structures, greedy meshing and raycasting.
import * as THREE from '../vendor/three.module.min.js';
import { BLOCKS, B, TYPE, OPQ, SOLID, LIQUID, OPAQUE, TRANSLUCENT, PLANT, SHAPE, IS_LEAVES } from './blocks.js';
import { Simplex, hash3 } from './noise.js';
import { stampStructures, inVillage } from './structures.js';
import { generatePlanet, stampCrash, nearCrash, planetHeight, planetSpawn } from './space.js';

export const CS = 16, H = 80, SEA = 28;
const PW = CS + 2, PL = PW * PW;
const GRASSY = new Set([B.GRASS, B.LUSH_GRASS, B.SWAMP_GRASS, B.DRY_GRASS]);

// ---------- Materials ----------
// One shader for all terrain. aData = (texture layer, ambient occlusion, flag)
// flag: 0 solid, 1 leaves (wind), 2 plant base, 3 plant top (wind), 4 water surface, 5 emissive, 6 water side.
export function makeBlockMaterials(tex) {
  const shared = {
    uTex: { value: tex }, uDay: { value: 1 }, uFogColor: { value: new THREE.Color(0x88aaff) },
    uFogNear: { value: 40 }, uFogFar: { value: 64 }, uTime: { value: 0 }, uWind: { value: 1 },
    uSunDir: { value: new THREE.Vector3(0.3, 0.9, 0.2) }, uSunCol: { value: new THREE.Color(1, 0.95, 0.85) },
    uSkyTop: { value: new THREE.Color(0.35, 0.55, 0.95) }, uUnder: { value: 0 }, uSeaY: { value: 28 },
    uCloudTex: { value: null }, uCloudT: { value: 0 }, uCloudOn: { value: 0 },
    uShadow: { value: null }, uShadowMat: { value: new THREE.Matrix4() }, uShadowOn: { value: 0 }, uShadowTexel: { value: 1 / 1024 },
  };
  const vs = `
    attribute vec3 aData;
    uniform float uTime; uniform float uWind;
    varying vec2 vUv; varying float vLayer; varying float vAO; varying float vFlag; varying vec3 vWorld; varying float vDist; varying float vLight; varying vec3 vTint; varying float vWet;
    float vh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(vh(i), vh(i + vec2(1.0, 0.0)), f.x), mix(vh(i + vec2(0.0, 1.0)), vh(i + vec2(1.0, 1.0)), f.x), f.y); }
    void main(){
      // aData.y packs ambient occlusion (0..1) plus 2x the lamp-light level (0..15).
      // +64 marks a face that touches water (a real sea or lake bed, not a dry cave below sea level).
      vWet = step(63.5, aData.y); float ad = aData.y - 64.0 * vWet;
      float lq = floor(ad * 0.5 + 0.001);
      vUv = uv; vLayer = aData.x; vAO = ad - 2.0 * lq; vLight = lq / 12.0; vFlag = aData.z;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      if (vFlag > 0.5 && vFlag < 1.5) {
        float ph = wp.x * 0.45 + wp.z * 0.35 + wp.y * 0.25;
        wp.x += (sin(uTime * 1.9 + ph) * 0.045 + sin(uTime * 0.63 + ph * 0.3) * 0.03) * uWind;
        wp.z += cos(uTime * 1.47 + ph * 1.3) * 0.04 * uWind;
        wp.y += sin(uTime * 2.3 + ph) * 0.015 * uWind;
      } else if (vFlag > 2.5 && vFlag < 3.5) {
        float ph = wp.x * 0.7 + wp.z * 0.6;
        wp.x += (sin(uTime * 2.2 + ph) * 0.11 + 0.05) * uWind; wp.z += cos(uTime * 1.8 + ph) * 0.08 * uWind;
      } else if (vFlag > 3.5 && vFlag < 4.5) {
        wp.y += (sin(wp.x * 0.9 + uTime * 1.6) + sin(wp.z * 0.7 + uTime * 1.3)) * 0.03 + sin(wp.x * 0.31 - wp.z * 0.27 + uTime * 0.9) * 0.025;
      }
      // Grass, leaves and plants drift between sun-dried yellow-green and deep green across the land (per vertex: cheap).
      vTint = vec3(1.0);
      if ((vFlag > 0.5 && vFlag < 3.5) || vFlag > 6.5) {
        float m = vn(wp.xz * 0.028) * 0.65 + vn(wp.xz * 0.12 + 17.0) * 0.35;
        vTint = mix(vec3(1.1, 1.05, 0.76), vec3(0.84, 1.03, 0.95), m);
      }
      // Far-off grass and flowers fold flat to nothing: too small to see, and cutout overdraw is the costliest pixel work.
      if (vFlag > 2.5 && vFlag < 3.5) wp.y = mix(wp.y, floor(wp.y - 0.001), smoothstep(28.0, 40.0, length(wp.xyz - cameraPosition)));
      vWorld = wp.xyz;
      vec4 mv = viewMatrix * wp;
      vDist = length(mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`;
  const fs = `
    precision highp sampler2DArray;
    uniform sampler2DArray uTex; uniform float uDay; uniform float uTime; uniform float uAlphaMode;
    uniform vec3 uFogColor; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uSkyTop;
    uniform float uFogNear; uniform float uFogFar; uniform float uUnder; uniform float uSeaY; uniform float uWind;
    uniform sampler2D uCloudTex; uniform float uCloudT; uniform float uCloudOn;
    uniform sampler2D uShadow; uniform mat4 uShadowMat; uniform float uShadowOn; uniform float uShadowTexel;
    float sunShadow(vec3 wpos) {
      vec4 sp = uShadowMat * vec4(wpos, 1.0);
      vec3 s = sp.xyz / sp.w * 0.5 + 0.5;
      if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0 || s.z > 1.0) return 1.0;
      float b = 0.0009, r = 0.0;
      r += step(s.z - b, texture2D(uShadow, s.xy + vec2(-0.6, -0.6) * uShadowTexel).r);
      r += step(s.z - b, texture2D(uShadow, s.xy + vec2(0.6, -0.6) * uShadowTexel).r);
      r += step(s.z - b, texture2D(uShadow, s.xy + vec2(-0.6, 0.6) * uShadowTexel).r);
      r += step(s.z - b, texture2D(uShadow, s.xy + vec2(0.6, 0.6) * uShadowTexel).r);
      float edge = smoothstep(0.0, 0.08, min(min(s.x, 1.0 - s.x), min(s.y, 1.0 - s.y)));
      return mix(1.0, r * 0.25, edge);
    }
    varying vec2 vUv; varying float vLayer; varying float vAO; varying float vFlag; varying vec3 vWorld; varying float vDist; varying float vLight; varying vec3 vTint; varying float vWet;
    // Slope of one travelling wave (for an analytic water normal).
    vec2 waveG(vec2 p, vec2 d, float fr, float sp, float amp) { return d * fr * amp * cos(dot(p, d) * fr + uTime * sp); }
    float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
    // Bright wobbling light network on anything under the sea surface.
    float caustics(vec2 p) {
      vec2 q = p * 0.9 + vec2(sin(uTime * 0.6 + p.y * 0.7), cos(uTime * 0.5 + p.x * 0.6)) * 0.35;
      float a = abs(sin(q.x * 2.4 + sin(q.y * 1.8 + uTime * 0.9) * 1.5) + sin(q.y * 2.2 + sin(q.x * 1.6 - uTime * 0.8) * 1.5));
      float b = abs(sin(q.x * 3.7 - uTime * 1.1 + q.y * 1.3) + sin(q.y * 3.3 + uTime * 0.7 - q.x * 1.1));
      return pow(max(0.0, 1.0 - a * 0.55), 5.0) + pow(max(0.0, 1.0 - b * 0.6), 6.0) * 0.6;
    }
    // What the water reflects: sky with drifting clouds, and the dark land along the horizon.
    vec3 reflSky(vec3 R) {
      vec3 sky = mix(uFogColor, uSkyTop, clamp(R.y * 1.6 + 0.1, 0.0, 1.0));
      vec2 cp = R.xz / max(R.y, 0.08) * 1.4 + vec2(uTime * 0.02, uTime * 0.012);
      float cl = smoothstep(0.55, 0.85, vnoise(cp) * 0.65 + vnoise(cp * 2.3) * 0.35);
      sky = mix(sky, mix(uFogColor, vec3(1.0), 0.6), cl * 0.45 * smoothstep(0.03, 0.2, R.y));
      vec3 land = mix(vec3(0.09, 0.16, 0.08), uFogColor, 0.35) * (0.6 + 0.4 * vnoise(vec2(atan(R.z, R.x) * 18.0, 0.0)));
      return mix(land, sky, smoothstep(0.015, 0.14, R.y)) * (0.25 + 0.75 * uDay);
    }
    void main(){
      vec2 f = vec2(fract(vUv.x), 1.0 - fract(vUv.y));
      bool water = uAlphaMode > 0.5 && vFlag > 3.5 && vFlag < 6.5 && vFlag != 5.0;
      if (water) f = fract(f + vec2(uTime * 0.035, uTime * 0.06));
      vec4 c = textureGrad(uTex, vec3(f, vLayer), dFdx(vUv), dFdy(vUv));
      if (uAlphaMode < 0.5 && c.a < 0.5) discard;
      vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
      bool green = (vFlag > 0.5 && vFlag < 3.5) || vFlag > 6.5;
      if (!water && vFlag != 5.0) {
        // Break up tiling: every block is a touch lighter or darker than its neighbours...
        vec3 bp = floor(vWorld - n * 0.02);
        c.rgb *= 0.955 + 0.09 * h21(bp.xz + vec2(bp.y * 7.31, bp.y * 3.17));
        // ...and grass, leaves and plants drift between sun-dried yellow-green and deep green across the land.
        if (green) c.rgb *= vTint;
      }
      vec3 col;
      float alpha = uAlphaMode < 0.5 ? 1.0 : c.a;
      if (vFlag > 4.5 && vFlag < 5.5) {
        col = c.rgb * mix(1.15, 1.7, 1.0 - uDay);   // glowing blocks shine brighter in the dark (and bloom)
        // A lit window (glazed texels in a glowing block): by day the glass mostly mirrors the sky and the room
        // behind it is only a faint warm hint; at dusk the reflection fades and the light inside takes over.
        if (uAlphaMode < 0.5 && abs(texelFetch(uTex, ivec3(clamp(ivec2(f * 16.0), 0, 15), int(vLayer + 0.5)), 0).a * 255.0 - 178.0) < 3.5) {
          vec3 V = normalize(cameraPosition - vWorld), R = reflect(-V, n);
          vec3 env = reflSky(vec3(R.x, max(R.y, 0.0) * 0.8 + 0.03, R.z)) / (0.25 + 0.75 * uDay);
          env = mix(env, env * vec3(0.28, 0.3, 0.34), smoothstep(0.22, -0.08, R.y));
          float day = smoothstep(0.25, 0.75, uDay);
          col = mix(col, mix(c.rgb * 0.32, env, 0.7), day * 0.9);
        }
      } else {
        float plant = (vFlag > 1.5 && vFlag < 3.5) ? 1.0 : 0.0;
        float up = mix(n.y, 0.55, plant);
        float sunL = mix(max(dot(n, uSunDir), 0.0), 0.5, plant);
        float moonL = mix(max(dot(n, uSunDir), 0.0), 0.5, plant);   // at night uSunDir points at the moon
        float sh = 1.0;
        if (uShadowOn > 0.01 && sunL > 0.001) sh = mix(1.0, sunShadow(vWorld + n * 0.07 + vec3(0.0, plant * 0.3, 0.0)), uShadowOn);
        vec3 skyAmb = mix(vec3(0.17, 0.21, 0.36), mix(vec3(0.5, 0.55, 0.66), vec3(0.36, 0.45, 0.66), uShadowOn), uDay);
        vec3 amb = skyAmb * (0.7 + 0.3 * up) + uSunCol * 0.07 * uDay * uShadowOn * (1.0 - up);
        // Cloud shadows: follow the sun ray up to the cloud layer and look up the same cloud map the sky draws,
        // so dark patches sweep across the land under each drifting cloud.
        float cs = 0.0;
        if (uCloudOn > 0.5 && uDay > 0.05 && sunL > 0.001 && uSunDir.y > 0.08) {
          vec3 cq = vWorld + uSunDir * ((112.0 - vWorld.y) / uSunDir.y);
          float cv = texture2D(uCloudTex, (cq.xz + vec2(uCloudT * 1.6, uCloudT * 0.4)) / 3072.0).r;
          cs = smoothstep(0.5, 0.62, cv) * uDay;
        }
        float cloudK = cs; sh *= 1.0 - 0.72 * cloudK;
        vec3 lit = amb + uSunCol * sunL * mix(0.62, 1.0, uShadowOn) * sh * uDay + vec3(0.3, 0.38, 0.62) * moonL * (1.0 - uDay);
        // Warm lamp light spreading from lanterns, glow lamps and other glowing blocks, with a gentle flicker.
        float bl = pow(vLight, 1.7);
        lit += vec3(1.0, 0.68, 0.36) * bl * mix(2.1, 0.5, uDay) * (1.0 + 0.05 * sin(uTime * 8.0 + floor(vWorld.x * 0.3) * 1.7 + floor(vWorld.z * 0.3) * 2.3));
        lit *= 1.0 - 0.14 * cloudK;   // a cloud overhead also dims the sky light a little
        col = c.rgb * lit * mix(vAO, vAO * vAO, uShadowOn * 0.6) * 1.18;
        if (plant > 0.5) col *= mix(0.6, 1.1, clamp(vFlag - 2.0, 0.0, 1.0));   // dark at the roots, bright tips
        if (green && vFlag < 6.5) {
          // Sunlight glowing through leaves and blades when you look toward the sun.
          float back = pow(max(dot(normalize(vWorld - cameraPosition), uSunDir), 0.0), 3.0);
          col += c.rgb * uSunCol * back * 0.6 * uDay * sh;
        }
        // Sun sparkle: a few texels of sunlit stone, sand, snow and ore catch the light and twinkle.
        if (vFlag < 0.5 && !water && sunL > 0.25 && uDay > 0.3) {
          vec3 sb = floor(vWorld - n * 0.02);
          float sp = h21(floor(f * 16.0) + sb.xz * 17.0 + sb.y * 3.1);
          if (sp > 0.965) {
            float spec = pow(max(dot(reflect(-uSunDir, n), normalize(cameraPosition - vWorld)), 0.0), 5.0);
            col += uSunCol * spec * (0.55 + 0.45 * sin(uTime * 2.6 + sp * 90.0)) * 0.9 * sh * uDay * dot(c.rgb, vec3(0.4));
          }
        }
        // Glazing: window glass painted into solid blocks (texel alpha 178, see spidertex.js) mirrors the sky with a
        // fresnel falloff, goes dark where it would reflect the street and the towers opposite, and catches the sun.
        if (uAlphaMode < 0.5 && vFlag < 0.5 && abs(texelFetch(uTex, ivec3(clamp(ivec2(f * 16.0), 0, 15), int(vLayer + 0.5)), 0).a * 255.0 - 178.0) < 3.5) {
          vec3 V = normalize(cameraPosition - vWorld), R = reflect(-V, n);
          float fres = 0.12 + 0.88 * pow(1.0 - max(dot(V, n), 0.0), 3.0);
          vec3 env = reflSky(vec3(R.x, max(R.y, 0.0) * 0.8 + 0.03, R.z)) / (0.25 + 0.75 * uDay);
          env = mix(env, env * vec3(0.28, 0.3, 0.34), smoothstep(0.22, -0.08, R.y));   // the city below the horizon line
          col = mix(col * 0.8, env * mix(0.08, 1.0, uDay), clamp(fres, 0.0, 0.85));
          col += uSunCol * pow(max(dot(R, uSunDir), 0.0), 140.0) * 2.4 * sh * uDay;
        }
        if (vFlag > 6.5) col *= 1.0 + 0.06 * sin(vWorld.x * 0.7 + vWorld.z * 0.5 + uTime * 1.3) * uWind;  // wind ripples over grass
        // Wet sand and stone right at the waterline.
        float wet = (1.0 - smoothstep(uSeaY + 0.2, uSeaY + 1.1, vWorld.y)) * step(uSeaY - 0.3, vWorld.y);
        col *= 1.0 - 0.24 * wet * (1.0 - plant);
        if (water && vFlag < 4.5) {
          // Water surface. vUv carries (depth in blocks, shore amount) per corner from the mesher.
          float depth = vUv.x, shore = vUv.y;
          vec2 p = vWorld.xz;
          vec2 g = waveG(p, vec2(0.80, 0.60), 0.55, 1.10, 0.55) + waveG(p, vec2(-0.45, 0.89), 0.90, 1.55, 0.30)
                 + waveG(p, vec2(0.97, -0.24), 1.70, 2.30, 0.13) + waveG(p, vec2(-0.70, -0.71), 3.10, 3.20, 0.06)
                 + waveG(p, vec2(0.20, 0.98), 5.30, 4.10, 0.03);
          g *= 1.0 / (1.0 + vDist * 0.025);
          vec3 wn = normalize(vec3(-g.x, 1.0, -g.y));
          vec3 V = normalize(cameraPosition - vWorld);
          float ndv = abs(dot(V, wn));
          float fres = 0.03 + 0.97 * pow(1.0 - ndv, 5.0);
          fres = clamp(fres * 1.15 + 0.06, 0.0, 1.0);
          vec3 R = reflect(-V, wn); R.y = abs(R.y);
          float wsh = uShadowOn > 0.01 ? mix(1.0, sunShadow(vWorld), uShadowOn) : 1.0;
          float dk = smoothstep(0.4, 7.0, depth);
          vec3 shallow = vec3(0.10, 0.66, 0.64), mid = vec3(0.04, 0.38, 0.55), deepC = vec3(0.015, 0.13, 0.32);
          vec3 body = mix(mix(shallow, mid, smoothstep(0.0, 0.45, dk)), deepC, smoothstep(0.45, 1.0, dk));
          float light = mix(0.12, 1.0, uDay) * (0.65 + 0.35 * wsh);
          body *= light;
          // Caustic shimmer over shallow beds.
          float ca = abs(sin(p.x * 2.3 + sin(p.y * 1.9 + uTime * 0.9) * 1.4) * sin(p.y * 2.1 + sin(p.x * 1.6 - uTime * 0.8) * 1.4));
          body += vec3(0.25, 0.38, 0.3) * pow(ca, 6.0) * (1.0 - dk) * uDay * wsh * 0.9;
          vec3 sky = reflSky(R);
          col = mix(body, sky, fres);
          if (cameraPosition.y < vWorld.y - 0.05) {
            // Seen from below: a bright rippling window to the sky straight up, mirror-dark teal at grazing angles.
            float up = abs(dot(V, wn));
            vec3 win = mix(uSkyTop, vec3(1.0), 0.35) * (0.35 + 0.9 * uDay) * (0.8 + 0.4 * vnoise(p * 1.5 + uTime * 0.4));
            col = mix(mid * 0.6 * light, win, smoothstep(0.55, 0.8, up));
            col += uSunCol * pow(max(dot(-V, uSunDir), 0.0), 60.0) * uDay * 1.5;
          }
          // Sun: a tight hot glint plus a broad sheen, with glitter on the wave tips.
          float sd = max(dot(reflect(-uSunDir, wn), V), 0.0);
          float spec = (pow(sd, 380.0) * 5.0 + pow(sd, 36.0) * 0.18) * uDay * wsh;
          float glit = step(0.965, h21(floor(p * 8.0) + floor(uTime * 5.0))) * pow(sd, 12.0) * uDay * wsh;
          col += uSunCol * (spec + glit * 0.8) * mix(1.0, 1.6, uShadowOn);
          col += vec3(0.15, 0.18, 0.3) * pow(max(dot(reflect(uSunDir, wn), V), 0.0), 200.0) * (1.0 - uDay) * 2.0;
          // Shore foam: lapping bands that drift toward the land, broken up by noise.
          float fn = h21(floor(p * 4.0)) * 0.35 + (sin(p.x * 3.1 + uTime * 0.7) * sin(p.y * 2.7 - uTime * 0.6)) * 0.25;
          float foam = smoothstep(0.15, 0.6, shore + fn - 0.1);
          foam *= 0.55 + 0.45 * smoothstep(-0.2, 0.9, sin(shore * 16.0 - uTime * 2.2 + fn * 4.0));
          foam = max(foam, smoothstep(0.9, 1.6, g.x + g.y) * 0.35 * dk);
          col = mix(col, vec3(0.93, 0.97, 1.0) * (0.2 + 0.8 * uDay) * (0.75 + 0.25 * wsh), clamp(foam, 0.0, 1.0) * 0.9);
          alpha = clamp(mix(0.7, 0.95, max(dk, fres)) + foam * 0.5, 0.0, 1.0);
          if (cameraPosition.y < vWorld.y - 0.05) alpha = 0.9;
        } else if (water) {
          // Water sides/undersides: fake reflections: ripple normal + fresnel mix toward the sky + a sun glint.
          vec2 p = vWorld.xz;
          float w1 = sin(p.x * 1.7 + uTime * 1.4 + sin(p.y * 1.3)) + 0.5 * sin(p.x * 4.3 - uTime * 2.3 + p.y * 2.9);
          float w2 = sin(p.y * 2.1 - uTime * 1.1 + sin(p.x * 0.9)) + 0.5 * sin(p.y * 5.1 + uTime * 2.7 - p.x * 3.3);
          vec3 wn = vFlag < 4.5 ? normalize(vec3(w1 * 0.07, 1.0, w2 * 0.07)) : n;
          vec3 V = normalize(cameraPosition - vWorld);
          float fres = pow(1.0 - max(dot(V, wn), 0.0), 4.0) * 0.85 + 0.08;
          vec3 R = reflect(-V, wn);
          vec3 sky = reflSky(R) / (0.25 + 0.75 * uDay);
          float wsh = uShadowOn > 0.01 ? mix(1.0, sunShadow(vWorld), uShadowOn) : 1.0;
          vec3 deep = mix(vec3(0.015, 0.05, 0.09), vec3(0.04, 0.2, 0.3), uDay) * (0.5 + 0.5 * wsh);
          col = mix(deep + c.rgb * 0.25 * lit, sky * (0.3 + 0.7 * uDay), fres);
          float spec = pow(max(dot(reflect(-uSunDir, wn), V), 0.0), 220.0) * uDay * wsh;
          col += uSunCol * spec * mix(1.6, 4.0, uShadowOn);
          alpha = mix(0.72, 0.96, fres);
        }
      }
      // Under water: caustics dance on the sea bed and the colour shifts blue-green with depth. Only on faces
      // that touch water, so dry caves and tunnels below sea level keep their own colour.
      if (!water && vFlag != 5.0 && vWet > 0.5 && vWorld.y < uSeaY - 0.05) {
        float below = uSeaY - vWorld.y;
        float ca = caustics(vWorld.xz + n.xz * 0.3 + vec2(vWorld.y * 0.2));
        float face = max(n.y, 0.0) * 0.8 + 0.2;
        col += c.rgb * uSunCol * ca * face * uDay * 1.4 * exp(-below * 0.1);
        col *= mix(vec3(1.0), vec3(0.5, 0.92, 1.05), clamp(below * 0.12 + uUnder * 0.25, 0.0, 0.75));
      }
      // Colour grading: a little extra saturation, warm highlights, cool shadows.
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(l), col, 1.2);
      col = mix(col * vec3(0.9, 0.96, 1.1), col * vec3(1.07, 1.01, 0.92), smoothstep(0.15, 0.7, l));
      // Moonlight grade: cool silver-blue, gently desaturated, shadows lifted so the night stays readable.
      float nite = (1.0 - uDay) * (1.0 - uUnder) * (1.0 - min(1.0, vLight * 1.4));   // lamplight stays warm
      if (nite > 0.0 && vFlag != 5.0) {
        float ln = dot(col, vec3(0.299, 0.587, 0.114));
        vec3 mg = mix(vec3(ln), col, 0.6) * vec3(0.86, 0.93, 1.26) + vec3(0.008, 0.014, 0.034);
        col = mix(col, mg, nite);
      }
      // Highlight shoulder: bright sunlit sand, snow, quartz and white blocks roll off smoothly instead of
      // clipping to flat white, so their texture and colour survive in full sun (glowing blocks and water keep their punch).
      if (!water && vFlag != 5.0) {
        float pk = max(col.r, max(col.g, col.b));
        if (pk > 0.6) col *= (0.6 + 0.32 * (1.0 - exp(-(pk - 0.6) / 0.32))) / pk;
      }
      // Low mist settling in valleys and over water in the distance.
      if (uUnder < 0.5 && vFlag != 5.0 && (vWet > 0.5 || vWorld.y > uSeaY - 6.0)) {
        float mist = exp(-max(vWorld.y - uSeaY, 0.0) * 0.1) * smoothstep(12.0, uFogFar * 0.9, vDist) * 0.26;
        col = mix(col, uFogColor * 1.04, mist);
      }
      float fog = uUnder > 0.5 ? 1.0 - exp(-max(vDist - uFogNear, 0.0) * 3.0 / (uFogFar - uFogNear)) : smoothstep(uFogNear, uFogFar, vDist);
      vec3 vd = normalize(vWorld - cameraPosition);
      vec3 fogC = mix(uFogColor, uSunCol * 1.1, pow(max(dot(vd, uSunDir), 0.0), 6.0) * 0.45 * uDay * (1.0 - uUnder));
      if (uUnder > 0.5) fogC = uFogColor * (1.0 + 0.6 * max(vd.y, 0.0));
      col = mix(col, fogC, fog);
      gl_FragColor = vec4(col, alpha);
    }`;
  const shadowFs = `
    precision highp sampler2DArray;
    uniform sampler2DArray uTex;
    varying vec2 vUv; varying float vLayer; varying float vFlag;
    void main(){
      vec2 f = vec2(fract(vUv.x), 1.0 - fract(vUv.y));
      if (vFlag > 0.5 && vFlag < 3.5 && texture(uTex, vec3(f, vLayer)).a < 0.5) discard;
      gl_FragColor = vec4(1.0);
    }`;
  const depth = new THREE.ShaderMaterial({ uniforms: shared, vertexShader: vs, fragmentShader: shadowFs, side: THREE.DoubleSide });
  const opaque = new THREE.ShaderMaterial({ uniforms: { ...shared, uAlphaMode: { value: 0 } }, vertexShader: vs, fragmentShader: fs });
  const water = new THREE.ShaderMaterial({
    uniforms: { ...shared, uAlphaMode: { value: 1 } }, vertexShader: vs, fragmentShader: fs,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
  return { opaque, water, shared, depth };
}

// ---------- Geometry building ----------
class Builder {
  constructor() { this.pos = []; this.uv = []; this.data = []; this.idx = []; this.n = 0; }
  geometry() {
    if (!this.n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aData', new THREE.Float32BufferAttribute(this.data, 3));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

const AO_CURVE = [0.5, 0.68, 0.84, 1.0];
let _pl = 0;   // lamp light (0..15) for the plant being emitted
// Lamp light: flood-filled around each chunk, out to LR blocks from any glowing block.
const LR = 12, LW = CS + 2 * LR, LA = LW * LW;
const EMIT = new Uint8Array(256);
for (let i = 0; i < 256; i++) if (BLOCKS[i] && BLOCKS[i].emissive) EMIT[i] = 1;
const _c = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];

const EPS = 0.0016;
function emitQuad(b, d, dir, px, py, pz, w, h, tile, ao, flag, yDrop, off, lt, wet) {
  const u = (d + 1) % 3, v = (d + 2) % 3;
  for (let k = 0; k < 4; k++) { _c[k][0] = px; _c[k][1] = py; _c[k][2] = pz; }
  _c[1][u] += w; _c[2][u] += w; _c[2][v] += h; _c[3][v] += h;
  // Grow every face a hair so neighbouring merged faces overlap: no see-through pixel cracks.
  _c[0][u] -= EPS; _c[3][u] -= EPS; _c[1][u] += EPS; _c[2][u] += EPS;
  _c[0][v] -= EPS; _c[1][v] -= EPS; _c[2][v] += EPS; _c[3][v] += EPS;
  const auv = [[0, 0], [w, 0], [w, h], [0, h]];
  const topY = py + (u === 1 ? w : v === 1 ? h : 0);
  for (let k = 0; k < 4; k++) {
    const drop = d === 1 ? yDrop : (yDrop && _c[k][1] > topY - 0.5 ? yDrop : 0);
    b.pos.push(_c[k][0] + off, _c[k][1] + off - drop, _c[k][2] + off);
    const au = auv[k][0], av = auv[k][1];
    if (d === 2) b.uv.push(au, av); else b.uv.push(av, au);
    b.data.push(tile, (flag === 5 ? 1 : AO_CURVE[ao[k]] + (lt ? 2 * lt[k] : 0)) + (wet ? 64 : 0), flag);
  }
  const i = b.n;
  const flip = ao[1] + ao[3] > ao[0] + ao[2];
  if (dir > 0) {
    if (flip) b.idx.push(i, i + 1, i + 3, i + 1, i + 2, i + 3);
    else b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  } else {
    if (flip) b.idx.push(i, i + 3, i + 1, i + 1, i + 3, i + 2);
    else b.idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
  }
  b.n += 4;
}
// Water surface tile: per corner, uv = (water depth below, how much non-water touches the corner)
// so the shader can tint shallows and draw shore foam.
function emitWaterTop(b, x, y, z, tile, drop, get) {
  const Y = y + 1 - drop, i = b.n, dv = [];
  for (const [cx, cz] of [[0, 0], [0, 1], [1, 1], [1, 0]]) {
    let dep = 0, shore = 0;
    for (const ox of [-1, 0]) for (const oz of [-1, 0]) {
      const X = x + cx + ox, Z = z + cz + oz;
      if (get(X, y, Z) !== B.WATER) { shore++; continue; }
      let k = 0; while (k < 8 && get(X, y - k, Z) === B.WATER) k++;
      dep += k;
    }
    b.pos.push(x + cx + (cx ? EPS : -EPS), Y, z + cz + (cz ? EPS : -EPS));
    b.uv.push(dep / 4, shore / 4); dv.push(dep / 4 + shore);
    b.data.push(tile, 1, 4);
  }
  // Split along the diagonal whose ends match best, so depth/foam blends without saw-tooth triangles.
  if (Math.abs(dv[0] - dv[2]) <= Math.abs(dv[1] - dv[3])) b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  else b.idx.push(i, i + 1, i + 3, i + 1, i + 2, i + 3);
  b.n += 4;
}
// Plants: two crossed quads, both windings (the terrain material is single-sided).
function emitCross(b, x, y, z, tile) {
  const a = 0.15, c = 0.85;
  for (const [x0, z0, x1, z1] of [[a, a, c, c], [c, a, a, c]]) {
    const i = b.n;
    b.pos.push(x + x0, y, z + z0, x + x1, y, z + z1, x + x1, y + 1, z + z1, x + x0, y + 1, z + z0);
    b.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    b.data.push(tile, 0.95 + 2 * _pl, 2, tile, 0.95 + 2 * _pl, 2, tile, 1 + 2 * _pl, 3, tile, 1 + 2 * _pl, 3);
    b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3, i, i + 2, i + 1, i, i + 3, i + 2);
    b.n += 4;
  }
}

// Grass, ferns and dry grass: tufts that vary in height, angle and fullness, rooted on the block below.
const TUFTS = new Set([B.TALL_GRASS, B.FERN, B.DRY_TALL_GRASS]);
function ih(n) { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
function emitTuft(b, x, y, z, tile, wx, wz) {
  const k = (wx * 73856093) ^ (y * 19349663) ^ (wz * 83492791);
  const r1 = ih(k), r2 = ih(k + 1), r3 = ih(k + 2), r4 = ih(k + 3), r5 = ih(k + 4);
  const cx = x + 0.5 + (r1 - 0.5) * 0.3, cz = z + 0.5 + (r2 - 0.5) * 0.3;
  const hgt = r3 < 0.35 ? 0.55 + r4 * 0.2 : r3 < 0.8 ? 0.8 + r4 * 0.12 : 0.93 + r4 * 0.06;
  const quads = [[r5 * Math.PI, 0.46, hgt, 0, 0], [r5 * Math.PI + Math.PI / 2, 0.46, hgt, 0, 0]];
  if (r3 > 0.45) quads.push([r5 * Math.PI + Math.PI / 4, 0.36, hgt * 0.7, (r4 - 0.5) * 0.3, (r1 - 0.5) * 0.3]);
  for (const [ang, hw, hh, ox, oz] of quads) {
    const dx = Math.cos(ang) * hw, dz = Math.sin(ang) * hw, px = cx + ox, pz = cz + oz, i = b.n;
    b.pos.push(px - dx, y, pz - dz, px + dx, y, pz + dz, px + dx, y + hh, pz + dz, px - dx, y + hh, pz - dz);
    b.uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    b.data.push(tile, 0.9 + 2 * _pl, 2, tile, 0.9 + 2 * _pl, 2, tile, 1 + 2 * _pl, 3, tile, 1 + 2 * _pl, 3);
    b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3, i, i + 2, i + 1, i, i + 3, i + 2);
    b.n += 4;
  }
}

// Short blades sprouting straight out of a grass block's top: the upper half of the grass texture, low and angled.
function emitBlades(b, x, y, z, tile, wx, wz) {
  const k = (wx * 49979693) ^ (y * 2654435761) ^ (wz * 40503);
  if (ih(k) > 0.6) return;
  const r1 = ih(k + 5), r2 = ih(k + 6), r3 = ih(k + 7), r4 = ih(k + 8);
  const cx = x + 0.2 + r1 * 0.6, cz = z + 0.2 + r2 * 0.6, hh = 0.26 + r3 * 0.2, hw = 0.3 + r4 * 0.08;
  for (const ang of [r4 * Math.PI, r4 * Math.PI + Math.PI / 2]) {
    const dx = Math.cos(ang) * hw, dz = Math.sin(ang) * hw, i = b.n;
    b.pos.push(cx - dx, y, cz - dz, cx + dx, y, cz + dz, cx + dx, y + hh, cz + dz, cx - dx, y + hh, cz - dz);
    b.uv.push(0, 0.5, 1, 0.5, 1, 1, 0, 1);
    b.data.push(tile, 0.85 + 2 * _pl, 2, tile, 0.85 + 2 * _pl, 2, tile, 1 + 2 * _pl, 3, tile, 1 + 2 * _pl, 3);
    b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3, i, i + 2, i + 1, i, i + 3, i + 2);
    b.n += 4;
  }
}

// Shaped blocks (doors, ladders, beds, trapdoors, gates): a few boxes each, BLOCKS[id].boxes in 16ths of a block.
function emitBoxes(b, x, y, z, blk, light) {
  const cl = t => Math.min(0.999, Math.max(0.001, t));
  for (const bx of blk.boxes) {
    const lo = [bx[0] / 16, bx[1] / 16, bx[2] / 16], hi = [bx[3] / 16, bx[4] / 16, bx[5] / 16];
    for (let d = 0; d < 3; d++) for (const dir of [1, -1]) {
      const u = (d + 1) % 3, v = (d + 2) % 3, tile = d === 1 ? (dir > 0 ? blk.top : blk.bottom) : blk.side;
      const c = [lo.slice(), lo.slice(), lo.slice(), lo.slice()];
      for (const k of c) k[d] = dir > 0 ? hi[d] : lo[d];
      c[1][u] = hi[u]; c[2][u] = hi[u]; c[2][v] = hi[v]; c[3][v] = hi[v];
      const i = b.n;
      for (const k of c) {
        b.pos.push(x + k[0], y + k[1], z + k[2]);
        b.uv.push(cl(d === 0 ? k[2] : k[0]), cl(d === 1 ? k[2] : k[1])); // same projection as emitQuad
        b.data.push(tile, 1 + 2 * light, 0);
      }
      if (dir > 0) b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); else b.idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
      b.n += 4;
    }
  }
}

// Does the ray o + t*d (t >= 0) pass through any of a shaped block's boxes (in 16ths) at cell (x, y, z)?
function rayHitsBoxes(o, d, x, y, z, boxes) {
  const O = [o.x - x, o.y - y, o.z - z], D = [d.x, d.y, d.z];
  for (const bx of boxes) {
    let t0 = 0, t1 = Infinity;
    for (let k = 0; k < 3 && t0 <= t1; k++) {
      const lo = bx[k] / 16, hi = bx[k + 3] / 16;
      if (Math.abs(D[k]) < 1e-9) { if (O[k] < lo || O[k] > hi) t1 = -1; continue; }
      let a = (lo - O[k]) / D[k], b = (hi - O[k]) / D[k]; if (a > b) [a, b] = [b, a];
      t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    }
    if (t0 <= t1) return true;
  }
  return false;
}

// Single cube geometry, used for the held block and dropped items.
export function buildBlockGeometry(id) {
  const blk = BLOCKS[id], b = new Builder();
  if (TYPE[id] === PLANT) { emitCross(b, -0.5, -0.5, -0.5, blk.side); return b.geometry(); }
  if (TYPE[id] === SHAPE) { emitBoxes(b, -0.5, -0.5, -0.5, blk, 0); return b.geometry(); }
  const full = [3, 3, 3, 3];
  for (let d = 0; d < 3; d++) for (const dir of [1, -1]) {
    const p = [0, 0, 0]; p[d] = dir > 0 ? 1 : 0;
    const tile = d === 1 ? (dir > 0 ? blk.top : blk.bottom) : blk.side;
    emitQuad(b, d, dir, p[0], p[1], p[2], 1, 1, tile, full, blk.emissive ? 5 : 0, 0, -0.5);
  }
  return b.geometry();
}

function visible(a, n) {
  if (n === 0) return true;
  if (OPQ[n]) return false;
  if (a === n) return false;
  return true;
}
const aoV = (s1, s2, c) => (s1 && s2 ? 0 : 3 - (s1 + s2 + c));
const ss = (a, b, v) => { v = Math.min(1, Math.max(0, (v - a) / (b - a))); return v * v * (3 - 2 * v); };

// Biomes and their tree / plant settings.
export const BIOMES = {
  plains: { name: 'Plains', trees: 0.004, grass: 0.78, flowers: 0.06 },
  forest: { name: 'Forest', trees: 0.04, grass: 0.62, flowers: 0.02 },
  birch: { name: 'Birch Forest', trees: 0.036, grass: 0.62, flowers: 0.04 },
  swamp: { name: 'Swamp', trees: 0.018, grass: 0.5, flowers: 0.008 },
  taiga: { name: 'Taiga', trees: 0.034, grass: 0.5, flowers: 0.006 },
  snowy: { name: 'Snowy Taiga', trees: 0.016, grass: 0, flowers: 0 },
  desert: { name: 'Desert', trees: 0.005, grass: 0, flowers: 0 },
  mesa: { name: 'Badlands', trees: 0.002, grass: 0, flowers: 0 },
  savanna: { name: 'Savanna', trees: 0.006, grass: 0.72, flowers: 0.004 },
  jungle: { name: 'Jungle', trees: 0.06, grass: 0.7, flowers: 0.012 },
};
const TERRA = [B.TERRA_ORANGE, B.TERRA_ORANGE, B.TERRA_YELLOW, B.TERRA_BROWN, B.TERRA_RED, B.TERRA_WHITE, B.TERRA_ORANGE, B.TERRA_RED];

// ---------- World ----------
export class World {
  constructor(seed, scene, mats, dim = 'earth') {
    this.seed = seed >>> 0; this.dim = dim;
    this.n1 = new Simplex(this.seed);
    this.n2 = new Simplex((this.seed ^ 0x5bd1e995) >>> 0);
    this.n3 = new Simplex((this.seed ^ 0x2c1b3c6d) >>> 0);
    this.scene = scene; this.mats = mats;
    this.chunks = new Map();
    this.edits = new Map();
    this.remesh = new Set(); // chunks whose mesh is out of date after edits: rebuilt once each by flushRemesh()
    this.pad = new Uint8Array(PL * H);
    this.mask = new Int32Array(H * CS); this.lmask = new Uint16Array(H * CS);
    this.lightV = new Uint8Array(LA * H); this.lightO = new Uint8Array(LA * H); this.lightQ = new Int32Array(LA * H * 2);
    this.renderDist = 4;
    this.lastPC = null; this.genList = []; this.meshList = [];
    this.triangles = 0;
  }

  // --- climate & terrain (deterministic from seed) ---
  temp(x, z) { return this.n2.n2(x / 720 + 31, z / 720 - 17) + this.n3.n2(x / 90, z / 90) * 0.04; }
  humid(x, z) { return this.n1.n2(x / 560 - 200, z / 560 + 400) + this.n3.n2(x / 70 + 9, z / 70) * 0.04; }
  biomeAt(x, z) {
    if (this.dim !== 'earth') return this.dim;
    const t = this.temp(x, z), h = this.humid(x, z);
    if (t < -0.36) return 'snowy';
    if (t < -0.12) return 'taiga';
    if (t < 0.28) { if (h < -0.22) return 'plains'; if (h < 0.12) return 'forest'; if (h < 0.34) return 'birch'; return 'swamp'; }
    if (h < -0.12) return t > 0.5 ? 'mesa' : 'desert';
    if (h < 0.24) return 'savanna';
    return 'jungle';
  }
  heightAt(x, z) {
    if (this.dim !== 'earth') return planetHeight(this, x, z);
    const n = this.n1;
    let h = 32 + n.n2(x / 420, z / 420) * 10 + n.n2(x / 110, z / 110) * 7 + n.n2(x / 32, z / 32) * 2.5;
    const m = this.n2.n2(x / 260, z / 260);
    if (m > 0.15) h += (m - 0.15) * (m - 0.15) * 110;
    const t = this.temp(x, z), hu = this.humid(x, z);
    // Swamps sit right at sea level; deserts are gentler; badlands rise into stepped plateaus.
    const sw = ss(0.28, 0.42, hu) * ss(-0.2, -0.1, t) * (1 - ss(0.2, 0.3, t));
    h += (SEA + 0.6 + n.n2(x / 18, z / 18) * 1.4 - h) * sw * 0.85;
    const hot = ss(0.22, 0.34, t) * (1 - ss(-0.2, -0.08, hu));
    h += (34 + n.n2(x / 140, z / 140) * 4 - h) * hot * 0.35;
    const me = ss(0.46, 0.58, t) * (1 - ss(-0.2, -0.08, hu));
    if (me > 0) { const top = h + 10 + n.n2(x / 50, z / 50) * 7; const terr = Math.floor(top / 4) * 4 + Math.min(3, (top % 4) * 0.35); h += (terr - h) * me; }
    const jg = ss(0.26, 0.36, t) * ss(0.2, 0.3, hu);
    h += n.n2(x / 40, z / 40) * 5 * jg;
    return Math.max(4, Math.min(H - 10, Math.floor(h)));
  }
  // Tunnel caves: where two noise "sheets" cross we get long winding tubes.
  isCave(x, y, z) {
    const a = this.n2.n2(x / 42 + y / 31, z / 42 - y / 47), b = this.n3.n2(x / 38 - y / 29, z / 38 + y / 37);
    return a * a + b * b < 0.0055;
  }
  treeAt(x, z) {
    if (nearCrash(this, x, z)) return null;
    // One possible tree per 5x5 cell, at a jittered spot: trunks never crowd each other.
    const C = 5, gx = Math.floor(x / C), gz = Math.floor(z / C), s = this.seed;
    if (x !== gx * C + Math.floor(hash3(gx, 11, gz, s) * C) || z !== gz * C + Math.floor(hash3(gx, 12, gz, s) * C)) return null;
    const b = this.biomeAt(x, z), info = BIOMES[b];
    // Groves and clearings: big soft noise blobs decide where trees gather.
    const grove = this.n1.n2(x / 70 + 300, z / 70 + 300) + this.n3.n2(x / 23, z / 23) * 0.35;
    const k = 0.15 + 1.9 * ss(-0.25, 0.45, grove);
    if (hash3(gx, 13, gz, s) > info.trees * C * C * k) return null;
    if (inVillage(this, x, z)) return null;
    const r = hash3(x, 0, z, s);
    const h = this.heightAt(x, z);
    if (h <= SEA + (b === 'swamp' ? 0 : 1) || h > 58) return null;
    const v = hash3(x, 1, z, this.seed);
    let kind = 'oak';
    if (b === 'forest') kind = v < 0.3 ? 'birch' : v < 0.4 ? 'bigoak' : 'oak';
    else if (b === 'birch') kind = v < 0.85 ? 'birch' : 'oak';
    else if (b === 'taiga' || b === 'snowy' || h > 50) kind = 'spruce';
    else if (b === 'swamp') kind = 'swampoak';
    else if (b === 'savanna') kind = v < 0.8 ? 'acacia' : 'oak';
    else if (b === 'jungle') kind = v < 0.45 ? 'jungle' : v < 0.85 ? 'bush' : 'oak';
    else if (b === 'desert') kind = 'cactus';
    else if (b === 'mesa') kind = 'cactus';
    else if (b === 'plains') kind = v < 0.25 ? 'bigoak' : 'oak';
    return { kind, v, h, b };
  }

  key(cx, cz) { return cx + ',' + cz; }

  generate(cx, cz) {
    if (this.dim !== 'earth') return this.finishChunk(cx, cz, generatePlanet(this, cx, cz));
    const data = new Uint8Array(CS * CS * H);
    const ox = cx * CS, oz = cz * CS, s = this.seed;
    const tops = new Int16Array(CS * CS), biomes = new Array(CS * CS);
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const wx = ox + x, wz = oz + z;
      const h = this.heightAt(wx, wz);
      const b = this.biomeAt(wx, wz);
      tops[z * CS + x] = h; biomes[z * CS + x] = b;
      let top, filler, deep = B.STONE, fillDepth = 3;
      const patch = this.n2.n2(wx / 9, wz / 9);
      if (h < SEA) { top = b === 'swamp' ? B.DIRT : this.n2.n2(wx / 30, wz / 30) > 0.3 ? B.GRAVEL : B.SAND; filler = top; }
      else if (h <= SEA + 1 && b !== 'swamp' && b !== 'snowy' && b !== 'mesa') { top = B.SAND; filler = B.SAND; }
      else if (h >= 62) { top = B.SNOW_BLOCK; filler = B.STONE; }
      else if (h >= 53 && b !== 'desert' && b !== 'mesa') { top = patch > 0.25 && h < 58 ? B.GRASS : B.STONE; filler = B.STONE; }
      else switch (b) {
        case 'desert': top = B.SAND; filler = B.SAND; deep = B.SANDSTONE; fillDepth = 4; break;
        case 'mesa': top = B.RED_SAND; filler = -1; fillDepth = 14; break;
        case 'savanna': top = B.DRY_GRASS; filler = B.DIRT; break;
        case 'jungle': top = B.LUSH_GRASS; filler = B.DIRT; break;
        case 'swamp': top = B.SWAMP_GRASS; filler = B.DIRT; break;
        case 'snowy': top = B.SNOW; filler = B.DIRT; break;
        default: top = B.GRASS; filler = B.DIRT;
      }
      const maxY = Math.max(h, SEA);
      const cold = b === 'snowy';
      for (let y = 0; y <= maxY; y++) {
        let id;
        if (y === 0) id = B.BEDROCK;
        else if (y > h) id = y === SEA && cold ? B.ICE : B.WATER;
        else if (y === h) id = top;
        else if (y >= h - fillDepth) {
          if (filler === -1) id = TERRA[(y + Math.floor(this.n3.n2(wx / 80, wz / 80) * 3) + 64) % TERRA.length];
          else id = y < h - fillDepth + 1 && deep !== B.STONE ? deep : filler;
        } else {
          id = B.STONE;
          const r = hash3(wx, y, wz, s);
          if (r < 0.012) id = B.COAL;
          else if (r < 0.019 && y < 44) id = B.IRON;
          else if (r < 0.0225 && y < 26) id = B.GOLD_ORE;
          else if (r < 0.0245 && y < 14) id = B.DIAMOND_ORE;
          if (b === 'desert' && y > h - 8) id = B.SANDSTONE;
        }
        // Carve caves (never breaking through the sea floor or the top layers).
        if (y > 2 && y < h - 3 && y < SEA + 18 && id !== B.WATER && this.isCave(wx, y, wz)) id = 0;
        data[(y * CS + z) * CS + x] = id;
      }
    }
    // Trees (may overhang from neighbouring columns).
    const put = (x, y, z, id, onlyAir) => {
      if (x < 0 || z < 0 || x >= CS || z >= CS || y < 0 || y >= H) return;
      const i = (y * CS + z) * CS + x;
      if (onlyAir && data[i] && TYPE[data[i]] !== PLANT) return;
      data[i] = id;
    };
    const M = 8;
    for (let tz = -M; tz < CS + M; tz++) for (let tx = -M; tx < CS + M; tx++) {
      const t = this.treeAt(ox + tx, oz + tz);
      if (t) this.growTree(put, tx, t.h, tz, t, ox + tx, oz + tz);
    }
    // Ground plants.
    for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const h = tops[z * CS + x], b = biomes[z * CS + x], info = BIOMES[b];
      if (h < SEA || h >= H - 2) continue;
      const ground = data[(h * CS + z) * CS + x], above = (h + 1) * CS * CS + z * CS + x;
      if (data[above]) continue;
      const wx = ox + x, wz = oz + z, r = hash3(wx, 7, wz, s), r2 = hash3(wx, 9, wz, s);
      const field = Math.max(0.45, 0.95 + this.n3.n2(wx / 18, wz / 18) * 0.7);
      let id = 0;
      if (ground === B.GRASS || ground === B.LUSH_GRASS || ground === B.SWAMP_GRASS || ground === B.DRY_GRASS) {
        const clump = this.n2.n2(wx / 7 + 50, wz / 7 - 50);
        if (r < info.flowers * (clump > 0.35 ? 6 : 0.3)) {
          const fl = b === 'swamp' ? B.FLOWER_BLUE : [B.FLOWER_RED, B.FLOWER_YELLOW, B.FLOWER_WHITE, B.FLOWER_BLUE][Math.floor(r2 * (b === 'birch' ? 4 : 3))];
          id = fl;
        } else if (r < (info.flowers + info.grass) * field) id = b === 'savanna' ? B.DRY_TALL_GRASS : (b === 'taiga' || b === 'jungle') && r2 < 0.45 ? B.FERN : (b === 'forest' || b === 'birch' || b === 'swamp') && r2 < 0.14 ? B.FERN : B.TALL_GRASS;
        else if (b === 'swamp' && r < 0.6 && r2 < 0.05) id = r2 < 0.025 ? B.MUSHROOM_RED : B.MUSHROOM_BROWN;
        else if (r > 0.9995) id = B.PUMPKIN;
        else if (b === 'jungle' && r > 0.997) id = B.MELON;
      } else if ((ground === B.SAND && b === 'desert') || ground === B.RED_SAND) { if (r < 0.012) id = B.DEAD_BUSH; }
      else if (ground === B.SNOW && r < 0.02) id = B.FERN;
      if (id) data[above] = id;
    }
    // Ruins, temples, dungeons, altars and Doom's citadel.
    stampStructures(this, cx, cz, data);
    stampCrash(this, cx, cz, data);
    return this.finishChunk(cx, cz, data);
  }
  // How a chunk looked when the world first made it (no edits): used to repair broken structures.
  pristine(cx, cz) {
    const k = this.key(cx, cz), ed = this.edits.get(k), ch = this.chunks.get(k);
    this.edits.delete(k);
    try { return this.generate(cx, cz).data; }
    finally { if (ed) this.edits.set(k, ed); if (ch) this.chunks.set(k, ch); else this.chunks.delete(k); }
  }
  finishChunk(cx, cz, data) {
    const ed = this.edits.get(this.key(cx, cz));
    if (ed) for (const [i, id] of ed) data[i] = id;
    const ch = { cx, cz, data, mesh: null, wmesh: null, dirty: true };
    this.chunks.set(this.key(cx, cz), ch);
    return ch;
  }

  growTree(put, tx, gy, tz, t, wx, wz) {
    const s = this.seed, rnd = i => hash3(wx, 100 + i, wz, s);
    const blob = (cx, cy, cz, rad, leaf, flat = 1) => {
      for (let dy = -rad; dy <= rad; dy++) for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
        const d = dx * dx + (dy * flat) * (dy * flat) + dz * dz;
        if (d > rad * rad + 0.5 || (d > (rad - 0.5) * (rad - 0.5) && hash3(wx + dx, cy + dy, wz + dz, s) < 0.35)) continue;
        put(cx + dx, cy + dy, cz + dz, leaf, true);
      }
    };
    // Natural canopy: an ellipsoid of leaves with a ragged, gappy outer shell.
    const canopy = (cx, cy, cz, rx, ry, leaf, rag = 0.55) => {
      const R = Math.ceil(Math.max(rx, ry));
      for (let dy = -R; dy <= R; dy++) for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        const d = (dx * dx + dz * dz) / (rx * rx) + (dy * dy) / (ry * ry);
        if (d > 1) continue;
        const n = hash3(wx + (cx - tx) + dx, cy + dy, wz + (cz - tz) + dz, s);
        if (d > 0.55 && n < rag * (d - 0.55) / 0.45) continue;
        if (dy === -R && n < 0.5) continue;              // thinner underside
        put(cx + dx, cy + dy, cz + dz, leaf, true);
      }
    };
    // A limb that climbs outward from the trunk; returns where it ends.
    const limb = (y0, ang, len, log) => {
      const ddx = Math.round(Math.cos(ang)), ddz = Math.round(Math.sin(ang)) || (ddx ? 0 : 1);
      let x = tx, y = y0, z = tz;
      // Step one axis at a time so every log touches the previous one face to face.
      for (let i = 0; i < len; i++) {
        if (ddx) { x += ddx; put(x, y, z, log, false); }
        if (ddz) { z += ddz; put(x, y, z, log, false); }
        if (i % 2 === 1 || i === len - 1) { y++; put(x, y, z, log, false); }
      }
      return [x, y, z];
    };
    const trunk = (h, log) => { for (let y = gy + 1; y <= gy + h; y++) put(tx, y, tz, log, false); put(tx, gy, tz, B.DIRT, false); };
    const classic = (h, log, leaf, wide) => {
      for (let ly = gy + h - 2; ly <= gy + h + 1; ly++) {
        const rad = ly >= gy + h ? 1 : wide;
        for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
          if (Math.abs(dx) === rad && Math.abs(dz) === rad && (rad === 1 ? ly === gy + h + 1 || rnd(dx * 7 + dz + ly) < 0.5 : rnd(dx * 7 + dz + ly) < 0.5)) continue;
          put(tx + dx, ly, tz + dz, leaf, true);
        }
      }
      trunk(h, log);
    };
    switch (t.kind) {
      case 'oak': {
        // Rounded crown on a trunk with two or three limbs, each carrying its own leaf cluster.
        const h = 5 + Math.floor(rnd(1) * 3), n = 2 + (rnd(2) < 0.5 ? 1 : 0), a0 = rnd(3) * Math.PI * 2;
        trunk(h, B.LOG);
        canopy(tx, gy + h, tz, 2.4 + rnd(4) * 0.7, 1.9 + rnd(5) * 0.4, B.LEAVES);
        for (let i = 0; i < n; i++) { const e = limb(gy + h - 2 - (i % 2), a0 + i * (Math.PI * 2 / n) + rnd(6 + i) * 0.8, 2, B.LOG); canopy(e[0], e[1] + 1, e[2], 1.7 + rnd(8 + i) * 0.5, 1.4, B.LEAVES); }
        break;
      }
      case 'birch': {
        // Tall pale trunk, narrow upright crown in two tiers.
        const h = 6 + Math.floor(rnd(1) * 3);
        trunk(h, B.BIRCH_LOG);
        canopy(tx, gy + h - 1, tz, 1.9 + rnd(4) * 0.4, 2.3, B.BIRCH_LEAVES, 0.45);
        canopy(tx, gy + h + 1, tz, 1.3, 1.4, B.BIRCH_LEAVES, 0.3);
        if (rnd(5) < 0.6) { const e = limb(gy + h - 3, rnd(6) * Math.PI * 2, 1, B.BIRCH_LOG); canopy(e[0], e[1], e[2], 1.3, 1.1, B.BIRCH_LEAVES, 0.4); }
        break;
      }
      case 'bigoak': {
        // Old oak: buttressed base, thick limbs spreading wide, a broad layered crown.
        const h = 7 + Math.floor(rnd(1) * 3), n = 3 + (rnd(2) < 0.5 ? 1 : 0), a0 = rnd(3) * Math.PI * 2;
        trunk(h, B.LOG);
        for (const [bx, bz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (rnd(20 + bx * 3 + bz) < 0.6) { put(tx + bx, gy + 1, tz + bz, B.LOG, false); put(tx + bx, gy, tz + bz, B.DIRT, false); }
        canopy(tx, gy + h + 0.5 | 0, tz, 3.3, 2.3, B.LEAVES);
        for (let i = 0; i < n; i++) { const e = limb(gy + h - 4 + (i % 3), a0 + i * (Math.PI * 2 / n) + rnd(6 + i) * 0.6, 3, B.LOG); canopy(e[0], e[1] + 1, e[2], 2.2 + rnd(8 + i) * 0.4, 1.6, B.LEAVES); }
        break;
      }
      case 'swampoak': {
        const h = 4 + Math.floor(rnd(1) * 2);
        for (let ly = gy + h - 1; ly <= gy + h + 1; ly++) {
          const rad = ly === gy + h + 1 ? 2 : 3;
          for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
            if (Math.abs(dx) === rad && Math.abs(dz) === rad) continue;
            put(tx + dx, ly, tz + dz, B.LEAVES, true);
            // Hanging leaves droop from the edges like moss.
            if (ly === gy + h - 1 && (Math.abs(dx) === rad || Math.abs(dz) === rad) && rnd(dx * 13 + dz) < 0.35) { put(tx + dx, ly - 1, tz + dz, B.LEAVES, true); if (rnd(dx + dz * 5) < 0.5) put(tx + dx, ly - 2, tz + dz, B.LEAVES, true); }
          }
        }
        trunk(h, B.LOG);
        break;
      }
      case 'spruce': {
        const h = 7 + Math.floor(rnd(1) * 4);
        put(tx, gy + h + 1, tz, B.SPRUCE_LEAVES, true);
        let rad = 0;
        for (let ly = gy + h; ly >= gy + 3; ly--) {
          rad = (gy + h - ly) % 3 === 0 ? Math.max(1, rad - 1) : Math.min(3, rad + 1);
          if (ly === gy + h) rad = 1;
          for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
            if (Math.abs(dx) + Math.abs(dz) > rad + (rad > 1 ? 1 : 0)) continue;
            put(tx + dx, ly, tz + dz, B.SPRUCE_LEAVES, true);
          }
        }
        trunk(h, B.SPRUCE_LOG);
        if (t.b === 'snowy') put(tx, gy + h + 2, tz, B.SNOW_BLOCK, true);
        break;
      }
      case 'jungle': {
        const h = 9 + Math.floor(rnd(1) * 6);
        blob(tx, gy + h, tz, 3, B.JUNGLE_LEAVES, 2);
        blob(tx, gy + h + 1, tz, 2, B.JUNGLE_LEAVES, 2);
        if (rnd(4) < 0.7) { const dx = rnd(5) < 0.5 ? -1 : 1; put(tx + dx, gy + h - 4, tz, B.JUNGLE_LOG, false); blob(tx + dx * 2, gy + h - 4, tz, 2, B.JUNGLE_LEAVES, 2); }
        trunk(h, B.JUNGLE_LOG);
        break;
      }
      case 'bush': blob(tx, gy + 1, tz, 2, B.JUNGLE_LEAVES, 1.6); put(tx, gy + 1, tz, B.JUNGLE_LOG, false); break;
      case 'acacia': {
        const h = 4 + Math.floor(rnd(1) * 2), dx = rnd(2) < 0.5 ? -1 : 1, dz = rnd(3) < 0.5 ? -1 : 1;
        for (let y = gy + 1; y <= gy + h - 2; y++) put(tx, y, tz, B.ACACIA_LOG, false);
        let x = tx, z = tz, y = gy + h - 2;
        // Leaning trunk, built as a connected staircase, ending in a wide flat umbrella crown.
        for (let i = 0; i < 3; i++) {
          x += dx; put(x, y, z, B.ACACIA_LOG, false);
          if (i === 1) { z += dz; put(x, y, z, B.ACACIA_LOG, false); }
          y++; put(x, y, z, B.ACACIA_LOG, false);
        }
        canopy(x, y + 1, z, 3.3, 1.1, B.ACACIA_LEAVES, 0.5);
        canopy(x, y + 2, z, 1.8, 0.9, B.ACACIA_LEAVES, 0.3);
        put(tx, gy, tz, B.DIRT, false);
        break;
      }
      case 'cactus': { const h = 1 + Math.floor(rnd(1) * 3); for (let y = gy + 1; y <= gy + h; y++) put(tx, y, tz, B.CACTUS, false); break; }
    }
  }

  getBlock(x, y, z) {
    if (y < 0) return B.BEDROCK;
    if (y >= H) return 0;
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS);
    const ch = this.chunks.get(cx + ',' + cz);
    if (!ch) return 0;
    return ch.data[(y * CS + (z - cz * CS)) * CS + (x - cx * CS)];
  }
  isLoaded(x, z) { return this.chunks.has(Math.floor(x / CS) + ',' + Math.floor(z / CS)); }
  isSolid(x, y, z) { return SOLID[this.getBlock(x, y, z)] === 1; }

  setBlock(x, y, z, id) {
    if (y < 0 || y >= H) return false;
    const cx = Math.floor(x / CS), cz = Math.floor(z / CS);
    const lx = x - cx * CS, lz = z - cz * CS, idx = (y * CS + lz) * CS + lx;
    const k = this.key(cx, cz);
    let ed = this.edits.get(k);
    if (!ed) { ed = new Map(); this.edits.set(k, ed); }
    ed.set(idx, id);
    const ch = this.chunks.get(k);
    if (!ch) return true;
    const old = ch.data[idx];
    ch.data[idx] = id;
    if (EMIT[old] || EMIT[id]) ch.lamps = undefined;
    // A plant can't float: remove it when the block under it goes.
    if (!SOLID[id] && y + 1 < H && TYPE[ch.data[idx + CS * CS]] === PLANT && ch.data[idx + CS * CS] !== B.WEB) { ch.data[idx + CS * CS] = 0; ed.set(idx + CS * CS, 0); }
    const touch = [[0, 0]], reach = BLOCKS[id] && BLOCKS[id].emissive || BLOCKS[old] && BLOCKS[old].emissive ? LR : 0;
    if (lx <= reach) touch.push([-1, 0]); if (lx >= CS - 1 - reach) touch.push([1, 0]);
    if (lz <= reach) touch.push([0, -1]); if (lz >= CS - 1 - reach) touch.push([0, 1]);
    if (touch.length === 3) touch.push([touch[1][0] + touch[2][0], touch[1][1] + touch[2][1]]);
    for (const [dx, dz] of touch) {
      const n = this.chunks.get(this.key(cx + dx, cz + dz));
      if (n) { n.dirty = true; this.remesh.add(n); }
    }
    return true;
  }
  // Rebuild edited chunks: each one once, however many of its blocks changed, nearest first, within a time
  // budget so a huge blast spreads its rebuilds over a few frames instead of freezing one. Call once a frame.
  flushRemesh(px, pz, budgetMs = 5) {
    if (!this.remesh.size) return;
    const list = [...this.remesh];
    if (list.length > 1) { const k = c => (c.cx * CS + 8 - px) ** 2 + (c.cz * CS + 8 - pz) ** 2; list.sort((a, b) => k(a) - k(b)); }
    const t0 = performance.now();
    let done = 0;
    for (const ch of list) {
      if (done && performance.now() - t0 > budgetMs) break;
      this.remesh.delete(ch);
      if (this.chunks.get(this.key(ch.cx, ch.cz)) !== ch || !ch.dirty || !this.canMesh(ch)) continue;
      this.buildMesh(ch); done++;
    }
  }

  serializeEdits() {
    const out = [];
    for (const [k, ed] of this.edits) {
      const [cx, cz] = k.split(',').map(Number);
      for (const [i, id] of ed) out.push(cx * CS + (i & 15), i >> 8, cz * CS + ((i >> 4) & 15), id);
    }
    return out;
  }
  loadEdits(arr) {
    if (!arr) return;
    for (let i = 0; i + 3 < arr.length; i += 4) {
      const x = arr[i], y = arr[i + 1], z = arr[i + 2], id = arr[i + 3];
      const cx = Math.floor(x / CS), cz = Math.floor(z / CS), k = this.key(cx, cz);
      let ed = this.edits.get(k); if (!ed) { ed = new Map(); this.edits.set(k, ed); }
      ed.set((y * CS + (z - cz * CS)) * CS + (x - cx * CS), id);
    }
  }
  applyEdit(x, y, z, id) { return this.setBlock(x, y, z, id); }

  canMesh(ch) {
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++)
      if (!this.chunks.has(this.key(ch.cx + dx, ch.cz + dz))) return false;
    return true;
  }

  buildMesh(ch) {
    const P = this.pad;
    for (let dz = -1; dz <= CS; dz++) for (let dx = -1; dx <= CS; dx++) {
      const ncx = ch.cx + (dx < 0 ? -1 : dx >= CS ? 1 : 0), ncz = ch.cz + (dz < 0 ? -1 : dz >= CS ? 1 : 0);
      const src = (ncx === ch.cx && ncz === ch.cz) ? ch : this.chunks.get(this.key(ncx, ncz));
      const lx = (dx + CS) % CS, lz = (dz + CS) % CS, base = (dz + 1) * PW + (dx + 1);
      if (!src) { for (let y = 0; y < H; y++) P[y * PL + base] = B.STONE; continue; }
      const sd = src.data;
      for (let y = 0; y < H; y++) P[y * PL + base] = sd[(y * CS + lz) * CS + lx];
    }
    const get = (x, y, z) => (y < 0 ? B.BEDROCK : y >= H ? 0 : P[y * PL + (z + 1) * PW + x + 1]);
    const lit = this.computeLight(ch), LV = this.lightV, LO = this.lightO, lmask = this.lmask, lt = [0, 0, 0, 0];
    const lget = (x, y, z) => (y < 0 || y >= H ? 0 : LV[(y * LW + z + LR) * LW + x + LR]);
    const lopq = (x, y, z) => (y < 0 || y >= H ? 1 : LO[(y * LW + z + LR) * LW + x + LR]);
    // Smooth light at a face corner: average of the open cells around it in front of the face.
    const lcorner = (du, dv) => {
      let s = 0, c = 0;
      for (const [a, bb] of [[0, 0], [du, 0], [0, dv], [du, dv]]) {
        q[u_] = qb[u_] + a; q[v_] = qb[v_] + bb; q[d_] = qb[d_];
        if (a === 0 && bb === 0 || !lopq(q[0], q[1], q[2])) { s += lget(q[0], q[1], q[2]); c++; }
      }
      return Math.round(s / c);
    };
    const qb = [0, 0, 0]; let u_ = 0, v_ = 0, d_ = 0;
    const op = new Builder(), wt = new Builder();
    const dims = [CS, H, CS], pos = [0, 0, 0], q = [0, 0, 0], mask = this.mask, ao = [3, 3, 3, 3];
    for (let d = 0; d < 3; d++) {
      const u = (d + 1) % 3, v = (d + 2) % 3, nu = dims[u], nv = dims[v];
      const occ = (du, dv) => { q[u] = pos[u] + du; q[v] = pos[v] + dv; return OPQ[get(q[0], q[1], q[2])]; };
      for (const dir of [1, -1]) {
        for (let s = 0; s < dims[d]; s++) {
          let n = 0, any = false;
          for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++, n++) {
            pos[d] = s; pos[u] = i; pos[v] = j;
            const a = get(pos[0], pos[1], pos[2]);
            if (a === 0 || TYPE[a] === PLANT || TYPE[a] === SHAPE) { mask[n] = 0; continue; }
            q[0] = pos[0]; q[1] = pos[1]; q[2] = pos[2]; q[d] += dir;
            const nb = get(q[0], q[1], q[2]);
            if (!visible(a, nb)) { mask[n] = 0; continue; }
            const blk = BLOCKS[a];
            const tile = d === 1 ? (dir > 0 ? blk.top : blk.bottom) : blk.side;
            let a0 = 3, a1 = 3, a2 = 3, a3 = 3;
            const liquid = TYPE[a] === LIQUID;
            if (!blk.emissive && !liquid && TYPE[a] !== TRANSLUCENT) {
              const sum = occ(-1, 0), sup = occ(1, 0), svm = occ(0, -1), svp = occ(0, 1);
              a0 = aoV(sum, svm, occ(-1, -1)); a1 = aoV(sup, svm, occ(1, -1));
              a2 = aoV(sup, svp, occ(1, 1)); a3 = aoV(sum, svp, occ(-1, 1));
            }
            if (liquid && d === 1 && dir > 0) { emitWaterTop(wt, pos[0], pos[1], pos[2], tile, get(pos[0], pos[1] + 1, pos[2]) !== B.WATER ? 0.12 : 0, get); mask[n] = 0; continue; }
            let lk = 0;
            if (lit && !blk.emissive) {
              qb[0] = q[0]; qb[1] = q[1]; qb[2] = q[2]; u_ = u; v_ = v; d_ = d;
              lk = lcorner(-1, -1) | (lcorner(1, -1) << 4) | (lcorner(1, 1) << 8) | (lcorner(-1, 1) << 12);
            }
            lmask[n] = lk;
            const flag = blk.emissive ? 5 : liquid ? (d === 1 && dir > 0 ? 4 : 6) : IS_LEAVES(a) ? 1 : (d === 1 && dir > 0 && GRASSY.has(a)) ? 7 : 0;
            mask[n] = (tile + 1) | (a0 << 8) | (a1 << 10) | (a2 << 12) | (a3 << 14) |
              ((liquid || TYPE[a] === TRANSLUCENT ? 1 : 0) << 16) | (flag << 17) |
              ((liquid && (d !== 1 || dir > 0) && get(pos[0], pos[1] + 1, pos[2]) !== B.WATER ? 1 : 0) << 20) |
              ((!liquid && nb === B.WATER ? 1 : 0) << 21);   // this face is under water
            any = true;
          }
          if (!any) continue;
          for (let j = 0; j < nv; j++) {
            for (let i = 0; i < nu;) {
              n = j * nu + i;
              const k = mask[n];
              if (!k) { i++; continue; }
              ao[0] = (k >> 8) & 3; ao[1] = (k >> 10) & 3; ao[2] = (k >> 12) & 3; ao[3] = (k >> 14) & 3;
              const lk = lmask[n];
              lt[0] = lk & 15; lt[1] = (lk >> 4) & 15; lt[2] = (lk >> 8) & 15; lt[3] = (lk >> 12) & 15;
              const uni = ao[0] === ao[1] && ao[1] === ao[2] && ao[2] === ao[3] && lt[0] === lt[1] && lt[1] === lt[2] && lt[2] === lt[3];
              let w = 1, h = 1;
              if (uni) {
                while (i + w < nu && mask[n + w] === k && lmask[n + w] === lk) w++;
                outer: while (j + h < nv) {
                  for (let kk = 0; kk < w; kk++) if (mask[n + kk + h * nu] !== k || lmask[n + kk + h * nu] !== lk) break outer;
                  h++;
                }
              }
              const p = [0, 0, 0]; p[d] = s + (dir > 0 ? 1 : 0); p[u] = i; p[v] = j;
              emitQuad((k >> 16) & 1 ? wt : op, d, dir, p[0], p[1], p[2], w, h, (k & 255) - 1, ao, (k >> 17) & 7, (k >> 20) & 1 ? 0.12 : 0, 0, lk ? lt : null, (k >> 21) & 1);
              for (let hh = 0; hh < h; hh++) for (let kk = 0; kk < w; kk++) mask[n + kk + hh * nu] = 0;
              i += w;
            }
          }
        }
      }
    }
    // Plants (crossed quads).
    const D = ch.data;
    for (let y = 0; y < H; y++) for (let z = 0; z < CS; z++) for (let x = 0; x < CS; x++) {
      const id = D[(y * CS + z) * CS + x];
      if (id && TYPE[id] === SHAPE) { emitBoxes(op, x, y, z, BLOCKS[id], lit ? lget(x, y, z) : 0); continue; }
      if (!id || (TYPE[id] !== PLANT && !GRASSY.has(id))) continue;
      _pl = lit ? lget(x, GRASSY.has(id) ? y + 1 : y, z) : 0;
      if (id && GRASSY.has(id) && y + 1 < H && D[((y + 1) * CS + z) * CS + x] === 0) emitBlades(op, x, y + 1, z, BLOCKS[id === B.DRY_GRASS ? B.DRY_TALL_GRASS : B.TALL_GRASS].side, ch.cx * CS + x, ch.cz * CS + z);
      if (id && TYPE[id] === PLANT) { if (TUFTS.has(id)) emitTuft(op, x, y, z, BLOCKS[id].side, ch.cx * CS + x, ch.cz * CS + z); else emitCross(op, x, y, z, BLOCKS[id].side); }
    }
    _pl = 0;
    this.setMesh(ch, 'mesh', op.geometry(), this.mats.opaque, 0);
    this.setMesh(ch, 'wmesh', wt.geometry(), this.mats.water, 1);
    ch.dirty = false;
  }

  // Flood-fill lamp light (12 at a glowing block, -1 per step, stopped by opaque blocks) over this chunk plus LR
  // blocks around it. Returns false (and skips the work) when no glowing block is in range.
  computeLight(ch) {
    const L = this.lightV, O = this.lightO, Q = this.lightQ, QN = Q.length;
    // Quick out: count glowing blocks per chunk once (recounted after edits) and skip if none are near.
    let near = 0;
    for (let ncz = -1; ncz <= 1 && !near; ncz++) for (let ncx = -1; ncx <= 1; ncx++) {
      const c = this.chunks.get(this.key(ch.cx + ncx, ch.cz + ncz));
      if (!c) continue;
      if (c.lamps === undefined) { let n = 0; const d = c.data; for (let i = 0; i < d.length; i++) n += EMIT[d[i]]; c.lamps = n; }
      if (c.lamps) { near = 1; break; }
    }
    if (!near) return false;
    let qn = 0;
    for (let ncz = -1; ncz <= 1; ncz++) for (let ncx = -1; ncx <= 1; ncx++) {
      const src = this.chunks.get(this.key(ch.cx + ncx, ch.cz + ncz)), sd = src && src.data;
      const x0 = Math.max(0, -LR - ncx * CS), x1 = Math.min(CS, CS + LR - ncx * CS);
      const z0 = Math.max(0, -LR - ncz * CS), z1 = Math.min(CS, CS + LR - ncz * CS);
      if (x0 >= x1 || z0 >= z1) continue;
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
        const base = (z + ncz * CS + LR) * LW + x + ncx * CS + LR;
        for (let y = 0; y < H; y++) {
          const id = sd ? sd[(y * CS + z) * CS + x] : B.STONE, i = y * LA + base;
          O[i] = OPQ[id]; L[i] = 0;
          if (EMIT[id]) { L[i] = 12; Q[qn++] = i; }
        }
      }
    }
    if (!qn) return false;
    for (let head = 0; head < qn; head++) {
      const i = Q[head], l = L[i] - 1;
      if (l <= 0) continue;
      const x = i % LW, z = ((i / LW) | 0) % LW, y = (i / LA) | 0;
      if (x > 0 && !O[i - 1] && L[i - 1] < l) { L[i - 1] = l; if (qn < QN) Q[qn++] = i - 1; }
      if (x < LW - 1 && !O[i + 1] && L[i + 1] < l) { L[i + 1] = l; if (qn < QN) Q[qn++] = i + 1; }
      if (z > 0 && !O[i - LW] && L[i - LW] < l) { L[i - LW] = l; if (qn < QN) Q[qn++] = i - LW; }
      if (z < LW - 1 && !O[i + LW] && L[i + LW] < l) { L[i + LW] = l; if (qn < QN) Q[qn++] = i + LW; }
      if (y > 0 && !O[i - LA] && L[i - LA] < l) { L[i - LA] = l; if (qn < QN) Q[qn++] = i - LA; }
      if (y < H - 1 && !O[i + LA] && L[i + LA] < l) { L[i + LA] = l; if (qn < QN) Q[qn++] = i + LA; }
    }
    return true;
  }

  setMesh(ch, slot, geo, mat, order) {
    const old = ch[slot];
    if (old) { this.triangles -= old.geometry.index.count / 3; this.scene.remove(old); old.geometry.dispose(); ch[slot] = null; }
    if (!geo) return;
    const m = new THREE.Mesh(geo, mat);
    m.position.set(ch.cx * CS, 0, ch.cz * CS);
    m.matrixAutoUpdate = false; m.updateMatrix();
    m.renderOrder = order;
    if (slot === 'mesh') m.layers.enable(1);
    this.triangles += geo.index.count / 3;
    this.scene.add(m);
    ch[slot] = m;
  }

  unload(ch) {
    this.setMesh(ch, 'mesh', null); this.setMesh(ch, 'wmesh', null);
    this.chunks.delete(this.key(ch.cx, ch.cz));
  }

  dispose() { for (const ch of [...this.chunks.values()]) this.unload(ch); }

  // Stream chunks around the player within a time budget (ms).
  update(px, pz, budgetMs = 6) {
    const pcx = Math.floor(px / CS), pcz = Math.floor(pz / CS), R = this.renderDist;
    const pk = pcx + ',' + pcz + ',' + R;
    if (pk !== this.lastPC) {
      this.lastPC = pk;
      const gen = [], mesh = [];
      for (let dz = -R - 1; dz <= R + 1; dz++) for (let dx = -R - 1; dx <= R + 1; dx++) {
        const d2 = dx * dx + dz * dz;
        if (d2 <= (R + 1.5) * (R + 1.5)) gen.push([pcx + dx, pcz + dz, d2]);
        if (d2 <= (R + 0.5) * (R + 0.5)) mesh.push([pcx + dx, pcz + dz, d2]);
      }
      gen.sort((a, b) => a[2] - b[2]); mesh.sort((a, b) => a[2] - b[2]);
      this.genList = gen; this.meshList = mesh;
      const lim = (R + 2.5) * (R + 2.5);
      for (const ch of [...this.chunks.values()]) {
        const dx = ch.cx - pcx, dz = ch.cz - pcz;
        if (dx * dx + dz * dz > lim) this.unload(ch);
      }
      this.meshSet = new Set(mesh.map(m => m[0] + ',' + m[1]));
      for (const ch of this.chunks.values()) {
        const inRange = this.meshSet.has(this.key(ch.cx, ch.cz));
        if (!inRange && (ch.mesh || ch.wmesh)) { this.setMesh(ch, 'mesh', null); this.setMesh(ch, 'wmesh', null); ch.dirty = true; }
      }
    }
    const t0 = performance.now();
    let pending = 0;
    for (const [cx, cz] of this.genList) {
      if (this.chunks.has(cx + ',' + cz)) continue;
      if (performance.now() - t0 > budgetMs) { pending++; break; }
      this.generate(cx, cz);
    }
    for (const [cx, cz] of this.meshList) {
      const ch = this.chunks.get(cx + ',' + cz);
      if (!ch || !ch.dirty || !this.canMesh(ch)) { if (!ch || ch.dirty) pending++; continue; }
      if (performance.now() - t0 > budgetMs) { pending++; break; }
      this.buildMesh(ch);
    }
    return pending;
  }

  readyAround(px, pz) {
    const pcx = Math.floor(px / CS), pcz = Math.floor(pz / CS);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const ch = this.chunks.get(this.key(pcx + dx, pcz + dz));
      if (!ch || ch.dirty) return false;
    }
    return true;
  }

  raycast(o, d, maxD, liquids = false) {
    let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
    const sx = d.x > 0 ? 1 : -1, sy = d.y > 0 ? 1 : -1, sz = d.z > 0 ? 1 : -1;
    const tdx = d.x !== 0 ? Math.abs(1 / d.x) : Infinity, tdy = d.y !== 0 ? Math.abs(1 / d.y) : Infinity, tdz = d.z !== 0 ? Math.abs(1 / d.z) : Infinity;
    let tmx = d.x !== 0 ? (d.x > 0 ? x + 1 - o.x : o.x - x) * tdx : Infinity;
    let tmy = d.y !== 0 ? (d.y > 0 ? y + 1 - o.y : o.y - y) * tdy : Infinity;
    let tmz = d.z !== 0 ? (d.z > 0 ? z + 1 - o.z : o.z - z) * tdz : Infinity;
    let nx = 0, ny = 0, nz = 0, t = 0;
    while (t <= maxD) {
      const id = this.getBlock(x, y, z);
      // Thin blocks (doors, ladders...) only count where the ray really meets one of their boxes.
      if (id && (liquids || TYPE[id] !== LIQUID) && (TYPE[id] !== SHAPE || rayHitsBoxes(o, d, x, y, z, BLOCKS[id].boxes))) return { x, y, z, nx, ny, nz, id, t };
      if (tmx < tmy && tmx < tmz) { x += sx; t = tmx; tmx += tdx; nx = -sx; ny = 0; nz = 0; }
      else if (tmy < tmz) { y += sy; t = tmy; tmy += tdy; nx = 0; ny = -sy; nz = 0; }
      else { z += sz; t = tmz; tmz += tdz; nx = 0; ny = 0; nz = -sz; }
    }
    return null;
  }

  clearAround(x, z, r) {
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) if (this.treeAt(x + dx, z + dz)) return false;
    return true;
  }
  findSpawn() {
    if (this.dim !== 'earth') return planetSpawn();
    for (let r = 0; r < 400; r += 8) {
      for (let a = 0; a < 8; a++) {
        const x = Math.round(Math.cos(a * Math.PI / 4) * r) + 8, z = Math.round(Math.sin(a * Math.PI / 4) * r) + 8;
        const h = this.heightAt(x, z);
        if (h > SEA + 1 && h < 54 && this.clearAround(x, z, 4)) return { x: x + 0.5, y: h + 1, z: z + 0.5 };
        if (r === 0) break;
      }
    }
    return { x: 8.5, y: this.heightAt(8, 8) + 2, z: 8.5 };
  }
}
export { OPAQUE };
