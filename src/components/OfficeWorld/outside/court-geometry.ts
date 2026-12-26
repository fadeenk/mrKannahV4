import { BufferAttribute, BufferGeometry } from "three";
import type { Drawn } from "./court-writer.ts";

/** The numbers of the writer as geometry. The writer itself knows nothing of three, because it also runs in a worker. */

export function drawnGeometry({ position, normal, tone, cell, info, index }: Drawn): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(position, 3));
  g.setAttribute("normal", new BufferAttribute(normal, 4, true));
  g.setAttribute("tone", new BufferAttribute(tone, 4, true));
  g.setAttribute("cell", new BufferAttribute(cell, 2));
  g.setAttribute("info", new BufferAttribute(info, 4, true));
  g.setIndex(new BufferAttribute(index, 1));
  return g;
}

/** One triangle without any size, of the same make as the building. */
export const nothingDrawn = (): BufferGeometry =>
  drawnGeometry({ position: new Float32Array(9), normal: new Int8Array(12), tone: new Uint8Array(12), cell: new Float32Array(6), info: new Uint8Array(12), index: new Uint32Array(3) });

/** The shape for a Collider, from three corners for each triangle. */
export function solidGeometry(corners: Float32Array): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(corners, 3));
  return g;
}
