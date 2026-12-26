import type { Node } from "three/webgpu";
import { float, max, min, mix, sin, smoothstep, step } from "three/tsl";
import type { Levels } from "../render/levels";
import type { QuarterShade } from "./quarter-light";

type F = Node<"float">;
type V3 = Node<"vec3">;

export type Pixel = {
  levels: Levels;
  shade: QuarterShade;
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
  stain: Node<"vec4">;
  open: F;
};

export type Look = {
  albedo: V3;
  normal: V3;
  dim: F;
  sunny: F;
  gloss: F;
  atNight: V3;
  byDay: V3;
};

export const clear = (size: number, width: F): F => smoothstep(0.42, 0.17, width.div(size));

export function panel(f: Node<"vec2">, wide: Node<"vec2">): F {
  const e = min(f, float(1).sub(f)).toVar();
  const edge = min(e.x, e.y);
  const near = smoothstep(0.36, 0.12, max(wide.x, wide.y));
  const line = smoothstep(0.05, 0.1, edge).mul(smoothstep(0.2, 0.13, edge));
  const lit = mix(-0.32, 0.2, step(f.x.add(f.y.oneMinus()), 1));
  return line.mul(lit).mul(near).add(1);
}

export const slowScreen = (clock: F, seed: F): F =>
  sin(clock.mul(1.7).add(seed.mul(90)))
    .mul(0.5)
    .add(sin(clock.mul(2.9).add(seed.mul(40))).mul(0.3))
    .add(sin(clock.mul(0.6).add(seed.mul(17))).mul(0.4))
    .mul(0.42)
    .add(0.5);
