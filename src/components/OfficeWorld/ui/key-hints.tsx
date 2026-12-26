import React, { type JSX } from "react";
import useTouch from "./use-touch";
import styles from "../styles.module.css";

type Hint = { keys: readonly string[]; does: string };

const KEYS: readonly Hint[] = [
  { keys: ["W", "A", "S", "D"], does: "Fly" },
  { keys: ["Mouse"], does: "Look around" },
  { keys: ["Space", "C"], does: "Up and down" },
  { keys: ["Shift"], does: "Boost" },
  { keys: ["E"], does: "Use what glows" },
  { keys: ["Z", "X"], does: "Last or next in a row" },
  { keys: ["1–8"], does: "Fly to a place, or home to the balcony" },
  { keys: ["Click"], does: "Kick the ball" },
  { keys: ["F"], does: "Light on or off" },
  { keys: ["M"], does: "Sound on or off" },
  { keys: ["R"], does: "Start again" },
];

const FINGERS: readonly Hint[] = [
  { keys: ["Left thumb"], does: "Fly" },
  { keys: ["Right thumb"], does: "Look around" },
  { keys: ["Tap"], does: "Kick the ball, use what glows" },
];

/** How to fly, for the keyboard and mouse or for fingers. */
export default function KeyHints(): JSX.Element {
  const touch = useTouch();
  return (
    <ul className={styles.keys} data-touch={touch}>
      {(touch ? FINGERS : KEYS).map(({ keys, does }) => (
        <li key={does}>
          <span className={styles.caps}>
            {keys.map((k) => (
              <kbd key={k}>{k}</kbd>
            ))}
          </span>
          {does}
        </li>
      ))}
    </ul>
  );
}
