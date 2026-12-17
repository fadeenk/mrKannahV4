import React, { useLayoutEffect, type JSX } from "react";
import { Physics } from "@react-three/rapier";
import { Color, Mesh, MeshStandardMaterial, type Object3D } from "three";
import { printLight } from "./badge-face";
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

/**
 * Rapier is loaded in its own chunk, so the scene's first frame does not wait for its wasm.
 * `paused` freezes the simulation in the overview.
 */
export default function LanyardStage({ paused, live, scene, nightMix, ...badge }: LanyardStageProps): JSX.Element {
  useLayoutEffect(() => dressBaked(scene, nightMix), [scene, nightMix]);
  return (
    <Physics paused={paused} timeStep={1 / 60} numSolverIterations={8}>
      {live ? <LanyardBadge scene={scene} nightMix={nightMix} {...badge} /> : null}
    </Physics>
  );
}
