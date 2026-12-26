// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Object3D } from "three";
import { float } from "three/tsl";
import type { WorldObject } from "../objects/types.ts";
import { shareOf, type Body } from "../render/body.ts";
import { Hint } from "../render/hint.ts";
import { Glow } from "./glow.ts";

const FRAME = 1 / 60;

function thing(id: string, body: Body, at: [number, number, number] = [0, 1, 0]): WorldObject {
  return { id, name: id, part: "world", at, half: [0.1, 0.1, 0.1], body } as unknown as WorldObject;
}

const clock = thing("clock", { own: /^Clock$/ });
const ball = thing("ball", { own: /^Ball$/ });
const rail = thing("rail", { shared: /^Steel$/, box: { at: [1, 1, 1], half: [2, 0.1, 0.1] } });
const lantern = thing("lantern", { shared: /^Steel$/ }, [3, 0.7, 1]);

function start() {
  const hint = new Hint(float(1));
  const levels = { hint, focusAt: { value: new Object3D().position } } as unknown as ConstructorParameters<typeof Glow>[0];
  const glow = new Glow(levels);
  const run = (wanted: WorldObject | null, seconds: number, each: () => void = () => undefined) => {
    for (let t = 0; t < seconds; t += FRAME) {
      glow.update({ dt: FRAME }, wanted);
      each();
    }
  };
  const strengthOf = (it: WorldObject) => hint.lit.find(({ body }) => body === it.body)?.strength ?? 0;
  return { hint, levels, glow, run, strengthOf };
}

test("the hint comes softly, stands still, and goes softly until nothing of it is left", () => {
  const { hint, run, strengthOf } = start();
  let last = 0;
  run(clock, 1.5, () => {
    const now = strengthOf(clock);
    assert.ok(now >= last && now - last < 0.12, `a step from ${last} to ${now}`);
    last = now;
  });
  assert.ok(last > 0.99);
  const before = strengthOf(clock);
  run(clock, 5);
  assert.ok(Math.abs(strengthOf(clock) - before) < 0.01, "it does not breathe");
  run(null, 1.5, () => {
    const now = strengthOf(clock);
    assert.ok(now <= last && last - now < 0.14, `a step from ${last} to ${now}`);
    last = now;
  });
  assert.equal(hint.lit.length, 0);
});

test("one thing fades out while the next one fades in", () => {
  const { run, strengthOf } = start();
  run(clock, 1.5);
  run(ball, 0.1);
  assert.ok(strengthOf(clock) > 0.3 && strengthOf(clock) < 0.7);
  assert.ok(strengthOf(ball) > 0.3 && strengthOf(ball) < 0.7);
  run(ball, 1.5);
  assert.equal(strengthOf(clock), 0);
  assert.ok(strengthOf(ball) > 0.99);
});

test("a thing that is meant again on its way out comes back from where it is", () => {
  const { hint, run, strengthOf } = start();
  run(clock, 1.5);
  run(null, 0.1);
  const left = strengthOf(clock);
  run(clock, FRAME);
  assert.ok(strengthOf(clock) > left);
  assert.equal(hint.lit.length, 1);
});

test("the box of shared meshes moves only when nothing in it shows", () => {
  const { hint, run, strengthOf } = start();
  run(rail, 1.5);
  assert.deepEqual([hint.at.value.toArray(), hint.half.value.toArray()], [[1, 1, 1], [2, 0.1, 0.1]]);
  run(lantern, 0.2);
  assert.equal(hint.at.value.x, 1);
  assert.equal(strengthOf(lantern), 0);
  run(lantern, 2);
  assert.deepEqual([hint.at.value.toArray(), hint.half.value.toArray()], [[3, 0.7, 1], [0.1, 0.1, 0.1]]);
  assert.equal(strengthOf(rail), 0);
  assert.ok(strengthOf(lantern) > 0.99);
});

test("the place of a thing that rolls away is followed, and the end leaves no light", () => {
  const { hint, levels, glow, run } = start();
  const rolling = { ...ball, at: [0, 0.1, 0] as [number, number, number] };
  run(rolling, 0.5);
  rolling.at[0] = 2;
  run(rolling, FRAME);
  assert.equal(levels.focusAt.value.x, 2);
  glow.dispose();
  assert.equal(hint.lit.length, 0);
});

test("a mesh has the hint by its own name or by the node over it, and other meshes have none", () => {
  const over = new Object3D();
  over.name = "Clock";
  const hand = new Object3D();
  over.add(hand);
  const steel = new Object3D();
  steel.name = "Steel";
  const out = { x: 9, y: 9 };
  const lit = [
    { body: clock.body, strength: 0.4 },
    { body: { ...rail.body, gain: 1.5 }, strength: 0.5 },
  ];
  shareOf(lit, hand, out);
  assert.deepEqual(out, { x: 0.4, y: 0 });
  shareOf(lit, steel, out);
  assert.deepEqual(out, { x: 0, y: 0.75 });
  shareOf(lit, new Object3D(), out);
  assert.deepEqual(out, { x: 0, y: 0 });
});
