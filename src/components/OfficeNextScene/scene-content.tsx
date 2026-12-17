import React, { Suspense, useCallback, useEffect, useRef, useState, type JSX, type RefObject } from "react";
import { PerformanceMonitor } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import type { Object3D } from "three";
import type { OfficeZoneId } from "@site/src/data/office";
import type { OfficeNextMode, OfficeNextTier } from "@site/src/data/office-next";
import BakedModel from "./baked-model";
import CameraRig from "./camera-rig";
import OfficeDiegeticLayer from "./diegetic";
import EnvironmentRig from "./environment-rig";
import type { ModelFrameState, PickZone } from "./model-frame";
import { useNightMix, type NightMix } from "./night-mix";
import "./tone-mapping";

export type SceneAssets = {
  modelUrl: string;
  basisPath: string;
};

type SceneContentProps = Omit<ModelFrameState, "transitioning" | "dragging"> & {
  assets: SceneAssets;
  tier: Exclude<OfficeNextTier, "poster">;
  mode: OfficeNextMode;
  hovered: PickZone | null;
  ready: boolean;
  atRest: boolean;
  onReady: () => void;
  onRest: (atRest: boolean) => void;
  onTier: (tier: OfficeNextTier) => void;
  onRequestZone: (zone: OfficeZoneId) => void;
  onSetMode: (mode: OfficeNextMode) => void;
};

const POSTER_BELOW_FPS = 20;

/** Hands the diegetic layer a plain nightMix number, re-rendering only that layer while it moves. */
function DiegeticBridge({
  scene,
  zone,
  atRest,
  mode,
  onSetMode,
  nightMix,
  onRequestZone,
}: {
  scene: Object3D;
  zone: OfficeZoneId;
  atRest: boolean;
  mode: OfficeNextMode;
  onSetMode: (mode: OfficeNextMode) => void;
  nightMix: RefObject<NightMix>;
  onRequestZone: (zone: OfficeZoneId) => void;
}): JSX.Element {
  const [mix, setMix] = useState(nightMix.current.value);
  useFrame(() => {
    const { value, target } = nightMix.current;
    if (Math.abs(value - mix) > 0.01 || (value === target && value !== mix)) setMix(value);
  });
  return (
    <OfficeDiegeticLayer
      scene={scene}
      zone={zone}
      atRest={atRest}
      nightMix={mix}
      mode={mode}
      onSetMode={onSetMode}
      onRequestZone={onRequestZone}
    />
  );
}

/** Pointer over a zone, grab in the overview at rest, grabbing while dragging. */
function CursorSync({
  hovered,
  zone,
  atRest,
  dragging,
}: {
  hovered: PickZone | null;
  zone: OfficeZoneId;
  atRest: boolean;
  dragging: RefObject<boolean>;
}): null {
  const el = useThree((s) => s.gl.domElement);
  // A prop that unmounts on a zone change never sees its pointer-out.
  useEffect(() => {
    delete el.dataset.propCursor;
  }, [el, zone]);
  useFrame(() => {
    const cursor = dragging.current
      ? "grabbing"
      : (el.dataset.propCursor ?? (hovered
        ? "pointer"
        : zone === "overview" && atRest
          ? "grab"
          : ""));
    if (el.style.cursor !== cursor) el.style.cursor = cursor;
  });
  return null;
}

export default function SceneContent({
  assets,
  tier,
  mode,
  hovered,
  zone,
  reducedMotion,
  pointer,
  ready,
  atRest,
  onHover,
  onPick,
  onReady,
  onRest,
  onTier,
  onRequestZone,
  onSetMode,
}: SceneContentProps): JSX.Element {
  const transitioning = useRef(false);
  const dragging = useRef(false);
  const nightMix = useNightMix(mode, reducedMotion);

  const extras = useCallback(
    (scene: Object3D) => (
      <DiegeticBridge
        scene={scene}
        zone={zone}
        atRest={atRest}
        mode={mode}
        onSetMode={onSetMode}
        nightMix={nightMix}
        onRequestZone={onRequestZone}
      />
    ),
    [zone, atRest, mode, onSetMode, nightMix, onRequestZone],
  );

  const frame = { zone, reducedMotion, pointer, transitioning, dragging, onHover, onPick };

  return (
    <>
      {ready ? (
        <PerformanceMonitor
          flipflops={3}
          onDecline={() => onTier("low")}
          onIncline={() => onTier("high")}
          onFallback={(api) => {
            // Four quality changes in a row: give up on 3D only when the frame rate is unusable.
            const fps = api.averages.reduce((a, b) => a + b, 0) / Math.max(1, api.averages.length);
            if (fps < POSTER_BELOW_FPS) onTier("poster");
          }}
        />
      ) : null}
      <Suspense fallback={null}>
        <EnvironmentRig nightMix={nightMix} />
        <BakedModel
          {...frame}
          modelUrl={assets.modelUrl}
          basisPath={assets.basisPath}
          tier={tier}
          hovered={hovered}
          nightMix={nightMix}
          contactShadows={tier === "high"}
          onReady={onReady}
          extras={extras}
        />
      </Suspense>
      <CameraRig
        zone={zone}
        reducedMotion={reducedMotion}
        transitioning={transitioning}
        dragging={dragging}
        onRest={onRest}
      />
      <CursorSync hovered={hovered} zone={zone} atRest={atRest} dragging={dragging} />
    </>
  );
}
