import { Vector3, Vector4 } from "three";
import type { Node } from "three/webgpu";
import { clamp, dot, float, Fn, max, uniformArray, vec3 } from "three/tsl";

type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/** Lights along the body: the head, the chest and two farther back. */
const COUNT = 4;

/** Middle of each light, and its strength. The dragon writes them; all zero means no dragon. */
export const dragonLights = Array.from({ length: COUNT }, () => new Vector4());
export const dragonColors = [
  new Vector3(0.45, 0.78, 1),
  new Vector3(0.5, 0.5, 0.85),
  new Vector3(0.42, 0.34, 1),
  new Vector3(0.75, 0.25, 0.8),
];

const lights = uniformArray<"vec4">(dragonLights, "vec4");
const colors = uniformArray<"vec3">(dragonColors, "vec3");

/** Light of the dragon at a surface of the city or the balcony, to add to what the surface gathers. */
export const dragonLightAt = Fn(([position, normal]: [V3, V3]) => {
  const sum = vec3(0).toVar();
  for (let i = 0; i < COUNT; i++) {
    const light = lights.element(i) as unknown as V4;
    const to = light.xyz.sub(position).toVar();
    const d2 = dot(to, to).toVar();
    const facing = clamp(dot(normal, to).div(max(d2, 1e-4).sqrt()).add(0.2).div(1.2), 0, 1);
    sum.addAssign((colors.element(i) as unknown as V3).mul(light.w).mul(facing).div(d2.add(float(60))));
  }
  return sum;
});
