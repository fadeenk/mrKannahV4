import { Group, type Texture } from "three";
import { Mesh } from "three/webgpu";
import type { Levels } from "../render/levels";
import { buildBeam } from "./beam";
import { laceMaterial } from "./keys-material";
import { lacePlan } from "./keys-plan.ts";
import { buildPyramid } from "./pyramid";
import { buildSphere } from "./sphere";
import { buildTallTower } from "./tall-tower";
import { buildWheel } from "./wheel";

/** The landmarks that a visitor must know at a glance, without the lake. */
export function buildKeys(levels: Levels, clouds: Texture): Group {
  const group = new Group();
  group.name = "Keys";
  const lace = new Mesh(lacePlan().geometry, laceMaterial(levels, clouds));
  lace.name = "Key lattice";
  // Clear things come after the sky.
  lace.renderOrder = 5;
  group.add(buildPyramid(levels, clouds), buildTallTower(levels, clouds), buildWheel(levels, clouds), buildSphere(levels, clouds), lace, buildBeam(levels, clouds));
  return group;
}
