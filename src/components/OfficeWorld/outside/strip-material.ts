import { AdditiveBlending, DoubleSide, type Texture } from "three";
import { MeshBasicNodeMaterial, type Node } from "three/webgpu";
import {
  abs,
  attribute,
  cameraPosition,
  clamp,
  dFdx,
  dFdy,
  dot,
  float,
  Fn,
  max,
  mix,
  positionWorld,
  sin,
  smoothstep,
  texture,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import type { Levels } from "../render/levels";
import { airTo, cloudCap, cloudShade, dayGlow, floodLight, ROW_SUN, SUNLIGHT } from "./city-light";
import { TOWER_HIGH } from "./lattice-tower.ts";
import { standOf, STREET_Y } from "./layout.ts";
import { covered } from "./rooms";
import { weatherOf } from "./weather";

type F = Node<"float">;
type V3 = Node<"vec3">;

/** Light of the night sky and the city on a landmark that no lamp lights. */
const NIGHT_AIR = vec3(0.021, 0.021, 0.03);

export type Surface = {
  n: V3;
  albedo: V3;
  /** Its light at night: from lamps at its foot, 0 to 1, and its own. */
  wash: F;
  glow: V3;
  /** Its own light by day. */
  dayLight?: V3;
};

/** What a surface in the row sends to the eye by day and at night, through the air between them. */
export function seenFar(levels: Levels, clouds: Texture, { n, albedo, wash, glow, dayLight = vec3(0) }: Surface): V3 {
  const { clock } = weatherOf(levels);
  const at = positionWorld.toVar();
  const away = at.sub(cameraPosition).toVar();
  const distance = away.length().toVar();
  const ray = away.div(distance).toVar();
  const high = at.y.sub(STREET_Y).max(0).toVar();
  const mist = texture(clouds, vec2(at.x.add(at.z).mul(0.0016).add(clock.mul(0.0012)), at.y.mul(0.0052))).r.toVar();
  const day = albedo.mul(SUNLIGHT.mul(max(dot(n, ROW_SUN), 0)).mul(cloudShade(clouds, at.xz, clock)).add(dayGlow(n, float(1)))).add(dayLight);
  const night = albedo.mul(NIGHT_AIR.add(floodLight(high, float(200)).mul(wash).mul(0.75))).add(glow);
  const { haze, fog, glare } = airTo(levels, ray, distance, high, mist);
  const color = mix(mix(day, night, levels.night), haze.mul(1.12), cloudCap(levels, high, mist));
  return mix(color, haze, fog).mul(glare);
}

/** Everything that ShapeWriter writes. */
export function shapeMaterial(levels: Levels, clouds: Texture): MeshBasicNodeMaterial {
  const m = new MeshBasicNodeMaterial();
  m.name = "Row shapes";
  m.fragmentNode = Fn(() => {
    const tone = attribute<"vec4">("tone", "vec4").toVar();
    const glow = attribute<"vec4">("glow", "vec4").toVar();
    const blink = smoothstep(0.35, 0.9, sin(weatherOf(levels).clock.mul(2.4))).mul(0.95).add(0.05);
    return vec4(
      seenFar(levels, clouds, {
        n: attribute<"vec4">("normal", "vec4").xyz.normalize(),
        albedo: tone.rgb.mul(tone.rgb),
        wash: tone.a,
        glow: glow.rgb.mul(mix(1, blink, glow.w)),
      }),
      1,
    );
  })();
  return m;
}
