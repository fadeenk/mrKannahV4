import type { Texture } from "three";
import type { Node } from "three/webgpu";
import { float, max, abs, mix, smoothstep, step, texture, vec2 } from "three/tsl";
import { HOMES, LAMP_TOP, STREETS, type LampArea } from "./lamp-map.ts";
import { streetPictures } from "./street-lamps.ts";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

/** Light in a picture of lamps at a place, and how high up it comes from. No light beside the picture. */
export function lampsFrom(map: Texture, { x0, z0, span }: LampArea, at: V2): { light: V3; high: F } {
  const uv = at.sub(vec2(x0, z0)).div(span).toVar();
  const found = texture(map, uv).level(float(0)).toVar();
  const inside = step(0, uv.x).mul(step(uv.x, 1)).mul(step(0, uv.y)).mul(step(uv.y, 1));
  return { light: found.rgb.mul(found.rgb).mul(inside.mul(LAMP_TOP)), high: found.a };
}

/** What the street lamps throw on the ground at a place, for the ground itself, walls, cars and people. */
export function streetLight(at: V2): V3 {
  const { near, far } = streetPictures();
  const beside = max(abs(at.x.sub(HOMES.x0 + HOMES.span / 2)), abs(at.y.sub(HOMES.z0 + HOMES.span / 2)));
  const coarse = smoothstep(HOMES.span / 2 - 14, HOMES.span / 2 - 2, beside);
  return mix(lampsFrom(near, HOMES, at).light, lampsFrom(far, STREETS, at).light, coarse);
}
