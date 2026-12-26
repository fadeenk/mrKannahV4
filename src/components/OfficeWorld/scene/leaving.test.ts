// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { orLeave } from "./deferred.ts";
import { disposeAll } from "./dispose-all.ts";

const LEFT = new Error("left");
const endless = new Promise<never>(() => undefined);

test("work that never ends does not hold a visitor who leaves", async () => {
  const leaving = new AbortController();
  const held = orLeave(endless, leaving.signal);
  leaving.abort(LEFT);
  await assert.rejects(held, LEFT);
  await assert.rejects(orLeave(endless, leaving.signal), LEFT);
});

test("without a leave the work decides", async () => {
  const { signal } = new AbortController();
  assert.equal(await orLeave(Promise.resolve(3), signal), 3);
  await assert.rejects(orLeave(Promise.reject(new Error("broke")), signal), /broke/);
});

test("work that fails after the leave troubles nobody", async () => {
  const leaving = new AbortController();
  const late = orLeave(new Promise((_, reject) => setTimeout(() => reject(new Error("late")), 5)), leaving.signal);
  leaving.abort(LEFT);
  await assert.rejects(late, LEFT);
  await new Promise((resolve) => setTimeout(resolve, 15));
});

test("one thing that cannot be thrown away keeps none of the others", () => {
  const gone: string[] = [];
  const thing = (name: string) => ({ dispose: () => void gone.push(name) });
  const broken = {
    dispose: () => {
      throw new Error("a test");
    },
  };
  const { warn } = console;
  let said = 0;
  console.warn = () => void said++;
  try {
    disposeAll([thing("a"), broken, null, thing("b")]);
  } finally {
    console.warn = warn;
  }
  assert.deepEqual(gone, ["a", "b"]);
  assert.equal(said, 1);
});
