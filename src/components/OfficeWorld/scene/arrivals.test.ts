// Run with: npm run test:office
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { Vector3 } from "three";
import { SPAWN } from "../../../data/office-world.ts";
import { PLACES } from "../objects/places.ts";
import { Signals, type Awaited } from "../sim/signals.ts";
import { Arrivals } from "./arrivals.ts";

const at = (id: string): { position: Vector3; yaw: number; pitch: number } => {
  const { view } = PLACES.find((p) => p.id === id) as (typeof PLACES)[number];
  return { position: new Vector3(...view.at), yaw: view.yaw, pitch: view.pitch };
};
const start = { position: new Vector3(...SPAWN.position), yaw: SPAWN.yaw, pitch: 0 };

let signals: Signals;
let arrivals: Arrivals;
let said: (Awaited | null)[];

beforeEach(() => {
  signals = new Signals();
  arrivals = new Arrivals(PLACES, signals);
  said = [];
  signals.on("awaits", (awaited) => said.push(awaited));
});

test("the word comes with the press of the button, before the drone has left", () => {
  arrivals.update(start);
  assert.deepEqual(said, [], "nobody waits at the desk");
  signals.emit("askPlace", "onair");
  arrivals.update(start);
  assert.deepEqual(said, [{ place: "onair", lost: false }]);
  assert.equal(arrivals.wanted, "back");
});

test("it stays through the flight and at the place, and goes when the part shows", () => {
  signals.emit("askPlace", "balcony");
  signals.emit("flying", "balcony");
  arrivals.update(start);
  arrivals.update(at("balcony"));
  signals.emit("flying", null);
  arrivals.update(at("balcony"));
  assert.deepEqual(said, [{ place: "balcony", lost: false }]);
  arrivals.shows("balcony");
  arrivals.update(at("balcony"));
  assert.deepEqual(said, [{ place: "balcony", lost: false }, null]);
  assert.equal(arrivals.wanted, null);
});

test("a visitor who flies by hand gets the word too", () => {
  for (const id of ["onair", "books", "balcony"]) {
    arrivals.update(at(id));
    assert.equal(said.pop()?.place, id);
    arrivals.update(start);
    assert.equal(said.pop(), null, `it goes when the visitor leaves ${id}`);
  }
  arrivals.update({ ...start, yaw: -1.5 });
  assert.equal(said.pop()?.place, "onair", "the empty wall is in the picture from the rug");
});

test("whoever flies elsewhere waits no longer", () => {
  signals.emit("askPlace", "balcony");
  signals.emit("flying", "balcony");
  arrivals.update(start);
  signals.emit("askPlace", "contact");
  signals.emit("flying", "contact");
  arrivals.update(start);
  assert.deepEqual(said, [{ place: "balcony", lost: false }, null]);

  signals.emit("askPlace", "balcony");
  signals.emit("flying", "balcony");
  arrivals.update(start);
  // The keys took the drone.
  signals.emit("flying", null);
  arrivals.update(start);
  assert.equal(said.at(-1), null);
});

test("a part that does not load says so, and nothing waits for it", () => {
  arrivals.fails("back");
  arrivals.update(start);
  assert.deepEqual(said, []);
  arrivals.update(at("onair"));
  assert.deepEqual(said, [{ place: "onair", lost: true }]);
  assert.equal(arrivals.wanted, null);
});

test("the word does not flicker between two empty places that are both in the picture", () => {
  const between = { position: new Vector3(2.9, 1.45, -1.2), yaw: -0.85, pitch: 0 };
  for (let i = 0; i < 40; i++) arrivals.update({ ...between, yaw: -0.85 + Math.sin(i) * 0.05 });
  assert.equal(said.length, 1);
});
