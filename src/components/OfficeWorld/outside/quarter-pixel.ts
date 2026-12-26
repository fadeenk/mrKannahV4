import type { Node } from "three/webgpu";
import { float, max, min, mix, sin, smoothstep, step } from "three/tsl";
import type { Levels } from "../render/levels";
import type { QuarterShade } from "./quarter-light";

type F = Node<"float">;
type V3 = Node<"vec3">;

/** Everything about the pixel that a surface may ask for. */
export type Pixel = {
  levels: Levels;
  shade: QuarterShade;
  /** Metres on the face, and how many of them a pixel covers. */
  p: Node<"vec2">;
  w: Node<"vec2">;
  at: V3;
  n: V3;
  ray: V3;
  high: F;
  code: F;
  seed: F;
  extra: F;
  pane: Node<"vec4">;
  /** Slow soft noise along the face, for stains: large, fine, thin wisps, grain. */
  stain: Node<"vec4">;
  open: F;
};

/** What a surface answers. The light falls on `albedo`; `atNight` and `byDay` shine by themselves or mirror. */
export type Look = {
  albedo: V3;
  normal: V3;
  /** Share of the light, and of the sun alone, that the relief lets through. */
  dim: F;
  sunny: F;
  /** How strongly it mirrors the sky when it is wet, 0 to 1. */
  gloss: F;
  atNight: V3;
  byDay: V3;
};

/** 1 while a detail that repeats every `size` metres is larger than some pixels, 0 before it gets smaller than two. */
export const clear = (size: number, width: F): F => smoothstep(0.42, 0.17, width.div(size));

/** A line of light and one of shade around a sunken panel. `f` runs from 0 to 1 over the panel, `wide` is a pixel. */
export function panel(f: Node<"vec2">, wide: Node<"vec2">): F {
  const e = min(f, float(1).sub(f)).toVar();
  const edge = min(e.x, e.y);
  const near = smoothstep(0.36, 0.12, max(wide.x, wide.y));
  const line = smoothstep(0.05, 0.1, edge).mul(smoothstep(0.2, 0.13, edge));
  const lit = mix(-0.32, 0.2, step(f.x.add(f.y.oneMinus()), 1));
  return line.mul(lit).mul(near).add(1);
}

/** A slow wave from 0 to 1, for a television that nobody would call a flicker. */
export const slowScreen = (clock: F, seed: F): F =>
  sin(clock.mul(1.7).add(seed.mul(90)))
    .mul(0.5)
    .add(sin(clock.mul(2.9).add(seed.mul(40))).mul(0.3))
    .add(sin(clock.mul(0.6).add(seed.mul(17))).mul(0.4))
    .mul(0.42)
    .add(0.5);
