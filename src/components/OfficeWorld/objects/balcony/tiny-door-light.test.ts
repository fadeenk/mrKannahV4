import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector2, Vector3 } from "three";
import { inShadowPlane, leafEnds } from "./tiny-door-light.ts";
import { DOOR, FRONT, LAMP, WIDE } from "./tiny-door-plan.ts";

test("the shut leaf holds all the light back, and the open one none", () => {
  assert.ok(leafEnds(0) > DOOR.x + DOOR.half, `${leafEnds(0)}`);
  assert.ok(leafEnds(WIDE) < DOOR.x - DOOR.half);
});

test("the light comes in from the side of the knob, more and more", () => {
  let last = leafEnds(0);
  for (let angle = 0.02; angle < WIDE; angle += 0.02) {
    const now = leafEnds(angle);
    assert.ok(now <= last, `at ${angle.toFixed(2)}: ${now} after ${last}`);
    last = now;
  }
});

test("a point in the robot stays where it is on the plane of its outline, and one behind it lies on the same ray", () => {
  const on = inShadowPlane(new Vector3(FRONT.x, DOOR.sill + 0.05, FRONT.z), FRONT, new Vector2());
  assert.ok(Math.abs(on.x) < 1e-9 && Math.abs(on.y - 0.05) < 1e-9);
  const lamp = new Vector3(...LAMP);
  const hand = new Vector3(FRONT.x + 0.01, DOOR.sill + 0.06, FRONT.z + 0.02);
  const behind = hand.clone().sub(lamp).multiplyScalar(2.5).add(lamp);
  const seen = inShadowPlane(hand, FRONT, new Vector2());
  assert.ok(seen.distanceTo(inShadowPlane(behind, FRONT, new Vector2())) < 1e-9);
});
