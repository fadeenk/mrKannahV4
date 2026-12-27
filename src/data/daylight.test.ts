import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { modeAt, sunHours } from "./daylight.ts";

const home = process.env.TZ;
afterEach(() => {
  if (home === undefined) delete process.env.TZ;
  else process.env.TZ = home;
});

const NORTH = "America/New_York";
const SOUTH = "Australia/Sydney";

function at(zone: string, local: string): Date {
  process.env.TZ = zone;
  return new Date(local);
}

const clock = (hours: number): string => {
  const minutes = Math.round(hours * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
};

const near = (hours: number, wanted: string): void => {
  const [h, m] = wanted.split(":").map(Number);
  assert.ok(Math.abs(hours - (h + m / 60)) < 0.1, `${clock(hours)} is not near ${wanted}`);
};

test("noon is day and midnight is night, in each season and on both halves of the world", () => {
  for (const zone of [NORTH, SOUTH, "UTC", "Asia/Tokyo", "America/Sao_Paulo"])
    for (const day of ["2026-03-20", "2026-06-21", "2026-09-22", "2026-12-21"]) {
      assert.equal(modeAt(at(zone, `${day}T12:00`)), "day", `${zone} ${day}`);
      assert.equal(modeAt(at(zone, `${day}T00:00`)), "night", `${zone} ${day}`);
      assert.equal(modeAt(at(zone, `${day}T23:59`)), "night", `${zone} ${day}`);
    }
});

test("the light changes in the minute of dusk and of dawn", () => {
  for (const zone of [NORTH, SOUTH])
    for (const day of ["2026-06-21", "2026-12-21"]) {
      const { rise, set } = sunHours(at(zone, `${day}T12:00`));
      const midnight = new Date(`${day}T00:00`).getTime();
      const mode = (hours: number, minutes: number): string => modeAt(new Date(midnight + (hours * 60 + minutes) * 60_000));
      assert.deepEqual([mode(rise, -1), mode(rise, 1)], ["night", "day"], `dawn, ${zone} ${day}`);
      assert.deepEqual([mode(set, -1), mode(set, 1)], ["day", "night"], `dusk, ${zone} ${day}`);
    }
});

test("a winter evening gets dark earlier than a summer evening", () => {
  const june = sunHours(at(NORTH, "2026-06-21T12:00"));
  const december = sunHours(at(NORTH, "2026-12-21T12:00"));
  near(june.rise, "05:42");
  near(june.set, "20:18");
  near(december.rise, "07:09");
  near(december.set, "16:51");
  assert.equal(modeAt(at(NORTH, "2026-06-21T18:00")), "day");
  assert.equal(modeAt(at(NORTH, "2026-12-21T18:00")), "night");
});

test("the seasons turn around in a southern zone, with summer time or without it", () => {
  for (const zone of [SOUTH, "Australia/Brisbane", "Africa/Johannesburg", "America/Sao_Paulo", "America/Argentina/Mendoza", "Pacific/Auckland"]) {
    assert.equal(modeAt(at(zone, "2026-12-21T18:00")), "day", zone);
    assert.equal(modeAt(at(zone, "2026-06-21T18:00")), "night", zone);
  }
});

test("summer time moves the sun by an hour on the clock, and nothing else does", () => {
  const before = sunHours(at(NORTH, "2026-03-07T12:00"));
  const after = sunHours(at(NORTH, "2026-03-09T12:00"));
  assert.ok(Math.abs(after.set - before.set - 1) < 0.1);
  const [arizona, year] = [sunHours(at("America/Phoenix", "2026-06-21T12:00")), sunHours(at("UTC", "2026-06-21T12:00"))];
  assert.ok(Math.abs(arizona.set - year.set) < 0.02);
});
