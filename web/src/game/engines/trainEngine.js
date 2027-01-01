// TRAIN ENGINE: everything that rolls. The player's train (forces, air brake, couplers, brake and motor heat, diesel), what
// happens on board (alarm chain, horn codes) and all the other trains.
import { game, showToast, route, formation, richWorldOn } from '../state/gameStore.js';
import { SPEED_LIMITS, LOCOMOTIVES, rakeCount, playerConsist, COACH_TYPES } from '../config/gameConfig.js';
import { quickResponse, DIRECTION, stepTrain, maxTractiveEffort } from '../simulation/trainSimulation.js';
import { powerBlock, stepCab } from '../simulation/cabSystems.js';
import { createRunningParts, stepRunningParts } from '../simulation/runningParts.js';
import { createDiesel, stepDiesel } from '../simulation/dieselEngine.js';
import { updateRunStats } from '../simulation/runStats.js';
import { updateIncidents } from '../simulation/incidents.js';
import { updateHornReader } from '../simulation/hornCodes.js';
import { stepAiTrains } from '../simulation/aiTraffic.js';
import { sceneRefs } from '../state/sceneRefs.js';
import { audioEngine } from '../audio/audioEngine.js';

const AI_OPTS = { limits: null, playerFront: 0 };
const DIESEL_INPUT = { lever: 0, cut: false, inGear: true };

/** Couplers, brakes and motors of the player's train (simulation/runningParts.js). */
function playerParts() {
  const c = playerConsist(game.settings);
  const t = COACH_TYPES[c.type] ?? COACH_TYPES.lhb;
  return createRunningParts({ type: c.type, count: rakeCount(game.settings.coachLivery, game.settings), vehicleT: game.trainCfg.coach.massT, spacing: t.length + t.gap });
}
/** Tell the driver once when something runs hot. */
function partsNews(p, r) {
  if (p.brakeScale < 0.93 && !r.hotBrakes) {
    r.hotBrakes = true;
    showToast('Brakes are hot and grip less. Use electric braking and let them cool.', 5000);
  }
  if (p.teScale < 0.97 && !r.hotMotors) {
    r.hotMotors = true;
    showToast('Traction motors are hot: power is held back. Ease the lever.', 5000);
  }
}

/** B5 incidents: what the crew does and hears. */
function handleIncidentEvent(ev) {
  const acp = game.incidents.acp;
  switch (ev.type) {
    case 'acpPulled':
      audioEngine.setBuzzer(true, 'acp');
      audioEngine.playClick('heavy');
      showToast(`ALARM CHAIN PULLED (coach ${acp.coach}) — brake pipe falling. Bring the train to a stand; whistle o o -- (short, short, long).`, 6000);
      break;
    case 'acpStopped':
      showToast(`At a stand. The guard and assistant loco pilot are going to coach ${acp.coach} to reset the alarm device…`, 5000);
      break;
    case 'acpReset':
      audioEngine.setBuzzer(false, 'acp');
      showToast(`Coach ${acp.coach} reset. Release the A9 (hold X) and recharge the brake pipe to 5.0 before starting.`, 5000);
      break;
    case 'acpCode':
      showToast("Whistle code 'o o --' — guard alerted to the loss of brake pressure", 2500);
      break;
    case 'signalCode':
      showToast("Whistle code '-----' — passing an automatic signal at 'On'", 2500);
      break;
    case 'restrictionEnded':
      showToast('Reached the next stop signal — obey its aspect', 2500);
      break;
  }
}

/** One physics step of the player's train. env: what the signal engine allows (signalEngine.protect). */
export function drive(r, env, dt) {
  const train = game.train;
  const k = Math.abs(route.curvatureAt(train.routeDistance - 100));
  // average gradient under the whole train (rise over its length)
  const len = formation.totalLength;
  const grade = (route.heightAt(train.routeDistance) - route.heightAt(train.routeDistance - len)) / len;
  const b = game.banker;
  const bankerTE = b && train.routeDistance > b.from && train.routeDistance < b.to ? b.count * maxTractiveEffort(train.speedMps, b.loco) : 0;
    env.curveRadius = k > 0 ? 1 / k : Infinity;
  env.grade = grade;
  env.bankerTE_kN = bankerTE;
  const parts = (game.parts ??= playerParts());
  env.brakeScale = parts.brakeScale;
  env.teScale = parts.teScale;
  const cab = game.cab;
  const cfg = env.free && !game.lesson ? quickResponse(game.trainCfg) : game.trainCfg;
  const diesel = LOCOMOTIVES[game.settings.locomotive]?.sound === 'diesel';
  stepCab(cab, train, game.input, dt, cfg, env, diesel);
  if (cab.event === 'tripped') { audioEngine.playClick('heavy'); showToast('Main breaker opened: no line voltage', 3000); }
  if (cab.event === 'cruiseOff') showToast('Constant speed off', 1400);
  if (game.input.leverUp && env.noPower && !r.noPowerTold) showToast(`No power. ${powerBlock(cab, diesel)}.`, 3500);
  r.noPowerTold = !!game.input.leverUp;
  stepTrain(train, game.input, dt, cfg, env);
  stepRunningParts(parts, train, dt, game.trainCfg);
  partsNews(parts, r);
}

/** Run statistics, horn codes and incidents on board → the horn code just finished, or null. */
export function watch(r, dt) {
  const train = game.train;
  updateRunStats(game.stats, train, dt);
  // horn codes (IRFCA notation) and the incidents that listen for them
  const hornCode = updateHornReader(r.horn, game.input.horn, dt);
  const fs = game.incidents?.failedSignal;
  const waitingAtFailed = !!fs && !fs.passed && fs.s - train.routeDistance > 0 && fs.s - train.routeDistance < 450 && train.speedMps < 0.5;
  for (const ev of updateIncidents(game.incidents, { front: train.routeDistance, rear: train.routeDistance - formation.totalLength, speed: train.speedMps, dt, hornCode, waitingAtFailed })) handleIncidentEvent(ev);
  return hornCode;
}

/** Every other train, one step. */
export function stepTraffic(dt) {
  const train = game.train;
  if (game.aiTrains) {
    AI_OPTS.limits = SPEED_LIMITS;
    AI_OPTS.playerFront = train.routeDistance;
    stepAiTrains(game.aiTrains, dt, game.journey.elapsed, AI_OPTS);
  }
  // MT2: trains on the extra running lines (their own lines: no signals or occupancy on ours)
  if (game.extraAi?.length && richWorldOn()) stepAiTrains(game.extraAi, dt, game.journey.elapsed, AI_OPTS);
}

/** Once a frame: a train going by (thump, jolt, its horn). → is one alongside? */
export function passingTrains() {
  const train = game.train;
  let passingAiTrain = false;
  if (game.aiTrains) {
    for (const tr of game.aiTrains) {
      if (tr.state !== 'running') continue;
      const rel = tr.front - train.routeDistance;
      // close pass: the opposing train's nose goes by the cab — pressure thump + a jolt
      if (tr.lastRel !== undefined && tr.lastRel > 0 && rel <= 0) {
        const closing = tr.speed + train.speedMps;
        if (closing > 8) {
          const k = Math.min(1, closing / 45);
          audioEngine.playThump(game.cameraMode === 'interior' ? 0.45 * k : k);
          sceneRefs.shake = Math.max(sceneRefs.shake ?? 0, k);
        }
      }
      tr.lastRel = rel;
      if (rel > -tr.length - 30 && rel < 70) {
        passingAiTrain = true;
        if (!tr.hornSounded && rel > -10 && rel < 40) {
          tr.hornSounded = true;
          audioEngine.playAiHorn();
        }
      }
    }
  }
  return passingAiTrain;
}

/** Once a frame: the diesel engine, for sound and smoke. */
export function stepEngineRoom(delta) {
  const train = game.train;
  if (LOCOMOTIVES[game.settings.locomotive]?.sound === 'diesel') {
    game.diesel ??= createDiesel();
    DIESEL_INPUT.lever = train.throttle;
    DIESEL_INPUT.cut = train.tractionCut;
    DIESEL_INPUT.inGear = train.direction !== DIRECTION.NEUTRAL;
    if (game.screen === 'playing') stepDiesel(game.diesel, DIESEL_INPUT, Math.min(delta, 0.1));
  } else game.diesel = null;
}
