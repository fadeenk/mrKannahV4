import { DataTexture, DataUtils, HalfFloatType, LinearFilter, NoColorSpace, RGFormat } from "three";
import { SUN_DIRECTION } from "../../../data/office-world.ts";
import type { Solid } from "./house-writer.ts";
import { STREET_Y } from "./layout.ts";

/** The views in the picture of our house's shadows, and how much of the sky its places see. */

/** Metres right and up for each metre that the light comes forward from. */
export type Slant = readonly [x: number, y: number];
export const SUN_SLANT: Slant = [SUN_DIRECTION[0] / SUN_DIRECTION[2], SUN_DIRECTION[1] / SUN_DIRECTION[2]];

/** One view of the front: what it covers, moved along the light to z = 0. */
export type View = { x0: number; x1: number; y0: number; y1: number };
/** Pixels of one view. */
export const SHADE = { wide: 2560, high: 1024 } as const;
/** The whole plot, back to the street behind it, as the sun and as the moon see it. */
export const SUN_VIEW: View = { x0: -37, x1: 57, y0: STREET_Y - 4.2, y1: STREET_Y + 37 };
export const MOON_VIEW: View = { x0: -57, x1: 41, y0: STREET_Y - 4.2, y1: STREET_Y + 27.8 };
/** Much finer: the part that the drone sees from close by. */
export const NEAR_VIEW: View = { x0: -6.2, x1: 10.6, y0: -6, y1: 4.4 };
/** Everything that throws a shadow stands behind this. */
export const FRONT = 8.5;
/** The front of the house without any slant, for how much sky a place sees. */
export const OPEN = { x0: -37, x1: 43, y0: STREET_Y - 1, y1: STREET_Y + 27, wide: 640, high: 224, from: -18 } as const;
/** What stands farther forward than this is a garden wall or a tree, and takes no sky from the house. */
const HOUSE_FRONT = 2.6;
/** Slabs, roofs and walls hide the sky from what lies behind them. Posts, pots and chairs do not. */
const hides = ({ x0, x1, y0, y1 }: Solid): boolean => y1 - y0 >= 0.1 && (x1 - x0 >= 2.2 || (x1 - x0 >= 0.25 && y1 - y0 >= 2));

/** The mean of the `reach` numbers on both sides of each one, along rows and then along columns. */
function blur(source: Float32Array, reach: number): Float32Array {
  const { wide, high } = OPEN;
  const pass = (a: Float32Array, step: number, count: number, line: number, lines: number): Float32Array => {
    const b = new Float32Array(a.length);
    const share = 1 / (reach * 2 + 1);
    for (let l = 0; l < lines; l++) {
      const first = l * line;
      const last = first + (count - 1) * step;
      let sum = a[first] * (reach + 1);
      for (let k = 1; k <= reach; k++) sum += a[first + k * step];
      for (let i = 0; i < count; i++) {
        const at = first + i * step;
        b[at] = sum * share;
        sum += a[Math.min(last, at + (reach + 1) * step)] - a[Math.max(first, at - reach * step)];
      }
    }
    return b;
  };
  return pass(pass(source, 1, wide, wide, high), wide, high, 1, wide);
}

/** Rows that a slab counts for below and above itself: a thin roof must not lie between two looks of the shader, nor be lost in the blur. */
const [DOWN, UP] = [3, 2];

/** How far forward the house stands, R as it is and G blurred over an arm's length. */
export function openPicture(solids: readonly Solid[]): DataTexture {
  const { x0, x1, y0, y1, wide, high, from } = OPEN;
  const depth = new Float32Array(wide * high).fill(from);
  const [dx, dy] = [(x1 - x0) / wide, (y1 - y0) / high];
  for (const s of solids) {
    if (s.z1 > HOUSE_FRONT || !hides(s)) continue;
    const [c0, c1] = [Math.max(0, Math.round((s.x0 - x0) / dx)), Math.min(wide, Math.round((s.x1 - x0) / dx))];
    const [r0, r1] = [Math.max(0, Math.round((s.y0 - y0) / dy)), Math.min(high, Math.round((s.y1 - y0) / dy))];
    for (let r = r0; r < r1; r++) for (let i = r * wide + c0; i < r * wide + c1; i++) if (depth[i] < s.z1) depth[i] = s.z1;
  }
  const slabs = depth.map((own, i) => {
    let most = own;
    for (let r = -UP; r <= DOWN; r++) if (depth[i + r * wide] > most) most = depth[i + r * wide];
    return most;
  });
  const [sharp, soft] = [blur(slabs, 1), blur(blur(depth, 4), 3)];
  const data = new Uint16Array(wide * high * 2);
  for (let i = 0; i < depth.length; i++) {
    data[i * 2] = DataUtils.toHalfFloat(sharp[i]);
    data[i * 2 + 1] = DataUtils.toHalfFloat(soft[i]);
  }
  const t = new DataTexture(data, wide, high, RGFormat, HalfFloatType);
  t.name = "HouseOpen";
  t.colorSpace = NoColorSpace;
  t.magFilter = t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}
