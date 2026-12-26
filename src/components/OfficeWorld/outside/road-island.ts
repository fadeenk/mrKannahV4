import { Color } from "three";
import { STREET_Y } from "./layout.ts";
import { ink, SURFACE, type Drawing } from "./quarter-writer.ts";
import { GRID, ISLAND, LAST_STREET } from "./traffic-roads.ts";

/** The planted island in the middle of the boulevard: one between each two crossings, with a kerb all round. */

export const KERB = { wide: 0.17, high: 0.14 } as const;

/** Where each island begins and ends along the road. */
export const islands = (): { z0: number; z1: number }[] =>
  Array.from({ length: LAST_STREET }, (_, j) => {
    const [near, far] = [GRID.z + j * GRID.dz + GRID.street, GRID.z + (j + 1) * GRID.dz - GRID.street];
    return { z0: near + ISLAND.from, z1: far - ISLAND.from };
  });

/** Metres from a place to the edge of the nearest island, below zero on it. The ground's shader has the same form. */
export function toIsland(x: number, z: number): number {
  const { half, round } = ISLAND;
  return Math.min(
    ...islands().map(({ z0, z1 }) => {
      const [a, b] = [Math.abs(x - GRID.x) - half + round, Math.abs(z - (z0 + z1) / 2) - (z1 - z0) / 2 + round];
      return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - round;
    }),
  );
}

/** Kerb stones round the islands that lie near enough to see their height. Farther out the ground paints them. */
export function drawKerbs(out: Drawing): void {
  const stone = ink(SURFACE.plain, new Color("#c4baa9"), { lift: 24 });
  const { half, round } = ISLAND;
  const STEPS = 6;
  for (const { z0, z1 } of islands().slice(0, 2)) {
    /** Points of the edge with the way out of the island, once round. */
    const rim: (readonly [x: number, z: number, nx: number, nz: number])[] = [];
    for (const [sx, sz, start] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]] as const)
      for (let i = 0; i <= STEPS; i++) {
        const a = ((start + i / STEPS) * Math.PI) / 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        rim.push([GRID.x + sx * (half - round) + c * round, (sz > 0 ? z1 - round : z0 + round) + s * round, c, s]);
      }
    const [low, high] = [STREET_Y - 0.02, STREET_Y + KERB.high];
    for (const [i, [ax, az, anx, anz]] of rim.entries()) {
      const [bx, bz, bnx, bnz] = rim[(i + 1) % rim.length];
      const long = Math.hypot(bx - ax, bz - az);
      const [nx, nz] = [(anx + bnx) / 2, (anz + bnz) / 2];
      const [cx, cz, dx, dz] = [ax - anx * KERB.wide, az - anz * KERB.wide, bx - bnx * KERB.wide, bz - bnz * KERB.wide];
      const uv = [0, 0, long, 0, long, 0.15, 0, 0.15];
      out.face([ax, high, az, bx, high, bz, bx, low, bz, ax, low, az], [nx, 0, nz], stone, uv);
      out.face([cx, high, cz, dx, high, dz, bx, high, bz, ax, high, az], [0, 1, 0], stone, uv);
      out.face([cx, low, cz, dx, low, dz, dx, high, dz, cx, high, cz], [-nx, 0, -nz], stone, uv);
    }
  }
}
