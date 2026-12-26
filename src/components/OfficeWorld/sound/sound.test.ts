// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import { SPAWN, WINDOW_GAP } from "../../../data/office-world.ts";
import { outdoors } from "../sim/airspace.ts";
import { BARS, BPM, LOOP_SECONDS, writeScore } from "./groove-score.ts";
import { enclosed, openAir, toGap } from "./surroundings.ts";

const spawn = new Vector3(...SPAWN.position);

test("the hum swells under the desk and is free in the room and outside", () => {
  assert.equal(enclosed(spawn), 0);
  assert.ok(enclosed(new Vector3(0.4, 0.35, -1.5)) > 0.9, "deep under the desk");
  assert.ok(enclosed(new Vector3(0.4, 0.95, -1.5)) < 0.3, "over the desk");
  assert.equal(enclosed(new Vector3(1.5, 0.2, 1)), 0, "low over the balcony");
});

test("the way out through the window opens the sound evenly", () => {
  assert.equal(openAir(spawn), 0);
  assert.equal(openAir(new Vector3(1.5, 1.2, 0.6)), 1);
  let last = 0;
  for (let z = -0.5; z < 0.6; z += 0.01) {
    const p = new Vector3(1.5, 1.2, z);
    const now = openAir(p);
    assert.ok(now >= last && now - last < 0.05, `a step at z = ${z}`);
    if (Math.abs(now - 0.5) > 0.03) assert.equal(now > 0.5, outdoors(p), `disagrees with outdoors() at z = ${z}`);
    last = now;
  }
  assert.equal(toGap(new Vector3(1.5, 1, WINDOW_GAP.min[2])), 0);
  assert.ok(toGap(spawn) > 1.4);
});

test("the tune of the deck fits its loop and no voice cuts into its next note", () => {
  let s = 1;
  const score = writeScore(() => (s = (s * 16807) % 2147483647) / 2147483647);
  assert.equal(LOOP_SECONDS, (BARS * 4 * 60) / BPM);
  const lines = [score.chords, score.bass, score.lead, ...Object.values(score.drums)];
  for (const line of lines) {
    assert.ok(line.length > 0);
    line.forEach(({ at }, i) => {
      assert.ok(at >= 0 && at < LOOP_SECONDS, `${at} s is outside the loop`);
      if (i > 0 && line !== score.drums.clap) assert.ok(at > line[i - 1].at, "a voice plays its notes in order");
    });
  }
  // Two sets of voices take turns at the chords.
  score.chords.forEach(({ at }, i) => {
    const before = score.chords[i - 2];
    if (before) assert.ok(before.at + before.seconds < at, `chord ${i} cuts off chord ${i - 2}`);
  });
});
