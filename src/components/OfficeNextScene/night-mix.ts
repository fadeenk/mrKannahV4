import { useEffect, useRef, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { MathUtils } from "three";
import { NIGHT_MIX, type OfficeNextMode } from "@site/src/data/office-next";

export type NightMix = {
  value: number;
  /** Where value is heading: `lock` when set, else `wanted`. Readers compare value to this. */
  target: number;
  /** The mode the visitor chose. */
  wanted: number;
  /** Holds the mix while the other mode's lightmaps are still loading. */
  lock: number | null;
};

/** One continuous 0 (day) … 1 (night) value that every mode-dependent setting follows. */
export function useNightMix(mode: OfficeNextMode, reducedMotion: boolean): RefObject<NightMix> {
  const goal = mode === "night" ? 1 : 0;
  const mix = useRef<NightMix>({ value: goal, target: goal, wanted: goal, lock: null });

  useEffect(() => {
    mix.current.wanted = goal;
  }, [goal]);

  useFrame((_, delta) => {
    const m = mix.current;
    m.target = m.lock ?? m.wanted;
    if (m.value === m.target) return;
    if (reducedMotion) {
      m.value = m.target;
      return;
    }
    const next = MathUtils.damp(m.value, m.target, 3.2, delta);
    m.value = Math.abs(next - m.target) < 1e-3 ? m.target : next;
  }, -2);

  return mix;
}

export function mixed(key: keyof typeof NIGHT_MIX, t: number): number {
  const [day, night] = NIGHT_MIX[key];
  return day + (night - day) * t;
}
