import React, { type JSX } from "react";
import { PanelActions, PanelLink, PanelText, PanelTitle } from "../../ui/panel-kit";
import Film from "../play/film";
import playStyles from "../play/panels.module.css";
import type { PanelProps } from "../types";

/** The title, the date, the length and what it is about are the video's own page, read on 2026-12-24. */
const VIDEO = "QhwqGWq72rc";
const TITLE = "Advance with Arkus: Fadee Kannah | How does your phone know the time?";

/** The video on the screen under the ON AIR sign. */
export default function VideoPanel({ calm }: PanelProps): JSX.Element {
  return (
    <>
      <PanelTitle note="ArkusNexus on YouTube, June 1, 2023">{TITLE}</PanelTitle>
      <PanelText>
        A 22-minute video about the technology behind timekeeping in mobile devices, time synchronization and GPS.
      </PanelText>
      <PanelActions>
        <PanelLink href={`https://www.youtube.com/watch?v=${VIDEO}`}>
          Watch on YouTube
          <span className={playStyles.srOnly}> (opens in a new tab)</span>
        </PanelLink>
      </PanelActions>
      <Film video={VIDEO} title={TITLE} calm={calm} />
    </>
  );
}
