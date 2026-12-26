import React, { type JSX } from "react";
import { BOOST_SECONDS } from "../objects/back/landing-plan.ts";
import { boostLeft } from "../objects/back/landing-state";
import { useCell } from "../objects/play/cell";
import useTouch from "./use-touch";
import styles from "./boost-pill.module.css";

/** How long the stronger boost from the landing pad lasts. ui/landing-news.tsx tells it to a screen reader. */
export default function BoostPill(): JSX.Element | null {
  const left = useCell(boostLeft);
  const touch = useTouch();
  if (left === 0) return null;
  return (
    <p className={styles.boost} data-ends={left <= 5} aria-hidden="true">
      <svg viewBox="0 0 36 36">
        <circle className={styles.track} cx="18" cy="18" r="16" />
        {/* It goes round in steps of a second, each drawn as one slow move to the next. */}
        <circle
          className={styles.rest}
          cx="18"
          cy="18"
          r="16"
          pathLength={BOOST_SECONDS}
          strokeDasharray={BOOST_SECONDS}
          strokeDashoffset={BOOST_SECONDS - left + 1}
        />
        <path d="M19 6.5 10.5 19.5H16L14.8 29.5 25 16H19z" />
      </svg>
      <span>
        <span className={styles.word}>Boost </span>
        <b>{left} s</b>
      </span>
      {touch ? null : <kbd>Shift</kbd>}
    </p>
  );
}
