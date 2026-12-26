import { Mesh, Vector3, type Object3D } from "three";
import type { MeshPhysicalNodeMaterial } from "three/webgpu";
import { Fn, mx_noise_vec3, positionLocal, smoothstep, uniform } from "three/tsl";
import type { Levels } from "../render/levels";

const MIDDLE = [0.48, 0.778, -2.35] as const;
const NEEDLES = "BonsaiNeedles";

export function bonsaiParts(root: Object3D): Mesh[] {
  const parts: Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof Mesh && o.userData.spin === "bonsai") parts.push(o);
  });
  return parts;
}

export function bonsaiMiddle(parts: readonly Mesh[]): Vector3 {
  const pivot = parts[0]?.userData.pivot as [number, number, number] | undefined;
  return new Vector3(...(pivot ?? MIDDLE));
}

export function letLeavesMove(root: Object3D, levels: Levels): void {
  const parts = bonsaiParts(root);
  const middle = bonsaiMiddle(parts);
  for (const part of parts) {
    const metre = 1 / part.scale.x;
    const centre = uniform(part.worldToLocal(middle.clone()));
    const material = part.material as MeshPhysicalNodeMaterial;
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
