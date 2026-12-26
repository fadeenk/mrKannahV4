import { Dial, filter, gain, loop, puff, soon, tone } from "./kit";
import type { Mixer } from "./mixer";
import { random } from "./noise";

/** The living sounds of a quiet quarter: crickets in the gardens, and a dog some streets away. */

/** The crickets come round after this long, seconds. Their song ends under 7 kHz, so half the usual rate holds it. */
const ROUND = 7.4;
const RATE = 24_000;
/** Each sits somewhere, sings its own note and rests in its own time: side, Hz, chirps a second, loudness. */
const CRICKETS = [
  { side: 0.18, hz: 4350, every: 0.47, loud: 0.5 },
  { side: 0.82, hz: 4720, every: 0.53, loud: 0.34 },
  { side: 0.5, hz: 4080, every: 0.61, loud: 0.22 },
  { side: 0.95, hz: 5050, every: 0.38, loud: 0.12 },
] as const;
/** One chirp is a few pulses of a wing: how many, and seconds from one to the next. */
const PULSES = 4;
const PULSE = 0.018;
/** Seconds between two times that the dog has something to say. */
const DOG_RESTS = [50, 120] as const;

/** Every chirp starts and ends inside the loop, so it closes without a seam. */
function song(): AudioBuffer {
  const rnd = random(77);
  const length = Math.round(ROUND * RATE);
  const buffer = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: RATE });
  const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const long = Math.round(PULSE * RATE);
  for (const { side, hz, every, loud } of CRICKETS)
    for (let at = rnd() * every; at < ROUND - 0.15; at += every * (0.94 + rnd() * 0.12)) {
      // Now and then one listens for a moment.
      if (rnd() < 0.12) continue;
      const strength = loud * (0.75 + rnd() * 0.25);
      for (let p = 0; p < PULSES; p++) {
        const start = Math.round((at + p * PULSE) * RATE);
        for (let i = 0; i < long; i++) {
          const swing = Math.sin((Math.PI * i) / long) ** 2 * strength * (0.6 + 0.13 * p);
          const v = Math.sin((2 * Math.PI * hz * i) / RATE) * swing;
          left[start + i] += v * Math.sqrt(1 - side);
          right[start + i] += v * Math.sqrt(side);
        }
      }
    }
  return buffer;
}

export class NightLife {
  private readonly level: Dial;
  private barks = Infinity;

  constructor(
    private readonly mixer: Mixer,
    private readonly pink: AudioBuffer,
    private readonly to: AudioNode,
  ) {
    const { ctx } = mixer;
    const crickets = gain(ctx, 0, to);
    loop(ctx, song(), filter(ctx, "highpass", 2600, 0.5, crickets));
    this.level = new Dial(crickets.gain, 1.2);
  }

  /** `night`, `dry` and `open`, which is how far outdoors the ear is, are 0 to 1. */
  update(night: number, dry: number, open: number, now: number): void {
    this.level.set(0.034 * (night * dry) ** 2, now);
    if (this.barks === Infinity) this.barks = now + 25 + Math.random() * 40;
    if (now < this.barks) return;
    this.barks = now + DOG_RESTS[0] + Math.random() * (DOG_RESTS[1] - DOG_RESTS[0]);
    if (dry > 0.7 && open > 0.6) this.bark();
  }

  /** Two or three times, far away: the walls between keep most of it, and the street answers. */
  bark(): void {
    const { ctx, hall } = this.mixer;
    const at = soon(ctx);
    const far = filter(ctx, "lowpass", 1250, 0.4, gain(ctx, 0.2, this.to));
    far.connect(gain(ctx, 0.12, hall));
    const throat = filter(ctx, "bandpass", 640, 1.1, gain(ctx, 1.6, far));
    let next = at;
    for (let i = 0, count = 2 + Math.floor(Math.random() * 2); i < count; i++) {
      const hz = 250 + Math.random() * 25;
      tone(ctx, throat, next, { type: "sawtooth", hz: hz * 1.45, toHz: hz, slide: 0.03, peak: 0.2, attack: 0.008, decay: 0.042 });
      puff(ctx, throat, next, { noise: this.pink, hz: 900, q: 0.7, peak: 0.16, attack: 0.006, decay: 0.03 });
      next += 0.34 + Math.random() * 0.22;
    }
  }
}
