import { STREET_Y } from "./layout.ts";
import { PlantWriter, type Model } from "./plants.ts";
import { PLOT, quarterLots, type Lot } from "./quarter-lots.ts";
import { QuarterPlan, type Palm } from "./quarter-plan.ts";
import type { Drawing, Ink, RoofForm } from "./quarter-writer.ts";
import { OPEN_AIR } from "./sites.ts";
import { furnish } from "./street-furniture.ts";

/**
 * The quarter as plain convex shapes, for whatever flies through it. The houses draw themselves with a pen that keeps
 * boxes, roofs and posts and forgets every face, so the shapes always stand where the picture shows them.
 */

export type Span = readonly [low: number, high: number];
/** World metres. `thin` is a pole, an arm or a pipe. */
export type Shape =
  | { form: "box"; x: Span; y: Span; z: Span; thin: boolean }
  /** An upright round post. */
  | { form: "post"; x: number; z: number; r: number; y: Span; thin: boolean }
  /** A roof over a rectangle, from its eaves `y[0]` to its ridge `y[1]`. Each end of the ridge stands `hip` metres inside, 0 under a gable. */
  | ({ form: "roof" } & RoofForm)
  /** Leaves around a middle: they give way, and only a camera keeps out of them. */
  | { form: "crown"; x: number; y: number; z: number; r: number; thin: boolean };

/** What ends lower over the street than the first number is left out. Over the second one even a thin arm counts. */
const LOWEST = 1.4;
const ALOFT = 4;
const THIN = 0.32;

class ShapePen implements Drawing {
  readonly shapes: Shape[] = [];

  face(): void {}

  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, _side: Ink, _lid?: Ink | null): void {
    const [w, h, d] = [x1 - x0, y1 - y0, z1 - z0];
    const top = y1 - STREET_Y;
    if (top < LOWEST) return;
    const counts = Math.min(w, d) > 1 || (top > ALOFT ? Math.max(w, h, d) >= 0.3 : h > 1 || (h >= 0.28 && Math.max(w, d) >= 0.3));
    if (counts) this.shapes.push({ form: "box", x: [x0, x1], y: [y0, y1], z: [z0, z1], thin: [w, h, d].filter((size) => size < THIN).length > 1 });
  }

  drum(x: number, z: number, y0: number, y1: number, r0: number, r1: number, _sides: number, _paint: Ink, _lid?: Ink | null): void {
    const r = Math.max(r0, r1);
    if (y1 - STREET_Y >= LOWEST && y1 - y0 > 0.4) this.shapes.push({ form: "post", x, z, r, y: [y0, y1], thin: r * 2 < THIN });
  }

  roof(form: RoofForm): void {
    this.shapes.push({ form: "roof", ...form });
  }
}

const NOTHING: Model = { corners: 0, position: new Float32Array(0), normal: new Int8Array(0), tone: new Uint8Array(0), mark: new Uint8Array(0), leaf: new Uint8Array(0), index: new Uint32Array(0) };

/** Plants nothing, and draws the same numbers as someone who does. */
class NoPlants extends PlantWriter {
  constructor(rnd: () => number) {
    super(rnd, { corners: 0, triangles: 0 });
  }

  protected override model(): Model {
    return NOTHING;
  }
}

/** Metres around the open air whose shapes still count: the camera flies a little behind the drone. */
const ROOM = 8;
const AROUND = {
  x0: Math.min(...OPEN_AIR.map(({ min }) => min[0])) - ROOM,
  x1: Math.max(...OPEN_AIR.map(({ max }) => max[0])) + ROOM,
  z0: Math.min(...OPEN_AIR.map(({ min }) => min[2])) - ROOM,
  z1: Math.max(...OPEN_AIR.map(({ max }) => max[2])) + ROOM,
} as const;

const inReach = (x0: number, x1: number, z0: number, z1: number): boolean => x1 > AROUND.x0 && x0 < AROUND.x1 && z1 > AROUND.z0 && z0 < AROUND.z1;

/** The lots that a drone in the open air can reach. */
export const lotsInReach = (plot = PLOT): Lot[] =>
  quarterLots(plot).filter(({ x, wide, z, deep, into }) => inReach(x - wide / 2, x + wide / 2, Math.min(z, z + into * deep), Math.max(z, z + into * deep)));

/** Pieces of a trunk, one over the other, because it leans. */
const PIECES = 4;
function palmShapes({ x, z, high, kind, lean }: Palm): Shape[] {
  const [foot, top] = kind === "fan" ? [0.3, 0.15] : kind === "stout" ? [0.52, 0.35] : [0.42, 0.3];
  const shapes: Shape[] = [];
  for (let k = 0; k < PIECES; k++) {
    const [low, up] = [k / PIECES, (k + 1) / PIECES];
    const off = ((low + up) / 2) ** 1.6;
    shapes.push({ form: "post", x: x + lean[0] * off, z: z + lean[1] * off, r: top + (foot - top) * (1 - low) ** 2.2 + 0.05, y: [STREET_Y + low * high, STREET_Y + up * high], thin: true });
  }
  shapes.push({ form: "crown", x: x + lean[0], y: STREET_Y + high, z: z + lean[1], r: kind === "date" ? 2.6 : 2, thin: true });
  return shapes;
}

function shapesOf(pen: ShapePen, plan: QuarterPlan): Shape[] {
  const trees = plan.trees.map(({ x, z, high, wide }): Shape => ({ form: "crown", x, y: STREET_Y + high * 0.68, z, r: Math.max(wide, high * 0.32), thin: true }));
  return [...pen.shapes, ...plan.palms.flatMap(palmShapes), ...trees];
}

const NOBODY = { raise: (): void => {} };

/** Everything solid on these lots, with what grows there. The work grows with the number of lots, so a caller may ask in pieces. */
export function solidsOf(lots: readonly Lot[] = lotsInReach()): Shape[] {
  const pen = new ShapePen();
  const plan = new QuarterPlan(NOBODY, pen, (rnd) => new NoPlants(rnd));
  for (const lot of lots) plan.house(lot);
  return shapesOf(pen, plan);
}

/** Street lamps, poles with traffic lights, and the palms along the road, as far as the drone gets. */
export function roadSolids(): Shape[] {
  const pen = new ShapePen();
  const plan = new QuarterPlan(NOBODY, pen, (rnd) => new NoPlants(rnd));
  plan.road();
  plan.island();
  furnish(pen, PLOT);
  return shapesOf(pen, plan).filter((shape) =>
    shape.form === "box" || shape.form === "roof" ? inReach(shape.x[0], shape.x[1], shape.z[0], shape.z[1]) : inReach(shape.x - shape.r, shape.x + shape.r, shape.z - shape.r, shape.z + shape.r),
  );
}
