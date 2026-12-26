import { fromHome, outdoors } from "../sim/airspace.ts";
import type { Drone } from "../sim/drone.ts";
import type { Signals } from "../sim/signals.ts";
import { showNews } from "./show-now.ts";

/** The show is on its way, it plays when it is asked, or it did not load. */
export type ShowIs = "coming" | "here" | "lost";

/** Keeps a wish for the fountain show that is earlier than the show, for as long as the visitor stays at the balcony. */
export class ShowWish {
  private waits = false;
  private show: ShowIs = "coming";
  private flying: string | null = null;
  private readonly signals: Signals;
  private readonly stops: (() => void)[];

  constructor(signals: Signals) {
    this.signals = signals;
    this.stops = [
      signals.on("askShow", (on) => {
        // From its first frame on the show hears it itself.
        if (this.show !== "here") this.keep(on);
      }),
      signals.on("flying", (id) => (this.flying = id)),
    ];
  }

  private keep(on: boolean): void {
    this.waits = on;
    showNews.write(!on ? "none" : this.show === "lost" ? "lost" : "comes");
  }

  /** Once per frame, after the show had its own. */
  update(show: ShowIs, { position }: Pick<Drone, "position">): void {
    const changed = show !== this.show;
    this.show = show;
    if (!this.waits) return;
    const there = this.flying === "show" || (outdoors(position) && fromHome(position) === 0);
    if (!there) this.keep(false);
    else if (show === "here") {
      // A flight ends first: the show holds the drone where it is.
      if (this.flying) return;
      this.keep(false);
      this.signals.emit("askShow", true);
    } else if (changed) this.keep(true);
  }

  dispose(): void {
    for (const stop of this.stops) stop();
  }
}
