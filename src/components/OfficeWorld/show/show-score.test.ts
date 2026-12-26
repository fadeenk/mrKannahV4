import assert from "node:assert/strict";
import { test } from "node:test";
import { lampAt, launchAt } from "./launch.ts";
import { airTime, dropAt, GROUPS, highAt, jetsFor, speedFor, type JetGroup } from "./jets.ts";
import { BEAT, CALM, IDLE, LAMPS, REST, SHOW, SILENCE, TALLEST, type Piece } from "./show-score.ts";

const PIECES = { REST, SHOW, IDLE, CALM } as const;
/** Metres that a jet of each group may reach. */
const MOST: Record<JetGroup, number> = { line: 21, outer: 18, inner: 26, crown: 42, centre: 70, left: 30, right: 30 };
const JETS = jetsFor(240);
const STEP = 0.05;
const beats = (piece: Piece): number[] => Array.from({ length: Math.ceil(piece.beats / STEP) + 1 }, (_, i) => i * STEP);

test("there is a jet for each number that a tier may ask for", () => {
  for (const count of [80, 140, 240]) {
    const jets = jetsFor(count);
    assert.ok(Math.abs(jets.length - count) <= 2, `${jets.length} for ${count}`);
    for (const group of GROUPS) assert.ok(jets.filter((jet) => jet.group === group).length >= 6, group);
  }
});

test("a drop comes back to the lake at the end of its air time", () => {
  for (const high of [2, 15, 40, TALLEST]) {
    const speed = speedFor(high);
    assert.ok(Math.abs(highAt(speed) - high) < 1e-9);
    assert.ok(Math.abs(dropAt(speed, airTime(speed)).y) < 0.05, `${high} m`);
  }
});

test("the show lasts 30 to 40 seconds and the calm one 20", () => {
  assert.ok(SHOW.beats * BEAT >= 30 && SHOW.beats * BEAT <= 40);
  assert.equal(CALM.beats * BEAT, 20);
});

test("the water stays within its bounds", () => {
  for (const [name, piece] of Object.entries(PIECES))
    for (const jet of JETS)
      for (const beat of beats(piece)) {
        const { high, sway, lean, flow } = launchAt(jet, piece, beat);
        assert.ok(Number.isFinite(high + sway + lean + flow));
        assert.ok(flow >= 0 && flow <= 1);
        assert.ok(high >= 0 && high <= MOST[jet.group] + 0.01, `${name} ${jet.group} ${high}`);
        assert.ok(Math.hypot(sway, lean) <= 0.5, `${name} ${jet.group} leans ${sway} ${lean}`);
      }
});

test("a pump changes its height smoothly while it runs", () => {
  for (const [name, piece] of Object.entries(PIECES))
    for (const jet of JETS.filter((_, i) => i % 5 === 0)) {
      let last = launchAt(jet, piece, 0);
      for (const beat of beats(piece).slice(1)) {
        const now = launchAt(jet, piece, beat);
        if (last.flow > 0.02 && now.flow > 0.02) assert.ok(Math.abs(now.high - last.high) < 1.9, `${name} ${jet.group} ${beat} ${last.high} ${now.high}`);
        last = now;
      }
    }
});

test("every group plays in the show, and all of them in the finale", () => {
  for (const jet of JETS) assert.ok(launchAt(jet, SHOW, 55).flow > 0.99, jet.group);
  for (const jet of JETS) assert.equal(launchAt(jet, SHOW, SHOW.beats).flow, 0, jet.group);
});

test("the tall jets reach their top on the first beat of the finale", () => {
  const jet = JETS.find(({ group }) => group === "centre");
  assert.ok(jet);
  const starts = beats(SHOW).find((beat) => launchAt(jet, SHOW, beat).flow > 0.5) ?? 0;
  const arrives = starts + speedFor(TALLEST) / 6 / BEAT;
  assert.ok(Math.abs(arrives - SILENCE[1]) < 0.3, `${arrives}`);
});

test("the lamps are nearly dark for one beat before the finale", () => {
  assert.equal(SILENCE[1] - SILENCE[0], 1);
  for (const group of GROUPS) {
    assert.ok(lampAt(SHOW.lamps[group], SILENCE[0] + 0.5).level <= 0.08, group);
    assert.ok(lampAt(SHOW.lamps[group], SILENCE[1] + 0.3).level >= 0.75, group);
  }
});

/** A flash is a pair of opposite changes of a tenth or more of the full light. */
function flashes(levels: readonly number[], perSecond: number): number {
  const turns: number[] = [];
  let [low, high, way] = [levels[0], levels[0], 0];
  levels.forEach((level, i) => {
    low = Math.min(low, level);
    high = Math.max(high, level);
    if (way >= 0 && level < high - 0.1) {
      turns.push(i);
      [way, low] = [-1, level];
    } else if (way <= 0 && level > low + 0.1) {
      turns.push(i);
      [way, high] = [1, level];
    }
  });
  return Math.max(0, ...turns.map((from) => turns.filter((i) => i >= from && i < from + perSecond).length)) / 2;
}

test("no lamp flashes more than three times a second", () => {
  const every = 0.02;
  for (const [name, piece] of Object.entries(PIECES))
    for (const group of GROUPS) {
      const levels = Array.from({ length: Math.round((piece.beats * BEAT) / every) }, (_, i) => lampAt(piece.lamps[group], (i * every) / BEAT).level);
      assert.ok(flashes(levels, 1 / every) <= 3, `${name} ${group}`);
      if (piece === CALM) levels.slice(1).forEach((level, i) => assert.ok(Math.abs(level - levels[i]) < 0.01, `${group} changes fast in the calm version`));
    }
});

test("cues stand in order and name a lamp that exists", () => {
  for (const piece of Object.values(PIECES))
    for (const group of GROUPS) {
      const cues = piece.lamps[group];
      cues.forEach(([at, level, color], i) => {
        assert.ok(i === 0 || at > cues[i - 1][0]);
        assert.ok(level >= 0 && level <= 1.4 && color in LAMPS);
      });
    }
});

test("the rest repeats without a seam", () => {
  for (const jet of JETS) {
    const [a, b] = [launchAt(jet, REST, 0), launchAt(jet, REST, REST.beats)];
    assert.ok(Math.abs(a.high - b.high) < 1e-6 && a.flow === b.flow);
  }
});
