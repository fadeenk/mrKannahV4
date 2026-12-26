import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, MathUtils, NoColorSpace, RepeatWrapping, RGBAFormat, UnsignedByteType, type TextureDataType } from "three";
import { atan, clamp, exp, float, If, max, mix, smoothstep, texture, vec2, vec3 } from "three/tsl";
import type { Node, Texture } from "three/webgpu";
import { DIRECTION } from "./layout.ts";
import { random } from "./random.ts";

/**
 * The mountains behind the row, painted into the sky. Three ranges as `[degrees to the visitor's left, degrees up]`, for
 * DIRECTION 1. The high parts follow terrain data of the U.S. Geological Survey (3DEP, SRTM, GMTED2010), each stretched
 * and moved on its own to where the gaps of the row need it: together they stand in no real place. The low hills behind
 * the house are made up. The last point leads on to the first one.
 */
type Outline = readonly (readonly [number, number])[];

const NEAR: Outline = [
  [-142, 0.092], [-103, 0.414], [-77.5, 1.046], [-51, 0.966], [-47.5, 1.391], [-44.5, 1.184], [-44, 1.438], [-41.5, 1.552], [-29.5, 1.334],
  [-27.5, 0.908], [-2, 0.701], [11.5, 1.621], [12.5, 1.104], [15.5, 1.288], [18, 0.575], [30, 0], [100, 0], [111, 0.161], [125, 0.345],
  [136, 0.23], [148, 0.391], [161, 0.207], [173, 0.368], [186, 0.23], [198, 0.345], [210, 0.172],
];
const MIDDLE: Outline = [
  [-107, 3.519], [-105.5, 2.533], [-102.5, 2.771], [-101.5, 1.904], [-96.5, 1.037], [-85.5, 0.374], [-65, 1.343], [-63, 1.938],
  [-59, 2.193], [-56, 3.723], [-54, 3.791], [-52.5, 2.941], [-51, 3.859], [-48.5, 3.961], [-47, 4.811], [-45, 3.774], [-42.5, 4.93],
  [-41.5, 4.539], [-41, 3.774], [-38.5, 3.128], [-36.5, 4.148], [-36, 3.519], [-34.5, 2.788], [-32.5, 2.805], [-31, 2.278], [-27.5, 2.652],
  [-26.5, 2.006], [-25, 2.108], [-22.5, 3.23], [-13.5, 3.536], [-10, 3.162], [-5.5, 2.057], [-3, 2.312], [-0.5, 1.751], [5.5, 2.924],
  [8.5, 2.601], [10.5, 1.802], [14, 2.091], [15, 1.615], [19.5, 1.649], [21.5, 2.193], [25.5, 2.278], [26, 1.921], [31, 2.465], [34, 1.802],
  [40, 2.176], [41.5, 1.649], [45, 1.445], [46.5, 2.244], [49, 1.088], [53, 1.887], [65, 0], [103, 0], [117, 0.374], [130, 0.578],
  [143, 0.459], [155, 0.714], [168, 0.51], [179, 0.799], [191, 0.68], [203, 1.054], [214, 0.884], [225, 1.445], [235, 1.615], [244, 2.55],
];
const FAR: Outline = [
  [-47, 3.587], [-43.5, 4.284], [-42, 3.859], [-38, 3.791], [-28, 0.952], [-18, 0.612], [-6, 1.734], [4.5, 3.706], [6, 3.485], [8.5, 4.097],
  [10, 3.74], [14, 5.151], [15, 4.709], [16, 5.219], [19.5, 5.44], [21, 4.811], [22, 5.151], [24, 4.675], [26, 4.743], [30.5, 3.791],
  [32.5, 4.25], [40, 4.029], [42.5, 4.403], [44, 3.893], [45.5, 4.063], [49, 3.383], [53, 3.876], [60, 3.281], [64.5, 4.879], [67, 4.692],
  [71.5, 3.026], [75.5, 2.397], [78.5, 2.261], [86, 2.907], [91, 2.55], [98.5, 1.275], [105.5, 0.935], [113, 1.632], [118, 1.19],
  [126, 1.496], [135, 1.054], [146, 1.36], [158, 0.935], [169, 1.19], [180, 0.85], [193, 1.054], [205, 0.68], [218, 0.782], [231, 0.476],
  [245, 0.272], [259, 0], [288, 0],
];

type Range = {
  line: Outline;
  /** Degrees from one large spur to the next at the foot. */
  spurs: number;
};

/** From the nearest to the farthest. */
const RANGES: readonly Range[] = [
  { line: NEAR, spurs: 3.1 },
  { line: MIDDLE, spurs: 3.4 },
  { line: FAR, spurs: 2.6 },
];

/** Columns of the pictures, all around, and how many degrees one is wide in the part that shows from the balcony. */
const WIDE = 1536;
const COLUMN = 200 / 1024;
/** That part, degrees to each side. Behind it a column is wider, so that all of them together close the circle. */
const SIDE = 98;
const BACK = ((WIDE * COLUMN) / 2 - SIDE) / (180 - SIDE);
/** Behind the house one side goes over into the other between these degrees to the left, so that both ends meet. */
const JOIN = [150, 210] as const;
/** Rows of the picture of the slopes, from the foot to the crest, and steps of the ground from the front to the crest. */
const ROWS = 44;
const STEPS = 32;
/** Toward the sun of the row: left, up, and back to the viewer. */
const SUN = [0.8, 0.5, 0.33] as const;

/**
 * Where a direction, so many degrees to the visitor's left, stands in the pictures, 0 to 1. `withMountains` does the same
 * in the shader.
 */
export function placeOf(az: number): number {
  const past = Math.max(Math.abs(az) - SIDE, 0);
  return (az + Math.sign(az) * past * (BACK - 1)) / (WIDE * COLUMN) + 0.5;
}

/** The direction in the middle of a column, degrees to the visitor's left. */
function directionOf(column: number): number {
  const at = (column + 0.5 - WIDE / 2) * COLUMN;
  const past = Math.max(Math.abs(at) - SIDE, 0);
  return at + Math.sign(at) * past * (1 / BACK - 1);
}

function heightAt(line: Outline, az: number): number {
  const at = MathUtils.euclideanModulo(az - line[0][0], 360) + line[0][0];
  const i = line.findIndex(([a]) => a > at);
  const [a0, h0] = line[(i < 0 ? line.length : i) - 1];
  const [a1, h1] = i < 0 ? [line[0][0] + 360, line[0][1]] : line[i];
  return h0 + ((h1 - h0) * (at - a0)) / (a1 - a0);
}

/** Makes something that goes on for ever along the horizon come back to its start after one turn. */
function around(value: (az: number) => number): (az: number) => number {
  return (az) => {
    const left = az < 0 ? az + 360 : az;
    if (left <= JOIN[0] || left >= JOIN[1]) return value(az);
    return MathUtils.lerp(value(left), value(left - 360), MathUtils.smoothstep(left, ...JOIN));
  };
}

/** Smooth noise over a plane, 0 to 1. */
function smoothNoise(seed: number): (x: number, y: number) => number {
  const rnd = random(seed);
  const table = Float32Array.from({ length: 4096 }, rnd);
  return (x, y) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const u = x - i;
    const v = y - j;
    const s = u * u * (3 - 2 * u);
    const at = i * 73 + j * 1291;
    const a = table[at & 4095];
    const b = table[(at + 1291) & 4095];
    const low = a + (table[(at + 73) & 4095] - a) * s;
    const high = b + (table[(at + 1364) & 4095] - b) * s;
    return low + (high - low) * v * v * (3 - 2 * v);
  };
}

export type Mountains = {
  /** Degrees over the horizon of the near, middle and far crest. */
  crests: DataTexture;
  /** How much each range is in the sun, from its foot up to its crest. */
  slopes: DataTexture;
};

/** Height of the crest of a range, degrees, for a direction so many degrees to the visitor's left. */
export function crestAt(range: number, az: number): number {
  return heightAt(RANGES[range].line, DIRECTION * az);
}

/** The ground of one range as the eye sees it: its crest, and the light on it at each height below. */
function paintRange(range: number): { crest: Float32Array; light: Float32Array } {
  const noise = smoothNoise(41 + range);
  const { spurs } = RANGES[range];
  const directions = Float64Array.from({ length: WIDE }, (_, i) => directionOf(i));
  const ridge = (x: number, y: number): number => 1 - Math.abs(2 * noise(x, y) - 1);
  const teeth = around((az) => (ridge(az * 0.42, 3.5) - 0.5) * 0.4 + (ridge(az * 1.3, 9.5) - 0.5) * 0.3 + (noise(az * 4.1, 17.5) - 0.5) * 0.12);
  const crest = Float32Array.from(directions, (az) => {
    const h = crestAt(range, az);
    return Math.max(0, h + teeth(az) * Math.min(1, h * 0.7));
  });
  // Height of the ground in degrees, from the front (k = 0) back to the crest. Spurs run down from it and split on their way.
  const ground = new Float32Array(WIDE * (STEPS + 1));
  for (let k = 0; k <= STEPS; k++) {
    const back = k / STEPS;
    const front = 1 - back;
    const wall = around((az) => {
      const bend = (noise(az * 0.7 + 40, back * 2.3) - 0.5) * 2.2 * front;
      const u = (az + bend) / spurs;
      return ridge(u, 5 + back * 0.7) * 0.6 + ridge(u * 2.3 + 7, 21 + back * 1.6) * 0.28 + ridge(u * 5.7 + 3, 63 + back * 4) * 0.12;
    });
    for (let i = 0; i < WIDE; i++)
      ground[k * WIDE + i] = crest[i] * back ** 0.85 * (1 - (1 - wall(directions[i])) * 0.95 * Math.min(1, front * 2.6) * (1 - front * 0.35));
  }
  const light = new Float32Array(WIDE * ROWS);
  const DEPTH = 7;
  for (let i = 0; i < WIDE; i++) {
    const a = (i + WIDE - 1) % WIDE;
    const b = (i + 1) % WIDE;
    const apart = MathUtils.euclideanModulo(directions[b] - directions[a], 360);
    let filled = 0;
    let last = 0.5;
    for (let k = 1; k <= STEPS; k++) {
      const here = ground[k * WIDE + i];
      const before = ground[(k - 1) * WIDE + i];
      const left = ((ground[k * WIDE + a] - ground[k * WIDE + b]) / apart) * 1.5;
      const front = ((here - before) / (DEPTH / STEPS)) * 1.5;
      const lit = (left * SUN[0] + SUN[1] + front * SUN[2]) / Math.sqrt(1 + left * left + front * front);
      // What is lower than the ground before it stays hidden.
      const row = Math.min(ROWS, Math.ceil((here / Math.max(crest[i], 0.01)) * ROWS));
      for (; filled < row; filled++) light[filled * WIDE + i] = (last + lit) / 2;
      last = lit;
    }
    for (; filled < ROWS; filled++) light[filled * WIDE + i] = last;
  }
  return { crest, light };
}

export function mountainPictures(): Mountains {
  const crests = new Uint16Array(WIDE * 4);
  const slopes = new Uint8Array(WIDE * ROWS * 4);
  RANGES.forEach((_, range) => {
    const { crest, light } = paintRange(range);
    crest.forEach((h, i) => (crests[i * 4 + range] = DataUtils.toHalfFloat(h)));
    light.forEach((l, i) => (slopes[i * 4 + range] = Math.round(Math.min(1, Math.max(0, l)) * 255)));
  });
  const picture = (name: string, data: Uint8Array | Uint16Array, rows: number, type: TextureDataType): DataTexture => {
    const t = new DataTexture(data as Uint8Array, WIDE, rows, RGBAFormat, type);
    t.name = name;
    t.colorSpace = NoColorSpace;
    t.magFilter = t.minFilter = LinearFilter;
    t.wrapS = RepeatWrapping;
    t.wrapT = ClampToEdgeWrapping;
    t.needsUpdate = true;
    return t;
  };
  return { crests: picture("mountain crests", crests, 1, HalfFloatType), slopes: picture("mountain slopes", slopes, ROWS, UnsignedByteType) };
}

type F = Node<"float">;
type V3 = Node<"vec3">;

type Light = {
  pictures: Record<keyof Mountains, Texture>;
  /** The air at the horizon at night. */
  haze: V3;
  night: F;
  /** The light that the moon puts on an edge in this direction. */
  rim: F;
  /** How much of the mountains the weather leaves. */
  seen: F;
};

/** By day: rock in the sun and in the shade as the eye gets it through the air, and the paler air at the foot. */
const DAY = [
  { lit: [0.52, 0.36, 0.27], shade: [0.17, 0.145, 0.165], foot: [0.62, 0.62, 0.68] },
  { lit: [0.4, 0.35, 0.44], shade: [0.135, 0.145, 0.25], foot: [0.5, 0.6, 0.82] },
  { lit: [0.27, 0.36, 0.68], shade: [0.115, 0.19, 0.44], foot: [0.42, 0.62, 1.05] },
] as const;
/** At night each range is darker than the glow behind it: its share of the haze. */
const DARK = [0.2, 0.3, 0.42] as const;

/** Lays the mountains over a colour of the sky along `d`. Call it inside a Fn. */
export function withMountains(sky: V3, d: V3, { pictures, haze, night, rim, seen }: Light): V3 {
  const out = sky.toVar();
  const up = atan(d.y, d.xz.length()).mul(180 / Math.PI).toVar();
  If(up.lessThan(7).and(up.greaterThan(-2)), () => {
    // The same as `placeOf`.
    const turned = atan(d.x, d.z).mul(180 / Math.PI).toVar();
    const past = turned.abs().sub(SIDE).max(0);
    const across = turned.add(turned.sign().mul(past).mul(BACK - 1)).div(WIDE * COLUMN).add(0.5).toVar();
    const crests = texture(pictures.crests, vec2(across, 0.5)).level(float(0)).toVar();
    for (const range of [2, 1, 0] as const) {
      const top = [crests.r, crests.g, crests.b][range];
      const under = top.sub(up).toVar();
      const inside = smoothstep(-0.03, 0.03, under).mul(smoothstep(0.02, 0.15, top)).mul(seen).toVar();
      const depth = clamp(up.div(max(top, 0.1)), 0, 1).toVar();
      const slopes = texture(pictures.slopes, vec2(across, depth)).level(float(0));
      const facing = [slopes.r, slopes.g, slopes.b][range].toVar();
      const { lit, shade, foot } = DAY[range];
      const rock = mix(vec3(...shade), vec3(...lit), smoothstep(0.2, 0.75, facing));
      const day = mix(vec3(...foot), rock, smoothstep(-0.1, 0.95, depth).mul(0.8).add(0.12));
      // The moon stands behind them: it draws the edge, and touches the slopes near it.
      const edge = exp(under.max(0).mul(-9)).mul(facing.mul(0.8).add(0.35)).add(facing.mul(0.1)).mul(rim);
      const dim = haze.mul(mix(0.62, DARK[range], depth)).add(vec3(0.1, 0.125, 0.175).mul(edge));
      out.assign(mix(out, mix(day, dim, night), inside));
    }
  });
  return out;
}
