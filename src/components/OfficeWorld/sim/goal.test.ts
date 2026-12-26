// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Float32BufferAttribute, Vector3 } from "three";
import { createBall, wake, type Ball } from "./ball.ts";
import { createDrone, updateDrone, type Pilot } from "./drone.ts";
import { aimFrom, crossedGoal, GOAL, leftGoal, netSheets, touchesNet, wayOut } from "./goal.ts";
import { inTheOpen, kickClicked, kickFrom, kickView, shotWay } from "./shot.ts";
import type { Solids } from "./solids.ts";
import { corner, dice, FRAME, HOME, LEFT, onTop, R, RIGHT, roll, thrown } from "./test-corner.ts";

const solids = corner();

test("a goal counts once the whole ball is over the line, between the posts and under the bar", () => {
  const line = GOAL.mouthZ;
  assert.equal(crossedGoal(new Vector3(GOAL.x, R, line + R + 0.01), R), true);
  assert.equal(crossedGoal(new Vector3(GOAL.x, R, line + R - 0.03), R), false);
  for (const side of [-1, 1])
    assert.equal(crossedGoal(new Vector3(GOAL.x + side * GOAL.width * 0.6, R, line + R + 0.01), R), false, "beside it");
  assert.equal(crossedGoal(new Vector3(GOAL.x, GOAL.height + R + 0.05, line + R + 0.01), R), false, "on the net");
  assert.equal(leftGoal(new Vector3(GOAL.x, R, line - R + 0.03), R), false);
  assert.equal(leftGoal(new Vector3(GOAL.x, R, line - R - 0.01), R), true);
});

test("a shot between the posts goes in and stays off the wall; one at a post or at the bar comes back", () => {
  const shoot = (x: number, y: number, up: number): { ball: Ball; scored: boolean; deepest: number } => {
    const ball = thrown([x, y, -1.2], [0, up, 4]);
    let scored = false;
    let deepest = -Infinity;
    roll(ball, 1.5, solids, () => {
      scored ||= crossedGoal(ball.position, R);
      deepest = Math.max(deepest, ball.position.z);
    });
    return { ball, scored, deepest };
  };
  for (const x of [LEFT + 0.14, GOAL.x, RIGHT - 0.14]) {
    const { scored, deepest, ball } = shoot(x, R, 0);
    assert.ok(scored, `no goal at x ${x}`);
    assert.ok(deepest < -R - 0.02, `on the wall at ${deepest}`);
    assert.ok(!leftGoal(ball.position, R), "the net threw it back out");
  }
  for (const x of [LEFT, RIGHT]) {
    const { scored, ball } = shoot(x, R, 0);
    assert.ok(!scored, `through the post at x ${x}`);
    assert.ok(ball.position.z < GOAL.mouthZ - R, "it stuck to the post");
  }
  assert.ok(!shoot(GOAL.x, GOAL.height, 0.8).scored, "through the bar");
});

test("the net swings from a ball that touches it, inside and outside, and not from one in front", () => {
  assert.ok(touchesNet(new Vector3(GOAL.x, R, -0.17), R), "the back");
  assert.ok(touchesNet(new Vector3(LEFT + R, R, -0.25), R), "a side from inside");
  assert.ok(touchesNet(new Vector3(RIGHT + R, R, -0.3), R), "a side from outside");
  assert.ok(touchesNet(new Vector3(GOAL.x, 0.59, -0.2), R), "the top");
  assert.ok(!touchesNet(new Vector3(GOAL.x, R, -0.3), R), "in the middle of the goal");
  assert.ok(!touchesNet(new Vector3(GOAL.x, R, GOAL.mouthZ - 0.05), R), "in the mouth");
  assert.ok(!touchesNet(new Vector3(GOAL.x, 1, -0.2), R), "over it");
});

test("a ball that lands on the goal or on a gap beside it rolls back into the room", () => {
  const stays = (among: Solids): string[] => {
    const found: string[] = [];
    for (let x = 2.04; x <= 3.36; x += 0.06)
      for (let z = -0.42; z <= -0.12; z += 0.06) {
        const ball = thrown([x, 0.8, z], [0, 0, 0]);
        roll(ball, 9, among);
        if (onTop(ball) || !ball.resting)
          found.push(
            ball.position
              .toArray()
              .map((v) => v.toFixed(2))
              .join(", "),
          );
      }
    return found;
  };
  assert.deepEqual(stays(solids), []);
  // The gaps are what this is about: without the slopes in them the ball lies there for good.
  const sheets = netSheets();
  const p = sheets.getAttribute("position").array;
  const inGap = (i: number): boolean => [0, 3, 6].some((v) => p[i + v] < LEFT - 0.01 || p[i + v] > RIGHT + 0.01);
  const bare: number[] = [];
  for (let i = 0; i < p.length; i += 9) if (!inGap(i)) bare.push(...p.slice(i, i + 9));
  sheets.setAttribute("position", new Float32BufferAttribute(bare, 3));
  assert.ok(stays(corner(sheets)).length > 5);
});

test("the ball rolls out of the net between the posts, from every place in it, and back to the rug", () => {
  for (let x = LEFT + R + 0.01; x <= RIGHT - R; x += 0.05)
    for (const z of [-0.17, -0.26, -0.4]) {
      const ball = createBall(new Vector3(x, R, z), R);
      wayOut(ball.position, HOME, ball.velocity);
      wake(ball);
      roll(ball, 8, solids);
      const { position } = ball;
      const far = position.distanceTo(HOME);
      assert.ok(
        leftGoal(position, R),
        `from ${x.toFixed(2)}, ${z} it stays at ${position.x.toFixed(2)}, ${position.z.toFixed(2)}`,
      );
      assert.ok(far < 1.3, `from ${x.toFixed(2)}, ${z} it ends ${far.toFixed(2)} m from the rug`);
    }
});

test("the shot goes in from the rug and from most of the floor before the goal", () => {
  const score = (at: Vector3): boolean => {
    const ball = createBall(at, R);
    const view = kickView(ball, false, solids);
    assert.ok(view, "no place for the drone");
    // Straight behind the ball, in line with the shot.
    const away = Math.atan2(at.x - view.at[0], at.z - view.at[2]);
    assert.ok(Math.abs(away - shotWay(ball)) < 0.01, `the drone stands ${away - shotWay(ball)} rad beside the line`);
    let scored = false;
    kickFrom(ball, new Vector3(...view.at).add(new Vector3(0.1, 0, -0.08)), false, solids);
    roll(ball, 4, solids, () => (scored ||= crossedGoal(ball.position, R)));
    return scored;
  };
  assert.ok(score(HOME), "from where the ball starts");
  let goals = 0;
  let shots = 0;
  for (let x = 1.6; x <= 3.2; x += 0.2)
    for (let z = -1.9; z <= -0.9; z += 0.2) {
      shots++;
      if (score(new Vector3(x, R, z))) goals++;
    }
  assert.ok(goals > shots * 0.9, `${goals} of ${shots}`);
});

test("a ball beside the goal is sent to the open floor before it", () => {
  const out = new Vector3();
  for (const x of [1.2, 2.1, 3.17, 4.3]) {
    aimFrom(new Vector3(x, R, -0.52), R, out);
    assert.ok(out.z < -1 && Math.abs(out.x - GOAL.x) < 0.5, `at x ${x} it aims at ${out.toArray()}`);
  }
});

test("the drone flies into the goal and out again", () => {
  const drone = createDrone(new Vector3(GOAL.x, 0.2, -1), Math.PI);
  const fly = (pilot: Partial<Pilot>): void => {
    for (let t = 0; t < 1.6; t += FRAME)
      updateDrone(drone, { forward: 0, right: 0, up: 0, boost: false, ...pilot }, FRAME, solids.forDrone);
  };
  fly({ forward: 1 });
  assert.ok(drone.position.z > -0.12, `stopped at ${drone.position.z}`);
  fly({ forward: -1 });
  assert.ok(drone.position.z < -0.8, `stuck at ${drone.position.z}`);
});

test("5,000 random balls all come to rest, and a click and E free each one that lies in a corner", () => {
  const between = dice(7);
  const free = (ball: Ball, act: (copy: Ball) => void): boolean => {
    // The first kick may leave it in the next corner.
    let from = ball;
    for (let n = 0; n < 4; n++) {
      const copy = createBall(from.position, R);
      act(copy);
      let open = false;
      roll(copy, 4, solids, () => (open ||= crossedGoal(copy.position, R) || inTheOpen(copy, solids)));
      if (open) return true;
      from = copy;
    }
    return false;
  };
  let cornered = 0;
  for (let n = 0; n < 5000; n++) {
    const ball = createBall(new Vector3(between(2, 3.3), between(0.13, 1), between(-1, -0.13)), R);
    const way = between(0, Math.PI * 2);
    const speed = between(0, 1) ** 2 * 6;
    ball.velocity.set(Math.sin(way) * speed, between(-2, 2), Math.cos(way) * speed);
    ball.spin.set(between(-30, 30), between(-30, 30), between(-30, 30));
    // Not from inside something: what is solid there is only a surface.
    if (solids.forBall.some((solid) => solid.resolve(ball.position.clone(), R + 0.002))) continue;
    wake(ball);
    const start = `${ball.position.toArray()} at ${ball.velocity.toArray()}`;
    roll(ball, 14, solids);
    if (crossedGoal(ball.position, R)) continue;
    const where = ball.position
      .toArray()
      .map((v) => v.toFixed(2))
      .join(", ");
    assert.ok(ball.resting, `never rests: from ${start}, now ${where}`);
    assert.ok(!onTop(ball), `lies on the goal at ${where}`);
    if (inTheOpen(ball, solids) || n % 10 > 0) continue;
    cornered++;
    const eye = ball.position.clone().add(new Vector3(between(-0.6, 0.6), 0.6, -0.8));
    assert.ok(
      free(ball, (copy) => kickClicked(copy, eye, solids)),
      `a click leaves it at ${where}`,
    );
    const byE = (copy: Ball): void => {
      const view = kickView(copy, false, solids);
      kickFrom(copy, view ? new Vector3(...view.at) : eye, false, solids);
    };
    assert.ok(free(ball, byE), `E leaves it at ${where}`);
  }
  assert.ok(cornered > 50, `only ${cornered} lay in a corner`);
});
