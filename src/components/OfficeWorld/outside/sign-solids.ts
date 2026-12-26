import type { Spot } from "./sign-letters.ts";
import { BULB_OUT, DEEP, DISC_DEEP, DISCS, FOOT, grown, LEGS, MIDDLE, POLES, SIGN, STAR, worldOf } from "./sign-plan.ts";

type Numbers = readonly [number, number, number];

/** Plain shapes in metres of the world. */
export type SignSolids = {
  boxes: { min: Numbers; max: Numbers }[];
  /** Upright plates: a convex outline in x and y, counter-clockwise, and from where to where they reach in z. */
  prisms: { outline: Spot[]; z0: number; z1: number }[];
};

/**
 * The sign for a collider, whole and without gaps that a drone could get caught in: the hole of the frame over the
 * cabinet is closed, the wall of the cabinet includes its bulbs, and the legs include the pipe and the switch box.
 */
export function signSolids(): SignSolids {
  const box = ([u0, u1]: Spot, [v0, v1]: Spot, [w0, w1]: Spot): SignSolids["boxes"][number] => {
    const [a, b] = [worldOf(u1, v0, w1), worldOf(u0, v1, w0)];
    return { min: a, max: b };
  };
  const prism = (spots: readonly Spot[], [w0, w1]: Spot): SignSolids["prisms"][number] => ({
    // X runs against u, so the order turns around with it.
    outline: spots
      .map(([u, v]): Spot => {
        const [x, y] = worldOf(u, v, 0);
        return [x, y];
      })
      .reverse(),
    z0: SIGN.z - w1 * SIGN.scale,
    z1: SIGN.z - w0 * SIGN.scale,
  });
  const round = (u: number, v: number, r: number, sides: number): Spot[] => {
    // The flat sides touch the circle, so nothing of it stands out.
    const out = r / Math.cos(Math.PI / sides);
    return Array.from({ length: sides }, (_, i): Spot => [u + Math.cos(((i + 0.5) / sides) * Math.PI * 2) * out, v + Math.sin(((i + 0.5) / sides) * Math.PI * 2) * out]);
  };

  const { half, deep, top } = LEGS;
  const [ground, floor] = [-MIDDLE, -MIDDLE + FOOT.high];
  const middle = (POLES[0] + POLES[1]) / 2;
  const [left, right] = POLES;
  const across: Spot = [-deep - 0.02, deep + 0.02];
  const lamps = POLES.map((u) => box([u - 0.2, u + 0.2], [ground, ground + 0.44], [FOOT.lamp - 0.2, FOOT.lamp + 0.2]));

  // Every third place of the round ends is enough, moved out so that the bulbs lie inside.
  const wall = grown(BULB_OUT + 0.035);
  const plain = wall.filter((_, i) => i % 3 === 0 || wall[i][0] === 0);
  const tips = [[0.92, 0], [0, 1], [-0.92, 0], [0, -1]].map(([u, v]): Spot => [STAR.u + u * 1.02, STAR.v + v * 1.02]);
  return {
    boxes: [
      box([middle - FOOT.half, middle + FOOT.half], [ground, floor + 0.07], [-FOOT.deep, FOOT.deep]),
      // The pipe and the switch box stand out of the left leg.
      box([left - half - 0.15, left + half], [floor, 0], across),
      box([right - half, right + half], [floor, 0], across),
      box([left - half - 0.09, right + half], [0, top], across),
      ...lamps,
    ],
    prisms: [
      prism(plain, [-DEEP.lip, DEEP.lip]),
      ...DISCS.map(({ u, v, r }) => prism(round(u, v, r, 10), [0, DISC_DEEP.tube + 0.02])),
      prism(tips, [-STAR.fold - 0.02, STAR.fold + 0.02]),
    ],
  };
}
