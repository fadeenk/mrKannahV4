import type { Object3D } from "three";
import type { WebGPURenderer } from "three/webgpu";
import type { Levels } from "../render/levels";
import { Blocks, boxBlock } from "../sim/blocks.ts";
import type { Solids } from "../sim/solids.ts";
import type { City } from "./city";
import { STREET_Y } from "./layout.ts";
import { SITES } from "./sites.ts";

/** What a building needs that gets up in the quarter after the first picture. */
export type Site = {
  levels: Levels;
  renderer: WebGPURenderer;
  city: City;
  solids: Solids;
  /** Edge of a shadow map on this device. */
  shadows: number;
  compile: (root: Object3D, where: "outdoors") => Promise<void>;
  /** Puts the finished building into the world. */
  show: (building: Object3D) => void;
};

/** Longest stretch of work before the page gets to draw again, ms. */
export const SLICE = 7;

export const nextTask = (): Promise<void> => new Promise((go) => setTimeout(go, 0));

/** Keeps the drone off a site, or a building could get up around it. Returns what opens the site again. */
export function closeSite(solids: Solids, name: keyof typeof SITES): () => void {
  const { x0, x1, z0, z1, high } = SITES[name];
  return solids.add(new Blocks([boxBlock([x0, x1], [STREET_Y - 1, STREET_Y + high], [z0, z1])]));
}

/**
 * Builds something after the first picture. `undo` takes what frees each piece of it. When the work fails, all of that
 * runs, and the city stands without the building. Returns what takes the building away again.
 */
export function raise(what: string, build: (undo: (() => void)[], isGone: () => boolean) => Promise<void>): () => void {
  const undo: (() => void)[] = [];
  let gone = false;
  const takeAway = (): void => {
    gone = true;
    for (const back of undo.splice(0)) back();
  };
  build(undo, () => gone).catch((reason: unknown) => {
    if (gone) return;
    takeAway();
    console.warn(`[office-next] ${what} is missing.`, reason);
  });
  return takeAway;
}
