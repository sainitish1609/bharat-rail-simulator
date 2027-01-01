// The heartbeat of the game. Runs FIRST every frame (priority -3):
//   1. run the four engines (engines/index.js) in fixed 1/60 s steps: signals, trains, stations, scenery
//   2. compute a smoothed "render distance" for drawing
//   3. feed the audio engine
//   4. publish a HUD snapshot ~10 times per second while driving (not every frame)
import { useFrame } from '@react-three/fiber';
import { Vector4 } from 'three';
import { useMemo, useRef } from 'react';
import { game, publish, completeJourney, sceneReady, showToast, route, markLessonDone, richWorldOn } from './state/gameStore.js';
import { createSettle, settleStep, pendingLoads } from './state/loadSettle.js';
import { nextSignal } from './simulation/signalling.js';
import { createHornReader } from './simulation/hornCodes.js';
import { updateLesson, lessonById } from './simulation/driverSchool.js';
import { createFixedStepper } from './simulation/trainSimulation.js';
import { JOURNEY_STATE } from './simulation/journeyManager.js';
import { playerOffsetAt } from './world/trackLayout.js';
import { TRAIN, difficultyFor, FIXED_TIMESTEP, MAX_FRAME_DELTA, STATIONS, LOCOMOTIVES, consistFor, rakeCount } from './config/gameConfig.js';
import { bridgeAt } from './routes/activeRoute.js';
import { sceneRefs } from './state/sceneRefs.js';
import { envState } from './world/environment.js';
import { audioEngine } from './audio/audioEngine.js';
import { radio, stepEngines, scenery, station, train as trains } from './engines/index.js';

const HUD_INTERVAL = 0.1;
const MAX_SPEED_MPS = TRAIN.sectionalSpeedKmh / 3.6;
const AUDIO_ENV = {}; // same object every frame (the engine reads it only during the call)

/** Which horn recording plays: the player's pick, or the locomotive's own. */
function hornChoice(settings) {
  return settings.horn && settings.horn !== 'auto' ? settings.horn : LOCOMOTIVES[settings.locomotive]?.horn ?? null;
}

/**
 * What this run has already done (guard's whistle, announcements, children,
 * horn reader). Kept outside the component and keyed by game.resetVersion, so a
 * <Canvas> remount mid-run (graphics change, GPU context restored) neither
 * replays the guard's whistle nor repeats an announcement. A new run (restart,
 * new route) bumps resetVersion and starts a fresh one.
 */
let runState = null;
function runFor(version) {
  if (!runState || runState.resetVersion !== version) {
    runState = { resetVersion: version, horn: createHornReader(), depart: null, playing: 0, whistled: false, kids: new Set() };
  }
  return runState;
}

/**
 * Upload every buffer and texture of the scene to the GPU now, behind the
 * loading screen. gl.compile() only builds shader programs; without this,
 * each scenery/terrain/instanced chunk uploads its geometry and textures the
 * first time it comes into view while driving (the mid-run 49–67 ms hitches).
 *
 * Draws the whole scene once, every object shown and frustum culling off, into
 * a 4×4 corner of the canvas (scissored). The canvas rather than a render
 * target on purpose: three.js builds different shader programs for a render
 * target (no tone mapping, linear output), so a render target would compile a
 * second copy of every shader. The real frame drawn right after covers the
 * corner, and the loading screen covers the canvas anyway.
 * Lights keep their real on/off state (a different light count would also
 * mean different shader programs), the shadow pass is skipped (only the
 * uploads matter), and every flag is restored exactly.
 */
const _viewport = new Vector4();
const _scissor = new Vector4();
function uploadScene(gl, scene, camera) {
  if (gl.getRenderTarget() !== null) return;
  const saved = []; // object, visible, frustumCulled — flat, in order
  const show = (o, parentShown) => {
    const shown = parentShown && o.visible;
    saved.push(o, o.visible, o.frustumCulled);
    o.visible = o.isLight ? shown : true; // a light stays exactly as lit as it is now
    o.frustumCulled = false;
    for (const c of o.children) show(c, shown);
  };
  const sm = gl.shadowMap;
  const autoUpdate = sm.autoUpdate;
  const needsUpdate = sm.needsUpdate;
  const scissorTest = gl.getScissorTest();
  gl.getViewport(_viewport);
  gl.getScissor(_scissor);
  try {
    show(scene, true);
    sm.autoUpdate = false;
    sm.needsUpdate = false;
    gl.setViewport(0, 0, 4, 4);
    gl.setScissor(0, 0, 4, 4);
    gl.setScissorTest(true);
    gl.render(scene, camera);
  } finally {
    for (let i = 0; i < saved.length; i += 3) {
      saved[i].visible = saved[i + 1];
      saved[i].frustumCulled = saved[i + 2];
    }
    sm.autoUpdate = autoUpdate;
    sm.needsUpdate = needsUpdate;
    gl.setViewport(_viewport);
    gl.setScissor(_scissor);
    gl.setScissorTest(scissorTest);
  }
}

export default function SimulationDriver() {
  const stepper = useMemo(() => createFixedStepper(FIXED_TIMESTEP, MAX_FRAME_DELTA), []);
  // per mount (frame counters, smoothing); the run's own progress is in runFor()
  const timers = useRef({ hud: 0, fpsTime: 0, fpsFrames: 0, frames: 0, settle: createSettle(), resetVersion: game.resetVersion, water: 0, waterT: 0, tunnelCam: 0, tunnelTrain: 0 });

  useFrame((state, delta) => {
    const t = timers.current;
    if (t.resetVersion !== game.resetVersion) {
      t.resetVersion = game.resetVersion;
      stepper.reset();
      game.parts = null; // a new run starts with cool brakes and a slack rake
    }
    const r = runFor(game.resetVersion);

    const train = game.train;
    scenery.stepWeather(delta);
    if (game.screen === 'playing') {
      const { alpha } = stepper.advance(delta, (dt) => stepEngines(r, dt));
      // Interpolate between the last two physics states for silky motion
      // even when the display refresh rate isn't exactly 60 Hz.
      game.renderDistance = train.previousRouteDistance + (train.routeDistance - train.previousRouteDistance) * alpha;
      station.stationEvents(r); // arrival, the guard's right-away, missed stops
      // only the driver-school lesson reads the next signal (copying it is ~20 fields per frame)
      sceneRefs.nextSignal = game.lesson && game.signalling ? nextSignal(game.signalling, train.routeDistance) : null;
      if (game.lesson && game.signalling) game.lesson.passed = game.signalling.passed;
      // driver school: advance the lesson when its step condition holds
      if (game.lesson && !game.lesson.done) {
        const step = updateLesson(game.lesson, { train, journey: game.journey, signal: sceneRefs.nextSignal ?? null }, delta);
        if (step) {
          audioEngine.playClick('lever');
          if (step === 'done') {
            markLessonDone(game.lesson.id);
            showToast(`Lesson complete: ${lessonById(game.lesson.id).title}`, 4000);
          }
          publish();
        }
      }
      if (game.journey.state === JOURNEY_STATE.COMPLETED) {
        // Free drive: arriving never takes the train away; Enter opens the run card (finishRun)
        if (!difficultyFor(game.settings.difficulty).free) completeJourney();
        else if (!r.arrived) {
          r.arrived = true;
          showToast('You have arrived. Press Enter for your run card, or keep driving.', 7000);
        }
      }
    } else {
      game.renderDistance = train.routeDistance;
    }

    const passingAiTrain = trains.passingTrains();

    const front = train.routeDistance;
    if (game.screen === 'playing') {
      r.playing += delta;
      station.firstWhistle(r);
      scenery.waveKids(r);
      radio.stepRadioTalk(Math.min(delta, 0.1));
    }

    const crossing = scenery.nearestCrossing();
    const k = Math.abs(route.curvatureAt(front - 60));
    scenery.stepSurroundings(t, delta);
    trains.stepEngineRoom(delta);
    const nearSt = station.nearestStation(front);
    const consist = consistFor(game.settings.coachLivery);
    const a = AUDIO_ENV; // same object every frame (the engine reads it only during the call)
    a.route = route;
    a.camera = state.camera;
    a.stationProximity = station.stationProximity(front);
    a.stationProximityAt = station.stationProximity; // evaluated at the listener's position by the engine
    a.roadProximityAt = scenery.roadProximity;
    a.stationBusy = nearSt?.sound === 'city' || nearSt === STATIONS[0];
    a.enclosure = game.cameraMode === 'orbit' || game.cameraMode === 'trackside' || game.cameraMode === 'bird' ? t.tunnelTrain * 0.5 : t.tunnelTrain;
    a.onBridge = !!bridgeAt(front - 40);
    a.water = t.water;
    a.roadProximity = scenery.roadProximity(front);
    a.lcBell = crossing.bell;
    a.diesel = game.diesel; // engine speed, load and turbo of a diesel loco, else null
    a.lcDistance = crossing.distance;
    a.passingAiTrain = passingAiTrain;
    a.aiTrains = game.aiTrains;
    a.extraAi = richWorldOn() ? game.extraAi : null; // MT2: trains on the extra running lines
    a.cameraMode = game.cameraMode;
    a.playerLat = playerOffsetAt(game.renderDistance); // MT4: the train's own track, off the main in a loop
    a.pathJoints = game.reception?.joints ?? null; // MT4: the crossover's turnouts, only on runs that use it
    a.listenerHintS = game.cameraMode === 'drone' && game.drone.ready ? game.drone.s : null; // the drone can be km from the train
    a.coachType = consist.type;
    a.coachCount = rakeCount(game.settings.coachLivery, game.settings); // the player's chosen rake length (no allocation per frame)
    a.coachIndex = sceneRefs.coachIndex ?? 1; // the vehicle the coach view sits in
    a.coachEyeX = sceneRefs.coachEye?.eye[0] ?? 0;
    a.curveRadius = k > 0 ? 1 / k : Infinity;
    a.env = envState;
    a.ambienceMode = game.settings.ambience;
    a.soundOut = game.settings.soundOut;
    a.hornChoice = hornChoice(game.settings);
    a.announce = station.announceContext(front, nearSt, consist.passenger === false);
    audioEngine.update(train, game.input, MAX_SPEED_MPS, a);

    // FPS counter (cheap)
    t.fpsFrames++;
    t.fpsTime += delta;
    if (t.fpsTime >= 0.5) {
      game.fps = Math.round(t.fpsFrames / t.fpsTime);
      t.fpsFrames = 0;
      t.fpsTime = 0;
    }

    // HUD snapshot ~10×/s, only while driving. Every other screen changes only
    // through actions that publish themselves (setScreen, updateSettings,
    // showToast, setLocoModelAvailable…); publishing there just re-rendered the
    // title screen 10×/s. (Paused/completed screens draw on demand: no frames.)
    if (game.screen === 'playing') {
      t.hud += delta;
      if (t.hud >= HUD_INTERVAL) {
        t.hud = 0;
        publish();
      }
    } else t.hud = 0;

    // Compile every shader now (behind the loading screen), including objects
    // that are culled or far down the line, so nothing hitches when it first
    // comes into view mid-journey. Runs before the chunk culling hides them.
    // Then upload every buffer and texture too (uploadScene), once per route
    // world / WebGL context: this component remounts with both.
    if (t.frames === 0) {
      try {
        state.gl.compile(state.scene, state.camera);
      } catch {
        /* older three.js: shaders compile lazily instead */
      }
      try {
        uploadScene(state.gl, state.scene, state.camera);
      } catch {
        /* uploads then happen lazily, as before */
      }
    }
    // Leave the loading screen only once the new world runs smoothly with no model still
    // loading (state/loadSettle.js), so its last hitches never show as a stutter.
    if (++t.frames >= 3 && game.screen === 'loading' && settleStep(t.settle, delta, pendingLoads())) sceneReady();
  }, -3);

  return null;
}
