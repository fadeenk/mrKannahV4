// Run with: npm run test:office
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { Vector3 } from "three";
import { PLACES } from "../objects/places.ts";
import { createBall, wake } from "../sim/ball.ts";
import { Collider } from "../sim/collider.ts";
import { createDrone, DRONE_RADIUS, DRONE_SQUASH, updateDrone } from "../sim/drone.ts";
import { crossedGoal, netSheets } from "../sim/goal.ts";
import { nookSheets } from "../sim/nooks.ts";
import { inTheOpen, kickClicked } from "../sim/shot.ts";
import { Solids } from "../sim/solids.ts";
import { dice, FRAME, R, roll } from "../sim/test-corner.ts";
import { AirRoutes } from "../use/air-route.ts";
import { loadSolid } from "../use/test-room.ts";
import { HULL, placeIsFree, standSolid, TROPHY } from "./trophy-place.ts";

/** The room as the page loads it, with the trophy in it. */
const room = new Solids();

before(async () => {
  for (const file of ["world", "back"]) room.add(await loadSolid(`static/models/world/${file}.glb`));
  for (const sheets of [netSheets(), nookSheets()]) room.add(new Collider(sheets, 0.06), "ball");
});

const place = (p: Vector3): string => p.toArray().map((v) => v.toFixed(2)).join(", ");

test("nothing of the room touches the trophy, and the floor carries it", () => {
  for (const [r, y] of HULL)
    for (let turn = 0; turn < Math.PI * 2; turn += 0.13) {
      const at = new Vector3(TROPHY.x + Math.sin(turn) * r, Math.max(y, 0.006), TROPHY.z + Math.cos(turn) * r);
      const hit = [...room.forDrone, ...room.forBall.slice(-2)].some((solid) => solid.resolve(at.clone(), 0.005));
      assert.ok(!hit, `something is at ${place(at)}`);
    }
  const floor = room.cast(new Vector3(TROPHY.x, 0.5, TROPHY.z), new Vector3(0, -1, 0), 1);
  assert.ok(Math.abs(floor - 0.5) < 0.002, `the floor is ${0.5 - floor} m high there`);
});

test("beside the real furniture a ball comes to rest where the visitor gets it back", () => {
  const withTrophy = standSolid(room);
  const between = dice(23);
  for (let n = 0; n < 260; n++) {
    const ball = createBall(new Vector3(between(2.95, 3.6), between(0.13, 1.2), between(-0.8, -0.14)), R);
    if (!placeIsFree({ ball: ball.position }) || room.forBall.some((s) => s.resolve(ball.position.clone(), R + 0.002))) continue;
    // Not from inside of a closed piece of furniture: its walls are only surfaces.
    if (room.cast(ball.position, new Vector3(0, 1, 0), 1.2) < 1.2) continue;
    ball.velocity.set(between(-3, 3), between(-2, 1), between(-1, 3));
    wake(ball);
    const start = `${place(ball.position)} at ${place(ball.velocity)}`;
    roll(ball, 14, room);
    if (crossedGoal(ball.position, R) || inTheOpen(ball, room)) continue;
    const from = createBall(ball.position, R);
    let open = false;
    for (let k = 0; k < 4 && !open; k++) {
      kickClicked(from, from.position.clone().add(new Vector3(-0.3, 0.6, -0.8)), room);
      roll(from, 4, room, () => (open ||= crossedGoal(from.position, R) || inTheOpen(from, room)));
    }
    assert.ok(open, `from ${start} it stays at ${place(ball.position)}`);
  }
  withTrophy();
});

test("the drone gets away from the trophy, and finds every place from there", () => {
  const withTrophy = standSolid(room);
  const air = new AirRoutes(room);
  const between = dice(4);
  for (let n = 0; n < 60; n++) {
    const from = new Vector3(TROPHY.x + between(-0.35, 0.1), between(0.05, 0.7), TROPHY.z - between(0.15, 0.5));
    if (room.forDrone.some((s) => s.resolve(from.clone(), DRONE_RADIUS, undefined, DRONE_SQUASH))) continue;
    const drone = createDrone(from, Math.atan2(from.x - TROPHY.x, from.z - TROPHY.z));
    const fly = (seconds: number, forward: number): void => {
      for (let t = 0; t < seconds; t += FRAME) updateDrone(drone, { forward, right: 0, up: 0, boost: forward > 0 }, FRAME, room.forDrone);
    };
    fly(1.5, 1);
    const { complete } = air.find(drone.position, new Vector3(...PLACES[n % PLACES.length].view.at));
    assert.ok(complete, `no way to ${PLACES[n % PLACES.length].id} from ${place(drone.position)}`);
    const held = drone.position.clone();
    fly(1.2, -1);
    assert.ok(drone.position.distanceTo(held) > 0.3, `from ${place(from)} it hangs at ${place(drone.position)}`);
  }
  withTrophy();
});
