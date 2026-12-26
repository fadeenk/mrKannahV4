// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { BoxGeometry, Vector3 } from "three";
import { Collider } from "../sim/collider.ts";
import { FIND_DISTANCE, finds, nearness, sees } from "./sight.ts";
import { HIDING_PLACES, ORB_COUNT, ORB_RADIUS, SHELF_STARS } from "./places.ts";

const orb = new Vector3(0, 1, 0);
const open = (_: Vector3, __: Vector3, far: number): number => far;

/** A board 2 cm thick between the drone and the ball. */
const board = new Collider(new BoxGeometry(0.02, 1, 1).translate(0.1, 1, 0));
const behindBoard = board.cast.bind(board);

test("a ball in the open is found from close by, and not from farther away", () => {
  assert.equal(finds(new Vector3(FIND_DISTANCE - 0.01, 1, 0), orb, open), true);
  assert.equal(finds(new Vector3(FIND_DISTANCE + 0.01, 1, 0), orb, open), false);
});

test("a ball behind something solid is not found", () => {
  const near = new Vector3(0.2, 1, 0);
  assert.equal(sees(near, orb, behindBoard), false);
  assert.equal(finds(near, orb, behindBoard), false);
  assert.equal(finds(new Vector3(-0.2, 1, 0), orb, behindBoard), true);
});

test("a low lip in front of a ball does not hide it", () => {
  const lip = new Collider(new BoxGeometry(0.003, 0.2, 1).translate(0.05, 1 - 0.1 + ORB_RADIUS * 0.1, 0));
  assert.equal(finds(new Vector3(0.2, 1.01, 0), orb, lip.cast.bind(lip)), true);
});

test("a ball that shows only one side through a gap is found", () => {
  for (const side of [-1, 1]) {
    const box = new Collider(new BoxGeometry(0.02, 1, 1).translate(0.1, 1, side * (0.5 - ORB_RADIUS * 0.15)));
    assert.equal(finds(new Vector3(0.2, 1, 0), orb, box.cast.bind(box)), true);
  }
});

test("a ball that is itself part of the room's surfaces can be found", () => {
  const own = new Collider(new BoxGeometry(ORB_RADIUS * 2, ORB_RADIUS * 2, ORB_RADIUS * 2).translate(0, 1, 0));
  assert.equal(finds(new Vector3(0.2, 1, 0), orb, own.cast.bind(own)), true);
});

test("the hint grows as the drone comes near", () => {
  const at = (d: number): number => nearness(new Vector3(d, 1, 0), orb);
  assert.equal(at(3), 0);
  assert.ok(at(1.2) > 0 && at(0.6) > at(1.2));
  assert.equal(at(FIND_DISTANCE), 1);
});

test("the places hold every ball but the one on the shelf, once", () => {
  const stars = [...HIDING_PLACES.map((p) => p.stars), SHELF_STARS].sort();
  assert.deepEqual(stars, Array.from({ length: ORB_COUNT }, (_, i) => i + 1));
  for (const { part, spare } of HIDING_PLACES) assert.equal(Boolean(part), Boolean(spare), "a place in another part has a spare");
});
