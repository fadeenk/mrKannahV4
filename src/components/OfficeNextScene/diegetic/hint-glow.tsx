import React, { useEffect, useMemo, useRef, type JSX } from "react";
import { createPortal, useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  Box3,
  BoxGeometry,
  EdgesGeometry,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  LineBasicMaterial,
  Quaternion,
  Vector3,
  type Group,
  type Object3D,
} from "three";
import { hintPulseActive, hintPulseLevel, liveHintTarget } from "./hint-pulse";
import { RAYCAST_NONE } from "./playground-shared";

type HintTarget = {
  key: string;
  nodes: readonly string[];
  /** Bake hit empty whose box (its pose and size extra) is the target, when present. */
  hit?: string;
  pad: number;
};

/**
 * The clickable movers: they keep their own materials and never take a zone highlight, so during
 * the pulse each gets a mint additive box around its world bounds. The clock uses HIT_clock so its
 * hands and body share one steady outline; the rest measure their DYN_* nodes, or the live rig
 * registered for the node (registerHintTarget) when one replaces it, so a held card or a swung
 * badge is outlined where it is.
 */
const TARGETS: readonly HintTarget[] = [
  {
    key: "clock",
    hit: "HIT_clock",
    nodes: ["DYN_clock_hour", "DYN_clock_minute", "DYN_clock_second", "S_showcase_ClockFace"],
    pad: 0.006,
  },
  { key: "calendar", nodes: ["DYN_calendar_page"], pad: 0.006 },
  { key: "screen", nodes: ["DYN_screen"], pad: 0.006 },
  { key: "lanyard", nodes: ["DYN_lanyard"], pad: 0.006 },
  { key: "badge", nodes: ["DYN_badge"], pad: 0.006 },
  { key: "ball", nodes: ["DYN_ball"], pad: 0.012 },
  { key: "dragonball", nodes: ["DYN_dragonball"], pad: 0.01 },
  { key: "die", nodes: ["DYN_die"], pad: 0.006 },
  { key: "binder-agi", nodes: ["DYN_binder_agi"], pad: 0.008 },
  { key: "binder-portico", nodes: ["DYN_binder_portico"], pad: 0.008 },
  { key: "engcard-assessment", nodes: ["DYN_engcard_assessment"], pad: 0.006 },
  { key: "engcard-fixed", nodes: ["DYN_engcard_fixed"], pad: 0.006 },
  { key: "engcard-embedded", nodes: ["DYN_engcard_embedded"], pad: 0.006 },
  { key: "pincard-luke", nodes: ["DYN_pincard_luke"], pad: 0.006 },
  { key: "pincard-anthony", nodes: ["DYN_pincard_anthony"], pad: 0.006 },
  { key: "pincard-cathy", nodes: ["DYN_pincard_cathy"], pad: 0.006 },
];

type BoxPose = {
  position: Vector3;
  quaternion: Quaternion;
  scale: Vector3;
};

type Scratch = {
  inverse: Matrix4;
  localMatrix: Matrix4;
  part: Box3;
  box: Box3;
  center: Vector3;
  size: Vector3;
  position: Vector3;
  quaternion: Quaternion;
  scale: Vector3;
  hitSize: Vector3;
  zeroQuaternion: Quaternion;
  frame: Matrix4;
  frameInverse: Matrix4;
};

const HIT_CLOCK_SIZE: readonly [number, number, number] = [0.4, 0.4, 0.0589];

/** Bounds of meshes in the frame whose inverse world matrix is `toFrame`. */
function addMeshBounds(o: Object3D, toFrame: Matrix4, scratch: Scratch): void {
  if (!(o instanceof Mesh)) return;
  if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
  const bb = o.geometry.boundingBox;
  if (!bb) return;
  scratch.localMatrix.multiplyMatrices(toFrame, o.matrixWorld);
  scratch.part.copy(bb).applyMatrix4(scratch.localMatrix);
  scratch.box.union(scratch.part);
}

/** World bounds of the named baked nodes in the scene root's frame; a hidden node still counts. */
function boundsInScene(scene: Object3D, names: readonly string[], scratch: Scratch): Box3 {
  scratch.box.makeEmpty();
  for (const name of names) {
    scene.getObjectByName(name)?.traverse((o) => addMeshBounds(o, scratch.inverse, scratch));
  }
  return scratch.box;
}

/**
 * A live rig that replaces a baked mover (registerHintTarget): its visible meshes, boxed in the
 * rig's own frame so the outline turns with a held card or a swinging badge.
 */
function measureLive(live: Object3D, pad: number, scratch: Scratch, pose: BoxPose): boolean {
  const { frame, frameInverse, box, center, size, position, quaternion, scale } = scratch;
  live.updateWorldMatrix(true, true);
  frameInverse.copy(live.matrixWorld).invert();
  box.makeEmpty();
  live.traverseVisible((o) => addMeshBounds(o, frameInverse, scratch));
  if (box.isEmpty()) return false;
  frame.multiplyMatrices(scratch.inverse, live.matrixWorld);
  frame.decompose(position, quaternion, scale);
  box.getCenter(center).applyMatrix4(frame);
  box.getSize(size);
  pose.position.copy(center);
  pose.quaternion.copy(quaternion);
  pose.scale.set(size.x * scale.x + pad * 2, size.y * scale.y + pad * 2, size.z * scale.z + pad * 2);
  return true;
}

function measureTarget(
  scene: Object3D,
  target: HintTarget,
  scratch: Scratch,
  pose: BoxPose,
): boolean {
  const { center, size, position, quaternion, scale, hitSize, zeroQuaternion } = scratch;
  if (target.hit) {
    const empty = scene.getObjectByName(target.hit);
    if (empty) {
      scratch.localMatrix.multiplyMatrices(scratch.inverse, empty.matrixWorld);
      scratch.localMatrix.decompose(position, quaternion, scale);
      const raw = empty.userData?.size as unknown;
      const base =
        Array.isArray(raw) && raw.length === 3 && raw.every((v) => typeof v === "number" && v > 0)
          ? (raw as [number, number, number])
          : HIT_CLOCK_SIZE;
      hitSize.set(base[0] + target.pad * 2, base[1] + target.pad * 2, base[2] + target.pad * 2);
      pose.position.copy(position);
      pose.quaternion.copy(quaternion);
      pose.scale.set(
        scale.x * hitSize.x,
        scale.y * hitSize.y,
        scale.z * hitSize.z,
      );
      return true;
    }
  }
  const live = target.nodes.length === 1 ? liveHintTarget(target.nodes[0]) : undefined;
  if (live) return measureLive(live, target.pad, scratch, pose);
  const box = boundsInScene(scene, target.nodes, scratch);
  if (box.isEmpty()) return false;
  box.getCenter(center);
  box.getSize(size);
  pose.position.copy(center);
  pose.quaternion.copy(zeroQuaternion);
  pose.scale.set(
    size.x + target.pad * 2,
    size.y + target.pad * 2,
    size.z + target.pad * 2,
  );
  return true;
}

type HintGlowProps = {
  scene: Object3D;
  reduced: boolean;
};

/** Mint boxes around every clickable mover while the "show what is interactive" pulse runs. */
export default function HintGlow({ scene, reduced }: HintGlowProps): JSX.Element {
  const slots = useRef<Array<Group | null>>([]);
  const root = useRef<Group>(null);

  const geometry = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const edges = useMemo(() => new EdgesGeometry(geometry), [geometry]);
  const fillMaterial = useMemo(
    () =>
      new MeshBasicMaterial({
        color: "#25c2a0",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: AdditiveBlending,
        toneMapped: false,
      }),
    [],
  );
  const lineMaterial = useMemo(
    () =>
      new LineBasicMaterial({
        color: "#7af5d6",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      }),
    [],
  );
  useEffect(
    () => () => {
      edges.dispose();
      geometry.dispose();
      fillMaterial.dispose();
      lineMaterial.dispose();
    },
    [edges, geometry, fillMaterial, lineMaterial],
  );

  const scratch = useMemo<Scratch>(
    () => ({
      inverse: new Matrix4(),
      localMatrix: new Matrix4(),
      part: new Box3(),
      box: new Box3(),
      center: new Vector3(),
      size: new Vector3(),
      position: new Vector3(),
      quaternion: new Quaternion(),
      scale: new Vector3(),
      hitSize: new Vector3(),
      zeroQuaternion: new Quaternion(),
      frame: new Matrix4(),
      frameInverse: new Matrix4(),
    }),
    [],
  );
  const pose = useMemo<BoxPose>(
    () => ({ position: new Vector3(), quaternion: new Quaternion(), scale: new Vector3() }),
    [],
  );

  useFrame(() => {
    const now = performance.now();
    const group = root.current;
    if (!group) return;
    if (!hintPulseActive(now)) {
      if (group.visible) {
        group.visible = false;
        fillMaterial.opacity = 0;
        lineMaterial.opacity = 0;
      }
      return;
    }
    const level = hintPulseLevel(now, reduced);
    if (level <= 0.002) {
      group.visible = false;
      fillMaterial.opacity = 0;
      lineMaterial.opacity = 0;
      return;
    }
    scene.updateMatrixWorld(true);
    scratch.inverse.copy(scene.matrixWorld).invert();
    for (let i = 0; i < TARGETS.length; i++) {
      const slot = slots.current[i];
      if (!slot) continue;
      const ok = measureTarget(scene, TARGETS[i], scratch, pose);
      slot.visible = ok;
      if (!ok) continue;
      slot.position.copy(pose.position);
      slot.quaternion.copy(pose.quaternion);
      slot.scale.copy(pose.scale);
    }
    group.visible = true;
    fillMaterial.opacity = level * 0.1;
    lineMaterial.opacity = Math.min(1, level * 0.92);
  });

  return createPortal(
    <group ref={root} name="HintGlow" visible={false}>
      {TARGETS.map((target, i) => (
        <group
          key={target.key}
          name={`HintGlow_${target.key}`}
          visible={false}
          ref={(el) => {
            slots.current[i] = el;
          }}
        >
          <mesh geometry={geometry} material={fillMaterial} raycast={RAYCAST_NONE} />
          <lineSegments geometry={edges} material={lineMaterial} raycast={RAYCAST_NONE} />
        </group>
      ))}
    </group>,
    scene,
  );
}
