// RADIO ENGINE: the walkie-talkie. Who calls the driver, what they want, and what the answer changes (simulation/scenarios.js).
import { formation, game, pickTrack, publish, richWorldOn, route, tracksAhead } from '../state/gameStore.js';
import { difficultyFor, LEVEL_CROSSINGS, ROUTE, STATIONS, rakeCount } from '../config/gameConfig.js';
import { yardTrackSpans } from '../routes/buildRoute.js';
import { answerTalk, createTalk, planScenarios, stepTalk } from '../simulation/scenarios.js';
import { sceneRefs } from '../state/sceneRefs.js';
import { audioEngine } from '../audio/audioEngine.js';

let version = -1;
let shown = null;
const ENV = { s: 0, kmh: 0, atStation: false, passed: false, canChoose: null };
const met = new WeakMap();

function plan() {
  const points = new Map();
  for (const y of yardTrackSpans(ROUTE)) if (y.track.offset > 0 && y.base === 0 && !y.atStart) points.set(y.station.id, Math.min(points.get(y.station.id) ?? Infinity, y.fanStart));
  return createTalk(planScenarios({
    start: game.train.routeDistance,
    length: route.length,
    stations: STATIONS.map((t) => ({ id: t.id, name: t.name, s: t.platformEnd - 25, points: points.get(t.id) ?? null })),
    crossings: LEVEL_CROSSINGS.map((c) => c.s),
    wildlife: sceneRefs.wildlife ?? [],
    gangs: richWorldOn() ? (sceneRefs.gangs ?? []).map((g) => g.s) : [],
    coaches: rakeCount(game.settings.coachLivery, game.settings),
  }));
}

/** Once a frame while driving. */
export function stepRadioTalk(dt) {
  if (game.settings.radio === 'off' || game.lesson) { game.talk = null; return; }
  if (version !== game.resetVersion || !game.talk) {
    version = game.resetVersion;
    shown = null;
    game.talk = plan();
  }
  const t = game.talk, tr = game.train;
  ENV.s = tr.routeDistance;
  ENV.kmh = tr.speedMps * 3.6;
  ENV.atStation = tr.speedMps < 0.3 && STATIONS.some((st) => ENV.s > st.platformStart - 20 && ENV.s < st.platformEnd + 60);
  ENV.passed = false;
  for (const a of game.aiTrains ?? []) {
    if (a.state !== 'running') continue;
    const tail = a.front + a.length - ENV.s;
    const was = met.get(a);
    if (was > 0 && tail <= 0 && ENV.s - formation.totalLength < a.front + a.length + 400) ENV.passed = true;
    met.set(a, tail);
  }
  const e = t.plan.events[t.next];
  ENV.canChoose = e?.type === 'loop' && ENV.s >= e.at && difficultyFor(game.settings.difficulty).free ? tracksAhead()?.station.id ?? null : null;
  stepTalk(t, dt, ENV);
  if (t.say) {
    audioEngine.playRadio(t.say);
    t.say = null;
  }
  if (shown !== (t.message?.n ?? 0) + (t.message?.replies ? 0.5 : 0)) {
    shown = (t.message?.n ?? 0) + (t.message?.replies ? 0.5 : 0);
    publish();
  }
}

/** Answer the call (i = 0 or 1: keys Q and Z, or a click). */
export function answerRadio(i) {
  const reply = game.talk?.message?.replies?.[i];
  if (!reply || game.screen !== 'playing') return;
  audioEngine.playClick('switch');
  const track = answerTalk(game.talk, reply.id);
  if (track) pickTrack(track);
  publish();
}
