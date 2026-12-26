import { Color, type BufferGeometry } from "three";
import { KeyWriter, type Skin } from "./key-writer.ts";
import { RAIL_EYE, standOf, STREET_Y } from "./layout.ts";
import { m } from "./row-writer.ts";
import type { Point3 } from "./shape-writer.ts";

/** What a corner of the tall tower is, for the shader. `cell` holds a pattern's place across and up it, its real height over the street, and 1 where it is round. */
export const TALL = { concrete: 0, net: 1, glass: 2, lamps: 3, solid: 4, mast: 5 } as const;

/**
 * Real metres over the street. The tip, the pod's foot and the place where the legs meet are published; the rest was
 * measured on a picture against those.
 */
export const LEVELS = { join: 80.5, waist: 163, part: 204, pod: 236, net: 248, rim: 263, roof: 279, mast: 285, step: 334, tip: 350 } as const;

const TAU = Math.PI * 2;
const { join, waist, part, pod, net, rim, roof, mast, step, tip } = LEVELS;

/** Radius of the round core that the legs lean on. */
function core(h: number): number {
  const steps = [[join, 3.6], [100, 5.6], [waist, 6.1], [part, 5.4], [pod, 4.4]] as const;
  const i = Math.max(1, steps.findIndex(([y]) => y >= h));
  const [[y0, r0], [y1, r1]] = [steps[i - 1], steps[i]];
  return r0 + (r1 - r0) * Math.max(0, (h - y0) / (y1 - y0));
}

/** Distance of a leg's outside and inside from the middle at a height, and half its thickness. */
function leg(h: number): { outer: number; inner: number; half: number } {
  const low = Math.max(0, (waist - h) / waist);
  const up = Math.max(0, (h - waist) / (pod - waist));
  const outer = 8.3 + 11.7 * low ** 2.2 + 6.5 * up ** 1.9;
  const half = 2.2 + 1.1 * low ** 1.5;
  // From `join` to `part` the leg ends on the core: one skin, because the depth of the picture cannot part two so near.
  const inner = Math.sqrt(core(h) ** 2 - half ** 2) + (h < join ? 11 * (1 - (h / join) ** 1.6) : h > part ? 7.4 * ((h - part) / (pod - part)) : 0);
  return { outer, inner, half };
}

/** The tall tower: three legs like fins that part again under a pod of dark glass, its rides, and a red mast. */
export function tallPlan(): { geometry: BufferGeometry; triangles: number } {
  const out = new KeyWriter();
  const { x, z } = standOf("tall-tower");
  const y = (real: number): number => STREET_Y + m(real);
  /** One leg stands a little beside the line of sight, so that the rail sees all three. */
  const first = Math.atan2(RAIL_EYE[2] - z, RAIL_EYE[0] - x) + 0.42;

  const white = new Color("#dcdad2");
  const heights = [0, 10, 20, 30, 40, 50, 60, 70, join, 90, 100, 115, 140, waist, 178, 192, part, 210, 216, 222, 228, 233, pod];
  for (let k = 0; k < 3; k++) {
    const a = first + (k * TAU) / 3;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const at = (along: number, beside: number, h: number): Point3 => [x + m(c * along - s * beside), y(h), z + m(s * along + c * beside)];
    /** A strip of wall up the tower. Its places run around the tower clockwise, seen from above. */
    const strip = (hs: readonly number[], round: number, place: (h: number) => readonly Point3[]): void =>
      out.loft(hs.map(place), { color: white, kind: TALL.concrete, cell: (u, v) => [u, v, hs[Math.round(v * (hs.length - 1))], round] }, false);
    const [low, middle, high] = [heights.filter((h) => h <= join), heights.filter((h) => h >= join && h <= part), heights.filter((h) => h >= part)];
    strip(heights, 0, (h) => [at(leg(h).outer, leg(h).half, h), at(leg(h).outer, -leg(h).half, h)]);
    strip(heights, 0, (h) => [at(leg(h).inner, leg(h).half, h), at(leg(h).outer, leg(h).half, h)]);
    strip(heights, 0, (h) => [at(leg(h).outer, -leg(h).half, h), at(leg(h).inner, -leg(h).half, h)]);
    for (const hs of [low, high]) strip(hs, 0, (h) => [at(leg(h).inner, -leg(h).half, h), at(leg(h).inner, leg(h).half, h)]);
    // The core between this leg and the next one.
    strip(middle, 1, (h) => {
      const hidden = Math.asin(leg(h).half / core(h));
      return Array.from({ length: 6 }, (_, i) => {
        const turn = TAU / 3 - hidden - (i / 5) * (TAU / 3 - 2 * hidden);
        return at(core(h) * Math.cos(turn), core(h) * Math.sin(turn), h);
      });
    });
  }

  /** A round part from pairs of real height and radius. */
  const round = (levels: readonly (readonly [number, number])[], skin: Omit<Skin, "cell">, across = 1, up = 1, sides = 48): void => {
    const [h0, h1] = [levels[0][0], levels[levels.length - 1][0]];
    out.drum(x, z, levels.map(([h, r]) => [y(h), m(r)] as const), { ...skin, cell: (u, v) => [u * across, v * up, h0 + (h1 - h0) * v, 1] }, sides);
  };
  const concrete = { color: white, kind: TALL.concrete };
  round([[part, core(part)], [pod, core(pod)]], concrete, 1, 1, 18);
  // The collar that the legs carry, the coloured net, three floors of dark glass and the rim with its lamps.
  round([[pod - 3, 11], [pod - 1.6, 15], [pod, 15.6], [pod + 2, 15.9]], concrete);
  const dark = new Color("#191f25");
  round([[pod + 2, 16.2], [net, 19.6]], { color: dark, kind: TALL.net }, 26, 2);
  round([[net, 19.9], [net + 1, 20.3]], { color: new Color("#8a9196"), glow: new Color(1, 0.72, 0.4), kind: TALL.lamps }, 54, 1);
  round([[net + 1, 20.2], [rim - 1.6, 25.4]], { color: dark, kind: TALL.glass }, 78, 3);
  round([[rim - 1.6, 25.8], [rim, 26.1]], { color: new Color("#9aa1a6"), glow: new Color(1, 0.8, 0.52), kind: TALL.lamps }, 72, 1);
  round([[rim, 26.1], [rim + 0.1, 12]], { color: new Color("#6d747a"), kind: TALL.solid, glow: new Color(0.1, 0.07, 0.045) });
  round([[rim, 13.4], [rim + 4, 12.8]], { color: dark, kind: TALL.glass }, 40, 1, 32);
  round([[rim + 4, 13.4], [rim + 5, 13.4], [roof - 3, 9], [roof, 8]], { color: new Color("#59626a"), kind: TALL.solid, glow: new Color(0.055, 0.05, 0.06) }, 1, 1, 32);
  round([[roof, 5], [mast, 4.2], [mast + 0.1, 0.5]], { color: new Color("#8d959b"), kind: TALL.solid, glow: new Color(0.09, 0.07, 0.07) }, 1, 1, 12);

  // The rides: an arch over the rim on one side, an arm that reaches out over the drop on the other, a ring of rail between.
  const ride = (points: readonly (readonly [angle: number, r: number, h: number])[], r: number, color: string, glow: Color): void =>
    out.tube(points.map(([a, far, h]): Point3 => [x + m(far) * Math.cos(a), y(h), z + m(far) * Math.sin(a)]), m(r), { color: new Color(color), glow, kind: TALL.solid }, 5);
  const left = first - 0.42 + Math.PI / 2;
  ride(Array.from({ length: 13 }, (_, i) => [left, 19.6 - Math.cos((i / 12) * Math.PI) * 3.6, rim + 1 + Math.sin((i / 12) * Math.PI) * 8.5]), 0.5, "#a03b34", new Color(1, 0.13, 0.05).multiplyScalar(0.75));
  ride([[left + Math.PI, 15, rim + 3.4], [left + Math.PI, 24, rim + 2.6], [left + Math.PI, 31.5, rim + 5.8]], 0.62, "#3f6f9a", new Color(0.05, 0.4, 1).multiplyScalar(0.8));
  ride(Array.from({ length: 41 }, (_, i) => [(i / 40) * TAU, 17.5, rim + 4 + Math.sin((i / 40) * TAU * 3) * 1.4]), 0.36, "#7d868c", new Color(0.35, 0.16, 0.6).multiplyScalar(0.6));

  // The mast, thinner over its step.
  const red = new Color("#a9423a");
  round([[mast, 2.5], [step, 1.9]], { color: red, kind: TALL.mast }, 4, 14, 8);
  round([[step, 1.25], [tip, 0.8]], { color: red, kind: TALL.mast }, 4, 5, 6);
  for (const [h, r] of [[tip, 1.7], [step, 2.6]] as const) out.ball([x, y(h), z], m(r), { color: red, kind: TALL.mast, cell: [0, 0, h, 9] }, 8, 6);
  return { geometry: out.geometry(), triangles: out.triangles };
}
