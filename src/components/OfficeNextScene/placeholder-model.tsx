import React, { useEffect, useMemo, type JSX, type ReactNode } from "react";
import { useGLTF } from "@react-three/drei";
import { Color, Mesh, MeshStandardMaterial, type Material, type Object3D } from "three";
import type { OfficeNextMode } from "@site/src/data/office-next";
import ModelFrame, { zoneOf, type ModelFrameState, type PickZone } from "./model-frame";
import PlaceholderLighting from "./placeholder-lighting";

/*
 * Stand-in path for static/models/office-next.glb, which has no lightmaps. It renders until the
 * baked office.glb exists; delete this file, placeholder-lighting.tsx and the GLB together then.
 */

type PlaceholderModelProps = ModelFrameState & {
  modelUrl: string;
  dracoPath: string;
  hovered: PickZone | null;
  mode: OfficeNextMode;
  onReady: () => void;
  extras: (scene: Object3D) => ReactNode;
};

type HighlightState = { mat: MeshStandardMaterial; emissive: Color; intensity: number };

const MINT = new Color("#25c2a0");

/** Gives each zone its own material copies, so a highlight never bleeds into another zone. */
function prepareZones(scene: Object3D): Map<PickZone, HighlightState[]> {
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

function materialsNamed(scene: Object3D, name: string): MeshStandardMaterial[] {
  const found = new Set<MeshStandardMaterial>();
  scene.traverse((o) => {
    if (o instanceof Mesh && o.material instanceof MeshStandardMaterial && o.material.name === name) {
      found.add(o.material);
    }
  });
  return [...found];
}

export default function PlaceholderModel({
  modelUrl,
  dracoPath,
  hovered,
  mode,
  onReady,
  extras,
  ...frame
}: PlaceholderModelProps): JSX.Element {
  const { scene } = useGLTF(modelUrl, dracoPath);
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
  }, [hovered, zones]);

  useEffect(() => {
    const night = mode === "night";
    for (const m of led) {
      m.emissive.copy(MINT);
      m.emissiveIntensity = night ? 2.2 : 0.15;
    }
    for (const m of screens) m.emissiveIntensity = night ? 1.25 : 0.9;
  }, [mode, led, screens]);

  return (
    <>
      <PlaceholderLighting mode={mode} />
      <ModelFrame scene={scene} {...frame}>
        {extras(scene)}
      </ModelFrame>
    </>
  );
}
