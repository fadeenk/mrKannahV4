import React, { type JSX } from "react";
import podcasts from "@site/src/data/podcasts.json";
import { PanelActions, PanelHeading, PanelLink, PanelTitle } from "../../ui/panel-kit";
import styles from "./back-panels.module.css";

type Podcast = (typeof podcasts)[number];

function List({ of, about }: { of: readonly Podcast[]; about: boolean }): JSX.Element {
  return (
    <ul className={styles.links}>
      {of.map((p) => (
        <li key={p.url}>
          <a href={p.url} target="_blank" rel="noopener noreferrer">
            {p.name}
            {about ? <small>{p.description}</small> : null}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The list of /podcasts: his favorites with his words on them, then the names of the rest that he listens to. */
export default function PodcastsPanel(): JSX.Element {
  const active = podcasts.filter((p) => p.state === "active");
  return (
    <>
      <PanelTitle note="A tracked list of podcasts I listen to or have listened to.">Podcasts</PanelTitle>
      <PanelActions>
        <PanelLink to="/podcasts" strong>
          See all {podcasts.length} podcasts
        </PanelLink>
      </PanelActions>
      <PanelHeading>Favorites</PanelHeading>
      <List of={active.filter((p) => p.isFavorite)} about />
      <PanelHeading>Also active</PanelHeading>
      <List of={active.filter((p) => !p.isFavorite)} about={false} />
    </>
  );
}
