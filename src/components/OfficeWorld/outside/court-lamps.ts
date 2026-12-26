import type { Lamp } from "./court-parts.ts";
import type { P3 } from "./court-writer.ts";

/**
 * The lamps of the Spanish court, sorted into cells of space. A pixel asks its cell which lamps reach it and works out
 * those alone, so many lamps cost no more than the few that are near.
 */

/** Edge of a cell, metres. */
export const CELL = 1.8;
/** Lamps that one cell can hold: two points of four numbers. The strongest stay. */
export const PER_CELL = 8;

export type LampCells = {
  min: P3;
  /** Cells along X, Y and Z. */
  count: P3;
  /** A picture of `count.x * count.z` by `count.y * 2` points: numbers of lamps from 1 on, 0 for none. */
  data: Uint8Array;
  wide: number;
  high: number;
  /** Most lamps that any cell asked for. */
  most: number;
};

export function sortLamps(lamps: readonly Lamp[]): LampCells {
  const low = [0, 1, 2].map((k) => Math.min(...lamps.map(({ at, reach }) => at[k] - reach)));
  const top = [0, 1, 2].map((k) => Math.max(...lamps.map(({ at, reach }) => at[k] + reach)));
  const count = [0, 1, 2].map((k) => Math.max(1, Math.ceil((top[k] - low[k]) / CELL)));
  const [wide, high] = [count[0] * count[2], count[1] * 2];
  const data = new Uint8Array(wide * high * 4);
  const held = Array.from({ length: count[0] * count[1] * count[2] }, (): { n: number; light: number }[] => []);
  lamps.forEach(({ at, power, reach }, n) => {
    const [from, to] = [-1, 1].map((s) => at.map((v, k) => Math.max(0, Math.min(count[k] - 1, Math.floor((v + s * reach - low[k]) / CELL)))));
    for (let y = from[1]; y <= to[1]; y++)
      for (let z = from[2]; z <= to[2]; z++)
        for (let x = from[0]; x <= to[0]; x++) {
          // The nearest place of the cell to the lamp decides, or the corners of its box would fill cells for nothing.
          const away = [x, y, z].reduce((sum, c, k) => {
            const near = Math.max(low[k] + c * CELL, Math.min(low[k] + (c + 1) * CELL, at[k]));
            return sum + (near - at[k]) ** 2;
          }, 0);
          if (away >= reach * reach) continue;
          held[(y * count[2] + z) * count[0] + x].push({ n, light: (power * (1 - Math.sqrt(away) / reach) ** 2) / (away + 0.3) });
        }
  });
  held.forEach((found, cell) => {
    const y = Math.floor(cell / wide);
    found.sort((a, b) => b.light - a.light);
    found.slice(0, PER_CELL).forEach(({ n }, slot) => {
      data[((y + (slot > 3 ? count[1] : 0)) * wide + (cell % wide)) * 4 + (slot % 4)] = n + 1;
    });
  });
  return { min: low as unknown as P3, count: count as unknown as P3, data, wide, high, most: Math.max(...held.map(({ length }) => length)) };
}
