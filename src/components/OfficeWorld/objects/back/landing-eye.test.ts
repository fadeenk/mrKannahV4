// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import { LensCamera } from "../../render/lens.ts";
import { createDrone, updateDrone } from "../../sim/drone.ts";
import { PadEye } from "./landing-eye.ts";
import { OUT, PadFlight } from "./landing-flight.ts";

const FRAME = 1 / 60;
const IDLE = { forward: 0, right: 0, up: 0, boost: false };
const NOTHING = { right: 0, bottom: 0 };

test("the usual camera comes back wherever the visitor breaks off, also when the drone then hangs still", () => {
  const usual = new Vector3();
  for (let after = 0; after < 5; after += 0.05) {
    const drone = createDrone(new Vector3(OUT.x, 1.07, -2.16), 0);
    const flight = new PadFlight(drone);
    const camera = new LensCamera(60, 16 / 9);
    const eye = new PadEye(camera);
    const step = (): void => {
      updateDrone(drone, IDLE, FRAME, []);
      // The world puts the camera behind the drone first.
      camera.position.copy(usual.copy(drone.position)).z += 0.36;
      eye.update(FRAME, 0, drone, NOTHING, false);
    };
    step();
    eye.go(false);
    flight.land();
    for (let t = 0; t < after; t += FRAME) step();
    flight.leave();
    eye.leave();
    for (let t = 0; t < 4; t += FRAME) step();
    assert.equal(drone.guide, null);
    assert.ok(!eye.on, `the eye stays at the pad after a start at ${after.toFixed(2)} s, drone at z ${drone.position.z.toFixed(3)}`);
  }
});
