import { CALL } from "../hunt/call.ts";
import { filter, gain, pitch, puff, tone } from "./kit";
import type { Noise } from "./noise";

/** Moments with a note in them. All of them, the deck and the dragon share the key of F, so none can clash. */

/** Where a chime goes: the place it comes from, and the space it rings in. */
export type Rings = { to: AudioNode; hall: AudioNode };

/** F major from F4. The seventh note leans on the octave, which the last find then gives it. */
const SCALE = [65, 67, 69, 70, 72, 74, 76];
const HOME = 77;

/** A small struck bell of glass: two partials that die at their own speed. */
function bell(ctx: BaseAudioContext, to: AudioNode, at: number, midi: number, peak: number, decay: number): void {
  const hz = pitch(midi);
  tone(ctx, to, at, { hz, peak, attack: 0.003, decay });
  tone(ctx, to, at, { hz: hz * 2.004, peak: peak * 0.3, attack: 0.002, decay: decay * 0.6 });
  tone(ctx, to, at, { hz: hz * 5.41, peak: peak * 0.09, attack: 0.001, decay: decay * 0.12 });
}

/** One of the seven is found. `total` is how many the visitor has now. */
export function find(ctx: BaseAudioContext, { to, hall }: Rings, at: number, total: number): void {
  const step = Math.min(Math.max(total, 1), SCALE.length);
  const midi = SCALE[step - 1];
  const both = gain(ctx, 1, to);
  both.connect(gain(ctx, 0.5, hall));
  // A quick run up the notes that are already there ends on the new one.
  const from = Math.max(0, step - 3);
  for (let i = from; i < step - 1; i++) bell(ctx, both, at + (i - from) * 0.085, SCALE[i], 0.075, 0.1);
  const lands = at + (step - 1 - from) * 0.085;
  bell(ctx, both, lands, midi, 0.16, 0.42);
  bell(ctx, both, lands + 0.012, midi + 12, 0.05, 0.3);
  if (step < SCALE.length) return;
  for (const [i, note] of [HOME, HOME + 4, HOME + 7, HOME + 12].entries())
    bell(ctx, both, lands + 0.5 + i * 0.07, note, 0.13 - i * 0.018, 0.7);
  bell(ctx, both, lands + 0.5, HOME - 24, 0.12, 0.8);
  // The seven answer each other in turn, so their phrase comes back whole.
  const turn = (CALL.leave - CALL.answer) / SCALE.length;
  SCALE.forEach((note, i) => bell(ctx, both, at + CALL.answer + i * turn, note, 0.06, 0.3));
}

/** A goal: a short bright run of mallets that ends in a chord. */
export function cheer(ctx: BaseAudioContext, noise: Noise, { to, hall }: Rings, at: number): void {
  const both = gain(ctx, 1, to);
  both.connect(gain(ctx, 0.22, hall));
  const mallet = (after: number, midi: number, peak: number, decay: number): void => {
    const hz = pitch(midi);
    tone(ctx, both, at + after, { type: "triangle", hz, peak, attack: 0.003, decay });
    tone(ctx, both, at + after, { hz: hz * 3.98, peak: peak * 0.22, attack: 0.001, decay: 0.035 });
  };
  [72, 77, 81, 84].forEach((midi, i) => mallet(0.06 + i * 0.075, midi, 0.13, 0.11));
  for (const midi of [77, 81, 84, 89]) mallet(0.44, midi, 0.085, 0.24);
  puff(ctx, both, at + 0.42, { noise: noise.white, type: "highpass", hz: 6500, peak: 0.035, attack: 0.02, decay: 0.13 });
}

/** Something in reach begins to glow. */
export function notice(ctx: BaseAudioContext, to: AudioNode, at: number): void {
  tone(ctx, to, at, { hz: pitch(84), peak: 0.018, attack: 0.012, decay: 0.035 });
}

/** The visitor used something. */
export function accept(ctx: BaseAudioContext, noise: Noise, to: AudioNode, at: number): void {
  puff(ctx, to, at, { noise: noise.white, hz: 2300, peak: 0.12, attack: 0.001, decay: 0.005 });
  tone(ctx, to, at + 0.004, { hz: pitch(72), peak: 0.075, attack: 0.003, decay: 0.05 });
  tone(ctx, to, at + 0.085, { hz: pitch(77), peak: 0.085, attack: 0.003, decay: 0.09 });
}

/** The light changes: a switch, then three soft notes that fall into the night or climb into the day. */
export function turnLight(ctx: BaseAudioContext, noise: Noise, { to, hall }: Rings, at: number, night: boolean): void {
  puff(ctx, to, at, { noise: noise.white, hz: 3100, q: 1.2, peak: 0.24, attack: 0.001, decay: 0.004 });
  puff(ctx, to, at + 0.045, { noise: noise.white, hz: 1700, q: 1.2, peak: 0.2, attack: 0.001, decay: 0.006 });
  const soft = filter(ctx, "lowpass", 1600, 0.5, gain(ctx, 1, to));
  soft.connect(gain(ctx, 0.6, hall));
  const notes = night ? [72, 69, 65] : [65, 69, 72];
  notes.forEach((midi, i) => {
    tone(ctx, soft, at + 0.12 + i * 0.16, { type: "triangle", hz: pitch(midi), peak: 0.055, attack: 0.09, decay: 0.32 });
  });
}
