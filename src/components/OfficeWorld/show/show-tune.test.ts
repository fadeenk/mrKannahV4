// Run with: npm run test:office
import assert from "node:assert/strict";
import { test } from "node:test";
import { CALM, SHOW, SILENCE } from "./show-score.ts";
import { CALM_TUNE, SHOW_TUNE, type Note } from "./show-tune.ts";

const F_MAJOR = new Set([5, 7, 9, 10, 0, 2, 4]);
const during = (notes: readonly Note[], beat: number): Note[] => notes.filter(({ at, long }) => at <= beat && beat < at + long);

test("the music fits its water, in order, and stays in the key that the whole office shares", () => {
  for (const [tune, piece] of [[SHOW_TUNE, SHOW], [CALM_TUNE, CALM]] as const) {
    assert.ok(tune.length > 40);
    tune.forEach((note, i) => {
      assert.ok(note.at >= 0 && note.long > 0 && note.loud > 0 && note.loud <= 1, JSON.stringify(note));
      assert.ok(note.at + (note.who === "harp" ? 0 : note.long) <= piece.beats, `${note.who} at ${note.at} outlasts the water`);
      assert.ok(i === 0 || note.at >= tune[i - 1].at);
      for (const midi of note.midi) {
        assert.ok(F_MAJOR.has(midi % 12), `${note.who} at ${note.at}: ${midi} is outside F major`);
        assert.ok(midi >= 28 && midi <= 100);
      }
    });
  }
});

test("one beat is silent, and everything plays on the next", () => {
  const [from, to] = SILENCE;
  for (let beat = from; beat < to; beat += 0.05) assert.deepEqual(during(SHOW_TUNE, beat), [], `beat ${beat.toFixed(2)}`);
  const all = new Set(SHOW_TUNE.filter(({ at }) => at === to).map(({ who }) => who));
  for (const who of ["strings", "lead", "horn", "bass", "drum", "crash", "shot"] as const) assert.ok(all.has(who), who);
});

test("it grows from its beginning to its finale, and holds its breath before the build", () => {
  const force = (from: number, to: number): number =>
    SHOW_TUNE.filter(({ at, who }) => at >= from && at < to && who === "strings").reduce((most, { loud }) => Math.max(most, loud), 0);
  const parts = [force(0, 8), force(8, 16), force(16, 24), force(24, 32), force(32, 40), force(52, 60)];
  parts.forEach((loud, i) => assert.ok(i === 0 || loud > parts[i - 1], `part ${i}`));
  assert.ok(force(40, 44) < parts[0]);
});

test("a voice that sings alone never sounds two notes at once", () => {
  for (const who of ["lead", "horn", "bass"] as const) {
    const notes = SHOW_TUNE.filter((note) => note.who === who);
    notes.forEach(({ at }, i) => assert.ok(i === 0 || at >= notes[i - 1].at + notes[i - 1].long - 1e-9, `${who} at ${at}`));
  }
});
