// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { BEAT, partyLight, type PartyLight } from "./party-light.ts";
import { BREATH, PARTY_SECONDS } from "./party-time.ts";

const FRAME = 1 / 120;
const luma = ([r, g, b]: PartyLight["color"]): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Linear light of a white wall far from the goal: half of it is the room's own light, the rest comes from the strips. */
const farWall = ({ house, strips, color }: PartyLight): number => house * (0.5 + strips * 0.12 * luma(color));
/** The wall behind the goal, `since` seconds after the goal: its light is mostly the one that flashes there (`levels.goal`). */
const goalWall = ({ house, goal, color }: PartyLight, since: number): number =>
  house * 0.25 + Math.max(goal, Math.max(0, 1 - since / 1.5) ** 1.6) * luma(color);

function curve(night: number, calm: boolean, wall: typeof goalWall = farWall): number[] {
  const out: number[] = [];
  for (let t = -BREATH; t <= PARTY_SECONDS; t += FRAME) out.push(wall(partyLight(t, night, calm), t + BREATH));
  return out;
}

/**
 * The moments of the flashes as WCAG 2.3.1 counts them: a rise and a fall of the light, or a fall and a rise, each by a
 * tenth of the full range or more.
 */
function flashes(light: number[]): number[] {
  const turns: number[] = [];
  let [low, high] = [light[0], light[0]];
  let last: "rise" | "fall" | null = null;
  light.forEach((v, i) => {
    [low, high] = [Math.min(low, v), Math.max(high, v)];
    const turn = last !== "rise" && v - low >= 0.1 ? "rise" : last !== "fall" && high - v >= 0.1 ? "fall" : null;
    if (!turn) return;
    last = turn;
    turns.push(i * FRAME);
    low = high = v;
  });
  return turns.filter((_, i) => i % 2 === 1);
}

const mostInASecond = (at: number[]): number => Math.max(0, ...at.map((from) => at.filter((t) => t >= from && t < from + 1).length));

for (const [name, night] of [["night", 1], ["day", 0]] as const) {
  test(`by ${name} the light flashes, but at most three times in any second`, () => {
    for (const wall of [farWall, goalWall]) {
      // The dark before the goal, which is the first flash itself.
      const at = flashes([0.25, ...curve(night, false, wall)]);
      assert.ok(at.length >= 10, `${at.length} flashes read as no party`);
      assert.ok(mostInASecond(at) <= 3, `${mostInASecond(at)} in one second`);
    }
  });

  test(`with less motion the light by ${name} comes and goes once and is steady between`, () => {
    const light = curve(night, true);
    assert.ok(flashes(light).length <= 1);
    const steady = light.slice((BREATH + 1.6) / FRAME, (BREATH + PARTY_SECONDS - 1.8) / FRAME);
    assert.ok(Math.max(...steady) - Math.min(...steady) < 1e-6);
    // Yet it is another light than before.
    assert.ok(Math.abs(steady[0] - light[0]) > 0.02);
  });
}

test("the beat is no faster than three in a second", () => assert.ok(1 / BEAT <= 3));

test("it begins and ends in the room's own light", () => {
  for (const night of [0, 1])
    for (const calm of [false, true])
      for (const t of [0, PARTY_SECONDS]) {
        const { house, strips, goal, share } = partyLight(t, night, calm);
        assert.ok(goal < 0.05, `${t} s: goal ${goal}`);
        assert.ok(Math.abs(house - 1) < 0.02 && share < 0.02, `${t} s: house ${house}, share ${share}`);
        assert.ok(Math.abs(strips - night) < 0.05, `${t} s: strips ${strips}`);
      }
});

test("no colour of it is a red that flashes", () => {
  for (let t = 0; t < PARTY_SECONDS; t += FRAME) {
    const [r, g, b] = partyLight(t, 1, false).color;
    assert.ok(r / (r + g + b) < 0.8, `at ${t}`);
  }
});
