import React, { type JSX } from "react";
import useBaseUrl from "@docusaurus/useBaseUrl";
import { PanelActions, PanelImage, PanelLink, PanelText, PanelTitle } from "../../ui/panel-kit";
import { recognitionIn } from "./content";
import styles from "./panels.module.css";
import type { FrameId } from "./places";

/** One framed recognition: its picture, what it was, and where to check it. */
function FramePanel({ frame }: { frame: FrameId }): JSX.Element {
  const { year, title, detail, source, image } = recognitionIn(frame);
  const picture = useBaseUrl(image?.src ?? "");
  const newTab = <span className={styles.srOnly}> (opens in a new tab)</span>;
  return (
    <>
      <PanelTitle note={year}>{title}</PanelTitle>
      <PanelText>{detail}</PanelText>
      <PanelActions>
        {source ? (
          <PanelLink href={source.href} strong>
            {source.label}
            {newTab}
          </PanelLink>
        ) : null}
        {image ? (
          <PanelLink href={picture}>
            Open the full picture
            {newTab}
          </PanelLink>
        ) : null}
      </PanelActions>
      {image ? <PanelImage src={image.src} alt={image.alt} /> : null}
    </>
  );
}

// One component per frame: an object's panel is not told which object it belongs to.
export const PatentSound = (): JSX.Element => <FramePanel frame="patent_sound" />;
export const PatentMeeting = (): JSX.Element => <FramePanel frame="patent_meeting" />;
export const TechAlley = (): JSX.Element => <FramePanel frame="techalley" />;
export const TechCrunch = (): JSX.Element => <FramePanel frame="techcrunch" />;
export const CoolCompanies = (): JSX.Element => <FramePanel frame="coolcompanies" />;
