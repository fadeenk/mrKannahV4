import { Vector3 } from "three";
import type { Node } from "three/webgpu";
import { positionLocal, smoothstep, uniform } from "three/tsl";

export const coat = {
  now: uniform(new Vector3(0.8, 0.8, 0.78)),
  before: uniform(new Vector3(0.8, 0.8, 0.78)),
  spread: uniform(1),
  under: uniform(0),
  charge: uniform(0),
  left: uniform(0),
  runs: uniform(1),
};

export const LIFT = 0.0625;
const SPREAD_EDGE = 0.16;
const SPREAD_BURNS = 1.6;

export function spreading(): { done: Node<"float">; burn: Node<"float"> } {
  const along = positionLocal.z.mul(0.5).add(0.5);
  const front = coat.spread.mul(1 + SPREAD_EDGE);
  const done = smoothstep(front.sub(SPREAD_EDGE), front, along).oneMinus();
  return { done, burn: done.mul(done.oneMinus()).mul(4 * SPREAD_BURNS) };
}

export function recolor(color: readonly [number, number, number], atOnce: boolean): void {
  coat.before.value.copy(coat.now.value);
  coat.now.value.fromArray(color);
  coat.spread.value = atOnce ? 1 : 0;
}
