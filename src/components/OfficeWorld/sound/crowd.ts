import { filter, gain, loop, pause } from "./kit";
import type { Mixer } from "./mixer";
import { random, type Noise, type Random } from "./noise";

/** The whole cheer, seconds: longer than the party, so that its end dies away. */
const SECONDS = 13;
/** Enough for voices and claps, and half the memory of a full one. */
const RATE = 32_000;
/** How many people are heard one by one. The others are the roar behind them. */
const VOICES = 230;
/** Groups of people that stand together: each has one place, one open mouth and one unrest in the voice. */
const GROUPS = 12;
const CLAPS = 2600;
/** Resonances of a mouth that shouts, Hz: "yeah", "oh", "aah" and "woo". */
const MOUTHS = [
  [690, 1720, 2600],
  [560, 1010, 2500],
  [880, 1380, 2750],
  [420, 1080, 2350],
] as const;
/** Time constant of the end when the party is cut short or the sound goes off. */
const FADE = 0.35;
/** About as loud as the choir of the dragon. */
const LEVEL = 0.54;

/** How loud the crowd is over the time: it jumps up at the goal, breathes, swells once more and calms down. */
function swell(level: AudioParam, most: number): void {
  level.setValueAtTime(0, 0);
  level.linearRampToValueAtTime(most * 0.2, 0.09);
  level.linearRampToValueAtTime(most, 0.5);
  for (const [at, to, seconds] of [
    [1.6, 0.68, 0.7],
    [3.4, 0.9, 0.45],
    [5, 0.55, 1.1],
    [7.4, 0.42, 0.9],
    [9.3, 0, 0.95],
  ])
    level.setTargetAtTime(most * to, at, seconds);
}

/** The moment at which somebody shouts: nearly all at the goal, and again and again in what follows. */
const shoutsAt = (rnd: Random): number => (rnd() < 0.36 ? 0.04 + 0.7 * rnd() ** 1.5 : 0.7 + 7.4 * rnd() ** 1.25);

/** One person: the voice jumps up, holds and falls, and is hoarse. */
function shout(ctx: BaseAudioContext, to: AudioNode, unrest: AudioNode, rnd: Random): void {
  const at = shoutsAt(rnd);
  const long = 0.45 + 1.5 * rnd() ** 1.4;
  const hz = rnd() < 0.62 ? 165 * 2 ** (rnd() * 0.95) : 300 * 2 ** (rnd() * 0.85);
  const level = gain(ctx, 0, to);
  const loud = 0.25 + 0.75 * rnd() ** 2;
  level.gain.setValueAtTime(0, at);
  level.gain.linearRampToValueAtTime(loud, at + 0.05 + 0.08 * rnd());
  level.gain.setTargetAtTime(0, at + long * 0.6, long * 0.14);
  const voice = new OscillatorNode(ctx, { type: "sawtooth", frequency: hz * 0.78 });
  voice.frequency.setValueAtTime(hz * 0.78, at);
  voice.frequency.setTargetAtTime(hz, at, 0.06 + 0.08 * rnd());
  voice.frequency.setTargetAtTime(hz * (0.5 + 0.3 * rnd()), at + long * (0.25 + 0.25 * rnd()), long * 0.45);
  unrest.connect(voice.detune);
  voice.connect(level);
  voice.start(at);
  voice.stop(at + long * 1.7);
}

/** A whistle on two fingers, far off. */
function whistle(ctx: BaseAudioContext, to: AudioNode, at: number, hz: number, twice: boolean): void {
  const level = gain(ctx, 0, to);
  const osc = new OscillatorNode(ctx, { type: "sine", frequency: hz * 0.7 });
  for (const [i, from] of (twice ? [at, at + 0.34] : [at]).entries()) {
    const long = twice && i === 0 ? 0.16 : 0.42;
    osc.frequency.setValueAtTime(hz * 0.72, from).exponentialRampToValueAtTime(hz, from + long * 0.45);
    osc.frequency.exponentialRampToValueAtTime(hz * 0.8, from + long);
    level.gain.setValueAtTime(0, from).linearRampToValueAtTime(1, from + 0.03);
    level.gain.setTargetAtTime(0, from + long * 0.8, 0.03);
  }
  osc.connect(level);
  osc.start(at);
  osc.stop(at + 1.1);
}

/** Hands: hundreds of claps that nobody counts together, written sample by sample. */
async function applause(rnd: Random): Promise<AudioBuffer> {
  const buffer = new AudioBuffer({ length: SECONDS * RATE, numberOfChannels: 2, sampleRate: RATE });
  const sides = [0, 1].map((side) => buffer.getChannelData(side));
  for (let n = 0; n < CLAPS; n++) {
    if (n % 100 === 99) await pause();
    const from = Math.floor((0.5 + 10.2 * rnd() ** 0.9) * RATE);
    const loud = 0.12 + 0.3 * rnd() ** 4;
    const side = rnd();
    // Two hollow hands ring for a moment between 800 and 2800 Hz.
    const turn = (Math.PI * 2 * 800 * 3.5 ** rnd()) / RATE;
    const fall = Math.exp(-1 / ((0.0007 + 0.0012 * rnd()) * RATE));
    const twice = 2 * fall * Math.cos(turn);
    let [a, b] = [0, 0];
    for (let i = 0; i < 400 && from + i < buffer.length; i++) {
      const hit = i < 40 ? (rnd() * 2 - 1) * (1 - i / 40) : 0;
      const v = hit + twice * a - fall * fall * b;
      [a, b] = [v, a];
      sides[0][from + i] += v * loud * Math.sqrt(1 - side);
      sides[1][from + i] += v * loud * Math.sqrt(side);
    }
  }
  return buffer;
}

/** The space of the stadium: a late, dark answer from its far side. */
async function stands(rnd: Random): Promise<AudioBuffer> {
  const length = Math.round(1.5 * RATE);
  const buffer = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: RATE });
  for (const side of [0, 1]) {
    const data = buffer.getChannelData(side);
    let v = 0;
    for (let i = 0; i < length; i++) {
      if (i % 12_000 === 0) await pause();
      const t = i / RATE;
      v += (rnd() * 2 - 1 - v) * (0.12 + 0.5 * Math.exp(-t / 0.2));
      data[i] = v * Math.min(1, t / 0.03) * Math.exp(-t / 0.33) * Math.min(1, (length - i) / 600);
    }
  }
  return buffer;
}

/**
 * A full stadium at a goal, made once: a roar, voices over it, hands and some whistles. It is drawn off the main
 * thread, in pieces that no frame waits for.
 */
export async function makeCrowd(noise: Noise): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext({ numberOfChannels: 2, length: SECONDS * RATE, sampleRate: RATE });
  const rnd = random(1905);
  const out = gain(ctx, 1, ctx.destination);
  const space = await stands(rnd);
  await pause();
  const far = new ConvolverNode(ctx, { buffer: space });
  far.connect(gain(ctx, 0.75, out));
  const all = gain(ctx, 1, out);
  // Nobody keeps the same strength for long.
  loop(ctx, noise.brown, filter(ctx, "lowpass", 2.5, 0.5, gain(ctx, 2.2, all.gain)), 1.3);
  all.connect(far);
  await pause();

  // The roar: thousands of throats at once, too many to tell apart.
  const roar = gain(ctx, 0, all);
  swell(roar.gain, 1);
  for (const [hz, q, share] of [
    [430, 0.8, 0.75],
    [850, 0.9, 1],
    [1600, 0.9, 0.85],
    [3100, 0.7, 0.55],
  ]) {
    const band = filter(ctx, "bandpass", hz, q, gain(ctx, share, roar));
    // It boils: each band goes up and down on its own.
    const boil = filter(ctx, "lowpass", 3.2, 0.5, gain(ctx, 900, band.detune));
    loop(ctx, noise.brown, boil, hz / 97);
    loop(ctx, noise.pink, band, hz / 131);
  }
  await pause();

  const voices = gain(ctx, 0, all);
  swell(voices.gain, 0.24);
  const groups = Array.from({ length: GROUPS }, (_, i) => {
    const side = new StereoPannerNode(ctx, { pan: (i / (GROUPS - 1)) * 1.7 - 0.85 });
    side.connect(voices);
    // Who stands farther away sounds duller.
    const air = filter(ctx, "lowpass", 2600 + 4200 * rnd(), 0.4, side);
    const throat = gain(ctx, 1);
    for (const [k, hz] of MOUTHS[i % MOUTHS.length].entries())
      throat.connect(filter(ctx, "bandpass", hz * (0.92 + 0.16 * rnd()), 3.2, gain(ctx, [0.7, 1.7, 1.5][k], air)));
    const unrest = gain(ctx, 6000);
    loop(ctx, noise.white, filter(ctx, "lowpass", 70, 0.5, unrest), i * 0.23);
    return { throat, unrest };
  });
  for (let i = 0; i < VOICES; i++) {
    const { throat, unrest } = groups[i % GROUPS];
    shout(ctx, throat, unrest, rnd);
    if (i % 20 === 19) await pause();
  }

  const hands = gain(ctx, 0, all);
  swell(hands.gain, 0.085);
  loop(ctx, await applause(rnd), hands);
  await pause();
  const whistles = gain(ctx, 0.07, all);
  for (const [at, hz, twice, pan] of [
    [0.75, 2350, false, -0.6],
    [1.5, 2900, true, 0.5],
    [2.7, 2050, false, 0.2],
    [3.9, 2600, true, -0.3],
    [5.6, 2250, false, 0.7],
    [7.1, 2750, false, -0.7],
  ] as const) {
    const side = new StereoPannerNode(ctx, { pan });
    side.connect(whistles);
    whistle(ctx, side, at, hz, twice);
  }

  return ctx.startRendering();
}

/** Plays the cheer from its second `from` on. Returns the function that fades it out. */
export function playCrowd({ ctx, dry }: Mixer, crowd: AudioBuffer, at: number, from: number): () => void {
  const out = gain(ctx, 0, dry);
  out.gain.setValueAtTime(0, at);
  out.gain.setTargetAtTime(LEVEL, at, from < 0.1 ? 0.002 : 0.12);
  const source = new AudioBufferSourceNode(ctx, { buffer: crowd });
  source.connect(out);
  source.start(at, Math.max(0, from));
  return () => {
    const now = ctx.currentTime;
    out.gain.setTargetAtTime(0, now, FADE);
    source.stop(now + FADE * 8);
  };
}
