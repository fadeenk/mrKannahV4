import React, { type JSX } from "react";
import { FAVORITE_BOARD_GAMES } from "@site/src/data/office";
import { PanelActions, PanelButton, PanelHeading, PanelList, PanelText, PanelTitle } from "../../ui/panel-kit";
import type { PanelProps } from "../types";
import { useCell } from "./cell";
import styles from "./panels.module.css";
import { hauntRoll } from "./state";

/** The haunt that the die on the shelf just picked, and the favourite board games. */
export default function GamesPanel({ act }: PanelProps): JSX.Element {
  const roll = useCell(hauntRoll);
  const landed = roll !== null && roll.value !== null;
  return (
    <>
      <PanelTitle>Board games</PanelTitle>
      <p role="status" aria-live="polite" className={styles.srOnly}>
        {landed
          ? `Roll ${roll.value}. Haunt ${roll.haunt.number}: ${roll.haunt.name}. ${roll.haunt.premise}`
          : "Rolling the die."}
      </p>
      <PanelHeading>Haunt die</PanelHeading>
      <div className={styles.result}>
        {landed ? (
          <>
            <p className={styles.chips}>
              <span>Roll {roll.value} of 6</span>
              <span>Haunt {roll.haunt.number}</span>
            </p>
            <h4 className={styles.haunt}>{roll.haunt.name}</h4>
            <PanelText>{roll.haunt.premise}</PanelText>
          </>
        ) : (
          <>
            <h4 className={styles.haunt}>Rolling the die…</h4>
            <PanelText>The die is tumbling across the credenza shelf…</PanelText>
          </>
        )}
      </div>
      <PanelActions>
        <PanelButton strong onClick={() => act("roll")}>
          Roll again
        </PanelButton>
      </PanelActions>
      <PanelHeading>My favorite board games</PanelHeading>
      <PanelList>
        {FAVORITE_BOARD_GAMES.map((game) => (
          <li key={game}>{game}</li>
        ))}
      </PanelList>
    </>
  );
}
