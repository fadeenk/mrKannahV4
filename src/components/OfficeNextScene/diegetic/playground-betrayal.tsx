import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, type JSX } from "react";
import { createPortal, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Quaternion, Vector3, type Object3D } from "three";
import { setHintTargetStrength } from "./hint-pulse";
import { dieTargetQuaternion, readDieFaces, ROLL_SECONDS } from "./playground-die";
import { setCursor } from "./primitives";
import {
  CLICK_SLOP_PX,
  DIE_HIT_BOX,
  MESH_RAYCAST,
  RAYCAST_NONE,
  resolveHitBox,
  type HauntRoll,
} from "./playground-shared";

const HOP = 0.07;

type DieAnim = {
  start: number;
  duration: number;
  from: Quaternion;
  to: Quaternion;
  axisA: Vector3;
  axisB: Vector3;
  turnsA: number;
  turnsB: number;
};

const spinA = new Quaternion();
const spinB = new Quaternion();
const baseQ = new Quaternion();

type PlaygroundBetrayalProps = {
  scene: Object3D;
  interactive: boolean;
  reduced: boolean;
  roll: HauntRoll | null;
  onOpenGames: () => void;
};

/** The Betrayal box and its haunt die: click either to open the board games panel and roll a haunt. */
export default function PlaygroundBetrayal({
  scene,
  interactive,
  reduced,
  roll,
  onOpenGames,
}: PlaygroundBetrayalProps): JSX.Element {
  const gl = useThree((s) => s.gl);
  const boxHit = useMemo(() => resolveHitBox(scene, "HIT_betrayal"), [scene]);
  const die = useMemo(() => scene.getObjectByName("DYN_die") ?? null, [scene]);
  const faces = useMemo(() => (die ? readDieFaces(die) : []), [die]);

  const restPos = useRef(new Vector3(...DIE_HIT_BOX.center));
  const dieHitCenter = useMemo<readonly [number, number, number]>(() => {
    if (!die) return DIE_HIT_BOX.center;
    scene.updateWorldMatrix(true, true);
    const local = die.getWorldPosition(new Vector3()).applyMatrix4(scene.matrixWorld.clone().invert());
    return [local.x, local.y + 0.024, local.z];
  }, [scene, die]);
  const origin = useRef({ pos: new Vector3(), quat: new Quaternion() });
  const anim = useRef<DieAnim | null>(null);
  const clockRef = useRef(0);
  const [hovered, setHovered] = useState<"box" | "die" | null>(null);

  useLayoutEffect(() => {
    if (!die) return;
    origin.current.pos.copy(die.position);
    origin.current.quat.copy(die.quaternion);
    restPos.current.copy(die.position);
    return () => {
      die.position.copy(origin.current.pos);
      die.quaternion.copy(origin.current.quat);
      anim.current = null;
    };
  }, [die]);

  const rollNonce = roll?.nonce ?? null;
  const rollValue = roll?.value ?? 0;

  useEffect(() => {
    if (!die || rollNonce === null || rollValue < 1 || faces.length === 0) return;
    const target = dieTargetQuaternion(faces, rollValue, Math.random() * Math.PI * 2);
    if (reduced) {
      anim.current = null;
      die.position.copy(restPos.current);
      die.quaternion.copy(target);
      return;
    }
    const theta = Math.random() * Math.PI * 2;
    anim.current = {
      start: clockRef.current,
      duration: ROLL_SECONDS,
      from: die.quaternion.clone(),
      to: target,
      axisA: new Vector3(Math.cos(theta), 0.22, Math.sin(theta)).normalize(),
      axisB: new Vector3(-Math.sin(theta), -0.18, Math.cos(theta)).normalize(),
      turnsA: Math.random() < 0.45 ? 1 : 2,
      turnsB: Math.random() < 0.45 ? 1 : 2,
    };
  }, [die, faces, rollNonce, rollValue, reduced]);

  useEffect(() => {
    if (interactive) return;
    setHovered(null);
    setCursor(gl.domElement, "");
  }, [interactive, gl]);

  useEffect(() => () => setCursor(gl.domElement, ""), [gl]);

  const boxStrength = interactive && hovered === "box" ? 0.45 : 0;
  const dieStrength = interactive && hovered === "die" ? 0.45 : 0;
  useEffect(() => {
    setHintTargetStrength("betrayal", boxStrength);
  }, [boxStrength]);
  useEffect(() => {
    setHintTargetStrength("die", dieStrength);
  }, [dieStrength]);
  useEffect(
    () => () => {
      setHintTargetStrength("betrayal", 0);
      setHintTargetStrength("die", 0);
    },
    [],
  );

  useFrame((state) => {
    clockRef.current = state.clock.elapsedTime;
    const a = anim.current;
    if (!die || !a) return;
    const t = Math.min(1, Math.max(0, (clockRef.current - a.start) / a.duration));
    if (t >= 1) {
      anim.current = null;
      die.quaternion.copy(a.to);
      die.position.copy(restPos.current);
      return;
    }
    const ease = 1 - Math.pow(1 - t, 2.3);
    spinA.setFromAxisAngle(a.axisA, Math.PI * 2 * a.turnsA * ease);
    spinB.setFromAxisAngle(a.axisB, Math.PI * 2 * a.turnsB * ease);
    baseQ.copy(a.from).slerp(a.to, ease);
    die.quaternion.copy(spinA).multiply(spinB).multiply(baseQ);
    const hop =
      t < 0.72
        ? HOP * Math.sin((Math.PI * t) / 0.72)
        : HOP * 0.16 * Math.sin((Math.PI * (t - 0.72)) / 0.28);
    die.position.set(restPos.current.x, restPos.current.y + hop, restPos.current.z);
  });

  return createPortal(
    <>
      <mesh
        position={boxHit.position}
        quaternion={boxHit.quaternion}
        scale={boxHit.scale}
        raycast={interactive ? MESH_RAYCAST : RAYCAST_NONE}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          if (!interactive) return;
          e.stopPropagation();
          setHovered("box");
          setCursor(gl.domElement, "pointer");
        }}
        onPointerOut={() => {
          if (hovered !== "box") return;
          setHovered(null);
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
        <boxGeometry args={boxHit.size} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
      <mesh
        position={dieHitCenter}
        raycast={interactive ? MESH_RAYCAST : RAYCAST_NONE}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          if (!interactive) return;
          e.stopPropagation();
          setHovered("die");
          setCursor(gl.domElement, "pointer");
        }}
        onPointerOut={() => {
          if (hovered !== "die") return;
          setHovered(null);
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
        <boxGeometry args={DIE_HIT_BOX.size} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </>,
    scene,
  );
}
