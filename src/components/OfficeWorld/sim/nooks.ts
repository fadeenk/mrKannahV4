import { BufferGeometry, Float32BufferAttribute } from "three";
import { slopeTriangles, type Slope } from "./goal.ts";

const NOOKS: readonly Slope[] = [
  [
    3.87,
    4.45,
    [
      [-0.09, 0.92],
      [-0.37, 0.79],
      [-0.37, 0.12],
    ],
  ],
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
