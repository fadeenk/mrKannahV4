import type { Vec3 } from "@site/src/data/office-scene";
import type { WorldPart } from "@site/src/data/office-world";

/** Radius of the four-star ball in world.glb; the other six match it. Metres. */
export const ORB_RADIUS = 0.0297;
export const ORB_COUNT = 7;
/** The ball that stands on the shelf in plain sight. Its node in world.glb is DYN_dragonball. */
export const SHELF_STARS = 4;
/** The ball that somebody behind the tiny door keeps until the first knock (door.ts). */
export const DOOR_STARS = 7;

export type HidingPlace = {
  stars: number;
  /** A point in free air above the resting place. The ball drops from here onto the first surface below. */
  above: Vec3;
  /** The part of the world that holds the place; none for the room itself. */
  part?: WorldPart;
  /** Where the ball goes when that part does not load, so that all seven can always be found. */
  spare?: Vec3;
};

/**
 * Where the six hide: at most one in each of the eight sections, also when a part does not load. The section
 * without a ball is Showcase. Move a ball here, then check it with a picture.
 */
export const HIDING_PLACES: readonly HidingPlace[] = [
  // Apps: under the desk, against the lip of the cable tray below the monitor.
  { stars: 1, above: [0.12, 0.655, -1.61] },
  // Clients: close behind the last binder, on the side of the window.
  { stars: 2, above: [0.28, 0.86, -0.265] },
  // On Air: in the radio's table, on the case at the back.
  { stars: 3, above: [3.69, 0.39, -0.2], part: "back", spare: [3.35, 0.25, -0.06] },
  // Contact: on the floor of the gap between the end of the desk and the wall.
  { stars: 5, above: [0.08, 0.3, -2.72] },
  // Books: on top of the bookshelf, behind the bowl.
  { stars: 6, above: [3.32, 2.2, -2.89], part: "back", spare: [4.38, 0.25, -2.8] },
  // Balcony: about here it comes to rest outside the tiny door. The spare is on a frame of the picture wall.
  { stars: DOOR_STARS, above: [2.61, 0.25, 0.8], part: "balcony", spare: [0.03, 2.42, -0.49] },
];

/** Found balls gather on the window sill, in the order of their stars. */
export const SILL = { x0: 1.255, x1: 1.775, y: 0.728, z: 0.004 } as const;
