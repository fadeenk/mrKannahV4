import type { Object3D } from "three";
import type { Vec3 } from "@site/src/data/office-scene";

export type Body = {
  own?: RegExp;
  shared?: RegExp;
  box?: { at: Vec3; half: Vec3 };
  gain?: number;
};

export type Lit = { body: Body; strength: number };

type Part = "own" | "shared" | null;

function named(object: Object3D, pattern: RegExp | undefined): boolean {
  for (let o: Object3D | null = pattern ? object : null; o; o = o.parent) if (pattern?.test(o.name)) return true;
  return false;
}

const known = new WeakMap<Body, WeakMap<Object3D, Part>>();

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

export function shareOf(lit: readonly Lit[], object: Object3D, out: { x: number; y: number }): void {
  out.x = out.y = 0;
  for (const { body, strength } of lit) {
    const part = partOf(body, object);
    const share = strength * (body.gain ?? 1);
    if (part === "own") out.x = Math.max(out.x, share);
    else if (part === "shared") out.y = Math.max(out.y, share);
  }
}
