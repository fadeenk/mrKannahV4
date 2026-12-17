import React, { useEffect, useMemo, useState, type JSX } from "react";
import { createPortal, useThree, type ThreeEvent } from "@react-three/fiber";
import type { Object3D } from "three";
import GlowBox from "./playground-glow-box";
import { setCursor } from "./primitives";
import { CLICK_SLOP_PX, DJ_GLOW_BOX, resolveHitBox } from "./playground-shared";

type PlaygroundDeckProps = {
  scene: Object3D;
  /** True while the Playground zone is active; other zones keep the baked pick behaviour. */
  interactive: boolean;
  /** The DJ app panel is open, so the deck stays lit. */
  open: boolean;
  reduced: boolean;
  onOpen: () => void;
};

/** The DJ controller: hover/click target, with a mint glow while its app panel is open. */
export default function PlaygroundDeck({
  scene,
  interactive,
  open,
  reduced,
  onOpen,
}: PlaygroundDeckProps): JSX.Element {
  const gl = useThree((s) => s.gl);
  const hit = useMemo(() => resolveHitBox(scene, "HIT_dj"), [scene]);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (interactive) return;
    setHovered(false);
    setCursor(gl.domElement, "");
  }, [interactive, gl]);

  const strength = interactive ? Math.max(open ? 1 : 0, hovered ? 0.45 : 0) : 0;

  return createPortal(
    <>
      <mesh
        position={hit.position}
        quaternion={hit.quaternion}
        scale={hit.scale}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          if (!interactive) return;
          e.stopPropagation();
          setHovered(true);
          setCursor(gl.domElement, "pointer");
        }}
        onPointerOut={() => {
          if (!hovered) return;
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
        <boxGeometry args={hit.size} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
      <GlowBox
        center={DJ_GLOW_BOX.center}
        size={DJ_GLOW_BOX.size}
        strength={strength}
        reduced={reduced}
        pulse={interactive && open}
      />
    </>,
    scene,
  );
}
