// SCENERY ENGINE: the world round the train as it changes. Weather, tunnels, water and road beside the line, level
// crossings, children who wave. (Loading and unloading of the scenery itself is streamed by world/streaming.js.)
import { game, showToast, formation } from '../state/gameStore.js';
import { MAX_FRAME_DELTA, ROAD, ROUTE, consistFor } from '../config/gameConfig.js';
import { tunnelAt } from '../routes/activeRoute.js';
import { terrain } from '../world/terrain.js';
import { weatherAt, weatherNews } from '../simulation/weatherTimeline.js';
import { KID_SPOTS } from '../components/People/Crowds.jsx';
import { sceneRefs } from '../state/sceneRefs.js';
import { audioEngine } from '../audio/audioEngine.js';

const EMPTY = [];
/** L2: move the run's weather along its timeline; tell the crew when a change begins. */
function updateWeather(w) {
  const t = w.clock + w.offset;
  weatherAt(w, t, w.live);
  if (t - w.told > 5 || t < w.told) w.told = t; // switched to Changing mid-run, or skipped ahead: no backlog of news
  for (const msg of weatherNews(w, w.told, t)) showToast(msg, 4500);
  w.told = t;
}

/** 0..1: how close the highway is to the train. */
export function roadProximity(s) {
  if (!ROAD) return 0;
  const out = Math.max(0, ROAD.from - s, s - ROAD.to);
  return 0.75 * (1 - Math.min(1, out / 250));
}

/** 0..1: open water beside the line (sea, estuary) for the surf/wind ambience. */
function waterProximity(s) {
  if (!ROUTE.ambience.sea || !terrain.hasWater) return 0;
  let wet = 0;
  for (const lat of [-160, -70, 70, 160]) if (terrain.underwater(s, lat)) wet += 0.25;
  return wet * ROUTE.ambience.sea;
}

/** Route distance of the camera's viewpoint for on-train views (null = outside the train). */
function viewpointS(front) {
  switch (game.cameraMode) {
    case 'cab':
      return front - 2;
    case 'interior':
      return front - 33;
    case 'door':
      return front - 45;
    case 'rear':
      return front - formation.totalLength;
    default:
      return null;
  }
}

/** Once a frame: the run's weather clock. */
export function stepWeather(delta) {
  if (game.screen === 'playing' && game.weatherRun) {
    game.weatherRun.clock += Math.min(delta, MAX_FRAME_DELTA); // its own clock: weather moves even while standing at a platform
    if (game.settings.weather === 'changing') updateWeather(game.weatherRun);
  }
}

/** Once a frame while driving: children shouting as the train goes by. */
export function waveKids(r) {
  const train = game.train;
  const front = train.routeDistance;
  // village children shouting as the train goes by
  for (const ks of KID_SPOTS) {
    if (!r.kids.has(ks) && Math.abs(front - ks) < 1500) audioEngine.loadOnDemand('kids'); // fetch the shouts well before the first group (once)
    if (!r.kids.has(ks) && train.speedMps > 4 && Math.abs(front - 30 - ks) < 25) {
      r.kids.add(ks);
      audioEngine.playKids(game.cameraMode === 'interior' && consistFor(game.settings.coachLivery).type !== 'icf' ? 0.25 : 0.8);
    }
  }
}

const CROSSING = { bell: false, distance: Infinity };
/** The nearest level crossing: how far, and does its bell ring? */
export function nearestCrossing() {
  const front = game.train.routeDistance;
  // nearest level crossing (its bell rings while its gates are closing/closed)
  let lcBell = false;
  let lcDistance = Infinity;
  for (const lc of sceneRefs.lcState ?? EMPTY) {
    const d = Math.abs(front - lc.s);
    if (d < lcDistance) {
      lcDistance = d;
      lcBell = lc.closing;
    }
  }
  CROSSING.bell = lcBell;
  CROSSING.distance = lcDistance;
  return CROSSING;
}

/** Once a frame: tunnel darkness and water beside the line, smoothed into t (tunnelTrain, tunnelCam, water). */
export function stepSurroundings(t, delta) {
  const front = game.train.routeDistance;
  const d = Math.min(delta, 0.1);
  const inT = tunnelAt(front - 30) ? 1 : 0;
  t.tunnelTrain += (inT - t.tunnelTrain) * Math.min(1, d * 3);
  const vs = viewpointS(game.renderDistance);
  const camIn = vs !== null && tunnelAt(vs, -6) ? 1 : 0;
  t.tunnelCam += (camIn - t.tunnelCam) * Math.min(1, d * 2.5);
  sceneRefs.tunnelDark = t.tunnelCam;
  t.waterT -= delta;
  if (t.waterT <= 0) {
    t.waterT = 0.5;
    t.water = waterProximity(front);
  }
}
