// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import { AIRSPACE } from "../../../data/office-world.ts";
import { RAIL, SLAB } from "../outside/balcony-layout.ts";
import { STREET_Y } from "../outside/layout.ts";
import { random } from "../outside/random.ts";
import { OPEN_AIR, SITES } from "../outside/sites.ts";
import { askAtEdge, confine, fromHome, inAir, MOST_STRETCH, nextStretch, slowAtEdge, stretchAt } from "./airspace.ts";
import { Blocks, boxBlock, postBlock } from "./blocks.ts";
import { BOOST, createDrone, CRUISE, updateDrone, type Drone, type Pilot } from "./drone.ts";
import { Solids } from "./solids.ts";

const FRAME = 1 / 60;
const EMPTY = new Solids();
const still: Pilot = { forward: 0, right: 0, up: 0, boost: false };
const hovers = (position: Vector3): Pick<Drone, "position" | "velocity"> => ({ position, velocity: new Vector3() });

/** Flies with the same keys for some seconds. Calls `each` after every step. */
function hold(drone: Drone, pilot: Partial<Pilot>, seconds: number, solids = EMPTY, each: (pull: number) => void = () => undefined): void {
  const before = new Vector3();
  for (let t = 0; t < seconds; t += FRAME) {
    before.copy(drone.velocity);
    drone.stretch = nextStretch(drone, solids, FRAME);
    updateDrone(drone, { ...still, ...pilot }, FRAME, solids.forDrone);
    each(before.distanceTo(drone.velocity) / FRAME);
  }
}

test("in the room and on the balcony the drone flies as it always did", () => {
  const rnd = random(4);
  const balcony = { min: [RAIL.x0, 0, AIRSPACE[2].min[2]], max: [RAIL.x1, SLAB.y0, RAIL.z] };
  for (const { min, max } of [AIRSPACE[0], AIRSPACE[1], balcony])
    for (let n = 0; n < 400; n++) {
      const at = new Vector3(...[0, 1, 2].map((axis) => min[axis] + rnd() * (max[axis] - min[axis])));
      const speed = new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(2 * BOOST);
      const slowed = speed.clone();
      slowAtEdge(at, slowed);
      assert.ok(slowed.equals(speed), `slowed at ${at.toArray()}`);
      assert.equal(stretchAt({ position: at, velocity: speed }, EMPTY), 1);
    }
});

test("far from everything the drone is four and a half times as fast, and beside a wall as slow as in the room", () => {
  const solids = new Solids();
  solids.add(new Blocks([boxBlock([20, 40], [-20, 0], [20, 40])]));
  const open = createDrone(new Vector3(-60, 0, 60), 0);
  hold(open, { forward: 1 }, 2, solids);
  assert.ok(Math.abs(open.velocity.length() - CRUISE * MOST_STRETCH) < 0.15, `${open.velocity.length()} m/s in the open`);

  let last = 0;
  for (let away = 0.2; away < 14; away += 0.2) {
    const stretch = stretchAt(hovers(new Vector3(20 - away, -5, 30)), solids);
    assert.ok(stretch >= last && stretch <= MOST_STRETCH, `the stretch falls ${away} m from the wall`);
    if (away < 1) assert.equal(stretch, 1);
    last = stretch;
  }
  assert.equal(last, MOST_STRETCH);

  // Straight at a wall with boost: by the time it is there, it is hardly faster than in the room.
  const brave = createDrone(new Vector3(-20, -5, 30), -Math.PI / 2);
  let bump = 0;
  hold(brave, { forward: 1, boost: true }, 8, solids, () => (bump = Math.max(bump, brave.bump)));
  assert.ok(bump > 1 && bump < BOOST * 1.25, `hit the wall at ${bump.toFixed(2)} m/s`);
});

test("a wall behind the drone holds it back less than the one that it flies to", () => {
  const solids = new Solids();
  solids.add(new Blocks([boxBlock([20, 40], [-20, 0], [20, 40])]));
  const at = new Vector3(17, -5, 30);
  const [away, beside, toward] = [-8, 0, 8].map((x) => stretchAt({ position: at, velocity: new Vector3(x, 0, 0) }, solids));
  assert.ok(away > 0.9 * MOST_STRETCH && beside > toward && beside < 0.5 * MOST_STRETCH, `${away} away, ${beside} beside, ${toward} toward`);
});

test("it slows down before a pole too, but poles beside its way change nothing", () => {
  const pole = new Solids();
  pole.add(new Blocks([postBlock(20, 30, 0.15, [-20, 5])]));
  const drone = createDrone(new Vector3(-20, -5, 30), -Math.PI / 2);
  let bump = 0;
  hold(drone, { forward: 1, boost: true }, 8, pole, () => (bump = Math.max(bump, drone.bump)));
  assert.ok(bump > 1 && bump < BOOST * 2, `hit the pole at ${bump.toFixed(2)} m/s`);

  const avenue = new Solids();
  avenue.add(new Blocks(Array.from({ length: 9 }, (_, n) => postBlock(n * 6 - 20, 30.5, 0.15, [-20, 5]))));
  const along = createDrone(new Vector3(-20, -5, 30), -Math.PI / 2);
  hold(along, { forward: 1, boost: true }, 3, avenue);
  assert.ok(along.velocity.length() > 0.95 * BOOST * MOST_STRETCH, `${along.velocity.length().toFixed(1)} m/s along the poles`);
});

test("in a gap of six metres between two houses it is faster than in the room, and calm enough to steer", () => {
  const solids = new Solids();
  solids.add(new Blocks([boxBlock([-20, 0], [-20, 0], [20, 60]), boxBlock([6, 26], [-20, 0], [20, 60])]));
  const drone = createDrone(new Vector3(3, -5, 22), Math.PI);
  hold(drone, { forward: 1, boost: true }, 3, solids);
  const speed = drone.velocity.length();
  assert.ok(speed > 1.4 * BOOST && speed < 2.2 * BOOST, `${speed.toFixed(1)} m/s`);
});

test("in the open it stops on about the way that it always needed there", () => {
  const drone = createDrone(new Vector3(-40, 0, 40), -Math.PI / 2);
  hold(drone, { forward: 1, boost: true }, 3);
  const from = drone.position.x;
  hold(drone, {}, 3);
  assert.ok(drone.position.x - from < 4, `${(drone.position.x - from).toFixed(1)} m`);
});

test("the edge of the air stops nothing at once: the drone slows down softly and slides along", () => {
  const rnd = random(11);
  let worst = 0;
  let place = "";
  for (let n = 0; n < 160; n++) {
    const { min, max } = OPEN_AIR[0];
    const at = new Vector3(...[0, 1, 2].map((axis) => min[axis] + (0.1 + 0.8 * rnd()) * (max[axis] - min[axis])));
    if (fromHome(at) < 4) continue;
    const drone = createDrone(at, rnd() * 6.283);
    drone.pitch = (rnd() - 0.5) * 2.4;
    // The start of the flight is not the edge.
    hold(drone, { forward: 1, boost: true }, 1.5);
    hold(drone, { forward: 1, boost: true }, 25, EMPTY, (pull) => {
      // At the house its own wall ends the flight, and there is none here.
      if (drone.position.z < 2) return;
      if (pull > worst) place = drone.position.toArray().map((v) => v.toFixed(1)).join(", ");
      worst = Math.max(worst, pull);
      const free = drone.position.clone();
      assert.ok(!confine(drone.position) || free.distanceTo(drone.position) < 0.03, `the edge cut the flight at ${free.toArray()}`);
    });
  }
  // The start with boost pulls harder in the open.
  assert.ok(worst < 30, `a pull of ${worst.toFixed(0)} m/s² at ${place}`);

  const along = createDrone(new Vector3(20, 0, 80), Math.PI + 0.5);
  hold(along, { forward: 1, boost: true }, 6);
  assert.ok(along.position.z > 85.5, "it never got to the edge");
  assert.ok(Math.abs(along.velocity.x) > 3, `slides along at ${Math.abs(along.velocity.x).toFixed(1)} m/s`);
});

test("against the side of a site the drone goes up and over the street", () => {
  const { x0, z0, z1 } = SITES.motel;
  const drone = createDrone(new Vector3(x0 + 8, STREET_Y + 2, (z0 + z1) / 2), Math.PI / 2);
  hold(drone, { forward: 1 }, 14);
  assert.ok(drone.position.x < x0 - 3, `still at x ${drone.position.x.toFixed(1)}`);
  assert.ok(drone.position.y > OPEN_AIR[0].min[1] - 0.05);
});

test("straight down over a site the drone sinks to its ground and stops there", () => {
  for (const { min, max } of OPEN_AIR.slice(1)) {
    const over = new Vector3((min[0] + max[0]) / 2, 0, (min[2] + max[2]) / 2);
    const wanted = new Vector3(0, -3, 0);
    askAtEdge(over, wanted);
    assert.ok(wanted.y >= -3 && wanted.y < 0, `it is asked to fly at ${wanted.y} m/s`);
    const drone = createDrone(over, 0);
    hold(drone, { up: -1 }, 20);
    assert.ok(drone.position.y > min[1] - 0.05 && drone.position.y < min[1] + 0.3, `it stops at ${drone.position.y}, the ground of the air is ${min[1]}`);
  }
});

test("a straight way is in the air only when all of it is", () => {
  const { x0, x1, z0, z1 } = SITES.motel;
  const low = (x: number, z: number): Vector3 => new Vector3(x, STREET_Y + 1, z);
  assert.ok(inAir(low(x0 + 2, z0 + 2), low(x1 - 2, z1 - 2)));
  assert.ok(!inAir(low(x0 + 2, z0 + 2), new Vector3(x0 - 5, STREET_Y + 1.2, z0 + 2)), "through the street");
  assert.ok(inAir(low(x0 + 20, z0 + 10), new Vector3(1.5, 1.6, 3)), "up out of the site to the balcony");
  assert.ok(!inAir(new Vector3(0, 0, 40), new Vector3(0, 9, 40)));
});
