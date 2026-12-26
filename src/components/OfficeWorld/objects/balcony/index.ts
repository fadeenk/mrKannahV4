import { lazy } from "react";
import { FLAME } from "../../outside/balcony-layout";
import type { WorldObject } from "../types";
import { SHOW_BUTTON } from "./show-button-place";

/** What the visitor can use outside the window. The model is design/office/next/parts/balcony.py. */
export const BALCONY_OBJECTS: readonly WorldObject[] = [
  {
    id: "city",
    name: "City view",
    verb: "Look out",
    place: "balcony",
    part: "balcony",
    // The middle of the handrail.
    at: [1.65, 1.04, 1.585],
    half: [0.44, 0.024, 0.036],
    allAround: true,
    // All of the rail, from wall to wall.
    body: { shared: /^S_balcony_BalconySteel$/, box: { at: [1.65, 1.037, 1.585], half: [1.39, 0.01, 0.034] } },
    view: { at: [1.62, 1.42, 1.1], yaw: Math.PI, pitch: -0.02 },
    Panel: lazy(() => import("./city-panel")),
    react: async (world) => (await import("./reactions")).changeRain(world),
  },
  {
    id: "show",
    name: "Fountain show",
    verb: "Start",
    place: "balcony",
    mesh: "ShowButton",
    at: [...SHOW_BUTTON.at],
    half: [...SHOW_BUTTON.half],
    body: { own: /^ShowButton$/ },
    view: { at: [2.5, 1.34, 1.18], yaw: Math.PI + 0.06, pitch: -0.32 },
    react: async (world) => (await import("./reactions")).startShow(world),
  },
  {
    id: "lantern",
    name: "Lantern",
    verb: "Light or snuff",
    place: "balcony",
    part: "balcony",
    at: [FLAME[0], 0.742, FLAME[2]],
    half: [0.082, 0.107, 0.082],
    // From its foot on the table to its handle.
    body: {
      gain: 1.15,
      shared: /^S_balcony_Balcony(Steel|Small|Glass)$/,
      box: { at: [FLAME[0], 0.782, FLAME[2]], half: [0.089, 0.142, 0.089] },
    },
    view: { at: [1.72, 0.98, 0.86], yaw: -2.34, pitch: -0.4 },
    react: async (world) => (await import("./reactions")).toggleLantern(world),
  },
  {
    id: "tiny_door",
    name: "Tiny door",
    verb: "Knock",
    place: "balcony",
    part: "balcony",
    // From the lamp on its left to the letter box on its right, and up to the keystone.
    at: [2.668, 0.0535, 0.229],
    half: [0.075, 0.0705, 0.0213],
    // With its frame, its step, its lamp and its letter box.
    body: {
      own: /^(DYN_tinydoor|TinyDoorHinge)$/,
      shared: /^S_balcony_Balcony(Small|Steel)$/,
      box: { at: [2.661, 0.0535, 0.217], half: [0.087, 0.0775, 0.034] },
    },
    view: { at: [2.26, 0.26, 0.5], yaw: -0.97, pitch: -0.4 },
    react: async (world) => (await import("./tiny-door")).knock(world),
  },
];
