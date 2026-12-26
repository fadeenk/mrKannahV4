// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { HeightMap } from "./city-map.ts";
import { beforeKey, beforeLake, DIRECTION, LANDMARKS, NEAR_TREES, RAIL_EYE, ROW_Z, standOf, STREET_Y } from "./layout.ts";
import { PLOT } from "./quarter-lots.ts";
import { buildQuarter } from "./quarter-plan.ts";
import { TowersPlan } from "./towers-plan.ts";

const [EX, EY, EZ] = RAIL_EYE;
/** Pixels at distance 1 in a picture of 1280 x 720 with the camera's 60 degrees. */
const FOCAL = 360 / Math.tan(Math.PI / 6);
/** The full moon as sky-moon.ts hangs it: degrees to the visitor's left, up, and its radius. */
const MOON = { az: -23, up: 21.5, radius: 8.6 };

/** Pixels from the rail: how wide and high, how much of it over the horizon, and where its middle is with the pyramid on the left. */
function seen(id: string): { wide: number; high: number; over: number; middle: number } {
  const { x, z, wide, high } = standOf(id);
  const size = FOCAL / (z - EZ);
  return { wide: wide * size, high: high * size, over: (STREET_Y + high - EY) * size, middle: 640 - DIRECTION * (x - EX) * size };
}

/** Height and middle of each landmark in the picture that was judged. A change here asks for a new look. */
const JUDGED: Record<string, readonly [high: number, middle: number]> = {
  "gold-hotel": [123, 88],
  pyramid: [85, 235],
  castle: [59, 343],
  "little-manhattan": [120, 406],
  "curved-pair": [129, 452],
  "green-slab": [68, 462],
  "twin-glass": [133, 481],
  eiffel: [149, 518],
  "lake-hotel": [88, 627],
  fountains: [109, 629],
  "roman-hotel": [94, 695],
  wheel: [138, 738],
  "campanile-hotel": [102, 802],
  sphere: [90, 883],
  "bronze-pair": [138, 963],
  "red-glass": [146, 1016],
  "blue-glass": [161, 1061],
  "tall-tower": [254, 1124],
};

test("each landmark is as high and stands where the judged picture has it", () => {
  assert.deepEqual(LANDMARKS.map((mark) => mark.id), Object.keys(JUDGED));
  for (const { id } of LANDMARKS) {
    const [high, middle] = JUDGED[id];
    assert.ok(Math.abs(seen(id).high - high) <= 1, `${id} is ${seen(id).high.toFixed(1)} px high`);
    assert.ok(Math.abs(seen(id).middle - middle) <= 1, `${id} stands at ${seen(id).middle.toFixed(1)} px`);
  }
});

test("the six keys stand side by side, and each rises over the roofs", () => {
  const keys = LANDMARKS.filter((mark) => mark.key).map((mark) => mark.id);
  assert.equal(keys.length, 6);
  for (const [i, id] of keys.entries()) {
    const now = seen(id);
    assert.ok(now.over > 50, `${id} shows ${now.over.toFixed(0)} px over the horizon`);
    if (i === 0) continue;
    const last = seen(keys[i - 1]);
    const shared = last.middle + last.wide / 2 - (now.middle - now.wide / 2);
    assert.ok(now.middle > last.middle, `${id} stands left of ${keys[i - 1]}`);
    assert.ok(shared < Math.min(now.wide, last.wide) * 0.25, `${keys[i - 1]} and ${id} share ${shared.toFixed(0)} px`);
  }
});

test("the ball stands free of the wheel", () => {
  const [wheel, ball] = [seen("wheel"), seen("sphere")];
  assert.ok(ball.middle - ball.wide / 2 - (wheel.middle + wheel.wide / 2) > 12);
});

test("the row fits inside the sky", () => {
  for (const { id } of LANDMARKS) {
    const { x, z, wide, high } = standOf(id);
    const foot = Math.hypot(Math.abs(x) + wide / 2, z, STREET_Y);
    const tip = Math.hypot(x, z, STREET_Y + high);
    assert.ok(Math.max(foot, tip) < 590, `${id} reaches the sky's sphere`);
  }
});

test("the moon stays clear of the tall tower", () => {
  const { x, z, high } = standOf("tall-tower");
  const turn = (Math.atan2(x - EX, z - EZ) * 180) / Math.PI;
  const up = (Math.atan2(STREET_Y + high - EY, Math.hypot(x - EX, z - EZ)) * 180) / Math.PI;
  const beside = Math.abs(turn - MOON.az) * Math.cos((up * Math.PI) / 180);
  assert.ok(Math.hypot(beside, up - MOON.up) > MOON.radius + 4);
});

test("the rules for the lake and for near trees leave the right places free", () => {
  const lake = standOf("fountains");
  assert.ok(beforeLake(lake.x, lake.z - 60) && !beforeLake(lake.x + 60, lake.z - 60) && !beforeLake(lake.x, 200));
  const toward = (id: string, z: number): number => EX + ((standOf(id).x - EX) * (z - EZ)) / (standOf(id).z - EZ);
  for (const { id, key } of LANDMARKS) if (key) assert.ok(beforeKey(toward(id, 40), 40), `a palm may hide ${id}`);
  // Between the pyramid and the tower, and between the ball and the tall tower, a palm may frame the picture.
  for (const az of [20, -31.7]) assert.ok(!beforeKey(EX + (40 - EZ) * Math.tan((DIRECTION * az * Math.PI) / 180), 40));
  assert.ok(!beforeKey(toward("wheel", NEAR_TREES.z + 1), NEAR_TREES.z + 1));
});

test("the quarter leaves the row its place, and hides none of the six keys", () => {
  const { plan, triangles } = buildQuarter(new HeightMap());
  assert.ok(plan.houses.length > 200, `${plan.houses.length} houses`);
  assert.ok(triangles < 280000, `${triangles} triangles`);
  for (const { x0, x1, z0, z1, high } of plan.houses) {
    const where = `a house at ${x0.toFixed(0)}, ${z0.toFixed(0)}`;
    assert.ok(z1 < ROW_Z, `${where} stands in the row`);
    assert.ok(STREET_Y + high < RAIL_EYE[1] - 9, `${where} is ${high} m high`);
    for (const x of [x0, x1]) for (const z of [z0, z1]) assert.ok(!beforeLake(x, z), `${where} stands before the lake`);
    assert.ok(x0 > PLOT.x1 || x1 < PLOT.x0 || z0 > 5 || z1 < PLOT.z0, `${where} stands on our own plot`);
  }
  for (const { x, z, high } of plan.palms) {
    assert.ok(!beforeKey(x, z), `a palm at ${x.toFixed(0)}, ${z.toFixed(0)} hides a landmark`);
    assert.ok(!beforeLake(x, z) && high < 23, `a palm of ${high.toFixed(0)} m at ${x.toFixed(0)}, ${z.toFixed(0)}`);
  }
});

test("the towers that are drawn stay inside the sky and keep the lake free", () => {
  const towers = new TowersPlan().build();
  const parts = { "tower walls": towers.blocks, "tower shapes": towers.shapes };
  for (const [part, geometry] of Object.entries(parts)) {
    const at = geometry.getAttribute("position");
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
      const where = `${part} at ${x.toFixed(0)}, ${y.toFixed(0)}, ${z.toFixed(0)}`;
      assert.ok(Math.hypot(x, y, z) < 590, `${where} reaches the sky's sphere`);
      // The rim of the wheel hangs over the corner of the lake, high enough to see the water under it.
      const high = y - STREET_Y;
      assert.ok(!beforeLake(x, z) || high < 1 || high > 7, `${where} hides the water`);
    }
  }
});
