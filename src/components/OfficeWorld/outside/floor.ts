import type { Rect } from "./quarter-site.ts";

/**
 * The ground of a yard as one surface. From the balcony the picture tells heights apart only from a few centimetres
 * on, so a drive that lies on gravel would flicker through it: here every place belongs to one layer alone.
 */

export type Layer<T> = { rect: Rect; paint: T };

const edges = (all: readonly number[]): number[] => [...all].sort((a, b) => a - b).filter((v, i, sorted) => i === 0 || v - sorted[i - 1] > 1e-6);

/** Cuts layers that lie on each other into pieces side by side. Where two meet, the later one wins. */
export function sideBySide<T>(layers: readonly Layer<T>[]): Layer<T>[] {
  const us = edges(layers.flatMap(({ rect }) => rect.u));
  const vs = edges(layers.flatMap(({ rect }) => rect.v));
  /** Number of the topmost layer at a place, -1 for none. */
  const on = (u: number, v: number): number => {
    let i = layers.length - 1;
    for (; i >= 0; i--) {
      const { rect } = layers[i];
      if (rect.u[0] < u && u < rect.u[1] && rect.v[0] < v && v < rect.v[1]) break;
    }
    return i;
  };
  const done: Layer<T>[] = [];
  /** Pieces that still grow, by where they begin: a row with the same piece makes it longer. */
  let open = new Map<string, { u0: number; u1: number; v0: number; v1: number; top: number }>();
  const close = (kept: typeof open): void => {
    for (const [key, { u0, u1, v0, v1, top }] of open) if (!kept.has(key)) done.push({ rect: { u: [u0, u1], v: [v0, v1] }, paint: layers[top].paint });
  };
  for (let k = 1; k < vs.length; k++) {
    const now: typeof open = new Map();
    const v = (vs[k - 1] + vs[k]) / 2;
    for (let i = 1; i < us.length; ) {
      const top = on((us[i - 1] + us[i]) / 2, v);
      let to = i;
      while (to + 1 < us.length && on((us[to] + us[to + 1]) / 2, v) === top) to++;
      if (top >= 0) {
        const [u0, u1] = [us[i - 1], us[to]];
        const key = `${u0},${u1},${top}`;
        now.set(key, { u0, u1, v0: open.get(key)?.v0 ?? vs[k - 1], v1: vs[k], top });
      }
      i = to + 1;
    }
    close(now);
    open = now;
  }
  close(new Map());
  return done;
}
