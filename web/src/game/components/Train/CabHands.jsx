// The mouse as the driver's hand: in the cab view every lever, switch and button can be used where it is. Point at one: its name and
// state appear; click a switch, hold the horn or sander, drag or roll the wheel on a lever. Dragging anywhere else still looks around.
// Spots come from CabInterior.jsx (`cabMoving.spots`, cab coordinates). No draw calls; the label is one DOM element, moved directly.
import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { game, cabSwitch, cabState, setInputFlag } from '../../state/gameStore.js';

const REACH = 0.016; // rad: how near to a small switch the pointer must be at least
const LEVERS = {
  lever: { get: () => game.train.lever, set: (v) => (game.train.lever = Math.max(-1, Math.min(1, Math.abs(v) < 0.04 ? 0 : v))), per: 1 / 260, wheel: 0.1 },
  a9: { get: () => game.train.brakeHandle, set: (v) => (game.train.brakeHandle = Math.max(0, Math.min(1, v))), per: -1 / 260, wheel: -0.08 },
  sa9: { get: () => game.cab.loco, set: (v) => (game.cab.loco = Math.max(0, Math.min(1, v))), per: -1 / 200, wheel: -0.1 },
};

export default function CabHands({ group, spots }) {
  const { gl, camera } = useThree();
  useEffect(() => {
    const el = gl.domElement;
    const tip = document.createElement('div');
    tip.className = 'cab-tip';
    tip.setAttribute('role', 'status');
    tip.hidden = true;
    document.body.appendChild(tip);
    const ray = new THREE.Raycaster();
    const p = new THREE.Vector3(), d = new THREE.Vector3(), m = new THREE.Vector2();
    let held = null;
    const usable = () => game.cameraMode === 'cab' && game.screen === 'playing' && group.current;
    const pick = (e) => {
      if (!usable()) return null;
      const r = el.getBoundingClientRect();
      ray.setFromCamera(m.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
      let best = null, score = 1;
      for (const s of spots) {
        p.copy(s.at).applyMatrix4(group.current.matrixWorld);
        d.copy(p).sub(ray.ray.origin);
        const dist = d.length();
        const k = d.divideScalar(dist).angleTo(ray.ray.direction) / Math.max(REACH, s.r / dist);
        if (k < score) { score = k; best = s; }
      }
      return best;
    };
    const show = (s, e) => {
      tip.hidden = !s;
      if (!s) return;
      const text = cabState(s.id);
      tip.textContent = text ? `${s.label}: ${text}` : s.label;
      tip.style.transform = `translate(${Math.min(window.innerWidth - 260, e.clientX + 16)}px, ${Math.max(8, e.clientY - 34)}px)`;
    };
    const stop = (e) => { e.stopImmediatePropagation(); e.preventDefault(); };
    const down = (e) => {
      const s = e.button === 0 && pick(e);
      if (!s) return;
      stop(e);
      el.setPointerCapture?.(e.pointerId);
      held = { s, y: e.clientY, v: LEVERS[s.id]?.get() };
      if (LEVERS[s.id]) { if (s.id === 'lever') game.cab.cruise = null; }
      else if (s.hold) setInputFlag(s.hold, true);
      else cabSwitch(s.id);
      el.style.cursor = LEVERS[s.id] ? 'ns-resize' : 'pointer';
      show(s, e);
    };
    const move = (e) => {
      if (held) {
        stop(e);
        const L = LEVERS[held.s.id];
        if (L && usable()) L.set(held.v + (held.y - e.clientY) * L.per);
        show(held.s, e);
        return;
      }
      if (e.buttons) { show(null); return; }
      const s = pick(e);
      if (s) el.style.cursor = LEVERS[s.id] ? 'ns-resize' : 'pointer';
      else if (!tip.hidden) el.style.cursor = 'grab';
      show(s, e);
    };
    const up = (e) => {
      if (!held) return;
      stop(e);
      if (held.s.hold) setInputFlag(held.s.hold, false);
      el.releasePointerCapture?.(e.pointerId);
      held = null;
      el.style.cursor = 'grab';
    };
    const wheel = (e) => {
      const s = pick(e);
      const L = s && LEVERS[s.id];
      if (!L) return;
      stop(e);
      if (s.id === 'lever') game.cab.cruise = null;
      L.set(L.get() - Math.sign(e.deltaY) * L.wheel);
      show(s, e);
    };
    const dbl = (e) => pick(e) && stop(e);
    const leave = () => { if (!held) show(null); };
    const on = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up], ['wheel', wheel], ['dblclick', dbl], ['pointerleave', leave]];
    for (const [n, f] of on) el.addEventListener(n, f, { capture: true, passive: false }); // before the camera's own listeners
    const tidy = setInterval(() => { if (!tip.hidden && !usable()) tip.hidden = true; }, 200); // view changed or paused: no label left behind
    return () => {
      clearInterval(tidy);
      for (const [n, f] of on) el.removeEventListener(n, f, { capture: true });
      tip.remove();
    };
  }, [gl, camera, group, spots]);
  return null;
}
