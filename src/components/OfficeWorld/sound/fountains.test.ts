// Run with: npm run test:office
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { Matrix4 } from "three";
import { loadFile } from "../objects/load-registry.ts";
import { BEAT, SILENCE } from "../show/show-score.ts";
import type { FountainSound as Sound } from "./fountains";
import { made, mixer, noise, quiet } from "./test-audio.ts";
import type { Weather as Sky } from "./weather";

const { FountainSound } = await loadFile<{ FountainSound: new (...args: unknown[]) => Sound }>("sound/fountains.ts");
const { Weather } = await loadFile<{ Weather: new (...args: unknown[]) => Sky }>("sound/weather.ts");

const TICK = 1 / 30;
let sound: Sound;

beforeEach(() => {
  quiet();
  sound = new FountainSound(mixer, noise);
});

/** The show from one of its seconds to another, heard from `now` on the audio clock. Returns when its notes start. */
function hear(from: number, to: number, now: number): number[] {
  const before = new Set(made);
  for (let s = from; s < to; s += TICK) sound.update({ piece: "show", seconds: s, rush: 0 }, 82, 1, now + s - from);
  return made.filter((node) => !before.has(node)).flatMap(({ starts }) => starts);
}

/** When the echo of the music goes for the silent beat and comes back. Nothing else opens so fast. */
function echo(): { goes: number; comes: number } {
  const turns = made.flatMap(({ gain }) => (gain.turns.some(({ to, seconds }) => to === 1 && seconds === 0.004) ? [gain.turns] : [])).at(-1);
  assert.ok(turns, "nothing opens the echo again");
  const last = (level: number): number => turns.filter(({ to }) => to === level).at(-1)?.at ?? NaN;
  return { goes: last(0), comes: last(1) };
}

const near = (a: number, b: number): boolean => Math.abs(a - b) < 0.1;

test("a second show has its music from the first note on, also after a mute that began in the one before", () => {
  const first = hear(0, 10, 50).length;
  assert.ok(first > 20, `${first} notes`);
  // Muted from here on: the clock of the ear stands still, the show ends and another one starts.
  assert.equal(hear(0, 10, 60.3).length, first);
});

test("the echo makes room for the silent beat, whenever the ear comes back", () => {
  const [goes, comes] = [(SILENCE[0] - 1.7) * BEAT, SILENCE[1] * BEAT - 0.02];
  hear(0, 5, 50);
  assert.ok(near(echo().goes, 50 + goes) && near(echo().comes, 50 + comes));
  // Three seconds of the show without sound: the clock of the ear stood still.
  hear(8, 9, 55);
  assert.ok(near(echo().goes, 47 + goes), `it goes at ${echo().goes} and not at ${47 + goes}`);
  assert.ok(near(echo().comes, 47 + comes));
});

test("the dog barks by day as well, but not in the rain", () => {
  const barks = (rain: number, day: number): number => {
    quiet();
    const sky = new Weather(mixer, noise);
    const before = made.length;
    for (let now = 0; now < 600; now += 0.1) sky.update(rain, day, 1, 1, 0, new Matrix4(), now);
    return made.length - before;
  };
  assert.ok(barks(0, 0) > 0);
  assert.ok(barks(0, 1) > 0, "a silent dog by day");
  assert.equal(barks(1, 0), 0);
});
