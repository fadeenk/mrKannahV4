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

type PlaygroundDeckProps = {
  scene: Object3D;
  /** True while the Playground zone is active; other zones keep the baked pick behaviour. */
  interactive: boolean;
  /** The DJ app panel is open, so the deck stays lit. */
  open: boolean;
  onOpen: () => void;
};

/**
 * The DJ controller on the credenza: hover/click target opening the DJ app panel.
 * (Headphones moved to the desk beside the bonsai as decorative props only.)
 */
export default function PlaygroundDeck({
  scene,
  interactive,
  open,
  onOpen,
}: PlaygroundDeckProps): JSX.Element {
  const gl = useThree((s) => s.gl);
  const dj = useMemo(() => resolveHitBox(scene, "HIT_dj"), [scene]);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (interactive) return;
    setHovered(false);
    setCursor(gl.domElement, "");
  }, [interactive, gl]);

  useEffect(() => () => setCursor(gl.domElement, ""), [gl]);

  const strength = interactive ? Math.max(open ? 1 : 0, hovered ? 0.45 : 0) : 0;

  useEffect(() => {
    setHintTargetStrength("dj", strength);
  }, [strength]);

  useEffect(
    () => () => {
      setHintTargetStrength("dj", 0);
    },
    [],
  );

  return createPortal(
    <mesh
      position={dj.position}
      quaternion={dj.quaternion}
      scale={dj.scale}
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
        onOpen();
      }}
    >
      <boxGeometry args={dj.size} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>,
    scene,
  );
}
