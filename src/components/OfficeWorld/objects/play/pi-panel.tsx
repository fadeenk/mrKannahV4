import React, { type JSX } from "react";
import { PanelActions, PanelLink, PanelText, PanelTitle } from "../../ui/panel-kit";
import type { PanelProps } from "../types";
import { playgroundItem } from "./content";
import Film from "./film";
import styles from "./panels.module.css";

/** YouTube's own title of the video (src/components/OfficeScene/diegetic/playground-panels.tsx). */
const VIDEO_TITLE = "Wireless Arduino LED Piano";

/** The Arduino and Raspberry Pi projects. */
export default function PiPanel({ calm }: PanelProps): JSX.Element {
  const item = playgroundItem("arduino");
  const video = item.externalLink ? new URL(item.externalLink.href).searchParams.get("v") : null;
  return (
    <>
      <PanelTitle note={item.category}>{item.title}</PanelTitle>
      <PanelText>{item.description}</PanelText>
      <PanelActions>
        {item.externalLink ? (
          <PanelLink href={item.externalLink.href}>
            Watch on YouTube
            <span className={styles.srOnly}> (opens in a new tab)</span>
          </PanelLink>
        ) : null}
        {item.internalLink ? <PanelLink to={item.internalLink.to}>{item.internalLink.label}</PanelLink> : null}
      </PanelActions>
      {video ? <Film video={video} title={VIDEO_TITLE} calm={calm} /> : null}
    </>
  );
}
