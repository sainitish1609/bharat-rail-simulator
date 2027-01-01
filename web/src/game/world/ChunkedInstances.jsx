// Draw many copies of one object efficiently.
//
// 1. Instancing: all copies inside a chunk are ONE draw call.
// 2. Chunking: items are grouped into square cells (e.g. 300 m). Three.js
//    skips cells outside the camera's view (frustum culling), and we also hide
//    cells farther away than `maxDistance` — fog hides them anyway. Far cells are
//    taken out of the scene (found with a spatial hash, streaming.js), so a long
//    route with thousands of cells costs the same per frame as a short one.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { game, route } from '../state/gameStore.js';
import { CellGrid } from './streaming.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);
const ACROSS = new THREE.Vector3(0, 0, 1);
const _qt = new THREE.Quaternion();

export default function ChunkedInstances({ items, geometry, material, cellSize = 300, maxDistance = 1500, castShadow = false, receiveShadow = false }) {
  const world = useMemo(() => {
    const g = new THREE.Group();
    const all = [];
    const cells = new Map();
    for (const it of items) {
      const key = `${Math.floor(it.x / cellSize)},${Math.floor(it.z / cellSize)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(it);
    }
    const hasColor = items.some((it) => it.color !== undefined);
    for (const list of cells.values()) {
      const mesh = new THREE.InstancedMesh(geometry, material, list.length);
      list.forEach((it, i) => {
        _p.set(it.x, it.y ?? 0, it.z);
        _q.setFromAxisAngle(UP, it.yaw ?? 0);
        if (it.tilt) _q.multiply(_qt.setFromAxisAngle(ACROSS, it.tilt)); // lies along sloping ground
        _s.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
        mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
        if (hasColor) mesh.setColorAt(i, _c.set(it.color ?? '#ffffff'));
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.castShadow = castShadow;
      mesh.receiveShadow = receiveShadow;
      mesh.matrixAutoUpdate = false; // static: never moves
      const sp = mesh.boundingSphere;
      all.push({ mesh, x: sp.center.x, z: sp.center.z, r: sp.radius, seen: 0 });
    }
    const w = { group: g, all, grid: new CellGrid(all, Math.max(cellSize, 150)), shown: new Set(), tick: 0 };
    w.update = (x, z, range) => {
      w.tick++;
      w.grid.near(x, z, range, (c) => {
        c.seen = w.tick;
        if (!w.shown.has(c)) {
          w.shown.add(c);
          g.add(c.mesh);
        }
      });
      for (const c of w.shown) {
        if (c.seen === w.tick) continue;
        w.shown.delete(c);
        g.remove(c.mesh);
      }
    };
    const at = route.sample(game.train?.routeDistance ?? 0);
    w.update(at.x, at.z, maxDistance); // so the first frame uploads what stands beside the train
    return w;
  }, [items, geometry, material, cellSize, castShadow, receiveShadow]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      for (const c of world.all) c.mesh.dispose(); // frees instance buffers; geometry/material are shared
    },
    [world],
  );

  const maxDist = useRef(maxDistance);
  maxDist.current = maxDistance;
  const frame = useRef(0);
  const lastCheck = useRef(new THREE.Vector3(1e9, 0, 0));
  useFrame(({ camera }) => {
    // 6×/s is plenty for distance culling — but re-check at once after a jump
    // (camera switch, restart, route change) so nothing pops in late
    const jumped = lastCheck.current.distanceToSquared(camera.position) > 150 * 150;
    if (frame.current++ % 10 !== 0 && !jumped) return;
    lastCheck.current.copy(camera.position);
    world.update(camera.position.x, camera.position.z, maxDist.current);
  });

  return <primitive object={world.group} />;
}
