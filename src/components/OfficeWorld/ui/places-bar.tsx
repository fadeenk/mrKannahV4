import React, { useEffect, useLayoutEffect, useRef, useState, type JSX, type KeyboardEvent, type MouseEvent } from "react";
import { badgeSide } from "../objects/desk/badge-side";
import { PLACES } from "../objects/places.ts";
import { useCell } from "../objects/play/cell";
import { deckPlays } from "../objects/play/deck-plays";
import { OBJECTS } from "../objects/registry";
import type { PlaceId, WorldObject } from "../objects/types";
import { overlayOf } from "../use/overlay.ts";
import type { UiProps } from "./types";
import useSignal from "./use-signal";
import useTouch from "./use-touch";
import styles from "./places-bar.module.css";

/** An object in reach is announced when the drone stays with it this long, ms. */
const SETTLED = 600;

/** The place that brings the drone home from far out. */
const HOME: PlaceId = "balcony";
const HOME_KEY = PLACES.findIndex(({ id }) => id === HOME) + 1;

const objectsAt = (place: PlaceId): readonly WorldObject[] => OBJECTS.filter((o) => o.place === place);

function usePointerLocked(): boolean {
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    const onChange = (): void => setLocked(document.pointerLockElement !== null);
    document.addEventListener("pointerlockchange", onChange);
    return () => document.removeEventListener("pointerlockchange", onChange);
  }, []);
  return locked;
}

/** What a screen reader hears about the flight. The same words at another time are news again. */
function useNews({ link: { signals }, entered }: UiProps, touch: boolean): { text: string; at: number } {
  const [news, tell] = useState({ text: "", at: 0 });
  useEffect(() => {
    if (!entered) return;
    const setNews = (text: string): void => tell({ text, at: performance.now() });
    setNews(touch ? "You are in the studio." : "You are in the studio. Tab goes to the places, W A S D fly the drone.");
    let waiting = 0;
    let flying = false;
    let reading: string | null = null;
    let side = badgeSide.read();
    const stop = [
      signals.on("panel", (id) => {
        window.clearTimeout(waiting);
        if (id === null && reading === "deck" && deckPlays.read())
          setNews(`The DJ deck plays on. Use it again to stop it${touch ? "" : ", or press M to turn all sound off"}.`);
        reading = id;
      }),
      signals.on("flying", (id) => {
        flying = id !== null;
        window.clearTimeout(waiting);
        const name = PLACES.find((p) => p.id === id)?.label ?? OBJECTS.find((o) => o.id === id)?.name;
        if (name && !reading) setNews(`Flying to ${name}.`);
      }),
      signals.on("arrived", (id) => {
        const place = PLACES.find((p) => p.id === id);
        const count = objectsAt(id).length;
        const things = count === 0 ? "" : count === 1 ? " There is one thing to use here." : ` There are ${count} things to use here.`;
        if (place) setNews(`At ${place.label}. ${place.about}.${things}`);
      }),
      signals.on("near", (id) => {
        window.clearTimeout(waiting);
        const object = OBJECTS.find((o) => o.id === id);
        if (!object || flying || reading) return;
        const how = touch ? "Tap it" : "Press E";
        waiting = window.setTimeout(() => setNews(`${object.name} in reach. ${how}: ${object.verb}.`), SETTLED);
      }),
      signals.on("used", (id) => {
        if (id === "tiny_door") setNews("You knock at the tiny door.");
      }),
      badgeSide.listen(() => {
        const before = side;
        side = badgeSide.read();
        if (before === "hangs" || side === "hangs") return;
        setNews(`The badge shows its ${side === "code" ? "QR code" : "contact details"}.`);
      }),
      signals.on("tinyDoor", () => setNews("The door opens. A small robot waves.")),
      signals.on("far", (far) => {
        if (far && !flying) setNews(`You fly out over the city. ${touch ? "Tap" : `Press ${HOME_KEY} or`} the Balcony button to fly back.`);
      }),
      signals.on("reset", () => setNews("Back at the start.")),
    ];
    return () => {
      window.clearTimeout(waiting);
      for (const end of stop) end();
    };
  }, [signals, entered, touch]);
  return news;
}

/** Buttons that fly the drone to each place, and then to each object there. */
export default function PlacesBar(props: UiProps): JSX.Element {
  const { link, entered, calm } = props;
  const { signals } = link;
  const touch = useTouch();
  const news = useNews(props, touch);
  const locked = usePointerLocked();
  const flying = useSignal(signals, "flying", null);
  const panel = useSignal(signals, "panel", null);
  const far = useSignal(signals, "far", false);
  // What the deck's button does depends on it.
  useSignal(signals, "deck", false);
  // And what the badge's does.
  useCell(badgeSide);
  const [place, setPlace] = useState<PlaceId | null>(null);
  const [flown, setFlown] = useState(false);
  const bar = useRef<HTMLElement>(null);
  const row = useRef<HTMLUListElement>(null);
  const things = useRef<HTMLUListElement>(null);
  const buttons = useRef(new Map<PlaceId, HTMLButtonElement>());

  useEffect(() => {
    const overlay = overlayOf(signals);
    overlay.onFlown = (flies) => {
      setFlown(flies);
      if (!flies) return;
      overlay.opener = null;
      // Whoever holds the keyboard focus in the bar still needs the list.
      if (!bar.current?.contains(document.activeElement)) setPlace(null);
    };
    return () => {
      overlay.onFlown = null;
    };
  }, [signals]);

  // The list has as many rows as it needs, and the page's lines stand over it. An open panel hides it.
  useLayoutEffect(() => {
    const list = things.current;
    const page = bar.current?.parentElement;
    if (!list || !page || panel !== null) return;
    const overlay = overlayOf(signals);
    const measure = (): void => page.style.setProperty("--list", `${Math.max(0, -list.offsetTop)}px`);
    const watch = new ResizeObserver(measure);
    watch.observe(list);
    watch.observe(page);
    measure();
    overlay.list = list;
    return () => {
      watch.disconnect();
      page.style.removeProperty("--list");
      overlay.list = null;
    };
  }, [signals, entered, place, panel]);

  // Far out the way home is in view, which is the last button of the row.
  useEffect(() => {
    row.current?.scrollTo(far ? row.current.scrollWidth : 0, 0);
  }, [place, far]);

  // The drone leaves for an object of another place, by a click in the room.
  useEffect(
    () =>
      signals.on("flying", (id) => {
        const target = OBJECTS.find((o) => o.id === id);
        if (target) setPlace((now) => (now === target.place ? now : null));
      }),
    [signals],
  );

  // Without a free pointer the places are on the number keys, and Tab leads into the bar.
  useEffect(() => {
    if (!entered || panel !== null) return;
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]")) return;
      const chosen = /^Digit[1-9]$/.test(e.code) ? PLACES[Number(e.code.slice(5)) - 1] : undefined;
      if (chosen) {
        setPlace(chosen.id);
        signals.emit("askPlace", chosen.id);
      }
      if (e.code === "Tab" && !e.shiftKey && document.pointerLockElement) {
        e.preventDefault();
        buttons.current.get(place ?? PLACES[0].id)?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [signals, entered, panel, place]);

  /** A mouse click leaves no focus behind: Space would press the button again instead of climbing. */
  const letGo = (e: MouseEvent<HTMLButtonElement>): void => {
    if ((e.nativeEvent as globalThis.PointerEvent).pointerType === "mouse") e.currentTarget.blur();
  };
  const go = (id: PlaceId) => (e: MouseEvent<HTMLButtonElement>) => {
    letGo(e);
    if (place === id && flying !== id && !far) {
      setPlace(null);
      return;
    }
    setPlace(id);
    signals.emit("askPlace", id);
  };
  const use = (id: string) => (e: MouseEvent<HTMLButtonElement>) => {
    letGo(e);
    overlayOf(signals).opener = e.currentTarget;
    signals.emit("askUse", id);
  };
  const onKeyDown = (e: KeyboardEvent): void => {
    // An open panel takes the first Escape.
    if (e.key !== "Escape" || panel !== null) return;
    const button = place && buttons.current.get(place);
    if (button) {
      setPlace(null);
      button.focus();
    } else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  };
  const freePointer = (): void => {
    if (document.pointerLockElement) document.exitPointerLock();
  };

  return (
    <>
      <div className={styles.dark} data-on={calm && flying !== null} aria-hidden="true" />
      <p className={styles.spoken} aria-live="polite">
        <span key={news.at}>{news.text}</span>
      </p>
      {entered ? (
        <nav
          ref={bar}
          className={styles.bar}
          aria-label="Places in the studio"
          data-open={place !== null && objectsAt(place).length > 0}
          data-quiet={flown || locked}
          data-far={far}
          data-reading={panel !== null}
          onKeyDown={onKeyDown}
          onFocus={freePointer}
        >
          <ul ref={row} className={styles.places}>
            {PLACES.map(({ id, label }, n) => {
              const objects = objectsAt(id);
              const open = place === id;
              return (
                <li key={id} data-open={open}>
                  <button
                    ref={(element) => {
                      if (element) buttons.current.set(id, element);
                      else buttons.current.delete(id);
                    }}
                    type="button"
                    className={styles.place}
                    aria-expanded={objects.length > 0 ? open : undefined}
                    aria-current={open && flying !== id ? "location" : undefined}
                    data-flying={flying === id}
                    data-home={id === HOME}
                    onClick={go(id)}
                  >
                    {locked ? (
                      <kbd>{n + 1}</kbd>
                    ) : (
                      <svg className={styles.back} viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M14.5 6 8.5 12l6 6" />
                      </svg>
                    )}
                    {label}
                  </button>
                  {open && objects.length > 0 ? (
                    <ul ref={things} className={styles.objects} aria-label={`At ${label}`}>
                      {objects.map((object) => (
                        <li key={object.id}>
                          <button
                            type="button"
                            className={styles.object}
                            data-flying={flying === object.id}
                            data-reading={panel === object.id}
                            onClick={use(object.id)}
                          >
                            <span className={styles.spoken}>{object.verb} </span>
                            {object.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}
    </>
  );
}
