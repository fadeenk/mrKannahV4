import type { Node, NodeBuilder } from "three/webgpu";
import { cameraFar, cameraNear, float, Fn, viewZToPerspectiveDepth, viewZToReversedPerspectiveDepth } from "three/tsl";

type F = Node<"float">;

/** Asked for in createRenderer; WebGL2 without EXT_clip_control goes back to the usual order by itself. */
const isReversed = (builder: NodeBuilder): boolean => (builder.renderer as { reversedDepthBuffer?: boolean }).reversedDepthBuffer === true;

/** A depth moved toward the eye or the light that the depth belongs to. */
export const nearer = Fn(([depth, by]: [F, F], builder: NodeBuilder) => (isReversed(builder) ? depth.add(by) : depth.sub(by))) as unknown as (
  depth: F,
  by: F | number,
) => F;

/** 1 where a place lies beyond the far end of a shadow map. */
export const beyondFar = Fn(([depth]: [F], builder: NodeBuilder) => (isReversed(builder) ? depth.lessThan(0) : depth.greaterThan(1)).select(1, 0)) as unknown as (
  depth: F,
) => F;

/** What the camera's depth buffer holds for a distance along its view, which counts below zero. */
export const depthOfView = Fn(([viewZ]: [F], builder: NodeBuilder) =>
  isReversed(builder) ? viewZToReversedPerspectiveDepth(viewZ, cameraNear, cameraFar) : viewZToPerspectiveDepth(viewZ, cameraNear, cameraFar),
) as unknown as (viewZ: F) => F;

/** 1 where the depth of far things is only good to about a metre, 0 where it is exact. */
export const roughDepth = Fn((_: [], builder: NodeBuilder) => float(isReversed(builder) ? 0 : 1)) as unknown as () => F;
