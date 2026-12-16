import React, { Suspense, useCallback, useEffect, useRef, useState, type JSX } from "react";
import { useProgress } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { AgXToneMapping } from "three";
import Link from "@docusaurus/Link";
import { OFFICE_ZONES, type OfficeZoneId } from "@site/src/data/office";
import {
  CAMERA_POSES,
  modeFromHour,
  type OfficeNextMode,
} from "@site/src/data/office-next";
import CameraRig from "./camera-rig";
import Lighting from "./lighting";
import OfficeModel from "./office-model";
import { useWindowPointer } from "./use-window-pointer";
import styles from "./styles.module.css";

type OfficeNextSceneProps = {
  modelUrl: string;
  dracoPath: string;
};

type PickZone = Exclude<OfficeZoneId, "overview">;

const ZONE_LABEL = Object.fromEntries(OFFICE_ZONES.map((z) => [z.id, z.label])) as Record<
  OfficeZoneId,
  string
>;

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

export function OfficeNextLoader({ progress }: { progress?: number }): JSX.Element {
  return (
    <div className={styles.loader} role="status">
      <span className={styles.loaderDot} aria-hidden="true" />
      Loading the studio
      {progress !== undefined ? ` · ${Math.round(progress)}%` : "…"}
    </div>
  );
}

export default function OfficeNextScene({
  modelUrl,
  dracoPath,
}: OfficeNextSceneProps): JSX.Element {
  const [zone, setZone] = useState<OfficeZoneId>("overview");
  const [hovered, setHovered] = useState<PickZone | null>(null);
  const [mode, setMode] = useState<OfficeNextMode>(() => modeFromHour(new Date().getHours()));
  const [ready, setReady] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const reducedMotion = useReducedMotion();
  const pointer = useWindowPointer();
  const transitioning = useRef(false);
  const zoneButtons = useRef(new Map<OfficeZoneId, HTMLButtonElement>());
  const backButton = useRef<HTMLButtonElement>(null);
  const { progress } = useProgress();

  const enterZone = useCallback((next: OfficeZoneId) => {
    setHovered(null);
    setZone(next);
    setAnnouncement(
      next === "overview"
        ? "Overview of the studio."
        : `${ZONE_LABEL[next]} zone. Press Escape to return to the overview.`,
    );
  }, []);

  /** Back to the overview; focus moves to the list button of the zone just left, if focus would be lost. */
  const returnToOverview = useCallback(() => {
    if (zone === "overview") return;
    const left = zone;
    const active = document.activeElement;
    const focusWasOnControls =
      active === backButton.current ||
      [...zoneButtons.current.values()].some((b) => b === active);
    enterZone("overview");
    if (focusWasOnControls) zoneButtons.current.get(left)?.focus();
  }, [zone, enterZone]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") returnToOverview();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [returnToOverview]);

  const handleReady = useCallback(() => setReady(true), []);

  return (
    <div className={styles.root} data-mode={mode}>
      <div className={styles.canvas}>
        <Canvas
          dpr={[1, 1.75]}
          gl={{ antialias: true, alpha: true, toneMapping: AgXToneMapping }}
          camera={{
            fov: 20,
            near: 20,
            far: 30,
            position: [...CAMERA_POSES.overview.position],
          }}
          onPointerMissed={() => setHovered(null)}
          fallback={<p className={styles.fallback}>This 3D view needs WebGL.</p>}
        >
          <Lighting mode={mode} />
          <Suspense fallback={null}>
            <OfficeModel
              modelUrl={modelUrl}
              dracoPath={dracoPath}
              zone={zone}
              hovered={hovered}
              mode={mode}
              reducedMotion={reducedMotion}
              pointer={pointer}
              transitioning={transitioning}
              onHover={setHovered}
              onPick={enterZone}
              onReady={handleReady}
            />
          </Suspense>
          <CameraRig zone={zone} reducedMotion={reducedMotion} transitioning={transitioning} />
        </Canvas>
      </div>

      {!ready ? <OfficeNextLoader progress={progress} /> : null}

      <header className={styles.chrome}>
        <Link to="/" className={styles.pill}>
          <span className={styles.brandDot} aria-hidden="true" />
          Mr. Kannah
        </Link>
        <button
          type="button"
          className={styles.pill}
          aria-pressed={mode === "night"}
          onClick={() => setMode((m) => (m === "day" ? "night" : "day"))}
        >
          Night
        </button>
        {zone !== "overview" ? (
          <button
            type="button"
            ref={backButton}
            className={styles.pill}
            onClick={returnToOverview}
          >
            <span aria-hidden="true">←</span> Overview
          </button>
        ) : null}
      </header>

      {hovered ? (
        <p className={styles.hoverHint} aria-hidden="true">
          {ZONE_LABEL[hovered]}
        </p>
      ) : null}

      <nav className={styles.zoneList} aria-label="Studio zones">
        <ul>
          {OFFICE_ZONES.map((z) => (
            <li key={z.id}>
              <button
                type="button"
                ref={(el) => {
                  if (el) zoneButtons.current.set(z.id, el);
                  else zoneButtons.current.delete(z.id);
                }}
                aria-current={zone === z.id ? "true" : undefined}
                onClick={() => enterZone(z.id)}
              >
                {z.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <p className={styles.srOnly} role="status" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
