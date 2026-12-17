import React, { useMemo, useRef, type JSX } from "react";
import { Text } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { DoubleSide, TorusGeometry, ConeGeometry, type Group } from "three";
import { COLOR, FONT } from "./primitives";

type FlipHintProps = {
  /** Centre of the hint in the parent's frame; the hint faces +Z. */
  position?: [number, number, number];
  /** Arrow diameter in metres. */
  size?: number;
  /** Short label under the arrow, such as "Tap to turn over". Empty hides it. */
  label?: string;
  visible?: boolean;
  reduced?: boolean;
};

/** A turning-arrow badge that tells visitors a prop can be turned over. It ignores pointer hits. */
export default function FlipHint({
  position = [0, 0, 0],
  size = 0.012,
  label = "",
  visible = true,
  reduced = false,
}: FlipHintProps): JSX.Element | null {
  const arrow = useRef<Group>(null);
  const geo = useMemo(() => {
    const ring = new TorusGeometry(size / 2, size * 0.07, 6, 32, Math.PI * 1.5);
    const head = new ConeGeometry(size * 0.16, size * 0.28, 12);
    return { ring, head };
  }, [size]);

  useFrame((state) => {
    if (!arrow.current || reduced) return;
    arrow.current.rotation.z = -Math.sin(state.clock.elapsedTime * 1.6) * 0.5;
  });

  if (!visible) return null;
  return (
    <group position={position} raycast={() => null}>
      <group ref={arrow}>
        <mesh geometry={geo.ring} raycast={() => null}>
          <meshBasicMaterial color={COLOR.forest} side={DoubleSide} toneMapped={false} />
        </mesh>
        <mesh geometry={geo.head} position={[size / 2, 0, 0]} rotation={[0, 0, Math.PI]} raycast={() => null}>
          <meshBasicMaterial color={COLOR.forest} toneMapped={false} />
        </mesh>
      </group>
      {label ? (
        <Text
          font={FONT.semibold}
          fontSize={size * 0.42}
          color={COLOR.forestInk}
          anchorX="center"
          anchorY="top"
          position={[0, -size * 0.75, 0]}
          raycast={() => null}
        >
          {label}
        </Text>
      ) : null}
    </group>
  );
}
