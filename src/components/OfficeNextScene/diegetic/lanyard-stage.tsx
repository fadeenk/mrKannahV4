import React, { Suspense, useEffect, useLayoutEffect, type JSX } from "react";
import { Physics } from "@react-three/rapier";
import { CanvasTexture, Color, Mesh, MeshStandardMaterial, SRGBColorSpace, type Object3D, type Texture } from "three";
import { bakedStrapCanvas, createStrapCanvas, drawStrapLabel, printLight } from "./badge-face";
import LanyardBadge, { type LanyardBadgeProps } from "./lanyard-badge";

type LanyardStageProps = LanyardBadgeProps & {
  paused: boolean;
  /**
   * Mounts the physics badge; otherwise the baked badge and band show (in the overview they turn with the parallax).
   * Set only while the camera rests in a zone: the parallax pivot is neutral there, and Rapier keeps
   * the parent frame it sees when it creates the bodies.
   */
  live: boolean;
};

const tint = new Color();
const STRAP_INK = new Color("#2e8555");

/** Puts the baked badge and strap on the live badge's unlit print light, so the swap does not jump. */
function dressBaked(scene: Object3D, nightMix: number): void {
  const badge = scene.getObjectByName("DYN_badge");
  if (badge) {
    badge.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const m = o.material;
      if (!(m instanceof MeshStandardMaterial) || !m.map) return;
      if (!m.userData.printLit) {
        m.userData.printLit = true;
        m.emissiveMap = m.map;
        m.emissive.setRGB(1, 1, 1);
        m.color.setRGB(0, 0, 0);
        m.envMapIntensity = 0;
        m.roughness = 1;
        m.metalness = 0;
        m.toneMapped = false;
        m.needsUpdate = true;
      }
      m.emissive.copy(printLight(nightMix, tint));
    });
  }
  const lanyard = scene.getObjectByName("DYN_lanyard");
  if (lanyard) {
    lanyard.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const m = o.material;
      if (!(m instanceof MeshStandardMaterial)) return;
      if (!m.userData.printLit) {
        m.userData.printLit = true;
        m.color.setRGB(0, 0, 0);
        m.envMapIntensity = 0;
        m.roughness = 1;
        m.metalness = 0;
        m.toneMapped = false;
        if (m.map) {
          m.emissiveMap = m.map;
          m.emissive.setRGB(1, 1, 1);
        }
        m.needsUpdate = true;
      }
      printLight(nightMix, tint);
      if (m.emissiveMap) m.emissive.copy(tint);
      else m.emissive.copy(STRAP_INK).multiply(tint);
    });
  }
}

/** Gives the baked strap the live ribbon's label, so the label does not change at the swap. */
function useBakedStrapLabel(scene: Object3D): void {
  useEffect(() => {
    let cancelled = false;
    let texture: CanvasTexture | null = null;
    const restore: Array<[MeshStandardMaterial, Texture | null]> = [];
    const live = createStrapCanvas();
    drawStrapLabel(live)
      .then(() => {
        if (cancelled) return;
        texture = new CanvasTexture(bakedStrapCanvas(live));
        texture.colorSpace = SRGBColorSpace;
        texture.flipY = false;
        texture.anisotropy = 8;
        scene.getObjectByName("DYN_lanyard")?.traverse((o) => {
          if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardMaterial) || !o.material.emissiveMap) return;
          restore.push([o.material, o.material.emissiveMap]);
          o.material.emissiveMap = texture;
          o.material.needsUpdate = true;
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      for (const [m, map] of restore) {
        m.emissiveMap = map;
        m.needsUpdate = true;
      }
      texture?.dispose();
    };
  }, [scene]);
}

/**
 * Rapier is loaded in its own chunk, so the scene's first frame does not wait for its wasm.
 * `paused` freezes the simulation in the overview.
 */
export default function LanyardStage({ paused, live, scene, nightMix, ...badge }: LanyardStageProps): JSX.Element {
  useLayoutEffect(() => dressBaked(scene, nightMix), [scene, nightMix]);
  useBakedStrapLabel(scene);
  // Physics suspends on the Rapier wasm; its own boundary lets the baked dressing above apply first.
  return (
    <Suspense fallback={null}>
      <Physics paused={paused} timeStep={1 / 60} numSolverIterations={8}>
        {live ? <LanyardBadge scene={scene} nightMix={nightMix} {...badge} /> : null}
      </Physics>
    </Suspense>
  );
}
