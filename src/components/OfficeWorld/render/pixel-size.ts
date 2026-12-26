import type { Node } from "three/webgpu";
import { abs, cameraProjectionMatrix, screenSize, vec4 } from "three/tsl";

type F = Node<"float">;

/** Width of a pixel at a distance, metres. The cameras that capture the room's reflections are mirrored: their scale is negative. */
export const pixelAt = (distance: F): F => distance.mul(2).div(abs(cameraProjectionMatrix.mul(vec4(0, 1, 0, 0)).y).mul(screenSize.y));
