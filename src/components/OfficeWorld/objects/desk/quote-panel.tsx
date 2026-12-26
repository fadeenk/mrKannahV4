import React, { type ComponentType, type JSX } from "react";
import useBaseUrl from "@docusaurus/useBaseUrl";
import { PINNED_TESTIMONIALS } from "@site/src/data/office";
import { PanelActions, PanelButton, PanelQuote, PanelTitle } from "../../ui/panel-kit";
import type { PanelProps } from "../types";
import styles from "./desk-panels.module.css";

/** The panel of one pinned testimonial. */
export function quotePanel(name: string): ComponentType<PanelProps> {
  const person = PINNED_TESTIMONIALS.find((t) => t.name === name);
  if (!person) throw new Error(`There is no quote from ${name}.`);
  return function QuotePanel({ act }: PanelProps): JSX.Element {
    return (
      <>
        <PanelTitle>Quote from {person.name}</PanelTitle>
        <PanelQuote
          by={
            <span className={styles.person}>
              <img src={useBaseUrl(person.img)} alt="" width={56} height={56} />
              <span>
                <strong>{person.name}</strong>
                {person.title}
              </span>
            </span>
          }
        >
          “{person.description.trim()}”
        </PanelQuote>
        <PanelActions>
          <PanelButton onClick={() => act("turn")}>Turn over</PanelButton>
        </PanelActions>
      </>
    );
  };
}
