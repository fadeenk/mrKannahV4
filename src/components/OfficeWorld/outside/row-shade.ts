import { DataTexture, LinearFilter, NoColorSpace, RGBAFormat, UnsignedByteType } from "three";
import type { Footprint } from "./facade-writer.ts";
import { standOf } from "./layout.ts";

const CELL = 2;
export const SHADE = { x0: -448, z0: 336, wide: 448, deep: 80, cell: CELL, top: 200 } as const;
export const SUN = [0.8, 0.52, -0.3] as const;

export class RowShade {
  readonly heights = new Float32Array(SHADE.wide * SHADE.deep);
  private readonly source = new Int32Array(SHADE.deep);
  private readonly share = new Float32Array(SHADE.deep);

  private raise(x: number, z: number, high: number): void {
    const i = Math.floor((x - SHADE.x0) / CELL);
    const j = Math.floor((z - SHADE.z0) / CELL);
    if (i < 0 || j < 0 || i >= SHADE.wide || j >= SHADE.deep) return;
    const k = j * SHADE.wide + i;
    if (high > this.heights[k]) this.heights[k] = high;
  }

  add(standing: readonly Footprint[], turned: (x: number) => number): void {
    for (const { corners, high } of standing) {
      const [a, b, c, d] = corners;
      const across = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.4));
      const deep = Math.max(1, Math.ceil(Math.hypot(d[0] - a[0], d[1] - a[1]) / 1.4));
      for (let i = 0; i <= across; i++) {
        const s = i / across;
        const x0 = a[0] + (b[0] - a[0]) * s;
        const z0 = a[1] + (b[1] - a[1]) * s;
        const dx = (d[0] + (c[0] - d[0]) * s - x0) / deep;
        const dz = (d[1] + (c[1] - d[1]) * s - z0) / deep;
        for (let j = 0; j <= deep; j++) this.raise(turned(x0 + dx * j), z0 + dz * j, high);
      }
    }
  }

  addKeys(): void {
    const over = (id: string, high: (dx: number, dz: number) => number): void => {
      const { x, z, wide, high: top } = standOf(id);
      const half = wide / 2;
      for (let dz = -half; dz <= half; dz += CELL)
        for (let dx = -half; dx <= half; dx += CELL) this.raise(x + dx, z + dz, top * high(dx / half, dz / half));
    };
    over("pyramid", (dx, dz) => 1 - Math.max(Math.abs(dx), Math.abs(dz)));
    over("sphere", (dx, dz) => {
      const off = dx * dx + dz * dz;
      return off < 1 ? 0.3 + 0.7 * Math.sqrt(1 - off) : 0;
    });
  }

  shadows(): Float32Array {
    const { wide, deep } = SHADE;
    const { heights } = this;
    const out = new Float32Array(wide * deep);
    const drop = (SUN[1] / SUN[0]) * CELL;
    for (let j = 0; j < deep; j++) {
      const from = Math.max(0, Math.min(deep - 1.001, j + SUN[2] / SUN[0]));
      this.source[j] = Math.floor(from) * wide + 1;
      this.share[j] = from - Math.floor(from);
    }
    for (let i = wide - 2; i >= 0; i--)
      for (let j = 0; j < deep; j++) {
        const p = this.source[j] + i;
        const q = p + wide;
        const one = out[p] > heights[p] ? out[p] : heights[p];
        const two = out[q] > heights[q] ? out[q] : heights[q];
        const high = one + (two - one) * this.share[j] - drop;
        if (high > 0) out[j * wide + i] = high;
      }
    return out;
  }

  texture(): DataTexture {
    const shade = this.shadows();
    const { heights } = this;
    const data = new Uint8ClampedArray(shade.length * 4);
    const scale = 255 / SHADE.top;
    for (let i = 0; i < shade.length; i++) {
      data[i * 4] = shade[i] * scale;
      data[i * 4 + 1] = heights[i] * scale;
    }
    const t = new DataTexture(new Uint8Array(data.buffer), SHADE.wide, SHADE.deep, RGBAFormat, UnsignedByteType);
    t.name = "row from above";
    t.colorSpace = NoColorSpace;
    t.magFilter = t.minFilter = LinearFilter;
    t.needsUpdate = true;
    return t;
  }
}
