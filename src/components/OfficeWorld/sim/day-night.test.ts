import assert from "node:assert/strict";
import { test } from "node:test";
import { chosenOf, dayNight, isAwaited, shownOf, startsWith, type DayNight, type DayNightEvent } from "./day-night.ts";

type Mode = DayNight["first"];

const press: DayNightEvent = { type: "press" };
const here: DayNightEvent = { type: "later", is: "here" };
const lost: DayNightEvent = { type: "later", is: "lost" };
const clock = (mode: Mode): DayNightEvent => ({ type: "clock", mode });
const hold = (by: "dragon" | "show"): DayNightEvent => ({ type: "hold", by, on: true });
const release = (by: "dragon" | "show"): DayNightEvent => ({ type: "hold", by, on: false });

const after = (first: Mode, ...events: DayNightEvent[]): DayNight => events.reduce(dayNight, startsWith(first));
const shown = (first: Mode, ...events: DayNightEvent[]): Mode => shownOf(after(first, ...events));

test("the world starts in the light of the clock, and follows it at dusk and at dawn", () => {
  assert.equal(shown("day"), "day");
  assert.equal(shown("night"), "night");
  assert.equal(shown("day", here, clock("night")), "night");
  assert.equal(shown("night", here, clock("day")), "day");
  assert.equal(shown("day", here, clock("night"), clock("day")), "day");
});

test("the visitor's choice holds through dusk and dawn", () => {
  assert.equal(shown("day", here, press), "night");
  assert.equal(shown("day", here, press, clock("night"), clock("day")), "night");
  assert.equal(shown("day", here, press, press, clock("night")), "day");
  assert.equal(shown("night", here, press, press, clock("day")), "night");
});

test("the light that loads last is awaited, and a second press takes the wish back", () => {
  for (const first of ["day", "night"] as const) {
    const other = first === "day" ? "night" : "day";
    assert.equal(shown(first, press), first);
    assert.equal(isAwaited(after(first, press)), true);
    assert.equal(shown(first, press, here), other);
    assert.equal(isAwaited(after(first, press, press)), false);
    assert.equal(shown(first, press, press, here), first);
    assert.equal(shown(first, press, press, here, press), other);
  }
});

test("dusk that comes before the maps of the night waits for them", () => {
  assert.equal(shown("day", clock("night")), "day");
  assert.equal(isAwaited(after("day", clock("night"))), true);
  assert.equal(shown("day", clock("night"), here), "night");
  assert.equal(shown("day", clock("night"), press, here), "day");
});

test("a light that is lost leaves the first one for the whole visit", () => {
  for (const first of ["day", "night"] as const) {
    const other = first === "day" ? "night" : "day";
    const state = after(first, press, lost, press, clock(other), hold("dragon"));
    assert.equal(shownOf(state), first);
    assert.equal(isAwaited(state), false);
  }
});

test("a dragon by day brings the night, and gives the day back", () => {
  assert.equal(shown("day", here, hold("dragon")), "night");
  assert.equal(shown("day", here, hold("dragon"), release("dragon")), "day");
  assert.equal(shown("night", here, press, hold("dragon"), release("dragon")), "day");
});

test("a dragon by night leaves the night as it is", () => {
  assert.equal(shown("night", here, hold("dragon"), release("dragon")), "night");
});

test("dusk or dawn behind the dragon shows when it has gone", () => {
  assert.equal(shown("day", here, hold("dragon"), clock("night"), release("dragon")), "night");
  assert.equal(shown("night", here, hold("dragon"), clock("day")), "night");
  assert.equal(shown("night", here, hold("dragon"), clock("day"), release("dragon")), "day");
});

test("a choice from before the dragon outlasts it, through dusk too", () => {
  assert.equal(shown("night", here, press, hold("dragon"), clock("day"), clock("night"), release("dragon")), "day");
  assert.equal(shown("day", here, press, hold("dragon"), release("dragon")), "night");
});

test("the visitor's choice under a dragon stays, whichever it is", () => {
  assert.equal(shown("day", here, hold("dragon"), press), "day");
  assert.equal(shown("day", here, hold("dragon"), press, release("dragon")), "day");
  assert.equal(shown("day", here, hold("dragon"), press, press, release("dragon")), "night");
});

test("each call follows the light of its own moment", () => {
  const twice = [hold("dragon"), release("dragon"), hold("dragon"), release("dragon")];
  assert.equal(shown("day", here, ...twice), "day");
  assert.equal(shown("day", here, ...twice, press, hold("dragon"), release("dragon")), "night");
});

test("the show that ends leaves the night to a dragon that is called", () => {
  assert.equal(shown("day", here, hold("dragon"), hold("show"), release("show")), "night");
  assert.equal(shown("day", here, hold("dragon"), hold("show"), release("show"), release("dragon")), "day");
  assert.equal(shown("day", here, hold("show"), release("dragon")), "night");
});

test("a wish for the day outlasts a show that begins before the day is here", () => {
  assert.equal(isAwaited(after("night", press, hold("show"))), true);
  assert.equal(isAwaited(after("night", press, hold("show"), press)), false);
  assert.equal(shown("night", press, hold("show"), press, here), "night");
  assert.equal(chosenOf(after("night", press, hold("show"))), "day");
});

test("the day that arrives in the show waits for its end", () => {
  assert.equal(shown("night", press, hold("show"), here), "night");
  assert.equal(shown("night", press, hold("show"), here, release("show")), "day");
});

test("a show by day gets its night when the night arrives", () => {
  assert.equal(isAwaited(after("day", hold("show"))), true);
  assert.equal(shown("day", hold("show"), here), "night");
  assert.equal(shown("day", hold("show"), here, release("show")), "day");
  assert.equal(shown("day", hold("show"), press, here), "day");
});
