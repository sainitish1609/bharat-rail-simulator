// The moving parts of every turnout near the camera (Rich scenery): two switch blades sliding between the rails, the bars that tie
// them, slide chairs, and the point machine with its rod. They show how the points are really set: for you (key J or the station
// master), or for another train turning off. One instanced mesh: +1 draw call (+1 in its shadow), ~900 triangles a turnout.
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { formation, game } from '../../state/gameStore.js';
import { TRACK } from '../../config/gameConfig.js';
import { DOWN_LINE_OFFSET } from '../../routes/stationLayouts.js';
import { crossoverLines, extraLines, lines, mainLine, downLine, playerPath } from '../../world/trackLayout.js';
import { aiSpan } from '../../simulation/aiTraffic.js';
import { overPoint, stepPoint } from '../../simulation/points.js';
import { audioEngine } from '../../audio/audioEngine.js';

const LEN = 12, THROW = 0.058, MAX = 24, RANGE = 420;
const FACE = TRACK.gauge / 2 - 0.037; // inner face of the rail the blade lies against

function geometry() {
  const pos = [], col = [], move = [];
  const quad = (a, b, c, d, color, ms) => { for (const [p, m] of [[a, ms[0]], [b, ms[1]], [c, ms[2]], [a, ms[0]], [c, ms[2]], [d, ms[3]]]) { pos.push(...p); col.push(...color); move.push(...m); } };
  const box = (x0, x1, y0, y1, z0, z1, color, m, top = color) => {
    const M = [m, m, m, m];
    quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top, M);
    quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, M);
    quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], color, M);
    quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], color, M);
    quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color, M);
  };
  const slide = (x) => [1 - Math.pow(x / LEN, 1.6), 0];
  const steel = [0.5, 0.5, 0.52], rust = [0.13, 0.075, 0.05], grease = [0.035, 0.032, 0.03], grey = [0.27, 0.29, 0.29];
  const foot = TRACK.railTop - 0.15;
  for (const side of [1, -1]) {
    const N = 10;
    const at = (x) => {
      const t = x / LEN;
      const w = 0.008 + 0.058 * Math.min(1, t * 1.9), out = FACE - THROW - 0.012 * t;
      return { x, top: TRACK.railTop - 0.014 * Math.max(0, 1 - t * 2.5), a: out * side, b: (out - w) * side, m: slide(x) };
    };
    for (let i = 0; i < N; i++) {
      const p = at((i / N) * LEN), q = at(((i + 1) / N) * LEN);
      const ms = [p.m, q.m, q.m, p.m];
      const f = (A, B, C, D, c) => (side > 0 ? quad(A, B, C, D, c, ms) : quad(D, C, B, A, c, [ms[3], ms[2], ms[1], ms[0]]));
      f([p.x, p.top, p.a], [q.x, q.top, q.a], [q.x, q.top, q.b], [p.x, p.top, p.b], steel);
      f([p.x, p.top, p.b], [q.x, q.top, q.b], [q.x, foot, q.b - 0.02 * side], [p.x, foot, p.b - 0.02 * side], rust);
      f([p.x, foot, p.a], [q.x, foot, q.a], [q.x, q.top, q.a], [p.x, p.top, p.a], rust);
    }
    for (let x = 0.3; x < LEN; x += 0.65) box(x - 0.08, x + 0.08, foot - 0.02, foot + 0.006, side * FACE - (side > 0 ? 0.2 : 0), side * FACE + (side > 0 ? 0 : 0.2), grease, [0, 0]); // slide chairs, black with grease
    box(LEN - 0.25, LEN + 0.35, foot, TRACK.railTop - 0.03, side * FACE - (side > 0 ? 0.07 : 0.02), side * FACE + (side > 0 ? 0.02 : 0.07), rust, [0, 0]); // heel block
  }
  for (const x of [0.25, 2.4, 4.8]) box(x - 0.025, x + 0.025, foot + 0.02, foot + 0.05, -FACE + 0.06, FACE - 0.06, [0.3, 0.3, 0.31], slide(x)); // stretcher bars
  // the machine and its rods stand on the outer side: second number = sideways place × the turnout's side
  box(0.05, 0.11, foot + 0.02, foot + 0.05, -0.62, 0.62, [0.33, 0.33, 0.34], [0.9, 1.35]);
  box(-0.35, 0.75, foot - 0.1, foot - 0.02, -0.34, 0.34, [0.1, 0.09, 0.08], [0, 2.12]);
  box(-0.3, 0.7, foot - 0.02, foot + 0.2, -0.24, 0.24, grey, [0, 2.12], [0.33, 0.35, 0.35]);
  box(-0.27, 0.35, foot + 0.2, foot + 0.235, -0.21, 0.21, grey, [0, 2.12], [0.36, 0.38, 0.38]);
  box(0.42, 0.62, foot + 0.2, foot + 0.25, -0.1, 0.1, [0.75, 0.6, 0.08], [0, 2.12]); // crank handle cover
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aMove', new THREE.Float32BufferAttribute(move, 2));
  g.computeVertexNormals();
  return g;
}

/** Every turnout of the route: where its blades begin (s), which way they point, which side the other track leaves. */
function findPoints() {
  const list = [];
  const add = (line, s, dir, base) => {
    if (s < 20 || s > mainLine.to - 20) return;
    if (list.some((p) => p.base === base && Math.abs(p.s - s) < 18 && p.dir === dir)) return;
    const leave = Math.sign(line.offsetAt(s + dir * 60) - base) || 1; // + = to the left of the line
    list.push({ line, s, dir, base, leave, at: -1, extra: line.extra, xo: line.crossover });
  };
  for (const l of lines) {
    if (l === mainLine || l === downLine || l.branch) continue;
    const mid = l.offsetAt((l.from + l.to) / 2);
    const base = downLine && mid < 0 ? DOWN_LINE_OFFSET : 0;
    if (Math.abs(l.offsetAt(l.from) - base) < 0.05) add(l, l.from, 1, base);
    if (Math.abs(l.offsetAt(l.to) - base) < 0.05) add(l, l.to, -1, base);
  }
  for (const l of extraLines) { add(l, l.from, 1, l.extra.base); add(l, l.to, -1, l.extra.base); }
  for (const l of crossoverLines) { add(l, l.from + 2, 1, 0); add(l, l.to - 2, -1, DOWN_LINE_OFFSET); }
  return list;
}

/** Is this turnout wanted for the other track? */
function wanted(p) {
  if (p.extra) {
    for (const t of game.extraAi ?? []) {
      const sp = aiSpan(t);
      if (sp && (t.dir ?? -1) === p.extra.dir && sp[1] > p.s - 900 && sp[0] < p.s + 900) return true;
    }
  }
  if (p.xo) return game.reception?.xFrom !== undefined && Math.abs(game.reception.xFrom - p.xo.from) < 6;
  if (p.base !== 0) return false;
  return playerPath.diversions.some((d) => (Math.abs(d.from - p.s) < 6 || Math.abs(d.to - p.s) < 6));
}

export default function Points() {
  const res = useMemo(() => {
    const g = geometry();
    const set = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);
    set.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aSet', set);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aMove;\nattribute vec2 aSet;').replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed.z += aMove.x * aSet.x * ${THROW} + aMove.y * aSet.y;`);
    };
    mat.customProgramCacheKey = () => 'brs-points';
    const mesh = new THREE.InstancedMesh(g, mat, MAX);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    return { mesh, set, points: findPoints(), near: [], wait: 0 };
  }, []);
  useEffect(() => () => { res.mesh.geometry.dispose(); res.mesh.material.dispose(); res.mesh.dispose(); }, [res]);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.1);
    const lo = game.train.routeDistance - formation.totalLength, hi = game.train.routeDistance;
    for (const p of res.points) {
      const was = p.at;
      if (stepPoint(p, wanted(p), overPoint(p.s, p.dir, lo, hi), game.screen === 'playing' ? dt : 0) && Math.abs(p.at) === 1 && was !== p.at && p.dist < 90) audioEngine.playClick('heavy');
    }
    res.wait -= dt;
    if (res.wait <= 0) {
      res.wait = 0.4;
      res.near.length = 0;
      const A = {}, B = {}, m = new THREE.Matrix4();
      for (const p of res.points) {
        const line = p.base === 0 ? mainLine : downLine;
        line.sample(p.s, A);
        p.dist = Math.hypot(A.x - camera.position.x, A.z - camera.position.z);
        if (p.dist > RANGE || res.near.length >= MAX) continue;
        line.sample(p.s + p.dir * LEN, B);
        const dx = (B.x - A.x) / LEN, dz = (B.z - A.z) / LEN, dy = (B.y - A.y) / LEN;
        m.set(dx, 0, -dz, A.x, dy, 1, 0, A.y, dz, 0, dx, A.z, 0, 0, 0, 1);
        res.mesh.setMatrixAt(res.near.length, m);
        res.near.push(p);
      }
      res.mesh.count = res.near.length;
      res.mesh.visible = res.near.length > 0;
      res.mesh.instanceMatrix.needsUpdate = true;
    }
    res.near.forEach((p, i) => {
      // local z points to the right of the blades' direction; the blades lie towards the side the train does NOT take
      const away = -p.leave * p.dir;
      const ease = Math.sin((p.at * Math.PI) / 2);
      res.set.setXY(i, -away * ease, p.base === 0 ? -p.dir : p.dir);
    });
    res.set.needsUpdate = true;
  });
  return <primitive object={res.mesh} />;
}
