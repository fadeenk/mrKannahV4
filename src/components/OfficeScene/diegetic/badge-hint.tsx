import React, { useEffect, useMemo, useRef, type JSX } from "react";
import { useFrame } from "@react-three/fiber";
import { CanvasTexture, Color, SRGBColorSpace, type Group, type MeshBasicMaterial } from "three";
import { faHand } from "@fortawesome/free-solid-svg-icons";
import { COLOR } from "./primitives";

type DragHintProps = {
  /** Centre of the hint in the parent's frame; the hint faces +Z. */
  position: readonly [number, number, number];
  /** Disc diameter in metres. */
  size: number;
  /** True while the hint may show: in Contact, not held, and before the first real drag. */
  active: boolean;
  reduced: boolean;
  nightMix: number;
};

const HINT_PX = 256;
/** One flash cycle is three gentle tugs, then a quiet gap before the next cycle. */
const PULSE = 0.72;
const CYCLE = PULSE * 3;
const IDLE = 4.5;

/** Paper disc with a forest ring and a grab hand, drawn once and kept unlit so it reads in both modes. */
function hintCanvas(): HTMLCanvasElement {
  const el = document.createElement("canvas");
  el.width = HINT_PX;
  el.height = HINT_PX;
  const ctx = el.getContext("2d");
  if (!ctx) return el;
  const c = HINT_PX / 2;
  ctx.beginPath();
  ctx.arc(c, c, 112, 0, Math.PI * 2);
  ctx.fillStyle = COLOR.paper;
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = COLOR.forest;
  ctx.stroke();
  const [w, h, , , path] = faHand.icon;
  const scale = 132 / Math.max(w, h);
  ctx.save();
  ctx.translate(c - (w * scale) / 2, c - (h * scale) / 2);
  ctx.scale(scale, scale);
  ctx.fillStyle = COLOR.forest;
  for (const d of Array.isArray(path) ? path : [path]) ctx.fill(new Path2D(d));
  ctx.restore();
  return el;
}

/** A small hand that flashes beside the badge to show it can be dragged. It ignores pointer hits. */
export default function DragHint({ position, size, active, reduced, nightMix }: DragHintProps): JSX.Element {
  const group = useRef<Group>(null);
  const material = useRef<MeshBasicMaterial>(null);
  const started = useRef<number | null>(null);
  const wasActive = useRef(false);
  const map = useMemo(() => {
    const texture = new CanvasTexture(hintCanvas());
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    return texture;
  }, []);
  useEffect(() => () => map.dispose(), [map]);
  const tint = useMemo(
    () => new Color(1, 1, 1).lerp(new Color(0.82, 0.85, 0.88), nightMix),
    [nightMix],
  );

  useFrame((state) => {
    const g = group.current;
    const m = material.current;
    if (!g || !m) return;
    if (!active) {
      wasActive.current = false;
      started.current = null;
      g.visible = false;
      return;
    }
    if (!wasActive.current) {
      wasActive.current = true;
      started.current = state.clock.elapsedTime;
    }
    g.visible = true;
    if (reduced) {
      m.opacity = 1;
      g.position.set(position[0], position[1], position[2]);
      g.scale.setScalar(1);
      g.rotation.z = 0;
      return;
    }
    const start = started.current ?? state.clock.elapsedTime;
    const phase = (state.clock.elapsedTime - start) % (CYCLE + IDLE);
    if (phase >= CYCLE) {
      g.visible = false;
      return;
    }
    const frac = (phase % PULSE) / PULSE;
    const pulse = Math.sin(Math.PI * frac);
    m.opacity = 0.92 * Math.pow(pulse, 0.7);
    g.scale.setScalar(0.9 + 0.14 * pulse);
    // Nudge the hand toward the card on each pulse.
    g.position.set(position[0] - 0.0045 * pulse, position[1], position[2]);
    g.rotation.z = -0.16 * pulse;
  });

  return (
    <group ref={group} position={[position[0], position[1], position[2]]} visible={false} raycast={() => null}>
      <mesh raycast={() => null}>
        <planeGeometry args={[size, size]} />
        <meshBasicMaterial
          ref={material}
          map={map}
          color={tint}
          transparent
          opacity={0}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
