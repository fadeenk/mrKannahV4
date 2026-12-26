import { puff, tone } from "./kit";
import type { Noise } from "./noise";

/** The drone gets its push over the balcony's rail: the motors kick, and a gust of air swells up and runs away behind it. `strength` is 0 to 1. */
export function pushDrone(ctx: BaseAudioContext, noise: Noise, to: AudioNode, at: number, strength: number): void {
  tone(ctx, to, at, { hz: 128, toHz: 58, slide: 0.07, peak: 0.19 * strength, attack: 0.008, decay: 0.08 });
  puff(ctx, to, at, { noise: noise.pink, hz: 420, toHz: 1500, slide: 0.12, q: 0.9, peak: 1.15 * strength, attack: 0.12, decay: 0.26 });
  puff(ctx, to, at + 0.06, { noise: noise.white, hz: 3600, toHz: 1700, slide: 0.3, q: 0.7, peak: 0.26 * strength, attack: 0.12, decay: 0.32 });
}
