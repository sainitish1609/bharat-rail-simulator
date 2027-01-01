// The film stage of the Realistic look: takes over drawing from React Three Fiber
// (a useFrame with a positive priority) and runs, in this order:
//   0 planar reflection  the station mirrored in the wet platform (PlatformMirror)
//   1 the world          into a half-float (HDR) picture with 4× MSAA and its depth
//   2 ambient occlusion  soft contact shadows from the depth, half size
//   3 light shafts       sun light scattered in the dusty air, quarter size
//   4 bloom              lamps, signals and the low sun glow, 5 halvings
//   5 the grade          exposure, ACES film curve, colour grade, vignette, grain
// Which steps run is the preset's `fx` object (gameConfig QUALITY_PRESETS).
// Cost: ~16 full-screen passes, most of them small; no extra scene draws except
// the mirror (about the scene's draw calls again, only near a station).
import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { envState } from '../../world/environment.js';
import { game } from '../../state/gameStore.js';
import { sceneRefs } from '../../state/sceneRefs.js';
import { reversedDepth } from '../../state/renderCaps.js';
import { renderMirror, disposeMirror } from './platformMirror.js';

const FS_VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const DEPTH = (rev) => /* glsl */ `
uniform highp sampler2D tDepth;
uniform vec4 uProj; // P00, P11, P22, P32
uniform vec2 uOff;  // P02, P12
uniform float uFar;
float viewZ(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  ${rev ? 'return -uProj.w / (d + uProj.z);' : 'return 1.0 - exp2(d * log2(uFar + 1.0));'}
}
bool isSky(vec2 uv) { float d = texture2D(tDepth, uv).x; return ${rev ? 'd < 2e-9' : 'd > 0.99999'}; }
vec3 viewPos(vec2 uv) {
  float z = viewZ(uv);
  return vec3(((uv * 2.0 - 1.0) + uOff) * -z / uProj.xy, z);
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }`;

const AO_FRAG = (rev) => /* glsl */ `
varying vec2 vUv;
uniform vec2 uTexel;
${DEPTH(rev)}
void main() {
  if (isSky(vUv)) { gl_FragColor = vec4(1.0); return; }
  vec3 p = viewPos(vUv);
  if (-p.z > 320.0) { gl_FragColor = vec4(1.0); return; }
  vec3 r = viewPos(vUv + vec2(uTexel.x, 0.0)) - p, l = p - viewPos(vUv - vec2(uTexel.x, 0.0));
  vec3 u = viewPos(vUv + vec2(0.0, uTexel.y)) - p, d = p - viewPos(vUv - vec2(0.0, uTexel.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  // Visibility bitmask (Therrien, Levesque, Gilet 2023, arXiv 2301.11376): each slice of the half sphere is 32 sectors, and a
  // sample hides only the sectors between its front and its back. Thin things (wires, posts, rails) no longer cast fat halos.
  vec3 V = normalize(-p);
  float R = min(2.6, 0.2 - p.z * 0.26); // smaller close up: in a cab or coach every wall is near
  float px = min(R * uProj.y * 0.5 / -p.z, 0.16);
  float thick = R * 0.35;
  float j = ign(gl_FragCoord.xy + 17.0);
  float occ = 0.0;
  for (int k = 0; k < 2; k++) {
    float th = (ign(gl_FragCoord.xy) + float(k)) * 1.5708;
    vec2 w = vec2(cos(th), sin(th));
    vec3 D = vec3(w, 0.0);
    vec3 O = D - V * dot(D, V);
    vec3 A = normalize(cross(D, V));
    vec3 pn = n - A * dot(n, A);
    float pl = length(pn) + 1e-5;
    float na = sign(dot(O, pn)) * acos(clamp(dot(pn, V) / pl, -1.0, 1.0));
    uint bits = 0u;
    for (int i = 0; i < 8; i++) {
      float s = i < 4 ? -1.0 : 1.0;
      float t = (float(i % 4) + j) / 4.0;
      vec2 q = vUv + s * w * (t * t * px + uTexel.y * 1.5) * vec2(uTexel.x / uTexel.y, 1.0);
      if (isSky(q)) continue;
      vec3 v = viewPos(q) - p;
      float len = length(v);
      if (len > R * 1.6) continue;
      vec2 fb = vec2(acos(clamp(dot(v / len, V), -1.0, 1.0)), acos(clamp(dot(normalize(v - V * thick), V), -1.0, 1.0)));
      fb = clamp((s * fb - na + 1.5708) / 3.1416, 0.0, 1.0);
      if (s < 0.0) fb = fb.yx;
      uint from = uint(min(fb.x * 32.0 + 0.6, 31.0));
      uint n32 = uint(max(0.0, floor((fb.y - fb.x) * 32.0)));
      if (n32 > 0u) bits |= (0xFFFFFFFFu >> (32u - min(n32, 32u))) << from;
    }
    bits = bits - ((bits >> 1u) & 0x55555555u); // count the hidden sectors
    bits = (bits & 0x33333333u) + ((bits >> 2u) & 0x33333333u);
    occ += float((((bits + (bits >> 4u)) & 0x0F0F0F0Fu) * 0x01010101u) >> 24u) / 32.0 * 0.5;
  }
  occ *= 1.35;
  float ao = clamp(1.0 - occ, 0.0, 1.0);
  gl_FragColor = vec4(mix(ao, 1.0, smoothstep(160.0, 320.0, -p.z)), clamp(-p.z / 320.0, 0.0, 1.0), 0.0, 1.0);
}`;

const AO_BLUR = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap; uniform vec2 uDir;
void main() {
  vec2 c = texture2D(tMap, vUv).rg;
  float s = c.r, w = 1.0;
  for (int i = -4; i <= 4; i++) {
    if (i == 0) continue;
    vec2 t = texture2D(tMap, vUv + uDir * float(i)).rg;
    float k = exp(-float(i * i) * 0.09) * max(0.0, 1.0 - abs(t.g - c.g) * 320.0 / (0.25 + c.g * 14.0));
    s += t.r * k; w += k;
  }
  gl_FragColor = vec4(s / w, c.g, 0.0, 1.0);
}`;

const RAY_FRAG = (rev) => /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap; uniform vec2 uSun; uniform float uAspect;
${DEPTH(rev)}
void main() {
  // march from this pixel to the sun; only open sky lets light through, so roofs, trains and trees cut shafts
  vec2 st = (uSun - vUv) * 0.92 / 40.0;
  vec2 p = vUv + st * ign(gl_FragCoord.xy);
  vec3 sum = vec3(0.0); float w = 1.0;
  for (int i = 0; i < 40; i++) {
    if (p.x > 0.0 && p.x < 1.0 && p.y > 0.0 && p.y < 1.0 && isSky(p)) {
      vec3 c = min(texture2D(tMap, p).rgb, vec3(6.0));
      vec2 q = (p - uSun) * vec2(uAspect, 1.0);
      sum += c * w * exp(-dot(q, q) * 7.0);
    }
    w *= 0.968; p += st;
  }
  vec2 far = (vUv - uSun) * vec2(uAspect, 1.0);
  gl_FragColor = vec4(sum / 40.0 * exp(-dot(far, far) * 2.6), 1.0); // soft round fall-off, no streaks across the picture
}`;

const BRIGHT = /* glsl */ `
varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel; uniform float uKnee;
void main() {
  vec3 s = vec3(0.0); float w = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i % 2 == 0 ? -0.5 : 0.5, i < 2 ? -0.5 : 0.5);
    vec3 c = min(texture2D(tMap, vUv + o * uTexel).rgb, vec3(24.0));
    float l = max(c.r, max(c.g, c.b));
    float k = 1.0 / (1.0 + l); // a single glinting pixel must not flicker
    s += c * smoothstep(uKnee, uKnee * 2.2, l) * k; w += k;
  }
  gl_FragColor = vec4(s / w, 1.0);
}`;
const DOWN = /* glsl */ `
varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel;
void main() {
  vec3 c = texture2D(tMap, vUv).rgb * 4.0;
  c += texture2D(tMap, vUv + uTexel).rgb + texture2D(tMap, vUv - uTexel).rgb;
  c += texture2D(tMap, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture2D(tMap, vUv + vec2(-uTexel.x, uTexel.y)).rgb;
  gl_FragColor = vec4(c / 8.0, 1.0);
}`;
const UP = /* glsl */ `
varying vec2 vUv; uniform sampler2D tMap; uniform sampler2D tAdd; uniform vec2 uTexel; uniform float uMix;
void main() {
  vec3 c = texture2D(tMap, vUv).rgb * 4.0;
  c += (texture2D(tMap, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tMap, vUv - vec2(uTexel.x, 0.0)).rgb + texture2D(tMap, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tMap, vUv - vec2(0.0, uTexel.y)).rgb) * 2.0;
  c += texture2D(tMap, vUv + uTexel).rgb + texture2D(tMap, vUv - uTexel).rgb + texture2D(tMap, vUv + vec2(uTexel.x, -uTexel.y)).rgb + texture2D(tMap, vUv + vec2(-uTexel.x, uTexel.y)).rgb;
  gl_FragColor = vec4(texture2D(tAdd, vUv).rgb + c / 16.0 * uMix, 1.0);
}`;

/**
 * Cab view: what a film camera's open shutter does to the passing world. Each pixel looks up where it was one frame ago (from its
 * depth) and is averaged along that path. Anything nearer than a few metres is the cab itself and stays sharp.
 */
const MOTION_FRAG = (rev) => /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap;
uniform mat4 uPrev;
uniform float uShutter;
${DEPTH(rev)}
void main() {
  vec4 here = texture2D(tMap, vUv);
  float z = -viewZ(vUv);
  float k = smoothstep(4.0, 7.0, z);
  if (k <= 0.0 || isSky(vUv)) { gl_FragColor = here; return; }
  vec4 was = uPrev * vec4(viewPos(vUv), 1.0);
  vec2 v = (vUv - (was.xy / was.w * 0.5 + 0.5)) * uShutter * k;
  float len = length(v);
  if (len < 0.0006) { gl_FragColor = here; return; }
  v *= min(1.0, 0.03 / len);
  float j = ign(gl_FragCoord.xy) - 0.5;
  vec3 sum = here.rgb;
  float n = 1.0;
  for (int i = 0; i < 8; i++) {
    vec2 q = vUv + v * ((float(i) + 0.5 + j) / 8.0 - 0.5);
    float w = step(4.0, -viewZ(q));
    sum += texture2D(tMap, q).rgb * w;
    n += w;
  }
  gl_FragColor = vec4(sum / n, 1.0);
}`;

const GRADE = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tMap, tAo, tRays, tBloom;
uniform vec2 uTexel;
uniform float uExposure, uAo, uRays, uBloom, uTime, uNight, uAspect, uWarm;
uniform vec3 uRayColor;
vec3 aces(vec3 c) { // the ACES film curve (Hill fit), as three.js uses it
  const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  c = A * (c / 0.6);
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  return clamp(B * c, 0.0, 1.0);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 c = (vUv - 0.5) * vec2(uAspect, 1.0);
  float r2 = dot(c, c);
  vec3 col = texture2D(tMap, vUv).rgb;
  // a touch of lens colour fringe in the far corners only
  vec2 ca = (vUv - 0.5) * r2 * 0.0005;
  col.r = texture2D(tMap, vUv + ca).r; col.b = texture2D(tMap, vUv - ca).b;
  // light sharpening: MSAA plus a resize leaves the picture soft
  vec3 blur = (texture2D(tMap, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tMap, vUv - vec2(uTexel.x, 0.0)).rgb + texture2D(tMap, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tMap, vUv - vec2(0.0, uTexel.y)).rgb) * 0.25;
  col = max(vec3(0.0), col + clamp(col - blur, -0.12, 0.12) * 0.35);
  float ao = mix(1.0, texture2D(tAo, vUv).r, uAo);
  col *= mix(vec3(ao), pow(vec3(ao), vec3(0.86, 1.0, 1.08)), 0.6); // occlusion keeps a little warm bounce
  col += texture2D(tRays, vUv).rgb * uRayColor * uRays;
  col += texture2D(tBloom, vUv).rgb * uBloom;
  col = aces(col * uExposure);
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  // grade, measured against photos of the Telangana country: weak colours come up, strong ones are held back (real pictures have
  // a wide spread of colour but no neon), shade turns cool, sunlit parts warm
  float hi = max(col.r, max(col.g, col.b));
  float sat = (hi - min(col.r, min(col.g, col.b))) / (hi + 1e-4);
  col = max(vec3(0.0), mix(vec3(l), col, 0.92 + 0.34 * smoothstep(0.06, 0.38, sat) - 0.42 * smoothstep(0.55, 0.95, sat)));
  col *= mix(mix(vec3(0.95, 1.0, 1.07), vec3(1.04, 1.0, 0.94), smoothstep(0.05, 0.65, l)), vec3(1.0), 1.0 - uWarm);
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.18);
  col *= 1.0 - smoothstep(0.25, 1.35, r2) * 0.38;
  col = mix(col * 12.92, 1.055 * pow(max(col, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
  col += (hash(vUv * 917.0 + fract(uTime)) - 0.5) * (0.018 + 0.012 * uNight) * (1.0 - l * 0.6);
  gl_FragColor = vec4(col, 1.0);
}`;

function makePipeline(fx) {
  const rev = reversedDepth();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const pass = (fragmentShader, uniforms) =>
    new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
  const depthU = { tDepth: { value: null }, uProj: { value: new THREE.Vector4() }, uOff: { value: new THREE.Vector2() }, uFar: { value: 1000 } }; // shared
  const texel = () => ({ value: new THREE.Vector2() });
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  white.needsUpdate = black.needsUpdate = true;
  const m = {
    ao: pass(AO_FRAG(rev), { ...depthU, uTexel: texel() }),
    blur: pass(AO_BLUR, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } }),
    motion: pass(MOTION_FRAG(rev), { ...depthU, tMap: { value: null }, uPrev: { value: new THREE.Matrix4() }, uShutter: { value: 0 } }),
    rays: pass(RAY_FRAG(rev), { ...depthU, tMap: { value: null }, uSun: { value: new THREE.Vector2() }, uAspect: { value: 1 } }),
    bright: pass(BRIGHT, { tMap: { value: null }, uTexel: texel(), uKnee: { value: 1 } }),
    down: pass(DOWN, { tMap: { value: null }, uTexel: texel() }),
    up: pass(UP, { tMap: { value: null }, tAdd: { value: null }, uTexel: texel(), uMix: { value: 0.85 } }),
    grade: pass(GRADE, {
      tMap: { value: null }, tAo: { value: white }, tRays: { value: black }, tBloom: { value: black }, uTexel: texel(),
      uExposure: { value: 1 }, uAo: { value: 0 }, uRays: { value: 0 }, uBloom: { value: 0 }, uTime: { value: 0 }, uNight: { value: 0 }, uAspect: { value: 1 }, uWarm: { value: 1 },
      uRayColor: { value: new THREE.Color() },
    }),
  };
  const hdr = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const main = new THREE.WebGLRenderTarget(4, 4, { ...hdr, depthBuffer: true, samples: fx.msaa ?? 4 });
  main.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
  main.depthTexture.format = THREE.DepthFormat;
  const small = () => new THREE.WebGLRenderTarget(4, 4, hdr);
  const ao = [small(), small()];
  const rays = small();
  const moved = small(); // the picture with motion blur
  const prevVP = new THREE.Matrix4();
  const prevAt = new THREE.Vector3();
  const downs = Array.from({ length: 5 }, small);
  const ups = Array.from({ length: 4 }, small);
  const size = new THREE.Vector2();
  const sunV = new THREE.Vector3();
  let w = 0;
  let h = 0;
  const resize = (nw, nh) => {
    w = nw;
    h = nh;
    main.setSize(w, h);
    const half = (n, k) => Math.max(1, Math.ceil(n / k));
    ao.forEach((t) => t.setSize(half(w, 2), half(h, 2)));
    rays.setSize(half(w, 4), half(h, 4));
    moved.setSize(w, h);
    downs.forEach((t, i) => t.setSize(half(w, 2 ** (i + 1)), half(h, 2 ** (i + 1))));
    ups.forEach((t, i) => t.setSize(half(w, 2 ** (i + 1)), half(h, 2 ** (i + 1))));
  };
  const run = (gl, material, target) => {
    quad.material = material;
    gl.setRenderTarget(target);
    gl.render(scene, cam);
  };
  return {
    render(gl, world, camera, time) {
      gl.getDrawingBufferSize(size);
      if (size.x !== w || size.y !== h) resize(size.x, size.y);
      // the world is drawn as plain linear light; the film curve comes last, in `grade`
      if (gl.toneMapping !== THREE.NoToneMapping) gl.toneMapping = THREE.NoToneMapping;
      if (gl.outputColorSpace !== THREE.LinearSRGBColorSpace) gl.outputColorSpace = THREE.LinearSRGBColorSpace;
      const info = gl.info;
      info.autoReset = false; // draw-call counts of the whole frame, not of the last pass
      info.reset();
      if (fx.mirror) renderMirror(gl, world, camera, w, h);
      gl.setRenderTarget(main);
      gl.render(world, camera);
      const P = camera.projectionMatrix.elements;
      depthU.tDepth.value = main.depthTexture;
      depthU.uProj.value.set(P[0], P[5], P[10], P[14]);
      depthU.uOff.value.set(P[8], P[9]);
      depthU.uFar.value = camera.far;
      const auto = gl.autoClear;
      gl.autoClear = false;
      const g = m.grade.uniforms;
      if (fx.ao) {
        m.ao.uniforms.uTexel.value.set(1 / ao[0].width, 1 / ao[0].height);
        run(gl, m.ao, ao[0]);
        m.blur.uniforms.tMap.value = ao[0].texture;
        m.blur.uniforms.uDir.value.set(1 / ao[0].width, 0);
        run(gl, m.blur, ao[1]);
        m.blur.uniforms.tMap.value = ao[1].texture;
        m.blur.uniforms.uDir.value.set(0, 1 / ao[0].height);
        run(gl, m.blur, ao[0]);
        g.tAo.value = ao[0].texture;
        g.uAo.value = fx.ao;
      }
      g.uRays.value = 0;
      if (fx.rays) {
        sunV.copy(envState.sunDir).multiplyScalar(1000).add(camera.position).project(camera);
        camera.getWorldDirection(size3);
        const facing = size3.dot(envState.sunDir);
        const inTunnel = 1 - (sceneRefs.tunnelDark ?? 0);
        const k = fx.rays * Math.min(1, Math.max(0, (facing - 0.25) * 2.2)) * (1 - envState.night * 0.0) * envState.sunVisible * inTunnel * (envState.nightFx > 0 ? 0.15 : 1);
        if (facing > 0.25 && k > 0.01) {
          m.rays.uniforms.tMap.value = main.texture;
          m.rays.uniforms.uSun.value.set(sunV.x * 0.5 + 0.5, sunV.y * 0.5 + 0.5);
          m.rays.uniforms.uAspect.value = w / h;
          run(gl, m.rays, rays);
          g.tRays.value = rays.texture;
          g.uRays.value = k;
          g.uRayColor.value.copy(envState.sunGlow).lerp(HAZE, 0.55);
        }
      }
      if (fx.bloom) {
        m.bright.uniforms.tMap.value = main.texture;
        m.bright.uniforms.uTexel.value.set(1 / w, 1 / h);
        m.bright.uniforms.uKnee.value = 1.15 / Math.max(0.5, gl.toneMappingExposure);
        run(gl, m.bright, downs[0]);
        for (let i = 1; i < 5; i++) {
          m.down.uniforms.tMap.value = downs[i - 1].texture;
          m.down.uniforms.uTexel.value.set(1 / downs[i - 1].width, 1 / downs[i - 1].height);
          run(gl, m.down, downs[i]);
        }
        let from = downs[4];
        for (let i = 3; i >= 0; i--) {
          m.up.uniforms.tMap.value = from.texture;
          m.up.uniforms.tAdd.value = downs[i].texture;
          m.up.uniforms.uTexel.value.set(1 / from.width, 1 / from.height);
          run(gl, m.up, ups[i]);
          from = ups[i];
        }
        g.tBloom.value = from.texture;
        g.uBloom.value = fx.bloom;
      }
      // motion blur, only in the cab (from outside, the player's own train would smear) and never across a camera jump
      let picture = main.texture;
      const step = prevAt.distanceTo(camera.position);
      if (game.cameraMode === 'cab' && !sceneRefs.debugCam && step > 0.05 && step < 4) {
        m.motion.uniforms.tMap.value = main.texture;
        m.motion.uniforms.uPrev.value.multiplyMatrices(prevVP, camera.matrixWorld);
        m.motion.uniforms.uShutter.value = 0.5; // half the frame open, as a film camera
        run(gl, m.motion, moved);
        picture = moved.texture;
      }
      prevVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      prevAt.copy(camera.position);
      g.tMap.value = picture;
      g.uTexel.value.set(1 / w, 1 / h);
      g.uExposure.value = gl.toneMappingExposure;
      g.uTime.value = time;
      g.uNight.value = envState.night;
      g.uWarm.value = 1 - 0.7 * envState.nightFx;
      g.uAspect.value = w / h;
      run(gl, m.grade, null);
      gl.autoClear = auto;
    },
    dispose() {
      for (const t of [main, moved, ...ao, rays, ...downs, ...ups]) t.dispose();
      main.depthTexture.dispose();
      Object.values(m).forEach((x) => x.dispose());
      quad.geometry.dispose();
      white.dispose();
      black.dispose();
      disposeMirror();
    },
  };
}
const HAZE = new THREE.Color(1, 0.86, 0.68); // dust in the air takes some red out of the beam
const size3 = new THREE.Vector3();

export default function PostFX({ fx }) {
  const gl = useThree((s) => s.gl);
  const pipe = useMemo(() => makePipeline(fx), [fx, gl]);
  useEffect(() => {
    const before = [gl.toneMapping, gl.outputColorSpace, gl.info.autoReset];
    return () => {
      pipe.dispose();
      [gl.toneMapping, gl.outputColorSpace, gl.info.autoReset] = before;
      gl.setRenderTarget(null);
    };
  }, [pipe, gl]);
  useFrame((state) => pipe.render(state.gl, state.scene, state.camera, state.clock.elapsedTime), 1);
  return null;
}
