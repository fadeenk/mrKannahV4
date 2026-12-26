// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { BREATH, PartyTime } from "../party/party-time.ts";
import type { Levels } from "../render/levels";
import { PARTY_AT } from "../sim/goal.ts";
import { Signals } from "../sim/signals.ts";
import { WeatherClock, weatherOf } from "./weather.ts";

const FRAME = 1 / 60;

/** A stormy night. `each` runs before every frame. Returns the seconds of the frames with lightning. */
function storm(seconds: number, each: (time: number, weather: ReturnType<typeof weatherOf>) => void): number[] {
  const weather = weatherOf({} as Levels);
  weather.wish.rain = 1;
  const clock = new WeatherClock(weather);
  const lit: number[] = [];
  for (let time = 0; time < seconds; time += FRAME) {
    each(time, weather);
    clock.update({ dt: FRAME, time, night: 1, calm: false });
    if (weather.flash.value > 0) lit.push(time);
  }
  return lit;
}

test("there is lightning in a stormy night, and none by a wish for quiet", () => {
  assert.ok(storm(300, () => undefined).length > 0);
  assert.deepEqual(storm(300, (_, weather) => (weather.noLightning = true)), []);
});

test("lightning and the party never share a second", () => {
  let seen = 0;
  for (let visit = 0; visit < 60; visit++) {
    const signals = new Signals();
    const party = new PartyTime(signals);
    let [from, to] = [Infinity, -Infinity];
    let on = false;
    signals.on("party", (now) => {
      on = now;
      seen += now ? 1 : 0;
    });
    // The first flash comes after 14 seconds: some goals fall beside it, and the parties of the others cover the next one.
    const goal = visit < 20 ? 13 + visit / 10 : 14 + visit;
    let scored = false;
    const lit = storm(110, (time, weather) => {
      if (!scored && time >= goal) {
        scored = true;
        signals.emit("goal", PARTY_AT);
      }
      party.update(FRAME, weather.flash.value > 0);
      weather.noLightning = on;
      if (on) [from, to] = [Math.min(from, time), time];
    });
    for (const time of lit) assert.ok(time < from - BREATH + 2 * FRAME || time > to + 0.98, `visit ${visit}: lightning at ${time}, party from ${from} to ${to}`);
  }
  assert.equal(seen, 60);
});
