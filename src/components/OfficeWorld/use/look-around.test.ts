import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import { LookAround } from "./look-around.ts";

const DT = 1 / 60;
const toward = (yaw: number): Vector3 => new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));

/** Turns the view to `yaw` in a quarter of a second and rests there. Returns what was taken, and after how long. */
function look(around: LookAround<string>, from: number, to: number, rest: number, find: () => string | null) {
  const steps = 15;
  for (let i = 1; i <= steps; i++) {
    const taken = around.update(DT, toward(from + ((to - from) * i) / steps), true, find);
    if (taken) return { taken, after: 0 };
  }
  for (let t = 0; t < rest; t += DT) {
    const taken = around.update(DT, toward(to), true, find);
    if (taken) return { taken, after: t };
  }
  return { taken: null, after: rest };
}

function begin(): LookAround<string> {
  const around = new LookAround<string>();
  around.update(DT, toward(0), false, () => null);
  return around;
}

test("a look that rests on another thing takes it, and not before it has rested", () => {
  const around = begin();
  const { taken, after } = look(around, 0, 0.3, 2, () => "b");
  assert.equal(taken, "b");
  assert.ok(after > 0.4 && after < 0.7, `${after}`);
});

test("a look that sweeps over other things takes none of them", () => {
  const around = begin();
  let n = 0;
  for (let i = 0; i < 120; i++) assert.equal(around.update(DT, toward(i * 0.01), true, () => `book ${Math.floor(n++ / 4)}`), null);
  assert.equal(around.on, true);
});

test("a hand that only trembles does not start a look around", () => {
  const around = begin();
  for (let i = 0; i < 240; i++) assert.equal(around.update(DT, toward((i % 2) * 0.02), true, () => "b"), null);
  assert.equal(around.on, false);
  assert.equal(around.other, null);
});

test("a look that rests on nothing ends, and the next turn starts a new one", () => {
  const around = begin();
  look(around, 0, 0.3, 1, () => null);
  assert.equal(around.on, true);
  look(around, 0.3, 0.3, 1, () => null);
  assert.equal(around.on, false);
  look(around, 0.3, 0.32, 1, () => "b");
  assert.equal(around.on, false);
  assert.equal(look(around, 0.32, 0.5, 1, () => "b").taken, "b");
});

test("the autopilot and a closed panel end it", () => {
  const around = begin();
  look(around, 0, 0.3, 0.1, () => "b");
  assert.equal(around.other, "b");
  around.update(DT, toward(0.3), false, () => "b");
  assert.equal(around.on, false);
  assert.equal(around.other, null);
});
