import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  NoColorSpace,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
} from "three";
import { random } from "./random.ts";

/** Pictures made at the start, so that the city costs no download. */

export const PICTURE = 256;

function picture(data: Uint8Array, name: string): DataTexture {
  const t = new DataTexture(data, PICTURE, PICTURE, RGBAFormat, UnsignedByteType);
  t.name = name;
  t.colorSpace = NoColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  t.magFilter = LinearFilter;
  t.minFilter = LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Tiling value noise with `cells` cells over the picture. */
function layer(cells: number, rnd: () => number): Float32Array {
  const table = Float32Array.from({ length: cells * cells }, rnd);
  const out = new Float32Array(PICTURE * PICTURE);
  const step = cells / PICTURE;
  for (let y = 0; y < PICTURE; y++) {
    const fy = y * step;
    const iy = Math.floor(fy);
    const ty = fy - iy;
    const sy = ty * ty * (3 - 2 * ty);
    const [r0, r1] = [iy * cells, ((iy + 1) % cells) * cells];
    for (let x = 0; x < PICTURE; x++) {
      const fx = x * step;
      const ix = Math.floor(fx);
      const tx = fx - ix;
      const sx = tx * tx * (3 - 2 * tx);
      const next = (ix + 1) % cells;
      const a = table[r0 + ix] + (table[r0 + next] - table[r0 + ix]) * sx;
      const b = table[r1 + ix] + (table[r1 + next] - table[r1 + ix]) * sx;
      out[y * PICTURE + x] = a + (b - a) * sy;
    }
  }
  return out;
}

/** R: large soft billows, G: finer billows, B: thin wisps, A: fine grain. Each covers 0 to 1 and tiles. */
export function cloudPicture(): DataTexture {
  const rnd = random(311);
  const billows = (cells: readonly number[], gain: number): Float32Array => {
    const layers = cells.map((c) => layer(c, rnd));
    const out = new Float32Array(PICTURE * PICTURE);
    let low = Infinity;
    let high = -Infinity;
    for (let i = 0; i < out.length; i++) {
      let sum = 0;
      let power = 1;
      for (const l of layers) {
        sum += l[i] * power;
        power *= gain;
      }
      out[i] = sum;
      low = Math.min(low, sum);
      high = Math.max(high, sum);
    }
    for (let i = 0; i < out.length; i++) out[i] = (out[i] - low) / (high - low);
    return out;
  };
  const large = billows([4, 8, 16, 32], 0.52);
  const fine = billows([12, 24, 48, 96], 0.58);
  const ridge = billows([6, 12, 24, 48], 0.55);
  const grain = billows([64, 128], 0.7);
  const data = new Uint8Array(PICTURE * PICTURE * 4);
  for (let i = 0; i < large.length; i++) {
    data[i * 4] = large[i] * 255;
    data[i * 4 + 1] = fine[i] * 255;
    data[i * 4 + 2] = (1 - Math.abs(ridge[i] * 2 - 1)) ** 2 * 255;
    data[i * 4 + 3] = grain[i] * 255;
  }
  return picture(data, "clouds");
}

/**
 * One texel for each window of a facade: how bright its room is, for homes (R), offices that light whole floors
 * (G) and late buildings (B), and a number of its own (A). Its smaller mip levels hold the average, so a far
 * facade glows evenly where single windows would flicker.
 */
export function roomPicture(): DataTexture {
  const rnd = random(907);
  const data = new Uint8Array(PICTURE * PICTURE * 4);
  for (let y = 0; y < PICTURE; y++) {
    let busy = 0;
    let left = 0;
    let level = 0;
    for (let x = 0; x < PICTURE; x++) {
      if (left-- <= 0) {
        left = 3 + Math.floor(rnd() * 14);
        busy = rnd() < 0.42 ? 1 : 0;
        level = 0.45 + rnd() * 0.4;
      }
      const o = (y * PICTURE + x) * 4;
      const home = rnd() < 0.36 ? 0.22 + rnd() ** 1.7 * 0.78 : 0;
      const office = busy && rnd() < 0.93 ? level + rnd() * 0.15 : rnd() < 0.05 ? 0.4 : 0;
      const late = rnd() < 0.13 ? 0.3 + rnd() * 0.7 : 0;
      data[o] = home * 255;
      data[o + 1] = office * 255;
      data[o + 2] = late * 255;
      data[o + 3] = rnd() * 255;
    }
  }
  return picture(data, "rooms");
}
