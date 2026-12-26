import type { Object3D } from "three";
import type { WebGPURenderer } from "three/webgpu";
import type { Levels } from "../render/levels";
import { Blocks, boxBlock } from "../sim/blocks.ts";
import type { Solids } from "../sim/solids.ts";
import type { City } from "./city";
import { STREET_Y } from "./layout.ts";
import { SITES } from "./sites.ts";

export type Site = {
  levels: Levels;
  renderer: WebGPURenderer;
  city: City;
  solids: Solids;
  shadows: number;
  compile: (root: Object3D, where: "outdoors") => Promise<void>;
  show: (building: Object3D) => void;
};

export const SLICE = 7;

export const nextTask = (): Promise<void> => new Promise((go) => setTimeout(go, 0));

export function closeSite(solids: Solids, name: keyof typeof SITES): () => void {
  const { x0, x1, z0, z1, high } = SITES[name];
  return solids.add(new Blocks([boxBlock([x0, x1], [STREET_Y - 1, STREET_Y + high], [z0, z1])]));
}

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
