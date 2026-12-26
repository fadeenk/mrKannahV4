// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Box3, MathUtils, Triangle, Vector3, type BufferGeometry } from "three";
import { Collider } from "../sim/collider.ts";
import { createDrone, DRONE_RADIUS, DRONE_SQUASH, look, updateDrone, type Drone, type Pilot } from "../sim/drone.ts";
import { STREET_Y } from "./layout.ts";
import { gardenPlants } from "./motel-garden.ts";
import { BASE_Y, GARDEN_LAMPS, GARDEN_Y, MASSES, PALMS, poolLine, SITE, toPool } from "./motel-layout.ts";
import { MotelPlan } from "./motel-plan.ts";
import { random } from "./random.ts";
import { OPEN_AIR, type Air } from "./sites.ts";

const plan = new MotelPlan();
let pieces = 0;
for (const _ of plan.build()) pieces++;
const solid = plan.w.geometry();
const plants = gardenPlants();
const walls = plan.w.solids();
const collider = new Collider(walls);

const FRAME = 1 / 60;
const over = (y: number): number => STREET_Y + y;
const where = ({ x, y, z }: Vector3): string => `${x.toFixed(2)}, ${(y - STREET_Y).toFixed(2)} over the street, ${z.toFixed(2)}`;
const trianglesOf = (g: BufferGeometry): number => (g.index?.count ?? g.getAttribute("position").count) / 3;

test("the motel is light enough for one draw, and its walls for the drone", () => {
  assert.ok(trianglesOf(solid) + trianglesOf(plants) <= 70_000, `${trianglesOf(solid) + trianglesOf(plants)} triangles`);
  assert.ok(trianglesOf(walls) <= 10_000, `${trianglesOf(walls)} triangles of walls`);
  assert.ok(pieces >= 10, `the page can draw only ${pieces} times while the motel is built`);
});

test("the motel stays on its ground and under the line to the row", () => {
  for (const [name, geometry] of Object.entries({ solid, plants })) {
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox!;
    // The leaves of a palm may hang over the walk.
    const room = name === "plants" ? 3 : 0.001;
    assert.ok(min.x > SITE.x0 - room && max.x < SITE.x1 + room, `${name}: x ${min.x.toFixed(2)} to ${max.x.toFixed(2)}`);
    assert.ok(min.z > SITE.z0 - room && max.z < SITE.z1 + room, `${name}: z ${min.z.toFixed(2)} to ${max.z.toFixed(2)}`);
    assert.ok(max.y < over(SITE.high), `${name}: ${(max.y - STREET_Y).toFixed(2)} m high`);
    assert.ok(Array.from(geometry.getAttribute("position").array).every(Number.isFinite), `${name}: a corner is nowhere`);
  }
});

test("each face looks to the side on which one sees it", () => {
  const at = solid.getAttribute("position").array;
  const n = solid.getAttribute("normal").array;
  const index = solid.index!.array;
  const [a, b, c, turn] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  let wrong = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [p, q, r] = [index[i], index[i + 1], index[i + 2]];
    a.fromArray(at, p * 3);
    turn.crossVectors(b.fromArray(at, q * 3).sub(a), c.fromArray(at, r * 3).sub(a));
    const mean = [0, 1, 2].map((k) => n[p * 4 + k] + n[q * 4 + k] + n[r * 4 + k]);
    if (turn.length() > 1e-6 && turn.x * mean[0] + turn.y * mean[1] + turn.z * mean[2] < 0) wrong++;
  }
  // In the sharp bends of the neon some slivers fold over.
  assert.ok(wrong < 60, `${wrong} faces look away`);
});

test("no two faces of different paint share a plane, where they would flicker", () => {
  const at = solid.getAttribute("position").array;
  const n = solid.getAttribute("normal").array;
  const tone = solid.getAttribute("tone").array;
  const index = solid.index!.array;
  type Face = { low: number[]; high: number[]; tone: string };
  const planes = new Map<string, Face[]>();
  for (let i = 0; i + 5 < index.length; i += 3) {
    // Two triangles of one upright rectangle in a plane of the axes.
    if (index[i] !== index[i + 3] || index[i + 2] !== index[i + 4]) continue;
    const four = [index[i], index[i + 1], index[i + 2], index[i + 5]];
    const values = [0, 1, 2].map((k) => [...new Set(four.map((v) => Math.round(at[v * 3 + k] * 1000)))]);
    const axis = values.findIndex((v) => v.length === 1);
    if (axis < 0 || values.filter((v) => v.length === 2).length !== 2) continue;
    const key = `${"xyz"[axis]}${Math.sign(n[four[0] * 4 + axis])} at ${values[axis][0]}`;
    const face = { low: values.map((v) => Math.min(...v)), high: values.map((v) => Math.max(...v)), tone: [0, 1, 2].map((k) => tone[four[0] * 4 + k]).join(" ") };
    const known = planes.get(key) ?? [];
    for (const other of known) {
      const shared = [0, 1, 2].filter((k) => k !== axis).every((k) => Math.min(face.high[k], other.high[k]) - Math.max(face.low[k], other.low[k]) > 4);
      assert.ok(!shared || face.tone === other.tone, `${key} mm: ${face.low} to ${face.high} and ${other.low} to ${other.high}`);
    }
    planes.set(key, [...known, face]);
  }
  assert.ok(planes.size > 500, `${planes.size} planes`);
});

test("lamps, palms and chairs keep out of the pool, and no palm stands in a house", () => {
  for (const [x, z] of GARDEN_LAMPS) assert.ok(toPool(x, z) > 0.8, `a lamp at ${x}, ${z}`);
  for (const { x, z, kind } of PALMS) {
    assert.ok(toPool(x, z) > 1, `a palm in the pool at ${x}, ${z}`);
    for (const m of MASSES) assert.ok(x < m.x0 - 0.3 || x > m.x1 + 0.3 || z < m.z0 - 0.3 || z > m.z1 + 0.3, `a ${kind} palm in a house at ${x}, ${z}`);
  }
  for (let k = 0; k < 24; k++) assert.ok(Math.abs(toPool(...poolLine((k / 24) * Math.PI * 2, 0.5)) - 0.5) < 0.01, "the line around the pool");
  assert.ok(GARDEN_Y < BASE_Y);
});

/** The air of the site and over it, up to a height where nothing stands. */
const TOP = SITE.high + 1;
const AIR: readonly Air[] = [OPEN_AIR[1], { min: OPEN_AIR[0].min, max: [OPEN_AIR[0].max[0], over(TOP), OPEN_AIR[0].max[2]] }];
const inAir = (x: number, y: number, z: number): boolean => AIR.some(({ min, max }) => x >= min[0] && x <= max[0] && y >= min[1] && y <= max[1] && z >= min[2] && z <= max[2]);

/** Keeps the drone in its air, as the flight over the city does. */
function confine(p: Vector3): void {
  if (inAir(p.x, p.y, p.z)) return;
  const best = AIR.map(({ min, max }) => p.clone().clamp(new Vector3(...min), new Vector3(...max))).sort((a, b) => a.distanceToSquared(p) - b.distanceToSquared(p))[0];
  p.copy(best);
}

/** The air in cells: where a body fits, and the next step on its shortest way to the open air. */
class Cells {
  static readonly STEPS = [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]] as const;
  /** The step that leads back. */
  static readonly BACK = [5, 2, 1, 4, 3, 0] as const;
  private readonly from = [SITE.x0 - 1.5, over(0.4), SITE.z0 - 1.5] as const;
  private readonly count: readonly [number, number, number];
  /** 0 free, 1 blocked. */
  private readonly full: Uint8Array;
  /** The step toward the open air plus one, or 0 for a place without a way out. */
  readonly way: Uint8Array;

  /** Less than the drone is wide and high, so that no step passes through a wall without thickness. */
  private readonly size = [0.13, 0.06, 0.13] as const;

  constructor(radius: number, squash: number) {
    this.count = [0, 1, 2].map((k) => Math.ceil(([SITE.x1 + 1.5, over(TOP), SITE.z1 + 1.5][k] - this.from[k]) / this.size[k])) as [number, number, number];
    this.full = new Uint8Array(this.count[0] * this.count[1] * this.count[2]);
    this.way = new Uint8Array(this.full.length);
    this.fill(radius, squash);
    this.flood();
  }

  at(i: number, j: number, k: number): number {
    return (i * this.count[1] + j) * this.count[2] + k;
  }

  /** The three numbers of a cell. */
  split(cell: number): [number, number, number] {
    const [, ny, nz] = this.count;
    return [Math.floor(cell / (ny * nz)), Math.floor(cell / nz) % ny, cell % nz];
  }

  place(cell: number, out = new Vector3()): Vector3 {
    const [i, j, k] = this.split(cell);
    return out.set(this.middle(0, i), this.middle(1, j), this.middle(2, k));
  }

  private middle(axis: 0 | 1 | 2, n: number): number {
    return this.from[axis] + (n + 0.5) * this.size[axis];
  }

  cellOf(p: Vector3): [number, number, number] {
    return [p.x, p.y, p.z].map((v, k) => MathUtils.clamp(Math.floor((v - this.from[k]) / this.size[k]), 0, this.count[k] - 1)) as [number, number, number];
  }

  get length(): number {
    return this.full.length;
  }

  private fill(radius: number, squash: number): void {
    const at = walls.getAttribute("position").array;
    const [size, from, reach, p, near] = [this.size, this.from, [radius, radius * squash, radius], new Vector3(), new Vector3()];
    const triangle = new Triangle();
    for (let t = 0; t < at.length; t += 9) {
      const [low, high] = [[0, 0, 0], [0, 0, 0]];
      for (let k = 0; k < 3; k++) {
        const [a, b, c] = [at[t + k], at[t + 3 + k], at[t + 6 + k]];
        low[k] = Math.max(0, Math.ceil((Math.min(a, b, c) - reach[k] - from[k]) / size[k] - 0.5));
        high[k] = Math.min(this.count[k] - 1, Math.floor((Math.max(a, b, c) + reach[k] - from[k]) / size[k] - 0.5));
      }
      // The body is a ball in a world that is stretched upward.
      const corner = (n: number): Vector3 => new Vector3(at[t + n], at[t + n + 1] / squash, at[t + n + 2]);
      triangle.set(corner(0), corner(3), corner(6));
      for (let i = low[0]; i <= high[0]; i++)
        for (let j = low[1]; j <= high[1]; j++)
          for (let k = low[2]; k <= high[2]; k++) {
            const cell = this.at(i, j, k);
            if (this.full[cell]) continue;
            p.set(this.middle(0, i), this.middle(1, j) / squash, this.middle(2, k));
            if (triangle.closestPointToPoint(p, near).distanceToSquared(p) < radius * radius) this.full[cell] = 1;
          }
    }
    const [nx, ny, nz] = this.count;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny && this.middle(1, j) < OPEN_AIR[0].min[1]; j++)
        for (let k = 0; k < nz; k++) if (!inAir(this.middle(0, i), this.middle(1, j), this.middle(2, k))) this.full[this.at(i, j, k)] = 1;
  }

  private flood(): void {
    const [nx, ny, nz] = this.count;
    // Straight up wherever nothing hangs over a place.
    for (let i = 0; i < nx; i++)
      for (let k = 0; k < nz; k++)
        for (let j = ny - 1; j >= 0; j--) {
          const cell = this.at(i, j, k);
          if (this.full[cell]) break;
          this.way[cell] = 1;
        }
    const spread = (cell: number, next: number[]): void =>
      this.around(cell, (other, step) => {
        if (this.way[other] || this.full[other]) return;
        this.way[other] = Cells.BACK[step] + 1;
        next.push(other);
      });
    let queue: number[] = [];
    for (let cell = 0; cell < this.length; cell++) if (this.way[cell] === 1) spread(cell, queue);
    while (queue.length > 0) {
      const next: number[] = [];
      for (const cell of queue) spread(cell, next);
      queue = next;
    }
  }

  around(cell: number, each: (other: number, step: number) => void): void {
    const [nx, ny, nz] = this.count;
    const k = cell % nz;
    const j = ((cell - k) / nz) % ny;
    const i = ((cell - k) / nz - j) / ny;
    if (j < ny - 1) each(cell + nz, 0);
    if (i < nx - 1) each(cell + ny * nz, 1);
    if (i > 0) each(cell - ny * nz, 2);
    if (k < nz - 1) each(cell + 1, 3);
    if (k > 0) each(cell - 1, 4);
    if (j > 0) each(cell - nz, 5);
  }

  /** The nearest cell with a way out that one sees from a place: the other side of a thin wall does not count. */
  near(p: Vector3): number {
    for (const far of [0, 1, 2, 4]) {
      const cell = this.seen(p, far);
      if (cell >= 0) return cell;
    }
    return -1;
  }

  private seen(p: Vector3, far: number): number {
    const [i, j, k] = this.cellOf(p);
    const found: { cell: number; away: number }[] = [];
    const middle = new Vector3();
    for (let a = -far; a <= far; a++)
      for (let b = -far; b <= far; b++)
        for (let c = -far; c <= far; c++) {
          const [x, y, z] = [i + a, j + b, k + c];
          if (x < 0 || y < 0 || z < 0 || x >= this.count[0] || y >= this.count[1] || z >= this.count[2]) continue;
          const cell = this.at(x, y, z);
          if (this.way[cell]) found.push({ cell, away: this.place(cell, middle).distanceTo(p) });
        }
    found.sort((a, b) => a.away - b.away);
    const sees = ({ cell, away }: { cell: number; away: number }): boolean => away < 0.02 || collider.cast(p, this.place(cell, middle).sub(p).divideScalar(away), away) >= away;
    return found.find(sees)?.cell ?? -1;
  }

  /** Some steps further on the way out. */
  ahead(cell: number, steps: number): number {
    let [i, j, k] = this.split(cell);
    for (let n = 0; n < steps && j < this.count[1] - 1; n++) {
      const [a, b, c] = Cells.STEPS[this.way[this.at(i, j, k)] - 1];
      [i, j, k] = [i + a, j + b, k + c];
    }
    return this.at(i, j, k);
  }
}

const thin = new Cells(DRONE_RADIUS, DRONE_SQUASH);

test("no narrow gap leads into a dead end", () => {
  // Where a ball of 25 cm gets, there is room to turn. From each other place that the drone reaches, such a place is near.
  const wide = new Cells(0.125, 1);
  const seen = new Uint8Array(wide.length);
  let front: number[] = [];
  for (let cell = 0; cell < wide.length; cell++)
    if (wide.way[cell]) {
      seen[cell] = 1;
      front.push(cell);
    }
  for (let step = 0; step < 5; step++) {
    const next: number[] = [];
    for (const cell of front)
      thin.around(cell, (other) => {
        if (seen[other] || !thin.way[other]) return;
        seen[other] = 1;
        next.push(other);
      });
    front = next;
  }
  const gaps: { box: Box3; cells: number }[] = [];
  for (let cell = 0; cell < thin.length; cell++) {
    if (!thin.way[cell] || seen[cell]) continue;
    const gap = { box: new Box3(), cells: 0 };
    seen[cell] = 1;
    for (const queue = [cell]; queue.length > 0; gap.cells++) {
      const here = queue.pop()!;
      gap.box.expandByPoint(thin.place(here));
      thin.around(here, (other) => {
        if (seen[other] || !thin.way[other]) return;
        seen[other] = 1;
        queue.push(other);
      });
    }
    // A few cells are the corner between two things.
    if (gap.cells > 6) gaps.push(gap);
  }
  gaps.sort((a, b) => b.cells - a.cells);
  assert.equal(gaps.length, 0, [`${gaps.length} narrow gaps:`, ...gaps.slice(0, 40).map(({ box, cells }) => `${cells} cells from ${where(box.min)} to ${where(box.max)}`)].join("\n"));
});

/** Holds the sticks as a pilot does who follows the way out and looks some `steps` ahead. */
function steer(drone: Drone, pilot: Pilot, steps: number, boost: boolean): void {
  const cell = thin.near(drone.position);
  assert.ok(cell >= 0, `the drone is in a wall at ${where(drone.position)}`);
  const to = thin.place(thin.ahead(cell, steps)).sub(drone.position);
  const flat = Math.hypot(to.x, to.z);
  if (flat > 0.15) look(drone, MathUtils.clamp(MathUtils.euclideanModulo(Math.atan2(-to.x, -to.z) - drone.yaw + Math.PI, Math.PI * 2) - Math.PI, -3 * FRAME, 3 * FRAME), 0);
  look(drone, 0, MathUtils.clamp(-drone.pitch, -2 * FRAME, 2 * FRAME));
  to.normalize();
  const [s, c] = [Math.sin(drone.yaw), Math.cos(drone.yaw)];
  Object.assign(pilot, { forward: -s * to.x - c * to.z, right: c * to.x - s * to.z, up: to.y, boost });
}

test("from everywhere on the site a pilot flies out into the open, also after a wild flight", () => {
  const rnd = random(41);
  let [flights, slowest] = [0, 0];
  while (flights < 140) {
    const cell = Math.floor(rnd() * thin.length);
    const start = thin.place(cell);
    // Most flights begin low or close to a wall.
    if (!thin.way[cell] || start.x < SITE.x0 || start.x > SITE.x1 || start.z < SITE.z0 || start.z > SITE.z1) continue;
    const isNear = collider.resolve(start.clone(), 0.5);
    if (!isNear && rnd() < 0.85) continue;
    const isWild = flights % 2 === 1;
    const boost = flights % 4 > 1;
    flights++;
    const drone = createDrone(start, rnd() * 6.283);
    const pilot: Pilot = { forward: 0, right: 0, up: 0, boost: false };
    const turn = { yaw: 0, pitch: 0 };
    let left = 0;
    for (let t = 0; isWild && t < 14; t += FRAME) {
      left -= FRAME;
      if (left <= 0) {
        left = 0.3 + rnd() * 1.6;
        Object.assign(pilot, { forward: rnd() * 1.6 - 0.4, right: rnd() * 1.4 - 0.7, up: rnd() * 1.6 - 1.1, boost: rnd() < 0.5 });
        Object.assign(turn, { yaw: (rnd() - 0.5) * 3, pitch: (rnd() - 0.5) * 1.2 });
      }
      look(drone, turn.yaw * FRAME, turn.pitch * FRAME);
      updateDrone(drone, pilot, FRAME, [collider]);
      confine(drone.position);
      // Beyond the site the drone is in the open.
      if (drone.position.x < SITE.x0 - 1 || drone.position.x > SITE.x1 + 1 || drone.position.z < SITE.z0 - 1 || drone.position.z > SITE.z1 + 1) break;
    }
    let t = 0;
    let [steps, turnOf] = [5, 0];
    const last = drone.position.clone();
    while (drone.position.y < over(SITE.high) + 0.3) {
      if (t >= turnOf) {
        // Whoever pushes against an edge takes the corner in smaller steps for a moment.
        steps = drone.position.distanceTo(last) < 0.2 && t > 0 ? 1 : 5;
        turnOf = t + (steps === 1 ? 1.2 : 0.6);
        last.copy(drone.position);
      }
      steer(drone, pilot, steps, boost && steps > 1);
      updateDrone(drone, pilot, FRAME, [collider]);
      confine(drone.position);
      t += FRAME;
      assert.ok(t < 70, `from ${where(start)} the drone hangs at ${where(drone.position)}`);
    }
    slowest = Math.max(slowest, t);
  }
  assert.ok(slowest > 1);
});
