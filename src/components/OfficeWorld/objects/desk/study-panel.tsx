import React, { type ComponentType, type JSX } from "react";
import useBaseUrl from "@docusaurus/useBaseUrl";
import { useCalUrl } from "@site/src/components/BookCta/landing-campaign";
import { getCaseStudy, type CaseSlug } from "@site/src/components/CaseStudy/registry";
import { BOOKING } from "@site/src/data/card-contact";
import { PanelActions, PanelHeading, PanelLink, PanelText, PanelTitle } from "../../ui/panel-kit";
import type { PanelProps } from "../types";
import styles from "./desk-panels.module.css";

/** The panel of one case study binder. */
export function studyPanel(slug: CaseSlug): ComponentType<PanelProps> {
  const study = getCaseStudy(slug);
  return function StudyPanel(): JSX.Element {
    const bookHref = useCalUrl("office");
    const { logo } = study;
    return (
      <>
        <PanelTitle note={study.engagement}>{study.client}</PanelTitle>
        <p className={styles.plate} data-wide={logo.wide}>
          <img src={useBaseUrl(logo.src)} width={logo.width} height={logo.height} alt="" />
        </p>
        <PanelHeading>{study.headline}</PanelHeading>
        <p className={styles.figure}>
          <strong>{study.numeral}</strong> {study.numeralLabel}
        </p>
        <PanelText>{study.outcome}</PanelText>
        <PanelActions>
          <PanelLink to={study.path} strong>
            Read full {study.client} case study
          </PanelLink>
          <PanelLink href={bookHref}>{BOOKING.label}</PanelLink>
        </PanelActions>
      </>
    );
  };
}
