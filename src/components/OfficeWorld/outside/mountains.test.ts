// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { DataUtils } from "three";
import { mountainPictures, placeOf } from "./mountains.ts";

const { crests, slopes } = mountainPictures();
const wide = crests.image.width;
const rows = slopes.image.height;
const heights = Float32Array.from(crests.image.data as Uint16Array, (v) => DataUtils.fromHalfFloat(v));
const light = Float32Array.from(slopes.image.data as Uint8Array, (v) => v / 255);
const RANGES = [0, 1, 2] as const;

/** Reads a row of a picture as the graphics card does: between two texels, and on from the last one to the first. */
function read(data: Float32Array, row: number, channel: number, az: number): number {
  const at = placeOf(az) * wide - 0.5;
  const i = Math.floor(at);
  const texel = (x: number): number => data[(row * wide + ((x + wide) % wide)) * 4 + channel];
  return texel(i) + (texel(i + 1) - texel(i)) * (at - i);
}

const STEP = 0.02;
/** The largest change of a value for one step, among the directions that `where` picks. */
function steepest(value: (az: number) => number, where: (az: number) => boolean): { by: number; at: number } {
  let most = { by: 0, at: 0 };
  // The last step goes over the place where the angle turns from 180 to -180.
  let before = value(-180);
  for (let k = 1; k <= 360 / STEP; k++) {
    const az = k * STEP - 180;
    const now = value(k === 360 / STEP ? -180 : az);
    if (where(az) && Math.abs(now - before) > most.by) most = { by: Math.abs(now - before), at: az };
    before = now;
  }
  const over = Math.abs(value(180) - value(-180));
  return where(180) && over > most.by ? { by: over, at: 180 } : most;
}

const inFront = (az: number): boolean => Math.abs(az) < 90;
const behind = (az: number): boolean => !inFront(az);

test("the line of the mountains runs on all around, without a step in any range", () => {
  for (const range of RANGES) {
    const height = (az: number): number => read(heights, 0, range, az);
    const { by, at } = steepest(height, behind);
    assert.ok(by <= steepest(height, inFront).by, `range ${range} jumps by ${by.toFixed(2)} degrees at ${at.toFixed(2)}`);
  }
});

test("their colours run on all around too, at every height of a slope", () => {
  for (const range of RANGES)
    for (let row = 0; row < rows; row += 3) {
      const facing = (az: number): number => read(light, row, range, az);
      const { by, at } = steepest(facing, behind);
      assert.ok(by <= Math.max(0.08, steepest(facing, inFront).by), `range ${range}, row ${row}: ${by.toFixed(2)} at ${at.toFixed(2)}`);
    }
});

test("behind the house stand low hills, everywhere", () => {
  for (let az = 125; az <= 235; az += 0.25) {
    const highest = Math.max(...RANGES.map((range) => read(heights, 0, range, az > 180 ? az - 360 : az)));
    assert.ok(highest > 0.45 && highest < 2, `${highest.toFixed(2)} degrees at ${az}`);
  }
});

test("each direction has a place of its own in the pictures", () => {
  assert.ok(Math.abs(placeOf(180) - placeOf(-180)) === 1);
  for (let az = -180; az < 180; az += 0.5) assert.ok(placeOf(az + 0.5) > placeOf(az), `at ${az}`);
});
