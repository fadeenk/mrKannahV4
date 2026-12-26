// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { createStick, pushStick, STICK_REACH, turnStick, underLeftThumb } from "./stick.ts";

test("a resting thumb does not fly", () => {
  assert.deepEqual(pushStick(0, 0), { forward: 0, right: 0 });
  assert.deepEqual(pushStick(5, -4), { forward: 0, right: 0 });
});

test("the edge of the stick is full speed, and nothing is faster", () => {
  for (const far of [1, 1.5, 4]) {
    const { forward, right } = pushStick(STICK_REACH * far * 0.6, -STICK_REACH * far * 0.8);
    assert.ok(Math.abs(Math.hypot(forward, right) - 1) < 1e-9);
    assert.ok(Math.abs(forward - 0.8) < 1e-9 && Math.abs(right - 0.6) < 1e-9);
  }
});

test("half the way asks for less than half the speed", () => {
  const { forward } = pushStick(0, -STICK_REACH / 2);
  assert.ok(forward > 0.15 && forward < 0.45, `${forward}`);
});

test("a finger looks to where it goes", () => {
  const stick = createStick();
  turnStick(stick, 100, -50);
  // Yaw falls to the right, pitch rises upward.
  assert.ok(stick.yaw < -0.4 && stick.pitch > 0.2);
});

test("only the left side below the top buttons flies", () => {
  assert.ok(underLeftThumb(80, 600, 390, 844));
  assert.ok(!underLeftThumb(80, 300, 390, 844));
  assert.ok(!underLeftThumb(300, 600, 390, 844));
  assert.ok(underLeftThumb(120, 180, 844, 390));
  assert.ok(!underLeftThumb(120, 60, 844, 390));
});
