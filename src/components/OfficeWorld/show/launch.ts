import type { Jet, JetGroup } from "./jets.ts";
import { BEAT, type Cue, type LampColor, type Move, type Piece } from "./show-score.ts";

/** Reads a score: what each jet throws and how each lamp burns at one beat. Pure functions of their arguments. */

/** Seconds that a pump needs to start, to stop, and to go over to its next height. */
const OPENS = 0.14;
const CLOSES = 0.22;
const GOES_OVER = 0.55;
/** Seconds after a stop in which the next move does not yet bend the last water. */
const HOLDS = 0.45;

const TAU = Math.PI * 2;
const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const soft = (v: number): number => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};

/** Its place in the group, 0 to 1. */
const along = ({ group, at }: Jet): number => (group === "line" ? (at + 1) / 2 : at);

/** Beats after the start of a move at which this jet begins. */
function waits(jet: Jet, { runs }: Move): number {
  if (!runs) return 0;
  const u = along(jet);
  if (runs.from === "middle") return Math.abs(u * 2 - 1) * runs.beats;
  if (runs.from === "ends") return (1 - Math.abs(u * 2 - 1)) * runs.beats;
  return (runs.from === "left" ? 1 - u : u) * runs.beats;
}

/** What leaves a nozzle at one moment. */
export type Launch = {
  /** Metres that this water will rise. */
  high: number;
  /** Aside and outward, metres for each metre of the way up. */
  sway: number;
  lean: number;
  /** How much water: 0 the pump stands, 1 it runs. */
  flow: number;
};

/** A move goes on into the next one, so its pump does not stop between them. */
const joins = (jet: Jet, a: Move | undefined, b: Move | undefined): boolean =>
  a !== undefined && b !== undefined && !a.shots && !b.shots && Math.abs(b.at[0] - a.at[1]) < 0.05 && waits(jet, b) === 0;

/** The figure of a move, also before its start and after its end. */
function shape(jet: Jet, { at, high, wave, sway, lean }: Move, beat: number): Omit<Launch, "flow"> {
  const u = along(jet);
  const share = clamp((beat - at[0]) / (at[1] - at[0]));
  const dip = wave ? wave.deep * (0.5 - 0.5 * Math.cos(TAU * (u * wave.turns - beat / wave.beats))) : 0;
  return {
    high: (high[0] + (high[1] - high[0]) * share) * (1 - dip),
    sway: sway ? sway.lean * Math.sin(TAU * (u * sway.turns - beat / sway.beats)) : 0,
    lean: lean ? lean[0] + (lean[1] - lean[0]) * share : 0,
  };
}

function flowOf(jet: Jet, move: Move, beat: number, opens: boolean, closes: boolean): number {
  const { at, shots } = move;
  const start = at[0] + waits(jet, move);
  if (beat < start || beat > at[1]) return 0;
  let flow = 1;
  if (opens) flow = Math.min(flow, soft(((beat - start) * BEAT) / OPENS));
  if (closes) flow = Math.min(flow, soft(((at[1] - beat) * BEAT) / CLOSES));
  if (shots) {
    const phase = (beat - start) % shots.every;
    flow = Math.min(flow, soft((phase * BEAT) / OPENS), soft(((shots.long - phase) * BEAT) / CLOSES));
  }
  return flow;
}

const NOTHING: Launch = { high: 1, sway: 0, lean: 0, flow: 0 };

const known = new WeakMap<Piece, Map<JetGroup, readonly Move[]>>();
function movesFor(piece: Piece, group: JetGroup): readonly Move[] {
  const byGroup = known.get(piece) ?? new Map<JetGroup, readonly Move[]>();
  known.set(piece, byGroup);
  const moves = byGroup.get(group) ?? piece.moves.filter(({ who }) => who.includes(group));
  byGroup.set(group, moves);
  return moves;
}

/** What a jet throws at one beat of a piece. */
export function launchAt(jet: Jet, piece: Piece, beat: number): Launch {
  const moves = movesFor(piece, jet.group);
  if (!moves.length) return NOTHING;
  let k = moves.findIndex(({ at }) => beat < at[1]);
  if (k < 0) k = moves.length - 1;
  const [before, move, after] = [moves[k - 1], moves[k], moves[k + 1]];
  const joined = joins(jet, before, move);
  const flow = flowOf(jet, move, beat, !joined, !joins(jet, move, after));
  const now = shape(jet, move, beat);
  if (!before) return { ...now, flow };
  const since = (beat - before.at[1]) * BEAT;
  const over = joined ? soft(since / GOES_OVER) : flow > 0 || since > HOLDS ? 1 : 0;
  if (over === 1) return { ...now, flow };
  const old = shape(jet, before, beat);
  const mixed = (key: "high" | "sway" | "lean"): number => old[key] + (now[key] - old[key]) * over;
  return { high: mixed("high"), sway: mixed("sway"), lean: mixed("lean"), flow };
}

/** Strength and colour of a group's lamps: the two cues around a beat, and how far it is between them. */
export function lampAt(cues: readonly Cue[], beat: number): { level: number; from: LampColor; to: LampColor; over: number } {
  const next = cues.findIndex(([at]) => at > beat);
  if (next <= 0) {
    const [, level, color] = cues[next === 0 ? 0 : cues.length - 1];
    return { level, from: color, to: color, over: 0 };
  }
  const [a, b] = [cues[next - 1], cues[next]];
  const over = soft((beat - a[0]) / (b[0] - a[0]));
  return { level: a[1] + (b[1] - a[1]) * over, from: a[2], to: b[2], over };
}
