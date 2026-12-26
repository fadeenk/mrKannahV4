// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Color, DataUtils } from "three";
import { LANDMARKS, RAIL_EYE, standOf } from "./layout.ts";
import { SHINE, StripBand } from "./strip-band.ts";

/** The light of the band in the direction in which a landmark stands from the rail, and how high it reaches there. */
function toward(band: StripBand, id: string): { r: number; g: number; b: number; high: number } {
  const { x, z } = standOf(id);
  const { width, data } = band.picture.image as unknown as { width: number; data: Uint16Array };
  const across = Math.atan2(x - RAIL_EYE[0], z - RAIL_EYE[2]) / Math.PI + 0.5;
  const i = Math.floor(across * width) * 4;
  const [r, g, b, high] = [0, 1, 2, 3].map((k) => DataUtils.fromHalfFloat(data[i + k]));
  return { r, g, b, high };
}

test("each landmark sends light, from where it stands", () => {
  const band = new StripBand();
  band.update(new Color(0.1, 0.1, 0.1));
  for (const { id } of LANDMARKS) {
    assert.ok(id in SHINE, `${id} has no colour`);
    const { r, g, b, high } = toward(band, id);
    assert.ok(r + g + b > 0.08, `${id} sends ${(r + g + b).toFixed(2)}`);
    assert.ok(high > 0.05, `${id} has no height`);
  }
  // The wheel is pink, and the light of the row as a whole is warm.
  const wheel = toward(band, "wheel");
  assert.ok(wheel.r > wheel.g && wheel.b > wheel.g);
  assert.ok(band.mean.value.x > band.mean.value.y && band.mean.value.y > band.mean.value.z * 0.9);
});

test("the band follows the ball, where the ball stands and nowhere else", () => {
  const band = new StripBand();
  band.update(new Color(0.9, 0.05, 0.05));
  const [red, pyramid, sent] = [toward(band, "sphere"), toward(band, "pyramid"), band.picture.version];
  band.update(new Color(0.05, 0.05, 0.9));
  const blue = toward(band, "sphere");
  assert.ok(red.r > red.b * 1.5 && blue.b > blue.r * 1.5);
  assert.deepEqual(toward(band, "pyramid"), pyramid);
  assert.ok(band.picture.version > sent);
  // A ball that stands still costs nothing.
  const still = band.picture.version;
  band.update(new Color(0.05, 0.05, 0.9));
  assert.equal(band.picture.version, still);
});
