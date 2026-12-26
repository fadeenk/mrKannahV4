// Run with: npm run test:office
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { Governor } from "./governor.ts";
import type { Step } from "./steps.ts";

const step = (share: number, ease: Step["ease"] = 0, rescue = false): Step => ({ share, most: Infinity, ease, rescue });
/** Sizes only, as a phone has them. */
const SIZES = [step(1), step(0.75), step(0.5), step(0.375)];
/** Light first, size last, as a desktop card has it. */
const LIGHT = [step(1), step(1, 1), step(1, 2), step(0.87, 2), step(0.75, 2), step(0.5, 2, true), step(0.3, 2, true)];
const EASED = [1, 0.93, 0.82];
const page = { hidden: false };

beforeEach(() => {
  page.hidden = false;
  (globalThis as unknown as { document: typeof page }).document = page;
});

type Shot = { step: number; at: number };

/** Runs a device whose frame time, in ms, follows from the cost of the picture (1 is the full one) and the time. */
function run(seconds: number, device: (cost: number, now: number) => number, steps = SIZES, patience = 60) {
  const cost = ({ share, ease }: Step): number => share ** 2 * EASED[ease];
  const shots: Shot[] = [];
  let picture = steps[0];
  let slowAt: number | null = null;
  let now = 0;
  const governor = new Governor(
    { canvas: Infinity, steps, patience },
    {
      draw: (next) => {
        picture = next;
        shots.push({ step: steps.indexOf(next), at: now });
      },
      cost,
      tooSlow: () => (slowAt = now),
    },
  );
  while (now < seconds) {
    const delta = device(cost(picture), now) / 1000;
    now += delta;
    governor.frame(delta);
  }
  return { shots, steps: shots.map((shot) => shot.step), last: steps.indexOf(picture), slowAt: slowAt as number | null };
}

test("a fast device keeps the full picture", () => {
  for (const steps of [SIZES, LIGHT]) assert.deepEqual(run(60, () => 16.7, steps).steps, []);
});

test("a card that is a little behind gives up light and keeps every pixel", () => {
  const { steps, last } = run(12, (cost) => Math.max(16.7, 19.4 * cost), LIGHT);
  assert.deepEqual(steps, [1]);
  assert.equal(LIGHT[last].share, 1);
});

test("a card that is far behind goes straight to the picture that it can draw, and no lower than the floor", () => {
  assert.deepEqual(run(8, (cost) => Math.max(16.7, 24 * cost), LIGHT).steps, [3]);
  const { steps } = run(8, (cost) => Math.max(16.7, 34 * cost), LIGHT);
  assert.deepEqual(steps, [4]);
});

test("only a card that is hopeless at the floor gets the soft picture", () => {
  assert.ok(LIGHT[run(20, (cost) => Math.max(16.7, 110 * cost), LIGHT).last].rescue);
  for (const ms of [30, 45, 60]) {
    const { steps } = run(300, (cost) => Math.max(16.7, ms * cost), LIGHT);
    assert.ok(!steps.some((s) => LIGHT[s].rescue) || ms * 0.75 ** 2 * 0.82 > 1000 / 57, `${ms} ms`);
  }
});

test("the first seconds do not count", () => {
  assert.deepEqual(run(30, (_, now) => (now < 2.8 ? 90 : 16.7)).steps, []);
});

test("single long frames do not count", () => {
  let frame = 0;
  assert.deepEqual(run(60, () => (++frame % 45 === 0 ? 420 : 16.7)).steps, []);
});

test("a tab that was away does not count", () => {
  const { steps } = run(60, (_, now) => {
    page.hidden = now > 10 && now < 40;
    return page.hidden ? 1000 : 16.7;
  });
  assert.deepEqual(steps, []);
});

test("a browser that draws 30 frames at any size gets the full picture back", () => {
  for (const steps of [SIZES, LIGHT]) {
    const { last, slowAt, shots } = run(120, () => 33.4, steps);
    assert.equal(last, 0);
    assert.ok(shots.length <= 3 && shots.at(-1)!.at < 15);
    assert.equal(slowAt, null);
  }
});

test("a hopeless device is told so soon after the loading", () => {
  for (const steps of [SIZES, LIGHT])
    for (const ms of [70, 160, 450, 1300]) {
      const { last, slowAt } = run(60, () => ms, steps);
      assert.equal(last, steps.length - 1, `${ms} ms ends at the smallest picture`);
      assert.ok(slowAt !== null && slowAt < (ms > 1000 ? 45 : 32), `${ms} ms: told after ${slowAt} s`);
    }
});

test("a computer that is busy with loading gets the full picture back and is not hopeless", () => {
  for (const steps of [SIZES, LIGHT]) {
    const { last, shots, slowAt } = run(120, (_, now) => (now < 19 ? 90 : 16.7), steps);
    assert.equal(last, 0);
    assert.ok(shots.at(-1)!.at < 19 + 9, `full after ${shots.at(-1)!.at} s`);
    assert.equal(slowAt, null);
  }
});

test("the full picture comes back after every busy time", () => {
  // Something else takes the graphics card for 40 seconds, ten times.
  const busy = (now: number): boolean => now % 200 < 40 && now > 5;
  const { shots } = run(2000, (cost, now) => Math.max(16.7, (busy(now) ? 30 : 11) * cost), LIGHT);
  for (let round = 0; round < 10; round++) {
    const before = shots.filter(({ at }) => at < round * 200 + 200);
    assert.equal(before.at(-1)!.step, 0, `round ${round}`);
    assert.ok(before.at(-1)!.at < round * 200 + 40 + 30, `round ${round}: full at ${before.at(-1)!.at}`);
  }
});

test("tries that fail while the computer is busy do not keep the full picture away", () => {
  // Every 9 seconds the busy computer has 6 good ones.
  const { last, shots } = run(140, (_, now) => (now < 100 && now % 15 < 9 ? 40 : 16.7), LIGHT);
  assert.equal(last, 0);
  assert.ok(shots.at(-1)!.at < 120, `full after ${shots.at(-1)!.at} s`);
});

test("now and then a slow moment does not keep the full picture away", () => {
  const { last, shots } = run(60, (_, now) => (now < 10 ? 40 : now % 6 < 1.5 ? 21 : 16.7), LIGHT);
  assert.equal(last, 0);
  assert.ok(shots.at(-1)!.at < 40, `full after ${shots.at(-1)!.at} s`);
});

test("a device that cannot draw the better picture tries it more and more seldom", () => {
  const { shots, steps } = run(1200, (cost) => Math.max(16.7, 24 * cost), SIZES);
  const tries = shots.filter((shot, i) => shot.step === 0 && steps[i - 1] === 1).map(({ at }) => at);
  const waits = tries.slice(1).map((at, i) => at - tries[i]);
  assert.ok(waits.length > 5);
  for (const wait of waits.slice(4)) assert.ok(wait > 60 && wait < 70, `${wait}`);
  assert.ok(!steps.includes(2));
});

test("on a screen that shows whole frames only, a card stays at the best picture that it can draw", () => {
  const screen = 1000 / 60;
  const cost = ({ share, ease }: Step): number => share ** 2 * EASED[ease];
  for (const ms of [17, 18, 20, 22, 25]) {
    const best = LIGHT.findIndex((s) => ms * cost(s) < screen);
    const { shots } = run(900, (c) => screen * Math.ceil((ms * c) / screen), LIGHT);
    const late = shots.filter(({ at }) => at > 300);
    const away = late.reduce((sum, shot, i) => sum + (shot.step === best ? 0 : (late[i + 1]?.at ?? 900) - shot.at), 0);
    assert.ok(late.some(({ step }) => step === best), `${ms} ms: never at step ${best}`);
    assert.ok(away < 600 * 0.08, `${ms} ms: ${away.toFixed()} s of 600 not at step ${best}`);
    assert.ok(!late.some(({ step }) => step > best), `${ms} ms: lower than it must`);
  }
});

test("a short bad moment at the smallest picture is not hopeless", () => {
  const { slowAt } = run(80, (cost, now) => (now > 30 && now < 34 ? 80 : 5 + 88 * cost));
  assert.equal(slowAt, null);
});

test("steps that draw the same in a small window are left out", () => {
  const steps = [step(1), step(1), step(1), step(0.5)];
  assert.deepEqual(run(10, (cost) => Math.max(16.7, 40 * cost), steps).steps, [3]);
});
