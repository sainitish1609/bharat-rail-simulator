// Draws the people with a job (simulation/npc.js) at the station nearest the camera: one crowd mesh moved from here every
// frame, and the separate things they carry (world/models/npcProps.js). The near-crowd picker (Crowds.jsx) gives the closest
// ones real bodies; sync() keeps those copies in step. +1 draw call, and up to 13 for the things within 90 m.
import { soundField } from '../../audio/soundField.js';
import * as THREE from 'three';
import { game, route } from '../../state/gameStore.js';
import { sceneRefs } from '../../state/sceneRefs.js';
import { STATIONS } from '../../config/gameConfig.js';
import { AGENT, HOLD, ROLES, animOf, createNpcs, holdOf, stepNpcs } from '../../simulation/npc.js';
import { handAt, headTurn } from '../../world/models/npcPose.js';
import { createPropMaterial, createProps } from '../../world/models/npcProps.js';
import { ANIM, randomPerson } from '../../world/models/people.js';
import { seededRandom } from '../../world/geometry.js';
import { getFloorPlan } from '../../world/floorPlans.js';
import { platformSpan } from '../../routes/stationLayouts.js';
import { PLATFORM_TOP } from '../Stations/Station.jsx';

const SEEN = 420; // m from the station's middle beyond which nobody works there
const PROPS_SEEN = 90;
const CROWN = 0.15; // m from the neck joint to where a hat's band sits
const UP = new THREE.Vector3(0, 1, 0);
const _m = new THREE.Matrix4();
const _w = new THREE.Matrix4();
const _o = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _v = new THREE.Vector3();
const _c = new THREE.Color();
const BAGS = ['#1f3350', '#6b1f22', '#2b2b2d', '#3d5a3a', '#7a4a24', '#4b3763'];
const HAT = { master: '#e9e7df', police: '#8a774a', snacks: '#e6e1d2' };

export function createNpcCrowd({ makeMesh, stationGroups, stationsMode, density }) {
  const group = new THREE.Group();
  const material = createPropMaterial();
  const props = createProps(material, 48);
  group.add(props.group);
  let live = null; // { station, world, mesh, holder }
  let checked = -1;
  const ctx = { train: 'none', doors: [], dir: 1 };

  function open(index) {
    close();
    const st = STATIONS[index];
    const home = homePlatform(st);
    if (!home) return;
    const src = stationGroups[index];
    const crowd = src.children[0];
    const standing = crowd.userData.people ?? [];
    const { pf, edge } = home;
    const on = (p) => p.z > pf.z0 - 0.2 && p.z < pf.z1 + 0.2 && p.x > pf.x0 && p.x < pf.x1;
    // the old walkers on this platform went up and down through everybody: the new people take over
    const hide = crowd.geometry.attributes.aHide;
    standing.forEach((p, i) => {
      if (p.anim !== ANIM.walk || !on(p)) return;
      p.gone ??= [p.x, p.y];
      p.y = -500;
      crowd.getMatrixAt(i, _m);
      crowd.setMatrixAt(i, _m.setPosition(p.x, p.y, p.z));
    });
    crowd.instanceMatrix.needsUpdate = true;
    if (hide) hide.needsUpdate = true;
    const floor = getFloorPlan(st.id, stationsMode);
    const inPf = ([a, b, c, d]) => d > pf.z0 && c < pf.z1 && b > pf.x0 && a < pf.x1;
    const blocks = (floor?.blocks ?? []).filter(inPf).map((b) => [...b]);
    for (const p of standing) if (on(p) && p.y > 0 && p.anim !== ANIM.walk && p.anim !== ANIM.sit) blocks.push([p.x - 0.12, p.x + 0.12, p.z - 0.12, p.z + 0.12]);
    const seats = [];
    for (const s of (floor?.seats ?? []).filter(on)) for (const side of [1, -1]) for (const d of [-0.5, 0.5]) {
      const seat = { x: s.x + d, z: s.z + side * 0.22, yaw: side > 0 ? -Math.PI / 2 : Math.PI / 2 };
      if (!standing.some((p) => Math.hypot(p.x - seat.x, p.z - seat.z) < 0.45)) seats.push(seat);
    }
    const rand = seededRandom(7001 + index);
    const world = createNpcs({ pf, home: edge, seats, stalls: (floor?.stalls ?? []).filter(on), blocks, density: Math.min(1.2, Math.max(0.35, density)), rand });
    const people = world.agents.map((a) => {
      const r = ROLES[a.role];
      const person = randomPerson(rand, a.role === 'passenger' ? undefined : 'man');
      Object.assign(person, { headLoad: 0, bag: 0 });
      if (a.role === 'passenger' && person.scale < 0.75) Object.assign(person, randomPerson(rand, 'woman'), { bag: 0 });
      if (r.top) Object.assign(person, { top: r.top, bottom: r.bottom, body: r.body, scale: 1 });
      a.color = BAGS[Math.floor(rand() * BAGS.length)];
      return { x: a.x, y: PLATFORM_TOP, z: a.z, yaw: a.yaw, person, anim: ANIM.stand, phase: a.phase, light: 0.9 };
    });
    const mesh = makeMesh(people);
    mesh.userData.agents = world.agents;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.geometry.attributes.aAnim.setUsage(THREE.DynamicDrawUsage);
    const holder = new THREE.Group();
    holder.position.copy(src.position);
    holder.quaternion.copy(src.quaternion);
    holder.add(mesh);
    holder.updateMatrixWorld(true);
    group.add(holder);
    live = { station: st, world, mesh, holder, edge, s0: (st.platformStart + st.platformEnd) / 2, bodies: new Map() };
    sceneRefs.npcStation = st.id;
    sceneRefs.npcs = world; // dev
    // what makes a sound here by itself: fans, tea stoves, coolers, a dripping tap
    const at = (list, kind, h, level, rate = () => 1) => (list ?? []).map((q, i) => {
      const w = new THREE.Vector3(q.x, PLATFORM_TOP + h, q.z).applyMatrix4(holder.matrixWorld);
      return { key: `${kind}${i}`, kind, x: w.x, y: w.y, z: w.z, level, rate: rate() };
    });
    live.sounds = [...at(floor?.fans, 'fan', 3.6, 1, () => 0.86 + rand() * 0.3), ...at(floor?.stalls, 'stall', 1.2, 1), ...at(floor?.coolers, 'cooler', 0.4, 1, () => 0.96 + rand() * 0.08)];
    live.taps = at(floor?.taps, 'drip', 0.8, 1);
  }
  function close() {
    if (!live) return;
    group.remove(live.holder);
    live.mesh.geometry.dispose();
    live.mesh.dispose();
    live = null;
    soundField.roof = 0;
    sceneRefs.npcStation = null;
  }

  /** What the train does, as the people on the platform see it. */
  function look() {
    const { station, s0, world } = live;
    const front = game.renderDistance;
    const rear = front - 420;
    const v = game.train.speedMps;
    ctx.dir = game.train.direction < 0 ? -1 : 1;
    const doors = game.boarding?.stationId === station.id && !game.reception ? sceneRefs.openDoors : null;
    ctx.doors = doors ? doors.map((s) => s - s0).filter((x) => x > world.pf.x0 + 2 && x < world.pf.x1 - 2) : [];
    if (ctx.doors.length) ctx.train = 'open';
    else if (v > 1 && front > station.platformStart && rear < station.platformEnd) ctx.train = 'moving';
    else if (v > 1 && front > station.platformStart - 700 && front <= station.platformStart) ctx.train = 'coming';
    else ctx.train = 'none';
  }

  function update(dt, cam, time) {
    if (time - checked > 1 || checked > time) {
      checked = time;
      let best = -1;
      let bd = SEEN;
      STATIONS.forEach((st, i) => {
        const d = cam.distanceTo(stationGroups[i].userData.center);
        if (d < bd) [best, bd] = [i, d];
      });
      if (best < 0) close();
      else if (live?.station !== STATIONS[best]) open(best);
    }
    for (const m of Object.values(props.meshes)) m.count = 0;
    if (!live) return null;
    look();
    if (game.screen === 'playing' || game.screen === 'title') stepNpcs(live.world, dt, ctx);
    if (soundField.on) placeSounds(dt, cam);
    const { mesh, world, holder } = live;
    const anim = mesh.geometry.attributes.aAnim;
    const out = [0, 0, 0, 0];
    world.agents.forEach((a, i) => {
      const pp = mesh.userData.people[i];
      pp.x = a.x;
      pp.y = a.hidden ? -500 : PLATFORM_TOP + a.y;
      pp.z = a.z;
      pp.yaw = a.yaw;
      const sc = pp.person.scale;
      mesh.setMatrixAt(i, _m.compose(_p.set(pp.x, pp.y, pp.z), _q.setFromAxisAngle(UP, a.yaw), _s.set(sc, sc, sc)));
      animOf(a, out);
      anim.setXYZW(i, ...out);
      if (!a.hidden && soundField.on) steps(a, pp, holder, cam, time);
      if (!a.hidden) hands(a, pp, _w.multiplyMatrices(holder.matrixWorld, _m), cam, time, out);
    });
    mesh.instanceMatrix.needsUpdate = true;
    anim.needsUpdate = true;
    for (const m of Object.values(props.meshes)) {
      m.visible = m.count > 0;
      if (!m.visible) continue;
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor.needsUpdate = true;
    }
    return holder;
  }

  /** Fans, stoves, coolers, drips, doors; and how much station roof is over the listener. */
  function placeSounds(dt, cam) {
    let roof = 0;
    for (const q of live.sounds) {
      const d = Math.hypot(q.x - cam.x, q.z - cam.z);
      if (q.kind === 'fan') roof = Math.max(roof, Math.min(1, (24 - d) / 10));
      if (d < 32) soundField.loop(q.key, q.kind, q.x, q.y, q.z, q.level, q.rate);
    }
    soundField.roof = live.sounds[0] && cam.y < live.sounds[0].y + 1.5 ? Math.max(0, roof) : 0;
    for (const q of live.taps) {
      q.wait = (q.wait ?? Math.random()) - dt;
      if (q.wait > 0) continue;
      q.wait = 0.5 + Math.random() * 1.1;
      soundField.hit('drip', q.x, q.y, q.z, 1, 0.85 + Math.random() * 0.4);
    }
    // the doors of our train come open one after the other
    if (ctx.train === 'open' && live.was !== 'open') live.doors = ctx.doors.map((x) => ({ x, t: Math.random() * 1.2 }));
    live.was = ctx.train;
    live.doors = live.doors?.filter((o) => {
      if ((o.t -= dt) > 0) return true;
      _v.set(o.x, PLATFORM_TOP + 1, live.edge).applyMatrix4(live.holder.matrixWorld);
      if (_v.distanceTo(cam) < 80) soundField.hit('door', _v.x, _v.y, _v.z, 1, 0.9 + Math.random() * 0.2);
      return false;
    });
  }

  /** What one person's feet and tools do. */
  function steps(a, pp, holder, cam, time) {
    const step = Math.floor(a.stride / Math.PI + 0.25);
    const foot = step !== a.heardStep && a.gait > 0.3;
    const stroke = holdOf(a) === HOLD.broom ? Math.floor(((time + a.phase * 37) * 3.4) / Math.PI) : 0;
    const sweep = stroke !== a.heardStroke;
    if (!foot && !sweep) return;
    a.heardStep = step;
    a.heardStroke = stroke;
    _v.set(pp.x, pp.y + 0.05, pp.z).applyMatrix4(holder.matrixWorld);
    if (_v.distanceTo(cam) > 36) return;
    if (foot) {
      soundField.hit('step', _v.x, _v.y, _v.z, 0.7 + Math.random() * 0.4, 0.82 + 0.3 * a.phase + Math.random() * 0.1);
      if (a.role === 'police' && step % 2) soundField.hit('tap', _v.x, _v.y, _v.z, 1, 0.95 + Math.random() * 0.1);
      if (a.role === 'chai' && step % 5 === 0) soundField.hit('clink', _v.x, _v.y + 0.9, _v.z, 1, 0.95 + Math.random() * 0.12);
    }
    if (sweep) soundField.hit('broom', _v.x, _v.y, _v.z, 1, 0.92 + Math.random() * 0.16);
  }

  function put(kind, world, at, color, tilt = 0, yaw = 0, size = 1) {
    const m = props.meshes[kind];
    if (m.count >= m.instanceMatrix.count) return;
    if (yaw || size !== 1) _o.compose(_v.set(0, 0, 0), _q.setFromAxisAngle(UP, yaw), _s.set(size, size, size));
    else _o.makeRotationZ(tilt);
    _o.setPosition(at[0], at[1], at[2]);
    m.setMatrixAt(m.count, _o.premultiply(world));
    m.setColorAt(m.count, _c.set(color ?? '#ffffff'));
    m.count++;
  }

  /** The separate things of one person, at their real hands and head. */
  function hands(a, pp, world, cam, time, anim) {
    if (_v.setFromMatrixPosition(world).distanceTo(cam) > PROPS_SEEN) return;
    const joints = live.bodies.get(a.id);
    const t = time;
    const bob = anim[3] === AGENT ? Math.abs(Math.cos(a.stride)) * 0.03 * a.gait : 0;
    const at = (hold, side) => {
      const p = handAt(hold, side, t, a.phase, joints);
      p[1] += bob;
      return p;
    };
    const neck = joints?.neck ?? [0, 1.48, 0];
    const hat = ROLES[a.role].hat;
    const look = anim[3] === AGENT ? headTurn(t, a.phase, a.gait) : 0;
    // the band of the hat on this very head (measured, realPeople.js), turned with it about the neck
    const on = joints?.crown?.at ?? [neck[0] + 0.02, neck[1] + CROWN, neck[2]];
    const dx = on[0] - neck[0], dz = on[2] - neck[2], cs = Math.cos(look), sn = Math.sin(look);
    const crown = [neck[0] + cs * dx + sn * dz, on[1] + bob, neck[2] - sn * dx + cs * dz];
    if (hat) put(hat, world, crown, HAT[a.role], 0, look, joints?.crown ? Math.max(0.9, Math.min(1.25, (joints.crown.half + 0.012) / 0.1)) : 1);
    const h = holdOf(a);
    if (h === HOLD.carry) put(a.role === 'police' ? 'lathi' : 'suitcase', world, at(h, 'R'), a.color);
    else if (h === HOLD.serve) {
      put('kettle', world, at(h, 'R'));
      put('rack', world, at(h, 'L'));
    } else if (h === HOLD.tray) {
      const p = at(h, 'R');
      put('basket', world, [p[0] + 0.02, p[1], 0]);
    } else if (h === HOLD.broom) put('broom', world, at(h, 'R'), null, 0.14 * Math.sin((t + a.phase * 37) * 3.4));
    else if (h === HOLD.head) put('load', world, [crown[0], crown[1] + 0.1, crown[2]], a.color);
    else if (h === HOLD.write) put('clipboard', world, at(h, 'L'), null, 0.35);
    else if (h === HOLD.flag) put('flag', world, at(h, 'R'), null, 0.28 * Math.sin((t + a.phase * 37) * 3.2));
    else if (h === HOLD.offer) put('cup', world, at(h, 'R'));
  }

  /** The near crowd holds copies of these people: move them every frame, not only when it picks again. */
  function sync(near) {
    if (!live) return;
    live.bodies.clear();
    const src = live.mesh.geometry.attributes.aAnim.array;
    const own = near.geometry.attributes.aAnim;
    let any = false;
    const touched = new Set();
    near.userData.slots.forEach((sl, k) => {
      if (sl.mesh !== live.mesh) return;
      any = true;
      live.mesh.getMatrixAt(sl.i, _m);
      _w.multiplyMatrices(live.holder.matrixWorld, _m);
      near.setMatrixAt(k, _w);
      for (let c = 0; c < 4; c++) own.array[k * 4 + c] = src[sl.i * 4 + c];
      if (!sl.body) return;
      live.bodies.set(sl.i, sl.body.joints);
      sl.body.mesh.setMatrixAt(sl.body.k, _w);
      const ba = sl.body.mesh.geometry.attributes.aAnim;
      for (let c = 0; c < 4; c++) ba.array[sl.body.k * 4 + c] = src[sl.i * 4 + c];
      touched.add(sl.body.mesh);
    });
    if (!any) return;
    near.instanceMatrix.needsUpdate = true;
    own.needsUpdate = true;
    for (const m of touched) {
      m.instanceMatrix.needsUpdate = true;
      m.geometry.attributes.aAnim.needsUpdate = true;
    }
  }

  return {
    group,
    update,
    sync,
    dispose() {
      close();
      for (const m of Object.values(props.meshes)) {
        m.geometry.dispose();
        m.dispose();
      }
      material.dispose();
    },
  };
}

/** The platform our train stands at (its edge next to the main line), in the station's frame. */
function homePlatform(st) {
  for (const [i, p] of st.layout.platforms.entries()) {
    const z = p.lat.map((l) => -l);
    const edge = z.find((e) => Math.abs(e) < 2.5);
    if (edge === undefined) continue;
    const [x0, x1] = platformSpan(st, i);
    const tracks = [0, ...st.layout.tracks.map((t) => -t.offset)];
    const edges = z.filter((e) => e === edge || tracks.some((tz) => Math.abs(tz - e) < 2.5));
    return { pf: { x0, x1, z0: Math.min(...z), z1: Math.max(...z), edges }, edge };
  }
  return null;
}
