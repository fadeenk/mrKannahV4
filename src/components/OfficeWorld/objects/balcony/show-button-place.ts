import { RAIL } from "../../outside/balcony-layout.ts";

const TOP = RAIL.y + 0.009;
const X = 2.55;
const WIDE = 0.0265;
const HIGH = 0.021;

export const SHOW_BUTTON = {
  foot: [X, TOP, RAIL.z],
  at: [X, TOP + HIGH / 2 + 0.0004, RAIL.z],
  half: [WIDE, HIGH / 2, WIDE],
} as const;
