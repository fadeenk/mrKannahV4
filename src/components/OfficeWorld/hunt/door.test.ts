// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { BoxGeometry, Quaternion, Vector3 } from "three";
import { BALCONY } from "../../../data/office-world.ts";
import { Collider } from "../sim/collider.ts";
import { DOOR, rollOut } from "./door.ts";
import { ORB_RADIUS } from "./places.ts";

const FLOOR = -0.02;
const floor = new Collider(new BoxGeometry(4, 0.1, 4).translate(1.6, FLOOR - 0.05, 1));
const sill = new Collider(new BoxGeometry(0.1, 0.008, 0.034).translate(DOOR.x, FLOOR + 0.004, 0.223));
const at = new Vector3();
const turn = new Quaternion();

test("the ball rolls out of the door, slows down and lies on the deck", () => {
  const roll = rollOut([floor, sill]);
  assert.ok(roll);
  roll.at(0, at, turn);
  assert.ok(at.z + ORB_RADIUS < 0.2, "it starts behind the face of the house");
  const before = at.clone();
  let last = Infinity;
  for (let t = 0.25; t <= roll.seconds; t += 0.25) {
    roll.at(t, at, turn);
    const speed = at.distanceTo(before) / 0.25;
    assert.ok(speed < last + 0.02, `it never gets faster: ${speed.toFixed(2)} m/s after ${last.toFixed(2)}`);
    last = speed;
    before.copy(at);
  }
  assert.ok(last < 0.12, `its last stretch is slow: ${last.toFixed(2)} m/s`);
  assert.ok(Math.abs(roll.end.y - FLOOR - ORB_RADIUS) < 0.002);
  assert.ok(roll.end.z > 0.7 && roll.end.z < BALCONY.max[2] - 0.2 && roll.end.x > BALCONY.min[0]);
  roll.at(roll.seconds + 5, at, turn);
  assert.ok(at.distanceTo(roll.end) < 1e-6, "it stays where it stopped");
});

test("it turns as far as it rolls", () => {
  const roll = rollOut([floor, sill]);
  assert.ok(roll);
  const one = new Quaternion();
  const from = new Vector3();
  roll.at(0.6, from, one);
  roll.at(0.65, at, turn);
  assert.ok(Math.abs((one.angleTo(turn) * ORB_RADIUS) / from.distanceTo(at) - 1) < 0.05);
});

test("something in front of the door gives no roll", () => {
  const box = new Collider(new BoxGeometry(0.4, 0.4, 0.05).translate(DOOR.x, 0.1, 0.4));
  assert.equal(rollOut([floor, sill, box]), null);
});
