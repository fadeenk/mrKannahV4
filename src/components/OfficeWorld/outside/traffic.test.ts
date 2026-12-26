// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { AIRSPACE } from "../../../data/office-world.ts";
import { HeightMap } from "./city-map.ts";
import { CAST } from "./people-cast.ts";
import { PeopleWriter, SOLE } from "./people-models.ts";
import { lengthOf, pathAt, walkers } from "./people-plan.ts";
import { buildQuarter } from "./quarter-plan.ts";
import { LOOK_NAMES, lookOf, modelTable, PAINT_NAMES, ROW_START, sizeOf, SKIN } from "./traffic-models.ts";
import { AHEAD, buildRoads, CORNER, GRID, ISLAND, LAST_STREET, LANES, pastAsphalt, pointOn, signalPosts, STOP, STREET_Y, type Lane, type Way } from "./traffic-roads.ts";
import { HARDEST, KINDS, TICK, Traffic, type Car, type Pose } from "./traffic.ts";

type Corners = readonly (readonly [number, number])[];
type Placed = Pose & { car: Car; v: number; link: Lane | Way; step: number };

function cornersOf({ x, z, fx, fz, car }: Placed): Corners {
  const [l, w] = [KINDS[car.kind].long / 2, KINDS[car.kind].wide / 2];
  return [[l, w], [l, -w], [-l, -w], [-l, w]].map(([a, b]) => [x + fx * a - fz * b, z + fz * a + fx * b] as const);
}

/** Whether a straight line fits between two boxes. */
function apart(a: Corners, b: Corners): boolean {
  for (const box of [a, b])
    for (let i = 0; i < 2; i++) {
      const [nx, nz] = [box[i + 1][0] - box[i][0], box[i + 1][1] - box[i][1]];
      let [a0, a1, b0, b1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const [x, z] of a) [a0, a1] = [Math.min(a0, x * nx + z * nz), Math.max(a1, x * nx + z * nz)];
      for (const [x, z] of b) [b0, b1] = [Math.min(b0, x * nx + z * nz), Math.max(b1, x * nx + z * nz)];
      if (a1 < b0 || b1 < a0) return true;
    }
  return false;
}

const tell = (car: Car): string => `${KINDS[car.kind].model} ${car.id} on ${car.link.kind} ${car.link.id} at ${car.s.toFixed(1)} m, ${car.v.toFixed(1)} m/s`;

/** Metres from the island in the middle of the road; below zero on it. */
function pastIsland(x: number, z: number): number {
  const along = z - GRID.z;
  const v = Math.abs(along - Math.max(0, Math.min(LAST_STREET, Math.round(along / GRID.dz))) * GRID.dz) - GRID.street;
  if (along < 0 || along > LAST_STREET * GRID.dz) return Infinity;
  const { half, round, from } = ISLAND;
  const [a, b] = [Math.abs(x - GRID.x) - half + round, from + round - v];
  return a > 0 && b > 0 ? Math.hypot(a, b) - round : Math.max(a, b) - round;
}

/** One drive for all checks of the movement: half an hour, with every car after every step. */
const MINUTES = 31;
function runDrive() {
  const traffic = new Traffic({ seed: 5 });
  const bumps: string[] = [];
  const reds: string[] = [];
  const jumps: string[] = [];
  const turns: string[] = [];
  const strays: string[] = [];
  const wheels: string[] = [];
  const known = new Map<number, Placed>();
  const passed = new Map<number, number>();
  const used = new Set<number>();
  const now: Pose = { x: 0, z: 0, fx: 0, fz: 0, steer: 0, gone: 0 };
  let [pushed, braked, hard, all, moving, most, fewest, longest, blinked, turning, closest, sharpest] = [0, 0, 0, 0, 0, 0, Infinity, 0, 0, 0, Infinity, 0];

  /** What a car did in this step, against where it was after the last one. */
  const compare = (was: Placed, car: Car, step: number): void => {
    const moved = Math.hypot(now.x - was.x, now.z - was.z);
    // The middle of a car that turns goes a little farther or less far than its bumper.
    if (moved > Math.max(was.v, car.v) * TICK * 1.12 + 0.02) jumps.push(`${tell(car)} moved ${moved.toFixed(2)} m`);
    const swing = Math.abs(Math.asin(Math.max(-1, Math.min(1, was.fx * now.fz - was.fz * now.fx))));
    if (swing > 0.02 + (moved / KINDS[car.kind].axles) * 1.05) turns.push(`${tell(car)} swung ${swing.toFixed(3)}`);
    if (Math.abs(now.gone - was.gone - moved) > moved * 0.16 + 0.01) wheels.push(`${tell(car)} rolled ${(now.gone - was.gone).toFixed(2)} m of ${moved.toFixed(2)}`);
    if (was.link === car.link) return;
    passed.set(was.link.id, (passed.get(was.link.id) ?? 0) + 1);
    if (car.link.kind === "lane") return;
    used.add(car.link.id);
    const junction = car.link.from.to;
    if (junction && traffic.signal(junction, car.link.heading % 2) === "red") reds.push(`${tell(car)} after ${step} steps`);
    if (car.link.turn === 0) return;
    turning++;
    if (traffic.indicator(car) === car.link.turn) blinked++;
  };

  const steps = Math.round((MINUTES * 60) / TICK);
  for (let step = 0; step < steps; step++) {
    traffic.step();
    most = Math.max(most, traffic.cars.length);
    fewest = Math.min(fewest, traffic.cars.length);
    const cells = new Map<number, Placed[]>();
    for (const car of traffic.cars) {
      traffic.pose(car, 0, now);
      all++;
      if (car.v > 0.5) moving++;
      pushed = Math.max(pushed, car.a);
      braked = Math.min(braked, car.a);
      if (car.a < -4) hard++;
      longest = Math.max(longest, car.waited);
      let it = known.get(car.id);
      if (it) compare(it, car, step);
      else known.set(car.id, (it = { ...now, car, v: 0, link: car.link, step }));
      Object.assign(it, now);
      it.v = car.v;
      it.link = car.link;
      it.step = step;
      sharpest = Math.max(sharpest, Math.abs(now.steer));
      if (now.z > GRID.z - GRID.street)
        for (const [x, z] of cornersOf(it)) {
          closest = Math.min(closest, pastIsland(x, z));
          if (pastAsphalt(x, z) > 0) strays.push(`${tell(car)} hangs ${pastAsphalt(x, z).toFixed(2)} m over the kerb`);
        }
      const [cx, cz] = [Math.floor(now.x / 14), Math.floor(now.z / 14)];
      for (let a = -1; a <= 1; a++)
        for (let b = -1; b <= 1; b++)
          for (const other of cells.get((cx + a) * 1000 + cz + b) ?? []) {
            const reach = (KINDS[car.kind].long + KINDS[other.car.kind].long) / 2 + 1;
            if ((other.x - now.x) ** 2 + (other.z - now.z) ** 2 > reach * reach) continue;
            if (!apart(cornersOf(it), cornersOf(other))) bumps.push(`${tell(car)} and ${tell(other.car)} after ${step} steps`);
          }
      const cell = cx * 1000 + cz;
      const here = cells.get(cell);
      if (here) here.push(it);
      else cells.set(cell, [it]);
    }
    if (step % 600 === 0) for (const [id, it] of known) if (it.step !== step) known.delete(id);
  }
  return { traffic, bumps, reds, jumps, turns, passed, used, pushed, braked, hard, all, moving, most, fewest, longest, blinked, turning, strays, wheels, closest, sharpest };
}
let driven: ReturnType<typeof runDrive> | null = null;
const drive = (): ReturnType<typeof runDrive> => (driven ??= runDrive());

const few = (found: string[]): string => `${found.length} times, first: ${found.slice(0, 3).join("; ")}`;

test("no two cars ever overlap", () => {
  const { bumps } = drive();
  assert.equal(bumps.length, 0, few(bumps));
});

test("no car crosses a junction at a red light", () => {
  const { reds } = drive();
  assert.equal(reds.length, 0, few(reds));
});

test("a driver whom the amber light surprises goes on or stops, and does not waver", () => {
  type Inside = { add: (lane: Lane, s: number, v: number) => void; taken: Float64Array };
  const count = { stopped: 0, went: 0 };
  const traffic = new Traffic({ share: 1e-9, warmUp: 0 });
  const { add, taken } = traffic as unknown as Inside;
  const lane = traffic.roads.lanes.find(({ to, heading, row }) => to?.i === 0 && to.j === 3 && heading === 1 && row === 1) as Lane;
  const straight = lane.ways.find(({ turn }) => turn === 0) as Way;
  const junction = straight.from.to;
  assert.ok(junction);
  for (let v = 7; v <= 12; v += 1)
    for (let more = -1; more <= 3; more += 0.08) {
      while (traffic.cars.length) traffic.step();
      // One car in an empty city, around the place where he can just stop, at the moment when the green ends.
      while (traffic.signal(junction, 1) !== "green") traffic.step();
      while (traffic.signal(junction, 1) === "green") traffic.step();
      const way = (v * v) / 6 + more;
      add.call(traffic, lane, lane.length - way, v);
      const [car] = traffic.cars;
      car.route = straight;
      car.cleared = true;
      taken[straight.into.id] += car.long + car.room;
      const where = `${way.toFixed(2)} m before the line at ${v} m/s`;
      let [was, changes] = [true, 0];
      for (let n = 0; n < 70 && car.link === lane; n++) {
        traffic.step();
        if (car.cleared !== was) changes++;
        was = car.cleared;
        assert.ok(car.a > -4.8, `brakes with ${car.a.toFixed(1)} m/s2 from ${where}`);
      }
      assert.ok(changes < 2, `changes his mind ${changes} times from ${where}`);
      if (car.link === lane) count.stopped++;
      else {
        count.went++;
        assert.notEqual(traffic.signal(junction, 1), "red", where);
      }
    }
  assert.ok(count.stopped > 100 && count.went > 50, JSON.stringify(count));
});

test("cars speed up and brake as people do", () => {
  const { pushed, braked, hard, all } = drive();
  assert.ok(pushed <= 3, `pulls away with ${pushed.toFixed(2)} m/s2`);
  assert.ok(braked >= -HARDEST, `brakes with ${braked.toFixed(2)} m/s2`);
  assert.ok(hard / all < 0.003, `${((hard / all) * 100).toFixed(2)} % of the time someone brakes hard`);
});

test("no car jumps, and none turns on the spot", () => {
  const { jumps, turns } = drive();
  assert.equal(jumps.length, 0, few(jumps));
  assert.equal(turns.length, 0, few(turns));
});

test("cars, buses and lorries keep to the asphalt and clear of the island", () => {
  const { strays, closest } = drive();
  assert.equal(strays.length, 0, few(strays));
  assert.ok(closest > 0.4, `a car passes the island at ${closest.toFixed(2)} m`);
});

test("wheels roll as far as the car goes, and steer into its turns", () => {
  const { wheels, sharpest } = drive();
  assert.equal(wheels.length, 0, few(wheels));
  assert.ok(sharpest > 0.3 && sharpest < 0.75, `the front wheels turn by ${((sharpest * 180) / Math.PI).toFixed(0)} degrees`);
  const traffic = new Traffic({ share: 1e-9, warmUp: 0 });
  const { add } = traffic as unknown as { add: (lane: Lane, s: number, v: number) => void };
  for (const way of traffic.roads.ways) {
    add.call(traffic, way.from, 0, 5);
    const car = traffic.cars[traffic.cars.length - 1];
    Object.assign(car, { link: way, last: way.from, route: way, kind: 0, s: way.length / 2 + KINDS[0].nose });
    const { steer } = traffic.pose(car, 0, { x: 0, z: 0, fx: 0, fz: 0, steer: 0, gone: 0 });
    assert.equal(Math.abs(steer) < 0.01 ? 0 : -Math.sign(steer), way.turn);
  }
});

test("every road keeps moving", () => {
  const { traffic, passed, longest, moving, all, fewest, most } = drive();
  for (const lane of traffic.roads.lanes) {
    if (!lane.to) continue;
    const cars = passed.get(lane.id) ?? 0;
    assert.ok(cars > MINUTES * 0.45, `only ${cars} cars left lane ${lane.id} to junction ${lane.to.i},${lane.to.j}`);
  }
  assert.ok(longest < 60, `someone waited ${longest.toFixed(0)} s at a line`);
  assert.ok(moving / all > 0.42, `${((moving / all) * 100).toFixed(0)} % of the cars move`);
  assert.ok(fewest > 15 && most < 110, `between ${fewest} and ${most} cars`);
});

test("cars turn left and right, with the indicator on", () => {
  const { traffic, used, blinked, turning } = drive();
  const [left, straight, right] = traffic.turns;
  assert.ok(left > 80 && right > 160 && straight > left + right, `${left} left, ${straight} straight on, ${right} right`);
  assert.equal(blinked, turning);
  for (const { i, j, ways } of traffic.roads.junctions) {
    const taken = new Set(ways.filter((way) => used.has(way.id)).map((way) => `${way.heading},${way.turn}`));
    // Few people turn off the boulevard on their way out of the city, so a turn or two may stay without a car.
    assert.ok(taken.size >= new Set(ways.map((way) => `${way.heading},${way.turn}`)).size - 2, `${taken.size} ways taken at ${i},${j}`);
  }
});

test("a place between two steps is the place where the car then is", () => {
  const traffic = new Traffic({ seed: 9, warmUp: 5 });
  const [early, late]: Pose[] = [0, 1].map(() => ({ x: 0, z: 0, fx: 0, fz: 0, steer: 0, gone: 0 }));
  for (let n = 0; n < 300; n++) {
    const before = traffic.cars.map((car) => ({ car, ...traffic.pose(car, TICK, early) }));
    // The step chooses the new acceleration first, so the last one has to be followed to its end.
    const drawn = new Map(before.map((b) => [b.car.id, b]));
    traffic.step();
    for (const car of traffic.cars) {
      const was = drawn.get(car.id);
      if (!was) continue;
      traffic.pose(car, 0, late);
      const limit = 0.5 * 3.5 * TICK * TICK + 0.02;
      assert.ok(Math.hypot(late.x - was.x, late.z - was.z) < limit, `${tell(car)} would jump`);
    }
  }
});

test("the same seed gives the same traffic, and a smaller share fewer cars", () => {
  const places = (seed: number, share: number): string => {
    const traffic = new Traffic({ seed, share, warmUp: 20 });
    return traffic.cars.map((car) => `${car.link.id}:${car.s.toFixed(3)}`).join();
  };
  assert.equal(places(3, 1), places(3, 1));
  assert.notEqual(places(3, 1), places(4, 1));
  const count = (share: number): number => {
    const traffic = new Traffic({ share, warmUp: 120 });
    return traffic.cars.length;
  };
  assert.ok(count(0.5) < count(1) * 0.75);
});

test("the clock of the world drives the steps, and the same clock gives the same traffic", () => {
  const traffic = new Traffic({ warmUp: 5 });
  const start = traffic.time;
  let clock = 0;
  for (let frame = 0; frame < 600; frame++) {
    clock += 1 / 60;
    const since = traffic.advance(clock);
    assert.ok(since >= 0 && since < TICK);
  }
  assert.ok(Math.abs(traffic.time - start - 10) < TICK + 1e-6);
  // A clock that stands still holds the cars, and one that a tool sets gives one picture, whatever was before.
  const places = (): string => traffic.cars.map((car) => `${car.id}:${car.link.id}:${car.s.toFixed(3)}`).join();
  assert.ok(traffic.advance(clock) < TICK);
  traffic.advance(40);
  const [held, time] = [places(), traffic.time];
  for (let frame = 0; frame < 5; frame++) assert.equal(traffic.advance(40), 0);
  assert.deepEqual([places(), traffic.time], [held, time]);
  traffic.advance(3);
  assert.notEqual(places(), held);
  traffic.advance(3.4);
  traffic.advance(40);
  assert.equal(places(), held);
  assert.ok(traffic.advance(40.05) > 0.04);
});

test("the lanes fit the paint of their road", () => {
  for (const [name, { half, inner, outer, dash, side }] of Object.entries(LANES)) {
    const widest = Math.max(...KINDS.map((kind) => kind.wide)) / 2;
    assert.ok(inner - widest > 0.27, `${name}: a bus drives on the middle line`);
    assert.ok(inner + widest < dash && dash < outer - widest, `${name}: a bus drives on the dashes`);
    assert.ok(outer + widest < side && side < half, `${name}: a bus drives on the side line`);
  }
  const { lanes } = buildRoads();
  for (const lane of lanes) {
    const road = lane.heading % 2 === 0 ? LANES.street : Math.abs(lane.x - GRID.x) < GRID.dx / 2 ? LANES.boulevard : LANES.avenue;
    const [across, pitch, first] = lane.heading % 2 === 0 ? [lane.z, GRID.dz, GRID.z] : [lane.x, GRID.dx, GRID.x];
    const off = across - first - Math.round((across - first) / pitch) * pitch;
    assert.ok(Math.abs(Math.abs(off) - (lane.row === 0 ? road.inner : road.outer)) < 1e-6);
    // They keep to the right: the middle of the road lies to the left.
    const [ax, az] = AHEAD[lane.heading];
    const right = lane.heading % 2 === 0 ? off * ax : -off * az;
    assert.ok(right > 0, `lane ${lane.id} runs on the wrong side`);
  }
});

test("cars enter and leave the map where nobody sees it", () => {
  const map = new HeightMap();
  buildQuarter(map);
  const { min, max } = AIRSPACE[2];
  const eyes: number[][] = [];
  for (const x of [min[0], 1.7, max[0]]) for (const y of [-1, 1.5, max[1] + 0.5]) for (const z of [0.6, 3, max[2] + 0.4]) eyes.push([x, y, z]);
  const seen = (x: number, z: number): boolean =>
    eyes.some(([ex, ey, ez]) => {
      const steps = Math.ceil(Math.hypot(x - ex, z - ez) / 1.2);
      for (let k = 1; k < steps; k++) {
        const t = k / steps;
        if (map.heightAt(ex + (x - ex) * t, ez + (z - ez) * t) > ey - STREET_Y + (1.5 + STREET_Y - ey) * t) return false;
      }
      return true;
    });
  const at = { x: 0, z: 0 };
  const found: string[] = [];
  let checked = 0;
  for (const lane of buildRoads().lanes) {
    if (lane.far) {
      pointOn(lane, lane.entry ? 0 : lane.length, at);
      assert.ok(Math.hypot(at.x, at.z) > 340, `lane ${lane.id} ends ${Math.hypot(at.x, at.z).toFixed(0)} m away`);
      continue;
    }
    if (lane.to && !lane.entry) continue;
    checked++;
    // The whole car, up to a lorry, is out of sight when it comes or goes.
    for (const s of lane.entry ? [-6, -3, 0] : [lane.length, lane.length + 3, lane.length + 6]) {
      pointOn(lane, s, at);
      if (seen(at.x, at.z)) found.push(`lane ${lane.id} at ${at.x.toFixed(0)}, ${at.z.toFixed(0)}`);
    }
  }
  assert.equal(found.length, 0, few(found));
  assert.equal(checked, 24);
});

test("the bodies are as large as the traffic takes them to be, and look outward", () => {
  for (const detail of [true, false]) {
    const { data, width, corners, index } = modelTable(detail);
    assert.ok(corners < 65536 && Math.max(...index) < corners);
    LOOK_NAMES.forEach((name, row) => {
      const [half, wide, tall] = sizeOf(row);
      const at = (c: number): number => (row * width + ROW_START + c * 2) * 4;
      const place = (c: number): number[] => [...data.subarray(at(c), at(c) + 3)];
      let [long, broad, high, low] = [0, 0, 0, Infinity];
      for (let c = 0; c < corners; c++) {
        // A look with fewer parts than the others leaves the end of its row empty.
        if (!data.subarray(at(c), at(c) + 8).some(Boolean)) continue;
        const [x, y, z] = place(c);
        const n = Math.hypot(...data.subarray(at(c) + 4, at(c) + 7));
        assert.ok(Number.isFinite(x + y + z + n));
        const skin = data[at(c) + 3];
        if (skin > SKIN.wheel) continue;
        assert.ok(Math.abs(n - 1) < 0.15, `${name} has a normal of length ${n.toFixed(2)}`);
        [long, broad, high, low] = [Math.max(long, Math.abs(z)), Math.max(broad, Math.abs(x)), Math.max(high, y), Math.min(low, y)];
      }
      assert.ok(Math.abs(long - half) < 0.03, `${name} is ${(long * 2).toFixed(2)} m long`);
      assert.ok(broad <= wide + 0.01 && broad > wide - 0.08, `${name} is ${(broad * 2).toFixed(2)} m wide`);
      assert.ok(high <= tall + 0.05 && high > tall - 0.85, `${name} is ${high.toFixed(2)} m high of ${tall}`);
      assert.ok(Math.abs(low) < 0.02, `${name} stands ${low.toFixed(3)} m over the road`);
      // Each face looks the way that its corners say.
      let [outward, faces] = [0, 0];
      for (let k = 0; k < index.length; k += 3) {
        const [a, b, c] = [index[k], index[k + 1], index[k + 2]];
        if (data[at(a) + 3] > SKIN.wheel) continue;
        const [p, q, r] = [place(a), place(b), place(c)];
        const [u, v] = [q.map((w, i) => w - p[i]), r.map((w, i) => w - p[i])];
        const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const size = Math.hypot(...face);
        if (size < 1e-5) continue;
        faces += size;
        if (face[0] * data[at(a) + 4] + face[1] * data[at(a) + 5] + face[2] * data[at(a) + 6] > 0) outward += size;
      }
      assert.ok(outward / faces > 0.97, `${((outward / faces) * 100).toFixed(1)} % of ${name} looks outward`);
    });
  }
});

test("every kind of car has its looks, and the desert keeps them bright", () => {
  const seen = new Set<string>();
  const paints = new Map<string, number>();
  let all = 0;
  KINDS.forEach(({ model, share }) => {
    for (let k = 0; k < 2000; k++) {
      const { look, paint } = lookOf(model, (k + 0.5) / 2000);
      assert.ok(look >= 0 && paint >= 0);
      assert.deepEqual([...sizeOf(look)], [KINDS.find((kind) => kind.model === model)].flatMap((kind) => (kind ? [kind.long / 2, kind.wide / 2, kind.tall] : [])));
      seen.add(LOOK_NAMES[look]);
      paints.set(PAINT_NAMES[paint], (paints.get(PAINT_NAMES[paint]) ?? 0) + share);
      all += share;
    }
  });
  assert.equal(seen.size, LOOK_NAMES.length);
  const share = (...names: string[]): number => names.reduce((sum, name) => sum + (paints.get(name) ?? 0), 0) / all;
  assert.ok(share("white", "pearl", "silver", "steel", "sand") > 0.5, `${(share("white", "pearl", "silver", "steel", "sand") * 100).toFixed(0)} % are bright`);
  assert.ok(share("red", "wine", "blue", "sky") > 0.08 && share("black", "night") > 0.05);
});

/** Metres past the kerb of the nearest road: above zero on the pavement or beyond it. */
function pastKerb(x: number, z: number): number {
  const [i, j] = [Math.round((x - GRID.x) / GRID.dx), Math.round((z - GRID.z) / GRID.dz)];
  const gone = i === 0 && z < GRID.z - GRID.street;
  const u = gone ? Infinity : Math.abs(x - GRID.x - i * GRID.dx) - (i === 0 ? GRID.boulevard : GRID.avenue);
  const v = Math.abs(z - GRID.z - j * GRID.dz) - GRID.street;
  const bend = u < CORNER && v < CORNER && u > 0 && v > 0 ? CORNER - Math.hypot(CORNER - u, CORNER - v) : Infinity;
  return Math.min(u, v, bend);
}

test("the poles of the traffic lights stand on the pavement, and a light hangs over every lane", () => {
  const posts = signalPosts();
  assert.equal(posts.length, 18);
  const { lanes, junctions } = buildRoads();
  for (const { x, z, heading, green, offset, heads } of posts) {
    assert.ok(pastKerb(x, z) > 0.2, `a pole stands ${pastKerb(x, z).toFixed(2)} m past the kerb at ${x}, ${z}`);
    const [ax, az] = AHEAD[heading];
    heads.forEach((head, k) => {
      const under = lanes.filter((lane) => {
        const off = Math.abs((head.x - lane.x) * az) + Math.abs((head.z - lane.z) * ax);
        const beyond = (head.x - lane.x) * ax + (head.z - lane.z) * az - lane.length;
        return lane.to && lane.heading === heading && off < 0.01 && beyond > 0 && beyond < 40;
      });
      assert.equal(under.length, 1, `head ${k} at ${head.x}, ${head.z} hangs over ${under.length} lanes`);
      assert.deepEqual([under[0].to?.green, under[0].to?.offset], [green, offset]);
    });
  }
  assert.equal(junctions.length, 5);
});

test("the asphalt ends at the kerb and at the island, and the stop lines lie on it", () => {
  for (let z = GRID.z - GRID.street + 0.05; z < GRID.z + LAST_STREET * GRID.dz + GRID.street; z += 0.37)
    for (let x = GRID.x - 40; x < GRID.x + 40; x += 0.37) {
      const [kerb, island] = [pastKerb(x, z), pastIsland(x, z)];
      if (Math.abs(kerb) < 0.02 || Math.abs(island) < 0.02) continue;
      assert.equal(pastAsphalt(x, z) < 0, kerb < 0 && island > 0, `at ${x.toFixed(2)}, ${z.toFixed(2)}`);
    }
  const at = { x: 0, z: 0 };
  for (const lane of buildRoads().lanes) {
    if (!lane.to) continue;
    pointOn(lane, lane.length, at);
    const across = lane.heading % 2 === 0 ? Math.abs(at.x - lane.to.x) - GRID.boulevard : Math.abs(at.z - lane.to.z) - GRID.street;
    assert.ok(Math.abs(across - STOP) < 1e-6);
    // The front of the island stands behind the line, so that nobody waits beside its end.
    if (lane.heading % 2 === 1) assert.ok(ISLAND.from > STOP + 0.5);
    for (const side of [-1.27, 1.27]) {
      const [ax, az] = AHEAD[lane.heading];
      assert.ok(pastAsphalt(at.x - az * side, at.z + ax * side) < -0.4);
    }
  }
});

test("people keep to the pavement, also around the corners", () => {
  for (const walker of walkers(1)) {
    const long = lengthOf(walker);
    const ends = pathAt(walker, long);
    const first = pathAt(walker, 0);
    assert.ok(Math.hypot(ends.x - first.x, ends.z - first.z) < 1e-6);
    for (let s = 0; s < long; s += 0.5) {
      const { x, z, fx, fz } = pathAt(walker, s);
      const past = pastKerb(x, z);
      const inLot = Math.min(x - walker.x0, walker.x1 - x, z - walker.z0, walker.z1 - z);
      assert.ok(past > 0.4, `someone walks ${past.toFixed(2)} m past the kerb at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      assert.ok(inLot < 0.36, `someone walks ${inLot.toFixed(2)} m inside the path at ${x.toFixed(1)}, ${z.toFixed(1)}`);
      const next = pathAt(walker, s + 0.01);
      assert.ok(Math.hypot(next.x - x - fx * 0.01, next.z - z - fz * 0.01) < 2e-4, `the path jumps at ${s} m`);
    }
  }
});

test("at most 25 people walk, most of them near, and nobody through anybody", () => {
  const crowd = walkers(1);
  assert.ok(crowd.length > 18 && crowd.length <= 25, `${crowd.length} people`);
  assert.ok(walkers(0.4).length < crowd.length * 0.5);
  for (const share of [0.4, 1]) {
    const company = new Set(walkers(share).map(({ outfit }) => outfit.with));
    assert.ok(company.has("dog") && company.has("stroller") && company.has("bicycle"), `a share of ${share} leaves out who has company`);
  }
  for (let clock = 0; clock < 900; clock += 15) {
    const away = crowd.map((w) => pathAt(w, w.start + w.speed * clock)).map(({ x, z }) => Math.hypot(x, z));
    assert.ok(away.filter((d) => d < 100).length >= 5 && away.filter((d) => d > 200).length <= 3, `${clock} s: ${away.map((d) => d.toFixed(0)).join()}`);
  }
  crowd.forEach((a, k) => {
    for (const b of crowd.slice(k + 1)) {
      if (a.x0 !== b.x0 || a.z0 !== b.z0) continue;
      assert.equal(a.speed, b.speed);
      const long = lengthOf(a);
      const gap = Math.abs(a.start - b.start) % long;
      assert.ok(Math.min(gap, long - gap) > (b.outfit.tall < 1.2 || a.outfit.tall < 1.2 ? 1 : 3.5), `two people walk ${gap.toFixed(1)} m apart`);
    }
  });
});

test("every body has clean numbers, joints that fit, and stands on the ground", () => {
  for (const outfit of CAST) {
    const writer = new PeopleWriter();
    const { frame } = writer.add(outfit);
    const { place, facing, index } = writer.out;
    assert.ok(place.every(Number.isFinite) && facing.every(Number.isFinite));
    assert.ok(Math.max(...index) < place.length / 4);
    const heights = place.filter((_, k) => k % 4 === 1);
    assert.ok(Math.min(...heights) > -0.03, `${Math.min(...heights).toFixed(3)} m under the ground`);
    if (!frame.ride) assert.ok(Math.abs(frame.hip - frame.thigh - frame.shin - outfit.tall * SOLE) < 1e-6);
  }
});
