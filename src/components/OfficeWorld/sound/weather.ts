import { Vector3, type Matrix4 } from "three";
import { WINDOW, WINDOW_GAP } from "@site/src/data/office-world";
import { Dial, filter, gain, loop, puff, soon } from "./kit";
import { NightLife } from "./night-life";
import { Place, type Mixer } from "./mixer";
import type { Noise } from "./noise";

const middle = (a: number, b: number): number => (a + b) / 2;
const GAP = new Vector3(
  middle(WINDOW_GAP.min[0], WINDOW_GAP.max[0]),
  middle(WINDOW_GAP.min[1], WINDOW_GAP.max[1]),
  WINDOW.z,
);
const PANE = new Vector3(middle(WINDOW.x0, WINDOW.x1), 1.95, WINDOW.z);
const SILL = new Vector3(GAP.x, WINDOW_GAP.min[1], WINDOW.z + 0.05);

/** Glass keeps what is above this, Hz. */
const GLASS_HZ = 420;

/** What the city and the sky sound like, and the three ways in: the open window, the glass, and no wall at all. */
export class Weather {
  private readonly rain: Dial;
  private readonly city: Dial;
  private readonly around: Dial;
  private readonly inward: Dial;
  private readonly gap: Place;
  private readonly pane: Place;
  private readonly sill: Place;
  private readonly sillRain: Dial;
  private readonly patter: Dial;
  private readonly life: NightLife;

  private readonly outside: GainNode;

  constructor(
    private readonly mixer: Mixer,
    private readonly noise: Noise,
  ) {
    const { ctx } = mixer;
    const outside = (this.outside = gain(ctx, 1));

    const rain = gain(ctx, 0, outside);
    const fall = filter(ctx, "highpass", 380, 0.4, gain(ctx, 0.34, rain));
    const soft = filter(ctx, "highshelf", 5200, 0.7, fall);
    soft.gain.value = -7;
    loop(ctx, noise.pink, soft, 2.1);
    loop(ctx, noise.drops, gain(ctx, 0.62, rain));
    // The same drops again, slower: water on the balcony floor below.
    loop(ctx, noise.drops, gain(ctx, 0.4, rain), 3.3, 0.43);

    // A quiet quarter below: a car now and then on wet or dry streets, and the low murmur of the row far behind it.
    const city = gain(ctx, 0, outside);
    loop(ctx, noise.brown, filter(ctx, "highpass", 62, 0.5, filter(ctx, "lowpass", 190, 0.4, gain(ctx, 0.15, city))));
    const streets = gain(ctx, 0.19, city);
    loop(ctx, noise.pink, filter(ctx, "bandpass", 430, 0.45, streets), 4);
    for (const [hz, depth] of [[0.047, 0.07], [0.071, 0.06], [0.029, 0.05]]) {
      const tide = new OscillatorNode(ctx, { frequency: hz });
      tide.connect(gain(ctx, depth, streets.gain));
      tide.start();
    }

    this.life = new NightLife(mixer, noise.pink, outside);

    const around = gain(ctx, 0, mixer.dry);
    outside.connect(around);
    const inward = gain(ctx, 1);
    outside.connect(inward);
    this.gap = new Place(mixer, { near: 0.35, fall: 1.15, room: 0.12 });
    inward.connect(this.gap.input);
    this.pane = new Place(mixer, { near: 1, fall: 0.55 });
    inward.connect(filter(ctx, "lowpass", GLASS_HZ, 0.3, gain(ctx, 0.5, this.pane.input)));
    // Drops that hit the pane itself: a dull patter.
    const patter = gain(ctx, 0, filter(ctx, "bandpass", 640, 0.9, gain(ctx, 0.9, this.pane.input)));
    loop(ctx, noise.drops, patter, 5.5, 0.31);
    this.sill = new Place(mixer, { near: 0.3, fall: 1.6, room: 0.25 });
    const sillRain = gain(ctx, 0, this.sill.input);
    loop(ctx, noise.sill, sillRain);

    this.rain = new Dial(rain.gain, 0.25);
    this.city = new Dial(city.gain, 0.4);
    this.around = new Dial(around.gain, 0.08);
    this.inward = new Dial(inward.gain, 0.08);
    this.sillRain = new Dial(sillRain.gain, 0.25);
    this.patter = new Dial(patter.gain, 0.25);
  }

  /** The answer to a flash far over the city: it comes late, rolls and is mostly low. */
  thunder(): void {
    const { ctx } = this.mixer;
    const at = soon(ctx) + 2.4 + Math.random() * 2;
    const roll = (after: number, hz: number, peak: number, attack: number, decay: number): void =>
      puff(ctx, this.outside, at + after, { noise: this.noise.brown, type: "lowpass", hz, toHz: hz * 0.45, slide: 1.2, q: 0.3, peak, attack, decay });
    roll(0, 420, 0.24, 0.35, 0.5);
    roll(0.9, 300, 0.3, 0.6, 0.8);
    roll(2.3, 220, 0.16, 0.9, 1.1);
  }

  /**
   * `rain` and `day` are 0 to 1, `open` is how far outdoors the ear is, `gap` its distance to the raised window, and
   * `low` how far it came down from the balcony to the street, 0 to 1.
   */
  update(rain: number, day: number, open: number, gap: number, low: number, view: Matrix4, now: number): void {
    this.rain.set(0.44 * rain, now);
    this.sillRain.set(0.11 * rain, now);
    this.patter.set(0.16 * rain * (1 - open), now);
    this.city.set((0.08 + 0.12 * day) * (1 + low), now);
    // The rain of a night ends the song. In daylight only the dog is up.
    this.life.update(1 - day, Math.max(0, 1 - 3 * rain), open, now);
    this.around.set(open, now);
    this.inward.set(1.1 * (1 - open), now);
    this.gap.below(1500 + 9500 * Math.exp(-gap / 0.55), now);
    this.gap.move(GAP, view, now);
    this.pane.move(PANE, view, now);
    this.sill.move(SILL, view, now);
  }
}
