// The realistic parts of the WAP-7 cab (look: 'realistic'), after photos of the real one (IRFCA "Under the hood – WAP7"; viewed only):
// one pressed front frame with two big round-cornered windscreens in black rubber, guard bars outside, cream paint, wire-cage fans on a
// bracket with their cable, a moulded desk edge, screwed panels, patterned seats, ceiling beam and duct. Drawn with the cab's own mesh.
// Sizes are read from photos by eye (no drawing was found).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LOCO_DIM } from './trainModels.js';

const HL = LOCO_DIM.halfLength;
const RUBBER = '#131415';
const STEEL = '#8f9396';
export const REAL_PAINT = { WALL: '#d8d1bd', CEIL: '#e3dfd0', DESK: '#b9bdb8', TRIM: '#c9c3b0', SEAT: '#3d4c60' };

/** A rounded rectangle as a path (x0…x1, y0…y1, corner r). */
function rounded(path, x0, y0, x1, y1, r) {
  path.moveTo(x0 + r, y0);
  path.lineTo(x1 - r, y0);
  path.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0);
  path.lineTo(x1, y1 - r);
  path.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2);
  path.lineTo(x0 + r, y1);
  path.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI);
  path.lineTo(x0, y0 + r);
  path.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5);
  return path;
}
const pane = (x0, y0, x1, y1, r, grow = 0) => rounded(new THREE.Path(), x0 - grow, y0 - grow, x1 + grow, y1 + grow, r + grow);
/** A plate with round-cornered openings. */
function plate(outer, holes, depth, r = 0.02, bevel = 0) {
  const sh = rounded(new THREE.Shape(), ...outer, r);
  sh.holes = holes.map((h) => pane(...h));
  return new THREE.ExtrudeGeometry(sh, { depth, curveSegments: 8, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });
}
/** A rubber seal round an opening. */
function seal([x0, y0, x1, y1, r], w, depth) {
  const sh = rounded(new THREE.Shape(), x0 - w * 0.4, y0 - w * 0.4, x1 + w * 0.4, y1 + w * 0.4, r + w * 0.4);
  sh.holes = [pane(x0, y0, x1, y1, r, -w * 0.6)];
  return new THREE.ExtrudeGeometry(sh, { depth, curveSegments: 8, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 2 });
}

/** Front frame, side windows, ceiling, fans. W = inner half width, FLOOR = floor height. */
export function addRealShell(b, { W, paint }) {
  const slope = Math.atan2(0.42, 1.1);
  const H = Math.hypot(0.42, 1.1);
  // windscreen plane: x = across (+z of the cab), y = up along the glass, z = towards the driver
  const glass = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(-Math.sin(slope), Math.cos(slope), 0), new THREE.Vector3(-Math.cos(slope), -Math.sin(slope), 0)).setPosition(HL - 0.08, 2.62, 0);
  const panes = [
    [-W + 0.1, 0.05, -0.1, H - 0.06, 0.11],
    [0.1, 0.05, W - 0.1, H - 0.06, 0.11],
  ];
  b.add(plate([-W - 0.02, -0.02, W + 0.02, H + 0.02], panes, 0.045, 0.01, 0.006), { color: paint.WALL, matrix: glass.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.03)) });
  for (const p of panes) {
    b.add(seal(p, 0.034, 0.014), { color: RUBBER, matrix: glass.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.018)) });
    // guard bars outside the glass
    for (let k = 1; k <= 4; k++) {
      const x = p[0] + ((p[2] - p[0]) * k) / 5;
      b.add(new THREE.CylinderGeometry(0.0045, 0.0045, H - 0.1, 6), { color: '#4b4f52', position: [x, H / 2, -0.16], matrix: glass });
    }
    // screws round the frame
    for (let k = 0; k < 7; k++) for (const y of [p[1] - 0.033, p[3] + 0.036]) b.add(new THREE.CylinderGeometry(0.006, 0.006, 0.004, 8), { color: STEEL, rotation: [Math.PI / 2, 0, 0], position: [p[0] + 0.1 + ((p[2] - p[0] - 0.2) * k) / 6, y, 0.023], matrix: glass });
  }
  // roller sun blind, rolled up over the driver's pane
  b.cylinder({ radius: 0.028, length: 1.1, axis: 'z', position: [HL - 0.58, 3.68, -0.72], color: '#2b2e2c', segments: 14 });
  for (const z of [-1.28, -0.16]) b.box([HL - 0.62, HL - 0.53], [3.64, 3.73], [z - 0.008, z + 0.008], STEEL);

  // ---- side windows: one opening with a rounded front corner, rubber seal, two sliding panes in an aluminium frame
  for (const s of [1, -1]) {
    const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(s > 0 ? 1 : -1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, s > 0 ? 1 : -1)).setPosition(HL - 0.77, 0, s * W);
    const win = [-0.66, 2.84, 0.66, 3.56, 0.09];
    b.add(plate([-0.74, 2.8, 0.74, 3.62], [win], 0.05, 0.01), { color: paint.WALL, matrix: m });
    b.add(seal(win, 0.03, 0.012), { color: RUBBER, matrix: m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.014)) });
    for (const x of [-0.03, 0.03]) b.add(new THREE.BoxGeometry(0.028, 0.72, 0.02), { color: '#a9adae', position: [x, 3.2, 0.02], matrix: m });
    b.add(new THREE.BoxGeometry(0.09, 0.02, 0.03), { color: '#2a2d30', position: [0.1, 3.16, -0.01], matrix: m });
    // arm rest under it
    b.add(new RoundedBoxGeometry(0.8, 0.05, 0.1, 3, 0.02), { color: '#23272b', position: [HL - 1.05, 2.79, s * (W - 0.045)] });
  }

  // ---- ceiling: cross beam, duct with its louvres, conduits
  b.box([HL - 1.16, HL - 1.06], [3.94, 4.02], [-W, W], paint.TRIM);
  b.add(new RoundedBoxGeometry(1.5, 0.14, 0.44, 3, 0.03), { color: paint.CEIL, position: [HL - 1.85, 3.96, 0.15] });
  for (let k = 0; k < 9; k++) b.add(new THREE.BoxGeometry(0.05, 0.006, 0.34), { color: '#6c6f6c', position: [HL - 1.25 - k * 0.07, 3.888, 0.15], rotation: [0, 0, 0.5] });
  for (const z of [-1.1, -1.04, 1.12]) b.cylinder({ radius: 0.011, length: 2.0, axis: 'x', position: [HL - 1.55, 4.0, z], color: '#a7a392', segments: 8 });

  // ---- wire-cage fans on brackets in the front corners
  for (const s of [-1, 1]) {
    const c = new THREE.Matrix4().compose(new THREE.Vector3(HL - 0.86, 3.6, s * 1.24), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s * 0.5, 0.2)), new THREE.Vector3(1, 1, 1));
    const turn = [0, Math.PI / 2, 0];
    const on = (p) => new THREE.Vector3(...p).applyMatrix4(c).toArray();
    for (const [x, r] of [[-0.05, 0.05], [-0.045, 0.085], [-0.03, 0.118], [0, 0.135], [0.035, 0.12]]) b.add(new THREE.TorusGeometry(r, 0.0022, 5, 30), { color: '#2b2e31', position: [x, 0, 0], rotation: turn, matrix: c });
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      const rim = [0, Math.cos(a) * 0.135, Math.sin(a) * 0.135];
      const mid = [-0.045, Math.cos(a) * 0.085, Math.sin(a) * 0.085];
      const hub = [-0.052, Math.cos(a) * 0.02, Math.sin(a) * 0.02];
      for (const [p, q] of [[rim, mid], [mid, hub]]) b.beam(on(p), on(q), 0.0035, 0.0035, '#2b2e31');
    }
    for (let k = 0; k < 3; k++) b.add(new THREE.BoxGeometry(0.004, 0.1, 0.07), { color: '#3a4048', position: [-0.01, 0.06, 0], rotation: [0, 0.5, 0], matrix: c.clone().multiply(new THREE.Matrix4().makeRotationX((k * Math.PI * 2) / 3)) });
    b.cylinder({ radius: 0.042, length: 0.09, axis: 'x', position: [0.05, 0, 0], color: '#33373b', segments: 16, matrix: c });
    b.box([HL - 0.87, HL - 0.83], [3.6, 3.96], [s * 1.33 - 0.012, s * 1.33 + 0.012], '#3b3f43');
    b.beam([HL - 0.8, 3.58, s * 1.27], [HL - 0.72, 3.9, s * 1.4], 0.008, 0.008, '#1a1b1c');
  }
}

/** Desk edge, panel screws, louvred speedometer hood, papers and the other things on and round the desk. */
export function addRealDesk(b, { XB, YB, XT, YT, FLOOR, W, paint }) {
  // moulded rubber edge along the driver's desk and the assistant's
  for (const [z0, z1, x] of [[-1.12, 0.46, HL - 1.02], [0.62, W, HL - 0.88]]) b.cylinder({ radius: 0.026, length: z1 - z0, axis: 'z', position: [x, YB - 0.024, (z0 + z1) / 2], color: '#2a2d2f', segments: 14 });
  // panel frames: a steel lip below and above, with screws
  const up = new THREE.Vector3(XT - XB, YT - YB, 0).normalize();
  const nrm = new THREE.Vector3(-up.y, up.x, 0);
  const h = Math.hypot(XT - XB, YT - YB);
  const lean = -Math.atan2(XT - XB, YT - YB);
  const at = (t, out, z) => [XB + up.x * t + nrm.x * out, YB + up.y * t + nrm.y * out, z];
  for (const t of [0.006, h - 0.006]) b.add(new THREE.BoxGeometry(0.012, 0.014, 1.62), { color: '#34383b', position: at(t, 0.006, -0.31), rotation: [0, 0, lean] });
  for (const z of [-1.1, -0.88, -0.66, -0.4, -0.1, 0.2, 0.44]) for (const t of [0.014, h - 0.014]) b.add(new THREE.CylinderGeometry(0.005, 0.005, 0.004, 8), { color: '#b9bdbf', position: at(t, 0.014, z), rotation: [0, 0, lean + Math.PI / 2] });
  // edge lamps (hooded) over the panels
  for (const z of [-0.95, -0.35, 0.95]) b.add(new RoundedBoxGeometry(0.07, 0.03, 0.2, 2, 0.01), { color: '#1d1f21', position: [XT - 0.02, YT + 0.035, z] });
  // working timetable and caution order on the desk, a pen, a torch and a steel water bottle
  b.add(new THREE.BoxGeometry(0.15, 0.012, 0.21), { color: '#e9e4d2', position: [HL - 0.68, YB + 0.008, 0.24], rotation: [0, 0.12, 0] });
  b.add(new THREE.BoxGeometry(0.14, 0.002, 0.2), { color: '#f4d9dd', position: [HL - 0.69, YB + 0.016, 0.25], rotation: [0, 0.2, 0] });
  b.add(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 8), { color: '#20409a', position: [HL - 0.66, YB + 0.021, 0.23], rotation: [Math.PI / 2, 0.5, 0] });
  b.cylinder({ radius: 0.034, length: 0.2, position: [HL - 0.6, YB + 0.1, 0.84], color: '#a8adb0', segments: 18 });
  b.cylinder({ radius: 0.022, length: 0.035, position: [HL - 0.6, YB + 0.217, 0.84], color: '#23262a', segments: 14 });
  // walkie-talkie holder and handset on the centre pillar's foot
  b.add(new RoundedBoxGeometry(0.05, 0.16, 0.065, 2, 0.012), { color: '#1c1e20', position: [HL - 0.2, 2.72, 0.2], rotation: [0, 0, 0.3] });
  b.cylinder({ radius: 0.005, length: 0.14, position: [HL - 0.25, 2.86, 0.2], color: '#111', segments: 8 });
  // fire extinguisher on the back wall, driver's side
  b.cylinder({ radius: 0.07, length: 0.42, position: [HL - 2.5, FLOOR + 0.5, -1.25], color: '#b3201c', segments: 18 });
  b.add(new THREE.SphereGeometry(0.07, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), { color: '#b3201c', position: [HL - 2.5, FLOOR + 0.71, -1.25] });
  b.cylinder({ radius: 0.02, length: 0.07, position: [HL - 2.5, FLOOR + 0.8, -1.25], color: '#1c1c1c' });
  // skirting and wall joints
  for (const s of [-1, 1]) {
    b.box([HL - 2.6, HL - 0.1], [FLOOR, FLOOR + 0.09], [s * W - 0.012, s * W + 0.012], '#5d605c');
    for (const x of [HL - 2.0, HL - 1.45]) b.box([x - 0.012, x + 0.012], [FLOOR + 0.09, 2.78], [s * W - 0.006, s * W + 0.006], paint.TRIM);
  }
}

/** One crew seat: moulded cushions in patterned cloth, piping, arm rests, lever. */
export function addRealSeat(b, { z, FLOOR, paint }) {
  const x = HL - 1.5;
  b.cylinder({ radius: 0.05, length: 0.36, position: [x, FLOOR + 0.18, z], color: '#2a2c2e', segments: 18 });
  b.cylinder({ radius: 0.17, length: 0.02, position: [x, FLOOR + 0.02, z], color: '#33373a', segments: 22 });
  b.box([x - 0.2, x + 0.2], [FLOOR + 0.36, FLOOR + 0.41], [z - 0.2, z + 0.2], '#2a2c2e');
  b.add(new RoundedBoxGeometry(0.5, 0.13, 0.5, 4, 0.05), { color: paint.SEAT, position: [x, FLOOR + 0.475, z] });
  const back = new THREE.Matrix4().compose(new THREE.Vector3(x - 0.3, FLOOR + 0.5, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 0.14)), new THREE.Vector3(1, 1, 1));
  b.add(new RoundedBoxGeometry(0.12, 0.68, 0.48, 4, 0.05), { color: paint.SEAT, position: [0, 0.38, 0], matrix: back });
  b.add(new RoundedBoxGeometry(0.1, 0.2, 0.3, 4, 0.04), { color: paint.SEAT, position: [0.005, 0.86, 0], matrix: back });
  for (const s of [-1, 1]) {
    b.add(new RoundedBoxGeometry(0.11, 0.6, 0.06, 3, 0.025), { color: '#2b3644', position: [0.03, 0.37, s * 0.21], matrix: back }); // side bolsters
    b.add(new RoundedBoxGeometry(0.36, 0.045, 0.07, 3, 0.02), { color: '#1f2224', position: [x - 0.08, FLOOR + 0.76, z + s * 0.29] });
    b.box([x - 0.26, x - 0.22], [FLOOR + 0.5, FLOOR + 0.75], [z + s * 0.29 - 0.012, z + s * 0.29 + 0.012], '#2a2c2e');
  }
  // the cloth's woven dots
  for (let i = 0; i < 6; i++) for (let k = 0; k < 7; k++) b.add(new THREE.BoxGeometry(0.004, 0.018, 0.018), { color: (i + k) % 2 ? '#7d93ab' : '#a3a78f', position: [0.061, 0.12 + k * 0.085, -0.15 + i * 0.06], rotation: [Math.PI / 4, 0, 0], matrix: back });
}
