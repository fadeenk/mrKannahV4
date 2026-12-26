import type { Texture } from "three";
import type { Node } from "three/webgpu";
import { exp, float, max, mix, smoothstep, step, texture, vec2, vec3 } from "three/tsl";
import type { Levels } from "../render/levels";
import { MAP_CORNER, MAP_SPAN, MAP_TOP } from "./city-map.ts";
import { ROW_Z } from "./layout.ts";
import { hazeColor } from "./sky";
import { nearMoon } from "./sky-moon";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

export const SUNLIGHT = vec3(4.5, 3.65, 2.6);
export const STREET_WARMTH = vec3(1, 0.73, 0.5);

export const ROW_SUN = vec3(0.8, 0.52, -0.3);
export const inRow = (at: V3): F => step(ROW_Z - 2, at.z);

export type CityShade = { map: Texture; clouds: Texture };

export function cloudShade(clouds: Texture, at: V2, clock: F): F {
  const drift = vec2(0.0021, -0.0013).mul(clock.mul(1.6));
  return smoothstep(0.66, 0.46, texture(clouds, at.mul(0.00125).add(drift)).level(float(1)).r).mul(0.7).add(0.3);
}

export function lightAround({ map, clouds }: CityShade, at: V3, n: V3, high: F, clock: F): { open: F; inSun: F; crowd: F } {
  const spot = at.xz.add(n.xz.mul(3.4)).sub(MAP_CORNER).div(MAP_SPAN);
  const over = texture(map, spot).level(float(0)).toVar();
  const crowd = over.g.mul(MAP_TOP).toVar();
  return {
    crowd,
    open: smoothstep(-24, 12, high.sub(crowd)).mul(0.8).add(0.2).toVar(),
    inSun: smoothstep(-1.4, 1.4, high.sub(over.r.mul(MAP_TOP))).mul(cloudShade(clouds, at.xz, clock)).toVar(),
  };
}

export const streetGlow = (high: F): V3 => STREET_WARMTH.mul(exp(high.mul(-0.16)).mul(0.12).add(exp(high.mul(-0.045)).mul(0.02)));

export const floodLight = (high: F, top: F): V3 =>
  vec3(1, 0.86, 0.66).mul(exp(high.mul(-0.05)).mul(0.9).add(exp(top.sub(high).max(0).mul(-0.1)).mul(0.6)).add(0.34));

export const cloudCap = (levels: Levels, high: F, mist: F): F =>
  smoothstep(110, 200, high.add(mist.sub(0.5).mul(50)))
    .mul(weatherOf(levels).rain.mul(0.6).add(0.04))
    .mul(levels.night);

export const dayGlow = (n: V3, open: F): V3 => mix(vec3(0.24, 0.215, 0.19), vec3(0.36, 0.52, 0.86), n.y.mul(0.5).add(0.5)).mul(open);

export type Air = {
  haze: V3;
  fog: F;
  glare: F;
};

export function airTo(levels: Levels, ray: V3, distance: F, high: F, mist: F): Air {
  const { rain, indoors } = weatherOf(levels);
  const { night } = levels;
  const level = vec3(ray.x, 0, ray.z).normalize().toVar();
  const near = mix(vec3(0.021, 0.024, 0.041), vec3(0.05, 0.043, 0.058), rain);
  const far = smoothstep(60, 340, distance);
  const lit = hazeColor(levels, level, nearMoon(level)).toVar();
  const haze = mix(lit, mix(near, lit, far), night).mul(mist.mul(0.55).add(0.72)).toVar();
  const lowAir = exp(high.mul(-0.022));
  const ground = exp(high.mul(-0.14)).mul(smoothstep(30, 150, distance));
  const thickNight = mix(0.0004, 0.0013, rain).mul(lowAir.mul(0.9).add(0.7)).add(ground.mul(mix(0.0006, 0.0012, rain)));
  const thick = mix(lowAir.mul(0.00045).add(0.00025).add(ground.mul(0.0005)), thickNight, night);
  const fog = float(1).sub(exp(max(distance.sub(16), 0).mul(thick).negate())).toVar();
  return { haze, fog, glare: indoors.mul(float(1).sub(night)).mul(0.3).add(1) };
}
