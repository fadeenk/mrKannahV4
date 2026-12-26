// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import { LensCamera, tallIn } from "../render/lens.ts";
import { Blocks, boxBlock } from "../sim/blocks.ts";
import { createDrone, updateDrone } from "../sim/drone.ts";
import { FollowCamera } from "./follow-camera.ts";

const FRAME = 1 / 60;

/** Flies straight ahead without a wall. Says how wide the lens is, as a tangent, and how far behind the camera is, at the end. */
function fly(from: Vector3, seconds: number, boost: boolean, calm = false): { lens: number; behind: number; jump: number } {
  const drone = createDrone(from, Math.PI);
  const camera = new LensCamera(60, 16 / 9);
  const follow = new FollowCamera(camera);
  const last = new Vector3();
  let jump = 0;
  for (let t = 0; t < seconds; t += FRAME) {
    updateDrone(drone, { forward: 1, right: 0, up: 0, boost }, FRAME, []);
    // It hangs in place: only the camera counts here.
    drone.position.copy(from);
    follow.update(drone, FRAME, [], calm);
    if (t > 0) jump = Math.max(jump, last.distanceTo(camera.position));
    last.copy(camera.position);
  }
  return { lens: camera.lens.tall, behind: from.distanceTo(camera.position), jump };
}

const ROOM = new Vector3(0, 1.4, -2);
const CITY = new Vector3(0, 3, 40);

test("outdoors a boost leaves the lens alone, so the row keeps its size, and the camera steps back", () => {
  const { lens, behind, jump } = fly(CITY, 2, true);
  const usual = fly(CITY, 2, false);
  assert.ok(Math.abs(lens - usual.lens) < 1e-9);
  assert.ok(behind > usual.behind + 0.05 && behind < usual.behind + 0.09, `the camera steps back ${(behind - usual.behind).toFixed(3)} m`);
  assert.ok(jump < 0.01, `it steps back at once, ${jump.toFixed(3)} m in a picture`);
});

test("indoors a boost opens the lens, and calm keeps it still", () => {
  assert.ok(Math.abs(fly(ROOM, 2, true).lens - Math.tan((36 * Math.PI) / 180)) < 1e-3);
  for (const [from, usual] of [[ROOM, tallIn(16 / 9)], [CITY, tallIn(16 / 9, 1)]] as const) {
    assert.ok(Math.abs(fly(from, 2, false).lens - usual) < 1e-9);
    const calm = fly(from, 2, true, true);
    assert.ok(Math.abs(calm.lens - usual) < 1e-9);
    assert.ok(Math.abs(calm.behind - fly(from, 2, false, true).behind) < 1e-3);
  }
});

/** Flies out through the window, or back. Says how much the picture changes in one frame at the most, as a share. */
function through(from: number, to: number, calm: boolean): { step: number; seconds: number; lens: number; drone: [number, number] } {
  const drone = createDrone(new Vector3(1.6, 1.4, from), Math.PI);
  const camera = new LensCamera(60, 16 / 9);
  const follow = new FollowCamera(camera);
  const high = (): number => 1 / (camera.position.distanceTo(drone.position) * camera.lens.tall);
  let [step, seconds] = [0, 0];
  for (let t = 0; t < 2; t += FRAME) follow.update(drone, FRAME, [], calm);
  const size: [number, number] = [high(), high()];
  let last = camera.lens.tall;
  for (let t = 0; t < 6; t += FRAME) {
    drone.position.z = from + (to - from) * Math.min(1, t / 1.5);
    follow.update(drone, FRAME, [], calm);
    const change = Math.abs(camera.lens.tall / last - 1);
    if (change > 0) seconds += FRAME;
    step = Math.max(step, change);
    last = camera.lens.tall;
  }
  size[1] = high();
  return { step, seconds, lens: camera.lens.tall, drone: size };
}

test("the lens changes softly on the way through the window, both ways, and the drone keeps its size", () => {
  for (const calm of [false, true])
    for (const [from, to, open] of [[-1.5, 1.2, 1], [1.2, -1.5, 0]] as const) {
      const { step, seconds, lens, drone } = through(from, to, calm);
      assert.ok(step < 0.008, `${(step * 100).toFixed(2)} % in one frame`);
      assert.ok(seconds < (calm ? 2.7 : 1.6), `${seconds.toFixed(1)} s`);
      assert.ok(Math.abs(lens - tallIn(16 / 9, open)) < 1e-9);
      assert.ok(Math.abs(drone[1] / drone[0] - 1) < 0.07, `the drone changes from ${drone[0].toFixed(2)} to ${drone[1].toFixed(2)}`);
    }
});

test("what takes the camera gets the lens of the room, and gives the longer one back", () => {
  const drone = createDrone(CITY, Math.PI);
  const camera = new LensCamera(60, 16 / 9);
  const follow = new FollowCamera(camera);
  const run = (seconds: number, calm = false): number => {
    for (let t = 0; t < seconds; t += FRAME) follow.update(drone, FRAME, [], calm);
    return camera.lens.tall;
  };
  assert.equal(run(FRAME), tallIn(16 / 9, 1));
  drone.watch = () => undefined;
  assert.equal(run(4), tallIn(16 / 9));
  drone.watch = null;
  assert.equal(run(FRAME, true), tallIn(16 / 9, 1));
});

test("the push over the rail leaves the camera behind for a moment, and calm keeps it where it is", () => {
  for (const calm of [false, true]) {
    const drone = createDrone(CITY, Math.PI);
    const camera = new LensCamera(60, 16 / 9);
    const follow = new FollowCamera(camera);
    const behind = (seconds: number, push: number): number => {
      drone.push = push;
      for (let t = 0; t < seconds; t += FRAME) follow.update(drone, FRAME, [], calm);
      return CITY.distanceTo(camera.position);
    };
    const usual = behind(1, 0);
    const pushed = behind(0.4, 1) / usual - 1;
    if (calm) assert.ok(Math.abs(pushed) < 1e-6);
    else assert.ok(pushed > 0.25 && pushed < 0.45, `it falls back by ${(pushed * 100).toFixed(0)} %`);
    assert.ok(Math.abs(behind(2, 0) - usual) < 1e-3, "it does not catch up");
  }
});

test("close under a sign or a canopy the camera stays below it, with the drone", () => {
  // Three metres thick: whatever gets into it is lifted out through its top.
  const canopy = new Blocks([boxBlock([-60, 60], [-6, -3], [20, 80])]);
  for (let gap = 0.034; gap < 0.12; gap += 0.004) {
    const drone = createDrone(new Vector3(0, -6 - gap, 50), 0);
    const camera = new LensCamera(60, 16 / 9);
    const follow = new FollowCamera(camera);
    for (let t = 0; t < 1; t += 1 / 60) {
      follow.update(drone, 1 / 60, [canopy], false);
      assert.ok(camera.position.y < -6, `${gap.toFixed(3)} m under it the camera is at ${camera.position.y.toFixed(2)}`);
    }
  }
});
