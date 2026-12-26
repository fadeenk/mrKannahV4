import assert from "node:assert/strict";
import test from "node:test";
import type { BufferGeometry } from "three";
import { CALL_PLACE } from "../hunt/call.ts";
import { ballLight, NIGHTS, PERIOD, PICTURES, RAINS, showing } from "./ball-program.ts";
import { keysPlan } from "./keys-plan.ts";
import { beforeLake, standOf, STREET_Y } from "./layout.ts";
import { BACK_BLUE, BACK_RED, FRONT_BLUE, FRONT_RED, MAKER, strokesOf } from "./sign-letters.ts";
import { DISCS, grown, MIDDLE, SIGN, signPlan, worldOf } from "./sign-plan.ts";
import { signSolids } from "./sign-solids.ts";
import { GRID, MEDIAN, STOP } from "./traffic-roads.ts";
import type { Weather } from "./weather.ts";
import { AXLE, axle, CABIN, CABIN_AT, CABINS, cables, TURN } from "./wheel-plan.ts";

const plans = keysPlan();
const sign = signPlan();
/** The ball and the sheet of light: their materials need a page, so their triangles are counted by hand. */
const BALL = 96 * 55 * 2;
const LIGHT = 12 * 2 + 2;

function* places(geometry: BufferGeometry): Generator<readonly [number, number, number]> {
  const at = geometry.getAttribute("position");
  for (let i = 0; i < at.count; i++) yield [at.getX(i), at.getY(i), at.getZ(i)];
}

test("the keys stay within their triangles", () => {
  const all = Object.values(plans).reduce((sum, { triangles }) => sum + triangles, sign.triangles + BALL + LIGHT);
  assert.ok(all < 60000, `${all} triangles`);
});

test("every key stands inside the sky and leaves the water to see", () => {
  const [hx, hy, hz] = axle();
  for (const [name, { geometry }] of Object.entries(plans)) {
    // The wheel is written around its axle, and its cabins around their own middles.
    const off = name === "wheel" ? [hx, hy, hz] : [0, 0, 0];
    const arm = name === "wheel" ? geometry.getAttribute("arm") : null;
    let i = 0;
    for (const [px, py, pz] of places(geometry)) {
      const [x, y, z] = [px + off[0] + (arm?.getX(i) ?? 0), py + off[1] + (arm?.getY(i) ?? 0), pz + off[2]];
      i++;
      const where = `${name} at ${x.toFixed(0)}, ${y.toFixed(0)}, ${z.toFixed(0)}`;
      assert.ok(Math.hypot(x, y, z) < 590, `${where} reaches the sky's sphere`);
      assert.ok(y > STREET_Y - 0.01, `${where} lies under the street`);
      const high = y - STREET_Y;
      assert.ok(!beforeLake(x, z) || high < 1 || high > 7, `${where} hides the water`);
    }
  }
});

test("the wheel turns in four minutes, clear of the ground and of the ball", () => {
  assert.ok(TURN >= 200 && TURN <= 280);
  assert.ok(AXLE - CABIN_AT - CABIN > 1, "the lowest cabin touches the street");
  assert.equal(cables().length % CABINS, 0);
  const [wheel, ball] = [standOf("wheel"), standOf("sphere")];
  assert.ok(Math.abs(ball.x - wheel.x) > CABIN_AT + CABIN + ball.wide / 2);
});

test("the sign stands on the middle of the island, and its face leaves the lanes free", () => {
  let [low, high] = [Infinity, -Infinity];
  for (const [x, y, z] of places(sign.geometry)) {
    const [off, up] = [x - GRID.x, y - STREET_Y];
    const where = `the sign at ${off.toFixed(2)} beside the middle, ${up.toFixed(2)} up`;
    // The legs, the footing and the lamps on the ground.
    if (up < 4.5) {
      assert.ok(Math.abs(off) <= MEDIAN - 0.8, `${where} is near the kerb`);
      [low, high] = [Math.min(low, off), Math.max(high, off)];
    }
    // The dragon comes up out of the street before it, and the stop line lies behind it.
    assert.ok(z > CALL_PLACE[2] + 5, `${where} stands where the street breaks`);
    assert.ok(z < GRID.z + GRID.dz - GRID.street - STOP - 4, `${where} stands on the crossing`);
  }
  assert.ok(Math.abs(low + high) < 0.02, "the legs stand beside the middle");
  assert.equal(SIGN.x, GRID.x);
});

test("every word of the sign lies inside the frame, below the discs", () => {
  const frame = grown(-0.15);
  const inside = (u: number, v: number): boolean =>
    frame.every(([au, av], i) => {
      const [bu, bv] = frame[(i + 1) % frame.length];
      return (bu - au) * (v - av) - (bv - av) * (u - au) > 0;
    });
  for (const word of [...FRONT_RED, ...FRONT_BLUE, ...BACK_RED, ...BACK_BLUE, MAKER])
    for (const { spots } of strokesOf(word))
      for (const [u, v] of spots) for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        assert.ok(inside(u + (du * word.thick) / 2, v + (dv * word.thick) / 2), `${word.text} runs over the frame at ${u.toFixed(2)}, ${v.toFixed(2)}`);
      }
  // The maker's name has the size and the place of the real one.
  assert.ok(Math.abs(MAKER.wide + MAKER.thick - 0.3) < 0.02 && Math.abs(MAKER.high + MAKER.thick - 0.086) < 0.01);
  assert.ok(MAKER.at[1] < -1.1);
});

test("the solids of the sign hold all of it, and leave its lanes free", () => {
  const { boxes, prisms } = signSolids();
  const within = (x: number, y: number, z: number): boolean =>
    boxes.some(({ min, max }) => [x, y, z].every((p, i) => p > min[i] - 0.01 && p < max[i] + 0.01)) ||
    prisms.some(
      ({ outline, z0, z1 }) =>
        z > z0 - 0.01 &&
        z < z1 + 0.01 &&
        outline.every(([ax, ay], i) => {
          const [bx, by] = outline[(i + 1) % outline.length];
          return ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / Math.hypot(bx - ax, by - ay) > -0.01;
        }),
    );
  for (const [x, y, z] of places(sign.geometry)) assert.ok(within(x, y, z), `the sign at ${x.toFixed(2)}, ${(y - STREET_Y).toFixed(2)}, ${z.toFixed(2)} stands out of its solids`);
  for (const { outline } of prisms) for (const [, y] of outline) assert.ok(y - STREET_Y > 4.5, "a solid hangs over a lane");
  for (const { min, max } of boxes) assert.ok(max[1] - STREET_Y < 3.2 || (min[0] > GRID.x - MEDIAN && max[0] < GRID.x + MEDIAN));
  // Nothing closes the way between the legs, under the cabinet.
  assert.ok(!within(GRID.x, STREET_Y + 2.5, SIGN.z));
  assert.ok(within(...worldOf(DISCS[3].u, DISCS[3].v, 0.4)) && within(GRID.x, STREET_Y + MIDDLE * SIGN.scale, SIGN.z));
});

test("the ball always shows whole pictures, and none of them at two ages", () => {
  for (const list of [NIGHTS, RAINS]) list.forEach((p, i) => assert.notEqual(p, list[(i + 1) % list.length], `${p} follows itself`));
  assert.equal(new Set([...NIGHTS, ...RAINS, "moonrise"]).size, PICTURES.length);
  for (let clock = 0; clock < 700; clock += 0.37)
    for (const [rain, wet, night] of [[0, 0.3, 1], [1, 1, 1], [0.5, 0.9, 1], [0, 0.8, 1], [0, 0.3, 0], [0.2, 0.6, 0.5]] as const) {
      const now = showing(clock, { rain, wet, night });
      const sum = PICTURES.reduce((all, p) => all + now[p].share, 0);
      assert.ok(Math.abs(sum - 1) < 1e-6, `${sum} of a picture at ${clock.toFixed(1)}`);
      for (const p of PICTURES) assert.ok(now[p].age >= 0 && now[p].age <= PERIOD * 2);
    }
});

const sky = (rain: number, wet: number, calm = false): Weather => ({ rain: { value: rain }, wet: { value: wet }, calm }) as unknown as Weather;

test("the light of the ball changes softly", () => {
  const step = 0.1;
  let most = 0;
  for (const [rain, wet] of [[0, 0.3], [1, 1]] as const) {
    let last = ballLight(0, sky(rain, wet));
    for (let clock = step; clock < 600; clock += step) {
      const now = ballLight(clock, sky(rain, wet));
      most = Math.max(most, Math.abs(now.r - last.r) / step, Math.abs(now.g - last.g) / step, Math.abs(now.b - last.b) / step);
      last = now;
    }
  }
  assert.ok(most < 0.25, `${most.toFixed(3)} in one second`);
});

test("the ball stands still for a visitor who asked for calm", () => {
  const now = showing(40, { rain: 0, wet: 0.3, night: 1, calm: true });
  assert.deepEqual(now, showing(40, { rain: 0, wet: 0.3, night: 1, calm: true }));
  assert.equal(PICTURES.filter((p) => now[p].share > 0).length, 1);
});
