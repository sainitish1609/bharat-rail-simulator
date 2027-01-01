// Realistic look: waterfalls on the steep ghat slopes beside the line (Bhor Ghat, Konkan and network legs with the
// same scenery), as in the monsoon and after it. Each one is a strip laid on the terrain from high on the slope to its foot;
// the falling water, its broken edges and the mist are made in the shader. 1 draw call for the water, 1 for the mist.
import { soundField } from '../../audio/soundField.js';
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { route } from '../../state/gameStore.js';
import { inStationYard, overTunnelOrBridge } from '../../world/placement.js';
import { terrain } from '../../world/terrain.js';
import { mergeGeometries, seededRandom } from '../../world/geometry.js';
import { findFalls } from '../../world/waterfalls.js';

function stripGeometry(f) {
  const cols = 6, rows = Math.ceil((f.top - f.foot) / 3);
  const pos = [], uv = [], idx = [];
  const p = {};
  const r = seededRandom(Math.round(f.s) + 5);
  const bend = (r() - 0.5) * 10;
  let run = 0, last = null;
  for (let j = 0; j <= rows; j++) {
    const k = j / rows; // 0 at the foot
    const lat = f.side * (f.foot + (f.top - f.foot) * k);
    const mid = f.s + Math.sin(k * 5) * 1.6 + bend * k;
    const width = f.width * (1.25 - 0.7 * k);
    const y = terrain.groundY(mid, lat);
    if (last != null) run += Math.hypot(3, y - last);
    last = y;
    for (let i = 0; i <= cols; i++) {
      const across = (i / cols - 0.5) * width;
      route.sample(mid + across, p);
      const bulge = (1 - (2 * i / cols - 1) ** 2) * 0.7;
      pos.push(p.x + p.lx * lat, terrain.groundY(mid + across, lat) + 0.25 + bulge, p.z + p.lz * lat);
      uv.push(i / cols, run);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + cols + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const NOISE = `
float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`;

export default function Waterfalls() {
  const res = useMemo(() => {
    const falls = findFalls(route.length, (s, lat) => terrain.groundY(s, lat), (s) => overTunnelOrBridge(s) || inStationYard(s, 40) || inStationYard(s, -40));
    if (!falls.length) return null;
    const time = { value: 0 };
    const water = mergeGeometries(falls.map(stripGeometry));
    const mat = new THREE.MeshStandardMaterial({ color: '#eef5f8', roughness: 0.45, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    mat.defines = { USE_UV: '' };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = time;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uTime;${NOISE}`).replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{
  float fall = vUv.y * 0.35 + uTime * 2.2;
  float streak = vn(vec2(vUv.x * 26.0, fall * 0.5)) * 0.55 + vn(vec2(vUv.x * 60.0, fall * 1.3)) * 0.45;
  float pulse = vn(vec2(vUv.x * 5.0, fall * 0.9));
  float edge = smoothstep(0.0, 0.3, vUv.x + (pulse - 0.5) * 0.25) * smoothstep(1.0, 0.7, vUv.x + (pulse - 0.5) * 0.25);
  diffuseColor.rgb = mix(vec3(0.38, 0.5, 0.52), vec3(0.95), smoothstep(0.3, 0.75, streak));
  diffuseColor.a = edge * smoothstep(0.12, 0.6, streak + 0.3 * pulse);
}`,
      );
    };
    mat.customProgramCacheKey = () => 'brs-waterfall';
    const mist = new THREE.BufferGeometry();
    const mp = [], seed = [], p = {};
    const r = seededRandom(881);
    for (const f of falls) for (let k = 0; k < 14; k++) {
      const s = f.s + (r() - 0.5) * f.width * 1.8, lat = f.side * (f.foot + r() * 10 - 3);
      route.sample(s, p);
      mp.push(p.x + p.lx * lat, terrain.groundY(s, lat) + 0.5 + r() * 2.5, p.z + p.lz * lat);
      seed.push(r());
    }
    mist.setAttribute('position', new THREE.Float32BufferAttribute(mp, 3));
    mist.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 1));
    const mistMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: time, uPx: { value: 900 } },
      vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
uniform float uTime; uniform float uPx; attribute float aSeed; varying float vA;
void main() {
  float t = fract(uTime * 0.13 + aSeed);
  vec3 q = position + vec3(sin(aSeed * 40.0) * t * 4.0, t * 4.5, cos(aSeed * 31.0) * t * 4.0);
  vec4 mvPosition = modelViewMatrix * vec4(q, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  gl_PointSize = min(400.0, uPx * (3.0 + t * 5.0) / max(1.0, -mvPosition.z));
  vA = (1.0 - t) * smoothstep(0.0, 0.15, t) * 0.2 * smoothstep(900.0, 300.0, -mvPosition.z);
  #include <logdepthbuf_vertex>
}`,
      fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
varying float vA;
void main() {
  #include <logdepthbuf_fragment>
  float d = length(gl_PointCoord - 0.5) * 2.0;
  gl_FragColor = vec4(vec3(0.85, 0.9, 0.92), vA * smoothstep(1.0, 0.0, d));
}`,
    });
    const at = {};
    const roar = falls.map((f, i) => {
      const lat = f.side * f.foot;
      route.sample(f.s, at);
      return { x: at.x + at.lx * lat, y: terrain.groundY(f.s, lat) + 2, z: at.z + at.lz * lat, level: Math.min(1.3, f.drop / 40), rate: 0.9 + (i % 3) * 0.08 };
    });
    return { roar, water, mat, mist, mistMat, time };
  }, []);
  useEffect(() => () => res && [res.water, res.mat, res.mist, res.mistMat].forEach((x) => x.dispose()), [res]);
  useFrame(({ camera }, dt) => {
    if (res && soundField.on) res.roar.forEach((q, i) => Math.hypot(q.x - camera.position.x, q.z - camera.position.z) < 420 && soundField.loop(`fall${i}`, 'water', q.x, q.y, q.z, q.level, q.rate));
    if (res) res.time.value = (res.time.value + Math.min(dt, 0.1)) % 1000;
  });
  if (!res) return null;
  return (
    <group>
      <mesh geometry={res.water} material={res.mat} />
      <points geometry={res.mist} material={res.mistMat} frustumCulled={false} />
    </group>
  );
}
