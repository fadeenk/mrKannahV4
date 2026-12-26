import { DataTexture, LinearFilter, NoColorSpace, RGBAFormat, UnsignedByteType } from "three";
import { atOnce, type Pieces } from "./pieces.ts";

const SIZE = 512;
export const MAP_SPAN = 1120;
export const MAP_CORNER = -MAP_SPAN / 2;
export const MAP_TOP = 220;
const CELL = MAP_SPAN / SIZE;

export const CITY_SUN = ((): readonly [number, number, number] => {
  const [x, y, z] = [0.8, 0.54, -0.27];
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
})();

export type Mass = { x0: number; x1: number; z0: number; z1: number; high: number };

function castOf(masses: readonly Mass[], to: readonly [number, number, number]): Float32Array {
  const out = new Float32Array(SIZE * SIZE);
  const [kx, kz] = [to[0] / to[1], to[2] / to[1]];
  const cell = (v: number): number => Math.max(0, Math.min(SIZE - 1, Math.floor((v - MAP_CORNER) / CELL)));
  for (const { x0, x1, z0, z1, high } of masses) {
    const [xs, zs] = [
      [x0, x1, x0 - kx * high, x1 - kx * high],
      [z0, z1, z0 - kz * high, z1 - kz * high],
    ];
    for (let z = cell(Math.min(...zs)); z <= cell(Math.max(...zs)); z++)
      for (let x = cell(Math.min(...xs)); x <= cell(Math.max(...xs)); x++) {
        const [px, pz] = [MAP_CORNER + (x + 0.5) * CELL, MAP_CORNER + (z + 0.5) * CELL];
        const [a, b, c, d] = [(x0 - px) / kx, (x1 - px) / kx, (z0 - pz) / kz, (z1 - pz) / kz];
        const [enter, leave] = [Math.max(Math.min(a, b), Math.min(c, d), 0), Math.min(Math.max(a, b), Math.max(c, d))];
        const i = z * SIZE + x;
        if (enter < leave) out[i] = Math.max(out[i], high - enter);
      }
  }
  return out;
}

export class HeightMap {
  private readonly heights = new Float32Array(SIZE * SIZE);
  private ours: readonly Float32Array[] = [];

  raise(x0: number, x1: number, z0: number, z1: number, height: number): void {
    const cell = (v: number): number => Math.max(0, Math.min(SIZE, Math.round((v - MAP_CORNER) / CELL)));
    const [cx0, cx1, cz0, cz1] = [cell(x0), cell(x1), cell(z0), cell(z1)];
    for (let z = cz0; z < cz1; z++)
      for (let x = cx0; x < cx1; x++) {
        const i = z * SIZE + x;
        if (height > this.heights[i]) this.heights[i] = height;
      }
  }

  addOurs(masses: readonly Mass[], lights: readonly (readonly [number, number, number])[]): void {
    this.ours = lights.map((to) => castOf(masses, to));
  }

  heightAt(x: number, z: number): number {
    const [cx, cz] = [Math.floor((x - MAP_CORNER) / CELL), Math.floor((z - MAP_CORNER) / CELL)];
    return cx < 0 || cz < 0 || cx >= SIZE || cz >= SIZE ? 0 : this.heights[cz * SIZE + cx];
  }

  private *shadows(): Pieces<Float32Array> {
    const out = new Float32Array(SIZE * SIZE);
    const { heights } = this;
    const [sx, sy, sz] = CITY_SUN;
    const byX = Math.abs(sx) > Math.abs(sz);
    const [main, side] = byX ? [sx, sz] : [sz, sx];
    const [stepMain, stepSide] = byX ? [1, SIZE] : [SIZE, 1];
    const way = Math.sign(main);
    const drift = side / Math.abs(main);
    const drop = (sy / Math.abs(main)) * CELL;
    for (let k = 1; k < SIZE; k++) {
      if (k % 128 === 0) yield;
      const line = (main > 0 ? SIZE - 1 - k : k) * stepMain;
      const next = line + way * stepMain;
      for (let b = 0; b < SIZE; b++) {
        const from = Math.max(0, Math.min(SIZE - 1.001, b + drift));
        const i = Math.floor(from);
        const [p, q] = [next + i * stepSide, next + (i + 1) * stepSide];
        const near = Math.max(out[p], heights[p]);
        out[line + b * stepSide] = Math.max(0, near + (Math.max(out[q], heights[q]) - near) * (from - i) - drop);
      }
    }
    return out;
  }

  private crowding(radius: number): Float32Array {
    const pass = (from: Float32Array, step: number, line: number): Float32Array => {
      const out = new Float32Array(SIZE * SIZE);
      const wide = radius * 2 + 1;
      for (let a = 0; a < SIZE; a++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) sum += from[a * line + Math.max(0, Math.min(SIZE - 1, k)) * step];
        for (let b = 0; b < SIZE; b++) {
          out[a * line + b * step] = sum / wide;
          sum += from[a * line + Math.min(SIZE - 1, b + radius + 1) * step] - from[a * line + Math.max(0, b - radius) * step];
        }
      }
      return out;
    };
    return pass(pass(this.heights, 1, SIZE), SIZE, 1);
  }

  *pieces(): Pieces<DataTexture> {
    const shade = yield* this.shadows();
    yield;
    const crowd = this.crowding(5);
    yield;
    const data = new Uint8Array(SIZE * SIZE * 4);
    for (let i = 0; i < shade.length; i++) {
      data[i * 4] = Math.min(255, (shade[i] / MAP_TOP) * 255);
      data[i * 4 + 1] = Math.min(255, (crowd[i] / MAP_TOP) * 255);
      for (const [k, cast] of this.ours.entries()) data[i * 4 + 2 + k] = Math.min(255, (cast[i] / MAP_TOP) * 255);
    }
    const t = new DataTexture(data, SIZE, SIZE, RGBAFormat, UnsignedByteType);
    t.name = "city map";
    t.colorSpace = NoColorSpace;
    t.magFilter = t.minFilter = LinearFilter;
    t.needsUpdate = true;
    return t;
  }

  texture(): DataTexture {
    return atOnce(this.pieces());
  }
}
