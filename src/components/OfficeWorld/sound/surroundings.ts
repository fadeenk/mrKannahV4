import { MathUtils, type Vector3 } from "three";
import { ROOM, TABLE_TOPS, WINDOW_GAP } from "../../../data/office-world.ts";

const { smoothstep } = MathUtils;

const WALL_NEAR = 0.3;
const SILL_WIDTH = 0.3;
const SILL_MIDDLE = 0.1;

export function enclosed({ x, y, z }: Vector3): number {
  if (z > ROOM.max[2]) return 0;
  const wall = Math.min(x - ROOM.min[0], ROOM.max[0] - x, y - ROOM.min[1], ROOM.max[1] - y, z - ROOM.min[2]);
  let most = 0.35 * (1 - smoothstep(wall, 0.05, WALL_NEAR));
  for (const top of TABLE_TOPS) {
    const under = Math.min(x - top.x0, top.x1 - x, z - top.z0, top.z1 - z);
    most = Math.max(most, smoothstep(under, -0.12, 0.2) * smoothstep(top.y - y, -0.02, 0.08));
  }
  return most;
}

export function openAir({ z }: Vector3): number {
  return smoothstep(z, SILL_MIDDLE - SILL_WIDTH, SILL_MIDDLE + SILL_WIDTH);
}

export function toGap({ x, y, z }: Vector3): number {
  const { min, max } = WINDOW_GAP;
  return Math.hypot(
    Math.max(min[0] - x, 0, x - max[0]),
    Math.max(min[1] - y, 0, y - max[1]),
    Math.max(min[2] - z, 0, z - max[2]),
  );
}
