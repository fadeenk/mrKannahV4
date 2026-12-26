import type { Crown } from "../sim/solids.ts";
import { STREET_Y } from "./layout.ts";

/** The trees of the Spanish court, for its plan and for the flights around them. Metres over the street. */

/** Small round trees: place, ground, height and how many oranges. The first five stand in the beds of the patio. */
export const ORANGES = [
  { x: -53.4, y: 0.12, z: 60.7, tall: 3.5, fruit: 9 },
  { x: -50.1, y: 0.12, z: 60.7, tall: 3.5, fruit: 9 },
  { x: -41.8, y: 0.12, z: 60.7, tall: 3.5, fruit: 9 },
  { x: -52.2, y: 0.12, z: 68.3, tall: 3.5, fruit: 9 },
  { x: -40.8, y: 0.12, z: 68.3, tall: 3.5, fruit: 9 },
  { x: -63.2, y: 0.1, z: 59, tall: 3.1, fruit: 9 },
  { x: -66.7, y: 0.1, z: 59.2, tall: 2.8, fruit: 0 },
] as const;
/** The old olive tree in its round bench. */
export const OLIVE = { x: -35, y: 0.54, z: 62.2, tall: 5.6 } as const;
export const CYPRESSES = [
  { x: -50, z: 54.9, tall: 5.6 },
  { x: -42.8, z: 54.9, tall: 5.3 },
  { x: -57.8, z: 55, tall: 6.4 },
  { x: -60, z: 55.4, tall: 5.4 },
  { x: -70, z: 58.9, tall: 7 },
  { x: -72, z: 58.8, tall: 6.1 },
  { x: -32.6, z: 54.9, tall: 4.6 },
  { x: -21.6, z: 79.6, tall: 6.4 },
  { x: -21.6, z: 70.4, tall: 5.6 },
] as const;

/** Balls of leaves over one another in a cypress, metres. */
const BALL = 0.7;

/** Their leaves as balls. The small trees in pots are left out: they stand close to walls and are lower than a door. */
export const COURT_CROWNS: readonly Crown[] = [
  ...ORANGES.map(({ x, y, z, tall }) => ({ x, y: STREET_Y + y + tall * 0.72, z, r: tall * 0.4 })),
  { x: OLIVE.x + 0.25, y: STREET_Y + OLIVE.y + OLIVE.tall * 0.68, z: OLIVE.z + 0.1, r: OLIVE.tall * 0.46 },
  ...CYPRESSES.flatMap(({ x, z, tall }) =>
    Array.from({ length: Math.ceil(tall / (BALL * 1.6)) }, (_, n) => ({ x, y: STREET_Y + 0.1 + BALL + n * BALL * 1.6, z, r: BALL })),
  ),
];
