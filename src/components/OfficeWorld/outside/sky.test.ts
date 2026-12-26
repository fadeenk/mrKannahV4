// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { DIRECTION } from "./layout.ts";
import { crestAt, mountainPictures, placeOf } from "./mountains.ts";
import { HEAPS_SPAN, heapHeights, placeHeaps } from "./sky-heaps.ts";

/** Degrees over the horizon of the highest range, for a direction to the left when the pyramid stands left. */
const skyline = (az: number): number => Math.max(...[0, 1, 2].map((range) => crestAt(range, DIRECTION * az)));

test("the mountains rise where the row leaves a gap, and never over its houses", () => {
  // Beyond both ends, and between the pyramid and the high houses after it.
  for (const [from, to] of [[-50, -40], [25, 31], [44, 50]]) {
    let highest = 0;
    for (let az = from; az <= to; az += 0.5) highest = Math.max(highest, skyline(az));
    assert.ok(highest > 3.4, `only ${highest.toFixed(1)} degrees between ${from} and ${to}`);
  }
  for (let az = -90; az <= 90; az += 0.5) assert.ok(skyline(az) < 5.6, `${skyline(az).toFixed(1)} degrees at ${az}`);
});

test("the picture of the mountains has sunlit faces and shaded gullies in every range", () => {
  const { slopes, crests } = mountainPictures();
  const data = slopes.image.data as Uint8Array;
  for (let range = 0; range < 3; range++) {
    let [bright, dark, all] = [0, 0, 0];
    for (let i = range; i < data.length; i += 4) {
      const across = ((Math.floor(i / 4) % slopes.image.width) + 0.5) / slopes.image.width;
      // The hills behind the house are quiet on purpose.
      if (across < placeOf(-100) || across > placeOf(100)) continue;
      all++;
      if (data[i] > 170) bright++;
      if (data[i] < 90) dark++;
    }
    assert.ok(bright / all > 0.08 && dark / all > 0.03, `range ${range}: ${bright} bright and ${dark} dark of ${all}`);
  }
  assert.equal(slopes.image.width, crests.image.width);
});

test("whole clouds stand apart, and most of the sky is open", () => {
  const heaps = placeHeaps();
  assert.ok(heaps.length >= 8);
  const apart = (a: number, b: number): number => Math.min(Math.abs(a - b), HEAPS_SPAN - Math.abs(a - b));
  for (const [i, a] of heaps.entries())
    for (const b of heaps.slice(i + 1)) assert.ok(Math.hypot(apart(a.x, b.x), apart(a.z, b.z)) > Math.max(a.half, b.half));
  const high = heapHeights();
  const open = high.filter((h) => h === 0).length / high.length;
  assert.ok(open > 0.85 && open < 0.96, `${(open * 100).toFixed(0)} % open`);
});
