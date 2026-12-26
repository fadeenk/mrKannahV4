// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { LANDMARKS, RAIL_EYE, ROW_Z, standOf, STREET_Y } from "./layout.ts";
import { TowersPlan } from "./towers-plan.ts";
import { GRID, LAST_STREET } from "./traffic-roads.ts";
import { alongLane, BODIES, BOULEVARD, crossing, FLYOVERS, highAt, LAKE_DRIVE, ROADS, STREAM_LAMPS, STREAM_LANES, streamCars, streamLamps } from "./stream-plan.ts";

test("both roads of the stream lie in free ground inside the sky", () => {
  for (const { z, half, x0, x1 } of ROADS)
    for (const x of [x0, x1]) assert.ok(Math.hypot(x, z + half, STREET_Y) < 590, `the road ends at ${x.toFixed(0)}, ${z}`);
  const lastWalk = GRID.z + LAST_STREET * GRID.dz + GRID.street + GRID.walk;
  assert.ok(BOULEVARD.z - BOULEVARD.half > lastWalk - 0.5, "the boulevard lies behind the last street");
  assert.ok(LAKE_DRIVE.z - LAKE_DRIVE.half > standOf("fountains").z + 14, "the drive lies behind the rings of the fountains");
  const { blocks } = new TowersPlan().build();
  const at = blocks.getAttribute("position");
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    for (const road of ROADS)
      assert.ok(x < road.x0 || x > road.x1 || Math.abs(z - road.z) > road.half - 0.01 || y - STREET_Y > 14, `a hall stands on the road at ${x.toFixed(0)}, ${z.toFixed(1)}`);
  }
});

test("a flyover rises only where no key landmark needs a free foot", () => {
  for (const { id, key } of LANDMARKS) {
    if (!key) continue;
    const { x, half } = crossing(id);
    for (const at of [x - half, x, x + half]) assert.ok(highAt(BOULEVARD, at) < BOULEVARD.high + 0.01, `the boulevard is ${highAt(BOULEVARD, at).toFixed(1)} m high before ${id}`);
  }
  for (const { x, half } of FLYOVERS) {
    assert.ok(half > 30 && highAt(BOULEVARD, x) > BOULEVARD.high + 3, `the flyover at ${x.toFixed(0)}`);
    // The rail looks down on its lamps, so the row behind it stays free.
    assert.ok(STREET_Y + highAt(BOULEVARD, x) + STREAM_LAMPS.high < RAIL_EYE[1] - 3);
  }
});

test("the stream never stops, and nobody drives into anybody", () => {
  const cars = streamCars(1);
  const buses = cars.filter(({ body }) => body === "bus").length;
  const stretched = cars.filter(({ body }) => body === "stretched").length;
  assert.ok(cars.length > 400 && cars.length < 800, `${cars.length} cars`);
  assert.ok(buses >= 6 && buses < cars.length * 0.06 && stretched >= 6 && stretched < cars.length * 0.06, `${buses} buses, ${stretched} stretched cars`);
  for (const lane of STREAM_LANES) {
    const row = cars.filter((car) => car.lane === lane);
    for (const clock of [0, 31.4, 400, 7213]) {
      const at = row.map((car) => ({ car, s: alongLane(car, clock), next: alongLane(car, clock + 0.1) })).sort((a, b) => a.s - b.s);
      at.forEach(({ car, s, next }, k) => {
        const speed = ((next - s + lane.long) % lane.long) / 0.1;
        assert.ok(speed > 1.4 && speed < 9, `a car drives ${speed.toFixed(1)} m/s`);
        const ahead = at[(k + 1) % at.length];
        const gap = ((ahead.s - s + lane.long) % lane.long) - (BODIES[car.body].long + BODIES[ahead.car.body].long) / 2;
        assert.ok(gap > 0.3, `${car.body} and ${ahead.car.body} are ${gap.toFixed(2)} m apart at ${s.toFixed(0)}`);
      });
    }
  }
});

test("a weaker computer draws fewer cars of the stream", () => {
  const [all, half] = [streamCars(1).length, streamCars(0.5).length];
  assert.ok(half > all * 0.4 && half < all * 0.6, `${half} of ${all}`);
  assert.equal(streamCars(0).length, 0);
});

test("the stream lies before the first houses of the row and has lamps on both sides", () => {
  assert.ok(BOULEVARD.z - BOULEVARD.half < ROW_Z && BOULEVARD.z + BOULEVARD.half <= ROW_Z + 4);
  for (const road of ROADS)
    for (const side of [1, -1] as const)
      for (const { x, z } of streamLamps(road, side)) assert.ok(x > road.x0 && x < road.x1 && Math.abs(z - road.z) < road.half);
});
