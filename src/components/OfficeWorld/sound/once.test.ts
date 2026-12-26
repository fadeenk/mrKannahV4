// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { once } from "./once.ts";

test("a thing is made once, and again only after a failure", async () => {
  let calls = 0;
  const get = once(async () => {
    calls++;
    if (calls === 1) throw new Error("no memory");
    return calls;
  });
  await assert.rejects(get(), /no memory/);
  const [first, second] = [get(), get()];
  assert.equal(await first, 2);
  assert.equal(await second, 2);
  assert.equal(await get(), 2);
  assert.equal(calls, 2);
});
