// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Vec3 } from "../../../data/office-scene.ts";
import { WORLD_PARTS, type WorldPart } from "../../../data/office-world.ts";
import type { PlaceId } from "../objects/types.ts";
import { HIDING_PLACES, ORB_COUNT, SHELF_STARS } from "./places.ts";

/** The eight sections as boxes of air, three.js metres. The desk wall is at x 0, the window wall at z 0. */
const SECTIONS: Record<PlaceId, { min: Vec3; max: Vec3 }> = {
  clients: { min: [0, 0, -0.95], max: [0.9, 1.35, 0] },
  apps: { min: [0, 0, -1.95], max: [0.9, 1.35, -0.95] },
  contact: { min: [0, 0, -2.92], max: [0.9, 2.7, -1.95] },
  showcase: { min: [0, 1.35, -1.95], max: [0.9, 2.7, 0] },
  playground: { min: [0.9, 0, -1.6], max: [3.2, 1.4, 0] },
  onair: { min: [3.2, 0, -1.45], max: [4.49, 2.7, 0] },
  books: { min: [2.6, 0, -2.92], max: [4.49, 2.7, -2.1] },
  balcony: { min: [0.18, -0.05, 0.19], max: [3.12, 2.62, 1.6] },
};

/** Where the four-star ball stands in world.glb (design/office/v2/layout.py DRAGONBALL). */
const ON_SHELF: Vec3 = [1.03, 0.6, -0.2];

function sectionOf(at: Vec3, what: string): PlaceId {
  const all = (Object.keys(SECTIONS) as PlaceId[]).filter((id) => {
    const { min, max } = SECTIONS[id];
    return at.every((v, i) => v >= min[i] && v <= max[i]);
  });
  assert.equal(all.length, 1, `${what} lies in one section, not in [${all}]`);
  return all[0];
}

/** Every mix of parts that can fail to load. */
const missing: WorldPart[][] = [[]];
for (const part of WORLD_PARTS) missing.push(...missing.map((some) => [...some, part]));

for (const parts of missing) {
  test(`no two balls share a section ${parts.length ? `without ${parts.join(" and ")}` : "in the whole world"}`, () => {
    const taken = new Map<PlaceId, number>([[sectionOf(ON_SHELF, "the ball on the shelf"), SHELF_STARS]]);
    for (const { stars, above, part, spare } of HIDING_PLACES) {
      const at = part && parts.includes(part) ? spare : above;
      assert.ok(at, `ball ${stars} has a place`);
      const section = sectionOf(at, `ball ${stars}`);
      assert.ok(!taken.has(section), `balls ${taken.get(section)} and ${stars} share ${section}`);
      taken.set(section, stars);
    }
    assert.equal(taken.size, ORB_COUNT);
  });
}

test("a spare lies in the room", () => {
  for (const { stars, spare } of HIDING_PLACES)
    if (spare) assert.notEqual(sectionOf(spare, `the spare of ball ${stars}`), "balcony");
});
