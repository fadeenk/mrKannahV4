import { DataTexture, LinearFilter, NoColorSpace, RedFormat, RepeatWrapping, UnsignedByteType } from "three";
import { random } from "./random.ts";

/** A map of whole heaps of cloud, seen from above: a sky made from noise alone breaks into scraps. */

/** Kilometres after which the map repeats, its pixels, and the squares that hold one heap at most. */
export const HEAPS_SPAN = 24;
const SIZE = 320;
const SQUARES = 5;
/** Share of the squares with a heap, and the smallest and largest heap: half its width in kilometres. */
const CROWD = 0.62;
const HALF = [0.55, 1.55] as const;

type Heap = { x: number; z: number; half: number };

/** Where the heaps are. Each keeps to its own square, so that two never melt into one bank. */
export function placeHeaps(): Heap[] {
  const rnd = random(5);
  const square = HEAPS_SPAN / SQUARES;
  const heaps: Heap[] = [];
  for (let j = 0; j < SQUARES; j++) {
    for (let i = 0; i < SQUARES; i++) {
      const [there, dx, dz, size] = [rnd(), rnd(), rnd(), rnd()];
      if (there > CROWD) continue;
      const half = HALF[0] + (HALF[1] - HALF[0]) * size ** 1.4;
      const room = square / 2 - half;
      heaps.push({ x: (i + 0.5) * square + (dx * 2 - 1) * room, z: (j + 0.5) * square + (dz * 2 - 1) * room, half });
    }
  }
  return heaps;
}

/** How high the clouds reach at each place, as a share of the layer: 0 where the sky is open. */
export function heapHeights(): Float32Array {
  const rnd = random(23);
  const high = new Float32Array(SIZE * SIZE);
  const texel = HEAPS_SPAN / SIZE;
  const dome = (x: number, z: number, r: number, top: number): void => {
    const [i0, i1] = [Math.floor((x - r) / texel), Math.ceil((x + r) / texel)];
    const [j0, j1] = [Math.floor((z - r) / texel), Math.ceil((z + r) / texel)];
    for (let j = j0; j <= j1; j++) {
      const dz = (j + 0.5) * texel - z;
      for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5) * texel - x;
        const d2 = (dx * dx + dz * dz) / (r * r);
        if (d2 >= 1) continue;
        const at = ((j + SIZE) % SIZE) * SIZE + ((i + SIZE) % SIZE);
        high[at] = Math.max(high[at], top * Math.sqrt(1 - d2));
      }
    }
  };
  for (const { x, z, half } of placeHeaps()) {
    const long = rnd() * Math.PI;
    const [c, s] = [Math.cos(long), Math.sin(long)];
    const tall = 0.3 + 0.62 * ((half - HALF[0]) / (HALF[1] - HALF[0]));
    // A wide low foot, and round heads on it that are highest in the middle.
    dome(x, z, half * 0.6, tall * 0.4);
    const heads = Math.round(9 + half * 9);
    for (let k = 0; k < heads; k++) {
      const away = Math.sqrt((k + 0.5) / heads) * 0.74;
      const turn = k * 2.4 + rnd() * 1.1;
      const [u, v] = [Math.cos(turn) * away * half, Math.sin(turn) * away * half * 0.62];
      const r = half * (0.17 + 0.2 * rnd()) * (1.25 - away * 0.6);
      dome(x + u * c - v * s, z + u * s + v * c, r, tall * (1 - away * away * 0.95) * (0.62 + 0.38 * rnd()));
    }
  }
  return high;
}

export function heapMap(): DataTexture {
  const data = new Uint8Array(SIZE * SIZE);
  heapHeights().forEach((h, i) => (data[i] = Math.round(Math.min(1, h) * 255)));
  const t = new DataTexture(data, SIZE, SIZE, RedFormat, UnsignedByteType);
  t.name = "cloud heaps";
  t.colorSpace = NoColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = t.minFilter = LinearFilter;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
}
