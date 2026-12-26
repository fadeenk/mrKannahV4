import { Group, type Texture } from "three";
import type { Levels } from "../render/levels";
import { buildFountains } from "./fountains";
import { buildKeys } from "./keys";
import { buildTowers } from "./towers";
import { buildWelcomeSign } from "./welcome-sign";

/** The row of landmarks behind the quarter, and the sign on the road toward it. */
export function buildStrip(levels: Levels, clouds: Texture): { group: Group; free: () => void } {
  const group = new Group();
  group.name = "Row";
  const sign = buildWelcomeSign(levels, clouds);
  const towers = buildTowers(levels, clouds);
  group.add(towers.group, buildKeys(levels, clouds), buildFountains(levels, clouds), sign.mesh);
  return {
    group,
    free: () => {
      sign.sheet.dispose();
      towers.free();
    },
  };
}
