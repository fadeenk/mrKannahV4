import React, { useEffect, useMemo, useRef, type JSX } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  BoxGeometry,
  EdgesGeometry,
  type Group,
  type LineBasicMaterial,
  type MeshBasicMaterial,
} from "three";
import { RAYCAST_NONE, type Vec3 } from "./playground-shared";
import { spring, stepSpring } from "./spring";

type GlowBoxProps = {
  center: Vec3;
  size: Vec3;
  /** 0..1: a hover is about 0.45, a lit prop is 1. */
  strength: number;
  reduced: boolean;
  /** Gentle breathing while a prop stays lit. */
  pulse?: boolean;
};

/** Additive mint shell and edge outline around a prop, drawn in the GLB root frame. */
export default function GlowBox({
  center,
  size,
  strength,
  reduced,
  pulse = false,
}: GlowBoxProps): JSX.Element {
  const [w, h, d] = size;
  const geometry = useMemo(() => new BoxGeometry(w, h, d), [w, h, d]);
  const edges = useMemo(() => new EdgesGeometry(geometry), [geometry]);
  useEffect(
    () => () => {
      edges.dispose();
      geometry.dispose();
    },
    [edges, geometry],
  );

  const group = useRef<Group>(null);
  const fill = useRef<MeshBasicMaterial>(null);
  const line = useRef<LineBasicMaterial>(null);
  const level = useRef(spring(0));

  useFrame((state, delta) => {
    const v = stepSpring(level.current, strength, delta, 150, 20, reduced);
    const breath = pulse && !reduced ? 0.87 + 0.13 * Math.sin(state.clock.elapsedTime * 3.2) : 1;
    if (fill.current) fill.current.opacity = v * 0.17 * breath;
    if (line.current) line.current.opacity = Math.min(1, v * 0.98 * breath);
    if (group.current) group.current.visible = v > 0.004;
  });

  return (
    <group ref={group} position={[center[0], center[1], center[2]]} visible={false}>
      <mesh geometry={geometry} raycast={RAYCAST_NONE}>
        <meshBasicMaterial
          ref={fill}
          color="#25c2a0"
          transparent
          opacity={0}
          depthWrite={false}
          blending={AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
      <lineSegments geometry={edges} raycast={RAYCAST_NONE}>
        <lineBasicMaterial
          ref={line}
          color="#7af5d6"
          transparent
          opacity={0}
          depthWrite={false}
          toneMapped={false}
        />
      </lineSegments>
    </group>
  );
}
