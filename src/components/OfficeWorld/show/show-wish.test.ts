// Run with: npm run test:office
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { Vector3 } from "three";
import { SPAWN } from "../../../data/office-world.ts";
import { PLACES } from "../objects/places.ts";
import { Signals } from "../sim/signals.ts";
import { forgetShow, showNews } from "./show-now.ts";
import { ShowWish } from "./show-wish.ts";

const RAIL = { position: new Vector3(2.5, 1.34, 1.18) };
const DESK = { position: new Vector3(...SPAWN.position) };
const OVER_THE_CITY = { position: new Vector3(1.6, 6, 30) };

let signals: Signals;
let wish: ShowWish;
/** How often the show was asked, and heard it. */
let starts: number;

beforeEach(() => {
  forgetShow();
  signals = new Signals();
  wish = new ShowWish(signals);
  starts = 0;
});

/** The show has had its first frame. */
function comes(at = RAIL): void {
  signals.on("askShow", (on) => on && starts++);
  wish.update("here", at);
}

test("an early wish says that the show is on its way, and starts it once it is here", () => {
  wish.update("coming", RAIL);
  assert.equal(showNews.read(), "none");
  signals.emit("askShow", true);
  assert.equal(showNews.read(), "comes");
  for (let i = 0; i < 100; i++) wish.update("coming", RAIL);
  assert.equal(showNews.read(), "comes");
  comes();
  assert.equal(starts, 1);
  assert.equal(showNews.read(), "none");
  wish.update("here", RAIL);
  assert.equal(starts, 1);
});

test("a show that is here hears a wish once, and nobody else keeps it", () => {
  comes();
  signals.emit("askShow", true);
  wish.update("here", RAIL);
  assert.equal(starts, 1);
  assert.equal(showNews.read(), "none");
});

test("whoever goes somewhere else wants no show any more", () => {
  for (const away of [DESK, OVER_THE_CITY]) {
    signals.emit("askShow", true);
    wish.update("coming", away);
    assert.equal(showNews.read(), "none");
    wish.update("coming", RAIL);
  }
  comes();
  assert.equal(starts, 0);
});

test("the balcony and the button are places where a wish stays", () => {
  const { at } = (PLACES.find(({ id }) => id === "balcony") as (typeof PLACES)[number]).view;
  signals.emit("askShow", true);
  wish.update("coming", { position: new Vector3(...at) });
  assert.equal(showNews.read(), "comes");
});

test("a flight to the button keeps the wish, and the show waits until the drone is there", () => {
  signals.emit("flying", "show");
  signals.emit("askShow", true);
  wish.update("coming", OVER_THE_CITY);
  assert.equal(showNews.read(), "comes");
  comes(OVER_THE_CITY);
  assert.equal(starts, 0);
  signals.emit("flying", null);
  wish.update("here", RAIL);
  assert.equal(starts, 1);
});

test("a show that did not load says so, until the visitor goes", () => {
  signals.emit("askShow", true);
  wish.update("lost", RAIL);
  assert.equal(showNews.read(), "lost");
  wish.update("lost", DESK);
  assert.equal(showNews.read(), "none");
  signals.emit("askShow", true);
  assert.equal(showNews.read(), "lost");
});

test("it stops listening with the world", () => {
  wish.dispose();
  signals.emit("askShow", true);
  assert.equal(showNews.read(), "none");
});
