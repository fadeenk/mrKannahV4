import { RAIL_EYE, standOf } from "./layout.ts";
import { random } from "./random.ts";

/**
 * The boulevard at the foot of the row, and a drive behind the lake: slow, dense traffic that never stops. It is a
 * picture, not a simulation: where a car is follows from the clock alone. Everything here has the row's half size.
 */

/** The strip of ground that the boulevard needs, from the pavement of the last street to the first halls. */
export const BOULEVARD = { z: 337.25, half: 2.65, x0: -415, x1: 415, high: 1.3 } as const;

/** The iron tower and the ball hide the ends of the drive from the lake. */
const ENDS = (["eiffel", "sphere"] as const).map((id) => {
  const { x, wide } = standOf(id);
  return x + Math.sign(x - RAIL_EYE[0]) * (id === "eiffel" ? wide / 2 - 9 : -27);
});
/** It lies between the water and the halls. The camera of the fountain show looks at it over the lake. */
export const LAKE_DRIVE = { z: 420.95, half: 2.65, x0: Math.min(...ENDS), x1: Math.max(...ENDS), high: 1.7 } as const;

export type Road = { z: number; half: number; x0: number; x1: number; high: number };
export const ROADS: readonly Road[] = [LAKE_DRIVE, BOULEVARD];

/** Where a line of sight from the rail to a landmark crosses the boulevard, and half the width that it covers there. */
export function crossing(id: string): { x: number; half: number } {
  const { x, z, wide } = standOf(id);
  const share = (BOULEVARD.z - RAIL_EYE[2]) / (z - RAIL_EYE[2]);
  return { x: RAIL_EYE[0] + (x - RAIL_EYE[0]) * share, half: (wide / 2) * share };
}

/** Two flyovers lift the lights over the roofs of the quarter, where no key landmark needs a free foot. */
export const FLYOVERS: readonly { x: number; half: number }[] = (
  [
    ["pyramid", "eiffel"],
    ["sphere", "tall-tower"],
  ] as const
).map(([a, b]) => {
  const [p, q] = [crossing(a), crossing(b)].sort((m, n) => m.x - n.x);
  const [from, to] = [p.x + p.half, q.x - q.half];
  return { x: (from + to) / 2, half: (to - from) / 2 };
});
export const RISE = 3.9;

const smooth = (t: number): number => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};
/** Share of the half length of a flyover that is its flat top. */
export const FLAT = 0.12;
/** Metres of the roadway over the street. The vertex shader in stream.ts does the same sum. */
export const highAt = (road: Road, x: number): number =>
  road.high + (road === BOULEVARD ? RISE * FLYOVERS.reduce((sum, f) => sum + smooth((1 - Math.abs(x - f.x) / f.half) / (1 - FLAT)), 0) : 0);

export type Body = "car" | "bus" | "stretched";
/** Drawn metres: length, width, height, and the height of the lower part of the body. */
export const BODIES: Record<Body, { long: number; wide: number; tall: number; belt: number }> = {
  car: { long: 2.35, wide: 0.92, tall: 0.75, belt: 0.44 },
  bus: { long: 6, wide: 1.26, tall: 1.95, belt: 0.55 },
  stretched: { long: 4.6, wide: 0.94, tall: 0.74, belt: 0.44 },
};

export type Lane = {
  road: number;
  z: number;
  way: 1 | -1;
  /** Metres a second, on average. */
  speed: number;
  long: number;
  /** Waves of slower and denser traffic that run through the lane: their length and beat. */
  wave: number;
  beat: number;
};
export type StreamCar = { lane: Lane; start: number; body: Body; seed: number };

/** Half of the way that a wave moves a car, metres. */
export const SWAY = 5.2;
/** Seconds that a wave stands ahead of the clock for a lane going one way. */
const BEAT = 46;

/** Lanes from the farthest to the nearest: the drawing paints them in this order. Cars keep to the right. */
export const STREAM_LANES: readonly Lane[] = ROADS.flatMap((road, k) => {
  return [1.98, 0.72, -0.72, -1.98].map((off, n): Lane => {
    const long = road.x1 - road.x0;
    // Whoever drives toward +X keeps to +Z, his right.
    const way = off > 0 ? 1 : -1;
    return { road: k, z: road.z + off, way, speed: 4.1 + ((n * 0.618) % 1) * 1.3, long, wave: long / Math.max(2, Math.round(long / 118)), beat: BEAT + n * 5 };
  });
});

/** Metres along its lane where a car is at a second of the clock. The vertex shader in stream.ts does the same sum. */
export function alongLane({ lane, start }: StreamCar, clock: number): number {
  const s = start + lane.speed * clock;
  const at = s + SWAY * Math.sin(Math.PI * 2 * (s / lane.wave + clock / lane.beat));
  return ((at % lane.long) + lane.long) % lane.long;
}

export function streamCars(share: number): StreamCar[] {
  const rnd = random(9041);
  const cars: StreamCar[] = [];
  for (const lane of STREAM_LANES) {
    const row: StreamCar[] = [];
    let at = 0;
    for (;;) {
      const dice = rnd();
      const body: Body = dice < 0.035 ? "bus" : dice < 0.06 ? "stretched" : "car";
      const { long } = BODIES[body];
      const gap = 2.5 + rnd() * rnd() * 7;
      // The end of the lane meets its start again.
      if (at + long + gap > lane.long) break;
      row.push({ lane, start: at + long / 2, body, seed: rnd() });
      at += long + gap;
    }
    const spare = (lane.long - at) / row.length;
    row.forEach((car, k) => {
      car.start += spare * k;
      if (rnd() < share) cars.push(car);
    });
  }
  return cars;
}

/** Lamps stand along both sides of the boulevard and in one row at the drive. */
export const STREAM_LAMPS = { gap: 23, high: 4.7 } as const;
export function streamLamps(road: Road, side: 1 | -1): { x: number; z: number }[] {
  const { gap } = STREAM_LAMPS;
  const from = Math.ceil(road.x0 / gap + (side === 1 ? 0.5 : 0));
  return Array.from({ length: Math.floor((road.x1 - road.x0) / gap) - 1 }, (_, k) => ({ x: (from + k + (side === 1 ? 0 : 0.5)) * gap, z: road.z + side * (road.half - 0.12) }));
}
