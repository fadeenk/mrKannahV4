// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Vector3 } from "three";
import { createBall, wake, type Ball } from "../sim/ball.ts";
import { createDrone, updateDrone, type Pilot } from "../sim/drone.ts";
import { crossedGoal, GOAL, wayOut } from "../sim/goal.ts";
import { inTheOpen, kickClicked, kickFrom, kickView } from "../sim/shot.ts";
import type { Solids } from "../sim/solids.ts";
import { corner, dice, FRAME, HOME, onTop, R, RIGHT, roll, thrown } from "../sim/test-corner.ts";
import { HULL, LID, placeIsFree, standSolid, TROPHY } from "./trophy-place.ts";

const without = corner();
const withTrophy = corner();
standSolid(withTrophy);

/** On the trophy, or held by it and what stands around it. */
const onTrophy = ({ position: { x, y, z } }: Ball): boolean => onTop({ position: new Vector3(x, y, z) } as Ball) || (x > RIGHT && x < 3.36 && z > -0.36 && y > 0.13);
/** In the table on the riser: what is solid there is only a surface, so nobody starts inside. */
const inTable = ({ x, y, z }: Vector3): boolean => x > 3.34 && x < 3.87 && y < 0.645 && z > -0.412 && z < -0.128;
const place = ({ x, y, z }: Vector3): string => [x, y, z].map((v) => v.toFixed(2)).join(", ");

test("it stands between the goal and the riser, behind the line of the goal", () => {
  const wide = Math.max(...HULL.map(([r]) => r));
  const foot = HULL[0][0];
  assert.ok(TROPHY.x - wide > RIGHT + GOAL.bar, "it touches the post or the net");
  assert.ok(TROPHY.x + foot < 3.28 - 0.01, "its foot stands on the riser");
  assert.ok(TROPHY.x + wide < 3.341 - 0.03, "it touches the table on the riser");
  assert.ok(TROPHY.z - wide > GOAL.mouthZ + 0.03, "it stands before the line");
  assert.ok(TROPHY.z + wide < -0.1 - 0.05, "it touches the curtain");
});

test("what the ball meets hides the trophy as a whole, so no ball touches the trophy itself", () => {
  const [[backZ, backY], [frontZ, frontY]] = LID[2];
  for (const [r, y] of HULL)
    for (const z of [TROPHY.z - r, TROPHY.z + r]) {
      assert.ok(z > frontZ, `at ${y} it stands ${frontZ - z} m before the sheet`);
      assert.ok(y < backY + ((frontY - backY) * (z - backZ)) / (frontZ - backZ), `at ${y} it stands over the lid`);
    }
});

/** Every place of the ball from a shot until it lies still, with its way out of the net. */
function visit(ball: Ball, solids: Solids): { path: number[]; scored: boolean } {
  const path: number[] = [];
  let scored = false;
  const each = (): void => {
    path.push(...ball.position.toArray());
    scored ||= crossedGoal(ball.position, R);
  };
  roll(ball, 6, solids, each);
  if (crossedGoal(ball.position, R)) {
    wake(ball);
    wayOut(ball.position, HOME, ball.velocity);
    roll(ball, 9, solids, each);
  }
  return { path, scored };
}

test("each shot that scores, and the ball's way out of the net, are the same with the trophy to the last digit", () => {
  let goals = 0;
  const same = (make: (solids: Solids) => Ball, name: string): void => {
    const [bare, now] = [without, withTrophy].map((solids) => visit(make(solids), solids));
    if (!bare.scored) return;
    goals++;
    assert.deepEqual(now.path, bare.path, `another way ${name}`);
  };
  for (let x = 1.3; x <= 4.2; x += 0.24)
    for (let z = -2.6; z <= -0.6; z += 0.25) {
      const at = new Vector3(x, x > 3.17 && z > -1.43 ? R + 0.124 : R, z);
      same((solids) => {
        const ball = createBall(at, R);
        const view = kickView(ball, false, solids);
        if (view) kickFrom(ball, new Vector3(...view.at), false, solids);
        return ball;
      }, `for E from ${place(at)}`);
      // Hard and flat or high, as the drone hits it.
      for (const [speed, up] of [[2.5, 0], [4.5, 1.15], [6.5, 0.6]] as const)
        same(() => {
          const to = new Vector3(GOAL.x, 0, GOAL.mouthZ).sub(at).setY(0).setLength(speed);
          return thrown(at.toArray(), [to.x, up, to.z]);
        }, `at ${speed} m/s from ${place(at)}`);
    }
  assert.ok(goals > 150, `only ${goals} goals`);
});

/** Metres that a ball reaches into the trophy that shows; 0 or less is beside it. */
function reaches({ x, y, z }: Vector3): number {
  const away = Math.hypot(x - TROPHY.x, z - TROPHY.z);
  let near = Infinity;
  for (let i = 0; i + 1 < HULL.length; i++)
    for (let s = 0; s <= 1; s += 0.25) {
      const [[ra, ya], [rb, yb]] = [HULL[i], HULL[i + 1]];
      near = Math.min(near, Math.hypot(Math.max(0, away - ra - (rb - ra) * s), y - ya - (yb - ya) * s));
    }
  return R - near;
}

test("a ball from above, from the riser or along the wall rolls off the trophy into the room, and never through it", () => {
  const between = dice(11);
  const free = (ball: Ball, act: (copy: Ball) => void): boolean => {
    let from = ball;
    for (let n = 0; n < 4; n++) {
      const copy = createBall(from.position, R);
      act(copy);
      let open = false;
      roll(copy, 4, withTrophy, () => (open ||= crossedGoal(copy.position, R) || inTheOpen(copy, withTrophy)));
      if (open) return true;
      from = copy;
    }
    return false;
  };
  for (let n = 0; n < 1800; n++) {
    const ball = createBall(new Vector3(between(2.9, 3.7), between(0.13, 1.3), between(-0.9, -0.13)), R);
    const way = between(0, Math.PI * 2);
    const speed = between(0, 1) ** 2 * 6;
    ball.velocity.set(Math.sin(way) * speed, between(-2, 2), Math.cos(way) * speed);
    ball.spin.set(between(-30, 30), between(-30, 30), between(-30, 30));
    if (inTable(ball.position) || !placeIsFree({ ball: ball.position }) || withTrophy.forBall.some((s) => s.resolve(ball.position.clone(), R + 0.002))) continue;
    wake(ball);
    const start = `${place(ball.position)} at ${place(ball.velocity)}`;
    roll(ball, 14, withTrophy, () => assert.ok(reaches(ball.position) < 0.012, `from ${start} it is in the trophy at ${place(ball.position)}`));
    if (crossedGoal(ball.position, R)) continue;
    assert.ok(ball.resting, `never rests: from ${start}, now ${place(ball.position)}`);
    assert.ok(!onTrophy(ball), `from ${start} it lies on the trophy at ${place(ball.position)}`);
    if (inTheOpen(ball, withTrophy) || n % 5 > 0) continue;
    const eye = ball.position.clone().add(new Vector3(between(-0.6, 0.6), 0.6, -0.8));
    assert.ok(free(ball, (copy) => kickClicked(copy, eye, withTrophy)), `a click leaves it at ${place(ball.position)}`);
  }
});

/** Metres that the middle of the drone lies inside the hull; 0 or less is outside. */
function inside({ x, y, z }: Vector3): number {
  const away = Math.hypot(x - TROPHY.x, z - TROPHY.z);
  let wide = -Infinity;
  for (let i = 0; i + 1 < HULL.length; i++) {
    const [[ra, ya], [rb, yb]] = [HULL[i], HULL[i + 1]];
    if (y >= ya && y <= yb && yb > ya) wide = Math.max(wide, ra + ((rb - ra) * (y - ya)) / (yb - ya));
  }
  return wide - away;
}

test("the drone bumps into it at any speed, never gets inside, and always flies away again", () => {
  const between = dice(5);
  let bumps = 0;
  for (let n = 0; n < 260; n++) {
    const way = between(0, Math.PI * 2);
    const from = new Vector3(TROPHY.x + Math.sin(way) * 0.5, between(0.05, 0.62), TROPHY.z + Math.cos(way) * 0.5);
    if (from.z > -0.1 || inTable(from) || withTrophy.forDrone.some((s) => s.resolve(from.clone(), 0.09, undefined, 0.42))) continue;
    // Its nose toward the trophy.
    const drone = createDrone(from, Math.atan2(from.x - TROPHY.x, from.z - TROPHY.z));
    drone.charge = n % 3 === 0 ? 1 : 0;
    const fly = (seconds: number, pilot: Partial<Pilot>): void => {
      for (let t = 0; t < seconds; t += FRAME) {
        updateDrone(drone, { forward: 0, right: 0, up: 0, boost: false, ...pilot }, FRAME, withTrophy.forDrone);
        assert.ok(inside(drone.position) < 0, `inside the trophy at ${place(drone.position)} from ${place(from)}`);
        if (drone.bump > 0.2) bumps++;
      }
    };
    fly(1.2, { forward: 1, up: between(-0.4, 0.4), right: between(-0.3, 0.3), boost: n % 2 === 0 });
    // Out over the floor. From behind the trophy it climbs over the rim first.
    drone.yaw = between(-0.3, 0.3);
    fly(2.8, { forward: 1, up: 0.35 });
    assert.ok(drone.position.z < -0.7, `stuck at ${place(drone.position)} from ${place(from)}`);
  }
  assert.ok(bumps > 100, `only ${bumps} bumps`);
});

test("it waits while the drone, the camera or the ball is where it will stand", () => {
  const away = { drone: new Vector3(2.5, 0.6, -1.6), eye: new Vector3(2.4, 0.8, -1.9), ball: new Vector3(GOAL.x, R, -0.2) };
  assert.ok(placeIsFree(away), "it waits for nobody");
  const middle = new Vector3(TROPHY.x, 0.2, TROPHY.z);
  for (const who of ["drone", "eye", "ball"] as const) assert.ok(!placeIsFree({ ...away, [who]: middle }), `it stands on the ${who}`);
  // Whoever is just free of it is not moved when it appears.
  const between = dice(3);
  let close = 0;
  for (let n = 0; n < 4000; n++) {
    const at = new Vector3(between(3, 3.4), between(0.03, 0.6), between(-0.5, -0.05));
    for (const [who, radius, squash, solids] of [["drone", 0.078, 0.42, "forDrone"], ["ball", R, 1, "forBall"]] as const) {
      const [bare, now] = [without, withTrophy].map((s) => {
        const p = at.clone();
        for (const solid of s[solids]) solid.resolve(p, radius, undefined, squash);
        return p;
      });
      // Where the room itself already holds it, nobody is.
      if (bare.distanceTo(at) > 0.001 || !placeIsFree({ ...away, [who]: at })) continue;
      assert.ok(now.distanceTo(bare) < 0.002, `the ${who} at ${place(at)} is thrown to ${place(now)}`);
      if (at.distanceTo(middle) < 0.3) close++;
    }
  }
  assert.ok(close > 100, `only ${close} were near it`);
});
