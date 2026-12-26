import React, { useEffect, useRef, useState, type JSX } from "react";
import styles from "../styles.module.css";

type LoadingNewsProps = {
  progress: number;
  ready: boolean;
};

const BEGINS = 400;
const STEP = 25;
const LAST_STEP = 75;
const APART = 2500;

export default function LoadingNews({ progress, ready }: LoadingNewsProps): JSX.Element {
  const [news, setNews] = useState("");
  const said = useRef({ step: 0, at: Infinity });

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
