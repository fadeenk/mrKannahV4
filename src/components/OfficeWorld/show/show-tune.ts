import { SILENCE } from "./show-score.ts";

/**
 * The music of the fountain show, written for it: sixteen slow bars in F major, on the beats of show-score.ts.
 * Plain data. sound/fountains.ts plays it.
 */

export type Voice =
  /** Chords that swell, a singing line, a mellow second line, the ground under them. */
  | "strings"
  | "lead"
  | "horn"
  | "bass"
  /** Plucked runs, and one small bell alone. */
  | "harp"
  | "bell"
  /** A kettledrum, a cymbal that grows, one that is struck, and the air that shoots the water up. */
  | "drum"
  | "swell"
  | "crash"
  | "shot";

/** Beats, MIDI notes, and 0 to 1 for how loud. */
export type Note = { who: Voice; at: number; long: number; midi: readonly number[]; loud: number };

/** Beat, beats, notes from low to high. The first is the ground, the others are the strings. */
type Chord = readonly [at: number, long: number, notes: readonly number[], loud: number];
type Line = readonly (readonly [at: number, long: number, midi: number])[];

const FINALE = SILENCE[1];
/** Everything stops a little before the silent beat, so that the beat is as good as silent. */
const STOPS = SILENCE[0] - 0.08;

const CHORDS: readonly Chord[] = [
  [0, 8, [41, 53, 60, 65, 67], 0.42],
  [8, 4, [41, 53, 60, 65, 69], 0.5],
  [12, 4, [40, 55, 60, 64, 67], 0.5],
  [16, 4, [38, 53, 57, 62, 65], 0.56],
  [20, 4, [34, 53, 58, 62, 65], 0.56],
  [24, 4, [33, 57, 60, 65, 69], 0.62],
  [28, 2, [34, 58, 62, 65, 70], 0.64],
  [30, 2, [36, 55, 60, 64, 72], 0.66],
  [32, 2, [38, 57, 62, 65, 69], 0.7],
  [34, 2, [33, 57, 60, 64, 69], 0.7],
  [36, 2, [34, 58, 62, 65, 70], 0.74],
  [38, 2, [33, 57, 60, 65, 72], 0.7],
  [40, 4, [43, 58, 62, 65, 69], 0.22],
  [44, 4, [43, 55, 58, 62, 65], 0.36],
  [48, 2, [36, 55, 58, 60, 65], 0.6],
  [50, STOPS - 50, [36, 55, 58, 64, 67], 0.8],
  [FINALE, 4, [29, 53, 60, 65, 69, 72], 1],
  [56, 2, [34, 58, 62, 65, 70, 74], 0.96],
  [58, 2, [36, 60, 64, 67, 72, 76], 1],
  [60, 3.4, [29, 53, 57, 60, 65, 69, 77], 0.9],
];

/** The theme reaches up a fifth, as the line of jets does. It comes back an octave higher in the finale. */
const LEAD: Line = [
  [8, 1, 65], [9, 2, 72], [11, 1, 69],
  [12, 1.5, 67], [13.5, 0.5, 72], [14, 2, 76],
  [16, 2, 77], [18, 1, 76], [19, 1, 74],
  [20, 1.5, 74], [21.5, 0.5, 72], [22, 1, 70], [23, 1, 72],
  [24, 1, 69], [25, 2, 77], [27, 1, 72],
  [28, 1.5, 74], [29.5, 0.5, 77], [30, 2, 79],
  // Call and answer, as the side rings do.
  [32, 1.5, 81], [33.5, 0.5, 77], [34, 1, 76], [35, 1, 72],
  [36, 1.5, 74], [37.5, 0.5, 77], [38, 1.7, 72],
  [44, 1, 67], [45, 1, 70], [46, 1, 74], [47, 1, 77], [48, 1, 79], [49, 0.5, 77], [49.5, 0.5, 79], [50, STOPS - 50, 82],
  [FINALE, 1, 77], [53, 2, 84], [55, 1, 81],
  [56, 1.5, 82], [57.5, 0.5, 86], [58, 1, 84], [59, 1, 88],
  [60, 3.2, 89],
];
const HORN: Line = [
  [24, 2, 60], [26, 2, 65], [28, 2, 65], [30, 2, 64],
  [32, 2, 62], [34, 2, 64], [36, 2, 62], [38, 1.8, 60],
  [46, 2, 58], [48, 2, 60], [50, STOPS - 50, 64],
  [FINALE, 2, 69], [54, 2, 72], [56, 2, 70], [58, 2, 67], [60, 3, 65],
];
const BELL: Line = [
  [40, 1, 81], [41, 1, 77], [42, 1.5, 74], [43.5, 0.5, 77],
  [60, 3, 89], [60.5, 3, 93],
];

/** Drum notes that follow the bass, and the roll before the silence. */
const DRUMS: readonly (readonly [at: number, midi: number, loud: number])[] = [
  [8, 41, 0.4], [16, 38, 0.5], [24, 45, 0.5], [28, 46, 0.42], [30, 48, 0.5], [32, 38, 0.6], [34, 45, 0.5], [36, 46, 0.6], [38, 45, 0.5],
  [FINALE, 41, 1], [54, 41, 0.6], [55.5, 41, 0.5], [56, 46, 0.85], [58, 48, 0.8], [59, 48, 0.6], [59.5, 48, 0.7], [60, 41, 1],
];

/** Which notes of its chord the harp picks, in eighths or sixteenths. */
const WAVES = [0, 1, 2, 3, 4, 3, 2, 1];

function harp(): Note[] {
  const notes: Note[] = [];
  const pick = (at: number, midi: number, loud: number): void => void notes.push({ who: "harp", at, long: at < STOPS ? Math.min(1, STOPS - at) : 1, midi: [midi], loud });
  // Small runs, each a little higher, while the first jets run out from the middle of the line.
  [[0.5, 65], [2.5, 69], [4.5, 72], [6.5, 77]].forEach(([from, top], i) => {
    const run = [53, 55, 60, 65, 67, 72, 77, 79, 84].filter((midi) => midi <= top + 7).slice(-6);
    run.forEach((midi, k) => pick(from + k * 0.25, midi, 0.3 + 0.08 * i + 0.02 * k));
  });
  for (const [at, long, [, ...chord], loud] of CHORDS) {
    if (at < 8 || at === 40 || at === 60) continue;
    const step = at < 32 ? 0.5 : 0.25;
    const tones = [...chord.slice(-3), ...chord.slice(-3).map((midi) => midi + 12)].sort((a, b) => a - b);
    for (let k = 0; k * step < long - 0.01; k++) {
      const climb = at >= 44 && at < FINALE ? Math.floor((at + k * step - 44) / 2.4) : 0;
      const midi = tones[(WAVES[k % WAVES.length] + climb) % tones.length] + (at >= FINALE ? 12 : 0);
      pick(at + k * step, midi, loud * (k % 4 === 0 ? 0.62 : 0.44));
    }
  }
  // The last run up, with the last water.
  [65, 69, 72, 77, 81, 84, 89, 93, 96].forEach((midi, k) => pick(59.5 + k * 0.125, midi, 0.5 + k * 0.03));
  return notes;
}

function roll(): Note[] {
  const from = 47.5;
  const count = Math.floor((STOPS - from) / 0.125);
  return Array.from({ length: count }, (_, i) => ({ who: "drum", at: from + i * 0.125, long: 0.12, midi: [36], loud: 0.06 + 0.4 * (i / count) ** 2 }));
}

const line = (who: Voice, notes: Line, loud: (at: number) => number): Note[] =>
  notes.map(([at, long, midi]) => ({ who, at, long, midi: [midi], loud: loud(at) }));
const loudAt = (at: number): number => [...CHORDS].reverse().find(([from]) => at >= from)?.[3] ?? 0.4;

const inOrder = (notes: Note[]): Note[] => notes.sort((a, b) => a.at - b.at);

export const SHOW_TUNE: readonly Note[] = inOrder([
  ...CHORDS.flatMap(([at, long, [ground, ...midi], loud]): Note[] => [
    { who: "strings", at, long, midi, loud },
    { who: "bass", at, long, midi: [ground], loud },
  ]),
  ...line("lead", LEAD, (at) => loudAt(at) * (at >= 44 && at < 48 ? 0.8 : 1)),
  ...line("horn", HORN, (at) => loudAt(at) * 0.85),
  ...line("bell", BELL, (at) => (at < 50 ? 0.7 : 0.55)),
  ...harp(),
  ...DRUMS.map(([at, midi, loud]): Note => ({ who: "drum", at, long: 1, midi: [midi], loud })),
  ...roll(),
  ...[[6, 2, 0.35], [14, 2, 0.3], [22, 2, 0.35], [30, 2, 0.45], [47, STOPS - 47, 1]].map(([at, long, loud]): Note => ({ who: "swell", at, long, midi: [], loud })),
  ...[[8, 0.3], [32, 0.5], [FINALE, 1], [56, 0.55], [60, 0.8]].map(([at, loud]): Note => ({ who: "crash", at, long: 2, midi: [], loud })),
  ...[[32, 0.5], [34, 0.5], [36, 0.55], [38, 0.55], [FINALE, 1], [54, 0.5], [56, 0.7], [58, 0.6]].map(([at, loud]): Note => ({ who: "shot", at, long: 1, midi: [], loud })),
]);

/** The calm version: the same harmony at half the pace, no drum, and the theme once as the water stands highest. */
const CALM_CHORDS: readonly Chord[] = [
  [0, 4, [41, 53, 60, 65, 67], 0.3],
  [4, 4, [38, 53, 57, 62, 65], 0.36],
  [8, 4, [34, 53, 58, 62, 65], 0.42],
  [12, 4, [36, 55, 60, 64, 67], 0.48],
  [16, 4, [41, 53, 60, 65, 69], 0.52],
  [20, 4, [34, 53, 58, 62, 65], 0.44],
  [24, 3, [36, 55, 58, 60, 64], 0.36],
  [27, 4.4, [41, 53, 57, 60, 65], 0.3],
];
const CALM_LEAD: Line = [
  [8, 2, 65], [10, 2, 70], [12, 2, 67], [14, 2, 72],
  [16, 1, 65], [17, 2, 72], [19, 1, 69], [20, 2, 70], [22, 2, 65], [24, 3, 64], [27, 4, 65],
];

export const CALM_TUNE: readonly Note[] = inOrder([
  ...CALM_CHORDS.flatMap(([at, long, [ground, ...midi], loud]): Note[] => [
    { who: "strings", at, long, midi, loud },
    { who: "bass", at, long, midi: [ground], loud: loud * 0.8 },
    ...Array.from({ length: Math.floor(long) }, (_, k): Note => ({ who: "harp", at: at + k, long: 1, midi: [midi[k % midi.length] + 12], loud: loud * 0.7 })),
  ]),
  ...line("horn", CALM_LEAD, () => 0.42),
]);
