// What can be heard around the camera, and where (pure, +test). The things of the world say every frame "I make this sound,
// here": soundField.loop(…) for a lasting sound, soundField.hit(…) for a single one. spatialMixer.js plays the loudest.
const ROOM = 160; // entries a frame: more would be a mistake somewhere
export const soundField = {
  on: false, // the mixer listens (sound running, not paused)
  roof: 0, // 0 open air … 1 under a station roof (echo)
  loops: [],
  hits: [],
  /** key: the thing itself, so that its voice goes on from frame to frame. x, y, z in the world; level 1 = clear at 3 m. */
  loop(key, kind, x, y, z, level = 1, rate = 1) {
    if (this.on && this.loops.length < ROOM) this.loops.push({ key, kind, x, y, z, level, rate });
  },
  hit(kind, x, y, z, level = 1, rate = 1) {
    if (this.on && this.hits.length < 24) this.hits.push({ kind, x, y, z, level, rate });
  },
  clear() {
    this.loops.length = 0;
    this.hits.length = 0;
  },
};

/** Loudness by distance: full within `ref`, then −6 dB per doubling, gone softly at `far`. */
export function distanceGain(d, ref = 3, far = 120) {
  if (d >= far) return 0;
  return (ref / Math.max(ref, d)) * Math.min(1, (1 - d / far) * 2.5);
}
/** Air and ground swallow the bright part of far sounds: low-pass in Hz. */
export const airCutoff = (d) => 18000 / (1 + d / 38);
/** Pitch of something that comes nearer (closing > 0, m/s). */
export const dopplerRate = (closing) => Math.min(1.25, Math.max(0.8, 343 / (343 - closing)));

/** The n entries heard best; `playing` (key → true) get a little extra, so that voices do not flicker. */
export function pickLoudest(list, n, playing) {
  for (const e of list) e.rank = e.heard * (playing?.has(e.key) ? 1.3 : 1);
  return list.filter((e) => e.heard > 0.004).sort((a, b) => b.rank - a.rank).slice(0, n);
}

// 5.1 speakers as the Web Audio API orders them (L R C LFE SL SR) and where they stand (degrees, right = +; ITU-R BS.775)
const SPEAKERS = [[4, -110], [0, -30], [2, 0], [1, 30], [5, 110]];
/** Share of each of six speakers for a sound at azimuth a (degrees): the two next to it, equal power. */
export function speakerGains(a, out = new Float32Array(6)) {
  out.fill(0);
  const az = ((((a + 180) % 360) + 360) % 360) - 180;
  for (let i = 0; i < 5; i++) {
    const [p, from] = SPEAKERS[i];
    const [q, to0] = SPEAKERS[(i + 1) % 5];
    const to = i === 4 ? to0 + 360 : to0;
    const x = i === 4 && az < from ? az + 360 : az;
    if (x < from || x > to) continue;
    const t = ((x - from) / (to - from)) * (Math.PI / 2);
    out[p] = Math.cos(t);
    out[q] = Math.sin(t);
    break;
  }
  return out;
}

/** Echo of a place as two channels of samples: first the hard surfaces (delay s, level), then the tail of `seconds`. */
export function makeEcho(rate, seconds, early, seed = 5) {
  let h = seed;
  const noise = () => ((h = (h * 16807) % 2147483647) / 2147483647) * 2 - 1;
  return [0, 1].map((ch) => {
    const d = new Float32Array(Math.round(rate * seconds));
    let y = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / rate;
      const k = 0.55 - 0.4 * (t / seconds); // the tail grows darker
      y += k * (noise() - y);
      d[i] = t > 0.012 ? y * 0.5 * Math.exp((-6.9 * t) / seconds) : 0;
    }
    for (const [t, g] of early) d[Math.round(rate * t * (ch ? 1.07 : 1))] += g;
    return d;
  });
}
