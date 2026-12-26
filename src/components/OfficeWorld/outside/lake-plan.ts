import { standOf, STREET_Y } from "./layout.ts";

/** The lake of the fountains as plain numbers, without three. Metres from its middle, where the rings stand. */

/** The water stands this high over the street behind a bank: flush with it the far depth of the picture is too coarse. */
export const WATER_Y = STREET_Y + 1;
/** Half its width, and its nearest and farthest water. Bank and trees end before the halls behind it. */
export const LAKE = { half: 52, front: -62, back: 14 } as const;
/** Top of the bank over the water, and its width toward the viewer, at the sides and behind. */
export const BANK = { high: 0.4, front: 5, side: 2.2, back: 5 } as const;

export function lakeMiddle(): { x: number; z: number } {
  const { x, z } = standOf("fountains");
  return { x, z };
}

/** The nearest and the farthest water at a place across the lake: a long curve before, a flat one behind. */
export function shoreAt(x: number, more = 0): { near: number; far: number } {
  const u = Math.min(1, Math.abs(x) / (LAKE.half + more));
  const [near, far] = [LAKE.front - more + u * u * 17, LAKE.back + more - u ** 4 * 5];
  const [middle, half] = [(near + far) / 2, ((far - near) / 2) * Math.cbrt(1 - u ** 7)];
  return { near: middle - half, far: middle + half };
}

/** Points across the lake, closer together at its round ends. */
export const acrossLake = (count: number, more = 0): number[] =>
  Array.from({ length: count + 1 }, (_, i) => Math.sin((i / count - 0.5) * Math.PI) * (LAKE.half + more));
