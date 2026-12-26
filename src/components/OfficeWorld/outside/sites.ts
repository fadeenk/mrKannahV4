import { STREET_Y } from "./layout.ts";

/**
 * The two larger buildings among the houses of the quarter, and the air around them where the drone may fly. Metres as
 * in layout.ts. Each site covers three whole lots of the grid in quarter-lots.ts, between the road, the streets and the
 * back wall of the row of lots. sites.test.ts holds that they do, and that nothing on them hides the row.
 */

export type Site = {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  /** Highest point over the street: more would cross the feet of the landmarks behind it. */
  high: number;
};
export const SITES = {
  /** The motel of the fifties with its pool and star tower. It opens toward our balcony, on the visitor's left of the road. */
  motel: { x0: 4, x1: 61.2, z0: 22.5, z1: 53, high: 16.4 },
  /** The Spanish court with its arched tower, on the right of the road and farther away. */
  court: { x0: -77.2, x1: -20, z0: 53, z1: 83.5, high: 15.4 },
} as const satisfies Record<string, Site>;

/** A box of air. */
export type Air = { min: readonly [number, number, number]; max: readonly [number, number, number] };

/** Metres over the street that keep the drone clear of cars, people and signs. */
const OVER_STREET = 4.6;
const over = (y: number): number => STREET_Y + y;

/** The open air over the quarter, and the two sites down to their ground. */
export const OPEN_AIR: readonly Air[] = [
  { min: [-80, over(OVER_STREET), 0.24], max: [64, 8, 86] },
  { min: [SITES.motel.x0 + 1, over(0.4), SITES.motel.z0 + 1], max: [SITES.motel.x1 - 1, over(OVER_STREET) + 0.5, SITES.motel.z1 - 1] },
  { min: [SITES.court.x0 + 1, over(0.4), SITES.court.z0 + 1], max: [SITES.court.x1 - 1, over(OVER_STREET) + 0.5, SITES.court.z1 - 1] },
];
