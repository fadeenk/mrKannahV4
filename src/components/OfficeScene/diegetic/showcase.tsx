import React, { Suspense, useCallback, useEffect, useMemo, useState, type JSX } from "react";
import { Html } from "@react-three/drei";
import { createPortal, useThree, type ThreeEvent } from "@react-three/fiber";
import DomMount from "./showcase-dom";
import FrameCopy from "./showcase-copy";
import ShowcasePanel from "./showcase-panel";
import {
  SHOWCASE_FRAMES,
  resolveFrameAnchor,
  type FrameAnchor,
  type ShowcaseFrame,
} from "./showcase-frames";
import { setHintTargetStrength } from "./hint-pulse";
import { setCursor } from "./primitives";
import listStyles from "./styles.module.css";
import styles from "./showcase-panel.module.css";
import type { DiegeticFeatureProps } from "./zone-props";

const ABOVE_ALL: [number, number] = [16777271, 16777271];
const CLICK_SLOP_PX = 6;

type FrameEntry = { frame: ShowcaseFrame; anchor: FrameAnchor };

type FrameHitProps = {
  entry: FrameEntry;
  onHover: (id: string | null) => void;
  onOpen: (id: string) => void;
};

/** Invisible press target on the wall frame; hover lights the frame via HintGlow. Portalled under the zone node. */
function FrameHit({ entry, onHover, onOpen }: FrameHitProps): JSX.Element {
  const gl = useThree((s) => s.gl);
  const { frame, anchor } = entry;
  return createPortal(
    <group position={anchor.position} quaternion={anchor.quaternion}>
      <mesh
        position={[0, 0, anchor.size.z / 2 + 0.002]}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          onHover(frame.id);
          setCursor(gl.domElement, "pointer");
        }}
        onPointerOut={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          onHover(null);
          setCursor(gl.domElement, "");
        }}
        onPointerDown={(e: ThreeEvent<PointerEvent>) => e.stopPropagation()}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          if (e.delta > CLICK_SLOP_PX) return;
          onOpen(frame.id);
        }}
      >
        <planeGeometry args={[anchor.size.x, anchor.size.y]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </group>,
    anchor.parent,
  );
}

/** The Showcase wall frames: click to pull one in, read about it, and open the full item. */
export default function Showcase({ scene, zone, nightMix, reduced }: DiegeticFeatureProps): JSX.Element | null {
  const interactive = zone === "showcase";
  const entries = useMemo<FrameEntry[]>(
    () => SHOWCASE_FRAMES.map((frame) => ({ frame, anchor: resolveFrameAnchor(scene, frame) })),
    [scene],
  );
  const [hovered, setHovered] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);

  // Leaving the zone puts the picture back at once.
  useEffect(() => {
    if (interactive) return;
    setVisible(false);
    setActiveId(null);
    setHovered(null);
  }, [interactive]);

  useEffect(() => {
    for (const entry of entries) {
      const key = `frame_${entry.frame.id}`;
      setHintTargetStrength(key, interactive && hovered === entry.frame.id ? 0.45 : 0);
    }
    return () => {
      for (const entry of entries) setHintTargetStrength(`frame_${entry.frame.id}`, 0);
    };
  }, [entries, hovered, interactive]);

  const open = useCallback((id: string) => {
    setActiveId(id);
    setVisible(true);
  }, []);
  const close = useCallback(() => setVisible(false), []);
  const returned = useCallback(() => setActiveId(null), []);

  // Capture on window: closing the frame must not also return the camera to the overview.
  useEffect(() => {
    if (!activeId || !visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [activeId, visible, close]);

  const active = activeId ? (entries.find((entry) => entry.frame.id === activeId) ?? null) : null;
  const night = nightMix >= 0.5;

  return (
    <>
      {interactive
        ? entries.map((entry) => (
            <FrameHit
              key={entry.frame.id}
              entry={entry}
              onHover={setHovered}
              onOpen={open}
            />
          ))
        : null}

      {active ? (
        <Suspense fallback={null}>
          <FrameCopy
            key={active.frame.id}
            frame={active.frame}
            anchor={active.anchor}
            open={visible}
            reduced={reduced}
            nightMix={nightMix}
            onReturned={returned}
          />
        </Suspense>
      ) : null}

      {interactive ? (
        <Html calculatePosition={(_, __, size) => [0, size.height]} zIndexRange={ABOVE_ALL}>
          <section className={listStyles.actions} aria-label="Showcase frames actions">
            <ul>
              {entries.map(({ frame }) => (
                <li key={frame.id}>
                  <button type="button" onClick={() => open(frame.id)}>
                    {`Open frame: ${frame.title}`}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </Html>
      ) : null}

      <DomMount>
        {active && visible ? (
          <>
            <div className={styles.backdrop} onClick={close} aria-hidden="true" />
            <ShowcasePanel key={active.frame.id} frame={active.frame} night={night} onClose={close} />
          </>
        ) : null}
      </DomMount>
    </>
  );
}
