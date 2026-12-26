import { Vector3 } from "three";
import type { Node } from "three/webgpu";
import { clamp, dot, Fn, max, uniform } from "three/tsl";

type V3 = Node<"vec3">;

/** The warm light that the brightest ball near the drone throws on the things around it. The hunt writes it. */
export const orbAt = uniform(new Vector3());
export const orbLight = uniform(new Vector3());

/** Light of that ball at a surface, for the shared materials to add to what they gather. */
export const orbLightAt = Fn(([position, normal]: [V3, V3]) => {
  const to = orbAt.sub(position).toVar();
  const d2 = dot(to, to).toVar();
  const facing = clamp(dot(normal, to).div(max(d2, 1e-6).sqrt()).add(0.15).div(1.15), 0, 1);
  return orbLight.mul(facing).div(d2.add(0.0035));
});
