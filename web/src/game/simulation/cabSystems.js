// The switches of the cab and what hangs on them (pure; +test): pantograph, main circuit breaker (VCB), compressor and main
// reservoir, hotel load, independent loco brake (SA9), spring parking brake, constant-speed button, reduced-power switch, wipers,
// lamps. A run starts with the loco ready to go, so a player who never touches them notices nothing.
// Times and figures marked * are game assumptions.
export const CAB = {
  PAN_S: 7, // * the pantograph's way up or down
  CUT_IN: 8, // kg/cm²: the compressor governor works between 8 and 10 on Indian locos
  CUT_OUT: 9.8,
  MR_MIN: 6.4, // kg/cm²: too little air for traction
  SA9_DECEL: 0.75, // * m/s² on the loco's own weight, fully applied
  PARK_DECEL: 0.5, // * m/s² on the loco's own weight
  HALF_POWER: 0.5, // * the reduced tractive effort switch
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createCab() {
  return {
    pan: true, panPos: 1, breaker: true, compressor: true, pumping: false, mr: 9.4, hotel: true, halfPower: false, parking: false, loco: 0, locoBc: 0,
    cruise: null, wiper: 'auto', marker: false, flasher: false, panelLight: false, event: null,
  };
}

/** Is the line voltage reaching the loco? */
export const hasLine = (cab) => cab.panPos >= 1;
/** Why the motors have no power, or null. */
export function powerBlock(cab, diesel = false) {
  if (!diesel && !hasLine(cab)) return cab.pan ? 'Pantograph is still rising' : 'Pantograph is down';
  if (!diesel && !cab.breaker) return 'Main breaker is open';
  if (cab.parking) return 'Parking brake is on';
  if (cab.mr < CAB.MR_MIN) return 'Air pressure is low: run the compressor';
  return null;
}

/** Try to close the main breaker: needs the wire. → true when it now stands as asked. */
export function setBreaker(cab, on) {
  if (on && !hasLine(cab)) return false;
  cab.breaker = on;
  return true;
}

/** One physics step. input: the held driving keys. Writes the forces and cuts into `env` for stepTrain. */
export function stepCab(cab, train, input, dt, cfg, env, diesel = false) {
  cab.event = null;
  cab.panPos = clamp(cab.panPos + ((cab.pan ? 1 : -1) * dt) / CAB.PAN_S, 0, 1);
  if (!diesel && cab.breaker && !hasLine(cab)) {
    cab.breaker = false; // no voltage: the breaker drops out by itself
    cab.event = 'tripped';
  }
  const live = diesel || cab.breaker;
  // main reservoir: brakes and horn use air, the compressor makes it
  const charge = Math.max(0, train.bp - (cab.lastBp ?? train.bp));
  cab.lastBp = train.bp;
  cab.mr -= charge * 0.35 + (0.0016 + (input.horn ? 0.02 : 0)) * dt;
  if (!cab.compressor || !live) cab.pumping = false;
  else if (cab.mr <= CAB.CUT_IN) cab.pumping = true;
  else if (cab.mr >= CAB.CUT_OUT) cab.pumping = false;
  if (cab.pumping) cab.mr += 0.045 * dt;
  cab.mr = clamp(cab.mr, 0, CAB.CUT_OUT);
  // the loco's own brake
  if (input.locoBrakeUp) cab.loco = clamp(cab.loco + 0.5 * dt, 0, 1);
  if (input.locoBrakeDown) cab.loco = clamp(cab.loco - 0.5 * dt, 0, 1);
  cab.locoBc += (cab.loco - cab.locoBc) * Math.min(1, dt / 0.9);
  env.noPower = !!powerBlock(cab, diesel);
  env.locoBrake_kN = (cab.locoBc * CAB.SA9_DECEL + (cab.parking ? CAB.PARK_DECEL : 0)) * cfg.loco.massT;
  if (cab.halfPower) env.teScale = (env.teScale ?? 1) * CAB.HALF_POWER;
  // constant speed: the lever is moved for you until you touch a handle
  if (cab.cruise != null) {
    if (input.leverUp || input.leverDown || input.brakeApply || train.emergency || env.noPower || env.cutTraction || env.throttleOff || train.brakeHandle > 0.1) {
      cab.cruise = null;
      cab.event = 'cruiseOff';
    } else {
      const err = cab.cruise - train.speedMps * 3.6;
      // the steady part is learnt slowly and only near the set speed, so it cannot carry the train past it
      cab.trim = clamp((cab.trim ?? clamp(train.lever, -0.1, 0.15)) + (Math.abs(err) < 4 ? err * 0.02 * dt : 0), -0.3, 1);
      const want = clamp(err * 0.3 + cab.trim, -0.6, 1);
      train.lever += clamp(want - train.lever, -2 * cfg.leverRate * dt, 2 * cfg.leverRate * dt);
    }
  } else cab.trim = undefined;
  return env;
}
