import { BACK_OBJECTS } from "./back";
import { BALCONY_OBJECTS } from "./balcony";
import { DESK_OBJECTS } from "./desk";
import { PLAY_OBJECTS } from "./play";
import type { WorldObject } from "./types";

/** Everything the visitor can use. */
export const OBJECTS: readonly WorldObject[] = [
  ...DESK_OBJECTS,
  ...PLAY_OBJECTS,
  ...BACK_OBJECTS,
  ...BALCONY_OBJECTS,
];
