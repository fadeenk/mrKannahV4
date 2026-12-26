import type { Texture } from "three";
import type { Node } from "three/webgpu";
import { dot, exp, float, max, mix, smoothstep, step, texture, vec3 } from "three/tsl";
import { dragonLightAt } from "../dragon/dragon-light";
import type { Levels } from "../render/levels";
import { moonOn } from "./balcony-light";
import { cloudShade, dayGlow, STREET_WARMTH, SUNLIGHT, type CityShade } from "./city-light";
import { CITY_SUN, MAP_CORNER, MAP_SPAN, MAP_TOP } from "./city-map.ts";
import { droneLampAt } from "./drone-lamp";
import { HOMES } from "./lamp-map.ts";
import { inArea, type LightView } from "./light-view";
import { ballGlowAt } from "./sphere";
import { lampsFrom, streetLight } from "./street-light";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V3 = Node<"vec3">;

/** What the light of the quarter needs: the coarse map of the city, the lamps seen from above, and what sun and moon see. */
export type QuarterShade = CityShade & { homes: Texture; sun: LightView; moon: LightView };

export const TO_CITY_SUN = vec3(...CITY_SUN);

/** What reaches a place from outside, before its own relief turns it. */
export type Reach = {
  /** Share of the sky that it sees, 0.2 to 1. */
  open: F;
  /** Mean height of what stands around it, metres. */
  crowd: F;
  inSun: F;
  inMoon: F;
  /** Lamps at the houses, and those along the streets. */
  homes: V3;
  streets: V3;
};

/** Call it outside every branch of the shader: it compares depths. `loose` keeps a rough surface out of its own shadow. */
export function reachOf(levels: Levels, shade: QuarterShade, at: V3, n: V3, high: F, loose = 1): Reach {
  const { clock } = weatherOf(levels);
  const over = texture(shade.map, at.xz.add(n.xz.mul(3.4)).sub(MAP_CORNER).div(MAP_SPAN)).level(float(0)).toVar();
  const crowd = over.g.mul(MAP_TOP).toVar();
  const near = inArea(at.xz).toVar();
  const far = smoothstep(-1.4, 1.4, high.sub(over.r.mul(MAP_TOP)));
  const pastOurs = (top: F): F => smoothstep(0.4, 2.2, top.mul(MAP_TOP).sub(high)).oneMinus();
  const inSun = mix(far, shade.sun.reaches(at, n, loose), near).mul(pastOurs(over.b)).mul(cloudShade(shade.clouds, at.xz, clock)).toVar();
  const inMoon = mix(float(0.8), shade.moon.reaches(at, n, loose), near).mul(pastOurs(over.a)).toVar();

  // A lamp beside a door lights the wall up to a little above itself, one on the ground only what is low.
  const home = lampsFrom(shade.homes, HOMES, at.xz.add(n.xz.mul(0.45)));
  const over_ = high.sub(1.9).max(0);
  const byDoor = mix(0.55, 1, smoothstep(0, 1.9, high)).mul(exp(over_.mul(over_).mul(-0.5)));
  const underRoof = step(0.3, n.y).mul(smoothstep(2.1, 2.5, high)).oneMinus();
  const homes = home.light.mul(mix(exp(high.mul(-0.6)), byDoor, home.high)).mul(underRoof).toVar();
  // A street lamp hangs over the road: what looks at the road gets more of it, and what stands higher gets none.
  const streets = streetLight(at.xz.add(n.xz.mul(2.5))).mul(smoothstep(9.6, 6, high)).mul(mix(0.62, 1, n.y.max(0))).toVar();

  return {
    crowd,
    open: smoothstep(-16, 9, high.sub(crowd)).mul(0.75).add(0.25).toVar(),
    inSun,
    inMoon,
    homes,
    streets,
  };
}

/** Light by day on a face that looks along `n`. `sunny` takes sun away from what its own relief shades. */
export function dayOn(reach: Reach, n: V3, sunny: F | number = 1): V3 {
  const sun = SUNLIGHT.mul(max(dot(n, TO_CITY_SUN), 0)).mul(reach.inSun).mul(sunny);
  // Sunlit gravel and walls send warm light into the shade.
  const bounce = vec3(0.34, 0.26, 0.185).mul(n.y.mul(-0.5).add(0.6)).mul(reach.open.mul(0.7).add(0.3));
  return sun.add(dayGlow(n, reach.open)).add(bounce);
}

/** Light at night on a face at `at` that looks along `n`. */
export function nightOn(levels: Levels, reach: Reach, at: V3, n: V3, high: F, streets: F | number = 1): V3 {
  const { flash, flashAt } = weatherOf(levels);
  const air = vec3(0.012, 0.0135, 0.022).add(vec3(0.021, 0.0135, 0.0115).mul(float(1).sub(n.z).mul(0.35).add(0.5)));
  const lightning = vec3(0.26, 0.31, 0.45).mul(flash).mul(max(dot(n, vec3(flashAt)), 0).add(0.1)).mul(0.35);
  const spill = STREET_WARMTH.mul(exp(high.mul(-0.16)).mul(0.03).add(0.004));
  return air
    .add(lightning)
    .mul(reach.open)
    .add(dragonLightAt(at, n))
    .add(droneLampAt(levels, at, n))
    .add(ballGlowAt(levels, at, n).mul(reach.open))
    .add(moonOn(levels, n).mul(reach.inMoon).mul(0.5))
    .add(spill)
    .add(reach.homes)
    .add(reach.streets.mul(streets));
}
