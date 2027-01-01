// Draws the herds of simulation/wildlife.js near the player: elephants, a tiger, chital, nilgai and cattle beside the line and
// walking across it. Realistic look only. One draw call an animal (+1 in its shadow) within 650 m; nothing beyond.
import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { formation, game, route, useGameValue, useQuality } from '../../state/gameStore.js';
import { sceneRefs } from '../../state/sceneRefs.js';
import { KINDS, createWildlife, stepWildlife } from '../../simulation/wildlife.js';
import { aiSpan } from '../../simulation/aiTraffic.js';
import { trackZone } from '../../world/wildlifeSites.js';
import { crossoverLines, extraLines, lines } from '../../world/trackLayout.js';
import { terrain } from '../../world/terrain.js';
import { createAnimal, loadAnimal } from '../../world/models/wildlife.js';

const SEEN = 650, LOAD = 2600, CLOSE = 75;
const env = { trains: [], horn: false, zone: trackZone };
const P = {};
/** Ground under an animal: up the stones of the track it walks over. */
function groundAt(s, lat) {
  let bed = 9;
  for (const group of [lines, extraLines, crossoverLines]) for (const l of group) if (s > l.from && s < l.to) bed = Math.min(bed, Math.abs(lat - l.offsetAt(s)));
  const t = Math.min(1, Math.max(0, (3 - bed) / 1.3));
  return terrain.groundY(s, lat) + 0.3 * t * t * (3 - 2 * t);
}

/** All trains as spans, allocation-free. */
function trains() {
  let n = 0;
  const put = (lo, hi, v, player) => {
    const t = (env.trains[n] ??= {});
    n++;
    t.lo = lo; t.hi = hi; t.v = v; t.player = player;
  };
  const tr = game.train;
  put(tr.routeDistance - formation.totalLength, tr.routeDistance, tr.speedMps * (tr.direction < 0 ? -1 : 1), true);
  for (const list of [game.aiTrains, game.extraAi]) for (const a of list ?? []) {
    if (a.state === 'gone') continue;
    const span = aiSpan(a);
    if (!span) continue;
    const [lo, hi] = span;
    put(lo, hi, (a.dir ?? -1) * a.speed, false);
  }
  env.trains.length = n;
  return env;
}

export default function Wildlife({ sites }) {
  const version = useGameValue((s) => s.resetVersion);
  const world = useMemo(() => ({ live: createWildlife(sites), group: new THREE.Group(), actors: new Map(), models: new Map(), version }), [sites, version]);
  useEffect(() => {
    sceneRefs.wildlife = world.live;
    return () => {
      if (sceneRefs.wildlife === world.live) sceneRefs.wildlife = null;
      for (const list of world.actors.values()) list.forEach((a) => a.dispose());
    };
  }, [world]);
  const quality = useQuality();
  const layers = (quality.fx?.ao ?? 0) > 0 ? 14 : 8; // of hair, on the animals nearest the camera

  useFrame(({ camera, clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    const { live, actors, models, group } = world;
    if (game.screen === 'playing') {
      const e = trains();
      e.horn = !!game.input.horn;
      stepWildlife(live, dt, e);
    }
    const c = camera.position;
    let coats = 4; // animals with real hair at once
    const front = game.renderDistance;
    for (const site of live) {
      site.at ??= route.sample(site.s, {});
      const d = Math.hypot(site.at.x - c.x, site.at.z - c.z);
      if (d > LOAD && Math.abs(site.s - game.renderDistance) > LOAD) continue;
      if (!models.has(site.kind)) {
        models.set(site.kind, null);
        loadAnimal(site.kind).then((m) => models.set(site.kind, m));
      }
      const model = models.get(site.kind);
      let herd = actors.get(site);
      if (!model || d > SEEN) {
        if (herd) for (const a of herd) a.group.visible = false;
        continue;
      }
      if (!herd) {
        herd = [];
        actors.set(site, herd);
      }
      if (herd.length < site.members.length) { // one a frame: no hitch
        const a = createAnimal(model, site.kind, site.members[herd.length]);
        herd.push(a);
        group.add(a.group);
      }
      for (const a of herd) {
        const m = a.m;
        route.sample(m.s, P);
        const x = P.x + P.lx * m.lat, z = P.z + P.lz * m.lat;
        const ch = Math.cos(m.h), sh = Math.sin(m.h);
        const dx = Math.cos(P.heading) * ch + P.lx * sh, dz = Math.sin(P.heading) * ch + P.lz * sh;
        const half = KINDS[site.kind].len * 0.28 * m.scale;
        const y1 = groundAt(m.s + ch * half, m.lat + sh * half), y2 = groundAt(m.s - ch * half, m.lat - sh * half);
        const far = Math.hypot(x - c.x, z - c.z);
        a.group.visible = true;
        a.group.position.set(x, (y1 + y2) / 2, z);
        a.group.rotation.set(0, Math.atan2(-dz, dx), Math.atan2(y1 - y2, half * 2), 'YXZ');
        // they watch the train come by: the head turns to its front, as far as a neck turns
        let look = null;
        const gap = front - m.s;
        if (gap > -140 && gap < 260 && game.train.speedMps > 0.5 && (m.act !== 'walk' || gap > -60)) {
          const to = Math.atan2(-m.lat, Math.max(-60, Math.min(20, gap)));
          let d = to - m.h;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          if (Math.abs(d) < 2.2) look = Math.max(-1.15, Math.min(1.15, d));
        }
        const hairs = far < 16 && coats > 0 ? layers : far < 32 && coats > 0 ? 6 : 0;
        if (hairs) coats--;
        a.pose(clock.elapsedTime, dt, KINDS[site.kind].stride, far > CLOSE, far / Math.max(0.3, camera.zoom), look, hairs);
      }
    }
  });
  return <primitive object={world.group} />;
}
