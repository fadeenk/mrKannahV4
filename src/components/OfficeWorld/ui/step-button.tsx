import React, { type JSX } from "react";
import styles from "./step-button.module.css";

type StepButtonProps = {
  by: 1 | -1;
  disabled?: boolean;
  inPanel?: boolean;
  onClick: () => void;
};

export default function StepButton({ by, disabled, inPanel = false, onClick }: StepButtonProps): JSX.Element {
  return (
    <button
      type="button"
      className={styles.step}
      aria-label={by === 1 ? "Next one" : "Previous one"}
      aria-keyshortcuts={by === 1 ? "X" : "Z"}
      tabIndex={inPanel ? undefined : -1}
      disabled={disabled}
      onClick={onClick}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={by === 1 ? "M9.5 6l6 6-6 6" : "M14.5 6l-6 6 6 6"} />
      </svg>
    </button>
  );
}
