// People with a job (pure, no Three.js / React). Two ideas from how big games do it:
//   smart objects  the place offers the action ("sit here", "drink tea here"), the person only chooses (The Sims, FFXV)
//   utility        everybody has needs that grow; the offer with the best score (need − distance) is taken
// Roles with a fixed duty (porter, tea seller, sweeper, ticket examiner, police, station master) follow a routine instead.
// Station frame as Crowds.jsx: x along the track, z across, yaw 0 looks along +x. Paces and times are game assumptions.

/** What the arms hold (shader people.js mode AGENT, hands in world/models/npcPose.js). */
export const HOLD = { none: 0, carry: 1, tray: 2, flag: 3, broom: 4, head: 5, write: 6, offer: 7, behind: 8, serve: 9 };
/** aAnim.w of a person moved from here: aAnim = (stride angle, hold + 0.9 × gait, phase, AGENT). */
export const AGENT = 14;
const POSE = { stand: AGENT, sit: 2, phone: 4, hips: 5, chat: 6, watch: 7, sitPhone: 8, doze: 11 };

export const ROLES = {
  passenger: { speed: 1.25 },
  porter: { speed: 1.15, top: '#a81a1c', bottom: '#d8d0bf', hat: 'turban', body: ['m06', 'm14'] },
  chai: { speed: 1.0, top: '#6f86a6', bottom: '#3b3a36', hold: HOLD.serve, hat: null, body: ['m08', 'm20'] },
  snacks: { speed: 0.95, top: '#b9a45c', bottom: '#4a4036', hold: HOLD.tray, hat: 'cap', body: ['m14', 'm09'] },
  sweeper: { speed: 0.42, top: '#d8641a', bottom: '#2f3a4a', hold: HOLD.broom, hat: null, body: ['m06', 'm09'] },
  examiner: { speed: 1.1, top: '#17181c', bottom: '#dcd8cc', hold: HOLD.write, hat: null, body: ['m20', 'm08'] },
  police: { speed: 0.85, top: '#94804f', bottom: '#8a774a', hold: HOLD.carry, hat: 'peaked', body: ['m02', 'm08'] },
  master: { speed: 0.9, top: '#e9e7df', bottom: '#e4e1d8', hold: HOLD.behind, hat: 'peaked', body: ['m08', 'm02'] },
};
/** How many of each on one platform (× density). */
const STAFF = [['porter', 3], ['chai', 2], ['snacks', 1], ['sweeper', 1], ['examiner', 1], ['police', 1], ['master', 1]];

const EDGE = 1.15; // feet stay behind the yellow line
const R = 0.34; // room a person needs

/** Way from a to b on one platform round its furniture: corner points to walk over. blocks: [x0, x1, z0, z1]. */
export function planPath(a, b, blocks, zLo, zHi) {
  const hits = (x, z) => blocks.find(([c, d, e, f]) => x > c - R && x < d + R && z > e - R && z < f + R);
  const out = [];
  let at = a;
  for (let n = 0; n < 40; n++) {
    const len = Math.hypot(b.x - at.x, b.z - at.z);
    let hit = null;
    for (let d = 0.1; d < len; d += 0.2) {
      const h = hits(at.x + ((b.x - at.x) * d) / len, at.z + ((b.z - at.z) * d) / len);
      if (h) {
        hit = h;
        break;
      }
    }
    if (!hit) break;
    // everything joined to this block counts as one obstacle
    let [x0, x1, z0, z1] = hit;
    for (let k = 0; k < 6; k++) for (const [c, d, e, f] of blocks) if (c < x1 + 2 * R && d > x0 - 2 * R && e < z1 + 2 * R && f > z0 - 2 * R) [x0, x1, z0, z1] = [Math.min(x0, c), Math.max(x1, d), Math.min(z0, e), Math.max(z1, f)];
    const sides = [z0 - R - 0.05, z1 + R + 0.05].filter((z) => z >= zLo - 0.35 && z <= zHi + 0.35);
    if (!sides.length || Math.abs(b.x - at.x) < 0.01) break;
    const z = sides.reduce((p, q) => (Math.abs(q - at.z) + Math.abs(q - b.z) < Math.abs(p - at.z) + Math.abs(p - b.z) ? q : p));
    const dir = Math.sign(b.x - at.x);
    const near = dir > 0 ? x0 - R - 0.05 : x1 + R + 0.05;
    const far = dir > 0 ? x1 + R + 0.05 : x0 - R - 0.05;
    if ((near - at.x) * dir > 0.05) out.push({ x: near, z });
    else out.push({ x: at.x, z });
    if ((b.x - far) * dir <= 0) {
      out.push({ x: b.x, z });
      break;
    }
    at = { x: far, z };
    out.push(at);
  }
  out.push({ x: b.x, z: b.z });
  return out;
}

const turnTo = (yaw, want, step) => {
  const d = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw));
  return Math.abs(d) <= step ? want : yaw + Math.sign(d) * step;
};
const yawOf = (dx, dz) => Math.atan2(-dz, dx);

/**
 * One platform with its people. pf: { x0, x1, z0, z1, edges: [z of a track edge] }, home: the edge our train stands at;
 * seats: free places [{ x, z, yaw }], stalls: [{ x, z }], blocks. Agents are made once and never added or removed.
 */
export function createNpcs({ pf, home, seats = [], stalls = [], blocks = [], density = 1, rand }) {
  const inward = Math.abs(home - pf.z0) < Math.abs(home - pf.z1) ? 1 : -1;
  const zLo = pf.z0 + (pf.edges.includes(pf.z0) ? EDGE : 0.5);
  const zHi = pf.z1 - (pf.edges.includes(pf.z1) ? EDGE : 0.5);
  const w = { pf, home, inward, zLo, zHi, blocks, rand, t: 0, agents: [], objects: [], line: home + inward * (EDGE + 0.1) };
  for (const s of seats) w.objects.push({ kind: 'seat', ...s, user: null });
  for (const s of stalls) for (const d of [-1.1, 0, 1.1]) for (const side of [1, -1]) {
    const o = { kind: 'tea', x: s.x + d, z: s.z + side * 1.75, yaw: yawOf(0, -side), user: null };
    if (free(w, o.x, o.z)) w.objects.push(o);
  }
  const half = Math.min(110, (pf.x1 - pf.x0) / 2 - 15);
  const mid = (pf.x0 + pf.x1) / 2;
  w.reach = [mid - half, mid + half];
  const add = (role, i) => {
    const r = ROLES[role];
    const spot = somewhere(w);
    w.agents.push({
      id: w.agents.length, role, n: i, ...spot, yaw: rand() * 6.28, y: 0, speed: r.speed * (0.92 + rand() * 0.16), phase: rand(),
      hold: r.hold ?? 0, mode: POSE.stand, stride: rand() * 6, gait: 0, path: [], wait: rand() * 6, step: 0, object: null, hidden: false,
      needs: { rest: rand(), thirst: rand(), chat: rand(), look: rand() }, boards: rand() < 0.6, bag: role === 'passenger' && rand() < 0.4, cup: false, prop: null,
    });
  };
  for (const [role, n] of STAFF) for (let i = 0; i < Math.max(1, Math.round(n * density)); i++) if (role !== 'master' || i === 0) add(role, i);
  for (let i = 0; i < Math.round(26 * density); i++) add('passenger', i);
  // some are still on the next train: they get off when it comes
  for (const a of w.agents.filter((o) => o.role === 'passenger').slice(0, Math.round(7 * density))) Object.assign(a, { hidden: true, aboard: true, wait: 1e9 });
  return w;
}

function free(w, x, z) {
  return z >= w.zLo && z <= w.zHi && !w.blocks.some(([a, b, c, d]) => x > a - R && x < b + R && z > c - R && z < d + R);
}
function somewhere(w, x = null, spread = 12) {
  for (let k = 0; k < 30; k++) {
    const px = x === null ? w.reach[0] + w.rand() * (w.reach[1] - w.reach[0]) : Math.min(w.reach[1], Math.max(w.reach[0], x + (w.rand() - 0.5) * 2 * spread));
    const pz = w.zLo + w.rand() * (w.zHi - w.zLo);
    if (free(w, px, pz)) return { x: px, z: pz };
  }
  return { x: x ?? w.reach[0], z: w.line };
}
function go(w, a, x, z, then) {
  const seat = a.object?.kind === 'seat' && a.mode !== POSE.stand ? a.object : null;
  const from = seat ? { x: a.x, z: seat.z - Math.sin(seat.yaw) * 0.75 } : a;
  leave(a);
  a.mode = POSE.stand;
  a.path = planPath(from, { x, z }, w.blocks, w.zLo, w.zHi);
  if (seat) a.path.unshift(from); // off the bench first
  a.then = then;
}
function leave(a) {
  if (a.object) a.object.user = null;
  a.object = null;
  a.cup = false;
  if (a.friend) {
    a.friend.friend = null;
    a.friend.wait = Math.min(a.friend.wait, 1);
    a.friend = null;
  }
}
const face = (a, yaw) => (a.want = yaw);
const faceTrack = (w, a) => face(a, yawOf(0, -w.inward));

/** ctx: { train: 'none' | 'coming' | 'open' | 'moving', doors: [x of the open doors], dir, rush } */
export function stepNpcs(w, dt, ctx) {
  w.t += dt;
  const changed = w.train !== ctx.train;
  w.train = ctx.train;
  for (const a of w.agents) {
    for (const k of Object.keys(a.needs)) a.needs[k] += dt * (k === 'rest' ? 0.008 : 0.006);
    if (changed) onTrain(w, a, ctx);
    if (a.path.length) walk(w, a, dt);
    else {
      a.gait = Math.max(0, a.gait - dt * 4);
      if (a.want !== undefined) a.yaw = turnTo(a.yaw, a.want, dt * 3.2);
      a.wait -= dt;
      if (a.wait <= 0 && !a.hidden) next(w, a, ctx);
      else if (a.wait <= 0 && a.hidden) comeBack(w, a, ctx);
    }
  }
  return w;
}

function walk(w, a, dt) {
  const p = a.path[0];
  const dx = p.x - a.x;
  const dz = p.z - a.z;
  const d = Math.hypot(dx, dz);
  const step = a.speed * dt * (0.25 + 0.75 * a.gait);
  if (d <= step + 0.02) {
    a.x = p.x;
    a.z = p.z;
    a.path.shift();
    if (!a.path.length) {
      a.wait = 0.5;
      const then = a.then;
      a.then = null;
      then?.();
    }
    return;
  }
  let hx = dx / d;
  let hz = dz / d;
  // step round other people who walk or stand in the way
  for (const o of w.agents) {
    if (o === a || o.hidden) continue;
    const ox = o.x - a.x;
    const oz = o.z - a.z;
    const q = Math.hypot(ox, oz);
    const ahead = ox * hx + oz * hz;
    if (q > 1.5 || ahead <= 0 || d < 0.6) continue;
    const side = ox * hz - oz * hx >= 0 ? -1 : 1;
    const push = (1.5 - q) * 0.9 * side;
    const nx = hx + hz * push;
    const nz = hz - hx * push;
    const l = Math.hypot(nx, nz);
    const ok = free(w, a.x + (nx / l) * 0.3, a.z + (nz / l) * 0.3) || a.aboard;
    if (ok) {
      hx = nx / l;
      hz = nz / l;
    }
  }
  a.x += hx * step;
  a.z += hz * step;
  a.gait = Math.min(1, a.gait + dt * 3.5);
  a.stride += step * 4.4;
  a.yaw = turnTo(a.yaw, yawOf(hx, hz), dt * 6);
  a.y = 0.52 * Math.max(0, Math.min(1, ((w.home - a.z) * w.inward) / 0.3)); // up into the coach
}

/** A train comes, opens its doors or leaves: everybody reacts in their own way. */
function onTrain(w, a, ctx) {
  const say = (delay) => {
    a.wait = Math.min(a.wait, delay);
    a.step = 0;
  };
  if (a.hidden || a.aboard) {
    if (a.hidden) a.wait = ctx.train === 'open' ? 1.5 + w.rand() * 5 : 12 + w.rand() * 30;
    return;
  }
  if (a.role === 'passenger' && a.boards && (ctx.train === 'coming' || ctx.train === 'open')) say(w.rand() * (ctx.train === 'open' ? 2.5 : 5));
  else if (a.role !== 'passenger' && a.role !== 'sweeper' && !a.path.length) say(w.rand() * 3);
}

const nearest = (list, x) => list.reduce((p, q) => (Math.abs(q - x) < Math.abs(p - x) ? q : p));

function comeBack(w, a, ctx) {
  // off the train, or (no train) from the end of the platform, where the stairs are
  const open = ctx.train === 'open' && ctx.doors.length;
  const x = open ? ctx.doors[Math.floor(w.rand() * ctx.doors.length)] : w.reach[w.rand() < 0.5 ? 0 : 1];
  a.hidden = false;
  a.aboard = false;
  a.boards = open ? false : w.rand() < 0.6;
  a.x = x;
  a.z = open ? w.home - w.inward * 0.35 : w.line;
  const to = somewhere(w, x, 18);
  a.path = [{ x, z: w.line }, ...planPath({ x, z: w.line }, to, w.blocks, w.zLo, w.zHi)];
  a.then = () => (a.wait = 2);
  a.mode = POSE.stand;
}

function next(w, a, ctx) {
  const { rand } = w;
  const open = ctx.train === 'open' && ctx.doors.length > 0;
  const duty = {
    passenger: () => passenger(w, a, ctx, open),
    // carries bags between the doors and the heap of luggage; with no train, from one heap to the other
    porter() {
      const heaps = [w.reach[0] + 25, (w.reach[0] + w.reach[1]) / 2 + 12 * (a.n - 1), w.reach[1] - 25];
      a.step = (a.step + 1) % 4;
      if (a.step === 1) {
        a.hold = HOLD.none;
        const x = open ? nearest(ctx.doors, a.x + (rand() - 0.5) * 50) : heaps[Math.floor(rand() * 3)];
        const to = open ? { x: x + 0.9, z: w.line } : somewhere(w, x, 2);
        go(w, a, to.x, to.z, () => ((a.wait = 2.5), faceTrack(w, a)));
      } else if (a.step === 2) {
        a.hold = HOLD.head;
        a.wait = 1;
      } else if (a.step === 3) {
        const to = somewhere(w, heaps[Math.floor(rand() * 3)], 2);
        go(w, a, to.x, to.z, () => (a.wait = 1.2));
      } else {
        a.hold = open ? HOLD.none : HOLD.behind;
        a.wait = open ? 1 : 10 + rand() * 20;
      }
    },
    chai: () => seller(w, a, ctx, open),
    snacks: () => seller(w, a, ctx, open),
    // short strokes, a pace at a time, along the whole platform
    sweeper() {
      a.dir ??= rand() < 0.5 ? 1 : -1;
      if (a.x > w.reach[1] - 3) a.dir = -1;
      if (a.x < w.reach[0] + 3) a.dir = 1;
      const to = somewhere(w, a.x + a.dir * 2.2, 0.6);
      go(w, a, to.x, Math.max(w.zLo, Math.min(w.zHi, a.z + (to.z - a.z) * 0.4)), () => (a.wait = 2 + rand() * 4));
      if (!free(w, a.path.at(-1).x, a.path.at(-1).z)) go(w, a, to.x, to.z, () => (a.wait = 2 + rand() * 4));
    },
    // checks the list; stands by a door while the train is in
    examiner() {
      const x = open ? nearest(ctx.doors, a.x) - 1 : a.x + (rand() - 0.5) * 40;
      const to = open ? { x, z: w.line } : somewhere(w, x, 3);
      go(w, a, to.x, to.z, () => ((a.wait = 8 + rand() * 12), face(a, yawOf(open ? 1 : 0, open ? w.inward * 0.6 : -w.inward))));
    },
    police() {
      a.step++;
      if (a.step % 3 === 0) {
        a.wait = 4 + rand() * 6;
        face(a, a.yaw + (rand() - 0.5) * 2.4); // looks round
        return;
      }
      a.dir ??= 1;
      if (a.x > w.reach[1] - 12) a.dir = -1;
      if (a.x < w.reach[0] + 12) a.dir = 1;
      const to = somewhere(w, a.x + a.dir * 16, 4);
      go(w, a, to.x, to.z, () => (a.wait = 1 + rand() * 3));
    },
    // stands before the office; shows the green flag to a train in motion
    master() {
      const x = (w.reach[0] + w.reach[1]) / 2 - 6;
      if (Math.hypot(a.x - x, a.z - w.line) > 0.6) go(w, a, x, w.line, () => ((a.wait = 0.5), faceTrack(w, a)));
      else {
        a.hold = ctx.train === 'moving' ? HOLD.flag : HOLD.behind;
        faceTrack(w, a);
        a.wait = ctx.train === 'moving' ? 1.5 : 4;
      }
    },
  };
  duty[a.role]();
}

/** From customer to customer: along the coach windows while a train is in, otherwise to people who wait. */
function seller(w, a, ctx, open) {
  const { rand } = w;
  a.step++;
  if (a.step % 2 === 1) {
    a.dir ??= rand() < 0.5 ? 1 : -1;
    if (a.x > w.reach[1] - 8) a.dir = -1;
    if (a.x < w.reach[0] + 8) a.dir = 1;
    const guests = w.agents.filter((o) => o.role === 'passenger' && !o.hidden && !o.path.length && o !== a && (o.x - a.x) * a.dir > 1.5 && (o.x - a.x) * a.dir < 22);
    a.guest = !open && guests.length ? guests[Math.floor(rand() * guests.length)] : null;
    const side = a.guest && free(w, a.guest.x - a.dir * 0.95, a.guest.z);
    const to = side ? { x: a.guest.x - a.dir * 0.95, z: a.guest.z } : open ? { x: a.x + a.dir * (4 + rand() * 5), z: w.line } : somewhere(w, a.x + a.dir * 9, 3);
    if (!side) a.guest = null;
    go(w, a, to.x, to.z, () => (a.wait = 0.2));
  } else {
    a.wait = 3.5 + rand() * 3;
    if (a.guest && Math.hypot(a.guest.x - a.x, a.guest.z - a.z) < 1.6) {
      face(a, yawOf(a.guest.x - a.x, a.guest.z - a.z));
      if (a.role === 'chai' && a.guest.mode === POSE.stand && !a.guest.path.length) {
        Object.assign(a.guest, { cup: true, wait: 14 + rand() * 8, want: yawOf(a.x - a.guest.x, a.z - a.guest.z) });
        a.guest.needs.thirst = 0;
      }
    } else faceTrack(w, a);
  }
}

function passenger(w, a, ctx, open) {
  const { rand } = w;
  const near = ctx.train === 'coming';
  if (a.boards && open) {
    const x = nearest(ctx.doors, a.x + (rand() - 0.5) * 14);
    a.aboard = true;
    go(w, a, x, w.line, null);
    a.path.push({ x, z: w.home - w.inward * 0.9 });
    a.then = () => {
      a.hidden = true;
      a.wait = 1e9; // onTrain brings them back after the train has gone
    };
    return;
  }
  if (a.boards && near) {
    go(w, a, a.x + (rand() - 0.5) * 8, w.line + w.inward * rand() * 0.5, () => {
      a.wait = 60;
      face(a, yawOf(-ctx.dir, -w.inward * 0.5)); // looks where the train comes from
    });
    if (!free(w, a.path.at(-1).x, a.path.at(-1).z)) Object.assign(a, { path: [], then: null, wait: 3 });
    return;
  }
  // what does this place offer, and how much do I want it?
  const offers = [{ score: 0.35 + rand() * 0.3, run: () => stand(w, a) }, { score: a.needs.look * 0.6 + rand() * 0.3, run: () => stroll(w, a) }];
  for (const o of w.objects) {
    if (o.user) continue;
    const d = Math.abs(o.x - a.x);
    if (d > 45) continue;
    const need = o.kind === 'seat' ? a.needs.rest : a.needs.thirst;
    offers.push({ score: need - d * 0.012 + rand() * 0.15, run: () => use(w, a, o) });
  }
  const mate = w.agents.find((o) => o !== a && o.role === 'passenger' && !o.hidden && !o.path.length && !o.friend && !o.object && !o.cup && Math.hypot(o.x - a.x, o.z - a.z) < 12);
  if (mate) offers.push({ score: a.needs.chat * 0.8 + rand() * 0.2, run: () => chat(w, a, mate) });
  offers.reduce((p, q) => (q.score > p.score ? q : p)).run();
}
function stand(w, a) {
  leave(a);
  const r = w.rand();
  a.mode = r < 0.3 ? POSE.phone : r < 0.42 ? POSE.watch : r < 0.52 ? POSE.hips : POSE.stand;
  if (a.bag) a.mode = POSE.stand;
  a.wait = 6 + w.rand() * 14;
  if (w.rand() < 0.6) faceTrack(w, a);
}
function stroll(w, a) {
  a.needs.look = 0;
  const to = somewhere(w, a.x, 20);
  go(w, a, to.x, to.z, () => (a.wait = 1 + w.rand() * 3));
}
function use(w, a, o) {
  // a seat stands inside its bench: walk to the front of it, then sit down
  const front = o.kind === 'seat' ? { x: o.x, z: o.z - Math.sin(o.yaw) * 0.75 } : o;
  go(w, a, front.x, front.z, () => {
    a.object = o;
    face(a, o.yaw);
    a.yaw = o.kind === 'seat' ? o.yaw : a.yaw;
    a.wait = 25 + w.rand() * 50;
    if (o.kind === 'seat') {
      Object.assign(a, { x: o.x, z: o.z });
      a.needs.rest = -0.3;
      const r = w.rand();
      a.mode = r < 0.35 ? POSE.sitPhone : r < 0.5 ? POSE.doze : POSE.sit;
    } else {
      a.needs.thirst = -0.3;
      a.cup = true;
      a.wait = 14 + w.rand() * 12;
    }
  });
  o.user = a;
  a.object = o;
}
function chat(w, a, mate) {
  const dir = Math.sign(a.x - mate.x) || 1;
  const x = mate.x + dir * 0.95;
  a.needs.chat = mate.needs.chat = 0;
  if (!free(w, x, mate.z)) return stand(w, a);
  mate.wait = 30;
  go(w, a, x, mate.z, () => {
    if (mate.path.length || mate.object || mate.hidden) return;
    a.friend = mate;
    mate.friend = a;
    a.mode = POSE.chat;
    mate.mode = POSE.chat;
    face(a, yawOf(-dir, 0));
    face(mate, yawOf(dir, 0));
    a.wait = mate.wait = 15 + w.rand() * 25;
  });
}

/** The four numbers the shader reads for this person. */
export function animOf(a, out) {
  out[2] = a.phase;
  if (a.mode !== POSE.stand && !a.path.length) {
    out[0] = 0;
    out[1] = 0;
    out[3] = a.mode;
  } else {
    out[0] = a.stride % (Math.PI * 200);
    out[1] = holdOf(a) + 0.9 * a.gait;
    out[3] = AGENT;
  }
  return out;
}
/** What the hands do now. */
export function holdOf(a) {
  if (a.mode !== POSE.stand && !a.path.length) return HOLD.none;
  if (a.cup) return HOLD.offer;
  if (a.role === 'passenger') return a.bag ? HOLD.carry : HOLD.none;
  return a.hold;
}
