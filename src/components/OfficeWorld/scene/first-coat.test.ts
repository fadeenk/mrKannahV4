// Run with: npm run test:office
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { padAnswer, wornCoat } from "../objects/back/landing-state.ts";
import { fetchCoat, type Closet } from "./first-coat.ts";
import type { MakeSkin } from "./skins/body";
import type { Skin } from "./skins/list.ts";

const { signal } = new AbortController();
const make = (() => undefined) as unknown as MakeSkin;
const aMoment = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));

const { warn } = console;
let warned = 0;
beforeEach(() => {
  warned = 0;
  console.warn = () => void warned++;
});
afterEach(() => {
  console.warn = warn;
  wornCoat.write("white");
  padAnswer.write(null);
});

const galaxy = (load: Skin["load"]): Skin[] => [
  { id: "galaxy", name: "Spiral galaxy", by: "dragon", sign: { ground: "", marks: [] }, color: [0.03, 0.02, 0.09], load },
];

/** Notes what the drone wears in the first picture. */
function closet(): Closet & { worn: unknown[] } {
  const worn: unknown[] = [];
  return { worn, start: (color, skin) => void worn.push([color[0], skin?.id ?? null]) };
}

test("a colour is there at once", () => {
  wornCoat.write("orange");
  const drone = closet();
  fetchCoat(signal)(drone);
  assert.deepEqual(drone.worn, [[0.86, null]]);
});

test("a skin that is here in time is on in the first picture", async () => {
  wornCoat.write("galaxy");
  const drone = closet();
  const dress = fetchCoat(signal, galaxy(async () => ({ default: make })));
  await aMoment();
  dress(drone);
  assert.deepEqual(drone.worn, [[0.03, "galaxy"]]);
  assert.equal(wornCoat.read(), "galaxy");
  assert.equal(padAnswer.read(), null);
  assert.equal(warned, 0);
});

test("nobody waits for a skin that is late: the drone stays white, and the pad says why", async () => {
  wornCoat.write("galaxy");
  const drone = closet();
  let come: (code: { default: MakeSkin }) => void = () => undefined;
  const dress = fetchCoat(signal, galaxy(() => new Promise((resolve) => (come = resolve))));
  dress(drone);
  come({ default: make });
  await aMoment();
  assert.deepEqual(drone.worn, [[0.8, null]], "it does not change later");
  assert.equal(wornCoat.read(), "white");
  assert.match(padAnswer.read()?.words ?? "", /^Spiral galaxy did not load\./);
  assert.equal(warned, 1);
});

test("a skin that breaks leaves the drone white", async () => {
  wornCoat.write("galaxy");
  const worn: unknown[] = [];
  const dress = fetchCoat(signal, galaxy(async () => ({ default: make })));
  await aMoment();
  dress({
    start: (color, skin) => {
      if (skin) throw new Error("a test");
      worn.push(color[0]);
    },
  });
  assert.deepEqual(worn, [0.8]);
  assert.equal(wornCoat.read(), "white");
});
