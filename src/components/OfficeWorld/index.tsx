import React, { useCallback, useEffect, useId, useMemo, useReducer, useRef, useState, type JSX, type MouseEvent } from "react";
import Link from "@docusaurus/Link";
import useClockLight from "@site/src/components/OfficeScene/clock-light";
import SceneBoundary from "@site/src/components/OfficeScene/scene-boundary";
import type { OfficeMode } from "@site/src/data/office-scene";
import type { WorldPart } from "@site/src/data/office-world";
import { PLACES } from "./objects/places.ts";
import { useCell } from "./objects/play/cell";
import type { Backend } from "./render/renderer";
import { openSkins } from "./scene/skins/unlock.ts";
import type { Stage, StopReason } from "./scene/stage";
import { createStick } from "./scene/stick";
import type { WorldUrls } from "./scene/world";
import { showNews } from "./show/show-now";
import { chosenOf, dayNight, isAwaited, otherMode, shownOf, startsWith } from "./sim/day-night.ts";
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
  urls: WorldUrls;
  creditsHref: string;
};

const HINT_MS = 9000;
const GOAL_MS = 1900;
const NEWS_MS = 9000;
const THINGS_LOST = "Some things in the studio did not load, so they do not work. Reload the page to try again.";
const LATER_LIGHT: Record<OfficeMode, { comes: string; here: string; lost: string; declined: string }> = {
  day: {
    comes: "The daylight is on its way. Press again to stay at night.",
    here: "The daylight is here.",
    lost: "The daylight did not load, so the light stays at night. Reload the page to try again.",
    declined: "The light stays at night.",
  },
  night: {
    comes: "The night is on its way. Press again to stay in the daylight.",
    here: "The night is here.",
    lost: "The light of the night did not load, so it stays day. Reload the page to try again.",
    declined: "The daylight stays.",
  },
};

function letGoOfButton({ detail }: MouseEvent): void {
  const held = document.activeElement;
  if (detail > 0 && held instanceof HTMLButtonElement && !held.closest('[role="dialog"], nav')) held.blur();
}

function aboutPlace(empty: Awaited | null): string | null {
  const comes = empty && PLACES.find(({ id }) => id === empty.place)?.comes;
  if (!comes) return null;
  return empty.lost ? `${comes.name} did not load. Reload the page to try again.` : `${comes.name} is on its way.`;
}

type News = {
  text: string;
  quiet: boolean;
  at: number;
};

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
  const clock = useClockLight();
  const [light, turnLight] = useReducer(dayNight, clock, startsWith);
  const { first, later } = light;
  const night = shownOf(light) === "night";
  const awaited = isAwaited(light);
  const laterLight = LATER_LIGHT[otherMode(first)];
  const [backend, setBackend] = useState<Backend | null>(null);
  const [progress, setProgress] = useState(0);
  const [ready, setReady] = useState(false);
  const [news, setNews] = useState<News | null>(null);
  const aboutLight = useId();
  const [entered, setEntered] = useState(false);
  const [locked, setLocked] = useState(false);
  const [hints, setHints] = useState<"wait" | "asked" | null>(null);
  const [cheer, setCheer] = useState(false);
  const [stopped, setStopped] = useState<StopReason | "slow" | null>(query.poster);
  const goals = useSignal(link.signals, "goal", 0);
  const panel = useSignal(link.signals, "panel", null);
  const show = useSignal(link.signals, "show", false);
  const empty = useSignal(link.signals, "awaits", null);
  const aboutShow = useCell(showNews);
  const noShow = NO_SHOW[aboutShow];
  const calm = useReducedMotion();
  const stage = useRef<Stage | null>(null);
  const owed = useRef(false);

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

  useEffect(() => turnLight({ type: "clock", mode: clock }), [clock]);

  useEffect(() => {
    if (later === "coming") owed.current = awaited;
    if (later !== "here" || !owed.current || night === (first === "night")) return;
    owed.current = false;
    tell(laterLight.here, true);
  }, [awaited, first, later, laterLight, night, tell]);

  const switchLight = useCallback(() => {
    if (later === "lost") tell(laterLight.lost);
    else if (awaited) tell(laterLight.declined);
    else if (later === "coming") tell(laterLight.comes);
    turnLight({ type: "press" });
  }, [awaited, later, laterLight, tell]);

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

  useEffect(() => link.signals.on("holdNight", (held) => turnLight({ type: "hold", ...held })), [link]);
  useEffect(() => link.signals.on("askOtherLight", switchLight), [link, switchLight]);
  useEffect(
    () =>
      link.signals.on("lightLost", () => {
        turnLight({ type: "later", is: "lost" });
        tell(laterLight.lost);
      }),
    [link, laterLight, tell],
  );
  useEffect(() => link.signals.on("lost", () => tell(THINGS_LOST)), [link, tell]);
  useEffect(() => openSkins(link.signals, tell), [link, tell]);

  const onReady = useCallback(() => setReady(true), []);
  const onLaterLight = useCallback(() => turnLight({ type: "later", is: "here" }), []);
  const onTooSlow = useCallback(() => setStopped("slow"), []);
  const onError = useCallback((error: unknown, reason: StopReason) => {
    console.warn("[office-next] there is no 3D world.", error);
    setStopped(reason);
  }, []);
  const onBroken = useCallback((error: unknown) => onError(error, "stopped"), [onError]);

  if (stopped) return <Poster reason={stopped} night={chosenOf(light) === "night"} arrives={query.poster === null} />;

  const ui: UiProps = { link, entered, night, calm };
  const lineOf = (element: HTMLElement | null): void => {
    overlayOf(link.signals).line = element;
  };
  const count = goals === 0 ? "" : goals === 1 ? "1 goal" : `${goals} goals`;
  return (
    <div
      className={styles.root}
      data-mode={night ? "night" : "day"}
      data-later-light={later}
      data-ready={ready}
      data-backend={backend ?? undefined}
      data-panel={panel !== null}
      data-show={show}
      onClick={letGoOfButton}
    >
      <div className={styles.canvas}>
        <SceneBoundary onError={onBroken}>
          <WorldCanvas
            {...query}
            urls={urls}
            first={first}
            link={link}
            night={night}
            calm={calm}
            stage={stage}
            onBackend={setBackend}
            onProgress={setProgress}
            onReady={onReady}
            onLaterLight={onLaterLight}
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
        <button
          type="button"
          className={styles.pill}
          aria-disabled={later === "lost" ? true : undefined}
          aria-describedby={awaited || later === "lost" ? aboutLight : undefined}
          onClick={switchLight}
        >
          {awaited ? <span className={styles.ring} aria-hidden="true" /> : null}
          {night ? "Day" : "Night"}
          <kbd>N</kbd>
        </button>
        <span id={aboutLight} hidden>
          {later === "lost" ? laterLight.lost : laterLight.comes}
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
