import React, { useCallback, useEffect, useState, type JSX, type MouseEvent } from "react";
import { rememberSound, soundWanted } from "../sound/choice";
import shared from "../styles.module.css";
import styles from "./sound-button.module.css";
import type { UiProps } from "./types";

const TYPING = "input, textarea, select, [contenteditable]";

/** Turns the sound of the world on and off, with a click or with M. */
export default function SoundButton({ link: { signals }, entered }: UiProps): JSX.Element {
  const [on, setOn] = useState(soundWanted);
  /** What to say after M: the focus is elsewhere then, so the pressed state alone would go unheard. */
  const [spoken, setSpoken] = useState("");

  const toggle = useCallback((): boolean => {
    const next = !soundWanted();
    rememberSound(next);
    setOn(next);
    signals.emit("askSound", next);
    return next;
  }, [signals]);

  useEffect(() => {
    if (!entered) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.code !== "KeyM" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest(TYPING)) return;
      setSpoken(toggle() ? "Sound on" : "Sound off");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [entered, toggle]);

  const onClick = (e: MouseEvent<HTMLButtonElement>): void => {
    setSpoken("");
    toggle();
    // After a click with the mouse, Space must fly the drone up again and not press this button.
    if (e.detail > 0) e.currentTarget.blur();
  };

  return (
    <>
      <button type="button" className={shared.pill} aria-pressed={on} aria-keyshortcuts="M" onClick={onClick}>
        <svg className={styles.icon} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
          <path className={styles.horn} d="M3 7.6h2.9L10.2 4v12l-4.3-3.6H3z" />
          {on ? <path d="M13 7.4a3.7 3.7 0 0 1 0 5.2M15.3 5.1a7 7 0 0 1 0 9.8" /> : <path d="m13.2 7.8 4.4 4.4m0-4.4-4.4 4.4" />}
        </svg>
        Sound
        <kbd aria-hidden="true">M</kbd>
      </button>
      <span className={styles.spoken} role="status">
        {spoken}
      </span>
    </>
  );
}
