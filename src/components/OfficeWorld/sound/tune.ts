import { BPM } from "./groove-score.ts";

const ROUND = 4;
const JUMP = 0.12;
const EASE = 5;

export const tune: { beat: () => number | null } = { beat: () => null };

export function keepStep(beat: number, heard: number | null, dt: number): number {
  const next = beat + (dt * BPM) / 60;
  if (heard === null) return next;
  const ahead = next - heard;
  const off = ahead - Math.round(ahead / ROUND) * ROUND;
  return Math.abs(off) > JUMP ? next - off : next - off * (1 - Math.exp(-EASE * dt));
}
