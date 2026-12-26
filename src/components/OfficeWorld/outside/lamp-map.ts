import { DataTexture, LinearFilter, NoColorSpace, RGBAFormat, UnsignedByteType } from "three";

/** Light of many small lamps, seen from above: painted once at the start, so that a surface asks one picture for all of them. */

/** The brightest value that a full byte stands for. The square root is stored. */
export const LAMP_TOP = 3;

export type Lamp = {
  x: number;
  z: number;
  /** The wall it hangs on faces this way; behind the wall it stays dark. Leave both out for a lamp that shines all round. */
  nx?: number;
  nz?: number;
  color: readonly [number, number, number];
  power: number;
  /** Metres to the edge of its light. */
  reach: number;
  /** Metres over the ground of a lamp that hangs free: the light under it falls off as real light does. */
  hang?: number;
  /** 0 for light from the ground, as of a pool, 1 for a lamp at the height of a door. */
  high: number;
  /** Half sizes of a lamp that is a lit surface. */
  halfX?: number;
  halfZ?: number;
};

export type LampArea = { x0: number; z0: number; span: number; size: number };

/** The lots before the balcony, where one sees single lamps. */
export const HOMES: LampArea = { x0: -196, z0: -56, span: 384, size: 768 };
/** The same lots for the street lamps: their pools are wide, so fewer points hold them. */
export const NEAR_STREETS: LampArea = { ...HOMES, size: 512 };
/** Street lamps of the whole quarter. */
export const STREETS: LampArea = { x0: -560, z0: -560, span: 1120, size: 448 };

/** Light that a lamp throws on the ground (px, pz) metres from it. */
export function lightOf({ nx = 0, nz = 0, power, reach, hang, halfX = 0, halfZ = 0 }: Lamp, px: number, pz: number): number {
  const [dx, dz] = [Math.max(0, Math.abs(px) - halfX), Math.max(0, Math.abs(pz) - halfZ)];
  const away = Math.hypot(dx, dz) / reach;
  if (away >= 1) return 0;
  if (hang) return power * (1 + ((away * reach) / hang) ** 2) ** -1.5 * (1 - away * away) ** 2;
  const t = 1 - away;
  const value = power * t * t * (0.35 + 0.65 * t * t);
  if (nx === 0 && nz === 0) return value;
  // A lamp on a wall shines on what lies before the wall.
  return value * Math.max(0, Math.min(1, (px * nx + pz * nz + 0.3) / 0.4));
}

/** Steps of the light of a lamp from its middle to its edge, by the square of the distance. */
const PROFILE = 2048;
const profiles = new Map<string, Float32Array>();
function profile(power: number, reach: number, hang?: number): Float32Array {
  const key = `${power} ${reach} ${hang}`;
  const found = profiles.get(key);
  if (found) return found;
  const made = Float32Array.from({ length: PROFILE + 1 }, (_, i) => lightOf({ x: 0, z: 0, color: [1, 1, 1], power, reach, hang, high: 1 }, Math.sqrt(i / PROFILE) * reach, 0));
  profiles.set(key, made);
  return made;
}

export class LampMap {
  private readonly light: Float32Array;

  readonly area: LampArea;

  constructor(area: LampArea) {
    this.area = area;
    this.light = new Float32Array(area.size * area.size * 4);
  }

  add(lamp: Lamp): void {
    const { light, area } = this;
    const { x, z, nx = 0, nz = 0, color, power, reach, hang, high, halfX = 0, halfZ = 0 } = lamp;
    const { x0, z0, span, size } = area;
    const scale = size / span;
    const [cx, cz] = [(x - x0) * scale - 0.5, (z - z0) * scale - 0.5];
    const [i0, i1] = [Math.max(0, Math.ceil(cx - (reach + halfX) * scale)), Math.min(size - 1, Math.floor(cx + (reach + halfX) * scale))];
    const [k0, k1] = [Math.max(0, Math.ceil(cz - (reach + halfZ) * scale)), Math.min(size - 1, Math.floor(cz + (reach + halfZ) * scale))];
    // The same as `lightOf`, from a table: this runs for a million points while the page loads.
    const table = profile(power, reach, hang);
    const step = PROFILE / (reach * reach);
    const onWall = !hang && (nx !== 0 || nz !== 0);
    const [r, g, b] = color;
    const up = (r + g + b) * high;
    for (let k = k0; k <= k1; k++) {
      const pz = (k - cz) / scale;
      const dz = Math.max(0, Math.abs(pz) - halfZ);
      for (let i = i0, o = (k * size + i0) * 4; i <= i1; i++, o += 4) {
        const px = (i - cx) / scale;
        const dx = Math.max(0, Math.abs(px) - halfX);
        const place = ((dx * dx + dz * dz) * step + 0.5) | 0;
        if (place >= PROFILE) continue;
        const value = onWall ? table[place] * Math.max(0, Math.min(1, (px * nx + pz * nz + 0.3) / 0.4)) : table[place];
        if (value === 0) continue;
        light[o] += value * r;
        light[o + 1] += value * g;
        light[o + 2] += value * b;
        light[o + 3] += value * up;
      }
    }
  }

  /** RGB: the light. A: how high up it comes from. */
  texture(name: string): DataTexture {
    const { light, area } = this;
    const data = new Uint8Array(light.length);
    const full = 255 / Math.sqrt(LAMP_TOP);
    for (let o = 0; o < light.length; o += 4) {
      const [r, g, b] = [light[o], light[o + 1], light[o + 2]];
      const sum = r + g + b;
      if (sum <= 0) continue;
      data[o] = Math.min(255, Math.sqrt(r) * full);
      data[o + 1] = Math.min(255, Math.sqrt(g) * full);
      data[o + 2] = Math.min(255, Math.sqrt(b) * full);
      data[o + 3] = (light[o + 3] / sum) * 255;
    }
    const t = new DataTexture(data, area.size, area.size, RGBAFormat, UnsignedByteType);
    t.name = name;
    t.colorSpace = NoColorSpace;
    t.magFilter = t.minFilter = LinearFilter;
    t.needsUpdate = true;
    return t;
  }
}
