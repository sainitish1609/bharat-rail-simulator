// Realistic look: a multiple-aspect colour-light signal as it stands beside Indian main lines, after photos: a tall
// black lamp case with a deep hood over every lens, on a tubular post painted in black and white bands, with the
// ladder and its safety hoops behind, the telephone box, the cable box at the foot and a concrete base. Home signals
// carry the route indicator: arms of five white lenses each. Local +x faces the driver; the lenses are at LAMP_Y.
import * as THREE from 'three';
import { ModelBuilder } from '../modelBuilder.js';

/** Where the lit lens sits (local x): just inside the hood, so the hood shades it as on the real thing. */
export const REAL_LENS_X = 0.19;
const LENSES = [4.7, 4.3, 3.9, 3.5]; // top yellow, green, yellow, red: the same heights as LAMP_Y in Signals.jsx
const BLACK = '#151617';
const STEEL = '#a4a9ab';

/** A hood: an open half tube over the lens, longest at the top. */
function hood(b, x, y, z, r, len, matrix) {
  const g = new THREE.CylinderGeometry(r, r * 1.04, len, 16, 1, true, -Math.PI * 0.78, Math.PI * 1.56);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, p.getY(i) + (1 - p.getZ(i) / r) * len * 0.22); // cut back towards the bottom
  g.computeVertexNormals();
  const inner = g.clone();
  inner.scale(0.94, 1, 0.94);
  inner.index.array.reverse();
  inner.computeVertexNormals();
  // cylinder axis y → -x, its +z side → up
  const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)).setPosition(x + len / 2, y, z);
  if (matrix) m.premultiply(matrix);
  b.add(g, { color: BLACK, matrix: m });
  b.add(inner, { color: '#0c0c0d', matrix: m });
}

export function buildRealSignal({ route = false } = {}) {
  const b = new ModelBuilder();
  b.box([-0.42, 0.42], [-0.3, 0.42], [-0.42, 0.42], '#b0aa9e');
  b.box([-0.36, 0.36], [0.42, 0.5], [-0.36, 0.36], '#c2bcb0');
  b.cylinder({ radius: 0.17, length: 0.05, position: [0, 0.525, 0], color: '#5e6366', segments: 16 }); // base flange and its bolts
  for (let k = 0; k < 4; k++) b.cylinder({ radius: 0.018, length: 0.07, position: [Math.cos(k * 1.571 + 0.785) * 0.135, 0.56, Math.sin(k * 1.571 + 0.785) * 0.135], color: '#3a3d3f', segments: 6 });
  // post: 140 mm tube in bands
  const bands = 9;
  for (let k = 0; k < bands; k++) b.cylinder({ radius: 0.07, length: 2.6 / bands + 0.001, position: [0, 0.55 + (2.6 * (k + 0.5)) / bands, 0], color: k % 2 ? '#1b1c1d' : '#e4e2da', segments: 16 });
  b.cylinder({ radius: 0.062, length: 1.9, position: [-0.06, 4.05, 0], color: STEEL, segments: 14 });
  // lamp case: front plate, body, cap, door hinges and ventilator
  b.box([-0.04, 0.16], [3.2, 5.0], [-0.17, 0.17], BLACK);
  b.box([0.16, 0.175], [3.17, 5.03], [-0.21, 0.21], '#101112');
  b.box([-0.08, 0.2], [5.0, 5.03], [-0.19, 0.19], '#1e2021');
  b.cylinder({ radius: 0.06, length: 0.1, position: [0.04, 5.07, 0], color: '#1e2021', segments: 12 });
  for (const y of LENSES) {
    b.cylinder({ radius: 0.112, length: 0.02, axis: 'x', position: [0.183, y, 0], color: '#26292b', segments: 20 });
    b.cylinder({ radius: 0.095, length: 0.012, axis: 'x', position: [0.19, y, 0], color: '#121a1c', segments: 20 }); // the unlit lens
    hood(b, 0.18, y, 0, 0.118, 0.34);
    b.box([-0.06, -0.035], [y - 0.13, y + 0.13], [-0.13, 0.13], '#232526'); // a door behind every lamp
  }
  // number plate, and the signal-post telephone below it
  b.box([0.08, 0.1], [2.22, 2.44], [-0.17, 0.17], '#efede4');
  b.box([0.1, 0.104], [2.27, 2.39], [-0.1, 0.1], '#2a2a2a');
  b.box([0.07, 0.2], [1.42, 1.72], [-0.1, 0.1], '#8d9496');
  b.box([-0.2, 0.2], [0.02, 0.55], [0.5, 0.78], '#8d9496'); // cable box beside the base
  b.box([-0.22, 0.22], [0.55, 0.58], [0.48, 0.8], '#9da3a5');
  b.cylinder({ radius: 0.022, length: 2.7, position: [-0.085, 1.85, 0.05], color: '#2a2b2c', segments: 8 }); // cable up the post
  // ladder behind, leaning a little, with hoops round the climber and a small platform
  const lx = (y) => -0.72 + ((y - 0.45) / 3.9) * 0.34;
  for (const z of [-0.19, 0.19]) b.beam([lx(0.45), 0.45, z], [lx(5.2), 5.2, z], 0.012, 0.045, STEEL);
  for (let y = 0.7; y < 4.4; y += 0.3) b.cylinder({ radius: 0.011, length: 0.38, axis: 'z', position: [lx(y), y, 0], color: STEEL, segments: 6 });
  for (const y of [3.35, 3.95, 4.55, 5.15]) b.add(new THREE.TorusGeometry(0.36, 0.011, 5, 16, Math.PI), { color: STEEL, position: [lx(y) - 0.0, y, 0], rotation: [Math.PI / 2, 0, Math.PI / 2] });
  for (const a of [-0.9, 0, 0.9]) b.cylinder({ radius: 0.009, length: 1.8, position: [lx(4.25) - Math.cos(a) * 0.36, 4.25, Math.sin(a) * 0.36], color: STEEL, segments: 5 });
  b.box([-0.5, -0.08], [3.02, 3.045], [-0.3, 0.3], '#7f8587');
  for (const y of [1.5, 3.0]) for (const z of [-0.19, 0.19]) b.beam([lx(y), y, z], [0, y, z * 0.3], 0.012, 0.03, STEEL);
  if (route) {
    // route indicator: one arm up to the left, one level to the left, five white lenses each
    for (const ang of [0.62, 1.35]) {
      const m = new THREE.Matrix4().makeRotationX(-ang).setPosition(0.02, 5.16, 0);
      b.add(new THREE.BoxGeometry(0.07, 1.28, 0.2), { color: BLACK, position: [0.06, 0.78, 0], matrix: m });
      for (let k = 0; k < 5; k++) {
        b.add(new THREE.CylinderGeometry(0.065, 0.065, 0.012, 14), { color: '#a7adaf', position: [0.1, 0.28 + k * 0.245, 0], rotation: [0, 0, Math.PI / 2], matrix: m });
        const at = new THREE.Vector3(0.1, 0.28 + k * 0.245, 0).applyMatrix4(m);
        hood(b, at.x, at.y, at.z, 0.078, 0.2);
      }
    }
    b.cylinder({ radius: 0.16, length: 0.14, axis: 'x', position: [0.06, 5.16, 0], color: BLACK, segments: 18 });
  }
  return b.build().body;
}
