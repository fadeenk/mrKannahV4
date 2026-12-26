// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import { LensCamera } from "../../render/lens.ts";
import { createDrone, type Drone } from "../../sim/drone.ts";
import { DoorEye } from "./tiny-door-eye.ts";

const FRAME = 1 / 60;
/** Nothing stands in the way. */
const OPEN = { cast: (_from: Vector3, _along: Vector3, far: number) => far };

/** Where the drone hovers for the door (index.ts), and which way it looks there. */
const HOVER = { at: [2.26, 0.26, 0.5], yaw: -0.97, pitch: -0.4 } as const;

function droneAt([x, y, z]: readonly [number, number, number], yaw: number, pitch: number): Drone {
  return Object.assign(createDrone(new Vector3(x, y, z), yaw), { pitch });
}

/** Knocks for this drone, and gives the furthest that the camera goes from its usual place in two seconds. */
function strays(drone: Drone): number {
  const camera = new LensCamera(60, 16 / 9);
  const eye = new DoorEye(camera, OPEN);
  const usual = new Vector3().copy(drone.position).add(new Vector3(-0.2, 0.15, 0.25));
  let most = 0;
  eye.begin(drone);
  for (let t = 0; t < 2; t += FRAME) {
    camera.position.copy(usual);
    if (eye.on) eye.update(FRAME, drone);
    most = Math.max(most, camera.position.distanceTo(usual));
  }
  return most;
}

test("the camera comes to the door for a visitor who waits there", () => {
  assert.ok(strays(droneAt(HOVER.at, HOVER.yaw, HOVER.pitch)) > 0.3);
  // After a knock in passing, the drone stops a little further off.
  assert.ok(strays(droneAt([2.05, 0.4, 0.85], -0.75, -0.35)) > 0.3);
});

test("it leaves a visitor alone who has flown away, or who has turned to something else", () => {
  assert.equal(strays(droneAt([1.76, 0.35, 1.26], HOVER.yaw, HOVER.pitch)), 0);
  assert.equal(strays(droneAt([1.7, 1.2, -2], 0, 0)), 0);
  assert.equal(strays(droneAt(HOVER.at, HOVER.yaw + Math.PI, 0)), 0);
});

test("it goes back to a visitor who flies on, and stays there", () => {
  const drone = droneAt(HOVER.at, HOVER.yaw, HOVER.pitch);
  const camera = new LensCamera(60, 16 / 9);
  const eye = new DoorEye(camera, OPEN);
  eye.begin(drone);
  for (let t = 0; t < 2; t += FRAME) eye.update(FRAME, drone);
  assert.ok(eye.on);
  drone.position.x -= 0.2;
  for (let t = 0; t < 1; t += FRAME) eye.update(FRAME, drone);
  assert.ok(!eye.on);
});
