// Run with: npm run test:office
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { Vector3 } from "three";
import { RAIL } from "../outside/balcony-layout.ts";
import { wholeWorld } from "../use/test-quarter.ts";
import { confine, nextStretch } from "./airspace.ts";
import { BOOST, createDrone, CRUISE, inSteps, updateDrone, type Drone, type Pilot } from "./drone.ts";
import { RailPush } from "./rail-push.ts";
import type { Solids } from "./solids.ts";

const FRAME = 1 / 60;
const OUT = Math.PI;
const still: Pilot = { forward: 0, right: 0, up: 0, boost: false };
let world: Solids;

before(async () => {
  world = await wholeWorld();
});

/** At the place where the button "Balcony" leaves the drone, and looking out. */
const onBalcony = (z = 0.95): Drone => createDrone(new Vector3(1.62, 1.32, z), OUT);

type Flight = { seconds: number; frame?: number; led?: boolean; push?: RailPush; each?: (t: number) => void };

/** Flies with the keys that `keys` gives for each moment. Returns every push. */
function fly(drone: Drone, keys: Partial<Pilot> | ((t: number) => Partial<Pilot>), { seconds, frame = FRAME, led = false, push = new RailPush(), each }: Flight): number[] {
  const pushes: number[] = [];
  for (let t = 0; t < seconds; t += frame) {
    inSteps(drone, frame, (dt) => {
      const asked = { ...still, ...(typeof keys === "function" ? keys(t) : keys) };
      drone.stretch = nextStretch(drone, world, dt);
      updateDrone(drone, asked, dt, world.forDrone);
      confine(drone.position);
      const strength = push.update(drone, asked, led, dt);
      if (strength > 0) pushes.push(strength);
    });
    each?.(t);
  }
  return pushes;
}

test("over the rail the drone gets one push, a stronger one with boost", () => {
  const [slow, fast] = [false, true].map((boost) => {
    const drone = onBalcony();
    const pushes = fly(drone, { forward: 1, boost }, { seconds: 4 });
    assert.equal(pushes.length, 1, `${pushes.length} pushes`);
    assert.ok(drone.position.z > RAIL.z + 8, `only ${(drone.position.z - RAIL.z).toFixed(1)} m out after four seconds`);
    assert.equal(drone.push, 0, "the push never ends");
    return pushes[0];
  });
  assert.ok(slow >= 0.5 && fast > slow && fast <= 1, `${slow} without boost, ${fast} with it`);
});

test("four metres past the rail it is far faster than on the balcony", () => {
  for (const [boost, usual] of [[false, CRUISE], [true, BOOST]] as const) {
    const drone = onBalcony();
    let speed = 0;
    fly(drone, { forward: 1, boost }, { seconds: 5, each: () => (speed ||= drone.position.z > RAIL.z + 4 ? drone.velocity.length() : 0) });
    assert.ok(speed > usual * 3.5, `${speed.toFixed(1)} m/s at four metres`);
  }
});

test("the way back into the room at full speed is no jolt", () => {
  const drone = createDrone(new Vector3(1.515, 1.25, 40), 0);
  const was = new Vector3();
  let [pull, fastest] = [0, 0];
  fly(drone, { forward: 1, boost: true }, {
    seconds: 5.5,
    each: (t) => {
      // In the room the wall across the window ends the flight.
      if (drone.position.z < 0) return;
      const speed = drone.velocity.length();
      assert.equal(drone.bump, 0, `it hit something at z ${drone.position.z.toFixed(2)}`);
      if (drone.position.z < RAIL.z) assert.ok(speed < BOOST * 1.1, `${speed.toFixed(1)} m/s on the balcony`);
      if (t > 1.5) pull = Math.max(pull, was.distanceTo(drone.velocity) / FRAME);
      fastest = Math.max(fastest, speed);
      was.copy(drone.velocity);
    },
  });
  assert.ok(drone.position.z < 0 && fastest > BOOST * 4);
  assert.ok(pull < 15, `a pull of ${pull.toFixed(0)} m/s²`);
});

test("nobody is pushed who flies in, who lets go, who brakes or who drifts over the rail", () => {
  const home = createDrone(new Vector3(1.515, 1.25, 9), 0);
  assert.deepEqual(fly(home, { forward: 1, boost: true }, { seconds: 6 }), []);
  assert.ok(home.position.z < 0, "it never got in");

  const coasts = onBalcony();
  assert.deepEqual(fly(coasts, () => (coasts.position.z < RAIL.z - 0.1 ? { forward: 1, boost: true } : {}), { seconds: 4 }), []);
  assert.ok(coasts.position.z > RAIL.z && coasts.position.z < RAIL.z + 1, `it shot away to ${coasts.position.z.toFixed(2)}`);

  const brakes = onBalcony();
  assert.deepEqual(fly(brakes, () => ({ forward: brakes.position.z < RAIL.z - 0.1 ? 1 : -1, boost: true }), { seconds: 0.8 }), []);

  const drifts = onBalcony();
  assert.deepEqual(fly(drifts, { forward: 0.35 }, { seconds: 4 }), []);
  assert.ok(drifts.position.z > RAIL.z, "it never crossed the rail");
  assert.ok(drifts.velocity.length() < CRUISE, `it drifts at ${drifts.velocity.length().toFixed(2)} m/s`);
});

test("someone who hovers on the line or flies to and fro over it gets no row of pushes", () => {
  const steady = onBalcony(RAIL.z - 0.5);
  const few = fly(steady, () => ({ forward: Math.sign(RAIL.z - steady.position.z) }), { seconds: 20 });
  assert.ok(Math.abs(steady.position.z - RAIL.z) < 0.5);
  assert.ok(few.length <= 1, `${few.length} pushes on the line`);

  const wild = onBalcony();
  let [ways, forward] = [0, 1];
  const pushes = fly(wild, () => ({ forward }), {
    seconds: 20,
    each: () => {
      const past = wild.position.z - RAIL.z;
      if (forward > 0 && past > 0.1) [ways, forward] = [ways + 1, -1];
      else if (forward < 0 && past < 0) forward = 1;
    },
  });
  assert.ok(ways > 10, `only ${ways} ways out`);
  assert.equal(pushes.length, 1, `${pushes.length} pushes on ${ways} ways out`);
});

test("whoever comes back in gets a push again on the next way out", () => {
  const push = new RailPush();
  const drone = onBalcony();
  assert.equal(fly(drone, { forward: 1 }, { seconds: 2.5, push }).length, 1);
  drone.position.set(1.62, 1.32, 0.95);
  drone.velocity.set(0, 0, 0);
  assert.deepEqual(fly(drone, {}, { seconds: 1, push }), []);
  assert.equal(fly(drone, { forward: 1 }, { seconds: 2.5, push }).length, 1);
});

test("over the rails at its sides the push goes that way", () => {
  for (const side of [-1, 1]) {
    const drone = onBalcony();
    drone.yaw = (-side * Math.PI) / 2;
    const pushes = fly(drone, { forward: 1, boost: true }, { seconds: 2 });
    assert.equal(pushes.length, 1);
    assert.ok(Math.abs(drone.position.z - 0.95) < 0.3, `it left its line to z ${drone.position.z.toFixed(2)}`);
  }
});

test("the autopilot flies over the rail without a push, and the way back to the start ends one", () => {
  assert.deepEqual(fly(onBalcony(), { forward: 1, boost: true }, { seconds: 2, led: true }), []);

  const push = new RailPush();
  const drone = onBalcony();
  fly(drone, { forward: 1, boost: true }, { seconds: 0.7, push });
  assert.ok(drone.push > 0.2, "the push is over too early for this test");
  drone.position.set(1.78, 0.98, -1.62);
  drone.velocity.set(0, 0, 0);
  fly(drone, {}, { seconds: FRAME, push });
  assert.equal(drone.push, 0);
});

test("with twenty pictures a second the push is the same", () => {
  const ways = [1 / 60, 1 / 20].map((frame) => {
    const drone = onBalcony();
    assert.equal(fly(drone, { forward: 1, boost: true }, { seconds: 2, frame }).length, 1);
    return drone.position.z;
  });
  assert.ok(Math.abs(ways[0] - ways[1]) < 0.8, `${ways.map((z) => z.toFixed(1)).join(" and ")} m after two seconds`);
});
