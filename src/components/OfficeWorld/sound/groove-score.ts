/** The tune of the deck, written for this page: sixteen bars of slow, warm house in D minor. */

export const BPM = 100;
export const BARS = 16;
const STEPS = 16;
/** Seconds of a sixteenth note, and how late every second one comes. */
const STEP = 60 / BPM / 4;
const SWING = 0.17 * STEP;
export const LOOP_SECONDS = BARS * STEPS * STEP;

export type Note = { at: number; midi: number; level: number; seconds: number };
export type Chord = { at: number; notes: readonly number[]; level: number; seconds: number };
export type Hit = { at: number; level: number };
export type DrumName = "kick" | "clap" | "rim" | "hat" | "open" | "shaker";
export type Score = { chords: Chord[]; bass: Note[]; lead: Note[]; drums: Record<DrumName, Hit[]> };

/** When a step sounds, seconds from the start of the loop. */
export function when(bar: number, step: number): number {
  return (bar * STEPS + step) * STEP + (step % 2 === 1 ? SWING : 0);
}

const D_MINOR_9 = [53, 57, 60, 64, 69];
const G_MINOR_9 = [53, 58, 62, 65, 69];
const B_FLAT_9 = [53, 57, 60, 62, 65];
const C_SUS = [53, 58, 60, 62, 67];
const A_MINOR_7 = [52, 55, 60, 64, 67];

/** Root of the bass and the chord above it, bar by bar. */
const HARMONY: readonly (readonly [number, readonly number[]])[] = [
  [38, D_MINOR_9], [43, G_MINOR_9], [34, B_FLAT_9], [36, C_SUS],
  [38, D_MINOR_9], [43, G_MINOR_9], [34, B_FLAT_9], [36, C_SUS],
  [38, D_MINOR_9], [43, G_MINOR_9], [34, B_FLAT_9], [36, C_SUS],
  [34, B_FLAT_9], [33, A_MINOR_7], [43, G_MINOR_9], [36, C_SUS],
];

/** Step, level, length in steps. */
const STABS_EVEN = [[0, 0.8, 5], [6, 0.5, 2], [10, 0.7, 3.5]] as const;
const STABS_ODD = [[2, 0.75, 4], [7, 0.45, 1.5], [10, 0.7, 3], [15, 0.4, 1]] as const;
/** Step, half tones above the root, level, length in steps. */
const BASS_LINE = [[0, 0, 1, 2.6], [3, 0, 0.6, 1.2], [6, 7, 0.7, 1.6], [10, 0, 0.9, 2.4], [13, 12, 0.5, 0.9]] as const;

/** Bar, step, note, length in steps. It answers itself and leaves room. */
const LEAD = [
  [6, 10, 69, 2], [6, 13, 72, 2], [7, 2, 74, 6],
  [8, 0, 69, 3], [8, 3, 72, 3], [8, 6, 74, 4], [8, 10, 72, 5],
  [9, 2, 70, 4], [9, 6, 69, 4], [9, 10, 67, 5],
  [10, 0, 69, 3], [10, 3, 72, 3], [10, 6, 77, 4], [10, 10, 76, 4], [10, 14, 74, 2],
  [11, 4, 72, 4], [11, 8, 74, 7],
  [12, 0, 77, 3], [12, 3, 76, 3], [12, 6, 74, 4], [12, 10, 69, 5],
  [13, 2, 72, 4], [13, 6, 76, 4], [13, 10, 72, 5],
  [14, 0, 74, 4], [14, 4, 70, 4], [14, 8, 69, 4], [14, 12, 67, 4],
  [15, 4, 67, 3], [15, 7, 69, 3], [15, 10, 72, 6],
] as const;

/** `rnd` moves levels and times by a hair, as hands do. */
export function writeScore(rnd: () => number): Score {
  const score: Score = {
    chords: [],
    bass: [],
    lead: [],
    drums: { kick: [], clap: [], rim: [], hat: [], open: [], shaker: [] },
  };
  const loose = (level: number): number => level * (0.86 + 0.28 * rnd());
  const late = (): number => rnd() * 0.006;
  const hit = (drum: DrumName, bar: number, step: number, level: number): void => {
    score.drums[drum].push({ at: when(bar, step) + (drum === "kick" ? 0 : late()), level: loose(level) });
  };

  HARMONY.forEach(([root, notes], bar) => {
    const last = bar === BARS - 1;
    // The groove breathes for two beats before its last phrase.
    const pause = bar === 11;
    for (const [step, level, length] of bar % 2 ? STABS_ODD : STABS_EVEN)
      score.chords.push({ at: when(bar, step) + late(), notes, level: loose(level), seconds: length * STEP });
    if (bar >= 2)
      for (const [step, up, level, length] of BASS_LINE)
        if (!(pause && step > 6)) score.bass.push({ at: when(bar, step), midi: root + up, level: loose(level), seconds: length * STEP });

    for (const step of [0, 4, 8, 12]) if (!(pause && step >= 8)) hit("kick", bar, step, step === 0 ? 1 : 0.88);
    if (bar % 4 === 3 && !pause) hit("kick", bar, 14, 0.5);
    if (bar >= 1) for (const step of [4, 12]) hit("clap", bar, step, 0.8);
    if (last) for (const step of [13, 14, 15]) hit("clap", bar, step, 0.25 + 0.12 * (step - 13));
    for (const step of bar % 2 ? [7, 10] : [15]) hit("rim", bar, step, 0.4);
    for (const step of [2, 6, 10]) hit("hat", bar, step, 0.75);
    if (bar % 2) hit("open", bar, 14, 0.6);
    else hit("hat", bar, 14, 0.75);
    if (bar >= 4) for (let step = 0; step < STEPS; step++) if (step % 4 !== 2) hit("shaker", bar, step, step % 2 ? 0.5 : 0.3);
  });
  for (const [bar, step, midi, length] of LEAD)
    score.lead.push({ at: when(bar, step) + late(), midi, level: loose(0.75), seconds: length * STEP });
  return score;
}
