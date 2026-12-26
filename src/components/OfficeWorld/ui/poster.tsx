import React, { useEffect, useId, useRef, useState, type JSX } from "react";
import Link from "@docusaurus/Link";
import useBaseUrl from "@docusaurus/useBaseUrl";
import { getTrackStats, OFFICE_ENGAGEMENTS, PLAYGROUND_ITEMS, yearsBuildingSoftware } from "@site/src/data/office";
import { PROJECTS } from "@site/src/data/showcase";
import type { StopReason } from "../scene/stage";
import shared from "../styles.module.css";
import styles from "./poster.module.css";

type PosterProps = {
  reason: StopReason | "slow";
  night: boolean;
  /** It takes the place of a world, or of one that was loading: it tells the visitor so and gets the focus. */
  arrives?: boolean;
};

/** `again`: a new start can help. */
const WORDS: Record<PosterProps["reason"], { title: string; text: string; again?: string }> = {
  unsupported: {
    title: "The 3D studio could not start here",
    text: "This browser has no working 3D graphics. The rest of the site works without them.",
  },
  slow: {
    title: "The 3D studio is too slow here",
    text: "This device draws it too slowly, so it stopped. The rest of the site works without it.",
  },
  load: {
    title: "The 3D studio did not load",
    text: "Check your connection, then try again. The rest of the site works without it.",
    again: "Try again",
  },
  stopped: {
    title: "The 3D studio stopped",
    text: "Something went wrong with its graphics. Start it again, or go on without it.",
    again: "Start again",
  },
};

const clients = OFFICE_ENGAGEMENTS.flatMap(({ proof }) => (proof ? [proof.client] : []));
const [{ value: years, label: yearsOf }] = getTrackStats(yearsBuildingSoftware(new Date()));

/** The pages behind the five shortcuts of the world, named as the pages name themselves. */
const PLACES = [
  { to: "/case-studies", label: "Case studies", hint: clients.join(" and ") },
  { to: "/showcase", label: "Showcase", hint: `${PROJECTS[0].rowTitle}, other projects, patents and press` },
  { to: "/about", label: "About", hint: `${years} ${yearsOf.toLowerCase()}` },
  { to: "/card", label: "Contact", hint: "Business card" },
  {
    to: PLAYGROUND_ITEMS.find((item) => item.id === "arduino")?.internalLink?.to ?? "/about",
    label: "Playground",
    hint: "Early code and electronics",
  },
] as const;

/** The page without the 3D world: a still of the studio from the drone, and the way to what the world shows. */
export default function Poster({ reason, night, arrives = false }: PosterProps): JSX.Element {
  const mode = night ? "night" : "day";
  const wide = useBaseUrl(`/office/still-${mode}-wide.webp`);
  const tall = useBaseUrl(`/office/still-${mode}-tall.webp`);
  const { title, text, again } = WORDS[reason];
  const card = useRef<HTMLDivElement>(null);
  const id = useId();
  const [aside, setAside] = useState(false);
  useEffect(() => {
    if (!arrives) return;
    const busy = document.activeElement !== null && document.activeElement !== document.body;
    // Somebody who is in the menu of the site keeps the focus there, and hears about it.
    if (busy) setAside(true);
    else card.current?.focus({ preventScroll: true });
  }, [arrives]);
  return (
    <div className={shared.root} data-poster={reason} data-mode={mode}>
      <picture className={styles.still}>
        <source media="(orientation: portrait)" srcSet={tall} />
        <img src={wide} alt="Fadee Kannah’s studio, seen from a small drone in the air." fetchPriority="high" />
      </picture>
      <div className={styles.over}>
        <p className={shared.spoken} role="status">
          {aside ? `${title}. ${text}` : ""}
        </p>
        <div
          ref={card}
          className={`${shared.welcome} ${styles.card}`}
          role={arrives ? "group" : again ? "alert" : undefined}
          aria-labelledby={arrives ? `${id}title` : undefined}
          aria-describedby={arrives ? `${id}text` : undefined}
          tabIndex={arrives ? -1 : undefined}
        >
          <h2 id={`${id}title`}>{title}</h2>
          <p id={`${id}text`}>{text}</p>
          <div className={styles.ways}>
            {again ? (
              <button type="button" className={shared.enter} onClick={() => window.location.reload()}>
                {again}
              </button>
            ) : null}
            <Link to="/" className={again ? styles.other : shared.enter}>
              Go to the main site
            </Link>
          </div>
        </div>
        <nav aria-label="Pages of the site">
          <ul className={styles.places}>
            {PLACES.map(({ to, label, hint }) => (
              <li key={label}>
                <Link to={to}>
                  <strong>{label}</strong>
                  <span>{hint}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
