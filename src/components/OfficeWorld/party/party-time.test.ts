// Run with: npm run test:office
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { PARTY_AT } from "../sim/goal.ts";
import { Signals } from "../sim/signals.ts";
import { BREATH, PARTY_SECONDS, PartyTime } from "./party-time.ts";

const FRAME = 1 / 60;
let signals: Signals;
let time: PartyTime;
let heard: boolean[];

beforeEach(() => {
  signals = new Signals();
  time = new PartyTime(signals);
  heard = [];
  signals.on("party", (on) => heard.push(on));
});

function pass(seconds: number): void {
  for (let t = 0; t < seconds; t += FRAME) time.update(FRAME);
}
function score(from: number, to = from): void {
  for (let n = from; n <= to; n++) {
    signals.emit("goal", n);
    pass(BREATH + 0.15);
  }
}

test("the fifth goal starts one party, and no other goal does", () => {
  score(1, PARTY_AT - 1);
  assert.deepEqual(heard, []);
  assert.equal(time.on, false);
  score(PARTY_AT);
  assert.deepEqual(heard, [true]);
  assert.equal(time.on, true);
  score(PARTY_AT + 1, PARTY_AT + 3);
  pass(PARTY_SECONDS);
  assert.deepEqual(heard, [true, false]);
  assert.equal(time.on, false);
  score(PARTY_AT + 4, PARTY_AT * 3);
  pass(PARTY_SECONDS * 2);
  assert.deepEqual(heard, [true, false]);
});

test("it lasts some seconds and tells how old it is", () => {
  score(PARTY_AT);
  const from = time.age;
  pass(1);
  assert.ok(Math.abs(time.age - from - 1) < 0.02);
  pass(PARTY_SECONDS - 2);
  assert.deepEqual(heard, [true]);
  pass(1);
  assert.deepEqual(heard, [true, false]);
});

test("code that loads after the fifth goal has the party at the next one", () => {
  score(PARTY_AT + 2);
  assert.deepEqual(heard, [true]);
});

for (const other of ["dragon", "show"] as const) {
  test(`it waits until the ${other} is over`, () => {
    signals.emit(other, true);
    score(PARTY_AT);
    pass(30);
    assert.deepEqual(heard, []);
    signals.emit(other, false);
    pass(2);
    assert.deepEqual(heard, [true]);
  });

  test(`it makes room for a ${other} that begins meanwhile, and does not come back`, () => {
    score(PARTY_AT);
    signals.emit(other, true);
    pass(FRAME);
    assert.deepEqual(heard, [true, false]);
    signals.emit(other, false);
    pass(60);
    assert.deepEqual(heard, [true, false]);
  });
}

test("a dragon that is called but not there yet keeps it waiting, and does not end it", () => {
  signals.emit("dragonCalled");
  score(PARTY_AT);
  pass(8);
  assert.deepEqual(heard, []);
  signals.emit("dragon", true);
  pass(30);
  signals.emit("dragon", false);
  pass(2);
  assert.deepEqual(heard, [true]);
  signals.emit("dragonCalled");
  pass(1);
  assert.deepEqual(heard, [true]);
});

test("the dragon and the show at once: it waits for the last one", () => {
  signals.emit("show", true);
  signals.emit("dragon", true);
  score(PARTY_AT);
  signals.emit("show", false);
  pass(5);
  assert.deepEqual(heard, []);
  signals.emit("dragon", false);
  pass(2);
  assert.deepEqual(heard, [true]);
});

test("it ends with the world: nobody waits for its end, and it hears nothing more", () => {
  score(PARTY_AT);
  time.dispose();
  assert.deepEqual(heard, [true, false]);
  const late = new PartyTime(signals);
  late.dispose();
  score(PARTY_AT);
  assert.deepEqual(heard, [true, false]);
});
