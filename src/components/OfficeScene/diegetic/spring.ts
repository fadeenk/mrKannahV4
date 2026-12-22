import { useEffect, useState } from "react";

/** A damped spring on one number; `stiffness` and `damping` follow react-spring's tension and friction. */
export type Spring = { x: number; v: number };

export function spring(x = 0): Spring {
  return { x, v: 0 };
}

const MAX_STEP = 1 / 120;

export function stepSpring(
  s: Spring,
  target: number,
  delta: number,
  stiffness = 170,
  damping = 26,
  snap = false,
): number {
  if (snap) {
    s.x = target;
    s.v = 0;
    return s.x;
  }
  // Fixed substeps keep a stiff spring stable on a slow frame.
  let left = Math.min(delta, 0.1);
  while (left > 0) {
    const dt = Math.min(left, MAX_STEP);
    s.v += (stiffness * (target - s.x) - damping * s.v) * dt;
    s.x += s.v * dt;
    left -= dt;
  }
  if (Math.abs(target - s.x) < 1e-4 && Math.abs(s.v) < 1e-3) {
    s.x = target;
    s.v = 0;
  }
  return s.x;
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}
