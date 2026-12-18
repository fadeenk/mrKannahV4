import React, { useCallback, useEffect, useRef, useState, type JSX } from "react";
import { useProgress } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { AgXToneMapping } from "three";
import Link from "@docusaurus/Link";
import { useCalUrl } from "@site/src/components/BookCta/landing-campaign";
import { OFFICE_ZONES, type OfficeZoneId } from "@site/src/data/office";
import {
  CAMERA_POSES,
  CREDITS_HREF,
  PLAIN_VIEW_HREF,
  modeFromHour,
  type OfficeNextMode,
  type OfficeNextTier,
} from "@site/src/data/office-next";
import { triggerHintPulse } from "./diegetic/hint-pulse";
import type { PickZone } from "./model-frame";
import Poster from "./poster";
import SceneBoundary from "./scene-boundary";
import SceneContent, { type SceneAssets } from "./scene-content";
import { useWindowPointer } from "./use-window-pointer";
import styles from "./styles.module.css";

type OfficeNextSceneProps = {
  assets: SceneAssets;
  /** poster-<mode>.webp URLs, already through useBaseUrl. */
  posters: Record<OfficeNextMode, string>;
};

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

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Phones and small CPUs start on the low tier; PerformanceMonitor moves either way from there. */
function initialTier(): Exclude<OfficeNextTier, "poster"> {
  const smallTouch =
    window.matchMedia("(pointer: coarse)").matches && Math.min(window.innerWidth, window.innerHeight) < 768;
  const fewCores = (navigator.hardwareConcurrency ?? 8) <= 4;
  return smallTouch || fewCores ? "low" : "high";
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

export default function OfficeNextScene({ assets, posters }: OfficeNextSceneProps): JSX.Element {
  const [zone, setZone] = useState<OfficeZoneId>("overview");
  const [hovered, setHovered] = useState<PickZone | null>(null);
  const [mode, setMode] = useState<OfficeNextMode>(() => modeFromHour(new Date().getHours()));
  const [tier, setTier] = useState<OfficeNextTier>(initialTier);
  const [webgl] = useState(hasWebGL);
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [atRest, setAtRest] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const reducedMotion = useReducedMotion();
  const pointer = useWindowPointer();
  const zoneButtons = useRef(new Map<OfficeZoneId, HTMLButtonElement>());
  const backButton = useRef<HTMLButtonElement>(null);
  const pressAt = useRef<{ x: number; y: number } | null>(null);
  const { progress } = useProgress();
  const bookHref = useCalUrl("office");

  const posterOnly = !webgl || failed || tier === "poster";

  const enterZone = useCallback((next: OfficeZoneId) => {
    setHovered(null);
    setZone(next);
    setAnnouncement(
      next === "overview"
        ? "Overview of the studio."
        : `${ZONE_LABEL[next]} zone. Press Escape to return to the overview.`,
    );
  }, []);

  /** Back to the overview; focus moves to the bar button of the zone just left, if focus would be lost. */
  const returnToOverview = useCallback(() => {
    if (zone === "overview") return;
    const left = zone;
    const active = document.activeElement;
    const focusWasOnControls =
      active === backButton.current || [...zoneButtons.current.values()].some((b) => b === active);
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
  const handleFail = useCallback(() => setFailed(true), []);
  const handleTier = useCallback((next: OfficeNextTier) => setTier(next), []);

  return (
    <div className={styles.root} data-mode={mode}>
      <Poster
        src={posters[mode]}
        mode={mode}
        visible={posterOnly || !ready}
        meaningful={posterOnly}
      />

      {!posterOnly ? (
        <div
          className={styles.canvas}
          onPointerDown={(e) => {
            pressAt.current = { x: e.clientX, y: e.clientY };
          }}
        >
          <SceneBoundary onError={handleFail}>
            <Canvas
              dpr={tier === "low" ? [1, 1.25] : [1, 2]}
              gl={{ antialias: true, alpha: true, toneMapping: AgXToneMapping }}
              camera={{ fov: 20, near: 20, far: 30, position: [...CAMERA_POSES.overview.position] }}
              onPointerMissed={(e) => {
                setHovered(null);
                const start = pressAt.current;
                pressAt.current = null;
                // R3F also routes contextmenu, dblclick and bubbled drei Html clicks here; only a plain canvas click pulses.
                if (e.type !== "click" || e.button !== 0 || !start) return;
                if (!(e.target instanceof HTMLCanvasElement)) return;
                if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 6) return;
                triggerHintPulse();
              }}
            >
              <SceneContent
                assets={assets}
                tier={tier === "low" ? "low" : "high"}
                mode={mode}
                hovered={hovered}
                zone={zone}
                reducedMotion={reducedMotion}
                pointer={pointer}
                ready={ready}
                atRest={atRest}
                onHover={setHovered}
                onPick={enterZone}
                onReady={handleReady}
                onRest={setAtRest}
                onTier={handleTier}
                onRequestZone={enterZone}
                onSetMode={setMode}
              />
            </Canvas>
          </SceneBoundary>
        </div>
      ) : null}

      {!ready && !posterOnly ? <OfficeNextLoader progress={progress} /> : null}

      {posterOnly ? (
        <div className={styles.fallbackCard} role="status">
          <p>
            {!webgl
              ? "The 3D studio needs WebGL, which this browser does not offer."
              : failed
                ? "The 3D studio could not load."
                : "The 3D studio runs too slowly on this device."}
          </p>
          <Link to={PLAIN_VIEW_HREF} className={styles.pill}>
            Open the plain view
          </Link>
        </div>
      ) : null}

      <header className={styles.chrome}>
        <Link to="/" className={styles.pill}>
          <span className={styles.brandDot} aria-hidden="true" />
          Mr. Kannah
          <span className={styles.brandSub}>{" · Studio"}</span>
        </Link>
        {zone !== "overview" && !posterOnly ? (
          <button type="button" ref={backButton} className={styles.pill} onClick={returnToOverview}>
            <span aria-hidden="true">←</span> Overview
          </button>
        ) : null}
      </header>

      <div className={styles.corner}>
        <div className={styles.modeToggle} role="group" aria-label="Lighting mode">
          <button
            type="button"
            aria-pressed={mode === "day"}
            onClick={() => setMode("day")}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="4" />
              <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
            </svg>
            Day
          </button>
          <button
            type="button"
            aria-pressed={mode === "night"}
            onClick={() => setMode("night")}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
            </svg>
            Night
          </button>
        </div>
        <Link to={PLAIN_VIEW_HREF} className={styles.pill}>
          Plain view
        </Link>
        <a
          href={bookHref}
          target="_blank"
          rel="noopener noreferrer"
          className={`${styles.pill} ${styles.pillSolid}`}
        >
          Book a call
        </a>
      </div>

      {hovered ? (
        <p className={styles.hoverHint} aria-hidden="true">
          {ZONE_LABEL[hovered]}
        </p>
      ) : null}

      {!posterOnly ? (
        <nav className={styles.zoneBar} aria-label="Studio zones">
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
      ) : null}

      {!posterOnly && zone === "overview" ? (
        <p className={styles.orbitHint}>Drag to orbit · Click any zone</p>
      ) : null}

      <Link to={CREDITS_HREF} className={styles.credits}>
        Credits
      </Link>

      <p className={styles.srOnly} role="status" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
