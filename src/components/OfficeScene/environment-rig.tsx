import React, { useRef, useState, type JSX, type RefObject } from "react";
import { Environment, Lightformer } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { AdditiveBlending, Color, DoubleSide, type Mesh, type MeshBasicMaterial } from "three";
import { MINT_HEX } from "@site/src/data/office-scene";
import { mixed, type NightMix } from "./night-mix";

type EnvironmentRigProps = { nightMix: RefObject<NightMix> };

type Former = {
  color: string;
  intensity: number;
  position: [number, number, number];
  scale: [number, number];
  form?: "rect" | "circle";
};

/*
 * Light for the movers, one Lightformer set per mode (no preset, no CDN). The baked shell gets its
 * light from the lightmaps, so the sets stand in for the room around a mover: the lit walls,
 * ceiling and floor as large panels, plus the window and, at night, the LED bar and monitor glow.
 * Directions are from the room centre in three.js space: the window is +Z, the desk wall -X.
 * Each set is weighted by the night mix; the cube map is linear in these weights, so this is an
 * exact cross-fade of the day and night environments. It re-renders only while the mix moves.
 */
const DAY: Former[] = [
  { color: "#fff1dc", intensity: 4, position: [0.4, 1.2, 4], scale: [3, 2.4] },
  { color: "#f4efe6", intensity: 1.6, position: [-5, 0, 0], scale: [10, 8] },
  { color: "#f4efe6", intensity: 1.4, position: [0, 0, -5], scale: [10, 8] },
  { color: "#eef1f6", intensity: 1.5, position: [0, 5, 0], scale: [10, 10] },
  { color: "#f6f5f0", intensity: 0.9, position: [5, 0, 0], scale: [10, 8] },
  { color: "#d9c3a5", intensity: 0.8, position: [0, -5, 0], scale: [10, 10] },
];

const NIGHT: Former[] = [
  { color: "#8fa6d6", intensity: 0.45, position: [0.4, 1.2, 4], scale: [3, 2.4] },
  { color: MINT_HEX, intensity: 4.5, position: [-3, 0, 2], scale: [0.8, 4] },
  { color: MINT_HEX, intensity: 1.4, position: [-4, 0.3, -0.5], scale: [1.6, 1] },
  { color: "#ffd5a6", intensity: 1.15, position: [-2, 3.6, -0.2], scale: [6, 3.5] },
  { color: "#ffc98e", intensity: 0.85, position: [1.2, -0.3, 3.2], scale: [3, 2] },
  { color: "#a9d3c6", intensity: 0.35, position: [-5, 0, 0], scale: [10, 8] },
  { color: "#b2c4c4", intensity: 0.3, position: [0, 0, -5], scale: [10, 8] },
  { color: "#9aa6b8", intensity: 0.3, position: [0, 5, 0], scale: [10, 10] },
  { color: "#6b6258", intensity: 0.25, position: [0, -5, 0], scale: [10, 10] },
];

const FORMERS = [...DAY.map((f) => ({ ...f, night: false })), ...NIGHT.map((f) => ({ ...f, night: true }))];
const BASE = FORMERS.map((f) => new Color(f.color).multiplyScalar(f.intensity));

export default function EnvironmentRig({ nightMix }: EnvironmentRigProps): JSX.Element {
  const scene = useThree((s) => s.scene);
  const meshes = useRef<(Mesh | null)[]>([]);
  const applied = useRef(-1);
  const [live, setLive] = useState(false);
  const initial = nightMix.current.value;

  useFrame(() => {
    const m = nightMix.current;
    const moving = m.value !== m.target;
    if (moving !== live) setLive(moving);
    scene.environmentIntensity = mixed("env", m.value);
    if (applied.current === m.value) return;
    applied.current = m.value;
    meshes.current.forEach((mesh, i) => {
      if (!mesh) return;
      const w = FORMERS[i].night ? m.value : 1 - m.value;
      (mesh.material as MeshBasicMaterial).color.copy(BASE[i]).multiplyScalar(w);
    });
  }, -1);

  return (
    <Environment resolution={128} frames={live ? Infinity : 1}>
      {FORMERS.map((f, i) => (
        <Lightformer
          key={i}
          ref={(el: Mesh | null) => {
            meshes.current[i] = el;
          }}
          form={f.form ?? "rect"}
          position={f.position}
          scale={f.scale}
        >
          {/* Additive and depth-less: the day and night panels share positions, so they must sum, not occlude. */}
          <meshBasicMaterial
            color={BASE[i].clone().multiplyScalar(f.night ? initial : 1 - initial)}
            side={DoubleSide}
            transparent
            blending={AdditiveBlending}
            depthWrite={false}
            toneMapped={false}
          />
        </Lightformer>
      ))}
    </Environment>
  );
}
