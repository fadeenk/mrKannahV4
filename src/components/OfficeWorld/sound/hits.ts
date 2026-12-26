import { puff, tone } from "./kit";
import type { Noise } from "./noise";

/** Things that touch. Each function plays once, from the moment `at`; speeds are m/s. */

const clamp = (v: number): number => Math.min(1, Math.max(0, v));

/** The drone flies into the ball: skin, the air inside, and with a boost the weight behind it. */
export function hitBall(ctx: BaseAudioContext, noise: Noise, to: AudioNode, at: number, speed: number, boosted: boolean): void {
  const force = clamp(0.25 + speed / 2.4);
  tone(ctx, to, at, { hz: boosted ? 175 : 150, toHz: boosted ? 52 : 74, slide: 0.028, peak: 0.42 * force, decay: boosted ? 0.075 : 0.045 });
  tone(ctx, to, at, { hz: 415, toHz: 372, peak: 0.07 * force, decay: 0.035 });
  puff(ctx, to, at, { noise: noise.white, hz: 1500, q: 0.7, peak: 0.5 * force, attack: 0.001, decay: 0.008 });
  if (!boosted) return;
  puff(ctx, to, at, { noise: noise.white, hz: 420, q: 0.6, peak: 0.6, decay: 0.03 });
  puff(ctx, to, at + 0.01, { noise: noise.pink, hz: 1500, toHz: 420, slide: 0.12, q: 1.1, peak: 0.28, attack: 0.03, decay: 0.09 });
}

/** A click kicks it: a firm, round knock. */
export function kickBall(ctx: BaseAudioContext, noise: Noise, to: AudioNode, at: number): void {
  tone(ctx, to, at, { hz: 165, toHz: 66, slide: 0.03, peak: 0.42, decay: 0.055 });
  tone(ctx, to, at, { hz: 402, toHz: 366, peak: 0.06, decay: 0.04 });
  puff(ctx, to, at, { noise: noise.white, hz: 1100, q: 0.7, peak: 0.5, attack: 0.001, decay: 0.011 });
}

/** The ball meets the floor, a wall or the furniture. */
export function bounceBall(ctx: BaseAudioContext, noise: Noise, to: AudioNode, at: number, speed: number): void {
  const force = clamp(speed / 4.2) ** 1.25;
  const hz = 122 + 60 * force;
  tone(ctx, to, at, { hz, toHz: hz * 0.62, slide: 0.03, peak: 0.44 * force, decay: 0.032 + 0.02 * force });
  tone(ctx, to, at, { hz: 388, toHz: 360, peak: 0.075 * force, decay: 0.045 });
  puff(ctx, to, at, { noise: noise.white, hz: 700 + 900 * force, q: 0.6, peak: 0.34 * force, attack: 0.001, decay: 0.007 });
}

/** Cords that slide over each other, then hang still. */
export function rustleNet(ctx: BaseAudioContext, noise: Noise, to: AudioNode, at: number): void {
  const moves = [
    { after: 0, peak: 0.34, decay: 0.05, hz: 2600 },
    { after: 0.07, peak: 0.2, decay: 0.06, hz: 3500 },
    { after: 0.17, peak: 0.13, decay: 0.08, hz: 2900 },
    { after: 0.3, peak: 0.06, decay: 0.1, hz: 3900 },
  ];
  for (const { after, peak, decay, hz } of moves)
    puff(ctx, to, at + after, { noise: noise.white, hz, toHz: hz * 0.8, q: 1.3, peak, attack: 0.012, decay });
}

/** The switch of the drone's lamp: small, and lower when it goes off. */
export function clickLamp(ctx: BaseAudioContext, noise: Noise, to: AudioNode, at: number, on: boolean): void {
  const hz = on ? 1480 : 1040;
  puff(ctx, to, at, { noise: noise.white, hz: hz * 1.9, q: 1.4, peak: 0.13, attack: 0.001, decay: 0.0035 });
  tone(ctx, to, at, { type: "triangle", hz, peak: 0.05, attack: 0.001, decay: 0.007 });
  puff(ctx, to, at + 0.042, { noise: noise.white, hz: hz * 1.4, q: 1.4, peak: 0.07, attack: 0.001, decay: 0.004 });
}

/** The ring of the drone meets something: light plastic. */
export function bumpDrone(ctx: BaseAudioContext, noise: Noise, to: AudioNode, at: number, speed: number): void {
  const force = clamp(speed / 2.4) ** 0.8;
  tone(ctx, to, at, { type: "triangle", hz: 640, toHz: 520, peak: 0.11 * force, attack: 0.001, decay: 0.012 });
  tone(ctx, to, at, { hz: 230, toHz: 150, peak: 0.2 * force, decay: 0.024 });
  puff(ctx, to, at, { noise: noise.white, hz: 2100, q: 0.9, peak: 0.3 * force, attack: 0.001, decay: 0.006 });
}
