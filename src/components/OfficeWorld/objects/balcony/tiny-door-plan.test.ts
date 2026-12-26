import assert from "node:assert/strict";
import { test } from "node:test";
import { DOOR, FRONT, ROOM, Visit, WIDE, type Scene } from "./tiny-door-plan.ts";

const FRAME = 1 / 60;
const FAR = { x: 2.38, y: 0.12, z: 0.42 };
const BALL = 0.0297;
/** Half of the robot, from its middle to its hands at its sides, and to its back. */
const ROBOT = { side: 0.026, back: 0.016 };

const blank = (): Scene => ({ moment: "shut", leaf: 0, lamp: 1, robot: { x: 0, z: 0 }, ball: null, waves: false });

type Row = Omit<Scene, "robot" | "ball"> & { t: number; robot: { x: number; z: number }; ball: { x: number; z: number } | null; said: boolean };

function play(visit: Visit, seconds: number, drone = FAR, each: (t: number) => void = () => undefined): Row[] {
  const rows: Row[] = [];
  const scene = blank();
  for (let t = FRAME; t < seconds; t += FRAME) {
    each(t);
    const said = visit.step(FRAME, false);
    visit.show(scene, drone);
    rows.push({ ...scene, robot: { ...scene.robot }, ball: scene.ball && { ...scene.ball }, t, said });
  }
  return rows;
}

function visitFrom(ball: boolean): Visit {
  const visit = new Visit();
  assert.equal(visit.knock(ball, false), "opens");
  return visit;
}

/** Shortest way from a point to the leaf at an angle. */
function toLeaf(x: number, z: number, angle: number): number {
  const [ax, az] = [Math.cos(angle), -Math.sin(angle)];
  const [px, pz] = [x - DOOR.hingeX, z - DOOR.hingeZ];
  const along = Math.min(DOOR.leaf, Math.max(0, px * ax + pz * az));
  return Math.hypot(px - ax * along, pz - az * along);
}

for (const ball of [true, false]) {
  const name = ball ? "with the ball" : "without a ball";

  test(`the door opens once, tells of it once and shuts again, ${name}`, () => {
    const visit = visitFrom(ball);
    const rows = play(visit, 8);
    const told = rows.filter((r) => r.said);
    assert.equal(told.length, 1);
    assert.equal(told[0].leaf, WIDE);
    assert.ok(told[0].t > 1.8 && told[0].t < 2.4, `told after ${told[0].t} s`);
    const last = rows[rows.length - 1];
    assert.deepEqual([last.moment, last.leaf, last.lamp], ["shut", 0, 1]);
    assert.equal(visit.runs, false);
    assert.ok(rows.some((r) => r.waves && r.moment === "stays"));
  });

  test(`nothing jumps from one frame to the next, ${name}`, () => {
    const rows = play(visitFrom(ball), 8);
    for (let i = 1; i < rows.length; i++) {
      const [a, b] = [rows[i - 1], rows[i]];
      assert.ok(Math.hypot(a.robot.x - b.robot.x, a.robot.z - b.robot.z) < 0.009, `robot at ${b.t}`);
      assert.ok(Math.abs(a.leaf - b.leaf) < 0.09, `leaf at ${b.t}`);
      if (a.ball && b.ball) assert.ok(Math.hypot(a.ball.x - b.ball.x, a.ball.z - b.ball.z) < 0.008);
    }
  });

  test(`nobody touches the leaf or the walls, ${name}`, () => {
    for (const { t, robot, ball: held, leaf } of play(visitFrom(ball), 8)) {
      if (leaf === 0) continue;
      assert.ok(toLeaf(robot.x, robot.z, leaf) > ROBOT.side, `robot and leaf at ${t}`);
      assert.ok(robot.z > ROOM.z0 + ROBOT.back && robot.x + ROBOT.side < ROOM.x1);
      if (!held) continue;
      assert.ok(toLeaf(held.x, held.z, leaf) > BALL, `ball and leaf at ${t}`);
      assert.ok(held.x + BALL < ROOM.x1);
      assert.ok(held.z - robot.z > BALL + ROBOT.back);
    }
  });
}

test("the robot lets go of the ball where the hunt begins to roll it", () => {
  const held = play(visitFrom(true), 8).filter((r) => r.ball);
  const last = held[held.length - 1].ball as { x: number; z: number };
  assert.ok(Math.abs(last.z - 0.16) < 0.004, `z ${last.z}`);
  assert.ok(Math.abs(last.x - (DOOR.x + 0.15 * (DOOR.edge - 0.16))) < 0.001, `x ${last.x}`);
  assert.equal(play(visitFrom(false), 8).some((r) => r.ball), false);
});

test("a knock while the robot stands at the sill is answered, at most twice; any other changes nothing", () => {
  const visit = visitFrom(false);
  const answers: (string | null)[] = [];
  const rows = play(visit, 12, FAR, (t) => {
    for (const at of [1, 2.6, 4.4, 5.6, 7.2, 8.3]) if (Math.abs(t - at) < FRAME / 2) answers.push(visit.knock(false, false));
  });
  assert.deepEqual(answers, [null, "again", "again", null, null, null]);
  const shut = rows.find((r) => r.t > 1 && r.leaf === 0);
  assert.ok(shut && shut.t > 8.5 && shut.t < 9.8, `shut at ${shut?.t}`);
  assert.equal(rows.filter((r) => r.said).length, 1);
});

test("the robot stops before a drone that hovers in its way", () => {
  const rows = play(visitFrom(false), 4, { x: 2.66, y: 0.03, z: 0.3 });
  const most = Math.max(...rows.map((r) => r.robot.z));
  assert.ok(most < 0.2 && most > 0.15, `it came to ${most}`);
  const free = play(visitFrom(false), 4, { x: 2.66, y: 0.3, z: 0.3 });
  assert.equal(Math.max(...free.map((r) => r.robot.z)), FRONT.z);
});

test("with less motion the door is open at once, and shut after some seconds", () => {
  const visit = new Visit();
  const scene = blank();
  assert.equal(visit.knock(true, true), "opens");
  assert.equal(visit.step(FRAME, true), true);
  visit.show(scene, FAR);
  assert.deepEqual([scene.leaf, scene.waves, scene.ball, scene.robot.z], [WIDE, true, null, FRONT.z]);
  assert.equal(visit.step(3, true), false);
  assert.equal(visit.knock(true, true), null);
  for (let i = 0; i < 7; i++) visit.step(1, true);
  assert.equal(visit.show(scene, FAR).leaf, 0);
  assert.equal(visit.runs, false);
});
