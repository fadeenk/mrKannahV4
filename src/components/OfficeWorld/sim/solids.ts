import type { Vector3 } from "three";
import type { Solid } from "./collider.ts";

/** A ball of leaves. The drone passes through it; the autopilot flies around it where it can. */
export type Crown = { x: number; y: number; z: number; r: number };

/** What the drone, the ball and the camera cannot pass through. Parts of the world add to it as they arrive. */
export class Solids {
  /** Stops the drone and the camera. */
  readonly forDrone: Solid[] = [];
  /** Stops the ball. */
  readonly forBall: Solid[] = [];
  readonly crowns: Crown[] = [];

  /** Returns the function that takes it out again. */
  add(collider: Solid, stops: "all" | "drone" | "ball" = "all"): () => void {
    const lists = [...(stops === "ball" ? [] : [this.forDrone]), ...(stops === "drone" ? [] : [this.forBall])];
    for (const list of lists) list.push(collider);
    return () => {
      for (const list of lists) if (list.includes(collider)) list.splice(list.indexOf(collider), 1);
    };
  }

  /** Distance to the first surface along a unit direction, or `far` when nothing is closer. */
  cast(origin: Vector3, direction: Vector3, far: number): number {
    let open = far;
    for (const collider of this.forDrone) open = Math.min(open, collider.cast(origin, direction, open));
    return open;
  }

  /** Metres of free air around a point, up to `far`. A pole takes none of it, unless `all` counts. */
  room(point: Vector3, far: number, all = false): number {
    let free = far;
    for (const collider of this.forDrone) free = collider.room(point, free, all);
    return free;
  }
}
