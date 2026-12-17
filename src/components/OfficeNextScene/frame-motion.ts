/**
 * Longest frame step the camera glide, zoom and parallax advance by. A click re-renders the
 * page once, and that frame's delta would otherwise jump the zoom and the parallax release.
 */
export const MAX_FRAME_STEP = 1 / 50;

export function frameStep(delta: number): number {
  return Math.min(Math.max(delta, 0), MAX_FRAME_STEP);
}

/**
 * Critically damped approach (Game Programming Gems 4, 1.10). Starts at zero velocity, so a
 * move eases out of the current value instead of stepping on its first frame. Velocity lives in
 * velocity.value, so retargeting mid-move stays continuous.
 */
export function smoothStep(
  current: number,
  goal: number,
  velocity: { value: number },
  smoothTime: number,
  delta: number,
): number {
  const omega = 2 / Math.max(0.0001, smoothTime);
  const x = omega * delta;
  const decay = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - goal;
  const temp = (velocity.value + omega * change) * delta;
  velocity.value = (velocity.value - omega * temp) * decay;
  const output = goal + (change + temp) * decay;
  if (Math.abs(output - goal) < 1e-5) {
    velocity.value = 0;
    return goal;
  }
  return output;
}
