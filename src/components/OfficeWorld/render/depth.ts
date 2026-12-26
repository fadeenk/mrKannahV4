import type { Node, NodeBuilder } from "three/webgpu";
import { cameraFar, cameraNear, float, Fn, viewZToPerspectiveDepth, viewZToReversedPerspectiveDepth } from "three/tsl";

type F = Node<"float">;

const isReversed = (builder: NodeBuilder): boolean => (builder.renderer as { reversedDepthBuffer?: boolean }).reversedDepthBuffer === true;

export const nearer = Fn(([depth, by]: [F, F], builder: NodeBuilder) => (isReversed(builder) ? depth.add(by) : depth.sub(by))) as unknown as (
  depth: F,
  by: F | number,
) => F;

export const beyondFar = Fn(([depth]: [F], builder: NodeBuilder) => (isReversed(builder) ? depth.lessThan(0) : depth.greaterThan(1)).select(1, 0)) as unknown as (
  depth: F,
) => F;

export const depthOfView = Fn(([viewZ]: [F], builder: NodeBuilder) =>
  isReversed(builder) ? viewZToReversedPerspectiveDepth(viewZ, cameraNear, cameraFar) : viewZToPerspectiveDepth(viewZ, cameraNear, cameraFar),
) as unknown as (viewZ: F) => F;

export const roughDepth = Fn((_: [], builder: NodeBuilder) => float(isReversed(builder) ? 0 : 1)) as unknown as () => F;
