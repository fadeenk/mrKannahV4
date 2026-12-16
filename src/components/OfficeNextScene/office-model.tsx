import React, { useEffect, useMemo, useRef, type JSX, type RefObject } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import {
  Color,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  type Group,
  type Material,
  type Object3D,
} from "three";
import type { OfficeZoneId } from "@site/src/data/office";
import {
  ROOM_CENTER,
  ZONE_NODE_PREFIX,
  type OfficeNextMode,
} from "@site/src/data/office-next";
import type { PointerOffset } from "./use-window-pointer";

type PickZone = Exclude<OfficeZoneId, "overview">;

type OfficeModelProps = {
  modelUrl: string;
  dracoPath: string;
  zone: OfficeZoneId;
  hovered: PickZone | null;
  mode: OfficeNextMode;
  reducedMotion: boolean;
  pointer: RefObject<PointerOffset>;
  transitioning: RefObject<boolean>;
  onHover: (zone: PickZone | null) => void;
  onPick: (zone: PickZone) => void;
  onReady: () => void;
};

type HighlightState = { mat: MeshStandardMaterial; emissive: Color; intensity: number };

const MINT = new Color("#25c2a0");
const PARALLAX_YAW = 0.045;
const PARALLAX_PITCH = 0.018;

/** Damped approach that lands exactly on the goal, so the scene comes fully to rest. */
function settle(value: number, goal: number, lambda: number, delta: number): number {
  const next = MathUtils.damp(value, goal, lambda, delta);
  return Math.abs(next - goal) < 1e-4 ? goal : next;
}

function zoneOf(obj: Object3D | null): PickZone | null {
  for (let o = obj; o; o = o.parent) {
    if (o.name.startsWith(ZONE_NODE_PREFIX)) {
      return o.name.slice(ZONE_NODE_PREFIX.length) as PickZone;
    }
  }
  return null;
}

/** Gives each zone its own material copies, so a highlight never bleeds into another zone. */
function prepareZones(scene: Group): Map<PickZone, HighlightState[]> {
  const zones = new Map<PickZone, HighlightState[]>();
  for (const child of scene.children) {
    const id = zoneOf(child);
    if (!id) continue;
    const clones = new Map<Material, MeshStandardMaterial>();
    child.traverse((o) => {
      if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardMaterial)) return;
      const src = o.material;
      let copy = clones.get(src);
      if (!copy) {
        copy = src.clone();
        clones.set(src, copy);
      }
      o.material = copy;
    });
    zones.set(
      id,
      [...clones.values()].map((mat) => ({
        mat,
        emissive: mat.emissive.clone(),
        intensity: mat.emissiveIntensity,
      })),
    );
  }
  return zones;
}

function materialsNamed(scene: Group, name: string): MeshStandardMaterial[] {
  const found = new Set<MeshStandardMaterial>();
  scene.traverse((o) => {
    if (o instanceof Mesh && o.material instanceof MeshStandardMaterial && o.material.name === name) {
      found.add(o.material);
    }
  });
  return [...found];
}

export default function OfficeModel({
  modelUrl,
  dracoPath,
  zone,
  hovered,
  mode,
  reducedMotion,
  pointer,
  transitioning,
  onHover,
  onPick,
  onReady,
}: OfficeModelProps): JSX.Element {
  const { scene } = useGLTF(modelUrl, dracoPath);
  const gl = useThree((s) => s.gl);
  const pivot = useRef<Group>(null);
  const motion = useRef({ weight: 0, x: 0, y: 0 });

  const zones = useMemo(() => prepareZones(scene), [scene]);
  const led = useMemo(() => materialsNamed(scene, "LEDDiffuser"), [scene]);
  const screens = useMemo(() => materialsNamed(scene, "ScreenDay"), [scene]);

  useEffect(() => onReady(), [onReady]);

  useEffect(() => {
    for (const [id, states] of zones) {
      for (const s of states) {
        if (id === hovered) {
          if (s.mat.emissiveMap) {
            s.mat.emissiveIntensity = s.intensity * 1.5;
          } else {
            s.mat.emissive.copy(MINT);
            s.mat.emissiveIntensity = 0.28;
          }
        } else {
          s.mat.emissive.copy(s.emissive);
          s.mat.emissiveIntensity = s.intensity;
        }
      }
    }
    gl.domElement.style.cursor = hovered ? "pointer" : "";
  }, [hovered, zones, gl]);

  useEffect(() => {
    const night = mode === "night";
    for (const m of led) {
      m.emissive.copy(MINT);
      m.emissiveIntensity = night ? 2.2 : 0.15;
    }
    for (const m of screens) m.emissiveIntensity = night ? 1.25 : 0.9;
  }, [mode, led, screens]);

  useFrame((_, delta) => {
    const g = pivot.current;
    if (!g) return;
    const m = motion.current;
    const active = zone === "overview" && !transitioning.current && !reducedMotion;
    m.weight = reducedMotion ? 0 : settle(m.weight, active ? 1 : 0, active ? 2.5 : 8, delta);
    m.x = settle(m.x, pointer.current.x, 3, delta);
    m.y = settle(m.y, pointer.current.y, 3, delta);
    g.rotation.y = m.x * PARALLAX_YAW * m.weight;
    g.rotation.x = m.y * PARALLAX_PITCH * m.weight;
  });

  const handleMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const id = zoneOf(e.object);
    onHover(id && id !== zone ? id : null);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const id = zoneOf(e.object);
    if (id && id !== zone) onPick(id);
  };

  return (
    <group position={ROOM_CENTER}>
      <group ref={pivot}>
        <primitive
          object={scene}
          position={[-ROOM_CENTER[0], -ROOM_CENTER[1], -ROOM_CENTER[2]]}
          onPointerMove={handleMove}
          onPointerOut={() => onHover(null)}
          onClick={handleClick}
        />
      </group>
    </group>
  );
}
