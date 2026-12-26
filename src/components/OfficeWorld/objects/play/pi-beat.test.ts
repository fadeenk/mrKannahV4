// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { CardLight, LOADING } from "./pi-beat.ts";

const FRAME = 1 / 60;
/** The longest step of the world, seconds. */
const SLOW_FRAME = 0.05;

type Run = { on: number[]; off: number[]; falls: number[] };

/** How long the light stays the same, for each time that it changes, and when it goes out, seconds. */
function run(seconds: number, { frame = FRAME, uses = (_time: number): boolean => false } = {}): Run {
  const light = new CardLight();
  const out: Run = { on: [], off: [], falls: [] };
  let now = light.step(0);
  let since = 0;
  for (let i = 1; i < seconds / frame; i++) {
    const time = i * frame;
    if (uses(time)) light.use();
    const next = light.step(frame);
    if (next === now) continue;
    out[now ? "on" : "off"].push(time - since);
    if (now) out.falls.push(time);
    since = time;
    now = next;
  }
  return out;
}

const mostInOneSecond = (falls: readonly number[]): number =>
  Math.max(...falls.map((from, i) => falls.slice(i, i + 9).filter((time) => time < from + 1).length));

test("the light never seems to have stopped: it is dark for less than half a second at a time", () => {
  const { off } = run(600);
  assert.ok(Math.max(...off) < 0.5, `dark for ${Math.max(...off).toFixed(2)} s`);
});

test("each blink is long enough to be seen, and the light is on for about half of the time", () => {
  const { on, off } = run(600);
  assert.ok(Math.min(...on) > 0.12 && Math.min(...off) > 0.12, `${Math.min(...on)} and ${Math.min(...off)}`);
  const lit = on.reduce((a, b) => a + b, 0);
  const share = lit / (lit + off.reduce((a, b) => a + b, 0));
  assert.ok(share > 0.45 && share < 0.75, `on for ${(share * 100).toFixed(0)}%`);
});

test("the work comes in bursts, with a breath after each one", () => {
  const { off } = run(600);
  const breaths = off.filter((dark) => dark > 0.26).length;
  assert.ok(breaths > 200, `${breaths} in ten minutes`);
});

test("it never flashes more than 3 times in a second, whenever the visitor uses the board", () => {
  // Seldom, so that rest and work take turns at every moment of a round, and then as fast as a hand can.
  const habits = [() => false, (time: number) => time % 2.17 < FRAME, (time: number) => time % 0.23 < FRAME];
  for (const uses of habits)
    for (const frame of [FRAME, SLOW_FRAME]) {
      const most = mostInOneSecond(run(600, { frame, uses }).falls);
      assert.ok(most <= 3, `${most} with frames of ${frame.toFixed(3)} s`);
    }
});

test("using the board makes the card busier for a moment, and then nothing is different", () => {
  const always = run(60, { uses: () => true });
  assert.ok(Math.max(...always.off) < 0.2, `dark for ${Math.max(...always.off).toFixed(2)} s`);
  assert.ok(always.falls.length > run(60).falls.length * 1.5);

  const [used, left] = [new CardLight(), new CardLight()];
  used.use();
  for (let time = 0; time < 40; time += FRAME) {
    const same = used.step(FRAME) === left.step(FRAME);
    assert.ok(same || time < LOADING + 0.2, `different after ${time.toFixed(2)} s`);
  }
});
