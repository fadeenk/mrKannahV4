import { Color, type BufferGeometry } from "three";
import { KeyWriter, type Skin } from "./key-writer.ts";
import { DIRECTION, standOf, STREET_Y } from "./layout.ts";
import type { Point3 } from "./shape-writer.ts";

/**
 * What a corner of the pyramid's draw is, for the shader. `cell` holds, on glass, metres from the middle of the
 * face's foot and metres up its slope; on the cloth, the height; on the face, -1 to 1 across it and the height.
 */
export const PYRAMID = { glass: 0, sand: 1, cloth: 2, face: 3, door: 4 } as const;

/** Half the edge of the pyramid's foot, the length of a face up its middle, and the length of one lit edge: drawn metres. */
export function pyramidSize(): { half: number; high: number; slope: number; edge: number } {
  const { wide, high } = standOf("pyramid");
  const half = wide / 2;
  return { half, high, slope: Math.hypot(half, high), edge: Math.hypot(half, half, high) };
}

/** Heights of the lion and of the needle, drawn metres. Both are published: 106 and 140 feet. */
const LION = 16.2;
const NEEDLE = 21.3;
/** How far the lion turns its face from the row toward the balcony, radians. */
const TURNS = 0.33;

const SIDES = 20;
const TAU = Math.PI * 2;
/** A place on a round-cornered box from -1 to 1: `square` 2 is an ellipse, 5 nearly a box. */
function rounded(i: number, square: number): readonly [number, number] {
  const bend = (v: number): number => Math.sign(v) * Math.abs(v) ** (2 / square);
  return [bend(Math.cos((i / SIDES) * TAU)), bend(Math.sin((i / SIDES) * TAU))];
}

type Place = (x: number, y: number, z: number) => Point3;
/** A section of an upright body: its height, half its width, and where it begins and ends from front to back. */
type Level = readonly [y: number, half: number, front: number, back: number];
/** A section of a lying body: its distance from the front, its middle, half its width, its lower and its upper side. */
type Slice = readonly [z: number, middle: number, half: number, low: number, top: number];

/** The height at a share `v` of the way through a body's sections. */
function heightAt(levels: readonly Level[], v: number): number {
  const at = v * (levels.length - 1);
  const i = Math.min(levels.length - 2, Math.floor(at));
  return levels[i][0] + (levels[i + 1][0] - levels[i][0]) * (at - i);
}

/** The lion of sand with the striped cloth on its head. Its paws lie toward the viewer, its back runs into the glass. */
function lion(out: KeyWriter, at: Place): void {
  const ring = (place: (i: number) => Point3): Point3[] => Array.from({ length: SIDES }, (_, i) => place(i));
  const upright = (levels: readonly Level[], skin: Skin, square = 3): void => {
    const rings = levels.map(([y, half, z0, z1]) =>
      ring((i) => {
        const [x, z] = rounded(-i, square);
        return at(x * half, y, (z0 + z1 + z * (z1 - z0)) / 2);
      }),
    );
    out.loft(rings, { ...skin, cell: (u, v) => [u <= 0.5 ? Math.cos(u * TAU) : 9, heightAt(levels, v), 0, 0] });
  };
  const lying = (slices: readonly Slice[], skin: Skin, square = 4): void => {
    const rings = slices.map(([z, middle, half, low, top]) =>
      ring((i) => {
        const [x, y] = rounded(i, square);
        return at(middle + x * half, (low + top + y * (top - low)) / 2, z);
      }),
    );
    out.loft(rings, skin);
  };
  const sand: Skin = { color: new Color("#c9ab7a"), kind: PYRAMID.sand };
  const cloth: Skin = { color: new Color("#d2a647"), kind: PYRAMID.cloth };

  // The base it lies on, its back, its legs with their paws.
  lying([[-0.6, 0, 0.1, 0.4, 0.6], [-0.6, 0, 6.6, 0, 1.5], [27, 0, 6.6, 0, 1.5]], { ...sand, color: new Color("#a68f6b") }, 9);
  lying([[10, 0, 4.6, 1.4, 8.4], [16, 0, 4.7, 1.4, 8.9], [27, 0, 5, 1.4, 9.2]], sand);
  for (const side of [-4, 4])
    lying([[0, side, 0.2, 2, 2.6], [0.1, side, 1.5, 1.4, 3.6], [1.2, side, 1.9, 1.4, 4.3], [3, side, 1.75, 1.4, 4.1], [4.6, side, 1.5, 1.4, 4.4], [9.4, side, 1.6, 1.4, 5.2], [11, side, 1.8, 1.4, 7.4], [14, side, 1.8, 1.4, 8.4]], sand);
  // Its breast, and the cloth from the shoulders over the head with two ends in front.
  upright([[1.4, 3.5, 9.2, 15], [6, 3.4, 8.7, 15], [8.6, 2.7, 8.8, 14], [10.4, 1.6, 9.2, 13]], sand);
  upright([[7.7, 4.1, 10, 12.6], [8.2, 4.7, 9.9, 13], [10.6, 4.35, 9.5, 13.6], [12.8, 3.55, 9.3, 13.8], [14.6, 2.85, 9.2, 13.6], [15.7, 1.9, 9.6, 12.9], [LION, 0.3, 10.4, 12]], cloth, 2.7);
  for (const side of [-1, 1]) {
    const [low, top] = [side * 2.1, side * 2.45];
    out.face([at(low + 0.75, 5.7, 8.45), at(low - 0.75, 5.7, 8.45), at(top - 0.75, 10.6, 8.95), at(top + 0.75, 10.6, 8.95)], { ...cloth, cell: (_, v) => [0, 5.7 + v * 4.9, 0, 0] });
  }
  // The face, its nose, its beard and the sign on its brow.
  const skin: Skin = { ...sand, color: new Color("#d9ba88") };
  upright([[9.9, 0.7, 9.1, 11], [10.3, 1.35, 8.75, 11.3], [11.4, 1.95, 8.35, 11.6], [12.9, 2.12, 8.3, 11.7], [14.1, 1.9, 8.55, 11.5], [14.7, 1.5, 9.1, 11]], { ...skin, kind: PYRAMID.face }, 2.3);
  upright([[11.6, 0.42, 7.85, 9], [12.1, 0.34, 7.95, 9], [13.4, 0.2, 8.2, 9]], skin);
  upright([[8.1, 0.5, 8.2, 9.2], [10.2, 0.42, 8.55, 9.4]], { ...sand, color: new Color("#4c6a86") });
  upright([[14.3, 0.34, 8.4, 9.4], [15.6, 0.24, 8.5, 9.4]], cloth);
  // The way in between its paws.
  out.face([at(2, 1.5, 7.9), at(-2, 1.5, 7.9), at(-2, 4.6, 7.9), at(2, 4.6, 7.9)], { color: new Color("#3c2c1c"), glow: new Color(1, 0.5, 0.16), kind: PYRAMID.door });
}

/** A square needle on two steps, around the middle `at` gives. */
function needle(out: KeyWriter, at: Place): void {
  const pale: Skin = { color: new Color("#d8c39a"), kind: PYRAMID.sand };
  const levels = [[0, 2.2], [1.1, 2.1], [1.1, 1.75], [2.6, 1.65], [2.6, 1.32], [NEEDLE - 1.9, 0.86], [NEEDLE, 0.02]] as const;
  const corner = (n: number, [y, half]: readonly [number, number]): Point3 => at([1, -1, -1, 1][n % 4] * half, y, [-1, -1, 1, 1][n % 4] * half);
  for (let i = 1; i < levels.length; i++)
    for (let n = 0; n < 4; n++) out.face([corner(n, levels[i - 1]), corner(n + 1, levels[i - 1]), corner(n + 1, levels[i]), corner(n, levels[i])], pale);
}

/** The pyramid of dark glass with the lion and the needle that stand before it. */
export function pyramidPlan(): { geometry: BufferGeometry; triangles: number } {
  const out = new KeyWriter();
  const { x, z } = standOf("pyramid");
  const { half, high, slope } = pyramidSize();
  const tip: Point3 = [x, STREET_Y + high, z];
  const glass: Skin = { color: new Color("#0d1014"), kind: PYRAMID.glass, cell: (u, v) => [(u - 0.5) * 2 * half, v * slope, 0, 0] };
  const corners = ([[1, -1], [-1, -1], [-1, 1], [1, 1]] as const).map(([sx, sz]): Point3 => [x + sx * half, STREET_Y, z + sz * half]);
  corners.forEach((p, i) => out.face([p, corners[(i + 1) % 4], tip], glass, [[0, 0], [1, 0], [0.5, 1]]));

  // Both stand before the glass that the rail sees, the needle nearer to the middle of the row.
  const front = z - half;
  const [lx, lz] = [x - DIRECTION * 22, front - 14.5];
  const [c, s] = [Math.cos(TURNS), DIRECTION * Math.sin(TURNS)];
  lion(out, (px, py, pz) => [lx + px * c + pz * s, STREET_Y + py, lz - px * s + pz * c]);
  needle(out, (px, py, pz) => [x - DIRECTION * 44 + px, STREET_Y + py, front - 15.6 + pz]);
  return { geometry: out.geometry(), triangles: out.triangles };
}
