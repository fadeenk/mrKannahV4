import { BufferGeometry, Float32BufferAttribute } from "three";
import { slopeTriangles, type Slope } from "./goal.ts";

/**
 * Two places take the ball in and let neither the drone nor a kick get at it. These sheets close them from above and
 * in front, only for the ball, and roll it back into the room.
 */
const NOOKS: readonly Slope[] = [
  // Behind the stool of the On Air corner: SEAT and TABLE in design/office/next/parts/back_stage.py.
  [
    3.87,
    4.45,
    [
      [-0.09, 0.92],
      [-0.37, 0.79],
      [-0.37, 0.12],
    ],
  ],
  // Between the plant and the corner of the room.
  [
    3.88,
    4.49,
    [
      [-2.92, 2.05],
      [-2.5, 1.75],
      [-2.55, 0],
    ],
  ],
];

export function nookSheets(): BufferGeometry {
  return new BufferGeometry().setAttribute("position", new Float32BufferAttribute(NOOKS.flatMap(slopeTriangles), 3));
}
