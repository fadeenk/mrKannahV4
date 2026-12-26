import { lazy, type ComponentType } from "react";
import type { Vec3 } from "@site/src/data/office-scene";
import type { PanelProps, WorldObject } from "../types";
import { deckPlays } from "./deck-plays";
import { BALL, type FrameId } from "./places";

type View = NonNullable<WorldObject["view"]>;

/** Built the first time it is needed, together with the life of all these objects. */
const reactAs = (id: string): WorldObject["react"] => async (world) => (await import("./life")).reactionOf(world, id);

const GamesPanel = lazy(() => import("./games-panel"));

// The drone always flies in the lower middle of the picture. These views look down enough to have the object above it.
/** The half of the shelf with the two big boxes, and the die in front of them. */
const DIE_VIEW: View = { at: [1.72, 0.64, -1], yaw: 3.14, pitch: -0.65 };
/** An EXIT box, a little aside, so that the die in the other half shows too when the window is wide enough. */
const exitView = (x: number): View => ({ at: [x + 0.2, 0.64, -1], yaw: 3.14, pitch: -0.65 });

function game(id: string, name: string, at: Vec3, half: Vec3, own: RegExp, view: View): WorldObject {
  const body = { own };
  return { id, name, verb: "Roll", place: "playground", at, half, body, view, Panel: GamesPanel, react: reactAs(id) };
}

/** `panel` picks the component of this frame out of the one file that holds them all. */
function frame(
  id: FrameId,
  name: string,
  at: Vec3,
  size: readonly [width: number, height: number],
  panel: (all: typeof import("./frame-panels")) => ComponentType,
): WorldObject {
  const [width, height] = size;
  return {
    id,
    name,
    verb: "Read",
    place: "showcase",
    at,
    half: [0.026, height / 2 + 0.004, width / 2 + 0.004],
    body: { own: new RegExp(`_HLframe${id.replace("_", "")}_`) },
    view: { at: [0.78, at[1] - 0.27, at[2]], yaw: Math.PI / 2, pitch: 0.2 },
    Panel: lazy(async () => ({ default: panel(await import("./frame-panels")) as ComponentType<PanelProps> })),
    react: reactAs(id),
  };
}

export const PLAY_OBJECTS: readonly WorldObject[] = [
  {
    id: "deck",
    name: "DJ deck",
    get verb() {
      return deckPlays.read() ? "Stop" : "Play";
    },
    place: "playground",
    at: [1.81, 0.531, -0.208],
    half: [0.234, 0.03, 0.134],
    body: { own: /_HLdj_|^Platter/ },
    view: { at: [1.8, 0.8, -0.62], yaw: 3.14, pitch: -0.75 },
    Panel: lazy(() => import("./deck-panel")),
    react: reactAs("deck"),
  },
  {
    id: "pi",
    name: "Raspberry Pi",
    verb: "Watch",
    place: "playground",
    at: [1.208, 0.597, -0.196],
    half: [0.074, 0.039, 0.062],
    body: { own: /_HLpi_/ },
    view: { at: [1.2, 0.72, -0.5], yaw: 3.14, pitch: -0.6 },
    Panel: lazy(() => import("./pi-panel")),
    react: reactAs("pi"),
  },
  {
    id: "dragonball",
    name: "4-star Dragon Ball",
    verb: "Power up",
    place: "playground",
    at: [1.03, 0.594, -0.2],
    half: [0.032, 0.038, 0.032],
    body: { own: /^DYN_dragonball/ },
    view: { at: [1.03, 0.74, -0.52], yaw: 3.14, pitch: -0.45 },
    react: reactAs("dragonball"),
  },
  game("betrayal", "Betrayal", [1.678, 0.2595, -0.282], [0.134, 0.1515, 0.104], /_HLbetrayal_Betrayal/, DIE_VIEW),
  game("tsuro", "Tsuro", [1.842, 0.2175, -0.281], [0.094, 0.1095, 0.088], /_HLtsuro_/, DIE_VIEW),
  game("die", "Haunt die", [1.85, 0.1195, -0.35], [0.022, 0.0125, 0.022], /^DYN_die/, DIE_VIEW),
  game("exit_cabin", "EXIT: The Abandoned Cabin", [1.19, 0.1975, -0.22], [0.068, 0.0895, 0.049], /_HLexitcabin_/, exitView(1.19)),
  game("exit_pharaoh", "EXIT: The Pharaoh's Tomb", [1.03, 0.1975, -0.22], [0.068, 0.0895, 0.048], /_HLexitpharaoh_/, exitView(1.03)),
  game("exit_advent", "EXIT: Advent Calendar", [1.34, 0.2275, -0.25], [0.05, 0.1195, 0.089], /_HLexitadvent_/, exitView(1.34)),
  frame("patent_sound", "US patent, 2020", [0.02, 2.067, -0.49], [0.465, 0.555], (all) => all.PatentSound),
  frame("patent_meeting", "US patent, 2019", [0.02, 2.067, -1.006], [0.465, 0.555], (all) => all.PatentMeeting),
  frame("techcrunch", "TechCrunch", [0.02, 1.55, -0.49], [0.407, 0.27], (all) => all.TechCrunch),
  frame("coolcompanies", "Cool Companies 2019", [0.02, 1.55, -1.006], [0.271, 0.272], (all) => all.CoolCompanies),
  {
    id: "wall_calendar",
    name: "Wall calendar",
    verb: "Book",
    place: "showcase",
    at: [0.022, 1.727, -2.28],
    half: [0.02, 0.196, 0.204],
    body: { own: /_HLcalendar_|^(DYN_calendar_page|CalendarSheet)$/ },
    view: { at: [0.74, 1.62, -2.2], yaw: 1.5, pitch: 0.1 },
    Panel: lazy(() => import("./calendar-panel")),
    react: reactAs("wall_calendar"),
  },
  {
    id: "wall_clock",
    name: "Wall clock",
    verb: "Switch the light",
    place: "showcase",
    at: [0.06, 2.24, -2.28],
    half: [0.032, 0.194, 0.194],
    body: { own: /_HLclock_|^DYN_clock_/ },
    view: { at: [0.74, 2.1, -2.24], yaw: 1.57, pitch: 0.12 },
    react: reactAs("wall_clock"),
  },
  {
    id: "bonsai",
    name: "Bonsai",
    verb: "Spin",
    place: "contact",
    at: [0.48, 0.93, -2.35],
    half: [0.165, 0.15, 0.165],
    body: { own: /_SPINbonsai_/ },
    view: { at: [1.02, 1.2, -1.9], yaw: 0.88, pitch: -0.4 },
    react: reactAs("bonsai"),
  },
  {
    id: "ball",
    name: "Soccer ball",
    verb: "Kick",
    place: "playground",
    at: BALL.at,
    half: [0.114, 0.11, 0.114],
    body: { own: /^DYN_ball/ },
    get view() {
      return BALL.view?.();
    },
    react: reactAs("ball"),
  },
];
