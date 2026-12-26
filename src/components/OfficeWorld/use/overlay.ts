import type { Ray } from "three";
import type { Signals } from "../sim/signals.ts";

/**
 * What the use of objects and the page tell each other too often for signals: every frame, or while something
 * moves. There is one per world, found by its signals.
 */

/** Edges of something on the screen, -1..1 with Y up; null while it has no place there. */
export type OnScreen = { left: number; right: number; top: number; bottom: number } | null;

/** What the page draws over the view, in its place of this frame. */
export type Sight = {
  /** The object that the prompt speaks of; left out when there is none, and then the prompt stays where it is. */
  object?: OnScreen;
  /** That object is held up to the visitor: the prompt offers its next step. */
  held: boolean;
  /** The middle of the view, while it is what points at one of several things; else null. */
  mark: { x: number; y: number } | null;
};

export type Overlay = {
  /** The object that the visitor means now: its id, as in the signal "near". */
  near: string | null;
  /** The page's prompt and mark follow the view with this. Called every frame. */
  follow: ((sight: Sight) => void) | null;
  /** The visitor flies by hand (true), or has stopped for a moment. */
  onFlown: ((flies: boolean) => void) | null;
  /** Goes to the next (1) or previous (-1) of the things that stand together here. */
  step: ((by: 1 | -1) => void) | null;
  /** Whether the thing that is held up to the visitor hides what is on this line. Null while none is. */
  hides: ((ray: Ray) => boolean) | null;
  /** The visitor turns the view to find another thing: what is held up makes room for the look. */
  looksAround: boolean;
  /** Share of the window that the panel covers when open, from the right and from the bottom, 0 to 1. */
  covered: { right: number; bottom: number };
  /** The button that sent the drone to an object: focus goes back to it when the panel closes. */
  opener: HTMLElement | null;
  /** The page's line over the view and the open list of the places bar. The prompt stays clear of both. */
  line: HTMLElement | null;
  list: HTMLElement | null;
};

const overlays = new WeakMap<Signals, Overlay>();

export function overlayOf(signals: Signals): Overlay {
  let overlay = overlays.get(signals);
  if (!overlay) {
    overlay = {
      near: null,
      follow: null,
      onFlown: null,
      step: null,
      hides: null,
      looksAround: false,
      covered: { right: 0, bottom: 0 },
      opener: null,
      line: null,
      list: null,
    };
    overlays.set(signals, overlay);
  }
  return overlay;
}
