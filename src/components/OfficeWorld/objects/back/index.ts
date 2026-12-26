import type { WorldObject } from "../types";
import { LANDING_PAD } from "./landing-object";
import { SHELF_OBJECTS } from "./shelf";
import { STAGE_OBJECTS } from "./stage";

export const BACK_OBJECTS: readonly WorldObject[] = [LANDING_PAD, ...SHELF_OBJECTS, ...STAGE_OBJECTS];
