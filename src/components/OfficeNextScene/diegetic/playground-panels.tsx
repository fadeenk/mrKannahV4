import React, {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type JSX,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
} from "react";
import { Html } from "@react-three/drei";
import {
  FAVORITE_BOARD_GAMES,
  PLAYGROUND_ITEMS,
  type OfficeZoneId,
  type PlaygroundItem,
} from "@site/src/data/office";
import { HAUNTS } from "./playground-die";
import type { HauntRoll } from "./playground-shared";

const SANS = 'system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, Cantarell, "Noto Sans", sans-serif';
const ABOVE_ALL: [number, number] = [16777271, 16777271];

const SR_ONLY: CSSProperties = {
  position: "absolute",
  width: "1px",
  height: "1px",
  overflow: "hidden",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
};

type Theme = {
  bg: string;
  ink: string;
  muted: string;
  hairline: string;
  accent: string;
  accentHover: string;
  solidBg: string;
  solidHover: string;
  solidInk: string;
  quietBg: string;
  quietHover: string;
  chipBg: string;
  chipInk: string;
  stage: string;
  shadow: string;
  focus: string;
};

function panelTheme(night: boolean): Theme {
  if (night) {
    return {
      bg: "rgba(24, 30, 39, 0.97)",
      ink: "#e9ecef",
      muted: "#aab3bf",
      hairline: "rgba(233, 251, 246, 0.16)",
      accent: "#25c2a0",
      accentHover: "#4fddbf",
      solidBg: "#25c2a0",
      solidHover: "#4fddbf",
      solidInk: "#0b1814",
      quietBg: "rgba(233, 251, 246, 0.07)",
      quietHover: "rgba(233, 251, 246, 0.14)",
      chipBg: "rgba(37, 194, 160, 0.16)",
      chipInk: "#4fddbf",
      stage: "#0b0f14",
      shadow: "0 20px 56px rgba(0, 0, 0, 0.55), 0 2px 8px rgba(0, 0, 0, 0.35)",
      focus: "#25c2a0",
    };
  }
  return {
    bg: "rgba(251, 252, 251, 0.97)",
    ink: "#1a1a1a",
    muted: "#555555",
    hairline: "rgba(28, 30, 33, 0.14)",
    accent: "#29784c",
    accentHover: "#205d3b",
    solidBg: "#2e8555",
    solidHover: "#277148",
    solidInk: "#ffffff",
    quietBg: "rgba(28, 30, 33, 0.05)",
    quietHover: "rgba(28, 30, 33, 0.1)",
    chipBg: "rgba(46, 133, 85, 0.12)",
    chipInk: "#205d3b",
    stage: "#10151b",
    shadow: "0 18px 48px rgba(15, 23, 20, 0.24), 0 2px 6px rgba(15, 23, 20, 0.1)",
    focus: "#1f6f5c",
  };
}

function panelStyle(theme: Theme): CSSProperties {
  return {
    position: "absolute",
    top: 0,
    right: "clamp(12px, 4vw, 56px)",
    transform: "translateY(-50%)",
    pointerEvents: "auto",
    boxSizing: "border-box",
    width: "min(400px, calc(100vw - 24px))",
    maxHeight: "calc(100svh - 190px)",
    overflowY: "auto",
    overscrollBehavior: "contain",
    padding: "18px 20px 20px",
    borderRadius: "12px",
    border: `1px solid ${theme.hairline}`,
    background: theme.bg,
    color: theme.ink,
    boxShadow: theme.shadow,
    fontFamily: SANS,
    fontSize: "15px",
    lineHeight: 1.5,
    textAlign: "left",
  };
}

type PanelButtonProps = {
  children: ReactNode;
  onClick: () => void;
  theme: Theme;
  variant?: "solid" | "quiet";
  buttonRef?: RefObject<HTMLButtonElement | null>;
  ariaLabel?: string;
  ariaExpanded?: boolean;
  ariaControls?: string;
};

function PanelButton({
  children,
  onClick,
  theme,
  variant = "quiet",
  buttonRef,
  ariaLabel,
  ariaExpanded,
  ariaControls,
}: PanelButtonProps): JSX.Element {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const base: CSSProperties = {
    appearance: "none",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    minHeight: "36px",
    padding: "0 14px",
    borderRadius: "8px",
    border: "1px solid transparent",
    fontFamily: SANS,
    fontSize: "0.82rem",
    fontWeight: 600,
    lineHeight: 1,
    whiteSpace: "nowrap",
    cursor: "pointer",
    transition: "background-color 140ms ease, border-color 140ms ease, color 140ms ease",
    outline: focused ? `2px solid ${theme.focus}` : "none",
    outlineOffset: "2px",
  };
  const look: CSSProperties =
    variant === "solid"
      ? {
          background: hovered ? theme.solidHover : theme.solidBg,
          borderColor: hovered ? theme.solidHover : theme.solidBg,
          color: theme.solidInk,
        }
      : {
          background: hovered ? theme.quietHover : theme.quietBg,
          borderColor: theme.hairline,
          color: theme.ink,
        };
  return (
    <button
      ref={buttonRef}
      type="button"
      aria-label={ariaLabel}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      style={{ ...base, ...look }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={(e) => setFocused(e.currentTarget.matches(":focus-visible"))}
      onBlur={() => setFocused(false)}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function PanelLink({
  theme,
  to,
  href,
  children,
}: {
  theme: Theme;
  to?: string;
  href?: string;
  children: ReactNode;
}): JSX.Element {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const style: CSSProperties = {
    color: hovered ? theme.accentHover : theme.accent,
    fontWeight: 600,
    textDecoration: "underline",
    textUnderlineOffset: "2px",
    outline: focused ? `2px solid ${theme.focus}` : "none",
    outlineOffset: "2px",
    borderRadius: "2px",
  };
  const shared = {
    style,
    onMouseEnter: () => setHovered(true),
    onMouseLeave: () => setHovered(false),
    onFocus: (e: React.FocusEvent<HTMLAnchorElement>) =>
      setFocused(e.currentTarget.matches(":focus-visible")),
    onBlur: () => setFocused(false),
  };
  // Drei Html renders its children in a separate ReactDOM root without the Docusaurus router
  // context, so internal links are plain anchors (as in action-list.tsx).
  return (
    <a
      href={to ?? href}
      {...(to ? {} : { target: "_blank", rel: "noopener noreferrer" })}
      {...shared}
    >
      {children}
    </a>
  );
}

/** A keyboard opening from the hidden DOM controls moves focus into the card; a pointer click leaves focus alone. */
function focusCloseFromKeys(ref: RefObject<HTMLButtonElement | null>): void {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active.closest("[data-playground-keys]")) {
    ref.current?.focus({ preventScroll: true });
  }
}

function DjPanel({
  theme,
  item,
  onClose,
}: {
  theme: Theme;
  item: PlaygroundItem;
  onClose: () => void;
}): JSX.Element {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => focusCloseFromKeys(closeRef), []);
  return (
    <aside role="dialog" aria-modal="false" id="pg-dj-panel" aria-labelledby="pg-dj-title" style={panelStyle(theme)}>
      <header
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <div>
          <h2
            id="pg-dj-title"
            style={{ margin: 0, fontSize: "1.22rem", lineHeight: 1.25, fontWeight: 700, color: theme.ink }}
          >
            {item.title}
          </h2>
          <p
            style={{
              margin: "4px 0 0",
              fontSize: "0.76rem",
              fontWeight: 600,
              letterSpacing: "0.02em",
              color: theme.muted,
            }}
          >
            {item.category}
          </p>
        </div>
        <PanelButton
          theme={theme}
          variant="quiet"
          buttonRef={closeRef}
          ariaLabel="Close the DJ app panel"
          onClick={onClose}
        >
          Close
        </PanelButton>
      </header>
      {item.videoSrc ? (
        <div
          style={{
            marginTop: "14px",
            borderRadius: "8px",
            overflow: "hidden",
            background: theme.stage,
            display: "flex",
            justifyContent: "center",
          }}
        >
          <video
            src={item.videoSrc}
            poster={item.videoPoster}
            controls
            playsInline
            preload="metadata"
            aria-label="Recording of the DJ request app"
            style={{
              display: "block",
              maxHeight: "min(38vh, 280px)",
              maxWidth: "100%",
              width: "auto",
              height: "auto",
            }}
          />
        </div>
      ) : null}
      <p style={{ margin: "14px 0 0", fontSize: "0.94rem", lineHeight: 1.55, color: theme.ink }}>
        {item.description}
      </p>
      {item.internalLink || item.externalLink ? (
        <p style={{ margin: "14px 0 0" }}>
          {item.internalLink ? (
            <PanelLink theme={theme} to={item.internalLink.to}>
              {item.internalLink.label}
            </PanelLink>
          ) : null}
          {item.externalLink ? (
            <PanelLink theme={theme} href={item.externalLink.href}>
              {item.externalLink.label}
            </PanelLink>
          ) : null}
        </p>
      ) : null}
    </aside>
  );
}

const YOUTUBE_ID =
  /(?:youtube\.com\/watch\?[^#]*\bv=|youtu\.be\/|youtube(?:-nocookie)?\.com\/embed\/)([A-Za-z0-9_-]{6,})/;

function youtubeIdFromHref(href: string | undefined): string | null {
  const match = href?.match(YOUTUBE_ID);
  return match ? match[1] : null;
}

function ArduinoPanel({
  theme,
  item,
  onClose,
}: {
  theme: Theme;
  item: PlaygroundItem;
  onClose: () => void;
}): JSX.Element {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => focusCloseFromKeys(closeRef), []);
  const videoId = youtubeIdFromHref(item.externalLink?.href);
  return (
    <aside
      role="dialog"
      aria-modal="false"
      id="pg-arduino-panel"
      aria-labelledby="pg-arduino-title"
      style={panelStyle(theme)}
    >
      <header
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <div>
          <h2
            id="pg-arduino-title"
            style={{ margin: 0, fontSize: "1.22rem", lineHeight: 1.25, fontWeight: 700, color: theme.ink }}
          >
            {item.title}
          </h2>
          <p
            style={{
              margin: "4px 0 0",
              fontSize: "0.76rem",
              fontWeight: 600,
              letterSpacing: "0.02em",
              color: theme.muted,
            }}
          >
            {item.category}
          </p>
        </div>
        <PanelButton
          theme={theme}
          variant="quiet"
          buttonRef={closeRef}
          ariaLabel="Close the Arduino and Raspberry Pi panel"
          onClick={onClose}
        >
          Close
        </PanelButton>
      </header>
      {videoId ? (
        <div
          style={{
            marginTop: "14px",
            borderRadius: "8px",
            overflow: "hidden",
            background: theme.stage,
          }}
        >
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`}
            title="Wireless Arduino LED Piano"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            style={{ display: "block", width: "100%", aspectRatio: "16 / 9", border: 0 }}
          />
        </div>
      ) : null}
      <p style={{ margin: "14px 0 0", fontSize: "0.94rem", lineHeight: 1.55, color: theme.ink }}>
        {item.description}
      </p>
      {item.externalLink || item.internalLink ? (
        <p style={{ margin: "14px 0 0", display: "flex", flexWrap: "wrap", gap: "8px 14px" }}>
          {item.externalLink ? (
            <PanelLink theme={theme} href={item.externalLink.href}>
              Watch on YouTube
            </PanelLink>
          ) : null}
          {item.internalLink ? (
            <PanelLink theme={theme} to={item.internalLink.to}>
              {item.internalLink.label}
            </PanelLink>
          ) : null}
        </p>
      ) : null}
    </aside>
  );
}

function BoardGamesPanel({
  theme,
  roll,
  onClose,
  onRollAgain,
}: {
  theme: Theme;
  roll: HauntRoll | null;
  onClose: () => void;
  onRollAgain: () => void;
}): JSX.Element {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => focusCloseFromKeys(closeRef), []);
  const landed = roll?.landed ?? false;
  const haunt = roll ? (HAUNTS[roll.haunt] ?? HAUNTS[0]) : null;
  const chip: CSSProperties = {
    display: "inline-flex",
    alignItems: "center",
    minHeight: "24px",
    padding: "0 10px",
    borderRadius: "999px",
    background: theme.chipBg,
    color: theme.chipInk,
    fontSize: "0.76rem",
    fontWeight: 700,
    letterSpacing: "0.02em",
  };
  const sectionHeading: CSSProperties = {
    margin: "16px 0 0",
    paddingTop: "14px",
    borderTop: `1px solid ${theme.hairline}`,
    fontSize: "0.78rem",
    fontWeight: 700,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
    color: theme.muted,
  };
  const resultHeading: CSSProperties = {
    margin: "10px 0 0",
    fontSize: "1.02rem",
    lineHeight: 1.3,
    fontWeight: 700,
    color: theme.ink,
  };
  return (
    <aside
      role="dialog"
      aria-modal="false"
      id="pg-games-panel"
      aria-labelledby="pg-games-title"
      style={panelStyle(theme)}
    >
      <p role="status" aria-live="polite" style={SR_ONLY}>
        {landed && roll && haunt
          ? `Roll ${roll.value}. Haunt ${haunt.number}: ${haunt.name}. ${haunt.premise} This is one of my favorite board games.`
          : "Rolling the die."}
      </p>
      <header
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <h2
          id="pg-games-title"
          style={{ margin: 0, fontSize: "1.22rem", lineHeight: 1.28, fontWeight: 700, color: theme.ink }}
        >
          Board games
        </h2>
        <PanelButton
          theme={theme}
          variant="quiet"
          buttonRef={closeRef}
          ariaLabel="Close the board games panel"
          onClick={onClose}
        >
          Close
        </PanelButton>
      </header>
      <p style={{ margin: "8px 0 0", fontSize: "0.9rem", lineHeight: 1.5, color: theme.muted }}>
        This is one of my favorite board games.
      </p>
      <h3
        style={{
          margin: "14px 0 0",
          fontSize: "0.98rem",
          lineHeight: 1.3,
          fontWeight: 700,
          color: theme.ink,
        }}
      >
        My favorite board games
      </h3>
      <ul
        style={{
          margin: "6px 0 0",
          paddingLeft: "1.15rem",
          fontSize: "0.9rem",
          lineHeight: 1.45,
          color: theme.ink,
        }}
      >
        {FAVORITE_BOARD_GAMES.map((game) => (
          <li key={game}>{game}</li>
        ))}
      </ul>
      <h3 style={sectionHeading}>Haunt die</h3>
      {landed && roll && haunt ? (
        <>
          <p
            style={{
              margin: "10px 0 0",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <span style={chip}>Roll {roll.value} of 6</span>
            <span style={chip}>Haunt {haunt.number}</span>
          </p>
          <h4 style={resultHeading}>{haunt.name}</h4>
          <p style={{ margin: "8px 0 0", fontSize: "0.96rem", lineHeight: 1.5, color: theme.ink }}>
            {haunt.premise}
          </p>
        </>
      ) : (
        <>
          <h4 style={resultHeading}>Rolling the die…</h4>
          <p style={{ margin: "8px 0 0", fontSize: "0.94rem", lineHeight: 1.5, color: theme.muted }}>
            The die is tumbling across the credenza shelf…
          </p>
        </>
      )}
      <div style={{ marginTop: "16px" }}>
        <PanelButton theme={theme} variant="solid" onClick={onRollAgain}>
          Roll again
        </PanelButton>
      </div>
    </aside>
  );
}

type PlaygroundPanelsProps = {
  djOpen: boolean;
  gamesOpen: boolean;
  arduinoOpen: boolean;
  haunt: HauntRoll | null;
  night: boolean;
  onClose: () => void;
  onRollAgain: () => void;
};

const ROOM_CENTER: [number, number, number] = [1.245, 1.35, -1.46];

/**
 * The DJ app, board games and Arduino cards, drawn by drei Html as an anchor at the canvas's
 * right edge, vertically centred beside the credenza props (R3F's reconciler has no DOM portal).
 */
const stop = (e: SyntheticEvent): void => e.stopPropagation();

export default function PlaygroundPanels({
  djOpen,
  gamesOpen,
  arduinoOpen,
  haunt,
  night,
  onClose,
  onRollAgain,
}: PlaygroundPanelsProps): JSX.Element | null {
  if (!djOpen && !gamesOpen && !arduinoOpen) return null;
  const theme = panelTheme(night);
  const dj = PLAYGROUND_ITEMS.find((item) => item.id === "dj");
  const arduino = PLAYGROUND_ITEMS.find((item) => item.id === "arduino");
  return (
    <group position={ROOM_CENTER}>
      <Html
        calculatePosition={(_, __, size) => [size.width, size.height / 2]}
        zIndexRange={[60, 60]}
        style={{ pointerEvents: "none" }}
      >
        {/* Html sits inside R3F's event source; stopping here keeps panel clicks off the props behind it. */}
        <div onPointerDown={stop} onPointerUp={stop} onClick={stop}>
          {djOpen && dj ? <DjPanel theme={theme} item={dj} onClose={onClose} /> : null}
          {gamesOpen ? (
            <BoardGamesPanel theme={theme} roll={haunt} onClose={onClose} onRollAgain={onRollAgain} />
          ) : null}
          {arduinoOpen && arduino ? <ArduinoPanel theme={theme} item={arduino} onClose={onClose} /> : null}
        </div>
      </Html>
    </group>
  );
}

type PlaygroundKeysProps = {
  zone: OfficeZoneId;
  night: boolean;
  djOpen: boolean;
  gamesOpen: boolean;
  arduinoOpen: boolean;
  onKick: () => void;
  onPowerUp: () => void;
  onOpenDj: () => void;
  onOpenGames: () => void;
  onOpenArduino: () => void;
};

/**
 * The DOM twin of the 3D playground actions: visually hidden until it holds focus, then
 * shown as a small panel. The 3D hits and these buttons run the same handlers.
 */
export function PlaygroundKeys({
  zone,
  night,
  djOpen,
  gamesOpen,
  arduinoOpen,
  onKick,
  onPowerUp,
  onOpenDj,
  onOpenGames,
  onOpenArduino,
}: PlaygroundKeysProps): JSX.Element | null {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (zone !== "playground" && zone !== "overview") setShown(false);
  }, [zone]);
  if (zone !== "playground" && zone !== "overview") return null;
  const inPlayground = zone === "playground";
  const theme = panelTheme(night);
  const box: CSSProperties = shown
    ? {
        position: "absolute",
        left: "16px",
        // Clear of the zone bar, like the other action lists (diegetic/styles.module.css .actions).
        bottom: "calc(var(--office-bar-bottom, 0.85rem) + 4.5rem)",
        zIndex: 5,
        boxSizing: "border-box",
        width: "min(360px, calc(100vw - 32px))",
        padding: "12px 14px",
        borderRadius: "12px",
        border: `1px solid ${theme.hairline}`,
        background: theme.bg,
        color: theme.ink,
        boxShadow: theme.shadow,
        fontFamily: SANS,
        fontSize: "13px",
        lineHeight: 1.45,
        pointerEvents: "auto",
      }
    : {
        position: "absolute",
        left: "16px",
        bottom: "16px",
        width: "1px",
        height: "1px",
        padding: 0,
        margin: 0,
        overflow: "hidden",
        clipPath: "inset(50%)",
        whiteSpace: "nowrap",
        border: 0,
        background: "transparent",
        pointerEvents: "none",
      };
  return (
    <Html calculatePosition={(_, __, size) => [0, size.height]} zIndexRange={ABOVE_ALL}>
      <div
        data-playground-keys=""
        style={box}
        onFocus={() => setShown(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setShown(false);
        }}
      >
        <ul
          style={{
            margin: 0,
            padding: 0,
            listStyle: "none",
            display: "flex",
            flexWrap: "wrap",
            gap: "6px",
          }}
        >
          <li>
            <PanelButton theme={theme} variant="quiet" onClick={onKick}>
              Kick the ball
            </PanelButton>
          </li>
          {inPlayground ? (
            <>
              <li>
                <PanelButton theme={theme} variant="quiet" onClick={onPowerUp}>
                  Power up the Dragon Ball
                </PanelButton>
              </li>
              <li>
                <PanelButton
                  theme={theme}
                  variant="quiet"
                  ariaExpanded={djOpen}
                  ariaControls="pg-dj-panel"
                  onClick={onOpenDj}
                >
                  Open the DJ app
                </PanelButton>
              </li>
              <li>
                <PanelButton
                  theme={theme}
                  variant="quiet"
                  ariaExpanded={gamesOpen}
                  ariaControls="pg-games-panel"
                  onClick={onOpenGames}
                >
                  Open board games and roll the haunt die
                </PanelButton>
              </li>
              <li>
                <PanelButton
                  theme={theme}
                  variant="quiet"
                  ariaExpanded={arduinoOpen}
                  ariaControls="pg-arduino-panel"
                  onClick={onOpenArduino}
                >
                  Play the Arduino and Raspberry Pi video
                </PanelButton>
              </li>
            </>
          ) : null}
        </ul>
      </div>
    </Html>
  );
}
