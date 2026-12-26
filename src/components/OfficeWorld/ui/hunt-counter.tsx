import React, { useEffect, useState, type JSX } from "react";
import { doorBall } from "../hunt/door.ts";
import type { UiProps } from "./types";
import styles from "./hunt-counter.module.css";

const ALL = [1, 2, 3, 4, 5, 6, 7] as const;
const NAMES = ["one", "two", "three", "four", "five", "six", "seven"] as const;
const CHEER_MS = 2200;
/** What a screen reader says of the ball behind the tiny door. */
const DOOR_BALL = {
  inside: null,
  rolls: "A Dragon Ball rolls out of the tiny door and across the balcony. Fly to it.",
  lies: "A Dragon Ball lies on the balcony near the tiny door. Fly to it.",
} as const;

/** How many of the seven Dragon Balls the visitor has found. It shows nothing before the first find. */
export default function HuntCounter({ link: { signals } }: UiProps): JSX.Element {
  const [found, setFound] = useState<readonly number[]>([]);
  const [cheer, setCheer] = useState(false);
  /** What a screen reader says: the last thing that happened. */
  const [words, setWords] = useState("");

  useEffect(() => {
    const stops = [
      signals.on("found", ({ stars, total }) => {
        setFound((before) => (before.includes(stars) ? before : [...before, stars]));
        setWords(
          `You found the ${NAMES[stars - 1]}-star Dragon Ball. ${total} of ${ALL.length}.` +
            (total === ALL.length ? " Look out of the window." : ""),
        );
      }),
      doorBall.listen(() => setWords((before) => DOOR_BALL[doorBall.read()] ?? before)),
    ];
    return () => stops.forEach((stop) => stop());
  }, [signals]);
  useEffect(() => {
    if (found.length === 0) return;
    setCheer(true);
    const id = window.setTimeout(() => setCheer(false), CHEER_MS);
    return () => window.clearTimeout(id);
  }, [found.length]);

  const last = found[found.length - 1];
  return (
    <>
      {/* The live region stands in the page before its first words, or a screen reader stays silent. */}
      <p className={styles.spoken} role="status">
        {words}
      </p>
      {last ? (
        <p className={styles.counter} data-cheer={cheer} aria-hidden="true">
          <span className={styles.balls}>
            {ALL.map((stars) => (
              <span key={stars} className={styles.ball} data-found={found.includes(stars)} data-last={cheer && stars === last} />
            ))}
          </span>
          {found.length === ALL.length ? "Look out of the window" : `${found.length} of ${ALL.length}`}
        </p>
      ) : null}
    </>
  );
}
