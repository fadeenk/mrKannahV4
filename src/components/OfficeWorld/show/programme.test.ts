// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { jetsFor } from "./jets.ts";
import { ALONE_EVERY, FIRST_ALONE, Programme, secondsOf } from "./programme.ts";
import { SHOW_LASTS } from "./show-lasts.ts";

const TICK = 0.1;
/** Lets the clock run, and says when each piece began. */
function run(programme: Programme, from: number, to: number, quiet: (now: number) => boolean = () => true): string[] {
  const began: string[] = [];
  let last = programme.playing;
  for (let now = from; now <= to; now += TICK) {
    programme.advance(now, quiet(now));
    if (programme.playing !== last) began.push(`${programme.playing.name} ${Math.round(now - from)}`);
    last = programme.playing;
  }
  return began;
}

test("the page says how long the pieces last", () => {
  assert.equal(secondsOf("show"), SHOW_LASTS.show);
  assert.equal(secondsOf("calm"), SHOW_LASTS.calm);
});

test("a short piece plays by itself every four minutes, and never in the first one", () => {
  // The clock of the weather runs already when the fountains arrive.
  const began = run(new Programme(), 70, 70 + FIRST_ALONE + ALONE_EVERY + 40);
  const long = secondsOf("idle");
  assert.deepEqual(began, [
    `idle ${FIRST_ALONE}`,
    `rest ${FIRST_ALONE + long}`,
    `idle ${FIRST_ALONE + long + ALONE_EVERY}`,
  ]);
  assert.ok(FIRST_ALONE > 60);
});

test("it waits while the visitor reads or the dragon is out", () => {
  const began = run(new Programme(), 0, 400, (now) => now > 300);
  assert.equal(began.length, 2);
  const [, after] = began[0].split(" ").map(Number);
  assert.ok(after >= 300 && after < 306, `after ${after} s`);
});

test("the show takes the water over from a piece that plays, and gives the rest back at its end", () => {
  const programme = new Programme();
  run(programme, 0, FIRST_ALONE + 5);
  assert.equal(programme.playing.name, "idle");
  programme.play("show");
  assert.equal(programme.before.name, "idle");
  const began = run(programme, programme.now, programme.now + 60);
  assert.deepEqual(began, [`rest ${secondsOf("show")}`]);
  assert.ok(!programme.falls);
});

test("a show that ends early leaves its water to fall", () => {
  const programme = new Programme();
  const jets = jetsFor(240).filter((jet) => jet.group === "crown");
  programme.advance(10, false);
  programme.play("show");
  run(programme, 10, 10 + 36);
  assert.ok(programme.water(jets, 42) > 0.6, `${programme.water(jets, 42).toFixed(2)} in the finale`);
  programme.end();
  assert.ok(programme.falls);
  programme.advance(47, false);
  assert.ok(programme.water(jets, 42) > 0.1);
  programme.advance(62, false);
  assert.ok(programme.water(jets, 42) < 0.05 && !programme.falls);
});

test("a show that starts again at once leaves the water of the last one in the air, and its lamps begin where they were", () => {
  const programme = new Programme();
  const jets = jetsFor(240).filter((jet) => jet.group === "crown");
  programme.advance(10, false);
  programme.play("show");
  run(programme, 10, 10 + 36);
  programme.end();
  programme.advance(47, false);
  const water = programme.water(jets, 42);
  const { is } = programme.lamp("crown");
  programme.play("show");
  assert.ok(programme.water(jets, 42) > water * 0.8, `${water.toFixed(2)} and then ${programme.water(jets, 42).toFixed(2)}`);
  assert.deepEqual(programme.lamp("crown").was, is);
  programme.end();
  programme.advance(80, false);
  programme.play("show");
  assert.equal(programme.before.name, "rest", "long after a show the low ring stays instead");
});
