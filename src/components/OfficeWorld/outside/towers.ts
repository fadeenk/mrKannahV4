import type { Texture } from "three";
import { Group, Mesh } from "three/webgpu";
import type { Levels } from "../render/levels";
import { RowShade } from "./row-shade.ts";
import { towerShapeMaterial, towersMaterial } from "./towers-material";
import { TowersPlan, turned } from "./towers-plan.ts";

/** The hotels and the low halls of the row. */
export function buildTowers(levels: Levels, clouds: Texture): { group: Group; free: () => void } {
  const { blocks, shapes, standing } = new TowersPlan().build();
  const shade = new RowShade();
  shade.add(standing, turned);
  shade.addKeys();
  const above = shade.texture();
  const { material: walls, free } = towersMaterial(levels, clouds, above);
  const group = new Group();
  group.name = "Towers";
  const wall = new Mesh(blocks, walls);
  wall.name = "Tower walls";
  const shape = new Mesh(shapes, towerShapeMaterial(levels, clouds));
  shape.name = "Tower shapes";
  group.add(wall, shape);
  return {
    group,
    free: () => {
      free();
      above.dispose();
    },
  };
}
