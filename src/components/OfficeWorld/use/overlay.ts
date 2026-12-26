import type { Ray } from "three";
import type { Signals } from "../sim/signals.ts";

export type OnScreen = { left: number; right: number; top: number; bottom: number } | null;

export type Sight = {
  object?: OnScreen;
  held: boolean;
  mark: { x: number; y: number } | null;
};

export type Overlay = {
  near: string | null;
  follow: ((sight: Sight) => void) | null;
  onFlown: ((flies: boolean) => void) | null;
  step: ((by: 1 | -1) => void) | null;
  hides: ((ray: Ray) => boolean) | null;
  looksAround: boolean;
  covered: { right: number; bottom: number };
  opener: HTMLElement | null;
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
