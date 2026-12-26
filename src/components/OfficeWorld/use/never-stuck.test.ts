// Run with: npm run test:office
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { Vector3 } from "three";
import { LensCamera } from "../render/lens.ts";
import { random } from "../outside/random.ts";
import { OPEN_AIR } from "../outside/sites.ts";
import { FollowCamera } from "../scene/follow-camera.ts";
import { confine, nextStretch } from "../sim/airspace.ts";
import { createDrone, DRONE_RADIUS, DRONE_SQUASH, look, updateDrone, type Pilot } from "../sim/drone.ts";
import type { Solids } from "../sim/solids.ts";
import { AirRoutes } from "./air-route.ts";
import { placesInAir, TIGHT_PLACES, wholeWorld } from "./test-quarter.ts";

const FRAME = 1 / 60;
const GATE = new Vector3(1.6, 1.8, 3.3);
let world: Solids;

before(async () => {
  world = await wholeWorld();
});

const where = (p: Vector3): string => p.toArray().map((v) => v.toFixed(2)).join(", ");

test("after a minute with random controls the drone is in free air and finds its way home", () => {
  const rnd = random(29);
  const air = new AirRoutes(world);
  for (const start of [...placesInAir(world, 30, 17), ...Object.values(TIGHT_PLACES)]) {
    const drone = createDrone(start, rnd() * 6.283);
    const camera = new LensCamera(60, 16 / 9);
    const follow = new FollowCamera(camera);
    const pilot: Pilot = { forward: 0, right: 0, up: 0, boost: false };
    const turn = { yaw: 0, pitch: 0 };
    let [left, went] = [0, 0];
    for (let t = 0; t < 60; t += FRAME) {
      left -= FRAME;
      if (left <= 0) {
        // Mostly ahead and down, because that is where the houses are.
        left = 0.3 + rnd() * 2;
        Object.assign(pilot, { forward: rnd() * 1.6 - 0.4, right: rnd() * 1.4 - 0.7, up: rnd() * 1.6 - 1.1, boost: rnd() < 0.5 });
        Object.assign(turn, { yaw: (rnd() - 0.5) * 3, pitch: (rnd() - 0.5) * 1.2 });
      }
      drone.stretch = nextStretch(drone, world, FRAME);
      look(drone, turn.yaw * FRAME, turn.pitch * FRAME);
      updateDrone(drone, pilot, FRAME, world.forDrone);
      confine(drone.position);
      went = Math.max(went, drone.position.distanceTo(start));
      follow.update(drone, FRAME, world.forDrone, false);
      assert.ok(world.room(camera.position, 0.02, true) >= 0.012, `the camera is in a wall at ${where(camera.position)}, the drone at ${where(drone.position)}`);
    }
    const name = `from ${where(start)} to ${where(drone.position)}`;
    assert.ok(went > 5, `${name}: never got away`);
    assert.ok(world.room(drone.position, 1, true) > DRONE_RADIUS * DRONE_SQUASH * 0.9, `${name}: ended in a wall`);
    assert.ok(air.find(drone.position, GATE).complete, `${name}: no way home`);
  }
});

test("wherever a drone is put in the open air, it is in free air a moment later", () => {
  const rnd = random(3);
  for (let n = 0; n < 6000; n++) {
    const { min, max } = OPEN_AIR[n % OPEN_AIR.length];
    const at = new Vector3(...[0, 1, 2].map((axis) => min[axis] + rnd() * (max[axis] - min[axis])));
    const drone = createDrone(at, 0);
    for (let t = 0; t < 0.5; t += FRAME) {
      updateDrone(drone, { forward: 0, right: 0, up: 0, boost: false }, FRAME, world.forDrone);
      confine(drone.position);
    }
    assert.ok(world.room(drone.position, 1, true) > DRONE_RADIUS * DRONE_SQUASH * 0.9, `${where(at)} lies in a wall, and the drone stayed there at ${where(drone.position)}`);
  }
});
