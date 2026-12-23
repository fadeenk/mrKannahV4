import React, { useEffect, useMemo, useState, type JSX } from "react";
import { createPortal, useThree, type ThreeEvent } from "@react-three/fiber";
import type { Object3D } from "three";
import { setHintTargetStrength } from "./hint-pulse";
import { setCursor } from "./primitives";
import {
  CLICK_SLOP_PX,
  MESH_RAYCAST,
  RAYCAST_NONE,
  resolveHitBox,
} from "./playground-shared";

type PlaygroundPiProps = {
  scene: Object3D;
  interactive: boolean;
  onOpenArduino: () => void;
};

/** The Raspberry Pi on its acrylic easel: hover lights it, and a click opens the Arduino and Raspberry Pi panel. */
export default function PlaygroundPi({
  scene,
  interactive,
  onOpenArduino,
}: PlaygroundPiProps): JSX.Element {
  const gl = useThree((s) => s.gl);
  const hit = useMemo(() => resolveHitBox(scene, "HIT_pi"), [scene]);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (interactive) return;
    setHovered(false);
    setCursor(gl.domElement, "");
  }, [interactive, gl]);

  useEffect(() => () => setCursor(gl.domElement, ""), [gl]);

  const strength = interactive && hovered ? 0.45 : 0;
  useEffect(() => {
    setHintTargetStrength("pi", strength);
  }, [strength]);
  useEffect(() => () => setHintTargetStrength("pi", 0), []);

  return createPortal(
    <mesh
      position={hit.position}
      quaternion={hit.quaternion}
      scale={hit.scale}
      raycast={interactive ? MESH_RAYCAST : RAYCAST_NONE}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        if (!interactive) return;
        e.stopPropagation();
        setHovered(true);
        // Here, not in an effect: an effect runs after the neighbour this pointer moves onto has set its own cursor.
        setCursor(gl.domElement, "pointer");
      }}
      onPointerOut={() => {
        if (!interactive) return;
        setHovered(false);
        setCursor(gl.domElement, "");
      }}
      onPointerMove={(e: ThreeEvent<PointerEvent>) => {
        if (interactive) e.stopPropagation();
      }}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => {
        if (interactive) e.stopPropagation();
      }}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (!interactive) return;
        e.stopPropagation();
        if (e.delta > CLICK_SLOP_PX) return;
        onOpenArduino();
      }}
    >
      <boxGeometry args={hit.size} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>,
    scene,
  );
}
