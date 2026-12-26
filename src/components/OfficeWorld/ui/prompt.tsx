import React, { useEffect, useLayoutEffect, useRef, useState, type JSX } from "react";
import { badgeSide } from "../objects/desk/badge-side";
import { useCell } from "../objects/play/cell";
import { OBJECTS } from "../objects/registry";
import type { WorldObject } from "../objects/types";
import { neighboursOf } from "../use/neighbours";
import { overlayOf, type OnScreen, type Overlay } from "../use/overlay.ts";
import StepButton from "./step-button";
import type { UiProps } from "./types";
import useSignal from "./use-signal";
import useTouch from "./use-touch";
import styles from "./prompt.module.css";

/** Pixels between the object and the prompt, and between the prompt and the edges it must not cross. */
const GAP = 14;
const EDGE = 12;
const TOP = 72;
const BOTTOM = 76;
/** In a window lower than this, pixels, the things are at the top and the drone is at the bottom. */
const LOW = 480;

/**
 * The middle of the prompt when it has arrows, pixels from the top. There it covers no thing that a finger may want,
 * and the arrows stay under the finger from one thing to the next.
 */
function rowAt(across: number, down: number): number {
  if (down <= LOW) return down - BOTTOM - 22;
  return down > across ? 136 : 96;
}

/** What the page's own words leave of the height between two edges, pixels from the top. */
function between({ line, list }: Overlay, high: number, low: number): { high: number; low: number } {
  if (list?.offsetParent instanceof HTMLElement) low = Math.min(low, list.offsetParent.offsetTop + list.offsetTop - EDGE);
  if (line && line.offsetHeight > 0) {
    const [top, bottom] = [line.offsetTop, line.offsetTop + line.offsetHeight];
    if (top - high > low - bottom) low = Math.min(low, top - EDGE);
    else high = Math.max(high, bottom + EDGE);
  }
  return { high, low };
}

const px = (n: number): string => `${n.toFixed(1)}px`;

/** Moves an element over the view and shows it, or lets it fade where it is. */
function put(element: HTMLElement | null, at: { x: number; y: number } | null): void {
  if (!element) return;
  if (at) element.style.transform = `translate3d(${px(at.x)}, ${px(at.y)}, 0)`;
  const on = String(at !== null);
  if (element.dataset.on !== on) element.dataset.on = on;
}

/**
 * The name of the object that the visitor means and what E does with it, beside the object. Where things stand close
 * together, a mark in the middle of the view shows what points at one of them.
 */
export default function Prompt({ link: { signals }, entered }: UiProps): JSX.Element {
  const near = useSignal(signals, "near", null);
  const panel = useSignal(signals, "panel", null);
  const flying = useSignal(signals, "flying", null);
  const touch = useTouch();
  const spot = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const size = useRef({ width: 0, height: 0, across: 0, down: 0 });
  const [held, setHeld] = useState(false);
  /** The panel of the thing that is held up. */
  const sheet = useRef<HTMLElement | null>(null);
  // What E does with the badge depends on it.
  useCell(badgeSide);
  const object = OBJECTS.find((o) => o.id === (held ? panel : near));
  // It keeps its words while it fades out.
  const [last, setLast] = useState<WorldObject | undefined>(undefined);
  if (object && object !== last) setLast(object);
  const shown = entered && object !== undefined && (held || panel === null) && flying === null;
  const steps = last !== undefined && neighboursOf(last).length > 0;

  useLayoutEffect(() => {
    const element = spot.current;
    const around = element?.offsetParent;
    if (!element || !around) return;
    const measure = (): void => {
      size.current = {
        width: element.offsetWidth,
        height: element.offsetHeight,
        across: around.clientWidth,
        down: around.clientHeight,
      };
    };
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    watch.observe(around);
    measure();
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    const overlay = overlayOf(signals);
    const follow = (on: OnScreen, up: boolean): void => {
      const { width, height, across, down } = size.current;
      if (!spot.current || across === 0) return;
      if (spot.current.dataset.arrows === "true") {
        const top = rowAt(across, down) - height / 2;
        spot.current.style.transform = `translate3d(${px((across - width) / 2)}, ${px(top)}, 0)`;
        return;
      }
      const x = on ? ((on.left + on.right) / 4 + 0.5) * across : across / 2;
      // On the lower edge of a thing that is held up: over it is what it hangs from.
      const y = !on ? down * (down <= LOW ? 0.5 : 0.6) : up ? (0.5 - on.bottom / 2) * down - height / 4 : (0.5 - on.top / 2) * down - GAP - height;
      // Of a sheet under the thing, its place in the layout: `covered` is measured while it still slides in.
      const low = sheet.current && overlay.covered.bottom > 0 ? sheet.current.offsetTop - EDGE : down - BOTTOM;
      const left = Math.min(across - EDGE - width, Math.max(EDGE, x - width / 2));
      const free = between(overlay, TOP, low);
      const top = Math.min(free.low - height, Math.max(free.high, y));
      spot.current.style.transform = `translate3d(${px(left)}, ${px(top)}, 0)`;
    };
    const place = ({ x, y }: { x: number; y: number }): { x: number; y: number } => ({
      x: (x / 2 + 0.5) * size.current.across,
      y: (0.5 - y / 2) * size.current.down,
    });
    overlay.follow = ({ object: on, held: up, mark: middle }) => {
      setHeld(up);
      sheet.current = up ? (sheet.current ?? document.querySelector<HTMLElement>('[role="dialog"]')) : null;
      if (on !== undefined) follow(on, up);
      put(mark.current, middle && place(middle));
    };
    return () => {
      overlay.follow = null;
    };
  }, [signals]);

  // Before anybody else hears the key: an open panel keeps most keys from the page.
  useEffect(() => {
    if (!entered) return;
    const onKey = (e: KeyboardEvent): void => {
      const by = e.code === "KeyX" ? 1 : e.code === "KeyZ" ? -1 : null;
      if (by === null || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]")) return;
      overlayOf(signals).step?.(by);
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [signals, entered]);

  const arrow = (by: 1 | -1): JSX.Element | null =>
    touch && steps ? <StepButton by={by} disabled={!shown} onClick={() => overlayOf(signals).step?.(by)} /> : null;
  return (
    <>
      <div ref={mark} className={styles.mark} data-on="false" aria-hidden="true" />
      {/* The places bar reaches the same objects in a fixed order; this comes and goes with the flight. */}
      <div ref={spot} className={styles.spot} data-shown={shown} data-arrows={touch && steps} aria-hidden={!shown}>
        {arrow(-1)}
        <button
          type="button"
          className={styles.prompt}
          data-shown={shown}
          data-touch={touch}
          tabIndex={-1}
          disabled={!shown}
          onClick={() => signals.emit("askUse", object?.id ?? null)}
        >
          {touch ? null : <kbd>E</kbd>}
          <span className={styles.verb}>{last?.verb}</span>
          {held ? null : <span>{last?.name}</span>}
        </button>
        {arrow(1)}
        {steps && !touch ? (
          <span className={styles.steps}>
            <kbd>Z</kbd>
            <kbd>X</kbd>
            {last.place === "books" ? "Next book" : "Next one"}
          </span>
        ) : null}
      </div>
    </>
  );
}
