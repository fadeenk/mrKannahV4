import { Quaternion, Vector3 } from "three";
import type { WorldContext } from "../../scene/feature";
import { HungFrame } from "../play/frames";
import type { Reaction } from "../types";

const INTO_ROOM = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2);

export async function stageFrame(world: WorldContext, id: "techalley" | "startupweek"): Promise<Reaction> {
  const root = await world.part("back");
  const node = root.getObjectByName(`DYN_frame_${id}`);
  if (!node) throw new Error(`back.glb has no DYN_frame_${id}`);
  return new HungFrame(world, root, node.getWorldPosition(new Vector3()), INTO_ROOM, [node]);
}
