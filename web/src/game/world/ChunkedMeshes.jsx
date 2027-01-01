// Draw pre-merged scenery patches (one Kit per 600 m cell, see kit.js): ONE draw call per visible cell, frustum-culled
// by Three.js and hidden beyond `maxDistance` (fog hides them anyway).
//
// Streamed (streaming.js): only patches within maxDistance + STREAM.lead have a mesh and GPU buffers. The others wait
// gzipped (the browser compresses and unpacks them off the main thread); a patch is unpacked about 400 m before it can
// be seen and dropped again behind the train.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { game, route } from '../state/gameStore.js';
import { CellGrid, residency, compactVertices, packArrays, unpackArrays } from './streaming.js';

const canPack = typeof CompressionStream !== 'undefined';
let packing = Promise.resolve(); // one patch at a time, so the other cores stay free for the game

function toGeometry([pos, nor, col, uv, tile], sphere) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
  g.setAttribute('color', new THREE.Float16BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aTile', new THREE.BufferAttribute(tile, 1));
  g.boundingSphere = sphere;
  return g;
}

/** A kit's stored patch: its vertex arrays (`data`), and/or the same gzipped (`packed`). Made once per kit. */
function patchOf(kit) {
  if (kit.patch !== undefined) return kit.patch;
  const g = kit.build();
  kit.geometry = null; // the full-size copy is not needed any more
  if (!g) return (kit.patch = null);
  const a = g.attributes;
  const { nor, col } = compactVertices(a.normal.array, a.color.array);
  const c = g.boundingSphere.center;
  return (kit.patch = { x: c.x, z: c.z, r: g.boundingSphere.radius, sphere: g.boundingSphere, data: [a.position.array, nor, col, a.uv.array, a.aTile.array], packed: null, busy: false });
}

export default function ChunkedMeshes({ kits, material, maxDistance = 1500 }) {
  const world = useMemo(() => {
    const patches = [...kits.values()].map(patchOf).filter(Boolean);
    const w = { group: new THREE.Group(), grid: new CellGrid(patches, 600), patches, loaded: new Map(), alive: true };
    w.show = (p) => {
      if (!w.alive || w.loaded.get(p)) return;
      const mesh = new THREE.Mesh(toGeometry(p.data, p.sphere), material);
      mesh.matrixAutoUpdate = false; // static
      w.loaded.set(p, mesh);
      w.group.add(mesh);
    };
    w.load = (p) => {
      if (p.data) return w.show(p);
      w.loaded.set(p, null); // on its way
      unpackArrays(p.packed).then((data) => {
        p.data = data;
        if (w.loaded.has(p)) w.show(p);
        else w.stow(p); // no longer wanted
      });
      return undefined;
    };
    w.drop = (p) => {
      const mesh = w.loaded.get(p);
      w.loaded.delete(p);
      if (!mesh) return;
      w.group.remove(mesh);
      mesh.geometry.dispose();
      w.stow(p);
    };
    /** Gzip a patch nobody draws, then let its arrays go. */
    w.stow = (p) => {
      if (p.packed) p.data = null;
      if (p.packed || p.busy || !canPack) return;
      p.busy = true;
      packing = packing.then(async () => {
        if (!p.data) return;
        p.packed = await packArrays(p.data);
        p.busy = false;
        if (!w.loaded.has(p)) p.data = null;
      }).catch(() => (p.busy = false)); // it simply stays unpacked
    };
    w.update = (x, z, range) => {
      const { load, drop } = residency(w.grid, w.loaded, x, z, range);
      drop.forEach(w.drop);
      load.forEach(w.load);
    };
    // what the train starts beside must be there on the first frame
    const at = route.sample(game.train?.routeDistance ?? 0);
    w.update(at.x, at.z, maxDistance);
    patches.forEach((p) => w.loaded.has(p) || w.stow(p));
    return w;
  }, [kits, material]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    world.alive = true;
    return () => {
      world.alive = false;
      for (const m of world.loaded.values()) m?.geometry.dispose(); // the patches stay: a remount shows them again
    };
  }, [world]);

  const maxDist = useRef(maxDistance);
  maxDist.current = maxDistance;
  const frame = useRef(0);
  const lastCheck = useRef(new THREE.Vector3(1e9, 0, 0));
  useFrame(({ camera }) => {
    const c = camera.position;
    const jumped = lastCheck.current.distanceToSquared(c) > 150 * 150;
    if (frame.current++ % 10 !== 0 && !jumped) return;
    lastCheck.current.copy(c);
    world.update(c.x, c.z, maxDist.current);
    for (const m of world.group.children) {
      const sphere = m.geometry.boundingSphere;
      m.visible = sphere.center.distanceTo(c) - sphere.radius < maxDist.current;
    }
  });

  return <primitive object={world.group} />;
}
