// Names and numbers on the owner's coach models in the Realistic look: the train's name board over the windows, the coach
// code plate (S1, B2 …), class and coach number, as on photos of running trains. Everything in one texture: 1 draw call.
// The coach numbers are made up; the plate shows each coach's own place in the train (attribute aNo, acLettering.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DEVANAGARI } from '../textures.js';

const W = 1024;
const H = 1024;
const CELL = 128;
const LATIN = 'Helvetica, Arial, sans-serif';

/** Largest |z| of the model near (x, y): the boards sit on its real side wall. */
export function sideAt(parts, x, y, r = 0.35) {
  let z = 0;
  for (const p of parts) {
    const a = p.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) if (Math.abs(a.getY(i) - y) < r && Math.abs(a.getX(i) - x) < 4) z = Math.max(z, Math.abs(a.getZ(i)));
  }
  return z;
}

/** parts: the model's meshes; spec: { letter, hindi, english, ink, y, from, to } (from/to: { hindi, name }). */
export function coachBoards(parts, { letter, hindi, english, ink = '#f0efe8', y = 3.16, classX = -5.2, from, to }) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const text = (s, x, ty, px, font, col, max) => {
    g.font = `bold ${px}px ${font}`;
    g.fillStyle = col;
    g.fillText(s, x, ty, max);
  };
  // the train board: enamelled steel, chipped and rusty at the rim
  g.fillStyle = '#5b3a26';
  g.fillRect(0, 0, W, 150);
  g.fillStyle = '#1e2f6e';
  g.fillRect(7, 7, W - 14, 136);
  text(from.hindi, 220, 48, 58, DEVANAGARI, '#f2c93a', 400);
  text(to.hindi, 804, 48, 58, DEVANAGARI, '#f2c93a', 400);
  text(from.name.toUpperCase(), 220, 108, 40, LATIN, '#f3f0e4', 400);
  text(to.name.toUpperCase(), 804, 108, 40, LATIN, '#f3f0e4', 400);
  text('↔', 512, 74, 84, LATIN, '#f3f0e4');
  for (let i = 0; i < 70; i++) {
    g.fillStyle = `rgba(${70 + ((i * 37) % 40)},40,24,${0.15 + ((i * 13) % 10) / 22})`;
    g.fillRect((i * 197) % W, i % 3 ? ((i * 53) % 2) * 138 : (i * 71) % 150, 3 + ((i * 7) % 12), 2 + ((i * 5) % 9));
  }
  // class name, and the coach number low on the side
  text(hindi, 256, 205, 76, DEVANAGARI, ink, 500);
  text(english, 768, 205, 70, LATIN, ink, 500);
  for (let k = 0; k < 24; k++) {
    const x = (k % 8) * CELL;
    const cy = 256 + Math.floor(k / 8) * 256;
    g.fillStyle = '#17503a';
    g.fillRect(x + 8, cy + 4, 112, 112);
    g.fillStyle = '#e8d23a';
    g.beginPath();
    g.arc(x + 64, cy + 60, 50, 0, 7);
    g.fill();
    text(`${letter}${k + 1}`, x + 64, cy + 64, 52, LATIN, '#151515', 86);
    text(`${19 + (k % 5)}${4127 + k * 131}`, x + 64, cy + 190, 40, LATIN, ink, 120);
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const geos = [];
  const put = ([x0, y0, x1, y1], w, x, py, numbered) => {
    const z = sideAt(parts, x, py, 0.12) + 0.012;
    for (const side of [1, -1]) {
      const q = new THREE.PlaneGeometry(w, (w * (y1 - y0)) / (x1 - x0));
      [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].forEach(([px, qy], i) => q.attributes.uv.setXY(i, px / W, 1 - qy / H));
      q.setAttribute('aCell', new THREE.Float32BufferAttribute(new Float32Array(4).fill(numbered ? 1 : 0), 1));
      if (side < 0) q.rotateY(Math.PI);
      geos.push(q.translate(x, py, side * z));
    }
  };
  put([0, 0, W, 150], 1.9, 1.6, y);
  put([0, 155, W, 255], 2.3, classX, y);
  put([8, 260, 120, 372], 0.26, -0.15, y, true);
  put([0, 416, 128, 476], 0.62, 7.6, 1.5, true);
  const geometry = mergeGeometries(geos, false);
  geos.forEach((q) => q.dispose());
  geometry.userData.numbered = true;
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const material = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0 });
  material.name = 'CoachBoards';
  material.onBeforeCompile = (sh) => {
    sh.vertexShader = `attribute float aNo;\nattribute float aCell;\n${sh.vertexShader}`.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      vec2 cell = aCell * vec2(mod(aNo, 8.0) * 0.125, -floor(aNo / 8.0) * 0.25);
      vMapUv += cell; vEmissiveMapUv += cell;`,
    );
  };
  material.customProgramCacheKey = () => 'brs-coach-boards';
  return { geometry, material };
}

/** What is written on each model. */
export const BOARDS = {
  'icf-blue': { letter: 'S', hindi: 'शयनयान', english: 'SLEEPER CLASS', y: 3.12, classX: -2.2 }, // between the gold number and SLEEPER already on the model
  'icf-utkrisht': { letter: 'S', hindi: 'शयनयान', english: 'SLEEPER CLASS', ink: '#3a2a22', y: 3.12 },
  'lhb-red': { letter: 'B', hindi: 'वातानुकूलित 3 टियर', english: 'A.C. 3 TIER', y: 3.2 },
  'lhb-blue': { letter: 'C', hindi: 'वातानुकूलित कुर्सीयान', english: 'A.C. CHAIR CAR', y: 3.2 },
};
