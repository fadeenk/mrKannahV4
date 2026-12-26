// Run with: npm run test:office
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { coatOf, refusal } from "../../objects/back/landing-coat.ts";
import { PAINTS } from "../../objects/back/landing-paint.ts";
import { Signals } from "../../sim/signals.ts";
import { SKINS } from "./list.ts";

type Module = typeof import("./unlock.ts");
type Store = Pick<Storage, "getItem" | "setItem">;

const page = globalThis as { window?: { localStorage: Store } };
afterEach(() => delete page.window);

let visits = 0;
/** The page as a visitor opens it: the module starts again with what the browser kept. */
async function visit(localStorage: Store): Promise<Module & { signals: Signals; said: string[]; leave: () => void }> {
  page.window = { localStorage };
  const module = (await import(`./unlock.ts?visit=${visits++}`)) as Module;
  const signals = new Signals();
  const said: string[] = [];
  return { ...module, signals, said, leave: module.openSkins(signals, (words) => said.push(words)) };
}

function browser(kept: Record<string, string> = {}): Store & { kept: Record<string, string> } {
  return { kept, getItem: (key) => kept[key] ?? null, setItem: (key, value) => void (kept[key] = value) };
}

/** Finds the balls from the first to this many. */
function find(signals: Signals, upTo: number, from = 1): void {
  for (let total = from; total <= upTo; total++) signals.emit("found", { stars: total, total });
}

test("a new visitor finds the skins locked, and six balls do not open them", async () => {
  const store = browser();
  const { unlocked, signals, said } = await visit(store);
  assert.equal(unlocked.dragon.read(), false);
  find(signals, 6);
  assert.equal(unlocked.dragon.read(), false);
  assert.deepEqual(store.kept, {});
  assert.deepEqual(said, []);
});

test("the seventh ball opens them, the browser keeps that one fact, and the line comes with the dragon", async () => {
  const store = browser();
  const { unlocked, signals, said } = await visit(store);
  let told = 0;
  unlocked.dragon.listen(() => told++);
  find(signals, 7);
  assert.equal(unlocked.dragon.read(), true);
  assert.equal(told, 1, "the open panel hears of it");
  assert.deepEqual(store.kept, { "office-dragon": "came" });
  assert.deepEqual(said, [], "the counter speaks at the seventh ball");
  signals.emit("dragon", true);
  assert.equal(said.length, 1);
  assert.match(said[0], /unlocked its skins/);
  signals.emit("dragon", false);
  signals.emit("dragon", true);
  assert.equal(said.length, 1, "a second call has no news");
});

test("the next visit finds them open, and a new hunt has no news", async () => {
  const store = browser();
  const first = await visit(store);
  find(first.signals, 7);
  first.leave();
  const { unlocked, signals, said } = await visit(store);
  assert.equal(unlocked.dragon.read(), true);
  find(signals, 7);
  signals.emit("dragon", true);
  assert.deepEqual(said, []);
});

test("a browser that refuses to store keeps them open for this visit alone", async () => {
  const refuses = (): never => {
    throw new DOMException("no", "SecurityError");
  };
  const store = { getItem: refuses, setItem: refuses };
  const { unlocked, signals, said } = await visit(store);
  assert.equal(unlocked.dragon.read(), false);
  find(signals, 7);
  signals.emit("dragon", true);
  assert.equal(unlocked.dragon.read(), true);
  assert.equal(said.length, 1);
  assert.equal((await visit(store)).unlocked.dragon.read(), false);
});

test("a browser that hides its storage is a new visitor", async () => {
  const hidden = {
    get localStorage(): never {
      throw new DOMException("no", "SecurityError");
    },
  };
  page.window = hidden;
  const { unlocked } = (await import(`./unlock.ts?visit=${visits++}`)) as Module;
  assert.equal(unlocked.dragon.read(), false);
});

test("what somebody else left under the key opens nothing", async () => {
  const { unlocked } = await visit(browser({ "office-dragon": "true", "office-goals": "5" }));
  assert.deepEqual([unlocked.dragon.read(), unlocked.goals.read()], [false, false]);
});

test("a dragon that came without the seven balls opens nothing", async () => {
  const { unlocked, signals, said } = await visit(browser());
  signals.emit("dragon", true);
  assert.equal(unlocked.dragon.read(), false);
  assert.deepEqual(said, []);
});

/** Scores from the first goal to this many. */
function score(signals: Signals, upTo: number, from = 1): void {
  for (let goals = from; goals <= upTo; goals++) signals.emit("goal", goals);
}

test("four goals open nothing, and the fifth opens the soccer skin at once, for good", async () => {
  const store = browser();
  const { unlocked, signals, said } = await visit(store);
  let told = 0;
  unlocked.goals.listen(() => told++);
  score(signals, 4);
  assert.equal(unlocked.goals.read(), false);
  assert.deepEqual(store.kept, {});
  score(signals, 5, 5);
  assert.equal(unlocked.goals.read(), true);
  assert.equal(told, 1, "the open panel hears of it");
  assert.deepEqual(store.kept, { "office-goals": "scored" });
  assert.deepEqual(said, [], "the news waits for the party");
  assert.equal((await visit(store)).unlocked.goals.read(), true);
});

test("the news of the soccer skin comes once, with the party", async () => {
  const store = browser();
  const { signals, said } = await visit(store);
  score(signals, 5);
  signals.emit("lost", "hunt");
  assert.deepEqual(said, []);
  signals.emit("party", true);
  assert.equal(said.length, 1);
  assert.match(said[0], /^You unlocked the soccer skin .* landing pad\.$/);
  signals.emit("party", false);
  score(signals, 9, 6);
  signals.emit("party", true);
  signals.emit("lost", "party");
  assert.equal(said.length, 1);
  const next = await visit(store);
  score(next.signals, 5);
  next.signals.emit("party", true);
  assert.deepEqual(next.said, [], "it was open already");
});

test("without a party the news of the soccer skin comes at once", async () => {
  const early = await visit(browser());
  early.signals.emit("lost", "party");
  score(early.signals, 4);
  assert.deepEqual(early.said, []);
  score(early.signals, 6, 5);
  assert.equal(early.said.length, 1);
  const late = await visit(browser());
  score(late.signals, 5);
  assert.deepEqual(late.said, []);
  late.signals.emit("lost", "party");
  assert.equal(late.said.length, 1, "it waited for a party that will not come");
});

test("a party without five goals opens nothing and says nothing", async () => {
  const { unlocked, signals, said } = await visit(browser());
  score(signals, 4);
  signals.emit("party", true);
  assert.equal(unlocked.goals.read(), false);
  assert.deepEqual(said, []);
});

test("the dragon does not open the soccer skin, and the goals do not open the dragon's skins", async () => {
  const store = browser();
  const dragon = await visit(store);
  find(dragon.signals, 7);
  dragon.signals.emit("dragon", true);
  assert.deepEqual([dragon.unlocked.dragon.read(), dragon.unlocked.goals.read()], [true, false]);
  assert.deepEqual(store.kept, { "office-dragon": "came" });
  const other = browser();
  const goals = await visit(other);
  score(goals.signals, 5);
  goals.signals.emit("party", true);
  assert.deepEqual([goals.unlocked.dragon.read(), goals.unlocked.goals.read()], [false, true]);
  assert.deepEqual(other.kept, { "office-goals": "scored" });
});

test("a browser that refuses to store keeps the soccer skin open for this visit alone", async () => {
  const refuses = (): never => {
    throw new DOMException("no", "SecurityError");
  };
  const store = { getItem: refuses, setItem: refuses };
  const { unlocked, signals, said } = await visit(store);
  score(signals, 5);
  signals.emit("party", true);
  assert.equal(unlocked.goals.read(), true);
  assert.equal(said.length, 1);
  assert.equal((await visit(store)).unlocked.goals.read(), false);
});

test("a page that is gone does not listen", async () => {
  const { unlocked, signals, leave } = await visit(browser());
  leave();
  find(signals, 7);
  score(signals, 5);
  assert.deepEqual([unlocked.dragon.read(), unlocked.goals.read()], [false, false]);
});

test("a locked skin says its name, that it is locked, and what opens it; a plain colour is never locked", async () => {
  const { unlocked } = await import("./unlock.ts");
  const how = {
    dragon: "Find the seven Dragon Balls to summon the dragon.",
    goals: "Score 5 goals in one visit to unlock it.",
  };
  for (const { id, name, by } of SKINS) {
    const coat = coatOf(id);
    assert.equal(coat?.by, by);
    for (const open of Object.values(unlocked)) open.write(true);
    assert.equal(refusal(coat), null);
    unlocked[by].write(false);
    assert.equal(refusal(coat), `${name} is locked. ${how[by]}`);
  }
  for (const open of Object.values(unlocked)) open.write(false);
  for (const { id } of PAINTS) {
    const coat = coatOf(id);
    assert.equal(coat?.by, null);
    assert.equal(refusal(coat), null);
  }
});

test("the goals give one skin, and the dragon the six others", () => {
  assert.deepEqual(SKINS.filter(({ by }) => by === "goals").map(({ id }) => id), ["soccer"]);
  assert.equal(SKINS.filter(({ by }) => by === "dragon").length, 6);
});

test("a list with three skins gives three, and the others are gone", () => {
  const three = SKINS.slice(0, 3);
  const there = SKINS.filter(({ id }) => coatOf(id, three));
  assert.deepEqual(there, three);
  for (const { id } of SKINS.slice(3)) assert.equal(coatOf(id, three), undefined);
  assert.ok(coatOf("orange", three), "the plain colours stay");
});

test("every coat has a name of its own", () => {
  const all = [...PAINTS, ...SKINS];
  assert.equal(new Set(all.map(({ id }) => id)).size, all.length);
  assert.equal(new Set(all.map(({ name }) => name)).size, all.length);
});
