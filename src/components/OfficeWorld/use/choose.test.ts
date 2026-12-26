// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { BoxGeometry, Ray, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Collider } from "../sim/collider.ts";
import { distanceTo, sees, type Cast, type Target } from "./boxes.ts";
import { Choice, pointedAt } from "./choose.ts";

const FRAME = 1 / 60;
const ahead = new Vector3(0, 0, -1);
const nothing: Cast = (_origin, _direction, far) => far;

const lamp: Target = { id: "lamp", at: [-0.2, 1, -0.3], half: [0.05, 0.05, 0.05] };
const book: Target = { id: "book", at: [0.2, 1, -0.3], half: [0.05, 0.05, 0.05] };

/** The solid boxes of some objects, and more boxes as [size, middle]. */
function solid(targets: readonly Target[], more: readonly [number[], number[]][] = []): Cast {
  const boxes = [...targets.map(({ at, half }) => [half.map((h) => h * 2), [...at]]), ...more];
  const parts = boxes.map(([size, at]) =>
    new BoxGeometry(size[0], size[1], size[2]).translate(at[0], at[1], at[2]),
  );
  const collider = new Collider(mergeGeometries(parts));
  return (origin, direction, far) => collider.cast(origin, direction, far);
}

/** Lets the drone stay for a while and lists the objects that were chosen on the way. */
function stay(choice: Choice<Target>, seconds: number, from: (t: number) => Vector3, view: (t: number) => Vector3): string[] {
  const chosen: string[] = [];
  for (let t = 0; t < seconds; t += FRAME) {
    const id = choice.update(FRAME, from(t), view(t))?.id ?? "none";
    if (chosen[chosen.length - 1] !== id) chosen.push(id);
  }
  return chosen;
}

const looking = (yaw: number): Vector3 => new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));

test("of two objects at the same distance, the one the drone looks at is meant", () => {
  const from = new Vector3(0, 1, 0);
  for (const [yaw, id] of [[0.6, "lamp"], [-0.6, "book"]] as const) {
    const choice = new Choice([lamp, book], () => true);
    assert.deepEqual(stay(choice, 0.2, () => from, () => looking(yaw)), [id]);
  }
});

test("distance is measured to the box, and its own reach counts", () => {
  const shelf: Target = { id: "shelf", at: [0, 1, -1.5], half: [1, 0.5, 0.1], reach: 0.7 };
  assert.ok(Math.abs(distanceTo(shelf, new Vector3(0.9, 1.2, -0.8)) - 0.6) < 1e-6);
  const choice = new Choice([shelf], () => true);
  const aside = looking(0.9);
  assert.equal(choice.update(FRAME, new Vector3(-0.9, 1.2, -0.8), aside)?.id, "shelf");
  assert.equal(new Choice([shelf], () => true).update(FRAME, new Vector3(-0.9, 1.2, -0.6), aside), null);
});

test("a drone that wavers between two objects does not make the choice flicker", () => {
  const choice = new Choice([lamp, book], () => true);
  const waver = (t: number): Vector3 => looking(0.12 * Math.sin(t * 9));
  const from = (t: number): Vector3 => new Vector3(0.02 * Math.sin(t * 13), 1, 0);
  assert.equal(stay(choice, 4, from, waver).length, 1);
  // A clear turn to the other one still changes it.
  const [other, id] = choice.current === lamp ? [-0.7, "book"] : [0.7, "lamp"];
  assert.deepEqual(stay(choice, 1, () => new Vector3(0, 1, 0), () => looking(other)), [id]);
});

test("a new choice stands for a moment, also when the drone turns on at once", () => {
  const choice = new Choice([lamp, book], () => true);
  const from = new Vector3(0, 1, 0);
  assert.deepEqual(stay(choice, 0.1, () => from, () => looking(0.7)), ["lamp"]);
  assert.deepEqual(stay(choice, 0.15, () => from, () => looking(-0.7)), ["lamp"]);
  assert.deepEqual(stay(choice, 0.5, () => from, () => looking(-0.7)), ["lamp", "book"]);
});

test("a drone that hovers at the edge of the reach keeps the object, and leaves it a little further out", () => {
  const choice = new Choice([book], () => true);
  const edge = (t: number): Vector3 => new Vector3(0.2, 1, 0.56 + 0.03 * Math.sin(t * 11) - 0.005);
  assert.deepEqual(stay(choice, 3, edge, () => ahead), ["book"]);
  assert.equal(choice.update(FRAME, new Vector3(0.2, 1, 0.8), ahead), null);
});

test("looking straight at an object reaches further than passing it", () => {
  const from = new Vector3(0.2, 1, 0.4);
  assert.equal(new Choice([book], () => true).update(FRAME, from, ahead)?.id, "book");
  assert.equal(new Choice([book], () => true).update(FRAME, from, looking(0.9)), null);
  // Something close by that the drone does not look at gives way to it.
  const below: Target = { id: "below", at: [0.2, 0.55, 0.4], half: [0.05, 0.05, 0.05] };
  assert.equal(new Choice([below, book], () => true).update(FRAME, from, ahead)?.id, "book");
});

test("what was just used stays chosen until the drone moves or turns away", () => {
  const from = new Vector3(0, 1, 0);
  for (const [to, view, id] of [
    [new Vector3(0.05, 1, 0.05), looking(0.6), "book"],
    [new Vector3(-0.2, 1, 0), looking(0.6), "lamp"],
    [from, looking(1), "lamp"],
  ] as const) {
    const choice = new Choice([lamp, book], () => true);
    choice.pin(book, from, looking(0.6));
    assert.equal(stay(choice, 1, () => to, () => view).at(-1), id);
  }
});

test("an object behind the drone or behind something solid is not meant", () => {
  const from = new Vector3(0.2, 1, 0);
  assert.equal(new Choice([book], () => true).update(FRAME, from, looking(Math.PI)), null);

  const open = solid([book]);
  assert.equal(sees(book, from, open), true);
  const walled = solid([book], [[[2, 2, 0.02], [0, 1, -0.15]]]);
  assert.equal(sees(book, from, walled), false);
  assert.equal(new Choice([book], (o, p) => sees(o, p, walled)).update(FRAME, from, ahead), null);
});

test("a thing that is solid but does not show yet is not meant, though the view rests on it", () => {
  let shows = false;
  const from = new Vector3(0.2, 1, 0.2);
  const choice = new Choice([book, lamp], () => shows, solid([book, lamp]), () => shows);
  const rest = (seconds: number): (string | undefined)[] => {
    const ids: (string | undefined)[] = [];
    for (let t = 0; t < seconds; t += FRAME) ids.push(choice.update(FRAME, from, ahead, new Ray(from, ahead))?.id);
    return ids;
  };
  assert.deepEqual([...new Set(rest(1))], [undefined]);
  assert.equal(choice.points, false, "nor does the mark of a shelf show");
  shows = true;
  assert.equal(rest(0.5).at(-1), "book");
});

test("something that passes in front for a moment does not take the object away", () => {
  let free = true;
  const choice = new Choice([book], () => free);
  const from = new Vector3(0.2, 1, 0);
  assert.deepEqual(stay(choice, 0.5, () => from, () => ahead), ["book"]);
  free = false;
  assert.deepEqual(stay(choice, 0.15, () => from, () => ahead), ["book"]);
  assert.deepEqual(stay(choice, 0.5, () => from, () => ahead), ["book", "none"]);
});

test("a click takes the object under it, up to its reach, when nothing stands in between", () => {
  const eye = new Vector3(0.2, 1, 1.5);
  const at = (target: readonly number[]): Ray => new Ray(eye, new Vector3(...target).sub(eye).normalize());
  const cast = solid([lamp, book]);
  assert.equal(pointedAt([lamp, book], at(book.at), { cast: cast, far: 3, slack: 0.014 })?.id, "book");
  assert.equal(pointedAt([lamp, book], at(lamp.at), { cast: cast, far: 3, slack: 0.014 })?.id, "lamp");
  assert.equal(pointedAt([lamp, book], at([0, 1.6, -0.3]), { cast: cast, far: 3, slack: 0.014 }), null);
  assert.equal(pointedAt([lamp, book], at(book.at), { cast: cast, far: 1.5, slack: 0.014 }), null, "too far away");
  const walled = solid([lamp, book], [[[4, 4, 0.02], [0, 1, 0.5]]]);
  assert.equal(pointedAt([lamp, book], at(book.at), { cast: walled, far: 3, slack: 0.014 }), null, "through a wall");
  // A finger just beside a small thing still means it.
  assert.equal(pointedAt([lamp, book], at([0.265, 1, -0.3]), { cast: nothing, far: 3, slack: 0.014 })?.id, "book");
});

test("a click on a small thing in front of a large one takes the small one", () => {
  const wall: Target = { id: "wall", at: [0, 1, -0.5], half: [1, 1, 0.06] };
  const eye = new Vector3(0.2, 1, 1);
  const cast = solid([wall, book]);
  const ray = new Ray(eye, new Vector3(...book.at).sub(eye).normalize());
  assert.equal(pointedAt([wall, book], ray, { cast: cast, far: 3, slack: 0.014 })?.id, "book");
  assert.equal(pointedAt([wall, book], new Ray(eye, new Vector3(0.3, 0.3, -1).normalize()), { cast: cast, far: 3, slack: 0.014 })?.id, "wall");
  assert.equal(pointedAt([lamp], new Ray(eye, ahead), { cast: nothing, far: 3, slack: 0.014 }), null);
});
