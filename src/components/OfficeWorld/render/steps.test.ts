// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { costOf, pictureOf, type Step } from "./steps.ts";
import { PLANS, type TierName } from "./tiers.ts";

const FULL: Step = { share: 1, most: Infinity, ease: 0 };
const CARD = { canvas: 8.3, fine: true };
const PHONE = { canvas: Infinity, fine: false };

/** Drawn pixels per CSS pixel. */
const drawn = ({ pixelRatio, share }: { pixelRatio: number; share: number }): number => pixelRatio * share;

test("a desktop card draws the screen's own pixels, up to 4K", () => {
  for (const [width, height, pixelRatio] of [
    [2560, 1300, 1.5],
    [2560, 1440, 1.5],
    [1920, 1080, 1],
    [3840, 2160, 1],
  ])
    assert.deepEqual(pictureOf(CARD, FULL, { width, height, pixelRatio }), { pixelRatio, share: 1 });
  const five = pictureOf(CARD, FULL, { width: 2560, height: 1440, pixelRatio: 2 });
  assert.ok(Math.abs(2560 * 1440 * five.pixelRatio ** 2 - 8.3e6) < 1);
});

test("a smaller picture leaves the canvas of a fine picture as it is", () => {
  const view = { width: 2560, height: 1300, pixelRatio: 1.5 };
  assert.deepEqual(pictureOf(CARD, { ...FULL, share: 0.75 }, view), { pixelRatio: 1.5, share: 0.75 });
  const rescue = pictureOf(CARD, { ...FULL, most: 1.9 }, view);
  assert.equal(rescue.pixelRatio, 1.5);
  assert.ok(Math.abs(2560 * 1300 * drawn(rescue) ** 2 - 1.9e6) < 1);
});

test("a step may shrink the canvas as well, for a chip that also feels the pass that fills it", () => {
  const view = { width: 1440, height: 900, pixelRatio: 2 };
  const chip = { canvas: 4.2, fine: true };
  const low: Step = { ...FULL, most: 0.5, ease: 2 };
  const { pixelRatio, share } = pictureOf(chip, { ...low, canvas: 1 }, view);
  assert.ok(Math.abs(1440 * 900 * pixelRatio ** 2 - 1e6) < 1);
  assert.ok(Math.abs(1440 * 900 * (pixelRatio * share) ** 2 - 0.5e6) < 1);
  assert.ok(costOf(chip, { ...low, canvas: 1 }, view) < costOf(chip, low, view) * 0.85);
});

test("without the filter the canvas itself gets smaller", () => {
  const { pixelRatio, share } = pictureOf(PHONE, { ...FULL, most: 1.1 }, { width: 400, height: 860, pixelRatio: 3 });
  assert.equal(share, 1);
  assert.ok(Math.abs(400 * 860 * pixelRatio ** 2 - 1.1e6) < 1);
});

test("a small window never draws more than the screen shows", () => {
  const view = { width: 600, height: 400, pixelRatio: 1 };
  for (const plan of [CARD, PHONE]) assert.equal(drawn(pictureOf(plan, { ...FULL, most: 1.1 }, view)), 1);
});

test("less light and fewer pixels cost less", () => {
  const view = { width: 2560, height: 1300, pixelRatio: 1.5 };
  const costs = [FULL, { ...FULL, ease: 1 as const }, { ...FULL, ease: 2 as const }, { ...FULL, share: 0.75, ease: 2 as const }].map((step) =>
    costOf(CARD, step, view),
  );
  assert.deepEqual(costs, [...costs].sort((a, b) => b - a));
});

test("each step of each device draws the same picture as the one before, or a cheaper one", () => {
  const windows: Record<TierName, [number, number, number][]> = {
    desktop: [[2560, 1300, 1.5], [3840, 2160, 1], [2560, 1440, 1], [1920, 1080, 1]],
    laptop: [[1440, 900, 2], [1707, 960, 1.5], [1920, 1080, 1]],
    phone: [[412, 915, 2.625], [360, 640, 3], [915, 412, 2.625]],
    weak: [[412, 915, 2.625], [360, 640, 2]],
  };
  for (const [name, { quality, steps, canvas }] of Object.entries(PLANS))
    for (const [width, height, pixelRatio] of windows[name as TierName]) {
      const costs = steps.map((step) => costOf({ canvas, fine: quality.fine > 0 }, step, { width, height, pixelRatio }));
      costs.slice(1).forEach((cost, i) => assert.ok(cost === costs[i] || cost * 1.05 < costs[i], `${name} ${width}x${height}, step ${i + 1}: ${costs}`));
      assert.ok(costs[costs.length - 1] < costs[0] * 0.6, `${name} ${width}x${height}: the last step saves too little`);
    }
});
