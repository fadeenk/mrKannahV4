import React, { useEffect, useRef, type JSX } from "react";
import { useCalUrl } from "@site/src/components/BookCta/landing-campaign";
import ShareButton from "@site/src/components/ShareButton";
import { CASE_STUDIES } from "@site/src/components/CaseStudy/registry";
import { BOOKING, EMAIL, PHONE, VCARD_HREF } from "@site/src/data/card-contact";
import type { OfficeZoneId } from "@site/src/data/office";
import type { ShareData } from "@site/src/lib/contact-actions";
import type { ActionRegistry } from "./actions";
import { PERSONAL_LINKS, WORK_LINKS } from "./badge-face";
import type { CardMode, DeskCard } from "./desk-cards";
import styles from "./styles.module.css";

type ActionListProps = {
  zone: OfficeZoneId;
  actions: ActionRegistry;
  cards: readonly DeskCard[];
  modes: Readonly<Record<string, CardMode>>;
  onToggleCard: (id: string) => void;
  onTurnCard: (id: string) => void;
  badgeFlipped: boolean;
  onFlipBadge: () => void;
  share: ShareData;
  onShareLabel: (label: string) => void;
};

/**
 * The DOM twin of every 3D control in the active zone. It is visually hidden until it holds
 * focus, then shows as a small panel. 3D buttons click these elements (ActionRegistry), so a
 * pointer and a keyboard run the same handler.
 */
export default function ActionList({
  zone,
  actions,
  cards,
  modes,
  onToggleCard,
  onTurnCard,
  badgeFlipped,
  onFlipBadge,
  share,
  onShareLabel,
}: ActionListProps): JSX.Element | null {
  const bookHref = useCalUrl("office");
  const shareWrap = useRef<HTMLSpanElement>(null);

  // Mirror ShareButton's label ("Share", "Copy link", "Link copied") onto the 3D button.
  useEffect(() => {
    const button = shareWrap.current?.querySelector("button");
    if (!button) return;
    const report = () => onShareLabel(button.textContent?.trim() || "Share");
    report();
    const observer = new MutationObserver(report);
    observer.observe(button, { subtree: true, childList: true, characterData: true });
    return () => observer.disconnect();
  }, [zone, onShareLabel]);

  const bookLink = (
    <a
      ref={actions.ref("book")}
      href={bookHref}
      target="_blank"
      rel="noopener noreferrer"
    >
      {BOOKING.label}
      <span className={styles.srOnly}> (opens in a new tab)</span>
    </a>
  );

  if (zone === "clients") {
    return (
      <section className={styles.actions} aria-label="Clients zone actions">
        <ul>
          {cards.map((card) => {
            const mode = modes[card.id] ?? "rest";
            const open = mode !== "rest";
            const isBinder = card.kind === "binder";
            return (
              <li key={card.id}>
                <button type="button" aria-expanded={open} onClick={() => onToggleCard(card.id)}>
                  {isBinder
                    ? open
                      ? `Close: ${card.label}`
                      : `Open: ${card.label}`
                    : open
                      ? `Put back: ${card.label}`
                      : `Pick up: ${card.label}`}
                </button>
                {open && !isBinder ? (
                  <button type="button" onClick={() => onTurnCard(card.id)}>
                    Turn over
                  </button>
                ) : null}
                {open ? <p>{card.summary}</p> : null}
              </li>
            );
          })}
          {CASE_STUDIES.map((study) => (
            <li key={study.slug}>
              <a ref={actions.ref(`case-${study.slug}`)} href={study.path}>
                Read full {study.client} case study
              </a>
            </li>
          ))}
          <li>{bookLink}</li>
        </ul>
      </section>
    );
  }

  if (zone === "contact") {
    return (
      <section className={styles.actions} aria-label="Contact badge actions">
        <ul>
          <li>
            <a ref={actions.ref("phone")} href={PHONE.href}>
              {PHONE.label}: {PHONE.display}
            </a>
          </li>
          <li>
            <a ref={actions.ref("email")} href={EMAIL.href}>
              {EMAIL.label}: {EMAIL.display}
            </a>
          </li>
          <li>
            {/* No `download` attribute, as on /card: iOS Safari opens Add to Contacts. */}
            <a ref={actions.ref("save")} href={VCARD_HREF}>
              Save contact
            </a>
          </li>
          <li>{bookLink}</li>
          <li>
            <span
              ref={(el) => {
                shareWrap.current = el;
                actions.ref("share")(el?.querySelector("button") ?? null);
              }}
            >
              <ShareButton {...share} />
            </span>
          </li>
          <li>
            <button type="button" aria-pressed={badgeFlipped} onClick={onFlipBadge}>
              {badgeFlipped ? "Back to contact details" : "Show QR code"}
            </button>
          </li>
          {[...WORK_LINKS, ...PERSONAL_LINKS].map((link) => (
            <li key={link.key}>
              <a ref={actions.ref(link.key)} href={link.href} target="_blank" rel="noopener noreferrer">
                {link.label}
                <span className={styles.srOnly}> (opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return null;
}
