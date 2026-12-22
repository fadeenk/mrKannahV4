import React, { useEffect, useMemo, useRef, type JSX } from "react";
import { RoundedBox, useTexture } from "@react-three/drei";
import { createPortal, useFrame } from "@react-three/fiber";
import {
  MathUtils,
  Matrix4,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  type Group,
  type MeshStandardMaterial,
  type PerspectiveCamera,
  type Texture,
} from "three";
import { FACE_GAP, paperGlow } from "./primitives";
import { FRAME_PROFILE, type FrameAnchor, type ShowcaseFrame } from "./showcase-frames";
import { spring, stepSpring } from "./spring";

type FrameCopyProps = {
  frame: ShowcaseFrame;
  anchor: FrameAnchor;
  open: boolean;
  reduced: boolean;
  nightMix: number;
  /** Called once the close glide has landed back in the frame. */
  onReturned: () => void;
};

/** Below this width the detail panel is a bottom sheet, so the picture sits higher. */
const SIDE_PANEL_MIN_WIDTH = 900;
/** Keep in step with .panel in showcase-panel.module.css. */
const PANEL_WIDTH = 360;
const CARD_MARGIN = 24;

/** A copy of the framed art that glides from the wall frame to the camera and back. */
export default function FrameCopy({
  frame,
  anchor,
  open,
  reduced,
  nightMix,
  onReturned,
}: FrameCopyProps): JSX.Element {
  const texture = useTexture(frame.texture) as Texture;
  useEffect(() => {
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    texture.needsUpdate = true;
  }, [texture]);

  const group = useRef<Group>(null);
  const paper = useRef<MeshStandardMaterial>(null);
  const lift = useRef(spring(0));
  const finished = useRef(false);
  useEffect(() => {
    if (open) finished.current = false;
  }, [open]);

  const width = anchor.size.x;
  const height = anchor.size.y;
  const border = Math.min(FRAME_PROFILE, width * 0.1, height * 0.1);
  const innerWidth = Math.max(0.01, width - border * 2);
  const innerHeight = Math.max(0.01, height - border * 2);
  const depth = Math.max(0.01, Math.min(anchor.size.z, 0.03));

  const tmp = useMemo(
    () => ({
      inv: new Matrix4(),
      camPos: new Vector3(),
      parentQ: new Quaternion(),
      parentQInv: new Quaternion(),
      parentScale: new Vector3(),
      parentPos: new Vector3(),
      camQ: new Quaternion(),
      right: new Vector3(),
      up: new Vector3(),
      back: new Vector3(),
      focus: new Vector3(),
    }),
    [],
  );

  useFrame((state, delta) => {
    const g = group.current;
    if (!g) return;
    const value = stepSpring(lift.current, open ? 1 : 0, delta, 120, 20, reduced);
    if (!open && value === 0) {
      if (!finished.current) {
        finished.current = true;
        onReturned();
      }
      return;
    }

    const p = Math.min(1, Math.max(0, value));
    const cam = state.camera as PerspectiveCamera;
    anchor.parent.updateWorldMatrix(true, false);
    tmp.inv.copy(anchor.parent.matrixWorld).invert();
    cam.getWorldPosition(tmp.camPos).applyMatrix4(tmp.inv);
    anchor.parent.matrixWorld.decompose(tmp.parentPos, tmp.parentQ, tmp.parentScale);
    cam.getWorldQuaternion(tmp.camQ);
    tmp.camQ.premultiply(tmp.parentQInv.copy(tmp.parentQ).invert());

    tmp.right.set(1, 0, 0).applyQuaternion(tmp.camQ);
    tmp.up.set(0, 1, 0).applyQuaternion(tmp.camQ);
    tmp.back.set(0, 0, 1).applyQuaternion(tmp.camQ);

    const W = state.size.width;
    const H = Math.max(1, state.size.height);
    const wide = W >= SIDE_PANEL_MIN_WIDTH;
    const aspect = W / H;
    const tanV = Math.tan(MathUtils.degToRad(cam.fov) / 2);
    const fillH = wide ? 0.74 : 0.5;
    let fillW = 0.86;
    let offsetX = 0;
    if (wide) {
      // Leave the right side clear for the detail panel.
      const rightMargin = Math.min(48, Math.max(16, 0.032 * W));
      const available = Math.max(220, W - PANEL_WIDTH - rightMargin - 2 * CARD_MARGIN);
      fillW = Math.min(0.54, (available / W) * 0.96);
      offsetX = (CARD_MARGIN + available / 2 - W / 2) / W;
    }
    const dist = Math.max(height / (2 * tanV * fillH), width / (2 * tanV * aspect * fillW));
    const viewH = 2 * dist * tanV;
    const viewW = viewH * aspect;

    tmp.focus.copy(tmp.camPos).addScaledVector(tmp.back, -dist);
    if (wide) tmp.focus.addScaledVector(tmp.right, offsetX * viewW);
    else tmp.focus.addScaledVector(tmp.up, 0.11 * viewH);

    g.position.copy(anchor.position).lerp(tmp.focus, p);
    g.quaternion.copy(anchor.quaternion).slerp(tmp.camQ, p);
    if (paper.current) {
      paper.current.emissiveIntensity = paperGlow(nightMix) + 0.25 * p * p;
    }
  });

  return createPortal(
    <group ref={group} position={anchor.position} quaternion={anchor.quaternion}>
      <RoundedBox
        args={[width, height, depth]}
        radius={Math.min(0.008, depth * 0.4)}
        smoothness={2}
        raycast={() => null}
      >
        <meshStandardMaterial color="#151517" metalness={0.05} roughness={0.42} />
      </RoundedBox>
      <mesh position={[0, 0, depth / 2 + FACE_GAP]} raycast={() => null}>
        <planeGeometry args={[innerWidth, innerHeight]} />
        <meshStandardMaterial
          ref={paper}
          map={texture}
          emissive="#ffffff"
          emissiveMap={texture}
          emissiveIntensity={paperGlow(nightMix)}
          roughness={0.72}
        />
      </mesh>
    </group>,
    anchor.parent,
  );
}
