// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Quaternion, Vector3 } from "three";
import { DIE_HALF, levelled, poseAt, throwDie, type DiePose, type DieTable } from "./die-physics.ts";

const FLOOR = 0.105;

/** The left bay of the shelf: the Tsuro box behind the die, the pile of room tiles beside it. */
const TABLE: DieTable = {
  floor: FLOOR,
  blocks: [
    {
      centre: new Vector3(1.84, 0.215, -0.28),
      half: new Vector3(0.11, 0.025, 0.11),
      turn: new Quaternion(-0.664, -0.242, -0.242, 0.664).normalize(),
    },
    { centre: new Vector3(1.954, 0.109, -0.318), half: new Vector3(0.054, 0.006, 0.054), turn: new Quaternion() },
  ],
  keep: { minX: 1.76, maxX: 1.95, minZ: -0.384, maxZ: -0.05 },
  home: { x: 1.85, z: -0.35 },
};

/** The same numbers on every run. */
function dice(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function faceUp(rotation: Quaternion): number {
  const faces = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)].flatMap((a) => [a, a.clone().negate()]);
  const heights = faces.map((f) => f.applyQuaternion(rotation).y);
  return heights.indexOf(Math.max(...heights));
}

test("every throw stays on the shelf, turns over and ends flat", () => {
  const random = dice(7);
  const pose: DiePose = { position: new Vector3(1.85, FLOOR + DIE_HALF, -0.35), rotation: new Quaternion() };
  const at: DiePose = { position: new Vector3(), rotation: new Quaternion() };
  const count = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 300; i++) {
    const thrown = throwDie(pose, TABLE, random);
    assert.ok(thrown, "it always finds a way here");
    assert.ok(thrown.seconds > 0.3 && thrown.seconds < 2.2, `took ${thrown.seconds} s`);
    let top = 0;
    let travelled = 0;
    const before = pose.rotation.clone();
    for (let t = 0; t <= thrown.seconds; t += 1 / 60) {
      poseAt(thrown, t, at);
      top = Math.max(top, at.position.y);
      travelled += before.angleTo(at.rotation);
      before.copy(at.rotation);
      assert.ok(at.position.y > FLOOR + DIE_HALF - 0.003, `sank to ${at.position.y}`);
      assert.ok(at.position.z > -0.385);
    }
    assert.ok(top > FLOOR + 0.07 && top < 0.4, `rose to ${top}`);
    assert.ok(travelled > Math.PI / 2, `turned ${travelled} rad`);
    poseAt(thrown, thrown.seconds, at);
    pose.position.copy(at.position);
    pose.rotation.copy(levelled(at.rotation));
    assert.ok(pose.rotation.angleTo(at.rotation) < 0.06, `jumps ${pose.rotation.angleTo(at.rotation)} rad at the end`);
    count[faceUp(pose.rotation)]++;
  }
  for (const n of count) assert.ok(n > 25 && n < 80, `faces came up ${count.join(", ")} times`);
});

test("a die with no room to land gets no throw, and nothing breaks", () => {
  const pose: DiePose = { position: new Vector3(1.85, FLOOR + DIE_HALF, -0.35), rotation: new Quaternion() };
  const nowhere = { ...TABLE, keep: { minX: 1.85, maxX: 1.85, minZ: -0.35, maxZ: -0.35 } };
  assert.equal(throwDie(pose, nowhere, dice(5)), null);
});

test("a throw is quick to compute", () => {
  const random = dice(3);
  const pose: DiePose = { position: new Vector3(1.85, FLOOR + DIE_HALF, -0.35), rotation: new Quaternion() };
  const times = Array.from({ length: 60 }, () => {
    const start = performance.now();
    throwDie(pose, TABLE, random);
    return performance.now() - start;
  }).sort((a, b) => a - b);
  assert.ok(times[30] < 40, `median ${times[30].toFixed(1)} ms`);
});
