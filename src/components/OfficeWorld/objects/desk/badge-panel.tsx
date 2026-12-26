import React, { useMemo, useState, type JSX } from "react";
import useBaseUrl from "@docusaurus/useBaseUrl";
import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import { useCalUrl } from "@site/src/components/BookCta/landing-campaign";
import ShareButton from "@site/src/components/ShareButton";
import {
  BOOKING,
  CARD_NAME,
  CARD_ROLE,
  EMAIL,
  PERSONAL_PROFILES,
  PHONE,
  VCARD_HREF,
  WEBSITE,
  WORK_PROFILES,
} from "@site/src/data/card-contact";
import { CARD_LINE, CARD_PHOTO_SRC, CARD_QR_CAPTION, CARD_QR_SRC, cardShareData } from "@site/src/lib/contact-actions";
import { PanelActions, PanelButton, PanelFacts, PanelLink, PanelTitle } from "../../ui/panel-kit";
import kit from "../../ui/panel-kit.module.css";
import { useCell } from "../play/cell";
import type { PanelProps } from "../types";
import { BADGE_STEP, badgeSide } from "./badge-side";
import styles from "./desk-panels.module.css";

const LINKS = [
  ...WORK_PROFILES.map(({ label, href }) => ({ label, href })),
  { label: WEBSITE.display, href: WEBSITE.href },
  ...PERSONAL_PROFILES.map(({ label, href }) => ({ label, href })),
];

/** The badge on the lanyard: every contact action of /card. */
export default function BadgePanel({ act }: PanelProps): JSX.Element {
  const { siteConfig } = useDocusaurusContext();
  const share = useMemo(() => cardShareData(siteConfig.url), [siteConfig.url]);
  const bookHref = useCalUrl("office");
  const side = useCell(badgeSide);
  /** The badge still hangs on its hook while its reaction loads, or when it failed: then the panel turns alone. */
  const [turned, setTurned] = useState(false);
  const code = side === "hangs" ? turned : side === "code";
  const turn = (): void => {
    if (side === "hangs") setTurned(!turned);
    // A reaction that comes later catches up with these, so that the badge shows the same side.
    act("turn");
  };

  return (
    <>
      <div className={styles.holder}>
        <img src={useBaseUrl(CARD_PHOTO_SRC)} alt="" width={72} height={72} />
        <PanelTitle note={CARD_ROLE}>{CARD_NAME}</PanelTitle>
      </div>
      <p className={styles.meta}>{CARD_LINE}</p>
      <PanelFacts
        facts={[PHONE, EMAIL].map(({ label, display, href }) => ({
          label,
          value: (
            <a href={href} className={styles.inline}>
              {display}
            </a>
          ),
        }))}
      />
      <PanelActions>
        {/* No `download` attribute, as on /card: iOS Safari opens Add to Contacts. */}
        <a href={VCARD_HREF} className={kit.strong}>
          Save contact
        </a>
        <PanelLink href={bookHref}>{BOOKING.label}</PanelLink>
        <ShareButton {...share} className={`${kit.button} ${styles.share}`} />
      </PanelActions>
      <PanelActions>
        {LINKS.map(({ label, href }) => (
          <PanelLink key={label} href={href}>
            {label}
          </PanelLink>
        ))}
      </PanelActions>
      <PanelActions>
        <PanelButton onClick={turn}>{BADGE_STEP[code ? "code" : "front"]}</PanelButton>
      </PanelActions>
      {code ? (
        <figure className={styles.code}>
          <img src={CARD_QR_SRC} alt="" width={168} height={168} />
          <figcaption>{CARD_QR_CAPTION}</figcaption>
        </figure>
      ) : null}
    </>
  );
}
