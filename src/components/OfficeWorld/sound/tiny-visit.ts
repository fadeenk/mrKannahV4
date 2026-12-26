import type { TinyMoment } from "../sim/signals.ts";
import { pitch, puff, tone } from "./kit";
import type { Noise } from "./noise";

/** What one hears at the tiny door. Times are seconds after the moment; tiny-door-plan.ts moves the leaf and the robot. */

type Voice = (ctx: BaseAudioContext, noise: Noise, to: AudioNode, at: number) => void;

/** A knuckle the size of a rice grain on painted wood. */
const tap: Voice = (ctx, noise, to, at) => {
  tone(ctx, to, at, { type: "triangle", hz: 610, toHz: 540, peak: 0.34, attack: 0.001, decay: 0.018 });
  tone(ctx, to, at, { hz: 1230, peak: 0.12, attack: 0.001, decay: 0.01 });
  puff(ctx, to, at, { noise: noise.white, hz: 1900, q: 1.2, peak: 0.34, attack: 0.001, decay: 0.004 });
};

/** The latch, then a hinge that sings a little. */
const unlatch: Voice = (ctx, noise, to, at) => {
  puff(ctx, to, at, { noise: noise.white, hz: 3400, q: 1.6, peak: 0.36, attack: 0.001, decay: 0.004 });
  tone(ctx, to, at + 0.03, { type: "triangle", hz: 900, peak: 0.12, attack: 0.001, decay: 0.012 });
  puff(ctx, to, at + 0.12, { noise: noise.pink, hz: 950, toHz: 1500, slide: 0.2, q: 9, peak: 0.6, attack: 0.14, decay: 0.09 });
};

/** Small rubber wheels on boards, and the motor that turns them. */
const wheels: Voice = (ctx, noise, to, at) => {
  tone(ctx, to, at, { type: "triangle", hz: 310, toHz: 430, slide: 0.16, peak: 0.075, attack: 0.12, decay: 0.11 });
  puff(ctx, to, at, { noise: noise.pink, hz: 1300, q: 1.1, peak: 0.3, attack: 0.16, decay: 0.12 });
};

/** The ball goes over the step. */
const overStep: Voice = (ctx, noise, to, at) => {
  tone(ctx, to, at, { hz: 190, toHz: 96, slide: 0.03, peak: 0.26, decay: 0.04 });
  puff(ctx, to, at, { noise: noise.white, hz: 640, q: 0.7, peak: 0.12, attack: 0.001, decay: 0.01 });
};

/** Two notes of the office's key, up, with the slide of a small loudspeaker. */
const hello: Voice = (ctx, _noise, to, at) => {
  for (const [after, midi] of [
    [0, 84],
    [0.15, 89],
  ]) {
    const hz = pitch(midi);
    tone(ctx, to, at + after, { type: "triangle", hz: hz * 0.86, toHz: hz, slide: 0.018, peak: 0.2, attack: 0.006, decay: 0.05 });
    tone(ctx, to, at + after, { hz: hz * 2, peak: 0.05, attack: 0.004, decay: 0.035 });
  }
};

const shut: Voice = (ctx, noise, to, at) => {
  tone(ctx, to, at, { hz: 240, toHz: 170, peak: 0.2, attack: 0.001, decay: 0.022 });
  puff(ctx, to, at, { noise: noise.white, hz: 1100, q: 0.8, peak: 0.26, attack: 0.001, decay: 0.008 });
  puff(ctx, to, at + 0.05, { noise: noise.white, hz: 3000, q: 1.6, peak: 0.2, attack: 0.001, decay: 0.003 });
};

const VOICES: Record<TinyMoment, readonly (readonly [number, Voice])[]> = {
  knock: [
    [0.04, tap],
    [0.27, tap],
    [0.93, unlatch],
  ],
  comes: [[0, wheels]],
  gift: [[0.02, overStep]],
  hello: [[0, hello]],
  leaves: [
    [0, wheels],
    [1.22, shut],
  ],
};

export function tinyVisit(ctx: BaseAudioContext, noise: Noise, to: AudioNode, at: number, moment: TinyMoment): void {
  for (const [after, voice] of VOICES[moment]) voice(ctx, noise, to, at + after);
}
