import type { Object3D } from "three";

/** How long the "show what is interactive" pulse lasts, in milliseconds. */
export const HINT_PULSE_MS = 1500;
/** Mint tint shared by the WebGL object overlays and the live display DOM overlay. */
export const HINT_TINT_COLOR = "#25c2a0";
export const HINT_TINT_OPACITY = 0.42;
const FADE_IN_MS = 260;
const FADE_OUT_MS = 420;

let startedAt = -Infinity;

/** Live rigs that replace a baked mover, by the mover's node name; the pulse highlights these instead. */
const liveTargets = new Map<string, Object3D>();

/**
 * Hover and open-panel highlights for one interactive target key (a mover key such as "ball" or
 * a static prop key from the GLB's `hl` extra such as "dj"). 0 removes the entry.
 */
const targetStrengths = new Map<string, number>();

export function setHintTargetStrength(key: string, value: number): void {
  const next = value > 0 ? Math.min(1, value) : 0;
  const prev = targetStrengths.get(key) ?? 0;
  if (next === 0) targetStrengths.delete(key);
  else targetStrengths.set(key, next);
  if (next !== prev) notifyHintListeners();
}

export function hintTargetStrength(key: string): number {
  return targetStrengths.get(key) ?? 0;
}

export function registerHintTarget(node: string, object: Object3D): () => void {
  liveTargets.set(node, object);
  return () => {
    if (liveTargets.get(node) === object) liveTargets.delete(node);
  };
}

export function liveHintTarget(node: string): Object3D | undefined {
  return liveTargets.get(node);
}

/** Starts the pulse, or restarts it from full strength when one is already running. */
export function triggerHintPulse(now: number = performance.now()): void {
  startedAt = now;
  notifyHintListeners();
}

/** DOM overlays (the live display) listen so they tint in step with the WebGL overlays. */
const hintListeners = new Set<() => void>();

export function subscribeHint(listener: () => void): () => void {
  hintListeners.add(listener);
  return () => {
    hintListeners.delete(listener);
  };
}

function notifyHintListeners(): void {
  for (const listener of hintListeners) listener();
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
