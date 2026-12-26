import React, { type ComponentType, type JSX, type ReactNode } from "react";
import Link from "@docusaurus/Link";
import { useCalUrl } from "@site/src/components/BookCta/landing-campaign";
import { BOOKING } from "@site/src/data/card-contact";
import { OFFICE_ENGAGEMENTS, type OfficeEngagement } from "@site/src/data/office";
import { PanelActions, PanelButton, PanelFacts, PanelLink, PanelText, PanelTitle } from "../../ui/panel-kit";
import type { PanelProps } from "../types";
import styles from "./desk-panels.module.css";

/** The panel of one engagement card: both of its sides. */
export function engagementPanel(id: OfficeEngagement["id"]): ComponentType<PanelProps> {
  const offer = OFFICE_ENGAGEMENTS.find((o) => o.id === id);
  if (!offer) throw new Error(`There is no engagement ${id}.`);
  const facts: { label: string; value: ReactNode }[] = [
    { label: "You get", value: offer.get },
    { label: "You need", value: offer.need },
    { label: offer.extraLabel, value: offer.extra },
  ];
  if (offer.proof) {
    const { client, href, note } = offer.proof;
    facts.push({
      label: "Proof",
      value: (
        <>
          <Link to={href} className={styles.inline}>
            {client}
          </Link>{" "}
          — {note}
        </>
      ),
    });
  }

  return function EngagementPanel({ act }: PanelProps): JSX.Element {
    const bookHref = useCalUrl("office");
    return (
      <>
        <PanelTitle
          note={
            <>
              Ways to Work
              {offer.highlight ? <span className={styles.tag}>Start here</span> : null}
            </>
          }
        >
          {offer.title}
        </PanelTitle>
        <p className={styles.meta}>{offer.meta}</p>
        <PanelText>{offer.blurb}</PanelText>
        <PanelFacts facts={facts} />
        <PanelActions>
          <PanelLink href={bookHref} strong>
            {BOOKING.label}
          </PanelLink>
          <PanelButton onClick={() => act("turn")}>Turn over</PanelButton>
        </PanelActions>
      </>
    );
  };
}
