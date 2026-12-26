import React, { useCallback, useEffect, useId, useMemo, useRef, useState, type JSX } from "react";
import Link from "@docusaurus/Link";
import SceneBoundary from "@site/src/components/OfficeScene/scene-boundary";
import type { WorldPart } from "@site/src/data/office-world";
import { PLACES } from "./objects/places.ts";
import { useCell } from "./objects/play/cell";
import type { Backend } from "./render/renderer";
import { openSkins } from "./scene/skins/unlock.ts";
import type { Stage, StopReason } from "./scene/stage";
import { createStick } from "./scene/stick";
import type { WorldUrls } from "./scene/world";
import { showNews } from "./show/show-now";
import { Signals, type Awaited } from "./sim/signals.ts";
import BoostPill from "./ui/boost-pill";
import GoalWord from "./ui/goal-word";
import HuntCounter from "./ui/hunt-counter";
import KeyHints from "./ui/key-hints";
import LandingNews from "./ui/landing-news";
import LoadingNews from "./ui/loading-news";
import ObjectPanel from "./ui/object-panel";
import PlacesBar from "./ui/places-bar";
import Poster from "./ui/poster";
import Prompt from "./ui/prompt";
import ShowNews, { NO_SHOW } from "./ui/show-news";
import SoundButton from "./ui/sound-button";
import TouchControls from "./ui/touch-controls";
import type { UiProps, WorldLink } from "./ui/types";
import useSignal from "./ui/use-signal";
import { overlayOf } from "./use/overlay.ts";
import WorldCanvas from "./world-canvas";
import styles from "./styles.module.css";

type OfficeWorldProps = {
  /** Every URL already through useBaseUrl. */
  urls: WorldUrls;
  creditsHref: string;
};

/** How long the key hints show, after Enter or H. */
const HINT_MS = 9000;
const GOAL_MS = 1900;
/** How long the page shows a line of news. */
const NEWS_MS = 9000;
const NO_DAY = "The daylight did not load, so the light stays at night. Reload the page to try again.";
const THINGS_LOST = "Some things in the studio did not load, so they do not work. Reload the page to try again.";
const DAY_COMES = "The daylight is on its way. Press again to stay at night.";
const NIGHT_STAYS = "The light stays at night.";

/** What the page says at a place that is still empty. */
function aboutPlace(empty: Awaited | null): string | null {
  const comes = empty && PLACES.find(({ id }) => id === empty.place)?.comes;
  if (!comes) return null;
  return empty.lost ? `${comes.name} did not load. Reload the page to try again.` : `${comes.name} is on its way.`;
}

/** A line about the daylight or the skins. A quiet one is for a screen reader alone. */
type News = {
  text: string;
  quiet: boolean;
  /** The same words at another time are news again. */
  at: number;
};

/** `?poster=<reason>` shows the page without the world. */
function posterAsked(reason: string | null): StopReason | "slow" | null {
  if (reason === null) return null;
  return reason === "unsupported" || reason === "load" || reason === "stopped" ? reason : "slow";
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (): void => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

export default function OfficeWorld({ urls, creditsHref }: OfficeWorldProps): JSX.Element {
  const query = useMemo(() => {
    const q = new URLSearchParams(window.location.search);
    return {
      forceWebGL: q.get("renderer") === "webgl",
      debug: q.has("debug"),
      preview: (q.get("preview")?.split(",") ?? []) as WorldPart[],
      only: q.get("features")?.split(",") ?? null,
      poster: posterAsked(q.get("poster")),
    };
  }, []);
  const [link] = useState<WorldLink>(() => ({ signals: new Signals(), stick: createStick() }));
  const [night, setNight] = useState(true);
  const [backend, setBackend] = useState<Backend | null>(null);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [day, setDay] = useState<"coming" | "here" | "lost">("coming");
  /** The visitor chose the day before it was here. */
  const [awaited, setAwaited] = useState(false);
  const [news, setNews] = useState<News | null>(null);
  const aboutDay = useId();
  const [entered, setEntered] = useState(false);
  const [locked, setLocked] = useState(false);
  /** The key hints wait for a line over the view to go, except when the visitor asked for them. */
  const [hints, setHints] = useState<"wait" | "asked" | null>(null);
  const [cheer, setCheer] = useState(false);
  const [stopped, setStopped] = useState<StopReason | "slow" | null>(query.poster);
  const goals = useSignal(link.signals, "goal", 0);
  const panel = useSignal(link.signals, "panel", null);
  const show = useSignal(link.signals, "show", false);
  const dragon = useSignal(link.signals, "dragon", false);
  const empty = useSignal(link.signals, "awaits", null);
  const aboutShow = useCell(showNews);
  const noShow = NO_SHOW[aboutShow];
  const calm = useReducedMotion();
  const stage = useRef<Stage | null>(null);

  // What did not load may be known before Enter: the line waits for a visitor who can use it.
  const line = entered && news && !news.quiet ? news.text : null;
  const coming = aboutPlace(empty);
  const notice = line !== null || noShow !== undefined || coming !== null;
  const hinting = hints === "asked" || (hints === "wait" && !notice);
  const tell = useCallback((text: string, quiet = false) => setNews({ text, quiet, at: performance.now() }), []);

  const enter = useCallback(() => {
    stage.current?.enter();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setEntered(true);
    setHints("wait");
  }, []);

  useEffect(() => {
    if (!hinting) return;
    const id = window.setTimeout(() => setHints(null), HINT_MS);
    return () => window.clearTimeout(id);
  }, [hinting]);

  useEffect(() => {
    if (goals === 0) return;
    setCheer(true);
    const id = window.setTimeout(() => setCheer(false), GOAL_MS);
    return () => window.clearTimeout(id);
  }, [goals]);

  useEffect(() => {
    if (!news || !entered) return;
    const id = window.setTimeout(() => setNews(null), NEWS_MS);
    return () => window.clearTimeout(id);
  }, [news, entered]);

  const turnLight = useCallback(
    (toNight: boolean) => {
      if (toNight || day === "here") setNight(toNight);
      else tell(day === "lost" ? NO_DAY : DAY_COMES);
      setAwaited(!toNight && day === "coming");
    },
    [day, tell],
  );
  /** The other light, for every switch. A press while the day is on its way takes the wish for it back. */
  const switchLight = useCallback(() => {
    if (awaited) tell(NIGHT_STAYS);
    turnLight(!night || awaited);
  }, [awaited, night, tell, turnLight]);

  useEffect(() => {
    // The fountain show and the dragon keep the night until they are over.
    if (!awaited || day !== "here" || show || dragon) return;
    setAwaited(false);
    setNight(false);
    tell("The daylight is here.", true);
  }, [awaited, day, show, dragon, tell]);

  // The pointer is held while flying, so the light switch needs a key as well.
  useEffect(() => {
    if (!entered) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "KeyN") switchLight();
      if (e.code === "KeyH") setHints(hinting ? null : "asked");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [entered, hinting, switchLight]);

  useEffect(() => link.signals.on("askNight", turnLight), [link, turnLight]);
  useEffect(() => link.signals.on("askOtherLight", switchLight), [link, switchLight]);
  useEffect(
    () =>
      link.signals.on("dayLost", () => {
        setDay("lost");
        setAwaited(false);
        tell(NO_DAY);
      }),
    [link, tell],
  );
  useEffect(() => link.signals.on("lost", () => tell(THINGS_LOST)), [link, tell]);
  // After the line before: its news may come with what is lost, and comes only once.
  useEffect(() => openSkins(link.signals, tell), [link, tell]);

  const onReady = useCallback(() => setReady(true), []);
  const onDayReady = useCallback(() => setDay("here"), []);
  const onTooSlow = useCallback(() => setStopped("slow"), []);
  const onError = useCallback((error: unknown, reason: StopReason) => {
    console.warn("[office-next] there is no 3D world.", error);
    setStopped(reason);
  }, []);
  const onBroken = useCallback((error: unknown) => onError(error, "stopped"), [onError]);

  if (stopped) return <Poster reason={stopped} night={night} arrives={query.poster === null} />;

  const ui: UiProps = { link, entered, night, calm };
  const lineOf = (element: HTMLElement | null): void => {
    overlayOf(link.signals).line = element;
  };
  const count = goals === 0 ? "" : goals === 1 ? "1 goal" : `${goals} goals`;
  return (
    <div
      className={styles.root}
      data-mode={night ? "night" : "day"}
      data-day={day}
      data-ready={ready}
      data-backend={backend ?? undefined}
      data-panel={panel !== null}
      data-show={show}
    >
      <div className={styles.canvas}>
        <SceneBoundary onError={onBroken}>
          <WorldCanvas
            {...query}
            urls={urls}
            link={link}
            night={night}
            calm={calm}
            stage={stage}
            onBackend={setBackend}
            onProgress={setProgress}
            onReady={onReady}
            onDayReady={onDayReady}
            onLock={setLocked}
            onError={onError}
            onTooSlow={onTooSlow}
          />
        </SceneBoundary>
      </div>

      {!entered ? (
        <div className={styles.veil} data-ready={ready}>
          <div className={styles.welcome}>
            <div className={styles.words}>
              <h2>Fly the office studio</h2>
              <p>You are a drone the size of a palm. Go under the desk, along the shelf, and into the ball.</p>
              <KeyHints />
            </div>
            <button type="button" className={styles.enter} disabled={!ready} onClick={enter}>
              {ready ? "Enter" : `Loading ${Math.round(progress * 100)}%`}
            </button>
            <LoadingNews progress={progress} ready={ready} />
          </div>
        </div>
      ) : null}

      <header className={styles.chrome}>
        <Link to="/" className={styles.pill}>
          <span className={styles.dot} aria-hidden="true" />
          Mr. Kannah
        </Link>
      </header>

      <div className={styles.corner}>
        {/* The live regions stand in the page before their first words, or a screen reader stays silent. */}
        <p className={styles.spoken} role="status">
          {count}
        </p>
        {count ? (
          <p className={styles.pill} data-cheer={cheer} aria-hidden="true">
            {count}
          </p>
        ) : null}
        <HuntCounter {...ui} />
        <BoostPill />
        <SoundButton {...ui} />
        {/* Without a day it still takes the focus and a press, to say why it stays off. */}
        <button
          type="button"
          className={styles.pill}
          aria-disabled={day === "lost" ? true : undefined}
          aria-describedby={awaited || day === "lost" ? aboutDay : undefined}
          onClick={switchLight}
        >
          {awaited ? <span className={styles.ring} aria-hidden="true" /> : null}
          {night ? "Day" : "Night"}
          <kbd>N</kbd>
        </button>
        <span id={aboutDay} hidden>
          {day === "lost" ? NO_DAY : DAY_COMES}
        </span>
      </div>
      <p className={styles.spoken} role="status">
        {news ? <span key={news.at}>{news.text}</span> : null}
      </p>
      <p className={styles.spoken} role="status">
        {coming}
      </p>

      <PlacesBar {...ui} />
      <LandingNews />
      <ShowNews {...ui} />
      <Prompt {...ui} />
      <TouchControls {...ui} />
      <ObjectPanel {...ui} />

      {notice ? (
        <div ref={lineOf} className={styles.notice}>
          {line ? <p aria-hidden="true">{line}</p> : null}
          {noShow ? (
            <p aria-hidden="true">
              {aboutShow === "comes" ? <span className={styles.ring} /> : null}
              {noShow}
            </p>
          ) : null}
          {coming ? (
            <p aria-hidden="true">
              {empty?.lost ? null : <span className={styles.ring} />}
              {coming}
            </p>
          ) : null}
          {hinting ? <KeyHints /> : null}
        </div>
      ) : null}
      {hinting && !notice ? (
        <div ref={lineOf} className={styles.hintBar}>
          <KeyHints />
        </div>
      ) : null}
      {entered && !hints && !notice && !locked && panel === null ? (
        <p ref={lineOf} className={styles.hintLine}>Click the room to look with the mouse, or drag. H shows the keys.</p>
      ) : null}
      <GoalWord link={link} goals={goals} cheer={cheer} />

      <Link to={creditsHref} className={`${styles.pill} ${styles.credits}`}>
        Credits
      </Link>
    </div>
  );
}
