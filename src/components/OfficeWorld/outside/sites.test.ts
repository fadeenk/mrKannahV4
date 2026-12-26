import assert from "node:assert/strict";
import { test } from "node:test";
import { LANDMARKS, RAIL_EYE, standOf, STREET_Y } from "./layout.ts";
import { SITE as MOTEL } from "./motel-layout.ts";
import { inOpeningView } from "./opening-view.ts";
import { SIGN } from "./sign-plan.ts";
import { OPEN_AIR, SITES, type Site } from "./sites.ts";
import { GRID } from "./traffic-roads.ts";

const all: [string, Site][] = Object.entries(SITES);

test("each site lies between the roads, on whole lots", () => {
  const LOT = (GRID.dx - GRID.boulevard - GRID.avenue - 2 * GRID.walk) / 7;
  const beside = GRID.boulevard + GRID.walk;
  const near = GRID.z + GRID.street + GRID.walk;
  const back = (near + GRID.z + GRID.dz - GRID.street - GRID.walk) / 2;
  for (const [name, { x0, x1, z0, z1 }] of all) {
    const from = x0 > GRID.x ? x0 - GRID.x - beside : GRID.x - beside - x1;
    assert.ok(Math.abs(from) < 0.05, `${name} begins at the road`);
    assert.ok(Math.abs((x1 - x0) / LOT - 3) < 0.01, `${name} is three lots wide`);
    assert.ok([near, back].some((z) => Math.abs(z - z0) < 0.05), `${name} begins at a street or at the back wall`);
    assert.ok(Math.abs(z1 - z0 - (back - near)) < 0.05, `${name} is one lot deep`);
  }
});

test("nothing on a site reaches the feet of the row", () => {
  const [, eye, ez] = RAIL_EYE;
  const feet = Math.max(...LANDMARKS.map(({ id }) => (STREET_Y - eye) / (standOf(id).z - ez)));
  for (const [name, { z1, high }] of all) assert.ok((STREET_Y + high - eye) / (z1 - ez) < feet + 0.002, `${name} is too high`);
});

test("the welcome sign stands free of both sites", () => {
  const [ex, , ez] = RAIL_EYE;
  const sign = Math.atan2(SIGN.x - ex, SIGN.z - ez);
  for (const [name, { x0, x1, z0, z1 }] of all)
    for (const x of [x0, x1]) for (const z of [z0, z1]) assert.ok(Math.abs(Math.atan2(x - ex, z - ez) - sign) > 0.08, `${name} comes near the sign`);
});

test("the open air holds the two sites down to their ground", () => {
  for (const [name, site] of all)
    assert.ok(
      OPEN_AIR.some(({ min, max }) => min[0] < site.x0 + 2 && max[0] > site.x1 - 2 && min[2] < site.z0 + 2 && max[2] > site.z1 - 2 && min[1] < STREET_Y + 1),
      name,
    );
});

test("the first picture shows no motel, so that it may get up after it", () => {
  assert.equal(inOpeningView(MOTEL.x0, MOTEL.x1, MOTEL.z0, MOTEL.z1), false);
});
