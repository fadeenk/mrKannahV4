import type { Drone } from "../sim/drone.ts";
import { Dial, filter, gain, loop } from "./kit";
import type { Noise } from "./noise";

/** Note of the blades at rest in the air and at full power, Hz. */
const HOVER_HZ = 292;
const FULL_HZ = 452;
/** What the push over the balcony's rail adds to the note at its strongest. */
const PUSHED = 0.16;
/** Share of the note that is left as the blades stop. */
const STILL_NOTE = 0.22;
/** The motors sing this far above the blades. Not a whole number, so the two never lock into one buzz. */
const WHINE = 4.97;
/** Speed at which the air rushes as loud as it does in the room, m/s. In the open it goes on, but slower and slower. */
const RUSH = 2.7;
/** The hover's `effort` (sim/drone.ts). */
const HOVER_EFFORT = 0.25;

/** Share of each overtone of a small, soft blade. The third and fifth stay low: they make a wasp. */
const BLADE = [0, 1, 0.5, 0.1, 0.15, 0.03, 0.04, 0.015];

type Rotor = { spin: Dial; right: number; back: number; own: number };

/** The four rotors: a low hum, a thin whine above it and the air they move. */
export class Rotors {
  private readonly rotors: Rotor[] = [];
  private readonly blades: Dial;
  private readonly whine: Dial;
  private readonly wash: Dial;
  private readonly washHz: Dial;
  private readonly body: Dial;
  private readonly boxy: Dial;

  constructor(ctx: BaseAudioContext, noise: Noise, to: AudioNode) {
    const out = filter(ctx, "lowpass", 4200, 0.4, to);
    // Open air takes the low end away; a tight space gives it back, with an echo from its boards.
    const low = filter(ctx, "highpass", 120, 0.5, out);
    this.body = new Dial(low.frequency, 0.25, true);
    const echo = new DelayNode(ctx, { delayTime: 0.0046, maxDelayTime: 0.02 });
    const boxy = gain(ctx, 0, echo);
    echo.connect(low);
    this.boxy = new Dial(boxy.gain, 0.2);

    const blades = gain(ctx, 0, low);
    blades.connect(boxy);
    const whine = gain(ctx, 0, low);
    const washLevel = gain(ctx, 0, low);
    washLevel.connect(boxy);
    const chopped = gain(ctx, 1, washLevel);
    const washBand = filter(ctx, "bandpass", 1300, 0.5, chopped);
    loop(ctx, noise.pink, washBand);
    this.blades = new Dial(blades.gain, 0.1);
    this.whine = new Dial(whine.gain, 0.12);
    this.wash = new Dial(washLevel.gain, 0.1);
    this.washHz = new Dial(washBand.frequency, 0.1, true);

    // No motor holds its speed: slow noise bends each of them by a few cents, two up while two go down.
    const wander = filter(ctx, "lowpass", 7, 0.5);
    loop(ctx, noise.brown, wander, 1.7);
    const up = gain(ctx, 110);
    const down = gain(ctx, -90);
    wander.connect(up);
    wander.connect(down);

    const wave = new PeriodicWave(ctx, { real: BLADE.map(() => 0), imag: BLADE });
    const spots = [
      { right: -1, back: -1, own: 0.991 },
      { right: 1, back: -1, own: 1.0065 },
      { right: -1, back: 1, own: 1.013 },
      { right: 1, back: 1, own: 0.997 },
    ];
    spots.forEach(({ right, back, own }, i) => {
      const side = new StereoPannerNode(ctx, { pan: right * 0.35 });
      side.connect(blades);
      const blade = new OscillatorNode(ctx, { type: "custom", periodicWave: wave, frequency: HOVER_HZ * own });
      blade.connect(gain(ctx, 0.25, side));
      blade.connect(gain(ctx, 0.35, chopped.gain));
      blade.detune.automationRate = "k-rate";
      (i % 2 ? up : down).connect(blade.detune);
      blade.start();
      this.rotors.push({ spin: new Dial(blade.frequency, 0.09), right, back, own });
      if (back < 0) return;
      const sing = new OscillatorNode(ctx, { frequency: HOVER_HZ * WHINE * own });
      const far = new StereoPannerNode(ctx, { pan: right * 0.5 });
      sing.connect(gain(ctx, 0.5, far));
      far.connect(whine);
      sing.detune.automationRate = "k-rate";
      (i % 2 ? down : up).connect(sing.detune);
      sing.start();
      this.rotors.push({ spin: new Dial(sing.frequency, 0.09), right, back, own: own * WHINE });
    });
  }

  /** `closed` and `open` are 0 to 1: how tight the space is, and how far outdoors. */
  update(drone: Drone, speed: number, closed: number, open: number, now: number): void {
    const work = Math.min(1, Math.max(0, (drone.effort - HOVER_EFFORT) / (1 - HOVER_EFFORT)));
    // On the landing pad the rotors run down: the note sinks with them, and slow blades push little air.
    const turning = drone.rotors;
    const hz = (HOVER_HZ + (FULL_HZ - HOVER_HZ) * work) * (STILL_NOTE + (1 - STILL_NOTE) * turning) * (1 + PUSHED * drone.push);
    // To lean forward, the rear rotors turn faster; to lean right, the left ones do.
    for (const { spin, right, back, own } of this.rotors)
      spin.set(hz * own * (1 + 0.09 * back * drone.leanForward - 0.09 * right * drone.leanRight), now);
    const room = (1 + 0.55 * closed) * (1 - 0.5 * open);
    const rush = speed < RUSH ? speed / RUSH : 1 + 0.4 * Math.log2(speed / RUSH);
    const pushed = turning * turning;
    this.blades.set((0.017 + 0.02 * work) * room * turning, now);
    this.whine.set((0.0034 + 0.004 * work) * (1 - 0.35 * open) * turning, now);
    this.wash.set((0.045 + 0.08 * work + 0.052 * rush) * room * pushed, now);
    this.washHz.set(1250 + 750 * work + 300 * open + 260 * Math.max(0, rush - 1), now);
    this.body.set(120 + 230 * open, now);
    this.boxy.set(0.7 * closed, now);
  }
}
