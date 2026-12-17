import React, { useEffect, useMemo, useState, type JSX } from "react";
import { createPortal, useThree, type ThreeEvent } from "@react-three/fiber";
import type { Object3D } from "three";
import GlowBox from "./playground-glow-box";
import { setCursor } from "./primitives";
import {
  CLICK_SLOP_PX,
  DJ_GLOW_BOX,
  HEADPHONES_GLOW_BOX,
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
  reduced: boolean;
  onOpen: () => void;
};

type DeckTarget = "dj" | "headphones";

/**
 * The DJ controller and the headphones on their stand: one hover/click target, with the mint glow
 * lighting both while either is hovered or the DJ app panel is open.
 */
export default function PlaygroundDeck({
  scene,
  interactive,
  open,
  reduced,
  onOpen,
}: PlaygroundDeckProps): JSX.Element {
  const gl = useThree((s) => s.gl);
  const dj = useMemo(() => resolveHitBox(scene, "HIT_dj"), [scene]);
  const headphones = useMemo(() => resolveHitBox(scene, "HIT_headphones"), [scene]);
  const [hovered, setHovered] = useState<DeckTarget | null>(null);
  const targets = useMemo(
    () =>
      [
        { key: "dj" as const, hit: dj },
        { key: "headphones" as const, hit: headphones },
      ],
    [dj, headphones],
  );

  useEffect(() => {
    if (interactive) return;
    setHovered(null);
    setCursor(gl.domElement, "");
  }, [interactive, gl]);

  useEffect(() => {
    if (!interactive) return;
    setCursor(gl.domElement, hovered ? "pointer" : "");
  }, [interactive, hovered, gl]);

  useEffect(() => () => setCursor(gl.domElement, ""), [gl]);

  const strength = interactive ? Math.max(open ? 1 : 0, hovered ? 0.45 : 0) : 0;

  return createPortal(
    <>
      {targets.map(({ key, hit }) => (
        <mesh
          key={key}
          position={hit.position}
          quaternion={hit.quaternion}
          scale={hit.scale}
          raycast={interactive ? MESH_RAYCAST : RAYCAST_NONE}
          onPointerOver={(e: ThreeEvent<PointerEvent>) => {
            if (!interactive) return;
            e.stopPropagation();
            setHovered(key);
          }}
          onPointerOut={() => {
            if (!interactive) return;
            setHovered((prev) => (prev === key ? null : prev));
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
      ))}
      <GlowBox
        center={DJ_GLOW_BOX.center}
        size={DJ_GLOW_BOX.size}
        strength={strength}
        reduced={reduced}
        pulse={interactive && open}
      />
      <GlowBox
        center={HEADPHONES_GLOW_BOX.center}
        size={HEADPHONES_GLOW_BOX.size}
        strength={strength}
        reduced={reduced}
        pulse={interactive && open}
      />
    </>,
    scene,
  );
}
