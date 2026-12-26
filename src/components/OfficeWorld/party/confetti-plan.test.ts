// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { ROOM } from "../../../data/office-world.ts";
import { ConfettiPlan, heightAt, SETTLED, TOP, type Under } from "./confetti-plan.ts";
import { PARTY_SECONDS } from "./party-time.ts";
import { TROPHY } from "./trophy-place.ts";

/** A desk along one wall, and a pole that nothing can lie on. */
const under: Under = (x, z) => (x < 0.8 ? 0.73 : x > 2 && x < 2.2 && z < -2 ? null : 0);

function finished(count = 900): ConfettiPlan {
  const plan = new ConfettiPlan(count);
  while (!plan.place(under, 5));
  return plan;
}

test("each piece lands on what is under it, at the moment that its plan says", () => {
  const plan = finished();
  for (let i = 0; i < plan.count; i++) {
    const [x, y, z, delay] = plan.lands.subarray(i * 4, i * 4 + 4);
    const [seconds, speed] = plan.falls.subarray(i * 4, i * 4 + 4);
    const [, from, , top] = plan.starts.subarray(i * 4, i * 4 + 4);
    assert.ok(Math.abs(y - (under(x, z) as number)) < 1e-6, `at ${x}, ${z} it lies at ${y}`);
    assert.ok(Math.abs(heightAt(seconds, from, top, speed) - y) < 1e-4);
    assert.ok(delay >= 0 && delay + seconds < SETTLED, `it lies only after ${delay + seconds} s`);
    assert.ok(heightAt(seconds * 0.7, from, top, speed) > y, "it is under its place before it lands");
  }
  assert.ok(SETTLED < PARTY_SECONDS);
});

test("they start in the room and under its ceiling, and spread over all of it", () => {
  const { lands, starts, count } = finished();
  let [desk, floor, high] = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    const [x, y, z] = lands.subarray(i * 4, i * 4 + 3);
    const [sx, sy, sz, top] = starts.subarray(i * 4, i * 4 + 4);
    for (const [px, pz] of [[x, z], [sx, sz]])
      assert.ok(px > ROOM.min[0] && px < ROOM.max[0] && pz > ROOM.min[2] && pz < ROOM.max[2], `outside at ${px}, ${pz}`);
    assert.ok(sy <= Math.fround(TOP) && top <= Math.fround(TOP) && TOP < ROOM.max[1]);
    if (y > 0.5) desk++;
    else floor++;
    if (sy === Math.fround(TOP)) high++;
  }
  assert.ok(desk > count * 0.08 && floor > count * 0.5, `${desk} on the desk, ${floor} on the floor`);
  assert.ok(high > count * 0.4 && high < count * 0.9, `${high} from the ceiling`);
});

test("none lies where the trophy comes", () => {
  const { lands, count } = finished(3000);
  for (let i = 0; i < count; i++)
    assert.ok(Math.hypot(lands[i * 4] - TROPHY.x, lands[i * 4 + 2] - TROPHY.z) > 0.085, "under the trophy");
});

test("before the room is measured every piece falls to the floor, and a room that takes none does not hang", () => {
  const plan = new ConfettiPlan(200);
  for (let i = 0; i < plan.count; i++) assert.ok(plan.lands[i * 4 + 1] === 0 && plan.falls[i * 4] > 0);
  while (!plan.place(() => null, 5));
  for (let i = 0; i < plan.count; i++) assert.equal(plan.lands[i * 4 + 1], 0);
});
