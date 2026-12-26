import { Vector3 } from "three";
import type { Node } from "three/webgpu";
import { positionLocal, smoothstep, uniform } from "three/tsl";

/** What the drone wears and carries. The landing pad writes it, scene/drone-view.ts draws it. */
export const coat = {
  /** The shell's colour and the one before it, linear RGB, and how far the new one has spread, 0 to 1. */
  now: uniform(new Vector3(0.8, 0.8, 0.78)),
  before: uniform(new Vector3(0.8, 0.8, 0.78)),
  spread: uniform(1),
  /** Light from below that the ring of the pad throws on it. */
  under: uniform(0),
  /** The stronger boost: its strength, and the share of its time that is left. */
  charge: uniform(0),
  left: uniform(0),
  /** 1 while light runs along the edge, 0 for a visitor who asked for less motion. */
  runs: uniform(1),
};

/** Light the shell seems to give off, as a share of its colour, so that it still reads in the darkest corner. */
export const LIFT = 0.0625;
/** How wide the edge of a new coat is on its way over the shell, and how brightly it burns there. */
const SPREAD_EDGE = 0.16;
const SPREAD_BURNS = 1.6;

/** A new coat runs over the shell from the nose to the tail: where it is already, 0 to 1, and the light of its edge. */
export function spreading(): { done: Node<"float">; burn: Node<"float"> } {
  // The body's own space goes from -1 at the nose to 1 at the tail.
  const along = positionLocal.z.mul(0.5).add(0.5);
  const front = coat.spread.mul(1 + SPREAD_EDGE);
  const done = smoothstep(front.sub(SPREAD_EDGE), front, along).oneMinus();
  return { done, burn: done.mul(done.oneMinus()).mul(4 * SPREAD_BURNS) };
}

/** The shell takes this colour, linear RGB, at once or as a run from the nose to the tail. */
export function recolor(color: readonly [number, number, number], atOnce: boolean): void {
  coat.before.value.copy(coat.now.value);
  coat.now.value.fromArray(color);
  coat.spread.value = atOnce ? 1 : 0;
}
