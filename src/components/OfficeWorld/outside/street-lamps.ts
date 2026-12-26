import type { DataTexture } from "three";
import { LampMap, NEAR_STREETS, STREETS, type Lamp } from "./lamp-map.ts";
import { ROW_Z } from "./layout.ts";
import { FIRST_STREET } from "./quarter-lots.ts";
import { AHEAD, GRID, isCool, LAMP, LANES, LAST_STREET, STOP, type Heading } from "./traffic-roads.ts";

/**
 * Every street lamp of the quarter, once: the poles, their heads, the light on the ground and the light on the walls
 * all read this list, so no light lies where no lamp hangs.
 */

export type StreetLamp = {
  /** Foot of the pole, on the walk. */
  x: number;
  z: number;
  /** The way its arm points: over the road. */
  heading: Heading;
  /** Middle of the head, over the road. */
  head: { x: number; z: number };
  cool: boolean;
};

/** From the kerb to the pole, and from there to the middle of the head. */
export const POLE = 0.45;
export const ARM = LAMP.over + POLE;

const SODIUM = [1, 0.5, 0.17] as const;
const LED = [1, 0.77, 0.54] as const;
/** Light right under a head. At `hang` metres beside that spot a third of it is left. */
const POOL = { power: 2.3, hang: 7.8, reach: 25 } as const;

/** Metres that the lamps of a cross street stand aside: from the rail, none before the motel crosses its pool. */
const ASIDE: Partial<Record<number, number>> = { 0: -3.3 };

/** Lamps along one road: on both sides of the boulevard, on one side of a quiet street, none in a junction. */
function along(alongX: boolean, number: number, from: number, to: number): StreetLamp[] {
  const found: StreetLamp[] = [];
  const isRoad = !alongX && number === 0;
  const gap = isRoad ? LAMP.gap.road : LAMP.gap.quiet;
  const id = number + (alongX ? LAMP.cross : LAMP.across);
  const { half } = alongX ? LANES.street : isRoad ? LANES.boulevard : LANES.avenue;
  const middle = alongX ? GRID.z + number * GRID.dz : GRID.x + number * GRID.dx;
  const [first, pitch] = alongX ? [GRID.x, GRID.dx] : [GRID.z, GRID.dz];
  const shift = id * LAMP.shift - (alongX ? (ASIDE[number] ?? 0) : 0);
  for (let k = Math.ceil((from + shift) / gap - 0.5); ; k++) {
    const at = (k + 0.5) * gap - shift;
    if (at > to) return found;
    const nearest = Math.round((at - first) / pitch);
    const crossing = alongX ? (nearest === 0 ? LANES.boulevard.half : LANES.avenue.half) : LANES.street.half;
    if (Math.abs(at - first - nearest * pitch) < crossing + STOP) continue;
    for (const side of isRoad ? [1, -1] : [1]) {
      const kerb = middle + side * (half + POLE);
      const [x, z] = alongX ? [at, kerb] : [kerb, at];
      if (Math.hypot(x, z) > 530) continue;
      const heading: Heading = alongX ? (side === 1 ? 3 : 1) : side === 1 ? 2 : 0;
      const [ax, az] = AHEAD[heading];
      found.push({ x, z, heading, head: { x: x + ax * ARM, z: z + az * ARM }, cool: isCool(id) });
    }
  }
}

export const STREET_LAMPS: readonly StreetLamp[] = [
  ...along(false, 0, GRID.z + LANES.street.half, GRID.z + LAST_STREET * GRID.dz),
  ...[-3, -2, -1, 1, 2, 3].flatMap((i) => along(false, i, GRID.z + FIRST_STREET * GRID.dz, ROW_Z - 4)),
  ...Array.from({ length: LAST_STREET - FIRST_STREET }, (_, j) => along(true, FIRST_STREET + 1 + j, -520, 520)).flat(),
];

export const poolOf = ({ head, cool }: StreetLamp): Lamp => ({ ...head, color: cool ? LED : SODIUM, high: 1, ...POOL });

let drawn: { near: DataTexture; far: DataTexture } | undefined;

/** The light of all street lamps on the ground, seen from above: fine near the balcony, coarse over the whole quarter. */
export function streetPictures(): { near: DataTexture; far: DataTexture } {
  if (drawn) return drawn;
  const [near, far] = [new LampMap(NEAR_STREETS), new LampMap(STREETS)];
  for (const lamp of STREET_LAMPS) {
    near.add(poolOf(lamp));
    far.add(poolOf(lamp));
  }
  drawn = { near: near.texture("street lamps, near"), far: far.texture("street lamps") };
  return drawn;
}
