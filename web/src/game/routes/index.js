// Route registry. Route files are plain data (a few KB each), so they are
// imported statically; the expensive part — building the 3D world — only
// happens for the route that is actually selected (see activeRoute.js).
import ndlsGzb from './ndls-gzb.js';
import ndlsReal from './ndls-real.js';
import bhorGhat from './bhor-ghat.js';
import konkan from './konkan.js';
import pamban from './pamban.js';
import gatimaan from './gatimaan.js';
import howrahBandel from './howrah-bandel.js';
import { NETWORK } from '../network/indiaNetwork.js';
import { legRouteDef, parseLegId, findLeg } from '../network/planner.js';

export const ROUTE_DEFS = [ndlsGzb, bhorGhat, konkan, pamban, gatimaan, howrahBandel];
/** Showcase scenes: listed after the classic routes, kept apart so those stay exactly six. */
export const SCENE_DEFS = [ndlsReal];
const FIXED = [...ROUTE_DEFS, ...SCENE_DEFS];
export const DEFAULT_ROUTE_ID = ndlsGzb.id;

// Bharat Network legs (net-<from>-<to>) are generated from the network data on
// first use and cached. They are not in ROUTE_DEFS, so the classic route list
// is unchanged; they are reached through the network map.
const legDefs = new Map();
function networkLegDef(id) {
  if (!legDefs.has(id)) legDefs.set(id, legRouteDef(NETWORK, id));
  return legDefs.get(id);
}

export function getRouteDef(id) {
  if (parseLegId(id)) return networkLegDef(id) ?? ndlsGzb;
  return FIXED.find((r) => r.id === id) ?? ndlsGzb;
}
export function isRouteId(id) {
  const leg = parseLegId(id);
  if (leg) return !!findLeg(NETWORK, leg.from, leg.to);
  return FIXED.some((r) => r.id === id);
}
