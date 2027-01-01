// Where a waterfall can run: the steepest high slopes beside the line, well apart (pure: no Three.js / React; +test).
export function findFalls(length, groundY, closed = () => false, { max = 7, apart = 550, minDrop = 22 } = {}) {
  const found = [];
  for (let s = 250; s < length - 250; s += 30) {
    if (closed(s)) continue;
    for (const side of [1, -1]) {
      // the steepest 60 m of slope between 22 m and 190 m from the line that falls towards it
      for (let foot = 22; foot <= 130; foot += 12) {
        const drop = groundY(s, side * (foot + 60)) - groundY(s, side * foot);
        if (drop >= minDrop) found.push({ s, side, foot, top: foot + 60, drop, score: drop - foot * 0.08 });
      }
    }
  }
  found.sort((a, b) => b.score - a.score);
  const out = [];
  for (const f of found) {
    if (out.length >= max) break;
    if (out.some((o) => Math.abs(o.s - f.s) < apart)) continue;
    out.push({ ...f, width: 5 + Math.min(6, f.drop * 0.12) });
  }
  return out.sort((a, b) => a.s - b.s);
}
