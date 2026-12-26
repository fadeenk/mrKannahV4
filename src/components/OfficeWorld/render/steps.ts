export type Ease = 0 | 1 | 2;

export type Step = {
  share: number;
  most: number;
  ease: Ease;
  canvas?: number;
  rescue?: boolean;
};

export type Steps = {
  canvas: number;
  steps: readonly Step[];
  patience: number;
};

export type View = { width: number; height: number; pixelRatio: number };

export function pictureOf(
  { canvas, fine }: { canvas: number; fine: boolean },
  { share, most, canvas: atMost = Infinity }: Step,
  view: View,
): { pixelRatio: number; share: number } {
  const area = Math.max(1, view.width * view.height) / 1e6;
  const full = Math.min(view.pixelRatio, Math.sqrt(Math.min(canvas, atMost) / area));
  const drawn = Math.min(full * share, Math.sqrt(most / area));
  return fine ? { pixelRatio: full, share: drawn / full } : { pixelRatio: drawn, share: 1 };
}

const SHOWN = 0.05;

export function costOf(plan: { canvas: number; fine: boolean }, step: Step, view: View): number {
  const { pixelRatio, share } = pictureOf(plan, step, view);
  const canvas = ((view.width * view.height) / 1e6) * pixelRatio ** 2;
  return canvas * (share ** 2 * [1, 0.93, 0.82][step.ease] + (plan.fine ? SHOWN : 0));
}
