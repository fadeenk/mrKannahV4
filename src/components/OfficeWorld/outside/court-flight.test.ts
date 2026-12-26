// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Ray, Vector3 } from "three";
import { MeshBVH } from "three-mesh-bvh";
import { Collider } from "../sim/collider.ts";
import { createDrone, DRONE_RADIUS, DRONE_SQUASH, look, updateDrone, type Drone, type Pilot } from "../sim/drone.ts";
import { drawnGeometry, solidGeometry } from "./court-geometry.ts";
import { CourtPlan, INDOORS } from "./court-plan.ts";
import { PART } from "./court-writer.ts";
import { STREET_Y } from "./layout.ts";
import { random } from "./random.ts";
import { reachable } from "./reach.ts";
import { OPEN_AIR } from "./sites.ts";

const FRAME = 1 / 60;
const plan = new CourtPlan().build();
const solid = new Collider(reachable(solidGeometry(plan.w.solids)), 0.52);
const drawn = drawnGeometry(plan.w.drawn);
const [corners, info] = [drawn.getAttribute("position"), drawn.getAttribute("info")];
const seen = new MeshBVH(drawn);
const { min, max } = OPEN_AIR[2];
/** Over every wall and tree of the patio, between the roofs. From here the way up is free. */
const OPEN = STREET_Y + 15.6;

const say = (p: Vector3): string => `${p.x.toFixed(2)}, ${(p.y - STREET_Y).toFixed(2)}, ${p.z.toFixed(2)}`;
const still: Pilot = { forward: 0, right: 0, up: 0, boost: false };

/** The page keeps the drone inside the open air. */
function confine({ position, velocity }: Drone): void {
  for (const [axis, k] of (["x", "y", "z"] as const).entries()) {
    const kept = Math.min(axis === 1 ? 8 : max[axis], Math.max(min[axis], position[k]));
    if (kept !== position[k]) velocity[k] = 0;
    position[k] = kept;
  }
}

function fly(drone: Drone, pilot: Pilot): void {
  updateDrone(drone, pilot, FRAME, [solid]);
  confine(drone);
}

const touches = (at: Vector3, radius: number): boolean => solid.resolve(at.clone(), radius, undefined, DRONE_SQUASH);

/** `behind` is how far behind the face of the wall: the panes lie 0.3 m deep in some of them. */
const isIndoors = ({ x, y, z }: Vector3, behind = 0): boolean =>
  INDOORS.some((room) => x > room.x[0] + behind && x < room.x[1] - behind && z > room.z[0] + behind && z < room.z[1] - behind && y - STREET_Y > room.y[0] && y - STREET_Y < room.y[1]);

const [ray, a, b, c] = [new Ray(), new Vector3(), new Vector3(), new Vector3()];
/** Inside a wall, a pier or a roof one sees most faces from behind. */
function isInStone(at: Vector3): boolean {
  let behind = 0;
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
    ray.origin.copy(at);
    ray.direction.set(x, y, z);
    const hit = seen.raycastFirst(ray, 2);
    if (!hit?.face) continue;
    a.fromBufferAttribute(corners, hit.face.a);
    b.fromBufferAttribute(corners, hit.face.b).sub(a);
    b.cross(c.fromBufferAttribute(corners, hit.face.c).sub(a)).normalize();
    // Loose leaves are leaning sheets with two good sides; a hedge is a box.
    const isLevel = Math.max(Math.abs(b.x), Math.abs(b.y), Math.abs(b.z)) > 0.999;
    if (Math.round(info.getX(hit.face.a) * 255) === PART.leaves && !isLevel) continue;
    if (b.dot(ray.direction) > 0) behind++;
  }
  return behind > 2;
}

/** Free places on the site: anywhere in its air, close over whatever lies below, and close to a wall. */
function starts(many: number, seed: number): Vector3[] {
  const rnd = random(seed);
  const found: Vector3[] = [];
  const [down, side] = [new Vector3(0, -1, 0), new Vector3()];
  while (found.length < many) {
    const at = new Vector3(min[0] + rnd() * (max[0] - min[0]), STREET_Y + 0.4 + rnd() ** 1.6 * 14, min[2] + rnd() * (max[2] - min[2]));
    if (isIndoors(at)) continue;
    const kind = found.length % 3;
    if (kind === 1) at.y -= solid.cast(at, down, 20) - 0.05;
    if (kind === 2) {
      const a = rnd() * Math.PI * 2;
      side.set(Math.cos(a), 0, Math.sin(a));
      const far = solid.cast(at, side, 12);
      if (far < 12) at.addScaledVector(side, far - DRONE_RADIUS * 1.15);
    }
    if (at.y < STREET_Y + 0.4) at.y = STREET_Y + 0.4;
    if (at.x > min[0] && at.x < max[0] && at.z > min[2] && at.z < max[2] && !isIndoors(at) && !touches(at, DRONE_RADIUS) && !isInStone(at)) found.push(at);
  }
  return found;
}

/** Metres between the places that a way out is looked for in. */
const CELL = 0.16;
/** A way out as a visitor finds it, from place to place, always trying the highest first. Null when there is none. */
function wayOut(from: Vector3): Vector3[] | null {
  const at = (i: number, j: number, k: number): Vector3 => new Vector3(from.x + i * CELL, from.y + j * CELL, from.z + k * CELL);
  const fits = (p: Vector3): boolean => p.x > min[0] && p.x < max[0] && p.z > min[2] && p.z < max[2] && p.y > STREET_Y + 0.35 && !touches(p, DRONE_RADIUS);
  type Place = { i: number; j: number; k: number; before: Place | null; far: number };
  // By height, and by how far the way is: the visitor turns round when it does not go up.
  const open: Place[][] = [];
  const add = (place: Place): void => void (open[Math.max(0, Math.round(200 - place.j + place.far * 0.35))] ??= []).push(place);
  add({ i: 0, j: 0, k: 0, before: null, far: 0 });
  const known = new Set(["0 0 0"]);
  const middle = new Vector3();
  for (let looked = 0; looked < 200000; looked++) {
    const next = open.find((places) => places?.length)?.pop();
    if (!next) return null;
    const here = at(next.i, next.j, next.k);
    if (here.y > OPEN) {
      const way: Vector3[] = [];
      for (let place: Place | null = next; place; place = place.before) way.unshift(at(place.i, place.j, place.k));
      return way;
    }
    for (const [i, j, k] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]]) {
      const place = { i: next.i + i, j: next.j + j, k: next.k + k, before: next, far: next.far + 1 };
      const name = `${place.i} ${place.j} ${place.k}`;
      if (known.has(name)) continue;
      known.add(name);
      const there = at(place.i, place.j, place.k);
      // The flat body would step over a thin sheet on its way up or down.
      if (fits(there) && [0.25, 0.5, 0.75].every((share) => fits(middle.lerpVectors(here, there, share)))) add(place);
    }
  }
  return null;
}

/** Flies that way with the keys of a visitor, who looks for a new one after hanging at a corner. */
function getsOut(drone: Drone): boolean {
  let way = wayOut(drone.position);
  const to = new Vector3();
  let [next, waits] = [0, 0];
  for (let t = 0; t < 120 && way; t += FRAME) {
    if (drone.position.y > OPEN - 0.2) return true;
    waits += FRAME;
    while (next < way.length - 1 && drone.position.distanceTo(way[next]) < CELL * 0.8) [next, waits] = [next + 1, 0];
    if (waits > 3) {
      way = wayOut(drone.position);
      [next, waits] = [0, 0];
      continue;
    }
    to.subVectors(way[next], drone.position).multiplyScalar(6);
    const flat = Math.min(1, Math.hypot(to.x, to.z));
    drone.yaw = Math.atan2(-to.x, -to.z);
    drone.pitch = 0;
    fly(drone, { forward: flat, right: 0, up: Math.max(-1, Math.min(1, to.y)), boost: false });
  }
  return false;
}

test("from every free place on the site a visitor flies out into the open air", () => {
  const stuck = starts(600, 31).filter((at) => !getsOut(createDrone(at, 0)));
  assert.ok(stuck.length === 0, `${stuck.length} do not: ${stuck.slice(0, 8).map(say).join("; ")}`);
});

test("pushed about at random for a minute, the drone gets into no house and still finds out", () => {
  const rnd = random(11);
  for (const at of starts(45, 8)) {
    const drone = createDrone(at, rnd() * 6.283);
    const pilot = { ...still };
    let left = 0;
    const turn = { yaw: 0, pitch: 0 };
    for (let t = 0; t < 60; t += FRAME) {
      left -= FRAME;
      if (left <= 0) {
        left = 0.3 + rnd() * 2;
        // Mostly ahead and down, into whatever stands there.
        Object.assign(pilot, { forward: rnd() * 1.6 - 0.4, right: rnd() * 1.4 - 0.7, up: rnd() * 1.6 - 1.1, boost: rnd() < 0.5 });
        Object.assign(turn, { yaw: (rnd() - 0.5) * 3, pitch: (rnd() - 0.5) * 1.2 });
      }
      look(drone, turn.yaw * FRAME, turn.pitch * FRAME);
      fly(drone, pilot);
      if (isIndoors(drone.position, 0.28)) assert.fail(`from ${say(at)} it got into a house at ${say(drone.position)}`);
    }
    const end = say(drone.position);
    assert.ok(getsOut(drone), `from ${say(at)} it ended at ${end}`);
  }
});

test("wherever it gets to and hardly fits, it can turn back", () => {
  const [side, up] = [new Vector3(), new Vector3(0, 1, 0)];
  // Less than half a metre between two sides that face each other.
  const isTight = (at: Vector3): boolean =>
    [0, 1, 2, 3].some((k) => {
      side.set(Math.cos((k * Math.PI) / 4), 0, Math.sin((k * Math.PI) / 4));
      return solid.cast(at, side, 0.5) + solid.cast(at, side.negate(), 0.5) < 0.5;
    }) || solid.cast(at, up, 0.4) + solid.cast(at, side.set(0, -1, 0), 0.4) < 0.4;
  // What no way leads to is the inside of a bench, a hedge or a basin.
  const narrow = starts(8000, 77).filter((at) => isTight(at) && wayOut(at));
  assert.ok(narrow.length > 20, `only ${narrow.length} narrow places`);
  const stuck = narrow.filter((at) => !getsOut(createDrone(at, 0)));
  if (process.env.COURT_HOLES) console.log("narrow places", narrow.length, "stuck", stuck.map(say).join("; "));
  assert.ok(stuck.length === 0, `${stuck.length} of ${narrow.length}: ${stuck.slice(0, 8).map(say).join("; ")}`);
});
