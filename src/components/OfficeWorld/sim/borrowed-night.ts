import type { Signals } from "./signals.ts";

export class BorrowedNight {
  private readonly signals: Signals;
  private readonly stop: (() => void)[];
  private night: boolean;
  private owed = false;
  private asking = false;

  constructor(signals: Signals, night: boolean) {
    this.signals = signals;
    this.night = night;
    this.stop = [
      signals.on("night", (now) => {
        this.night = now;
        if (this.asking && now) this.asking = false;
        else this.owed = false;
      }),
    ];
  }

  take(): void {
    if (this.night) return;
    this.owed = this.asking = true;
    this.signals.emit("askNight", true);
  }

  giveBack(): void {
    this.asking = false;
    if (!this.owed) return;
    this.owed = false;
    this.signals.emit("askNight", false);
  }

  dispose(): void {
    this.giveBack();
    for (const end of this.stop) end();
  }
}
