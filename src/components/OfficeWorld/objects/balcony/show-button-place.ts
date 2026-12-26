import { RAIL } from "../../outside/balcony-layout.ts";

/** The button of the fountain show stands on the handrail, left of its middle, as plain numbers in metres. */
const TOP = RAIL.y + 0.009;
const X = 2.55;
/** Half its foot, and its height. */
const WIDE = 0.0265;
const HIGH = 0.021;

export const SHOW_BUTTON = {
  foot: [X, TOP, RAIL.z],
  /** Middle and half of the box that glows. */
  at: [X, TOP + HIGH / 2 + 0.0004, RAIL.z],
  half: [WIDE, HIGH / 2, WIDE],
} as const;
