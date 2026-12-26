import { Group, Mesh, Quaternion, Vector3, type BufferGeometry, type Material, type Object3D } from "three";
import type { Frame } from "../../scene/feature";

/** An object of the shelf or the wall that has a life in the world. */
export type Thing = {
  use?: () => void;
  act?: (action: string) => void;
  close?: () => void;
  update: (frame: Frame) => void;
  dispose: () => void;
};

export function need(room: Object3D, name: string): Object3D {
  const node = room.getObjectByName(name);
  if (!node) throw new Error(`world.glb has no ${name}`);
  return node;
}

/** The meshes of world.glb whose names start with a prefix, in the order of the file. */
export function meshesNamed(room: Object3D, prefix: string): Mesh[] {
  const found: Mesh[] = [];
  room.traverse((o) => {
    if (o instanceof Mesh && (o.name.startsWith(prefix) || o.parent?.name.startsWith(prefix))) found.push(o);
  });
  if (found.length === 0) throw new Error(`world.glb has no ${prefix}`);
  return found;
}

export type Marked = { centre: Vector3; turn: Quaternion; size: Vector3 };

/** A HIT_* empty: its place in the room, and its size along its own axes. */
export function marked(room: Object3D, name: string): Marked {
  const node = need(room, name);
  const size: unknown = node.userData.size;
  if (!Array.isArray(size) || size.length !== 3) throw new Error(`${name} has no size`);
  node.updateWorldMatrix(true, false);
  return {
    centre: node.getWorldPosition(new Vector3()),
    turn: node.getWorldQuaternion(new Quaternion()),
    size: new Vector3(...(size as [number, number, number])),
  };
}

/** Hangs nodes on a new group at a point of the room, so that they turn about it. They stay where they are. */
export function hinge(room: Object3D, at: Vector3, turn: Quaternion, nodes: readonly Object3D[]): Group {
  const group = new Group();
  group.position.copy(at);
  group.quaternion.copy(turn);
  room.add(group);
  group.updateMatrixWorld(true);
  for (const node of nodes) group.attach(node);
  return group;
}

/** Moves a node to a place given in the room's axes. */
export function putInRoom(node: Object3D, position: Vector3, rotation: Quaternion): void {
  const { parent } = node;
  node.position.copy(position);
  node.quaternion.copy(rotation);
  if (!parent) return;
  parent.worldToLocal(node.position);
  node.quaternion.premultiply(parent.getWorldQuaternion(parentTurn).invert());
}

const parentTurn = new Quaternion();

export function free(mesh: Mesh): void {
  mesh.removeFromParent();
  (mesh.geometry as BufferGeometry).dispose();
  (mesh.material as Material).dispose();
}
