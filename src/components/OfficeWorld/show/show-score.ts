import { climbs, speedFor, type JetGroup } from "./jets.ts";

/**
 * What the fountains do, as plain data: the show, the short piece they play by themselves, the calm version, and the
 * rest between them. Times are beats. The music follows the same bars (show-tune.ts).
 */

export const BEAT = 0.625;
export const BAR = 4;

/** Beats, from and to. */
type Span = readonly [number, number];

export type Move = {
  who: readonly JetGroup[];
  /** The pumps run between these beats. */
  at: Span;
  /** Metres at the start and at the end. */
  high: Span;
  /** The jets begin one after another, over so many beats. */
  runs?: { from: "middle" | "ends" | "left" | "right" | "round"; beats: number };
  /** Waves of height along the group: how deep, 0 to 1, how many, and beats for one to pass. Below 0 they turn back. */
  wave?: { deep: number; turns: number; beats: number };
  /** The nozzles swing: metres aside for each metre a second, in the same waves. */
  sway?: { lean: number; turns: number; beats: number };
  /** All lean outward, at the start and at the end. */
  lean?: Span;
  /** Single shots: one each `every` beats, `long` beats long. They run along the group with `runs`. */
  shots?: { every: number; long: number };
};

/** Colours of the lamps under the water. */
export const LAMPS = { white: "#fff1dc", amber: "#ffb469", rose: "#ff8fa3", violet: "#b395ff", blue: "#7fb4ff", sea: "#7fe8d8" } as const;
export type LampColor = keyof typeof LAMPS;
/** Beat, strength, colour. Between two cues the light goes over from one to the other. */
export type Cue = readonly [beat: number, level: number, color: LampColor];

export type Piece = {
  beats: number;
  moves: readonly Move[];
  lamps: Record<JetGroup, readonly Cue[]>;
};

/** The low ring between the shows. It goes on for ever, so its waves fit into its length. */
export const REST: Piece = {
  beats: 32,
  moves: [{ who: ["outer"], at: [-400, 400], high: [2.6, 2.6], lean: [0.2, 0.2], wave: { deep: 0.35, turns: 2, beats: 16 } }],
  lamps: {
    line: [[0, 0, "white"]],
    outer: [[0, 0.42, "white"]],
    inner: [[0, 0.05, "white"]],
    crown: [[0, 0.05, "white"]],
    centre: [[0, 0.05, "white"]],
    left: [[0, 0, "white"]],
    right: [[0, 0, "white"]],
  },
};
const rests = (to: number): Move => ({ who: ["outer"], at: [-400, to], high: [2.6, 2.6], lean: [0.2, 0.2], wave: { deep: 0.35, turns: 2, beats: 16 } });

/** The tall jets start so long before the finale that their tops arrive on its first beat, in the dark. */
const FINALE = 52;
export const TALLEST = 68;
const LIFTS = climbs(speedFor(TALLEST)) / BEAT;
export const SILENCE: Span = [FINALE - 1, FINALE];

export const SHOW: Piece = {
  beats: 64,
  moves: [
    rests(1),
    // Overture: small jets run out from the middle of the line.
    { who: ["line"], at: [1, 8], high: [2, 4.5], runs: { from: "middle", beats: 5 }, wave: { deep: 0.4, turns: 3, beats: 4 } },
    { who: ["inner"], at: [4, 8], high: [1.5, 4], runs: { from: "round", beats: 2 }, lean: [0.1, 0.1] },
    // Theme: the line rises, the inner ring answers.
    { who: ["line"], at: [8, 16], high: [6, 12], wave: { deep: 0.45, turns: 1.5, beats: 8 } },
    { who: ["inner"], at: [8, 16], high: [5, 13], lean: [0.05, 0.12], wave: { deep: 0.2, turns: 3, beats: 8 } },
    { who: ["outer"], at: [12, 16], high: [3, 5], runs: { from: "round", beats: 3 }, lean: [0.02, 0.05] },
    // The line sways and the outer ring opens like a flower.
    { who: ["line"], at: [16, 24], high: [13, 15], sway: { lean: 0.32, turns: 1, beats: 4 } },
    { who: ["outer"], at: [16, 24], high: [6, 15], lean: [0.03, 0.42] },
    { who: ["inner"], at: [16, 24], high: [13, 17], lean: [0.12, 0.02] },
    // Second voice: the two rings turn against each other, and the side rings join.
    { who: ["outer"], at: [24, 32], high: [13, 15], lean: [0.3, 0.2], wave: { deep: 0.55, turns: 3, beats: 4 } },
    { who: ["inner"], at: [24, 32], high: [18, 22], lean: [0.04, 0.1], wave: { deep: 0.5, turns: 2, beats: -4 } },
    { who: ["line"], at: [24, 32], high: [8, 9], sway: { lean: 0.36, turns: 2.5, beats: 4 } },
    { who: ["left", "right"], at: [26, 32], high: [6, 17], lean: [0.05, 0.24], runs: { from: "round", beats: 1 } },
    // Shots run along the line, the side rings call and answer.
    { who: ["line"], at: [32, 40], high: [17, 19], shots: { every: 4, long: 1.1 }, runs: { from: "left", beats: 3 } },
    { who: ["left"], at: [32, 39], high: [25, 27], lean: [0.12, 0.12], shots: { every: 4, long: 1.8 } },
    { who: ["right"], at: [34, 40.6], high: [25, 27], lean: [0.12, 0.12], shots: { every: 4, long: 1.8 } },
    { who: ["outer"], at: [32, 40], high: [7, 9], lean: [0.35, 0.35], wave: { deep: 0.3, turns: 4, beats: 4 } },
    { who: ["inner"], at: [32, 39.5], high: [16, 10], lean: [0.1, 0.02] },
    { who: ["crown"], at: [34, 39.5], high: [22, 34], lean: [0.02, 0.14], runs: { from: "round", beats: 2 } },
    // Hush: one small ring alone.
    { who: ["inner"], at: [40, 45], high: [7, 11], lean: [0.2, 0.05], wave: { deep: 0.25, turns: 2, beats: 4 } },
    // Build: stairs from both ends, ring after ring, and the tall ones leave in the dark.
    { who: ["line"], at: [43.5, 52], high: [5, 17], runs: { from: "ends", beats: 5 } },
    { who: ["inner"], at: [45, 52], high: [11, 22], lean: [0.05, 0.05] },
    { who: ["outer"], at: [45, 52], high: [4, 16], runs: { from: "round", beats: 2 }, lean: [0.02, 0.3] },
    { who: ["left", "right"], at: [46, 52], high: [8, 25], runs: { from: "round", beats: 1.5 }, lean: [0.05, 0.16] },
    { who: ["crown"], at: [47, 52], high: [20, 38], lean: [0.05, 0.14] },
    { who: ["centre"], at: [FINALE - LIFTS, 59.5], high: [TALLEST, TALLEST], lean: [0.02, 0.055] },
    // Finale: everything.
    { who: ["line"], at: [52, 59], high: [19, 21], sway: { lean: 0.3, turns: 2, beats: 4 }, wave: { deep: 0.3, turns: 3, beats: 4 } },
    { who: ["outer"], at: [52, 59.5], high: [17, 15], lean: [0.36, 0.42], wave: { deep: 0.25, turns: 6, beats: 4 } },
    { who: ["inner"], at: [52, 60], high: [24, 26], lean: [0.06, 0.12], wave: { deep: 0.2, turns: 2, beats: -4 } },
    { who: ["left", "right"], at: [52, 59], high: [27, 30], lean: [0.2, 0.24], wave: { deep: 0.2, turns: 2, beats: 4 } },
    { who: ["crown"], at: [52, 60], high: [38, 42], lean: [0.16, 0.2] },
  ],
  lamps: {
    line: [[0, 0, "white"], [1, 0.2, "white"], [6, 0.7, "white"], [8, 0.95, "white"], [23, 0.95, "white"], [25, 0.8, "rose"], [31, 0.8, "rose"], [33, 1, "white"], [39, 1, "white"], [41, 0.1, "blue"], [43.5, 0.3, "blue"], [50.8, 0.95, "white"], [51.1, 0.06, "white"], [51.95, 0.06, "white"], [52.15, 1, "white"], [58, 0.95, "white"], [61, 0.35, "amber"], [64, 0.05, "amber"]],
    outer: [[0, 0.42, "white"], [2, 0.15, "white"], [11, 0.2, "white"], [14, 0.8, "white"], [17, 0.95, "amber"], [23, 1, "amber"], [26, 0.95, "violet"], [31, 0.95, "violet"], [34, 0.8, "blue"], [39, 0.7, "blue"], [41, 0.08, "blue"], [45, 0.2, "white"], [50.8, 0.95, "white"], [51.1, 0.06, "white"], [51.95, 0.06, "white"], [52.15, 0.95, "amber"], [59, 0.9, "amber"], [62, 0.35, "white"], [64, 0.3, "white"]],
    inner: [[0, 0.05, "white"], [4, 0.6, "white"], [10, 0.9, "white"], [23, 0.95, "white"], [26, 0.95, "blue"], [31, 0.95, "blue"], [34, 0.8, "white"], [39, 0.7, "rose"], [41, 0.75, "rose"], [44, 0.75, "violet"], [48, 0.8, "white"], [50.8, 0.95, "white"], [51.1, 0.08, "white"], [51.95, 0.08, "white"], [52.15, 0.8, "white"], [59, 0.75, "white"], [62, 0.3, "white"], [64, 0.08, "white"]],
    crown: [[0, 0, "white"], [33.5, 0.2, "white"], [36, 1, "white"], [39.5, 0.8, "white"], [42, 0.1, "white"], [47, 0.2, "white"], [50.8, 0.95, "white"], [51.1, 0.07, "white"], [51.95, 0.07, "white"], [52.15, 1, "white"], [59, 0.95, "white"], [63, 0.2, "white"], [64, 0.05, "white"]],
    centre: [[0, 0, "white"], [FINALE - LIFTS, 0.1, "white"], [50.8, 0.2, "white"], [51.1, 0.05, "white"], [51.95, 0.05, "white"], [52.15, 1.35, "white"], [59, 1.25, "white"], [62, 0.6, "amber"], [64, 0.1, "amber"]],
    left: [[0, 0, "white"], [25.5, 0.1, "amber"], [28, 0.9, "amber"], [32, 1, "amber"], [39, 0.9, "rose"], [41.5, 0.05, "rose"], [46, 0.2, "white"], [50.8, 0.95, "white"], [51.1, 0.06, "white"], [51.95, 0.06, "white"], [52.15, 1.1, "rose"], [58, 1.05, "rose"], [61, 0.3, "amber"], [64, 0.02, "amber"]],
    right: [[0, 0, "white"], [25.5, 0.1, "amber"], [28, 0.9, "amber"], [32, 1, "amber"], [39, 0.9, "violet"], [41.5, 0.05, "violet"], [46, 0.2, "white"], [50.8, 0.95, "white"], [51.1, 0.06, "white"], [51.95, 0.06, "white"], [52.15, 1.1, "violet"], [58, 1.05, "violet"], [61, 0.3, "amber"], [64, 0.02, "amber"]],
  },
};

/** The short piece that the fountains play by themselves: high enough for the rail, over the roofs. */
export const IDLE: Piece = {
  beats: 40,
  moves: [
    rests(3),
    { who: ["inner"], at: [2, 12], high: [4, 20], lean: [0.02, 0.08], runs: { from: "round", beats: 2 } },
    { who: ["outer"], at: [6, 20], high: [6, 15], lean: [0.05, 0.36] },
    { who: ["crown"], at: [8, 20], high: [16, 36], lean: [0.02, 0.14], runs: { from: "round", beats: 2 } },
    { who: ["inner"], at: [12, 27], high: [20, 22], lean: [0.08, 0.05], wave: { deep: 0.4, turns: 2, beats: 8 } },
    { who: ["left"], at: [14, 27], high: [22, 26], lean: [0.14, 0.14], shots: { every: 6, long: 2.6 } },
    { who: ["right"], at: [17, 30], high: [22, 26], lean: [0.14, 0.14], shots: { every: 6, long: 2.6 } },
    { who: ["outer"], at: [20, 30], high: [15, 8], lean: [0.36, 0.2], wave: { deep: 0.3, turns: 3, beats: 8 } },
    { who: ["crown"], at: [20, 30], high: [36, 30], lean: [0.14, 0.2] },
    { who: ["centre"], at: [22, 30], high: [60, 64], lean: [0.02, 0.05], runs: { from: "round", beats: 1 } },
    { who: ["inner"], at: [27, 32], high: [22, 8], lean: [0.05, 0.05] },
    { who: ["outer"], at: [32, 400], high: [2.6, 2.6], lean: [0.2, 0.2] },
  ],
  lamps: {
    line: [[0, 0, "white"]],
    outer: [[0, 0.42, "white"], [8, 0.9, "white"], [18, 0.9, "amber"], [28, 0.8, "amber"], [34, 0.42, "white"]],
    inner: [[0, 0.05, "white"], [4, 0.8, "white"], [28, 0.9, "white"], [36, 0.05, "white"]],
    crown: [[0, 0, "white"], [8, 0.4, "white"], [14, 1, "white"], [30, 1, "white"], [38, 0.05, "white"]],
    centre: [[0, 0, "white"], [21, 0.1, "white"], [26, 1.1, "white"], [32, 1.1, "white"], [39, 0.05, "white"]],
    left: [[0, 0, "white"], [13, 0.2, "white"], [16, 0.9, "white"], [27, 0.9, "rose"], [34, 0, "rose"]],
    right: [[0, 0, "white"], [16, 0.2, "white"], [19, 0.9, "white"], [30, 0.9, "violet"], [36, 0, "violet"]],
  },
};

/** For a visitor who asked for less motion: one slow rise and one slow fall, and colours that change as slowly. */
export const CALM: Piece = {
  beats: 32,
  moves: [
    { who: ["outer"], at: [-400, 18], high: [2.6, 9], lean: [0.2, 0.2] },
    { who: ["outer"], at: [18, 400], high: [9, 2.6], lean: [0.2, 0.2] },
    { who: ["line"], at: [0, 16], high: [0.8, 8] },
    { who: ["line"], at: [16, 27], high: [8, 0.8] },
    { who: ["inner"], at: [0, 16], high: [1, 16], lean: [0.05, 0.05] },
    { who: ["inner"], at: [16, 27], high: [16, 1], lean: [0.05, 0.05] },
    { who: ["left", "right"], at: [0, 16], high: [0.8, 13], lean: [0.16, 0.16] },
    { who: ["left", "right"], at: [16, 27], high: [13, 0.8], lean: [0.16, 0.16] },
    { who: ["crown"], at: [0, 16], high: [1, 27], lean: [0.1, 0.1] },
    { who: ["crown"], at: [16, 26], high: [27, 1], lean: [0.1, 0.1] },
    { who: ["centre"], at: [0, 16], high: [1, 44], lean: [0.03, 0.03] },
    { who: ["centre"], at: [16, 25], high: [44, 1], lean: [0.03, 0.03] },
  ],
  lamps: {
    line: [[0, 0.3, "white"], [10, 0.8, "white"], [20, 0.8, "rose"], [28, 0.2, "rose"]],
    outer: [[0, 0.42, "white"], [10, 0.8, "white"], [20, 0.8, "amber"], [30, 0.42, "white"]],
    inner: [[0, 0.3, "white"], [10, 0.85, "white"], [20, 0.85, "blue"], [28, 0.2, "blue"]],
    crown: [[0, 0.3, "white"], [10, 0.9, "white"], [28, 0.2, "white"]],
    centre: [[0, 0.3, "white"], [10, 1, "white"], [28, 0.2, "white"]],
    left: [[0, 0.3, "white"], [10, 0.8, "amber"], [20, 0.8, "rose"], [28, 0.1, "rose"]],
    right: [[0, 0.3, "white"], [10, 0.8, "amber"], [20, 0.8, "violet"], [28, 0.1, "violet"]],
  },
};
