// Paints the patchwork of farmland.js on the ground of the Realistic look: crops in rows, earth banks, straw, ploughed soil.
// Works after layScan (it uses that shader's dirt pattern). `attr`: the mesh says per corner where fields may be (`aFarm`, 0..1).
import * as THREE from 'three';
import { FIELD_GLSL, farmingOf } from './farmland.js';

export function layFarmland(material, biome, { attr = false } = {}) {
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey.call(material);
  const [share, wet] = farmingOf(biome);
  const black = biome === 'blacksoil';
  material.onBeforeCompile = (sh, renderer) => {
    before.call(material, sh, renderer);
    sh.uniforms.uFarming = { value: new THREE.Vector2(share, wet) };
    sh.uniforms.uSoil = { value: new THREE.Vector3(...(black ? [0.072, 0.056, 0.043] : [0.235, 0.125, 0.07])) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${attr ? 'attribute float aFarm;\n' : ''}varying vec3 vFarm;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvFarm = vec3((modelMatrix * vec4(position, 1.0)).xz, ${attr ? 'aFarm' : '1.0'});`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vFarm;\nuniform vec2 uFarming;\nuniform vec3 uSoil;${FIELD_GLSL}`)
      .replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
if (vFarm.z < -0.01) {
  // between and beside the tracks: trodden ash and earth, stones rolled off the bed, oil, weeds in patches, washed-out runnels
  vec2 q = vFarm.xy;
  float a = sin(q.x * 0.043 + sin(q.y * 0.051) * 2.1) * sin(q.y * 0.047 + sin(q.x * 0.037) * 2.3);
  float b = sin(q.x * 0.31 + sin(q.y * 0.27) * 1.7) * sin(q.y * 0.35 + sin(q.x * 0.23) * 1.9);
  float c1 = sin(q.x * 1.9 + sin(q.y * 1.3) * 1.5) * sin(q.y * 2.1 + sin(q.x * 1.7) * 1.4);
  float mixd = a * 0.55 + b * 0.35 + c1 * 0.16 + (scanGrime - 1.0) * 0.6;
  vec3 ash = vec3(0.125, 0.108, 0.092), dry = vec3(0.26, 0.195, 0.125), weed = vec3(0.105, 0.135, 0.042);
  vec3 g = mix(ash, dry, smoothstep(-0.35, 0.4, a + b * 0.5 + (scanGrime - 1.0) * 0.5));
  g = mix(g, weed, smoothstep(0.22, 0.5, mixd) * 0.85);
  g = mix(g, uSoil * 0.9, smoothstep(0.3, 0.6, -b + c1 * 0.3) * 0.5);
  float d1 = length(vViewPosition);
  vec2 cell = floor(q * 9.0), fr = fract(q * 9.0) - 0.5; // single stones
  float h = fract(sin(dot(mod(cell, 173.0), vec2(12.99, 78.23))) * 4375.85);
  float stone = step(h, 0.1 + 0.25 * smoothstep(0.0, 0.7, -a)) * smoothstep(0.42, 0.3, length(fr) * (1.0 + h * 3.0)) * (1.0 - smoothstep(14.0, 40.0, d1));
  g = mix(g, vec3(0.2, 0.19, 0.175) * (0.6 + 6.0 * h), stone * 0.85);
  g *= 1.0 - 0.5 * smoothstep(0.45, 0.75, c1 * 0.5 + b * 0.6 - a * 0.2); // oil and damp
  diffuseColor.rgb = mix(diffuseColor.rgb, g * (0.7 + 0.35 * scanGrime), 0.88 * smoothstep(0.0, 0.5, -vFarm.z));
}
if (vFarm.z > 0.01) {
  vec4 f = fieldAt(vFarm.xy, uFarming);
  float d = length(vViewPosition);
  float px = max(fwidth(vFarm.x), fwidth(vFarm.y)) + 0.001; // metres per pixel
  float rows = mix(1.0, 0.72 + 0.56 * smoothstep(0.25, 0.75, 0.5 + 0.5 * sin(f.z * 7.0)), clamp(0.5 / px - 0.6, 0.0, 1.0));
  vec2 wide = vFarm.xy * 0.006;
  float drift = sin(wide.x * 3.1 + sin(wide.y * 2.3) * 2.0) * sin(wide.y * 2.7 + sin(wide.x * 1.9) * 2.0); // wetter and drier country
  float thin = smoothstep(0.35, 1.0, sin(vFarm.x * 0.13 + sin(vFarm.y * 0.09) * 2.0) * sin(vFarm.y * 0.11 + sin(vFarm.x * 0.07) * 2.0) + (scanGrime - 0.9)); // thin patches in a crop
  float lush = 0.72 + 0.4 * scanGrime * 0.6 + (f.w - 0.5) * 0.35;
  vec3 green = mix(vec3(0.085, 0.18, 0.02), vec3(0.15, 0.215, 0.035), fract(f.w * 7.3));
  vec3 c = f.x < 1.5 ? green * lush
    : f.x < 2.5 ? mix(vec3(0.2, 0.3, 0.07), vec3(0.19, 0.2, 0.12), 0.35) * lush * rows
    : f.x < 3.5 ? mix(vec3(0.31, 0.235, 0.105), vec3(0.25, 0.2, 0.095), fract(f.w * 5.1)) * (0.7 + 0.35 * scanGrime) * rows
    : f.x < 4.5 ? uSoil * (0.72 + 0.35 * scanGrime) * rows
    : mix(uSoil, vec3(0.1, 0.15, 0.045), 0.35 + 0.5 * (rows - 0.72)) * (0.8 + 0.25 * scanGrime);
  c *= vec3(1.0 + 0.1 * drift, 1.0, 1.0 - 0.14 * drift);
  c = mix(c, mix(c, uSoil * 1.25 + vec3(0.05, 0.06, 0.02), 0.55), thin * 0.7 * step(f.x, 3.5));
  float on = vFarm.z * step(0.5, f.x);
  diffuseColor.rgb = mix(diffuseColor.rgb, c * 0.92, on);
  // the bank round every field: trodden earth on top, weeds down its sides
  float w = max(0.55, px);
  float weeds = smoothstep(2.1 + w, 0.5, f.y + (scanGrime - 1.0) * 0.8);
  float path = smoothstep(0.45 + w, 0.1, f.y) * min(1.0, 0.9 / px);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1, 0.13, 0.04) * (0.7 + 0.4 * scanGrime), weeds * 0.75 * vFarm.z);
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(uSoil, vec3(0.33, 0.25, 0.15), 0.6), path * 0.8 * vFarm.z);
}`);
  };
  material.customProgramCacheKey = () => `${key}|farm-${attr}-${black}`;
  return material;
}
