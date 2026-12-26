// Run with: npm run test:office
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { BoxGeometry, Vector3, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SPAWN, WORLD_PARTS } from "../../../data/office-world.ts";
import { STAGE_VIEWS } from "../objects/back/layout.ts";
import { PLACES } from "../objects/places.ts";
import { confine } from "../sim/airspace.ts";
import { Collider } from "../sim/collider.ts";
import { createDrone, DRONE_RADIUS, look, updateDrone, type Drone, type Pilot } from "../sim/drone.ts";
import { GOAL } from "../sim/goal.ts";
import { AirRoutes } from "./air-route.ts";
import { Autopilot, type Spot } from "./autopilot.ts";
import { loadSolid } from "./test-room.ts";

const FRAME = 1 / 60;
const FAR_BALL = new Vector3(0.4, 0.11, -2.7);
/** A touch softer than this, m/s, makes no sound (scene/world.ts SOFT_BUMP). */
const SOFT = 0.25;
/** Faster than the drone can fly, m/s: it was put somewhere. */
const JUMP = 3.2;

type Flight = { drone: Drone; seconds: number; arrived: boolean; bump: number; jumped: boolean; path: Vector3[] };

function fly(from: Spot, to: Spot, forDrone: readonly Collider[], ball = FAR_BALL, frame = FRAME): Flight {
  const drone = createDrone(from.at, from.yaw);
  drone.pitch = from.pitch;
  const autopilot = new Autopilot(drone, new AirRoutes({ forDrone }), ball);
  const flight: Flight = { drone, seconds: 0, arrived: false, bump: 0, jumped: false, path: [drone.position.clone()] };
  autopilot.go(to, { arrived: () => (flight.arrived = true), taken: () => assert.fail("nobody took it") });
  for (; flight.seconds < 12 && !flight.arrived; flight.seconds += frame) {
    const pilot: Pilot = { forward: 0, right: 0, up: 0, boost: false };
    const turn = { yaw: 0, pitch: 0 };
    autopilot.steer(frame, pilot, turn);
    look(drone, turn.yaw, turn.pitch);
    updateDrone(drone, pilot, frame, forDrone);
    confine(drone.position);
    flight.bump = Math.max(flight.bump, drone.bump);
    flight.jumped ||= drone.position.distanceTo(flight.path[flight.path.length - 1]) > JUMP * frame;
    flight.path.push(drone.position.clone());
  }
  return flight;
}

function assertLanded(name: string, { drone, seconds, arrived, bump, jumped }: Flight, to: Spot, most = 4): void {
  assert.ok(arrived, `${name}: never arrived, stuck at ${drone.position.toArray().map((v) => v.toFixed(2))}`);
  assert.ok(!jumped, `${name}: found no way and jumped`);
  assert.ok(seconds <= most, `${name}: took ${seconds.toFixed(1)} s`);
  assert.ok(bump < SOFT, `${name}: hit something at ${bump.toFixed(2)} m/s`);
  assert.ok(drone.position.distanceTo(to.at) < 0.06, `${name}: ended ${drone.position.distanceTo(to.at)} m off`);
  const turn = (drone.yaw - to.yaw) / (Math.PI * 2);
  assert.ok(Math.abs(turn - Math.round(turn)) < 0.01, `${name}: looks the wrong way`);
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number): BufferGeometry =>
  new BoxGeometry(w, h, d).translate(x, y, z);

/** A wall across the empty air of the room, with one hole of 0.4 m near the ceiling. */
function wall(hole = true): Collider {
  const parts = [box(0.1, 2.2, 3.4, 2, 1.1, -1.4), box(0.1, 0.6, 1.6, 2, 2.45, -2.4)];
  parts.push(hole ? box(0.1, 0.6, 1.2, 2, 2.45, -0.4) : box(0.1, 0.6, 2, 2, 2.45, -0.6));
  return new Collider(mergeGeometries(parts));
}

const here: Spot = { at: new Vector3(1, 1, -1.4), yaw: 0, pitch: 0 };
const beyond: Spot = { at: new Vector3(3, 1, -1.4), yaw: 2, pitch: -0.1 };

test("a route goes through the one hole in a wall, and every point of it has room for the drone", () => {
  const air = new AirRoutes({ forDrone: [wall()] });
  const { points, complete } = air.find(here.at, beyond.at);
  assert.ok(complete);
  for (const point of points) assert.ok(air.fits(point, DRONE_RADIUS), `no room at ${point.toArray()}`);
  for (let i = 1; i < points.length; i++) assert.ok(points[i].distanceTo(points[i - 1]) < 0.05, "a gap in the route");
  const crossing = points.find((p) => p.x > 2);
  assert.ok(crossing && crossing.y > 2.2, `through the wall at height ${crossing?.y}`);
});

test("a closed wall gives a route to the nearest place, and does not search forever", () => {
  const air = new AirRoutes({ forDrone: [wall(false)] });
  const { points, complete } = air.find(here.at, beyond.at);
  assert.equal(complete, false);
  assert.ok(points[points.length - 1].x < 2);
  assert.ok(air.looked < 20_000, `${air.looked} cells`);
});

test("a route keeps out of the ball and out of the net", () => {
  const air = new AirRoutes({ forDrone: [] });
  const ball = new Vector3(2, 1, -1.4);
  const around = air.find(here.at, beyond.at, ball);
  assert.ok(around.complete);
  assert.ok(Math.min(...around.points.map((p) => p.distanceTo(ball))) > 0.2);

  // The two ends lie beside the goal, so the straight way goes through both side nets.
  const deep = GOAL.mouthZ / 2;
  const beside = GOAL.width / 2 + 0.4;
  const over = air.find(new Vector3(GOAL.x - beside, 0.2, deep), new Vector3(GOAL.x + beside, 0.2, deep));
  assert.ok(over.complete);
  for (let i = 1; i < over.points.length; i++) {
    const step = over.points[i].clone().sub(over.points[i - 1]);
    for (let t = 0; t <= 1; t += 0.02) {
      const { x, y, z } = over.points[i - 1].clone().addScaledVector(step, t);
      const inGoal = Math.abs(x - GOAL.x) < GOAL.width / 2 && z > GOAL.mouthZ && y < GOAL.height;
      assert.ok(!inGoal, `through the net at ${x}, ${y}, ${z}`);
    }
  }
});

test("the drone does what the autopilot asks, also at twenty frames a second", () => {
  const smooth = fly(here, beyond, [wall()]);
  assertLanded("through the hole", smooth, beyond, 4.5);
  assertLanded("through the hole, slowly drawn", fly(here, beyond, [wall()], FAR_BALL, 0.05), beyond, 4.8);
  assert.ok(smooth.seconds > 1);
});

test("a flight key or a turn takes the drone back at once; a key that was already down does not", () => {
  const start = (): { autopilot: Autopilot; by: string[] } => {
    const by: string[] = [];
    const autopilot = new Autopilot(createDrone(here.at, 0), new AirRoutes({ forDrone: [] }), FAR_BALL);
    autopilot.go(beyond, { arrived: () => by.push("arrived"), taken: (how) => by.push(how) });
    return { autopilot, by };
  };
  const ask = (autopilot: Autopilot, forward: number, yaw = 0): { mine: boolean; forward: number } => {
    const pilot: Pilot = { forward, right: 0, up: 0, boost: false };
    const mine = autopilot.steer(FRAME, pilot, { yaw, pitch: 0 });
    return { mine, forward: pilot.forward };
  };

  const key = start();
  assert.equal(ask(key.autopilot, 0).mine, true);
  const taken = ask(key.autopilot, 1);
  assert.deepEqual([taken.mine, taken.forward, key.by, key.autopilot.flying], [false, 1, ["keys"], false]);

  const held = start();
  for (let i = 0; i < 30; i++) assert.equal(ask(held.autopilot, 1).mine, true, "the old key took the drone");
  assert.equal(ask(held.autopilot, 0).mine, true);
  assert.equal(ask(held.autopilot, 1).mine, false, "the second press did not");

  const mouse = start();
  assert.equal(ask(mouse.autopilot, 0, 0.005).mine, true, "a nudge with the click took the drone");
  assert.equal(ask(mouse.autopilot, 0, 0.06).mine, false);
  assert.deepEqual(mouse.by, ["look"]);
});

test("with less motion the drone changes place at once instead of flying", () => {
  const drone = createDrone(here.at, 0);
  const autopilot = new Autopilot(drone, new AirRoutes({ forDrone: [] }), FAR_BALL);
  let arrived = false;
  autopilot.go(beyond, { arrived: () => (arrived = true), taken: () => assert.fail() }, true);
  const seen = new Set<string>();
  for (let t = 0; t < 0.5; t += FRAME) {
    const pilot: Pilot = { forward: 0, right: 0, up: 0, boost: false };
    autopilot.steer(FRAME, pilot, { yaw: 0, pitch: 0 });
    updateDrone(drone, pilot, FRAME, []);
    seen.add(drone.position.x.toFixed(1));
  }
  assert.ok(arrived);
  assert.deepEqual([...seen], ["1.0", "3.0"]);
  assert.ok(Math.abs(drone.yaw - beyond.yaw) < 0.01);
});

// ---- In the real room, with the files that the page loads ----

const spotOf = ({ view }: (typeof PLACES)[number]): Spot => ({ ...view, at: new Vector3(...view.at) });
const room: Collider[] = [];

before(async () => {
  for (const file of ["world", "bonsai", ...WORLD_PARTS]) room.push(await loadSolid(`static/models/world/${file}.glb`));
});

test("the drone flies between every pair of places without touching anything", () => {
  const ball = new Vector3(1.48, 0.11, -1.38);
  const spots = [
    { name: "the start", spot: { at: new Vector3(...SPAWN.position), yaw: SPAWN.yaw, pitch: -0.12 } },
    ...PLACES.map((place) => ({ name: place.label, spot: spotOf(place) })),
  ];
  for (const from of spots)
    for (const to of spots)
      if (from !== to) assertLanded(`${from.name} to ${to.name}`, fly(from.spot, to.spot, room, ball), to.spot);
});

const onAir = spotOf(PLACES.find((p) => p.id === "onair") as (typeof PLACES)[number]);

test("the drone reaches the On Air corner from low in front of the goal, and stays out of the net", () => {
  for (const away of [0.15, 0.4, 0.8])
    for (const side of [-0.25, 0, 0.25]) {
      const at = new Vector3(GOAL.x + side, 0.14, GOAL.mouthZ - away);
      const name = `from ${away} m before the goal, ${side} m aside`;
      const flight = fly({ at, yaw: Math.PI, pitch: 0 }, onAir, room);
      assertLanded(name, flight, onAir);
      for (const { x, y, z } of flight.path)
        if (z > GOAL.mouthZ + 0.05 && Math.abs(x - GOAL.x) < GOAL.width / 2)
          assert.ok(y > GOAL.height - 0.1, `${name}: went into the goal at height ${y.toFixed(2)}`);
    }
});

test("the drone flies between the things of the On Air corner without touching the set", () => {
  const spots = [
    { name: "the arrival", spot: onAir },
    ...Object.entries(STAGE_VIEWS).map(([name, view]) => ({ name, spot: { ...view, at: new Vector3(...view.at) } })),
  ];
  for (const from of spots)
    for (const to of spots)
      if (from !== to) assertLanded(`${from.name} to ${to.name}`, fly(from.spot, to.spot, room), to.spot);
});
