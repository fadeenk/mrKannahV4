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
  type HitName,
} from "./playground-shared";

type BoardGameTarget = {
  /** Hint target key in the GLB's `hl` extra. */
  key: string;
  hit: HitName;
};

const TARGETS: readonly BoardGameTarget[] = [
  { key: "tsuro", hit: "HIT_tsuro" },
  { key: "exit_cabin", hit: "HIT_exit_cabin" },
  { key: "exit_pharaoh", hit: "HIT_exit_pharaoh" },
  { key: "exit_advent", hit: "HIT_exit_advent" },
];

type PlaygroundBoardGamesProps = {
  scene: Object3D;
  interactive: boolean;
  onOpenGames: () => void;
};

/** The Tsuro box and the three EXIT boxes: each lights on hover, and any click opens the board games panel and rolls. */
export default function PlaygroundBoardGames({
  scene,
  interactive,
  onOpenGames,
}: PlaygroundBoardGamesProps): JSX.Element {
  const gl = useThree((s) => s.gl);
  const boxes = useMemo(
    () => TARGETS.map((target) => ({ ...target, hit: resolveHitBox(scene, target.hit) })),
    [scene],
  );
  const [hovered, setHovered] = useState<string | null>(null);

  useEffect(() => {
    if (interactive) return;
    setHovered(null);
    setCursor(gl.domElement, "");
  }, [interactive, gl]);

  useEffect(() => () => setCursor(gl.domElement, ""), [gl]);

  useEffect(() => {
    for (const target of TARGETS) {
      setHintTargetStrength(target.key, interactive && hovered === target.key ? 0.45 : 0);
    }
  }, [interactive, hovered]);

  useEffect(
    () => () => {
      for (const target of TARGETS) setHintTargetStrength(target.key, 0);
    },
    [],
  );

  return createPortal(
    <>
      {boxes.map(({ key, hit }) => (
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
            // Here, not in an effect: an effect runs after the neighbour this pointer moves onto has set its own cursor.
            setCursor(gl.domElement, "pointer");
          }}
          onPointerOut={() => {
            if (!interactive) return;
            setHovered((prev) => (prev === key ? null : prev));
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
            onOpenGames();
          }}
        >
          <boxGeometry args={hit.size} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      ))}
    </>,
    scene,
  );
}
