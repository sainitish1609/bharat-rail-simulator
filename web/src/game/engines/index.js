// The engines of the game, each with one job. They share only the `game` object and never call each other;
// this file is the conductor and fixes the order.
//   signalEngine   may we go?      signals, Kavach, vigilance, grip
//   trainEngine    how we move     our train, its hidden parts, all other trains
//   stationEngine  where we stop   stops, doors, guard, announcements
//   sceneryEngine  what is around  weather, tunnels, water, crossings, children
//   radioEngine    who calls us    walkie-talkie calls, small events and what your answer changes
import { game, showToast } from '../state/gameStore.js';
import * as signal from './signalEngine.js';
import * as train from './trainEngine.js';
import * as station from './stationEngine.js';
import * as scenery from './sceneryEngine.js';
import * as radio from './radioEngine.js';

export { signal, train, station, scenery, radio };

/** One fixed physics step (1/60 s). r = what this run has already done (SimulationDriver runFor). */
export function stepEngines(r, dt) {
  const before = game.train.speedMps;
  train.drive(r, signal.protect(game.train, dt), dt);
  station.stepStops(dt);
  const hornCode = train.watch(r, dt);
  station.guardAnswered(r, hornCode);
  signal.stepSignals(dt);
  train.stepTraffic(dt);
  if (game.train.hitBufferStop && before > 0.5) showToast('End of the line — the train hit the buffer stop');
}
