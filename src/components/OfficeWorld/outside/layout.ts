/**
 * The picture outside the balcony as plain numbers, without three: the street below, the quiet quarter, and the row
 * of landmarks behind it. It is arranged for the view from the rail and matches no real place. layout.test.ts holds
 * the rules that let a stranger know each landmark at a glance.
 *
 * Metres as in src/data/office-world.ts: +Z leads away from the house, +X is the visitor's left, Y is up. `az` counts
 * degrees from straight ahead, above zero to the visitor's left.
 */

/** Which way round the row stands: 1 has the pyramid on the visitor's left, -1 on the right. */
export const DIRECTION: 1 | -1 = 1;

/** Floors between the balcony and the street. */
export const FLOORS_DOWN = 6;
/** Height of one floor of our house, and the underside of the balcony's own slab. */
export const STOREY = 2.855;
export const SLAB_Y = -0.235;
/** The street before the house. */
export const STREET_Y = SLAB_Y - FLOORS_DOWN * STOREY - 0.085;

/** The visitor's eye at the balcony's rail. The picture is composed for it. */
export const RAIL_EYE = [1.5, 1.6, 2.4] as const;

/** Everything in the row stands at this share of its real size, so that it fits inside the sky's sphere. */
export const SCALE = 0.5;
/** The quarter ends here and the row begins. */
export const ROW_Z = 336;

export type Landmark = {
  id: string;
  /** Middle of its foot, for DIRECTION 1. */
  az: number;
  z: number;
  /** Real metres: what the rail sees of its width, and its height. */
  wide: number;
  high: number;
  /** One of the six that everybody must know at a glance. */
  key?: true;
};

/** From left to right for DIRECTION 1. Hotels carry ids of their own, because no hotel is named here. */
export const LANDMARKS: readonly Landmark[] = [
  { id: "gold-hotel", az: 41.5, z: 372, wide: 210, high: 146 },
  { id: "pyramid", az: 33, z: 400, wide: 184, high: 109, key: true },
  { id: "castle", az: 25.5, z: 420, wide: 150, high: 79.5 },
  { id: "little-manhattan", az: 20.6, z: 420, wide: 130, high: 161 },
  { id: "curved-pair", az: 16.8, z: 445, wide: 170, high: 182.9 },
  { id: "green-slab", az: 15.9, z: 408, wide: 108, high: 89 },
  { id: "twin-glass", az: 14.3, z: 435, wide: 80, high: 184 },
  { id: "eiffel", az: 11.1, z: 398, wide: 71, high: 189, key: true },
  { id: "lake-hotel", az: 1.2, z: 450, wide: 230, high: 125 },
  { id: "fountains", az: 1, z: 404, wide: 160, high: 140, key: true },
  { id: "roman-hotel", az: -5, z: 442, wide: 100, high: 133 },
  { id: "wheel", az: -8.9, z: 382, wide: 158, high: 168, key: true },
  { id: "campanile-hotel", az: -14.6, z: 445, wide: 120, high: 145 },
  { id: "sphere", az: -21.3, z: 392, wide: 157, high: 112, key: true },
  { id: "bronze-pair", az: -27.4, z: 432, wide: 130, high: 190 },
  { id: "red-glass", az: -31.1, z: 440, wide: 120, high: 205 },
  { id: "blue-glass", az: -34, z: 436, wide: 80, high: 224 },
  { id: "tall-tower", az: -37.8, z: 432, wide: 45, high: 350, key: true },
];

/** Where a landmark stands in the world, and its size there. */
export type Stand = { x: number; z: number; wide: number; high: number };

export function standOf(id: string): Stand {
  const mark = LANDMARKS.find((m) => m.id === id);
  if (!mark) throw new Error(`No landmark is called ${id}`);
  const x = RAIL_EYE[0] + (mark.z - RAIL_EYE[2]) * Math.tan((DIRECTION * mark.az * Math.PI) / 180);
  return { x, z: mark.z, wide: mark.wide * SCALE, high: mark.high * SCALE };
}

/** Nothing stands higher than a metre here, so that the camera of the fountain show sees the water. */
export const LAKE_WEDGE = { z0: 290, z1: 418, half: 52 } as const;
export const beforeLake = (x: number, z: number, room = 0): boolean =>
  z > LAKE_WEDGE.z0 - room && z < LAKE_WEDGE.z1 + room && Math.abs(x - standOf("fountains").x) < LAKE_WEDGE.half + room;

/** Trees nearer than this keep out of the lines from the rail to the six keys, with room for half a crown. */
export const NEAR_TREES = { z: 70, crown: 2.6 } as const;
export function beforeKey(x: number, z: number): boolean {
  if (z > NEAR_TREES.z) return false;
  const [ex, , ez] = RAIL_EYE;
  const turn = Math.atan2(x - ex, z - ez);
  const crown = Math.atan(NEAR_TREES.crown / Math.max(1, Math.hypot(x - ex, z - ez)));
  return LANDMARKS.some(({ key, id }) => {
    if (!key) return false;
    const mark = standOf(id);
    const half = Math.atan(mark.wide / 2 / Math.hypot(mark.x - ex, mark.z - ez));
    return Math.abs(turn - Math.atan2(mark.x - ex, mark.z - ez)) < half + crown;
  });
}
