import type { Texture } from "three";
import type { Node } from "three/webgpu";
import { abs, clamp, dot, float, floor, fract, inverseSqrt, max, min, select, texture, vec2, vec3, vec4 } from "three/tsl";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/** The twelve pixels around a place, from the one at its upper left:
 *     b c
 *   e f g h
 *   i j k l
 *     n o
 */
const AROUND = {
  b: [0, -1], c: [1, -1],
  e: [-1, 0], f: [0, 0], g: [1, 0], h: [2, 0],
  i: [-1, 1], j: [0, 1], k: [1, 1], l: [2, 1],
  n: [0, 2], o: [1, 2],
} as const;
type Name = keyof typeof AROUND;
const NAMES = Object.keys(AROUND) as Name[];
/** For each of the four middle pixels: itself, and its neighbours above, left, right and below. */
const CROSSES = [
  ["f", "b", "e", "g", "j"],
  ["g", "c", "f", "h", "k"],
  ["j", "f", "i", "k", "n"],
  ["k", "g", "j", "l", "o"],
] as const satisfies readonly (readonly Name[])[];

const SMALL = 1 / 32768;

/**
 * A place in a picture that is drawn smaller than it shows, with edges that stay edges: the filter grows long along an
 * edge and narrow across it. After EASU of FidelityFX Super Resolution 1, Copyright (c) 2021 Advanced Micro Devices, Inc.,
 * MIT licence. Use it inside a `Fn`.
 */
export function enlarged(picture: Texture, at: V2, size: V2): V4 {
  const place = at.mul(size).sub(0.5).toVar();
  const corner = floor(place).toVar();
  const f = fract(place).toVar();
  const pixel = {} as Record<Name, V3>;
  const lit = {} as Record<Name, F>;
  for (const name of NAMES) {
    pixel[name] = texture(picture, corner.add(vec2(...AROUND[name])).add(0.5).div(size)).rgb.toVar();
    lit[name] = dot(pixel[name], vec3(0.5, 1, 0.5)).toVar();
  }

  // Which way the light changes here, and how clearly.
  const way = vec2(0).toVar();
  const clear = float(0).toVar();
  const shares = [f.x.oneMinus().mul(f.y.oneMinus()), f.x.mul(f.y.oneMinus()), f.x.oneMinus().mul(f.y), f.x.mul(f.y)];
  CROSSES.forEach(([middle, above, left, right, below], i) => {
    const slope = (from: F, to: F): { change: F; sure: F } => {
      const change = to.sub(from).toVar();
      const steepest = max(max(abs(to.sub(lit[middle])), abs(lit[middle].sub(from))), SMALL);
      const sure = clamp(abs(change).div(steepest), 0, 1).toVar();
      return { change, sure: sure.mul(sure) };
    };
    const [x, y] = [slope(lit[left], lit[right]), slope(lit[above], lit[below])];
    way.addAssign(vec2(x.change, y.change).mul(shares[i]));
    clear.addAssign(x.sure.add(y.sure).mul(shares[i]));
  });
  const long = dot(way, way).toVar();
  way.assign(select(long.lessThan(SMALL), vec2(1, 0), way.mul(inverseSqrt(max(long, SMALL)))));
  clear.assign(clear.mul(0.5).pow2());

  const slanted = float(1).div(max(abs(way.x), abs(way.y)));
  const shape = vec2(slanted.sub(1).mul(clear).add(1), clear.mul(-0.5).add(1)).toVar();
  const lobe = clear.mul(-0.29).add(0.5).toVar();
  const widest = float(1).div(lobe).toVar();
  const sum = vec3(0).toVar();
  const all = float(0).toVar();
  for (const name of NAMES) {
    const off = vec2(...AROUND[name]).sub(f).toVar();
    const turned = vec2(dot(off, way), dot(off, vec2(way.y.negate(), way.x))).mul(shape).toVar();
    const far = min(dot(turned, turned), widest).toVar();
    // Close to a Lanczos filter, without its sines.
    const wide = far.mul(0.4).sub(1).pow2().mul(25 / 16).sub(9 / 16);
    const weight = wide.mul(far.mul(lobe).sub(1).pow2()).toVar();
    sum.addAssign(pixel[name].mul(weight));
    all.addAssign(weight);
  }
  // Never brighter or darker than the four nearest pixels: no bright seam runs along a dark edge.
  const near = [pixel.f, pixel.g, pixel.j, pixel.k];
  const least = near.reduce((a, b) => min(a, b) as unknown as V3);
  const most = near.reduce((a, b) => max(a, b) as unknown as V3);
  return vec4(clamp(sum.div(all), least, most), 1) as unknown as V4;
}
