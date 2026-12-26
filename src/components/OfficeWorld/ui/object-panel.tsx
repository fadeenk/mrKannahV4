import React, { Suspense, useCallback, useEffect, useRef, useState, type JSX, type KeyboardEvent } from "react";
import { OBJECTS } from "../objects/registry";
import { overlayOf, type Overlay } from "../use/overlay.ts";
import PanelGuard from "./panel-guard";
import { PanelBar } from "./panel-kit";
import type { UiProps } from "./types";
import useSignal from "./use-signal";
import styles from "./object-panel.module.css";

/** The same condition as in object-panel.module.css: the panel is a sheet at the bottom. */
const SHEET = "(max-width: 760px) and (orientation: portrait)";
/** What the panel covers before it is there to measure: its width and margin in rem, the sheet's share. */
const WIDTH = 28.5;
const SHEET_SHARE = 0.56;

/** Flying away closes the panel, so these keys still reach the drone from inside it. */
const FLY_AWAY = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "KeyC", "ShiftLeft", "ShiftRight"]);
/** Keys of the page that do no harm to somebody who reads. */
const PAGE_KEYS = new Set(["KeyM", "KeyN", "Escape", "Tab"]);

function coveredBy(panel: HTMLElement | null): Overlay["covered"] {
  const { innerWidth: across, innerHeight: down } = window;
  const box = panel?.getBoundingClientRect();
  if (window.matchMedia(SHEET).matches) return { right: 0, bottom: box ? 1 - box.top / down : SHEET_SHARE };
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  return { right: Math.min(0.55, box ? 1 - box.left / across : (WIDTH * rem) / across), bottom: 0 };
}

/** The page beside the view that shows what the object in use has to say. */
export default function ObjectPanel({ link: { signals }, night, calm }: UiProps): JSX.Element | null {
  const id = useSignal(signals, "panel", null);
  const frame = useRef<HTMLElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [bar, setBar] = useState<HTMLElement | null>(null);
  /** The canvas that held the mouse when the panel opened. */
  const flight = useRef<Element | null>(null);
  const byMouse = useRef(false);
  const object = OBJECTS.find((o) => o.id === id);
  const Panel = object?.Panel;
  const close = useCallback(() => signals.emit("askClose"), [signals]);

  // The world frames the object in what the panel leaves free, and wants to know that before the panel opens.
  useEffect(() => {
    const overlay = overlayOf(signals);
    const measure = (): void => {
      overlay.covered = coveredBy(frame.current);
    };
    measure();
    const watch = new ResizeObserver(measure);
    if (frame.current) watch.observe(frame.current);
    window.addEventListener("resize", measure);
    return () => {
      watch.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [signals, id]);

  useEffect(() => {
    const stop = new AbortController();
    const options = { signal: stop.signal, capture: true };
    window.addEventListener("pointerdown", (e) => (byMouse.current = e.pointerType === "mouse"), options);
    window.addEventListener("keydown", () => (byMouse.current = false), options);
    return () => stop.abort();
  }, []);

  useEffect(() => {
    if (id) {
      if (document.pointerLockElement) {
        flight.current = document.pointerLockElement;
        document.exitPointerLock();
      }
      text.current?.focus({ preventScroll: true });
      text.current?.scrollTo(0, 0);
      return;
    }
    const overlay = overlayOf(signals);
    const held = flight.current;
    const { opener } = overlay;
    flight.current = overlay.opener = null;
    if (held) {
      const asked = held.requestPointerLock() as Promise<void> | undefined;
      asked?.catch(() => undefined);
      // Focus on a button would take Space from a visitor who flies with the mouse and the keys.
    } else if (opener && !byMouse.current) opener.focus({ preventScroll: true });
  }, [signals, id]);

  useEffect(() => {
    if (!id) return;
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [id, close]);

  if (!object || !Panel) return null;

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const { code } = e.nativeEvent;
    const types = e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]") !== null;
    if (!types && code === "KeyE" && !e.repeat) signals.emit("askUse", null);
    if (types ? code !== "Escape" : !FLY_AWAY.has(code) && !PAGE_KEYS.has(code)) e.stopPropagation();
  };

  return (
    <section ref={frame} className={styles.panel} role="dialog" aria-label={object.name} onKeyDown={onKeyDown}>
      <button type="button" className={styles.close} aria-label="Close" onClick={close}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
      <div ref={text} className={styles.text} tabIndex={-1}>
        <PanelGuard
          key={object.id}
          instead={
            <p className={styles.waiting} role="alert">
              This page did not load. Check your connection, then reload the site.
            </p>
          }
        >
          <Suspense
            fallback={
              <p className={styles.waiting} role="status">
                Loading…
              </p>
            }
          >
            <PanelBar value={bar}>
              <Panel night={night} calm={calm} act={(action) => signals.emit("askAct", action)} onClose={close} />
            </PanelBar>
          </Suspense>
        </PanelGuard>
      </div>
      <div ref={setBar} className={styles.bar} />
    </section>
  );
}
