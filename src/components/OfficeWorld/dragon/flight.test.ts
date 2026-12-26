// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import { HEAD_LENGTH, Spine, SPINE_POINTS, SPINE_STEP, Way } from "./flight.ts";
import { lightGeometry, solidGeometry } from "./shape.ts";

const way = new Way();
const EYE = new Vector3(1.6, 1.3, 0.6);
const DT = 1 / 30;
const at = (spine: Spine, i: number): Vector3 => new Vector3(spine.points[i].x, spine.points[i].y, spine.points[i].z);

test("the body keeps its length and never jumps along the whole way", () => {
  const spine = new Spine(way);
  const before = new Vector3();
  let first = true;
  for (let s = way.street, t = 0; s < way.length - 5; s += way.speedAt(s) * DT, t += DT) {
    spine.update(s, t, EYE, DT);
    for (let i = 1; i < SPINE_POINTS; i++) {
      const gap = at(spine, i).distanceTo(at(spine, i - 1));
      assert.ok(gap > SPINE_STEP * 0.5 && gap < SPINE_STEP * 1.6, `points ${i - 1} and ${i} are ${gap.toFixed(2)} m apart at ${t.toFixed(1)} s`);
    }
    const head = at(spine, 0);
    if (!first) assert.ok(head.distanceTo(before) < 2.5, `the snout jumped ${head.distanceTo(before).toFixed(2)} m at ${t.toFixed(1)} s`);
    first = false;
    before.copy(head);
  }
});

test("the head is stiff", () => {
  const spine = new Spine(way);
  spine.update(way.street + 300, 12, EYE, 0);
  const snout = at(spine, 0);
  const stiff = Math.floor(HEAD_LENGTH / SPINE_STEP);
  const along = at(spine, stiff).sub(snout).normalize();
  for (let i = 1; i < stiff; i++) assert.ok(at(spine, i).sub(snout).normalize().dot(along) > 0.99999);
});

test("it passes the house once, close and in front of it", () => {
  const spine = new Spine(way);
  let nearest = Infinity;
  let visits = 0;
  let inside = false;
  for (let s = way.street + 200, t = 0; s < way.length - 5; s += way.speedAt(s) * DT, t += DT) {
    spine.update(s, t, EYE, DT);
    const d = spine.head.distanceTo(EYE);
    nearest = Math.min(nearest, d);
    if (d < 40 && !inside) visits += 1;
    inside = d < 40;
    for (let i = 0; i < SPINE_POINTS; i++) assert.ok(spine.points[i].z > 7, "the body stays clear of the house");
  }
  assert.equal(visits, 1);
  assert.ok(nearest > 11 && nearest < 24, `nearest ${nearest.toFixed(1)} m`);
});

test("the shapes hold only real numbers", () => {
  for (const g of [solidGeometry(), lightGeometry()]) {
    for (const [name, attribute] of Object.entries(g.attributes))
      assert.ok(Array.from((attribute as { array: ArrayLike<number> }).array).every(Number.isFinite), name);
    const count = g.getAttribute("position").count;
    assert.ok(Array.from(g.index?.array ?? []).every((i) => i < count));
    // One draw call each, so their size is all they cost.
    assert.ok((g.index?.count ?? 0) / 3 < 32_000, `${(g.index?.count ?? 0) / 3} triangles`);
  }
});
