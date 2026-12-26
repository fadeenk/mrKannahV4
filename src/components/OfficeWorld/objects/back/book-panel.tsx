import React, { useState, type ComponentType, type JSX } from "react";
import type { ShelfBook } from "@site/src/data/bookshelf";
import { PanelActions, PanelButton, PanelLink, PanelTitle } from "../../ui/panel-kit";
import StepButton from "../../ui/step-button";
import type { PanelProps } from "../types";

/** The panel of one book: what it is, and the way to his notes when he wrote some. Never an opinion of ours. */
export function bookPanel({ title, author, notes }: ShelfBook): ComponentType<PanelProps> {
  return function BookPanel({ act }: PanelProps): JSX.Element {
    const [spine, setSpine] = useState(false);
    const turn = (): void => {
      act(spine ? "cover" : "spine");
      setSpine(!spine);
    };
    return (
      <>
        <PanelTitle note={author}>{title}</PanelTitle>
        <PanelActions>
          {notes ? (
            <PanelLink to={notes} strong>
              Read my notes
            </PanelLink>
          ) : null}
          <PanelButton onClick={turn}>{spine ? "Show the cover" : "Show the spine"}</PanelButton>
        </PanelActions>
        {/* A row of its own, so that the arrows stay in their place from book to book. */}
        <PanelActions>
          <StepButton by={-1} inPanel onClick={() => act("previous")} />
          <PanelButton onClick={() => act("all")}>All books</PanelButton>
          <StepButton by={1} inPanel onClick={() => act("next")} />
        </PanelActions>
      </>
    );
  };
}
