import { MathUtils, Vector3, type Ray } from "three";
import type { Vec3 } from "../../../data/office-scene.ts";

export type Target = {
  readonly id: string;
  readonly at: Vec3;
  readonly half: Vec3;
  readonly reach?: number;
};

export type Cast = (origin: Vector3, direction: Vector3, far: number) => number;

export const SKIN = 0.025;
const ROUNDS = 6;

const nearest = new Vector3();
const toward = new Vector3();
const onLine = new Vector3();

export function closestPoint({ at, half }: Target, to: Vector3, out: Vector3): Vector3 {
  return out.set(
    MathUtils.clamp(to.x, at[0] - half[0], at[0] + half[0]),
    MathUtils.clamp(to.y, at[1] - half[1], at[1] + half[1]),
    MathUtils.clamp(to.z, at[2] - half[2], at[2] + half[2]),
  );
}

export function distanceTo(target: Target, from: Vector3): number {
  return closestPoint(target, from, nearest).distanceTo(from);
}

export function depthIn({ at, half }: Target, { x, y, z }: Vector3): number {
  return Math.min(half[0] - Math.abs(x - at[0]), half[1] - Math.abs(y - at[1]), half[2] - Math.abs(z - at[2]));
}

export function gapBetween(a: Target, b: Target): number {
  const apart = (axis: number): number => Math.max(0, Math.abs(a.at[axis] - b.at[axis]) - a.half[axis] - b.half[axis]);
  return Math.hypot(apart(0), apart(1), apart(2));
}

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

export function passing(target: Target, { origin, direction }: Ray): { angle: number; along: number } {
  const enters = entry(target, origin, direction);
  if (enters !== null) return { angle: 0, along: enters };
  nearest.set(...target.at);
  for (let i = 0; i < ROUNDS; i++) {
    const along = Math.max(0, toward.subVectors(nearest, origin).dot(direction));
    closestPoint(target, onLine.copy(origin).addScaledVector(direction, along), nearest);
  }
  const along = toward.subVectors(nearest, origin).dot(direction);
  return { angle: Math.atan2(toward.addScaledVector(direction, -along).length(), along), along };
}

export function sees(target: Target, from: Vector3, cast: Cast): boolean {
  const open = (to: Vector3): boolean => {
    toward.subVectors(to, from);
    const far = toward.length();
    if (far < SKIN) return true;
    return cast(from, toward.divideScalar(far), far) >= far - SKIN;
  };
  if (open(closestPoint(target, from, nearest))) return true;
  nearest.set(...target.at);
  toward.subVectors(nearest, from).normalize();
  const enters = entry(target, from, toward);
  return enters !== null && cast(from, toward, enters) >= enters - SKIN;
}
