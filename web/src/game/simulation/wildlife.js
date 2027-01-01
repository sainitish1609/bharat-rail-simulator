// Wild animals and cattle beside and across the line (pure, +test): where each kind lives, when a herd crosses, and how it keeps
// out of a train's way. Nobody is ever hit: an animal goes onto the tracks only when it can be off again before any train gets
// there, even if that train accelerates as hard as it can; those already on the tracks hurry, and a horn keeps the rest back.
// Positions are in route coordinates: s along the line, lat to the left. Distances, speeds and group sizes are game assumptions
// of the right order; the habitats follow where the animals really live (elephants: Odisha, Bengal, southern ghats and forests;
// tiger: the forests of central India and the ghats; nilgai: the fields of the north and the Deccan; chital: forest edges).

/** walk / hurry m/s, len body length m, turn rad/s, group [min, max] */
export const KINDS = {
  elephant: { walk: 1.35, hurry: 3.4, len: 4.2, turn: 0.7, group: [5, 8], stride: 1.75, apart: 2.6 },
  tiger: { walk: 1.25, hurry: 5.5, len: 2.0, turn: 1.6, group: [1, 1], stride: 1.15, apart: 1 },
  chital: { walk: 1.1, hurry: 6.5, len: 1.5, turn: 2.2, group: [6, 11], stride: 0.95, apart: 1.5 },
  nilgai: { walk: 1.25, hurry: 6, len: 2.0, turn: 1.8, group: [3, 6], stride: 1.35, apart: 2 },
  zebu: { walk: 0.95, hurry: 2.6, len: 2.1, turn: 1.1, group: [4, 8], stride: 1.15, apart: 1.9 },
};
/** Which animals a landscape has (share of the sites). */
export const HABITAT = {
  forest: { elephant: 3, tiger: 2, chital: 3, nilgai: 1 },
  ghats: { elephant: 3, tiger: 2, chital: 2, zebu: 1 },
  konkan: { chital: 2, zebu: 2, tiger: 0.6 },
  plateau: { tiger: 1.2, chital: 2, nilgai: 2, zebu: 1.5 },
  scrub: { nilgai: 2, chital: 1.5, zebu: 1.5, tiger: 0.6 },
  ravines: { nilgai: 2, chital: 1.5, tiger: 1.2, zebu: 1 },
  blacksoil: { nilgai: 2, zebu: 2, chital: 1 },
  odisha: { elephant: 3, zebu: 1.5, chital: 1 },
  bengal: { elephant: 2, zebu: 2 },
  delta: { zebu: 3 },
  coastal: { zebu: 3, chital: 0.6 },
  plains: { nilgai: 2, zebu: 2.5 },
  delhi: { nilgai: 1.5, zebu: 2 },
};
export const WILD = { pathHalf: 15, pathLat: 36, callAt: 1250, hornReach: 500, accel: 0.95, top: 50, margin: 5 };

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, table) => {
  const e = Object.entries(table);
  let x = r() * e.reduce((s, [, w]) => s + w, 0);
  for (const [k, w] of e) if ((x -= w) < 0) return k;
  return e[0][0];
};

/**
 * The sites of a route: groups that cross, and groups that only stand beside the line (both sides in turn).
 * opts: { length, from, to, habitat, seed, ok(s, half) open level line, zone(s) → [lo, hi] lat covered by tracks }
 */
export function planWildlife({ length, from = 900, to = length - 900, habitat = 'plains', seed = 1, ok = () => true, zone = () => [-8, 3] }) {
  const r = seeded(seed * 7919 + 17);
  const table = HABITAT[habitat] ?? HABITAT.plains;
  const sites = [];
  let side = 1; // the left first
  let untilCross = 1;
  let lastKind = null;
  for (let s = from + 500 + r() * 500; s < to; s += 650 + r() * 750) {
    let at = null;
    for (let q = 0; q < 8 && at === null; q++) { const t = s + q * 45; if (t < to && ok(t, WILD.pathHalf + 8)) at = Math.round(t); }
    if (at === null) continue;
    let kind = pick(r, table);
    if (kind === lastKind) kind = pick(r, table);
    lastKind = kind;
    const crosses = --untilCross <= 0;
    if (crosses) untilCross = 2 + Math.floor(r() * 2);
    const K = KINDS[kind];
    const n = K.group[0] + Math.floor(r() * (K.group[1] - K.group[0] + 1));
    const z = zone(at);
    const near = (side > 0 ? z[1] : -z[0]) + 7;
    const members = [];
    for (let i = 0; i < n; i++) {
      const young = i > 1 && (kind === 'elephant' ? i % 3 === 2 : kind === 'zebu' ? i % 4 === 3 : false);
      const male = i === 0 || (kind !== 'elephant' && i % 4 === 0);
      let ds = 0, lat = 0;
      for (let q = 0; q < 30; q++) {
        ds = (r() - 0.5) * 2 * (crosses ? 9 : 16);
        lat = near + r() * (crosses ? 9 : 18);
        if (members.every((m) => Math.hypot(m.ds - ds, Math.abs(m.lat) - lat) > K.apart * (young || m.young ? 0.75 : 1.1))) break;
      }
      members.push({ ds, lat: side * lat, young, male, scale: young ? 0.52 + r() * 0.12 : 0.92 + r() * 0.14, tone: r(), turn: r() * 6.283, delay: i * (kind === 'elephant' ? 1.7 : 1.1) + r() });
    }
    sites.push({ s: at, kind, side, crosses, members });
    side = -side;
  }
  return sites;
}

/** Live state of a run. */
export function createWildlife(sites) {
  return sites.map((site) => ({
    ...site,
    state: 'graze',
    clock: 0,
    members: site.members.map((m) => ({ ...m, s: site.s + m.ds, h: m.turn, v: 0, dist: m.turn * 3, act: 'graze', graze: 1, goal: null, rest: 2 + m.turn * 2, held: 0, crossed: false })),
  }));
}

/** Seconds until a train [lo, hi] moving at v (+ towards higher s) could be at s if it pulls as hard as it can. */
export function arrival(tr, s, a = WILD.accel) {
  if (s >= tr.lo - 3 && s <= tr.hi + 3) return 0;
  const v = Math.abs(tr.v);
  const ahead = tr.v > 0.05 ? s > tr.hi : tr.v < -0.05 ? s < tr.lo : true; // a standing train may leave either way
  if (!ahead) return Infinity;
  const d = s > tr.hi ? s - tr.hi - 3 : tr.lo - s - 3;
  const acc = tr.player ? a : 0.4;
  const t1 = Math.max(0, WILD.top - v) / acc;
  const d1 = v * t1 + 0.5 * acc * t1 * t1;
  return d <= d1 ? (-v + Math.sqrt(v * v + 2 * acc * d)) / acc : t1 + (d - d1) / WILD.top;
}

const turnTo = (h, want, most) => {
  let d = (want - h) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d < -Math.PI) d += 2 * Math.PI;
  return h + Math.max(-most, Math.min(most, d));
};

/**
 * One step. env: { trains: [{ lo, hi, v, player }], horn (bool), zone(s) → [lo, hi] }. Sites far from the player rest.
 */
export function stepWildlife(live, dt, env) {
  const me = env.trains.find((t) => t.player);
  for (const site of live) {
    if (me && (site.s < me.lo - 400 || site.s > me.hi + 1700)) continue;
    const K = KINDS[site.kind];
    const gap = me ? site.s - me.hi : Infinity;
    site.clock += dt;
    const [lo, hi] = env.zone(site.s);
    if (site.state === 'graze' && site.crosses && gap > 0 && gap < WILD.callAt) {
      site.state = 'crossing';
      site.clock = 0;
    }
    const alarm = env.horn && gap > -60 && gap < WILD.hornReach;
    let left = 0;
    for (const m of site.members) {
      const half = (K.len * m.scale) / 2;
      const top = hi + half + 1.2, bottom = lo - half - 1.2; // clear of the tracks beyond these
      const inside = m.lat < top && m.lat > bottom;
      let want = 0; // speed wanted
      let to = null;
      if (site.state === 'crossing' && !m.crossed) {
        left++;
        const goal = -site.side * (Math.abs(site.side > 0 ? bottom : top) + 7 + (m.turn % 1) * 9);
        const out = site.side > 0 ? m.lat - bottom : top - m.lat; // metres still to go until clear
        const need = out / K.hurry + WILD.margin;
        let eta = Infinity;
        for (const t of env.trains) eta = Math.min(eta, arrival(t, m.s));
        if (alarm && !inside) m.held = 6;
        m.held = Math.max(0, m.held - dt);
        if (site.clock > m.delay) {
          to = [m.s + (site.s - m.s) * 0.02, goal];
          const edge = site.side > 0 ? m.lat - top : bottom - m.lat; // metres to the edge of the tracks
          const walkNeed = out / K.walk + WILD.margin;
          if (inside) want = eta < walkNeed + 6 || alarm ? K.hurry : K.walk;
          else if (edge < 0) want = K.walk; // across
          else if (edge < 0.9 && (need > eta - 3 || m.held > 0)) want = 0; // stands at the edge and lets the train by
          else want = Math.min(K.walk, Math.max(0.35, edge > 0.9 ? K.walk : K.walk));
          if (!inside && edge >= 0 && edge < 6 && (need > eta - 3 || m.held > 0)) want = Math.min(want, edge * 0.35);
        }
        if (site.side > 0 ? m.lat < goal + 0.6 : m.lat > goal - 0.6) {
          m.crossed = true;
          m.goal = null;
          m.rest = 3 + (m.turn % 2) * 3;
        }
      } else {
        // grazing: a few steps now and then, always well clear of the tracks; a horn or a close train makes the shy ones go
        const shy = site.kind === 'tiger' || site.kind === 'chital' || site.kind === 'nilgai';
        m.rest -= dt;
        if (shy && !m.fled && (alarm || (gap > -30 && gap < 90 && me.v > 8))) {
          m.fled = true;
          m.goal = [m.s + (m.turn - 3) * 5, m.lat + Math.sign(m.lat) * (14 + (m.turn % 1) * 16)];
          m.fast = true;
        } else if (!m.goal && m.rest < 0) {
          const a = (m.turn = (m.turn * 1.618 + 1.3) % 6.283);
          const lat = m.lat + Math.sin(a) * 2.4;
          const clear = lat > top + 2.5 || lat < bottom - 2.5;
          m.goal = [m.s + Math.cos(a) * 2.4, clear && Math.sign(lat) === Math.sign(m.lat) ? lat : m.lat + Math.sign(m.lat) * 1.5];
          m.fast = false;
        }
        if (m.goal) {
          to = m.goal;
          want = m.fast ? K.hurry : K.walk * 0.5;
          if (Math.hypot(to[0] - m.s, to[1] - m.lat) < (m.fast ? 1.5 : 0.4)) {
            m.goal = null;
            m.fast = false;
            m.rest = 5 + m.turn * 2.5;
            want = 0;
          }
        }
      }
      if (to) {
        // the others of the herd: turn a little aside rather than through each other
        const aim = Math.atan2(to[1] - m.lat, to[0] - m.s);
        if (want > 0 || site.state === 'crossing') m.h = turnTo(m.h, aim, K.turn * dt);
        const off = Math.cos(aim - m.h);
        if (!inside) want *= Math.max(0, off); // turn first, then walk
      }
      m.v += Math.max(-2.5 * dt, Math.min(2.2 * dt, want - m.v));
      if (m.v < 0.01 && want === 0) m.v = 0;
      m.s += Math.cos(m.h) * m.v * dt;
      m.lat += Math.sin(m.h) * m.v * dt;
      m.dist += m.v * dt;
      m.onTrack = inside;
      const waits = site.state === 'crossing' && !m.crossed;
      m.act = m.v > 0.12 ? 'walk' : waits ? 'watch' : 'graze';
    }
    if (site.state === 'crossing' && !left) site.state = 'over';
    site.onTrack = site.members.some((m) => m.onTrack);
  }
}
