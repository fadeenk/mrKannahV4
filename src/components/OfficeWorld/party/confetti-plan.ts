import { MathUtils } from "three";
import { ROOM } from "../../../data/office-world.ts";
import { random } from "../outside/random.ts";
import { GOAL } from "../sim/goal.ts";
import { HULL, TROPHY } from "./trophy-place.ts";

export const TOP = 2.64;
export const SETTLED = 8.6;
export const FLOATS = 0.3;
export const SHOT = 0.17;
const SPEED = [0.55, 0.95] as const;
const LEAVE = 3.1;
const SHOT_SHARE = 0.36;
const CANNONS = [GOAL.x - GOAL.width / 2 - 0.08, GOAL.x + GOAL.width / 2 + 0.08] as const;
const CANNON = { y: 0.5, z: -0.2 } as const;
const EDGE = 0.05;
const TRIES = 12;

export type Under = (x: number, z: number) => number | null;

export function heightAt(t: number, from: number, top: number, speed: number): number {
  return from + (top - from) * (1 - Math.exp(-t / SHOT)) - speed * (t - FLOATS * (1 - Math.exp(-t / FLOATS)));
}

function secondsTo(y: number, from: number, top: number, speed: number): number {
  let [early, late] = [SHOT * 2, 12];
  for (let i = 0; i < 40; i++) {
    const t = (early + late) / 2;
    if (heightAt(t, from, top, speed) > y) early = t;
    else late = t;
  }
  return late;
}

export class ConfettiPlan {
  readonly lands: Float32Array;
  readonly falls: Float32Array;
  readonly starts: Float32Array;
  readonly count: number;
  private readonly rnd = random(515);
  private placed = 0;

  constructor(count: number) {
    this.count = count;
    [this.lands, this.falls, this.starts] = [0, 1, 2].map(() => new Float32Array(count * 4)) as [Float32Array, Float32Array, Float32Array];
    for (let i = 0; i < count; i++) this.lay(i, () => 0);
  }

  place(under: Under, ms: number): boolean {
    const from = performance.now();
    while (this.placed < this.count) {
      this.lay(this.placed++, under);
      if (this.placed % 8 === 0 && performance.now() - from > ms) return false;
    }
    return true;
  }

  private lay(i: number, under: Under): void {
    const { rnd } = this;
    const [x0, x1] = [ROOM.min[0] + EDGE, ROOM.max[0] - EDGE];
    const [z0, z1] = [ROOM.min[2] + EDGE, ROOM.max[2] - EDGE];
    let [x, y, z] = [0, null as number | null, 0];
    for (let n = 0; y === null; n++) {
      [x, z] = [MathUtils.lerp(x0, x1, rnd()), MathUtils.lerp(z0, z1, rnd())];
      if (Math.hypot(x - TROPHY.x, z - TROPHY.z) < HULL[0][0] + 0.03) continue;
      y = n < TRIES ? under(x, z) : 0;
    }
    const shot = rnd() < SHOT_SHARE;
    const speed = MathUtils.lerp(...SPEED, rnd());
    const top = shot ? MathUtils.lerp(Math.min(y + 1.1, TOP - 0.1), TOP, rnd()) : TOP;
    const from = shot ? CANNON.y : TOP;
    const seconds = secondsTo(y, from, top, speed);
    const delay = shot ? rnd() ** 2 * 0.5 : Math.min(LEAVE * rnd() ** 1.4, SETTLED - 0.1 - seconds);
    this.lands.set([x, y, z, delay], i * 4);
    this.falls.set([seconds, speed, (rnd() < 0.5 ? -1 : 1) * MathUtils.lerp(4, 11, rnd()), rnd() * Math.PI * 2], i * 4);
    this.starts.set(shot ? [CANNONS[rnd() < 0.5 ? 0 : 1], from, CANNON.z, top] : [x, from, z, top], i * 4);
  }
}
