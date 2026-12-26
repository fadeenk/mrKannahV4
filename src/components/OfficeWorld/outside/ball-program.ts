import { Color, MathUtils } from "three";
import type { Weather } from "./weather";

/** What the great ball shows at a moment, as plain numbers: ball-pictures.ts draws it, and other light in the city follows its mean colour. */

/** The order in which ball-pictures.ts draws them. */
export const PICTURES = ["rings", "moonrise", "dunes", "planet", "water", "line", "globe"] as const;
export type Picture = (typeof PICTURES)[number];

/** Seconds that a picture stays, and how long the change to the next one takes. */
export const PERIOD = 26;
export const CROSSING = 3;

/**
 * The pictures of a dry night, of a wet one and of the day, one after the other. All have equally many. A picture
 * never stands in one list beside its place in another one: it would have two ages while they change.
 */
export const NIGHTS: readonly Picture[] = ["planet", "line", "dunes", "globe", "water", "line"];
export const RAINS: readonly Picture[] = ["rings", "water", "rings", "globe", "rings", "line"];
const DAYS: readonly Picture[] = ["dunes", "planet", "water", "dunes", "planet", "water"];

/** The moon rises over the ball while the streets begin to dry: from wet 1 down to this. */
const MOON_SET = 0.74;
/** A picture that stands still shows itself at this age, in seconds: far enough for a full picture. */
const STILL = 19;

/** `share`: how much of the picture shows, 0 to 1. `age`: seconds since it began, or for the moonrise 0 to 1. */
export type Showing = Record<Picture, { share: number; age: number }>;

export type BallSky = { rain: number; wet: number; night: number; calm?: boolean };

const blank = (): Showing => Object.fromEntries(PICTURES.map((p) => [p, { share: 0, age: 0 }])) as Showing;

/** The pictures at a moment of the weather's clock. The same clock and sky always give the same answer. */
export function showing(clock: number, { rain, wet, night, calm = false }: BallSky, out = blank()): Showing {
  for (const p of PICTURES) out[p].share = 0;
  const slot = Math.floor(clock / PERIOD);
  const age = clock - slot * PERIOD;
  const fresh = calm ? 1 : MathUtils.smoothstep(age, 0, CROSSING);
  const raining = MathUtils.smoothstep(rain, 0.35, 0.65);
  const clearing = MathUtils.smoothstep(wet, MOON_SET - 0.01, MOON_SET + 0.01) * (1 - raining) * night;
  const put = (picture: Picture, share: number, seconds: number): void => {
    if (share <= 0) return;
    out[picture].share += share;
    out[picture].age = calm ? STILL : seconds;
  };
  const play = (list: readonly Picture[], share: number): void => {
    const at = (k: number): Picture => list[MathUtils.euclideanModulo(k, list.length)];
    put(at(slot), share * fresh, age);
    if (slot > 0) put(at(slot - 1), share * (1 - fresh), age + PERIOD);
    else put(at(slot), share * (1 - fresh), age);
  };
  play(RAINS, raining * night);
  play(NIGHTS, (1 - raining) * night - clearing);
  play(DAYS, 1 - night);
  out.moonrise.share = clearing;
  out.moonrise.age = MathUtils.clamp((1 - wet) / (1 - MOON_SET), 0, 1);
  return out;
}

/**
 * Mean light of each picture over the face of the ball, at five even steps of its life. Measured from the drawn
 * pictures by design/office/next/ball-mean.mjs: run it again after a change in ball-pictures.ts.
 */
const MEANS: Record<Picture, readonly (readonly [number, number, number])[]> = {
  rings: [[0.038, 0.068, 0.148], [0.039, 0.065, 0.141], [0.053, 0.09, 0.205], [0.062, 0.091, 0.218], [0.033, 0.06, 0.136]],
  moonrise: [[0.042, 0.023, 0.047], [0.117, 0.089, 0.083], [0.13, 0.1, 0.087], [0.107, 0.078, 0.076], [0.094, 0.067, 0.071]],
  dunes: [[0.231, 0.084, 0.08], [0.242, 0.088, 0.08], [0.273, 0.1, 0.08], [0.309, 0.114, 0.079], [0.33, 0.123, 0.079]],
  planet: [[0.217, 0.118, 0.082], [0.222, 0.121, 0.082], [0.216, 0.116, 0.081], [0.211, 0.115, 0.082], [0.213, 0.118, 0.083]],
  water: [[0.046, 0.114, 0.154], [0.056, 0.217, 0.249], [0.047, 0.252, 0.309], [0.028, 0.149, 0.255], [0.024, 0.125, 0.24]],
  line: [[0.164, 0.075, 0.123], [0.105, 0.052, 0.093], [0.054, 0.047, 0.059], [0.054, 0.05, 0.068], [0.071, 0.066, 0.083]],
  globe: [[0.118, 0.073, 0.178], [0.095, 0.081, 0.189], [0.117, 0.069, 0.179], [0.157, 0.046, 0.16], [0.155, 0.047, 0.161]],
};

const scratch = blank();

/**
 * The mean colour of the light that the ball sends toward the balcony now, linear, for the light it throws on other
 * things. `night` is levels.night: by day the ball shows other pictures.
 */
export function ballLight(clock: number, weather: Weather, night = 1): Color {
  const now = showing(clock, { rain: weather.rain.value, wet: weather.wet.value, night, calm: weather.calm }, scratch);
  const sum = [0, 0, 0];
  for (const picture of PICTURES) {
    const { share, age } = now[picture];
    if (share <= 0) continue;
    const means = MEANS[picture];
    const at = MathUtils.clamp(picture === "moonrise" ? age : age / PERIOD, 0, 1) * (means.length - 1);
    const i = Math.min(means.length - 2, Math.floor(at));
    for (let k = 0; k < 3; k++) sum[k] += share * MathUtils.lerp(means[i][k], means[i + 1][k], at - i);
  }
  return new Color(sum[0], sum[1], sum[2]);
}
