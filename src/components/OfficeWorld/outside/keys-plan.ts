import { Color, Vector3, type BufferGeometry } from "three";
import { KeyWriter } from "./key-writer.ts";
import { LACE, latticeTower } from "./lattice-tower.ts";
import { standOf } from "./layout.ts";
import { pyramidPlan } from "./pyramid-plan.ts";
import { tallPlan } from "./tall-plan.ts";
import { axle, cables, wheelPlan } from "./wheel-plan.ts";

type Plan = { geometry: BufferGeometry; triangles: number };

/** What is mostly air: the iron tower, and the cables of the wheel as ribbons that the shader widens and turns. */
export function lacePlan(): Plan {
  const lace = new KeyWriter();
  latticeTower(lace, standOf("eiffel"));
  const [hx, hy, hz] = axle();
  const steel = new Color("#dfe4e8");
  for (const [from, to] of cables()) {
    const along = new Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
    const ends = [[from, -1, 0], [from, 1, 0], [to, 1, 1], [to, -1, 1]] as const;
    const [a, b, c, d] = ends.map(([p, side, t]) => lace.corner([p[0] + hx, p[1] + hy, p[2] + hz], along, { color: steel, kind: LACE.cable, cell: [side, t, 0, 0] }));
    lace.triangle(a, b, c);
    lace.triangle(a, c, d);
  }
  return { geometry: lace.geometry(true), triangles: lace.triangles };
}

/** The shapes of the landmarks that everybody must know at a glance, one for each draw. The ball and the lake have files of their own. */
export const keysPlan = (): Record<"pyramid" | "tall" | "wheel" | "lace", Plan> => ({
  pyramid: pyramidPlan(),
  tall: tallPlan(),
  wheel: wheelPlan(),
  lace: lacePlan(),
});
