import { useEffect, useRef, type JSX } from "react";
import { useFrame } from "@react-three/fiber";
import { Group, Matrix4, Mesh, Vector3, type Object3D } from "three";

type SavedNode = {
  node: Mesh;
  parent: Object3D;
  position: Vector3;
  quaternion: Mesh["quaternion"];
  scale: Vector3;
};

/** Slow turntable speed of the bonsai on its plinth, radians per second (~29 s per turn). */
const SPIN_RATE = 0.22;
const FALLBACK_PIVOT: readonly [number, number, number] = [0.36, 0.748, -2.36];

type BonsaiSpinProps = {
  scene: Object3D;
  reduced: boolean;
};

/**
 * Turns the baked bonsai around the plinth's vertical axis. The mesh keeps its baked lightmap;
 * the pivot comes from the GLB `pivot` extra (scene coordinates). Reduced motion leaves it still.
 */
export default function BonsaiSpin({ scene, reduced }: BonsaiSpinProps): JSX.Element | null {
  const root = useRef<Group | null>(null);

  useEffect(() => {
    const nodes: Mesh[] = [];
    scene.traverse((o) => {
      if (o instanceof Mesh && o.userData?.spin === "bonsai") nodes.push(o);
    });
    const first = nodes[0];
    if (!first?.parent) return;
    const parent = first.parent;
    const raw = first.userData?.pivot as unknown;
    const pivot =
      Array.isArray(raw) && raw.length === 3 && raw.every((v) => typeof v === "number")
        ? (raw as [number, number, number])
        : FALLBACK_PIVOT;

    scene.updateWorldMatrix(true, true);
    parent.updateWorldMatrix(true, false);
    const group = new Group();
    group.name = "BonsaiTurntable";
    // Pivot extras are in GLB scene-root coordinates; place the group in the parent's local frame.
    const worldPivot = new Vector3(...pivot).applyMatrix4(scene.matrixWorld);
    group.position.copy(parent.worldToLocal(worldPivot));
    parent.add(group);
    parent.updateWorldMatrix(true, false);
    group.updateMatrixWorld(true);
    const toGroup = new Matrix4().copy(group.matrixWorld).invert();

    const saved: SavedNode[] = [];
    for (const node of nodes) {
      const nodeParent = node.parent;
      if (!nodeParent) continue;
      const world = node.matrixWorld.clone();
      saved.push({
        node,
        parent: nodeParent,
        position: node.position.clone(),
        quaternion: node.quaternion.clone(),
        scale: node.scale.clone(),
      });
      nodeParent.remove(node);
      group.add(node);
      toGroup.multiplyMatrices(group.matrixWorld.clone().invert(), world);
      toGroup.decompose(node.position, node.quaternion, node.scale);
      node.updateMatrix();
    }
    group.updateMatrixWorld(true);
    root.current = group;

    return () => {
      for (const item of saved) {
        item.node.removeFromParent();
        item.parent.add(item.node);
        item.node.position.copy(item.position);
        item.node.quaternion.copy(item.quaternion);
        item.node.scale.copy(item.scale);
        item.node.updateMatrix();
      }
      group.removeFromParent();
      root.current = null;
    };
  }, [scene]);

  useFrame((_, delta) => {
    if (reduced || !root.current) return;
    root.current.rotation.y += Math.min(Math.max(delta, 0), 0.05) * SPIN_RATE;
  });

  return null;
}
