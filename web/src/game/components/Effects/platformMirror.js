// Planar reflection for station platforms (preset `fx.mirror`): the world is drawn
// once more from under the floor into a half-size picture, and a thin transparent
// sheet just above every platform shows it where the floor is worn smooth or wet,
// stronger at a flat viewing angle. All platforms of one station share one plane,
// so one extra scene draw serves them all, and only near a station.
import * as THREE from 'three';
import { wetness } from '../../world/realMaterials.js';

const mirrors = new Set(); // { mesh, y, centre, radius }
let target = null;
const cam = new THREE.PerspectiveCamera();
const texMatrix = new THREE.Matrix4();
const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const FLIP = new THREE.Matrix4();
const plane = new THREE.Plane();
const q = new THREE.Vector4();
const c4 = new THREE.Vector4();
const inv = new THREE.Matrix4();
const uniforms = { tMirror: { value: null }, uMirrorMat: { value: texMatrix }, uMirrorOn: { value: 0 }, uWet: wetness };

export function makeMirrorMaterial() {
  return new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform mat4 uMirrorMat;
      varying vec4 vM; varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz; vM = uMirrorMat * w;
        gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform sampler2D tMirror; uniform float uMirrorOn, uWet;
      varying vec4 vM; varying vec3 vW;
      float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + 1.0), f.x), f.y); }
      void main() {
        #include <logdepthbuf_fragment>
        if (uMirrorOn < 0.5) discard;
        vec3 toCam = cameraPosition - vW;
        float dist = length(toCam);
        float cosV = clamp(toCam.y / dist, 0.0, 1.0);
        float fres = 0.035 + 0.965 * pow(1.0 - cosV, 5.0);
        float n = vn(vW.xz * 0.55) * 0.6 + vn(vW.xz * 1.9) * 0.3 + vn(vW.xz * 7.0) * 0.1;
        float worn = smoothstep(0.42, 0.72, n);            // polished walking lines and mopped patches
        float shine = mix(0.05 + 0.25 * worn, 1.0, uWet);
        vec2 uv = vM.xy / vM.w;
        // rough floor: the picture smears, more so further from the thing reflected
        float rough = mix(0.011, 0.004, max(worn * 0.6, uWet));
        vec3 col = vec3(0.0); float wsum = 0.0;
        float a = h2(gl_FragCoord.xy) * 6.2832;
        for (int i = 0; i < 8; i++) {
          float r = sqrt((float(i) + 0.5) / 8.0);
          float t = a + float(i) * 2.39996;
          vec2 o = vec2(cos(t) * 0.45, sin(t) * 1.7) * r * rough + (vec2(vn(vW.xz * 23.0), vn(vW.zx * 21.0)) - 0.5) * 0.006;
          col += min(texture2D(tMirror, uv + o).rgb, vec3(8.0));
        }
        float k = clamp(fres * shine * 1.5, 0.0, 0.85) * (1.0 - smoothstep(120.0, 220.0, dist));
        gl_FragColor = vec4(col / 8.0, k);
      }`,
  });
}

export function addMirror(m) {
  mirrors.add(m);
  return () => mirrors.delete(m);
}

export function renderMirror(gl, scene, camera, w, h) {
  uniforms.uMirrorOn.value = 0;
  let best = null;
  let bd = Infinity;
  for (const m of mirrors) {
    const d = camera.position.distanceTo(m.centre) - m.radius;
    if (d < 180 && d < bd && camera.position.y > m.y + 0.05) {
      best = m;
      bd = d;
    }
  }
  if (!best) return;
  target ??= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
  const tw = Math.ceil(w / 2);
  const th = Math.ceil(h / 2);
  if (target.width !== tw || target.height !== th) target.setSize(tw, th);
  // The mirrored camera. Reflecting the view matrix would turn every triangle inside out, so its own x axis is
  // flipped back too: the picture comes out left–right swapped and the texture matrix undoes that by itself.
  const y = best.y;
  FLIP.set(1, 0, 0, 0, 0, -1, 0, 2 * y, 0, 0, 1, 0, 0, 0, 0, 1);
  cam.matrixAutoUpdate = false;
  cam.matrixWorldAutoUpdate = false;
  cam.matrixWorld.multiplyMatrices(FLIP, camera.matrixWorld);
  const e = cam.matrixWorld.elements;
  e[0] = -e[0];
  e[1] = -e[1];
  e[2] = -e[2];
  cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
  cam.position.setFromMatrixPosition(cam.matrixWorld);
  cam.near = camera.near;
  cam.far = camera.far;
  cam.projectionMatrix.copy(camera.projectionMatrix);
  cam._reversedDepth = camera.reversedDepth;
  const P = cam.projectionMatrix.elements;
  // near plane = the platform top, so nothing under the floor is drawn (oblique clipping, Lengyel)
  plane.normal.set(0, 1, 0);
  plane.constant = -(y + 0.01);
  plane.applyMatrix4(cam.matrixWorldInverse);
  c4.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
  inv.copy(cam.projectionMatrix).invert();
  const rev = camera.reversedDepth === true;
  q.set(Math.sign(c4.x), Math.sign(c4.y), rev ? 0 : 1, 1).applyMatrix4(inv); // the far corner opposite the plane
  const w4 = -q.z; // row 4 · Q
  const k = ((rev ? 1 : 2) * w4) / c4.dot(q);
  const s = rev ? -k : k;
  P[2] = s * c4.x;
  P[6] = s * c4.y;
  P[10] = s * c4.z + (rev ? -1 : 1);
  P[14] = s * c4.w;
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  texMatrix.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  const sh = gl.shadowMap.autoUpdate;
  gl.shadowMap.autoUpdate = false; // last frame's shadows are good enough in a smeared reflection
  gl.setRenderTarget(target);
  gl.render(scene, cam);
  gl.shadowMap.autoUpdate = sh;
  uniforms.tMirror.value = target.texture;
  uniforms.uMirrorOn.value = 1;
}

export function disposeMirror() {
  target?.dispose();
  target = null;
  uniforms.tMirror.value = null;
  uniforms.uMirrorOn.value = 0;
}
