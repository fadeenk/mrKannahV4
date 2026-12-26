// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { SignGlow } from "./sign-glow.ts";

const FRAME = 1 / 60;

function run(sign: SignGlow, seconds: number, on: boolean, calm: boolean): number[] {
  const seen: number[] = [];
  for (let t = 0; t < seconds; t += FRAME) seen.push(sign.step(FRAME, on, calm));
  return seen;
}

/** How often the light falls by a tenth or more after it rose. */
function flashes(levels: readonly number[]): number {
  let count = 0;
  let top = 0;
  let low = 0;
  let rising = true;
  for (const level of levels) {
    if (rising) {
      top = Math.max(top, level);
      if (level < top - 0.1) {
        count++;
        rising = false;
        low = level;
      }
    } else {
      low = Math.min(low, level);
      if (level > low + 0.1) {
        rising = true;
        top = level;
      }
    }
  }
  return count;
}

test("the sign is dark until it is switched on, then flickers at most twice and burns", () => {
  const sign = new SignGlow();
  assert.ok(run(sign, 1, false, false).every((level) => level === 0));
  const start = run(sign, 1.5, true, false);
  // Three flashes within one second can harm somebody.
  assert.equal(flashes(start), 2);
  assert.equal(start[start.length - 1], 1);
  assert.ok(start.every((level) => level >= 0 && level <= 1));
});

test("for a visitor who asked for less motion the sign goes on without a flicker", () => {
  const start = run(new SignGlow(), 1, true, true);
  assert.equal(flashes(start), 0);
  assert.equal(start[start.length - 1], 1);
});

test("the sign goes dark after it is switched off, and a quick second start does not jump", () => {
  const sign = new SignGlow();
  run(sign, 2, true, false);
  const off = run(sign, 0.1, false, false);
  const left = off[off.length - 1];
  assert.ok(left > 0.5 && left < 1);
  const [again] = run(sign, FRAME / 2, true, false);
  assert.ok(Math.abs(again - left) < 0.08, `from ${left} to ${again}`);
  assert.equal(run(sign, 3, false, false).at(-1), 0);
});
