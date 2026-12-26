import { pause } from "./kit";

/** The raw material: loops of noise, drops and ticks, written sample by sample. Each loop closes without a seam. */

const RATE = 48_000;
/** Overlap at the end of a noise loop, seconds. */
const SEAM = 0.25;
/** Level of the plain noises, so that a gain means the same for each of them. */
const NOISE_RMS = 0.2;

export type Noise = {
  white: AudioBuffer;
  /** Stereo, wide. */
  pink: AudioBuffer;
  brown: AudioBuffer;
  /** Stereo: rain meeting stone, leaves and railings. */
  drops: AudioBuffer;
  /** Slow, larger drops on the metal sill. */
  sill: AudioBuffer;
  /** Dust in the groove of a record. */
  crackle: AudioBuffer;
  /** One tick and one tock of a wall clock. */
  clock: AudioBuffer;
};

export type Random = () => number;

/** Small repeatable generator, so the sound is the same on every visit and in every check. */
export function random(seed: number): Random {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toBuffer(channels: Float32Array<ArrayBuffer>[]): AudioBuffer {
  const buffer = new AudioBuffer({ length: channels[0].length, numberOfChannels: channels.length, sampleRate: RATE });
  channels.forEach((data, i) => buffer.copyToChannel(data, i));
  return buffer;
}

/** Fills a loop from a sample generator, folds its end into its start and sets its level. */
function steady(seconds: number, next: () => number): Float32Array<ArrayBuffer> {
  const length = Math.round(seconds * RATE);
  const seam = Math.round(SEAM * RATE);
  const out = new Float32Array(length);
  // Let the filters inside the generator settle.
  for (let i = 0; i < 2000; i++) next();
  for (let i = 0; i < length; i++) out[i] = next();
  for (let i = 0; i < seam; i++) out[i] = out[i] * Math.sqrt(i / seam) + next() * Math.sqrt(1 - i / seam);
  let power = 0;
  for (const v of out) power += v * v;
  const scale = NOISE_RMS / Math.sqrt(power / length);
  for (let i = 0; i < length; i++) out[i] *= scale;
  return out;
}

function pinkFrom(rnd: Random): () => number {
  let a = 0;
  let b = 0;
  let c = 0;
  return () => {
    const w = rnd() * 2 - 1;
    a = 0.99765 * a + w * 0.099046;
    b = 0.963 * b + w * 0.2965164;
    c = 0.57 * c + w * 1.0526913;
    return a + b + c + w * 0.1848;
  };
}

function brownFrom(rnd: Random): () => number {
  let v = 0;
  return () => (v = v * 0.997 + (rnd() * 2 - 1) * 0.05);
}

type Drops = {
  seconds: number;
  perSecond: number;
  /** Pitch range, Hz, and how long a drop rings, seconds. */
  hz: [number, number];
  ring: [number, number];
  /** Higher makes most drops quiet and a few loud. */
  contrast: number;
  seed: number;
};

/** Many small drops, each a short ringing note at a random moment, written around the end of the loop. */
function scatter(channels: 1 | 2, { seconds, perSecond, hz, ring, contrast, seed }: Drops): AudioBuffer {
  const rnd = random(seed);
  const length = Math.round(seconds * RATE);
  const out = Array.from({ length: channels }, () => new Float32Array(length));
  const between = ([low, high]: [number, number]): number => low * (high / low) ** rnd();
  for (let n = Math.round(seconds * perSecond); n > 0; n--) {
    const start = Math.floor(rnd() * length);
    const level = 0.06 + 0.94 * rnd() ** contrast;
    const pan = rnd();
    const step = (between(hz) * 2 * Math.PI) / RATE;
    const fall = Math.exp(-1 / (between(ring) * RATE));
    let envelope = level;
    for (let i = 0; envelope > level * 0.004; i++) {
      const v = Math.sin(i * step) * envelope;
      const at = (start + i) % length;
      out[0][at] += channels === 2 ? v * Math.sqrt(1 - pan) : v;
      if (channels === 2) out[1][at] += v * Math.sqrt(pan);
      envelope *= fall;
    }
  }
  let peak = 0;
  for (const data of out) for (const v of data) peak = Math.max(peak, Math.abs(v));
  for (const data of out) for (let i = 0; i < length; i++) data[i] *= 0.9 / peak;
  return toBuffer(out);
}

/** Five beats a second, as in a clock whose second hand glides. */
function clockwork(): AudioBuffer {
  const out = new Float32Array(Math.round(0.4 * RATE));
  const rnd = random(31);
  const beat = (at: number, level: number, hz: number): void => {
    const start = Math.round(at * RATE);
    for (let i = 0; i < 1400; i++) {
      const t = i / RATE;
      const click = (rnd() * 2 - 1) * Math.exp(-t / 0.0007) * 0.5;
      out[start + i] += level * (click + Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / 0.003));
    }
  };
  beat(0.01, 0.7, 2350);
  beat(0.21, 0.5, 1980);
  return toBuffer([out]);
}

/** Makes one piece at a time, so that no frame waits for all of them. */
export async function makeNoise(): Promise<Noise> {
  const rnd = random(20);
  const white = toBuffer([steady(3.1, () => rnd() * 2 - 1)]);
  await pause();
  const left = steady(5.3, pinkFrom(random(21)));
  await pause();
  const pink = toBuffer([left, steady(5.3, pinkFrom(random(22)))]);
  await pause();
  const brown = toBuffer([steady(4.7, brownFrom(random(23)))]);
  await pause();
  const drops = scatter(2, { seconds: 7.9, perSecond: 190, hz: [900, 5200], ring: [0.0006, 0.0022], contrast: 3.6, seed: 24 });
  await pause();
  const sill = scatter(1, { seconds: 11.3, perSecond: 3.4, hz: [520, 1500], ring: [0.004, 0.016], contrast: 2, seed: 25 });
  const crackle = scatter(2, { seconds: 6.1, perSecond: 13, hz: [1200, 6500], ring: [0.0002, 0.0007], contrast: 6, seed: 26 });
  return { white, pink, brown, drops, sill, crackle, clock: clockwork() };
}
