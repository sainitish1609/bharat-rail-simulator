// Things the people with a job carry or wear. Each is its own object (one InstancedMesh per kind), origin where it is held:
// the palm, or the crown line of the head. x forward, y up, z right; metres. Original shapes after photos of Indian stations.
import * as THREE from 'three';
import { ModelBuilder } from '../modelBuilder.js';

const box = (b, x, y, z, c) => b.box(x, y, z, c);
const cyl = (b, r, rt, l, p, c, rot, seg = 12) => b.add(new THREE.CylinderGeometry(rt, r, l, seg), { color: c, position: p, rotation: rot });
const ball = (b, p, s, c) => b.add(new THREE.SphereGeometry(1, 14, 10), { color: c, position: p, scale: s });
const ring = (b, R, r, p, c, rot, arc = Math.PI * 2) => b.add(new THREE.TorusGeometry(R, r, 6, 18, arc), { color: c, position: p, rotation: rot });

const KINDS = {
  suitcase(b) {
    box(b, [-0.26, 0.26], [-0.44, -0.07], [-0.09, 0.09], '#ffffff');
    for (const x of [-0.17, 0.17]) box(b, [x - 0.02, x + 0.02], [-0.445, -0.065], [-0.094, 0.094], '#3a2f28');
    ring(b, 0.055, 0.011, [0, -0.06, 0], '#1c1c1c', null, Math.PI);
    for (const x of [-0.25, 0.25]) for (const y of [-0.43, -0.08]) ball(b, [x, y, 0], [0.025, 0.025, 0.095], '#2a2624');
  },
  lathi(b) {
    cyl(b, 0.014, 0.016, 1.15, [0.1, -0.28, 0.02], '#8a6238', [0, 0, 0.3]);
    cyl(b, 0.019, 0.019, 0.14, [-0.02, 0.07, 0.02], '#2b211a', [0, 0, 0.3]);
  },
  kettle(b) {
    b.add(new THREE.LatheGeometry([[0, -0.3], [0.1, -0.3], [0.125, -0.27], [0.12, -0.17], [0.075, -0.1], [0.05, -0.09]].map(([x, y]) => new THREE.Vector2(x, y)), 18), { color: '#a9a8a2' });
    ball(b, [0, -0.09, 0], [0.055, 0.02, 0.055], '#8f8d86');
    ball(b, [0, -0.07, 0], [0.013, 0.013, 0.013], '#222222');
    cyl(b, 0.022, 0.011, 0.17, [0.15, -0.17, 0], '#9b9a94', [0, 0, -0.8]);
    ring(b, 0.1, 0.009, [0, -0.105, 0], '#3b3a38', null, Math.PI);
    box(b, [-0.13, 0.13], [-0.3, -0.27], [-0.13, 0.13], '#5b2f20');
  },
  rack(b) {
    // wire carrier with small glasses of tea
    for (const y of [-0.01, 0.06]) for (const z of [-0.09, 0.09]) cyl(b, 0.004, 0.004, 0.27, [0.08, y, z], '#8d8f90', [0, 0, Math.PI / 2], 5);
    for (const x of [-0.05, 0.21]) for (const y of [-0.01, 0.06]) cyl(b, 0.004, 0.004, 0.18, [x, y, 0], '#8d8f90', [Math.PI / 2, 0, 0], 5);
    for (const x of [0, 0.08, 0.16]) for (const z of [-0.045, 0.045]) {
      cyl(b, 0.022, 0.029, 0.085, [x, 0.04, z], '#b9c4c2');
      cyl(b, 0.021, 0.026, 0.06, [x, 0.053, z], '#7b4a26');
    }
  },
  basket(b) {
    cyl(b, 0.2, 0.27, 0.09, [0.06, 0.02, 0], '#a57a45', null, 20);
    ring(b, 0.27, 0.014, [0.06, 0.066, 0], '#7d5930', [Math.PI / 2, 0, 0]);
    let k = 0;
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4;
      const r = 0.055 * Math.sqrt(i);
      b.add(new THREE.ConeGeometry(0.042, 0.065, 4), { color: k++ % 3 ? '#b9782f' : '#9c5f22', position: [0.06 + Math.cos(a) * r, 0.085, Math.sin(a) * r], rotation: [i, a, 0] });
    }
    box(b, [0.02, 0.1], [0.06, 0.19], [-0.19, -0.14], '#b5202a'); // sauce bottle
  },
  broom(b) {
    // long stick down and forward to the floor, bundle of grass at its end
    const a = 0.62;
    const at = (l) => [Math.sin(a) * l, -Math.cos(a) * l, 0];
    cyl(b, 0.012, 0.014, 1.15, at(0.18), '#b08a4e', [0, 0, a]);
    cyl(b, 0.1, 0.022, 0.4, at(0.9), '#b79a4c', [0, 0, a], 9);
    cyl(b, 0.027, 0.027, 0.05, at(0.72), '#8c2c22', [0, 0, a]);
  },
  load(b) {
    // cloth ring, a suitcase across it and a bedding roll on top
    ring(b, 0.085, 0.03, [0, 0.02, 0], '#b9a07a', [Math.PI / 2, 0, 0]);
    box(b, [-0.24, 0.24], [0.05, 0.27], [-0.34, 0.34], '#ffffff');
    for (const z of [-0.2, 0.2]) box(b, [-0.245, 0.245], [0.045, 0.275], [z - 0.02, z + 0.02], '#39302a');
    cyl(b, 0.12, 0.12, 0.6, [0, 0.38, 0], '#5c6f4c', [Math.PI / 2, 0, 0]);
    for (const z of [-0.18, 0.18]) ring(b, 0.122, 0.008, [0, 0.38, z], '#c8b795');
  },
  clipboard(b) {
    b.box([-0.03, 0.22], [0, 0.012], [-0.1, 0.1], '#5a4028');
    b.box([-0.01, 0.2], [0.012, 0.016], [-0.088, 0.088], '#e9e6da');
    b.box([0.18, 0.215], [0.012, 0.03], [-0.03, 0.03], '#8e9296');
    for (let i = 0; i < 7; i++) b.box([0.01 + i * 0.022, 0.014 + i * 0.022], [0.016, 0.0165], [-0.07, 0.06], '#55585c');
  },
  flag(b) {
    cyl(b, 0.01, 0.01, 0.62, [0.06, 0.2, 0], '#8a6a3c', [0, 0, -0.2]);
    const g = new THREE.PlaneGeometry(0.46, 0.36, 10, 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 15) * 0.035);
    g.computeVertexNormals();
    b.add(g, { color: '#128a3c', position: [0.36, 0.3, 0], rotation: [0, 0, -0.2] });
  },
  cup(b) {
    cyl(b, 0.026, 0.036, 0.08, [0.02, 0.04, 0], '#a8603c');
    cyl(b, 0.03, 0.03, 0.004, [0.02, 0.078, 0], '#6d4020');
  },
  turban(b) {
    for (let i = 0; i < 4; i++) ring(b, 0.094 - i * 0.012, 0.03, [-0.01, 0.01 + i * 0.026, 0], i % 2 ? '#a5191b' : '#8f1416', [Math.PI / 2 + 0.16 * (i % 2 ? 1 : -1), 0, 0]);
    ball(b, [-0.01, 0.07, 0], [0.085, 0.05, 0.08], '#971618');
  },
  peaked(b) {
    cyl(b, 0.103, 0.1, 0.055, [-0.005, 0.02, 0], '#3a2f22', null, 20);
    cyl(b, 0.1, 0.135, 0.05, [-0.005, 0.07, 0], '#ffffff', null, 20);
    ball(b, [-0.005, 0.093, 0], [0.134, 0.022, 0.134], '#ffffff');
    b.add(new THREE.CylinderGeometry(0.108, 0.125, 0.008, 18, 1, false, 0.5, Math.PI - 1), { color: '#141414', position: [0.03, 0.0, 0], rotation: [0, 0, -0.25] });
    ball(b, [0.104, 0.045, 0], [0.008, 0.016, 0.016], '#c9a63a');
  },
  cap(b) {
    b.add(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), { color: '#ffffff', position: [-0.005, 0, 0], scale: [0.108, 0.085, 0.1] });
  },
};
export const PROP_KINDS = Object.keys(KINDS);

/** One instanced mesh per kind, each with room for `max`. White parts take the instance colour. */
export function createProps(material, max) {
  const group = new THREE.Group();
  const meshes = {};
  for (const [kind, make] of Object.entries(KINDS)) {
    const b = new ModelBuilder();
    make(b);
    const g = Object.values(b.build())[0];
    const m = new THREE.InstancedMesh(g, material, max);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.setColorAt(0, new THREE.Color(1, 1, 1));
    m.frustumCulled = false; // the whole set is hidden beyond 90 m
    m.castShadow = ['suitcase', 'load', 'basket', 'flag'].includes(kind);
    m.receiveShadow = true;
    m.count = 0;
    meshes[kind] = m;
    group.add(m);
  }
  return { group, meshes };
}
/** Material: white vertex colour = the thing's own colour. */
export function createPropMaterial() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', 'vColor = vec4(color, 1.0);\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb = mix(vColor.rgb, instanceColor.rgb, step(2.995, color.r + color.g + color.b));\n#endif');
  };
  mat.customProgramCacheKey = () => 'brs-npc-props';
  return mat;
}
