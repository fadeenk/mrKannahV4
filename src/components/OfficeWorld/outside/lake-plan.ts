import { standOf, STREET_Y } from "./layout.ts";

export const WATER_Y = STREET_Y + 1;
export const LAKE = { half: 52, front: -62, back: 14 } as const;
export const BANK = { high: 0.4, front: 5, side: 2.2, back: 5 } as const;

export function lakeMiddle(): { x: number; z: number } {
  const { x, z } = standOf("fountains");
  return { x, z };
}

export function shoreAt(x: number, more = 0): { near: number; far: number } {
  const u = Math.min(1, Math.abs(x) / (LAKE.half + more));
  const [near, far] = [LAKE.front - more + u * u * 17, LAKE.back + more - u ** 4 * 5];
  const [middle, half] = [(near + far) / 2, ((far - near) / 2) * Math.cbrt(1 - u ** 7)];
  return { near: middle - half, far: middle + half };
}

export const acrossLake = (count: number, more = 0): number[] =>
  Array.from({ length: count + 1 }, (_, i) => Math.sin((i / count - 0.5) * Math.PI) * (LAKE.half + more));
