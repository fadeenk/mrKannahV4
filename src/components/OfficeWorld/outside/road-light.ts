import type { Texture } from "three";
import type { Node } from "three/webgpu";
import { abs, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, dFdx, dFdy, dot, exp, float, Fn, max, min, mix, round, smoothstep, step, texture, vec2, vec4 } from "three/tsl";
import { roughDepth } from "../render/depth";
import { CORNER, GRID, ISLAND, LAST_STREET } from "./traffic-roads.ts";
import type { Weather } from "./weather";

/** What the lamps of the traffic do to the road: where the asphalt lies, and where a wet road shows a lamp. */

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

const LAST_Z = GRID.z + LAST_STREET * GRID.dz;

/** 1 on the asphalt that cars drive on, 0 on the island, the pavement and the ground beyond: pastAsphalt() for the shader. */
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

/**
 * Where a flat picture on the road stands on the screen: before the road by the same few steps of the depth, near and
 * far. A lift in metres is lost far away, and near it runs over the foot of what stands on the road.
 */
export const beforeRoad = (world: V3): V4 => {
  const clip = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(world, 1))).toVar();
  // A reversed depth grows toward the eye, and its steps are a share of the depth itself.
  return vec4(clip.xy, mix(clip.z.mul(1 + 4e-4), clip.z.sub(clip.w.mul(1e-6)), roughDepth()), clip.w);
};

/** How far the grain of a wet road tilts its water, as a slope: across the view and along it, where the eye sees over the grain. */
const RIPPLE = { across: 0.026, along: 0.075 } as const;
/** Radians to both sides of the mirror's angle within which one sees anything of a lamp in the road. */
export const RIPPLED = 0.34;

/**
 * What a wet road at `at` shows of a lamp, 0 to 1. The film of water mirrors the lamp where it is tilted halfway
 * between the lamp and the eye. So the image hangs straight below its lamp on the screen, and a low view draws it
 * long. What is finer than a pixel goes into its mean.
 */
export const mirrorOf = (at: V3, lamp: V3, size: F): F =>
  Fn(() => {
    const toLamp = lamp.sub(at).toVar();
    const half = cameraPosition.sub(at).normalize().add(toLamp.normalize()).toVar();
    const toward = cameraPosition.xz.sub(at.xz).normalize().toVar();
    const slope = vec2(half.x.mul(toward.y).sub(half.z.mul(toward.x)), dot(half.xz, toward)).div(half.y.max(0.01)).toVar();
    // A large lamp near the ground covers more than one tilt.
    const blur = size.div(toLamp.y.max(0.1).mul(2));
    const own = vec2(RIPPLE.across ** 2, RIPPLE.along ** 2).add(blur.mul(blur)).toVar();
    const [a, b] = [dFdx(slope).toVar(), dFdy(slope).toVar()];
    const wide = a.mul(a).add(b.mul(b)).mul(0.35).add(own).toVar();
    return exp(dot(slope.mul(slope), vec2(1).div(wide)).negate()).mul(own.x.mul(own.y).div(wide.x.mul(wide.y)).sqrt());
  })();

/** The share of a lamp's light that wet asphalt sends back, by the sine of the steepness: more in a low view. */
export const glossOf = (steep: F): F => float(1).sub(steep).max(0).pow2().mul(1.75).add(0.16);

/** 0 for the dry road of a clear night, 1 while it rains. */
export const filmOf = ({ wet }: Pick<Weather, "wet">): F => smoothstep(0.4, 0.95, wet);

/** Where the water stands and where the road has drunk it. */
export const filmOn = (clouds: Texture, at: V2): F => smoothstep(0.2, 0.75, texture(clouds, at.mul(0.19)).g).mul(1.1).add(0.4);
