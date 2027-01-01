// Years of use, painted by the shader over any surface of the Realistic look: rain streaks down the sides, brown brake
// dust low on the train, soot on its roof, water stains with dark rims and cracks on flat roofs, blotches on platform
// floors. After photos of Indian trains and stations (docs/ASSET_CREDITS.md). No textures and 0 draw calls.

/** 1 while the Realistic look is on, else 0 (materials of the train are shared between the looks). */
export const wearOn = { value: 0 };

const NOISE = `
varying vec3 vWearP; varying vec3 vWearN; varying float vWearId;
uniform float uWearOn; uniform float uWearGround;
float wHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float wNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y); }
float wFbm(vec2 p){ return 0.5 * wNoise(p) + 0.28 * wNoise(p * 2.13 + 7.1) + 0.14 * wNoise(p * 4.31 + 3.7) + 0.08 * wNoise(p * 8.7); }
// round spots of random size, one in some of the cells, with a ragged rim
float wDots(vec2 v, float share) {
  vec2 i = floor(v), c = fract(v) - 0.5;
  float h = wHash(i), h2 = wHash(i + 7.3);
  float r = 0.08 + 0.26 * h2 * h2;
  float d = length(c - 0.3 * (vec2(wHash(i + 3.1), h2) - 0.5)) + 0.16 * r * sin(atan(c.y, c.x) * 5.0 + h * 40.0) + 0.05 * (wNoise(v * 9.0) - 0.5);
  return step(h, share) * (1.0 - smoothstep(r * 0.55, r, d));
}
float wearRough = 0.0;
`;

// each: changes diffuseColor.rgb and sets wearRough (0 = as new … 1 = dull dirt). p metres, n normal, u along the face, near 0..1
const KIND = {
  // vehicle frame: x along, y up from the rail, z across
  train: `
  float side = 1.0 - smoothstep(0.35, 0.75, n.y);
  float streak = smoothstep(0.45, 0.95, 0.6 * wNoise(vec2(u * 9.0, p.y * 0.35)) + 0.4 * wNoise(vec2(u * 31.0, p.y * 0.6))) * smoothstep(0.25, 0.8, wNoise(vec2(u * 0.9, p.y * 0.5 + 4.0)));
  float low = smoothstep(2.35, 1.1, p.y + 0.5 * (wFbm(vec2(u * 1.1, p.y * 1.7)) - 0.5));
  float under = smoothstep(1.3, 1.05, p.y);
  float soot = smoothstep(0.45, 0.8, n.y) * smoothstep(3.0, 3.5, p.y);
  float film = 0.1 + 0.2 * wFbm(vec2(u, p.y) * 0.8);
  float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum), (0.04 + 0.26 * own2) * side); // sun-faded paint, some coaches more than others
  diffuseColor.rgb *= mix(0.86, 1.1, own3) * mix(vec3(1.0), vec3(1.05, 0.99, 0.92), own);
  float dust = clamp((film + 0.5 * low) * mix(0.45, 1.5, own) + 0.34 * under, 0.0, 0.82);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.088, 0.058) * (0.7 + 0.6 * wNoise(vec2(u * 3.0, p.y * 3.0))), dust * side);
  diffuseColor.rgb *= 1.0 - 0.42 * streak * mix(0.35, 1.5, own2) * side * (1.0 - under) * near;
  float wash = smoothstep(0.62, 0.7, wNoise(vec2(u * 0.16, 3.0))) * step(0.55, own3) * side * (1.0 - under); // wiped or repainted panels
  diffuseColor.rgb = mix(diffuseColor.rgb, asNew * 1.04, wash * 0.5);
  float roofDirt = 0.45 + 0.45 * wFbm(vec2(p.x * 0.55, p.z * 1.6));
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.085, 0.07, 0.058), vec3(0.17, 0.085, 0.042), smoothstep(0.55, 0.75, wNoise(vec2(p.x * 1.7, p.z * 3.0)))), soot * roofDirt);
  float chip = wDots(vec2(u, p.y) * 15.0, 0.35) * smoothstep(0.5, 0.8, wNoise(vec2(u, p.y) * 3.1 + 9.0)) * (0.25 + low) * side * near;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.055, 0.026), chip * 0.8);
  wearRough = clamp(max(dust * side * 1.1, max(soot * roofDirt, chip)), 0.0, 1.0);`,
  // cars, buses, trucks: road dust low down and on the glass edges
  road: `
  float low = smoothstep(1.0, 0.25, p.y + 0.4 * (wFbm(vec2(u * 2.0, p.y * 2.0)) - 0.5));
  float film = 0.08 + 0.16 * wFbm(vec2(u, p.y) * 1.6);
  float dust = clamp(film + 0.6 * low, 0.0, 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.15, 0.1), dust);
  wearRough = dust;`,
  // buildings, bridges, gates, masts: any frame, only y is up
  built: `
  float side = 1.0 - smoothstep(0.3, 0.7, abs(n.y));
  float top = smoothstep(0.85, 0.98, n.y);
  float streak = smoothstep(0.5, 0.85, wNoise(vec2(u * 2.6, p.y * 0.22))) * (0.45 + 0.55 * wNoise(vec2(u * 9.0, p.y * 0.5)));
  float splash = uWearGround * smoothstep(0.9, 0.05, p.y + 0.5 * wNoise(vec2(u * 2.3, 1.0))) * side;
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.5, 0.47, 0.42), streak * side * 0.75);
  diffuseColor.rgb *= 1.0 - side * 0.22 * wFbm(vec2(u, p.y) * 0.6);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.085, 0.055), splash * 0.75);
  float f = wFbm(p.xz * 0.19);
  float pool = smoothstep(0.47, 0.6, f);
  float rim = smoothstep(0.43, 0.48, f) * (1.0 - smoothstep(0.49, 0.56, f));
  float mould = smoothstep(0.5, 0.7, wFbm(p.xz * 0.75 + 11.0)) * (0.4 + 0.6 * pool);
  float crack = (1.0 - smoothstep(0.0, 0.022, abs(wFbm(p.xz * 0.33 + 31.0) - 0.5))) * near;
  vec2 j = abs(fract(p.xz / vec2(6.0, 4.5)) - 0.5);
  float joint = smoothstep(0.494, 0.498, max(j.x, j.y)) * near * step(0.35, wNoise(floor(p.xz / vec2(6.0, 4.5)) + 2.0));
  vec3 t = diffuseColor.rgb * mix(vec3(1.0), vec3(0.72, 0.62, 0.48), pool * 0.8);
  t *= mix(vec3(1.0), vec3(0.42, 0.37, 0.31), rim * 0.7);
  t = mix(t, vec3(0.045, 0.045, 0.035), clamp(mould * 0.72 + crack * 0.5 + joint * 0.6, 0.0, 0.85));
  diffuseColor.rgb = mix(diffuseColor.rgb, t, top);
  wearRough = clamp(max(top * 0.8, side * (0.35 + streak * 0.4)), 0.0, 1.0);`,
  // platform floors: trodden dirt, wet marks, paan, chewed edges of the slabs
  floor: `
  float top = smoothstep(0.85, 0.98, n.y);
  float big = wFbm(p.xz * 0.28);
  float small = wFbm(p.xz * 1.9 + 5.0);
  float blot = smoothstep(0.5, 0.85, small) * smoothstep(0.35, 0.6, big);
  float spit = wDots(p.xz * 2.9 + 17.0, 0.07) * near;
  float spot = (wDots(p.xz * 5.0, 0.16) + 0.7 * wDots(p.xz * 13.0 + 4.0, 0.12)) * smoothstep(0.42, 0.62, wFbm(p.xz * 0.45 + 31.0)) * near;
  vec3 t = diffuseColor.rgb * mix(1.06, 0.62, smoothstep(0.3, 0.7, big));
  t *= mix(vec3(1.0), vec3(0.48, 0.43, 0.37), blot * 0.75);
  t = mix(t, vec3(0.13, 0.028, 0.016), spit * 0.5 * wNoise(p.xz * 31.0));
  t *= 1.0 - 0.27 * min(spot, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, t, top);
  float side = 1.0 - smoothstep(0.3, 0.7, abs(n.y));
  float wall = smoothstep(0.95, 0.1, p.y) * 0.55 + 0.45 * smoothstep(0.45, 0.8, wNoise(vec2(u * 2.2, p.y * 0.5)));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.052, 0.036), clamp(wall, 0.0, 0.8) * side);
  wearRough = clamp(0.25 + blot * 0.4 + side * 0.5, 0.0, 1.0);`,
};

const done = new WeakMap();
/**
 * Wear `material` (Standard or Lambert, opaque) once. kind: 'train' | 'built' | 'floor'. `cabin`: a coach shell that is
 * also seen from inside; the saloon between its side walls stays clean. Keeps the material's own shader patches.
 */
export function weather(material, kind = 'built', { amount = 1, cabin = false, ground = false } = {}) {
  if (!material || Array.isArray(material) || material.transparent || !(material.isMeshStandardMaterial || material.isMeshLambertMaterial)) return material;
  if (done.has(material)) return material;
  done.set(material, kind);
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey.call(material);
  const std = !!material.isMeshStandardMaterial;
  const own = kind === 'train';
  material.onBeforeCompile = (sh, renderer) => {
    before.call(material, sh, renderer);
    sh.uniforms.uWearOn = wearOn;
    sh.uniforms.uWearGround = { value: ground ? 1 : 0 }; // the frame stands on the ground: mud splashed up at the foot of the walls
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWearP; varying vec3 vWearN; varying float vWearId;\n${own ? '#ifdef USE_INSTANCING\nattribute float aWear;\n#endif' : ''}`).replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
vWearP = position; vWearN = normal; vWearId = 0.37;
#ifdef USE_INSTANCING
  ${own ? 'vWearId = aWear;' : ''}
  ${kind === 'train' || kind === 'road' ? '' : 'vWearP = (instanceMatrix * vec4(position, 1.0)).xyz; vWearN = mat3(instanceMatrix) * normal;'}
#endif`,
    );
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace(
        '#include <alphamap_fragment>',
        `if (uWearOn > 0.5) {
  vec3 p = vWearP; vec3 n = normalize(vWearN);
  float u = abs(n.x) > abs(n.z) ? p.z : p.x;
  ${own ? 'u += vWearId * 311.0 + (n.z < 0.0 ? 53.0 : 0.0); float own = vWearId, own2 = fract(vWearId * 7.13), own3 = fract(vWearId * 23.7);' : ''}
  float near = 1.0 - smoothstep(60.0, 220.0, length(vViewPosition)); // fine marks only shimmer far away
  vec3 asNew = diffuseColor.rgb;
  {${KIND[kind]}
  }
  float k = ${amount.toFixed(2)}${cabin ? ' * max(max(step(1.5, abs(p.z)), step(3.78, p.y)), 1.0 - step(1.22, p.y))' : ''};
  diffuseColor.rgb = mix(asNew, diffuseColor.rgb, k);
  wearRough *= k;
}
#include <alphamap_fragment>`,
      );
    // thin steel sides are never quite flat: slow waves between the ribs and a few dents, other ones on every coach
    if (own) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (uWearOn > 0.5 && abs(vWearN.z) > 0.8 && vWearP.y > 1.2) {
  vec2 q = vec2(vWearP.x + vWearId * 311.0, vWearP.y);
  float far = 1.0 - smoothstep(25.0, 90.0, length(vViewPosition));
  vec2 g = vec2(wNoise(q * vec2(1.3, 0.8) + 0.3) - wNoise(q * vec2(1.3, 0.8)), wNoise(q * vec2(0.9, 1.6) + 7.3) - wNoise(q * vec2(0.9, 1.6) + 7.0));
  normal = normalize(normal + (dFdx(vViewPosition) * g.x + dFdy(vViewPosition) * g.y) / (length(dFdx(vViewPosition)) + 1e-5) * 0.05 * far * ${amount.toFixed(2)});
}`);
    if (std) sh.fragmentShader = sh.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.92, wearRough * 0.85);\nmetalnessFactor *= 1.0 - 0.7 * wearRough;');
  };
  material.customProgramCacheKey = () => `${key}|wear-${kind}-${amount}-${cabin}-${std}`;
  material.needsUpdate = true;
  return material;
}

