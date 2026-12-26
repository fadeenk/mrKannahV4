import type { Mesh } from "three";
import type { Node } from "three/webgpu";
import {
  attribute,
  cameraPosition,
  cameraWorldMatrix,
  clamp,
  dFdx,
  dFdy,
  dot,
  exp,
  float,
  Fn,
  fwidth,
  max,
  mix,
  modelWorldMatrixInverse,
  normalLocal,
  normalView,
  positionLocal,
  positionViewDirection,
  smoothstep,
  step,
  transformNormalToView,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { Levels } from "../../render/levels";
import type { ProbeLitSurface, Surfaces } from "../../render/surfaces";

export type F = Node<"float">;
export type V2 = Node<"vec2">;
export type V3 = Node<"vec3">;
export type V4 = Node<"vec4">;

/** The rotors' ducts from above, millimetres: how far their middles are from the drone's middle, and their radius. */
export const DUCT = { x: 37, z: 36.5, hole: 26.2, rim: 34.5 } as const;

/** The shell where a pixel shows it, in the drone's own space: x to its right, y up, z to its tail. Millimetres. */
export type Body = {
  at: V3;
  normal: V3;
  /** From the eye to the shell. */
  eye: V3;
  /** From the drone's middle to the eye: the same for the whole drone. */
  viewer: V3;
  /** 1 in the hollow walls of the ducts. A sharp mirror there would squeeze the whole room into a crumpled spot. */
  hollow: F;
  /** 1 where the shell faces the eye, 0 at its outline. */
  facing: F;
  /** Light that reaches a groove of the shell, 0 to 1. */
  open: F;
  /** Size of a pixel on the shell. */
  pixel: F;
};

export type SkinTools = {
  surfaces: Surfaces;
  levels: Levels;
  body: Body;
  /** Seconds. It stands still for a visitor who asked for less motion. */
  clock: F;
};

export type MakeSkin = (tools: SkinTools) => ProbeLitSurface;

export function bodyOf(shell: Mesh): Body {
  const size = shell.scale.x * 1000;
  const middle = vec3(shell.position.x, shell.position.y, shell.position.z).mul(1000);
  const at = vec3(positionLocal).mul(size).add(middle);
  const from = modelWorldMatrixInverse.mul(vec4(cameraPosition, 1)).xyz.mul(size).add(middle);
  const normal = vec3(normalLocal).normalize();
  const eye = vec3(at.sub(from).normalize());
  // All four ducts lie on each other here.
  const out = at.xz.abs().sub(vec2(DUCT.x, DUCT.z));
  const inward = dot(normal.xz.mul(at.xz.sign()), out).negate().div(max(out.length(), 1));
  return {
    at,
    normal,
    eye,
    viewer: vec3(from.normalize()),
    hollow: smoothstep(0.12, 0.5, inward).mul(step(out.length(), DUCT.rim + 14)),
    facing: clamp(dot(normal, eye).negate(), 0, 1),
    open: attribute<"vec4">("color", "vec4").r,
    pixel: max(dFdx(at).length(), dFdy(at).length()),
  };
}

/** The normal for the light, bent against a slope that lies in the shell's surface. */
export const bent = (normal: V3, slope: V3): V3 => vec3(transformNormalToView(normal.sub(slope).normalize()));

/** Where the eye sees to in the mirror of the shell, in the room's axes. */
export const mirrored = (): V3 =>
  vec3(positionViewDirection.negate().reflect(normalView).transformDirection(cameraWorldMatrix));

/** 0 where the shell bends so fast that a line in its mirror is thinner than a pixel: such a line would crawl. */
export const still = (to: V3): F => smoothstep(0.5, 0.12, fwidth(to.y));

/** The light of a studio for polished metal: a soft bright sky, a low band of light and a dark floor. */
export const studio = Fn(([to]: [V3]): V3 => {
  const sky = smoothstep(0.05, 0.95, to.y).mul(0.55);
  const low = to.y.sub(0.1).div(0.13);
  const band = exp(low.mul(low).negate()).mul(0.8);
  return vec3(sky.add(band).add(0.03));
});

/** Two soft lamps in the gloss of a clear coat: they draw the shape of the shell where the room is dark. */
export const gloss = Fn(([facing, night]: [F, F]): V3 => {
  const to = mirrored().toVar();
  const box = (from: number, wide: number): F => smoothstep(wide, wide * 0.55, to.y.sub(from).abs());
  const lamps = vec3(0.75, 0.88, 1).mul(box(0.8, 0.1)).add(vec3(1, 0.82, 0.62).mul(box(0.42, 0.045)).mul(0.6));
  const mirrors = facing.oneMinus().pow(5).mul(0.9).add(0.055);
  return vec3(lamps.mul(mirrors).mul(still(to)).mul(night.mul(1.4).add(0.3)));
});

/** A number from 0 to 1 that belongs to a cell of a grid. */
export const chance = Fn(([cell]: [V2]): F => {
  const p = cell.xyx.mul(0.1031).fract().toVar();
  p.addAssign(dot(p, p.yzx.add(33.33)));
  return float(p.x.add(p.y).mul(p.z).fract());
});

export const chance3 = Fn(([cell]: [V3]): V3 => {
  const p = cell.mul(vec3(0.1031, 0.103, 0.0973)).fract().toVar();
  p.addAssign(dot(p, p.yxz.add(33.33)));
  return vec3(p.xxy.add(p.yxx).mul(p.zyx).fract());
});

/** Noise and its slope in one go: xyz is the slope and w the height, about -0.7 to 0.7. */
export const hills = Fn(([p]: [V3]): V4 => {
  const cell = p.floor().toVar();
  const f = p.fract().toVar();
  const u = f.mul(f).mul(f).mul(f.mul(f.mul(6).sub(15)).add(10)).toVar();
  const du = f.mul(f).mul(f.mul(f.sub(2)).add(1)).mul(30).toVar();
  const corner = (x: number, y: number, z: number): V4 => {
    const lean = chance3(cell.add(vec3(x, y, z))).mul(2).sub(1).toVar();
    return vec4(lean, dot(lean, f.sub(vec3(x, y, z)))).toVar();
  };
  const [a, b, c, d] = [corner(0, 0, 0), corner(1, 0, 0), corner(0, 1, 0), corner(1, 1, 0)];
  const [e, g, h, i] = [corner(0, 0, 1), corner(1, 0, 1), corner(0, 1, 1), corner(1, 1, 1)];
  const low = mix(a, b, u.x).toVar();
  const lowFar = mix(c, d, u.x).toVar();
  const high = mix(e, g, u.x).toVar();
  const highFar = mix(h, i, u.x).toVar();
  const under = mix(low, lowFar, u.y).toVar();
  const over = mix(high, highFar, u.y).toVar();
  const all = mix(under, over, u.z).toVar();
  const slope = vec3(
    mix(mix(b.w.sub(a.w), d.w.sub(c.w), u.y), mix(g.w.sub(e.w), i.w.sub(h.w), u.y), u.z),
    mix(lowFar.w.sub(low.w), highFar.w.sub(high.w), u.z),
    over.w.sub(under.w),
  ).mul(du);
  return vec4(all.xyz.add(slope), all.w).mul(1.41);
});

/** A bell: 1 in the middle, about a third at `wide`. */
export const bell = (x: F, wide: number | F): F => {
  const t = x.div(wide);
  return exp(t.mul(t).negate());
};
