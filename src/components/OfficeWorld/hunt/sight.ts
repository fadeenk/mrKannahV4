import { Vector3 } from "three";
import { ORB_RADIUS } from "./places.ts";

/** How close the drone must come to find a ball, metres. */
export const FIND_DISTANCE = 0.25;
/** The glow starts to grow from here. */
const HINT_DISTANCE = 1.7;

/** Distance to the first surface along a unit direction, or `far`. */
type Cast = (origin: Vector3, direction: Vector3, far: number) => number;

const to = new Vector3();
const point = new Vector3();

/** Parts of the ball to look at, across and up, in radii. */
const PARTS = [
  [0, 0.75],
  [0, 0],
  [0.75, 0],
  [-0.75, 0],
] as const;

/** Whether a straight line runs from the drone to the ball. The top or one side of the ball is enough. */
export function sees(from: Vector3, orb: Vector3, cast: Cast): boolean {
  const flat = Math.max(Math.hypot(orb.x - from.x, orb.z - from.z), 1e-6);
  const [acrossX, acrossZ] = [-(orb.z - from.z) / flat, (orb.x - from.x) / flat];
  for (const [across, up] of PARTS) {
    point.set(orb.x + acrossX * across * ORB_RADIUS, orb.y + up * ORB_RADIUS, orb.z + acrossZ * across * ORB_RADIUS);
    const distance = to.subVectors(point, from).length();
    // The four-star ball is part of the room's own surfaces, so the ray may end on the ball itself.
    if (distance < ORB_RADIUS || cast(from, to.divideScalar(distance), distance) > distance - ORB_RADIUS * 1.5) return true;
  }
  return false;
}

/** Whether the drone finds the ball: close enough, with nothing solid between. */
export function finds(from: Vector3, orb: Vector3, cast: Cast): boolean {
  return from.distanceTo(orb) < FIND_DISTANCE && sees(from, orb, cast);
}

/** 0 far away to 1 at the ball: how strongly it hints at itself. */
export function nearness(from: Vector3, orb: Vector3): number {
  const t = 1 - Math.min(1, Math.max(0, (from.distanceTo(orb) - FIND_DISTANCE) / (HINT_DISTANCE - FIND_DISTANCE)));
  return t * t;
}
