import type { Node, Texture } from "three/webgpu";
import { atan, cameraPosition, clamp, dot, exp, float, max, mix, smoothstep, step, texture, vec2, vec3 } from "three/tsl";
import type { Levels } from "../render/levels";
import { STREET_Y } from "./layout.ts";
import { filmOf } from "./road-light";
import { MIDDLE, POLES, SIGN } from "./sign-plan.ts";
import { TO_MOON } from "./sky-moon";
import { acrossRow, rowAlong } from "./strip-band";
import type { Weather } from "./weather";

type F = Node<"float">;
type V3 = Node<"vec3">;

/**
 * What a wet road mirrors. Each light has its image straight below it, drawn out toward the eye because no road is
 * flat, and only asphalt holds the film of water: the island, the yards and the slabs drink it.
 */

/** What water returns of a light at this sine of the angle to the road. */
const returned = (steep: F): F => float(1).sub(clamp(steep, 0, 1)).pow(5).mul(0.96).add(0.03);

type WetRoad = {
  /** The ground at the pixel, and the way from the eye to it. */
  at: V3;
  ray: V3;
  /** 1 on asphalt, 0 on all other ground. */
  asphalt: F;
  /** The world's soft noise. */
  clouds: Texture;
  weather: Weather;
};

/** The great lights that stand behind the road, in the road: the row, the moon and the lit face of the welcome sign. */
export function roadMirror(levels: Levels, { at, ray, asphalt, clouds, weather }: WetRoad): V3 {
  const distance = at.sub(cameraPosition).length().toVar();
  const waves = texture(clouds, at.xz.mul(vec2(0.02, 0.1))).toVar();
  const pools = texture(clouds, at.xz.mul(vec2(0.0085, 0.0125)).add(0.37)).toVar();
  // Each piece of the film leans its own way, so a streak has ragged sides.
  const lean = waves.g.sub(0.5).add(waves.r.sub(0.5).mul(0.5)).mul(0.042).toVar();
  const back = vec3(ray.x.add(lean), max(ray.y.negate(), 0.004), ray.z).normalize().toVar();
  const film = smoothstep(0.3, 0.6, pools.r.mul(0.5).add(waves.a.mul(0.165)).add(waves.g.mul(0.335))).mul(0.85).add(0.15);

  // The row is made of single lights, and each draws a streak of its own.
  const straight = vec3(ray.x.add(lean.mul(0.3)), back.y, ray.z);
  const single = texture(clouds, vec2(acrossRow(at, straight).mul(8), 0.31)).level(float(0));
  const streaks = smoothstep(0.35, 0.66, single.g.mul(0.6).add(single.a.mul(0.4))).mul(1.7).add(0.35);
  const row = rowAlong(levels, at, back, 1.5).mul(mix(float(1), streaks, smoothstep(45, 120, distance)));

  // The sign stands before the row, so its image covers that of the row.
  const reach = float(SIGN.z).sub(at.z).div(max(back.z, 0.02)).toVar();
  const board = vec2(at.x.add(back.x.mul(reach)).sub(SIGN.x), at.y.add(back.y.mul(reach)).sub(STREET_Y))
    .div(SIGN.scale)
    .sub(vec2((POLES[0] + POLES[1]) / 2, MIDDLE))
    .div(vec2(3.2, 1.9));
  const sign = smoothstep(1.25, 0.6, board.length()).mul(step(0.5, reach)).mul(step(0.02, back.z));

  const turn = back.x.mul(TO_MOON.z).sub(back.z.mul(TO_MOON.x)).div(back.xz.length().mul(TO_MOON.xz.length()));
  const lift = atan(back.y.div(back.xz.length())).sub(atan(TO_MOON.y.div(TO_MOON.xz.length())));
  const ahead = step(0, dot(back.xz, TO_MOON.xz));
  const moon = vec3(0.62, 0.7, 0.86)
    .mul(1.6)
    .mul(exp(turn.div(0.1).pow2().add(lift.div(0.2).pow2()).negate()))
    .mul(ahead)
    .mul(weather.closed.oneMinus());

  // Near the eye one looks down into the water and sees the road.
  const far = smoothstep(18, 75, distance);
  return mix(row.add(moon), vec3(0.72, 0.62, 0.5), sign)
    .mul(returned(back.y))
    .mul(film)
    .mul(far)
    .mul(1.8)
    .mul(asphalt)
    .mul(filmOf(weather));
}
