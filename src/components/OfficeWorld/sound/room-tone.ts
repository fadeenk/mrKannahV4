import { Vector3, type Matrix4 } from "three";
import { Dial, filter, gain, loop } from "./kit";
import { Place, type Mixer } from "./mixer";
import type { Noise } from "./noise";

/** The computer at the desk (layout.py MONITOR) and the wall clock (layout.py CLOCK). */
const COMPUTER = new Vector3(0.25, 0.8, -1.46);
const CLOCK = new Vector3(0.05, 2.24, -2.28);

/** What a quiet office still does: a computer that breathes, and a clock that only a drone beside it can hear. */
export class RoomTone {
  private readonly computer: Place;
  private readonly clock: Place;
  private readonly level: Dial;

  constructor(mixer: Mixer, noise: Noise) {
    const { ctx } = mixer;
    this.computer = new Place(mixer, { near: 0.6, fall: 0.8, room: 0.3 });
    const level = gain(ctx, 0, this.computer.input);
    this.level = new Dial(level.gain, 0.3);
    loop(ctx, noise.pink, filter(ctx, "lowpass", 520, 0.3, gain(ctx, 0.075, level)), 1);
    for (const [hz, share] of [[118.6, 0.006], [237.9, 0.0025]]) {
      const fan = new OscillatorNode(ctx, { frequency: hz });
      fan.connect(gain(ctx, share, level));
      fan.start();
    }
    this.clock = new Place(mixer, { near: 0.25, fall: 2.6, room: 0.2 });
    loop(ctx, noise.clock, gain(ctx, 0.035, this.clock.input));
  }

  update(open: number, view: Matrix4, now: number): void {
    this.level.set(1.8 - 1.5 * open, now);
    this.computer.move(COMPUTER, view, now);
    this.clock.move(CLOCK, view, now);
  }
}
