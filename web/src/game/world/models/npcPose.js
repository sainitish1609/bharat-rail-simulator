// Arms of the people with a job: one table for the shader (people.js) and for the things in their hands (npcProps.js),
// so a kettle always hangs exactly where the hand is. Pure (+test). Angles: [axis, angle, swing, swing speed].
import { HOLD } from '../../simulation/npc.js';

const Z = (a, b = 0, f = 0) => ['z', a, b, f];
const X = (a, b = 0, f = 0) => ['x', a, b, f];
const Y = (a, b = 0, f = 0) => ['y', a, b, f];
/** hold → { R: [upper arm, forearm], L: … }; each a list of turns, first one outermost. A missing arm swings as usual. */
export const ARMS = {
  [HOLD.carry]: { R: [[Z(0.03)], [Z(0.1)]] },
  [HOLD.tray]: { R: [[Z(0.12)], [Y(0.5), Z(1.3)]], L: [[Z(0.12)], [Y(-0.5), Z(1.3)]] },
  [HOLD.flag]: { R: [[Z(1.5, 0.28, 3.2)], [Z(0.12)]] },
  [HOLD.broom]: { R: [[Z(0.62, 0.14, 3.4)], [Y(0.55), Z(0.35)]], L: [[Z(0.42, 0.14, 3.4)], [Y(-0.6), Z(0.95)]] },
  [HOLD.head]: { R: [[X(-2.75)], [X(-0.75)]], L: [[X(2.75)], [X(0.75)]] },
  [HOLD.write]: { R: [[Z(0.2)], [Y(0.8), Z(1.35, 0.05, 5)]], L: [[Z(0.15)], [Y(-0.45), Z(1.45)]] },
  [HOLD.offer]: { R: [[Z(0.35, 0.3, 0.45)], [Y(0.35), Z(1.6, 0.35, 0.45)]] },
  [HOLD.behind]: { R: [[Z(-0.42)], [X(1.0)]], L: [[Z(-0.42)], [X(-1.0)]] },
  [HOLD.serve]: { R: [[Z(0.06)], [Z(0.16)]], L: [[Z(0.1)], [Y(-0.25), Z(1.35)]] },
};

const num = (v) => v.toFixed(4);
const turns = (list) => list.map(([ax, a, b, f]) => `rot${ax.toUpperCase()}(${num(a)}${b ? ` + ${num(b)} * sin(t * ${num(f)})` : ''})`).join(' * ');
/** Shader lines that set Ru / Re for the held arms (inside the arm branch of people.js). */
export function holdGLSL() {
  return Object.entries(ARMS)
    .flatMap(([h, arms]) => Object.entries(arms).map(([side, [up, fore]]) => `if (hold == ${h}.0 && ${side === 'L' ? '' : '!'}left) { Ru = ${turns(up)}; Re = ${turns(fore)}; }`))
    .join('\n    ');
}

function spin([x, y, z], ax, a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  if (ax === 'z') return [c * x - s * y, s * x + c * y, z];
  if (ax === 'x') return [x, c * y - s * z, s * y + c * z];
  return [c * x + s * z, y, -s * x + c * z];
}
const apply = (v, list, t) => list.reduceRight((p, [ax, a, b, f]) => spin(p, ax, a + b * Math.sin(t * f)), v);
const BODY = { shoulder: [0, 1.43, 0.235], elbow: [0, 1.13, 0.235] };
const FOREARM = 0.27;

/** Palm of one hand in the person's own frame (x forward, y up, z right). time: the shader's uTime. */
export function handAt(hold, side, time, phase, body = BODY) {
  const arm = ARMS[hold]?.[side];
  const sd = side === 'L' ? -1 : 1;
  const sh = [body.shoulder[0], body.shoulder[1], Math.abs(body.shoulder[2]) * sd];
  const el = [body.elbow[0], body.elbow[1], Math.abs(body.elbow[2]) * sd];
  const t = time + phase * 37;
  const fore = apply([0, -FOREARM, 0], arm?.[1] ?? [], t).map((v, i) => v + el[i] - sh[i]);
  return apply(fore, arm?.[0] ?? [], t).map((v, i) => v + sh[i]);
}
/** Where the head looks (the shader's headA). */
export const headTurn = (time, phase, gait) => 0.35 * Math.sin((time + phase * 37) * 0.23 + phase * 9) * (1 - gait);
