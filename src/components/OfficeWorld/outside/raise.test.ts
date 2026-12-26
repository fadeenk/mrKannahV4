import assert from "node:assert/strict";
import { test } from "node:test";
import { type BufferGeometry, Vector3 } from "three";
import { DRONE_RADIUS } from "../sim/drone.ts";
import { Blocks } from "../sim/blocks.ts";
import { Solids } from "../sim/solids.ts";
import { solidGeometry } from "./court-geometry.ts";
import { CourtPlan } from "./court-plan.ts";
import { STREET_Y } from "./layout.ts";
import { MotelPlan } from "./motel-plan.ts";
import { closeSite, raise } from "./raise.ts";
import { SITES } from "./sites.ts";

type Name = keyof typeof SITES;

function solidOf(name: Name): BufferGeometry {
  if (name === "court") return solidGeometry(new CourtPlan().build().w.solids);
  const plan = new MotelPlan();
  for (const _ of plan.build());
  return plan.w.solids();
}

for (const name of Object.keys(SITES) as Name[]) {
  const { x0, x1, z0, z1, high } = SITES[name];

  test(`nobody gets into the ${name} before it stands`, () => {
    const solids = new Solids();
    const open = closeSite(solids, name);
    const push = (at: Vector3): boolean => solids.forDrone.some((solid) => solid.resolve(at, DRONE_RADIUS));
    for (const at of [
      new Vector3(x0 + 0.05, STREET_Y + 1, (z0 + z1) / 2),
      new Vector3((x0 + x1) / 2, STREET_Y + high - 0.05, (z0 + z1) / 2),
      new Vector3((x0 + x1) / 2, STREET_Y + 1, z0 + 0.05),
    ]) {
      assert.ok(push(at));
      assert.ok(at.x < x0 || at.y > STREET_Y + high || at.z < z0, `${at.toArray()} is outside`);
    }
    open();
    assert.equal(push(new Vector3((x0 + x1) / 2, STREET_Y + 1, (z0 + z1) / 2)), false);
  });

  test(`the closed site holds the whole ${name}`, () => {
    const solid = solidOf(name);
    solid.computeBoundingBox();
    const { min, max } = solid.boundingBox!;
    assert.ok(min.x > x0 - 0.01 && max.x < x1 + 0.01 && min.z > z0 - 0.01 && max.z < z1 + 0.01 && max.y < STREET_Y + high);
  });
}

test("a building that fails takes back all that it did, and says so", async (t) => {
  const warn = t.mock.method(console, "warn", () => undefined);
  const solids = new Solids();
  const takeAway = raise("the motel", async (undo) => {
    undo.push(solids.add(new Blocks([])));
    await Promise.resolve();
    throw new Error("no memory");
  });
  assert.equal(solids.forDrone.length, 1);
  await new Promise(setImmediate);
  assert.equal(solids.forDrone.length, 0);
  assert.equal(warn.mock.callCount(), 1);
  takeAway();
});

test("a building that somebody took away fails without a word", async (t) => {
  const warn = t.mock.method(console, "warn", () => undefined);
  let undone = 0;
  const takeAway = raise("the motel", async (undo, isGone) => {
    undo.push(() => undone++);
    await Promise.resolve();
    assert.ok(isGone());
    throw new Error("the renderer is gone");
  });
  takeAway();
  await new Promise(setImmediate);
  assert.equal(undone, 1);
  assert.equal(warn.mock.callCount(), 0);
});
