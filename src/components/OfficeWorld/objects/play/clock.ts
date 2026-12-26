import { type Object3D } from "three";
import { modeFromHour } from "@site/src/data/office-scene";
import type { Frame, WorldContext } from "../../scene/feature";
import { need, type Thing } from "./nodes";

/** What the clock shows while the room's light is not the light outside the visitor's window. */
const DAY_HOUR = 10;
const NIGHT_HOUR = 22;
const SWEEP_SECONDS = 0.9;
const TAU = Math.PI * 2;

type Turns = [hour: number, minute: number, second: number];

const wrap = (turn: number): number => ((turn % 1) + 1) % 1;

function setTurns(turns: Turns, hours: number): void {
  turns[0] = wrap(hours / 12);
  turns[1] = wrap(hours);
  turns[2] = wrap(hours * 60);
}

/** Moves along the shorter way round. */
function between(from: number, to: number, share: number): number {
  return wrap(from + (wrap(to - from + 0.5) - 0.5) * share);
}

/** The wall clock: the visitor's own time, or 10 and 22 o'clock when the room is lit otherwise. Used, it turns the light. */
export class WallClock implements Thing {
  private readonly hands: Object3D[];
  private readonly stop: () => void;
  private night: boolean;
  private readonly goal: Turns = [0, 0, 0];
  private readonly shown: Turns = [0, 0, 0];
  private readonly from: Turns = [0, 0, 0];
  private started = false;
  /** Milliseconds from UTC to the visitor's own time. */
  private readonly zone = new Date().getTimezoneOffset() * -60_000;
  private sweep = 1;
  private agrees: boolean | null = null;

  constructor(private readonly world: WorldContext) {
    this.hands = ["hour", "minute", "second"].map((name) => need(world.room, `DYN_clock_${name}`));
    this.night = world.levels.night.value > 0.5;
    this.stop = world.signals.on("night", (night) => {
      this.night = night;
      this.startSweep();
    });
  }

  private startSweep(): void {
    if (!this.started) return;
    for (let i = 0; i < 3; i++) this.from[i] = this.shown[i];
    this.sweep = 0;
  }

  use(): void {
    this.world.signals.emit("askOtherLight");
  }

  update({ dt, calm }: Frame): void {
    const { goal, shown, from, hands } = this;
    const hours = ((Date.now() + this.zone) / 3_600_000) % 24;
    const agrees = (modeFromHour(Math.floor(hours)) === "night") === this.night;
    if (this.agrees !== null && agrees !== this.agrees) this.startSweep();
    this.agrees = agrees;
    setTurns(goal, agrees ? hours : this.night ? NIGHT_HOUR : DAY_HOUR);

    this.sweep = calm ? 1 : Math.min(1, this.sweep + dt / SWEEP_SECONDS);
    const t = this.sweep;
    const eased = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
    for (let i = 0; i < 3; i++) {
      shown[i] = t < 1 ? between(from[i], goal[i], eased) : goal[i];
      hands[i].rotation.z = -shown[i] * TAU;
    }
    this.started = true;
  }

  dispose(): void {
    this.stop();
  }
}
