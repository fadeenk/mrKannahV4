import type { Texture } from "three";
import type { Node } from "three/webgpu";
import { abs, cameraPosition, clamp, dot, exp, float, floor, Fn, fract, If, max, min, mix, smoothstep, step, texture, vec2, vec3 } from "three/tsl";
import { dragonLightAt } from "../dragon/dragon-light";
import type { Levels } from "../render/levels";
import { balconyLamps, lampOn, moonOn, SUN_LIGHT } from "./balcony-light";
import { FRONT, MOON_VIEW, NEAR_VIEW, OPEN, SHADE, SUN_SLANT, SUN_VIEW, type Slant, type View } from "./house-shade";
import { MOON_SLANT } from "./house-shadows";
import { STREET_Y } from "./layout.ts";
import { skyLight, TO_SUN } from "./sky";
import { rowLight } from "./strip-band";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V3 = Node<"vec3">;

/** The picture of its shadows, see `HouseShadows`, and `openPicture`. */
export type HouseShade = { shade: Texture; open: Texture };

const LAMP = vec3(1, 0.64, 0.34);

/** Share of a straight light that gets past everything in our house to a surface, 0 to 1. */
function past({ shade }: HouseShade, at: V3, n: V3, slant: Slant, moon: boolean): F {
  const { wide, high } = SHADE;
  const from = at.add(n.mul(0.055)).toVar();
  const flat = from.xy.sub(vec2(...slant).mul(from.z)).toVar();
  const place = ({ x0, x1, y0, y1 }: View): Node<"vec2"> => flat.sub(vec2(x0, y0)).div(vec2(x1 - x0, y1 - y0));
  const within = (p: Node<"vec2">, rim: number): F => step(rim, min(min(p.x, p.y), min(p.x.oneMinus(), p.y.oneMinus())));
  const [all, close] = [place(moon ? MOON_VIEW : SUN_VIEW).toVar(), place(NEAR_VIEW).toVar()];
  const isClose = within(close, 0.002).toVar();
  const spot = mix(all, close, isClose).mul(vec2(wide, high)).sub(0.5).toVar();
  const corner = floor(spot.add(0.5)).toVar();
  const row = isClose.add(moon ? 2 : 0).mul(high);
  const part = spot.sub(corner).toVar();
  const own = float(FRONT).sub(from.z.add(0.045)).reciprocal().toVar();
  const lit = (x: number, y: number): F =>
    step(texture(shade, corner.add(vec2(x + 0.5, y + 0.5)).add(vec2(0, row)).div(vec2(wide, high * 4))).level(float(0)).r, own);
  // Nine cells with the weights of a smooth hill: the steps of the picture do not show along a slanted edge.
  const weights = [part.sub(0.5).pow2().mul(0.5), float(0.75).sub(part.mul(part)), part.add(0.5).pow2().mul(0.5)].map((w) => (w as unknown as Node<"vec2">).toVar());
  const seen = float(0).toVar();
  for (const [i, wx] of weights.entries()) for (const [j, wy] of weights.entries()) seen.addAssign(lit(i - 1, j - 1).mul(wx.x).mul(wy.y));
  return mix(float(1), smoothstep(0.1, 0.9, seen), max(within(all, 0.001), isClose));
}

export const pastSun = (house: HouseShade, at: V3, n: V3): F => past(house, at, n, SUN_SLANT, false);
export const pastMoon = (house: HouseShade, at: V3, n: V3): F => past(house, at, n, MOON_SLANT, true);

/** The picture of the open front knows nothing of what stands behind the high part. */
const BEHIND = -17;

/** How much of the open sky a surface sees between the slabs and piers around it, 0 to 1. */
export function openness({ open }: HouseShade, at: V3, n: V3): F {
  const { x0, x1, y0, y1 } = OPEN;
  const from = at.add(n.mul(0.1)).toVar();
  const look = (up: number): Node<"vec4"> => texture(open, from.xy.add(vec2(0, up)).sub(vec2(x0, y0)).div(vec2(x1 - x0, y1 - y0))).level(float(0));
  // Sine of the angle from the horizon up to the lowest slab in the way, squared.
  const under = (up: number): F => {
    const deep = max(look(up).r.sub(from.z), 0);
    return float(up * up).div(deep.mul(deep).add(up * up));
  };
  const clear = [0.45, 0.75, 1.1, 1.5, 1.9, 2.3, 2.7].map(under).reduce((a, b) => min(a, b)).toVar();
  const wall = clear.sqrt().mul(0.72).add(0.28);
  const floor_ = float(1).sub(clear.oneMinus().max(0).sqrt()).mul(0.9).add(0.1);
  const near = clamp(look(0).g.sub(from.z).div(2.6), 0, 1).mul(0.34).oneMinus();
  const front = mix(mix(wall, floor_, smoothstep(0.5, 0.9, n.y)), 0.5, smoothstep(0.5, 0.9, n.y.negate())).mul(near);
  return mix(front, n.y.mul(0.25).add(0.6), smoothstep(BEHIND, BEHIND - 1, from.z));
}

/** The lamp that a face of the house carries: a point, or a row of lamps in the ground that graze the wall. */
export const ownLamp = Fn(([at, n, lamp]: [V3, V3, Node<"vec4">]) => {
  const light = float(0).toVar();
  If(lamp.w.greaterThan(0.001), () => {
    light.assign(lampOn(at, n, lamp.xyz, 1, 0.3).mul(lamp.w));
  }).ElseIf(lamp.w.lessThan(-0.001), () => {
    const tall = lamp.w.negate();
    const up = at.y.sub(lamp.y).toVar();
    const along = mix(at.x, at.z, step(0.6, abs(n.x)));
    const off = fract(along.sub(lamp.x).div(lamp.z).add(0.5)).sub(0.5).mul(lamp.z);
    const wide = up.max(0).mul(0.26).add(0.1).toVar();
    const beam = exp(off.div(wide).pow2().negate()).mul(min(float(1), float(0.42).div(wide)));
    light.assign(exp(up.div(tall).negate()).mul(smoothstep(0, 0.12, up)).mul(beam.mul(3.4).add(0.3)).mul(smoothstep(-0.2, 0.2, n.y.oneMinus())));
  });
  return light;
});

/**
 * What a wet floor shows of the lamp over it and of the lit glass behind it. `n` is the water's normal, `lamp` the
 * floor's own point lamp, and `glow` tells how much light the rooms send out. The glass stands a step behind the lamp.
 */
export const wetLamps = Fn(([at, n, lamp, glow]: [V3, V3, Node<"vec4">, F]) => {
  const ray = at.sub(cameraPosition).normalize().toVar();
  const cos = clamp(dot(ray, n).negate(), 0.02, 1);
  const fresnel = float(1).sub(cos).pow(5).mul(0.94).add(0.04);
  const back = ray.reflect(n).toVar();
  const to = lamp.xyz.sub(at).toVar();
  const along = max(dot(to, back), 0).toVar();
  const off = to.sub(back.mul(along)).toVar();
  // Water stretches a mirrored light toward the viewer.
  const aside = dot(off, vec3(back.z, 0, back.x.negate()).normalize()).toVar();
  const wide = along.mul(0.02).add(0.06).toVar();
  const spot = exp(aside.mul(aside).add(dot(off, off).sub(aside.mul(aside)).max(0).div(12)).div(wide.mul(wide)).negate()).mul(step(0.5, lamp.w));
  const glass = at.z.sub(lamp.z).add(0.93).max(0).div(back.z.negate().max(0.02)).mul(back.y).toVar();
  const pane = smoothstep(2.5, 2.2, glass).mul(smoothstep(0.02, 0.2, back.z.negate())).mul(step(0.01, abs(lamp.y))).mul(glow);
  return vec3(8, 5, 2.3).mul(spot).add(vec3(0.95, 0.6, 0.3).mul(pane)).mul(fresnel);
});

/** All light on a face of our house, by day and at night. `glow` is what the rooms behind it send out. */
export const houseLight = (levels: Levels, house: HouseShade, at: V3, n: V3, lamp: Node<"vec4">, glow: F): V3 =>
  Fn(() => {
    const open = openness(house, at, n).toVar();
    const air = skyLight(levels, n).mul(open).toVar();
    const out = vec3(0).toVar();
    If(levels.night.lessThan(0.999), () => {
      const sun = SUN_LIGHT.mul(clamp(dot(n, TO_SUN), 0, 1)).mul(pastSun(house, at, n));
      // Sunlit floors and gravel send warm light back into the shade.
      const back = vec3(0.4, 0.3, 0.2).mul(mix(float(0.32), 0.95, smoothstep(0.1, -0.8, n.y)));
      // A little less than the plain sum, as the bake has it beside the window.
      out.addAssign(air.add(back).mul(open.mul(0.65).add(0.35)).add(sun.mul(0.8)).mul(levels.night.oneMinus()));
    });
    If(levels.night.greaterThan(0.001), () => {
      const moon = moonOn(levels, n).mul(pastMoon(house, at, n)).toVar();
      const high = at.y.sub(STREET_Y).max(0);
      const street = vec3(1, 0.72, 0.47).mul(exp(high.mul(-0.2)).mul(0.1).add(0.006)).mul(open.mul(0.6).add(0.4)).mul(mix(1, 0.35, smoothstep(-8, -20, at.z)));
      const lamps = LAMP.mul(ownLamp(at, n, lamp)).add(vec3(1, 0.62, 0.33).mul(glow).mul(0.09));
      // Our own string lights and candle reach only what is near them.
      const near = smoothstep(5, 1.6, abs(at.x.sub(1.65))).mul(smoothstep(4.6, 2, abs(at.y.sub(1.3)))).toVar();
      const ours = vec3(0).toVar();
      If(near.greaterThan(0.001), () => {
        ours.assign(balconyLamps(levels, at, n).mul(near));
      });
      // The row stands low before the house and shines deep into the loggias.
      const row = rowLight(levels, n).mul(open.mul(0.5).add(0.5));
      // In the rain the lamps are all there is, and the bake of our balcony has their light come back warm from the walls.
      const beside = smoothstep(15, 5, at.xy.sub(vec2(1.65, 1.3)).length());
      const warm = mix(vec3(1), vec3(1.03, 0.98, 0.79), weatherOf(levels).closed.mul(beside));
      out.addAssign(air.add(row).add(street).add(lamps).add(ours).mul(warm).add(moon).add(dragonLightAt(at, n)).mul(levels.night));
    });
    return out;
  })();
