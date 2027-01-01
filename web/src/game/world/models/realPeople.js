// Realistic people (look: 'realistic', Medium and above): 12 scanned-style bodies (Microsoft Rocketbox, MIT, docs/ASSET_CREDITS.md;
// made by scripts/people/convert.mjs) for the people nearest the camera and the passengers in the coach. They move with the
// same GPU poses as the drawn people (people.js), but every vertex follows up to four limbs, so elbows and knees bend smoothly.
// The drawn person stays underneath for what the scans lack: sari, head-load, suitcase, phone (aHide = ONLY_EXTRAS), and its shadow.
// Cost: up to 12 draw calls, ~7,500 triangles a person. Children and porters stay drawn people.
import * as THREE from 'three';
import { assetUrl } from '../../assetUrl.js';
import { trackLoad } from '../../state/loadSettle.js';
import { blendedPoseGLSL, vertexCommonPeople } from './people.js';

/** aHide value of a drawn person that only lends its clothes and things. */
export const ONLY_EXTRAS = 0.25;
let loading = null;

/** All bodies, once per page: [{ id, sex, geometry, map, joints }]. */
export function loadRealPeople() {
  loading ??= trackLoad(
    fetch(assetUrl('models/people/people.bin'))
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`people.bin ${r.status}`))))
      .then(async (buf) => {
        const n = new DataView(buf).getUint32(0, true);
        const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
        const base = 4 + n;
        const tex = new THREE.TextureLoader();
        return Promise.all(
          head.people.map(async (p) => {
            const g = new THREE.BufferGeometry();
            const put = (name, Type, size, at, normalized = false) => g.setAttribute(name, new THREE.BufferAttribute(new Type(buf, base + at, p.verts * size), size, normalized));
            put('position', Int16Array, 4, p.position);
            put('normal', Int8Array, 4, p.normal, true);
            put('uv', Uint16Array, 2, p.uv, true);
            put('aLimb', Uint8Array, 4, p.limb);
            put('aWeight', Uint8Array, 4, p.weight, true);
            g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, base + p.index, p.tris * 3), 1));
            const map = await tex.loadAsync(assetUrl(`models/people/${p.id}.webp`));
            map.colorSpace = THREE.SRGBColorSpace;
            map.anisotropy = 4;
            p.crown = crownOf(g, head.unit);
            return { id: p.id, sex: p.sex, geometry: g, map, joints: p, unit: head.unit, avg: clothLight(g, map.image) };
          }),
        );
      }),
  ).catch((err) => {
    console.warn('realistic people failed to load (the drawn people stay):', err);
    return [];
  });
  return loading;
}

/** Where a hat sits on this head: [x, y, z] of its band and the half width of the head there, measured on the body itself. */
function crownOf(g, unit) {
  const { position: p, aLimb } = g.attributes;
  const head = [];
  let top = 0;
  for (let i = 0; i < p.count; i++) if (aLimb.getX(i) === 8) {
    const q = [p.getX(i) * unit, p.getY(i) * unit, p.getZ(i) * unit];
    head.push(q);
    top = Math.max(top, q[1]);
  }
  const y = top - 0.085;
  const ring = head.filter((q) => Math.abs(q[1] - y) < 0.03);
  const span = (k) => [Math.min(...ring.map((q) => q[k])), Math.max(...ring.map((q) => q[k]))];
  const [x0, x1] = span(0), [z0, z1] = span(2);
  return { at: [(x0 + x1) / 2, y, (z0 + z1) / 2], half: (x1 - x0 + z1 - z0) / 4 };
}

/** Average brightness of a body's shirt and trousers in its picture, so they can be dyed another colour. */
function clothLight(g, image) {
  const N = 128;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(image, 0, 0, N, N);
  const px = x.getImageData(0, 0, N, N).data;
  const { uv, aLimb } = g.attributes;
  const sum = [0, 0];
  const n = [0, 0];
  const lin = (v) => (v / 255) ** 2.2;
  for (let i = 0; i < uv.count; i += 3) {
    const l = aLimb.getX(i);
    const k = l === 0 ? 0 : l === 1 || l === 2 || l === 9 || l === 10 ? 1 : -1;
    if (k < 0) continue;
    const u = Math.min(N - 1, Math.max(0, Math.floor(uv.getX(i) * N)));
    const v = Math.min(N - 1, Math.max(0, Math.floor(uv.getY(i) * N)));
    const o = ((image.flipY === false ? v : N - 1 - v) * N + u) * 4;
    const [r, gr, b] = [lin(px[o]), lin(px[o + 1]), lin(px[o + 2])];
    if (k === 0 && gr > 1.45 * b && r > 1.5 * gr && r < 7 * gr) continue; // skin
    sum[k] += 0.3 * r + 0.59 * gr + 0.11 * b;
    n[k]++;
  }
  return sum.map((s, k) => Math.max(0.02, s / Math.max(1, n[k])));
}

/** A vertex may have 16 inputs at most (the instance matrix takes 4): leave out those of the drawn people a scan has no use for. */
const fewerInputs = (glsl) => glsl.replace(/^\s*attribute \w+ (aTop|aBottom|aSkin|aHide|aPart|aLimb|aWeight)\b.*$/gm, '');

/**
 * Clothes: shirt and trousers are dyed in the person's own colours (folds stay, skin is left alone), and a sari is laid on
 * the body itself: blouse, pleats at the waist and the pallu from the right hip over the left shoulder, with a zari border.
 */
const CLOTHES = /* glsl */ `
  {
    vec3 c = diffuseColor.rgb;
    float rg = c.r / (c.g + 0.002), gb = c.g / (c.b + 0.002);
    float skin = smoothstep(1.3, 1.6, gb) * smoothstep(1.35, 1.7, rg) * (1.0 - smoothstep(6.0, 9.0, rg));
    float l = dot(c, vec3(0.3, 0.59, 0.11));
    float top = smoothstep(0.45, 0.6, vCloth.x) * (1.0 - skin);
    float legs = smoothstep(0.45, 0.6, vCloth.y) * smoothstep(0.1, 0.13, vRest.y);
    vec3 dyedTop = vCoat.rgb * clamp(l / uAvg.x, 0.25, 1.7);
    vec3 dyedLegs = vPants.rgb * clamp(l / uAvg.y, 0.3, 1.6);
    c = mix(c, dyedTop, top * vCoat.a);
    c = mix(c, dyedLegs, legs * vPants.a);
    if (vSari * uWoman > 0.5) {
      if (vCloth.y > 0.5 && vRest.y > 0.07 && vRest.y < 0.84) discard; // the skirt covers the legs
      float torso = smoothstep(0.5, 0.7, vCloth.x) * step(abs(vRest.z), 0.21) * step(vRest.y, 1.5);
      float fold = 0.8 + 0.2 * clamp(l / uAvg.x, 0.3, 1.5);
      vec3 cloth = vPants.rgb * fold;
      vec3 gold = vec3(0.5, 0.3, 0.06);
      float d = (vRest.y - 1.02 - (0.19 - vRest.z) * 1.22) * 0.63; // across the pallu: 0 = its middle
      float band = smoothstep(0.1, 0.095, abs(d));
      vec3 pallu = cloth * (0.84 + 0.16 * sin(d * 190.0));
      pallu = mix(pallu, gold, smoothstep(0.078, 0.082, abs(d)));
      vec3 blouse = mix(vec3(dot(vPants.rgb, vec3(0.33))), vPants.rgb, 0.7) * 0.4 * fold;
      c = mix(c, blouse, top * step(1.12, vRest.y));
      c = mix(c, cloth, torso * smoothstep(1.06, 1.04, vRest.y));
      c = mix(c, pallu, torso * band * step(0.98, vRest.y));
    }
    diffuseColor.rgb = c;
  }`;

function bodyMaterial(body, uniforms) {
  const mat = new THREE.MeshLambertMaterial({ map: body.map, alphaTest: 0.4, side: THREE.DoubleSide });
  const j = body.joints;
  const own = {
    uUnit: { value: body.unit },
    uAvg: { value: new THREE.Vector2(...body.avg) },
    uWoman: { value: body.sex === 'f' ? 1 : 0 },
    uHip: { value: new THREE.Vector3(...j.hip) },
    uKnee: { value: new THREE.Vector3(...j.knee) },
    uShoulder: { value: new THREE.Vector3(...j.shoulder) },
    uElbow: { value: new THREE.Vector3(...j.elbow) },
    uNeck: { value: new THREE.Vector3(...j.neck) },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms, own);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${fewerInputs(vertexCommonPeople)}\nattribute vec4 aLimb; attribute vec4 aWeight; attribute vec4 aCoat; attribute vec4 aPants; varying vec3 vTint; varying vec4 vCoat; varying vec4 vPants; varying vec3 vRest; varying vec2 vCloth; varying float vSari;\nuniform float uUnit; uniform vec3 uHip, uKnee, uShoulder, uElbow, uNeck;`)
      .replace('#include <beginnormal_vertex>', `${blendedPoseGLSL()}\nfloat tl = fract(sin(dot(aAnim, vec4(12.99, 78.23, 37.7, 9.1))) * 43758.5);\nvTint = vec3(1.04, 1.0, 0.95) * (0.84 + 0.26 * tl);\nvCoat = aCoat; vPants = aPants; vRest = position.xyz * uUnit; vSari = aFlags.x;\nvCloth = vec2(0.0);\nfor (int k = 0; k < 4; k++) { float l = aLimb[k]; if (l == 0.0 || l == 3.0 || l == 4.0 || l == 11.0 || l == 12.0) vCloth.x += aWeight[k]; else if (l == 1.0 || l == 2.0 || l == 9.0 || l == 10.0) vCloth.y += aWeight[k]; }\nvLamp = aStyle.w; vFace = aLimb.x == 8.0 ? 1.0 : 0.0;\nvec3 objectNormal = bR * vec3(normal);`)
      .replace('#include <begin_vertex>', `float kid = 1.0 - smoothstep(0.72, 0.85, length(instanceMatrix[0].xyz));\nfloat headW = 0.0;\nfor (int k = 0; k < 4; k++) if (aLimb[k] == 8.0) headW += aWeight[k];\nvec3 rest = position * uUnit;\nrest += (rest - uNeck) * vec3(0.3, 0.24, 0.3) * kid * headW;\nvec3 transformed = bR * rest + bT;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFill;\nuniform float uLamp;\nvarying float vLamp;\nvarying float vFace;\nvarying vec3 vTint;\nvarying vec4 vCoat;\nvarying vec4 vPants;\nvarying vec3 vRest;\nvarying vec2 vCloth;\nvarying float vSari;\nuniform vec2 uAvg;\nuniform float uWoman;')
      .replace('#include <map_fragment>', `#include <map_fragment>\n${CLOTHES}\ndiffuseColor.rgb *= vTint;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (uFill * (1.0 + 0.8 * vFace) + uLamp * vLamp * vec3(1.0, 0.9, 0.74));');
  };
  mat.customProgramCacheKey = () => 'brs-real-people';
  return mat;
}

const unit = (x) => { const v = Math.sin(x * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };

/** Which body a person gets, or −1 (porters with a head-load). Children are the same bodies, smaller, with a child's bigger head (KID). */
export function bodyFor(person, phase, bodies) {
  if (!bodies.length || person.headLoad || person.scale < 0.5) return -1;
  const sex = person.kind === 'woman' || person.sari ? 'f' : 'm';
  const own = [];
  if (person.body) for (let i = 0; i < bodies.length; i++) if (person.body.includes(bodies[i].id)) own.push(i);
  if (own.length) return own[Math.floor(unit(phase) * own.length) % own.length];
  for (let i = 0; i < bodies.length; i++) if (bodies[i].sex === sex) own.push(i);
  return own.length ? own[Math.floor(unit(phase) * own.length) % own.length] : -1;
}

/** Real bodies for at most `max` people. `uniforms`: those of the drawn people they stand in for. */
export function createRealCrowd(bodies, uniforms, max) {
  const group = new THREE.Group();
  const meshes = bodies.map((body) => {
    const g = new THREE.BufferGeometry();
    g.setIndex(body.geometry.index);
    for (const [name, a] of Object.entries(body.geometry.attributes)) g.setAttribute(name, a);
    for (const [name, n] of [['aAnim', 4], ['aFlags', 3], ['aStyle', 4], ['aCoat', 4], ['aPants', 4]]) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
    }
    const mesh = new THREE.InstancedMesh(g, bodyMaterial(body, uniforms), max);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.boundingSphere = new THREE.Sphere();
    mesh.receiveShadow = true;
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  });
  return {
    group,
    bodies,
    begin() {
      for (const m of meshes) m.count = 0;
    },
    /** Person k: matrix, source attributes and its index there. Returns true when a real body was given. */
    add(person, phase, matrix, src, i) {
      const b = bodyFor(person, phase, bodies);
      if (b < 0) return null;
      const m = meshes[b];
      const k = m.count++;
      m.setMatrixAt(k, matrix);
      const ga = m.geometry.attributes;
      for (const name of ['aAnim', 'aFlags', 'aStyle']) {
        const n = src[name].itemSize;
        for (let c = 0; c < n; c++) ga[name].array[k * n + c] = src[name].array[i * n + c];
      }
      // everybody in their own colours; those with a job in full uniform, the others keep some of the picture's own look
      person.dye ??= [person.top, person.bottom].map((col) => new THREE.Color(col).toArray());
      const a = person.body ? 1 : person.sari ? 1 : 0.8;
      ga.aCoat.setXYZW(k, ...person.dye[0], a);
      ga.aPants.setXYZW(k, ...person.dye[1], a);
      return { mesh: m, k, joints: bodies[b].joints };
    },
    end(sphere) {
      for (const m of meshes) {
        m.visible = m.count > 0;
        if (!m.visible) continue;
        m.boundingSphere.copy(sphere);
        m.instanceMatrix.needsUpdate = true;
        for (const name of ['aAnim', 'aFlags', 'aStyle', 'aCoat', 'aPants']) m.geometry.attributes[name].needsUpdate = true;
      }
    },
    dispose() {
      for (const m of meshes) {
        for (const name of ['position', 'normal', 'uv', 'aLimb', 'aWeight']) m.geometry.deleteAttribute(name); // shared with the other crowds
        m.geometry.setIndex(null);
        m.geometry.dispose();
        m.material.dispose();
        m.dispose();
      }
    },
  };
}
