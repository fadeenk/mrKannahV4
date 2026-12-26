import type { Vec3 } from "@site/src/data/office-scene";
import { STREET_Y } from "../outside/layout.ts";

/** The call that the seven balls send together. The hunt and the dragon both keep time by it. Seconds from the last find. */
export const CALL = {
  /** The last ball is on the sill, the page goes to night, and the balls start to pulse in turn. */
  answer: 2.7,
  /** The lights leave the balls. */
  leave: 4.7,
  /** The first light reaches the street. */
  arrive: 7.7,
} as const;

/** The first crossing of the boulevard, where the lights go down and the dragon comes up. */
export const CALL_PLACE: Vec3 = [-8, STREET_Y, 62];
