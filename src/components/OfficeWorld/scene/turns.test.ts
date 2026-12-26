// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { deferred } from "./deferred.ts";
import { Turns } from "./turns.ts";

const soon = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

test("one thing runs at a time, in the order in which they asked", async () => {
  const turns = new Turns();
  const log: string[] = [];
  const job = (name: string) => async (): Promise<void> => {
    log.push(`${name} begins`);
    await soon();
    log.push(`${name} ends`);
  };
  await Promise.all([turns.take(job("a")), turns.take(job("b"))]);
  assert.deepEqual(log, ["a begins", "a ends", "b begins", "b ends"]);
});

test("what the visitor needs goes before everything that waits, also when the need comes late", async () => {
  const turns = new Turns();
  const log: string[] = [];
  const first = deferred<void>();
  let wanted = "";
  const add = (name: string): Promise<unknown> =>
    turns.take(
      async () => log.push(name),
      () => (name === wanted ? 1 : 0),
    );
  const all = [turns.take(() => first.promise), add("motel"), add("house"), add("wall")];
  await soon();
  wanted = "wall";
  first.resolve();
  await Promise.all(all);
  assert.deepEqual(log, ["wall", "motel", "house"]);
});

test("a thing that fails tells its owner and stops nobody else", async () => {
  const turns = new Turns();
  const broken = turns.take(() => Promise.reject(new Error("a test")));
  const next = turns.take(async () => "done");
  await assert.rejects(broken, /a test/);
  assert.equal(await next, "done");
  assert.equal(await turns.take(async () => "later"), "later");
});
