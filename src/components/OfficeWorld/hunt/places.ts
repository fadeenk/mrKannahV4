import type { Vec3 } from "@site/src/data/office-scene";
import type { WorldPart } from "@site/src/data/office-world";

export const ORB_RADIUS = 0.0297;
export const ORB_COUNT = 7;
export const SHELF_STARS = 4;
export const DOOR_STARS = 7;

export type HidingPlace = {
  stars: number;
  above: Vec3;
  part?: WorldPart;
  spare?: Vec3;
};

export const HIDING_PLACES: readonly HidingPlace[] = [
  { stars: 1, above: [0.12, 0.655, -1.61] },
  { stars: 2, above: [0.28, 0.86, -0.265] },
  { stars: 3, above: [3.69, 0.39, -0.2], part: "back", spare: [3.35, 0.25, -0.06] },
  { stars: 5, above: [0.08, 0.3, -2.72] },
  { stars: 6, above: [3.32, 2.2, -2.89], part: "back", spare: [4.38, 0.25, -2.8] },
  { stars: DOOR_STARS, above: [2.61, 0.25, 0.8], part: "balcony", spare: [0.03, 2.42, -0.49] },
];

export const SILL = { x0: 1.255, x1: 1.775, y: 0.728, z: 0.004 } as const;
