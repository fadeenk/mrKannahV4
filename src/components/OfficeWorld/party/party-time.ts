import { PARTY_AT } from "../sim/goal.ts";
import type { Signals } from "../sim/signals.ts";

export const PARTY_SECONDS = 9.5;
export const BREATH = 0.6;

export class PartyTime {
  age = 0;
  private state: "before" | "waits" | "on" | "over" = "before";
  private free = 0;
  private dragon = false;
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

  get began(): boolean {
    return this.state === "on" || this.state === "over";
  }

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
