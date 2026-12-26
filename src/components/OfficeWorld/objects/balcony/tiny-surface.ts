import { MeshStandardNodeMaterial, type Node } from "three/webgpu";
import { clamp, dot, float, Fn, max, mix, normalWorld, positionWorld, smoothstep, vec3 } from "three/tsl";
import { outdoorLight } from "../../outside/balcony-light";
import { TINY_LAMP } from "../../outside/balcony-layout";
import { skyLight } from "../../outside/sky";
import { weatherOf } from "../../outside/weather";
import type { Levels } from "../../render/levels";
import { DiffuseLightNode, ReflectedLightNode } from "../../render/light-nodes";
import { doorLight, LAMPLIGHT, roomLight } from "./tiny-door-light.ts";
import { DOOR, LAMP, ROOM } from "./tiny-door-plan.ts";

type F = Node<"float">;
type V3 = Node<"vec3">;

/** A thing on the balcony stands in the shade of the wall and the frame, which the light out there does not know. */
const IN_THE_FRAME = 0.72;

/** The lamp beside the door is a hand's breadth from the robot: its whole mirror image would hide the eyes. */
const GLINT_MOST = 4;

/** The bright spot of a small lamp in a surface that is `rough`. */
const glint = (direction: V3, from: readonly [number, number, number], rough: F): F => {
  const to = vec3(...from).sub(positionWorld).toVar();
  const d2 = dot(to, to).toVar();
  const width = max(rough.mul(rough), 0.02);
  const power = float(1).div(width.mul(width)).min(500).toVar();
  const close = clamp(dot(direction, to.div(max(d2, 1e-6).sqrt())), 1e-4, 1);
  return close.pow(power).mul(power.add(1)).div(d2.add(4e-4)).mul(1 / (8 * Math.PI * Math.PI));
};

/**
 * Surfaces of the little room behind the tiny door. "room" is for what stays inside; "door" for what comes out over
 * the sill as well, so it goes from the light of the room to that of the balcony.
 */
export class TinySurface extends MeshStandardNodeMaterial {
  private readonly diffuse: DiffuseLightNode;
  private readonly mirror: ReflectedLightNode;

  constructor(
    levels: Levels,
    private readonly goes: "room" | "door",
  ) {
    super();
    const [at, n] = [positionWorld as unknown as V3, normalWorld as unknown as V3];
    const out = smoothstep(DOOR.hingeZ - 0.012, DOOR.hingeZ + 0.012, at.z);
    const sky = skyLight(levels, vec3(0, 0.2, 0.98));
    const inside = roomLight(at, n, ROOM, sky);
    const { tinyLamp } = weatherOf(levels);
    this.diffuse = new DiffuseLightNode(
      (goes === "room" ? inside : mix(inside, outdoorLight(levels, at, n).mul(IN_THE_FRAME), out)).mul(Math.PI),
    );
    this.mirror = new ReflectedLightNode((direction, rough) =>
      Fn(() => {
        const warm = vec3(...LAMPLIGHT);
        const lamp = warm.mul(doorLight.power).mul(glint(direction, LAMP, rough)).toVar();
        const walls = warm.mul(doorLight.power).mul(direction.y.mul(0.7).add(1.5)).toVar();
        // Whatever looks out at the door mirrors the sky there.
        const door = smoothstep(0.55, 0.9, direction.z).mul(doorLight.open).mul(0.6);
        const room = lamp.add(mix(walls, sky, door)).toVar();
        if (goes === "room") return room;
        const own = warm.mul(tinyLamp.mul(0.02).mul(levels.night).mul(glint(direction, TINY_LAMP, rough)).min(GLINT_MOST));
        const back = smoothstep(0.1, -0.5, direction.z);
        const open = mix(skyLight(levels, direction).mul(0.75), walls.mul(0.5), back.mul(doorLight.open)).add(own);
        return mix(room, open.add(lamp), out);
      })(),
    );
  }

  customProgramCacheKey(): string {
    return `${super.customProgramCacheKey()}|tiny-${this.goes}`;
  }

  setupLightMap(): never {
    return this.diffuse as never;
  }

  setupEnvironment(): never {
    return this.mirror as never;
  }
}
