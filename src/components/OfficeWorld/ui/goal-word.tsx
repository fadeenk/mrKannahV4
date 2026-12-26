import React, { useEffect, useState, type JSX } from "react";
import { PARTY_AT } from "../sim/goal.ts";
import styles from "../styles.module.css";
import type { WorldLink } from "./types";
import useSignal from "./use-signal";

type GoalWordProps = {
  link: WorldLink;
  goals: number;
  /** A goal has just counted. */
  cheer: boolean;
};

/** How long the word of the party stays: less than the party, so that the room has the last seconds for itself. */
const PARTY_MS = 5200;
const PARTY_WORD = `${PARTY_AT} goals!`;
const TROPHY_STANDS = "The crowd cheers. A gold trophy stands beside the goal now.";

/** The large word over the view after a goal. The party has its own, which comes again when the party had to wait. */
export default function GoalWord({ link, goals, cheer }: GoalWordProps): JSX.Element {
  const party = useSignal(link.signals, "party", false);
  const [loud, setLoud] = useState(false);
  const [told, setTold] = useState(false);
  useEffect(() => {
    setLoud(party);
    if (!party) return;
    setTold(true);
    const id = window.setTimeout(() => setLoud(false), PARTY_MS);
    return () => window.clearTimeout(id);
  }, [party]);

  const fifth = loud || goals === PARTY_AT;
  return (
    <>
      {/* The counter tells the number of goals to a screen reader, so the word itself stays silent. */}
      <p className={styles.spoken} role="status">
        {told ? TROPHY_STANDS : null}
      </p>
      {cheer || loud ? (
        <p className={styles.goal} data-party={fifth} aria-hidden="true">
          {fifth ? PARTY_WORD : "Goal"}
        </p>
      ) : null}
    </>
  );
}
