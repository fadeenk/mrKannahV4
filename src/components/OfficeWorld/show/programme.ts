import { climbs, GROUPS, speedFor, type Jet, type JetGroup } from "./jets.ts";
import { lampAt, launchAt } from "./launch.ts";
import { BEAT, CALM, IDLE, LAMPS, REST, SHOW, type LampColor, type Piece } from "./show-score.ts";

/** What the fountains play now. Plain numbers, so that a test can run a whole evening in a moment. */

export type PieceName = "rest" | "idle" | "show" | "calm";
export const PIECES: Record<PieceName, Piece> = { rest: REST, idle: IDLE, show: SHOW, calm: CALM };
export const secondsOf = (name: PieceName): number => PIECES[name].beats * BEAT;

/** A piece on the clock of the water: when it started, and when its pumps stopped. */
export type Playing = { name: PieceName; start: number; stop: number };
const NEVER = 1e9;

/** The last water of a piece is down after this long, seconds, and all but its mist after the second. */
const FALLS = 14;
const HIGH = 7;

/** Seconds in which the lamps go over from one piece to the next. */
const DIMS = 1.4;

/** Seconds from the start of a visit to the first short piece, and from the end of one to the next. */
export const FIRST_ALONE = 125;
export const ALONE_EVERY = 240;

export type LampLight = { level: number; from: LampColor; to: LampColor; over: number };

export class Programme {
  now = 0;
  /** What plays, and what played before it, whose water may still be in the air. */
  playing: Playing = { name: "rest", start: 0, stop: NEVER };
  before: Playing = { name: "rest", start: -NEVER, stop: -NEVER };
  /** The lamps go over from this one. */
  private dims: Playing = this.playing;
  private nextAlone: number | null = null;

  /** Starts a piece at once, `into` seconds after its beginning. */
  play(name: PieceName, into = 0): void {
    this.dims = this.playing;
    // Right after a piece its water still falls from high over the low ring: that stays in the air, and not the ring's.
    const falls = this.playing.name === "rest" && this.now - this.before.stop < HIGH;
    if (!falls) this.before = { ...this.playing, stop: Math.min(this.playing.stop, this.now) };
    this.playing = { name, start: this.now - into, stop: NEVER };
  }

  /** The pumps stop. What is in the air falls, and the low ring comes back. */
  end(): void {
    if (this.playing.name === "rest") return;
    this.play("rest");
    this.nextAlone = this.now + ALONE_EVERY;
  }

  /** `quiet`: nothing keeps the fountains from a short piece of their own. */
  advance(now: number, quiet: boolean): void {
    this.now = now;
    this.nextAlone ??= now + FIRST_ALONE;
    const { name, start } = this.playing;
    if (name !== "rest") {
      if (now - start >= secondsOf(name)) this.end();
      return;
    }
    if (now < this.nextAlone) return;
    if (quiet) this.play("idle");
    // A visitor who reads a panel finds the piece a moment after closing it.
    else this.nextAlone = now + 4;
  }

  /** Water of the last piece may still be in the air. */
  get falls(): boolean {
    return this.playing.name === "rest" && this.now - this.before.stop < FALLS;
  }

  get seconds(): number {
    return this.now - this.playing.start;
  }

  /** The piece that ran at a moment, and its beat then. */
  private at(moment: number): { piece: Piece; beat: number } | null {
    const p = moment >= this.playing.start ? this.playing : this.before;
    if (moment < p.start || moment > p.stop) return null;
    const piece = PIECES[p.name];
    const beat = (moment - p.start) / BEAT;
    return { piece, beat: p.name === "rest" ? beat % piece.beats : beat };
  }

  lamp(group: JetGroup): { was: LampLight; is: LampLight; over: number } {
    const read = ({ name, start }: Playing, until: number): LampLight => {
      const piece = PIECES[name];
      const beat = (Math.min(this.now, until) - start) / BEAT;
      return lampAt(piece.lamps[group], name === "rest" ? beat % piece.beats : beat);
    };
    const over = Math.min(1, Math.max(0, this.seconds / DIMS));
    return { was: read(this.dims, this.playing.start), is: read(this.playing, NEVER), over: over * over * (3 - 2 * over) };
  }

  /** How much water of some jets is in the air, 0 to 1 of the most they throw. `most` in metres. */
  water(jets: readonly Jet[], most: number): number {
    const climb = climbs(speedFor(most));
    let sum = 0;
    for (const age of [0.2, 0.9, 1.7])
      for (const jet of jets) {
        const then = this.at(this.now - age * climb);
        if (!then) continue;
        const { high, flow } = launchAt(jet, then.piece, then.beat);
        sum += flow * Math.sqrt(Math.min(1, high / most));
      }
    return sum / (3 * Math.max(1, jets.length));
  }
}

/** Three jets that speak for each group. */
export function speakers(jets: readonly Jet[]): Record<JetGroup, Jet[]> {
  return Object.fromEntries(
    GROUPS.map((group) => {
      const own = jets.filter((jet) => jet.group === group);
      return [group, [0.1, 0.45, 0.8].map((share) => own[Math.floor(share * own.length)])];
    }),
  ) as Record<JetGroup, Jet[]>;
}

/** Linear light of the lamp colours. Hex is sRGB. */
export const LAMP_LIGHT = Object.fromEntries(
  Object.entries(LAMPS).map(([name, hex]) => [
    name,
    [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    }),
  ]),
) as Record<LampColor, [number, number, number]>;
