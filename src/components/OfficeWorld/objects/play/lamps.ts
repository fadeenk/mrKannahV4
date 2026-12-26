import {
  AdditiveBlending,
  BufferGeometry,
  CustomBlending,
  Float32BufferAttribute,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  Vector3,
} from "three";
import { MeshBasicNodeMaterial, type Node } from "three/webgpu";
import { attribute, vec3 } from "three/tsl";

/** A small flat patch of light that lies on something: its middle, its two half sides, and what it stands for. */
export type Lamp = { at: Vector3; across: Vector3; along: Vector3; means: readonly [number, number, number, number] };

/** Something about each pixel of a patch; `at` runs from -1 to 1 over it. */
type Patch<T extends "float" | "vec3"> = (at: Node<"vec2">, means: Node<"vec4">) => Node<T>;

/**
 * One mesh of many patches, added over the picture. `cover` is the share of what lies behind that a patch hides, 0 to
 * 1: added light alone has no colour left on a bright board by day.
 */
export function lampMesh(name: string, lamps: readonly Lamp[], light: Patch<"vec3">, cover?: Patch<"float">): Mesh {
  const position: number[] = [];
  const place: number[] = [];
  const means: number[] = [];
  const index: number[] = [];
  const p = new Vector3();
  lamps.forEach((lamp, i) => {
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      p.copy(lamp.at).addScaledVector(lamp.across, u).addScaledVector(lamp.along, v);
      position.push(p.x, p.y, p.z);
      place.push(u, v);
      means.push(...lamp.means);
    }
    index.push(...[0, 1, 2, 0, 2, 3].map((k) => i * 4 + k));
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(position, 3));
  g.setAttribute("place", new Float32BufferAttribute(place, 2));
  g.setAttribute("means", new Float32BufferAttribute(means, 4));
  g.setIndex(index);
  const m = new MeshBasicNodeMaterial();
  m.name = name;
  m.transparent = true;
  m.depthWrite = false;
  const patch = [attribute<"vec2">("place", "vec2"), attribute<"vec4">("means", "vec4")] as const;
  m.colorNode = vec3(light(...patch));
  m.blending = AdditiveBlending;
  if (cover) {
    m.opacityNode = cover(...patch);
    m.blending = CustomBlending;
    m.blendSrc = OneFactor;
    m.blendDst = OneMinusSrcAlphaFactor;
  }
  const mesh = new Mesh(g, m);
  mesh.name = name;
  mesh.renderOrder = 4;
  return mesh;
}

/** A patch that lies flat, seen from above; `x` and `z` are half sides. */
export function flat(at: Vector3, x: number, z: number, means: Lamp["means"]): Lamp {
  return { at, across: new Vector3(x, 0, 0), along: new Vector3(0, 0, -z), means };
}
