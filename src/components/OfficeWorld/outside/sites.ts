import { STREET_Y } from "./layout.ts";

export type Site = {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  high: number;
};
export const SITES = {
  motel: { x0: 4, x1: 61.2, z0: 22.5, z1: 53, high: 16.4 },
  court: { x0: -77.2, x1: -20, z0: 53, z1: 83.5, high: 15.4 },
} as const satisfies Record<string, Site>;

export type Air = { min: readonly [number, number, number]; max: readonly [number, number, number] };

const OVER_STREET = 4.6;
const over = (y: number): number => STREET_Y + y;

export const OPEN_AIR: readonly Air[] = [
  { min: [-80, over(OVER_STREET), 0.24], max: [64, 8, 86] },
  { min: [SITES.motel.x0 + 1, over(0.4), SITES.motel.z0 + 1], max: [SITES.motel.x1 - 1, over(OVER_STREET) + 0.5, SITES.motel.z1 - 1] },
  { min: [SITES.court.x0 + 1, over(0.4), SITES.court.z0 + 1], max: [SITES.court.x1 - 1, over(OVER_STREET) + 0.5, SITES.court.z1 - 1] },
];
