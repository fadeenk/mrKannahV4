// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { DoubleSide, Ray, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { Collider } from "../sim/collider.ts";
import { BOOST, createDrone, DRONE_RADIUS, DRONE_SQUASH, updateDrone, type Drone, type Pilot } from "../sim/drone.ts";
import { HousePlan } from "./house-plan.ts";
import { PLOT } from "./quarter-lots.ts";
import { random } from "./random.ts";
import { reachable } from "./reach.ts";
import { OPEN_AIR } from "./sites.ts";

/** A collider of the house with more triangles than this costs too much in each step of the flight. */
const MOST_TOUCHED = 10_000;
const DT = 1 / 60;
/** Past this nothing of the house or its garden is in the way. */
const FREE_Z = 6.2;
const IDLE: Pilot = { forward: 0, right: 0, up: 0, boost: false };

const plan = new HousePlan();
for (const _ of plan.steps());
const touched = reachable(plan.hardFaces());
const solids = [new Collider(touched, 0.52)];
const { min, max } = OPEN_AIR[0];
const low = new Vector3(PLOT.x0 - 1, min[1], min[2]);
const high = new Vector3(PLOT.x1 + 1, max[1], FREE_Z + 1);
const rnd = random(Number(process.env.HOUSE_SEED ?? 20));

/** One step of the flight; the air ends at the plane of our window and over the street. */
function fly(drone: Drone, pilot: Pilot): void {
  updateDrone(drone, pilot, DT, solids);
  drone.position.clamp(low, high);
}

/** Seconds that a visitor needs who only pushes keys at random, a little more often away from the house. */
function secondsOut(drone: Drone): number {
  const pilot = { ...IDLE };
  // It looks at the street, so that `forward` leads away.
  drone.yaw = Math.PI;
  for (let turn = 0; turn < 200; turn++) {
    pilot.forward = Math.sign(rnd() - 0.3);
    pilot.right = Math.sign(rnd() - 0.5) * (rnd() < 0.6 ? 1 : 0);
    pilot.up = Math.sign(rnd() - 0.45) * (rnd() < 0.6 ? 1 : 0);
    pilot.boost = rnd() < 0.4;
    for (let i = 0; i < 36; i++) {
      fly(drone, pilot);
      if (drone.position.z > FREE_Z) return (turn * 36 + i) * DT;
    }
  }
  return Infinity;
}

const ways = Array.from({ length: 31 }, (_, k) => new Vector3(Math.cos(k * 2.4), (k - 15) / 16, Math.sin(k * 2.4)).normalize());
const faces = new MeshBVH(touched.clone());
const ray = new Ray();
/** Whether a place lies outside of walls and troughs: from inside one sees the backs of their faces. */
const inAir = (at: Vector3): boolean => {
  const backs = ways.filter((way) => {
    const hit = faces.raycastFirst(ray.set(at, way), DoubleSide);
    return hit?.face != null && hit.face.normal.dot(way) > 0;
  });
  return backs.length < 2;
};

test("the drone can touch the house at a price that each step of the flight can pay", () => {
  const count = touched.getAttribute("position").count / 3;
  assert.ok(count < MOST_TOUCHED, `${count} triangles`);
});

test("from every place in the air before the house the drone flies out again", () => {
  const stuck: string[] = [];
  let tried = 0;
  for (let n = 0; n < 1100; n++) {
    const at = new Vector3(low.x + rnd() * (high.x - low.x), low.y + rnd() * (high.y - low.y), low.z + rnd() ** 1.6 * (FREE_Z - low.z));
    const drone = createDrone(at.clone(), 0);
    for (let i = 0; i < 30; i++) fly(drone, IDLE);
    if (drone.position.distanceTo(at) > 0.12 || !inAir(drone.position)) continue;
    tried++;
    const from = drone.position.toArray().map((v) => v.toFixed(2)).join(" ");
    if (secondsOut(drone) === Infinity) stuck.push(from);
  }
  assert.ok(tried > 700, `only ${tried} places`);
  assert.deepEqual(stuck, []);
});

test("a drone that a visitor pushes into a corner of the house at full speed comes out again", () => {
  const stuck: string[] = [];
  for (let n = 0; n < 260; n++) {
    const drone = createDrone(new Vector3(low.x + 1 + rnd() * (high.x - low.x - 2), low.y + rnd() * (6 - low.y), FREE_Z), (rnd() - 0.5) * 1.6);
    const into: Pilot = { forward: 1, right: 0, up: 0, boost: true };
    for (let turn = 0; turn < 5; turn++) {
      into.right = Math.sign(rnd() - 0.5);
      into.up = Math.sign(rnd() - 0.6);
      for (let i = 0; i < 40; i++) fly(drone, into);
    }
    const from = drone.position.toArray().map((v) => v.toFixed(2)).join(" ");
    if (secondsOut(drone) === Infinity) stuck.push(from);
    const speed = drone.velocity.length();
    assert.ok(speed < BOOST * 2, `${speed} m/s after ${from}`);
  }
  assert.deepEqual(stuck, []);
});

test("nothing of the house is so thin or so near that the drone stands in it", () => {
  const inside: string[] = [];
  for (let n = 0; n < 900; n++) {
    const drone = createDrone(new Vector3(low.x + rnd() * (high.x - low.x), low.y + rnd() * (high.y - low.y), FREE_Z), 0);
    const into: Pilot = { forward: 1, right: 0, up: 0, boost: rnd() < 0.5 };
    for (let i = 0; i < 150; i++) fly(drone, into);
    // Pushed against a face it may sink in by a hair, not by more.
    const probe = drone.position.clone();
    if (solids[0].resolve(probe, DRONE_RADIUS * 0.8, undefined, DRONE_SQUASH)) inside.push(drone.position.toArray().map((v) => v.toFixed(2)).join(" "));
  }
  assert.deepEqual(inside, []);
});
