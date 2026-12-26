/** Seconds after the switch, and how bright the tubes burn then: two short tries, then they warm up. */
const START: readonly (readonly [at: number, level: number])[] = [
  [0, 0],
  [0.05, 0.55],
  [0.12, 0.08],
  [0.27, 0.08],
  [0.32, 0.72],
  [0.4, 0.2],
  [0.5, 0.26],
  [1.25, 1],
];
/** Somebody who asked for less motion sees one short rise. */
const SOFT_START = 0.35;
/** How fast the tubes go dark, 1/s. */
const COOLS = 4.5;

const smooth = (t: number): number => t * t * (3 - 2 * t);

function warmth(since: number, calm: boolean): number {
  if (calm) return smooth(Math.min(1, since / SOFT_START));
  const next = START.findIndex(([at]) => at > since);
  if (next < 0) return 1;
  const [from, low] = START[next - 1];
  const [to, high] = START[next];
  return low + (high - low) * smooth((since - from) / (to - from));
}

/** The light of the ON AIR sign, 0 dark to 1. */
export class SignGlow {
  level = 0;
  private since = 0;
  private left = 0;

  step(dt: number, on: boolean, calm: boolean): number {
    this.since = on ? this.since + dt : 0;
    // What still glows from the last time covers the first flickers.
    this.left = on ? this.left * Math.exp(-COOLS * dt) : this.level * Math.exp(-COOLS * dt);
    if (this.left < 0.003) this.left = 0;
    this.level = on ? Math.max(this.left, warmth(this.since, calm)) : this.left;
    return this.level;
  }
}
