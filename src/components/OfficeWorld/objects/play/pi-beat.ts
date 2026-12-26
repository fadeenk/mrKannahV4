/**
 * The green light of a Raspberry Pi follows its card. This board is a home server, so the card always has something
 * to do: short bursts of work, and a breath between them. It is the same whether its panel is open or closed.
 */

/**
 * Moments in a second: each one is long enough to be seen as a blink. The light changes only between two of them, so
 * a flash takes two, and no second holds more than three: with more a light can harm somebody.
 */
const RATE = 5.6;
/** Moments in one round of work and rest, and how many of them are the rest. */
const ROUND = 13;
const REST = 2;
/** The visitor uses the board: for this many seconds the card is busy without a break. */
export const LOADING = 1.6;

/** The same for every visitor, 0 to 1. */
function noise(n: number): number {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
}

function works(moment: number, busy: boolean): boolean {
  if (busy) return moment % 2 === 0;
  const inRound = moment % ROUND;
  if (inRound >= ROUND - REST) return false;
  // Never two dark moments in a row while it works, so the light does not seem to have stopped.
  return inRound % 2 === 0 || noise(moment) > 0.55;
}

/** The green light of the board. */
export class CardLight {
  on = false;
  private time = 0;
  private used = Infinity;
  private moment = -1;

  use(): void {
    this.used = 0;
  }

  /** Whether the light is on after another `dt` seconds. */
  step(dt: number): boolean {
    this.time += dt;
    this.used += dt;
    const moment = Math.floor(this.time * RATE);
    if (moment !== this.moment) {
      this.moment = moment;
      this.on = works(moment, this.used < LOADING);
    }
    return this.on;
  }
}
