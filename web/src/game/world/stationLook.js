// Station parts of the Realistic look (setting `look`), after photos of New Delhi
// and other big stations: ribbed pitched platform roofs on steel trusses with a
// green edge, stone-clad column feet, a red edge line, striped bollards at the
// platform end, and the big New Delhi front with its forecourt. Everything goes
// into the station's own ModelBuilder: 0 extra draw calls. Original geometry;
// sizes are game assumptions.
import { pillarFoot } from './models/platformFurniture.js';
import { windowUnit } from './stationRooms.js';
import * as THREE from 'three';
import { PLATFORM_TOP, CANOPY_H } from './stationBuild.js';
import { VEHICLE_TYPES } from './models/roadVehicles.js';
import { REAL_VEHICLES } from './models/realCars.js';
import { seededRandom } from './geometry.js';

const bx = (b, x0, x1, y0, y1, z0, z1, col, opts) => b.box([Math.min(x0, x1), Math.max(x0, x1)], [y0, y1], [Math.min(z0, z1), Math.max(z0, z1)], col, opts);
const BLUE = '#6fa9d6'; // sky-blue sheets, as on the owner's photo of Ramagundam
const WHITE = '#e9eef0';
const RISE = 1.05; // ridge above the eaves

/** One roof stretch from ra to rb over the platform z0…z1 (instead of the flat slab). */
export function realRoof(b, ra, rb, z0, z1, style) {
  const zm = (z0 + z1) / 2;
  const half = (z1 - z0) / 2 - 0.25;
  const slope = Math.atan2(RISE, half);
  const len = half / Math.cos(slope);
  // sheets: 5 m bays, two blue then one white (a light strip), as on the photos
  let k = 0;
  for (let x = ra; x < rb - 0.01; x += 5, k++) {
    const x1 = Math.min(rb, x + 5);
    const col = k % 3 === 2 ? WHITE : BLUE;
    for (const s of [-1, 1]) {
      b.add(new THREE.BoxGeometry(x1 - x, 0.06, len + 0.1), { color: col, mat: 'roof', position: [(x + x1) / 2, CANOPY_H + 0.12 + RISE / 2, zm + (s * half) / 2], rotation: [s * slope, 0, 0] });
    }
  }
  bx(b, ra, rb, CANOPY_H + RISE + 0.1, CANOPY_H + RISE + 0.24, zm - 0.28, zm + 0.28, '#5d6d7a', { mat: 'roof' }); // ridge cap
  // purlins under the sheets
  for (const s of [-1, 1]) {
    for (const t of [0.12, 0.38, 0.64, 0.9]) {
      const z = zm + s * half * t;
      const y = CANOPY_H + RISE * (1 - t) + 0.02;
      bx(b, ra, rb, y - 0.05, y + 0.06, z - 0.04, z + 0.04, '#8b949a');
    }
    // the edge: green fascia with a pale drip strip, and a gutter
    const ze = zm + s * (half + 0.02);
    bx(b, ra, rb, CANOPY_H - 0.34, CANOPY_H + 0.16, ze - 0.04, ze + 0.04, style.trim);
    bx(b, ra, rb, CANOPY_H - 0.4, CANOPY_H - 0.34, ze - 0.05, ze + 0.05, '#e5e2d6');
  }
}

/** A column with its truss at x (instead of the plain post and beam). */
export function realColumn(b, x, zm, width, style) {
  const half = width / 2 - 0.35;
  const steel = style.canopy;
  bx(b, x - 0.13, x + 0.13, PLATFORM_TOP, CANOPY_H + RISE - 0.1, zm - 0.11, zm + 0.11, steel);
  bx(b, x - 0.27, x + 0.27, PLATFORM_TOP, PLATFORM_TOP + 1.2, zm - 0.27, zm + 0.27, '#2c2420');
  pillarFoot(b, x, zm, PLATFORM_TOP, Math.abs(Math.round(x)) % 17);
  bx(b, x - 0.05, x + 0.05, CANOPY_H - 0.14, CANOPY_H - 0.03, zm - half, zm + half, steel); // bottom chord
  for (const s of [-1, 1]) {
    b.beam([x, CANOPY_H + RISE - 0.08, zm], [x, CANOPY_H + 0.0, zm + s * half], 0.09, 0.1, steel); // rafter
    let px = zm;
    for (const t of [0.25, 0.5, 0.75]) {
      const z = zm + s * half * t;
      const top = CANOPY_H + RISE * (1 - t) - 0.08;
      b.beam([x, CANOPY_H - 0.08, px], [x, top, z], 0.05, 0.05, steel);
      b.beam([x, CANOPY_H - 0.08, z], [x, top, z], 0.05, 0.05, steel);
      px = z;
    }
    b.beam([x, PLATFORM_TOP + 3.2, zm], [x, CANOPY_H - 0.1, zm + s * 1.5], 0.09, 0.09, steel); // knee brace
  }
}

/**
 * What stands on a flat station roof, after aerial photos of Secunderabad and Hazrat Nizamuddin: a parapet, a long bay of
 * AC chillers with round fans, stair rooms, white water tanks in pairs, pipes, a newly coated patch and weeds in the corners.
 */
export function roofClutter(b, x0, x1, y, z0, z1, seed = 1) {
  const rand = seededRandom(seed * 977 + 13);
  const cream = '#cbbd9f';
  const w = z1 - z0;
  const P = 0.9;
  for (const [a, c, d, e] of [[x0, x1, z0, z0 + 0.22], [x0, x1, z1 - 0.22, z1], [x0, x0 + 0.22, z0, z1], [x1 - 0.22, x1, z0, z1]]) {
    bx(b, a, c, y, y + P, d, e, cream);
    bx(b, a - 0.04, c + 0.04, y + P, y + P + 0.07, d - 0.04, e + 0.04, '#a39a86');
  }
  bx(b, x0 + 0.3, x1 - 0.3, y, y + 0.02, z0 + 0.3, z1 - 0.3, '#b3a487'); // the old roof skin
  const coat = x0 + (x1 - x0) * (0.15 + rand() * 0.5);
  bx(b, coat, Math.min(x1 - 1, coat + 9 + rand() * 6), y + 0.02, y + 0.035, z0 + w * 0.5, z1 - 0.8, '#ddd9cc'); // newly coated
  let x = x0 + 3 + rand() * 3;
  const along = (len) => {
    const at = x;
    x += len + 2 + rand() * 4;
    return at + len < x1 - 2 ? at : null;
  };
  const stairs = () => {
    const at = along(5);
    if (at === null) return;
    const z = z0 + 1.2;
    const d = Math.min(4, w - 3);
    bx(b, at, at + 5, y, y + 2.7, z, z + d, '#c4b598');
    bx(b, at - 0.35, at + 5.35, y + 2.7, y + 2.9, z - 0.35, z + d + 0.35, '#a99f8a');
    bx(b, at + 1.6, at + 2.7, y, y + 2.1, z + d, z + d + 0.05, '#4b5a5e');
    b.cylinder({ radius: 0.7, length: 1.3, axis: 'y', position: [at + 1.3, y + 3.55, z + d / 2], color: '#e2e0d8', segments: 14 });
    b.cylinder({ radius: 0.7, length: 1.3, axis: 'y', position: [at + 3.2, y + 3.55, z + d / 2], color: '#17191b', segments: 14 });
  };
  const chillers = () => {
    const n = w > 11 ? 3 : 2;
    const at = along(9);
    if (at === null) return;
    for (let k = 0; k < n; k++) {
      const z = z0 + 1.6 + k * 2.7;
      if (z + 1.9 > z1 - 0.6) break;
      bx(b, at, at + 8.4, y, y + 0.3, z - 0.1, z + 2, '#8d8777'); // plinth
      bx(b, at + 0.1, at + 8.3, y + 0.35, y + 1.65, z, z + 1.9, k % 2 ? '#aeb0a8' : '#9c9f98');
      for (let i = 0; i < 9; i++) bx(b, at + 0.2 + i * 0.9, at + 0.96 + i * 0.9, y + 0.5, y + 1.5, z - 0.02, z + 1.92, '#565b5a'); // fins
      for (let i = 0; i < 8; i++) for (const s of [0.5, 1.4]) {
        b.cylinder({ radius: 0.41, length: 0.14, axis: 'y', position: [at + 0.68 + i * 1.02, y + 1.71, z + s], color: '#888c88', segments: 14 });
        b.cylinder({ radius: 0.35, length: 0.15, axis: 'y', position: [at + 0.68 + i * 1.02, y + 1.715, z + s], color: '#151617', segments: 14 });
      }
    }
    bx(b, at - 0.6, at - 0.45, y, y + 0.6, z0 + 0.9, z1 - 1, '#b9ab8e'); // low wall of the bay
    for (const d of [0.3, 0.55]) b.cylinder({ radius: 0.09, length: w - 2.4, axis: 'z', position: [at + 8.5 + d, y + 0.35, (z0 + z1) / 2], color: '#7f8a86', segments: 8 });
  };
  const tanks = () => {
    const at = along(4);
    if (at === null) return;
    bx(b, at, at + 4, y, y + 0.45, z1 - 3.4, z1 - 1, '#a79c86');
    for (const d of [1, 3]) b.cylinder({ radius: 0.85, length: 1.5, axis: 'y', position: [at + d, y + 1.2, z1 - 2.2], color: rand() < 0.7 ? '#dcdad2' : '#1a1c1e', segments: 16 });
  };
  const splits = () => {
    const at = along(6);
    if (at === null) return;
    for (let k = 0; k < 6; k++) bx(b, at + k, at + k + 0.8, y + 0.15, y + 0.8, z0 + 1, z0 + 1.35, '#d3d0c6'); // split AC outdoor units
  };
  const make = [stairs, chillers, tanks, splits];
  for (let k = 0; x < x1 - 6 && k < 24; k++) make[k % make.length]();
  // pipes and cables across the roof with their junction boxes
  for (let k = 0; k < (x1 - x0) / 11; k++) {
    const px = x0 + 2 + rand() * (x1 - x0 - 4);
    b.cylinder({ radius: 0.05, length: w - 1.2, axis: 'z', position: [px, y + 0.1, (z0 + z1) / 2], color: rand() < 0.5 ? '#5d5a52' : '#8f8a7c', segments: 6 });
    bx(b, px - 0.16, px + 0.16, y, y + 0.22, z0 + w * rand() * 0.8 + 0.6, z0 + w * 0.8 + 1, '#6b665b');
  }
  for (const f of [0.35, 0.72]) b.cylinder({ radius: 0.06, length: x1 - x0 - 1.4, axis: 'x', position: [(x0 + x1) / 2, y + 0.12, z0 + w * f], color: '#77736a', segments: 6 });
  // weeds rooted along the wall
  for (let k = 0; k < (x1 - x0) / 3.5; k++) {
    const px = x0 + 0.5 + rand() * (x1 - x0 - 1);
    const pz = rand() < 0.5 ? z0 + 0.4 : z1 - 0.4;
    for (let i = 0; i < 4; i++) b.add(new THREE.ConeGeometry(0.05, 0.3 + rand() * 0.45, 3), { color: rand() < 0.6 ? '#4f6128' : '#7b7436', position: [px + rand() * 0.3, y + 0.2, pz + (rand() - 0.5) * 0.3], rotation: [(rand() - 0.5) * 0.9, 0, (rand() - 0.5) * 0.9] });
  }
}

/** Coach-watering pipe between two tracks: a blue main on short posts, a tap and a hanging hose every coach length. */
export function wateringLine(b, x0, x1, z) {
  const blue = '#2c4c78';
  b.cylinder({ radius: 0.06, length: x1 - x0, axis: 'x', position: [(x0 + x1) / 2, 0.92, z], color: blue, segments: 8 });
  for (let x = x0 + 3; x < x1; x += 6) bx(b, x - 0.04, x + 0.04, -0.2, 0.9, z - 0.04, z + 0.04, x % 12 < 6 ? '#8a3a2c' : '#a7a7a0');
  for (let x = x0 + 6; x < x1; x += 12) {
    b.cylinder({ radius: 0.035, length: 0.3, axis: 'y', position: [x, 1.06, z], color: blue, segments: 6 });
    b.add(new THREE.TorusGeometry(0.33, 0.028, 5, 12, Math.PI), { color: '#9fae2e', position: [x + 0.33, 0.95, z + 0.08], rotation: [Math.PI, 0, 0] });
    bx(b, x - 0.05, x + 0.05, 1.18, 1.22, z - 0.1, z + 0.1, '#a33');
  }
}

/** Platform edge line, soot streaks on the wall and the bollards at the ends. */
export function realPlatformTrim(b, x0, x1, z0, z1) {
  const rand = seededRandom(Math.round(Math.abs(z0) * 97 + x1));
  for (const [edge, s] of [[z0, 1], [z1, -1]]) {
    for (let x = x0 + 1.5; x < x1; x += 1.5) bx(b, x - 0.008, x + 0.008, PLATFORM_TOP - 0.02, PLATFORM_TOP + 0.0085, edge, edge + s * 0.5, '#4a443b'); // joints of the coping stones
    for (let x = x0 + 4; x < x1; x += 7 + rand() * 9) bx(b, x, x + 0.1, 0.1, 0.55 + rand() * 0.3, edge - s * 0.06, edge, '#6d4a36'); // drain pipes
  }
  for (let x = x0 + 9; x < x1 - 5; x += 16 + rand() * 14) {
    const z = z0 + (z1 - z0) * (0.3 + rand() * 0.4);
    bx(b, x - 0.42, x + 0.42, PLATFORM_TOP, PLATFORM_TOP + 0.012, z - 0.42, z + 0.42, rand() < 0.5 ? '#5a5750' : '#7a7468'); // inspection cover
    bx(b, x + 2, x + 3.6, PLATFORM_TOP, PLATFORM_TOP + 0.009, z + 0.6, z + 1.7, '#a39c8f'); // patched floor
  }
  for (const [edge, out] of [[z0, -1], [z1, 1]]) {
    for (let x = x0, i = 0; x < x1; x += 3, i++) bx(b, x, Math.min(x1, x + 3), PLATFORM_TOP - 0.22, PLATFORM_TOP + 0.007, edge + out * 0.012, edge - out * 0.02, i % 2 ? '#a8332a' : '#d9d2c4');
  }
  for (const xe of [x0 + 0.6, x1 - 0.6]) {
    for (let z = z0 + 0.7; z < z1 - 0.5; z += 1.1) {
      for (let k = 0; k < 4; k++) b.cylinder({ radius: 0.075, length: 0.25, axis: 'y', position: [xe, PLATFORM_TOP + 0.125 + k * 0.25, z], color: k % 2 ? '#1c1c1c' : '#e3b21f', segments: 10 });
    }
    bx(b, xe - 0.03, xe + 0.03, PLATFORM_TOP + 0.78, PLATFORM_TOP + 0.84, z0 + 0.6, z1 - 0.6, '#e3b21f');
  }
}

/** Every vehicle's model once, painted, at (x, z): parked in the forecourt. */
export function park(b, type, x, z, yaw, paint, cacheMap) {
  let src = cacheMap.get(type);
  if (!src) {
    const built = (REAL_VEHICLES[type] ?? VEHICLE_TYPES[type].build)();
    src = built.isBufferGeometry ? built : Object.values(built)[0];
    if (src.index) src = src.toNonIndexed();
    cacheMap.set(type, src);
  }
  const g = src.clone();
  g.rotateY(yaw);
  g.translate(x, 0.06, z);
  const c = g.attributes.color;
  const p = new THREE.Color(paint);
  if (c) for (let i = 0; i < c.count; i++) if (c.getX(i) + c.getY(i) + c.getZ(i) > 2.99) c.setXYZ(i, p.r, p.g, p.b);
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (!c) return;
  if (!b.groups.has('frontMetal')) b.groups.set('frontMetal', []);
  b.groups.get('frontMetal').push(g);
}

/**
 * New Delhi's front: a long pale block with tall fins, a taller middle with the lit tricolour band, the porch, the
 * big sign, and the forecourt with parked autos, taxis and cars. z runs away from the tracks towards −z.
 */
export function newDelhiGrand(ctx) {
  const { b, zBack, lights } = ctx;
  const rand = seededRandom(7711);
  const zT = zBack - 1.2; // wall facing the platforms
  const zF = zT - 17; // wall facing the forecourt
  const pale = '#d8d2c4';
  const stone = '#a5624a';
  const glass = '#22333f';
  // main block and wings
  const real = !!b.real;
  const G = PLATFORM_TOP + 4.3; // the hall and rooms below it: stationFronts.js fitOut
  if (real) b.mass = { x0: -78, x1: 78, zF: zT, zB: zF };
  bx(b, -78, 78, real ? G : 0, 11.5, zF, zT, pale);
  bx(b, -78.4, 78.4, 11.5, 12.3, zF - 0.6, zT + 0.4, '#b9b2a4');
  bx(b, -30, 30, 12.3, 19, zF - 1.5, zT - 3, pale);
  bx(b, -31, 31, 19, 19.8, zF - 2.6, zT - 2.4, '#b9b2a4');
  if (real) for (const s of [-1, 1]) bx(b, s * 9, s * 78.2, 0, 1.5, zF - 0.12, zF, stone);
  else bx(b, -78.2, 78.2, 0, 1.5, zF - 0.12, zT + 0.12, stone);
  for (const [zw, out] of [[zT, 1], [zF, -1]]) {
    for (let x = -75; x <= 75; x += 5) {
      if (out < 0 && Math.abs(x) < 17) continue;
      for (const y of [2.6, 7.2]) {
        if (real) {
          if (y > 5 || out < 0) windowUnit(b, x, y, 3.4, 2.9, zw, out, { style: 'modern', frame: '#cfcabd', trim: '#c8c1b2', shade: true, seed: Math.abs(Math.sin(x * 3.3 + y + out)), kind: Math.abs(x) % 15 < 5 ? 1 : 0, sill: 0.5 });
          continue;
        }
        bx(b, x - 1.7, x + 1.7, y, y + 2.9, zw + out * 0.02, zw + out * 0.06, glass, { mat: 'glass' });
        bx(b, x - 0.05, x + 0.05, y, y + 2.9, zw + out * 0.06, zw + out * 0.14, '#cfcabd');
        bx(b, x - 2.1, x + 2.1, y + 2.95, y + 3.1, zw, zw + out * 0.75, '#c8c1b2'); // sun shade
        if (rand() < 0.4) bx(b, x + 0.6, x + 1.5, y - 0.75, y - 0.15, zw, zw + out * 0.4, '#d7d5cd'); // air conditioner
      }
      bx(b, x + 2.3, x + 2.7, real && out > 0 ? G : 1.5, 11.5, zw, zw + out * 0.35, '#c9c2b3');
    }
  }
  // upper middle: fins lit in saffron, white and green
  const TRI = ['#ff8a24', '#f4f1e6', '#2fae55'];
  for (let i = 0; i < 27; i++) {
    const x = -28.6 + i * 2.2;
    const c = TRI[Math.min(2, Math.floor(i / 9))];
    bx(b, x - 0.35, x + 0.35, 13, 18.6, zF - 1.9, zF - 1.5, c, { mat: 'neon' });
  }
  // porch with columns and stairs
  bx(b, -20, 20, 5.8, 6.7, zF - 9, zF, '#c4bdae');
  bx(b, -20.1, 20.1, 6.05, 6.3, zF - 9.08, zF - 9, '#ff9a36', { mat: 'neon' });
  for (let x = -18; x <= 18; x += 6) bx(b, x - 0.4, x + 0.4, 0, 5.8, zF - 8.4, zF - 7.6, stone);
  if (!real) bx(b, -15, 15, 0.3, 4.6, zF - 0.1, zF - 0.04, '#141b20', { mat: 'glass' });
  for (let k = 0; k < 3; k++) bx(b, -20, 20, 0, 0.45 - k * 0.15, zF - 5 - k * 0.4, zF, '#a59d8e');
  for (let x = -15; x <= 15; x += 6) lights.posts.push({ x, y: 5.5, z: zF - 4.5, small: true });
  // forecourt: asphalt, kerbs, bays, a median with palms' planters, a boundary wall
  const zR = zF - 46;
  bx(b, -110, 110, 0, 0.05, zR, zF - 0.1, '#54534f', { mat: 'asphalt' });
  bx(b, -110, 110, 0, 0.16, zF - 12.2, zF - 11.8, '#cfc9ba');
  for (let x = -100; x <= 100; x += 3) if (Math.abs(x) > 22) bx(b, x - 0.05, x + 0.05, 0.05, 0.062, zF - 20, zF - 14.5, '#e6e2d6');
  for (let x = -100; x < 100; x += 6) bx(b, x, x + 3, 0.05, 0.062, zF - 27.1, zF - 26.95, '#e6e2d6');
  bx(b, -90, 90, 0, 0.35, zF - 33.4, zF - 31.4, '#9d9688');
  bx(b, -110, 110, 0, 2.2, zR - 0.25, zR, '#b5a58c');
  for (let x = -108; x <= 108; x += 8) bx(b, x - 0.25, x + 0.25, 0, 2.6, zR - 0.4, zR + 0.15, stone);
  const seen = new Map();
  const colours = ['#e9e8e4', '#e9e8e4', '#b9bdc0', '#77797c', '#8e1f22', '#1e3c66', '#23262a'];
  const any = (list) => list[Math.floor(rand() * list.length)];
  for (let x = -98.5; x <= 98; x += 3) {
    if (Math.abs(x) < 23 || rand() < 0.16) continue;
    park(b, rand() < 0.3 ? 'suv' : 'car', x, zF - 17.2, Math.PI / 2 + (rand() - 0.5) * 0.08, any(colours), seen);
  }
  for (let i = 0; i < 17; i++) park(b, 'auto', -62 + i * 3.5 + rand() * 0.5, zF - 24.4 + rand() * 0.7, (rand() - 0.5) * 0.14, '#ffffff', seen); // the auto queue
  for (let i = 0; i < 9; i++) park(b, i % 4 === 3 ? 'bus' : 'car', -10 + i * 11.5 + rand() * 2, zF - 29.4, (rand() - 0.5) * 0.05, any(['#e9e8e4', '#e3b01c', '#b8321d']), seen);
  for (let i = 0; i < 26; i++) park(b, any(['bike', 'scooter']), 26 + i * 1.05, zF - 10.2, Math.PI / 2 + (rand() - 0.5) * 0.2, any(colours), seen);
  // light masts
  for (let x = -90; x <= 90; x += 30) {
    b.cylinder({ radius: 0.12, length: 11, axis: 'y', position: [x, 5.5, zF - 32.4], color: '#7a8087', segments: 8 });
    for (const s of [-1, 1]) {
      bx(b, x - 0.05, x + 0.05, 10.85, 10.95, zF - 32.4, zF - 32.4 + s * 2.2, '#7a8087');
      bx(b, x - 0.2, x + 0.2, 10.78, 10.86, zF - 32.4 + s * 1.5, zF - 32.4 + s * 2.3, '#fff2d6', { mat: 'lamp' });
      lights.posts.push({ x, y: 10.7, z: zF - 32.4 + s * 1.9 });
    }
  }
  // coloured flood light on the wings, a row of lit windows along the ground floor
  for (const s of [-1, 1]) for (let x = 34; x <= 74; x += 10) bx(b, s * x - 1.2, s * x + 1.2, 12.36, 12.5, zF - 0.7, zF - 0.5, s < 0 ? TRI[0] : TRI[2], { mat: 'neon' });
  // rooftop clutter: tanks, dishes, plant rooms
  roofClutter(b, -77.5, -31.5, 12.3, zF + 0.2, zT - 0.4, 3);
  roofClutter(b, 31.5, 77.5, 12.3, zF + 0.2, zT - 0.4, 4);
  roofClutter(b, -30, 30, 19.8, zF - 1.6, zT - 3.2, 5);
  for (let i = 0; i < 0; i++) {
    const x = -72 + i * 9.6 + rand() * 3;
    if (Math.abs(x) < 33) continue;
    if (rand() < 0.6) b.cylinder({ radius: 0.75, length: 1.5, axis: 'y', position: [x, 13.2, zF + 5 + rand() * 6], color: rand() < 0.7 ? '#17191b' : '#d9d6cc', segments: 12 });
    else bx(b, x - 1.6, x + 1.6, 12.3, 14.6, zF + 6, zF + 9, '#c3baa8');
  }
  // the sign over the porch, seen from the forecourt, and one towards the platforms
  ctx.sign('board', { w: 14, h: 14 / (ctx.boardAspect ?? 3.2), pos: [0, 8.95, zF - 0.85], rotY: Math.PI, double: false });
  return { board: { x: 0, y: 9.2, z: zT + 0.5, w: 11 } };
}
