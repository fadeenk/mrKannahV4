import { Mesh, Vector3, type Object3D } from "three";
import type { MeshPhysicalNodeMaterial } from "three/webgpu";
import { Fn, mx_noise_vec3, positionLocal, smoothstep, uniform } from "three/tsl";
import type { Levels } from "../render/levels";

const MIDDLE = [0.48, 0.778, -2.35] as const;
/** The needles' material in bonsai.glb (parts/bonsai.py). */
const NEEDLES = "BonsaiNeedles";

/** The meshes that turn with the bonsai. */
export function bonsaiParts(root: Object3D): Mesh[] {
  const parts: Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof Mesh && o.userData.spin === "bonsai") parts.push(o);
  });
  return parts;
}

/** The point the bonsai turns about, in the room. */
export function bonsaiMiddle(parts: readonly Mesh[]): Vector3 {
  const pivot = parts[0]?.userData.pivot as [number, number, number] | undefined;
  return new Vector3(...(pivot ?? MIDDLE));
}

/** Leaves near the edge of the tree shiver in the wind; the trunk and the pot stay as they are. */
export function letLeavesMove(root: Object3D, levels: Levels): void {
  const parts = bonsaiParts(root);
  const middle = bonsaiMiddle(parts);
  for (const part of parts) {
    // The file stores positions as fractions, so a metre is not a metre in the mesh's own axes.
    const metre = 1 / part.scale.x;
    const centre = uniform(part.worldToLocal(middle.clone()));
    const material = part.material as MeshPhysicalNodeMaterial;
    // Each thin needle would mirror the bright room, unshaded by its neighbours: together a grey veil over the green.
    if (material.name === NEEDLES) {
      material.specularIntensity = 0;
      material.outputNode = levels.hint.shownEvenly;
    }
    material.positionNode = Fn(() => {
      const from = positionLocal.sub(centre).div(metre).toVar();
      const loose = smoothstep(0.034, 0.12, from.xz.length()).mul(smoothstep(0.038, 0.09, from.y));
      const shiver = mx_noise_vec3(from.mul(20).add(levels.leafFlow));
      return positionLocal.add(shiver.mul(loose).mul(levels.leafWind).mul(0.0056 * metre));
    })();
  }
}
