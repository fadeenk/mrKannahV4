import { Quaternion, Vector3 } from "three";
import type { WorldContext } from "../../scene/feature";
import { HungFrame } from "../play/frames";
import type { Reaction } from "../types";

/** The way the slatted wall faces: a frame there has its front to -X. */
const INTO_ROOM = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -Math.PI / 2);

/** A frame under the screen. It comes off the wall like the frames over the desk. */
export async function stageFrame(world: WorldContext, id: "techalley" | "startupweek"): Promise<Reaction> {
  const root = await world.part("back");
  const node = root.getObjectByName(`DYN_frame_${id}`);
  if (!node) throw new Error(`back.glb has no DYN_frame_${id}`);
  return new HungFrame(world, root, node.getWorldPosition(new Vector3()), INTO_ROOM, [node]);
}
