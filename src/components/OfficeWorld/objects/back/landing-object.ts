import { lazy } from "react";
import type { WorldObject } from "../types";
import { PLATE_AT } from "./landing-plan.ts";

const [x, , z] = PLATE_AT;

/** The round plate with the H in the open bay of the bookshelf. */
export const LANDING_PAD: WorldObject = {
  id: "landing_pad",
  name: "Landing pad",
  verb: "Land",
  place: "books",
  part: "back",
  // The box stands a little over the plate, so that a click into the bay means the pad.
  at: [x, 0.929, z],
  half: [0.124, 0.04, 0.124],
  body: { own: /^Landing pad light$/, shared: /^S_back_(BackRubber|DeskInlay|ArtBackPrints)$/ },
  view: { at: [x, 1.07, -2.16], yaw: 0, pitch: -0.2 },
  Panel: lazy(() => import("./landing-panel")),
  react: async (world) => (await (await import("./landing")).padOf(world)).reaction(),
};
