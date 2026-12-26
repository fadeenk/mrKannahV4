import { PARTY_AT } from "../sim/goal.ts";
import type { Signals } from "../sim/signals.ts";

/** How long the party lasts, seconds. The confetti lies longer, and the trophy stays. */
export const PARTY_SECONDS = 9.5;
/** After the goal, or after the dragon or the show, the room is itself again for this moment, seconds. The flash of the goal and those of the party stay apart. */
export const BREATH = 0.6;

/**
 * When the party of this visit is: once, at the goal number `PARTY_AT`, and not beside the dragon, the fountain show or
 * a flash of lightning.
 */
export class PartyTime {
  /** Seconds since it began. */
  age = 0;
  private state: "before" | "waits" | "on" | "over" = "before";
  /** Seconds since nothing else has had the stage. */
  private free = 0;
  private dragon = false;
  /** Somebody called the dragon, and it is on its way. */
  private called = false;
  private show = false;
  private readonly signals: Signals;
  private readonly stops: (() => void)[];

  constructor(signals: Signals) {
    this.signals = signals;
    this.stops = [
      signals.on("goal", (goals) => {
        if (this.state !== "before" || goals < PARTY_AT) return;
        this.state = "waits";
        this.free = 0;
      }),
      signals.on("dragonCalled", () => (this.called = true)),
      signals.on("dragon", (on) => {
        this.dragon = on;
        this.called = false;
      }),
      signals.on("show", (on) => (this.show = on)),
    ];
  }

  get on(): boolean {
    return this.state === "on";
  }

  /** The party began in this visit. */
  get began(): boolean {
    return this.state === "on" || this.state === "over";
  }

  /** Once per frame. `lightning`: a flash of it is in the sky. */
  update(dt: number, lightning = false): void {
    const busy = this.dragon || this.show;
    this.free = busy || this.called || lightning ? 0 : this.free + dt;
    if (this.state === "waits" && this.free >= BREATH) {
      this.state = "on";
      this.age = 0;
      this.signals.emit("party", true);
    } else if (this.state === "on") {
      this.age += dt;
      if (busy || this.age >= PARTY_SECONDS) this.end();
    }
  }

  private end(): void {
    this.state = "over";
    this.signals.emit("party", false);
  }

  dispose(): void {
    if (this.on) this.end();
    this.state = "over";
    for (const stop of this.stops) stop();
  }
}
