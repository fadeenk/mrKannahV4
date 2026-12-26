// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { BPM } from "./groove-score.ts";
import { keepStep } from "./tune.ts";

const FRAME = 1 / 60;
const BEAT = 60 / BPM;

/** How far two beats are apart on the round of four that the lamps show. */
const apart = (a: number, b: number): number => {
  const d = (((a - b) % 4) + 4) % 4;
  return Math.min(d, 4 - d);
};

test("the lamps keep the tempo by themselves while nothing sounds", () => {
  let beat = 0;
  for (let t = 0; t < 60; t += FRAME) beat = keepStep(beat, null, FRAME);
  assert.ok(Math.abs(beat - 60 / BEAT) < 0.05, `${beat}`);
});

test("after a pause the lamps are in step at once, wherever the music goes on", () => {
  for (let k = 0; k < 40; k++) {
    const heard = 7 + k * 0.173;
    const beat = keepStep(3.1, heard, FRAME);
    assert.ok(apart(beat, heard) <= 0.12 + 1e-9, `${beat} beside ${heard}`);
  }
});

test("lamps that are whole rounds away from the music show the same, so they stay as they are", () => {
  const step = FRAME / BEAT;
  assert.ok(Math.abs(keepStep(8, 4 + step, FRAME) - (8 + step)) < 1e-9);
  assert.ok(Math.abs(keepStep(0, 40 + step, FRAME) - step) < 1e-9);
});

test("a small error melts away without a jump", () => {
  let music = 100.1;
  let beat = 100;
  for (let t = 0; t < 1.5; t += FRAME) {
    music += FRAME / BEAT;
    const next = keepStep(beat, music, FRAME);
    const step = next - beat;
    assert.ok(step > 0 && step < (FRAME / BEAT) * 1.7, `a step of ${step} beats`);
    beat = next;
  }
  assert.ok(apart(beat, music) < 0.002, `${apart(beat, music)}`);
});

test("slow frames, which the world counts too short, do not leave the lamps behind", () => {
  let music = 0;
  let beat = 0;
  for (let i = 0; i < 100; i++) {
    music += 0.2 / BEAT;
    beat = keepStep(beat, music, 0.05);
    assert.ok(apart(beat, music) <= 0.13, `${apart(beat, music)} beats behind`);
  }
});
