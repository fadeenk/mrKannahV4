// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { BoxGeometry, Vector3, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { AIRSPACE, ROOM, TABLE_TOPS } from "../../../data/office-world.ts";
import { createBall, updateBall, wake, type Ball } from "./ball.ts";
import { Collider } from "./collider.ts";
import { nookSheets } from "./nooks.ts";
import { inTheOpen, kickClicked, kickFrom, kickView } from "./shot.ts";
import { Solids } from "./solids.ts";

const R = 0.11;
const FRAME = 1 / 60;
const [W, H, D] = [ROOM.max[0], ROOM.max[1], -ROOM.min[2]];

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): BufferGeometry =>
  new BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

/** The empty room with its open window, and the balcony with a rail that nothing passes. */
function house(more: BufferGeometry[] = []): Solids {
  const { min, max } = AIRSPACE[1];
  const solids = new Solids();
  solids.add(
    new Collider(
      mergeGeometries([
        box(0, W, -0.1, 0, -D, 0.2),
        box(0, W, 0, H, -D - 0.1, -D),
        box(-0.1, 0, 0, H, -D, 2),
        box(W, W + 0.1, 0, H, -D, 2),
        box(0, min[0], 0, H, 0, 0.2),
        box(max[0], W, 0, H, 0, 0.2),
        box(min[0], max[0], 0, min[1], 0, 0.2),
        box(min[0], max[0], max[1], H, 0, 0.2),
        box(0, W, -0.12, -0.02, 0.2, 1.6),
        box(0, W, 0, 3, 1.6, 1.7),
        ...more,
      ]),
      0.52,
    ),
  );
  return solids;
}

function roll(ball: Ball, seconds: number, among: Solids): void {
  for (let t = 0; t < seconds && !ball.resting; t += FRAME) updateBall(ball, FRAME, among.forBall);
}

test("a click and E bring a ball on the balcony back in through the window", () => {
  const solids = house();
  const eye = new Vector3(1.5, 1.2, -0.6);
  const byE = (ball: Ball): void => {
    const view = kickView(ball, false, solids);
    kickFrom(ball, view ? new Vector3(...view.at) : eye, false, solids);
  };
  const uses: number[] = [];
  for (const act of [(ball: Ball) => kickClicked(ball, eye, solids), byE])
    for (let x = 0.4; x < W - 0.2; x += 0.35)
      for (const z of [0.36, 0.7, 1.1, 1.45]) {
        const ball = createBall(new Vector3(x, R - 0.02, z), R);
        let n = 0;
        while (ball.position.z > 0 && n < 8) {
          n++;
          act(ball);
          roll(ball, 8, solids);
        }
        assert.ok(ball.position.z < 0 && ball.position.y > 0, `from ${x.toFixed(2)}, ${z}: ${ball.position.toArray()}`);
        uses.push(n);
      }
  uses.sort((a, b) => a - b);
  assert.ok(
    uses[Math.floor(uses.length * 0.9)] <= 3,
    `nine of ten took up to ${uses[Math.floor(uses.length * 0.9)]} kicks`,
  );
});

test("in the open a kick goes the way it was asked; in a dead end it finds another", () => {
  const room = house();
  const ball = createBall(new Vector3(2.4, R, -1.4), R);
  kickClicked(ball, new Vector3(1.4, 1.2, -1.4), room);
  assert.ok(ball.velocity.x > 2.5 && Math.abs(ball.velocity.z) < 0.01, `${ball.velocity.toArray()}`);

  // A narrow lane that is open only toward the visitor: a soft kick into it bounces back, but not out of it.
  const lane = house([box(2, 3, 0, 1, -0.75, -0.7), box(2.1, 2.2, 0, 1, -2, -0.7), box(2.55, 2.65, 0, 1, -2, -0.7)]);
  const shut = createBall(new Vector3(2.37, R, -0.88), R);
  kickFrom(shut, new Vector3(2.37, 0.5, -1.5), true, lane);
  let open = false;
  for (let t = 0; t < 6 && !shut.resting; t += FRAME) {
    updateBall(shut, FRAME, lane.forBall);
    open ||= inTheOpen(shut, lane);
  }
  assert.ok(open, `it stays at ${shut.position.toArray()}`);
});

test("the drone waits for the shot where no table top comes between it and its camera", () => {
  const ball = createBall(new Vector3(1.48, R, -1.38), R);
  const [desk] = TABLE_TOPS;
  const free = kickView(ball, false, house());
  const beside = kickView(ball, false, house([box(desk.x0, desk.x1, desk.y - 0.04, desk.y, desk.z0, desk.z1)]));
  assert.ok(free && beside);
  assert.ok(free.at[0] < 1 && beside.at[0] > 1.05, `${free.at} and beside the desk ${beside.at}`);
  assert.equal(beside.yaw, free.yaw, "it leaves the line of the shot");
});

test("no ball stays behind the stool or behind the plant", () => {
  const above = [
    [4.0, 1.4, -0.24],
    [4.2, 1.2, -0.3],
    [4.05, 2.5, -2.78],
    [4.3, 2.4, -2.7],
  ] as const;
  const inside = ({ position: { x, z } }: Ball): boolean => x > 3.9 && (z > -0.37 || z < -2.5);
  const shut = house();
  shut.add(new Collider(nookSheets(), 0.06), "ball");
  for (const [solids, stays] of [
    [shut, false],
    [house(), true],
  ] as const)
    for (const at of above) {
      const ball = createBall(new Vector3(...at), R);
      wake(ball);
      roll(ball, 9, solids);
      assert.equal(inside(ball), stays, `from ${at}: ${ball.position.toArray()}`);
    }
});
