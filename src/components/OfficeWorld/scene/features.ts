import type { MakeFeature } from "./feature";

export const FEATURES: Record<string, () => Promise<{ default: MakeFeature }>> = {
  use: () => import("../use"),
  play: () => import("../objects/play/life"),
  stage: () => import("../objects/back/stage-light"),
  landing: () => import("../objects/back/landing"),
  sound: () => import("../sound"),
  hunt: () => import("../hunt"),
  dragon: () => import("../dragon"),
  show: () => import("../show"),
  party: () => import("../party"),
};
