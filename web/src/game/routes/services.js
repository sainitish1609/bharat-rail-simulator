// More trains for a double line (pure; +test): after the trains a route lists itself, a steady service of passenger
// trains and a few goods comes the other way for as long as the run lasts, as on a real main line.
const PASSENGER = [
  { id: 'superfast', type: 'lhb', livery: 'lhb', coaches: 16 },
  { id: 'sleeper', type: 'icf', livery: 'icfBlue', coaches: 15, slow: true },
  { id: 'premium', type: 'lhb', livery: 'duronto', coaches: 15 },
  { id: 'humsafar', type: 'lhb', livery: 'humsafar', coaches: 16 },
  { id: 'shatabdi', type: 'lhb', livery: 'lhbBlue', coaches: 12 },
];
const GOODS = { id: 'freight', type: 'boxn', livery: 'boxn', loco: 'wag9', coaches: 30, goods: true };
const MAX = 8; // trains added at most
const EVERY = 200; // seconds between them
const MIN_M = 9000; // shorter routes are busy enough already

/** @param trains the route's own down trains  @returns trains to add: { …, departAt, startFront, stopFront, maxKmh, vanish } */
export function moreServices({ length, trains, seed = 1 }) {
  if (!trains.length || length < MIN_M) return [];
  let q = seed;
  const rand = () => (q = (q * 16807) % 2147483647) / 2147483647;
  const top = Math.max(...trains.map((t) => t.maxKmh));
  const stopFront = Math.max(...trains.map((t) => t.stopFront)) + 900;
  let at = Math.max(...trains.map((t) => t.departAt)) + 150;
  const out = [];
  const lasts = (length / (60 / 3.6)) * 1.1; // a run averages about 60 km/h
  for (let k = 0; k < MAX && at < lasts; k++, at += EVERY + Math.round(rand() * 80)) {
    const { slow, goods, ...t } = k % 4 === 2 ? GOODS : PASSENGER[Math.floor(rand() * PASSENGER.length)];
    out.push({ ...t, id: `${t.id}-${k + 1}`, departAt: at, startFront: Math.max(...trains.map((x) => x.startFront)), stopFront, maxKmh: goods ? Math.min(top, 75) : slow ? Math.min(top, 100) : top, vanish: true });
  }
  return out;
}
