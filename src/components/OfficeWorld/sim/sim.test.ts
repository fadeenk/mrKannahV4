// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { BoxGeometry, Vector3, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { createBall, kick, updateBall, wake } from "./ball.ts";
import { Collider } from "./collider.ts";
import { createDrone, DRONE_RADIUS, DRONE_SQUASH, hitBall, updateDrone, type Pilot } from "./drone.ts";
import { Signals } from "./signals.ts";

const FRAME = 1 / 60;
const IDLE: Pilot = { forward: 0, right: 0, up: 0, boost: false };

function slab(w: number, h: number, d: number, x: number, y: number, z: number): BufferGeometry {
  return new BoxGeometry(w, h, d).translate(x, y, z);
}

/** A 4 m floor whose top is at y = 0, with a wall whose face is at x = -1. */
function room(): Collider {
  return new Collider(mergeGeometries([slab(4, 0.2, 4, 0, -0.1, 0), slab(0.2, 2, 4, -1.1, 1, 0)]));
}

function run(seconds: number, step: () => void): void {
  for (let t = 0; t < seconds; t += FRAME) step();
}

test("a dropped ball bounces, then rests on the floor", () => {
  const world = [room()];
  const ball = createBall(new Vector3(0.5, 0.8, 0), 0.11);
  wake(ball);
  let highestAfterBounce = 0;
  let bounced = false;
  run(6, () => {
    updateBall(ball, FRAME, world);
    if (ball.impact > 1) bounced = true;
    if (bounced) highestAfterBounce = Math.max(highestAfterBounce, ball.position.y);
  });
  assert.ok(bounced);
  assert.ok(highestAfterBounce > 0.2 && highestAfterBounce < 0.6, `rebound to ${highestAfterBounce}`);
  assert.equal(ball.resting, true);
  assert.ok(Math.abs(ball.position.y - 0.11) < 0.002, `rests at ${ball.position.y}`);
});

test("a kicked ball rolls without sliding and bounces off the wall", () => {
  const world = [room()];
  const ball = createBall(new Vector3(0.5, 0.11, 0), 0.11);
  kick(ball, new Vector3(1, 0.11, 0));
  let furthest = ball.position.x;
  run(1.2, () => {
    updateBall(ball, FRAME, world);
    furthest = Math.min(furthest, ball.position.x);
  });
  assert.ok(furthest > -1 + 0.11 - 0.002, `went through the wall: ${furthest}`);
  assert.ok(ball.position.x > furthest + 0.05, "did not come back off the wall");
  run(3, () => updateBall(ball, FRAME, world));
  if (!ball.resting) assert.ok(Math.abs(Math.abs(ball.spin.z) * 0.11 - Math.abs(ball.velocity.x)) < 0.05);
});

test("the drone reaches cruise speed, stops, and cannot pass a wall at boost", () => {
  const world = [room()];
  const drone = createDrone(new Vector3(1.2, 0.6, 0), Math.PI / 2);
  run(1, () => updateDrone(drone, { ...IDLE, forward: 1 }, FRAME, world));
  assert.ok(drone.velocity.x < -0.9 && drone.velocity.x > -1.1, `cruise ${drone.velocity.x}`);
  run(3, () => updateDrone(drone, { ...IDLE, forward: 1, boost: true }, FRAME, world));
  assert.ok(drone.position.x > -1 + DRONE_RADIUS - 0.003, `in the wall at ${drone.position.x}`);
  run(1.5, () => updateDrone(drone, IDLE, FRAME, world));
  assert.ok(drone.velocity.length() < 0.02);
});

test("the flat drone fits a gap lower than its width", () => {
  const gap = DRONE_RADIUS * 2 * DRONE_SQUASH + 0.03;
  assert.ok(gap < DRONE_RADIUS * 2);
  const world = [new Collider(mergeGeometries([slab(1, 0.2, 1, 0, -0.1, 0), slab(1, 0.2, 1, 0, gap + 0.1, 0)]))];
  const drone = createDrone(new Vector3(0.9, gap / 2, 0), Math.PI / 2);
  run(2.2, () => updateDrone(drone, { ...IDLE, forward: 1 }, FRAME, world));
  assert.ok(drone.position.x < -0.6, `stuck at ${drone.position.x}`);
});

function fly(boost: boolean): { ball: number; drone: number; boosted: boolean } {
  const world = [new Collider(slab(8, 0.2, 8, 0, -0.1, 0), 0.5)];
  const ball = createBall(new Vector3(0, 0.11, 0), 0.11);
  const drone = createDrone(new Vector3(1.4, 0.11, 0), Math.PI / 2);
  let fastest = 0;
  let after = 0;
  let boosted = false;
  let hit = false;
  run(2, () => {
    updateDrone(drone, hit ? IDLE : { ...IDLE, forward: 1, boost }, FRAME, world);
    const result = hitBall(drone, ball);
    if (result && !hit) {
      hit = true;
      boosted = result.boosted;
      after = drone.velocity.x;
    }
    updateBall(ball, FRAME, world);
    fastest = Math.max(fastest, ball.velocity.length());
  });
  assert.ok(hit, "never touched the ball");
  return { ball: fastest, drone: after, boosted };
}

test("flying into the ball rolls it; boost sends it flying and knocks the drone back", () => {
  const soft = fly(false);
  const hard = fly(true);
  assert.equal(soft.boosted, false);
  assert.equal(hard.boosted, true);
  assert.ok(soft.ball > 0.25 && soft.ball < 1.2, `rolled at ${soft.ball}`);
  assert.ok(hard.ball > 3, `flew at ${hard.ball}`);
  assert.ok(hard.drone > 0, `drone kept going at ${hard.drone}`);
});

test("a ball that two edges hold over the floor comes to rest there", () => {
  const world = [new Collider(mergeGeometries([slab(1, 0.5, 1, -0.59, 0.25, 0), slab(1, 0.5, 1, 0.59, 0.25, 0)]))];
  for (let x = -0.02; x <= 0.02; x += 0.005) {
    const ball = createBall(new Vector3(x, 0.68, 0), 0.11);
    ball.velocity.z = 0.2;
    wake(ball);
    run(12, () => updateBall(ball, FRAME, world));
    assert.ok(ball.position.y > 0.45 && Math.abs(ball.position.x) < 0.02, `it lies at ${ball.position.toArray()}`);
    assert.equal(ball.resting, true, `from ${x.toFixed(2)} it never rests`);
  }
});

test("a listener that throws stops neither the sender nor the other listeners", (t) => {
  const warn = t.mock.method(console, "warn", () => undefined);
  const signals = new Signals();
  const heard: number[] = [];
  signals.on("bump", () => {
    throw new Error("a test");
  });
  signals.on("bump", (speed) => heard.push(speed));
  signals.emit("bump", 2);
  assert.deepEqual(heard, [2]);
  assert.equal(warn.mock.callCount(), 1);
});

test("who only overhears a request does not take it from the one that answers", async () => {
  const signals = new Signals();
  const heard: string[] = [];
  const stop = signals.overhear("askPlace", (id) => heard.push(`overheard ${id}`));
  signals.emit("askPlace", "books");
  signals.on("askPlace", (id) => heard.push(`place ${id}`));
  await Promise.resolve();
  assert.deepEqual(heard, ["overheard books", "place books"]);
  stop();
  signals.emit("askPlace", "onair");
  assert.deepEqual(heard.slice(2), ["place onair"]);
});

test("the last request made before anything listens is kept for the first listener", async () => {
  const signals = new Signals();
  const heard: string[] = [];
  signals.emit("askPlace", "contact");
  signals.emit("askUse", "deck");
  signals.on("askUse", (id) => heard.push(`use ${id}`));
  signals.on("askPlace", (id) => heard.push(`place ${id}`));
  assert.equal(heard.length, 0, "the listener's owner is not complete yet");
  await Promise.resolve();
  assert.deepEqual(heard, ["use deck"]);

  signals.emit("goal", 1);
  signals.on("goal", (count) => heard.push(`goal ${count}`));
  await Promise.resolve();
  assert.deepEqual(heard, ["use deck"], "news is not a request, so it does not wait");
});
