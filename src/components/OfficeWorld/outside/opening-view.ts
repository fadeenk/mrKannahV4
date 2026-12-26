import { OPENING_VIEW, WINDOW } from "../../../data/office-world.ts";

const [EYE_X, , EYE_Z] = OPENING_VIEW.position;
const ROOM = 3;

export function inOpeningView(x0: number, x1: number, z0: number, z1: number): boolean {
  if (z1 < WINDOW.z) return false;
  const at = (edge: number, z: number): number => EYE_X + ((edge - EYE_X) * (Math.max(z, WINDOW.z) - EYE_Z)) / (WINDOW.z - EYE_Z);
  const left = Math.min(at(WINDOW.x0, z0), at(WINDOW.x0, z1));
  const right = Math.max(at(WINDOW.x1, z0), at(WINDOW.x1, z1));
  return x1 > left - ROOM && x0 < right + ROOM;
}
