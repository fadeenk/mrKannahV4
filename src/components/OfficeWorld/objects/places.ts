import type { Vec3 } from "@site/src/data/office-scene";
import type { WorldPart } from "@site/src/data/office-world";
import type { PlaceId } from "./types.ts";

/** Where the shortcut buttons fly to, in the order of the bar. */
export type Place = {
  id: PlaceId;
  label: string;
  /** What is there, said to a screen reader on arrival. */
  about: string;
  /** Id of the object the place is for: the one E uses on arrival. */
  object: string;
  /** Where the drone hovers and looks: metres and radians, heading 0 looks at -Z and PI/2 at the desk wall. */
  view: { at: Vec3; yaw: number; pitch: number };
  /** The part of the world that brings what is there, when it comes after Enter, and what the page calls it until then. */
  comes?: { part: WorldPart; name: string };
};

export const PLACES: readonly Place[] = [
  {
    id: "clients",
    label: "Clients",
    about: "The binders on the left end of the desk",
    object: "binder-portico",
    view: { at: [1.02, 1.06, -0.62], yaw: 1.42, pitch: -0.2 },
  },
  {
    id: "apps",
    label: "Apps",
    about: "The monitor in the middle of the desk",
    object: "monitor",
    view: { at: [1.12, 1.08, -1.46], yaw: 1.571, pitch: -0.03 },
  },
  {
    id: "showcase",
    label: "Showcase",
    about: "The wall of patents and press above the desk",
    object: "patent_sound",
    view: { at: [1.35, 1.72, -0.86], yaw: 1.571, pitch: 0 },
  },
  {
    id: "contact",
    label: "Contact",
    about: "The badge on the peg rail, right of the desk",
    object: "badge",
    view: { at: [0.72, 1.2, -2.3], yaw: 1.74, pitch: -0.06 },
  },
  {
    id: "playground",
    label: "Playground",
    about: "The low shelf under the window, with the decks and the games",
    object: "deck",
    view: { at: [1.5, 0.86, -1.02], yaw: Math.PI, pitch: -0.32 },
  },
  {
    id: "onair",
    label: "On Air",
    about: "The On Air corner, with a video, a talk, a magazine cover and the radio",
    object: "arkus_video",
    view: { at: [2.95, 1.5, -0.92], yaw: -1.7, pitch: -0.05 },
    comes: { part: "back", name: "The On Air corner" },
  },
  {
    id: "books",
    label: "Books",
    about: "The bookshelf in the back half of the room",
    object: "bookshelf",
    view: { at: [3.29, 1.4, -1.55], yaw: 0, pitch: -0.1 },
    comes: { part: "back", name: "The bookshelf" },
  },
  {
    id: "balcony",
    label: "Balcony",
    about: "Outside the window, facing the Las Vegas Strip",
    object: "city",
    view: { at: [1.62, 1.32, 0.95], yaw: Math.PI, pitch: 0.03 },
    comes: { part: "balcony", name: "The balcony" },
  },
];
