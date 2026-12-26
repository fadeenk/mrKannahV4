import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  SRGBColorSpace,
  Texture,
  Vector3,
  type MeshStandardMaterial,
  type Object3D,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { MeshBasicNodeMaterial } from "three/webgpu";
import { mix, texture, vec3 } from "three/tsl";
import { isGlassSource, isMetalSource } from "@site/src/components/OfficeScene/baked-material";
import type { Levels } from "../render/levels";
import type { EmitterKind, Surfaces } from "../render/surfaces";
import { SHADOW_LAYER } from "./headlight";
import { Collider } from "../sim/collider.ts";
import { rainGlass } from "../outside";

/** Films and small parts that sit on or in something solid: testing them too would only cost time. */
const NO_COLLISION = /DisplayGlass|CapsLock|LEDDiffuser|Backlight|_Keys|RedLight|GreenLight/;
const WINDOW_PANE = /WindowPaneGlass/;

type Hands = { hour: Object3D; minute: Object3D; second: Object3D };

export type RoomModel = {
  root: Object3D;
  ball: Object3D;
  hands: Hands | null;
  collider: Collider;
  /** Light of a full lightmap texel, by kind. */
  limits: { day: number; night: number; glow: number };
};

function inherited<T>(o: Object3D, key: string, root: Object3D): T | undefined {
  for (let n: Object3D | null = o; n && n !== root.parent; n = n.parent) {
    if (n.userData[key] !== undefined) return n.userData[key] as T;
  }
  return undefined;
}

/** The DYN_ node that a mesh belongs to, if it can move. */
function moverOf(o: Object3D, root: Object3D): Object3D | null {
  for (let n: Object3D | null = o; n && n !== root; n = n.parent) if (n.name.startsWith("DYN_")) return n;
  return null;
}

/** Keeps the pictures of a model sharp where the visitor sees them from the side, such as the spines on the shelf. */
export function sharpenPrints(root: Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const { map } = o.material as MeshStandardMaterial;
    if (map) map.anisotropy = 16;
  });
}

function named(root: Object3D, name: string): Object3D {
  const o = root.getObjectByName(name);
  if (!o) throw new Error(`world.glb has no ${name}`);
  return o;
}

/** Vertex positions and triangles of a mesh in world space, whatever way the file stored them. */
function worldTriangles(mesh: Mesh): BufferGeometry {
  const source = mesh.geometry.getAttribute("position");
  const out = new Float32Array(source.count * 3);
  const p = new Vector3();
  for (let i = 0; i < source.count; i++) {
    p.fromBufferAttribute(source, i).applyMatrix4(mesh.matrixWorld).toArray(out, i * 3);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(out, 3));
  const index = mesh.geometry.index;
  g.setIndex(index ? Array.from(index.array) : Array.from({ length: source.count }, (_, i) => i));
  return g;
}

/** Everything that stands still casts the lamp's shadow as one mesh, which saves a draw call for each piece. */
function shadowOf(pieces: BufferGeometry[]): Mesh {
  const mesh = new Mesh(mergeGeometries(pieces), new MeshBasicNodeMaterial({ side: DoubleSide }));
  mesh.name = "Shadow";
  mesh.layers.set(SHADOW_LAYER);
  mesh.castShadow = true;
  return mesh;
}

/**
 * Puts the world's materials on a loaded model and gathers what the visitor can bump into. A mesh without a
 * light map takes its light from the probe grid.
 */
export function dressPart(root: Object3D, surfaces: Surfaces, levels: Levels, loose?: Object3D): Collider {
  root.updateMatrixWorld(true);
  const solid: BufferGeometry[] = [];
  const casting: BufferGeometry[] = [];
  const pane = rainGlass(levels);
  const inLoose = new Set<Object3D>();
  loose?.traverse((o) => inLoose.add(o));

  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const source = o.material as MeshStandardMaterial;
    const atlas = inherited<string>(o, "lm", root);
    const emitter = inherited<EmitterKind>(o, "emitter", root) ?? null;
    const glass = isGlassSource(source);

    const mover = moverOf(o, root);
    const casts = !source.transparent && !emitter;
    const still = !mover && inherited(o, "spin", root) === undefined;
    const blocks =
      !inLoose.has(o) &&
      !NO_COLLISION.test(source.name) &&
      !NO_COLLISION.test(o.name) &&
      !o.name.startsWith("DYN_clock");
    const triangles = blocks || (casts && still) ? worldTriangles(o) : null;
    if (triangles && blocks) solid.push(triangles);
    if (triangles && casts && still) casting.push(triangles);

    if (o.name.startsWith("DYN_screen") || inherited<boolean>(o, "screen", root)) return;
    if (WINDOW_PANE.test(source.name) || WINDOW_PANE.test(o.name)) {
      o.material = pane;
      o.renderOrder = 6;
      return;
    }
    if (glass && !emitter) o.material = surfaces.forGlass(source);
    else if (atlas && mover) o.material = surfaces.forResting(source, atlas, mover);
    else if (emitter || (atlas && !isMetalSource(source)))
      o.material = surfaces.forStatic(source, atlas ?? null, emitter);
    else o.material = surfaces.forLive(source);
    o.castShadow = casts && !still;
    o.receiveShadow = !source.transparent;
  });

  // In world space already, so it goes under a root that stands at the origin.
  if (casting.length > 0) root.add(shadowOf(casting));
  const merged = mergeGeometries(solid);
  return new Collider(merged, 0.52);
}

export function dressRoom(root: Object3D, surfaces: Surfaces, levels: Levels): RoomModel {
  const ball = named(root, "DYN_ball");
  const collider = dressPart(root, surfaces, levels, ball);
  const limit = (key: string): number => {
    const value: unknown = root.userData[key];
    if (typeof value !== "number") throw new Error(`world.glb has no ${key}`);
    return value;
  };
  const hour = root.getObjectByName("DYN_clock_hour");
  const minute = root.getObjectByName("DYN_clock_minute");
  const second = root.getObjectByName("DYN_clock_second");
  return {
    root,
    ball,
    hands: hour && minute && second ? { hour, minute, second } : null,
    collider,
    limits: { day: limit("dayMax"), night: limit("nightMax"), glow: limit("glowMax") },
  };
}

/** The desk display shows the same page as the one in /office, as a light of its own. */
export function lightScreen(root: Object3D, surfaces: Surfaces, levels: Levels, day: Texture, night: Texture): void {
  const screen = named(root, "DYN_screen");
  for (const t of [day, night]) {
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    // The file's UVs count from the top, like every glTF.
    t.flipY = false;
    t.needsUpdate = true;
  }
  const m = surfaces.live();
  m.name = "DisplayScreen";
  m.color.setRGB(0.01, 0.01, 0.01);
  m.roughness = 0.35;
  m.emissiveNode = vec3(mix(texture(day).rgb.mul(1.25), texture(night).rgb.mul(1.05), levels.night));
  screen.traverse((o) => {
    if (o instanceof Mesh) o.material = m;
  });
}

/** Sets the wall clock to the visitor's own time. */
export function setClock(hands: Hands, now: Date): void {
  const s = now.getSeconds() + now.getMilliseconds() / 1000;
  const m = now.getMinutes() + s / 60;
  const h = (now.getHours() % 12) + m / 60;
  hands.second.rotation.z = (-s / 60) * Math.PI * 2;
  hands.minute.rotation.z = (-m / 60) * Math.PI * 2;
  hands.hour.rotation.z = (-h / 12) * Math.PI * 2;
}
