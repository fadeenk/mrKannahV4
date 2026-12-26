// Run with: npm run test:office
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { Vector3 } from "three";
import { LensCamera } from "../render/lens.ts";
import { PLACES } from "../objects/places.ts";
import { OPEN_AIR } from "../outside/sites.ts";
import { FollowCamera } from "../scene/follow-camera.ts";
import { confine } from "../sim/airspace.ts";
import { createDrone, inSteps, look, updateDrone, type Pilot } from "../sim/drone.ts";
import type { Solids } from "../sim/solids.ts";
import { AirRoutes } from "./air-route.ts";
import { Autopilot } from "./autopilot.ts";
import { placesInAir, TIGHT_PLACES, wholeWorld } from "./test-quarter.ts";

const FRAME = 1 / 60;
const BALL = new Vector3(1.48, 0.11, -1.38);
/** A touch softer than this, m/s, makes no sound (scene/world.ts SOFT_BUMP). */
const SOFT = 0.25;
/** Seconds of the longest way home. Out of a gap behind a building the drone climbs slowly at first. */
const FROM_TIGHT = 13;
let world: Solids;

before(async () => {
  world = await wholeWorld();
});

/** Flies from a place over the quarter to a place of the shortcut bar. Says what went wrong, or null. */
function flyHome(air: AirRoutes, from: Vector3, n: number, most: number, frame = FRAME): string | null {
  const { id, view } = PLACES[n % PLACES.length];
  const name = `${from.toArray().map((v) => v.toFixed(1))} to ${id}`;
  const drone = createDrone(from, n * 1.7);
  const autopilot = new Autopilot(drone, air, BALL);
  const camera = new LensCamera(60, 16 / 9);
  const follow = new FollowCamera(camera);
  let arrived = false;
  autopilot.go({ ...view, at: new Vector3(...view.at) }, { arrived: () => (arrived = true), taken: () => undefined });
  const last = new Vector3();
  for (let t = 0; t < most; t += frame) {
    last.copy(drone.position);
    let left = false;
    inSteps(drone, frame, (dt) => {
      const pilot: Pilot = { forward: 0, right: 0, up: 0, boost: false };
      const turn = { yaw: 0, pitch: 0 };
      autopilot.steer(dt, pilot, turn);
      look(drone, turn.yaw, turn.pitch);
      updateDrone(drone, pilot, dt, world.forDrone);
      left ||= confine(drone.position);
    });
    if (left) return `${name}: left the air`;
    if (drone.bump > SOFT) return `${name}: hit something at ${drone.bump.toFixed(2)} m/s`;
    if (last.distanceTo(drone.position) > 26 * frame) return `${name}: jumped`;
    follow.update(drone, frame, world.forDrone, false);
    if (world.room(camera.position, 0.02, true) < 0.012) return `${name}: the camera is in a wall at ${camera.position.toArray()}`;
    if (camera.position.distanceTo(drone.position) > 1.4) return `${name}: the camera is ${camera.position.distanceTo(drone.position).toFixed(1)} m behind`;
    if (arrived) return null;
  }
  return `${name}: not there after ${most} s`;
}

test("with twenty pictures a second the way home is the same", () => {
  const air = new AirRoutes(world);
  const { min, max } = OPEN_AIR[0];
  const starts = [min[0] + 0.3, max[0] - 0.3].map((x) => new Vector3(x, min[1] + 0.3, max[2] - 0.3));
  const wrong = [0, 1, 2, 3, 7].map((n) => flyHome(air, starts[n % 2], n, 12, 1 / 20)).filter(Boolean);
  assert.deepEqual(wrong, []);
});

test("from the farthest corners the way home takes less than twelve seconds", () => {
  const air = new AirRoutes(world);
  const { min, max } = OPEN_AIR[0];
  const wrong: string[] = [];
  for (const x of [min[0] + 0.3, max[0] - 0.3])
    for (const y of [min[1] + 0.3, max[1] - 0.3])
      for (let n = 0; n < PLACES.length; n++) wrong.push(flyHome(air, new Vector3(x, y, max[2] - 0.3), n, 12) ?? "");
  assert.deepEqual(wrong.filter(Boolean), []);
});

test("from 200 random places over the quarter every flight reaches its goal, over the roofs and past every wall", () => {
  const air = new AirRoutes(world);
  const wrong = placesInAir(world, 200, 5).map((from, n) => flyHome(air, from, n, FROM_TIGHT));
  assert.deepEqual(wrong.filter(Boolean), []);
});

test("out of the motel's galleries, from under its canopy and from around the sign the way home is free", () => {
  const air = new AirRoutes(world);
  const wrong = Object.entries(TIGHT_PLACES).flatMap(([name, from]) => {
    assert.ok(world.room(from, 0.2, true) > 0.12, `no drone fits ${name}`);
    return [0, 3, 7].map((n) => flyHome(air, from, n, FROM_TIGHT)).map((why) => why && `${name}: ${why}`);
  });
  assert.deepEqual(wrong.filter(Boolean), []);
});

test("a flight home that starts in the middle of a fast one turns around without a jump", () => {
  const air = new AirRoutes(world);
  const drone = createDrone(new Vector3(-10, 0, 40), Math.PI);
  drone.velocity.set(0, 0, 8);
  drone.stretch = 3;
  const autopilot = new Autopilot(drone, air, BALL);
  let arrived = false;
  autopilot.go({ ...PLACES[7].view, at: new Vector3(...PLACES[7].view.at) }, { arrived: () => (arrived = true), taken: () => undefined });
  const [last, speed] = [new Vector3(), new Vector3()];
  let pull = 0;
  for (let t = 0; t < 12 && !arrived; t += FRAME) {
    const pilot: Pilot = { forward: 0, right: 0, up: 0, boost: false };
    const turn = { yaw: 0, pitch: 0 };
    last.copy(drone.position);
    speed.copy(drone.velocity);
    autopilot.steer(FRAME, pilot, turn);
    look(drone, turn.yaw, turn.pitch);
    updateDrone(drone, pilot, FRAME, world.forDrone);
    assert.ok(last.distanceTo(drone.position) < 26 * FRAME, "it jumped");
    pull = Math.max(pull, speed.distanceTo(drone.velocity) / FRAME);
  }
  assert.ok(arrived);
  assert.ok(pull < 60, `a pull of ${pull.toFixed(0)} m/s²`);
});
