// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { HeightMap } from "./city-map.ts";
import { STREET_Y } from "./layout.ts";
import { fromAir, quarterLots, REACHES } from "./quarter-lots.ts";
import { buildQuarter } from "./quarter-plan.ts";
import { SURFACE } from "./quarter-writer.ts";
import { random } from "./random.ts";
import { OPEN_AIR } from "./sites.ts";

/** The quarter as the drone sees it from anywhere in the open air. */

const { solid } = buildQuarter(new HeightMap());
const position = solid.getAttribute("position").array as Float32Array;
const info = solid.getAttribute("info").array as Float32Array;
const index = solid.getIndex()!.array as Uint32Array;

/** Triangles by the squares of the ground that they stand on, so that a ray asks only what lies on its way. */
const CELL = 8;
const cells = new Map<string, number[]>();
for (let t = 0; t < index.length; t += 3) {
  if (info[index[t] * 4] === SURFACE.carpet) continue;
  const corners = [index[t], index[t + 1], index[t + 2]];
  const [xs, zs] = [0, 2].map((k) => corners.map((c) => Math.floor(position[c * 3 + k] / CELL)));
  for (let i = Math.min(...xs); i <= Math.max(...xs); i++)
    for (let k = Math.min(...zs); k <= Math.max(...zs); k++) {
      const name = `${i} ${k}`;
      const cell = cells.get(name);
      if (cell) cell.push(t);
      else cells.set(name, [t]);
    }
}
type Vector = readonly [number, number, number];

/** Metres to the nearest face on a ray, below zero where one sees the back of it. */
function look([ox, oy, oz]: Vector, [dx, dy, dz]: Vector, far: number): number {
  let [best, back] = [Infinity, false];
  let last = "";
  for (let d = 0; d <= far && d < best + CELL * 1.5; d += 1.5) {
    const cell = `${Math.floor((ox + dx * d) / CELL)} ${Math.floor((oz + dz * d) / CELL)}`;
    if (cell === last) continue;
    last = cell;
    for (const t of cells.get(cell) ?? []) {
      const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
      const p = position;
      const [ex, ey, ez] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
      const [fx, fy, fz] = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
      const [hx, hy, hz] = [dy * fz - dz * fy, dz * fx - dx * fz, dx * fy - dy * fx];
      const det = ex * hx + ey * hy + ez * hz;
      if (Math.abs(det) < 1e-9) continue;
      const [sx, sy, sz] = [ox - p[a], oy - p[a + 1], oz - p[a + 2]];
      const u = (sx * hx + sy * hy + sz * hz) / det;
      if (u < 0 || u > 1) continue;
      const [qx, qy, qz] = [sy * ez - sz * ey, sz * ex - sx * ez, sx * ey - sy * ex];
      const v = (dx * qx + dy * qy + dz * qz) / det;
      const away = (fx * qx + fy * qy + fz * qz) / det;
      if (v >= 0 && u + v <= 1 && away > 0.02 && away < best - 1e-4) [best, back] = [away, det < 0];
    }
  }
  return back ? -best : best;
}

test("nobody in the open air looks through the back of a house", () => {
  const rnd = random(17);
  let [seen, holes] = [0, 0];
  let sample = "";
  for (let eye = 0; eye < 300; eye++) {
    const { min, max } = OPEN_AIR[eye % OPEN_AIR.length];
    const from = [0, 1, 2].map((k) => min[k] + rnd() * (max[k] - min[k])) as unknown as Vector;
    const rays = Array.from({ length: 20 }, (): Vector => {
      const [turn, up] = [rnd() * 6.283, rnd() * 1.4 - 1.1];
      return [Math.cos(turn) * Math.cos(up), Math.sin(up), Math.sin(turn) * Math.cos(up)];
    });
    const found = rays.map((ray) => look(from, ray, 80));
    // An eye inside a house sees backs all around. The drone cannot be there.
    if (found.filter((one) => one < 0).length > 8) continue;
    seen += found.length;
    for (const [k, one] of found.entries()) {
      if (one >= 0) continue;
      holes++;
      sample = from.map((n, i) => (n + rays[k][i] * -one).toFixed(1)).join(", ");
    }
  }
  assert.ok(seen > 5000, `${seen} rays`);
  assert.ok(holes <= seen * 0.0007, `${holes} of ${seen} rays meet the back of a face, one at ${sample}`);
});

test("every lot within 25 metres of the open air is drawn with all its things, and houses stand all around it", () => {
  const lots = quarterLots();
  for (const { x, z, wide, deep, into, level, far } of lots) {
    assert.equal(far, fromAir(x - wide / 2, x + wide / 2, Math.min(z, z + into * deep), Math.max(z, z + into * deep)));
    if (far < REACHES[0]) assert.equal(level, 1);
  }
  // Behind our own house and beside the air the quarter goes on until the haze takes it.
  const reach = [lots.map(({ x }) => x), lots.map(({ z }) => z)].map((all) => [Math.min(...all), Math.max(...all)]);
  assert.ok(reach[0][0] < -400 && reach[0][1] > 400 && reach[1][0] < -200, reach.flat().map(Math.round).join(" "));
});

test("the lamps over the road have a floor, because the drone flies under them", () => {
  let floors = 0;
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3];
    if (info[(a / 3) * 4] !== SURFACE.lamp || position[a + 1] < STREET_Y + 7 || fromAir(position[a], position[a], position[a + 2], position[a + 2]) > 25) continue;
    const up = (position[b + 2] - position[a + 2]) * (position[c] - position[a]) - (position[b] - position[a]) * (position[c + 2] - position[a + 2]);
    if (up < -1e-3) floors++;
  }
  assert.ok(floors >= 8, `${floors} faces look down`);
});
