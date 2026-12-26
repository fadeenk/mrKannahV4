import { OBJECTS } from "../objects/registry";
import type { WorldObject } from "../objects/types";
import { companiesOf } from "./company.ts";

const PASSED_BY: ReadonlySet<string> = new Set(["landing_pad"]);

const NEIGHBOURS = companiesOf(OBJECTS.filter(({ id }) => !PASSED_BY.has(id)));

export function neighboursOf(object: WorldObject): readonly WorldObject[] {
  return NEIGHBOURS.get(object) ?? [];
}
