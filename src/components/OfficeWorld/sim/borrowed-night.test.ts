// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { Signals } from "./signals.ts";
import { BorrowedNight } from "./borrowed-night.ts";

/** The page: it does what is asked, a moment later, and says so when the light changed. */
function page(night: boolean): {
  signals: Signals;
  borrowed: BorrowedNight;
  settle: () => void;
  press: () => void;
  isNight: () => boolean;
} {
  const signals = new Signals();
  let [is, wanted] = [night, night];
  signals.on("askNight", (now) => (wanted = now));
  const settle = (): void => {
    if (is === wanted) return;
    is = wanted;
    signals.emit("night", is);
  };
  const press = (): void => {
    wanted = !is;
    settle();
  };
  return { signals, borrowed: new BorrowedNight(signals, night), settle, press, isNight: () => is };
}

test("a dragon by day brings the night, and gives the day back", () => {
  const { borrowed, settle, isNight } = page(false);
  borrowed.take();
  settle();
  assert.equal(isNight(), true);
  borrowed.giveBack();
  settle();
  assert.equal(isNight(), false);
});

test("a dragon by night leaves the night as it is", () => {
  const { borrowed, settle, isNight } = page(true);
  borrowed.take();
  borrowed.giveBack();
  settle();
  assert.equal(isNight(), true);
});

test("the visitor's choice stays, whichever it is", () => {
  for (const presses of [1, 2]) {
    const { borrowed, settle, press, isNight } = page(false);
    borrowed.take();
    settle();
    for (let i = 0; i < presses; i++) press();
    const chosen = isNight();
    assert.equal(chosen, presses === 2);
    borrowed.giveBack();
    settle();
    assert.equal(isNight(), chosen);
  }
});

test("a visitor who goes to the night before the dragon asks keeps it", () => {
  const { borrowed, press, settle, isNight } = page(false);
  press();
  borrowed.take();
  borrowed.giveBack();
  settle();
  assert.equal(isNight(), true);
});

test("each call follows the light of its own moment", () => {
  const { borrowed, settle, press, isNight } = page(false);
  borrowed.take();
  settle();
  // A second call while the first still runs changes nothing.
  borrowed.take();
  borrowed.giveBack();
  settle();
  assert.equal(isNight(), false);
  press();
  borrowed.take();
  borrowed.giveBack();
  settle();
  assert.equal(isNight(), true);
});

test("a dragon that breaks gives the day back", () => {
  const { borrowed, settle, isNight } = page(false);
  borrowed.take();
  settle();
  borrowed.dispose();
  settle();
  assert.equal(isNight(), false);
});
