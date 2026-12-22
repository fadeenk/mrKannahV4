import React, { type JSX } from "react";
import { Html } from "@react-three/drei";
import { triggerHintPulse } from "./hint-pulse";
import listStyles from "./styles.module.css";

const ABOVE_ALL: [number, number] = [16777271, 16777271];

/** Keyboard and screen-reader twin of clicking empty space: lights every interactive object. */
export default function HintAction(): JSX.Element {
  return (
    <Html calculatePosition={(_, __, size) => [0, size.height]} zIndexRange={ABOVE_ALL}>
      <section className={listStyles.actions} aria-label="Interactive objects hint">
        <ul>
          <li>
            <button type="button" onClick={() => triggerHintPulse()}>
              Show what is interactive
            </button>
          </li>
        </ul>
      </section>
    </Html>
  );
}
