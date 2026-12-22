import React, { useEffect, useRef, type JSX } from "react";
import styles from "./showcase-panel.module.css";
import type { ShowcaseFrame } from "./showcase-frames";

type ShowcasePanelProps = {
  frame: ShowcaseFrame;
  night: boolean;
  onClose: () => void;
};

/** The pulled-in frame's title, description and link, plus a close button. */
export default function ShowcasePanel({ frame, night, onClose }: ShowcasePanelProps): JSX.Element {
  const close = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  // Modal: focus moves in on open and returns to the opener (an "Open frame" button) on close.
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    close.current?.focus({ preventScroll: true });
    return () => {
      if (opener && opener !== document.body && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  const trapTab = (e: React.KeyboardEvent<HTMLElement>): void => {
    if (e.key !== "Tab" || !panel.current) return;
    const items = panel.current.querySelectorAll<HTMLElement>("button, a[href]");
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <aside
      ref={panel}
      onKeyDown={trapTab}
      className={styles.panel}
      data-night={night ? "true" : "false"}
      role="dialog"
      aria-modal="true"
      aria-label={frame.title}
    >
      <button ref={close} type="button" className={styles.close} onClick={onClose}>
        Close
      </button>
      <div className={styles.year}>{frame.year}</div>
      <h3 className={styles.title}>{frame.title}</h3>
      <p className={styles.text}>{frame.detail}</p>
      {frame.source ? (
        <a
          className={styles.link}
          href={frame.source.href}
          target="_blank"
          rel="noopener noreferrer"
        >
          {frame.source.label}
          <span aria-hidden="true">{"\u2197\uFE0E"}</span>
          <span className={styles.srOnly}> (opens in a new tab)</span>
        </a>
      ) : null}
    </aside>
  );
}
