/** How much light a picture leaves out: 0 nothing, 1 what hardly shows, 2 the lit air as well. */
export type Ease = 0 | 1 | 2;

/** One way to draw, from the best picture down to the cheapest. */
export type Step = {
  /** Share of the canvas's width and height that is drawn. */
  share: number;
  /** Millions of pixels that are drawn at most. */
  most: number;
  ease: Ease;
  /** Millions of pixels that the canvas has at most in this step, where even the pass that fills it is too much. */
  canvas?: number;
  /** Looks soft: only for a device that is far too slow. */
  rescue?: boolean;
};

export type Steps = {
  /** Millions of pixels that the canvas has at most; Infinity gives the screen's own pixels. */
  canvas: number;
  steps: readonly Step[];
  /** The longest time, in seconds, that a device waits before it tries a better picture again. */
  patience: number;
};

/** The view in CSS pixels, and the screen's own pixels per CSS pixel. */
export type View = { width: number; height: number; pixelRatio: number };

/** The picture that a step draws in a view. */
export function pictureOf(
  { canvas, fine }: { canvas: number; fine: boolean },
  { share, most, canvas: atMost = Infinity }: Step,
  view: View,
): { pixelRatio: number; share: number } {
  const area = Math.max(1, view.width * view.height) / 1e6;
  const full = Math.min(view.pixelRatio, Math.sqrt(Math.min(canvas, atMost) / area));
  const drawn = Math.min(full * share, Math.sqrt(most / area));
  // Without the filter that enlarges, the browser does it: then the canvas itself is small.
  return fine ? { pixelRatio: full, share: drawn / full } : { pixelRatio: drawn, share: 1 };
}

/** What a pixel of the canvas costs in the pass that enlarges, against a pixel of the scene. */
const SHOWN = 0.05;

/** What a step costs in a view, about: millions of drawn pixels, fewer for the light that is left out, and the canvas that they fill. */
export function costOf(plan: { canvas: number; fine: boolean }, step: Step, view: View): number {
  const { pixelRatio, share } = pictureOf(plan, step, view);
  const canvas = ((view.width * view.height) / 1e6) * pixelRatio ** 2;
  return canvas * (share ** 2 * [1, 0.93, 0.82][step.ease] + (plan.fine ? SHOWN : 0));
}
