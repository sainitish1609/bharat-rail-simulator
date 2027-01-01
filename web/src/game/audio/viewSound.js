// What each view hears (pure, +test). Owner, 2026-12-31: a closed cab keeps people and station noise out; every view has its own sound.
//   train  rolling and joints · loco  machinery · amb  nature, road, other trains · wind · roof  rain on the roof
//   people  crowd, steps, tea stall, children · pa  station loudspeakers · radio  walkie-talkie · desk  cab buzzer and clicks
//   …Lp  low-pass in Hz: what walls and glass let through
export const VIEW_SOUND = {
  cab: { train: 0.62, trainLp: 4200, loco: 1.0, locoLp: 9000, amb: 0.3, ambLp: 1900, wind: 0.45, roof: 0.8, people: 0, pa: 0.05, radio: 1, desk: 1 },
  interiorAc: { train: 0.85, trainLp: 1700, loco: 0.1, locoLp: 900, amb: 0.16, ambLp: 1100, wind: 0.06, roof: 0.6, people: 0, pa: 0.05, radio: 0, desk: 0 },
  interiorOpen: { train: 1.05, trainLp: 5200, loco: 0.16, locoLp: 1600, amb: 0.75, ambLp: 8000, wind: 0.75, roof: 0.45, people: 0.5, pa: 0.6, radio: 0, desk: 0 },
  door: { train: 1.1, trainLp: 12000, loco: 0.5, locoLp: 9000, amb: 0.95, ambLp: 15000, wind: 1.0, roof: 0.15, people: 0.9, pa: 0.9, radio: 0, desk: 0 },
  exterior: { train: 1.0, trainLp: 16000, loco: 0.85, locoLp: 16000, amb: 1.0, ambLp: 18000, wind: 0.35, roof: 0, people: 1, pa: 1, radio: 0, desk: 0 },
  // high above: mostly air and birds; the train and the platform are far below
  sky: { train: 0.8, trainLp: 7000, loco: 0.7, locoLp: 6000, amb: 0.9, ambLp: 14000, wind: 0.55, roof: 0, people: 0.3, pa: 0.4, radio: 0, desk: 0 },
};

/** Which row of the table a camera uses. */
export function viewKey(mode, coachType) {
  if (mode === 'cab') return 'cab';
  if (mode === 'interior') return coachType === 'icf' ? 'interiorOpen' : 'interiorAc';
  if (mode === 'door') return 'door';
  return mode === 'drone' || mode === 'bird' ? 'sky' : 'exterior';
}
export const isInside = (key) => key === 'cab' || key.startsWith('interior');

/** Single things (audio/objectSounds.js) that belong to people and platforms, not to nature or the road. */
export const PEOPLE_SOUNDS = new Set(['step', 'broom', 'clink', 'tap', 'drip', 'door', 'stall', 'fan', 'cooler']);
