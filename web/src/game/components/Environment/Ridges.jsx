// Realistic look: the line of low blue hills on the horizon of the Deccan, the Satpuras and the ghats. Two rings of hills that
// travel with the camera, coloured by the haze of the day. 1 draw call, ~1.5k triangles; none on the coast and in the deltas.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ROUTE } from '../../config/gameConfig.js';
import { useQuality } from '../../state/gameStore.js';
import { envState } from '../../world/environment.js';
import { terrain } from '../../world/terrain.js';

const HEIGHT = { plateau: 1, scrub: 0.9, forest: 1.25, ghats: 1.7, ravines: 0.5, blacksoil: 0.45 };

function build(tall, seed) {
  const pos = [], tone = [], idx = [];
  const N = 360;
  for (let ring = 0; ring < 2; ring++) {
    const base = pos.length / 3;
    const R = ring ? 0.93 : 0.97; // the far ring first
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const q = a + seed + ring * 2.3;
      const wide = Math.max(0, 0.35 + 0.5 * Math.sin(q * 3 + Math.sin(q * 2) * 1.4) + 0.3 * Math.sin(q * 7 + 1.1));
      const rough = 0.5 * Math.abs(Math.sin(q * 19 + Math.sin(q * 11) * 2)) + 0.22 * Math.abs(Math.sin(q * 47 + 2)) + 0.08 * Math.sin(q * 131);
      const h = (wide * (0.62 + 0.5 * rough) + 0.06) * (ring ? 0.026 : 0.045) * tall;
      for (const [y, t] of [[-0.02, 0], [h, 1]]) {
        pos.push(Math.cos(a) * R, y, Math.sin(a) * R);
        tone.push(t, ring);
      }
      if (i < N) idx.push(base + i * 2, base + i * 2 + 1, base + i * 2 + 2, base + i * 2 + 1, base + i * 2 + 3, base + i * 2 + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('tone', new THREE.Float32BufferAttribute(tone, 2));
  g.setIndex(idx);
  return g;
}

export default function Ridges() {
  const quality = useQuality();
  const tall = HEIGHT[ROUTE.scenery?.biome];
  const mesh = useRef(null);
  const res = useMemo(() => {
    if (!tall) return null;
    const material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uFog: { value: new THREE.Color() }, uBlue: { value: new THREE.Color() }, uClear: { value: 1 } },
      vertexShader: `attribute vec2 tone;\nvarying vec2 vTone;\n#include <common>\n#include <logdepthbuf_pars_vertex>\nvoid main() { vTone = tone; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}`,
      fragmentShader: `varying vec2 vTone;\nuniform vec3 uFog, uBlue;\nuniform float uClear;\n#include <common>\n#include <logdepthbuf_pars_fragment>\nvoid main() {\n#include <logdepthbuf_fragment>\n gl_FragColor = vec4(mix(uFog, uBlue, uClear * smoothstep(0.0, 0.9, vTone.x) * mix(0.42, 0.7, vTone.y)), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
    });
    return { geometry: build(tall, (ROUTE.length % 97) / 15), material };
  }, [tall]);
  useEffect(() => () => { res?.geometry.dispose(); res?.material.dispose(); }, [res]);
  useFrame(({ camera, scene }) => {
    if (!mesh.current || !scene.fog) return;
    mesh.current.position.set(camera.position.x, terrain.baseLevel - 2, camera.position.z);
    mesh.current.scale.setScalar(camera.far * 0.98);
    const u = res.material.uniforms;
    u.uFog.value.copy(scene.fog.color);
    u.uBlue.value.copy(scene.fog.color).multiply(BLUE);
    u.uClear.value = Math.max(0, 1 - envState.fog - envState.rain * 0.7);
  });
  return res && quality.fx?.ao > 0 ? <mesh ref={mesh} geometry={res.geometry} material={res.material} frustumCulled={false} /> : null;
}
const BLUE = new THREE.Color(0.36, 0.47, 0.62);
