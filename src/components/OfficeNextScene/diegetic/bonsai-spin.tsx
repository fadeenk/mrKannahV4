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
/** Subtle calm vertical levitation bob around the baked 4.2 cm air gap above the plinth. */
const BOB_AMPLITUDE = 0.008;
const BOB_SPEED = 1.35;
const FALLBACK_PIVOT: readonly [number, number, number] = [0.36, 0.79, -2.34];

type BonsaiSpinProps = {
  scene: Object3D;
  reduced: boolean;
};

/**
 * Turns and gently levitates the baked bonsai above its plinth. The mesh keeps its baked lightmap;
 * the pivot comes from the GLB `pivot` extra (scene coordinates). Reduced motion keeps it levitating
 * at its baked air gap but leaves it completely still (no spin, no bob).
 */
export default function BonsaiSpin({ scene, reduced }: BonsaiSpinProps): JSX.Element | null {
  const root = useRef<Group | null>(null);
  const baseY = useRef(0);
  const phase = useRef(0);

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
    baseY.current = group.position.y;
    phase.current = 0;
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

  useEffect(() => {
    if (reduced && root.current) {
      root.current.position.y = baseY.current;
    }
  }, [reduced]);

  useFrame((_, delta) => {
    if (reduced || !root.current) return;
    const dt = Math.min(Math.max(delta, 0), 0.05);
    phase.current += dt * BOB_SPEED;
    root.current.rotation.y += dt * SPIN_RATE;
    root.current.position.y = baseY.current + Math.sin(phase.current) * BOB_AMPLITUDE;
  });

  return null;
}
