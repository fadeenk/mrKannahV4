import type { Object3D } from "three";
import type { Vec3 } from "@site/src/data/office-scene";

/** Which meshes a thing is made of, by their names or the names of the nodes over them. */
export type Body = {
  /** These are the thing and nothing else. By the name of each mesh itself, because code moves some to another node. */
  own?: RegExp;
  /** These hold other things as well: the part of them in `box` is the thing. */
  shared?: RegExp;
  /** For `shared`, metres: around all of the thing, with nothing else of these meshes in it. Default: the box one points at. */
  box?: { at: Vec3; half: Vec3 };
  /** More than 1 for a thing that stands in a veil of lamp light, which weakens the hint. */
  gain?: number;
};

/** A thing that shows the hint, and how strongly, 0 to 1. */
export type Lit = { body: Body; strength: number };

type Part = "own" | "shared" | null;

function named(object: Object3D, pattern: RegExp | undefined): boolean {
  for (let o: Object3D | null = pattern ? object : null; o; o = o.parent) if (pattern?.test(o.name)) return true;
  return false;
}

const known = new WeakMap<Body, WeakMap<Object3D, Part>>();

/** What a mesh is to a thing. It is asked for every mesh in every picture, so each answer is kept. */
export function partOf(body: Body, object: Object3D): Part {
  let parts = known.get(body);
  if (!parts) known.set(body, (parts = new WeakMap()));
  let part = parts.get(object);
  if (part === undefined) {
    part = named(object, body.own) ? "own" : named(object, body.shared) ? "shared" : null;
    parts.set(object, part);
  }
  return part;
}

/** How much of the hint is on all of a mesh (x), and on the part of it in the box (y). */
export function shareOf(lit: readonly Lit[], object: Object3D, out: { x: number; y: number }): void {
  out.x = out.y = 0;
  for (const { body, strength } of lit) {
    const part = partOf(body, object);
    const share = strength * (body.gain ?? 1);
    if (part === "own") out.x = Math.max(out.x, share);
    else if (part === "shared") out.y = Math.max(out.y, share);
  }
}
