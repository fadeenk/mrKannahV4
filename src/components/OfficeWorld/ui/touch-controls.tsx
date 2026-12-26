import React, { useEffect, useRef, useState, type JSX, type PointerEvent } from "react";
import { onFingersLost, turnStick, type Stick } from "../scene/stick";
import type { UiProps } from "./types";
import useSignal from "./use-signal";
import useTouch from "./use-touch";
import styles from "./touch-controls.module.css";

const BUTTONS = [
  { id: "up", label: "Fly up", icon: "M6 14.5 12 8.5l6 6" },
  { id: "down", label: "Fly down", icon: "M6 9.5l6 6 6-6" },
  { id: "boost", label: "Boost", icon: "M13 3.5 6.5 13.5H11l-1 7 6.5-10H12z" },
] as const;

type ButtonId = (typeof BUTTONS)[number]["id"];
type Finger = { id: ButtonId; x: number; y: number; startX: number; startY: number; looks: boolean };

/** A thumb on a button rolls a little; past this, in pixels, it means to look around. */
const LOOK_SLOP = 9;

/** The stick under the left thumb and the buttons under the right one, over the view. */
export default function TouchControls({ link: { signals, stick }, entered }: UiProps): JSX.Element {
  const touch = useTouch();
  const panel = useSignal(signals, "panel", null);
  const lamp = useSignal(signals, "lamp", true);
  return (
    <div className={styles.layer} data-touch={touch}>
      {touch && entered && panel === null ? (
        <Controls stick={stick} lamp={lamp} onLamp={() => signals.emit("askLamp")} />
      ) : null}
    </div>
  );
}

function Controls({ stick, lamp, onLamp }: { stick: Stick; lamp: boolean; onLamp: () => void }): JSX.Element {
  const base = useRef<HTMLDivElement>(null);
  const pad = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, Finger>());
  const [held, setHeld] = useState<readonly ButtonId[]>([]);

  const apply = (): void => {
    const down = [...fingers.current.values()].map((f) => f.id);
    stick.up = (down.includes("up") ? 1 : 0) - (down.includes("down") ? 1 : 0);
    stick.boost = down.includes("boost");
    setHeld(down);
  };

  // The stick moves on every touch event: straight to the element, without React.
  useEffect(() => {
    stick.onThumb = (thumb) => {
      const ring = base.current;
      if (!ring) return;
      ring.toggleAttribute("data-on", thumb !== null);
      if (!thumb) {
        ring.removeAttribute("style");
        return;
      }
      const box = ring.offsetParent?.getBoundingClientRect();
      ring.style.left = `${thumb.x - (box?.left ?? 0)}px`;
      ring.style.top = `${thumb.y - (box?.top ?? 0)}px`;
      ring.style.setProperty("--dx", `${thumb.dx}px`);
      ring.style.setProperty("--dy", `${thumb.dy}px`);
    };
    return () => {
      stick.onThumb = null;
    };
  }, [stick]);

  useEffect(() => {
    const stop = new AbortController();
    const letGo = (): void => {
      fingers.current.clear();
      stick.up = 0;
      stick.boost = false;
      setHeld([]);
    };
    onFingersLost(letGo, stop.signal);
    // React listens to touchstart passively, and only this keeps the browser's own gestures away.
    pad.current?.addEventListener("touchstart", (e) => e.preventDefault(), { signal: stop.signal, passive: false });
    return () => {
      stop.abort();
      letGo();
    };
  }, [stick]);

  const press = (id: ButtonId) => (e: PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { clientX: x, clientY: y } = e;
    fingers.current.set(e.pointerId, { id, x, y, startX: x, startY: y, looks: false });
    apply();
  };
  // The same thumb holds a button and looks around.
  const move = (e: PointerEvent): void => {
    const f = fingers.current.get(e.pointerId);
    if (!f) return;
    const dx = e.clientX - f.x;
    const dy = e.clientY - f.y;
    f.x = e.clientX;
    f.y = e.clientY;
    if (f.looks) turnStick(stick, dx, dy);
    else f.looks = Math.hypot(f.x - f.startX, f.y - f.startY) > LOOK_SLOP;
  };
  const lift = (e: PointerEvent): void => {
    if (fingers.current.delete(e.pointerId)) apply();
  };

  return (
    <>
      <div ref={base} className={styles.stick} aria-hidden="true">
        <span className={styles.knob} />
      </div>
      <div className={styles.right}>
        {/* The name says what a press does, so the state goes to the look alone. */}
        <button
          type="button"
          className={styles.button}
          aria-label={lamp ? "Turn the headlight off" : "Turn the headlight on"}
          data-lamp={lamp}
          onClick={onLamp}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M11 6.5c-4 0-7 2.4-7 5.5s3 5.5 7 5.5z" />
            <path d={lamp ? "M14.5 8 20 6.5M14.5 12H20M14.5 16l5.5 1.5" : "M4.5 4.5l15 15"} />
          </svg>
        </button>
        <div ref={pad} className={styles.pad} role="group" aria-label="Flight buttons">
          {BUTTONS.map(({ id, label, icon }) => (
            <button
              key={id}
              type="button"
              className={styles.button}
              aria-label={label}
              data-held={held.includes(id)}
              onPointerDown={press(id)}
              onPointerMove={move}
              onPointerUp={lift}
              onPointerCancel={lift}
              onLostPointerCapture={lift}
              onContextMenu={(e) => e.preventDefault()}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={icon} />
              </svg>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}
