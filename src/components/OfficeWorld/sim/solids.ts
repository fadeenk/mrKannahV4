import type { Vector3 } from "three";
import type { Solid } from "./collider.ts";

export type Crown = { x: number; y: number; z: number; r: number };

export class Solids {
  readonly forDrone: Solid[] = [];
  readonly forBall: Solid[] = [];
  readonly crowns: Crown[] = [];

  add(collider: Solid, stops: "all" | "drone" | "ball" = "all"): () => void {
    const lists = [...(stops === "ball" ? [] : [this.forDrone]), ...(stops === "drone" ? [] : [this.forBall])];
    for (const list of lists) list.push(collider);
    return () => {
      for (const list of lists) if (list.includes(collider)) list.splice(list.indexOf(collider), 1);
    };
  }

  cast(origin: Vector3, direction: Vector3, far: number): number {
    let open = far;
    for (const collider of this.forDrone) open = Math.min(open, collider.cast(origin, direction, open));
    return open;
  }

  room(point: Vector3, far: number, all = false): number {
    let free = far;
    for (const collider of this.forDrone) free = collider.room(point, free, all);
    return free;
  }
}
