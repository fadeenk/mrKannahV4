import React, { useEffect, useRef, type JSX } from "react";
import { useCell } from "../objects/play/cell";
import { SHOW_LASTS } from "../show/show-lasts.ts";
import { forgetShow, showDark, showNews, type ShowNews as News } from "../show/show-now";
import { overlayOf } from "../use/overlay.ts";
import type { UiProps } from "./types";
import useSignal from "./use-signal";
import useTouch from "./use-touch";
import styles from "./show-news.module.css";

export const NO_SHOW: Partial<Record<News, string>> = {
  comes: "The fountain show is on its way.",
  lost: "The fountain show did not load. Reload the page to try again.",
  refused: "The dragon is out. The fountains wait until it has gone.",
};

const OVER = "The fountain show is over. You are at the balcony again.";
const WORDS: Partial<Record<News, string>> = {
  ...NO_SHOW,
  plays: `The fountain show plays for ${SHOW_LASTS.show} seconds.`,
  calm: `The fountains rise and fall slowly for ${SHOW_LASTS.calm} seconds.`,
  over: OVER,
  flown: OVER,
};

export default function ShowNews({ link: { signals } }: UiProps): JSX.Element {
  const plays = useSignal(signals, "show", false);
  const news = useCell(showNews);
  const dark = useCell(showDark);
  const touch = useTouch();
  const end = useRef<HTMLButtonElement>(null);
  const byMouse = useRef(false);

  useEffect(() => {
    const stop = new AbortController();
    const options = { signal: stop.signal, capture: true };
    window.addEventListener("pointerdown", (e) => (byMouse.current = e.pointerType === "mouse"), options);
    window.addEventListener("keydown", () => (byMouse.current = false), options);
    return () => stop.abort();
  }, []);

  useEffect(() => {
    if (!plays) return;
    const overlay = overlayOf(signals);
    const was = byMouse.current ? null : (overlay.opener ?? document.activeElement);
    overlay.opener = null;
    if (!document.pointerLockElement) end.current?.focus({ preventScroll: true });
    return () => {
      const lost = document.activeElement === document.body || document.activeElement === null;
      if (!lost || byMouse.current || showNews.read() === "flown") return;
      if (was instanceof HTMLElement && was.isConnected && was !== document.body) was.focus({ preventScroll: true });
    };
  }, [signals, plays]);
  useEffect(() => forgetShow, []);

  const leave = news === "plays" || news === "calm" ? (touch ? "" : " Press Escape or a flight key to end it.") : "";
  return (
    <>
      <p className={styles.spoken} role="status">
        {WORDS[news]}
        {leave}
      </p>
      <div className={styles.dark} data-on={dark} aria-hidden="true" />
      {plays ? (
        <button ref={end} type="button" className={styles.end} onClick={() => signals.emit("askShow", false)}>
          End the show
          {touch ? null : <kbd>Esc</kbd>}
        </button>
      ) : null}
    </>
  );
}
