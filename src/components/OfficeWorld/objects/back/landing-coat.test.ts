// Run with: npm run test:office
import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { SKINS } from "../../scene/skins/list.ts";
import { unlocked } from "../../scene/skins/unlock.ts";
import { rememberCoat, rememberedCoat } from "./landing-coat.ts";
import { PAINTS } from "./landing-paint.ts";

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type State = typeof import("./landing-state.ts");

const page = globalThis as { window?: { readonly localStorage: Store } };
afterEach(() => {
  delete page.window;
  for (const open of Object.values(unlocked)) open.write(false);
});

function browser(kept: Record<string, string> = {}): Store & { kept: Record<string, string> } {
  return {
    kept,
    getItem: (key) => kept[key] ?? null,
    setItem: (key, value) => void (kept[key] = value),
    removeItem: (key) => void delete kept[key],
  };
}

let visits = 0;
/** The page as a visitor opens it: the drone's coat starts again with what the browser kept. */
async function visit(localStorage: Store): Promise<State> {
  page.window = { localStorage };
  return (await import(`./landing-state.ts?visit=${visits++}`)) as State;
}

test("a new visitor flies in white", async () => {
  const store = browser();
  assert.equal((await visit(store)).wornCoat.read(), "white");
  assert.deepEqual(store.kept, {}, "a visit without a choice stores nothing");
});

test("the next visit starts in the coat that was chosen last, a colour or a skin", async () => {
  for (const open of Object.values(unlocked)) open.write(true);
  const store = browser();
  page.window = { localStorage: store };
  for (const { id } of [...PAINTS, ...SKINS]) {
    rememberCoat(id);
    assert.deepEqual(store.kept, { "office-coat": id });
    assert.equal((await visit(store)).wornCoat.read(), id);
  }
});

test("a skin that this browser may not wear gives white, and shows once the dragon came", () => {
  page.window = { localStorage: browser({ "office-coat": "galaxy" }) };
  assert.equal(rememberedCoat(), "white");
  unlocked.goals.write(true);
  assert.equal(rememberedCoat(), "white", "the goals do not open it");
  unlocked.dragon.write(true);
  assert.equal(rememberedCoat(), "galaxy");
});

test("the soccer skin without its goals gives white, also where the dragon came", () => {
  page.window = { localStorage: browser({ "office-coat": "soccer" }) };
  unlocked.dragon.write(true);
  assert.equal(rememberedCoat(), "white");
  unlocked.goals.write(true);
  assert.equal(rememberedCoat(), "soccer");
});

test("a value that is no coat gives white", () => {
  for (const open of Object.values(unlocked)) open.write(true);
  for (const value of ["", "White", "plaid", "null", "__proto__", "constructor", '{"id":"orange"}', "orange "]) {
    page.window = { localStorage: browser({ "office-coat": value }) };
    assert.equal(rememberedCoat(), "white", JSON.stringify(value));
  }
});

test("a browser that refuses or hides its storage gives white, without an error", async () => {
  const refuses = (): never => {
    throw new DOMException("no", "SecurityError");
  };
  assert.equal((await visit({ getItem: refuses, setItem: refuses, removeItem: refuses })).wornCoat.read(), "white");
  rememberCoat("orange");
  page.window = {
    get localStorage(): never {
      return refuses();
    },
  };
  rememberCoat("orange");
  assert.equal(rememberedCoat(), "white");
});

test("a full storage does not bring an older coat back", () => {
  const store = browser({ "office-coat": "red" });
  store.setItem = () => {
    throw new DOMException("full", "QuotaExceededError");
  };
  page.window = { localStorage: store };
  rememberCoat("orange");
  assert.equal(rememberedCoat(), "white");
});

test("a visitor who leaves the page and comes back finds the coat again", async () => {
  const state = await visit(browser());
  state.wornCoat.write("orange");
  rememberCoat("orange");
  state.forgetPad();
  assert.equal(state.wornCoat.read(), "orange");
});
