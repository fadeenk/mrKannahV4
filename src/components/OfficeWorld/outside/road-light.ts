import type { Texture } from "three";
import type { Node } from "three/webgpu";
import { abs, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, dFdx, dFdy, dot, exp, float, Fn, max, min, mix, round, smoothstep, step, texture, vec2, vec4 } from "three/tsl";
import { roughDepth } from "../render/depth";
import { CORNER, GRID, ISLAND, LAST_STREET } from "./traffic-roads.ts";
import type { Weather } from "./weather";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

const LAST_Z = GRID.z + LAST_STREET * GRID.dz;

export const asphaltAt = (at: V2, soft: F): F => {
  const along = at.y.sub(GRID.z);
  const v = abs(along.sub(round(along.div(GRID.dz)).clamp(0, LAST_STREET).mul(GRID.dz))).sub(GRID.street).toVar();
  const off = abs(at.x.sub(GRID.x)).toVar();
  const u = off.sub(GRID.boulevard).toVar();
  const beyond = max(float(GRID.z - GRID.street).sub(at.y), at.y.sub(LAST_Z + GRID.street)).toVar();
  const bend = float(CORNER).sub(vec2(float(CORNER).sub(u).max(0), float(CORNER).sub(v).max(0)).length());
  const isCorner = step(0, u).mul(step(0, v)).mul(step(beyond, 0));
  const outside = min(min(max(u, beyond), v), mix(float(99), bend, isCorner));
  const { half, round: bow, from } = ISLAND;
  const inner = vec2(off.sub(half - bow), float(from + bow).sub(v)).toVar();
  const toIsland = max(inner, 0).length().add(min(max(inner.x, inner.y), 0)).sub(bow);
  return smoothstep(soft, soft.negate(), max(outside, toIsland.negate()).add(0.08));
};

export const beforeRoad = (world: V3): V4 => {
  const clip = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(world, 1))).toVar();
  return vec4(clip.xy, mix(clip.z.mul(1 + 4e-4), clip.z.sub(clip.w.mul(1e-6)), roughDepth()), clip.w);
};

const RIPPLE = { across: 0.026, along: 0.075 } as const;
export const RIPPLED = 0.34;

export const mirrorOf = (at: V3, lamp: V3, size: F): F =>
  Fn(() => {
    const toLamp = lamp.sub(at).toVar();
    const half = cameraPosition.sub(at).normalize().add(toLamp.normalize()).toVar();
    const toward = cameraPosition.xz.sub(at.xz).normalize().toVar();
    const slope = vec2(half.x.mul(toward.y).sub(half.z.mul(toward.x)), dot(half.xz, toward)).div(half.y.max(0.01)).toVar();
    const blur = size.div(toLamp.y.max(0.1).mul(2));
    const own = vec2(RIPPLE.across ** 2, RIPPLE.along ** 2).add(blur.mul(blur)).toVar();
    const [a, b] = [dFdx(slope).toVar(), dFdy(slope).toVar()];
    const wide = a.mul(a).add(b.mul(b)).mul(0.35).add(own).toVar();
    return exp(dot(slope.mul(slope), vec2(1).div(wide)).negate()).mul(own.x.mul(own.y).div(wide.x.mul(wide.y)).sqrt());
  })();

export const glossOf = (steep: F): F => float(1).sub(steep).max(0).pow2().mul(1.75).add(0.16);

export const filmOf = ({ wet }: Pick<Weather, "wet">): F => smoothstep(0.4, 0.95, wet);

export const filmOn = (clouds: Texture, at: V2): F => smoothstep(0.2, 0.75, texture(clouds, at.mul(0.19)).g).mul(1.1).add(0.4);
