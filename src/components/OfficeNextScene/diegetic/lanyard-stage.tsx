import React, { Suspense, useEffect, useLayoutEffect, type JSX } from "react";
import { Physics } from "@react-three/rapier";
import {
  CanvasTexture,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  type Object3D,
  type Texture,
} from "three";
import {
  bakedStrapCanvas,
  drawBadgeFaces,
  litPrint,
  liveStrapCanvas,
  liveStrapReady,
} from "./badge-face";
import { applyPrintShading } from "./badge-shading";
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

/** The baked mover's unlit print material replaces the GLB's lit standard material. */
function printedMaterial(mesh: Mesh, nightMix: number, shaded: boolean): MeshBasicMaterial | null {
  let basic = mesh.userData.printBasic as MeshBasicMaterial | undefined;
  if (!basic) {
    const source = mesh.material;
    if (!(source instanceof MeshStandardMaterial) || !source.map) return null;
    basic = new MeshBasicMaterial({
      name: `${source.name}-unlit`,
      map: source.map,
      color: "#ffffff",
      side: source.side,
      toneMapped: false,
      transparent: shaded,
      alphaTest: shaded ? 0.5 : 0,
    });
    if (shaded) applyPrintShading(basic, true);
    mesh.userData.printSource = source;
    mesh.userData.printBasic = basic;
    mesh.material = basic;
  }
  basic.color.set(litPrint("#ffffff", nightMix));
  return basic;
}

/** Puts the baked badge and strap on the live unlit print model, so the swap does not jump. */
function dressBaked(scene: Object3D, nightMix: number): void {
  scene.getObjectByName("DYN_badge")?.traverse((o) => {
    if (o instanceof Mesh) printedMaterial(o, nightMix, true);
  });
  scene.getObjectByName("DYN_lanyard")?.traverse((o) => {
    if (o instanceof Mesh) printedMaterial(o, nightMix, false);
  });
}

/** Gives the baked strap the live ribbon's label, so the label does not change at the swap. */
function useBakedStrapLabel(scene: Object3D): void {
  useEffect(() => {
    let cancelled = false;
    let texture: CanvasTexture | null = null;
    const restore: Array<[MeshBasicMaterial, Texture | null]> = [];
    const live = liveStrapCanvas();
    liveStrapReady()
      .then(() => {
        if (cancelled) return;
        texture = new CanvasTexture(bakedStrapCanvas(live));
        texture.colorSpace = SRGBColorSpace;
        texture.flipY = false;
        texture.anisotropy = 8;
        scene.getObjectByName("DYN_lanyard")?.traverse((o) => {
          if (!(o instanceof Mesh)) return;
          const mat = o.userData.printBasic as MeshBasicMaterial | undefined;
          if (!mat) return;
          restore.push([mat, mat.map]);
          mat.map = texture;
          mat.needsUpdate = true;
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      for (const [m, map] of restore) {
        m.map = map;
        m.needsUpdate = true;
      }
      texture?.dispose();
    };
  }, [scene]);
}

/** Gives the baked badge card the live face canvas, so the swap changes neither art nor brightness. */
function useBakedFace(scene: Object3D, shareLabel: string): void {
  useEffect(() => {
    let cancelled = false;
    let texture: CanvasTexture | null = null;
    const restore: Array<[MeshBasicMaterial, Texture | null]> = [];
    drawBadgeFaces(shareLabel)
      .then(({ front, back }) => {
        back.dispose();
        if (cancelled) {
          front.dispose();
          return;
        }
        front.flipY = false;
        front.needsUpdate = true;
        texture = front;
        scene.getObjectByName("DYN_badge")?.traverse((o) => {
          if (!(o instanceof Mesh)) return;
          const mat = o.userData.printBasic as MeshBasicMaterial | undefined;
          if (!mat) return;
          restore.push([mat, mat.map]);
          mat.map = front;
          mat.needsUpdate = true;
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      for (const [mat, map] of restore) {
        mat.map = map;
        mat.needsUpdate = true;
      }
      texture?.dispose();
    };
  }, [scene, shareLabel]);
}

/**
 * Rapier is loaded in its own chunk, so the scene's first frame does not wait for its wasm.
 * `paused` freezes the simulation in the overview.
 */
export default function LanyardStage({ paused, live, scene, nightMix, ...badge }: LanyardStageProps): JSX.Element {
  useLayoutEffect(() => dressBaked(scene, nightMix), [scene, nightMix]);
  useEffect(
    () => () => {
      scene.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const basic = o.userData.printBasic as MeshBasicMaterial | undefined;
        if (!basic) return;
        const source = o.userData.printSource as MeshStandardMaterial | undefined;
        if (source) o.material = source;
        basic.dispose();
        delete o.userData.printBasic;
        delete o.userData.printSource;
      });
    },
    [scene],
  );
  useBakedStrapLabel(scene);
  useBakedFace(scene, badge.shareLabel);
  // Physics suspends on the Rapier wasm; its own boundary lets the baked dressing above apply first.
  return (
    <Suspense fallback={null}>
      <Physics paused={paused} timeStep={1 / 60} numSolverIterations={8}>
        {live ? <LanyardBadge scene={scene} nightMix={nightMix} {...badge} /> : null}
      </Physics>
    </Suspense>
  );
}
