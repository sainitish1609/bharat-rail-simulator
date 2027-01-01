// Realistic look (setting `look: 'realistic'`): photo-scanned PBR surfaces (Poly
// Haven, CC0; docs/ASSET_CREDITS.md) laid over the game's own vertex-coloured
// meshes. No UVs are needed: every surface is mapped by its position in metres,
// from the side it faces (box mapping), so one patch works for stations, ballast
// and ground alike. 0 extra draw calls, 3 textures per material.
import * as THREE from 'three';
import { assetUrl } from '../assetUrl.js';
import { trackLoad } from '../state/loadSettle.js';
import { onEnvironmentChange } from './environment.js';
import { COVER_GLSL } from './grassCover.js';

// Average linear colour of each scan: dividing by it leaves the detail and lets the mesh's own colour set the hue.
const SCANS = {
  roof: { mean: [0.1, 0.098, 0.083] },
  concrete: { mean: [0.093, 0.094, 0.089] },
  ballast: { mean: [0.424, 0.402, 0.347] },
  ground: { mean: [0.239, 0.2, 0.148] },
  grass: { mean: [0.082, 0.049, 0.03] },
  asphalt: { mean: [0.112, 0.11, 0.098] },
  plaster: { mean: [0.407, 0.366, 0.351] },
  rust: { mean: [0.413, 0.289, 0.137] },
};

const cache = new Map();
/** One shared texture per file, kept for the page (a few MB on the GPU each). */
function scanTexture(file, srgb) {
  let t = cache.get(file);
  if (!t) {
    let done;
    trackLoad(new Promise((r) => (done = r))); // the loading screen waits for it
    t = new THREE.TextureLoader().load(assetUrl(`textures/pbr/${file}.jpg`), done, undefined, done);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    cache.set(file, t);
  }
  return t;
}

/** 0..1 how wet the ground is (rain), shared by every realistic surface. */
export const wetness = { value: 0 };
onEnvironmentChange((env) => {
  wetness.value = env.rain;
});

/**
 * Lay a scan over `material` (Standard or Lambert). Options:
 *   scale   texture repeats per metre          amount  0..1 strength of the scan's colour detail
 *   normal  strength of the relief             grime   0..1 large soft dirt patches
 *   tint    multiplies the mesh colour          rough   multiplies the scan's roughness
 *   turn    swap the texture's axes (ribs run the other way)
 *   polish  0..1 worn, shiny patches (platform floors, and everything flat when wet)
 *   meadow  linear colour of short grass painted over the scan in patches (grassCover.js: where the blades stand)
 * Keeps the material's own shader patches. `cheap`: colour only, no relief.
 */
export function layScan(material, scan, { scale = 0.4, amount = 0.8, normal = 1, grime = 0.35, tint = [1, 1, 1], rough = 1, turn = false, polish = 0, meadow = null, cheap = false } = {}) {
  const s = SCANS[scan];
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey.call(material);
  const std = !!material.isMeshStandardMaterial;
  const relief = !cheap;
  const gain = new THREE.Vector3(1 / s.mean[0], 1 / s.mean[1], 1 / s.mean[2]);
  material.onBeforeCompile = (sh, renderer) => {
    before.call(material, sh, renderer);
    Object.assign(sh.uniforms, {
      tScanD: { value: scanTexture(`${scan}_diff`, true) },
      uScanGain: { value: gain },
      uScanTint: { value: new THREE.Vector3(...tint) },
      uScanK: { value: new THREE.Vector4(amount, grime, normal, rough) },
      uScanPolish: { value: polish },
      uWet: wetness,
    });
    if (relief) {
      sh.uniforms.tScanN = { value: scanTexture(`${scan}_nor`, false) };
      sh.uniforms.tScanA = { value: scanTexture(`${scan}_arm`, false) };
    }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vScanUv;\nvarying float vScanUp;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  vec3 sp = position; vec3 sn = normal;
  #ifdef USE_INSTANCING
    sp = (instanceMatrix * vec4(position, 1.0)).xyz;
  #endif
  vec3 an = abs(sn);
  vec2 suv = an.y > 0.55 ? sp.xz : an.x > an.z ? sp.zy : sp.xy;
  vScanUv = ${turn ? 'suv.yx' : 'suv'} * ${scale.toFixed(4)};
  vScanUp = sn.y;
}`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vScanUv;
varying float vScanUp;
uniform sampler2D tScanD;
${relief ? 'uniform sampler2D tScanN;\nuniform sampler2D tScanA;' : ''}
uniform vec3 uScanGain;
uniform vec3 uScanTint;
uniform vec4 uScanK;
uniform float uScanPolish;
uniform float uWet;
float scanGrime; float scanWet;${meadow ? COVER_GLSL : ''}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  vec3 a = texture2D(tScanD, vScanUv).rgb * uScanGain;
  vec3 b = texture2D(tScanD, vScanUv * 0.137 + 0.37).rgb * uScanGain; // the same scan much larger: hides the repeat, adds dirt
  scanGrime = clamp(b.g, 0.25, 1.7);
  diffuseColor.rgb *= uScanTint * mix(vec3(1.0), a, uScanK.x) * mix(1.0, scanGrime, uScanK.y);
${
        meadow
          ? `  {
    vec2 wp = vScanUv / ${scale.toFixed(4)};
    float cover = grassCover(wp);
    float fine = texture2D(tScanD, wp * 0.83).g * uScanGain.g;
    float far = smoothstep(30.0, 110.0, length(vViewPosition)); // where no blades stand, the ground carries the green alone
    float k = smoothstep(0.3, 0.75, cover + (fine - 1.0) * 0.35) * mix(0.85, 0.95, far);
    vec3 blade = mix(vec3(${meadow.map((v) => v.toFixed(3)).join()}), vec3(0.33, 0.26, 0.13), smoothstep(0.75, 0.3, cover) * 0.4 + 0.2 * clamp(b.r - 0.8, 0.0, 1.0));
    diffuseColor.rgb = mix(diffuseColor.rgb, blade * (0.55 + 0.45 * fine) * mix(0.8, 1.1, scanGrime * 0.6), k);
  }
`
          : ''
      }  float flatness = smoothstep(0.7, 0.95, vScanUp);
  scanWet = flatness * max(uWet, uScanPolish * smoothstep(1.02, 0.7, scanGrime));
  diffuseColor.rgb *= 1.0 - 0.45 * uWet * flatness - 0.12 * scanWet;
}`,
      );
    if (relief) {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
{
  vec3 mapN = texture2D(tScanN, vScanUv).xyz * 2.0 - 1.0;
  mapN.xy *= uScanK.z * (1.0 - 0.75 * scanWet);
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec2 st0 = dFdx(vScanUv), st1 = dFdy(vScanUv);
  vec3 N = normal;
  vec3 q1p = cross(q1, N), q0p = cross(N, q0);
  vec3 T = q1p * st0.x + q0p * st1.x;
  vec3 B = q1p * st0.y + q0p * st1.y;
  float det = max(dot(T, T), dot(B, B));
  float sc = det == 0.0 ? 0.0 : inversesqrt(det);
  float fade = 1.0 - smoothstep(40.0, 160.0, length(vViewPosition)); // relief far away only shimmers
  normal = normalize(mix(N, T * (mapN.x * sc) + B * (mapN.y * sc) + N * mapN.z, fade));
}`,
      );
      if (std) {
        sh.fragmentShader = sh.fragmentShader.replace(
          '#include <roughnessmap_fragment>',
          `#include <roughnessmap_fragment>
roughnessFactor = clamp(texture2D(tScanA, vScanUv).g * uScanK.w, 0.05, 1.0);
roughnessFactor = mix(roughnessFactor, 0.13, scanWet * 0.85);`,
        );
      }
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
{
  float cav = texture2D(tScanA, vScanUv).r;
  reflectedLight.indirectDiffuse *= cav;
  ${std ? 'reflectedLight.indirectSpecular *= cav;' : ''}
}`,
      );
    }
  };
  material.customProgramCacheKey = () => `${key}|scan-${scan}-${scale}-${turn}-${relief}-${std}-${meadow}`;
  material.needsUpdate = true;
  return material;
}
