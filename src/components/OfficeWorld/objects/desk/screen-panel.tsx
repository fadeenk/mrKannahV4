import React, { useEffect, useRef, useState, type JSX, type KeyboardEvent } from "react";
import Link from "@docusaurus/Link";
import useBaseUrl from "@docusaurus/useBaseUrl";
import { useCalUrl } from "@site/src/components/BookCta/landing-campaign";
import {
  ABOUT_CHAPTERS,
  MONITOR_APPS,
  getTrackStats,
  yearsBuildingSoftware,
  type MonitorAppId,
  type MonitorAppItem,
} from "@site/src/data/office";
import type { ProjectFact } from "@site/src/data/showcase";
import {
  PanelActions,
  PanelButton,
  PanelFacts,
  PanelHeading,
  PanelLink,
  PanelList,
  PanelText,
  PanelTitle,
  PanelVideo,
} from "../../ui/panel-kit";
import type { PanelProps } from "../types";
import { filmPlays } from "./film-plays";
import { recording } from "./recording";
import styles from "./desk-panels.module.css";

type AppProps = { app: MonitorAppItem };

/** Keys that a player uses must not fly the drone. Escape still closes the panel. */
function keepKeys(event: KeyboardEvent): void {
  if (event.key === " " || event.key.startsWith("Arrow")) event.stopPropagation();
}

/** The recording; the display in the world shows the same frames. */
function Recording({ app }: AppProps): JSX.Element | null {
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const player = frame.current?.querySelector("video") ?? null;
    if (player) player.dataset.app = app.id;
    recording.player = player;
    return () => {
      recording.player = null;
    };
  }, [app.id]);
  if (!app.recording) return null;
  const { src, poster, label } = app.recording;
  return (
    <div ref={frame} onKeyDown={keepKeys}>
      <PanelVideo src={src} poster={poster} label={label} />
    </div>
  );
}

function YouTube({ app }: AppProps): JSX.Element | null {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    filmPlays.write(playing);
    return () => filmPlays.write(false);
  }, [playing]);
  const poster = useBaseUrl(app.youtubePoster ?? "");
  if (!app.youtubeId) return null;
  if (playing) {
    return (
      <iframe
        className={styles.film}
        src={`https://www.youtube-nocookie.com/embed/${app.youtubeId}?autoplay=1`}
        title="MeetingHero.ai product demo"
        allow="autoplay; encrypted-media; picture-in-picture"
        allowFullScreen
      />
    );
  }
  return (
    <button type="button" className={styles.film} aria-label="Play MeetingHero.ai demo" onClick={() => setPlaying(true)}>
      <img src={poster} alt="" />
      <span className={styles.play} aria-hidden="true" />
    </button>
  );
}

function FactValue({ fact }: { fact: ProjectFact }): JSX.Element {
  const { value, href, rest } = fact;
  let shown = <>{value}</>;
  if (href?.startsWith("/")) shown = <Link to={href} className={styles.inline}>{value}</Link>;
  else if (href) {
    shown = (
      <a href={href} target="_blank" rel="noopener noreferrer" className={styles.inline}>
        {value}
      </a>
    );
  }
  return (
    <>
      {shown}
      {rest ? ` ${rest}` : null}
    </>
  );
}

function Project({ app }: AppProps): JSX.Element | null {
  const { project } = app;
  if (!project) return null;
  return (
    <>
      <PanelHeading>{app.label}</PanelHeading>
      <Recording app={app} />
      <YouTube app={app} />
      <PanelText>{project.summary}</PanelText>
      <ul className={styles.tags}>
        {project.when.map((when) => (
          <li key={when}>{when}</li>
        ))}
      </ul>
      <PanelFacts
        facts={project.facts.slice(0, 3).map((fact) => ({ label: fact.label, value: <FactValue fact={fact} /> }))}
      />
      <PanelActions>
        <PanelLink to={project.path} strong>
          Open write-up →
        </PanelLink>
        <PanelLink to="/showcase">All showcase</PanelLink>
      </PanelActions>
    </>
  );
}

function Calendar({ app }: AppProps): JSX.Element {
  const bookHref = useCalUrl("office");
  return (
    <>
      <PanelHeading>{app.label}</PanelHeading>
      <iframe
        className={styles.scheduler}
        src={`${bookHref}&embed=inline`}
        title="Book a 30-minute call with Fadee Kannah"
      />
      <PanelActions>
        <PanelLink href={bookHref}>Open in new tab ↗</PanelLink>
      </PanelActions>
    </>
  );
}

type AboutProps = AppProps & Pick<PanelProps, "act"> & { onBook: () => void };

function About({ app, act, onBook }: AboutProps): JSX.Element {
  const stats = getTrackStats(yearsBuildingSoftware(new Date()));
  return (
    <>
      <ul className={styles.stats}>
        {stats.map(({ value, label, targetZone }) => {
          const text = (
            <>
              <strong>{value}</strong>
              <span>{label}</span>
            </>
          );
          // On this display already, so there is nowhere to go.
          const away = targetZone && targetZone !== "apps" ? targetZone : null;
          return (
            <li key={label}>
              {away ? (
                <button type="button" onClick={() => act(`place:${away}`)}>
                  {text}
                </button>
              ) : (
                <div>{text}</div>
              )}
            </li>
          );
        })}
      </ul>
      <PanelHeading>{app.label}</PanelHeading>
      <PanelList>
        {ABOUT_CHAPTERS.map(({ when, title, summary }) => (
          <li key={title}>
            <strong className={styles.chapter}>{title}</strong>
            <span className={styles.when}>{when}</span>
            {summary}
          </li>
        ))}
      </PanelList>
      <PanelActions>
        <PanelLink to="/about" strong>
          Read full /about story →
        </PanelLink>
        <PanelButton onClick={onBook}>Book a 30-min call</PanelButton>
      </PanelActions>
    </>
  );
}

/** The desk display: its apps, each with what it shows in /office. */
export default function ScreenPanel({ act }: PanelProps): JSX.Element {
  const [open, setOpen] = useState<MonitorAppId>("about");
  const app = MONITOR_APPS.find((a) => a.id === open) ?? MONITOR_APPS[0];
  const choose = (id: MonitorAppId): void => {
    setOpen(id);
    act(`app:${id}`);
  };

  return (
    <>
      <PanelTitle>Mr. Kannah OS</PanelTitle>
      <nav aria-label="Computer applications">
        <ul className={styles.apps}>
          {MONITOR_APPS.map(({ id, shortLabel }) => (
            <li key={id}>
              <button type="button" aria-current={id === app.id ? "true" : undefined} onClick={() => choose(id)}>
                {shortLabel}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      {app.id === "about" ? <About app={app} act={act} onBook={() => choose("calendar")} /> : null}
      {app.id === "calendar" ? <Calendar app={app} /> : null}
      {app.project ? <Project key={app.id} app={app} /> : null}
    </>
  );
}
