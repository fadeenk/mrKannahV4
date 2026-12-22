import React, { useEffect, useMemo, useRef, type JSX } from "react";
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
  /** Paper disc behind the arrow and a paper panel behind the label, so the hint reads over the room. */
  backing?: boolean;
};

const HINT_PAPER = "#fbfaf7";

/** A turning-arrow badge that tells visitors a prop can be turned over. It ignores pointer hits. */
export default function FlipHint({
  position = [0, 0, 0],
  size = 0.012,
  label = "",
  visible = true,
  reduced = false,
  backing = false,
}: FlipHintProps): JSX.Element | null {
  const arrow = useRef<Group>(null);
  const geo = useMemo(() => {
    const ring = new TorusGeometry(size / 2, size * 0.07, 6, 32, Math.PI * 1.5);
    const head = new ConeGeometry(size * 0.16, size * 0.28, 12);
    return { ring, head };
  }, [size]);
  useEffect(() => () => {
    geo.ring.dispose();
    geo.head.dispose();
  }, [geo]);

  useFrame((state) => {
    if (!arrow.current || reduced) return;
    arrow.current.rotation.z = -Math.sin(state.clock.elapsedTime * 1.6) * 0.5;
  });

  if (!visible) return null;
  const labelSize = size * 0.42;
  const discR = size * 0.68;
  const textW = label.length * labelSize * 0.56;
  // With a backing the label sits beside the arrow in one paper pill; without it the label sits below.
  const pillW = backing && label ? 2 * discR + size * 0.16 + textW + size * 0.55 : 2 * discR;
  const arrowX = backing ? -pillW / 2 + discR : 0;
  const labelX = backing ? -pillW / 2 + 2 * discR + size * 0.16 : 0;
  return (
    <group position={position} raycast={() => null}>
      {backing ? (
        <>
          <mesh position={[arrowX, 0, -0.0002]} raycast={() => null}>
            <circleGeometry args={[discR, 32]} />
            <meshBasicMaterial color={HINT_PAPER} toneMapped={false} />
          </mesh>
          {label ? (
            <>
              <mesh position={[pillW / 2 - discR, 0, -0.0002]} raycast={() => null}>
                <circleGeometry args={[discR, 32]} />
                <meshBasicMaterial color={HINT_PAPER} toneMapped={false} />
              </mesh>
              <mesh position={[0, 0, -0.0002]} raycast={() => null}>
                <planeGeometry args={[pillW - 2 * discR, 2 * discR]} />
                <meshBasicMaterial color={HINT_PAPER} toneMapped={false} />
              </mesh>
            </>
          ) : null}
        </>
      ) : null}
      <group ref={arrow} position={[arrowX, 0, 0.0001]}>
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
          fontSize={labelSize}
          color={COLOR.forestInk}
          anchorX={backing ? "left" : "center"}
          anchorY={backing ? "middle" : "top"}
          position={backing ? [labelX, 0, 0.0003] : [0, -size * 0.75, 0.0003]}
          raycast={() => null}
        >
          {label}
        </Text>
      ) : null}
    </group>
  );
}
