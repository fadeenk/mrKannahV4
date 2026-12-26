import { Sphere, type Frustum } from "three";
import { STREET_Y } from "./traffic-roads.ts";

const REACH = { parked: 10, driving: 30 } as const;

const around = new Sphere();

export function carShows(sight: Frustum | null, x: number, z: number, state: keyof typeof REACH): boolean {
  if (!sight) return true;
  around.center.set(x, STREET_Y + 1, z);
  around.radius = REACH[state];
  return sight.intersectsSphere(around);
}
