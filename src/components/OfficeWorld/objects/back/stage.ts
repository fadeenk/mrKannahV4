import { lazy } from "react";
import type { WorldObject } from "../types";
import { COVER, LAMP_AT, SCREEN, STAGE_VIEWS, TALK } from "./layout";

/** The On Air corner. */
export const STAGE_OBJECTS: readonly WorldObject[] = [
  {
    id: "arkus_video",
    name: "Advance with Arkus",
    verb: "Watch",
    place: "onair",
    part: "back",
    ...SCREEN,
    body: { own: /^S_back_ArtOnAirScreen$/, shared: /^S_back_(FrameBlack|AluBlack)$/ },
    view: STAGE_VIEWS.video,
    Panel: lazy(() => import("./video-panel")),
    react: async (world) => (await (await import("./stage-light")).stageOf(world)).video(),
  },
  {
    id: "startup_week",
    name: "San Diego Startup Week",
    verb: "Read",
    place: "onair",
    part: "back",
    ...TALK,
    body: { own: /^DYN_frame_startupweek/ },
    view: STAGE_VIEWS.talk,
    Panel: lazy(() => import("./talk-panel")),
    react: async (world) => (await import("./stage-frame")).stageFrame(world, "startupweek"),
  },
  {
    id: "techalley",
    name: "TechAlley Las Vegas",
    verb: "Read",
    place: "onair",
    part: "back",
    ...COVER,
    body: { own: /^DYN_frame_techalley/ },
    view: STAGE_VIEWS.cover,
    Panel: lazy(async () => ({ default: (await import("../play/frame-panels")).TechAlley })),
    react: async (world) => (await import("./stage-frame")).stageFrame(world, "techalley"),
  },
  {
    id: "podcasts",
    name: "Radio",
    verb: "Tune in",
    place: "onair",
    part: "back",
    at: [3.505, 0.744, -0.262],
    half: [0.142, 0.096, 0.082],
    // Up to the handle, and short of the headphones beside it. Its aerial is all the chrome there is.
    body: {
      own: /^S_back_(ArtRadioDial|Chrome)$/,
      shared: /^S_back_(BackRubber|Brass|CeramicCharcoal|CreamLacquer|Felt|LeatherTan|Oak|Steel)$/,
      box: { at: [3.499, 0.746, -0.262], half: [0.138, 0.102, 0.085] },
    },
    view: STAGE_VIEWS.radio,
    Panel: lazy(() => import("./podcasts-panel")),
    react: async (world) => (await (await import("./stage-light")).stageOf(world)).radio(),
  },
  {
    id: "stage_light",
    name: "Stage light",
    verb: "Turn up",
    place: "onair",
    part: "back",
    at: LAMP_AT,
    half: [0.15, 0.13, 0.15],
    // With its barn doors and its clamp, but without the pipe over it.
    body: {
      own: /^S_back_LampStage$/,
      shared: /^S_back_(AluBlack|FrameBlack|Steel)$/,
      box: { at: [3.525, 2.257, -1.068], half: [0.185, 0.188, 0.183] },
    },
    view: STAGE_VIEWS.lamp,
    react: async (world) => (await (await import("./stage-light")).stageOf(world)).switch(),
  },
];
