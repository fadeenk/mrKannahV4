/**
 * Places on the balcony that the page's own light and weather must know, in three.js metres. The model comes from
 * design/office/next/parts/balcony.py: change both together.
 */

/** Under this roof it stays dry: the slab above, from the house wall to its edge. */
export const SLAB = { x0: 0.18, x1: 3.12, edge: 1.66, y0: 2.62, y1: 2.8 } as const;
export const FLOOR_Y = -0.02;
/** Middle of the handrail, and the way from one of its posts to the next. */
export const RAIL = { x0: 0.3, x1: 3, y: 1.045, z: 1.585, post: 0.9 } as const;
/** The round top of the table. */
export const TABLE = { x: 2.17, y: 0.634, z: 1.15, radius: 0.232 } as const;

/** The bulbs along the front edge: evenly spaced in x, on a string that sags between its hooks. */
export const BULBS = { x0: 0.446, step: 0.172, count: 15, z: 1.5, y: 2.509, sag: 0.17 } as const;

/** The candle flame, and the roof's round lamp. */
export const FLAME = [2.085, 0.735, 1.22] as const;
export const ROOF_LAMP = [1.5, 2.55, 0.86] as const;
/** The foot of the flame on its wick, and the lamp beside the tiny door. */
export const WICK = [2.086, 0.7205, 1.22] as const;
export const TINY_LAMP = [2.611, 0.0645, 0.22] as const;
/** The lamp on the wall of our house beside the balcony: it shines up and down. */
export const SCONCE = [4.32, 1.72, 0.35] as const;
export const SCONCE_WATTS = 2.6;
