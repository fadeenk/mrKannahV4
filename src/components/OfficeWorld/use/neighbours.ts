import { OBJECTS } from "../objects/registry";
import type { WorldObject } from "../objects/types";
import { companiesOf } from "./company.ts";

/** One lands on it, so it is not one more book of the shelf that it stands in: the steps pass it by. */
const PASSED_BY: ReadonlySet<string> = new Set(["landing_pad"]);

const NEIGHBOURS = companiesOf(OBJECTS.filter(({ id }) => !PASSED_BY.has(id)));

/** The things that the visitor can step through from this one, itself included; none when there is no other. */
export function neighboursOf(object: WorldObject): readonly WorldObject[] {
  return NEIGHBOURS.get(object) ?? [];
}
