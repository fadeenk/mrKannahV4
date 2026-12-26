const STEP = 0x6d2b79f5;

/** Small repeatable generator: the same numbers from 0 to 1 for the same seed. `skip` starts after that many of them. */
export function random(seed: number, skip = 0): () => number {
  let s = (seed + Math.imul(skip, STEP)) >>> 0;
  return () => {
    s = (s + STEP) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
