// Plays soundField.js: every thing has its own voice, placed round the listener's head.
//   headphones  HRTF: left/right, front/back, above (also right over the video stream, which carries two channels)
//   surround    each voice straight to the two nearest of the 5.1 speakers, when the sound device has six channels
//   speakers    plain left/right
// Each voice: source → low-pass (air) → gain (distance) → place → bus. The bus is muffled in the cab and coach like the other
// outside sounds, and sends into the echo of a station roof. At most LOOPS + HITS voices at once.
import { airCutoff, distanceGain, dopplerRate, makeEcho, pickLoudest, soundField, speakerGains } from './soundField.js';
import { makeObjectSound } from './objectSounds.js';
import { PEOPLE_SOUNDS } from './viewSound.js';

const LOOPS = 14;
const HITS = 10;
const LEVEL = { step: 0.34, broom: 0.5, clink: 0.3, tap: 0.4, drip: 0.3, door: 0.8, stall: 0.5, fan: 0.42, cooler: 0.4, petrol: 0.3, diesel: 0.55, auto: 0.45, tyres: 0.5, cycle: 0.3, cart: 0.5, water: 1.5 };
const REF = { water: 16, diesel: 5, auto: 4, door: 5 }; // m within which it is at full level
const FAR = { water: 420, step: 28, broom: 30, clink: 30, tap: 35, drip: 16, fan: 24, stall: 30, cooler: 22, cycle: 30, door: 90 };
const _p = [0, 0, 0];

export class SpatialMixer {
  constructor(ctx, master) {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    this.muffle = ctx.createBiquadFilter();
    this.muffle.type = 'lowpass';
    this.bus.gain.value = 0;
    this.bus.connect(this.muffle).connect(master);
    // echo under a station roof: concrete floor, metal sheet 6 m up, the train's side, the building
    const [l, r] = makeEcho(ctx.sampleRate, 1.1, [[0.011, 0.5], [0.023, 0.42], [0.031, 0.3], [0.047, 0.26], [0.068, 0.2], [0.093, 0.14]]);
    const ir = ctx.createBuffer(2, l.length, ctx.sampleRate);
    ir.copyToChannel(l, 0);
    ir.copyToChannel(r, 1);
    this.echoIn = ctx.createGain();
    this.echoIn.gain.value = 0;
    this.echo = ctx.createConvolver();
    this.echo.buffer = ir;
    this.echo.connect(master);
    this.echoOn = false;
    this.bus.connect(this.echoIn);
    this.buffers = {};
    this.voices = new Map();
    this.hits = [];
    this.nextHit = 0;
    this.volume = 1;
    this.last = 0;
    this.setOutput('auto');
  }

  /** 'auto' (surround with six or more channels, else headphones) | 'headphones' | 'surround' | 'speakers' */
  setOutput(want) {
    if (want === this.want) return;
    this.want = want;
    const six = this.ctx.destination.maxChannelCount >= 6;
    const mode = want === 'auto' ? (six ? 'surround' : 'headphones') : want === 'surround' && !six ? 'headphones' : want;
    if (mode === this.mode) return;
    this.mode = mode;
    for (const v of this.voices.values()) this.stop(v);
    this.voices.clear();
    for (const h of this.hits) h.out.disconnect();
    this.hits = [];
    if (mode === 'surround') {
      this.ctx.destination.channelCount = 6;
      this.six ??= this.makeSix();
    }
  }

  makeSix() {
    const ctx = this.ctx;
    const merger = ctx.createChannelMerger(6);
    const ins = Array.from({ length: 6 }, (_, i) => {
      const g = ctx.createGain();
      const f = ctx.createBiquadFilter(); // the cab's muffling, one per speaker
      f.type = 'lowpass';
      g.connect(f).connect(merger, 0, i);
      return { g, f };
    });
    const clip = ctx.createWaveShaper(); // the limiter of the main mix has two channels only
    clip.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i - 512) / 512) * 1.5) / Math.tanh(1.5));
    const out = ctx.createGain();
    out.channelCount = 6;
    out.channelCountMode = 'explicit';
    merger.connect(out).connect(clip).connect(ctx.destination);
    return { ins, out };
  }

  place() {
    const ctx = this.ctx;
    const air = ctx.createBiquadFilter();
    air.type = 'lowpass';
    const gain = ctx.createGain();
    gain.gain.value = 0;
    air.connect(gain);
    const v = { air, gain, out: gain };
    if (this.mode === 'surround') {
      v.sends = this.six.ins.map(({ g }) => {
        const s = ctx.createGain();
        s.gain.value = 0;
        gain.connect(s).connect(g);
        return s;
      });
      gain.connect(this.echoIn);
    } else {
      const p = ctx.createPanner();
      p.panningModel = this.mode === 'headphones' ? 'HRTF' : 'equalpower';
      p.rolloffFactor = 0; // distance is worked out here
      gain.connect(p).connect(this.bus);
      v.pan = p;
    }
    return v;
  }

  /** Put a voice at _p (camera frame: right, up, back). */
  aim(v, now, tau) {
    const set = (p, x) => (tau ? p.setTargetAtTime(x, now, tau) : p.setValueAtTime(x, now));
    if (v.pan) {
      const n = Math.hypot(..._p) || 1; // only the direction matters
      if (v.pan.positionX) [v.pan.positionX, v.pan.positionY, v.pan.positionZ].forEach((p, i) => set(p, _p[i] / n));
      else v.pan.setPosition(_p[0] / n, _p[1] / n, _p[2] / n);
      return;
    }
    const g = speakerGains((Math.atan2(_p[0], -_p[2]) * 180) / Math.PI, (this._g ??= new Float32Array(6)));
    v.sends.forEach((s, i) => set(s.gain, g[i]));
  }

  buffer(kind) {
    if (this.buffers[kind]) return this.buffers[kind];
    if (this.made === this.frame) return null; // one new sound a frame: no hitch
    this.made = this.frame;
    const data = makeObjectSound(kind, this.ctx.sampleRate);
    const b = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate);
    b.copyToChannel(data, 0);
    return (this.buffers[kind] = b);
  }

  stop(v, now = this.ctx.currentTime) {
    v.gain.gain.setTargetAtTime(0, now, 0.08);
    v.src.stop(now + 0.5);
    v.src.onended = () => v.out.disconnect();
  }

  /** place: { level, lowpass } of outside sounds where the listener sits, people = share of that left for steps, stalls…; tunnel 0…1. */
  update(camera, now, { level, people = 1, lowpass, tunnel }) {
    const share = (kind) => (PEOPLE_SOUNDS.has(kind) ? people : 1);
    this.frame = (this.frame ?? 0) + 1;
    soundField.on = true;
    const dt = Math.min(0.1, Math.max(0.001, now - this.last));
    this.last = now;
    const t = (p, x, k = 0.1) => p.setTargetAtTime(x, now, k);
    const open = level * (1 - tunnel);
    t(this.bus.gain, open);
    t(this.muffle.frequency, lowpass);
    const roof = soundField.roof * (1 - tunnel);
    if (roof > 0.01 !== this.echoOn) {
      this.echoOn = !this.echoOn;
      if (this.echoOn) this.echoIn.connect(this.echo);
      else this.echoIn.disconnect();
    }
    t(this.echoIn.gain, roof * 0.3 * (this.mode === 'surround' ? open : 1), 0.25);
    if (this.six) {
      for (const { g, f } of this.six.ins) {
        t(g.gain, open);
        t(f.frequency, lowpass);
      }
      t(this.six.out.gain, this.volume, 0.05);
    }
    if (!camera) return soundField.clear();
    const e = camera.matrixWorld.elements;
    const local = (s) => {
      const [dx, dy, dz] = [s.x - e[12], s.y - e[13], s.z - e[14]];
      _p[0] = dx * e[0] + dy * e[1] + dz * e[2];
      _p[1] = dx * e[4] + dy * e[5] + dz * e[6];
      _p[2] = dx * e[8] + dy * e[9] + dz * e[10];
      return Math.hypot(dx, dy, dz);
    };
    for (const s of soundField.loops) {
      s.d = local(s);
      s.heard = share(s.kind) * s.level * LEVEL[s.kind] * distanceGain(s.d, REF[s.kind], FAR[s.kind]);
    }
    const live = pickLoudest(soundField.loops, LOOPS, this.voices);
    const keep = new Set();
    for (const s of live) {
      const buf = this.buffer(s.kind);
      if (!buf) continue;
      keep.add(s.key);
      let v = this.voices.get(s.key);
      const fresh = !v;
      if (fresh) {
        v = this.place();
        v.src = this.ctx.createBufferSource();
        v.src.buffer = buf;
        v.src.loop = true;
        v.src.connect(v.air);
        v.src.start(now, Math.random() * buf.duration);
        v.d = s.d;
        v.closing = 0;
        this.voices.set(s.key, v);
      }
      const closing = (v.d - s.d) / dt;
      v.closing += ((Math.abs(closing) < 90 ? closing : 0) - v.closing) * Math.min(1, dt * 6); // a camera jump is no speed
      v.d = s.d;
      local(s);
      this.aim(v, now, fresh ? 0 : 0.03);
      t(v.gain.gain, s.heard, 0.06);
      t(v.air.frequency, airCutoff(s.d), 0.1);
      t(v.src.playbackRate, s.rate * dopplerRate(v.closing), 0.08);
    }
    for (const [key, v] of this.voices) if (!keep.has(key)) {
      this.stop(v, now);
      this.voices.delete(key);
    }
    for (const s of soundField.hits) {
      const d = local(s);
      const heard = share(s.kind) * s.level * LEVEL[s.kind] * distanceGain(d, REF[s.kind], FAR[s.kind]);
      if (heard < 0.006) continue;
      const buf = this.buffer(s.kind);
      if (!buf) continue;
      const i = this.nextHit++ % HITS;
      const v = (this.hits[i] ??= this.place());
      if (v.until > now) continue; // all busy: one step less is not missed
      v.until = now + buf.duration / s.rate;
      v.gain.gain.cancelScheduledValues(now);
      v.gain.gain.setValueAtTime(heard, now);
      v.air.frequency.setValueAtTime(airCutoff(d), now);
      this.aim(v, now, 0);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = s.rate;
      src.connect(v.air);
      src.start(now);
    }
    soundField.clear();
  }

  rest() {
    soundField.on = false;
    soundField.clear();
  }
}
