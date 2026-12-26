import React, { useEffect, useRef, useState, type JSX } from "react";
import styles from "../styles.module.css";

type LoadingNewsProps = {
  /** Share of the files that have arrived, 0 to 1. */
  progress: number;
  /** The Enter button works. */
  ready: boolean;
};

/** A start that is over sooner than this needs no word about its beginning, ms. */
const BEGINS = 400;
/** The steps between, in percent, and the least time from one word to the next, so that they never queue up, ms. */
const STEP = 25;
const LAST_STEP = 75;
const APART = 2500;

/** Says to a screen reader what the loading button shows: the start, the end and a few steps between. */
export default function LoadingNews({ progress, ready }: LoadingNewsProps): JSX.Element {
  const [news, setNews] = useState("");
  const said = useRef({ step: 0, at: Infinity });

  // The region stands in the page before its first words, or a screen reader stays silent.
  useEffect(() => {
    if (ready) return;
    const id = window.setTimeout(() => {
      said.current.at = performance.now();
      setNews("Loading the studio.");
    }, BEGINS);
    return () => window.clearTimeout(id);
  }, [ready]);

  useEffect(() => {
    if (ready) {
      setNews("The studio is ready. The Enter button starts the flight.");
      return;
    }
    const step = Math.min(LAST_STEP, Math.floor((progress * 100) / STEP) * STEP);
    const now = performance.now();
    if (step <= said.current.step || now - said.current.at < APART) return;
    said.current = { step, at: now };
    setNews(`${step} percent loaded.`);
  }, [progress, ready]);

  return (
    <p className={styles.spoken} role="status">
      {news}
    </p>
  );
}
