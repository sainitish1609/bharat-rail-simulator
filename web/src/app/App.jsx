import { useEffect, useState } from 'react';
import GameCanvas from '../game/GameCanvas.jsx';
import { useGameSnapshot, useGameValue, game, publish, route, selectRoute, startJourney, setCamera, updateSettings } from '../game/state/gameStore.js';
import { useKeyboardControls } from '../game/hooks/useKeyboardControls.js';
import StartScreen from '../ui/StartScreen.jsx';
import LoadingScreen, { pictureOnScreen } from '../ui/LoadingScreen.jsx';
import HUD from '../ui/HUD.jsx';
import RadioPanel from '../ui/RadioPanel.jsx';
import PauseMenu from '../ui/PauseMenu.jsx';
import RestartConfirm from '../ui/RestartConfirm.jsx';
import JourneyComplete from '../ui/JourneyComplete.jsx';
import PhotoMode from '../ui/PhotoMode.jsx';
import LessonPanel from '../ui/LessonPanel.jsx';
import { sceneRefs } from '../game/state/sceneRefs.js';
import { audioEngine } from '../game/audio/audioEngine.js';
import * as gameConfig from '../game/config/gameConfig.js';
import { playerPath } from '../game/world/trackLayout.js';

// Development-only helper for testing in the browser console, e.g.
//   __BRS__.teleport(7300, 40)   → jump 7.3 km down the line at 40 km/h
//   __BRS__.selectRoute('pamban') → switch route
if (import.meta.env.DEV || import.meta.env.VITE_DEBUG) {
  window.__BRS__ = {
    game,
    get route() {
      return route;
    },
    playerPath, // MT4: __BRS__.playerPath.diversions = [{ from, to, offsetAt(s) }] moves the player's train off the main
    selectRoute,
    startJourney,
    updateSettings,
    cfg: gameConfig, // live route data (STATIONS, ROUTE, AI_TRAINS…)
    setCamera,
    sceneRefs,
    audioEngine,
    /** Every realistic road vehicle in a row at (s, lat) on the ground, for close-up checks. */
    async showroom(s, lat, h = 0, from = 0) {
      const [{ REAL_VEHICLES }, { createVehicleMaterial }, { Mesh, MeshBasicMaterial, Color }] = await Promise.all([import('../game/world/models/realCars.js'), import('../game/world/models/roadVehicles.js'), import('three')]);
      const p = route.sample(s, {});
      let x = 0;
      for (const [i, make] of Object.values(REAL_VEHICLES).slice(from).entries()) {
        for (const [k, g] of Object.entries(make())) {
          const c = g.attributes.color;
          const col = new Color(['#7c1b20', '#c9ccd0', '#b8321d', '#ffffff', '#2a6fb3'][i % 5]);
          for (let v = 0; v < c.count; v++) if (c.getX(v) + c.getY(v) + c.getZ(v) > 2.995) c.setXYZ(v, col.r, col.g, col.b);
          const mat = k === 'lamp' ? new MeshBasicMaterial({ vertexColors: true }) : createVehicleMaterial();
          mat.roughness = 0.3;
          const m = new Mesh(g, mat);
          m.castShadow = m.receiveShadow = true;
          m.position.set(p.x + x, p.y + h, p.z - lat);
          m.rotation.y = 0.7;
          sceneRefs.locomotive.parent.add(m);
        }
        x += from ? 3 : i < 1 ? 4.2 : 7;
      }
    },
    teleport(distance, kmh = 0) {
      game.train.routeDistance = game.train.previousRouteDistance = distance;
      game.train.speedMps = kmh / 3.6;
      publish();
    },
    /**
     * Fixed debug camera in route coordinates (for repeatable screenshots):
     * __BRS__.view(s, lat, height, lookS, lookLat, lookHeight); __BRS__.view(null) releases it.
     * Heights are above the ground at that spot, or above the track there when `rail` is true (tunnels, bridges).
     */
    view(s, lat = 0, h = 20, ts = s + 200, tlat = 0, th = 0, rail = false) {
      if (s == null) {
        sceneRefs.debugCam = null;
        return;
      }
      const g = (ss, ll) => window.__BRS__.terrain?.groundY(ss, ll) ?? 0;
      const a = route.sample(s, {});
      const b = route.sample(ts, {});
      const at = (p, ss, ll, up) => (rail ? p.y : g(ss, ll)) + up;
      sceneRefs.debugCam = {
        pos: [a.x + a.lx * lat, at(a, s, lat, h), a.z + a.lz * lat],
        look: [b.x + b.lx * tlat, at(b, ts, tlat, th), b.z + b.lz * tlat],
      };
    },
    /** Draw calls and triangles of the last frame. */
    stats() {
      const i = sceneRefs.gl?.info.render;
      return i && { calls: i.calls, triangles: i.triangles };
    },
  };
  import('../game/world/terrain.js').then((m) => {
    Object.defineProperty(window.__BRS__, 'terrain', { get: () => m.terrain, configurable: true });
  });
}

/**
 * The driving HUD and the driver-school panel: the only UI that follows the
 * whole ~10 Hz snapshot. Kept apart so App and the menus don't re-render with it.
 */
function InGameHud({ screen }) {
  const s = useGameSnapshot();
  return (
    <>
      <HUD s={s} />
      {screen === 'playing' && <RadioPanel call={s.radio} />}
      {s.lesson && (screen === 'playing' || screen === 'paused') && <LessonPanel lesson={s.lesson} />}
    </>
  );
}

/** How long the loading screen takes to fade away once the new world is ready. */
const LOADING_FADE_MS = 450;

/**
 * The loading screen, kept for LOADING_FADE_MS after loading ends so it fades
 * off the new scene instead of vanishing in one frame.
 */
function LoadingLayer({ active, entering }) {
  const [shown, setShown] = useState(active);
  if (active && !shown) setShown(true); // back to loading: show again at once
  useEffect(() => {
    if (active || !shown) return;
    const id = setTimeout(() => setShown(false), LOADING_FADE_MS);
    return () => clearTimeout(id);
  }, [active, shown]);
  return shown ? <LoadingScreen leaving={!active} entering={entering} fadeMs={LOADING_FADE_MS} /> : null;
}

export default function App() {
  useKeyboardControls();
  // only the screen: each screen subscribes to its own fields
  const screen = useGameValue((s) => s.screen);
  const routeFade = useGameValue((s) => s.routeFade);
  // building the world keeps the page busy for seconds, so the loading picture must be drawn first
  const [ready, setReady] = useState(false);
  useEffect(() => void pictureOnScreen().then(() => setReady(true)), []);
  const inGame = screen === 'playing' || screen === 'paused' || screen === 'confirmRestart' || screen === 'completed';

  return (
    <div className="app">
      {ready && <GameCanvas />}
      {/* A route switch (selectRoute) fades the loading picture in over the old scene, swaps the world behind it,
          and fades it off once the new world has settled. */}
      <LoadingLayer active={screen === 'loading' || routeFade} entering={routeFade && screen !== 'loading'} />
      {screen === 'title' && <StartScreen />}
      {inGame && <InGameHud screen={screen} />}
      {screen === 'paused' && <PauseMenu />}
      {screen === 'photo' && <PhotoMode />}
      {screen === 'confirmRestart' && <RestartConfirm />}
      {screen === 'completed' && <JourneyComplete />}
    </div>
  );
}
