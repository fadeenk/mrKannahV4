// Run with: npm run test:office
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { Vector3 } from "three";
import { confine } from "../../sim/airspace.ts";
import { createBall } from "../../sim/ball.ts";
import type { Collider } from "../../sim/collider.ts";
import { BOOST, CHARGED, createDrone, DRONE_SQUASH, hitBall, look, updateDrone, type Drone, type Pilot } from "../../sim/drone.ts";
import { loadSolid } from "../../use/test-room.ts";
import { PadBoost } from "./landing-boost.ts";
import { NOSE_OUT, OUT, PadFlight, PLATE } from "./landing-flight.ts";
import { BOOST_SECONDS } from "./landing-plan.ts";

const FRAME = 1 / 60;
const IDLE: Pilot = { forward: 0, right: 0, up: 0, boost: false };
const FULL: Pilot = { ...IDLE, forward: 1, boost: true };
/** From the middle of the drone to the tip of a corner rotor, metres. */
const TIP = 0.0865;
/** Its belly may come closer to the plate only over the middle of it. */
const OVER_PLATE = PLATE.y + TIP * DRONE_SQUASH + 0.002;
/** Where the autopilot leaves it: `view` in landing-object.ts. */
const SPOT = { at: new Vector3(PLATE.x, 1.07, -2.16), yaw: 0 };

let room: Collider[] = [];

before(async () => {
  room = await Promise.all(["world", "back", "balcony"].map((name) => loadSolid(`static/models/world/${name}.glb`)));
});

type Track = { drone: Drone; flight: PadFlight; fastest: number; step: (pilot?: Pilot, frame?: number) => void };

/** A drone with the pad's pilot. It fails as soon as a rotor comes near the shelf. */
function start(at = SPOT.at, yaw = SPOT.yaw): Track {
  const drone = createDrone(at, yaw);
  const flight = new PadFlight(drone);
  const probe = new Vector3();
  const last = drone.position.clone();
  const track: Track = {
    drone,
    flight,
    fastest: 0,
    step: (pilot = IDLE, frame = FRAME) => {
      const guided = drone.guide !== null;
      look(drone, 0.01, 0.01);
      updateDrone(drone, pilot, frame, room);
      track.fastest = Math.max(track.fastest, last.distanceTo(drone.position) / frame);
      last.copy(drone.position);
      if (!guided) return;
      probe.copy(drone.position);
      if (Math.hypot(probe.x - PLATE.x, probe.z - PLATE.z) < 0.02) probe.y = Math.max(probe.y, OVER_PLATE);
      for (const solid of room)
        assert.ok(!solid.resolve(probe, TIP, undefined, DRONE_SQUASH), `touches at ${drone.position.toArray().map((v) => v.toFixed(3))}`);
    },
  };
  return track;
}

function until(track: Track, done: () => boolean, most: number, pilot = IDLE): number {
  let t = 0;
  for (; t < most && !done(); t += FRAME) track.step(pilot);
  assert.ok(done(), `not done after ${most} s`);
  return t;
}

const turned = (yaw: number): number => Math.abs(Math.sin((yaw - NOSE_OUT) / 2));

test("the drone lands in about two and a half seconds and then stands level with still rotors", () => {
  const track = start();
  const { drone, flight } = track;
  flight.land();
  const touch = until(track, () => flight.down, 5);
  assert.ok(touch > 2.2 && touch < 2.8, `touched after ${touch.toFixed(2)} s`);
  assert.equal(flight.phase, "landing", "the rotors still turn at the touch");
  assert.ok(track.fastest < 0.9, `a calm way in, not ${track.fastest.toFixed(2)} m/s`);
  const down = until(track, () => flight.phase === "standing", 3);
  assert.ok(down > 0.8 && down < 1.6, `the rotors ran down in ${down.toFixed(2)} s`);
  until(track, () => Math.abs(drone.leanForward) < 0.002, 2);
  assert.equal(drone.rotors, 0);
  assert.ok(turned(drone.yaw) < 1e-3, "the nose looks into the room");
  assert.ok(Math.hypot(drone.position.x - PLATE.x, drone.position.z - PLATE.z) < 1e-6);
  assert.ok(Math.abs(drone.position.y - PLATE.y - 0.0126) < 1e-6);
  const stood = drone.position.clone();
  for (let i = 0; i < 300; i++) track.step(FULL);
  assert.ok(drone.position.distanceTo(stood) < 1e-5, "keys do not push it over the plate");
});

test("it finds its way in from anywhere in front of the bay without touching the shelf", () => {
  for (const x of [2.45, 2.7, PLATE.x, 3.2, 3.45])
    for (const y of [0.7, 1.0, 1.3])
      for (const z of [-2.54, -2.2, -1.9])
        for (const yaw of [0, 0.9, -2.4, 9]) {
          const track = start(new Vector3(x, y, z), yaw);
          track.flight.land();
          until(track, () => track.flight.phase === "standing", 7);
          assert.ok(track.fastest < 1.6, `${track.fastest.toFixed(2)} m/s from ${x} ${y} ${z}`);
        }
});

test("it starts from the pad, leaves the bay and gives the drone back in flight", () => {
  const track = start();
  const { drone, flight } = track;
  flight.land();
  until(track, () => flight.phase === "standing", 5);
  flight.leave();
  assert.equal(flight.phase, "leaving");
  const seconds = until(track, () => drone.guide === null, 4);
  assert.ok(seconds < 2.4, `the visitor waits ${seconds.toFixed(2)} s`);
  assert.equal(flight.phase, "away");
  assert.equal(drone.rotors, 1);
  assert.ok(drone.position.distanceTo(OUT) < 0.04);
  assert.ok(turned(drone.yaw) < 1e-3);
  assert.ok(drone.velocity.z > 1.2 && drone.velocity.z < 1.5, `it flies at ${drone.velocity.z} m/s when the visitor gets it`);
  track.step();
  assert.ok(drone.position.z > OUT.z, "and it flies on");
});

test("a pilot who waits gets it in the bay, high enough to fly out", () => {
  const track = start();
  const { drone, flight } = track;
  flight.stand();
  assert.equal(drone.rotors, 0);
  flight.leave();
  flight.hurried = true;
  const seconds = until(track, () => drone.guide === null, 3);
  assert.ok(seconds < 1.2, `${seconds.toFixed(2)} s`);
  assert.ok(drone.position.y > PLATE.y + 0.13 && drone.position.z < -2.6);
});

test("the visitor can break off at any moment of the way in", () => {
  for (let at = 0.05; at < 3.8; at += 0.12) {
    const track = start();
    track.flight.land();
    for (let t = 0; t < at; t += FRAME) track.step();
    track.flight.leave();
    until(track, () => track.drone.guide === null, 4);
    assert.equal(track.flight.phase, "away");
    assert.equal(track.drone.rotors, 1);
    assert.ok(track.fastest < 1.6, `jumped after ${at.toFixed(2)} s: ${track.fastest.toFixed(2)} m/s`);
  }
});

test("a start again takes the drone from the pad, and it stays where it was put", () => {
  for (const order of ["put", "close"]) {
    const track = start();
    const { drone, flight } = track;
    let taken = 0;
    flight.onTaken = () => taken++;
    flight.stand();
    drone.position.set(1.8, 1, -1.6);
    if (order === "close") flight.leave();
    updateDrone(drone, IDLE, FRAME, room);
    assert.equal(taken, 1);
    assert.equal(flight.phase, "away");
    assert.equal(drone.guide, null);
    assert.equal(drone.rotors, 1);
    assert.ok(drone.position.distanceTo(new Vector3(1.8, 1, -1.6)) < 0.01);
  }
});

test("a ball that bumps into the drone does not push it off its way", () => {
  const track = start();
  const { drone, flight } = track;
  flight.land();
  const ball = createBall(new Vector3(PLATE.x + 0.15, 1.05, -2.2), 0.11);
  let hits = 0;
  until(
    track,
    () => {
      if (hitBall(drone, ball)) hits++;
      return flight.phase === "standing";
    },
    5,
  );
  assert.ok(hits > 0, "they never met");
  track.step();
  assert.ok(Math.hypot(drone.position.x - PLATE.x, drone.position.z - PLATE.z) < 1e-6);
});

/** Top speed along the room at a charge. */
function topSpeed(charge: number): number {
  const drone = createDrone(new Vector3(0, 0, 0), 0);
  drone.charge = charge;
  for (let t = 0; t < 3; t += FRAME) updateDrone(drone, FULL, FRAME, []);
  return drone.velocity.length();
}

test("a full ring makes the boost stronger for 30 seconds, and then it dies away without a jerk", () => {
  assert.ok(CHARGED.speed > 1.3 && BOOST * CHARGED.speed < 4, "stronger, and the room is 4.5 m long");
  assert.ok(Math.abs(topSpeed(0) - BOOST) < 0.01);
  assert.ok(Math.abs(topSpeed(1) - BOOST * CHARGED.speed) < 0.01);

  const boost = new PadBoost();
  const drone = createDrone(new Vector3(0, 0, 0), 0);
  boost.take(1);
  let strong = 0;
  let last = 0;
  let speed = 0;
  let jerk = 0;
  for (let t = 0; t < 40; t += FRAME) {
    boost.update(FRAME, true);
    drone.charge = boost.level;
    updateDrone(drone, FULL, FRAME, []);
    if (boost.level === 1) strong += FRAME;
    assert.ok(Math.abs(boost.level - last) < 0.07, "it comes and goes smoothly");
    last = boost.level;
    if (t > 3) jerk = Math.max(jerk, Math.abs(drone.velocity.length() - speed) / FRAME);
    speed = drone.velocity.length();
  }
  assert.ok(Math.abs(strong - BOOST_SECONDS) < 0.6, `strong for ${strong.toFixed(1)} s`);
  assert.equal(boost.level, 0);
  assert.ok(Math.abs(speed - BOOST) < 0.01, "the usual boost is back");
  assert.ok(jerk < 2, `slows down at ${jerk.toFixed(1)} m/s²`);
});

test("the seconds wait while another pilot has the drone, and a second landing starts them again", () => {
  const boost = new PadBoost();
  boost.take(1);
  for (let t = 0; t < 10; t += FRAME) boost.update(FRAME, false);
  assert.equal(boost.left, BOOST_SECONDS);
  for (let t = 0; t < 12; t += FRAME) boost.update(FRAME, true);
  assert.ok(Math.abs(boost.left - 18) < 0.1);
  boost.take(0.2);
  assert.ok(Math.abs(boost.left - 18) < 0.1, "a short stop takes nothing away");
  boost.take(1);
  assert.equal(boost.left, BOOST_SECONDS);
});

test("at the stronger boost the drone passes through nothing, also at twenty frames a second", () => {
  // Behind the window wall it may be out over the city.
  const inside = (p: Vector3): boolean => p.z > 0 || (p.x > -0.01 && p.x < 4.5 && p.y > -0.01 && p.y < 2.71 && p.z > -2.93);
  const probe = new Vector3();
  let passed = 0;
  for (const frame of [FRAME, 0.05])
    for (let turn = 0; turn < 24; turn++)
      for (const pitch of [-0.9, -0.25, 0, 0.3]) {
        const drone = createDrone(new Vector3(1.8, 1.05, -1.5), (turn / 24) * Math.PI * 2);
        drone.pitch = pitch;
        drone.charge = 1;
        for (let t = 0; t < 2; t += frame) {
          const from = drone.position.clone();
          updateDrone(drone, FULL, frame, room);
          confine(drone.position);
          assert.ok(inside(drone.position), `left the room at ${drone.position.toArray()}`);
          // No solid surface lies between two places of its middle.
          probe.subVectors(drone.position, from);
          const far = probe.length();
          if (far < 1e-6) continue;
          probe.divideScalar(far);
          if (room.some((solid) => solid.cast(from, probe, far) < far - 1e-6)) passed++;
        }
      }
  assert.equal(passed, 0, `went through a surface ${passed} times`);
});

test("a charged hit on the ball is no harder than one with the usual boost", () => {
  const hit = (charge: number): number => {
    const drone = createDrone(new Vector3(0, 0.11, 1.5), 0);
    drone.charge = charge;
    const ball = createBall(new Vector3(0, 0.11, -1.5), 0.11);
    for (let t = 0; t < 3; t += FRAME) {
      updateDrone(drone, FULL, FRAME, []);
      if (hitBall(drone, ball)) return ball.velocity.length();
    }
    return assert.fail("never met the ball");
  };
  const usual = hit(0);
  assert.ok(usual > 2);
  assert.ok(Math.abs(hit(1) - usual) < 0.05, `${hit(1)} against ${usual}`);
});
