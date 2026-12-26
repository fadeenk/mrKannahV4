import { climbs, GROUPS, speedFor, type Jet, type JetGroup } from "./jets.ts";
import { lampAt, launchAt } from "./launch.ts";
import { BEAT, CALM, IDLE, LAMPS, REST, SHOW, type LampColor, type Piece } from "./show-score.ts";

export type PieceName = "rest" | "idle" | "show" | "calm";
export const PIECES: Record<PieceName, Piece> = { rest: REST, idle: IDLE, show: SHOW, calm: CALM };
export const secondsOf = (name: PieceName): number => PIECES[name].beats * BEAT;

export type Playing = { name: PieceName; start: number; stop: number };
const NEVER = 1e9;

const LAST_WATER_SECONDS = 14;
const HIGH_WATER_SECONDS = 7;

const DIMS = 1.4;

export const FIRST_ALONE = 125;
export const ALONE_EVERY = 240;

export type LampLight = { level: number; from: LampColor; to: LampColor; over: number };

export class Programme {
  now = 0;
  playing: Playing = { name: "rest", start: 0, stop: NEVER };
  before: Playing = { name: "rest", start: -NEVER, stop: -NEVER };
  private dims: Playing = this.playing;
  private nextAlone: number | null = null;

  play(name: PieceName, into = 0): void {
    this.dims = this.playing;
    const falls = this.playing.name === "rest" && this.now - this.before.stop < HIGH_WATER_SECONDS;
    if (!falls) this.before = { ...this.playing, stop: Math.min(this.playing.stop, this.now) };
    this.playing = { name, start: this.now - into, stop: NEVER };
  }

  end(): void {
    if (this.playing.name === "rest") return;
    this.play("rest");
    this.nextAlone = this.now + ALONE_EVERY;
  }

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
    else this.nextAlone = now + 4;
  }

  get falls(): boolean {
    return this.playing.name === "rest" && this.now - this.before.stop < LAST_WATER_SECONDS;
  }

  get seconds(): number {
    return this.now - this.playing.start;
  }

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

export function speakers(jets: readonly Jet[]): Record<JetGroup, Jet[]> {
  return Object.fromEntries(
    GROUPS.map((group) => {
      const own = jets.filter((jet) => jet.group === group);
      return [group, [0.1, 0.45, 0.8].map((share) => own[Math.floor(share * own.length)])];
    }),
  ) as Record<JetGroup, Jet[]>;
}

export const LAMP_LIGHT = Object.fromEntries(
  Object.entries(LAMPS).map(([name, hex]) => [
    name,
    [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    }),
  ]),
) as Record<LampColor, [number, number, number]>;
