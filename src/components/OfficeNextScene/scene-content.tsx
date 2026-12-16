import React, { Suspense, useCallback, useRef, useState, type JSX, type RefObject } from "react";
import { AdaptiveDpr, PerformanceMonitor } from "@react-three/drei";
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
import PlaceholderModel from "./placeholder-model";
import type { ModelSource } from "./use-model-source";

export type SceneAssets = {
  modelUrl: string;
  basisPath: string;
  placeholderModelUrl: string;
  placeholderDracoPath: string;
};

type SceneContentProps = Omit<ModelFrameState, "transitioning" | "dragging"> & {
  source: Exclude<ModelSource, "probing">;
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
};

const POSTER_BELOW_FPS = 20;

/** Hands the diegetic layer a plain nightMix number, re-rendering only that layer while it moves. */
function DiegeticBridge({
  scene,
  zone,
  atRest,
  nightMix,
  onRequestZone,
}: {
  scene: Object3D;
  zone: OfficeZoneId;
  atRest: boolean;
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
  useFrame(() => {
    const cursor = dragging.current
      ? "grabbing"
      : hovered
        ? "pointer"
        : zone === "overview" && atRest
          ? "grab"
          : "";
    if (el.style.cursor !== cursor) el.style.cursor = cursor;
  });
  return null;
}

export default function SceneContent({
  source,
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
        nightMix={nightMix}
        onRequestZone={onRequestZone}
      />
    ),
    [zone, atRest, nightMix, onRequestZone],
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
      <AdaptiveDpr />
      <Suspense fallback={null}>
        {source === "baked" ? (
          <>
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
          </>
        ) : (
          <PlaceholderModel
            {...frame}
            modelUrl={assets.placeholderModelUrl}
            dracoPath={assets.placeholderDracoPath}
            hovered={hovered}
            mode={mode}
            onReady={onReady}
            extras={extras}
          />
        )}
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
