// Suspension in the shader. A detailed model is ONE mesh with its own bogies and
// wheels, so moving it on its springs would lift the wheels off the rails too.
// Here every corner below floor level gets that movement taken back: the body
// bounces and rocks, the running gear stays on the track. 0 draw calls.
import * as THREE from 'three';

export const SPRING_NONE = new Float32Array(4); // heave, roll, nod, sideways
export const playerSpring = { value: new THREE.Vector4() }; // the player's own locomotive (not instanced)

const done = new WeakSet();
/** `player`: also used by the player's locomotive, a plain mesh that takes its movement from `playerSpring`. */
export function steadyGear(material, { player = false } = {}) {
  if (!material || Array.isArray(material) || done.has(material) || !(material.isMeshStandardMaterial || material.isMeshLambertMaterial)) return material;
  done.add(material);
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey.call(material);
  material.onBeforeCompile = (sh, renderer) => {
    before.call(material, sh, renderer);
    if (player) sh.uniforms.uSpring = playerSpring;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n#ifdef USE_INSTANCING\nattribute vec4 aSpring;\n#endif\n${player ? 'uniform vec4 uSpring;' : ''}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
{
  #ifdef USE_INSTANCING
    vec4 sp = aSpring;
  #else
    vec4 sp = ${player ? 'uSpring' : 'vec4(0.0)'};
  #endif
  float low = 1.0 - smoothstep(0.98, 1.22, transformed.y);
  transformed -= low * (vec3(0.0, sp.x, sp.w) + cross(vec3(sp.y, 0.0, sp.z), transformed));
}`,
      );
  };
  material.customProgramCacheKey = () => `${key}|springs${player ? '-p' : ''}`;
  material.needsUpdate = true;
  return material;
}

/** The same geometry (shared buffers) with room for each instance's spring movement. */
export function springAttribute(geometry, count) {
  const g = shareGeometry(geometry);
  g.setAttribute('aSpring', new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4));
  return g;
}
/** A second geometry on the same buffers, for attributes of its own. */
export function shareGeometry(geometry) {
  const g = new THREE.BufferGeometry();
  g.setIndex(geometry.index);
  for (const [name, a] of Object.entries(geometry.attributes)) g.setAttribute(name, a);
  for (const gr of geometry.groups) g.addGroup(gr.start, gr.count, gr.materialIndex);
  g.boundingBox = geometry.boundingBox;
  g.boundingSphere = geometry.boundingSphere;
  g.userData = geometry.userData;
  return g;
}
