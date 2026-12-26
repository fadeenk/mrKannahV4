import { MathUtils, Vector3, type Ray } from "three";
import type { Vec3 } from "../../../data/office-scene.ts";

/** The boxes that objects stand in, and how eyes, the drone and a pointer meet them. */

export type Target = {
  readonly id: string;
  readonly at: Vec3;
  readonly half: Vec3;
  readonly reach?: number;
};

/** Distance to the first surface along a unit direction, or `far` when nothing is closer. */
export type Cast = (origin: Vector3, direction: Vector3, far: number) => number;

/** A surface this close to the box counts as the object itself. */
export const SKIN = 0.025;
/** Rounds of the search for where a line comes closest to a box. */
const ROUNDS = 6;

const nearest = new Vector3();
const toward = new Vector3();
const onLine = new Vector3();

/** The point of an object's box that is closest to a point. */
export function closestPoint({ at, half }: Target, to: Vector3, out: Vector3): Vector3 {
  return out.set(
    MathUtils.clamp(to.x, at[0] - half[0], at[0] + half[0]),
    MathUtils.clamp(to.y, at[1] - half[1], at[1] + half[1]),
    MathUtils.clamp(to.z, at[2] - half[2], at[2] + half[2]),
  );
}

/** Metres from a point to an object's box. */
export function distanceTo(target: Target, from: Vector3): number {
  return closestPoint(target, from, nearest).distanceTo(from);
}

/** Metres from a point inside a box to its nearest face. */
export function depthIn({ at, half }: Target, { x, y, z }: Vector3): number {
  return Math.min(half[0] - Math.abs(x - at[0]), half[1] - Math.abs(y - at[1]), half[2] - Math.abs(z - at[2]));
}

/** Metres of air between two boxes. */
export function gapBetween(a: Target, b: Target): number {
  const apart = (axis: number): number => Math.max(0, Math.abs(a.at[axis] - b.at[axis]) - a.half[axis] - b.half[axis]);
  return Math.hypot(apart(0), apart(1), apart(2));
}

/** Where a line enters a box, or null when it misses it. */
function entry({ at, half }: Target, origin: Vector3, direction: Vector3): number | null {
  let enters = -Infinity;
  let leaves = Infinity;
  const from = [origin.x, origin.y, origin.z];
  const along = [direction.x, direction.y, direction.z];
  for (let axis = 0; axis < 3; axis++) {
    const gap = at[axis] - from[axis];
    const size = half[axis];
    if (Math.abs(along[axis]) < 1e-9) {
      if (Math.abs(gap) > size) return null;
      continue;
    }
    const a = (gap - size) / along[axis];
    const b = (gap + size) / along[axis];
    enters = Math.max(enters, Math.min(a, b));
    leaves = Math.min(leaves, Math.max(a, b));
  }
  return leaves < Math.max(0, enters) ? null : Math.max(0, enters);
}

/** How far a ray passes beside a box: the angle seen from its origin, radians, and how far along the ray that is. */
export function passing(target: Target, { origin, direction }: Ray): { angle: number; along: number } {
  const enters = entry(target, origin, direction);
  if (enters !== null) return { angle: 0, along: enters };
  nearest.set(...target.at);
  // Back and forth between the line and the box: both are convex, so this closes in on the smallest gap.
  for (let i = 0; i < ROUNDS; i++) {
    const along = Math.max(0, toward.subVectors(nearest, origin).dot(direction));
    closestPoint(target, onLine.copy(origin).addScaledVector(direction, along), nearest);
  }
  const along = toward.subVectors(nearest, origin).dot(direction);
  return { angle: Math.atan2(toward.addScaledVector(direction, -along).length(), along), along };
}

/** Whether nothing solid stands between a point and an object. */
export function sees(target: Target, from: Vector3, cast: Cast): boolean {
  const open = (to: Vector3): boolean => {
    toward.subVectors(to, from);
    const far = toward.length();
    if (far < SKIN) return true;
    return cast(from, toward.divideScalar(far), far) >= far - SKIN;
  };
  if (open(closestPoint(target, from, nearest))) return true;
  // The way to the middle, up to where it enters the box.
  nearest.set(...target.at);
  toward.subVectors(nearest, from).normalize();
  const enters = entry(target, from, toward);
  return enters !== null && cast(from, toward, enters) >= enters - SKIN;
}
