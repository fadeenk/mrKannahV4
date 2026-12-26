import { ClampToEdgeWrapping, Color, DataTexture, DataUtils, HalfFloatType, LinearFilter, NoColorSpace, RGBAFormat, Vector3 } from "three";
import { atan, cameraPosition, exp, float, max, smoothstep, step, texture, uniform, vec2, vec3 } from "three/tsl";
import type { Node } from "three/webgpu";
import type { Levels } from "../render/levels";
import { LANDMARKS, RAIL_EYE, standOf, STREET_Y } from "./layout.ts";

type F = Node<"float">;
type V3 = Node<"vec3">;

/**
 * The light of the row as one small picture along the horizon, for everything that mirrors it: colour in rgb, and in
 * a how high it reaches. Written on the processor, so that a hundred materials can read what the ball shows.
 */

/** Texels over the half circle before the house. */
const SIZE = 64;
/** The row stands about here, metres from the window. */
const ROW_AT = 410;
/** Metres that a full alpha stands for. */
const TALLEST = 200;

/** Mean light of each landmark at night over its whole front, linear. The ball writes its own. */
export const SHINE: Readonly<Record<string, readonly [number, number, number]>> = {
  "gold-hotel": [0.34, 0.13, 0.045],
  pyramid: [0.12, 0.13, 0.16],
  castle: [0.3, 0.17, 0.1],
  "little-manhattan": [0.28, 0.17, 0.09],
  "curved-pair": [0.2, 0.13, 0.07],
  "green-slab": [0.05, 0.34, 0.19],
  "twin-glass": [0.2, 0.14, 0.08],
  eiffel: [0.8, 0.42, 0.14],
  "lake-hotel": [0.3, 0.2, 0.11],
  fountains: [0.6, 0.39, 0.2],
  "roman-hotel": [0.3, 0.22, 0.14],
  wheel: [0.46, 0.17, 0.66],
  "campanile-hotel": [0.3, 0.22, 0.14],
  sphere: [0, 0, 0],
  "bronze-pair": [0.22, 0.12, 0.06],
  "red-glass": [0.55, 0.05, 0.04],
  "blue-glass": [0.13, 0.17, 0.34],
  "tall-tower": [0.24, 0.18, 0.38],
};
const PLAIN = [0.25, 0.17, 0.1] as const;

/** Radians to the visitor's left at the middle of a texel. */
const turnOf = (i: number): number => ((i + 0.5) / SIZE - 0.5) * Math.PI;

type Place = { id: string; share: Float32Array; high: number };

/** How much of each texel a landmark fills, from the rail. */
function places(): Place[] {
  return LANDMARKS.map(({ id }) => {
    const { x, z, wide, high } = standOf(id);
    const [dx, dz] = [x - RAIL_EYE[0], z - RAIL_EYE[2]];
    const middle = Math.atan2(dx, dz);
    const half = Math.atan(wide / 2 / Math.hypot(dx, dz));
    const soft = Math.PI / SIZE / 2;
    const share = Float32Array.from({ length: SIZE }, (_, i) => Math.min(1, Math.max(0, (half + soft - Math.abs(turnOf(i) - middle)) / (soft * 2))));
    return { id, share, high };
  });
}

export class StripBand {
  readonly picture: DataTexture;
  /** Mean light of the whole row, for a wall that looks at all of it. */
  readonly mean = uniform(new Vector3());
  private readonly data = new Uint16Array(SIZE * 4);
  private readonly places = places();
  private readonly last = new Color(-1, -1, -1);

  constructor() {
    this.picture = new DataTexture(this.data, SIZE, 1, RGBAFormat, HalfFloatType);
    this.picture.name = "light of the row";
    this.picture.colorSpace = NoColorSpace;
    this.picture.magFilter = this.picture.minFilter = LinearFilter;
    this.picture.wrapS = this.picture.wrapT = ClampToEdgeWrapping;
  }

  /** Light at a texel for a colour of the ball: what stands there shares it by its height. */
  private at(i: number, ball: Color): [number, number, number, number] {
    const sum: [number, number, number, number] = [0, 0, 0, 0];
    let weight = 0;
    for (const { id, share, high } of this.places) {
      if (share[i] === 0) continue;
      const w = share[i] * high;
      const [r, g, b] = id === "sphere" ? [ball.r, ball.g, ball.b] : (SHINE[id] ?? PLAIN);
      sum[0] += r * w;
      sum[1] += g * w;
      sum[2] += b * w;
      weight += w;
      sum[3] = Math.max(sum[3], share[i] * high);
    }
    // Two landmarks before each other shine as one, and half a landmark shines half.
    const full = weight === 0 ? 0 : Math.min(1, weight / sum[3]) / weight;
    return [sum[0] * full, sum[1] * full, sum[2] * full, sum[3]];
  }

  /** Once per frame. The picture goes to the card only when the ball has changed. */
  update(ball: Color): void {
    const { last } = this;
    if (Math.abs(ball.r - last.r) + Math.abs(ball.g - last.g) + Math.abs(ball.b - last.b) < 0.002) return;
    last.copy(ball);
    const mean = this.mean.value.set(0, 0, 0);
    for (let i = 0; i < SIZE; i++) {
      const [r, g, b, high] = this.at(i, ball);
      this.data[i * 4] = DataUtils.toHalfFloat(r);
      this.data[i * 4 + 1] = DataUtils.toHalfFloat(g);
      this.data[i * 4 + 2] = DataUtils.toHalfFloat(b);
      this.data[i * 4 + 3] = DataUtils.toHalfFloat(high / TALLEST);
      // A wall that faces the row gets most from what stands straight before it.
      const facing = (Math.cos(turnOf(i)) * high) / TALLEST;
      mean.x += r * facing;
      mean.y += g * facing;
      mean.z += b * facing;
    }
    mean.multiplyScalar(8 / SIZE);
    this.picture.needsUpdate = true;
  }

  dispose(): void {
    this.picture.dispose();
  }
}

const known = new WeakMap<Levels, StripBand>();

/** The one band of a world. */
export function bandOf(levels: Levels): StripBand {
  const band = known.get(levels) ?? new StripBand();
  known.set(levels, band);
  return band;
}

/**
 * What a rough wet surface at `from` mirrors of the row along `ray`: the picture, drawn out up and down. `long` is how
 * far beyond its own height a light still reaches, as a share of that height.
 */
export function rowAlong(levels: Levels, from: V3, ray: V3, long: F | number): V3 {
  const reach = float(ROW_AT).sub(from.z).div(max(ray.z, 0.02)).toVar();
  const lights = texture(bandOf(levels).picture, vec2(acrossRow(from, ray), 0.5)).level(float(0)).toVar();
  const high = from.y.add(ray.y.mul(reach)).sub(STREET_Y).toVar();
  const top = lights.a.mul(TALLEST).max(1).toVar();
  const over = high.sub(top.mul(0.7)).max(0).div(top.mul(long));
  return lights.rgb.mul(exp(over.negate())).mul(smoothstep(-6, 4, high)).mul(step(0.02, ray.z));
}

/** Where a ray meets the row, as a place across the picture. */
export const acrossRow = (from: V3, ray: V3): F => {
  const reach = float(ROW_AT).sub(from.z).div(max(ray.z, 0.02));
  return atan(from.x.add(ray.x.mul(reach)).sub(RAIL_EYE[0]), float(ROW_AT - RAIL_EYE[2])).div(Math.PI).add(0.5);
};

/** The row in a drop on the window: a drop is a small lens that shows all before the house upside down. `off` is the place in the drop, -1 to 1. */
export function rowInDrop(levels: Levels, at: V3, off: Node<"vec2">): V3 {
  const ray = at.sub(cameraPosition).normalize();
  const bent = vec3(ray.x.mul(0.6).sub(off.x.mul(0.9)), off.y.negate().mul(0.8).add(-0.05), 1).normalize();
  return rowAlong(levels, at, bent, 0.5).mul(0.8);
}

/** The faint light of the row on a surface that looks at it, in the unit of the light maps, before anything shades it. */
export const rowLight = (levels: Levels, n: V3): V3 =>
  vec3(bandOf(levels).mean).mul(max(n.z.add(n.y.mul(0.08)), 0)).mul(levels.night).mul(0.2);
