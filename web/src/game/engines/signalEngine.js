// SIGNAL ENGINE: signals, Kavach, the vigilance device and grip on the rail. It decides what the train MAY do.
// Order in a physics step (engines/index.js): protect() before the train moves, step() after it has moved.
import { game, showToast, currentSpeedLimit, failJourney, emergencyBrake, kavachActive, richWorldOn } from '../state/gameStore.js';
import { updateSignalling, nextStopSignalAfter } from '../simulation/signalling.js';
import { incidentInputs, startCautiousRun } from '../simulation/incidents.js';
import { difficultyFor, JOURNEY, SPEED_LIMITS, ROUTE } from '../config/gameConfig.js';
import { adhesionMu, applyEmergency } from '../simulation/trainSimulation.js';
import { updateKavach } from '../simulation/kavach.js';
import { updateVcd } from '../simulation/vcd.js';
import { JOURNEY_STATE } from '../simulation/journeyManager.js';
import { mainSpan } from '../simulation/aiTraffic.js';
import { viewHidden } from '../simulation/weatherTimeline.js';
import { envState } from '../world/environment.js';
import { audioEngine } from '../audio/audioEngine.js';

// Objects reused every physics step instead of allocating new ones (no garbage-collection pauses). None of the receivers
// keeps a reference to them. A field set to `undefined` reads exactly like a missing one there.
const STEP_ENV = { curveRadius: Infinity, grade: 0, bankerTE_kN: 0, mu: undefined, extraBrake: undefined, cutTraction: undefined, throttleOff: undefined, ventBp: undefined, free: false };
const LIMITS_AHEAD = [];
const LIMIT_POOL = [];
const RED_AHEAD = { distance: 0, name: '' };
const KAVACH_CTX = { speedMps: 0, front: 0, lineLimitKmh: 0, limitsAhead: LIMITS_AHEAD, redAhead: RED_AHEAD, passedRedBy: 0 };
const AI_SPANS = [];
const SPAN_POOL = [];
const AHEAD_SPANS = [];
const AHEAD_POOL = [];
const SIGNAL_CTX = { front: 0, speed: 0, dt: 0, stopIndex: 0, rightAway: null, dwellDone: false, aiSpans: AI_SPANS, aheadSpans: AHEAD_SPANS };
const EMPTY = [];

/** Is the weather hiding the line ahead? (GR 9.02(3): fog, rain, dust storm → 8 km/h) */
function viewObscured() {
  return game.settings.weather === 'fog' || viewHidden({ fog: envState.fog ?? 0, rain: envState.rain ?? 0 });
}

/** React to signals: SPAD consequences follow the difficulty; a cleared home is announced. */
function handleSignalEvent(ev) {
  if (ev.type === 'spad') {
    game.stats.spads++;
    const mode = difficultyFor(game.settings.difficulty).spad;
    const name = ev.signal.name;
    if (mode === 'free') {
      showToast(`You passed ${name} at red. A train may be ahead.`, 3500);
      return;
    }
    if (!game.train.emergency) emergencyBrake(); // stop at once — what a loco pilot must do after a SPAD
    if (mode === 'end') {
      failJourney(`Signal passed at danger: ${name}`);
      return;
    }
    if (mode === 'penalty') game.journey.spadPenalties++;
    showToast(mode === 'penalty' ? `SPAD — ${name} passed at danger (−25). Never pass a red signal.` : `SPAD — you passed ${name} at danger! Stop before a red signal.`, 5000);
    audioEngine.playClick('heavy');
  } else if (ev.type === 'authorised') {
    const night = game.settings.timeOfDay === 'night';
    showToast(`Waited ${night ? '2 minutes (night)' : '1 minute'} at ${ev.signal.name}. GR 9.02: whistle '-----' (hold H ~3 s), then proceed with great caution to the next stop signal.`, 6000);
  } else if (ev.type === 'passedAuthorised') {
    const next = nextStopSignalAfter(game.signalling, ev.signal.s);
    const r = startCautiousRun(game.incidents, { signalS: ev.signal.s, nextStopSignalS: next?.s, obscured: viewObscured() });
    showToast(`Passing ${ev.signal.name} at 'On' with authority — max ${r.kmh} km/h${next ? ` until ${next.name}` : ''}, ready to stop short of any obstruction.`, 5000);
  } else if (ev.type === 'cleared' && ev.signal.s - game.train.routeDistance < 1500) {
    showToast(`${ev.signal.name} cleared — proceed with caution`, 2800);
  }
}

/**
 * Kavach, the vigilance device and adhesion, per difficulty/settings. Runs
 * every physics step; returns the extra inputs for stepTrain (STEP_ENV: the
 * same object every step, so use it before the next call).
 */
const prev = { lever: 0, buzz: false, kavachBuzz: false };
export function protect(train, dt) {
  const diff = difficultyFor(game.settings.difficulty);
  const out = STEP_ENV;
  out.free = !!diff.free;
  out.extraBrake = undefined;
  out.cutTraction = undefined;
  out.throttleOff = undefined;
  out.ventBp = undefined;
  // adhesion: wet rail in rain, damp in fog; sand restores grip
  out.mu = diff.adhesion ? adhesionMu({ rain: envState.rain ?? 0, fog: game.settings.weather === 'fog' ? 1 : (envState.fog ?? 0), sanding: game.input.sand }) : undefined;

  // Kavach: supervise the line speed, restrictions ahead and the end of authority
  const k = game.kavach;
  if (kavachActive()) {
    const front = train.routeDistance;
    let n = 0;
    for (const l of game.runLimits ?? SPEED_LIMITS) {
      if (l.from > front && l.from - front < 2000) {
        const o = (LIMIT_POOL[n] ??= { distance: 0, kmh: 0, label: null });
        o.distance = l.from - front;
        o.kmh = l.kmh;
        o.label = l.reason;
        LIMITS_AHEAD[n++] = o;
      }
    }
    LIMITS_AHEAD.length = n;
    RED_AHEAD.distance = JOURNEY.bufferStop - front;
    RED_AHEAD.name = 'Buffer stop';
    let passedRedBy = 0;
    for (const sig of game.signalling?.up ?? EMPTY) {
      if (sig.spad) passedRedBy = Math.max(passedRedBy, front - sig.s);
      // a failed automatic signal passed with GR 9.02 authority is no longer the end of authority
      if (sig.s > front && sig.aspect === 'red' && !sig.authorised && sig.s - front < RED_AHEAD.distance) {
        RED_AHEAD.distance = sig.s - front;
        RED_AHEAD.name = sig.name;
        break;
      }
    }
    const kc = KAVACH_CTX;
    kc.speedMps = train.speedMps;
    kc.front = front;
    kc.lineLimitKmh = currentSpeedLimit(train);
    kc.passedRedBy = passedRedBy;
    const ev = updateKavach(k, kc);
    if (ev === 'intervene') {
      game.stats.kavachInterventions++;
      showToast(`Kavach: overspeed — throttle off, brakes applied until ${Math.round(k.permittedKmh)} km/h`, 3000);
      audioEngine.playClick('heavy');
    } else if (ev === 'warn') {
      showToast(`Kavach warning: overspeed — slow down to ${Math.round(k.permittedKmh)} km/h`, 2600);
      audioEngine.playClick('lever');
    } else if (ev === 'trip') showToast('Kavach TRIP — emergency brake', 3000);
    // the cab buzzer sounds while Kavach warns or brakes (shared with VCD/ACP by key)
    const buzz = k.state !== 'normal';
    if (buzz !== prev.kavachBuzz) audioEngine.setBuzzer((prev.kavachBuzz = buzz), 'kavach');
    if (k.emergency && !train.emergency) applyEmergency(train);
    if (k.brakeDemand > 0) {
      out.extraBrake = k.brakeDemand;
      out.cutTraction = true;
    }
    if (k.throttleOff) out.throttleOff = true; // lever back to 0 until the speed is down to the limit
  } else if (k.state !== 'normal') {
    k.state = 'normal';
    k.brakeDemand = 0;
    k.throttleOff = false;
  }
  if (!kavachActive() && prev.kavachBuzz) audioEngine.setBuzzer((prev.kavachBuzz = false), 'kavach');

  // VCD: act every 60 s (button V, moving the throttle > 3 %, or sanding)
  if (diff.vcd) {
    const leverMoved = Math.abs(train.lever - prev.lever) > 0.03;
    if (leverMoved) prev.lever = train.lever;
    const ack = game.vcdAck || leverMoved || game.input.sand;
    game.vcdAck = false;
    const ev = updateVcd(game.vcd, { speedKmh: train.speedMps * 3.6, ack, leverZero: Math.abs(train.lever) < 0.02, dt });
    if (ev === 'warn') showToast('VCD — press V (vigilance) within 8 seconds', 3000);
    if (ev === 'penalty') {
      applyEmergency(train);
      game.stats.vcdPenalties++;
      showToast('VCD penalty brake! Throttle to 0, wait 160 s, then press V to reset.', 5000);
    }
    if (ev === 'reset') showToast('VCD reset', 1500);
    const buzz = game.vcd.phase === 'warning';
    if (buzz !== prev.buzz) audioEngine.setBuzzer((prev.buzz = buzz));
    if (game.vcd.phase === 'penalty') out.cutTraction = true;
  } else {
    game.vcdAck = false;
    prev.lever = train.lever;
    if (prev.buzz) audioEngine.setBuzzer((prev.buzz = false));
  }
  // alarm chain pulled: the coach's vent valve drains the brake pipe until reset
  if (incidentInputs(game.incidents).ventBp) out.ventBp = true;
  return out;
}

/** After the train has moved: occupancy from every train → aspects, signals passed, the loop set for us. */
export function stepSignals(dt) {
  const train = game.train;
  // MT4: the home signal ahead is set for the loop (told once, about 700 m before the crossover)
  const recp = game.reception;
  if (recp && !recp.told && train.routeDistance > recp.xFrom - 700 && train.routeDistance < recp.xFrom) {
    recp.told = true;
    showToast(`Home signal set for the loop line · PF ${recp.platform ?? recp.trackId} · ${recp.kmh} km/h over the points`, 5000);
  }
  if (game.signalling) {
    const j = game.journey;
    // opposing trains on the down line as [sMin, sMax] spans (pooled arrays)
    let n = 0;
    for (const ai of game.aiTrains ?? EMPTY) {
      if (ai.state === 'waiting') continue;
      const span = (SPAN_POOL[n] ??= [0, 0]);
      span[0] = ai.front;
      span[1] = ai.front + ai.length;
      AI_SPANS[n++] = span;
    }
    // MT2/MT3: the parts of extra-line trains still on a main line (Rich scenery only; drawn only then)
    let m = 0;
    // MT4: an opposing train on the down main over the crossover holds the home signal before it
    const rec = game.reception;
    if (rec && !rec.up) {
      const a = rec.xFrom - 60;
      const b = rec.xTo + 300;
      for (let k = 0; k < n; k++) {
        if (AI_SPANS[k][1] > a && AI_SPANS[k][0] < b) {
          const span = (AHEAD_POOL[m] ??= [0, 0]);
          span[0] = rec.xFrom;
          span[1] = rec.xTo;
          AHEAD_SPANS[m++] = span;
          break;
        }
      }
    }
    if (game.extraAi?.length && richWorldOn()) {
      for (const ai of game.extraAi) {
        const line = ROUTE.extraLines?.[ai.line];
        const span = line && mainSpan(ai, line, (AHEAD_POOL[m] ??= [0, 0]));
        if (!span) continue;
        if (ai.dir === 1) AHEAD_SPANS[m++] = span; // on the player's line
        else {
          const copy = (SPAN_POOL[n] ??= [0, 0]); // on the down main: an opposing train
          copy[0] = span[0];
          copy[1] = span[1];
          AI_SPANS[n++] = copy;
        }
      }
    }
    AI_SPANS.length = n;
    AHEAD_SPANS.length = m;
    const sc = SIGNAL_CTX;
    sc.front = train.routeDistance;
    sc.speed = train.speedMps;
    sc.dt = dt;
    sc.stopIndex = j.stopIndex;
    sc.rightAway = j.rightAway;
    // the starter clears a few seconds before the guard's whistle
    sc.dwellDone = j.state === JOURNEY_STATE.DWELL && j.dwellTimer < 4;
    const evs = updateSignalling(game.signalling, sc);
    for (const ev of evs) handleSignalEvent(ev);
  }
}
