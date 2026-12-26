import type { Node } from "three/webgpu";
import { dot, Fn, max, smoothstep } from "three/tsl";
import { LAMP_INNER, LAMP_OUTER, type Levels } from "../render/levels";

type V3 = Node<"vec3">;

/** Metres that the drone's lamp reaches (headlight.ts). */
const REACH = 6;

/**
 * Light of the drone's lamp at a place that looks along `n`, to add to what the place gathers. The houses of the city
 * have a material of their own, which the lights of the room do not touch. This is the same spot light, without shadows.
 */
export const droneLampAt = ({ lampPosition, lampDirection, lampColor, lampPower }: Levels, at: V3, n: V3): V3 =>
  Fn(() => {
    const to = lampPosition.sub(at).toVar();
    const d2 = max(dot(to, to), 0.0025).toVar();
    const ray = to.div(d2.sqrt()).toVar();
    const cone = smoothstep(Math.cos(LAMP_OUTER), Math.cos(LAMP_INNER), dot(ray, lampDirection).negate());
    const end = d2.div(REACH * REACH).pow2().oneMinus().clamp(0, 1).pow2();
    return lampColor.mul(lampPower).mul(cone).mul(dot(n, ray).max(0)).mul(end).div(d2);
  })();
