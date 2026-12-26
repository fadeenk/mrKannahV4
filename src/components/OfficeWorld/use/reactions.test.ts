import assert from "node:assert/strict";
import { test } from "node:test";
import type { Reaction, WorldObject } from "../objects/types";
import type { Frame, WorldContext } from "../scene/feature";
import { Reactions } from "./reactions.ts";

const world = {} as WorldContext;
const frame = {} as Frame;
const soon = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** An object that writes down what it is asked, and is ready when the test says so. */
function slow(id: string, extra: Partial<Reaction> = {}) {
  const heard: string[] = [];
  let made = 0;
  let finish = (): void => undefined;
  const object = {
    id,
    react: () => {
      made++;
      return new Promise<Reaction>((resolve) => {
        finish = () =>
          resolve({
            use: () => heard.push("use"),
            act: (action) => heard.push(action),
            close: () => heard.push("close"),
            dispose: () => heard.push("dispose"),
            ...extra,
          });
      });
    },
  } as unknown as WorldObject;
  return { object, heard, made: () => made, finish: () => finish() };
}

/** Keeps the warnings of one test out of the report, and hands them over. */
async function hearWarnings(run: () => Promise<void>): Promise<string[]> {
  const { warn } = console;
  const heard: string[] = [];
  console.warn = (text: string) => heard.push(text);
  try {
    await run();
  } finally {
    console.warn = warn;
  }
  return heard;
}

test("an object used twice while it loads is made once and reacts once", async () => {
  const reactions = new Reactions(world);
  const lamp = slow("lamp");
  reactions.use(lamp.object);
  reactions.use(lamp.object);
  await soon();
  lamp.finish();
  await soon();
  assert.equal(lamp.made(), 1);
  assert.deepEqual(lamp.heard, ["use"]);
  reactions.use(lamp.object);
  assert.deepEqual(lamp.heard, ["use", "use"]);
  assert.equal(lamp.made(), 1);
});

test("a panel closed before its object is ready leaves the object at rest", async () => {
  const reactions = new Reactions(world);
  const lamp = slow("lamp");
  reactions.use(lamp.object);
  reactions.act("lamp", "next");
  reactions.close("lamp");
  await soon();
  lamp.finish();
  await soon();
  assert.deepEqual(lamp.heard, []);
});

test("an object that cannot load, or that breaks later, leaves the others alone", async () => {
  const reactions = new Reactions(world);
  const lamp = slow("lamp");
  const missing = { id: "missing", react: () => Promise.reject(new Error("404")) } as unknown as WorldObject;
  const thrower = {
    id: "thrower",
    react: () => {
      throw new Error("at once");
    },
  } as unknown as WorldObject;
  const breaks = slow("breaks", {
    update: () => {
      throw new Error("in a frame");
    },
  });
  const warnings = await hearWarnings(async () => {
    for (const { object } of [lamp, breaks]) reactions.use(object);
    reactions.use(missing);
    reactions.use(thrower);
    await soon();
    lamp.finish();
    breaks.finish();
    await soon();
    reactions.update(frame);
    reactions.update(frame);
  });
  assert.equal(warnings.length, 3);
  assert.deepEqual(breaks.heard, ["use", "dispose"]);
  reactions.use(lamp.object);
  assert.deepEqual(lamp.heard, ["use", "use"]);
});

test("an object made ahead of its use waits for it, and one that failed is begun again only by a use", async () => {
  const reactions = new Reactions(world);
  const lamp = slow("lamp");
  assert.ok(reactions.isNew(lamp.object) && reactions.idle);
  reactions.prepare(lamp.object);
  assert.ok(!reactions.isNew(lamp.object) && !reactions.idle);
  await soon();
  lamp.finish();
  await soon();
  assert.ok(reactions.idle);
  assert.deepEqual(lamp.heard, []);
  reactions.use(lamp.object);
  assert.deepEqual(lamp.heard, ["use"]);
  assert.equal(lamp.made(), 1);

  let tries = 0;
  const missing = { id: "missing", react: () => (tries++, Promise.reject(new Error("404"))) } as unknown as WorldObject;
  await hearWarnings(async () => {
    reactions.prepare(missing);
    await soon();
    assert.equal(reactions.isNew(missing), false);
    reactions.use(missing);
    await soon();
  });
  assert.equal(tries, 2);
  assert.equal(reactions.isNew({ id: "plain" } as WorldObject), false, "nothing to make");
});

test("an object that is ready after the world has gone is thrown away", async () => {
  const reactions = new Reactions(world);
  const lamp = slow("lamp");
  reactions.use(lamp.object);
  await soon();
  reactions.dispose();
  lamp.finish();
  await soon();
  assert.deepEqual(lamp.heard, ["dispose"]);
});
