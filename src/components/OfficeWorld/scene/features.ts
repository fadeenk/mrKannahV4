import type { MakeFeature } from "./feature";

/**
 * The features that load after the first picture shows, each in its own download. One that fails leaves the
 * rest of the world as it is. `?features=use,hunt` loads only the ones named, for tests.
 */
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
