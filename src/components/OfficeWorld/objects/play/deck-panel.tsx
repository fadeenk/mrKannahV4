import React, { type JSX } from "react";
import { PanelActions, PanelButton, PanelLink, PanelText, PanelTitle, PanelVideo } from "../../ui/panel-kit";
import useTouch from "../../ui/use-touch";
import type { PanelProps } from "../types";
import { useCell } from "./cell";
import { playgroundItem } from "./content";
import own from "./deck-panel.module.css";
import { deckPlays } from "./deck-plays";
import styles from "./panels.module.css";

/** The DJ request app, with its recording, and the switch of the deck itself. */
export default function DeckPanel({ act }: PanelProps): JSX.Element {
  const item = playgroundItem("dj");
  const plays = useCell(deckPlays);
  const touch = useTouch();
  const stop = touch ? "Tap the deck again to stop it." : "Press E at the deck to stop it, or M to turn all sound off.";
  return (
    <>
      <PanelTitle note={item.category}>DJ Deck</PanelTitle>
      <PanelText>{item.description}</PanelText>
      <div className={own.state} role="status" data-on={plays}>
        <span className={own.bars} aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        <span>
          <strong>{plays ? "The deck is playing." : "The deck is off."}</strong>
          {plays ? ` It plays on while you fly. ${stop}` : null}
        </span>
      </div>
      <PanelActions>
        <PanelButton strong onClick={() => act(plays ? "stop" : "play")}>
          {plays ? "Stop the deck" : "Play the deck"}
        </PanelButton>
        {item.internalLink ? <PanelLink to={item.internalLink.to}>{item.internalLink.label}</PanelLink> : null}
      </PanelActions>
      {item.videoSrc ? (
        <div className={styles.phone}>
          <PanelVideo src={item.videoSrc} poster={item.videoPoster} label="Recording of the DJ request app" />
        </div>
      ) : null}
    </>
  );
}
