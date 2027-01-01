// What happens on a run besides driving (pure, +test): calls on the walkie-talkie and what follows from your answer. Nothing is ever
// forced: an unanswered call goes away, and ignoring one only means nobody thanks you. One call at a time, well apart.
import { RADIO_LINES } from './radioLines.js';

export const TALK = { apart: 1300, quiet: 14, read: 8.5, gangKmh: 35, elephantKmh: 47, smokeChance: 0.6, checkS: 16 };
const RANK = { herd: 0, loop: 1, gang: 2, sick: 3, gate: 4 };

/**
 * opts: { start, length, stations: [{ id, name, s, points }] (points = where its side tracks leave, or null), crossings: [s],
 *         wildlife: [{ s, kind, crosses }], gangs: [s], coaches, rand }
 */
export function planScenarios({ start = 0, length, stations = [], crossings = [], wildlife = [], gangs = [], coaches = 8, rand = Math.random }) {
  const all = [];
  const add = (type, s, before, extra) => { if (s - before > start + 700 && s < length) all.push({ type, s, at: s - before, ...extra }); };
  for (const w of wildlife) if (w.crosses || w.kind === 'tiger') add('herd', w.s, 1150, { kind: w.kind });
  for (const g of gangs) add('gang', g, 950, {});
  for (const c of crossings) if (rand() < 0.5) add('gate', c, 850, {});
  stations.forEach((st, i) => { if (i && st.points) add('loop', st.points, 2300, { stationId: st.id, name: st.name }); });
  const long = stations.map((st, i) => [st, i ? st.s - stations[i - 1].s : 0]).filter(([st, d]) => d > 5000 && st.s - 4200 > start + 700);
  if (long.length) {
    const [st] = long[Math.floor(rand() * long.length)];
    add('sick', st.s, 4200, { name: st.name, coach: 1 + Math.floor(rand() * coaches) });
  }
  const kept = [];
  for (const e of all.sort((a, b) => RANK[a.type] - RANK[b.type] || a.s - b.s)) if (kept.every((k) => Math.abs(k.at - e.at) >= TALK.apart)) kept.push(e);
  return { events: kept.sort((a, b) => a.at - b.at), smokeCoach: rand() < TALK.smokeChance ? 2 + Math.floor(rand() * Math.max(1, coaches - 1)) : 0 };
}

export const createTalk = (plan) => ({ plan, next: 0, message: null, active: [], quiet: 0, started: false, met: 0, good: 0, calls: 0, serial: 0 });

function say(t, id, vars = {}, replies = null, expires = null) {
  const line = RADIO_LINES[id];
  t.serial++;
  t.calls++;
  t.message = { n: t.serial, id, from: line.from, text: line.en.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? ''), replies, left: TALK.read, expires };
  t.say = id;
}
const ROGER = [{ id: 'ok', label: 'Understood' }];
/** The opening words of an event. → false when it makes no sense any more. */
function call(t, e, env) {
  if (e.type === 'herd') say(t, e.kind === 'elephant' ? 'elephants' : e.kind === 'tiger' ? 'tiger' : 'cattle', e, ROGER);
  else if (e.type === 'gang') say(t, 'gang', e, ROGER);
  else if (e.type === 'gate') say(t, 'gate', e);
  else if (e.type === 'sick') say(t, 'sick', { name: e.name, n: e.coach }, [{ id: 'yes', label: 'Yes, call a doctor' }, { id: 'no', label: 'No, go on' }], e.s - 600);
  else if (e.type === 'loop') {
    if (env.canChoose !== e.stationId) return false;
    say(t, 'loop', e, [{ id: 'main', label: 'Main line' }, { id: 'side', label: 'Side track' }], e.s - 200);
  }
  t.message.event = e;
  return true;
}

/** The driver answers. → 'main' | 'side' when points must be set, else null. */
export function answerTalk(t, replyId) {
  const m = t.message;
  if (!m?.replies?.some((r) => r.id === replyId)) return null;
  const e = m.event;
  m.replies = null;
  m.left = 0.6;
  if (replyId === 'main' || replyId === 'side') {
    say(t, replyId === 'main' ? 'loopMain' : 'loopSide');
    t.good++;
    return replyId;
  }
  if (e?.type === 'sick') {
    say(t, replyId === 'yes' ? 'sickYes' : 'sickNo');
    if (replyId === 'yes') t.active.push({ type: 'sick', s: e.s });
  } else if (e?.type === 'smoke') {
    say(t, replyId === 'stop' ? 'smokeStop' : 'smokeGo');
    if (replyId === 'stop') t.active.push({ type: 'smoke', s: Infinity, held: 0 });
  }
  return null;
}

/** What is going on, seen through. → line to say, '' when it ends in silence, null while it lasts. */
function follow(a, dt, env) {
  const past = env.s > a.s + 15;
  if (a.type === 'herd') {
    if (!past) return null;
    if (a.kind === 'tiger') return 'tigerOk';
    return a.kind !== 'elephant' ? 'cattleOk' : env.kmh <= TALK.elephantKmh ? 'elephantsOk' : '';
  }
  if (a.type === 'gang') return past ? (env.kmh <= TALK.gangKmh ? 'gangOk' : 'gangFast') : null;
  if (a.type === 'sick') return env.atStation && env.s > a.s - 400 ? 'sickOk' : env.s > a.s + 900 ? '' : null;
  if (a.type === 'smoke') {
    a.held = env.kmh < 1 ? a.held + dt : 0;
    return a.held > TALK.checkS ? 'smokeFixed' : null;
  }
  return '';
}

/**
 * One step. env: { s (front), kmh, atStation (standing at a stop), passed (another train has just gone by), canChoose: station id
 * whose points can be set now }. t.say = a line that begins now (the caller plays it and clears it).
 */
export function stepTalk(t, dt, env) {
  const m = t.message;
  if (m) {
    m.left -= dt;
    const over = m.replies && m.expires ? env.s > m.expires : m.left < (m.replies ? -6 : 0);
    if (over) { t.message = null; t.quiet = 0; }
  } else t.quiet += dt;
  for (let i = t.active.length - 1; i >= 0; i--) {
    const end = follow(t.active[i], dt, env);
    if (end === null || (end && t.message?.replies)) continue;
    const [a] = t.active.splice(i, 1);
    if (end) {
      say(t, end, a);
      if (end !== 'gangFast') t.good++;
    }
  }
  if (!t.started && env.kmh > 12) { t.started = true; say(t, 'allright'); return; }
  const free = !t.message && t.quiet > 1.5;
  if (env.passed) {
    t.met++;
    if (free && t.met === 1 && t.plan.smokeCoach && env.kmh > 15) {
      say(t, 'smoke', { n: t.plan.smokeCoach }, [{ id: 'stop', label: 'I will stop, please check' }, { id: 'go', label: 'Go on, watch it' }], env.s + 2500);
      t.message.event = { type: 'smoke' };
      return;
    }
    if (free && t.met % 3 === 2) { say(t, 'meet'); return; }
  }
  const e = t.plan.events[t.next];
  if (!e || env.s < e.at) return;
  if (env.s > e.s - 250) { t.next++; return; } // too late to be of use
  if (t.message?.replies || (t.message && t.message.left > 0)) return;
  t.next++;
  if (call(t, e, env) && (e.type === 'herd' || e.type === 'gang')) t.active.push({ ...e });
}
