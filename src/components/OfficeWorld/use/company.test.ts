// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { BoxGeometry, Ray, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SHELF_BOOKS } from "../../../data/bookshelf.ts";
import { Collider } from "../sim/collider.ts";
import type { Cast, Target } from "./boxes.ts";
import { Choice, pointedAt } from "./choose.ts";
import { companiesOf, inReadingOrder, neighbour } from "./company.ts";

const FRAME = 1 / 60;
const ahead = new Vector3(0, 0, -1);

const books: readonly Target[] = SHELF_BOOKS.map(({ id, at, half }) => ({ id, at, half, reach: 0.42 }));
const robot: Target = { id: "robot", at: [3.755, 0.987, -2.747], half: [0.076, 0.096, 0.038] };
const badge: Target = { id: "badge", at: [0.034, 1.01, -2.46], half: [0.007, 0.081, 0.044], reach: 0.75 };
const shelf = [robot, ...books];
const all = [badge, ...shelf];
const book = (id: string): Target => books.find((b) => b.id === id) as Target;

const boxes = shelf.map(({ at, half }) =>
  new BoxGeometry(half[0] * 2, half[1] * 2, half[2] * 2).translate(at[0], at[1], at[2]),
);
const back = new BoxGeometry(2, 2.4, 0.02).translate(3.3, 1.2, -2.915);
const solid = new Collider(mergeGeometries([...boxes, back]));
const cast: Cast = (origin, direction, far) => solid.cast(origin, direction, far);

/** The arrival view of the shelf, and a hover close to it. */
const PLACES = [new Vector3(3.29, 1.4, -1.55), new Vector3(3.1, 1.35, -2.1)];
/** The camera hangs behind and over the drone (scene/follow-camera.ts). */
const eyeOf = (drone: Vector3): Vector3 => new Vector3(drone.x, drone.y + 0.15, drone.z + 0.36);
const toFace = (eye: Vector3, { at, half }: Target, x = 0): Ray =>
  new Ray(eye, new Vector3(at[0] + x, at[1], at[2] + half[2]).sub(eye).normalize());

/** Lets the view rest on something, and tells what is chosen then. */
function rest(choice: Choice<Target>, drone: Vector3, aim: Ray, seconds = 0.2): string | undefined {
  for (let t = 0; t < seconds; t += FRAME) choice.update(FRAME, drone, aim.direction, aim);
  return choice.current?.id;
}

test("the things of a shelf stand together, and a thing on its own has no company", () => {
  const companies = companiesOf(all);
  assert.equal(companies.get(robot)?.length, 13);
  assert.equal(companies.get(books[0]), companies.get(books[11]));
  assert.equal(companies.get(badge), undefined);
});

test("the order is that of the shelf, from every side that shows it", () => {
  const order = [
    ...["zero-to-one", "elegant-puzzle", "your-money-or-your-life"],
    ...["atomic-habits", "how-to-win-friends", "myth-of-the-goddess", "world-mythology", "ready-player-one"],
    ...["steins-gate-1", "log-horizon-1", "parasyte-1", "gurren-lagann-artworks", "robot"],
  ];
  for (const yaw of [0, 0.6, -0.6]) {
    const view = new Vector3(-Math.sin(yaw), -0.1, -Math.cos(yaw));
    assert.deepEqual(inReadingOrder(shelf, view).map((b) => b.id), order);
  }
  // On the desk wall, left is toward the window (+z).
  const cards: Target[] = [-0.6, -0.72, -0.83].map((z, i) => ({ id: `${i}`, at: [0.28, 0.8, z], half: [0.01, 0.07, 0.05] }));
  assert.deepEqual(inReadingOrder(cards, new Vector3(-1, 0, 0.2)).map((c) => c.id), ["0", "1", "2"]);
  assert.deepEqual(inReadingOrder(cards, new Vector3(1, 0, 0.2)).map((c) => c.id), ["2", "1", "0"]);
});

test("steps go through every book and around", () => {
  const order = inReadingOrder(shelf, ahead);
  let at = order[4];
  const seen = new Set<string>();
  for (let i = 0; i < order.length; i++) seen.add((at = neighbour(order, at, 1)).id);
  assert.equal(seen.size, 13);
  assert.equal(at, order[4]);
  assert.equal(neighbour(order, order[0], -1), robot);
});

test("each of the twelve books is chosen when the middle of the view rests on it, from far and from near", () => {
  for (const drone of PLACES) {
    const choice = new Choice(all, () => true, cast);
    // Forth and back, so that each neighbour has to give way to the other.
    for (const it of [...books, ...[...books].reverse()])
      assert.equal(rest(choice, drone, toFace(eyeOf(drone), it)), it.id, `from ${drone.z}`);
  }
});

test("the width of the thinnest spine decides, and the edge between two neighbours does not flicker", () => {
  const [left, right] = [book("elegant-puzzle"), book("your-money-or-your-life")];
  const edge = left.at[0] + left.half[0] - right.at[0];
  for (const drone of PLACES) {
    const eye = eyeOf(drone);
    const choice = new Choice(all, () => true, cast);
    // A quarter of its width inside its own edges.
    const inside = right.half[0] * 0.5;
    assert.equal(rest(choice, drone, toFace(eye, right, -inside)), right.id);
    assert.equal(rest(choice, drone, toFace(eye, right, edge - inside)), left.id);
    assert.equal(rest(choice, drone, toFace(eye, right, -inside)), right.id);

    let changes = 0;
    let last = choice.current;
    for (let t = 0; t < 6; t += FRAME) {
      // Slower than the pause that a choice waits for, so that only the edge itself holds it.
      const aim = toFace(eye, right, edge + 0.002 * Math.sin(t * 4));
      const now = choice.update(FRAME, drone, aim.direction, aim);
      if (now !== last) changes += 1;
      last = now;
    }
    assert.equal(changes, 0, `from ${drone.z}`);
  }
});

test("a sweep over the row does not call out every book on the way", () => {
  const [drone] = PLACES;
  const eye = eyeOf(drone);
  const choice = new Choice(all, () => true, cast);
  rest(choice, drone, toFace(eye, book("atomic-habits")));
  const seen = new Set<string>();
  for (let x = 2.9; x < 3.3; x += 1.5 * FRAME) {
    const aim = new Ray(eye, new Vector3(x, 1.36, -2.67).sub(eye).normalize());
    const now = choice.update(FRAME, drone, aim.direction, aim);
    if (now) seen.add(now.id);
  }
  assert.ok(!seen.has("how-to-win-friends") && !seen.has("myth-of-the-goddess"), [...seen].join());
});

test("a book that was just put back gives way as soon as the visitor looks at its neighbour", () => {
  const [a, b] = [book("myth-of-the-goddess"), book("world-mythology")];
  const drone = new Vector3(a.at[0], 1.32, -2.08);
  const eye = eyeOf(drone);
  const choice = new Choice(all, () => true, cast);
  choice.pin(a, drone, toFace(eye, a).direction);
  assert.equal(rest(choice, drone, toFace(eye, a), 1), a.id);
  assert.equal(rest(choice, drone, toFace(eye, b)), b.id);
});

test("what was chosen for the visitor stays until the view moves, whatever is in its middle", () => {
  const [drone] = PLACES;
  const aim = toFace(eyeOf(drone), book("ready-player-one"));
  const choice = new Choice(all, () => true, cast);
  choice.pin(robot, drone, aim.direction);
  assert.equal(rest(choice, drone, aim, 2), "robot");
  assert.equal(choice.points, false, "no mark that says something else");
  const nudged = new Ray(aim.origin, aim.direction.clone().applyAxisAngle(new Vector3(0, 1, 0), 0.008));
  assert.equal(rest(choice, drone, nudged), "ready-player-one");
  assert.equal(choice.points, true);
});

test("a view that rests between the books means the nearest one, and one that leaves the shelf means none", () => {
  const [drone] = PLACES;
  const eye = eyeOf(drone);
  const choice = new Choice(all, () => true, cast);
  const at = (x: number, y: number): Ray => new Ray(eye, new Vector3(x, y, -2.67).sub(eye).normalize());
  assert.equal(rest(choice, drone, at(3.1, 1.36)), "world-mythology");
  assert.equal(rest(choice, drone, at(3.19, 1.36)), "ready-player-one");
  assert.equal(rest(choice, drone, at(4.3, 2.4), 1), undefined);
  assert.equal(choice.points, false);
});

test("a pointer takes the book under it, and a finger the nearest one", () => {
  for (const drone of PLACES) {
    const eye = eyeOf(drone);
    const far = { cast, far: 3.4 };
    for (const it of books) assert.equal(pointedAt(shelf, toFace(eye, it), { ...far, slack: 0.045 })?.id, it.id);
    // Beside the thin spine at the end of the row: a finger still means it, a mouse means nothing.
    const end = book("your-money-or-your-life");
    const beside = toFace(eye, end, end.half[0] + 0.03 * eye.distanceTo(new Vector3(...end.at)));
    assert.equal(pointedAt(shelf, beside, { ...far, slack: 0.045 })?.id, end.id);
    assert.equal(pointedAt(shelf, beside, { ...far, slack: 0.014 }), null);
  }
});

test("a small thing that touches the box of a large one can be pointed at", () => {
  // The die lies in the front corner of a game's box (objects/play).
  const game: Target = { id: "game", at: [1.842, 0.217, -0.281], half: [0.094, 0.11, 0.088] };
  const die: Target = { id: "die", at: [1.85, 0.119, -0.35], half: [0.022, 0.013, 0.022] };
  const things = [game, die].map(({ at, half }) => new BoxGeometry(...half.map((h) => h * 2)).translate(...at));
  // The game itself is smaller than its box, so the die lies free before it.
  things[0] = new BoxGeometry(0.18, 0.21, 0.12).translate(1.842, 0.217, -0.255);
  const both = new Collider(mergeGeometries(things));
  const touch: Cast = (origin, direction, far) => both.cast(origin, direction, far);
  const eye = new Vector3(1.72, 0.9, -1.3);
  const aim = (y: number, z: number): Ray => new Ray(eye, new Vector3(1.85, y, z).sub(eye).normalize());
  assert.equal(pointedAt([game, die], aim(0.13, -0.352), { cast: touch, far: 3, slack: 0 })?.id, "die");
  assert.equal(pointedAt([game, die], aim(0.25, -0.315), { cast: touch, far: 3, slack: 0 })?.id, "game");
});
