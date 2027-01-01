// Points (pure, +test): the blades of one turnout travel from one rail to the other in MOVE_S seconds and never move under a train.
export const MOVE_S = 3.5; // a point machine's throw: a few seconds (game assumption of the right order)
/** p: { at: -1 main … 1 side track }. want: true = side track. → true while the blades are moving. */
export function stepPoint(p, want, occupied, dt) {
  const goal = want ? 1 : -1;
  if (p.at === goal || (occupied && Math.abs(p.at) === 1)) return false;
  const d = (2 / MOVE_S) * dt;
  p.at = goal > p.at ? Math.min(1, p.at + d) : Math.max(-1, p.at - d);
  return true;
}
/** Does a train [lo, hi] stand on or run over the blades at s? */
export const overPoint = (s, dir, lo, hi) => hi > Math.min(s, s + dir * 14) - 6 && lo < Math.max(s, s + dir * 14) + 6;
