// STATION ENGINE: stops, platforms, doors and boarding, the guard, and what the loudspeakers say.
import { game, showToast, currentSpeedLimit, formation, journeyCfg, origin as originStation, destination as destinationStation } from '../state/gameStore.js';
import { JOURNEY, STATIONS } from '../config/gameConfig.js';
import { updateJourney, stopsOf } from '../simulation/journeyManager.js';
import { boardingState } from '../simulation/boarding.js';
import { hasLongBlast } from '../simulation/hornCodes.js';
import { WELCOME_CODES } from '../audio/announcementClips.js';
import { sceneRefs } from '../state/sceneRefs.js';
import { audioEngine } from '../audio/audioEngine.js';

const ANNOUNCE_CTX = {}; // reused every frame
const WELCOMES = new Set(WELCOME_CODES);
/** What the station near the train can announce (audio/stationAnnouncer.js), or null when announcements are off. */
export function announceContext(front, stn, freight) {
  if (game.settings.announcements === 'off' || !stn) return null;
  const c = ANNOUNCE_CTX;
  const stop = stopsOf(JOURNEY)[game.journey.stopIndex];
  const speed = Math.abs(game.train.speedMps);
  c.code = stn.code;
  c.welcome = WELCOMES.has(stn.code);
  c.origin = originStation.code;
  c.destination = destinationStation.code;
  c.freight = freight;
  c.loop = game.reception?.stationId === stn.id;
  c.late = stop?.scheduled ? game.journey.elapsed - stop.scheduled : 0;
  c.state = null;
  if (stn.id === originStation.id) c.state = speed < 0.5 && front <= stn.platformEnd ? 'standing' : null;
  else if (stop?.stationId === stn.id && front < stn.platformEnd) c.state = speed < 0.5 ? 'standing' : 'approach';
  return c;
}

/**
 * 1 on a platform, fading to 0 about 400 m away (station ambience). s is where
 * the LISTENER is (cab, seat, doorway, outside camera) — not the rear of the
 * train, or a long train would still hear the platform from a kilometre away.
 */
const STATION_FADE_M = 400;
export function stationProximity(s) {
  let best = 0;
  for (const st of STATIONS) {
    const d = Math.max(0, st.platformStart - s, s - st.platformEnd);
    const k = 1 - Math.min(1, d / STATION_FADE_M);
    best = Math.max(best, k * k); // falls away quickly once off the platform
  }
  return best;
}
/** Platform list of a station on the active route (L4 boarding: which side the doors open). */
function platformsOf(stationId) {
  const list = STATIONS.find((st) => st.id === stationId)?.layout?.platforms ?? null;
  const rec = game.reception;
  if (!list || rec?.stationId !== stationId) return list;
  // MT4: received on a loop: the platform edges as seen from that track (nearest edge first)
  if (loopPlatforms.rec !== rec) {
    loopPlatforms.rec = rec;
    loopPlatforms.list = list.map((p) => ({ ...p, lat: (p.lat ?? []).map((e) => e - rec.lat).sort((a, b) => Math.abs(a) - Math.abs(b)) }));
  }
  return loopPlatforms.list;
}
const loopPlatforms = { rec: null, list: null };

export function nearestStation(s) {
  let best = null;
  let bestD = Infinity;
  for (const st of STATIONS) {
    const d = Math.abs(s - (st.platformStart + st.platformEnd) / 2);
    if (d < bestD) {
      bestD = d;
      best = st;
    }
  }
  return best;
}

const JOURNEY_TOASTS = {
  arrived: (st) => `Arrived at ${st.name} — passengers boarding`,
  rightAway: (st, next) => `Right away! Guard's whistle — next stop ${next?.name ?? ''}`,
  missed: (st) => `Ran through ${st.name} without stopping (−20)`,
  early: (st) => `Left ${st.name} before the right-away (−8)`,
};

/** One step: stop zones, dwell, right-away, doors. */
export function stepStops(dt) {
  const train = game.train;
  updateJourney(game.journey, train, dt, journeyCfg, currentSpeedLimit(train));
  // L4 boarding: doors and passengers at a halt (Train.jsx draws the doors and walkers from it)
  game.boarding = boardingState(game.journey, journeyCfg, platformsOf);
}

/** The driver answers the guard's right-away. */
export function guardAnswered(r, hornCode) {
  const train = game.train;
  // D1: the driver acknowledges the guard's right-away with a long blast ('--', IRFCA)
  if (r.depart) {
    if (hornCode && hasLongBlast(hornCode)) {
      game.stats.guardAcks++;
      r.depart = null;
      showToast("Horn '--' — right-away acknowledged", 1800);
    } else if (game.journey.elapsed - r.depart.at > 30 && train.routeDistance - r.depart.s > 300) r.depart = null;
  }
}

/** Once a frame: arrivals, missed stops, the guard's whistle. */
export function stationEvents(r) {
  const train = game.train;
  const events = game.journey.events;
  while (events.length) {
    const ev = events.shift();
    const stops = stopsOf(JOURNEY);
    const i = game.journey.stopIndex;
    const st = ev === 'arrived' ? stops[i] : stops[Math.max(0, i - 1)];
    if (ev === 'rightAway') {
      audioEngine.playGuardWhistle(game.cameraMode === 'cab' ? 0.45 : 0.8);
      r.depart = { at: game.journey.elapsed, s: train.routeDistance };
      game.stats.guardSignals++;
      sceneRefs.guardSignal = { s: train.routeDistance - formation.totalLength, until: performance.now() + 14000 };
    }
    if (ev === 'arrived') audioEngine.playClick('switch');
    showToast(JOURNEY_TOASTS[ev](st, stops[i]), 3200);
  }
}

/** Once a frame while driving: the first whistle of the run. */
export function firstWhistle(r) {
  const front = game.train.routeDistance;
  // the guard's "right away" whistle from the rear, shortly after the start
  if (!r.whistled && r.playing > 2.5) {
    r.whistled = true;
    audioEngine.playGuardWhistle(game.cameraMode === 'cab' ? 0.45 : 0.8);
    r.depart = { at: game.journey.elapsed, s: front };
    game.stats.guardSignals++;
    sceneRefs.guardSignal = { s: front - formation.totalLength, until: performance.now() + 14000 };
  }
}
