import type { Vec3 } from "@site/src/data/office-scene";
import { STREET_Y } from "../outside/layout.ts";

export const CALL = {
  answer: 2.7,
  leave: 4.7,
  arrive: 7.7,
} as const;

export const CALL_PLACE: Vec3 = [-8, STREET_Y, 62];
