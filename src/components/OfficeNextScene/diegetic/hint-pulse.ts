/** How long the "show what is interactive" pulse lasts, in milliseconds. */
export const HINT_PULSE_MS = 1500;
const FADE_IN_MS = 260;
const FADE_OUT_MS = 420;

let startedAt = -Infinity;

/** Starts the pulse, or restarts it from full strength when one is already running. */
export function triggerHintPulse(now: number = performance.now()): void {
  startedAt = now;
}

export function hintPulseActive(now: number = performance.now()): boolean {
  const t = now - startedAt;
  return t >= 0 && t < HINT_PULSE_MS;
}

/** 0..1 strength. Reduced motion holds a steady 1 for the whole pulse instead of fading. */
export function hintPulseLevel(now: number = performance.now(), reduced = false): number {
  const t = now - startedAt;
  if (t < 0 || t >= HINT_PULSE_MS) return 0;
  if (reduced) return 1;
  if (t < FADE_IN_MS) return smooth(t / FADE_IN_MS);
  const fadeStart = HINT_PULSE_MS - FADE_OUT_MS;
  if (t <= fadeStart) return 1;
  return 1 - smooth((t - fadeStart) / FADE_OUT_MS);
}

function smooth(x: number): number {
  const c = Math.min(1, Math.max(0, x));
  return c * c * (3 - 2 * c);
}
