// Where the animals of this route stand and cross (simulation/wildlife.js plans, the terrain decides). Realistic look only.
import { BRIDGES, LEVEL_CROSSINGS, ROUTE, STATIONS, TUNNELS } from '../config/gameConfig.js';
import { route } from '../state/gameStore.js';
import { planWildlife } from '../simulation/wildlife.js';
import { crossoverLines, extraLines, lines } from './trackLayout.js';
import { terrain } from './terrain.js';
import { onRoad } from './roadLayout.js';
import { inStationYard } from './placement.js';

const OUT = [0, 0];
/** Land covered by tracks at s: [lowest, highest] lat. The same array every call. */
export function trackZone(s) {
  let lo = 0, hi = 0;
  for (const group of [lines, extraLines, crossoverLines]) for (const l of group) if (s > l.from - 10 && s < l.to + 10) {
    const o = l.offsetAt(s);
    lo = Math.min(lo, o);
    hi = Math.max(hi, o);
  }
  OUT[0] = lo - 2.8;
  OUT[1] = hi + 2.8;
  return OUT;
}

/** occ: what stands there already; trees: [{ s, lat }] of the classic scenery. */
export function wildlifeSites(occ, trees = []) {
  const open = (s, half) => {
    if (STATIONS.some((t) => { const r = t.size === 'major' ? 1540 : 620; return s > t.platformStart - r && s < t.platformEnd + r; })) return false;
    if ([...BRIDGES, ...TUNNELS].some((b) => s > b.from - 70 && s < b.to + 70) || LEVEL_CROSSINGS.some((c) => Math.abs(c.s - s) < 90)) return false;
    const y = route.heightAt(s);
    let solid = 0;
    for (const ds of [-half * 0.6, 0, half * 0.6]) for (const lat of [-34, -24, -15, 11, 20, 30]) {
      if (terrain.underwater(s + ds, lat) || onRoad(s + ds, lat, 2, 1) || inStationYard(s + ds, lat)) return false;
      if (Math.abs(terrain.groundY(s + ds, lat) - y) > 0.9 + Math.abs(lat) * 0.1) return false;
      if (occ.at(s + ds, lat) >= 2) solid++;
    }
    return solid < 2 && !trees.some((t) => Math.abs(t.s - s) < half && Math.abs(t.lat) < 38);
  };
  const seed = [...ROUTE.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return planWildlife({ length: route.length, habitat: ROUTE.scenery?.biome ?? 'plains', seed, ok: open, zone: (s) => trackZone(s).slice() });
}
