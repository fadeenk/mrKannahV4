// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { AIRSPACE, SUN_DIRECTION } from "../../../data/office-world.ts";
import { SLAB as ROOF_SLAB } from "./balcony-layout.ts";
import { HeightMap, MAP_CORNER, MAP_SPAN, MAP_TOP } from "./city-map.ts";
import { HousePlan, MASSES, WALL_Z } from "./house-plan.ts";
import { FRONT, SUN_SLANT } from "./house-shade.ts";
import { PART } from "./house-writer.ts";
import { FLOORS_DOWN, SLAB_Y, STOREY, STREET_Y } from "./layout.ts";
import { PLOT } from "./quarter-lots.ts";

const { geometry, solids, triangles } = new HousePlan().build();
const at = geometry.getAttribute("position");
const info = geometry.getAttribute("info");
type Corner = { x: number; y: number; z: number; part: number };
const corners: Corner[] = Array.from({ length: at.count }, (_, i) => ({ x: at.getX(i), y: at.getY(i), z: at.getZ(i), part: info.getX(i) }));
const GREEN: readonly number[] = [PART.leaves, PART.frond, PART.blade];
const WALLS: readonly number[] = [PART.stucco, PART.stone];

/** The pavement of the street before the house. */
const PAVEMENT_Z = 5.5;
const MOST_TRIANGLES = 210_000;

test("the house is one draw of a size that every device can take", () => {
  assert.ok(triangles <= MOST_TRIANGLES, `${triangles} triangles`);
  assert.equal(geometry.groups.length, 0);
});

test("the house stays on its plot, behind the pavement, and stands on the street", () => {
  const built = corners.filter((c) => c.part !== PART.frond);
  const over = (axis: "x" | "y" | "z"): [number, number] => built.reduce(([low, high], c) => [Math.min(low, c[axis]), Math.max(high, c[axis])], [Infinity, -Infinity]);
  const [[x0, x1], [y0], [z0, z1]] = [over("x"), over("y"), over("z")];
  assert.ok(x0 >= PLOT.x0 && x1 <= PLOT.x1, `x ${x0} to ${x1}`);
  assert.ok(z0 >= PLOT.z0 && z1 <= PAVEMENT_Z, `z ${z0} to ${z1}`);
  assert.ok(Math.abs(y0 - STREET_Y) < 0.1, `it begins at ${y0}`);
});

test("nothing of the house stands in the drone's air, but the balcony's own slabs and what lies flat on the wall", () => {
  const { min, max } = AIRSPACE[AIRSPACE.length - 1];
  /** Slab edges, the roof's edge, lamps and leaves come this far out of the wall. */
  const flat = WALL_Z + 0.19;
  const inAir = corners.filter(({ x, y, z }) => x > min[0] && x < max[0] && y > min[1] && y < max[1] && z > flat && z < max[2]);
  const ours = inAir.filter(({ x, y, z }) => x >= ROOF_SLAB.x0 - 0.01 && x <= ROOF_SLAB.x1 + 0.01 && z <= ROOF_SLAB.edge + 0.02 && y >= ROOF_SLAB.y1 && y < ROOF_SLAB.y1 + 0.06);
  assert.deepEqual(inAir.filter((c) => !ours.includes(c)), []);
});

test("nothing before the house comes up into the view from the rail", () => {
  const high = corners.reduce((top, c) => (c.z > ROOF_SLAB.edge + 0.1 ? Math.max(top, c.y) : top), -Infinity);
  assert.ok(high < SLAB_Y - STOREY * 1.2, `something reaches ${high.toFixed(2)}`);
});

test("from the balcony's floor the house comes down in steps to the low houses at both sides", () => {
  const topAt = (x: number): number => corners.reduce((top, c) => (WALLS.includes(c.part) && Math.abs(c.x - x) < 5 && c.z > -3 && c.z < 3 ? Math.max(top, c.y) : top), -Infinity);
  for (const steps of [
    [1.6, -10.2, -19.2, -30.5],
    [1.6, 14.2, 23.2, 34.3],
  ]) {
    const tops = steps.map(topAt);
    for (const [i, top] of tops.slice(1).entries()) {
      assert.ok(top <= tops[i] + 0.1, `at ${steps[i + 1]} it rises to ${top.toFixed(1)}`);
      assert.ok(tops[i] - top < STOREY * Math.max(3.4, FLOORS_DOWN / 2 + 0.4), `at ${steps[i + 1]} it drops ${(tops[i] - top).toFixed(1)} m at once`);
    }
    assert.ok(tops[3] - STREET_Y < STOREY * (FLOORS_DOWN / 2 + 1), "the last house is still high");
  }
});

test("the quarter knows every wall of the house, and its shadow falls away from the sun of the balcony", () => {
  const unknown = corners.filter(
    ({ x, y, z, part }) => part === PART.stucco && y - STREET_Y > 1.5 && y < 2.7 && !MASSES.some((m) => x >= m.x0 - 0.6 && x <= m.x1 + 0.6 && z >= m.z0 - 0.6 && z <= m.z1 + 2.2 && y - STREET_Y <= m.high + 0.1),
  );
  assert.deepEqual(unknown.slice(0, 5), []);

  const map = new HeightMap();
  const [sx, sy, sz] = SUN_DIRECTION;
  map.addOurs(MASSES, [[-sx, -sy, -sz]]);
  const { data, width } = map.texture().image as unknown as { data: Uint8Array; width: number };
  const cell = (v: number): number => Math.floor(((v - MAP_CORNER) / MAP_SPAN) * width);
  const shadeAt = (x: number, z: number): number => (data[(cell(z) * width + cell(x)) * 4 + 2] / 255) * MAP_TOP;
  assert.ok(shadeAt(-2, -26) > 8, "behind the high part it is sunny");
  assert.ok(shadeAt(-25, -58) > 3, "the street behind the last house is sunny");
  for (const x of [-30, -10, 2, 20, 35]) assert.equal(shadeAt(x, 8), 0, `the street before the house lies in shadow at ${x}`);
});

test("the piers of the balcony part go on below it", () => {
  for (const [x0, x1] of [
    [-0.1, 0.225],
    [3.075, 3.4],
  ])
    for (const x of [x0, x1]) assert.ok(corners.some((c) => c.part === PART.stone && Math.abs(c.x - x) < 1e-3 && Math.abs(c.y - SLAB_Y) < 1e-3 && c.z > WALL_Z), `no pier under x ${x}`);
});

test("plants near the drone are single leaves, and sheets of leaves keep away", () => {
  const { min, max } = AIRSPACE[AIRSPACE.length - 1];
  const sheets = corners.filter((c) => c.part === PART.leaves && c.x > min[0] && c.x < max[0] && c.y > min[1] && c.y < max[1] && c.z > WALL_Z - 1.6);
  assert.equal(sheets.length, 0);
  assert.ok(corners.some((c) => GREEN.includes(c.part) && c.x > min[0] && c.x < max[0] && c.y > min[1] && c.y < max[1]));
});

/** Metres that the first thing in the sun's way stands forward, for a place on the wall. */
function blocked(x: number, y: number): number {
  const slant = [...SUN_SLANT, 1];
  let first = -Infinity;
  for (const s of solids) {
    const [low, high] = [[s.x0, s.y0, s.z0], [s.x1, s.y1, s.z1]];
    const ends = [x, y, WALL_Z].map((from, axis) => [low[axis], high[axis]].map((side) => (side - from) / slant[axis]).sort((p, q) => p - q));
    const [enter, leave] = [Math.max(...ends.map((e) => e[0])), Math.min(...ends.map((e) => e[1]))];
    if (leave > enter) first = Math.max(first, WALL_Z + leave);
  }
  return first;
}

test("the balcony's slab shades the wall under it, and the sun reaches the wall beside the climber", () => {
  assert.ok(blocked(1.6, 2.3) > WALL_Z + 0.1);
  assert.ok(blocked(4.5, 0.6) <= WALL_Z + 0.02);
});

test("everything that throws a shadow stands behind the front of the picture of shadows", () => {
  assert.ok(solids.every((s) => s.z1 < FRONT - 0.1));
});

test("the walls of our own room stand in no neighbour's loggia", () => {
  // The room is 4.5 m wide, and its walls are 0.19 m thick (design/office/v2/layout.py).
  const [x0, x1] = [-0.19, 4.69];
  const sides = corners.filter((c) => WALLS.includes(c.part) && c.y > -0.1 && c.y < 2.7 && c.z > -1.7 && c.z < 0.1);
  assert.ok(sides.length > 0);
  assert.deepEqual(sides.filter((c) => c.x > x0 && c.x < x1), []);
});
