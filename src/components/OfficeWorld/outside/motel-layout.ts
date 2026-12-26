import { STREET_Y } from "./layout.ts";
import { SITES } from "./sites.ts";

/**
 * The plan of the motel as plain numbers, for the shapes, the shaders and the tests. Its court opens toward our balcony:
 * a wing with folded roofs behind the pool, a wing with a butterfly roof on the visitor's left, and near the road a
 * part of four floors behind a glazed lobby and the sign with its star. Metres in the world, as in layout.ts.
 */

export const SITE = SITES.motel;

/** The garden lies a kerb over the ground of the quarter: closer to it, the two flicker in the coarse depth of the picture. */
export const GARDEN_Y = STREET_Y + 0.16;
/** Floor of the rooms at the garden. */
export const BASE_Y = STREET_Y + 0.3;
export const STOREY = 2.855;

export type Rect = { x0: number; x1: number; z0: number; z1: number };

export const TALL = { x0: 5, x1: 17.4, z0: 40, z1: 52.3, floors: 4 } as const;
/** Width of one room with its door and window, and depth of the gallery before it. */
export const ROOM = { wide: 3.25, gallery: 1.6 } as const;
/** The wing behind the pool: its front wall stands at `front`, its first room at `x1`. */
export const FAR_WING = { rooms: 8, x1: 46.6, x0: 46.6 - 8 * 3.25, front: 46.2, deep: 6.1 } as const;
/** The wing on the visitor's left looks along -X. */
export const SIDE_WING = { rooms: 8, z0: 24.9, z1: 24.9 + 8 * 3.25, front: 50.4, deep: 8.2 } as const;
/** The glazed box, and the folded roof over it and over the drive. */
export const LOBBY = { x0: 8.6, x1: 17.4, z0: 33.2, z1: 37.9, high: 2.95 } as const;
export const CANOPY = { x0: 7.5, x1: 18.5, z0: 25.4, z1: 37.9, folds: 4, low: 3.2, high: 4.3 } as const;
export const SIGN = { x: 6, z: 31.6, half: 0.9, thick: 0.4, top: 13.6, star: 14.95, ray: 1.35 } as const;

/** Stairs from the court to the upper gallery, and their landing. */
export const STAIR = { x0: 19.1, x1: 20.5, z0: 40.3, z1: 44.62, steps: 16 } as const;

/** Two round basins that run into each other. The water stands level with the garden, inside a rim. */
export const POOL = { a: { x: 26.4, z: 37.4, r: 2.7 }, b: { x: 31.9, z: 38.2, r: 2.35 }, blend: 3.2, middle: { x: 29.1, z: 37.8 }, rim: 0.32, deep: 1.7 } as const;

/** Metres from the edge of the pool, below zero in the water. The shader has the same rule. */
export function toPool(x: number, z: number): number {
  const { a, b, blend } = POOL;
  const [p, q] = [Math.hypot(x - a.x, z - a.z) - a.r, Math.hypot(x - b.x, z - b.z) - b.r];
  const h = Math.max(blend - Math.abs(p - q), 0) / blend;
  return Math.min(p, q) - (h * h * blend) / 4;
}

/** A point of the line `off` metres outside the water, in the direction `turn` from the middle of the pool. */
export function poolLine(turn: number, off: number): [x: number, z: number] {
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  let [near, far] = [0, 12];
  for (let i = 0; i < 22; i++) {
    const r = (near + far) / 2;
    if (toPool(POOL.middle.x + c * r, POOL.middle.z + s * r) < off) near = r;
    else far = r;
  }
  return [POOL.middle.x + c * near, POOL.middle.z + s * near];
}

/** The wall of breeze blocks along the street, and the way through it. */
export const STREET_WALL = { z: 23.2, x0: 19.4, x1: 60.7, gate: [33.7, 36.7] } as const;

/** Round lamps on posts in the garden: place and quarter turns. */
export const GARDEN_LAMPS: readonly (readonly [x: number, z: number, turn: number])[] = [
  [21.6, 33.4, 0.3],
  [22.2, 42.9, 0.8],
  [37.7, 42.7, 0.1],
  [37.0, 33.0, 0.5],
  [28.6, 26.4, 0.2],
  [45.6, 27.4, 0.9],
  [44.9, 37.4, 0.4],
];

export type Shine = { at: readonly [number, number, number]; color: readonly [number, number, number]; watts: number; size: number };
const WARM = [1, 0.66, 0.36] as const;
/** Everything that lights the garden at night. Lamps at doors and balconies shine on their own walls alone. */
export const SHINES: readonly Shine[] = [
  ...GARDEN_LAMPS.map(([x, z]): Shine => ({ at: [x, GARDEN_Y + 2.4, z], color: WARM, watts: 105, size: 0.5 })),
  { at: [13, BASE_Y + 2.75, 29.2], color: WARM, watts: 150, size: 1.1 },
  { at: [6, STREET_Y + 9.4, 29.2], color: [1, 0.5, 0.3], watts: 210, size: 1.2 },
  { at: [POOL.middle.x, GARDEN_Y - 0.4, POOL.middle.z], color: [0.16, 0.85, 1], watts: 90, size: 2.4 },
];

/** Palms of the garden: place, height and kind. Their crowns stay under the line from the rail to the feet of the row, and none stands before the pool. */
export const PALMS: readonly { x: number; z: number; high: number; kind: "fan" | "stout" }[] = [
  { x: 24.4, z: 25.4, high: 10.8, kind: "fan" },
  { x: 26.6, z: 26.6, high: 8.6, kind: "stout" },
  { x: 21.3, z: 36.4, high: 9.6, kind: "fan" },
  { x: 45.6, z: 39.9, high: 6.2, kind: "stout" },
  { x: 38.1, z: 36.3, high: 8.4, kind: "fan" },
  { x: 39.2, z: 41.2, high: 11.6, kind: "fan" },
  { x: 40.4, z: 42.6, high: 9.2, kind: "fan" },
  { x: 31.6, z: 25.4, high: 9.8, kind: "fan" },
  { x: 44.6, z: 33.2, high: 7.4, kind: "stout" },
  { x: 45.9, z: 24.9, high: 12.2, kind: "fan" },
  { x: 59.7, z: 27.5, high: 11.2, kind: "fan" },
  { x: 59.9, z: 38.4, high: 9.4, kind: "stout" },
  { x: 59.7, z: 49.2, high: 12.4, kind: "fan" },
  { x: 47.7, z: 50.6, high: 8.8, kind: "fan" },
];

/** What the quarter's coarse map of heights gets: metres over the street. */
export const MASSES: readonly (Rect & { high: number })[] = [
  { x0: TALL.x0, x1: TALL.x1, z0: TALL.z0, z1: TALL.z1, high: 13 },
  { x0: FAR_WING.x0, x1: FAR_WING.x1, z0: FAR_WING.front - 1.6, z1: FAR_WING.front + FAR_WING.deep, high: 6.4 },
  { x0: SIDE_WING.front - 1.6, x1: SIDE_WING.front + SIDE_WING.deep, z0: SIDE_WING.z0, z1: SIDE_WING.z1, high: 6.6 },
  { x0: CANOPY.x0, x1: CANOPY.x1, z0: CANOPY.z0, z1: CANOPY.z1, high: 4 },
];

/** Drawn on the ground: grass, paving and the lanes of a game. Each is a rectangle with round corners. */
export type Patch = Rect & { round: number };
export const LAWNS: readonly Patch[] = [
  { x0: 42.9, x1: 47.6, z0: 26.2, z1: 43.0, round: 2.2 },
  { x0: 20.4, x1: 30.6, z0: 24.6, z1: 30.6, round: 2.6 },
];
/** Concrete: the walk before the side wing, the one before the far wing, the way in from the street, and the drive. */
export const WALKS: readonly Patch[] = [
  { x0: 47.6, x1: 51, z0: 23.6, z1: 53.2, round: 0.1 },
  { x0: 18.8, x1: 49, z0: 43.2, z1: 53.2, round: 0.1 },
  { x0: 33.9, x1: 36.5, z0: 22, z1: 34, round: 0.1 },
];
export const DRIVE: Patch = { x0: 4.6, x1: 19, z0: 22, z1: 53.2, round: 0.1 };
export const GAME: Patch = { x0: 39.4, x1: 41.5, z0: 25.6, z1: 38.6, round: 0.05 };
/** Metres of paving around the pool. */
export const PATIO = 2.9;
