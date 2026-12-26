const RATE = 5.6;
const ROUND = 13;
const REST = 2;
export const LOADING = 1.6;

function noise(n: number): number {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
}

function works(moment: number, busy: boolean): boolean {
  if (busy) return moment % 2 === 0;
  const inRound = moment % ROUND;
  if (inRound >= ROUND - REST) return false;
  return inRound % 2 === 0 || noise(moment) > 0.55;
}

export class CardLight {
  on = false;
  private time = 0;
  private used = Infinity;
  private moment = -1;

  use(): void {
    this.used = 0;
  }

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
