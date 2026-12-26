import { BPM } from "./groove-score.ts";

/** The deck's lamps repeat themselves after this many beats, so they need no more than that to be in step. */
const ROUND = 4;
/** Lamps farther off the music than this, in beats, jump into step; a smaller error melts away at EASE, 1/s. */
const JUMP = 0.12;
const EASE = 5;

/**
 * The beat that reaches the ears now, counted from the first one of the tune, or null while nobody hears it. The
 * sound sets it, and the lamps of the deck read it.
 */
export const tune: { beat: () => number | null } = { beat: () => null };

/**
 * The lamps' own beat, `dt` seconds later. It runs by itself while the tune is silent, and follows it as soon as it
 * sounds: a mute and a hidden tab hold the music, each at a moment of its own.
 */
export function keepStep(beat: number, heard: number | null, dt: number): number {
  const next = beat + (dt * BPM) / 60;
  if (heard === null) return next;
  const ahead = next - heard;
  const off = ahead - Math.round(ahead / ROUND) * ROUND;
  return Math.abs(off) > JUMP ? next - off : next - off * (1 - Math.exp(-EASE * dt));
}
